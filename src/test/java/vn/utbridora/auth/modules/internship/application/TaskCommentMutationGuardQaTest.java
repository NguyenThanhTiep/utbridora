package vn.utbridora.auth.modules.internship.application;

import java.time.*;
import java.util.*;
import java.util.function.Function;
import java.util.function.Supplier;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.mockito.ArgumentCaptor;
import org.mockito.InOrder;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;

import vn.utbridora.auth.modules.internship.api.SubmissionDtos.*;
import vn.utbridora.auth.modules.internship.api.TaskDtos.*;
import vn.utbridora.auth.modules.internship.domain.*;
import vn.utbridora.auth.operations.OperationFailure;

import static vn.utbridora.auth.modules.internship.application.TaskCommentPorts.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

/**
 * UCCT-323 / QA02 / BE29.
 * Service-level mutation guard, receipt integrity and audit tests.
 * External authorization and persistence dependencies are mocked.
 */
class TaskCommentMutationGuardQaTest {

    private static final UUID CASE = new UUID(0, 1);
    private static final UUID STUDENT = new UUID(0, 2);
    private static final UUID MENTOR = new UUID(0, 3);
    private static final UUID ASSIGNMENT = new UUID(0, 4);
    private static final UUID TASK = new UUID(0, 5);
    private static final UUID GROUP = new UUID(0, 6);
    private static final UUID COHORT = new UUID(0, 7);
    private static final UUID SCHOOL = new UUID(0, 8);
    private static final UUID ENTERPRISE = new UUID(0, 9);
    private static final UUID TERM = new UUID(0, 10);
    private static final UUID PLACEMENT = new UUID(0, 11);
    private static final UUID COMMENT = new UUID(0, 12);

    private static final Instant NOW =
            Instant.parse("2026-11-10T00:00:00Z");

    private static final long VERSION = 3L;

    private final Authentication actor =
            UsernamePasswordAuthenticationToken.authenticated(
                    "student-session", null, List.of());

    private final Access access = mock(Access.class);
    private final Assignments assignments = mock(Assignments.class);
    private final WeeklyReportPorts.Cases cases =
            mock(WeeklyReportPorts.Cases.class);
    private final CaseGuard caseGuard = mock(CaseGuard.class);
    private final Session session = mock(Session.class);
    private final Audit audit = mock(Audit.class);

    @SuppressWarnings("unchecked")
    private final Supplier<UUID> identifiers = mock(Supplier.class);

    private final WorkspaceScope workspace =
            new WorkspaceScope(ENTERPRISE, SCHOOL, TERM);

    private final WeeklyReportPorts.CaseScope scope =
            new WeeklyReportPorts.CaseScope(
                    CASE,
                    PLACEMENT,
                    STUDENT,
                    SCHOOL,
                    ENTERPRISE,
                    TERM,
                    "IN_PROGRESS",
                    "ACTIVE",
                    NOW.minusSeconds(10),
                    NOW.minusSeconds(20),
                    LocalDate.parse("2026-11-01"),
                    LocalDate.parse("2027-01-01"),
                    2,
                    8);

    private Target target;
    private TaskCommentService service;

    @BeforeEach
    void setup() {
        var assignment = new AssignmentDto(
                ASSIGNMENT,
                CASE,
                STUDENT,
                AssignmentState.NEW,
                VERSION,
                null);

        target = new Target(
                new Cohort(
                        COHORT, workspace, "C", "Cohort", 1),
                new InternshipGroup(
                        GROUP, COHORT, "G",
                        List.of(CASE), List.of(MENTOR), 1),
                new InternshipTask(
                        new TaskDto(
                                TASK,
                                GROUP,
                                "Task",
                                "Description",
                                NOW,
                                TaskPriority.NORMAL,
                                true,
                                1L,
                                List.of(assignment))),
                assignment);

        when(access.currentUser(actor)).thenReturn(STUDENT);
        when(assignments.current(ASSIGNMENT)).thenReturn(target);
        when(cases.current(CASE)).thenReturn(scope);
        when(assignments.holdForMutation(target)).thenReturn(target);
        when(identifiers.get()).thenReturn(COMMENT);

        WorkspacePorts.UnitOfWork transactions =
                new WorkspacePorts.UnitOfWork() {
                    @Override
                    public <T> T execute(
                            Function<WorkspacePorts.Session, T> call) {
                        return call.apply(
                                mock(WorkspacePorts.Session.class));
                    }
                };

        service = new TaskCommentService(
                transactions,
                () -> session,
                assignments,
                cases,
                caseGuard,
                access,
                audit,
                Clock.fixed(NOW, ZoneOffset.UTC),
                identifiers);
    }

