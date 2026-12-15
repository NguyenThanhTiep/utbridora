
package vn.utbridora.auth.collaboration;

import java.util.List;
import java.util.UUID;
import java.util.stream.IntStream;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;
import static vn.utbridora.auth.collaboration.CollaborationInputs.*;

import vn.utbridora.auth.operations.OperationFailure;

class CollaborationInputsBoundaryTest {

    private List<UUID> generateIds(int count) {
        return IntStream.range(0, count)
                .mapToObj(i -> new UUID(0L, i + 1L))
                .toList();
    }

    // TC-01: Accept exactly 5 attachments
    @Test
    void shouldAcceptFiveAttachments() {
        var input = new MessageInput(
                UUID.randomUUID(),
                "Test message",
                generateIds(5),
                null,
                null,
                List.of()
        );

        assertEquals(5, input.fileIds().size());
    }

    // TC-02: Reject 6 attachments
    @Test
    void shouldRejectSixAttachments() {
        assertThrows(OperationFailure.class, () ->
                new MessageInput(
                        UUID.randomUUID(),
                        "Test message",
                        generateIds(6),
                        null,
                        null,
                        List.of()
                )
        );
    }

    // TC-03: Accept exactly 20 mentioned users
    @Test
    void shouldAcceptTwentyMentions() {
        var input = new MessageInput(
                UUID.randomUUID(),
                "Test message",
                List.of(),
                null,
                null,
                generateIds(20)
        );

        assertEquals(20, input.mentionUserIds().size());
    }

    // TC-04: Reject 21 mentioned users
    @Test
    void shouldRejectTwentyOneMentions() {
        assertThrows(OperationFailure.class, () ->
                new MessageInput(
                        UUID.randomUUID(),
                        "Test message",
                        List.of(),
                        null,
                        null,
                        generateIds(21)
                )
        );
    }
}
