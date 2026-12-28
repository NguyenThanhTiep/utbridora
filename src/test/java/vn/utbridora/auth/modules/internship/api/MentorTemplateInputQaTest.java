package vn.utbridora.auth.modules.internship.api;

import java.util.stream.Collectors;
import java.util.stream.IntStream;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;

import vn.utbridora.auth.operations.OperationFailure;

import static org.junit.jupiter.api.Assertions.*;

class MentorTemplateInputQaTest {

    private static final String CASE_ID =
        "\"00000000-0000-4000-8000-000000000001\"";

    private static String criterion(String code, String weight) {
        return "{\"criterionCode\":\"" + code
            + "\",\"label\":\"Quality\",\"weight\":" + weight + "}";
    }

    private static String criteria(String... values) {
        return "[" + String.join(",", values) + "]";
    }

    private static String body(
        String caseId, String name, String criteria
    ) {
        return "{\"caseId\":" + caseId
            + ",\"name\":" + name
            + ",\"criteria\":" + criteria + "}";
    }

    private static String validCriteria() {
        return criteria(criterion("A", "100"));
    }

    private static String quoted(String value) {
        return "\"" + value + "\"";
    }

    private static String multipleCriteria(int count) {
        return IntStream.range(0, count)
            .mapToObj(i -> criterion(
                "C" + i,
                i == 0 ? String.valueOf(101 - count) : "1"
            ))
            .collect(Collectors.joining(",", "[", "]"));
    }

    private static void invalid(Executable call) {
        var error = assertThrows(OperationFailure.class, call);
        assertEquals(400, error.status);
        assertEquals("SCHEMA_VALIDATION", error.code);
    }

    @Test
    void rejectsNullCaseId() {
        invalid(() -> EvaluationJson.template(
            body("null", quoted("Evaluation"), validCriteria())
        ));
    }

    @Test
    void rejectsNullName() {
        invalid(() -> EvaluationJson.template(
            body(CASE_ID, "null", validCriteria())
        ));
    }

    @Test
    void acceptsNameWith159Characters() {
        assertDoesNotThrow(() -> EvaluationJson.template(
            body(CASE_ID, quoted("A".repeat(159)), validCriteria())
        ));
    }

    @Test
    void acceptsNameWith160Characters() {
        assertDoesNotThrow(() -> EvaluationJson.template(
            body(CASE_ID, quoted("A".repeat(160)), validCriteria())
        ));
    }

    @Test
    void rejectsNameWith161Characters() {
        invalid(() -> EvaluationJson.template(
            body(CASE_ID, quoted("A".repeat(161)), validCriteria())
        ));
    }

    @Test
    void acceptsNameWith160UnicodeCodePoints() {
        String value = new String(Character.toChars(0x1F600))
            .repeat(160);

        assertDoesNotThrow(() -> EvaluationJson.template(
            body(CASE_ID, quoted(value), validCriteria())
        ));
    }

    @Test
    void rejectsNameWith161UnicodeCodePoints() {
        String value = new String(Character.toChars(0x1F600))
            .repeat(161);

        invalid(() -> EvaluationJson.template(
            body(CASE_ID, quoted(value), validCriteria())
        ));
    }

    @Test
    void rejectsNullCriteria() {
        invalid(() -> EvaluationJson.template(
            body(CASE_ID, quoted("Evaluation"), "null")
        ));
    }

    @Test
    void rejectsEmptyCriteria() {
        invalid(() -> EvaluationJson.template(
            body(CASE_ID, quoted("Evaluation"), "[]")
        ));
    }

    @Test
    void accepts99Criteria() {
        var result = EvaluationJson.template(
            body(CASE_ID, quoted("Evaluation"), multipleCriteria(99))
        );

        assertEquals(99, result.criteria().size());
    }

    @Test
    void accepts100Criteria() {
        var result = EvaluationJson.template(
            body(CASE_ID, quoted("Evaluation"), multipleCriteria(100))
        );

        assertEquals(100, result.criteria().size());
    }

    @Test
    void rejects101Criteria() {
        String values = IntStream.range(0, 101)
            .mapToObj(i -> criterion(
                "C" + i,
                i == 0 ? "99" : "0.01"
            ))
            .collect(Collectors.joining(",", "[", "]"));

        invalid(() -> EvaluationJson.template(
            body(CASE_ID, quoted("Evaluation"), values)
        ));
    }

    @Test
    void rejectsNullCriterionElement() {
        invalid(() -> EvaluationJson.template(
            body(CASE_ID, quoted("Evaluation"),
                criteria(criterion("A", "100"), "null"))
        ));
    }

    @Test
    void rejectsZeroWeight() {
        invalid(() -> EvaluationJson.template(
            body(CASE_ID, quoted("Evaluation"),
                criteria(
                    criterion("A", "0"),
                    criterion("B", "100")
                ))
        ));
    }

    @Test
    void rejectsNegativeWeight() {
        invalid(() -> EvaluationJson.template(
            body(CASE_ID, quoted("Evaluation"),
                criteria(
                    criterion("A", "-0.01"),
                    criterion("B", "100.01")
                ))
        ));
    }

    @Test
    void acceptsMinimumPositiveWeight() {
        assertDoesNotThrow(() -> EvaluationJson.template(
            body(CASE_ID, quoted("Evaluation"),
                criteria(
                    criterion("A", "0.01"),
                    criterion("B", "99.99")
                ))
        ));
    }

    @Test
    void rejectsWeightAbove100() {
        invalid(() -> EvaluationJson.template(
            body(CASE_ID, quoted("Evaluation"),
                criteria(criterion("A", "100.01")))
        ));
    }

    @Test
    void rejectsWeightWithThreeDecimalPlaces() {
        invalid(() -> EvaluationJson.template(
            body(CASE_ID, quoted("Evaluation"),
                criteria(
                    criterion("A", "49.999"),
                    criterion("B", "50.001")
                ))
        ));
    }
}
