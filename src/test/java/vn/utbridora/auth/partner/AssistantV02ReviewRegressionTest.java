package vn.utbridora.auth.partner;

import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.*;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.atomic.AtomicReference;
import java.util.function.Consumer;
import tools.jackson.databind.ObjectMapper;
import static org.junit.jupiter.api.Assertions.*;

class AssistantV02ReviewRegressionTest {
    static final ObjectMapper J = new ObjectMapper();
    static final String USER="fixture-user", ORG="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    static final AssistantV02Adapter.Scope S = new AssistantV02Adapter.Scope(USER,ORG,"fixture-session",UUID.randomUUID(),3);
    static final AssistantV02Adapter.Grant PDF=new AssistantV02Adapter.Grant("TRIAL-PDF","1");
    static final AssistantV02Adapter.Grant DOCX=new AssistantV02Adapter.Grant("TRIAL-DOCX","2");
    static final AssistantV02Adapter.Grant TXT=new AssistantV02Adapter.Grant("TRIAL-TXT","1");
    static Map<String,Object> source(AssistantV02Adapter.Grant g, String key, Object value){
        return new LinkedHashMap<>(Map.of("document_id",g.documentId(),"version",g.version(),key,value));
    }
    static Map<String,Object> response(String request,List<Map<String,Object>> sources) throws Exception {
        var r=AssistantV02AdapterTest.response(J.readTree(request));
        var evidence=new ArrayList<Map<String,Object>>();
        var texts=new ArrayList<String>();
        for(int i=0;i<sources.size();i++){
            var e=new LinkedHashMap<>(sources.get(i));e.put("id","fixture-chunk-"+i);e.put("text","synthetic excerpt "+i);
            evidence.add(e);texts.add("synthetic excerpt "+i);
        }
        r.put("sources",sources);r.put("evidence",evidence);
        r.put("answer","[MODEL MOCK | EMBEDDING MOCK | LOCAL DRAFT 0.2]\n"+String.join("\n",texts));
        return r;
    }
    void invalidInsufficient(Consumer<Map<String,Object>> change) {
        var a=new AssistantV02Adapter(s->List.of(PDF),request->{
            var r=response(request,List.of());r.put("status","insufficient_context");r.put("answer","No evidence");change.accept(r);
            return new AssistantV02Adapter.WireResponse(200,J.writeValueAsString(r));
        });
        var err=assertThrows(AssistantV02Adapter.Denied.class,()->a.ask(S,"q","screen"));
        assertEquals(502,err.http);assertEquals("ASSISTANT_FIXTURE_INVALID",err.code);
    }
    @Test void insufficientMissingAnswerReplacedByUnknownField(){invalidInsufficient(r->{r.remove("answer");r.put("unexpected","replacement");});}
    @Test void insufficientNumericAnswer(){invalidInsufficient(r->r.put("answer",123));}
    @Test void insufficientNullAnswer(){invalidInsufficient(r->r.put("answer",null));}
    @Test void insufficientBlankAnswer(){invalidInsufficient(r->r.put("answer","  "));}
    @Test void insufficientOversizedAnswer(){invalidInsufficient(r->r.put("answer","x".repeat(1801)));}
    @Test void insufficientExtraField(){invalidInsufficient(r->r.put("unexpected",true));}
    @Test void insufficientMissingRequiredField(){invalidInsufficient(r->r.remove("answer"));}
    @Test void insufficientSafeFixedAnswerAndEmptySources() {
        var a=new AssistantV02Adapter(s->List.of(PDF),request->{
            var r=response(request,List.of());r.put("status","insufficient_context");r.put("answer","x".repeat(1800));
            return new AssistantV02Adapter.WireResponse(200,J.writeValueAsString(r));
        });
        var result=a.ask(S,"q","screen");
        assertEquals("insufficient_context",result.status());assertTrue(result.evidence().isEmpty());assertTrue(result.sources().isEmpty());
        assertEquals("MODEL MOCK — Không đủ dữ kiện đã được kiểm chứng để trả lời câu hỏi.",result.reply());
    }
    @Test void duplicatePdfPageProjectsOneWithFirstRankOrder() throws Exception{
        verifyProjection(List.of(source(PDF,"page",2),source(PDF,"page",2),source(PDF,"page",3)),List.of(source(PDF,"page",2),source(PDF,"page",3)));
    }
    @Test void duplicateDocxSectionProjectsOneAndPreservesOtherDocument() throws Exception{
        verifyProjection(List.of(source(DOCX,"section","Muc A"),source(DOCX,"section","Muc A"),source(TXT,"section","Muc A")),List.of(source(DOCX,"section","Muc A"),source(TXT,"section","Muc A")));
    }
    @Test void duplicateTxtSectionProjectsOneAndKeepsOtherSection() throws Exception{
        verifyProjection(List.of(source(TXT,"section","Dong 7"),source(TXT,"section","Dong 8"),source(TXT,"section","Dong 7")),List.of(source(TXT,"section","Dong 7"),source(TXT,"section","Dong 8")));
    }
    @Test void differentVersionOfSameDocumentCannotBeGrantedTogether() {
        var a=new AssistantV02Adapter(s->List.of(PDF,new AssistantV02Adapter.Grant(PDF.documentId(),"2")),request->{fail("ambiguous grants must not call transport");return null;});
        assertEquals(409,assertThrows(AssistantV02Adapter.Denied.class,()->a.ask(S,"q","screen")).http);
    }
    @Test void duplicateEvidenceIdStillRejected(){
        var a=new AssistantV02Adapter(s->List.of(PDF),request->{
            var r=response(request,List.of(source(PDF,"page",2),source(PDF,"page",2)));
            @SuppressWarnings("unchecked") var e=(List<Map<String,Object>>)r.get("evidence");
            e.get(1).put("id",e.get(0).get("id"));
            return new AssistantV02Adapter.WireResponse(200,J.writeValueAsString(r));
        });
        assertEquals(502,assertThrows(AssistantV02Adapter.Denied.class,()->a.ask(S,"q","screen")).http);
    }
    private void verifyProjection(List<Map<String,Object>> actual,List<Map<String,Object>> expected)throws Exception{
        var adapter=new AssistantV02Adapter(s->List.of(PDF,DOCX,TXT),request->new AssistantV02Adapter.WireResponse(200,J.writeValueAsString(response(request,actual))));
        var raw=adapter.ask(S,"q","screen");assertEquals(actual.size(),raw.sources().size());assertEquals(actual.size(),raw.evidence().size());
        assertEquals(actual.size(),raw.evidence().stream().map(AssistantV02Adapter.Evidence::id).distinct().count());
        var problem=new AtomicReference<Throwable>();
        HttpServer server=HttpServer.create(new InetSocketAddress("127.0.0.1",0),0);
        server.createContext("/internal/v1/chat",ex->{
            try{
                var req=new String(ex.getRequestBody().readAllBytes(),StandardCharsets.UTF_8);
                var data=J.writeValueAsBytes(response(req,actual));ex.sendResponseHeaders(200,data.length);ex.getResponseBody().write(data);
            }catch(Throwable t){problem.set(t);ex.sendResponseHeaders(500,-1);}finally{ex.close();}
        });
        server.start();
        try {
            new ApplicationContextRunner().withUserConfiguration(AssistantV02SandboxBridge.class)
                .withPropertyValues("spring.profiles.active=local-ai-sandbox","app.ai.external-llm-enabled=false","app.ai.assistant.v02.enabled=true",
                    "app.ai.assistant.v02.port="+server.getAddress().getPort(),"app.ai.assistant.v02.token=trial-local-token",
                    "app.ai.assistant.v02.fixture.user="+USER,"app.ai.assistant.v02.fixture.organization="+ORG,"app.ai.assistant.v02.fixture.security-version=3",
                    "app.ai.assistant.v02.fixture.grants=TRIAL-PDF@1,TRIAL-DOCX@2,TRIAL-TXT@1").run(c->{
                    assertNull(c.getStartupFailure());var answer=c.getBean(AssistantV02SandboxBridge.class).answer(S,"q","screen",()->true);
                    assertNotNull(answer.v02());var result=answer.v02().sources();
                    assertEquals(expected.size(),result.size());
                    assertEquals("MODEL MOCK — đã tìm thấy "+expected.size()+" nguồn phù hợp; chưa sinh câu trả lời bằng model thật.",answer.reply());
                    for(int i=0;i<expected.size();i++){
                        var e=expected.get(i);var s=result.get(i);
                        assertEquals(e.get("document_id"),s.documentId());assertEquals(e.get("version"),s.version());
                        assertEquals(e.get("page"),s.page());assertEquals(e.get("section"),s.section());
                    }
                    assertFalse(J.writeValueAsString(answer).contains("synthetic excerpt"));
                    assertFalse(J.writeValueAsString(answer).contains("fixture-chunk"));
                    assertNull(problem.get());
                });
        }finally{server.stop(0);}
    }
}
