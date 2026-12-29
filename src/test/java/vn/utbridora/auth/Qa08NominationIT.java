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
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assertions.fail;
import org.junit.jupiter.api.BeforeAll;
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
import vn.utbridora.auth.modules.cooperation.domain.DemandModels.DemandInput;
import vn.utbridora.auth.modules.student.api.StudentProfileDtos;
import vn.utbridora.auth.modules.student.application.StudentEligibilityService;
import vn.utbridora.auth.modules.student.application.StudentProfileService;
import static vn.utbridora.auth.operations.WorkflowValues.JSON;

@SpringBootTest(
    webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
    properties = {
        "app.demo.local.enabled=true",
        "DEMO_PASSWORD=Qa08-Nomination-Test-Password-123",
        "app.bootstrap.admin.email=admin@example.test",
        "app.bootstrap.admin.password=Qa08-Nomination-Admin-456",
        "app.t5.placement-delivery.enabled=false"
    }
)
@ActiveProfiles("local")
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class Qa08NominationIT {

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
    StudentProfileService profiles;

    @Autowired
    StudentEligibilityService eligibility;

    private static final String PASSWORD =
        "Qa08-Nomination-Test-Password-123";

    private DemandInput base;

    private record Scope(
        String demandId,
        String cooperationId,
        long demandVersion,
        long criteriaVersion,
        long cooperationVersion,
        String runId,
        int quantity
    ) {}

    private static String id(int number) {

        return "00000000-0000-4000-8000-"
            + String.format("%012d", number);
    }

    private static String key() {

        return UUID.randomUUID().toString();
    }

    private Authentication as(int number) {

        Authentication auth = core.currentSubject(
            id(number)
        ).orElseThrow();

        SecurityContextHolder.getContext()
            .setAuthentication(auth);

        return auth;
    }

    @AfterEach
    void clearContext() {

        SecurityContextHolder.clearContext();
    }

    // ==========================================
    // FIXTURE: PREPARE REAL APPLICATION DATA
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
                        "student:preference:school:review",
                        "student_profile:school:read"
                    ),
                    List.of(
                        "displayName",
                        "studentCode"
                    ),
                    Instant.now().minusSeconds(60),
                    Instant.now().plusSeconds(86400),
                    "DEMO-QA08-NOMINATION"
                )
            );

            base = demands.list(
                as(4),
                id(12),
                null,
                null,
                false,
                0,
                25
            ).content().getFirst().data();

            // Create three additional synthetic students.

            createStudent(8);
            createStudent(9);
            createStudent(10);

            // Student 6: MATCH and eligible.

            long version = profiles.read(
                as(6), id(21)
            ).profileVersion();

            saveProfile(6, version);

            // Student 8: MATCH and eligible.

            saveProfile(8, 0L);

            // Student 9: no profile / MISSING_DATA.

            // Student 10: MATCH but not school-approved.

            saveProfile(10, 0L);

            setEligibility(6, true, 3, "100");
            setEligibility(8, true, 3, "110");

        } finally {

            SecurityContextHolder.clearContext();
        }
    }

    private void createStudent(int number) {

        String studentId = id(number);

        String email =
            "qa08-nm-" + number + "@example.test";

        String name =
            "QA08 Nomination Student " + number;

        String roster = key();

        jdbc.update("""
            INSERT INTO users(
                id,email,password_hash,
                display_name,status,
                created_at,updated_at
            )
            SELECT ?,?,password_hash,?,
                   'ACTIVE',
                   UTC_TIMESTAMP(6),UTC_TIMESTAMP(6)
            FROM users
            WHERE id=?
            """,
            studentId,
            email,
            name,
            id(6)
        );

        jdbc.update("""
            INSERT INTO memberships(
                id,user_id,organization_id,
                role,created_at
            )
            VALUES(
                UUID(),?,?,
                'STUDENT',UTC_TIMESTAMP(6)
            )
            """,
            studentId,
            id(11)
        );

        jdbc.update("""
            INSERT INTO student_rosters(
                id,school_org_id,
                student_code,user_id,
                full_name,email,
                major_code,term_code,created_at
            )
            VALUES(
                ?,?,?,?,?,?,
                'SE','DEMO-WEEK1',
                UTC_TIMESTAMP(6)
            )
            """,
            roster,
            id(11),
            "QA08-NM-" + number,
            studentId,
            name,
            email
        );

        jdbc.update("""
            INSERT INTO student_term_eligibilities(
                id,student_roster_id,
                term_code,user_id,
                school_org_id,term_id,
                school_approved,created_at
            )
            VALUES(
                UUID(),?,
                'DEMO-WEEK1',?,
                ?,?,false,
                UTC_TIMESTAMP(6)
            )
            """,
            roster,
            studentId,
            id(11),
            id(21)
        );
    }

    private void saveProfile(
        int student,
        long version
    ) {

        var required = base.required();

        var skills = required.skills()
            .stream()
            .map(skill ->
                new StudentProfileDtos.CanonicalSkillInput(
                    skill.skillCode(),
                    5,
                    BigDecimal.TEN,
                    null
                )
            ).toList();

        var range = required.dateRange();

        var input =
            new StudentProfileDtos.ProfileInput(
                version,
                id(21),
                "SE",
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
                List.of(),
                List.of(),
                List.of(),
                List.of(),
                null,
                null
            );

        profiles.save(
            as(student),
            key(),
            JSON.writeValueAsString(input)
        );
    }

    private void setEligibility(
        int student,
        boolean approved,
        int year,
        String credits
    ) {

        var current = eligibility.academicRecord(
            as(2),
            id(11),
            id(student),
            id(21)
        );

        eligibility.decide(
            as(2),
            key(),
            new StudentEligibilityService.EligibilityDecision(
                id(student),
                id(21),
                current.eligibility().version(),
                approved,
                "ACADEMIC_DATA_CONFIRMED",
                "QA08-NOMINATION-ELIGIBILITY",
                new StudentEligibilityService.AcademicProgressInput(
                    year,
                    new BigDecimal(credits)
                )
            )
        );
    }

    // ==========================================
    // CREATE INDEPENDENT DEMAND FOR EACH TEST
    // ==========================================

    private Scope createScope(int quantity)
        throws Exception {

        var input = new DemandInput(
            base.schoolOrgId(),
            base.termId(),
            "QA08 Nomination " + key(),
            quantity,
            base.description(),
            base.location(),
            base.benefits(),
            base.deadline(),
            base.required(),
            base.preferred(),
            base.academicCatalogVersion(),
            base.taxonomyVersion()
        );

        // Real demand creation.

        var draft = demands.create(
            as(4),
            id(12),
            key(),
            input
        );

        // Real submission.

        var sent = cooperations.submitWithCooperation(
            as(4),
            id(12),
            key(),
            new CooperationService.Submit(
                draft.demandId(),
                draft.version()
            )
        );

        // Real school approval.

        var approved = cooperations.decide(
            as(2),
            id(11),
            sent.cooperation().cooperationId(),
            key(),
            new CooperationService.Decision(
                sent.cooperation().version(),
                "APPROVE",
                null,
                "QA08-NOMINATION-APPROVED",
                List.of()
            )
        );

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
                d.demandId().equals(draft.demandId())
            )
            .findFirst()
            .orElseThrow();

        Session reviewer = school();

        var evaluated = expect(
            reviewer.call(
                "POST",
                "/matching/evaluate",
                Map.of(
                    "demandId", current.demandId(),
                    "expectedDemandVersion",
                    current.version(),
                    "expectedCriteriaVersion",
                    current.criteriaVersion()
                ),
                key()
            ),
            200
        );

        assertEquals(
            3,
            evaluated.get("summary")
                .get("matched").asInt()
        );

        String run = evaluated.get("summary")
            .get("run")
            .get("matchRunId").asString();

        return new Scope(
            current.demandId(),
            approved.cooperationId(),
            current.version(),
            current.criteriaVersion(),
            approved.version(),
            run,
            quantity
        );
    }

    // ==========================================
    // REAL HTTP CLIENT
    // ==========================================

    private class Session {

        final HttpClient client = HttpClient.newBuilder()
            .cookieHandler(
                new CookieManager(
                    null,
                    CookiePolicy.ACCEPT_ALL
                )
            )
            .build();

        String csrf;
        String organization;

        HttpResponse<String> call(
            String method,
            String path,
            Object data,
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

            if (csrf != null) {

                request.header(
                    "X-CSRF-TOKEN",
                    csrf
                );
            }

            if (organization != null) {

                request.header(
                    "X-Organization-Id",
                    organization
                );
            }

            if (operationKey != null) {

                request.header(
                    "Idempotency-Key",
                    operationKey
                );
            }

            var body = data == null
                ? HttpRequest.BodyPublishers.noBody()
                : HttpRequest.BodyPublishers.ofString(
                    JSON.writeValueAsString(data)
                );

            return client.send(
                request.method(method, body).build(),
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
        String code
    ) {

        var body = expect(
            response,
            status
        );

        assertEquals(
            code,
            body.get("errorCode").asString()
        );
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

    private Session school() throws Exception {

        return login(
            "school@example.test",
            id(11)
        );
    }

    private String nominationPath(Scope s) {

        return "/matching/runs/"
            + s.runId()
            + "/nominate";
    }

    private String cooperationPath(Scope s) {

        return "/school/cooperations/"
            + s.cooperationId();
    }

    private Map<String, Object> nomination(
        Scope s,
        List<String> students,
        Long batchVersion
    ) {

        Map<String, Object> body =
            new LinkedHashMap<>();

        body.put(
            "studentUserIds",
            students
        );

        body.put(
            "expectedDemandVersion",
            s.demandVersion()
        );

        body.put(
            "expectedCriteriaVersion",
            s.criteriaVersion()
        );

        body.put(
            "expectedCooperationVersion",
            s.cooperationVersion()
        );

        body.put(
            "expectedBatchVersion",
            batchVersion
        );

        return body;
    }

    private JsonNode candidates(
        Session reviewer,
        Scope s
    ) throws Exception {

        return expect(
            reviewer.call(
                "GET",
                cooperationPath(s)
                    + "/nomination-candidates?matchRunId="
                    + s.runId()
                    + "&overallStatus=MATCH",
                null,
                null
            ),
            200
        );
    }

    private JsonNode candidate(
        JsonNode response,
        int student
    ) {

        for (JsonNode row :
            response.get("candidates").get("content")) {

            if (id(student).equals(
                row.get("match")
                    .get("studentUserId")
                    .asString()
            )) {

                return row;
            }
        }

        throw new AssertionError(
            "Candidate not found: " + student
        );
    }

    private JsonNode capacity(
        Session reviewer,
        Scope s
    ) throws Exception {

        return expect(
            reviewer.call(
                "GET",
                cooperationPath(s) + "/capacity",
                null,
                null
            ),
            200
        );
    }

    // ==========================================
    // DATABASE ASSERTIONS
    // ==========================================

    private int countBatches(Scope s) {

        return jdbc.queryForObject("""
            SELECT COUNT(*)
            FROM proposal_batches
            WHERE cooperation_id=?
            """,
            Integer.class,
            s.cooperationId()
        );
    }

    private int countItems(Scope s) {

        return jdbc.queryForObject("""
            SELECT COUNT(*)
            FROM proposal_items i
            JOIN proposal_batches b
              ON b.id=i.batch_id
            WHERE b.cooperation_id=?
            """,
            Integer.class,
            s.cooperationId()
        );
    }

    private void assertEmpty(Scope s) {

        assertEquals(0, countBatches(s));
        assertEquals(0, countItems(s));
    }

    private void assertReserved(
        Scope s,
        int student,
        long batchVersion
    ) {

        assertEquals(1, countBatches(s));
        assertEquals(1, countItems(s));

        assertEquals(
            batchVersion,
            jdbc.queryForObject("""
                SELECT version
                FROM proposal_batches
                WHERE cooperation_id=?
                """,
                Long.class,
                s.cooperationId()
            )
        );

        var item = jdbc.queryForMap("""
            SELECT
                i.state,
                i.version,
                i.student_user_id,
                i.invitation_id,
                i.share_id,
                i.placement_id,
                i.profile_snapshot_id,
                i.reservation_until
            FROM proposal_items i
            JOIN proposal_batches b
              ON b.id=i.batch_id
            WHERE b.cooperation_id=?
            """,
            s.cooperationId()
        );

        assertEquals(
            "RESERVED",
            item.get("state")
        );

        assertEquals(
            id(student),
            item.get("student_user_id")
        );

        assertEquals(
            1L,
            ((Number)item.get("version")).longValue()
        );

        assertNotNull(
            item.get("reservation_until")
        );

        assertNotNull(
            item.get("profile_snapshot_id")
        );

        // Nomination does not create invitation or share.

        assertNull(item.get("invitation_id"));
        assertNull(item.get("share_id"));
        assertNull(item.get("placement_id"));

        assertEquals(
            0,
            jdbc.queryForObject("""
                SELECT COUNT(*)
                FROM profile_shares p
                JOIN proposal_items i
                  ON i.id=p.proposal_item_id
                JOIN proposal_batches b
                  ON b.id=i.batch_id
                WHERE b.cooperation_id=?
                """,
                Integer.class,
                s.cooperationId()
            )
        );
    }

    // ==========================================
    // NM01 - SUCCESSFUL NOMINATION
    // ==========================================

    @Test
    void NM01_eligibleStudentIsReserved()
        throws Exception {

        Scope s = createScope(3);

        Session reviewer = school();

        var list = candidates(
            reviewer,
            s
        );

        assertTrue(
            candidate(list, 6)
                .get("selectable").asBoolean()
        );

        assertTrue(
            candidate(list, 8)
                .get("selectable").asBoolean()
        );

        var pending = candidate(
            list,
            10
        );

        assertFalse(
            pending.get("selectable").asBoolean()
        );

        assertEquals(
            "SCHOOL_APPROVAL_REQUIRED",
            pending.get("reasonCode").asString()
        );

        var result = expect(
            reviewer.call(
                "POST",
                nominationPath(s),
                nomination(
                    s,
                    List.of(id(6)),
                    null
                ),
                key()
            ),
            201
        );

        assertEquals(
            1,
            result.get("items").size()
        );

        assertEquals(
            "RESERVED",
            result.get("items").get(0)
                .get("state").asString()
        );

        assertReserved(s, 6, 1L);

        var after = capacity(
            reviewer,
            s
        );

        assertEquals(
            1,
            after.get("activeReservations").asInt()
        );

        assertEquals(
            2,
            after.get("openForNomination").asInt()
        );

        assertEquals(
            0,
            after.get("placedCount").asInt()
        );
    }

    // ==========================================
    // NM02 - INVALID STUDENTS AND AUTHORIZATION
    // ==========================================

    @Test
    void NM02_rejectsInvalidNominationWithoutWriting()
        throws Exception {

        Scope s = createScope(3);

        Session reviewer = school();

        // Student 9: MISSING_DATA.

        reject(
            reviewer.call(
                "POST",
                nominationPath(s),
                nomination(
                    s,
                    List.of(id(9)),
                    null
                ),
                key()
            ),
            422,
            "CANDIDATE_NOT_MATCH"
        );

        // Student 10: school approval is missing.

        reject(
            reviewer.call(
                "POST",
                nominationPath(s),
                nomination(
                    s,
                    List.of(id(10)),
                    null
                ),
                key()
            ),
            422,
            "SCHOOL_APPROVAL_REQUIRED"
        );

        // Duplicate student ID inside one request.

        reject(
            reviewer.call(
                "POST",
                nominationPath(s),
                nomination(
                    s,
                    List.of(id(6), id(6)),
                    null
                ),
                key()
            ),
            400,
            "SCHEMA_VALIDATION"
        );

        // Enterprise cannot nominate on behalf of school.

        Session enterprise = login(
            "hr@example.test",
            id(12)
        );

        reject(
            enterprise.call(
                "POST",
                nominationPath(s),
                nomination(
                    s,
                    List.of(id(6)),
                    null
                ),
                key()
            ),
            404,
            "RESOURCE_NOT_FOUND"
        );

        assertEmpty(s);

        assertEquals(
            3,
            capacity(reviewer, s)
                .get("openForNomination").asInt()
        );
    }

    // ==========================================
    // NM03 - REPLAY AND DUPLICATE PROTECTION
    // ==========================================

    @Test
    void NM03_idempotencyAndBatchVersionConflict()
        throws Exception {

        Scope s = createScope(3);

        Session reviewer = school();

        String operationKey = key();

        var body = nomination(
            s,
            List.of(id(6)),
            null
        );

        var first = expect(
            reviewer.call(
                "POST",
                nominationPath(s),
                body,
                operationKey
            ),
            201
        );

        var replay = expect(
            reviewer.call(
                "POST",
                nominationPath(s),
                body,
                operationKey
            ),
            201
        );

        assertEquals(first, replay);

        assertReserved(s, 6, 1L);

        // Existing batch requires current version.

        reject(
            reviewer.call(
                "POST",
                nominationPath(s),
                nomination(
                    s,
                    List.of(id(8)),
                    2L
                ),
                key()
            ),
            409,
            "VERSION_CONFLICT"
        );

        // Duplicate nomination with correct batch version.

        reject(
            reviewer.call(
                "POST",
                nominationPath(s),
                nomination(
                    s,
                    List.of(id(6)),
                    1L
                ),
                key()
            ),
            409,
            "PROPOSAL_ALREADY_EXISTS"
        );

        var existing = candidate(
            candidates(reviewer, s),
            6
        );

        assertFalse(
            existing.get("selectable").asBoolean()
        );

        assertEquals(
            "PROPOSAL_ALREADY_EXISTS",
            existing.get("reasonCode").asString()
        );

        // Failed requests must not advance batch version.

        assertReserved(s, 6, 1L);
    }

    // ==========================================
    // NM04 - CAPACITY AND TRANSACTION ROLLBACK
    // ==========================================

    @Test
    void NM04_capacityOverflowDoesNotCreatePartialData()
        throws Exception {

        Scope s = createScope(1);

        Session reviewer = school();

        // Two students for one available slot.

        reject(
            reviewer.call(
                "POST",
                nominationPath(s),
                nomination(
                    s,
                    List.of(id(6), id(8)),
                    null
                ),
                key()
            ),
            409,
            "CAPACITY_EXCEEDED"
        );

        // No partially created batch or proposal item.

        assertEmpty(s);

        expect(
            reviewer.call(
                "POST",
                nominationPath(s),
                nomination(
                    s,
                    List.of(id(6)),
                    null
                ),
                key()
            ),
            201
        );

        assertReserved(s, 6, 1L);

        // Capacity is now full.

        reject(
            reviewer.call(
                "POST",
                nominationPath(s),
                nomination(
                    s,
                    List.of(id(8)),
                    1L
                ),
                key()
            ),
            409,
            "CAPACITY_EXCEEDED"
        );

        assertReserved(s, 6, 1L);

        var result = capacity(reviewer, s);

        assertEquals(
            1,
            result.get("activeReservations").asInt()
        );

        assertEquals(
            0,
            result.get("openForNomination").asInt()
        );
    }

    // ==========================================
    // NM05 - STALE MATCHING SNAPSHOT
    // ==========================================

    @Test
    void NM05_academicChangeRequiresMatchingAgain()
        throws Exception {

        Scope s = createScope(3);

        Session reviewer = school();

        // Incorrect demand version.

        var staleDemand = nomination(
            s,
            List.of(id(6)),
            null
        );

        staleDemand.put(
            "expectedDemandVersion",
            s.demandVersion() + 1
        );

        reject(
            reviewer.call(
                "POST",
                nominationPath(s),
                staleDemand,
                key()
            ),
            409,
            "MATCH_RUN_STALE"
        );

        // Change academic facts after Matching.

        var academic = eligibility.academicRecord(
            as(2),
            id(11),
            id(6),
            id(21)
        );

        int currentYear =
            academic.academicProgress().studyYear();

        int nextYear =
            currentYear == 3 ? 4 : 3;

        setEligibility(
            6,
            true,
            nextYear,
            "120"
        );

        reject(
            reviewer.call(
                "POST",
                nominationPath(s),
                nomination(
                    s,
                    List.of(id(6)),
                    null
                ),
                key()
            ),
            409,
            "PROFILE_STALE"
        );

        assertEmpty(s);

        // Run real Matching again.

        var evaluated = expect(
            reviewer.call(
                "POST",
                "/matching/evaluate",
                Map.of(
                    "demandId", s.demandId(),
                    "expectedDemandVersion",
                    s.demandVersion(),
                    "expectedCriteriaVersion",
                    s.criteriaVersion()
                ),
                key()
            ),
            200
        );

        String newRun = evaluated.get("summary")
            .get("run")
            .get("matchRunId").asString();

        assertNotEquals(
            s.runId(),
            newRun
        );

        var updated = new Scope(
            s.demandId(),
            s.cooperationId(),
            s.demandVersion(),
            s.criteriaVersion(),
            s.cooperationVersion(),
            newRun,
            s.quantity()
        );

        expect(
            reviewer.call(
                "POST",
                nominationPath(updated),
                nomination(
                    updated,
                    List.of(id(6)),
                    null
                ),
                key()
            ),
            201
        );

        assertReserved(updated, 6, 1L);

        assertEquals(
            newRun,
            jdbc.queryForObject("""
                SELECT i.match_run_id
                FROM proposal_items i
                JOIN proposal_batches b
                  ON b.id=i.batch_id
                WHERE b.cooperation_id=?
                """,
                String.class,
                s.cooperationId()
            )
        );
    }

    // ==========================================
    // NM06 - REAL UI -> API -> DATABASE
    // ==========================================

    @Test
    @EnabledIfSystemProperty(
        named = "frontend.e2e",
        matches = "true"
    )
    void NM06_browserCreatesRealNomination()
        throws Exception {

        Scope s = createScope(3);

        assertEmpty(s);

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
                + "tests/qa08-nomination-live.spec.ts"
            )
            : new ProcessBuilder(
                "npx",
                "playwright",
                "test",
                "tests/qa08-nomination-live.spec.ts"
            );

        builder.directory(
            new java.io.File("web-demo")
        );

        var env = builder.environment();

        env.put(
            "API_PROXY_TARGET",
            "http://127.0.0.1:" + port
        );

        env.put("QA08_NM_LIVE", "true");

        env.put(
            "QA08_NM_EMAIL",
            "school@example.test"
        );

        env.put(
            "QA08_NM_PASSWORD",
            PASSWORD
        );

        env.put(
            "QA08_NM_COOPERATION",
            s.cooperationId()
        );

        env.put(
            "QA08_NM_DEMAND",
            s.demandId()
        );

        env.put(
            "QA08_NM_STUDENT",
            id(6)
        );

        env.put(
            "E2E_REPORT_FILE",
            "../target/qa08-nomination-browser-results.xml"
        );

        builder.redirectErrorStream(true);

        builder.redirectOutput(
            new java.io.File(
                "target/qa08-nomination-browser.log"
            )
        );

        Process process = builder.start();

        if (!process.waitFor(
            240,
            TimeUnit.SECONDS
        )) {

            process.destroyForcibly();

            fail("QA08 nomination browser timed out");
        }

        assertEquals(
            0,
            process.exitValue(),
            "See target/qa08-nomination-browser.log"
        );

        // Verify actual database after browser action.

        assertReserved(s, 6, 1L);

        var after = capacity(
            school(),
            s
        );

        assertEquals(
            1,
            after.get("activeReservations").asInt()
        );

        assertEquals(
            2,
            after.get("openForNomination").asInt()
        );
    }
}