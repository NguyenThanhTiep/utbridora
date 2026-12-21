package vn.utbridora.auth.modules.cooperation.ai;

import java.util.*;
import java.util.concurrent.atomic.AtomicInteger;
import java.net.http.HttpTimeoutException;
import org.junit.jupiter.api.*;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.security.core.Authentication;
import vn.utbridora.auth.ai.*;
import vn.utbridora.auth.modules.cooperation.domain.DemandFailure;
import tools.jackson.databind.json.JsonMapper;
import static vn.utbridora.auth.modules.cooperation.ai.DemandDraftModels.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;

class DemandDraftServiceTest {
    final DemandDraftAccess access=mock(DemandDraftAccess.class);final Authentication auth=mock(Authentication.class);
    final String org=UUID.randomUUID().toString();final Scope scope=new Scope(UUID.randomUUID().toString(),UUID.randomUUID().toString(),"academic-v1","skills-v1",null,null);
    final Request request=new Request(scope,DemandDraftFactsTest.EXAMPLE);final AtomicInteger calls=new AtomicInteger();
    @BeforeEach void allowed(){when(access.load(auth,org,scope)).thenReturn(DemandDraftFactsTest.catalog());}
    DemandDraftService service(AiConnection.Transport transport){return new DemandDraftService(access,AiTestConnections.create(AiTestConnections.environment(),transport));}
    static AiConnection.WireResponse wire(String content){return new AiConnection.WireResponse(200,JsonMapper.builder().build().writeValueAsString(Map.of("candidates",List.of(Map.of("content",Map.of("parts",List.of(Map.of("text",content))))))));}
    @Test void disabledProducesJavaPreviewAndNoProviderCall(){var r=new DemandDraftService(access,AiTestConnections.disabled()).preview(auth,org,request);assertEquals("local-java",r.mode());assertEquals("20",r.fields().get("quantity"));verify(access,times(2)).load(auth,org,scope);}
    @Test void successfulProviderCannotChangeFacts(){var r=service((q,b)->{calls.incrementAndGet();return wire("{\"title\":\"Backend Java\"}");}).preview(auth,org,request);assertEquals("gemini",r.mode());assertEquals("Backend Java",r.fields().get("title"));assertEquals("20",r.fields().get("quantity"));assertEquals(12,r.durationWeeks());assertEquals(1,calls.get());}
    @ParameterizedTest @ValueSource(strings={"{}","not-json","{\"title\":\"Invented city and date\"}","{\"title\":\"Backend Java\",\"quantity\":999}","{\"title\":42}"})
    void invalidOrUngroundedJsonFallsBackWithoutLosingInput(String content){var r=service((q,b)->wire(content)).preview(auth,org,request);assertEquals("local-java",r.mode());assertEquals(request.description(),r.fields().get("description"));assertEquals("20",r.fields().get("quantity"));}
    @ParameterizedTest @ValueSource(ints={429,500,503})
    void providerHttpFailuresPreserveFacts(int status){var r=service((q,b)->new AiConnection.WireResponse(status,"{}")).preview(auth,org,request);assertEquals("local-java",r.mode());assertEquals(request.description(),r.fields().get("description"));}
    @Test void timeoutUsesJava(){var r=service((q,b)->{throw new HttpTimeoutException("synthetic");}).preview(auth,org,request);assertEquals("TIMEOUT",r.status());assertEquals("20",r.fields().get("quantity"));}
    @Test void quotaMakesNoProviderCall(){var env=AiTestConnections.environment().withProperty("app.ai.connection.project-rpm","0");var conn=AiTestConnections.create(env,(q,b)->{throw new AssertionError("Quota must block transport");});assertEquals("QUOTA",new DemandDraftService(access,conn).preview(auth,org,request).status());}
    @Test void duplicatePreviewUsesSharedAdmission(){var s=service((q,b)->{calls.incrementAndGet();return wire("{\"title\":\"Backend Java\"}");});s.preview(auth,org,request);assertEquals("DUPLICATE",s.preview(auth,org,request).status());assertEquals(1,calls.get());verify(access,times(4)).load(auth,org,scope);}
    @ParameterizedTest @ValueSource(ints={401,403,404,409})
    void initialDenialNeverCallsProviderOrFallback(int status){when(access.load(auth,org,scope)).thenThrow(new DemandFailure(status,"DENIED","synthetic"));var s=service((q,b)->{calls.incrementAndGet();throw new AssertionError();});assertThrows(DemandFailure.class,()->s.preview(auth,org,request));assertEquals(0,calls.get());verify(access).load(auth,org,scope);}
    @Test void revocationDuringSuccessCannotReturnDraft(){var s=service((q,b)->{calls.incrementAndGet();when(access.load(auth,org,scope)).thenThrow(new DemandFailure(403,"ACCESS_DENIED","synthetic"));return wire("{\"title\":\"Backend Java\"}");});assertEquals(403,assertThrows(DemandFailure.class,()->s.preview(auth,org,request)).status());assertEquals(1,calls.get());}
    @Test void revocationBeforeOllamaCannotBecomeFallback(){var env=AiTestConnections.environment().withProperty("app.ai.connection.ollama-enabled","true").withProperty("app.ai.connection.ollama-measured-ms","1");var c=AiTestConnections.create(env,(q,b)->{calls.incrementAndGet();when(access.load(auth,org,scope)).thenThrow(new DemandFailure(403,"ACCESS_DENIED","synthetic"));return new AiConnection.WireResponse(503,"{}");});assertThrows(DemandFailure.class,()->new DemandDraftService(access,c).preview(auth,org,request));assertEquals(1,calls.get());}
    @Test void changedCatalogDiscardsSuccessfulResponse(){when(access.load(auth,org,scope)).thenReturn(DemandDraftFactsTest.catalog()).thenReturn(new DemandDraftAccess.Snapshot("synthetic-user","changed",List.of(),List.of(),true));assertThrows(DemandFailure.class,()->service((q,b)->wire("{\"title\":\"Backend Java\"}")).preview(auth,org,request));}
    @ParameterizedTest @ValueSource(strings={"","   "})
    void blankInputNeverCallsProvider(String text){assertThrows(DemandFailure.class,()->service((q,b)->{throw new AssertionError();}).preview(auth,org,new Request(scope,text)));}
    @Test void tooLongInputNeverCallsProvider(){assertThrows(DemandFailure.class,()->service((q,b)->{throw new AssertionError();}).preview(auth,org,new Request(scope,"x".repeat(6001))));}
    @Test void modelReceivesOnlyNecessaryJobDetailsWithoutScopeOrContact(){var s=service((q,b)->{
        var body=new StringBuilder();q.bodyPublisher().orElseThrow().subscribe(new java.util.concurrent.Flow.Subscriber<java.nio.ByteBuffer>(){
            public void onSubscribe(java.util.concurrent.Flow.Subscription sub){sub.request(Long.MAX_VALUE);}
            public void onNext(java.nio.ByteBuffer bytes){body.append(java.nio.charset.StandardCharsets.UTF_8.decode(bytes));}
            public void onError(Throwable e){throw new AssertionError(e);}public void onComplete(){}
        });
        assertTrue(body.toString().contains("Backend Java"));assertTrue(body.toString().contains("TP.HCM"));assertTrue(body.toString().contains("12 tuần"));for(String forbidden:List.of(org,scope.schoolOrgId(),scope.termId(),"Công ty cần tuyển","synthetic@example.test","0901234567"))assertFalse(body.toString().contains(forbidden));
        return wire("{\"title\":\"Backend Java\"}");
    });assertEquals("gemini",s.preview(auth,org,new Request(scope,request.description()+" Liên hệ synthetic@example.test; 0901234567; ăn trưa.")).mode());}
    @Test void demandAndChatbotShareProjectQuota(){var env=AiTestConnections.environment().withProperty("app.ai.connection.project-rpm","1");var conn=AiTestConnections.create(env,(q,b)->{calls.incrementAndGet();return wire("{\"title\":\"Backend Java\"}");});assertEquals("gemini",new DemandDraftService(access,conn).preview(auth,org,request).mode());assertEquals("QUOTA",conn.generate(AiConnection.Feature.CHATBOT,"synthetic-user","different-scope","different prompt",()->{},node->true).status());assertEquals(1,calls.get());}
    @Test void modelOrganizesProvidedWorkAndApplicantTextWithoutDroppingSpecificFacts(){String text=request.description()+" Công việc: xây dựng API. Ứng viên: sinh viên năm cuối.";var r=service((q,b)->wire("{\"title\":\"Backend Java\",\"position\":\"Backend Java\",\"candidateRequirements\":\"sinh viên năm cuối\",\"workContent\":\"xây dựng API\"}")).preview(auth,org,new Request(scope,text));assertEquals("gemini",r.mode());assertTrue(r.fields().get("description").contains("Yêu cầu ứng viên: sinh viên năm cuối"));assertTrue(r.fields().get("description").contains("Nội dung công việc: xây dựng API"));assertTrue(r.fields().get("description").endsWith(text));assertEquals("20",r.fields().get("quantity"));assertEquals(12,r.durationWeeks());}
    @Test void inventedWorkOrApplicantClaimsCannotBeAcceptedAsGroundedText(){var r=service((q,b)->wire("{\"title\":\"Backend Java\",\"workContent\":\"Làm việc tại Hà Nội với lương 10 triệu\"}")).preview(auth,org,request);assertEquals("local-java",r.mode());assertEquals(request.description(),r.fields().get("description"));}
    @Test void organizedDescriptionNeverExceedsExistingDemandLimit(){String text="thực tập Backend Java, "+"a".repeat(5900);String generated=JsonMapper.builder().build().writeValueAsString(Map.of("title","Backend Java","description","a".repeat(5900)));var r=service((q,b)->wire(generated)).preview(auth,org,new Request(scope,text));assertEquals("gemini",r.mode());assertEquals(text,r.fields().get("description"));assertTrue(r.fields().get("description").length()<=10000);}
    @Test void professionalPhrasingPreservesEveryOriginalFactAndBusinessValue(){
        String json="{\"title\":\"Backend Java\",\"phrasing\":{\"title\":\"RECRUITMENT\",\"description\":\"FORMAL\",\"benefits\":\"BENEFITS\"}}";
        var r=service((q,b)->wire(json)).preview(auth,org,request);
        assertEquals("gemini",r.mode());assertEquals("Tuyển dụng: Backend Java",r.fields().get("title"));
        assertTrue(r.fields().get("description").contains("có nhu cầu tuyển dụng"));
        assertTrue(r.fields().get("description").endsWith(request.description()));
        assertTrue(r.fields().get("benefits").startsWith("Quyền lợi: "));
        assertTrue(r.fields().get("benefits").contains("3.000.000 VND/tháng"));
        assertEquals("20",r.fields().get("quantity"));assertEquals(12,r.durationWeeks());
        assertEquals(DemandDraftFacts.extract(request.description(),DemandDraftFactsTest.catalog()).required(),r.required());
        assertFalse(r.fields().containsKey("startDate"));assertFalse(r.fields().get("description").contains("được tuyển dụng chính thức"));
    }
    @ParameterizedTest @ValueSource(strings={"null","[]","\"FORMAL\"","{\"title\":\"Lương 10 triệu\"}","{\"description\":\"Bảo đảm tuyển chính thức\"}","{\"benefits\":\"BENEFITS\",\"quantity\":\"999\"}","{\"title\":null}"})
    void phrasingCannotIntroduceFreeTextFactsOrUnknownFields(String phrasing){
        var r=service((q,b)->wire("{\"title\":\"Backend Java\",\"phrasing\":"+phrasing+"}")).preview(auth,org,request);
        assertEquals("local-java",r.mode());assertEquals(request.description(),r.fields().get("description"));assertEquals("20",r.fields().get("quantity"));
    }
    @Test void professionalBenefitsCannotBeCreatedWhenNotProvided(){
        var r=service((q,b)->wire("{\"title\":\"Backend Java\",\"phrasing\":{\"benefits\":\"BENEFITS\"}}")).preview(auth,org,new Request(scope,"Cần tuyển 2 sinh viên thực tập Backend Java"));
        assertEquals("local-java",r.mode());assertFalse(r.fields().containsKey("benefits"));assertEquals("2",r.fields().get("quantity"));
    }
    @Test void professionalPhrasingKeepsMealBenefitAndExactAmount(){
        String text=request.description().substring(0,request.description().length()-1)+" và ăn trưa.";
        var r=service((q,b)->wire("{\"title\":\"Backend Java\",\"phrasing\":{\"description\":\"FORMAL\",\"benefits\":\"BENEFITS\"}}")).preview(auth,org,new Request(scope,text));
        assertEquals("gemini",r.mode());assertTrue(r.fields().get("benefits").contains("ăn trưa"));assertTrue(r.fields().get("benefits").contains("3.000.000"));assertTrue(r.fields().get("description").endsWith(text));
    }
    @Test void professionalPhrasingNeverTruncatesLongEvidence(){
        String text="thực tập Backend Java, "+"a".repeat(5900);
        var r=service((q,b)->wire("{\"title\":\"Backend Java\",\"phrasing\":{\"description\":\"FORMAL\"}}")).preview(auth,org,new Request(scope,text));
        assertEquals("gemini",r.mode());assertEquals(text,r.fields().get("description"));assertTrue(r.fields().get("description").length()<=10000);
    }
    @Test void professionalPhrasingCannotExceedTitleBusinessLimit(){
        String title="a".repeat(195),json=JsonMapper.builder().build().writeValueAsString(Map.of("title",title,"phrasing",Map.of("title","RECRUITMENT")));
        var r=service((q,b)->wire(json)).preview(auth,org,new Request(scope,"thực tập Backend Java, "+title));
        assertEquals("local-java",r.mode());assertTrue(r.fields().get("title").length()<=200);
    }
}
