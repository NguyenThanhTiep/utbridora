package vn.utbridora.auth.partner;

import java.io.IOException;
import java.util.*;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;
import tools.jackson.databind.ObjectMapper;
import vn.utbridora.auth.partner.AssistantController.Action;

@Component
public class TrainedQaRetriever {
    public record Match(String id, String intent, String answer, List<Action> actions, List<String> suggestions, double score) {}
    private record Document(String id, String scope, String intent, String answer, List<Action> actions,
                            List<String> suggestions, int[] indices, double[] values) {}
    private record ParityCase(String text, String scope, List<String> ids, List<Double> scores) {}
    private record Artifact(Map<String, Integer> wordVocab, double[] wordIdf, Map<String, Integer> charVocab, double[] charIdf,
                            Map<String, Double> featureWeights, List<Document> entries, List<ParityCase> parity) {}
    private static final Comparator<Match> RANKING = Comparator.comparingDouble(Match::score).reversed().thenComparing(Match::id);
    private final AssistantFeatures features;
    private final Map<String, List<Document>> byScope;

    public TrainedQaRetriever(ObjectMapper json) throws IOException {
        Artifact model;
        try (var stream = new ClassPathResource("assistant/qa-index.json").getInputStream()) {
            model = json.readValue(stream, Artifact.class);
        }
        features = new AssistantFeatures(model.wordVocab(), model.wordIdf(), model.charVocab(), model.charIdf(), model.featureWeights());
        Map<String, List<Document>> scopes = new HashMap<>();
        for (var entry : model.entries()) {
            if (entry.indices().length != entry.values().length) throw new IllegalStateException("Invalid Q&A sparse vector");
            scopes.computeIfAbsent(entry.scope(), key -> new ArrayList<>()).add(entry);
        }
        scopes.replaceAll((scope, entries) -> List.copyOf(entries));
        byScope = Map.copyOf(scopes);
    }

    List<Match> find(String question, String scope) {
        var candidates = byScope.getOrDefault(scope, List.of());
        if (candidates.isEmpty()) return List.of();
        var query = features.vector(question, true);
        return candidates.stream().map(entry -> score(entry, query)).filter(match -> match.score() > 0)
            .sorted(RANKING).limit(3).toList();
    }

    private Match score(Document entry, Map<Integer, Double> query) {
        double score = 0;
        for (int i = 0; i < entry.indices().length; i++) {
            Double value = query.get(entry.indices()[i]);
            if (value != null) score += value * entry.values()[i];
        }
        return new Match(entry.id(), entry.intent(), entry.answer(), List.copyOf(entry.actions()), List.copyOf(entry.suggestions()), Math.min(1, score));
    }
}
