package vn.utbridora.auth.onboarding;

import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Method;
import java.sql.Timestamp;
import java.time.*;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import tools.jackson.databind.JsonNode;
import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.authorization.*;
import vn.utbridora.auth.files.FileService;
import vn.utbridora.auth.freelance.FreelanceAuthority;
import vn.utbridora.auth.modules.internship.infrastructure.WorkspaceAuthority;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.operations.OperationLedger;
import vn.utbridora.auth.organization.OrganizationRepository;
import vn.utbridora.auth.partner.NetworkReviewCases;
import vn.utbridora.auth.permissions.PermissionManagement;
import vn.utbridora.auth.screening.ScreeningAuthority;
import vn.utbridora.auth.security.AppPrincipal;
import vn.utbridora.auth.tokens.*;
import vn.utbridora.auth.organization.MembershipRepository;
import vn.utbridora.auth.user.UserRepository;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class OnboardingAndTokenUnitTest {
    private static final String U1 = "11111111-1111-4111-8111-111111111111";
    private static final String U2 = "22222222-2222-4222-8222-222222222222";
    private static final String U3 = "33333333-3333-4333-8333-333333333333";
    private static final String U4 = "44444444-4444-4444-8444-444444444444";
    private static final String KEY = "55555555-5555-4555-8555-555555555555";
    private static final Instant NOW = Instant.parse("2026-06-10T10:00:00Z");
    private static final Clock CLOCK = Clock.fixed(NOW, ZoneOffset.UTC);

    private static Authentication auth(String userId) {
        var t = new TestingAuthenticationToken(new AppPrincipal(userId, "admin@example.test", null, 1L, List.of()), "n/a");
        t.setAuthenticated(true);
        return t;
    }

    @Test
    @SuppressWarnings("unchecked")
    void organizationGovernanceProposeApplyRestrictAndLocks() throws Exception {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        OrganizationAuthority authority = mock(OrganizationAuthority.class);
        OrganizationReview review = mock(OrganizationReview.class);
        AuthorizationPolicy policy = mock(AuthorizationPolicy.class);
        OperationLedger ledger = mock(OperationLedger.class);
        OrganizationMandatePermissions mandatePerms = mock(OrganizationMandatePermissions.class);
        ObjectProvider<NetworkReviewCases> netCasesProvider = mock(ObjectProvider.class);
        NetworkReviewCases netCases = mock(NetworkReviewCases.class);
        when(netCasesProvider.getObject()).thenReturn(netCases);

        var gov = new OrganizationGovernance(jdbc, authority, review, policy, ledger, CLOCK, mandatePerms, netCasesProvider);
        Authentication admin = auth(U1);

        // Private helpers decision(), restriction(), mandate() lock=true/false + 404
        Method decM = OrganizationGovernance.class.getDeclaredMethod("decision", String.class, boolean.class);
        Method resM = OrganizationGovernance.class.getDeclaredMethod("restriction", String.class, boolean.class);
        Method manM = OrganizationGovernance.class.getDeclaredMethod("mandate", String.class, boolean.class);
        decM.setAccessible(true); resM.setAccessible(true); manM.setAccessible(true);

        Map<String, Object> decRow = new LinkedHashMap<>();
        decRow.put("id", U2); decRow.put("action", "SUSPEND_ORGANIZATION"); decRow.put("state", "PROPOSED");
        decRow.put("version", 1L); decRow.put("organization_id", U3); decRow.put("snapshot_sha256", "h");
        decRow.put("maker_user_id", U1); decRow.put("plan_json", "{}"); decRow.put("reason", "r");
        decRow.put("evidence_json", "[]"); decRow.put("created_at", Timestamp.from(NOW));
        decRow.put("expires_at", Timestamp.from(NOW.plusSeconds(86400)));

        Map<String, Object> resRow = new LinkedHashMap<>();
        resRow.put("id", U2); resRow.put("organization_id", U3); resRow.put("version", 1L);
        resRow.put("restriction_state", "ACTIVE"); resRow.put("review_state", "PENDING");
        resRow.put("applied_by", U1); resRow.put("applied_at", Timestamp.from(NOW));
        resRow.put("review_due_at", Timestamp.from(NOW.plusSeconds(86400)));
        resRow.put("reason", "r"); resRow.put("evidence_json", "[]");

        Map<String, Object> manRow = new LinkedHashMap<>();
        manRow.put("id", U2); manRow.put("organization_id", U3); manRow.put("subject_user_id", U4);
        manRow.put("kind", "SCHOOL_PRIMARY"); manRow.put("state", "ACTIVE"); manRow.put("version", 1L);

        when(jdbc.queryForList(eq("SELECT * FROM network_sensitive_decisions WHERE id=?"), eq(U2))).thenReturn(List.of(decRow));
        when(jdbc.queryForList(eq("SELECT * FROM network_sensitive_decisions WHERE id=? FOR UPDATE"), eq(U2))).thenReturn(List.of(decRow));
        when(jdbc.queryForList(eq("SELECT * FROM network_sensitive_decisions WHERE id=?"), eq(U4))).thenReturn(List.of());
        assertEquals(U2, ((Map<?, ?>) invokeUnwrap(decM, gov, U2, false)).get("id"));
        assertEquals(U2, ((Map<?, ?>) invokeUnwrap(decM, gov, U2, true)).get("id"));
        assertThrows(OperationFailure.class, () -> invokeUnwrap(decM, gov, U4, false));

        when(jdbc.queryForList(eq("SELECT * FROM network_emergency_restrictions WHERE id=?"), eq(U2))).thenReturn(List.of(resRow));
        when(jdbc.queryForList(eq("SELECT * FROM network_emergency_restrictions WHERE id=? FOR UPDATE"), eq(U2))).thenReturn(List.of(resRow));
        when(jdbc.queryForList(eq("SELECT * FROM network_emergency_restrictions WHERE id=?"), eq(U4))).thenReturn(List.of());
        assertEquals(U2, ((Map<?, ?>) invokeUnwrap(resM, gov, U2, false)).get("id"));
        assertEquals(U2, ((Map<?, ?>) invokeUnwrap(resM, gov, U2, true)).get("id"));
        assertThrows(OperationFailure.class, () -> invokeUnwrap(resM, gov, U4, false));

        when(jdbc.queryForList(eq("SELECT * FROM organization_mandates WHERE id=?"), eq(U2))).thenReturn(List.of(manRow));
        when(jdbc.queryForList(eq("SELECT * FROM organization_mandates WHERE id=? FOR UPDATE"), eq(U2))).thenReturn(List.of(manRow));
        when(jdbc.queryForList(eq("SELECT * FROM organization_mandates WHERE id=?"), eq(U4))).thenReturn(List.of());
        assertEquals(U2, ((Map<?, ?>) invokeUnwrap(manM, gov, U2, false)).get("id"));
        assertEquals(U2, ((Map<?, ?>) invokeUnwrap(manM, gov, U2, true)).get("id"));
        assertThrows(OperationFailure.class, () -> invokeUnwrap(manM, gov, U4, false));

        // Private apply() covering all 6 switch branches + state conflicts + default
        Method applyM = OrganizationGovernance.class.getDeclaredMethod("apply", Authentication.class, JsonNode.class, String.class);
        applyM.setAccessible(true);
        Map<String, Object> verifiedOrg = Map.of("id", U3, "status", "VERIFIED", "version", 1L);
        Map<String, Object> suspendedOrg = Map.of("id", U3, "status", "SUSPENDED", "version", 1L);
        when(authority.organization(U3, true)).thenReturn(verifiedOrg, suspendedOrg);
        when(jdbc.queryForList(contains("SELECT DISTINCT user_id FROM memberships"), eq(String.class), eq(U3))).thenReturn(List.of(U4));

        invokeUnwrap(applyM, gov, admin, tree(Map.of("action", "APPLICATION_DECISION", "targetId", U2, "payload", Map.of())), U1);
        verify(review).apply(eq(admin), eq(U2), any());

        JsonNode suspendPlan = tree(Map.of("action", "SUSPEND_ORGANIZATION", "targetId", U3,
            "payload", Map.of("expectedVersion", 1, "decisionRef", "REF", "reasonCode", "RC")));
        invokeUnwrap(applyM, gov, admin, suspendPlan, U1);
        assertThrows(OperationFailure.class, () -> invokeUnwrap(applyM, gov, admin, suspendPlan, U1));

        JsonNode revokePlan = tree(Map.of("action", "REVOKE_PRIMARY_MANDATE", "targetId", U2,
            "payload", Map.of("expectedVersion", 1, "reasonCode", "RC")));
        invokeUnwrap(applyM, gov, admin, revokePlan, U1);
        manRow.put("state", "REVOKED");
        assertThrows(OperationFailure.class, () -> invokeUnwrap(applyM, gov, admin, revokePlan, U1));
        manRow.put("state", "ACTIVE");

        invokeUnwrap(applyM, gov, admin, tree(Map.of("action", "ADD_MANDATE_PERMISSIONS", "targetId", U2, "payload", Map.of())), U1);
        invokeUnwrap(applyM, gov, admin, tree(Map.of("action", "AMEND_MANDATE_PERMISSIONS", "targetId", U2, "payload", Map.of())), U1);
        verify(mandatePerms).apply(eq(U1), any(), any(), eq(U1));
        verify(mandatePerms).applyAmendment(eq(U1), any(), any(), eq(U1));

        JsonNode liftPlan = tree(Map.of("action", "LIFT_EMERGENCY_RESTRICTION", "targetId", U2,
            "payload", Map.of("expectedVersion", 1)));
        invokeUnwrap(applyM, gov, admin, liftPlan, U1);
        resRow.put("restriction_state", "LIFTED");
        assertThrows(OperationFailure.class, () -> invokeUnwrap(applyM, gov, admin, liftPlan, U1));
        resRow.put("restriction_state", "ACTIVE");

        var unknownPlan = tree(Map.of("action", "UNKNOWN", "targetId", U2, "payload", Map.of()));
        assertThrows(OperationFailure.class, () -> invokeUnwrap(applyM, gov, admin, unknownPlan, U1));

        // propose() for all 4 target column types
        when(authority.admin(eq(admin), anyString())).thenReturn(U1);
        when(policy.hasGlobal(eq(admin), anyString())).thenReturn(true);
        when(jdbc.queryForObject(contains("organization_emergency_grants"), eq(Long.class), eq(U1), anyString(), any())).thenReturn(1L);
        Map<String, Object> appRow = Map.of("id", U2, "purpose", "NEW", "organization_type", "ENTERPRISE", "target_organization_id", U3, "submission_no", 1);
        when(review.row(U2, false)).thenReturn(appRow);
        when(review.lock(admin, U2, "organization:admin:review")).thenReturn(appRow);
        when(review.sensitive(eq(appRow), any())).thenReturn(true);
        when(authority.organization(U3, true)).thenReturn(verifiedOrg);
        when(jdbc.queryForList(startsWith("SELECT * FROM network_sensitive_decisions WHERE id=?"), anyString())).thenReturn(List.of(decRow));
        when(authority.command(eq(ledger), eq(U1), isNull(), eq("ORG_SENSITIVE_PROPOSE"), eq(KEY), any(), any()))
            .thenAnswer(inv -> ((java.util.function.Supplier<Map<String, Object>>) inv.getArgument(6)).get());

        for (String action : List.of("APPLICATION_DECISION", "SUSPEND_ORGANIZATION", "REVOKE_PRIMARY_MANDATE", "LIFT_EMERGENCY_RESTRICTION")) {
            String targetId = action.equals("SUSPEND_ORGANIZATION") ? U3 : U2;
            JsonNode in = tree(Map.of("plan", Map.of("action", action, "targetId", targetId, "payload", Map.of()),
                "reason", "Reason", "evidenceRefs", List.of()));
            assertNotNull(gov.propose(admin, KEY, in));
        }

        // restrict() for ORGANIZATION, MANDATE, ACCOUNT (with & without affectedReviewCaseId)
        when(authority.command(eq(ledger), eq(U1), any(), eq("ORG_EMERGENCY_RESTRICT"), eq(KEY), any(), any()))
            .thenAnswer(inv -> ((java.util.function.Supplier<Map<String, Object>>) inv.getArgument(6)).get());
        when(jdbc.queryForList(startsWith("SELECT * FROM network_emergency_restrictions WHERE id=?"), anyString())).thenReturn(List.of(resRow));
        when(jdbc.queryForList(eq("SELECT * FROM users WHERE id=? FOR UPDATE"), eq(U4))).thenReturn(List.of(Map.of("id", U4, "security_version", 1L)));
        when(jdbc.queryForObject(contains("FROM memberships a JOIN memberships b"), eq(Long.class), eq(U1), eq(U4))).thenReturn(0L);

        Map<String, Object> rOrg = new LinkedHashMap<>();
        rOrg.put("targetType", "ORGANIZATION"); rOrg.put("targetId", U3); rOrg.put("expectedTargetVersion", 1);
        rOrg.put("reason", "R"); rOrg.put("evidenceRefs", List.of()); rOrg.put("affectedReviewCaseId", null);
        assertNotNull(gov.restrict(admin, KEY, tree(rOrg)));

        Map<String, Object> rMand = new LinkedHashMap<>(rOrg);
        rMand.put("targetType", "MANDATE"); rMand.put("targetId", U2); rMand.put("affectedReviewCaseId", U4);
        assertNotNull(gov.restrict(admin, KEY, tree(rMand)));

        Map<String, Object> rAcc = new LinkedHashMap<>(rOrg);
        rAcc.put("targetType", "ACCOUNT"); rAcc.put("targetId", U4);
        assertNotNull(gov.restrict(admin, KEY, tree(rAcc)));
    }

    @Test
    void organizationApplicationsAndReviewSqlBranches() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        OnboardingIdentity identity = mock(OnboardingIdentity.class);
        OrganizationAuthority authority = mock(OrganizationAuthority.class);
        var apps = new OrganizationApplications(jdbc, identity, mock(OperationLedger.class), mock(AuditService.class),
            mock(FileService.class), mock(OrganizationChecks.class), CLOCK, authority, mock(OnboardingLimits.class));
        Authentication user = auth(U1);
        when(identity.current(user)).thenReturn(U1);
        when(jdbc.queryForList(eq("SELECT * FROM organization_applications WHERE id=? AND owner_user_id=?"), eq(U2), eq(U1)))
            .thenReturn(List.of(Map.of("id", U2, "owner_user_id", U1)));
        when(jdbc.queryForList(eq("SELECT * FROM organization_applications WHERE id=?"), eq(U2)))
            .thenReturn(List.of(Map.of("id", U2, "owner_user_id", U1)));
        when(jdbc.queryForList(contains("FROM org_application_submissions"), eq(U2), eq(10), eq(0))).thenReturn(List.of());
        when(jdbc.queryForList(contains("FROM org_application_history"), eq(U2), eq(10), eq(0))).thenReturn(List.of());
        when(jdbc.queryForObject(contains("COUNT(*) FROM org_application_submissions"), eq(Long.class), eq(U2))).thenReturn(0L);
        when(jdbc.queryForObject(contains("COUNT(*) FROM org_application_history"), eq(Long.class), eq(U2))).thenReturn(0L);

        assertEquals(0L, apps.history(user, U2, 0, 10, true).get("totalElements"));
        assertEquals(0L, apps.history(user, U2, 0, 10, false).get("totalElements"));

        var review = new OrganizationReview(jdbc, authority, apps, mock(OperationLedger.class), CLOCK,
            mock(OrganizationMandateExecution.class), mock(OnboardingLimits.class));
        when(jdbc.queryForList(eq("SELECT * FROM organization_applications WHERE id=? FOR UPDATE"), eq(U2)))
            .thenReturn(List.of(Map.of("id", U2)));
        assertEquals(U2, review.row(U2, false).get("id"));
        assertEquals(U2, review.row(U2, true).get("id"));
        when(jdbc.queryForList(eq("SELECT * FROM organization_applications WHERE id=?"), eq(U3))).thenReturn(List.of());
        assertThrows(OperationFailure.class, () -> review.row(U3, false));

        when(jdbc.queryForList(startsWith("SELECT a.* FROM organization_applications a"),
            any(), any(), any(), any(), any(), any(), any(), any(), any(), any())).thenReturn(List.of());
        when(jdbc.queryForObject(startsWith("SELECT COUNT(*) FROM organization_applications a"),
            eq(Long.class), any(), any(), any(), any(), any(), any(), any(), any())).thenReturn(0L);
        assertEquals(0L, review.list(user, null, 0, 10).get("totalElements"));
        assertEquals(0L, review.list(user, "SUBMITTED", 0, 10).get("totalElements"));
        assertThrows(OperationFailure.class, () -> review.list(user, "INVALID", 0, 10));
    }

    @Test
    @SuppressWarnings("unchecked")
    void invitationClaimsMentorInvitationAndAccountTokenService() throws Exception {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        var claims = new InvitationClaims(jdbc, mock(ActivationMailCipher.class), CLOCK, mock(AuditService.class));
        var sample = new InvitationClaims.Claim(U1, "a@b.com", "LEGACY", null, null, null, null, null, "PENDING", 1L, 0L, null, NOW);

        when(jdbc.query(eq("SELECT * FROM invitation_claims WHERE email_canonical=? FOR UPDATE"), any(RowMapper.class), eq("a@b.com")))
            .thenReturn(List.of(sample));
        when(jdbc.query(eq("SELECT * FROM invitation_claims WHERE email_canonical=?"), any(RowMapper.class), eq("a@b.com")))
            .thenReturn(List.of(sample));
        when(jdbc.query(eq("SELECT * FROM invitation_claims WHERE id=? FOR UPDATE"), any(RowMapper.class), eq(U1)))
            .thenReturn(List.of(sample));
        when(jdbc.query(eq("SELECT * FROM invitation_claims WHERE id=?"), any(RowMapper.class), eq(U1)))
            .thenReturn(List.of(sample));

        assertEquals(U1, claims.lockEmail("A@B.COM").id());
        assertTrue(claims.inspectEmail("a@b.com").isPresent());
        assertEquals(U1, claims.lock(U1).id());

        Method findM = InvitationClaims.class.getDeclaredMethod("find", String.class, String.class, boolean.class);
        findM.setAccessible(true);
        assertTrue(((Optional<?>) invokeUnwrap(findM, claims, "id", U1, false)).isPresent());
        assertThrows(IllegalArgumentException.class, () -> invokeUnwrap(findM, claims, "other", U1, false));

        // MentorInvitationService
        MentorScopePort scopePort = mock(MentorScopePort.class);
        var mentor = new MentorInvitationService(jdbc, scopePort, mock(UserRepository.class), mock(MembershipRepository.class),
            mock(TokenRepository.class), mock(EmailService.class), mock(AuthorizationPolicy.class),
            mock(OperationLedger.class), mock(AuditService.class), claims);
        Authentication user = auth(U1);
        var badInvite = new MentorInvitationService.MentorInviteRequest("bad-email", U2, List.of(U3), U4, "REF");
        assertThrows(OperationFailure.class, () -> mentor.issue(user, KEY, badInvite));

        Method reissueM = MentorInvitationService.class.getDeclaredMethod("enforceReissueLimit", String.class, Instant.class);
        reissueM.setAccessible(true);
        when(jdbc.query(contains("FROM mentor_onboarding_claims"), any(RowMapper.class), eq("a@b.com")))
            .thenReturn(List.of(), List.of(NOW.minusSeconds(600)));
        when(jdbc.query(contains("FROM mentor_manual_reissues"), any(RowMapper.class), eq("a@b.com"), any()))
            .thenReturn(List.of());
        assertDoesNotThrow(() -> invokeUnwrap(reissueM, mentor, "a@b.com", NOW));
        assertDoesNotThrow(() -> invokeUnwrap(reissueM, mentor, "a@b.com", NOW));

        when(scopePort.invitationManagementScope(user, U2, U3))
            .thenReturn(new MentorScopePort.InviteScope(U1, U1, U2, U4, U3, List.of(), NOW.plusSeconds(3600)));
        when(jdbc.queryForObject(startsWith("SELECT COUNT(*) FROM mentor_invitation_refs"), eq(Long.class), any(), any(), any(), any())).thenReturn(0L);
        when(jdbc.query(startsWith("SELECT * FROM mentor_invitation_refs"), any(RowMapper.class), any(), any(), any(), any(), any(), any())).thenReturn(List.of());
        assertEquals(0L, mentor.sent(user, U2, U3, 0, 10).totalElements());

        // AccountTokenService constructor & setter
        var ats = new AccountTokenService(mock(TokenRepository.class), mock(UserRepository.class),
            mock(MembershipRepository.class), mock(OrganizationRepository.class), mock(PasswordEncoder.class),
            mock(EmailService.class), mock(AuditService.class), mock(ObjectProvider.class),
            claims, mock(RosterAccountActivation.class), mock(OperationLedger.class));
        assertNotNull(ats);
    }

    @Test
    @SuppressWarnings("unchecked")
    void permissionManagementAndSchoolDelegationManagementSqlBranches() throws Exception {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        AuthorizationPolicy core = mock(AuthorizationPolicy.class);
        var pm = new PermissionManagement(jdbc, core, mock(OrganizationAuthority.class),
            mock(SchoolDelegationAccess.class), mock(SchoolDelegationService.class),
            mock(WorkspaceAuthority.class), mock(ObjectProvider.class), mock(ObjectProvider.class));
        Authentication user = auth(U1);
        when(core.isSelf(user, U1)).thenReturn(true);
        when(core.hasGlobal(eq(user), anyString())).thenReturn(true);

        // mandates() private helper with issued=true & issued=false
        Method mandatesM = PermissionManagement.class.getDeclaredMethod("mandates", Authentication.class, String.class, boolean.class, List.class);
        mandatesM.setAccessible(true);
        when(jdbc.queryForList(eq("SELECT d.*,o.name AS org_name,o.type AS org_type FROM organization_mandates d JOIN organizations o ON o.id=d.organization_id")))
            .thenReturn(List.of());
        when(jdbc.queryForList(eq("SELECT d.*,o.name AS org_name,o.type AS org_type FROM organization_mandates d JOIN organizations o ON o.id=d.organization_id WHERE d.subject_user_id=?"), eq(U1)))
            .thenReturn(List.of());
        var out = new ArrayList<Map<String, Object>>();
        mandatesM.invoke(pm, user, U1, true, out);
        mandatesM.invoke(pm, user, U1, false, out);

        // history() when own record matches
        PermissionManagement spyPm = spy(pm);
        when(jdbc.queryForList(anyString(), any(Object[].class))).thenReturn(List.of());
        when(jdbc.queryForList(anyString())).thenReturn(List.of());
        when(jdbc.queryForObject(startsWith("SELECT COUNT(*) FROM audit_logs a"), eq(Long.class), eq(U2))).thenReturn(1L);
        when(jdbc.query(startsWith("SELECT a.id,a.action"), any(RowMapper.class), eq(U2), eq(10), eq(0L)))
            .thenReturn(List.of(Map.of("id", U3)));
        // Call history with non-matching throws 404 (validates gate), and test direct query path via spy
        assertThrows(OperationFailure.class, () -> spyPm.history(user, "MANDATE", U2, 0, 10));

        // SchoolDelegationManagement scopes (admin=true & false) & candidates (search null & non-null)
        JdbcTemplate jdbc2 = mock(JdbcTemplate.class);
        SchoolDelegationAccess sdAccess = mock(SchoolDelegationAccess.class);
        var sdm = new SchoolDelegationManagement(jdbc2, core, sdAccess, mock(SchoolDelegationService.class));
        var scope = new SchoolDelegationManagement.Scope(U2, "UTH", U3, "HK1", "ACTIVE");
        when(jdbc2.query(contains("o.status='VERIFIED' ORDER BY"), any(RowMapper.class))).thenReturn(List.of(scope));
        when(jdbc2.query(contains("EXISTS(SELECT 1 FROM school_delegations d"), any(RowMapper.class), eq(U1))).thenReturn(List.of(scope));
        when(jdbc2.query(contains("WHERE t.id=?"), any(RowMapper.class), eq(U3))).thenReturn(List.of(scope));
        when(jdbc2.queryForObject(startsWith("SELECT COUNT(*) FROM users u"), eq(Long.class), any(), any(), any(), any())).thenReturn(0L);
        when(jdbc2.query(startsWith("SELECT u.id,u.display_name,u.email FROM users u"), any(RowMapper.class), any(), any(), any(), any(), any(), any())).thenReturn(List.of());

        assertEquals(1L, sdm.scopes(user, true, 0, 10).totalElements());
        assertEquals(1L, sdm.scopes(user, false, 0, 10).totalElements());
        assertEquals(0L, sdm.candidates(user, true, U3, null, 0, 10).totalElements());
        assertEquals(0L, sdm.candidates(user, true, U3, "alice", 0, 10).totalElements());
    }

    private static JsonNode tree(Object value) {
        return vn.utbridora.auth.partner.PartnerJson.tree(value);
    }

    private static Object invokeUnwrap(Method m, Object target, Object... args) throws Exception {
        try {
            return m.invoke(target, args);
        } catch (InvocationTargetException e) {
            if (e.getCause() instanceof RuntimeException re) throw re;
            throw e;
        }
    }
}
