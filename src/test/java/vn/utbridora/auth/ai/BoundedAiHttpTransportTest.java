package vn.utbridora.auth.ai;

import java.io.IOException;
import java.net.URI;
import java.net.http.*;
import java.nio.ByteBuffer;
import java.time.Duration;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.Flow;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;

class BoundedAiHttpTransportTest {
    @Test void oversizedChunkCancelsBeforeCopyingAndBeforeRequestingMore() {
        var body=new BoundedAiHttpTransport.LimitedBody(4); var upstream=mock(Flow.Subscription.class);
        body.onSubscribe(upstream);
        body.onNext(List.of(ByteBuffer.wrap(new byte[5])));
        var error=assertThrows(CompletionException.class,()->body.getBody().toCompletableFuture().join());
        assertInstanceOf(BoundedAiHttpTransport.TooLarge.class,error.getCause());
        verify(upstream).cancel(); verify(upstream,times(1)).request(1);
    }
    @Test void cumulativeByteLimitIncludesMultichunkBodies() {
        var body=new BoundedAiHttpTransport.LimitedBody(4); var upstream=mock(Flow.Subscription.class);
        body.onSubscribe(upstream); body.onNext(List.of(ByteBuffer.wrap(new byte[3])));
        body.onNext(List.of(ByteBuffer.wrap(new byte[2])));
        assertThrows(CompletionException.class,()->body.getBody().toCompletableFuture().join()); verify(upstream).cancel();
    }
    @Test void bodyExactlyAtLimitIsAccepted() {
        var body=new BoundedAiHttpTransport.LimitedBody(4); var upstream=mock(Flow.Subscription.class);
        body.onSubscribe(upstream); body.onNext(List.of(ByteBuffer.wrap(new byte[]{1,2}),ByteBuffer.wrap(new byte[]{3,4})));
        body.onComplete(); assertArrayEquals(new byte[]{1,2,3,4},body.getBody().toCompletableFuture().join());
    }
    @Test void cancellationBeforeHeadersAlsoCancelsLateSubscription() {
        var body=new BoundedAiHttpTransport.LimitedBody(4); body.cancel();
        var upstream=mock(Flow.Subscription.class); body.onSubscribe(upstream);
        verify(upstream).cancel(); verify(upstream,never()).request(anyLong());
    }
    @Test @SuppressWarnings("unchecked") void slowHeadersHaveAnEndToEndDeadlineAndCancelTheFuture() {
        HttpClient http=mock(HttpClient.class); CompletableFuture<HttpResponse<byte[]>> future=new CompletableFuture<>();
        when(http.sendAsync(any(),org.mockito.ArgumentMatchers.<HttpResponse.BodyHandler<byte[]>>any())).thenReturn(future);
        var transport=new BoundedAiHttpTransport(http);
        var request=HttpRequest.newBuilder(URI.create("http://synthetic.invalid")).timeout(Duration.ofMillis(25)).build();
        long start=System.nanoTime(); assertThrows(HttpTimeoutException.class,()->transport.exchange(request,100));
        assertTrue(future.isCancelled()); assertTrue(TimeUnit.NANOSECONDS.toMillis(System.nanoTime()-start)<2000);
        verify(http,times(1)).sendAsync(any(),org.mockito.ArgumentMatchers.<HttpResponse.BodyHandler<byte[]>>any());
    }
    @Test @SuppressWarnings("unchecked") void slowBodyIsCancelledAtSameDeadline() {
        HttpClient http=mock(HttpClient.class); CompletableFuture<HttpResponse<byte[]>> future=new CompletableFuture<>();
        Flow.Subscription upstream=mock(Flow.Subscription.class);
        when(http.sendAsync(any(),org.mockito.ArgumentMatchers.<HttpResponse.BodyHandler<byte[]>>any())).thenAnswer(call->{
            HttpResponse.BodyHandler<byte[]> handler=call.getArgument(1); var body=handler.apply(mock(HttpResponse.ResponseInfo.class));
            body.onSubscribe(upstream); body.onNext(List.of(ByteBuffer.wrap(new byte[]{1}))); return future;
        });
        var request=HttpRequest.newBuilder(URI.create("http://synthetic.invalid")).timeout(Duration.ofMillis(25)).build();
        assertThrows(HttpTimeoutException.class,()->new BoundedAiHttpTransport(http).exchange(request,100));
        verify(upstream).cancel(); assertTrue(future.isCancelled());
    }
}
