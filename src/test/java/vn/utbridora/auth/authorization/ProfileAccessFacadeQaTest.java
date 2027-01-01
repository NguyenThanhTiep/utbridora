package vn.utbridora.auth.authorization;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.security.core.Authentication;
import vn.utbridora.auth.contracts.ActorContext;
import vn.utbridora.auth.contracts.profile.ProfileAccessPort.Query;
import vn.utbridora.auth.modules.cooperation.port.ProfileShareReadPort;
import vn.utbridora.auth.modules.cooperation.port.ProfileShareReadPort.CurrentShare;
import vn.utbridora.auth.modules.cooperation.port.SchoolSharingPolicyPort;
import vn.utbridora.auth.modules.cooperation.port.SchoolSharingPolicyPort.SchoolSharingPolicy;
import vn.utbridora.auth.modules.student.port.StudentConsentPort;
import vn.utbridora.auth.modules.student.port.StudentConsentPort.GrantValidation;
import vn.utbridora.auth.modules.student.port.StudentProfileProjectionPort;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.user.Role;

class ProfileAccessFacadeQaTest {

    private final AuthorizationPolicy core = mock(AuthorizationPolicy.class);
    private final SchoolDelegationAccess delegation = mock(SchoolDelegationAccess.class);
    private final ProfileShareReadPort shares = mock(ProfileShareReadPort.class);
    private final SchoolSharingPolicyPort policies = mock(SchoolSharingPolicyPort.class);
    private final StudentConsentPort consents = mock(StudentConsentPort.class);
    @SuppressWarnings("unchecked")
    private final ObjectProvider<StudentProfileProjectionPort> profileProvider = mock(ObjectProvider.class);
    private final StudentProfileProjectionPort profiles = mock(StudentProfileProjectionPort.class);
    private final ProfileAccessFacade facade = new ProfileAccessFacade(core, delegation, shares, policies, consents, profileProvider);

    private static ActorContext actor(String orgId) {
        var principal = new vn.utbridora.auth.security.AppPrincipal(
                UUID.randomUUID().toString(), "qa@utbridora.test", "{bcrypt}x", 1L, List.of());
        var auth = new org.springframework.security.authentication.UsernamePasswordAuthenticationToken(
                principal, null, List.of());
        var ctx = mock(ActorContext.class);
        when(ctx.authentication()).thenReturn(auth);
        when(ctx.organizationId()).thenReturn(orgId);
        return ctx;
    }

    @Test
    void tc01_schoolReviewRejectsNonNullShareIdWith400() {
        String s = UUID.randomUUID().toString(), t = UUID.randomUUID().toString(), sch = UUID.randomUUID().toString();
        var ctx = actor(sch);
        when(profileProvider.getObject()).thenReturn(profiles);
        when(profiles.schoolOf(ctx, s, t)).thenReturn(sch);

        var q = new Query(s, t, UUID.randomUUID().toString(), List.of("displayName"), "SCHOOL_REVIEW");
        var ex = assertThrows(OperationFailure.class, () -> facade.decide(ctx, q));
        assertEquals(400, ex.status);
    }

    @Test
    void tc02_schoolReviewReturnsIntersectionWithDelegatedMask() {
        String s = UUID.randomUUID().toString(), t = UUID.randomUUID().toString(), sch = UUID.randomUUID().toString();
        var ctx = actor(sch);
        when(profileProvider.getObject()).thenReturn(profiles);
        when(profiles.schoolOf(ctx, s, t)).thenReturn(sch);
        when(delegation.profileFields(ctx.authentication(), sch, t)).thenReturn(Set.of("displayName", "skills"));
        when(policies.current(sch, t)).thenReturn(new SchoolSharingPolicy(sch, t, 4L, List.of("displayName", "skills"), Instant.now(), "u1"));

        var decision = facade.decide(ctx, new Query(s, t, null, List.of("displayName", "phone"), "SCHOOL_REVIEW"));
        assertTrue(decision.allowed());
        assertEquals(List.of("displayName"), decision.allowedFields());
        assertEquals(4L, decision.schoolPolicyVersion());
    }

