package vn.utbridora.auth.collaboration;

import java.io.IOException;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicBoolean;
import jakarta.annotation.PreDestroy;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.*;
import org.springframework.security.core.Authentication;
import org.springframework.session.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;
import static vn.utbridora.auth.operations.WorkflowValues.*;

/** Bounded SSE transport. Polls only committed metadata; no provider or SMTP work. */
@RestController @ConditionalOnProperty(name="app.collaboration.enabled",havingValue="true")
public class CollaborationStreamController {
    private final CollaborationEvents events;private final SessionRepository<? extends Session> sessions;
    private final ScheduledExecutorService workers=Executors.newScheduledThreadPool(2,r->{var t=new Thread(r,"collaboration-events");t.setDaemon(true);return t;});
    private final Map<String,Subscription> active=new HashMap<>();
    public CollaborationStreamController(CollaborationEvents events,SessionRepository<? extends Session> sessions){this.events=events;this.sessions=sessions;}
    @GetMapping(value="/api/v1/realtime/events",produces=MediaType.TEXT_EVENT_STREAM_VALUE)
    public ResponseEntity<SseEmitter> stream(Authentication auth,@RequestHeader(value="Last-Event-ID",required=false) String cursor,HttpServletRequest request){
        var session=request.getSession(false);if(session==null)throw failure(401,"SESSION_EXPIRED");
        var start=events.start(auth,cursor);var subscription=new Subscription(auth,session.getId(),start);
        synchronized(active){if(active.size()>=128||active.values().stream().filter(s->s.user.equals(subscription.user)).count()>=2)throw new vn.utbridora.auth.operations.OperationFailure(429,"RATE_LIMITED","Vui lòng thử lại sau.",5);active.put(subscription.id,subscription);}
        subscription.emitter.onCompletion(subscription::release);subscription.emitter.onTimeout(subscription::close);subscription.emitter.onError(e->subscription.release());
        try{subscription.emitter.send(SseEmitter.event().comment("connected").reconnectTime(3000));subscription.task=workers.scheduleWithFixedDelay(subscription::tick,0,1,TimeUnit.SECONDS);if(subscription.closed.get())subscription.task.cancel(false);}
        catch(IOException failure){subscription.close();}
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).header("X-Accel-Buffering","no").body(subscription.emitter);
    }
    @PreDestroy void stop(){List<Subscription> all;synchronized(active){all=List.copyOf(active.values());}all.forEach(Subscription::close);workers.shutdownNow();}
    private final class Subscription {
        final String id=UUID.randomUUID().toString(),user,sessionId;final Authentication auth;final SseEmitter emitter=new SseEmitter(300_000L);final AtomicBoolean closed=new AtomicBoolean();
        long after,heartbeat=System.nanoTime();Set<String> watched;volatile ScheduledFuture<?> task;
        Subscription(Authentication auth,String sessionId,CollaborationEvents.Start start){this.auth=auth;this.user=actor(auth);this.sessionId=sessionId;after=start.after();watched=start.watched();}
        void tick(){
            if(closed.get())return;
            try{
                var session=sessions.findById(sessionId);if(session==null||session.isExpired()){close();return;}
                var batch=events.poll(auth,after,watched);if(batch.revoked()){close();return;}
                for(var event:batch.events())emitter.send(SseEmitter.event().id(event.id()).name(event.type()).data(event,MediaType.APPLICATION_JSON));
                after=batch.after();watched=batch.watched();
                if(System.nanoTime()-heartbeat>=TimeUnit.SECONDS.toNanos(25)){emitter.send(SseEmitter.event().comment("heartbeat"));heartbeat=System.nanoTime();}
            }catch(Exception unavailable){close();} // No raw exception/session/token details in logs or event payloads.
        }
        void release(){if(closed.compareAndSet(false,true)){var scheduled=task;if(scheduled!=null)scheduled.cancel(false);synchronized(active){active.remove(id);}}}
        void close(){release();emitter.complete();}
    }
}
