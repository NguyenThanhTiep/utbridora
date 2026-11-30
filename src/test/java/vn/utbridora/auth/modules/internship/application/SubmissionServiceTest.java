package vn.utbridora.auth.modules.internship.application;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.function.Supplier;
import java.util.stream.Stream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.EnumSource;
import org.junit.jupiter.params.provider.MethodSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import vn.utbridora.auth.audit.AuditAction;
import vn.utbridora.auth.modules.internship.api.SubmissionDtos.*;
import vn.utbridora.auth.modules.internship.api.TaskDtos.*;
import vn.utbridora.auth.modules.internship.application.SubmissionPorts.*;
import vn.utbridora.auth.modules.internship.application.WorkspacePorts.CaseChecks;
import vn.utbridora.auth.modules.internship.domain.*;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.operations.OperationLedger;
import vn.utbridora.auth.security.AppPrincipal;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static vn.utbridora.auth.operations.WorkflowValues.failure;

/** In-process application evidence only. All memory persistence/ledger/TX behavior below is a
 * TEST DOUBLE, not evidence of database locks, rollback, concurrent HTTP requests or Core integration.
 */
class SubmissionServiceTest {
    private static final UUID STUDENT = id(1), ASSIGNMENT = id(2), CASE = id(3), TASK = id(4),
            GROUP = id(5), COHORT = id(6), SCHOOL = id(7), ENTERPRISE = id(8), TERM = id(9), SUBMISSION = id(10);
    private static final Instant NOW = Instant.parse("2026-11-10T03:00:00Z");
    private static final String KEY = id(20).toString();
    private static final UUID MENTOR = id(80);
    private final Authentication auth = authentication(STUDENT);
    private final Authentication mentor = authentication(MENTOR);
    private final Access access = mock(Access.class);
    private final CaseChecks cases = mock(CaseChecks.class);
    private final MemoryBoundary memory = new MemoryBoundary();
    private SubmissionService service;

    @ParameterizedTest @EnumSource(ReviewVerdict.class)
    void readReviewReturnsStoredVerdictWithoutMutations(ReviewVerdict verdict) {
        memory.rows.add(row(1, SUBMISSION));
        var stored = new ReviewDto(id(90), SUBMISSION, 1, verdict, "Stored feedback", MENTOR, NOW, 4L);
        memory.reviews.add(stored);
        assertEquals(stored, service.readReview(auth, SUBMISSION));
        verify(access).requireRead(eq(auth), eq(memory.target));
        verifyNoInteractions(cases);
        assertTrue(memory.commands.isEmpty());
        assertTrue(memory.audits.isEmpty());
        assertEquals(0, memory.callbacks);
    }

    @Test void unreviewedArtifactReturnsNullOnlyAfterAuthorization() {
        memory.rows.add(row(1, SUBMISSION));
        assertNull(service.readReview(auth, SUBMISSION));
        verify(access).requireRead(eq(auth), eq(memory.target));
        assertTrue(memory.events.contains("read-review"));
    }

    @Test void inaccessibleReviewIsNeverRead() {
        memory.rows.add(row(1, SUBMISSION));
        doThrow(failure(404, "RESOURCE_NOT_FOUND")).when(access).requireRead(eq(auth), any());
        error(404, "RESOURCE_NOT_FOUND", () -> service.readReview(auth, SUBMISSION));
        assertFalse(memory.events.contains("read-review"));
        verifyNoInteractions(cases);
    }

    @Test void unknownSubmissionOrMissingAssignmentHasNoReviewLookup() {
        error(404, "RESOURCE_NOT_FOUND", () -> service.readReview(auth, SUBMISSION));
        memory.rows.add(row(1, SUBMISSION));
        memory.target = null;
        error(404, "RESOURCE_NOT_FOUND", () -> service.readReview(auth, SUBMISSION));
        assertFalse(memory.events.contains("read-review"));
        verifyNoInteractions(access);
    }

    @Test void reviewVersionMismatchFailsClosed() {
        memory.rows.add(row(1, SUBMISSION));
        memory.reviews.add(new ReviewDto(id(90), SUBMISSION, 2, ReviewVerdict.ACCEPT, "Wrong version", MENTOR, NOW, 4L));
        error(503, "DEPENDENCY_UNAVAILABLE", () -> service.readReview(auth, SUBMISSION));
    }

    @Test void anonymousReviewReadDoesNotReachStorage() {
        error(401, "SESSION_EXPIRED", () -> service.readReview(null, SUBMISSION));
        assertTrue(memory.events.isEmpty());
        verifyNoInteractions(access, cases);
    }

    @BeforeEach void setup() {
        memory.target = context(ASSIGNMENT, STUDENT, AssignmentState.IN_PROGRESS, 2L, null, NOW, false);
        when(cases.requireTaskParticipant(eq(auth), any(), any(), eq(CASE), any())).thenAnswer(call -> {
            memory.events.add("case-placement-guard"); return STUDENT;
        });
        doAnswer(call -> { memory.events.add("submit-authorization"); return null; })
                .when(access).requireSubmit(eq(auth), any());
        when(cases.requireTaskParticipant(eq(mentor), any(), any(), eq(CASE), any())).thenAnswer(call -> {
            memory.events.add("case-placement-guard");return STUDENT;
        });
        doAnswer(call -> { memory.events.add("review-authorization");return null; })
                .when(access).requireReview(eq(mentor), any());
        var sequence = new java.util.concurrent.atomic.AtomicLong(10);
        service = new SubmissionService(memory, access, cases, Clock.fixed(NOW, ZoneOffset.UTC),
                () -> id(sequence.getAndIncrement()));
    }

    private static UUID id(long value) { return new UUID(0, value); }
    private static Authentication authentication(UUID user) {
        return UsernamePasswordAuthenticationToken.authenticated(
                new AppPrincipal(user.toString(), "synthetic@example.test", null, 1, List.of()), null, List.of());
    }
    private static SubmissionInput input() { return new SubmissionInput(2L, List.of(), "https://example.test/v1", null); }
    private SubmissionDto submit() { return service.submitUrlV1(auth, ASSIGNMENT, KEY, input()); }

    private static AssignmentContext context(UUID assignmentId, UUID student, AssignmentState state, long version,
                                             UUID current, Instant due, boolean lateAllowed) {
        var cohort = new Cohort(COHORT, new WorkspaceScope(ENTERPRISE, SCHOOL, TERM), "C", "Cohort", 1);
        var group = new InternshipGroup(GROUP, COHORT, "G", List.of(CASE), List.of(), 1);
        var assignment = new AssignmentDto(assignmentId, CASE, student, state, version, current);
        var task = new InternshipTask(new TaskDto(TASK, GROUP, "Task", "Description", due,
                TaskPriority.NORMAL, lateAllowed, 1L, List.of(assignment)));
        return new AssignmentContext(cohort, group, task, assignment);
    }

    @Test void firstUrlSubmissionUsesServerTimeAndUpdatesOnlyItsAssignment() {
        var result = submit();
        assertEquals(new SubmissionDto(SUBMISSION, ASSIGNMENT, 1, List.of(), input().url(), null, NOW, false), result);
        assertEquals(AssignmentState.SUBMITTED, memory.target.assignment().state());
        assertEquals(3L, memory.target.assignment().version());
        assertEquals(SUBMISSION, memory.target.assignment().currentSubmissionId());
        assertEquals(List.of(result), memory.rows);
        assertEquals(List.of("read-assignment", "submit-authorization", "ledger", "case-placement-guard",
                "lock-assignment", "submit-authorization", "append", "audit"), memory.events);
        assertEquals(1, memory.commits);
    }

    @Test void usesExistingAuditActionAndOnlyContractMetadataWithoutUrlOrNote() {
        service.submitUrlV1(auth, ASSIGNMENT, KEY,
                new SubmissionInput(2L, List.of(), "https://example.test/private", "Private note"));
        var audit = memory.audits.getFirst();
        assertEquals(AuditAction.SUBMISSION_CREATED.name(), audit.action());
        assertEquals(STUDENT, audit.actor());assertEquals(SCHOOL, audit.school());assertEquals(SUBMISSION, audit.resource());
        assertEquals(Map.of("assignmentId", ASSIGNMENT.toString(), "versionNo", 1, "fileIds", List.of(), "lateFlag", false), audit.metadata());
        assertFalse(audit.metadata().toString().contains("private"));
        assertFalse(audit.metadata().toString().contains("Private note"));
    }

