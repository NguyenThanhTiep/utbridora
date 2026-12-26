package vn.utbridora.auth.modules.internship.ai;

import java.net.URI;
import java.net.http.*;
import java.time.*;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Multi-provider LLM client (Gemini API / Ollama local / deterministic fallback)
 * that strictly receives Zero-PII payloads and returns structured task drafts.
 */
@Component
public class AiTaskPlannerClient {
    private static final Logger log = LoggerFactory.getLogger(AiTaskPlannerClient.class);
    private static final ZoneId VN_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    // Match ISO dates as a whole. Require a full year for dotted dates to avoid software versions.
    private static final Pattern TASK_DATE = Pattern.compile(
        "\\b(?<!\\d\\.)(?:(\\d{4}-\\d{2}-\\d{2})|"
        + "(?=\\d{1,2}[/\\-]|\\d{1,2}\\.\\d{1,2}\\.\\d{4}\\b)"
        + "(\\d{1,2})([/.-])(\\d{1,2})(?:\\3(\\d{4}|\\d{2}))?)\\b(?![.]\\d)");
    private static final Pattern SV_TOKEN = Pattern.compile("\\bSV_(\\d+)\\b", Pattern.CASE_INSENSITIVE);
    private static final Pattern LEADING_BULLET = Pattern.compile("^(?:[-*•–—]|\\d+[.)]|\\[\\s?\\])\\s*");

    public record RawDraftTask(
        String title,
        String description,
        String priority,
        String dueDate,
        List<String> assigneeTokens,
        String reason
    ) {}

    public record GenerationResult(String mode, String modelUsed, List<RawDraftTask> tasks, String note) {}

    private final boolean externalLlmEnabled;
    private final String provider;
    private final String geminiApiKey;
    private final String geminiModel;
    private final String ollamaBaseUrl;
    private final String ollamaModel;
    private final int timeoutMs;
    private final HttpClient http;
    private final JsonMapper json = JsonMapper.builder().build();

    public AiTaskPlannerClient(
            String provider, String geminiApiKey, String geminiModel,
            String ollamaBaseUrl, String ollamaModel, int timeoutMs) {
        this(false, provider, geminiApiKey, geminiModel, ollamaBaseUrl, ollamaModel, timeoutMs);
    }

    @org.springframework.beans.factory.annotation.Autowired
    public AiTaskPlannerClient(
            @Value("${app.ai.external-llm-enabled:false}") boolean externalLlmEnabled,
            @Value("${app.ai.task-planner.provider:gemini}") String provider,
            @Value("${app.ai.task-planner.gemini-api-key:}") String geminiApiKey,
            @Value("${app.ai.task-planner.gemini-model:gemini-3.5-flash-lite}") String geminiModel,
            @Value("${app.ai.task-planner.ollama-base-url:http://host.docker.internal:11434}") String ollamaBaseUrl,
            @Value("${app.ai.task-planner.ollama-model:qwen2.5:7b}") String ollamaModel,
            @Value("${app.ai.task-planner.timeout-ms:20000}") int timeoutMs) {
        this.externalLlmEnabled = externalLlmEnabled;
        this.provider = provider == null ? "gemini" : provider.trim().toLowerCase(Locale.ROOT);
        this.geminiApiKey = geminiApiKey == null ? "" : geminiApiKey.trim();
        this.geminiModel = geminiModel == null || geminiModel.isBlank() ? "gemini-3.5-flash-lite" : geminiModel.trim();
        this.ollamaBaseUrl = ollamaBaseUrl == null ? "http://host.docker.internal:11434" : ollamaBaseUrl.trim().replaceAll("/+$", "");
        this.ollamaModel = ollamaModel == null || ollamaModel.isBlank() ? "qwen2.5:7b" : ollamaModel.trim();
        this.timeoutMs = Math.max(3000, Math.min(timeoutMs, 45000));
        this.http = HttpClient.newBuilder().connectTimeout(Duration.ofMillis(Math.min(this.timeoutMs, 8000))).build();
    }

