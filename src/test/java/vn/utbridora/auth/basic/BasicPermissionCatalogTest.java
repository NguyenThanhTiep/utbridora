package vn.utbridora.auth.basic;

import java.util.List;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import vn.utbridora.auth.authorization.AdministrationGuard;
import vn.utbridora.auth.authorization.AuthorizationPolicy;
import vn.utbridora.auth.authorization.PermissionCatalog;
import vn.utbridora.auth.security.AppPrincipal;
import vn.utbridora.auth.user.Role;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class BasicPermissionCatalogTest {

    @AfterEach
    void clearSecurityContext() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void permissionCatalogReturnsTrueWhenCountPositiveAndFalseWhenZeroOrNull() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        when(jdbc.queryForObject(contains("SELECT count(*)"), eq(Integer.class), eq("ADMIN"), eq("admin:users:manage")))
            .thenReturn(1);
        when(jdbc.queryForObject(contains("SELECT count(*)"), eq(Integer.class), eq("STUDENT"), eq("admin:users:manage")))
            .thenReturn(0);
        when(jdbc.queryForObject(contains("SELECT count(*)"), eq(Integer.class), eq("ENTERPRISE"), eq("unknown:perm")))
            .thenReturn(null);

        PermissionCatalog catalog = new PermissionCatalog(jdbc);
        assertTrue(catalog.granted(Role.ADMIN, "admin:users:manage"));
        assertFalse(catalog.granted(Role.STUDENT, "admin:users:manage"));
        assertFalse(catalog.granted(Role.ENTERPRISE, "unknown:perm"));
    }

    @Test
    void permissionCatalogListsOrderedPermissionsForRole() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        when(jdbc.queryForList(contains("ORDER BY permission_code"), eq(String.class), eq("SCHOOL_STAFF")))
            .thenReturn(List.of("file:download", "student_profile:school:read"));

        PermissionCatalog catalog = new PermissionCatalog(jdbc);
        assertEquals(List.of("file:download", "student_profile:school:read"), catalog.permissions(Role.SCHOOL_STAFF));
    }

    @Test
    void administrationGuardAcquiresGlobalLockAndAllowsAuthorizedAdmin() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        AuthorizationPolicy policy = mock(AuthorizationPolicy.class);
        when(jdbc.queryForObject(contains("GLOBAL_ADMIN"), eq(String.class))).thenReturn("GLOBAL_ADMIN");

        AppPrincipal principal = new AppPrincipal("admin-1", "admin@ut.edu.vn", null, 1L, List.of());
        var auth = UsernamePasswordAuthenticationToken.authenticated(principal, null, List.of());
        SecurityContextHolder.getContext().setAuthentication(auth);
        when(policy.hasGlobal(auth, "admin:users:manage")).thenReturn(true);

        AdministrationGuard guard = new AdministrationGuard(jdbc, policy);
        assertDoesNotThrow(() -> guard.lockAndCheckActor("admin-1", "admin:users:manage"));
        verify(jdbc).queryForObject(contains("GLOBAL_ADMIN"), eq(String.class));
    }

    @Test
    void administrationGuardDeniesUnauthenticatedMismatchedActorOrMissingPermission() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        AuthorizationPolicy policy = mock(AuthorizationPolicy.class);
        when(jdbc.queryForObject(contains("GLOBAL_ADMIN"), eq(String.class))).thenReturn("GLOBAL_ADMIN");

        AdministrationGuard guard = new AdministrationGuard(jdbc, policy);

        // No authentication
        assertThrows(AccessDeniedException.class, () -> guard.lockAndCheckActor("admin-1", "admin:users:manage"));

        // Mismatched actor id
        AppPrincipal principal = new AppPrincipal("admin-2", "admin2@ut.edu.vn", null, 1L, List.of());
        var auth = UsernamePasswordAuthenticationToken.authenticated(principal, null, List.of());
        SecurityContextHolder.getContext().setAuthentication(auth);
        assertThrows(AccessDeniedException.class, () -> guard.lockAndCheckActor("admin-1", "admin:users:manage"));

        // Matching actor id but missing global permission
        when(policy.hasGlobal(auth, "admin:users:manage")).thenReturn(false);
        assertThrows(AccessDeniedException.class, () -> guard.lockAndCheckActor("admin-2", "admin:users:manage"));
    }
}
