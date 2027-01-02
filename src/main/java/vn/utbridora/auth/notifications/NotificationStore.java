package vn.utbridora.auth.notifications;

import java.time.*;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import static vn.utbridora.auth.operations.WorkflowValues.utc;

/** Only safe event metadata is stored. Unique recipient/event keys make replay harmless. */
@Component
public class NotificationStore {
    final JdbcTemplate jdbc;
    private final org.springframework.transaction.support.TransactionTemplate delivery;
    public NotificationStore(JdbcTemplate jdbc,org.springframework.transaction.PlatformTransactionManager manager){
        this.jdbc=jdbc;delivery=new org.springframework.transaction.support.TransactionTemplate(manager);
        delivery.setPropagationBehavior(org.springframework.transaction.TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }
    /** A committed source may be replayed if its cursor transaction fails. Recipient/event uniqueness makes this safe.
     * Keep recipient/authority/FK locks inside one delivery, never across a source batch. */
    <T> T delivery(java.util.function.Supplier<T> action){return delivery.execute(status->action.get());}
    public record Notice(String key,String source,String sourceId,String category,String resource,String resourceId,
                         String ownerType,String ownerId,String school,String enterprise,String term,
                         String title,String message,Instant createdAt) {}
    public String insert(String user,Notice n,Instant readAt,boolean sendEmail) {
        return insert(user,n,readAt,sendEmail,()->true);
    }
    public String insert(String user,Notice n,Instant readAt,boolean sendEmail,java.util.function.BooleanSupplier authorized) {
        return delivery(()->authorized.getAsBoolean()?insertCurrent(user,n,readAt,sendEmail):null);
    }
    private String insertCurrent(String user,Notice n,Instant readAt,boolean sendEmail) {
        String id=UUID.randomUUID().toString();
        int added=jdbc.update("INSERT IGNORE INTO notification_center_items(id,recipient_id,event_key,source_type,source_id,category,resource_type,resource_id,owner_type,owner_id,school_org_id,enterprise_org_id,term_id,title,message,created_at,read_at) SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,? FROM users WHERE id=? AND status='ACTIVE'",
            id,user,n.key(),n.source(),n.sourceId(),n.category(),n.resource(),n.resourceId(),n.ownerType(),n.ownerId(),n.school(),n.enterprise(),n.term(),n.title(),n.message(),utc(n.createdAt()),readAt==null?null:utc(readAt),user);
        if(added==0){if(readAt!=null)jdbc.update("UPDATE notification_center_items SET read_at=?,version=version+1 WHERE recipient_id=? AND event_key=? AND read_at IS NULL",utc(readAt),user,n.key());return null;}
        Instant start=time(jdbc.queryForMap("SELECT started_at FROM notification_center_settings WHERE id=1"),"started_at");
        // Import old inbox history without sending an old-email burst on first deployment.
        if(sendEmail&&!n.createdAt().isBefore(start)) {
            boolean chat=n.category().equals("chat");
            Instant due=chat?Instant.ofEpochSecond((n.createdAt().getEpochSecond()/900+1)*900):n.createdAt();
            String bucket=chat?"CHAT:"+user+":"+n.ownerId()+":"+due.getEpochSecond():"NOTICE:"+id;
            jdbc.update("INSERT IGNORE INTO notification_center_mail(id,notification_id,recipient_id,bucket_key,next_at,created_at) VALUES(?,?,?,?,?,UTC_TIMESTAMP(6))",
                UUID.randomUUID().toString(),id,user,bucket,utc(due));
        }
        return id;
    }
    boolean processed(String type,String id){return jdbc.queryForObject("SELECT COUNT(*) FROM notification_center_sources WHERE source_type=? AND source_id=?",Integer.class,type,id)>0;}
    void processedNow(String type,String id){jdbc.update("INSERT IGNORE INTO notification_center_sources VALUES(?,?,UTC_TIMESTAMP(6))",type,id);}
    static String str(Map<String,Object> row,String key){Object v=row.get(key);return v==null?null:v.toString();}
    static long num(Map<String,Object> row,String key){return ((Number)row.get(key)).longValue();}
    static Instant time(Map<String,Object> row,String key){Object v=row.get(key);return v==null?null:v instanceof java.sql.Timestamp t?t.toLocalDateTime().toInstant(ZoneOffset.UTC):((LocalDateTime)v).toInstant(ZoneOffset.UTC);}
}
