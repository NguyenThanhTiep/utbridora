package vn.utbridora.auth.modules.internship.api;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;

import tools.jackson.databind.json.JsonMapper;
import vn.utbridora.auth.operations.OperationFailure;

import static org.junit.jupiter.api.Assertions.*;

class WeeklyReportReviewInputQaTest {

    private static final JsonMapper JSON = JsonMapper.builder().build();

    private static final String EMOJI = "\uD83D\uDE00";

    private Map<String, Object> validInput() {
        Map<String, Object> input = new LinkedHashMap<>();
        input.put("expectedVersion", 1L);
        input.put("comment", "Good work");
        return input;
    }

    private ReportDtos.ReportReview parse(Map<String, Object> input) {
        return ReportJson.review(JSON.writeValueAsString(input));
    }

    private void assertSchemaValidation(Executable action) {
        OperationFailure failure =
                assertThrows(OperationFailure.class, action);

        assertEquals(400, failure.status);
        assertEquals("SCHEMA_VALIDATION", failure.code);
    }

    private void assertRejectedComment(Object comment) {
        var input = validInput();
        input.put("comment", comment);

        assertSchemaValidation(() -> parse(input));
    }

    private void assertAcceptedComment(
            String inputComment,
            String expectedComment,
            int expectedLength) {

        var input = validInput();
        input.put("comment", inputComment);

        var result = parse(input);

        assertEquals(1L, result.expectedVersion());
        assertEquals(expectedComment, result.comment());
        assertEquals(
                expectedLength,
                result.comment().codePointCount(
                        0, result.comment().length()));
    }

    // TC01
    @Test
    void rejectsNullComment() {
        assertRejectedComment(null);
    }

    // TC02
    @Test
    void rejectsEmptyComment() {
        assertRejectedComment("");
    }

    // TC03
    @Test
    void rejectsUnicodeWhitespaceOnlyComment() {
        assertRejectedComment("\u00A0\u3000 \t\n");
    }

    // TC04
    @Test
    void acceptsCommentWithOneAsciiCharacter() {
        assertAcceptedComment("A", "A", 1);
    }

    // TC05
    @Test
    void acceptsCommentWith1999AsciiCharacters() {
        String comment = "A".repeat(1999);

        assertAcceptedComment(comment, comment, 1999);
    }

    // TC06
    @Test
    void acceptsCommentWith2000AsciiCharacters() {
        String comment = "A".repeat(2000);

        assertAcceptedComment(comment, comment, 2000);
    }

    // TC07
    @Test
    void rejectsCommentWith2001AsciiCharacters() {
        assertRejectedComment("A".repeat(2001));
    }

    // TC08
    @Test
    void acceptsCommentWith1999UnicodeCodePoints() {
        String comment = EMOJI.repeat(1999);

        assertAcceptedComment(comment, comment, 1999);
    }

    // TC09
    @Test
    void acceptsCommentWith2000UnicodeCodePoints() {
        String comment = EMOJI.repeat(2000);

        assertAcceptedComment(comment, comment, 2000);
    }

    // TC10
    @Test
    void rejectsCommentWith2001UnicodeCodePoints() {
        assertRejectedComment(EMOJI.repeat(2001));
    }

    // TC11
    @Test
    void normalizesUnicodeWhitespaceBeforeCheckingLength() {
        String comment = "A".repeat(2000);
        String padded = "\u00A0\u3000" + comment + "\u3000\u00A0";

        assertAcceptedComment(padded, comment, 2000);
    }

    // TC12
    @Test
    void rejectsNumericComment() {
        assertRejectedComment(123);
    }

    // TC13
    @Test
    void rejectsBooleanComment() {
        assertRejectedComment(true);
    }

    // TC14
    @Test
    void rejectsArrayComment() {
        assertRejectedComment(List.of("Good"));
    }

    // TC15
    @Test
    void rejectsObjectComment() {
        assertRejectedComment(Map.of("text", "Good"));
    }

    // TC16
    @Test
    void rejectsMissingComment() {
        var input = validInput();
        input.remove("comment");

        assertSchemaValidation(() -> parse(input));
    }

    // TC17
    @Test
    void rejectsUnexpectedReviewerUserId() {
        var input = validInput();

        input.put(
                "reviewerUserId",
                "00000000-0000-4000-8000-000000000081");

        assertSchemaValidation(() -> parse(input));
    }

    // TC18
    @Test
    void rejectsDuplicateCommentKey() {
        String body = """
                {
                    "expectedVersion": 1,
                    "comment": "First comment",
                    "comment": "Second comment"
                }
                """;

        assertSchemaValidation(() -> ReportJson.review(body));
    }
}
