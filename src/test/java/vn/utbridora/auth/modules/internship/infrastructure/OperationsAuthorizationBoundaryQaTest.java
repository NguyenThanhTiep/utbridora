package vn.utbridora.auth.modules.internship.infrastructure;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

import vn.utbridora.auth.authorization.AuthorizationPolicy;
import vn.utbridora.auth.authorization.SchoolDelegationAccess;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.security.AppPrincipal;
import vn.utbridora.auth.student.port.TermReferencePort;
import vn.utbridora.auth.user.Role;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static vn.utbridora.auth.operations.WorkflowValues.failure;

class OperationsAuthorizationBoundaryQaTest {

    private static final UUID CASE = id(1);
    private static final UUID PLACEMENT = id(2);
    private static final UUID STUDENT = id(3);
    private static final UUID SCHOOL = id(4);
    private static final UUID ENTERPRISE = id(5);
    private static final UUID TERM = id(6);
    private static final UUID GROUP = id(7);
    private static final UUID STAFF = id(8);
    private static final UUID HR = id(9);
    private static final UUID MENTOR = id(10);
    private static final UUID OTHER_TERM = id(11);

    private static final String READ =
        "t3:workspace:read";

    private static final String MANAGE =
        "t3:coordination:manage";

    private static final String GROUP_COUNT_SQL =
        "SELECT COUNT(*) FROM internship_cohort_cases WHERE case_id=? AND group_id=?";

    private final AuthorizationPolicy core =
        mock(AuthorizationPolicy.class);

    private final SchoolDelegationAccess delegates =
        mock(SchoolDelegationAccess.class);

    private final WorkspaceAuthority authority =
        mock(WorkspaceAuthority.class);

    private final CaseRuntime cases =
        mock(CaseRuntime.class);

    private final TermReferencePort terms =
        mock(TermReferencePort.class);

    private final JdbcTemplate jdbc =
        mock(JdbcTemplate.class);

    private final OperationsAccess access =
        new OperationsAccess(
            core, delegates, authority,
            cases, terms, jdbc
        );

    private final CaseRuntime.CaseRef internship =
        new CaseRuntime.CaseRef(
            CASE, PLACEMENT, STUDENT,
            SCHOOL, ENTERPRISE, TERM,
            "IN_PROGRESS", 1L
        );

    @BeforeEach
    void clearRequestContextBeforeTest() {
        RequestContextHolder.resetRequestAttributes();
    }

    @AfterEach
    void clearRequestContextAfterTest() {
        RequestContextHolder.resetRequestAttributes();
    }

    // TC01 - Positive
    @Test
    void delegatedSchoolStaffReceivesExactTermScope() {
        var actor = auth(STAFF);

        allowTerm();

        when(core.holdOrganization(
            actor,
            SCHOOL.toString(),
            Role.SCHOOL_STAFF,
            READ
        )).thenReturn(true);

        var result = access.scope(actor, TERM, "school");

        assertEquals(
            new OperationsAccess.Scope(
                SCHOOL.toString(),
                null,
                TERM.toString(),
                null,
                null,
                null
            ),
            result
        );

        verify(delegates).require(
            actor,
            SCHOOL.toString(),
            TERM.toString(),
            READ
        );

        verify(core).holdOrganization(
            actor,
            SCHOOL.toString(),
            Role.SCHOOL_STAFF,
            READ
        );

        verifyNoInteractions(authority, cases, jdbc);
    }

    // TC02 - Positive
    @Test
    void studentCalendarIsRestrictedToOwnIdentity() {
        var actor = auth(STUDENT);

        allowTerm();

        when(core.holdOrganization(
            actor,
            SCHOOL.toString(),
            Role.STUDENT,
            READ
        )).thenReturn(true);

        var result = access.scope(actor, TERM, "calendar");

        assertEquals(
            new OperationsAccess.Scope(
                SCHOOL.toString(),
                null,
                TERM.toString(),
                null,
                null,
                STUDENT.toString()
            ),
            result
        );

        verify(core).holdOrganization(
            actor,
            SCHOOL.toString(),
            Role.STUDENT,
            READ
        );

        verifyNoInteractions(
            authority, cases, delegates, jdbc
        );
    }

    // TC03 - Positive
    @Test
    void hrCanCoordinateCaseInsideAssignedGroup() {
        var actor = auth(HR);

        allowCoordination(actor);

        when(authority.selectedGradeHr(actor))
            .thenReturn(selected(
                "HR", HR, TERM, GROUP, CASE
            ));

        when(jdbc.queryForObject(
            GROUP_COUNT_SQL,
            Integer.class,
            CASE.toString(),
            GROUP.toString()
        )).thenReturn(1);

        assertDoesNotThrow(
            () -> access.coordinationWriter(
                actor, internship
            )
        );

        verify(core).holdOrganization(
            actor,
            ENTERPRISE.toString(),
            Role.ENTERPRISE,
            MANAGE
        );

        verify(authority).selectedGradeHr(actor);

        verify(jdbc).queryForObject(
            GROUP_COUNT_SQL,
            Integer.class,
            CASE.toString(),
            GROUP.toString()
        );

        verifyNoInteractions(delegates, cases, terms);
    }

