package vn.utbridora.auth;

import java.io.*;import java.net.*;import java.net.http.*;import java.time.*;import java.util.*;import java.util.concurrent.*;
import org.junit.jupiter.api.Test;import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.when;
import org.springframework.beans.factory.annotation.Autowired;import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.core.Authentication;import org.springframework.test.context.TestPropertySource;
import tools.jackson.databind.JsonNode;import tools.jackson.databind.node.ObjectNode;
import vn.utbridora.auth.partner.*;import vn.utbridora.auth.files.*;import vn.utbridora.auth.files.FileContracts.*;
import static vn.utbridora.auth.onboarding.OrganizationJson.*;

/** Tests execute once with this suite's configuration; fixtures contain no inherited tests. */
class PartnerDirectoryIT extends PartnerDirectoryFixture {
    @Test void partner01RealApprovalsDefaultEmptyAndExplicitSubsetNeverMutateOldMandates()throws Exception{
        var owner=auth(account());var admin=administrator();var old=activated(owner,admin,false);String org=old.get("targetOrganizationId").toString();String prior=jdbc.queryForObject("SELECT permission_ceiling_json FROM organization_mandates WHERE organization_id=?",String.class,org);
        assertEquals("[]",prior);var refreshed=auth(((vn.utbridora.auth.security.AppPrincipal)owner.getPrincipal()).getUsername());assertCode(403,"FORBIDDEN",()->partners.create(refreshed,org,key()));
        for(boolean school:List.of(false,true)){var p=publisher(school);String ceiling=jdbc.queryForObject("SELECT permission_ceiling_json FROM organization_mandates WHERE organization_id=?",String.class,p.org());assertTrue(ceiling.contains("partner:profile:manage"));assertFalse(ceiling.contains("partner:connection:manage"));assertNotNull(partners.create(p.actor(),p.org(),key()).get("profileId"));}
        assertEquals(prior,jdbc.queryForObject("SELECT permission_ceiling_json FROM organization_mandates WHERE organization_id=?",String.class,org));
    }

