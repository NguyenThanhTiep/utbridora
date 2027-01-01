package vn.utbridora.auth.modules.student.application;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import vn.utbridora.auth.contracts.onboarding.AccountProvisioningPort;
import vn.utbridora.auth.modules.student.port.StudentActivationEventPort.StudentAccountActivatedEvent;
import vn.utbridora.auth.modules.taxonomy.domain.SkillCategory;
import vn.utbridora.auth.modules.taxonomy.domain.SkillStatus;
import vn.utbridora.auth.operations.OperationFailure;

class StudentActivationReconcilerAndSkillCategoryQaTest {

    private final JdbcTemplate jdbc = mock(JdbcTemplate.class);
    private final AccountProvisioningPort accounts = mock(AccountProvisioningPort.class);
    private final StudentActivationReconciler reconciler = new StudentActivationReconciler(jdbc, accounts);

    private static StudentAccountActivatedEvent event(String eventType, int schema, long aggVer, List<String> terms) {
        String user = UUID.randomUUID().toString();
        return new StudentAccountActivatedEvent(UUID.randomUUID().toString(), eventType, schema, user, aggVer,
                user, UUID.randomUUID().toString(), 1L, UUID.randomUUID().toString(), terms,
                Instant.now(), UUID.randomUUID().toString());
    }

    @Test
    void tc01_rejectsInvalidEventTypeSchemaOrEmptyTermsWith422() {
        String term = UUID.randomUUID().toString();
        assertEquals(422, assertThrows(OperationFailure.class,
                () -> reconciler.reconcile(event("WrongEvent", 1, 1L, List.of(term)))).status);
        assertEquals(422, assertThrows(OperationFailure.class,
                () -> reconciler.reconcile(event("StudentAccountActivated", 2, 1L, List.of(term)))).status);
        assertEquals(422, assertThrows(OperationFailure.class,
                () -> reconciler.reconcile(event("StudentAccountActivated", 1, 1L, List.of()))).status);
    }

    @Test
    void tc02_duplicateEventReturnsAckDuplicateWithoutWriting() {
        var e = event("StudentAccountActivated", 1, 2L, List.of(UUID.randomUUID().toString()));
        when(jdbc.queryForObject(contains("COUNT(*)"), eq(Integer.class), eq(e.eventId()))).thenReturn(1);
        assertEquals("ACK_DUPLICATE", reconciler.reconcile(e));
        verifyNoInteractions(accounts);
    }

    @Test
    void tc03_missingActivationProofThrows503() {
        var e = event("StudentAccountActivated", 1, 2L, List.of(UUID.randomUUID().toString()));
        when(jdbc.queryForObject(contains("COUNT(*)"), eq(Integer.class), eq(e.eventId()))).thenReturn(0);
        when(accounts.hasActivatedRosterBinding(e.userId(), e.rosterId(), e.schoolOrgId(), e.aggregateVersion())).thenReturn(false);

        var ex = assertThrows(OperationFailure.class, () -> reconciler.reconcile(e));
        assertEquals(503, ex.status);
        assertEquals("ACTIVATION_PROOF_UNAVAILABLE", ex.code);
    }

    @Test
    void tc04_appliedEventInsertsInboxAndReturnsAckApplied() {
        String term = UUID.randomUUID().toString();
        var e = event("StudentAccountActivated", 1, 3L, List.of(term));
        when(jdbc.queryForObject(contains("COUNT(*)"), eq(Integer.class), eq(e.eventId()))).thenReturn(0);
        when(accounts.hasActivatedRosterBinding(e.userId(), e.rosterId(), e.schoolOrgId(), 3L)).thenReturn(true);
        when(jdbc.queryForList(contains("student_rosters"), eq(String.class), eq(e.rosterId()), eq(e.schoolOrgId()), eq(e.userId()), eq(1L)))
                .thenReturn(List.of(e.rosterId()));
        when(jdbc.queryForList(contains("student_roster_terms"), eq(String.class), eq(e.rosterId())))
                .thenReturn(List.of(term));
        when(jdbc.queryForObject(contains("MAX(aggregate_version)"), eq(Long.class), eq(e.aggregateId()))).thenReturn(2L);

        assertEquals("ACK_APPLIED", reconciler.reconcile(e));
        verify(jdbc).update(contains("INSERT INTO student_activation_inbox"), eq(e.eventId()), eq(e.aggregateId()), eq(3L));
    }

    @Test
    void tc05_staleVersionEventStillRecordsInboxAndReturnsAckStale() {
        String term = UUID.randomUUID().toString();
        var e = event("StudentAccountActivated", 1, 2L, List.of(term));
        when(jdbc.queryForObject(contains("COUNT(*)"), eq(Integer.class), eq(e.eventId()))).thenReturn(0);
        when(accounts.hasActivatedRosterBinding(e.userId(), e.rosterId(), e.schoolOrgId(), 2L)).thenReturn(true);
        when(jdbc.queryForList(contains("student_rosters"), eq(String.class), eq(e.rosterId()), eq(e.schoolOrgId()), eq(e.userId()), eq(1L)))
                .thenReturn(List.of(e.rosterId()));
        when(jdbc.queryForList(contains("student_roster_terms"), eq(String.class), eq(e.rosterId())))
                .thenReturn(List.of(term));
        when(jdbc.queryForObject(contains("MAX(aggregate_version)"), eq(Long.class), eq(e.aggregateId()))).thenReturn(5L);

        assertEquals("ACK_STALE", reconciler.reconcile(e));
    }

    @Test
    void tc06_skillCategoryDefaultsAndLifecycleCallbacks() throws Exception {
        var cat = new SkillCategory();
        cat.categoryCode = "BACKEND";
        cat.name = "Backend Engineering";
        cat.normalizedName = "backend engineering";
        assertEquals(SkillStatus.ACTIVE, cat.status);
        assertEquals(1L, cat.version);

        var prePersist = SkillCategory.class.getDeclaredMethod("insertTimestamps");
        prePersist.setAccessible(true);
        prePersist.invoke(cat);
        assertNotNull(cat.id);
        assertDoesNotThrow(() -> UUID.fromString(cat.id));
        Instant created = cat.createdAt;
        assertNotNull(created);
        assertNotNull(cat.updatedAt);

        var preUpdate = SkillCategory.class.getDeclaredMethod("updateTimestamp");
        preUpdate.setAccessible(true);
        preUpdate.invoke(cat);
        assertEquals(created, cat.createdAt);
        assertFalse(cat.updatedAt.isBefore(created));
    }
}
