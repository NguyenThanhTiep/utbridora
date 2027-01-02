package vn.utbridora.auth.ai;

import java.io.IOException;
import java.net.URI;
import java.net.http.*;
import java.nio.file.*;
import java.time.Duration;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.mock.env.MockEnvironment;
import static org.junit.jupiter.api.Assertions.*;

/** All delegates are fake. This suite NEVER sends an outbound network request or touches the phase ledger. */
class G3a2ControlledTransportTest {
    @TempDir Path out;String previous;
    @BeforeEach void prepare()throws Exception{previous=System.getProperty("g3a2l.live.enabled");System.setProperty("g3a2l.live.enabled","true");G3a2ControlledTransport.scenario="UNIT_FAKE_ONLY";G3a2ControlledTransport.lastCall=null;Files.writeString(out.resolve("GEMINI_CALL_LEDGER.json"),"{\"reserved\":0}");}
    @AfterEach void restore(){if(previous==null)System.clearProperty("g3a2l.live.enabled");else System.setProperty("g3a2l.live.enabled",previous);G3a2ControlledTransport.scenario=null;G3a2ControlledTransport.lastCall=null;}
    AiConnectionSettings settings(){return new AiConnectionSettings(new MockEnvironment().withProperty("app.ai.task-planner.gemini-model","mock-fixture"));}
    HttpRequest request(String host,String prompt){String body=G3a2ControlledTransport.JSON.writeValueAsString(Map.of("contents",java.util.List.of(Map.of("parts",java.util.List.of(Map.of("text",prompt))))));return HttpRequest.newBuilder(URI.create("https://"+host+"/v1beta/models/mock-fixture:generateContent")).timeout(Duration.ofSeconds(1)).POST(HttpRequest.BodyPublishers.ofString(body)).build();}
    HttpRequest request(){return request("generativelanguage.googleapis.com","DATA:\nMột doanh nghiệp mô phỏng cần tuyển sinh viên.");}
    @Test void reservesDurablyBeforeDelegateAndRejectsSixthAcrossNewInstance()throws Exception{
        var calls=new AtomicInteger();AiConnection.Transport fake=(q,m)->{int n=calls.incrementAndGet();assertTrue(Files.exists(out.resolve(String.format("GEMINI_RESERVATION_%02d.json",n))));var r=G3a2ControlledTransport.JSON.readTree(Files.readString(out.resolve("GEMINI_CALL_LEDGER.json")));assertEquals(n,r.path("reserved").asInt());return new AiConnection.WireResponse(503,"{}");};
        for(int n=0;n<5;n++){G3a2ControlledTransport.scenario="UNIT_FAKE_ONLY";new G3a2ControlledTransport(fake,settings(),out).exchange(request(),1024);}
        G3a2ControlledTransport.scenario="UNIT_FAKE_ONLY";
        assertThrows(IOException.class,()->new G3a2ControlledTransport(fake,settings(),out).exchange(request(),1024));assertEquals(5,calls.get());assertEquals(0,G3a2ControlledTransport.JSON.readTree(Files.readString(out.resolve("GEMINI_CALL_LEDGER.json"))).path("remaining").asInt());
    }
    @Test void incompletePreviousReservationStillConsumesBudget()throws Exception{Files.writeString(out.resolve("GEMINI_RESERVATION_04.json"),"");var calls=new AtomicInteger();var t=new G3a2ControlledTransport((q,m)->{calls.incrementAndGet();return new AiConnection.WireResponse(500,"{}");},settings(),out);t.exchange(request(),1024);assertEquals(5,G3a2ControlledTransport.lastCall);assertThrows(IOException.class,()->t.exchange(request(),1024));assertEquals(1,calls.get());}
    @Test void corruptLedgerFailsClosedWithoutDelegate()throws Exception{Files.writeString(out.resolve("GEMINI_CALL_LEDGER.json"),"{");var calls=new AtomicInteger();var t=new G3a2ControlledTransport((q,m)->{calls.incrementAndGet();return new AiConnection.WireResponse(200,"{}");},settings(),out);assertThrows(RuntimeException.class,()->t.exchange(request(),1024));assertEquals(0,calls.get());}
    @Test void unplannedHostOrPersonalIdentifiersNeverReachDelegate()throws Exception{var calls=new AtomicInteger();var t=new G3a2ControlledTransport((q,m)->{calls.incrementAndGet();return new AiConnection.WireResponse(200,"{}");},settings(),out);assertThrows(IOException.class,()->t.exchange(request("localhost","DATA:\nmô phỏng"),1024));assertThrows(IOException.class,()->t.exchange(request("generativelanguage.googleapis.com","DATA:\nmô phỏng user@example.test"),1024));assertThrows(IOException.class,()->t.exchange(request("generativelanguage.googleapis.com","DATA:\nmô phỏng 11111111-1111-4111-8111-111111111111"),1024));assertEquals(0,calls.get());}
    @Test void transportFailureConsumesReservationAndDoesNotRetry()throws Exception{var calls=new AtomicInteger();var t=new G3a2ControlledTransport((q,m)->{calls.incrementAndGet();throw new HttpTimeoutException("synthetic");},settings(),out);assertThrows(HttpTimeoutException.class,()->t.exchange(request(),1024));assertEquals(1,calls.get());assertEquals(1,G3a2ControlledTransport.JSON.readTree(Files.readString(out.resolve("GEMINI_CALL_LEDGER.json"))).path("reserved").asInt());}
    @Test void oneExplicitArmAllowsOnlyOneOutbound()throws Exception{var calls=new AtomicInteger();var t=new G3a2ControlledTransport((q,m)->{calls.incrementAndGet();return new AiConnection.WireResponse(200,"{}");},settings(),out);t.exchange(request(),1024);assertThrows(IOException.class,()->t.exchange(request(),1024));assertEquals(1,calls.get());}
}
