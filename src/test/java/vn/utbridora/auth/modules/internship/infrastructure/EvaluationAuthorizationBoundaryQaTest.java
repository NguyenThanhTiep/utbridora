package vn.utbridora.auth.modules.internship.infrastructure;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;

import vn.utbridora.auth.authorization.AuthorizationPolicy;
import vn.utbridora.auth.authorization.SchoolDelegationAccess;
import vn.utbridora.auth.contracts.placement.PlacementReadPort;
import vn.utbridora.auth.modules.internship.domain.WorkspaceScope;
import vn.utbridora.auth.modules.internship.domain.WorkspaceRuleException;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.security.AppPrincipal;
import vn.utbridora.auth.student.port.TermReferencePort;
import vn.utbridora.auth.user.Role;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static vn.utbridora.auth.modules.internship.domain.WorkspaceRuleException.Kind.SCOPE_MISMATCH;

class EvaluationAuthorizationBoundaryQaTest {

    private static final UUID CASE = id(1);
    private static final UUID PLACEMENT = id(2);
    private static final UUID STUDENT = id(3);
    private static final UUID SCHOOL = id(4);
    private static final UUID ENTERPRISE = id(5);
    private static final UUID TERM = id(6);
    private static final UUID GROUP = id(7);
    private static final UUID MENTOR = id(8);
    private static final UUID STAFF = id(9);

    private static final Instant NOW =
        Instant.parse("2026-12-01T00:00:00Z");

    private static final String READ = "t3:workspace:read";

    private static final String EVALUATE =
        "internship:enterprise:evaluate";

    private static final String CASE_COUNT_SQL =
        "SELECT COUNT(*) FROM internship_cases WHERE student_user_id=? AND school_org_id=? AND term_id=?";

    private final AuthorizationPolicy core =
        mock(AuthorizationPolicy.class);

    private final WorkspaceAuthority authority =
        mock(WorkspaceAuthority.class);

    private final CaseRuntime cases =
        mock(CaseRuntime.class);

    private final PlacementReadPort placements =
        mock(PlacementReadPort.class);

    private final TermReferencePort terms =
        mock(TermReferencePort.class);

    private final SchoolDelegationAccess delegations =
        mock(SchoolDelegationAccess.class);

    private final JdbcTemplate jdbc =
        mock(JdbcTemplate.class);

    private final EvaluationAccess access =
        new EvaluationAccess(
            core, authority, cases, placements,
            terms, delegations, jdbc
        );

    private final CaseRuntime.CaseRef internship =
        new CaseRuntime.CaseRef(
            CASE, PLACEMENT, STUDENT,
            SCHOOL, ENTERPRISE, TERM,
            "IN_PROGRESS", 1L
        );

    private final WorkspaceScope scope =
        new WorkspaceScope(ENTERPRISE, SCHOOL, TERM);

    @Test
    void authorizedMentorCanAccessExactInternshipCase() {
        var actor = auth(MENTOR);

        allowEvaluationPermission(actor);

        when(authority.selected(actor))
            .thenReturn(selected("MENTOR", GROUP));

        assertEquals(internship, access.mentor(actor, CASE));

        verify(authority).requireMentor(
            actor, scope, GROUP, CASE
        );

        verifyNoInteractions(placements, terms, delegations, jdbc);
    }

    @Test
    void schoolStaffWithDelegatedReadCanAccessTemplateSchool() {
        var actor = auth(STAFF);

        allowTermLookup(actor, STAFF);

        when(core.holdOrganization(
            actor, SCHOOL.toString(), Role.SCHOOL_STAFF, READ
        )).thenReturn(true);

        assertEquals(SCHOOL, access.templateSchool(actor, TERM));

        verify(delegations).require(
            actor, SCHOOL.toString(), TERM.toString(), READ
        );

        verifyNoInteractions(authority, cases, placements, jdbc);
    }

    @Test
    void studentWithMatchingInternshipCaseCanReadTemplateSchool() {
        var actor = auth(STUDENT);

        allowTermLookup(actor, STUDENT);

        when(core.holdOrganization(
            actor, SCHOOL.toString(), Role.STUDENT, READ
        )).thenReturn(true);

        when(jdbc.queryForObject(
            CASE_COUNT_SQL,
            Long.class,
            STUDENT.toString(),
            SCHOOL.toString(),
            TERM.toString()
        )).thenReturn(1L);

        assertEquals(SCHOOL, access.templateSchool(actor, TERM));

        verify(jdbc).queryForObject(
            CASE_COUNT_SQL,
            Long.class,
            STUDENT.toString(),
            SCHOOL.toString(),
            TERM.toString()
        );

        verifyNoInteractions(authority, delegations, placements);
    }

