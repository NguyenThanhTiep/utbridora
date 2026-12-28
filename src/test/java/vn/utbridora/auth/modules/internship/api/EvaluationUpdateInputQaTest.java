package vn.utbridora.auth.modules.internship.api;

import java.math.BigDecimal;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import vn.utbridora.auth.operations.OperationFailure;

import static org.junit.jupiter.api.Assertions.*;

class EvaluationUpdateInputQaTest {

    private static final long MAX_VERSION = 9_007_199_254_740_991L;

    private static final String SCORES = """
        [{"criterionCode":"A","score":3.25,
          "comment":null,"evidenceFileIds":[]}]
        """.strip();

    private static String request(String version) {
        return "{\"expectedVersion\":" + version
                + ",\"scores\":" + SCORES + "}";
    }

    private static void accepts(long version) {
        var result = EvaluationJson.update(
                request(Long.toString(version)));

        assertEquals(version, result.expectedVersion().longValue());
        assertEquals(1, result.scores().size());

        var score = result.scores().getFirst();

        assertEquals("A", score.criterionCode());
        assertEquals(new BigDecimal("3.25"), score.score());
        assertNull(score.comment());
        assertTrue(score.evidenceFileIds().isEmpty());
    }

    private static void rejects(Executable call) {
        var error = assertThrows(OperationFailure.class, call);

        assertEquals(400, error.status);
        assertEquals("SCHEMA_VALIDATION", error.code);
    }

    // TC01
    @Test
    void rejectsNegativeExpectedVersion() {
        rejects(() -> EvaluationJson.update(request("-1")));
    }

    // TC02
    @Test
    void acceptsZeroExpectedVersion() {
        accepts(0L);
    }

    // TC03
    @Test
    void acceptsExpectedVersionTwo() {
        accepts(2L);
    }

    // TC04
    @Test
    void acceptsExpectedVersionBelowMaximum() {
        accepts(MAX_VERSION - 1);
    }

    // TC05
    @Test
    void acceptsMaximumExpectedVersion() {
        accepts(MAX_VERSION);
    }

    // TC06
    @Test
    void rejectsExpectedVersionAboveMaximum() {
        rejects(() -> EvaluationJson.update(
                request(Long.toString(MAX_VERSION + 1))));
    }

    // TC07
    @Test
    void rejectsNullExpectedVersion() {
        rejects(() -> EvaluationJson.update(request("null")));
    }

    // TC08
    @Test
    void rejectsStringExpectedVersion() {
        rejects(() -> EvaluationJson.update(request("\"1\"")));
    }

    // TC09
    @Test
    void rejectsFractionalExpectedVersion() {
        rejects(() -> EvaluationJson.update(request("1.5")));
    }

    // TC10
    @Test
    void rejectsBooleanExpectedVersion() {
        rejects(() -> EvaluationJson.update(request("true")));
    }

    // TC11
    @Test
    void rejectsArrayExpectedVersion() {
        rejects(() -> EvaluationJson.update(request("[1]")));
    }

    // TC12
    @Test
    void rejectsObjectExpectedVersion() {
        rejects(() -> EvaluationJson.update(
                request("{\"value\":1}")));
    }

    // TC13
    @Test
    void rejectsMissingExpectedVersion() {
        rejects(() -> EvaluationJson.update(
                "{\"scores\":" + SCORES + "}"));
    }

    // TC14
    @Test
    void rejectsMissingScores() {
        rejects(() -> EvaluationJson.update(
                "{\"expectedVersion\":1}"));
    }

    // TC15
    @Test
    void rejectsUnexpectedCaseId() {
        String body = "{\"expectedVersion\":1,"
                + "\"caseId\":\"00000000-0000-4000-8000-000000000001\","
                + "\"scores\":" + SCORES + "}";

        rejects(() -> EvaluationJson.update(body));
    }

    // TC16
    @Test
    void rejectsUnexpectedTemplateId() {
        String body = "{\"expectedVersion\":1,"
                + "\"templateId\":\"00000000-0000-4000-8000-000000000002\","
                + "\"scores\":" + SCORES + "}";

        rejects(() -> EvaluationJson.update(body));
    }

    // TC17
    @Test
    void rejectsUnexpectedState() {
        String body = "{\"expectedVersion\":1,"
                + "\"state\":\"DRAFT\","
                + "\"scores\":" + SCORES + "}";

        rejects(() -> EvaluationJson.update(body));
    }

    // TC18
    @Test
    void rejectsDuplicateExpectedVersion() {
        String body = "{\"expectedVersion\":1,"
                + "\"expectedVersion\":2,"
                + "\"scores\":" + SCORES + "}";

        rejects(() -> EvaluationJson.update(body));
    }

    // TC19
    @Test
    void rejectsDuplicateScores() {
        String body = "{\"expectedVersion\":1,"
                + "\"scores\":" + SCORES + ","
                + "\"scores\":" + SCORES + "}";

        rejects(() -> EvaluationJson.update(body));
    }

    // TC20
    @Test
    void rejectsTrailingJson() {
        rejects(() -> EvaluationJson.update(
                request("1") + " {}"));
    }
}
