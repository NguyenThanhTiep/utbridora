package vn.utbridora.auth.ai;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.net.http.*;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.concurrent.*;
import java.util.concurrent.Flow;
import org.springframework.stereotype.Component;

/** Bounds bytes while receiving, and cancels both headers/body at the same request deadline. No retries. */
@Component
public final class BoundedAiHttpTransport implements AiConnection.Transport {
    private final HttpClient http;
    public BoundedAiHttpTransport() {
        this(HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(3)).followRedirects(HttpClient.Redirect.NEVER).build());
    }
    BoundedAiHttpTransport(HttpClient http) { this.http = http; }

    @Override public AiConnection.WireResponse exchange(HttpRequest request, int maxBytes) throws IOException, InterruptedException {
        LimitedBody body = new LimitedBody(maxBytes);
        CompletableFuture<HttpResponse<byte[]>> pending = http.sendAsync(request, ignored -> body);
        try {
            var response = pending.get(request.timeout().orElseThrow().toNanos(), TimeUnit.NANOSECONDS);
            return new AiConnection.WireResponse(response.statusCode(), new String(response.body(), StandardCharsets.UTF_8));
        } catch (TimeoutException e) {
            throw new HttpTimeoutException("AI_DEADLINE");
        } catch (ExecutionException e) {
            Throwable cause = e.getCause();
            if (cause instanceof TooLarge) throw (TooLarge) cause;
            if (cause instanceof IOException) throw (IOException) cause;
            throw new IOException("AI_TRANSPORT");
        } finally {
            body.cancel();
            pending.cancel(true);
        }
    }

    static final class TooLarge extends IOException { TooLarge() { super("AI_RESPONSE_LIMIT"); } }
    static final class LimitedBody implements HttpResponse.BodySubscriber<byte[]> {
        private final CompletableFuture<byte[]> result = new CompletableFuture<>();
        private final ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        private final int max;
        private Flow.Subscription subscription;
        LimitedBody(int max) { this.max = max; }
        public CompletionStage<byte[]> getBody() { return result; }
        public synchronized void onSubscribe(Flow.Subscription value) {
            if (subscription != null || result.isDone()) { value.cancel(); return; }
            subscription = value; value.request(1);
        }
        public synchronized void onNext(List<ByteBuffer> buffers) {
            if (result.isDone()) return;
            for (ByteBuffer buffer : buffers) {
                if (buffer.remaining() > max - bytes.size()) { result.completeExceptionally(new TooLarge()); cancel(); return; }
                byte[] chunk = new byte[buffer.remaining()]; buffer.get(chunk); bytes.writeBytes(chunk);
            }
            subscription.request(1);
        }
        public synchronized void onError(Throwable e) { result.completeExceptionally(e); }
        public synchronized void onComplete() { result.complete(bytes.toByteArray()); }
        synchronized void cancel() {
            result.cancel(false);
            if (subscription != null) subscription.cancel();
        }
    }
}
