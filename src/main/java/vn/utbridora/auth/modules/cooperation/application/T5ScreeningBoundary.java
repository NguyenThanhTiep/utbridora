package vn.utbridora.auth.modules.cooperation.application;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Component;
import vn.utbridora.auth.modules.cooperation.port.ScreeningDecisionPort;
import static vn.utbridora.auth.operations.WorkflowValues.failure;
/** Turning the feature off never waives an already persisted obligation. */
@Component public class T5ScreeningBoundary {
    private final JdbcTemplate jdbc;private final ObjectProvider<ScreeningDecisionPort> owner;
    public T5ScreeningBoundary(JdbcTemplate jdbc,ObjectProvider<ScreeningDecisionPort> owner){this.jdbc=jdbc;this.owner=owner;}
    public ScreeningDecisionPort.Summary summary(Authentication auth,String proposal,long version){
        var p=owner.getIfAvailable();if(p!=null)return p.summary(auth,proposal,version);
        return jdbc.queryForObject("SELECT COUNT(*) FROM screening_requirements WHERE proposal_item_id=?",Integer.class,proposal)>0
            ?ScreeningDecisionPort.Summary.unavailable():ScreeningDecisionPort.Summary.notRequired();
    }
    public void shared(String cooperation,String proposal){var p=owner.getIfAvailable();if(p!=null)p.shared(cooperation,proposal);else if(jdbc.queryForObject("SELECT COUNT(*) FROM screening_plans WHERE cooperation_id=? AND state='PUBLISHED'",Integer.class,cooperation)>0)throw failure(503,"SCREENING_DEPENDENCY_UNAVAILABLE");}
    public void accept(Authentication auth,String proposal,long version){var p=owner.getIfAvailable();if(p!=null)p.requirePass(auth,proposal,version);else if(jdbc.queryForObject("SELECT COUNT(*) FROM screening_requirements WHERE proposal_item_id=?",Integer.class,proposal)>0)throw failure(503,"SCREENING_DEPENDENCY_UNAVAILABLE");}
}
