package vn.utbridora.auth.modules.internship.ai;

import java.text.Normalizer;
import java.util.*;
import java.util.regex.Pattern;

/**
 * Ephemeral, request-scoped Zero-PII anonymizer for AI task planning.
 * Replaces real student names/codes, emails, phone numbers, IDs, and URL secrets with
 * short session tokens (SV_1..SV_N) before calling any external LLM API, then maps
 * tokens back to real caseIds strictly inside the backend.
 */
public final class TaskPlanAnonymizer {
    private static final Pattern INTERNAL_UUID = Pattern.compile("(?i)\\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\\b");
    private static final Pattern EMAIL_PII = Pattern.compile("[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}");
    private static final Pattern PHONE_PII = Pattern.compile("(?<!\\d)(?:\\+?84|0)[235789](?:[\\s.-]?\\d){8,9}(?!\\d)");
    private static final Pattern TAX_ID_PII = Pattern.compile("(?i)(?:\\b(?:mst|mã số thuế|ma so thue)\\s*[:#-]?\\s*)?\\b\\d{10}-\\d{3}\\b|\\b(?:mst|mã số thuế|ma so thue)\\s*[:#-]?\\s*\\d{10}\\b");
    private static final Pattern CCCD_OR_ACCOUNT_PII = Pattern.compile("(?<!\\d)\\d{9,16}(?!\\d)");
    private static final Pattern STUDENT_CODE_PII = Pattern.compile("(?i)\\b(?:MSSV|MSV)\\s*[:#-]?\\s*[A-Z0-9_-]{4,16}\\b|\\b(?!SV_\\d+\\b)(?:SYN|UTB|CTU|DH|SV)[A-Z]{0,3}\\d{5,10}\\b");
    private static final Pattern URL_SECRET = Pattern.compile("(?i)([?&](?:token|key|secret|password|pass|auth|session|apikey|api_key)=)[^&\\s]+");
    private static final Pattern SECRET_VALUE = Pattern.compile("(?i)\\b(?:Bearer\\s+[A-Za-z0-9._~+/-]{12,}|(?:AIza|AQ\\.Ab|sk-)[A-Za-z0-9._-]{16,}|(?:mật khẩu|mat khau|password|pass|secret|api[_-]?key)\\s*[:=]\\s*\\S+)");
    private static final Pattern PRIVATE_IP = Pattern.compile("\\b(?:10\\.\\d{1,3}\\.\\d{1,3}\\.\\d{1,3}|192\\.168\\.\\d{1,3}\\.\\d{1,3}|172\\.(?:1[6-9]|2\\d|3[0-1])\\.\\d{1,3}\\.\\d{1,3}|127\\.0\\.0\\.1)(?::\\d{2,5})?\\b");
    private static final Pattern CONTEXTUAL_VN_NAME = Pattern.compile(
        "(?u)(\\b(?i:anh|chị|chi|em|bạn|ban|ông|ong|bà|ba|thầy|thay|cô|co|mentor|hr|sinh viên|sinh vien|cán bộ|can bo|trưởng nhóm|leader|họ tên|ho ten)\\s*:?\\s+)(\\p{Lu}\\p{Ll}+(?:\\s+\\p{Lu}\\p{Ll}+){1,3})\\b");

    public record RedactionResult(String text, int count) {}

    public record StudentSlot(
        String token,
        UUID caseId,
        String displayLabel,
        int activeTasks,
        int revisionTasks,
        int overdueTasks,
        int weightedLoad
    ) {
        public StudentSlot(String token, UUID caseId, String displayLabel, int activeTasks, int revisionTasks, int overdueTasks) {
            this(token, caseId, displayLabel, activeTasks, revisionTasks, overdueTasks,
                activeTasks * 2 + revisionTasks + overdueTasks * 2);
        }
    }

