package vn.utbridora.auth;

import java.io.*;
import java.net.*;
import java.net.http.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.time.*;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.*;
import static org.junit.jupiter.api.Assertions.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.*;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.testcontainers.containers.*;
import vn.utbridora.auth.authorization.AuthorizationPolicy;
import vn.utbridora.auth.files.*;
import vn.utbridora.auth.files.FileContracts.*;
import vn.utbridora.auth.onboarding.*;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.support.ClamdFixture;
import vn.utbridora.auth.tokens.*;
import tools.jackson.databind.JsonNode;
import static vn.utbridora.auth.onboarding.OrganizationJson.*;
import static org.mockito.Mockito.when;

/** Synthetic identities, isolated MySQL, actual SMTP and ClamD; never a shared developer database. */
@SpringBootTest(webEnvironment=SpringBootTest.WebEnvironment.RANDOM_PORT,properties={
    "logging.level.root=INFO","logging.level.org.springframework.jdbc=INFO","logging.level.org.springframework.jdbc.core=INFO","logging.level.org.springframework.boot=INFO","app.bootstrap.admin.email=","app.bootstrap.admin.password=","app.t5.placement-delivery.enabled=false",
    "app.partner-directory.enabled=true","app.onboarding.import-worker-enabled=false","app.onboarding.mail.worker-enabled=false",
    "app.onboarding.check-worker-enabled=false","app.cooperation.tax-verification.mode=mock","app.cooperation.tax-verification.automatic.enabled=false","app.onboarding.activation-events-enabled=false","app.files.scan.enabled=false"})
