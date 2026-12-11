package vn.utbridora.auth;

import java.util.*;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.Authentication;
import tools.jackson.databind.node.ObjectNode;
import vn.utbridora.auth.onboarding.OrganizationMandatePermissionCatalog;
import static org.junit.jupiter.api.Assertions.*;
import static vn.utbridora.auth.onboarding.OrganizationJson.*;

/** Exercises real governed issuance; fixtures are isolated and never grant a production account. */
class OrganizationMandatePermissionsIT extends OrganizationOnboardingFixture {
    @Test void initialEnterpriseApprovalCanIssueExplicitScreeningAndProjectCeilings() throws Exception {
        var owner=auth(account()); var admin=administrator();
        var application=reviewed(admin,submitted(owner,false));
        ObjectNode decision=(ObjectNode)approval(application,false).deepCopy();
        ((ObjectNode)decision.get("mandatePlan")).set("enterprisePermissionCeiling",
            JSON.valueToTree(OrganizationMandatePermissionCatalog.ENTERPRISE));
        var approved=as(admin,()->review.decide(admin,application.get("id").toString(),key(),input(encode(decision),"DecisionInput")));
        var codes=stored(jdbc.queryForObject("SELECT permission_ceiling_json FROM organization_mandates WHERE organization_id=?",String.class,approved.get("targetOrganizationId")));
        Set<String> actual=new HashSet<>();codes.forEach(code->actual.add(code.asString()));
        assertEquals(OrganizationMandatePermissionCatalog.ENTERPRISE,actual);
        assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM screening_assignments WHERE granted_by=?",Integer.class,vn.utbridora.auth.operations.WorkflowValues.actor(owner)));
        assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM freelance_project_assignments WHERE granted_by=?",Integer.class,vn.utbridora.auth.operations.WorkflowValues.actor(owner)));
    }

    @Test void schoolInitialCeilingIncludesCompletionAndProjectReviewWithoutImplicitDelegation() throws Exception {
        String ownerEmail=account();var owner=auth(ownerEmail);var admin=administrator();
        var application=reviewed(admin,submitted(owner,true));
        ObjectNode decision=(ObjectNode)approval(application,true).deepCopy();
        ((ObjectNode)decision.get("mandatePlan")).set("schoolPermissionCeiling",JSON.valueToTree(OrganizationMandatePermissionCatalog.SCHOOL));
        var approved=as(admin,()->review.decide(admin,application.get("id").toString(),key(),input(encode(decision),"DecisionInput")));
        String school=approved.get("targetOrganizationId").toString();
        assertEquals(25,stored(jdbc.queryForObject("SELECT permission_ceiling_json FROM organization_mandates WHERE organization_id=?",String.class,school)).size());
        assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM school_delegations WHERE school_org_id=?",Integer.class,school));
        assertTrue(delegationAccess.currentScopes(auth(ownerEmail),"t3:grades:publish").isEmpty());
    }

    @Test void wholeSetAmendmentRequiresIndependentConfirmationRejectsStaleAndKeepsIdentityAndHistory() throws Exception {
        String email=account();var maker=administrator();var checker=administrator();
        var approved=activated(auth(email),maker,false);String org=approved.get("targetOrganizationId").toString();
        String id=jdbc.queryForObject("SELECT id FROM organization_mandates WHERE organization_id=?",String.class,org);
        var original=jdbc.queryForMap("SELECT subject_user_id,organization_id,valid_from,valid_until,source_application_id,source_submission_no,decision_ref FROM organization_mandates WHERE id=?",id);
        var add=proposal(maker,org,id,1,List.of("SCREENING_MANAGE","SCREENING_DELEGATE","SCREENING_ASSESS","FREELANCE_PROJECT_MANAGE"));
        assertCode(403,"REVIEWER_CONFLICT",()->confirm(maker,add));
        assertEquals("APPLIED",confirm(checker,add).get("state"));
        var snapshot=as(checker,()->governance.read(checker,add.get("id").toString()));
        assertTrue(((Map<?,?>)snapshot.get("mandateTarget")).containsKey("permissionCeiling"));
        var previousSession=auth(email);
        var remove=proposal(maker,org,id,2,List.of("SCREENING_MANAGE"));
        var competing=proposal(maker,org,id,2,List.of("FREELANCE_PROJECT_MANAGE"));
        assertEquals("APPLIED",confirm(checker,remove).get("state"));
        assertEquals("STALE",confirm(checker,competing).get("state"));
        assertCode(401,"SESSION_EXPIRED",()->identity.status(previousSession));
        assertEquals(List.of("SCREENING_MANAGE"),wire(stored(jdbc.queryForObject("SELECT permission_ceiling_json FROM organization_mandates WHERE id=?",String.class,id))));
        assertEquals(original,jdbc.queryForMap("SELECT subject_user_id,organization_id,valid_from,valid_until,source_application_id,source_submission_no,decision_ref FROM organization_mandates WHERE id=?",id));
        assertEquals(2,jdbc.queryForObject("SELECT COUNT(*) FROM audit_logs WHERE resource_id=? AND action='ORG_MANDATE_PERMISSIONS_AMENDED'",Integer.class,id));
        assertEquals("APPROVED",jdbc.queryForObject("SELECT state FROM organization_applications WHERE id=?",String.class,approved.get("id")));
    }

    @Test void amendmentCannotInjectAdminOrChangeScopeOrRetainUnscopedStudentFields() throws Exception {
        var maker=administrator();var approved=activated(auth(account()),maker,false);
        String org=approved.get("targetOrganizationId").toString(),id=jdbc.queryForObject("SELECT id FROM organization_mandates WHERE organization_id=?",String.class,org);
        assertCode(422,"MANDATE_PLAN_INVALID",()->proposal(maker,org,id,1,List.of("membership:admin:write")));
        assertCode(422,"MANDATE_PLAN_INVALID",()->proposal(maker,org,id,1,List.of("t3:grades:publish")));
    }

    private Map<String,Object> proposal(Authentication maker,String org,String id,long version,List<String> permissions) {
        return as(maker,()->governance.propose(maker,key(),input(encode(Map.of(
            "plan",Map.of("action","AMEND_MANDATE_PERMISSIONS","targetId",id,"payload",Map.of(
                "expectedVersion",version,"permissionCodes",permissions,"profileReadFields",List.of(),"decisionRef","SYNTHETIC-AMEND")),
            "evidenceRefs",eventEvidence(org),"reason","Synthetic scoped whole-set permission amendment")),"NetSensitiveProposal")));
    }
}
