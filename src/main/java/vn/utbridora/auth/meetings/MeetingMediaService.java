package vn.utbridora.auth.meetings;

import java.time.*;
import java.util.*;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import vn.utbridora.auth.authorization.AuthorizationPolicy;
import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.collaboration.GroupConversationOwner;
import vn.utbridora.auth.collaboration.GroupConversationIdentity;
import vn.utbridora.auth.operations.OperationLedger;
import vn.utbridora.auth.security.AppPrincipal;
import static vn.utbridora.auth.operations.WorkflowValues.*;
import static vn.utbridora.auth.meetings.MeetingMediaInputs.*;

/** DB serialization owns admission, revocation and token issue. Provider network lives in the worker. */
@Service @ConditionalOnProperty(name="app.meetings.media-enabled",havingValue="true")
public class MeetingMediaService {
    public record Admission(String id,String meetingId,String userId,String state,Instant expiresAt,long version,Instant requestedAt,Instant approvedAt,long scheduleVersion){}
    public record Queue(List<Admission> content){}
    public record Operation(String id,String state,String meetingId,String requestId){}
    public record Credential(String serverUrl,String accessToken,Instant expiresAt,String participantIdentity){@Override public String toString(){return "MeetingCredential[REDACTED]";}}
    private final JdbcTemplate jdbc;private final GroupMeetingOwner owners;private final MeetingScheduleService calendar;private final OperationLedger ledger;private final MeetingProvider provider;private final MeetingCredentialCipher cipher;private final AuthorizationPolicy core;private final AuditService audit;
    private final GroupConversationIdentity names;
    final TransactionTemplate tx;
    public MeetingMediaService(JdbcTemplate jdbc,GroupMeetingOwner owners,MeetingScheduleService calendar,OperationLedger ledger,MeetingProvider provider,MeetingCredentialCipher cipher,AuthorizationPolicy core,AuditService audit,GroupConversationIdentity names,PlatformTransactionManager manager){this.jdbc=jdbc;this.owners=owners;this.calendar=calendar;this.ledger=ledger;this.provider=provider;this.cipher=cipher;this.core=core;this.audit=audit;this.names=names;tx=new TransactionTemplate(manager);}
    public Map<String, String> participantNames(Authentication auth, String sessionId, String id) {
        return tx.execute(status -> {
            var meeting = row(id);
            var access = access(auth, meeting);
            eligible(auth, access, meeting);
            if (!Set.of("GROUP", "SCREENING_CASE").contains(access.ownerType()) || !"OPEN".equals(meeting.get("state"))) {
                throw failure(404, "RESOURCE_NOT_FOUND");
            }
            var identities = jdbc.queryForList("""
                SELECT identity_ref,user_id,session_ref FROM workspace_meeting_identities
                WHERE meeting_id=? AND schedule_version=? AND disabled_at IS NULL AND revoked_at IS NULL
                """, id, num(meeting, "schedule_version"));
            String user = actor(auth);
            String currentSession = session(sessionId, user);
            if (identities.stream().noneMatch(identity -> user.equals(identity.get("user_id")) && currentSession.equals(identity.get("session_ref")))) {
                throw failure(404, "RESOURCE_NOT_FOUND");
            }
            var users = new HashSet<String>();
            identities.forEach(identity -> users.add(identity.get("user_id").toString()));
            var labels = names.meetingLabels(auth, access, users);
            var result = new HashMap<String, String>();
            for (var identity : identities) {
                var label = labels.get(identity.get("user_id").toString());
                if (label != null) result.put(identity.get("identity_ref").toString(), label);
            }
            return result;
        });
    }
    public void pinParticipant(Authentication auth, String sessionId, String id, String identity) {
        tx.executeWithoutResult(status -> {
            var meeting = row(id);
            var access = access(auth, meeting);
            host(auth, meeting);
            eligible(auth, access, meeting);
            if (!"GROUP".equals(access.ownerType()) || !"OPEN".equals(meeting.get("state"))) {
                throw failure(404, "RESOURCE_NOT_FOUND");
            }
            String currentSession = session(sessionId, actor(auth));
            long schedule = num(meeting, "schedule_version");
            boolean joined = Boolean.TRUE.equals(jdbc.queryForObject("""
                SELECT EXISTS(SELECT 1 FROM workspace_meeting_identities
                  WHERE meeting_id=? AND schedule_version=? AND user_id=? AND session_ref=?
                    AND disabled_at IS NULL AND revoked_at IS NULL)
                """, Boolean.class, id, schedule, actor(auth), currentSession));
            if (!joined) throw failure(404, "RESOURCE_NOT_FOUND");
            if (identity != null && (identity.length() > 64 || !owners.isActiveMediaIdentity(id, schedule, identity))) {
                throw failure(404, "RESOURCE_NOT_FOUND");
            }
            jdbc.update("UPDATE workspace_meetings SET presentation_pin_identity=? WHERE id=?", identity, id);
        });
    }
    public Operation prepareOpen(Authentication auth,String id,String key,Open input){return tx.execute(s->{var r=row(id);var a=access(auth,r);host(auth,r);window(auth,a,r,true);return ledger.execute(command(auth,a,"MEETING_OPEN",key,id,input,200),Operation.class,()->{cas(r,input.expectedVersion());if(!"SCHEDULED".equals(r.get("state"))||!"ABSENT".equals(r.get("media_desired")))throw failure(409,"STATE_CONFLICT");long fence=num(r,"media_fence")+1;String room="utb-"+UUID.randomUUID();jdbc.update("UPDATE workspace_meetings SET room_ref=?,media_fence=?,media_desired='PRESENT',media_enforcement='PENDING',version=version+1 WHERE id=?",room,fence,id);return enqueue(id,"OPEN",null,fence,num(r,"schedule_version"));},Operation::id);});}
    public MeetingScheduleService.Meeting opened(Authentication auth,String id){return tx.execute(s->{var r=row(id);access(auth,r);host(auth,r);if(!"OPEN".equals(r.get("state"))||!"CONFIRMED".equals(r.get("media_enforcement"))||!"PRESENT".equals(r.get("media_desired")))throw failure(503,"MEDIA_PROVIDER_UNAVAILABLE");return calendar.get(auth,UUID.fromString(id));});}
    public Admission request(Authentication auth, String id, String key, Request input) {
        return tx.execute(status -> {
            var meeting = row(id);
            var access = access(auth, meeting);
            eligible(auth, access, meeting);
            if (num(meeting, "schedule_version") != input.scheduleVersion()) throw failure(409, "VERSION_CONFLICT");
            return ledger.execute(command(auth, access, "MEETING_ADMISSION", key, id, input, 201), Admission.class, () -> {
                expire(id);
                String user = actor(auth);
                boolean approved = user.equals(meeting.get("host_user_id"))
                    || owners.canReturn(access.ownerType(), meeting.get("state").toString(), id, input.scheduleVersion(), user);
                var openRequests = jdbc.queryForList("""
                    SELECT * FROM workspace_meeting_admissions
                    WHERE meeting_id=? AND schedule_version=? AND user_id=? AND state IN ('WAITING','APPROVED') FOR UPDATE
                    """, id, input.scheduleVersion(), user);
                var now = Instant.now();
                var until = min(now.plusSeconds(approved ? 60 : 300), cutoff(auth, access, meeting));
                if (!openRequests.isEmpty()) {
                    var existing = admission(openRequests.getFirst());
                    if (!approved || !existing.state().equals("WAITING")) return existing;
                    jdbc.update("""
                        UPDATE workspace_meeting_admissions SET state='APPROVED',version=version+1,approved_at=?,expires_at=? WHERE id=?
                        """, utc(now), utc(until), existing.id());
                    return admission(admissionRow(id, existing.id()));
                }
                String admissionId = UUID.randomUUID().toString();
                jdbc.update("""
                    INSERT INTO workspace_meeting_admissions(id,meeting_id,schedule_version,user_id,state,requested_at,approved_at,expires_at)
                    VALUES(?,?,?,?,?,?,?,?)
                    """, admissionId, id, input.scheduleVersion(), user, approved ? "APPROVED" : "WAITING", utc(now), approved ? utc(now) : null, utc(until));
                event(auth, access, meeting, "MEETING_ADMISSION_REQUESTED");
                return admission(admissionRow(id, admissionId));
            }, Admission::id);
        });
    }
    public Queue queue(Authentication auth,String id){return tx.execute(s->{var r=row(id);access(auth,r);host(auth,r);expire(id);return new Queue(jdbc.queryForList("SELECT * FROM workspace_meeting_admissions WHERE meeting_id=? AND schedule_version=? AND state='WAITING' ORDER BY requested_at,id LIMIT 100",id,num(r,"schedule_version")).stream().map(this::admission).toList());});}
    public Admission ownAdmission(Authentication auth,String id,String aid){return tx.execute(s->{var r=row(id);access(auth,r);invite(auth,r);expire(id);var ar=admissionRow(id,aid);if(!actor(auth).equals(ar.get("user_id")))throw failure(404,"RESOURCE_NOT_FOUND");return admission(ar);});}
    public Admission decide(Authentication auth,String id,String aid,String key,Decision input){return tx.execute(s->{var r=row(id);var a=access(auth,r);host(auth,r);window(auth,a,r,true);expire(id);return ledger.execute(command(auth,a,"MEETING_ADMISSION_DECIDE",key,id,Map.of("admissionId",aid,"input",input),200),Admission.class,()->{var ar=admissionRow(id,aid);if(num(ar,"version")!=input.expectedVersion())throw failure(409,"VERSION_CONFLICT");if(!"WAITING".equals(ar.get("state"))||num(ar,"schedule_version")!=num(r,"schedule_version"))throw failure(409,"ADMISSION_EXPIRED");
        var subject=core.currentSubject(ar.get("user_id").toString()).orElseThrow(()->failure(404,"RESOURCE_NOT_FOUND"));var owner=access(subject,r);eligible(subject,owner,r);var now=Instant.now();boolean approve="APPROVE".equals(input.decision());jdbc.update("UPDATE workspace_meeting_admissions SET state=?,version=version+1,approved_at=?,expires_at=? WHERE id=?",approve?"APPROVED":"DENIED",approve?utc(now):null,utc(approve?min(now.plusSeconds(60),cutoff(subject,owner,r)):now),aid);event(auth,a,r,approve?"MEETING_ADMISSION_APPROVED":"MEETING_ADMISSION_DENIED");return admission(admissionRow(id,aid));},Admission::id);});}
    public Credential join(Authentication auth,String sessionId,String id,String key,Join input){return tx.execute(s->{
        if(key==null||!key.matches("[A-Za-z0-9_.:-]{8,128}"))throw failure(400,"SCHEMA_VALIDATION");var r=row(id);var a=access(auth,r);eligible(auth,a,r);if(!"OPEN".equals(r.get("state"))||!"PRESENT".equals(r.get("media_desired"))||!"CONFIRMED".equals(r.get("media_enforcement")))throw failure(409,"MEDIA_NOT_READY");if(num(r,"schedule_version")!=input.scheduleVersion())throw failure(409,"VERSION_CONFLICT");
        String session=session(sessionId,actor(auth));String hash=OperationLedger.payloadHash(Map.of("meetingId",id,"input",input));String aad=actor(auth)+"|"+key+"|"+id+"|"+session+"|"+input.scheduleVersion()+"|"+num(r,"media_fence");var old=jdbc.queryForList("SELECT * FROM workspace_meeting_join_receipts WHERE user_id=? AND idempotency_key=? FOR UPDATE",actor(auth),key);
        if(!old.isEmpty()){var p=old.getFirst();if(!hash.equals(p.get("payload_hash")))throw failure(409,"IDEMPOTENCY_KEY_REUSED");if(!session.equals(p.get("session_ref"))||num(p,"media_fence")!=num(r,"media_fence")||p.get("ciphertext")==null||!Instant.now().isBefore(time(p,"expires_at")))throw failure(409,"JOIN_CREDENTIAL_EXPIRED");var identities=jdbc.queryForList("SELECT disabled_at FROM workspace_meeting_identities WHERE identity_ref=? FOR UPDATE",p.get("identity_ref"));if(identities.isEmpty()||identities.getFirst().get("disabled_at")!=null)throw failure(409,"JOIN_CREDENTIAL_EXPIRED");return JSON.readValue(cipher.open(p.get("ciphertext").toString(),aad),Credential.class);}
        expire(id);var ar=admissionRow(id,input.admissionId().toString());if(!actor(auth).equals(ar.get("user_id"))||num(ar,"schedule_version")!=input.scheduleVersion())throw failure(404,"RESOURCE_NOT_FOUND");if(!"APPROVED".equals(ar.get("state"))||!Instant.now().isBefore(time(ar,"expires_at")))throw failure(409,"ADMISSION_EXPIRED");
        if(jdbc.queryForObject("SELECT COUNT(*) FROM workspace_meeting_identities WHERE meeting_id=? AND user_id=? AND revoked_at IS NULL",Integer.class,id,actor(auth))>0)throw failure(409,"MEDIA_SESSION_ACTIVE");
        var now=Instant.now().truncatedTo(java.time.temporal.ChronoUnit.SECONDS);var until=min(now.plusSeconds(90),cutoff(auth,a,r));String identity="p-"+UUID.randomUUID();var credential=new Credential(provider.serverUrl(),provider.token(r.get("room_ref").toString(),identity,until),until,identity);
        jdbc.update("UPDATE workspace_meeting_admissions SET state='CONSUMED',version=version+1 WHERE id=?",input.admissionId().toString());jdbc.update("INSERT INTO workspace_meeting_identities(identity_ref,meeting_id,schedule_version,user_id,session_ref,security_version,issued_at,credential_until) VALUES(?,?,?,?,?,?,?,?)",identity,id,input.scheduleVersion(),actor(auth),session,((AppPrincipal)auth.getPrincipal()).securityVersion(),utc(now),utc(until));
        jdbc.update("INSERT INTO workspace_meeting_join_receipts(user_id,idempotency_key,payload_hash,meeting_id,identity_ref,session_ref,schedule_version,media_fence,ciphertext,expires_at) VALUES(?,?,?,?,?,?,?,?,?,?)",actor(auth),key,hash,id,identity,session,input.scheduleVersion(),num(r,"media_fence"),cipher.seal(JSON.writeValueAsString(credential),aad),utc(until));event(auth,a,r,"MEETING_JOIN_ISSUED");return credential;
    });}
    public Operation remove(Authentication auth,String id,String user,String key,MeetingInputs.Cancel input){return tx.execute(s->{var r=row(id);var a=access(auth,r);host(auth,r);if(actor(auth).equals(user))throw failure(422,"HOST_REMOVAL_FORBIDDEN");return ledger.execute(command(auth,a,"MEETING_REMOVE",key,id,Map.of("userId",user,"input",input),202),Operation.class,()->{cas(r,input.expectedVersion());if(!"OPEN".equals(r.get("state")))throw failure(409,"STATE_CONFLICT");if(jdbc.update("UPDATE workspace_meeting_participants SET removed_at=UTC_TIMESTAMP(6) WHERE meeting_id=? AND schedule_version=? AND user_id=? AND removed_at IS NULL",id,num(r,"schedule_version"),user)!=1)throw failure(404,"RESOURCE_NOT_FOUND");invalidate(id,user);disable(id,user);jdbc.update("UPDATE workspace_meetings SET version=version+1 WHERE id=?",id);event(auth,a,r,"MEETING_PARTICIPANT_REMOVED");return withReason(enqueue(id,"REMOVE",user,num(r,"media_fence"),num(r,"schedule_version")),input);},Operation::id);});}
    public Operation end(Authentication auth,String id,String key,MeetingInputs.Cancel input){return tx.execute(s->{var r=row(id);var a=access(auth,r);host(auth,r);return ledger.execute(command(auth,a,"MEETING_END",key,id,input,202),Operation.class,()->{cas(r,input.expectedVersion());if(!"OPEN".equals(r.get("state")))throw failure(409,"STATE_CONFLICT");var op=endLocked(r);event(auth,a,r,"MEETING_END_REQUESTED");return withReason(op,input);},Operation::id);});}
    /** Leaving closes the active connection. Group re-entry retains the consumed approval for this schedule. */
    public Operation leave(Authentication auth,String id,String key){return tx.execute(s->{var r=row(id);var a=access(auth,r);invite(auth,r);return ledger.execute(command(auth,a,"MEETING_LEAVE",key,id,Map.of(),202),Operation.class,()->{disable(id,actor(auth));invalidate(id,actor(auth));return enqueue(id,"REMOVE",actor(auth),num(r,"media_fence"),num(r,"schedule_version"));},Operation::id);});}
    public Operation operation(Authentication auth,String id,String op){return tx.execute(s->{var r=row(id);access(auth,r);invite(auth,r);var jobs=jdbc.queryForList("SELECT * FROM workspace_meeting_media_jobs WHERE meeting_id=? AND id=?",id,op);if(jobs.isEmpty())throw failure(404,"RESOURCE_NOT_FOUND");var j=jobs.getFirst();if(!actor(auth).equals(r.get("host_user_id"))&&!actor(auth).equals(j.get("target_user")))throw failure(404,"RESOURCE_NOT_FOUND");return operation(j);});}
    Map<String,Object> row(String id){var refs=jdbc.queryForList("SELECT owner_type,owner_id FROM workspace_meetings WHERE id=?",id);if(refs.isEmpty())throw failure(404,"RESOURCE_NOT_FOUND");owners.lockBoundary(refs.getFirst().get("owner_type").toString(),refs.getFirst().get("owner_id").toString());var rows=jdbc.queryForList("SELECT * FROM workspace_meetings WHERE id=? FOR UPDATE",id);if(rows.isEmpty())throw failure(404,"RESOURCE_NOT_FOUND");return rows.getFirst();}
    void ownerOpened(Authentication auth,GroupConversationOwner.Access a){owners.opened(auth,a);}
    GroupConversationOwner.Access access(Authentication auth,Map<String,Object> r){return owners.require(auth,r.get("owner_type").toString(),r.get("owner_id").toString());}
    void invite(Authentication auth,Map<String,Object> r){if(jdbc.queryForObject("SELECT COUNT(*) FROM workspace_meeting_participants WHERE meeting_id=? AND schedule_version=? AND user_id=? AND removed_at IS NULL",Integer.class,r.get("id"),num(r,"schedule_version"),actor(auth))!=1)throw failure(404,"RESOURCE_NOT_FOUND");}
    void host(Authentication auth,Map<String,Object> r){invite(auth,r);if(!actor(auth).equals(r.get("host_user_id")))throw failure(404,"RESOURCE_NOT_FOUND");}
    void eligible(Authentication auth,GroupConversationOwner.Access a,Map<String,Object> r){invite(auth,r);window(auth,a,r,actor(auth).equals(r.get("host_user_id")));if(Set.of("ENDING","ENDED","CANCELLED").contains(r.get("state")))throw failure(409,"STATE_CONFLICT");if(!actor(auth).equals(r.get("host_user_id"))){var response=jdbc.queryForObject("SELECT response FROM workspace_meeting_participants WHERE meeting_id=? AND schedule_version=? AND user_id=?",String.class,r.get("id"),num(r,"schedule_version"),actor(auth));if(response==null||"DECLINE".equals(response))throw failure(409,"RSVP_REQUIRED");}}
    void window(Authentication auth,GroupConversationOwner.Access a,Map<String,Object> r,boolean host){if(Instant.now().isBefore(requiredTime(r,"starts_at").minusSeconds(host?900:600))||!Instant.now().isBefore(cutoff(auth,a,r)))throw failure(409,"JOIN_WINDOW_CLOSED");}
    Instant cutoff(Authentication auth,GroupConversationOwner.Access a,Map<String,Object> r){return min(requiredTime(r,"ends_at").plusSeconds(900),owners.mediaUntil(auth,a));}
    void cas(Map<String,Object> r,long expected){if(num(r,"version")!=expected||expected>=9_007_199_254_740_991L)throw failure(409,"VERSION_CONFLICT");}
    String session(String id,String user){var rows=jdbc.queryForList("SELECT PRIMARY_ID FROM SPRING_SESSION WHERE SESSION_ID=? AND PRINCIPAL_NAME=(SELECT email FROM users WHERE id=?) AND EXPIRY_TIME>? FOR SHARE",id,user,System.currentTimeMillis());if(rows.isEmpty())throw failure(401,"SESSION_EXPIRED");return rows.getFirst().get("PRIMARY_ID").toString();}
    Map<String,Object> admissionRow(String id,String aid){var rows=jdbc.queryForList("SELECT * FROM workspace_meeting_admissions WHERE meeting_id=? AND id=? FOR UPDATE",id,aid);if(rows.isEmpty())throw failure(404,"RESOURCE_NOT_FOUND");return rows.getFirst();}
    Admission admission(Map<String,Object> r){return new Admission(r.get("id").toString(),r.get("meeting_id").toString(),r.get("user_id").toString(),r.get("state").toString(),time(r,"expires_at"),num(r,"version"),time(r,"requested_at"),time(r,"approved_at"),num(r,"schedule_version"));}
    void expire(String id){jdbc.update("UPDATE workspace_meeting_admissions a JOIN workspace_meetings m ON m.id=a.meeting_id SET a.state='EXPIRED',a.version=a.version+1 WHERE a.meeting_id=? AND a.state IN ('WAITING','APPROVED') AND (a.expires_at<=UTC_TIMESTAMP(6) OR a.schedule_version<>m.schedule_version OR m.state IN ('ENDING','ENDED','CANCELLED'))",id);}
    void invalidate(String id,String user){jdbc.update("UPDATE workspace_meeting_admissions SET state='EXPIRED',version=version+1 WHERE meeting_id=? AND (? IS NULL OR user_id=?) AND state IN ('WAITING','APPROVED')",id,user,user);}
    void disable(String id,String user){jdbc.update("UPDATE workspace_meeting_identities SET disabled_at=COALESCE(disabled_at,UTC_TIMESTAMP(6)) WHERE meeting_id=? AND (? IS NULL OR user_id=?)",id,user,user);jdbc.update("UPDATE workspace_meeting_join_receipts SET ciphertext=NULL WHERE meeting_id=? AND (? IS NULL OR user_id=?)",id,user,user);}
    Operation endLocked(Map<String,Object> r){String id=r.get("id").toString();long fence=num(r,"media_fence")+1;jdbc.update("UPDATE workspace_meetings SET state=IF(state='CANCELLED','CANCELLED','ENDING'),media_desired='ABSENT',media_enforcement='PENDING',media_fence=?,version=version+1 WHERE id=?",fence,id);invalidate(id,null);disable(id,null);return enqueue(id,"END",null,fence,num(r,"schedule_version"));}
    void sourceEnded(Map<String,Object> r){String id=r.get("id").toString();if("SCHEDULED".equals(r.get("state"))){jdbc.update("UPDATE workspace_meetings SET state='CANCELLED' WHERE id=?",id);r.put("state","CANCELLED");}if(r.get("room_ref")!=null){var op=endLocked(r);jdbc.update("UPDATE workspace_meeting_media_jobs SET reason_code='SOURCE_ENDED' WHERE id=?",op.id());}else{invalidate(id,null);jdbc.update("UPDATE workspace_meetings SET version=version+1 WHERE id=?",id);}jdbc.update("UPDATE workspace_meeting_reminders SET state='SUPPRESSED' WHERE meeting_id=? AND state='PENDING'",id);systemAudit(id,"MEETING_SOURCE_ENDED");}
    void systemAudit(String id,String action){var r=jdbc.queryForMap("SELECT version,schedule_version FROM workspace_meetings WHERE id=?",id);audit.workflow(null,action,id,null,Map.of("version",num(r,"version"),"scheduleVersion",num(r,"schedule_version")));}
    Operation enqueue(String id,String kind,String target,long fence,long generation){String job=UUID.randomUUID().toString();jdbc.update("INSERT INTO workspace_meeting_media_jobs(id,meeting_id,kind,target_user,media_fence,schedule_version,next_at,created_at) VALUES(?,?,?,?,?,?,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))",job,id,kind,target,fence,generation);return new Operation(job,"PENDING",id,job);}
    Operation operation(Map<String,Object> r){return new Operation(r.get("id").toString(),Set.of("PENDING","RUNNING").contains(r.get("state"))?"PENDING":r.get("state").toString(),r.get("meeting_id").toString(),r.get("id").toString());}
    private OperationLedger.Command command(Authentication auth,GroupConversationOwner.Access a,String op,String key,String id,Object input,int status){return new OperationLedger.Command(actor(auth),a.enterpriseOrgId(),op,key,Map.of("meetingId",id,"input",input),status);}
    private Operation withReason(Operation op,MeetingInputs.Cancel input){jdbc.update("UPDATE workspace_meeting_media_jobs SET reason_code=?,decision_ref=? WHERE id=?",input.reasonCode(),input.decisionRef(),op.id());return op;}
    private void event(Authentication auth,GroupConversationOwner.Access a,Map<String,Object> r,String type){var current=jdbc.queryForMap("SELECT version,schedule_version FROM workspace_meetings WHERE id=?",r.get("id"));audit.workflow(actor(auth),type,r.get("id").toString(),a.schoolOrgId(),Map.of("version",num(current,"version"),"scheduleVersion",num(current,"schedule_version")));}
    static long num(Map<String,Object> r,String k){return ((Number)r.get(k)).longValue();}
    static Instant time(Map<String,Object> r,String k){var v=r.get(k);return v==null?null:v instanceof java.sql.Timestamp t?t.toLocalDateTime().toInstant(ZoneOffset.UTC):((LocalDateTime)v).toInstant(ZoneOffset.UTC);}
    static Instant requiredTime(Map<String,Object> r,String k){return Objects.requireNonNull(time(r,k),k);}
    static Instant min(Instant a,Instant b){return a.isBefore(b)?a:b;}
}
