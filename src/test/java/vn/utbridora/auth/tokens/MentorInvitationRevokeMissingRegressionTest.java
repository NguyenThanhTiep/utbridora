package vn.utbridora.auth.tokens;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.dao.EmptyResultDataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.authorization.AuthorizationPolicy;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.operations.OperationLedger;
import vn.utbridora.auth.organization.MembershipRepository;
import vn.utbridora.auth.security.AppPrincipal;
import vn.utbridora.auth.user.UserRepository;

class MentorInvitationRevokeMissingRegressionTest {

    @Test
    void revokeMapsMissingInvitationTo404ResourceNotFound() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        when(jdbc.queryForObject(eq("SELECT email FROM mentor_invitation_refs WHERE id=?"), eq(String.class), anyString()))
            .thenThrow(new EmptyResultDataAccessException(1));

        var service = new MentorInvitationService(
            jdbc,
            mock(MentorScopePort.class),
            mock(UserRepository.class),
            mock(MembershipRepository.class),
            mock(TokenRepository.class),
            mock(EmailService.class),
            mock(AuthorizationPolicy.class),
            mock(OperationLedger.class),
            mock(AuditService.class)
        );

        var auth = new UsernamePasswordAuthenticationToken(
            new AppPrincipal(UUID.randomUUID().toString(), "qa@utbridora.vn", "QA Actor", 1L, List.of()),
            null,
            List.of()
        );

        var ex = assertThrows(OperationFailure.class, () -> service.revoke(
            auth,
            UUID.randomUUID().toString(),
            UUID.randomUUID().toString(),
            new MentorInvitationService.Revoke(1L, "CANCELLED")
        ));
        assertEquals(404, ex.status);
        assertEquals("RESOURCE_NOT_FOUND", ex.code);
    }
}
