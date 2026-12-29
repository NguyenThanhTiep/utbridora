package vn.utbridora.auth.partner;

import java.util.*;
import java.util.regex.Pattern;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import vn.utbridora.auth.security.AppPrincipal;
import static vn.utbridora.auth.partner.AssistantController.*;

/**
 * 100% local, zero-token, zero-egress live-metrics responder for the floating Portal Assistant ("U").
 * Answers scoped personal/group/organization count queries directly from MySQL strictly for the
 * authenticated principal without ever sending database records to any external LLM or exposing
 * unconsented student PII.
 */
@Component
public class AssistantLiveStatsService {
    private static final Logger log = LoggerFactory.getLogger(AssistantLiveStatsService.class);

    private static final Pattern HOW_OR_WHERE = Pattern.compile(
        "\\b(o dau|the nao|lam sao|cach |la gi|dieu kien|dung de lam gi|dung lam gi|tai sao|vi sao|huong dan cach|huong dan thao tac|huong dan quy trinh|huong dan su dung|huong dan toi lam|huong dan minh lam|quy trinh|buoc nao|can gi)\\b");
    private static final Pattern LIVE_INTENT = Pattern.compile(
        "\\b(bao nhieu|may |con may|con bao nhieu|hien co|dang co|chua nop|chua xong|chua lam|qua han|cho duyet|cho nhan xet|cho phan hoi|cho xet|dang cho|thong ke nhanh|tom tat nhanh|thieu ky nang|so sanh ky nang|ky nang con thieu)\\b"
        + "|\\b(tien do|tinh hinh|cong viec|nhiem vu|loi moi|ho so|nhom|ky nang)\\s+(?:cua )?(?:toi|minh|em|nhom minh|nhom toi|truong minh|cong ty minh|doanh nghiep minh)\\b");

    private final JdbcTemplate jdbc;
    private final JsonMapper json = JsonMapper.builder().build();

