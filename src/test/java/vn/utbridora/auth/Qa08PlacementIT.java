package vn.utbridora.auth;

import java.math.BigDecimal;
import java.net.CookieManager;
import java.net.CookiePolicy;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.AfterEach;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.fail;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.MySQLContainer;

import tools.jackson.databind.JsonNode;
import vn.utbridora.auth.authorization.AuthorizationPolicy;
import vn.utbridora.auth.authorization.SchoolDelegationService;
import vn.utbridora.auth.modules.cooperation.application.CooperationService;
import vn.utbridora.auth.modules.cooperation.application.DemandService;
import vn.utbridora.auth.modules.cooperation.application.PlacementService;
import vn.utbridora.auth.modules.cooperation.application.ProfileShareService;
import vn.utbridora.auth.modules.cooperation.application.ProposalService;
import vn.utbridora.auth.modules.cooperation.domain.DemandModels.DemandInput;
import vn.utbridora.auth.modules.matching.application.MatchingService;
import vn.utbridora.auth.modules.student.api.StudentProfileDtos;
import vn.utbridora.auth.modules.student.application.StudentConsentService;
import vn.utbridora.auth.modules.student.application.StudentEligibilityService;
import vn.utbridora.auth.modules.student.application.StudentProfileService;
import static vn.utbridora.auth.operations.WorkflowValues.JSON;

