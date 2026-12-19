package vn.utbridora.auth.partner;

import java.net.URI;
import java.net.http.*;
import java.time.Duration;
import java.util.*;
import java.util.regex.Pattern;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import vn.utbridora.auth.modules.internship.ai.TaskPlanAnonymizer;
import static vn.utbridora.auth.partner.AssistantController.*;

/**
 * Hybrid RAG + Gemini/Ollama responder for the floating UTBridora assistant ("U").
 * Grounds every reply strictly in the authenticated role's allowed UTBridora routes & workflows,
 * redacts PII from user text/history before external calls, validates all action targets against
 * the caller's role allowlist, and falls back gracefully to LocalAssistantEngine on any error.
 */
@Component
public class AssistantLlmResponder {
    private static final Logger log = LoggerFactory.getLogger(AssistantLlmResponder.class);
    private static final Pattern CCCD_PII = Pattern.compile("(?<!\\d)\\d{9,12}(?!\\d)");
    private static final Pattern URL_SECRET = Pattern.compile("(?i)([?&](?:token|key|secret|password|auth|session)=)[^&\\s]+");

    private final boolean externalLlmEnabled;
    private final String provider;
    private final String geminiApiKey;
    private final String geminiModel;
    private final String ollamaBaseUrl;
    private final String ollamaModel;
    private final int timeoutMs;
    private final HttpClient http;
    private final JsonMapper json = JsonMapper.builder().build();

    public AssistantLlmResponder(
            @Value("${app.ai.external-llm-enabled:false}") boolean externalLlmEnabled,
            @Value("${app.ai.task-planner.provider:gemini}") String provider,
            @Value("${app.ai.task-planner.gemini-api-key:}") String geminiApiKey,
            @Value("${app.ai.task-planner.gemini-model:gemini-3.5-flash-lite}") String geminiModel,
            @Value("${app.ai.task-planner.ollama-base-url:http://host.docker.internal:11434}") String ollamaBaseUrl,
            @Value("${app.ai.task-planner.ollama-model:qwen2.5:7b}") String ollamaModel,
            @Value("${app.ai.task-planner.timeout-ms:15000}") int timeoutMs) {
        this.externalLlmEnabled = externalLlmEnabled;
        this.provider = provider == null ? "gemini" : provider.trim().toLowerCase(Locale.ROOT);
        this.geminiApiKey = geminiApiKey == null ? "" : geminiApiKey.trim();
        this.geminiModel = geminiModel == null || geminiModel.isBlank() ? "gemini-3.5-flash-lite" : geminiModel.trim();
        this.ollamaBaseUrl = ollamaBaseUrl == null ? "http://host.docker.internal:11434" : ollamaBaseUrl.trim().replaceAll("/+$", "");
        this.ollamaModel = ollamaModel == null || ollamaModel.isBlank() ? "qwen2.5:7b" : ollamaModel.trim();
        this.timeoutMs = Math.max(3000, Math.min(timeoutMs, 25000));
        this.http = HttpClient.newBuilder().connectTimeout(Duration.ofMillis(Math.min(this.timeoutMs, 6000))).build();
    }

    public boolean isEnabled() {
        return ("gemini".equals(provider) && externalLlmEnabled && !geminiApiKey.isBlank()) || "ollama".equals(provider);
    }

    private static final Pattern COMPLEX_QUERY = Pattern.compile(
        "(?iu)\\b(tai sao|vi sao|sao lai|bi loi|khong thay|k thay|chua thay|khong duoc|k duoc|nhung ma|neu nhu|truong hop|buoc tiep theo|sau do|roi sao|khac nhau|so sanh|giai thich)\\b");

