package vn.utbridora.auth.ai;

import java.time.Clock;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import org.springframework.mock.env.MockEnvironment;

/** All credentials/models here are synthetic; every provider is a Java fake. */
public final class AiTestConnections {
    private AiTestConnections() {}
    public static MockEnvironment environment() {
        return new MockEnvironment()
            .withProperty("app.ai.external-llm-enabled", "true")
            .withProperty("app.ai.task-planner.gemini-api-key", "synthetic-not-a-key")
            .withProperty("app.ai.task-planner.gemini-model", "synthetic-gemini")
            .withProperty("app.ai.task-planner.ollama-model", "synthetic-ollama")
            .withProperty("app.ai.task-planner.ollama-base-url", "http://127.0.0.1:9")
            .withProperty("app.ai.connection.project-rpm", "100")
            .withProperty("app.ai.connection.project-rpd", "1000")
            .withProperty("app.ai.connection.model-rpm", "100")
            .withProperty("app.ai.connection.model-rpd", "1000")
            .withProperty("app.ai.connection.project-token-units-per-minute", "10000000")
            .withProperty("app.ai.connection.model-token-units-per-minute", "10000000");
    }
    public static AiConnection create(MockEnvironment e, AiConnection.Transport transport) {
        return new AiConnection(new AiConnectionSettings(e), transport, new AiUsage(new SimpleMeterRegistry()), Clock.systemUTC(), System::nanoTime);
    }
    public static AiConnection disabled() {
        return create(environment().withProperty("app.ai.external-llm-enabled", "false"),
            (request, limit) -> { throw new AssertionError("Disabled AI must not call transport"); });
    }
}
