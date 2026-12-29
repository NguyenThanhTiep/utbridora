package vn.utbridora.auth;

import java.net.http.HttpResponse;
import java.time.Clock;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import org.junit.jupiter.api.AfterEach;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.ApplicationContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

import tools.jackson.databind.JsonNode;
import vn.utbridora.auth.modules.cooperation.application.ProposalService;
import vn.utbridora.auth.modules.student.application.StudentConsentService;
import static vn.utbridora.auth.operations.WorkflowValues.JSON;

@SpringBootTest(
    webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
    properties = {
        "app.demo.local.enabled=true",
        "DEMO_PASSWORD=Synthetic-week3-test-password-123",
        "app.bootstrap.admin.email=admin@example.test",
        "app.bootstrap.admin.password=Synthetic-week3-admin-password-456",
        "app.t5.placement-delivery.enabled=false",
        "logging.level.org.springframework.jdbc=WARN",
        "app.notification-center.enabled=true",
        "app.notification-center.worker-enabled=false",
        "app.notification-center.mail-enabled=true"
    }
)
@ActiveProfiles("local")
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class Qa08EnterpriseCandidateIT {

    @Autowired
    ApplicationContext context;

    @LocalServerPort
    int port;

    @MockitoBean(name = "placementClock")
    Clock placementClock;

    private EnterpriseProposalIT f;

    private static String id(int n) {
        return EnterpriseProposalIT.id(n);
    }

    private static String key() {
        return UUID.randomUUID().toString();
    }

    @DynamicPropertySource
    static void database(DynamicPropertyRegistry registry) {
        EnterpriseProposalIT.database(registry);
    }

    @BeforeAll
    void setup() throws Exception {

        f = new EnterpriseProposalIT();

        context.getAutowireCapableBeanFactory()
                .autowireBean(f);

        f.port = port;
        f.placementClock = placementClock;

        f.setup();
    }

    @BeforeEach
    void prepareCandidate() {
        f.fixture();
    }

    @AfterEach
    void cleanupCandidate() {
        f.cleanup();
    }

    private String proposalId() {
        return f.f.proposalId();
    }

    private String cooperationId() {
        return f.f.cooperation().cooperationId();
    }

    private String listPath() {
        return "/enterprise/cooperations/"
                + cooperationId()
                + "/proposals";
    }

    private String batchPath() {
        return "/enterprise/cooperations/"
                + cooperationId()
                + "/proposal-batches";
    }

    private String profilePath() {
        return "/enterprise/proposals/"
                + proposalId()
                + "/profile";
    }

    private String decisionPath() {
        return "/enterprise/proposals/"
                + proposalId()
                + "/decision";
    }

    private JsonNode expect(
            HttpResponse<String> response,
            int expectedStatus
    ) throws Exception {

        assertEquals(
                expectedStatus,
                response.statusCode(),
                response.body()
        );

        return JSON.readTree(response.body());
    }

    private void reject(
            HttpResponse<String> response,
            int status,
            String errorCode
    ) throws Exception {

        var result = expect(response, status);

        assertEquals(
                errorCode,
                result.get("errorCode").asString(),
                response.body()
        );
    }

    private HttpResponse<String> get(String path)
            throws Exception {

        return f.http(
                f.hr,
                "GET",
                path,
                null,
                id(12),
                null,
                false
        );
    }

    private HttpResponse<String> decision(
            long version,
            String action,
            String reason,
            String operationKey
    ) throws Exception {

        var body = new ProposalService.EnterpriseDecision(
                version,
                action,
                reason
        );

        return f.http(
                f.hr,
                "PATCH",
                decisionPath(),
                JSON.writeValueAsString(body),
                id(12),
                operationKey,
                true
        );
    }

    private long version() {

        return f.jdbc.queryForObject("""
            SELECT version
            FROM proposal_items
            WHERE id = ?
            """, Long.class, proposalId());
    }

    private String state() {

        return f.jdbc.queryForObject("""
            SELECT state
            FROM proposal_items
            WHERE id = ?
            """, String.class, proposalId());
    }

    private long decisionCount() {

        return f.jdbc.queryForObject("""
            SELECT COUNT(*)
            FROM audit_logs
            WHERE resource_id = ?
              AND action = 'PROPOSAL_ITEM_DECIDED'
            """, Long.class, proposalId());
    }

    private long placementCount() {

        return f.jdbc.queryForObject("""
            SELECT COUNT(*)
            FROM placements
            WHERE proposal_item_id = ?
            """, Long.class, proposalId());
    }

    private List<Object> snapshot() {

        return List.of(

            f.jdbc.queryForMap("""
                SELECT state, version,
                       invitation_id,
                       share_id,
                       placement_id
                FROM proposal_items
                WHERE id = ?
                """, proposalId()),

            decisionCount(),

            placementCount()
        );
    }

    private void assertVisibleCount(
            String filter,
            int count
    ) throws Exception {

        var page = expect(
                get(listPath() + filter),
                200
        );

        assertEquals(
                count,
                page.get("totalElements").asInt()
        );
    }

    private void assertHidden() throws Exception {

        assertVisibleCount("?size=1", 0);

        var batches = expect(
                get(batchPath()),
                200
        );

        assertEquals(
                0,
                batches.get("totalElements").asInt()
        );
    }

    private void assertDecisionAudit(
            String targetState,
            long expectedVersion
    ) throws Exception {

        assertEquals(1L, decisionCount());

        var audit = JSON.readTree(
                f.jdbc.queryForObject("""
                    SELECT metadata_json
                    FROM audit_logs
                    WHERE resource_id = ?
                      AND action = 'PROPOSAL_ITEM_DECIDED'
                    """, String.class, proposalId())
        );

        assertEquals(
                "SHARED",
                audit.get("fromStatus").asString()
        );

        assertEquals(
                targetState,
                audit.get("toStatus").asString()
        );

        assertEquals(
                expectedVersion,
                audit.get("version").asLong()
        );
    }

    // EC01 - Candidate visibility and pagination.
    @Test
    void EC01_onlySharedCandidatesAreVisible()
            throws Exception {

        assertEquals("RESERVED", state());

        assertHidden();

        assertEquals(
                404,
                get(profilePath()).statusCode()
        );

        // Create invitation through real owner service.
        var invitation = f.proposals.invite(
                f.as(2),
                proposalId(),
                key(),
                new ProposalService.Invite(
                        version(),
                        null
                )
        );

        assertEquals("INVITED", state());

        assertHidden();

        // Student accepts invitation.
        f.proposals.decide(
                f.as(6),
                invitation.invitationId(),
                key(),
                new ProposalService.InvitationDecision(
                        "ACCEPT",
                        invitation.version(),
                        null,
                        null
                )
        );

        assertEquals("ACCEPTED", state());

        // Acceptance alone must not expose the profile.
        assertHidden();

        // Grant real consent and profile sharing.
        f.grant(invitation.invitationId());

        assertEquals("SHARED", state());

        var page = expect(
                get(listPath() + "?state=SHARED&size=1&page=0"),
                200
        );

        assertEquals(
                1,
                page.get("totalElements").asInt()
        );

        var candidate = page.get("content").get(0);

        assertEquals(
                proposalId(),
                candidate.get("proposalItemId").asString()
        );

        assertEquals(
                cooperationId(),
                candidate.get("cooperationId").asString()
        );

        assertEquals(
                version(),
                candidate.get("version").asLong()
        );

        assertFalse(candidate.has("studentUserId"));

        var next = expect(
                get(listPath() + "?size=1&page=1"),
                200
        );

        assertEquals(0, next.get("content").size());

        assertEquals(
                1,
                next.get("totalElements").asInt()
        );

        var batch = expect(
                get(batchPath()),
                200
        ).get("content").get(0);

        assertEquals(
                1,
                batch.get("visibleProposalCount").asInt()
        );

        assertEquals(0L, decisionCount());
    }

    // EC02 - Shared profile privacy.
    @Test
    void EC02_profileOnlyReturnsAllowedFields()
            throws Exception {

        var shared = f.share();

        var before = snapshot();

        var response = get(profilePath());

        var profile = expect(response, 200);

        Set<String> allowed = new HashSet<>();

        for (var field : profile.get("allowedFields")) {
            allowed.add(field.asString());
        }

        assertEquals(
                Set.of("majorCode", "skills", "projects"),
                allowed
        );

        var data = profile.get("data");

        assertEquals(
                Set.of("majorCode", "skills", "projects"),
                new HashSet<>(data.propertyNames())
        );

        assertFalse(data.has("phone"));
        assertFalse(data.has("email"));
        assertFalse(data.has("studentUserId"));
        assertFalse(data.has("cvFileId"));

        assertFalse(
                response.body().contains("student@example.test")
        );

        var candidate = expect(
                get(listPath()),
                200
        ).get("content").get(0);

        assertEquals(
                shared.share().shareId(),
                candidate.get("shareId").asString()
        );

        assertEquals(
                shared.share().shareId(),
                f.jdbc.queryForObject("""
                    SELECT share_id
                    FROM proposal_items
                    WHERE id = ?
                    """, String.class, proposalId())
        );

        assertEquals(before, snapshot());
    }

    // EC03 - Accept candidate only once.
    @Test
    void EC03_enterpriseAcceptsCandidateExactlyOnce()
            throws Exception {

        f.share();

        long oldVersion = version();

        String operation = key();

        var response = decision(
                oldVersion,
                "ACCEPT",
                null,
                operation
        );

        var accepted = expect(response, 200);

        assertEquals(
                "ENTERPRISE_ACCEPTED",
                accepted.get("state").asString()
        );

        assertEquals(
                oldVersion + 1,
                accepted.get("version").asLong()
        );

        // Same request must not create a second decision.
        var replay = decision(
                oldVersion,
                "ACCEPT",
                null,
                operation
        );

        expect(replay, 200);

        assertEquals(
                JSON.readTree(response.body()),
                JSON.readTree(replay.body())
        );

        var after = snapshot();

        // Same idempotency key cannot be reused
        // with a different decision.
        reject(
                decision(
                        oldVersion,
                        "DECLINE",
                        "OTHER",
                        operation
                ),
                409,
                "IDEMPOTENCY_KEY_REUSED"
        );

        assertEquals(after, snapshot());

        assertEquals("ENTERPRISE_ACCEPTED", state());
        assertEquals(oldVersion + 1, version());

        assertDecisionAudit(
                "ENTERPRISE_ACCEPTED",
                oldVersion + 1
        );

        assertVisibleCount("?state=SHARED", 0);

        assertVisibleCount(
                "?state=ENTERPRISE_ACCEPTED",
                1
        );

        // Enterprise acceptance is not placement approval.
        assertEquals(0L, placementCount());
    }

    // EC04 - Decline candidate and record reason.
    @Test
    void EC04_declineRequiresReasonAndPersistsDecision()
            throws Exception {

        f.share();

        long oldVersion = version();

        var before = snapshot();

        reject(
                decision(
                        oldVersion,
                        "DECLINE",
                        null,
                        key()
                ),
                400,
                "SCHEMA_VALIDATION"
        );

        assertEquals(before, snapshot());

        var declined = expect(
                decision(
                        oldVersion,
                        "DECLINE",
                        "SKILL_MISMATCH",
                        key()
                ),
                200
        );

        assertEquals(
                "DECLINED",
                declined.get("state").asString()
        );

        assertEquals("DECLINED", state());
        assertEquals(oldVersion + 1, version());

        assertDecisionAudit(
                "DECLINED",
                oldVersion + 1
        );

        var audit = JSON.readTree(
                f.jdbc.queryForObject("""
                    SELECT metadata_json
                    FROM audit_logs
                    WHERE resource_id = ?
                      AND action = 'PROPOSAL_ITEM_DECIDED'
                    """, String.class, proposalId())
        );

        assertEquals(
                "SKILL_MISMATCH",
                audit.get("reasonCode").asString()
        );

        assertVisibleCount("?state=DECLINED", 1);
        assertVisibleCount("?state=SHARED", 0);

        var after = snapshot();

        // A declined candidate cannot be accepted directly.
        reject(
                decision(
                        version(),
                        "ACCEPT",
                        null,
                        key()
                ),
                409,
                "STATE_CONFLICT"
        );

        assertEquals(after, snapshot());
        assertEquals(0L, placementCount());
    }

    // EC05 - Authorization and stale version.
    @Test
    void EC05_invalidRequestsCannotChangeCandidate()
            throws Exception {

        f.share();

        var before = snapshot();

        long currentVersion = version();

        // Stale optimistic-lock version.
        reject(
                decision(
                        currentVersion - 1,
                        "ACCEPT",
                        null,
                        key()
                ),
                409,
                "VERSION_CONFLICT"
        );

        assertEquals(before, snapshot());

        String body = JSON.writeValueAsString(
                new ProposalService.EnterpriseDecision(
                        currentVersion,
                        "ACCEPT",
                        null
                )
        );

        // Student cannot execute enterprise decisions.
        reject(
                f.http(
                        f.student,
                        "PATCH",
                        decisionPath(),
                        body,
                        id(12),
                        key(),
                        true
                ),
                403,
                "ACCESS_DENIED"
        );

        assertEquals(before, snapshot());

        // Mutating request without CSRF token.
        var csrfDenied = f.http(
                f.hr,
                "PATCH",
                decisionPath(),
                body,
                id(12),
                key(),
                false
        );

        assertEquals(403, csrfDenied.statusCode());

        assertEquals(before, snapshot());

        // Create isolated foreign organisation membership
        // solely as an authorization prerequisite.
        String foreignOrg = key();
        String membership = key();

        f.jdbc.update("""
            INSERT INTO organizations(
                id, name, type, status, created_at
            )
            VALUES (
                ?, 'QA08 foreign enterprise',
                'ENTERPRISE', 'VERIFIED', UTC_TIMESTAMP(6)
            )
            """, foreignOrg);

        f.jdbc.update("""
            INSERT INTO memberships(
                id, user_id, organization_id,
                role, active, created_at
            )
            VALUES (
                ?, ?, ?, 'ENTERPRISE',
                true, UTC_TIMESTAMP(6)
            )
            """, membership, id(4), foreignOrg);

        try {

            reject(
                    f.http(
                            f.hr,
                            "GET",
                            profilePath(),
                            null,
                            foreignOrg,
                            null,
                            false
                    ),
                    404,
                    "RESOURCE_NOT_FOUND"
            );

            reject(
                    f.http(
                            f.hr,
                            "PATCH",
                            decisionPath(),
                            body,
                            foreignOrg,
                            key(),
                            true
                    ),
                    404,
                    "RESOURCE_NOT_FOUND"
            );

            assertEquals(before, snapshot());

        } finally {

            f.jdbc.update("""
                DELETE FROM memberships WHERE id = ?
                """, membership);

            f.jdbc.update("""
                DELETE FROM organizations WHERE id = ?
                """, foreignOrg);
        }

        assertEquals("SHARED", state());
        assertEquals(currentVersion, version());
        assertEquals(0L, decisionCount());
        assertEquals(0L, placementCount());
    }

    // EC06 - Consent revocation preserves past decision
    // but immediately removes enterprise access.
    @Test
    void EC06_revokedConsentBlocksAccessAndReplay()
            throws Exception {

        var shared = f.share();

        long oldVersion = version();

        String operation = key();

        expect(
                decision(
                        oldVersion,
                        "ACCEPT",
                        null,
                        operation
                ),
                200
        );

        expect(get(profilePath()), 200);

        assertEquals("ENTERPRISE_ACCEPTED", state());

        var acceptedSnapshot = snapshot();

        var consent = shared.consent();

        String revokePath = "/students/me/consents/"
                + consent.consentId()
                + "/revoke";

        var revoke = new StudentConsentService.Revoke(
                consent.lineageVersion(),
                "STUDENT_REVOKED"
        );

        expect(
                f.http(
                        f.student,
                        "POST",
                        revokePath,
                        JSON.writeValueAsString(revoke),
                        null,
                        key(),
                        true
                ),
                200
        );

        // Candidate and batch must disappear from
        // enterprise-visible lists.
        assertHidden();

        assertVisibleCount(
                "?state=ENTERPRISE_ACCEPTED",
                0
        );

        reject(
                get(profilePath()),
                403,
                "ACCESS_DENIED"
        );

        // Even a previously successful idempotent request
        // must recheck current authorization.
        reject(
                decision(
                        oldVersion,
                        "ACCEPT",
                        null,
                        operation
                ),
                403,
                "ACCESS_DENIED"
        );

        // The historical business decision remains intact.
        assertEquals(
                acceptedSnapshot,
                snapshot()
        );

        assertEquals(
                "ENTERPRISE_ACCEPTED",
                state()
        );

        assertEquals(oldVersion + 1, version());

        assertDecisionAudit(
                "ENTERPRISE_ACCEPTED",
                oldVersion + 1
        );

        assertEquals(0L, placementCount());

        var schoolItem = f.schoolItem();

        assertEquals(
                "ENTERPRISE_ACCEPTED",
                schoolItem.state()
        );

        assertFalse(schoolItem.shareIsActive());
        assertNull(schoolItem.activeConsentId());
    }
}