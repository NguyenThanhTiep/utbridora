package vn.utbridora.auth.onboarding;

import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;
import vn.utbridora.auth.operations.OperationFailure;

import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.fail;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.verifyNoMoreInteractions;
import static org.mockito.Mockito.when;

class Qa31StudentImportWorkerTest {
    private final StudentImportProcessor processor = mock(StudentImportProcessor.class);
    private final StudentImportProcessor.Lease lease = new StudentImportProcessor.Lease("job", "owner", 1);

    @Test
    void IW01_disabledWorkerDoesNotClaim() {
        tick(false);
        verifyNoInteractions(processor);
    }

    @Test
    void IW02_missingLeaseDoesNotProcess() {
        tick(true);
        verify(processor).claim(anyString());
        verifyNoMoreInteractions(processor);
    }

    @Test
    void IW03_falseFromProcessorEndsCurrentTick() {
        when(processor.claim(anyString())).thenReturn(lease);
        when(processor.process(lease)).thenReturn(false);
        tick(true);
        verify(processor).claim(anyString());
        verify(processor).process(lease);
        verifyNoMoreInteractions(processor);
    }

    @Test
    void IW04_referenceFailureIsPermanent() {
        checkFailure(new OperationFailure(422, "REFERENCE_DATA_CHANGED", "reference changed", null),
                     "REFERENCE_DATA_CHANGED", true);
    }

    @Test
    void IW05_runtimeFailureIsTransient() {
        checkFailure(new IllegalStateException("temporary"), "TRANSIENT_DEPENDENCY", false);
    }

    private void checkFailure(RuntimeException failure, String code, boolean permanent) {
        when(processor.claim(anyString())).thenReturn(lease);
        when(processor.process(lease)).thenThrow(failure);
        tick(true);
        verify(processor).claim(anyString());
        verify(processor).process(lease);
        verify(processor).dependencyFailed(lease, code, permanent);
        verifyNoMoreInteractions(processor);
    }

    private void tick(boolean enabled) {
        var worker = new StudentImportWorker(processor, enabled);
        try {
            worker.tick();
            var executor = assertInstanceOf(ExecutorService.class, ReflectionTestUtils.getField(worker, "executor"));
            // A sentinel on the same serial executor completes after any work queued by tick().
            executor.submit(() -> {}).get(15, TimeUnit.SECONDS);
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
            fail("Interrupted while waiting for the worker tick", interrupted);
        } catch (ExecutionException | TimeoutException unsuccessful) {
            fail("Worker tick did not complete", unsuccessful);
        } finally {
            worker.close();
        }
    }
}
