package vn.utbridora.auth.authorization;

import java.time.Instant;
import java.sql.Timestamp;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.operations.OperationLedger;
import vn.utbridora.auth.user.Role;
import static vn.utbridora.auth.operations.WorkflowValues.*;

@Service
public class SchoolDelegationService {
    @org.springframework.beans.factory.annotation.Autowired(required=false) private OrganizationMutationBoundary lifecycleBoundary;
    @org.springframework.beans.factory.annotation.Autowired(required=false) private vn.utbridora.auth.onboarding.OrganizationAuthority organizationAuthority;
    public record Grant(String userId,List<String> permissionCodes,List<String> profileReadFields,
                        Instant validFrom,Instant validUntil,String decisionRef) {}
    public record Bootstrap(String userId,String schoolOrgId,String termId,List<String> permissionCodes,
                            List<String> profileReadFields,Instant validFrom,Instant validUntil,String decisionRef) {}
    public record Revoke(Long expectedVersion,String reasonCode) {}
    public record Amend(Long expectedVersion,List<String> permissionCodes,List<String> profileReadFields,
                        Instant validFrom,Instant validUntil,String reasonCode,String decisionRef) {
        public Amend {reasonCode=reason(reasonCode);decisionRef=text(decisionRef,120);}
    }
    public record Delegation(String id,String userId,String schoolOrgId,String termId,List<String> permissionCodes,
        List<String> profileReadFields,Instant validFrom,Instant validUntil,boolean active,long version,String grantedBy,String decisionRef) {}
    public record RevocationAck(String id,boolean active,long version) {}
    static final Set<String> FIELDS=Set.of("displayName","studentCode","majorCode","skills","projects","certificates","cv","evidence","email","phone");
    private final JdbcTemplate jdbc;
    private final AuthorizationPolicy core;
    private final SchoolDelegationAccess access;
    private final AccountSecurityPort security;
    private final OperationLedger ledger;
    private final AuditService audit;
    private final AdministrationGuard administration;
    public SchoolDelegationService(JdbcTemplate jdbc,AuthorizationPolicy core,SchoolDelegationAccess access,AccountSecurityPort security,OperationLedger ledger,AuditService audit,AdministrationGuard administration) {
        this.jdbc=jdbc;this.core=core;this.access=access;this.security=security;this.ledger=ledger;this.audit=audit;
        this.administration=administration;
    }
    @Transactional public Delegation bootstrap(Authentication auth,String key,Bootstrap request) {
        String user=actor(auth),school=uuid(request.schoolOrgId()),term=uuid(request.termId());
        if(!core.hasGlobal(auth,"membership:admin:write") || user.equals(request.userId())) throw failure(403,"ACCESS_DENIED");
        administration.lockAndCheckActor(user,"membership:admin:write");
        if(lifecycleBoundary!=null)lifecycleBoundary.legacyRoot(school);
        // Explicitly labelled operational demo bootstrap; ordinary grants require an existing parent.
        if(!text(request.decisionRef(),120).startsWith("DEMO-")) throw failure(422,"DEMO_DECISION_REQUIRED");
        Grant grant=new Grant(request.userId(),request.permissionCodes(),request.profileReadFields(),request.validFrom(),request.validUntil(),request.decisionRef());
        validate(grant);
        return ledger.execute(new OperationLedger.Command(user,school,"SCHOOL_DELEGATION_BOOTSTRAP",key,request,201),Delegation.class,
            ()->insert(auth,school,term,null,grant),Delegation::id);
    }
    @Transactional public Delegation grant(Authentication auth,String term,String key,Grant request) {
        term=uuid(term);validate(request);String user=actor(auth);
        String school=jdbc.queryForList("SELECT school_org_id FROM terms WHERE id=? FOR SHARE",String.class,term).stream().findFirst().orElseThrow(()->failure(404,"RESOURCE_NOT_FOUND"));
        access.require(auth,school,term,"school:delegation:manage");
        final String termId=term;
        // Stored parent sets may outlive an ancestor's reduction. Recheck the exact
        // current subset before both a new write and an operation-ledger replay.
        String parent=jdbc.queryForList("SELECT id FROM school_delegations WHERE user_id=? AND school_org_id=? AND term_id=? ORDER BY id FOR UPDATE",String.class,user,school,termId)
            .stream().filter(candidate->{
                Delegation p=read(candidate);
                return access.currentAssignment(candidate,user,school,termId,"school:delegation:manage")
                    && request.permissionCodes().stream().allMatch(code->access.currentAssignment(candidate,user,school,termId,code))
                    && access.effectiveProfileFields(candidate).containsAll(request.profileReadFields())
                    && !request.validFrom().isBefore(p.validFrom()) && !request.validUntil().isAfter(p.validUntil());
            }).findFirst().orElseThrow(()->failure(403,"ACCESS_DENIED"));
        return ledger.execute(new OperationLedger.Command(user,school,"SCHOOL_DELEGATION_GRANT",key,Map.of("termId",term,"request",request),201),Delegation.class,
            ()->insert(auth,school,termId,parent,request),Delegation::id);
    }
    private Delegation insert(Authentication auth,String school,String term,String parent,Grant g) {
        String user=actor(auth),subject=uuid(g.userId());
        if(subject.equals(user) || jdbc.queryForObject("SELECT COUNT(*) FROM terms WHERE id=? AND school_org_id=?",Integer.class,term,school)!=1) throw failure(403,"ACCESS_DENIED");
        var target=core.currentSubject(subject).orElseThrow(()->failure(404,"RESOURCE_NOT_FOUND"));
        for(String permission:g.permissionCodes()) if(!core.holdOrganization(target,school,Role.SCHOOL_STAFF,permission)) throw failure(403,"ACCESS_DENIED");
        String id=UUID.randomUUID().toString();
        jdbc.update("INSERT INTO school_delegations(id,user_id,school_org_id,term_id,parent_id,granted_by,decision_ref,profile_read_fields_json,valid_from,valid_until,active,version) VALUES(?,?,?,?,?,?,?,?,?,?,true,1)",
            id,subject,school,term,parent,user,g.decisionRef(),JSON.writeValueAsString(g.profileReadFields()),utc(g.validFrom()),utc(g.validUntil()));
        for(String permission:g.permissionCodes()) jdbc.update("INSERT INTO school_delegation_permissions VALUES(?,?)",id,permission);
        security.invalidate(List.of(subject));
        audit.workflow(user,"CAPABILITY_GRANTED",id,school,Map.of("scopeKind","SCHOOL","scopeId",school,"termId",term,"assignmentKind","SCHOOL","validFrom",g.validFrom().toString(),"validUntil",g.validUntil().toString(),"decisionRef",g.decisionRef()));
        return read(id);
    }
    @Transactional public RevocationAck revoke(Authentication auth,String id,String key,Revoke request) {
        String user=actor(auth);id=uuid(id);version(request.expectedVersion());reason(request.reasonCode());
        var sourceRows=jdbc.queryForList("SELECT root_kind,root_mandate_id FROM school_delegations WHERE id=? FOR SHARE",id);
        if(sourceRows.isEmpty()){
            if(!core.hasGlobal(auth,"membership:admin:write") && access.currentScopes(auth,"school:delegation:manage").isEmpty())throw failure(403,"ACCESS_DENIED");
            throw failure(404,"RESOURCE_NOT_FOUND");
        }
        Delegation target=read(id);
        var source=sourceRows.getFirst();
        if("MANDATE".equals(source.get("root_kind"))) {
            if(organizationAuthority==null)throw failure(503,"AUTHORITY_UNAVAILABLE");
            var mandate=organizationAuthority.mandate(auth,target.schoolOrgId(),"school:delegation:root_issue",null);
            if(!Objects.equals(mandate.get("id"),source.get("root_mandate_id")))throw failure(403,"ACCESS_DENIED");
        } else if(core.hasGlobal(auth,"membership:admin:write") && target.decisionRef().startsWith("DEMO-")) administration.lockAndCheckActor(user,"membership:admin:write");
        else access.require(auth,target.schoolOrgId(),target.termId(),"school:delegation:manage");
        String targetId=id;
        if(!target.grantedBy().equals(user) || target.userId().equals(user)) throw failure(403,"ACCESS_DENIED");
        return ledger.execute(new OperationLedger.Command(user,target.schoolOrgId(),"SCHOOL_DELEGATION_REVOKE",key,Map.of("id",id,"request",request),200),RevocationAck.class,()->{
            var affected=jdbc.queryForList("WITH RECURSIVE descendants AS (SELECT id,user_id FROM school_delegations WHERE id=? UNION ALL SELECT d.id,d.user_id FROM school_delegations d JOIN descendants p ON d.parent_id=p.id), workspace AS (SELECT id,user_id FROM internship_context_assignments WHERE school_delegation_id IN (SELECT id FROM descendants) UNION ALL SELECT x.id,x.user_id FROM internship_context_assignments x JOIN workspace w ON x.parent_assignment_id=w.id) SELECT user_id FROM descendants UNION SELECT user_id FROM workspace",String.class,targetId);
            security.invalidate(affected);
            if(jdbc.update("UPDATE school_delegations SET active=false,version=version+1 WHERE id=? AND version=? AND active=true",targetId,request.expectedVersion())!=1) throw failure(409,"VERSION_CONFLICT");
            audit.workflow(user,"CAPABILITY_REVOKED",targetId,target.schoolOrgId(),Map.of("scopeKind","SCHOOL","scopeId",target.schoolOrgId(),"termId",target.termId(),"assignmentKind","SCHOOL","reasonCode",request.reasonCode()));
            return new RevocationAck(targetId,false,request.expectedVersion()+1);
        },RevocationAck::id);
    }
    /** Replace this grant's capability set; identity, scope and the exact authority source stay immutable. */
    @Transactional public Delegation amend(Authentication auth,String id,String key,Amend request) {
        id=uuid(id);version(request.expectedVersion());reason(request.reasonCode());
        var rows=jdbc.queryForList("SELECT * FROM school_delegations WHERE id=? FOR UPDATE",id);
        if(rows.isEmpty())throw failure(404,"RESOURCE_NOT_FOUND");
        var row=rows.getFirst();var current=read(id);String user=actor(auth),targetId=id;
        if(!current.grantedBy().equals(user)||current.userId().equals(user))throw failure(403,"ACCESS_DENIED");
        Grant replacement=new Grant(current.userId(),request.permissionCodes(),request.profileReadFields(),request.validFrom(),request.validUntil(),request.decisionRef());
        validate(replacement);
        // Recheck the current grantor/root before the operation ledger can replay a previous success.
        String parent=(String)row.get("parent_id");
        if(parent!=null) {
            access.require(auth,current.schoolOrgId(),current.termId(),"school:delegation:manage");
            var p=read(parent);
            if(!access.currentAssignment(parent,user,current.schoolOrgId(),current.termId(),"school:delegation:manage"))throw failure(403,"ACCESS_DENIED");
            var effectivePermissions=p.permissionCodes().stream().filter(code->access.currentAssignment(parent,user,current.schoolOrgId(),current.termId(),code)).toList();
            ceiling(replacement,effectivePermissions,access.effectiveProfileFields(parent),p.validFrom(),p.validUntil());
        } else if("MANDATE".equals(row.get("root_kind"))) {
            if(organizationAuthority==null)throw failure(503,"AUTHORITY_UNAVAILABLE");
            var mandate=organizationAuthority.mandate(auth,current.schoolOrgId(),"school:delegation:root_issue",null);
            if(!Objects.equals(mandate.get("id"),row.get("root_mandate_id")))throw failure(403,"ACCESS_DENIED");
            ceiling(replacement,jsonValues(mandate.get("permission_ceiling_json")),jsonValues(mandate.get("profile_field_ceiling_json")),
                vn.utbridora.auth.onboarding.OnboardingIdentity.time(mandate.get("valid_from")),vn.utbridora.auth.onboarding.OnboardingIdentity.time(mandate.get("valid_until")));
        } else {
            if(!"LEGACY".equals(row.get("root_kind"))||!current.decisionRef().startsWith("DEMO-"))throw failure(403,"ACCESS_DENIED");
            administration.lockAndCheckActor(user,"membership:admin:write");
            if(lifecycleBoundary!=null)lifecycleBoundary.legacyRoot(current.schoolOrgId());
            var allowed=jdbc.queryForList("SELECT permission_code FROM role_permissions WHERE role='SCHOOL_STAFF'",String.class);
            // The legacy operational demo path is never upgraded into a production mandate path.
            ceiling(replacement,allowed,FIELDS,current.validFrom(),current.validUntil());
        }
        var term=jdbc.queryForList("SELECT end_date FROM terms WHERE id=? AND school_org_id=? AND status='ACTIVE' FOR SHARE",java.sql.Date.class,current.termId(),current.schoolOrgId());
        if(term.isEmpty()||request.validUntil().isAfter(term.getFirst().toLocalDate().plusDays(1).atStartOfDay(java.time.ZoneId.of("Asia/Ho_Chi_Minh")).toInstant())||!Instant.now().isBefore(request.validUntil()))throw failure(422,"DELEGATION_CEILING_EXCEEDED");
        var subject=core.currentSubject(current.userId()).orElseThrow(()->failure(404,"RESOURCE_NOT_FOUND"));
        for(String permission:request.permissionCodes())if(!core.holdOrganization(subject,current.schoolOrgId(),Role.SCHOOL_STAFF,permission))throw failure(403,"ACCESS_DENIED");
        return ledger.execute(new OperationLedger.Command(user,current.schoolOrgId(),"SCHOOL_DELEGATION_AMEND",key,Map.of("id",targetId,"request",request),200),Delegation.class,()->{
            if(!current.active())throw failure(409,"STATE_CONFLICT");
            var affected=jdbc.queryForList("WITH RECURSIVE descendants AS (SELECT id,user_id FROM school_delegations WHERE id=? UNION ALL SELECT d.id,d.user_id FROM school_delegations d JOIN descendants p ON d.parent_id=p.id), workspace AS (SELECT id,user_id FROM internship_context_assignments WHERE school_delegation_id IN (SELECT id FROM descendants) UNION ALL SELECT x.id,x.user_id FROM internship_context_assignments x JOIN workspace w ON x.parent_assignment_id=w.id) SELECT user_id FROM descendants UNION SELECT user_id FROM workspace",String.class,targetId);
            if(jdbc.update("UPDATE school_delegations SET profile_read_fields_json=?,valid_from=?,valid_until=?,version=version+1 WHERE id=? AND version=? AND active=true",JSON.writeValueAsString(request.profileReadFields()),utc(request.validFrom()),utc(request.validUntil()),targetId,request.expectedVersion())!=1)throw failure(409,"VERSION_CONFLICT");
            jdbc.update("DELETE FROM school_delegation_permissions WHERE assignment_id=?",targetId);
            for(String permission:request.permissionCodes())jdbc.update("INSERT INTO school_delegation_permissions VALUES(?,?)",targetId,permission);
            security.invalidate(affected);var amended=read(targetId);
            audit.assignmentAmended(user,targetId,current.schoolOrgId(),"SCHOOL",request.reasonCode(),request.decisionRef(),current.version(),amended.version(),snapshot(current),snapshot(amended));
            return amended;
        },Delegation::id);
    }
    private static List<String> jsonValues(Object value){return List.of(JSON.readValue(value.toString(),String[].class));}
    private static void ceiling(Grant g,Collection<String> permissions,Collection<String> fields,Instant from,Instant until) {
        if(!permissions.containsAll(g.permissionCodes())||!fields.containsAll(g.profileReadFields())||g.validFrom().isBefore(from)||g.validUntil().isAfter(until))throw failure(422,"DELEGATION_CEILING_EXCEEDED");
    }
    private static Map<String,Object> snapshot(Delegation d){return Map.of("permissions",d.permissionCodes(),"profileReadFields",d.profileReadFields(),"validFrom",d.validFrom().toString(),"validUntil",d.validUntil().toString());}
    public Delegation read(String id) {
        return jdbc.query("SELECT * FROM school_delegations WHERE id=? FOR SHARE",(r,n)->new Delegation(r.getString("id"),r.getString("user_id"),r.getString("school_org_id"),r.getString("term_id"),
            jdbc.queryForList("SELECT permission_code FROM school_delegation_permissions WHERE assignment_id=? ORDER BY permission_code",String.class,id),
            List.of(JSON.readValue(r.getString("profile_read_fields_json"),String[].class)),instant(r,"valid_from"),instant(r,"valid_until"),r.getBoolean("active"),r.getLong("version"),r.getString("granted_by"),r.getString("decision_ref")),id).stream().findFirst().orElseThrow(()->failure(404,"RESOURCE_NOT_FOUND"));
    }
    private static void validate(Grant g) {
        uuid(g.userId());period(g.validFrom(),g.validUntil());text(g.decisionRef(),120);
        if(g.permissionCodes()==null || g.permissionCodes().stream().anyMatch(Objects::isNull) || g.permissionCodes().isEmpty() || g.permissionCodes().size()>50 || new HashSet<>(g.permissionCodes()).size()!=g.permissionCodes().size()
            || g.profileReadFields()==null || g.profileReadFields().stream().anyMatch(Objects::isNull) || !FIELDS.containsAll(g.profileReadFields()) || new HashSet<>(g.profileReadFields()).size()!=g.profileReadFields().size()
            || g.permissionCodes().contains("student_profile:school:read")==g.profileReadFields().isEmpty()) throw failure(400,"SCHEMA_VALIDATION");
    }
}
