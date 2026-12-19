package vn.utbridora.auth.modules.internship.ai;

import java.net.URI;
import java.net.http.*;
import java.time.*;
import java.time.format.DateTimeFormatter;
import java.util.*;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import vn.utbridora.auth.modules.internship.domain.WorkspaceRuleException;
import vn.utbridora.auth.modules.internship.infrastructure.WorkspaceAuthority;
import static vn.utbridora.auth.modules.internship.domain.WorkspaceRuleException.Kind.*;
import static vn.utbridora.auth.operations.WorkflowValues.actor;

/**
 * Provides Zero-PII AI workflow assistance across the internship loop:
 * 1) 100% local (0-token) Weekly Report Auto-Draft for Students from their real weekly tasks.
 * 2) Zero-PII Mentor Review Suggestion for Task Submissions & Weekly Reports (with fail-closed local fallback).
 */
@Service
public class AiWorkflowAssistService {
    private static final Logger log = LoggerFactory.getLogger(AiWorkflowAssistService.class);
    private static final ZoneId VN_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final DateTimeFormatter DMY = DateTimeFormatter.ofPattern("dd/MM/yyyy").withZone(VN_ZONE);

    public record WeeklyDraftResponse(
        UUID caseId,
        String suggestedWeekStart,
        int taskCount,
        String completedWork,
        String difficulties,
        String nextPlan,
        String mode
    ) {}

    public record SubmissionReviewRequest(String verdict) {}

    public record ReviewDraftResponse(
        String mode,
        String suggestedVerdict,
        String comment,
        String privacySummary
    ) {}

    private final JdbcTemplate jdbc;
    private final WorkspaceAuthority authority;
    private final TransactionTemplate tx;
    private final boolean externalLlmEnabled;
    private final String provider;
    private final String geminiApiKey;
    private final String geminiModel;
    private final String ollamaBaseUrl;
    private final String ollamaModel;
    private final int timeoutMs;
    private final HttpClient http;
    private final JsonMapper json = JsonMapper.builder().build();

    public AiWorkflowAssistService(
            JdbcTemplate jdbc,
            WorkspaceAuthority authority,
            TransactionTemplate tx,
            @Value("${app.ai.external-llm-enabled:false}") boolean externalLlmEnabled,
            @Value("${app.ai.task-planner.provider:gemini}") String provider,
            @Value("${app.ai.task-planner.gemini-api-key:}") String geminiApiKey,
            @Value("${app.ai.task-planner.gemini-model:gemini-3.5-flash-lite}") String geminiModel,
            @Value("${app.ai.task-planner.ollama-base-url:http://host.docker.internal:11434}") String ollamaBaseUrl,
            @Value("${app.ai.task-planner.ollama-model:qwen2.5:7b}") String ollamaModel,
            @Value("${app.ai.task-planner.timeout-ms:15000}") int timeoutMs) {
        this.jdbc = jdbc;
        this.authority = authority;
        this.tx = tx;
        this.externalLlmEnabled = externalLlmEnabled;
        this.provider = provider == null ? "gemini" : provider.trim().toLowerCase(Locale.ROOT);
        this.geminiApiKey = geminiApiKey == null ? "" : geminiApiKey.trim();
        this.geminiModel = geminiModel == null || geminiModel.isBlank() ? "gemini-3.5-flash-lite" : geminiModel.trim();
        this.ollamaBaseUrl = ollamaBaseUrl == null ? "http://host.docker.internal:11434" : ollamaBaseUrl.trim().replaceAll("/+$", "");
        this.ollamaModel = ollamaModel == null || ollamaModel.isBlank() ? "qwen2.5:7b" : ollamaModel.trim();
        this.timeoutMs = Math.max(3000, Math.min(timeoutMs, 25000));
        this.http = HttpClient.newBuilder().connectTimeout(Duration.ofMillis(Math.min(this.timeoutMs, 6000))).build();
    }

