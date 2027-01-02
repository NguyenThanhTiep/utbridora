package vn.utbridora.auth.authorization;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import vn.utbridora.auth.operations.OperationFailure;

class SchoolDelegationManagementDetailAuthRegressionTest {

    @Test
    void detailRejectsNullAndUnauthenticatedCallerWith401BeforeServiceRead() {
        SchoolDelegationService service = mock(SchoolDelegationService.class);
        String missingId = UUID.randomUUID().toString();
        when(service.read(missingId))
            .thenThrow(new OperationFailure(404, "RESOURCE_NOT_FOUND", "Không tìm thấy.", null));

        var management = new SchoolDelegationManagement(
            mock(JdbcTemplate.class),
            mock(AuthorizationPolicy.class),
            mock(SchoolDelegationAccess.class),
            service
        );

        var nullEx = assertThrows(OperationFailure.class, () -> management.detail(null, false, missingId));
        assertEquals(401, nullEx.status);

        var unauth = UsernamePasswordAuthenticationToken.unauthenticated("guest", null);
        var unauthEx = assertThrows(OperationFailure.class, () -> management.detail(unauth, false, missingId));
        assertEquals(401, unauthEx.status);

        verify(service, never()).read(anyString());
    }
}
