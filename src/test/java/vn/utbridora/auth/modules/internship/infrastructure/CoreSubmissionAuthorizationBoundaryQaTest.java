package vn.utbridora.auth.modules.internship.infrastructure;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;

import vn.utbridora.auth.authorization.AuthorizationPolicy;
import vn.utbridora.auth.modules.internship.api.TaskDtos.*;
import vn.utbridora.auth.modules.internship.application.SubmissionPorts.AssignmentContext;
import vn.utbridora.auth.modules.internship.application.WorkspacePorts;
import vn.utbridora.auth.modules.internship.domain.*;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.security.AppPrincipal;
import vn.utbridora.auth.user.Role;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class CoreSubmissionAuthorizationBoundaryQaTest {

    private static final UUID ASSIGNMENT = id(1);
    private static final UUID STUDENT = id(2);
    private static final UUID CASE = id(3);
    private static final UUID TASK = id(4);
    private static final UUID GROUP = id(5);
    private static final UUID COHORT = id(6);
    private static final UUID SCHOOL = id(7);
    private static final UUID ENTERPRISE = id(8);
    private static final UUID TERM = id(9);
    private static final UUID STAFF = id(10);
    private static final UUID MENTOR = id(11);
    private static final UUID OTHER_SCHOOL = id(12);

    private static final Instant NOW =
        Instant.parse("2026-12-01T00:00:00Z");

    private static final String READ = "t3:workspace:read";
    private static final String SUBMIT =
        "internship:student:submission_write";
    private static final String REVIEW =
        "internship:enterprise:task_write";

    private final AuthorizationPolicy core =
        mock(AuthorizationPolicy.class);

    private final WorkspacePorts.Access workspace =
        mock(WorkspacePorts.Access.class);

    private final WorkspaceAuthority authority =
        mock(WorkspaceAuthority.class);

    private final CoreSubmissionAccess access =
        new CoreSubmissionAccess(core, workspace, authority);

    private final AssignmentContext target = context();

    @Test
    void schoolStaffWithExactReadPermissionAndViewerAuthorityCanRead() {
        var actor = auth(STAFF);

        when(core.isSelf(actor, STAFF.toString())).thenReturn(true);

        when(core.holdOrganization(
            actor, SCHOOL.toString(), Role.SCHOOL_STAFF, READ
        )).thenReturn(true);

        when(workspace.canReadAssignment(
            actor, target.cohort(), target.task(), CASE
        )).thenReturn(true);

        assertDoesNotThrow(() -> access.requireRead(actor, target));

        verify(core).holdOrganization(
            actor, SCHOOL.toString(), Role.SCHOOL_STAFF, READ
        );

        verify(workspace).canReadAssignment(
            actor, target.cohort(), target.task(), CASE
        );

        verifyNoInteractions(authority);
    }

    @Test
    void groupScopedMentorWithTaskAuthorityCanReview() {
        var actor = auth(MENTOR);

        allowMentorReview(actor);

        when(authority.canReadTask(
            actor, target.cohort().scope(), target.task(), CASE
        )).thenReturn(true);

        assertDoesNotThrow(() -> access.requireReview(actor, target));

        verify(authority).selected(actor);

        verify(authority).canReadTask(
            actor, target.cohort().scope(), target.task(), CASE
        );

        verifyNoInteractions(workspace);
    }

    @Test
    void schoolStaffWithoutViewerAuthorityCannotRead() {
        var actor = auth(STAFF);

        when(core.isSelf(actor, STAFF.toString())).thenReturn(true);

        when(core.holdOrganization(
            actor, SCHOOL.toString(), Role.SCHOOL_STAFF, READ
        )).thenReturn(true);

        when(workspace.canReadAssignment(
            actor, target.cohort(), target.task(), CASE
        )).thenReturn(false);

        failure(404, "RESOURCE_NOT_FOUND",
            () -> access.requireRead(actor, target));

        verify(workspace).canReadAssignment(
            actor, target.cohort(), target.task(), CASE
        );

        verifyNoInteractions(authority);
    }

    @Test
    void schoolStaffPermissionFromAnotherSchoolCannotGrantRead() {
        var actor = auth(STAFF);

        when(core.isSelf(actor, STAFF.toString())).thenReturn(true);

        when(core.holdOrganization(
            actor, OTHER_SCHOOL.toString(), Role.SCHOOL_STAFF, READ
        )).thenReturn(true);

        failure(404, "RESOURCE_NOT_FOUND",
            () -> access.requireRead(actor, target));

        verify(core).holdOrganization(
            actor, SCHOOL.toString(), Role.SCHOOL_STAFF, READ
        );

        verify(core, never()).holdOrganization(
            actor, OTHER_SCHOOL.toString(), Role.SCHOOL_STAFF, READ
        );

        verifyNoInteractions(workspace, authority);
    }

    @Test
    void studentReadPermissionCannotExposeAnotherStudentsSubmission() {
        var actor = auth(id(99));

        when(core.isSelf(actor, id(99).toString())).thenReturn(true);

        when(core.holdOrganization(
            actor, SCHOOL.toString(), Role.STUDENT, READ
        )).thenReturn(true);

        failure(404, "RESOURCE_NOT_FOUND",
            () -> access.requireRead(actor, target));

        verify(core, never()).holdOrganization(
            actor, SCHOOL.toString(), Role.STUDENT, READ
        );

        verifyNoInteractions(workspace, authority);
    }

    @Test
    void readPermissionCannotSubstituteForSubmissionWritePermission() {
        var actor = auth(STUDENT);

        when(core.isSelf(actor, STUDENT.toString())).thenReturn(true);

        when(core.holdOrganization(
            actor, SCHOOL.toString(), Role.STUDENT, READ
        )).thenReturn(true);

        assertDoesNotThrow(() -> access.requireRead(actor, target));

        failure(404, "RESOURCE_NOT_FOUND",
            () -> access.requireSubmit(actor, target));

        verify(core).holdOrganization(
            actor, SCHOOL.toString(), Role.STUDENT, SUBMIT
        );

        verifyNoInteractions(workspace, authority);
    }

    @Test
    void groupScopedMentorWithoutTaskAuthorityCannotReview() {
        var actor = auth(MENTOR);

        allowMentorReview(actor);

        when(authority.canReadTask(
            actor, target.cohort().scope(), target.task(), CASE
        )).thenReturn(false);

        failure(403, "ACCESS_DENIED",
            () -> access.requireReview(actor, target));

        verify(authority).canReadTask(
            actor, target.cohort().scope(), target.task(), CASE
        );

        verifyNoInteractions(workspace);
    }

    @Test
    void invalidAuthenticationCannotSubmitReadOrReview() {
        Authentication unauthenticated =
            UsernamePasswordAuthenticationToken.unauthenticated(
                new AppPrincipal(
                    STUDENT.toString(),
                    "synthetic@example.test",
                    null,
                    1,
                    List.of()
                ),
                null
            );

        Authentication invalidPrincipal =
            UsernamePasswordAuthenticationToken.authenticated(
                "invalid-principal",
                null,
                List.of()
            );

        for (Authentication actor : new Authentication[]{
                null, unauthenticated, invalidPrincipal
        }) {
            failure(401, "SESSION_EXPIRED",
                () -> access.requireSubmit(actor, target));

            failure(401, "SESSION_EXPIRED",
                () -> access.requireRead(actor, target));

            failure(401, "SESSION_EXPIRED",
                () -> access.requireReview(actor, target));
        }

        verifyNoInteractions(core, workspace, authority);
    }

    private void allowMentorReview(Authentication actor) {
        when(core.holdOrganization(
            actor, ENTERPRISE.toString(), Role.ENTERPRISE, REVIEW
        )).thenReturn(true);

        var scope = new WorkspaceAuthority.Scope(
            SCHOOL.toString(),
            ENTERPRISE.toString(),
            TERM.toString(),
            GROUP.toString(),
            null
        );

        var selected = new WorkspaceAuthority.Assignment(
            id(80).toString(),
            "MENTOR",
            MENTOR.toString(),
            scope,
            true,
            NOW.minusSeconds(60),
            NOW.plusSeconds(60),
            1L,
            id(81).toString(),
            "SYNTHETIC"
        );

        when(authority.selected(actor)).thenReturn(selected);
    }

    private static AssignmentContext context() {
        var cohort = new Cohort(
            COHORT,
            new WorkspaceScope(ENTERPRISE, SCHOOL, TERM),
            "C1",
            "Cohort",
            1
        );

        var group = new InternshipGroup(
            GROUP, COHORT, "G1", List.of(), List.of(), 1
        );

        var assignment = new AssignmentDto(
            ASSIGNMENT, CASE, STUDENT,
            AssignmentState.IN_PROGRESS, 2L, null
        );

        var task = new InternshipTask(
            new TaskDto(
                TASK, GROUP, "Task", "Description", NOW,
                TaskPriority.NORMAL, true, 1L, List.of(assignment)
            )
        );

        return new AssignmentContext(
            cohort, group, task, assignment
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