    /** 100% local (0-token, zero external egress) weekly report synthesizer for Students. */
    public WeeklyDraftResponse weeklyReportDraft(Authentication auth, UUID caseId) {
        String userId = actor(auth);
        var caseRows = jdbc.queryForList(
            "SELECT id FROM internship_cases WHERE id=? AND student_user_id=?",
            caseId.toString(), userId);
        if (caseRows.isEmpty()) {
            throw new WorkspaceRuleException(DENIED);
        }
        var taskRows = jdbc.queryForList("""
            SELECT t.title, t.due_at, a.state
            FROM internship_task_assignments a
            JOIN internship_tasks t ON t.id = a.task_id
            WHERE a.case_id=? AND a.student_user_id=?
            ORDER BY t.due_at ASC, t.id ASC
            """, caseId.toString(), userId);

        Instant now = Instant.now();
        List<String> doneLines = new ArrayList<>();
        List<String> issueLines = new ArrayList<>();
        List<String> nextLines = new ArrayList<>();

        for (var r : taskRows) {
            String title = String.valueOf(r.get("title")).trim();
            String state = String.valueOf(r.get("state"));
            Instant dueAt = toInstant(r.get("due_at"), now);
            String dueStr = DMY.format(dueAt);
            boolean overdue = dueAt.isBefore(now) && !Set.of("SUBMITTED", "COMPLETED").contains(state);

            switch (state) {
                case "COMPLETED" -> doneLines.add("- Đã hoàn thành và được Mentor chấp nhận: " + title + ".");
                case "SUBMITTED" -> doneLines.add("- Đã nộp sản phẩm và đang chờ Mentor nhận xét: " + title + ".");
                case "IN_PROGRESS" -> {
                    doneLines.add("- Đang triển khai thực hiện: " + title + " (hạn " + dueStr + ").");
                    nextLines.add("- Hoàn thiện và nộp sản phẩm cho nhiệm vụ: " + title + " (hạn " + dueStr + ").");
                }
                case "REVISION_REQUIRED" -> {
                    doneLines.add("- Đã nộp bản trước cho nhiệm vụ: " + title + " và tiếp nhận yêu cầu chỉnh sửa.");
                    issueLines.add("- Nhiệm vụ \"" + title + "\" đang cần chỉnh sửa bổ sung theo nhận xét của Mentor.");
                    nextLines.add("- Hoàn thiện bản sửa và nộp lại cho nhiệm vụ: " + title + ".");
                }
                case "NEW" -> nextLines.add("- Bắt đầu triển khai nhiệm vụ mới: " + title + " (hạn " + dueStr + ").");
            }
            if (overdue && !"REVISION_REQUIRED".equals(state)) {
                issueLines.add("- Nhiệm vụ \"" + title + "\" đang chậm tiến độ so với hạn " + dueStr + ", cần ưu tiên xử lý sớm.");
            }
        }

        String completedWork = doneLines.isEmpty()
            ? "- Đã tìm hiểu quy trình thực tập, trao đổi với Mentor và chuẩn bị tài liệu cho các nhiệm vụ sắp tới."
            : String.join("\n", doneLines);
        String difficulties = issueLines.isEmpty()
            ? "Hiện tại tiến độ thực hiện các nhiệm vụ ổn định, chưa phát sinh vướng mắc lớn."
            : String.join("\n", issueLines);
        String nextPlan = nextLines.isEmpty()
            ? "- Rà soát lại toàn bộ sản phẩm đã hoàn thành, tiếp nhận thêm nhiệm vụ mới từ Mentor và chuẩn bị báo cáo tuần tiếp theo."
            : String.join("\n", nextLines);

        LocalDate monday = LocalDate.now(VN_ZONE).with(DayOfWeek.MONDAY);
        return new WeeklyDraftResponse(caseId, monday.toString(), taskRows.size(), completedWork, difficulties, nextPlan, "local-db");
    }

