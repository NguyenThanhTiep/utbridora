package vn.utbridora.auth.modules.cooperation.application;

import java.util.Optional;
import org.junit.jupiter.api.Test;
import vn.utbridora.auth.modules.cooperation.api.TaxAssessmentView;
import vn.utbridora.auth.modules.cooperation.persistence.VerificationTaxCheckStore;
import vn.utbridora.auth.modules.cooperation.persistence.VerificationTaxCheckStore.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class Qa05TaxQueueWorkerTest {
    final VerificationTaxCheckStore store = mock(VerificationTaxCheckStore.class);
    final TaxVerificationAssessmentService assessments = mock(TaxVerificationAssessmentService.class);

    @Test void handlesAtMostFiveJobsAndUsesEachSubmittedSnapshot() {
        var result = mock(TaxAssessmentView.class);
        when(assessments.assess(anyString(), anyString(), anyString())).thenReturn(result);
        var jobs = java.util.stream.IntStream.range(1, 7)
            .mapToObj(i -> new Job("job-" + i, "lease-" + i, 1, new Input("mst-" + i, "name-" + i, "address-" + i))).toList();
        when(store.claim()).thenReturn(Optional.of(jobs.get(0)), Optional.of(jobs.get(1)),
            Optional.of(jobs.get(2)), Optional.of(jobs.get(3)), Optional.of(jobs.get(4)), Optional.of(jobs.get(5)));
        try (var worker = new VerificationTaxCheckWorker(store, assessments)) { worker.processPending(); }
        verify(store, times(5)).claim();
        for (int i = 1; i <= 5; i++) {
            verify(assessments).assess("mst-" + i, "name-" + i, "address-" + i);
            verify(store).finish(jobs.get(i - 1), result);
        }
        verify(store, never()).finish(eq(jobs.get(5)), any());
    }

    @Test void emptyQueueNeverCallsProvider() {
        when(store.claim()).thenReturn(Optional.empty());
        try (var worker = new VerificationTaxCheckWorker(store, assessments)) { worker.processPending(); }
        verify(store).claim();
        verifyNoInteractions(assessments);
    }

    @Test void providerExceptionLeavesTheClaimUnfinishedForLeaseRecovery() {
        var job = new Job("job", "lease", 1, new Input("mst", "name", "address"));
        when(store.claim()).thenReturn(Optional.of(job));
        when(assessments.assess("mst", "name", "address")).thenThrow(new IllegalStateException("stub unavailable"));
        try (var worker = new VerificationTaxCheckWorker(store, assessments)) {
            assertThrows(IllegalStateException.class, worker::processPending);
        }
        verify(store, never()).finish(any(), any());
    }
}

