package vn.utbridora.auth.g6a1;

import java.io.*;
import java.net.http.*;
import java.nio.file.*;
import java.sql.*;
import java.time.*;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.*;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.context.annotation.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import vn.utbridora.auth.UtBridoraApplication;
import vn.utbridora.auth.ai.*;
import static vn.utbridora.auth.operations.WorkflowValues.*;

/** Test executable around the real application; never included in the production JAR. */
public final class G6a1FixtureApplication {
    public static final String PASSWORD="Synthetic-G6a1-Test-password-123";
    public static final String CONTROL="G6A1-SYNTHETIC-CONTROL";
    public static final MutableClock CLOCK=new MutableClock();
    public static final FakeWire WIRE=new FakeWire();
    static final AtomicInteger MAIL=new AtomicInteger();
    static final String INSTANCE=UUID.randomUUID().toString();
    static volatile ConfigurableApplicationContext context;

    public static void main(String[] args)throws Exception {
        if(!Boolean.getBoolean("g6a1.fixture")||args.length!=0)throw new IllegalStateException("Explicit fixture launch required");
        String url=System.getProperty("g6a1.jdbc",""),expected=System.getProperty("g6a1.server-uuid","");
        if(!url.matches("jdbc:mysql://(127\\.0\\.0\\.1:34087|utb-g6a1-mysql-20261223-r1:3306)/utbridora(\\?.*)?")||expected.isBlank())
            throw new IllegalStateException("Wrong isolated target");
        Class.forName("com.mysql.cj.jdbc.Driver");
        try(var c=DriverManager.getConnection(url,"root","G6a1-synthetic-only-20261223");
            var s=c.createStatement();var row=s.executeQuery("SELECT @@server_uuid,DATABASE()")){
            if(!row.next()||!expected.equals(row.getString(1))||!"utbridora".equals(row.getString(2)))
                throw new IllegalStateException("Database identity mismatch");
        }
        CLOCK.now=Instant.parse(System.getProperty("g6a1.now",Instant.now().toString()));
        var props=new LinkedHashMap<String,String>(Map.ofEntries(
            Map.entry("spring.datasource.url",url),Map.entry("spring.datasource.username","root"),
            Map.entry("spring.datasource.password","G6a1-synthetic-only-20261223"),
            Map.entry("spring.profiles.active","local,g6a1-fixture"),Map.entry("spring.config.import",""),
            Map.entry("spring.main.allow-bean-definition-overriding","true"),
            Map.entry("server.address","0.0.0.0"),Map.entry("server.port","8080"),
            Map.entry("server.servlet.session.cookie.secure","false"),
            Map.entry("app.demo.local.enabled",System.getProperty("g6a1.seed","false")),
            Map.entry("DEMO_PASSWORD",PASSWORD),Map.entry("app.bootstrap.admin.email","admin@example.test"),
            Map.entry("app.bootstrap.admin.password","Synthetic-G6a1-Admin-password-456"),
            Map.entry("app.ai.external-llm-enabled","false"),Map.entry("app.ai.connection.ollama-enabled","false"),
            Map.entry("app.notification-center.enabled","true"),
            Map.entry("app.notification-center.worker-enabled",System.getProperty("g6a1.worker","false")),
            Map.entry("app.notification-center.mail-enabled","false"),
            Map.entry("app.t5.placement-delivery.enabled","true"),
            Map.entry("app.partner-directory.enabled","true"),
            Map.entry("app.collaboration.enabled","true"),
            Map.entry("app.screening.enabled","true"),
            Map.entry("app.freelance.enabled","true"),
            Map.entry("app.freelance.worker-enabled","false"),
            Map.entry("app.screening.worker-enabled","false"),
            Map.entry("app.onboarding.mail.worker-enabled","false"),
            Map.entry("app.onboarding.activation-events-enabled","false"),
            Map.entry("app.workspace-mail.worker-enabled","false"),
            Map.entry("app.files.scan.enabled","false"),
            Map.entry("app.meetings.enabled",System.getProperty("g6a1.meetings","false")),
            Map.entry("app.meetings.media-enabled",System.getProperty("g6a1.meetings","false")),
            Map.entry("app.meetings.worker-enabled",System.getProperty("g6a1.meetings","false")),
            Map.entry("app.meetings.credential-key","AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA="),
            Map.entry("app.files.storage-root","/receipts/isolated-files"),
            Map.entry("spring.mail.host","127.0.0.1"),Map.entry("spring.mail.port","9"),
            Map.entry("logging.level.org.springframework.jdbc","WARN")
        ));
        if(System.getProperty("g6a1.now")!=null)
            props.put("spring.datasource.hikari.connection-init-sql","SET timestamp="+CLOCK.instant().getEpochSecond());
        var app=new SpringApplication(UtBridoraApplication.class,FixtureBeans.class);
        context=app.run(props.entrySet().stream().map(e->"--"+e.getKey()+"="+e.getValue()).toArray(String[]::new));
        Files.writeString(Path.of("/receipts/fixture-start-"+INSTANCE+".json"),
            JSON.writeValueAsString(Map.of("instance",INSTANCE,"ready",true,"clock",CLOCK.instant().toString(),
                "os",System.getProperty("os.name"),"source",System.getProperty("g6a1.source",""))));
    }

