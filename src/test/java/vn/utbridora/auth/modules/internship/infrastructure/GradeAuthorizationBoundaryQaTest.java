package vn.utbridora.auth.modules.internship.infrastructure;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;

import vn.utbridora.auth.authorization.AuthorizationPolicy;
import vn.utbridora.auth.authorization.SchoolDelegationAccess;
import vn.utbridora.auth.contracts.placement.PlacementReadPort;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.security.AppPrincipal;
import vn.utbridora.auth.user.Role;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class GradeAuthorizationBoundaryQaTest {

    private static final UUID CASE = id(1);
    private static final UUID PLACEMENT = id(2);
    private static final UUID STUDENT = id(3);
    private static final UUID SCHOOL = id(4);
    private static final UUID ENTERPRISE = id(5);
    private static final UUID TERM = id(6);
    private static final UUID GROUP = id(7);
    private static final UUID STAFF = id(8);
    private static final UUID HR_USER = id(9);
    private static final UUID OTHER_STUDENT = id(10);
    private static final UUID MENTOR = id(11);

    private static final String READ = "t3:workspace:read";

    private static final String TERM_COUNT_SQL =
        "SELECT COUNT(*) FROM terms WHERE id=? AND school_org_id=?";

    private static final String GROUP_CASE_SQL =
        "SELECT case_id FROM internship_cohort_cases WHERE case_id=? AND group_id=? FOR SHARE";

    private final AuthorizationPolicy core =
        mock(AuthorizationPolicy.class);

    private final SchoolDelegationAccess delegations =
        mock(SchoolDelegationAccess.class);

    private final WorkspaceAuthority authority =
        mock(WorkspaceAuthority.class);

    private final CaseRuntime cases =
        mock(CaseRuntime.class);

    private final PlacementReadPort placements =
        mock(PlacementReadPort.class);

    private final JdbcTemplate jdbc =
        mock(JdbcTemplate.class);

    private final GradeAccess access =
        new GradeAccess(
            core, delegations, authority,
            cases, placements, jdbc
        );

    private final CaseRuntime.CaseRef internship =
        new CaseRuntime.CaseRef(
            CASE, PLACEMENT, STUDENT,
            SCHOOL, ENTERPRISE, TERM,
            "IN_PROGRESS", 1L
        );

    // TC01 - Positive
    @Test
    void authorizedSchoolStaffCanAccessExactCase() {
        var actor = auth(STAFF);

        when(cases.read(CASE)).thenReturn(internship);

        allowSchoolPermission(actor);

        when(jdbc.queryForObject(
            TERM_COUNT_SQL,
            Long.class,
            TERM.toString(),
            SCHOOL.toString()
        )).thenReturn(1L);

        assertEquals(
            internship,
            access.schoolCase(actor, CASE)
        );

        verify(cases).read(CASE);

        verify(delegations).require(
            actor,
            SCHOOL.toString(),
            TERM.toString(),
            GradeAccess.PUBLISH
        );

        verify(jdbc).queryForObject(
            TERM_COUNT_SQL,
            Long.class,
            TERM.toString(),
            SCHOOL.toString()
        );

        verifyNoInteractions(authority, placements);
    }

    // TC02 - Positive
    @Test
    void studentCanAccessOwnCaseWithReadPermission() {
        var actor = auth(STUDENT);

        when(cases.read(CASE)).thenReturn(internship);

        when(core.holdOrganization(
            actor,
            SCHOOL.toString(),
            Role.STUDENT,
            READ
        )).thenReturn(true);

        assertEquals(
            internship,
            access.student(actor, CASE)
        );

        verify(cases).read(CASE);

        verify(core).holdOrganization(
            actor,
            SCHOOL.toString(),
            Role.STUDENT,
            READ
        );

        verifyNoInteractions(
            authority, delegations, placements, jdbc
        );
    }

    // TC03 - Positive
    @Test
    void authorizedHrCanAccessCaseInAssignedGroup() {
        var actor = auth(HR_USER);

        allowHrPermission(actor);

        when(authority.selectedGradeHr(actor))
            .thenReturn(selected("HR", HR_USER, GROUP));

        when(cases.read(CASE)).thenReturn(internship);

        when(jdbc.queryForList(
            GROUP_CASE_SQL,
            String.class,
            CASE.toString(),
            GROUP.toString()
        )).thenReturn(List.of(CASE.toString()));

        assertDoesNotThrow(
            () -> access.hr(actor, ENTERPRISE, TERM, CASE)
        );

        verify(authority).selectedGradeHr(actor);

        verify(cases).read(CASE);

        verify(jdbc).queryForList(
            GROUP_CASE_SQL,
            String.class,
            CASE.toString(),
            GROUP.toString()
        );

        verifyNoInteractions(delegations, placements);
    }

    // TC04 - Negative
    @Test
    void schoolStaffWithoutPublishPermissionIsDenied() {
        var actor = auth(STAFF);

        when(cases.read(CASE)).thenReturn(internship);

        assertFailure(
            404,
            "RESOURCE_NOT_FOUND",
            () -> access.schoolCase(actor, CASE)
        );

        verify(core).holdOrganization(
            actor,
            SCHOOL.toString(),
            Role.SCHOOL_STAFF,
            GradeAccess.PUBLISH
        );

        verifyNoInteractions(
            delegations, authority, placements, jdbc
        );
    }

    // TC05 - Negative
    @Test
    void schoolStaffCannotAccessTermOutsideSchoolScope() {
        var actor = auth(STAFF);

        when(cases.read(CASE)).thenReturn(internship);

        allowSchoolPermission(actor);

        when(jdbc.queryForObject(
            TERM_COUNT_SQL,
            Long.class,
            TERM.toString(),
            SCHOOL.toString()
        )).thenReturn(0L);

        assertFailure(
            404,
            "RESOURCE_NOT_FOUND",
            () -> access.schoolCase(actor, CASE)
        );

        verify(delegations).require(
            actor,
            SCHOOL.toString(),
            TERM.toString(),
            GradeAccess.PUBLISH
        );

        verify(jdbc).queryForObject(
            TERM_COUNT_SQL,
            Long.class,
            TERM.toString(),
            SCHOOL.toString()
        );

        verifyNoInteractions(authority, placements);
    }

    // TC06 - Negative
    @Test
    void studentCannotAccessAnotherStudentsCase() {
        var actor = auth(OTHER_STUDENT);

        when(cases.read(CASE)).thenReturn(internship);

        assertFailure(
            404,
            "RESOURCE_NOT_FOUND",
            () -> access.student(actor, CASE)
        );

        verify(cases).read(CASE);

        verifyNoInteractions(
            core, authority, delegations, placements, jdbc
        );
    }

    // TC07 - Negative
    @Test
    void nonHrAssignmentCannotManageGradeVisibility() {
        var actor = auth(MENTOR);

        allowHrPermission(actor);

        when(authority.selectedGradeHr(actor))
            .thenReturn(selected("MENTOR", MENTOR, GROUP));

        assertFailure(
            403,
            "ACCESS_DENIED",
            () -> access.hr(actor, ENTERPRISE, TERM, CASE)
        );

        verify(authority).selectedGradeHr(actor);

        verifyNoInteractions(
            cases, delegations, placements, jdbc
        );
    }

    // TC08 - Negative
    @Test
    void hrCannotAccessCaseOutsideAssignedGroup() {
        var actor = auth(HR_USER);

        allowHrPermission(actor);

        when(authority.selectedGradeHr(actor))
            .thenReturn(selected("HR", HR_USER, GROUP));

        when(cases.read(CASE)).thenReturn(internship);

        when(jdbc.queryForList(
            GROUP_CASE_SQL,
            String.class,
            CASE.toString(),
            GROUP.toString()
        )).thenReturn(List.of());

        assertFailure(
            404,
            "RESOURCE_NOT_FOUND",
            () -> access.hr(actor, ENTERPRISE, TERM, CASE)
        );

        verify(authority).selectedGradeHr(actor);

        verify(cases).read(CASE);

        verify(jdbc).queryForList(
            GROUP_CASE_SQL,
            String.class,
            CASE.toString(),
            GROUP.toString()
        );

        verifyNoInteractions(delegations, placements);
    }

    private void allowSchoolPermission(Authentication actor) {
        when(core.holdOrganization(
            actor,
            SCHOOL.toString(),
            Role.SCHOOL_STAFF,
            GradeAccess.PUBLISH
        )).thenReturn(true);
    }

    private void allowHrPermission(Authentication actor) {
        when(core.holdOrganization(
            actor,
            ENTERPRISE.toString(),
            Role.ENTERPRISE,
            GradeAccess.HR
        )).thenReturn(true);
    }

    private static WorkspaceAuthority.Assignment selected(
        String kind,
        UUID user,
        UUID group
    ) {
        return new WorkspaceAuthority.Assignment(
            id(100).toString(),
            kind,
            user.toString(),
            new WorkspaceAuthority.Scope(
                SCHOOL.toString(),
                ENTERPRISE.toString(),
                TERM.toString(),
                group == null ? null : group.toString(),
                null
            ),
            true,
            Instant.parse("2026-12-01T00:00:00Z"),
            Instant.parse("2030-01-01T00:00:00Z"),
            1L,
            STAFF.toString(),
            "QA02-BE38"
        );
    }

    private static Authentication auth(UUID user) {
        return UsernamePasswordAuthenticationToken.authenticated(
            new AppPrincipal(
                user.toString(),
                "synthetic@example.test",
                null,
                1,
                List.of()
            ),
            null,
            List.of()
        );
    }

    private static UUID id(long value) {
        return new UUID(0, value);
    }

    private static void assertFailure(
        int status,
        String code,
        Executable operation
    ) {
        var failure = assertThrows(
            OperationFailure.class,
            operation
        );

        assertEquals(status, failure.status);
        assertEquals(code, failure.code);
    }
}
