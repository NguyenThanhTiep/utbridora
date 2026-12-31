package vn.utbridora.auth.modules.matching.semantic;

import java.net.URI;
import java.time.Duration;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

class SemanticHttpClientNullTemplateRegressionTest {

    private static final String TOKEN = "A".repeat(40);
    private static final String REVISION = "0123456789abcdef0123456789abcdef01234567";

    @Test
    void nullAndUnknownTemplatesThrowIllegalArgumentException() {
        Throwable nullThrown = assertThrows(Throwable.class,
            () -> new SemanticHttpClient(URI.create("https://ai.internal"), TOKEN, REVISION, Duration.ofSeconds(5), null));
        assertInstanceOf(IllegalArgumentException.class, nullThrown);

        Throwable unknownThrown = assertThrows(Throwable.class,
            () -> new SemanticHttpClient(URI.create("https://ai.internal"), TOKEN, REVISION, Duration.ofSeconds(5), "UNKNOWN"));
        assertInstanceOf(IllegalArgumentException.class, unknownThrown);
    }

    @Test
    void supportedTemplatesConstructClientCleanly() {
        try (SemanticHttpClient primary = new SemanticHttpClient(
                URI.create("https://ai.internal"), TOKEN, REVISION, Duration.ofSeconds(5), SemanticProtocol.TEMPLATE);
             SemanticHttpClient advisory = new SemanticHttpClient(
                URI.create("https://ai.internal"), TOKEN, REVISION, Duration.ofSeconds(5), SemanticProtocol.ADVISORY_TEMPLATE)) {
            assertNotNull(primary);
            assertNotNull(advisory);
        }
    }
}
