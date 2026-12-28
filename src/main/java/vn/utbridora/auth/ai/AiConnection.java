package vn.utbridora.auth.ai;

import java.io.IOException;
import java.net.URI;
import java.net.http.*;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.time.*;
import java.util.*;
import java.util.concurrent.Semaphore;
import java.util.function.LongSupplier;
import java.util.function.Predicate;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Shared transport policy only. Callers MUST authorize and minimize data before constructing a prompt.
 * No permissions, business writes, automatic retries or response cache live here. */
@Component
public final class AiConnection {
    public enum Feature { TASK_PLAN, SUBMISSION_REVIEW, WEEKLY_REVIEW, CHATBOT, DEMAND_DRAFT, SCREENING_PLAN, SCREENING_CONTENT, TASK_CHECKLIST, FREELANCE_DRAFT }
    public record WireResponse(int status, String body) {}
    @FunctionalInterface public interface Transport { WireResponse exchange(HttpRequest request, int maxBytes) throws IOException, InterruptedException; }
    public record Result(JsonNode content, String provider, String model, String status) {
        public boolean generated() { return content != null; }
    }
    private final AiConnectionSettings settings;
    private final Transport transport;
    private final AiUsage usage;
    private final AiAdmission admission;
    private final Semaphore slots;
    private final LongSupplier nanos;
    private final Map<String, Long> duplicates = new HashMap<>();
    private final String salt = UUID.randomUUID().toString();
    private final JsonMapper json = JsonMapper.builder().build();

    @Autowired public AiConnection(AiConnectionSettings settings, BoundedAiHttpTransport transport, AiUsage usage) {
        this(settings, transport, usage, Clock.systemUTC(), System::nanoTime);
    }
    public AiConnection(AiConnectionSettings settings, Transport transport, AiUsage usage, Clock clock, LongSupplier nanos) {
        this.settings = settings; this.transport = transport; this.usage = usage;
        this.nanos = nanos; admission = new AiAdmission(settings, clock); slots = new Semaphore(settings.concurrent);
    }
    public boolean enabled() {
        return ("gemini".equals(settings.provider) && (settings.geminiReady() || settings.ollamaReady()))
            || ("ollama".equals(settings.provider) && settings.ollamaReady());
    }

    public Result generate(Feature feature, String actor, String scope, String prompt, Runnable reauthorizeFallback, Predicate<JsonNode> contract) {
        return generate(feature,actor,scope,prompt,reauthorizeFallback,AiResponseSchemas.defaultFor(feature),contract);
    }

