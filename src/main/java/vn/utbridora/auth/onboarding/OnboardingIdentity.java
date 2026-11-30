package vn.utbridora.auth.onboarding;

import java.time.*;
import java.util.*;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;
import tools.jackson.databind.JsonNode;
import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.core.PasswordPolicy;
import vn.utbridora.auth.security.AppPrincipal;
import vn.utbridora.auth.tokens.*;
import static vn.utbridora.auth.operations.WorkflowValues.*;

@Service
public class OnboardingIdentity {
    public static final Map<String,String> ACCEPTED=Map.of("message","Nếu có thể tiếp tục, hướng dẫn sẽ được gửi qua email. Tài khoản đã có hãy đăng nhập để xác thực email.");
    private final JdbcTemplate jdbc;private final InvitationClaims claims;private final ActivationMailCipher cipher;
    private final PasswordEncoder passwords;private final AuditService audit;private final Clock clock;private final vn.utbridora.auth.operations.OperationLedger ledger;
    public OnboardingIdentity(JdbcTemplate jdbc,InvitationClaims claims,ActivationMailCipher cipher,PasswordEncoder passwords,AuditService audit,@Qualifier("onboardingClock") Clock clock,vn.utbridora.auth.operations.OperationLedger ledger) {
        this.jdbc=jdbc;this.claims=claims;this.cipher=cipher;this.passwords=passwords;this.audit=audit;this.clock=clock;this.ledger=ledger;
    }
    @Transactional @SuppressWarnings("unchecked") public Map<String,String> start(Authentication auth,String key) {
        if(auth==null || !(auth.getPrincipal() instanceof AppPrincipal p))throw failure(401,"SESSION_EXPIRED");
        claims.lockEmail(p.getUsername());String user=current(auth);
        return ledger.execute(new vn.utbridora.auth.operations.OperationLedger.Command(user,null,"ORG_EMAIL_PROOF_START",key,Map.of(),202),Map.class,()->issue(p.getUsername(),auth,false),m->null);
    }
    @Transactional(propagation=Propagation.MANDATORY)
    public String current(Authentication auth) {
        if(auth==null || !(auth.getPrincipal() instanceof AppPrincipal p) || !auth.isAuthenticated())throw failure(401,"SESSION_EXPIRED");
        if(jdbc.queryForList("SELECT id FROM users WHERE id=? AND status='ACTIVE' AND security_version=? AND (locked_until IS NULL OR locked_until<=?) FOR SHARE",String.class,p.userId(),p.securityVersion(),utc(clock.instant())).isEmpty())throw failure(401,"SESSION_EXPIRED");
        return p.userId();
    }
    @Transactional public Map<String,String> issue(String email,Authentication auth,boolean resend) {
        cipher.requireReady();
        var c=claims.lockEmail(email);String expected=null;
        var users=jdbc.queryForList("SELECT id,status FROM users WHERE email=? FOR UPDATE",c.email());
        if(auth!=null) {
            expected=current(auth);
            if(users.isEmpty() || !expected.equals(users.getFirst().get("id")))throw failure(403,"ACCESS_DENIED");
            if(!jdbc.queryForList("SELECT id FROM org_email_proofs WHERE user_id=? AND email_canonical=?",String.class,expected,c.email()).isEmpty())return ACCEPTED;
        } else if(!users.isEmpty()) {
            if("ACTIVE".equals(users.getFirst().get("status"))) {
                // Non-secret login instruction. No credential or legacy invitation is changed.
                String event=UUID.randomUUID().toString();
                jdbc.update("INSERT INTO org_notification_outbox(id,event_id,recipient_user_id,recipient_email,template_code,state,created_at) VALUES(?,?,?,?,'ORG_EXISTING_LOGIN_V1','QUEUED',?)",UUID.randomUUID().toString(),event,users.getFirst().get("id"),c.email(),utc(clock.instant()));
            }
            return ACCEPTED;
        }
        boolean newIdentity=expected==null;
        if(c.state().equals("REVIEW_REQUIRED") || c.state().equals("PENDING") && !(c.context().equals("ORG_REG") || c.context().equals("LEGACY")&&c.token()==null))return ACCEPTED;
        Instant now=clock.instant();
        var previous=jdbc.queryForList("SELECT * FROM org_onboarding_challenges WHERE claim_id=? AND purpose='ORG_EMAIL_VERIFY' ORDER BY generation DESC LIMIT 1 FOR UPDATE",c.id());
        if(!previous.isEmpty()) {
            Instant issued=time(previous.getFirst().get("created_at"));
            if(now.isBefore(issued.plusSeconds(300)))return ACCEPTED;
        }
        if(resend && jdbc.queryForObject("SELECT COUNT(*) FROM activation_mail_outbox WHERE claim_id=? AND template_code='ORG_EMAIL_VERIFY_V1' AND issuance_reason='MANUAL_RESEND' AND created_at>?",Long.class,c.id(),utc(now.minusSeconds(86400)))>=3)return ACCEPTED;
        // Keep the historical owner/context/current token of an ACTIVE identity intact.
        if(!newIdentity && c.token()!=null && jdbc.queryForObject("SELECT COUNT(*) FROM one_time_tokens WHERE id=? AND purpose<>'ORG_EMAIL_VERIFY' AND consumed_at IS NULL AND revoked_at IS NULL",Long.class,c.token())>0)return ACCEPTED;
        jdbc.update("UPDATE one_time_tokens SET revoked_at=?,revocation_reason='TOKEN_REPLACED' WHERE claim_id=? AND purpose='ORG_EMAIL_VERIFY' AND consumed_at IS NULL AND revoked_at IS NULL",utc(now),c.id());
        jdbc.update("UPDATE org_onboarding_challenges SET state='REVOKED',version=version+1 WHERE claim_id=? AND purpose='ORG_EMAIL_VERIFY' AND state='PENDING'",c.id());
        jdbc.update("UPDATE activation_mail_outbox SET state='SUPERSEDED',encrypted_payload=NULL,key_id=NULL,nonce=NULL,tag=NULL,lease_owner=NULL,lease_until=NULL,version=version+1 WHERE claim_id=? AND template_code='ORG_EMAIL_VERIFY_V1' AND state IN ('QUEUED','RETRY_WAIT','SENDING')",c.id());
        long generation=Math.max(c.generation(),previous.isEmpty()?0:((Number)previous.getFirst().get("generation")).longValue())+1;
        if(generation>9_007_199_254_740_991L)throw failure(409,"VERSION_CONFLICT");
        String token=UUID.randomUUID().toString(),challenge=UUID.randomUUID().toString(),mail=UUID.randomUUID().toString(),raw=TokenCodec.generate();
        var sealed=cipher.encrypt(raw,c.id(),generation,mail,"ORG_EMAIL_VERIFY_V1");
        jdbc.update("INSERT INTO one_time_tokens(id,token_hash,purpose,user_id,email,expires_at,created_at,issued_at,claim_id,generation) VALUES(?,?,'ORG_EMAIL_VERIFY',?,?,?,?,?,?,?)",token,TokenCodec.hash(raw),expected,c.email(),utc(now.plusSeconds(172800)),utc(now),utc(now),c.id(),generation);
        jdbc.update("INSERT INTO org_onboarding_challenges(id,claim_id,expected_user_id,token_id,purpose,generation,state,created_at,expires_at) VALUES(?,?,?,?,'ORG_EMAIL_VERIFY',?,'PENDING',?,?)",challenge,c.id(),expected,token,generation,utc(now),utc(now.plusSeconds(172800)));
        jdbc.update("INSERT INTO activation_mail_outbox(id,message_id,claim_id,token_id,generation,template_code,state,issuance_reason,operation_id,initiated_by,encrypted_payload,key_id,nonce,tag,created_at) VALUES(?,?,?,?,?,'ORG_EMAIL_VERIFY_V1','QUEUED',?,?,?,?,?,?,?,?)",mail,mail,c.id(),token,generation,resend?"MANUAL_RESEND":"INITIAL",UUID.randomUUID().toString(),expected,sealed.ciphertext(),sealed.keyId(),sealed.nonce(),sealed.tag(),utc(now));
        if(newIdentity)jdbc.update("UPDATE invitation_claims SET context_kind='ORG_REG',generation=?,current_token_id=?,last_issued_at=?,version=version+1,updated_at=? WHERE id=?",generation,token,utc(now),utc(now),c.id());
        return ACCEPTED;
    }
    @Transactional(isolation=Isolation.READ_COMMITTED)
    public Map<String,String> accept(JsonNode input,Authentication auth) {
        String hash=TokenCodec.hash(input.get("token").asString());
        var candidates=jdbc.queryForList("SELECT claim_id FROM one_time_tokens WHERE token_hash=? AND purpose='ORG_EMAIL_VERIFY'",String.class,hash);
        if(candidates.isEmpty())throw failure(422,"TOKEN_INVALID");
        var c=claims.lock(candidates.getFirst());
        var users=jdbc.queryForList("SELECT id,status FROM users WHERE email=? FOR UPDATE",c.email());
        var token=jdbc.queryForMap("SELECT * FROM one_time_tokens WHERE token_hash=? AND purpose='ORG_EMAIL_VERIFY' FOR UPDATE",hash);
        var challenge=jdbc.queryForMap("SELECT * FROM org_onboarding_challenges WHERE token_id=? FOR UPDATE",token.get("id"));
        if(token.get("consumed_at")!=null)throw failure(409,"TOKEN_ALREADY_USED");
        if(token.get("revoked_at")!=null || !"PENDING".equals(challenge.get("state")))throw failure(409,"TOKEN_REVOKED");
        Instant now=clock.instant();if(!now.isBefore(time(token.get("expires_at"))))throw failure(422,"TOKEN_EXPIRED");
        String user=(String)challenge.get("expected_user_id");
        if(user!=null) {
            if(!user.equals(current(auth)))throw failure(403,"ACCESS_DENIED");
            if(!input.get("displayName").isNull() || !input.get("newPassword").isNull())throw failure(400,"SCHEMA_VALIDATION");
        } else {
            if(!users.isEmpty() || !c.context().equals("ORG_REG") || !c.state().equals("PENDING") || !Objects.equals(c.token(),token.get("id")))throw failure(409,"ACTIVATION_NOT_PENDING");
            if(input.get("displayName").isNull() || input.get("newPassword").isNull())throw failure(400,"SCHEMA_VALIDATION");
            String password=input.get("newPassword").asString();
            try {PasswordPolicy.requireValid(password);}catch(IllegalArgumentException invalid) {throw failure(422,"PASSWORD_POLICY_VIOLATION");}
            user=UUID.randomUUID().toString();
            jdbc.update("INSERT INTO users(id,email,password_hash,display_name,status,security_version,failed_attempts,created_at,updated_at) VALUES(?,?,?,?,'ACTIVE',0,0,?,?)",user,c.email(),passwords.encode(password),input.get("displayName").asString(),utc(now),utc(now));
            jdbc.update("UPDATE invitation_claims SET claim_state='ACTIVATED',user_id=?,version=version+1,updated_at=? WHERE id=?",user,utc(now),c.id());
        }
        jdbc.update("UPDATE one_time_tokens SET consumed_at=? WHERE id=?",utc(now),token.get("id"));
        jdbc.update("UPDATE org_onboarding_challenges SET state='CONSUMED',consumed_at=?,version=version+1 WHERE id=?",utc(now),challenge.get("id"));
        jdbc.update("INSERT INTO org_email_proofs VALUES(?,?,?,?,?)",UUID.randomUUID().toString(),user,c.email(),challenge.get("id"),utc(now));
        jdbc.update("UPDATE activation_mail_outbox SET state='CANCELLED',encrypted_payload=NULL,key_id=NULL,nonce=NULL,tag=NULL,lease_owner=NULL,lease_until=NULL,version=version+1 WHERE token_id=? AND state IN ('QUEUED','RETRY_WAIT','SENDING')",token.get("id"));
        audit.workflow(user,"ORG_EMAIL_VERIFIED",challenge.get("id").toString(),null,Map.of());
        return Map.of("message","Email đã được xác thực. Hãy đăng nhập để khám phá đối tác hoặc gửi hồ sơ tổ chức khi bạn sẵn sàng.");
    }
    @Transactional(readOnly=true) public Map<String,Object> status(Authentication auth) {
        String user=current(auth);boolean proof=hasProof(user);
        long count=jdbc.queryForObject("SELECT COUNT(*) FROM organization_applications WHERE owner_user_id=? AND state IN ('DRAFT','SUBMITTED','NEEDS_CHANGES')",Long.class,user);
        return Map.of("emailVerifiedForOnboarding",proof,"canCreateApplication",proof,"pendingApplications",count,"observedAt",clock.instant());
    }
    public boolean hasProof(String user) {return jdbc.queryForObject("SELECT COUNT(*) FROM org_email_proofs p JOIN users u ON u.id=p.user_id AND u.email=p.email_canonical WHERE u.id=?",Long.class,user)>0;}
    public static Instant time(Object o) {return (o instanceof java.sql.Timestamp t?t.toLocalDateTime():(LocalDateTime)o).toInstant(ZoneOffset.UTC);}
}
