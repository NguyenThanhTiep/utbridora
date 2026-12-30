package vn.utbridora.auth;

import java.io.File;
import java.time.*;
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.*;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.ApplicationContext;
import org.springframework.test.context.*;
import org.springframework.test.context.bean.override.convention.TestBean;

import tools.jackson.databind.JsonNode;

import vn.utbridora.auth.files.FileScanService;
import vn.utbridora.auth.files.FileScanWorker;
import vn.utbridora.auth.files.FileScanner;
import vn.utbridora.auth.files.FileStorage;
import vn.utbridora.auth.support.QuietSql;

import static org.junit.jupiter.api.Assertions.*;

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
        "app.notification-center.enabled=false",
        "app.files.scan.enabled=false",
        "app.onboarding.mail.worker-enabled=false"
    }
)
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class Qa08TaskSubmissionIT {

    private static final String TITLE = "QA08 Task Submission";

    @Autowired
    ApplicationContext context;

    @Autowired
    FileScanService scans;

    @Autowired
    FileStorage storage;

    @Autowired
    FileScanner scanner;

    @LocalServerPort
    int port;

    @TestBean(methodName = "controlledClock")
    Clock submissionClock;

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

    private T3OperationsIT.Browser student;
    private T3OperationsIT.Browser mentor;
    private T3OperationsIT.Browser hr;
    private T3OperationsIT.Browser outsider;

    private String caseId;
    private String cohort;
    private String group;
    private String mentorGrant;

    record TaskInfo(
        String taskId,
        String assignmentId
    ) {}

    @DynamicPropertySource
    static void database(DynamicPropertyRegistry registry) {
        T3OperationsIT.db(registry);
    }

    @BeforeAll
    void initialize() {

        QuietSql.apply();

        f = new T3OperationsIT();

        context.getAutowireCapableBeanFactory()
                .autowireBean(f);

        f.port = port;
        f.hash();
    }

    @BeforeEach
    void fixture() throws Exception {

        f.fixture();
        f.schoolCapabilities();

        caseId = f.readyCase();

        hr = f.login(f.hr, f.hrGrant);

        cohort = f.cohort(hr);

        group = f.group(
            hr,
            cohort,
            List.of(f.placement)
        );

        mentorGrant = f.grant(
            "MENTOR",
            f.mentor.id,
            f.hr.id,
            f.hrGrant,
            null,
            group
        );

        mentor = f.login(
            f.mentor,
            mentorGrant
        );

        student = f.login(
            f.student,
            null
        );

        outsider = f.login(
            f.otherStudent,
            null
        );

        setClock(
            Instant.now().truncatedTo(ChronoUnit.MICROS)
        );
    }

    private void setClock(Instant value) {
        ((ControlledClock) submissionClock).now = value;
    }

    private String id() {
        return T3OperationsIT.id();
    }

    private JsonNode call(
        T3OperationsIT.Browser actor,
        String method,
        String path,
        Object body,
        String key,
        boolean csrf,
        int expectedStatus
    ) throws Exception {

        return f.json.readTree(
            f.ok(
                actor.call(
                    method,
                    path,
                    body,
                    key,
                    csrf
                ),
                expectedStatus
            )
        );
    }

    private JsonNode get(
        T3OperationsIT.Browser actor,
        String path
    ) throws Exception {

        return call(
            actor,
            "GET",
            path,
            null,
            null,
            false,
            200
        );
    }

    private JsonNode post(
        T3OperationsIT.Browser actor,
        String path,
        Object body,
        int status
    ) throws Exception {

        return call(
            actor,
            "POST",
            path,
            body,
            id(),
            true,
            status
        );
    }

    private long number(
        String sql,
        Object... args
    ) {

        return Objects.requireNonNull(
            f.jdbc.queryForObject(
                sql,
                Long.class,
                args
            )
        );
    }

    private Map<String, Object> taskBody(
        Instant due,
        boolean lateAllowed
    ) {

        return new HashMap<>(
            Map.of(
                "groupId", group,
                "title", TITLE,
                "description", "Synthetic QA08 task evidence",
                "dueAt", due.toString(),
                "priority", "NORMAL",
                "caseIds", List.of(caseId),
                "lateAllowed", lateAllowed
            )
        );
    }

    private TaskInfo createTask(
        Instant due,
        boolean lateAllowed
    ) throws Exception {

        var result = post(
            mentor,
            "/t3/tasks",
            taskBody(due, lateAllowed),
            201
        );

        assertEquals(
            1,
            result.get("assignments").size()
        );

        return new TaskInfo(
            result.get("taskId").asString(),
            result.get("assignments")
                  .get(0)
                  .get("assignmentId")
                  .asString()
        );
    }

    private TaskInfo createTask() throws Exception {

        return createTask(
            Instant.now()
                   .plusSeconds(86400)
                   .truncatedTo(ChronoUnit.SECONDS),
            false
        );
    }

    private String submissionPath(TaskInfo task) {

        return "/t3/assignments/"
            + task.assignmentId()
            + "/submissions";
    }

    private String reviewPath(String submissionId) {

        return "/t3/submissions/"
            + submissionId
            + "/reviews";
    }

    private long assignmentVersion(TaskInfo task) {

        return number(
            """
            SELECT version
            FROM internship_task_assignments
            WHERE id=?
            """,
            task.assignmentId()
        );
    }

    private String assignmentState(TaskInfo task) {

        return f.jdbc.queryForObject(
            """
            SELECT state
            FROM internship_task_assignments
            WHERE id=?
            """,
            String.class,
            task.assignmentId()
        );
    }

    private Map<String, Object> assignmentSnapshot(
        TaskInfo task
    ) {

        return f.jdbc.queryForMap(
            """
            SELECT state, version, current_submission_id
            FROM internship_task_assignments
            WHERE id=?
            """,
            task.assignmentId()
        );
    }

    private long submissions(TaskInfo task) {

        return number(
            """
            SELECT COUNT(*)
            FROM internship_submissions
            WHERE assignment_id=?
            """,
            task.assignmentId()
        );
    }

    private JsonNode start(
        TaskInfo task,
        long version
    ) throws Exception {

        return call(
            student,
            "PATCH",
            "/t3/assignments/"
                + task.assignmentId()
                + "/status",
            Map.of(
                "expectedVersion", version,
                "state", "IN_PROGRESS"
            ),
            id(),
            true,
            200
        );
    }

    private Map<String, Object> submissionBody(
        long version,
        String url
    ) {

        var body = new LinkedHashMap<String, Object>();

        body.put("expectedAssignmentVersion", version);
        body.put("fileIds", List.of());
        body.put("url", url);
        body.put("note", "QA08 synthetic submission");

        return body;
    }

    private JsonNode submit(
        TaskInfo task,
        long version,
        String url
    ) throws Exception {

        return post(
            student,
            submissionPath(task),
            submissionBody(version, url),
            201
        );
    }

    private Map<String, Object> reviewBody(
        long version,
        String verdict,
        String comment
    ) {

        return Map.of(
            "expectedAssignmentVersion", version,
            "verdict", verdict,
            "comment", comment
        );
    }

    private void assertState(
        TaskInfo task,
        String state,
        long version
    ) {

        assertEquals(
            state,
            assignmentState(task)
        );

        assertEquals(
            version,
            assignmentVersion(task)
        );
    }

    // TS01: Real task creation and idempotency.

    @Test
    void TS01_createTaskAndPreventDuplicateAssignment()
            throws Exception {

        var body = taskBody(
            Instant.now()
                   .plusSeconds(86400)
                   .truncatedTo(ChronoUnit.SECONDS),
            false
        );

        String key = id();

        var first = call(
            mentor,
            "POST",
            "/t3/tasks",
            body,
            key,
            true,
            201
        );

        var assignment =
            first.get("assignments").get(0);

        var task = new TaskInfo(
            first.get("taskId").asString(),
            assignment.get("assignmentId").asString()
        );

        assertEquals(
            f.student.id,
            assignment.get("studentUserId").asString()
        );

        assertEquals(
            caseId,
            assignment.get("caseId").asString()
        );

        assertState(task, "NEW", 1L);

        var replay = call(
            mentor,
            "POST",
            "/t3/tasks",
            body,
            key,
            true,
            201
        );

        assertEquals(first, replay);

        assertEquals(
            1L,
            number(
                """
                SELECT COUNT(*)
                FROM internship_tasks
                WHERE group_id=?
                """,
                group
            )
        );

        assertEquals(
            1L,
            number(
                """
                SELECT COUNT(*)
                FROM internship_task_assignments
                WHERE task_id=?
                """,
                task.taskId()
            )
        );

        assertEquals(
            1L,
            number(
                """
                SELECT COUNT(*)
                FROM audit_logs
                WHERE action='TASK_ASSIGNED'
                  AND resource_id=?
                  AND result='SUCCESS'
                """,
                task.assignmentId()
            )
        );

        var visible = get(
            student,
            "/t3/tasks/" + task.taskId()
        );

        assertEquals(
            task.taskId(),
            visible.get("taskId").asString()
        );
    }

    // TS02: Invalid task input and unauthorized actor.

    @Test
    void TS02_invalidTaskCreationDoesNotWriteDatabase()
            throws Exception {

        var body = taskBody(
            Instant.now().plusSeconds(86400),
            false
        );

        post(
            hr,
            "/t3/tasks",
            body,
            403
        );

        var duplicate = new HashMap<>(body);

        duplicate.put(
            "caseIds",
            List.of(caseId, caseId)
        );

        post(
            mentor,
            "/t3/tasks",
            duplicate,
            400
        );

        var empty = new HashMap<>(body);

        empty.put(
            "caseIds",
            List.of()
        );

        post(
            mentor,
            "/t3/tasks",
            empty,
            400
        );

        assertEquals(
            0L,
            number(
                """
                SELECT COUNT(*)
                FROM internship_tasks
                WHERE group_id=?
                """,
                group
            )
        );
    }

    // TS03: Start, submit, replay and stale version.

    @Test
    void TS03_studentStartsAndSubmitsExactlyOnce()
            throws Exception {

        var task = createTask();

        assertState(task, "NEW", 1L);

        start(task, 1L);

        assertState(task, "IN_PROGRESS", 2L);

        var body = submissionBody(
            2L,
            "https://example.test/qa08/v1"
        );

        String key = id();

        var first = call(
            student,
            "POST",
            submissionPath(task),
            body,
            key,
            true,
            201
        );

        String submissionId =
            first.get("submissionId").asString();

        assertEquals(
            1,
            first.get("versionNo").asInt()
        );

        assertFalse(
            first.get("lateFlag").asBoolean()
        );

        assertState(task, "SUBMITTED", 3L);

        var afterSubmit =
            assignmentSnapshot(task);

        assertEquals(
            submissionId,
            afterSubmit.get("current_submission_id")
        );

        var replay = call(
            student,
            "POST",
            submissionPath(task),
            body,
            key,
            true,
            201
        );

        assertEquals(first, replay);

        var conflict = post(
            student,
            submissionPath(task),
            body,
            409
        );

        assertEquals(
            "VERSION_CONFLICT",
            conflict.get("errorCode").asString()
        );

        assertEquals(
            afterSubmit,
            assignmentSnapshot(task)
        );

        assertEquals(1L, submissions(task));
    }

    // TS04: Real server-clock seam at T-1, T and T+1.

    @Test
    void TS04_deadlineBoundaryAndLatePolicy()
            throws Exception {

        Instant due = Instant.now()
                .plusSeconds(600)
                .truncatedTo(ChronoUnit.SECONDS);

        for (long offset : List.of(-1L, 0L, 1L)) {

            var task = createTask(
                due,
                false
            );

            start(task, 1L);

            setClock(due.plusSeconds(offset));

            if (offset <= 0L) {

                var result = submit(
                    task,
                    2L,
                    "https://example.test/qa08/deadline"
                );

                assertFalse(
                    result.get("lateFlag").asBoolean()
                );

                assertEquals(1L, submissions(task));

                assertState(
                    task,
                    "SUBMITTED",
                    3L
                );

            } else {

                var before =
                    assignmentSnapshot(task);

                var late = post(
                    student,
                    submissionPath(task),
                    submissionBody(
                        2L,
                        "https://example.test/qa08/late"
                    ),
                    422
                );

                assertEquals(
                    "SUBMISSION_LATE",
                    late.get("errorCode").asString()
                );

                assertEquals(
                    before,
                    assignmentSnapshot(task)
                );

                assertEquals(
                    0L,
                    submissions(task)
                );
            }
        }

        var allowed = createTask(due, true);

        start(allowed, 1L);

        setClock(due.plusSeconds(1));

        var result = submit(
            allowed,
            2L,
            "https://example.test/qa08/allowed-late"
        );

        assertTrue(
            result.get("lateFlag").asBoolean()
        );

        assertState(
            allowed,
            "SUBMITTED",
            3L
        );

        assertEquals(
            1L,
            number(
                """
                SELECT COUNT(*)
                FROM internship_submissions
                WHERE assignment_id=?
                  AND late_flag=true
                """,
                allowed.assignmentId()
            )
        );
    }

    // TS05: Invalid URL and unknown file reference.

    @Test
    void TS05_invalidArtifactsCannotCreateSubmission()
            throws Exception {

        var task = createTask();

        start(task, 1L);

        var before = assignmentSnapshot(task);

        for (String url : List.of(
            "http://example.test/insecure",
            "https://user@example.test/private"
        )) {

            var result = post(
                student,
                submissionPath(task),
                submissionBody(2L, url),
                400
            );

            assertEquals(
                "SCHEMA_VALIDATION",
                result.get("errorCode").asString()
            );
        }

        var missingFile = submissionBody(
            2L,
            null
        );

        missingFile.put(
            "fileIds",
            List.of(id())
        );

        post(
            student,
            submissionPath(task),
            missingFile,
            404
        );

        assertEquals(
            before,
            assignmentSnapshot(task)
        );

        assertEquals(0L, submissions(task));

        submit(
            task,
            2L,
            "https://example.test/qa08/valid"
        );

        assertEquals(1L, submissions(task));
    }

    // TS06: Review, revise and preserve immutable v1/v2.

    @Test
    void TS06_revisionHistoryKeepsBothVersions()
            throws Exception {

        var task = createTask();

        start(task, 1L);

        var first = submit(
            task,
            2L,
            "https://example.test/qa08/revision-v1"
        );

        String firstId =
            first.get("submissionId").asString();

        post(
            mentor,
            reviewPath(firstId),
            reviewBody(
                3L,
                "REQUEST_REVISION",
                "QA08 revise version one"
            ),
            201
        );

        assertState(
            task,
            "REVISION_REQUIRED",
            4L
        );

        start(task, 4L);

        assertState(
            task,
            "IN_PROGRESS",
            5L
        );

        var second = submit(
            task,
            5L,
            "https://example.test/qa08/revision-v2"
        );

        String secondId =
            second.get("submissionId").asString();

        assertEquals(
            2,
            second.get("versionNo").asInt()
        );

        assertNotEquals(firstId, secondId);

        var before = assignmentSnapshot(task);

        var stale = post(
            mentor,
            reviewPath(firstId),
            reviewBody(
                6L,
                "ACCEPT",
                "Old submission"
            ),
            409
        );

        assertEquals(
            "STALE_SUBMISSION",
            stale.get("errorCode").asString()
        );

        assertEquals(
            before,
            assignmentSnapshot(task)
        );

        post(
            mentor,
            reviewPath(secondId),
            reviewBody(
                6L,
                "ACCEPT",
                "QA08 accepted version two"
            ),
            201
        );

        assertState(
            task,
            "COMPLETED",
            7L
        );

        var history = get(
            student,
            submissionPath(task)
        ).get("content");

        assertEquals(2, history.size());
        assertEquals(second, history.get(0));
        assertEquals(first, history.get(1));

        assertEquals(
            "REQUEST_REVISION",
            get(student, reviewPath(firstId))
                .get("verdict").asString()
        );

        assertEquals(
            "ACCEPT",
            get(student, reviewPath(secondId))
                .get("verdict").asString()
        );

        assertEquals(
            2L,
            number(
                """
                SELECT COUNT(*)
                FROM internship_submission_reviews r
                JOIN internship_submissions s
                  ON s.id=r.submission_id
                WHERE s.assignment_id=?
                """,
                task.assignmentId()
            )
        );

        assertEquals(
            "https://example.test/qa08/revision-v1",
            f.jdbc.queryForObject(
                """
                SELECT url
                FROM internship_submissions
                WHERE id=?
                """,
                String.class,
                firstId
            )
        );
    }

    // TS07: Ownership, CSRF and review authorization.

    @Test
    void TS07_unauthorizedActorCannotMutateSubmission()
            throws Exception {

        var task = createTask();

        start(task, 1L);

        var before = assignmentSnapshot(task);

        var body = submissionBody(
            2L,
            "https://example.test/qa08/security"
        );

        post(
            outsider,
            submissionPath(task),
            body,
            404
        );

        call(
            student,
            "POST",
            submissionPath(task),
            body,
            id(),
            false,
            403
        );

        assertEquals(
            before,
            assignmentSnapshot(task)
        );

        assertEquals(0L, submissions(task));

        var result = submit(
            task,
            2L,
            "https://example.test/qa08/security"
        );

        String submissionId =
            result.get("submissionId").asString();

        var submitted = assignmentSnapshot(task);

        call(
            outsider,
            "GET",
            submissionPath(task),
            null,
            null,
            false,
            404
        );

        var review = reviewBody(
            3L,
            "ACCEPT",
            "Unauthorized review"
        );

        post(
            hr,
            reviewPath(submissionId),
            review,
            403
        );

        post(
            student,
            reviewPath(submissionId),
            review,
            403
        );

        assertEquals(
            submitted,
            assignmentSnapshot(task)
        );

        assertEquals(
            0L,
            number(
                """
                SELECT COUNT(*)
                FROM internship_submission_reviews
                WHERE submission_id=?
                """,
                submissionId
            )
        );
    }

    // TS08: Actual browser + PDF + ClamAV + MySQL.

    @Test
    @EnabledIfSystemProperty(
        named = "frontend.e2e",
        matches = "true"
    )
    void TS08_realBrowserUploadsAndAcceptsCleanPdf()
            throws Exception {

        var task = createTask();

        start(task, 1L);

        var config = new LinkedHashMap<String, String>();

        config.put("password", f.password);
        config.put("studentEmail", f.student.email);
        config.put("mentorEmail", f.mentor.email);
        config.put("mentorContext", mentorGrant);
        config.put("cohortId", cohort);
        config.put("groupId", group);
        config.put("assignmentId", task.assignmentId());
        config.put("title", TITLE);

        boolean windows = System
                .getProperty("os.name")
                .toLowerCase(Locale.ROOT)
                .contains("win");

        var builder = windows

            ? new ProcessBuilder(
                "cmd.exe",
                "/c",
                "npx.cmd playwright test tests/qa08-task-submission-runtime.spec.ts"
            )

            : new ProcessBuilder(
                "npx",
                "playwright",
                "test",
                "tests/qa08-task-submission-runtime.spec.ts"
            );

        builder.directory(
            new File("web-demo")
        );

        var env = builder.environment();

        env.put(
            "API_PROXY_TARGET",
            "http://localhost:" + port
        );

        env.put("E2E_PORT", "5197");

        env.put(
            "E2E_REPORT_FILE",
            "../target/qa08-ts-browser-results.xml"
        );

        env.put(
            "QA08_TS_CONFIG",
            f.json.writeValueAsString(config)
        );

        builder.redirectErrorStream(true);

        builder.redirectOutput(
            new File("target/qa08-ts-browser.log")
        );

        Process process = builder.start();

        long deadline = System.nanoTime()
            + TimeUnit.MINUTES.toNanos(5);

        try (
            var worker =
                new FileScanWorker(scans, storage, scanner)
        ) {

            while (
                process.isAlive()
                && System.nanoTime() < deadline
            ) {

                worker.runOne();
                Thread.sleep(150);
            }

            assertFalse(
                process.isAlive(),
                "Browser exceeded timeout"
            );

            assertEquals(
                0,
                process.exitValue(),
                "See target/qa08-ts-browser.log"
            );

        } finally {

            if (process.isAlive()) {

                process.descendants().forEach(
                    ProcessHandle::destroyForcibly
                );

                process.destroyForcibly();
            }
        }

        assertState(
            task,
            "COMPLETED",
            4L
        );

        assertEquals(1L, submissions(task));

        String submissionId =
            f.jdbc.queryForObject(
                """
                SELECT id
                FROM internship_submissions
                WHERE assignment_id=?
                """,
                String.class,
                task.assignmentId()
            );

        assertNotNull(submissionId);

        assertNull(
            f.jdbc.queryForObject(
                """
                SELECT url
                FROM internship_submissions
                WHERE id=?
                """,
                String.class,
                submissionId
            )
        );

        assertEquals(
            1L,
            number(
                """
                SELECT COUNT(*)
                FROM internship_submission_files
                WHERE submission_id=?
                """,
                submissionId
            )
        );

        assertEquals(
            "ACCEPT",
            f.jdbc.queryForObject(
                """
                SELECT verdict
                FROM internship_submission_reviews
                WHERE submission_id=?
                """,
                String.class,
                submissionId
            )
        );
    }
}