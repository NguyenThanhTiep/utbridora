package vn.utbridora.auth.modules.internship.ai;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.transaction.support.TransactionCallback;
import org.springframework.transaction.support.TransactionTemplate;
import vn.utbridora.auth.modules.internship.domain.WorkspaceRuleException;
import vn.utbridora.auth.modules.internship.infrastructure.WorkspaceAuthority;
import vn.utbridora.auth.security.AppPrincipal;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class AiWorkflowAssistServiceTest {
    private final JdbcTemplate jdbc = mock(JdbcTemplate.class);
    private final WorkspaceAuthority authority = mock(WorkspaceAuthority.class);
    private final TransactionTemplate tx = mock(TransactionTemplate.class);

    @Test
    void synthesizesStudentWeeklyReportLocallyAndBlocksNonOwners() {
        UUID caseId = UUID.fromString("00000000-0000-4000-8000-000000000010");
        var auth = new TestingAuthenticationToken(new AppPrincipal("sv-1", "sv1@demo.test", null, 1, List.of()), null, "ROLE_STUDENT");
        when(jdbc.queryForList(contains("FROM internship_cases"), eq(caseId.toString()), eq("sv-1")))
            .thenReturn(List.of(Map.of("id", caseId.toString())));
        when(jdbc.queryForList(contains("FROM internship_task_assignments"), eq(caseId.toString()), eq("sv-1")))
            .thenReturn(List.of(
                Map.of("title", "Thiết kế giao diện báo cáo", "state", "COMPLETED", "due_at", java.sql.Timestamp.from(Instant.now().plus(2, ChronoUnit.DAYS))),
                Map.of("title", "Bổ sung minh chứng đo đạc", "state", "REVISION_REQUIRED", "due_at", java.sql.Timestamp.from(Instant.now().minus(1, ChronoUnit.DAYS))),
                Map.of("title", "Viết kiểm thử tích hợp", "state", "NEW", "due_at", java.sql.Timestamp.from(Instant.now().plus(4, ChronoUnit.DAYS)))
            ));

        var service = new AiWorkflowAssistService(jdbc, authority, tx, false, "gemini", "unused", "gemini-3.5-flash-lite", "http://localhost:11434", "qwen2.5:7b", 5000);
        var draft = service.weeklyReportDraft(auth, caseId);

        assertEquals("local-db", draft.mode());
        assertEquals(3, draft.taskCount());
        assertTrue(draft.completedWork().contains("Thiết kế giao diện báo cáo"));
        assertTrue(draft.difficulties().contains("Bổ sung minh chứng đo đạc"));
        assertTrue(draft.nextPlan().contains("Viết kiểm thử tích hợp"));

        var intruder = new TestingAuthenticationToken(new AppPrincipal("sv-2", "sv2@demo.test", null, 1, List.of()), null, "ROLE_STUDENT");
        when(jdbc.queryForList(contains("FROM internship_cases"), eq(caseId.toString()), eq("sv-2"))).thenReturn(List.of());
        assertThrows(WorkspaceRuleException.class, () -> service.weeklyReportDraft(intruder, caseId));
    }

    @Test
    void mentorSubmissionReviewFallsBackLocallyWhenExternalLlmDisabled() {
        UUID groupId = UUID.fromString("00000000-0000-4000-8000-000000000020");
        UUID subId = UUID.fromString("00000000-0000-4000-8000-000000000021");
        var auth = new TestingAuthenticationToken(new AppPrincipal("mentor-1", "m@demo.test", null, 1, List.of()), null, "ROLE_ENTERPRISE");
        when(tx.execute(any())).thenAnswer(inv -> {
            TransactionCallback<?> cb = inv.getArgument(0);
            return cb.doInTransaction(null);
        });
        var selected = new WorkspaceAuthority.Assignment(
            "assign-1", "MENTOR", "mentor-1",
            new WorkspaceAuthority.Scope("sch-1", "ent-1", "term-1", groupId.toString(), null),
            true, Instant.now().minus(1, ChronoUnit.DAYS), Instant.now().plus(30, ChronoUnit.DAYS),
            1L, "hr-1", "REF-1"
        );
        when(authority.selected(auth)).thenReturn(selected);
        when(jdbc.queryForList(contains("FROM internship_submissions"), eq(subId.toString()))).thenReturn(List.of(Map.of(
            "group_id", groupId.toString(),
            "title", "Lập bảng đối chiếu số liệu",
            "description", "Nộp bảng đối chiếu đầy đủ",
            "version_no", 2,
            "note", "Em liên hệ anh Trần Minh Tuấn 0912345678 đã hoàn thiện bản v2 đầy đủ.",
            "url", "https://example.test/v2",
            "late_flag", false
        )));

        var service = new AiWorkflowAssistService(jdbc, authority, tx, false, "gemini", "unused-key", "gemini-3.5-flash-lite", "http://localhost:11434", "qwen2.5:7b", 5000);
        var res = service.submissionReviewDraft(auth, subId, new AiWorkflowAssistService.SubmissionReviewRequest("ACCEPT"));

        assertEquals("local-fallback", res.mode());
        assertEquals("ACCEPT", res.suggestedVerdict());
        assertTrue(res.comment().contains("v2"));
        assertTrue(res.privacySummary().contains("che"));
    }
}