    public GenerationResult generate(TaskPlanAnonymizer.SanitizedInput sanitized, String strategy,
                                     LocalDate today, LocalDate termEndDate, LocalDate defaultDueDate) {
        String prompt = buildPrompt(sanitized, strategy, today, termEndDate, defaultDueDate);
        if ("gemini".equals(provider) && externalLlmEnabled && !geminiApiKey.isBlank()) {
            try {
                List<RawDraftTask> tasks = callGemini(prompt);
                if (!tasks.isEmpty()) {
                    return new GenerationResult("gemini", geminiModel, applyBalancingGuardrail(tasks, sanitized, strategy), null);
                }
            } catch (Exception ex) {
                log.warn("Gemini task planner failed, falling back to deterministic parser: {}", ex.getMessage());
            }
        } else if ("ollama".equals(provider)) {
            try {
                List<RawDraftTask> tasks = callOllama(prompt);
                if (!tasks.isEmpty()) {
                    return new GenerationResult("ollama", ollamaModel, applyBalancingGuardrail(tasks, sanitized, strategy), null);
                }
            } catch (Exception ex) {
                log.warn("Ollama task planner failed, falling back to deterministic parser: {}", ex.getMessage());
            }
        }
        List<RawDraftTask> fallback = fallbackPlan(sanitized, strategy, today, defaultDueDate);
        String note = "gemini".equals(provider) && !externalLlmEnabled
            ? "Chế độ AI đám mây đang tắt để bảo vệ dữ liệu — hệ thống dùng bộ tách công việc cục bộ."
            : "gemini".equals(provider) && geminiApiKey.isBlank()
                ? "Chưa cấu hình API key nên hệ thống dùng bộ tách công việc thông minh cục bộ."
                : "fallback".equals(provider)
                    ? "Đang dùng chế độ tách công việc cục bộ."
                    : "Kết nối AI tạm gián đoạn — đã tự động chuyển sang bộ tách công việc cục bộ để đảm bảo không gián đoạn.";
        return new GenerationResult("fallback", "rule-based-local", fallback, note);
    }

    private String buildPrompt(TaskPlanAnonymizer.SanitizedInput sanitized, String strategy,
                               LocalDate today, LocalDate termEndDate, LocalDate defaultDueDate) {
        StringBuilder sb = new StringBuilder();
        sb.append("Bạn là trợ lý phân tích và phân công nhiệm vụ thực tập trong hệ thống UTBridora.\n");
        sb.append("Nhiệm vụ: đọc đoạn văn bản mô tả công việc thô bằng tiếng Việt, tách thành danh sách nhiệm vụ rõ ràng (tối đa 20 nhiệm vụ) và phân công cho các mã sinh viên ẩn danh SV_1..SV_N.\n\n");
        sb.append("QUY TẮC BẮT BUỘC:\n");
        sb.append("1. Chỉ trả về DUY NHẤT một JSON hợp lệ theo cấu trúc:\n");
        sb.append("{\"tasks\":[{\"title\":\"string (ngắn gọn, tối đa 140 ký tự, KHÔNG chèn mã SV_k vào tiêu đề)\",\"description\":\"string (mô tả chi tiết kèm 2-4 gạch đầu dòng tiêu chí bàn giao rõ ràng)\",\"priority\":\"LOW|NORMAL|HIGH\",\"dueDate\":\"YYYY-MM-DD\",\"assigneeTokens\":[\"SV_1\"],\"reason\":\"string (lý do phân công ngắn gọn tiếng Việt)\"}]}\n");
        sb.append("2. Đọc kỹ toàn bộ văn bản: KHÔNG bỏ sót đầu việc nào, KHÔNG gộp 2 việc khác nhau thành 1, và KHÔNG tự bịa thêm công việc không có trong văn bản.\n");
        sb.append("3. Chỉ sử dụng các mã sinh viên có trong danh sách bên dưới. Không tự bịa mã mới.\n");
        sb.append("4. Chiến lược phân công yêu cầu: ").append(strategyLabel(strategy)).append("\n");
        sb.append("5. Nếu văn bản nhắc rõ mã SV_k cho việc nào thì ưu tiên giao đúng SV_k đó.\n");
        sb.append("6. Ngày hôm nay (giờ Việt Nam): ").append(today).append(" (năm ").append(today.getYear()).append("). Khi hiểu ngày tương đối ('ngày mai', 'cuối tuần', 'thứ 6 tuần sau', '24/12'...) BẮT BUỘC dùng năm ").append(today.getYear()).append(" (hoặc ").append(today.getYear() + 1).append(" nếu tháng/ngày đã qua trong năm nay).\n");
        sb.append("7. Nếu văn bản không nêu rõ hạn nộp cho việc nào thì dùng hạn mặc định: ").append(defaultDueDate).append(".\n");
        if (termEndDate != null) {
            sb.append("8. Ngày kết thúc kỳ thực tập: ").append(termEndDate).append(" (không đặt hạn vượt quá ngày này trừ khi văn bản yêu cầu rõ).\n");
        }
        sb.append("\nDANH SÁCH SINH VIÊN ẨN DANH VÀ TẢI HIỆN TẠI (trọng số: Cao=3đ, Bình thường=2đ, Thấp=1đ, Quá hạn=+2đ):\n");
        for (var s : sanitized.slots()) {
            sb.append("- ").append(s.token())
                .append(": đang có ").append(s.activeTasks()).append(" việc đang mở, ")
                .append(s.revisionTasks()).append(" việc cần sửa, ")
                .append(s.overdueTasks()).append(" việc quá hạn (điểm tải: ")
                .append(s.weightedLoad()).append("đ).\n");
        }
        sb.append("\nVĂN BẢN CÔNG VIỆC THÔ (đã ẩn danh):\n");
        sb.append(sanitized.sanitizedText());
        return sb.toString();
    }

