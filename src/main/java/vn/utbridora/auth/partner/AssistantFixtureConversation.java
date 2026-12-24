package vn.utbridora.auth.partner;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;
import vn.utbridora.auth.operations.OperationFailure;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;

import static vn.utbridora.auth.partner.AssistantController.Answer;
import static vn.utbridora.auth.partner.AssistantController.DraftPreview;
import static vn.utbridora.auth.partner.AssistantController.FixturePreview;
import static vn.utbridora.auth.partner.AssistantFixtureClient.Scenario;

@Component
@ConditionalOnProperty(name = "app.ai.assistant.fixture.enabled", havingValue = "true")
class AssistantFixtureConversation {
    private static final Duration RETENTION = Duration.ofMinutes(15);
    private static final int MAX_CONVERSATIONS = 256;
    private static final String SOURCE_FIXTURE = "DEMO-001";
    private static final Pattern SELECT_DOCUMENT = Pattern.compile(
            "(?:doi sang|chuyen sang|chon|mo) (?:tai lieu )?demo (001|002)");
    private static final Pattern DOCUMENT_REFERENCE = Pattern.compile("\\bdemo ([0-9]{3})\\b");
    private static final Pattern SELECT_R01 = Pattern.compile(
            "(?:doi sang|chuyen sang|chon|mo) (?:tai lieu )?r01 ([13])(?: phien ban ([0-9]+) ([0-9]+))?");
    private static final Pattern EDIT_QUANTITY = Pattern.compile(
            "(?:sua|doi|cap nhat)(?: so luong)?(?: thanh| con)? ([0-9]{1,8})(?: (?:nguoi|vi tri|thuc tap sinh))?");
    private static final Pattern DRAFT_REQUEST = Pattern.compile(
            "(?:toi )?(?:(?:muon|can) )?tuyen 5 thuc tap sinh java|(?:tao|lap) ban nhap tuyen 5 thuc tap sinh java");
    private static final Set<String> RECALL_DRAFT = Set.of("so luong bao nhieu", "so luong la bao nhieu",
            "con bao nhieu vi tri", "nhac lai so luong", "ky nang gi", "ky nang nao", "nhac lai ban nhap");

    private final AssistantFixtureClient fixtures;
    private final Clock clock;
    // Stores only synthetic document IDs and verified draft fields. No transcript is retained on the server.
    private final LinkedHashMap<Key, Entry> memory = new LinkedHashMap<>(16, .75f, true);

    @org.springframework.beans.factory.annotation.Autowired
    AssistantFixtureConversation(AssistantFixtureClient fixtures) {
        this(fixtures, Clock.systemUTC());
    }

    AssistantFixtureConversation(AssistantFixtureClient fixtures, Clock clock) {
        this.fixtures = fixtures;
        this.clock = clock;
    }

    record Key(String sessionId, String userId, UUID conversationId) {}
    record Scope(String organizationId, long securityVersion, Set<String> roles, String subRole) {}
    private record State(String document, DraftPreview draft) {
        static final State EMPTY = new State(null, null);
    }
    private record Entry(Scope scope, State state, Instant expires) {}
    private record Result(State state, Answer answer) {}

    Optional<Answer> answer(String message, AssistantKnowledge.Context context, Key key, Scope scope) {
        if (key == null) {
            return scenario(message).map(match -> fixtures.answer(match, context));
        }
        Entry entry = begin(key, scope);
        Result result = route(message, context, entry);
        complete(key, entry, result.state());
        return Optional.ofNullable(result.answer());
    }

    synchronized void discard(Key key) {
        if (key != null) memory.remove(key);
    }

    private synchronized Entry begin(Key key, Scope scope) {
        Instant now = clock.instant();
        memory.values().removeIf(entry -> !now.isBefore(entry.expires()));
        Entry old = memory.get(key);
        State state = old != null && old.scope().equals(scope) ? old.state() : State.EMPTY;
        Entry entry = new Entry(scope, state, now.plus(RETENTION));
        memory.put(key, entry);
        if (memory.size() > MAX_CONVERSATIONS) memory.pollFirstEntry();
        return entry;
    }

    private synchronized void complete(Key key, Entry started, State state) {
        if (memory.get(key) != started) {
            throw new OperationFailure(409, "ASSISTANT_FIXTURE_CONTEXT_CHANGED", "Ngữ cảnh trò chuyện đã đổi. Hãy gửi lại câu hỏi.", null);
        }
        memory.put(key, new Entry(started.scope(), state, started.expires()));
    }

