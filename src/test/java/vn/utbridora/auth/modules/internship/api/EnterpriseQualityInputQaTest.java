package vn.utbridora.auth.modules.internship.api;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import vn.utbridora.auth.operations.OperationFailure;

import static org.junit.jupiter.api.Assertions.*;
import static vn.utbridora.auth.modules.internship.api.InternshipOperationsDtos.*;

class EnterpriseQualityInputQaTest {

    private static final UUID ENTERPRISE_ID =
            UUID.fromString("00000000-0000-4000-8000-000000000001");
    private static final UUID TERM_ID =
            UUID.fromString("00000000-0000-4000-8000-000000000002");
    private static final UUID TEMPLATE_ID =
            UUID.fromString("00000000-0000-4000-8000-000000000003");

    private static EnterpriseRating rating(int stars, String comment) {
        return new EnterpriseRating("MENTOR_SUPPORT", stars, comment);
    }

    private static EnterpriseQualityInput input(
            List<EnterpriseRating> ratings, String note) {
        return new EnterpriseQualityInput(
                ENTERPRISE_ID, TERM_ID, TEMPLATE_ID,
                1L, ratings, note);
    }

    private static List<EnterpriseRating> ratings(int count) {
        var result = new ArrayList<EnterpriseRating>();
        for (int i = 0; i < count; i++) {
            result.add(new EnterpriseRating("CRITERION_" + i, 3, null));
        }
        return result;
    }

    private static void assertSchemaRejected(
            org.junit.jupiter.api.function.Executable action) {
        var error = assertThrows(OperationFailure.class, action);
        assertEquals(400, error.status);
        assertEquals("SCHEMA_VALIDATION", error.code);
    }

    private static void assertRubricRejected(
            org.junit.jupiter.api.function.Executable action) {
        var error = assertThrows(OperationFailure.class, action);
        assertEquals(422, error.status);
        assertEquals("ENTERPRISE_RUBRIC_INVALID", error.code);
    }

    // TC01
    @Test
    void acceptsMinimumOneStar() {
        assertEquals(1, rating(1, null).stars());
    }

    // TC02
    @Test
    void rejectsSixStars() {
        assertRubricRejected(() -> rating(6, null));
    }

    // TC03
    @Test
    void rejectsNullRatings() {
        assertSchemaRejected(() -> input(null, null));
    }

    // TC04
    @Test
    void rejectsEmptyRatings() {
        assertSchemaRejected(() -> input(List.of(), null));
    }

    // TC05
    @Test
    void acceptsOneRating() {
        assertEquals(1, input(ratings(1), null).ratings().size());
    }

    // TC06
    @Test
    void acceptsMaximum100Ratings() {
        assertEquals(100, input(ratings(100), null).ratings().size());
    }

    // TC07
    @Test
    void rejects101Ratings() {
        assertSchemaRejected(() -> input(ratings(101), null));
    }

    // TC08
    @Test
    void rejectsNullRatingElement() {
        var values = new ArrayList<EnterpriseRating>();
        values.add(rating(3, null));
        values.add(null);
        assertSchemaRejected(() -> input(values, null));
    }

    // TC09
    @Test
    void acceptsNoteWith1999AsciiCharacters() {
        String note = "A".repeat(1999);
        assertEquals(note, input(ratings(1), note).note());
    }

    // TC10
    @Test
    void acceptsNoteWith2000AsciiCharacters() {
        String note = "A".repeat(2000);
        assertEquals(note, input(ratings(1), note).note());
    }

    // TC11
    @Test
    void rejectsNoteWith2001AsciiCharacters() {
        assertSchemaRejected(
                () -> input(ratings(1), "A".repeat(2001)));
    }

    // TC12
    @Test
    void acceptsNoteWith2000UnicodeCodePoints() {
        String note = "\uD83D\uDE00".repeat(2000);
        assertEquals(2000, note.codePointCount(0, note.length()));
        assertEquals(note, input(ratings(1), note).note());
    }

    // TC13
    @Test
    void rejectsNoteWith2001UnicodeCodePoints() {
        String note = "\uD83D\uDE00".repeat(2001);
        assertEquals(2001, note.codePointCount(0, note.length()));
        assertSchemaRejected(() -> input(ratings(1), note));
    }

    // TC14
    @Test
    void acceptsCommentWith2000AsciiCharacters() {
        String comment = "A".repeat(2000);
        assertEquals(comment, rating(3, comment).comment());
    }

    // TC15
    @Test
    void rejectsCommentWith2001AsciiCharacters() {
        assertRubricRejected(
                () -> rating(3, "A".repeat(2001)));
    }

    // TC16
    @Test
    void acceptsCommentWith2000UnicodeCodePoints() {
        String comment = "\uD83D\uDE00".repeat(2000);
        assertEquals(2000, comment.codePointCount(0, comment.length()));
        assertEquals(comment, rating(3, comment).comment());
    }

    // TC17
    @Test
    void rejectsCommentWith2001UnicodeCodePoints() {
        String comment = "\uD83D\uDE00".repeat(2001);
        assertEquals(2001, comment.codePointCount(0, comment.length()));
        assertRubricRejected(() -> rating(3, comment));
    }
}
