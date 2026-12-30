package vn.utbridora.auth.freelance;

import java.util.*;
import java.util.function.Supplier;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullAndEmptySource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.core.Authentication;
import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.authorization.AccountSecurityPort;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.operations.OperationLedger;
import vn.utbridora.auth.security.AppPrincipal;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;

class FreelanceTransitionCommandRegressionTest {
    final JdbcTemplate jdbc = mock(JdbcTemplate.class);
    final FreelanceAuthority authority = mock(FreelanceAuthority.class);
    final OperationLedger ledger = mock(OperationLedger.class);
    final FreelanceStore store = spy(new FreelanceStore(jdbc, authority, ledger, mock(AuditService.class)));
    final FreelanceProjects projects = new FreelanceProjects(store, mock(AccountSecurityPort.class));
    final Authentication auth = new TestingAuthenticationToken(new AppPrincipal("00000000-0000-0000-0000-000000000001", "manager@example.test", null, 1L, List.of()), null, "ROLE_USER");
    final Map<String, Object> project = Map.of("id", "00000000-0000-0000-0000-000000000003", "enterprise_org_id", "00000000-0000-0000-0000-000000000002", "version", 1L, "current_revision", 1L);
    final FreelanceInputs.Reason reason = new FreelanceInputs.Reason(1L, "USER_ACTION", "ref");

    @ParameterizedTest @NullAndEmptySource @ValueSource(strings = {"UNKNOWN"})
    void authorityDenialWinsOverInvalidCommandAndNeverReachesLedger(String command) {
        doReturn(project).when(store).project("00000000-0000-0000-0000-000000000003");
        var denied = new OperationFailure(403, "ACCESS_DENIED", "Denied", null);
        doThrow(denied).when(authority).requireManage(auth, project);
        assertSame(denied, assertThrows(OperationFailure.class, () -> projects.transition(auth, "00000000-0000-0000-0000-000000000003", "00000000-0000-0000-0000-000000000004", reason, command)));
        verifyNoInteractions(ledger);
    }
    @ParameterizedTest @NullAndEmptySource @ValueSource(strings = {"UNKNOWN"})
    void authorizedInvalidCommandIsRejectedBeforeIdempotencyLedger(String command) {
        doReturn(project).when(store).project("00000000-0000-0000-0000-000000000003");
        var error = assertThrows(OperationFailure.class, () -> projects.transition(auth, "00000000-0000-0000-0000-000000000003", "00000000-0000-0000-0000-000000000004", reason, command));
        assertEquals(400, error.status);
        assertEquals("SCHEMA_VALIDATION", error.code);
        verify(authority).requireManage(auth, project);
        verifyNoInteractions(ledger, jdbc);
    }
    @Test void validCancelStillMutatesThroughTheLedger() {
        doReturn(project).when(store).project("00000000-0000-0000-0000-000000000003");
        doReturn(Map.of("state", "DRAFT")).when(store).current(project);
        doReturn(Map.of("id", "00000000-0000-0000-0000-000000000003", "state", "CANCELLED")).when(store).projectView(auth, project);
        doNothing().when(store).event(any(), anyMap(), anyString(), anyString(), anyLong(), anyString(), any(), any());
        when(ledger.execute(any(), any(), any(), any())).thenAnswer(inv -> ((Supplier<?>) inv.getArgument(2)).get());
        var result = projects.transition(auth, "00000000-0000-0000-0000-000000000003", "00000000-0000-0000-0000-000000000004", reason, "CANCEL");
        assertEquals("CANCELLED", result.get("state"));
        verify(authority).requireManage(auth, project);
        verify(ledger).execute(any(), any(), any(), any());
        verify(jdbc).update(contains("SET state=?"), eq("CANCELLED"), eq("00000000-0000-0000-0000-000000000003"), eq(1L));
    }
}
