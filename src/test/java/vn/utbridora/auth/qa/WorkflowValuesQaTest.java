package vn.utbridora.auth.qa;

import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.Test;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.operations.WorkflowValues;

import static org.junit.jupiter.api.Assertions.*;

class WorkflowValuesQaTest {

    public record SamplePayload(String title, Integer count, List<String> tags, String reasonCode) {}

    @Test
    void textStripsUnicodeWhitespaceSoReturnedLengthNeverExceedsMax() {
        String input = "\u3000" + "A".repeat(10) + "\u3000";
        String cleaned = WorkflowValues.text(input, 10);

        assertTrue(cleaned.codePointCount(0, cleaned.length()) <= 10,
            "WorkflowValues.text(input, 10) returned " + cleaned.codePointCount(0, cleaned.length())
                + " code points (> max 10) because trim() did not strip Unicode whitespace U+3000");
        assertEquals("A".repeat(10), cleaned);
    }

    @Test
    void textCountsUnicodeCodePointsForEmojiSurrogatePairs() {
        String fiveEmojis = "\uD83D\uDE00".repeat(5);
        assertEquals(fiveEmojis, WorkflowValues.text(fiveEmojis, 5));

        OperationFailure overflow = assertThrows(OperationFailure.class, () -> WorkflowValues.text(fiveEmojis, 4));
        assertEquals(400, overflow.status);
        assertEquals("SCHEMA_VALIDATION", overflow.code);
    }

    @Test
    void versionEnforcesPositiveBoundsAndMaxSafeIntegerConflict() {
        assertEquals(1L, WorkflowValues.version(1L));
        assertEquals(9_007_199_254_740_990L, WorkflowValues.version(9_007_199_254_740_990L));

        assertEquals(400, assertThrows(OperationFailure.class, () -> WorkflowValues.version(null)).status);
        assertEquals(400, assertThrows(OperationFailure.class, () -> WorkflowValues.version(0L)).status);
        assertEquals(400, assertThrows(OperationFailure.class, () -> WorkflowValues.version(-5L)).status);
        assertEquals(400, assertThrows(OperationFailure.class, () -> WorkflowValues.version(9_007_199_254_740_992L)).status);

        OperationFailure conflict = assertThrows(OperationFailure.class, () -> WorkflowValues.version(9_007_199_254_740_991L));
        assertEquals(409, conflict.status);
        assertEquals("VERSION_CONFLICT", conflict.code);
    }

    @Test
    void uuidReasonPeriodPageAndBodyEnforceStrictValidationContracts() {
        assertEquals("550e8400-e29b-41d4-a716-446655440000", WorkflowValues.uuid("550E8400-E29B-41D4-A716-446655440000"));
        assertEquals(400, assertThrows(OperationFailure.class, () -> WorkflowValues.uuid("invalid-uuid")).status);

        assertEquals("VALID_REASON_01", WorkflowValues.reason("VALID_REASON_01"));
        assertEquals(400, assertThrows(OperationFailure.class, () -> WorkflowValues.reason("ab")).status);

        Instant t = Instant.parse("2026-12-25T00:00:00Z");
        assertDoesNotThrow(() -> WorkflowValues.period(t, t.plusSeconds(1)));
        assertEquals(422, assertThrows(OperationFailure.class, () -> WorkflowValues.period(t, t)).status);

        assertDoesNotThrow(() -> WorkflowValues.page(0, 100));
        assertEquals(400, assertThrows(OperationFailure.class, () -> WorkflowValues.page(0, 101)).status);
        assertEquals(400, assertThrows(OperationFailure.class, () -> WorkflowValues.page(-1, 10)).status);

        var parsed = WorkflowValues.body("{\"title\":\"Ok\",\"count\":2,\"tags\":[\"a\"],\"reasonCode\":null}", SamplePayload.class);
        assertEquals("Ok", parsed.title());
        assertNull(parsed.reasonCode());

        // Reject scalar coercion ("2" for Integer), unknown properties, and null array elements
        assertEquals(400, assertThrows(OperationFailure.class, () ->
            WorkflowValues.body("{\"title\":\"Ok\",\"count\":\"2\",\"tags\":[\"a\"],\"reasonCode\":null}", SamplePayload.class)).status);
        assertEquals(400, assertThrows(OperationFailure.class, () ->
            WorkflowValues.body("{\"title\":\"Ok\",\"count\":2,\"tags\":[null],\"reasonCode\":null}", SamplePayload.class)).status);
        assertEquals(400, assertThrows(OperationFailure.class, () ->
            WorkflowValues.body("{\"title\":\"Ok\",\"count\":2,\"tags\":[],\"reasonCode\":null,\"extra\":1}", SamplePayload.class)).status);
    }
}
