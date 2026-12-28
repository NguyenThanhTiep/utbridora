package vn.utbridora.auth.partner;

import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import vn.utbridora.auth.security.AppPrincipal;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static vn.utbridora.auth.partner.AssistantController.Chat;

class Qa01AssistantQueueSummaryTest {
    private final JdbcTemplate jdbc = mock(JdbcTemplate.class);
    private final AssistantLiveStatsService service = new AssistantLiveStatsService(jdbc);
    private final AssistantKnowledge knowledge = new AssistantKnowledge(jdbc);

    private AssistantController.Answer summary(String role, String path) {
        var principal = new AppPrincipal("qa01-user", "qa01@example.test", null, 1, List.of());
        var context = knowledge.portalContext(Set.of(role), path, null, null);
        return service.tryAnswer(principal, context,
                new Chat("Thống kê nhanh hồ sơ đang chờ duyệt", List.of(), null, path, null, null)).orElseThrow();
    }

    @Test void A01_schoolShowsDistinctQueueCounts() {
        when(jdbc.queryForObject(contains("FROM enterprise_verifications"), eq(Long.class), eq("qa01-user"))).thenReturn(2L);
        when(jdbc.queryForObject(contains("FROM cooperations"), eq(Long.class), eq("qa01-user"))).thenReturn(7L);
        when(jdbc.queryForObject(contains("FROM internship_cases"), eq(Long.class), eq("qa01-user"))).thenReturn(11L);
        var answer = summary("SCHOOL_STAFF", "/school/verifications");
        assertEquals("LIVE_STATS_SCHOOL", answer.intent());
        assertTrue(answer.reply().contains("chờ duyệt: 2"));
        assertTrue(answer.reply().contains("hợp tác chờ duyệt: 7"));
        assertTrue(answer.reply().contains("(IN_PROGRESS): 11"));
    }

    @Test void A02_emptySchoolQueuesLinkToCases() {
        var answer = summary("SCHOOL_STAFF", "/school/verifications");
        assertEquals(1, answer.actions().size());
        assertEquals("/school/internship-cases", answer.actions().getFirst().target());
    }

    @Test void A03_schoolWithOnlyCooperationPendingLinksToCooperationAndCases() {
        when(jdbc.queryForObject(contains("FROM cooperations"), eq(Long.class), eq("qa01-user"))).thenReturn(1L);
        assertEquals(List.of("/school/cooperations", "/school/internship-cases"),
                summary("SCHOOL_STAFF", "/school/verifications").actions().stream().map(a -> a.target()).toList());
    }

    @Test void A04_adminCountsAreAttributedToCorrectQueue() {
        when(jdbc.queryForObject(contains("FROM organization_applications"), eq(Long.class), any(Object[].class))).thenReturn(3L);
        when(jdbc.queryForObject(contains("FROM network_sensitive_decisions"), eq(Long.class), any(Object[].class))).thenReturn(5L);
        when(jdbc.queryForObject(contains("FROM network_review_cases"), eq(Long.class), any(Object[].class))).thenReturn(8L);
        var answer = summary("ADMIN", "/admin/organization-applications");
        assertEquals("LIVE_STATS_ADMIN", answer.intent());
        assertTrue(answer.reply().contains("chờ xét duyệt: 3"));
        assertTrue(answer.reply().contains("chờ phê duyệt: 5"));
        assertTrue(answer.reply().contains("đang xử lý: 8"));
    }

    @Test void A05_adminKeepsOperationalLinksWhenQueuesAreEmpty() {
        var answer = summary("ADMIN", "/admin/organization-applications");
        assertEquals("local-db", answer.mode());
        assertEquals(List.of("/admin/organization-applications", "/admin/sensitive-decisions"),
                answer.actions().stream().map(a -> a.target()).toList());
    }
}