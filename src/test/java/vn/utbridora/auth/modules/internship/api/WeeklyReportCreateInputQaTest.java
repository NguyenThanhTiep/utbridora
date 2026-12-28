package vn.utbridora.auth.modules.internship.api;

import java.util.*;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import tools.jackson.databind.json.JsonMapper;
import vn.utbridora.auth.operations.OperationFailure;

import static org.junit.jupiter.api.Assertions.*;

class WeeklyReportCreateInputQaTest {

    private static final JsonMapper JSON = JsonMapper.builder().build();

    private static final String CASE_ID =
            "00000000-0000-4000-8000-000000000081";

    private static final String UNICODE = "\uD83D\uDE00";

    private Map<String, Object> validInput() {
        return new LinkedHashMap<>(Map.of(
                "caseId", CASE_ID,
                "weekStart", "2026-11-02",
                "completedWork", "Completed work",
                "difficulties", "",
                "nextPlan", "Next plan",
                "evidenceFileIds", List.of()
        ));
    }

    private ReportDtos.ReportInput parse(
            String field, Object value) {
        var input = validInput();
        input.put(field, value);
        return ReportJson.create(
                JSON.writeValueAsString(input));
    }

    private void assertSchemaValidation(Executable action) {
        var error = assertThrows(OperationFailure.class, action);
        assertEquals(400, error.status);
        assertEquals("SCHEMA_VALIDATION", error.code);
    }

    private List<String> fileIds(int count) {
        return IntStream.range(0, count)
                .mapToObj(i -> new UUID(0L, i + 1L).toString())
                .toList();
    }

    // TC01
    @Test
    void acceptsCompletedWorkWithOneCharacter() {
        assertEquals("A",
                parse("completedWork", "A").completedWork());
    }

    // TC02
    @Test
    void acceptsCompletedWorkWith9999Characters() {
        String value = "A".repeat(9999);
        assertEquals(value,
                parse("completedWork", value).completedWork());
    }

    // TC03
    @Test
    void acceptsCompletedWorkWith10000Characters() {
        String value = "A".repeat(10000);
        assertEquals(value,
                parse("completedWork", value).completedWork());
    }

    // TC04
    @Test
    void rejectsCompletedWorkWith10001Characters() {
        assertSchemaValidation(() ->
                parse("completedWork", "A".repeat(10001)));
    }

    // TC05
    @Test
    void acceptsCompletedWorkWith10000UnicodeCodePoints() {
        String value = UNICODE.repeat(10000);
        assertEquals(value,
                parse("completedWork", value).completedWork());
    }

    // TC06
    @Test
    void rejectsCompletedWorkWith10001UnicodeCodePoints() {
        assertSchemaValidation(() ->
                parse("completedWork", UNICODE.repeat(10001)));
    }

    // TC07
    @Test
    void acceptsDifficultiesWith4999Characters() {
        String value = "A".repeat(4999);
        assertEquals(value,
                parse("difficulties", value).difficulties());
    }

    // TC08
    @Test
    void acceptsDifficultiesWith5000Characters() {
        String value = "A".repeat(5000);
        assertEquals(value,
                parse("difficulties", value).difficulties());
    }

    // TC09
    @Test
    void rejectsDifficultiesWith5001Characters() {
        assertSchemaValidation(() ->
                parse("difficulties", "A".repeat(5001)));
    }

    // TC10
    @Test
    void acceptsDifficultiesWith5000UnicodeCodePoints() {
        String value = UNICODE.repeat(5000);
        assertEquals(value,
                parse("difficulties", value).difficulties());
    }

    // TC11
    @Test
    void rejectsDifficultiesWith5001UnicodeCodePoints() {
        assertSchemaValidation(() ->
                parse("difficulties", UNICODE.repeat(5001)));
    }

    // TC12
    @Test
    void rejectsEmptyNextPlan() {
        assertSchemaValidation(() ->
                parse("nextPlan", ""));
    }

    // TC13
    @Test
    void acceptsNextPlanWithOneCharacter() {
        assertEquals("A",
                parse("nextPlan", "A").nextPlan());
    }

    // TC14
    @Test
    void acceptsNextPlanWith4999Characters() {
        String value = "A".repeat(4999);
        assertEquals(value,
                parse("nextPlan", value).nextPlan());
    }

    // TC15
    @Test
    void acceptsNextPlanWith5000Characters() {
        String value = "A".repeat(5000);
        assertEquals(value,
                parse("nextPlan", value).nextPlan());
    }

    // TC16
    @Test
    void rejectsNextPlanWith5001Characters() {
        assertSchemaValidation(() ->
                parse("nextPlan", "A".repeat(5001)));
    }

    // TC17
    @Test
    void acceptsNextPlanWith5000UnicodeCodePoints() {
        String value = UNICODE.repeat(5000);
        assertEquals(value,
                parse("nextPlan", value).nextPlan());
    }

    // TC18
    @Test
    void rejectsNextPlanWith5001UnicodeCodePoints() {
        assertSchemaValidation(() ->
                parse("nextPlan", UNICODE.repeat(5001)));
    }

    // TC19
    @Test
    void accepts19DistinctEvidenceFileIdsAtParser() {
        var ids = fileIds(19);
        var expected = ids.stream().map(UUID::fromString).toList();

        assertEquals(expected,
                parse("evidenceFileIds", ids).evidenceFileIds());
    }

    // TC20
    @Test
    void accepts20DistinctEvidenceFileIdsAtParser() {
        var ids = fileIds(20);
        var expected = ids.stream().map(UUID::fromString).toList();

        assertEquals(expected,
                parse("evidenceFileIds", ids).evidenceFileIds());
    }

    // TC21
    @Test
    void rejects21DistinctEvidenceFileIds() {
        assertSchemaValidation(() ->
                parse("evidenceFileIds", fileIds(21)));
    }
}
