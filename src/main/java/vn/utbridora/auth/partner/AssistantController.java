package vn.utbridora.auth.partner;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import vn.utbridora.auth.modules.internship.ai.TaskPlanAnonymizer;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.security.AppPrincipal;

@RestController
@RequestMapping("/api/v1")
public class AssistantController {
    private static final String SCOPE_UUID="[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}";
    public record StatsSelection(@Pattern(regexp=SCOPE_UUID) String organizationId,@Pattern(regexp=SCOPE_UUID) String schoolId,
        @Pattern(regexp=SCOPE_UUID) String termId,@Pattern(regexp=SCOPE_UUID) String contextId,@Pattern(regexp=SCOPE_UUID) String caseId,
        @Pattern(regexp="ADMIN|SCHOOL_STAFF|ENTERPRISE|STUDENT") String role) {}
    public record StatsCoverage(boolean complete,Long evaluatedRecords,Long totalRecords,String scope,String notice) {}
    private static final String ADMIN_PERMISSION =
        "@authorizationPolicy.hasGlobal(authentication, 'organization:admin:review')";
    private static final java.util.regex.Pattern EMAIL_PII = java.util.regex.Pattern.compile("[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}");
    private static final java.util.regex.Pattern PHONE_PII = java.util.regex.Pattern.compile("\\b(?:\\+?84|0)\\d{8,10}\\b");

    public record Turn(@NotNull @Pattern(regexp = "user|assistant") String role,
                       @NotBlank @Size(max = 1800) String content) {}
    public record Chat(@NotBlank @Size(max = 800) String message,
                       @Size(max = 6) List<@NotNull @Valid Turn> history,
                       @Pattern(regexp = "SCHOOL|ENTERPRISE|STUDENT|GUEST") String audienceHint,
                       @Size(max = 200) String currentPath, @Size(max = 100) String currentScreen,
                       @Pattern(regexp = "HR|MENTOR") String subRole, @Valid StatsSelection scope) {
        public Chat(String message,List<Turn> history,String audienceHint,String currentPath,String currentScreen,String subRole) {
            this(message,history,audienceHint,currentPath,currentScreen,subRole,null);
        }
        public Chat(String message, List<Turn> history, String audienceHint, String currentPath, String currentScreen) {
            this(message, history, audienceHint, currentPath, currentScreen, null);
        }
    }
    public record Action(String label, String type, String target) {}
    public record Answer(String reply, String mode, String intent, double confidence,
                         List<Action> actions, List<String> suggestions, List<String> alternatives,StatsCoverage coverage) {
        public Answer(String reply,String mode,String intent,double confidence,List<Action> actions,List<String> suggestions,List<String> alternatives) {
            this(reply,mode,intent,confidence,actions,suggestions,alternatives,null);
        }
    }
    public record Feedback(@NotBlank @Size(max = 800) String query,
                           @NotBlank @Size(max = 64) String intent,
                           double confidence,
                           boolean helpful,
                           @Size(max = 100) String currentScreen) {}
    public record LearningLog(String id, String scope, String currentScreen, String queryText,
                              String predictedIntent, double confidence, String eventKind, Instant createdAt) {}

    private final AssistantKnowledge knowledge;
    private final LocalAssistantEngine engine;
    private final JdbcTemplate jdbc;
    private final AssistantLlmResponder llm;
    private final AssistantLiveStatsService liveStats;
    private final boolean logQueryText;
    private final RateLimit publicLimit = new RateLimit();
    private final RateLimit portalLimit = new RateLimit();

    public AssistantController(AssistantKnowledge knowledge, LocalAssistantEngine engine, JdbcTemplate jdbc) {
        this(knowledge, engine, jdbc, null, null, false);
    }

    @org.springframework.beans.factory.annotation.Autowired
    public AssistantController(AssistantKnowledge knowledge, LocalAssistantEngine engine, JdbcTemplate jdbc,
                               @org.springframework.beans.factory.annotation.Autowired(required = false) AssistantLlmResponder llm,
                               @org.springframework.beans.factory.annotation.Autowired(required = false) AssistantLiveStatsService liveStats,
                               @Value("${app.ai.assistant.log-query-text:false}") boolean logQueryText) {
        this.knowledge = knowledge;
        this.engine = engine;
        this.jdbc = jdbc;
        this.llm = llm;
        this.liveStats = liveStats;
        this.logQueryText = logQueryText;
    }

