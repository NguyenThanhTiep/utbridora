package vn.utbridora.auth.modules.internship.infrastructure;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.authorization.SchoolDelegationAccess;
import vn.utbridora.auth.contracts.placement.PlacementReadPort;
import vn.utbridora.auth.operations.OperationLedger;
import vn.utbridora.auth.security.AppPrincipal;

class CaseClosureReadinessNullEffectiveAtRegressionTest {

    @Test
    @SuppressWarnings("unchecked")
    void readinessTreatsNullEffectiveAtAsInactiveAndNotReadyWithoutNpe() {
        UUID caseId = UUID.randomUUID();
        UUID placementId = UUID.randomUUID();
        UUID studentId = UUID.randomUUID();
        UUID entId = UUID.randomUUID();
        UUID schId = UUID.randomUUID();
        UUID termId = UUID.randomUUID();
        Instant now = Instant.parse("2026-12-31T15:00:00Z");

        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        CaseRuntime cases = mock(CaseRuntime.class);
        OperationsAccess access = mock(OperationsAccess.class);
        PlacementReadPort source = mock(PlacementReadPort.class);

        var caseRef = new CaseRuntime.CaseRef(caseId, placementId, studentId, entId, schId, termId, "IN_PROGRESS", 1L);
        var placement = new PlacementReadPort.PlacementView(
            placementId.toString(), studentId.toString(), schId.toString(), entId.toString(), termId.toString(),
            UUID.randomUUID().toString(), UUID.randomUUID().toString(), UUID.randomUUID().toString(),
            "ACTIVE", 1L, null, LocalDate.of(2026, 12, 1), LocalDate.of(2026, 12, 20),
            Instant.parse("2026-11-25T00:00:00Z"), null, null, "DEC-1"
        );
        when(cases.read(caseId)).thenReturn(caseRef);
        when(source.readCurrentForGuard(placementId.toString())).thenReturn(Optional.of(placement));
        when(jdbc.queryForObject(contains("internship_task_assignments"), eq(Long.class), eq(caseId.toString()))).thenReturn(0L);
        when(jdbc.query(contains("internship_weekly_reports"), any(RowMapper.class), eq(caseId.toString()))).thenReturn(List.of());
        when(jdbc.queryForObject(contains("internship_evaluations"), eq(Long.class), eq(caseId.toString()))).thenReturn(1L);

        var service = new CaseClosureService(
            jdbc, cases, access, source, mock(SchoolDelegationAccess.class),
            mock(OperationLedger.class), mock(AuditService.class), Clock.fixed(now, ZoneOffset.UTC)
        );
        var auth = new UsernamePasswordAuthenticationToken(
            new AppPrincipal(UUID.randomUUID().toString(), "ops@utbridora.vn", "Ops Actor", 1L, List.of()),
            null,
            List.of()
        );

        var readiness = assertDoesNotThrow(() -> service.readiness(auth, caseId));
        assertFalse(readiness.active());
        assertFalse(readiness.ready());
    }
}
