package vn.utbridora.auth.modules.internship.ai;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.TestingAuthenticationToken;
import vn.utbridora.auth.modules.internship.domain.WorkspaceRuleException;
import vn.utbridora.auth.security.AppPrincipal;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class AiWorkflowAssistServiceTest {
    private final JdbcTemplate jdbc = mock(JdbcTemplate.class);
    private final AiReviewDraftAccess reviews = mock(AiReviewDraftAccess.class);

    @Test
    void synthesizesStudentWeeklyReportLocallyAndBlocksNonOwners() {
        UUID caseId = UUID.fromString("00000000-0000-4000-8000-000000000010");
        var auth = new TestingAuthenticationToken(new AppPrincipal("sv-1", "sv1@demo.test", null, 1, List.of()), null, "ROLE_STUDENT");
        when(jdbc.queryForList(contains("FROM internship_cases"), eq(caseId.toString()), eq("sv-1")))
            .thenReturn(List.of(Map.of("id", caseId.toString())));
        when(jdbc.queryForList(contains("WITH own AS"), eq(caseId.toString()), eq("sv-1"), any(), any()))
            .thenReturn(List.of(
                Map.of("assignment_id", "a1", "title", "Thiết kế giao diện báo cáo", "event_kind", "ACCEPT", "event_at", Instant.now(), "version_no", 1),
                Map.of("assignment_id", "a2", "title", "Bổ sung minh chứng đo đạc", "event_kind", "REQUEST_REVISION", "event_at", Instant.now(), "version_no", 1),
                Map.of("assignment_id", "a3", "title", "Viết kiểm thử tích hợp", "event_kind", "ASSIGNED", "event_at", Instant.now(), "version_no", 0)
            ));

        var service = new AiWorkflowAssistService(jdbc, reviews, vn.utbridora.auth.ai.AiTestConnections.disabled(), org.mockito.Mockito.mock(vn.utbridora.auth.modules.internship.ai.StudentAssistAccess.class));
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
        when(reviews.submission(auth, subId)).thenReturn(new AiReviewDraftAccess.SubmissionContent(
            "Lập bảng đối chiếu số liệu", "Nộp bảng đối chiếu đầy đủ", 2,
            "Em liên hệ anh Trần Minh Tuấn 0912345678 đã hoàn thiện bản v2 đầy đủ.", false));

        var service = new AiWorkflowAssistService(jdbc, reviews, vn.utbridora.auth.ai.AiTestConnections.disabled(), org.mockito.Mockito.mock(vn.utbridora.auth.modules.internship.ai.StudentAssistAccess.class));
        var res = service.submissionReviewDraft(auth, subId, new AiWorkflowAssistService.SubmissionReviewRequest("ACCEPT"));

        assertEquals("local-fallback", res.mode());
        assertEquals("ACCEPT", res.suggestedVerdict());
        assertTrue(res.comment().contains("v2"));
        assertTrue(res.privacySummary().contains("che"));
    }
}