    public Result generate(Feature feature, String actor, String scope, String prompt, Runnable reauthorizeFallback,
                           Map<String, Object> responseSchema, Predicate<JsonNode> contract) {
        Objects.requireNonNull(feature); Objects.requireNonNull(contract); Objects.requireNonNull(reauthorizeFallback);
        Objects.requireNonNull(responseSchema);
        long start = nanos.getAsLong(), deadline = start + settings.chainMs * 1_000_000L;
        if (actor == null || actor.isBlank()) throw new SecurityException("AI_ACTOR_REQUIRED");
        if (TransactionSynchronizationManager.isActualTransactionActive()) return local(feature, "ACTIVE_TRANSACTION", start, "none");
        if (!enabled()) return local(feature, "DISABLED", start, "none");
        int inputBytes = prompt.getBytes(StandardCharsets.UTF_8).length;
        if (inputBytes > settings.maxInputBytes) return local(feature, "INPUT_LIMIT", start, "none");
        String actorKey = digest(actor);
        // Hash includes actor, task, scope/version and all minimized inputs. Only the digest is retained.
        String duplicateKey = digest(actorKey + "\0" + feature + "\0" + scope + "\0" + prompt);
        if (!claim(duplicateKey, start)) return local(feature, "DUPLICATE", start, "none");
        if (!slots.tryAcquire()) { releaseDuplicate(duplicateKey); return local(feature, "BUSY", start, "none"); }
        String previous = "none", failure = "UNAVAILABLE";
        try {
            List<String> providers = new ArrayList<>();
            if ("gemini".equals(settings.provider) && settings.geminiReady()) providers.add("gemini");
            if (settings.ollamaReady()) providers.add("ollama");
            boolean first = true;
            for (String provider : providers) {
                long remaining = (deadline - nanos.getAsLong()) / 1_000_000L;
                if (remaining <= 0 || (provider.equals("ollama") && remaining < settings.ollamaMeasuredMs)) { failure = "DEADLINE"; break; }
                // First authorization belongs to the adapter, before its prompt. Check again after a failed provider.
                // This callback is outside every transport/format catch; a denial cannot become a local success.
                if (!first) reauthorizeFallback.run();
                first = false;
                if (TransactionSynchronizationManager.isActualTransactionActive()) return local(feature, "ACTIVE_TRANSACTION", start, previous);
                remaining = (deadline - nanos.getAsLong()) / 1_000_000L;
                if (remaining <= 0 || (provider.equals("ollama") && remaining < settings.ollamaMeasuredMs)) { failure = "DEADLINE"; break; }
                String model = provider.equals("gemini") ? settings.geminiModel : settings.ollamaModel;
                // The trusted schema is additional Gemini input. Keep the same limits and include it in the reservation.
                int schemaBytes = provider.equals("gemini") ? json.writeValueAsBytes(responseSchema).length : 0;
                var ticket = admission.reserve(actorKey, settings.project + ":" + provider + ":" + model,
                    (long) inputBytes + schemaBytes + settings.maxOutputTokens);
                if (ticket == null) { failure = "QUOTA"; continue; }
                long attemptStart = nanos.getAsLong();
                long timeout = Math.min(remaining, provider.equals("gemini") ? settings.geminiMs : remaining);
                String status; JsonNode content = null; Long input = null, output = null;
                WireResponse wire = null;
                try {
                    var outbound = request(provider, model, prompt, timeout, responseSchema);
                    long left = (deadline - nanos.getAsLong()) / 1_000_000L;
                    if (left <= 0) return local(feature, "DEADLINE", start, previous);
                    outbound = HttpRequest.newBuilder(outbound, (name, value) -> true)
                        .timeout(Duration.ofMillis(Math.min(timeout, left))).build();
                    wire = transport.exchange(outbound, settings.maxResponseBytes);
                    status = wire.status() >= 200 && wire.status() < 300 ? "SUCCESS" : "HTTP_" + safeStatus(wire.status());
                } catch (HttpTimeoutException e) { status = "TIMEOUT";
                } catch (BoundedAiHttpTransport.TooLarge e) { status = "RESPONSE_LIMIT";
                } catch (IOException e) { status = "NETWORK";
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                    usage.record(new AiUsage.Event(feature, provider, model, "INTERRUPTED", true, null, null, elapsed(attemptStart), previous));
                    return local(feature, "INTERRUPTED", start, provider);
                }
                if (wire != null && status.equals("SUCCESS")) {
                    if (wire.body().getBytes(StandardCharsets.UTF_8).length > settings.maxResponseBytes) status = "RESPONSE_LIMIT";
                    else {
                        JsonNode envelope = parse(wire.body());
                        if (envelope != null) {
                            input = tokens(envelope, provider.equals("gemini") ? "usageMetadata" : "", provider.equals("gemini") ? "promptTokenCount" : "prompt_eval_count");
                            output = tokens(envelope, provider.equals("gemini") ? "usageMetadata" : "", provider.equals("gemini") ? "candidatesTokenCount" : "eval_count");
                            Long total = provider.equals("gemini") ? tokens(envelope, "usageMetadata", "totalTokenCount") : null;
                            if (total == null && input != null && output != null) total = input > Long.MAX_VALUE - output ? Long.MAX_VALUE : input + output;
                            admission.reconcile(ticket, total);
                            String raw = provider.equals("gemini")
                                ? envelope.path("candidates").path(0).path("content").path("parts").path(0).path("text").asString("")
                                : envelope.path("message").path("content").asString("");
                            content = parse(raw);
                        }
                        // Deliberately outside the transport catch: security/business exceptions must propagate.
                        if (content == null || !content.isObject() || !contract.test(content)) { content = null; status = "INVALID_RESPONSE"; }
                    }
                }
                if (nanos.getAsLong() >= deadline) { status = "DEADLINE"; content = null; }
                usage.record(new AiUsage.Event(feature, provider, model, status, true, input, output, elapsed(attemptStart), previous));
                if (content != null) return new Result(content, provider, model, "SUCCESS");
                previous = provider; failure = status;
            }
            return local(feature, failure, start, previous);
        } finally {
            slots.release();
            synchronized (duplicates) { duplicates.put(duplicateKey, nanos.getAsLong() + settings.dedupSeconds * 1_000_000_000L); }
        }
    }
    private HttpRequest request(String provider, String model, String prompt, long timeout, Map<String, Object> responseSchema) {
        Map<String, Object> payload;
        URI uri;
        if (provider.equals("gemini")) {
            uri = URI.create("https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent");
            payload = Map.of("contents", List.of(Map.of("role", "user", "parts", List.of(Map.of("text", prompt)))),
                "generationConfig", Map.of("temperature", 0.25, "responseMimeType", "application/json",
                    "responseJsonSchema", responseSchema, "maxOutputTokens", settings.maxOutputTokens));
        } else {
            uri = URI.create(settings.ollamaBaseUrl + "/api/chat");
            payload = Map.of("model", model, "stream", false, "format", "json", "options", Map.of("num_predict", settings.maxOutputTokens),
                "messages", List.of(Map.of("role", "user", "content", prompt)));
        }
        var request = HttpRequest.newBuilder(uri).timeout(Duration.ofMillis(Math.max(1, timeout))).header("Content-Type", "application/json");
        if (provider.equals("gemini")) request.header("x-goog-api-key", settings.apiKey);
        return request.POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(payload))).build();
    }
    private JsonNode parse(String value) {
        String clean = value == null ? "" : value.trim();
        if (clean.startsWith("```")) clean = clean.replaceFirst("^```[a-zA-Z]*\\s*", "").replaceFirst("\\s*```$", "").trim();
        try { return json.readTree(clean); } catch (tools.jackson.core.JacksonException e) { return null; }
    }
    private static Long tokens(JsonNode node, String parent, String field) {
        JsonNode value = (parent.isEmpty() ? node : node.path(parent)).path(field);
        return value.isIntegralNumber() && value.canConvertToLong() && value.asLong() >= 0 ? value.asLong() : null;
    }
    private Result local(Feature feature, String status, long start, String previous) {
        usage.record(new AiUsage.Event(feature, "local", "none", status, false, null, null, elapsed(start), previous));
        return new Result(null, "local", "rule-based-local", status);
    }
    private long elapsed(long start) { return Math.max(0, (nanos.getAsLong() - start) / 1_000_000L); }
    private boolean claim(String key, long now) {
        synchronized (duplicates) {
            duplicates.values().removeIf(expiry -> expiry != Long.MAX_VALUE && expiry <= now);
            if (duplicates.containsKey(key) || duplicates.size() >= 4096) return false;
            duplicates.put(key, Long.MAX_VALUE); return true;
        }
    }
    private void releaseDuplicate(String key) { synchronized (duplicates) { duplicates.remove(key); } }
    private String digest(String text) {
        try { return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest((salt + text).getBytes(StandardCharsets.UTF_8))); }
        catch (NoSuchAlgorithmException e) { throw new IllegalStateException("SHA-256 unavailable"); }
    }
    private static int safeStatus(int status) { return status >= 100 && status <= 599 ? status : 500; }
}
