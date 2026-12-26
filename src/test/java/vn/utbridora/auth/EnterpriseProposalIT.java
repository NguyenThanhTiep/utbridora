package vn.utbridora.auth;

import java.net.*;
import java.net.http.*;
import java.time.Instant;
import java.util.*;
import org.junit.jupiter.api.*;
import static org.junit.jupiter.api.Assertions.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.*;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.testcontainers.containers.MySQLContainer;
import vn.utbridora.auth.authorization.*;
import vn.utbridora.auth.contracts.ActorContext;
import vn.utbridora.auth.modules.cooperation.application.*;
import vn.utbridora.auth.modules.cooperation.domain.DemandModels.*;
import vn.utbridora.auth.modules.cooperation.port.OpportunityPort;
import vn.utbridora.auth.modules.internship.api.CohortGroupDtos.CreateCohort;
import vn.utbridora.auth.modules.internship.infrastructure.WorkspaceRuntime.BatchCases;
import vn.utbridora.auth.modules.matching.application.MatchingService;
import vn.utbridora.auth.modules.student.application.*;
import vn.utbridora.auth.modules.student.api.StudentProfileDtos;
import vn.utbridora.auth.modules.student.port.StudentConsentPort.ConsentGrant;
import static vn.utbridora.auth.operations.WorkflowValues.JSON;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.modules.student.port.StudentProfileSnapshotPort;
import vn.utbridora.auth.files.FileService;
import vn.utbridora.auth.files.FileContracts;
import org.springframework.mock.web.MockMultipartFile;
import java.nio.file.Files;
import java.nio.file.Path;

@SpringBootTest(webEnvironment=SpringBootTest.WebEnvironment.RANDOM_PORT,properties={
    "app.demo.local.enabled=true","DEMO_PASSWORD=Synthetic-week3-test-password-123",
    "app.bootstrap.admin.email=admin@example.test","app.bootstrap.admin.password=Synthetic-week3-admin-password-456",
    "app.t5.placement-delivery.enabled=false","logging.level.org.springframework.jdbc=WARN",
    "app.notification-center.enabled=true","app.notification-center.worker-enabled=false","app.notification-center.mail-enabled=true"})
@ActiveProfiles("local") @TestInstance(TestInstance.Lifecycle.PER_CLASS)
class EnterpriseProposalIT {
    static final MySQLContainer<?> MYSQL=new MySQLContainer<>("mysql:8.4").withDatabaseName("utbridora");
    static final Path FILE_ROOT=privateDirectory();
    static Path privateDirectory() {try {return Files.createTempDirectory("utbridora-week3-private-");}catch(Exception e){throw new IllegalStateException(e);}}
    static {MYSQL.start();}
    @DynamicPropertySource static void database(DynamicPropertyRegistry r) {r.add("spring.datasource.url",MYSQL::getJdbcUrl);r.add("spring.datasource.username",MYSQL::getUsername);r.add("spring.datasource.password",MYSQL::getPassword);r.add("app.files.storage-root",FILE_ROOT::toString);r.add("app.t5.placement-delivery.enabled",()->Boolean.getBoolean("t5.week3.browser"));}
    @Autowired JdbcTemplate jdbc; @Autowired AuthorizationPolicy core; @Autowired SchoolDelegationService delegations;
    @Autowired StudentProfileService profiles; @Autowired StudentEligibilityService eligibility;
    @Autowired MatchingService matching; @Autowired DemandService demands; @Autowired CooperationService cooperations;
    @Autowired ProposalService proposals; @Autowired StudentConsentService consents; @Autowired ProfileShareService shares;
    @Autowired OpportunityPort opportunityPort; @Autowired PlatformTransactionManager transactions;
    @Autowired PlacementService placements;
    @Autowired vn.utbridora.auth.notifications.NotificationProjection notificationProjection;
    @Autowired vn.utbridora.auth.modules.internship.infrastructure.PlacementCandidateService intakeCandidates;
    @Autowired vn.utbridora.auth.modules.internship.infrastructure.WorkspaceRuntime workspaceRuntime;
    @Autowired vn.utbridora.auth.modules.cooperation.persistence.TermRepository terms;
    @Autowired vn.utbridora.auth.modules.cooperation.integration.DemandReferencePort demandReferences;
    @Autowired StudentPreferenceService preferences;
    @Autowired StudentProfileSnapshotPort snapshots;
    @Autowired FileService files;
    @Autowired vn.utbridora.auth.files.FileScanService fileScans;
    @Autowired vn.utbridora.auth.files.FileStorage fileStorage;
    @org.springframework.test.context.bean.override.mockito.MockitoBean(name="placementClock") java.time.Clock placementClock;
    @LocalServerPort int port;
    DemandInput input; Session hr,coordinator,student,school; Fixture f;
    record Fixture(CooperationService.CooperationDto cooperation,String proposalId) {}
    record Shared(ProfileShareService.Share share,ConsentGrant consent) {}
    record Session(HttpClient client,String header,String token) {}
    static String id(int n) {return "00000000-0000-4000-8000-"+String.format("%012d",n);}
    static String key() {return UUID.randomUUID().toString();}
    private String raceDiagnostics(OperationFailure failure) {
        if(failure.status!=503)return failure.code;
        try {
            // This is the test's private disposable MySQL, never the developer DB.
            var output=MYSQL.execInContainer("mysql","-uroot","-p"+MYSQL.getPassword(),"--raw","-e","SHOW ENGINE INNODB STATUS").getStdout();
            int start=output.indexOf("LATEST DETECTED DEADLOCK"),end=output.indexOf("TRANSACTIONS",Math.max(0,start));
            if(start<0)return failure.code+" (no InnoDB deadlock report)";
            String report=output.substring(start,end>start?end:output.length());
            String diagnostic=report.lines().filter(line->{String upper=line.toUpperCase(java.util.Locale.ROOT);return line.contains("***") || line.contains("TRANSACTION") || line.contains("index ") || line.contains("lock_mode") || upper.contains("SELECT ") || upper.contains("UPDATE ") || upper.contains("INSERT ") || upper.contains("DELETE ");}).map(line->line.substring(0,Math.min(line.length(),1000))).limit(70).collect(java.util.stream.Collectors.joining("\n"));
            System.err.println("PRIVATE_MYSQL_RACE_DIAGNOSTIC\n"+diagnostic);return failure.code+"\n"+diagnostic;
        } catch(Exception ignored) {return failure.code+" (diagnostic unavailable)";}
    }
    Authentication as(int n) {var auth=core.currentSubject(id(n)).orElseThrow();SecurityContextHolder.getContext().setAuthentication(auth);return auth;}
    @BeforeAll void setup() throws Exception {
        var admin=core.currentSubject(jdbc.queryForObject("SELECT id FROM users WHERE email='admin@example.test'",String.class)).orElseThrow();
        SecurityContextHolder.getContext().setAuthentication(admin);
        delegations.bootstrap(admin,key(),new SchoolDelegationService.Bootstrap(id(2),id(11),id(21),List.of("matching:run:execute","matching:school:detail_read","matching:school:nominate","cooperation:school:review","t5:proposal:manage","student:eligibility:school:approve","student_profile:share:school:manage","opportunity:school:publish","placement:school:write","student:preference:school:review"),List.of(),Instant.now().minusSeconds(60),Instant.now().plusSeconds(86400),"DEMO-WEEK3-TEST"));
        input=demands.list(as(4),id(12),null,null,false,0,25).content().getFirst().data();
        var profile=profiles.read(as(6),id(21));var old=profile.profile();var range=input.required().dateRange();
        var skills=input.required().skills().stream().map(s->new StudentProfileDtos.CanonicalSkillInput(s.skillCode(),5,new java.math.BigDecimal("10"),null)).toList();
        var update=new StudentProfileDtos.ProfileInput(profile.profileVersion(),id(21),old.majorCode(),true,skills,List.of(),true,List.of(new StudentProfileDtos.DateRange(range.startDate().toString(),range.endDate().toString())),old.orientationCodes(),old.subjectCodes(),old.projects(),old.certificates(),old.cvFileId(),old.phone());
        profiles.save(as(6),key(),JSON.writeValueAsString(update));
        eligibility.decide(as(2),key(),new StudentEligibilityService.EligibilityDecision(id(6),id(21),1L,true,"ELIGIBLE","WEEK3-ELIGIBILITY"));
        hr=login("hr@example.test");coordinator=login("coordinator@example.test");student=login("student@example.test");school=login("school@example.test");
    }
    @BeforeEach void fixture() {
        org.mockito.Mockito.when(placementClock.instant()).thenAnswer(call->Instant.now());
        var draft=demands.create(as(4),id(12),key(),input);
        var submitted=cooperations.submitWithCooperation(as(4),id(12),key(),new CooperationService.Submit(draft.demandId(),draft.version()));
        var approved=cooperations.decide(as(2),id(11),submitted.cooperation().cooperationId(),key(),new CooperationService.Decision(2L,"APPROVE",null,"WEEK3-APPROVED",List.of()));
        var run=matching.evaluate(as(2),key(),new MatchingService.Evaluate(draft.demandId(),2L,1L));
        var batch=proposals.nominate(as(2),run.summary().run().matchRunId(),key(),new ProposalService.Nominate(List.of(id(6)),2L,1L,approved.version(),null));
        f=new Fixture(approved,batch.items().getFirst().proposalItemId());
    }
    @AfterEach void cleanup() {
        try {
            for(var row:jdbc.queryForList("SELECT id,version FROM placements WHERE student_user_id=? AND state IN ('PENDING_APPROVAL','APPROVED','ACTIVE')",id(6)))
                placements.cancel(as(2),(String)row.get("id"),key(),new PlacementService.PlacementCommand(((Number)row.get("version")).longValue(),"DEMO-CLEANUP","TEST_CLEANUP"));
        } finally {SecurityContextHolder.clearContext();}
    }
    String listPath() {return "/enterprise/cooperations/"+f.cooperation().cooperationId()+"/proposals";}
    @Test void enterpriseCanRequestTheCooperationDecisionTime() throws Exception {
        String cooperationId = f.cooperation().cooperationId();
        String path = "/enterprise/cooperations?termId=" + f.cooperation().termId() + "&state=APPROVED";
        var approvalTime = jdbc.queryForObject("SELECT created_at FROM cooperation_history WHERE cooperation_id=? AND operation='APPROVE'",
            (row, n) -> vn.utbridora.auth.operations.WorkflowValues.instant(row, "created_at"), cooperationId);
        var ordinary = http(hr,"GET",path,null,id(12),null,false);
        assertEquals(200, ordinary.statusCode(), ordinary.body());
        assertFalse(ordinary.body().contains("decidedAt"));
        var timed = http(hr,"GET",path+"&includeDecisionTime=true",null,id(12),null,false);
        assertEquals(200, timed.statusCode(), timed.body());
        var matching = JSON.readTree(timed.body()).get("content").valueStream()
            .filter(row -> cooperationId.equals(row.path("cooperationId").asString())).findFirst().orElseThrow();
        assertEquals(approvalTime, Instant.parse(matching.path("decidedAt").asString()));
    }
    @Test void replacementAfterDeclineAppendsToTheSameBatchWithoutReusingAnOldStudent() {
        // Synthetic second identity is a prerequisite. Matching, nomination, decisions and eligibility use owner services.
        String user=key(),roster=key(),profile=key(),membership=key();
        jdbc.update("INSERT INTO users(id,email,password_hash,display_name,status,created_at,updated_at) SELECT ?,?,password_hash,'Replacement student','ACTIVE',UTC_TIMESTAMP(6),UTC_TIMESTAMP(6) FROM users WHERE id=?",user,user+"@example.test",id(6));
        jdbc.update("INSERT INTO memberships(id,user_id,organization_id,role,active,created_at) VALUES(?,?,?,'STUDENT',true,UTC_TIMESTAMP(6))",membership,user,id(11));
        try {
            jdbc.update("INSERT INTO student_rosters(id,school_org_id,student_code,user_id,full_name,email,major_code,term_code,created_at) SELECT ?,school_org_id,?,?,'Replacement student',?,major_code,term_code,UTC_TIMESTAMP(6) FROM student_rosters WHERE user_id=? LIMIT 1",roster,"REPL-"+user.substring(0,8),user,user+"@example.test",id(6));
            jdbc.update("INSERT INTO student_term_eligibilities(id,student_roster_id,term_code,user_id,school_org_id,term_id,school_approved,created_at) SELECT ?,?,term_code,?,?,id,false,UTC_TIMESTAMP(6) FROM terms WHERE id=?",key(),roster,user,id(11),id(21));
            jdbc.update("INSERT INTO student_profiles(id,user_id,skills_declared,profile_version,created_at,updated_at) SELECT ?,?,skills_declared,profile_version,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6) FROM student_profiles WHERE user_id=?",profile,user,id(6));
            jdbc.update("INSERT INTO student_profile_terms(profile_id,term_id,school_org_id,major_code,availability_declared,created_at,updated_at) SELECT ?,term_id,school_org_id,major_code,availability_declared,created_at,updated_at FROM student_profile_terms WHERE profile_id=(SELECT id FROM student_profiles WHERE user_id=?) AND term_id=?",profile,id(6),id(21));
            jdbc.update("INSERT INTO student_profile_term_periods SELECT ?,term_id,ordinal,start_date,end_date FROM student_profile_term_periods WHERE profile_id=(SELECT id FROM student_profiles WHERE user_id=?) AND term_id=?",profile,id(6),id(21));
            jdbc.update("INSERT INTO student_profile_skills SELECT ?,skill_code,ordinal,level,years_practice,source,note FROM student_profile_skills WHERE profile_id=(SELECT id FROM student_profiles WHERE user_id=?)",profile,id(6));
            eligibility.decide(as(2),key(),new StudentEligibilityService.EligibilityDecision(user,id(21),1L,true,"ELIGIBLE","REPLACEMENT-ELIGIBILITY"));
            String batch=jdbc.queryForObject("SELECT batch_id FROM proposal_items WHERE id=?",String.class,f.proposalId());
            var invitation=proposals.invite(as(2),f.proposalId(),key(),new ProposalService.Invite(1L,null));
            proposals.decide(as(6),invitation.invitationId(),key(),new ProposalService.InvitationDecision("DECLINE",1L,"STUDENT_DECLINED",null));
            var run=matching.evaluate(as(2),key(),new MatchingService.Evaluate(f.cooperation().demandId(),2L,1L));
            var request=new ProposalService.Nominate(List.of(user),2L,1L,f.cooperation().version(),1L);String operation=key();
            var added=proposals.nominate(as(2),run.summary().run().matchRunId(),operation,request);
            assertEquals(batch,added.batchId());assertEquals(2,added.batchVersion());
            assertEquals(added,proposals.nominate(as(2),run.summary().run().matchRunId(),operation,request));
            assertEquals(2,jdbc.queryForObject("SELECT COUNT(*) FROM proposal_items WHERE batch_id=?",Integer.class,batch));
            assertEquals("DECLINED",jdbc.queryForObject("SELECT state FROM proposal_items WHERE id=?",String.class,f.proposalId()));
            failure(409,"VERSION_CONFLICT",()->proposals.nominate(as(2),run.summary().run().matchRunId(),key(),request));
            failure(409,"PROPOSAL_ALREADY_EXISTS",()->proposals.nominate(as(2),run.summary().run().matchRunId(),key(),new ProposalService.Nominate(List.of(id(6)),2L,1L,f.cooperation().version(),2L)));
            failure(409,"PROPOSAL_ALREADY_EXISTS",()->proposals.nominate(as(2),run.summary().run().matchRunId(),key(),new ProposalService.Nominate(List.of(user),2L,1L,f.cooperation().version(),2L)));
        } finally {jdbc.update("UPDATE memberships SET active=false WHERE id=?",membership);}
    }
    String batchPath() {return "/enterprise/cooperations/"+f.cooperation().cooperationId()+"/proposal-batches";}
    String decisionPath() {return "/enterprise/proposals/"+f.proposalId()+"/decision";}
    String profilePath() {return "/enterprise/proposals/"+f.proposalId()+"/profile";}
    void assertHidden() throws Exception {
        var response=http(hr,"GET",listPath(),null,id(12),null,true);assertEquals(200,response.statusCode(),response.body());
        assertEquals(0,JSON.readTree(response.body()).get("totalElements").asInt());assertFalse(response.body().contains(id(6)));
        var batches=http(hr,"GET",batchPath(),null,id(12),null,false);
        assertEquals(200,batches.statusCode(),batches.body());var page=JSON.readTree(batches.body());
        assertEquals(0,page.get("totalElements").asInt());assertEquals(0,page.get("totalPages").asInt());assertTrue(page.get("content").isEmpty());
        assertFalse(batches.body().contains("batchId"));
    }
    Shared share() {
        var invitation=proposals.invite(as(2),f.proposalId(),key(),new ProposalService.Invite(1L,null));
        assertEquals(f.cooperation().cooperationId(),invitation.opportunityId());
        proposals.decide(as(6),invitation.invitationId(),key(),new ProposalService.InvitationDecision("ACCEPT",1L,null,null));
        return grant(invitation.invitationId());
    }
    Shared grant(String invitation) {
        long lineage=jdbc.queryForObject("SELECT COALESCE(MAX(version),0) FROM student_consent_lineages WHERE student_user_id=? AND term_id=? AND recipient_org_id=?",Long.class,id(6),id(21),id(12));
        var consent=consents.grant(as(6),key(),new StudentConsentService.GrantConsent(invitation,"INTERNSHIP_SELECTION",List.of("majorCode","skills","projects"),Instant.now().plusSeconds(3600),"demo-consent-v1",0L,lineage));
        var share=shares.grant(as(2),f.proposalId(),key(),new ProfileShareService.GrantProfileShare(f.proposalId(),consent.consentId(),consent.consentVersion(),3L,List.of("majorCode","skills","projects"),consent.expiresAt()));
        return new Shared(share,consent);
    }
    ProposalService.SchoolItem schoolItem() throws Exception {
        var response=http(school,"GET","/school/cooperations/"+f.cooperation().cooperationId()+"/proposals",null,id(11),null,true);
        assertEquals(200,response.statusCode(),response.body());
        return JSON.readValue(JSON.readTree(response.body()).get("content").get(0).toString(),ProposalService.SchoolItem.class);
    }
    String sharePath() {return "/school/proposals/"+f.proposalId()+"/shares";}
    String legacyProfilePath(String share) {return "/students/"+id(6)+"/profile?termId="+id(21)+"&shareId="+share+"&fields=skills&purpose=INTERNSHIP_SELECTION";}

    // T2-11: each invocation uses the real T2/T5 workflow in this container and a positive control.
    // Timestamp mutation is an isolated legacy-data fixture: share and reservation remain current.
    void t211LoseAccess(String cause,Shared shared) throws Exception {
        switch(cause) {
            case "revoke" -> consents.revoke(as(6),shared.consent().consentId(),key(),
                new StudentConsentService.Revoke(shared.consent().lineageVersion(),"STUDENT_REVOKED"));
            case "expiry" -> {
                assertTrue(shared.share().expiresAt().isAfter(Instant.now()));
                jdbc.update("UPDATE student_consents SET data_json=JSON_SET(data_json,'$.expiresAt',?) WHERE id=?",
                    Instant.now().minusSeconds(1).toString(),shared.consent().consentId());
            }
            case "policy" -> {
                var result=http(school,"PUT","/school/terms/"+id(21)+"/profile-sharing-policy",
                    JSON.writeValueAsString(new SchoolSharingPolicyService.Update(0L,List.of())),id(11),key(),true);
                assertEquals(200,result.statusCode(),result.body());
            }
            case "permission" -> assertEquals(1,jdbc.update(
                "DELETE FROM role_permissions WHERE role='ENTERPRISE' AND permission_code='student_profile:shared:read'"));
            default -> throw new IllegalArgumentException(cause);
        }
    }
    void t211RestoreAccessFixture(String cause) {
        if("policy".equals(cause)) jdbc.update("DELETE FROM school_sharing_policies WHERE school_org_id=? AND term_id=?",id(11),id(21));
        if("permission".equals(cause)) jdbc.update("INSERT INTO role_permissions VALUES('ENTERPRISE','student_profile:shared:read')");
    }
    void t211Denied(HttpResponse<String> response,int status) throws Exception {
        assertEquals(status,response.statusCode(),response.body());
        var error=JSON.readTree(response.body());
        assertFalse(error.has("data"));assertFalse(error.has("content"));assertFalse(error.has("allowedFields"));
        for(String secret:List.of(id(6),"student@example.test","0901234567","private-t211-cv","synthetic T211 private bytes"))
            assertFalse(response.body().contains(secret),response.body());
    }
    @org.junit.jupiter.params.ParameterizedTest
    @org.junit.jupiter.params.provider.ValueSource(strings={"revoke","expiry","policy","permission"})
    void t211CurrentAuthorityBlocksProfileProposalAndSuccessfulDecisionReplay(String cause) throws Exception {
        var shared=share();
        var profile=http(hr,"GET",profilePath(),null,id(12),null,true);
        assertEquals(200,profile.statusCode(),profile.body());
        assertEquals(Set.of("majorCode","skills","projects"),new HashSet<>(JSON.readTree(profile.body()).get("data").propertyNames()));
        assertEquals(200,http(hr,"GET",legacyProfilePath(shared.share().shareId()),null,id(12),null,true).statusCode());
        var visible=http(hr,"GET",listPath(),null,id(12),null,true);assertEquals(200,visible.statusCode(),visible.body());
        assertEquals(1,JSON.readTree(visible.body()).get("totalElements").asInt());
        String request=JSON.writeValueAsString(new ProposalService.EnterpriseDecision(4L,"ACCEPT",null)),operation=key();
        var accepted=http(hr,"PATCH",decisionPath(),request,id(12),operation,true);
        assertEquals(200,accepted.statusCode(),accepted.body());
        var replay=http(hr,"PATCH",decisionPath(),request,id(12),operation,true);
        assertEquals(200,replay.statusCode(),replay.body());assertEquals(accepted.body(),replay.body());
        try {
            t211LoseAccess(cause,shared);
            assertHidden();
            t211Denied(http(hr,"GET",profilePath(),null,id(12),null,true),403);
            t211Denied(http(hr,"GET",legacyProfilePath(shared.share().shareId()),null,id(12),null,true),
                "permission".equals(cause)?404:403);
            t211Denied(http(hr,"PATCH",decisionPath(),request,id(12),operation,true),403);
            t211Denied(http(hr,"PATCH",decisionPath(),JSON.writeValueAsString(new ProposalService.EnterpriseDecision(5L,"DECLINE","OTHER")),id(12),key(),true),403);
            assertEquals("ENTERPRISE_ACCEPTED",proposals.item(f.proposalId()).state());
            assertEquals(5,proposals.item(f.proposalId()).version());
            assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM audit_logs WHERE action='PROPOSAL_ITEM_DECIDED' AND resource_id=?",Integer.class,f.proposalId()));
        } finally {t211RestoreAccessFixture(cause);}
    }

    @Test void t211PolicyNarrowingOmitsRemovedFieldsOnBothProfileRoutes() throws Exception {
        var shared=share();String policyPath="/school/terms/"+id(21)+"/profile-sharing-policy";
        var before=http(hr,"GET",profilePath(),null,id(12),null,true);assertEquals(200,before.statusCode(),before.body());
        assertEquals(Set.of("majorCode","skills","projects"),new HashSet<>(JSON.readTree(before.body()).get("data").propertyNames()));
        try {
            var update=http(school,"PUT",policyPath,JSON.writeValueAsString(new SchoolSharingPolicyService.Update(0L,List.of("skills"))),id(11),key(),true);
            assertEquals(200,update.statusCode(),update.body());assertEquals(1,JSON.readTree(update.body()).get("version").asInt());
            for(String path:List.of(profilePath(),legacyProfilePath(shared.share().shareId()).replace("fields=skills","fields=skills,majorCode,projects,email"))) {
                var reduced=http(hr,"GET",path,null,id(12),null,true);assertEquals(200,reduced.statusCode(),reduced.body());
                var data=JSON.readTree(reduced.body());
                assertEquals(List.of("skills"),JSON.readValue(data.get("allowedFields").toString(),List.class));
                assertEquals(Set.of("skills"),new HashSet<>(data.get("data").propertyNames()));
                assertFalse(reduced.body().contains("student@example.test"));
            }
            assertEquals(1,JSON.readTree(http(hr,"GET",listPath(),null,id(12),null,true).body()).get("totalElements").asInt());
            t211Denied(http(hr,"GET",legacyProfilePath(shared.share().shareId()).replace("fields=skills","fields=majorCode"),null,id(12),null,true),403);
            var stale=http(school,"PUT",policyPath,JSON.writeValueAsString(new SchoolSharingPolicyService.Update(0L,List.of("email"))),id(11),key(),true);
            t211Denied(stale,409);
        } finally {t211RestoreAccessFixture("policy");}
    }

