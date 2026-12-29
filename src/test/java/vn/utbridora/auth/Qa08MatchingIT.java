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
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.AfterEach;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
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
import vn.utbridora.auth.modules.cooperation.domain.DemandModels.DemandDto;
import vn.utbridora.auth.modules.student.api.StudentProfileDtos;
import vn.utbridora.auth.modules.student.application.StudentEligibilityService;
import vn.utbridora.auth.modules.student.application.StudentProfileService;
import static vn.utbridora.auth.operations.WorkflowValues.JSON;

@SpringBootTest(
    webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
    properties = {
        "app.demo.local.enabled=true",
        "DEMO_PASSWORD=Qa08-Matching-Test-Password-123",
        "app.bootstrap.admin.email=admin@example.test",
        "app.bootstrap.admin.password=Qa08-Matching-Admin-Password-456",
        "app.t5.placement-delivery.enabled=false"
    }
)
@ActiveProfiles("local")
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class Qa08MatchingIT {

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
    CooperationService cooperations;

    @Autowired
    DemandService demands;

    @Autowired
    StudentProfileService profiles;

    @Autowired
    StudentEligibilityService eligibility;

    private static final String PASSWORD =
        "Qa08-Matching-Test-Password-123";

    private static final String MATCHING =
        "/matching";

    private static final String SCHOOL_MATCHING =
        "/school/matching";

    private DemandDto demand;

    private String cooperationId;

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

    @AfterEach
    void clearContext() {

        SecurityContextHolder.clearContext();
    }

    // ==================================================
    // REAL APPLICATION FIXTURE
    // ==================================================

    @BeforeAll
    void setup() {

        try {

            String adminId = jdbc.queryForObject("""
                SELECT id
                FROM users
                WHERE email='admin@example.test'
                """, String.class
            );

            var admin = core.currentSubject(
                adminId
            ).orElseThrow();

            SecurityContextHolder.getContext()
                .setAuthentication(admin);

            // Grant the correct school permissions.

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
                    "DEMO-QA08-MATCHING"
                )
            );

            String demandId = jdbc.queryForObject("""
                SELECT id
                FROM demands
                WHERE enterprise_org_id=?
                  AND school_org_id=?
                LIMIT 1
                """,
                String.class,
                id(12), id(11)
            );

            // Real cooperation submission.

            var sent = cooperations.submitWithCooperation(
                as(4),
                id(12),
                key(),
                new CooperationService.Submit(
                    demandId, 1L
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
                    "QA08-MATCHING-APPROVED",
                    List.of()
                )
            );

            cooperationId = approved.cooperationId();

            demand = demands.list(
                as(4),
                id(12),
                null,
                null,
                false,
                0,
                25
            ).content().stream()
                .filter(d ->
                    d.demandId().equals(demandId)
                )
                .findFirst()
                .orElseThrow();

            // Prepare synthetic students.
            // Only seed identity, roster and eligibility prerequisites.

            createStudent(8, "SE");
            createStudent(9, "SE");
            createStudent(10, "AI");

            // Student 6: matching profile.

            var original = profiles.read(
                as(6), id(21)
            );

            saveProfile(
                6,
                original.profileVersion(),
                "SE"
            );

            // Student 8: matching profile.

            saveProfile(8, 0L, "SE");

            // Student 9: intentionally has no profile.

            // Student 10: wrong major.

            saveProfile(10, 0L, "AI");

            // School-confirmed academic data.

            setAcademic(6, 3, "100");
            setAcademic(8, 2, "40");

        } finally {

            SecurityContextHolder.clearContext();
        }
    }

    private void createStudent(
        int number,
        String major
    ) {

        String studentId = id(number);

        String email =
            "qa08-mt-" + number + "@example.test";

        String studentName =
            "QA08 Matching Student " + number;

        String rosterId = key();

        jdbc.update("""
            INSERT INTO users(
                id, email, password_hash,
                display_name, status,
                created_at, updated_at
            )
            SELECT
                ?, ?, password_hash, ?,
                'ACTIVE',
                UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)
            FROM users
            WHERE id=?
            """,
            studentId,
            email,
            studentName,
            id(6)
        );

        jdbc.update("""
            INSERT INTO memberships(
                id, user_id, organization_id,
                role, created_at
            )
            VALUES(
                UUID(), ?, ?, 'STUDENT',
                UTC_TIMESTAMP(6)
            )
            """,
            studentId, id(11)
        );

        jdbc.update("""
            INSERT INTO student_rosters(
                id, school_org_id,
                student_code, user_id,
                full_name, email,
                major_code, term_code,
                created_at
            )
            VALUES(
                ?, ?, ?, ?, ?, ?,
                ?, 'DEMO-WEEK1',
                UTC_TIMESTAMP(6)
            )
            """,
            rosterId,
            id(11),
            "QA08-MT-" + number,
            studentId,
            studentName,
            email,
            major
        );

        jdbc.update("""
            INSERT INTO student_term_eligibilities(
                id, student_roster_id,
                term_code, user_id,
                school_org_id, term_id,
                school_approved, created_at
            )
            VALUES(
                UUID(), ?,
                'DEMO-WEEK1', ?,
                ?, ?, false,
                UTC_TIMESTAMP(6)
            )
            """,
            rosterId,
            studentId,
            id(11),
            id(21)
        );
    }

    private void saveProfile(
        int student,
        long version,
        String major
    ) {

        var required = demand.data().required();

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
                major,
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

    private void setAcademic(
        int student,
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
                true,
                "ACADEMIC_DATA_CONFIRMED",
                "QA08-ACADEMIC-TEST",
                new StudentEligibilityService.AcademicProgressInput(
                    year,
                    new BigDecimal(credits)
                )
            )
        );
    }

    // ==================================================
    // REAL HTTP AND SESSION HELPERS
    // ==================================================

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

    private Session school() throws Exception {

        return login(
            "school@example.test",
            id(11)
        );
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

    private void rejected(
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

    private Map<String, Object> request() {

        Map<String, Object> body =
            new LinkedHashMap<>();

        body.put(
            "demandId",
            demand.demandId()
        );

        body.put(
            "expectedDemandVersion",
            demand.version()
        );

        body.put(
            "expectedCriteriaVersion",
            demand.criteriaVersion()
        );

        return body;
    }

    private JsonNode evaluate(
        Session session,
        String operationKey
    ) throws Exception {

        return expect(
            session.call(
                "POST",
                MATCHING + "/evaluate",
                request(),
                operationKey
            ),
            200
        );
    }

    private String runId(JsonNode response) {

        return response.get("summary")
            .get("run")
            .get("matchRunId")
            .asString();
    }

    private int countRuns() {

        return jdbc.queryForObject("""
            SELECT COUNT(*)
            FROM match_runs
            WHERE demand_id=?
            """,
            Integer.class,
            demand.demandId()
        );
    }

    private int countSnapshots() {

        return jdbc.queryForObject("""
            SELECT COUNT(*)
            FROM student_snapshot_sets
            WHERE school_org_id=?
              AND term_id=?
            """,
            Integer.class,
            id(11),
            id(21)
        );
    }

    private void databaseResult(
        String run,
        int student,
        String expected
    ) {

        assertEquals(
            expected,
            jdbc.queryForObject("""
                SELECT overall_status
                FROM match_results
                WHERE run_id=?
                  AND student_user_id=?
                """,
                String.class,
                run,
                id(student)
            )
        );
    }

    private void verifyAutomaticResults(String run) {

        databaseResult(run, 6, "MATCH");
        databaseResult(run, 8, "MATCH");
        databaseResult(run, 9, "MISSING_DATA");
        databaseResult(run, 10, "NOT_MATCH");

        assertEquals(
            4,
            jdbc.queryForObject("""
                SELECT COUNT(*)
                FROM match_results
                WHERE run_id=?
                """,
                Integer.class,
                run
            )
        );

        assertEquals(
            0,
            jdbc.queryForObject("""
                SELECT COUNT(*)
                FROM match_results
                WHERE run_id=?
                  AND overall_status<>'MATCH'
                  AND fit_score IS NOT NULL
                """,
                Integer.class,
                run
            )
        );
    }

    // ==================================================
    // MT01 - AUTOMATIC CLASSIFICATION
    // ==================================================

    @Test
    void MT01_classifiesRealStudentProfiles()
        throws Exception {

        JsonNode result = evaluate(
            school(),
            key()
        );

        assertEquals(
            "SCHOOL",
            result.get("audience").asString()
        );

        JsonNode summary = result.get("summary");

        assertEquals(
            2,
            summary.get("matched").asInt()
        );

        assertEquals(
            1,
            summary.get("missingData").asInt()
        );

        assertEquals(
            1,
            summary.get("notMatched").asInt()
        );

        assertEquals(
            "COMPLETED",
            summary.get("run")
                .get("state").asString()
        );

        String run = runId(result);

        verifyAutomaticResults(run);

        String dataset = summary.get("run")
            .get("datasetSnapshotId")
            .asString();

        assertEquals(
            4,
            jdbc.queryForObject("""
                SELECT COUNT(*)
                FROM student_profile_snapshots
                WHERE dataset_id=?
                """,
                Integer.class,
                dataset
            )
        );
    }

    // ==================================================
    // MT02 - ACADEMIC BOUNDARIES
    // ==================================================

    @Test
    void MT02_academicConditionsChangeClassification()
        throws Exception {

        Session reviewer = school();

        var body = request();

        body.put(
            "academicCriteria",
            Map.of(
                "minStudyYear", 3,
                "maxStudyYear", 4,
                "minAccumulatedCredits",
                new BigDecimal("90")
            )
        );

        JsonNode response = expect(
            reviewer.call(
                "POST",
                SCHOOL_MATCHING + "/evaluate",
                body,
                key()
            ),
            200
        );

        String run = runId(response);

        var summary = response.get("summary");

        assertEquals(
            1,
            summary.get("matched").asInt()
        );

        assertEquals(
            1,
            summary.get("missingData").asInt()
        );

        assertEquals(
            2,
            summary.get("notMatched").asInt()
        );

        databaseResult(run, 6, "MATCH");
        databaseResult(run, 8, "NOT_MATCH");
        databaseResult(run, 9, "MISSING_DATA");
        databaseResult(run, 10, "NOT_MATCH");

        int before = countRuns();

        body.put(
            "academicCriteria",
            Map.of(
                "minStudyYear", 5,
                "maxStudyYear", 3,
                "minAccumulatedCredits", 90
            )
        );

        rejected(
            reviewer.call(
                "POST",
                SCHOOL_MATCHING + "/evaluate",
                body,
                key()
            ),
            400,
            "SCHEMA_VALIDATION"
        );

        assertEquals(
            before,
            countRuns()
        );
    }

    // ==================================================
    // MT03 - IDEMPOTENCY AND STALE VERSION
    // ==================================================

    @Test
    void MT03_replayAndStaleVersionDoNotDuplicateData()
        throws Exception {

        Session reviewer = school();

        int beforeRuns = countRuns();
        int beforeSnapshots = countSnapshots();

        String operationKey = key();

        var first = evaluate(
            reviewer,
            operationKey
        );

        var replay = evaluate(
            reviewer,
            operationKey
        );

        assertEquals(
            first,
            replay
        );

        assertEquals(
            beforeRuns + 1,
            countRuns()
        );

        assertEquals(
            beforeSnapshots + 1,
            countSnapshots()
        );

        var stale = request();

        stale.put(
            "expectedDemandVersion",
            demand.version() + 1
        );

        rejected(
            reviewer.call(
                "POST",
                MATCHING + "/evaluate",
                stale,
                operationKey
            ),
            409,
            "IDEMPOTENCY_KEY_REUSED"
        );

        rejected(
            reviewer.call(
                "POST",
                MATCHING + "/evaluate",
                stale,
                key()
            ),
            409,
            "CRITERIA_STALE"
        );

        assertEquals(
            beforeRuns + 1,
            countRuns()
        );

        assertEquals(
            beforeSnapshots + 1,
            countSnapshots()
        );

        verifyAutomaticResults(
            runId(first)
        );
    }

    // ==================================================
    // MT04 - REAL PAGINATION
    // ==================================================

    @Test
    void MT04_paginationDoesNotDuplicateStudents()
        throws Exception {

        Session reviewer = school();

        String run = runId(
            evaluate(reviewer, key())
        );

        String path = MATCHING
            + "/runs/" + run
            + "/details?overallStatus=MATCH";

        JsonNode first = expect(
            reviewer.call(
                "GET",
                path + "&page=0&size=1",
                null,
                null
            ),
            200
        ).get("results");

        JsonNode second = expect(
            reviewer.call(
                "GET",
                path + "&page=1&size=1",
                null,
                null
            ),
            200
        ).get("results");

        assertEquals(
            2,
            first.get("totalElements").asInt()
        );

        assertEquals(
            2,
            second.get("totalPages").asInt()
        );

        String firstStudent = first.get("content")
            .get(0)
            .get("studentUserId")
            .asString();

        String secondStudent = second.get("content")
            .get(0)
            .get("studentUserId")
            .asString();

        assertNotEquals(
            firstStudent,
            secondStudent
        );

        assertEquals(
            Set.of(id(6), id(8)),
            Set.of(firstStudent, secondStudent)
        );

        var emptyPage = expect(
            reviewer.call(
                "GET",
                path + "&page=2&size=1",
                null,
                null
            ),
            200
        );

        assertEquals(
            0,
            emptyPage.get("results")
                .get("content").size()
        );

        verifyAutomaticResults(run);
    }

    // ==================================================
    // MT05 - AUTHORIZATION AND INVALID QUERY
    // ==================================================

    @Test
    void MT05_protectsSchoolOnlyMatchingDetails()
        throws Exception {

        Session reviewer = school();

        String run = runId(
            evaluate(reviewer, key())
        );

        String path = MATCHING
            + "/runs/" + run
            + "/details?overallStatus=MATCH";

        Session enterprise = login(
            "hr@example.test",
            id(12)
        );

        Session student = login(
            "student@example.test",
            id(11)
        );

        rejected(
            enterprise.call(
                "GET", path, null, null
            ),
            403,
            "ACCESS_DENIED"
        );

        rejected(
            student.call(
                "GET", path, null, null
            ),
            403,
            "ACCESS_DENIED"
        );

        rejected(
            reviewer.call(
                "GET",
                path + "&page=-1&size=1",
                null,
                null
            ),
            400,
            "INVALID_PAGINATION"
        );

        rejected(
            reviewer.call(
                "GET",
                path + "&page=0&size=101",
                null,
                null
            ),
            400,
            "INVALID_PAGINATION"
        );

        reviewer.organization = id(12);

        rejected(
            reviewer.call(
                "GET",
                SCHOOL_MATCHING
                + "/runs/" + run
                + "/candidates?overallStatus=MATCH",
                null,
                null
            ),
            404,
            "RESOURCE_NOT_FOUND"
        );

        verifyAutomaticResults(run);
    }

    // ==================================================
    // MT06 - REAL BROWSER -> API -> DATABASE
    // ==================================================

    @Test
    @EnabledIfSystemProperty(
        named = "frontend.e2e",
        matches = "true"
    )
    void MT06_browserMatchingAgreesWithDatabase()
        throws Exception {

        Files.createDirectories(
            Path.of("target")
        );

        Set<String> before = new HashSet<>(
            jdbc.queryForList(
                """
                SELECT id
                FROM match_runs
                WHERE demand_id=?
                """,
                String.class,
                demand.demandId()
            )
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
                + "tests/qa08-matching-live.spec.ts"
            )
            : new ProcessBuilder(
                "npx",
                "playwright",
                "test",
                "tests/qa08-matching-live.spec.ts"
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
            "QA08_MT_LIVE",
            "true"
        );

        env.put(
            "QA08_MT_EMAIL",
            "school@example.test"
        );

        env.put(
            "QA08_MT_PASSWORD",
            PASSWORD
        );

        env.put(
            "QA08_MT_DEMAND",
            demand.demandId()
        );

        env.put(
            "QA08_MT_COOPERATION",
            cooperationId
        );

        env.put(
            "E2E_REPORT_FILE",
            "../target/qa08-matching-browser-results.xml"
        );

        builder.redirectErrorStream(true);

        builder.redirectOutput(
            new java.io.File(
                "target/qa08-matching-browser.log"
            )
        );

        Process process = builder.start();

        if (!process.waitFor(
            240,
            TimeUnit.SECONDS
        )) {

            process.destroyForcibly();

            fail("QA08 Matching browser timed out");
        }

        assertEquals(
            0,
            process.exitValue(),
            "See target/qa08-matching-browser.log"
        );

        Set<String> after = new HashSet<>(
            jdbc.queryForList(
                """
                SELECT id
                FROM match_runs
                WHERE demand_id=?
                """,
                String.class,
                demand.demandId()
            )
        );

        after.removeAll(before);

        assertEquals(
            1,
            after.size(),
            "UI must create exactly one matching run"
        );

        String run = after.iterator().next();

        verifyAutomaticResults(run);
    }
}