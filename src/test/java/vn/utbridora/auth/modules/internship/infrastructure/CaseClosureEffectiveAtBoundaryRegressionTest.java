package vn.utbridora.auth.modules.internship.infrastructure;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import java.time.*;
import java.util.*;
import java.util.function.Function;
import java.util.function.Supplier;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.authorization.SchoolDelegationAccess;
import vn.utbridora.auth.contracts.placement.PlacementReadPort;
import vn.utbridora.auth.modules.internship.api.InternshipOperationsDtos.CloseCase;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.operations.OperationLedger;
import vn.utbridora.auth.security.AppPrincipal;

/** Service boundary regression with persistence doubles, not a database transaction test. */
class CaseClosureEffectiveAtBoundaryRegressionTest {
    private static final Instant NOW = Instant.parse("2027-01-02T05:00:00Z");

    @Test void missingEffectiveAtRejectsWithoutCaseProofOutboxOrAuditWrites() { rejectsWithoutWrites(null); }
    @Test void futureEffectiveAtRejectsWithoutCaseProofOutboxOrAuditWrites() { rejectsWithoutWrites(NOW.plusNanos(1)); }

    private void rejectsWithoutWrites(Instant effectiveAt) {
        var f = new Fixture(effectiveAt);
        var failure = assertThrows(OperationFailure.class, f::close);
        assertEquals(409, failure.status);
        assertEquals("CASE_CLOSE_PRECONDITION_FAILED", failure.code);
        verify(f.jdbc, never()).update(anyString(), any(Object[].class));
        verifyNoInteractions(f.audit);
        assertEquals("IN_PROGRESS", f.before.state());
        assertEquals(1L, f.before.version());
    }

    @Test void effectiveAtExactlyNowAllowsCompletedCaseProofAndOutbox() {
        var f = new Fixture(NOW);
        var result = f.close();
        assertEquals("COMPLETED", result.state());
        assertEquals(2L, result.version());
        verify(f.jdbc).update(startsWith("UPDATE internship_cases"), eq("COMPLETED"), eq(2L), eq(f.id.toString()), eq(1L));
        verify(f.jdbc).update(startsWith("INSERT INTO internship_case_closures"), any(Object[].class));
        verify(f.jdbc).update(startsWith("INSERT INTO internship_case_closed_outbox"), any(Object[].class));
        verify(f.audit).workflow(anyString(), eq("CASE_CLOSED"), eq(f.id.toString()), anyString(), anyMap());
    }

    private static class Fixture {
        final UUID id = UUID.randomUUID(), placementId = UUID.randomUUID(), student = UUID.randomUUID(),
            enterprise = UUID.randomUUID(), school = UUID.randomUUID(), term = UUID.randomUUID();
        final JdbcTemplate jdbc = mock(JdbcTemplate.class);
        final AuditService audit = mock(AuditService.class);
        final CaseRuntime.CaseRef before = new CaseRuntime.CaseRef(id, placementId, student, enterprise, school, term, "IN_PROGRESS", 1L);
        final CaseClosureService service;

        @SuppressWarnings("unchecked") Fixture(Instant effectiveAt) {
            var cases = mock(CaseRuntime.class);
            var source = mock(PlacementReadPort.class);
            var delegates = mock(SchoolDelegationAccess.class);
            var ledger = mock(OperationLedger.class);
            var completed = new CaseRuntime.CaseRef(id, placementId, student, enterprise, school, term, "COMPLETED", 2L);
            when(cases.read(id)).thenReturn(before, completed);
            when(cases.holdForReport(id, 1L)).thenReturn(before);
            // A Monday ending on the same day needs exactly one reviewed report.
            var day = LocalDate.of(2026, 12, 28);
            var placement = new PlacementReadPort.PlacementView(
                placementId.toString(), student.toString(), school.toString(), enterprise.toString(), term.toString(),
                UUID.randomUUID().toString(), UUID.randomUUID().toString(), UUID.randomUUID().toString(),
                "ACTIVE", 1L, effectiveAt, day, day, NOW.minusSeconds(60), null, null, "FIXTURE-DECISION");
            when(source.readCurrentForGuard(placementId.toString())).thenReturn(Optional.of(placement));
            when(delegates.capture(any(), anyString(), anyString(), eq("t3:cases:close")))
                .thenReturn(new SchoolDelegationAccess.DelegationStamp("fixture-delegation", 1L));
            when(ledger.execute(any(), eq(CaseRuntime.CaseRef.class), any(Supplier.class), any(Function.class)))
                .thenAnswer(inv -> ((Supplier<?>) inv.getArgument(2)).get());
            when(jdbc.queryForObject(contains("internship_task_assignments"), eq(Long.class), eq(id.toString()))).thenReturn(0L);
            when(jdbc.query(contains("internship_weekly_reports"), any(RowMapper.class), eq(id.toString()))).thenReturn(List.of(day));
            when(jdbc.queryForObject(contains("internship_evaluations"), eq(Long.class), eq(id.toString()))).thenReturn(1L);
            service = new CaseClosureService(jdbc, cases, mock(OperationsAccess.class), source, delegates, ledger, audit, Clock.fixed(NOW, ZoneOffset.UTC));
        }
        CaseRuntime.CaseRef close() {
            var auth = new UsernamePasswordAuthenticationToken(new AppPrincipal(UUID.randomUUID().toString(), "actor@example.test", "Fixture Actor", 1L, List.of()), null, List.of());
            return service.close(auth, id, UUID.randomUUID().toString(), new CloseCase(1L, "NORMAL_COMPLETION", "FIXTURE-DECISION", "COMPLETED_OK"));
        }
    }
}