    @Test void t211ForeignRecipientCannotReadEitherProfileRouteOrReplayDecision() throws Exception {
        var shared=share();String other=key(),operation=key();
        String request=JSON.writeValueAsString(new ProposalService.EnterpriseDecision(4L,"ACCEPT",null));
        assertEquals(200,http(hr,"GET",profilePath(),null,id(12),null,true).statusCode());
        assertEquals(200,http(hr,"GET",legacyProfilePath(shared.share().shareId()),null,id(12),null,true).statusCode());
        assertEquals(200,http(hr,"PATCH",decisionPath(),request,id(12),operation,true).statusCode());
        jdbc.update("INSERT INTO organizations(id,name,type,status,created_at) VALUES(?,'T211 foreign recipient','ENTERPRISE','VERIFIED',UTC_TIMESTAMP(6))",other);
        try {
            jdbc.update("INSERT INTO memberships(id,user_id,organization_id,role,active,created_at) VALUES(?,?,?,'ENTERPRISE',true,UTC_TIMESTAMP(6))",key(),id(4),other);
            for(String path:List.of(profilePath(),listPath())) t211Denied(http(hr,"GET",path,null,other,null,true),404);
            t211Denied(http(hr,"PATCH",decisionPath(),request,other,operation,true),404);
            // A distinct principal has only the foreign membership, so the generic route cannot
            // fall back to the original recipient membership of this test's HR principal.
            jdbc.update("INSERT INTO memberships(id,user_id,organization_id,role,active,created_at) VALUES(?,?,?,'ENTERPRISE',true,UTC_TIMESTAMP(6))",key(),id(7),other);
            var foreign=login("intern@example.test");
            t211Denied(http(foreign,"GET",legacyProfilePath(shared.share().shareId()),null,other,null,true),404);
        } finally {jdbc.update("DELETE FROM memberships WHERE organization_id=?",other);jdbc.update("DELETE FROM organizations WHERE id=?",other);}
    }

    @org.junit.jupiter.params.ParameterizedTest
    @org.junit.jupiter.params.provider.ValueSource(strings={"revoke","expiry","policy","permission"})
    void t211FileHttpRechecksAuthorityOnMetadataContentAndRange(String cause) throws Exception {
        var invitation=proposals.invite(as(2),f.proposalId(),key(),new ProposalService.Invite(1L,null));
        proposals.decide(as(6),invitation.invitationId(),key(),new ProposalService.InvitationDecision("ACCEPT",1L,null,null));
        var policy=http(school,"PUT","/school/terms/"+id(21)+"/profile-sharing-policy",
            JSON.writeValueAsString(new SchoolSharingPolicyService.Update(0L,List.of("cv"))),id(11),key(),true);
        assertEquals(200,policy.statusCode(),policy.body());
        String originalCv=jdbc.queryForObject("SELECT cv_file_id FROM student_profiles WHERE user_id=?",String.class,id(6));
        try {
            long lineage=jdbc.queryForObject("SELECT COALESCE(MAX(version),0) FROM student_consent_lineages WHERE student_user_id=? AND term_id=? AND recipient_org_id=?",Long.class,id(6),id(21),id(12));
            var consent=consents.grant(as(6),key(),new StudentConsentService.GrantConsent(invitation.invitationId(),"INTERNSHIP_SELECTION",List.of("cv"),Instant.now().plusSeconds(3600),"demo-consent-v1",1L,lineage));
            var shared=shares.grant(as(2),f.proposalId(),key(),new ProfileShareService.GrantProfileShare(f.proposalId(),consent.consentId(),1L,3L,List.of("cv"),consent.expiresAt()));
            String bytes="%PDF-1.4\nsynthetic T211 private bytes\n%%EOF";
            var file=files.upload(as(6),key(),new FileContracts.ResourceRef(FileContracts.ResourceType.STUDENT_PROFILE,id(6)),FileContracts.FilePurpose.CV,
                new MockMultipartFile("file","private-t211-cv.pdf","application/pdf",bytes.getBytes(java.nio.charset.StandardCharsets.UTF_8)));
            jdbc.update("UPDATE student_profiles SET cv_file_id=? WHERE user_id=?",file.fileId(),id(6));
            // Scanner-output fixture only, never a replacement for T1-07 runtime scanning.
            jdbc.update("UPDATE files SET scan_status='CLEAN' WHERE id=?",file.fileId());
            String path="/files/"+file.fileId();
            var metadata=http(hr,"GET",path+"/metadata",null,id(12),null,true);assertEquals(200,metadata.statusCode(),metadata.body());
            assertFalse(metadata.body().contains("private-t211-cv"));
            var content=http(hr,"GET",path+"/content",null,id(12),null,true);assertEquals(200,content.statusCode(),content.body());assertEquals(bytes,content.body());
            var range=t211Range(path);assertEquals(206,range.statusCode(),range.body());assertEquals("%PDF",range.body());
            assertEquals(200,http(hr,"GET",profilePath(),null,id(12),null,true).statusCode());
            if("policy".equals(cause)) {
                var reduced=http(school,"PUT","/school/terms/"+id(21)+"/profile-sharing-policy",
                    JSON.writeValueAsString(new SchoolSharingPolicyService.Update(1L,List.of())),id(11),key(),true);
                assertEquals(200,reduced.statusCode(),reduced.body());
            } else t211LoseAccess(cause,new Shared(shared,consent));
            t211Denied(http(hr,"GET",path+"/metadata",null,id(12),null,true),404);
            t211Denied(http(hr,"GET",path+"/content",null,id(12),null,true),404);
            var denied=t211Range(path);t211Denied(denied,404);
            assertTrue(denied.headers().firstValue("Content-Range").isEmpty());
            assertTrue(denied.headers().firstValue("Content-Disposition").isEmpty());
            t211Denied(http(hr,"GET",profilePath(),null,id(12),null,true),403);
        } finally {
            jdbc.update("UPDATE student_profiles SET cv_file_id=? WHERE user_id=?",originalCv,id(6));
            jdbc.update("DELETE FROM school_sharing_policies WHERE school_org_id=? AND term_id=?",id(11),id(21));
            if("permission".equals(cause)) jdbc.update("INSERT IGNORE INTO role_permissions VALUES('ENTERPRISE','student_profile:shared:read')");
        }
    }
    HttpResponse<String> t211Range(String path) throws Exception {
        return hr.client().send(HttpRequest.newBuilder(URI.create("http://localhost:"+port+"/api/v1"+path+"/content"))
            .header("Range","bytes=0-3").header("X-Organization-Id",id(12)).GET().build(),HttpResponse.BodyHandlers.ofString());
    }