    private CommentDto create() {
        return service.create(
                actor,
                ASSIGNMENT,
                new CommentInput("Weekly task discussion"));
    }

    private void expectFailure(
            int status,
            String code,
            Executable action) {
        var error = assertThrows(OperationFailure.class, action);
        assertEquals(status, error.status);
        assertEquals(code, error.code);
    }

    private OperationFailure failure(int status, String code) {
        return new OperationFailure(status, code, code, null);
    }

    private void verifyNoPersistence() {
        verifyNoInteractions(session, audit, identifiers);
    }

    private void verifyRejectedReceipt() {
        verify(session, times(1)).append(eq(target), any(TaskComment.class));
        verifyNoMoreInteractions(session);
        verifyNoInteractions(audit);
        verify(access, times(2))
                .requireWrite(actor, target, scope, NOW);
        verify(identifiers, times(1)).get();
    }

    private void stubReceiptVersion(long version) {
        when(session.append(eq(target), any(TaskComment.class)))
                .thenAnswer(invocation -> {
                    TaskComment comment = invocation.getArgument(1);
                    return new AppendReceipt(comment.value(), version);
                });
    }

    // TC01: Case fence rejection must stop before assignment locking.
    @Test
    void rejectedCaseGuardStopsBeforeAssignmentLock() {
        doThrow(failure(409, "VERSION_CONFLICT"))
                .when(caseGuard)
                .hold(actor, target, scope, NOW);

        expectFailure(409, "VERSION_CONFLICT", this::create);

        InOrder order = inOrder(
                access, assignments, cases, caseGuard);

        order.verify(access).currentUser(actor);
        order.verify(assignments).current(ASSIGNMENT);
        order.verify(cases).current(CASE);
        order.verify(access).requireWrite(actor, target, scope, NOW);
        order.verify(caseGuard).hold(actor, target, scope, NOW);

        verify(assignments, never()).holdForMutation(any());
        verify(access, times(1))
                .requireWrite(actor, target, scope, NOW);

        verifyNoPersistence();
    }

    // TC02: Permission revoked after the owner lock prevents append.
    @Test
    void revokedWritePermissionAfterLockPreventsAppend() {
        doNothing()
                .doThrow(failure(404, "RESOURCE_NOT_FOUND"))
                .when(access)
                .requireWrite(actor, target, scope, NOW);

        expectFailure(404, "RESOURCE_NOT_FOUND", this::create);

        InOrder order = inOrder(access, caseGuard, assignments);

        order.verify(access).requireWrite(actor, target, scope, NOW);
        order.verify(caseGuard).hold(actor, target, scope, NOW);
        order.verify(assignments).holdForMutation(target);
        order.verify(access).requireWrite(actor, target, scope, NOW);

        verify(access, times(2))
                .requireWrite(actor, target, scope, NOW);

        verifyNoPersistence();
    }

    // TC03: A missing append receipt cannot produce a success audit.
    @Test
    void nullAppendReceiptPreventsSuccessAudit() {
        when(session.append(eq(target), any(TaskComment.class)))
                .thenReturn(null);

        expectFailure(503, "DEPENDENCY_UNAVAILABLE", this::create);

        verifyRejectedReceipt();
    }

    // TC04: A receipt cannot report an older assignment version.
    @Test
    void lowerReceiptVersionPreventsSuccessAudit() {
        stubReceiptVersion(VERSION - 1);

        expectFailure(503, "DEPENDENCY_UNAVAILABLE", this::create);

        verifyRejectedReceipt();
    }

