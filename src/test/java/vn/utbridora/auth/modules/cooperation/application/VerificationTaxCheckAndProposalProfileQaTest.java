package vn.utbridora.auth.modules.cooperation.application;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.Authentication;
import vn.utbridora.auth.contracts.ActorContext;
import vn.utbridora.auth.contracts.profile.ProfileAccessPort;
import vn.utbridora.auth.modules.cooperation.api.CooperationDtos.VerificationView;
import vn.utbridora.auth.modules.cooperation.api.VerificationTaxCheckView;
import vn.utbridora.auth.modules.cooperation.persistence.VerificationTaxCheckStore;
import vn.utbridora.auth.modules.cooperation.port.ProfileShareReadPort;
import vn.utbridora.auth.modules.student.port.StudentProfileProjectionPort;
import vn.utbridora.auth.operations.OperationFailure;

class VerificationTaxCheckAndProposalProfileQaTest {

    private final VerificationService verifications = mock(VerificationService.class);
    private final VerificationTaxCheckStore store = mock(VerificationTaxCheckStore.class);
    private final VerificationTaxCheckService taxCheckService = new VerificationTaxCheckService(verifications, store);

    private final ProposalService proposals = mock(ProposalService.class);
    private final ProfileShareReadPort shares = mock(ProfileShareReadPort.class);
    private final StudentProfileProjectionPort profiles = mock(StudentProfileProjectionPort.class);
    private final ProposalProfileService profileService = new ProposalProfileService(proposals, shares, profiles);

    private static VerificationView viewWithVersion(long v) {
        var view = mock(VerificationView.class);
        when(view.version()).thenReturn(v);
        return view;
    }

    @Test
    void tc01_taxCheckEnqueuesWhenRefreshIsFalseAndReturnsResult() {
        var auth = mock(Authentication.class);
        var v = viewWithVersion(2L);
        var expected = mock(VerificationTaxCheckView.class);
        when(verifications.detail(auth, "school-1", "ver-1", true)).thenReturn(v, v);
        when(store.read(v)).thenReturn(expected);

        var actual = taxCheckService.read(auth, "school-1", "ver-1", false);
        assertSame(expected, actual);
        verify(store).enqueue(v);
        verify(store, never()).refresh(any());
    }

    @Test
    void tc02_taxCheckRefreshesWhenRefreshIsTrue() {
        var auth = mock(Authentication.class);
        var v = viewWithVersion(3L);
        var expected = mock(VerificationTaxCheckView.class);
        when(verifications.detail(auth, "school-1", "ver-1", true)).thenReturn(v, v);
        when(store.read(v)).thenReturn(expected);

        assertSame(expected, taxCheckService.read(auth, "school-1", "ver-1", true));
        verify(store).refresh(v);
        verify(store, never()).enqueue(any());
    }

    @Test
    void tc03_taxCheckThrows409WhenVerificationVersionChangesMidRead() {
        var auth = mock(Authentication.class);
        var before = viewWithVersion(1L);
        var after = viewWithVersion(2L);
        when(verifications.detail(auth, "school-1", "ver-1", true)).thenReturn(before, after);
        when(store.read(before)).thenReturn(mock(VerificationTaxCheckView.class));

        var ex = assertThrows(OperationFailure.class, () -> taxCheckService.read(auth, "school-1", "ver-1", false));
        assertEquals(409, ex.status);
        assertEquals("VERSION_CONFLICT", ex.code);
    }

