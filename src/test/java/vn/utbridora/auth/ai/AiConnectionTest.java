package vn.utbridora.auth.ai;

import java.io.IOException;
import java.net.http.*;
import java.nio.charset.StandardCharsets;
import java.time.*;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.*;
import java.util.function.Predicate;
import java.util.stream.Stream;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import org.junit.jupiter.api.*;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.*;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import static org.junit.jupiter.api.Assertions.*;

class AiConnectionTest {
    private static final JsonMapper JSON = JsonMapper.builder().build();
    private static final Predicate<JsonNode> CONTRACT = node -> AiJsonContract.only(node, Set.of("comment")) && AiJsonContract.text(node, "comment", 1200);
    private final MockEnvironment env = AiTestConnections.environment();
    private final SimpleMeterRegistry metrics = new SimpleMeterRegistry();
    private final AiUsage usage = new AiUsage(metrics);
    private final AtomicInteger calls = new AtomicInteger();
    private final AtomicLong nanos = new AtomicLong();
    private Clock clock = Clock.fixed(Instant.parse("2026-12-20T00:00:00Z"), ZoneOffset.UTC);

    private AiConnection client(AiConnection.Transport transport) {
        return new AiConnection(new AiConnectionSettings(env), (r,m) -> { calls.incrementAndGet(); return transport.exchange(r,m); }, usage, clock, nanos::get);
    }
    private AiConnection.Result run(AiConnection c) { return c.generate(AiConnection.Feature.SUBMISSION_REVIEW, "synthetic-actor", "scope:v1", "minimized input", () -> {}, CONTRACT); }
    static AiConnection.WireResponse gemini(String content, boolean tokens) {
        Map<String,Object> root = new HashMap<>();
        root.put("candidates", List.of(Map.of("content",Map.of("parts",List.of(Map.of("text",content))))));
        if (tokens) root.put("usageMetadata", Map.of("promptTokenCount",31,"candidatesTokenCount",17,"totalTokenCount",48));
        return new AiConnection.WireResponse(200, JSON.writeValueAsString(root));
    }
    private void ollama() { env.withProperty("app.ai.connection.ollama-enabled","true").withProperty("app.ai.connection.ollama-measured-ms","3000"); }
    static AiConnection.WireResponse ollamaSuccess() { return new AiConnection.WireResponse(200,"{\"message\":{\"content\":\"{\\\"comment\\\":\\\"local-model\\\"}\"},\"prompt_eval_count\":12,\"eval_count\":7}"); }

    @Test void disabledAndUnconfiguredBudgetsNeverCallAProvider() {
        env.withProperty("app.ai.external-llm-enabled","false");
        assertEquals("DISABLED", run(client((r,m)->{throw new AssertionError();})).status());
        env.withProperty("app.ai.external-llm-enabled","true").withProperty("app.ai.connection.project-rpm","0");
        assertEquals("QUOTA",run(client((r,m)->{throw new AssertionError();})).status());
        assertEquals(0,calls.get()); assertTrue(usage.recent().stream().allMatch(e->e.inputTokens()==null));
    }
    @Test void noModelDefaultAndNoImplicitOllama() {
        env.withProperty("app.ai.task-planner.gemini-model", "");
        assertEquals("DISABLED",run(client((r,m)->ollamaSuccess())).status());
        assertEquals(0,calls.get());
    }
    @ParameterizedTest @ValueSource(strings={"", "not-a-url", "http://[invalid", "http://user:pass@localhost", "http://localhost?token=sensitive", "http://localhost:99999"})
    void invalidFallbackConfigurationFailsClosed(String url) {
        ollama();env.withProperty("app.ai.external-llm-enabled","false").withProperty("app.ai.task-planner.ollama-base-url",url);
        assertEquals("DISABLED",run(client((r,m)->{throw new AssertionError();})).status());assertEquals(0,calls.get());
    }
    @Test void geminiSuccessHasMeasuredUsageAndBoundedRequest() {
        var result=run(client((r,m)->{
            assertEquals("generativelanguage.googleapis.com",r.uri().getHost());
            assertTrue(r.timeout().orElseThrow().toMillis()<=12000);
            assertEquals(131072,m);
            var body=new String(readBody(r),StandardCharsets.UTF_8);
            assertEquals(2048, JSON.readTree(body).path("generationConfig").path("maxOutputTokens").asInt());
            return gemini("{\"comment\":\"ok\"}",true);
        }));
        assertTrue(result.generated()); assertEquals("gemini",result.provider()); assertEquals(1,calls.get());
        var event=usage.recent().getFirst(); assertEquals(31L,event.inputTokens()); assertEquals(17L,event.outputTokens());
        assertEquals(1,metrics.find("ai.connection.requests").counter().count());
    }
    @Test void unknownTokensStayNullAndHaveNoFabricatedTokenCounters() {
        assertTrue(run(client((r,m)->gemini("{\"comment\":\"ok\"}",false))).generated());
        var e=usage.recent().getFirst(); assertNull(e.inputTokens()); assertNull(e.outputTokens());
        assertNull(metrics.find("ai.connection.input.tokens").counter());
        assertEquals(1,metrics.find("ai.connection.usage.unknown").counter().count());
    }

