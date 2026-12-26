package vn.utbridora.auth.partner;

import java.util.List;
import java.util.Map;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import vn.utbridora.auth.security.AppPrincipal;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static vn.utbridora.auth.partner.AssistantController.Chat;

class AssistantLiveStatsServiceTest {
    private final JdbcTemplate jdbc = mock(JdbcTemplate.class);
    private final AssistantKnowledge knowledge = new AssistantKnowledge(jdbc);
    private final AssistantLiveStatsService service = new AssistantLiveStatsService(jdbc);

    @Test
    void answersStudentTaskCountsLocallyWithoutExternalLlm() {
        var principal = new AppPrincipal("student-1", "sv@demo.test", null, 1, List.of());
        var ctx = knowledge.portalContext(Set.of("STUDENT"), "/thuc-tap/nhiem-vu", "student-tasks", null);
        when(jdbc.queryForList(contains("FROM internship_task_assignments"), eq("student-1"))).thenReturn(List.of(
            Map.of("state", "IN_PROGRESS", "is_overdue", 1),
            Map.of("state", "REVISION_REQUIRED", "is_overdue", 0),
            Map.of("state", "COMPLETED", "is_overdue", 0)
        ));
        when(jdbc.queryForObject(contains("FROM internship_invitations"), eq(Long.class), eq("student-1"))).thenReturn(1L);

        var answer = service.tryAnswer(principal, ctx, new Chat("Mình còn mấy nhiệm vụ chưa nộp?", List.of(), null, "/thuc-tap/nhiem-vu", "student-tasks", null));

        assertTrue(answer.isPresent());
        assertEquals("local-db", answer.get().mode());
        assertEquals("LIVE_STATS_STUDENT", answer.get().intent());
        assertTrue(answer.get().reply().contains("3 nhiệm vụ"));
        assertTrue(answer.get().reply().contains("1 nhiệm vụ đang quá hạn"));
        assertEquals("/thuc-tap/nhiem-vu", answer.get().actions().getFirst().target());
    }

    @Test
    void ignoresHowToQuestionsSoGuidanceEngineHandlesThem() {
        var principal = new AppPrincipal("mentor-1", "mentor@demo.test", null, 1, List.of());
        var ctx = knowledge.portalContext(Set.of("ENTERPRISE"), "/workspace/internship/groups", "internship", "MENTOR");

        var answer = service.tryAnswer(principal, ctx, new Chat("Dùng @chatbot xem tiến độ, nhắc hạn và chờ duyệt thế nào?", List.of(), null, "/workspace/internship/groups", "internship", "MENTOR"));

        assertTrue(answer.isEmpty());
        verifyNoInteractions(jdbc);
    }

    @Test
    void answersMentorPendingReviewsAndOverdueCountsLocally() {
        var principal = new AppPrincipal("mentor-1", "mentor@demo.test", null, 1, List.of());
        var ctx = knowledge.portalContext(Set.of("ENTERPRISE"), "/workspace/internship/groups", "internship", "MENTOR");
        when(jdbc.queryForObject(contains("FROM internship_context_assignments"), eq(Long.class), eq("mentor-1"))).thenReturn(2L);
        when(jdbc.queryForObject(contains("FROM mentor_invitation_refs"), eq(Long.class), eq("mentor-1"), eq("mentor@demo.test"))).thenReturn(0L);
        when(jdbc.queryForList(contains("FROM internship_task_assignments"), eq("mentor-1"))).thenReturn(List.of(
            Map.of("state", "SUBMITTED", "is_overdue", 0),
            Map.of("state", "SUBMITTED", "is_overdue", 0),
            Map.of("state", "NEW", "is_overdue", 1)
        ));

        var answer = service.tryAnswer(principal, ctx, new Chat("Tôi đang hướng dẫn bao nhiêu nhóm và có bài nào chờ nhận xét?", List.of(), null, "/workspace/internship/groups", "internship", "MENTOR"));

        assertTrue(answer.isPresent());
        assertEquals("local-db", answer.get().mode());
        assertTrue(answer.get().reply().contains("2 nhóm đang phụ trách"));
        assertTrue(answer.get().reply().contains("Bài nộp đang chờ Mentor nhận xét: 2"));
        assertTrue(answer.get().reply().contains("1 lượt đang quá hạn"));
        assertEquals("/workspace/internship/groups", answer.get().actions().getFirst().target());
    }
}
