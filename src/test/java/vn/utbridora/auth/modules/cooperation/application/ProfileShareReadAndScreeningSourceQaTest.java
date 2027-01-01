package vn.utbridora.auth.modules.cooperation.application;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import java.sql.Date;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.security.core.Authentication;
import vn.utbridora.auth.contracts.ActorContext;
import vn.utbridora.auth.modules.cooperation.integration.JdbcProfileShareRead;
import vn.utbridora.auth.modules.cooperation.port.SchoolSharingPolicyPort;
import vn.utbridora.auth.modules.cooperation.port.SchoolSharingPolicyPort.SchoolSharingPolicy;
import vn.utbridora.auth.modules.student.port.StudentConsentPort;
import vn.utbridora.auth.modules.student.port.StudentProfileProjectionPort;
import vn.utbridora.auth.operations.OperationFailure;

class ProfileShareReadAndScreeningSourceQaTest {

    private final JdbcTemplate jdbc = mock(JdbcTemplate.class);
    private final JdbcProfileShareRead shareRead = new JdbcProfileShareRead(jdbc);
    private final ProposalService proposals = mock(ProposalService.class);
    private final StudentConsentPort consents = mock(StudentConsentPort.class);
    private final SchoolSharingPolicyPort policies = mock(SchoolSharingPolicyPort.class);
    private final StudentProfileProjectionPort profiles = mock(StudentProfileProjectionPort.class);
    private final ScreeningSourceAdapter screening = new ScreeningSourceAdapter(proposals, jdbc, consents, policies, profiles);

    private static Authentication auth() {
        var principal = new vn.utbridora.auth.security.AppPrincipal(
                UUID.randomUUID().toString(), "qa@utbridora.test", "{bcrypt}x", 1L, List.of());
        return new org.springframework.security.authentication.UsernamePasswordAuthenticationToken(
                principal, null, List.of());
    }

    @Test
    void tc01_profileShareReadThrows404WhenShareMissing() {
        String id = UUID.randomUUID().toString();
        var ctx = mock(ActorContext.class);
        when(ctx.authentication()).thenReturn(auth());
        when(jdbc.query(contains("profile_shares"), any(RowMapper.class), eq(id))).thenReturn(List.of());

        var ex = assertThrows(OperationFailure.class, () -> shareRead.readCurrent(ctx, id));
        assertEquals(404, ex.status);
        assertEquals("RESOURCE_NOT_FOUND", ex.code);
    }

    @Test
    void tc02_profileShareReadRejectsInvalidUuidWith400() {
        var ctx = mock(ActorContext.class);
        when(ctx.authentication()).thenReturn(auth());
        assertThrows(OperationFailure.class, () -> shareRead.readCurrent(ctx, "not-a-uuid"));
        verifyNoInteractions(jdbc);
    }

    @Test
    void tc03_screeningSourceRejectsUnapprovedCooperationWith409() {
        String proposal = UUID.randomUUID().toString();
        when(proposals.cooperationForItem(proposal)).thenReturn(new CooperationService.CooperationDto(
                UUID.randomUUID().toString(), UUID.randomUUID().toString(), UUID.randomUUID().toString(),
                UUID.randomUUID().toString(), UUID.randomUUID().toString(), "SUBMITTED", 1, 1L, Instant.now(), null));
        when(proposals.item(proposal)).thenReturn(new ProposalService.Item(
                proposal, UUID.randomUUID().toString(), UUID.randomUUID().toString(), UUID.randomUUID().toString(),
                "SHARED", 1L, Instant.now().plusSeconds(3600), UUID.randomUUID().toString(), UUID.randomUUID().toString(), null));

        var ex = assertThrows(OperationFailure.class, () -> screening.require(auth(), proposal));
        assertEquals(409, ex.status);
        assertEquals("SCREENING_SOURCE_INVALID", ex.code);
    }

    @Test
    void tc04_screeningSourceRejectsExpiredReservationOrPlacedItem() {
        String proposal = UUID.randomUUID().toString();
        when(proposals.cooperationForItem(proposal)).thenReturn(new CooperationService.CooperationDto(
                UUID.randomUUID().toString(), UUID.randomUUID().toString(), UUID.randomUUID().toString(),
                UUID.randomUUID().toString(), UUID.randomUUID().toString(), "APPROVED", 1, 1L, Instant.now(), null));
        when(proposals.item(proposal)).thenReturn(new ProposalService.Item(
                proposal, UUID.randomUUID().toString(), UUID.randomUUID().toString(), UUID.randomUUID().toString(),
                "SHARED", 1L, Instant.now().minusSeconds(60), UUID.randomUUID().toString(), UUID.randomUUID().toString(), null));

        assertEquals(409, assertThrows(OperationFailure.class, () -> screening.require(auth(), proposal)).status);
    }

    @Test
    void tc05_screeningSourceRejectsWhenInvitationNotAccepted() {
        String proposal = UUID.randomUUID().toString(), student = UUID.randomUUID().toString(), invId = UUID.randomUUID().toString();
        when(proposals.cooperationForItem(proposal)).thenReturn(new CooperationService.CooperationDto(
                UUID.randomUUID().toString(), UUID.randomUUID().toString(), UUID.randomUUID().toString(),
                UUID.randomUUID().toString(), UUID.randomUUID().toString(), "APPROVED", 1, 1L, Instant.now(), null));
        when(proposals.item(proposal)).thenReturn(new ProposalService.Item(
                proposal, UUID.randomUUID().toString(), student, UUID.randomUUID().toString(),
                "SHARED", 1L, Instant.now().plusSeconds(3600), invId, UUID.randomUUID().toString(), null));
        when(jdbc.queryForObject(contains("internship_invitations"), eq(Integer.class), eq(invId), eq(student))).thenReturn(0);

        var ex = assertThrows(OperationFailure.class, () -> screening.require(auth(), proposal));
        assertEquals(409, ex.status);
        assertEquals("SCREENING_SOURCE_INVALID", ex.code);
    }

    @Test
    void tc06_screeningSourceRejectsInactiveTerm() {
        String proposal = UUID.randomUUID().toString(), student = UUID.randomUUID().toString(),
                invId = UUID.randomUUID().toString(), termId = UUID.randomUUID().toString();
        when(proposals.cooperationForItem(proposal)).thenReturn(new CooperationService.CooperationDto(
                UUID.randomUUID().toString(), UUID.randomUUID().toString(), UUID.randomUUID().toString(),
                UUID.randomUUID().toString(), termId, "APPROVED", 1, 1L, Instant.now(), null));
        when(proposals.item(proposal)).thenReturn(new ProposalService.Item(
                proposal, UUID.randomUUID().toString(), student, UUID.randomUUID().toString(),
                "SHARED", 1L, Instant.now().plusSeconds(3600), invId, UUID.randomUUID().toString(), null));
        when(jdbc.queryForObject(contains("internship_invitations"), eq(Integer.class), eq(invId), eq(student))).thenReturn(1);
        when(jdbc.queryForMap(contains("FROM terms"), eq(termId)))
                .thenReturn(Map.of("status", "CLOSED", "end_date", Date.valueOf(LocalDate.of(2027, 6, 1))));

        var ex = assertThrows(OperationFailure.class, () -> screening.require(auth(), proposal));
        assertEquals(409, ex.status);
        verifyNoInteractions(consents);
    }
}