@DirtiesContext(classMode=DirtiesContext.ClassMode.AFTER_CLASS)
@TestExecutionListeners(listeners=OrganizationOnboardingFixture.Cleanup.class,mergeMode=TestExecutionListeners.MergeMode.MERGE_WITH_DEFAULTS)
abstract class OrganizationOnboardingFixture {
    static final MySQLContainer<?> MYSQL=new MySQLContainer<>("mysql:8.4").withDatabaseName("utbridora").withPassword(UUID.randomUUID().toString());
    static final GenericContainer<?> CLAMD=ClamdFixture.start();
    static final GenericContainer<?> MAIL=new GenericContainer<>("axllent/mailpit:latest").withExposedPorts(1025,8025);
    static final Path ROOT;
    static {try {ROOT=Files.createTempDirectory("organization-onboarding-it-");}catch(IOException e){throw new ExceptionInInitializerError(e);}MYSQL.start();MAIL.start();}
    @DynamicPropertySource static void config(DynamicPropertyRegistry r) {
        r.add("spring.datasource.url",MYSQL::getJdbcUrl);r.add("spring.datasource.username",MYSQL::getUsername);r.add("spring.datasource.password",MYSQL::getPassword);
        r.add("spring.mail.host",MAIL::getHost);r.add("spring.mail.port",()->MAIL.getMappedPort(1025));
        r.add("app.files.storage-root",ROOT::toString);r.add("app.files.scan.host",CLAMD::getHost);r.add("app.files.scan.port",()->CLAMD.getMappedPort(3310));
        r.add("app.onboarding.mail.key-id",()->"synthetic-org-key");r.add("app.onboarding.mail.keys",()->"{\"synthetic-org-key\":\""+Base64.getEncoder().encodeToString(new byte[32])+"\"}");
    }
    @MockitoBean(name="onboardingClock") Clock clock;
    @Autowired JdbcTemplate jdbc;@Autowired OnboardingIdentity identity;@Autowired OrganizationApplications apps;@Autowired OrganizationChecks checks;
    @Autowired ActivationMailQueue queue;@Autowired ActivationMailCipher cipher;@Autowired EmailService mail;@Autowired AuthorizationPolicy core;
    @Autowired FileService files;@Autowired FileScanService scans;@Autowired FileStorage storage;@Autowired FileScanner scanner;
    @Autowired OrganizationCheckQueue checkQueue;@Autowired OrganizationCheckWorker checkWorker;@Autowired PasswordEncoder encoder;
    @org.springframework.test.context.bean.override.mockito.MockitoSpyBean vn.utbridora.auth.audit.AuditService audit;@Autowired org.springframework.transaction.PlatformTransactionManager transactions;
    @Autowired OrganizationReview review;@Autowired OrganizationAuthority organizationAuthority;@Autowired OrganizationGovernance governance;@Autowired OrganizationMembers members;@Autowired OrganizationNominations nominations;
    @Autowired vn.utbridora.auth.modules.cooperation.application.TermManagement termManagement;@Autowired vn.utbridora.auth.modules.student.application.AcademicCatalogManagement catalogManagement;
    @Autowired vn.utbridora.auth.authorization.SchoolMandateDelegation mandateRoots;@Autowired vn.utbridora.auth.authorization.SchoolDelegationAccess delegationAccess;
    @LocalServerPort int port;
    final AtomicReference<Instant> now=new AtomicReference<>();
    static final String PASSWORD="Synthetic-organization-password-789";
    static final byte[] PDF="%PDF-1.7\nSynthetic onboarding fixture.\n%%EOF".getBytes(StandardCharsets.UTF_8);
    @BeforeEach void setup() {
        now.set(Instant.now().truncatedTo(java.time.temporal.ChronoUnit.MICROS));when(clock.instant()).thenAnswer(i->now.get());when(clock.getZone()).thenReturn(ZoneOffset.UTC);
        jdbc.update("UPDATE network_check_jobs SET state='FAILED',completed_at=UTC_TIMESTAMP(6),lease_token=NULL,lease_until=NULL WHERE state IN ('PENDING','PROCESSING')");
        jdbc.update("UPDATE activation_mail_outbox SET state='CANCELLED',encrypted_payload=NULL,key_id=NULL,nonce=NULL,tag=NULL WHERE state IN ('QUEUED','RETRY_WAIT','SENDING')");
        jdbc.update("UPDATE org_notification_outbox SET state='CANCELLED',lease_owner=NULL,lease_until=NULL WHERE state IN ('QUEUED','RETRY_WAIT','SENDING')");
        jdbc.update("UPDATE mail_dispatch_budget SET attempts=0,lease_owner=NULL,lease_until=NULL,window_start=UTC_TIMESTAMP(6)");
    }
    static String key(){return UUID.randomUUID().toString();}
    String address(){return key()+"@organization.synthetic.test";}
    String issued(String email) {
        identity.issue(email,null,false);var d=queue.claim(key());assertNotNull(d);assertEquals("ORG_EMAIL_VERIFY_V1",d.template());
        String raw=cipher.decrypt(d.payload(),d.claimId(),d.generation(),d.id(),d.template());mail.organizationProof(d.email(),raw,d.messageId());queue.complete(d,null,false);return raw;
    }
    String account() {String email=address(),raw=issued(email);identity.accept(input(encode(Map.of("token",raw,"displayName","Synthetic applicant","newPassword",PASSWORD)),"VerifyEmailInput"),null);return email;}
    Authentication auth(String email) {String id=jdbc.queryForObject("SELECT id FROM users WHERE email=?",String.class,email);return core.currentSubject(id).orElseThrow();}
    JsonNode createInput() {
        var data=new LinkedHashMap<String,Object>();data.put("registeredName","Synthetic Organization "+key());data.put("identityKey",Map.of("namespace","ENTERPRISE_REG_CODE","code","0312282561"));data.put("address","123 Synthetic Street, Ho Chi Minh City");data.put("website",null);data.put("contactName","Synthetic contact");data.put("contactEmail","contact@synthetic.test");data.put("contactPhone","0901234567");data.put("representativeBasis","Synthetic signed authorization document");data.put("evidence",List.of());data.put("policyVersion","ORG-DEMO-2");data.put("representationConsent",true);
        var in=new LinkedHashMap<String,Object>();in.put("purpose","NEW_ORGANIZATION");in.put("organizationType","ENTERPRISE");in.put("targetOrganizationId",null);in.put("previousApplicationId",null);in.put("nomineeEmail",null);in.put("data",data);return input(encode(in),"CreateApplicationInput");
    }
    JsonNode version(long v){return input("{\"expectedVersion\":"+v+"}","VersionInput");}












