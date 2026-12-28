package vn.utbridora.auth.modules.internship.ai;

import java.time.*;
import java.time.format.DateTimeFormatter;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import tools.jackson.databind.JsonNode;
import vn.utbridora.auth.ai.AiConnection;
import vn.utbridora.auth.ai.AiJsonContract;
import vn.utbridora.auth.modules.internship.domain.WorkspaceRuleException;
import static vn.utbridora.auth.modules.internship.domain.WorkspaceRuleException.Kind.*;
import static vn.utbridora.auth.operations.WorkflowValues.actor;

/**
 * Provides Zero-PII AI workflow assistance across the internship loop:
 * 1) 100% local (0-token) Weekly Report Auto-Draft for Students from their real weekly tasks.
 * 2) Zero-PII Mentor Review Suggestion for Task Submissions & Weekly Reports (with fail-closed local fallback).
 */
@Service
public class AiWorkflowAssistService {
    private static final ZoneId VN_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final DateTimeFormatter DMY = DateTimeFormatter.ofPattern("dd/MM/yyyy").withZone(VN_ZONE);

    public record WeeklyDraftResponse(
        UUID caseId,
        String suggestedWeekStart,
        int taskCount,
        String completedWork,
        String difficulties,
        String nextPlan,
        String mode,
        int eventCount, boolean dataComplete, String notice, Instant dueAt
    ) {}

    public record SubmissionReviewRequest(String verdict, Integer expectedSubmissionVersion) {
        public SubmissionReviewRequest(String verdict) { this(verdict, null); }
    }

    public record ReviewDraftResponse(
        String mode,
        String suggestedVerdict,
        String comment,
        String privacySummary, String sourceRef, Integer sourceVersion
    ) {
        public ReviewDraftResponse(String mode, String verdict, String comment, String privacy) {this(mode, verdict, comment, privacy, null, null);}
    }

    @org.springframework.beans.factory.annotation.Autowired(required=false)
    @org.springframework.beans.factory.annotation.Qualifier("onboardingClock")
    private Clock clock = Clock.systemUTC();
    private final JdbcTemplate jdbc;
    private final AiReviewDraftAccess reviews;
    private final AiConnection connection;
    private final StudentAssistAccess students;

    public AiWorkflowAssistService(JdbcTemplate jdbc, AiReviewDraftAccess reviews, AiConnection connection, StudentAssistAccess students) {
        this.jdbc = jdbc;
        this.reviews = Objects.requireNonNull(reviews);
        this.connection = Objects.requireNonNull(connection);
        this.students = Objects.requireNonNull(students);
    }

