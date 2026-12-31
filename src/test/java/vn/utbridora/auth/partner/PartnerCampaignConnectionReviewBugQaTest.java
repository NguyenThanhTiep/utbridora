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
import org.springframework.test.util.ReflectionTestUtils;
import tools.jackson.databind.JsonNode;
import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.files.FileReadPort;
import vn.utbridora.auth.onboarding.OrganizationAuthority;
import vn.utbridora.auth.onboarding.PartnerAuthority;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.operations.OperationLedger;
import vn.utbridora.auth.security.AppPrincipal;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class PartnerCampaignConnectionReviewBugQaTest {

    private static final Instant NOW = Instant.parse("2026-12-31T09:00:00Z");
    private static final Clock FIXED_CLOCK = Clock.fixed(NOW, ZoneOffset.UTC);
    private static final String USER_1 = "11111111-1111-4111-8111-111111111111";
    private static final String ORG_1 = "22222222-2222-4222-8222-222222222222";
    private static final String ORG_2 = "33333333-3333-4333-8333-333333333333";
    private static final String CAMPAIGN_1 = "44444444-4444-4444-8444-444444444444";
    private static final String INVITE_1 = "55555555-5555-4555-8555-555555555555";
    private static final String CONN_1 = "66666666-6666-4666-8666-666666666666";
    private static final String CASE_1 = "77777777-7777-4777-8777-777777777777";
    private static final String KEY_1 = "88888888-8888-4888-8888-888888888888";
    private static final String PROFILE_1 = "99999999-9999-4999-8999-999999999999";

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
    void publicationCampaignsCommandShouldRejectUnknownActionInsteadOfSilentlyClosingCampaign() {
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

        JsonNode unknownAction = PartnerJson.tree(Map.of("action", "PAUSE", "expectedVersion", 1));

        OperationFailure ex = assertThrows(OperationFailure.class,
            () -> campaigns.command(admin, CAMPAIGN_1, KEY_1, unknownAction),
            "BUG PublicationCampaigns.java:14 (command): unknown action 'PAUSE' bypasses guard and silently mutates campaign state to CLOSED instead of throwing 400/422");
        assertTrue(ex.status == 400 || ex.status == 422);
    }

    @Test
    void publicationCampaignsRespondShouldRejectUnknownActionInsteadOfSilentlyDecliningInvitation() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        PartnerAuthority authority = mock(PartnerAuthority.class);
        PartnerProfiles profiles = mock(PartnerProfiles.class);
        AuditService audit = mock(AuditService.class);
        PublicationCampaigns campaigns = new PublicationCampaigns(jdbc, authority, profiles, passthroughLedger(), audit, FIXED_CLOCK);

        Authentication rep = auth(USER_1);
        when(authority.current(rep)).thenReturn(USER_1);
        Map<String, Object> openInvite = Map.of(
            "id", INVITE_1, "campaign_id", CAMPAIGN_1, "organization_id", ORG_1,
            "version", 1L, "state", "INVITED",
            "expires_at", LocalDateTime.ofInstant(NOW.plusSeconds(86400), ZoneOffset.UTC));
        when(jdbc.queryForList(contains("FROM partner_publication_invitations WHERE id=? AND organization_id=?"), eq(INVITE_1), eq(ORG_1)))
            .thenReturn(List.of(openInvite));

        JsonNode unknownAction = PartnerJson.tree(Map.of("action", "ACCEPT", "expectedVersion", 1));

        OperationFailure ex = assertThrows(OperationFailure.class,
            () -> campaigns.respond(rep, ORG_1, INVITE_1, KEY_1, unknownAction),
            "BUG PublicationCampaigns.java:30 (respond): unknown action 'ACCEPT' hits switch default -> 'DECLINED' and permanently declines the invitation instead of rejecting with 400/422");
        assertTrue(ex.status == 400 || ex.status == 422);
    }

    @Test
    void partnerConnectionsResponseShouldRejectUnknownDecisionInsteadOfDecliningAndApplyingCooldown() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        PartnerAuthority authority = mock(PartnerAuthority.class);
        ConnectionReadiness readiness = mock(ConnectionReadiness.class);
        AuditService audit = mock(AuditService.class);
        NetworkNotices notices = mock(NetworkNotices.class);
        PartnerConnections connections = new PartnerConnections(jdbc, authority, readiness, passthroughLedger(), audit, FIXED_CLOCK, notices);

        Authentication receiver = auth(USER_1);
        when(readiness.enabled()).thenReturn(true);
        when(authority.current(receiver)).thenReturn(USER_1);
        Map<String, Object> pendingConn = new java.util.LinkedHashMap<>();
        pendingConn.put("id", CONN_1);
        pendingConn.put("school_id", ORG_1);
        pendingConn.put("enterprise_id", ORG_2);
        pendingConn.put("sender_id", ORG_1);
        pendingConn.put("receiver_id", ORG_2);
        pendingConn.put("state", "PENDING");
        pendingConn.put("version", 1L);
        pendingConn.put("submission_no", 1);
        pendingConn.put("data_json", "{}");
        pendingConn.put("policy_version", "NET-CONNECTION-1");
        pendingConn.put("created_at", LocalDateTime.ofInstant(NOW.minusSeconds(3600), ZoneOffset.UTC));
        pendingConn.put("expires_at", LocalDateTime.ofInstant(NOW.plusSeconds(86400), ZoneOffset.UTC));
        pendingConn.put("last_reason", null);
        pendingConn.put("previous_request_id", null);

        when(jdbc.queryForList(contains("FROM network_connections WHERE id=?"), eq(CONN_1)))
            .thenReturn(List.of(pendingConn));
        when(jdbc.queryForObject(contains("MAX(sequence)"), eq(Long.class), eq(CONN_1))).thenReturn(2L);

        JsonNode unknownDecision = PartnerJson.tree(Map.of("decision", "HOLD", "expectedVersion", 1, "reason", "Need internal review"));

        OperationFailure ex = assertThrows(OperationFailure.class,
            () -> connections.command(receiver, ORG_2, CONN_1, KEY_1, "RESPONSE", unknownDecision),
            "BUG PartnerConnections.java:29 (command RESPONSE): unknown decision 'HOLD' hits switch default -> 'DECLINED' and applies a 7-day pair cooldown instead of throwing 400/422");
        assertTrue(ex.status == 400 || ex.status == 422);
    }

    @Test
    void partnerProfilesSaveShouldMapMalformedWebsiteContactUriTo422InsteadOfUncaughtIllegalArgumentException() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        PartnerAuthority authority = mock(PartnerAuthority.class);
        DirectoryReadBudget budget = mock(DirectoryReadBudget.class);
        FileReadPort files = mock(FileReadPort.class);
        AuditService audit = mock(AuditService.class);
        PartnerProfiles profiles = new PartnerProfiles(jdbc, authority, budget, files, passthroughLedger(), audit, FIXED_CLOCK);
        ReflectionTestUtils.setField(profiles, "enabled", true);
        ReflectionTestUtils.setField(profiles, "references", mock(PartnerReferences.class));

        Authentication rep = auth(USER_1);
        when(authority.current(rep)).thenReturn(USER_1);
        when(jdbc.queryForList(contains("FROM partner_profiles WHERE organization_id=?"), eq(ORG_1)))
            .thenReturn(List.of(Map.of("id", PROFILE_1, "organization_id", ORG_1, "draft_version", 1L)));

        Map<String, Object> draftData = new java.util.LinkedHashMap<>(PartnerProfiles.blankDraft());
        draftData.put("contacts", List.of(Map.of("kind", "WEBSITE", "value", "https://bad host/path", "label", "Main Site")));
        JsonNode input = PartnerJson.tree(Map.of("expectedVersion", 1, "data", draftData));

        Throwable thrown = assertThrows(Throwable.class, () -> profiles.save(rep, ORG_1, KEY_1, input));
        OperationFailure ex = assertInstanceOf(OperationFailure.class, thrown,
            "BUG PartnerProfiles.java:40 (validateContent): URI.create(v) is not caught for malformed WEBSITE contact, throwing uncaught IllegalArgumentException (HTTP 500) instead of OperationFailure(422, RELEASE_SELECTION_INVALID)");
        assertEquals(422, ex.status);
    }

    @Test
    void networkReviewCasesActionShouldRejectUnknownActionInsteadOfSilentlyDismissingCase() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        PartnerAuthority partner = mock(PartnerAuthority.class);
        OrganizationAuthority orgAuth = mock(OrganizationAuthority.class);
        NetworkNotices notices = mock(NetworkNotices.class);
        FileReadPort files = mock(FileReadPort.class);
        NetworkReviewCases cases = new NetworkReviewCases(jdbc, partner, orgAuth, passthroughLedger(), FIXED_CLOCK, notices, files);
        ReflectionTestUtils.setField(cases, "enabled", true);

        Authentication reviewer = auth(USER_1);
        when(partner.current(reviewer)).thenReturn(USER_1);
        when(orgAuth.admin(reviewer, "organization:concern:review")).thenReturn(USER_1);

        Map<String, Object> activeCase = new java.util.LinkedHashMap<>();
        activeCase.put("id", CASE_1);
        activeCase.put("requester_id", "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
        activeCase.put("organization_id", ORG_1);
        activeCase.put("assigned_reviewer_id", USER_1);
        activeCase.put("state", "UNDER_REVIEW");
        activeCase.put("version", 2L);
        activeCase.put("current_sequence", 1L);
        activeCase.put("draft_json", "{\"message\":\"Concern\",\"evidence\":[]}");
        activeCase.put("public_reason", null);
        activeCase.put("internal_note", null);
        activeCase.put("created_at", LocalDateTime.ofInstant(NOW.minusSeconds(3600), ZoneOffset.UTC));
        activeCase.put("updated_at", LocalDateTime.ofInstant(NOW.minusSeconds(1800), ZoneOffset.UTC));

        when(jdbc.queryForList(contains("FROM network_review_cases WHERE id=?"), eq(CASE_1)))
            .thenReturn(List.of(activeCase));
        when(jdbc.queryForObject(contains("network_review_case_grants"), eq(Long.class), eq(CASE_1), eq(USER_1))).thenReturn(0L);
        when(jdbc.queryForObject(contains("MAX(sequence)"), eq(Long.class), eq(CASE_1))).thenReturn(2L);
        when(jdbc.queryForList(contains("FROM network_review_case_entries WHERE case_id=?"), eq(CASE_1))).thenReturn(List.of());

        Map<String, Object> body = new java.util.LinkedHashMap<>();
        body.put("action", "ESCALATE");
        body.put("expectedVersion", 2);
        body.put("requestedParty", "REQUESTER");
        body.put("recipientOrganizationId", null);
        body.put("publicReason", "Escalating to committee");
        body.put("internalNote", "Need second opinion");
        JsonNode unknownAction = PartnerJson.tree(body);

        OperationFailure ex = assertThrows(OperationFailure.class,
            () -> cases.action(reviewer, CASE_1, KEY_1, unknownAction),
            "BUG NetworkReviewCases.java:46 (action): unknown action 'ESCALATE' falls through to else branch and permanently sets review case state to DISMISSED instead of rejecting with 400/422");
        assertTrue(ex.status == 400 || ex.status == 422);
    }
}
