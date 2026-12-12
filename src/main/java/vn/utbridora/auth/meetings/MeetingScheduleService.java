package vn.utbridora.auth.meetings;

import java.time.*;
import java.util.*;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.collaboration.CollaborationPageCursors;
import vn.utbridora.auth.collaboration.GroupConversationOwner;
import vn.utbridora.auth.operations.OperationLedger;
import static vn.utbridora.auth.operations.WorkflowValues.*;
import static vn.utbridora.auth.meetings.MeetingInputs.*;

/** Calendar only. This service never creates provider rooms or issues media credentials. */
@Service @ConditionalOnProperty(name="app.meetings.enabled",havingValue="true")
public class MeetingScheduleService {
    public record Meeting(String id,Owner owner,String title,Instant startsAt,Instant endsAt,String state,long scheduleVersion,long version,String hostUserId,List<String> capabilities,String mediaEnforcement,String mediaDesiredState,String presentationPinIdentity) {}
    public record Page(List<Meeting> content,String nextCursor) {}
    public record Calendar(Page page,boolean canOrganize) {}
    public record Invitation(String userId,String role,String response,long scheduleVersion,Instant suggestedStartsAt,String note) {}
    private final JdbcTemplate jdbc;private final GroupMeetingOwner owners;private final OperationLedger ledger;private final AuditService audit;private final CollaborationPageCursors cursors;
    @org.springframework.beans.factory.annotation.Autowired private MeetingNotifications notifications;
    public MeetingScheduleService(JdbcTemplate jdbc,GroupMeetingOwner owners,OperationLedger ledger,AuditService audit,CollaborationPageCursors cursors){this.jdbc=jdbc;this.owners=owners;this.ledger=ledger;this.audit=audit;this.cursors=cursors;}
    @Transactional public Calendar list(Authentication auth,String type,UUID owner,Instant from,Instant until,String cursor,int limit){
        if(from==null||until==null||!from.isBefore(until)||Duration.between(from,until).compareTo(Duration.ofDays(90))>0||limit<1||limit>100)throw failure(400,"INVALID_PAGINATION");
        var a=owners.require(auth,type,owner.toString());boolean canOrganize=owners.organize(auth,a);String filter=OperationLedger.payloadHash(List.of(from,until)).substring(0,40);
        String anchor=cursors.anchor(auth,"MEETINGS",owner.toString(),filter,cursor);
        var args=new ArrayList<Object>(List.of(type,owner.toString(),utc(until),utc(from)));String boundary="";
        String inviteBoundary = "EXISTS(SELECT 1 FROM workspace_meeting_participants mp WHERE mp.meeting_id=workspace_meetings.id AND mp.schedule_version=workspace_meetings.schedule_version AND mp.user_id=? AND mp.removed_at IS NULL)";
        if (!canOrganize) {
            boundary += " AND " + inviteBoundary;
            args.add(actor(auth));
        } else if ("GROUP".equals(type)) {
            boundary += " AND (organizer_id=? OR " + inviteBoundary + ")";
            args.add(actor(auth));
            args.add(actor(auth));
        }
        if(anchor!=null){int split=anchor.indexOf('|');var after=utc(Instant.parse(anchor.substring(0,split)));boundary+=" AND (starts_at>? OR (starts_at=? AND id>?))";args.add(after);args.add(after);args.add(anchor.substring(split+1));}args.add(limit+1);
        var rows=jdbc.queryForList("SELECT * FROM workspace_meetings WHERE owner_type=? AND owner_id=? AND starts_at<? AND ends_at>?"+boundary+" ORDER BY starts_at,id LIMIT ?",args.toArray());
        boolean more=rows.size()>limit;if(more)rows.removeLast();
        return new Calendar(new Page(rows.stream().map(r->view(auth,a,r)).toList(),more?cursors.next(auth,"MEETINGS",owner.toString(),filter,time(rows.getLast(),"starts_at").toString()+"|"+rows.getLast().get("id")):null),canOrganize&&a.canSend());
    }
    @Transactional public Meeting get(Authentication auth,UUID id){var r=row(id.toString());var a=access(auth,r);invited(auth,r);return view(auth,a,r);}
    @Transactional public List<Invitation> invitations(Authentication auth,UUID id){
        var r = row(id.toString());
        var scope = access(auth, r);
        invited(auth, r);
        String user = actor(auth);
        boolean organizer = canManageSchedule(auth, scope, r);
        boolean viewRoster = organizer || user.equals(r.get("host_user_id"));
        var members = scope.members().stream().map(GroupConversationOwner.Member::userId).collect(java.util.stream.Collectors.toSet());
        return jdbc.queryForList("""
            SELECT * FROM workspace_meeting_participants
            WHERE meeting_id=? AND schedule_version=? AND (? OR user_id=? OR role='HOST')
            ORDER BY user_id
            """, id.toString(), number(r, "schedule_version"), viewRoster, user).stream()
            .filter(participant -> members.contains(participant.get("user_id").toString()))
            .map(participant -> {
                boolean own = user.equals(participant.get("user_id"));
                boolean details = organizer || own;
                return new Invitation(participant.get("user_id").toString(), participant.get("role").toString(),
                    viewRoster || own ? string(participant, "response") : null, number(r, "schedule_version"),
                    details ? time(participant, "suggested_starts_at") : null, details ? string(participant, "note") : null);
            }).toList();
    }
    @Transactional public Meeting create(Authentication auth,String key,Create input){
        var a=owners.require(auth,input.owner().ownerType(),input.owner().ownerId().toString());owners.requireOrganize(auth,a);owners.live(a);
        return ledger.execute(new OperationLedger.Command(actor(auth),a.enterpriseOrgId(),"MEETING_CREATE",key,input,201),Meeting.class,()->{
            validate(a,input.startsAt(),input.endsAt(),input.participants());String id=UUID.randomUUID().toString(),host=host(input.participants());
            if(input.owner().ownerType().equals("SCREENING_CASE")&&jdbc.queryForObject("SELECT COUNT(*) FROM workspace_meetings WHERE owner_type='SCREENING_CASE' AND owner_id=? AND state IN ('SCHEDULED','OPEN','ENDING')",Integer.class,input.owner().ownerId().toString())>0)throw failure(409,"INTERVIEW_MEETING_ACTIVE");
            jdbc.update("INSERT INTO workspace_meetings(id,owner_type,owner_id,organizer_id,host_user_id,title,starts_at,ends_at,created_at) VALUES(?,?,?,?,?,?,?,?,UTC_TIMESTAMP(6))",id,input.owner().ownerType(),input.owner().ownerId().toString(),actor(auth),host,input.title(),utc(input.startsAt()),utc(input.endsAt()));
            snapshot(auth,id,1,input.title(),input.startsAt(),input.endsAt(),input.participants(),null);event(auth,a,id,"MEETING_SCHEDULED",1,1);
            return view(auth,a,row(id));
        },Meeting::id);
    }
    @Transactional public Meeting schedule(Authentication auth,UUID id,String key,Schedule input){
        var r=row(id.toString());var a=access(auth,r);requireScheduleManager(auth,a,r);owners.live(a);
        return ledger.execute(command(auth,a,id,"MEETING_RESCHEDULE",key,input),Meeting.class,()->{
            scheduled(r,input.expectedVersion());if(!"ABSENT".equals(r.get("media_desired"))||!"CONFIRMED".equals(r.get("media_enforcement")))throw failure(409,"MEDIA_NOT_READY");validate(a,input.startsAt(),input.endsAt(),input.participants());long version=number(r,"version")+1,generation=number(r,"schedule_version")+1;
            invalidateAdmissions(id.toString());
            jdbc.update("UPDATE workspace_meetings SET title=?,starts_at=?,ends_at=?,host_user_id=?,version=?,schedule_version=? WHERE id=?",input.title(),utc(input.startsAt()),utc(input.endsAt()),host(input.participants()),version,generation,id.toString());
            snapshot(auth,id.toString(),generation,input.title(),input.startsAt(),input.endsAt(),input.participants(),input.reason());event(auth,a,id.toString(),"MEETING_RESCHEDULED",version,generation);
            return view(auth,a,row(id.toString()));
        },Meeting::id);
    }
    @Transactional public Meeting cancel(Authentication auth,UUID id,String key,Cancel input){
        var r=row(id.toString());var a=access(auth,r);requireScheduleManager(auth,a,r);
        return ledger.execute(command(auth,a,id,"MEETING_CANCEL",key,input),Meeting.class,()->{
            scheduled(r,input.expectedVersion());long v=number(r,"version")+1;
            jdbc.update("UPDATE workspace_meetings SET state='CANCELLED',version=? WHERE id=?",v,id.toString());event(auth,a,id.toString(),"MEETING_CANCELLED",v,number(r,"schedule_version"));
            invalidateAdmissions(id.toString());
            if(r.get("room_ref")!=null){long fence=number(r,"media_fence")+1;jdbc.update("UPDATE workspace_meetings SET media_desired='ABSENT',media_enforcement='PENDING',media_fence=? WHERE id=?",fence,id.toString());jdbc.update("INSERT INTO workspace_meeting_media_jobs(id,meeting_id,kind,media_fence,schedule_version,next_at,created_at) VALUES(?,?,'END',?,?,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))",UUID.randomUUID().toString(),id.toString(),fence,number(r,"schedule_version"));}
            jdbc.update("UPDATE workspace_meeting_events SET reason_code=?,decision_ref=? WHERE meeting_id=? AND meeting_version=?",input.reasonCode(),input.decisionRef(),id.toString(),v);
            return view(auth,a,row(id.toString()));
        },Meeting::id);
    }
    @Transactional public Meeting rsvp(Authentication auth,UUID id,String key,Rsvp input){
        var r=row(id.toString());var a=access(auth,r);owners.live(a);invited(auth,r);
        return ledger.execute(command(auth,a,id,"MEETING_RSVP",key,input),Meeting.class,()->{
            expectVersion(r, input.expectedVersion());
            if (!Instant.now().isBefore(time(r, "ends_at"))) throw failure(409, "STATE_CONFLICT");
            if (!"SCHEDULED".equals(r.get("state")) && !(canConfirmOpenAttendance(r, actor(auth)) && "ACCEPT".equals(input.response()))) {
                throw failure(409, "STATE_CONFLICT");
            }
            if(input.suggestedStartsAt()!=null){if(!Instant.now().isBefore(input.suggestedStartsAt()))throw failure(422,"INVALID_PERIOD");owners.window(a,input.suggestedStartsAt(),input.suggestedStartsAt().plus(Duration.between(time(r,"starts_at"),time(r,"ends_at"))));}
            long v=number(r,"version")+1;
            jdbc.update("INSERT INTO workspace_meeting_responses(meeting_id,meeting_version,schedule_version,user_id,response,suggested_starts_at,note,responded_at) VALUES(?,?,?,?,?,?,?,UTC_TIMESTAMP(6))",id.toString(),v,number(r,"schedule_version"),actor(auth),input.response(),input.suggestedStartsAt()==null?null:utc(input.suggestedStartsAt()),input.note());
            jdbc.update("UPDATE workspace_meeting_participants SET response=?,suggested_starts_at=?,note=?,responded_at=UTC_TIMESTAMP(6) WHERE meeting_id=? AND schedule_version=? AND user_id=?",input.response(),input.suggestedStartsAt()==null?null:utc(input.suggestedStartsAt()),input.note(),id.toString(),number(r,"schedule_version"),actor(auth));
            jdbc.update("UPDATE workspace_meetings SET version=? WHERE id=?",v,id.toString());event(auth,a,id.toString(),"MEETING_RSVP_CHANGED",v,number(r,"schedule_version"));
            return view(auth,a,row(id.toString()));
        },Meeting::id);
    }
    private OperationLedger.Command command(Authentication auth,GroupConversationOwner.Access a,UUID id,String op,String key,Object input){return new OperationLedger.Command(actor(auth),a.enterpriseOrgId(),op,key,Map.of("meetingId",id.toString(),"input",input),200);}
    private void validate(GroupConversationOwner.Access a,Instant start,Instant end,List<Participant> participants){var duration=Duration.between(start,end);if(!Instant.now().isBefore(start)||duration.compareTo(Duration.ofMinutes(10))<0||duration.compareTo(Duration.ofMinutes(480))>0)throw failure(422,"INVALID_PERIOD");owners.window(a,start,end);owners.participants(a,participants);}
    private static String host(List<Participant> p){return p.stream().filter(x->x.role().equals("HOST")).findFirst().orElseThrow().userId().toString();}
    private void snapshot(Authentication auth,String id,long generation,String title,Instant start,Instant end,List<Participant> participants,String reason){
        jdbc.update("INSERT INTO workspace_meeting_schedules(meeting_id,schedule_version,title,starts_at,ends_at,host_user_id,reason,actor_id,created_at) VALUES(?,?,?,?,?,?,?,?,UTC_TIMESTAMP(6))",id,generation,title,utc(start),utc(end),host(participants),reason,actor(auth));
        for(var p:participants)jdbc.update("INSERT INTO workspace_meeting_participants(meeting_id,schedule_version,user_id,role) VALUES(?,?,?,?)",id,generation,p.userId().toString(),p.role());
    }
    private void event(Authentication auth,GroupConversationOwner.Access a,String id,String type,long version,long generation){
        String event=UUID.randomUUID().toString();jdbc.update("INSERT INTO workspace_meeting_events(id,meeting_id,event_type,meeting_version,schedule_version,actor_id,created_at) VALUES(?,?,?,?,?,?,UTC_TIMESTAMP(6))",event,id,type,version,generation,actor(auth));
        notifications.changed(event,id,type,version,generation,a);
        audit.workflow(actor(auth),type,id,a.schoolOrgId(),Map.of("version",version,"scheduleVersion",generation));
    }
    private Map<String,Object> row(String id){var refs=jdbc.queryForList("SELECT owner_type,owner_id FROM workspace_meetings WHERE id=?",id);if(refs.isEmpty())throw failure(404,"RESOURCE_NOT_FOUND");owners.lockBoundary(refs.getFirst().get("owner_type").toString(),refs.getFirst().get("owner_id").toString());var rows=jdbc.queryForList("SELECT * FROM workspace_meetings WHERE id=? FOR UPDATE",id);if(rows.isEmpty())throw failure(404,"RESOURCE_NOT_FOUND");return rows.getFirst();}
    private GroupConversationOwner.Access access(Authentication auth,Map<String,Object> r){return owners.require(auth,r.get("owner_type").toString(),r.get("owner_id").toString());}
    private boolean canManageSchedule(Authentication auth, GroupConversationOwner.Access scope, Map<String,Object> meeting) {
        return (!"GROUP".equals(meeting.get("owner_type")) || actor(auth).equals(meeting.get("organizer_id")))
            && owners.organize(auth, scope);
    }
    private void requireScheduleManager(Authentication auth, GroupConversationOwner.Access scope, Map<String,Object> meeting) {
        if (!canManageSchedule(auth, scope, meeting)) throw failure(404, "RESOURCE_NOT_FOUND");
    }
    private boolean isInvited(Authentication auth,Map<String,Object> r){return jdbc.queryForObject("SELECT COUNT(*) FROM workspace_meeting_participants WHERE meeting_id=? AND schedule_version=? AND user_id=? AND removed_at IS NULL",Integer.class,r.get("id"),number(r,"schedule_version"),actor(auth))==1;}
    private void invited(Authentication auth,Map<String,Object> r){if(!isInvited(auth,r))throw failure(404,"RESOURCE_NOT_FOUND");}
    private void expectVersion(Map<String,Object> r,long expected){if(number(r,"version")!=expected||expected>=9_007_199_254_740_991L||number(r,"schedule_version")>=9_007_199_254_740_991L)throw failure(409,"VERSION_CONFLICT");}
    private void scheduled(Map<String,Object> r,long expected){expectVersion(r,expected);if(!"SCHEDULED".equals(r.get("state")))throw failure(409,"STATE_CONFLICT");}
    private boolean canConfirmOpenAttendance(Map<String,Object> meeting, String user) {
        return "GROUP".equals(meeting.get("owner_type")) && "OPEN".equals(meeting.get("state"))
            && !user.equals(meeting.get("host_user_id"))
            && jdbc.queryForObject("""
                SELECT COUNT(*) FROM workspace_meeting_participants
                WHERE meeting_id=? AND schedule_version=? AND user_id=? AND removed_at IS NULL AND response IS NULL
                """, Integer.class, meeting.get("id"), number(meeting, "schedule_version"), user) == 1;
    }
    private Meeting view(Authentication auth,GroupConversationOwner.Access a,Map<String,Object> r){
        var caps=new ArrayList<String>();boolean active=a.canSend()&&"SCHEDULED".equals(r.get("state")),invited=isInvited(auth,r);
        boolean organizer = (active || invited) && canManageSchedule(auth, a, r);
        if (invited) {
            caps.add("READ");
            if (organizer || actor(auth).equals(r.get("host_user_id"))) caps.add("VIEW_PARTICIPANTS");
        }
        if (active && organizer) { caps.add("RESCHEDULE"); caps.add("CANCEL"); }
        if (active && invited && Instant.now().isBefore(time(r,"ends_at"))) caps.add("RSVP");
        if (invited && a.canSend() && Instant.now().isBefore(time(r, "ends_at")) && canConfirmOpenAttendance(r, actor(auth))) {
            caps.add("CONFIRM_ATTENDANCE");
        }
        if (invited && a.canSend() && "OPEN".equals(r.get("state")) && "PRESENT".equals(r.get("media_desired")) && "CONFIRMED".equals(r.get("media_enforcement"))) {
            try {
                String user = actor(auth);
                String meetingId = string(r, "id");
                long scheduleVersion = number(r, "schedule_version");
                boolean host = user.equals(r.get("host_user_id"));
                String response = jdbc.queryForObject("SELECT response FROM workspace_meeting_participants WHERE meeting_id=? AND schedule_version=? AND user_id=?",
                        String.class, meetingId, scheduleVersion, user);
                var until = owners.mediaUntil(auth, a);
                var end = time(r, "ends_at").plusSeconds(900);
                var now = Instant.now();
                if ((host || response != null && !response.equals("DECLINE"))
                        && !now.isBefore(time(r, "starts_at").minusSeconds(host ? 900 : 600)) && now.isBefore(until) && now.isBefore(end)) {
                    caps.add("MEDIA_ACTIVE");
                    if (owners.canReturn(a.ownerType(), string(r, "state"), meetingId, scheduleVersion, user)) caps.add("MEDIA_REJOIN");
                }
            } catch (vn.utbridora.auth.operations.OperationFailure denied) {
                if (!Set.of(403, 404, 409, 422).contains(denied.status)) throw denied;
            }
        }
        String pin = string(r, "presentation_pin_identity");
        if (pin != null && (!caps.contains("MEDIA_ACTIVE") || !"GROUP".equals(a.ownerType())
                || !owners.isActiveMediaIdentity(string(r, "id"), number(r, "schedule_version"), pin))) pin = null;
        return new Meeting(r.get("id").toString(),new Owner(r.get("owner_type").toString(),UUID.fromString(r.get("owner_id").toString())),r.get("title").toString(),time(r,"starts_at"),time(r,"ends_at"),r.get("state").toString(),number(r,"schedule_version"),number(r,"version"),r.get("host_user_id").toString(),caps,string(r,"media_enforcement"),string(r,"media_desired"),pin);
    }
    private void invalidateAdmissions(String id){jdbc.update("UPDATE workspace_meeting_admissions SET state='EXPIRED',version=version+1 WHERE meeting_id=? AND state IN ('WAITING','APPROVED')",id);}
    private static long number(Map<String,Object> r,String key){return ((Number)r.get(key)).longValue();}
    private static String string(Map<String,Object> r,String key){return r.get(key)==null?null:r.get(key).toString();}
    private static Instant time(Map<String,Object> r,String key){Object value=r.get(key);if(value==null)return null;return value instanceof java.sql.Timestamp t?t.toLocalDateTime().toInstant(ZoneOffset.UTC):((LocalDateTime)value).toInstant(ZoneOffset.UTC);}
}