    @org.junit.jupiter.params.ParameterizedTest
    @org.junit.jupiter.params.provider.ValueSource(strings={"revoked","expired","wrongTerm","otherSchool"})
    void t211SchoolScopeBlocksProfilePolicyProposalAndPolicyReplay(String cause) throws Exception {
        share();
        // The seed also contains a T3-only delegation; select the workflow grant explicitly.
        var roots=jdbc.queryForList("SELECT id,active,valid_until,profile_read_fields_json FROM school_delegations WHERE user_id=? AND school_org_id=? AND term_id=? AND decision_ref='DEMO-WEEK3-TEST'",id(2),id(11),id(21));
        assertEquals(1,roots.size());var root=roots.getFirst();String rootId=(String)root.get("id");
        String otherSchool="otherSchool".equals(cause)?key():id(11),otherTerm=null,otherGrant=null;
        String review="/students/"+id(6)+"/profile?termId="+id(21)+"&fields=skills,email&purpose=SCHOOL_REVIEW";
        String policyPath="/school/terms/"+id(21)+"/profile-sharing-policy",operation=key();
        String request=JSON.writeValueAsString(new SchoolSharingPolicyService.Update(0L,List.of("skills")));
        int inserted=jdbc.update("INSERT IGNORE INTO school_delegation_permissions VALUES(?,'student_profile:school:read')",rootId);
        jdbc.update("UPDATE school_delegations SET profile_read_fields_json=? WHERE id=?",JSON.writeValueAsString(List.of("skills")),rootId);
        try {
            var allowed=http(school,"GET",review,null,id(11),null,true);assertEquals(200,allowed.statusCode(),allowed.body());
            assertEquals(Set.of("skills"),new HashSet<>(JSON.readTree(allowed.body()).get("data").propertyNames()));
            assertEquals(200,http(school,"GET",policyPath,null,id(11),null,true).statusCode());
            schoolItem();
            var changed=http(school,"PUT",policyPath,request,id(11),operation,true);assertEquals(200,changed.statusCode(),changed.body());
            var replay=http(school,"PUT",policyPath,request,id(11),operation,true);assertEquals(200,replay.statusCode(),replay.body());assertEquals(changed.body(),replay.body());
            if("wrongTerm".equals(cause) || "otherSchool".equals(cause)) {
                if("otherSchool".equals(cause)) {
                    jdbc.update("INSERT INTO organizations(id,name,type,status,created_at) VALUES(?,'T211 other school','UNIVERSITY','VERIFIED',UTC_TIMESTAMP(6))",otherSchool);
                    jdbc.update("INSERT INTO memberships(id,user_id,organization_id,role,active,created_at) VALUES(?,?,?,'SCHOOL_STAFF',true,UTC_TIMESTAMP(6))",key(),id(2),otherSchool);
                }
                otherTerm=key();
                jdbc.update("INSERT INTO terms(id,school_org_id,term_code,start_date,end_date,status,version,created_at,updated_at) SELECT ?,?,?,start_date,end_date,'ACTIVE',1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6) FROM terms WHERE id=?",otherTerm,otherSchool,"T211-"+otherTerm,id(21));
                var admin=core.currentSubject(jdbc.queryForObject("SELECT id FROM users WHERE email='admin@example.test'",String.class)).orElseThrow();
                SecurityContextHolder.getContext().setAuthentication(admin);
                otherGrant=delegations.bootstrap(admin,key(),new SchoolDelegationService.Bootstrap(id(2),otherSchool,otherTerm,
                    List.of("student_profile:school:read","student_profile:share:school:manage","t5:proposal:manage"),List.of("skills"),
                    Instant.now().minusSeconds(60),Instant.now().plusSeconds(3600),"DEMO-T211-OTHER-SCOPE")).id();
                // Real delegation grants invalidate sessions; use a fresh session so the negative
                // control below proves scope denial rather than a stale-session 401.
                school=login("school@example.test");
                // This actor still has valid authority, but only in the alternate school/term.
                var alternate=http(school,"GET","/school/terms/"+otherTerm+"/profile-sharing-policy",null,otherSchool,null,true);
                assertEquals(200,alternate.statusCode(),alternate.body());
            }
            if("expired".equals(cause)) jdbc.update("UPDATE school_delegations SET valid_until=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 SECOND) WHERE id=?",rootId);
            else jdbc.update("UPDATE school_delegations SET active=false WHERE id=?",rootId);
            t211Denied(http(school,"GET",review,null,id(11),null,true),404);
            t211Denied(http(school,"GET",policyPath,null,id(11),null,true),404);
            t211Denied(http(school,"GET","/school/cooperations/"+f.cooperation().cooperationId()+"/proposals",null,id(11),null,true),404);
            t211Denied(http(school,"PUT",policyPath,request,id(11),operation,true),404);
            assertEquals(1,jdbc.queryForObject("SELECT version FROM school_sharing_policies WHERE school_org_id=? AND term_id=?",Integer.class,id(11),id(21)));
        } finally {
            jdbc.update("UPDATE school_delegations SET active=?,valid_until=?,profile_read_fields_json=? WHERE id=?",root.get("active"),root.get("valid_until"),root.get("profile_read_fields_json"),rootId);
            if(inserted==1) jdbc.update("DELETE FROM school_delegation_permissions WHERE assignment_id=? AND permission_code='student_profile:school:read'",rootId);
            if(otherGrant!=null) {jdbc.update("DELETE FROM school_delegation_permissions WHERE assignment_id=?",otherGrant);jdbc.update("DELETE FROM school_delegations WHERE id=?",otherGrant);}
            if(otherTerm!=null) jdbc.update("DELETE FROM terms WHERE id=?",otherTerm);
            if("otherSchool".equals(cause)) {jdbc.update("DELETE FROM memberships WHERE organization_id=?",otherSchool);jdbc.update("DELETE FROM organizations WHERE id=?",otherSchool);}
            t211RestoreAccessFixture("policy");
        }
    }
    @Test void demandReferenceChoicesUseCurrentOwnerCatalogAndEnterpriseAccess() throws Exception {
        String base="/enterprise/demand-references";
        var schools=http(hr,"GET",base+"/schools?page=0&size=100",null,id(12),null,true);
        assertEquals(200,schools.statusCode(),schools.body());
        assertTrue(schools.body().contains(id(11)));
        assertFalse(schools.body().contains("registrationCode"));
        String unapprovedSchool=key();
        jdbc.update("INSERT INTO organizations(id,name,type,status,created_at) VALUES(?,'Unapproved testing school','UNIVERSITY','VERIFIED',UTC_TIMESTAMP(6))",unapprovedSchool);
        try {
            var all=http(hr,"GET",base+"/schools?size=100",null,id(12),null,true);
            assertEquals(200,all.statusCode(),all.body());
            assertTrue(all.body().contains(unapprovedSchool));
            var approved=http(hr,"GET",base+"/schools?approvedOnly=true&size=100",null,id(12),null,true);
            assertEquals(200,approved.statusCode(),approved.body());
            assertTrue(approved.body().contains(id(11)));
            assertFalse(approved.body().contains(unapprovedSchool));
        } finally {
            jdbc.update("DELETE FROM organizations WHERE id=?",unapprovedSchool);
        }
        var terms=http(hr,"GET",base+"/terms?schoolOrgId="+id(11),null,id(12),null,true);
        assertEquals(200,terms.statusCode(),terms.body());assertTrue(terms.body().contains(id(21)));
        var catalog=http(hr,"GET",base+"/academic-catalog?schoolOrgId="+id(11)+"&termId="+id(21),null,id(12),null,true);
        assertEquals(200,catalog.statusCode(),catalog.body());
        assertEquals(input.academicCatalogVersion(),JSON.readTree(catalog.body()).get("academicCatalogVersion").asText());
        var wrongTerm=http(hr,"GET",base+"/academic-catalog?schoolOrgId="+id(11)+"&termId="+id(999),null,id(12),null,true);
        assertEquals(404,wrongTerm.statusCode(),wrongTerm.body());
        var denied=http(student,"GET",base+"/schools",null,id(12),null,true);
        assertEquals(403,denied.statusCode(),denied.body());
        var wrongEnterprise=http(hr,"GET",base+"/schools",null,id(11),null,true);
        assertEquals(403,wrongEnterprise.statusCode(),wrongEnterprise.body());
    }
    @Test void schoolSelectsEligibleMatchingStudentsThenNominatesAndInvitesThroughCanonicalApis() throws Exception {
        var draft=demands.create(as(4),id(12),key(),input);
        var submitted=cooperations.submitWithCooperation(as(4),id(12),key(),new CooperationService.Submit(draft.demandId(),draft.version()));
        var c=cooperations.decide(as(2),id(11),submitted.cooperation().cooperationId(),key(),new CooperationService.Decision(2L,"APPROVE",null,"DEMO-UI-NOMINATION",List.of()));
        var evaluated=http(school,"POST","/matching/evaluate",JSON.writeValueAsString(new MatchingService.Evaluate(draft.demandId(),2L,1L)),id(11),key(),true);
        assertEquals(200,evaluated.statusCode(),evaluated.body());String run=JSON.readValue(evaluated.body(),MatchingService.Evaluated.class).summary().run().matchRunId();
        String path="/school/cooperations/"+c.cooperationId()+"/nomination-candidates?matchRunId="+run;
        long version=jdbc.queryForObject("SELECT version FROM student_term_eligibilities WHERE user_id=? AND term_id=?",Long.class,id(6),id(21));
        eligibility.decide(as(2),key(),new StudentEligibilityService.EligibilityDecision(id(6),id(21),version,false,"REVIEW_REQUIRED","DEMO-PENDING-ELIGIBILITY"));
        try {
            var response=http(school,"GET",path,null,id(11),null,true);assertEquals(200,response.statusCode(),response.body());
            var context=JSON.readValue(response.body(),ProposalService.NominationContext.class);
            var candidate=context.candidates().content().stream().filter(row->row.match().studentUserId().equals(id(6))).findFirst().orElseThrow();
            assertFalse(candidate.selectable());assertEquals("SCHOOL_APPROVAL_REQUIRED",candidate.reasonCode());assertNotNull(candidate.studentCode());
            var approval=new StudentEligibilityService.EligibilityDecision(id(6),id(21),candidate.eligibilityVersion(),true,"SCHOOL_ELIGIBLE","DEMO-UI-ELIGIBLE");
            assertEquals(200,http(school,"POST","/school/student-eligibilities/decisions",JSON.writeValueAsString(approval),id(11),key(),true).statusCode());
            response=http(school,"GET",path,null,id(11),null,true);assertEquals(200,response.statusCode(),response.body());context=JSON.readValue(response.body(),ProposalService.NominationContext.class);
            assertTrue(context.candidates().content().stream().filter(row->row.match().studentUserId().equals(id(6))).findFirst().orElseThrow().selectable());assertNull(context.batchVersion());
            assertTrue(Set.of(403,404).contains(http(hr,"GET",path,null,id(12),null,true).statusCode()));
            assertEquals(404,http(school,"GET","/school/cooperations/"+f.cooperation().cooperationId()+"/nomination-candidates?matchRunId="+run,null,id(11),null,true).statusCode());
            String command=key();var request=new ProposalService.Nominate(List.of(id(6)),context.demandVersion(),context.criteriaVersion(),context.cooperationVersion(),context.batchVersion());
            var nominated=http(school,"POST","/matching/runs/"+run+"/nominate",JSON.writeValueAsString(request),id(11),command,true);
            assertEquals(201,nominated.statusCode(),nominated.body());assertEquals(nominated.body(),http(school,"POST","/matching/runs/"+run+"/nominate",JSON.writeValueAsString(request),id(11),command,true).body());
            var batch=JSON.readValue(nominated.body(),ProposalService.NominationResult.class);assertEquals(1,batch.items().size());
            var after=JSON.readValue(http(school,"GET",path,null,id(11),null,true).body(),ProposalService.NominationContext.class);
            var duplicate=after.candidates().content().stream().filter(row->row.match().studentUserId().equals(id(6))).findFirst().orElseThrow();assertFalse(duplicate.selectable());assertEquals("PROPOSAL_ALREADY_EXISTS",duplicate.reasonCode());assertEquals(1L,after.batchVersion());
            var duplicateRequest=new ProposalService.Nominate(List.of(id(6)),after.demandVersion(),after.criteriaVersion(),after.cooperationVersion(),after.batchVersion());
            assertEquals(409,http(school,"POST","/matching/runs/"+run+"/nominate",JSON.writeValueAsString(duplicateRequest),id(11),key(),true).statusCode());
            assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM proposal_batches WHERE cooperation_id=?",Integer.class,c.cooperationId()));
            var invited=http(school,"POST","/school/proposals/"+batch.items().getFirst().proposalItemId()+"/invite","{\"expectedVersion\":1,\"expiresAt\":null}",id(11),key(),true);assertEquals(202,invited.statusCode(),invited.body());
            assertEquals("PENDING",JSON.readTree(invited.body()).get("state").asString());
            assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM profile_shares WHERE proposal_item_id=?",Integer.class,batch.items().getFirst().proposalItemId()));
        } finally {
            var current=jdbc.queryForMap("SELECT school_approved,version FROM student_term_eligibilities WHERE user_id=? AND term_id=?",id(6),id(21));
            if(!Boolean.TRUE.equals(current.get("school_approved"))) eligibility.decide(as(2),key(),new StudentEligibilityService.EligibilityDecision(id(6),id(21),((Number)current.get("version")).longValue(),true,"SCHOOL_ELIGIBLE","DEMO-RESTORE-ELIGIBILITY"));
        }
    }
    @Test void schoolCanRevokeCurrentShareWithoutChangingInvitationConsentOrEnterpriseDecision() throws Exception {
        var shared=share();var before=schoolItem();assertEquals(shared.share().shareVersion(),before.shareVersion());
        var response=http(school,"POST","/school/profile-shares/"+before.shareId()+"/revoke",JSON.writeValueAsString(new ProfileShareService.Revoke(before.shareVersion(),"SCHOOL_REVIEW_REQUIRED")),id(11),key(),true);
        assertEquals(200,response.statusCode(),response.body());var after=schoolItem();assertEquals(before.state(),after.state());assertEquals(before.version(),after.version());
        assertEquals(before.activeConsentId(),after.activeConsentId());assertFalse(after.shareIsActive());assertTrue(after.shareNeedsUpdate());assertHidden();
        assertEquals(403,http(hr,"GET",profilePath(),null,id(12),null,true).statusCode());
    }
    @Test void consentRegrantRequiresExplicitSchoolReshareWithOnlyNewFieldsAndExpiry() throws Exception {
        var invitation=http(school,"POST","/school/proposals/"+f.proposalId()+"/invite","{\"expectedVersion\":1,\"expiresAt\":null}",id(11),key(),true);
        assertEquals(202,invitation.statusCode(),invitation.body());String invitationId=JSON.readTree(invitation.body()).get("invitationId").asString();
        assertEquals(200,http(student,"POST","/invitations/"+invitationId+"/decision","{\"decision\":\"ACCEPT\",\"expectedVersion\":1,\"reasonCode\":null,\"reasonText\":null}",null,key(),true).statusCode());
        long lineage=jdbc.queryForObject("SELECT COALESCE(MAX(version),0) FROM student_consent_lineages WHERE student_user_id=? AND term_id=? AND recipient_org_id=?",Long.class,id(6),id(21),id(12));
        var request=new StudentConsentService.GrantConsent(invitationId,"INTERNSHIP_SELECTION",List.of("majorCode","skills","projects"),Instant.now().plusSeconds(3600),"demo-consent-v1",0L,lineage);
        var granted=http(student,"POST","/students/me/consents",JSON.writeValueAsString(request),null,key(),true);assertEquals(201,granted.statusCode(),granted.body());
        var firstConsent=JSON.readValue(granted.body(),ConsentGrant.class);var ready=schoolItem();
        assertEquals(firstConsent.consentId(),ready.activeConsentId());assertEquals(firstConsent.consentVersion(),ready.activeConsentVersion());
        assertNull(ready.shareId());assertFalse(ready.shareIsActive());assertHidden();
        var shareRequest=new ProfileShareService.GrantProfileShare(f.proposalId(),ready.activeConsentId(),ready.activeConsentVersion(),ready.version(),ready.shareableFields(),ready.activeConsentExpiresAt());
        var shared=http(school,"POST",sharePath(),JSON.writeValueAsString(shareRequest),id(11),key(),true);assertEquals(201,shared.statusCode(),shared.body());
        var first=JSON.readValue(shared.body(),ProfileShareService.Share.class);assertTrue(schoolItem().shareIsActive());
        assertEquals(200,http(hr,"GET",profilePath(),null,id(12),null,true).statusCode());
        var revoked=http(student,"POST","/students/me/consents/"+firstConsent.consentId()+"/revoke",JSON.writeValueAsString(new StudentConsentService.Revoke(firstConsent.lineageVersion(),"STUDENT_REVOKED")),null,key(),true);
        assertEquals(200,revoked.statusCode(),revoked.body());var revokedConsent=JSON.readValue(revoked.body(),ConsentGrant.class);
        assertNull(schoolItem().activeConsentId());assertFalse(schoolItem().shareIsActive());assertHidden();
        assertEquals(403,http(hr,"GET",profilePath(),null,id(12),null,true).statusCode());
        var again=new StudentConsentService.GrantConsent(invitationId,"INTERNSHIP_SELECTION",List.of("skills"),Instant.now().plusSeconds(1800),"demo-consent-v1",0L,revokedConsent.lineageVersion());
        var regranted=http(student,"POST","/students/me/consents",JSON.writeValueAsString(again),null,key(),true);assertEquals(201,regranted.statusCode(),regranted.body());
        var nextConsent=JSON.readValue(regranted.body(),ConsentGrant.class);assertTrue(nextConsent.lineageVersion()>firstConsent.lineageVersion());
        var update=schoolItem();assertTrue(update.shareNeedsUpdate());assertFalse(update.shareIsActive());
        assertEquals(List.of("skills"),update.shareableFields());assertEquals(nextConsent.consentId(),update.activeConsentId());
        assertEquals(403,http(hr,"GET",profilePath(),null,id(12),null,true).statusCode());assertHidden();
        assertEquals(403,http(hr,"GET",legacyProfilePath(first.shareId()),null,null,null,true).statusCode());
        assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM profile_shares WHERE proposal_item_id=?",Integer.class,f.proposalId()));
        var invalidFields=new ProfileShareService.GrantProfileShare(f.proposalId(),nextConsent.consentId(),1L,update.version(),List.of("skills","majorCode"),nextConsent.expiresAt());
        assertEquals(409,http(school,"POST",sharePath(),JSON.writeValueAsString(invalidFields),id(11),key(),true).statusCode());
        var invalidExpiry=new ProfileShareService.GrantProfileShare(f.proposalId(),nextConsent.consentId(),1L,update.version(),List.of("skills"),nextConsent.expiresAt().plusSeconds(60));
        assertEquals(422,http(school,"POST",sharePath(),JSON.writeValueAsString(invalidExpiry),id(11),key(),true).statusCode());
        var staleConsent=new ProfileShareService.GrantProfileShare(f.proposalId(),firstConsent.consentId(),firstConsent.consentVersion(),update.version(),List.of("skills"),nextConsent.expiresAt());
        assertEquals(409,http(school,"POST",sharePath(),JSON.writeValueAsString(staleConsent),id(11),key(),true).statusCode());
        var updatedRequest=new ProfileShareService.GrantProfileShare(f.proposalId(),update.activeConsentId(),update.activeConsentVersion(),update.version(),update.shareableFields(),update.activeConsentExpiresAt());
        String body=JSON.writeValueAsString(updatedRequest),operation=key();
        var updated=http(school,"POST",sharePath(),body,id(11),operation,true);assertEquals(201,updated.statusCode(),updated.body());
        assertEquals(updated.body(),http(school,"POST",sharePath(),body,id(11),operation,true).body());
        var next=JSON.readValue(updated.body(),ProfileShareService.Share.class);assertNotEquals(first.shareId(),next.shareId());assertEquals(2,next.shareVersion());
        assertTrue(schoolItem().shareIsActive());assertFalse(schoolItem().shareNeedsUpdate());assertEquals(5,schoolItem().version());
        var profile=http(hr,"GET",profilePath(),null,id(12),null,true);assertEquals(200,profile.statusCode(),profile.body());
        assertEquals(Set.of("skills"),new HashSet<>(JSON.readTree(profile.body()).get("data").propertyNames()));
        assertEquals(403,http(hr,"GET",legacyProfilePath(first.shareId()),null,null,null,true).statusCode());
        var enterpriseList=http(hr,"GET",listPath(),null,id(12),null,true);assertEquals(200,enterpriseList.statusCode());assertFalse(enterpriseList.body().contains("activeConsent"));
        assertEquals(2,jdbc.queryForObject("SELECT COUNT(*) FROM profile_shares WHERE proposal_item_id=?",Integer.class,f.proposalId()));
        assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM audit_logs WHERE action='PROFILE_SHARED' AND resource_id=?",Integer.class,next.shareId()));
    }
    @Test void resharingAnExpiredOrRevokedShareKeepsOldUrlsBlockedAndRejectsTerminalStates() throws Exception {
        var first=share();shares.revoke(as(2),first.share().shareId(),key(),new ProfileShareService.Revoke(1L,"SCHOOL_REVOKED"));
        var ready=schoolItem();assertTrue(ready.shareNeedsUpdate());assertFalse(ready.shareIsActive());
        var request=new ProfileShareService.GrantProfileShare(f.proposalId(),ready.activeConsentId(),ready.activeConsentVersion(),ready.version(),List.of("skills"),ready.activeConsentExpiresAt());
        var result=http(school,"POST",sharePath(),JSON.writeValueAsString(request),id(11),key(),true);assertEquals(201,result.statusCode(),result.body());
        var current=JSON.readValue(result.body(),ProfileShareService.Share.class);assertEquals(3,current.shareVersion());
        assertEquals(403,http(hr,"GET",legacyProfilePath(first.share().shareId()),null,null,null,true).statusCode());
        jdbc.update("UPDATE profile_shares SET data_json=JSON_SET(data_json,'$.expiresAt',?) WHERE id=?",Instant.now().minusSeconds(1).toString(),current.shareId());
        assertTrue(schoolItem().shareNeedsUpdate());assertHidden();
        var expired=schoolItem();var renewed=new ProfileShareService.GrantProfileShare(f.proposalId(),expired.activeConsentId(),expired.activeConsentVersion(),expired.version(),List.of("skills"),expired.activeConsentExpiresAt());
        assertEquals(201,http(school,"POST",sharePath(),JSON.writeValueAsString(renewed),id(11),key(),true).statusCode());
        assertEquals(403,http(hr,"GET",legacyProfilePath(current.shareId()),null,null,null,true).statusCode());
        for(String state:List.of("PLACED","DECLINED","REVOKED","EXPIRED")) {
            jdbc.update("UPDATE proposal_items SET state=? WHERE id=?",state,f.proposalId());
            var item=schoolItem();assertFalse(item.shareNeedsUpdate());
            var rejected=new ProfileShareService.GrantProfileShare(f.proposalId(),item.activeConsentId(),item.activeConsentVersion(),item.version(),List.of("skills"),item.activeConsentExpiresAt());
            var response=http(school,"POST",sharePath(),JSON.writeValueAsString(rejected),id(11),key(),true);
            assertEquals(409,response.statusCode(),response.body());assertTrue(response.body().contains("PROPOSAL_STATE_CONFLICT"));
        }
    }
    @Test void consentRegrantAfterEnterpriseAcceptanceRestoresAccessAndPreservesDecision() throws Exception {
        var first=share();int placements=jdbc.queryForObject("SELECT COUNT(*) FROM placements",Integer.class);
        var accepted=http(hr,"PATCH",decisionPath(),"{\"expectedVersion\":4,\"decision\":\"ACCEPT\"}",id(12),key(),true);
        assertEquals(200,accepted.statusCode(),accepted.body());assertEquals("ENTERPRISE_ACCEPTED",schoolItem().state());
        var revoked=http(student,"POST","/students/me/consents/"+first.consent().consentId()+"/revoke",JSON.writeValueAsString(new StudentConsentService.Revoke(first.consent().lineageVersion(),"STUDENT_REVOKED")),null,key(),true);
        assertEquals(200,revoked.statusCode(),revoked.body());var revokedConsent=JSON.readValue(revoked.body(),ConsentGrant.class);
        assertHidden();assertNull(schoolItem().activeConsentId());
        var consentRequest=new StudentConsentService.GrantConsent(first.consent().invitationId(),"INTERNSHIP_SELECTION",List.of("skills"),Instant.now().plusSeconds(1800),"demo-consent-v1",0L,revokedConsent.lineageVersion());
        var renewed=http(student,"POST","/students/me/consents",JSON.writeValueAsString(consentRequest),null,key(),true);
        assertEquals(201,renewed.statusCode(),renewed.body());var consent=JSON.readValue(renewed.body(),ConsentGrant.class);
        var ready=schoolItem();assertEquals("ENTERPRISE_ACCEPTED",ready.state());assertEquals(5,ready.version());
        assertTrue(ready.shareNeedsUpdate());assertFalse(ready.shareIsActive());assertEquals(consent.consentId(),ready.activeConsentId());assertEquals(List.of("skills"),ready.shareableFields());
        assertHidden();assertEquals(403,http(hr,"GET",profilePath(),null,id(12),null,true).statusCode());
        var invalid=new ProfileShareService.GrantProfileShare(f.proposalId(),consent.consentId(),consent.consentVersion(),ready.version(),List.of("skills","majorCode"),consent.expiresAt());
        assertEquals(409,http(school,"POST",sharePath(),JSON.writeValueAsString(invalid),id(11),key(),true).statusCode());
        var request=new ProfileShareService.GrantProfileShare(f.proposalId(),ready.activeConsentId(),ready.activeConsentVersion(),ready.version(),ready.shareableFields(),ready.activeConsentExpiresAt());
        String body=JSON.writeValueAsString(request),operation=key();
        var shared=http(school,"POST",sharePath(),body,id(11),operation,true);assertEquals(201,shared.statusCode(),shared.body());
        var replay=http(school,"POST",sharePath(),body,id(11),operation,true);assertEquals(201,replay.statusCode());assertEquals(shared.body(),replay.body());
        var result=schoolItem();assertEquals("ENTERPRISE_ACCEPTED",result.state());assertEquals(6,result.version());assertTrue(result.shareIsActive());assertFalse(result.shareNeedsUpdate());
        assertNotEquals(first.share().shareId(),result.shareId());
        var profile=http(hr,"GET",profilePath(),null,id(12),null,true);assertEquals(200,profile.statusCode(),profile.body());
        assertEquals(Set.of("skills"),new HashSet<>(JSON.readTree(profile.body()).get("data").propertyNames()));
        assertEquals(403,http(hr,"GET",legacyProfilePath(first.share().shareId()),null,null,null,true).statusCode());
        var listed=http(hr,"GET",listPath(),null,id(12),null,true);assertEquals(200,listed.statusCode(),listed.body());
        assertEquals("ENTERPRISE_ACCEPTED",JSON.readTree(listed.body()).get("content").get(0).get("state").asString());
        assertEquals(409,http(hr,"PATCH",decisionPath(),"{\"expectedVersion\":6,\"decision\":\"ACCEPT\"}",id(12),key(),true).statusCode());
        assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM audit_logs WHERE resource_id=? AND action='PROPOSAL_ITEM_DECIDED'",Integer.class,f.proposalId()));
        assertEquals(placements,jdbc.queryForObject("SELECT COUNT(*) FROM placements",Integer.class));
    }
    @Test void reshareAndPreviousShareRevocationRollbackTogetherWhenAuditFails() throws Exception {
        var first=share();String operation=key();
        var request=new ProfileShareService.GrantProfileShare(f.proposalId(),first.consent().consentId(),first.consent().consentVersion(),4L,List.of("skills"),first.consent().expiresAt());
        jdbc.execute("ALTER TABLE audit_logs ADD CONSTRAINT reshare_audit_failure CHECK(action<>'PROFILE_SHARE_REVOKED' OR resource_id<>'"+UUID.fromString(first.share().shareId())+"')");
        try {assertEquals(500,http(school,"POST",sharePath(),JSON.writeValueAsString(request),id(11),operation,true).statusCode());}
        finally {jdbc.execute("ALTER TABLE audit_logs DROP CHECK reshare_audit_failure");}
        assertEquals(4,schoolItem().version());assertEquals(first.share().shareId(),schoolItem().shareId());assertTrue(schoolItem().shareIsActive());
        assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM profile_shares WHERE proposal_item_id=?",Integer.class,f.proposalId()));
        assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM operation_records WHERE idempotency_key=?",Integer.class,operation));
        assertEquals(201,http(school,"POST",sharePath(),JSON.writeValueAsString(request),id(11),operation,true).statusCode());
        assertEquals(403,http(hr,"GET",legacyProfilePath(first.share().shareId()),null,null,null,true).statusCode());
    }
    @Test void concurrentResharesAndEnterpriseReadsKeepExactlyOneReplacement() throws Exception {
        var first=share();
        var request=new ProfileShareService.GrantProfileShare(f.proposalId(),first.consent().consentId(),first.consent().consentVersion(),4L,List.of("skills"),first.consent().expiresAt());
        String body=JSON.writeValueAsString(request);
        var pool=java.util.concurrent.Executors.newFixedThreadPool(6);var gate=new java.util.concurrent.CountDownLatch(1);
        try {
            var calls=new ArrayList<java.util.concurrent.Callable<HttpResponse<String>>>();
            for(int n=0;n<2;n++) calls.add(()->{gate.await();return http(school,"POST",sharePath(),body,id(11),key(),true);});
            for(int n=0;n<4;n++) calls.add(()->{gate.await();return http(hr,"GET",legacyProfilePath(first.share().shareId()),null,null,null,true);});
            var futures=new ArrayList<java.util.concurrent.Future<HttpResponse<String>>>();for(var call:calls) futures.add(pool.submit(call));gate.countDown();
            int winners=0;
            for(int n=0;n<futures.size();n++) {
                var result=futures.get(n).get(15,java.util.concurrent.TimeUnit.SECONDS);
                if(n<2) {
                    if(result.statusCode()==201) winners++;
                    else {assertEquals(409,result.statusCode(),result.body());assertTrue(result.body().contains("VERSION_CONFLICT"));}
                } else assertTrue(result.statusCode()==200 || result.statusCode()==403 || result.statusCode()==409,result.body());
            }
            assertEquals(1,winners);
        } finally {pool.shutdownNow();}
        assertEquals(2,jdbc.queryForObject("SELECT COUNT(*) FROM profile_shares WHERE proposal_item_id=?",Integer.class,f.proposalId()));
        assertEquals(5,schoolItem().version());assertTrue(schoolItem().shareIsActive());
        assertEquals(403,http(hr,"GET",legacyProfilePath(first.share().shareId()),null,null,null,true).statusCode());
    }
    @Test void hidesEveryInternalStageAndReturnsOnlyWhitelistedSharedProfile() throws Exception {
        assertHidden();
        var invitation=proposals.invite(as(2),f.proposalId(),key(),new ProposalService.Invite(1L,null));assertHidden();
        proposals.decide(as(6),invitation.invitationId(),key(),new ProposalService.InvitationDecision("ACCEPT",1L,null,null));assertHidden();
        assertEquals(404,http(hr,"GET",profilePath(),null,id(12),null,true).statusCode());
        grant(invitation.invitationId());
        var response=http(hr,"GET",listPath()+"?size=1",null,id(12),null,true);assertEquals(200,response.statusCode(),response.body());
        assertEquals(1,JSON.readTree(response.body()).get("totalElements").asInt());
        assertFalse(response.body().contains("studentUserId"));assertFalse(response.body().contains(id(6)));
        var profile=http(hr,"GET",profilePath(),null,id(12),null,true);assertEquals(200,profile.statusCode(),profile.body());
        var tree=JSON.readTree(profile.body());assertFalse(tree.has("studentUserId"));
        assertEquals(Set.of("majorCode","skills","projects"),new HashSet<>(tree.get("data").propertyNames()));
        assertFalse(profile.body().contains("student@example.test"));
    }
    @Test void projectionUsesExplicitShareFieldsBeyondTheDefaultThreeAndReturnsExpiry() throws Exception {
        var invitation=proposals.invite(as(2),f.proposalId(),key(),new ProposalService.Invite(1L,null));
        proposals.decide(as(6),invitation.invitationId(),key(),new ProposalService.InvitationDecision("ACCEPT",1L,null,null));
        jdbc.update("INSERT INTO school_sharing_policies VALUES(?,?,1,?,UTC_TIMESTAMP(6),?)",id(11),id(21),JSON.writeValueAsString(List.of("phone","certificates","email")),id(2));
        try {
            long lineage=jdbc.queryForObject("SELECT COALESCE(MAX(version),0) FROM student_consent_lineages WHERE student_user_id=? AND term_id=? AND recipient_org_id=?",Long.class,id(6),id(21),id(12));
            var consent=consents.grant(as(6),key(),new StudentConsentService.GrantConsent(invitation.invitationId(),"INTERNSHIP_SELECTION",List.of("phone","certificates"),Instant.now().plusSeconds(3600),"demo-consent-v1",1L,lineage));
            shares.grant(as(2),f.proposalId(),key(),new ProfileShareService.GrantProfileShare(f.proposalId(),consent.consentId(),1L,3L,List.of("phone","certificates"),consent.expiresAt()));
            var response=http(hr,"GET",profilePath(),null,id(12),null,true);assertEquals(200,response.statusCode(),response.body());
            var tree=JSON.readTree(response.body());
            assertEquals(Set.of("phone","certificates"),new HashSet<>(tree.get("data").propertyNames()));
            assertEquals("0901234567",tree.get("data").get("phone").asString());
            assertTrue(tree.get("data").get("certificates").isArray());
            assertTrue(Instant.parse(tree.get("validUntil").asString()).isAfter(Instant.now()));
            assertFalse(tree.get("data").has("email"));assertFalse(tree.has("studentUserId"));
            var wrongPurpose=http(hr,"GET",legacyProfilePath(jdbc.queryForObject("SELECT share_id FROM proposal_items WHERE id=?",String.class,f.proposalId())).replace("INTERNSHIP_SELECTION","SCHOOL_REVIEW"),null,id(12),null,true);
            assertEquals(400,wrongPurpose.statusCode());
        } finally {jdbc.update("DELETE FROM school_sharing_policies WHERE school_org_id=? AND term_id=?",id(11),id(21));}
    }
    @Test void fileMetadataAloneNeverOpensCvWithoutAnImmutableT1Binding() throws Exception {
        var invitation=proposals.invite(as(2),f.proposalId(),key(),new ProposalService.Invite(1L,null));
        proposals.decide(as(6),invitation.invitationId(),key(),new ProposalService.InvitationDecision("ACCEPT",1L,null,null));
        jdbc.update("INSERT INTO school_sharing_policies VALUES(?,?,1,?,UTC_TIMESTAMP(6),?)",id(11),id(21),JSON.writeValueAsString(List.of("cv")),id(2));
        String file=key();
        try {
            long lineage=jdbc.queryForObject("SELECT COALESCE(MAX(version),0) FROM student_consent_lineages WHERE student_user_id=? AND term_id=? AND recipient_org_id=?",Long.class,id(6),id(21),id(12));
            var consent=consents.grant(as(6),key(),new StudentConsentService.GrantConsent(invitation.invitationId(),"INTERNSHIP_SELECTION",List.of("cv"),Instant.now().plusSeconds(3600),"demo-consent-v1",1L,lineage));
            shares.grant(as(2),f.proposalId(),key(),new ProfileShareService.GrantProfileShare(f.proposalId(),consent.consentId(),1L,3L,List.of("cv"),consent.expiresAt()));
            var empty=http(hr,"GET",profilePath(),null,id(12),null,true);assertEquals(200,empty.statusCode(),empty.body());
            assertTrue(JSON.readTree(empty.body()).get("data").get("cv").isNull());
            jdbc.update("INSERT INTO files(id,owner_user_id,organization_id,storage_key,original_name,content_type,size_bytes,sha256,classification,scan_status,created_at) VALUES(?,?,?,?,?,'application/pdf',100,?,'PRIVATE','CLEAN',UTC_TIMESTAMP(6))",file,id(6),id(11),"private-test/"+file,"private-student-cv.pdf","a".repeat(64));
            jdbc.update("UPDATE student_profiles SET cv_file_id=? WHERE user_id=?",file,id(6));
            var denied=http(hr,"GET",profilePath(),null,id(12),null,true);assertEquals(404,denied.statusCode(),denied.body());
            assertTrue(denied.body().contains("RESOURCE_NOT_FOUND"));assertFalse(denied.body().contains("private-test"));assertFalse(denied.body().contains("private-student"));
        } finally {
            jdbc.update("UPDATE student_profiles SET cv_file_id=NULL WHERE user_id=?",id(6));jdbc.update("DELETE FROM files WHERE id=?",file);
            jdbc.update("DELETE FROM school_sharing_policies WHERE school_org_id=? AND term_id=?",id(11),id(21));
        }
    }
    @Test void acceptsOnceWithVersionConflictReplayAndNoPlacementCreation() throws Exception {
        share();int placed=jdbc.queryForObject("SELECT COUNT(*) FROM placements",Integer.class);
        var stale=http(hr,"PATCH",decisionPath(),"{\"expectedVersion\":1,\"decision\":\"ACCEPT\"}",id(12),key(),true);assertEquals(409,stale.statusCode());assertTrue(stale.body().contains("VERSION_CONFLICT"));
        String request="{\"expectedVersion\":4,\"decision\":\"ACCEPT\"}",key=key();
        var accepted=http(hr,"PATCH",decisionPath(),request,id(12),key,true);assertEquals(200,accepted.statusCode(),accepted.body());
        assertEquals("ENTERPRISE_ACCEPTED",JSON.readTree(accepted.body()).get("state").asString());
        var replay=http(hr,"PATCH",decisionPath(),request,id(12),key,true);assertEquals(200,replay.statusCode());assertEquals(accepted.body(),replay.body());
        assertEquals(409,http(hr,"PATCH",decisionPath(),"{\"expectedVersion\":4,\"decision\":\"DECLINE\",\"reasonCode\":\"OTHER\"}",id(12),key,true).statusCode());
        assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM audit_logs WHERE action='PROPOSAL_ITEM_DECIDED' AND resource_id=?",Integer.class,f.proposalId()));
        var audit=JSON.readTree(jdbc.queryForObject("SELECT metadata_json FROM audit_logs WHERE action='PROPOSAL_ITEM_DECIDED' AND resource_id=?",String.class,f.proposalId()));
        assertEquals("SHARED",audit.get("fromStatus").asString());assertEquals("ENTERPRISE_ACCEPTED",audit.get("toStatus").asString());
        assertEquals(5,audit.get("version").asInt());assertFalse(audit.has("decision"));
        assertEquals(placed,jdbc.queryForObject("SELECT COUNT(*) FROM placements",Integer.class));
        assertEquals(5,jdbc.queryForObject("SELECT version FROM proposal_items WHERE id=?",Integer.class,f.proposalId()));
    }
    @Test void enterpriseBatchesCountOnlySharedItemsWithoutExposingInternalBatchChanges() throws Exception {
        assertHidden();var shared=share();String hidden=key();
        var item=proposals.item(f.proposalId());
        long batchVersion=jdbc.queryForObject("SELECT version FROM proposal_batches WHERE id=?",Long.class,item.batchId());
        try {
            jdbc.update("INSERT INTO proposal_items(id,batch_id,student_user_id,state,version,reservation_until,profile_snapshot_id,match_run_id,share_id) SELECT ?,batch_id,?,'SHARED',1,reservation_until,profile_snapshot_id,match_run_id,? FROM proposal_items WHERE id=?",hidden,id(7),key(),f.proposalId());
            jdbc.update("UPDATE proposal_batches SET version=version+17 WHERE id=?",item.batchId());
            var response=http(hr,"GET",batchPath()+"?size=1",null,id(12),null,false);
            assertEquals(200,response.statusCode(),response.body());var page=JSON.readTree(response.body());
            assertEquals(1,page.get("totalElements").asInt());assertEquals(1,page.get("totalPages").asInt());
            var batch=page.get("content").get(0);
            assertEquals(Set.of("batchId","cooperationId","visibleProposalCount"),new HashSet<>(batch.propertyNames()));
            assertEquals(item.batchId(),batch.get("batchId").asString());assertEquals(f.cooperation().cooperationId(),batch.get("cooperationId").asString());
            assertEquals(1,batch.get("visibleProposalCount").asInt());assertFalse(response.body().contains(id(7)));assertFalse(response.body().contains(hidden));
            var after=http(hr,"GET",batchPath()+"?page=1&size=1",null,id(12),null,false);
            assertEquals(200,after.statusCode(),after.body());var next=JSON.readTree(after.body());
            assertTrue(next.get("content").isEmpty());assertEquals(1,next.get("totalElements").asInt());assertEquals(1,next.get("totalPages").asInt());
            shares.revoke(as(2),shared.share().shareId(),key(),new ProfileShareService.Revoke(1L,"SCHOOL_REVOKED"));
            assertHidden();
        } finally {
            jdbc.update("DELETE FROM proposal_items WHERE id=?",hidden);
            jdbc.update("UPDATE proposal_batches SET version=? WHERE id=?",batchVersion,item.batchId());
        }
    }
    @Test void enterpriseBatchesRecheckShareExpiryAndCurrentConsentOnEachRead() throws Exception {
        var shared=share();String json=jdbc.queryForObject("SELECT data_json FROM profile_shares WHERE id=?",String.class,shared.share().shareId());
        assertEquals(1,JSON.readTree(http(hr,"GET",batchPath(),null,id(12),null,false).body()).get("totalElements").asInt());
        try {
            jdbc.update("UPDATE profile_shares SET data_json=JSON_SET(data_json,'$.expiresAt',?) WHERE id=?",Instant.now().minusSeconds(1).toString(),shared.share().shareId());
            assertHidden();
        } finally {jdbc.update("UPDATE profile_shares SET data_json=? WHERE id=?",json,shared.share().shareId());}
        assertEquals(1,JSON.readTree(http(hr,"GET",batchPath(),null,id(12),null,false).body()).get("totalElements").asInt());
        consents.revoke(as(6),shared.consent().consentId(),key(),new StudentConsentService.Revoke(shared.consent().lineageVersion(),"STUDENT_REVOKED"));
        assertHidden();
    }
    @Test void enterpriseBatchesValidatePaginationAndRecheckReadPermissions() throws Exception {
        share();
        for(String query:List.of("page=-1","size=0","size=101","page=10001"))
            assertEquals(400,http(hr,"GET",batchPath()+"?"+query,null,id(12),null,false).statusCode());
        assertEquals(400,http(hr,"GET","/enterprise/cooperations/invalid/proposal-batches",null,id(12),null,false).statusCode());
        assertEquals(404,http(hr,"GET","/enterprise/cooperations/"+key()+"/proposal-batches",null,id(12),null,false).statusCode());
        var permissions=jdbc.queryForList("SELECT permission_code FROM role_permissions WHERE role='ENTERPRISE' AND permission_code IN ('t5:proposal:read','cooperation:enterprise:read')",String.class);
        jdbc.update("DELETE FROM role_permissions WHERE role='ENTERPRISE' AND permission_code IN ('t5:proposal:read','cooperation:enterprise:read')");
        try {assertEquals(403,http(hr,"GET",batchPath(),null,id(12),null,false).statusCode());}
        finally {for(String permission:permissions) jdbc.update("INSERT INTO role_permissions VALUES('ENTERPRISE',?)",permission);}
    }
    @Test void rejectsOtherEnterpriseAndMissingPermissionsAndCsrf() throws Exception {
        share();String other=key();
        jdbc.update("INSERT INTO organizations(id,name,type,status,created_at) VALUES(?,'Other enterprise','ENTERPRISE','VERIFIED',UTC_TIMESTAMP(6))",other);
        try {
            jdbc.update("INSERT INTO memberships(id,user_id,organization_id,role,active,created_at) VALUES(?,?,?,'ENTERPRISE',true,UTC_TIMESTAMP(6))",key(),id(4),other);
            assertEquals(404,http(hr,"GET",listPath(),null,other,null,true).statusCode());
            assertEquals(404,http(hr,"GET",batchPath(),null,other,null,false).statusCode());
            assertEquals(404,http(hr,"GET",profilePath(),null,other,null,true).statusCode());
            assertEquals(404,http(hr,"PATCH",decisionPath(),"{\"expectedVersion\":4,\"decision\":\"ACCEPT\"}",other,key(),true).statusCode());
            assertEquals(403,http(student,"GET",listPath(),null,id(12),null,true).statusCode());
            assertEquals(403,http(student,"GET",batchPath(),null,id(12),null,false).statusCode());
            assertEquals(403,http(hr,"PATCH",decisionPath(),"{\"expectedVersion\":4,\"decision\":\"ACCEPT\"}",id(12),key(),false).statusCode());
            jdbc.update("DELETE FROM role_permissions WHERE role='ENTERPRISE' AND permission_code='proposal:enterprise:decide'");
            try {assertEquals(403,http(hr,"PATCH",decisionPath(),"{\"expectedVersion\":4,\"decision\":\"ACCEPT\"}",id(12),key(),true).statusCode());}
            finally {jdbc.update("INSERT INTO role_permissions VALUES('ENTERPRISE','proposal:enterprise:decide')");}
        } finally {
            jdbc.update("DELETE FROM memberships WHERE organization_id=?",other);
            jdbc.update("DELETE FROM organizations WHERE id=?",other);
        }
    }
    @Test void validatesDeclineExpiryAndRollsBackDecisionWhenAuditFails() throws Exception {
        share();String request="{\"expectedVersion\":4,\"decision\":\"DECLINE\",\"reasonCode\":\"SKILL_MISMATCH\"}";
        assertEquals(400,http(hr,"PATCH",decisionPath(),"{\"expectedVersion\":4,\"decision\":\"DECLINE\"}",id(12),key(),true).statusCode());
        jdbc.update("UPDATE proposal_items SET reservation_until=UTC_TIMESTAMP(6)-INTERVAL 1 SECOND WHERE id=?",f.proposalId());
        var expired=http(hr,"PATCH",decisionPath(),request,id(12),key(),true);assertEquals(409,expired.statusCode());assertTrue(expired.body().contains("RESERVATION_EXPIRED"));
        jdbc.update("UPDATE proposal_items SET reservation_until=UTC_TIMESTAMP(6)+INTERVAL 1 HOUR WHERE id=?",f.proposalId());
        String operation=key();
        jdbc.execute("ALTER TABLE audit_logs ADD CONSTRAINT week3_audit_failure CHECK(action<>'PROPOSAL_ITEM_DECIDED' OR resource_id<>'"+UUID.fromString(f.proposalId())+"')");
        try {assertEquals(500,http(hr,"PATCH",decisionPath(),request,id(12),operation,true).statusCode());}
        finally {jdbc.execute("ALTER TABLE audit_logs DROP CHECK week3_audit_failure");}
        assertEquals("SHARED",jdbc.queryForObject("SELECT state FROM proposal_items WHERE id=?",String.class,f.proposalId()));
        assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM operation_records WHERE idempotency_key=?",Integer.class,operation));
        var declined=http(hr,"PATCH",decisionPath(),request,id(12),operation,true);assertEquals(200,declined.statusCode(),declined.body());
        assertEquals("DECLINED",JSON.readTree(declined.body()).get("state").asString());
        assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM audit_logs WHERE resource_id=? AND action='PROPOSAL_ITEM_DECIDED'",Integer.class,f.proposalId()));
        var audit=JSON.readTree(jdbc.queryForObject("SELECT metadata_json FROM audit_logs WHERE action='PROPOSAL_ITEM_DECIDED' AND resource_id=?",String.class,f.proposalId()));
        assertEquals("SHARED",audit.get("fromStatus").asString());assertEquals("DECLINED",audit.get("toStatus").asString());
        assertEquals("SKILL_MISMATCH",audit.get("reasonCode").asString());
    }
    @Test void revokedConsentImmediatelyHidesProfileAndDeniesDecision() throws Exception {
        var shared=share();consents.revoke(as(6),shared.consent().consentId(),key(),new StudentConsentService.Revoke(shared.consent().lineageVersion(),"STUDENT_REVOKED"));
        assertHidden();assertEquals(403,http(hr,"GET",profilePath(),null,id(12),null,true).statusCode());
        assertEquals(403,http(hr,"PATCH",decisionPath(),"{\"expectedVersion\":4,\"decision\":\"ACCEPT\"}",id(12),key(),true).statusCode());
    }
    @Test void proposalStateFiltersValidateValuesAndCountOnlyVisibleItemsBeforePagination() throws Exception {
        String schoolPath="/school/cooperations/"+f.cooperation().cooperationId()+"/proposals";
        var reserved=http(school,"GET",schoolPath+"?state=RESERVED&size=1",null,id(11),null,true);
        assertEquals(200,reserved.statusCode(),reserved.body());assertEquals(1,JSON.readTree(reserved.body()).get("totalElements").asInt());
        assertEquals(0,JSON.readTree(http(school,"GET",schoolPath+"?state=SHARED",null,id(11),null,true).body()).get("totalElements").asInt());
        for(String invalid:List.of("ACTIVE","invalid","")) {
            assertEquals(400,http(school,"GET",schoolPath+"?state="+invalid,null,id(11),null,true).statusCode());
            assertEquals(400,http(hr,"GET",listPath()+"?state="+invalid,null,id(12),null,true).statusCode());
        }
        assertEquals(0,JSON.readTree(http(hr,"GET",listPath()+"?state=RESERVED",null,id(12),null,true).body()).get("totalElements").asInt());
        var shared=share();
        // A legacy/inaccessible SHARED row must not alter enterprise counts or page boundaries.
        jdbc.update("INSERT INTO proposal_items(id,batch_id,student_user_id,state,version,reservation_until,profile_snapshot_id,match_run_id,share_id) SELECT ?,batch_id,?,'SHARED',1,reservation_until,profile_snapshot_id,match_run_id,? FROM proposal_items WHERE id=?",key(),id(7),key(),f.proposalId());
        var visible=http(hr,"GET",listPath()+"?state=SHARED&size=1",null,id(12),null,true);
        assertEquals(200,visible.statusCode(),visible.body());var page=JSON.readTree(visible.body());
        assertEquals(1,page.get("totalElements").asInt());assertEquals(1,page.get("totalPages").asInt());
        assertEquals(f.proposalId(),page.get("content").get(0).get("proposalItemId").asString());assertFalse(visible.body().contains(id(7)));
        var next=http(hr,"GET",listPath()+"?state=SHARED&size=1&page=1",null,id(12),null,true);
        assertEquals(0,JSON.readTree(next.body()).get("content").size());assertEquals(1,JSON.readTree(next.body()).get("totalElements").asInt());
        var accepted=http(hr,"PATCH",decisionPath(),"{\"expectedVersion\":4,\"decision\":\"ACCEPT\"}",id(12),key(),true);assertEquals(200,accepted.statusCode(),accepted.body());
        assertEquals(0,JSON.readTree(http(hr,"GET",listPath()+"?state=SHARED",null,id(12),null,true).body()).get("totalElements").asInt());
        assertEquals(1,JSON.readTree(http(hr,"GET",listPath()+"?state=ENTERPRISE_ACCEPTED",null,id(12),null,true).body()).get("totalElements").asInt());
        var schoolAccepted=http(school,"GET",schoolPath+"?state=ENTERPRISE_ACCEPTED",null,id(11),null,true);
        assertEquals(200,schoolAccepted.statusCode(),schoolAccepted.body());assertEquals(1,JSON.readTree(schoolAccepted.body()).get("totalElements").asInt());
        shares.revoke(as(2),shared.share().shareId(),key(),new ProfileShareService.Revoke(1L,"SCHOOL_REVOKED"));
        assertEquals(0,JSON.readTree(http(hr,"GET",listPath()+"?state=ENTERPRISE_ACCEPTED",null,id(12),null,true).body()).get("totalElements").asInt());
    }
    @Test void revokedShareIsFilteredBeforePagination() throws Exception {
        var shared=share();shares.revoke(as(2),shared.share().shareId(),key(),new ProfileShareService.Revoke(1L,"SCHOOL_REVOKED"));
        assertHidden();assertEquals(403,http(hr,"GET",profilePath(),null,id(12),null,true).statusCode());
    }
    OpportunityPort.OpportunityReference preferenceOpportunity(Authentication auth,String org,String id) {
        var context=ActorContext.fromAuthenticatedWorkflow(auth,org);
        return new TransactionTemplate(transactions).execute(status->opportunityPort.readForPreference(context,id));
    }
    @Test void opportunityPortReturnsOpenScheduledAndClosedPublicationMetadata() throws Exception {
        String id=f.cooperation().cooperationId();
        var open=cooperations.publish(as(2),id(11),id,key(),new CooperationService.Publication(
            Instant.now().minusSeconds(60),Instant.now().plusSeconds(3600),3L));
        var reference=preferenceOpportunity(as(6),id(11),id);
        assertEquals(open.opportunityId(),reference.opportunityId());
        assertEquals(open.schoolOrgId(),reference.schoolOrgId());
        assertEquals(open.enterpriseOrgId(),reference.enterpriseOrgId());
        assertEquals(open.termId(),reference.termId());
        assertEquals(open.publishedAt(),reference.publishedAt());
        assertEquals(open.closedAt(),reference.closedAt());
        assertEquals(open.version(),reference.version());
        var scheduled=cooperations.publish(as(2),id(11),id,key(),new CooperationService.Publication(
            Instant.now().plusSeconds(60),Instant.now().plusSeconds(3600),open.version()));
        assertEquals(scheduled.publishedAt(),preferenceOpportunity(as(6),null,id).publishedAt());
        var closed=cooperations.publish(as(2),id(11),id,key(),new CooperationService.Publication(
            Instant.now().minusSeconds(3600),Instant.now().minusSeconds(60),scheduled.version()));
        var closedReference=preferenceOpportunity(as(6),id(11),id);
        assertEquals(closed.closedAt(),closedReference.closedAt());
        assertEquals(closed.version(),closedReference.version());
        assertTrue(closedReference.closedAt().isBefore(Instant.now()));
        assertEquals(404,http(student,"GET","/opportunities/"+id,null,null,null,true).statusCode());
    }
    @Test void opportunityPortRejectsUnpublishedUnknownAndUnapprovedRecords() {
        var studentAuth=as(6);String id=f.cooperation().cooperationId();
        assertEquals(404,assertThrows(vn.utbridora.auth.operations.OperationFailure.class,
            ()->preferenceOpportunity(studentAuth,id(11),id)).status);
        assertEquals(404,assertThrows(vn.utbridora.auth.operations.OperationFailure.class,
            ()->preferenceOpportunity(studentAuth,id(11),key())).status);
        cooperations.publish(as(2),id(11),id,key(),new CooperationService.Publication(
            Instant.now().minusSeconds(3600),Instant.now().minusSeconds(60),3L));
        jdbc.update("UPDATE cooperations SET state='SUBMITTED' WHERE id=?",id);
        assertEquals(404,assertThrows(vn.utbridora.auth.operations.OperationFailure.class,
            ()->preferenceOpportunity(studentAuth,id(11),id)).status);
    }
    @Test void opportunityPortRejectsForeignScopeAndStudentsOutsideTheTerm() {
        String id=f.cooperation().cooperationId();
        cooperations.publish(as(2),id(11),id,key(),new CooperationService.Publication(
            Instant.now().minusSeconds(3600),Instant.now().minusSeconds(60),3L));
        var studentAuth=as(6);
        assertEquals(404,assertThrows(vn.utbridora.auth.operations.OperationFailure.class,
            ()->preferenceOpportunity(studentAuth,id(12),id)).status);
        assertEquals(404,assertThrows(vn.utbridora.auth.operations.OperationFailure.class,
            ()->preferenceOpportunity(as(4),null,id)).status);
        String otherTerm=key();
        jdbc.update("INSERT INTO terms(id,school_org_id,term_code,start_date,end_date,status,version,created_at,updated_at) VALUES(?,?,?,UTC_DATE(),DATE_ADD(UTC_DATE(),INTERVAL 6 MONTH),'ACTIVE',1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))",
            otherTerm,id(11),key());
        jdbc.update("UPDATE cooperations SET term_id=? WHERE id=?",otherTerm,id);
        assertEquals(404,assertThrows(vn.utbridora.auth.operations.OperationFailure.class,
            ()->preferenceOpportunity(studentAuth,id(11),id)).status);
    }
    @Test void opportunityPortRejectsDeletedDemandAndMissingActor() {
        String id=f.cooperation().cooperationId();
        cooperations.publish(as(2),id(11),id,key(),new CooperationService.Publication(
            Instant.now().minusSeconds(3600),Instant.now().minusSeconds(60),3L));
        jdbc.update("UPDATE demands SET soft_deleted_at=UTC_TIMESTAMP(6) WHERE id=?",f.cooperation().demandId());
        assertEquals(404,assertThrows(vn.utbridora.auth.operations.OperationFailure.class,
            ()->preferenceOpportunity(as(6),id(11),id)).status);
        assertEquals(401,assertThrows(vn.utbridora.auth.operations.OperationFailure.class,
            ()->new TransactionTemplate(transactions).execute(status->opportunityPort.readForPreference(null,id))).status);
    }
    @Test void publicationUsesApprovedCooperationIdentityWindowAndStudentTermScope() throws Exception {
        String id=f.cooperation().cooperationId(),publication="/school/cooperations/"+id+"/publication",detail="/opportunities/"+id;
        assertEquals(404,http(student,"GET",detail,null,null,null,true).statusCode());
        var window=new CooperationService.Publication(Instant.now().minusSeconds(60),Instant.now().plusSeconds(3600),3L);
        String body=JSON.writeValueAsString(window),key=key();
        assertEquals(404,http(hr,"PUT",publication,body,id(12),key,true).statusCode());
        var published=http(school,"PUT",publication,body,id(11),key,true);assertEquals(200,published.statusCode(),published.body());
        var publicationResult=JSON.readValue(published.body(),CooperationService.OpportunityView.class);
        assertEquals(id,publicationResult.opportunityId());assertEquals(input.title(),publicationResult.title());
        assertEquals(published.body(),http(school,"PUT",publication,body,id(11),key,true).body());
        var opportunity=http(student,"GET",detail,null,null,null,true);assertEquals(200,opportunity.statusCode(),opportunity.body());
        assertEquals(id,JSON.readTree(opportunity.body()).get("opportunityId").asString());
        assertEquals(404,http(hr,"GET",detail,null,null,null,true).statusCode());
        var listed=http(student,"GET","/opportunities?termId="+id(21)+"&size=1",null,null,null,true);assertEquals(200,listed.statusCode(),listed.body());
        assertEquals(1,JSON.readTree(listed.body()).get("totalElements").asInt());
        assertEquals(0,JSON.readTree(http(student,"GET","/opportunities?termId="+id(21)+"&majorCode=NO_SUCH_MAJOR",null,null,null,true).body()).get("totalElements").asInt());
        assertEquals(404,http(student,"GET","/opportunities?termId="+key(),null,null,null,true).statusCode());
        assertEquals(409,http(school,"PUT",publication,body,id(11),key(),true).statusCode());
        var invalid=new CooperationService.Publication(window.closedAt(),window.publishedAt(),4L);
        assertEquals(422,http(school,"PUT",publication,JSON.writeValueAsString(invalid),id(11),key(),true).statusCode());
        var future=new CooperationService.Publication(Instant.now().plusSeconds(60),Instant.now().plusSeconds(3600),4L);
        assertEquals(200,http(school,"PUT",publication,JSON.writeValueAsString(future),id(11),key(),true).statusCode());
        assertEquals(404,http(student,"GET",detail,null,null,null,true).statusCode());
        var closed=new CooperationService.Publication(Instant.now().minusSeconds(3600),Instant.now().minusSeconds(60),5L);
        assertEquals(200,http(school,"PUT",publication,JSON.writeValueAsString(closed),id(11),key(),true).statusCode());
        assertEquals(404,http(student,"GET",detail,null,null,null,true).statusCode());
        jdbc.update("UPDATE cooperations SET state='SUBMITTED' WHERE id=?",id);
        assertEquals(409,http(school,"PUT",publication,JSON.writeValueAsString(new CooperationService.Publication(window.publishedAt(),window.closedAt(),6L)),id(11),key(),true).statusCode());
    }
    @Test void portalOrganizationNamesAreLimitedToCurrentMemberships() throws Exception {
        var enterpriseReply=http(hr,"GET","/cooperation/organizations?organizationId="+id(11),null,id(11),null,false);
        assertEquals(200,enterpriseReply.statusCode(),enterpriseReply.body());
        var enterpriseRows=JSON.readTree(enterpriseReply.body());assertEquals(1,enterpriseRows.size());
        assertEquals(id(12),enterpriseRows.get(0).get("id").asString());
        assertEquals(jdbc.queryForObject("SELECT name FROM organizations WHERE id=?",String.class,id(12)),enterpriseRows.get(0).get("name").asString());
        assertFalse(enterpriseRows.get(0).has("status"));
        var schoolReply=http(school,"GET","/cooperation/organizations",null,null,null,false);
        assertEquals(200,schoolReply.statusCode(),schoolReply.body());
        var schoolRows=JSON.readTree(schoolReply.body());assertEquals(1,schoolRows.size());
        assertEquals(id(11),schoolRows.get(0).get("id").asString());
        assertEquals(jdbc.queryForObject("SELECT name FROM organizations WHERE id=?",String.class,id(11)),schoolRows.get(0).get("name").asString());
        assertEquals(0,JSON.readTree(http(student,"GET","/cooperation/organizations",null,null,null,false).body()).size());
        var anonymous=HttpClient.newHttpClient().send(HttpRequest.newBuilder(URI.create("http://localhost:"+port+"/api/v1/cooperation/organizations")).GET().build(),HttpResponse.BodyHandlers.ofString());
        assertEquals(401,anonymous.statusCode());
    }
    @Test void browserUsesRealSchoolStudentEnterpriseSharingAndPlacementHandoff() throws Exception {
        Assumptions.assumeTrue(Boolean.getBoolean("t5.week3.browser"),"Enable -Dt5.week3.browser=true for the real-browser workflow");
        boolean windows=System.getProperty("os.name").toLowerCase(Locale.ROOT).contains("win");
        var builder=windows?new ProcessBuilder("cmd.exe","/c","npm.cmd run test:e2e -- week3-runtime.spec.ts week3-integration-runtime.spec.ts"):new ProcessBuilder("npm","run","test:e2e","--","week3-runtime.spec.ts","week3-integration-runtime.spec.ts");
        builder.directory(new java.io.File("web-demo"));
        builder.environment().put("API_PROXY_TARGET","http://localhost:"+port);
        builder.environment().put("E2E_WEEK3","true");builder.environment().put("E2E_PASSWORD","Synthetic-week3-test-password-123");
        builder.environment().put("E2E_COOPERATION",f.cooperation().cooperationId());builder.environment().put("E2E_PROPOSAL",f.proposalId());
        builder.environment().put("E2E_REPORT_FILE","../target/week3-browser-results.xml");
        builder.redirectErrorStream(true).redirectOutput(new java.io.File("target/week3-browser.log"));
        var process=builder.start();
        if(!process.waitFor(240,java.util.concurrent.TimeUnit.SECONDS)) {process.descendants().forEach(child->child.destroyForcibly());process.destroyForcibly();fail("Browser timeout; see target/week3-browser.log");}
        assertEquals(0,process.exitValue(),"See target/week3-browser.log");
        assertEquals("CANCELLED",jdbc.queryForObject("SELECT state FROM placements WHERE proposal_item_id=?",String.class,f.proposalId()));
    }
    private static OperationFailure failure(int status,String code,org.junit.jupiter.api.function.Executable action) {
        var f=assertThrows(OperationFailure.class,action);assertEquals(status,f.status);assertEquals(code,f.code);return f;
    }

