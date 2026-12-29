package vn.utbridora.auth.onboarding;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Collections;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.dao.QueryTimeoutException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.core.Authentication;
import vn.utbridora.auth.contracts.ActorContext;
import vn.utbridora.auth.files.FileContracts.*;
import vn.utbridora.auth.files.FileResourcePolicy.Grant;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.partner.DirectoryReadBudget;
import vn.utbridora.auth.security.AppPrincipal;

class DirectoryBudgetAndImportFilePolicyQaTest {

    private static ActorContext actor(String userId) {
        TestingAuthenticationToken auth = new TestingAuthenticationToken(
                new AppPrincipal(userId, userId + "@ut.edu.vn", null, 1L, List.of()), null, "ROLE_USER");
        auth.setAuthenticated(true);
        return ActorContext.fromAuthenticatedWorkflow(auth, null);
    }

    @Test
    void directoryReadBudgetAllowsFiftyNineRequestsAndRecordsCurrentTimestamp() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        Instant now = Instant.parse("2026-12-30T11:00:00Z");
        DirectoryReadBudget budget = new DirectoryReadBudget(jdbc, Clock.fixed(now, ZoneOffset.UTC));

        when(jdbc.queryForObject(contains("org_limit_fences"), eq(String.class), anyString())).thenReturn("hash");
        when(jdbc.query(contains("org_request_limits"), any(RowMapper.class), anyString(), any()))
                .thenReturn(Collections.nCopies(59, now.minusSeconds(20)));

        assertDoesNotThrow(() -> budget.consume("user-1"));
        verify(jdbc).update(contains("DELETE FROM org_request_limits"), anyString(), any());
        verify(jdbc).update(contains("INSERT INTO org_request_limits"), anyString(), anyString(), any());
    }

    @Test
    void directoryReadBudgetThrows429AtSixtyRequestsWithCeilRetryAfter() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        Instant now = Instant.parse("2026-12-30T11:00:00Z");
        DirectoryReadBudget budget = new DirectoryReadBudget(jdbc, Clock.fixed(now, ZoneOffset.UTC));

        List<Instant> sixty = Collections.nCopies(60, now.minusMillis(49_500));
        when(jdbc.queryForObject(contains("org_limit_fences"), eq(String.class), anyString())).thenReturn("hash");
        when(jdbc.query(contains("org_request_limits"), any(RowMapper.class), anyString(), any())).thenReturn(sixty);

        OperationFailure ex = assertThrows(OperationFailure.class, () -> budget.consume("user-2"));
        assertEquals(429, ex.status);
        assertEquals("RATE_LIMITED", ex.code);
        assertEquals(11, ex.retryAfterSeconds);
        verify(jdbc, never()).update(contains("INSERT INTO org_request_limits"), any(), any(), any());
    }

    @Test
    void directoryReadBudgetMapsDataAccessExceptionTo503DependencyUnavailable() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        Instant now = Instant.parse("2026-12-30T11:00:00Z");
        DirectoryReadBudget budget = new DirectoryReadBudget(jdbc, Clock.fixed(now, ZoneOffset.UTC));

        when(jdbc.update(contains("org_limit_fences"), anyString())).thenThrow(new QueryTimeoutException("db down"));

        OperationFailure ex = assertThrows(OperationFailure.class, () -> budget.consume("user-3"));
        assertEquals(503, ex.status);
        assertEquals("DEPENDENCY_UNAVAILABLE", ex.code);
    }

    @Test
    void studentImportFilePolicyDeniesWrongPurposeAndUploadAllowsAuthorizedRead() {
        StudentImportService imports = mock(StudentImportService.class);
        StudentImportFilePolicy policy = new StudentImportFilePolicy(imports);
        ActorContext ctx = actor("staff-1");
        ResourceRef ref = new ResourceRef(ResourceType.IMPORT_JOB, "job-1");

        assertEquals(ResourceType.IMPORT_JOB, policy.resourceType());
        assertFalse(policy.check(ctx, ref, FilePurpose.CV, Action.DOWNLOAD, Instant.now()).authorization().allowed());
        assertFalse(policy.check(ctx, ref, FilePurpose.ROSTER_IMPORT, Action.UPLOAD, Instant.now()).authorization().allowed());
        verifyNoInteractions(imports);

        StudentImportService.Job job = new StudentImportService.Job(
                "job-1", "sch-1", "term-1", "staff-1", "staff-1", 1L, "asg-1", 1L,
                "PREVIEWED", 4L, "sha", "cat", 1L, Instant.now().plusSeconds(3600), 10, 10,
                null, 0L, null, null, null);
        when(imports.authorized(ctx.authentication(), "job-1")).thenReturn(job);

        Grant grant = policy.check(ctx, ref, FilePurpose.ROSTER_IMPORT, Action.DOWNLOAD, Instant.now());
        assertTrue(grant.authorization().allowed());
        assertEquals(4L, grant.authorization().resourceVersion());
        assertEquals("sch-1", grant.organizationId());
        assertTrue(policy.mayReadFile(ctx, "file-1", "other", ref, FilePurpose.ROSTER_IMPORT));
    }

    @Test
    void studentImportFilePolicyMaps403And404ToDenyAndRethrows503() {
        StudentImportService imports = mock(StudentImportService.class);
        StudentImportFilePolicy policy = new StudentImportFilePolicy(imports);
        ActorContext ctx = actor("staff-2");
        ResourceRef ref = new ResourceRef(ResourceType.IMPORT_JOB, "job-2");

        when(imports.authorized(any(Authentication.class), eq("job-2")))
                .thenThrow(new OperationFailure(403, "ACCESS_DENIED", "denied", null))
                .thenThrow(new OperationFailure(404, "RESOURCE_NOT_FOUND", "missing", null))
                .thenThrow(new OperationFailure(503, "DEPENDENCY_UNAVAILABLE", "down", null));

        assertFalse(policy.check(ctx, ref, FilePurpose.ROSTER_IMPORT, Action.READ_METADATA, Instant.now()).authorization().allowed());
        assertFalse(policy.check(ctx, ref, FilePurpose.ROSTER_IMPORT, Action.DOWNLOAD, Instant.now()).authorization().allowed());

        OperationFailure unavailable = assertThrows(OperationFailure.class,
                () -> policy.check(ctx, ref, FilePurpose.ROSTER_IMPORT, Action.DOWNLOAD, Instant.now()));
        assertEquals(503, unavailable.status);
    }
}