    public record SanitizedInput(
        String sanitizedText,
        List<StudentSlot> slots,
        Map<String, StudentSlot> byToken,
        int redactedCount
    ) {
        public String privacySummary() {
            if (redactedCount > 0) {
                return "Đã ẩn danh " + slots.size() + " sinh viên và che " + redactedCount + " thông tin nhạy cảm trước khi phân tích.";
            }
            return "Đã ẩn danh " + slots.size() + " sinh viên thành mã SV_1..SV_" + Math.max(1, slots.size()) + " (không gửi họ tên, MSSV, email ra ngoài).";
        }
    }

    public record Candidate(UUID caseId, String displayLabel, String studentName, String studentCode,
                            int activeTasks, int revisionTasks, int overdueTasks, int weightedLoad) {
        public Candidate(UUID caseId, String displayLabel, String studentName, String studentCode,
                         int activeTasks, int revisionTasks, int overdueTasks) {
            this(caseId, displayLabel, studentName, studentCode, activeTasks, revisionTasks, overdueTasks,
                activeTasks * 2 + revisionTasks + overdueTasks * 2);
        }
    }

    private TaskPlanAnonymizer() {}

    /** Retain aliases for redaction of every visible name, but never offer an unselected recipient. */
    public static SanitizedInput restrict(SanitizedInput input,Set<UUID> selected) {
        var slots=input.slots().stream().filter(s->selected.contains(s.caseId())).toList();
        var tokens=new LinkedHashMap<String,StudentSlot>();for(var slot:slots)tokens.put(slot.token(),slot);
        return new SanitizedInput(input.sanitizedText(),slots,Map.copyOf(tokens),input.redactedCount());
    }

    public static SanitizedInput sanitize(String rawText, List<Candidate> candidates) {
        List<Candidate> ordered = candidates.stream()
            .sorted(Comparator.comparing(c -> c.caseId().toString()))
            .toList();
        List<StudentSlot> slots = new ArrayList<>(ordered.size());
        Map<String, StudentSlot> byToken = new LinkedHashMap<>();
        List<Map.Entry<String, String>> nameAliases = new ArrayList<>();

        for (int i = 0; i < ordered.size(); i++) {
            Candidate c = ordered.get(i);
            String token = "SV_" + (i + 1);
            StudentSlot slot = new StudentSlot(token, c.caseId(), c.displayLabel(),
                c.activeTasks(), c.revisionTasks(), c.overdueTasks(), c.weightedLoad());
            slots.add(slot);
            byToken.put(token, slot);
            if (c.studentName() != null && !c.studentName().isBlank()) {
                String full = c.studentName().trim();
                nameAliases.add(Map.entry(full, token));
                String[] parts = full.split("\\s+");
                if (parts.length >= 2) {
                    nameAliases.add(Map.entry(parts[parts.length - 2] + " " + parts[parts.length - 1], token));
                }
            }
            if (c.studentCode() != null && !c.studentCode().isBlank()) {
                nameAliases.add(Map.entry(c.studentCode().trim(), token));
            }
        }

        // Match longest names/codes first so partial tokens never shadow full names.
        nameAliases.sort((a, b) -> Integer.compare(b.getKey().length(), a.getKey().length()));

        String text = rawText == null ? "" : rawText;
        int redacted = 0;

        for (var alias : nameAliases) {
            String literal = alias.getKey();
            if (literal.length() < 3) continue;
            Pattern p = Pattern.compile("(?iu)(?<![\\p{L}\\p{N}_])" + Pattern.quote(literal) + "(?![\\p{L}\\p{N}_])");
            var m = p.matcher(text);
            if (m.find()) {
                redacted++;
                text = m.replaceAll(alias.getValue());
            }
            String foldedAlias = fold(literal);
            if (!foldedAlias.equalsIgnoreCase(literal) && foldedAlias.length() >= 4) {
                Pattern pf = Pattern.compile("(?iu)(?<![\\p{L}\\p{N}_])" + Pattern.quote(foldedAlias) + "(?![\\p{L}\\p{N}_])");
                var mf = pf.matcher(text);
                if (mf.find()) {
                    redacted++;
                    text = mf.replaceAll(alias.getValue());
                }
            }
        }

        RedactionResult generic = redactGenericPii(text);
        text = generic.text();
        redacted += generic.count();

        return new SanitizedInput(text, List.copyOf(slots), Map.copyOf(byToken), redacted);
    }