    public AssistantLiveStatsService(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public Optional<Answer> tryAnswer(AppPrincipal principal, AssistantKnowledge.Context context, Chat chat) {
        if (principal == null || context == null || context.publicPage() || chat == null || chat.message() == null) {
            return Optional.empty();
        }
        String q = TrainedIntentModel.fold(chat.message());
        if (q.isBlank() || HOW_OR_WHERE.matcher(q).find() || !LIVE_INTENT.matcher(q).find()) {
            return Optional.empty();
        }
        try {
            return switch (context.role()) {
                case "STUDENT" -> answerStudent(principal, context, q);
                case "ENTERPRISE" -> answerEnterprise(principal, context, q);
                case "SCHOOL_STAFF" -> answerSchool(principal, context, q);
                case "ADMIN" -> answerAdmin(context, q);
                default -> Optional.empty();
            };
        } catch (RuntimeException ex) {
            log.debug("Live stats lookup skipped: {}", ex.getMessage());
            return Optional.empty();
        }
    }

    private Optional<Answer> answerStudent(AppPrincipal principal, AssistantKnowledge.Context context, String q) {
        String userId = principal.userId();
        boolean asksSkills = mentions(q, "ky nang", "thieu ky nang", "so sanh ky nang");
        boolean asksInvites = mentions(q, "loi moi", "nguyen vong", "offer", "freelance");
        boolean asksTasks = mentions(q, "viec", "nhiem vu", "bai", "nop", "qua han", "chua xong", "chua lam", "tien do", "can sua", "hoan thanh");

        if (asksSkills) {
            return Optional.of(answerStudentSkillGap(userId));
        }

        if (asksInvites && !asksTasks) {
            long pendingInv = count("SELECT COUNT(*) FROM internship_invitations WHERE student_user_id=? AND state='PENDING'", userId);
            long prefs = count("SELECT COUNT(*) FROM student_preferences WHERE student_user_id=?", userId);
            long pendingOffers = count("""
                SELECT COUNT(*) FROM freelance_offers o
                JOIN freelance_applications a ON a.id = o.application_id
                WHERE a.student_user_id=? AND o.state='PENDING'
                """, userId);
            String reply = "Tình hình lời mời và nguyện vọng của bạn hiện tại:\n"
                + "• Lời mời thực tập đang chờ phản hồi: " + pendingInv + "\n"
                + "• Nguyện vọng thực tập đã gửi: " + prefs + "\n"
                + "• Offer Freelance đang chờ bạn xác nhận: " + pendingOffers;
            List<Action> actions = new ArrayList<>();
            actions.add(new Action("Lời mời", "route", "/loi-moi"));
            actions.add(pendingOffers > 0
                ? new Action("Freelance", "route", "/freelance")
                : new Action("Nguyện vọng", "route", "/nguyen-vong"));
            return Optional.of(localDbAnswer(reply, "LIVE_STATS_STUDENT", actions,
                List.of("Mình còn mấy nhiệm vụ chưa nộp?", "Bật chia sẻ họ tên và xem kỳ thực tập ở đâu?")));
        }

        if (asksTasks || mentions(q, "cua toi", "cua minh", "cua em")) {
            var rows = jdbc.queryForList("""
                SELECT a.state,
                       CASE WHEN t.due_at < UTC_TIMESTAMP(6) AND a.state NOT IN ('SUBMITTED','COMPLETED') THEN 1 ELSE 0 END AS is_overdue
                FROM internship_task_assignments a
                JOIN internship_tasks t ON t.id = a.task_id
                WHERE a.student_user_id = ?
                """, userId);
            int total = rows.size(), open = 0, submitted = 0, revision = 0, completed = 0, overdue = 0;
            for (var r : rows) {
                String state = String.valueOf(r.get("state"));
                switch (state) {
                    case "NEW", "IN_PROGRESS" -> open++;
                    case "SUBMITTED" -> submitted++;
                    case "REVISION_REQUIRED" -> revision++;
                    case "COMPLETED" -> completed++;
                }
                if (((Number) r.get("is_overdue")).intValue() == 1) overdue++;
            }
            long pendingInv = count("SELECT COUNT(*) FROM internship_invitations WHERE student_user_id=? AND state='PENDING'", userId);
            String reply = total == 0
                ? "Hiện bạn chưa có nhiệm vụ thực tập nào được giao trong hệ thống"
                    + (pendingInv > 0 ? " (bạn đang có " + pendingInv + " lời mời thực tập chờ phản hồi)." : ".")
                : "Tiến độ nhiệm vụ thực tập hiện tại của bạn (" + total + " nhiệm vụ):\n"
                    + "• Chưa xong (Mới / Đang làm): " + open + "\n"
                    + "• Cần sửa theo nhận xét Mentor: " + revision + "\n"
                    + "• Đã nộp, đang chờ Mentor nhận xét: " + submitted + "\n"
                    + "• Đã hoàn thành: " + completed + "\n"
                    + (overdue > 0 ? "• Lưu ý: có " + overdue + " nhiệm vụ đang quá hạn." : "• Hiện chưa có nhiệm vụ nào quá hạn.");
            List<Action> actions = new ArrayList<>();
            actions.add(new Action("Nhiệm vụ thực tập", "route", "/thuc-tap/nhiem-vu"));
            if (pendingInv > 0) actions.add(new Action("Lời mời", "route", "/loi-moi"));
            return Optional.of(localDbAnswer(reply, "LIVE_STATS_STUDENT", actions,
                List.of("Mình có mấy lời mời đang chờ?", "Nộp bài tập và báo cáo tuần ở đâu?")));
        }
        return Optional.empty();
    }

    private Optional<Answer> answerEnterprise(AppPrincipal principal, AssistantKnowledge.Context context, String q) {
        String userId = principal.userId();
        boolean asksHrScope = !context.isMentor() && mentions(q, "hop tac", "xac minh", "ung vien", "dot", "tiep nhan", "cong ty", "doanh nghiep");
        boolean asksMentorInv = mentions(q, "loi moi huong dan", "loi moi mentor");

        if (context.isMentor() || (!asksHrScope && mentions(q, "bai", "cho duyet", "cho nhan xet", "qua han", "nhom", "nhiem vu", "viec", "can sua", "tien do", "loi moi huong dan"))) {
            long mentorGroups = count("""
                SELECT COUNT(DISTINCT group_id) FROM internship_context_assignments
                WHERE user_id=? AND kind='MENTOR' AND active=TRUE
                  AND valid_from<=UTC_TIMESTAMP(6) AND valid_until>=UTC_TIMESTAMP(6)
                  AND group_id IS NOT NULL
                """, userId);
            long pendingMentorInv = count("""
                SELECT COUNT(*) FROM mentor_invitation_refs
                WHERE (user_id=? OR LOWER(email)=LOWER(?)) AND state='PENDING'
                """, userId, principal.getUsername() == null ? "" : principal.getUsername());

            if (asksMentorInv && mentorGroups == 0) {
                String reply = pendingMentorInv > 0
                    ? "Bạn đang có " + pendingMentorInv + " lời mời hướng dẫn thực tập ở trạng thái chờ chấp thuận."
                    : "Hiện bạn không có lời mời hướng dẫn thực tập nào đang chờ chấp thuận.";
                return Optional.of(localDbAnswer(reply, "LIVE_STATS_MENTOR",
                    List.of(new Action("Lời mời hướng dẫn", "route", "/workspace/mentor-invitations")),
                    List.of("Tạo tài khoản và luồng hoạt động của Mentor thế nào?", "Dùng @chatbot và AI chia việc cho sinh viên thế nào?")));
            }

            if (mentorGroups > 0 || context.isMentor()) {
                var rows = jdbc.queryForList("""
                    SELECT a.state,
                           CASE WHEN t.due_at < UTC_TIMESTAMP(6) AND a.state NOT IN ('SUBMITTED','COMPLETED') THEN 1 ELSE 0 END AS is_overdue
                    FROM internship_task_assignments a
                    JOIN internship_tasks t ON t.id = a.task_id
                    WHERE t.group_id IN (
                        SELECT DISTINCT group_id FROM internship_context_assignments
                        WHERE user_id=? AND kind='MENTOR' AND active=TRUE
                          AND valid_from<=UTC_TIMESTAMP(6) AND valid_until>=UTC_TIMESTAMP(6)
                          AND group_id IS NOT NULL
                    )
                    """, userId);
                int total = rows.size(), open = 0, submitted = 0, revision = 0, completed = 0, overdue = 0;
                for (var r : rows) {
                    switch (String.valueOf(r.get("state"))) {
                        case "NEW", "IN_PROGRESS" -> open++;
                        case "SUBMITTED" -> submitted++;
                        case "REVISION_REQUIRED" -> revision++;
                        case "COMPLETED" -> completed++;
                    }
                    if (((Number) r.get("is_overdue")).intValue() == 1) overdue++;
                }
                String reply = "Tổng hợp nhanh phạm vi Mentor của bạn (" + mentorGroups + " nhóm đang phụ trách, " + total + " lượt giao việc):\n"
                    + "• Bài nộp đang chờ Mentor nhận xét: " + submitted + "\n"
                    + "• Việc sinh viên đang làm / chưa bắt đầu: " + open + "\n"
                    + "• Việc đang yêu cầu sửa: " + revision + "\n"
                    + "• Việc đã hoàn thành: " + completed + "\n"
                    + (overdue > 0 ? "• Lưu ý: có " + overdue + " lượt đang quá hạn." : "• Hiện chưa có nhiệm vụ nào quá hạn.")
                    + (pendingMentorInv > 0 ? "\n• Bạn còn " + pendingMentorInv + " lời mời hướng dẫn chờ chấp thuận." : "");
                List<Action> actions = new ArrayList<>();
                actions.add(new Action("Nhóm thực tập", "route", "/workspace/internship/groups"));
                if (pendingMentorInv > 0) actions.add(new Action("Lời mời hướng dẫn", "route", "/workspace/mentor-invitations"));
                return Optional.of(localDbAnswer(reply, "LIVE_STATS_MENTOR", actions,
                    List.of("Dùng @chatbot xem tiến độ, nhắc hạn và chờ duyệt thế nào?", "Đánh giá sinh viên ở đâu?")));
            }
        }

        if (!context.isMentor()) {
            long pendingCoops = count("""
                SELECT COUNT(*) FROM cooperations c
                JOIN memberships m ON m.organization_id = c.enterprise_org_id
                WHERE m.user_id=? AND m.role='ENTERPRISE' AND m.active=TRUE
                  AND c.state IN ('SUBMITTED','NEEDS_CHANGES')
                """, userId);
            long approvedCoops = count("""
                SELECT COUNT(*) FROM cooperations c
                JOIN memberships m ON m.organization_id = c.enterprise_org_id
                WHERE m.user_id=? AND m.role='ENTERPRISE' AND m.active=TRUE
                  AND c.state='APPROVED'
                """, userId);
            long sharedCandidates = count("""
                SELECT COUNT(*) FROM proposal_items pi
                JOIN proposal_batches pb ON pb.id = pi.batch_id
                JOIN cooperations c ON c.id = pb.cooperation_id
                JOIN memberships m ON m.organization_id = c.enterprise_org_id
                WHERE m.user_id=? AND m.role='ENTERPRISE' AND m.active=TRUE
                  AND pi.state='SHARED'
                """, userId);
            long activeCases = count("""
                SELECT COUNT(*) FROM internship_cases ic
                JOIN memberships m ON m.organization_id = ic.enterprise_org_id
                WHERE m.user_id=? AND m.role='ENTERPRISE' AND m.active=TRUE
                  AND ic.state='IN_PROGRESS'
                """, userId);
            long cohorts = count("""
                SELECT COUNT(*) FROM internship_cohorts ic
                JOIN memberships m ON m.organization_id = ic.enterprise_org_id
                WHERE m.user_id=? AND m.role='ENTERPRISE' AND m.active=TRUE
                """, userId);
            String reply = "Tổng hợp nhanh phạm vi doanh nghiệp của bạn:\n"
                + "• Đề nghị hợp tác đang chờ duyệt / bổ sung: " + pendingCoops + " (đã duyệt: " + approvedCoops + ")\n"
                + "• Ứng viên đã được trường chia sẻ hồ sơ chờ phản hồi: " + sharedCandidates + "\n"
                + "• Đợt thực tập đang quản lý: " + cohorts + " | Hồ sơ thực tập đang thực hiện: " + activeCases;
            List<Action> actions = new ArrayList<>();
            if (sharedCandidates > 0) actions.add(new Action("Ứng viên đề xuất", "route", "/enterprise/proposals"));
            else if (pendingCoops > 0) actions.add(new Action("Hợp tác", "route", "/enterprise/cooperations"));
            actions.add(new Action("Không gian thực tập", "route", "/workspace/internship/overview"));
            return Optional.of(localDbAnswer(reply, "LIVE_STATS_ENTERPRISE", actions.stream().limit(2).toList(),
                List.of("Tạo đợt thực tập và chia nhóm sinh viên thế nào?", "Theo dõi vấn đề thực tập và ghi nhận ý định tuyển dụng ở đâu?")));
        }
        return Optional.empty();
    }

    private Optional<Answer> answerSchool(AppPrincipal principal, AssistantKnowledge.Context context, String q) {
        String userId = principal.userId();
        long pendingVerif = count("""
            SELECT COUNT(*) FROM enterprise_verifications ev
            JOIN memberships m ON m.organization_id = ev.school_org_id
            WHERE m.user_id=? AND m.role='SCHOOL_STAFF' AND m.active=TRUE
              AND ev.state='SUBMITTED'
            """, userId);
        long pendingCoops = count("""
            SELECT COUNT(*) FROM cooperations c
            JOIN memberships m ON m.organization_id = c.school_org_id
            WHERE m.user_id=? AND m.role='SCHOOL_STAFF' AND m.active=TRUE
              AND c.state='SUBMITTED'
            """, userId);
        long activeCases = count("""
            SELECT COUNT(*) FROM internship_cases ic
            JOIN memberships m ON m.organization_id = ic.school_org_id
            WHERE m.user_id=? AND m.role='SCHOOL_STAFF' AND m.active=TRUE
              AND ic.state='IN_PROGRESS'
            """, userId);
        String reply = "Tổng hợp nhanh hồ sơ thuộc phạm vi nhà trường của bạn:\n"
            + "• Hồ sơ xác minh doanh nghiệp chờ duyệt: " + pendingVerif + "\n"
            + "• Đề nghị hợp tác chờ duyệt: " + pendingCoops + "\n"
            + "• Hồ sơ thực tập đang thực hiện (IN_PROGRESS): " + activeCases;
        List<Action> actions = new ArrayList<>();
        if (pendingVerif > 0) actions.add(new Action("Xác minh doanh nghiệp", "route", "/school/verifications"));
        if (pendingCoops > 0) actions.add(new Action("Duyệt hợp tác", "route", "/school/cooperations"));
        if (actions.size() < 2) actions.add(new Action("Theo dõi hồ sơ thực tập", "route", "/school/internship-cases"));
        return Optional.of(localDbAnswer(reply, "LIVE_STATS_SCHOOL", actions.stream().limit(2).toList(),
            List.of("Duyệt và kích hoạt tiếp nhận thực tập ở đâu?", "Công bố đánh giá và thiết lập rubric ở đâu?")));
    }

    private Optional<Answer> answerAdmin(AssistantKnowledge.Context context, String q) {
        long pendingApps = count("SELECT COUNT(*) FROM organization_applications WHERE state IN ('SUBMITTED','UNDER_REVIEW')");
        long pendingSensitive = count("SELECT COUNT(*) FROM network_sensitive_decisions WHERE state='PROPOSED'");
        long openReviewCases = count("SELECT COUNT(*) FROM network_review_cases WHERE state IN ('SUBMITTED','UNDER_REVIEW')");
        String reply = "Tổng hợp nhanh hàng đợi quản trị hệ thống:\n"
            + "• Hồ sơ đăng ký tổ chức chờ xét duyệt: " + pendingApps + "\n"
            + "• Quyết định nhạy cảm chờ phê duyệt: " + pendingSensitive + "\n"
            + "• Hồ sơ rà soát mạng lưới đang xử lý: " + openReviewCases;
        List<Action> actions = List.of(
            new Action("Xét duyệt tổ chức", "route", "/admin/organization-applications"),
            new Action("Quyết định nhạy cảm", "route", "/admin/sensitive-decisions")
        );
        return Optional.of(localDbAnswer(reply, "LIVE_STATS_ADMIN", actions,
            List.of("Xử lý hồ sơ rà soát mạng lưới ở đâu?", "Xem nhật ký kiểm toán ở đâu?")));
    }

    private Answer answerStudentSkillGap(String userId) {
        var studentRows = jdbc.queryForList("""
            SELECT sps.skill_code, COALESCE(s.name, sps.skill_code) AS skill_name
            FROM student_profile_skills sps
            JOIN student_profiles sp ON sp.id = sps.profile_id
            LEFT JOIN skills s ON s.skill_code = sps.skill_code
            WHERE sp.user_id = ?
            """, userId);
        Set<String> ownCodes = new HashSet<>();
        for (var r : studentRows) {
            ownCodes.add(String.valueOf(r.get("skill_code")).toUpperCase(Locale.ROOT));
        }
        var demandRows = jdbc.queryForList("""
            SELECT d.data_json
            FROM demands d
            JOIN cooperations c ON c.demand_id = d.id
            JOIN memberships m ON m.organization_id = d.school_org_id
            WHERE m.user_id = ? AND m.role = 'STUDENT' AND m.active = TRUE
              AND c.state = 'APPROVED' AND d.soft_deleted_at IS NULL
            LIMIT 40
            """, userId);
        Map<String, Integer> missingFreq = new HashMap<>();
        for (var r : demandRows) {
            try {
                JsonNode data = json.readTree(String.valueOf(r.get("data_json")));
                for (String key : List.of("requiredSkills", "preferredSkills")) {
                    JsonNode arr = "requiredSkills".equals(key) ? data.path("required").path("skills") : data.path("preferredSkills");
                    if (arr.isArray()) {
                        for (JsonNode item : arr) {
                            String code = item.isString() ? item.asString() : item.path("skillCode").asString(item.path("code").asString(""));
                            if (!code.isBlank() && !ownCodes.contains(code.toUpperCase(Locale.ROOT))) {
                                missingFreq.merge(code.toUpperCase(Locale.ROOT), "requiredSkills".equals(key) ? 2 : 1, Integer::sum);
                            }
                        }
                    }
                }
            } catch (Exception ignored) {}
        }
        List<String> topMissingCodes = missingFreq.entrySet().stream()
            .sorted((a, b) -> Integer.compare(b.getValue(), a.getValue()))
            .limit(5)
            .map(Map.Entry::getKey)
            .toList();
        List<String> topMissingNames = new ArrayList<>();
        for (String code : topMissingCodes) {
            var names = jdbc.queryForList("SELECT name FROM skills WHERE UPPER(skill_code)=? LIMIT 1", String.class, code);
            topMissingNames.add(names.isEmpty() ? code : names.getFirst() + " (" + code + ")");
        }
        String reply;
        if (demandRows.isEmpty()) {
            reply = "Hồ sơ của bạn hiện đã khai báo " + ownCodes.size() + " kỹ năng chuẩn. Hiện chưa có nhu cầu thực tập đã duyệt trong trường để đối chiếu kỹ năng còn thiếu.";
        } else if (topMissingNames.isEmpty()) {
            reply = "Hồ sơ của bạn đã khai báo " + ownCodes.size() + " kỹ năng chuẩn và đã phủ hầu hết kỹ năng đang được các doanh nghiệp trong trường tìm kiếm! Bạn có thể bổ sung thêm dự án hoặc CV để tăng sức thuyết phục.";
        } else {
            reply = "Đối chiếu hồ sơ của bạn (" + ownCodes.size() + " kỹ năng đã khai báo) với các vị trí thực tập đã duyệt tại trường:\n"
                + "• Những kỹ năng đang được doanh nghiệp tìm nhiều mà hồ sơ bạn chưa có: " + String.join(", ", topMissingNames) + ".\n"
                + "• Gợi ý: Nếu bạn đã học hoặc thực hành các kỹ năng này, hãy cập nhật ngay tại Hồ sơ và đính kèm minh chứng/dự án ở Hồ sơ năng lực.";
        }
        return localDbAnswer(reply, "LIVE_STATS_STUDENT_SKILLS",
            List.of(new Action("Hồ sơ", "route", "/ho-so"), new Action("Hồ sơ năng lực", "route", "/ho-so/nang-luc")),
            List.of("Tìm cơ hội thực tập ở đâu?", "Mình còn mấy nhiệm vụ chưa nộp?"));
    }

    private long count(String sql, Object... args) {
        Long value = jdbc.queryForObject(sql, Long.class, args);
        return value == null ? 0L : value;
    }

    private static boolean mentions(String q, String... terms) {
        for (String t : terms) {
            if (AssistantKnowledge.contains(q, t)) return true;
        }
        return false;
    }

    private static Answer localDbAnswer(String reply, String intent, List<Action> actions, List<String> suggestions) {
        return new Answer(reply, "local-db", intent, 1.0, List.copyOf(actions), List.copyOf(suggestions), List.copyOf(suggestions));
    }
}
