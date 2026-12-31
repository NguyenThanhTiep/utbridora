package vn.utbridora.auth.modules.internship.infrastructure;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;

import vn.utbridora.auth.authorization.AuthorizationPolicy;
import vn.utbridora.auth.modules.internship.api.TaskDtos.*;
import vn.utbridora.auth.modules.internship.domain.*;
import vn.utbridora.auth.user.Role;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static vn.utbridora.auth.modules.internship.domain.WorkspaceRuleException.Kind.*;

class CoreWorkspaceAuthorizationGuardQaTest {

    private static final String MANAGE = "t3:cohorts:manage";
    private static final String READ = "t3:workspace:read";
    private static final String TASK_WRITE =
        "internship:enterprise:task_write";

    private static final UUID ENTERPRISE = id(1);
    private static final UUID SCHOOL = id(2);
    private static final UUID TERM = id(3);
    private static final UUID COHORT = id(4);
    private static final UUID GROUP = id(5);
    private static final UUID CASE = id(6);
    private static final UUID STUDENT = id(7);
    private static final UUID ASSIGNMENT = id(8);
    private static final UUID TASK = id(9);
    private static final UUID FOREIGN_COHORT = id(10);
    private static final UUID OTHER_STUDENT = id(11);

    private final AuthorizationPolicy core =
        mock(AuthorizationPolicy.class);

    private final CoreWorkspaceAccess.BusinessAuthority authority =
        mock(CoreWorkspaceAccess.BusinessAuthority.class);

    private final CoreWorkspaceAccess access =
        new CoreWorkspaceAccess(core, authority);

    private final Authentication actor =
        UsernamePasswordAuthenticationToken.authenticated(
            "qa02-user", null, List.of());

    private final WorkspaceScope scope =
        new WorkspaceScope(ENTERPRISE, SCHOOL, TERM);

    private final Cohort cohort =
        new Cohort(COHORT, scope, "C01", "QA Cohort", 1);

    private final InternshipGroup group =
        new InternshipGroup(
            GROUP, COHORT, "G01",
            List.of(CASE), List.of(), 1);

    private static UUID id(long value) {
        return new UUID(0L, value);
    }

    private InternshipTask task() {
        return new InternshipTask(
            new TaskDto(
                TASK,
                GROUP,
                "QA Task",
                "Authorization verification",
                Instant.EPOCH,
                TaskPriority.NORMAL,
                true,
                1L,
                List.of(
                    new AssignmentDto(
                        ASSIGNMENT,
                        CASE,
                        STUDENT,
                        AssignmentState.NEW,
                        1L,
                        null
                    )
                )
            )
        );
    }

    private void allowEnterprise(String permission) {
        when(core.hasOrganization(
            actor,
            ENTERPRISE.toString(),
            Role.ENTERPRISE,
            permission
        )).thenReturn(true);
    }

    private void allowSchoolRead() {
        when(core.hasOrganization(
            actor,
            SCHOOL.toString(),
            Role.SCHOOL_STAFF,
            READ
        )).thenReturn(true);
    }

    @Test
    void tc01AuthorizedHrCanManageExactGroup() {
        allowEnterprise(MANAGE);

        assertDoesNotThrow(
            () -> access.requireManageGroup(actor, cohort, group));

        var order = inOrder(core, authority);

        order.verify(core).hasOrganization(
            actor, ENTERPRISE.toString(),
            Role.ENTERPRISE, MANAGE);

        order.verify(authority).requireHr(
            actor, scope, GROUP);

        verifyNoMoreInteractions(core, authority);
    }

    @Test
    void tc02SchoolReadUsesExactBusinessScope() {
        allowSchoolRead();

        var task = task();

        when(authority.canReadTask(
            actor, scope, task, CASE
        )).thenReturn(true);

        assertTrue(
            access.canReadAssignment(actor, cohort, task, CASE));

        verify(core).isSelf(actor, STUDENT.toString());

        verify(core).hasOrganization(
            actor, SCHOOL.toString(),
            Role.SCHOOL_STAFF, READ);

        verify(authority, times(1)).canReadTask(
            actor, scope, task, CASE);

        verifyNoMoreInteractions(authority);
    }