    private Result route(String message, AssistantKnowledge.Context context, Entry entry) {
        State state = entry.state();
        String text = TrainedIntentModel.fold(message);
        Scenario match = scenario(message).orElse(null);
        if (match == Scenario.BUSY || match == Scenario.FORBIDDEN) {
            return new Result(state, fixtures.answer(match, context));
        }
        if (match == Scenario.DRAFT) {
            requireDraftScope(context, entry.scope());
            Answer answer = fixtures.answer(match, context);
            return new Result(new State(null, answer.fixture().draft()), answer);
        }

        var r01 = SELECT_R01.matcher(text);
        if (r01.matches()) {
            if (entry.scope().organizationId() == null) throw AssistantFixtureClient.forbidden();
            String version = r01.group(2) == null ? "0.1" : r01.group(2) + "." + r01.group(3);
            String id = "R01-" + r01.group(1) + "@" + version;
            return new Result(new State(id, null), rule("document_qa",
                    "Đã chọn tài liệu development " + id + ". Bạn muốn hỏi nội dung nào?", null));
        }
        if (text.matches(".*\\br01\\b.*")) {
            return new Result(State.EMPTY, rule("document_qa",
                    "Hãy chọn tài liệu development R01-1 hoặc R01-3 và phiên bản trước khi hỏi.", null));
        }

        var document = SELECT_DOCUMENT.matcher(text);
        if (document.matches()) {
            String id = "DEMO-" + document.group(1);
            return new Result(new State(id, null),
                    rule("document_qa", "Đã chọn tài liệu mẫu " + id + ". Bạn muốn hỏi nội dung nào?", null));
        }
        var reference = DOCUMENT_REFERENCE.matcher(text);
        String selected = state.document();
        if (reference.find()) {
            String id = reference.group(1);
            if (reference.find() || (!id.equals("001") && !id.equals("002"))) {
                return new Result(State.EMPTY, rule("document_qa", "Hãy chọn một tài liệu mẫu DEMO-001 hoặc DEMO-002.", null));
            }
            selected = "DEMO-" + id;
        }
        if (text.startsWith("tom tat")) {
            return new Result(new State(selected, null), rule("document_summary",
                    selected == null ? "Hãy chọn tài liệu mẫu trước khi yêu cầu tóm tắt."
                            : "Mẫu " + selected + " chưa có đủ nội dung để tóm tắt.", null));
        }

        boolean deadline = text.contains("han nop");
        boolean approval = text.contains("ai duyet") || text.contains("ai da duyet");
        if (match == Scenario.QUESTION || match == Scenario.ABSENT || deadline || approval) {
            String id = selected;
            if (id == null && (match == Scenario.QUESTION || match == Scenario.ABSENT)) id = SOURCE_FIXTURE;
            State next = new State(id, null);
            if (id != null && id.startsWith("R01-")) {
                if (entry.scope().organizationId() == null) throw AssistantFixtureClient.forbidden();
                String[] pair = id.split("@", 2);
                var evidence = deadline && !approval && match != Scenario.ABSENT
                        ? fixtures.r01Evidence(pair[0], pair[1]) : Optional.<AssistantR01Fixture.Evidence>empty();
                if (evidence.isPresent()) {
                    var hit = evidence.get();
                    return new Result(next, new Answer(hit.text(), "mock", "document_qa", 0,
                            List.of(), List.of(), List.of(),
                            new FixturePreview(AssistantFixtureClient.VERSION, null, hit.source())));
                }
                return new Result(next, rule("document_qa",
                        "Fixture R01 chưa có dữ kiện được phép trả lời cho tài liệu " + id + ".", null));
            }
            if (!SOURCE_FIXTURE.equals(id)) {
                String reply = id == null ? "Bạn muốn hỏi tài liệu nào? Hãy chọn tài liệu mẫu trước."
                        : "Fixture chưa có dữ kiện trả lời cho tài liệu " + id + ".";
                return new Result(next, rule("document_qa", reply, null));
            }
            Scenario question = match == Scenario.ABSENT || approval ? Scenario.ABSENT : Scenario.QUESTION;
            return new Result(next, fixtures.answer(question, context));
        }

        var quantity = EDIT_QUANTITY.matcher(text);
        if (quantity.matches() || RECALL_DRAFT.contains(text)) {
            requireDraftScope(context, entry.scope());
            DraftPreview draft = state.draft();
            if (draft == null) {
                return new Result(State.EMPTY, rule("create_internship_draft",
                        "Chưa có bản xem trước trong cuộc trò chuyện này. Hãy nêu yêu cầu tuyển dụng trước.", null));
            }
            if (quantity.matches()) {
                int value = Integer.parseInt(quantity.group(1));
                if (value < 1 || value > 5000) {
                    return new Result(state, rule("create_internship_draft", "Số lượng vị trí cần từ 1 đến 5.000.", null));
                }
                draft = new DraftPreview(value, draft.skillCandidates());
            }
            String reply = "Bản xem trước có " + draft.quantity() + " vị trí. Cần bổ sung trường và học kỳ.";
            return new Result(new State(null, draft), rule("create_internship_draft", reply, draft));
        }
        if (text.contains("thuc tap sinh") && (text.contains("tuyen") || text.contains("ban nhap"))) {
            return new Result(State.EMPTY, rule("create_internship_draft",
                    "G2 có mẫu tuyển 5 thực tập sinh Java. Hãy bắt đầu bằng câu mẫu rồi nêu số lượng cần sửa.", null));
        }
        // FAQs and general guidance remain in the existing Java intent engine.
        return new Result(State.EMPTY, null);
    }

    private Optional<Scenario> scenario(String message) {
        if (DRAFT_REQUEST.matcher(TrainedIntentModel.fold(message)).matches()) return Optional.of(Scenario.DRAFT);
        return fixtures.match(message);
    }

    private static void requireDraftScope(AssistantKnowledge.Context context, Scope scope) {
        if (scope.organizationId() == null || !"ENTERPRISE".equals(context.role())) {
            throw AssistantFixtureClient.forbidden();
        }
    }

    private static Answer rule(String intent, String reply, DraftPreview draft) {
        return new Answer(reply, "rule", intent, 0, List.of(), List.of(), List.of(),
                new FixturePreview(AssistantFixtureClient.VERSION, draft, null));
    }
}
