package vn.utbridora.auth.partner;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.function.Supplier;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.core.Authentication;
import tools.jackson.databind.JsonNode;
import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.onboarding.PartnerAuthority;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.operations.OperationLedger;
import vn.utbridora.auth.security.AppPrincipal;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class PublicationCampaignCommandActionRegressionTest {

    private static final Instant NOW = Instant.parse("2026-12-31T09:00:00Z");
    private static final Clock FIXED_CLOCK = Clock.fixed(NOW, ZoneOffset.UTC);
    private static final String USER_1 = "11111111-1111-4111-8111-111111111111";
    private static final String CAMPAIGN_1 = "44444444-4444-4444-8444-444444444444";
    private static final String KEY_1 = "88888888-8888-4888-8888-888888888888";

    private static Authentication auth(String userId) {
        TestingAuthenticationToken token = new TestingAuthenticationToken(
            new AppPrincipal(userId, userId + "@ut.edu.vn", null, 1L, List.of()), null, "ROLE_USER");
        token.setAuthenticated(true);
        return token;
    }

    @SuppressWarnings("unchecked")
    private static OperationLedger passthroughLedger() {
        OperationLedger ledger = mock(OperationLedger.class);
        when(ledger.execute(any(), eq(Map.class), any(Supplier.class), any(Function.class)))
            .thenAnswer(inv -> ((Supplier<?>) inv.getArgument(2)).get());
        return ledger;
    }

    @Test
    void commandRejectsUnknownAndMissingActionsWithoutMutatingDatabase() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        PartnerAuthority authority = mock(PartnerAuthority.class);
        PartnerProfiles profiles = mock(PartnerProfiles.class);
        AuditService audit = mock(AuditService.class);
        PublicationCampaigns campaigns = new PublicationCampaigns(jdbc, authority, profiles, passthroughLedger(), audit, FIXED_CLOCK);

        Authentication admin = auth(USER_1);
        when(authority.operator(admin)).thenReturn(USER_1);
        Map<String, Object> activeCampaign = Map.of(
            "id", CAMPAIGN_1, "version", 1L, "state", "ACTIVE", "label", "Spring Campaign",
            "created_at", LocalDateTime.ofInstant(NOW.minusSeconds(3600), ZoneOffset.UTC),
            "expires_at", LocalDateTime.ofInstant(NOW.plusSeconds(86400), ZoneOffset.UTC));
        when(jdbc.queryForList(contains("FROM partner_publication_campaigns WHERE id=?"), eq(CAMPAIGN_1)))
            .thenReturn(List.of(activeCampaign));

        OperationFailure unknownEx = assertThrows(OperationFailure.class,
            () -> campaigns.command(admin, CAMPAIGN_1, KEY_1, PartnerJson.tree(Map.of("action", "PAUSE", "expectedVersion", 1))));
        assertEquals(400, unknownEx.status);
        assertEquals("SCHEMA_VALIDATION", unknownEx.code);

        OperationFailure missingEx = assertThrows(OperationFailure.class,
            () -> campaigns.command(admin, CAMPAIGN_1, KEY_1, PartnerJson.tree(Map.of("expectedVersion", 1))));
        assertEquals(400, missingEx.status);
        assertEquals("SCHEMA_VALIDATION", missingEx.code);

        verify(jdbc, never()).update(contains("UPDATE partner_publication_campaigns"), any(), any());
    }

    @Test
    void commandAllowsValidCloseTransitionAsControl() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        PartnerAuthority authority = mock(PartnerAuthority.class);
        PartnerProfiles profiles = mock(PartnerProfiles.class);
        AuditService audit = mock(AuditService.class);
        PublicationCampaigns campaigns = new PublicationCampaigns(jdbc, authority, profiles, passthroughLedger(), audit, FIXED_CLOCK);

        Authentication admin = auth(USER_1);
        when(authority.operator(admin)).thenReturn(USER_1);
        Map<String, Object> activeCampaign = Map.of(
            "id", CAMPAIGN_1, "version", 1L, "state", "ACTIVE", "label", "Spring Campaign",
            "created_at", LocalDateTime.ofInstant(NOW.minusSeconds(3600), ZoneOffset.UTC),
            "expires_at", LocalDateTime.ofInstant(NOW.plusSeconds(86400), ZoneOffset.UTC));
        Map<String, Object> closedCampaign = Map.of(
            "id", CAMPAIGN_1, "version", 2L, "state", "CLOSED", "label", "Spring Campaign",
            "created_at", LocalDateTime.ofInstant(NOW.minusSeconds(3600), ZoneOffset.UTC),
            "expires_at", LocalDateTime.ofInstant(NOW.plusSeconds(86400), ZoneOffset.UTC));
        when(jdbc.queryForList(contains("FROM partner_publication_campaigns WHERE id=?"), eq(CAMPAIGN_1)))
            .thenReturn(List.of(activeCampaign), List.of(closedCampaign));

        JsonNode closeInput = PartnerJson.tree(Map.of("action", "CLOSE", "expectedVersion", 1));
        Map<String, Object> result = campaigns.command(admin, CAMPAIGN_1, KEY_1, closeInput);

        assertEquals("CLOSED", result.get("state"));
        verify(jdbc).update(contains("UPDATE partner_publication_campaigns"), eq("CLOSED"), eq(CAMPAIGN_1));
    }
}
