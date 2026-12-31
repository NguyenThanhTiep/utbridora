package vn.utbridora.auth.meetings;

import java.time.*;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Component;
import vn.utbridora.auth.collaboration.GroupConversationOwner;
import vn.utbridora.auth.modules.internship.infrastructure.WorkspaceAuthority;
import static vn.utbridora.auth.operations.WorkflowValues.*;

/** Reuses current T3 owner authority, never a global HR role or a copied invitation. */
@Component
public class GroupMeetingOwner {
    private final GroupConversationOwner groups;private final WorkspaceAuthority authority;private final JdbcTemplate jdbc;
    public GroupMeetingOwner(GroupConversationOwner groups,WorkspaceAuthority authority,JdbcTemplate jdbc){this.groups=groups;this.authority=authority;this.jdbc=jdbc;}
    public GroupConversationOwner.Access require(Authentication auth,String type,String id){if(!Set.of("GROUP","SCREENING_CASE","FREELANCE_AGREEMENT","FREELANCE_APPLICATION").contains(type==null?"":type))throw failure(400,"SCHEMA_VALIDATION");return groups.require(auth,type,id);}
    public void lockBoundary(String type,String id){groups.lockBoundary(type,id);}
    public void opened(Authentication auth,GroupConversationOwner.Access a){if(!a.ownerType().equals("GROUP"))groups.adapter(a.ownerType()).opened(auth,a);}
    public boolean organize(Authentication auth,GroupConversationOwner.Access a){if(!a.ownerType().equals("GROUP"))return groups.adapter(a.ownerType()).organize(auth,a);return authority.assignments(auth).stream().anyMatch(s->s.scope().schoolOrgId().equals(a.schoolOrgId())&&s.scope().enterpriseOrgId().equals(a.enterpriseOrgId())&&s.scope().termId().equals(a.termId())&&s.scope().caseId()==null&&(s.kind().equals("HR")&&s.scope().groupId()==null||s.kind().equals("MENTOR")&&a.groupId().equals(s.scope().groupId())));}
    public void requireOrganize(Authentication auth,GroupConversationOwner.Access a){if(!organize(auth,a))throw failure(404,"RESOURCE_NOT_FOUND");}
    public void live(GroupConversationOwner.Access a){if(!a.canSend())throw failure(409,"STATE_CONFLICT");}
    public void window(GroupConversationOwner.Access a,Instant start,Instant end){
        if(!a.ownerType().equals("GROUP")){groups.adapter(a.ownerType()).window(a,start,end);return;}
        live(a);var dates=jdbc.queryForMap("SELECT start_date,end_date FROM terms WHERE id=? FOR SHARE",a.termId());
        var zone=ZoneId.of("Asia/Ho_Chi_Minh");var from=((java.sql.Date)dates.get("start_date")).toLocalDate().atStartOfDay(zone).toInstant();
        var until=((java.sql.Date)dates.get("end_date")).toLocalDate().plusDays(1).atStartOfDay(zone).toInstant();
        if(start.isBefore(from)||end.isAfter(until))throw failure(422,"SOURCE_WINDOW_INVALID");
    }
    public void participants(GroupConversationOwner.Access a,List<MeetingInputs.Participant> people){
        if(!a.ownerType().equals("GROUP")){groups.adapter(a.ownerType()).participants(a,people);return;}
        var allowed=a.members().stream().map(GroupConversationOwner.Member::userId).collect(java.util.stream.Collectors.toSet());
        if(people.stream().anyMatch(p->!allowed.contains(p.userId().toString())))throw failure(422,"PARTICIPANT_OUT_OF_SCOPE");
    }
    boolean canReturn(String ownerType, String state, String meetingId, long scheduleVersion, String user) {
        return "GROUP".equals(ownerType) && "OPEN".equals(state) && Boolean.TRUE.equals(jdbc.queryForObject("""
            SELECT EXISTS(SELECT 1 FROM workspace_meeting_admissions
              WHERE meeting_id=? AND schedule_version=? AND user_id=? AND state='CONSUMED')
            """, Boolean.class, meetingId, scheduleVersion, user));
    }
    boolean isActiveMediaIdentity(String meetingId, long scheduleVersion, String identity) {
        return Boolean.TRUE.equals(jdbc.queryForObject("""
            SELECT EXISTS(SELECT 1 FROM workspace_meeting_identities i
              JOIN workspace_meeting_participants p ON p.meeting_id=i.meeting_id
                AND p.schedule_version=i.schedule_version AND p.user_id=i.user_id
              WHERE i.meeting_id=? AND i.schedule_version=? AND i.identity_ref=?
                AND i.disabled_at IS NULL AND i.revoked_at IS NULL AND p.removed_at IS NULL)
            """, Boolean.class, meetingId, scheduleVersion, identity));
    }
    /** Media permission ends at the earliest business source boundary, not JWT expiry. */
    public Instant mediaUntil(Authentication auth,GroupConversationOwner.Access a){
        if(!a.ownerType().equals("GROUP"))return groups.adapter(a.ownerType()).mediaUntil(auth,a);
        live(a);var date=jdbc.queryForObject("SELECT end_date FROM terms WHERE id=? FOR SHARE",java.sql.Date.class,a.termId());
        Instant until=date.toLocalDate().plusDays(1).atStartOfDay(ZoneId.of("Asia/Ho_Chi_Minh")).toInstant();
        var assigned=authority.assignments(auth).stream().filter(s->s.scope().schoolOrgId().equals(a.schoolOrgId())&&s.scope().enterpriseOrgId().equals(a.enterpriseOrgId())&&s.scope().termId().equals(a.termId())&&s.scope().caseId()==null&&(s.kind().equals("HR")&&s.scope().groupId()==null||s.kind().equals("MENTOR")&&a.groupId().equals(s.scope().groupId()))).map(WorkspaceAuthority.Assignment::validUntil).max(Comparator.naturalOrder());
        if(assigned.isPresent())return until.isBefore(assigned.get())?until:assigned.get();
        var placements=jdbc.queryForList("SELECT p.end_date,p.effective_at FROM internship_cohort_cases b JOIN internship_cases c ON c.id=b.case_id JOIN placements p ON p.id=c.placement_id WHERE b.group_id=? AND c.student_user_id=? AND c.state IN ('WAITING_START','IN_PROGRESS') AND p.state IN ('APPROVED','ACTIVE') FOR SHARE",a.groupId(),actor(auth));
        if(placements.isEmpty())throw failure(404,"RESOURCE_NOT_FOUND");var p=placements.getFirst();
        var rawEffectiveAt=p.get("effective_at");
        Instant effectiveAt=rawEffectiveAt instanceof java.sql.Timestamp ts?ts.toInstant():rawEffectiveAt instanceof java.time.LocalDateTime ldt?ldt.toInstant(ZoneOffset.UTC):rawEffectiveAt instanceof Instant inst?inst:null;
        if(effectiveAt!=null&&effectiveAt.isAfter(Instant.now()))throw failure(409,"SOURCE_WINDOW_INVALID");
        var end=((java.sql.Date)p.get("end_date")).toLocalDate().plusDays(1).atStartOfDay(ZoneId.of("Asia/Ho_Chi_Minh")).toInstant();return until.isBefore(end)?until:end;
    }
}
