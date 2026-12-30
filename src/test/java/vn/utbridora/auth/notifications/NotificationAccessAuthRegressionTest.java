package vn.utbridora.auth.notifications;

import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import vn.utbridora.auth.authorization.AuthorizationPolicy;
import vn.utbridora.auth.authorization.SchoolDelegationAccess;
import vn.utbridora.auth.collaboration.GroupConversationOwner;
import vn.utbridora.auth.modules.internship.infrastructure.CaseRuntime;
import vn.utbridora.auth.modules.internship.infrastructure.OperationsAccess;
import vn.utbridora.auth.modules.internship.infrastructure.WorkspaceAuthority;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.security.AppPrincipal;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class NotificationAccessAuthRegressionTest {

    @Test
    @SuppressWarnings("unchecked")
    void selfRejectsUnauthenticatedTokenCarryingAppPrincipalWith401() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        when(jdbc.queryForObject(contains("FROM users"), eq(Integer.class), anyString(), anyLong()))
            .thenReturn(1);

        NotificationAccess access = new NotificationAccess(
            jdbc, mock(AuthorizationPolicy.class), mock(SchoolDelegationAccess.class),
            mock(GroupConversationOwner.class), mock(OperationsAccess.class),
            mock(CaseRuntime.class), mock(ObjectProvider.class),
            mock(ObjectProvider.class), mock(WorkspaceAuthority.class));

        Authentication unauth = UsernamePasswordAuthenticationToken.unauthenticated(
            new AppPrincipal("user-unauth", "user-unauth@ut.edu.vn", null, 1L, List.of()), null);

        OperationFailure err = assertThrows(OperationFailure.class, () -> access.self(unauth));
        assertEquals(401, err.status);
        assertEquals("SESSION_EXPIRED", err.code);
        verifyNoInteractions(jdbc);
    }
}
