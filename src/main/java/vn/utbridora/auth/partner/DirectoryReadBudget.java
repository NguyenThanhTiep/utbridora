package vn.utbridora.auth.partner;
import java.time.*;import java.util.*;
import org.springframework.beans.factory.annotation.Qualifier;import org.springframework.jdbc.core.JdbcTemplate;import org.springframework.stereotype.Service;import org.springframework.transaction.annotation.*;
import vn.utbridora.auth.operations.OperationFailure;import vn.utbridora.auth.tokens.TokenCodec;
import static vn.utbridora.auth.operations.WorkflowValues.*;
/** Shared existing rate store, one request token across all modes/sessions/aliases. */
@Service
public class DirectoryReadBudget {
    private final JdbcTemplate jdbc;private final Clock clock;
    public DirectoryReadBudget(JdbcTemplate j,@Qualifier("onboardingClock")Clock c){jdbc=j;clock=c;}
    @Transactional(propagation=Propagation.REQUIRES_NEW)public void consume(String user){
        try{String hash=TokenCodec.hash("partner-directory-json:"+user);jdbc.update("INSERT INTO org_limit_fences VALUES(?) ON DUPLICATE KEY UPDATE scope_hash=scope_hash",hash);jdbc.queryForObject("SELECT scope_hash FROM org_limit_fences WHERE scope_hash=? FOR UPDATE",String.class,hash);Instant now=clock.instant();var times=jdbc.query("SELECT occurred_at FROM org_request_limits WHERE scope_hash=? AND occurred_at>? ORDER BY occurred_at",(r,n)->r.getTimestamp(1).toLocalDateTime().toInstant(ZoneOffset.UTC),hash,utc(now.minusSeconds(60)));
            if(times.size()>=60)throw new OperationFailure(429,"RATE_LIMITED","Vui lòng thử lại sau.",Math.max(1,(int)Math.ceil(Duration.between(now,times.getFirst().plusSeconds(60)).toNanos()/1_000_000_000d)));
            jdbc.update("DELETE FROM org_request_limits WHERE scope_hash=? AND occurred_at<=?",hash,utc(now.minusSeconds(60)));jdbc.update("INSERT INTO org_request_limits VALUES(?,?,?)",hash,UUID.randomUUID().toString(),utc(now));
        }catch(org.springframework.dao.DataAccessException unavailable){throw failure(503,"DEPENDENCY_UNAVAILABLE");}
    }
}