    @PostMapping("/public-assistant/chat")
    public ResponseEntity<Answer> publicChat(@Valid @RequestBody Chat chat, HttpServletRequest request) {
        publicLimit.check(request.getRemoteAddr());
        return answer("public:" + request.getRemoteAddr(), chat, knowledge.publicContext(chat.audienceHint()), () -> {});
    }

    @PostMapping("/assistant/chat")
    public ResponseEntity<Answer> portalChat(@Valid @RequestBody Chat chat, @AuthenticationPrincipal AppPrincipal principal) {
        if (principal == null) throw new OperationFailure(401, "SESSION_EXPIRED", "Vui lòng đăng nhập lại.", null);
        portalLimit.check(principal.userId());
        Set<String> roles = activeRoles(principal);
        Set<String> observedRoles=roles;
        if(chat.scope()!=null && chat.scope().role()!=null && !roles.contains(chat.scope().role()))
            throw new OperationFailure(403,"AI_ACCESS_CHANGED","Vai trò đã chọn không còn hiệu lực.",null);
        if(chat.scope()!=null && chat.scope().role()!=null)roles=Set.of(chat.scope().role());
        var context = knowledge.portalContext(roles, chat.currentPath(), chat.currentScreen(), chat.subRole());
        if (liveStats != null) {
            var live = liveStats.tryAnswer(principal, context, chat);
            if (live.isPresent()) {
                return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(live.get());
            }
        }
        return answer(principal.userId(), chat, context, () -> {
            if (!observedRoles.equals(activeRoles(principal))) throw new OperationFailure(403, "AI_ACCESS_CHANGED", "Quyền truy cập đã thay đổi. Vui lòng tải lại.", null);
        });
    }

    @PostMapping("/public-assistant/feedback")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void publicFeedback(@Valid @RequestBody Feedback feedback, HttpServletRequest request) {
        publicLimit.check(request.getRemoteAddr());
        recordLearning("PUBLIC", feedback.currentScreen(), feedback.query(), feedback.intent(),
            feedback.confidence(), feedback.helpful() ? "HELPFUL" : "NOT_HELPFUL");
    }

    @PostMapping("/assistant/feedback")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void portalFeedback(@Valid @RequestBody Feedback feedback, @AuthenticationPrincipal AppPrincipal principal) {
        if (principal == null) throw new OperationFailure(401, "SESSION_EXPIRED", "Vui lòng đăng nhập lại.", null);
        portalLimit.check(principal.userId());
        String scope = activeRoles(principal).stream().findFirst().orElse("AUTHENTICATED");
        recordLearning(scope, feedback.currentScreen(), feedback.query(), feedback.intent(),
            feedback.confidence(), feedback.helpful() ? "HELPFUL" : "NOT_HELPFUL");
    }

    @GetMapping("/admin/assistant/learning-logs")
    @PreAuthorize(ADMIN_PERMISSION)
    public List<LearningLog> learningLogs(@RequestParam(required = false) String eventKind,
                                          @RequestParam(defaultValue = "50") int limit) {
        int safeLimit = Math.max(1, Math.min(200, limit));
        boolean filtered = eventKind != null && Set.of("LOW_CONFIDENCE", "CLARIFY", "HELPFUL", "NOT_HELPFUL").contains(eventKind);
        String sql = filtered
            ? "SELECT id,scope,current_screen,query_text,predicted_intent,confidence,event_kind,created_at FROM assistant_learning_logs WHERE event_kind=? ORDER BY created_at DESC LIMIT ?"
            : "SELECT id,scope,current_screen,query_text,predicted_intent,confidence,event_kind,created_at FROM assistant_learning_logs ORDER BY created_at DESC LIMIT ?";
        Object[] args = filtered ? new Object[]{eventKind, safeLimit} : new Object[]{safeLimit};
        return jdbc.query(sql, (rs, n) -> {
            Timestamp ts = rs.getTimestamp("created_at");
            return new LearningLog(rs.getString("id"), rs.getString("scope"), rs.getString("current_screen"),
                rs.getString("query_text"), rs.getString("predicted_intent"), rs.getDouble("confidence"),
                rs.getString("event_kind"), ts == null ? null : ts.toInstant());
        }, args);
    }