    @Test
    void tc03DualOrganizationReadChecksAuthorityOnce() {
        allowEnterprise(READ);
        allowSchoolRead();

        var task = task();

        when(authority.canReadTask(
            actor, scope, task, CASE
        )).thenReturn(true);

        assertTrue(
            access.canReadAssignment(actor, cohort, task, CASE));

        verify(core).hasOrganization(
            actor, ENTERPRISE.toString(),
            Role.ENTERPRISE, READ);

        verify(core).hasOrganization(
            actor, SCHOOL.toString(),
            Role.SCHOOL_STAFF, READ);

        verify(authority, times(1)).canReadTask(
            actor, scope, task, CASE);

        verifyNoMoreInteractions(authority);
    }

    @Test
    void tc04CohortCreationWithoutManagePermissionIsDenied() {
        when(authority.resolveCreationScope(
            actor, TERM
        )).thenReturn(scope);

        var failure = assertThrows(
            WorkspaceRuleException.class,
            () -> access.cohortCreationScope(actor, TERM));

        assertEquals(DENIED, failure.kind());

        var order = inOrder(authority, core);

        order.verify(authority).resolveCreationScope(
            actor, TERM);

        order.verify(core).hasOrganization(
            actor, ENTERPRISE.toString(),
            Role.ENTERPRISE, MANAGE);

        verify(authority, never()).requireHr(
            any(), any(), any());

        verifyNoMoreInteractions(authority);
    }

    @Test
    void tc05MissingTaskWritePermissionStopsMentorCheck() {
        allowEnterprise(MANAGE);
        allowEnterprise(READ);

        var failure = assertThrows(
            WorkspaceRuleException.class,
            () -> access.requireCreateTask(
                actor, cohort, group, CASE));

        assertEquals(DENIED, failure.kind());

        verify(core).hasOrganization(
            actor, ENTERPRISE.toString(),
            Role.ENTERPRISE, TASK_WRITE);

        verifyNoInteractions(authority);
    }

    @Test
    void tc06ForeignCohortGroupStopsAllAuthorizationChecks() {
        var foreignGroup = new InternshipGroup(
            GROUP,
            FOREIGN_COHORT,
            "G02",
            List.of(CASE),
            List.of(),
            1
        );

        var failure = assertThrows(
            WorkspaceRuleException.class,
            () -> access.requireCreateTask(
                actor, cohort, foreignGroup, CASE));

        assertEquals(SCOPE_MISMATCH, failure.kind());

        verifyNoInteractions(core, authority);
    }

    @Test
    void tc07StudentPermissionCannotReadAnotherStudentsAssignment() {
        when(core.isSelf(
            actor, OTHER_STUDENT.toString()
        )).thenReturn(true);

        when(core.hasOrganization(
            actor,
            SCHOOL.toString(),
            Role.STUDENT,
            READ
        )).thenReturn(true);

        var task = task();

        assertFalse(
            access.canReadAssignment(actor, cohort, task, CASE));

        verify(core).isSelf(actor, STUDENT.toString());

        verify(core, never()).isSelf(
            actor, OTHER_STUDENT.toString());

        verifyNoInteractions(authority);
    }

    @Test
    void tc08SchoolPermissionWithoutBusinessAuthorityIsDenied() {
        allowSchoolRead();

        var task = task();

        when(authority.canReadTask(
            actor, scope, task, CASE
        )).thenReturn(false);

        assertFalse(
            access.canReadAssignment(actor, cohort, task, CASE));

        verify(core).hasOrganization(
            actor, SCHOOL.toString(),
            Role.SCHOOL_STAFF, READ);

        verify(authority, times(1)).canReadTask(
            actor, scope, task, CASE);

        verifyNoMoreInteractions(authority);
    }
}