    void runCheck() {var work=checkQueue.claim();assertNotNull(work);org.springframework.test.util.ReflectionTestUtils.invokeMethod(checkWorker,"process",work);}
    Authentication administrator(){String email=account();String user=vn.utbridora.auth.operations.WorkflowValues.actor(auth(email));jdbc.update("INSERT INTO memberships(id,user_id,role,active,created_at,updated_at) VALUES(?,?,'ADMIN',true,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))",key(),user);return auth(email);}
    <T> T as(Authentication actor,java.util.function.Supplier<T> action){var context=org.springframework.security.core.context.SecurityContextHolder.createEmptyContext();context.setAuthentication(actor);org.springframework.security.core.context.SecurityContextHolder.setContext(context);try{return action.get();}finally{org.springframework.security.core.context.SecurityContextHolder.clearContext();}}
    Map<String,Object> submitted(Authentication owner,boolean school) throws Exception {var in=(tools.jackson.databind.node.ObjectNode)createInput().deepCopy();var data=(tools.jackson.databind.node.ObjectNode)in.get("data");((tools.jackson.databind.node.ObjectNode)data.get("identityKey")).put("code",school?"SCHOOL-"+key().toUpperCase(Locale.ROOT):"ENT-"+key().toUpperCase(Locale.ROOT));if(school){in.put("organizationType","UNIVERSITY");((tools.jackson.databind.node.ObjectNode)data.get("identityKey")).put("namespace","SCHOOL_AUTHORITY_CODE");}var a=apps.create(owner,key(),in);String id=a.get("id").toString();var one=files.upload(owner,key(),new ResourceRef(ResourceType.ORGANIZATION_APPLICATION,id),FilePurpose.VERIFICATION,new MockMultipartFile("file","registration.pdf","application/pdf",PDF));var two=files.upload(owner,key(),new ResourceRef(ResourceType.ORGANIZATION_APPLICATION,id),FilePurpose.VERIFICATION,new MockMultipartFile("file","authority.pdf","application/pdf",PDF));scanFiles(one.fileId(),two.fileId());data.set("evidence",JSON.valueToTree(List.of(Map.of("fileId",one.fileId(),"category","REGISTRATION"),Map.of("fileId",two.fileId(),"category","REPRESENTATIVE_AUTHORITY"))));apps.update(owner,id,key(),input(encode(Map.of("expectedVersion",1,"data",wire(data))),"UpdateApplicationInput"));return apps.transition(owner,id,key(),version(2),true);}
    Map<String,Object> reviewed(Authentication admin,Map<String,Object> app){var checks=List.of("IDENTITY_MATCH","REPRESENTATIVE_AUTHORITY","CONTACT_CONFIRMED","EVIDENCE_CLEAN","DUPLICATE_RESOLVED").stream().map(code->Map.of("code",code,"result","PASS","sourceReference","Synthetic independently checked evidence","checkedAt",now.get().toString())).toList();var request=new LinkedHashMap<String,Object>();request.put("expectedVersion",app.get("version"));request.put("resolvedOrganizationId",app.get("targetOrganizationId"));request.put("expectedOrganizationVersion",app.get("targetOrganizationId")==null?null:jdbc.queryForObject("SELECT version FROM organizations WHERE id=?",Long.class,app.get("targetOrganizationId")));if(app.get("purpose").equals("RESTORE")){var extra=new ArrayList<>(checks);extra.add(Map.of("code","RESTORE_REMEDIATED","result","PASS","sourceReference","Synthetic remediation verified","checkedAt",now.get().toString()));request.put("checks",extra);}else request.put("checks",checks);request.put("internalNote","Private synthetic reviewer note");var result=as(admin,()->review.review(admin,app.get("id").toString(),key(),input(encode(request),"ReviewInput")));return (Map<String,Object>)result.get("application");}
    JsonNode approval(Map<String,Object> app,boolean school){var in=new LinkedHashMap<String,Object>();in.put("expectedVersion",app.get("version"));in.put("submissionNo",app.get("submissionNo"));in.put("expectedOrganizationVersion",app.get("targetOrganizationId")==null?null:jdbc.queryForObject("SELECT version FROM organizations WHERE id=?",Long.class,app.get("targetOrganizationId")));in.put("decision","APPROVE");in.put("decisionRef","SYNTHETIC-"+key());in.put("reasonCode","EVIDENCE_ACCEPTED");in.put("missingFields",List.of());in.put("mandatePlan",Set.of("RESTORE","CHANGE_IDENTITY").contains(app.get("purpose"))?null:Map.of("validFrom",now.get().minusSeconds(10).toString(),"validUntil",now.get().plusSeconds(86400*180).toString(),"schoolPermissionCeiling",school?List.of("schoolRosterImport:manage","school:delegation:manage","student_profile:school:read"):List.of(),"profileFieldCeiling",school?List.of("displayName","majorCode"):List.of(),"revokePreviousMembership",false));return input(encode(in),"DecisionInput");}




