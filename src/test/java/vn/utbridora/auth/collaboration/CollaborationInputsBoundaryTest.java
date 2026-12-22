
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

    private MessageInput messageWithAttachments(int count) {
        return new MessageInput(
                UUID.randomUUID(),
                "Test message",
                generateIds(count),
                null,
                null,
                List.of()
        );
    }

    // TC-01: Accept 5 attachments
    @Test
    void shouldAcceptFiveAttachments() {
        assertEquals(5, messageWithAttachments(5).fileIds().size());
    }

    // TC-02: Accept 6 attachments under the new limit
    @Test
    void shouldAcceptSixAttachments() {
        assertEquals(6, messageWithAttachments(6).fileIds().size());
    }

    // TC-03: Accept 19 attachments
    @Test
    void shouldAcceptNineteenAttachments() {
        assertEquals(19, messageWithAttachments(19).fileIds().size());
    }

    // TC-04: Accept exactly 20 attachments
    @Test
    void shouldAcceptTwentyAttachments() {
        assertEquals(20, messageWithAttachments(20).fileIds().size());
    }

    // TC-05: Reject 21 attachments
    @Test
    void shouldRejectTwentyOneAttachments() {
        assertThrows(OperationFailure.class, () ->
                messageWithAttachments(21)
        );
    }

    // TC-06: Accept exactly 20 mentioned users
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

    // TC-07: Reject 21 mentioned users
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

    // TC-08: Accept message without attachments
    @Test
    void shouldAcceptZeroAttachments() {
        assertEquals(0, messageWithAttachments(0).fileIds().size());
    }

    // TC-09: Accept 19 mentioned users
    @Test
    void shouldAcceptNineteenMentions() {
        var input = new MessageInput(
                UUID.randomUUID(),
                "Test message",
                List.of(),
                null,
                null,
                generateIds(19)
        );

        assertEquals(19, input.mentionUserIds().size());
    }

    // TC-10: Reject 22 mentioned users
    @Test
    void shouldRejectTwentyTwoMentions() {
        assertThrows(OperationFailure.class, () ->
                new MessageInput(
                        UUID.randomUUID(),
                        "Test message",
                        List.of(),
                        null,
                        null,
                        generateIds(22)
                )
        );
    }
}
