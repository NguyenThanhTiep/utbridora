package vn.utbridora.auth.tokens;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;

@Service
public class EmailService {
    private final JavaMailSender sender;
    private final String publicUrl;
    private final String mailFrom;
    public EmailService(JavaMailSender sender,@Value("${app.public-url}") String publicUrl,
                        @Value("${app.mail-from}") String mailFrom){
        this.sender=sender; this.publicUrl=publicUrl.replaceAll("/+$", "");
        this.mailFrom=mailFrom;
    }
    public void invite(String to,String token) {
        send(to,"UT.Bridora - Invitation", "Open this link to activate your account (expires in 48h):\n"
            + publicUrl + "/accept-invitation#token=" + token);
    }
    public void reset(String to,String token) {
        send(to,"UT.Bridora - Password reset", "Open this link to reset your password (expires in 30m):\n"
            + publicUrl + "/reset-password#token=" + token);
    }
    public void activation(String to,String token,String messageId) {activation(to,token,messageId,false);}
    public void organizationProof(String to,String token,String messageId) {activation(to,token,messageId,true);}
    public void organizationLogin(String to,String messageId) {
        organizationNotice(to,messageId,true);
    }
    public void organizationStatus(String to,String messageId) {organizationNotice(to,messageId,false);}
    public void networkNotice(String to,String messageId,String link){
        String uuid="[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}";
        if(link==null||!link.matches("/(partners/connections/"+uuid+"\\?workspace="+uuid+"|(?:partners|admin)/review-cases/"+uuid+")"))throw new org.springframework.mail.MailParseException("Invalid network notice target");
        try{var message=new jakarta.mail.internet.MimeMessage((jakarta.mail.Session)null){@Override protected void updateMessageID()throws jakarta.mail.MessagingException{setHeader("Message-ID","<"+java.util.UUID.fromString(messageId)+"@activation.utbridora>");}};message.setFrom(mailFrom);message.setRecipients(jakarta.mail.Message.RecipientType.TO,to);message.setSubject("UT.Bridora - Cập nhật mạng lưới đối tác","UTF-8");message.setText("Có cập nhật cần xem trong mạng lưới đối tác. Hãy đăng nhập để xem nội dung theo quyền hiện hành. Liên kết không cấp quyền hoặc xác nhận hợp tác:\n"+publicUrl+link,"UTF-8");sender.send(message);}catch(jakarta.mail.MessagingException invalid){throw new org.springframework.mail.MailParseException("Network notice could not be constructed");}
    }
    public void partnerPublication(String to,String messageId,String invitationId,String organizationId){
        try{var message=new jakarta.mail.internet.MimeMessage((jakarta.mail.Session)null){@Override protected void updateMessageID()throws jakarta.mail.MessagingException{setHeader("Message-ID","<"+java.util.UUID.fromString(messageId)+"@activation.utbridora>");}};message.setFrom(mailFrom);message.setRecipients(jakarta.mail.Message.RecipientType.TO,to);message.setSubject("UT.Bridora - Mời giới thiệu tổ chức trong mạng lưới","UTF-8");message.setText("Bạn có thể đăng nhập để xem lời mời và tự lựa chọn nội dung, nhóm người xem trước khi công bố hồ sơ. Bỏ qua hoặc từ chối không làm công bố dữ liệu. Liên kết này không cấp quyền đại diện:\n"+publicUrl+"/partners/manage?workspace="+java.util.UUID.fromString(organizationId)+"&invitation="+java.util.UUID.fromString(invitationId),"UTF-8");sender.send(message);}catch(jakarta.mail.MessagingException invalid){throw new org.springframework.mail.MailParseException("Publication notice could not be constructed");}
    }
    private void organizationNotice(String to,String messageId,boolean login) {
        try {
            var message=new jakarta.mail.internet.MimeMessage((jakarta.mail.Session)null) {
                @Override protected void updateMessageID() throws jakarta.mail.MessagingException {setHeader("Message-ID","<"+java.util.UUID.fromString(messageId)+"@activation.utbridora>");}
            };
            message.setFrom(mailFrom);message.setRecipients(jakarta.mail.Message.RecipientType.TO,to);
            message.setSubject("UT.Bridora - Organization registration","UTF-8");
            message.setText((login?"Sign in with your existing account, then request an organization email verification link:\n":"Your organization application has been updated. Sign in to view its status:\n")+publicUrl+"/onboarding","UTF-8");sender.send(message);
        }catch(jakarta.mail.MessagingException invalid) {throw new org.springframework.mail.MailParseException("Organization mail could not be constructed");}
    }
    public void organizationMember(String to,String token,String messageId,String invitationId) {
        organizationMember(to,token,messageId,invitationId,1);
    }
    public void organizationMember(String to,String token,String messageId,String invitationId,long version) {activationAt(to,token+"&version="+version,messageId,true,"/onboarding/member-invitations/"+java.util.UUID.fromString(invitationId)+"#token=");}
    private void activation(String to,String token,String messageId,boolean org) {activationAt(to,token,messageId,org,org?"/xac-thuc-email-to-chuc#token=":"/accept-invitation#token=");}
    private void activationAt(String to,String token,String messageId,boolean org,String route) {
        try {
            var message=new jakarta.mail.internet.MimeMessage((jakarta.mail.Session)null) {
                @Override protected void updateMessageID() throws jakarta.mail.MessagingException {setHeader("Message-ID","<"+java.util.UUID.fromString(messageId)+"@activation.utbridora>");}
            };
            message.setFrom(mailFrom);message.setRecipients(jakarta.mail.Message.RecipientType.TO,to);
            message.setSubject(org?"UT.Bridora - Organization email verification":"UT.Bridora - Student activation","UTF-8");
            message.setText("Open this link (expires in 48h):\n"+publicUrl+route+token,"UTF-8");
            sender.send(message);
        } catch(jakarta.mail.MessagingException invalid) {throw new org.springframework.mail.MailParseException("Activation mail could not be constructed");}
    }
    private void send(String to,String subject,String content) {
        SimpleMailMessage mail=new SimpleMailMessage();
        mail.setFrom(mailFrom);mail.setTo(to);mail.setSubject(subject);mail.setText(content);
        sender.send(mail);
    }
}