    @Test
    void tc03_schoolReviewDeniesWhenNoRequestedFieldAllowedByDelegation() {
        String s = UUID.randomUUID().toString(), t = UUID.randomUUID().toString(), sch = UUID.randomUUID().toString();
        var ctx = actor(sch);
        when(profileProvider.getObject()).thenReturn(profiles);
        when(profiles.schoolOf(ctx, s, t)).thenReturn(sch);
        when(delegation.profileFields(ctx.authentication(), sch, t)).thenReturn(Set.of("skills"));

        var ex = assertThrows(OperationFailure.class, () -> facade.decide(ctx, new Query(s, t, null, List.of("phone"), "SCHOOL_REVIEW")));
        assertEquals(403, ex.status);
    }

    @Test
    void tc04_unknownPurposeThrows400SchemaValidation() {
        String s = UUID.randomUUID().toString(), t = UUID.randomUUID().toString(), sch = UUID.randomUUID().toString();
        var ctx = actor(sch);
        when(profileProvider.getObject()).thenReturn(profiles);
        when(profiles.schoolOf(ctx, s, t)).thenReturn(sch);
        var ex = assertThrows(OperationFailure.class, () -> facade.decide(ctx, new Query(s, t, null, List.of("skills"), "MARKETING")));
        assertEquals(400, ex.status);
    }

    @Test
    void tc05_internshipSelectionRejectsRevokedOrExpiredShareWith403() {
        String s = UUID.randomUUID().toString(), t = UUID.randomUUID().toString(), sch = UUID.randomUUID().toString(),
                ent = UUID.randomUUID().toString(), shareId = UUID.randomUUID().toString(), consentId = UUID.randomUUID().toString();
        var ctx = actor(ent);
        when(profileProvider.getObject()).thenReturn(profiles);
        when(profiles.schoolOf(ctx, s, t)).thenReturn(sch);
        when(shares.readCurrent(ctx, shareId)).thenReturn(new CurrentShare(shareId, 2L, consentId, 1L, s, sch, t, ent,
                "INTERNSHIP_SELECTION", List.of("cv"), Instant.now().minusSeconds(600), Instant.now().plusSeconds(600), Instant.now().minusSeconds(10)));
        when(core.holdOrganization(ctx.authentication(), ent, Role.ENTERPRISE, "student_profile:shared:read")).thenReturn(true);

        var ex = assertThrows(OperationFailure.class, () -> facade.decide(ctx, new Query(s, t, shareId, List.of("cv"), "INTERNSHIP_SELECTION")));
        assertEquals(403, ex.status);
    }

    @Test
    void tc06_internshipSelectionUsesEarliestExpiryOfShareAndConsent() {
        String s = UUID.randomUUID().toString(), t = UUID.randomUUID().toString(), sch = UUID.randomUUID().toString(),
                ent = UUID.randomUUID().toString(), shareId = UUID.randomUUID().toString(), consentId = UUID.randomUUID().toString();
        var ctx = actor(ent);
        Instant shareUntil = Instant.now().plusSeconds(3600);
        Instant consentUntil = Instant.now().plusSeconds(900);
        when(profileProvider.getObject()).thenReturn(profiles);
        when(profiles.schoolOf(ctx, s, t)).thenReturn(sch);
        when(shares.readCurrent(ctx, shareId)).thenReturn(new CurrentShare(shareId, 3L, consentId, 2L, s, sch, t, ent,
                "INTERNSHIP_SELECTION", List.of("cv", "skills"), Instant.now().minusSeconds(60), shareUntil, null));
        when(core.holdOrganization(ctx.authentication(), ent, Role.ENTERPRISE, "student_profile:shared:read")).thenReturn(true);
        when(policies.current(sch, t)).thenReturn(new SchoolSharingPolicy(sch, t, 5L, List.of("cv", "skills"), Instant.now(), "admin"));
        when(consents.lockAndCheckForShare(eq(ctx), any())).thenReturn(new GrantValidation(true, List.of("cv"), consentUntil, 2L, "OK"));

        var decision = facade.decide(ctx, new Query(s, t, shareId, List.of("cv"), "INTERNSHIP_SELECTION"));
        assertTrue(decision.allowed());
        assertEquals(consentUntil, decision.validUntil());
        assertEquals(2L, decision.consentVersion());
        assertEquals(3L, decision.shareVersion());
        assertEquals(5L, decision.schoolPolicyVersion());
    }
}
