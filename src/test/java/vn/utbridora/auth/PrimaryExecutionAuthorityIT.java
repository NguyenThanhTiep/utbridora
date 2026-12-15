package vn.utbridora.auth;

import java.time.*;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.core.Authentication;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ObjectNode;
import vn.utbridora.auth.onboarding.OrganizationMandateExecution;
import vn.utbridora.auth.operations.OperationFailure;
import static org.junit.jupiter.api.Assertions.*;
import static vn.utbridora.auth.onboarding.OrganizationJson.*;

/** Real SQL + native term activation, governed decisions and scoped owner read gates. */
class PrimaryExecutionAuthorityIT extends OrganizationOnboardingFixture {
    @Autowired OrganizationMandateExecution execution;
    @Autowired vn.utbridora.auth.modules.cooperation.application.VerificationService verifications;
    final String reviewCode="enterprise_verification:school:review";
    Map<String,Object> approve(String email,Authentication admin,List<String> direct,List<String> mask) throws Exception {
        var app=reviewed(admin,submitted(auth(email),true));
        var decision=(ObjectNode)approval(app,true).deepCopy();var plan=(ObjectNode)decision.get("mandatePlan");
        plan.set("directPermissionCodes",JSON.valueToTree(direct));plan.set("directProfileReadFields",JSON.valueToTree(mask));plan.put("directScope",direct.isEmpty()?"NONE":"ACTIVE_TERMS");
        return as(admin,()->review.decide(admin,app.get("id").toString(),key(),input(encode(decision),"DecisionInput")));
    }
    String activateTerm(Authentication owner,String school,long version) {
        var today=LocalDate.now(ZoneId.of("Asia/Ho_Chi_Minh"));
        var term=termManagement.create(owner,key(),input(encode(Map.of("schoolOrgId",school,"termCode","DIRECT-"+key().substring(0,8).toUpperCase(Locale.ROOT),"startDate",today.toString(),"endDate",today.plusDays(30).toString(),"expectedMandateVersion",version)),"TermInput"));
        String id=term.get("id").toString();var catalog=new LinkedHashMap<String,Object>();catalog.put("expectedCatalogVersion",null);catalog.put("expectedTermVersion",1);catalog.put("expectedMandateVersion",version);catalog.put("entries",List.of(Map.of("kind","MAJOR","code","IT","name","Synthetic major","majorCodes",List.of(),"status","ACTIVE")));
        catalogManagement.replace(owner,id,key(),input(encode(catalog),"CatalogInput"));termManagement.update(owner,id,key(),version(1),"ACTIVATE");return id;
    }
    Map<String,Object> amend(Authentication maker,String org,String mandate,long version,List<String> direct,List<String> fields) {
        var ceiling=stored(jdbc.queryForObject("SELECT permission_ceiling_json FROM organization_mandates WHERE id=?",String.class,mandate));
        var mask=stored(jdbc.queryForObject("SELECT profile_field_ceiling_json FROM organization_mandates WHERE id=?",String.class,mandate));
        return as(maker,()->governance.propose(maker,key(),input(encode(Map.of("plan",Map.of("action","AMEND_MANDATE_PERMISSIONS","targetId",mandate,"payload",Map.of("expectedVersion",version,"permissionCodes",wire(ceiling),"profileReadFields",wire(mask),"directPermissionCodes",direct,"directProfileReadFields",fields,"directScope",direct.isEmpty()?"NONE":"ACTIVE_TERMS","decisionRef","SYNTHETIC-DIRECT-AMEND")),"evidenceRefs",eventEvidence(org),"reason","Synthetic independent direct-execution amendment")),"NetSensitiveProposal")));
    }
    @Test void ownerExecutesOnlyApprovedWorkInOwnActiveTermWithoutSelfGrant() throws Exception {
        String email=account();var admin=administrator();var approved=approve(email,admin,List.of(reviewCode),List.of());String org=approved.get("targetOrganizationId").toString();var owner=auth(email);
        assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM school_delegations WHERE school_org_id=?",Integer.class,org));
        String term=activateTerm(owner,org,1);
        var scopes=delegationAccess.currentScopes(owner,reviewCode);assertEquals(1,scopes.size());assertEquals(term,scopes.getFirst().termId());
        assertTrue(verifications.list(owner,org,true,null,null,0,25).content().isEmpty());
        assertCode(404,"RESOURCE_NOT_FOUND",()->delegationAccess.capture(owner,org,term,"schoolRosterImport:manage"));
        String other=activated(auth(account()),admin,true).get("targetOrganizationId").toString();
        assertCode(404,"RESOURCE_NOT_FOUND",()->verifications.list(owner,other,true,null,null,0,25));
        var stamp=delegationAccess.capture(owner,org,term,reviewCode);assertNotNull(stamp.id());
        assertNotEquals(vn.utbridora.auth.operations.WorkflowValues.actor(owner),jdbc.queryForObject("SELECT granted_by FROM school_delegations WHERE id=?",String.class,stamp.id()));
        String enterpriseEmail=account();String enterprise=activated(auth(enterpriseEmail),admin,false).get("targetOrganizationId").toString();var enterpriseOwner=auth(enterpriseEmail);
        var data=new vn.utbridora.auth.modules.cooperation.api.CooperationDtos.VerificationInput(org,null,"0312282561","Synthetic enterprise","Synthetic address","Synthetic contact","contact@example.test","0901234567",List.of());
        var draft=verifications.create(enterpriseOwner,enterprise,key(),data);
        var evidence=files.upload(enterpriseOwner,key(),new vn.utbridora.auth.files.FileContracts.ResourceRef(vn.utbridora.auth.files.FileContracts.ResourceType.ENTERPRISE_VERIFICATION,draft.verificationId()),vn.utbridora.auth.files.FileContracts.FilePurpose.VERIFICATION,new org.springframework.mock.web.MockMultipartFile("file","evidence.pdf","application/pdf",PDF),enterprise);scanFiles(evidence.fileId());
        var withEvidence=new vn.utbridora.auth.modules.cooperation.api.CooperationDtos.VerificationInput(org,null,data.registrationCode(),data.registeredName(),data.address(),data.contactName(),data.contactEmail(),data.contactPhone(),List.of(evidence.fileId()));
        var saved=verifications.update(enterpriseOwner,enterprise,draft.verificationId(),key(),new vn.utbridora.auth.modules.cooperation.api.CooperationDtos.UpdateVerificationData(draft.version(),withEvidence));
        var submitted=verifications.submit(enterpriseOwner,enterprise,draft.verificationId(),key(),new vn.utbridora.auth.modules.cooperation.api.CooperationDtos.SubmitVerification(saved.version()));
        assertEquals(submitted.verificationId(),verifications.list(owner,org,true,null,null,0,25).content().getFirst().verificationId());
        var result=verifications.decide(owner,org,submitted.verificationId(),key(),new vn.utbridora.auth.modules.cooperation.api.CooperationDtos.VerificationDecision(submitted.version(),vn.utbridora.auth.modules.cooperation.api.CooperationDtos.DecisionType.APPROVE,null,"SYNTHETIC-DIRECT-REVIEW",List.of()));assertEquals(vn.utbridora.auth.modules.cooperation.domain.VerificationState.APPROVED,result.state());
        assertCode(403,"SELF_GRANT_FORBIDDEN",()->mandateRoots.issue(owner,term,key(),input(encode(Map.of("subjectUserId",vn.utbridora.auth.operations.WorkflowValues.actor(owner),"expectedMandateVersion",1,"permissionCodes",List.of(reviewCode),"profileReadFields",List.of(),"validFrom",now.get().toString(),"validUntil",now.get().plusSeconds(3600).toString(),"decisionRef","SYNTHETIC-SELF")),"DelegationInput")));
    }
    @Test void amendmentNeedsSecondAdminAndRevokesOldDurableStampWithoutChangingDelegateCeiling() throws Exception {
        String email=account();var maker=administrator();var checker=administrator();var approved=approve(email,maker,List.of(reviewCode),List.of());String org=approved.get("targetOrganizationId").toString();String term=activateTerm(auth(email),org,1);
        String mandate=jdbc.queryForObject("SELECT id FROM organization_mandates WHERE organization_id=?",String.class,org);
        String ceiling=jdbc.queryForObject("SELECT permission_ceiling_json FROM organization_mandates WHERE id=?",String.class,mandate);
        var owner=auth(email);var stamp=delegationAccess.capture(owner,org,term,reviewCode);
        var proposal=amend(maker,org,mandate,1,List.of(),List.of());assertCode(403,"REVIEWER_CONFLICT",()->confirm(maker,proposal));assertFalse(delegationAccess.currentScopes(owner,reviewCode).isEmpty());
        assertEquals("APPLIED",confirm(checker,proposal).get("state"));assertTrue(delegationAccess.currentScopes(auth(email),reviewCode).isEmpty());
        assertCode(404,"RESOURCE_NOT_FOUND",()->delegationAccess.requireStamp(stamp.id(),stamp.version(),vn.utbridora.auth.operations.WorkflowValues.actor(owner),org,term,reviewCode));
        assertEquals(OrganizationMandateExecution.values(ceiling),OrganizationMandateExecution.values(jdbc.queryForObject("SELECT permission_ceiling_json FROM organization_mandates WHERE id=?",String.class,mandate)));
        assertEquals(0,jdbc.queryForObject("SELECT active FROM school_delegations WHERE id=?",Integer.class,stamp.id()));
    }
    @Test void directProfileMaskIsSeparateAndClosingTermStopsExecution() throws Exception {
        String email=account();var admin=administrator();var approved=approve(email,admin,List.of("student_profile:school:read"),List.of("displayName"));String org=approved.get("targetOrganizationId").toString();String term=activateTerm(auth(email),org,1);
        assertEquals(Set.of("displayName"),delegationAccess.profileFields(auth(email),org,term));
        termManagement.update(auth(email),term,key(),version(2),"CLOSE");
        assertTrue(delegationAccess.currentScopes(auth(email),"student_profile:school:read").isEmpty());
    }
    @Test void existingCeilingAloneDoesNotCreateDirectAuthority() throws Exception {
        String email=account();var admin=administrator();String org=activated(auth(email),admin,true).get("targetOrganizationId").toString();String term=activateTerm(auth(email),org,1);
        assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM school_delegations WHERE school_org_id=?",Integer.class,org));
        assertCode(404,"RESOURCE_NOT_FOUND",()->delegationAccess.capture(auth(email),org,term,"schoolRosterImport:manage"));
    }
    @Test void delegatingWorkDoesNotRemoveOwnersIndependentDirectAuthority() throws Exception {
        String email=account();var admin=administrator();String permission="schoolRosterImport:manage";String org=approve(email,admin,List.of(permission),List.of()).get("targetOrganizationId").toString();String term=activateTerm(auth(email),org,1);
        String staffEmail=account();var invite=members.invite(auth(email),org,key(),input(encode(Map.of("email",staffEmail,"role","SCHOOL_STAFF","expectedMandateVersion",1)),"InviteMemberInput"));
        members.respond(auth(staffEmail),invite.get("id").toString(),input("{\"token\":null,\"displayName\":null,\"newPassword\":null,\"expectedVersion\":1}","AcceptMemberInput"),true);
        var owner=auth(email);String staff=vn.utbridora.auth.operations.WorkflowValues.actor(auth(staffEmail));
        var root=mandateRoots.issue(owner,term,key(),input(encode(Map.of("subjectUserId",staff,"expectedMandateVersion",1,"permissionCodes",List.of(permission),"profileReadFields",List.of(),"validFrom",now.get().toString(),"validUntil",now.get().plusSeconds(3600).toString(),"decisionRef","SYNTHETIC-INDEPENDENT-STAFF")),"DelegationInput"));
        assertTrue(delegationAccess.currentAssignment(root.get("id").toString(),staff,org,term,permission));assertEquals(1,delegationAccess.currentScopes(owner,permission).size());
        assertNotEquals(root.get("id"),delegationAccess.capture(owner,org,term,permission).id());
    }
}