    Map<String,Object> activated(Authentication owner,Authentication admin,boolean school)throws Exception{var a=reviewed(admin,submitted(owner,school));return as(admin,()->review.decide(admin,a.get("id").toString(),key(),approval(a,school)));}
    List<Map<String,Object>> eventEvidence(String org){return List.of(new LinkedHashMap<String,Object>(){{put("referenceType","AUDIT_EVENT");put("referenceId",jdbc.queryForObject("SELECT id FROM audit_logs WHERE organization_id=? AND action='ORG_MANDATE_GRANTED' ORDER BY created_at DESC LIMIT 1",String.class,org));put("entrySequence",null);}});}
    Map<String,Object> suspendProposal(Authentication maker,String org){return as(maker,()->governance.propose(maker,key(),input(encode(Map.of("plan",Map.of("action","SUSPEND_ORGANIZATION","targetId",org,"payload",Map.of("expectedVersion",jdbc.queryForObject("SELECT version FROM organizations WHERE id=?",Long.class,org),"reasonCode","POLICY_VIOLATION","decisionRef","SYNTHETIC-"+key())),"evidenceRefs",eventEvidence(org),"reason","Synthetic independent evidence")),"NetSensitiveProposal")));}
    Map<String,Object> confirm(Authentication checker,Map<String,Object> proposal){return as(checker,()->governance.confirm(checker,proposal.get("id").toString(),key(),input(encode(Map.of("expectedVersion",proposal.get("version"),"snapshotSha256",proposal.get("snapshotSha256"),"decision","CONFIRM","reason","Synthetic independent confirmation")),"NetSensitiveConfirm")));}






    Map<String,Object> targetDraft(Authentication owner,String org,String purpose,String nominee){var data=stored(jdbc.queryForObject("SELECT data_json FROM organization_applications WHERE target_organization_id=? AND state='APPROVED' ORDER BY created_at LIMIT 1",String.class,org)).deepCopy();((tools.jackson.databind.node.ObjectNode)data).set("evidence",JSON.createArrayNode());var in=new LinkedHashMap<String,Object>();in.put("purpose",purpose);in.put("organizationType","ENTERPRISE");in.put("targetOrganizationId",org);in.put("previousApplicationId",null);in.put("nomineeEmail",nominee);in.put("data",wire(data));return apps.create(owner,key(),input(encode(in),"CreateApplicationInput"));}
    Map<String,Object> attachAndSubmit(Authentication owner,Map<String,Object> draft)throws Exception{String id=draft.get("id").toString();var refs=new ArrayList<Map<String,String>>();var ids=new ArrayList<String>();for(String category:draft.get("purpose").equals("RESTORE")?List.of("REGISTRATION","REPRESENTATIVE_AUTHORITY","RESTORE_REMEDIATION"):List.of("REGISTRATION","REPRESENTATIVE_AUTHORITY")){var file=files.upload(owner,key(),new ResourceRef(ResourceType.ORGANIZATION_APPLICATION,id),FilePurpose.VERIFICATION,new MockMultipartFile("file",category+".pdf","application/pdf",PDF));ids.add(file.fileId());refs.add(Map.of("fileId",file.fileId(),"category",category));}scanFiles(ids.toArray(String[]::new));var data=(tools.jackson.databind.node.ObjectNode)stored(encode(draft.get("data")));data.set("evidence",JSON.valueToTree(refs));var current=apps.detail(owner,id);var saved=apps.update(owner,id,key(),input(encode(Map.of("expectedVersion",current.get("version"),"data",wire(data))),"UpdateApplicationInput"));return apps.transition(owner,id,key(),version(((Number)saved.get("version")).longValue()),true);}
    Map<String,Object> applicationProposal(Authentication maker,Map<String,Object> app){return as(maker,()->governance.propose(maker,key(),input(encode(Map.of("plan",Map.of("action","APPLICATION_DECISION","targetId",app.get("id"),"payload",wire(approval(app,false))),"evidenceRefs",((List<Map<String,Object>>)((Map<?,?>)app.get("data")).get("evidence")).stream().map(e->{var ref=new LinkedHashMap<String,Object>();ref.put("referenceType","FILE");ref.put("referenceId",e.get("fileId"));ref.put("entrySequence",null);return ref;}).toList(),"reason","Synthetic independently checked sensitive application")),"NetSensitiveProposal")));}





