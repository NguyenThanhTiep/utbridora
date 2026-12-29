package vn.utbridora.auth.modules.internship.application;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;
import java.util.function.Function;
import java.util.function.Supplier;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;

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

/**
 * UCCT-228 - QA02 BE-24.
 * Real SubmissionService with mocked application boundaries.
 * No claim of real database rollback or T1 integration.
 */
class SubmissionFileGuardQaTest {

    private static final UUID STUDENT = id(1);
    private static final UUID ASSIGNMENT = id(2);
    private static final UUID CASE = id(3);
    private static final UUID TASK = id(4);
    private static final UUID GROUP = id(5);
    private static final UUID COHORT = id(6);
    private static final UUID SCHOOL = id(7);
    private static final UUID ENTERPRISE = id(8);
    private static final UUID TERM = id(9);
    private static final UUID SUBMISSION = id(10);

    private static final Instant NOW =
            Instant.parse("2026-11-10T03:00:00Z");

    private static final String KEY = id(20).toString();

    private static final List<UUID> FILE_IDS =
            List.of(id(101), id(102));

    private final Authentication auth = authentication(STUDENT);

    private final UnitOfWork transactions = mock(UnitOfWork.class);
    private final Session session = mock(Session.class);
    private final Access access = mock(Access.class);
    private final CaseChecks cases = mock(CaseChecks.class);
    private final Files files = mock(Files.class);

    private AssignmentContext target;
    private SubmissionService service;

    @BeforeEach
    @SuppressWarnings("unchecked")
    void setup() {
        target = context(2L, NOW);

        when(transactions.execute(any())).thenAnswer(call -> {
            Function<Session, Object> operation =
                    call.getArgument(0);
            return operation.apply(session);
        });

        when(session.idempotent(
                any(OperationLedger.Command.class),
                eq(SubmissionDto.class),
                any(),
                any()
        )).thenAnswer(call -> {
            Supplier<SubmissionDto> mutation =
                    call.getArgument(2);
            return mutation.get();
        });

        when(session.assignment(ASSIGNMENT))
                .thenReturn(target);

        when(session.lockAssignment(ASSIGNMENT))
                .thenReturn(target);

        when(cases.requireTaskParticipant(
                eq(auth), any(), any(), eq(CASE), any()
        )).thenReturn(STUDENT);

        service = new SubmissionService(
                transactions,
                access,
                cases,
                Clock.fixed(NOW, ZoneOffset.UTC),
                () -> SUBMISSION,
                files
        );
    }

    // TC01
    @Test
    void wrongOwnerNeverReachesFileValidation() {
        Authentication other = authentication(id(99));

        error(404, "RESOURCE_NOT_FOUND", () ->
                service.submitUrl(
                        other, ASSIGNMENT, KEY, fileInput()
                )
        );

        verifyNoInteractions(files, access, cases);
        verify(session, never()).lockAssignment(any());
        noSuccessWrites();
    }

    // TC02
    @Test
    void deniedAuthorizationNeverReachesFileValidation() {
        doThrow(failure(403, "ACCESS_DENIED"))
                .when(access).requireSubmit(auth, target);

        error(403, "ACCESS_DENIED", this::submitFiles);

        verifyNoInteractions(files, cases);
        verify(session, never()).lockAssignment(any());
        noSuccessWrites();
    }

    // TC03
    @Test
    void wrongCaseParticipantNeverReachesFileValidation() {
        when(cases.requireTaskParticipant(
                eq(auth), any(), any(), eq(CASE), any()
        )).thenReturn(id(99));

        error(503, "DEPENDENCY_UNAVAILABLE",
                this::submitFiles);

        verifyNoInteractions(files);
        verify(session, never()).lockAssignment(any());
        noSuccessWrites();
    }

    // TC04
    @Test
    void staleLockedVersionNeverReachesFileValidation() {
        var locked = context(3L, NOW);

        when(session.lockAssignment(ASSIGNMENT))
                .thenReturn(locked);

        error(409, "VERSION_CONFLICT", this::submitFiles);

        verify(access).requireSubmit(auth, locked);
        verifyNoInteractions(files);
        noSuccessWrites();
    }

    // TC05
    @Test
    void revokedAuthorizationAfterLockNeverReachesFiles() {
        doNothing()
                .doThrow(failure(403, "ACCESS_DENIED"))
                .when(access).requireSubmit(auth, target);

        error(403, "ACCESS_DENIED", this::submitFiles);

        verify(access, times(2))
                .requireSubmit(auth, target);

        verify(session).lockAssignment(ASSIGNMENT);
        verifyNoInteractions(files);
        noSuccessWrites();
    }