    /** Zero-PII Mentor review assistant for a task submission. */
    public ReviewDraftResponse submissionReviewDraft(Authentication auth, UUID submissionId, SubmissionReviewRequest request) {
        record SubCtx(String title, String description, int versionNo, String note, boolean hasUrl, boolean lateFlag, String verdict) {}

        SubCtx ctx = tx.execute(status -> {
            var selected = authority.selected(auth);
            String mentorGroupId = selected.scope() == null ? null : selected.scope().groupId();
            if (!"MENTOR".equals(selected.kind()) || mentorGroupId == null || mentorGroupId.isBlank()) {
                throw new WorkspaceRuleException(DENIED);
            }
            var rows = jdbc.queryForList("""
                SELECT t.group_id, t.title, t.description, s.version_no, s.note, s.url, s.late_flag
                FROM internship_submissions s
                JOIN internship_task_assignments a ON a.id = s.assignment_id
                JOIN internship_tasks t ON t.id = a.task_id
                WHERE s.id = ?
                """, submissionId.toString());
            if (rows.isEmpty()) throw new WorkspaceRuleException(NOT_FOUND);
            var r = rows.getFirst();
            if (!mentorGroupId.equals(String.valueOf(r.get("group_id")))) throw new WorkspaceRuleException(DENIED);
            String reqVerdict = request != null && request.verdict() != null
                && Set.of("ACCEPT", "REQUEST_REVISION").contains(request.verdict())
                ? request.verdict() : null;
            return new SubCtx(
                String.valueOf(r.get("title")),
                r.get("description") == null ? "" : String.valueOf(r.get("description")),
                ((Number) r.get("version_no")).intValue(),
                r.get("note") == null ? "" : String.valueOf(r.get("note")),
                r.get("url") != null && !String.valueOf(r.get("url")).isBlank(),
                Boolean.TRUE.equals(r.get("late_flag")) || (r.get("late_flag") instanceof Number num && num.intValue() == 1),
                reqVerdict
            );
        });

        var cleanTitle = TaskPlanAnonymizer.redactGenericPii(ctx.title());
        var cleanDesc = TaskPlanAnonymizer.redactGenericPii(ctx.description());
        var cleanNote = TaskPlanAnonymizer.redactGenericPii(ctx.note());
        int redactedCount = cleanTitle.count() + cleanDesc.count() + cleanNote.count();
        String privacy = redactedCount > 0
            ? "Đã tự động che " + redactedCount + " thông tin nhạy cảm trước khi tạo gợi ý."
            : "Không gửi họ tên hay thông tin định danh sinh viên ra ngoài.";

        String fallbackVerdict = ctx.verdict() != null
            ? ctx.verdict()
            : (cleanNote.text().length() >= 30 || ctx.versionNo() >= 2 ? "ACCEPT" : "REQUEST_REVISION");

        if (canCallLlm()) {
            String prompt = """
                Bạn là Mentor hướng dẫn thực tập trên UTBridora. Hãy soạn một đoạn nhận xét bài nộp ngắn gọn, khách quan, mang tính hướng dẫn bằng tiếng Việt (3-5 câu, không dùng ký hiệu markdown ** hay ###).
                - Nhiệm vụ: %s
                - Yêu cầu nhiệm vụ: %s
                - Phiên bản bài nộp: v%d (%s)
                - Giải trình của sinh viên (đã che PII): %s
                - Hướng kết quả Mentor đang cân nhắc: %s
                Chỉ trả về DUY NHẤT JSON hợp lệ: {"suggestedVerdict":"ACCEPT|REQUEST_REVISION","comment":"string (tối đa 1200 ký tự)"}
                """.formatted(
                cleanTitle.text(),
                truncate(cleanDesc.text(), 800),
                ctx.versionNo(),
                ctx.lateFlag() ? "nộp trễ hạn" : "nộp đúng hạn",
                cleanNote.text().isBlank() ? "(sinh viên chỉ đính kèm tệp/liên kết, không nhập ghi chú)" : truncate(cleanNote.text(), 1000),
                ctx.verdict() != null ? ctx.verdict() : "Hãy đề xuất ACCEPT hoặc REQUEST_REVISION phù hợp"
            );
            try {
                JsonNode node = callLlmJson(prompt);
                String comment = node.path("comment").asString("").replace("**", "").trim();
                String verdict = node.path("suggestedVerdict").asString(fallbackVerdict);
                if (!Set.of("ACCEPT", "REQUEST_REVISION").contains(verdict)) verdict = fallbackVerdict;
                if (!comment.isEmpty()) {
                    return new ReviewDraftResponse("gemini".equals(provider) ? "gemini" : "ollama",
                        verdict, truncate(comment, 1800), privacy);
                }
            } catch (Exception ex) {
                log.warn("AI submission review fallback to local: {}", ex.getMessage());
            }
        }

        String localComment = buildLocalSubmissionReview(cleanTitle.text(), ctx.versionNo(), ctx.lateFlag(), cleanNote.text(), fallbackVerdict);
        return new ReviewDraftResponse("local-fallback", fallbackVerdict, localComment, privacy);
    }