    public static final class MutableClock extends Clock {
        volatile Instant now=Instant.now();
        public ZoneId getZone(){return ZoneOffset.UTC;}
        public Clock withZone(ZoneId zone){return Clock.fixed(now,zone);}
        public Instant instant(){return now;}
    }

    public static final class FakeWire implements AiConnection.Transport {
        volatile String mode="HTTP503";
        volatile CountDownLatch gate=new CountDownLatch(0);
        final AtomicInteger calls=new AtomicInteger(),active=new AtomicInteger(),peak=new AtomicInteger(),transactionViolations=new AtomicInteger();
        public AiConnection.WireResponse exchange(HttpRequest request,int limit)throws IOException,InterruptedException {
            calls.incrementAndGet();
            if(org.springframework.transaction.support.TransactionSynchronizationManager.isActualTransactionActive())transactionViolations.incrementAndGet();
            peak.accumulateAndGet(active.incrementAndGet(),Math::max);
            try{
                if(mode.equals("BLOCK")&&!gate.await(18,TimeUnit.SECONDS))throw new HttpTimeoutException("Synthetic timeout");
                if(mode.equals("TIMEOUT"))throw new HttpTimeoutException("Synthetic timeout");
                if(mode.equals("HTTP429"))return new AiConnection.WireResponse(429,"{}");
                boolean gemini=request.uri().getHost().contains("googleapis.com");
                if(mode.equals("HTTP503")||mode.equals("GEMINI_FAIL_OLLAMA_OK")&&gemini)return new AiConnection.WireResponse(503,"{}");
                if(mode.equals("MALFORMED"))return new AiConnection.WireResponse(200,"not-json");
                String content="{\"style\":\"STRUCTURED\"}";
                Map<String,Object> envelope;
                if(gemini){
                    var part=Map.of("text",content);
                    var candidate=Map.of("content",Map.of("parts",List.of(part)));
                    envelope=Map.of("candidates",List.of(candidate),"usageMetadata",
                        Map.of("promptTokenCount",12,"candidatesTokenCount",5,"totalTokenCount",17));
                }else envelope=Map.of("message",Map.of("content",content),"prompt_eval_count",12,"eval_count",5);
                return new AiConnection.WireResponse(200,JSON.writeValueAsString(envelope));
            }finally{active.decrementAndGet();}
        }
    }

    @TestConfiguration(proxyBeanMethods=false) @Profile("g6a1-fixture")
    public static class FixtureBeans {
        @Bean(name={"onboardingClock","placementClock","submissionClock","week3Clock","internshipOperationsClock"})
        MutableClock fixtureClock(){return CLOCK;}
        @Bean(name="aiConnection") @Primary
        AiConnection fakeConnection(AiConnectionSettings settings,AiUsage usage){return new AiConnection(settings,WIRE,usage,CLOCK,System::nanoTime);}
        @Bean(name="liveKitMeetingProvider") @Primary
        vn.utbridora.auth.meetings.MeetingProvider fakeMeetingProvider(){return new FixtureMeetingProvider();}
        @Bean FixtureController g6a1Controller(JdbcTemplate jdbc){return new FixtureController(jdbc);}
        @Bean org.springframework.mail.javamail.JavaMailSender mailSender(){
            return new org.springframework.mail.javamail.JavaMailSenderImpl(){
                @Override protected void doSend(jakarta.mail.internet.MimeMessage[] messages,Object[] originals){MAIL.addAndGet(messages.length);}
            };
        }
    }