    private String strategyLabel(String strategy) {
        return switch (strategy == null ? "BALANCED" : strategy.toUpperCase(Locale.ROOT)) {
            case "GROUP_ALL" -> "GROUP_ALL — Giao mỗi nhiệm vụ cho tất cả sinh viên trong nhóm cùng thực hiện.";
            case "ROUND_ROBIN" -> "ROUND_ROBIN — Chia xoay vòng đều trong đợt này sao cho mọi sinh viên trong nhóm đều nhận số việc và độ ưu tiên cân bằng nhau (không bỏ sót ai).";
            case "FOCUS_LIGHTEST" -> "FOCUS_LIGHTEST — Ưu tiên giao cho những sinh viên đang ít điểm tải nhất để kéo mặt bằng tải nhóm về cân bằng tối đa.";
            default -> "BALANCED — Chia đều theo tổng điểm tải (có tính độ ưu tiên Cao=3đ, Bình thường=2đ, Thấp=1đ và việc quá hạn), tránh dồn nhiều việc nặng cho cùng một người.";
        };
    }

    public static int priorityWeight(String priority) {
        if (priority == null) return 2;
        return switch (priority.trim().toUpperCase(Locale.ROOT)) {
            case "HIGH", "CAO", "URGENT" -> 3;
            case "LOW", "THAP", "THẤP" -> 1;
            default -> 2;
        };
    }

