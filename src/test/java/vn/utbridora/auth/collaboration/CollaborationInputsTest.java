
package vn.utbridora.auth.collaboration;

import java.util.*;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;
import static vn.utbridora.auth.collaboration.CollaborationInputs.*;
import vn.utbridora.auth.operations.OperationFailure;

class CollaborationInputsTest {

    @Test
    void unicodeLimitCountsCodepointsAndDoesNotTrimMeaningfulText() {
        var input = new MessageInput(
            UUID.randomUUID(), "😀".repeat(4000),
            List.of(), null, null, List.of()
        );

        assertEquals(8000, input.text().length());

        assertThrows(OperationFailure.class,
            () -> new MessageInput(
                UUID.randomUUID(), "😀".repeat(4001),
                List.of(), null, null, List.of()
            )
        );

        assertEquals("  code  ", new MessageInput(
            UUID.randomUUID(), "  code  ",
            List.of(), null, null, List.of()
        ).text());
    }

    @Test
    void noBlankMessageOrDuplicateMentions() {
        UUID user = UUID.randomUUID();

        assertThrows(OperationFailure.class,
            () -> new MessageInput(
                UUID.randomUUID(), "\n  ",
                List.of(), null, null, List.of()
            )
        );

        assertThrows(OperationFailure.class,
            () -> new MessageInput(
                UUID.randomUUID(), "hello",
                List.of(), null, null, List.of(user, user)
            )
        );
    }

    @Test
    void attachmentOnlyInputIsCanonicalAndLinksAreStrict() {
        var file = UUID.randomUUID();

        assertNull(new MessageInput(
            UUID.randomUUID(), "  ",
            List.of(file), null, null, List.of()
        ).text());

        assertThrows(OperationFailure.class,
            () -> new MessageInput(
                UUID.randomUUID(), null,
                List.of(file, file), null, null, List.of()
            )
        );

        assertThrows(OperationFailure.class,
            () -> new ResourceLink("UNKNOWN", UUID.randomUUID())
        );

        assertThrows(OperationFailure.class,
            () -> new ResourceLink("TASK_ASSIGNMENT", null)
        );

        var link = new ResourceLink(
            "TASK_ASSIGNMENT", UUID.randomUUID()
        );

        assertEquals(link, new MessageInput(
            UUID.randomUUID(), "hello",
            List.of(), link, null, List.of()
        ).resourceRef());
    }

    @Test
    void strictJsonRejectsUnknownCoercionAndMalformedUuids() {
        String client = UUID.randomUUID().toString();

        String base = "{\"clientMessageId\":\"" + client
            + "\",\"text\":\"hi\",\"fileIds\":[],"
            + "\"replyToMessageId\":null,\"mentionUserIds\":[]}";

        assertEquals("hi",
            CollaborationController.input(base, MessageInput.class).text()
        );

        assertThrows(OperationFailure.class,
            () -> CollaborationController.input(
                base.replace("\"hi\"", "123"),
                MessageInput.class
            )
        );

        assertThrows(OperationFailure.class,
            () -> CollaborationController.input(
                base.replace(client, "1-1-1-1-1"),
                MessageInput.class
            )
        );

        assertThrows(OperationFailure.class,
            () -> CollaborationController.input(
                base.replace("\"text\":", "\"extra\":true,\"text\":"),
                MessageInput.class
            )
        );
    }

    @Test
    void cursorAndPreferenceVersionShapes() {
        assertThrows(OperationFailure.class,
            () -> new ReadInput(-1L, 0L)
        );

        assertThrows(OperationFailure.class,
            () -> new ReadInput(0L, null)
        );

        assertThrows(OperationFailure.class,
            () -> new PreferenceInput(0L, true, false, 30)
        );

        assertEquals(15,
            new PreferenceInput(0L, true, false, 15).digestMinutes()
        );
    }

    // ==================================================
    // UCCT-32: Attachment and mention boundary validation
    // ==================================================

    private List<UUID> generateIds(int count) {
        return java.util.stream.IntStream.range(0, count)
            .mapToObj(i -> UUID.randomUUID())
            .toList();
    }

    // TC01: Accept 19 attachments
    @Test
    void accepts19Attachments() {
        var input = new MessageInput(
            UUID.randomUUID(), "Test message",
            generateIds(19), null, null, List.of()
        );

        assertEquals(19, input.fileIds().size());
    }

    // TC02: Accept maximum 20 attachments
    @Test
    void accepts20Attachments() {
        var input = new MessageInput(
            UUID.randomUUID(), "Test message",
            generateIds(20), null, null, List.of()
        );

        assertEquals(20, input.fileIds().size());
    }

    // TC03: Reject 21 attachments with correct error
    @Test
    void rejects21AttachmentsWithSchemaValidation() {
        var failure = assertThrows(
            OperationFailure.class,
            () -> new MessageInput(
                UUID.randomUUID(), "Test message",
                generateIds(21), null, null, List.of()
            )
        );

        assertEquals(400, failure.status);
        assertEquals("SCHEMA_VALIDATION", failure.code);
    }

    // TC04: Accept 19 mentions
    @Test
    void accepts19Mentions() {
        var input = new MessageInput(
            UUID.randomUUID(), "Test message",
            List.of(), null, null, generateIds(19)
        );

        assertEquals(19, input.mentionUserIds().size());
    }

    // TC05: Accept maximum 20 mentions
    @Test
    void accepts20Mentions() {
        var input = new MessageInput(
            UUID.randomUUID(), "Test message",
            List.of(), null, null, generateIds(20)
        );

        assertEquals(20, input.mentionUserIds().size());
    }

    // TC06: Reject 21 mentions with correct error
    @Test
    void rejects21MentionsWithSchemaValidation() {
        var failure = assertThrows(
            OperationFailure.class,
            () -> new MessageInput(
                UUID.randomUUID(), "Test message",
                List.of(), null, null, generateIds(21)
            )
        );

        assertEquals(400, failure.status);
        assertEquals("SCHEMA_VALIDATION", failure.code);
    }
}
