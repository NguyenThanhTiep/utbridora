package vn.utbridora.auth.qa;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import vn.utbridora.auth.freelance.FreelanceDeliveryInputs;
import vn.utbridora.auth.freelance.FreelanceInputs;
import vn.utbridora.auth.freelance.FreelanceQualityInputs;
import vn.utbridora.auth.operations.OperationFailure;

import static org.junit.jupiter.api.Assertions.*;

class FreelanceInputsContractQaTest {

    private static final Instant T1 = Instant.parse("2026-12-26T00:00:00Z");
    private static final Instant T2 = Instant.parse("2026-12-28T00:00:00Z");
    private static final Instant T3 = Instant.parse("2026-12-30T00:00:00Z");
    private static final Instant T4 = Instant.parse("2027-01-15T00:00:00Z");

    @Test
    void termsValidatesTimelineCurrencyCapacityFeeRegexAndMilestones() {
        UUID schoolId = UUID.randomUUID();
        var m1 = new FreelanceQualityInputs.Milestone("Phase 1", "API ready", Instant.parse("2027-01-05T00:00:00Z"));
        var m2 = new FreelanceQualityInputs.Milestone("Final", "Full delivery", T4);

        var valid = new FreelanceInputs.Terms(
            schoolId, "Backend API", "Build auth module", "Source + tests", "All tests pass",
            List.of("Java", "Spring"), 3, T1, T2, T3, T4, "5000000.50", "VND", null, List.of(m1, m2)
        );
        assertEquals("VND", valid.currency());
        assertEquals(2, valid.milestones().size());

        // Invalid fee regex / currency / capacity / inverted timeline -> 422 PROJECT_TERMS_INVALID
        for (String badFee : List.of("0100", "-500", "10.123", "10.", "abc")) {
            OperationFailure err = assertThrows(OperationFailure.class, () -> new FreelanceInputs.Terms(
                schoolId, "Title", "Scope", "Deliv", "AC", List.of("Java"), 2, T1, T2, T3, T4, badFee, "VND"
            ));
            assertEquals(422, err.status);
            assertEquals("PROJECT_TERMS_INVALID", err.code);
        }

        OperationFailure badCurrency = assertThrows(OperationFailure.class, () -> new FreelanceInputs.Terms(
            schoolId, "Title", "Scope", "Deliv", "AC", List.of("Java"), 2, T1, T2, T3, T4, "0", "USD"
        ));
        assertEquals(422, badCurrency.status);

        OperationFailure badCap = assertThrows(OperationFailure.class, () -> new FreelanceInputs.Terms(
            schoolId, "Title", "Scope", "Deliv", "AC", List.of("Java"), 21, T1, T2, T3, T4, "0", "VND"
        ));
        assertEquals(422, badCap.status);

        // Post-trim duplicate skills -> 400 SCHEMA_VALIDATION
        OperationFailure dupSkill = assertThrows(OperationFailure.class, () -> new FreelanceInputs.Terms(
            schoolId, "Title", "Scope", "Deliv", "AC", List.of("Java", " Java "), 2, T1, T2, T3, T4, "1000", "VND"
        ));
        assertEquals(400, dupSkill.status);

        // Final milestone not equal to dueAt -> 422 MILESTONE_FINAL_DEADLINE
        OperationFailure badFinal = assertThrows(OperationFailure.class, () -> new FreelanceInputs.Terms(
            schoolId, "Title", "Scope", "Deliv", "AC", List.of("Java"), 2, T1, T2, T3, T4, "1000", "VND", null, List.of(m1)
        ));
        assertEquals(422, badFinal.status);
        assertEquals("MILESTONE_FINAL_DEADLINE", badFinal.code);
    }

    @Test
    void applyEnforcesConsentCvAttachmentAndFileBounds() {
        UUID f1 = UUID.randomUUID();

        assertDoesNotThrow(() -> new FreelanceInputs.Apply(1L, "Ready to contribute", List.of("DISPLAY_NAME", "CV"), List.of(f1), true));

        // Missing consent -> 400
        OperationFailure noConsent = assertThrows(OperationFailure.class, () ->
            new FreelanceInputs.Apply(1L, "Ready", List.of("SKILLS"), List.of(), false)
        );
        assertEquals(400, noConsent.status);

        // Sharing CV without fileIds -> 400
        OperationFailure missingCvFile = assertThrows(OperationFailure.class, () ->
            new FreelanceInputs.Apply(1L, "Ready", List.of("CV"), List.of(), true)
        );
        assertEquals(400, missingCvFile.status);

        // Duplicate fileIds -> 400
        OperationFailure dupFiles = assertThrows(OperationFailure.class, () ->
            new FreelanceInputs.Apply(1L, "Ready", List.of("CV"), List.of(f1, f1), true)
        );
        assertEquals(400, dupFiles.status);
    }