    @Test
    void tc04_proposalProfileReadsShareAndProjectsAllowedFields() {
        var auth = new org.springframework.security.authentication.UsernamePasswordAuthenticationToken(
                new vn.utbridora.auth.security.AppPrincipal(UUID.randomUUID().toString(), "ent@utbridora.test", "{bcrypt}x", 1L, List.of()),
                null, List.of());
        String org = UUID.randomUUID().toString(), id = UUID.randomUUID().toString();
        String shareId = UUID.randomUUID().toString(), studentId = UUID.randomUUID().toString(), termId = UUID.randomUUID().toString();
        var item = new ProposalService.Item(id, UUID.randomUUID().toString(), studentId, UUID.randomUUID().toString(),
                "SHARED", 2L, Instant.now().plusSeconds(3600), UUID.randomUUID().toString(), shareId, null);
        when(proposals.sharedProfileTarget(auth, org, id)).thenReturn(new ProposalService.ProfileTarget(item, termId));

        Instant until = Instant.now().plusSeconds(7200);
        var grant = new ProfileShareReadPort.CurrentShare(shareId, 1L, UUID.randomUUID().toString(), 1L,
                studentId, UUID.randomUUID().toString(), termId, org, "INTERNSHIP_SELECTION",
                List.of("displayName", "skills"), Instant.now().minusSeconds(60), until, null);
        when(shares.readCurrent(any(ActorContext.class), eq(shareId))).thenReturn(grant);

        var data = mock(StudentProfileProjectionPort.Data.class);
        var projection = new StudentProfileProjectionPort.Projection(studentId, 5L, List.of("displayName"), until, data);
        when(profiles.readAllowed(any(ActorContext.class), any(ProfileAccessPort.Query.class))).thenReturn(projection);

        var res = profileService.read(auth, org, id);
        assertEquals(5L, res.profileVersion());
        assertEquals(List.of("displayName"), res.allowedFields());
        assertEquals(until, res.validUntil());
        assertSame(data, res.data());
    }

    @Test
    void tc05_proposalProfilePropagatesDenialFromShareTargetWithoutReadingProjection() {
        var auth = mock(Authentication.class);
        when(proposals.sharedProfileTarget(auth, "ent-1", "p-1")).thenThrow(new OperationFailure(404, "RESOURCE_NOT_FOUND", "missing", null));
        var ex = assertThrows(OperationFailure.class, () -> profileService.read(auth, "ent-1", "p-1"));
        assertEquals(404, ex.status);
        verifyNoInteractions(shares, profiles);
    }

    @Test
    void tc06_proposalProfileUsesInternshipSelectionPurposeAndGrantWhitelist() {
        var auth = new org.springframework.security.authentication.UsernamePasswordAuthenticationToken(
                new vn.utbridora.auth.security.AppPrincipal(UUID.randomUUID().toString(), "ent2@utbridora.test", "{bcrypt}x", 1L, List.of()),
                null, List.of());
        String org = UUID.randomUUID().toString(), id = UUID.randomUUID().toString();
        String shareId = UUID.randomUUID().toString(), studentId = UUID.randomUUID().toString(), termId = UUID.randomUUID().toString();
        var item = new ProposalService.Item(id, UUID.randomUUID().toString(), studentId, UUID.randomUUID().toString(),
                "SHARED", 1L, Instant.now().plusSeconds(3600), null, shareId, null);
        when(proposals.sharedProfileTarget(auth, org, id)).thenReturn(new ProposalService.ProfileTarget(item, termId));
        when(shares.readCurrent(any(), eq(shareId))).thenReturn(new ProfileShareReadPort.CurrentShare(
                shareId, 1L, UUID.randomUUID().toString(), 1L, studentId, UUID.randomUUID().toString(), termId, org,
                "INTERNSHIP_SELECTION", List.of("cv"), Instant.now().minusSeconds(10), Instant.now().plusSeconds(100), null));
        when(profiles.readAllowed(any(), argThat(q -> "INTERNSHIP_SELECTION".equals(q.purpose())
                && q.requestedFields().equals(List.of("cv"))
                && q.shareId().equals(shareId))))
                .thenReturn(new StudentProfileProjectionPort.Projection(studentId, 2L, List.of("cv"), Instant.now(), mock(StudentProfileProjectionPort.Data.class)));

        assertEquals(List.of("cv"), profileService.read(auth, org, id).allowedFields());
    }
}
