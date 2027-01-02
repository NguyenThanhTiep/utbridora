package vn.utbridora.auth.modules.internship.infrastructure;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.function.Supplier;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.authorization.AuthorizationPolicy;
import vn.utbridora.auth.authorization.SchoolDelegationAccess;
import vn.utbridora.auth.contracts.placement.PlacementReadPort;
import vn.utbridora.auth.modules.internship.api.CohortGroupDtos.GroupDto;
import vn.utbridora.auth.modules.internship.application.WorkspaceService;
import vn.utbridora.auth.modules.internship.domain.Cohort;
import vn.utbridora.auth.modules.internship.domain.WorkspaceRuleException;
import vn.utbridora.auth.modules.internship.domain.WorkspaceScope;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.operations.OperationLedger;
import vn.utbridora.auth.security.AppPrincipal;

class WorkspaceRuntimeTimestampExpiryRegressionTest {

    private static Authentication authOf(String userId) {
        return new UsernamePasswordAuthenticationToken(
            new AppPrincipal(userId, "ops@utbridora.vn", "Ops Actor", 1L, List.of()),
            null,
            List.of()
        );
    }

    @SuppressWarnings("unchecked")
    private static WorkspaceRuntime buildRuntime(JdbcTemplate jdbc, UUID cohortId, UUID planId, String actorId, Object expiresAt, long storedCohortVersion) {
        UUID entId = UUID.randomUUID();
        UUID schId = UUID.randomUUID();
        UUID termId = UUID.randomUUID();

        JdbcWorkspaceSession session = mock(JdbcWorkspaceSession.class);
        WorkspaceAuthority authority = mock(WorkspaceAuthority.class);
        OperationLedger ledger = mock(OperationLedger.class);

        var scope = new WorkspaceScope(entId, schId, termId);
        var cohort = new Cohort(cohortId, scope, "COH-01", "Đợt 1", 1L);
        var hrAssignment = new WorkspaceAuthority.Assignment(
            UUID.randomUUID().toString(), "HR", actorId,
            new WorkspaceAuthority.Scope(schId.toString(), entId.toString(), termId.toString(), null, null),
            true, Instant.parse("2026-01-01T00:00:00Z"), Instant.parse("2028-01-01T00:00:00Z"),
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
            "cohort_version", storedCohortVersion,
            "expires_at", expiresAt
        )));

        return new WorkspaceRuntime(
            jdbc, session, mock(WorkspaceService.class), authority, mock(CaseRuntime.class),
            mock(PlacementReadPort.class), mock(AuthorizationPolicy.class), mock(SchoolDelegationAccess.class),
            ledger, mock(AuditService.class), mock(PlacementIntakeService.class), mock(OperationsAccess.class)
        );
    }

    @Test
    void confirmMapsExpiredSqlTimestampAndLocalDateTimeTo409GroupingPlanExpired() {
        UUID cohortId = UUID.randomUUID();
        UUID planId = UUID.randomUUID();
        String actorId = UUID.randomUUID().toString();

        var tsRuntime = buildRuntime(mock(JdbcTemplate.class), cohortId, planId, actorId,
            Timestamp.from(Instant.now().minusSeconds(60)), 1L);
        var tsEx = assertThrows(OperationFailure.class,
            () -> tsRuntime.confirm(authOf(actorId), cohortId, UUID.randomUUID().toString(), planId, 1L, List.of()));
        assertEquals(409, tsEx.status);
        assertEquals("GROUPING_PLAN_EXPIRED", tsEx.code);

        var ldtRuntime = buildRuntime(mock(JdbcTemplate.class), cohortId, planId, actorId,
            LocalDateTime.ofInstant(Instant.now().minusSeconds(60), ZoneOffset.UTC), 1L);
        var ldtEx = assertThrows(OperationFailure.class,
            () -> ldtRuntime.confirm(authOf(actorId), cohortId, UUID.randomUUID().toString(), planId, 1L, List.of()));
        assertEquals(409, ldtEx.status);
        assertEquals("GROUPING_PLAN_EXPIRED", ldtEx.code);
    }

    @Test
    void confirmProceedsPastExpiryCheckWhenSqlTimestampIsInFutureAsControl() {
        UUID cohortId = UUID.randomUUID();
        UUID planId = UUID.randomUUID();
        String actorId = UUID.randomUUID().toString();

        var futureRuntime = buildRuntime(mock(JdbcTemplate.class), cohortId, planId, actorId,
            Timestamp.from(Instant.now().plusSeconds(600)), 2L);
        assertThrows(WorkspaceRuleException.class,
            () -> futureRuntime.confirm(authOf(actorId), cohortId, UUID.randomUUID().toString(), planId, 1L, List.of()));
    }
}
