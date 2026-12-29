package vn.utbridora.auth.notifications;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import jakarta.persistence.EntityManager;
import jakarta.persistence.Query;
import java.lang.reflect.Field;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import vn.utbridora.auth.authorization.AuthorizationPolicy;
import vn.utbridora.auth.authorization.SchoolDelegationAccess;
import vn.utbridora.auth.modules.internship.infrastructure.WorkspaceAuthority;
import vn.utbridora.auth.onboarding.OrganizationAuthority;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.permissions.PermissionManagement;
import vn.utbridora.auth.security.AppPrincipal;
import vn.utbridora.auth.user.Role;

class NotificationAuthPermissionBugQaTest {

    private static Authentication authenticated(String userId) {
        TestingAuthenticationToken token = new TestingAuthenticationToken(
                new AppPrincipal(userId, userId + "@ut.edu.vn", null, 1L, List.of()), null, "ROLE_USER");
        token.setAuthenticated(true);
        return token;
    }

    private static Authentication unauthenticatedWithPrincipal(String userId) {
        return UsernamePasswordAuthenticationToken.unauthenticated(
                new AppPrincipal(userId, userId + "@ut.edu.vn", null, 1L, List.of()), null);
    }

    @Test
    void notificationAccessSelfRejectsUnauthenticatedTokenWithAppPrincipal() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        when(jdbc.queryForObject(contains("FROM users"), eq(Integer.class), anyString(), anyLong()))
                .thenReturn(1);

        NotificationAccess access = new NotificationAccess(
                jdbc, mock(AuthorizationPolicy.class), mock(SchoolDelegationAccess.class),
                mock(vn.utbridora.auth.collaboration.GroupConversationOwner.class),
                mock(vn.utbridora.auth.modules.internship.infrastructure.OperationsAccess.class),
                mock(vn.utbridora.auth.modules.internship.infrastructure.CaseRuntime.class),
                mock(ObjectProvider.class), mock(ObjectProvider.class), mock(WorkspaceAuthority.class));
        Authentication unauth = unauthenticatedWithPrincipal("user-unauth");

        OperationFailure err = assertThrows(OperationFailure.class, () -> access.self(unauth),
                "Unauthenticated token carrying AppPrincipal must be rejected with 401 SESSION_EXPIRED");
        assertEquals(401, err.status);
    }

    @Test
    void authorizationPolicyHoldOrganizationRejectsUnauthenticatedToken() throws Exception {
        AuthorizationPolicy policy = new AuthorizationPolicy(
                mock(vn.utbridora.auth.organization.MembershipRepository.class),
                mock(vn.utbridora.auth.organization.OrganizationRepository.class),
                mock(vn.utbridora.auth.authorization.PermissionCatalog.class),
                mock(vn.utbridora.auth.authorization.ProfileVisibilityPort.class),
                mock(vn.utbridora.auth.user.UserRepository.class));
        EntityManager em = mock(EntityManager.class);
        Query query = mock(Query.class);
        when(em.createNativeQuery(anyString())).thenReturn(query);
        when(em.createNativeQuery(anyString(), any(Class.class))).thenReturn(query);
        when(query.setParameter(anyInt(), any())).thenReturn(query);
        when(query.getResultList()).thenReturn(List.of(1));
        when(query.getSingleResult()).thenReturn(1L);

        Field emField = AuthorizationPolicy.class.getDeclaredField("entityManager");
        emField.setAccessible(true);
        emField.set(policy, em);

        Authentication unauth = unauthenticatedWithPrincipal("user-bypass");
        assertFalse(policy.holdOrganization(unauth, "org-1", Role.ENTERPRISE, "t5:proposal:read"),
                "holdOrganization must fail closed (false) when auth.isAuthenticated() is false");
        verifyNoInteractions(em);
    }

    @Test
    void notificationServiceListRejectsNullStateCategoryAndSearchWithoutNpe() {
        NotificationAccess access = mock(NotificationAccess.class);
        Authentication auth = authenticated("user-1");
        when(access.self(auth)).thenReturn("user-1");

        NotificationService service = new NotificationService(mock(JdbcTemplate.class), access, mock(NotificationTargets.class));

        OperationFailure nullState = assertThrows(OperationFailure.class,
                () -> service.list(auth, null, "", null, null, "", null, 20),
                "list() with null state must throw OperationFailure(400), not NullPointerException");
        assertEquals(400, nullState.status);

        assertDoesNotThrow(() -> service.list(auth, "all", null, null, null, null, null, 20),
                "list() with null optional category/search must not throw NullPointerException");
    }

    @Test
    void notificationTargetsHrefHandlesNullCategoryOnCaseAndNonUuidResourceIdWithoutCrash() {
        NotificationAccess access = mock(NotificationAccess.class);
        Authentication auth = authenticated("stu-1");
        String caseId = UUID.randomUUID().toString();
        when(access.self(auth)).thenReturn("stu-1");
        when(access.one(contains("internship_cases"), eq(caseId))).thenReturn(Map.of("student_user_id", "stu-1"));

        NotificationTargets targets = new NotificationTargets(access);

        Map<String, Object> caseWithNullCat = new HashMap<>();
        caseWithNullCat.put("resource_type", "CASE");
        caseWithNullCat.put("resource_id", caseId);
        caseWithNullCat.put("category", null);
        String href = assertDoesNotThrow(() -> targets.href(auth, caseWithNullCat),
                "href() on CASE with null category must not throw NullPointerException");
        assertEquals("/thuc-tap/cua-toi#case=" + caseId, href);

        Map<String, Object> badId = new HashMap<>();
        badId.put("resource_type", "SELF");
        badId.put("resource_id", "not-a-uuid");
        OperationFailure badErr = assertThrows(OperationFailure.class, () -> targets.href(auth, badId),
                "href() with malformed non-UUID resource_id must throw OperationFailure(404), not IllegalArgumentException");
        assertEquals(404, badErr.status);
    }

    @Test
    @SuppressWarnings("unchecked")
    void permissionManagementGrantsAndHistoryRejectNullViewAndKindWith400NotNpe() {
        AuthorizationPolicy core = mock(AuthorizationPolicy.class);
        Authentication auth = authenticated("user-pm");
        when(core.isSelf(auth, "user-pm")).thenReturn(true);

        PermissionManagement pm = new PermissionManagement(
                mock(JdbcTemplate.class), core, mock(OrganizationAuthority.class),
                mock(SchoolDelegationAccess.class), mock(vn.utbridora.auth.authorization.SchoolDelegationService.class),
                mock(WorkspaceAuthority.class), mock(ObjectProvider.class), mock(ObjectProvider.class));

        OperationFailure nullView = assertThrows(OperationFailure.class,
                () -> pm.grants(auth, null, null, null, null, null, 0, 20),
                "grants() with null view must throw OperationFailure(400), not NullPointerException");
        assertEquals(400, nullView.status);

        OperationFailure nullKind = assertThrows(OperationFailure.class,
                () -> pm.history(auth, null, UUID.randomUUID().toString(), 0, 20),
                "history() with null kind must throw OperationFailure(400), not NullPointerException");
        assertEquals(400, nullKind.status);
    }
}
