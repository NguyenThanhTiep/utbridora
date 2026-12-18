package vn.utbridora.auth.onboarding;

import java.time.*;
import java.util.*;
import org.springframework.beans.factory.annotation.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.utbridora.auth.audit.AuditService;
import static vn.utbridora.auth.operations.WorkflowValues.utc;

/** Expiry closes only stale drafts; submitted applications and retained evidence stay intact. */
@Service
public class ApplicationExpiry {
    private final JdbcTemplate jdbc;private final AuditService audit;private final Clock clock;private final boolean enabled;
    public ApplicationExpiry(JdbcTemplate jdbc,AuditService audit,@Qualifier("onboardingClock") Clock clock,@Value("${app.onboarding.check-worker-enabled:true}") boolean enabled) {this.jdbc=jdbc;this.audit=audit;this.clock=clock;this.enabled=enabled;}
    @Scheduled(initialDelay=60000,fixedDelay=60000) @Transactional public void tick() {
        if(!enabled)return;Instant now=clock.instant();
        var rows=jdbc.queryForList("SELECT * FROM organization_applications WHERE state IN ('DRAFT','NEEDS_CHANGES') AND updated_at<=? AND version<9007199254740991 ORDER BY updated_at,id LIMIT 100 FOR UPDATE SKIP LOCKED",utc(now.minus(Duration.ofDays(90))));
        for(var r:rows) {
            long version=((Number)r.get("version")).longValue()+1;
            jdbc.update("UPDATE organization_applications SET state='EXPIRED',version=?,updated_at=?,public_reason_code='DRAFT_INACTIVE' WHERE id=?",version,utc(now),r.get("id"));
            jdbc.update("INSERT INTO org_application_history(id,application_id,application_version,submission_no,action,from_state,to_state,public_reason_code,occurred_at) VALUES(?,?,?,?,'ORG_APPLICATION_EXPIRED',?,'EXPIRED','DRAFT_INACTIVE',?)",UUID.randomUUID().toString(),r.get("id"),version,r.get("submission_no"),r.get("state"),utc(now));
            audit.workflow(null,"ORG_APPLICATION_EXPIRED",r.get("id").toString(),null,Map.of("version",version,"submissionNo",r.get("submission_no"),"policyVersion",r.get("policy_version")));
        }
    }
}
