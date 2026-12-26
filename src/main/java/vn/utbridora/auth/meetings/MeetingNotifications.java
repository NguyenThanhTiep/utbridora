package vn.utbridora.auth.meetings;
import java.time.*;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import vn.utbridora.auth.collaboration.GroupConversationOwner;
import static vn.utbridora.auth.operations.WorkflowValues.utc;
/** Generic inbox metadata in the calendar TX. Reminder generations are independently suppressed/rechecked. */
@Component @ConditionalOnProperty(name="app.meetings.enabled",havingValue="true")
public class MeetingNotifications {
    private final JdbcTemplate jdbc;private final GroupConversationOwner groups;private final TransactionTemplate tx;private final boolean enabled;
    private final GroupMeetingOwner owners;
    private final vn.utbridora.auth.authorization.AuthorizationPolicy core;
    public MeetingNotifications(JdbcTemplate jdbc,GroupConversationOwner groups,PlatformTransactionManager manager,@Value("${app.meetings.reminders-enabled:false}")boolean enabled,@org.springframework.context.annotation.Lazy GroupMeetingOwner owners,@org.springframework.context.annotation.Lazy vn.utbridora.auth.authorization.AuthorizationPolicy core){this.jdbc=jdbc;this.groups=groups;tx=new TransactionTemplate(manager);this.enabled=enabled;this.owners=owners;this.core=core;}
    public void changed(String event,String id,String type,long version,long generation,GroupConversationOwner.Access a){
        if(type.equals("MEETING_SCHEDULED")||type.equals("MEETING_RESCHEDULED")){jdbc.update("UPDATE workspace_meeting_reminders SET state='SUPPRESSED' WHERE meeting_id=? AND state='PENDING'",id);jdbc.update("INSERT INTO workspace_meeting_reminders(meeting_id,schedule_version,event_id,due_at) SELECT id,?,?,DATE_SUB(starts_at,INTERVAL 15 MINUTE) FROM workspace_meetings WHERE id=?",generation,UUID.randomUUID().toString(),id);}
        if(type.equals("MEETING_CANCELLED"))jdbc.update("UPDATE workspace_meeting_reminders SET state='SUPPRESSED' WHERE meeting_id=? AND state='PENDING'",id);
        if(!type.equals("MEETING_SCHEDULED")) return;
        fanout(event,id,generation,version,"Bạn có lời mời họp mới",a,false,true);
    }
    private void fanout(String event,String id,long generation,long version,String title,GroupConversationOwner.Access a,boolean hostOnly,boolean excludeOrganizer){
        jdbc.update("INSERT IGNORE INTO collaboration_conversations(id,owner_type,owner_id,created_at) VALUES(?,?,?,UTC_TIMESTAMP(6))",UUID.randomUUID().toString(),a.ownerType(),a.ownerId());String conversation=jdbc.queryForObject("SELECT id FROM collaboration_conversations WHERE owner_type=? AND owner_id=?",String.class,a.ownerType(),a.ownerId());
        var allowed=a.members().stream().map(GroupConversationOwner.Member::userId).collect(java.util.stream.Collectors.toSet());
        for(String recipient:jdbc.queryForList("SELECT p.user_id FROM workspace_meeting_participants p JOIN workspace_meetings m ON m.id=p.meeting_id WHERE p.meeting_id=? AND p.schedule_version=? AND p.removed_at IS NULL AND (?=false OR p.user_id=m.host_user_id) AND (?=false OR p.user_id<>m.organizer_id)",String.class,id,generation,hostOnly,excludeOrganizer))if(allowed.contains(recipient)){
            jdbc.update("INSERT IGNORE INTO collaboration_notifications(id,event_id,recipient_id,conversation_id,safe_title,created_at,notification_type,resource_type,resource_id,schedule_version) VALUES(?,?,?,?,?,UTC_TIMESTAMP(6),'MEETING_CHANGED','MEETING',?,?)",UUID.randomUUID().toString(),event,recipient,conversation,title,id,generation);
            jdbc.update("INSERT IGNORE INTO collaboration_recipient_events(id,event_id,recipient_id,recipient_security_version,conversation_id,event_type,resource_version,created_at) SELECT ?,?,?,security_version,?,'NOTIFICATION_CREATED',?,UTC_TIMESTAMP(6) FROM users WHERE id=? AND status='ACTIVE'",UUID.randomUUID().toString(),event,recipient,conversation,version,recipient);
        }
    }
    @Scheduled(fixedDelayString="${app.meetings.reminder-delay-ms:30000}") public void tick(){if(enabled)deliverDue();}
    public void deliverDue(){for(String id:jdbc.queryForList("SELECT DISTINCT meeting_id FROM workspace_meeting_reminders WHERE state='PENDING' AND due_at<=UTC_TIMESTAMP(6) ORDER BY meeting_id LIMIT 100",String.class))tx.executeWithoutResult(s->{var scope=jdbc.queryForMap("SELECT owner_type,owner_id FROM workspace_meetings WHERE id=?",id);groups.lockBoundary(scope.get("owner_type").toString(),scope.get("owner_id").toString());var m=jdbc.queryForMap("SELECT * FROM workspace_meetings WHERE id=? FOR UPDATE",id);for(var r:jdbc.queryForList("SELECT * FROM workspace_meeting_reminders WHERE meeting_id=? AND state='PENDING' AND due_at<=UTC_TIMESTAMP(6) FOR UPDATE",id)){
        boolean valid=Objects.equals(r.get("schedule_version"),m.get("schedule_version"))&&Set.of("SCHEDULED","OPEN").contains(m.get("state"))&&Instant.now().isBefore(MeetingMediaService.time(m,"ends_at"));GroupConversationOwner.Access a=null;
        try{if(valid){var subject=core.currentSubject(m.get("host_user_id").toString()).orElseThrow();a=owners.require(subject,m.get("owner_type").toString(),m.get("owner_id").toString());valid=a.canSend()&&a.members().stream().anyMatch(x->x.userId().equals(m.get("host_user_id")));if(valid&&!"GROUP".equals(m.get("owner_type")))valid=Instant.now().isBefore(owners.mediaUntil(subject,a));}}catch(RuntimeException revoked){valid=false;}
        if(valid)fanout(r.get("event_id").toString(),id,MeetingMediaService.num(m,"schedule_version"),MeetingMediaService.num(m,"version"),"Cuộc họp sắp bắt đầu",a,false,false);jdbc.update("UPDATE workspace_meeting_reminders SET state=? WHERE meeting_id=? AND schedule_version=?",valid?"DONE":"SUPPRESSED",id,r.get("schedule_version"));
    }});}
}