    @Test void activatedPlacementBecomesAvailableForHrAfterOutboxDelivery() {
        enterpriseAccepted();
        var pending = pending(Instant.now().minusSeconds(5));
        String placementId = pending.placementId();
        // Keep the automatic activation tick from racing the manual activation in this example.
        var transaction = new TransactionTemplate(transactions);
        transaction.setIsolationLevel(org.springframework.transaction.TransactionDefinition.ISOLATION_READ_COMMITTED);
        var activated = transaction.execute(status -> {
            var schoolActor = as(2);
            var approved = placements.approve(schoolActor, placementId, key(),
                new PlacementService.PlacementCommand(pending.version(), "QA-HANDOFF-APPROVE", "SCHOOL_APPROVED"));
            return placements.activate(schoolActor, placementId, key(),
                new PlacementService.PlacementCommand(approved.version(), "QA-HANDOFF-ACTIVATE", "SCHOOL_ACTIVATE"));
        });
        assertEquals("ACTIVE", activated.state());
        assertTrue(activated.effectiveAt().isBefore(activated.startDate()
            .atStartOfDay(java.time.ZoneId.of("Asia/Ho_Chi_Minh")).toInstant()));

        var hrRequest = new org.springframework.mock.web.MockHttpServletRequest();
        hrRequest.addHeader("X-Context-Assignment-Id", id(72));
        var request = new org.springframework.web.context.request.ServletRequestAttributes(hrRequest);
        org.springframework.web.context.request.RequestContextHolder.setRequestAttributes(request);
        try {
            var cohort = workspaceRuntime.createCohort(as(4), key(),
                new CreateCohort(UUID.fromString(id(21)), "HANDOFF-" + key(), "QA handoff"));
            var placementIds = List.of(UUID.fromString(placementId));
            long cohortVersion = cohort.version();
            boolean scheduledDelivery = Boolean.getBoolean("t5.week3.browser");
            if (!scheduledDelivery) {
                var waiting = placements.internshipLinkForSchool(as(2), id(11), placementId);
                assertEquals("WAITING_HANDOFF", waiting.state());
                assertNull(waiting.caseId());
                var earlyIntake = workspaceRuntime.intake(as(4), cohort.cohortId(), key(),
                    new BatchCases(cohortVersion, placementIds, null, null));
                assertEquals("PLACEMENT_UNAVAILABLE", earlyIntake.items().getFirst().reasonCode());
                cohortVersion = earlyIntake.version();
            }

            var manualWorker = new PlacementOutboxWorker(jdbc, consumer);
            org.awaitility.Awaitility.await().atMost(java.time.Duration.ofSeconds(30)).until(() -> {
                if (!scheduledDelivery) manualWorker.deliverPending();
                return jdbc.queryForObject("SELECT COUNT(*) FROM placement_outbox WHERE placement_id=? AND state='DONE'",
                    Integer.class, placementId) == 2;
            });
            var available = placements.internshipLinkForSchool(as(2), id(11), placementId);
            assertEquals("AVAILABLE", available.state());
            assertNotNull(available.caseId());
            assertEquals("IN_PROGRESS", jdbc.queryForObject(
                "SELECT state FROM internship_cases WHERE placement_id=?", String.class, placementId));
            var result = workspaceRuntime.intake(as(4), cohort.cohortId(), key(),
                new BatchCases(cohortVersion, placementIds, null, null));
            assertEquals("ADDED", result.items().getFirst().outcome());
            assertEquals(UUID.fromString(available.caseId()), result.items().getFirst().caseId());
        } finally {
            org.springframework.web.context.request.RequestContextHolder.resetRequestAttributes();
        }
    }

