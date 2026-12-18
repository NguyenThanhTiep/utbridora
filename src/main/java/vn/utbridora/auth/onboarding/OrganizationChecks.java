package vn.utbridora.auth.onboarding;

import java.time.*;
import java.util.*;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;
import tools.jackson.databind.JsonNode;
import vn.utbridora.auth.operations.OperationLedger;
import static vn.utbridora.auth.operations.WorkflowValues.*;
import static vn.utbridora.auth.onboarding.OrganizationJson.*;

@Service
public class OrganizationChecks {
    private final JdbcTemplate jdbc;private final OnboardingIdentity identity;private final OperationLedger ledger;private final Clock clock;
    public OrganizationChecks(JdbcTemplate jdbc,OnboardingIdentity identity,OperationLedger ledger,@Qualifier("onboardingClock") Clock clock) {this.jdbc=jdbc;this.identity=identity;this.ledger=ledger;this.clock=clock;}
    @Transactional @SuppressWarnings("unchecked") public Map<String,Object> request(Authentication auth,String id,String key,JsonNode input) {
        String user=identity.current(auth);var app=owned(user,id,true);
        return ledger.execute(new OperationLedger.Command(user,null,"ORG_TAX_LOOKUP",key,Map.of("applicationId",id,"input",wire(input)),202),Map.class,()->{
            OrganizationApplications.requireVersion(app,input);OrganizationApplications.editable(app);
            if(!"ENTERPRISE".equals(app.get("organization_type")))throw failure(422,"BUSINESS_VALIDATION");
            return job(enqueue(app,"DRAFT"));
        },m->m.get("id").toString());
    }
    @Transactional(propagation=Propagation.MANDATORY) public String enqueue(Map<String,Object> app,String kind) {
        String appId=app.get("id").toString();long version=((Number)app.get("version")).longValue();
        var data=stored(app.get("data_json").toString());Instant now=clock.instant();
        String context=UUID.randomUUID().toString();
        String fingerprint=OperationLedger.payloadHash(Map.of("data",wire(data),"inputKind",kind,"inputVersion",version,"policyVersion",app.get("policy_version")));
        jdbc.update("INSERT INTO network_check_contexts(id,application_id,input_kind,input_version,submission_no,fingerprint,policy_version,input_json,created_at) VALUES(?,?,?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE id=id",context,appId,kind,version,kind.equals("SUBMISSION")?app.get("submission_no"):null,fingerprint,app.get("policy_version"),encode(data),utc(now));
        var c=jdbc.queryForMap("SELECT * FROM network_check_contexts WHERE application_id=? AND input_kind=? AND input_version=? FOR UPDATE",appId,kind,version);
        context=c.get("id").toString();
        var last=jdbc.queryForList("SELECT * FROM network_check_jobs WHERE context_id=? ORDER BY generation DESC LIMIT 1 FOR UPDATE",context);
        if(!last.isEmpty()) {
            var previous=last.getFirst();
            if(Set.of("PENDING","PROCESSING").contains(previous.get("state")))return previous.get("id").toString();
            Instant allowed=OnboardingIdentity.time(previous.get("created_at")).plusSeconds(30);
            if(now.isBefore(allowed))throw new vn.utbridora.auth.operations.OperationFailure(429,"RATE_LIMITED","Vui lòng chờ trước khi đối chiếu lại.",(int)Math.max(1,Duration.between(now,allowed).getSeconds()));
        }
        int generation=((Number)c.get("current_generation")).intValue()+1;
        if(generation<=0)throw failure(409,"VERSION_CONFLICT");
        String job=UUID.randomUUID().toString();
        jdbc.update("UPDATE network_check_contexts SET current_generation=? WHERE id=?",generation,context);
        jdbc.update("INSERT INTO network_check_jobs(id,context_id,generation,state,next_attempt_at,created_at) VALUES(?,?,?,'PENDING',?,?)",job,context,generation,utc(now),utc(now));
        return job;
    }
    @Transactional(readOnly=true) public Map<String,Object> current(Authentication auth,String id) {
        var app=owned(identity.current(auth),id,false);String context=currentContext(app);
        var jobs=jdbc.queryForList("SELECT id FROM network_check_jobs WHERE context_id=? ORDER BY generation DESC LIMIT 1",String.class,context);
        if(jobs.isEmpty())throw failure(404,"RESOURCE_NOT_FOUND");return job(jobs.getFirst());
    }
    @Transactional(readOnly=true) public Map<String,Object> attempts(Authentication auth,String id,int page,int size) {
        OrganizationApplications.bounds(page,size);var app=owned(identity.current(auth),id,false);
        var rows=jdbc.queryForList("SELECT a.*,r.finished_at,r.error_code,r.result_json FROM network_check_attempts a JOIN network_check_jobs j ON j.id=a.job_id JOIN network_check_contexts c ON c.id=j.context_id LEFT JOIN network_check_results r ON r.attempt_id=a.id WHERE c.application_id=? ORDER BY a.started_at DESC,a.id DESC LIMIT ? OFFSET ?",id,size,page*size);
        List<Map<String,Object>> content=new ArrayList<>();
        for(var a:rows) {var out=new LinkedHashMap<String,Object>();out.put("id",a.get("id"));out.put("jobId",a.get("job_id"));out.put("kind","ATTEMPT");out.put("sourceLegacyId",null);out.put("attemptNo",a.get("attempt_no"));out.put("startedAt",OnboardingIdentity.time(a.get("started_at")));out.put("finishedAt",a.get("finished_at")==null?null:OnboardingIdentity.time(a.get("finished_at")));out.put("errorCode",a.get("error_code"));out.put("results",a.get("result_json")==null?List.of():wire(stored(a.get("result_json").toString())));content.add(out);}
        long count=jdbc.queryForObject("SELECT COUNT(*) FROM network_check_attempts a JOIN network_check_jobs j ON j.id=a.job_id JOIN network_check_contexts c ON c.id=j.context_id WHERE c.application_id=?",Long.class,id);
        return OrganizationApplications.page(content,count,page,size);
    }
    private String currentContext(Map<String,Object> app) {
        boolean draft=Set.of("DRAFT","NEEDS_CHANGES").contains(app.get("state"));
        var c=jdbc.queryForList("SELECT id FROM network_check_contexts WHERE application_id=? AND input_kind=? AND "+(draft?"input_version=?":"submission_no=?")+" ORDER BY created_at DESC LIMIT 1",String.class,app.get("id"),draft?"DRAFT":"SUBMISSION",app.get(draft?"version":"submission_no"));
        if(c.isEmpty())throw failure(404,"RESOURCE_NOT_FOUND");return c.getFirst();
    }
    private Map<String,Object> job(String id) {
        var j=jdbc.queryForMap("SELECT j.*,c.application_id,c.input_kind,c.input_version,c.submission_no,c.fingerprint FROM network_check_jobs j JOIN network_check_contexts c ON c.id=j.context_id WHERE j.id=?",id);
        var c=new LinkedHashMap<String,Object>();c.put("type","APPLICATION");c.put("contextId",j.get("application_id"));c.put("inputKind",j.get("input_kind"));c.put("inputVersion",j.get("input_version"));c.put("submissionNo",j.get("submission_no"));c.put("fingerprint",j.get("fingerprint"));
        var out=new LinkedHashMap<String,Object>();out.put("id",id);out.put("context",c);out.put("generation",j.get("generation"));out.put("state",j.get("state"));out.put("attemptCount",j.get("attempt_count"));
        out.put("nextAttemptAt",Set.of("COMPLETED","FAILED").contains(j.get("state"))?null:OnboardingIdentity.time(j.get("next_attempt_at")));out.put("completedAt",j.get("completed_at")==null?null:OnboardingIdentity.time(j.get("completed_at")));
        var results=jdbc.queryForList("SELECT r.result_json FROM network_check_results r JOIN network_check_attempts a ON a.id=r.attempt_id WHERE a.job_id=? ORDER BY a.attempt_no DESC LIMIT 1",String.class,id);
        out.put("results",results.isEmpty()?List.of():wire(stored(results.getFirst())));return out;
    }
    private Map<String,Object> owned(String user,String id,boolean lock) {return jdbc.queryForList("SELECT * FROM organization_applications WHERE id=? AND owner_user_id=?"+(lock?" FOR UPDATE":""),uuid(id),user).stream().findFirst().orElseThrow(()->failure(404,"RESOURCE_NOT_FOUND"));}
}
