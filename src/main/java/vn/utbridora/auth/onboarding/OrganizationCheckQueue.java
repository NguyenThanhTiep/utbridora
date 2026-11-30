package vn.utbridora.auth.onboarding;

import java.time.*;
import java.util.*;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.utbridora.auth.operations.OperationLedger;
import static vn.utbridora.auth.operations.WorkflowValues.*;
import static vn.utbridora.auth.onboarding.OrganizationJson.*;

@Service
public class OrganizationCheckQueue {
    public record Work(String job,String attempt,String lease,int number,String application,String policy,String input) {}
    private final JdbcTemplate jdbc;private final Clock clock;
    public OrganizationCheckQueue(JdbcTemplate jdbc,@Qualifier("onboardingClock") Clock clock) {this.jdbc=jdbc;this.clock=clock;}
    @Transactional public Work claim() {
        Instant now=clock.instant();
        var rows=jdbc.queryForList("SELECT * FROM network_check_jobs WHERE (state='PENDING' AND next_attempt_at<=?) OR (state='PROCESSING' AND lease_until<=?) ORDER BY next_attempt_at,id LIMIT 1 FOR UPDATE SKIP LOCKED",utc(now),utc(now));
        if(rows.isEmpty())return null;var job=rows.getFirst();String id=job.get("id").toString();int count=((Number)job.get("attempt_count")).intValue();
        if(job.get("state").equals("PROCESSING")) {
            var previous=jdbc.queryForMap("SELECT id FROM network_check_attempts WHERE job_id=? AND attempt_no=?",id,count);
            List<Object> empty=List.of();jdbc.update("INSERT INTO network_check_results VALUES(?,?,NULL,?,?,'LEASE_EXPIRED','LEGACY_UNKNOWN')",previous.get("id"),utc(now),encode(empty),OperationLedger.payloadHash(empty));
            if(count>=4)jdbc.update("UPDATE network_check_jobs SET state='FAILED',lease_token=NULL,lease_until=NULL,completed_at=? WHERE id=?",utc(now),id);
            else jdbc.update("UPDATE network_check_jobs SET state='PENDING',lease_token=NULL,lease_until=NULL,next_attempt_at=? WHERE id=?",utc(now.plusSeconds(new int[]{30,120,600}[count-1])),id);
            return null;
        }
        if(count>=4)throw new IllegalStateException("Invalid check attempt budget");
        var c=jdbc.queryForMap("SELECT * FROM network_check_contexts WHERE id=?",job.get("context_id"));
        String attempt=UUID.randomUUID().toString(),lease=UUID.randomUUID().toString();
        jdbc.update("INSERT INTO network_check_attempts VALUES(?,?,?,?,?)",attempt,id,count+1,lease,utc(now));
        jdbc.update("UPDATE network_check_jobs SET state='PROCESSING',attempt_count=attempt_count+1,lease_token=?,lease_until=? WHERE id=?",lease,utc(now.plusSeconds(120)),id);
        return new Work(id,attempt,lease,count+1,c.get("application_id").toString(),c.get("policy_version").toString(),c.get("input_json").toString());
    }
    @Transactional public void finish(Work work,List<Map<String,Object>> result,String error,String source) {
        Instant now=clock.instant();
        var matches=jdbc.queryForList("SELECT id FROM network_check_jobs WHERE id=? AND state='PROCESSING' AND lease_token=? AND lease_until>? FOR UPDATE",String.class,work.job(),work.lease(),utc(now));
        if(matches.isEmpty())return;
        jdbc.update("INSERT INTO network_check_results VALUES(?,?,?,?,?,?,?)",work.attempt(),utc(now),utc(now),encode(result),OperationLedger.payloadHash(result),error,source);
        boolean done=error==null || work.number()>=4;
        jdbc.update("UPDATE network_check_jobs SET state=?,lease_token=NULL,lease_until=NULL,next_attempt_at=?,completed_at=? WHERE id=?",done?(error==null?"COMPLETED":"FAILED"):"PENDING",utc(done?now:now.plusSeconds(new int[]{30,120,600}[work.number()-1])),done?utc(now):null,work.job());
    }
}
