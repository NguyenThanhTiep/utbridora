package vn.utbridora.auth.partner;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.json.JsonMapper;
import vn.utbridora.auth.modules.cooperation.domain.DemandJson;
import vn.utbridora.auth.modules.cooperation.domain.DemandModels.DateRange;
import vn.utbridora.auth.modules.cooperation.domain.DemandModels.DemandInput;
import vn.utbridora.auth.modules.cooperation.domain.DemandModels.RequiredCriteria;
import vn.utbridora.auth.modules.cooperation.domain.DemandModels.SkillCriterion;
import vn.utbridora.auth.partner.AssistantController.Answer;
import vn.utbridora.auth.partner.AssistantController.Chat;
import vn.utbridora.auth.security.AppPrincipal;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class PartnerAssistantBugQaTest {

    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final String USER_ID = "11111111-1111-4111-8111-111111111111";
    private static final String SCHOOL_ID = "22222222-2222-4222-8222-222222222222";
    private static final String TERM_ID = "33333333-3333-4333-8333-333333333333";

    @Test
    void studentSkillGapAnalyzerMustReadRequiredSkillsAndPreferredFromRealDemandJsonSchema() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        DemandInput demand = new DemandInput(
            SCHOOL_ID, TERM_ID, "Backend Java Intern", 5, "Spring Boot", "TP.HCM", "Support",
            Instant.parse("2026-06-30T16:59:59Z"),
            new RequiredCriteria(
                List.of("SE"),
                List.of(new SkillCriterion("JAVA", 3, BigDecimal.ONE)),
                new DateRange(LocalDate.of(2026, 7, 1), LocalDate.of(2026, 9, 30))
            ),
            List.of(new SkillCriterion("DOCKER", 2, BigDecimal.ZERO)),
            "2026.1", "tax-v1"
        );
        String realDemandJson = DemandJson.write(demand);

        when(jdbc.queryForList(contains("student_profile_skills"), eq(USER_ID))).thenReturn(List.of());
        when(jdbc.queryForList(contains("FROM demands d"), eq(USER_ID)))
            .thenReturn(List.of(Map.of("data_json", realDemandJson)));
        when(jdbc.queryForList(contains("SELECT name FROM skills"), eq(String.class), anyString()))
            .thenReturn(List.of());

        AssistantKnowledge knowledge = new AssistantKnowledge(jdbc);
        AssistantKnowledge.Context studentCtx = knowledge.portalContext(Set.of("STUDENT"), "/ho-so", "student-profile");
        AppPrincipal principal = new AppPrincipal(USER_ID, "sv@school.edu.vn", "", 1L, List.of());
        AssistantLiveStatsService service = new AssistantLiveStatsService(jdbc);

        Optional<Answer> answer = service.tryAnswer(principal, studentCtx,
            new Chat("Mình còn thiếu kỹ năng nào không?", List.of(), "STUDENT", "/ho-so", "student-profile"));

        assertTrue(answer.isPresent(), "Expected live skill-gap answer");
        assertTrue(answer.get().reply().contains("JAVA"),
            "Skill-gap analyzer must extract JAVA from required.skills in DemandJson instead of reporting zero missing skills: " + answer.get().reply());
    }

    @Test
    void statusGuidanceMustNotLeakHrOnlyTargetsToMentorSubRole() {
        AssistantKnowledge knowledge = new AssistantKnowledge(mock(JdbcTemplate.class));
        AssistantKnowledge.Context mentorCtx = knowledge.portalContext(
            Set.of("ENTERPRISE"), "/workspace/internship/groups", "internship", "MENTOR");

        Set<String> hrOnlyTargets = Set.of(
            "/onboarding", "/enterprise/cooperations", "/enterprise/mentor-invitations",
            "/enterprise/demands", "/enterprise/verifications"
        );
        for (String query : List.of(
            "Hồ sơ đăng ký tổ chức đã duyệt chưa?",
            "Đề nghị hợp tác đã được duyệt chưa?",
            "Lời mời mentor đã chấp thuận chưa?"
        )) {
            AssistantKnowledge.Guidance g = knowledge.statusGuidance(mentorCtx, TrainedIntentModel.fold(query));
            if (g != null) {
                for (var act : g.actions()) {
                    assertFalse(hrOnlyTargets.contains(act.target()),
                        "MENTOR sub-role must not receive HR-only route " + act.target() + " for query: " + query);
                }
            }
        }
    }

    @Test
    void assistantFeaturesMustNotProduceNanOnZeroIdfTermOrThrowNpeOnNullText() {
        AssistantFeatures features = new AssistantFeatures(
            Map.of("test", 0),
            new double[] { 0.0 },
            Map.of(),
            new double[] {},
            Map.of("word", 1.0, "char", 1.0)
        );
        Map<Integer, Double> vec = features.vector("test", true);
        assertTrue(vec.values().stream().noneMatch(v -> v.isNaN() || v.isInfinite()),
            "TF-IDF feature vector must never contain NaN or Infinity when idf is 0.0: " + vec);

        assertDoesNotThrow(() -> AssistantFeatures.fold(null),
            "AssistantFeatures.fold(null) must handle null safely instead of throwing NullPointerException");
    }

    @Test
    void trainedIntentModelPredictMustHandleDisjointAllowedIntentSetWithoutNoSuchElementException() throws Exception {
        TrainedIntentModel model = new TrainedIntentModel(new ObjectMapper());
        TrainedIntentModel.Prediction pred = assertDoesNotThrow(
            () -> model.predict("xin chào", Set.of("NON_EXISTENT_INTENT")),
            "Disjoint allowed intent set must not produce NaN softmax and throw NoSuchElementException");
        assertFalse(Double.isNaN(pred.confidence()), "Confidence must never be NaN");
    }

    @Test
    void partnerJsonMatchesMustCatchDateTimeParseExceptionInNotAndAnyOfCombinators() throws Exception {
        var notSchema = JSON.readTree("{\"not\":{\"type\":\"string\",\"format\":\"date\"}}");
        var badDate = JSON.readTree("\"2026-02-30\"");
        assertDoesNotThrow(() -> PartnerJson.validate(badDate, notSchema),
            "PartnerJson 'not' combinator must catch DateTimeParseException and treat invalid date '2026-02-30' as non-matching");
    }

    @Test
    void partnerJsonMustEnforceAdditionalPropertiesFalseEvenWhenSchemaOmitsProperties() throws Exception {
        var emptyObjectSchema = JSON.readTree("{\"type\":\"object\",\"additionalProperties\":false}");
        var injected = JSON.readTree("{\"injected\":\"bad\"}");
        assertThrows(IllegalArgumentException.class, () -> PartnerJson.validate(injected, emptyObjectSchema),
            "PartnerJson must reject unknown fields under additionalProperties:false even when 'properties' is omitted");
    }
}
