package vn.utbridora.auth.onboarding;

import java.time.*;import java.util.*;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.jdbc.core.JdbcTemplate;import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;import org.springframework.transaction.annotation.*;
import vn.utbridora.auth.authorization.EmergencyAuthority;
import static vn.utbridora.auth.operations.WorkflowValues.failure;
import static vn.utbridora.auth.operations.WorkflowValues.utc;
import static vn.utbridora.auth.partner.PartnerJson.*;

/** T1-owned current authority and legal source; publication reads never require target mandate. */
@Service
public class PartnerAuthority {
    /** Trusted SQL read projection for directory filtering, same current receiver sources as receivers(). */
    public static String receiverPredicate(){return "EXISTS(SELECT 1 FROM organization_mandates receiver JOIN users account_row ON account_row.id=receiver.subject_user_id JOIN memberships membership_row ON membership_row.user_id=account_row.id AND membership_row.organization_id=receiver.organization_id AND membership_row.active=true JOIN role_permissions capability ON capability.role=membership_row.role AND capability.permission_code='partner:connection:manage' WHERE receiver.organization_id=o.id AND receiver.state='ACTIVE' AND receiver.valid_from<=? AND ?<receiver.valid_until AND account_row.status='ACTIVE' AND (account_row.locked_until IS NULL OR account_row.locked_until<=UTC_TIMESTAMP(6)) AND ((o.type='UNIVERSITY' AND membership_row.role='SCHOOL_STAFF' AND receiver.kind='SCHOOL_PRIMARY') OR (o.type='ENTERPRISE' AND membership_row.role='ENTERPRISE' AND receiver.kind='ENTERPRISE_PRIMARY')) AND JSON_CONTAINS(receiver.permission_ceiling_json,JSON_QUOTE('partner:connection:manage')) AND NOT EXISTS(SELECT 1 FROM network_emergency_restrictions deny_row WHERE deny_row.restriction_state='ACTIVE' AND (deny_row.organization_id=o.id OR deny_row.account_id=account_row.id OR deny_row.mandate_id=receiver.id)))";}
    private final JdbcTemplate jdbc;private final OnboardingIdentity identity;private final OrganizationAuthority authority;private final EmergencyAuthority restrictions;private final Clock clock;
    public PartnerAuthority(JdbcTemplate j,OnboardingIdentity i,OrganizationAuthority a,EmergencyAuthority r,@Qualifier("onboardingClock")Clock c){jdbc=j;identity=i;authority=a;restrictions=r;clock=c;}
    @Transactional(propagation=Propagation.MANDATORY)public String current(Authentication auth){String u=identity.current(auth);if(restrictions.denied(u,null,null))throw failure(403,"FORBIDDEN");return u;}
    @Transactional(propagation=Propagation.MANDATORY)public String discovery(Authentication auth){String u=current(auth);if(!identity.hasProof(u))throw failure(403,"EMAIL_PROOF_REQUIRED");return u;}
    @Transactional(propagation=Propagation.MANDATORY)public Map<String,Object> eligibility(Authentication auth){String u=current(auth);boolean proof=identity.hasProof(u);return obj("mode","SELF","eligible",proof,"reason",proof?null:"EMAIL_PROOF_REQUIRED","actions",proof?List.of("OPEN_DISCOVERY","START_OR_TRACK_VERIFICATION"):List.of("VERIFY_CURRENT_EMAIL"));}
    @Transactional(propagation=Propagation.MANDATORY)public Map<String,Object> require(Authentication auth,String org,String capability){
        current(auth);var m=authority.mandate(auth,uuid(org),capability,null);
        if(!strings(stored(m.get("permission_ceiling_json"))).contains(capability))throw failure(403,"FORBIDDEN");return m;
    }
    @Transactional(propagation=Propagation.MANDATORY)public Map<String,Object> legal(String org){uuid(org);jdbc.queryForList("SELECT id FROM organizations WHERE id=? FOR SHARE",org);var row=authority.organization(org,false);if(!"VERIFIED".equals(row.get("status"))||restrictions.denied(null,org,null))throw failure(404,"RESOURCE_NOT_FOUND");return row;}
    @Transactional(propagation=Propagation.MANDATORY)
    public void requireWorkspaceMember(Authentication auth,String org){
        String user=current(auth);
        String role="UNIVERSITY".equals(legal(org).get("type"))?"SCHOOL_STAFF":"ENTERPRISE";
        if(restrictions.denied(user,org,null)||jdbc.queryForList("""
                SELECT id FROM memberships
                WHERE user_id=? AND organization_id=? AND role=? AND active=true FOR SHARE
                """,String.class,user,org,role).isEmpty())throw failure(404,"RESOURCE_NOT_FOUND");
    }
    @Transactional(propagation=Propagation.MANDATORY)public String operator(Authentication auth){String u=authority.admin(auth,"organization:admin:review");if(jdbc.queryForList("SELECT user_id FROM partner_campaign_operator_grants WHERE user_id=? AND permission_code='partner:publication-campaign:manage' AND state='ACTIVE' AND purpose='PARTNER_DIRECTORY_VOLUNTARY_PUBLICATION' AND valid_from<=? AND ?<valid_until FOR SHARE",String.class,u,utc(clock.instant()),utc(clock.instant())).isEmpty())throw failure(403,"FORBIDDEN");return u;}
    @Transactional(propagation=Propagation.MANDATORY)public List<String> managers(String org){
        return capable(org,"partner:profile:manage");
    }
    @Transactional(propagation=Propagation.MANDATORY)public List<String> receivers(String org){return capable(org,"partner:connection:manage");}
    /** Formal current representatives for an explicitly granted private ReviewCase purpose. No partner grant is inferred. */
    @Transactional(propagation=Propagation.MANDATORY)public List<String> caseRepresentatives(String org){var rows=jdbc.queryForList("SELECT d.id,d.subject_user_id FROM organization_mandates d JOIN organizations o ON o.id=d.organization_id JOIN users u ON u.id=d.subject_user_id JOIN memberships m ON m.user_id=u.id AND m.organization_id=d.organization_id WHERE o.id=? AND o.status='VERIFIED' AND d.state='ACTIVE' AND d.valid_from<=? AND ?<d.valid_until AND u.status='ACTIVE' AND (u.locked_until IS NULL OR u.locked_until<=UTC_TIMESTAMP(6)) AND m.active=true AND ((o.type='UNIVERSITY' AND m.role='SCHOOL_STAFF' AND d.kind='SCHOOL_PRIMARY') OR (o.type='ENTERPRISE' AND m.role='ENTERPRISE' AND d.kind='ENTERPRISE_PRIMARY')) FOR SHARE",uuid(org),utc(clock.instant()),utc(clock.instant()));return rows.stream().filter(r->!restrictions.denied(r.get("subject_user_id").toString(),org,r.get("id").toString())).map(r->r.get("subject_user_id").toString()).distinct().sorted().toList();}
    private List<String> capable(String org,String capability){
        var rows=jdbc.queryForList("SELECT d.* FROM organization_mandates d JOIN organizations o ON o.id=d.organization_id JOIN users u ON u.id=d.subject_user_id JOIN memberships m ON m.user_id=u.id AND m.organization_id=d.organization_id JOIN role_permissions p ON p.role=m.role AND p.permission_code=? WHERE d.organization_id=? AND o.status='VERIFIED' AND d.state='ACTIVE' AND d.valid_from<=? AND ?<d.valid_until AND u.status='ACTIVE' AND (u.locked_until IS NULL OR u.locked_until<=UTC_TIMESTAMP(6)) AND m.active=true AND ((o.type='UNIVERSITY' AND m.role='SCHOOL_STAFF' AND d.kind='SCHOOL_PRIMARY') OR (o.type='ENTERPRISE' AND m.role='ENTERPRISE' AND d.kind='ENTERPRISE_PRIMARY')) FOR SHARE",capability,org,utc(clock.instant()),utc(clock.instant()));
        // The role ceiling and exact current mandate must both contain the requested capability.
        return rows.stream().filter(m->strings(stored(m.get("permission_ceiling_json"))).contains(capability)&&jdbc.queryForObject("SELECT COUNT(*) FROM role_permissions WHERE role=? AND permission_code=?",Long.class,"SCHOOL_PRIMARY".equals(m.get("kind"))?"SCHOOL_STAFF":"ENTERPRISE",capability)>0&&!restrictions.denied(m.get("subject_user_id").toString(),org,m.get("id").toString())).map(m->m.get("subject_user_id").toString()).distinct().sorted().toList();
    }
    /** History purpose does not require the organization to remain operational; no mutation authority. */
    @Transactional(propagation=Propagation.MANDATORY)public String connectionHistory(Authentication auth,String org){String user=current(auth);var rows=jdbc.queryForList("SELECT d.* FROM organization_mandates d JOIN memberships m ON m.user_id=d.subject_user_id AND m.organization_id=d.organization_id JOIN organizations o ON o.id=d.organization_id JOIN role_permissions p ON p.role=m.role AND p.permission_code='partner:connection:manage' WHERE d.organization_id=? AND d.subject_user_id=? AND d.state='ACTIVE' AND d.valid_from<=? AND ?<d.valid_until AND m.active=true AND ((o.type='UNIVERSITY' AND m.role='SCHOOL_STAFF' AND d.kind='SCHOOL_PRIMARY') OR (o.type='ENTERPRISE' AND m.role='ENTERPRISE' AND d.kind='ENTERPRISE_PRIMARY')) FOR SHARE",uuid(org),user,utc(clock.instant()),utc(clock.instant()));if(rows.size()!=1||!strings(stored(rows.getFirst().get("permission_ceiling_json"))).contains("partner:connection:manage")||restrictions.denied(user,null,rows.getFirst().get("id").toString()))throw failure(404,"RESOURCE_NOT_FOUND");return user;}
    @Transactional(propagation=Propagation.MANDATORY)public boolean currentOperator(String user){
        jdbc.queryForObject("SELECT lock_name FROM core_locks WHERE lock_name='GLOBAL_ADMIN' FOR SHARE",String.class);
        var rows=jdbc.queryForList("SELECT g.user_id FROM partner_campaign_operator_grants g JOIN users u ON u.id=g.user_id JOIN memberships m ON m.user_id=u.id AND m.role='ADMIN' AND m.organization_id IS NULL AND m.active=true JOIN role_permissions p ON p.role=m.role AND p.permission_code='organization:admin:review' WHERE g.user_id=? AND g.permission_code='partner:publication-campaign:manage' AND g.state='ACTIVE' AND g.purpose='PARTNER_DIRECTORY_VOLUNTARY_PUBLICATION' AND g.valid_from<=? AND ?<g.valid_until AND u.status='ACTIVE' AND (u.locked_until IS NULL OR u.locked_until<=UTC_TIMESTAMP(6)) FOR SHARE",user,utc(clock.instant()),utc(clock.instant()));
        return !rows.isEmpty()&&!restrictions.denied(user,null,null);
    }
}