    @Test @SuppressWarnings("unchecked") void partner02PublicationAudiencesMediaRevocationAndMissingMandateAreIndependent()throws Exception{
        var p=publisher(false);var viewer=publisher(true);var early=auth(account());assertEquals(true,partners.eligibility(early).get("eligible"));assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM memberships WHERE user_id=?",Integer.class,vn.utbridora.auth.operations.WorkflowValues.actor(early)));
        String profile=partners.create(p.actor(),p.org(),key()).get("profileId").toString();var image=new java.awt.image.BufferedImage(32,20,java.awt.image.BufferedImage.TYPE_INT_RGB);var imageBytes=new ByteArrayOutputStream();javax.imageio.ImageIO.write(image,"png",imageBytes);
        var logo=files.upload(p.actor(),key(),new ResourceRef(ResourceType.PARTNER_PROFILE,profile),FilePurpose.PARTNER_MEDIA,new MockMultipartFile("file","synthetic-logo.png","image/png",imageBytes.toByteArray()),p.org());scanFiles(logo.fileId());var data=draft();data.put("logoFileId",logo.fileId());partners.save(p.actor(),p.org(),key(),partner(Map.of("expectedVersion",1,"data",data),"NetProfileDraftInput"));
        assertCode(404,"RESOURCE_NOT_FOUND",()->partners.detail(early,null,p.org(),true,true));var receipt=preview(p,true);PartnerJson.require(PartnerJson.tree(receipt),"PreviewReceipt");assertEquals(true,receipt.get("canConfirm"));
        var confirmation=confirmation(receipt);String commandKey=key();var published=partners.confirm(p.actor(),p.org(),commandKey,confirmation,true);assertEquals(1L,((Number)published.get("publishedVersion")).longValue());assertEquals(encode(published),encode(partners.confirm(p.actor(),p.org(),commandKey,confirmation,true)));assertCode(409,"VERSION_CONFLICT",()->partners.confirm(p.actor(),p.org(),key(),confirmation,true));
        var limited=partners.detail(early,null,p.org(),true,true);PartnerJson.require(PartnerJson.tree(limited),"DiscoveryProfile");assertFalse(encode(limited).contains("private-contact"));assertNull(limited.get("website"));assertNull(limited.get("expectedPlaces"));assertEquals("SOURCE_INCOMPLETE",((Map<?,?>)limited.get("activity")).get("state"));assertEquals("UNAVAILABLE",limited.get("connectionAvailability"));
        var full=partners.detail(viewer.actor(),viewer.org(),p.org(),false,true);PartnerJson.require(PartnerJson.tree(full),"FullProfile");assertTrue(encode(full).contains("private-contact@synthetic.test"));assertEquals("https://organization.synthetic.test",full.get("website"));
        try(var bytes=partners.mediaDownload(early,null,p.org(),1,"LOGO",true,"bytes=0-7")){assertTrue(bytes.partial());assertEquals(8,bytes.length());}
        String mandate=jdbc.queryForObject("SELECT id FROM organization_mandates WHERE organization_id=?",String.class,p.org());jdbc.update("UPDATE organization_mandates SET state='REVOKED',version=version+1 WHERE id=?",mandate);
        assertCode(404,"RESOURCE_NOT_FOUND",()->partners.own(p.actor(),p.org(),false));assertEquals(p.org(),partners.detail(early,null,p.org(),true,true).get("organizationId"));assertEquals(p.org(),partners.detail(viewer.actor(),viewer.org(),p.org(),false,true).get("organizationId"));
        jdbc.update("UPDATE organization_mandates SET state='ACTIVE',version=version+1 WHERE id=?",mandate);var own=partners.own(p.actor(),p.org(),false);partners.withdraw(p.actor(),p.org(),key(),partner(PartnerJson.obj("expectedVersion",own.get("draftVersion"),"expectedPublicationVersion",own.get("publishedVersion"),"expectedReleaseVersion",own.get("releaseVersion"),"audience",PartnerProfiles.EARLY,"groups",List.of("CORE")),"WithdrawInput"),false);
        assertCode(404,"RESOURCE_NOT_FOUND",()->partners.detail(early,null,p.org(),true,true));assertCode(404,"RESOURCE_NOT_FOUND",()->files.metadata(early,logo.fileId(),null,null));assertEquals(p.org(),partners.detail(viewer.actor(),viewer.org(),p.org(),false,true).get("organizationId"));
        assertCode(404,"RESOURCE_NOT_FOUND",()->partners.workspaceLogo(early,p.org()));
        String memberEmail=account();
        var member=auth(memberEmail);
        String memberId=vn.utbridora.auth.operations.WorkflowValues.actor(member);
        jdbc.update("INSERT INTO memberships(id,user_id,organization_id,role,active,created_at,updated_at) VALUES(?,?,?,'ENTERPRISE',true,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))",key(),memberId,p.org());
        var staff=auth(memberEmail);
        try(var bytes=partners.workspaceLogo(staff,p.org())){
            assertEquals(logo.fileId(),bytes.file().fileId());
            assertEquals("image/png",bytes.file().contentType());
        }
        assertCode(404,"RESOURCE_NOT_FOUND",()->partners.detail(staff,p.org(),p.org(),false,true));
        assertCode(404,"RESOURCE_NOT_FOUND",()->files.metadata(staff,logo.fileId(),null,p.org()));
        jdbc.update("UPDATE memberships SET active=false WHERE user_id=? AND organization_id=?",memberId,p.org());
        assertCode(404,"RESOURCE_NOT_FOUND",()->partners.workspaceLogo(staff,p.org()));
        assertCode(503,"DEPENDENCY_UNAVAILABLE",()->partners.list(early,null,true,Map.of("acceptingConnections","true"),0,25));
    }

    @Test void partner03PreviewExpiryCurrentProofTransportAndSharedReadLimit()throws Exception{
        var p=publisher(false);createDraft(p,draft());var receipt=preview(p,true);now.set(now.get().plusSeconds(901));assertCode(409,"PREVIEW_EXPIRED",()->partners.confirm(p.actor(),p.org(),key(),confirmation(receipt),true));
        var early=auth(account());String user=vn.utbridora.auth.operations.WorkflowValues.actor(early);for(int n=0;n<60;n++)partners.eligibility(early);var limited=assertThrows(vn.utbridora.auth.operations.OperationFailure.class,()->partners.list(early,null,true,Map.of(),0,25));assertEquals(429,limited.status);assertTrue(limited.retryAfterSeconds>=1);
        now.set(now.get().plusSeconds(60));assertEquals(true,partners.eligibility(early).get("eligible"));jdbc.update("UPDATE users SET email=? WHERE id=?",address(),user);assertEquals(false,partners.eligibility(early).get("eligible"));assertCode(403,"EMAIL_PROOF_REQUIRED",()->partners.list(early,null,true,Map.of(),0,25));
        var response=get(HttpClient.newHttpClient(),"/partner-discovery");assertEquals(401,response.statusCode());assertEquals("UNAUTHENTICATED",json(response).get("errorCode").asString());PartnerJson.require(json(response),"Error");assertTrue(response.headers().firstValue("Cache-Control").orElse("").contains("no-store"));
    }