    @Test void intakeCandidateIdentityRechecksRealSharePolicyExpiryAndConsentWithoutRollbackPoisoning() throws Exception {
        String policyPath="/school/terms/"+id(21)+"/profile-sharing-policy";
        var fields=List.of("displayName","studentCode","majorCode","skills","projects");
        assertEquals(200,http(school,"PUT",policyPath,JSON.writeValueAsString(new SchoolSharingPolicyService.Update(0L,fields)),id(11),key(),true).statusCode());
        try {
            var invitation=proposals.invite(as(2),f.proposalId(),key(),new ProposalService.Invite(1L,null));
            proposals.decide(as(6),invitation.invitationId(),key(),new ProposalService.InvitationDecision("ACCEPT",1L,null,null));
            long lineage=jdbc.queryForObject("SELECT COALESCE(MAX(version),0) FROM student_consent_lineages WHERE student_user_id=? AND term_id=? AND recipient_org_id=?",Long.class,id(6),id(21),id(12));
            var consent=consents.grant(as(6),key(),new StudentConsentService.GrantConsent(invitation.invitationId(),"INTERNSHIP_SELECTION",fields,Instant.now().plusSeconds(3600),"demo-consent-v1",1L,lineage));
            var share=shares.grant(as(2),f.proposalId(),key(),new ProfileShareService.GrantProfileShare(f.proposalId(),consent.consentId(),consent.consentVersion(),3L,fields,consent.expiresAt()));
            var item=proposals.item(f.proposalId());proposals.enterpriseDecide(as(4),id(12),f.proposalId(),key(),new ProposalService.EnterpriseDecision(item.version(),"ACCEPT",null));
            var pending=pending(Instant.now().plusSeconds(3600));
            var approved=placements.approve(as(2),pending.placementId(),key(),new PlacementService.PlacementCommand(pending.version(),"SYNTHETIC_INTAKE_IDENTITY","SCHOOL_APPROVED"));deliver(approved.placementId());
            var request=new org.springframework.mock.web.MockHttpServletRequest();request.addHeader("X-Context-Assignment-Id",id(72));
            org.springframework.web.context.request.RequestContextHolder.setRequestAttributes(new org.springframework.web.context.request.ServletRequestAttributes(request));
            try {
                var cohort=workspaceRuntime.createCohort(as(4),key(),new vn.utbridora.auth.modules.internship.api.CohortGroupDtos.CreateCohort(UUID.fromString(id(21)),"IDENTITY-"+key(),"Synthetic identity intake"));
                var c=cohort.cohortId();
                java.util.function.Supplier<vn.utbridora.auth.modules.internship.infrastructure.PlacementCandidateService.Candidate> read=()->intakeCandidates.list(as(4),c,0,100).content().stream().filter(row->row.placementId().equals(approved.placementId())).findFirst().orElseThrow();
                var visible=read.get();assertTrue(visible.selectable());assertEquals(List.of("displayName","studentCode"),visible.allowedIdentityFields());
                assertEquals(jdbc.queryForObject("SELECT full_name FROM student_rosters WHERE user_id=? AND school_org_id=?",String.class,id(6),id(11)),visible.displayName());
                assertEquals(jdbc.queryForObject("SELECT student_code FROM student_rosters WHERE user_id=?",String.class,id(6)),visible.studentCode());
                String original=jdbc.queryForObject("SELECT data_json FROM profile_shares WHERE id=?",String.class,share.shareId());
                try {
                    jdbc.update("UPDATE profile_shares SET data_json=JSON_SET(data_json,'$.expiresAt',?) WHERE id=?",Instant.now().minusSeconds(1).toString(),share.shareId());
                    var expired=read.get();assertTrue(expired.selectable());assertTrue(expired.allowedIdentityFields().isEmpty());assertNull(expired.displayName());assertNull(expired.studentCode());
                } finally {jdbc.update("UPDATE profile_shares SET data_json=? WHERE id=?",original,share.shareId());}
                assertEquals(200,http(school,"PUT",policyPath,JSON.writeValueAsString(new SchoolSharingPolicyService.Update(1L,List.of("studentCode"))),id(11),key(),true).statusCode());
                var codeOnly=read.get();assertEquals(List.of("studentCode"),codeOnly.allowedIdentityFields());assertNull(codeOnly.displayName());assertEquals(visible.studentCode(),codeOnly.studentCode());
                assertEquals(200,http(school,"PUT",policyPath,JSON.writeValueAsString(new SchoolSharingPolicyService.Update(2L,List.of("displayName"))),id(11),key(),true).statusCode());
                var partial=read.get();assertEquals(List.of("displayName"),partial.allowedIdentityFields());assertNotNull(partial.displayName());assertNull(partial.studentCode());
                consents.revoke(as(6),consent.consentId(),key(),new StudentConsentService.Revoke(consent.lineageVersion(),"STUDENT_REVOKED"));
                var revoked=read.get();assertTrue(revoked.allowedIdentityFields().isEmpty());assertNull(revoked.displayName());assertNull(revoked.studentCode());
                assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM internship_cohort_cases WHERE cohort_id=?",Integer.class,c.toString()));
            } finally {org.springframework.web.context.request.RequestContextHolder.resetRequestAttributes();}
        } finally {jdbc.update("DELETE FROM school_sharing_policies WHERE school_org_id=? AND term_id=?",id(11),id(21));}
    }
    @Test void approvedPlacementAndCooperationRemainReadableAfterConsentRevocation() throws Exception {
        var shared=enterpriseAccepted();
        var created=pending(Instant.now().plusSeconds(3600));
        var approved=placements.approve(as(2),created.placementId(),key(),new PlacementService.PlacementCommand(created.version(),"DEMO-REVOKE-READ","SCHOOL_APPROVED"));
        consents.revoke(as(6),shared.consent().consentId(),key(),new StudentConsentService.Revoke(shared.consent().lineageVersion(),"STUDENT_REVOKED"));
        var detail=http(school,"GET","/school/cooperations/"+f.cooperation().cooperationId(),null,id(11),null,true);
        assertEquals(200,detail.statusCode(),detail.body());
        var listed=http(school,"GET","/school/placements?cooperationId="+f.cooperation().cooperationId(),null,id(11),null,true);
        assertEquals(200,listed.statusCode(),listed.body());
        assertTrue(listed.body().contains(approved.placementId()));
        assertEquals("APPROVED",currentPlacement(approved.placementId()).state());
        assertHidden();
    }
    @Test void parallelCooperationListsAndDetailsKeepCurrentScopeWithoutReadDeadlocks() throws Exception {
        var auth=as(2);
        String detailId=f.cooperation().cooperationId();
        // A newer row makes list readers visit it before the detail target, matching the UI's
        // list plus Promise.all(detail) requests rather than serializing on a single first row.
        var newer=demands.create(as(4),id(12),key(),input);
        cooperations.submitWithCooperation(as(4),id(12),key(),new CooperationService.Submit(newer.demandId(),newer.version()));
        var gate=new java.util.concurrent.CountDownLatch(1);
        try(var pool=java.util.concurrent.Executors.newFixedThreadPool(20)) {
            var futures=new ArrayList<java.util.concurrent.Future<?>>();
            for(int i=0;i<20;i++) {
                boolean list=i%2==0;
                futures.add(pool.submit(()->{
                    gate.await();SecurityContextHolder.getContext().setAuthentication(auth);
                    try {
                        if(list) assertTrue(cooperations.list(auth,id(11),true,id(21),null,0,25).totalElements()>0);
                        else assertEquals(detailId,cooperations.reviewDetail(auth,id(11),detailId,true).cooperation().cooperationId());
                        return null;
                    } finally {SecurityContextHolder.clearContext();}
                }));
            }
            gate.countDown();
            for(var future:futures) future.get(30,java.util.concurrent.TimeUnit.SECONDS);
        }
        assertEquals(404,assertThrows(OperationFailure.class,()->cooperations.reviewDetail(as(4),id(11),detailId,true)).status);
    }
    private PlacementService.PlacementView currentPlacement(String id) {return new TransactionTemplate(transactions).execute(status->placements.readPlacement(id));}
    private long eligibilityVersion() {return jdbc.queryForObject("SELECT version FROM student_term_eligibilities WHERE user_id=? AND term_id=?",Long.class,id(6),id(21));}
    private PlacementService.PlacementView pending(Instant effective) {
        var item=proposals.item(f.proposalId());
        return placements.create(as(2),id(11),key(),new PlacementService.CreatePlacement(item.proposalItemId(),item.version(),eligibilityVersion(),effective.toString(),input.required().dateRange().startDate().toString(),input.required().dateRange().endDate().toString()));
    }
    private Shared enterpriseAccepted() {
        var shared=share();var item=proposals.item(f.proposalId());
        proposals.enterpriseDecide(as(4),id(12),f.proposalId(),key(),new ProposalService.EnterpriseDecision(item.version(),"ACCEPT",null));return shared;
    }
    @Test void notificationsFollowRealInvitationSharingAndPlacementLifecycleWithoutDuplicateMail(){
        enterpriseAccepted();for(int i=0;i<30&&notificationProjection.project()>0;i++){}
        assertTrue(jdbc.queryForObject("SELECT COUNT(*) FROM notification_center_items WHERE recipient_id=? AND resource_type='PROPOSAL' AND resource_id=?",Integer.class,id(6),f.proposalId())>=2);
        var p=pending(Instant.now().plusSeconds(3600));notificationProjection.project();
        assertTrue(jdbc.queryForObject("SELECT COUNT(*) FROM notification_center_items WHERE recipient_id=? AND resource_type='PLACEMENT' AND resource_id=?",Integer.class,id(6),p.placementId())>0);
        var approved=placements.approve(as(2),p.placementId(),key(),new PlacementService.PlacementCommand(p.version(),"SYNTHETIC-NOTIFICATION-APPROVAL","SCHOOL_APPROVED"));notificationProjection.project();
        placements.cancel(as(2),p.placementId(),key(),new PlacementService.PlacementCommand(approved.version(),"SYNTHETIC-NOTIFICATION-CANCEL","TEST_CANCEL"));notificationProjection.project();
        assertEquals(3,jdbc.queryForObject("SELECT COUNT(*) FROM notification_center_items WHERE recipient_id=? AND resource_type='PLACEMENT' AND resource_id=?",Integer.class,id(6),p.placementId()));
        long before=jdbc.queryForObject("SELECT COUNT(*) FROM notification_center_mail",Long.class);notificationProjection.project();assertEquals(before,jdbc.queryForObject("SELECT COUNT(*) FROM notification_center_mail",Long.class));
        assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM notification_center_items WHERE recipient_id=? AND resource_id=?",Integer.class,id(7),p.placementId()));
    }
    private void deliver(String placement) {
        for(var row:jdbc.queryForList("SELECT payload_json,delivery_operation_id FROM placement_outbox WHERE placement_id=? ORDER BY aggregate_version DESC",placement)) {
            var event=JSON.readValue((String)row.get("payload_json"),vn.utbridora.auth.contracts.placement.PlacementLifecycleEvent.class);
            var result=consumer.consume(new vn.utbridora.auth.contracts.placement.TrustedEventContext("T5",(String)row.get("delivery_operation_id"),event.traceId()),event);
            assertTrue(result.outcome().startsWith("ACK_"),result.toString());
        }
    }
    @Autowired vn.utbridora.auth.modules.internship.integration.PlacementLifecycleConsumer consumer;

    @Test void preferencesUseRealT5PublicationWithHistoryReplayAndIndependentDecisions() throws Exception {
        var c=f.cooperation();String opportunity=c.cooperationId();
        cooperations.publish(as(2),id(11),opportunity,key(),new CooperationService.Publication(Instant.now().minusSeconds(60),Instant.now().plusSeconds(3600),c.version()));
        var request=new StudentPreferenceService.SubmitPreference("SUBMIT",opportunity,null,0);String operation=key();
        var submitted=preferences.submit(as(6),operation,request);
        assertEquals(opportunity,submitted.opportunityId());assertEquals(submitted,preferences.submit(as(6),operation,request));
        failure(409,"IDEMPOTENCY_KEY_REUSED",()->preferences.submit(as(6),operation,new StudentPreferenceService.SubmitPreference("SUBMIT",opportunity,"changed",0)));
        assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM internship_invitations WHERE proposal_item_id=?",Integer.class,f.proposalId()));
        var reviewed=preferences.review(as(2),key(),submitted.preferenceId(),new StudentPreferenceService.ReviewPreference(submitted.version(),"SCHOOL_REVIEWED"));
        failure(409,"PREFERENCE_REVIEWED",()->preferences.withdraw(as(6),key(),new StudentPreferenceService.WithdrawPreference("WITHDRAW",submitted.preferenceId(),reviewed.version(),"STUDENT_WITHDREW")));
        var second=preferences.submit(as(6),key(),new StudentPreferenceService.SubmitPreference("SUBMIT",opportunity,"second intent",1));
        assertEquals(2,second.intentVersion());assertEquals(3,jdbc.queryForObject("SELECT COUNT(*) FROM student_preference_history WHERE preference_id=?",Integer.class,submitted.preferenceId()));
        assertEquals("REVIEWED",JSON.readTree(jdbc.queryForObject("SELECT snapshot_json FROM student_preference_history WHERE preference_id=? AND version=?",String.class,reviewed.preferenceId(),reviewed.version())).get("status").asString());
        var closed=cooperations.publication(as(2),id(11),opportunity);
        cooperations.publish(as(2),id(11),opportunity,key(),new CooperationService.Publication(Instant.now().minusSeconds(3600),Instant.now().minusSeconds(1),closed.version()));
        failure(409,"OPPORTUNITY_CLOSED",()->preferences.submit(as(6),key(),new StudentPreferenceService.SubmitPreference("SUBMIT",opportunity,null,2)));
        assertEquals(404,http(hr,"POST","/school/preferences/"+submitted.preferenceId()+"/review","{\"expectedVersion\":"+second.version()+",\"reasonCode\":\"SCHOOL_REVIEWED\"}",id(12),key(),true).statusCode());
    }

    @Test void placementSearchFiltersBeforePagingAcrossBothRouteStyles() throws Exception {
        enterpriseAccepted();var p=pending(Instant.now().plusSeconds(3600));String second=key();
        jdbc.update("INSERT INTO placements(id,student_user_id,school_org_id,enterprise_org_id,term_id,demand_id,cooperation_id,proposal_item_id,state,version,effective_at,start_date,end_date) SELECT ?,?,school_org_id,enterprise_org_id,term_id,demand_id,cooperation_id,?,'PENDING_APPROVAL',1,effective_at,start_date,end_date FROM placements WHERE id=?",second,id(7),key(),p.placementId());
        try {
            for(String side:List.of("school","enterprise")) {
                var session=side.equals("school")?school:hr;String org=side.equals("school")?id(11):id(12);
                for(String route:List.of("/"+side+"/placements","/"+side+"/"+org+"/placements")) {
                    String path=route+"?demandId="+p.demandId()+"&schoolOrgId="+id(11)+"&size=1";
                    var first=http(session,"GET",path,null,org,null,false);assertEquals(200,first.statusCode(),first.body());
                    assertEquals(2,JSON.readTree(first.body()).get("totalElements").asInt());
                    var next=http(session,"GET",path+"&page=1",null,org,null,false);assertEquals(200,next.statusCode(),next.body());
                    assertNotEquals(JSON.readTree(first.body()).get("content").get(0).get("placementId").asString(),JSON.readTree(next.body()).get("content").get(0).get("placementId").asString());
                    for(String query:List.of(second,id(7))) {
                        var found=http(session,"GET",path+"&q="+query,null,org,null,false);assertEquals(200,found.statusCode(),found.body());
                        var rows=JSON.readTree(found.body());assertEquals(1,rows.get("totalElements").asInt());assertEquals(second,rows.get("content").get(0).get("placementId").asString());
                    }
                    var literal=http(session,"GET",path+"&q=%25",null,org,null,false);assertEquals(200,literal.statusCode(),literal.body());assertEquals(0,JSON.readTree(literal.body()).get("totalElements").asInt());
                    assertEquals(404,http(session,"GET",route+"?schoolOrgId="+key(),null,org,null,false).statusCode());
                }
            }
        } finally {jdbc.update("DELETE FROM placements WHERE id=?",second);}
    }

    @Test void placementProgressSeparatesReservationConsentPendingAndApproval() throws Exception {
        String demand=f.cooperation().demandId();var reserved=progress(demand,"WAITING");
        assertEquals(1,reserved.totals().reservations());assertEquals(0,reserved.totals().pendingCreation());assertEquals(input.quantity(),reserved.totals().target());
        assertPlacementSummary(demand,input.quantity(),0,0,input.quantity());
        var shared=enterpriseAccepted();var accepted=progress(demand,"WAITING");assertEquals(1,accepted.totals().enterpriseAccepted());assertEquals(1,accepted.totals().pendingCreation());
        assertPlacementSummary(demand,input.quantity(),0,1,input.quantity());
        consents.revoke(as(6),shared.consent().consentId(),key(),new StudentConsentService.Revoke(shared.consent().lineageVersion(),"STUDENT_REVOKED"));
        assertEquals(0,progress(demand,"WAITING").totals().pendingCreation());
        assertPlacementSummary(demand,input.quantity(),0,0,input.quantity());
        jdbc.update("UPDATE proposal_items SET reservation_until=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 SECOND) WHERE id=?",f.proposalId());
        var shortResult=progress(demand,"SHORT");assertEquals(0,shortResult.totals().reservations());assertEquals(input.quantity(),shortResult.totals().remaining());
    }

    @Test void placementProgressIncludesNoCooperationAndRejectedWithoutInflatingApprovedTargets() throws Exception {
        var draft=demands.create(as(4),id(12),key(),input);
        var empty=progress(draft.demandId(),"NO_COOP");assertEquals(0,empty.totals().target());assertNull(empty.content().getFirst().cooperationId());
        var submitted=cooperations.submitWithCooperation(as(4),id(12),key(),new CooperationService.Submit(draft.demandId(),draft.version()));
        cooperations.decide(as(2),id(11),submitted.cooperation().cooperationId(),key(),new CooperationService.Decision(2L,"REJECT","NEEDS_REVISION","WEEK4-REJECT",List.of()));
        var rejected=progress(draft.demandId(),"REJECTED");assertEquals(0,rejected.totals().target());assertEquals("REJECTED",rejected.content().getFirst().cooperationState());
        for(String side:List.of("school","enterprise")) {
            var session=side.equals("school")?school:hr;String org=side.equals("school")?id(11):id(12);
            var first=http(session,"GET","/"+side+"/placements/progress?size=1",null,org,null,false);
            assertEquals(200,first.statusCode(),first.body());var page=JSON.readTree(first.body());
            assertTrue(page.get("totalElements").asLong()>page.get("content").size());assertTrue(page.get("totals").get("target").asInt()>=input.quantity());
            if(side.equals("enterprise")) assertEnterpriseProgressPrivacy(first.body());
            var second=http(session,"GET","/"+side+"/placements/progress?size=1&page=1",null,org,null,false);
            assertEquals(page.get("totals"),JSON.readTree(second.body()).get("totals"));
            if(side.equals("enterprise")) assertEnterpriseProgressPrivacy(second.body());
            assertEquals(400,http(session,"GET","/"+side+"/placements/progress?status=ACTIVE",null,org,null,false).statusCode());
            assertEquals(404,http(session,"GET","/"+side+"/placements/progress?schoolOrgId="+key(),null,org,null,false).statusCode());
        }
        assertEquals(403,http(student,"GET","/enterprise/placements/progress",null,id(12),null,false).statusCode());
    }
    @org.junit.jupiter.params.ParameterizedTest
    @org.junit.jupiter.params.provider.ValueSource(strings={"revoke","expiry","policy","share-expiry","share-revoke","reservation-expiry"})
    void placementPendingCreationRechecksConsentShareAndExpiryOnEveryRead(String cause) throws Exception {
        var shared=enterpriseAccepted();String demand=f.cooperation().demandId();
        assertPlacementSummary(demand,input.quantity(),0,1,input.quantity());
        try {
            switch(cause) {
                case "share-expiry" -> jdbc.update("UPDATE profile_shares SET data_json=JSON_SET(data_json,'$.expiresAt',?) WHERE id=?",Instant.now().minusSeconds(1).toString(),shared.share().shareId());
                case "share-revoke" -> jdbc.update("UPDATE profile_shares SET data_json=JSON_SET(data_json,'$.revokedAt',?) WHERE id=?",Instant.now().toString(),shared.share().shareId());
                case "reservation-expiry" -> jdbc.update("UPDATE proposal_items SET reservation_until=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 SECOND) WHERE id=?",f.proposalId());
                default -> t211LoseAccess(cause,shared);
            }
            assertPlacementSummary(demand,input.quantity(),0,0,input.quantity());
        } finally {t211RestoreAccessFixture(cause);}
    }

    @Test void placementProgressCountsFullDistinctPlacementsWithoutReadingStudentProfiles() throws Exception {
        var inserted=new ArrayList<String>();
        try {
            for(int n=0;n<input.quantity();n++) {
                String placement=key();inserted.add(placement);
                jdbc.update("INSERT INTO placements(id,student_user_id,school_org_id,enterprise_org_id,term_id,demand_id,cooperation_id,proposal_item_id,state,version,effective_at,start_date,end_date,approved_at,completed_at) VALUES(?,?,?,?,?,?,?,?,'COMPLETED',4,UTC_TIMESTAMP(6),'2026-01-01','2028-01-01',UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))",placement,id(6),id(11),id(12),id(21),f.cooperation().demandId(),f.cooperation().cooperationId(),key());
            }
            var full=progress(f.cooperation().demandId(),"FULL");assertEquals(input.quantity(),full.totals().placed());assertEquals(0,full.totals().remaining());
        } finally {for(String placement:inserted) jdbc.update("DELETE FROM placements WHERE id=?",placement);}
    }

