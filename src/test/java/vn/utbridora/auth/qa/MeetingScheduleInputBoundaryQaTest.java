package vn.utbridora.auth.qa;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.Test;

import vn.utbridora.auth.meetings.MeetingInputs;
import vn.utbridora.auth.operations.OperationFailure;

import static org.junit.jupiter.api.Assertions.*;

class MeetingScheduleInputBoundaryQaTest {

    private static final long MAX_SAFE = 9_007_199_254_740_991L;

    private static final Instant START =
            Instant.parse("2026-12-31T03:00:00Z");

    private static final Instant END =
            START.plusSeconds(3600);

    private static final MeetingInputs.Owner OWNER =
            new MeetingInputs.Owner("GROUP", new UUID(0L, 100L));

    private static String unicodeText(int count) {
        return new String(Character.toChars(0x1F600)).repeat(count);
    }

    private static List<MeetingInputs.Participant> participants(int count) {
        List<MeetingInputs.Participant> result = new ArrayList<>();

        for (int i = 1; i <= count; i++) {
            result.add(new MeetingInputs.Participant(
                    new UUID(0L, i),
                    i == 1 ? "HOST" : "ATTENDEE"));
        }

        Collections.reverse(result);
        return result;
    }

    private static MeetingInputs.Create create(
            String title,
            List<MeetingInputs.Participant> people) {

        return new MeetingInputs.Create(
                OWNER, title, START, END, people);
    }

    private static MeetingInputs.Schedule schedule(
            Long version, String reason) {

        return new MeetingInputs.Schedule(
                version, "Weekly meeting", START, END,
                participants(2), reason);
    }

    private static void assertSchemaFailure(
            org.junit.jupiter.api.function.Executable action) {

        OperationFailure error =
                assertThrows(OperationFailure.class, action);

        assertEquals(400, error.status);
        assertEquals("SCHEMA_VALIDATION", error.code);
    }

    @Test
    void TC01_acceptsTitleWith160UnicodeCodePoints() {
        String title = unicodeText(160);

        MeetingInputs.Create input =
                create(title, participants(2));

        assertEquals(title, input.title());
        assertEquals(160, input.title().codePointCount(
                0, input.title().length()));
    }

    @Test
    void TC02_rejectsTitleWith161UnicodeCodePoints() {
        assertSchemaFailure(() ->
                create(unicodeText(161), participants(2)));
    }

    @Test
    void TC03_acceptsAndSortsFiftyParticipants() {
        var people = participants(50);
        var input = create("Weekly meeting", people);

        var expected = people.stream()
                .sorted(Comparator.comparing(
                        p -> p.userId().toString()))
                .toList();

        assertEquals(50, input.participants().size());
        assertEquals(expected, input.participants());

        assertEquals(1L, input.participants().stream()
                .filter(p -> "HOST".equals(p.role()))
                .count());

        assertEquals(50L, input.participants().stream()
                .map(MeetingInputs.Participant::userId)
                .distinct()
                .count());

        assertEquals(OWNER, input.owner());
        assertEquals(START, input.startsAt());
        assertEquals(END, input.endsAt());
    }

    @Test
    void TC04_rejectsFiftyOneParticipants() {
        assertSchemaFailure(() ->
                create("Weekly meeting", participants(51)));
    }

    @Test
    void TC05_rejectsSingleParticipant() {
        assertSchemaFailure(() ->
                create("Weekly meeting", participants(1)));
    }

    @Test
    void TC06_rejectsNullParticipantElement() {
        var people = participants(2);
        people.add(null);

        assertSchemaFailure(() ->
                create("Weekly meeting", people));
    }

    @Test
    void TC07_acceptsMaximumSafeExpectedVersionAtDtoLayer() {
        var input = schedule(MAX_SAFE, "Update meeting");

        assertEquals(MAX_SAFE, input.expectedVersion());
        assertEquals("Update meeting", input.reason());
    }

    @Test
    void TC08_rejectsExpectedVersionAboveMaximumSafe() {
        assertSchemaFailure(() ->
                schedule(MAX_SAFE + 1L, "Update meeting"));
    }

    @Test
    void TC09_rejectsNegativeAndNullExpectedVersion() {
        assertAll(
                () -> assertSchemaFailure(() ->
                        schedule(-1L, "Update meeting")),
                () -> assertSchemaFailure(() ->
                        schedule(null, "Update meeting"))
        );
    }

    @Test
    void TC10_acceptsReasonWith500UnicodeCodePoints() {
        String reason = unicodeText(500);

        var input = schedule(0L, reason);

        assertEquals(reason, input.reason());
        assertEquals(500, input.reason().codePointCount(
                0, input.reason().length()));
    }

    @Test
    void TC11_rejectsReasonWith501UnicodeCodePoints() {
        assertSchemaFailure(() ->
                schedule(1L, unicodeText(501)));
    }

    @Test
    void TC12_preservesParticipantSnapshotAfterInputMutation() {
        var people = participants(3);

        var expected = people.stream()
                .sorted(Comparator.comparing(
                        p -> p.userId().toString()))
                .toList();

        var input = create("Weekly meeting", people);

        people.clear();

        assertEquals(3, input.participants().size());
        assertEquals(expected, input.participants());

        assertThrows(UnsupportedOperationException.class,
                () -> input.participants().clear());

        assertEquals(expected, input.participants());
    }
}
