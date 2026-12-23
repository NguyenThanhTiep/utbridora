package vn.utbridora.auth.basic;

import java.time.Instant;
import java.util.Base64;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import vn.utbridora.auth.meetings.MeetingCredentialCipher;
import vn.utbridora.auth.meetings.MeetingInputs;
import vn.utbridora.auth.operations.OperationFailure;

import static org.junit.jupiter.api.Assertions.*;

class BasicMeetingScheduleCipherTest {

    private static String validKeyBase64() {
        byte[] key = new byte[32];
        for (int i = 0; i < key.length; i++) {
            key[i] = (byte) (i + 11);
        }
        return Base64.getEncoder().encodeToString(key);
    }

    @Test
    void cipherRejectsInvalidKeysAndRoundTripsWithBoundAad() {
        assertThrows(IllegalStateException.class, () -> new MeetingCredentialCipher(""));
        assertThrows(IllegalStateException.class, () -> new MeetingCredentialCipher(Base64.getEncoder().encodeToString(new byte[16])));

        MeetingCredentialCipher cipher = new MeetingCredentialCipher(validKeyBase64());
        String aad = "user-1|meeting-1|session-1|gen-1|fence-1";

        String sealed1 = cipher.seal("livekit-jwt-token", aad);
        String sealed2 = cipher.seal("livekit-jwt-token", aad);
        assertNotEquals(sealed1, sealed2, "Each seal call must use a fresh 12-byte GCM nonce");
        assertEquals("livekit-jwt-token", cipher.open(sealed1, aad));
    }

    @Test
    void cipherFailsWith409WhenAadMismatchesOrCiphertextTampered() {
        MeetingCredentialCipher cipher = new MeetingCredentialCipher(validKeyBase64());
        String sealed = cipher.seal("livekit-jwt-token", "meeting-A");

        OperationFailure wrongAad = assertThrows(OperationFailure.class, () -> cipher.open(sealed, "meeting-B"));
        assertEquals(409, wrongAad.status);
        assertEquals("JOIN_CREDENTIAL_EXPIRED", wrongAad.code);

        OperationFailure malformed = assertThrows(OperationFailure.class, () -> cipher.open("not-a-sealed-value", "meeting-A"));
        assertEquals(409, malformed.status);
    }

    @Test
    void meetingCreateEnforcesSingleHostUniqueParticipantsAndMicrosecondPrecision() {
        UUID ownerId = UUID.randomUUID();
        UUID hostId = UUID.fromString("00000000-0000-0000-0000-000000000002");
        UUID attendeeId = UUID.fromString("00000000-0000-0000-0000-000000000001");
        Instant start = Instant.parse("2026-12-24T09:00:00Z");
        Instant end = Instant.parse("2026-12-24T10:00:00Z");

        var owner = new MeetingInputs.Owner("GROUP", ownerId);
        var created = new MeetingInputs.Create(
            owner, "Weekly Sync", start, end,
            List.of(new MeetingInputs.Participant(hostId, "HOST"), new MeetingInputs.Participant(attendeeId, "ATTENDEE"))
        );
        assertEquals(attendeeId, created.participants().getFirst().userId(), "Participants must be deterministically sorted by UUID");

        // Two hosts rejected
        assertThrows(OperationFailure.class, () -> new MeetingInputs.Create(
            owner, "Bad Hosts", start, end,
            List.of(new MeetingInputs.Participant(hostId, "HOST"), new MeetingInputs.Participant(attendeeId, "HOST"))
        ));

        // Sub-microsecond nanoseconds rejected
        assertThrows(OperationFailure.class, () -> new MeetingInputs.Create(
            owner, "Bad Nanos", start.plusNanos(5), end,
            List.of(new MeetingInputs.Participant(hostId, "HOST"), new MeetingInputs.Participant(attendeeId, "ATTENDEE"))
        ));

        // Invalid ownerType rejected
        assertThrows(OperationFailure.class, () -> new MeetingInputs.Owner("UNKNOWN_OWNER", ownerId));
    }

    @Test
    void rsvpEnforcesSuggestedTimeSymmetryWithProposeTimeResponse() {
        Instant suggested = Instant.parse("2026-12-25T08:30:00Z");

        assertDoesNotThrow(() -> new MeetingInputs.Rsvp(1L, "ACCEPT", null, "See you there"));
        assertDoesNotThrow(() -> new MeetingInputs.Rsvp(1L, "PROPOSE_TIME", suggested, "Move 30m later"));
        assertThrows(OperationFailure.class, () -> new MeetingInputs.Rsvp(1L, "PROPOSE_TIME", null, null));
        assertThrows(OperationFailure.class, () -> new MeetingInputs.Rsvp(1L, "DECLINE", suggested, null));
    }
}
