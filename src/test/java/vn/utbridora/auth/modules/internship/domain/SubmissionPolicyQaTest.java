package vn.utbridora.auth.modules.internship.domain;

import static org.junit.jupiter.api.Assertions.*;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import vn.utbridora.auth.modules.internship.api.SubmissionDtos.ReviewVerdict;
import vn.utbridora.auth.modules.internship.api.TaskDtos.AssignmentState;
import vn.utbridora.auth.operations.OperationFailure;

class SubmissionPolicyQaTest {

    private static final long MAX_VERSION = 9_007_199_254_740_991L;

    @Test
    void requireArtifactAcceptsExactlyTwentyUniqueFilesOrHttpsUrlXor() {
        List<UUID> twenty = new ArrayList<>();
        for (int i = 0; i < 20; i++) twenty.add(UUID.randomUUID());

        assertDoesNotThrow(() -> SubmissionPolicy.requireArtifact(twenty, null));
        assertDoesNotThrow(() -> SubmissionPolicy.requireArtifact(List.of(), "HTTPS://example.com/report/v1?x=1"));
    }

    @Test
    void requireArtifactRejectsXorViolationsDuplicatesOverflowAndNullElements() {
        UUID dup = UUID.randomUUID();
        List<UUID> twentyOne = new ArrayList<>();
        for (int i = 0; i < 21; i++) twentyOne.add(UUID.randomUUID());

        assertThrows(IllegalArgumentException.class, () -> SubmissionPolicy.requireArtifact(null, "https://example.com"));
        assertThrows(IllegalArgumentException.class, () -> SubmissionPolicy.requireArtifact(Collections.singletonList(null), null));

        OperationFailure bothEmpty = assertThrows(OperationFailure.class, () -> SubmissionPolicy.requireArtifact(List.of(), null));
        assertEquals(422, bothEmpty.status);
        assertEquals("SUBMISSION_ARTIFACT_INVALID", bothEmpty.code);

        OperationFailure bothProvided = assertThrows(OperationFailure.class,
                () -> SubmissionPolicy.requireArtifact(List.of(dup), "https://example.com/file"));
        assertEquals(422, bothProvided.status);
        assertEquals("SUBMISSION_ARTIFACT_INVALID", bothProvided.code);

        OperationFailure duplicated = assertThrows(OperationFailure.class,
                () -> SubmissionPolicy.requireArtifact(List.of(dup, dup), null));
        assertEquals("SUBMISSION_ARTIFACT_INVALID", duplicated.code);

        OperationFailure tooMany = assertThrows(OperationFailure.class, () -> SubmissionPolicy.requireArtifact(twentyOne, null));
        assertEquals("SUBMISSION_ARTIFACT_INVALID", tooMany.code);
    }

    @Test
    void requireArtifactRejectsNonHttpsRelativeMalformedAndUserinfoUrls() {
        assertThrows(IllegalArgumentException.class, () -> SubmissionPolicy.requireArtifact(List.of(), "http://example.com/doc"));
        assertThrows(IllegalArgumentException.class, () -> SubmissionPolicy.requireArtifact(List.of(), "/relative/path"));
        assertThrows(IllegalArgumentException.class, () -> SubmissionPolicy.requireArtifact(List.of(), "https://user:pass@example.com/doc"));
        assertThrows(IllegalArgumentException.class, () -> SubmissionPolicy.requireArtifact(List.of(), "https:///no-host"));
        assertThrows(IllegalArgumentException.class, () -> SubmissionPolicy.requireArtifact(List.of(), "https://bad host/doc"));
    }

