package vn.utbridora.auth.collaboration;

import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.*;
import vn.utbridora.auth.operations.OperationLedger;
import vn.utbridora.auth.security.AppPrincipal;
import static vn.utbridora.auth.operations.WorkflowValues.*;

/** Opaque durable REST cursors bound to subject, account generation, owner and query. */
@Component
public class CollaborationPageCursors {
    private final JdbcTemplate jdbc;
    public CollaborationPageCursors(JdbcTemplate jdbc){this.jdbc=jdbc;}
    @Transactional(propagation=Propagation.MANDATORY)
    public String anchor(Authentication auth,String kind,String scope,String filter,String cursor){
        if(cursor==null)return null;uuid(cursor);
        var rows=jdbc.queryForList("SELECT anchor_value,expires_at>UTC_TIMESTAMP(6) AS current_cursor FROM collaboration_page_cursors WHERE id=? AND subject_id=? AND security_version=? AND cursor_kind=? AND scope_id=? AND query_filter=?",cursor,actor(auth),((AppPrincipal)auth.getPrincipal()).securityVersion(),kind,scope,filter);
        if(rows.isEmpty())throw failure(400,"SCHEMA_VALIDATION");var row=rows.getFirst();
        if(!Boolean.TRUE.equals(row.get("current_cursor"))&&!(row.get("current_cursor")instanceof Number n&&n.intValue()==1))throw failure(410,"CURSOR_EXPIRED");
        return row.get("anchor_value").toString();
    }
    @Transactional(propagation=Propagation.MANDATORY)
    public String next(Authentication auth,String kind,String scope,String filter,String anchor){
        String user=actor(auth);long generation=((AppPrincipal)auth.getPrincipal()).securityVersion();
        String hash=OperationLedger.payloadHash(List.of(user,generation,kind,scope,filter,anchor,java.time.LocalDate.now(java.time.ZoneOffset.UTC).toString()));
        // Reuse today's receipt for polling. Preserve old ids so expired cursors still return 410.
        jdbc.update("INSERT IGNORE INTO collaboration_page_cursors(id,fingerprint,subject_id,security_version,cursor_kind,scope_id,query_filter,anchor_value,expires_at) VALUES(?,?,?,?,?,?,?,?,DATE_ADD(UTC_TIMESTAMP(6),INTERVAL 7 DAY))",UUID.randomUUID().toString(),hash,user,generation,kind,scope,filter,anchor);
        // INSERT IGNORE can wait for another transaction's identical receipt. A current read must
        // see that committed row even if this transaction established an older RR snapshot earlier.
        return jdbc.queryForObject("SELECT id FROM collaboration_page_cursors WHERE fingerprint=? FOR SHARE",String.class,hash);
    }
}
