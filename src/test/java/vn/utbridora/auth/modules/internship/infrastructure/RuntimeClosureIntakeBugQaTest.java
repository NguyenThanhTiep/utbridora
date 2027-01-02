package vn.utbridora.auth.modules.internship.infrastructure;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Function;
import java.util.function.Supplier;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.authorization.AuthorizationPolicy;
import vn.utbridora.auth.authorization.SchoolDelegationAccess;
import vn.utbridora.auth.contracts.placement.PlacementReadPort;
import vn.utbridora.auth.files.RosterImportQuarantine.ScannedRosterFile;
import vn.utbridora.auth.files.TabularFileReader;
import vn.utbridora.auth.modules.internship.api.CohortGroupDtos.GroupDto;
import vn.utbridora.auth.modules.internship.api.InternshipOperationsDtos.CloseCase;
import vn.utbridora.auth.modules.internship.application.WorkspaceService;
import vn.utbridora.auth.modules.internship.domain.Cohort;
import vn.utbridora.auth.modules.internship.domain.WorkspaceScope;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.operations.OperationLedger;
import vn.utbridora.auth.security.AppPrincipal;

class RuntimeClosureIntakeBugQaTest {

    private static Authentication authOf(String userId) {
        return new UsernamePasswordAuthenticationToken(
            new AppPrincipal(userId, "ops@utbridora.vn", "Ops Actor", 1L, List.of()),
            null,
            List.of()
        );
    }

    @Test
    @SuppressWarnings("unchecked")
    void bug01_workspaceRuntimeConfirmShouldHandleSqlTimestampExpiresAtWithoutClassCastException() {
        UUID cohortId = UUID.randomUUID();
        UUID planId = UUID.randomUUID();
        UUID entId = UUID.randomUUID();
        UUID schId = UUID.randomUUID();
        UUID termId = UUID.randomUUID();
        String actorId = UUID.randomUUID().toString();

        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        JdbcWorkspaceSession session = mock(JdbcWorkspaceSession.class);
        WorkspaceAuthority authority = mock(WorkspaceAuthority.class);
        OperationLedger ledger = mock(OperationLedger.class);

        var scope = new WorkspaceScope(entId, schId, termId);
        var cohort = new Cohort(cohortId, scope, "COH-01", "Đợt 1", 1L);
        var hrAssignment = new WorkspaceAuthority.Assignment(
            UUID.randomUUID().toString(), "HR", actorId,
            new WorkspaceAuthority.Scope(schId.toString(), entId.toString(), termId.toString(), null, null),
            true, Instant.parse("2026-01-01T00:00:00Z"), Instant.parse("2027-01-01T00:00:00Z"),
            1L, actorId, "REF-1"
        );
        when(authority.selected(any())).thenReturn(hrAssignment);
        when(session.cohort(cohortId)).thenReturn(cohort);
        when(ledger.execute(any(), eq(GroupDto[].class), any(Supplier.class), any(Function.class)))
            .thenAnswer(inv -> ((Supplier<?>) inv.getArgument(2)).get());
        when(jdbc.queryForList(
            eq("SELECT groups_json,cohort_version,expires_at FROM internship_grouping_plans WHERE id=? AND cohort_id=? FOR UPDATE"),
            eq(planId.toString()), eq(cohortId.toString())
        )).thenReturn(List.of(Map.of(
            "groups_json", "{\"groups\":[],\"caseVersions\":{}}",
            "cohort_version", 1L,
            "expires_at", Timestamp.from(Instant.parse("2020-01-01T00:00:00Z"))
        )));

        var runtime = new WorkspaceRuntime(
            jdbc, session, mock(WorkspaceService.class), authority, mock(CaseRuntime.class),
            mock(PlacementReadPort.class), mock(AuthorizationPolicy.class), mock(SchoolDelegationAccess.class),
            ledger, mock(AuditService.class), mock(PlacementIntakeService.class), mock(OperationsAccess.class)
        );

        var ex = assertThrows(OperationFailure.class, () -> runtime.confirm(
            authOf(actorId), cohortId, UUID.randomUUID().toString(), planId, 1L, List.of()
        ), "confirm() must handle java.sql.Timestamp expires_at cleanly and return 409 GROUPING_PLAN_EXPIRED, not ClassCastException");
        assertEquals(409, ex.status);
        assertEquals("GROUPING_PLAN_EXPIRED", ex.code);
    }

