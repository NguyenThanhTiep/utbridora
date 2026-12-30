package vn.utbridora.auth;

import java.io.File;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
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
        "app.meetings.enabled=true",
        "app.meetings.media-enabled=false",
        "app.meetings.reminders-enabled=false",
        "app.meetings.worker-enabled=false",
        "app.onboarding.mail.worker-enabled=false",
        "logging.level.org.springframework.jdbc=WARN"
    }
)
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class Qa08MeetingScheduleIT {

    @Autowired
    ApplicationContext context;

    @LocalServerPort
    int port;

    private T3OperationsIT f;

    private T3OperationsIT.Browser hr;
    private T3OperationsIT.Browser student;
    private T3OperationsIT.Browser mentor;
    private T3OperationsIT.Browser outsider;

    private String group;

    private Instant start;
    private Instant end;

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

        f.fixture();

        f.readyCase();

        hr = f.login(
                f.hr,
                f.hrGrant
        );

        group = f.group(
                hr,
                f.cohort(hr),
                List.of(f.placement)
        );

        String mentorAssignment = f.grant(
                "MENTOR",
                f.mentor.id,
                f.hr.id,
                f.hrGrant,
                null,
                group
        );

        student = f.login(
                f.student,
                null
        );

        mentor = f.login(
                f.mentor,
                mentorAssignment
        );

        outsider = f.login(
                f.otherStudent,
                null
        );

        start = Instant.now()
                .plusSeconds(7200)
                .truncatedTo(ChronoUnit.SECONDS);

        end = start.plusSeconds(1800);
    }

    private String id() {
        return T3OperationsIT.id();
    }

    private String path(String meetingId) {
        return "/meetings/" + meetingId;
    }

    private List<Map<String, String>> participants() {

        return List.of(
                Map.of(
                        "userId", f.hr.id,
                        "role", "HOST"
                ),
                Map.of(
                        "userId", f.student.id,
                        "role", "ATTENDEE"
                )
        );
    }

    private Map<String, Object> input(
            String title,
            Instant startsAt,
            Instant endsAt
    ) {

        var body = new LinkedHashMap<String, Object>();

        body.put(
                "owner",
                Map.of(
                        "ownerType", "GROUP",
                        "ownerId", group
                )
        );

        body.put("title", title);
        body.put("startsAt", startsAt.toString());
        body.put("endsAt", endsAt.toString());
        body.put("participants", participants());

        return body;
    }

    private JsonNode create(
            String title,
            Instant startsAt,
            Instant endsAt
    ) throws Exception {

        return f.json.readTree(
                f.ok(
                        hr.call(
                                "POST",
                                "/meetings",
                                input(title, startsAt, endsAt),
                                id(),
                                true
                        ),
                        201
                )
        );
    }

    private JsonNode create(
            String title
    ) throws Exception {

        return create(
                title,
                start,
                end
        );
    }

    private JsonNode detail(
            T3OperationsIT.Browser actor,
            String meetingId
    ) throws Exception {

        return f.json.readTree(
                f.ok(
                        actor.call(
                                "GET",
                                path(meetingId),
                                null,
                                null,
                                false
                        ),
                        200
                )
        );
    }

    private Map<String, Object> rsvp(
            long version,
            String response,
            String note
    ) {

        var body = new LinkedHashMap<String, Object>();

        body.put("expectedVersion", version);
        body.put("response", response);
        body.put("suggestedStartsAt", null);
        body.put("note", note);

        return body;
    }

    private Map<String, Object> reschedule(
            long version,
            String title
    ) {

        var body = input(
                title,
                start.plusSeconds(3600),
                end.plusSeconds(3600)
        );

        body.remove("owner");

        body.put("expectedVersion", version);
        body.put("reason", "QA08 schedule adjustment");

        return body;
    }

    private Map<String, Object> cancel(
            long version
    ) {

        return Map.of(
                "expectedVersion", version,
                "reasonCode", "CHANGE_PLAN",
                "decisionRef", "QA08 meeting review"
        );
    }

    private long count(
            String table,
            String meetingId
    ) {

        return f.jdbc.queryForObject(
                "SELECT COUNT(*) FROM " + table
                        + " WHERE meeting_id = ?",
                Long.class,
                meetingId
        );
    }

    private long meetingCount() {

        return f.jdbc.queryForObject(
                """
                SELECT COUNT(*)
                FROM workspace_meetings
                WHERE owner_type = 'GROUP'
                  AND owner_id = ?
                """,
                Long.class,
                group
        );
    }

    private String response(
            String meetingId,
            long generation,
            String userId
    ) {

        return f.jdbc.queryForObject(
                """
                SELECT response
                FROM workspace_meeting_participants
                WHERE meeting_id = ?
                  AND schedule_version = ?
                  AND user_id = ?
                """,
                String.class,
                meetingId,
                generation,
                userId
        );
    }

    private String reminderState(
            String meetingId,
            long generation
    ) {

        return f.jdbc.queryForObject(
                """
                SELECT state
                FROM workspace_meeting_reminders
                WHERE meeting_id = ?
                  AND schedule_version = ?
                """,
                String.class,
                meetingId,
                generation
        );
    }

    // ME01: Kiem tra gioi han thoi luong.

    @Test
    void ME01_meetingDurationBoundariesAreEnforced()
            throws Exception {

        assertEquals(0L, meetingCount());

        var tooShort = hr.call(
                "POST",
                "/meetings",
                input(
                        "QA08 too short",
                        start,
                        start.plusSeconds(599)
                ),
                id(),
                true
        );

        assertEquals(422, tooShort.statusCode());

        assertEquals(0L, meetingCount());

        var minimum = create(
                "QA08 minimum duration",
                start,
                start.plusSeconds(600)
        );

        var maximum = create(
                "QA08 maximum duration",
                start,
                start.plusSeconds(28800)
        );

        var tooLong = hr.call(
                "POST",
                "/meetings",
                input(
                        "QA08 too long",
                        start,
                        start.plusSeconds(28801)
                ),
                id(),
                true
        );

        assertEquals(422, tooLong.statusCode());

        assertEquals(2L, meetingCount());

        String minimumId =
                minimum.get("id").asString();

        String maximumId =
                maximum.get("id").asString();

        long minimumSeconds = f.jdbc.queryForObject(
                """
                SELECT TIMESTAMPDIFF(
                    SECOND,
                    starts_at,
                    ends_at
                )
                FROM workspace_meetings
                WHERE id = ?
                """,
                Long.class,
                minimumId
        );

        long maximumSeconds = f.jdbc.queryForObject(
                """
                SELECT TIMESTAMPDIFF(
                    SECOND,
                    starts_at,
                    ends_at
                )
                FROM workspace_meetings
                WHERE id = ?
                """,
                Long.class,
                maximumId
        );

        assertEquals(600L, minimumSeconds);

        assertEquals(28800L, maximumSeconds);

        assertEquals(
                1L,
                count("workspace_meeting_events", minimumId)
        );

        assertEquals(
                1L,
                count("workspace_meeting_events", maximumId)
        );
    }

    // ME02: Kiem tra khoang thoi gian va phan trang.

    @Test
    void ME02_calendarReturnsOnlyOverlappingMeetings()
            throws Exception {

        Instant from = start.plusSeconds(1800);

        Instant until = start.plusSeconds(3600);

        create(
                "QA08 ends at boundary",
                from.minusSeconds(900),
                from
        );

        var left = create(
                "QA08 overlaps left",
                from.minusSeconds(600),
                from.plusSeconds(600)
        );

        var right = create(
                "QA08 overlaps right",
                until.minusSeconds(600),
                until.plusSeconds(600)
        );

        create(
                "QA08 starts at boundary",
                until,
                until.plusSeconds(900)
        );

        String query = "/meetings?ownerType=GROUP"
                + "&ownerId=" + group
                + "&from=" + from
                + "&until=" + until
                + "&limit=1";

        var page1 = f.json.readTree(
                f.ok(
                        hr.call(
                                "GET",
                                query,
                                null,
                                null,
                                false
                        ),
                        200
                )
        );

        assertEquals(
                1,
                page1.get("content").size()
        );

        assertEquals(
                left.get("id").asString(),
                page1.get("content")
                        .get(0)
                        .get("id")
                        .asString()
        );

        String cursor =
                page1.get("nextCursor").asString();

        var page2 = f.json.readTree(
                f.ok(
                        hr.call(
                                "GET",
                                query + "&cursor=" + cursor,
                                null,
                                null,
                                false
                        ),
                        200
                )
        );

        assertEquals(
                1,
                page2.get("content").size()
        );

        assertEquals(
                right.get("id").asString(),
                page2.get("content")
                        .get(0)
                        .get("id")
                        .asString()
        );

        assertTrue(
                page2.get("nextCursor").isNull()
        );

        assertEquals(4L, meetingCount());
    }

    // ME03: Kiem tra lich su phan hoi tham du.

    @Test
    void ME03_responseHistoryDoesNotChangeOfficialSchedule()
            throws Exception {

        var created = create(
                "QA08 response history"
        );

        String meetingId =
                created.get("id").asString();

        var accepted = f.json.readTree(
                f.ok(
                        student.call(
                                "POST",
                                path(meetingId) + "/rsvp",
                                rsvp(
                                        1L,
                                        "ACCEPT",
                                        "Initial attendance"
                                ),
                                id(),
                                true
                        ),
                        200
                )
        );

        assertEquals(
                2L,
                accepted.get("version").asLong()
        );

        String key = id();

        var declineInput = rsvp(
                2L,
                "DECLINE",
                "Updated availability"
        );

        String declined = f.ok(
                student.call(
                        "POST",
                        path(meetingId) + "/rsvp",
                        declineInput,
                        key,
                        true
                ),
                200
        );

        assertEquals(
                declined,
                f.ok(
                        student.call(
                                "POST",
                                path(meetingId) + "/rsvp",
                                declineInput,
                                key,
                                true
                        ),
                        200
                )
        );

        var current = detail(hr, meetingId);

        assertEquals(
                3L,
                current.get("version").asLong()
        );

        assertEquals(
                1L,
                current.get("scheduleVersion").asLong()
        );

        assertEquals(
                start,
                Instant.parse(
                        current.get("startsAt").asString()
                )
        );

        assertEquals(
                end,
                Instant.parse(
                        current.get("endsAt").asString()
                )
        );

        assertEquals(
                "DECLINE",
                response(meetingId, 1L, f.student.id)
        );

        var history = f.jdbc.queryForList(
                """
                SELECT response
                FROM workspace_meeting_responses
                WHERE meeting_id = ?
                  AND user_id = ?
                ORDER BY meeting_version
                """,
                String.class,
                meetingId,
                f.student.id
        );

        assertEquals(
                List.of("ACCEPT", "DECLINE"),
                history
        );

        assertEquals(
                1L,
                count(
                        "workspace_meeting_schedules",
                        meetingId
                )
        );

        assertEquals(
                2L,
                count(
                        "workspace_meeting_responses",
                        meetingId
                )
        );

        assertEquals(
                3L,
                count(
                        "workspace_meeting_events",
                        meetingId
                )
        );
    }

    // ME04: Doi lich va thay doi nguoi tham du.

    @Test
    void ME04_reschedulePreservesOldInvitationHistory()
            throws Exception {

        String meetingId = create(
                "QA08 original schedule"
        ).get("id").asString();

        f.ok(
                student.call(
                        "POST",
                        path(meetingId) + "/rsvp",
                        rsvp(
                                1L,
                                "ACCEPT",
                                "Old schedule response"
                        ),
                        id(),
                        true
                ),
                200
        );

        var change = reschedule(
                2L,
                "QA08 replacement schedule"
        );

        change.put(
                "participants",
                List.of(
                        Map.of(
                                "userId", f.hr.id,
                                "role", "HOST"
                        ),
                        Map.of(
                                "userId", f.mentor.id,
                                "role", "ATTENDEE"
                        )
                )
        );

        var updated = f.json.readTree(
                f.ok(
                        hr.call(
                                "PUT",
                                path(meetingId) + "/schedule",
                                change,
                                id(),
                                true
                        ),
                        200
                )
        );

        assertEquals(
                2L,
                updated.get("scheduleVersion").asLong()
        );

        assertEquals(
                3L,
                updated.get("version").asLong()
        );

        assertEquals(
                "ACCEPT",
                response(meetingId, 1L, f.student.id)
        );

        assertNull(
                response(meetingId, 2L, f.mentor.id)
        );

        assertEquals(
                2L,
                count(
                        "workspace_meeting_schedules",
                        meetingId
                )
        );

        assertEquals(
                4L,
                count(
                        "workspace_meeting_participants",
                        meetingId
                )
        );

        assertEquals(
                "QA08 original schedule",
                f.jdbc.queryForObject(
                        """
                        SELECT title
                        FROM workspace_meeting_schedules
                        WHERE meeting_id = ?
                          AND schedule_version = 1
                        """,
                        String.class,
                        meetingId
                )
        );

        assertEquals(
                404,
                student.call(
                        "GET",
                        path(meetingId),
                        null,
                        null,
                        false
                ).statusCode()
        );

        assertEquals(
                404,
                student.call(
                        "POST",
                        path(meetingId) + "/rsvp",
                        rsvp(3L, "ACCEPT", null),
                        id(),
                        true
                ).statusCode()
        );

        assertEquals(
                409,
                mentor.call(
                        "POST",
                        path(meetingId) + "/rsvp",
                        rsvp(2L, "ACCEPT", null),
                        id(),
                        true
                ).statusCode()
        );

        assertNull(
                response(meetingId, 2L, f.mentor.id)
        );

        assertEquals(
                1L,
                count(
                        "workspace_meeting_responses",
                        meetingId
                )
        );
    }

    // ME05: Doi lich, huy lich va lich nhac.

    @Test
    void ME05_cancellationSuppressesEveryReminderGeneration()
            throws Exception {

        String meetingId = create(
                "QA08 reminder lifecycle"
        ).get("id").asString();

        assertEquals(
                "PENDING",
                reminderState(meetingId, 1L)
        );

        f.ok(
                hr.call(
                        "PUT",
                        path(meetingId) + "/schedule",
                        reschedule(
                                1L,
                                "QA08 changed reminder"
                        ),
                        id(),
                        true
                ),
                200
        );

        assertEquals(
                "SUPPRESSED",
                reminderState(meetingId, 1L)
        );

        assertEquals(
                "PENDING",
                reminderState(meetingId, 2L)
        );

        String key = id();

        var input = cancel(2L);

        String result = f.ok(
                hr.call(
                        "POST",
                        path(meetingId) + "/cancel",
                        input,
                        key,
                        true
                ),
                200
        );

        assertEquals(
                "CANCELLED",
                f.field(result, "state")
        );

        assertEquals(
                result,
                f.ok(
                        hr.call(
                                "POST",
                                path(meetingId) + "/cancel",
                                input,
                                key,
                                true
                        ),
                        200
                )
        );

        assertEquals(
                "SUPPRESSED",
                reminderState(meetingId, 1L)
        );

        assertEquals(
                "SUPPRESSED",
                reminderState(meetingId, 2L)
        );

        assertEquals(
                409,
                hr.call(
                        "PUT",
                        path(meetingId) + "/schedule",
                        reschedule(3L, "Invalid restart"),
                        id(),
                        true
                ).statusCode()
        );

        assertEquals(
                2L,
                count(
                        "workspace_meeting_reminders",
                        meetingId
                )
        );

        assertEquals(
                2L,
                count(
                        "workspace_meeting_schedules",
                        meetingId
                )
        );

        assertEquals(
                3L,
                count(
                        "workspace_meeting_events",
                        meetingId
                )
        );

        var current = detail(hr, meetingId);

        assertEquals(
                "CANCELLED",
                current.get("state").asString()
        );

        assertEquals(
                3L,
                current.get("version").asLong()
        );

        assertEquals(
                "CHANGE_PLAN",
                f.jdbc.queryForObject(
                        """
                        SELECT reason_code
                        FROM workspace_meeting_events
                        WHERE meeting_id = ?
                          AND event_type = 'MEETING_CANCELLED'
                        """,
                        String.class,
                        meetingId
                )
        );
    }

    // ME06: Phan quyen va bao mat ghi chu.

    @Test
    void ME06_privateResponsesAndUnauthorizedMutations()
            throws Exception {

        var body = input(
                "QA08 protected meeting",
                start,
                end
        );

        body.put(
                "participants",
                List.of(
                        Map.of(
                                "userId", f.hr.id,
                                "role", "HOST"
                        ),
                        Map.of(
                                "userId", f.student.id,
                                "role", "ATTENDEE"
                        ),
                        Map.of(
                                "userId", f.mentor.id,
                                "role", "ATTENDEE"
                        )
                )
        );

        String meetingId = f.field(
                f.ok(
                        hr.call(
                                "POST",
                                "/meetings",
                                body,
                                id(),
                                true
                        ),
                        201
                ),
                "id"
        );

        f.ok(
                student.call(
                        "POST",
                        path(meetingId) + "/rsvp",
                        rsvp(
                                1L,
                                "ACCEPT",
                                "QA08 student private note"
                        ),
                        id(),
                        true
                ),
                200
        );

        f.ok(
                mentor.call(
                        "POST",
                        path(meetingId) + "/rsvp",
                        rsvp(
                                2L,
                                "DECLINE",
                                "QA08 mentor private note"
                        ),
                        id(),
                        true
                ),
                200
        );

        String rosterPath =
                path(meetingId) + "/participants";

        String studentView = f.ok(
                student.call(
                        "GET",
                        rosterPath,
                        null,
                        null,
                        false
                ),
                200
        );

        String mentorView = f.ok(
                mentor.call(
                        "GET",
                        rosterPath,
                        null,
                        null,
                        false
                ),
                200
        );

        String hostView = f.ok(
                hr.call(
                        "GET",
                        rosterPath,
                        null,
                        null,
                        false
                ),
                200
        );

        assertTrue(
                studentView.contains(
                        "QA08 student private note"
                )
        );

        assertFalse(
                studentView.contains(
                        "QA08 mentor private note"
                )
        );

        assertFalse(
                mentorView.contains(
                        "QA08 student private note"
                )
        );

        assertTrue(
                hostView.contains(
                        "QA08 student private note"
                )
        );

        assertTrue(
                hostView.contains(
                        "QA08 mentor private note"
                )
        );

        assertEquals(
                404,
                outsider.call(
                        "GET",
                        path(meetingId),
                        null,
                        null,
                        false
                ).statusCode()
        );

        assertEquals(
                404,
                outsider.call(
                        "POST",
                        path(meetingId) + "/rsvp",
                        rsvp(3L, "ACCEPT", null),
                        id(),
                        true
                ).statusCode()
        );

        assertEquals(
                404,
                student.call(
                        "POST",
                        path(meetingId) + "/cancel",
                        cancel(3L),
                        id(),
                        true
                ).statusCode()
        );

        assertEquals(
                404,
                mentor.call(
                        "PUT",
                        path(meetingId) + "/schedule",
                        reschedule(3L, "Unauthorized change"),
                        id(),
                        true
                ).statusCode()
        );

        assertEquals(
                3L,
                detail(hr, meetingId)
                        .get("version").asLong()
        );

        assertEquals(
                2L,
                count(
                        "workspace_meeting_responses",
                        meetingId
                )
        );

        assertEquals(
                1L,
                count(
                        "workspace_meeting_schedules",
                        meetingId
                )
        );

        assertEquals(
                3L,
                count(
                        "workspace_meeting_events",
                        meetingId
                )
        );
    }

    // ME07: Kiem thu giao dien va doi chieu MySQL.

    @Test
    @EnabledIfSystemProperty(
            named = "frontend.e2e",
            matches = "true"
    )
    void ME07_browserResponsePersistsAcrossSessions()
            throws Exception {

        String meetingId = create(
                "QA08 browser meeting"
        ).get("id").asString();

        boolean windows = System.getProperty("os.name")
                .toLowerCase(Locale.ROOT)
                .contains("win");

        var builder = windows
                ? new ProcessBuilder(
                        "cmd.exe",
                        "/c",
                        "npx.cmd playwright test "
                        + "tests/qa08-meeting-runtime.spec.ts"
                )
                : new ProcessBuilder(
                        "npx",
                        "playwright",
                        "test",
                        "tests/qa08-meeting-runtime.spec.ts"
                );

        builder.directory(new File("web-demo"));

        var config = Map.of(
                "meetingId", meetingId,
                "hrEmail", f.hr.email,
                "studentEmail", f.student.email,
                "password", f.password,
                "hrId", f.hr.id,
                "studentId", f.student.id,
                "groupId", group
        );

        var env = builder.environment();

        env.put(
                "API_PROXY_TARGET",
                "http://localhost:" + port
        );

        env.put("E2E_PORT", "5198");

        env.put(
                "E2E_REPORT_FILE",
                "../target/qa08-me-browser-results.xml"
        );

        env.put(
                "QA08_ME_CONFIG",
                f.json.writeValueAsString(config)
        );

        Files.createDirectories(
                Path.of("target")
        );

        builder.redirectErrorStream(true);

        builder.redirectOutput(
                new File(
                        "target/qa08-me-browser.log"
                )
        );

        var process = builder.start();

        try {

            assertTrue(
                    process.waitFor(
                            300,
                            TimeUnit.SECONDS
                    ),
                    "QA08 meeting browser timeout"
            );

            assertEquals(
                    0,
                    process.exitValue(),
                    "See target/qa08-me-browser.log"
            );

            assertEquals(
                    "DECLINE",
                    response(
                            meetingId,
                            1L,
                            f.student.id
                    )
            );

            assertEquals(
                    "QA08 browser unavailable",
                    f.jdbc.queryForObject(
                            """
                            SELECT note
                            FROM workspace_meeting_responses
                            WHERE meeting_id = ?
                              AND user_id = ?
                            """,
                            String.class,
                            meetingId,
                            f.student.id
                    )
            );

            assertEquals(
                    1L,
                    count(
                            "workspace_meeting_responses",
                            meetingId
                    )
            );

            assertEquals(
                    2L,
                    count(
                            "workspace_meeting_events",
                            meetingId
                    )
            );

            var current = detail(hr, meetingId);

            assertEquals(
                    "SCHEDULED",
                    current.get("state").asString()
            );

            assertEquals(
                    2L,
                    current.get("version").asLong()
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