    @Test void constructsCoreLedgerCommandWithServerActorOrgTargetAndCompletePayload() {
        submit();
        var command = memory.commands.getFirst();
        assertEquals(STUDENT.toString(), command.actorId());assertEquals(SCHOOL.toString(), command.organizationId());
        assertEquals("T3_SUBMISSION_CREATE", command.operationCode());assertEquals(KEY, command.key());
        assertEquals(201, command.responseStatus());
        assertEquals(Map.of("assignmentId", ASSIGNMENT, "request", input()), command.payload());
    }

    @Test void twentySequentialRetriesReturnTheOriginalValueAndHaveOneEffectInTheDouble() {
        var first = submit();
        for (int i = 1; i < 20; i++) assertEquals(first, submit());
        assertEquals(1, memory.rows.size());assertEquals(1, memory.audits.size());assertEquals(1, memory.callbacks);
        assertEquals(3L, memory.target.assignment().version());
        verify(access, times(21)).requireSubmit(eq(auth), any()); // 20 pre-replay + first mutation.
        verify(cases, times(1)).requireTaskParticipant(eq(auth), any(), any(), eq(CASE), any());
    }

    @ParameterizedTest @ValueSource(strings = {"url", "note", "version"})
    void changedPayloadWithSameKeyIsRejectedWithoutAnotherEffect(String field) {
        submit();
        var changed = new SubmissionInput(field.equals("version") ? 3L : 2L, List.of(),
                field.equals("url") ? "https://example.test/other" : input().url(), field.equals("note") ? "Changed" : null);
        error(409, "IDEMPOTENCY_KEY_REUSED", () -> service.submitUrlV1(auth, ASSIGNMENT, KEY, changed));
        assertEquals(1, memory.rows.size());assertEquals(1, memory.audits.size());
    }

    @Test void sameKeyForAnotherAssignmentIsAChangedPayloadInTheCoreActorOrgOperationScope() {
        var first = submit();
        var other = id(30);
        memory.target = context(other, STUDENT, AssignmentState.IN_PROGRESS, 2, null, NOW, false);
        error(409, "IDEMPOTENCY_KEY_REUSED", () -> service.submitUrlV1(auth, other, KEY, input()));
        assertEquals(1, memory.rows.size());assertEquals(1, memory.audits.size());
        var second = service.submitUrlV1(auth, other, id(21).toString(), input());
        assertEquals(other, second.assignmentId());assertEquals(ASSIGNMENT, first.assignmentId());
        assertNotEquals(first.submissionId(), second.submissionId());
        assertEquals(2, memory.callbacks);assertEquals(2, memory.rows.size());
    }

    @Test void freshKeyCannotCreateV1AgainAfterTheAssignmentWasSubmitted() {
        submit();
        error(409, "VERSION_CONFLICT", () -> service.submitUrlV1(auth, ASSIGNMENT, id(21).toString(), input()));
        assertEquals(1, memory.rows.size());assertEquals(1, memory.audits.size());
    }

    @Test void currentAuthorizationIsCheckedBeforeCachedReplay() {
        submit();
        doThrow(failure(403, "ACCESS_DENIED")).when(access).requireSubmit(eq(auth), any());
        error(403, "ACCESS_DENIED", this::submit);
        assertEquals(1, memory.commands.size());assertEquals(1, memory.rows.size());
    }

    static Stream<Arguments> ledgerErrors() {
        return Stream.of(Arguments.of(409, "REQUEST_IN_PROGRESS"), Arguments.of(409, "IDEMPOTENCY_RESPONSE_EXPIRED"),
                Arguments.of(503, "TRANSIENT_FAILURE"));
    }
    @ParameterizedTest @MethodSource("ledgerErrors")
    void ledgerFailuresPropagateWithoutExecutingMutation(int status, String code) {
        memory.ledgerFailure = failure(status, code);
        error(status, code, this::submit);
        assertEquals(0, memory.callbacks);assertTrue(memory.rows.isEmpty());assertTrue(memory.audits.isEmpty());
        verifyNoInteractions(cases);
    }

    @ParameterizedTest @ValueSource(strings = {"", "not-a-uuid", "1-1-1-1-1"})
    void invalidIdempotencyKeyNeverReachesTheLedger(String key) {
        error(400, "INVALID_REQUEST", () -> service.submitUrlV1(auth, ASSIGNMENT, key, input()));
        assertTrue(memory.commands.isEmpty());assertTrue(memory.rows.isEmpty());
    }

    @Test void nullKeyAndUnauthenticatedActorsFailClosed() {
        error(400, "INVALID_REQUEST", () -> service.submitUrlV1(auth, ASSIGNMENT, null, input()));
        Authentication unauthenticated = UsernamePasswordAuthenticationToken.unauthenticated("student", null);
        Authentication anonymous = new AnonymousAuthenticationToken("key", "anonymous",
                List.of(new SimpleGrantedAuthority("ROLE_ANONYMOUS")));
        Authentication untrusted = UsernamePasswordAuthenticationToken.authenticated("browser-user", null, List.of());
        for (Authentication actor : java.util.Arrays.asList(null, unauthenticated, anonymous, untrusted)) {
            error(401, "SESSION_EXPIRED", () -> service.submitUrlV1(actor, ASSIGNMENT, KEY, input()));
            error(401, "SESSION_EXPIRED", () -> service.history(actor, ASSIGNMENT, 0, 25));
        }
        assertTrue(memory.rows.isEmpty());
    }

    @Test void anotherStudentAndMentorCannotSubmitForTheStoredOwner() {
        for (var other : List.of(authentication(id(60)), authentication(id(61)))) {
            error(404, "RESOURCE_NOT_FOUND", () -> service.submitUrlV1(other, ASSIGNMENT, KEY, input()));
        }
        verifyNoInteractions(access, cases);assertTrue(memory.commands.isEmpty());
    }

    @Test void unavailableOrForbiddenAuthorizationNeverReachesMutation() {
        doThrow(failure(503, "DEPENDENCY_UNAVAILABLE")).when(access).requireSubmit(eq(auth), any());
        error(503, "DEPENDENCY_UNAVAILABLE", this::submit);
        verifyNoInteractions(cases);assertTrue(memory.commands.isEmpty());
    }

    @Test void missingAssignmentReturnsNotFoundBeforeAuthorizationOrHistory() {
        memory.target = null;
        error(404, "RESOURCE_NOT_FOUND", this::submit);
        error(404, "RESOURCE_NOT_FOUND", () -> service.history(auth, ASSIGNMENT, 0, 25));
        verifyNoInteractions(access, cases);assertEquals(0, memory.historyReads);
    }

    @Test void wrongAssignmentReturnedByAdapterFailsClosed() {
        memory.target = context(id(55), STUDENT, AssignmentState.IN_PROGRESS, 2L, null, NOW, false);
        error(503, "DEPENDENCY_UNAVAILABLE", this::submit);
        verifyNoInteractions(access, cases);
    }

    @ParameterizedTest @EnumSource(value = AssignmentState.class, names = "IN_PROGRESS", mode = EnumSource.Mode.EXCLUDE)
    void onlyInProgressCanSubmit(AssignmentState state) {
        memory.target = context(ASSIGNMENT, STUDENT, state, 2L, null, NOW, false);
        error(409, "STATE_CONFLICT", this::submit);
        assertTrue(memory.rows.isEmpty());assertTrue(memory.audits.isEmpty());
    }

    @ParameterizedTest @ValueSource(longs = {0, 1, 3, 9_007_199_254_740_991L})
    void expectedAssignmentVersionMustMatch(long version) {
        error(409, "VERSION_CONFLICT", () -> service.submitUrlV1(auth, ASSIGNMENT, KEY,
                new SubmissionInput(version, List.of(), input().url(), null)));
        assertTrue(memory.rows.isEmpty());
    }

