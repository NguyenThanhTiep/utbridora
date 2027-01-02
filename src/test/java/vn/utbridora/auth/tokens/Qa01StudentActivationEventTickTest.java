package vn.utbridora.auth.tokens;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class Qa01StudentActivationEventTickTest {
    private final StudentActivationEvents outbox = mock(StudentActivationEvents.class);
    private final ArrayDeque<Integer> pending = new ArrayDeque<>();
    private final List<Integer> dispatched = new ArrayList<>();
    private Integer failOnceOn;

    @Test
    void AS01_disabledWorkerDoesNotTouchPendingEvents() {
        queue(3);

        new StudentActivationEventWorker(outbox, false).tick();

        verifyNoInteractions(outbox);
        assertEquals(List.of(1, 2, 3), List.copyOf(pending));
        assertTrue(dispatched.isEmpty());
    }

    @Test
    void AS02_emptyQueueAllowsOnlyOneProbe() {
        queue(0);

        enabled().tick();

        verify(outbox).dispatchOne();
        assertTrue(dispatched.isEmpty());
    }

    @Test
    void AS03_drainsAvailableEventsAndStopsAtTheFirstEmptyResponse() {
        queue(3);

        enabled().tick();

        verify(outbox, times(4)).dispatchOne();
        assertEquals(List.of(1, 2, 3), dispatched);
        assertTrue(pending.isEmpty());
    }

    @Test
    void AS04_limitsOneTickToTwentyAndResumesOnNextTick() {
        queue(22);
        var worker = enabled();

        worker.tick();
        verify(outbox, times(20)).dispatchOne();
        assertEquals(IntStream.rangeClosed(1, 20).boxed().toList(), dispatched);
        assertEquals(List.of(21, 22), List.copyOf(pending));

        worker.tick();
        verify(outbox, times(23)).dispatchOne();
        assertEquals(IntStream.rangeClosed(1, 22).boxed().toList(), dispatched);
        assertTrue(pending.isEmpty());
    }

    @Test
    void AS05_dispatchErrorEndsTheTickAndAllowsNextTickToContinue() {
        queue(3);
        failOnceOn = 2;
        var worker = enabled();

        assertDoesNotThrow(worker::tick);
        verify(outbox, times(2)).dispatchOne();
        assertEquals(List.of(1), dispatched);
        assertEquals(List.of(2, 3), List.copyOf(pending));

        worker.tick();
        verify(outbox, times(5)).dispatchOne();
        assertEquals(List.of(1, 2, 3), dispatched);
        assertTrue(pending.isEmpty());
    }

    private void queue(int count) {
        IntStream.rangeClosed(1, count).forEach(pending::add);
        when(outbox.dispatchOne()).thenAnswer(call -> {
            if (pending.isEmpty()) return false;
            if (failOnceOn != null && failOnceOn.equals(pending.peek())) {
                failOnceOn = null;
                throw new IllegalStateException("Fixture dispatch failure");
            }
            dispatched.add(pending.remove());
            return true;
        });
    }

    private StudentActivationEventWorker enabled() {
        return new StudentActivationEventWorker(outbox, true);
    }
}