    @Test
    void missingEvaluationPermissionStopsBeforeBusinessAuthority() {
        var actor = auth(MENTOR);

        when(core.isSelf(
            actor, MENTOR.toString()
        )).thenReturn(true);

        when(cases.read(CASE)).thenReturn(internship);

        failure(404, "RESOURCE_NOT_FOUND",
            () -> access.mentor(actor, CASE));

        verify(core).holdOrganization(
            actor,
            ENTERPRISE.toString(),
            Role.ENTERPRISE,
            EVALUATE
        );

        verifyNoInteractions(authority, placements, jdbc);
    }

    @Test
    void nonMentorCannotEvaluateEvenWithOrganizationPermission() {
        var actor = auth(MENTOR);

        allowEvaluationPermission(actor);

        when(authority.selected(actor))
            .thenReturn(selected("HR", GROUP));

        failure(403, "ACCESS_DENIED",
            () -> access.mentor(actor, CASE));

        verify(authority, never()).requireMentor(
            any(), any(), any(), any()
        );
    }

    @Test
    void mentorWithoutGroupCannotEvaluateInternshipCase() {
        var actor = auth(MENTOR);

        allowEvaluationPermission(actor);

        when(authority.selected(actor))
            .thenReturn(selected("MENTOR", null));

        failure(403, "ACCESS_DENIED",
            () -> access.mentor(actor, CASE));

        verify(authority, never()).requireMentor(
            any(), any(), any(), any()
        );
    }

    @Test
    void studentWithoutMatchingCaseCannotAccessTemplateSchool() {
        var actor = auth(STUDENT);

        allowTermLookup(actor, STUDENT);

        when(core.holdOrganization(
            actor, SCHOOL.toString(), Role.STUDENT, READ
        )).thenReturn(true);

        when(jdbc.queryForObject(
            CASE_COUNT_SQL,
            Long.class,
            STUDENT.toString(),
            SCHOOL.toString(),
            TERM.toString()
        )).thenReturn(0L);

        failure(404, "RESOURCE_NOT_FOUND",
            () -> access.templateSchool(actor, TERM));

        verifyNoInteractions(authority, delegations, placements);
    }

    @Test
    void mentorScopeMismatchIsMappedToResourceNotFound() {
        var actor = auth(MENTOR);

        allowEvaluationPermission(actor);

        when(authority.selected(actor))
            .thenReturn(selected("MENTOR", GROUP));

        doThrow(new WorkspaceRuleException(SCOPE_MISMATCH))
            .when(authority).requireMentor(
                actor, scope, GROUP, CASE
            );

        failure(404, "RESOURCE_NOT_FOUND",
            () -> access.mentor(actor, CASE));

        verify(authority).requireMentor(
            actor, scope, GROUP, CASE
        );
    }

    private void allowEvaluationPermission(Authentication actor) {
        when(core.isSelf(
            actor, MENTOR.toString()
        )).thenReturn(true);

        when(cases.read(CASE)).thenReturn(internship);

        when(core.holdOrganization(
            actor,
            ENTERPRISE.toString(),
            Role.ENTERPRISE,
            EVALUATE
        )).thenReturn(true);
    }

    private void allowTermLookup(
            Authentication actor, UUID userId) {

        when(core.isSelf(
            actor, userId.toString()
        )).thenReturn(true);

        var term = new TermReferencePort.TermReference(
            TERM.toString(),
            "TERM-01",
            SCHOOL.toString(),
            LocalDate.of(2026, 11, 1),
            LocalDate.of(2027, 2, 28),
            TermReferencePort.Status.ACTIVE,
            1L
        );

        when(terms.findById(TERM.toString()))
            .thenReturn(Optional.of(term));
    }

    private static WorkspaceAuthority.Assignment selected(
            String kind, UUID groupId) {

        var selectedScope = new WorkspaceAuthority.Scope(
            SCHOOL.toString(),
            ENTERPRISE.toString(),
            TERM.toString(),
            groupId == null ? null : groupId.toString(),
            CASE.toString()
        );

        return new WorkspaceAuthority.Assignment(
            id(80).toString(),
            kind,
            MENTOR.toString(),
            selectedScope,
            true,
            NOW.minusSeconds(60),
            NOW.plusSeconds(60),
            1L,
            id(81).toString(),
            "SYNTHETIC"
        );
    }

    private static Authentication auth(UUID userId) {
        return UsernamePasswordAuthenticationToken.authenticated(
            new AppPrincipal(
                userId.toString(),
                "synthetic@example.test",
                null,
                1,
                List.of()
            ),
            null,
            List.of()
        );
    }

    private static UUID id(int value) {
        return new UUID(0, value);
    }

    private static void failure(
            int status, String code, Runnable action) {

        var error = assertThrows(
            OperationFailure.class, action::run
        );

        assertEquals(status, error.status);
        assertEquals(code, error.code);
    }
}