    @Test void rechecksVersionFromLockedAssignmentNotThePreAuthorizationRead() {
        memory.lockedOverride = context(ASSIGNMENT, STUDENT, AssignmentState.IN_PROGRESS, 3L, null, NOW, false);
        error(409, "VERSION_CONFLICT", this::submit);
        assertTrue(memory.rows.isEmpty());
    }

    @Test void authorizationIsRepeatedAfterLockBeforeWrite() {
        doNothing().doThrow(failure(403, "ACCESS_DENIED")).when(access).requireSubmit(eq(auth), any());
        error(403, "ACCESS_DENIED", this::submit);
        assertTrue(memory.rows.isEmpty());assertTrue(memory.audits.isEmpty());
    }

    @Test void cannotAdvanceMaxVersionOrUseADanglingCurrentPointer() {
        long max = 9_007_199_254_740_991L;
        memory.target = context(ASSIGNMENT, STUDENT, AssignmentState.IN_PROGRESS, max, null, NOW, false);
        error(409, "VERSION_CONFLICT", () -> service.submitUrlV1(auth, ASSIGNMENT, KEY,
                new SubmissionInput(max, List.of(), input().url(), null)));
        memory.target = context(ASSIGNMENT, STUDENT, AssignmentState.IN_PROGRESS, 2, id(90), NOW, false);
        error(503, "DEPENDENCY_UNAVAILABLE", this::submit);
        assertTrue(memory.rows.isEmpty());
    }

    @Test void existingHistoryIsNeverOverwrittenEvenWithMissingCurrentPointer() {
        var first = row(1, id(90));memory.rows.add(first);
        error(409, "STATE_CONFLICT", this::submit);
        assertEquals(List.of(first), memory.rows);assertTrue(memory.audits.isEmpty());
    }

    static Stream<Arguments> guardErrors() {
        return Stream.of(Arguments.of(WorkspaceRuleException.Kind.STATE_CONFLICT),
                Arguments.of(WorkspaceRuleException.Kind.SCOPE_MISMATCH),
                Arguments.of(WorkspaceRuleException.Kind.UNAVAILABLE),
                Arguments.of(WorkspaceRuleException.Kind.VERSION_CONFLICT));
    }
    @ParameterizedTest @MethodSource("guardErrors")
    void casePlacementGuardErrorsAbortBeforeAssignmentLock(WorkspaceRuleException.Kind kind) {
        // Synthetic provider failures: state includes inactive Placement / terminal Case / future effectiveAt.
        when(cases.requireTaskParticipant(eq(auth), any(), any(), eq(CASE), any()))
                .thenThrow(new WorkspaceRuleException(kind));
        assertEquals(kind, assertThrows(WorkspaceRuleException.class, this::submit).kind());
        assertFalse(memory.events.contains("lock-assignment"));assertTrue(memory.rows.isEmpty());
    }

    @Test void missingCaseProviderAndWrongSourceStudentFailClosed() {
        when(cases.requireTaskParticipant(eq(auth), any(), any(), eq(CASE), any())).thenReturn(null);
        error(503, "DEPENDENCY_UNAVAILABLE", this::submit);
        when(cases.requireTaskParticipant(eq(auth), any(), any(), eq(CASE), any())).thenReturn(id(99));
        error(503, "DEPENDENCY_UNAVAILABLE", this::submit);
        assertTrue(memory.rows.isEmpty());assertFalse(memory.events.contains("lock-assignment"));
    }

    @Test void scopeOrOwnerChangeDuringLockCannotUseOldGuardResult() {
        memory.lockedOverride = context(ASSIGNMENT, id(99), AssignmentState.IN_PROGRESS, 2, null, NOW, false);
        error(503, "DEPENDENCY_UNAVAILABLE", this::submit);assertTrue(memory.rows.isEmpty());
    }

    @Test void fileBranchIsBlockedWithoutPretendingPendingFilesAreClean() {
        error(503, "DEPENDENCY_UNAVAILABLE", () -> service.submitUrlV1(auth, ASSIGNMENT, KEY,
                new SubmissionInput(2L, List.of(id(44)), null, null)));
        assertTrue(memory.rows.isEmpty());assertTrue(memory.audits.isEmpty());
    }

    @Test void fileSubmissionRequiresTheWholeBoundCleanSetInsideTheEffectAndKeepsOrder(){
        var fileChecks=mock(Files.class);service=new SubmissionService(memory,access,cases,Clock.fixed(NOW,ZoneOffset.UTC),()->SUBMISSION,fileChecks);
        var ids=java.util.stream.LongStream.rangeClosed(200,219).mapToObj(SubmissionServiceTest::id).toList();
        var input=new SubmissionInput(2L,ids,null,"Files only");var first=service.submitUrl(auth,ASSIGNMENT,KEY,input);
        assertNull(first.url());assertEquals(ids,first.fileIds());assertEquals(first,service.submitUrl(auth,ASSIGNMENT,KEY,input));
        verify(fileChecks,times(1)).requireCleanBound(auth,ASSIGNMENT,ids);assertEquals(1,memory.rows.size());
    }
    @Test void anyUncleanOrWrongBindingRejectsTheWholeSubmissionWithoutAssignmentAdvance(){
        var fileChecks=mock(Files.class);service=new SubmissionService(memory,access,cases,Clock.fixed(NOW,ZoneOffset.UTC),()->SUBMISSION,fileChecks);
        doThrow(failure(422,"FILE_NOT_CLEAN")).when(fileChecks).requireCleanBound(any(),any(),any());
        error(422,"FILE_NOT_CLEAN",()->service.submitUrl(auth,ASSIGNMENT,KEY,new SubmissionInput(2L,List.of(id(200),id(201)),null,null)));
        assertTrue(memory.rows.isEmpty());assertTrue(memory.audits.isEmpty());assertEquals(2L,memory.target.assignment().version());
    }
    @Test void revisionCanSwitchFromUrlToFilesWithoutChangingEarlierArtifact(){
        var first=revisionReady();var fileChecks=mock(Files.class);service=new SubmissionService(memory,access,cases,Clock.fixed(NOW,ZoneOffset.UTC),()->id(400),fileChecks);
        var ids=List.of(id(200),id(201));var second=service.submitUrl(auth,ASSIGNMENT,id(302).toString(),new SubmissionInput(5L,ids,null,null));
        assertEquals(2,second.versionNo());assertEquals(ids,second.fileIds());assertEquals(first,memory.rows.getFirst());assertEquals("https://example.test/v1",first.url());
    }

    @Test void deadlineBoundaryIsInclusiveAndLateAllowedIsReadFromStoredTask() {
        assertFalse(submit().lateFlag());
        memory.target = context(id(31), STUDENT, AssignmentState.IN_PROGRESS, 2, null, NOW.minusNanos(1), true);
        assertTrue(service.submitUrlV1(auth, id(31), id(21).toString(), input()).lateFlag());
        memory.target = context(id(32), STUDENT, AssignmentState.IN_PROGRESS, 2, null, NOW.plusNanos(1), false);
        assertFalse(service.submitUrlV1(auth, id(32), id(22).toString(), input()).lateFlag());
    }

    @Test void lateForbiddenHasNoSuccessEffects() {
        memory.target = context(ASSIGNMENT, STUDENT, AssignmentState.IN_PROGRESS, 2, null, NOW.minusNanos(1), false);
        error(422, "SUBMISSION_LATE", this::submit);
        assertTrue(memory.rows.isEmpty());assertTrue(memory.audits.isEmpty());assertTrue(memory.ledger.isEmpty());
    }

    @Test void deadlineClockIsReadAfterSourceAndAssignmentLockWaits() {
        var clock = mock(Clock.class);
        when(clock.instant()).thenReturn(NOW, NOW.plusNanos(1));
        service = new SubmissionService(memory, access, cases, clock, () -> SUBMISSION);
        error(422, "SUBMISSION_LATE", this::submit);
        assertTrue(memory.rows.isEmpty());
    }

    @Test void persistenceCasFailurePropagatesAndDoesNotWriteAuditOrLedgerSuccess() {
        memory.appendFailure = failure(409, "VERSION_CONFLICT");
        error(409, "VERSION_CONFLICT", this::submit);
        assertTrue(memory.rows.isEmpty());assertTrue(memory.audits.isEmpty());assertTrue(memory.ledger.isEmpty());
    }

