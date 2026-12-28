package vn.utbridora.auth.ai;

import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import org.springframework.mock.env.MockEnvironment;
import tools.jackson.databind.json.JsonMapper;
import vn.utbridora.auth.modules.internship.ai.AiTaskPlannerClient;
import vn.utbridora.auth.modules.internship.ai.TaskPlanAnonymizer;
import java.net.http.*;
import java.nio.ByteBuffer;
import java.nio.channels.FileChannel;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.time.*;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.Flow;

/** Opt-in one-attempt diagnosis. Normal tests never use a real transport. */
public final class Ai04Http400Probe {
    private static final JsonMapper JSON=JsonMapper.builder().build();
    static String safeMessage(String raw,String secret) {
        String s=raw==null?"":raw;
        if(secret!=null&&!secret.isBlank())s=s.replace(secret,"[REDACTED]");
        s=s.replaceAll("(?i)(?:Bearer\\s+|AIza)[A-Za-z0-9._~+/-]{8,}","[REDACTED]")
            .replaceAll("(?i)([?&](?:key|token|secret|password|api_key)=)[^&\\s]+","$1[REDACTED]")
            .replaceAll("[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}","[EMAIL]");
        return s.length()>1600?s.substring(0,1600):s;
    }
    static byte[] body(HttpRequest request) throws Exception {
        var done=new CompletableFuture<byte[]>();var bytes=new java.io.ByteArrayOutputStream();
        request.bodyPublisher().orElseThrow().subscribe(new Flow.Subscriber<ByteBuffer>() {
            public void onSubscribe(Flow.Subscription subscription){subscription.request(Long.MAX_VALUE);}
            public void onNext(ByteBuffer buffer){byte[] b=new byte[buffer.remaining()];buffer.get(b);bytes.writeBytes(b);}
            public void onError(Throwable error){done.completeExceptionally(error);}
            public void onComplete(){done.complete(bytes.toByteArray());}
        });return done.get(5,TimeUnit.SECONDS);
    }
    public static void main(String[] args) throws Exception {
        if(args.length!=3||!Set.of("dry-run","diagnose").contains(args[0]))throw new IllegalArgumentException("Expected dry-run or diagnose, properties path, receipt directory");
        boolean real=args[0].equals("diagnose");Path output=Path.of(args[2]);Files.createDirectories(output);
        var properties=new Properties();try(var reader=Files.newBufferedReader(Path.of(args[1]),StandardCharsets.UTF_8)){properties.load(reader);}
        var env=new MockEnvironment();properties.forEach((k,v)->env.withProperty(k.toString(),v.toString()));
        var settings=new AiConnectionSettings(env);
        if(!settings.geminiReady()||settings.ollamaEnabled||!settings.budgetConfigured())throw new IllegalStateException("Expected existing Gemini-only configured budget");
        if(real){var approval=JSON.readTree(Files.readString(output.resolve("APPROVED_REAL_DIAGNOSTIC.json")));if(!approval.path("approvedByUser").asBoolean()||approval.path("maxAttempts").asInt()!=1||!approval.path("model").asString().equals(settings.geminiModel))throw new SecurityException("Explicit one-call approval required");}
        var calls=new AtomicInteger();var usage=new AiUsage(new SimpleMeterRegistry());var observed=new LinkedHashMap<String,Object>();var transport=new BoundedAiHttpTransport();
        AiConnection.Transport guarded=(request,maxBytes)->{
            if(calls.incrementAndGet()!=1)throw new SecurityException("Second provider attempt forbidden");
            if(!request.uri().getHost().equals("generativelanguage.googleapis.com")||!request.uri().getScheme().equals("https")||!request.uri().getPath().equals("/v1beta/models/"+settings.geminiModel+":generateContent"))throw new SecurityException("Unexpected provider target");
            try{
                byte[] bytes=body(request);var root=JSON.readTree(bytes);String prompt=root.path("contents").path(0).path("parts").path(0).path("text").asString();String schema=JSON.writeValueAsString(root.path("generationConfig").path("responseJsonSchema"));
                Files.write(output.resolve((real?"REAL":"DRY")+"_REQUEST.synthetic.json"),bytes,StandardOpenOption.CREATE_NEW);
                observed.put("requestBytes",bytes.length);observed.put("promptBytes",prompt.getBytes(StandardCharsets.UTF_8).length);observed.put("schemaBytes",schema.getBytes(StandardCharsets.UTF_8).length);observed.put("maxOutputTokens",settings.maxOutputTokens);observed.put("upperInputBytePlusOutputUnits",prompt.getBytes(StandardCharsets.UTF_8).length+schema.getBytes(StandardCharsets.UTF_8).length+settings.maxOutputTokens);
                if(real){Path lock=output.resolve("REAL_DIAGNOSTIC_ATTEMPT.claimed");try(var channel=FileChannel.open(lock,StandardOpenOption.CREATE_NEW,StandardOpenOption.WRITE)){channel.write(StandardCharsets.UTF_8.encode("Claimed one attempt at "+Instant.now()));channel.force(true);}}
            }catch(java.io.IOException e){throw e;}catch(Exception e){throw new java.io.IOException("Synthetic request capture failed",e);}
            var wire=real?transport.exchange(request,maxBytes):new AiConnection.WireResponse(400,"{\"error\":{\"code\":400,\"status\":\"INVALID_ARGUMENT\",\"message\":\"SYNTHETIC_DIAGNOSTIC_HTTP_400\"}}");
            observed.put("wireHttp",wire.status());if(wire.status()>=400){try{var error=JSON.readTree(wire.body()).path("error");observed.put("upstreamErrorCode",error.path("code").asInt());String status=error.path("status").asString();observed.put("upstreamErrorStatus",status.matches("[A-Z_]{1,60}")?status:"UNKNOWN");observed.put("upstreamMessageRedacted",safeMessage(error.path("message").asString(),settings.apiKey));}catch(RuntimeException bad){observed.put("upstreamErrorStatus","UNPARSEABLE");}}
            return wire;
        };
        var connection=new AiConnection(settings,guarded,usage,Clock.systemUTC(),System::nanoTime);
        var first=new TaskPlanAnonymizer.StudentSlot("SV_1",UUID.randomUUID(),"Synthetic member 1",0,0,0);var second=new TaskPlanAnonymizer.StudentSlot("SV_2",UUID.randomUUID(),"Synthetic member 2",0,0,0);
        var input=new TaskPlanAnonymizer.SanitizedInput("Mục tiêu thực tập: Hiểu quy trình quan trắc, chuẩn bị bảng theo dõi và báo cáo có căn cứ.\nDự án hoặc yêu cầu công việc: Đọc quy trình, đo mẫu giả lập, ghi kết quả, đối chiếu sai số và viết báo cáo tổng hợp.",List.of(first,second),Map.of("SV_1",first,"SV_2",second),0);
        LocalDate today=LocalDate.now(ZoneId.of("Asia/Ho_Chi_Minh"));var result=new AiTaskPlannerClient(connection).generate("synthetic-diagnostic-actor",UUID.randomUUID().toString(),input,"BALANCED",today,today.plusDays(30),today.plusDays(2),()->{});
        observed.put("at",Instant.now().toString());observed.put("mode",args[0]);observed.put("model",settings.geminiModel);observed.put("providerAttempts",real?calls.get():0);observed.put("mockTransportCalls",real?0:calls.get());observed.put("resultMode",result.mode());observed.put("acceptedTasks",result.tasks().size());observed.put("events",usage.recent());observed.put("docker8080Modified",false);observed.put("databaseAccess",false);
        Files.writeString(output.resolve((real?"REAL":"DRY")+"_DIAGNOSTIC.json"),JSON.writeValueAsString(observed),StandardOpenOption.CREATE_NEW);
        System.out.println("AI04 diagnostic receipt saved; mode="+args[0]+" wire="+observed.get("wireHttp")+" providerAttempts="+(real?calls.get():0));
    }
}
