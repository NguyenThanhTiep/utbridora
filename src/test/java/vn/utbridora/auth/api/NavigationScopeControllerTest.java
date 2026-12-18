package vn.utbridora.auth.api;

import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import vn.utbridora.auth.authorization.EffectivePermissionService;
import vn.utbridora.auth.authorization.SchoolDelegationAccess;
import vn.utbridora.auth.security.AppPrincipal;
import vn.utbridora.auth.user.Role;
import static org.mockito.Mockito.*;
import static org.junit.jupiter.api.Assertions.*;

class NavigationScopeControllerTest {
    final EffectivePermissionService permissions=mock(EffectivePermissionService.class);
    final SchoolDelegationAccess delegations=mock(SchoolDelegationAccess.class);
    final NavigationScopeController controller=new NavigationScopeController(permissions,delegations);
    final org.springframework.security.core.Authentication actor=UsernamePasswordAuthenticationToken.authenticated(
        new AppPrincipal("self","self@example.test",null,0,List.of()),null,List.of());
    @Test void roleCatalogueWithoutCurrentDelegationDoesNotExposeImport() {
        when(permissions.forUser("self")).thenReturn(List.of(new EffectivePermissionService.PermissionGrant(Role.SCHOOL_STAFF,"school",List.of("schoolRosterImport:manage"))));
        when(delegations.currentScopes(actor,"schoolRosterImport:manage")).thenReturn(List.of());
        assertTrue(controller.schoolScopes(actor).isEmpty());
    }
    @Test void scopesBelongToTheAuthenticatedSchoolAndRetainValidityBoundaries() {
        when(permissions.forUser("self")).thenReturn(List.of(new EffectivePermissionService.PermissionGrant(Role.SCHOOL_STAFF,"school",List.of("t3:workspace:read"))));
        Instant from=Instant.parse("2026-01-01T00:00:00Z"),until=Instant.parse("2027-01-01T00:00:00Z");
        when(delegations.currentScopes(actor,"t3:workspace:read")).thenReturn(List.of(
            new SchoolDelegationAccess.ConfirmationScope("own","school","term","TEST",from,until),
            new SchoolDelegationAccess.ConfirmationScope("foreign","other-school","term","TEST",from,until)));
        assertEquals(List.of(new NavigationScopeController.Capability("school","term","t3:workspace:read",from,until)),controller.schoolScopes(actor));
        verify(permissions).forUser("self");
    }
    @Test void studentEnterpriseAndAdminCataloguesDoNotBecomeSchoolAuthority() {
        when(permissions.forUser("self")).thenReturn(List.of(
            new EffectivePermissionService.PermissionGrant(Role.ENTERPRISE,"enterprise",List.of("schoolRosterImport:manage")),
            new EffectivePermissionService.PermissionGrant(Role.ADMIN,null,List.of("schoolRosterImport:manage")),
            new EffectivePermissionService.PermissionGrant(Role.STUDENT,"school",List.of("schoolRosterImport:manage"))));
        assertTrue(controller.schoolScopes(actor).isEmpty());verifyNoInteractions(delegations);
    }
}