    @Test void auditFailureRollsBackTheTestDoubleAndRetryWithSameKeyCanSucceed() {
        memory.auditFailure = failure(500, "AUDIT_WRITE_FAILED");
        error(500, "AUDIT_WRITE_FAILED", this::submit);
        assertEquals(AssignmentState.IN_PROGRESS, memory.target.assignment().state());
        assertEquals(2L, memory.target.assignment().version());assertNull(memory.target.assignment().currentSubmissionId());
        assertTrue(memory.rows.isEmpty());assertTrue(memory.audits.isEmpty());assertTrue(memory.ledger.isEmpty());
        assertEquals(1, memory.rollbacks);
        memory.auditFailure = null;
        assertEquals(1, submit().versionNo());assertEquals(1, memory.rows.size());assertEquals(1, memory.audits.size());
    }

    @Test void readsImmutableStoredHistoryWithoutCreatingOrReconstructingRevisions() {
        var v1 = row(1, id(90));var v2 = row(2, id(91));
        memory.rows.addAll(List.of(v1, v2));
        var result = service.history(auth, ASSIGNMENT, 0, 25);
        assertEquals(List.of(v2, v1), result.content());assertEquals(2, result.totalElements());
        assertThrows(UnsupportedOperationException.class, () -> result.content().clear());
        memory.rows.clear();assertEquals(List.of(v2, v1), result.content());
        assertEquals("https://example.test/v1", v1.url());assertEquals("Note 1", v1.note());
        verify(access).requireRead(auth, memory.target);verifyNoInteractions(cases);
        assertTrue(memory.commands.isEmpty());assertTrue(memory.audits.isEmpty());
    }

    @Test void historyPaginationPreservesStorageCountAndVersionOrder() {
        for (int v = 1; v <= 4; v++) memory.rows.add(row(v, id(90 + v)));
        var result = service.history(auth, ASSIGNMENT, 1, 2);
        assertEquals(List.of(2, 1), result.content().stream().map(SubmissionDto::versionNo).toList());
        assertEquals(4, result.totalElements());assertEquals(List.of(1, 2), memory.lastPage);
        assertTrue(service.history(auth, ASSIGNMENT, 2, 2).content().isEmpty());
    }

    @Test void emptyHistoryIsNotAnInventedSubmission() {
        var result = service.history(auth, ASSIGNMENT, 0, 25);
        assertTrue(result.content().isEmpty());assertEquals(0, result.totalElements());
        assertTrue(memory.rows.isEmpty());assertTrue(memory.audits.isEmpty());
    }

    @Test void historyRequiresCurrentReadPermissionIncludingForAnOldVersion() {
        memory.rows.add(row(1, id(90)));
        doThrow(failure(404, "RESOURCE_NOT_FOUND")).when(access).requireRead(eq(auth), any());
        error(404, "RESOURCE_NOT_FOUND", () -> service.history(auth, ASSIGNMENT, 0, 25));
        assertEquals(0, memory.historyReads);verifyNoInteractions(cases);
    }

    @ParameterizedTest @ValueSource(ints = {-1, 10_001})
    void historyPageIsBounded(int page) {
        error(400, "INVALID_PAGINATION", () -> service.history(auth, ASSIGNMENT, page, 25));
        assertEquals(0, memory.historyReads);verifyNoInteractions(access);
    }

    @ParameterizedTest @ValueSource(ints = {-1, 0, 101})
    void historySizeIsBounded(int size) {
        error(400, "INVALID_PAGINATION", () -> service.history(auth, ASSIGNMENT, 0, size));
        assertEquals(0, memory.historyReads);
    }

    @Test void foreignOrUnorderedHistoryFromAdapterIsRejected() {
        var foreign = new SubmissionDto(id(90), id(99), 1, List.of(), input().url(), null, NOW, false);
        memory.historyOverride = new HistoryPage(List.of(foreign), 1);
        error(503, "DEPENDENCY_UNAVAILABLE", () -> service.history(auth, ASSIGNMENT, 0, 25));
        memory.historyOverride = new HistoryPage(List.of(row(1, id(90)), row(2, id(91))), 2);
        error(503, "DEPENDENCY_UNAVAILABLE", () -> service.history(auth, ASSIGNMENT, 0, 25));
        memory.historyOverride = new HistoryPage(List.of(row(1, id(90)), row(2, id(91))), 2);
        error(503, "DEPENDENCY_UNAVAILABLE", () -> service.history(auth, ASSIGNMENT, 0, 1));
    }

    @Test void historyProjectionDefensivelyCopiesListsAndRejectsInvalidCounts() {
        var values = new ArrayList<>(List.of(row(1, id(90))));
        var page = new HistoryPage(values, 1);values.clear();
        assertEquals(1, page.content().size());
        assertThrows(IllegalArgumentException.class, () -> new HistoryPage(page.content(), 0));
        assertThrows(IllegalArgumentException.class, () -> new HistoryPage(List.of(), -1));
    }

    /** Only a fixture transition for the existing Student Start API, not integration evidence. */
    private void fixtureStartRevision() {
        var a=memory.target.assignment();assertEquals(AssignmentState.REVISION_REQUIRED,a.state());
        memory.target=context(ASSIGNMENT,STUDENT,AssignmentState.IN_PROGRESS,a.version()+1,a.currentSubmissionId(),NOW,false);
    }
    private SubmissionDto submitNext(String key) {
        return service.submitUrl(auth,ASSIGNMENT,key,new SubmissionInput(memory.target.assignment().version(),List.of(),
                "https://example.test/revised","Revision note"));
    }
    private SubmissionDto revisionReady() {
        var first=submit();service.review(mentor,first.submissionId(),id(301).toString(),new ReviewInput(3L,ReviewVerdict.REQUEST_REVISION,"Revise"));
        fixtureStartRevision();return first;
    }

    @Test void v1RevisionV2AcceptPreservesBothArtifactsAndReviewsInTheUnitModel() {
        var first=revisionReady();var firstReview=memory.reviews.getFirst();var second=submitNext(id(302).toString());
        assertEquals(2,second.versionNo());assertEquals(6L,memory.target.assignment().version());
        assertEquals(AssignmentState.SUBMITTED,memory.target.assignment().state());
        var accepted=service.review(mentor,second.submissionId(),id(303).toString(),new ReviewInput(6L,ReviewVerdict.ACCEPT,"Accepted"));
        assertEquals(7L,accepted.assignmentVersion());assertEquals(AssignmentState.COMPLETED,memory.target.assignment().state());
        assertEquals(List.of(first,second),memory.rows);assertEquals(firstReview,memory.reviews.getFirst());
        assertEquals(List.of(second,first),service.history(auth,ASSIGNMENT,0,25).content());
        var revised=memory.audits.get(2);assertEquals("SUBMISSION_REVISED",revised.action());assertEquals(second.submissionId(),revised.resource());
        assertEquals(Map.of("assignmentId",ASSIGNMENT.toString(),"versionNo",2,"previousSubmissionId",first.submissionId().toString(),"fileIds",List.of(),"lateFlag",false),revised.metadata());
        assertFalse(revised.metadata().toString().contains("Revision note"));assertFalse(revised.metadata().toString().contains("https://"));
    }

    @Test void repeatedRevisionCyclesSupportV3AndBeyondWithoutOverwritingOldRows() {
        var first=revisionReady();var current=submitNext(id(302).toString());
        for(int version=3;version<=5;version++) {
            service.review(mentor,current.submissionId(),id(310+version).toString(),
                    new ReviewInput(memory.target.assignment().version(),ReviewVerdict.REQUEST_REVISION,"Revise again"));
            fixtureStartRevision();current=submitNext(id(320+version).toString());assertEquals(version,current.versionNo());
        }
        assertEquals(5,memory.rows.size());assertEquals(first,memory.rows.getFirst());assertEquals(4,memory.reviews.size());
    }

    @Test void oldV1ReviewIsStaleWhenV2IsCurrentEvenIfTheOldReviewAlreadyExists() {
        var first=revisionReady();var second=submitNext(id(302).toString());
        error(409,"STALE_SUBMISSION",()->service.review(mentor,first.submissionId(),id(303).toString(),new ReviewInput(6L,ReviewVerdict.ACCEPT,"Old")));
        assertEquals(1,memory.reviews.size());assertEquals(second.submissionId(),memory.target.assignment().currentSubmissionId());
    }

