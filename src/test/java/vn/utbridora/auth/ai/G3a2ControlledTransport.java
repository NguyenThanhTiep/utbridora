package vn.utbridora.auth.ai;

import java.io.*;
import java.net.http.*;
import java.nio.*;
import java.nio.channels.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.time.*;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.Flow;
import org.springframework.mock.env.MockEnvironment;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Test-only hard ceiling across JVMs/resume; the production connection/transport/quota remain unchanged. */
public final class G3a2ControlledTransport implements AiConnection.Transport {
    static final JsonMapper JSON=JsonMapper.builder().build();
    final AiConnection.Transport delegate;final AiConnectionSettings settings;final Path output;final boolean live;
    public static volatile String scenario;
    public static volatile Integer lastCall;
    public G3a2ControlledTransport(AiConnection.Transport delegate,AiConnectionSettings settings,Path output){this.delegate=delegate;this.settings=settings;this.output=output;live=Boolean.getBoolean("g3a2l.live.enabled");}
    public static AiConnectionSettings settings(Path output)throws IOException{
        var e=new MockEnvironment();
        if(Boolean.getBoolean("g3a2l.live.enabled")){
            var runtime=JSON.readTree(Files.readString(output.resolve("RUNTIME_BEFORE.json")));
            String source=null;for(var f:runtime.path("ai").path("privateFiles"))if(f.path("target").asString().endsWith("/ai-planner.private.properties"))source=f.path("source").asString();
            if(source==null)throw new IOException("NO_AUTHORIZED_CONFIG_IMPORT");
            var p=new Properties();try(var r=Files.newBufferedReader(Path.of(source),StandardCharsets.UTF_8)){p.load(r);}
            for(String k:p.stringPropertyNames())if(k.startsWith("app.ai."))e.withProperty(k,p.getProperty(k));
            if(!"gemini".equals(e.getProperty("app.ai.task-planner.provider"))||e.getProperty("app.ai.connection.ollama-enabled",Boolean.class,false))throw new IOException("PROVIDER_SCOPE_MISMATCH");
        }else{
            e.withProperty("app.ai.external-llm-enabled","true").withProperty("app.ai.task-planner.provider","gemini")
             .withProperty("app.ai.task-planner.gemini-model","mock-fixture").withProperty("app.ai.task-planner.gemini-api-key","synthetic-only")
             .withProperty("app.ai.connection.project-rpm","6").withProperty("app.ai.connection.project-rpd","60")
             .withProperty("app.ai.connection.model-rpm","6").withProperty("app.ai.connection.model-rpd","60")
             .withProperty("app.ai.connection.project-token-units-per-minute","120000").withProperty("app.ai.connection.model-token-units-per-minute","120000");
        }
        if(Boolean.getBoolean("g6a1.fake.ollama")){
            if(!Boolean.getBoolean("g6a1.mysql.enabled")||Boolean.getBoolean("g3a2l.live.enabled"))throw new IOException("Owned fake-only failover profile required");
            // Existing unit-fixture synthetic budget3000ms; no real model latency claim or timeout increase.
            e.withProperty("app.ai.connection.ollama-enabled","true").withProperty("app.ai.connection.ollama-measured-ms","3000")
             .withProperty("app.ai.task-planner.ollama-model","mock-fixture").withProperty("app.ai.task-planner.ollama-base-url","http://127.0.0.1:9");
        }
        return new AiConnectionSettings(e);
    }
    @Override public AiConnection.WireResponse exchange(HttpRequest request,int max)throws IOException,InterruptedException{
        if(!live)return delegate.exchange(request,max);
        if(scenario==null||!request.method().equals("POST")||!request.uri().getScheme().equals("https")||!request.uri().getHost().equals("generativelanguage.googleapis.com")||!request.uri().getPath().equals("/v1beta/models/"+settings.geminiModel+":generateContent"))throw new IOException("OUTBOUND_NOT_PLANNED");
        String payload=body(request),prompt=JSON.readTree(payload).path("contents").get(0).path("parts").get(0).path("text").asString();
        if(prompt.matches("(?s).*[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}.*")||prompt.contains("@")||!prompt.contains("mô phỏng"))throw new IOException("SYNTHETIC_INPUT_REQUIRED");
        final String planned; synchronized(G3a2ControlledTransport.class){planned=scenario;scenario=null;}
        if(planned==null)throw new IOException("OUTBOUND_NOT_PLANNED");
        try(var channel=FileChannel.open(output.resolve("GEMINI_CALL_LEDGER.lock"),StandardOpenOption.CREATE,StandardOpenOption.WRITE);var lock=channel.tryLock()){
            if(lock==null)throw new IOException("CONTROLLED_CALL_BUSY");
            int used=0;for(int n=1;n<=5;n++)if(Files.exists(reservation(n)))used=n;
            var ledger=JSON.readTree(Files.readString(output.resolve("GEMINI_CALL_LEDGER.json")));used=Math.max(used,ledger.path("reserved").asInt());
            if(used>=5)throw new IOException("HARD_CALL_LIMIT");int n=used+1;lastCall=n;
            var r=new LinkedHashMap<String,Object>();r.put("sequence",n);r.put("reservedAt",Instant.now().toString());r.put("case",planned);r.put("purpose","AI-01 existing HTTP/service/connection contract with synthetic input");r.put("provider","gemini");r.put("model",settings.geminiModel);r.put("status","RESERVED");r.put("promptUtf8Bytes",prompt.getBytes(StandardCharsets.UTF_8).length);r.put("reservedTokenUnits",(long)prompt.getBytes(StandardCharsets.UTF_8).length+settings.maxOutputTokens);r.put("inputTokens",null);r.put("outputTokens",null);r.put("totalTokens",null);r.put("remaining",5-n);
            durable(reservation(n),r,true);ledger();long start=System.nanoTime();
            try{
                var wire=delegate.exchange(request,max);r.put("status","PROVIDER_RESPONDED");r.put("httpStatus",wire.status());r.put("latencyMs",(System.nanoTime()-start)/1_000_000);
                try{var node=JSON.readTree(wire.body());var usage=node.path("usageMetadata");for(var key:Map.of("promptTokenCount","inputTokens","candidatesTokenCount","outputTokens","totalTokenCount","totalTokens").entrySet()){var v=usage.path(key.getKey());if(v.isIntegralNumber()&&v.canConvertToLong()&&v.asLong()>=0)r.put(key.getValue(),v.asLong());}
                    r.put("candidateCount",node.path("candidates").size());var c=node.path("candidates").path(0);String finish=c.path("finishReason").asString();r.put("finishReason",Set.of("STOP","MAX_TOKENS","SAFETY","RECITATION","OTHER","MALFORMED_FUNCTION_CALL").contains(finish)?finish:"OTHER_OR_MISSING");
                    var parts=c.path("content").path("parts");r.put("partCount",parts.size());String text=parts.path(0).path("text").asString();r.put("modelTextLength",text.length());
                    try{var content=JSON.readTree(text.trim().replaceFirst("^```[a-zA-Z]*\\s*","").replaceFirst("\\s*```$",""));var fields=new LinkedHashMap<String,Object>();for(String name:List.of("title","description","position","candidateRequirements","workContent","phrasing"))if(content.has(name)){var v=content.path(name);fields.put(name,Map.of("type",v.isString()?"STRING":v.isObject()?"OBJECT":v.isNull()?"NULL":"OTHER","length",v.isString()?v.asString().length():v.size(),"verbatimInPrompt",v.isString()&&prompt.substring(prompt.indexOf("DATA:\n")+6).contains(v.asString())));}r.put("publicFieldDiagnostics",fields);r.put("modelJsonObject",content.isObject());}
                    catch(RuntimeException invalid){r.put("modelJsonObject",false);r.put("parseReason","MODEL_JSON_INVALID");}
                }catch(RuntimeException invalid){r.put("parseReason","ENVELOPE_JSON_INVALID");}
                durable(reservation(n),r,false);ledger();return wire;
            }catch(IOException|InterruptedException ex){r.put("status",ex instanceof HttpTimeoutException?"TIMEOUT":"TRANSPORT_ERROR");r.put("latencyMs",(System.nanoTime()-start)/1_000_000);durable(reservation(n),r,false);ledger();throw ex;}
        }
    }
    Path reservation(int n){return output.resolve(String.format("GEMINI_RESERVATION_%02d.json",n));}
    void durable(Path file,Object value,boolean create)throws IOException{byte[] bytes=JSON.writeValueAsString(value).getBytes(StandardCharsets.UTF_8);try(var c=FileChannel.open(file,StandardOpenOption.WRITE,create?StandardOpenOption.CREATE_NEW:StandardOpenOption.TRUNCATE_EXISTING)){var b=ByteBuffer.wrap(bytes);while(b.hasRemaining())c.write(b);c.force(true);}}
    void ledger()throws IOException{var calls=new ArrayList<Object>();int used=0;for(int n=1;n<=5;n++)if(Files.exists(reservation(n))){used=n;try{calls.add(JSON.readTree(Files.readString(reservation(n))));}catch(RuntimeException invalid){calls.add(Map.of("sequence",n,"status","UNKNOWN_RESERVED_COUNTS_AS_USED"));}}var l=Map.of("phase","G3A.2-L","maximumOutboundRequests",5,"reserved",used,"remaining",5-used,"calls",calls,"rule","Fsync permanent reservation BEFORE outbound; missing/unknown result counts as used. No metadata calls/retries/Ollama.");durable(output.resolve("GEMINI_CALL_LEDGER.json"),l,false);}
    public void complete(String mode,String status,String validationReason)throws IOException{if(!live||lastCall==null)return;try(var c=FileChannel.open(output.resolve("GEMINI_CALL_LEDGER.lock"),StandardOpenOption.WRITE);var lock=c.lock()){var r=JSON.readValue(Files.readString(reservation(lastCall)),LinkedHashMap.class);r.put("resultMode",mode);r.put("resultStatus",status);r.put("accepted",mode.equals("gemini"));r.put("fallback",mode.equals("local-java"));r.put("validationReason",validationReason);r.put("completedAt",Instant.now().toString());durable(reservation(lastCall),r,false);ledger();}}
    static String body(HttpRequest request)throws IOException,InterruptedException{var result=new CompletableFuture<String>();var bytes=new ByteArrayOutputStream();request.bodyPublisher().orElseThrow().subscribe(new Flow.Subscriber<ByteBuffer>(){public void onSubscribe(Flow.Subscription s){s.request(Long.MAX_VALUE);}public void onNext(ByteBuffer b){byte[] a=new byte[b.remaining()];b.get(a);bytes.writeBytes(a);}public void onError(Throwable t){result.completeExceptionally(t);}public void onComplete(){result.complete(bytes.toString(StandardCharsets.UTF_8));}});try{return result.get(2,TimeUnit.SECONDS);}catch(ExecutionException|TimeoutException e){throw new IOException("REQUEST_BODY_UNAVAILABLE");}}
}
