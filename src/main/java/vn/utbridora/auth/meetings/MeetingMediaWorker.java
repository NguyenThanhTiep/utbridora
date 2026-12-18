package vn.utbridora.auth.meetings;

import java.time.*;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import vn.utbridora.auth.authorization.AuthorizationPolicy;
import static vn.utbridora.auth.meetings.MeetingMediaService.*;
import static vn.utbridora.auth.operations.WorkflowValues.utc;

/** Durable bounded leases. Provider timeout means DEGRADED, never permission to join or ENDED. */
@Component @ConditionalOnProperty(name="app.meetings.media-enabled",havingValue="true")
public class MeetingMediaWorker {
    private final MeetingMediaService service;private final JdbcTemplate jdbc;private final MeetingProvider provider;private final AuthorizationPolicy core;private final boolean enabled;
    private String scanAfter="";
    record Claim(String id,String meeting,String kind,String target,long fence,long generation,String lease,String room,int attempts){}
    public MeetingMediaWorker(MeetingMediaService service,JdbcTemplate jdbc,MeetingProvider provider,AuthorizationPolicy core,@Value("${app.meetings.worker-enabled:false}")boolean enabled){this.service=service;this.jdbc=jdbc;this.provider=provider;this.core=core;this.enabled=enabled;}
    @Scheduled(fixedDelayString="${app.meetings.worker-delay-ms:3000}") public void tick(){if(!enabled)return;try{reconcile();for(String id:jdbc.queryForList("SELECT id FROM workspace_meeting_media_jobs WHERE (state IN ('PENDING','FAILED') AND next_at<=UTC_TIMESTAMP(6)) OR (state='RUNNING' AND lease_until<UTC_TIMESTAMP(6)) ORDER BY next_at,id LIMIT 5",String.class))process(id);}catch(RuntimeException unavailable){/* no provider payloads, credentials or bodies in logs */}}
    public void process(String id){
        Claim c=claim(id);if(c==null)return;boolean created=false;
        try{
            if("OPEN".equals(c.kind)){created=true;provider.create(c.room);}
            else{
                var identities=jdbc.queryForList("""
                    SELECT identity_ref,issued_at FROM workspace_meeting_identities
                    WHERE meeting_id=? AND schedule_version=? AND (? IS NULL OR user_id=?) AND revoked_at IS NULL
                      AND (?<>'REMOVE' OR disabled_at IS NOT NULL)
                    ORDER BY identity_ref
                    """,c.meeting,c.generation,c.target,c.target,c.kind);
                for(var identity:identities){if(!current(c))return;long cutoff=Instant.now().getEpochSecond()+1;if(cutoff<=time(identity,"issued_at").getEpochSecond()||cutoff-time(identity,"issued_at").getEpochSecond()<-59)throw new IllegalStateException("CLOCK_SKEW");provider.remove(c.room,identity.get("identity_ref").toString(),cutoff);ack(c,identity.get("identity_ref").toString());}
                if("END".equals(c.kind)){if(!current(c))return;provider.delete(c.room);if(!provider.absent(c.room))throw new IllegalStateException("MEDIA_ROOM_PRESENT");}
            }
            complete(c);
        }catch(RuntimeException unavailable){failed(c);}
        finally{if(created)compensateLateOpen(c);}
    }
    private Claim claim(String id){return service.tx.execute(s->{
        var refs=jdbc.queryForList("SELECT meeting_id FROM workspace_meeting_media_jobs WHERE id=?",id);if(refs.isEmpty())return null;var m=service.row(refs.getFirst().get("meeting_id").toString());var j=jdbc.queryForMap("SELECT * FROM workspace_meeting_media_jobs WHERE id=? FOR UPDATE",id);
        if("CONFIRMED".equals(j.get("state"))||"RUNNING".equals(j.get("state"))&&Instant.now().isBefore(time(j,"lease_until")))return null;
        if(!"RUNNING".equals(j.get("state"))&&Instant.now().isBefore(time(j,"next_at")))return null;
        if(num(j,"media_fence")!=num(m,"media_fence")||num(j,"schedule_version")!=num(m,"schedule_version")){boolean done=Set.of("ENDED","CANCELLED").contains(m.get("state"))&&"CONFIRMED".equals(m.get("media_enforcement"));jdbc.update("UPDATE workspace_meeting_media_jobs SET state=?,error_code='SUPERSEDED',next_at=DATE_ADD(UTC_TIMESTAMP(6),INTERVAL 30 SECOND) WHERE id=?",done?"CONFIRMED":"FAILED",id);return null;}
        String lease=UUID.randomUUID().toString();jdbc.update("UPDATE workspace_meeting_media_jobs SET state='RUNNING',attempts=attempts+1,lease_ref=?,lease_until=DATE_ADD(UTC_TIMESTAMP(6),INTERVAL 300 SECOND) WHERE id=?",lease,id);
        return new Claim(id,m.get("id").toString(),j.get("kind").toString(),j.get("target_user")==null?null:j.get("target_user").toString(),num(j,"media_fence"),num(j,"schedule_version"),lease,m.get("room_ref")==null?null:m.get("room_ref").toString(),((Number)j.get("attempts")).intValue()+1);
    });}
    private boolean matching(Claim c,Map<String,Object> m){return num(m,"media_fence")==c.fence&&num(m,"schedule_version")==c.generation&&jdbc.queryForObject("SELECT COUNT(*) FROM workspace_meeting_media_jobs WHERE id=? AND state='RUNNING' AND lease_ref=? AND lease_until>UTC_TIMESTAMP(6)",Integer.class,c.id,c.lease)==1;}
    private boolean current(Claim c){return Boolean.TRUE.equals(service.tx.execute(s->matching(c,service.row(c.meeting))));}
    private void ack(Claim c,String identity){service.tx.executeWithoutResult(s->{var m=service.row(c.meeting);if(matching(c,m))jdbc.update("UPDATE workspace_meeting_identities SET revoked_at=UTC_TIMESTAMP(6),presence='ABSENT' WHERE identity_ref=?",identity);});}
    private void complete(Claim c){service.tx.executeWithoutResult(s->{var m=service.row(c.meeting);if(!matching(c,m))return;
        if("OPEN".equals(c.kind)){if(!"PRESENT".equals(m.get("media_desired"))||!"SCHEDULED".equals(m.get("state")))return;
            try{var host=core.currentSubject(m.get("host_user_id").toString()).orElseThrow();var a=service.access(host,m);service.host(host,m);service.window(host,a,m,true);service.ownerOpened(host,a);}
            catch(RuntimeException revoked){service.endLocked(m);return;}
            jdbc.update("UPDATE workspace_meetings SET state='OPEN',media_enforcement='CONFIRMED',version=version+1 WHERE id=?",c.meeting);
        }else if("END".equals(c.kind)){if(jdbc.queryForObject("SELECT COUNT(*) FROM workspace_meeting_media_jobs WHERE meeting_id=? AND kind='OPEN' AND state='RUNNING' AND lease_until>UTC_TIMESTAMP(6)",Integer.class,c.meeting)>0)throw new IllegalStateException("OPEN_STILL_RUNNING");if(jdbc.queryForObject("SELECT COUNT(*) FROM workspace_meeting_identities WHERE meeting_id=? AND schedule_version=? AND revoked_at IS NULL",Integer.class,c.meeting,c.generation)>0)throw new IllegalStateException("REVOCATION_PENDING");
            jdbc.update("UPDATE workspace_meetings SET state=IF(state='CANCELLED','CANCELLED','ENDED'),media_enforcement='CONFIRMED',version=version+1 WHERE id=? AND media_desired='ABSENT' AND (state='ENDING' OR media_enforcement<>'CONFIRMED')",c.meeting);
        }
        jdbc.update("UPDATE workspace_meeting_media_jobs SET state='CONFIRMED',lease_ref=NULL,lease_until=NULL,error_code=NULL WHERE id=? AND lease_ref=?",c.id,c.lease);
        service.systemAudit(c.meeting,"MEETING_MEDIA_CONFIRMED");
    });}
    private void failed(Claim c){service.tx.executeWithoutResult(s->{var m=service.row(c.meeting);if(!matching(c,m))return;long delay=switch(c.attempts){case 1->1;case 2->5;case 3->15;case 4->60;default->30;};jdbc.update("UPDATE workspace_meeting_media_jobs SET state='FAILED',error_code='MEDIA_PROVIDER_UNAVAILABLE',lease_ref=NULL,lease_until=NULL,next_at=? WHERE id=? AND lease_ref=?",utc(Instant.now().plusSeconds(delay)),c.id,c.lease);if(!"REMOVE".equals(c.kind))jdbc.update("UPDATE workspace_meetings SET media_enforcement='DEGRADED' WHERE id=?",c.meeting);});}
    private void compensateLateOpen(Claim c){service.tx.executeWithoutResult(s->{var m=service.row(c.meeting);if(num(m,"media_fence")!=c.fence||!"PRESENT".equals(m.get("media_desired"))){jdbc.update("UPDATE workspace_meeting_media_jobs SET state='FAILED',error_code='SUPERSEDED',lease_ref=NULL,lease_until=NULL,next_at=DATE_ADD(UTC_TIMESTAMP(6),INTERVAL 30 SECOND) WHERE id=? AND lease_ref=?",c.id,c.lease);jdbc.update("UPDATE workspace_meetings SET media_enforcement='PENDING' WHERE id=?",c.meeting);service.enqueue(c.meeting,"END",null,num(m,"media_fence"),num(m,"schedule_version"));}});}
    /** Includes disconnected/unused identities: logout, parent revoke and source expiry cannot leave credentials live. */
    public synchronized void reconcile(){
        jdbc.update("UPDATE workspace_meeting_join_receipts SET ciphertext=NULL WHERE expires_at<=UTC_TIMESTAMP(6) AND ciphertext IS NOT NULL");
        var batch=jdbc.queryForList("SELECT id FROM workspace_meetings WHERE state IN ('SCHEDULED','OPEN') AND id>? ORDER BY id LIMIT 100",String.class,scanAfter);scanAfter=batch.size()<100?"":batch.getLast();
        for(String id:batch)service.tx.executeWithoutResult(s->{var m=service.row(id);service.expire(id);
            try{var host=core.currentSubject(m.get("host_user_id").toString()).orElseThrow();var a=service.access(host,m);service.host(host,m);if(!Instant.now().isBefore(service.cutoff(host,a,m)))throw new IllegalStateException();}
            catch(RuntimeException revoked){service.sourceEnded(m);return;}
            for(var identity:jdbc.queryForList("SELECT * FROM workspace_meeting_identities WHERE meeting_id=? AND disabled_at IS NULL",id)){
                boolean valid=false;try{var subject=core.currentSubject(identity.get("user_id").toString()).orElseThrow();if(((vn.utbridora.auth.security.AppPrincipal)subject.getPrincipal()).securityVersion()!=num(identity,"security_version"))throw new IllegalStateException();if(jdbc.queryForObject("SELECT COUNT(*) FROM SPRING_SESSION WHERE PRIMARY_ID=? AND EXPIRY_TIME>?",Integer.class,identity.get("session_ref"),System.currentTimeMillis())!=1)throw new IllegalStateException();var a=service.access(subject,m);service.eligible(subject,a,m);valid=true;}catch(RuntimeException revoked){/* deny closed */}
                if(!valid){String user=identity.get("user_id").toString();service.disable(id,user);service.invalidate(id,user);service.enqueue(id,"REMOVE",user,num(m,"media_fence"),num(m,"schedule_version"));}
            }
        });
    }
    public void webhook(MeetingProvider.Event e){service.tx.executeWithoutResult(s->{
        if(!Set.of("participant_joined","participant_left","room_started","room_finished").contains(e.type()))return;
        var refs=jdbc.queryForList("SELECT id FROM workspace_meetings WHERE room_ref=?",e.room());if(refs.isEmpty())return;var m=service.row(refs.getFirst().get("id").toString());
        if(jdbc.queryForObject("SELECT COUNT(*) FROM workspace_meeting_webhooks WHERE event_id=?",Integer.class,e.id())>0)return;
        if(e.identity()!=null&&!e.identity().isBlank()&&jdbc.queryForObject("SELECT COUNT(*) FROM workspace_meeting_identities WHERE meeting_id=? AND schedule_version=? AND identity_ref=?",Integer.class,m.get("id"),num(m,"schedule_version"),e.identity())!=1)return;
        jdbc.update("INSERT INTO workspace_meeting_webhooks(event_id,meeting_id,event_type,occurred_at,received_at) VALUES(?,?,?,?,UTC_TIMESTAMP(6))",e.id(),m.get("id"),e.type(),utc(e.occurredAt()));
        if(e.type().startsWith("participant_"))jdbc.update("UPDATE workspace_meeting_identities SET presence=?,presence_at=? WHERE identity_ref=? AND meeting_id=? AND (presence_at IS NULL OR presence_at<=?)",e.type().equals("participant_joined")?"PRESENT":"ABSENT",utc(e.occurredAt()),e.identity(),m.get("id"),utc(e.occurredAt()));
        // Presence is diagnostic only, never attendance proof or a provider-enforcement confirmation.
    });}
}
