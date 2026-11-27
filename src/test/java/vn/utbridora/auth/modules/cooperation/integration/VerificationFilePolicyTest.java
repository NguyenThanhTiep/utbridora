package vn.utbridora.auth.modules.cooperation.integration;

import java.sql.ResultSet;
import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.ArgumentMatchers;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.security.core.Authentication;
import vn.utbridora.auth.authorization.AuthorizationPolicy;
import vn.utbridora.auth.contracts.ActorContext;
import vn.utbridora.auth.files.FileContracts.Action;
import vn.utbridora.auth.files.FileContracts.FilePurpose;
import vn.utbridora.auth.files.FileContracts.ResourceRef;
import vn.utbridora.auth.files.FileContracts.ResourceType;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.user.Role;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class VerificationFilePolicyTest {
    private static final String ENTERPRISE = "00000000-0000-4000-8000-000000000012";
    private static final String VERIFICATION = "00000000-0000-4000-8000-000000000031";
    private static final String MANAGE_PERMISSION = "enterprise_verification:enterprise:manage";
    private static final ResourceRef RESOURCE = new ResourceRef(ResourceType.ENTERPRISE_VERIFICATION, VERIFICATION);
    private static final Instant NOW = Instant.parse("2026-11-28T00:00:00Z");
    private final JdbcTemplate jdbc = mock(JdbcTemplate.class);
    private final AuthorizationPolicy authorization = mock(AuthorizationPolicy.class);
    private final Authentication authentication = mock(Authentication.class);
    private final ActorContext actor = mock(ActorContext.class);
    private final VerificationFilePolicy policy = new VerificationFilePolicy(jdbc, authorization);

    @Test
    void deniesWrongFilePurposeBeforeLookingUpVerification() {
        var grant = policy.check(actor, RESOURCE, FilePurpose.CV, Action.UPLOAD, NOW);

        assertFalse(grant.authorization().allowed());
        verifyNoInteractions(jdbc, authorization);
    }

    @Test
    void deniesMissingVerificationWithoutCheckingOrganizationAuthority() {
        when(jdbc.query(anyString(), ArgumentMatchers.<RowMapper<Object>>any(), eq(VERIFICATION)))
            .thenReturn(List.of());

        var grant = policy.check(actor, RESOURCE, FilePurpose.VERIFICATION, Action.READ_METADATA, NOW);

        assertFalse(grant.authorization().allowed());
        verifyNoInteractions(authorization);
    }

    @Test
    void deniesFileReadWhenEnterpriseAuthorityIsAbsent() throws Exception {
        verificationInState("DRAFT");
        when(actor.authentication()).thenReturn(authentication);

        var grant = policy.check(actor, RESOURCE, FilePurpose.VERIFICATION, Action.DOWNLOAD, NOW);

        assertFalse(grant.authorization().allowed());
        verify(authorization).holdOrganization(authentication, ENTERPRISE, Role.ENTERPRISE, MANAGE_PERMISSION);
    }

    @ParameterizedTest
    @ValueSource(strings = {"DRAFT", "NEEDS_CHANGES"})
    void allowsOwnerUploadWhileEvidenceIsEditable(String state) throws Exception {
        verificationInState(state);
        authorizeOwner();

        var grant = policy.check(actor, RESOURCE, FilePurpose.VERIFICATION, Action.UPLOAD, NOW);

        assertTrue(grant.authorization().allowed());
        assertEquals(7L, grant.authorization().resourceVersion());
        assertEquals(ENTERPRISE, grant.organizationId());
        assertTrue(grant.neutralName());
    }

    @ParameterizedTest
    @ValueSource(strings = {"SUBMITTED", "APPROVED", "REJECTED"})
    void refusesOwnerUploadAfterEvidenceIsLocked(String state) throws Exception {
        verificationInState(state);
        authorizeOwner();

        var error = assertThrows(OperationFailure.class,
            () -> policy.check(actor, RESOURCE, FilePurpose.VERIFICATION, Action.UPLOAD, NOW));

        assertEquals(409, error.status);
        assertEquals("STATE_CONFLICT", error.code);
    }

    @Test
    void ownerCanStillReadApprovedEvidence() throws Exception {
        verificationInState("APPROVED");
        authorizeOwner();

        var grant = policy.check(actor, RESOURCE, FilePurpose.VERIFICATION, Action.DOWNLOAD, NOW);

        assertTrue(grant.authorization().allowed());
        assertEquals(7L, grant.authorization().resourceVersion());
    }

    private void authorizeOwner() {
        when(actor.authentication()).thenReturn(authentication);
        when(authorization.holdOrganization(authentication, ENTERPRISE, Role.ENTERPRISE, MANAGE_PERMISSION))
            .thenReturn(true);
    }

    private void verificationInState(String state) throws Exception {
        var row = mock(ResultSet.class);
        when(row.getString(1)).thenReturn(ENTERPRISE);
        when(row.getString(2)).thenReturn(state);
        when(row.getLong(3)).thenReturn(7L);
        when(jdbc.query(anyString(), ArgumentMatchers.<RowMapper<Object>>any(), eq(VERIFICATION)))
            .thenAnswer(invocation -> {
                RowMapper<Object> mapper = invocation.getArgument(1);
                return List.of(mapper.mapRow(row, 0));
            });
    }
}