    private PlacementService.ProgressPage<PlacementService.SchoolProgressCounters> progress(String demand,String status) throws Exception {
        PlacementService.ProgressPage<PlacementService.SchoolProgressCounters> result=null;
        for(String side:List.of("school","enterprise")) {
            var session=side.equals("school")?school:hr;String org=side.equals("school")?id(11):id(12);
            var reply=http(session,"GET","/"+side+"/placements/progress?demandId="+demand+"&status="+status,null,org,null,false);
            assertEquals(200,reply.statusCode(),reply.body());var page=JSON.readTree(reply.body());
            assertEquals(1,page.get("totalElements").asInt());assertEquals(status,page.get("content").get(0).get("status").asText());assertFalse(reply.body().contains("studentUserId"));
            if(side.equals("school")) result=JSON.readValue(reply.body(),new tools.jackson.core.type.TypeReference<PlacementService.ProgressPage<PlacementService.SchoolProgressCounters>>() {});
            else {
                assertEnterpriseProgressPrivacy(reply.body());
                var schoolTotals=JSON.valueToTree(result.totals());
                for(String field:List.of("target","placed","pending","remaining")) assertEquals(schoolTotals.get(field),page.get("totals").get(field));
            }
        }
        return result;
    }

    private void assertEnterpriseProgressPrivacy(String body) throws Exception {
        var page=JSON.readTree(body);var fields=Set.of("target","placed","pending","remaining");
        assertEquals(fields,new HashSet<>(page.get("totals").propertyNames()));
        for(var row:page.get("content")) assertEquals(fields,new HashSet<>(row.get("counters").propertyNames()));
        for(String internal:List.of("reservations","declined","enterpriseAccepted","openForNomination","pendingCreation","pendingApproval"))
            assertFalse(body.contains("\""+internal+"\""),body);
    }

    @Test void placementReadFiltersAndSummaryFollowApprovalAndCancellation() throws Exception {
        String demand=f.cooperation().demandId(),coop=f.cooperation().cooperationId();int target=input.quantity();
        assertPlacementSummary(demand,target,0,0,target);
        enterpriseAccepted();assertPlacementSummary(demand,target,0,1,target);
        var p=pending(Instant.now().plusSeconds(3600));
        assertPlacementSummary(demand,target,0,0,target);
        for(String side:List.of("school","enterprise")) {
            var session=side.equals("school")?school:hr;String org=side.equals("school")?id(11):id(12);
            for(String base:List.of("/"+side+"/placements","/"+side+"/"+org+"/placements")) {
                for(String filter:List.of("demandId="+demand,"cooperationId="+coop,
                    "demandId="+demand+"&cooperationId="+coop+"&termId="+id(21)+"&state=PENDING_APPROVAL")) {
                    var reply=http(session,"GET",base+"?"+filter+"&page=0&size=1",null,org,null,false);
                    assertEquals(200,reply.statusCode(),reply.body());var page=JSON.readTree(reply.body());
                    assertEquals(1,page.get("totalElements").asInt());assertEquals(p.placementId(),page.get("content").get(0).get("placementId").asString());
                }
                var empty=http(session,"GET",base+"?demandId="+demand+"&state=APPROVED",null,org,null,false);
                assertEquals(200,empty.statusCode(),empty.body());assertEquals(0,JSON.readTree(empty.body()).get("totalElements").asInt());
            }
        }
        var approved=placements.approve(as(2),p.placementId(),key(),new PlacementService.PlacementCommand(p.version(),"WEEK4-APPROVE","SCHOOL_APPROVED"));
        assertPlacementSummary(demand,target,1,0,target-1);
        placements.cancel(as(2),p.placementId(),key(),new PlacementService.PlacementCommand(approved.version(),"WEEK4-CANCEL","SCHOOL_CANCELLED"));
        assertPlacementSummary(demand,target,0,0,target);
    }

    @Test void placementSummaryUsesApprovedSnapshotAndCountsWithoutProposalBacklink() throws Exception {
        enterpriseAccepted();var p=pending(Instant.now().plusSeconds(3600));
        placements.approve(as(2),p.placementId(),key(),new PlacementService.PlacementCommand(p.version(),"WEEK4-SNAPSHOT","SCHOOL_APPROVED"));
        String original=jdbc.queryForObject("SELECT data_json FROM demands WHERE id=?",String.class,p.demandId());
        try {
            jdbc.update("UPDATE demands SET data_json=JSON_SET(data_json,'$.quantity',?) WHERE id=?",input.quantity()+50,p.demandId());
            jdbc.update("UPDATE proposal_items SET placement_id=NULL WHERE id=?",f.proposalId());
            assertPlacementSummary(p.demandId(),input.quantity(),1,0,input.quantity()-1);
        } finally {
            jdbc.update("UPDATE demands SET data_json=? WHERE id=?",original,p.demandId());
            jdbc.update("UPDATE proposal_items SET placement_id=? WHERE id=?",p.placementId(),f.proposalId());
        }
        var draft=demands.create(as(4),id(12),key(),input);
        assertPlacementSummary(draft.demandId(),0,0,0,0);
    }

    @Test void placementSummaryExcludesExpiredCandidatesAndExistingPendingPlacements() throws Exception {
        var reservation=jdbc.queryForObject("SELECT reservation_until FROM proposal_items WHERE id=?",java.time.LocalDateTime.class,f.proposalId());
        jdbc.update("UPDATE proposal_items SET reservation_until=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 SECOND) WHERE id=?",f.proposalId());
        assertPlacementSummary(f.cooperation().demandId(),input.quantity(),0,0,input.quantity());
        jdbc.update("UPDATE proposal_items SET reservation_until=? WHERE id=?",reservation,f.proposalId());
        enterpriseAccepted();var p=pending(Instant.now().plusSeconds(3600));
        jdbc.update("UPDATE proposal_items SET reservation_until=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 SECOND) WHERE id=?",f.proposalId());
        assertPlacementSummary(p.demandId(),input.quantity(),0,0,input.quantity());
    }

    @Test void placementReadReferencesRejectForeignMissingDeletedAndMalformedFilters() throws Exception {
        String foreignSchool=key(),foreignEnterprise=key(),foreignTerm=key();var copies=new ArrayList<String[]>();
        jdbc.update("INSERT INTO organizations(id,name,type,status,created_at) VALUES(?,'Other school','UNIVERSITY','VERIFIED',UTC_TIMESTAMP(6)),(?,'Other enterprise','ENTERPRISE','VERIFIED',UTC_TIMESTAMP(6))",foreignSchool,foreignEnterprise);
        jdbc.update("INSERT INTO terms(id,school_org_id,term_code,start_date,end_date,status,version,created_at,updated_at) SELECT ?,?,?,start_date,end_date,'ACTIVE',1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6) FROM terms WHERE id=?",foreignTerm,foreignSchool,"WEEK4-"+foreignTerm,id(21));
        try {
            copies.add(copyPlacementReadDemand(foreignSchool,id(12),foreignTerm));
            copies.add(copyPlacementReadDemand(id(11),foreignEnterprise,id(21)));
            for(int n=0;n<2;n++) {
                String side=n==0?"school":"enterprise",org=n==0?id(11):id(12);var session=n==0?school:hr;
                for(String base:List.of("/"+side+"/placements","/"+side+"/"+org+"/placements")) {
                    for(String filter:List.of("demandId="+copies.get(n)[0],"cooperationId="+copies.get(n)[1],"demandId="+key(),"cooperationId="+key())) {
                        var denied=http(session,"GET",base+"?"+filter,null,org,null,false);
                        assertEquals(404,denied.statusCode(),denied.body());assertFalse(denied.body().contains("studentUserId"));
                    }
                    for(String field:List.of("demandId","cooperationId","termId"))
                        assertEquals(400,http(session,"GET",base+"?"+field+"=invalid",null,org,null,false).statusCode());
                    assertEquals(404,http(session,"GET",base+"/summary?demandId="+copies.get(n)[0],null,org,null,false).statusCode());
                }
                for(String filter:List.of("demandId="+copies.get(n)[0],"cooperationId="+copies.get(n)[1])) {
                    var denied=http(session,"GET","/"+side+"/placements/progress?"+filter,null,org,null,false);
                    assertEquals(404,denied.statusCode(),denied.body());assertFalse(denied.body().contains("totals"));
                }
            }
            jdbc.update("UPDATE demands SET soft_deleted_at=UTC_TIMESTAMP(6) WHERE id=?",f.cooperation().demandId());
            try {
                for(String side:List.of("school","enterprise")) {
                    var session=side.equals("school")?school:hr;String org=side.equals("school")?id(11):id(12);
                    for(String path:List.of("?demandId=","/summary?demandId="))
                        assertEquals(404,http(session,"GET","/"+side+"/placements"+path+f.cooperation().demandId(),null,org,null,false).statusCode());
                }
            } finally {jdbc.update("UPDATE demands SET soft_deleted_at=NULL WHERE id=?",f.cooperation().demandId());}
            assertEquals(403,http(student,"GET","/enterprise/placements?demandId="+f.cooperation().demandId(),null,id(12),null,false).statusCode());
        } finally {
            for(var copy:copies) {jdbc.update("DELETE FROM cooperations WHERE id=?",copy[1]);jdbc.update("DELETE FROM demands WHERE id=?",copy[0]);}
            jdbc.update("DELETE FROM terms WHERE id=?",foreignTerm);jdbc.update("DELETE FROM organizations WHERE id IN (?,?)",foreignSchool,foreignEnterprise);
        }
    }

    @Test void placementReadsSupportReadOnlyDelegationWithoutGrantingMutations() throws Exception {
        enterpriseAccepted();var p=pending(Instant.now().plusSeconds(3600));
        var grants=jdbc.queryForList("SELECT id FROM school_delegations WHERE user_id=? AND school_org_id=? AND term_id=?",String.class,id(2),id(11),id(21));
        var original=jdbc.queryForList("SELECT p.assignment_id,p.permission_code FROM school_delegation_permissions p JOIN school_delegations d ON d.id=p.assignment_id WHERE d.user_id=? AND d.school_org_id=? AND d.term_id=? AND p.permission_code IN ('placement:school:write','t3:workspace:read')",id(2),id(11),id(21));
        try {
            for(String grant:grants) {
                jdbc.update("DELETE FROM school_delegation_permissions WHERE assignment_id=? AND permission_code IN ('placement:school:write','t3:workspace:read')",grant);
                jdbc.update("INSERT INTO school_delegation_permissions VALUES(?,'t3:workspace:read')",grant);
            }
            assertPlacementSummary(p.demandId(),input.quantity(),0,0,input.quantity());
            assertEquals(1,placements.listForSchool(as(2),id(11),null,p.demandId(),null,null,0,25).totalElements());
            assertEquals(1,placements.listForSchool(as(2),id(11),null,null,p.cooperationId(),null,0,25).totalElements());
            assertEquals(200,http(school,"GET","/school/placements/progress?demandId="+p.demandId(),null,id(11),null,false).statusCode());
            assertEquals(200,http(school,"GET","/school/placements/"+p.placementId()+"/internship-link",null,id(11),null,false).statusCode());
            failure(404,"RESOURCE_NOT_FOUND",()->placements.approve(as(2),p.placementId(),key(),new PlacementService.PlacementCommand(1L,"WEEK4-READ-ONLY","SCHOOL_APPROVED")));
            for(String grant:grants) jdbc.update("DELETE FROM school_delegation_permissions WHERE assignment_id=? AND permission_code='t3:workspace:read'",grant);
            failure(404,"RESOURCE_NOT_FOUND",()->placements.summaryForSchool(as(2),id(11),p.demandId()));
            failure(404,"RESOURCE_NOT_FOUND",()->placements.listForSchool(as(2),id(11),null,p.demandId(),null,null,0,25));
            failure(404,"RESOURCE_NOT_FOUND",()->placements.internshipLinkForSchool(as(2),id(11),p.placementId()));
            assertEquals(404,http(school,"GET","/school/placements/progress?demandId="+p.demandId(),null,id(11),null,false).statusCode());
        } finally {
            for(String grant:grants) jdbc.update("DELETE FROM school_delegation_permissions WHERE assignment_id=? AND permission_code IN ('placement:school:write','t3:workspace:read')",grant);
            for(var row:original) jdbc.update("INSERT INTO school_delegation_permissions VALUES(?,?)",row.get("assignment_id"),row.get("permission_code"));
        }
    }

    private void assertPlacementSummary(String demand,int target,int placed,int pending,int remaining) throws Exception {
        for(String side:List.of("school","enterprise")) {
            var session=side.equals("school")?school:hr;String org=side.equals("school")?id(11):id(12);
            var reply=http(session,"GET","/"+side+"/placements/summary?demandId="+demand,null,org,null,false);
            assertEquals(200,reply.statusCode(),reply.body());var value=JSON.readValue(reply.body(),PlacementService.PlacementSummary.class);
            assertEquals(demand,value.demandId());assertEquals(target,value.target());assertEquals(placed,value.placed());assertEquals(pending,value.pending());assertEquals(remaining,value.remaining());
            if(side.equals("enterprise")) assertEquals(Set.of("demandId","cooperationId","target","placed","pending","remaining"),new HashSet<>(JSON.readTree(reply.body()).propertyNames()));
        }
    }
    private String[] copyPlacementReadDemand(String schoolOrg,String enterpriseOrg,String term) {
        String demand=key(),coop=key();
        jdbc.update("INSERT INTO demands(id,enterprise_org_id,school_org_id,term_id,state,validation_state,version,criteria_version,criteria_hash,data_json,created_at,updated_at) SELECT ?,?,?,?,'READY',validation_state,version,criteria_version,criteria_hash,JSON_SET(data_json,'$.schoolOrgId',?,'$.termId',?),UTC_TIMESTAMP(6),UTC_TIMESTAMP(6) FROM demands WHERE id=?",demand,enterpriseOrg,schoolOrg,term,schoolOrg,term,f.cooperation().demandId());
        jdbc.update("INSERT INTO cooperations(id,demand_id,school_org_id,enterprise_org_id,term_id,state,created_at) VALUES(?,?,?,?,?,'APPROVED',UTC_TIMESTAMP(6))",coop,demand,schoolOrg,enterpriseOrg,term);
        return new String[]{demand,coop};
    }

    @Test void placementsRecheckEligibilitySnapshotsAndRollbackAuditBeforePublishing() throws Exception {
        enterpriseAccepted();var item=proposals.item(f.proposalId());Instant effective=Instant.now().plusSeconds(3600);
        var request=new PlacementService.CreatePlacement(item.proposalItemId(),item.version(),eligibilityVersion(),effective.toString(),input.required().dateRange().startDate().toString(),input.required().dateRange().endDate().toString());
        String operation=key();
        String prior=jdbc.queryForList("SELECT DISTINCT resource_id FROM audit_logs WHERE action='PLACEMENT_CREATED'",String.class).stream().map(value->"'"+UUID.fromString(value)+"'").collect(java.util.stream.Collectors.joining(","));
        if(prior.isEmpty()) prior="'"+UUID.randomUUID()+"'";
        jdbc.execute("ALTER TABLE audit_logs ADD CONSTRAINT placement_create_fault CHECK(action<>'PLACEMENT_CREATED' OR resource_id IN ("+prior+"))");
        try {failure(500,"AUDIT_WRITE_FAILED",()->placements.create(as(2),id(11),operation,request));}
        finally {jdbc.execute("ALTER TABLE audit_logs DROP CHECK placement_create_fault");}
        assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM placements WHERE proposal_item_id=?",Integer.class,item.proposalItemId()));
        assertEquals("ENTERPRISE_ACCEPTED",proposals.item(item.proposalItemId()).state());
        var p=placements.create(as(2),id(11),operation,request);assertEquals(p,placements.create(as(2),id(11),operation,request));
        assertEquals("PENDING_APPROVAL",p.state());assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM placement_outbox WHERE placement_id=?",Integer.class,p.placementId()));
        var approve=new PlacementService.PlacementCommand(p.version(),"DEMO-INTEGRATION","SCHOOL_APPROVED");
        eligibility.decide(as(2),key(),new StudentEligibilityService.EligibilityDecision(id(6),id(21),eligibilityVersion(),false,"REVIEW_REQUIRED","DEMO-REVOKE"));
        failure(422,"SCHOOL_APPROVAL_REQUIRED",()->placements.approve(as(2),p.placementId(),key(),approve));
        eligibility.decide(as(2),key(),new StudentEligibilityService.EligibilityDecision(id(6),id(21),eligibilityVersion(),true,"SCHOOL_ELIGIBLE","DEMO-RESTORE"));
        var original=profiles.read(as(6),id(21));var data=original.profile();
        var custom=data.customSkills().stream().map(v->new StudentProfileDtos.CustomSkillInput(v.customSkillId(),v.name(),v.categoryCode(),v.level(),v.yearsPractice(),v.note())).toList();
        profiles.save(as(6),key(),JSON.writeValueAsString(new StudentProfileDtos.ProfileInput(original.profileVersion(),id(21),data.majorCode(),true,List.of(),custom,data.availabilityDeclared(),data.availablePeriods(),data.orientationCodes(),data.subjectCodes(),data.projects(),data.certificates(),data.cvFileId(),data.phone())));
        try {failure(409,"PROFILE_STALE",()->placements.approve(as(2),p.placementId(),key(),approve));}
        finally {
            var current=profiles.read(as(6),id(21));var skills=data.skills().stream().map(v->new StudentProfileDtos.CanonicalSkillInput(v.skillCode(),v.level(),v.yearsPractice(),v.note())).toList();
            profiles.save(as(6),key(),JSON.writeValueAsString(new StudentProfileDtos.ProfileInput(current.profileVersion(),id(21),data.majorCode(),data.skillsDeclared(),skills,custom,data.availabilityDeclared(),data.availablePeriods(),data.orientationCodes(),data.subjectCodes(),data.projects(),data.certificates(),data.cvFileId(),data.phone())));
        }
        jdbc.execute("ALTER TABLE audit_logs ADD CONSTRAINT placement_approve_fault CHECK(action<>'PLACEMENT_APPROVED' OR resource_id<>'"+UUID.fromString(p.placementId())+"')");
        String approveKey=key();
        try {failure(500,"AUDIT_WRITE_FAILED",()->placements.approve(as(2),p.placementId(),approveKey,approve));}
        finally {jdbc.execute("ALTER TABLE audit_logs DROP CHECK placement_approve_fault");}
        assertEquals("PENDING_APPROVAL",currentPlacement(p.placementId()).state());
        assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM placement_outbox WHERE placement_id=?",Integer.class,p.placementId()));
        var approved=placements.approve(as(2),p.placementId(),approveKey,approve);deliver(p.placementId());
        assertEquals("WAITING_START",jdbc.queryForObject("SELECT state FROM internship_cases WHERE placement_id=?",String.class,p.placementId()));
        failure(409,"PLACEMENT_NOT_EFFECTIVE",()->placements.activate(as(2),p.placementId(),key(),new PlacementService.PlacementCommand(approved.version(),"DEMO-EARLY","SCHOOL_ACTIVATE")));
        placements.cancel(as(2),p.placementId(),key(),new PlacementService.PlacementCommand(approved.version(),"DEMO-CANCEL","SCHOOL_CANCELLED"));deliver(p.placementId());
        assertEquals("CANCELLED",jdbc.queryForObject("SELECT state FROM internship_cases WHERE placement_id=?",String.class,p.placementId()));
    }

    @Test void systemAndManualActivationShareBoundaryGuardsAndEmitOneEvent() throws Exception {
        enterpriseAccepted();Instant effective=Instant.now().minusSeconds(5).truncatedTo(java.time.temporal.ChronoUnit.MICROS);
        var p=pending(effective);var approved=placements.approve(as(2),p.placementId(),key(),new PlacementService.PlacementCommand(p.version(),"DEMO-DUE","SCHOOL_APPROVED"));
        org.mockito.Mockito.when(placementClock.instant()).thenReturn(effective.minusNanos(1));
        failure(409,"PLACEMENT_NOT_EFFECTIVE",()->placements.activateDue(p.placementId(),approved.version()));
        jdbc.update("UPDATE terms SET status='CLOSED' WHERE id=?",id(21));
        org.mockito.Mockito.when(placementClock.instant()).thenReturn(effective);
        try {failure(422,"TERM_INVALID",()->placements.activateDue(p.placementId(),approved.version()));}
        finally {jdbc.update("UPDATE terms SET status='ACTIVE' WHERE id=?",id(21));}
        var auth=as(2);var pool=java.util.concurrent.Executors.newFixedThreadPool(2);var gate=new java.util.concurrent.CountDownLatch(1);
        try {
            var system=pool.submit(()->{gate.await();placements.activateDue(p.placementId(),approved.version());return true;});
            var manual=pool.submit(()->{gate.await();SecurityContextHolder.getContext().setAuthentication(auth);try {placements.activate(auth,p.placementId(),key(),new PlacementService.PlacementCommand(approved.version(),"DEMO-MANUAL","SCHOOL_ACTIVATE"));}catch(OperationFailure e){assertEquals(409,e.status);}finally {SecurityContextHolder.clearContext();}return true;});
            gate.countDown();system.get(30,java.util.concurrent.TimeUnit.SECONDS);manual.get(30,java.util.concurrent.TimeUnit.SECONDS);
        } finally {pool.shutdownNow();org.mockito.Mockito.when(placementClock.instant()).thenAnswer(call->Instant.now());}
        assertEquals("ACTIVE",currentPlacement(p.placementId()).state());
        assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM placement_outbox WHERE placement_id=? AND event_type='PlacementActivated'",Integer.class,p.placementId()));
        assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM placement_history WHERE placement_id=? AND to_state='ACTIVE'",Integer.class,p.placementId()));
        deliver(p.placementId());deliver(p.placementId());
        assertEquals("IN_PROGRESS",jdbc.queryForObject("SELECT state FROM internship_cases WHERE placement_id=?",String.class,p.placementId()));
        placements.cancel(as(2),p.placementId(),key(),new PlacementService.PlacementCommand(3L,"DEMO-END","SCHOOL_CANCELLED"));deliver(p.placementId());
        assertEquals("TERMINATED",jdbc.queryForObject("SELECT state FROM internship_cases WHERE placement_id=?",String.class,p.placementId()));
    }

    @Test void placementDatesMustMatchApprovedDemandOnCreateApproveAndActivation() throws Exception {
        enterpriseAccepted();var item=proposals.item(f.proposalId());var range=input.required().dateRange();
        Instant effective=Instant.now().plusSeconds(3600).truncatedTo(java.time.temporal.ChronoUnit.MICROS);
        var mismatches=List.of(new DateRange(range.startDate().plusDays(1),range.endDate()),
            new DateRange(range.startDate(),range.endDate().minusDays(1)),
            new DateRange(range.startDate().plusDays(1),range.endDate().minusDays(1)));
        for(var dates:mismatches) {
            String operation=key();
            var request=new PlacementService.CreatePlacement(item.proposalItemId(),item.version(),eligibilityVersion(),effective.toString(),dates.startDate().toString(),dates.endDate().toString());
            failure(422,"INVALID_DATE_RANGE",()->placements.create(as(2),id(11),operation,request));
            assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM placements WHERE proposal_item_id=?",Integer.class,item.proposalItemId()));
            assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM operation_records WHERE idempotency_key=?",Integer.class,operation));
            assertEquals("ENTERPRISE_ACCEPTED",proposals.item(item.proposalItemId()).state());
        }
        var invalid=new PlacementService.CreatePlacement(item.proposalItemId(),item.version(),eligibilityVersion(),effective.toString(),range.startDate().plusDays(1).toString(),range.endDate().toString());
        var rejected=http(school,"POST","/school/placements",JSON.writeValueAsString(invalid),id(11),key(),true);
        assertEquals(422,rejected.statusCode(),rejected.body());assertTrue(rejected.body().contains("INVALID_DATE_RANGE"));
        var pending=pending(effective);
        assertEquals(range.startDate(),pending.startDate());assertEquals(range.endDate(),pending.endDate());
        // Simulate an older mismatched record only in this test's disposable database.
        jdbc.update("UPDATE placements SET start_date=? WHERE id=?",java.sql.Date.valueOf(range.startDate().plusDays(1)),pending.placementId());
        var approval=new PlacementService.PlacementCommand(pending.version(),"DEMO-DATES","SCHOOL_APPROVED");
        failure(422,"INVALID_DATE_RANGE",()->placements.approve(as(2),pending.placementId(),key(),approval));
        assertEquals("PENDING_APPROVAL",currentPlacement(pending.placementId()).state());
        assertEquals(pending.version(),currentPlacement(pending.placementId()).version());
        assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM placement_outbox WHERE placement_id=?",Integer.class,pending.placementId()));
        jdbc.update("UPDATE placements SET start_date=? WHERE id=?",java.sql.Date.valueOf(range.startDate()),pending.placementId());
        var approved=placements.approve(as(2),pending.placementId(),key(),approval);
        jdbc.update("UPDATE placements SET end_date=? WHERE id=?",java.sql.Date.valueOf(range.endDate().minusDays(1)),pending.placementId());
        org.mockito.Mockito.when(placementClock.instant()).thenReturn(effective.plusSeconds(1));
        var activation=new PlacementService.PlacementCommand(approved.version(),"DEMO-DATES-ACTIVE","SCHOOL_APPROVED");
        failure(422,"INVALID_DATE_RANGE",()->placements.activate(as(2),approved.placementId(),key(),activation));
        failure(422,"INVALID_DATE_RANGE",()->placements.activateDue(approved.placementId(),approved.version()));
        assertEquals("APPROVED",currentPlacement(approved.placementId()).state());
        assertEquals(approved.version(),currentPlacement(approved.placementId()).version());
        assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM placement_outbox WHERE placement_id=? AND event_type='PlacementActivated'",Integer.class,approved.placementId()));
        jdbc.update("UPDATE placements SET end_date=? WHERE id=?",java.sql.Date.valueOf(range.endDate()),pending.placementId());
        assertEquals("ACTIVE",placements.activate(as(2),approved.placementId(),key(),activation).state());
    }

