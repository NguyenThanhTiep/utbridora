package vn.utbridora.auth;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;

import vn.utbridora.auth.authorization.AuthorizationPolicy;
import vn.utbridora.auth.authorization.PermissionCatalog;
import vn.utbridora.auth.authorization.ProfileVisibilityPort;
import vn.utbridora.auth.organization.MembershipRepository;
import vn.utbridora.auth.organization.Organization;
import vn.utbridora.auth.organization.OrganizationRepository;
import vn.utbridora.auth.security.AppPrincipal;
import vn.utbridora.auth.user.AccountStatus;
import vn.utbridora.auth.user.Role;
import vn.utbridora.auth.user.UserAccount;
import vn.utbridora.auth.user.UserRepository;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class BasicAuthorizationTest {

    private MembershipRepository memberships;
    private OrganizationRepository organizations;
    private PermissionCatalog catalog;
    private UserRepository users;
    private AuthorizationPolicy policy;

    private static final String USER_ID = "test-user";
    private static final String ORG_ID = "org-A";

    private static final String ADMIN_PERMISSION =
            "cooperation:school:review";

    private static final String ENTERPRISE_PERMISSION =
            "student_profile:shared:read";

    @BeforeEach
    void setUp() {

        memberships = mock(MembershipRepository.class);
        organizations = mock(OrganizationRepository.class);
        catalog = mock(PermissionCatalog.class);
        users = mock(UserRepository.class);

        policy = new AuthorizationPolicy(
                memberships,
                organizations,
                catalog,
                mock(ProfileVisibilityPort.class),
                users
        );

        UserAccount user = new UserAccount();
        user.id = USER_ID;
        user.email = "qa@example.test";
        user.status = AccountStatus.ACTIVE;
        user.securityVersion = 2L;

        when(users.findById(USER_ID))
                .thenReturn(Optional.of(user));
    }

    private UsernamePasswordAuthenticationToken auth(long version) {

        AppPrincipal principal = new AppPrincipal(
                USER_ID,
                "qa@example.test",
                null,
                version,
                List.of()
        );

        return UsernamePasswordAuthenticationToken.authenticated(
                principal,
                null,
                List.of()
        );
    }

    private void grantEnterpriseAccess() {

        Organization org = new Organization();

        org.id = ORG_ID;
        org.type = Organization.Type.ENTERPRISE;
        org.status = Organization.Status.VERIFIED;

        when(organizations.findById(ORG_ID))
                .thenReturn(Optional.of(org));

        when(memberships
                .existsByUserIdAndOrganizationIdAndRoleAndActiveTrue(
                        USER_ID, ORG_ID, Role.ENTERPRISE
                ))
                .thenReturn(true);

        when(catalog.granted(
                Role.ENTERPRISE, ENTERPRISE_PERMISSION
        )).thenReturn(true);
    }

    // TC01: Người chưa đăng nhập bị từ chối
    @Test
    void anonymousUserIsDenied() {

        assertFalse(
                policy.hasGlobal(null, ADMIN_PERMISSION)
        );
    }

    // TC02: Admin có quyền hợp lệ được truy cập
    @Test
    void authorizedAdminCanAccess() {

        when(memberships
                .existsByUserIdAndOrganizationIdIsNullAndRoleAndActiveTrue(
                        USER_ID, Role.ADMIN
                ))
                .thenReturn(true);

        when(catalog.granted(Role.ADMIN, ADMIN_PERMISSION))
                .thenReturn(true);

        assertTrue(
                policy.hasGlobal(auth(2L), ADMIN_PERMISSION)
        );
    }

    // TC03: Người không có quyền Admin bị từ chối
    @Test
    void nonAdminUserIsDenied() {

        // Người dùng không có membership Admin.
        when(catalog.granted(Role.ADMIN, ADMIN_PERMISSION))
                .thenReturn(true);

        assertFalse(
                policy.hasGlobal(auth(2L), ADMIN_PERMISSION)
        );
    }

    // TC04: Thành viên truy cập đúng tổ chức
    @Test
    void authorizedEnterpriseMemberCanAccess() {

        grantEnterpriseAccess();

        assertTrue(policy.hasOrganization(
                auth(2L),
                ORG_ID,
                Role.ENTERPRISE,
                ENTERPRISE_PERMISSION
        ));
    }

    // TC05: Truy cập sai tổ chức bị từ chối
    @Test
    void differentOrganizationIsDenied() {

        grantEnterpriseAccess();

        assertFalse(policy.hasOrganization(
                auth(2L),
                "org-B",
                Role.ENTERPRISE,
                ENTERPRISE_PERMISSION
        ));
    }

    // TC06: ID tổ chức không khớp
    @Test
    void mismatchedOrganizationRequestIsDenied() {

        grantEnterpriseAccess();

        assertFalse(policy.hasOrganizationForRequest(
                auth(2L),
                "org-A",
                "org-B",
                Role.ENTERPRISE,
                ENTERPRISE_PERMISSION
        ));
    }

    // TC07: Phiên đăng nhập cũ không còn quyền truy cập
    @Test
    void staleSecurityVersionIsDenied() {

        assertFalse(
                policy.isSelf(auth(1L), USER_ID)
        );
    }
}