package vn.utbridora.auth.freelance;

import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.core.Authentication;
import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.collaboration.CollaborationPageCursors;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.operations.OperationLedger;
import vn.utbridora.auth.security.AppPrincipal;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class FreelanceReadsModeRegressionTest {

    private static Authentication authFor(String userId) {
        TestingAuthenticationToken token = new TestingAuthenticationToken(
            new AppPrincipal(userId, userId + "@ut.edu.vn", null, 1L, List.of()), null, "ROLE_USER");
        token.setAuthenticated(true);
        return token;
    }

    @Test
    void projectsRejectsNullAndUnknownModesWith400SchemaValidation() {
        FreelanceStore store = new FreelanceStore(
            mock(JdbcTemplate.class), mock(FreelanceAuthority.class),
            mock(OperationLedger.class), mock(AuditService.class));
        FreelanceReads reads = new FreelanceReads(store, mock(CollaborationPageCursors.class));

        OperationFailure nullErr = assertThrows(OperationFailure.class,
            () -> reads.projects(authFor("u-1"), null, null, 20));
        assertEquals(400, nullErr.status);
        assertEquals("SCHEMA_VALIDATION", nullErr.code);

        OperationFailure unknownErr = assertThrows(OperationFailure.class,
            () -> reads.projects(authFor("u-1"), "INVALID_MODE", null, 20));
        assertEquals(400, unknownErr.status);
        assertEquals("SCHEMA_VALIDATION", unknownErr.code);
    }
}