    @Test void partner04CampaignRequiresExplicitOperatorAndNeverPublishesForOrganization()throws Exception{
        var publisher=publisher(false);var operator=administrator();var reviewer=administrator();assertCode(403,"FORBIDDEN",()->as(operator,()->campaigns.create(operator,key(),partner(Map.of("purpose","PARTNER_DIRECTORY_VOLUNTARY_PUBLICATION","label","Synthetic voluntary launch"),"CampaignInput"))));String user=vn.utbridora.auth.operations.WorkflowValues.actor(operator);
        jdbc.update("INSERT INTO partner_campaign_operator_grants VALUES(?,'partner:publication-campaign:manage','PARTNER_DIRECTORY_VOLUNTARY_PUBLICATION','ACTIVE',1,?,'SYNTHETIC-EXPLICIT-OPERATOR',?,?)",user,vn.utbridora.auth.operations.WorkflowValues.actor(reviewer),vn.utbridora.auth.operations.WorkflowValues.utc(now.get().minusSeconds(1)),vn.utbridora.auth.operations.WorkflowValues.utc(now.get().plusSeconds(86400)));
        var campaign=as(operator,()->campaigns.create(operator,key(),partner(Map.of("purpose","PARTNER_DIRECTORY_VOLUNTARY_PUBLICATION","label","Synthetic voluntary launch"),"CampaignInput")));String id=campaign.get("campaignId").toString();as(operator,()->campaigns.command(operator,id,key(),partner(Map.of("expectedVersion",1,"action","ACTIVATE"),"CampaignCommand")));
        String command=key();var queueInput=partner(Map.of("expectedVersion",2,"organizationIds",List.of(publisher.org())),"InvitationQueue");assertEquals(1,as(operator,()->campaigns.queue(operator,id,command,queueInput)).get("queued"));assertEquals(1,as(operator,()->campaigns.queue(operator,id,command,queueInput)).get("queued"));assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM partner_profiles WHERE organization_id=?",Integer.class,publisher.org()));
        notices.prepare();String invitation=jdbc.queryForObject("SELECT id FROM partner_publication_invitations WHERE campaign_id=?",String.class,id),notification=jdbc.queryForObject("SELECT notification_id FROM partner_invitation_recipients WHERE invitation_id=?",String.class,invitation);assertTrue(notices.current(notification));notices.prepare();assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM partner_invitation_recipients WHERE invitation_id=?",Integer.class,invitation));
        var own=campaigns.read(publisher.actor(),publisher.org(),invitation);campaigns.respond(publisher.actor(),publisher.org(),invitation,key(),partner(Map.of("expectedVersion",own.get("version"),"action","DECLINE_CAMPAIGN"),"InvitationResponse"));assertFalse(notices.current(notification));assertEquals("CANCELLED",jdbc.queryForObject("SELECT state FROM org_notification_outbox WHERE id=?",String.class,notification));assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM partner_profiles WHERE organization_id=?",Integer.class,publisher.org()));
    }