    @Test
    void parseRejectsOversizedPayloadUnknownPropertiesAndScalarCoercion() {
        String validJson = "{\"expectedVersion\":1,\"decision\":\"ACCEPT\"}";
        var parsed = FreelanceInputs.parse(validJson, FreelanceInputs.Decision.class);
        assertEquals(1L, parsed.expectedVersion());
        assertEquals("ACCEPT", parsed.decision());

        // String coerced to Long must be rejected
        OperationFailure coerced = assertThrows(OperationFailure.class, () ->
            FreelanceInputs.parse("{\"expectedVersion\":\"1\",\"decision\":\"ACCEPT\"}", FreelanceInputs.Decision.class)
        );
        assertEquals(400, coerced.status);

        // Unknown field rejected
        OperationFailure extra = assertThrows(OperationFailure.class, () ->
            FreelanceInputs.parse("{\"expectedVersion\":1,\"decision\":\"ACCEPT\",\"injected\":true}", FreelanceInputs.Decision.class)
        );
        assertEquals(400, extra.status);

        // Oversized payload > 100KB rejected
        String huge = "{\"expectedVersion\":1,\"decision\":\"" + "A".repeat(100_005) + "\"}";
        OperationFailure tooBig = assertThrows(OperationFailure.class, () ->
            FreelanceInputs.parse(huge, FreelanceInputs.Decision.class)
        );
        assertEquals(400, tooBig.status);
    }

    @Test
    void deliveryInputsRejectsTextArtifactsAndInsecureUrls() {
        Map<String, Object> httpsArtifact = new LinkedHashMap<>();
        httpsArtifact.put("kind", "URL");
        httpsArtifact.put("url", "https://github.com/NguyenThanhTiep/utbridora");
        httpsArtifact.put("note", "Release tag");
        assertDoesNotThrow(() -> new FreelanceDeliveryInputs.Deliver(1L, httpsArtifact));

        // TEXT artifact forbidden for freelance deliveries
        OperationFailure textErr = assertThrows(OperationFailure.class, () ->
            new FreelanceDeliveryInputs.Deliver(1L, Map.of("kind", "TEXT", "text", "Inline delivery"))
        );
        assertEquals(400, textErr.status);

        // Plain HTTP URL forbidden
        Map<String, Object> httpArtifact = new LinkedHashMap<>();
        httpArtifact.put("kind", "URL");
        httpArtifact.put("url", "http://example.com/delivery");
        httpArtifact.put("note", null);
        OperationFailure httpErr = assertThrows(OperationFailure.class, () ->
            new FreelanceDeliveryInputs.Deliver(1L, httpArtifact)
        );
        assertEquals(400, httpErr.status);
    }

    @Test
    void qualitySelectionAndScoresEnforceWeightSum100AndScoreBounds() {
        var c1 = new FreelanceQualityInputs.Criterion("CODE_QUALITY", "Code Quality", 60);
        var c2 = new FreelanceQualityInputs.Criterion("TESTING", "Automated Tests", 40);
        var cBad = new FreelanceQualityInputs.Criterion("EXTRA", "Extra", 10);

        assertDoesNotThrow(() -> new FreelanceQualityInputs.Selection("WRITTEN", "Solve backend task", 60, 70, List.of(c1, c2)));

        // Weight sum != 100 -> 422 SELECTION_CRITERIA_INVALID
        OperationFailure badSum = assertThrows(OperationFailure.class, () ->
            new FreelanceQualityInputs.Selection("WRITTEN", "Solve", 60, 70, List.of(c1, cBad))
        );
        assertEquals(422, badSum.status);
        assertEquals("SELECTION_CRITERIA_INVALID", badSum.code);

        // Valid scores [0..5] with scale <= 2
        UUID deliveryId = UUID.randomUUID();
        assertDoesNotThrow(() -> new FreelanceQualityInputs.Complete(
            1L, deliveryId, Map.of("QUALITY", 4.75, "TIMELINESS", 5, "COMMUNICATION", 4.5), "Well executed"
        ));

        // Out of range score > 5 -> 422 SCORE_OUT_OF_RANGE
        OperationFailure overScore = assertThrows(OperationFailure.class, () ->
            new FreelanceQualityInputs.Complete(
                1L, deliveryId, Map.of("QUALITY", 5.25, "TIMELINESS", 5, "COMMUNICATION", 4), "Too high"
            )
        );
        assertEquals(422, overScore.status);
        assertEquals("SCORE_OUT_OF_RANGE", overScore.code);

        // Excess decimal scale (> 2) -> 422 SCORE_OUT_OF_RANGE
        OperationFailure badScale = assertThrows(OperationFailure.class, () ->
            new FreelanceQualityInputs.Feedback(
                1L, Map.of("QUALITY", 4.125, "TIMELINESS", 4, "COMMUNICATION", 4), "Too precise", true
            )
        );
        assertEquals(422, badScale.status);
        assertEquals("SCORE_OUT_OF_RANGE", badScale.code);
    }
}