    @Test void placementWireRejectsUnknownCoercedMissingAndInvalidDatesWithoutEffect() throws Exception {
        String path="/school/placements";
        for(String invalid:List.of("{}","{\"proposalItemId\":\""+f.proposalId()+"\",\"expectedProposalVersion\":\"1\",\"expectedEligibilityVersion\":1,\"effectiveAt\":\"2026-11-13T00:00:00Z\",\"startDate\":\"2026-11-13\",\"endDate\":\"2026-11-14\"}","{\"actorId\":\""+id(2)+"\"}")) {
            var response=http(school,"POST",path,invalid,id(11),key(),true);assertEquals(400,response.statusCode(),response.body());assertTrue(JSON.readTree(response.body()).has("requestId"));
        }
        assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM placements WHERE proposal_item_id=?",Integer.class,f.proposalId()));
    }

    @Test void sharedCvUsesOneT1ProviderAndChecksBindingCleanConsentAndEveryRange() throws Exception {
        var invitation=proposals.invite(as(2),f.proposalId(),key(),new ProposalService.Invite(1L,null));
        proposals.decide(as(6),invitation.invitationId(),key(),new ProposalService.InvitationDecision("ACCEPT",1L,null,null));
        jdbc.update("INSERT INTO school_sharing_policies VALUES(?,?,1,?,UTC_TIMESTAMP(6),?)",id(11),id(21),JSON.writeValueAsString(List.of("cv")),id(2));
        String file=null;
        try(var clamd=vn.utbridora.auth.support.ClamdFixture.start();
            var antivirus=new vn.utbridora.auth.files.ClamdFileScanner(clamd.getHost(),clamd.getMappedPort(3310))) {
            long lineage=jdbc.queryForObject("SELECT COALESCE(MAX(version),0) FROM student_consent_lineages WHERE student_user_id=? AND term_id=? AND recipient_org_id=?",Long.class,id(6),id(21),id(12));
            var consent=consents.grant(as(6),key(),new StudentConsentService.GrantConsent(invitation.invitationId(),"INTERNSHIP_SELECTION",List.of("cv"),Instant.now().plusSeconds(3600),"demo-consent-v1",1L,lineage));
            shares.grant(as(2),f.proposalId(),key(),new ProfileShareService.GrantProfileShare(f.proposalId(),consent.consentId(),consent.consentVersion(),3L,List.of("cv"),consent.expiresAt()));
            var uploaded=files.upload(as(6),key(),new FileContracts.ResourceRef(FileContracts.ResourceType.STUDENT_PROFILE,id(6)),FileContracts.FilePurpose.CV,new MockMultipartFile("file","private-student-cv.pdf","application/pdf","%PDF-1.4\nsynthetic CV only\n%%EOF".getBytes(java.nio.charset.StandardCharsets.UTF_8)));
            file=uploaded.fileId();jdbc.update("UPDATE student_profiles SET cv_file_id=? WHERE user_id=?",file,id(6));
            var pending=http(hr,"GET",profilePath(),null,id(12),null,true);assertEquals(409,pending.statusCode(),pending.body());assertTrue(pending.body().contains("FILE_NOT_CLEAN"));
            scanRealFile(file,antivirus);
            var profile=http(hr,"GET",profilePath(),null,id(12),null,true);assertEquals(200,profile.statusCode(),profile.body());assertFalse(profile.body().contains("private-student-cv"));
            try(var download=files.download(as(4),file,"bytes=0-3")) {assertEquals(4,download.length());assertTrue(download.partial());}
            var range=HttpRequest.newBuilder(URI.create("http://localhost:"+port+"/api/v1/files/"+file+"/content")).header("X-Organization-Id",id(12)).header("Range","bytes=0-3").GET().build();
            var allowedRange=hr.client().send(range,HttpResponse.BodyHandlers.ofByteArray());assertEquals(206,allowedRange.statusCode());assertArrayEquals(new byte[]{37,80,68,70},allowedRange.body());
            var foreign=files.upload(as(6),key(),new FileContracts.ResourceRef(FileContracts.ResourceType.STUDENT_PROFILE,id(6)),FileContracts.FilePurpose.CV,new MockMultipartFile("file","unattached.pdf","application/pdf","%PDF-1.4\nnot attached".getBytes(java.nio.charset.StandardCharsets.UTF_8)));
            scanRealFile(foreign.fileId(),antivirus);
            failure(404,"RESOURCE_NOT_FOUND",()->files.download(as(4),foreign.fileId(),"bytes=0-3"));
            consents.revoke(as(6),consent.consentId(),key(),new StudentConsentService.Revoke(consent.lineageVersion(),"STUDENT_REVOKED"));
            String currentFile=file;failure(404,"RESOURCE_NOT_FOUND",()->files.download(as(4),currentFile,"bytes=0-3"));
            assertEquals(404,hr.client().send(range,HttpResponse.BodyHandlers.ofString()).statusCode());
            assertEquals(403,http(hr,"GET",profilePath(),null,id(12),null,true).statusCode());
        } finally {jdbc.update("UPDATE student_profiles SET cv_file_id=NULL WHERE user_id=?",id(6));jdbc.update("DELETE FROM school_sharing_policies WHERE school_org_id=? AND term_id=?",id(11),id(21));}
    }

    private void scanRealFile(String id,vn.utbridora.auth.files.FileScanner scanner) {
        var worker=new vn.utbridora.auth.files.FileScanWorker(fileScans,fileStorage,scanner);
        for(int i=0;i<100 && jdbc.queryForObject("SELECT scan_status FROM files WHERE id=?",String.class,id).equals("PENDING");i++) assertTrue(worker.runOne());
        assertEquals("CLEAN",jdbc.queryForObject("SELECT scan_status FROM files WHERE id=?",String.class,id));
        assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM audit_logs WHERE action='FILE_SCAN_COMPLETED' AND resource_id=? AND result='SUCCESS'",Integer.class,id));
    }

    @Test void protectedReleasesEnforceBandsFrozenReplayGateAndAllHttpRepresentations() throws Exception {
        jdbc.update("UPDATE matching_privacy_release_settings SET enabled=true WHERE id=1");
        var source=snapshots.captureForMatching(as(2),id(21),input.academicCatalogVersion(),input.taxonomyVersion(),key());
        var seed=snapshots.readPage(as(2),source.datasetSnapshotId(),null,100).items().stream().filter(v->v.studentUserId().equals(id(6))).findFirst().orElseThrow();
        try {
            for(int count:new int[]{0,1,4,5,9,10,19,20}) {
                // Frozen T2 output fixture. Counts here are independent synthetic profiles, not a 400/5,000 benchmark.
                String dataset=key(),batch=key();
                var set=new StudentProfileSnapshotPort.SnapshotSet(dataset,id(11),id(21),"privacy-fixture-"+count,input.academicCatalogVersion(),input.taxonomyVersion(),Instant.now(),count);
                jdbc.update("INSERT INTO student_snapshot_sets VALUES(?,?,?,?)",dataset,id(11),id(21),JSON.writeValueAsString(set));
                for(int n=0;n<count;n++) {
                    String user=key(),snapshot=key();
                    jdbc.update("INSERT INTO users(id,email,password_hash,display_name,status,created_at,updated_at) SELECT ?,?,password_hash,'DEMO privacy fixture','ACTIVE',UTC_TIMESTAMP(6),UTC_TIMESTAMP(6) FROM users WHERE id=?",user,"privacy-"+user+"@example.test",id(6));
                    var p=new StudentProfileSnapshotPort.ProfileSnapshot(snapshot,user,id(11),id(21),seed.majorCode(),seed.skillsDeclared(),seed.skills(),seed.availabilityDeclared(),seed.availablePeriods(),seed.profileVersion(),seed.relevantHash(),seed.completenessVersion(),seed.academicCatalogVersion(),seed.taxonomyVersion(),seed.capturedAt());
                    jdbc.update("INSERT INTO student_profile_snapshots VALUES(?,?,?,?)",snapshot,dataset,user,JSON.writeValueAsString(p));
                }
                activatePrivacyBatch(batch,dataset);
                var request=new MatchingService.Evaluate(f.cooperation().demandId(),2L,1L);String data=JSON.writeValueAsString(request);
                var response=http(hr,"POST","/matching/evaluate",data,id(12),key(),true);assertEquals(200,response.statusCode(),response.body());
                var first=JSON.readValue(response.body(),MatchingService.Evaluated.class);String band=count<5?"SUPPRESSED":count<10?"5-9":count<20?"10-19":"20+";
                assertEquals(band,first.release().eligibleBand());assertNull(first.summary());
                assertEquals(Set.of("audience","release"),new HashSet<>(JSON.readTree(response.body()).propertyNames()));
                assertEquals(Set.of("releaseId","matchRunId","eligibleBand"),new HashSet<>(JSON.readTree(response.body()).get("release").propertyNames()));
                var replay=matching.evaluate(as(4),key(),request);assertEquals(first.release(),replay.release());
                for(String suffix:List.of("summary","summary.csv","summary.chart")) {
                    var output=http(hr,"GET","/matching/runs/"+first.release().matchRunId()+"/"+suffix,null,id(12),null,true);assertEquals(200,output.statusCode(),output.body());
                    for(String forbidden:List.of("rawCount","total","percent","profileCount","fingerprint","studentUserId","student@example.test")) assertFalse(output.body().contains(forbidden),output.body());
                    assertTrue(output.body().contains(band));
                    assertEquals(404,http(student,"GET","/matching/runs/"+first.release().matchRunId()+"/"+suffix,null,null,null,true).statusCode());
                }
                assertEquals(403,http(hr,"GET","/matching/runs/"+first.release().matchRunId()+"/details?overallStatus=MATCH",null,id(12),null,true).statusCode());
                var changed=new DemandInput(input.schoolOrgId(),input.termId(),"Privacy different fingerprint",input.quantity(),input.description(),input.location(),input.benefits(),input.deadline(),new RequiredCriteria(List.of("AI"),input.required().skills(),input.required().dateRange()),input.preferred(),input.academicCatalogVersion(),input.taxonomyVersion());
                var other=demands.create(as(4),id(12),key(),changed);
                var locked=http(hr,"POST","/matching/evaluate",JSON.writeValueAsString(new MatchingService.Evaluate(other.demandId(),other.version(),other.criteriaVersion())),id(12),key(),true);
                assertEquals(409,locked.statusCode(),locked.body());assertTrue(locked.body().contains("PRIVACY_RELEASE_LOCKED"));assertFalse(locked.body().contains("total"));assertFalse(locked.body().contains("fingerprint"));
                assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM matching_privacy_releases WHERE demo_batch_id=?",Integer.class,batch));
                jdbc.update("UPDATE matching_privacy_release_settings SET enabled=false WHERE id=1");
                for(String suffix:List.of("summary","summary.csv","summary.chart")) assertEquals(503,http(hr,"GET","/matching/runs/"+first.release().matchRunId()+"/"+suffix,null,id(12),null,true).statusCode());
                jdbc.update("UPDATE matching_privacy_release_settings SET enabled=true WHERE id=1");
            }
        } finally {jdbc.update("UPDATE matching_privacy_release_settings SET enabled=false WHERE id=1");}
    }
    private void activatePrivacyBatch(String batch,String dataset) {
        jdbc.update("INSERT INTO matching_demo_batches VALUES(?,?,?,?,UTC_TIMESTAMP(6))",batch,id(11),id(21),dataset);
        jdbc.update("INSERT INTO matching_active_demo_batches VALUES(?,?,?) ON DUPLICATE KEY UPDATE demo_batch_id=VALUES(demo_batch_id)",id(11),id(21),batch);
    }
    @Test void privacyReleaseBlocksNearIdenticalDifferencingAcrossActorsAndKeys() throws Exception {
        jdbc.update("UPDATE matching_privacy_release_settings SET enabled=true WHERE id=1");
        try {
            var source=snapshots.captureForMatching(as(2),id(21),input.academicCatalogVersion(),input.taxonomyVersion(),key());
            var seed=snapshots.readPage(as(2),source.datasetSnapshotId(),null,100).items().stream()
                .filter(profile->profile.studentUserId().equals(id(6))).findFirst().orElseThrow();
            var baseRequired=input.required();
            var firstCriterion=baseRequired.skills().getFirst();
            var baseYears=firstCriterion.minYearsPractice()==null?java.math.BigDecimal.ZERO:firstCriterion.minYearsPractice();
            var raisedYears=baseYears.add(new java.math.BigDecimal("0.5"));
            var profiles=new ArrayList<StudentProfileSnapshotPort.ProfileSnapshot>();
            String dataset=key(),batch=key();
            var snapshotSet=new StudentProfileSnapshotPort.SnapshotSet(dataset,id(11),id(21),"privacy-differencing-v1",
                input.academicCatalogVersion(),input.taxonomyVersion(),Instant.now(),30);
            jdbc.update("INSERT INTO student_snapshot_sets VALUES(?,?,?,?)",dataset,id(11),id(21),JSON.writeValueAsString(snapshotSet));
            for(int index=0;index<30;index++) {
                String user=key(),snapshotId=key();
                jdbc.update("INSERT INTO users(id,email,password_hash,display_name,status,created_at,updated_at) SELECT ?,?,password_hash,'Synthetic privacy profile','ACTIVE',UTC_TIMESTAMP(6),UTC_TIMESTAMP(6) FROM users WHERE id=?",
                    user,"privacy-diff-"+user+"@example.test",id(6));
                boolean missing=index>=10&&index<20,notMatch=index>=20;
                var skills=new ArrayList<StudentProfileSnapshotPort.SkillValue>(seed.skills());
                if(index<10) {
                    var targetYears=index==0?baseYears:raisedYears.add(java.math.BigDecimal.ONE);
                    for(int skillIndex=0;skillIndex<skills.size();skillIndex++) {
                        var current=skills.get(skillIndex);
                        if(current.skillCode().equals(firstCriterion.skillCode())) {
                            skills.set(skillIndex,new StudentProfileSnapshotPort.SkillValue(current.skillCode(),current.level(),targetYears,current.source()));
                            break;
                        }
                    }
                }
                var profile=new StudentProfileSnapshotPort.ProfileSnapshot(snapshotId,user,id(11),id(21),
                    notMatch?"PRIVACY_NON_MATCH_MAJOR":seed.majorCode(),!missing,missing?List.of():List.copyOf(skills),
                    true,seed.availablePeriods(),seed.profileVersion(),"privacy-differencing-"+index,seed.completenessVersion(),
                    seed.academicCatalogVersion(),seed.taxonomyVersion(),Instant.now());
                profiles.add(profile);
                jdbc.update("INSERT INTO student_profile_snapshots VALUES(?,?,?,?)",snapshotId,dataset,user,JSON.writeValueAsString(profile));
            }
            activatePrivacyBatch(batch,dataset);

            var initialRequest=new MatchingService.Evaluate(f.cooperation().demandId(),2L,1L);
            var initial=http(hr,"POST","/matching/evaluate",JSON.writeValueAsString(initialRequest),id(12),key(),true);
            assertEquals(200,initial.statusCode(),initial.body());
            var first=JSON.readValue(initial.body(),MatchingService.Evaluated.class);
            assertEquals("10-19",first.release().eligibleBand());
            String foreignOrg=key(),foreignUser=key(),foreignEmail="privacy-outsider-"+foreignUser+"@example.test";
            jdbc.update("INSERT INTO organizations(id,name,type,status,created_at) VALUES(?,?,'ENTERPRISE','VERIFIED',UTC_TIMESTAMP(6))",foreignOrg,"Synthetic privacy outsider");
            jdbc.update("INSERT INTO users(id,email,password_hash,display_name,status,created_at,updated_at) SELECT ?,?,password_hash,'Synthetic privacy outsider','ACTIVE',UTC_TIMESTAMP(6),UTC_TIMESTAMP(6) FROM users WHERE id=?",foreignUser,foreignEmail,id(4));
            jdbc.update("INSERT INTO memberships(id,user_id,organization_id,role,active,created_at) VALUES(?,?,?,'ENTERPRISE',true,UTC_TIMESTAMP(6))",key(),foreignUser,foreignOrg);
            try {
                var outsider=login(foreignEmail);
                var hidden=http(outsider,"GET","/matching/runs/"+first.release().matchRunId()+"/summary",null,foreignOrg,null,false);
                assertEquals(404,hidden.statusCode(),hidden.body());
                assertFalse(hidden.body().contains(first.release().eligibleBand()),hidden.body());
                assertFalse(hidden.body().contains(first.release().releaseId()),hidden.body());
            } finally {
                jdbc.update("DELETE FROM audit_logs WHERE actor_id=?",foreignUser);
                jdbc.update("DELETE FROM memberships WHERE user_id=?",foreignUser);
                jdbc.update("DELETE FROM users WHERE id=?",foreignUser);
                jdbc.update("DELETE FROM organizations WHERE id=?",foreignOrg);
            }
            var firstCounts=jdbc.query("SELECT overall_status,COUNT(*) amount FROM match_results WHERE run_id=? GROUP BY overall_status",
                (row,n)->Map.entry(row.getString("overall_status"),row.getInt("amount")),first.release().matchRunId());
            assertEquals(Map.of("MATCH",10,"MISSING_DATA",10,"NOT_MATCH",10),firstCounts.stream().collect(java.util.stream.Collectors.toMap(Map.Entry::getKey,Map.Entry::getValue)));

            var changedSkills=new ArrayList<SkillCriterion>(baseRequired.skills());
            changedSkills.set(0,new SkillCriterion(firstCriterion.skillCode(),firstCriterion.minLevel(),raisedYears));
            var changedCriteria=new RequiredCriteria(baseRequired.majorCodes(),List.copyOf(changedSkills),baseRequired.dateRange());
            var changedDemandData=new DemandInput(input.schoolOrgId(),input.termId(),"Privacy differencing probe "+key(),input.quantity(),input.description(),input.location(),input.benefits(),input.deadline(),changedCriteria,input.preferred(),input.academicCatalogVersion(),input.taxonomyVersion());
            var changedDemand=demands.create(as(4),id(12),key(),changedDemandData);
            int changedDemandRunsBefore=jdbc.queryForObject("SELECT COUNT(*) FROM match_runs WHERE demand_id=?",Integer.class,changedDemand.demandId());
            var expectedDifferencedCounts=profiles.stream().map(profile->vn.utbridora.auth.modules.matching.domain.StrictClassifier.evaluate(profile,changedCriteria,input.preferred(),Map.of()).overallStatus())
                .collect(java.util.stream.Collectors.groupingBy(status->status,java.util.stream.Collectors.counting()));
            assertEquals(Map.of("MATCH",9L,"MISSING_DATA",10L,"NOT_MATCH",11L),expectedDifferencedCounts);

            int runsBeforeReplay=jdbc.queryForObject("SELECT COUNT(*) FROM match_runs WHERE demand_id=?",Integer.class,f.cooperation().demandId());
            var replay=http(coordinator,"POST","/matching/evaluate",JSON.writeValueAsString(initialRequest),id(12),key(),true);
            assertEquals(200,replay.statusCode(),replay.body());
            assertEquals(first.release(),JSON.readValue(replay.body(),MatchingService.Evaluated.class).release());
            assertEquals(runsBeforeReplay,jdbc.queryForObject("SELECT COUNT(*) FROM match_runs WHERE demand_id=?",Integer.class,f.cooperation().demandId()));
            assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM matching_privacy_releases WHERE demo_batch_id=?",Integer.class,batch));
            var schoolCannotRead=http(school,"GET","/matching/runs/"+first.release().matchRunId()+"/summary",null,id(11),null,false);
            assertEquals(404,schoolCannotRead.statusCode(),schoolCannotRead.body());
            assertFalse(schoolCannotRead.body().contains(first.release().releaseId()),schoolCannotRead.body());

            var blocked=http(hr,"POST","/matching/evaluate",JSON.writeValueAsString(new MatchingService.Evaluate(changedDemand.demandId(),changedDemand.version(),changedDemand.criteriaVersion())),id(12),key(),true);
            assertEquals(409,blocked.statusCode(),blocked.body());
            assertTrue(blocked.body().contains("PRIVACY_RELEASE_LOCKED"),blocked.body());
            assertFalse(blocked.body().contains("%"),blocked.body());
            var error=JSON.readTree(blocked.body());
            var forbiddenKeys=Set.of("total","rawCount","count","matched","missingData","notMatched","percent","percentage","difference","fingerprint","criteriaHash","eligibleCount");
            var actualKeys=new HashSet<String>();collectJsonKeys(error,actualKeys);
            assertTrue(Collections.disjoint(forbiddenKeys,actualKeys),"Blocked response leaked a count-like field: "+actualKeys);
            assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM matching_privacy_releases WHERE demo_batch_id=?",Integer.class,batch));
            assertEquals(changedDemandRunsBefore,jdbc.queryForObject("SELECT COUNT(*) FROM match_runs WHERE demand_id=?",Integer.class,changedDemand.demandId()));

            var denial=jdbc.queryForMap("SELECT actor_id,result,metadata_json FROM audit_logs WHERE action='PRIVACY_RELEASE_BLOCKED' ORDER BY created_at DESC LIMIT 1");
            assertEquals(id(4),denial.get("actor_id"));
            assertEquals("DENIED",denial.get("result"));
            var denialMetadata=JSON.readTree((String)denial.get("metadata_json"));
            assertEquals(Set.of("enterpriseOrgId","schoolOrgId","termId","demoBatchId","reasonCode"),new HashSet<>(denialMetadata.propertyNames()));
            assertEquals("PRIVACY_RELEASE_LOCKED",denialMetadata.get("reasonCode").asString());

            // Chỉ thao tác chuyển batch rõ ràng của Ops mới tạo phạm vi release riêng; batch cũ vẫn được giữ nguyên.
            String nextBatch=key();activatePrivacyBatch(nextBatch,dataset);
            var nextBatchRelease=http(hr,"POST","/matching/evaluate",JSON.writeValueAsString(initialRequest),id(12),key(),true);
            assertEquals(200,nextBatchRelease.statusCode(),nextBatchRelease.body());
            var secondBatch=JSON.readValue(nextBatchRelease.body(),MatchingService.Evaluated.class).release();
            assertNotEquals(first.release().releaseId(),secondBatch.releaseId());
            assertEquals(first.release().eligibleBand(),secondBatch.eligibleBand());
            assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM matching_privacy_releases WHERE demo_batch_id=?",Integer.class,nextBatch));
            assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM matching_privacy_releases WHERE demo_batch_id=?",Integer.class,batch));
        } finally {
            jdbc.update("UPDATE matching_privacy_release_settings SET enabled=false WHERE id=1");
        }
    }
    private static void collectJsonKeys(tools.jackson.databind.JsonNode node,Set<String> keys) {
        if(node.isObject()) {
            node.propertyNames().forEach(name->{keys.add(name);collectJsonKeys(node.get(name),keys);});
        }
        else if(node.isArray()) node.forEach(child->collectJsonKeys(child,keys));
    }
    @Test void protectedReleaseRollsBackAuditFailureAndSerializesTwentyRequests() throws Exception {
        var dataset=snapshots.captureForMatching(as(2),id(21),input.academicCatalogVersion(),input.taxonomyVersion(),key());
        String batch=key();activatePrivacyBatch(batch,dataset.datasetSnapshotId());
        jdbc.update("UPDATE matching_privacy_release_settings SET enabled=true WHERE id=1");
        var request=new MatchingService.Evaluate(f.cooperation().demandId(),2L,1L);
        int runs=jdbc.queryForObject("SELECT COUNT(*) FROM match_runs WHERE demand_id=?",Integer.class,f.cooperation().demandId());
        jdbc.execute("ALTER TABLE audit_logs ADD CONSTRAINT privacy_audit_fault CHECK(action<>'PRIVACY_RELEASE_CREATED' OR JSON_UNQUOTE(JSON_EXTRACT(metadata_json,'$.demoBatchId'))<>'"+UUID.fromString(batch)+"')");
        try {failure(500,"AUDIT_WRITE_FAILED",()->matching.evaluate(as(4),key(),request));}
        finally {jdbc.execute("ALTER TABLE audit_logs DROP CHECK privacy_audit_fault");}
        assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM matching_privacy_releases WHERE demo_batch_id=?",Integer.class,batch));
        assertEquals(runs,jdbc.queryForObject("SELECT COUNT(*) FROM match_runs WHERE demand_id=?",Integer.class,f.cooperation().demandId()));
        var pool=java.util.concurrent.Executors.newFixedThreadPool(20);var gate=new java.util.concurrent.CountDownLatch(1);
        try {
            var futures=new ArrayList<java.util.concurrent.Future<String>>();
            for(int n=0;n<20;n++) futures.add(pool.submit(()->{gate.await();var result=http(hr,"POST","/matching/evaluate",JSON.writeValueAsString(request),id(12),key(),true);assertEquals(200,result.statusCode(),result.body());return JSON.readTree(result.body()).get("release").get("releaseId").asString();}));
            gate.countDown();var releases=new HashSet<String>();for(var future:futures) releases.add(future.get(60,java.util.concurrent.TimeUnit.SECONDS));assertEquals(1,releases.size());
            assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM matching_privacy_releases WHERE demo_batch_id=?",Integer.class,batch));
            assertEquals(runs+1,jdbc.queryForObject("SELECT COUNT(*) FROM match_runs WHERE demand_id=?",Integer.class,f.cooperation().demandId()));
        } finally {pool.shutdownNow();jdbc.update("UPDATE matching_privacy_release_settings SET enabled=false WHERE id=1");}
    }

