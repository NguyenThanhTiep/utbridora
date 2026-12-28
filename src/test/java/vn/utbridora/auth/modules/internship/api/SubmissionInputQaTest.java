package vn.utbridora.auth.modules.internship.api;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;
import vn.utbridora.auth.operations.OperationFailure;

import static org.junit.jupiter.api.Assertions.*;

class SubmissionInputQaTest {

    private static final JsonMapper JSON =
            JsonMapper.builder().build();

    private static final String URL =
            "https://example.test/submission";

    private static final String EMOJI = "\uD83D\uDE00";

    private static Map<String, Object> validInput() {
        var input = new LinkedHashMap<String, Object>();
        input.put("expectedAssignmentVersion", 2L);
        input.put("fileIds", List.of());
        input.put("url", URL);
        input.put("note", null);
        return input;
    }

    private static SubmissionDtos.SubmissionInput parse(
            Map<String, Object> input) {
        return SubmissionJson.submission(
                JSON.writeValueAsString(input));
    }

    private static void assertAcceptedNote(
            String rawNote, String expectedNote) {

        var input = validInput();
        input.put("note", rawNote);

        var result = assertDoesNotThrow(() -> parse(input));

        assertEquals(expectedNote, result.note());

        assertEquals(
                expectedNote.codePointCount(
                        0, expectedNote.length()),
                result.note().codePointCount(
                        0, result.note().length()));

        assertEquals(2L, result.expectedAssignmentVersion());
        assertEquals(List.of(), result.fileIds());
        assertEquals(URL, result.url());
    }

    private static void assertAcceptedFiles(int count) {

        List<UUID> expectedIds = IntStream
                .rangeClosed(1, count)
                .mapToObj(i -> new UUID(0L, i))
                .toList();

        var input = validInput();

        input.put("fileIds", expectedIds.stream()
                .map(UUID::toString)
                .toList());

        input.put("url", null);

        var result = assertDoesNotThrow(() -> parse(input));

        assertEquals(count, result.fileIds().size());
        assertEquals(expectedIds, result.fileIds());
        assertEquals(2L, result.expectedAssignmentVersion());
        assertNull(result.url());
        assertNull(result.note());
    }

    // TC01
    @Test
    void acceptsEmptyNote() {
        assertAcceptedNote("", "");
    }

    // TC02
    @Test
    void normalizesUnicodeWhitespaceOnlyNoteToEmpty() {
        assertAcceptedNote("\u00A0\u3000 \t\n", "");
    }

    // TC03
    @Test
    void acceptsNoteWithOneAsciiCharacter() {
        assertAcceptedNote("A", "A");
    }

    // TC04
    @Test
    void acceptsNoteWith1999AsciiCharacters() {
        String note = "A".repeat(1999);
        assertAcceptedNote(note, note);
    }

    // TC05
    @Test
    void acceptsNoteWith2000AsciiCharacters() {
        String note = "A".repeat(2000);
        assertAcceptedNote(note, note);
    }

    // TC06
    @Test
    void acceptsNoteWith1999UnicodeCodePoints() {
        String note = EMOJI.repeat(1999);
        assertAcceptedNote(note, note);
    }

    // TC07
    @Test
    void acceptsNoteWith2000UnicodeCodePoints() {
        String note = EMOJI.repeat(2000);
        assertAcceptedNote(note, note);
    }

    // TC08
    @Test
    void rejectsNoteWith2001UnicodeCodePoints() {
        var input = validInput();
        input.put("note", EMOJI.repeat(2001));

        var error = assertThrows(
                OperationFailure.class,
                () -> parse(input));

        assertEquals(400, error.status);
        assertEquals("SCHEMA_VALIDATION", error.code);
    }

    // TC09
    @Test
    void normalizesWhitespaceAroundMaximumLengthNote() {
        String expected = "A".repeat(2000);
        String raw = "\u00A0\u3000"
                + expected
                + "\u3000\u00A0";

        assertAcceptedNote(raw, expected);
    }

    // TC10
    @Test
    void acceptsSubmissionWithOneFile() {
        assertAcceptedFiles(1);
    }

    // TC11
    @Test
    void acceptsSubmissionWith19DistinctFiles() {
        assertAcceptedFiles(19);
    }

    // TC12
    @Test
    void acceptsSubmissionWith20DistinctFiles() {
        assertAcceptedFiles(20);
    }
}
