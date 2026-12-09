package vn.utbridora.auth.meetings;

import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.util.*;
import javax.crypto.Cipher;
import javax.crypto.spec.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;
import static vn.utbridora.auth.operations.WorkflowValues.*;

/** Dedicated key, never the activation/SMTP key. AAD binds user/key/meeting/session/generation/fence. */
@Component @ConditionalOnProperty(name="app.meetings.media-enabled",havingValue="true")
public class MeetingCredentialCipher {
    private final byte[] key;private final SecureRandom random=new SecureRandom();
    public MeetingCredentialCipher(@Value("${app.meetings.credential-key:}")String encoded){try{key=Base64.getDecoder().decode(encoded);if(key.length!=32)throw new IllegalArgumentException();}catch(Exception invalid){throw new IllegalStateException("Meeting credential encryption key must be configured separately");}}
    public String seal(String plain,String aad){try{byte[] nonce=new byte[12];random.nextBytes(nonce);var c=cipher(Cipher.ENCRYPT_MODE,nonce,aad);byte[] encrypted=c.doFinal(plain.getBytes(StandardCharsets.UTF_8));return Base64.getEncoder().encodeToString(nonce)+"."+Base64.getEncoder().encodeToString(encrypted);}catch(Exception e){throw failure(503,"DEPENDENCY_UNAVAILABLE");}}
    public String open(String encoded,String aad){try{String[] parts=encoded.split("\\.",-1);if(parts.length!=2)throw new IllegalArgumentException();var c=cipher(Cipher.DECRYPT_MODE,Base64.getDecoder().decode(parts[0]),aad);return new String(c.doFinal(Base64.getDecoder().decode(parts[1])),StandardCharsets.UTF_8);}catch(Exception invalid){throw failure(409,"JOIN_CREDENTIAL_EXPIRED");}}
    private Cipher cipher(int mode,byte[] nonce,String aad)throws Exception{var c=Cipher.getInstance("AES/GCM/NoPadding");c.init(mode,new SecretKeySpec(key,"AES"),new GCMParameterSpec(128,nonce));c.updateAAD(("MEETING_JOIN_V1|"+aad).getBytes(StandardCharsets.UTF_8));return c;}
}
