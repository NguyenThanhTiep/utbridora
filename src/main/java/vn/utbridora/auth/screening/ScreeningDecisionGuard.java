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
    public ScreeningDecisionGuard(ScreeningStore s,ScreeningPlans plans,ScreeningResults results){this.s=s;this.plans=plans;this.results=results;}
    @Override public void shared(String cooperation,String proposal){var active=s.jdbc.queryForList("SELECT id,version FROM screening_plans WHERE cooperation_id=? AND state='PUBLISHED' FOR UPDATE",cooperation);if(!active.isEmpty())plans.attach(str(active.getFirst(),"id"),num(active.getFirst(),"version"),proposal);}
    @Override public void requirePass(Authentication auth,String proposal,long version){var requirements=s.jdbc.queryForList("SELECT * FROM screening_requirements WHERE proposal_item_id=? FOR UPDATE",proposal);if(requirements.isEmpty())return;var r=requirements.getFirst();if(r.get("current_case_id")==null)throw failure(409,"SCREENING_PASS_REQUIRED");var c=s.screenCase(str(r,"current_case_id"));var p=s.plan(str(c,"plan_id"));if(!Objects.equals(c.get("plan_id"),r.get("required_plan_id"))||!"RESULT_PUBLISHED".equals(c.get("state"))||c.get("draft_result_id")!=null||c.get("published_result_id")==null)throw failure(409,"SCREENING_PASS_REQUIRED");var source=s.live(auth,p,c);if(source.proposalVersion()!=version)throw failure(409,"VERSION_CONFLICT");var result=results.row(str(c,"published_result_id"));if(!"PASS".equals(result.get("outcome"))||result.get("published_at")==null)throw failure(409,"SCREENING_PASS_REQUIRED");results.proof(c);}
}
