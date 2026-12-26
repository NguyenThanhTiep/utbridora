package vn.utbridora.auth.modules.internship.api;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import vn.utbridora.auth.operations.OperationFailure;

import static org.junit.jupiter.api.Assertions.*;
import static vn.utbridora.auth.modules.internship.api.InternshipOperationsDtos.*;

class CloseCaseInputQaTest {

    private static final String NORMAL = "NORMAL_COMPLETION";
    private static final String EARLY = "EARLY_TERMINATION";
    private static final String REF = "SCHOOL_DECISION_001";
    private static final String REASON = "SCHOOL_DECISION";

    private static CloseCase input(
            Long version, String decision,
            String decisionRef, String reasonCode) {
        return new CloseCase(
                version, decision, decisionRef, reasonCode);
    }

    private static void assertSchemaRejected(Executable action) {
        var error = assertThrows(OperationFailure.class, action);
        assertEquals(400, error.status);
        assertEquals("SCHEMA_VALIDATION", error.code);
    }

    // TC01
    @Test
    void rejectsNullExpectedVersion() {
        assertSchemaRejected(
                () -> input(null, NORMAL, REF, REASON));
    }

    // TC02
    @Test
    void rejectsNegativeExpectedVersion() {
        assertSchemaRejected(
                () -> input(-1L, NORMAL, REF, REASON));
    }

    // TC03
    @Test
    void rejectsExpectedVersionAboveMaximum() {
        assertSchemaRejected(
                () -> input(9007199254740992L, NORMAL, REF, REASON));
    }

    // TC04
    @Test
    void rejectsNullDecision() {
        assertSchemaRejected(
                () -> input(1L, null, REF, REASON));
    }

    // TC05
    @Test
    void rejectsEmptyDecision() {
        assertSchemaRejected(
                () -> input(1L, "", REF, REASON));
    }

    // TC06
    @Test
    void rejectsUnsupportedDecision() {
        assertSchemaRejected(
                () -> input(1L, "APPROVE", REF, REASON));
    }

    // TC07
    @Test
    void rejectsLowercaseDecision() {
        assertSchemaRejected(
                () -> input(1L, "normal_completion", REF, REASON));
    }

    // TC08
    @Test
    void acceptsNormalCompletion() {
        var result = input(1L, NORMAL, REF, REASON);
        assertEquals(NORMAL, result.decision());
        assertEquals(Long.valueOf(1L), result.expectedVersion());
        assertEquals(REF, result.decisionRef());
        assertEquals(REASON, result.reasonCode());
    }

    // TC09
    @Test
    void acceptsEarlyTermination() {
        var result = input(1L, EARLY, REF, REASON);
        assertEquals(EARLY, result.decision());
        assertEquals(REF, result.decisionRef());
        assertEquals(REASON, result.reasonCode());
    }

    // TC10
    @Test
    void rejectsNullDecisionRef() {
        assertSchemaRejected(
                () -> input(1L, NORMAL, null, REASON));
    }

    // TC11
    @Test
    void rejectsEmptyDecisionRef() {
        assertSchemaRejected(
                () -> input(1L, NORMAL, "", REASON));
    }

    // TC12
    @Test
    void acceptsOneCharacterDecisionRef() {
        var result = input(1L, NORMAL, "A", REASON);
        assertEquals("A", result.decisionRef());
    }

    // TC13
    @Test
    void acceptsDecisionRefWith119AsciiCharacters() {
        String ref = "A".repeat(119);
        assertEquals(ref,
                input(1L, NORMAL, ref, REASON).decisionRef());
    }

    // TC14
    @Test
    void acceptsDecisionRefWith120AsciiCharacters() {
        String ref = "A".repeat(120);
        assertEquals(ref,
                input(1L, NORMAL, ref, REASON).decisionRef());
    }

    // TC15
    @Test
    void rejectsDecisionRefWith121AsciiCharacters() {
        assertSchemaRejected(
                () -> input(1L, NORMAL, "A".repeat(121), REASON));
    }

    // TC16
    @Test
    void acceptsDecisionRefWith120UnicodeCodePoints() {
        String ref = "\uD83D\uDE00".repeat(120);
        assertEquals(120, ref.codePointCount(0, ref.length()));
        assertEquals(ref,
                input(1L, NORMAL, ref, REASON).decisionRef());
    }

    // TC17
    @Test
    void rejectsDecisionRefWith121UnicodeCodePoints() {
        String ref = "\uD83D\uDE00".repeat(121);
        assertEquals(121, ref.codePointCount(0, ref.length()));
        assertSchemaRejected(
                () -> input(1L, NORMAL, ref, REASON));
    }

    // TC18
    @Test
    void rejectsReasonCodeWithTwoCharacters() {
        assertSchemaRejected(
                () -> input(1L, NORMAL, REF, "AB"));
    }

    // TC19
    @Test
    void acceptsReasonCodeWith64Characters() {
        String reason = "A".repeat(64);
        assertEquals(reason,
                input(1L, NORMAL, REF, reason).reasonCode());
    }

    // TC20
    @Test
    void rejectsReasonCodeWith65Characters() {
        assertSchemaRejected(
                () -> input(1L, NORMAL, REF, "A".repeat(65)));
    }
}
