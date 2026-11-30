package vn.utbridora.auth.onboarding;

import java.time.*;
import java.util.*;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.tokens.TokenCodec;
import static vn.utbridora.auth.operations.WorkflowValues.utc;

/** Shared rolling windows, committed independently of invalid token/domain transactions. */
@Service
public class OnboardingLimits {
    private final JdbcTemplate jdbc;private final Clock clock;
    public OnboardingLimits(JdbcTemplate jdbc,@Qualifier("onboardingClock") Clock clock) {this.jdbc=jdbc;this.clock=clock;}
    public record Limit(String scope,int maximum,int seconds) {}
    @Transactional(propagation=Propagation.REQUIRES_NEW)
    public void consume(List<Limit> limits) {
        Instant now=clock.instant();
        var ordered=limits.stream().sorted(Comparator.comparing(l->TokenCodec.hash(l.scope()))).toList();
        for(var l:ordered) {
            String hash=TokenCodec.hash(l.scope());
            jdbc.update("INSERT INTO org_limit_fences VALUES(?) ON DUPLICATE KEY UPDATE scope_hash=scope_hash",hash);
            jdbc.queryForObject("SELECT scope_hash FROM org_limit_fences WHERE scope_hash=? FOR UPDATE",String.class,hash);
            var times=jdbc.query("SELECT occurred_at FROM org_request_limits WHERE scope_hash=? AND occurred_at>? ORDER BY occurred_at",(r,n)->r.getTimestamp(1).toLocalDateTime().toInstant(ZoneOffset.UTC),hash,utc(now.minusSeconds(l.seconds())));
            if(times.size()>=l.maximum()) throw new OperationFailure(429,"RATE_LIMITED","Vui lòng thử lại sau.",(int)Math.max(1,Duration.between(now,times.getFirst().plusSeconds(l.seconds())).getSeconds()));
        }
        for(var l:ordered) {
            String hash=TokenCodec.hash(l.scope());
            jdbc.update("DELETE FROM org_request_limits WHERE scope_hash=? AND occurred_at<=?",hash,utc(now.minusSeconds(l.seconds())));
            jdbc.update("INSERT INTO org_request_limits VALUES(?,?,?)",hash,UUID.randomUUID().toString(),utc(now));
        }
    }
}
