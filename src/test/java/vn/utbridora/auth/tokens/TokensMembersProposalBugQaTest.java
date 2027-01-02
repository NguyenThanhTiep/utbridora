package vn.utbridora.auth.tokens;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.dao.EmptyResultDataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.CredentialsExpiredException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import tools.jackson.databind.json.JsonMapper;
import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.authorization.AuthorizationPolicy;
import vn.utbridora.auth.authorization.SchoolDelegationAccess;
import vn.utbridora.auth.modules.cooperation.application.CooperationService;
import vn.utbridora.auth.modules.cooperation.application.ProposalConsentSummary;
import vn.utbridora.auth.modules.cooperation.application.ProposalService;
import vn.utbridora.auth.modules.cooperation.application.ProposalShareAccess;
import vn.utbridora.auth.modules.cooperation.integration.DemandReferencePort;
import vn.utbridora.auth.modules.cooperation.persistence.DemandRepository;
import vn.utbridora.auth.modules.matching.application.MatchingService;
import vn.utbridora.auth.modules.student.port.StudentEligibilityPort;
import vn.utbridora.auth.modules.student.port.StudentProfileSnapshotPort;
import vn.utbridora.auth.onboarding.OnboardingIdentity;
import vn.utbridora.auth.onboarding.OrganizationAuthority;
import vn.utbridora.auth.onboarding.OrganizationMembers;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.operations.OperationLedger;
import vn.utbridora.auth.organization.MembershipRepository;
import vn.utbridora.auth.organization.OrganizationRepository;
import vn.utbridora.auth.security.AppPrincipal;
import vn.utbridora.auth.user.AccountStatus;
import vn.utbridora.auth.user.UserAccount;
import vn.utbridora.auth.user.UserRepository;

class TokensMembersProposalBugQaTest {

    private static Authentication authOf(String userId) {
        return new UsernamePasswordAuthenticationToken(
            new AppPrincipal(userId, "qa@utbridora.vn", "QA Actor", 1L, List.of()),
            null,
            List.of()
        );
    }

    @Test
    void bug01_mentorInvitationRevokeShouldReturn404InsteadOfEmptyResultDataAccessException() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        when(jdbc.queryForObject(eq("SELECT email FROM mentor_invitation_refs WHERE id=?"), eq(String.class), anyString()))
            .thenThrow(new EmptyResultDataAccessException(1));

        var service = new MentorInvitationService(
            jdbc,
            mock(MentorScopePort.class),
            mock(UserRepository.class),
            mock(MembershipRepository.class),
            mock(TokenRepository.class),
            mock(EmailService.class),
            mock(AuthorizationPolicy.class),
            mock(OperationLedger.class),
            mock(AuditService.class)
        );