    public Optional<Answer> enhance(Chat chat, AssistantKnowledge.Context context, Answer localAnswer) {
        if (!isEnabled()) return Optional.empty();
        // Local-first token saver: if LocalAssistantEngine already answered confidently and
        // the user is not asking a complex/troubleshooting/multi-part question, serve local at 0 token cost.
        if (shouldServeLocally(chat, localAnswer)) {
            return Optional.empty();
        }
        // Privacy circuit-breaker: if using external cloud LLM and the user pasted bulk sensitive data
        // (>= 3 PII markers such as emails/phones/IDs/tokens/names), refuse external egress and stay local.
        if ("gemini".equals(provider) && TaskPlanAnonymizer.redactGenericPii(chat.message()).count() >= 3) {
            log.info("Blocked external LLM call due to high-risk PII density in assistant message");
            return Optional.empty();
        }

        Map<String, Action> allowedActions = new LinkedHashMap<>();
        for (var topic : context.topics()) {
            if (!AssistantKnowledge.isTopicRelevantForSubRole(context, topic)) continue;
            for (var action : topic.actions()) {
                allowedActions.putIfAbsent(action.target(), action);
            }
        }
        for (var action : localAnswer.actions()) {
            if (!context.isMentor() || allowedActions.containsKey(action.target())) {
                allowedActions.putIfAbsent(action.target(), action);
            }
        }

        String prompt = buildPrompt(chat, context, localAnswer, allowedActions);
        try {
            String rawJson = "gemini".equals(provider) && !geminiApiKey.isBlank()
                ? callGemini(prompt)
                : callOllama(prompt);
            return parseResponse(rawJson, chat, context, localAnswer, allowedActions);
        } catch (Exception ex) {
            log.warn("Assistant LLM fallback to local engine: {}", ex.getMessage());
            return Optional.empty();
        }
    }

    private static boolean shouldServeLocally(Chat chat, Answer local) {
        if (local == null) return false;
        String intent = local.intent();
        String raw = chat.message() == null ? "" : chat.message().trim();
        if ("GREETING".equals(intent) && raw.length() <= 35) return true;
        if ("OUT_OF_SCOPE".equals(intent) || "CLARIFY".equals(intent)) return false;
        if (local.confidence() < 0.45) return false;
        // Escalate to Gemini for troubleshooting, "why", or multi-part natural questions.
        String folded = TrainedIntentModel.fold(raw);
        if (raw.length() > 75 || COMPLEX_QUERY.matcher(folded).find()) return false;
        long qMarks = raw.chars().filter(ch -> ch == '?').count();
        if (qMarks >= 2) return false;
        return true;
    }

