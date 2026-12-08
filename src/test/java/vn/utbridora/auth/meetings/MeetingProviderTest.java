package vn.utbridora.auth.meetings;
import java.time.*;
import java.util.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import io.livekit.server.AccessToken;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;
import static vn.utbridora.auth.operations.WorkflowValues.*;
class MeetingProviderTest {
    final String key="API-synthetic-unit",secret="synthetic-unit-secret-0123456789abcdef";
    LiveKitMeetingProvider provider(){return new LiveKitMeetingProvider("wss://synthetic.livekit.cloud",key,secret);}
    @Test void realSdkTokenHasOnlyOpaqueIdentityAndExplicitLeastGrants(){
        var until=Instant.now().plusSeconds(90).truncatedTo(java.time.temporal.ChronoUnit.SECONDS);String identity="p-"+UUID.randomUUID(),room="utb-"+UUID.randomUUID();String token=provider().token(room,identity,until);var claims=JSON.readTree(Base64.getUrlDecoder().decode(token.split("\\.")[1]));var grants=claims.get("video");assertEquals(identity,claims.get("sub").asString());assertEquals(until.getEpochSecond(),claims.get("exp").asLong());assertEquals(room,grants.get("room").asString());for(String k:List.of("roomAdmin","roomCreate","roomList","roomRecord","canPublishData","canUpdateOwnMetadata"))assertFalse(grants.get(k).asBoolean(),k);for(String k:List.of("roomJoin","canPublish","canSubscribe"))assertTrue(grants.get(k).asBoolean(),k);assertEquals(Set.of("camera","microphone","screen_share","screen_share_audio"),JSON.convertValue(grants.get("canPublishSources"),Set.class));assertFalse(claims.toString().contains("@"));assertFalse(claims.toString().contains("title"));
    }
    String raw(){return "{\"id\":\""+UUID.randomUUID()+"\",\"event\":\"room_finished\",\"createdAt\":"+Instant.now().getEpochSecond()+",\"room\":{\"name\":\"utb-unit\"}}";}
    String sign(String body,Instant expiry)throws Exception{var t=new AccessToken(key,secret);t.setSha256(Base64.getEncoder().encodeToString(MessageDigest.getInstance("SHA-256").digest(body.getBytes(StandardCharsets.UTF_8))));t.setExpiration(Date.from(expiry));return t.toJwt();}
    @Test void officialWebhookSignatureAndRawBodyHashAreMandatory()throws Exception{String body=raw(),signed=sign(body,Instant.now().plusSeconds(90));var event=provider().verify(body,signed);assertEquals("utb-unit",event.room());assertThrows(RuntimeException.class,()->provider().verify(body+" ",signed));assertThrows(RuntimeException.class,()->provider().verify(body,signed.substring(0,signed.length()-5)+"aaaaa"));assertThrows(RuntimeException.class,()->provider().verify(body,sign(body,Instant.now().plusSeconds(3600))));assertThrows(RuntimeException.class,()->provider().verify(body,sign(body,Instant.now().minusSeconds(60))));}
    @Test void dedicatedCipherBindsTheCompleteReceiptAndRejectsTamper(){var c=new MeetingCredentialCipher(Base64.getEncoder().encodeToString(new byte[32]));String sealed=c.seal("synthetic-credential","user|key|meeting|session|generation|fence");assertFalse(sealed.contains("synthetic-credential"));assertEquals("synthetic-credential",c.open(sealed,"user|key|meeting|session|generation|fence"));assertThrows(RuntimeException.class,()->c.open(sealed,"other-user|key|meeting|session|generation|fence"));assertThrows(RuntimeException.class,()->c.open(sealed.substring(1),"user|key|meeting|session|generation|fence"));}
    @Test void productionProviderRejectsArbitraryServers(){for(String url:List.of("http://127.0.0.1","wss://example.com","wss://a.livekit.cloud@evil.test","wss://a.livekit.cloud/path","wss://a.livekit.cloud?secret=x"))assertThrows(RuntimeException.class,()->new LiveKitMeetingProvider(url,key,secret).serverUrl());}
}
