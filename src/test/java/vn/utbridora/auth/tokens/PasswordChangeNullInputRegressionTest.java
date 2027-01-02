package vn.utbridora.auth.tokens;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.CredentialsExpiredException;
import org.springframework.security.crypto.password.PasswordEncoder;
import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.organization.MembershipRepository;
import vn.utbridora.auth.organization.OrganizationRepository;
import vn.utbridora.auth.user.*;

/** Exercises the real service with persistence/mail doubles; does not prove transaction delivery. */
class PasswordChangeNullInputRegressionTest {
    private final TokenRepository tokens = mock(TokenRepository.class);
    private final UserRepository users = mock(UserRepository.class);
    private final MembershipRepository memberships = mock(MembershipRepository.class);
    private final OrganizationRepository organizations = mock(OrganizationRepository.class);
    private final PasswordEncoder encoder = mock(PasswordEncoder.class);
    private final EmailService email = mock(EmailService.class);
    private final AuditService audit = mock(AuditService.class);
    private final AccountTokenService service = new AccountTokenService(
        tokens, users, memberships, organizations, encoder, email, audit);
    private final UserAccount user = new UserAccount();

    PasswordChangeNullInputRegressionTest() {
        user.id = "fixture-user"; user.email = "fixture@example.test";
        user.status = AccountStatus.ACTIVE; user.securityVersion = 2L;
        user.passwordHash = "synthetic-encoded-fixture";
        when(users.findByIdForUpdate(user.id)).thenReturn(Optional.of(user));
    }

    @Test void nullPasswordRejectsBeforeTokenLookupEncodingOrEmailAndPreservesAccount() {
        assertThrows(IllegalArgumentException.class,
            () -> service.requestPasswordChange(user.id, 2L, null));
        verifyNoInteractions(tokens, encoder, email, audit, memberships, organizations);
        verify(users).findByIdForUpdate(user.id);
        verifyNoMoreInteractions(users);
        assertEquals("synthetic-encoded-fixture", user.passwordHash);
        assertEquals(2L, user.securityVersion);
        assertEquals(AccountStatus.ACTIVE, user.status);
    }

    @Test void revokedSessionStillTakesPrecedenceOverNullPasswordValidation() {
        assertThrows(CredentialsExpiredException.class,
            () -> service.requestPasswordChange(user.id, 1L, null));
        verifyNoInteractions(tokens, encoder, email, audit);
    }

    @Test void inactiveAccountStillTakesPrecedenceOverNullPasswordValidation() {
        user.status = AccountStatus.SUSPENDED;
        assertThrows(CredentialsExpiredException.class,
            () -> service.requestPasswordChange(user.id, 2L, null));
        verifyNoInteractions(tokens, encoder, email, audit);
    }

    @Test void validCurrentPasswordStillIssuesAResetEmail() {
        when(encoder.matches("synthetic-current-password", user.passwordHash)).thenReturn(true);
        when(users.findByEmailForUpdate(user.email)).thenReturn(Optional.of(user));
        when(tokens.findByUserIdAndPurposeAndConsumedAtIsNull(user.id, OneTimeToken.Purpose.PASSWORD_RESET))
            .thenReturn(List.of());
        service.requestPasswordChange(user.id, 2L, "synthetic-current-password");
        verify(encoder).matches("synthetic-current-password", user.passwordHash);
        var saved = org.mockito.ArgumentCaptor.forClass(OneTimeToken.class);
        verify(tokens).save(saved.capture());
        assertEquals(user.id, saved.getValue().userId);
        assertEquals(OneTimeToken.Purpose.PASSWORD_RESET, saved.getValue().purpose);
        verify(email).reset(eq(user.email), anyString());
        assertEquals(2L, user.securityVersion);
    }
}
