package vn.utbridora.auth.modules.internship.ai;

import java.time.Instant;
import java.util.Collections;
import java.util.List;
import java.util.UUID;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.Authentication;
import vn.utbridora.auth.modules.internship.api.TaskDtos.CreateTask;
import vn.utbridora.auth.modules.internship.api.TaskDtos.TaskDto;
import vn.utbridora.auth.modules.internship.api.TaskDtos.TaskPriority;
import vn.utbridora.auth.modules.internship.infrastructure.WorkspaceRuntime;
import vn.utbridora.auth.operations.OperationFailure;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class Qa02AiPlannerCommitTest {
    private final WorkspaceRuntime runtime = mock(WorkspaceRuntime.class);
    private final Authentication actor = mock(Authentication.class);
    private final AiTaskPlannerService service = new AiTaskPlannerService(null, runtime, null, null, null, null, null);
    private final UUID group = UUID.randomUUID();
    private final UUID studentCase = UUID.randomUUID();
    private final Instant due = Instant.parse("2027-01-08T10:00:00Z");
    private final String key = "review-batch-pc";

    @Test
    void PC01_rejectsMissingOrShortIdempotencyKeyBeforeRuntime() {
        error("INVALID_IDEMPOTENCY_KEY", () -> service.commit(actor, group, null, batch(1)));
        error("INVALID_IDEMPOTENCY_KEY", () -> service.commit(actor, group, "   abc1234 ", batch(1)));
        verifyNoInteractions(runtime);
    }

    @Test
    void PC02_rejectsMissingOrEmptyBatchBeforeRuntime() {
        error("INVALID_BATCH", () -> service.commit(actor, group, key, null));
        error("INVALID_BATCH", () -> service.commit(actor, group, key, new AiTaskPlannerService.CommitRequest(null)));
        error("INVALID_BATCH", () -> service.commit(actor, group, key, batch(0)));
        verifyNoInteractions(runtime);
    }

    @Test
    void PC03_rejectsThirtyOneItemsBeforeCreatingAnyTask() {
        error("INVALID_BATCH", () -> service.commit(actor, group, key, batch(31)));
        verifyNoInteractions(runtime);
    }

    @Test
    void PC04_preservesOrderAndPayloadAtThirtyItemLimit() {
        var returned = IntStream.range(0, 30).mapToObj(i -> mock(TaskDto.class)).toList();
        var request = batch(30);
        var order = inOrder(runtime);
        var keys = org.mockito.ArgumentCaptor.forClass(String.class);
        var calls = org.mockito.ArgumentCaptor.forClass(CreateTask.class);
        var ix = new java.util.concurrent.atomic.AtomicInteger();
        when(runtime.createTask(same(actor), anyString(), any(CreateTask.class)))
            .thenAnswer(call -> returned.get(ix.getAndIncrement()));
        var result = service.commit(actor, group, key, request);
        assertEquals(group, result.groupId());
        assertEquals(30, result.createdCount());
        assertEquals(returned, result.tasks());
        order.verify(runtime, times(30)).createTask(same(actor), keys.capture(), calls.capture());
        order.verifyNoMoreInteractions();
        assertEquals(30, keys.getAllValues().stream().distinct().count());
        for (int i = 0; i < 30; i++) {
            var input = request.tasks().get(i);
            assertEquals(new CreateTask(group, input.title(), "fixture", due, i == 0 ? TaskPriority.HIGH : TaskPriority.NORMAL,
                List.of(studentCase), i != 0), calls.getAllValues().get(i));
        }
    }

    @Test
    void PC05_derivesStableDistinctKeysPerItemAndPerBatch() {
        var task = mock(TaskDto.class);
        when(runtime.createTask(same(actor), anyString(), any(CreateTask.class))).thenReturn(task);
        var request = batch(2);
        service.commit(actor, group, key, request);
        service.commit(actor, group, " " + key + " ", request);
        service.commit(actor, group, key + "-different", request);
        var keys = org.mockito.ArgumentCaptor.forClass(String.class);
        verify(runtime, times(6)).createTask(same(actor), keys.capture(), any(CreateTask.class));
        var values = keys.getAllValues();
        assertEquals(values.subList(0, 2), values.subList(2, 4));
        assertEquals(4, values.stream().distinct().count());
        assertTrue(Collections.disjoint(values.subList(0, 2), values.subList(4, 6)));
    }

    private AiTaskPlannerService.CommitRequest batch(int count) {
        return new AiTaskPlannerService.CommitRequest(IntStream.range(0, count)
            .mapToObj(i -> new AiTaskPlannerService.CommitItem("Synthetic " + i, "fixture", due,
                i == 0 ? TaskPriority.HIGH : null, List.of(studentCase), i == 0 ? Boolean.FALSE : null))
            .toList());
    }

    private static void error(String code, org.junit.jupiter.api.function.Executable action) {
        var failure = assertThrows(OperationFailure.class, action);
        assertEquals(400, failure.status);
        assertEquals(code, failure.code);
    }
}
