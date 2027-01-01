package vn.utbridora.auth.modules.student.application;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.security.core.Authentication;
import vn.utbridora.auth.authorization.AuthorizationPolicy;
import vn.utbridora.auth.contracts.ActorContext;
import vn.utbridora.auth.contracts.profile.ProfileAccessPort;
import vn.utbridora.auth.files.FileContracts.*;
import vn.utbridora.auth.user.Role;

class StudentProfileFilePolicyQaTest {

    private final JdbcTemplate jdbc = mock(JdbcTemplate.class);
    private final AuthorizationPolicy core = mock(AuthorizationPolicy.class);
    @SuppressWarnings("unchecked")
    private final ObjectProvider<ProfileAccessPort> accessProvider = mock(ObjectProvider.class);
    private final StudentProfileFilePolicy policy = new StudentProfileFilePolicy(jdbc, core, accessProvider);

    private static ActorContext actor(UUID id) {
        var ctx = mock(ActorContext.class);
        when(ctx.actorId()).thenReturn(id.toString());
        when(ctx.authentication()).thenReturn(mock(Authentication.class));
        return ctx;
    }

    @Test
    void tc01_resourceTypeIsStudentProfile() {
        assertEquals(ResourceType.STUDENT_PROFILE, policy.resourceType());
    }

    @Test
    void tc02_unsupportedPurposeIsDeniedWithoutDatabaseAccess() {
        UUID id = UUID.randomUUID();
        var grant = policy.check(actor(id), new ResourceRef(ResourceType.STUDENT_PROFILE, id.toString()),
                FilePurpose.SUBMISSION, Action.READ_METADATA, Instant.now());
        assertFalse(grant.authorization().allowed());
        verifyNoInteractions(jdbc);
    }

    @Test
    void tc03_otherActorCannotUploadToStudentProfile() {
        UUID owner = UUID.randomUUID(), other = UUID.randomUUID();
        var grant = policy.check(actor(other), new ResourceRef(ResourceType.STUDENT_PROFILE, owner.toString()),
                FilePurpose.CV, Action.UPLOAD, Instant.now());
        assertFalse(grant.authorization().allowed());
        verifyNoInteractions(jdbc);
    }

    @Test
    void tc04_ownerWithMissingProfileRowIsDenied() {
        UUID owner = UUID.randomUUID();
        when(jdbc.queryForList(contains("profile_version"), eq(Long.class), eq(owner.toString()))).thenReturn(List.of());
        var grant = policy.check(actor(owner), new ResourceRef(ResourceType.STUDENT_PROFILE, owner.toString()),
                FilePurpose.CV, Action.READ_METADATA, Instant.now());
        assertFalse(grant.authorization().allowed());
    }

    @Test
    void tc05_ownerWithActiveLinkedSchoolGetsCrossTermGrantWithNullScope() {
        UUID owner = UUID.randomUUID(), school = UUID.randomUUID();
        var a = actor(owner);
        when(jdbc.queryForList(contains("profile_version"), eq(Long.class), eq(owner.toString()))).thenReturn(List.of(7L));
        when(jdbc.queryForList(contains("student_term_eligibilities"), eq(String.class), eq(owner.toString()))).thenReturn(List.of(school.toString()));
        when(core.holdOrganization(a.authentication(), school.toString(), Role.STUDENT, "student_profile:self:write")).thenReturn(true);

        var grant = policy.check(a, new ResourceRef(ResourceType.STUDENT_PROFILE, owner.toString()),
                FilePurpose.EVIDENCE, Action.UPLOAD, Instant.now());
        assertTrue(grant.authorization().allowed());
        assertEquals(7L, grant.authorization().resourceVersion());
        assertNull(grant.organizationId());
    }

    @Test
    void tc06_ownerMayReadOnlyOwnUploadedFileAndOtherRequiresMatchingCvFile() {
        UUID owner = UUID.randomUUID(), other = UUID.randomUUID();
        var ref = new ResourceRef(ResourceType.STUDENT_PROFILE, owner.toString());
        assertTrue(policy.mayReadFile(actor(owner), "f-1", owner.toString(), ref, FilePurpose.CV));
        assertFalse(policy.mayReadFile(actor(owner), "f-1", other.toString(), ref, FilePurpose.CV));

        when(jdbc.query(contains("cv_file_id"), any(RowMapper.class), eq(owner.toString())))
                .thenReturn(List.<Object[]>of(new Object[]{"prof-1", 3L, "cv-current"}));
        assertFalse(policy.mayReadFile(actor(other), "cv-old", owner.toString(), ref, FilePurpose.CV));
    }
}