    @Test void revisionReplayReturnsTheSameArtifactAndRejectsChangedPayload() {
        revisionReady();var request=new SubmissionInput(5L,List.of(),"https://example.test/v2",null);String key=id(302).toString();
        var second=service.submitUrl(auth,ASSIGNMENT,key,request);
        assertEquals(second,service.submitUrl(auth,ASSIGNMENT,key,request));assertEquals(2,memory.rows.size());
        error(409,"IDEMPOTENCY_KEY_REUSED",()->service.submitUrl(auth,ASSIGNMENT,key,new SubmissionInput(5L,List.of(),"https://example.test/changed",null)));
    }

    @Test void revisionRevalidatesOwnerAndScopeBeforeCachedReplay() {
        revisionReady();var request=new SubmissionInput(5L,List.of(),"https://example.test/v2",null);String key=id(302).toString();
        service.submitUrl(auth,ASSIGNMENT,key,request);
        doThrow(failure(403,"ACCESS_DENIED")).when(access).requireSubmit(eq(auth),any());
        error(403,"ACCESS_DENIED",()->service.submitUrl(auth,ASSIGNMENT,key,request));assertEquals(2,memory.rows.size());
    }

    @ParameterizedTest @ValueSource(strings={"missing","accepted"})
    void previousArtifactRequiresARequestRevisionReview(String kind) {
        var first=revisionReady();memory.reviews.clear();
        if(kind.equals("accepted")) memory.reviews.add(new ReviewDto(id(390),first.submissionId(),1,ReviewVerdict.ACCEPT,"Accepted",MENTOR,NOW,4L));
        error(409,"STATE_CONFLICT",()->submitNext(id(302).toString()));assertEquals(List.of(first),memory.rows);
    }

    @Test void revisionDoesNotSkipTheStudentStartTransition() {
        var first=submit();service.review(mentor,first.submissionId(),id(301).toString(),new ReviewInput(3L,ReviewVerdict.REQUEST_REVISION,"Revise"));
        error(409,"STATE_CONFLICT",()->submitNext(id(302).toString()));assertEquals(1,memory.rows.size());
    }

    @Test void competingRevisionWithOldExpectedVersionCannotCreateAnotherVersion() {
        revisionReady();var request=new SubmissionInput(5L,List.of(),"https://example.test/v2",null);
        service.submitUrl(auth,ASSIGNMENT,id(302).toString(),request);
        error(409,"VERSION_CONFLICT",()->service.submitUrl(auth,ASSIGNMENT,id(303).toString(),request));assertEquals(2,memory.rows.size());
    }

    @ParameterizedTest @ValueSource(strings={"append","audit","ledger"})
    void revisionFailureRollsBackAllEffectsInTheUnitDouble(String stage) {
        var first=revisionReady();int audits=memory.audits.size(),records=memory.ledger.size();
        if(stage.equals("append"))memory.appendFailure=failure(409,"VERSION_CONFLICT");
        if(stage.equals("audit"))memory.auditFailure=failure(503,"DEPENDENCY_UNAVAILABLE");
        if(stage.equals("ledger"))memory.ledgerFailure=failure(503,"TRANSIENT_FAILURE");
        assertThrows(OperationFailure.class,()->submitNext(id(302).toString()));
        assertEquals(List.of(first),memory.rows);assertEquals(audits,memory.audits.size());assertEquals(records,memory.ledger.size());
        assertEquals(5L,memory.target.assignment().version());assertEquals(AssignmentState.IN_PROGRESS,memory.target.assignment().state());
    }

    @Test void revisionDeadlineUsesTheExistingInclusiveDueAtPolicy() {
        var first=revisionReady();var a=memory.target.assignment();
        memory.target=context(ASSIGNMENT,STUDENT,AssignmentState.IN_PROGRESS,a.version(),first.submissionId(),NOW.minusNanos(1),false);
        error(422,"SUBMISSION_LATE",()->submitNext(id(302).toString()));assertEquals(1,memory.rows.size());
        memory.target=context(ASSIGNMENT,STUDENT,AssignmentState.IN_PROGRESS,a.version(),first.submissionId(),NOW,false);
        assertFalse(submitNext(id(302).toString()).lateFlag());
    }

    @Test void revisionRejectsAnOlderCurrentPointerInsteadOfFillingAHoleInHistory() {
        var first=revisionReady();memory.rows.add(new SubmissionDto(id(399),ASSIGNMENT,3,List.of(),"https://example.test/v3",null,NOW,false));
        error(503,"DEPENDENCY_UNAVAILABLE",()->submitNext(id(302).toString()));assertEquals(2,memory.rows.size());
        assertEquals(first.submissionId(),memory.target.assignment().currentSubmissionId());
    }

    @ParameterizedTest @ValueSource(ints={128,1024,Integer.MAX_VALUE})
    void artifactVersionsUseNumericEqualityAndCannotOverflow(int version) {
        var previous=new SubmissionDto(SUBMISSION,ASSIGNMENT,version,List.of(),"https://example.test/previous",null,NOW,false);
        memory.rows.add(previous);memory.reviews.add(new ReviewDto(id(401),SUBMISSION,Integer.valueOf(version),ReviewVerdict.REQUEST_REVISION,"Revise",MENTOR,NOW,4L));
        memory.target=context(ASSIGNMENT,STUDENT,AssignmentState.IN_PROGRESS,5L,SUBMISSION,NOW,false);
        if(version==Integer.MAX_VALUE)error(409,"VERSION_CONFLICT",()->submitNext(id(302).toString()));
        else assertEquals(version+1,submitNext(id(302).toString()).versionNo());
        assertEquals(previous,memory.rows.getFirst());
    }

    private void prepareReview() {
        memory.rows.add(row(1, SUBMISSION));
        memory.target = context(ASSIGNMENT, STUDENT, AssignmentState.SUBMITTED, 3, SUBMISSION, NOW, false);
        service = new SubmissionService(memory, access, cases, Clock.fixed(NOW, ZoneOffset.UTC), () -> id(81));
    }
    private static ReviewInput reviewInput() { return new ReviewInput(3L, ReviewVerdict.REQUEST_REVISION, "Please revise"); }
    private ReviewDto review() { return service.review(mentor, SUBMISSION, KEY, reviewInput()); }
    private void noReviewEffects() {
        assertTrue(memory.reviews.isEmpty());assertTrue(memory.audits.isEmpty());assertTrue(memory.ledger.isEmpty());
        assertEquals(AssignmentState.SUBMITTED, memory.target.assignment().state());
        assertEquals(3L, memory.target.assignment().version());assertEquals(SUBMISSION, memory.target.assignment().currentSubmissionId());
    }

    @ParameterizedTest @EnumSource(ReviewVerdict.class)
    void mentorReviewTransitionsOnceAndPreservesImmutableArtifact(ReviewVerdict verdict) {
        prepareReview();var original = List.copyOf(memory.rows);
        var result = service.review(mentor, SUBMISSION, KEY, new ReviewInput(3L, verdict, " Reviewed "));
        assertEquals(new ReviewDto(id(81), SUBMISSION, 1, verdict, "Reviewed", MENTOR, NOW, 4L), result);
        assertEquals(verdict == ReviewVerdict.ACCEPT ? AssignmentState.COMPLETED : AssignmentState.REVISION_REQUIRED,
                memory.target.assignment().state());
        assertEquals(4L, memory.target.assignment().version());assertEquals(SUBMISSION, memory.target.assignment().currentSubmissionId());
        assertEquals(original, memory.rows);assertEquals(List.of(result), memory.reviews);
        assertEquals(List.of("read-submission", "read-assignment", "review-authorization", "ledger", "case-placement-guard",
                "lock-assignment", "review-authorization", "read-submission", "append-review", "audit"), memory.events);
        verify(access, never()).requireSubmit(any(), any());
    }

