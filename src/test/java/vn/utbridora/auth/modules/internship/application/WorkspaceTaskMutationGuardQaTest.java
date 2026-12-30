package vn.utbridora.auth.modules.internship.application;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.HashSet;
import java.util.List;
import java.util.UUID;
import java.util.function.Function;
import java.util.function.Supplier;
import java.util.stream.IntStream;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;

import vn.utbridora.auth.modules.internship.api.TaskDtos.*;
import vn.utbridora.auth.modules.internship.domain.*;

import static vn.utbridora.auth.modules.internship.application.WorkspacePorts.*;
import static vn.utbridora.auth.modules.internship.domain.WorkspaceRuleException.Kind.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class WorkspaceTaskMutationGuardQaTest {

    private static UUID id(long value) {
        return new UUID(0L, value);
    }

    private static final UUID ENTERPRISE = id(1);
    private static final UUID SCHOOL = id(2);
    private static final UUID TERM = id(3);
    private static final UUID COHORT = id(4);
    private static final UUID GROUP = id(5);
    private static final UUID OTHER_GROUP = id(6);
    private static final UUID CASE_A = id(7);
    private static final UUID CASE_B = id(8);
    private static final UUID STUDENT_A = id(9);
    private static final UUID STUDENT_B = id(10);
    private static final UUID ASSIGNMENT_A = id(11);
    private static final UUID ASSIGNMENT_B = id(12);
    private static final UUID TASK = id(13);

    private static final Instant NOW =
        Instant.parse("2026-11-07T03:00:00Z");

    private static final Instant DUE =
        NOW.plusSeconds(3600);

    private final Session session = mock(Session.class);
    private final Access access = mock(Access.class);
    private final CaseChecks cases = mock(CaseChecks.class);

    @SuppressWarnings("unchecked")
    private final Supplier<UUID> identifiers = mock(Supplier.class);

    private final Authentication actor =
        UsernamePasswordAuthenticationToken.authenticated(
            "mentor-session", null, List.of());

    private final WorkspaceScope scope =
        new WorkspaceScope(ENTERPRISE, SCHOOL, TERM);

    private final Cohort cohort =
        new Cohort(COHORT, scope, "C", "Cohort", 1);

    private InternshipGroup group;
    private WorkspaceService service;

    private final UnitOfWork work = new UnitOfWork() {
        @Override
        public <T> T execute(Function<Session, T> operation) {
            return operation.apply(session);
        }
    };

    @BeforeEach
    void setup() {
        group = new InternshipGroup(
            GROUP, COHORT, "G",
            List.of(CASE_A, CASE_B), List.of(), 3);

        when(session.group(GROUP)).thenReturn(group);
        when(session.cohort(COHORT)).thenReturn(cohort);

        when(session.currentGroup(COHORT, CASE_A))
            .thenReturn(GROUP);
        when(session.currentGroup(COHORT, CASE_B))
            .thenReturn(GROUP);

        when(cases.requireTaskParticipant(
            actor, cohort, group, CASE_A, NOW))
            .thenReturn(STUDENT_A);

        when(cases.requireTaskParticipant(
            actor, cohort, group, CASE_B, NOW))
            .thenReturn(STUDENT_B);

        when(identifiers.get())
            .thenReturn(ASSIGNMENT_A, ASSIGNMENT_B, TASK);

        service = new WorkspaceService(
            work, access, cases,
            Clock.fixed(NOW, ZoneOffset.UTC),
            identifiers);
    }

    private CreateTask input(List<UUID> caseIds) {
        return new CreateTask(
            GROUP,
            "Weekly internship task",
            "Complete assigned internship activities",
            DUE,
            TaskPriority.HIGH,
            caseIds,
            false);
    }

    private void assertInitialAssignment(
        AssignmentDto assignment,
        UUID assignmentId,
        UUID caseId,
        UUID studentId) {

        assertEquals(assignmentId, assignment.assignmentId());
        assertEquals(caseId, assignment.caseId());
        assertEquals(studentId, assignment.studentUserId());
        assertEquals(AssignmentState.NEW, assignment.state());
        assertEquals(1L, assignment.version());
        assertNull(assignment.currentSubmissionId());
    }

    private void assertTaskFields(
        TaskDto result, UUID taskId, CreateTask request) {

        assertEquals(taskId, result.taskId());
        assertEquals(request.groupId(), result.groupId());
        assertEquals(request.title(), result.title());
        assertEquals(request.description(), result.description());
        assertEquals(request.dueAt(), result.dueAt());
        assertEquals(request.priority(), result.priority());
        assertEquals(request.lateAllowed(), result.lateAllowed());
        assertEquals(1L, result.version());
    }

    private void verifyNoOtherWrites() {
        verify(session, never()).insertCohort(any());

        verify(session, never()).addMember(
            any(), any(), anyLong(), anyLong());

        verify(session, never()).moveMember(
            any(), any(), anyLong(), anyLong(),
            anyLong(), anyString());
    }

    private void verifyNoTaskWrite() {
        verify(session, never()).insertTask(any());
        verifyNoOtherWrites();
    }

    private void expectFailure(
        WorkspaceRuleException.Kind kind,
        CreateTask request) {

        var error = assertThrows(
            WorkspaceRuleException.class,
            () -> service.createTask(actor, request));

        assertEquals(kind, error.kind());
    }

    // TC01: Minimum valid assignment count.
    @Test
    void createsTaskWithOneAssignment() {
        when(identifiers.get())
            .thenReturn(ASSIGNMENT_A, TASK);

        var request = input(List.of(CASE_A));
        var result = service.createTask(actor, request);

        assertTaskFields(result, TASK, request);
        assertEquals(1, result.assignments().size());

        assertInitialAssignment(
            result.assignments().getFirst(),
            ASSIGNMENT_A, CASE_A, STUDENT_A);

        verify(access).requireCreateTask(
            actor, cohort, group, CASE_A);

        verify(cases).requireTaskParticipant(
            actor, cohort, group, CASE_A, NOW);

        verify(access, never()).requireCreateTask(
            actor, cohort, group, CASE_B);

        verify(identifiers, times(2)).get();

        verify(session, times(1)).insertTask(
            argThat(task -> task.value().equals(result)));

        verifyNoOtherWrites();
    }

    // TC02: Maximum valid assignment count.
    @Test
    void createsTaskWithOneThousandDistinctAssignments() {
        var caseIds = IntStream.range(0, 1000)
            .mapToObj(i -> id(10000L + i))
            .toList();

        var largeGroup = new InternshipGroup(
            GROUP, COHORT, "G",
            caseIds, List.of(), 3);

        when(session.group(GROUP)).thenReturn(largeGroup);

        for (int i = 0; i < caseIds.size(); i++) {
            UUID caseId = caseIds.get(i);
            UUID studentId = id(20000L + i);

            when(session.currentGroup(COHORT, caseId))
                .thenReturn(GROUP);

            when(cases.requireTaskParticipant(
                actor, cohort, largeGroup, caseId, NOW))
                .thenReturn(studentId);
        }

        var sequence = new java.util.concurrent.atomic.AtomicLong(30000L);

        when(identifiers.get())
            .thenAnswer(invocation -> id(sequence.getAndIncrement()));

        var request = input(caseIds);
        var result = service.createTask(actor, request);

        assertTaskFields(result, id(31000L), request);
        assertEquals(1000, result.assignments().size());

        var assignmentIds = new HashSet<UUID>();
        var assignedCases = new HashSet<UUID>();

        for (int i = 0; i < 1000; i++) {
            var assignment = result.assignments().get(i);

            assertInitialAssignment(
                assignment,
                id(30000L + i),
                caseIds.get(i),
                id(20000L + i));

            assertTrue(assignmentIds.add(assignment.assignmentId()));
            assertTrue(assignedCases.add(assignment.caseId()));
        }

        assertEquals(new HashSet<>(caseIds), assignedCases);

        verify(access, times(1000)).requireCreateTask(
            eq(actor), eq(cohort), eq(largeGroup), any(UUID.class));

        verify(cases, times(1000)).requireTaskParticipant(
            eq(actor), eq(cohort), eq(largeGroup),
            any(UUID.class), eq(NOW));

        verify(session, times(1000)).currentGroup(
            eq(COHORT), any(UUID.class));

        verify(identifiers, times(1001)).get();

        verify(session, times(1)).insertTask(
            argThat(task -> task.value().equals(result)));

        verifyNoOtherWrites();
    }

    // TC03: All participant guards precede persistence.
    @Test
    void validatesEveryParticipantBeforeSingleTaskInsert() {
        var request = input(List.of(CASE_A, CASE_B));
        var result = service.createTask(actor, request);

        assertTaskFields(result, TASK, request);
        assertEquals(2, result.assignments().size());

        assertInitialAssignment(
            result.assignments().get(0),
            ASSIGNMENT_A, CASE_A, STUDENT_A);

        assertInitialAssignment(
            result.assignments().get(1),
            ASSIGNMENT_B, CASE_B, STUDENT_B);

        var captured = ArgumentCaptor.forClass(InternshipTask.class);

        var order = inOrder(session, access, cases, identifiers);

        order.verify(session).group(GROUP);
        order.verify(session).cohort(COHORT);

        order.verify(access).requireCreateTask(
            actor, cohort, group, CASE_A);

        order.verify(session).currentGroup(COHORT, CASE_A);

        order.verify(cases).requireTaskParticipant(
            actor, cohort, group, CASE_A, NOW);

        order.verify(identifiers).get();

        order.verify(access).requireCreateTask(
            actor, cohort, group, CASE_B);

        order.verify(session).currentGroup(COHORT, CASE_B);

        order.verify(cases).requireTaskParticipant(
            actor, cohort, group, CASE_B, NOW);

        order.verify(identifiers, times(2)).get();

        order.verify(session).insertTask(captured.capture());
        order.verifyNoMoreInteractions();

        assertEquals(result, captured.getValue().value());

        verify(session, times(1)).insertTask(any());
        verify(identifiers, times(3)).get();
        verifyNoOtherWrites();
    }

    // TC04: Duplicate generated assignment identity.
    @Test
    void duplicateAssignmentIdPreventsTaskPersistence() {
        when(identifiers.get())
            .thenReturn(ASSIGNMENT_A, ASSIGNMENT_A, TASK);

        assertThrows(
            IllegalArgumentException.class,
            () -> service.createTask(
                actor, input(List.of(CASE_A, CASE_B))));

        verify(cases).requireTaskParticipant(
            actor, cohort, group, CASE_A, NOW);

        verify(cases).requireTaskParticipant(
            actor, cohort, group, CASE_B, NOW);

        verify(identifiers, times(3)).get();
        verifyNoTaskWrite();
    }

    // TC05: Second participant moved to another group.
    @Test
    void secondMembershipConflictStopsBeforeParticipantLookup() {
        when(session.currentGroup(COHORT, CASE_B))
            .thenReturn(OTHER_GROUP);

        expectFailure(
            GROUP_MEMBERSHIP_CONFLICT,
            input(List.of(CASE_A, CASE_B)));

        var order = inOrder(access, session, cases, identifiers);

        order.verify(access).requireCreateTask(
            actor, cohort, group, CASE_A);

        order.verify(session).currentGroup(COHORT, CASE_A);

        order.verify(cases).requireTaskParticipant(
            actor, cohort, group, CASE_A, NOW);

        order.verify(identifiers).get();

        order.verify(access).requireCreateTask(
            actor, cohort, group, CASE_B);

        order.verify(session).currentGroup(COHORT, CASE_B);

        verify(cases, never()).requireTaskParticipant(
            actor, cohort, group, CASE_B, NOW);

        verify(identifiers, times(1)).get();

        assertEquals(List.of(CASE_A, CASE_B), group.caseIds());
        verifyNoTaskWrite();
    }

    // TC06: Missing authoritative identity for second case.
    @Test
    void missingSecondStudentPreventsEntireTaskInsert() {
        when(cases.requireTaskParticipant(
            actor, cohort, group, CASE_B, NOW))
            .thenReturn(null);

        expectFailure(
            UNAVAILABLE,
            input(List.of(CASE_A, CASE_B)));

        var order = inOrder(access, session, cases, identifiers);

        order.verify(access).requireCreateTask(
            actor, cohort, group, CASE_A);

        order.verify(session).currentGroup(COHORT, CASE_A);

        order.verify(cases).requireTaskParticipant(
            actor, cohort, group, CASE_A, NOW);

        order.verify(identifiers).get();

        order.verify(access).requireCreateTask(
            actor, cohort, group, CASE_B);

        order.verify(session).currentGroup(COHORT, CASE_B);

        order.verify(cases).requireTaskParticipant(
            actor, cohort, group, CASE_B, NOW);

        verify(identifiers, times(1)).get();
        verifyNoTaskWrite();
    }

    private void verifyFailedInsert(
        WorkspaceRuleException.Kind kind) {

        doThrow(new WorkspaceRuleException(kind))
            .when(session).insertTask(any());

        expectFailure(kind, input(List.of(CASE_A, CASE_B)));

        var captured = ArgumentCaptor.forClass(InternshipTask.class);
        var order = inOrder(access, session, cases, identifiers);

        order.verify(access).requireCreateTask(
            actor, cohort, group, CASE_A);

        order.verify(session).currentGroup(COHORT, CASE_A);

        order.verify(cases).requireTaskParticipant(
            actor, cohort, group, CASE_A, NOW);

        order.verify(identifiers).get();

        order.verify(access).requireCreateTask(
            actor, cohort, group, CASE_B);

        order.verify(session).currentGroup(COHORT, CASE_B);

        order.verify(cases).requireTaskParticipant(
            actor, cohort, group, CASE_B, NOW);

        order.verify(identifiers, times(2)).get();

        order.verify(session).insertTask(captured.capture());

        var attempted = captured.getValue().value();

        assertTaskFields(
            attempted, TASK, input(List.of(CASE_A, CASE_B)));

        assertEquals(2, attempted.assignments().size());

        assertInitialAssignment(
            attempted.assignments().get(0),
            ASSIGNMENT_A, CASE_A, STUDENT_A);

        assertInitialAssignment(
            attempted.assignments().get(1),
            ASSIGNMENT_B, CASE_B, STUDENT_B);

        verify(session, times(1)).insertTask(any());
        verify(identifiers, times(3)).get();

        assertEquals(List.of(CASE_A, CASE_B), group.caseIds());
        verifyNoOtherWrites();
    }

    // TC07: Store version conflict must propagate.
    @Test
    void persistenceVersionConflictDoesNotReturnSuccess() {
        verifyFailedInsert(VERSION_CONFLICT);
    }

    // TC08: Store unavailable must propagate.
    @Test
    void persistenceUnavailableDoesNotReturnSuccess() {
        verifyFailedInsert(UNAVAILABLE);
    }
}