    @Test
    void requireSubmissionChecksVersionRangeConflictMaxVersionThenState() {
        assertDoesNotThrow(() -> SubmissionPolicy.requireSubmission(AssignmentState.IN_PROGRESS, 0L, 0L));
        assertDoesNotThrow(() -> SubmissionPolicy.requireSubmission(AssignmentState.IN_PROGRESS, MAX_VERSION - 1, MAX_VERSION - 1));

        assertThrows(IllegalArgumentException.class, () -> SubmissionPolicy.requireSubmission(AssignmentState.IN_PROGRESS, -1L, 0L));
        assertThrows(IllegalArgumentException.class, () -> SubmissionPolicy.requireSubmission(AssignmentState.IN_PROGRESS, 0L, MAX_VERSION + 1));

        OperationFailure mismatch = assertThrows(OperationFailure.class,
                () -> SubmissionPolicy.requireSubmission(AssignmentState.SUBMITTED, 2L, 1L));
        assertEquals(409, mismatch.status);
        assertEquals("VERSION_CONFLICT", mismatch.code);

        OperationFailure maxVer = assertThrows(OperationFailure.class,
                () -> SubmissionPolicy.requireSubmission(AssignmentState.IN_PROGRESS, MAX_VERSION, MAX_VERSION));
        assertEquals("VERSION_CONFLICT", maxVer.code);

        OperationFailure badState = assertThrows(OperationFailure.class,
                () -> SubmissionPolicy.requireSubmission(AssignmentState.SUBMITTED, 2L, 2L));
        assertEquals(409, badState.status);
        assertEquals("STATE_CONFLICT", badState.code);
    }

    @Test
    void requireReviewPrioritizesStaleSubmissionOverVersionAndStateConflicts() {
        UUID currentSub = UUID.randomUUID();
        UUID staleSub = UUID.randomUUID();

        assertDoesNotThrow(() -> SubmissionPolicy.requireReview(AssignmentState.SUBMITTED, 3L, 3L, currentSub, currentSub));

        OperationFailure stale = assertThrows(OperationFailure.class,
                () -> SubmissionPolicy.requireReview(AssignmentState.IN_PROGRESS, 5L, 1L, staleSub, currentSub));
        assertEquals(409, stale.status);
        assertEquals("STALE_SUBMISSION", stale.code);

        OperationFailure nullSub = assertThrows(OperationFailure.class,
                () -> SubmissionPolicy.requireReview(AssignmentState.SUBMITTED, 3L, 3L, null, currentSub));
        assertEquals("STALE_SUBMISSION", nullSub.code);

        OperationFailure wrongState = assertThrows(OperationFailure.class,
                () -> SubmissionPolicy.requireReview(AssignmentState.COMPLETED, 3L, 3L, currentSub, currentSub));
        assertEquals("STATE_CONFLICT", wrongState.code);
    }

    @Test
    void reviewedStateAndLateFlagEnforceExactInclusiveDeadlineBoundary() {
        assertEquals(AssignmentState.COMPLETED, SubmissionPolicy.reviewedState(ReviewVerdict.ACCEPT));
        assertEquals(AssignmentState.REVISION_REQUIRED, SubmissionPolicy.reviewedState(ReviewVerdict.REQUEST_REVISION));
        assertThrows(IllegalArgumentException.class, () -> SubmissionPolicy.reviewedState(null));

        Instant due = Instant.parse("2026-12-30T16:59:59Z");
        assertFalse(SubmissionPolicy.lateFlag(due, false, due));
        assertTrue(SubmissionPolicy.lateFlag(due, true, due.plusNanos(1)));

        OperationFailure lateDenied = assertThrows(OperationFailure.class,
                () -> SubmissionPolicy.lateFlag(due, false, due.plusNanos(1)));
        assertEquals(422, lateDenied.status);
        assertEquals("SUBMISSION_LATE", lateDenied.code);

        assertThrows(IllegalArgumentException.class, () -> SubmissionPolicy.lateFlag(null, true, due));
        assertThrows(IllegalArgumentException.class, () -> SubmissionPolicy.lateFlag(due, null, due));
        assertThrows(IllegalArgumentException.class, () -> SubmissionPolicy.lateFlag(due, true, null));
    }
}