    /** Zero-PII Mentor review assistant for a weekly report. */
    public ReviewDraftResponse weeklyReportReviewDraft(Authentication auth, UUID reportId) {
        record RepCtx(String weekStart, int revNo, String work, String diff, String plan, boolean lateFlag) {}

        RepCtx ctx = tx.execute(status -> {
            var selected = authority.selected(auth);
            String mentorGroupId = selected.scope() == null ? null : selected.scope().groupId();
            if (!"MENTOR".equals(selected.kind()) || mentorGroupId == null || mentorGroupId.isBlank()) {
                throw new WorkspaceRuleException(DENIED);
            }
            var rows = jdbc.queryForList("""
                SELECT cc.group_id, r.week_start, rev.revision_no, rev.completed_work, rev.difficulties, rev.next_plan,
                       CASE WHEN rev.submitted_at IS NOT NULL AND rev.submitted_at > r.due_at THEN 1 ELSE 0 END AS is_late
                FROM internship_weekly_reports r
                JOIN internship_weekly_report_revisions rev ON rev.report_id = r.id AND rev.revision_no = r.current_revision_no
                JOIN internship_cohort_cases cc ON cc.case_id = r.case_id
                WHERE r.id = ?
                """, reportId.toString());
            if (rows.isEmpty()) throw new WorkspaceRuleException(NOT_FOUND);
            var r = rows.getFirst();
            Object gidObj = r.get("group_id");
            if (gidObj == null || !mentorGroupId.equals(String.valueOf(gidObj))) {
                throw new WorkspaceRuleException(DENIED);
            }
            return new RepCtx(
                String.valueOf(r.get("week_start")),
                ((Number) r.get("revision_no")).intValue(),
                r.get("completed_work") == null ? "" : String.valueOf(r.get("completed_work")),
                r.get("difficulties") == null ? "" : String.valueOf(r.get("difficulties")),
                r.get("next_plan") == null ? "" : String.valueOf(r.get("next_plan")),
                ((Number) r.get("is_late")).intValue() == 1
            );
        });

        var cleanWork = TaskPlanAnonymizer.redactGenericPii(ctx.work());
        var cleanDiff = TaskPlanAnonymizer.redactGenericPii(ctx.diff());
        var cleanPlan = TaskPlanAnonymizer.redactGenericPii(ctx.plan());
        int redacted = cleanWork.count() + cleanDiff.count() + cleanPlan.count();
        String privacy = redacted > 0
            ? "Đã tự động che " + redacted + " thông tin nhạy cảm trước khi tạo gợi ý."
            : "Không gửi họ tên hay thông tin định danh sinh viên ra ngoài.";

        if (canCallLlm()) {
            String prompt = """
                Bạn là Mentor hướng dẫn thực tập trên UTBridora. Hãy soạn nhận xét báo cáo tuần ngắn gọn, cụ thể, khích lệ và định hướng rõ bằng tiếng Việt (3-5 câu, không dùng markdown ** hay ###).
                - Tuần bắt đầu: %s (Bản %d, %s)
                - Việc đã làm: %s
                - Khó khăn: %s
                - Kế hoạch tiếp theo: %s
                Chỉ trả về DUY NHẤT JSON hợp lệ: {"comment":"string (tối đa 1200 ký tự)"}
                """.formatted(
                ctx.weekStart(), ctx.revNo(), ctx.lateFlag() ? "nộp trễ hạn" : "nộp đúng hạn",
                truncate(cleanWork.text(), 1000),
                cleanDiff.text().isBlank() ? "(không nêu khó khăn)" : truncate(cleanDiff.text(), 600),
                truncate(cleanPlan.text(), 600)
            );
            try {
                JsonNode node = callLlmJson(prompt);
                String comment = node.path("comment").asString("").replace("**", "").trim();
                if (!comment.isEmpty()) {
                    return new ReviewDraftResponse("gemini".equals(provider) ? "gemini" : "ollama",
                        null, truncate(comment, 1800), privacy);
                }
            } catch (Exception ex) {
                log.warn("AI weekly report review fallback to local: {}", ex.getMessage());
            }
        }

        String localComment = buildLocalWeeklyReview(ctx.weekStart(), ctx.revNo(), ctx.lateFlag(), cleanDiff.text());
        return new ReviewDraftResponse("local-fallback", null, localComment, privacy);
    }

    private boolean canCallLlm() {
        return ("gemini".equals(provider) && externalLlmEnabled && !geminiApiKey.isBlank()) || "ollama".equals(provider);
    }

