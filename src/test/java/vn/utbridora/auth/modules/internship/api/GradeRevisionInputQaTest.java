package vn.utbridora.auth.modules.internship.api;

import java.util.LinkedHashMap;
import java.util.Map;

import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;
import vn.utbridora.auth.operations.OperationFailure;

import static org.junit.jupiter.api.Assertions.*;
import static vn.utbridora.auth.modules.internship.api.GradeDtos.*;

class GradeRevisionInputQaTest {

    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final String EMOJI =
        new String(Character.toChars(0x1F600));

    private Map<String, Object> validBody() {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("expectedVersion", 1L);
        body.put("decisionRef", "DECISION_01");
        body.put("reasonCode", "GRADE_CORRECTION");
        return body;
    }

    private CreateEvaluationRevision parse(String json) {
        return GradeController.parse(
            json, CreateEvaluationRevision.class
        );
    }

    private String request(String decisionRef, String reasonCode) {
        Map<String, Object> body = validBody();
        body.put("decisionRef", decisionRef);
        body.put("reasonCode", reasonCode);
        return JSON.writeValueAsString(body);
    }

    private void accepts(String decisionRef, String reasonCode) {
        CreateEvaluationRevision result =
            parse(request(decisionRef, reasonCode));

        assertAll(
            () -> assertEquals(
                Long.valueOf(1L), result.expectedVersion()
            ),
            () -> assertEquals(
                decisionRef, result.decisionRef()
            ),
            () -> assertEquals(
                reasonCode, result.reasonCode()
            ),
            () -> assertEquals(
                decisionRef.codePointCount(0, decisionRef.length()),
                result.decisionRef().codePointCount(
                    0, result.decisionRef().length()
                )
            )
        );
    }

    private void rejects(String json) {
        OperationFailure error = assertThrows(
            OperationFailure.class,
            () -> parse(json)
        );

        assertAll(
            () -> assertEquals(400, error.status),
            () -> assertEquals("SCHEMA_VALIDATION", error.code)
        );
    }

    // TC01
    @Test
    void rejectsEmptyDecisionReference() {
        rejects(request("", "GRADE_CORRECTION"));
    }

    // TC02
    @Test
    void rejectsUnicodeWhitespaceOnlyDecisionReference() {
        rejects(request("\u2003\u3000", "GRADE_CORRECTION"));
    }

    // TC03
    @Test
    void acceptsDecisionReferenceWithOneCharacter() {
        accepts("A", "GRADE_CORRECTION");
    }

    // TC04
    @Test
    void acceptsDecisionReferenceWith119Characters() {
        accepts("A".repeat(119), "GRADE_CORRECTION");
    }

    // TC05
    @Test
    void acceptsDecisionReferenceWith120Characters() {
        accepts("A".repeat(120), "GRADE_CORRECTION");
    }

    // TC06
    @Test
    void rejectsDecisionReferenceWith121Characters() {
        rejects(request("A".repeat(121), "GRADE_CORRECTION"));
    }

    // TC07
    @Test
    void acceptsDecisionReferenceWith120UnicodeCodePoints() {
        accepts(EMOJI.repeat(120), "GRADE_CORRECTION");
    }

    // TC08
    @Test
    void rejectsDecisionReferenceWith121UnicodeCodePoints() {
        rejects(request(EMOJI.repeat(121), "GRADE_CORRECTION"));
    }

    // TC09
    @Test
    void rejectsReasonCodeWithTwoCharacters() {
        rejects(request("DECISION_01", "AB"));
    }

    // TC10
    @Test
    void acceptsReasonCodeWithThreeCharacters() {
        accepts("DECISION_01", "ABC");
    }

    // TC11
    @Test
    void acceptsReasonCodeWith63Characters() {
        accepts("DECISION_01", "A".repeat(63));
    }

    // TC12
    @Test
    void acceptsReasonCodeWith64Characters() {
        accepts("DECISION_01", "A".repeat(64));
    }

    // TC13
    @Test
    void rejectsReasonCodeWith65Characters() {
        rejects(request("DECISION_01", "A".repeat(65)));
    }

    // TC14
    @Test
    void acceptsReasonCodeWithUppercaseDigitsAndUnderscore() {
        accepts("DECISION_01", "GRADE_01");
    }

    // TC15
    @Test
    void rejectsLowercaseReasonCode() {
        rejects(request("DECISION_01", "grade_correction"));
    }

    // TC16
    @Test
    void rejectsReasonCodeContainingHyphen() {
        rejects(request("DECISION_01", "GRADE-CORRECTION"));
    }

    // TC17
    @Test
    void rejectsReasonCodeWithSurroundingWhitespace() {
        rejects(request("DECISION_01", " GRADE_CORRECTION "));
    }

    // TC18
    @Test
    void rejectsMissingReasonCode() {
        Map<String, Object> body = validBody();
        body.remove("reasonCode");
        rejects(JSON.writeValueAsString(body));
    }

    // TC19
    @Test
    void rejectsUnexpectedStateField() {
        Map<String, Object> body = validBody();
        body.put("state", "DRAFT");
        rejects(JSON.writeValueAsString(body));
    }

    // TC20
    @Test
    void rejectsDuplicateReasonCode() {
        rejects("""
            {
                "expectedVersion": 1,
                "decisionRef": "DECISION_01",
                "reasonCode": "GRADE_CORRECTION",
                "reasonCode": "GRADE_01"
            }
            """);
    }
}
