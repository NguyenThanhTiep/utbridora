package vn.utbridora.auth.partner;

import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.*;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.*;
import tools.jackson.databind.ObjectMapper;
import static org.junit.jupiter.api.Assertions.*;

class AssistantV02DeadlineQaTest {
    static final ObjectMapper J=new ObjectMapper();
    static final AssistantV02Adapter.Scope S=new AssistantV02Adapter.Scope("fixture-user","aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","fixture-session",UUID.randomUUID(),3);
    static final AssistantV02Adapter.Grant PDF=new AssistantV02Adapter.Grant("TRIAL-PDF","1");
    // Explicit QA-only scale, no production timers changed. Mock model .6s, Python .7s, Java 1s, optional Portal 1.1s.
    static final Duration MODEL=Duration.ofMillis(600), PYTHON=Duration.ofMillis(700), JAVA=Duration.ofSeconds(1), PORTAL=Duration.ofMillis(1100);
    final AtomicInteger calls=new AtomicInteger();
    final AtomicBoolean busy=new AtomicBoolean(),ready=new AtomicBoolean(true);
    final AtomicReference<String> mode=new AtomicReference<>("normal");
    final AtomicReference<Throwable> error=new AtomicReference<>();
    HttpServer server;
    ExecutorService pool;
    @BeforeEach void start() throws Exception {
        server=HttpServer.create(new InetSocketAddress("127.0.0.1",0),0);pool=Executors.newVirtualThreadPerTaskExecutor();server.setExecutor(pool);
        server.createContext("/internal/v1/chat",ex->{
            try {
                calls.incrementAndGet();
                var req=J.readTree(new String(ex.getRequestBody().readAllBytes(),StandardCharsets.UTF_8));
                assertTrue(req.path("history").isEmpty());assertEquals("0.2",req.path("contract_version").asText());
                int status=200;
                if(!ready.get()||busy.get())status=503;
                else if(mode.get().equals("slow-model")){busy.set(true);Thread.sleep(MODEL);status=504;}
                else if(mode.get().equals("late-python")){Thread.sleep(PORTAL.plusMillis(200));}
                var body=status==200?AssistantV02AdapterTest.response(req):Map.of("error","synthetic private body");
                byte[] data=J.writeValueAsBytes(body);
                ex.sendResponseHeaders(status,data.length);ex.getResponseBody().write(data);
            } catch(java.io.IOException ignored) {
                // Late fixture writes can hit closed socket after Java timeout.
            } catch(Throwable t){error.compareAndSet(null,t);}
            finally{ex.close();}
        });
        server.start();
    }
    @AfterEach void stop(){server.stop(0);pool.shutdownNow();assertNull(error.get());}
    AssistantV02Adapter adapter(Duration timeout){return new AssistantV02Adapter(s->List.of(PDF),AssistantV02Adapter.loopback(server.getAddress().getPort(),"fixture-local-token",timeout));}
    void denied(AssistantV02Adapter a,int status,String code){
        var ex=assertThrows(AssistantV02Adapter.Denied.class,()->a.ask(S,"fixture question","screen"));
        assertEquals(status,ex.http);assertEquals(code,ex.code);assertFalse(ex.getMessage().contains("private body"));
    }
    @Test void true503NotReadyNoRetry(){
        ready.set(false);denied(adapter(JAVA),503,"ASSISTANT_FIXTURE_UNAVAILABLE");assertEquals(1,calls.get());
    }
    @Test void true503BusyEvenReady(){
        busy.set(true);assertTrue(ready.get());denied(adapter(JAVA),503,"ASSISTANT_FIXTURE_UNAVAILABLE");assertEquals(1,calls.get());
    }
    @Test void true504ModelTimeoutThenBusyThenExplicitUnlockedRetry(){
        var a=adapter(JAVA);mode.set("slow-model");long start=System.nanoTime();
        denied(a,504,"ASSISTANT_FIXTURE_TIMEOUT");long millis=Duration.ofNanos(System.nanoTime()-start).toMillis();
        assertTrue(millis>=500,"scaled model delay");assertTrue(busy.get());assertEquals(1,calls.get());
        denied(a,503,"ASSISTANT_FIXTURE_UNAVAILABLE");assertEquals(2,calls.get());assertTrue(ready.get());
        busy.set(false);mode.set("normal");var result=a.ask(S,"fixture question","screen");
        assertEquals("ok",result.status());assertEquals(1,result.sources().size());assertEquals(3,calls.get());
        System.out.println("QA scaled server504 elapsed_ms="+millis+" busy503_then_manual_success=true");
    }
    @Test void javaOuterTimeoutLateReplyNeverReturned(){
        var a=adapter(JAVA);mode.set("late-python");long start=System.nanoTime();
        denied(a,504,"ASSISTANT_FIXTURE_TIMEOUT");long millis=Duration.ofNanos(System.nanoTime()-start).toMillis();
        assertTrue(millis>=850);assertEquals(1,calls.get());
        mode.set("normal");assertEquals("ok",a.ask(S,"fixture question","screen").status());assertEquals(2,calls.get());
        System.out.println("QA scaled java504 elapsed_ms="+millis+" manual_success=true");
    }
    @Test void explicit50SecondSandboxConfigAllowsRequestDefaultUnchanged(){
        new ApplicationContextRunner().withUserConfiguration(AssistantV02SandboxBridge.class)
          .withPropertyValues("spring.profiles.active=local-ai-sandbox","app.ai.external-llm-enabled=false",
            "app.ai.assistant.v02.enabled=true","app.ai.assistant.v02.port="+server.getAddress().getPort(),
            "app.ai.assistant.v02.token=fixture-local-token","app.ai.assistant.v02.timeout-seconds=50",
            "app.ai.assistant.v02.fixture.user=fixture-user","app.ai.assistant.v02.fixture.organization="+S.organizationId(),
            "app.ai.assistant.v02.fixture.security-version=3","app.ai.assistant.v02.fixture.grants=TRIAL-PDF@1")
          .run(c->{assertNull(c.getStartupFailure());var answer=c.getBean(AssistantV02SandboxBridge.class).answer(S,"fixture question","screen",()->true);
             assertEquals(1,answer.v02().sources().size());assertEquals(1,calls.get());});
        assertTrue(MODEL.compareTo(PYTHON)<0&&PYTHON.compareTo(JAVA)<0&&JAVA.compareTo(PORTAL)<0);
    }
}
