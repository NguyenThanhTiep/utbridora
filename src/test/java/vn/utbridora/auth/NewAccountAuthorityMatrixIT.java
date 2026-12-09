package vn.utbridora.auth;

import java.nio.file.*;
import java.time.*;
import java.util.*;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.Authentication;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ObjectNode;
import static org.junit.jupiter.api.Assertions.*;
import static vn.utbridora.auth.onboarding.OrganizationJson.*;
import static vn.utbridora.auth.operations.WorkflowValues.actor;

/** New identities and legitimate approval/member/delegation workflows, isolated from demo8080. */
class NewAccountAuthorityMatrixIT extends OrganizationOnboardingFixture {
    @Test void newAccountVerificationAndScopedRightsMatrix() throws Exception {
        Path out=Paths.get(System.getProperty("matrix.audit.out","target/new-account-authority")).toAbsolutePath();
        Path privateConfig=Paths.get(System.getProperty("matrix.audit.private","target/new-account-authority/accounts.private.json")).toAbsolutePath();
        Files.createDirectories(out);Files.createDirectories(privateConfig.getParent());
        var emails=new LinkedHashMap<String,String>();
        for(String key:List.of("ACTIVE_WITHOUT_EMAIL_PROOF","EMAIL_VERIFIED_ROLELESS","APPLICATION_DRAFT","APPLICATION_SUBMITTED","APPLICATION_NEEDS_CHANGES","APPLICATION_REJECTED","ENTERPRISE_APPROVED_REPRESENTATIVE","SCHOOL_APPROVED_REPRESENTATIVE","MEMBER_INVITATION_PENDING","SCHOOL_MEMBER_NO_DELEGATION","SCHOOL_MEMBER_WITH_DELEGATION"))emails.put(key,account());
        var admin=administrator();String pendingEmail=address();issued(pendingEmail);
        assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM users WHERE email=?",Integer.class,pendingEmail));
        jdbc.update("DELETE FROM org_email_proofs WHERE user_id=?",actor(auth(emails.get("ACTIVE_WITHOUT_EMAIL_PROOF"))));
        assertCode(403,"EMAIL_PROOF_REQUIRED",()->apps.create(auth(emails.get("ACTIVE_WITHOUT_EMAIL_PROOF")),key(),createInput()));
        var draft=apps.create(auth(emails.get("APPLICATION_DRAFT")),key(),createInput());
        var submitted=submitted(auth(emails.get("APPLICATION_SUBMITTED")),false);
        var info=decideNonApproval(admin,submitted(auth(emails.get("APPLICATION_NEEDS_CHANGES")),false),"REQUEST_INFO");
        var rejected=decideNonApproval(admin,submitted(auth(emails.get("APPLICATION_REJECTED")),false),"REJECT");
        var enterprise=activated(auth(emails.get("ENTERPRISE_APPROVED_REPRESENTATIVE")),admin,false);
        String enterpriseId=enterprise.get("targetOrganizationId").toString();
        assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM enterprise_verifications WHERE enterprise_org_id=?",Integer.class,enterpriseId));
        var school=activated(auth(emails.get("SCHOOL_APPROVED_REPRESENTATIVE")),admin,true);
        String schoolId=school.get("targetOrganizationId").toString();
        var owner=auth(emails.get("SCHOOL_APPROVED_REPRESENTATIVE"));
        var mandate=(Map<?,?>)((List<?>)organizationAuthority.own(owner,0,25).get("content")).getFirst();
        var term=termManagement.create(owner,key(),input(encode(Map.of("schoolOrgId",schoolId,"termCode","NEW-ACCOUNT-MATRIX","startDate",LocalDate.now(ZoneOffset.UTC).minusDays(1).toString(),"endDate",LocalDate.now(ZoneOffset.UTC).plusMonths(6).toString(),"expectedMandateVersion",mandate.get("version"))),"TermInput"));
        String termId=term.get("id").toString();var catalog=new LinkedHashMap<String,Object>();
        catalog.put("expectedCatalogVersion",null);catalog.put("expectedTermVersion",1);catalog.put("expectedMandateVersion",1);
        catalog.put("entries",List.of(Map.of("kind","MAJOR","code","IT","name","Synthetic Information Technology","majorCodes",List.of(),"status","ACTIVE")));
        catalogManagement.replace(owner,termId,key(),input(encode(catalog),"CatalogInput"));termManagement.update(owner,termId,key(),version(1),"ACTIVATE");
        for(String k:List.of("MEMBER_INVITATION_PENDING","SCHOOL_MEMBER_NO_DELEGATION","SCHOOL_MEMBER_WITH_DELEGATION")){
            var invitation=members.invite(owner,schoolId,key(),input(encode(Map.of("email",emails.get(k),"role","SCHOOL_STAFF","expectedMandateVersion",1)),"InviteMemberInput"));
            if(!k.equals("MEMBER_INVITATION_PENDING")){
                var accept=new LinkedHashMap<String,Object>();accept.put("token",null);accept.put("displayName",null);accept.put("newPassword",null);accept.put("expectedVersion",1);
                members.respond(auth(emails.get(k)),invitation.get("id").toString(),input(encode(accept),"AcceptMemberInput"),true);
            }
        }
        String delegatedUser=actor(auth(emails.get("SCHOOL_MEMBER_WITH_DELEGATION")));
        var grant=new LinkedHashMap<String,Object>(Map.of("subjectUserId",delegatedUser,"expectedMandateVersion",1,"permissionCodes",List.of("schoolRosterImport:manage"),"profileReadFields",List.of(),"validFrom",now.get().minusSeconds(30).toString(),"validUntil",now.get().plusSeconds(86400).toString(),"decisionRef","SYNTHETIC-NEW-ACCOUNT-MATRIX"));
        assertCode(422,"DELEGATION_CEILING_EXCEEDED",()->mandateRoots.issue(owner,termId,key(),input(encode(grant),"DelegationInput")));
        grant.put("validFrom",now.get().toString());
        var delegation=mandateRoots.issue(owner,termId,key(),input(encode(grant),"DelegationInput"));
        assertTrue(delegationAccess.currentAssignment(delegation.get("id").toString(),delegatedUser,schoolId,termId,"schoolRosterImport:manage"));
        assertFalse(delegationAccess.currentAssignment(delegation.get("id").toString(),actor(auth(emails.get("SCHOOL_MEMBER_NO_DELEGATION"))),schoolId,termId,"schoolRosterImport:manage"));
        var scenarios=new ArrayList<Map<String,Object>>();
        for(var entry:emails.entrySet()){
            String k=entry.getKey(),email=entry.getValue();var row=new LinkedHashMap<String,Object>();
            row.put("key",k);row.put("email",email);row.put("emailVerified",!k.equals("ACTIVE_WITHOUT_EMAIL_PROOF"));
            row.put("expectedRole",k.startsWith("ENTERPRISE_APPROVED")?"ENTERPRISE":k.startsWith("SCHOOL_")?"SCHOOL_STAFF":null);
            row.put("organizationId",k.startsWith("ENTERPRISE_APPROVED")?enterpriseId:k.startsWith("SCHOOL_")?schoolId:null);row.put("termId",termId);
            row.put("hasDelegation",k.equals("SCHOOL_MEMBER_WITH_DELEGATION"));row.put("representative",k.endsWith("REPRESENTATIVE"));
            Map<String,Object> app=switch(k){case "APPLICATION_DRAFT"->draft;case "APPLICATION_SUBMITTED"->submitted;case "APPLICATION_NEEDS_CHANGES"->info;case "APPLICATION_REJECTED"->rejected;default->null;};
            row.put("applicationId",app==null?null:app.get("id"));row.put("applicationState",app==null?null:app.get("state"));scenarios.add(row);
        }
        var config=new LinkedHashMap<String,Object>();config.put("backend","http://127.0.0.1:"+port);config.put("password",PASSWORD);config.put("pendingEmail",pendingEmail);config.put("scenarios",scenarios);config.put("enterpriseId",enterpriseId);config.put("schoolId",schoolId);config.put("termId",termId);config.put("out",out.toString());
        Files.writeString(privateConfig,encode(config),StandardOpenOption.CREATE_NEW);
        var proof=Map.of("recordedAt",Instant.now().toString(),"isolatedDatabase",true,"pendingRegistrationHasUser",false,"enterpriseSchoolVerifications",0,"legitimateOrganizationApprovals",2,"memberInvitationPending",1,"membersAccepted",2,"delegatedPermissions",List.of("schoolRosterImport:manage"),"businessWritesToDemo8080",false);
        Files.writeString(out.resolve("ISOLATED_SETUP.json"),encode(proof));
        Process process=null;
        try {
            var builder=new ProcessBuilder(System.getProperty("matrix.audit.node","node"),Paths.get(System.getProperty("matrix.audit.script","scripts/role-menu/new-account-matrix-browser.cjs")).toAbsolutePath().toString());
            builder.directory(new java.io.File("web-demo"));builder.environment().put("NEW_ACCOUNT_MATRIX_CONFIG",privateConfig.toString());
            builder.redirectErrorStream(true).redirectOutput(out.resolve("BROWSER.log").toFile());process=builder.start();
            assertTrue(process.waitFor(8,TimeUnit.MINUTES),"New-account browser deadline; see BROWSER.log");
            assertEquals(0,process.exitValue(),"New-account browser matrix; see BROWSER.log");
        } finally {
            if(process!=null&&process.isAlive()){
                if(System.getProperty("os.name").toLowerCase(Locale.ROOT).contains("win"))new ProcessBuilder("taskkill","/PID",String.valueOf(process.pid()),"/T","/F").start().waitFor();else process.destroyForcibly();
            }
            Files.deleteIfExists(privateConfig);
        }
    }
    private Map<String,Object> decideNonApproval(Authentication admin,Map<String,Object> app,String decision){
        var checked=reviewed(admin,app);var in=(ObjectNode)approval(checked,false).deepCopy();in.put("decision",decision);in.put("reasonCode",decision.equals("REQUEST_INFO")?"ADDITIONAL_INFO_REQUIRED":"AUTHORITY_UNPROVEN");in.set("mandatePlan",JSON.nullNode());in.set("missingFields",JSON.valueToTree(decision.equals("REQUEST_INFO")?List.of("representativeBasis"):List.of()));
        return as(admin,()->review.decide(admin,app.get("id").toString(),key(),input(encode(in),"DecisionInput")));
    }
}
