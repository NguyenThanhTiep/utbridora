package vn.utbridora.auth.modules.internship.ai;

import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import vn.utbridora.auth.modules.internship.domain.WorkspaceRuleException;
import vn.utbridora.auth.modules.internship.domain.WorkspaceScope;
import vn.utbridora.auth.modules.internship.infrastructure.WorkspaceAuthority;
import vn.utbridora.auth.modules.internship.infrastructure.WorkspaceRuntime;
import vn.utbridora.auth.modules.internship.infrastructure.WorkspaceRuntime.GroupRoster;
import vn.utbridora.auth.modules.internship.infrastructure.WorkspaceRuntime.GroupStudent;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class Qa01AiGroupProgressTest {
    private final JdbcTemplate jdbc = mock(JdbcTemplate.class);
    private final WorkspaceAuthority authority = mock(WorkspaceAuthority.class);
    private final WorkspaceRuntime runtime = mock(WorkspaceRuntime.class);
    private final Authentication actor = mock(Authentication.class);
    private final UUID group = UUID.randomUUID(), school = UUID.randomUUID(),
        enterprise = UUID.randomUUID(), term = UUID.randomUUID();
    private final UUID first = UUID.randomUUID(), second = UUID.randomUUID(), third = UUID.randomUUID();
    private final Instant now = Instant.parse("2027-01-02T00:00:00Z");
    private final Instant past = now.minusSeconds(3600);
    private final AiTaskPlannerService service = new AiTaskPlannerService(jdbc, runtime, authority, null, null, null, null);

    @Test
    void AR01_missingGroupStopsBeforeRosterRead() {
        when(jdbc.queryForList(contains("FROM internship_groups"), eq(group.toString()))).thenReturn(List.of());
        var error = assertThrows(WorkspaceRuleException.class, () -> service.progress(actor, group));
        assertEquals(WorkspaceRuleException.Kind.NOT_FOUND, error.kind());
        verifyNoInteractions(runtime);
        verify(jdbc).queryForList(contains("FROM internship_groups"), eq(group.toString()));
        verifyNoMoreInteractions(jdbc);
    }

    @Test
    void AR02_deniedGroupStopsBeforeProgressRead() {
        groupExists();
        var error = assertThrows(WorkspaceRuleException.class, () -> service.progress(actor, group));
        assertEquals(WorkspaceRuleException.Kind.DENIED, error.kind());
        verify(authority).canReadScope(same(actor), eq(new WorkspaceScope(enterprise, school, term)), eq(group));
        verifyNoInteractions(runtime);
        verify(jdbc).queryForList(contains("FROM internship_groups"), eq(group.toString()));
        verifyNoMoreInteractions(jdbc);
    }

    @Test
    void AR03_countsEachStateAndUsesRosterLabelFallbacks() {
        ready(List.of(row(first, "NEW", past, "new"), row(first, "IN_PROGRESS", past, "open"),
            row(first, "SUBMITTED", past, "submitted"), row(second, "REVISION_REQUIRED", past, "revise"),
            row(second, "COMPLETED", past, "complete")));
        var result = progress();
        assertEquals(group, result.groupId());
        assertEquals(5, result.totalAssignments());
        assertEquals(List.of(1, 1, 1, 1, 1, 3), List.of(result.newCount(), result.inProgressCount(),
            result.submittedCount(), result.revisionCount(), result.completedCount(), result.overdueCount()));
        assertEquals(3, result.students().size());
        assertEquals(new AiTaskPlannerService.StudentProgress(first, "Roster name", 2, 1, 0, 0, 2), result.students().get(0));
        assertEquals(new AiTaskPlannerService.StudentProgress(second, "ST02", 0, 0, 1, 1, 1), result.students().get(1));
        assertEquals(new AiTaskPlannerService.StudentProgress(third, "Sinh viên 3", 0, 0, 0, 0, 0),
            result.students().get(2));
    }

    @Test
    void AR04_routesSubmittedToReviewAndOpenNearDueToAlert() {
        Instant soon = now.plusSeconds(48 * 3600);
        Instant later = soon.plusSeconds(1);
        var review = row(first, "SUBMITTED", past, "review");
        var due = row(second, "NEW", soon, "due");
        ready(List.of(review, due, row(first, "COMPLETED", past, "closed"), row(first, "IN_PROGRESS", later, "far")));
        var result = progress();
        assertEquals(List.of(new AiTaskPlannerService.PendingReview((UUID) review.get("task_id"), "review",
            past, "Roster name")), result.pendingReviews());
        assertEquals(List.of(new AiTaskPlannerService.TaskAlert((UUID) due.get("task_id"), "due",
            soon, "ST02", "NEW", false)), result.dueAlerts());
    }

    @Test
    void AR05_capsReminderTextButKeepsAllDueAlerts() {
        var rows = new ArrayList<Map<String, Object>>();
        for (int n = 0; n < 11; n++) rows.add(row(first, "IN_PROGRESS", past, "fixture-task-" + (char)('A' + n)));
        ready(rows);
        var result = progress();
        assertEquals(11, result.dueAlerts().size());
        assertTrue(result.dueAlerts().stream().allMatch(AiTaskPlannerService.TaskAlert::overdue));
        assertEquals(11, result.overdueCount());
        var lines = result.reminderDraft().lines().toList();
        assertEquals(12, lines.size());
        for (int n = 0; n < 10; n++) {
            assertTrue(lines.get(n + 1).startsWith((n + 1) + ". fixture-task-" + (char) ('A' + n) + " — Roster name"));
        }
        assertEquals("… và 1 lượt khác trên Bảng công việc.", lines.getLast());
    }

    private AiTaskPlannerService.GroupProgressResponse progress() {
        try (var instant = mockStatic(Instant.class, CALLS_REAL_METHODS)) {
            instant.when(Instant::now).thenReturn(now);
            return service.progress(actor, group);
        }
    }

    private void groupExists() {
        when(jdbc.queryForList(contains("FROM internship_groups"), eq(group.toString())))
            .thenReturn(List.of(Map.of("enterprise_org_id", enterprise, "school_org_id", school, "term_id", term)));
    }

    private void ready(List<Map<String, Object>> rows) {
        groupExists();
        var assignment = mock(WorkspaceAuthority.Assignment.class);
        when(assignment.kind()).thenReturn("MENTOR");
        when(authority.selected(actor)).thenReturn(assignment);
        when(authority.canReadScope(same(actor), eq(new WorkspaceScope(enterprise, school, term)), eq(group))).thenReturn(true);
        when(runtime.groupRoster(actor, group)).thenReturn(new GroupRoster(group, 1, List.of(
            new GroupStudent(first, " Roster name ", "IN_PROGRESS", "ST01"),
            new GroupStudent(second, " ", "IN_PROGRESS", " ST02 "),
            new GroupStudent(third, null, "IN_PROGRESS", null)), List.of(), Map.of()));
        when(jdbc.queryForList(contains("FROM internship_task_assignments"), eq(group.toString()))).thenReturn(rows);
    }

    private Map<String, Object> row(UUID studentCase, String state, Instant due, String title) {
        Object value = "NEW".equals(state) ? LocalDateTime.ofInstant(due, ZoneOffset.UTC) : Timestamp.from(due);
        return Map.of("case_id", studentCase, "task_id", UUID.randomUUID(), "state", state, "due_at", value,
            "title", title, "priority", "NORMAL");
    }
}
