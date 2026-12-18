package vn.utbridora.auth.meetings;

import java.net.URI;
import java.time.*;
import java.util.*;
import io.livekit.server.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;
import static vn.utbridora.auth.operations.WorkflowValues.*;

/** Pinned official JVM SDK. No project-wide listing, recording, agents or participant data channels. */
@Component @ConditionalOnProperty(name="app.meetings.media-enabled",havingValue="true")
public class LiveKitMeetingProvider implements MeetingProvider {
    private final String url,key,secret;
    public LiveKitMeetingProvider(@Value("${app.meetings.livekit.url:}")String url,@Value("${app.meetings.livekit.key:}")String key,@Value("${app.meetings.livekit.secret:}")String secret){this.url=url;this.key=key;this.secret=secret;}
    private void configured(){
        try{var u=URI.create(url);if(!"wss".equals(u.getScheme())||u.getHost()==null||!u.getHost().endsWith(".livekit.cloud")||u.getUserInfo()!=null||u.getPort()!=-1||!Set.of("","/").contains(u.getPath())||u.getQuery()!=null||u.getFragment()!=null||key.isBlank()||secret.length()<20)throw new IllegalArgumentException();}
        catch(Exception invalid){throw failure(503,"DEPENDENCY_UNAVAILABLE");}
    }
    private RoomServiceClient client(){configured();return RoomServiceClient.createClient(url,key,secret,()->new okhttp3.OkHttpClient.Builder().connectTimeout(Duration.ofSeconds(5)).callTimeout(Duration.ofSeconds(12)).readTimeout(Duration.ofSeconds(10)).followRedirects(false).followSslRedirects(false).retryOnConnectionFailure(false).build());}
    private static <T>T execute(retrofit2.Call<T> call){try{var r=call.execute();if(!r.isSuccessful())throw failure(503,"MEDIA_PROVIDER_UNAVAILABLE");return r.body();}catch(java.io.IOException e){throw failure(503,"MEDIA_PROVIDER_UNAVAILABLE");}}
    public void create(String room){execute(client().createRoom(room,300,20));if(absent(room))throw failure(503,"MEDIA_PROVIDER_UNAVAILABLE");}
    public boolean absent(String room){return Objects.requireNonNull(execute(client().listRooms(List.of(room)))).isEmpty();}
    public void remove(String room,String identity,long cutoffSeconds){execute(client().removeParticipant(room,identity,cutoffSeconds));}
    public void delete(String room){if(!absent(room))execute(client().deleteRoom(room));}
    public String serverUrl(){configured();return url;}
    public String token(String room,String identity,Instant expiresAt){
        configured();var t=new AccessToken(key,secret);t.setIdentity(identity);t.setTtl(90_000);t.setNotBefore(Date.from(Instant.now().minusSeconds(2)));t.setExpiration(Date.from(expiresAt));
        t.addGrants(new RoomJoin(true),new RoomName(room),new CanPublish(true),new CanSubscribe(true),new CanPublishData(false),new CanPublishSources(List.of("camera","microphone","screen_share","screen_share_audio")),new RoomAdmin(false),new RoomCreate(false),new RoomList(false),new RoomRecord(false),new CanUpdateOwnMetadata(false));return t.toJwt();
    }
    public Event verify(String raw,String authorization){
        configured();try{
            // 0.16.0 verifies signature/body hash. Require bounded lifetime as a separate policy.
            var e=new WebhookReceiver(key,secret).receive(raw,authorization);
            var parts=authorization.replaceFirst("^Bearer ","").split("\\.",-1);if(parts.length!=3)throw new IllegalArgumentException();var claims=JSON.readTree(Base64.getUrlDecoder().decode(parts[1]));var exp=claims.get("exp");var now=Instant.now();
            if(exp==null||!exp.isIntegralNumber()||!now.isBefore(Instant.ofEpochSecond(exp.asLong()))||Instant.ofEpochSecond(exp.asLong()).isAfter(now.plusSeconds(600))||e.getId().isBlank()||e.getId().length()>128||e.getCreatedAt()<=0)throw new IllegalArgumentException();
            var occurred=Instant.ofEpochSecond(e.getCreatedAt());if(occurred.isBefore(now.minusSeconds(600))||occurred.isAfter(now.plusSeconds(60)))throw new IllegalArgumentException();
            return new Event(e.getId(),e.getEvent(),e.getRoom().getName(),e.hasParticipant()?e.getParticipant().getIdentity():null,occurred);
        }catch(Exception invalid){throw failure(401,"PROVIDER_SIGNATURE_INVALID");}
    }
}
