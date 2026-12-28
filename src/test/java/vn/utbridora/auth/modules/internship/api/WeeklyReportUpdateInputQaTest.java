package vn.utbridora.auth.modules.internship.api;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import tools.jackson.databind.json.JsonMapper;
import vn.utbridora.auth.operations.OperationFailure;

import static org.junit.jupiter.api.Assertions.*;

class WeeklyReportUpdateInputQaTest {

    private static final JsonMapper JSON =
            JsonMapper.builder().build();

    private Map<String, Object> validInput() {
        Map<String, Object> input = new LinkedHashMap<>();
        input.put("expectedVersion", 1L);
        input.put("completedWork", "Completed work");
        input.put("difficulties", "");
        input.put("nextPlan", "Next plan");
        input.put("evidenceFileIds", List.of());
        return input;
    }

    private ReportDtos.UpdateReport parse(
            Map<String, Object> input) {
        return ReportJson.update(
                JSON.writeValueAsString(input));
    }

    private void assertSchemaValidation(Executable action) {
        OperationFailure error =
                assertThrows(OperationFailure.class, action);

        assertEquals(400, error.status);
        assertEquals("SCHEMA_VALIDATION", error.code);
    }

    private void assertAcceptedVersion(long version) {
        var input = validInput();
        input.put("expectedVersion", version);

        var result = parse(input);

        assertEquals(Long.valueOf(version),
                result.expectedVersion());
        assertEquals("Completed work",
                result.completedWork());
        assertEquals("", result.difficulties());
        assertEquals("Next plan", result.nextPlan());
        assertTrue(result.evidenceFileIds().isEmpty());
    }

    private void assertRejectedVersion(Object version) {
        var input = validInput();
        input.put("expectedVersion", version);

        assertSchemaValidation(() -> parse(input));
    }

    private void assertMissingField(String field) {
        var input = validInput();
        input.remove(field);

        assertSchemaValidation(() -> parse(input));
    }

    private void assertUnknownField(
            String field, Object value) {
        var input = validInput();
        input.put(field, value);

        assertSchemaValidation(() -> parse(input));
    }

    // TC01
    @Test
    void rejectsNegativeExpectedVersion() {
        assertRejectedVersion(-1L);
    }

    // TC02
    @Test
    void acceptsMinimumExpectedVersion() {
        assertAcceptedVersion(0L);
    }

    // TC03
    @Test
    void acceptsExpectedVersionOne() {
        assertAcceptedVersion(1L);
    }

    // TC04
    @Test
    void acceptsExpectedVersionBelowMaximum() {
        assertAcceptedVersion(9_007_199_254_740_990L);
    }

    // TC05
    @Test
    void acceptsMaximumExpectedVersionAtParser() {
        assertAcceptedVersion(9_007_199_254_740_991L);
    }

    // TC06
    @Test
    void rejectsExpectedVersionAboveMaximum() {
        assertRejectedVersion(9_007_199_254_740_992L);
    }

    // TC07
    @Test
    void rejectsNullExpectedVersion() {
        assertRejectedVersion(null);
    }

    // TC08
    @Test
    void rejectsStringExpectedVersion() {
        assertRejectedVersion("1");
    }

    // TC09
    @Test
    void rejectsDecimalExpectedVersion() {
        assertRejectedVersion(1.5);
    }

    // TC10
    @Test
    void rejectsBooleanExpectedVersion() {
        assertRejectedVersion(true);
    }

    // TC11
    @Test
    void rejectsArrayExpectedVersion() {
        assertRejectedVersion(List.of(1));
    }

    // TC12
    @Test
    void rejectsObjectExpectedVersion() {
        assertRejectedVersion(Map.of("value", 1));
    }

    // TC13
    @Test
    void rejectsMissingExpectedVersion() {
        assertMissingField("expectedVersion");
    }

    // TC14
    @Test
    void rejectsMissingCompletedWork() {
        assertMissingField("completedWork");
    }

    // TC15
    @Test
    void rejectsMissingDifficulties() {
        assertMissingField("difficulties");
    }

    // TC16
    @Test
    void rejectsMissingNextPlan() {
        assertMissingField("nextPlan");
    }

    // TC17
    @Test
    void rejectsMissingEvidenceFileIds() {
        assertMissingField("evidenceFileIds");
    }

    // TC18
    @Test
    void rejectsUnexpectedCaseId() {
        assertUnknownField(
                "caseId",
                "00000000-0000-4000-8000-000000000081");
    }

    // TC19
    @Test
    void rejectsUnexpectedWeekStart() {
        assertUnknownField("weekStart", "2026-11-02");
    }

    // TC20
    @Test
    void rejectsUnexpectedState() {
        assertUnknownField("state", "DRAFT");
    }

    // TC21
    @Test
    void rejectsDuplicateExpectedVersionKey() {
        String body = """
                {
                  "expectedVersion": 1,
                  "expectedVersion": 2,
                  "completedWork": "Completed work",
                  "difficulties": "",
                  "nextPlan": "Next plan",
                  "evidenceFileIds": []
                }
                """;

        assertSchemaValidation(
                () -> ReportJson.update(body));
    }
}