    @Test
    @SuppressWarnings("unchecked")
    void bug02_caseClosureReadinessShouldHandleNullEffectiveAtWithoutNpe() {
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

        var readiness = assertDoesNotThrow(() -> service.readiness(authOf(UUID.randomUUID().toString()), caseId),
            "readiness() must not throw NullPointerException when placement.effectiveAt() is null");
        assertFalse(readiness.active());
        assertFalse(readiness.ready());
    }

    @Test
    @SuppressWarnings("unchecked")
    void bug03_caseClosureNormalCompletionShouldReturn409PreconditionFailedWhenEffectiveAtIsNullNotNpe() {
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
        SchoolDelegationAccess delegates = mock(SchoolDelegationAccess.class);
        OperationLedger ledger = mock(OperationLedger.class);

        var caseRef = new CaseRuntime.CaseRef(caseId, placementId, studentId, entId, schId, termId, "IN_PROGRESS", 1L);
        var placement = new PlacementReadPort.PlacementView(
            placementId.toString(), studentId.toString(), schId.toString(), entId.toString(), termId.toString(),
            UUID.randomUUID().toString(), UUID.randomUUID().toString(), UUID.randomUUID().toString(),
            "ACTIVE", 1L, null, LocalDate.of(2026, 12, 1), LocalDate.of(2026, 12, 20),
            Instant.parse("2026-11-25T00:00:00Z"), null, null, "DEC-1"
        );
        when(cases.read(caseId)).thenReturn(caseRef);
        when(cases.holdForReport(caseId, 1L)).thenReturn(caseRef);
        when(source.readCurrentForGuard(placementId.toString())).thenReturn(Optional.of(placement));
        when(ledger.execute(any(), eq(CaseRuntime.CaseRef.class), any(Supplier.class), any(Function.class)))
            .thenAnswer(inv -> ((Supplier<?>) inv.getArgument(2)).get());
        when(jdbc.queryForObject(contains("internship_task_assignments"), eq(Long.class), eq(caseId.toString()))).thenReturn(0L);
        when(jdbc.query(contains("internship_weekly_reports"), any(RowMapper.class), eq(caseId.toString()))).thenReturn(List.of());
        when(jdbc.queryForObject(contains("internship_evaluations"), eq(Long.class), eq(caseId.toString()))).thenReturn(1L);

        var service = new CaseClosureService(
            jdbc, cases, access, source, delegates, ledger, mock(AuditService.class), Clock.fixed(now, ZoneOffset.UTC)
        );

        var ex = assertThrows(OperationFailure.class, () -> service.close(
            authOf(UUID.randomUUID().toString()), caseId, UUID.randomUUID().toString(),
            new CloseCase(1L, "NORMAL_COMPLETION", "DEC-REF-1", "COMPLETED_OK")
        ), "close(NORMAL_COMPLETION) must return 409 CASE_CLOSE_PRECONDITION_FAILED when effectiveAt is null, not NullPointerException");
        assertEquals(409, ex.status);
        assertEquals("CASE_CLOSE_PRECONDITION_FAILED", ex.code);
    }