    // TC04 - Negative
    @Test
    void missingTermIsRejectedBeforeAuthorization() {
        var actor = auth(STAFF);

        when(terms.findById(TERM.toString()))
            .thenReturn(Optional.empty());

        assertFailure(
            404,
            "RESOURCE_NOT_FOUND",
            () -> access.scope(actor, TERM, "school")
        );

        verify(terms).findById(TERM.toString());

        verifyNoInteractions(
            core, delegates, authority, cases, jdbc
        );
    }

    // TC05 - Negative
    @Test
    void selectedCalendarAssignmentCannotCrossTermScope() {
        var actor = auth(HR);

        allowTerm();

        var attributes = mock(
            ServletRequestAttributes.class,
            RETURNS_DEEP_STUBS
        );

        when(attributes.getRequest().getHeader(
            "X-Context-Assignment-Id"
        )).thenReturn(id(100).toString());

        RequestContextHolder.setRequestAttributes(
            attributes
        );

        when(authority.selectedGradeHr(actor))
            .thenReturn(selected(
                "HR", HR, OTHER_TERM, GROUP, null
            ));

        assertFailure(
            404,
            "RESOURCE_NOT_FOUND",
            () -> access.scope(actor, TERM, "calendar")
        );

        verify(authority).selectedGradeHr(actor);

        verifyNoInteractions(
            core, delegates, cases, jdbc
        );
    }

    // TC06 - Negative
    @Test
    void mentorCannotUseHrCoordinationPermission() {
        var actor = auth(MENTOR);

        allowCoordination(actor);

        when(authority.selectedGradeHr(actor))
            .thenReturn(selected(
                "MENTOR", MENTOR, TERM, GROUP, CASE
            ));

        assertFailure(
            404,
            "RESOURCE_NOT_FOUND",
            () -> access.coordinationWriter(
                actor, internship
            )
        );

        verify(core).holdOrganization(
            actor,
            ENTERPRISE.toString(),
            Role.ENTERPRISE,
            MANAGE
        );

        verify(authority).selectedGradeHr(actor);

        verifyNoInteractions(
            jdbc, delegates, cases, terms
        );
    }

    // TC07 - Negative
    @Test
    void enterpriseReadDeniesCaseOutsideAssignedGroup() {
        var actor = auth(HR);

        when(authority.selectedGradeHr(actor))
            .thenReturn(selected(
                "HR", HR, TERM, GROUP, null
            ));

        when(jdbc.queryForObject(
            GROUP_COUNT_SQL,
            Integer.class,
            CASE.toString(),
            GROUP.toString()
        )).thenReturn(0);

        assertFalse(
            access.canReadEnterpriseCase(
                actor, internship
            )
        );

        verify(authority).selectedGradeHr(actor);

        verify(jdbc).queryForObject(
            GROUP_COUNT_SQL,
            Integer.class,
            CASE.toString(),
            GROUP.toString()
        );

        verifyNoInteractions(
            core, delegates, cases, terms
        );
    }

    // TC08 - Negative
    @Test
    void enterpriseReadDoesNotHideDependencyFailure() {
        var actor = auth(HR);

        var unavailable = failure(
            503,
            "DEPENDENCY_UNAVAILABLE"
        );

        when(authority.selectedGradeHr(actor))
            .thenThrow(unavailable);

        var actual = assertThrows(
            OperationFailure.class,
            () -> access.canReadEnterpriseCase(
                actor, internship
            )
        );

        assertSame(unavailable, actual);
        assertEquals(503, actual.status);
        assertEquals(
            "DEPENDENCY_UNAVAILABLE",
            actual.code
        );

        verify(authority).selectedGradeHr(actor);

        verifyNoInteractions(
            core, delegates, cases, terms, jdbc
        );
    }

    private void allowTerm() {
        when(terms.findById(TERM.toString()))
            .thenReturn(Optional.of(
                new TermReferencePort.TermReference(
                    TERM.toString(),
                    "QA02-TERM",
                    SCHOOL.toString(),
                    LocalDate.of(2026, 12, 1),
                    LocalDate.of(2027, 6, 30),
                    TermReferencePort.Status.ACTIVE,
                    1L
                )
            ));
    }

    private void allowCoordination(
        Authentication actor
    ) {
        when(core.holdOrganization(
            actor,
            ENTERPRISE.toString(),
            Role.ENTERPRISE,
            MANAGE
        )).thenReturn(true);
    }

    private static WorkspaceAuthority.Assignment selected(
        String kind,
        UUID user,
        UUID term,
        UUID group,
        UUID caseLimit
    ) {
        return new WorkspaceAuthority.Assignment(
            id(100).toString(),
            kind,
            user.toString(),
            new WorkspaceAuthority.Scope(
                SCHOOL.toString(),
                ENTERPRISE.toString(),
                term.toString(),
                group == null ? null : group.toString(),
                caseLimit == null ? null : caseLimit.toString()
            ),
            true,
            Instant.parse("2026-12-01T00:00:00Z"),
            Instant.parse("2030-01-01T00:00:00Z"),
            1L,
            STAFF.toString(),
            "QA02-BE39"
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
        var error = assertThrows(
            OperationFailure.class,
            operation
        );

        assertEquals(status, error.status);
        assertEquals(code, error.code);
    }
}
