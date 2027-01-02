package vn.utbridora.auth.modules.matching.advisory;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.SimpleTransactionStatus;
import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.modules.cooperation.integration.DemandSemanticSnapshotPort;
import vn.utbridora.auth.modules.student.port.StudentSemanticSnapshotPort;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class Qa01AdvisoryRetentionRecoveryTest {
    private static final String JOB = "job-fixture";
    private static final String STUDENTS = "student-snapshot-fixture";
    private static final String DEMAND = "demand-snapshot-fixture";
    private static final String SCHOOL = "school-fixture";
    private static final Instant FIXED = Instant.parse("2026-12-01T00:00:00Z");

    private final AdvisoryRepository store = mock(AdvisoryRepository.class);
    private final StudentSemanticSnapshotPort students = mock(StudentSemanticSnapshotPort.class);
    private final DemandSemanticSnapshotPort demands = mock(DemandSemanticSnapshotPort.class);
    private final AuditService audit = mock(AuditService.class);
    private final PlatformTransactionManager manager = mock(PlatformTransactionManager.class);
    private final SimpleTransactionStatus expiration = new SimpleTransactionStatus();
    private final SimpleTransactionStatus purge = new SimpleTransactionStatus();
    private final AdvisoryRetention worker = new AdvisoryRetention(store, students, demands, audit, manager);

    @Test
    void AL01_auditErrorRollsBackExpirationAndDefersPurge() {
        expires();
        when(manager.getTransaction(any())).thenReturn(expiration);
        doThrow(new IllegalStateException("audit unavailable")).when(audit)
            .workflow(null, "AI_ADVISORY_INVALIDATED", JOB, SCHOOL,
                Map.of("matchRunId", "run-fixture", "state", "EXPIRED", "reasonCode", "TTL_EXPIRED"));

        worker.tick();

        var order = inOrder(store, audit, manager);
        order.verify(store).invalidate(any(), eq("EXPIRED"), eq("TTL_EXPIRED"));
        order.verify(audit).workflow(null, "AI_ADVISORY_INVALIDATED", JOB, SCHOOL,
            Map.of("matchRunId", "run-fixture", "state", "EXPIRED", "reasonCode", "TTL_EXPIRED"));
        order.verify(manager).rollback(expiration);
        verify(manager, never()).commit(any());
        verify(store, never()).held();
        verifyNoInteractions(students, demands);
    }

    @Test
    void AL02_studentPurgeFailureLeavesDemandAndMarkerUntouched() {
        readyToPurge();
        doThrow(new IllegalStateException("student snapshot unavailable")).when(students).purge(STUDENTS);

        worker.tick();

        verify(students).purge(STUDENTS);
        verifyNoInteractions(demands);
        verify(store, never()).purged(any());
        verify(manager).rollback(purge);
    }

    @Test
    void AL03_demandPurgeFailureStopsBeforeMarkerAndNextJob() {
        readyToPurge();
        when(store.purgeable()).thenReturn(List.of(JOB, "next-job"));
        doThrow(new IllegalStateException("demand snapshot unavailable")).when(demands).purge(DEMAND);

        worker.tick();

        var order = inOrder(students, demands, manager);
        order.verify(students).purge(STUDENTS);
        order.verify(demands).purge(DEMAND);
        order.verify(manager).rollback(purge);
        verify(store, never()).purged(any());
        verify(store, never()).load("next-job", true);
    }

    @Test
    void AL04_nextTickAfterReadFailureUsesOriginalSnapshots() {
        readyToPurge();
        var nextExpiration = new SimpleTransactionStatus();
        var nextPurge = new SimpleTransactionStatus();
        when(manager.getTransaction(any())).thenReturn(expiration, purge, nextExpiration, nextPurge);
        var job = job();
        when(store.load(JOB, true)).thenThrow(new IllegalStateException("job read unavailable")).thenReturn(job);

        worker.tick();
        verifyNoInteractions(students, demands);
        verify(store, never()).purged(any());
        worker.tick();

        var order = inOrder(manager, students, demands, store);
        order.verify(manager).rollback(purge);
        order.verify(students).purge(STUDENTS);
        order.verify(demands).purge(DEMAND);
        order.verify(store).purged(JOB);
        order.verify(manager).commit(nextPurge);
        verify(store, times(2)).load(JOB, true);
    }

    @Test
    void AL05_purgeFailureDoesNotUndoCommittedExpirationTransaction() {
        readyToPurge();
        expires();
        doThrow(new IllegalStateException("demand snapshot unavailable")).when(demands).purge(DEMAND);

        worker.tick();

        var order = inOrder(store, audit, manager, demands);
        order.verify(store).invalidate(any(), eq("EXPIRED"), eq("TTL_EXPIRED"));
        order.verify(audit).workflow(null, "AI_ADVISORY_INVALIDATED", JOB, SCHOOL,
            Map.of("matchRunId", "run-fixture", "state", "EXPIRED", "reasonCode", "TTL_EXPIRED"));
        order.verify(manager).commit(expiration);
        order.verify(demands).purge(DEMAND);
        order.verify(manager).rollback(purge);
        verify(manager, never()).rollback(expiration);
        verify(store, never()).purged(any());
    }

    private void expires() {
        when(store.expired()).thenReturn(List.of(JOB));
        when(store.load(JOB, true)).thenReturn(job());
    }

    private void readyToPurge() {
        when(manager.getTransaction(any())).thenReturn(expiration, purge);
        when(store.purgeable()).thenReturn(List.of(JOB));
        when(store.load(JOB, true)).thenReturn(job());
    }

    private AdvisoryModels.Stored job() {
        var run = new vn.utbridora.auth.modules.matching.application.MatchingService.MatchRunRef(
            "run-fixture", "demand-fixture", 1, 1, "fixture-hash", "profile-fixture", "profile-hash",
            "strict-v1", "tax-v1", "preferred-v1", "COMPLETED", FIXED, FIXED, null);
        var data = new AdvisoryModels.Data(JOB, run, SCHOOL, "term-fixture", STUDENTS, DEMAND,
            null, FIXED, FIXED.plusSeconds(60), AdvisoryModels.versions(run), "query-hash", "student-set-hash");
        return new AdvisoryModels.Stored(data, "READY", FIXED, null, null, 1, 1L, null);
    }
}
