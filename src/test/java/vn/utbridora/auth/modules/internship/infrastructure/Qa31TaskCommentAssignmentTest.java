package vn.utbridora.auth.modules.internship.infrastructure;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import vn.utbridora.auth.modules.internship.api.TaskDtos.*;
import vn.utbridora.auth.modules.internship.application.SubmissionPorts;
import vn.utbridora.auth.modules.internship.application.TaskCommentPorts.Target;
import vn.utbridora.auth.modules.internship.domain.Cohort;
import vn.utbridora.auth.modules.internship.domain.InternshipGroup;
import vn.utbridora.auth.modules.internship.domain.InternshipTask;
import vn.utbridora.auth.operations.OperationFailure;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class Qa31TaskCommentAssignmentTest {
    private final SubmissionPorts.Session owner = mock(SubmissionPorts.Session.class);
    private final TaskCommentAssignmentsAdapter adapter = new TaskCommentAssignmentsAdapter(owner);
    private final UUID id = UUID.randomUUID();
    private final UUID taskId = UUID.randomUUID();
    private final UUID caseId = UUID.randomUUID();
    private final UUID studentId = UUID.randomUUID();
    private final UUID cohortId = UUID.randomUUID();
    private final UUID groupId = UUID.randomUUID();

    @AfterEach
    void clearFlags() {
        TransactionSynchronizationManager.clear();
    }

    @Test
    void TC01_requiresTransactionBeforeOwnerRead() {
        unavailable(() -> adapter.current(id));
        verifyNoInteractions(owner);
    }

    @Test
    void TC02_readOnlyCanReadMissingAssignment() {
        transaction(true);
        assertNull(adapter.current(id));
        verify(owner).assignment(id);
    }

    @Test
    void TC03_projectsTheEntireCurrentOwnerContext() {
        transaction(false);
        var context = context(2L);
        when(owner.assignment(id)).thenReturn(context);
        assertEquals(target(context), adapter.current(id));
    }

    @Test
    void TC04_readOnlyRejectsMutationBeforeOwnerLock() {
        transaction(true);
        var existing = target(context(2L));
        unavailable(() -> adapter.holdForMutation(existing));
        verifyNoInteractions(owner);
    }

    @Test
    void TC05_locksExistingIdAndReturnsRefreshedOwnerTarget() {
        transaction(false);
        var refreshed = context(3L);
        var previous = target(context(2L));
        when(owner.lockAssignment(id)).thenReturn(refreshed);
        assertEquals(target(refreshed), adapter.holdForMutation(previous));
        verify(owner).lockAssignment(id);
    }

    private static void transaction(boolean readOnly) {
        TransactionSynchronizationManager.setActualTransactionActive(true);
        TransactionSynchronizationManager.setCurrentTransactionReadOnly(readOnly);
    }

    private static void unavailable(org.junit.jupiter.api.function.Executable action) {
        var failure = assertThrows(OperationFailure.class, action);
        assertEquals(503, failure.status);
        assertEquals("DEPENDENCY_UNAVAILABLE", failure.code);
    }

    private SubmissionPorts.AssignmentContext context(long version) {
        var cohort = mock(Cohort.class);
        var group = mock(InternshipGroup.class);
        when(cohort.id()).thenReturn(cohortId);
        when(group.cohortId()).thenReturn(cohortId);
        when(group.id()).thenReturn(groupId);
        var assignment = new AssignmentDto(id, caseId, studentId, AssignmentState.NEW, version, null);
        var task = new InternshipTask(new TaskDto(taskId, groupId, "title", "description",
            Instant.parse("2027-01-01T00:00:00Z"), TaskPriority.values()[0], true, 1L, List.of(assignment)));
        return new SubmissionPorts.AssignmentContext(cohort, group, task, assignment);
    }

    private static Target target(SubmissionPorts.AssignmentContext context) {
        return new Target(context.cohort(), context.group(), context.task(), context.assignment());
    }
}
