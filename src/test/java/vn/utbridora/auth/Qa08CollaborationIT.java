package vn.utbridora.auth;

import java.io.File;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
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
        "app.collaboration.enabled=true",
        "app.notification-center.enabled=false",
        "app.onboarding.mail.worker-enabled=false"
    }
)
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class Qa08CollaborationIT {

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
    private String room;
    private String caseId;
    private String mentorAssignment;

    @DynamicPropertySource
    static void database(DynamicPropertyRegistry registry) {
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
        f.schoolCapabilities();

        caseId = f.readyCase();

        hr = f.login(f.hr, f.hrGrant);

        String cohort = f.cohort(hr);

        group = f.group(
                hr,
                cohort,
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

        room = conversation(hr)
                .get("id").asString();

        assertFalse(room.isBlank());
        assertEquals(0L, messageCount());
    }

    private String path() {
        return "/collaboration/conversations/" + room;
    }

    private String conversationPath() {

        return "/collaboration/conversations"
                + "?ownerType=GROUP&ownerId="
                + group;
    }

    private JsonNode conversation(
            T3OperationsIT.Browser actor
    ) throws Exception {

        return f.json.readTree(
                f.ok(
                        actor.call(
                                "GET",
                                conversationPath(),
                                null,
                                null,
                                false
                        ),
                        200
                )
        );
    }

    private Map<String, Object> message(
            String text,
            String clientId
    ) {

        Map<String, Object> input =
                new LinkedHashMap<>();

        input.put("clientMessageId", clientId);
        input.put("text", text);
        input.put("fileIds", List.of());
        input.put("resourceRef", null);
        input.put("replyToMessageId", null);
        input.put("mentionUserIds", List.of());

        return input;
    }

    private JsonNode send(
            T3OperationsIT.Browser actor,
            Map<String, Object> input,
            String key
    ) throws Exception {

        return f.json.readTree(
                f.ok(
                        actor.call(
                                "POST",
                                path() + "/messages",
                                input,
                                key,
                                true
                        ),
                        201
                )
        );
    }

    private JsonNode send(
            T3OperationsIT.Browser actor,
            String text
    ) throws Exception {

        return send(
                actor,
                message(text, T3OperationsIT.id()),
                T3OperationsIT.id()
        );
    }

    private JsonNode history(
            T3OperationsIT.Browser actor,
            String query
    ) throws Exception {

        return f.json.readTree(
                f.ok(
                        actor.call(
                                "GET",
                                path() + "/messages" + query,
                                null,
                                null,
                                false
                        ),
                        200
                )
        );
    }

    private JsonNode read(
            T3OperationsIT.Browser actor,
            long sequence,
            long version
    ) throws Exception {

        return f.json.readTree(
                f.ok(
                        actor.call(
                                "PUT",
                                path() + "/read-cursor",
                                Map.of(
                                        "throughSequence", sequence,
                                        "expectedVersion", version
                                ),
                                null,
                                true
                        ),
                        200
                )
        );
    }

    private long messageCount() {

        return f.count(
                "collaboration_messages",
                "conversation_id",
                room
        );
    }

    private long cursorSequence(String userId) {

        return f.jdbc.queryForObject(
                """
                SELECT through_sequence
                FROM collaboration_read_cursors
                WHERE conversation_id = ?
                  AND user_id = ?
                """,
                Long.class,
                room,
                userId
        );
    }

    private long cursorVersion(String userId) {

        return f.jdbc.queryForObject(
                """
                SELECT version
                FROM collaboration_read_cursors
                WHERE conversation_id = ?
                  AND user_id = ?
                """,
                Long.class,
                room,
                userId
        );
    }

    private long messageAuditCount(String messageId) {

        return f.jdbc.queryForObject(
                """
                SELECT COUNT(*)
                FROM audit_logs
                WHERE action = 'COLLABORATION_MESSAGE_CREATED'
                  AND resource_id = ?
                """,
                Long.class,
                messageId
        );
    }

    private void assertStored(
            String id,
            String sender,
            String text,
            long sequence
    ) {

        var row = f.jdbc.queryForMap(
                """
                SELECT sender_id, text, sequence
                FROM collaboration_messages
                WHERE id = ?
                  AND conversation_id = ?
                """,
                id,
                room
        );

        assertEquals(sender, row.get("sender_id"));
        assertEquals(text, row.get("text"));

        assertEquals(
                sequence,
                ((Number) row.get("sequence")).longValue()
        );
    }

    // CH01: Trao doi hai chieu va doi chieu DB.

    @Test
    void CH01_messagesAreStoredWithCorrectSenderAndSequence()
            throws Exception {

        String clientId = T3OperationsIT.id();
        String key = T3OperationsIT.id();

        var first = send(
                hr,
                message("QA08 HR message", clientId),
                key
        );

        var second = send(
                student,
                message("QA08 student response", clientId),
                key
        );

        String firstId = first.get("id").asString();
        String secondId = second.get("id").asString();

        assertNotEquals(firstId, secondId);

        assertEquals(1L, first.get("sequence").asLong());
        assertEquals(2L, second.get("sequence").asLong());

        assertEquals(2L, messageCount());

        assertStored(
                firstId,
                f.hr.id,
                "QA08 HR message",
                1L
        );

        assertStored(
                secondId,
                f.student.id,
                "QA08 student response",
                2L
        );

        assertEquals(1L, messageAuditCount(firstId));
        assertEquals(1L, messageAuditCount(secondId));

        var messages = history(
                mentor,
                ""
        ).get("content");

        assertEquals(2, messages.size());

        assertEquals(
                secondId,
                messages.get(0).get("id").asString()
        );

        assertEquals(
                firstId,
                messages.get(1).get("id").asString()
        );
    }

    // CH02: Lich su phan trang khi co tin nhan moi.

    @Test
    void CH02_historyRemainsStableWhenNewMessageArrives()
            throws Exception {

        var first = send(hr, "QA08 history one");
        var second = send(student, "QA08 history two");
        var third = send(mentor, "QA08 history three");

        var page1 = history(student, "?limit=1");

        assertEquals(1, page1.get("content").size());

        assertEquals(
                third.get("id").asString(),
                page1.get("content")
                        .get(0)
                        .get("id")
                        .asString()
        );

        String cursor1 =
                page1.get("nextCursor").asString();

        var fourth = send(hr, "QA08 history four");

        var page2 = history(
                student,
                "?limit=1&cursor=" + cursor1
        );

        assertEquals(1, page2.get("content").size());

        assertEquals(
                second.get("id").asString(),
                page2.get("content")
                        .get(0)
                        .get("id").asString()
        );

        String cursor2 =
                page2.get("nextCursor").asString();

        var page3 = history(
                student,
                "?limit=1&cursor=" + cursor2
        );

        assertEquals(1, page3.get("content").size());

        assertEquals(
                first.get("id").asString(),
                page3.get("content")
                        .get(0)
                        .get("id").asString()
        );

        assertTrue(page3.get("nextCursor").isNull());

        var latest = history(student, "?limit=1");

        assertEquals(
                fourth.get("id").asString(),
                latest.get("content")
                        .get(0)
                        .get("id").asString()
        );

        assertEquals(4L, messageCount());
    }

    // CH03: Trang thai chua doc doc lap tung thanh vien.

    @Test
    void CH03_unreadStateIsIndependentForEachMember()
            throws Exception {

        assertEquals(
                0L,
                conversation(student)
                        .get("unreadCount").asLong()
        );

        send(hr, "QA08 unread from HR");
        send(student, "QA08 unread from student");

        assertEquals(
                1L,
                conversation(hr)
                        .get("unreadCount").asLong()
        );

        assertEquals(
                1L,
                conversation(student)
                        .get("unreadCount").asLong()
        );

        assertEquals(
                2L,
                conversation(mentor)
                        .get("unreadCount").asLong()
        );

        var updated = read(student, 2L, 0L);

        assertEquals(
                0L,
                updated.get("unreadCount").asLong()
        );

        assertEquals(
                2L,
                updated.get("lastReadSequence").asLong()
        );

        assertEquals(2L, cursorSequence(f.student.id));
        assertEquals(1L, cursorVersion(f.student.id));

        assertEquals(
                1L,
                conversation(hr)
                        .get("unreadCount").asLong()
        );

        assertEquals(
                2L,
                conversation(mentor)
                        .get("unreadCount").asLong()
        );

        var newSession = f.login(f.student, null);

        assertEquals(
                0L,
                conversation(newSession)
                        .get("unreadCount").asLong()
        );

        assertEquals(2L, messageCount());
    }

    // CH04: Xung dot version va sequence khong hop le.

    @Test
    void CH04_invalidReadCursorDoesNotChangeDatabase()
            throws Exception {

        send(hr, "QA08 cursor first");

        read(mentor, 1L, 0L);

        send(student, "QA08 cursor second");

        long originalSequence =
                cursorSequence(f.mentor.id);

        long originalVersion =
                cursorVersion(f.mentor.id);

        long auditBefore = f.jdbc.queryForObject(
                """
                SELECT COUNT(*)
                FROM audit_logs
                WHERE action = 'COLLABORATION_CURSOR_ADVANCED'
                  AND resource_id = ?
                """,
                Long.class,
                room
        );

        var stale = mentor.call(
                "PUT",
                path() + "/read-cursor",
                Map.of(
                        "throughSequence", 2L,
                        "expectedVersion", 0L
                ),
                null,
                true
        );

        assertEquals(409, stale.statusCode());

        var future = mentor.call(
                "PUT",
                path() + "/read-cursor",
                Map.of(
                        "throughSequence", 3L,
                        "expectedVersion", originalVersion
                ),
                null,
                true
        );

        assertEquals(422, future.statusCode());

        assertEquals(
                originalSequence,
                cursorSequence(f.mentor.id)
        );

        assertEquals(
                originalVersion,
                cursorVersion(f.mentor.id)
        );

        assertEquals(
                auditBefore,
                f.jdbc.queryForObject(
                        """
                        SELECT COUNT(*)
                        FROM audit_logs
                        WHERE action =
                              'COLLABORATION_CURSOR_ADVANCED'
                          AND resource_id = ?
                        """,
                        Long.class,
                        room
                )
        );

        var valid = read(
                mentor,
                2L,
                originalVersion
        );

        assertEquals(
                0L,
                valid.get("unreadCount").asLong()
        );

        assertEquals(2L, cursorSequence(f.mentor.id));
    }

    // CH05: Chuyen tin nhan lap khong sinh ban ghi trung.

    @Test
    void CH05_retryAndConflictDoNotDuplicateMessages()
            throws Exception {

        String clientId = T3OperationsIT.id();
        String key = T3OperationsIT.id();

        var input = message(
                "QA08 retry message",
                clientId
        );

        var first = send(student, input, key);

        String id = first.get("id").asString();

        long notifications = f.count(
                "collaboration_notifications",
                "conversation_id",
                room
        );

        long events = f.count(
                "collaboration_recipient_events",
                "conversation_id",
                room
        );

        var replay = send(student, input, key);

        assertEquals(
                id,
                replay.get("id").asString()
        );

        var retryWithNewKey = send(
                student,
                input,
                T3OperationsIT.id()
        );

        assertEquals(
                id,
                retryWithNewKey.get("id").asString()
        );

        var conflict = student.call(
                "POST",
                path() + "/messages",
                message("Changed content", clientId),
                key,
                true
        );

        assertEquals(409, conflict.statusCode());

        assertEquals(1L, messageCount());
        assertEquals(1L, messageAuditCount(id));

        assertEquals(
                notifications,
                f.count(
                        "collaboration_notifications",
                        "conversation_id",
                        room
                )
        );

        assertEquals(
                events,
                f.count(
                        "collaboration_recipient_events",
                        "conversation_id",
                        room
                )
        );

        assertEquals(
                2L,
                f.count(
                        "collaboration_message_commands",
                        "conversation_id",
                        room
                )
        );

        assertStored(
                id,
                f.student.id,
                "QA08 retry message",
                1L
        );
    }

    // CH06: Nguoi ngoai nhom va nguoi bi thu hoi quyen.

    @Test
    void CH06_unauthorizedAccessCannotReadOrMutateMessages()
            throws Exception {

        String key = T3OperationsIT.id();

        var original = message(
                "QA08 authorized student",
                T3OperationsIT.id()
        );

        var saved = send(student, original, key);

        String messageId =
                saved.get("id").asString();

        long commandsBefore = f.count(
                "collaboration_message_commands",
                "conversation_id",
                room
        );

        var deniedRead = outsider.call(
                "GET",
                path() + "/messages",
                null,
                null,
                false
        );

        assertEquals(404, deniedRead.statusCode());

        var deniedSend = outsider.call(
                "POST",
                path() + "/messages",
                message(
                        "Unauthorized message",
                        T3OperationsIT.id()
                ),
                T3OperationsIT.id(),
                true
        );

        assertEquals(404, deniedSend.statusCode());

        assertEquals(1L, messageCount());

        // Mo phong thay doi tu cach thanh vien
        // trong du lieu kiem thu co lap.

        int removed = f.jdbc.update(
                """
                DELETE FROM internship_cohort_cases
                WHERE group_id = ?
                  AND case_id = ?
                """,
                group,
                caseId
        );

        assertEquals(1, removed);

        var revokedRead = student.call(
                "GET",
                path() + "/messages",
                null,
                null,
                false
        );

        assertEquals(404, revokedRead.statusCode());

        var revokedReplay = student.call(
                "POST",
                path() + "/messages",
                original,
                key,
                true
        );

        assertEquals(404, revokedReplay.statusCode());

        assertEquals(1L, messageCount());

        assertEquals(
                commandsBefore,
                f.count(
                        "collaboration_message_commands",
                        "conversation_id",
                        room
                )
        );

        assertEquals(1L, messageAuditCount(messageId));

        assertStored(
                messageId,
                f.student.id,
                "QA08 authorized student",
                1L
        );
    }

    // CH07: Hai trinh duyet trao doi qua API that.

    @Test
    @EnabledIfSystemProperty(
            named = "frontend.e2e",
            matches = "true"
    )
    void CH07_browserExchangesMessagesAndPersistsHistory()
            throws Exception {

        boolean windows = System.getProperty("os.name")
                .toLowerCase(Locale.ROOT)
                .contains("win");

        ProcessBuilder builder = windows
                ? new ProcessBuilder(
                        "cmd.exe",
                        "/c",
                        "npx.cmd playwright test "
                        + "tests/qa08-collaboration-runtime.spec.ts"
                )
                : new ProcessBuilder(
                        "npx",
                        "playwright",
                        "test",
                        "tests/qa08-collaboration-runtime.spec.ts"
                );

        builder.directory(new File("web-demo"));

        var configuration = Map.of(
                "hrEmail", f.hr.email,
                "studentEmail", f.student.email,
                "password", f.password,
                "hrId", f.hr.id,
                "studentId", f.student.id,
                "groupId", group,
                "hrContext", f.hrGrant
        );

        var env = builder.environment();

        env.put(
                "API_PROXY_TARGET",
                "http://localhost:" + port
        );

        env.put("E2E_PORT", "5197");

        env.put(
                "E2E_REPORT_FILE",
                "../target/qa08-ch-browser-results.xml"
        );

        env.put(
                "QA08_CH_CONFIG",
                f.json.writeValueAsString(configuration)
        );

        Files.createDirectories(Path.of("target"));

        builder.redirectErrorStream(true);

        builder.redirectOutput(
                new File("target/qa08-ch-browser.log")
        );

        var process = builder.start();

        try {

            assertTrue(
                    process.waitFor(300, TimeUnit.SECONDS),
                    "QA08 browser test timed out"
            );

            assertEquals(
                    0,
                    process.exitValue(),
                    "See target/qa08-ch-browser.log"
            );

            assertEquals(2L, messageCount());

            var rows = f.jdbc.queryForList(
                    """
                    SELECT sender_id, text, sequence
                    FROM collaboration_messages
                    WHERE conversation_id = ?
                    ORDER BY sequence
                    """,
                    room
            );

            assertEquals(2, rows.size());

            assertEquals(
                    f.hr.id,
                    rows.get(0).get("sender_id")
            );

            assertEquals(
                    "QA08 browser message from HR",
                    rows.get(0).get("text")
            );

            assertEquals(
                    f.student.id,
                    rows.get(1).get("sender_id")
            );

            assertEquals(
                    "QA08 browser reply from student",
                    rows.get(1).get("text")
            );

        } finally {

            if (process.isAlive()) {
                process.descendants()
                        .forEach(p -> p.destroyForcibly());

                process.destroyForcibly();
            }
        }
    }
}