    static Stream<Arguments> geminiWireSchemas() {
        return Stream.of(
            Arguments.of(AiConnection.Feature.DEMAND_DRAFT, null, Set.of("title","description","position","candidateRequirements","workContent","phrasing"), Set.of("title")),
            Arguments.of(AiConnection.Feature.SCREENING_PLAN, null, Set.of("rounds"), Set.of("rounds")),
            Arguments.of(AiConnection.Feature.SCREENING_CONTENT, null, Set.of("title","questions"), Set.of("title","questions")),
            Arguments.of(AiConnection.Feature.SCREENING_CONTENT, AiResponseSchemas.screeningScoring(), Set.of("title","scoring"), Set.of("title","scoring")),
            Arguments.of(AiConnection.Feature.TASK_PLAN, null, Set.of("tasks"), Set.of("tasks")),
            Arguments.of(AiConnection.Feature.TASK_PLAN, AiResponseSchemas.taskRoadmap(), Set.of("name","goal","phases"), Set.of("name","goal","phases")),
            Arguments.of(AiConnection.Feature.TASK_CHECKLIST, null, Set.of("steps"), Set.of("steps")),
            Arguments.of(AiConnection.Feature.SUBMISSION_REVIEW, null, Set.of("comment"), Set.of("comment")),
            Arguments.of(AiConnection.Feature.WEEKLY_REVIEW, null, Set.of("comment"), Set.of("comment")),
            Arguments.of(AiConnection.Feature.CHATBOT, null, Set.of("reply","actionTargets","suggestions","inScope"), Set.of("reply","actionTargets","suggestions","inScope")),
            Arguments.of(AiConnection.Feature.FREELANCE_DRAFT, null, Set.of("style"), Set.of("style")));
    }

    @ParameterizedTest @MethodSource("geminiWireSchemas")
    void sendsClosedFeatureSchemasToGemini(AiConnection.Feature feature, Map<String,Object> schema,
                                         Set<String> fields, Set<String> mandatoryFields) {
        var ai=client((request,maxBytes)->{
            JsonNode config=JSON.readTree(readBodyString(request)).path("generationConfig");
            assertEquals("application/json",config.path("responseMimeType").asString());
            assertEquals(2048,config.path("maxOutputTokens").asInt());
            JsonNode sent=config.path("responseJsonSchema");
            assertEquals("object",sent.path("type").asString());
            assertTrue(sent.path("additionalProperties").isBoolean());
            assertFalse(sent.path("additionalProperties").asBoolean());
            assertEquals(fields,Set.copyOf(sent.path("properties").propertyNames()));
            var required=new HashSet<String>();
            for(JsonNode field:sent.path("required")) required.add(field.asString());
            assertEquals(mandatoryFields,required);
            // Even a transport success with bad business content must go through the caller's check.
            return gemini("{\"fabricated\":true}",true);
        });
        Predicate<JsonNode> contract=node->AiJsonContract.only(node,fields);
        var result=schema==null
            ?ai.generate(feature,"synthetic-actor","demo","synthetic",()->{},contract)
            :ai.generate(feature,"synthetic-actor","demo","synthetic",()->{},schema,contract);
        assertEquals("INVALID_RESPONSE",result.status());
        assertFalse(result.generated());
        assertEquals(1,calls.get());
        assertEquals(31L,usage.recent().getFirst().inputTokens());
    }