    // TC06
    @Test
    void validUrlSubmissionDoesNotCallFilePort() {
        var input = new SubmissionInput(
                2L,
                List.of(),
                "https://example.test/submission",
                null
        );

        var result = service.submitUrl(
                auth, ASSIGNMENT, KEY, input
        );

        assertEquals(SUBMISSION, result.submissionId());
        assertEquals(1, result.versionNo());
        assertEquals(input.url(), result.url());
        assertTrue(result.fileIds().isEmpty());
        assertFalse(result.lateFlag());

        verifyNoInteractions(files);
        verify(session).appendFirst(
                target.assignment(), result
        );

        verify(session).audit(
                eq("SUBMISSION_CREATED"),
                eq(STUDENT),
                eq(SCHOOL),
                eq(SUBMISSION),
                anyMap()
        );
    }

    // TC07
    @Test
    void validFilePortResultCannotBypassForbiddenDeadline() {
        var overdue = context(2L, NOW.minusNanos(1));

        when(session.assignment(ASSIGNMENT))
                .thenReturn(overdue);

        when(session.lockAssignment(ASSIGNMENT))
                .thenReturn(overdue);

        error(422, "SUBMISSION_LATE", this::submitFiles);

        verify(files).requireCleanBound(
                auth, ASSIGNMENT, FILE_IDS
        );

        noSuccessWrites();
    }

    // TC08
    @Test
    void validFileSubmissionUsesRequiredGuardAndWriteOrder() {
        var result = submitFiles();

        assertEquals(SUBMISSION, result.submissionId());
        assertEquals(ASSIGNMENT, result.assignmentId());
        assertEquals(1, result.versionNo());
        assertEquals(FILE_IDS, result.fileIds());
        assertNull(result.url());
        assertFalse(result.lateFlag());

        var order = inOrder(session, access, cases, files);

        order.verify(session).assignment(ASSIGNMENT);

        order.verify(access).requireSubmit(auth, target);

        order.verify(session).idempotent(
                any(OperationLedger.Command.class),
                eq(SubmissionDto.class),
                any(),
                any()
        );

        order.verify(cases).requireTaskParticipant(
                eq(auth),
                eq(target.cohort()),
                eq(target.group()),
                eq(CASE),
                eq(NOW)
        );

        order.verify(session).lockAssignment(ASSIGNMENT);

        order.verify(access).requireSubmit(auth, target);

        order.verify(files).requireCleanBound(
                auth, ASSIGNMENT, FILE_IDS
        );

        order.verify(session).hasHistory(ASSIGNMENT);

        order.verify(session).appendFirst(
                target.assignment(), result
        );

        order.verify(session).audit(
                eq("SUBMISSION_CREATED"),
                eq(STUDENT),
                eq(SCHOOL),
                eq(SUBMISSION),
                anyMap()
        );

        order.verifyNoMoreInteractions();

        verify(files, times(1)).requireCleanBound(
                auth, ASSIGNMENT, FILE_IDS
        );

        verify(session, never())
                .appendRevision(any(), any(), any());
    }

    private SubmissionDto submitFiles() {
        return service.submitUrl(
                auth, ASSIGNMENT, KEY, fileInput()
        );
    }

    private static SubmissionInput fileInput() {
        return new SubmissionInput(
                2L, FILE_IDS, null, "QA02 evidence"
        );
    }

    private void noSuccessWrites() {
        verify(session, never()).appendFirst(any(), any());
        verify(session, never())
                .appendRevision(any(), any(), any());
        verify(session, never())
                .appendReview(any(), any(), any());
        verify(session, never())
                .audit(anyString(), any(), any(), any(), anyMap());
    }

    private static void error(
            int status, String code, Executable action
    ) {
        var ex = assertThrows(OperationFailure.class, action);
        assertEquals(status, ex.status);
        assertEquals(code, ex.code);
    }

    private static UUID id(long value) {
        return new UUID(0, value);
    }

    private static Authentication authentication(UUID user) {
        return UsernamePasswordAuthenticationToken.authenticated(
                new AppPrincipal(
                        user.toString(),
                        "qa02@example.test",
                        null,
                        1,
                        List.of()
                ),
                null,
                List.of()
        );
    }

    private static AssignmentContext context(
            long version, Instant due
    ) {
        var cohort = new Cohort(
                COHORT,
                new WorkspaceScope(ENTERPRISE, SCHOOL, TERM),
                "C",
                "Cohort",
                1
        );

        var group = new InternshipGroup(
                GROUP,
                COHORT,
                "G",
                List.of(CASE),
                List.of(),
                1
        );

        var assignment = new AssignmentDto(
                ASSIGNMENT,
                CASE,
                STUDENT,
                AssignmentState.IN_PROGRESS,
                version,
                null
        );

        var task = new InternshipTask(
                new TaskDto(
                        TASK,
                        GROUP,
                        "Task",
                        "Description",
                        due,
                        TaskPriority.NORMAL,
                        false,
                        1L,
                        List.of(assignment)
                )
        );

        return new AssignmentContext(
                cohort, group, task, assignment
        );
    }
}