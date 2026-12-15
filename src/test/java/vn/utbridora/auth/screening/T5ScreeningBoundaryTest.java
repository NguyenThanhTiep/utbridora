package vn.utbridora.auth.screening;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.support.StaticListableBeanFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import vn.utbridora.auth.modules.cooperation.application.T5ScreeningBoundary;
import vn.utbridora.auth.modules.cooperation.port.ScreeningDecisionPort;
import vn.utbridora.auth.operations.OperationFailure;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
class T5ScreeningBoundaryTest {
    @Test void featureOffCannotWaivePersistedRequirement(){var jdbc=mock(JdbcTemplate.class);when(jdbc.queryForObject("SELECT COUNT(*) FROM screening_requirements WHERE proposal_item_id=?",Integer.class,"proposal")).thenReturn(1);var guard=new T5ScreeningBoundary(jdbc,new StaticListableBeanFactory().getBeanProvider(ScreeningDecisionPort.class));var denied=assertThrows(OperationFailure.class,()->guard.accept(null,"proposal",4));assertEquals(503,denied.status);assertEquals("SCREENING_DEPENDENCY_UNAVAILABLE",denied.code);}
    @Test void featureOffCannotShareIntoPublishedPlan(){var jdbc=mock(JdbcTemplate.class);when(jdbc.queryForObject("SELECT COUNT(*) FROM screening_plans WHERE cooperation_id=? AND state='PUBLISHED'",Integer.class,"cooperation")).thenReturn(1);var guard=new T5ScreeningBoundary(jdbc,new StaticListableBeanFactory().getBeanProvider(ScreeningDecisionPort.class));assertEquals(503,assertThrows(OperationFailure.class,()->guard.shared("cooperation","proposal")).status);}
    @Test void legacyWithoutRequirementRetainsExistingDecisionPath(){var jdbc=mock(JdbcTemplate.class);when(jdbc.queryForObject("SELECT COUNT(*) FROM screening_requirements WHERE proposal_item_id=?",Integer.class,"proposal")).thenReturn(0);var guard=new T5ScreeningBoundary(jdbc,new StaticListableBeanFactory().getBeanProvider(ScreeningDecisionPort.class));assertDoesNotThrow(()->guard.accept(null,"proposal",3));}

    @Test void featureOffSummaryRemainsBlockedForPersistedRequirement(){var jdbc=mock(JdbcTemplate.class);when(jdbc.queryForObject("SELECT COUNT(*) FROM screening_requirements WHERE proposal_item_id=?",Integer.class,"proposal")).thenReturn(1);var guard=new T5ScreeningBoundary(jdbc,new StaticListableBeanFactory().getBeanProvider(ScreeningDecisionPort.class));var summary=guard.summary(null,"proposal",4);assertEquals("UNAVAILABLE",summary.status());assertFalse(summary.satisfied());assertTrue(summary.required());}
    @Test void legacySummaryIsExplicitWhenNoRequirementExists(){var jdbc=mock(JdbcTemplate.class);when(jdbc.queryForObject("SELECT COUNT(*) FROM screening_requirements WHERE proposal_item_id=?",Integer.class,"proposal")).thenReturn(0);var guard=new T5ScreeningBoundary(jdbc,new StaticListableBeanFactory().getBeanProvider(ScreeningDecisionPort.class));assertEquals("NOT_REQUIRED",guard.summary(null,"proposal",4).status());assertTrue(guard.summary(null,"proposal",4).satisfied());}
    @Test void readOnlyViewerWithoutDecisionOrScreeningDutyCannotSeePublishedOutcomes(){
        var jdbc=mock(JdbcTemplate.class);var authority=mock(ScreeningAuthority.class);
        var store=spy(new ScreeningStore(jdbc,authority,null,null,null));
        when(jdbc.queryForList("SELECT * FROM screening_requirements WHERE proposal_item_id=? FOR UPDATE","proposal")).thenReturn(java.util.List.of(java.util.Map.of("required_plan_id","plan")));
        doReturn(java.util.Map.of("enterprise_org_id","org")).when(store).plan("plan");
        var guard=new ScreeningDecisionGuard(store,null,null);org.springframework.test.util.ReflectionTestUtils.setField(guard,"core",mock(vn.utbridora.auth.authorization.AuthorizationPolicy.class));
        var summary=guard.summary(null,"proposal",4);assertEquals("RESTRICTED",summary.status());assertFalse(summary.satisfied());assertTrue(summary.rounds().isEmpty());
    }
}
