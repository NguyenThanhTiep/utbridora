package vn.utbridora.auth.screening;

import java.time.*;
import java.util.*;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.api.Test;
import java.util.function.*;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.core.Authentication;
import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.authorization.AccountSecurityPort;
import vn.utbridora.auth.modules.cooperation.port.ScreeningSourcePort;
import vn.utbridora.auth.operations.*;
import vn.utbridora.auth.security.AppPrincipal;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class ScreeningPlanMandateOrderRegressionTest {
    static final String USER="11111111-1111-4111-8111-111111111111", ENT="22222222-2222-4222-8222-222222222222",
        SCHOOL="33333333-3333-4333-8333-333333333333", TERM="44444444-4444-4444-8444-444444444444",
        COOP="55555555-5555-4555-8555-555555555555", KEY="66666666-6666-4666-8666-666666666666";
    static class Fixture {
        final JdbcTemplate jdbc=mock(JdbcTemplate.class);
        final ScreeningAuthority authority=mock(ScreeningAuthority.class);
        final OperationLedger ledger=mock(OperationLedger.class);
        final AuditService audit=mock(AuditService.class);
        final Authentication auth=new TestingAuthenticationToken(new AppPrincipal(USER,"rep@example.test",null,1L,List.of()),null,"ROLE_USER");
        final ScreeningPlans plans=new ScreeningPlans(new ScreeningStore(jdbc,authority,mock(ScreeningSourcePort.class),ledger,audit),mock(AccountSecurityPort.class));
        Fixture(String state,String term) {
            var row=new LinkedHashMap<String,Object>(Map.of("id",COOP,"enterprise_org_id",ENT,"school_org_id",SCHOOL,"term_id",TERM,"state",state));
            when(jdbc.queryForList(contains("FROM cooperations WHERE id=?"),eq(COOP))).thenReturn(List.of(row));
            when(jdbc.queryForList(contains("SELECT status FROM terms WHERE id=?"),eq(TERM))).thenReturn(List.of(Map.of("status",term)));
        }
        ScreeningInputs.Plan input() {
            var base=Instant.parse("2090-12-01T10:00:00Z");
            return new ScreeningInputs.Plan(UUID.fromString(COOP),"INTERVIEW",base.plusSeconds(3600),base.plusSeconds(14400),null,List.of("Technical fit"),base.plusSeconds(7200),base.plusSeconds(10800));
        }
        void noCommandOrWrites() {
            verifyNoInteractions(ledger,audit);
            assertTrue(mockingDetails(jdbc).getInvocations().stream().noneMatch(i->i.getMethod().getName().equals("update")));
        }
    }
    @ParameterizedTest @CsvSource({"REJECTED,ACTIVE,403","APPROVED,CLOSED,403","APPROVED,ACTIVE,403","DRAFT,ACTIVE,404"})
    void unauthorizedCallersReceiveTheirAuthorityFailureForEverySourceState(String state,String term,int status) {
        var f=new Fixture(state,term);
        when(f.authority.mandate(f.auth,ENT,SCHOOL,"SCREENING_MANAGE")).thenThrow(new OperationFailure(status,"ACCESS_DENIED","denied",null));
        var error=assertThrows(OperationFailure.class,()->f.plans.create(f.auth,KEY,f.input()));
        assertEquals(status,error.status);assertEquals("ACCESS_DENIED",error.code);
        verify(f.authority).mandate(f.auth,ENT,SCHOOL,"SCREENING_MANAGE");f.noCommandOrWrites();
    }
    @ParameterizedTest @CsvSource({"REJECTED,ACTIVE","APPROVED,CLOSED","DRAFT,ACTIVE"})
    void authorizedCallersStillReceiveSourceConflictBeforeAnyCommand(String state,String term) {
        var f=new Fixture(state,term);
        var error=assertThrows(OperationFailure.class,()->f.plans.create(f.auth,KEY,f.input()));
        assertEquals(409,error.status);assertEquals("SCREENING_SOURCE_INVALID",error.code);
        verify(f.authority).mandate(f.auth,ENT,SCHOOL,"SCREENING_MANAGE");f.noCommandOrWrites();
    }
    @Test @SuppressWarnings("unchecked")
    void authorizedLiveSourceReachesTheLedgerOnlyAfterMandateCheck() {
        var f=new Fixture("APPROVED","ACTIVE");
        var sentinel=new OperationFailure(503,"LEDGER_UNAVAILABLE","ledger probe",null);
        when(f.ledger.execute(any(),eq(Map.class),any(Supplier.class),any(Function.class))).thenThrow(sentinel);
        assertSame(sentinel,assertThrows(OperationFailure.class,()->f.plans.create(f.auth,KEY,f.input())));
        var order=inOrder(f.authority,f.ledger);
        order.verify(f.authority).mandate(f.auth,ENT,SCHOOL,"SCREENING_MANAGE");
        order.verify(f.ledger).execute(any(),eq(Map.class),any(Supplier.class),any(Function.class));
        assertTrue(mockingDetails(f.jdbc).getInvocations().stream().noneMatch(i->i.getMethod().getName().equals("update")));
    }
}
