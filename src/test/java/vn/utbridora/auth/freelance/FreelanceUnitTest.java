package vn.utbridora.auth.freelance;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.PreparedStatementCreator;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.PlatformTransactionManager;
import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.collaboration.CollaborationPageCursors;
import vn.utbridora.auth.collaboration.GroupConversationOwner;
import vn.utbridora.auth.notifications.NotificationConfig;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.operations.OperationLedger;
import vn.utbridora.auth.security.AppPrincipal;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class FreelanceUnitTest {
    private static final String U1 = "11111111-1111-4111-8111-111111111111";
    private static final String U2 = "22222222-2222-4222-8222-222222222222";
    private static final String U3 = "33333333-3333-4333-8333-333333333333";
    private static final String U4 = "44444444-4444-4444-8444-444444444444";
    private static final String U5 = "55555555-5555-4555-8555-555555555555";

    private static Authentication auth(String userId) {
        var t = new TestingAuthenticationToken(new AppPrincipal(userId, "u@example.test", null, 1L, List.of()), "n/a");
        t.setAuthenticated(true);
        return t;
    }

    @Test
    @SuppressWarnings("unchecked")
    void freelanceStoreRowAndLockAgreementProjects() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        var store = new FreelanceStore(jdbc, mock(FreelanceAuthority.class), mock(OperationLedger.class),
            mock(AuditService.class), mock(ObjectProvider.class));

        store.lockAgreementProjects(List.of());
        verifyNoInteractions(jdbc);

        when(jdbc.query(any(PreparedStatementCreator.class), any(RowMapper.class))).thenReturn(List.of(U1));
        when(jdbc.queryForList(contains("FROM freelance_projects WHERE id=? FOR UPDATE"), eq(U1)))
            .thenReturn(List.of(Map.of("id", U1)));
        store.lockAgreementProjects(List.of(U2));

        for (String table : List.of("freelance_projects", "freelance_applications", "freelance_offers",
            "freelance_agreements", "freelance_project_assignments")) {
            when(jdbc.queryForList(eq("SELECT * FROM " + table + " WHERE id=? FOR UPDATE"), eq(U1)))
                .thenReturn(List.of(Map.of("id", U1)));
            assertEquals(U1, store.row(table, U1).get("id"));
        }
        when(jdbc.queryForList(eq("SELECT * FROM freelance_projects WHERE id=? FOR UPDATE"), eq(U2)))
            .thenReturn(List.of());
        assertThrows(OperationFailure.class, () -> store.row("freelance_projects", U2));
        assertThrows(IllegalArgumentException.class, () -> store.row("unknown_table", U1));
    }

    @Test
    @SuppressWarnings("unchecked")
    void freelanceReadsProjectsAndAssignmentsAllBranches() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        FreelanceAuthority fAuth = mock(FreelanceAuthority.class);
        FreelanceStore store = spy(new FreelanceStore(jdbc, fAuth, mock(OperationLedger.class),
            mock(AuditService.class), mock(ObjectProvider.class)));
        CollaborationPageCursors cursors = mock(CollaborationPageCursors.class);
        var reads = new FreelanceReads(store, cursors);
        Authentication user = auth(U1);

        // Invalid mode
        assertThrows(OperationFailure.class, () -> reads.projects(user, "BAD", null, 10));

        // PUBLIC mode covering source=false, published_revision=null, state!=PUBLISHED, applyFrom in future, visible + nextCursor
        when(jdbc.queryForList(contains("p.published_revision IS NOT NULL"), any(Object[].class)))
            .thenReturn(List.of(Map.of("id", U1), Map.of("id", U2), Map.of("id", U3), Map.of("id", U4), Map.of("id", U5)));
        Map<String, Object> p1 = new HashMap<>(Map.of("id", U1, "published_revision", 1L));
        Map<String, Object> p2 = new HashMap<>(); p2.put("id", U2); p2.put("published_revision", null);
        Map<String, Object> p3 = new HashMap<>(Map.of("id", U3, "published_revision", 1L));
        Map<String, Object> p4 = new HashMap<>(Map.of("id", U4, "published_revision", 1L));
        Map<String, Object> p5 = new HashMap<>(Map.of("id", U5, "published_revision", 1L));
        doNothing().when(store).expire(any());
        doReturn(p1).when(store).project(U1);
        doReturn(p2).when(store).project(U2);
        doReturn(p3).when(store).project(U3);
        doReturn(p4).when(store).project(U4);
        doReturn(p5).when(store).project(U5);

        when(fAuth.source(p1)).thenReturn(false);
        when(fAuth.source(p2)).thenReturn(true);
        when(fAuth.source(p3)).thenReturn(true);
        when(fAuth.source(p4)).thenReturn(true);
        when(fAuth.source(p5)).thenReturn(true);

        Instant now = Instant.now();
        var pastTerms = new FreelanceInputs.Terms(UUID.fromString(U2), "Title", "Scope", "Deliv", "Acc",
            List.of("JAVA"), 2, now.minusSeconds(3600), now.plusSeconds(3600), now.plusSeconds(7200),
            now.plusSeconds(86400), "1000", "VND");
        var futureTerms = new FreelanceInputs.Terms(UUID.fromString(U2), "Title", "Scope", "Deliv", "Acc",
            List.of("JAVA"), 2, now.plusSeconds(3600), now.plusSeconds(7200), now.plusSeconds(10800),
            now.plusSeconds(86400), "1000", "VND");

        Map<String, Object> r3 = Map.of("id", U3, "state", "CLOSED");
        Map<String, Object> r4 = Map.of("id", U4, "state", "PUBLISHED");
        Map<String, Object> r5 = Map.of("id", U5, "state", "PUBLISHED");
        doReturn(r3).when(store).revision(p3, 1L);
        doReturn(r4).when(store).revision(p4, 1L);
        doReturn(r5).when(store).revision(p5, 1L);
        doReturn(pastTerms).when(store).terms(r3);
        doReturn(futureTerms).when(store).terms(r4);
        doReturn(pastTerms).when(store).terms(r5);
        doReturn(Map.of("id", U5)).when(store).publicView(any());

        var pubRes = reads.projects(user, "PUBLIC", null, 10);
        assertEquals(1, ((List<?>) pubRes.get("content")).size());
        assertNull(pubRes.get("nextCursor"));

        // REVIEW mode with limit=1 triggering nextCursor + review=true & false
        when(jdbc.queryForList(contains("r.state='UNDER_REVIEW'"), eq(U1), any(), any()))
            .thenReturn(List.of(Map.of("id", U1), Map.of("id", U2), Map.of("id", U3)));
        when(fAuth.review(user, p1)).thenReturn(false);
        when(fAuth.review(user, p2)).thenReturn(true);
        doReturn(Map.of("id", U2)).when(store).projectView(any(), any());
        when(cursors.next(eq(user), eq("FREELANCE_PROJECTS"), eq("SELF"), eq("REVIEW"), eq(U2))).thenReturn("cur-next");
        var revRes = reads.projects(user, "REVIEW", null, 1);
        assertEquals(1, ((List<?>) revRes.get("content")).size());
        assertEquals("cur-next", revRes.get("nextCursor"));

        // MINE mode with manage=true & false
        when(jdbc.queryForList(contains("organization_mandates m"), eq(U1), eq(U1), any(), any()))
            .thenReturn(List.of(Map.of("id", U1), Map.of("id", U2)));
        when(fAuth.manage(user, p1)).thenReturn(false);
        when(fAuth.manage(user, p2)).thenReturn(true);
        var mineRes = reads.projects(user, "MINE", null, 10);
        assertEquals(1, ((List<?>) mineRes.get("content")).size());

        // assignments() with memberSearch null and non-null, canAmend branches
        Map<String, Object> proj = Map.of("id", U1, "enterprise_org_id", U2, "school_org_id", U3, "term_id", U4);
        doReturn(proj).when(store).project(U1);
        Map<String, Object> root = Map.of("id", U5, "valid_from", Timestamp.from(now), "valid_until", Timestamp.from(now.plusSeconds(3600)));
        when(fAuth.mandate(user, U2, "FREELANCE_PROJECT_DELEGATE")).thenReturn(root);
        when(jdbc.queryForMap(contains("AS enterpriseName"), eq(U3), eq(U4), eq(U2)))
            .thenReturn(Map.of("enterpriseName", "E", "schoolName", "S", "termCode", "T"));
        when(jdbc.queryForObject(startsWith("SELECT COUNT(DISTINCT u.id)"), eq(Long.class), any(), any(), any(), any())).thenReturn(1L);
        when(jdbc.queryForList(startsWith("SELECT DISTINCT u.id"), any(), any(), any(), any(), any())).thenReturn(List.of());
        Map<String, Object> a1 = new HashMap<>(Map.of("active", true, "grantedBy", U1, "rootMandateId", U5));
        Map<String, Object> a2 = new HashMap<>(Map.of("active", false, "grantedBy", U1, "rootMandateId", U5));
        Map<String, Object> a3 = new HashMap<>(Map.of("active", true, "grantedBy", U2, "rootMandateId", U5));
        Map<String, Object> a4 = new HashMap<>(Map.of("active", true, "grantedBy", U1, "rootMandateId", U2));
        when(jdbc.queryForList(contains("FROM freelance_project_assignments g"), eq(U1)))
            .thenReturn(List.of(a1, a2, a3, a4));

        var assign1 = reads.assignments(user, U1, null, 0);
        var content = (List<Map<String, Object>>) assign1.get("content");
        assertTrue(Boolean.TRUE.equals(content.get(0).get("canAmend")));
        assertFalse(Boolean.TRUE.equals(content.get(1).get("canAmend")));
        assertFalse(Boolean.TRUE.equals(content.get(2).get("canAmend")));
        assertFalse(Boolean.TRUE.equals(content.get(3).get("canAmend")));
        assertNotNull(reads.assignments(user, U1, "abc", 0));
    }

    @Test
    @SuppressWarnings("unchecked")
    void workspaceNoticeMailTargetAllBranches() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        FreelanceStore store = new FreelanceStore(jdbc, mock(FreelanceAuthority.class), mock(OperationLedger.class),
            mock(AuditService.class), mock(ObjectProvider.class));
        GroupConversationOwner owners = mock(GroupConversationOwner.class);
        PlatformTransactionManager tx = mock(PlatformTransactionManager.class);
        var mail = new WorkspaceNoticeMail(store, owners, false, tx);
        mail.setNotificationCenter(new NotificationConfig(true, false, false, false, "https://a.test", "a@test"));
        Authentication user = auth(U1);

        // empty rows
        when(jdbc.queryForList(contains("FROM workspace_notice_events e"), eq(U1))).thenReturn(List.of());
        assertNull(mail.target(user, U1));

        // wrong recipient
        when(jdbc.queryForList(contains("FROM workspace_notice_events e"), eq(U1)))
            .thenReturn(List.of(Map.of("recipient_id", U2)));
        assertNull(mail.target(user, U1));

        // DIGEST opted=false, canSend=false, unread=0, unread=1 -> GROUP
        Map<String, Object> digestNotice = new HashMap<>();
        digestNotice.put("recipient_id", U1);
        digestNotice.put("owner_type", "GROUP");
        digestNotice.put("owner_id", U3);
        digestNotice.put("kind", "DIGEST");
        digestNotice.put("conversation_id", U4);
        digestNotice.put("window_start", Timestamp.from(Instant.now()));
        digestNotice.put("window_end", Timestamp.from(Instant.now().plusSeconds(900)));
        when(jdbc.queryForList(contains("FROM workspace_notice_events e"), eq(U1))).thenReturn(List.of(digestNotice));

        var accessNoSend = new GroupConversationOwner.Access(U3, "Label", U1, U2, U4, false, List.of(), "GROUP");
        var accessSend = new GroupConversationOwner.Access(U3, "Label", U1, U2, U4, true, List.of(), "GROUP");
        when(owners.require(user, "GROUP", U3)).thenReturn(accessNoSend);
        when(jdbc.queryForObject(contains("chat_digest"), eq(Boolean.class), eq(U1), eq(false))).thenReturn(false, true, true, true);
        assertNull(mail.target(user, U1)); // opted false
        assertNull(mail.target(user, U1)); // canSend false

        when(owners.require(user, "GROUP", U3)).thenReturn(accessSend);
        when(jdbc.queryForObject(contains("FROM collaboration_messages m"), eq(Long.class), any(), any(), any(), any(), any()))
            .thenReturn(0L, 2L);
        assertNull(mail.target(user, U1)); // unread == 0
        assertEquals(new WorkspaceNoticeMail.Target("GROUP", U3), mail.target(user, U1));

        // IMPORTANT: opted=false, SCREENING_CASE (0, 1), MEETING (0, 1), OTHER
        Map<String, Object> imp = new HashMap<>(digestNotice);
        imp.put("kind", "IMPORTANT");
        imp.put("resource_id", U5);
        imp.put("source_version", 1L);
        imp.put("schedule_version", 1L);
        imp.put("resource_type", "SCREENING_CASE");
        imp.put("owner_type", "SCREENING_CASE");
        when(owners.require(user, "SCREENING_CASE", U3))
            .thenReturn(new GroupConversationOwner.Access(U3, "L", U1, U2, U4, true, List.of(), "SCREENING_CASE"));
        when(jdbc.queryForList(contains("FROM workspace_notice_events e"), eq(U1))).thenReturn(List.of(imp));
        when(jdbc.queryForObject(contains("important_email"), eq(Boolean.class), eq(U1), eq(true))).thenReturn(false, true, true, true, true, true);
        assertNull(mail.target(user, U1)); // opted false

        when(jdbc.queryForObject(contains("FROM screening_cases"), eq(Integer.class), eq(U5), eq(1L))).thenReturn(0, 1);
        assertNull(mail.target(user, U1));
        assertEquals(new WorkspaceNoticeMail.Target("SCREENING_CASE", U3), mail.target(user, U1));

        imp.put("resource_type", "MEETING");
        imp.put("owner_type", "FREELANCE_AGREEMENT");
        when(owners.require(user, "FREELANCE_AGREEMENT", U3))
            .thenReturn(new GroupConversationOwner.Access(U3, "L", U1, U2, U4, true, List.of(), "FREELANCE_AGREEMENT"));
        when(jdbc.queryForObject(contains("FROM workspace_meetings m"), eq(Integer.class), eq(U5), eq(1L), eq(U1))).thenReturn(0, 1);
        assertNull(mail.target(user, U1));
        assertEquals(new WorkspaceNoticeMail.Target("AGREEMENT", U3), mail.target(user, U1));

        imp.put("resource_type", "UNKNOWN");
        assertNull(mail.target(user, U1));

        // OperationFailure denied (404 -> null, 500 -> rethrow)
        when(owners.require(user, "FREELANCE_AGREEMENT", U3))
            .thenThrow(new OperationFailure(404, "RESOURCE_NOT_FOUND", "nf", null))
            .thenThrow(new OperationFailure(500, "INTERNAL", "err", null));
        assertNull(mail.target(user, U1));
        assertThrows(OperationFailure.class, () -> mail.target(user, U1));
    }
}
