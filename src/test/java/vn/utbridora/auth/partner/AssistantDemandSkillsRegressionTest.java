package vn.utbridora.auth.partner;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import vn.utbridora.auth.modules.cooperation.domain.DemandJson;
import vn.utbridora.auth.modules.cooperation.domain.DemandModels.*;
import vn.utbridora.auth.security.AppPrincipal;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static vn.utbridora.auth.partner.AssistantController.Chat;

class AssistantDemandSkillsRegressionTest {
    private final JdbcTemplate jdbc = mock(JdbcTemplate.class);

    @Test void readsBothStoredSkillListsAndKeepsRequiredSkillsAheadOfPreferredSkills() {
        String reply = answer(List.of(), List.of(Map.of("data_json", demand())));
        assertTrue(reply.contains("JAVA"));
        assertTrue(reply.contains("DOCKER"));
        assertTrue(reply.indexOf("JAVA") < reply.indexOf("DOCKER"));
    }

    @Test void declaredSkillsAreComparedCaseInsensitivelyAndRemovedFromGaps() {
        String reply = answer(List.of(Map.of("skill_code", "java")), List.of(Map.of("data_json", demand())));
        assertFalse(reply.contains("JAVA"));
        assertTrue(reply.contains("DOCKER"));
    }

    @Test void fullyCoveredDemandDoesNotReportExistingSkillsAsMissing() {
        String reply = answer(List.of(Map.of("skill_code", "JAVA"), Map.of("skill_code", "DOCKER")),
            List.of(Map.of("data_json", demand())));
        assertTrue(reply.contains("đã phủ hầu hết"));
        verify(jdbc, never()).queryForList(contains("SELECT name FROM skills"), eq(String.class), anyString());
    }

    @Test void emptyApprovedDemandSetRetainsTheNoDemandGuidance() {
        assertTrue(answer(List.of(), List.of()).contains("chưa có nhu cầu thực tập đã duyệt"));
    }

    @Test void malformedStoredRowDoesNotHideSkillsInOtherValidDemands() {
        String reply = answer(List.of(), List.of(Map.of("data_json", "not-json"), Map.of("data_json", demand())));
        assertTrue(reply.contains("JAVA"));
        assertTrue(reply.contains("DOCKER"));
    }

    @Test void repeatedPreferredSkillsAccumulateAcrossStoredDemands() {
        String reply = answer(List.of(), List.of(
            Map.of("data_json", demand("JAVA", "DOCKER")),
            Map.of("data_json", demand("PYTHON", "DOCKER")),
            Map.of("data_json", demand("GO", "DOCKER"))));
        assertTrue(reply.contains("DOCKER"));
        for (String required : List.of("JAVA", "PYTHON", "GO")) {
            assertTrue(reply.contains(required));
            assertTrue(reply.indexOf("DOCKER") < reply.indexOf(required));
        }
    }

    private String answer(List<Map<String, Object>> ownSkills, List<Map<String, Object>> demands) {
        when(jdbc.queryForList(contains("student_profile_skills"), eq("student-1"))).thenReturn(ownSkills);
        when(jdbc.queryForList(contains("FROM demands d"), eq("student-1"))).thenReturn(demands);
        when(jdbc.queryForList(contains("SELECT name FROM skills"), eq(String.class), anyString())).thenReturn(List.of());
        var context = new AssistantKnowledge(jdbc).portalContext(Set.of("STUDENT"), "/ho-so", "student-profile");
        return new AssistantLiveStatsService(jdbc).tryAnswer(new AppPrincipal("student-1", "student@example.test", "", 1L, List.of()),
            context, new Chat("Mình còn thiếu kỹ năng nào không?", List.of(), "STUDENT", "/ho-so", "student-profile"))
            .orElseThrow().reply();
    }

    private static String demand() {
        return demand("JAVA", "DOCKER");
    }

    private static String demand(String requiredCode, String preferredCode) {
        return DemandJson.write(new DemandInput("school-1", "term-1", "Backend intern", 1, "Build services", "HCM", "",
            Instant.parse("2027-01-01T00:00:00Z"), new RequiredCriteria(List.of("SE"),
                List.of(new SkillCriterion(requiredCode, 3, BigDecimal.ONE)),
                new DateRange(LocalDate.of(2027, 2, 1), LocalDate.of(2027, 5, 1))),
            List.of(new SkillCriterion(preferredCode, 2, BigDecimal.ZERO)), "catalog-1", "taxonomy-1"));
    }
}
