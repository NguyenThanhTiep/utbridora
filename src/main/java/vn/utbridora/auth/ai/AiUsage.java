package vn.utbridora.auth.ai;

import java.util.*;
import java.util.concurrent.TimeUnit;
import io.micrometer.core.instrument.MeterRegistry;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

/** Bounded, content-free operational telemetry. No actor, prompt, resource ID, key or response body. */
@Component
public final class AiUsage {
    private static final Logger log = LoggerFactory.getLogger(AiUsage.class);
    public record Event(AiConnection.Feature feature, String provider, String model, String status,
                        boolean attempted, Long inputTokens, Long outputTokens, long elapsedMs, String fallbackFrom) {}
    private final MeterRegistry metrics;
    private final ArrayDeque<Event> recent = new ArrayDeque<>();
    public AiUsage(MeterRegistry metrics) { this.metrics = metrics; }
    synchronized void record(Event e) {
        if (recent.size() == 256) recent.removeFirst();
        recent.addLast(e);
        String[] tags = {"feature", e.feature().name(), "provider", e.provider(), "model", e.model(), "status", e.status(), "fallbackFrom", e.fallbackFrom()};
        metrics.counter(e.attempted() ? "ai.connection.requests" : "ai.connection.outcomes", tags).increment();
        metrics.timer("ai.connection.duration", tags).record(e.elapsedMs(), TimeUnit.MILLISECONDS);
        if (e.attempted()) {
            if (e.inputTokens() != null) metrics.counter("ai.connection.input.tokens", tags).increment(e.inputTokens());
            if (e.outputTokens() != null) metrics.counter("ai.connection.output.tokens", tags).increment(e.outputTokens());
            if (e.inputTokens() == null || e.outputTokens() == null) metrics.counter("ai.connection.usage.unknown", tags).increment();
        }
        log.info("AI feature={} provider={} model={} status={} attempted={} inputTokens={} outputTokens={} elapsedMs={} fallbackFrom={}",
            e.feature(), e.provider(), e.model(), e.status(), e.attempted(), e.inputTokens(), e.outputTokens(), e.elapsedMs(), e.fallbackFrom());
    }
    public synchronized List<Event> recent() { return List.copyOf(recent); }
}
