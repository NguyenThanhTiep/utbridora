package vn.utbridora.auth.authorization;

import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import vn.utbridora.auth.security.AppPrincipal;
import vn.utbridora.auth.user.Role;
import vn.utbridora.auth.operations.OperationFailure;

/** T1-owned read gate. Membership is a ceiling, never a substitute for a current SD chain. */
@Service
public class SchoolDelegationAccess {
    private final JdbcTemplate jdbc;
    private final AuthorizationPolicy access;
    public SchoolDelegationAccess(JdbcTemplate jdbc,AuthorizationPolicy access) {this.jdbc=jdbc;this.access=access;}
    private record Grant(String id,String user,String school,String term,String parent,String grantor) {}
    public record DelegationStamp(String id,long version) {}
    public record ConfirmationScope(String delegationId,String schoolOrgId,String termId,String termCode,java.time.Instant validFrom,java.time.Instant validUntil) {}
    /** Own current delegated scopes, not an organization-wide directory of staff. */
    public List<ConfirmationScope> confirmationScopes(Authentication actor) {
        return currentScopes(actor,"t3:coordinator:confirm");
    }
    public List<ConfirmationScope> currentScopes(Authentication actor,String permission) {
        String user=vn.utbridora.auth.operations.WorkflowValues.actor(actor);
        if(!access.isSelf(actor,user)) throw missing();
        return jdbc.query("SELECT d.*,t.term_code FROM school_delegations d JOIN terms t ON t.id=d.term_id JOIN organizations o ON o.id=d.school_org_id WHERE d.user_id=? AND d.active=true AND t.status='ACTIVE' AND o.status='VERIFIED' ORDER BY d.school_org_id,d.term_id,d.id",
            (r,n)->new ConfirmationScope(r.getString("id"),r.getString("school_org_id"),r.getString("term_id"),r.getString("term_code"),vn.utbridora.auth.operations.WorkflowValues.instant(r,"valid_from"),vn.utbridora.auth.operations.WorkflowValues.instant(r,"valid_until")),user)
            .stream().filter(s->currentAssignment(s.delegationId(),user,s.schoolOrgId(),s.termId(),permission)).toList();
    }
    /** Capture the exact current assignment for a durable delegated job, never a role-only grant. */
    public DelegationStamp capture(Authentication actor,String school,String term,String permission) {
        require(actor,school,term,permission);String user=((AppPrincipal)actor.getPrincipal()).userId();
        var roots=jdbc.queryForList("SELECT id FROM school_delegations WHERE user_id=? AND school_org_id=? AND term_id=? ORDER BY id",String.class,user,school,term);
        for(String id:roots) if(currentAssignment(id,user,school,term,permission))
            return new DelegationStamp(id,jdbc.queryForObject("SELECT version FROM school_delegations WHERE id=?"+lockSuffix(),Long.class,id));
        throw missing();
    }
    public void requireStamp(String assignment,long version,String subject,String school,String term,String permission) {
        if(!currentAssignment(assignment,subject,school,term,permission)
            || jdbc.queryForObject("SELECT version FROM school_delegations WHERE id=?"+lockSuffix(),Long.class,assignment)!=version) throw missing();
    }
    public void require(Authentication actor,String school,String term,String permission) {
        if(!access.hasOrganization(actor,school,Role.SCHOOL_STAFF,permission)) throw missing();
        if(permission.equals("schoolRosterImport:manage") && !lockSuffix().isEmpty()
            && !access.holdOrganization(actor,school,Role.SCHOOL_STAFF,permission)) throw missing();
        String user=((AppPrincipal)actor.getPrincipal()).userId();
        List<String> roots=jdbc.queryForList("SELECT id FROM school_delegations WHERE user_id=? AND school_org_id=? AND (? IS NULL OR term_id=?) AND active=true AND valid_from<=UTC_TIMESTAMP(6) AND UTC_TIMESTAMP(6)<valid_until",String.class,user,school,term,term);
        if(roots.stream().noneMatch(id->current(id,school,term,permission,new HashSet<>(),0))) throw missing();
    }
    private boolean current(String id,String school,String term,String permission,Set<String> seen,int depth) {
        if(depth>=32 || !seen.add(id)) return false;
        var rows=jdbc.query("SELECT d.id,d.user_id,d.school_org_id,d.term_id,d.parent_id,d.granted_by FROM school_delegations d JOIN terms t ON t.id=d.term_id AND t.school_org_id=d.school_org_id JOIN users u ON u.id=d.user_id JOIN users g ON g.id=d.granted_by WHERE d.id=? AND d.active=true AND d.valid_from<=UTC_TIMESTAMP(6) AND UTC_TIMESTAMP(6)<d.valid_until AND u.status='ACTIVE' AND g.status='ACTIVE' AND EXISTS(SELECT 1 FROM memberships m WHERE m.user_id=d.user_id AND m.organization_id=d.school_org_id AND m.role='SCHOOL_STAFF' AND m.active=true) AND EXISTS(SELECT 1 FROM school_delegation_permissions p WHERE p.assignment_id=d.id AND p.permission_code=?)"+lockSuffix(),
            (r,n)->new Grant(r.getString(1),r.getString(2),r.getString(3),r.getString(4),r.getString(5),r.getString(6)),id,permission);
        if(rows.size()!=1) return false;Grant grant=rows.getFirst();
        if(!school.equals(grant.school()) || term!=null && !term.equals(grant.term())) return false;
        if(grant.parent()==null) {
            var root=jdbc.queryForMap("SELECT root_kind,root_mandate_id,execution_mandate_id FROM school_delegations WHERE id=?"+lockSuffix(),id);
            if(root.get("execution_mandate_id")!=null) return jdbc.queryForObject("SELECT COUNT(*) FROM organization_mandates d JOIN users u ON u.id=d.subject_user_id JOIN memberships m ON m.user_id=u.id AND m.organization_id=d.organization_id AND m.role='SCHOOL_STAFF' AND m.active=true JOIN organizations o ON o.id=d.organization_id JOIN terms t ON t.id=? AND t.school_org_id=o.id WHERE d.id=? AND d.organization_id=? AND d.subject_user_id=? AND d.state='ACTIVE' AND d.direct_scope='ACTIVE_TERMS' AND d.valid_from<=UTC_TIMESTAMP(6) AND UTC_TIMESTAMP(6)<d.valid_until AND JSON_CONTAINS(d.direct_permissions_json,JSON_QUOTE(?)) AND u.status='ACTIVE' AND o.status='VERIFIED' AND t.status='ACTIVE' AND UTC_TIMESTAMP(6)<CONVERT_TZ(DATE_ADD(t.end_date,INTERVAL 1 DAY),'+07:00','+00:00') AND NOT EXISTS(SELECT 1 FROM network_emergency_restrictions r WHERE r.restriction_state='ACTIVE' AND (r.mandate_id=d.id OR r.account_id=u.id OR r.organization_id=o.id))",Integer.class,grant.term(),root.get("execution_mandate_id"),school,grant.user(),permission)==1;
            if("MANDATE".equals(root.get("root_kind")))return jdbc.queryForObject("SELECT COUNT(*) FROM organization_mandates d JOIN users u ON u.id=d.subject_user_id JOIN memberships m ON m.user_id=u.id AND m.organization_id=d.organization_id AND m.role='SCHOOL_STAFF' AND m.active=true JOIN organizations o ON o.id=d.organization_id WHERE d.id=? AND d.organization_id=? AND d.subject_user_id=? AND d.state='ACTIVE' AND d.valid_from<=UTC_TIMESTAMP(6) AND UTC_TIMESTAMP(6)<d.valid_until AND JSON_CONTAINS(d.permission_ceiling_json,JSON_QUOTE(?)) AND d.valid_from<=(SELECT valid_from FROM school_delegations WHERE id=?) AND d.valid_until>=(SELECT valid_until FROM school_delegations WHERE id=?) AND u.status='ACTIVE' AND o.status='VERIFIED' AND NOT EXISTS(SELECT 1 FROM network_emergency_restrictions r WHERE r.restriction_state='ACTIVE' AND (r.mandate_id=d.id OR r.account_id=u.id OR r.organization_id=o.id))",Integer.class,root.get("root_mandate_id"),school,grant.grantor(),permission,id,id)==1;
            if(!"LEGACY".equals(root.get("root_kind")))return false;
            return jdbc.queryForObject("SELECT COUNT(*) FROM memberships WHERE user_id=? AND active=true AND ((role='ADMIN' AND organization_id IS NULL) OR (role='SCHOOL_STAFF' AND organization_id=?))",Integer.class,grant.grantor(),school)>0;
        }
        var parent=jdbc.queryForList("SELECT user_id FROM school_delegations WHERE id=? AND valid_from<=(SELECT valid_from FROM school_delegations WHERE id=?) AND valid_until>=(SELECT valid_until FROM school_delegations WHERE id=?)"+lockSuffix(),String.class,grant.parent(),id,id);
        return parent.size()==1 && grant.grantor().equals(parent.getFirst()) && current(grant.parent(),school,grant.term(),permission,seen,depth+1);
    }
    /** Revalidate the EXACT delegation referenced by a downstream confirmation, including its ancestry. */
    public boolean currentAssignment(String id,String subject,String school,String term,String permission) {
        var auth=access.currentSubject(subject).orElse(null);
        return access.hasOrganization(auth,school,Role.SCHOOL_STAFF,permission)
            && jdbc.queryForObject("SELECT COUNT(*) FROM school_delegations WHERE id=? AND user_id=?",Integer.class,id,subject)==1
            && current(id,school,term,permission,new HashSet<>(),0);
    }
    public Set<String> profileFields(Authentication actor,String school,String term) {
        require(actor,school,term,"student_profile:school:read");String user=((AppPrincipal)actor.getPrincipal()).userId();
        var result=new HashSet<String>();
        for(String id:jdbc.queryForList("SELECT id FROM school_delegations WHERE user_id=? AND school_org_id=? AND term_id=?",String.class,user,school,term)) {
            if(currentAssignment(id,user,school,term,"student_profile:school:read")) {
                result.addAll(effectiveProfileFields(id));
            }
        }
        return Set.copyOf(result);
    }
    /** A parent's field reduction must immediately narrow every descendant's projection. */
    public Set<String> effectiveProfileFields(String assignment) {
        var result=new HashSet<String>();var seen=new HashSet<String>();String id=assignment;boolean first=true;
        while(id!=null) {
            if(!seen.add(id)||seen.size()>32)return Set.of();
            var rows=jdbc.queryForList("SELECT parent_id,root_kind,root_mandate_id,profile_read_fields_json,execution_mandate_id FROM school_delegations WHERE id=?"+lockSuffix(),id);
            if(rows.size()!=1)return Set.of();var row=rows.getFirst();
            var fields=new HashSet<>(List.of(vn.utbridora.auth.operations.WorkflowValues.JSON.readValue(row.get("profile_read_fields_json").toString(),String[].class)));
            if(first){result.addAll(fields);first=false;}else result.retainAll(fields);
            id=(String)row.get("parent_id");
            if(id==null&&"MANDATE".equals(row.get("root_kind"))) {
                var masks=jdbc.queryForList("SELECT "+(row.get("execution_mandate_id")!=null?"direct_profile_fields_json":"profile_field_ceiling_json")+" FROM organization_mandates WHERE id=?"+lockSuffix(),String.class,row.get("root_mandate_id"));
                if(masks.size()!=1)return Set.of();
                result.retainAll(List.of(vn.utbridora.auth.operations.WorkflowValues.JSON.readValue(masks.getFirst(),String[].class)));
            }
        }
        return Set.copyOf(result);
    }
    private static final List<String> TERM_READ_PERMISSIONS = List.of(
        "matching:run:execute", "matching:school:detail_read", "matching:school:nominate",
        "cooperation:school:review", "t5:proposal:manage", "opportunity:school:publish",
        "student:eligibility:school:approve", "student_profile:share:school:manage",
        "student_profile:school:read", "placement:school:write",
        "schoolRosterImport:manage", "matching:school:report_read",
        "school:catalog:manage"
    );
    public void requireAnyTermAccess(Authentication actor,String school,String term) {
        if(access.holdOrganization(actor,school,Role.SCHOOL_STAFF,"school:catalog:manage")) return;
        for(String permission:TERM_READ_PERMISSIONS) {
            if(!access.hasOrganization(actor,school,Role.SCHOOL_STAFF,permission)) continue;
            String user=((AppPrincipal)actor.getPrincipal()).userId();
            List<String> roots=jdbc.queryForList("SELECT id FROM school_delegations WHERE user_id=? AND school_org_id=? AND term_id=? AND active=true AND valid_from<=UTC_TIMESTAMP(6) AND UTC_TIMESTAMP(6)<valid_until",String.class,user,school,term);
            if(roots.stream().anyMatch(id->current(id,school,term,permission,new HashSet<>(),0))) return;
        }
        throw missing();
    }
    private static String lockSuffix() {
        // Authority checks read the chain; SHARE fences revocation through commit.
        // UPDATE would upgrade Core's user/org SHARE locks and deadlock parallel
        // reads (for example school evaluation list + visibility policy).
        return org.springframework.transaction.support.TransactionSynchronizationManager.isActualTransactionActive()
            && !org.springframework.transaction.support.TransactionSynchronizationManager.isCurrentTransactionReadOnly()?" FOR SHARE":"";
    }
    private static OperationFailure missing() {return new OperationFailure(404,"RESOURCE_NOT_FOUND","Không tìm thấy tài nguyên trong phạm vi được ủy quyền hiện hành.",null);}
}
