package vn.utbridora.auth.onboarding;

import java.time.*;
import java.util.*;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.contracts.ActorContext;
import vn.utbridora.auth.files.FileService;
import vn.utbridora.auth.files.FileContracts.*;
import vn.utbridora.auth.operations.OperationLedger;
import static vn.utbridora.auth.operations.WorkflowValues.*;
import static vn.utbridora.auth.onboarding.OrganizationJson.*;

/** Applicant-owned aggregate. No organization, membership or verification grant is made here. */
@Service
public class OrganizationApplications {
    private final OnboardingLimits noticeLimits;
    private final JdbcTemplate jdbc;private final OnboardingIdentity identity;private final OperationLedger ledger;
    private final AuditService audit;private final FileService files;private final OrganizationChecks checks;private final Clock clock;
    private final OrganizationAuthority authority;
    public OrganizationApplications(JdbcTemplate jdbc,OnboardingIdentity identity,OperationLedger ledger,AuditService audit,FileService files,OrganizationChecks checks,@Qualifier("onboardingClock") Clock clock,OrganizationAuthority authority,OnboardingLimits noticeLimits) {
        this.jdbc=jdbc;this.identity=identity;this.ledger=ledger;this.audit=audit;this.files=files;this.checks=checks;this.clock=clock;this.authority=authority;this.noticeLimits=noticeLimits;
    }
    @Transactional public Map<String,Object> create(Authentication auth,String key,JsonNode in) {
        String user=identity.current(auth);requireProof(user);
        return command(user,key,"ORG_APPLICATION_CREATE",in,()->{
            String purpose=in.get("purpose").asString(),type=in.get("organizationType").asString(),target=nullable(in,"targetOrganizationId");
            String nominee=nullable(in,"nomineeEmail");
            if(purpose.equals("NEW_ORGANIZATION")&&target!=null || purpose.equals("CHANGE_REPRESENTATIVE")!=(nominee!=null) || nominee!=null&&nominee.equals(((vn.utbridora.auth.security.AppPrincipal)auth.getPrincipal()).getUsername()))throw failure(422,"APPLICATION_DATA_INVALID");
            if(target!=null && jdbc.queryForList("SELECT id FROM organizations WHERE id=? AND type=? AND status IN ('VERIFIED','PENDING','SUSPENDED') FOR SHARE",String.class,target,type).isEmpty())throw failure(404,"RESOURCE_NOT_FOUND");
            if(purpose.equals("CHANGE_IDENTITY")){if(target==null)throw failure(422,"APPLICATION_DATA_INVALID");authority.mandate(auth,target,"organization:members:manage",null);}
            if(purpose.equals("RESTORE")&&target!=null&&!authority.organization(target,false).get("status").equals("SUSPENDED"))throw failure(409,"STATE_CONFLICT");
            JsonNode data=in.get("data");validateData(type,data);
            String previous=nullable(in,"previousApplicationId");
            if(previous!=null && jdbc.queryForList("SELECT id FROM organization_applications WHERE id=? AND owner_user_id=? AND state IN ('REJECTED','WITHDRAWN','EXPIRED') AND organization_type=? AND purpose=? AND identity_fingerprint=? AND target_organization_id<=>? FOR SHARE",String.class,previous,user,type,purpose,fingerprint(type,data),target).isEmpty())throw failure(404,"RESOURCE_NOT_FOUND");
            if(!data.get("evidence").isEmpty())throw failure(422,"APPLICATION_DATA_INVALID");
            String id=UUID.randomUUID().toString();Instant now=clock.instant();
            try {jdbc.update("INSERT INTO organization_applications(id,owner_user_id,purpose,organization_type,target_organization_id,previous_application_id,nominee_email,state,identity_fingerprint,data_json,policy_version,missing_fields_json,created_at,updated_at) VALUES(?,?,?,?,?,?,?,'DRAFT',?,?,?,'[]',?,?)",id,user,purpose,type,target,previous,nominee,fingerprint(type,data),encode(data),data.get("policyVersion").asString(),utc(now),utc(now));}
            catch(DuplicateKeyException duplicate) {throw failure(409,"APPLICATION_ALREADY_OPEN");}
            if(nominee!=null){noticeLimits.consume(List.of(new OnboardingLimits.Limit("org-nominee-short:"+nominee,1,300),new OnboardingLimits.Limit("org-nominee-recipient:"+nominee,3,86400)));jdbc.update("UPDATE organization_applications SET nominee_email=? WHERE id=?",nominee,id);jdbc.update("INSERT INTO org_notification_outbox(id,event_id,recipient_user_id,recipient_email,application_id,template_code,state,created_at) VALUES(?,?,NULL,?,?,'ORG_NOMINATION_V1','QUEUED',?)",UUID.randomUUID().toString(),UUID.randomUUID().toString(),nominee,id,utc(now));}
            var row=owned(user,id,true);history(user,row,"ORG_APPLICATION_CREATED",null);return view(row);
        });
    }
    @Transactional public Map<String,Object> update(Authentication auth,String id,String key,JsonNode in) {
        String user=identity.current(auth);owned(user,id,false);requireProof(user);
        return command(user,key,"ORG_APPLICATION_UPDATE",payload(id,in),()->{
            var row=owned(user,id,true);requireVersion(row,in);editable(row);
            var data=in.get("data");validateData(row.get("organization_type").toString(),data);validateEvidence(user,id,data,false,auth);
            try {jdbc.update("UPDATE organization_applications SET data_json=?,identity_fingerprint=?,policy_version=?,version=version+1,updated_at=? WHERE id=?",encode(data),fingerprint(row.get("organization_type").toString(),data),data.get("policyVersion").asString(),utc(clock.instant()),id);}
            catch(DuplicateKeyException duplicate) {throw failure(409,"APPLICATION_ALREADY_OPEN");}
            jdbc.update("DELETE FROM org_application_evidence WHERE application_id=?",id);
            for(var e:data.get("evidence"))jdbc.update("INSERT INTO org_application_evidence VALUES(?,?,?)",id,e.get("fileId").asString(),e.get("category").asString());
            var changed=owned(user,id,true);history(user,changed,"ORG_APPLICATION_SAVED",row.get("state").toString());return view(changed);
        });
    }
    @Transactional public Map<String,Object> transition(Authentication auth,String id,String key,JsonNode in,boolean submit) {
        String user=identity.current(auth);owned(user,id,false);requireProof(user);
        return command(user,key,submit?"ORG_APPLICATION_SUBMIT":"ORG_APPLICATION_WITHDRAW",payload(id,in),()->{
            var row=owned(user,id,true);requireVersion(row,in);
            if(submit)editable(row);else if(!Set.of("DRAFT","NEEDS_CHANGES","SUBMITTED").contains(row.get("state")))throw failure(409,"STATE_CONFLICT");
            var data=stored(row.get("data_json").toString());
            if(submit) {
                validateData(row.get("organization_type").toString(),data);
                if(!data.get("representationConsent").asBoolean())throw failure(422,"APPLICATION_DATA_INVALID");
                validateEvidence(user,id,data,true,auth);
                if(row.get("purpose").equals("CHANGE_REPRESENTATIVE")&&jdbc.queryForObject("SELECT COUNT(*) FROM org_nomination_consents c JOIN users u ON u.id=c.nominee_user_id JOIN org_email_proofs p ON p.user_id=u.id AND p.email_canonical=u.email WHERE c.application_id=? AND c.accepted=true AND u.status='ACTIVE' AND u.email=?",Long.class,id,row.get("nominee_email"))!=1)throw failure(422,"NOMINEE_CONSENT_REQUIRED");
                if(row.get("purpose").equals("CHANGE_IDENTITY"))authority.mandate(auth,row.get("target_organization_id").toString(),"organization:members:manage",null);
            }
            int number=((Number)row.get("submission_no")).intValue()+(submit?1:0);Instant now=clock.instant();
            jdbc.update("UPDATE organization_applications SET state=?,version=version+1,submission_no=?,submitted_at=CASE WHEN ? THEN ? ELSE submitted_at END,updated_at=? WHERE id=?",submit?"SUBMITTED":"WITHDRAWN",number,submit,utc(now),utc(now),id);
            var changed=owned(user,id,true);
            if(submit) {
                jdbc.update("INSERT INTO org_application_submissions(application_id,submission_no,application_version,snapshot_json,snapshot_sha256,submitted_by,submitted_at) VALUES(?,?,?,?,?,?,?)",id,number,changed.get("version"),encode(data),OperationLedger.payloadHash(wire(data)),user,utc(now));
                jdbc.update("UPDATE org_application_submissions SET nominee_consent_version=(SELECT version FROM org_nomination_consents WHERE application_id=? AND accepted=true) WHERE application_id=? AND submission_no=?",id,id,number);
                jdbc.update("INSERT INTO org_submission_evidence SELECT application_id,?,file_id,category FROM org_application_evidence WHERE application_id=?",number,id);
                checks.enqueue(changed,"SUBMISSION");
            }
            history(user,changed,submit?"ORG_APPLICATION_SUBMITTED":"ORG_APPLICATION_WITHDRAWN",row.get("state").toString());
            return view(changed);
        });
    }
    @Transactional(readOnly=true) public Map<String,Object> detail(Authentication auth,String id) {return view(owned(identity.current(auth),id,false));}
    @Transactional(readOnly=true) public Map<String,Object> list(Authentication auth,int page,int size) {
        String user=identity.current(auth);bounds(page,size);
        var rows=jdbc.queryForList("SELECT * FROM organization_applications WHERE owner_user_id=? ORDER BY created_at DESC,id ASC LIMIT ? OFFSET ?",user,size,page*size);
        long count=jdbc.queryForObject("SELECT COUNT(*) FROM organization_applications WHERE owner_user_id=?",Long.class,user);
        return page(rows.stream().map(this::view).toList(),count,page,size);
    }
    @Transactional(readOnly=true) public Map<String,Object> history(Authentication auth,String id,int page,int size,boolean submissions) {
        String user=identity.current(auth);owned(user,id,false);bounds(page,size);
        var rows=submissions
            ? jdbc.queryForList("SELECT * FROM org_application_submissions WHERE application_id=? ORDER BY submission_no DESC LIMIT ? OFFSET ?",id,size,page*size)
            : jdbc.queryForList("SELECT * FROM org_application_history WHERE application_id=? ORDER BY application_version DESC,id DESC LIMIT ? OFFSET ?",id,size,page*size);
        List<Map<String,Object>> content=new ArrayList<>();
        for(var r:rows) {
            var out=new LinkedHashMap<String,Object>();
            if(submissions) {out.put("applicationId",id);out.put("submissionNo",r.get("submission_no"));out.put("data",wire(stored(r.get("snapshot_json").toString())));out.put("submittedAt",OnboardingIdentity.time(r.get("submitted_at")));out.put("submittedBy",r.get("submitted_by"));}
            else {out.put("id",r.get("id"));out.put("version",r.get("application_version"));out.put("submissionNo",r.get("submission_no"));out.put("event",r.get("action"));out.put("fromState",r.get("from_state"));out.put("toState",r.get("to_state"));out.put("occurredAt",OnboardingIdentity.time(r.get("occurred_at")));out.put("publicReasonCode",r.get("public_reason_code"));out.put("decisionRef",r.get("decision_ref"));}
            content.add(out);
        }
        long count=submissions
            ? jdbc.queryForObject("SELECT COUNT(*) FROM org_application_submissions WHERE application_id=?",Long.class,id)
            : jdbc.queryForObject("SELECT COUNT(*) FROM org_application_history WHERE application_id=?",Long.class,id);
        return page(content,count,page,size);
    }
    @Transactional(readOnly=true) public Map<String,Object> notifications(Authentication auth,String id,int page,int size) {
        String user=identity.current(auth);owned(user,id,false);bounds(page,size);
        var rows=jdbc.queryForList("SELECT * FROM org_notification_outbox WHERE application_id=? AND recipient_user_id=? ORDER BY created_at DESC,id DESC LIMIT ? OFFSET ?",id,user,size,page*size);
        var content=new ArrayList<Map<String,Object>>();
        for(var r:rows) {
            var out=new LinkedHashMap<String,Object>();out.put("id",r.get("id"));out.put("version",r.get("version"));out.put("applicationId",id);out.put("event",r.get("template_code"));out.put("state",r.get("state"));out.put("attempts",r.get("attempt_count"));out.put("createdAt",OnboardingIdentity.time(r.get("created_at")));out.put("sentAt",r.get("sent_at")==null?null:OnboardingIdentity.time(r.get("sent_at")));content.add(out);
        }
        return page(content,jdbc.queryForObject("SELECT COUNT(*) FROM org_notification_outbox WHERE application_id=? AND recipient_user_id=?",Long.class,id,user),page,size);
    }
    private void validateData(String type,JsonNode data) {
        String ns=data.get("identityKey").get("namespace").asString();
        if(type.equals("ENTERPRISE")&&!ns.equals("ENTERPRISE_REG_CODE") || type.equals("UNIVERSITY")&&ns.equals("ENTERPRISE_REG_CODE"))throw failure(422,"APPLICATION_DATA_INVALID");
        if(jdbc.queryForObject("SELECT COUNT(*) FROM org_verification_policies WHERE policy_version=?",Long.class,data.get("policyVersion").asString())!=1)throw failure(422,"APPLICATION_DATA_INVALID");
    }
    private void validateEvidence(String user,String id,JsonNode data,boolean clean,Authentication auth) {
        Set<String> ids=new HashSet<>(),categories=new HashSet<>();
        for(var e:data.get("evidence")) {
            String file=e.get("fileId").asString();if(!ids.add(file))throw failure(422,"FILE_BINDING_INVALID");categories.add(e.get("category").asString());
            if(jdbc.queryForObject("SELECT COUNT(*) FROM files f JOIN file_bindings b ON b.file_id=f.id WHERE f.id=? AND f.owner_user_id=? AND f.deleted_at IS NULL AND b.binding_kind='ORGANIZATION_APPLICATION' AND b.resource_id=? AND b.purpose='VERIFICATION' AND f.size_bytes<=10485760 AND f.content_type IN ('application/pdf','image/png','image/jpeg')",Long.class,file,user,id)!=1)throw failure(404,"RESOURCE_NOT_FOUND");
            if(clean)files.requireCleanBound(file,new ResourceRef(ResourceType.ORGANIZATION_APPLICATION,id),FilePurpose.VERIFICATION,ActorContext.fromAuthenticatedWorkflow(auth,null));
        }
        if(clean&&!categories.containsAll(Set.of("REGISTRATION","REPRESENTATIVE_AUTHORITY")))throw failure(422,"APPLICATION_DATA_INVALID");
        if(clean&&owned(user,id,false).get("purpose").equals("RESTORE")&&!categories.contains("RESTORE_REMEDIATION"))throw failure(422,"APPLICATION_DATA_INVALID");
    }
    private void requireProof(String user) {if(!identity.hasProof(user))throw failure(403,"EMAIL_PROOF_REQUIRED");}
    static void editable(Map<String,Object> row) {if(!Set.of("DRAFT","NEEDS_CHANGES").contains(row.get("state")))throw failure(409,"STATE_CONFLICT");}
    static void requireVersion(Map<String,Object> row,JsonNode in) {if(((Number)row.get("version")).longValue()!=in.get("expectedVersion").asLong())throw failure(409,"VERSION_CONFLICT");if(in.get("expectedVersion").asLong()>=9_007_199_254_740_991L)throw failure(409,"VERSION_CONFLICT");}
    Map<String,Object> owned(String user,String id,boolean lock) {return jdbc.queryForList("SELECT * FROM organization_applications WHERE id=? AND owner_user_id=?"+(lock?" FOR UPDATE":""),uuid(id),user).stream().findFirst().orElseThrow(()->failure(404,"RESOURCE_NOT_FOUND"));}
    private static String nullable(JsonNode in,String name) {return in.get(name).isNull()?null:in.get(name).asString();}
    private static String fingerprint(String type,JsonNode data) {return OperationLedger.payloadHash(Map.of("type",type,"identityKey",wire(data.get("identityKey"))));}
    private void history(String user,Map<String,Object> r,String action,String before) {
        String event=UUID.randomUUID().toString();
        jdbc.update("INSERT INTO org_application_history(id,application_id,application_version,submission_no,actor_id,action,from_state,to_state,occurred_at) VALUES(?,?,?,?,?,?,?,?,?)",event,r.get("id"),r.get("version"),r.get("submission_no"),user,action,before,r.get("state"),utc(clock.instant()));
        if(Set.of("ORG_APPLICATION_SUBMITTED","ORG_APPLICATION_WITHDRAWN").contains(action))jdbc.update("INSERT INTO org_notification_outbox(id,event_id,recipient_user_id,recipient_email,application_id,template_code,state,created_at) SELECT ?,?,id,email,?,?,'QUEUED',? FROM users WHERE id=? AND status='ACTIVE'",UUID.randomUUID().toString(),event,r.get("id"),action+"_V1",utc(clock.instant()),r.get("owner_user_id"));
        audit.workflow(user,action,r.get("id").toString(),(String)r.get("target_organization_id"),Map.of("version",r.get("version"),"submissionNo",r.get("submission_no"),"policyVersion",r.get("policy_version")));
    }
    Map<String,Object> view(Map<String,Object> r) {
        var out=new LinkedHashMap<String,Object>();
        String[][] fields={{"id","id"},{"ownerUserId","owner_user_id"},{"organizationType","organization_type"},{"purpose","purpose"},{"targetOrganizationId","target_organization_id"},{"previousApplicationId","previous_application_id"},{"nomineeUserId","nominee_user_id"},{"state","state"},{"version","version"},{"submissionNo","submission_no"},{"publicReasonCode","public_reason_code"}};
        for(var f:fields)out.put(f[0],r.get(f[1]));out.put("data",wire(stored(r.get("data_json").toString())));out.put("missingFields",wire(stored(r.get("missing_fields_json").toString())));
        for(var f:new String[][]{{"createdAt","created_at"},{"updatedAt","updated_at"},{"submittedAt","submitted_at"},{"decidedAt","decided_at"}})out.put(f[0],r.get(f[1])==null?null:OnboardingIdentity.time(r.get(f[1])));
        return out;
    }
    @SuppressWarnings("unchecked") private Map<String,Object> command(String user,String key,String op,Object payload,java.util.function.Supplier<Map<String,Object>> mutation) {return ledger.execute(new OperationLedger.Command(user,null,op,key,payload,op.equals("ORG_APPLICATION_CREATE")?201:200),Map.class,mutation::get,r->(String)r.get("id"));}
    private static Object payload(String id,JsonNode in) {return Map.of("applicationId",uuid(id),"input",wire(in));}
    static void bounds(int page,int size) {if(page<0||page>10000||size<1||size>100)throw failure(400,"SCHEMA_VALIDATION");}
    static Map<String,Object> page(Object content,long count,int page,int size) {return Map.of("content",content,"page",page,"size",size,"totalElements",count,"totalPages",(count+size-1)/size);}
}
