package vn.utbridora.auth.modules.internship.api;

import java.util.LinkedHashMap;
import java.util.Map;

import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;
import vn.utbridora.auth.operations.OperationFailure;

import static org.junit.jupiter.api.Assertions.*;
import static vn.utbridora.auth.modules.internship.api.SubmissionDtos.ReviewVerdict;

class SubmissionReviewInputQaTest {

    private static final JsonMapper JSON =
            JsonMapper.builder().build();

    private static final long VERSION = 3L;
    private static final String EMOJI = "\uD83D\uDCC4";

    private static Map<String, Object> request(
            ReviewVerdict verdict, String comment) {

        var fields = new LinkedHashMap<String, Object>();
        fields.put("expectedAssignmentVersion", VERSION);
        fields.put("verdict", verdict.name());
        fields.put("comment", comment);
        return fields;
    }

    private static void assertAccepted(
            ReviewVerdict verdict,
            String input,
            String expected,
            int expectedLength) {

        var result = SubmissionJson.review(
                JSON.writeValueAsString(request(verdict, input)));

        assertAll(
                () -> assertEquals(
                        VERSION, result.expectedAssignmentVersion()),
                () -> assertEquals(verdict, result.verdict()),
                () -> assertEquals(expected, result.comment()),
                () -> assertEquals(
                        expectedLength,
                        result.comment().codePointCount(
                                0, result.comment().length()))
        );
    }

    private static void assertRejected(
            ReviewVerdict verdict, String comment) {

        var error = assertThrows(
                OperationFailure.class,
                () -> SubmissionJson.review(
                        JSON.writeValueAsString(
                                request(verdict, comment))));

        assertAll(
                () -> assertEquals(400, error.status),
                () -> assertEquals("SCHEMA_VALIDATION", error.code)
        );
    }

    // TC01
    @Test
    void rejectsEmptyAcceptComment() {
        assertRejected(ReviewVerdict.ACCEPT, "");
    }

    // TC02
    @Test
    void rejectsUnicodeWhitespaceOnlyRevisionComment() {
        assertRejected(
                ReviewVerdict.REQUEST_REVISION,
                "\u00A0\u3000");
    }

    // TC03
    @Test
    void acceptsOneAsciiCharacterForAccept() {
        assertAccepted(ReviewVerdict.ACCEPT, "A", "A", 1);
    }

    // TC04
    @Test
    void acceptsOneAsciiCharacterForRevision() {
        assertAccepted(
                ReviewVerdict.REQUEST_REVISION, "A", "A", 1);
    }

    // TC05
    @Test
    void accepts1999AsciiCharactersForAccept() {
        String comment = "A".repeat(1999);
        assertAccepted(
                ReviewVerdict.ACCEPT, comment, comment, 1999);
    }

    // TC06
    @Test
    void accepts2000AsciiCharactersForAccept() {
        String comment = "A".repeat(2000);
        assertAccepted(
                ReviewVerdict.ACCEPT, comment, comment, 2000);
    }

    // TC07
    @Test
    void rejects2001AsciiCharactersForAccept() {
        assertRejected(
                ReviewVerdict.ACCEPT, "A".repeat(2001));
    }

    // TC08
    @Test
    void accepts1999AsciiCharactersForRevision() {
        String comment = "A".repeat(1999);
        assertAccepted(
                ReviewVerdict.REQUEST_REVISION,
                comment, comment, 1999);
    }

    // TC09
    @Test
    void accepts2000AsciiCharactersForRevision() {
        String comment = "A".repeat(2000);
        assertAccepted(
                ReviewVerdict.REQUEST_REVISION,
                comment, comment, 2000);
    }

    // TC10
    @Test
    void rejects2001AsciiCharactersForRevision() {
        assertRejected(
                ReviewVerdict.REQUEST_REVISION,
                "A".repeat(2001));
    }

    // TC11
    @Test
    void accepts2000UnicodeCodePointsForAccept() {
        String comment = EMOJI.repeat(2000);
        assertAccepted(
                ReviewVerdict.ACCEPT, comment, comment, 2000);
    }

    // TC12
    @Test
    void rejects2001UnicodeCodePointsForAccept() {
        assertRejected(
                ReviewVerdict.ACCEPT, EMOJI.repeat(2001));
    }

    // TC13
    @Test
    void accepts1999UnicodeCodePointsForRevision() {
        String comment = EMOJI.repeat(1999);
        assertAccepted(
                ReviewVerdict.REQUEST_REVISION,
                comment, comment, 1999);
    }

    // TC14
    @Test
    void accepts2000UnicodeCodePointsForRevision() {
        String comment = EMOJI.repeat(2000);
        assertAccepted(
                ReviewVerdict.REQUEST_REVISION,
                comment, comment, 2000);
    }

    // TC15
    @Test
    void rejects2001UnicodeCodePointsForRevision() {
        assertRejected(
                ReviewVerdict.REQUEST_REVISION,
                EMOJI.repeat(2001));
    }

    // TC16
    @Test
    void normalizesUnicodeWhitespaceAroundMaximumComment() {
        String expected = "A".repeat(2000);
        String input = "\u00A0" + expected + "\u3000";

        assertAccepted(
                ReviewVerdict.ACCEPT, input, expected, 2000);
    }
}
