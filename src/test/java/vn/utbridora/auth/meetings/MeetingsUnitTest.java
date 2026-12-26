package vn.utbridora.auth.meetings;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.PlatformTransactionManager;
import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.authorization.AuthorizationPolicy;
import vn.utbridora.auth.collaboration.CollaborationPageCursors;
import vn.utbridora.auth.collaboration.GroupConversationIdentity;
import vn.utbridora.auth.collaboration.GroupConversationOwner;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.operations.OperationLedger;
import vn.utbridora.auth.security.AppPrincipal;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class MeetingsUnitTest {
    private static final String U1 = "11111111-1111-4111-8111-111111111111";
    private static final String U2 = "22222222-2222-4222-8222-222222222222";

    private static Authentication auth(String userId) {
        var t = new TestingAuthenticationToken(new AppPrincipal(userId, "u@example.test", null, 1L, List.of()), "n/a");
        t.setAuthenticated(true);
        return t;
    }

    @Test
    void meetingMediaServiceWindowCutoffAndRequiredTime() {
        GroupMeetingOwner owners = mock(GroupMeetingOwner.class);
        var service = new MeetingMediaService(mock(JdbcTemplate.class), owners, mock(MeetingScheduleService.class),
            mock(OperationLedger.class), mock(MeetingProvider.class), mock(MeetingCredentialCipher.class),
            mock(AuthorizationPolicy.class), mock(AuditService.class), mock(GroupConversationIdentity.class),
            mock(PlatformTransactionManager.class));
        Authentication user = auth(U1);
        var access = new GroupConversationOwner.Access(U2, "L", U1, U2, U1, true, List.of(), "GROUP");

        Instant now = Instant.now();
        when(owners.mediaUntil(user, access)).thenReturn(now.plusSeconds(7200));

        Map<String, Object> emptyRow = new HashMap<>();
        assertThrows(NullPointerException.class, () -> MeetingMediaService.requiredTime(emptyRow, "starts_at"));

        // inside window for host & non-host (use LocalDateTime in UTC to avoid host-TZ shift in Timestamp)
        Map<String, Object> active = Map.of(
            "starts_at", java.time.LocalDateTime.ofInstant(now, java.time.ZoneOffset.UTC),
            "ends_at", java.time.LocalDateTime.ofInstant(now.plusSeconds(3600), java.time.ZoneOffset.UTC));
        assertDoesNotThrow(() -> service.window(user, access, active, true));
        assertDoesNotThrow(() -> service.window(user, access, active, false));
        assertEquals(now.plusSeconds(4500), service.cutoff(user, access, active));

        // too early -> JOIN_WINDOW_CLOSED
        Map<String, Object> future = Map.of(
            "starts_at", java.time.LocalDateTime.ofInstant(now.plusSeconds(3600), java.time.ZoneOffset.UTC),
            "ends_at", java.time.LocalDateTime.ofInstant(now.plusSeconds(7200), java.time.ZoneOffset.UTC));
        assertThrows(OperationFailure.class, () -> service.window(user, access, future, true));
        assertThrows(OperationFailure.class, () -> service.window(user, access, future, false));

        // after cutoff -> JOIN_WINDOW_CLOSED
        Map<String, Object> past = Map.of(
            "starts_at", java.time.LocalDateTime.ofInstant(now.minusSeconds(7200), java.time.ZoneOffset.UTC),
            "ends_at", java.time.LocalDateTime.ofInstant(now.minusSeconds(3600), java.time.ZoneOffset.UTC));
        assertThrows(OperationFailure.class, () -> service.window(user, access, past, false));
    }

    @Test
    void meetingScheduleServiceListAllVisibilityAndAnchorBranches() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        GroupMeetingOwner owners = mock(GroupMeetingOwner.class);
        CollaborationPageCursors cursors = mock(CollaborationPageCursors.class);
        var service = new MeetingScheduleService(jdbc, owners, mock(OperationLedger.class),
            mock(AuditService.class), cursors, mock(MeetingNotifications.class));
        Authentication user = auth(U1);
        UUID ownerId = UUID.fromString(U2);
        Instant from = Instant.parse("2026-06-01T00:00:00Z");
        Instant until = Instant.parse("2026-06-15T00:00:00Z");
        var access = new GroupConversationOwner.Access(U2, "L", U1, U2, U1, true, List.of(), "GROUP");

        when(owners.require(eq(user), anyString(), eq(U2))).thenReturn(access);
        when(jdbc.queryForList(startsWith("SELECT * FROM workspace_meetings"),
            any(), any(), any(), any(), any(), any(), any(), any(), any(), any(), any(), any(), any()))
            .thenReturn(new ArrayList<>());

        // canOrganize=false, anchor=null
        when(owners.organize(user, access)).thenReturn(false);
        when(cursors.anchor(eq(user), eq("MEETINGS"), eq(U2), anyString(), isNull())).thenReturn(null);
        assertFalse(service.list(user, "GROUP", ownerId, from, until, null, 10).canOrganize());

        // canOrganize=true, GROUP, anchor!=null
        when(owners.organize(user, access)).thenReturn(true);
        when(cursors.anchor(eq(user), eq("MEETINGS"), eq(U2), anyString(), eq("cur"))).thenReturn("2026-06-05T00:00:00Z|" + U1);
        assertTrue(service.list(user, "GROUP", ownerId, from, until, "cur", 10).canOrganize());

        // canOrganize=true, SCREENING_CASE (unrestricted=true)
        assertTrue(service.list(user, "SCREENING_CASE", ownerId, from, until, null, 10).canOrganize());
    }
}
