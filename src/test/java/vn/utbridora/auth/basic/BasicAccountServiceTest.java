package vn.utbridora.auth.basic;

import java.time.Instant;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.springframework.security.authentication.CredentialsExpiredException;
import org.springframework.security.crypto.password.PasswordEncoder;
import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.core.AccountService;
import vn.utbridora.auth.security.AppPrincipal;
import vn.utbridora.auth.user.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

/** Exercises real account state transitions against an in-memory entity and mocked repository. */
class BasicAccountServiceTest {
    private final UserRepository users = mock(UserRepository.class);
    private final AuditService audit = mock(AuditService.class);
    private final AccountService service = new AccountService(users, mock(PasswordEncoder.class), audit);
    private final AppPrincipal principal = new AppPrincipal("test-user", "tester@example.test", null, 7, List.of());
    private UserAccount active() {
        var user = new UserAccount(); user.id = principal.userId(); user.email = principal.getUsername();
        user.status = AccountStatus.ACTIVE; user.securityVersion = 7;
        when(users.findByIdForUpdate(user.id)).thenReturn(Optional.of(user));
        when(users.findByEmailForUpdate(user.email)).thenReturn(Optional.of(user)); return user;
    }
    @Test void AUTH_LOGIN_06_firstFailureIncrementsCounter() {
        var user = active(); service.failedLogin(" tester@example.test ");
        assertEquals(1, user.failedAttempts); assertNull(user.lockedUntil);
    }
    @Test void AUTH_LOGIN_07_fifthFailureLocksForFifteenMinutes() {
        var user = active(); user.failedAttempts = 4; var before = Instant.now();
        service.failedLogin(user.email); var after = Instant.now();
        assertEquals(0, user.failedAttempts);
        assertFalse(user.lockedUntil.isBefore(before.plusSeconds(900)));
        assertFalse(user.lockedUntil.isAfter(after.plusSeconds(900)));
    }
    @Test void AUTH_LOGIN_07_failureDuringLockDoesNotExtendLock() {
        var user = active(); user.lockedUntil = Instant.now().plusSeconds(300); var lock = user.lockedUntil;
        service.failedLogin(user.email); assertEquals(lock, user.lockedUntil); assertEquals(0, user.failedAttempts);
    }
    @ParameterizedTest @EnumSource(value = AccountStatus.class, names = "ACTIVE", mode = EnumSource.Mode.EXCLUDE)
    void AUTH_LOGIN_07_unavailableAccountDoesNotAccumulateFailures(AccountStatus status) {
        var user = active(); user.status = status; service.failedLogin(user.email);
        assertEquals(0, user.failedAttempts); assertNull(user.lockedUntil);
    }
    @Test void AUTH_LOGIN_05_successClearsOldFailuresAndExpiredLock() {
        var user = active(); user.failedAttempts = 3; user.lockedUntil = Instant.now().minusSeconds(1);
        service.successfulLogin(principal); assertEquals(0, user.failedAttempts); assertNull(user.lockedUntil);
        verify(audit).write(user.id, "LOGIN", "user", user.id, "SUCCESS");
    }
    @Test void AUTH_LOGIN_07_stillLockedAccountCannotLogin() {
        var user = active(); user.lockedUntil = Instant.now().plusSeconds(600);
        assertThrows(CredentialsExpiredException.class, () -> service.successfulLogin(principal)); verifyNoInteractions(audit);
    }
    @Test void AUTH_SESSION_03_revokedVersionCannotLogin() {
        var user = active(); user.securityVersion++;
        assertThrows(CredentialsExpiredException.class, () -> service.successfulLogin(principal)); verifyNoInteractions(audit);
    }
    @Test void AUTH_LOGIN_unknownAccountDoesNotCreateUser() {
        when(users.findByEmailForUpdate("missing@example.test")).thenReturn(Optional.empty());
        assertDoesNotThrow(() -> service.failedLogin("missing@example.test")); verify(users, never()).save(any());
    }
}
