package vn.utbridora.auth.modules.internship.api;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import vn.utbridora.auth.operations.OperationFailure;

import static org.junit.jupiter.api.Assertions.*;

class MentorTemplateVersionInputQaTest {

    private static final String VALID_INPUT =
        "\"caseId\":\"00000000-0000-4000-8000-000000000001\","
        + "\"name\":\"Mentor Evaluation V2\","
        + "\"criteria\":[{\"criterionCode\":\"A\","
        + "\"label\":\"Quality\",\"weight\":100}]";

    private static String body(String version) {
        return "{" + VALID_INPUT
            + ",\"expectedVersion\":" + version + "}";
    }

    private static void invalid(Executable call) {
        var error = assertThrows(OperationFailure.class, call);
        assertEquals(400, error.status);
        assertEquals("SCHEMA_VALIDATION", error.code);
    }

    // TC01
    @Test
    void rejectsNullExpectedVersion() {
        invalid(() -> EvaluationJson.templateVersion(body("null")));
    }

    // TC02
    @Test
    void rejectsMissingExpectedVersion() {
        invalid(() -> EvaluationJson.templateVersion(
            "{" + VALID_INPUT + "}"));
    }

    // TC03
    @Test
    void rejectsNegativeExpectedVersion() {
        invalid(() -> EvaluationJson.templateVersion(body("-1")));
    }

    // TC04
    @Test
    void acceptsExpectedVersionOne() {
        var result = EvaluationJson.templateVersion(body("1"));
        assertEquals(1L, result.expectedVersion().longValue());
        assertNotNull(result.input());
    }

    // TC05
    @Test
    void acceptsExpectedVersionTwo() {
        var result = EvaluationJson.templateVersion(body("2"));
        assertEquals(2L, result.expectedVersion().longValue());
        assertNotNull(result.input());
    }

    // TC06
    @Test
    void acceptsExpectedVersionBelowMaximum() {
        var result = EvaluationJson.templateVersion(
            body("9007199254740990"));
        assertEquals(
            9007199254740990L,
            result.expectedVersion().longValue());
        assertNotNull(result.input());
    }

    // TC07
    @Test
    void rejectsExpectedVersionAboveMaximum() {
        invalid(() -> EvaluationJson.templateVersion(
            body("9007199254740992")));
    }

    // TC08
    @Test
    void rejectsStringExpectedVersion() {
        invalid(() -> EvaluationJson.templateVersion(body("\"1\"")));
    }

    // TC09
    @Test
    void rejectsDecimalExpectedVersion() {
        invalid(() -> EvaluationJson.templateVersion(body("1.5")));
    }

    // TC10
    @Test
    void rejectsBooleanExpectedVersion() {
        invalid(() -> EvaluationJson.templateVersion(body("true")));
    }

    // TC11
    @Test
    void rejectsArrayExpectedVersion() {
        invalid(() -> EvaluationJson.templateVersion(body("[1]")));
    }

    // TC12
    @Test
    void rejectsObjectExpectedVersion() {
        invalid(() -> EvaluationJson.templateVersion(
            body("{\"value\":1}")));
    }

    // TC13
    @Test
    void rejectsDuplicateExpectedVersion() {
        invalid(() -> EvaluationJson.templateVersion(
            "{" + VALID_INPUT
            + ",\"expectedVersion\":1,\"expectedVersion\":2}"));
    }

    // TC14
    @Test
    void rejectsMissingCaseId() {
        String json = "{\"name\":\"Mentor Evaluation V2\","
            + "\"criteria\":[{\"criterionCode\":\"A\","
            + "\"label\":\"Quality\",\"weight\":100}],"
            + "\"expectedVersion\":1}";

        invalid(() -> EvaluationJson.templateVersion(json));
    }

    // TC15
    @Test
    void rejectsIncorrectNestedInputStructure() {
        String json = "{\"expectedVersion\":1,\"input\":{"
            + VALID_INPUT + "}}";

        invalid(() -> EvaluationJson.templateVersion(json));
    }

    // TC16
    @Test
    void rejectsUnsupportedJsonField() {
        String json = "{" + VALID_INPUT
            + ",\"expectedVersion\":1,\"published\":true}";

        invalid(() -> EvaluationJson.templateVersion(json));
    }
}