    private JsonNode callLlmJson(String prompt) throws Exception {
        String raw;
        if ("gemini".equals(provider) && externalLlmEnabled && !geminiApiKey.isBlank()) {
            Map<String, Object> payload = Map.of(
                "contents", List.of(Map.of("role", "user", "parts", List.of(Map.of("text", prompt)))),
                "generationConfig", Map.of("temperature", 0.3, "responseMimeType", "application/json")
            );
            URI uri = URI.create("https://generativelanguage.googleapis.com/v1beta/models/" + geminiModel + ":generateContent");
            HttpRequest req = HttpRequest.newBuilder(uri)
                .timeout(Duration.ofMillis(timeoutMs))
                .header("Content-Type", "application/json")
                .header("x-goog-api-key", geminiApiKey)
                .POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(payload)))
                .build();
            HttpResponse<String> resp = http.send(req, HttpResponse.BodyHandlers.ofString());
            if (resp.statusCode() < 200 || resp.statusCode() >= 300) {
                throw new IllegalStateException("Gemini HTTP " + resp.statusCode());
            }
            raw = json.readTree(resp.body()).path("candidates").path(0).path("content").path("parts").path(0).path("text").asString("");
        } else {
            Map<String, Object> payload = Map.of(
                "model", ollamaModel,
                "stream", false,
                "format", "json",
                "messages", List.of(Map.of("role", "user", "content", prompt))
            );
            HttpRequest req = HttpRequest.newBuilder(URI.create(ollamaBaseUrl + "/api/chat"))
                .timeout(Duration.ofMillis(timeoutMs))
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(payload)))
                .build();
            HttpResponse<String> resp = http.send(req, HttpResponse.BodyHandlers.ofString());
            if (resp.statusCode() < 200 || resp.statusCode() >= 300) {
                throw new IllegalStateException("Ollama HTTP " + resp.statusCode());
            }
            raw = json.readTree(resp.body()).path("message").path("content").asString("");
        }
        String cleaned = raw.trim();
        if (cleaned.startsWith("```")) {
            cleaned = cleaned.replaceFirst("^```[a-zA-Z]*\\s*", "").replaceFirst("\\s*```$", "").trim();
        }
        return json.readTree(cleaned);
    }

    private static String buildLocalSubmissionReview(String title, int versionNo, boolean lateFlag, String note, String verdict) {
        String timing = lateFlag ? " (lưu ý cải thiện thời gian nộp ở các nhiệm vụ sau)" : " đúng hạn";
        if ("ACCEPT".equals(verdict)) {
            return "Đã kiểm tra bản nộp v" + versionNo + " cho nhiệm vụ \"" + title + "\"" + timing
                + ". Nội dung và sản phẩm bàn giao đáp ứng yêu cầu đề ra"
                + (note.isBlank() ? "." : ", phần giải trình rõ ràng.")
                + " Chấp nhận hoàn thành nhiệm vụ, bạn có thể tiếp tục sang công việc kế tiếp.";
        }
        return "Đã xem bản nộp v" + versionNo + " cho nhiệm vụ \"" + title + "\"" + timing
            + ". Vui lòng rà soát lại yêu cầu nhiệm vụ, bổ sung đầy đủ minh chứng và giải trình rõ hơn các điểm còn thiếu ở bản sửa tiếp theo trước khi nộp lại.";
    }

    private static String buildLocalWeeklyReview(String weekStart, int revNo, boolean lateFlag, String difficulties) {
        boolean hasIssues = difficulties != null && !difficulties.isBlank()
            && !difficulties.toLowerCase(Locale.ROOT).contains("chưa phát sinh");
        return "Đã xem báo cáo tuần " + weekStart + " (bản " + revNo + (lateFlag ? ", nộp trễ hạn" : ", nộp đúng hạn") + "). "
            + "Báo cáo ghi nhận rõ các đầu việc đã thực hiện và kế hoạch tuần tới. "
            + (hasIssues
                ? "Với các khó khăn đã nêu, bạn chủ động trao đổi sớm trong Trao đổi nhóm để Mentor hỗ trợ tháo gỡ kịp thời."
                : "Tiếp tục duy trì tiến độ và bám sát hạn nộp các nhiệm vụ trong tuần tiếp theo.");
    }

    private static Instant toInstant(Object value, Instant fallback) {
        if (value instanceof LocalDateTime ldt) return ldt.toInstant(ZoneOffset.UTC);
        if (value instanceof java.sql.Timestamp ts) return ts.toInstant();
        return fallback;
    }

    private static String truncate(String s, int max) {
        if (s == null) return "";
        return s.length() <= max ? s : s.substring(0, max) + "…";
    }
}