    void httpStaleConfirmation(Authentication checker,Map<String,Object> proposal)throws Exception{String email=jdbc.queryForObject("SELECT email FROM users WHERE id=?",String.class,vn.utbridora.auth.operations.WorkflowValues.actor(checker));var client=HttpClient.newBuilder().cookieHandler(new CookieManager(null,CookiePolicy.ACCEPT_ALL)).build();var csrf=json(get(client,"/auth/csrf"));assertEquals(200,post(client,"/auth/login",encode(Map.of("email",email,"password",PASSWORD)),csrf).statusCode());csrf=json(get(client,"/auth/csrf"));var body=Map.of("expectedVersion",proposal.get("version"),"snapshotSha256",proposal.get("snapshotSha256"),"decision","CONFIRM","reason","Synthetic independent HTTP confirmation");var request=HttpRequest.newBuilder(URI.create("http://127.0.0.1:"+port+"/api/v1/admin/sensitive-decisions/"+proposal.get("id")+"/confirmation")).header("Content-Type","application/json").header("Idempotency-Key",key()).header(csrf.get("headerName").asString(),csrf.get("token").asString()).POST(HttpRequest.BodyPublishers.ofString(encode(body))).build();var response=client.send(request,HttpResponse.BodyHandlers.ofString());assertEquals(409,response.statusCode());assertEquals("REVIEW_SNAPSHOT_STALE",json(response).get("errorCode").asString());}
    void scanFiles(String... ids) {
        try(var worker=new FileScanWorker(scans,storage,scanner)) {
            for(int count=0;count<100;count++) {
                if(Arrays.stream(ids).allMatch(id->"CLEAN".equals(jdbc.queryForObject("SELECT scan_status FROM files WHERE id=?",String.class,id))))return;
                assertTrue(worker.runOne(),"The synthetic scanner queue did not progress");
            }
            fail("Synthetic file scan budget exceeded");
        }
    }
    HttpResponse<String> get(HttpClient c,String path) throws Exception {return c.send(HttpRequest.newBuilder(URI.create("http://127.0.0.1:"+port+"/api/v1"+path)).GET().build(),HttpResponse.BodyHandlers.ofString());}
    HttpResponse<String> post(HttpClient c,String path,String body,JsonNode csrf) throws Exception {var b=HttpRequest.newBuilder(URI.create("http://127.0.0.1:"+port+"/api/v1"+path)).header("Content-Type","application/json");if(csrf!=null)b.header(csrf.get("headerName").asString(),csrf.get("token").asString());return c.send(b.POST(HttpRequest.BodyPublishers.ofString(body)).build(),HttpResponse.BodyHandlers.ofString());}
    static JsonNode json(HttpResponse<String> r) {return stored(r.body());}
    static void assertCode(int status,String code,org.junit.jupiter.api.function.Executable operation) {var e=assertThrows(OperationFailure.class,operation);assertEquals(status,e.status);assertEquals(code,e.code);}
    public static class Cleanup extends org.springframework.test.context.support.AbstractTestExecutionListener {
        @Override public int getOrder() {return 0;}
        @Override public void afterTestClass(TestContext ignored) throws IOException {
            // Runs after the standard DirtiesContext listener has stopped the application.
            MYSQL.stop();MAIL.stop();CLAMD.stop();
            try(var paths=Files.walk(ROOT)){for(var p:paths.sorted(Comparator.reverseOrder()).toList())Files.delete(p);}
        }
    }

