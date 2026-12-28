package vn.utbridora.auth.ai;

import java.util.List;
import java.util.Map;

/** Gemini wire shapes. Each caller still validates evidence, values and authorization. */
public final class AiResponseSchemas {
    private static final Map<String, Object> STRING = Map.of("type", "string");
    private static final Map<String, Object> INTEGER = Map.of("type", "integer");
    private static final Map<String, Object> BOOLEAN = Map.of("type", "boolean");
    private static final Map<String, Object> OPTIONAL_TEXT = Map.of("type", List.of("string", "null"));
    private static final Map<String, Object> DEMAND_DRAFT = object(
        Map.of("title", STRING, "description", OPTIONAL_TEXT, "position", OPTIONAL_TEXT,
            "candidateRequirements", OPTIONAL_TEXT, "workContent", OPTIONAL_TEXT,
            "phrasing", object(Map.of("title", choices("RECRUITMENT"), "description", choices("FORMAL"),
                "benefits", choices("BENEFITS")))),
        "title");
    private static final Map<String, Object> SCREENING_ROUND = object(
        Map.of("roundNo", INTEGER, "title", STRING, "objective", STRING, "criteria", array(STRING, 1, 10)),
        "roundNo", "title", "objective", "criteria");
    private static final Map<String, Object> SCREENING_PLAN = object(
        Map.of("rounds", array(SCREENING_ROUND, 1, 5)), "rounds");
    private static final Map<String, Object> SCREENING_QUESTIONS = object(
        Map.of("title", STRING, "questions", array(STRING, 1, 10)), "title", "questions");
    private static final Map<String, Object> SCREENING_SCORING = object(
        Map.of("title", STRING, "scoring", array(object(
            Map.of("label", STRING, "points", Map.of("type", "integer", "minimum", 1, "maximum", 100)),
            "label", "points"), 1, 10)), "title", "scoring");
    private static final Map<String, Object> TASK = object(
        Map.of("title", STRING, "description", STRING, "priority", choices("LOW", "NORMAL", "HIGH"),
            "dueDate", Map.of("type", "string", "format", "date"),
            "assigneeTokens", Map.of("type", "array", "items", STRING, "minItems", 1),
            "reason", STRING, "checklist", taskArray(STRING, 0), "dependencies", taskArray(STRING, 0)),
        "title", "description", "priority", "dueDate", "assigneeTokens");
    private static final Map<String, Object> TASK_PLAN = object(Map.of("tasks", taskArray(TASK, 1)), "tasks");
    private static final Map<String, Object> ROADMAP_PHASE = object(
        Map.of("name", STRING, "goal", STRING, "fromWeek", INTEGER, "toWeek", INTEGER, "deliverable", STRING, "criteria", STRING),
        "name", "goal", "fromWeek", "toWeek", "deliverable", "criteria");
    private static final Map<String, Object> TASK_ROADMAP = object(
        Map.of("name", STRING, "goal", STRING, "phases", array(ROADMAP_PHASE, 1, 12)), "name", "goal", "phases");
    private static final Map<String, Object> TASK_CHECKLIST = object(Map.of("steps", array(object(
        Map.of("action", choices("READ", "DO", "CHECK", "EVIDENCE", "REVIEW"), "evidence", STRING), "action", "evidence"), 3, 8)),
        "steps");
    private static final Map<String, Object> REVIEW = object(Map.of("comment", STRING), "comment");
    private static final Map<String, Object> CHATBOT = object(
        Map.of("reply", STRING, "actionTargets", array(STRING, 0, 2), "suggestions", array(STRING, 0, 2), "inScope", BOOLEAN),
        "reply", "actionTargets", "suggestions", "inScope");
    private static final Map<String, Object> FREELANCE_DRAFT = object(
        Map.of("style", choices("STRUCTURED", "PLAIN")), "style");

    private AiResponseSchemas() {}

    static Map<String, Object> defaultFor(AiConnection.Feature feature) {
        return switch (feature) {
            case DEMAND_DRAFT -> DEMAND_DRAFT;
            case SCREENING_PLAN -> SCREENING_PLAN;
            case SCREENING_CONTENT -> SCREENING_QUESTIONS;
            case TASK_PLAN -> TASK_PLAN;
            case TASK_CHECKLIST -> TASK_CHECKLIST;
            case SUBMISSION_REVIEW, WEEKLY_REVIEW -> REVIEW;
            case CHATBOT -> CHATBOT;
            case FREELANCE_DRAFT -> FREELANCE_DRAFT;
        };
    }

    public static Map<String, Object> screeningScoring() {
        return SCREENING_SCORING;
    }

    public static Map<String, Object> taskRoadmap() {
        return TASK_ROADMAP;
    }

    private static Map<String, Object> object(Map<String, Object> properties, String... required) {
        return Map.of("type", "object", "properties", properties,
            "required", List.of(required), "additionalProperties", false);
    }

    /** Upper cardinalities stay in AiTaskPlannerClient.validTasks. Bounded nested arrays
     * multiply Gemini serving states and can reject the request before generation. */
    private static Map<String, Object> taskArray(Map<String, Object> items, int min) {
        return min > 0 ? Map.of("type", "array", "items", items, "minItems", min)
            : Map.of("type", "array", "items", items);
    }

    private static Map<String, Object> array(Map<String, Object> items, int min, int max) {
        return Map.of("type", "array", "items", items, "minItems", min, "maxItems", max);
    }

    private static Map<String, Object> choices(String... values) {
        return Map.of("type", "string", "enum", List.of(values));
    }
}