    /**
     * Ensures deterministic fairness on top of LLM task decomposition when the user chose
     * ROUND_ROBIN or GROUP_ALL, or when BALANCED output is noticeably skewed in weighted load.
     * Tasks explicitly mentioning SV_k in the prompt keep their explicit assignee.
     */
    private List<RawDraftTask> applyBalancingGuardrail(List<RawDraftTask> tasks,
                                                       TaskPlanAnonymizer.SanitizedInput sanitized,
                                                       String strategy) {
        if (tasks.isEmpty() || sanitized.slots().size() <= 1) {
            return tasks;
        }
        String mode = strategy == null ? "BALANCED" : strategy.trim().toUpperCase(Locale.ROOT);
        List<String> allTokens = sanitized.slots().stream().map(TaskPlanAnonymizer.StudentSlot::token).toList();
        if ("GROUP_ALL".equals(mode)) {
            List<RawDraftTask> all = new ArrayList<>(tasks.size());
            for (var t : tasks) {
                all.add(new RawDraftTask(t.title(), t.description(), t.priority(), t.dueDate(), allTokens,
                    "Giao chung cho toàn bộ thành viên trong nhóm."));
            }
            return all;
        }

        // Preserve any task whose source text explicitly pinned a specific SV_k token.
        boolean promptHasExplicitToken = SV_TOKEN.matcher(sanitized.sanitizedText()).find();
        if ("ROUND_ROBIN".equals(mode)) {
            return rebalanceTasks(tasks, sanitized, true, promptHasExplicitToken);
        }

        // For BALANCED/FOCUS_LIGHTEST: keep LLM assignment if already fair; rebalance only if skewed.
        if (!promptHasExplicitToken && isSignificantlySkewed(tasks, sanitized)) {
            return rebalanceTasks(tasks, sanitized, false, false);
        }
        return tasks;
    }

    private boolean isSignificantlySkewed(List<RawDraftTask> tasks, TaskPlanAnonymizer.SanitizedInput sanitized) {
        Map<String, Integer> projected = new LinkedHashMap<>();
        Map<String, Integer> batchCount = new LinkedHashMap<>();
        for (var s : sanitized.slots()) {
            projected.put(s.token(), s.weightedLoad());
            batchCount.put(s.token(), 0);
        }
        for (var t : tasks) {
            int w = priorityWeight(t.priority());
            for (String tok : t.assigneeTokens()) {
                if (projected.containsKey(tok)) {
                    projected.merge(tok, w, Integer::sum);
                    batchCount.merge(tok, 1, Integer::sum);
                }
            }
        }
        int minLoad = projected.values().stream().min(Integer::compareTo).orElse(0);
        for (var entry : projected.entrySet()) {
            if (batchCount.getOrDefault(entry.getKey(), 0) >= 2 && entry.getValue() - minLoad >= 5) {
                return true;
            }
        }
        return false;
    }

    private List<RawDraftTask> rebalanceTasks(List<RawDraftTask> tasks,
                                              TaskPlanAnonymizer.SanitizedInput sanitized,
                                              boolean roundRobin,
                                              boolean preserveExistingMultiOrExplicit) {
        // Order candidate slots lightest-first so ties always favor less loaded students.
        List<TaskPlanAnonymizer.StudentSlot> orderedSlots = sanitized.slots().stream()
            .sorted(Comparator.comparingInt(TaskPlanAnonymizer.StudentSlot::weightedLoad)
                .thenComparing(TaskPlanAnonymizer.StudentSlot::token))
            .toList();
        Map<String, Integer> simLoad = new LinkedHashMap<>();
        Map<String, Integer> simBatch = new LinkedHashMap<>();
        for (var s : orderedSlots) {
            simLoad.put(s.token(), roundRobin ? 0 : s.weightedLoad());
            simBatch.put(s.token(), 0);
        }
        // LPT (Longest Processing Time first): assign HIGH -> NORMAL -> LOW first for tighter balance,
        // while preserving original display order in the returned list.
        List<Integer> order = new ArrayList<>();
        for (int i = 0; i < tasks.size(); i++) order.add(i);
        order.sort((a, b) -> Integer.compare(priorityWeight(tasks.get(b).priority()), priorityWeight(tasks.get(a).priority())));

        RawDraftTask[] result = new RawDraftTask[tasks.size()];
        for (int idx : order) {
            var t = tasks.get(idx);
            int weight = priorityWeight(t.priority());
            if (preserveExistingMultiOrExplicit && t.reason() != null && t.reason().toLowerCase(Locale.ROOT).contains("chỉ định")) {
                result[idx] = t;
                for (String tok : t.assigneeTokens()) {
                    if (simLoad.containsKey(tok)) {
                        simLoad.merge(tok, weight, Integer::sum);
                        simBatch.merge(tok, 1, Integer::sum);
                    }
                }
                continue;
            }
            String picked = orderedSlots.stream()
                .map(TaskPlanAnonymizer.StudentSlot::token)
                .min(roundRobin
                    ? Comparator.<String>comparingInt(tok -> simBatch.getOrDefault(tok, 0))
                        .thenComparingInt(tok -> simLoad.getOrDefault(tok, 0))
                    : Comparator.<String>comparingInt(tok -> simLoad.getOrDefault(tok, 0))
                        .thenComparingInt(tok -> simBatch.getOrDefault(tok, 0)))
                .orElse(orderedSlots.getFirst().token());
            simLoad.merge(picked, weight, Integer::sum);
            simBatch.merge(picked, 1, Integer::sum);
            String reason = roundRobin
                ? "Chia xoay vòng đều trong đợt này (mức ưu tiên " + priorityLabelVi(t.priority()) + ")."
                : "Cân bằng điểm tải theo độ ưu tiên (" + priorityLabelVi(t.priority()) + ", +" + weight + "đ).";
            result[idx] = new RawDraftTask(t.title(), t.description(), t.priority(), t.dueDate(), List.of(picked), reason);
        }
        return Arrays.asList(result);
    }

