package vn.utbridora.auth.tokens;

import java.util.UUID;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;
import jakarta.annotation.PreDestroy;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
public class ActivationMailWorker {
    private final ActivationMailQueue queue;private final ActivationMailCipher cipher;private final EmailService email;private final boolean enabled;
    private final ExecutorService executor=Executors.newFixedThreadPool(2,Thread.ofPlatform().daemon().name("activation-mail-",0).factory());
    private final AtomicInteger busy=new AtomicInteger();
    public ActivationMailWorker(ActivationMailQueue queue,ActivationMailCipher cipher,EmailService email,@Value("${app.onboarding.mail.worker-enabled:false}") boolean enabled) {this.queue=queue;this.cipher=cipher;this.email=email;this.enabled=enabled;}
    @Scheduled(fixedDelay=1000) public void tick() {
        if(!enabled) return;
        try {queue.preparePublicationNotices();}
        catch(RuntimeException unavailable) { /* Optional directory notices fail closed; existing mail claims continue. */ }
        for(int i=0;i<2;i++) {
            if(busy.incrementAndGet()>2) {busy.decrementAndGet();break;}
            executor.execute(()->{try {for(int n=0;n<10;n++) {
                var d=queue.claim(UUID.randomUUID().toString());if(d==null) break;
                String error=null;boolean permanent=false;
                try {if(d.template().equals("NETWORK_EVENT_V1")){if(!queue.currentNetworkNotice(d))throw new org.springframework.mail.MailParseException("Network notice no longer eligible");email.networkNotice(d.email(),d.messageId(),queue.networkNoticeLink(d.id()));}else if(d.template().equals("PARTNER_PUBLICATION_INVITE_V1")){if(!queue.currentPublicationNotice(d))throw new org.springframework.mail.MailParseException("Publication notice is no longer eligible");email.partnerPublication(d.email(),d.messageId(),queue.publicationInvitationId(d.id()),queue.publicationOrganizationId(d.id()));}else if(d.template().equals("ORG_EXISTING_LOGIN_V1")) email.organizationLogin(d.email(),d.messageId());else if(ActivationMailQueue.isOrganizationNotice(d.template())) email.organizationStatus(d.email(),d.messageId());else {String token=cipher.decrypt(d.payload(),d.claimId(),d.generation(),d.id(),d.template());if(d.template().equals("ORG_MEMBER_INVITE_V1")) email.organizationMember(d.email(),token,d.messageId(),queue.memberInvitationId(d.id()),queue.memberInvitationVersion(d.id()));else if(d.template().equals("ORG_EMAIL_VERIFY_V1")) email.organizationProof(d.email(),token,d.messageId());else if(d.template().equals("STUDENT_ACTIVATION_V1")) email.activation(d.email(),token,d.messageId());else throw new org.springframework.mail.MailParseException("Unsupported private mail template");}}
                catch(vn.utbridora.auth.operations.OperationFailure key) {error="TRANSPORT_KEY_UNAVAILABLE";}
                catch(org.springframework.mail.MailAuthenticationException | org.springframework.mail.MailParseException rejected) {error="SMTP_PERMANENT";permanent=true;}
                catch(RuntimeException unavailable) {error="SMTP_TEMPORARY";}
                queue.complete(d,error,permanent);
            }} catch(RuntimeException unavailable) { /* Durable leases recover without logging payloads. */ }
            finally {busy.decrementAndGet();}});
        }
    }
    @PreDestroy public void close() {executor.shutdownNow();}
}
