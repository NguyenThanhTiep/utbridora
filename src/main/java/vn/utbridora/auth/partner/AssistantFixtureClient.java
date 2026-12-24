package vn.utbridora.auth.partner;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import vn.utbridora.auth.operations.OperationFailure;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static vn.utbridora.auth.partner.AssistantController.*;

@Component
@ConditionalOnProperty(name = "app.ai.assistant.fixture.enabled", havingValue = "true")
class AssistantFixtureClient {
    static final String VERSION = "mock-v0.1";
    private final ObjectMapper json;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(3)).build();
    enum Scenario { DRAFT, QUESTION, ABSENT, BUSY, FORBIDDEN }

    private final Map<Scenario, Fixture> fixtures;
    private final URI endpoint;
    private final AssistantR01Fixture r01;

    AssistantFixtureClient(ObjectMapper json,
            @Value("${app.ai.assistant.fixture.directory:ai-local-assistant/contracts/examples}") Path directory,
            @Value("${app.ai.assistant.fixture.port:18093}") int port) throws IOException {
        this.json = json;
        this.endpoint = URI.create("http://127.0.0.1:" + port + "/internal/v1/chat");
        var examples = new EnumMap<Scenario, Fixture>(Scenario.class);
        for (Scenario scenario : Scenario.values()) {
            byte[] body = Files.readAllBytes(directory.resolve(scenario.name().toLowerCase(java.util.Locale.ROOT) + ".json"));
            JsonNode request = json.readTree(body);
            examples.put(scenario, new Fixture(request.get("message").asString(), request.get("request_id").asString(), body));
        }
        fixtures = Map.copyOf(examples);
        Path r01Directory = directory.resolve("r01");
        r01 = Files.exists(r01Directory) ? new AssistantR01Fixture(json, r01Directory) : null;
    }

    Optional<AssistantR01Fixture.Evidence> r01Evidence(String documentId, String version) {
        String scenario = !"0.1".equals(version) ? "wrong_version"
                : "R01-1".equals(documentId) ? "allowed" : "different_document";
        return r01 == null ? Optional.empty() : r01.find(scenario, documentId, version);
    }

    Optional<Scenario> match(String message) {
        String normalized = TrainedIntentModel.fold(message);
        return fixtures.entrySet().stream()
                .filter(entry -> TrainedIntentModel.fold(entry.getValue().message()).equals(normalized))
                .map(Map.Entry::getKey).findFirst();
    }

    Answer answer(Scenario scenario, AssistantKnowledge.Context context) {
        Fixture fixture = fixtures.get(scenario);
        if (scenario == Scenario.DRAFT && !"ENTERPRISE".equals(context.role())) throw forbidden();

        HttpRequest request = HttpRequest.newBuilder(endpoint).timeout(Duration.ofSeconds(20))
                .header("Content-Type", "application/json; charset=utf-8")
                .header("X-AI-Token", "demo-only")
                .POST(HttpRequest.BodyPublishers.ofByteArray(fixture.body()))
                .build();
        HttpResponse<String> response;
        try {
            response = http.send(request, HttpResponse.BodyHandlers.ofString());
        } catch (InterruptedException error) {
            Thread.currentThread().interrupt();
            throw unavailable();
        } catch (IOException error) {
            throw unavailable();
        }
        return map(scenario, fixture, response);
    }

    private Answer map(Scenario scenario, Fixture fixture, HttpResponse<String> response) {
        JsonNode data;
        try {
            data = json.readTree(response.body());
        } catch (tools.jackson.core.JacksonException error) {
            throw invalidResponse();
        }
        if (data == null || !VERSION.equals(data.path("model_version").asText())
                || !fixture.requestId().equals(data.path("request_id").asText())) throw invalidResponse();

        String status = data.path("status").asText();
        if (scenario == Scenario.BUSY && response.statusCode() == 503 && status.equals("unavailable")) {
            throw new OperationFailure(503, "ASSISTANT_FIXTURE_BUSY", "Trợ lý thử nghiệm đang bận. Vui lòng thử lại.", null);
        }
        if (scenario == Scenario.FORBIDDEN && response.statusCode() == 403 && status.equals("forbidden")) {
            throw forbidden();
        }
        JsonNode answer = data.path("answer");
        if (response.statusCode() != 200 || !answer.isTextual() || answer.asText().isBlank()
                || answer.asText().length() > 1800 || !data.path("error").isNull()
                || !data.path("requires_confirmation").isBoolean()) throw invalidResponse();

        String intent = data.path("intent").asText();
        JsonNode sources = data.path("sources");
        if (!sources.isArray()) throw invalidResponse();
        Source source = null;
        DraftPreview draft = null;
        switch (scenario) {
            case DRAFT -> {
                JsonNode proposal = data.path("draft");
                JsonNode quantity = proposal.path("quantity");
                JsonNode skills = proposal.path("skill_candidates");
                if (!status.equals("needs_clarification") || !intent.equals("create_internship_draft")
                        || !data.path("requires_confirmation").asBoolean() || !sources.isEmpty()
                        || !quantity.isIntegralNumber() || !quantity.canConvertToInt() || quantity.asInt() != 5
                        || !skills.isArray() || skills.size() != 1 || !"Java".equals(skills.path(0).asText())) {
                    throw invalidResponse();
                }
                draft = new DraftPreview(quantity.asInt(), List.of(skills.path(0).asText()));
            }
            case QUESTION, ABSENT -> {
                if (!intent.equals("document_qa") || !data.path("draft").isNull()
                        || data.path("requires_confirmation").asBoolean()) throw invalidResponse();
                if (scenario == Scenario.QUESTION) {
                    JsonNode reference = sources.path(0);
                    if (!status.equals("ok") || sources.size() != 1
                            || !"DEMO-001".equals(reference.path("document_id").asText())
                            || !"synthetic-v1".equals(reference.path("version").asText())
                            || !reference.path("page").isIntegralNumber() || !reference.path("page").canConvertToInt()
                            || reference.path("page").asInt() != 2) {
                        throw invalidResponse();
                    }
                    source = new Source("DEMO-001", "synthetic-v1", 2);
                } else if (!status.equals("insufficient_context") || !sources.isEmpty()) {
                    throw invalidResponse();
                }
            }
            default -> throw invalidResponse();
        }
        var preview = new FixturePreview(VERSION, draft, source);
        return new Answer(answer.asText(), "mock", intent, 0, List.of(), List.of(), List.of(), preview);
    }

    private static OperationFailure unavailable() {
        return new OperationFailure(503, "ASSISTANT_FIXTURE_UNAVAILABLE", "Chưa kết nối được trợ lý thử nghiệm. Bạn có thể thử lại.", null);
    }

    static OperationFailure forbidden() {
        return new OperationFailure(403, "ASSISTANT_FIXTURE_FORBIDDEN", "Yêu cầu nằm ngoài phạm vi thử nghiệm được phép.", null);
    }

    private static OperationFailure invalidResponse() {
        return new OperationFailure(502, "ASSISTANT_FIXTURE_INVALID", "Trợ lý thử nghiệm trả kết quả không hợp lệ.", null);
    }

    private record Fixture(String message, String requestId, byte[] body) {}
}
