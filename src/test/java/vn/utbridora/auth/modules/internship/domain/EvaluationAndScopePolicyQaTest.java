package vn.utbridora.auth.modules.internship.domain;

import static org.junit.jupiter.api.Assertions.*;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import vn.utbridora.auth.modules.internship.api.EvaluationDtos.*;
import vn.utbridora.auth.operations.OperationFailure;

class EvaluationAndScopePolicyQaTest {

    private static final long MAX_VERSION = 9_007_199_254_740_991L;

    private static RubricTemplate template(RubricCriterion... criteria) {
        return new RubricTemplate(UUID.randomUUID(), 1L, List.of(criteria));
    }

    @Test
    void totalComputesExactWeightedSumAndRoundsHalfUpOnlyAtEnd() {
        RubricTemplate tpl = template(
                new RubricCriterion("C1", "Code", new BigDecimal("33.33")),
                new RubricCriterion("C2", "Team", new BigDecimal("33.33")),
                new RubricCriterion("C3", "Doc", new BigDecimal("33.34")));
        List<Score> scores = List.of(
                new Score("C1", new BigDecimal("4.25"), "good", List.of()),
                new Score("C2", new BigDecimal("3.75"), null, List.of()),
                new Score("C3", new BigDecimal("5.00"), "great", List.of()));
        // (33.33*4.25 + 33.33*3.75 + 33.34*5.00) / 5 = (266.64 + 166.70) / 5 = 433.34 / 5 = 86.668 -> 86.67
        assertEquals(new BigDecimal("86.67"), EvaluationPolicy.total(tpl, scores));
    }

    @Test
    void totalRejectsInvalidWeightSumDuplicatesAndMissingCriteria() {
        RubricTemplate badSum = template(
                new RubricCriterion("C1", "A", new BigDecimal("50.00")),
                new RubricCriterion("C2", "B", new BigDecimal("49.99")));
        List<Score> twoScores = List.of(
                new Score("C1", new BigDecimal("4"), null, List.of()),
                new Score("C2", new BigDecimal("4"), null, List.of()));
        OperationFailure sumFail = assertThrows(OperationFailure.class, () -> EvaluationPolicy.total(badSum, twoScores));
        assertEquals(422, sumFail.status);
        assertEquals("RUBRIC_INVALID", sumFail.code);

        RubricTemplate dupCrit = template(
                new RubricCriterion("C1", "A", new BigDecimal("50.00")),
                new RubricCriterion("C1", "B", new BigDecimal("50.00")));
        assertEquals("RUBRIC_INVALID", assertThrows(OperationFailure.class, () -> EvaluationPolicy.total(dupCrit, twoScores)).code);

        RubricTemplate validTpl = template(
                new RubricCriterion("C1", "A", new BigDecimal("60.00")),
                new RubricCriterion("C2", "B", new BigDecimal("40.00")));
        List<Score> dupScore = List.of(
                new Score("C1", new BigDecimal("4"), null, List.of()),
                new Score("C1", new BigDecimal("5"), null, List.of()));
        assertEquals("RUBRIC_INVALID", assertThrows(OperationFailure.class, () -> EvaluationPolicy.total(validTpl, dupScore)).code);

        List<Score> missingScore = List.of(new Score("C1", new BigDecimal("4"), null, List.of()));
        assertEquals("RUBRIC_INVALID", assertThrows(OperationFailure.class, () -> EvaluationPolicy.total(validTpl, missingScore)).code);
    }

    @Test
    void changeIncrementsVersionAndTransitionsDraftToDraftOrSubmitted() {
        RubricTemplate tpl = template(new RubricCriterion("C1", "Quality", new BigDecimal("100.00")));
        List<Score> initialScores = List.of(new Score("C1", new BigDecimal("3.00"), null, List.of()));
        List<Score> nextScores = List.of(new Score("C1", new BigDecimal("4.50"), "updated", List.of()));
        EvaluationDto draft = new EvaluationDto(UUID.randomUUID(), UUID.randomUUID(), tpl, initialScores,
                new BigDecimal("60.00"), EvaluationState.DRAFT, 1, 2L, null, null);

        EvaluationDto savedDraft = EvaluationPolicy.change(draft, 2L, nextScores, false);
        assertEquals(EvaluationState.DRAFT, savedDraft.state());
        assertEquals(3L, savedDraft.version());
        assertEquals(new BigDecimal("90.00"), savedDraft.total100());

        EvaluationDto submitted = EvaluationPolicy.change(draft, 2L, nextScores, true);
        assertEquals(EvaluationState.SUBMITTED, submitted.state());
        assertEquals(3L, submitted.version());
    }

