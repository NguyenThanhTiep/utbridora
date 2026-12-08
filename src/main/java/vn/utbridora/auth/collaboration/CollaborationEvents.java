package vn.utbridora.auth.collaboration;

import java.time.*;
import java.util.*;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.security.AppPrincipal;
import static vn.utbridora.auth.operations.WorkflowValues.*;

/** Replay is a durable invalidation hint; authority is resolved again before each delivery. */
@Service @ConditionalOnProperty(name="app.collaboration.enabled",havingValue="true")
public class CollaborationEvents {
    public record Event(String id,String type,String resourceType,String resourceId,long version,Instant occurredAt) {}
    public record Start(long after,Set<String> watched) {}
    public record Batch(long after,List<Event> events,Set<String> watched,boolean revoked) {}
    private final JdbcTemplate jdbc;private final GroupConversationOwner owners;
    public CollaborationEvents(JdbcTemplate jdbc,GroupConversationOwner owners){this.jdbc=jdbc;this.owners=owners;}
    @Transactional public Start start(Authentication auth,String cursor){
        owners.requireSubject(auth);String user=actor(auth);long generation=((AppPrincipal)auth.getPrincipal()).securityVersion(),after;
        if(cursor==null)after=jdbc.queryForObject("SELECT COALESCE(MAX(sequence),0) FROM collaboration_recipient_events WHERE recipient_id=?",Long.class,user);
        else{
            uuid(cursor);var rows=jdbc.queryForList("SELECT sequence,created_at FROM collaboration_recipient_events WHERE id=? AND recipient_id=? AND recipient_security_version=?",cursor,user,generation);
            if(rows.isEmpty())throw failure(400,"SCHEMA_VALIDATION");var row=rows.getFirst();
            if(time(row.get("created_at")).isBefore(Instant.now().minus(Duration.ofDays(7))))throw failure(410,"CURSOR_EXPIRED");after=((Number)row.get("sequence")).longValue();
        }
        var watched=new HashSet<String>();
        for(String group:owners.candidateGroups(auth)){var access=owners.resolve(group);if(access.members().stream().anyMatch(m->m.userId().equals(user)))watched.add(group);}
        watched.addAll(owners.additionalCandidates(auth));
        return new Start(after,Set.copyOf(watched));
    }
    @Transactional public Batch poll(Authentication auth,long after,Set<String> watched){
        owners.requireSubject(auth);var current=new HashSet<>(watched);
        var rows=jdbc.queryForList("SELECT e.*,c.owner_type,c.owner_id FROM collaboration_recipient_events e JOIN collaboration_conversations c ON c.id=e.conversation_id WHERE e.recipient_id=? AND e.recipient_security_version=? AND e.sequence>? AND e.created_at>=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 7 DAY) ORDER BY e.sequence LIMIT 100",actor(auth),((AppPrincipal)auth.getPrincipal()).securityVersion(),after);
        var roots=new HashSet<>(watched);for(var row:rows)if(!"GROUP".equals(row.get("owner_type")))roots.add(row.get("owner_type")+"|"+row.get("owner_id"));
        owners.lockReadBatchRoots(roots);
        for(String group:watched)if(!allowed(auth,group))return new Batch(after,List.of(),Set.of(),true);
        var events=new ArrayList<Event>();long last=after;
        for(var row:rows){last=((Number)row.get("sequence")).longValue();String group=row.get("owner_id").toString();
            String key="GROUP".equals(row.get("owner_type"))?group:row.get("owner_type")+"|"+group;if(!allowed(auth,key))continue;
            current.add(key);events.add(new Event(row.get("id").toString(),row.get("event_type").toString(),"CONVERSATION",row.get("conversation_id").toString(),((Number)row.get("resource_version")).longValue(),time(row.get("created_at"))));
        }
        return new Batch(last,List.copyOf(events),Set.copyOf(current),false);
    }
    private boolean allowed(Authentication auth,String key){try{int split=key.indexOf('|');if(split<0)owners.require(auth,key);else owners.require(auth,key.substring(0,split),key.substring(split+1));return true;}catch(OperationFailure e){if(e.status==404||e.status==403||e.status==409)return false;throw e;}}
    private static Instant time(Object value){return value instanceof LocalDateTime t?t.toInstant(ZoneOffset.UTC):((java.sql.Timestamp)value).toInstant();}
}
