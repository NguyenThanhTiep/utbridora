package vn.utbridora.auth.notifications;

import java.net.URI;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import vn.utbridora.auth.meetings.MeetingNotifications;

/** Runs only when explicitly activated. SMTP is outside all source/projection/claim transactions. */
@Component
public class NotificationWorker {
    final NotificationConfig config;final NotificationProjection projection;final NotificationReminders reminders;
    final NotificationMailQueue queue;final JavaMailSender mail;final ObjectProvider<MeetingNotifications> meetings;
    public NotificationWorker(NotificationConfig c,NotificationProjection p,NotificationReminders r,NotificationMailQueue q,JavaMailSender m,ObjectProvider<MeetingNotifications> meetings){config=c;projection=p;reminders=r;queue=q;mail=m;this.meetings=meetings;}
    @Scheduled(fixedDelayString="${app.notification-center.delay-ms:3000}") public void tick(){
        if(!config.enabled()||!config.workerEnabled())return;
        meetings.ifAvailable(MeetingNotifications::deliverDue);projection.project();reminders.run();
        if(config.mailEnabled())for(int i=0;i<5&&runOne();i++){}
    }
    public boolean runOne(){var lease=queue.claim();if(lease==null)return false;var send=queue.prepare(lease);if(send==null)return true;
        boolean accepted=false;try{send(send);accepted=true;}catch(RuntimeException unavailable){/* Receipt records the bounded failure; no addresses or message content are logged. */}queue.finish(lease,accepted);return true;
    }
    void send(NotificationMailQueue.Send send){
        URI origin=URI.create(config.publicUrl());
        boolean local=config.localPreview()&&"http".equals(origin.getScheme())&&java.util.Set.of("localhost","127.0.0.1","[::1]").contains(origin.getHost());
        if((!"https".equals(origin.getScheme())&&!local)||origin.getHost()==null||origin.getUserInfo()!=null||origin.getQuery()!=null||origin.getFragment()!=null||!send.href().startsWith("/")||send.href().startsWith("//"))throw new IllegalStateException("Unreviewed email origin");
        try{
            var message=new jakarta.mail.internet.MimeMessage((jakarta.mail.Session)null){@Override protected void updateMessageID()throws jakarta.mail.MessagingException{setHeader("Message-ID","<"+send.messageId()+"@notifications.utbridora>");}};
            message.setFrom(config.from());message.setRecipients(jakarta.mail.Message.RecipientType.TO,send.email());
            message.setSubject("UT.Bridora - "+send.title(),"UTF-8");
            message.setText(send.title()+"\nHãy đăng nhập để xem cập nhật và việc cần xử lý theo quyền hiện hành:\n"+config.publicUrl()+send.href()+"\n\nEmail được gửi tự động theo công việc liên quan. Liên kết không cấp thêm quyền truy cập.","UTF-8");mail.send(message);
        }catch(jakarta.mail.MessagingException error){throw new org.springframework.mail.MailParseException("Notification message could not be constructed");}
    }
}
