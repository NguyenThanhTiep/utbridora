package vn.utbridora.auth.modules.cooperation.integration;

import java.sql.ResultSet;
import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.security.core.Authentication;
import vn.utbridora.auth.authorization.AuthorizationPolicy;
import vn.utbridora.auth.contracts.ActorContext;
import vn.utbridora.auth.files.FileContracts.*;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.user.Role;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class Qa05VerificationFilePolicyTest {
    final JdbcTemplate jdbc = mock(JdbcTemplate.class);
    final AuthorizationPolicy core = mock(AuthorizationPolicy.class);
    final ActorContext actor = mock(ActorContext.class);
    final Authentication auth = mock(Authentication.class);
    final VerificationFilePolicy policy = new VerificationFilePolicy(jdbc, core);
    final ResourceRef dossier = new ResourceRef(ResourceType.ENTERPRISE_VERIFICATION, "dossier");

    @SuppressWarnings({"rawtypes", "unchecked"})
    void row(String state) throws Exception {
        ResultSet rs = mock(ResultSet.class);
        when(rs.getString(1)).thenReturn("enterprise");
        when(rs.getString(2)).thenReturn(state);
        when(rs.getLong(3)).thenReturn(7L);
        when(jdbc.query(anyString(), any(RowMapper.class), eq("dossier")))
            .thenAnswer(call -> List.of(((RowMapper) call.getArgument(1)).mapRow(rs, 0)));
    }

    void authorize() {
        when(actor.organizationId()).thenReturn("enterprise");
        when(actor.authentication()).thenReturn(auth);
        when(core.holdOrganization(auth, "enterprise", Role.ENTERPRISE, "enterprise_verification:enterprise:manage")).thenReturn(true);
    }

    @Test void wrongPurposeAndMissingDossierAreDenied() {
        assertFalse(policy.check(actor, dossier, FilePurpose.CV, Action.UPLOAD, Instant.EPOCH).authorization().allowed());
        verifyNoInteractions(jdbc, core);
        assertFalse(policy.check(actor, dossier, FilePurpose.VERIFICATION, Action.UPLOAD, Instant.EPOCH).authorization().allowed());
        verifyNoInteractions(core);
    }

    @Test void foreignOrganizationCannotUploadEvenWithExistingDossier() throws Exception {
        row("DRAFT");
        when(actor.organizationId()).thenReturn("other");
        assertFalse(policy.check(actor, dossier, FilePurpose.VERIFICATION, Action.UPLOAD, Instant.EPOCH).authorization().allowed());
        verifyNoInteractions(core);
    }

    @Test void onlyAuthorizedEnterpriseCanUploadIntoEditableStates() throws Exception {
        row("DRAFT");
        when(actor.organizationId()).thenReturn("enterprise");
        assertFalse(policy.check(actor, dossier, FilePurpose.VERIFICATION, Action.UPLOAD, Instant.EPOCH).authorization().allowed());
        authorize();
        for (String state : List.of("DRAFT", "NEEDS_CHANGES")) {
            row(state);
            var grant = policy.check(actor, dossier, FilePurpose.VERIFICATION, Action.UPLOAD, Instant.EPOCH);
            assertTrue(grant.authorization().allowed());
            assertEquals(7L, grant.authorization().resourceVersion());
            assertEquals("enterprise", grant.organizationId());
        }
        row("SUBMITTED");
        assertThrows(OperationFailure.class, () -> policy.check(actor, dossier, FilePurpose.VERIFICATION, Action.UPLOAD, Instant.EPOCH));
        assertTrue(policy.check(actor, dossier, FilePurpose.VERIFICATION, Action.DOWNLOAD, Instant.EPOCH).authorization().allowed());
    }
}

