package vn.utbridora.auth.partner;

import java.io.IOException;
import java.util.*;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;
import tools.jackson.databind.ObjectMapper;

@Component
public class TrainedIntentModel {
    public record Candidate(String intent, double confidence) {}
    public record Prediction(String topIntent, double confidence, List<Candidate> top3Candidates) {}

    private record Artifact(Map<String, Integer> wordVocab, double[] wordIdf,
                            Map<String, Integer> charVocab, double[] charIdf,
                            String[] classes, double[][] coef, double[] intercept,
                            Map<String, Double> featureWeights, double confidenceThreshold,
                            List<ParityCase> parity) {}
    private record ParityCase(String text, List<String> top3, List<Double> probabilities) {}

    private final AssistantFeatures features;
    private final double[] intercept;
    private final String[] classes;
    private final double[][] featureCoef;
    private final double threshold;

    public TrainedIntentModel(ObjectMapper json) throws IOException {
        Artifact model;
        try (var stream = new ClassPathResource("assistant/intent-model.json").getInputStream()) {
            model = json.readValue(stream, Artifact.class);
        }
        features = new AssistantFeatures(model.wordVocab(), model.wordIdf(), model.charVocab(), model.charIdf(), model.featureWeights());
        classes = model.classes();
        intercept = model.intercept();
        threshold = model.confidenceThreshold();
        int featureCount = features.size();
        if (classes.length < 3 || intercept.length != classes.length || model.coef().length != classes.length
            || threshold <= 0 || threshold >= 1) throw new IllegalStateException("Invalid assistant model dimensions");
        featureCoef = new double[featureCount][classes.length];
        for (int label = 0; label < classes.length; label++) {
            if (model.coef()[label].length != featureCount) throw new IllegalStateException("Invalid assistant model coefficients");
            for (int feature = 0; feature < featureCount; feature++) featureCoef[feature][label] = model.coef()[label][feature];
        }
    }

    public double confidenceThreshold() { return threshold; }

    public Prediction predict(String text) {
        return predict(text, Set.of());
    }

    Prediction predict(String text, Set<String> allowed) {
        double[] scores = intercept.clone();
        features.vector(text, false).forEach((feature, value) -> {
            double[] coefficients = featureCoef[feature];
            for (int label = 0; label < scores.length; label++) scores[label] += value * coefficients[label];
        });
        for (int i = 0; i < scores.length; i++) {
            if (!allowed.isEmpty() && !allowed.contains(classes[i])) scores[i] = Double.NEGATIVE_INFINITY;
        }
        double max = Arrays.stream(scores).max().orElse(Double.NEGATIVE_INFINITY), sum = 0;
        if (!Double.isFinite(max)) return new Prediction("", 0.0, List.of());
        for (int i = 0; i < scores.length; i++) { scores[i] = Math.exp(scores[i] - max); sum += scores[i]; }
        double total = sum;
        var top = java.util.stream.IntStream.range(0, classes.length).boxed()
            .sorted(Comparator.<Integer>comparingDouble(i -> scores[i]).reversed().thenComparingInt(i -> i))
            .filter(i -> allowed.isEmpty() || allowed.contains(classes[i]))
            .limit(3).map(i -> new Candidate(classes[i], scores[i] / total)).toList();
        if (top.isEmpty()) return new Prediction("", 0.0, List.of());
        return new Prediction(top.getFirst().intent(), top.getFirst().confidence(), top);
    }

    static String fold(String text) { return AssistantFeatures.fold(text); }
}
