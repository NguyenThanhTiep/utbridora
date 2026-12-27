package vn.utbridora.auth.modules.cooperation.application;

import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.security.core.Authentication;
import vn.utbridora.auth.authorization.AuthorizationPolicy;
import vn.utbridora.auth.modules.cooperation.port.SchoolSharingPolicyPort;
import vn.utbridora.auth.modules.cooperation.port.SchoolSharingPolicyPort.SchoolSharingPolicy;
import vn.utbridora.auth.modules.student.port.StudentConsentPort;
import vn.utbridora.auth.user.Role;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class Qa05ProposalShareAccessTest {
    final JdbcTemplate jdbc = mock(JdbcTemplate.class);
    final AuthorizationPolicy core = mock(AuthorizationPolicy.class);
    @SuppressWarnings("unchecked")
    final ObjectProvider<StudentConsentPort> consents = mock(ObjectProvider.class);
    final SchoolSharingPolicyPort policies = mock(SchoolSharingPolicyPort.class);
    final Authentication auth = mock(Authentication.class);
    final ProposalShareAccess access = new ProposalShareAccess(jdbc, core, consents, policies);
    final Instant now = Instant.now();
    final CooperationService.CooperationDto cooperation = new CooperationService.CooperationDto(
        "cooperation", "demand", "school", "enterprise", "term", "APPROVED", 1, 1, now, null);

    ProposalService.Item item(String share) {
        return new ProposalService.Item("item", "batch", "student", "cooperation", "SHARED", 1, now.plusSeconds(600), "invite", share, null);
    }

    ProfileShareService.Share share(String student, String school, String term, String recipient, String proposal, Instant expiry, Instant revoked) {
        return new ProfileShareService.Share("share", 1, "consent", 1, student, school, term, recipient, proposal,
            "INTERNSHIP_SELECTION", List.of("name"), now.minusSeconds(600), expiry, revoked, "reviewer");
    }

    void authorize() {
        when(core.holdOrganization(auth, "enterprise", Role.ENTERPRISE, "student_profile:shared:read")).thenReturn(true);
    }

    @SuppressWarnings({"unchecked", "rawtypes"})
    void returned(ProfileShareService.Share share) {
        when(jdbc.query(anyString(), any(RowMapper.class), eq("share"), eq("item"))).thenReturn((List) List.of(share));
    }

    @Test void noShareOrPermissionNeverQueriesPrivateData() {
        assertFalse(access.visible(auth, item(null), cooperation));
        verifyNoInteractions(core, jdbc, consents, policies);
        assertFalse(access.visible(auth, item("share"), cooperation));
        verifyNoInteractions(jdbc, consents, policies);
    }

    @Test void mismatchedOrInactiveSharesNeverReachConsentOwner() {
        authorize();
        Instant future = now.plusSeconds(600);
        for (var share : List.of(
            share("other", "school", "term", "enterprise", "item", future, null),
            share("student", "other", "term", "enterprise", "item", future, null),
            share("student", "school", "other", "enterprise", "item", future, null),
            share("student", "school", "term", "other", "item", future, null),
            share("student", "school", "term", "enterprise", "other", future, null),
            share("student", "school", "term", "enterprise", "item", now.minusSeconds(1), null),
            share("student", "school", "term", "enterprise", "item", future, now)
        )) {
            returned(share);
            assertFalse(access.visible(auth, item("share"), cooperation));
        }
        verifyNoInteractions(consents, policies);
    }

    @Test void emptyPolicyIntersectionNeverReachesConsentOwner() {
        authorize();
        returned(share("student", "school", "term", "enterprise", "item", now.plusSeconds(600), null));
        when(policies.current("school", "term")).thenReturn(new SchoolSharingPolicy("school", "term", 1, List.of("skills"), now, "reviewer"));
        assertFalse(access.visible(auth, item("share"), cooperation));
        verifyNoInteractions(consents);
    }
}

