package vn.utbridora.auth.notifications;

import java.time.*;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import static vn.utbridora.auth.notifications.NotificationStore.*;

/** Automatic business mail: no recipient opt-in or email-send grant. Business access is still required. */
@Service
public class NotificationMailQueue {
    final JdbcTemplate jdbc;final NotificationAccess access;final NotificationTargets targets;final NotificationReminders reminders;
    public NotificationMailQueue(JdbcTemplate j,NotificationAccess a,NotificationTargets t,NotificationReminders r){jdbc=j;access=a;targets=t;reminders=r;}
    public record Lease(String id,String token,long fence){}
    public record Send(String email,String messageId,String title,String href){}
    @Transactional public Lease claim(){
        jdbc.update("UPDATE notification_center_mail SET state=IF(attempts>=5,'FAILED','QUEUED'),lease_token=NULL,lease_until=NULL,fence=fence+1,last_error='DELIVERY_UNKNOWN' WHERE state='LEASED' AND lease_until<=UTC_TIMESTAMP(6)");
        var rows=jdbc.queryForList("SELECT * FROM notification_center_mail WHERE state='QUEUED' AND attempts<5 AND next_at<=UTC_TIMESTAMP(6) ORDER BY next_at,id LIMIT 1 FOR UPDATE SKIP LOCKED");
        if(rows.isEmpty())return null;var r=rows.getFirst();String token=UUID.randomUUID().toString();long fence=num(r,"fence")+1;
        jdbc.update("UPDATE notification_center_mail SET state='LEASED',lease_token=?,lease_until=DATE_ADD(UTC_TIMESTAMP(6),INTERVAL 60 SECOND),fence=? WHERE id=?",token,fence,r.get("id"));return new Lease(str(r,"id"),token,fence);
    }
    @Transactional public Send prepare(Lease lease){
        var rows=jdbc.queryForList("SELECT d.bucket_key,n.*,u.email FROM notification_center_mail d JOIN notification_center_items n ON n.id=d.notification_id JOIN users u ON u.id=n.recipient_id WHERE d.id=? AND d.state='LEASED' AND d.lease_token=? AND d.fence=? AND d.lease_until>UTC_TIMESTAMP(6) FOR UPDATE",lease.id(),lease.token(),lease.fence());
        if(rows.isEmpty())return null;var n=rows.getFirst();var subject=access.core.currentSubject(str(n,"recipient_id")).orElse(null);
        if(subject==null||!access.current(subject,n)||!reminders.currentForMail(n)){suppress(lease,"RESOURCE_NO_LONGER_CURRENT");return null;}
        if(str(n,"bucket_key").startsWith("CHAT:")){
            long end=Long.parseLong(str(n,"bucket_key").substring(str(n,"bucket_key").lastIndexOf(':')+1));
            long unread=jdbc.queryForObject("SELECT COUNT(*) FROM collaboration_messages m JOIN collaboration_conversations c ON c.id=m.conversation_id WHERE c.owner_type=? AND c.owner_id=? AND m.sender_id<>? AND m.created_at>=? AND m.created_at<? AND m.sequence>COALESCE((SELECT through_sequence FROM collaboration_read_cursors WHERE conversation_id=c.id AND user_id=?),0)",Long.class,n.get("owner_type"),n.get("owner_id"),n.get("recipient_id"),vn.utbridora.auth.operations.WorkflowValues.utc(Instant.ofEpochSecond(end-900)),vn.utbridora.auth.operations.WorkflowValues.utc(Instant.ofEpochSecond(end)),n.get("recipient_id"));
            if(unread==0){suppress(lease,"CHAT_ALREADY_READ");return null;}
        }
        jdbc.update("UPDATE notification_center_mail SET attempts=attempts+1 WHERE id=? AND lease_token=? AND fence=?",lease.id(),lease.token(),lease.fence());
        return new Send(str(n,"email"),lease.id(),str(n,"bucket_key").startsWith("CHAT:")?"Bạn có tin nhắn chưa đọc":str(n,"title"),targets.href(subject,n));
    }
    @Transactional public void finish(Lease lease,boolean accepted){
        jdbc.update("UPDATE notification_center_mail SET state=IF(?, 'SENT',IF(attempts>=5,'FAILED','QUEUED')),last_error=?,sent_at=IF(?,UTC_TIMESTAMP(6),NULL),lease_token=NULL,lease_until=NULL,next_at=DATE_ADD(UTC_TIMESTAMP(6),INTERVAL 30 SECOND) WHERE id=? AND state='LEASED' AND lease_token=? AND fence=? AND lease_until>UTC_TIMESTAMP(6)",accepted,accepted?null:"SMTP_UNAVAILABLE",accepted,lease.id(),lease.token(),lease.fence());
    }
    void suppress(Lease lease,String reason){jdbc.update("UPDATE notification_center_mail SET state='SUPPRESSED',last_error=?,lease_token=NULL,lease_until=NULL WHERE id=? AND state='LEASED' AND lease_token=? AND fence=?",reason,lease.id(),lease.token(),lease.fence());}
}
