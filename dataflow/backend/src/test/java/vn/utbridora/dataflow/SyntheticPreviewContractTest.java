package vn.utbridora.dataflow;

import org.junit.jupiter.api.Test;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.Objects;

import static org.assertj.core.api.Assertions.assertThat;

class SyntheticPreviewContractTest {
    @Test
    void checksPositiveAndNegativeSyntheticPreviewFixtures() throws Exception {
        try (var input = Objects.requireNonNull(getClass().getResourceAsStream(
                "/contracts/synthetic-preview-cases.csv"));
             var reader = new BufferedReader(new InputStreamReader(input, StandardCharsets.UTF_8))) {
            assertThat(SyntheticContractChecks.verifyFixtures(reader.lines().toList())).isEqualTo(9);
        }
    }
}
