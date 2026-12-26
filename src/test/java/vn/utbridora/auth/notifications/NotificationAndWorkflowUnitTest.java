package vn.utbridora.auth.notifications;

import java.lang.reflect.Method;
import java.sql.Timestamp;
import java.time.*;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.core.Authentication;
import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.collaboration.CollaborationPageCursors;
import vn.utbridora.auth.collaboration.CollaborationService;
import vn.utbridora.auth.collaboration.ConversationResources;
import vn.utbridora.auth.collaboration.GroupConversationIdentity;
import vn.utbridora.auth.collaboration.GroupConversationOwner;
import vn.utbridora.auth.files.FileReadPort;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.security.AppPrincipal;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class NotificationAndWorkflowUnitTest {
    private static final String U1 = "11111111-1111-4111-8111-111111111111";
    private static final String U2 = "22222222-2222-4222-8222-222222222222";
    private static final String U3 = "33333333-3333-4333-8333-333333333333";

    private static Authentication auth(String userId) {
        var t = new TestingAuthenticationToken(new AppPrincipal(userId, "u@example.test", null, 1L, List.of()), "n/a");
        t.setAuthenticated(true);
        return t;
    }

    @Test
    void notificationRemindersCurrentForMailTaskAndWeeklyBranches() throws Exception {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        NotificationProjection projection = mock(NotificationProjection.class);
        Instant now = Instant.parse("2026-06-10T10:00:00Z");
        Clock clock = Clock.fixed(now, ZoneOffset.UTC);
        NotificationAccess access = mock(NotificationAccess.class);
        var reminders = new NotificationReminders(jdbc, projection, clock, access);

        // event_key == null -> true
        assertTrue(reminders.currentForMail(new HashMap<>()));
        // other prefix -> true
        assertTrue(reminders.currentForMail(Map.of("event_key", "OTHER:1")));

        // WEEKLY_DUE short parts -> false
        assertFalse(reminders.currentForMail(Map.of("event_key", "WEEKLY_DUE:1:2026-06-08:0")));
        // WEEKLY_DUE valid parts but empty scopes -> false
        when(jdbc.queryForList(contains("FROM internship_cases c JOIN placements p"), any(Object[].class))).thenReturn(List.of());
        assertFalse(reminders.currentForMail(Map.of("event_key", "WEEKLY_DUE:c1:2026-06-08:0:extra", "resource_id", U1)));

        // TASK_DUE short parts -> false
        assertFalse(reminders.currentForMail(Map.of("event_key", "TASK_DUE:a1:123")));
        // TASK_DUE empty rows -> false
        when(jdbc.queryForList(contains("FROM internship_task_assignments a"), eq(U1))).thenReturn(List.of());
        assertFalse(reminders.currentForMail(Map.of("event_key", "TASK_DUE:a1:123:0", "resource_id", U1)));

        // TASK_DUE due_at == null -> false
        Map<String, Object> nullDue = new HashMap<>();
        nullDue.put("state", "NEW");
        nullDue.put("case_state", "IN_PROGRESS");
        nullDue.put("placement_state", "ACTIVE");
        nullDue.put("due_at", null);
        when(jdbc.queryForList(contains("FROM internship_task_assignments a"), eq(U2))).thenReturn(List.of(nullDue));
        assertFalse(reminders.currentForMail(Map.of("event_key", "TASK_DUE:a1:123:0", "resource_id", U2)));

        // TASK_DUE wrong states & matching slot
        Instant due = now.minusSeconds(3600);
        when(jdbc.queryForList(eq("SELECT * FROM notification_reminder_policies WHERE scope_key=?"), anyString()))
            .thenReturn(List.of(Map.of("before_minutes_json", "[60,1440]", "overdue_minutes", 30)));
        Map<String, Object> okTask = new HashMap<>();
        okTask.put("state", "NEW");
        okTask.put("case_state", "IN_PROGRESS");
        okTask.put("placement_state", "ACTIVE");
        okTask.put("due_at", LocalDateTime.ofInstant(due, ZoneOffset.UTC));
        okTask.put("group_id", U1);
        okTask.put("term_id", U2);
        when(jdbc.queryForList(contains("FROM internship_task_assignments a"), eq(U3))).thenReturn(List.of(okTask));
        assertTrue(reminders.currentForMail(Map.of("event_key", "TASK_DUE:a1:" + due.toEpochMilli() + ":0", "resource_id", U3)));
        assertFalse(reminders.currentForMail(Map.of("event_key", "TASK_DUE:a1:" + due.toEpochMilli() + ":1", "resource_id", U3)));
        assertFalse(reminders.currentForMail(Map.of("event_key", "TASK_DUE:a1:" + (due.toEpochMilli() + 1) + ":0", "resource_id", U3)));
        okTask.put("placement_state", "COMPLETED");
        assertFalse(reminders.currentForMail(Map.of("event_key", "TASK_DUE:a1:" + due.toEpochMilli() + ":0", "resource_id", U3)));
        okTask.put("case_state", "COMPLETED");
        assertFalse(reminders.currentForMail(Map.of("event_key", "TASK_DUE:a1:" + due.toEpochMilli() + ":0", "resource_id", U3)));
        okTask.put("state", "SUBMITTED");
        assertFalse(reminders.currentForMail(Map.of("event_key", "TASK_DUE:a1:" + due.toEpochMilli() + ":0", "resource_id", U3)));

        // RSVP_DUE short parts, count==0, count==1
        assertFalse(reminders.currentForMail(Map.of("event_key", "RSVP_DUE:m1")));
        when(jdbc.queryForObject(contains("FROM workspace_meetings m"), eq(Integer.class), eq(U1), eq(2L), eq(U2)))
            .thenReturn(1, 0);
        assertTrue(reminders.currentForMail(Map.of("event_key", "RSVP_DUE:m1:2", "resource_id", U1, "recipient_id", U2)));
        assertFalse(reminders.currentForMail(Map.of("event_key", "RSVP_DUE:m1:2", "resource_id", U1, "recipient_id", U2)));

        // private task() & weekly() started_at null and cutoff
        Method taskMethod = NotificationReminders.class.getDeclaredMethod("task", Map.class);
        taskMethod.setAccessible(true);
        Map<String, Object> startedNull = new HashMap<>();
        startedNull.put("started_at", null);
        when(jdbc.queryForMap("SELECT started_at FROM notification_center_settings WHERE id=1")).thenReturn(startedNull);
        Map<String, Object> taskRow = new HashMap<>();
        taskRow.put("due_at", Timestamp.from(due));
        taskRow.put("group_id", U1);
        taskRow.put("term_id", U2);
        taskMethod.invoke(reminders, taskRow);

        when(jdbc.queryForMap("SELECT started_at FROM notification_center_settings WHERE id=1"))
            .thenReturn(Map.of("started_at", Timestamp.from(now.plusSeconds(200000))));
        taskMethod.invoke(reminders, taskRow);

        Method weeklyMethod = NotificationReminders.class.getDeclaredMethod("weekly");
        weeklyMethod.setAccessible(true);
        when(jdbc.queryForObject("SELECT report_cursor FROM notification_center_settings WHERE id=1", String.class)).thenReturn(null);
        when(jdbc.queryForList(contains("FROM internship_cases c JOIN placements p ON p.id=c.placement_id"), any(Object[].class))).thenReturn(List.of());
        when(jdbc.queryForMap("SELECT started_at FROM notification_center_settings WHERE id=1")).thenReturn(startedNull);
        weeklyMethod.invoke(reminders);
        when(jdbc.queryForMap("SELECT started_at FROM notification_center_settings WHERE id=1"))
            .thenReturn(Map.of("started_at", Timestamp.from(now)));
        weeklyMethod.invoke(reminders);
    }

    @Test
    void notificationServiceListEmailStateAndLegacyReadBranches() throws Exception {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        NotificationAccess access = mock(NotificationAccess.class);
        NotificationTargets targets = mock(NotificationTargets.class);
        var service = new NotificationService(jdbc, access, targets);
        Authentication user = auth(U1);
        when(access.self(user)).thenReturn(U1);
        when(jdbc.queryForObject(startsWith("SELECT COUNT(*) FROM notification_center_items"), eq(Long.class), eq(U1))).thenReturn(0L);
        when(jdbc.queryForList(startsWith("SELECT * FROM notification_center_items"),
            any(), any(), any(), any(), any(), any(), any(), any(), any(), any(), any(), any(), any(), any(), any(), any(), any()))
            .thenReturn(List.of());

        assertEquals(0, service.list(user, "all", "", null, null, "", null, 10).content().size());
        assertEquals(0, service.list(user, "unread", "chat", U2, U3, " hello ", 5L, 10).content().size());
        assertEquals(0, service.list(user, "read", "  ", null, null, "  ", null, 10).content().size());
        assertThrows(OperationFailure.class, () -> service.list(user, "bad", "", null, null, "", null, 10));
        assertThrows(OperationFailure.class, () -> service.list(user, "all", "", null, null, "", 0L, 10));

        // emailState via reflection
        Method emailState = NotificationService.class.getDeclaredMethod("emailState", Map.class);
        emailState.setAccessible(true);
        when(jdbc.queryForList(contains("notification_center_mail WHERE recipient_id=?"), eq(String.class), eq(U1), anyString()))
            .thenReturn(List.of("SENT"), List.of());
        Map<String, Object> chatNullCreated = new HashMap<>();
        chatNullCreated.put("source_type", "COLLAB");
        chatNullCreated.put("category", "chat");
        chatNullCreated.put("recipient_id", U1);
        chatNullCreated.put("owner_id", U2);
        chatNullCreated.put("created_at", null);
        assertEquals("HISTORY", emailState.invoke(service, chatNullCreated));

        chatNullCreated.put("created_at", Timestamp.from(Instant.parse("2026-06-10T10:05:00Z")));
        assertEquals("SENT", emailState.invoke(service, chatNullCreated));
        assertEquals("HISTORY", emailState.invoke(service, chatNullCreated));

        // legacyRead via reflection (all branches)
        Method legacyRead = NotificationService.class.getDeclaredMethod("legacyRead", Map.class, String.class);
        legacyRead.setAccessible(true);
        legacyRead.invoke(service, new HashMap<String, Object>(), U1);
        legacyRead.invoke(service, Map.of("source_type", "COLLAB", "source_id", U2), U1);
        legacyRead.invoke(service, Map.of("source_type", "NETWORK", "source_id", U2), U1);
        legacyRead.invoke(service, Map.of("source_type", "FREELANCE", "source_id", U2), U1);
        legacyRead.invoke(service, Map.of("source_type", "AUDIT", "source_id", U2), U1);
        verify(jdbc).update(contains("collaboration_notifications"), eq(U2), eq(U1));
        verify(jdbc).update(contains("network_notifications"), eq(U2), eq(U1));
        verify(jdbc).update(contains("freelance_notifications"), eq(U2), eq(U1));

        // NotificationConfig & NotificationController constructors
        var cfg = new NotificationConfig(true, true, false, true, "https://app.test///", "noreply@test");
        assertEquals("https://app.test", cfg.publicUrl());
        assertNotNull(new NotificationController(service, mock(NotificationPolicies.class)));
    }

    @Test
    void notificationProjectionReconcileReadAndAuditBranches() throws Exception {
        NotificationStore store = mock(NotificationStore.class);
        NotificationAccess access = mock(NotificationAccess.class);
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        var proj = new NotificationProjection(store, access, jdbc);

        Method reconcile = NotificationProjection.class.getDeclaredMethod("reconcileRead");
        reconcile.setAccessible(true);
        reconcile.invoke(proj);
        verify(jdbc, times(3)).update(startsWith("UPDATE notification_center_items"));

        Method projectAudit = NotificationProjection.class.getDeclaredMethod("projectAudit", Map.class);
        projectAudit.setAccessible(true);
        // action == null and resource_id == null
        projectAudit.invoke(proj, new HashMap<String, Object>());
        projectAudit.invoke(proj, Map.of("action", "ORG_MANDATE_GRANTED"));

        Instant now = Instant.parse("2026-06-10T10:00:00Z");
        Map<String, Object> revoked = new HashMap<>();
        revoked.put("id", U1);
        revoked.put("action", "ORG_MANDATE_REVOKED");
        revoked.put("resource_id", U2);
        revoked.put("created_at", Timestamp.from(now));
        when(jdbc.queryForObject(contains("org_notification_outbox"), eq(Integer.class), eq(U2), any(), any())).thenReturn(1, 0);
        when(jdbc.queryForList(eq("SELECT subject_user_id FROM organization_mandates WHERE id=?"), eq(String.class), eq(U2)))
            .thenReturn(List.of(U3));
        projectAudit.invoke(proj, revoked);
        verify(store, never()).insert(any(), any(), any(), anyBoolean());
        projectAudit.invoke(proj, revoked);
        verify(store, times(1)).insert(eq(U3), any(), isNull(), eq(true));

        Map<String, Object> ctxAssign = new HashMap<>(revoked);
        ctxAssign.put("action", "CONTEXT_ASSIGNMENT_GRANTED");
        when(jdbc.queryForList(eq("SELECT user_id FROM internship_context_assignments WHERE id=?"), eq(String.class), eq(U2)))
            .thenReturn(List.of(U3));
        projectAudit.invoke(proj, ctxAssign);
        verify(store, times(2)).insert(eq(U3), any(), isNull(), eq(true));
    }

    @Test
    @SuppressWarnings("unchecked")
    void collaborationServiceNotificationsBranches() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        GroupConversationOwner owners = mock(GroupConversationOwner.class);
        AuditService audit = mock(AuditService.class);
        CollaborationPageCursors pages = mock(CollaborationPageCursors.class);
        GroupConversationIdentity ids = mock(GroupConversationIdentity.class);
        ConversationResources res = mock(ConversationResources.class);
        ObjectProvider<FileReadPort> files = mock(ObjectProvider.class);
        var collab = new CollaborationService(jdbc, owners, audit, pages, ids, res, files);

        Authentication user = auth(U1);
        when(jdbc.queryForObject(startsWith("SELECT COUNT(*) FROM collaboration_notifications"), eq(Long.class), eq(U1))).thenReturn(2L);
        when(pages.anchor(eq(user), eq("INBOX"), eq("SELF"), eq("ALL"), isNull())).thenReturn(null);
        when(pages.anchor(eq(user), eq("INBOX"), eq("SELF"), eq("UNREAD"), eq("cur1"))).thenReturn("2026-06-10T10:00:00Z|" + U2);
        Map<String, Object> row = new HashMap<>();
        row.put("id", U2);
        row.put("notification_type", "GROUP_MESSAGE");
        row.put("resource_type", "GROUP");
        row.put("resource_id", U3);
        row.put("safe_title", "Tin nhan moi");
        row.put("created_at", Timestamp.from(Instant.parse("2026-06-10T09:00:00Z")));
        row.put("read_at", null);
        row.put("version", 1L);
        when(jdbc.queryForList(startsWith("SELECT * FROM collaboration_notifications"), any(Object[].class)))
            .thenReturn(new ArrayList<>(List.of(row)), new ArrayList<>(List.of(row, row)));
        when(pages.next(eq(user), eq("INBOX"), eq("SELF"), eq("UNREAD"), anyString())).thenReturn("next-cur");

        var inbox1 = collab.notifications(user, null, 5, false);
        assertEquals(1, inbox1.page().content().size());
        assertNull(inbox1.page().nextCursor());

        var inbox2 = collab.notifications(user, "cur1", 1, true);
        assertEquals(1, inbox2.page().content().size());
        assertEquals("next-cur", inbox2.page().nextCursor());
    }
}