    @Test void partner05ActualBrowserPublisherAndDiscoveryOnDesktopMobile()throws Exception{
        when(clock.instant()).thenAnswer(i->Instant.now().truncatedTo(java.time.temporal.ChronoUnit.MICROS));
        String enterpriseEmail=account();var admin=administrator();fixtureName="MÔ PHỎNG · Doanh nghiệp Hướng Mở";var enterprise=submitted(auth(enterpriseEmail),false);fixtureName="MÔ PHỎNG · Trường Kết Nối";var school=publisher(true);fixtureName=null;String earlyEmail=account();
        var builder=System.getProperty("os.name").toLowerCase(Locale.ROOT).contains("win")?new ProcessBuilder("cmd.exe","/c","npx.cmd playwright test tests/partner-directory-runtime.spec.ts"):new ProcessBuilder("npx","playwright","test","tests/partner-directory-runtime.spec.ts");builder.directory(new File("web-demo"));var env=builder.environment();env.put("API_PROXY_TARGET","http://localhost:"+port);env.put("E2E_PORT","5195");env.put("E2E_REPORT_FILE","../target/partner-directory-browser.xml");env.put("PARTNER_E2E","true");env.put("PARTNER_ADMIN_EMAIL",((vn.utbridora.auth.security.AppPrincipal)admin.getPrincipal()).getUsername());env.put("PARTNER_ENTERPRISE_EMAIL",enterpriseEmail);env.put("PARTNER_APPLICATION",enterprise.get("id").toString());env.put("PARTNER_SCHOOL_EMAIL",school.email());env.put("PARTNER_SCHOOL_ORG",school.org());env.put("PARTNER_EARLY_EMAIL",earlyEmail);env.put("ORG_PASSWORD",PASSWORD);
        builder.redirectErrorStream(true).redirectOutput(new File("target/partner-directory-browser.log"));var process=builder.start();long deadline=System.nanoTime()+Duration.ofMinutes(6).toNanos();
        try(var worker=new FileScanWorker(scans,storage,scanner)){while(process.isAlive()&&System.nanoTime()<deadline){worker.runOne();Thread.sleep(150);}}finally{if(process.isAlive()){process.destroyForcibly();fail("Partner browser harness exceeded deadline");}}
        assertEquals(0,process.exitValue(),"See target/partner-directory-browser.log");
    }