    private static String priorityLabelVi(String priority) {
        return switch (priority == null ? "NORMAL" : priority.toUpperCase(Locale.ROOT)) {
            case "HIGH" -> "Cao";
            case "LOW" -> "Thấp";
            default -> "Bình thường";
        };
    }

    private List<RawDraftTask> callGemini(String prompt) throws Exception {
        Map<String, Object> payload = Map.of(
            "contents", List.of(Map.of(
                "role", "user",
                "parts", List.of(Map.of("text", prompt))
            )),
            "generationConfig", Map.of(
                "temperature", 0.2,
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
        return parseTasksJson(textNode.asString());
    }

    private List<RawDraftTask> callOllama(String prompt) throws Exception {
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
        String content = root.path("message").path("content").asString("");
        return parseTasksJson(content);
    }

    private List<RawDraftTask> parseTasksJson(String raw) {
        String cleaned = raw == null ? "" : raw.trim();
        if (cleaned.startsWith("```")) {
            cleaned = cleaned.replaceFirst("^```[a-zA-Z]*\\s*", "").replaceFirst("\\s*```$", "").trim();
        }
        JsonNode root = json.readTree(cleaned);
        JsonNode arr = root.isArray() ? root : root.path("tasks");
        if (!arr.isArray()) return List.of();
        List<RawDraftTask> out = new ArrayList<>();
        for (JsonNode item : arr) {
            if (out.size() >= 20) break;
            String title = item.path("title").asString("").trim();
            if (title.isEmpty()) continue;
            if (title.length() > 180) title = title.substring(0, 180);
            String desc = item.path("description").asString("").trim();
            if (desc.isEmpty()) desc = title;
            if (desc.length() > 8000) desc = desc.substring(0, 8000);
            String prio = normalizePriority(item.path("priority").asString("NORMAL"));
            String dueDate = item.path("dueDate").asString("").trim();
            List<String> tokens = new ArrayList<>();
            JsonNode assignees = item.path("assigneeTokens");
            if (assignees.isArray()) {
                for (JsonNode t : assignees) {
                    String val = t.asString("").trim().toUpperCase(Locale.ROOT);
                    if (!val.isEmpty()) tokens.add(val);
                }
            }
            String reason = item.path("reason").asString("").trim();
            out.add(new RawDraftTask(title, desc, prio, dueDate, tokens, reason));
        }
        return out;
    }

    private List<RawDraftTask> fallbackPlan(TaskPlanAnonymizer.SanitizedInput sanitized, String strategy,
                                            LocalDate today, LocalDate defaultDueDate) {
        String text = sanitized.sanitizedText();
        List<String> chunks = new ArrayList<>();
        for (String line : text.split("\\r?\\n")) {
            String trimmed = line.trim();
            if (trimmed.isEmpty()) continue;
            if (trimmed.contains(";") && !trimmed.startsWith("http")) {
                for (String part : trimmed.split(";")) {
                    String p = part.trim();
                    if (p.length() >= 4) chunks.add(p);
                }
            } else if (trimmed.length() >= 3) {
                chunks.add(trimmed);
            }
        }
        if (chunks.isEmpty() && !text.isBlank()) {
            chunks.add(text.trim());
        }

        // Parse all chunks first so LPT priority-weighted balancing assigns HIGH -> NORMAL -> LOW cleanly.
        record ParsedChunk(String title, String desc, String priority, String dueIso, List<String> explicitTokens) {}
        List<ParsedChunk> parsed = new ArrayList<>();
        for (String rawLine : chunks) {
            if (parsed.size() >= 20) break;
            String clean = LEADING_BULLET.matcher(rawLine).replaceFirst("").trim();
            if (clean.length() < 3) continue;

            String lower = clean.toLowerCase(Locale.ROOT);
            String priority = (lower.contains("gấp") || lower.contains("khẩn") || lower.contains("ưu tiên cao") || lower.contains("quan trọng"))
                ? "HIGH"
                : (lower.contains("ưu tiên thấp") || lower.contains("không gấp") || lower.contains("sau cũng được"))
                    ? "LOW" : "NORMAL";

            LocalDate parsedDate = extractDate(clean, today, defaultDueDate);
            List<String> explicit = new ArrayList<>();
            Matcher tm = SV_TOKEN.matcher(clean);
            while (tm.find()) {
                String tok = "SV_" + tm.group(1);
                if (sanitized.byToken().containsKey(tok) && !explicit.contains(tok)) {
                    explicit.add(tok);
                }
            }
            String title = clean.length() > 120 ? clean.substring(0, 120).trim() + "…" : clean;
            String desc = clean + "\n\nTiêu chí hoàn thành gợi ý:\n- Hoàn thiện đúng yêu cầu nội dung công việc.\n- Nộp sản phẩm kèm ghi chú hoặc minh chứng trước hạn.";
            parsed.add(new ParsedChunk(title, desc, priority, parsedDate.format(DateTimeFormatter.ISO_LOCAL_DATE), explicit));
        }

        boolean groupAll = "GROUP_ALL".equalsIgnoreCase(strategy);
        boolean roundRobin = "ROUND_ROBIN".equalsIgnoreCase(strategy);
        List<TaskPlanAnonymizer.StudentSlot> orderedSlots = sanitized.slots().stream()
            .sorted(Comparator.comparingInt(TaskPlanAnonymizer.StudentSlot::weightedLoad)
                .thenComparing(TaskPlanAnonymizer.StudentSlot::token))
            .toList();
        List<String> allTokens = orderedSlots.stream().map(TaskPlanAnonymizer.StudentSlot::token).toList();
        Map<String, Integer> simulatedLoad = new LinkedHashMap<>();
        Map<String, Integer> simulatedBatch = new LinkedHashMap<>();
        for (var s : orderedSlots) {
            simulatedLoad.put(s.token(), roundRobin ? 0 : s.weightedLoad());
            simulatedBatch.put(s.token(), 0);
        }

        // Account for explicitly pinned tasks first so remaining tasks balance around them.
        RawDraftTask[] assignedOut = new RawDraftTask[parsed.size()];
        List<Integer> autoIndexes = new ArrayList<>();
        for (int i = 0; i < parsed.size(); i++) {
            var p = parsed.get(i);
            if (!p.explicitTokens().isEmpty()) {
                int w = priorityWeight(p.priority());
                for (String tok : p.explicitTokens()) {
                    if (simulatedLoad.containsKey(tok)) {
                        simulatedLoad.merge(tok, w, Integer::sum);
                        simulatedBatch.merge(tok, 1, Integer::sum);
                    }
                }
                assignedOut[i] = new RawDraftTask(p.title(), p.desc(), p.priority(), p.dueIso(),
                    p.explicitTokens(), "Phân công theo chỉ định trong nội dung công việc.");
            } else {
                autoIndexes.add(i);
            }
        }

        // LPT: schedule HIGH priority tasks first, then NORMAL, then LOW.
        autoIndexes.sort((a, b) -> Integer.compare(priorityWeight(parsed.get(b).priority()), priorityWeight(parsed.get(a).priority())));
        for (int idx : autoIndexes) {
            var p = parsed.get(idx);
            int w = priorityWeight(p.priority());
            List<String> assigned = new ArrayList<>();
            String reason;
            if (groupAll && !allTokens.isEmpty()) {
                assigned.addAll(allTokens);
                reason = "Giao chung cho toàn bộ thành viên trong nhóm.";
            } else if (!allTokens.isEmpty()) {
                String picked = allTokens.stream()
                    .min(roundRobin
                        ? Comparator.<String>comparingInt(t -> simulatedBatch.getOrDefault(t, 0))
                            .thenComparingInt(t -> simulatedLoad.getOrDefault(t, 0))
                        : Comparator.<String>comparingInt(t -> simulatedLoad.getOrDefault(t, 0))
                            .thenComparingInt(t -> simulatedBatch.getOrDefault(t, 0)))
                    .orElse(allTokens.getFirst());
                assigned.add(picked);
                int beforeLoad = simulatedLoad.getOrDefault(picked, 0);
                simulatedLoad.put(picked, beforeLoad + w);
                simulatedBatch.merge(picked, 1, Integer::sum);
                reason = roundRobin
                    ? "Chia xoay vòng đều trong đợt này (ưu tiên " + priorityLabelVi(p.priority()) + ")."
                    : "Cân bằng điểm tải theo độ ưu tiên (" + priorityLabelVi(p.priority()) + ", +" + w + "đ).";
            } else {
                reason = "Chưa có thành viên trong nhóm.";
            }
            assignedOut[idx] = new RawDraftTask(p.title(), p.desc(), p.priority(), p.dueIso(), assigned, reason);
        }
        return Arrays.asList(assignedOut);
    }

    private LocalDate extractDate(String text, LocalDate today, LocalDate fallback) {
        Matcher m = TASK_DATE.matcher(text);
        while (m.find()) {
            try {
                if (m.group(1) != null) {
                    // ISO-8601 yyyy-MM-dd: parse strictly with explicit formatter to avoid locale swaps.
                    return LocalDate.parse(m.group(1), DateTimeFormatter.ISO_LOCAL_DATE);
                }
                // Non-ISO dotted/slashed date: group(2)=day, group(4)=month (Vietnamese dd/mm/yyyy).
                int day = Integer.parseInt(m.group(2));
                int month = Integer.parseInt(m.group(4));
                // Reject if values look like a technology version (e.g. 3.4 or 21.0).
                if (day > 31 || month > 12) continue;
                int year = m.group(5) != null ? Integer.parseInt(m.group(5)) : today.getYear();
                if (year < 100) year += 2000;
                LocalDate d = LocalDate.of(year, month, day);
                if (m.group(5) == null && d.isBefore(today.minusDays(7))) {
                    d = d.plusYears(1);
                }
                return d;
            } catch (DateTimeException ignored) {
                // A later candidate may still be a valid deadline.
            }
        }
        return fallback;
    }

    private static String normalizePriority(String p) {
        if (p == null) return "NORMAL";
        return switch (p.trim().toUpperCase(Locale.ROOT)) {
            case "HIGH", "CAO", "URGENT" -> "HIGH";
            case "LOW", "THAP", "THẤP" -> "LOW";
            default -> "NORMAL";
        };
    }

    public static Instant endOfDayVietnam(LocalDate date) {
        return date.atTime(17, 0).atZone(VN_ZONE).toInstant();
    }

    public static LocalDate todayVietnam() {
        return LocalDate.now(VN_ZONE);
    }
}