    private Set<String> activeRoles(AppPrincipal principal) {
        return Set.copyOf(jdbc.queryForList("""
            SELECT DISTINCT m.role FROM memberships m JOIN users u ON u.id=m.user_id
            LEFT JOIN organizations o ON o.id=m.organization_id
            WHERE m.user_id=? AND u.security_version=? AND u.status='ACTIVE' AND m.active=TRUE
              AND ((m.role='ADMIN' AND m.organization_id IS NULL)
                OR (o.status='VERIFIED' AND ((o.type='UNIVERSITY' AND m.role IN ('SCHOOL_STAFF','STUDENT'))
                  OR (o.type='ENTERPRISE' AND m.role='ENTERPRISE'))))
            """, String.class, principal.userId(), principal.securityVersion()));
    }

    private ResponseEntity<Answer> answer(String actor, Chat chat, AssistantKnowledge.Context context, Runnable reauthorizeFallback) {
        Answer local = engine.answer(chat, context);
        Answer result = llm != null ? llm.enhance(actor, chat, context, local, reauthorizeFallback).orElse(local) : local;
        if ("OUT_OF_SCOPE".equals(result.intent()) || "CLARIFY".equals(result.intent())) {
            String scope = context.publicPage() ? "PUBLIC" : context.role();
            String kind = "CLARIFY".equals(result.intent()) ? "CLARIFY" : "LOW_CONFIDENCE";
            recordLearning(scope, chat.currentScreen(), chat.message(), result.intent(), result.confidence(), kind);
        }
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(result);
    }

    private void recordLearning(String scope, String screen, String rawQuery, String intent, double confidence, String kind) {
        try {
            String storedQuery = logQueryText ? redactPii(rawQuery) : "[redacted-by-policy]";
            if (storedQuery.isEmpty()) return;
            String safeScreen = screen == null ? null : screen.substring(0, Math.min(screen.length(), 100));
            String safeIntent = intent == null ? "UNKNOWN" : intent.substring(0, Math.min(intent.length(), 64));
            double safeConf = Double.isFinite(confidence) ? Math.max(0.0, Math.min(1.0, confidence)) : 0.0;
            jdbc.update("""
                INSERT INTO assistant_learning_logs
                    (id, scope, current_screen, query_text, predicted_intent, confidence, event_kind, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, UTC_TIMESTAMP(6))
                """, UUID.randomUUID().toString(), scope, safeScreen, storedQuery, safeIntent, safeConf, kind);
        } catch (RuntimeException ignored) {
            // Active-learning telemetry must never break user chat responses.
        }
    }

    static String redactPii(String input) {
        if (input == null) return "";
        String cleaned = TaskPlanAnonymizer.redactGenericPii(input.strip()).text();
        cleaned = EMAIL_PII.matcher(cleaned).replaceAll("[EMAIL]");
        cleaned = PHONE_PII.matcher(cleaned).replaceAll("[PHONE]");
        return cleaned.length() > 400 ? cleaned.substring(0, 400) : cleaned;
    }

    static final class RateLimit {
        private static final long WINDOW = TimeUnit.MINUTES.toNanos(1);
        private final Map<String, ArrayDeque<Long>> requests = new HashMap<>();
        private long lastCleanup;

        void check(String key) {
            check(key, System.nanoTime());
        }

        synchronized void check(String key, long now) {
            if (requests.isEmpty() || now - lastCleanup >= WINDOW) {
                requests.values().removeIf(times -> now - times.getLast() >= WINDOW);
                lastCleanup = now;
            }
            if (!requests.containsKey(key) && requests.size() >= 10_000) reject(60);
            var times = requests.computeIfAbsent(key, unused -> new ArrayDeque<>());
            while (!times.isEmpty() && now - times.getFirst() >= WINDOW) times.removeFirst();
            if (times.size() >= 20) reject((int) Math.ceil((WINDOW - (now - times.getFirst())) / 1_000_000_000.0));
            times.addLast(now);
        }

        private static void reject(int seconds) {
            throw new OperationFailure(429, "ASSISTANT_RATE_LIMIT", "Bạn đã gửi nhiều câu hỏi. Vui lòng thử lại sau.", seconds);
        }
    }
}
