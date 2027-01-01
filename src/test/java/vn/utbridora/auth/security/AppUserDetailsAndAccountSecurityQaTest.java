package vn.utbridora.auth.security;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.DisabledException;
import org.springframework.security.authentication.LockedException;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import vn.utbridora.auth.authorization.AccountSecurityService;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.organization.Membership;
import vn.utbridora.auth.organization.MembershipRepository;
import vn.utbridora.auth.user.AccountStatus;
import vn.utbridora.auth.user.Role;
import vn.utbridora.auth.user.UserAccount;
import vn.utbridora.auth.user.UserRepository;

class AppUserDetailsAndAccountSecurityQaTest {

    private final UserRepository users = mock(UserRepository.class);
    private final MembershipRepository memberships = mock(MembershipRepository.class);
    private final AppUserDetailsService detailsService = new AppUserDetailsService(users, memberships);
    private final AccountSecurityService securityService = new AccountSecurityService(users);

    private static UserAccount user(AccountStatus status, Instant lockedUntil, long secVer) {
        var u = new UserAccount();
        u.id = UUID.randomUUID().toString();
        u.email = "sv@utbridora.test";
        u.passwordHash = "{bcrypt}hash";
        u.status = status;
        u.lockedUntil = lockedUntil;
        u.securityVersion = secVer;
        return u;
    }

    @Test
    void tc01_unknownEmailThrowsUsernameNotFoundAndTrimsInput() {
        when(users.findByEmailIgnoreCase("missing@utbridora.test")).thenReturn(Optional.empty());
        assertThrows(UsernameNotFoundException.class,
                () -> detailsService.loadUserByUsername("  missing@utbridora.test  "));
    }

    @Test
    void tc02_inactiveUserThrowsDisabledException() {
        var u = user(AccountStatus.SUSPENDED, null, 1L);
        when(users.findByEmailIgnoreCase("sv@utbridora.test")).thenReturn(Optional.of(u));
        assertThrows(DisabledException.class, () -> detailsService.loadUserByUsername("sv@utbridora.test"));
    }

    @Test
    void tc03_temporarilyLockedUserThrowsLockedException() {
        var u = user(AccountStatus.ACTIVE, Instant.now().plusSeconds(300), 1L);
        when(users.findByEmailIgnoreCase("sv@utbridora.test")).thenReturn(Optional.of(u));
        assertThrows(LockedException.class, () -> detailsService.loadUserByUsername("sv@utbridora.test"));
    }

    @Test
    void tc04_activeUserWithExpiredLockReturnsDistinctRoleAuthorities() {
        var u = user(AccountStatus.ACTIVE, Instant.now().minusSeconds(60), 4L);
        var m1 = new Membership(); m1.role = Role.STUDENT; m1.active = true;
        var m2 = new Membership(); m2.role = Role.STUDENT; m2.active = true;
        var m3 = new Membership(); m3.role = Role.ENTERPRISE; m3.active = true;
        when(users.findByEmailIgnoreCase("sv@utbridora.test")).thenReturn(Optional.of(u));
        when(memberships.findByUserIdAndActiveTrue(u.id)).thenReturn(List.of(m1, m2, m3));

        var principal = (AppPrincipal) detailsService.loadUserByUsername("sv@utbridora.test");
        assertEquals(u.id, principal.userId());
        assertEquals(4L, principal.securityVersion());
        assertEquals(2, principal.getAuthorities().size());
    }

    @Test
    void tc05_invalidateDeduplicatesSortsIncrementsVersionAndFlushes() {
        UUID idA = UUID.fromString("00000000-0000-0000-0000-000000000001");
        UUID idB = UUID.fromString("00000000-0000-0000-0000-000000000002");
        var uA = user(AccountStatus.ACTIVE, null, 2L); uA.id = idA.toString();
        var uB = user(AccountStatus.ACTIVE, null, 7L); uB.id = idB.toString();
        when(users.findByIdForUpdate(idA.toString())).thenReturn(Optional.of(uA));
        when(users.findByIdForUpdate(idB.toString())).thenReturn(Optional.of(uB));

        securityService.invalidate(List.of(idB.toString(), idA.toString(), idB.toString()));
        assertEquals(3L, uA.securityVersion);
        assertEquals(8L, uB.securityVersion);
        verify(users, times(1)).findByIdForUpdate(idA.toString());
        verify(users, times(1)).findByIdForUpdate(idB.toString());
        verify(users).flush();
    }

    @Test
    void tc06_invalidateMissingUserThrows404ResourceNotFound() {
        UUID missing = UUID.randomUUID();
        when(users.findByIdForUpdate(missing.toString())).thenReturn(Optional.empty());
        var ex = assertThrows(OperationFailure.class, () -> securityService.invalidate(List.of(missing.toString())));
        assertEquals(404, ex.status);
        assertEquals("RESOURCE_NOT_FOUND", ex.code);
    }
}
