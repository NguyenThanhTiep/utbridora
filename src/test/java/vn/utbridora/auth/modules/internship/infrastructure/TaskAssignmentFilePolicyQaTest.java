package vn.utbridora.auth.modules.internship.infrastructure;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.security.core.Authentication;
import vn.utbridora.auth.authorization.AuthorizationPolicy;
import vn.utbridora.auth.contracts.ActorContext;
import vn.utbridora.auth.files.FileContracts.*;
import vn.utbridora.auth.modules.internship.domain.WorkspaceRuleException;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.user.Role;

class TaskAssignmentFilePolicyQaTest {

    private final JdbcTemplate jdbc = mock(JdbcTemplate.class);
    private final AuthorizationPolicy core = mock(AuthorizationPolicy.class);
    private final WorkspaceRuntime runtime = mock(WorkspaceRuntime.class);
    private final CaseRuntime cases = mock(CaseRuntime.class);
    private final JdbcWorkspaceSession session = mock(JdbcWorkspaceSession.class);
    private final TaskAssignmentFilePolicy policy = new TaskAssignmentFilePolicy(jdbc, core, runtime, cases, session);

    private static ActorContext actor(UUID id) {
        var ctx = mock(ActorContext.class);
        when(ctx.actorId()).thenReturn(id.toString());
        when(ctx.authentication()).thenReturn(mock(Authentication.class));
        return ctx;
    }

    @Test
    void tc01_resourceTypeIsTaskAssignment() {
        assertEquals(ResourceType.TASK_ASSIGNMENT, policy.resourceType());
    }

    @Test
    void tc02_nonSubmissionPurposeDeniedWithoutJdbcQuery() {
        var grant = policy.check(actor(UUID.randomUUID()), new ResourceRef(ResourceType.TASK_ASSIGNMENT, UUID.randomUUID().toString()),
                FilePurpose.EVIDENCE, Action.READ_METADATA, Instant.now());
        assertFalse(grant.authorization().allowed());
        verifyNoInteractions(jdbc);
    }

    @Test
    void tc03_missingAssignmentRowOnUploadReturnsDenied() {
        when(jdbc.query(anyString(), any(RowMapper.class), any(), any())).thenReturn(List.of());
        var grant = policy.check(actor(UUID.randomUUID()), new ResourceRef(ResourceType.TASK_ASSIGNMENT, UUID.randomUUID().toString()),
                FilePurpose.SUBMISSION, Action.UPLOAD, Instant.now());
        assertFalse(grant.authorization().allowed());
    }

    @Test
    void tc04_studentDeniedWhenHoldOrganizationReturnsFalse() {
        UUID studentId = UUID.randomUUID(), assignmentId = UUID.randomUUID(), taskId = UUID.randomUUID(), caseId = UUID.randomUUID(), schoolId = UUID.randomUUID();
        var a = actor(studentId);
        when(jdbc.query(contains("FOR SHARE"), any(RowMapper.class), any(), any())).thenReturn(List.of());
        when(jdbc.query(argThat((String sql) -> sql != null && !sql.contains("FOR SHARE")), any(RowMapper.class), eq(assignmentId.toString()), eq(studentId.toString())))
                .thenAnswer(inv -> {
                    @SuppressWarnings("unchecked")
                    RowMapper<Object> rm = inv.getArgument(1);
                    var rs = mock(java.sql.ResultSet.class);
                    when(rs.getString(1)).thenReturn(taskId.toString());
                    when(rs.getString(2)).thenReturn(caseId.toString());
                    when(rs.getString(3)).thenReturn("IN_PROGRESS");
                    when(rs.getLong(4)).thenReturn(2L);
                    return List.of(rm.mapRow(rs, 0));
                });
        when(cases.read(caseId)).thenReturn(new CaseRuntime.CaseRef(caseId, UUID.randomUUID(), studentId, schoolId, UUID.randomUUID(), UUID.randomUUID(), "ACTIVE", 1L));
        when(core.holdOrganization(a.authentication(), schoolId.toString(), Role.STUDENT, "internship:student:submission_write")).thenReturn(false);

        var grant = policy.check(a, new ResourceRef(ResourceType.TASK_ASSIGNMENT, assignmentId.toString()),
                FilePurpose.SUBMISSION, Action.READ_METADATA, Instant.now());
        assertFalse(grant.authorization().allowed());
    }

    @Test
    void tc05_workspaceUnavailableMapsTo503DependencyUnavailable() {
        UUID studentId = UUID.randomUUID(), assignmentId = UUID.randomUUID(), taskId = UUID.randomUUID(), caseId = UUID.randomUUID();
        var a = actor(studentId);
        when(jdbc.query(anyString(), any(RowMapper.class), eq(assignmentId.toString()), eq(studentId.toString())))
                .thenAnswer(inv -> {
                    @SuppressWarnings("unchecked")
                    RowMapper<Object> rm = inv.getArgument(1);
                    var rs = mock(java.sql.ResultSet.class);
                    when(rs.getString(1)).thenReturn(taskId.toString());
                    when(rs.getString(2)).thenReturn(caseId.toString());
                    when(rs.getString(3)).thenReturn("IN_PROGRESS");
                    when(rs.getLong(4)).thenReturn(1L);
                    return List.of(rm.mapRow(rs, 0));
                });
        when(runtime.readTask(a.authentication(), taskId))
                .thenThrow(new WorkspaceRuleException(WorkspaceRuleException.Kind.UNAVAILABLE));

        var ex = assertThrows(OperationFailure.class, () -> policy.check(a,
                new ResourceRef(ResourceType.TASK_ASSIGNMENT, assignmentId.toString()), FilePurpose.SUBMISSION, Action.READ_METADATA, Instant.now()));
        assertEquals(503, ex.status);
        assertEquals("DEPENDENCY_UNAVAILABLE", ex.code);
    }

    @Test
    void tc06_mayReadFileAllowsUploaderAndChecksCleanBoundSubmissionForOthers() {
        UUID uploader = UUID.randomUUID(), other = UUID.randomUUID();
        var ref = new ResourceRef(ResourceType.TASK_ASSIGNMENT, UUID.randomUUID().toString());
        assertTrue(policy.mayReadFile(actor(uploader), "f-1", uploader.toString(), ref, FilePurpose.SUBMISSION));
        verifyNoInteractions(jdbc);

        when(jdbc.queryForObject(anyString(), eq(Long.class), eq("f-clean"), eq(ref.resourceId()))).thenReturn(1L);
        when(jdbc.queryForObject(anyString(), eq(Long.class), eq("f-unbound"), eq(ref.resourceId()))).thenReturn(0L);
        assertTrue(policy.mayReadFile(actor(other), "f-clean", uploader.toString(), ref, FilePurpose.SUBMISSION));
        assertFalse(policy.mayReadFile(actor(other), "f-unbound", uploader.toString(), ref, FilePurpose.SUBMISSION));
    }
}
