package vn.utbridora.auth.partner;

import org.junit.jupiter.api.Test;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.JsonNode;
import java.util.*;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;
import static org.junit.jupiter.api.Assertions.*;

class AssistantV02AdapterTest {
 static final ObjectMapper J=new ObjectMapper();
 static final AssistantV02Adapter.Grant PDF=new AssistantV02Adapter.Grant("TRIAL-PDF","1");
 static final AssistantV02Adapter.Scope S=new AssistantV02Adapter.Scope("u","org","session",UUID.randomUUID(),1);
 static Map<String,Object> response(JsonNode req){
   var s=Map.<String,Object>of("document_id","TRIAL-PDF","version","1","page",2);
   var e=new HashMap<String,Object>(s); e.put("id","TRIAL-CHUNK-0");e.put("text","synthetic evidence");
   var m=new HashMap<String,Object>();m.put("request_id",req.path("request_id").asText());m.put("contract_version","0.2");m.put("model_mode","MOCK");m.put("model_version","mock-v0.2");
   m.put("status","ok");m.put("intent","document_qa");m.put("answer","[MODEL MOCK | EMBEDDING MOCK | LOCAL DRAFT 0.2]\nsynthetic evidence");
   m.put("sources",List.of(s));m.put("evidence",List.of(e));m.put("draft",null);m.put("error",null);m.put("missing_fields",List.of());m.put("requires_confirmation",false);return m;
 }
 AssistantV02Adapter.WireResponse result(String request,java.util.function.Consumer<Map<String,Object>> mutate)throws Exception{
  var r=response(J.readTree(request));mutate.accept(r);return new AssistantV02Adapter.WireResponse(200,J.writeValueAsString(r));
 }
 void rejects(java.util.function.Consumer<Map<String,Object>> mutate){
  var a=new AssistantV02Adapter(s->List.of(PDF),body->result(body,mutate));assertEquals(502,assertThrows(AssistantV02Adapter.Denied.class,()->a.ask(S,"q","screen")).http);
 }
 @Test void requestIdMismatch(){rejects(r->r.put("request_id","wrong"));}
 @Test void forbiddenPairs(){rejects(r->r.put("sources",List.of(Map.of("document_id","TRIAL-PDF","version","9","page",2))));}
 @Test void conflictingInsufficiency(){rejects(r->r.put("status","insufficient_context"));}
 @Test void conflictingDraft(){rejects(r->r.put("draft",Map.of("quantity",2)));}
 @Test void conflictingError(){rejects(r->r.put("error",Map.of("code","forbidden")));}
 @Test void forbiddenStatusCannotPass200(){rejects(r->r.put("status","forbidden"));}
 @Test void missingOrBothLocator(){rejects(r->r.put("sources",List.of(Map.of("document_id","TRIAL-PDF","version","1","page",2,"section","wrong"))));}
 @Test void injectedAnswerRejected(){rejects(r->r.put("answer","unverified assertion"));}
 @Test void wrongVersionNoTransportAndRevocationDuringCall(){
  var grants=new AtomicReference<Collection<AssistantV02Adapter.Grant>>(List.of(PDF,new AssistantV02Adapter.Grant("TRIAL-PDF","2")));
  var calls=new AtomicInteger();var a=new AssistantV02Adapter(s->grants.get(),body->{calls.incrementAndGet();grants.set(List.of());return result(body,r->{});});
  assertEquals(409,assertThrows(AssistantV02Adapter.Denied.class,()->a.ask(S,"q","screen")).http);assertEquals(0,calls.get());
  grants.set(List.of(PDF));assertEquals(403,assertThrows(AssistantV02Adapter.Denied.class,()->a.ask(S,"q","screen")).http);assertEquals(1,calls.get());
  assertEquals(403,assertThrows(AssistantV02Adapter.Denied.class,()->a.ask(S,"q","screen")).http);assertEquals(1,calls.get());
 }
 @Test void mapsSafe503And504WithoutFallback(){
  for(int status:List.of(503,504)){var a=new AssistantV02Adapter(s->List.of(PDF),body->new AssistantV02Adapter.WireResponse(status,"private-error"));var ex=assertThrows(AssistantV02Adapter.Denied.class,()->a.ask(S,"q","screen"));assertEquals(status,ex.http);assertEquals(status==503?"ASSISTANT_FIXTURE_UNAVAILABLE":"ASSISTANT_FIXTURE_TIMEOUT",ex.code);}
  var a=new AssistantV02Adapter(s->List.of(PDF),body->{throw new java.net.http.HttpTimeoutException("private timeout");});assertEquals(504,assertThrows(AssistantV02Adapter.Denied.class,()->a.ask(S,"q","screen")).http);
 }
 @Test void noHistoryAndSafeMockReply(){
  var a=new AssistantV02Adapter(s->List.of(PDF),body->{var q=J.readTree(body);assertTrue(q.path("history").isEmpty());assertEquals("1",q.path("context").path("document_grants").get(0).path("version").asText());return result(body,r->{});});
  var r=a.ask(S,"q","screen");assertFalse(r.reply().contains("synthetic evidence"));assertTrue(r.reply().contains("MODEL MOCK"));assertEquals(1,r.sources().size());
 }
}