    /**
     * Shared Zero-PII scrubber for both AI Task Planner and Portal Assistant.
     * Masks emails, phones, student codes, tax IDs, national/bank IDs, tokens/passwords,
     * private IPs, and contextual Vietnamese person names before any external LLM call.
     */
    public static RedactionResult redactGenericPii(String input) {
        if (input == null || input.isBlank()) return new RedactionResult("", 0);
        String text = input;
        int count = 0;

        var uuidMatcher = INTERNAL_UUID.matcher(text);
        if (uuidMatcher.find()) {count += countMatches(INTERNAL_UUID,text);text=uuidMatcher.replaceAll("[ID]");}

        var emailMatcher = EMAIL_PII.matcher(text);
        if (emailMatcher.find()) { count += countMatches(EMAIL_PII, text); text = emailMatcher.replaceAll("[EMAIL]"); }

        var secretUrlMatcher = URL_SECRET.matcher(text);
        if (secretUrlMatcher.find()) { count += countMatches(URL_SECRET, text); text = secretUrlMatcher.replaceAll("$1[REDACTED]"); }

        var secretValMatcher = SECRET_VALUE.matcher(text);
        if (secretValMatcher.find()) { count += countMatches(SECRET_VALUE, text); text = secretValMatcher.replaceAll("[REDACTED]"); }

        var studentCodeMatcher = STUDENT_CODE_PII.matcher(text);
        if (studentCodeMatcher.find()) { count += countMatches(STUDENT_CODE_PII, text); text = studentCodeMatcher.replaceAll("[CODE]"); }

        var taxMatcher = TAX_ID_PII.matcher(text);
        if (taxMatcher.find()) { count += countMatches(TAX_ID_PII, text); text = taxMatcher.replaceAll("[TAX_ID]"); }

        var phoneMatcher = PHONE_PII.matcher(text);
        if (phoneMatcher.find()) { count += countMatches(PHONE_PII, text); text = phoneMatcher.replaceAll("[PHONE]"); }

        var idMatcher = CCCD_OR_ACCOUNT_PII.matcher(text);
        if (idMatcher.find()) { count += countMatches(CCCD_OR_ACCOUNT_PII, text); text = idMatcher.replaceAll("[ID]"); }

        var ipMatcher = PRIVATE_IP.matcher(text);
        if (ipMatcher.find()) { count += countMatches(PRIVATE_IP, text); text = ipMatcher.replaceAll("[IP]"); }

        var nameMatcher = CONTEXTUAL_VN_NAME.matcher(text);
        if (nameMatcher.find()) { count += countMatches(CONTEXTUAL_VN_NAME, text); text = nameMatcher.replaceAll("$1[PERSON]"); }

        return new RedactionResult(text, count);
    }

    private static int countMatches(Pattern pattern, String text) {
        var m = pattern.matcher(text);
        int n = 0;
        while (m.find()) n++;
        return n;
    }

    /** Replaces ephemeral SV_k tokens returned by AI back into privacy-safe display labels. */
    public static String detokenizeText(String text, Map<String, StudentSlot> byToken) {
        if (text == null || text.isBlank() || byToken == null || byToken.isEmpty()) return text == null ? "" : text;
        Pattern p = Pattern.compile("\\bSV_(\\d+)\\b", Pattern.CASE_INSENSITIVE);
        var matcher = p.matcher(text);
        StringBuilder sb = new StringBuilder();
        while (matcher.find()) {
            String key = "SV_" + matcher.group(1);
            StudentSlot slot = byToken.get(key);
            String replacement = slot != null ? slot.displayLabel() : matcher.group(0);
            matcher.appendReplacement(sb, java.util.regex.Matcher.quoteReplacement(replacement));
        }
        matcher.appendTail(sb);
        return sb.toString();
    }

    private static String fold(String input) {
        String norm = Normalizer.normalize(input, Normalizer.Form.NFD)
            .replaceAll("\\p{InCombiningDiacriticalMarks}+", "")
            .replace('đ', 'd').replace('Đ', 'D');
        return norm;
    }
}
