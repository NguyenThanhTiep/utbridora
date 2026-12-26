package vn.utbridora.auth.screening;
import java.util.*;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Component;
import vn.utbridora.auth.modules.cooperation.port.ScreeningDecisionPort;
import static vn.utbridora.auth.meetings.MeetingData.*;
import static vn.utbridora.auth.operations.WorkflowValues.*;
/** Persistent obligation is authoritative even after plan close/replacement/cancellation. */
@Component @ConditionalOnProperty(name="app.screening.enabled",havingValue="true")
public class ScreeningDecisionGuard implements ScreeningDecisionPort {
    private final ScreeningStore s;private final ScreeningPlans plans;private final ScreeningResults results;
    private vn.utbridora.auth.authorization.AuthorizationPolicy core;
    public ScreeningDecisionGuard(ScreeningStore s,ScreeningPlans plans,ScreeningResults results){this(s,plans,results,null);}
    @org.springframework.beans.factory.annotation.Autowired
    public ScreeningDecisionGuard(ScreeningStore s,ScreeningPlans plans,ScreeningResults results,@org.springframework.context.annotation.Lazy vn.utbridora.auth.authorization.AuthorizationPolicy core){this.s=s;this.plans=plans;this.results=results;this.core=core;}
    @Override public Summary summary(Authentication auth,String proposal,long version){
        var requirements=s.jdbc.queryForList("SELECT * FROM screening_requirements WHERE proposal_item_id=? FOR UPDATE",proposal);
        if(requirements.isEmpty())return Summary.notRequired();
        var p=s.plan(str(requirements.getFirst(),"required_plan_id"));
        boolean reader=core.holdOrganization(auth,str(p,"enterprise_org_id"),vn.utbridora.auth.user.Role.ENTERPRISE,"proposal:enterprise:decide")
            ||s.authority.can(auth,p,"MANAGE")||s.authority.can(auth,p,"INTERVIEW")||s.authority.can(auth,p,"ASSESS");
        if(!reader)return new Summary("RESTRICTED",true,false,"ACCESS_DENIED",0,0,List.of());
        var stages=s.rounds(p);var rounds=new ArrayList<Round>();int passed=0;boolean reviewing=false,failed=false,invalid=false;
        vn.utbridora.auth.modules.cooperation.port.ScreeningSourcePort.Source source;
        try{source=s.source.require(auth,proposal);}catch(vn.utbridora.auth.operations.OperationFailure e){
            if(!Set.of(401,403,404,409).contains(e.status))throw e;
            return new Summary("INVALID",true,false,"SCREENING_SOURCE_INVALID",stages.size(),0,List.of());
        }
        if(source.proposalVersion()!=version)invalid=true;
        for(int n=1;n<=stages.size();n++){
            var optional=s.latestRound(proposal,str(p,"id"),n);
            if(optional.isEmpty()){rounds.add(new Round(n,stages.get(n-1).get("method").toString(),"NOT_INVITED",null,null));continue;}
            var c=optional.get();String outcome=null;java.time.Instant published=null;
            if(c.get("published_result_id")!=null){
                var result=s.jdbc.queryForList("SELECT outcome,published_at FROM screening_results WHERE id=? AND screening_case_id=? AND published_at IS NOT NULL",c.get("published_result_id"),c.get("id"));
                if(!result.isEmpty()){outcome=str(result.getFirst(),"outcome");published=time(result.getFirst(),"published_at");}
            }
            String state=str(c,"state");
            reviewing|="RESULT_CORRECTION_PENDING".equals(state);
            failed|="RESULT_PUBLISHED".equals(state)&&"FAIL".equals(outcome);
            if(s.passed(c))passed++;
            if(!source.stamp().equals(c.get("source_stamp"))||!java.time.Instant.now().isBefore(time(c,"latest_allowed_at")))invalid=true;
            rounds.add(new Round(n,str(c,"method"),state,outcome,published));
        }
        if(invalid)return new Summary("INVALID",true,false,"SCREENING_SOURCE_INVALID",stages.size(),passed,rounds);
        if(reviewing)return new Summary("REVIEWING",true,false,"RESULT_CORRECTION_PENDING",stages.size(),passed,rounds);
        if(failed)return new Summary("FAILED",true,false,"SCREENING_PASS_REQUIRED",stages.size(),passed,rounds);
        if(passed==stages.size()){
            try{requirePass(auth,proposal,version);return new Summary("PASSED",true,true,null,stages.size(),passed,rounds);}
            catch(vn.utbridora.auth.operations.OperationFailure e){if(!Set.of(401,403,404,409).contains(e.status))throw e;return new Summary("INVALID",true,false,e.code,stages.size(),passed,rounds);}
        }
        return new Summary("PENDING",true,false,"SCREENING_PASS_REQUIRED",stages.size(),passed,rounds);
    }
    @Override public void shared(String cooperation,String proposal){var active=s.jdbc.queryForList("SELECT id,version FROM screening_plans WHERE cooperation_id=? AND state='PUBLISHED' FOR UPDATE",cooperation);if(!active.isEmpty())plans.attach(str(active.getFirst(),"id"),num(active.getFirst(),"version"),proposal);}
    @Override public void requirePass(Authentication auth,String proposal,long version){
        var requirements=s.jdbc.queryForList("SELECT * FROM screening_requirements WHERE proposal_item_id=? FOR UPDATE",proposal);if(requirements.isEmpty())return;
        var r=requirements.getFirst();if(r.get("current_case_id")==null)throw failure(409,"SCREENING_PASS_REQUIRED");
        var p=s.plan(str(r,"required_plan_id"));
        for(int stage=1;stage<=s.rounds(p).size();stage++){
            var c=s.latestRound(proposal,str(p,"id"),stage).orElseThrow(()->failure(409,"SCREENING_PASS_REQUIRED"));
            if(!s.passed(c))throw failure(409,"SCREENING_PASS_REQUIRED");
            var source=s.live(auth,s.roundPlan(p,stage),c);if(source.proposalVersion()!=version)throw failure(409,"VERSION_CONFLICT");
            results.proof(c);
        }
    }
}