    @Test void partner06ConcurrentConfirmationHasOneWinnerAndAuditFailureRollsBackEveryEffect()throws Exception{
        var p=publisher(false);createDraft(p,draft());var receipt=preview(p,true);var request=confirmation(receipt);var start=new CountDownLatch(1);
        try(var executor=Executors.newFixedThreadPool(2)){Callable<Integer> call=()->{start.await();try{partners.confirm(p.actor(),p.org(),key(),request,true);return 200;}catch(vn.utbridora.auth.operations.OperationFailure e){return e.status;}};var a=executor.submit(call);var b=executor.submit(call);start.countDown();assertEquals(Set.of(200,409),Set.of(a.get(30,TimeUnit.SECONDS),b.get(30,TimeUnit.SECONDS)));}
        assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM partner_publications u JOIN partner_profiles p ON p.id=u.profile_id WHERE p.organization_id=?",Integer.class,p.org()));
        var second=publisher(false);createDraft(second,draft());var before=preview(second,false);String profile=partners.own(second.actor(),second.org(),false).get("profileId").toString(),command=key();
        jdbc.execute("ALTER TABLE audit_logs ADD CONSTRAINT ck_test_partner_audit CHECK(NOT(action='PROFILE_PUBLICATION_CREATED' AND resource_id='"+profile+"'))");
        try{assertThrows(RuntimeException.class,()->partners.confirm(second.actor(),second.org(),command,confirmation(before),true));}finally{jdbc.execute("ALTER TABLE audit_logs DROP CHECK ck_test_partner_audit");}assertNull(partners.own(second.actor(),second.org(),false).get("publishedVersion"));assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM partner_publications WHERE profile_id=?",Integer.class,profile));assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM partner_publication_event_outbox WHERE profile_id=?",Integer.class,profile));
        assertEquals(1L,((Number)partners.confirm(second.actor(),second.org(),command,confirmation(before),true).get("publishedVersion")).longValue());
    }

    @Test void partner07ExplicitGrantSurvivesNomineeStalenessDualReplacementAndRestoreRules()throws Exception{
        grantOnSensitiveApproval=true;batchTwoNomineeWithdrawalMakesProposalStaleThenReplacementAndRestoreAreAtomic();
        assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM organization_mandates m JOIN organization_applications a ON a.id=m.source_application_id WHERE a.purpose='CHANGE_REPRESENTATIVE' AND m.state='ACTIVE' AND JSON_CONTAINS(m.permission_ceiling_json,JSON_QUOTE('partner:profile:manage'))",Integer.class));
    }

    @Test void partner08SharedOutboxRetryUsesCurrentAuthorityAndActualIsolatedSmtp()throws Exception{
        var p=publisher(false);var operator=administrator();String user=vn.utbridora.auth.operations.WorkflowValues.actor(operator);
        jdbc.update("INSERT INTO partner_campaign_operator_grants VALUES(?,'partner:publication-campaign:manage','PARTNER_DIRECTORY_VOLUNTARY_PUBLICATION','ACTIVE',1,?,'SYNTHETIC-SMTP-OPERATOR',?,?)",user,user,vn.utbridora.auth.operations.WorkflowValues.utc(now.get().minusSeconds(1)),vn.utbridora.auth.operations.WorkflowValues.utc(now.get().plusSeconds(86400)));
        var c=as(operator,()->campaigns.create(operator,key(),partner(Map.of("purpose","PARTNER_DIRECTORY_VOLUNTARY_PUBLICATION","label","Synthetic SMTP campaign"),"CampaignInput")));String campaign=c.get("campaignId").toString();as(operator,()->campaigns.command(operator,campaign,key(),partner(Map.of("expectedVersion",1,"action","ACTIVATE"),"CampaignCommand")));as(operator,()->campaigns.queue(operator,campaign,key(),partner(Map.of("expectedVersion",2,"organizationIds",List.of(p.org())),"InvitationQueue")));notices.prepare();
        String invitation=jdbc.queryForObject("SELECT id FROM partner_publication_invitations WHERE campaign_id=?",String.class,campaign),notification=jdbc.queryForObject("SELECT notification_id FROM partner_invitation_recipients WHERE invitation_id=?",String.class,invitation);
        jdbc.update("UPDATE org_notification_outbox SET state='CANCELLED' WHERE id<>? AND state IN ('QUEUED','RETRY_WAIT')",notification);
        var first=queue.claim(key());assertNotNull(first);assertEquals(notification,first.id());assertTrue(queue.currentPublicationNotice(first));queue.complete(first,"SMTP_TEMPORARY",false);now.set(now.get().plusSeconds(59));assertNull(queue.claim(key()));now.set(now.get().plusSeconds(1));var retry=queue.claim(key());assertNotNull(retry);assertEquals(2,retry.attempt());
        mail.partnerPublication(retry.email(),retry.messageId(),queue.publicationInvitationId(retry.id()),queue.publicationOrganizationId(retry.id()));queue.complete(retry,null,false);assertEquals("SENT",jdbc.queryForObject("SELECT state FROM org_notification_outbox WHERE id=?",String.class,notification));assertEquals("INVITED",jdbc.queryForObject("SELECT state FROM partner_publication_invitations WHERE id=?",String.class,invitation));
        String mailBase="http://"+MAIL.getHost()+":"+MAIL.getMappedPort(8025);var http=HttpClient.newHttpClient();var messages=stored(http.send(HttpRequest.newBuilder(URI.create(mailBase+"/api/v1/messages")).build(),HttpResponse.BodyHandlers.ofString()).body()).get("messages");String mailId=null;for(var message:messages)if(encode(wire(message)).contains(p.email())&&message.path("Subject").asString("").contains("Mời giới thiệu"))mailId=message.get("ID").asString();assertNotNull(mailId);String body=stored(http.send(HttpRequest.newBuilder(URI.create(mailBase+"/api/v1/message/"+mailId)).build(),HttpResponse.BodyHandlers.ofString()).body()).get("Text").asString();assertTrue(body.contains("workspace="+p.org()));assertTrue(body.contains("invitation="+invitation));assertFalse(body.contains("private-contact"));
        notices.prepare();assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM partner_invitation_recipients WHERE invitation_id=?",Integer.class,invitation));assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM partner_profiles WHERE organization_id=?",Integer.class,p.org()));
    }

    @Test void partner09IncompletePreviewAndOldPublishRemainFullOnlyWithoutCarryingEarlyConsent()throws Exception{
        var p=publisher(false);var reader=auth(account());partners.create(p.actor(),p.org(),key());var incomplete=preview(p,true);assertEquals(false,incomplete.get("canConfirm"));PartnerJson.require(PartnerJson.tree(incomplete),"PreviewReceipt");assertNull(partners.own(p.actor(),p.org(),false).get("publishedVersion"));
        PartnerJson.require(PartnerJson.tree(partners.legacyPreview(p.actor(),p.org(),partner(Map.of("expectedVersion",1),"NetVersion"))),"NetProfilePreview");assertCode(409,"VERSION_CONFLICT",()->partners.legacyPreview(p.actor(),p.org(),partner(Map.of("expectedVersion",2),"NetVersion")));
        partners.save(p.actor(),p.org(),key(),partner(Map.of("expectedVersion",1,"data",draft()),"NetProfileDraftInput"));partners.confirm(p.actor(),p.org(),key(),confirmation(preview(p,true)),true);assertEquals(p.org(),partners.detail(reader,null,p.org(),true,true).get("organizationId"));
        var legacy=partners.legacyCommand(p.actor(),p.org(),key(),partner(Map.of("expectedVersion",2,"expectedOrganizationVersion",1),"NetPublish"),true);PartnerJson.require(PartnerJson.tree(legacy),"NetOwnProfile");assertEquals(2L,((Number)legacy.get("publishedVersion")).longValue());assertCode(404,"RESOURCE_NOT_FOUND",()->partners.detail(reader,null,p.org(),true,true));var full=partners.detail(p.actor(),p.org(),p.org(),false,true);PartnerJson.require(PartnerJson.tree(partners.legacyProjection(full)),"NetPartner");assertEquals(false,((Map<?,?>)partners.legacyProjection(full).get("data")).get("acceptingConnections"));
        partners.legacyCommand(p.actor(),p.org(),key(),partner(Map.of("expectedVersion",2),"NetVersion"),false);assertCode(404,"RESOURCE_NOT_FOUND",()->partners.detail(p.actor(),p.org(),p.org(),false,true));assertEquals(2,jdbc.queryForObject("SELECT COUNT(*) FROM partner_publications u JOIN partner_profiles p ON p.id=u.profile_id WHERE p.organization_id=?",Integer.class,p.org()));
    }
    @Test @SuppressWarnings("unchecked") void multipleDirectorySelectionsKeepCountsPagingAndAudienceBoundaries()throws Exception{
        String ns="FILTER-"+key(),other="OTHER-"+key();
        for(String namespace:List.of(ns,other))for(String code:List.of("IT","EDU"))jdbc.update("INSERT INTO partner_reference_catalog(id,kind,namespace,code,label,source_label,source_version,early_allowed) VALUES(?,'SECTOR',?,?,?,?,?,true)",key(),namespace,code,"Synthetic "+code,"Synthetic filter fixture","1");
        var enterprise=publisher(false);var school=publisher(true);var collision=publisher(false);var fullOnly=publisher(false);
        var selectedA=Map.of("namespace",ns,"code","IT");var selectedB=Map.of("namespace",ns,"code","EDU");
        var publishers=List.of(enterprise,school,collision,fullOnly);
        var sectors=List.of(List.of(selectedA,selectedB),List.of(selectedB),List.of(Map.of("namespace",other,"code","IT")),List.of(selectedB));
        for(int i=0;i<publishers.size();i++){
            var publisher=publishers.get(i);var data=draft();data.put("sectorRefs",sectors.get(i));createDraft(publisher,data);
            partners.confirm(publisher.actor(),publisher.org(),key(),confirmation(preview(publisher,i!=3)),true);
        }
        var reader=auth(account());var filters=Map.of("organizationTypes","[\"UNIVERSITY\",\"ENTERPRISE\"]","sectorRefs",encode(List.of(selectedA,selectedB)));
        var first=partners.list(reader,null,true,filters,0,1);var second=partners.list(reader,null,true,filters,1,1);
        assertEquals(2,((Number)first.get("totalElements")).intValue());assertEquals(2,((Number)second.get("totalElements")).intValue());
        var ids=new HashSet<String>();for(var result:List.of(first,second)){
            var items=(List<Map<String,Object>>)result.get("items");assertEquals(1,items.size());assertTrue(ids.add(items.getFirst().get("organizationId").toString()));
            assertFalse(encode(items).contains("private-contact@synthetic.test"));
        }
        assertEquals(Set.of(enterprise.org(),school.org()),ids);
        var facets=(List<Map<String,Object>>)first.get("facets");assertEquals(2,facets.size());assertTrue(facets.stream().allMatch(f->((Number)f.get("count")).intValue()==1));
        var onlySchool=new HashMap<>(filters);onlySchool.remove("organizationTypes");onlySchool.put("organizationType","UNIVERSITY");
        assertEquals(1,((Number)partners.list(reader,null,true,onlySchool,0,25).get("totalElements")).intValue());
        var legacy=Map.of("organizationType","ENTERPRISE","sectorNamespace",ns,"sectorCode","IT");
        assertEquals(1,((Number)partners.list(reader,null,true,legacy,0,25).get("totalElements")).intValue());
        assertEquals(3,((Number)partners.list(school.actor(),school.org(),false,filters,0,25).get("totalElements")).intValue());
        var empty=partners.list(reader,null,true,filters,2,1);assertEquals(2,((Number)empty.get("totalElements")).intValue());assertTrue(((List<?>)empty.get("items")).isEmpty());
    }
}
