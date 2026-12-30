package vn.utbridora.auth.permissions;

import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import vn.utbridora.auth.authorization.AuthorizationPolicy;
import vn.utbridora.auth.authorization.SchoolDelegationAccess;
import vn.utbridora.auth.authorization.SchoolDelegationService;
import vn.utbridora.auth.modules.internship.infrastructure.WorkspaceAuthority;
import vn.utbridora.auth.onboarding.OrganizationAuthority;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.security.AppPrincipal;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

class PermissionManagementNullParamRegressionTest {

    @Test
    @SuppressWarnings("unchecked")
    void grantsAndHistoryRejectNullViewAndKindWith400InsteadOfNpe() {
        String userId = UUID.randomUUID().toString();
        AuthorizationPolicy core = mock(AuthorizationPolicy.class);
        when(core.isSelf(any(), eq(userId))).thenReturn(true);

        PermissionManagement pm = new PermissionManagement(
            mock(JdbcTemplate.class), core, mock(OrganizationAuthority.class),
            mock(SchoolDelegationAccess.class), mock(SchoolDelegationService.class),
            mock(WorkspaceAuthority.class), mock(ObjectProvider.class), mock(ObjectProvider.class));

        Authentication auth = UsernamePasswordAuthenticationToken.authenticated(
            new AppPrincipal(userId, "test@ut.edu.vn", null, 1L, List.of()), null, List.of());

        OperationFailure grantsErr = assertThrows(OperationFailure.class,
            () -> pm.grants(auth, null, null, null, null, null, 0, 20));
        assertEquals(400, grantsErr.status);
        assertEquals("SCHEMA_VALIDATION", grantsErr.code);

        OperationFailure historyErr = assertThrows(OperationFailure.class,
            () -> pm.history(auth, null, UUID.randomUUID().toString(), 0, 20));
        assertEquals(400, historyErr.status);
        assertEquals("SCHEMA_VALIDATION", historyErr.code);
    }
}
