package vn.utbridora.auth.freelance;
import org.springframework.stereotype.Component;import org.springframework.beans.factory.annotation.Value;import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;import org.springframework.scheduling.annotation.Scheduled;
/** Disabled by default; no SMTP inside business/claim transactions; never logs message bodies or credentials. */
@Component @ConditionalOnProperty(name="app.freelance.enabled",havingValue="true")
public class WorkspaceMailWorker {
 private vn.utbridora.auth.notifications.NotificationConfig notificationCenter;
 final WorkspaceMailQueue queue;final WorkspaceMailTransport transport;final boolean enabled;
 public WorkspaceMailWorker(WorkspaceMailQueue q,WorkspaceMailTransport t,@Value("${app.workspace-mail.worker-enabled:false}")boolean e){queue=q;transport=t;enabled=e;}
 @org.springframework.beans.factory.annotation.Autowired(required=false) void setNotificationCenter(vn.utbridora.auth.notifications.NotificationConfig notificationCenter){this.notificationCenter=notificationCenter;}
 @Scheduled(fixedDelay=3000)public void tick(){if(enabled&&(notificationCenter==null||!notificationCenter.enabled()))for(int i=0;i<5&&runOne();i++){} }
 public boolean runOne(){var lease=queue.claim();if(lease==null)return false;var send=queue.prepare(lease);if(send==null)return true;boolean accepted=false;try{transport.send(send.email(),send.messageId(),send.resourceType(),send.resourceId());accepted=true;}catch(RuntimeException unavailable){/* bounded retry; SMTP may already have accepted before timeout */}queue.finish(lease,accepted);return true;}
}