    // TC05: Receipt text must match the actual appended comment.
    @Test
    void mismatchedReceiptTextPreventsSuccessAudit() {
        when(session.append(eq(target), any(TaskComment.class)))
                .thenAnswer(invocation -> {
                    TaskComment comment = invocation.getArgument(1);
                    var original = comment.value();

                    var changed = new CommentDto(
                            original.commentId(),
                            original.assignmentId(),
                            original.authorUserId(),
                            "Substituted text",
                            original.createdAt());

                    return new AppendReceipt(changed, VERSION);
                });

        expectFailure(503, "DEPENDENCY_UNAVAILABLE", this::create);

        verifyRejectedReceipt();
    }

    // TC06: Persistence errors must propagate without success audit.
    @Test
    void appendFailurePreventsSuccessAudit() {
        when(session.append(eq(target), any(TaskComment.class)))
                .thenThrow(failure(409, "VERSION_CONFLICT"));

        expectFailure(409, "VERSION_CONFLICT", this::create);

        InOrder order = inOrder(
                access, caseGuard, assignments, identifiers, session);

        order.verify(access).requireWrite(actor, target, scope, NOW);
        order.verify(caseGuard).hold(actor, target, scope, NOW);
        order.verify(assignments).holdForMutation(target);
        order.verify(access).requireWrite(actor, target, scope, NOW);
        order.verify(identifiers).get();
        order.verify(session).append(eq(target), any(TaskComment.class));

        verifyRejectedReceipt();
    }

    // TC07: The owner may retain the assignment version.
    @Test
    void unchangedReceiptVersionPreservesMutationAndAuditOrder() {
        stubReceiptVersion(VERSION);

        CommentDto result = create();

        verifySuccessfulMutation(result, VERSION);
    }

    // TC08: The owner may advance the assignment version.
    @Test
    void advancedReceiptVersionIsUsedInAudit() {
        stubReceiptVersion(VERSION + 1);

        CommentDto result = create();

        verifySuccessfulMutation(result, VERSION + 1);
    }

    private void verifySuccessfulMutation(
            CommentDto result,
            long receiptVersion) {

        assertEquals(COMMENT, result.commentId());
        assertEquals(ASSIGNMENT, result.assignmentId());
        assertEquals(STUDENT, result.authorUserId());
        assertEquals("Weekly task discussion", result.text());
        assertEquals(NOW, result.createdAt());

        ArgumentCaptor<TaskComment> commentCaptor =
                ArgumentCaptor.forClass(TaskComment.class);

        ArgumentCaptor<AuditEvent> auditCaptor =
                ArgumentCaptor.forClass(AuditEvent.class);

        InOrder order = inOrder(
                access,
                assignments,
                cases,
                caseGuard,
                identifiers,
                session,
                audit);

        order.verify(access).currentUser(actor);
        order.verify(assignments).current(ASSIGNMENT);
        order.verify(cases).current(CASE);
        order.verify(access).requireWrite(actor, target, scope, NOW);
        order.verify(caseGuard).hold(actor, target, scope, NOW);
        order.verify(assignments).holdForMutation(target);
        order.verify(access).requireWrite(actor, target, scope, NOW);
        order.verify(identifiers).get();
        order.verify(session).append(eq(target), commentCaptor.capture());
        order.verify(audit).append(auditCaptor.capture());

        assertEquals(result, commentCaptor.getValue().value());

        AuditEvent event = auditCaptor.getValue();

        assertEquals(STUDENT, event.actorId());
        assertEquals(ASSIGNMENT, event.assignmentId());
        assertEquals(COMMENT, event.commentId());
        assertEquals(SCHOOL, event.schoolOrgId());
        assertEquals(receiptVersion, event.assignmentVersion());

        assertEquals(
                Map.of(
                        "commentId", COMMENT.toString(),
                        "assignmentVersion", receiptVersion),
                event.metadata());

        assertFalse(event.metadata().containsKey("text"));

        assertEquals(AssignmentState.NEW, target.assignment().state());
        assertEquals(VERSION, target.assignment().version().longValue());
        assertNull(target.assignment().currentSubmissionId());

        verify(access, times(2))
                .requireWrite(actor, target, scope, NOW);

        verify(session, times(1))
                .append(eq(target), any(TaskComment.class));

        verify(audit, times(1)).append(any(AuditEvent.class));
        verifyNoMoreInteractions(session, audit);
    }
}
