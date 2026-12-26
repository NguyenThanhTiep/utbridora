package vn.utbridora.auth.notifications;

import java.time.Instant;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import static vn.utbridora.auth.notifications.NotificationStore.*;
import static vn.utbridora.auth.operations.WorkflowValues.failure;

@Service
public class NotificationService {
    final JdbcTemplate jdbc;final NotificationAccess access;final NotificationTargets targets;
    public NotificationService(JdbcTemplate j,NotificationAccess a,NotificationTargets t){jdbc=j;access=a;targets=t;}
    public record Item(String id,String category,String title,String message,Instant createdAt,Instant readAt,long version,boolean available,String schoolOrgId,String enterpriseOrgId,String termId,String emailState){}
    public record Page(List<Item> content,String nextCursor,long unreadCount){}
    private static final String LIST_SQL="SELECT * FROM notification_center_items WHERE recipient_id=?"
        +" AND (?='all' OR (?='unread' AND read_at IS NULL) OR (?='read' AND read_at IS NOT NULL))"
        +" AND (?='' OR category=?)"
        +" AND (? IS NULL OR school_org_id=? OR enterprise_org_id=?)"
        +" AND (? IS NULL OR term_id=?)"
        +" AND (?='' OR LOCATE(?,title)>0 OR LOCATE(?,message)>0)"
        +" AND (? IS NULL OR sequence<?) ORDER BY sequence DESC LIMIT ?";
    @Transactional public Page list(Authentication auth,String state,String category,String org,String term,String search,Long cursor,int limit){
        String user=access.self(auth);if(!Set.of("all","unread","read").contains(state)||limit<1||limit>100||cursor!=null&&cursor<1||search.length()>120)throw failure(400,"SCHEMA_VALIDATION");
        if(org!=null)vn.utbridora.auth.operations.WorkflowValues.uuid(org);
        if(term!=null)vn.utbridora.auth.operations.WorkflowValues.uuid(term);
        String categoryFilter=category.isBlank()?"":category;
        String searchFilter=search.isBlank()?"":search.trim();
        var rows=jdbc.queryForList(LIST_SQL,user,state,state,state,categoryFilter,categoryFilter,org,org,org,term,term,searchFilter,searchFilter,searchFilter,cursor,cursor,limit+1);
        boolean more=rows.size()>limit;if(more)rows.removeLast();var items=new ArrayList<Item>();
        for(var n:rows)items.add(item(auth,n));
        return new Page(items,more?str(rows.getLast(),"sequence"):null,unread(user));
    }
    @Transactional public Map<String,Object> count(Authentication auth){String user=access.self(auth);return Map.of("unreadCount",unread(user));}
    @Transactional public Map<String,Object> scopes(Authentication auth){String user=access.self(auth);
        var organizations=jdbc.queryForList("SELECT DISTINCT o.id,o.name FROM organizations o JOIN notification_center_items n ON (n.school_org_id=o.id OR n.enterprise_org_id=o.id) WHERE n.recipient_id=? ORDER BY o.name,o.id",user);
        var terms=jdbc.queryForList("SELECT DISTINCT t.id,t.term_code AS name FROM terms t JOIN notification_center_items n ON n.term_id=t.id WHERE n.recipient_id=? ORDER BY t.term_code,t.id",user);
        return Map.of("organizations",organizations,"terms",terms);
    }
    long unread(String user){return jdbc.queryForObject("SELECT COUNT(*) FROM notification_center_items WHERE recipient_id=? AND read_at IS NULL",Long.class,user);}
    @Transactional public Item read(Authentication auth,String id,Long expected){
        String user=access.self(auth);vn.utbridora.auth.operations.WorkflowValues.uuid(id);var rows=jdbc.queryForList("SELECT * FROM notification_center_items WHERE id=? AND recipient_id=? FOR UPDATE",id,user);
        if(rows.isEmpty())throw failure(404,"RESOURCE_NOT_FOUND");var n=rows.getFirst();
        if(n.get("read_at")==null){if(expected==null||expected!=num(n,"version"))throw failure(409,"VERSION_CONFLICT");jdbc.update("UPDATE notification_center_items SET read_at=UTC_TIMESTAMP(6),version=version+1 WHERE id=?",id);legacyRead(n,user);}
        return item(auth,jdbc.queryForMap("SELECT * FROM notification_center_items WHERE id=?",id));
    }
    @Transactional public Map<String,Object> readAll(Authentication auth){String user=access.self(auth);
        for(var n:jdbc.queryForList("SELECT source_type,source_id FROM notification_center_items WHERE recipient_id=? AND read_at IS NULL FOR UPDATE",user))legacyRead(n,user);
        jdbc.update("UPDATE notification_center_items SET read_at=UTC_TIMESTAMP(6),version=version+1 WHERE recipient_id=? AND read_at IS NULL",user);return Map.of("unreadCount",0);
    }
    @Transactional public Map<String,Object> open(Authentication auth,String id){String user=access.self(auth);vn.utbridora.auth.operations.WorkflowValues.uuid(id);
        var n=access.one("SELECT * FROM notification_center_items WHERE id=? AND recipient_id=?",id,user);if(!access.current(auth,n))throw failure(404,"RESOURCE_NOT_FOUND");
        return Map.of("href",targets.href(auth,n));
    }
    @Transactional public Map<String,Object> taskTarget(Authentication auth,String id){
        String user=access.self(auth);vn.utbridora.auth.operations.WorkflowValues.uuid(id);
        var n=access.one("SELECT * FROM notification_center_items WHERE recipient_id=? AND resource_type='TASK_ASSIGNMENT' AND resource_id=? ORDER BY sequence DESC LIMIT 1",user,id);
        if(!access.current(auth,n))throw failure(404,"RESOURCE_NOT_FOUND");
        return access.one("SELECT id AS assignmentId,task_id AS taskId FROM internship_task_assignments WHERE id=?",id);
    }
    private Item item(Authentication auth,Map<String,Object> n){return new Item(str(n,"id"),str(n,"category"),str(n,"title"),str(n,"message"),time(n,"created_at"),time(n,"read_at"),num(n,"version"),access.current(auth,n),str(n,"school_org_id"),str(n,"enterprise_org_id"),str(n,"term_id"),emailState(n));}
    private String emailState(Map<String,Object> n){
        List<String> states;
        if("ORG".equals(n.get("source_type")))states=jdbc.queryForList("SELECT state FROM org_notification_outbox WHERE id=?",String.class,n.get("source_id"));
        else if("NETWORK".equals(n.get("source_type")))states=jdbc.queryForList("SELECT o.state FROM org_notification_outbox o JOIN network_notification_recipients r ON r.outbox_id=o.id WHERE r.notification_id=? ORDER BY o.created_at,o.id LIMIT 1",String.class,n.get("source_id"));
        else if("chat".equals(n.get("category"))){Instant createdAt=time(n,"created_at");if(createdAt==null)return "HISTORY";String bucket="CHAT:"+n.get("recipient_id")+":"+n.get("owner_id")+":"+((createdAt.getEpochSecond()/900+1)*900);states=jdbc.queryForList("SELECT state FROM notification_center_mail WHERE recipient_id=? AND bucket_key=?",String.class,n.get("recipient_id"),bucket);}
        else states=jdbc.queryForList("SELECT state FROM notification_center_mail WHERE notification_id=?",String.class,n.get("id"));
        return states.isEmpty()?"HISTORY":states.getFirst();
    }
    private void legacyRead(Map<String,Object> n,String user){
        String sourceType=str(n,"source_type");
        if(sourceType==null)return;
        switch(sourceType){
            case "COLLAB" -> jdbc.update("UPDATE collaboration_notifications SET read_at=COALESCE(read_at,UTC_TIMESTAMP(6)) WHERE id=? AND recipient_id=?",n.get("source_id"),user);
            case "NETWORK" -> jdbc.update("UPDATE network_notifications SET read_at=COALESCE(read_at,UTC_TIMESTAMP(6)) WHERE id=? AND recipient_user_id=?",n.get("source_id"),user);
            case "FREELANCE" -> jdbc.update("UPDATE freelance_notifications SET read_at=COALESCE(read_at,UTC_TIMESTAMP(6)) WHERE id=? AND recipient_id=?",n.get("source_id"),user);
            default -> { }
        }
    }
}