    /** Pure in-memory transport; the canonical meeting owners, jobs and state transitions still run. */
    static final class FixtureMeetingProvider implements vn.utbridora.auth.meetings.MeetingProvider {
        final Set<String> rooms=ConcurrentHashMap.newKeySet();
        public void create(String room){rooms.add(room);}
        public boolean absent(String room){return !rooms.contains(room);}
        public void remove(String room,String identity,long cutoffSeconds){}
        public void delete(String room){rooms.remove(room);}
        public String token(String room,String identity,Instant expiry){return "synthetic-fixture-token-"+UUID.randomUUID();}
        public String serverUrl(){return "wss://127.0.0.1:9";}
        public Event verify(String raw,String authorization){throw failure(401,"PROVIDER_SIGNATURE_INVALID");}
    }

    @org.springframework.boot.test.context.TestComponent
    @RestController @RequestMapping("/api/v1/screening/__g6a1")
    public static class FixtureController {
        final JdbcTemplate jdbc;
        FixtureController(JdbcTemplate jdbc){this.jdbc=jdbc;}
        void require(HttpServletRequest request,Authentication auth){
            if(auth==null||!CONTROL.equals(request.getHeader("X-G6A1-Control")))throw new IllegalStateException("Test control unavailable");
        }
        @GetMapping("/meta")
        public Object meta(HttpServletRequest request,Authentication auth){
            require(request,auth);
            var result=new LinkedHashMap<String,Object>(Map.of("instance",INSTANCE,"clock",CLOCK.instant().toString(),"source",System.getProperty("g6a1.source",""),
                "connections",context==null?0:context.getBeansOfType(AiConnection.class).size(),"providerCalls",WIRE.calls.get(),
                "providerActive",WIRE.active.get(),"providerPeak",WIRE.peak.get(),"transactionViolations",WIRE.transactionViolations.get(),
                "flyway",jdbc.queryForObject("SELECT version FROM flyway_schema_history WHERE success=true ORDER BY installed_rank DESC LIMIT 1",String.class),"fakeMailAttempts",MAIL.get()));
            result.put("sqlClock",jdbc.queryForObject("SELECT DATE_FORMAT(UTC_TIMESTAMP(6),\'%Y-%m-%dT%H:%i:%s.%fZ\')",String.class));
            result.put("meetingProviderBeans",context==null?Set.of():context.getBeansOfType(vn.utbridora.auth.meetings.MeetingProvider.class).keySet());
            return result;
        }
        @PostMapping("/clock")
        public Object clock(HttpServletRequest request,Authentication auth,@RequestBody Map<String,String> in){
            require(request,auth);Instant value=Instant.parse(in.get("instant"));
            if(value.isBefore(Instant.parse("2026-12-01T00:00:00Z"))||value.isAfter(Instant.parse("2028-01-01T00:00:00Z")))throw new IllegalArgumentException();
            // A future phase must start a new JVM so every SQL connection receives the same test timestamp.
            if(!value.equals(CLOCK.instant()))throw failure(409,"RESTART_REQUIRED_FOR_CLOCK_PHASE");
            return Map.of("clock",value.toString());
        }
        @PostMapping("/provider")
        public Object provider(HttpServletRequest request,Authentication auth,@RequestBody Map<String,String> in){
            require(request,auth);String mode=in.get("mode");
            if(!Set.of("HTTP503","HTTP429","TIMEOUT","BLOCK","SUCCESS","MALFORMED","GEMINI_FAIL_OLLAMA_OK","RELEASE").contains(mode))throw new IllegalArgumentException();
            if(mode.equals("RELEASE"))WIRE.gate.countDown();
            else{WIRE.mode=mode;WIRE.gate=new CountDownLatch(mode.equals("BLOCK")?1:0);}
            return Map.of("mode",WIRE.mode,"calls",WIRE.calls.get());
        }
    }
}