    @Test void geminiSchemaIsCountedWithinUnchangedTokenBudget() {
        env.withProperty("app.ai.connection.project-token-units-per-minute","2100");
        assertEquals("QUOTA",run(client((req,max)->{throw new AssertionError("Quota must block the wire call");})).status());
        assertEquals(0,calls.get());
    }
    @ParameterizedTest @ValueSource(ints={429,500,503})
    void providerErrorsAreNotRetriedAndUseJavaWhenOllamaIsOff(int status) {
        assertEquals("HTTP_"+status,run(client((r,m)->new AiConnection.WireResponse(status,"private provider error"))).status());
        assertEquals(1,calls.get()); assertEquals(2,usage.recent().size());
    }
    @ParameterizedTest @ValueSource(ints={429,500,503})
    void enabledMeasuredOllamaFollowsGeminiFailureWithinSameDeadline(int status) {
        ollama();
        var c=client((r,m)->{
            if(calls.get()==1) { nanos.addAndGet(12_000_000_000L); return new AiConnection.WireResponse(status,""); }
            assertTrue(r.timeout().orElseThrow().toMillis()<=8000);
            assertTrue(readBodyString(r).contains("num_predict"));
            assertFalse(readBodyString(r).contains("responseJsonSchema"));
            return ollamaSuccess();
        });
        assertEquals("ollama",run(c).provider()); assertEquals(2,calls.get());
        var event=usage.recent().getLast(); assertEquals("gemini",event.fallbackFrom()); assertEquals(12L,event.inputTokens());
    }
    @Test void timeoutFallsBackOnceAndNeverAddsTwoTwentySecondTimeouts() {
        ollama();
        var c=client((r,m)->{ nanos.addAndGet(r.timeout().orElseThrow().toNanos()); throw new HttpTimeoutException("synthetic"); });
        assertEquals("DEADLINE",run(c).status()); assertEquals(2,calls.get()); assertEquals(20_000_000_000L,nanos.get());
    }
    @Test void insufficientRemainingBudgetSkipsOllama() {
        ollama();
        var c=client((r,m)->{ nanos.addAndGet(18_000_000_000L); throw new IOException("synthetic"); });
        assertEquals("DEADLINE",run(c).status()); assertEquals(1,calls.get());
    }
    @Test void unavailableOllamaStillReturnsJavaGuidance() {
        ollama();
        assertFalse(run(client((r,m)->{throw new IOException("private URI/prompt must not be logged");})).generated());
        assertEquals(2,calls.get()); assertEquals("ollama",usage.recent().getLast().fallbackFrom());
    }
    @Test void enabledButUnmeasuredOllamaIsSkipped() {
        env.withProperty("app.ai.connection.ollama-enabled","true");
        assertEquals("NETWORK",run(client((r,m)->{throw new IOException();})).status()); assertEquals(1,calls.get());
    }
    @ParameterizedTest @ValueSource(strings={"broken-json","{}","{\"comment\":7}","{\"comment\":\"\"}","{\"comment\":\"ok\",\"recipientId\":\"outside\"}","[]"})
    void malformedOrIncompleteContractsDoNotBecomeGeneratedDrafts(String content) {
        assertEquals("INVALID_RESPONSE",run(client((r,m)->gemini(content,false))).status()); assertEquals(1,calls.get());
    }
    @Test void badProviderEnvelopeIsHandled() {
        assertEquals("INVALID_RESPONSE",run(client((r,m)->new AiConnection.WireResponse(200,"not-json"))).status());
    }
    @Test void inputAndResponseBoundsRejectBeforeUnboundedConsumption() {
        env.withProperty("app.ai.connection.max-input-bytes","4");
        assertEquals("INPUT_LIMIT",run(client((r,m)->{throw new AssertionError();})).status()); assertEquals(0,calls.get());
        env.withProperty("app.ai.connection.max-input-bytes","1000").withProperty("app.ai.connection.max-response-bytes","32");
        assertEquals("RESPONSE_LIMIT",run(client((r,m)->new AiConnection.WireResponse(200,"x".repeat(33)))).status());
    }
    @Test void duplicatesAreDeniedDuringAndAfterCallButDifferentActorsAndVersionsAreIndependent() {
        AtomicReference<AiConnection> ref=new AtomicReference<>();
        var c=client((r,m)->{ assertEquals("DUPLICATE",run(ref.get()).status()); return gemini("{\"comment\":\"ok\"}",false); });ref.set(c);
        assertTrue(run(c).generated()); assertEquals("DUPLICATE",run(c).status()); assertEquals(1,calls.get());
        // Use a fresh fake to avoid nested assertions about a different actor.
        var separate=client((r,m)->gemini("{\"comment\":\"ok\"}",false));
        assertTrue(run(separate).generated());
        assertTrue(separate.generate(AiConnection.Feature.SUBMISSION_REVIEW,"other","scope:v1","minimized input",()->{},CONTRACT).generated());
        assertTrue(separate.generate(AiConnection.Feature.SUBMISSION_REVIEW,"synthetic-actor","scope:v2","minimized input",()->{},CONTRACT).generated());
    }
    @Test void sharedProjectQuotaIncludesChatbotAndTaskFeaturesAndFailedAttempts() {
        env.withProperty("app.ai.connection.project-rpm","1");
        var c=client((r,m)->new AiConnection.WireResponse(429,""));
        assertEquals("HTTP_429",c.generate(AiConnection.Feature.CHATBOT,"chat-user","role","chat",()->{},CONTRACT).status());
        assertEquals("QUOTA",run(c).status()); assertEquals("QUOTA",c.generate(AiConnection.Feature.FREELANCE_DRAFT,"freelance-user","role","freelance",()->{},CONTRACT).status()); assertEquals(1,calls.get());
    }
    @ParameterizedTest @ValueSource(strings={"project-rpd","model-rpm","model-rpd","user-rpm"})
    void configuredRequestLimitsAreEnforcedAcrossFeatures(String key) {
        env.withProperty("app.ai.connection."+key,"1");
        var c=client((r,m)->gemini("{\"comment\":\"ok\"}",true)); assertTrue(run(c).generated());
        assertEquals("QUOTA",c.generate(AiConnection.Feature.CHATBOT,"synthetic-actor","role","different",()->{},CONTRACT).status());
        assertEquals(1,calls.get());
    }
    @ParameterizedTest @ValueSource(strings={"project-token-units-per-minute","model-token-units-per-minute"})
    void conservativeTokenReservationsProtectBudgetEvenWhenUsageIsUnknown(String key) {
        env.withProperty("app.ai.connection."+key,"2200");
        var c=client((r,m)->gemini("{\"comment\":\"ok\"}",false)); assertTrue(run(c).generated());
        assertEquals("QUOTA",c.generate(AiConnection.Feature.CHATBOT,"other","role","other",()->{},CONTRACT).status());
    }
    @Test void transactionAndSecurityFailuresNeverReachAProviderOrBecomeProviderFallback() {
        ollama(); var c=client((r,m)->gemini("{\"comment\":\"ok\"}",false));
        TransactionSynchronizationManager.setActualTransactionActive(true);
        try { assertEquals("ACTIVE_TRANSACTION",run(c).status()); } finally { TransactionSynchronizationManager.clear(); }
        assertEquals(0,calls.get());
        assertThrows(SecurityException.class,()->c.generate(AiConnection.Feature.CHATBOT,null,"role","x",()->{},CONTRACT));
        assertThrows(SecurityException.class,()->c.generate(AiConnection.Feature.CHATBOT,"actor","role","x",()->{},node->{throw new SecurityException("denied");}));
        assertEquals(1,calls.get(),"Security failure must not invoke the second provider");
    }
    @Test void revocationBeforeProviderSwitchPropagatesInsteadOfBecomingAFallback() {
        ollama(); AtomicInteger checks=new AtomicInteger();
        var c=client((r,m)->new AiConnection.WireResponse(503,""));
        assertThrows(SecurityException.class,()->c.generate(AiConnection.Feature.SUBMISSION_REVIEW,"actor","scope","input",
            ()->{checks.incrementAndGet();throw new SecurityException("revoked");},CONTRACT));
        assertEquals(1,calls.get());assertEquals(1,checks.get());
        assertEquals(1,usage.recent().size());assertEquals("gemini",usage.recent().getFirst().provider());
    }
    @Test void reauthorizationTimeAlsoUsesTheOriginalChainDeadline() {
        ollama();var c=client((r,m)->new AiConnection.WireResponse(503,""));
        var result=c.generate(AiConnection.Feature.SUBMISSION_REVIEW,"actor","scope","input",()->nanos.addAndGet(21_000_000_000L),CONTRACT);
        assertEquals("DEADLINE",result.status());assertEquals(1,calls.get());
    }
    @Test void usageDebtCannotOverflowAndBypassBudget() {
        var c=client((r,m)->new AiConnection.WireResponse(200,gemini("{\"comment\":\"ok\"}",true).body().replace("\"totalTokenCount\":48","\"totalTokenCount\":9223372036854775807")));
        assertTrue(run(c).generated());
        assertEquals("QUOTA",c.generate(AiConnection.Feature.CHATBOT,"other","role","different",()->{},CONTRACT).status());assertEquals(1,calls.get());
    }
    @Test void telemetryContainsNoPromptActorOrCredential() {
        var c=client((r,m)->gemini("{\"comment\":\"ok\"}",false));
        c.generate(AiConnection.Feature.CHATBOT,"private-actor-sentinel","private-resource-sentinel","private-prompt-sentinel",()->{},CONTRACT);
        String events=usage.recent().toString()+metrics.getMeters().toString();
        for(String secret:List.of("private-actor-sentinel","private-resource-sentinel","private-prompt-sentinel","synthetic-not-a-key"))assertFalse(events.contains(secret));
    }
    @Test void sixConcurrentRequestsCompleteAndSeventhGetsImmediateGuidanceWithoutAQueue() throws Exception {
        CountDownLatch entered=new CountDownLatch(6), finish=new CountDownLatch(1);
        AtomicInteger active=new AtomicInteger(),peak=new AtomicInteger();
        var c=client((r,m)->{int n=active.incrementAndGet();peak.accumulateAndGet(n,Math::max);entered.countDown();
            try { if(!finish.await(3,TimeUnit.SECONDS))throw new AssertionError("test latch"); return gemini("{\"comment\":\"ok\"}",true); }
            finally {active.decrementAndGet();}});
        long started=System.nanoTime();
        try(var pool=Executors.newFixedThreadPool(6)) {
            List<Future<AiConnection.Result>> results=new ArrayList<>();
            for(int i=0;i<6;i++){int actor=i;results.add(pool.submit(()->c.generate(AiConnection.Feature.values()[actor%4],"actor"+actor,"scope","input"+actor,()->{},CONTRACT)));}
            try {
                assertTrue(entered.await(3,TimeUnit.SECONDS));
                assertEquals("BUSY",c.generate(AiConnection.Feature.CHATBOT,"seventh","scope","seventh",()->{},CONTRACT).status());
                assertEquals(6,calls.get());
            } finally { finish.countDown(); }
            for(var result:results)assertTrue(result.get(3,TimeUnit.SECONDS).generated());
        }
        long elapsed=TimeUnit.NANOSECONDS.toMillis(System.nanoTime()-started);
        assertEquals(6,peak.get()); assertTrue(elapsed<30000);
        System.out.printf("G2A_SIX_CONCURRENT requests=6 success=6 peak=%d elapsedMs=%d seventh=BUSY realApiCalls=0%n",peak.get(),elapsed);
    }
    private static byte[] readBody(HttpRequest r) {
        ByteArrayOutput subscriber=new ByteArrayOutput();r.bodyPublisher().orElseThrow().subscribe(subscriber);return subscriber.bytes();
    }
    private static String readBodyString(HttpRequest r){return new String(readBody(r),StandardCharsets.UTF_8);}
    private static final class ByteArrayOutput implements Flow.Subscriber<java.nio.ByteBuffer> {
        final java.io.ByteArrayOutputStream out=new java.io.ByteArrayOutputStream();
        public void onSubscribe(Flow.Subscription s){s.request(Long.MAX_VALUE);}
        public void onNext(java.nio.ByteBuffer b){byte[] bytes=new byte[b.remaining()];b.get(bytes);out.writeBytes(bytes);}
        public void onError(Throwable t){throw new AssertionError(t);} public void onComplete(){}
        byte[] bytes(){return out.toByteArray();}
    }
}
