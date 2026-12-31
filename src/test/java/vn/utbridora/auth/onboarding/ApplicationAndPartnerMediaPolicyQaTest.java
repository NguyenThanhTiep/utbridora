package vn.utbridora.auth.onboarding;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.test.util.ReflectionTestUtils;
import vn.utbridora.auth.authorization.AuthorizationPolicy;
import vn.utbridora.auth.contracts.ActorContext;
import vn.utbridora.auth.files.FileContracts.Action;
import vn.utbridora.auth.files.FileContracts.FilePurpose;
import vn.utbridora.auth.files.FileContracts.ResourceRef;
import vn.utbridora.auth.files.FileContracts.ResourceType;
import vn.utbridora.auth.files.FileResourcePolicy.Grant;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.partner.DirectoryReadBudget;
import vn.utbridora.auth.partner.PartnerMediaPolicy;
import vn.utbridora.auth.security.AppPrincipal;
import vn.utbridora.auth.security.OrganizationAccess;
import vn.utbridora.auth.user.Role;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class ApplicationAndPartnerMediaPolicyQaTest {

    private static final String USER_1 = "11111111-1111-4111-8111-111111111111";
    private static final String ADMIN_1 = "22222222-2222-4222-8222-222222222222";
    private static final String ORG_1 = "33333333-3333-4333-8333-333333333333";
    private static final String ORG_2 = "44444444-4444-4444-8444-444444444444";
    private static final String APP_1 = "55555555-5555-4555-8555-555555555555";
    private static final String PROFILE_1 = "66666666-6666-4666-8666-666666666666";
    private static final String FILE_1 = "77777777-7777-4777-8777-777777777777";

    private static ActorContext actor(String userId, String orgId) {
        TestingAuthenticationToken auth = new TestingAuthenticationToken(
            new AppPrincipal(userId, userId + "@ut.edu.vn", null, 1L, List.of()), null, "ROLE_USER");
        auth.setAuthenticated(true);
        return ActorContext.fromAuthenticatedWorkflow(auth, orgId);
    }

    @Test
    void applicationFilePolicyDeniesWrongPurposeNonEditableUploadAndUnverifiedEmail() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        ApplicationFilePolicy policy = new ApplicationFilePolicy(jdbc);
        ActorContext owner = actor(USER_1, null);
        ResourceRef ref = new ResourceRef(ResourceType.ORGANIZATION_APPLICATION, APP_1);

        assertEquals(ResourceType.ORGANIZATION_APPLICATION, policy.resourceType());
        assertFalse(policy.check(owner, ref, FilePurpose.CV, Action.UPLOAD, Instant.now()).authorization().allowed());
        verifyNoInteractions(jdbc);

        when(jdbc.queryForList(contains("organization_applications WHERE id=? AND owner_user_id=?"), eq(APP_1), eq(USER_1)))
            .thenReturn(List.of(Map.of("version", 3L, "state", "SUBMITTED")));
        assertFalse(policy.check(owner, ref, FilePurpose.VERIFICATION, Action.UPLOAD, Instant.now()).authorization().allowed());

        when(jdbc.queryForList(contains("organization_applications WHERE id=? AND owner_user_id=?"), eq(APP_1), eq(USER_1)))
            .thenReturn(List.of(Map.of("version", 4L, "state", "DRAFT")));
        when(jdbc.queryForObject(contains("org_email_proofs"), eq(Long.class), eq(USER_1))).thenReturn(0L);
        assertFalse(policy.check(owner, ref, FilePurpose.VERIFICATION, Action.UPLOAD, Instant.now()).authorization().allowed());
    }

    @Test
    void applicationFilePolicyGrantsOwnerUploadInEditableStatesAndReviewerDownloadOnly() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        AuthorizationPolicy perms = mock(AuthorizationPolicy.class);
        ApplicationFilePolicy policy = new ApplicationFilePolicy(jdbc);
        ReflectionTestUtils.setField(policy, "permissions", perms);
        ResourceRef ref = new ResourceRef(ResourceType.ORGANIZATION_APPLICATION, APP_1);

        ActorContext owner = actor(USER_1, null);
        when(jdbc.queryForList(contains("organization_applications WHERE id=? AND owner_user_id=?"), eq(APP_1), eq(USER_1)))
            .thenReturn(List.of(Map.of("version", 5L, "state", "NEEDS_CHANGES")));
        when(jdbc.queryForObject(contains("org_email_proofs"), eq(Long.class), eq(USER_1))).thenReturn(1L);

        Grant ownerGrant = policy.check(owner, ref, FilePurpose.VERIFICATION, Action.UPLOAD, Instant.now());
        assertTrue(ownerGrant.authorization().allowed());
        assertEquals(5L, ownerGrant.authorization().resourceVersion());
        assertNull(ownerGrant.organizationId());

        ActorContext reviewer = actor(ADMIN_1, null);
        when(jdbc.queryForList(contains("organization_applications WHERE id=? AND owner_user_id=?"), eq(APP_1), eq(ADMIN_1)))
            .thenReturn(List.of());
        when(perms.hasGlobal(reviewer.authentication(), "organization:admin:review")).thenReturn(true);
        when(jdbc.queryForObject(contains("a.submission_no>0"), eq(Long.class), eq(APP_1), eq(ADMIN_1), eq(ADMIN_1), eq(ADMIN_1)))
            .thenReturn(1L);
        when(jdbc.queryForObject(contains("SELECT version FROM organization_applications WHERE id=?"), eq(Long.class), eq(APP_1)))
            .thenReturn(9L);

        assertFalse(policy.check(reviewer, ref, FilePurpose.VERIFICATION, Action.UPLOAD, Instant.now()).authorization().allowed());
        Grant reviewerGrant = policy.check(reviewer, ref, FilePurpose.VERIFICATION, Action.DOWNLOAD, Instant.now());
        assertTrue(reviewerGrant.authorization().allowed());
        assertEquals(9L, reviewerGrant.authorization().resourceVersion());
    }

    @Test
    void applicationFilePolicyMayReadFileAllowsOwnerOrCleanSubmittedEvidenceForReviewer() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        AuthorizationPolicy perms = mock(AuthorizationPolicy.class);
        ApplicationFilePolicy policy = new ApplicationFilePolicy(jdbc);
        ReflectionTestUtils.setField(policy, "permissions", perms);
        ResourceRef ref = new ResourceRef(ResourceType.ORGANIZATION_APPLICATION, APP_1);

        ActorContext owner = actor(USER_1, null);
        assertTrue(policy.mayReadFile(owner, FILE_1, USER_1, ref, FilePurpose.VERIFICATION));
        verifyNoInteractions(jdbc);

        ActorContext reviewer = actor(ADMIN_1, null);
        when(perms.hasGlobal(reviewer.authentication(), "organization:admin:review")).thenReturn(true);
        when(jdbc.queryForObject(contains("a.submission_no>0"), eq(Long.class), eq(APP_1), eq(ADMIN_1), eq(ADMIN_1), eq(ADMIN_1)))
            .thenReturn(1L);
        when(jdbc.queryForObject(contains("org_submission_evidence"), eq(Long.class), eq(APP_1), eq(FILE_1)))
            .thenReturn(1L, 0L);

        assertTrue(policy.mayReadFile(reviewer, FILE_1, USER_1, ref, FilePurpose.VERIFICATION));
        assertFalse(policy.mayReadFile(reviewer, FILE_1, USER_1, ref, FilePurpose.VERIFICATION));
    }

    @Test
    void partnerMediaPolicyThrows503WhenDisabledDeniesWrongPurposeAndGrantsProfileManager() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        PartnerAuthority authority = mock(PartnerAuthority.class);
        DirectoryReadBudget budget = mock(DirectoryReadBudget.class);
        PartnerMediaPolicy policy = new PartnerMediaPolicy(jdbc, authority, budget);
        ResourceRef ref = new ResourceRef(ResourceType.PARTNER_PROFILE, PROFILE_1);
        ActorContext manager = actor(USER_1, ORG_1);

        assertEquals(ResourceType.PARTNER_PROFILE, policy.resourceType());
        OperationFailure disabled = assertThrows(OperationFailure.class,
            () -> policy.check(manager, ref, FilePurpose.PARTNER_MEDIA, Action.UPLOAD, Instant.now()));
        assertEquals(503, disabled.status);
        assertEquals("DEPENDENCY_UNAVAILABLE", disabled.code);

        ReflectionTestUtils.setField(policy, "enabled", true);
        assertFalse(policy.check(manager, ref, FilePurpose.CV, Action.UPLOAD, Instant.now()).authorization().allowed());

        when(jdbc.queryForList(contains("FROM partner_profiles WHERE id=?"), eq(PROFILE_1)))
            .thenReturn(List.of(Map.of("id", PROFILE_1, "organization_id", ORG_1, "draft_version", 7L)));

        Grant grant = policy.check(manager, ref, FilePurpose.PARTNER_MEDIA, Action.UPLOAD, Instant.now());
        assertTrue(grant.authorization().allowed());
        assertEquals(7L, grant.authorization().resourceVersion());
        assertEquals(ORG_1, grant.organizationId());
        verify(authority).legal(ORG_1);
        verify(authority).require(manager.authentication(), ORG_1, "partner:profile:manage");
    }

    @Test
    void partnerMediaPolicyWorkspaceLogoRequiresEnabledOrgMatchReleasedFullAndLogoSlot() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        PartnerAuthority authority = mock(PartnerAuthority.class);
        DirectoryReadBudget budget = mock(DirectoryReadBudget.class);
        PartnerMediaPolicy policy = new PartnerMediaPolicy(jdbc, authority, budget);
        ResourceRef ref = new ResourceRef(ResourceType.PARTNER_PROFILE, PROFILE_1);
        ActorContext member = actor(USER_1, ORG_1);

        assertFalse(policy.checkWorkspaceLogo(member, ref, FilePurpose.PARTNER_MEDIA, FILE_1).authorization().allowed());

        ReflectionTestUtils.setField(policy, "enabled", true);
        assertFalse(policy.checkWorkspaceLogo(actor(USER_1, null), ref, FilePurpose.PARTNER_MEDIA, FILE_1).authorization().allowed());

        when(jdbc.queryForList(contains("FROM partner_profiles WHERE id=?"), eq(PROFILE_1)))
            .thenReturn(List.of(Map.of(
                "id", PROFILE_1, "organization_id", ORG_1,
                "published_version", 3L, "current_release_version", 5L)));
        when(jdbc.queryForList(contains("partner_audience_release_entries"), eq(PROFILE_1), eq(5L), eq("VERIFIED_PARTNER"), eq(3L)))
            .thenReturn(List.of(Map.of("groups_json", "[\"CORE\",\"WEBSITE\"]")));
        when(jdbc.queryForList(contains("slot='LOGO'"), eq(String.class), eq(PROFILE_1), eq(3L), eq(FILE_1)))
            .thenReturn(List.of(), List.of(FILE_1));

        assertFalse(policy.checkWorkspaceLogo(member, ref, FilePurpose.PARTNER_MEDIA, FILE_1).authorization().allowed());
        Grant logoGrant = policy.checkWorkspaceLogo(member, ref, FilePurpose.PARTNER_MEDIA, FILE_1);
        assertTrue(logoGrant.authorization().allowed());
        assertEquals(3L, logoGrant.authorization().resourceVersion());
        assertEquals(ORG_1, logoGrant.organizationId());
        verify(authority, times(2)).requireWorkspaceMember(member.authentication(), ORG_1);
    }

    @Test
    void partnerMediaPolicyDirectoryReaderConsumesBudgetOnMetadataAndOrganizationAccessDelegates() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        PartnerAuthority authority = mock(PartnerAuthority.class);
        DirectoryReadBudget budget = mock(DirectoryReadBudget.class);
        PartnerMediaPolicy policy = new PartnerMediaPolicy(jdbc, authority, budget);
        ReflectionTestUtils.setField(policy, "enabled", true);

        ResourceRef ref = new ResourceRef(ResourceType.PARTNER_PROFILE, PROFILE_1);
        ActorContext partnerReader = actor(USER_1, ORG_2);
        when(jdbc.queryForList(contains("FROM partner_profiles WHERE id=?"), eq(PROFILE_1)))
            .thenReturn(List.of(Map.of(
                "id", PROFILE_1, "organization_id", ORG_1, "draft_version", 2L,
                "published_version", 1L, "current_release_version", 1L)));
        when(jdbc.queryForList(contains("partner_audience_release_entries"), eq(PROFILE_1), eq(1L), eq("VERIFIED_PARTNER"), eq(1L)))
            .thenReturn(List.of(Map.of("groups_json", "[\"CORE\"]")));

        assertFalse(policy.check(partnerReader, ref, FilePurpose.PARTNER_MEDIA, Action.UPLOAD, Instant.now()).authorization().allowed());
        Grant metaGrant = policy.check(partnerReader, ref, FilePurpose.PARTNER_MEDIA, Action.READ_METADATA, Instant.now());
        assertTrue(metaGrant.authorization().allowed());
        verify(authority).require(partnerReader.authentication(), ORG_2, "partner:directory:read");
        verify(budget).consume(USER_1);

        AuthorizationPolicy core = mock(AuthorizationPolicy.class);
        OrganizationAccess access = new OrganizationAccess(core);
        when(core.hasOrganization(partnerReader.authentication(), ORG_2, Role.ENTERPRISE, "cooperation:enterprise:create"))
            .thenReturn(true, false);
        assertTrue(access.enterpriseCanAccess(partnerReader.authentication(), ORG_2));
        assertFalse(access.enterpriseCanAccess(partnerReader.authentication(), ORG_2));
    }
}