    @Test
    void editableRejectsVersionMismatchMaxVersionAndNonDraftStates() {
        RubricTemplate tpl = template(new RubricCriterion("C1", "Quality", new BigDecimal("100.00")));
        List<Score> scores = List.of(new Score("C1", new BigDecimal("4.00"), null, List.of()));

        EvaluationDto submitted = new EvaluationDto(UUID.randomUUID(), UUID.randomUUID(), tpl, scores,
                new BigDecimal("80.00"), EvaluationState.SUBMITTED, 1, 2L, null, null);
        assertEquals("VERSION_CONFLICT", assertThrows(OperationFailure.class, () -> EvaluationPolicy.editable(submitted, 1L)).code);
        assertEquals("STATE_CONFLICT", assertThrows(OperationFailure.class, () -> EvaluationPolicy.editable(submitted, 2L)).code);

        EvaluationDto maxDraft = new EvaluationDto(UUID.randomUUID(), UUID.randomUUID(), tpl, scores,
                new BigDecimal("80.00"), EvaluationState.DRAFT, 1, MAX_VERSION, null, null);
        assertEquals("VERSION_CONFLICT", assertThrows(OperationFailure.class, () -> EvaluationPolicy.editable(maxDraft, MAX_VERSION)).code);
    }

    @Test
    void workspaceScopeRejectsNullComponentsAndMismatchedScopes() {
        UUID ent = UUID.randomUUID();
        UUID sch = UUID.randomUUID();
        UUID term = UUID.randomUUID();
        WorkspaceScope s1 = new WorkspaceScope(ent, sch, term);
        WorkspaceScope s2 = new WorkspaceScope(ent, sch, term);
        WorkspaceScope diffTerm = new WorkspaceScope(ent, sch, UUID.randomUUID());

        assertDoesNotThrow(() -> s1.requireSame(s2));
        WorkspaceRuleException ex = assertThrows(WorkspaceRuleException.class, () -> s1.requireSame(diffTerm));
        assertEquals(WorkspaceRuleException.Kind.SCOPE_MISMATCH, ex.kind());
        assertThrows(WorkspaceRuleException.class, () -> s1.requireSame(null));

        assertThrows(NullPointerException.class, () -> new WorkspaceScope(null, sch, term));
        assertThrows(NullPointerException.class, () -> new WorkspaceScope(ent, null, term));
        assertThrows(NullPointerException.class, () -> new WorkspaceScope(ent, sch, null));
    }

    @Test
    void placementEventEnvelopePolicyEnforcesExactEventTypesSchemaOneAndMatchingVersions() {
        assertTrue(PlacementEventEnvelopePolicy.hasSupportedTypeAndVersions("PlacementApproved", 1, 0L, 0L));
        assertTrue(PlacementEventEnvelopePolicy.hasSupportedTypeAndVersions("PlacementActivated", 1, MAX_VERSION, MAX_VERSION));
        assertTrue(PlacementEventEnvelopePolicy.hasSupportedTypeAndVersions("PlacementCancelled", 1, 5L, 5L));
        assertTrue(PlacementEventEnvelopePolicy.hasSupportedTypeAndVersions("PlacementCompleted", 1, 10L, 10L));

        assertFalse(PlacementEventEnvelopePolicy.hasSupportedTypeAndVersions("placementapproved", 1, 1L, 1L));
        assertFalse(PlacementEventEnvelopePolicy.hasSupportedTypeAndVersions("UnknownEvent", 1, 1L, 1L));
        assertFalse(PlacementEventEnvelopePolicy.hasSupportedTypeAndVersions("PlacementApproved", 2, 1L, 1L));
        assertFalse(PlacementEventEnvelopePolicy.hasSupportedTypeAndVersions("PlacementApproved", 1, 1L, 2L));
        assertFalse(PlacementEventEnvelopePolicy.hasSupportedTypeAndVersions("PlacementApproved", 1, -1L, -1L));
        assertFalse(PlacementEventEnvelopePolicy.hasSupportedTypeAndVersions("PlacementApproved", 1, MAX_VERSION + 1, MAX_VERSION + 1));
        assertFalse(PlacementEventEnvelopePolicy.hasSupportedTypeAndVersions(null, 1, 1L, 1L));
    }
}
