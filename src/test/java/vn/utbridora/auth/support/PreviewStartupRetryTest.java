package vn.utbridora.auth.support;

import java.util.ArrayList;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;
import vn.utbridora.auth.operations.OperationFailure;
import static org.junit.jupiter.api.Assertions.*;

class PreviewStartupRetryTest {
    @Test void retriesTransientFailuresWithTheOriginalCommand() {
        var commandIdentity = new Object();
        var seen = new ArrayList<Object>();
        var pauses = new ArrayList<Long>();
        String result = PreviewStartupRetry.run("test-command", () -> {
            seen.add(commandIdentity);
            if (seen.size() == 1) throw new OperationFailure(503, "TRANSIENT_FAILURE", "safe", null);
            if (seen.size() == 2) throw new OperationFailure(409, "REQUEST_IN_PROGRESS", "safe", 1);
            return "done";
        }, pauses::add);
        assertEquals("done", result);
        assertEquals(3, seen.size());
        assertTrue(seen.stream().allMatch(value -> value == commandIdentity));
        assertEquals(java.util.List.of(100L, 200L), pauses);
    }

    @Test void doesNotRetryBusinessConflicts() {
        var calls = new AtomicInteger();
        var conflict = new OperationFailure(409, "VERSION_CONFLICT", "safe", null);
        assertSame(conflict, assertThrows(OperationFailure.class, () ->
                PreviewStartupRetry.run("test-command", () -> { calls.incrementAndGet(); throw conflict; }, ignored -> fail("must not pause"))));
        assertEquals(1, calls.get());
    }

    @Test void stopsAfterSixAttemptsAndPreservesTheFailure() {
        var calls = new AtomicInteger();
        var failure = new OperationFailure(503, "TRANSIENT_FAILURE", "safe", null);
        assertSame(failure, assertThrows(OperationFailure.class, () ->
                PreviewStartupRetry.run("test-command", () -> { calls.incrementAndGet(); throw failure; }, ignored -> {})));
        assertEquals(6, calls.get());
    }
}
