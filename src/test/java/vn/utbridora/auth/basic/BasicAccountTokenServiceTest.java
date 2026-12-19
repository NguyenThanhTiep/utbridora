package vn.utbridora.auth.basic;

import java.time.Instant;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.*;
import org.springframework.security.crypto.password.PasswordEncoder;
import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.organization.*;
import vn.utbridora.auth.tokens.*;
import vn.utbridora.auth.tokens.OneTimeToken.Purpose;
import vn.utbridora.auth.user.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

/** Real lifecycle methods with mocked persistence/mail. Does not prove transactions or delivery. */
class BasicAccountTokenServiceTest {
    private final TokenRepository tokens = mock(TokenRepository.class);
    private final UserRepository users = mock(UserRepository.class);
    private final MembershipRepository memberships = mock(MembershipRepository.class);
    private final PasswordEncoder encoder = mock(PasswordEncoder.class);
    private final EmailService mail = mock(EmailService.class);
    private final AuditService audit = mock(AuditService.class);
    private final AccountTokenService service = new AccountTokenService(tokens, users, memberships,
            mock(OrganizationRepository.class), encoder, mail, audit);
    private static final String RAW = "synthetic-lifecycle-token";
    private static final String PASSWORD = "Test-Password-2026";
    private UserAccount user() {
        var user = new UserAccount(); user.id = "test-user"; user.email = "tester@example.test";
        user.passwordHash = "old-encoded-fixture"; user.status = AccountStatus.ACTIVE; user.securityVersion = 7;
        when(users.findByIdForUpdate(user.id)).thenReturn(Optional.of(user));
        when(users.findByEmailForUpdate(user.email)).thenReturn(Optional.of(user)); return user;
    }
    private OneTimeToken reset() {
        user(); var token = new OneTimeToken(); token.id = "test-token"; token.userId = "test-user";
        token.email = "tester@example.test"; token.purpose = Purpose.PASSWORD_RESET;
        token.tokenHash = TokenCodec.hash(RAW); token.expiresAt = Instant.now().plusSeconds(1800);
        when(tokens.findByTokenHashAndPurpose(token.tokenHash, token.purpose)).thenReturn(Optional.of(token));
        when(tokens.findForUpdate(token.tokenHash, token.purpose)).thenReturn(Optional.of(token));
        when(tokens.consumeIfUsable(eq(token.id), any())).thenReturn(1); return token;
    }
    @Test void AUTH_FORGOT_04_normalizesEmailInvalidatesOldResetAndIssuesThirtyMinuteReset() {
        var user = user(); var old = new OneTimeToken();
        when(tokens.findByUserIdAndPurposeAndConsumedAtIsNull(user.id, Purpose.PASSWORD_RESET)).thenReturn(List.of(old));
        var before = Instant.now(); service.forgotPassword(" Tester@Example.Test "); var after = Instant.now();
        assertNotNull(old.consumedAt);
        var saved = org.mockito.ArgumentCaptor.forClass(OneTimeToken.class); verify(tokens).save(saved.capture());
        var token = saved.getValue(); assertEquals(user.id, token.userId); assertEquals(user.email, token.email);
        assertEquals(Purpose.PASSWORD_RESET, token.purpose);
        assertFalse(token.expiresAt.isBefore(before.plusSeconds(1800))); assertFalse(token.expiresAt.isAfter(after.plusSeconds(1800)));
        var raw = org.mockito.ArgumentCaptor.forClass(String.class); verify(mail).reset(eq(user.email), raw.capture());
        assertEquals(TokenCodec.hash(raw.getValue()), token.tokenHash);
    }
    @Test void AUTH_FORGOT_05_unknownEmailDoesNotCreateTokenOrSendMail() {
        when(users.findByEmailForUpdate("unknown@example.test")).thenReturn(Optional.empty());
        service.forgotPassword("unknown@example.test"); verifyNoInteractions(tokens, mail);
    }
    @ParameterizedTest @EnumSource(value = AccountStatus.class, names = "ACTIVE", mode = EnumSource.Mode.EXCLUDE)
    void AUTH_FORGOT_unavailableAccountDoesNotReceiveRecovery(AccountStatus status) {
        var user = user(); user.status = status; service.forgotPassword(user.email); verifyNoInteractions(tokens, mail);
    }
    @Test void AUTH_RESET_08_successUpdatesPasswordRevokesVersionAndClearsLock() {
        var token = reset(); var user = users.findByIdForUpdate(token.userId).orElseThrow();
        user.failedAttempts = 4; user.lockedUntil = Instant.now().plusSeconds(600);
        var other = new OneTimeToken();
        when(tokens.findByUserIdAndPurposeAndConsumedAtIsNull(user.id, Purpose.PASSWORD_RESET)).thenReturn(List.of(other));
        when(encoder.encode(PASSWORD)).thenReturn("new-encoded-fixture");
        service.resetPassword(RAW, PASSWORD);
        assertEquals("new-encoded-fixture", user.passwordHash); assertEquals(8, user.securityVersion);
        assertEquals(0, user.failedAttempts); assertNull(user.lockedUntil);
        assertNotNull(token.consumedAt); assertNotNull(other.consumedAt);
        verify(audit).write(user.id, "PASSWORD_RESET", "user", user.id, "SUCCESS"); verifyNoInteractions(mail);
    }
    @ParameterizedTest @ValueSource(strings = {"expired", "consumed", "revoked"})
    void AUTH_RESET_09_unusableTokensCannotChangePassword(String state) {
        var token = reset();
        switch (state) { case "expired" -> token.expiresAt = Instant.now().minusSeconds(1);
            case "consumed" -> token.consumedAt = Instant.now(); default -> token.revokedAt = Instant.now(); }
        assertThrows(IllegalArgumentException.class, () -> service.resetPassword(RAW, PASSWORD));
        verify(tokens, never()).consumeIfUsable(anyString(), any()); verifyNoInteractions(encoder, audit, mail);
    }
    @Test void AUTH_RESET_09_atomicConsumptionFailureCannotChangePassword() {
        var token = reset(); when(tokens.consumeIfUsable(eq(token.id), any())).thenReturn(0);
        assertThrows(IllegalArgumentException.class, () -> service.resetPassword(RAW, PASSWORD));
        verifyNoInteractions(encoder, audit);
    }
    @Test void AUTH_RESET_09_secondUseOfConsumedTokenIsRejected() {
        reset(); service.resetPassword(RAW, PASSWORD);
        assertThrows(IllegalArgumentException.class, () -> service.resetPassword(RAW, PASSWORD));
        verify(encoder, times(1)).encode(PASSWORD); verify(tokens, times(1)).consumeIfUsable(anyString(), any());
    }
    @Test void AUTH_RESET_unknownTokenIsRejected() {
        assertThrows(IllegalArgumentException.class, () -> service.resetPassword(RAW, PASSWORD));
        verifyNoInteractions(users, encoder, audit);
    }
    @Test void AUTH_RESET_03_shortPasswordIsRejectedBeforeLoadingToken() {
        assertThrows(IllegalArgumentException.class, () -> service.resetPassword(RAW, "short"));
        verifyNoInteractions(tokens, users, encoder, audit);
    }
    @Test void AUTH_ACTIVATE_07_invitationCreatesActiveUserAndRequestedMembership() {
        var token = new OneTimeToken(); token.id = "invite-test"; token.email = "invited@example.test";
        token.tokenHash = TokenCodec.hash(RAW); token.purpose = Purpose.INVITATION;
        token.expiresAt = Instant.now().plusSeconds(300); token.inviteRole = Role.STUDENT; token.organizationId = "test-school";
        when(tokens.findByTokenHashAndPurpose(token.tokenHash, Purpose.INVITATION)).thenReturn(Optional.of(token));
        when(tokens.findForUpdate(token.tokenHash, Purpose.INVITATION)).thenReturn(Optional.of(token));
        when(tokens.consumeIfUsable(eq(token.id), any())).thenReturn(1);
        when(encoder.encode(PASSWORD)).thenReturn("new-encoded-fixture");
        when(users.save(any())).thenAnswer(call -> { UserAccount u = call.getArgument(0); u.id = "invited-user"; return u; });
        service.acceptInvitation(RAW, " Test User ", PASSWORD);
        verify(users).save(argThat(u -> u.status == AccountStatus.ACTIVE && u.displayName.equals("Test User")
                && u.passwordHash.equals("new-encoded-fixture") && u.email.equals(token.email)));
        verify(memberships).save(argThat(m -> m.active && m.role == Role.STUDENT
                && m.userId.equals("invited-user") && m.organizationId.equals("test-school")));
        assertNotNull(token.consumedAt); verify(audit).write("invited-user", "ACCOUNT_ACTIVATED", "user", "invited-user", "SUCCESS");
    }
    @Test void AUTH_ACTIVATE_08_unknownInvitationCannotCreateUserOrMembership() {
        assertThrows(IllegalArgumentException.class, () -> service.acceptInvitation(RAW, "Test User", PASSWORD));
        verifyNoInteractions(users, memberships, encoder);
    }
}