    private String buildPrompt(Chat chat, AssistantKnowledge.Context context, Answer localAnswer, Map<String, Action> allowedActions) {
        StringBuilder sb = new StringBuilder();
        sb.append("Bạn là Trợ lý UTBridora — nền tảng kết nối Nhà trường, Doanh nghiệp và Sinh viên trong quản lý thực tập.\n");
        sb.append("Hãy trả lời tự nhiên, rõ ràng, súc tích bằng tiếng Việt (ưu tiên 2-5 câu hoặc danh sách đánh số 1, 2, 3 dễ đọc; không dùng ký hiệu markdown ** hay ### phức tạp).\n\n");

        sb.append("NGỮ CẢNH NGƯỜI DÙNG (Zero-PII):\n");
        sb.append("- Vai trò hiện tại: ").append(context.publicPage() ? "KHÁCH (trang công khai)" : roleLabel(context.role(), context.subRole())).append("\n");
        if (chat.currentScreen() != null && !chat.currentScreen().isBlank()) {
            sb.append("- Màn hình đang mở: ").append(chat.currentScreen()).append("\n");
        }
        if (chat.currentPath() != null && !chat.currentPath().isBlank()) {
            sb.append("- Đường dẫn hiện tại: ").append(chat.currentPath()).append("\n");
        }

        sb.append("\nKIẾN THỨC NGHIỆP VỤ CHUẨN TOÀN HỆ THỐNG UTBRIDORA (ĐỦ 22 BƯỚC DOANH NGHIỆP + NHÀ TRƯỜNG + SINH VIÊN + ADMIN):\n");
        sb.append("1. Đăng ký, Tổ chức và Đối tác: Đại diện đăng ký tài khoản (/dang-ky-to-chuc, mật khẩu 12–72 byte UTF-8) → nộp Hồ sơ đăng ký tổ chức (/onboarding, quyền đại diện/mandate, chờ Admin duyệt) → xây dựng Hồ sơ tổ chức công bố (/partners/manage, chọn phạm vi VERIFIED_PARTNER/EMAIL_VERIFIED_DISCOVERY) → tìm trường và gửi Đề nghị kết nối (/partners/directory, /partners/connections) → gửi Xác minh doanh nghiệp theo từng trường (/enterprise/verifications, tra cứu MST chỉ hỗ trợ xét duyệt).\n");
        sb.append("2. Hợp tác, Tuyển chọn và Tiếp nhận: Tạo Nhu cầu thực tập (/enterprise/demands) → Gửi đề nghị hợp tác (/enterprise/cooperations, chờ trường APPROVED) → Lập Kế hoạch tuyển chọn (/tuyen-chon) theo nhánh Phỏng vấn (đặt lịch, lưu RSVP trước khi mở phòng, chỉ ghi đã phỏng vấn sau khi kết thúc) hoặc Bài test tự luận/thực hành (phát hành đề trước kế hoạch, yêu cầu bổ sung, chấm bản mới nhất) và cấp quyền tuyển chọn (INTERVIEW/ASSESS) cho HR → Xem Ứng viên đề xuất đã có consent (/enterprise/proposals) và mời tuyển chọn → HR chấm và công bố kết quả (lưu ý công bố chưa tự động tiếp nhận) → Đại diện quyết định Tiếp nhận/Từ chối → chờ Nhà trường duyệt và kích hoạt placement ACTIVE + case IN_PROGRESS.\n");
        sb.append("3. Triển khai Thực tập (Coordinator, HR và Mentor): Coordinator phân công HR quản lý đợt tại Phân công (/workspace/assignments — tách riêng với quyền tuyển chọn) → HR tạo Đợt thực tập (/workspace/internship/cohorts), tiếp nhận sinh viên đã kích hoạt và chia nhóm → Mời Mentor cho nhóm (/enterprise/mentor-invitations); Mentor tự mở 'Lời mời hướng dẫn' (/workspace/mentor-invitations) bấm Chấp thuận (HR không chấp thuận thay) → Mentor mở 'Nhóm được giao' quản lý Bảng công việc (giao thủ công, nghiệm thu v1 → yêu cầu sửa → v2 → Chấp nhận, hoặc dùng 'AI chia việc' ẩn danh SV_1..SV_N), Trao đổi nhóm (trích dẫn, ghim/thu hồi, @nhắc tên, kéo thả tệp, dán ảnh Ctrl+V, và 4 lệnh @chatbot: chia việc, tiến độ, nhắc hạn, chờ duyệt), Lịch họp và Video Call trực tuyến, cấu hình Nhắc hạn nhiệm vụ tự động (gom thông báo chat 15 phút) → Nhận xét báo cáo tuần (REVIEWED) và chấm Đánh giá thực tập (/workspace/evaluations, rubric đúng trường/kỳ, gửi SUBMITTED chờ trường công bố PUBLISHED).\n");
        sb.append("4. Theo dõi, Ý định tuyển dụng và Kết thúc hồ sơ: Tại Quản lý thực tập (/workspace/operations), Coordinator/HR tạo và xử lý vấn đề (OPEN → IN_PROGRESS → RESOLVED), HR ghi nhận ý định tuyển dụng và ghi chú nội bộ (không phải cam kết việc làm). Điều kiện đóng hồ sơ Hoàn thành bình thường (NORMAL_COMPLETION) tại Theo dõi Case (/workspace/internship/cases): đã tới ngày kết thúc, toàn bộ nhiệm vụ COMPLETED, mọi báo cáo tuần REVIEWED, đánh giá PUBLISHED; kết thúc sớm không tính là hoàn thành và giữ nguyên lịch sử.\n");
        sb.append("5. Quy tắc bảo mật tên sinh viên: Mặc định họ tên sinh viên bị ẩn thành 'Thành viên N' hoặc mã hồ sơ. Sinh viên tự bật 'Cho phép xem họ tên' tại 'Thực tập của tôi' (khi nhà trường cho phép) thì HR, Mentor và sinh viên cùng nhóm mới thấy họ tên thật đồng nhất ở Chat, Lịch họp và Bảng công việc.\n");
        sb.append("6. Dự án Freelance (/freelance): Luồng độc lập với thực tập, không có giao dịch thanh toán thật. Doanh nghiệp tạo dự án nháp gắn hợp tác đã duyệt → gửi Nhà trường xét duyệt → công bố bản đã duyệt → xem ứng viên có consent Freelance → gửi Offer → sinh viên tự chấp nhận tạo thỏa thuận ACTIVE → nghiệm thu sản phẩm v1/v2 → đóng thỏa thuận.\n");
        sb.append("7. Sinh viên, Nhà trường và Quản trị: Sinh viên cập nhật Hồ sơ/Năng lực/CV, tìm Cơ hội, gửi Nguyện vọng, phản hồi Lời mời, theo dõi Thực tập của tôi, nộp bài/báo cáo tuần/xem điểm, tham gia Tuyển chọn và Freelance. Nhà trường vận hành kỳ/ngành, nhập và kích hoạt sinh viên, xác minh DN, duyệt hợp tác/Freelance, Matching, đề xuất, duyệt tiếp nhận và công bố điểm. Quản trị viên quản lý Người dùng, Tổ chức, Xét duyệt tổ chức, Quyết định nhạy cảm, Hồ sơ rà soát mạng lưới, Chiến dịch công bố, Thống kê đối chiếu, Tin tức, Đánh giá cộng đồng và Nhật ký kiểm toán.\n");
        if (context.isHr()) {
            sb.append("8. HR có phân công và quyền mời Mentor có thể gõ @chatbot mời mentor <email> trong Trao đổi nhóm. Lệnh chỉ mở biểu mẫu của nhóm hiện tại. HR phải kiểm tra email, nhập căn cứ phân công và xác nhận gửi. Người chưa có tài khoản tự kích hoạt qua email. Người đã có tài khoản tự chấp thuận nếu đang chờ nhận nhóm. Trợ lý U chỉ hướng dẫn, không tạo mật khẩu hoặc gửi lời mời.\n");
        } else {
            sb.append("8. Khi hỏi về luồng Mentor, chỉ hướng dẫn kích hoạt, chấp thuận nếu đang chờ, mở Nhóm được giao, nhận xét và đánh giá. Không gợi ý lệnh mời, thao tác gửi lời mời hay trang HR đã gửi.\n");
        }

        if (!allowedActions.isEmpty()) {
            sb.append("\nDANH SÁCH TRANG HỢP LỆ CHO VAI TRÒ NÀY (chỉ được chọn actionTargets từ đúng danh sách này):\n");
            for (var topic : context.topics()) {
                if (!AssistantKnowledge.isTopicRelevantForSubRole(context, topic)) continue;
                for (var act : topic.actions()) {
                    sb.append("- ").append(act.target()).append(" (").append(act.label()).append("): ").append(topic.instructions()).append("\n");
                }
            }
        }

        if (localAnswer.reply() != null && !localAnswer.reply().isBlank()
                && !"OUT_OF_SCOPE".equals(localAnswer.intent()) && !"CLARIFY".equals(localAnswer.intent())) {
            sb.append("\nGỢI Ý TỪ HỆ THỐNG NỘI BỘ (tham khảo nếu đúng ý người dùng):\n");
            sb.append(localAnswer.reply()).append("\n");
        }

        if (chat.history() != null && !chat.history().isEmpty()) {
            sb.append("\nLỊCH SỬ HỘI THOẠI GẦN ĐÂY (tối đa 2 lượt, đã ẩn danh PII):\n");
            int start = Math.max(0, chat.history().size() - 2);
            for (int i = start; i < chat.history().size(); i++) {
                var turn = chat.history().get(i);
                sb.append("user".equals(turn.role()) ? "Người dùng: " : "Trợ lý: ")
                  .append(sanitize(turn.content())).append("\n");
            }
        }

        Set<String> asked = collectAsked(chat);
        List<String> verifiedCandidates = AssistantKnowledge.allowedQuestionsForContext(context, asked);
        if (!verifiedCandidates.isEmpty()) {
            sb.append("\nDANH SÁCH CÂU HỎI GỢI Ý HỢP LỆ CHO VAI TRÒ NÀY (chọn ĐÚNG 2 câu từ danh sách này cho trường suggestions):\n");
            for (String candidate : verifiedCandidates) {
                sb.append("- ").append(candidate).append("\n");
            }
        }

        sb.append("\nCÂU HỎI HIỆN TẠI CỦA NGƯỜI DÙNG (đã ẩn danh PII):\n");
        sb.append(sanitize(chat.message())).append("\n\n");

        sb.append("QUY TẮC TRẢ LỜI:\n");
        sb.append("- Chỉ trả về DUY NHẤT một JSON hợp lệ dạng:\n");
        sb.append("{\"reply\":\"string\",\"actionTargets\":[\"/duong-dan-hop-le\"],\"suggestions\":[\"Câu hỏi gợi ý 1\",\"Câu hỏi gợi ý 2\"],\"inScope\":true}\n");
        sb.append("- KHÔNG tự bịa tính năng, tên nút hay quyền không tồn tại (ví dụ: AI chia việc luôn có bước Mentor xem trước và bấm xác nhận trước khi lưu; HR chỉ xem bản nháp tham khảo hoặc sao chép gửi Mentor, còn Mentor phụ trách nhóm mới lưu thẳng vào Bảng công việc).\n");
        sb.append("- actionTargets: tối đa 2 đường dẫn lấy ĐÚNG NGUYÊN VĂN từ danh sách trang hợp lệ ở trên (chọn trang sát nhất để người dùng bấm nhảy tới ngay; nếu không cần chuyển trang thì để []). Không bao giờ tự bịa đường dẫn.\n");
        sb.append("- suggestions: chọn ĐÚNG 2 câu NGUYÊN VĂN từ 'DANH SÁCH CÂU HỎI GỢI Ý HỢP LỆ' ở trên, là bước tiếp theo sát nhất với nhu cầu vừa hỏi. KHÔNG tự chế câu mới ngoài danh sách và KHÔNG lặp lại chủ đề vừa trả lời.\n");
        sb.append("- Nếu người dùng hỏi chủ đề ngoài UTBridora (thời tiết, giải trí, lập trình chung không liên quan hệ thống), đặt inScope=false và từ chối lịch sự, hướng về hỗ trợ UTBridora.\n");
        return sb.toString();
    }