    @Test void reviewUsesTypedCoreLedgerAndCanonicalAuditWithoutFreeText() {
        prepareReview();var result = review();var command = memory.commands.getFirst();
        assertEquals(MENTOR.toString(), command.actorId());assertEquals(SCHOOL.toString(), command.organizationId());
        assertEquals("T3_SUBMISSION_REVIEW", command.operationCode());assertEquals(KEY, command.key());assertEquals(201, command.responseStatus());
        assertEquals(Map.of("submissionId", SUBMISSION, "request", reviewInput()), command.payload());
        assertEquals(List.of(ReviewDto.class), memory.responseTypes);assertEquals(List.of(result.reviewId().toString()), memory.effectRefs);
        var audit = memory.audits.getFirst();
        assertEquals("SUBMISSION_REVIEWED", audit.action());assertEquals(MENTOR, audit.actor());
        assertEquals(SCHOOL, audit.school());assertEquals(SUBMISSION, audit.resource());
        assertNotEquals(result.reviewId(), audit.resource());
        assertEquals(Map.of("assignmentId", ASSIGNMENT.toString(), "reviewedVersion", 1,
                "verdict", "REQUEST_REVISION", "assignmentVersion", 4L), audit.metadata());
        assertFalse(audit.metadata().toString().contains("Please revise"));
        assertFalse(audit.metadata().toString().contains("https://"));
    }

    static Stream<Arguments> missingReviewComments() {
        return Stream.of(ReviewVerdict.values()).flatMap(verdict -> Stream.<String>of(null, "", " \t", "\u00a0\u3000")
                .map(comment -> Arguments.of(verdict, comment)));
    }
    @ParameterizedTest @MethodSource("missingReviewComments")
    void bothReviewVerdictsRejectMissingOrBlankCommentsBeforeSideEffects(ReviewVerdict verdict, String comment) {
        prepareReview();
        assertThrows(IllegalArgumentException.class, () -> service.review(mentor, SUBMISSION, KEY, new ReviewInput(3L, verdict, comment)));
        noReviewEffects();verifyNoInteractions(access, cases);assertTrue(memory.commands.isEmpty());
    }

    @ParameterizedTest @ValueSource(strings = {"ACCEPT", "REQUEST_REVISION"})
    void reviewParserMissingCommentCannotEnterTheApplication(String verdict) {
        prepareReview();
        error(400, "SCHEMA_VALIDATION", () -> service.review(mentor, SUBMISSION, KEY,
                vn.utbridora.auth.modules.internship.api.SubmissionJson.review(
                        "{\"expectedAssignmentVersion\":3,\"verdict\":\"" + verdict + "\"}")));
        noReviewEffects();verifyNoInteractions(access, cases);
    }

    @ParameterizedTest @ValueSource(strings = {"STUDENT", "HR", "ADMIN"})
    void nonMentorRolesCannotBypassTheReviewAuthorizationBoundary(String role) {
        prepareReview();
        var deniedActor = UsernamePasswordAuthenticationToken.authenticated(
                new AppPrincipal(id(82).toString(), "synthetic@example.test", null, 1, List.of()), null,
                List.of(new SimpleGrantedAuthority("ROLE_" + role)));
        doThrow(new WorkspaceRuleException(WorkspaceRuleException.Kind.DENIED)).when(access).requireReview(eq(deniedActor), any());
        assertEquals(WorkspaceRuleException.Kind.DENIED, assertThrows(WorkspaceRuleException.class,
                () -> service.review(deniedActor, SUBMISSION, KEY, reviewInput())).kind());
        noReviewEffects();verifyNoInteractions(cases);assertTrue(memory.commands.isEmpty());
    }

    @ParameterizedTest @EnumSource(value = WorkspaceRuleException.Kind.class, names = {"SCOPE_MISMATCH", "DENIED", "UNAVAILABLE"})
    void reviewCurrentScopeRevocationOrUnavailableAuthorityStopsBeforeLedger(WorkspaceRuleException.Kind kind) {
        prepareReview();doThrow(new WorkspaceRuleException(kind)).when(access).requireReview(eq(mentor), any());
        assertEquals(kind, assertThrows(WorkspaceRuleException.class, this::review).kind());
        noReviewEffects();verifyNoInteractions(cases);assertTrue(memory.commands.isEmpty());
    }

    @Test void reviewAnonymousAndUntrustedPrincipalNeverReachPorts() {
        prepareReview();
        var anonymous = new AnonymousAuthenticationToken("key", "anonymous", List.of(new SimpleGrantedAuthority("ROLE_ANONYMOUS")));
        for (Authentication actor : java.util.Arrays.asList(null, anonymous,
                UsernamePasswordAuthenticationToken.unauthenticated("mentor", null),
                UsernamePasswordAuthenticationToken.authenticated("browser-mentor", null, List.of()))) {
            error(401, "SESSION_EXPIRED", () -> service.review(actor, SUBMISSION, KEY, reviewInput()));
        }
        noReviewEffects();verifyNoInteractions(access, cases);assertTrue(memory.events.isEmpty());
    }

    static Stream<Arguments> reviewSourceStates() {
        return Stream.of(Arguments.of("WAITING_START", "ACTIVE", -1L), Arguments.of("COMPLETED", "ACTIVE", -1L),
                Arguments.of("IN_PROGRESS", "APPROVED", -1L), Arguments.of("IN_PROGRESS", "CANCELLED", -1L),
                Arguments.of("IN_PROGRESS", "COMPLETED", -1L), Arguments.of("IN_PROGRESS", "ACTIVE", 1L));
    }
    @ParameterizedTest @MethodSource("reviewSourceStates")
    void reviewPropagatesTheExistingCasePlacementGate(String caseState, String placementState, long effectiveOffset) {
        prepareReview();
        // Synthetic source behind the mocked port; actual JDBC/T5 locking still needs integration.
        when(cases.requireTaskParticipant(eq(mentor), any(), any(), eq(CASE), any())).thenAnswer(call -> {
            if (!InternshipActivityPolicy.hasRequiredStateAndStartTime(caseState, placementState,
                    NOW.plusSeconds(effectiveOffset), call.getArgument(4))) {
                throw new WorkspaceRuleException(WorkspaceRuleException.Kind.STATE_CONFLICT);
            }
            return STUDENT;
        });
        assertEquals(WorkspaceRuleException.Kind.STATE_CONFLICT, assertThrows(WorkspaceRuleException.class, this::review).kind());
        noReviewEffects();assertFalse(memory.events.contains("lock-assignment"));
    }

    @ParameterizedTest @ValueSource(booleans = {false, true})
    void reviewRejectsMissingOrMismatchedSourceStudent(boolean mismatched) {
        prepareReview();
        when(cases.requireTaskParticipant(eq(mentor), any(), any(), eq(CASE), any())).thenReturn(mismatched ? id(99) : null);
        error(503, "DEPENDENCY_UNAVAILABLE", this::review);noReviewEffects();
        assertFalse(memory.events.contains("lock-assignment"));
    }

    @ParameterizedTest @EnumSource(value = AssignmentState.class, names = "SUBMITTED", mode = EnumSource.Mode.EXCLUDE)
    void reviewCannotRunFromAnyOtherAssignmentState(AssignmentState state) {
        prepareReview();memory.target = context(ASSIGNMENT, STUDENT, state, 3L, SUBMISSION, NOW, false);
        error(409, "STATE_CONFLICT", this::review);
        assertEquals(state, memory.target.assignment().state());assertEquals(3L, memory.target.assignment().version());
        assertTrue(memory.reviews.isEmpty());assertTrue(memory.audits.isEmpty());assertTrue(memory.ledger.isEmpty());
    }

    @ParameterizedTest @ValueSource(longs = {0, 2, 4})
    void reviewRejectsStaleExpectedAssignmentVersion(long expected) {
        prepareReview();
        error(409, "VERSION_CONFLICT", () -> service.review(mentor, SUBMISSION, KEY,
                new ReviewInput(expected, ReviewVerdict.ACCEPT, "Accepted")));noReviewEffects();
    }

    @Test void reviewCannotAdvanceMaxVersion() {
        prepareReview();long max = 9_007_199_254_740_991L;
        memory.target = context(ASSIGNMENT, STUDENT, AssignmentState.SUBMITTED, max, SUBMISSION, NOW, false);
        error(409, "VERSION_CONFLICT", () -> service.review(mentor, SUBMISSION, KEY,
                new ReviewInput(max, ReviewVerdict.ACCEPT, "Accepted")));
        assertTrue(memory.reviews.isEmpty());assertTrue(memory.audits.isEmpty());assertEquals(max, memory.target.assignment().version());
    }