    @Test void twentyCompetingApprovalsKeepOneActiveKeyAndOneApprovedOutbox() throws Exception {
        var shared=enterpriseAccepted();var pending=new ArrayList<PlacementService.PlacementView>();pending.add(pending(Instant.now().plusSeconds(3600)));
        for(int n=1;n<20;n++) {
            fixture();var invitation=proposals.invite(as(2),f.proposalId(),key(),new ProposalService.Invite(1L,null));
            proposals.decide(as(6),invitation.invitationId(),key(),new ProposalService.InvitationDecision("ACCEPT",1L,null,null));
            shares.grant(as(2),f.proposalId(),key(),new ProfileShareService.GrantProfileShare(f.proposalId(),shared.consent().consentId(),shared.consent().consentVersion(),3L,shared.share().fieldWhitelist(),shared.share().expiresAt()));
            var item=proposals.item(f.proposalId());proposals.enterpriseDecide(as(4),id(12),f.proposalId(),key(),new ProposalService.EnterpriseDecision(item.version(),"ACCEPT",null));
            pending.add(pending(Instant.now().plusSeconds(3600)));
        }
        var auth=as(2);var pool=java.util.concurrent.Executors.newFixedThreadPool(20);var gate=new java.util.concurrent.CountDownLatch(1);
        try {
            var futures=new ArrayList<java.util.concurrent.Future<Boolean>>();
            for(var p:pending) futures.add(pool.submit(()->{gate.await();SecurityContextHolder.getContext().setAuthentication(auth);try {placements.approve(auth,p.placementId(),key(),new PlacementService.PlacementCommand(p.version(),"DEMO-RACE","SCHOOL_APPROVED"));return true;}catch(OperationFailure denied){assertEquals(409,denied.status,raceDiagnostics(denied));assertTrue(Set.of("ACTIVE_PLACEMENT_EXISTS","REQUEST_IN_PROGRESS").contains(denied.code),denied.code);return false;}finally{SecurityContextHolder.clearContext();}}));
            gate.countDown();int winners=0;for(var future:futures) if(future.get(90,java.util.concurrent.TimeUnit.SECONDS)) winners++;assertEquals(1,winners);
            assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM placements WHERE student_user_id=? AND term_id=? AND state IN ('APPROVED','ACTIVE')",Integer.class,id(6),id(21)));
            assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM placement_outbox o JOIN placements p ON p.id=o.placement_id WHERE p.student_user_id=? AND p.term_id=? AND p.state='APPROVED' AND o.event_type='PlacementApproved'",Integer.class,id(6),id(21)));
        } finally {pool.shutdownNow();}
    }

    @Test void twentyApprovalsCannotExceedQuotaWhenLegacyPlacementsHaveNoProposalBacklinks() throws Exception {
        enterpriseAccepted();var pending=pending(Instant.now().plusSeconds(3600));var inserted=new ArrayList<String>();
        try {
            for(int n=0;n<input.quantity();n++) {
                String completed=key();inserted.add(completed);
                jdbc.update("INSERT INTO placements(id,student_user_id,school_org_id,enterprise_org_id,term_id,demand_id,cooperation_id,proposal_item_id,state,version,effective_at,start_date,end_date,approved_at,completed_at) VALUES(?,?,?,?,?,?,?,?,'COMPLETED',4,UTC_TIMESTAMP(6),'2026-01-01','2028-01-01',UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))",completed,id(6),id(11),id(12),id(21),pending.demandId(),pending.cooperationId(),key());
            }
            var auth=as(2);var gate=new java.util.concurrent.CountDownLatch(1);
            try(var pool=java.util.concurrent.Executors.newFixedThreadPool(20)) {
                var calls=new ArrayList<java.util.concurrent.Future<?>>();
                for(int n=0;n<20;n++)calls.add(pool.submit(()->{
                    gate.await();SecurityContextHolder.getContext().setAuthentication(auth);
                    try {
                        var denied=assertThrows(OperationFailure.class,()->placements.approve(auth,pending.placementId(),key(),new PlacementService.PlacementCommand(pending.version(),"DEMO-FULL-QUOTA","SCHOOL_APPROVED")));
                        assertEquals(409,denied.status,raceDiagnostics(denied));assertTrue(Set.of("CAPACITY_EXCEEDED","REQUEST_IN_PROGRESS").contains(denied.code),denied.code);
                    }
                    finally {SecurityContextHolder.clearContext();}return null;
                }));
                gate.countDown();for(var call:calls)call.get(90,java.util.concurrent.TimeUnit.SECONDS);
            }
            assertEquals("PENDING_APPROVAL",jdbc.queryForObject("SELECT state FROM placements WHERE id=?",String.class,pending.placementId()));
            assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM placement_outbox WHERE placement_id=?",Integer.class,pending.placementId()));
            failure(409,"CAPACITY_EXCEEDED",()->placements.approve(as(2),pending.placementId(),key(),new PlacementService.PlacementCommand(pending.version(),"DEMO-FULL-QUOTA","SCHOOL_APPROVED")));
            assertPlacementSummary(pending.demandId(),input.quantity(),input.quantity(),0,0);
        } finally {for(String completed:inserted)jdbc.update("DELETE FROM placements WHERE id=?",completed);}
    }

    @Test void referenceReadLocksAllowParallelValidationAndFenceTermWrites() throws Exception {
        var ready=new java.util.concurrent.CyclicBarrier(2);
        try(var pool=java.util.concurrent.Executors.newFixedThreadPool(2)) {
            var calls=new ArrayList<java.util.concurrent.Future<?>>();
            for(int n=0;n<2;n++)calls.add(pool.submit(()->new TransactionTemplate(transactions).execute(status->{
                jdbc.queryForList("SELECT id FROM terms WHERE id=? FOR SHARE",String.class,id(21));
                try {ready.await(10,java.util.concurrent.TimeUnit.SECONDS);}catch(Exception error){throw new RuntimeException(error);}
                demandReferences.validate(id(12),input);return null;
            })));
            for(var call:calls)call.get(20,java.util.concurrent.TimeUnit.SECONDS);
        }
        var held=new java.util.concurrent.CountDownLatch(1);var release=new java.util.concurrent.CountDownLatch(1);var writerStarted=new java.util.concurrent.CountDownLatch(1);
        try(var pool=java.util.concurrent.Executors.newFixedThreadPool(2)) {
            var reader=pool.submit(()->new TransactionTemplate(transactions).execute(status->{
                assertTrue(terms.findByIdForRead(id(21)).isPresent());held.countDown();
                try {assertTrue(release.await(10,java.util.concurrent.TimeUnit.SECONDS));}catch(InterruptedException error){throw new RuntimeException(error);}
                return null;
            }));
            try {
                assertTrue(held.await(10,java.util.concurrent.TimeUnit.SECONDS));
                var writer=pool.submit(()->new TransactionTemplate(transactions).execute(status->{writerStarted.countDown();return terms.findByIdForUpdate(id(21)).isPresent();}));
                assertTrue(writerStarted.await(10,java.util.concurrent.TimeUnit.SECONDS));
                assertThrows(java.util.concurrent.TimeoutException.class,()->writer.get(300,java.util.concurrent.TimeUnit.MILLISECONDS));
                release.countDown();reader.get(10,java.util.concurrent.TimeUnit.SECONDS);assertTrue(writer.get(10,java.util.concurrent.TimeUnit.SECONDS));
            } finally {release.countDown();}
        }
    }
    @Test void concurrentProfileSharingPolicyUpdatesUseOneCurrentVersion() throws Exception {
        String path="/school/terms/"+id(21)+"/profile-sharing-policy";
        String body=JSON.writeValueAsString(new SchoolSharingPolicyService.Update(0L,List.of("majorCode")));
        var gate=new java.util.concurrent.CountDownLatch(1);
        try(var pool=java.util.concurrent.Executors.newFixedThreadPool(2)) {
            var calls=new ArrayList<java.util.concurrent.Future<HttpResponse<String>>>();
            for(int n=0;n<2;n++)calls.add(pool.submit(()->{gate.await();return http(school,"PUT",path,body,id(11),key(),true);}));
            gate.countDown();var statuses=new ArrayList<Integer>();
            for(var call:calls)statuses.add(call.get(20,java.util.concurrent.TimeUnit.SECONDS).statusCode());
            Collections.sort(statuses);assertEquals(List.of(200,409),statuses);
            assertEquals(1,jdbc.queryForObject("SELECT version FROM school_sharing_policies WHERE school_org_id=? AND term_id=?",Long.class,id(11),id(21)));
        } finally {jdbc.update("DELETE FROM school_sharing_policies WHERE school_org_id=? AND term_id=?",id(11),id(21));}
    }

    @Test void systemWorkerUsesSystemActorAndNeverApprovesPendingRows() {
        enterpriseAccepted();var p=pending(Instant.now().minusSeconds(5));
        var worker=new PlacementActivationWorker(jdbc,placements);worker.activatePending();
        assertEquals("PENDING_APPROVAL",currentPlacement(p.placementId()).state());
        placements.approve(as(2),p.placementId(),key(),new PlacementService.PlacementCommand(p.version(),"DEMO-SYSTEM","SCHOOL_APPROVED"));
        worker.activatePending();worker.activatePending();
        assertEquals("ACTIVE",currentPlacement(p.placementId()).state());
        var history=jdbc.queryForMap("SELECT actor_id,actor_kind FROM placement_history WHERE placement_id=? AND to_state='ACTIVE'",p.placementId());
        assertNull(history.get("actor_id"));assertEquals("SYSTEM",history.get("actor_kind"));
        assertNull(jdbc.queryForMap("SELECT actor_id FROM audit_logs WHERE resource_id=? AND action='PLACEMENT_ACTIVATED'",p.placementId()).get("actor_id"));
        assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM placement_outbox WHERE placement_id=? AND event_type='PlacementActivated'",Integer.class,p.placementId()));
        deliver(p.placementId());assertEquals("IN_PROGRESS",jdbc.queryForObject("SELECT state FROM internship_cases WHERE placement_id=?",String.class,p.placementId()));
    }

    @Test void placementReplayRechecksExactTermEvenWhenAnotherTermIsStillDelegated() throws Exception {
        enterpriseAccepted();var item=proposals.item(f.proposalId());
        var request=new PlacementService.CreatePlacement(item.proposalItemId(),item.version(),eligibilityVersion(),Instant.now().plusSeconds(3600).toString(),input.required().dateRange().startDate().toString(),input.required().dateRange().endDate().toString());
        String createKey=key(),approveKey=key();var p=placements.create(as(2),id(11),createKey,request);
        var approve=new PlacementService.PlacementCommand(p.version(),"DEMO-REPLAY","SCHOOL_APPROVED");
        placements.approve(as(2),p.placementId(),approveKey,approve);
        String otherTerm=key();
        jdbc.update("INSERT INTO terms(id,school_org_id,term_code,start_date,end_date,status,version,created_at,updated_at) SELECT ?,school_org_id,?,start_date,end_date,'ACTIVE',1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6) FROM terms WHERE id=?",otherTerm,"DEMO-REPLAY-"+otherTerm,id(21));
        var admin=core.currentSubject(jdbc.queryForObject("SELECT id FROM users WHERE email='admin@example.test'",String.class)).orElseThrow();SecurityContextHolder.getContext().setAuthentication(admin);
        delegations.bootstrap(admin,key(),new SchoolDelegationService.Bootstrap(id(2),id(11),otherTerm,List.of("placement:school:write"),List.of(),Instant.now().minusSeconds(60),Instant.now().plusSeconds(3600),"DEMO-OTHER-TERM"));
        school=login("school@example.test");
        var original=jdbc.queryForList("SELECT id,valid_until FROM school_delegations WHERE user_id=? AND school_org_id=? AND term_id=?",id(2),id(11),id(21));
        jdbc.update("UPDATE school_delegations SET valid_until=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 SECOND) WHERE user_id=? AND school_org_id=? AND term_id=?",id(2),id(11),id(21));
        try {
            failure(404,"RESOURCE_NOT_FOUND",()->placements.create(as(2),id(11),createKey,request));
            failure(404,"RESOURCE_NOT_FOUND",()->placements.approve(as(2),p.placementId(),approveKey,approve));
            assertEquals(0,placements.listForSchool(as(2),id(11),null,null,0,25).totalElements());
            var overview=placements.progressForSchool(as(2),id(11),null,null,null,null,null,null,0,1);
            assertEquals(0,overview.totalElements());assertEquals(0,overview.totalPages());assertTrue(overview.content().isEmpty());
            assertEquals(new PlacementService.SchoolProgressCounters(0,0,0,0,0,0,0,0,0,0),overview.totals());
            assertFalse(overview.terms().stream().anyMatch(choice->choice.id().equals(id(21))));
            failure(404,"RESOURCE_NOT_FOUND",()->placements.progressForSchool(as(2),id(11),null,null,p.demandId(),null,null,null,0,1));
            failure(404,"RESOURCE_NOT_FOUND",()->placements.summaryForSchool(as(2),id(11),p.demandId()));
            assertEquals("APPROVED",currentPlacement(p.placementId()).state());
        } finally {for(var row:original) jdbc.update("UPDATE school_delegations SET valid_until=? WHERE id=?",row.get("valid_until"),row.get("id"));}
    }

    Session login(String email) throws Exception {
        var client=HttpClient.newBuilder().cookieHandler(new CookieManager(null,CookiePolicy.ACCEPT_ALL)).build();
        var before=JSON.readTree(client.send(HttpRequest.newBuilder(URI.create("http://localhost:"+port+"/api/v1/auth/csrf")).GET().build(),HttpResponse.BodyHandlers.ofString()).body());
        var response=client.send(HttpRequest.newBuilder(URI.create("http://localhost:"+port+"/api/v1/auth/login")).header("Content-Type","application/json").header(before.get("headerName").asString(),before.get("token").asString()).POST(HttpRequest.BodyPublishers.ofString(JSON.writeValueAsString(Map.of("email",email,"password","Synthetic-week3-test-password-123")))).build(),HttpResponse.BodyHandlers.ofString());assertEquals(200,response.statusCode(),response.body());
        var csrf=JSON.readTree(client.send(HttpRequest.newBuilder(URI.create("http://localhost:"+port+"/api/v1/auth/csrf")).GET().build(),HttpResponse.BodyHandlers.ofString()).body());
        return new Session(client,csrf.get("headerName").asString(),csrf.get("token").asString());
    }
    HttpResponse<String> http(Session session,String method,String path,String body,String org,String key,boolean csrf) throws Exception {
        var request=HttpRequest.newBuilder(URI.create("http://localhost:"+port+"/api/v1"+path));
        if(org!=null)request.header("X-Organization-Id",org);if(key!=null)request.header("Idempotency-Key",key);
        if(csrf)request.header(session.header(),session.token());if(body!=null)request.header("Content-Type","application/json");
        return session.client().send(request.method(method,body==null?HttpRequest.BodyPublishers.noBody():HttpRequest.BodyPublishers.ofString(body)).build(),HttpResponse.BodyHandlers.ofString());
    }

    @Test void invitedReservationSurvivesOriginal24HoursAndAcceptanceStartsItsOwnWindow() {
        var real=java.time.Clock.systemUTC();Instant start=real.instant();
        try {
            org.springframework.test.util.ReflectionTestUtils.setField(proposals,"clock",java.time.Clock.fixed(start.minusSeconds(25*3600),java.time.ZoneOffset.UTC));
            jdbc.update("UPDATE proposal_items SET reservation_until=? WHERE id=?",java.sql.Timestamp.from(start.minusSeconds(3600)),f.proposalId());
            var invitation=proposals.invite(as(2),f.proposalId(),key(),new ProposalService.Invite(1L,start.plusSeconds(3*86400)));
            assertEquals(invitation.expiresAt(),proposals.item(f.proposalId()).reservationUntil());
            var before=proposals.capacity(as(2),f.cooperation().cooperationId());
            org.springframework.test.util.ReflectionTestUtils.setField(proposals,"clock",real);
            assertEquals(before.openForNomination(),proposals.capacity(as(2),f.cooperation().cooperationId()).openForNomination());
            proposals.decide(as(6),invitation.invitationId(),key(),new ProposalService.InvitationDecision("ACCEPT",1L,null,null));
            assertTrue(proposals.item(f.proposalId()).reservationUntil().isAfter(start));
            assertFalse(proposals.item(f.proposalId()).reservationUntil().isAfter(real.instant().plusSeconds(7*86400)));
            assertEquals("ACCEPTED",proposals.item(f.proposalId()).state());
        } finally {org.springframework.test.util.ReflectionTestUtils.setField(proposals,"clock",real);}
    }
    @Test void consentShortensReservationAndSystemExpiryIsIdempotent() {
        var shared=share();var item=proposals.item(f.proposalId());
        assertFalse(item.reservationUntil().isAfter(shared.consent().expiresAt()));
        try {
            org.springframework.test.util.ReflectionTestUtils.setField(proposals,"clock",java.time.Clock.fixed(item.reservationUntil().plusSeconds(1),java.time.ZoneOffset.UTC));
            proposals.expireReservations(f.cooperation().cooperationId());
            assertEquals("EXPIRED",proposals.item(f.proposalId()).state());
            long version=proposals.item(f.proposalId()).version();
            proposals.expireReservations(f.cooperation().cooperationId());
            assertEquals(version,proposals.item(f.proposalId()).version());
            assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM proposal_reservation_history WHERE proposal_id=? AND to_state='EXPIRED'",Integer.class,f.proposalId()));
        } finally {org.springframework.test.util.ReflectionTestUtils.setField(proposals,"clock",java.time.Clock.systemUTC());}
    }


    @Test void expirationNeverReleasesAnExistingPendingPlacement() {
        enterpriseAccepted();var placement=pending(Instant.now().plusSeconds(3600));
        var before=proposals.item(f.proposalId());
        try {
            org.springframework.test.util.ReflectionTestUtils.setField(proposals,"clock",java.time.Clock.fixed(before.reservationUntil().plusSeconds(1),java.time.ZoneOffset.UTC));
            proposals.expireReservations(f.cooperation().cooperationId());
            assertEquals(before.version(),proposals.item(f.proposalId()).version());
            assertEquals("PENDING_APPROVAL",currentPlacement(placement.placementId()).state());
            assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM proposal_reservation_history WHERE proposal_id=? AND to_state='EXPIRED'",Integer.class,f.proposalId()));
        } finally {org.springframework.test.util.ReflectionTestUtils.setField(proposals,"clock",java.time.Clock.systemUTC());}
    }
    @Test void populatedLegacyReservationBackfillPreservesInvitationDecisionAndReplaysSafely() throws Exception {
        var invitation=proposals.invite(as(2),f.proposalId(),key(),new ProposalService.Invite(1L,null));
        jdbc.update("UPDATE proposal_items SET reservation_until=DATE_ADD(UTC_TIMESTAMP(6),INTERVAL 24 HOUR) WHERE id=?",f.proposalId());
        long before=proposals.item(f.proposalId()).version();
        var resource=new org.springframework.core.io.ClassPathResource("db/migration/base/V36__proposal_reservation_lifecycle.sql");
        String sql=new String(resource.getInputStream().readAllBytes(),java.nio.charset.StandardCharsets.UTF_8);
        String dml=sql.substring(sql.indexOf("INSERT INTO proposal_reservation_history"));
        var populator=new org.springframework.jdbc.datasource.init.ResourceDatabasePopulator(new org.springframework.core.io.ByteArrayResource(dml.getBytes(java.nio.charset.StandardCharsets.UTF_8)));
        populator.execute(jdbc.getDataSource());
        assertEquals(invitation.expiresAt(),proposals.item(f.proposalId()).reservationUntil());
        assertEquals(before+1,proposals.item(f.proposalId()).version());
        assertEquals("PENDING",proposals.readMine(as(6),invitation.invitationId()).state());
        assertEquals(invitation.version(),proposals.readMine(as(6),invitation.invitationId()).version());
        populator.execute(jdbc.getDataSource());assertEquals(before+1,proposals.item(f.proposalId()).version());
        assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM proposal_reservation_history WHERE proposal_id=? AND actor_kind='SYSTEM'",Integer.class,f.proposalId()));
    }


    @Test void preciseProfileSnapshotAndCurrentHashSurviveNativeDocumentPersistence() {
        var before=profiles.read(as(6),id(21));var p=before.profile();var exact=new java.math.BigDecimal("10.12345678901234567890123456789");
        var skills=p.skills().stream().map(s->new StudentProfileDtos.CanonicalSkillInput(s.skillCode(),s.level(),exact,s.note())).toList();
        var request=new StudentProfileDtos.ProfileInput(before.profileVersion(),id(21),p.majorCode(),p.skillsDeclared(),skills,
            p.customSkills().stream().map(s->new StudentProfileDtos.CustomSkillInput(s.customSkillId(),s.name(),s.categoryCode(),s.level(),s.yearsPractice(),s.note())).toList(),
            p.availabilityDeclared(),p.availablePeriods(),p.orientationCodes(),p.subjectCodes(),p.projects(),p.certificates(),p.cvFileId(),p.phone());
        profiles.save(as(6),key(),JSON.writeValueAsString(request));
        var run=matching.evaluate(as(2),key(),new MatchingService.Evaluate(f.cooperation().demandId(),2L,1L));
        var snapshot=snapshots.readPage(as(2),run.summary().run().datasetSnapshotId(),null,100).items().stream().filter(s->s.studentUserId().equals(id(6))).findFirst().orElseThrow();
        assertFalse(snapshot.skills().isEmpty());snapshot.skills().forEach(s->assertEquals(0,exact.compareTo(s.yearsPractice())));
        new TransactionTemplate(transactions).executeWithoutResult(status->snapshots.assertCurrentForDecision(as(2),List.of(new StudentProfileSnapshotPort.DecisionProfileRef(snapshot.studentUserId(),snapshot.profileSnapshotId(),snapshot.profileVersion(),snapshot.relevantHash()))));
    }

}