    private String callGemini(String prompt) throws Exception {
        Map<String, Object> payload = Map.of(
            "contents", List.of(Map.of(
                "role", "user",
                "parts", List.of(Map.of("text", prompt))
            )),
            "generationConfig", Map.of(
                "temperature", 0.25,
                "responseMimeType", "application/json"
            )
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
        JsonNode root = json.readTree(resp.body());
        JsonNode textNode = root.path("candidates").path(0).path("content").path("parts").path(0).path("text");
        if (textNode.isMissingNode() || !textNode.isString()) {
            throw new IllegalStateException("Gemini empty response");
        }
        return textNode.asString();
    }

    private String callOllama(String prompt) throws Exception {
        Map<String, Object> payload = Map.of(
            "model", ollamaModel,
            "stream", false,
            "format", "json",
            "messages", List.of(Map.of("role", "user", "content", prompt))
        );
        URI uri = URI.create(ollamaBaseUrl + "/api/chat");
        HttpRequest req = HttpRequest.newBuilder(uri)
            .timeout(Duration.ofMillis(timeoutMs))
            .header("Content-Type", "application/json")
            .POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(payload)))
            .build();
        HttpResponse<String> resp = http.send(req, HttpResponse.BodyHandlers.ofString());
        if (resp.statusCode() < 200 || resp.statusCode() >= 300) {
            throw new IllegalStateException("Ollama HTTP " + resp.statusCode());
        }
        JsonNode root = json.readTree(resp.body());
        return root.path("message").path("content").asString("");
    }

    private Optional<Answer> parseResponse(String raw, Chat chat, AssistantKnowledge.Context context, Answer localAnswer, Map<String, Action> allowedActions) {
        String cleaned = raw == null ? "" : raw.trim();
        if (cleaned.startsWith("```")) {
            cleaned = cleaned.replaceFirst("^```[a-zA-Z]*\\s*", "").replaceFirst("\\s*```$", "").trim();
        }
        JsonNode node = json.readTree(cleaned);
        String reply = node.path("reply").asString("").trim();
        if (reply.isEmpty()) return Optional.empty();
        // Strip accidental markdown bold markers so plain text UI looks clean.
        reply = reply.replace("**", "");
        if (reply.length() > 1600) reply = reply.substring(0, 1600).trim() + "…";

        List<Action> actions = new ArrayList<>();
        Set<String> seenTargets = new LinkedHashSet<>();
        Set<String> seenLabels = new LinkedHashSet<>();
        JsonNode targets = node.path("actionTargets");
        if (targets.isArray()) {
            for (JsonNode t : targets) {
                String path = t.asString("").trim();
                Action match = allowedActions.get(path);
                if (match != null && seenTargets.add(path) && seenLabels.add(match.label().toLowerCase(Locale.ROOT))) {
                    actions.add(match);
                    if (actions.size() >= 2) break;
                }
            }
        }

        Set<String> asked = collectAsked(chat);
        List<String> verifiedCandidates = AssistantKnowledge.allowedQuestionsForContext(context, asked);
        Map<String, String> verifiedLookup = new LinkedHashMap<>();
        for (String v : verifiedCandidates) {
            verifiedLookup.put(TrainedIntentModel.fold(v), v);
        }
        List<String> suggestions = new ArrayList<>();
        JsonNode sugNode = node.path("suggestions");
        if (sugNode.isArray()) {
            for (JsonNode s : sugNode) {
                String text = s.asString("").trim();
                String folded = TrainedIntentModel.fold(text);
                String canonical = verifiedLookup.get(folded);
                if (canonical != null
                        && suggestions.stream().noneMatch(existing -> existing.equalsIgnoreCase(canonical))) {
                    suggestions.add(canonical);
                    if (suggestions.size() >= 2) break;
                }
            }
        }
        if (suggestions.size() < 2) {
            for (String next : AssistantKnowledge.followUpSuggestions(context, localAnswer.intent(), null, asked)) {
                if (suggestions.stream().noneMatch(existing -> existing.equalsIgnoreCase(next))) {
                    suggestions.add(next);
                    if (suggestions.size() >= 2) break;
                }
            }
        }

        boolean inScope = node.path("inScope").asBoolean(true);
        if (inScope && actions.isEmpty() && localAnswer.confidence() >= 0.40) {
            for (var fallbackAction : localAnswer.actions()) {
                if (seenTargets.add(fallbackAction.target()) && seenLabels.add(fallbackAction.label().toLowerCase(Locale.ROOT))) {
                    actions.add(fallbackAction);
                    if (actions.size() >= 2) break;
                }
            }
        }
        String intent = !inScope ? "OUT_OF_SCOPE"
            : ("OUT_OF_SCOPE".equals(localAnswer.intent()) || "CLARIFY".equals(localAnswer.intent())
                ? "AI_GUIDANCE" : localAnswer.intent());
        String mode = "gemini".equals(provider) ? "hybrid-gemini" : "hybrid-ollama";
        return Optional.of(new Answer(reply, mode, intent, inScope ? 0.96 : 0.35,
            List.copyOf(actions), List.copyOf(suggestions), localAnswer.alternatives()));
    }

    private static Set<String> collectAsked(Chat chat) {
        Set<String> asked = new HashSet<>();
        if (chat.message() != null) asked.add(TrainedIntentModel.fold(chat.message()));
        if (chat.history() != null) {
            for (var turn : chat.history()) {
                if ("user".equals(turn.role()) && turn.content() != null) {
                    asked.add(TrainedIntentModel.fold(turn.content()));
                }
            }
        }
        return asked;
    }

    private static String sanitize(String input) {
        if (input == null || input.isBlank()) return "";
        String text = TaskPlanAnonymizer.redactGenericPii(input).text();
        text = URL_SECRET.matcher(text).replaceAll("$1[REDACTED]");
        text = CCCD_PII.matcher(text).replaceAll("[ID]");
        return text;
    }

    private static String roleLabel(String role, String subRole) {
        if ("ENTERPRISE".equals(role)) {
            if ("MENTOR".equals(subRole)) return "Doanh nghiệp - Người hướng dẫn (Mentor phụ trách nhóm sinh viên)";
            if ("HR".equals(subRole)) return "Doanh nghiệp - Nhân sự (HR quản lý nhu cầu và đợt thực tập)";
        }
        return switch (role == null ? "GUEST" : role) {
            case "ENTERPRISE" -> "Doanh nghiệp (HR / Người hướng dẫn Mentor)";
            case "SCHOOL_STAFF" -> "Cán bộ Nhà trường";
            case "STUDENT" -> "Sinh viên";
            case "ADMIN" -> "Quản trị viên hệ thống";
            default -> "Khách";
        };
    }
}
