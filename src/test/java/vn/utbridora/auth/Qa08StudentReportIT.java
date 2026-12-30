package vn.utbridora.auth;

import java.io.File;
import java.net.http.HttpResponse;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.ApplicationContext;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.convention.TestBean;

import tools.jackson.databind.JsonNode;

@SpringBootTest(
    webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
    properties = {
        "app.bootstrap.admin.email=",
        "app.bootstrap.admin.password=",
        "app.demo.local.enabled=false",
        "app.t5.placement-delivery.enabled=false",
        "app.t5.placement-activation.enabled=false",
        "app.t3.week3.http.enabled=true",
        "app.t3.case-closure-delivery.enabled=false",
        "app.collaboration.enabled=false",
        "app.onboarding.mail.worker-enabled=false",
        "logging.level.org.springframework.jdbc=WARN"
    }
)
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class Qa08StudentReportIT {

    private static final String BASE = "/t3/reports";

    private static final ZoneId ZONE =
            ZoneId.of("Asia/Ho_Chi_Minh");

    @Autowired
    ApplicationContext context;

    @LocalServerPort
    int port;

    @TestBean(methodName = "controlledClock")
    Clock week3Clock;

    static final class ControlledClock extends Clock {

        volatile Instant now = Instant.now();

        @Override
        public ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return Clock.fixed(now, zone);
        }

        @Override
        public Instant instant() {
            return now;
        }
    }

    static Clock controlledClock() {
        return new ControlledClock();
    }

    private T3OperationsIT f;

    private T3OperationsIT.Browser hr;
    private T3OperationsIT.Browser student;
    private T3OperationsIT.Browser mentor;
    private T3OperationsIT.Browser outsider;

    private String caseId;
    private String group;
    private String mentorAssignment;

    private LocalDate week;

    @DynamicPropertySource
    static void database(
            DynamicPropertyRegistry registry
    ) {
        T3OperationsIT.db(registry);
    }

    @BeforeAll
    void initializeFixture() {

        f = new T3OperationsIT();

        context.getAutowireCapableBeanFactory()
                .autowireBean(f);

        f.port = port;

        f.hash();
    }

    @BeforeEach
    void setUp() throws Exception {

        setClock(Instant.now());

        f.fixture();

        caseId = f.readyCase();

        hr = f.login(f.hr, f.hrGrant);

        group = f.group(
                hr,
                f.cohort(hr),
                List.of(f.placement)
        );

        mentorAssignment = f.grant(
                "MENTOR",
                f.mentor.id,
                f.hr.id,
                f.hrGrant,
                null,
                group
        );

        student = f.login(f.student, null);

        mentor = f.login(
                f.mentor,
                mentorAssignment
        );

        outsider = f.login(
                f.otherStudent,
                null
        );

        setClock(
                Instant.now()
                        .plusSeconds(1)
                        .truncatedTo(ChronoUnit.MICROS)
        );

        week = LocalDate.now(ZONE)
                .with(DayOfWeek.MONDAY);
    }

    private void setClock(Instant instant) {

        ((ControlledClock) week3Clock).now =
                instant;
    }

    private String id() {

        return T3OperationsIT.id();
    }

    private String path(String reportId) {

        return BASE + "/" + reportId;
    }

    private JsonNode node(
            HttpResponse<String> response,
            int status
    ) {

        return f.json.readTree(
                f.ok(response, status)
        );
    }

    private Map<String, Object> draft(
            LocalDate weekStart,
            String work
    ) {

        var body = new LinkedHashMap<String, Object>();

        body.put("caseId", caseId);
        body.put("weekStart", weekStart.toString());
        body.put("completedWork", work);
        body.put("difficulties", "QA08 test difficulties");
        body.put("nextPlan", "QA08 next plan");
        body.put("evidenceFileIds", List.of());

        return body;
    }

    private Map<String, Object> edit(
            long version,
            String work
    ) {

        return Map.of(
                "expectedVersion", version,
                "completedWork", work,
                "difficulties", "QA08 updated difficulties",
                "nextPlan", "QA08 updated plan",
                "evidenceFileIds", List.of()
        );
    }

    private JsonNode create(
            LocalDate weekStart,
            String work
    ) throws Exception {

        return node(
                student.call(
                        "POST",
                        BASE,
                        draft(weekStart, work),
                        id(),
                        true
                ),
                201
        );
    }

    private JsonNode create(
            String work
    ) throws Exception {

        return create(week, work);
    }

    private JsonNode get(
            T3OperationsIT.Browser actor,
            String reportId
    ) throws Exception {

        return node(
                actor.call(
                        "GET",
                        path(reportId),
                        null,
                        null,
                        false
                ),
                200
        );
    }

    private JsonNode submit(
            String reportId,
            long version
    ) throws Exception {

        return node(
                student.call(
                        "POST",
                        path(reportId) + "/submit",
                        Map.of("expectedVersion", version),
                        id(),
                        true
                ),
                200
        );
    }

    private JsonNode review(
            String reportId,
            long version,
            String comment
    ) throws Exception {

        return node(
                mentor.call(
                        "POST",
                        path(reportId) + "/reviews",
                        Map.of(
                                "expectedVersion", version,
                                "comment", comment
                        ),
                        id(),
                        true
                ),
                200
        );
    }

    private JsonNode revise(
            String reportId,
            long version
    ) throws Exception {

        return node(
                student.call(
                        "POST",
                        path(reportId) + "/revisions",
                        Map.of(
                                "expectedVersion", version,
                                "reasonCode", "UPDATE_PROGRESS"
                        ),
                        id(),
                        true
                ),
                201
        );
    }

    private JsonNode list(
            T3OperationsIT.Browser actor,
            String query
    ) throws Exception {

        return node(
                actor.call(
                        "GET",
                        BASE + "?caseId=" + caseId + query,
                        null,
                        null,
                        false
                ),
                200
        );
    }

    private long count(
            String table,
            String reportId
    ) {

        return f.jdbc.queryForObject(
                "SELECT COUNT(*) FROM " + table
                        + " WHERE report_id = ?",
                Long.class,
                reportId
        );
    }

    private long rootCount() {

        return f.count(
                "internship_weekly_reports",
                "case_id",
                caseId
        );
    }

    private long auditCount(
            String reportId,
            String action
    ) {

        return f.jdbc.queryForObject(
                """
                SELECT COUNT(*)
                FROM audit_logs
                WHERE resource_id = ?
                  AND action = ?
                """,
                Long.class,
                reportId,
                action
        );
    }

    private String revisionWork(
            String reportId,
            int revisionNo
    ) {

        return f.jdbc.queryForObject(
                """
                SELECT completed_work
                FROM internship_weekly_report_revisions
                WHERE report_id = ?
                  AND revision_no = ?
                """,
                String.class,
                reportId,
                revisionNo
        );
    }

    // SR01: Validate report input and unique week.

    @Test
    void SR01_reportInputBoundariesAndDuplicateWeek()
            throws Exception {

        assertEquals(0L, rootCount());

        var invalidTuesday = student.call(
                "POST",
                BASE,
                draft(
                        week.plusDays(1),
                        "Invalid week"
                ),
                id(),
                true
        );

        assertEquals(
                422,
                invalidTuesday.statusCode()
        );

        var emptyWork = student.call(
                "POST",
                BASE,
                draft(week, "   "),
                id(),
                true
        );

        assertEquals(
                400,
                emptyWork.statusCode()
        );

        var excessiveWork = student.call(
                "POST",
                BASE,
                draft(
                        week,
                        "A".repeat(10001)
                ),
                id(),
                true
        );

        assertEquals(
                400,
                excessiveWork.statusCode()
        );

        assertEquals(0L, rootCount());

        var created = create(
                "A".repeat(10000)
        );

        String reportId =
                created.get("reportId").asString();

        assertEquals(
                "DRAFT",
                created.get("state").asString()
        );

        assertEquals(
                1L,
                created.get("version").asLong()
        );

        var duplicate = student.call(
                "POST",
                BASE,
                draft(
                        week,
                        "Duplicate report"
                ),
                id(),
                true
        );

        assertEquals(
                409,
                duplicate.statusCode()
        );

        assertEquals(1L, rootCount());

        long storedLength = f.jdbc.queryForObject(
                """
                SELECT CHAR_LENGTH(completed_work)
                FROM internship_weekly_report_revisions
                WHERE report_id = ?
                  AND revision_no = 1
                """,
                Long.class,
                reportId
        );

        assertEquals(10000L, storedLength);

        assertEquals(
                1L,
                count(
                        "internship_weekly_report_revisions",
                        reportId
                )
        );

        assertEquals(
                1L,
                auditCount(
                        reportId,
                        "WEEKLY_REPORT_DRAFT_SAVED"
                )
        );
    }

    // SR02: Draft version, submit and retry.

    @Test
    void SR02_staleUpdatesAndSubmitRetryPreserveData()
            throws Exception {

        String reportId = create(
                "Original QA08 report"
        ).get("reportId").asString();

        var updated = node(
                student.call(
                        "PATCH",
                        path(reportId),
                        edit(
                                1L,
                                "Saved QA08 report"
                        ),
                        id(),
                        true
                ),
                200
        );

        assertEquals(
                2L,
                updated.get("version").asLong()
        );

        var stale = student.call(
                "PATCH",
                path(reportId),
                edit(
                        1L,
                        "Invalid stale content"
                ),
                id(),
                true
        );

        assertEquals(
                409,
                stale.statusCode()
        );

        assertEquals(
                "Saved QA08 report",
                revisionWork(reportId, 1)
        );

        String key = id();

        var submitInput =
                Map.of("expectedVersion", 2L);

        var firstSubmission = node(
                student.call(
                        "POST",
                        path(reportId) + "/submit",
                        submitInput,
                        key,
                        true
                ),
                200
        );

        assertEquals(
                "SUBMITTED",
                firstSubmission.get("state").asString()
        );

        var duplicateSubmission = node(
                student.call(
                        "POST",
                        path(reportId) + "/submit",
                        submitInput,
                        key,
                        true
                ),
                200
        );

        assertEquals(
                firstSubmission,
                duplicateSubmission
        );

        var invalidEdit = student.call(
                "PATCH",
                path(reportId),
                edit(
                        3L,
                        "Cannot edit submitted report"
                ),
                id(),
                true
        );

        assertEquals(
                409,
                invalidEdit.statusCode()
        );

        var current = get(
                student,
                reportId
        );

        assertEquals(
                3L,
                current.get("version").asLong()
        );

        assertEquals(
                "SUBMITTED",
                current.get("state").asString()
        );

        assertEquals(
                "Saved QA08 report",
                revisionWork(reportId, 1)
        );

        assertEquals(
                1L,
                count(
                        "internship_weekly_report_revisions",
                        reportId
                )
        );

        assertEquals(
                2L,
                auditCount(
                        reportId,
                        "WEEKLY_REPORT_DRAFT_SAVED"
                )
        );

        assertEquals(
                1L,
                auditCount(
                        reportId,
                        "WEEKLY_REPORT_SUBMITTED"
                )
        );
    }

    // SR03: Deadline boundary T-1, T, T+1.

    @Test
    void SR03_deadlineBoundaryUsesActualControlledClock()
            throws Exception {

        var created = create(
                "QA08 report deadline"
        );

        String reportId =
                created.get("reportId").asString();

        Instant expectedDue = week
                .plusDays(8)
                .atTime(23, 59, 59)
                .atZone(ZONE)
                .toInstant();

        assertEquals(
                expectedDue,
                Instant.parse(
                        created.get("dueAt").asString()
                )
        );

        // T-1: One second before deadline.

        setClock(expectedDue.minusSeconds(1));

        var before = submit(
                reportId,
                1L
        );

        assertFalse(
                before.get("lateFlag").asBoolean()
        );

        assertEquals(
                expectedDue.minusSeconds(1),
                Instant.parse(
                        before.get("submittedAt").asString()
                )
        );

        revise(reportId, 2L);

        // T: Exactly at deadline.

        setClock(expectedDue);

        var exact = submit(
                reportId,
                3L
        );

        assertFalse(
                exact.get("lateFlag").asBoolean()
        );

        assertEquals(
                expectedDue,
                Instant.parse(
                        exact.get("submittedAt").asString()
                )
        );

        revise(reportId, 4L);

        // T+1: One second after deadline.

        setClock(expectedDue.plusSeconds(1));

        var after = submit(
                reportId,
                5L
        );

        assertTrue(
                after.get("lateFlag").asBoolean()
        );

        assertEquals(
                expectedDue.plusSeconds(1),
                Instant.parse(
                        after.get("submittedAt").asString()
                )
        );

        assertEquals(
                3L,
                count(
                        "internship_weekly_report_revisions",
                        reportId
                )
        );

        var stored = f.jdbc.queryForList(
                """
                SELECT revision_no,
                       CASE WHEN late_flag = TRUE
                            THEN 1 ELSE 0 END AS late_value
                FROM internship_weekly_report_revisions
                WHERE report_id = ?
                ORDER BY revision_no
                """,
                reportId
        );

        assertEquals(3, stored.size());

        assertEquals(
                0,
                ((Number) stored.get(0)
                        .get("late_value")).intValue()
        );

        assertEquals(
                0,
                ((Number) stored.get(1)
                        .get("late_value")).intValue()
        );

        assertEquals(
                1,
                ((Number) stored.get(2)
                        .get("late_value")).intValue()
        );

        var reloaded = get(
                student,
                reportId
        );

        assertEquals(
                3,
                reloaded.get("revisionNo").asInt()
        );

        assertTrue(
                reloaded.get("lateFlag").asBoolean()
        );

        assertEquals(
                expectedDue.plusSeconds(1),
                Instant.parse(
                        reloaded.get("submittedAt").asString()
                )
        );

        assertEquals(
                3L,
                auditCount(
                        reportId,
                        "WEEKLY_REPORT_SUBMITTED"
                )
        );
    }

    // SR04: Pagination and current revision status.

    @Test
    void SR04_reportPaginationAndStateFilter()
            throws Exception {

        String newest = create(
                week,
                "QA08 newest report"
        ).get("reportId").asString();

        String middle = create(
                week.minusWeeks(1),
                "QA08 submitted report"
        ).get("reportId").asString();

        String oldest = create(
                week.minusWeeks(2),
                "QA08 reviewed report"
        ).get("reportId").asString();

        submit(middle, 1L);

        submit(oldest, 1L);

        review(
                oldest,
                2L,
                "QA08 reviewed feedback"
        );

        var page0 = list(
                student,
                "&page=0&size=1"
        );

        var page1 = list(
                student,
                "&page=1&size=1"
        );

        var page2 = list(
                student,
                "&page=2&size=1"
        );

        assertEquals(
                3L,
                page0.get("totalElements").asLong()
        );

        assertEquals(
                3,
                page0.get("totalPages").asInt()
        );

        assertEquals(
                newest,
                page0.get("content")
                        .get(0)
                        .get("reportId")
                        .asString()
        );

        assertEquals(
                middle,
                page1.get("content")
                        .get(0)
                        .get("reportId")
                        .asString()
        );

        assertEquals(
                oldest,
                page2.get("content")
                        .get(0)
                        .get("reportId")
                        .asString()
        );

        var reviewed = list(
                student,
                "&state=REVIEWED"
        );

        assertEquals(
                1L,
                reviewed.get("totalElements").asLong()
        );

        var submitted = list(
                student,
                "&state=SUBMITTED"
        );

        assertEquals(
                1L,
                submitted.get("totalElements").asLong()
        );

        assertEquals(
                middle,
                submitted.get("content")
                        .get(0)
                        .get("reportId")
                        .asString()
        );

        // A new draft must change the current state,
        // but it must not delete the reviewed history.

        revise(oldest, 3L);

        var drafts = list(
                student,
                "&state=DRAFT"
        );

        assertEquals(
                2L,
                drafts.get("totalElements").asLong()
        );

        var noCurrentReviewed = list(
                student,
                "&state=REVIEWED"
        );

        assertEquals(
                0L,
                noCurrentReviewed.get("totalElements")
                        .asLong()
        );

        assertEquals(
                1L,
                count(
                        "internship_weekly_report_reviews",
                        oldest
                )
        );

        assertEquals(3L, rootCount());
    }

    // SR05: Preserve each report and review version.

    @Test
    void SR05_reviewHistoryRemainsImmutableAcrossRevisions()
            throws Exception {

        String reportId = create(
                "QA08 first version"
        ).get("reportId").asString();

        submit(reportId, 1L);

        review(
                reportId,
                2L,
                "QA08 first mentor feedback"
        );

        var revision = revise(
                reportId,
                3L
        );

        assertEquals(
                2,
                revision.get("revisionNo").asInt()
        );

        assertEquals(
                "DRAFT",
                revision.get("state").asString()
        );

        node(
                student.call(
                        "PATCH",
                        path(reportId),
                        edit(
                                4L,
                                "QA08 second version"
                        ),
                        id(),
                        true
                ),
                200
        );

        submit(reportId, 5L);

        review(
                reportId,
                6L,
                "QA08 second mentor feedback"
        );

        var old = node(
                student.call(
                        "GET",
                        path(reportId) + "?revisionNo=1",
                        null,
                        null,
                        false
                ),
                200
        );

        assertEquals(
                "REVIEWED",
                old.get("state").asString()
        );

        assertEquals(
                "QA08 first version",
                old.get("completedWork").asString()
        );

        var current = get(
                student,
                reportId
        );

        assertEquals(
                7L,
                current.get("version").asLong()
        );

        assertEquals(
                2,
                current.get("revisionNo").asInt()
        );

        assertEquals(
                "QA08 second version",
                current.get("completedWork").asString()
        );

        var firstReview = node(
                student.call(
                        "GET",
                        path(reportId)
                                + "/reviews?revisionNo=1",
                        null,
                        null,
                        false
                ),
                200
        );

        var secondReview = node(
                student.call(
                        "GET",
                        path(reportId)
                                + "/reviews?revisionNo=2",
                        null,
                        null,
                        false
                ),
                200
        );

        assertEquals(
                "QA08 first mentor feedback",
                firstReview.get("comment").asString()
        );

        assertEquals(
                "QA08 second mentor feedback",
                secondReview.get("comment").asString()
        );

        assertEquals(
                f.mentor.id,
                firstReview.get("reviewerUserId")
                        .asString()
        );

        assertEquals(
                f.mentor.id,
                secondReview.get("reviewerUserId")
                        .asString()
        );

        assertEquals(
                "QA08 first version",
                revisionWork(reportId, 1)
        );

        assertEquals(
                "QA08 second version",
                revisionWork(reportId, 2)
        );

        assertEquals(
                2L,
                count(
                        "internship_weekly_report_revisions",
                        reportId
                )
        );

        assertEquals(
                2L,
                count(
                        "internship_weekly_report_reviews",
                        reportId
                )
        );
    }

    // SR06: Real roles and revoked access.

    @Test
    void SR06_unauthorizedAndRevokedUsersCannotMutateReport()
            throws Exception {

        String reportId = create(
                "QA08 protected report"
        ).get("reportId").asString();

        submit(reportId, 1L);

        assertEquals(
                404,
                outsider.call(
                        "GET",
                        path(reportId),
                        null,
                        null,
                        false
                ).statusCode()
        );

        assertEquals(
                404,
                outsider.call(
                        "PATCH",
                        path(reportId),
                        edit(
                                2L,
                                "Unauthorized change"
                        ),
                        id(),
                        true
                ).statusCode()
        );

        assertEquals(
                404,
                hr.call(
                        "POST",
                        path(reportId) + "/reviews",
                        Map.of(
                                "expectedVersion", 2L,
                                "comment", "Unauthorized HR review"
                        ),
                        id(),
                        true
                ).statusCode()
        );

        assertEquals(
                0L,
                count(
                        "internship_weekly_report_reviews",
                        reportId
                )
        );

        String key = id();

        var input = Map.of(
                "expectedVersion", 2L,
                "comment", "QA08 authorized mentor feedback"
        );

        node(
                mentor.call(
                        "POST",
                        path(reportId) + "/reviews",
                        input,
                        key,
                        true
                ),
                200
        );

        // Synthetic revocation in the isolated database.

        assertEquals(
                1,
                f.jdbc.update(
                        """
                        UPDATE internship_context_assignments
                        SET active = false,
                            version = version + 1
                        WHERE id = ?
                        """,
                        f.hrGrant
                )
        );

        var revokedReplay = mentor.call(
                "POST",
                path(reportId) + "/reviews",
                input,
                key,
                true
        );

        assertEquals(
                403,
                revokedReplay.statusCode()
        );

        assertEquals(
                1L,
                count(
                        "internship_weekly_report_reviews",
                        reportId
                )
        );

        assertEquals(
                1L,
                auditCount(
                        reportId,
                        "WEEKLY_REPORT_REVIEWED"
                )
        );

        assertEquals(
                "QA08 protected report",
                revisionWork(reportId, 1)
        );

        var current = get(
                student,
                reportId
        );

        assertEquals(
                "REVIEWED",
                current.get("state").asString()
        );

        assertEquals(
                3L,
                current.get("version").asLong()
        );
    }

    // SR07: Real browser draft save and submission.

    @Test
    @EnabledIfSystemProperty(
            named = "frontend.e2e",
            matches = "true"
    )
    void SR07_browserSavesAndSubmitsActualReport()
            throws Exception {

        String reportId = create(
                "QA08 browser initial draft"
        ).get("reportId").asString();

        boolean windows = System.getProperty("os.name")
                .toLowerCase(Locale.ROOT)
                .contains("win");

        var builder = windows
                ? new ProcessBuilder(
                        "cmd.exe",
                        "/c",
                        "npx.cmd playwright test "
                        + "tests/qa08-student-report-runtime.spec.ts"
                )
                : new ProcessBuilder(
                        "npx",
                        "playwright",
                        "test",
                        "tests/qa08-student-report-runtime.spec.ts"
                );

        builder.directory(
                new File("web-demo")
        );

        var config = Map.of(
                "email", f.student.email,
                "password", f.password,
                "caseId", caseId,
                "reportId", reportId
        );

        var env = builder.environment();

        env.put(
                "API_PROXY_TARGET",
                "http://localhost:" + port
        );

        env.put(
                "E2E_PORT",
                "5199"
        );

        env.put(
                "E2E_REPORT_FILE",
                "../target/qa08-sr-browser-results.xml"
        );

        env.put(
                "QA08_SR_CONFIG",
                f.json.writeValueAsString(config)
        );

        Files.createDirectories(
                Path.of("target")
        );

        builder.redirectErrorStream(true);

        builder.redirectOutput(
                new File(
                        "target/qa08-sr-browser.log"
                )
        );

        var process = builder.start();

        try {

            assertTrue(
                    process.waitFor(
                            300,
                            TimeUnit.SECONDS
                    ),
                    "QA08 student report browser timeout"
            );

            assertEquals(
                    0,
                    process.exitValue(),
                    "See target/qa08-sr-browser.log"
            );

            var report = get(
                    student,
                    reportId
            );

            assertEquals(
                    "SUBMITTED",
                    report.get("state").asString()
            );

            assertEquals(
                    3L,
                    report.get("version").asLong()
            );

            assertEquals(
                    "QA08 browser report saved",
                    revisionWork(reportId, 1)
            );

            assertEquals(
                    "QA08 browser report saved",
                    report.get("completedWork").asString()
            );

            assertEquals(
                    1L,
                    count(
                            "internship_weekly_report_revisions",
                            reportId
                    )
            );

            assertEquals(
                    1L,
                    auditCount(
                            reportId,
                            "WEEKLY_REPORT_SUBMITTED"
                    )
            );

        } finally {

            if (process.isAlive()) {

                process.descendants()
                        .forEach(
                                p -> p.destroyForcibly()
                        );

                process.destroyForcibly();
            }
        }
    }
}