        String missingId = UUID.randomUUID().toString();
        var ex = assertThrows(OperationFailure.class, () -> service.revoke(
            authOf(UUID.randomUUID().toString()),
            missingId,
            UUID.randomUUID().toString(),
            new MentorInvitationService.Revoke(1L, "CANCELLED")
        ), "revoke() must map missing invitation ID to OperationFailure(404), not uncaught EmptyResultDataAccessException");
        assertEquals(404, ex.status);
        assertEquals("RESOURCE_NOT_FOUND", ex.code);
    }

    @Test
    void bug02_requestPasswordChangeShouldThrowCredentialsExpiredWhenUserMissingInsteadOfNoSuchElement() {
        UserRepository users = mock(UserRepository.class);
        when(users.findByIdForUpdate("missing-user")).thenReturn(Optional.empty());

        var service = new AccountTokenService(
            mock(TokenRepository.class),
            users,
            mock(MembershipRepository.class),
            mock(OrganizationRepository.class),
            mock(PasswordEncoder.class),
            mock(EmailService.class),
            mock(AuditService.class)
        );

        assertThrows(CredentialsExpiredException.class,
            () -> service.requestPasswordChange("missing-user", 1L, "StrongPass!1"),
            "requestPasswordChange() must throw CredentialsExpiredException when user is missing instead of uncaught NoSuchElementException");
    }

    @Test
    void bug03_requestPasswordChangeShouldRejectNullCurrentPasswordWithIllegalArgumentNotNpe() {
        UserRepository users = mock(UserRepository.class);
        UserAccount activeUser = new UserAccount();
        activeUser.id = "user-1";
        activeUser.email = "student@utbridora.vn";
        activeUser.status = AccountStatus.ACTIVE;
        activeUser.securityVersion = 2L;
        activeUser.passwordHash = "$2a$10$hash";
        when(users.findByIdForUpdate("user-1")).thenReturn(Optional.of(activeUser));

        var service = new AccountTokenService(
            mock(TokenRepository.class),
            users,
            mock(MembershipRepository.class),
            mock(OrganizationRepository.class),
            mock(PasswordEncoder.class),
            mock(EmailService.class),
            mock(AuditService.class)
        );

        assertThrows(IllegalArgumentException.class,
            () -> service.requestPasswordChange("user-1", 2L, null),
            "requireCurrentPassword() must reject null currentPassword with IllegalArgumentException instead of throwing NullPointerException");
    }

    @Test
    void bug04_organizationMembersInvitationActionMustCheckMandateBeforeLookupAndEmailLock() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        OrganizationAuthority authority = mock(OrganizationAuthority.class);
        InvitationClaims claims = mock(InvitationClaims.class);
        when(jdbc.queryForList(startsWith("SELECT * FROM org_member_invitations"), anyString()))
            .thenReturn(List.of());
        when(authority.mandate(any(), anyString(), eq("organization:members:manage"), isNull()))
            .thenThrow(new OperationFailure(403, "ACCESS_DENIED", "Không có quyền.", null));

        var members = new OrganizationMembers(
            jdbc,
            authority,
            mock(OnboardingIdentity.class),
            claims,
            mock(ActivationMailCipher.class),
            mock(PasswordEncoder.class),
            mock(AuthorizationPolicy.class),
            mock(OperationLedger.class),
            Clock.fixed(Instant.parse("2026-12-31T15:00:00Z"), ZoneOffset.UTC)
        );

        var body = JsonMapper.builder().build().readTree("{\"expectedVersion\":1}");
        var ex = assertThrows(OperationFailure.class, () -> members.invitationAction(
            authOf(UUID.randomUUID().toString()),
            UUID.randomUUID().toString(),
            UUID.randomUUID().toString(),
            UUID.randomUUID().toString(),
            body,
            false
        ), "invitationAction() must authorize caller mandate BEFORE looking up invitation row or locking email claim");
        assertEquals(403, ex.status);
        assertEquals("ACCESS_DENIED", ex.code);
        verify(claims, never()).lockEmail(anyString());
    }

    @Test
    void bug05_proposalNominationCandidatesShouldRejectNullStatusWith400SchemaValidationNotNpe() {
        var service = new ProposalService(
            mock(JdbcTemplate.class),
            mock(MatchingService.class),
            mock(DemandRepository.class),
            mock(CooperationService.class),
            mock(StudentProfileSnapshotPort.class),
            mock(StudentEligibilityPort.class),
            mock(SchoolDelegationAccess.class),
            mock(AuthorizationPolicy.class),
            mock(OperationLedger.class),
            mock(AuditService.class),
            mock(DemandReferencePort.class),
            mock(ProposalShareAccess.class),
            mock(ProposalConsentSummary.class)
        );

        var ex = assertThrows(OperationFailure.class, () -> service.nominationCandidates(
            authOf(UUID.randomUUID().toString()),
            UUID.randomUUID().toString(),
            UUID.randomUUID().toString(),
            null,
            0,
            20
        ), "nominationCandidates() must reject null status with OperationFailure(400, SCHEMA_VALIDATION) instead of Set.of().contains(null) NPE");
        assertEquals(400, ex.status);
        assertEquals("SCHEMA_VALIDATION", ex.code);

        var filtered = assertThrows(OperationFailure.class, () -> service.nominationCandidates(
            authOf(UUID.randomUUID().toString()), UUID.randomUUID().toString(),
            UUID.randomUUID().toString(), null, 0, 20, List.of(UUID.randomUUID().toString())
        ));
        assertEquals(400, filtered.status);
        assertEquals("SCHEMA_VALIDATION", filtered.code);
    }
}
