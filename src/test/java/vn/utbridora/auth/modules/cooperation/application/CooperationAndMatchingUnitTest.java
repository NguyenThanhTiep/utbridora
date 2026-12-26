package vn.utbridora.auth.modules.cooperation.application;

import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Method;
import java.time.*;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.PreparedStatementCreator;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.authorization.AuthorizationPolicy;
import vn.utbridora.auth.authorization.SchoolDelegationAccess;
import vn.utbridora.auth.contracts.ActorContext;
import vn.utbridora.auth.contracts.placement.PlacementReadPort;
import vn.utbridora.auth.modules.cooperation.domain.DemandModels;
import vn.utbridora.auth.modules.cooperation.integration.DemandReferencePort;
import vn.utbridora.auth.modules.cooperation.persistence.DemandRepository;
import vn.utbridora.auth.modules.matching.advisory.AdvisoryRepository;
import vn.utbridora.auth.modules.matching.application.MatchingService;
import vn.utbridora.auth.modules.matching.application.SchoolMatchingReportService;
import vn.utbridora.auth.modules.student.application.AcademicCatalogService;
import vn.utbridora.auth.modules.student.application.StudentPreferenceService;
import vn.utbridora.auth.modules.student.application.StudentRosterProvisionService;
import vn.utbridora.auth.modules.student.application.StudentTermScopePort;
import vn.utbridora.auth.modules.student.port.StudentEligibilityPort;
import vn.utbridora.auth.modules.student.port.StudentOpportunityPort;
import vn.utbridora.auth.modules.student.port.StudentProfileSnapshotPort;
import vn.utbridora.auth.modules.student.port.StudentRosterProvisionPort;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.operations.OperationLedger;
import vn.utbridora.auth.security.AppPrincipal;
import vn.utbridora.auth.student.SchoolRosterVisibilityAdapter;
import vn.utbridora.auth.student.StudentTermLinkService;
import vn.utbridora.auth.student.port.TermReferencePort;
import vn.utbridora.auth.organization.MembershipRepository;
import vn.utbridora.auth.user.Role;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class CooperationAndMatchingUnitTest {
    private static final String U1 = "11111111-1111-4111-8111-111111111111";
    private static final String U2 = "22222222-2222-4222-8222-222222222222";
    private static final String U3 = "33333333-3333-4333-8333-333333333333";
    private static final String U4 = "44444444-4444-4444-8444-444444444444";
    private static final String U5 = "55555555-5555-4555-8555-555555555555";
    private static final Instant NOW = Instant.parse("2026-06-10T10:00:00Z");

    private static Authentication auth(String userId) {
        var t = new TestingAuthenticationToken(new AppPrincipal(userId, "u@example.test", null, 1L, List.of()), "n/a");
        t.setAuthenticated(true);
        return t;
    }

    @Test
    @SuppressWarnings("unchecked")
    void schoolMatchingReportServiceReportAndExportBranches() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        SchoolDelegationAccess access = mock(SchoolDelegationAccess.class);
        AuditService audit = mock(AuditService.class);
        var service = new SchoolMatchingReportService(jdbc, access, audit);
        Authentication user = auth(U1);

        var row = new SchoolMatchingReportService.Row(U1, U2, "Title", "Ent", U3, "HK1", NOW, 1L, 1L, false, 6L, 2L, 2L);
        var totalsSmall = new SchoolMatchingReportService.Totals(1, 10, 6, 2, 2);
        var totalsHuge = new SchoolMatchingReportService.Totals(10001, 10, 6, 2, 2);

        when(jdbc.query(any(PreparedStatementCreator.class), any(RowMapper.class)))
            .thenReturn(List.of(totalsSmall), List.of(row), List.of(totalsSmall), List.of(row), List.of(totalsHuge));

        var report = service.report(user, U2, U3, "java", 0, 10);
        assertEquals(1, report.content().size());
        assertEquals(1L, report.totals().demands());

        String csv = service.export(user, U2, U3, null);
        assertTrue(csv.contains("Title"));

        assertThrows(OperationFailure.class, () -> service.export(user, U2, U3, ""));
    }

    @Test
    void advisoryRepositoryAdmissionAllGuardBranches() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        var repo = new AdvisoryRepository(jdbc);

        // Active job -> 409
        when(jdbc.queryForList(contains("WHERE run_id=? AND state IN"), eq(String.class), eq(U1)))
            .thenReturn(List.of("j1"));
        assertThrows(OperationFailure.class, () -> repo.admission(U1, U2));

        // Global >= 32 -> 429
        when(jdbc.queryForList(contains("WHERE run_id=? AND state IN"), eq(String.class), eq(U1)))
            .thenReturn(List.of());
        when(jdbc.queryForList(contains("WHERE state IN ('QUEUED','RUNNING')"), eq(String.class)))
            .thenReturn(Collections.nCopies(32, "j"));
        assertThrows(OperationFailure.class, () -> repo.admission(U1, U2));

        // School >= 2 -> 429
        when(jdbc.queryForList(contains("WHERE state IN ('QUEUED','RUNNING')"), eq(String.class)))
            .thenReturn(List.of());
        when(jdbc.queryForList(contains("WHERE school_org_id=?"), eq(String.class), eq(U2)))
            .thenReturn(List.of("j1", "j2"));
        assertThrows(OperationFailure.class, () -> repo.admission(U1, U2));

        // 24h >= 10 -> 429
        when(jdbc.queryForList(contains("WHERE school_org_id=?"), eq(String.class), eq(U2)))
            .thenReturn(List.of());
        when(jdbc.queryForList(contains("INTERVAL 24 HOUR"), eq(String.class), eq(U1)))
            .thenReturn(Collections.nCopies(10, "j"));
        assertThrows(OperationFailure.class, () -> repo.admission(U1, U2));

        // Allowed -> passes cleanly
        when(jdbc.queryForList(contains("INTERVAL 24 HOUR"), eq(String.class), eq(U1)))
            .thenReturn(List.of("j1"));
        assertDoesNotThrow(() -> repo.admission(U1, U2));
    }

    @Test
    @SuppressWarnings("unchecked")
    void placementServiceFilterTermListPlacementsAndBuildSummary() throws Exception {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        SchoolDelegationAccess scope = mock(SchoolDelegationAccess.class);
        AuthorizationPolicy core = mock(AuthorizationPolicy.class);
        var service = new PlacementService(jdbc, mock(CooperationService.class), mock(ProposalService.class),
            mock(ProposalConsentSummary.class), mock(StudentEligibilityPort.class), scope, core,
            mock(PlacementLifecyclePublisher.class), mock(PlacementReadPort.class), mock(OperationLedger.class),
            mock(AuditService.class), mock(DemandRepository.class), mock(DemandReferencePort.class),
            mock(StudentProfileSnapshotPort.class), mock(MatchingService.class), Clock.fixed(NOW, ZoneOffset.UTC));
        Authentication user = auth(U1);

        // filterTerm via reflection: school_org_id & enterprise_org_id, cooperation & demand match/mismatch
        Method filterTermM = PlacementService.class.getDeclaredMethod("filterTerm", String.class, String.class, String.class, String.class);
        filterTermM.setAccessible(true);
        when(jdbc.queryForList(eq("SELECT term_id FROM cooperations WHERE id=? AND school_org_id=?"), eq(String.class), eq(U3), eq(U2)))
            .thenReturn(List.of(U4));
        when(jdbc.queryForList(eq("SELECT JSON_UNQUOTE(JSON_EXTRACT(data_json,'$.termId')) FROM demands WHERE id=? AND school_org_id=? AND soft_deleted_at IS NULL"), eq(String.class), eq(U5), eq(U2)))
            .thenReturn(List.of(U4));
        assertEquals(U4, invokeUnwrap(filterTermM, service, "school_org_id", U2, U5, U3));

        when(jdbc.queryForList(eq("SELECT term_id FROM cooperations WHERE id=? AND enterprise_org_id=?"), eq(String.class), eq(U3), eq(U2)))
            .thenReturn(List.of(U4), List.of());
        when(jdbc.queryForList(eq("SELECT JSON_UNQUOTE(JSON_EXTRACT(data_json,'$.termId')) FROM demands WHERE id=? AND enterprise_org_id=? AND soft_deleted_at IS NULL"), eq(String.class), eq(U5), eq(U2)))
            .thenReturn(List.of(U4), List.of(U1));
        assertEquals(U4, invokeUnwrap(filterTermM, service, "enterprise_org_id", U2, U5, U3));
        assertThrows(OperationFailure.class, () -> invokeUnwrap(filterTermM, service, "enterprise_org_id", U2, U5, U3));
        assertThrows(OperationFailure.class, () -> invokeUnwrap(filterTermM, service, "enterprise_org_id", U2, null, U3));

        // queryPlacements via reflection (enterprise side & school side with empty and non-empty allowed terms)
        Method listM = PlacementService.class.getDeclaredMethod("queryPlacements", Authentication.class, String.class, String.class,
            String.class, String.class, String.class, String.class, String.class, String.class, int.class, int.class);
        listM.setAccessible(true);

        // Enterprise side
        when(jdbc.query(any(PreparedStatementCreator.class), any(RowMapper.class)))
            .thenReturn(List.of(0L), List.of());
        var entPage = (DemandModels.Page<?>) invokeUnwrap(listM, service, user, "enterprise_org_id", U2, null, null, null, null, null, null, 0, 10);
        assertEquals(0L, entPage.totalElements());

        // School side: allowedTerms empty (denied 403)
        when(jdbc.query(any(PreparedStatementCreator.class), any(RowMapper.class)))
            .thenReturn(List.of(U4));
        doThrow(new OperationFailure(403, "ACCESS_DENIED", "denied", null))
            .when(scope).require(eq(user), eq(U2), eq(U4), anyString());
        var emptySchoolPage = (DemandModels.Page<?>) invokeUnwrap(listM, service, user, "school_org_id", U2, null, null, null, null, null, null, 0, 10);
        assertEquals(0L, emptySchoolPage.totalElements());

        // School side: allowedTerms non-empty
        reset(scope);
        when(jdbc.query(any(PreparedStatementCreator.class), any(RowMapper.class)))
            .thenReturn(List.of(U4), List.of(0L), List.of());
        var okSchoolPage = (DemandModels.Page<?>) invokeUnwrap(listM, service, user, "school_org_id", U2, U4, U5, U3, "ACTIVE", U2, "query", 0, 10);
        assertEquals(0L, okSchoolPage.totalElements());

        // buildSummary via reflection
        Method summaryM = PlacementService.class.getDeclaredMethod("buildSummary", String.class);
        summaryM.setAccessible(true);
        when(jdbc.queryForObject(eq("SELECT cooperation_id FROM demands WHERE id=?"), eq(String.class), eq(U5)))
            .thenReturn(null, U3, U3);
        assertEquals(0, ((PlacementService.PlacementSummary) invokeUnwrap(summaryM, service, U5)).target());

        when(jdbc.queryForObject(contains("SELECT COUNT(*) FROM cooperations WHERE id=?"), eq(Integer.class), eq(U3), eq(U5)))
            .thenReturn(0, 1);
        assertEquals(0, ((PlacementService.PlacementSummary) invokeUnwrap(summaryM, service, U5)).target());

        when(jdbc.queryForList(contains("FROM cooperation_history s"), eq(Integer.class), eq(U3))).thenReturn(List.of(5));
        when(jdbc.queryForObject(contains("FROM placements p JOIN demands d"), eq(Integer.class), eq(U3), eq(U5))).thenReturn(2);
        when(jdbc.queryForObject(contains("FROM placements"), eq(Integer.class), eq(U3))).thenReturn(1);
        var summary = (PlacementService.PlacementSummary) invokeUnwrap(summaryM, service, U5);
        assertEquals(5, summary.target());
        assertEquals(2, summary.placed());
    }

    @Test
    @SuppressWarnings("unchecked")
    void cooperationServiceOpportunitiesListAndReadBranches() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        AuthorizationPolicy core = mock(AuthorizationPolicy.class);
        SchoolDelegationAccess scope = mock(SchoolDelegationAccess.class);
        StudentTermLinkService studentTerms = mock(StudentTermLinkService.class);
        var service = new CooperationService(jdbc, mock(DemandRepository.class), mock(DemandReferencePort.class),
            core, scope, mock(OperationLedger.class), mock(AuditService.class), studentTerms);
        Authentication user = auth(U1);

        var opp = new CooperationService.OpportunityView(U3, U3, U4, U2, U5, U1, "Ent", "Java Intern",
            List.of("SE"), new DemandModels.DateRange(LocalDate.of(2026, 6, 1), LocalDate.of(2026, 9, 1)),
            "Ben", "HCM", NOW, NOW.plusSeconds(86400), 1L);
        when(jdbc.queryForList(eq("SELECT school_org_id FROM terms WHERE id=?"), eq(String.class), eq(U1))).thenReturn(List.of(U2));
        when(core.holdOrganization(user, U2, Role.STUDENT, "student_profile:self:read")).thenReturn(true);
        when(studentTerms.linked(U1, U2, U1)).thenReturn(true);
        when(jdbc.query(contains("c.school_org_id=? AND c.term_id=?"), any(RowMapper.class), eq(U2), eq(U1), isNull(), isNull()))
            .thenReturn(List.of(opp));
        when(jdbc.query(contains("AND c.id=?"), any(RowMapper.class), eq(U3))).thenReturn(List.of(opp));

        assertEquals(1, service.opportunities(user, U1, "java", "SE", null, 0, 10).content().size());
        assertEquals(U3, service.opportunity(user, U3).cooperationId());

        // list() school=true & school=false + read() readOnly=true & false
        var dto = new CooperationService.CooperationDto(U3, U4, U2, U5, U1, "APPROVED", 1, 1L, NOW, null);
        when(core.hasOrganization(eq(user), eq(U5), eq(Role.ENTERPRISE), anyString())).thenReturn(true);
        when(core.holdOrganization(eq(user), eq(U5), eq(Role.ENTERPRISE), anyString())).thenReturn(true);
        when(jdbc.queryForList(contains("WHERE school_org_id=?"), eq(String.class), any(), any(), any(), any(), any(), any(), any()))
            .thenReturn(List.of(U3));
        when(jdbc.queryForList(contains("WHERE enterprise_org_id=?"), eq(String.class), any(), any(), any(), any(), any(), any(), any()))
            .thenReturn(List.of(U3));
        when(jdbc.queryForList(eq("SELECT demand_id FROM cooperations WHERE id=?"), eq(String.class), eq(U3))).thenReturn(List.of(U4));
        when(jdbc.query(eq("SELECT * FROM cooperations WHERE id=? FOR UPDATE"), any(RowMapper.class), eq(U3))).thenReturn(List.of(dto));
        when(jdbc.query(eq("SELECT * FROM cooperations WHERE id=?"), any(RowMapper.class), eq(U3))).thenReturn(List.of(dto));

        assertEquals(1, service.list(user, U2, true, U1, "APPROVED", 0, 10, null).content().size());
        TransactionSynchronizationManager.setCurrentTransactionReadOnly(true);
        try {
            assertEquals(1, service.list(user, U5, false, U1, "APPROVED", 0, 10, U2).content().size());
        } finally {
            TransactionSynchronizationManager.setCurrentTransactionReadOnly(false);
        }
    }

    @Test
    @SuppressWarnings("unchecked")
    void studentPreferenceServiceAndRosterProvisionBranches() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        AuthorizationPolicy authz = mock(AuthorizationPolicy.class);
        StudentTermScopePort termScope = mock(StudentTermScopePort.class);
        SchoolDelegationAccess schoolAccess = mock(SchoolDelegationAccess.class);
        SchoolRosterVisibilityAdapter roster = mock(SchoolRosterVisibilityAdapter.class);
        var pref = new StudentPreferenceService(jdbc, mock(StudentOpportunityPort.class), mock(MembershipRepository.class),
            authz, termScope, schoolAccess, roster, mock(OperationLedger.class), mock(AuditService.class));
        Authentication user = auth(U1);
        when(authz.isSelf(user, U1)).thenReturn(true);
        when(termScope.schoolOfLinkedTerm(U1, U3)).thenReturn(Optional.of(U2));
        when(authz.hasOrganization(user, U2, Role.STUDENT, "student:preference:self:manage")).thenReturn(true);
        when(jdbc.queryForObject(contains("FROM student_preferences"), eq(Long.class), any(), any(), any())).thenReturn(0L);
        when(jdbc.query(contains("FROM student_preferences"), any(RowMapper.class), any(), any(), any(), any(), any())).thenReturn(List.of());
        assertEquals(0L, pref.mine(user, U3, 0, 10).totalElements());

        when(jdbc.queryForObject(contains("FROM student_preferences"), eq(Long.class), any(), any(), any(), any())).thenReturn(0L);
        when(jdbc.query(contains("FROM student_preferences"), any(RowMapper.class), any(), any(), any(), any(), any(), any())).thenReturn(List.of());
        when(roster.identities(eq(user), eq(U2), eq(U3), anySet())).thenReturn(Map.of());
        assertEquals(0L, pref.schoolList(user, U2, U3, "SUBMITTED", 0, 10).totalElements());

        // StudentRosterProvisionService email validation branch
        var prov = new StudentRosterProvisionService(jdbc, mock(TermReferencePort.class), mock(AcademicCatalogService.class),
            mock(vn.utbridora.auth.contracts.onboarding.AccountProvisioningPort.class), schoolAccess);
        ActorContext actorCtx = mock(ActorContext.class);
        var badEmail = new StudentRosterProvisionPort.EnsureRoster(U2, "SV001", U3, "SE", "invalid-email", "Nguyen Van A", "K22", "C1", "v1", U4);
        assertThrows(OperationFailure.class, () -> prov.ensureRoster(actorCtx, badEmail));
    }

    private static Object invokeUnwrap(Method m, Object target, Object... args) throws Exception {
        try {
            return m.invoke(target, args);
        } catch (InvocationTargetException e) {
            if (e.getCause() instanceof RuntimeException re) throw re;
            throw e;
        }
    }
}
