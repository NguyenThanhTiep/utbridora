package vn.utbridora.auth.modules.internship.infrastructure;

import java.time.*;
import java.util.*;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.PreparedStatementCreator;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;
import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.authorization.*;
import vn.utbridora.auth.contracts.ActorContext;
import vn.utbridora.auth.contracts.placement.PlacementReadPort;
import vn.utbridora.auth.files.FileContracts;
import vn.utbridora.auth.files.FileResourcePolicy;
import vn.utbridora.auth.modules.cooperation.port.OrganizationSchoolVerificationPort;
import vn.utbridora.auth.modules.internship.api.EvaluationDtos.EvaluationState;
import vn.utbridora.auth.modules.internship.api.InternshipOperationsDtos.CalendarEvent;
import vn.utbridora.auth.modules.internship.application.GradeService;
import vn.utbridora.auth.modules.internship.application.SubmissionPorts;
import vn.utbridora.auth.modules.internship.domain.*;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.operations.OperationLedger;
import vn.utbridora.auth.security.AppPrincipal;
import vn.utbridora.auth.student.SchoolRosterVisibilityAdapter;
import vn.utbridora.auth.student.port.TermReferencePort;
import vn.utbridora.auth.user.Role;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class InternshipSqlUnitTest {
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

    @AfterEach
    void clearRequest() {
        RequestContextHolder.resetRequestAttributes();
    }

    @Test
    @SuppressWarnings("unchecked")
    void internshipOperationsServiceCalendarAllThreeBranchModes() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        OperationsAccess access = mock(OperationsAccess.class);
        var service = new InternshipOperationsService(jdbc, access, mock(CaseRuntime.class), mock(OperationLedger.class),
            mock(AuditService.class), mock(PlacementReadPort.class), mock(WorkspaceAuthority.class), mock(AuthorizationPolicy.class));
        Authentication user = auth(U1);
        Instant from = NOW;
        Instant until = NOW.plusSeconds(86400 * 7L);

        // 1) Student-only cases
        when(jdbc.queryForList("SELECT DISTINCT term_id FROM internship_cases ORDER BY term_id", String.class))
            .thenReturn(List.of(U2));
        var studentScope = new OperationsAccess.Scope(U3, U4, U2, null, null, U1);
        when(access.scope(user, UUID.fromString(U2), "calendar")).thenReturn(studentScope);
        when(access.caseIds(studentScope)).thenReturn(List.of(U5));
        when(jdbc.query(any(PreparedStatementCreator.class), any(RowMapper.class)))
            .thenReturn(List.of(1L), List.of(new CalendarEvent(UUID.fromString(U1), UUID.fromString(U2), "T1", NOW, "NEW")));
        var studentPage = service.calendar(user, from, until, null, 0, 10);
        assertEquals(1L, studentPage.totalElements());

        // 2) Staff-only cases
        var staffScope = new OperationsAccess.Scope(U3, U4, U2, null, null, null);
        when(access.scope(user, UUID.fromString(U2), "calendar")).thenReturn(staffScope);
        when(access.caseIds(staffScope)).thenReturn(List.of(U5));
        when(jdbc.query(any(PreparedStatementCreator.class), any(RowMapper.class)))
            .thenReturn(List.of(1L), List.of(new CalendarEvent(UUID.fromString(U1), null, "T2", NOW, null)));
        var staffPage = service.calendar(user, from, until, null, 0, 10);
        assertEquals(1L, staffPage.totalElements());

        // 3) Both student & staff cases across two terms
        when(jdbc.queryForList("SELECT DISTINCT term_id FROM internship_cases ORDER BY term_id", String.class))
            .thenReturn(List.of(U2, U3));
        var s2 = new OperationsAccess.Scope(U3, U4, U3, null, null, null);
        when(access.scope(user, UUID.fromString(U2), "calendar")).thenReturn(studentScope);
        when(access.scope(user, UUID.fromString(U3), "calendar")).thenReturn(s2);
        when(access.caseIds(studentScope)).thenReturn(List.of(U4));
        when(access.caseIds(s2)).thenReturn(List.of(U5));
        when(jdbc.query(any(PreparedStatementCreator.class), any(RowMapper.class)))
            .thenReturn(List.of(2L), List.of());
        var bothPage = service.calendar(user, from, until, null, 0, 10);
        assertEquals(2L, bothPage.totalElements());
    }

    @Test
    @SuppressWarnings("unchecked")
    void gradeServiceSchoolListAllFilterBranches() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        GradeAccess access = mock(GradeAccess.class);
        SchoolRosterVisibilityAdapter roster = mock(SchoolRosterVisibilityAdapter.class);
        var service = new GradeService(access, mock(JdbcEvaluationStore.class), jdbc, mock(OperationLedger.class),
            mock(AuditService.class), roster);
        Authentication user = auth(U1);
        UUID school = UUID.fromString(U2), term = UUID.fromString(U3), cohort = UUID.fromString(U4),
            caseId = UUID.fromString(U5), placementId = UUID.fromString(U1);

        when(jdbc.queryForList("SELECT school_org_id FROM terms WHERE id=?", String.class, term.toString()))
            .thenReturn(List.of(school.toString()));
        when(jdbc.queryForObject(startsWith("SELECT COUNT(*) FROM internship_evaluations"), eq(Long.class), any(Object[].class)))
            .thenReturn(0L);
        when(jdbc.query(startsWith("SELECT v.snapshot_json"), any(RowMapper.class), any(Object[].class)))
            .thenReturn(List.of());
        when(roster.identities(eq(user), eq(school.toString()), eq(term.toString()), anySet())).thenReturn(Map.of());

        // All null filters
        assertEquals(0L, service.schoolList(user, term, null, null, null, null, 0, 10).totalElements());

        // caseId + cohort + state non-null
        var ref = new CaseRuntime.CaseRef(caseId, placementId, UUID.fromString(U1), school, UUID.fromString(U4), term,
            "IN_PROGRESS", 1L);
        when(access.caseRef(caseId)).thenReturn(ref);
        when(jdbc.queryForObject(contains("FROM internship_cohorts"), eq(Long.class), eq(cohort.toString()), eq(school.toString()), eq(term.toString())))
            .thenReturn(1L);
        assertEquals(0L, service.schoolList(user, term, cohort, EvaluationState.PUBLISHED, caseId, placementId, 0, 10).totalElements());

        // placementId without caseId
        when(jdbc.queryForObject(contains("FROM internship_cases WHERE placement_id=?"), eq(Long.class), eq(placementId.toString()), eq(school.toString()), eq(term.toString())))
            .thenReturn(1L);
        assertEquals(0L, service.schoolList(user, term, null, null, null, placementId, 0, 10).totalElements());
    }

    @Test
    @SuppressWarnings("unchecked")
    void placementIntakeServiceCandidatesAndAssignmentManagementReadService() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        JdbcWorkspaceSession session = mock(JdbcWorkspaceSession.class);
        WorkspaceAuthority authority = mock(WorkspaceAuthority.class);
        var intake = new PlacementIntakeService(jdbc, session, authority, mock(PlacementReadPort.class), mock(OperationLedger.class));
        Authentication user = auth(U1);
        UUID cohortId = UUID.fromString(U2);
        var wsScope = new WorkspaceScope(UUID.fromString(U3), UUID.fromString(U4), UUID.fromString(U5));
        var cohort = new Cohort(cohortId, wsScope, "C1", "Cohort 1", 1L);
        when(session.cohort(cohortId)).thenReturn(cohort);
        when(jdbc.queryForObject(startsWith("SELECT COUNT(*)"), eq(Long.class), any(Object[].class))).thenReturn(1L);
        when(jdbc.query(startsWith("SELECT i.placement_id"), any(RowMapper.class), any(Object[].class)))
            .thenReturn(List.of());

        var page = intake.candidates(user, cohortId, 1L, "A", 0, 10);
        assertEquals(1L, page.totalElements());
        assertThrows(OperationFailure.class, () -> intake.candidates(user, cohortId, 1L, null, 0, 10));

        // AssignmentManagementReadService
        JdbcTemplate jdbc2 = mock(JdbcTemplate.class);
        AuthorizationPolicy core = mock(AuthorizationPolicy.class);
        SchoolDelegationAccess delegations = mock(SchoolDelegationAccess.class);
        TermReferencePort terms = mock(TermReferencePort.class);
        OrganizationSchoolVerificationPort verif = mock(OrganizationSchoolVerificationPort.class);
        EnterpriseMemberReferencePort members = mock(EnterpriseMemberReferencePort.class);
        var readSvc = new AssignmentManagementReadService(jdbc2, authority, core, delegations, terms, verif, members);

        var termRef = new TermReferencePort.TermReference(U5, "HK1", U4, LocalDate.of(2026, 1, 1), LocalDate.of(2026, 12, 31), TermReferencePort.Status.ACTIVE, 1L);
        when(terms.findById(U5)).thenReturn(Optional.of(termRef));
        when(core.hasOrganization(user, U3, Role.ENTERPRISE, "t3:hr:manage")).thenReturn(true);
        var coordAssignment = new WorkspaceAuthority.Assignment(U1, "COORDINATOR", U1,
            new WorkspaceAuthority.Scope(U4, U3, U5, null, null), true, NOW.minusSeconds(3600), NOW.plusSeconds(3600), 1L, U2, U2);
        when(authority.selected(user)).thenReturn(coordAssignment);

        MockHttpServletRequest req = new MockHttpServletRequest();
        req.addHeader("X-Context-Assignment-Id", U1);
        RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(req));

        when(jdbc2.queryForObject(startsWith("SELECT COUNT(*)"), eq(Long.class), any(Object[].class))).thenReturn(0L);
        when(jdbc2.query(startsWith("SELECT u.id,u.display_name"), any(RowMapper.class), any(Object[].class))).thenReturn(List.of());
        when(jdbc2.query(startsWith("SELECT * FROM internship_context_assignments"), any(RowMapper.class), any(Object[].class))).thenReturn(List.of());
        when(jdbc2.query(startsWith("SELECT g.id,g.code"), any(RowMapper.class), any(), any(), any(), any(), any())).thenReturn(List.of());
        when(jdbc2.query(startsWith("SELECT c.id,cc.group_id"), any(RowMapper.class), any(), any(), any(), any(), any(), any(), any())).thenReturn(List.of());
        when(members.names(eq(U3), anyList())).thenReturn(Map.of());

        assertEquals(0L, readSvc.candidates(user, U4, U3, U5, "bob", 0, 10).totalElements());
        assertEquals(0L, readSvc.assignments(user, U4, U3, U5, true, 0, 10).totalElements());
        assertEquals(0L, readSvc.assignments(user, U4, U3, U5, false, 0, 10).totalElements());
        assertEquals(0L, readSvc.groups(user, U4, U3, U5, 0, 10).totalElements());
        assertEquals(0L, readSvc.cases(user, U4, U3, U5, null, 0, 10).totalElements());
    }

    @Test
    @SuppressWarnings("unchecked")
    void taskAssignmentFilePolicyAllFallbackBranches() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        AuthorizationPolicy core = mock(AuthorizationPolicy.class);
        WorkspaceRuntime runtime = mock(WorkspaceRuntime.class);
        CaseRuntime cases = mock(CaseRuntime.class);
        JdbcWorkspaceSession session = mock(JdbcWorkspaceSession.class);
        ObjectProvider<JdbcSubmissionSession> subProvider = mock(ObjectProvider.class);
        ObjectProvider<WorkspaceAuthority> authProvider = mock(ObjectProvider.class);
        var policy = new TaskAssignmentFilePolicy(jdbc, core, runtime, cases, session, subProvider, authProvider);

        ActorContext actor = mock(ActorContext.class);
        when(actor.actorId()).thenReturn(U1);
        when(actor.authentication()).thenReturn(auth(U1));
        var resource = new FileContracts.ResourceRef(FileContracts.ResourceType.TASK_ASSIGNMENT, U2);
        when(jdbc.query(contains("FROM internship_task_assignments a"), any(RowMapper.class), eq(U2), eq(U1)))
            .thenReturn(List.of());

        // UPLOAD when row==null -> deny
        assertFalse(policy.check(actor, resource, FileContracts.FilePurpose.EVIDENCE, FileContracts.Action.UPLOAD, NOW).authorization().allowed());

        // READ when sub==null -> deny
        when(subProvider.getIfAvailable()).thenReturn(null);
        when(authProvider.getIfAvailable()).thenReturn(mock(WorkspaceAuthority.class));
        assertFalse(policy.check(actor, resource, FileContracts.FilePurpose.EVIDENCE, FileContracts.Action.DOWNLOAD, NOW).authorization().allowed());

        // READ when authBean==null -> deny
        JdbcSubmissionSession subSession = mock(JdbcSubmissionSession.class);
        when(subProvider.getIfAvailable()).thenReturn(subSession);
        when(authProvider.getIfAvailable()).thenReturn(null);
        assertFalse(policy.check(actor, resource, FileContracts.FilePurpose.EVIDENCE, FileContracts.Action.DOWNLOAD, NOW).authorization().allowed());

        // READ when context==null -> deny
        WorkspaceAuthority wsAuth = mock(WorkspaceAuthority.class);
        when(authProvider.getIfAvailable()).thenReturn(wsAuth);
        when(subSession.assignment(UUID.fromString(U2))).thenReturn(null);
        assertFalse(policy.check(actor, resource, FileContracts.FilePurpose.EVIDENCE, FileContracts.Action.DOWNLOAD, NOW).authorization().allowed());
    }
}
