package vn.utbridora.auth.partner;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.nio.file.Path;
import java.util.Optional;

import static vn.utbridora.auth.partner.AssistantController.Source;

/** Replays Hưng's approved development-test retrieval evidence. No live index or authorization provider. */
final class AssistantR01Fixture {
    private final JsonNode retrieval;
    private final JsonNode context;

    AssistantR01Fixture(ObjectMapper json, Path directory) throws IOException {
        retrieval = json.readTree(directory.resolve("R01_retrieval.json").toFile());
        context = json.readTree(directory.resolve("R01_Toan.json").toFile()).path("contexts").path(0);
    }

    record Evidence(String text, Source source) {}

    Optional<Evidence> find(String scenario, String documentId, String version) {
        JsonNode result = retrieval.path("cases").path(scenario);
        if (!"development_test".equals(result.path("scope").asText())
                || !containsPair(result.path("allowed_pairs"), documentId, version)
                || !containsPair(result.path("indexed_pairs"), documentId, version)
                || !context.path("id").isTextual()
                || !context.path("id").asText().equals(retrieval.path("context_id").asText())) {
            return Optional.empty();
        }
        for (JsonNode hit : result.path("hits")) {
            if (documentId.equals(hit.path("document_id").asText())
                    && version.equals(hit.path("version").asText())
                    && context.path("text").isTextual()
                    && !context.path("text").asText().isBlank()
                    && context.path("text").asText().equals(hit.path("text").asText())
                    && context.path("page").isIntegralNumber()
                    && context.path("page").asInt() > 0
                    && context.path("page").asInt() == hit.path("page").asInt()) {
                return Optional.of(new Evidence(context.path("text").asText(),
                        new Source(documentId, version, context.path("page").asInt())));
            }
        }
        return Optional.empty();
    }

    private static boolean containsPair(JsonNode pairs, String documentId, String version) {
        for (JsonNode pair : pairs) {
            if (pair.isArray() && pair.size() == 2 && documentId.equals(pair.path(0).asText())
                    && version.equals(pair.path(1).asText())) return true;
        }
        return false;
    }
}
