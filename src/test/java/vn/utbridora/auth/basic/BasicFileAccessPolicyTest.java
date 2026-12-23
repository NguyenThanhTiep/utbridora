package vn.utbridora.auth.basic;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import vn.utbridora.auth.contracts.ActorContext;
import vn.utbridora.auth.files.FileAccess;
import vn.utbridora.auth.files.FileContracts.*;
import vn.utbridora.auth.files.FileResourcePolicy;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.security.AppPrincipal;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class BasicFileAccessPolicyTest {

    private static ActorContext actor(String userId, long securityVersion) {
        AppPrincipal principal = new AppPrincipal(userId, "user@ut.edu.vn", null, securityVersion, List.of());
        var auth = UsernamePasswordAuthenticationToken.authenticated(principal, null, List.of());
        return ActorContext.fromAuthenticatedWorkflow(auth, null);
    }

    @Test
    void constructorRejectsDuplicatePoliciesForSameResourceType() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        FileResourcePolicy p1 = mock(FileResourcePolicy.class);
        FileResourcePolicy p2 = mock(FileResourcePolicy.class);
        when(p1.resourceType()).thenReturn(ResourceType.STUDENT_PROFILE);
        when(p2.resourceType()).thenReturn(ResourceType.STUDENT_PROFILE);

        assertThrows(IllegalStateException.class, () -> new FileAccess(jdbc, List.of(p1, p2)));
    }

    @Test
    void requireRejectsRevokedOrInactiveUserWith401SessionExpired() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        String userId = UUID.randomUUID().toString();
        when(jdbc.queryForList(contains("FROM users"), eq(String.class), eq(userId), eq(2L))).thenReturn(List.of());

        FileAccess access = new FileAccess(jdbc, List.of());
        OperationFailure failure = assertThrows(
            OperationFailure.class,
            () -> access.require(actor(userId, 2L), new ResourceRef(ResourceType.STUDENT_PROFILE, "res-1"), FilePurpose.CV, Action.DOWNLOAD)
        );
        assertEquals(401, failure.status);
        assertEquals("SESSION_EXPIRED", failure.code);
    }

    @Test
    void requireReturns403ForMissingUploadPermissionAnd404ForMissingDownloadPermission() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        String userId = UUID.randomUUID().toString();
        when(jdbc.queryForList(contains("FROM users"), eq(String.class), eq(userId), eq(1L))).thenReturn(List.of(userId));
        when(jdbc.queryForList(contains("FROM memberships"), eq(String.class), eq(userId), anyString())).thenReturn(List.of());

        FileAccess access = new FileAccess(jdbc, List.of());
        ResourceRef ref = new ResourceRef(ResourceType.STUDENT_PROFILE, "res-1");

        OperationFailure uploadDenied = assertThrows(OperationFailure.class, () -> access.require(actor(userId, 1L), ref, FilePurpose.CV, Action.UPLOAD));
        assertEquals(403, uploadDenied.status);
        assertEquals("ACCESS_DENIED", uploadDenied.code);

        OperationFailure downloadDenied = assertThrows(OperationFailure.class, () -> access.require(actor(userId, 1L), ref, FilePurpose.CV, Action.DOWNLOAD));
        assertEquals(404, downloadDenied.status);
        assertEquals("RESOURCE_NOT_FOUND", downloadDenied.code);
    }

    @Test
    void authorizeDeniesExpiredGrantEvenWhenCallerSuppliesOldTimestamp() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        String userId = UUID.randomUUID().toString();
        when(jdbc.queryForList(contains("FROM users"), eq(String.class), eq(userId), eq(1L))).thenReturn(List.of(userId));
        when(jdbc.queryForList(contains("FROM memberships"), eq(String.class), eq(userId), eq("file:download"))).thenReturn(List.of("mem-1"));

        FileResourcePolicy policy = mock(FileResourcePolicy.class);
        when(policy.resourceType()).thenReturn(ResourceType.STUDENT_PROFILE);
        FileAuthorization expiredAuth = new FileAuthorization(true, "SHARED", 1L, 1L, 1L, Instant.now().minusSeconds(60));
        when(policy.check(any(), any(), eq(FilePurpose.CV), eq(Action.DOWNLOAD), any()))
            .thenReturn(new FileResourcePolicy.Grant(expiredAuth, "org-1", false));

        FileAccess access = new FileAccess(jdbc, List.of(policy));
        FileAuthorization result = access.authorize(
            actor(userId, 1L),
            new ResourceRef(ResourceType.STUDENT_PROFILE, "res-1"),
            FilePurpose.CV,
            Action.DOWNLOAD,
            Instant.parse("2020-01-01T00:00:00Z")
        );
        assertFalse(result.allowed());
    }

    @Test
    void requireReadAllowsUploaderAndDeniesNonUploaderUnderDefaultPolicy() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        String uploaderId = UUID.randomUUID().toString();
        String otherUserId = UUID.randomUUID().toString();
        when(jdbc.queryForList(contains("FROM users"), eq(String.class), anyString(), eq(1L))).thenReturn(List.of("ok"));
        when(jdbc.queryForList(contains("FROM memberships"), eq(String.class), anyString(), eq("file:download"))).thenReturn(List.of("mem-1"));

        FileResourcePolicy policy = new FileResourcePolicy() {
            @Override public ResourceType resourceType() { return ResourceType.STUDENT_PROFILE; }
            @Override public Grant check(ActorContext a, ResourceRef r, FilePurpose p, Action act, Instant now) {
                return Grant.owner(4L, "org-1", false);
            }
        };

        FileAccess access = new FileAccess(jdbc, List.of(policy));
        ResourceRef ref = new ResourceRef(ResourceType.STUDENT_PROFILE, "res-1");

        FileResourcePolicy.Grant grant = access.requireRead(actor(uploaderId, 1L), ref, FilePurpose.CV, Action.DOWNLOAD, "file-1", uploaderId);
        assertEquals(4L, grant.authorization().resourceVersion());

        OperationFailure denied = assertThrows(
            OperationFailure.class,
            () -> access.requireRead(actor(otherUserId, 1L), ref, FilePurpose.CV, Action.DOWNLOAD, "file-1", uploaderId)
        );
        assertEquals(404, denied.status);
    }
}
