package vn.utbridora.auth.onboarding;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.core.Authentication;
import vn.utbridora.auth.authorization.AuthorizationPolicy;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.operations.OperationLedger;
import vn.utbridora.auth.security.AppPrincipal;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class OrganizationGovernanceReadEmergencyAuthOrderRegressionTest {

    private static final String USER_1 = "11111111-1111-4111-8111-111111111111";
    private static final String RESTRICTION_1 = "77777777-7777-4777-8777-777777777777";

    @Test
    void readEmergencyAuthorizesCallerBeforeQueryingRestriction() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        OrganizationAuthority authority = mock(OrganizationAuthority.class);
        OrganizationGovernance governance = new OrganizationGovernance(
            jdbc, authority, mock(OrganizationReview.class), mock(AuthorizationPolicy.class),
            mock(OperationLedger.class), Clock.fixed(Instant.parse("2026-12-31T09:00:00Z"), ZoneOffset.UTC),
            null);

        TestingAuthenticationToken unauthorized = new TestingAuthenticationToken(
            new AppPrincipal(USER_1, USER_1 + "@ut.edu.vn", null, 1L, List.of()), null, "ROLE_USER");
        unauthorized.setAuthenticated(true);

        when(authority.admin(eq((Authentication) unauthorized), anyString()))
            .thenThrow(new OperationFailure(403, "ACCESS_DENIED", "denied", null));
        when(jdbc.queryForList(contains("FROM network_emergency_restrictions WHERE id=?"), eq(RESTRICTION_1)))
            .thenReturn(List.of());

        OperationFailure ex = assertThrows(OperationFailure.class,
            () -> governance.readEmergency(unauthorized, RESTRICTION_1));

        assertEquals(403, ex.status);
        assertEquals("ACCESS_DENIED", ex.code);
        verify(jdbc, never()).queryForList(contains("FROM network_emergency_restrictions WHERE id=?"), eq(RESTRICTION_1));
    }
}