    @Test
    @SuppressWarnings("unchecked")
    void bug04_placementIntakeCandidatesShouldHandleNullPlacementStateWithoutNpe() {
        UUID cohortId = UUID.randomUUID();
        UUID entId = UUID.randomUUID();
        UUID schId = UUID.randomUUID();
        UUID termId = UUID.randomUUID();
        UUID placementId = UUID.randomUUID();
        UUID studentId = UUID.randomUUID();

        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        JdbcWorkspaceSession session = mock(JdbcWorkspaceSession.class);
        WorkspaceAuthority authority = mock(WorkspaceAuthority.class);
        PlacementReadPort source = mock(PlacementReadPort.class);

        var cohort = new Cohort(cohortId, new WorkspaceScope(entId, schId, termId), "COH-02", "Đợt 2", 1L);
        when(session.cohort(cohortId)).thenReturn(cohort);
        when(jdbc.queryForObject(startsWith("SELECT COUNT(*)"), eq(Long.class), any(Object[].class))).thenReturn(1L);
        when(jdbc.query(startsWith("SELECT i.placement_id"), any(RowMapper.class), any(Object[].class)))
            .thenAnswer(inv -> {
                RowMapper<?> mapper = inv.getArgument(1);
                var rs = mock(java.sql.ResultSet.class);
                when(rs.getString(1)).thenReturn(placementId.toString());
                when(rs.getString(2)).thenReturn(studentId.toString());
                when(rs.getString(3)).thenReturn("Nguyễn Văn A");
                when(rs.getBoolean(4)).thenReturn(false);
                return List.of(mapper.mapRow(rs, 0));
            });
        var nullStatePlacement = new PlacementReadPort.PlacementView(
            placementId.toString(), studentId.toString(), schId.toString(), entId.toString(), termId.toString(),
            UUID.randomUUID().toString(), UUID.randomUUID().toString(), UUID.randomUUID().toString(),
            null, 1L, Instant.parse("2026-12-01T00:00:00Z"),
            LocalDate.of(2026, 12, 1), LocalDate.of(2027, 2, 1),
            Instant.parse("2026-11-20T00:00:00Z"), null, null, "DEC-2"
        );
        when(source.readCurrentForGuard(placementId.toString())).thenReturn(Optional.of(nullStatePlacement));

        var intake = new PlacementIntakeService(jdbc, session, authority, source, mock(OperationLedger.class));
        var page = assertDoesNotThrow(
            () -> intake.candidates(authOf(UUID.randomUUID().toString()), cohortId, 1L, "", 0, 20),
            "candidates() must treat null placement state as canIntake=false instead of throwing Set.of().contains(null) NPE"
        );
        assertEquals(1, page.content().size());
        assertFalse(page.content().get(0).canIntake());
    }

    @Test
    @SuppressWarnings("unchecked")
    void bug05_placementIntakePreviewShouldRejectNullHeaderWith422FileStructureInvalidNotNpe() {
        UUID cohortId = UUID.randomUUID();
        UUID entId = UUID.randomUUID();
        UUID schId = UUID.randomUUID();
        UUID termId = UUID.randomUUID();

        JdbcWorkspaceSession session = mock(JdbcWorkspaceSession.class);
        WorkspaceAuthority authority = mock(WorkspaceAuthority.class);
        OperationLedger ledger = mock(OperationLedger.class);
        ScannedRosterFile file = mock(ScannedRosterFile.class);

        var cohort = new Cohort(cohortId, new WorkspaceScope(entId, schId, termId), "COH-03", "Đợt 3", 1L);
        when(session.cohort(cohortId)).thenReturn(cohort);
        when(file.sha256()).thenReturn("b".repeat(64));
        when(file.table()).thenReturn(new TabularFileReader.Table(Arrays.asList("placementId", null), List.of()));
        when(ledger.execute(any(), eq(PlacementIntakeService.PlacementPreview.class), any(Supplier.class), any(Function.class)))
            .thenAnswer(inv -> ((Supplier<?>) inv.getArgument(2)).get());

        var intake = new PlacementIntakeService(mock(JdbcTemplate.class), session, authority, mock(PlacementReadPort.class), ledger);
        var ex = assertThrows(OperationFailure.class, () -> intake.preview(
            authOf(UUID.randomUUID().toString()), cohortId, UUID.randomUUID().toString(), 1L, file
        ), "preview() must reject null CSV/XLSX header with OperationFailure(422, FILE_STRUCTURE_INVALID), not Set.of().contains(null) NPE");
        assertEquals(422, ex.status);
        assertEquals("FILE_STRUCTURE_INVALID", ex.code);

        // A missing first column must also fail before any data rows are read.
        var table = new TabularFileReader.Table(Arrays.asList(null, "studentUserId"), List.of());
        when(file.table()).thenReturn(table);
        var firstColumn = assertThrows(OperationFailure.class, () -> intake.preview(
            authOf(UUID.randomUUID().toString()), cohortId, UUID.randomUUID().toString(), 1L, file
        ));
        assertEquals(422, firstColumn.status);
        assertEquals("FILE_STRUCTURE_INVALID", firstColumn.code);
    }
}
