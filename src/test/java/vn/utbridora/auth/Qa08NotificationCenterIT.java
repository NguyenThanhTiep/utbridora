package vn.utbridora.auth;

import java.io.File;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.*;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.ApplicationContext;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import tools.jackson.databind.JsonNode;

import vn.utbridora.auth.notifications.NotificationProjection;
import vn.utbridora.auth.support.QuietSql;
import vn.utbridora.auth.user.Role;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(
    webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
    properties = {
        "app.bootstrap.admin.email=",
        "app.bootstrap.admin.password=",
        "app.t5.placement-delivery.enabled=false",
        "app.t5.placement-activation.enabled=false",
        "app.t3.week3.http.enabled=true",
        "app.t3.case-closure-delivery.enabled=false",
        "app.collaboration.enabled=true",
        "app.meetings.enabled=true",
        "app.screening.enabled=true",
        "app.freelance.enabled=true",
        "app.notification-center.enabled=true",
        "app.notification-center.worker-enabled=false",
        "app.notification-center.mail-enabled=false",
        "app.onboarding.mail.worker-enabled=false"
    }
)
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class Qa08NotificationCenterIT {

    private static final String BASE =
            "/notification-center";

    private static final String TITLE =
            "Bạn có nhiệm vụ thực tập được giao";

    @Autowired
    ApplicationContext context;

    @Autowired
    NotificationProjection projection;

    @LocalServerPort
    int port;

    private T3OperationsIT f;

    private T3OperationsIT.Browser student;
    private T3OperationsIT.Browser mentor;
    private T3OperationsIT.Browser creator;
    private T3OperationsIT.Browser outsider;

    private String caseId;
    private String group;
    private String mentorGrant;

    record AssignedTask(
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
    void prepareFixture() throws Exception {

        f.fixture();

        caseId = f.readyCase();

        var hr = f.login(f.hr, f.hrGrant);

        String cohort = f.cohort(hr);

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

        var author = f.user(
                Role.ENTERPRISE,
                f.enterprise
        );

        String creatorGrant = f.grant(
                "MENTOR",
                author.id,
                f.hr.id,
                f.hrGrant,
                null,
                group
        );

        student = f.login(f.student, null);

        mentor = f.login(
                f.mentor,
                mentorGrant
        );

        creator = f.login(
                author,
                creatorGrant
        );

        outsider = f.login(
                f.otherStudent,
                null
        );

        projectPendingEvents();
    }

    private void projectPendingEvents() {

        for (int i = 0; i < 100; i++) {
            if (projection.project() == 0) {
                return;
            }
        }

        fail("Notification projection did not drain");
    }

    private AssignedTask createTask() throws Exception {

        var request = new HashMap<>(
                f.task(group, List.of(caseId))
        );

        request.put(
                "title",
                "QA08 NC " + T3OperationsIT.id()
        );

        String body = f.ok(
                creator.call(
                        "POST",
                        "/t3/tasks",
                        request,
                        T3OperationsIT.id(),
                        true
                ),
                201
        );

        String taskId = f.field(body, "taskId");

        String assignmentId = f.jdbc.queryForObject(
                """
                SELECT id
                FROM internship_task_assignments
                WHERE task_id = ?
                  AND student_user_id = ?
                """,
                String.class,
                taskId,
                f.student.id
        );

        assertNotNull(assignmentId);

        projectPendingEvents();

        return new AssignedTask(
                taskId,
                assignmentId
        );
    }

    private long count(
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

    private String notice(
            String userId,
            String assignmentId
    ) {

        var ids = f.jdbc.queryForList(
                """
                SELECT id
                FROM notification_center_items
                WHERE recipient_id = ?
                  AND resource_id = ?
                  AND category = 'tasks'
                """,
                String.class,
                userId,
                assignmentId
        );

        assertEquals(
                1,
                ids.size(),
                "Expected exactly one task notification"
        );

        return ids.getFirst();
    }

    private JsonNode get(
            T3OperationsIT.Browser browser,
            String path
    ) throws Exception {

        return f.json.readTree(
                f.ok(
                        browser.call(
                                "GET",
                                path,
                                null,
                                null,
                                false
                        ),
                        200
                )
        );
    }

    private JsonNode post(
            T3OperationsIT.Browser browser,
            String path,
            Object request
    ) throws Exception {

        return f.json.readTree(
                f.ok(
                        browser.call(
                                "POST",
                                path,
                                request,
                                T3OperationsIT.id(),
                                true
                        ),
                        200
                )
        );
    }

    private Map<String, Object> snapshot(String noticeId) {

        return f.jdbc.queryForMap(
                """
                SELECT id, recipient_id, read_at, version,
                       event_key, resource_id, created_at
                FROM notification_center_items
                WHERE id = ?
                """,
                noticeId
        );
    }

    private long version(String noticeId) {

        return count(
                """
                SELECT version
                FROM notification_center_items
                WHERE id = ?
                """,
                noticeId
        );
    }

    private long unread(String userId) {

        return count(
                """
                SELECT COUNT(*)
                FROM notification_center_items
                WHERE recipient_id = ?
                  AND read_at IS NULL
                """,
                userId
        );
    }

    private List<String> ids(JsonNode page) {

        var result = new ArrayList<String>();

        for (var item : page.get("content")) {
            result.add(item.get("id").asString());
        }

        return result;
    }

    // NC01: Real business event, correct recipients,
    // database persistence and duplicate prevention.

    @Test
    void NC01_realTaskCreatesExactlyOneNoticePerRecipient()
            throws Exception {

        var task = createTask();

        String studentNotice = notice(
                f.student.id,
                task.assignmentId()
        );

        String mentorNotice = notice(
                f.mentor.id,
                task.assignmentId()
        );

        assertNotEquals(studentNotice, mentorNotice);

        assertEquals(
                0,
                count(
                    """
                    SELECT COUNT(*)
                    FROM notification_center_items
                    WHERE recipient_id = ?
                      AND resource_id = ?
                    """,
                    f.otherStudent.id,
                    task.assignmentId()
                )
        );

        assertEquals(
                1,
                count(
                    """
                    SELECT COUNT(*)
                    FROM notification_center_items n
                    JOIN audit_logs a ON a.id = n.source_id
                    WHERE n.id = ?
                      AND n.source_type = 'AUDIT'
                      AND a.action = 'TASK_ASSIGNED'
                      AND a.result = 'SUCCESS'
                    """,
                    studentNotice
                )
        );

        var before = snapshot(studentNotice);

        projectPendingEvents();
        projectPendingEvents();

        assertEquals(
                before,
                snapshot(studentNotice)
        );

        assertEquals(
                studentNotice,
                notice(
                        f.student.id,
                        task.assignmentId()
                )
        );

        assertEquals(
                1,
                count(
                    """
                    SELECT COUNT(*)
                    FROM notification_center_mail
                    WHERE notification_id = ?
                    """,
                    studentNotice
                )
        );

        assertTrue(
                ids(get(
                        student,
                        BASE + "?category=tasks"
                )).contains(studentNotice)
        );
    }

    // NC02: Real filtering and cursor pagination.

    @Test
    void NC02_filtersAndPaginationDoNotLoseOrRepeatRecords()
            throws Exception {

        createTask();
        createTask();
        createTask();

        List<String> expected = f.jdbc.queryForList(
                """
                SELECT id
                FROM notification_center_items
                WHERE recipient_id = ?
                  AND category = 'tasks'
                ORDER BY sequence DESC
                """,
                String.class,
                f.student.id
        );

        assertEquals(3, expected.size());

        String path = BASE
                + "?category=tasks"
                + "&state=unread"
                + "&organizationId=" + f.school
                + "&termId=" + f.term
                + "&limit=1";

        var actual = new ArrayList<String>();

        String cursor = null;

        for (int i = 0; i < 3; i++) {

            var page = get(
                    student,
                    path + (
                        cursor == null
                        ? ""
                        : "&cursor=" + cursor
                    )
            );

            assertEquals(1, ids(page).size());

            actual.addAll(ids(page));

            var next = page.get("nextCursor");

            cursor = next.isNull()
                    ? null
                    : next.asString();

            if (i < 2) {
                assertNotNull(cursor);
            } else {
                assertNull(cursor);
            }
        }

        assertEquals(expected, actual);
        assertEquals(3, new HashSet<>(actual).size());

        String search = URLEncoder.encode(
                TITLE,
                StandardCharsets.UTF_8
        );

        assertEquals(
                expected,
                ids(get(
                        student,
                        BASE + "?category=tasks&search="
                                + search
                ))
        );

        assertTrue(
                ids(get(
                        student,
                        BASE + "?category=tasks&search=NO_MATCH_QA08"
                )).isEmpty()
        );

        assertTrue(
                ids(get(
                        student,
                        BASE + "?category=tasks&organizationId="
                                + T3OperationsIT.id()
                )).isEmpty()
        );

        for (String invalid : List.of(
                "limit=0",
                "limit=101",
                "cursor=0",
                "state=INVALID"
        )) {

            var result = student.call(
                    "GET",
                    BASE + "?" + invalid,
                    null,
                    null,
                    false
            );

            assertEquals(
                    400,
                    result.statusCode(),
                    result.body()
            );
        }
    }

    // NC03: Reject stale version without changing DB.
    // Valid read persists across independent sessions.

    @Test
    void NC03_readVersionConflictPreservesDatabase()
            throws Exception {

        var task = createTask();

        String id = notice(
                f.student.id,
                task.assignmentId()
        );

        long oldVersion = version(id);

        long beforeUnread = unread(f.student.id);

        var before = snapshot(id);

        var conflict = student.call(
                "POST",
                BASE + "/" + id + "/read",
                Map.of("expectedVersion", oldVersion + 1),
                T3OperationsIT.id(),
                true
        );

        assertEquals(
                409,
                conflict.statusCode(),
                conflict.body()
        );

        assertEquals(
                "VERSION_CONFLICT",
                f.json.readTree(conflict.body())
                        .get("errorCode")
                        .asString()
        );

        assertEquals(before, snapshot(id));

        assertEquals(
                beforeUnread,
                unread(f.student.id)
        );

        post(
                student,
                BASE + "/" + id + "/read",
                Map.of("expectedVersion", oldVersion)
        );

        assertNotNull(
                snapshot(id).get("read_at")
        );

        assertEquals(
                oldVersion + 1,
                version(id)
        );

        assertEquals(
                beforeUnread - 1,
                unread(f.student.id)
        );

        var secondSession = f.login(
                f.student,
                null
        );

        var afterRead = snapshot(id);

        post(
                secondSession,
                BASE + "/" + id + "/read",
                Map.of("expectedVersion", oldVersion)
        );

        assertEquals(afterRead, snapshot(id));

        assertTrue(
                ids(get(
                        secondSession,
                        BASE + "?category=tasks&state=read"
                )).contains(id)
        );

        assertFalse(
                ids(get(
                        secondSession,
                        BASE + "?category=tasks&state=unread"
                )).contains(id)
        );
    }

    // NC04: Authentication, ownership and CSRF.

    @Test
    void NC04_unauthorizedRequestsCannotChangeNotification()
            throws Exception {

        var task = createTask();

        String id = notice(
                f.student.id,
                task.assignmentId()
        );

        var before = snapshot(id);

        var anonymous = f.new Browser();

        assertEquals(
                401,
                anonymous.call(
                        "GET",
                        BASE,
                        null,
                        null,
                        false
                ).statusCode()
        );

        assertFalse(
                ids(get(
                        outsider,
                        BASE + "?category=tasks"
                )).contains(id)
        );

        assertEquals(
                404,
                outsider.call(
                        "POST",
                        BASE + "/" + id + "/read",
                        Map.of(
                                "expectedVersion",
                                version(id)
                        ),
                        T3OperationsIT.id(),
                        true
                ).statusCode()
        );

        assertEquals(
                404,
                outsider.call(
                        "POST",
                        BASE + "/" + id + "/open",
                        Map.of(),
                        T3OperationsIT.id(),
                        true
                ).statusCode()
        );

        assertEquals(
                403,
                student.call(
                        "POST",
                        BASE + "/" + id + "/read",
                        Map.of(
                                "expectedVersion",
                                version(id)
                        ),
                        T3OperationsIT.id(),
                        false
                ).statusCode()
        );

        assertEquals(before, snapshot(id));
    }

    // NC05: Read all must only affect current recipient.

    @Test
    void NC05_readAllCannotModifyAnotherUsersInbox()
            throws Exception {

        var first = createTask();
        var second = createTask();

        String firstId = notice(
                f.student.id,
                first.assignmentId()
        );

        String secondId = notice(
                f.student.id,
                second.assignmentId()
        );

        String mentorId = notice(
                f.mentor.id,
                first.assignmentId()
        );

        long firstVersion = version(firstId);
        long secondVersion = version(secondId);

        var mentorBefore = snapshot(mentorId);

        long mentorUnread = unread(f.mentor.id);

        var result = post(
                student,
                BASE + "/read-all",
                Map.of()
        );

        assertEquals(
                0L,
                result.get("unreadCount").asLong()
        );

        assertEquals(0L, unread(f.student.id));

        assertNotNull(
                snapshot(firstId).get("read_at")
        );

        assertNotNull(
                snapshot(secondId).get("read_at")
        );

        assertEquals(
                firstVersion + 1,
                version(firstId)
        );

        assertEquals(
                secondVersion + 1,
                version(secondId)
        );

        assertEquals(
                mentorBefore,
                snapshot(mentorId)
        );

        assertEquals(
                mentorUnread,
                unread(f.mentor.id)
        );

        var alreadyRead = snapshot(firstId);

        post(
                student,
                BASE + "/read-all",
                Map.of()
        );

        assertEquals(
                alreadyRead,
                snapshot(firstId)
        );

        assertEquals(
                unread(f.student.id),
                get(student, BASE + "/count")
                        .get("unreadCount")
                        .asLong()
        );
    }

    // NC06: Open target without silently marking read.
    // Revoked access must preserve safe history.

    @Test
    void NC06_openRevalidatesPermissionAndPreservesHistory()
            throws Exception {

        var task = createTask();

        String studentId = notice(
                f.student.id,
                task.assignmentId()
        );

        String mentorId = notice(
                f.mentor.id,
                task.assignmentId()
        );

        var beforeStudent = snapshot(studentId);

        var studentTarget = post(
                student,
                BASE + "/" + studentId + "/open",
                Map.of()
        );

        assertEquals(
                "/thuc-tap/nhiem-vu#assignment="
                        + task.assignmentId(),
                studentTarget.get("href").asString()
        );

        assertEquals(
                beforeStudent,
                snapshot(studentId)
        );

        var mentorTarget = post(
                mentor,
                BASE + "/" + mentorId + "/open",
                Map.of()
        );

        assertTrue(
                mentorTarget.get("href")
                        .asString()
                        .endsWith(
                                "#assignment="
                                        + task.assignmentId()
                        )
        );

        var beforeMentor = snapshot(mentorId);

        // Synthetic permission-revocation fixture.
        f.jdbc.update(
                """
                UPDATE internship_context_assignments
                SET active = false
                WHERE id = ?
                """,
                mentorGrant
        );

        assertEquals(
                404,
                mentor.call(
                        "POST",
                        BASE + "/" + mentorId + "/open",
                        Map.of(),
                        T3OperationsIT.id(),
                        true
                ).statusCode()
        );

        JsonNode history = get(
                mentor,
                BASE + "?category=tasks"
        );

        boolean found = false;

        for (var item : history.get("content")) {

            if (mentorId.equals(
                    item.get("id").asString()
            )) {

                found = true;

                assertFalse(
                        item.get("available").asBoolean()
                );
            }
        }

        assertTrue(found);

        assertEquals(
                beforeMentor,
                snapshot(mentorId)
        );

        assertEquals(
                beforeStudent,
                snapshot(studentId)
        );
    }

    // NC07: Real browser + real HTTP API + real MySQL.

    @Test
    @EnabledIfSystemProperty(
            named = "frontend.e2e",
            matches = "true"
    )
    void NC07_realBrowserReadStatePersistsInDatabase()
            throws Exception {

        var task = createTask();

        String noticeId = notice(
                f.student.id,
                task.assignmentId()
        );

        long oldVersion = version(noticeId);

        String mentorId = notice(
                f.mentor.id,
                task.assignmentId()
        );

        var mentorBefore = snapshot(mentorId);

        boolean windows = System.getProperty("os.name")
                .toLowerCase(Locale.ROOT)
                .contains("win");

        ProcessBuilder builder = windows

                ? new ProcessBuilder(
                    "cmd.exe",
                    "/c",
                    "npx.cmd playwright test tests/qa08-notification-center-runtime.spec.ts"
                )

                : new ProcessBuilder(
                    "npx",
                    "playwright",
                    "test",
                    "tests/qa08-notification-center-runtime.spec.ts"
                );

        builder.directory(new File("web-demo"));

        var env = builder.environment();

        env.put(
                "API_PROXY_TARGET",
                "http://localhost:" + port
        );

        env.put("E2E_PORT", "5197");

        env.put(
                "E2E_REPORT_FILE",
                "../target/qa08-nc-browser-results.xml"
        );

        env.put("QA08_NC_E2E", "true");

        env.put("QA08_NC_EMAIL", f.student.email);

        env.put(
                "QA08_NC_OUTSIDER_EMAIL",
                f.otherStudent.email
        );

        env.put("QA08_NC_PASSWORD", f.password);

        env.put("QA08_NC_NOTICE", noticeId);

        env.put(
                "QA08_NC_ASSIGNMENT",
                task.assignmentId()
        );

        builder.redirectErrorStream(true);

        builder.redirectOutput(
                new File("target/qa08-nc-browser.log")
        );

        Process process = builder.start();

        try {

            boolean completed = process.waitFor(
                    5,
                    TimeUnit.MINUTES
            );

            assertTrue(
                    completed,
                    "Playwright exceeded timeout"
            );

            assertEquals(
                    0,
                    process.exitValue(),
                    "See target/qa08-nc-browser.log"
            );

        } finally {

            if (process.isAlive()) {

                process.descendants().forEach(
                        ProcessHandle::destroyForcibly
                );

                process.destroyForcibly();
            }
        }

        assertNotNull(
                snapshot(noticeId).get("read_at")
        );

        assertEquals(
                oldVersion + 1,
                version(noticeId)
        );

        assertEquals(
                mentorBefore,
                snapshot(mentorId)
        );

        assertEquals(
                0L,
                count(
                    """
                    SELECT COUNT(*)
                    FROM notification_center_items
                    WHERE recipient_id = ?
                      AND resource_id = ?
                    """,
                    f.otherStudent.id,
                    task.assignmentId()
                )
        );
    }
}