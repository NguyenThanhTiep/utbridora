package vn.utbridora.auth.tokens;

import java.time.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import org.springframework.beans.factory.annotation.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.utbridora.auth.audit.AuditService;
import static vn.utbridora.auth.operations.WorkflowValues.*;

/** Private durable transport. No SMTP in these transactions, no token in public/domain records. */
@Service
public class ActivationMailQueue {
    public record Dispatch(String id,String messageId,String claimId,long generation,String email,
        ActivationMailCipher.Encrypted payload,String slot,String owner,int attempt,String operation,String initiatedBy,String school,String template) {}
    private final JdbcTemplate jdbc;private final InvitationClaims claims;private final AuditService audit;private final Clock clock;
    private final int perMinute;
    private final org.springframework.beans.factory.ObjectProvider<PublicationNoticePort> publicationNotices;
    private final org.springframework.beans.factory.ObjectProvider<NetworkNoticePort> networkNotices;
    @Transactional public boolean currentNetworkNotice(Dispatch d){return networkNotices!=null&&networkNotices.getIfAvailable()!=null&&networkNotices.getObject().current(d.id());}
    @Transactional public String networkNoticeLink(String id){return networkNotices.getObject().link(id); }
    @Transactional public String publicationOrganizationId(String notificationId){if(publicationNotices==null||publicationNotices.getIfAvailable()==null)throw failure(503,"DEPENDENCY_UNAVAILABLE");return publicationNotices.getObject().organization(notificationId);}
    public void preparePublicationNotices(){if(publicationNotices!=null)publicationNotices.ifAvailable(PublicationNoticePort::prepare);}
    @Transactional public boolean currentPublicationNotice(Dispatch d){return publicationNotices!=null&&publicationNotices.getIfAvailable()!=null&&publicationNotices.getObject().current(d.id());}
    @Transactional(readOnly=true)public String publicationInvitationId(String id){return publicationNotices.getObject().invitation(id);}
    public ActivationMailQueue(JdbcTemplate jdbc,InvitationClaims claims,AuditService audit,@Qualifier("onboardingClock") Clock clock,
        @Value("${app.onboarding.mail.dispatch-per-minute:60}") int perMinute,
        org.springframework.beans.factory.ObjectProvider<PublicationNoticePort> publicationNotices,
        org.springframework.beans.factory.ObjectProvider<NetworkNoticePort> networkNotices) {
        if(perMinute<5 || perMinute>300) throw new IllegalArgumentException("Activation dispatch limit must be 5..300");
        this.jdbc=jdbc;this.claims=claims;this.audit=audit;this.clock=clock;this.perMinute=perMinute;
        this.publicationNotices=publicationNotices;this.networkNotices=networkNotices;
    }
    @Transactional public Dispatch claim(String owner) {
        Instant now=clock.instant();
        // All dispatcher transactions lock budget/slot before claim/mail; two global slots across instances.
        for(String key:List.of("activation-global","activation-slot-1","activation-slot-2")) jdbc.update("INSERT INTO mail_dispatch_budget(budget_key,window_start) VALUES(?,?) ON DUPLICATE KEY UPDATE budget_key=budget_key",key,utc(now));
        var budget=jdbc.queryForMap("SELECT * FROM mail_dispatch_budget WHERE budget_key='activation-global' FOR UPDATE");
        if(!now.isBefore(time(budget.get("window_start")).plusSeconds(60))) {jdbc.update("UPDATE mail_dispatch_budget SET window_start=?,attempts=0,version=version+1 WHERE budget_key='activation-global'",utc(now));budget.put("attempts",0);}
        var slots=jdbc.queryForList("SELECT budget_key FROM mail_dispatch_budget WHERE budget_key IN ('activation-slot-1','activation-slot-2') AND (lease_until IS NULL OR lease_until<=?) ORDER BY budget_key LIMIT 1 FOR UPDATE SKIP LOCKED",String.class,utc(now));
        if(slots.isEmpty() || ((Number)budget.get("attempts")).intValue()>=perMinute) return null;
        var candidates=jdbc.queryForList("SELECT id,claim_id FROM activation_mail_outbox WHERE (state IN ('QUEUED','RETRY_WAIT') AND (next_attempt_at IS NULL OR next_attempt_at<=?)) OR (state='SENDING' AND lease_until<=?) ORDER BY created_at,id LIMIT 20",utc(now),utc(now));
        for(var candidate:candidates) {
            var claim=claims.lock(candidate.get("claim_id").toString());
            var status=jdbc.queryForList("SELECT status FROM users WHERE email=? FOR UPDATE",String.class,claim.email());
            var row=jdbc.queryForMap("SELECT * FROM activation_mail_outbox WHERE id=? FOR UPDATE",candidate.get("id"));
            String state=row.get("state").toString();
            if(!Set.of("QUEUED","RETRY_WAIT","SENDING").contains(state) || state.equals("SENDING") && row.get("lease_until")!=null && now.isBefore(time(row.get("lease_until")))) continue;
            boolean orgMail=Set.of("ORG_EMAIL_VERIFY_V1","ORG_MEMBER_INVITE_V1").contains(row.get("template_code"));
            if(orgMail && !orgCurrent(row)) {terminal(row,"CANCELLED");continue;}
            if(!orgMail && (!claim.state().equals("PENDING") || !status.isEmpty() && !status.getFirst().equals("PENDING_ACTIVATION"))) {
                terminal(row,"CANCELLED");
                if(!status.isEmpty() && !status.getFirst().equals("ACTIVE")) jdbc.update("UPDATE invitation_claims SET claim_state='REVIEW_REQUIRED',version=version+1,updated_at=? WHERE id=?",utc(now),claim.id());
                continue;
            }
            if(!orgMail && (((Number)row.get("generation")).longValue()!=claim.generation() || !Objects.equals(row.get("token_id"),claim.token()))) {terminal(row,"SUPERSEDED");continue;}
            var token=jdbc.queryForMap("SELECT * FROM one_time_tokens WHERE id=? FOR UPDATE",row.get("token_id"));
            if(token.get("consumed_at")!=null || token.get("revoked_at")!=null) {terminal(row,"CANCELLED");continue;}
            if(!now.isBefore(time(token.get("expires_at")))) {
                if(orgMail) {terminal(row,"CANCELLED");continue;}
                String operation=UUID.nameUUIDFromBytes(("activation-rotation|"+claim.id()+"|"+claim.generation()).getBytes(StandardCharsets.UTF_8)).toString();
                claims.issueRoster(claim,operation,(String)row.get("initiated_by"),"EXPIRED_BEFORE_DELIVERY");continue;
            }
            int attempts=((Number)row.get("attempt_count")).intValue();
            if(attempts>=4) {terminal(row,"FAILED");failureAudit(row,claim,"DELIVERY_UNKNOWN",true);continue;}
            if(state.equals("SENDING")) {
                jdbc.update("UPDATE activation_mail_outbox SET state='RETRY_WAIT',lease_owner=NULL,lease_until=NULL,next_attempt_at=?,version=version+1,last_error_class='DELIVERY_UNKNOWN' WHERE id=?",utc(now.plusSeconds(delay(row.get("template_code").toString(),attempts))),row.get("id"));continue;
            }
            String slot=slots.getFirst();int attempt=attempts+1;
            jdbc.update("UPDATE mail_dispatch_budget SET lease_owner=?,lease_until=?,version=version+1 WHERE budget_key=?",owner,utc(now.plusSeconds(60)),slot);
            jdbc.update("UPDATE mail_dispatch_budget SET attempts=attempts+1,version=version+1 WHERE budget_key='activation-global'");
            jdbc.update("UPDATE activation_mail_outbox SET state='SENDING',attempt_count=?,lease_owner=?,lease_until=?,next_attempt_at=NULL,version=version+1 WHERE id=?",attempt,owner,utc(now.plusSeconds(60)),row.get("id"));
            return new Dispatch(row.get("id").toString(),row.get("message_id").toString(),claim.id(),((Number)row.get("generation")).longValue(),claim.email(),new ActivationMailCipher.Encrypted((byte[])row.get("encrypted_payload"),(String)row.get("key_id"),(byte[])row.get("nonce"),(byte[])row.get("tag")),slot,owner,attempt,row.get("operation_id").toString(),(String)row.get("initiated_by"),claim.school(),row.get("template_code").toString());
        }
        return claimLogin(owner,slots.getFirst(),now);
    }
    @Transactional public void complete(Dispatch d,String error,boolean permanent) {
        var slot=jdbc.queryForMap("SELECT * FROM mail_dispatch_budget WHERE budget_key=? FOR UPDATE",d.slot());
        if(isOrganizationNotice(d.template())) {completeLogin(d,error,permanent,slot);return;}
        var claim=claims.lock(d.claimId());var rows=jdbc.queryForList("SELECT * FROM activation_mail_outbox WHERE id=? AND state='SENDING' AND lease_owner=? AND attempt_count=? FOR UPDATE",d.id(),d.owner(),d.attempt());
        if(rows.isEmpty()) return;var row=rows.getFirst();Instant now=clock.instant();
        if(!Objects.equals(slot.get("lease_owner"),d.owner()) || row.get("lease_until")==null || !now.isBefore(time(row.get("lease_until")))) return;
        if(Set.of("ORG_EMAIL_VERIFY_V1","ORG_MEMBER_INVITE_V1").contains(d.template()) ? !orgCurrent(row) : claim.generation()!=d.generation() || !claim.state().equals("PENDING")) terminal(row,"SUPERSEDED");
        else if(error==null) {
            terminal(row,"SENT");jdbc.update("UPDATE activation_mail_outbox SET sent_at=? WHERE id=?",utc(now),d.id());
            audit.workflow(d.initiatedBy(),"ACTIVATION_EMAIL_SENT",d.id(),d.school(),Map.of("messageId",d.messageId(),"attemptNo",d.attempt(),"operationId",d.operation()));
        } else {
            if(!Set.of("SMTP_TEMPORARY","SMTP_PERMANENT","TRANSPORT_KEY_UNAVAILABLE").contains(error)) error="SMTP_TEMPORARY";
            boolean done=permanent || d.attempt()>=4;
            if(done) terminal(row,"FAILED");
            else jdbc.update("UPDATE activation_mail_outbox SET state='RETRY_WAIT',next_attempt_at=?,lease_owner=NULL,lease_until=NULL,version=version+1 WHERE id=?",utc(now.plusSeconds(delay(d.template(),d.attempt()))),d.id());
            jdbc.update("UPDATE activation_mail_outbox SET last_error_class=? WHERE id=?",error,d.id());failureAudit(row,claim,error,done);
        }
        jdbc.update("UPDATE mail_dispatch_budget SET lease_owner=NULL,lease_until=NULL,version=version+1 WHERE budget_key=? AND lease_owner=?",d.slot(),d.owner());
    }
    private boolean orgCurrent(Map<String,Object> row) {
        if("ORG_MEMBER_INVITE_V1".equals(row.get("template_code")))return jdbc.queryForObject("SELECT COUNT(*) FROM org_member_invitations i JOIN invitation_claims c ON c.org_invitation_id=i.id AND c.context_kind='ORG_MEMBER' AND c.claim_state='PENDING' AND c.current_token_id=i.token_id JOIN organization_mandates d ON d.id=i.issuer_mandate_id AND d.version=i.issuer_mandate_version JOIN users u ON u.id=d.subject_user_id JOIN memberships m ON m.user_id=u.id AND m.organization_id=d.organization_id AND m.active=true JOIN organizations o ON o.id=d.organization_id WHERE i.token_id=? AND i.state='PENDING' AND i.expires_at>? AND d.state='ACTIVE' AND d.valid_from<=? AND ?<d.valid_until AND o.status='VERIFIED' AND u.status='ACTIVE' AND NOT EXISTS(SELECT 1 FROM network_emergency_restrictions r WHERE r.restriction_state='ACTIVE' AND (r.organization_id=o.id OR r.account_id=u.id OR r.mandate_id=d.id))",Long.class,row.get("token_id"),utc(clock.instant()),utc(clock.instant()),utc(clock.instant()))>0;
        return jdbc.queryForObject("SELECT COUNT(*) FROM org_onboarding_challenges c JOIN one_time_tokens t ON t.id=c.token_id LEFT JOIN users u ON u.id=c.expected_user_id WHERE c.token_id=? AND c.state='PENDING' AND t.consumed_at IS NULL AND t.revoked_at IS NULL AND (c.expected_user_id IS NULL OR u.status='ACTIVE' AND u.email=t.email)",Long.class,row.get("token_id"))==1;
    }
    @Transactional(readOnly=true) public String memberInvitationId(String mail){return jdbc.queryForObject("SELECT i.id FROM org_member_invitations i JOIN activation_mail_outbox o ON o.token_id=i.token_id WHERE o.id=? AND o.template_code='ORG_MEMBER_INVITE_V1'",String.class,mail);}
    @Transactional(readOnly=true) public long memberInvitationVersion(String mail){return jdbc.queryForObject("SELECT i.version FROM org_member_invitations i JOIN activation_mail_outbox o ON o.token_id=i.token_id WHERE o.id=?",Long.class,mail);}
    public static boolean isOrganizationNotice(String template) {return template.equals("NETWORK_EVENT_V1")||template.equals("PARTNER_PUBLICATION_INVITE_V1")||Set.of("ORG_EXISTING_LOGIN_V1","ORG_APPLICATION_SUBMITTED_V1","ORG_APPLICATION_WITHDRAWN_V1","ORG_APPLICATION_DECIDED_V1","ORG_STATUS_CHANGED_V1","ORG_MANDATE_REVOKED_V1","ORG_MEMBER_INVITED_V1","ORG_MEMBER_CHANGED_V1","ORG_NOMINATION_V1","ORG_NOMINATION_CHANGED_V1","ORG_EMERGENCY_APPLIED_V1","ORG_EMERGENCY_OVERDUE_V1").contains(template);}
    private Dispatch claimLogin(String owner,String slot,Instant now) {
        var rows=jdbc.queryForList("SELECT * FROM org_notification_outbox WHERE template_code IN ('NETWORK_EVENT_V1','PARTNER_PUBLICATION_INVITE_V1','ORG_EXISTING_LOGIN_V1','ORG_APPLICATION_SUBMITTED_V1','ORG_APPLICATION_WITHDRAWN_V1','ORG_APPLICATION_DECIDED_V1','ORG_STATUS_CHANGED_V1','ORG_MANDATE_REVOKED_V1','ORG_MEMBER_INVITED_V1','ORG_MEMBER_CHANGED_V1','ORG_NOMINATION_V1','ORG_NOMINATION_CHANGED_V1','ORG_EMERGENCY_APPLIED_V1','ORG_EMERGENCY_OVERDUE_V1') AND ((state IN ('QUEUED','RETRY_WAIT') AND (next_attempt_at IS NULL OR next_attempt_at<=?)) OR (state='SENDING' AND lease_until<=?)) ORDER BY created_at,id LIMIT 1 FOR UPDATE SKIP LOCKED",utc(now),utc(now));
        if(rows.isEmpty())return null;var row=rows.getFirst();int attempts=((Number)row.get("attempt_count")).intValue();
        if("NETWORK_EVENT_V1".equals(row.get("template_code"))&&(networkNotices==null||networkNotices.getIfAvailable()==null||!networkNotices.getObject().current(row.get("id").toString()))){jdbc.update("UPDATE org_notification_outbox SET state='CANCELLED',version=version+1 WHERE id=?",row.get("id"));return null;}
        if("PARTNER_PUBLICATION_INVITE_V1".equals(row.get("template_code"))&&(publicationNotices==null||publicationNotices.getIfAvailable()==null||!publicationNotices.getObject().current(row.get("id").toString()))){jdbc.update("UPDATE org_notification_outbox SET state='CANCELLED',version=version+1 WHERE id=?",row.get("id"));return null;}
        if(!"ORG_NOMINATION_V1".equals(row.get("template_code")) && jdbc.queryForObject("SELECT COUNT(*) FROM users WHERE id=? AND email=? AND status='ACTIVE'",Long.class,row.get("recipient_user_id"),row.get("recipient_email"))!=1) {
            jdbc.update("UPDATE org_notification_outbox SET state='CANCELLED',version=version+1 WHERE id=?",row.get("id"));return null;
        }
        if("SENDING".equals(row.get("state")))jdbc.update("INSERT INTO org_notification_attempts VALUES(?,?,?,?,?,?)",row.get("id"),row.get("retry_cycles"),attempts,attempts>=4?"FAILED":"RETRYABLE","DELIVERY_UNKNOWN",utc(now));
        if(attempts>=4) {jdbc.update("UPDATE org_notification_outbox SET state='FAILED',lease_owner=NULL,lease_until=NULL,version=version+1 WHERE id=?",row.get("id"));return null;}
        if("SENDING".equals(row.get("state"))) {jdbc.update("UPDATE org_notification_outbox SET state='RETRY_WAIT',lease_owner=NULL,lease_until=NULL,next_attempt_at=?,version=version+1 WHERE id=?",utc(now.plusSeconds(delay(row.get("template_code").toString(),attempts))),row.get("id"));return null;}
        jdbc.update("UPDATE mail_dispatch_budget SET lease_owner=?,lease_until=?,version=version+1 WHERE budget_key=?",owner,utc(now.plusSeconds(60)),slot);
        jdbc.update("UPDATE mail_dispatch_budget SET attempts=attempts+1,version=version+1 WHERE budget_key='activation-global'");
        jdbc.update("UPDATE org_notification_outbox SET state='SENDING',attempt_count=attempt_count+1,lease_owner=?,lease_until=?,next_attempt_at=NULL,version=version+1 WHERE id=?",owner,utc(now.plusSeconds(60)),row.get("id"));
        return new Dispatch(row.get("id").toString(),row.get("id").toString(),null,0,row.get("recipient_email").toString(),null,slot,owner,attempts+1,row.get("event_id").toString(),(String)row.get("recipient_user_id"),null,row.get("template_code").toString());
    }
    private void completeLogin(Dispatch d,String error,boolean permanent,Map<String,Object> slot) {
        Instant now=clock.instant();var rows=jdbc.queryForList("SELECT * FROM org_notification_outbox WHERE id=? AND state='SENDING' AND lease_owner=? AND attempt_count=? AND lease_until>? FOR UPDATE",d.id(),d.owner(),d.attempt(),utc(now));
        if(rows.isEmpty() || !Objects.equals(slot.get("lease_owner"),d.owner()))return;
        boolean done=error==null||permanent||d.attempt()>=4;
        jdbc.update("INSERT INTO org_notification_attempts VALUES(?,?,?,?,?,?)",d.id(),rows.getFirst().get("retry_cycles"),d.attempt(),error==null?"ACKNOWLEDGED":done?"FAILED":"RETRYABLE",error==null?null:permanent?"SMTP_PERMANENT":"SMTP_TEMPORARY",utc(now));
        jdbc.update("UPDATE org_notification_outbox SET state=?,sent_at=?,next_attempt_at=?,lease_owner=NULL,lease_until=NULL,version=version+1 WHERE id=?",done?(error==null?"SENT":"FAILED"):"RETRY_WAIT",error==null?utc(now):null,done?null:utc(now.plusSeconds(delay(d.template(),d.attempt()))),d.id());
        if(error==null&&d.template().equals("PARTNER_PUBLICATION_INVITE_V1")&&publicationNotices!=null&&publicationNotices.getIfAvailable()!=null)publicationNotices.getObject().acknowledged(d.id());
        jdbc.update("UPDATE mail_dispatch_budget SET lease_owner=NULL,lease_until=NULL,version=version+1 WHERE budget_key=? AND lease_owner=?",d.slot(),d.owner());
    }
    private void failureAudit(Map<String,Object> row,InvitationClaims.Claim claim,String error,boolean terminal) {
        audit.workflowFailure((String)row.get("initiated_by"),"ACTIVATION_EMAIL_FAILED",row.get("id").toString(),claim.school(),Map.of("messageId",row.get("message_id"),"attemptNo",row.get("attempt_count"),"errorClass",error,"terminal",terminal,"operationId",row.get("operation_id")));
    }
    private void terminal(Map<String,Object> row,String state) {
        jdbc.update("UPDATE activation_mail_outbox SET state=?,encrypted_payload=NULL,key_id=NULL,nonce=NULL,tag=NULL,lease_owner=NULL,lease_until=NULL,version=version+1 WHERE id=?",state,row.get("id"));
    }
    private static int delay(String template,int attempt){return (template.startsWith("ORG_")||template.startsWith("PARTNER_")||template.startsWith("NETWORK_")?new int[]{60,300,1800}:new int[]{5,30,120})[Math.min(2,Math.max(0,attempt-1))];}
    private static Instant time(Object value) {return (value instanceof java.sql.Timestamp t?t.toLocalDateTime():(LocalDateTime)value).toInstant(ZoneOffset.UTC);}
}
