package vn.utbridora.auth.onboarding;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import tools.jackson.databind.json.JsonMapper;
import vn.utbridora.auth.authorization.AuthorizationPolicy;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.operations.OperationLedger;
import vn.utbridora.auth.security.AppPrincipal;
import vn.utbridora.auth.tokens.ActivationMailCipher;
import vn.utbridora.auth.tokens.InvitationClaims;

class OrganizationMembersMandateOrderRegressionTest {

    private static final JsonMapper JSON = JsonMapper.builder().build();

    private static Authentication authOf(String userId) {
        return new UsernamePasswordAuthenticationToken(
            new AppPrincipal(userId, "member@utbridora.vn", "Member Actor", 1L, List.of()),
            null,
            List.of()
        );
    }

    private static OrganizationMembers buildMembers(JdbcTemplate jdbc, OrganizationAuthority authority, InvitationClaims claims) {
        return new OrganizationMembers(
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
    }

    @Test
    void invitationActionRejectsUnauthorizedCallerBeforeLookupAndLockForBothRevokeAndResend() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        OrganizationAuthority authority = mock(OrganizationAuthority.class);
        InvitationClaims claims = mock(InvitationClaims.class);
        when(authority.mandate(any(), anyString(), eq("organization:members:manage"), isNull()))
            .thenThrow(new OperationFailure(403, "ACCESS_DENIED", "Không có quyền.", null));

        var members = buildMembers(jdbc, authority, claims);
        var body = JSON.readTree("{\"expectedVersion\":1}");

        for (boolean resend : new boolean[] { false, true }) {
            var ex = assertThrows(OperationFailure.class, () -> members.invitationAction(
                authOf(UUID.randomUUID().toString()),
                UUID.randomUUID().toString(),
                UUID.randomUUID().toString(),
                UUID.randomUUID().toString(),
                body,
                resend
            ));
            assertEquals(403, ex.status);
            assertEquals("ACCESS_DENIED", ex.code);
        }

        verifyNoInteractions(jdbc, claims);
    }

    @Test
    void invitationActionReturns404AfterMandatePassesWhenInvitationIsMissingAsControl() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        OrganizationAuthority authority = mock(OrganizationAuthority.class);
        InvitationClaims claims = mock(InvitationClaims.class);
        String orgId = UUID.randomUUID().toString();
        when(authority.mandate(any(), eq(orgId), eq("organization:members:manage"), isNull()))
            .thenReturn(Map.of("id", UUID.randomUUID().toString(), "version", 1L));
        when(jdbc.queryForList(startsWith("SELECT * FROM org_member_invitations"), anyString()))
            .thenReturn(List.of());

        var members = buildMembers(jdbc, authority, claims);
        var body = JSON.readTree("{\"expectedVersion\":1}");

        var ex = assertThrows(OperationFailure.class, () -> members.invitationAction(
            authOf(UUID.randomUUID().toString()),
            orgId,
            UUID.randomUUID().toString(),
            UUID.randomUUID().toString(),
            body,
            false
        ));
        assertEquals(404, ex.status);
        assertEquals("RESOURCE_NOT_FOUND", ex.code);
        verifyNoInteractions(claims);
    }
}
