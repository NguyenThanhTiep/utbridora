package vn.utbridora.auth.partner;

import org.junit.jupiter.api.Test;
import java.util.*;
import java.util.concurrent.atomic.*;
import java.util.function.Consumer;
import tools.jackson.databind.ObjectMapper;
import static org.junit.jupiter.api.Assertions.*;

class AssistantV02MappingRegressionTest {
    static final ObjectMapper J = new ObjectMapper();
    static final AssistantV02Adapter.Grant PDF = new AssistantV02Adapter.Grant("TRIAL-PDF", "1");
    static final AssistantV02Adapter.Grant DOCX = new AssistantV02Adapter.Grant("TRIAL-DOCX", "2");
    static final AssistantV02Adapter.Scope S = new AssistantV02Adapter.Scope("fixture-user", "fixture-org", "fixture-session", UUID.randomUUID(), 3);
    static Map<String,Object> source(String doc, String version, String locator, Object value) {
        return new LinkedHashMap<>(Map.of("document_id",doc,"version",version,locator,value));
    }
    static Map<String,Object> evidence(Map<String,Object> source, String id, String text) {
        var e = new LinkedHashMap<>(source); e.put("id",id); e.put("text",text); return e;
    }
    static Map<String,Object> response(String request) throws Exception {
        var pdf = source("TRIAL-PDF","1","page",2);
        var docx = source("TRIAL-DOCX","2","section","Section A");
        var r = AssistantV02AdapterTest.response(J.readTree(request));
        r.put("sources",new ArrayList<>(List.of(pdf,docx)));
        r.put("evidence",new ArrayList<>(List.of(evidence(pdf,"fixture-chunk-1","first synthetic excerpt"),evidence(docx,"fixture-chunk-2","second synthetic excerpt"))));
        r.put("answer","[MODEL MOCK | EMBEDDING MOCK | LOCAL DRAFT 0.2]\nfirst synthetic excerpt\nsecond synthetic excerpt");
        return r;
    }
    @SuppressWarnings("unchecked")
    static List<Map<String,Object>> entries(Map<String,Object> r,String key) {return (List<Map<String,Object>>)r.get(key);}
    static AssistantV02Adapter.WireResponse wire(String body,Consumer<Map<String,Object>> mutate) throws Exception {
        var r=response(body); mutate.accept(r); return new AssistantV02Adapter.WireResponse(200,J.writeValueAsString(r));
    }
    void rejects(Consumer<Map<String,Object>> mutate) {
        var calls=new AtomicInteger();
        var a=new AssistantV02Adapter(s->List.of(PDF,DOCX),body->{calls.incrementAndGet();return wire(body,mutate);});
        var err=assertThrows(AssistantV02Adapter.Denied.class,()->a.ask(S,"synthetic question","fixture"));
        assertEquals(502,err.http);assertEquals("ASSISTANT_FIXTURE_INVALID",err.code);assertEquals(1,calls.get());
        assertFalse(err.getMessage().contains("excerpt"));
    }
    @Test void fewerEvidenceThanSources(){rejects(r->entries(r,"evidence").remove(1));}
    @Test void fewerSourcesThanEvidence(){rejects(r->entries(r,"sources").remove(1));}
    @Test void individuallyAllowedEvidenceSwapped(){rejects(r->Collections.swap(entries(r,"evidence"),0,1));}
    @Test void pageMismatch(){rejects(r->entries(r,"evidence").get(0).put("page",3));}
    @Test void sectionMismatch(){rejects(r->entries(r,"evidence").get(1).put("section","Section B"));}
    @Test void evidenceHasBothLocators(){rejects(r->entries(r,"evidence").get(0).put("section","extra"));}
    @Test void evidenceHasNeitherLocator(){rejects(r->entries(r,"evidence").get(0).remove("page"));}
    @Test void evidenceDocumentOutsideGrant(){rejects(r->entries(r,"evidence").get(0).put("document_id","UNGRANTED"));}
    @Test void evidenceVersionOutsideGrant(){rejects(r->entries(r,"evidence").get(0).put("version","999"));}
    @Test void bothSourceAndEvidenceOutsideGrant(){rejects(r->{entries(r,"sources").get(0).put("document_id","UNGRANTED");entries(r,"evidence").get(0).put("document_id","UNGRANTED");});}
    @Test void bothSourceAndEvidenceWrongVersion(){rejects(r->{entries(r,"sources").get(0).put("version","999");entries(r,"evidence").get(0).put("version","999");});}
    @Test void blankChunkId(){rejects(r->entries(r,"evidence").get(0).put("id"," "));}
    @Test void duplicateChunkId(){rejects(r->entries(r,"evidence").get(1).put("id","fixture-chunk-1"));}
    @Test void requestIdMismatch(){rejects(r->r.put("request_id",UUID.randomUUID().toString()));}
    @Test void insufficientWithNonemptyEvidence(){rejects(r->r.put("status","insufficient_context"));}
    @Test void positiveAndInsufficientClearPriorSources() {
        var responseCount=new AtomicInteger();
        var adapter=new AssistantV02Adapter(s->List.of(PDF,DOCX),body->{
            assertTrue(J.readTree(body).path("history").isEmpty());
            return wire(body,r->{if(responseCount.incrementAndGet()==2){r.put("status","insufficient_context");r.put("sources",List.of());r.put("evidence",List.of());r.put("answer","No evidence");}});
        });
        var positive=adapter.ask(S,"q","screen");
        assertEquals("ok",positive.status());assertEquals(2,positive.sources().size());assertEquals(2,positive.evidence().size());
        assertEquals(2,positive.sources().get(0).page());assertNull(positive.sources().get(0).section());
        assertEquals("Section A",positive.sources().get(1).section());assertNull(positive.sources().get(1).page());
        assertFalse(positive.reply().contains("excerpt"));assertTrue(positive.reply().contains("MODEL MOCK"));
        var missing=adapter.ask(S,"q2","screen");assertEquals("insufficient_context",missing.status());
        assertTrue(missing.sources().isEmpty());assertTrue(missing.evidence().isEmpty());assertFalse(missing.reply().contains("excerpt"));
    }
    @Test void revokeDuringResponseStopsAndFutureCallsDoNotReuse() {
        var grants=new AtomicReference<List<AssistantV02Adapter.Grant>>(List.of(PDF,DOCX));
        var calls=new AtomicInteger();
        var a=new AssistantV02Adapter(s->grants.get(),body->{if(calls.incrementAndGet()==2)grants.set(List.of());return wire(body,r->{});});
        assertEquals(2,a.ask(S,"q","screen").sources().size());
        var err=assertThrows(AssistantV02Adapter.Denied.class,()->a.ask(S,"q2","screen"));
        assertEquals(403,err.http);assertEquals("ASSISTANT_SCOPE_REVOKED",err.code);
        assertEquals(403,assertThrows(AssistantV02Adapter.Denied.class,()->a.ask(S,"q3","screen")).http);
        assertEquals(2,calls.get());
    }
    @Test void grantVersionChangesDuringResponseRejectsSnapshot() {
        var grants=new AtomicReference<List<AssistantV02Adapter.Grant>>(List.of(PDF,DOCX));
        var a=new AssistantV02Adapter(s->grants.get(),body->{grants.set(List.of(new AssistantV02Adapter.Grant("TRIAL-PDF","2"),DOCX));return wire(body,r->{});});
        var err=assertThrows(AssistantV02Adapter.Denied.class,()->a.ask(S,"q","screen"));
        assertEquals(409,err.http);assertEquals("ASSISTANT_FIXTURE_CONTEXT_CHANGED",err.code);
    }
}
