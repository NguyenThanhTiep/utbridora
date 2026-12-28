package vn.utbridora.auth.partner;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import java.net.URI;
import java.net.http.*;
import java.time.Duration;
import java.util.*;

// Isolated proposal: internal transport only. No Spring registration or public route.
final class AssistantV02Adapter {
    record Scope(String userId, String organizationId, String sessionId, UUID conversationId, long securityVersion) {
        Scope { Objects.requireNonNull(userId); Objects.requireNonNull(organizationId); Objects.requireNonNull(sessionId); Objects.requireNonNull(conversationId); }
    }
    record Grant(String documentId, String version) {
        Grant { if (documentId==null || documentId.isBlank() || version==null || version.isBlank()) throw new IllegalArgumentException("invalid grant"); }
        Map<String,String> wire(){return Map.of("document_id",documentId,"version",version);}
    }
    // Must be supplied by Java T1/authorization owner after review. Never deserialize from Chat.
    interface GrantProvider { Collection<Grant> current(Scope authenticatedScope); }
    interface Transport { WireResponse post(String body) throws Exception; }
    record WireResponse(int code,String body){}
    record Source(String documentId,String version,Integer page,String section){}
    record Evidence(String id,String text,Source source){}
    record PortalAnswer(String reply,String mode,String intent,double confidence,List<Object> actions,
        List<String> suggestions,List<String> alternatives,String contractVersion,String modelMode,
        String status,List<Source> sources,List<Evidence> evidence) {}
    static final class Denied extends RuntimeException {
        final int http; final String code;
        Denied(int http,String code){super(code);this.http=http;this.code=code;}
    }
    private static final String NO_EVIDENCE="MODEL MOCK — Không đủ dữ kiện đã được kiểm chứng để trả lời câu hỏi.";
    private static final Set<String> RESPONSE_FIELDS=Set.of("request_id","contract_version","model_mode","model_version",
        "status","intent","answer","sources","evidence","draft","error","missing_fields","requires_confirmation");
    private final ObjectMapper json=new ObjectMapper();
    private final GrantProvider grants; private final Transport transport;
    AssistantV02Adapter(GrantProvider grants,Transport transport){this.grants=Objects.requireNonNull(grants);this.transport=Objects.requireNonNull(transport);}
    static Transport loopback(int port,String token) { return loopback(port,token,Duration.ofSeconds(20)); }
    static Transport loopback(int port,String token,Duration timeout) {
        if(port<1024 || port>65535 || token==null || token.isBlank() || timeout==null || timeout.isZero() || timeout.isNegative() || timeout.compareTo(Duration.ofSeconds(60))>0)throw new IllegalArgumentException("local configuration");
        HttpClient client=HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(3)).followRedirects(HttpClient.Redirect.NEVER).build();
        URI endpoint=URI.create("http://127.0.0.1:"+port+"/internal/v1/chat");
        return body -> {
            var request=HttpRequest.newBuilder(endpoint).timeout(timeout).header("Content-Type","application/json").header("X-AI-Token",token).POST(HttpRequest.BodyPublishers.ofString(body)).build();
            var reply=client.send(request,HttpResponse.BodyHandlers.ofString());
            return new WireResponse(reply.statusCode(),reply.body());
        };
    }
    private Set<Grant> snapshot(Scope scope) {
        Collection<Grant> raw=grants.current(scope);
        if(raw==null || raw.isEmpty())throw new Denied(403,"ASSISTANT_SCOPE_REVOKED");
        var set=new LinkedHashSet<Grant>(); var versions=new HashMap<String,String>();
        for(var g:raw) {
            if(g==null || (versions.putIfAbsent(g.documentId(),g.version())!=null && !versions.get(g.documentId()).equals(g.version())))throw new Denied(409,"ASSISTANT_FIXTURE_CONTEXT_CHANGED");
            set.add(g);
        }
        return Set.copyOf(set);
    }
    PortalAnswer ask(Scope scope,String message,String currentScreen) {
        if(message==null || message.isBlank() || message.length()>800 || (currentScreen!=null && currentScreen.length()>100))throw new Denied(422,"ASSISTANT_FIXTURE_INVALID");
        Set<Grant> allowed=snapshot(scope);
        String request=UUID.randomUUID().toString();
        var ordered=allowed.stream().sorted(Comparator.comparing(Grant::documentId)).toList();
        var payload=Map.of("contract_version","0.2","request_id",request,"conversation_id",scope.conversationId().toString(),"message",message,
            "locale","vi-VN","context",Map.of("current_screen",Objects.requireNonNullElse(currentScreen,"draft"),"document_ids",ordered.stream().map(Grant::documentId).toList(),
            "document_grants",ordered.stream().map(Grant::wire).toList(),"allowed_operations",List.of()),"history",List.of());
        WireResponse wire;
        try {wire=transport.post(json.writeValueAsString(payload));}
        catch(HttpTimeoutException e){throw new Denied(504,"ASSISTANT_FIXTURE_TIMEOUT");}
        catch(InterruptedException e){Thread.currentThread().interrupt();throw new Denied(503,"ASSISTANT_FIXTURE_UNAVAILABLE");}
        catch(Exception e){throw new Denied(503,"ASSISTANT_FIXTURE_UNAVAILABLE");}
        if(!snapshot(scope).equals(allowed))throw new Denied(409,"ASSISTANT_FIXTURE_CONTEXT_CHANGED");
        if(wire.code()==403)throw new Denied(403,"ASSISTANT_SCOPE_REVOKED");
        if(wire.code()==409)throw new Denied(409,"ASSISTANT_FIXTURE_CONTEXT_CHANGED");
        if(wire.code()==503)throw new Denied(503,"ASSISTANT_FIXTURE_UNAVAILABLE");
        if(wire.code()==504)throw new Denied(504,"ASSISTANT_FIXTURE_TIMEOUT");
        if(wire.code()!=200)throw invalid();
        try{
            JsonNode node=json.readTree(wire.body());
            if(!node.isObject()||node.size()!=RESPONSE_FIELDS.size()||!RESPONSE_FIELDS.stream().allMatch(node::has)||!node.path("request_id").isTextual()||!node.path("contract_version").isTextual()||!node.path("model_mode").isTextual()||!node.path("model_version").isTextual()||!node.path("status").isTextual()||!node.path("intent").isTextual()||!node.path("missing_fields").isArray()||!node.path("missing_fields").isEmpty()||!"0.2".equals(node.path("contract_version").asText())||!"MOCK".equals(node.path("model_mode").asText())||
                !"mock-v0.2".equals(node.path("model_version").asText())||!request.equals(node.path("request_id").asText())||
                !"document_qa".equals(node.path("intent").asText())||!node.path("draft").isNull()||!node.path("error").isNull()||
                 !node.path("requires_confirmation").isBoolean()||node.path("requires_confirmation").asBoolean())throw invalid();
            JsonNode answer=node.path("answer");
            if(!answer.isTextual()||answer.asText().isBlank()||answer.asText().length()>1800)throw invalid();
            JsonNode a=node.path("sources"), b=node.path("evidence");
            if(!a.isArray()||!b.isArray()||a.size()!=b.size()||a.size()>3)throw invalid();
            String status=node.path("status").asText();
            if("insufficient_context".equals(status)){
                if(!a.isEmpty())throw invalid();
                return portal(NO_EVIDENCE,status,List.of(),List.of());
            }
            if(!"ok".equals(status)||a.isEmpty())throw invalid();
            var sources=new ArrayList<Source>(); var evidence=new ArrayList<Evidence>(); var ids=new HashSet<String>();
            for(int i=0;i<a.size();i++){
                Source s=source(a.get(i),allowed,false), e=source(b.get(i),allowed,true);
                String id=b.get(i).path("id").asText(), text=b.get(i).path("text").asText();
                if(!b.get(i).path("id").isTextual()||!b.get(i).path("text").isTextual()||!s.equals(e)||id.isBlank()||!ids.add(id)||text.isBlank()||text.length()>6000)throw invalid();
                sources.add(s); evidence.add(new Evidence(id,text,s));
            }
            String expected="[MODEL MOCK | EMBEDDING MOCK | LOCAL DRAFT 0.2]\n"+String.join("\n",evidence.stream().map(Evidence::text).toList());
            if(!expected.equals(answer.asText()))throw invalid();
            // MOCK returns evidence excerpts, not a trusted generated factual assertion.
            return portal("MODEL MOCK — đã tìm thấy "+sources.size()+" nguồn phù hợp; chưa sinh câu trả lời bằng model thật.",status,List.copyOf(sources),List.copyOf(evidence));
        }catch(Denied e){throw e;}catch(Exception e){throw invalid();}
    }
    private Source source(JsonNode n,Set<Grant> allowed,boolean evidence){
        if(!n.isObject()||n.size()!=(evidence?5:3)||!n.path("document_id").isTextual()||!n.path("version").isTextual())throw invalid();
        String id=n.path("document_id").asText(), version=n.path("version").asText();
        if(id.isBlank()||version.isBlank()||!allowed.contains(new Grant(id,version)))throw invalid();
        boolean page=n.has("page"), section=n.has("section");
        if(page==section)throw invalid();
        if(page){
            JsonNode p=n.get("page");
            if(!p.isIntegralNumber()||!p.canConvertToInt()||p.asInt()<1)throw invalid();
            return new Source(id,version,p.asInt(),null);
        }
        if(!n.get("section").isTextual()||n.get("section").asText().isBlank())throw invalid();
        return new Source(id,version,null,n.get("section").asText());
    }
    private PortalAnswer portal(String reply,String status,List<Source>s,List<Evidence>e){
        return new PortalAnswer(reply,"mock","document_qa",0,List.of(),List.of(),List.of(),"0.2","MOCK",status,s,e);
    }
    private static Denied invalid(){return new Denied(502,"ASSISTANT_FIXTURE_INVALID");}
}
