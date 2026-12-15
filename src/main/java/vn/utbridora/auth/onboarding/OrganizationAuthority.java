package vn.utbridora.auth.onboarding;

import java.time.*;
import java.util.*;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;
import vn.utbridora.auth.authorization.*;
import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.operations.OperationLedger;
import static vn.utbridora.auth.onboarding.OrganizationJson.*;
import static vn.utbridora.auth.operations.WorkflowValues.*;

/** T1 authority owner. Mandates confer management capabilities, not direct student access. */
@Service
public class OrganizationAuthority {
    public static final Set<String> FIELDS=Set.of("displayName","studentCode","majorCode","skills","projects","certificates","cv","evidence","email","phone");
    private final JdbcTemplate jdbc;private final OnboardingIdentity identity;private final AdministrationGuard administration;
    private final EmergencyAuthority restrictions;private final Clock clock;private final AuditService audit;
    public OrganizationAuthority(JdbcTemplate jdbc,OnboardingIdentity identity,AdministrationGuard administration,EmergencyAuthority restrictions,@Qualifier("onboardingClock") Clock clock,AuditService audit){this.jdbc=jdbc;this.identity=identity;this.administration=administration;this.restrictions=restrictions;this.clock=clock;this.audit=audit;}
    @Transactional(propagation=Propagation.MANDATORY)
    public String admin(Authentication auth,String permission){String user=actor(auth);administration.lockAndCheckActor(user,permission);identity.current(auth);if(restrictions.denied(user,null,null))throw failure(403,"ACCESS_DENIED");return user;}
    @Transactional(propagation=Propagation.MANDATORY)
    public Map<String,Object> mandate(Authentication auth,String org,String capability,Long expected){
        String user=identity.current(auth);org=uuid(org);
        var rows=jdbc.queryForList("SELECT d.* FROM users u JOIN memberships m ON m.user_id=u.id JOIN organizations o ON o.id=m.organization_id JOIN organization_mandates d ON d.organization_id=o.id AND d.subject_user_id=u.id JOIN role_permissions rp ON rp.role=m.role WHERE u.id=? AND u.status='ACTIVE' AND m.active=true AND ((o.type='UNIVERSITY' AND m.role='SCHOOL_STAFF' AND d.kind='SCHOOL_PRIMARY') OR (o.type='ENTERPRISE' AND m.role='ENTERPRISE' AND d.kind='ENTERPRISE_PRIMARY')) AND o.id=? AND o.status='VERIFIED' AND rp.permission_code=? AND d.state='ACTIVE' AND d.valid_from<=? AND ?<d.valid_until FOR SHARE",user,org,capability,utc(clock.instant()),utc(clock.instant()));
        if(rows.size()!=1||restrictions.denied(user,org,rows.isEmpty()?null:rows.getFirst().get("id").toString()))throw failure(404,"RESOURCE_NOT_FOUND");
        var r=rows.getFirst();if(expected!=null&&((Number)r.get("version")).longValue()!=expected)throw failure(409,"VERSION_CONFLICT");return r;
    }
    @Transactional(propagation=Propagation.MANDATORY)
    public void independent(String actor,Map<String,Object> app){
        if(actor.equals(app.get("owner_user_id"))||actor.equals(app.get("nominee_user_id")))throw failure(403,"REVIEWER_CONFLICT");
        String org=(String)app.get("target_organization_id");if(org!=null)noInterest(actor,org);
    }
    /** Read predicate for menus/owner projections. Expected lack of mandate is a value, not a failed nested TX. */
    @Transactional(propagation=Propagation.MANDATORY)
    public Optional<Map<String,Object>> findMandate(Authentication auth,String org,String capability){
        try{return Optional.of(mandate(auth,org,capability,null));}
        catch(vn.utbridora.auth.operations.OperationFailure denied){if(denied.status==403||denied.status==404)return Optional.empty();throw denied;}
    }
    public void noInterest(String actor,String org){if(jdbc.queryForObject("SELECT COUNT(*) FROM memberships WHERE user_id=? AND organization_id=? AND active=true",Long.class,actor,org)>0||jdbc.queryForObject("SELECT COUNT(*) FROM organization_mandates WHERE subject_user_id=? AND organization_id=? AND state='ACTIVE'",Long.class,actor,org)>0||jdbc.queryForObject("SELECT COUNT(*) FROM organization_applications WHERE target_organization_id=? AND (owner_user_id=? OR nominee_user_id=?) AND state IN ('DRAFT','SUBMITTED','NEEDS_CHANGES')",Long.class,org,actor,actor)>0)throw failure(403,"REVIEWER_CONFLICT");}
    public void unrestricted(String user,String org,String mandate){if(restrictions.denied(user,org,mandate))throw failure(409,"EMERGENCY_RESTRICTION_ACTIVE");}
    public Map<String,Object> organization(String id,boolean lock){return jdbc.queryForList("SELECT * FROM organizations WHERE id=?"+(lock?" FOR UPDATE":""),uuid(id)).stream().findFirst().orElseThrow(()->failure(404,"RESOURCE_NOT_FOUND"));}
    public void invalidate(Collection<String> users){users.stream().filter(Objects::nonNull).distinct().sorted().forEach(id->jdbc.update("UPDATE users SET security_version=security_version+1,updated_at=? WHERE id=?",utc(clock.instant()),id));}
    public void membership(String user,String org,String type){String role=type.equals("UNIVERSITY")?"SCHOOL_STAFF":"ENTERPRISE";jdbc.update("INSERT INTO memberships(id,user_id,organization_id,role,active,created_at,updated_at) VALUES(?,?,?,?,true,?,?) ON DUPLICATE KEY UPDATE active=true,updated_at=VALUES(updated_at)",UUID.randomUUID().toString(),user,org,role,utc(clock.instant()),utc(clock.instant()));}
    public void event(String actor,String action,String id,String org,Map<String,Object> metadata){audit.workflow(actor,action,id,org,metadata);}
    public void notify(String user,String app,String event){jdbc.update("INSERT INTO org_notification_outbox(id,event_id,recipient_user_id,recipient_email,application_id,template_code,state,created_at) SELECT ?,?,id,email,?,?,'QUEUED',? FROM users WHERE id=? AND status='ACTIVE'",UUID.randomUUID().toString(),UUID.randomUUID().toString(),app,event,utc(clock.instant()),user);}
    @Transactional(readOnly=true)
    public Map<String,Object> own(Authentication auth,int page,int size){String user=identity.current(auth);OrganizationApplications.bounds(page,size);var all=jdbc.queryForList("SELECT * FROM organization_mandates WHERE subject_user_id=? ORDER BY valid_from DESC,id LIMIT ? OFFSET ?",user,size,page*size);return OrganizationApplications.page(all.stream().map(this::view).toList(),jdbc.queryForObject("SELECT COUNT(*) FROM organization_mandates WHERE subject_user_id=?",Long.class,user),page,size);}
    public Map<String,Object> view(Map<String,Object> r){var o=new LinkedHashMap<String,Object>();for(var f:new String[][]{{"id","id"},{"organizationId","organization_id"},{"subjectUserId","subject_user_id"},{"kind","kind"},{"state","state"},{"version","version"},{"decisionRef","decision_ref"}})o.put(f[0],r.get(f[1]));for(var f:new String[][]{{"validFrom","valid_from"},{"validUntil","valid_until"}})o.put(f[0],OnboardingIdentity.time(r.get(f[1])));o.put("permissionCeiling",wire(stored(r.get("permission_ceiling_json").toString())));o.put("profileFieldCeiling",wire(stored(r.get("profile_field_ceiling_json").toString())));var person=jdbc.queryForMap("SELECT u.display_name,u.email,o.name AS organization_name FROM users u JOIN organizations o ON o.id=? WHERE u.id=?",r.get("organization_id"),r.get("subject_user_id"));o.put("subjectDisplayName",person.get("display_name"));o.put("subjectEmail",person.get("email"));o.put("organizationName",person.get("organization_name"));o.put("directPermissionCodes",wire(stored(r.getOrDefault("direct_permissions_json","[]").toString())));o.put("directProfileReadFields",wire(stored(r.getOrDefault("direct_profile_fields_json","[]").toString())));o.put("directScope",r.getOrDefault("direct_scope","NONE"));o.put("directConfigured",Boolean.TRUE.equals(r.get("direct_configured")));o.put("effective",effective(r));return o;}
    public boolean effective(Map<String,Object> r){return "ACTIVE".equals(r.get("state"))&&!clock.instant().isBefore(OnboardingIdentity.time(r.get("valid_from")))&&clock.instant().isBefore(OnboardingIdentity.time(r.get("valid_until")))&&!restrictions.denied((String)r.get("subject_user_id"),(String)r.get("organization_id"),(String)r.get("id"))&&jdbc.queryForObject("SELECT COUNT(*) FROM users u JOIN memberships m ON m.user_id=u.id JOIN organizations o ON o.id=m.organization_id WHERE u.id=? AND o.id=? AND u.status='ACTIVE' AND m.active=true AND o.status='VERIFIED' AND ((o.type='UNIVERSITY' AND m.role='SCHOOL_STAFF') OR (o.type='ENTERPRISE' AND m.role='ENTERPRISE'))",Long.class,r.get("subject_user_id"),r.get("organization_id"))>0;}

    @Transactional(propagation=Propagation.MANDATORY)
    public Set<String> effectivePrimaryOrganizations(Authentication auth) {
        var rows = jdbc.queryForList("""
            SELECT * FROM organization_mandates
            WHERE subject_user_id = ? AND state = 'ACTIVE'
              AND kind IN ('SCHOOL_PRIMARY', 'ENTERPRISE_PRIMARY')
            FOR SHARE
            """, identity.current(auth));
        var organizations = new HashSet<String>();
        for (var row : rows) {
            if (effective(row)) organizations.add((String) row.get("organization_id"));
        }
        return organizations;
    }
    @SuppressWarnings("unchecked") public Map<String,Object> command(OperationLedger ledger,String user,String org,String operation,String key,Object payload,java.util.function.Supplier<Map<String,Object>> effect){return ledger.execute(new OperationLedger.Command(user,org,operation,key,payload,200),Map.class,effect::get,r->(String)r.get("id"));}
}