    /** Legacy clients use the current Vietnam week; newer clients send their selected Monday. */
    public WeeklyDraftResponse weeklyReportDraft(Authentication auth, UUID caseId) {
        return weeklyReportDraft(auth, caseId, null);
    }
    public WeeklyDraftResponse weeklyReportDraft(Authentication auth, UUID caseId, LocalDate weekStart) {
        LocalDate used = weekStart == null ? LocalDate.now(clock.withZone(VN_ZONE)).with(java.time.temporal.TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY)) : weekStart;
        students.week(auth, caseId, used);
        var draft = new WeeklyDraftTimeline(jdbc, clock).draft(auth, caseId, used);
        students.week(auth, caseId, used);
        return draft;
    }

    /** Zero-PII Mentor review assistant for a task submission. */
    public ReviewDraftResponse submissionReviewDraft(Authentication auth, UUID submissionId, SubmissionReviewRequest request) {
        var ctx = reviews.submission(auth, submissionId);
        if (request != null && request.expectedSubmissionVersion() != null && request.expectedSubmissionVersion() != ctx.versionNo()) throw new WorkspaceRuleException(VERSION_CONFLICT);
        String reqVerdict = request != null && request.verdict() != null
            && Set.of("ACCEPT", "REQUEST_REVISION").contains(request.verdict()) ? request.verdict() : null;

        var cleanTitle = TaskPlanAnonymizer.redactGenericPii(ctx.title());
        var cleanDesc = TaskPlanAnonymizer.redactGenericPii(ctx.description());
        var cleanNote = TaskPlanAnonymizer.redactGenericPii(ctx.note());
        int redactedCount = cleanTitle.count() + cleanDesc.count() + cleanNote.count();
        String privacy = redactedCount > 0
            ? "Đã tự động che " + redactedCount + " thông tin nhạy cảm trước khi tạo gợi ý."
            : "Không gửi họ tên hay thông tin định danh sinh viên ra ngoài.";

        String fallbackVerdict = reqVerdict; // Only a human choice, never inferred from note length or revision count.

        {
            String prompt = """
                Bạn là Mentor hướng dẫn thực tập trên UTBridora. Hãy soạn một đoạn nhận xét bài nộp ngắn gọn, khách quan, mang tính hướng dẫn bằng tiếng Việt (3-5 câu, không dùng ký hiệu markdown ** hay ###).
                - Nhiệm vụ: %s
                - Yêu cầu nhiệm vụ: %s
                - Phiên bản bài nộp: v%d (%s)
                - Giải trình của sinh viên (đã che PII): %s
                - Hướng kết quả Mentor đang cân nhắc: %s
                Chưa đọc nội dung tệp/liên kết. Chỉ gợi ý điểm cần kiểm tra, không khẳng định đã đọc/đạt/hoàn thành, không quyết định ACCEPT hay REQUEST_REVISION.
                Chỉ trả về DUY NHẤT JSON hợp lệ: {"comment":"string (tối đa 1200 ký tự)"}
                """.formatted(
                cleanTitle.text(),
                truncate(cleanDesc.text(), 800),
                ctx.versionNo(),
                ctx.lateFlag() ? "nộp trễ hạn" : "nộp đúng hạn",
                cleanNote.text().isBlank() ? "(sinh viên chỉ đính kèm tệp/liên kết, không nhập ghi chú)" : truncate(cleanNote.text(), 1000),
                reqVerdict != null ? reqVerdict : "Mentor chưa chọn; không đề xuất phán quyết"
            );
            var result = connection.generate(AiConnection.Feature.SUBMISSION_REVIEW, actor(auth), submissionId.toString(), prompt,
                () -> { if (!ctx.equals(reviews.submission(auth, submissionId))) throw new WorkspaceRuleException(VERSION_CONFLICT); },
                node -> AiJsonContract.only(node, Set.of("comment", "suggestedVerdict"))
                    && safeReview(node));
            if (!ctx.equals(reviews.submission(auth, submissionId))) throw new WorkspaceRuleException(VERSION_CONFLICT);
            if (result.generated()) {
                JsonNode node = result.content();
                return new ReviewDraftResponse(result.provider(), reqVerdict,
                    reviewCaution(node.path("comment").asString()), privacy, "submission:" + submissionId, ctx.versionNo());
            }
        }

        String localComment = buildLocalSubmissionReview(cleanTitle.text(), ctx.versionNo(), ctx.lateFlag(), cleanNote.text(), fallbackVerdict);
        return new ReviewDraftResponse("local-fallback", fallbackVerdict, localComment, privacy, "submission:" + submissionId, ctx.versionNo());
    }

    /** Zero-PII Mentor review assistant for a weekly report. */
    public ReviewDraftResponse weeklyReportReviewDraft(Authentication auth, UUID reportId) {
        return weeklyReportReviewDraft(auth, reportId, null);
    }
    public ReviewDraftResponse weeklyReportReviewDraft(Authentication auth, UUID reportId, Integer expectedRevision) {
        var ctx = reviews.report(auth, reportId);
        if (expectedRevision != null && expectedRevision != ctx.revNo()) throw new WorkspaceRuleException(VERSION_CONFLICT);

        var cleanWork = TaskPlanAnonymizer.redactGenericPii(ctx.work());
        var cleanDiff = TaskPlanAnonymizer.redactGenericPii(ctx.diff());
        var cleanPlan = TaskPlanAnonymizer.redactGenericPii(ctx.plan());
        int redacted = cleanWork.count() + cleanDiff.count() + cleanPlan.count();
        String privacy = redacted > 0
            ? "Đã tự động che " + redacted + " thông tin nhạy cảm trước khi tạo gợi ý."
            : "Không gửi họ tên hay thông tin định danh sinh viên ra ngoài.";

        {
            String prompt = """
                Bạn là Mentor hướng dẫn thực tập trên UTBridora. Hãy soạn nhận xét báo cáo tuần ngắn gọn, cụ thể, khích lệ và định hướng rõ bằng tiếng Việt (3-5 câu, không dùng markdown ** hay ###).
                - Tuần bắt đầu: %s (Bản %d, %s)
                - Việc đã làm: %s
                - Khó khăn: %s
                - Kế hoạch tiếp theo: %s
                Chưa đọc tệp/liên kết. Không khẳng định đã kiểm tra, đã hoàn thành hoặc đạt yêu cầu; chỉ gợi ý câu hỏi và điểm cần Mentor kiểm tra.
                Chỉ trả về DUY NHẤT JSON hợp lệ: {"comment":"string (tối đa 1200 ký tự)"}
                """.formatted(
                ctx.weekStart(), ctx.revNo(), ctx.lateFlag() ? "nộp trễ hạn" : "nộp đúng hạn",
                truncate(cleanWork.text(), 1000),
                cleanDiff.text().isBlank() ? "(không nêu khó khăn)" : truncate(cleanDiff.text(), 600),
                truncate(cleanPlan.text(), 600)
            );
            var result = connection.generate(AiConnection.Feature.WEEKLY_REVIEW, actor(auth), reportId.toString(), prompt,
                () -> { if (!ctx.equals(reviews.report(auth, reportId))) throw new WorkspaceRuleException(VERSION_CONFLICT); },
                node -> AiJsonContract.only(node, Set.of("comment")) && safeReview(node));
            if (!ctx.equals(reviews.report(auth, reportId))) throw new WorkspaceRuleException(VERSION_CONFLICT);
            if (result.generated()) return new ReviewDraftResponse(result.provider(), null,
                reviewCaution(result.content().path("comment").asString()), privacy, "report:" + reportId, ctx.revNo());
        }

        String localComment = buildLocalWeeklyReview(ctx.weekStart(), ctx.revNo(), ctx.lateFlag(), cleanDiff.text());
        return new ReviewDraftResponse("local-fallback", null, localComment, privacy, "report:" + reportId, ctx.revNo());
    }

    private static String reviewCaution(String comment) {
        return "Gợi ý để Mentor rà soát; hệ thống chưa đọc nội dung tệp/liên kết. " + comment.replace("**", "").strip();
    }
    private static boolean safeReview(JsonNode node) {
        if (!AiJsonContract.text(node, "comment", 1200)) return false;
        String folded = java.text.Normalizer.normalize(node.path("comment").asString().toLowerCase(Locale.ROOT), java.text.Normalizer.Form.NFD).replaceAll("\\p{M}", "").replace('đ', 'd');
        return !folded.matches("(?s).*(da kiem tra|da doc|da xem|da doi chieu|da xac minh|da hoan thanh|hoan thanh tot|dap ung yeu cau|dat yeu cau|chap nhan hoan thanh|hoan thanh day du|verified the artifact|fully completed|completed successfully|meets (all|the) requirements).*" );
    }
    private static String buildLocalSubmissionReview(String title, int versionNo, boolean lateFlag, String note, String verdict) {
        return reviewCaution("Với bản nộp v" + versionNo + " của nhiệm vụ \"" + title + "\", hãy đối chiếu sản phẩm với yêu cầu, kiểm tra minh chứng và nêu điểm cần làm rõ trước khi quyết định."
            + (lateFlag ? " Có ghi nhận nộp trễ; Mentor cân nhắc phản hồi về thời gian." : ""));
    }
    private static String buildLocalWeeklyReview(String weekStart, int revNo, boolean lateFlag, String difficulties) {
        return reviewCaution("Với báo cáo tuần " + weekStart + " (bản " + revNo + "), hãy đối chiếu các đầu việc, khó khăn và kế hoạch với minh chứng; yêu cầu bổ sung nếu chưa đủ căn cứ."
            + (lateFlag ? " Có ghi nhận nộp trễ." : ""));
    }

    private static String truncate(String s, int max) {
        if (s == null) return "";
        return s.length() <= max ? s : s.substring(0, max) + "…";
    }
}