    @Test void reviewOldSubmissionUsesStaleSubmissionEvenWhenVersionAlsoChanged() {
        prepareReview();memory.target = context(ASSIGNMENT, STUDENT, AssignmentState.SUBMITTED, 5L, id(91), NOW, false);
        error(409, "STALE_SUBMISSION", this::review);
        assertTrue(memory.reviews.isEmpty());assertTrue(memory.audits.isEmpty());assertTrue(memory.ledger.isEmpty());
        assertEquals(id(91), memory.target.assignment().currentSubmissionId());
    }

    @Test void reviewRechecksCurrentPointerAndVersionUnderAssignmentLock() {
        prepareReview();memory.lockedOverride = context(ASSIGNMENT, STUDENT, AssignmentState.SUBMITTED, 4L, SUBMISSION, NOW, false);
        error(409, "VERSION_CONFLICT", this::review);noReviewEffects();
        memory.lockedOverride = context(ASSIGNMENT, STUDENT, AssignmentState.SUBMITTED, 5L, id(91), NOW, false);
        error(409, "STALE_SUBMISSION", this::review);noReviewEffects();
    }

    @Test void reviewRevalidatesMentorAfterLocksAndDetectsChangedResourceIdentity() {
        prepareReview();
        doNothing().doThrow(failure(403, "ACCESS_DENIED")).when(access).requireReview(eq(mentor), any());
        error(403, "ACCESS_DENIED", this::review);noReviewEffects();
        doNothing().when(access).requireReview(eq(mentor), any());
        memory.lockedOverride = context(ASSIGNMENT, id(99), AssignmentState.SUBMITTED, 3L, SUBMISSION, NOW, false);
        error(503, "DEPENDENCY_UNAVAILABLE", this::review);noReviewEffects();
    }

    @Test void sequentialReviewRetriesHaveOneImmutableReviewAuditAndVersionIncrementInTheDouble() {
        prepareReview();var original = List.copyOf(memory.rows);var first = review();
        for (int i = 1; i < 20; i++) assertEquals(first, review());
        assertEquals(List.of(first), memory.reviews);assertEquals(1, memory.audits.size());assertEquals(1, memory.callbacks);
        assertEquals(4L, memory.target.assignment().version());assertEquals(original, memory.rows);
        verify(access, times(21)).requireReview(eq(mentor), any());
        verify(cases, times(1)).requireTaskParticipant(eq(mentor), any(), any(), eq(CASE), any());
    }

    @Test void revokedMentorCannotReadCachedReviewResponse() {
        prepareReview();review();
        doThrow(new WorkspaceRuleException(WorkspaceRuleException.Kind.DENIED)).when(access).requireReview(eq(mentor), any());
        assertEquals(WorkspaceRuleException.Kind.DENIED, assertThrows(WorkspaceRuleException.class, this::review).kind());
        assertEquals(1, memory.commands.size());assertEquals(1, memory.reviews.size());assertEquals(1, memory.audits.size());
    }

    @ParameterizedTest @ValueSource(strings = {"verdict", "comment", "version"})
    void changedReviewPayloadCannotReuseTheIdempotencyKey(String field) {
        prepareReview();review();
        var changed = new ReviewInput(field.equals("version") ? 4L : 3L,
                field.equals("verdict") ? ReviewVerdict.ACCEPT : ReviewVerdict.REQUEST_REVISION,
                field.equals("comment") ? "Different comment" : "Please revise");
        error(409, "IDEMPOTENCY_KEY_REUSED", () -> service.review(mentor, SUBMISSION, KEY, changed));
        assertEquals(1, memory.reviews.size());assertEquals(1, memory.audits.size());assertEquals(4L, memory.target.assignment().version());
    }

    @ParameterizedTest @EnumSource(ReviewVerdict.class)
    void duplicateReviewWithFreshKeyCannotChangeTerminalReviewState(ReviewVerdict verdict) {
        prepareReview();var first = service.review(mentor, SUBMISSION, KEY, new ReviewInput(3L, verdict, "Reviewed"));
        error(409, "STATE_CONFLICT", () -> service.review(mentor, SUBMISSION, id(21).toString(),
                new ReviewInput(4L, verdict, "Another review")));
        assertEquals(List.of(first), memory.reviews);assertEquals(1, memory.audits.size());assertEquals(4L, memory.target.assignment().version());
    }

    @Test void existingReviewCannotBeOverwrittenEvenIfStoredAssignmentStillSaysSubmitted() {
        prepareReview();var old = new ReviewDto(id(90), SUBMISSION, 1, ReviewVerdict.ACCEPT, "Original", MENTOR, NOW, 4L);
        memory.reviews.add(old);error(409, "STATE_CONFLICT", this::review);
        assertEquals(List.of(old), memory.reviews);assertTrue(memory.audits.isEmpty());assertTrue(memory.ledger.isEmpty());
        assertEquals(3L, memory.target.assignment().version());
    }

    @Test void reviewCasFailureDoesNotWriteAuditOrLedgerDone() {
        prepareReview();memory.reviewAppendFailure = failure(409, "VERSION_CONFLICT");
        error(409, "VERSION_CONFLICT", this::review);noReviewEffects();
    }

    @Test void reviewAuditFailureRollsBackTheDoubleAndRetryWithSameKeyCanSucceed() {
        prepareReview();var original = List.copyOf(memory.rows);memory.auditFailure = failure(500, "AUDIT_WRITE_FAILED");
        error(500, "AUDIT_WRITE_FAILED", this::review);noReviewEffects();assertEquals(original, memory.rows);
        memory.auditFailure = null;assertEquals(4L, review().assignmentVersion());
        assertEquals(1, memory.reviews.size());assertEquals(1, memory.audits.size());
    }

    @Test void absentCoreReviewAuditSupportFailsClosedAtThePortWithoutInventingAnAlias() {
        prepareReview();memory.auditFailure = failure(503, "DEPENDENCY_UNAVAILABLE");
        error(503, "DEPENDENCY_UNAVAILABLE", this::review);noReviewEffects();
        assertTrue(memory.events.contains("audit")); // The adapter cannot skip a mandatory audit.
    }

    @ParameterizedTest @MethodSource("ledgerErrors")
    void reviewLedgerFailuresDoNotRunTheMutation(int status, String code) {
        prepareReview();memory.ledgerFailure = failure(status, code);
        error(status, code, this::review);noReviewEffects();verifyNoInteractions(cases);
    }

    @Test void reviewMissingOrWrongSubmissionFromAdapterNeverReachesAuthorization() {
        prepareReview();error(404, "RESOURCE_NOT_FOUND", () -> service.review(mentor, id(99), KEY, reviewInput()));
        noReviewEffects();verifyNoInteractions(access, cases);
        memory.submissionOverride = row(1, id(99));
        error(503, "DEPENDENCY_UNAVAILABLE", this::review);noReviewEffects();verifyNoInteractions(access, cases);
    }

    @Test void immutableArtifactChangedDuringTheGuardCannotBeReviewed() {
        prepareReview();memory.onLock = () -> memory.rows.set(0,
                new SubmissionDto(SUBMISSION, ASSIGNMENT, 1, List.of(), "https://example.test/changed", "Changed", NOW, false));
        error(503, "DEPENDENCY_UNAVAILABLE", this::review);noReviewEffects();
        assertEquals("https://example.test/v1", memory.rows.getFirst().url());
    }

    @Test void reviewUsesCurrentSubmissionVersionAndLeavesOlderVersionsIntact() {
        prepareReview();var old = memory.rows.getFirst();var current = row(2, id(91));memory.rows.add(current);
        memory.target = context(ASSIGNMENT, STUDENT, AssignmentState.SUBMITTED, 5L, current.submissionId(), NOW, false);
        var reviewed = service.review(mentor, current.submissionId(), KEY, new ReviewInput(5L, ReviewVerdict.ACCEPT, "Accepted v2"));
        assertEquals(2, reviewed.reviewedVersionNo());assertEquals(6L, reviewed.assignmentVersion());
        assertEquals(List.of(old, current), memory.rows);assertEquals(AssignmentState.COMPLETED, memory.target.assignment().state());
        // Fixture proves Review of current v2 only; submission-v2 runtime is not implemented here.
    }