@SpringBootTest(
    webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
    properties = {
        "app.demo.local.enabled=true",
        "DEMO_PASSWORD=Qa08-Placement-Test-Password-123",
        "app.bootstrap.admin.email=admin@example.test",
        "app.bootstrap.admin.password=Qa08-Placement-Admin-456",
        "app.t5.placement-delivery.enabled=false",
        "app.t5.placement-activation.enabled=false"
    }
)
@ActiveProfiles("local")
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class Qa08PlacementIT {

    private static final MySQLContainer<?> MYSQL =
        new MySQLContainer<>("mysql:8.4")
            .withDatabaseName("utbridora");

    static {
        MYSQL.start();
    }

    @DynamicPropertySource
    static void database(DynamicPropertyRegistry registry) {

        registry.add(
            "spring.datasource.url",
            MYSQL::getJdbcUrl
        );

        registry.add(
            "spring.datasource.username",
            MYSQL::getUsername
        );

        registry.add(
            "spring.datasource.password",
            MYSQL::getPassword
        );
    }

    @LocalServerPort
    int port;

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    AuthorizationPolicy core;

    @Autowired
    SchoolDelegationService delegations;

    @Autowired
    DemandService demands;

    @Autowired
    CooperationService cooperations;

    @Autowired
    MatchingService matching;

    @Autowired
    ProposalService proposals;

    @Autowired
    StudentProfileService profiles;

    @Autowired
    StudentEligibilityService eligibility;

    @Autowired
    StudentConsentService consents;

    @Autowired
    ProfileShareService shares;

    @Autowired
    PlacementService placements;

    private static final String PASSWORD =
        "Qa08-Placement-Test-Password-123";

    private DemandInput input;

    private String demandId;
    private String cooperationId;
    private String proposalId;

    private Session school;

    private static String id(int number) {

        return "00000000-0000-4000-8000-"
            + String.format("%012d", number);
    }

    private static String key() {

        return UUID.randomUUID().toString();
    }

    private Authentication as(int number) {

        var auth = core.currentSubject(
            id(number)
        ).orElseThrow();

        SecurityContextHolder.getContext()
            .setAuthentication(auth);

        return auth;
    }

    // ==========================================
    // PREPARE REAL APPLICATION FIXTURE
    // ==========================================

    @BeforeAll
    void setup() {

        try {

            String adminId = jdbc.queryForObject("""
                SELECT id
                FROM users
                WHERE email='admin@example.test'
                """,
                String.class
            );

            var admin = core.currentSubject(
                adminId
            ).orElseThrow();

            SecurityContextHolder.getContext()
                .setAuthentication(admin);

            delegations.bootstrap(
                admin,
                key(),
                new SchoolDelegationService.Bootstrap(
                    id(2),
                    id(11),
                    id(21),
                    List.of(
                        "matching:run:execute",
                        "matching:school:detail_read",
                        "matching:school:nominate",
                        "cooperation:school:review",
                        "t5:proposal:manage",
                        "student:eligibility:school:approve",
                        "student_profile:share:school:manage",
                        "opportunity:school:publish",
                        "placement:school:write",
                        "student:preference:school:review"
                    ),
                    List.of(),
                    Instant.now().minusSeconds(60),
                    Instant.now().plusSeconds(86400),
                    "DEMO-QA08-PLACEMENT"
                )
            );

            input = demands.list(
                as(4),
                id(12),
                null,
                null,
                false,
                0,
                25
            ).content().getFirst().data();

            var profile = profiles.read(
                as(6),
                id(21)
            );

            var old = profile.profile();

            var range =
                input.required().dateRange();

            var skills = input.required()
                .skills()
                .stream()
                .map(skill ->
                    new StudentProfileDtos.CanonicalSkillInput(
                        skill.skillCode(),
                        5,
                        BigDecimal.TEN,
                        null
                    )
                ).toList();

            var updated =
                new StudentProfileDtos.ProfileInput(
                    profile.profileVersion(),
                    id(21),
                    old.majorCode(),
                    true,
                    skills,
                    List.of(),
                    true,
                    List.of(
                        new StudentProfileDtos.DateRange(
                            range.startDate().toString(),
                            range.endDate().toString()
                        )
                    ),
                    old.orientationCodes(),
                    old.subjectCodes(),
                    old.projects(),
                    old.certificates(),
                    old.cvFileId(),
                    old.phone()
                );

            profiles.save(
                as(6),
                key(),
                JSON.writeValueAsString(updated)
            );

            setEligibility(true);

        } finally {

            SecurityContextHolder.clearContext();
        }
    }

    private long eligibilityVersion() {

        return jdbc.queryForObject("""
            SELECT version
            FROM student_term_eligibilities
            WHERE user_id=?
              AND term_id=?
            """,
            Long.class,
            id(6),
            id(21)
        );
    }

    private void setEligibility(boolean approved) {

        eligibility.decide(
            as(2),
            key(),
            new StudentEligibilityService.EligibilityDecision(
                id(6),
                id(21),
                eligibilityVersion(),
                approved,
                approved
                    ? "SCHOOL_ELIGIBLE"
                    : "REVIEW_REQUIRED",
                "QA08-PLACEMENT-ELIGIBILITY"
            )
        );
    }

    // Each test gets a new demand and nomination.

    @BeforeEach
    void fixture() throws Exception {

        var draft = demands.create(
            as(4),
            id(12),
            key(),
            input
        );

        var submitted =
            cooperations.submitWithCooperation(
                as(4),
                id(12),
                key(),
                new CooperationService.Submit(
                    draft.demandId(),
                    draft.version()
                )
            );

        var approved = cooperations.decide(
            as(2),
            id(11),
            submitted.cooperation().cooperationId(),
            key(),
            new CooperationService.Decision(
                submitted.cooperation().version(),
                "APPROVE",
                null,
                "QA08-PLACEMENT-COOPERATION",
                List.of()
            )
        );

        demandId = draft.demandId();

        cooperationId =
            approved.cooperationId();

        var current = demands.list(
            as(4),
            id(12),
            null,
            null,
            false,
            0,
            100
        ).content().stream()
            .filter(d ->
                d.demandId().equals(demandId)
            )
            .findFirst()
            .orElseThrow();

        var run = matching.evaluate(
            as(2),
            key(),
            new MatchingService.Evaluate(
                demandId,
                current.version(),
                current.criteriaVersion()
            )
        );

        var nomination = proposals.nominate(
            as(2),
            run.summary().run().matchRunId(),
            key(),
            new ProposalService.Nominate(
                List.of(id(6)),
                current.version(),
                current.criteriaVersion(),
                approved.version(),
                null
            )
        );

        proposalId = nomination.items()
            .getFirst()
            .proposalItemId();

        school = login(
            "school@example.test",
            id(11)
        );

        SecurityContextHolder.clearContext();
    }

    // Real invitation, consent, share and acceptance.

    private void enterpriseAccepted() {

        var invitation = proposals.invite(
            as(2),
            proposalId,
            key(),
            new ProposalService.Invite(
                proposals.item(proposalId).version(),
                null
            )
        );

        proposals.decide(
            as(6),
            invitation.invitationId(),
            key(),
            new ProposalService.InvitationDecision(
                "ACCEPT",
                invitation.version(),
                null,
                null
            )
        );

        long lineage = jdbc.queryForObject("""
            SELECT COALESCE(MAX(version),0)
            FROM student_consent_lineages
            WHERE student_user_id=?
              AND term_id=?
              AND recipient_org_id=?
            """,
            Long.class,
            id(6),
            id(21),
            id(12)
        );

        List<String> fields = List.of(
            "majorCode",
            "skills",
            "projects"
        );

        var consent = consents.grant(
            as(6),
            key(),
            new StudentConsentService.GrantConsent(
                invitation.invitationId(),
                "INTERNSHIP_SELECTION",
                fields,
                Instant.now().plusSeconds(3600),
                "demo-consent-v1",
                0L,
                lineage
            )
        );

        shares.grant(
            as(2),
            proposalId,
            key(),
            new ProfileShareService.GrantProfileShare(
                proposalId,
                consent.consentId(),
                consent.consentVersion(),
                proposals.item(proposalId).version(),
                fields,
                consent.expiresAt()
            )
        );

        var item = proposals.item(
            proposalId
        );

        proposals.enterpriseDecide(
            as(4),
            id(12),
            proposalId,
            key(),
            new ProposalService.EnterpriseDecision(
                item.version(),
                "ACCEPT",
                null
            )
        );

        assertEquals(
            "ENTERPRISE_ACCEPTED",
            proposals.item(proposalId).state()
        );

        SecurityContextHolder.clearContext();
    }

    // Clean open placements through production service.
    // Only affects this disposable MySQL database.

    @AfterEach
    void cleanup() {

        try {

            var rows = jdbc.queryForList("""
                SELECT id,version
                FROM placements
                WHERE student_user_id=?
                  AND state IN (
                    'PENDING_APPROVAL',
                    'APPROVED',
                    'ACTIVE'
                  )
                """,
                id(6)
            );

            for (var row : rows) {

                placements.cancel(
                    as(2),
                    row.get("id").toString(),
                    key(),
                    new PlacementService.PlacementCommand(
                        ((Number)row.get("version"))
                            .longValue(),
                        "DEMO-QA08-CLEANUP",
                        "TEST_CLEANUP"
                    )
                );
            }

        } finally {

            SecurityContextHolder.clearContext();
        }
    }

    // ==========================================
    // REAL HTTP SESSION
    // ==========================================

    private class Session {

        final HttpClient client =
            HttpClient.newBuilder()
                .cookieHandler(
                    new CookieManager(
                        null,
                        CookiePolicy.ACCEPT_ALL
                    )
                ).build();

        String organization;
        String csrf;

        HttpResponse<String> call(
            String method,
            String path,
            Object body,
            String operationKey
        ) throws Exception {

            var request = HttpRequest.newBuilder(
                URI.create(
                    "http://127.0.0.1:" + port
                    + "/api/v1" + path
                )
            )
            .timeout(Duration.ofSeconds(30))
            .header(
                "Content-Type",
                "application/json"
            );

            if (organization != null) {

                request.header(
                    "X-Organization-Id",
                    organization
                );
            }

            if (csrf != null) {

                request.header(
                    "X-CSRF-TOKEN",
                    csrf
                );
            }

            if (operationKey != null) {

                request.header(
                    "Idempotency-Key",
                    operationKey
                );
            }

            var publisher = body == null
                ? HttpRequest.BodyPublishers.noBody()
                : HttpRequest.BodyPublishers.ofString(
                    JSON.writeValueAsString(body)
                );

            return client.send(
                request.method(
                    method,
                    publisher
                ).build(),
                HttpResponse.BodyHandlers.ofString()
            );
        }

        void refreshCsrf() throws Exception {

            csrf = expect(
                call(
                    "GET",
                    "/auth/csrf",
                    null,
                    null
                ),
                200
            ).get("token").asString();
        }
    }

    private Session login(
        String email,
        String organization
    ) throws Exception {

        Session session = new Session();

        session.refreshCsrf();

        expect(
            session.call(
                "POST",
                "/auth/login",
                Map.of(
                    "email", email,
                    "password", PASSWORD
                ),
                null
            ),
            200
        );

        session.refreshCsrf();

        session.organization = organization;

        return session;
    }

    private JsonNode expect(
        HttpResponse<String> response,
        int status
    ) {

        assertEquals(
            status,
            response.statusCode(),
            response.body()
        );

        return JSON.readTree(response.body());
    }

    private void reject(
        HttpResponse<String> response,
        int status,
        String errorCode
    ) {

        var body = expect(
            response,
            status
        );

        assertEquals(
            errorCode,
            body.get("errorCode").asString()
        );
    }

    // ==========================================
    // PLACEMENT REQUESTS
    // ==========================================

    private Map<String, Object> createRequest(
        Instant effective
    ) {

        var range =
            input.required().dateRange();

        Map<String, Object> body =
            new LinkedHashMap<>();

        body.put(
            "proposalItemId",
            proposalId
        );

        body.put(
            "expectedProposalVersion",
            proposals.item(proposalId).version()
        );

        body.put(
            "expectedEligibilityVersion",
            eligibilityVersion()
        );

        body.put(
            "effectiveAt",
            effective.toString()
        );

        body.put(
            "startDate",
            range.startDate().toString()
        );

        body.put(
            "endDate",
            range.endDate().toString()
        );

        return body;
    }

    private Map<String, Object> command(
        long version,
        String reason
    ) {

        return Map.of(
            "expectedVersion", version,
            "decisionRef", "QA08-" + reason,
            "reasonCode", reason
        );
    }

    private String createPlacement(
        Instant effective
    ) throws Exception {

        var response = expect(
            school.call(
                "POST",
                "/school/placements",
                createRequest(effective),
                key()
            ),
            201
        );

        assertEquals(
            "PENDING_APPROVAL",
            response.get("state").asString()
        );

        return response.get("placementId")
            .asString();
    }

    private JsonNode approve(
        String placement
    ) throws Exception {

        return expect(
            school.call(
                "POST",
                "/placements/" + placement + "/approve",
                command(1L, "SCHOOL_APPROVED"),
                key()
            ),
            200
        );
    }

    private JsonNode summary()
        throws Exception {

        return expect(
            school.call(
                "GET",
                "/school/placements/summary?demandId="
                    + demandId,
                null,
                null
            ),
            200
        );
    }

    // ==========================================
    // DATABASE ASSERTIONS
    // ==========================================

    private int placementCount() {

        return jdbc.queryForObject("""
            SELECT COUNT(*)
            FROM placements
            WHERE proposal_item_id=?
            """,
            Integer.class,
            proposalId
        );
    }

    private int history(
        String placement,
        String state
    ) {

        return jdbc.queryForObject("""
            SELECT COUNT(*)
            FROM placement_history
            WHERE placement_id=?
              AND to_state=?
            """,
            Integer.class,
            placement,
            state
        );
    }

    private int events(
        String placement,
        String type
    ) {

        return jdbc.queryForObject("""
            SELECT COUNT(*)
            FROM placement_outbox
            WHERE placement_id=?
              AND event_type=?
            """,
            Integer.class,
            placement,
            type
        );
    }

    private int eventCount(String placement) {

        return jdbc.queryForObject("""
            SELECT COUNT(*)
            FROM placement_outbox
            WHERE placement_id=?
            """,
            Integer.class,
            placement
        );
    }

    private void databaseState(
        String placement,
        String state,
        long version
    ) {

        var row = jdbc.queryForMap("""
            SELECT
                state,
                version,
                student_user_id,
                demand_id,
                cooperation_id,
                proposal_item_id
            FROM placements
            WHERE id=?
            """,
            placement
        );

        assertEquals(
            state,
            row.get("state")
        );

        assertEquals(
            version,
            ((Number)row.get("version"))
                .longValue()
        );

        assertEquals(
            id(6),
            row.get("student_user_id")
        );

        assertEquals(
            demandId,
            row.get("demand_id")
        );

        assertEquals(
            cooperationId,
            row.get("cooperation_id")
        );

        assertEquals(
            proposalId,
            row.get("proposal_item_id")
        );
    }

    // ==========================================
    // PL01 - CREATE AND IDEMPOTENCY
    // ==========================================

    @Test
    void PL01_createPendingPlacementExactlyOnce()
        throws Exception {

        enterpriseAccepted();

        var body = createRequest(
            Instant.now().plusSeconds(3600)
        );

        String operationKey = key();

        var first = expect(
            school.call(
                "POST",
                "/school/placements",
                body,
                operationKey
            ),
            201
        );

        var replay = expect(
            school.call(
                "POST",
                "/school/placements",
                body,
                operationKey
            ),
            201
        );

        assertEquals(first, replay);

        String placement = first
            .get("placementId")
            .asString();

        databaseState(
            placement,
            "PENDING_APPROVAL",
            1L
        );

        assertEquals(1, placementCount());

        assertEquals(
            1,
            history(
                placement,
                "PENDING_APPROVAL"
            )
        );

        assertEquals(
            0,
            eventCount(placement)
        );

        assertEquals(
            "PLACED",
            jdbc.queryForObject("""
                SELECT state
                FROM proposal_items
                WHERE id=?
                """,
                String.class,
                proposalId
            )
        );

        assertEquals(
            placement,
            jdbc.queryForObject("""
                SELECT placement_id
                FROM proposal_items
                WHERE id=?
                """,
                String.class,
                proposalId
            )
        );

        // New request for the same proposal.

        reject(
            school.call(
                "POST",
                "/school/placements",
                body,
                key()
            ),
            409,
            "STATE_CONFLICT"
        );

        assertEquals(1, placementCount());
    }

    // ==========================================
    // PL02 - INVALID CREATION
    // ==========================================

    @Test
    void PL02_invalidPlacementRequestsDoNotWrite()
        throws Exception {

        // Proposal is still RESERVED.

        reject(
            school.call(
                "POST",
                "/school/placements",
                createRequest(
                    Instant.now().plusSeconds(3600)
                ),
                key()
            ),
            409,
            "STATE_CONFLICT"
        );

        assertEquals(0, placementCount());

        enterpriseAccepted();

        var invalidDate = createRequest(
            Instant.now().plusSeconds(3600)
        );

        invalidDate.put(
            "startDate",
            input.required().dateRange()
                .startDate().plusDays(1).toString()
        );

        reject(
            school.call(
                "POST",
                "/school/placements",
                invalidDate,
                key()
            ),
            422,
            "INVALID_DATE_RANGE"
        );

        var staleProposal = createRequest(
            Instant.now().plusSeconds(3600)
        );

        staleProposal.put(
            "expectedProposalVersion",
            proposals.item(proposalId).version() + 1
        );

        reject(
            school.call(
                "POST",
                "/school/placements",
                staleProposal,
                key()
            ),
            409,
            "VERSION_CONFLICT"
        );

        var staleEligibility = createRequest(
            Instant.now().plusSeconds(3600)
        );

        staleEligibility.put(
            "expectedEligibilityVersion",
            eligibilityVersion() + 1
        );

        reject(
            school.call(
                "POST",
                "/school/placements",
                staleEligibility,
                key()
            ),
            409,
            "ELIGIBILITY_CHANGED"
        );

        Session enterprise = login(
            "hr@example.test",
            id(11)
        );

        reject(
            enterprise.call(
                "POST",
                "/school/placements",
                createRequest(
                    Instant.now().plusSeconds(3600)
                ),
                key()
            ),
            404,
            "RESOURCE_NOT_FOUND"
        );

        assertEquals(0, placementCount());

        assertEquals(
            "ENTERPRISE_ACCEPTED",
            jdbc.queryForObject("""
                SELECT state
                FROM proposal_items
                WHERE id=?
                """,
                String.class,
                proposalId
            )
        );
    }

    // ==========================================
    // PL03 - APPROVAL AND ELIGIBILITY GATE
    // ==========================================

    @Test
    void PL03_approvalRechecksStudentEligibility()
        throws Exception {

        enterpriseAccepted();

        String placement = createPlacement(
            Instant.now().plusSeconds(3600)
        );

        String path =
            "/placements/" + placement + "/approve";

        // Wrong placement version.

        reject(
            school.call(
                "POST",
                path,
                command(
                    2L,
                    "SCHOOL_APPROVED"
                ),
                key()
            ),
            409,
            "VERSION_CONFLICT"
        );

        // Revoke eligibility after placement creation.

        setEligibility(false);

        try {

            reject(
                school.call(
                    "POST",
                    path,
                    command(
                        1L,
                        "SCHOOL_APPROVED"
                    ),
                    key()
                ),
                422,
                "SCHOOL_APPROVAL_REQUIRED"
            );

            databaseState(
                placement,
                "PENDING_APPROVAL",
                1L
            );

            assertEquals(
                0,
                eventCount(placement)
            );

        } finally {

            setEligibility(true);
        }

        String operationKey = key();

        var body = command(
            1L,
            "SCHOOL_APPROVED"
        );

        var approved = expect(
            school.call(
                "POST",
                path,
                body,
                operationKey
            ),
            200
        );

        var replay = expect(
            school.call(
                "POST",
                path,
                body,
                operationKey
            ),
            200
        );

        assertEquals(approved, replay);

        databaseState(
            placement,
            "APPROVED",
            2L
        );

        assertEquals(
            1,
            history(
                placement,
                "APPROVED"
            )
        );

        assertEquals(
            1,
            events(
                placement,
                "PlacementApproved"
            )
        );

        assertEquals(
            1,
            summary().get("placed").asInt()
        );
    }

    // ==========================================
    // PL04 - REAL CLOCK ACTIVATION
    // ==========================================

    @Test
    void PL04_activationRequiresEffectiveTime()
        throws Exception {

        enterpriseAccepted();

        // Create and approve a placement already due.

        String placement = createPlacement(
            Instant.now().minusSeconds(5)
        );

        approve(placement);

        databaseState(
            placement,
            "APPROVED",
            2L
        );

        String operationKey = key();

        String path =
            "/placements/" + placement + "/activate";

        var body = command(
            2L,
            "SCHOOL_ACTIVATE"
        );

        var active = expect(
            school.call(
                "POST",
                path,
                body,
                operationKey
            ),
            200
        );

        var replay = expect(
            school.call(
                "POST",
                path,
                body,
                operationKey
            ),
            200
        );

        assertEquals(active, replay);

        databaseState(
            placement,
            "ACTIVE",
            3L
        );

        assertEquals(
            1,
            history(
                placement,
                "ACTIVE"
            )
        );

        assertEquals(
            1,
            events(
                placement,
                "PlacementActivated"
            )
        );

        reject(
            school.call(
                "POST",
                path,
                command(
                    3L,
                    "SCHOOL_ACTIVATE"
                ),
                key()
            ),
            409,
            "STATE_CONFLICT"
        );

        assertEquals(
            1,
            events(
                placement,
                "PlacementActivated"
            )
        );
    }

    // ==========================================
    // PL05 - EARLY ACTIVATION AND CANCELLATION
    // ==========================================

    @Test
    void PL05_cancelUpdatesProgressAndHistory()
        throws Exception {

        enterpriseAccepted();

        String placement = createPlacement(
            Instant.now().plusSeconds(3600)
        );

        approve(placement);

        // Activation is too early.

        reject(
            school.call(
                "POST",
                "/placements/" + placement + "/activate",
                command(
                    2L,
                    "SCHOOL_ACTIVATE"
                ),
                key()
            ),
            409,
            "PLACEMENT_NOT_EFFECTIVE"
        );

        databaseState(
            placement,
            "APPROVED",
            2L
        );

        assertEquals(
            0,
            events(
                placement,
                "PlacementActivated"
            )
        );

        var before = summary();

        assertEquals(
            1,
            before.get("placed").asInt()
        );

        assertEquals(
            input.quantity() - 1,
            before.get("remaining").asInt()
        );

        String operationKey = key();

        String path =
            "/placements/" + placement + "/cancel";

        var body = command(
            2L,
            "SCHOOL_CANCELLED"
        );

        var cancelled = expect(
            school.call(
                "POST",
                path,
                body,
                operationKey
            ),
            200
        );

        var replay = expect(
            school.call(
                "POST",
                path,
                body,
                operationKey
            ),
            200
        );

        assertEquals(cancelled, replay);

        databaseState(
            placement,
            "CANCELLED",
            3L
        );

        assertEquals(
            1,
            history(
                placement,
                "CANCELLED"
            )
        );

        assertEquals(
            1,
            events(
                placement,
                "PlacementCancelled"
            )
        );

        var after = summary();

        assertEquals(
            0,
            after.get("placed").asInt()
        );

        assertEquals(
            input.quantity().intValue(),
            after.get("remaining").asInt()
        );

        // Verify school and enterprise real read APIs.

        Session enterprise = login(
            "hr@example.test",
            id(12)
        );

        for (String side :
            List.of("school", "enterprise")) {

            Session reader = side.equals("school")
                ? school
                : enterprise;

            var page = expect(
                reader.call(
                    "GET",
                    "/" + side
                    + "/placements?demandId="
                    + demandId
                    + "&state=CANCELLED",
                    null,
                    null
                ),
                200
            );

            assertEquals(
                1,
                page.get("totalElements").asInt()
            );

            assertEquals(
                placement,
                page.get("content")
                    .get(0)
                    .get("placementId")
                    .asString()
            );
        }
    }

    // ==========================================
    // PL06 - REAL BROWSER TEST
    // ==========================================

    @Test
    @EnabledIfSystemProperty(
        named = "frontend.e2e",
        matches = "true"
    )
    void PL06_browserCreatesAndApprovesPlacement()
        throws Exception {

        enterpriseAccepted();

        assertEquals(
            0,
            placementCount()
        );

        Files.createDirectories(
            Path.of("target")
        );

        boolean windows = System.getProperty(
            "os.name"
        ).toLowerCase(
            Locale.ROOT
        ).contains("win");

        ProcessBuilder builder = windows
            ? new ProcessBuilder(
                "cmd.exe",
                "/c",
                "npx.cmd playwright test "
                + "tests/qa08-placement-live.spec.ts"
            )
            : new ProcessBuilder(
                "npx",
                "playwright",
                "test",
                "tests/qa08-placement-live.spec.ts"
            );

        builder.directory(
            new java.io.File("web-demo")
        );

        var env = builder.environment();

        env.put(
            "API_PROXY_TARGET",
            "http://127.0.0.1:" + port
        );

        env.put(
            "QA08_PL_LIVE",
            "true"
        );

        env.put(
            "QA08_PL_EMAIL",
            "school@example.test"
        );

        env.put(
            "QA08_PL_PASSWORD",
            PASSWORD
        );

        env.put(
            "QA08_PL_SCHOOL",
            id(11)
        );

        env.put(
            "QA08_PL_COOPERATION",
            cooperationId
        );

        env.put(
            "QA08_PL_PROPOSAL",
            proposalId
        );

        env.put(
            "E2E_REPORT_FILE",
            "../target/qa08-placement-browser-results.xml"
        );

        builder.redirectErrorStream(true);

        builder.redirectOutput(
            new java.io.File(
                "target/qa08-placement-browser.log"
            )
        );

        Process process = builder.start();

        if (!process.waitFor(
            240,
            TimeUnit.SECONDS
        )) {

            process.destroyForcibly();

            fail("QA08 Placement browser timed out");
        }

        assertEquals(
            0,
            process.exitValue(),
            "See target/qa08-placement-browser.log"
        );

        assertEquals(
            1,
            placementCount()
        );

        String placement = jdbc.queryForObject("""
            SELECT id
            FROM placements
            WHERE proposal_item_id=?
            """,
            String.class,
            proposalId
        );

        databaseState(
            placement,
            "APPROVED",
            2L
        );

        assertEquals(
            1,
            history(
                placement,
                "PENDING_APPROVAL"
            )
        );

        assertEquals(
            1,
            history(
                placement,
                "APPROVED"
            )
        );

        assertEquals(
            1,
            events(
                placement,
                "PlacementApproved"
            )
        );

        assertEquals(
            1,
            summary().get("placed").asInt()
        );
    }
}