package vn.utbridora.auth.freelance;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import java.util.Arrays;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.core.Authentication;
import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.collaboration.CollaborationPageCursors;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.operations.OperationLedger;
import vn.utbridora.auth.security.AppPrincipal;

class FreelanceValidationOracleBugQaTest {

    private static Authentication authFor(String userId) {
        TestingAuthenticationToken token = new TestingAuthenticationToken(
                new AppPrincipal(userId, userId + "@ut.edu.vn", null, 1L, List.of()), null, "ROLE_USER");
        token.setAuthenticated(true);
        return token;
    }

    @Test
    void freelanceReviewAndDecisionRejectNullDecisionWith400SchemaValidationNotNpe() {
        OperationFailure reviewErr = assertThrows(OperationFailure.class,
                () -> new FreelanceInputs.Review(1L, null, "REF-1", "Comment"),
                "Review with null decision must throw OperationFailure(400), not NullPointerException");
        assertEquals(400, reviewErr.status);
        assertEquals("SCHEMA_VALIDATION", reviewErr.code);

        OperationFailure decisionErr = assertThrows(OperationFailure.class,
                () -> new FreelanceInputs.Decision(1L, null),
                "Decision with null decision must throw OperationFailure(400), not NullPointerException");
        assertEquals(400, decisionErr.status);
        assertEquals("SCHEMA_VALIDATION", decisionErr.code);
    }

    @Test
    void freelanceApplyRejectsNullElementInSharedFieldsWith400SchemaValidationNotNpe() {
        OperationFailure err = assertThrows(OperationFailure.class,
                () -> new FreelanceInputs.Apply(1L, "Interested in project", Arrays.asList("SKILLS", null), List.of(), true),
                "Apply with null element in sharedFields must throw OperationFailure(400), not NullPointerException");
        assertEquals(400, err.status);
        assertEquals("SCHEMA_VALIDATION", err.code);
    }

    @Test
    void freelanceReadsProjectsRejectsNullModeWith400SchemaValidationNotNpe() {
        FreelanceStore store = new FreelanceStore(mock(JdbcTemplate.class), mock(FreelanceAuthority.class),
                mock(OperationLedger.class), mock(AuditService.class));
        CollaborationPageCursors cursors = mock(CollaborationPageCursors.class);
        FreelanceReads reads = new FreelanceReads(store, cursors);

        OperationFailure err = assertThrows(OperationFailure.class,
                () -> reads.projects(authFor("u-1"), null, null, 20),
                "projects() with null mode must throw OperationFailure(400), not NullPointerException");
        assertEquals(400, err.status);
        assertEquals("SCHEMA_VALIDATION", err.code);
    }

    @Test
    void freelanceProjectsTransitionRejectsNullCommandBeforeLedgerWithoutNpe() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        FreelanceAuthority auth = mock(FreelanceAuthority.class);
        OperationLedger ledger = mock(OperationLedger.class);
        FreelanceStore store = spy(new FreelanceStore(jdbc, auth, ledger, mock(AuditService.class)));
        String projectId = UUID.randomUUID().toString();
        String key = UUID.randomUUID().toString();
        String managerId = UUID.randomUUID().toString();
        doReturn(java.util.Map.of("id", projectId, "enterprise_org_id", UUID.randomUUID().toString(), "version", 1L, "current_revision", 1L))
                .when(store).project(projectId);
        doReturn(java.util.Map.of("state", "DRAFT")).when(store).current(anyMap());
        when(ledger.execute(any(), any(), any(), any())).thenAnswer(inv -> {
            java.util.function.Supplier<?> fn = inv.getArgument(2);
            return fn.get();
        });

        FreelanceProjects projects = new FreelanceProjects(store, mock(vn.utbridora.auth.authorization.AccountSecurityPort.class));
        FreelanceInputs.Reason reason = new FreelanceInputs.Reason(1L, "USER_ACTION", "REF-1");

        OperationFailure err = assertThrows(OperationFailure.class,
                () -> projects.transition(authFor(managerId), projectId, key, reason, null),
                "transition() with null command must throw OperationFailure(400), not NullPointerException");
        assertEquals(400, err.status);
        assertEquals("SCHEMA_VALIDATION", err.code);
    }

    @Test
    void freelanceProjectsRevokeChecksAuthenticationBeforeAssignmentLookupOracle() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        FreelanceStore store = new FreelanceStore(jdbc, mock(FreelanceAuthority.class),
                mock(OperationLedger.class), mock(AuditService.class));
        when(jdbc.queryForList(contains("freelance_project_assignments"), anyString())).thenReturn(List.of());

        FreelanceProjects projects = new FreelanceProjects(store, mock(vn.utbridora.auth.authorization.AccountSecurityPort.class));
        FreelanceInputs.Reason reason = new FreelanceInputs.Reason(1L, "REVOKE", "REF-2");

        OperationFailure err = assertThrows(OperationFailure.class,
                () -> projects.revoke(null, UUID.randomUUID().toString(), UUID.randomUUID().toString(), reason),
                "Unauthenticated revoke() must fail with 401 SESSION_EXPIRED before leaking 404 existence oracle");
        assertEquals(401, err.status);
        verifyNoInteractions(jdbc);
    }
}