    @Test void submissionAndReviewUseTheSameTypedLedgerPortWithoutSharingResponses() {
        var submitted = submit();var reviewed = review();
        assertEquals(submitted.submissionId(), reviewed.submissionId());assertNotEquals(submitted.submissionId(), reviewed.reviewId());
        assertEquals(List.of(SubmissionDto.class, ReviewDto.class), memory.responseTypes);
        assertEquals(List.of(submitted.submissionId().toString(), reviewed.reviewId().toString()), memory.effectRefs);
        assertEquals(2, memory.ledger.size());assertEquals(2, memory.audits.size());assertEquals(4L, memory.target.assignment().version());
    }

    @Test void reviewTimestampUsesServerClockAfterGuardAndAssignmentLock() {
        prepareReview();var clock = mock(Clock.class);when(clock.instant()).thenReturn(NOW, NOW.plusSeconds(1));
        service = new SubmissionService(memory, access, cases, clock, () -> id(81));
        assertEquals(NOW.plusSeconds(1), review().createdAt());
    }

    private static SubmissionDto row(int version, UUID id) {
        return new SubmissionDto(id, ASSIGNMENT, version, List.of(), "https://example.test/v" + version,
                "Note " + version, NOW.minusSeconds(10L - version), false);
    }
    private static void error(int status, String code, org.junit.jupiter.api.function.Executable call) {
        var error = assertThrows(OperationFailure.class, call);
        assertEquals(status, error.status);assertEquals(code, error.code);
    }

    private record Audit(String action, UUID actor, UUID school, UUID resource, Map<String, Object> metadata) {}
    private record Cached(String hash, Object response) {}

    /** Test-only sequential transaction/ledger model. Runtime must use Core OperationLedger + real DB. */
    private static final class MemoryBoundary implements UnitOfWork, Session {
        AssignmentContext target, lockedOverride;
        SubmissionDto submissionOverride;
        Runnable onLock;
        final List<SubmissionDto> rows = new ArrayList<>();
        final List<ReviewDto> reviews = new ArrayList<>();
        final List<Audit> audits = new ArrayList<>();
        final List<String> events = new ArrayList<>();
        final Map<String, Cached> ledger = new HashMap<>();
        final List<OperationLedger.Command> commands = new ArrayList<>();
        final List<Class<?>> responseTypes = new ArrayList<>();
        final List<String> effectRefs = new ArrayList<>();
        RuntimeException auditFailure, appendFailure, ledgerFailure, reviewAppendFailure;
        HistoryPage historyOverride;
        List<Integer> lastPage;
        int commits, rollbacks, callbacks, historyReads;

        public <T> T execute(Function<Session, T> operation) {
            var beforeTarget = target;var beforeRows = List.copyOf(rows);
            var beforeAudits = List.copyOf(audits);var beforeLedger = Map.copyOf(ledger);var beforeReviews = List.copyOf(reviews);
            try { T result = operation.apply(this);commits++;return result; }
            catch (RuntimeException failure) {
                target = beforeTarget;rows.clear();rows.addAll(beforeRows);audits.clear();audits.addAll(beforeAudits);
                ledger.clear();ledger.putAll(beforeLedger);reviews.clear();reviews.addAll(beforeReviews);rollbacks++;throw failure;
            }
        }
        public AssignmentContext assignment(UUID id) { events.add("read-assignment");return target; }
        public AssignmentContext lockAssignment(UUID id) {
            events.add("lock-assignment");if (onLock != null) onLock.run();return lockedOverride == null ? target : lockedOverride;
        }
        public SubmissionDto submission(UUID id) {
            events.add("read-submission");return submissionOverride != null ? submissionOverride
                    : rows.stream().filter(row -> row.submissionId().equals(id)).findFirst().orElse(null);
        }
        public <T> T idempotent(OperationLedger.Command command, Class<T> responseType,
                                Supplier<T> mutation, Function<T, String> effectReference) {
            events.add("ledger");commands.add(command);responseTypes.add(responseType);
            if (ledgerFailure != null) throw ledgerFailure;
            String scope = command.actorId() + "|" + command.organizationId() + "|" + command.operationCode() + "|" + command.key();
            String hash = OperationLedger.payloadHash(command.payload());
            var previous = ledger.get(scope);
            if (previous != null) {
                if (!previous.hash().equals(hash)) throw failure(409, "IDEMPOTENCY_KEY_REUSED");
                return responseType.cast(previous.response());
            }
            callbacks++;var result = mutation.get();String effect = effectReference.apply(result);UUID.fromString(effect);effectRefs.add(effect);
            ledger.put(scope, new Cached(hash, result));return result;
        }
        public boolean hasHistory(UUID id) { return rows.stream().anyMatch(row -> id.equals(row.assignmentId())); }
        public void appendFirst(AssignmentDto expected, SubmissionDto submission) {
            events.add("append");if (appendFailure != null) throw appendFailure;
            assertEquals(target.assignment(), expected);
            assertFalse(hasHistory(expected.assignmentId()));assertEquals(1, submission.versionNo());
            assertNull(expected.currentSubmissionId());assertEquals(AssignmentState.IN_PROGRESS, expected.state());
            rows.add(submission);
            target = context(expected.assignmentId(), expected.studentUserId(), AssignmentState.SUBMITTED,
                    expected.version() + 1, submission.submissionId(), target.task().value().dueAt(), target.task().value().lateAllowed());
        }
        public boolean hasReview(UUID id) { return reviews.stream().anyMatch(review -> id.equals(review.submissionId())); }
        public ReviewDto reviewForSubmission(UUID id) { events.add("read-review");return reviews.stream().filter(review->id.equals(review.submissionId())).findFirst().orElse(null); }
        public void appendRevision(AssignmentDto expected,SubmissionDto previous,SubmissionDto next) {
            events.add("append-revision");if(appendFailure!=null) throw appendFailure;
            assertEquals(target.assignment(),expected);assertEquals(expected.currentSubmissionId(),previous.submissionId());
            assertEquals(previous.versionNo()+1,next.versionNo());rows.add(next);
            target=context(expected.assignmentId(),expected.studentUserId(),AssignmentState.SUBMITTED,
                    expected.version()+1,next.submissionId(),target.task().value().dueAt(),target.task().value().lateAllowed());
        }
        public void appendReview(AssignmentDto expected, AssignmentDto updated, ReviewDto review) {
            events.add("append-review");if (reviewAppendFailure != null) throw reviewAppendFailure;
            assertEquals(target.assignment(), expected);assertFalse(hasReview(review.submissionId()));
            assertEquals(AssignmentState.SUBMITTED, expected.state());assertEquals(expected.currentSubmissionId(), review.submissionId());
            assertEquals(expected.version() + 1, review.assignmentVersion());reviews.add(review);
            assertEquals(expected.assignmentId(), updated.assignmentId());assertEquals(expected.caseId(), updated.caseId());
            assertEquals(expected.studentUserId(), updated.studentUserId());assertEquals(expected.currentSubmissionId(), updated.currentSubmissionId());
            target = context(updated.assignmentId(), updated.studentUserId(), updated.state(),
                    updated.version(), updated.currentSubmissionId(), target.task().value().dueAt(), target.task().value().lateAllowed());
        }
        public void audit(String action, UUID actorId, UUID schoolOrgId, UUID submissionId, Map<String, Object> metadata) {
            events.add("audit");if (auditFailure != null) throw auditFailure;
            audits.add(new Audit(action, actorId, schoolOrgId, submissionId, Map.copyOf(metadata)));
        }
        public HistoryPage history(UUID id, int page, int size) {
            historyReads++;lastPage = List.of(page, size);
            if (historyOverride != null) return historyOverride;
            var selected = rows.stream().filter(row -> id.equals(row.assignmentId()))
                    .sorted(java.util.Comparator.comparing(SubmissionDto::versionNo).reversed()
                            .thenComparing(row -> row.submissionId().toString())).toList();
            return new HistoryPage(selected.stream().skip((long) page * size).limit(size).toList(), selected.size());
        }
    }
}
