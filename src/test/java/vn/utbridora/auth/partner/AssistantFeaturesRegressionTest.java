package vn.utbridora.auth.partner;

import java.util.Map;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class AssistantFeaturesRegressionTest {
    @Test void zeroIdfAndEmptyInputsProduceEmptyFiniteVectors() {
        var features = features(0, false);
        assertEquals(Map.of(), features.vector("alpha", true));
        assertEquals(Map.of(), features.vector("alpha", false));
        assertEquals(Map.of(), features.vector(null, true));
        assertEquals(Map.of(), features.vector("", false));
        assertEquals("", AssistantFeatures.fold(null));
        assertEquals("", AssistantFeatures.fold("   "));
    }

    @Test void zeroIdfEntriesDoNotPoisonPositiveTermsInTheSameChannel() {
        var features = new AssistantFeatures(Map.of("alpha", 0, "beta", 1), new double[]{0, 2},
            Map.of(), new double[]{}, Map.of("word", 3.0, "char", 4.0));
        assertEquals(Map.of(1, 1.0), features.vector("alpha beta", true));
        assertEquals(Map.of(1, 3.0), features.vector("alpha beta", false));
    }

    @Test void nonzeroChannelsKeepTheirRelativeWeightsAndUnitNormalization() {
        var features = features(2, true);
        var normalized = features.vector("alpha alpha", true);
        assertEquals(0.6, normalized.get(0), 1e-12);
        assertEquals(0.8, normalized.get(1), 1e-12);
        assertEquals(1.0, normalized.values().stream().mapToDouble(v -> v * v).sum(), 1e-12);
        assertEquals(Map.of(0, 3.0, 1, 4.0), features.vector("alpha alpha", false));
    }

    @Test void aZeroNormChannelDoesNotReduceTheRemainingChannelsUnitLength() {
        var features = features(0, true);
        assertEquals(Map.of(1, 1.0), features.vector("alpha", true));
        assertEquals(Map.of(1, 4.0), features.vector("alpha", false));
    }

    @Test void zeroIdfCharacterChannelDoesNotReduceTheRemainingWordChannel() {
        var features = new AssistantFeatures(Map.of("alpha", 0), new double[]{2},
            Map.of(" al", 0), new double[]{0}, Map.of("word", 3.0, "char", 4.0));
        assertEquals(Map.of(0, 1.0), features.vector("alpha", true));
        assertEquals(Map.of(0, 3.0), features.vector("alpha", false));
    }

    private static AssistantFeatures features(double wordIdf, boolean withChars) {
        return new AssistantFeatures(Map.of("alpha", 0), new double[]{wordIdf},
            withChars ? Map.of(" al", 0) : Map.of(), withChars ? new double[]{4} : new double[]{},
            Map.of("word", 3.0, "char", 4.0));
    }
}
