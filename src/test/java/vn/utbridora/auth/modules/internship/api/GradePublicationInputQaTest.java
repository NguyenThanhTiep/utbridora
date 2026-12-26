package vn.utbridora.auth.modules.internship.api;

import org.junit.jupiter.api.Test;
import vn.utbridora.auth.operations.OperationFailure;

import static vn.utbridora.auth.modules.internship.api.GradeDtos.PublishEvaluation;
import static org.junit.jupiter.api.Assertions.*;

class GradePublicationInputQaTest {

    private void assertRejected(Long version, String reference) {
        OperationFailure error = assertThrows(
            OperationFailure.class,
            () -> new PublishEvaluation(version, reference)
        );

        assertEquals(400, error.status);
        assertEquals("SCHEMA_VALIDATION", error.code);
    }

    // TC01
    @Test
    void rejectsNullVersion() {
        assertRejected(null, "DECISION");
    }

    // TC02
    @Test
    void rejectsNegativeVersion() {
        assertRejected(-1L, "DECISION");
    }

    // TC03
    @Test
    void rejectsVersionAboveMaximum() {
        assertRejected(9_007_199_254_740_992L, "DECISION");
    }

    // TC04
    @Test
    void rejectsNullDecisionRef() {
        assertRejected(1L, null);
    }

    // TC05
    @Test
    void rejectsEmptyDecisionRef() {
        assertRejected(1L, "");
    }

    // TC06
    @Test
    void rejectsWhitespaceOnlyDecisionRef() {
        assertRejected(1L, " \t\n\u00A0 ");
    }

    // TC07
    @Test
    void acceptsDecisionRefWith1Character() {
        var input = new PublishEvaluation(1L, "A");
        assertEquals("A", input.decisionRef());
        assertEquals(1L, input.expectedVersion());
    }

    // TC08
    @Test
    void acceptsDecisionRefWith119Characters() {
        String reference = "A".repeat(119);
        var input = new PublishEvaluation(1L, reference);
        assertEquals(reference, input.decisionRef());
    }

    // TC09
    @Test
    void acceptsDecisionRefWith120Characters() {
        String reference = "A".repeat(120);
        var input = new PublishEvaluation(1L, reference);
        assertEquals(reference, input.decisionRef());
    }

    // TC10
    @Test
    void rejectsDecisionRefWith121Characters() {
        assertRejected(1L, "A".repeat(121));
    }

    // TC11
    @Test
    void acceptsDecisionRefWith120UnicodeCodePoints() {
        String reference = "\uD83D\uDE00".repeat(120);

        assertEquals(
            120,
            reference.codePointCount(0, reference.length())
        );

        var input = new PublishEvaluation(1L, reference);
        assertEquals(reference, input.decisionRef());
    }

    // TC12
    @Test
    void rejectsDecisionRefWith121UnicodeCodePoints() {
        String reference = "\uD83D\uDE00".repeat(121);

        assertEquals(
            121,
            reference.codePointCount(0, reference.length())
        );

        assertRejected(1L, reference);
    }

    // TC13
    @Test
    void trimsUnicodeWhitespaceFromDecisionRef() {
        var input = new PublishEvaluation(
            1L,
            "\u00A0\u2003DECISION\u2003\u00A0"
        );

        assertEquals("DECISION", input.decisionRef());
    }
}