    // Shared scenario used by onboarding and explicit partner-grant tests.
    void batchTwoNomineeWithdrawalMakesProposalStaleThenReplacementAndRestoreAreAtomic()throws Exception{String oldEmail=account(),nomineeEmail=account();var maker=administrator();var checker=administrator();String org=activated(auth(oldEmail),maker,false).get("targetOrganizationId").toString();var old=auth(oldEmail);String previousMandate=jdbc.queryForObject("SELECT id FROM organization_mandates WHERE organization_id=? AND state='ACTIVE'",String.class,org);var nominee=auth(nomineeEmail);var draft=targetDraft(old,org,"CHANGE_REPRESENTATIVE",nomineeEmail);String id=draft.get("id").toString();nominations.consent(nominee,id,key(),input("{\"expectedVersion\":1,\"accepted\":true}","NominationConsentInput"));var submitted=attachAndSubmit(old,draft);var ready=reviewed(maker,submitted);assertCode(409,"SECOND_APPROVAL_REQUIRED",()->as(maker,()->review.decide(maker,id,key(),approval(ready,false))));var pending=applicationProposal(maker,ready);String proof=((Map<?,?>)((List<?>)((Map<?,?>)ready.get("data")).get("evidence")).getFirst()).get("fileId").toString();var context=new vn.utbridora.auth.files.FileReviewContextPort.Context(vn.utbridora.auth.files.FileReviewContextPort.Type.SENSITIVE_DECISION,pending.get("id").toString());assertEquals(proof,as(checker,()->files.metadata(checker,proof,context)).fileId());as(checker,()->{try(var bytes=files.download(checker,proof,"bytes=0-7",context)){assertEquals(8,bytes.length());assertTrue(bytes.partial());return true;}});String outside=jdbc.queryForObject("SELECT e.file_id FROM org_submission_evidence e JOIN organization_applications a ON a.id=e.application_id WHERE a.target_organization_id=? AND a.state='APPROVED' ORDER BY e.file_id LIMIT 1",String.class,org);assertCode(404,"RESOURCE_NOT_FOUND",()->as(checker,()->files.metadata(checker,outside,context)));nominations.consent(nominee,id,key(),input("{\"expectedVersion\":1,\"accepted\":false}","NominationConsentInput"));assertEquals("NEEDS_CHANGES",apps.detail(old,id).get("state"));assertEquals("STALE",confirm(checker,pending).get("state"));assertEquals("ACTIVE",jdbc.queryForObject("SELECT state FROM organization_mandates WHERE id=?",String.class,previousMandate));nominations.consent(nominee,id,key(),input("{\"expectedVersion\":2,\"accepted\":true}","NominationConsentInput"));var latest=apps.detail(old,id);var resubmitted=apps.transition(old,id,key(),version(((Number)latest.get("version")).longValue()),true);var accepted=reviewed(maker,resubmitted);assertEquals("APPLIED",confirm(checker,applicationProposal(maker,accepted)).get("state"));assertEquals("REVOKED",jdbc.queryForObject("SELECT state FROM organization_mandates WHERE id=?",String.class,previousMandate));assertEquals(vn.utbridora.auth.operations.WorkflowValues.actor(auth(nomineeEmail)),jdbc.queryForObject("SELECT subject_user_id FROM organization_mandates WHERE organization_id=? AND state='ACTIVE'",String.class,org));String currentMandate=jdbc.queryForObject("SELECT id FROM organization_mandates WHERE organization_id=? AND state='ACTIVE'",String.class,org);Object validity=jdbc.queryForObject("SELECT valid_until FROM organization_mandates WHERE id=?",java.sql.Timestamp.class,currentMandate);confirm(checker,suspendProposal(maker,org));var restore=attachAndSubmit(auth(oldEmail),targetDraft(auth(oldEmail),org,"RESTORE",null));var restored=reviewed(maker,restore);assertEquals("APPLIED",confirm(checker,applicationProposal(maker,restored)).get("state"));assertEquals("VERIFIED",jdbc.queryForObject("SELECT status FROM organizations WHERE id=?",String.class,org));assertEquals(validity,jdbc.queryForObject("SELECT valid_until FROM organization_mandates WHERE id=?",java.sql.Timestamp.class,currentMandate));assertEquals("REVOKED",jdbc.queryForObject("SELECT state FROM organization_mandates WHERE id=?",String.class,previousMandate));assertEquals(2,jdbc.queryForObject("SELECT COUNT(*) FROM org_application_submissions WHERE application_id=?",Integer.class,id));}
}
