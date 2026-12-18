package vn.utbridora.auth;
import java.time.*;
import java.util.*;
import java.net.http.HttpResponse;
import java.util.concurrent.*;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.ApplicationContext;
import org.springframework.test.context.*;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import vn.utbridora.auth.files.*;
import static org.junit.jupiter.api.Assertions.*;
import static vn.utbridora.auth.operations.WorkflowValues.JSON;
import static vn.utbridora.auth.screening.ScreeningStore.object;
/** Synthetic reviewed mandate/legacy T5 fixture prerequisites in a disposable DB; actual owner APIs thereafter. */
@SpringBootTest(webEnvironment=SpringBootTest.WebEnvironment.RANDOM_PORT,properties={"app.demo.local.enabled=true","DEMO_PASSWORD=Synthetic-week3-test-password-123","app.bootstrap.admin.email=admin@example.test","app.bootstrap.admin.password=Synthetic-week3-admin-password-456","app.t5.placement-delivery.enabled=false","app.collaboration.enabled=true","app.meetings.enabled=true","app.screening.enabled=true","app.screening.worker-enabled=false","app.files.scan.enabled=false","app.onboarding.mail.worker-enabled=false","app.onboarding.activation-events-enabled=false","logging.level.org.springframework.jdbc.core=INFO"})
@ActiveProfiles("local") @TestInstance(TestInstance.Lifecycle.PER_CLASS)
class ScreeningIT {
    @Test void assignmentAmendmentChangesOnlyGrantedCapabilitiesAndRechecksRootBeforeReplay()throws Exception {
        makePlan("INTERVIEW",null);String grant=f.jdbc.queryForObject("SELECT id FROM screening_assignments WHERE plan_id=?",String.class,plan);
        var update=object("expectedVersion",1,"capabilities",List.of("INTERVIEW"),"effectiveFrom",now.minusSeconds(10),"effectiveUntil",close.minusSeconds(30),"reasonCode","DUTIES_CHANGED","decisionRef","Synthetic reviewed interviewer-only duty");
        String original=f.jdbc.queryForObject("SELECT permission_ceiling_json FROM organization_mandates WHERE id=?",String.class,mandate);
        try {
            assertEquals(404,call(assessor,"PUT","/assignments/"+grant,update,key()).statusCode());
            var expanded=new LinkedHashMap<>(update);expanded.put("effectiveUntil",close.plusSeconds(1));assertEquals(422,call(manager,"PUT","/assignments/"+grant,expanded,key()).statusCode());
            expanded=new LinkedHashMap<>(update);expanded.put("userId",primary);assertEquals(400,call(manager,"PUT","/assignments/"+grant,expanded,key()).statusCode());
            long before=f.jdbc.queryForObject("SELECT security_version FROM users WHERE id=?",Long.class,id(4));String operation=key();
            ok(call(manager,"PUT","/assignments/"+grant,update,operation),200);ok(call(manager,"PUT","/assignments/"+grant,update,operation),200);
            assertEquals(2,version("screening_assignments",grant));assertEquals(before+1,f.jdbc.queryForObject("SELECT security_version FROM users WHERE id=?",Long.class,id(4)));
            assertEquals(401,call(assessor,"GET","/plans/"+plan,null,null).statusCode());assessor=f.hr=f.login("hr@example.test");
            var options=call(assessor,"GET","/plans/"+plan+"/options",null,null);assertEquals(200,options.statusCode(),options.body());var caps=JSON.readTree(options.body()).get("capabilities");assertEquals(1,caps.size());assertEquals("INTERVIEW",caps.get(0).asString());
            assertEquals(409,call(manager,"PUT","/assignments/"+grant,update,key()).statusCode());
            assertEquals(1,f.jdbc.queryForObject("SELECT COUNT(*) FROM audit_logs WHERE action='CAPABILITY_AMENDED' AND resource_id=?",Integer.class,grant));
            f.jdbc.update("UPDATE organization_mandates SET permission_ceiling_json=JSON_ARRAY('SCREENING_MANAGE') WHERE id=?",mandate);
            assertEquals(404,call(manager,"PUT","/assignments/"+grant,update,operation).statusCode());
        } finally {f.jdbc.update("UPDATE organization_mandates SET permission_ceiling_json=? WHERE id=?",original,mandate);assessor=f.hr=f.login("hr@example.test");}
    }
    static class ScanFixture {static final org.testcontainers.containers.GenericContainer<?> CLAMD=vn.utbridora.auth.support.ClamdFixture.start();}
    @DynamicPropertySource static void db(DynamicPropertyRegistry p){database(p,true);}
    static void database(DynamicPropertyRegistry p,boolean scan){EnterpriseProposalIT.database(p);if(scan){p.add("app.files.scan.host",ScanFixture.CLAMD::getHost);p.add("app.files.scan.port",()->ScanFixture.CLAMD.getMappedPort(3310));}else{p.add("app.files.scan.host",()->"127.0.0.1");p.add("app.files.scan.port",()->9);}}
    @Autowired ApplicationContext context;@LocalServerPort int port;@MockitoBean(name="placementClock") Clock placementClock;
    @Autowired FileScanService scans;@Autowired FileStorage storage;@Autowired FileScanner scanner;
    EnterpriseProposalIT f;EnterpriseProposalIT.Session manager,assessor,student;String primary,mandate,plan,screenCase,template;Instant now,activity,decision,close;
    static String key(){return UUID.randomUUID().toString();}static String id(int n){return EnterpriseProposalIT.id(n);}
    @BeforeAll void setup()throws Exception{vn.utbridora.auth.support.QuietSql.apply();f=new EnterpriseProposalIT();context.getAutowireCapableBeanFactory().autowireBean(f);f.port=port;f.placementClock=placementClock;f.setup();primary=f.jdbc.queryForObject("SELECT id FROM users WHERE email='coordinator@example.test'",String.class);manager=f.coordinator;assessor=f.hr;student=f.student;mandate=syntheticReviewedMandate();}
    String syntheticReviewedMandate(){String app=key(),root=key(),policy=f.jdbc.queryForObject("SELECT policy_version FROM org_verification_policies ORDER BY policy_version LIMIT 1",String.class);String hash=vn.utbridora.auth.operations.OperationLedger.payloadHash(List.of(app,"synthetic reviewed authority prerequisite"));f.jdbc.update("INSERT INTO organization_applications(id,owner_user_id,purpose,organization_type,target_organization_id,state,version,submission_no,identity_fingerprint,data_json,policy_version,missing_fields_json,created_at,updated_at) VALUES(?,?,'JOIN_REPRESENTATIVE','ENTERPRISE',?,'APPROVED',3,1,?,'{}',?,'[]',UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))",app,primary,id(12),hash,policy);f.jdbc.update("INSERT INTO org_application_submissions(application_id,submission_no,application_version,snapshot_json,snapshot_sha256,submitted_by,submitted_at) VALUES(?,1,2,'{}',?,?,UTC_TIMESTAMP(6))",app,hash,primary);f.jdbc.update("INSERT INTO organization_mandates(id,organization_id,subject_user_id,kind,state,source_application_id,source_submission_no,granted_by,decision_ref,valid_from,valid_until,permission_ceiling_json,profile_field_ceiling_json) VALUES(?,?,?,'ENTERPRISE_PRIMARY','ACTIVE',?,1,?,'SYNTHETIC_REVIEWED_SCREENING_ROOT',DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 DAY),DATE_ADD(UTC_TIMESTAMP(6),INTERVAL 1 DAY),?,'[]')",root,id(12),primary,app,id(1),JSON.writeValueAsString(List.of("SCREENING_MANAGE","SCREENING_DELEGATE","SCREENING_TEMPLATE_MANAGE","SCREENING_INTERVIEW","SCREENING_ASSESS")));return root;}
    @BeforeEach void fixture(){f.fixture();f.share();now=Instant.now().truncatedTo(java.time.temporal.ChronoUnit.SECONDS);activity=now.plusSeconds(1200);decision=now.plusSeconds(3300);close=now.plusSeconds(3400);plan=screenCase=template=null;}
    private List<String> chatPolicyBefore;
    @AfterEach void cleanup(){try{f.cleanup();}finally{if(chatPolicyBefore!=null){
        // Restore the absent baseline row only in this disposable Testcontainers DB.
        // Legacy fixture consent requests intentionally expect the default policy v0.
        f.jdbc.update("DELETE FROM school_sharing_policies WHERE school_org_id=? AND term_id=?",id(11),id(21));chatPolicyBefore=null;
    }}}
    HttpResponse<String> call(EnterpriseProposalIT.Session who,String method,String path,Object body,String k)throws Exception{return f.http(who,method,"/screening"+path,body==null?null:JSON.writeValueAsString(body),null,k,true);}
    Map<String,Object> ok(HttpResponse<String> r,int status){assertEquals(status,r.statusCode(),r.body());return JSON.readValue(r.body(),Map.class);}
    Map<String,Object> reason(long v){return Map.of("expectedVersion",v,"reasonCode","REVIEWED","decisionRef","synthetic-screening-review");}
    long version(String table,String resource){return f.jdbc.queryForObject("SELECT version FROM "+table+" WHERE id=?",Long.class,resource);}
    long proposalVersion(){return version("proposal_items",f.f.proposalId());}
    Map<String,Object> templateInput(String mode){return object("title","Synthetic written assessment","instructions","Explain your implementation and evidence.","durationMinutes",15,"answerMode",mode,"criteria",List.of("Reasoning","Implementation evidence"),"enterpriseOrgId",id(12),"schoolOrgId",id(11));}
    Map<String,Object> planInput(String method){return object("cooperationId",f.f.cooperation().cooperationId(),"method",method,"opensAt",now.minusSeconds(60),"activityClosesAt",activity,"decisionDueAt",decision,"closesAt",close,"templateId",template,"rubric",List.of("Evidence and reasoning"));}
    void makePlan(String method,String mode)throws Exception{makePlan(method,mode,"EACH_ROUND");}
    void makePlan(String method,String mode,String progression)throws Exception{if(method.equals("WRITTEN")){template=ok(call(manager,"POST","/templates",templateInput(mode),key()),201).get("id").toString();ok(call(manager,"POST","/templates/"+template+"/publish",reason(1),key()),200);}var planBody=new LinkedHashMap<>(planInput(method));planBody.put("progressionMode",progression);plan=ok(call(manager,"POST","/plans",planBody,key()),201).get("id").toString();ok(call(manager,"POST","/plans/"+plan+"/assignments",Map.of("userId",id(4),"capabilities",List.of("MANAGE","ASSESS","INTERVIEW"),"effectiveFrom",now.minusSeconds(10),"effectiveUntil",close,"decisionRef","synthetic delegated assessment"),key()),201);assessor=f.hr=f.login("hr@example.test");ok(call(manager,"POST","/plans/"+plan+"/publish",reason(1),key()),200);}
    void invite()throws Exception{screenCase=ok(call(manager,"POST","/plans/"+plan+"/cases",Map.of("proposalItemId",f.f.proposalId(),"expectedProposalVersion",proposalVersion(),"planVersion",version("screening_plans",plan)),key()),201).get("id").toString();}
    void confirm()throws Exception{ok(call(student,"POST","/cases/"+screenCase+"/respond",Map.of("expectedVersion",version("screening_cases",screenCase),"decision","ACCEPT"),key()),200);}
    String start()throws Exception{return ok(call(student,"POST","/cases/"+screenCase+"/attempts:start",Map.of("expectedVersion",version("screening_cases",screenCase)),key()),200).get("id").toString();}
    Map<String,Object> answer(String attempt,String text){return Map.of("expectedVersion",version("screening_attempts",attempt),"answer",Map.of("kind","TEXT","text",text));}
    void finalAnswer(String attempt,String text)throws Exception{ok(call(student,"POST","/attempts/"+attempt+"/submit",answer(attempt,text),key()),200);}
    String grade(String outcome)throws Exception{String draft=f.jdbc.queryForObject("SELECT draft_result_id FROM screening_cases WHERE id=?",String.class,screenCase);var body=object("expectedCaseVersion",version("screening_cases",screenCase),"expectedResultVersion",draft==null?0:version("screening_results",draft),"outcome",outcome,"feedback","Candidate-safe feedback","internalNote","PRIVATE-ASSESSOR-NOTE");return ok(call(assessor,"PUT","/cases/"+screenCase+"/result-draft",body,key()),200).get("id").toString();}
    void publish(String result)throws Exception{ok(call(assessor,"POST","/cases/"+screenCase+"/result:publish",Map.of("expectedCaseVersion",version("screening_cases",screenCase),"expectedResultVersion",version("screening_results",result),"reasonCode","REVIEWED","decisionRef","synthetic publication"),key()),200);}
    int acceptT5()throws Exception{return f.http(assessor,"PATCH","/enterprise/proposals/"+f.f.proposalId()+"/decision",JSON.writeValueAsString(object("expectedVersion",proposalVersion(),"decision","ACCEPT","reasonCode",null)),id(12),key(),true).statusCode();}
    @Test void writtenWorkflowGuardsPrivacyTimerPassAndT5()throws Exception{makePlan("WRITTEN","TEXT");assertEquals(409,acceptT5());invite();confirm();String attempt=start();String before=f.jdbc.queryForObject("SELECT submit_by FROM screening_attempts WHERE id=?",String.class,attempt);assertEquals(attempt,start());assertEquals(before,f.jdbc.queryForObject("SELECT submit_by FROM screening_attempts WHERE id=?",String.class,attempt));ok(call(student,"PUT","/attempts/"+attempt+"/draft",answer(attempt,"PRIVATE-STUDENT-DRAFT"),key()),200);assertEquals(404,call(assessor,"GET","/attempts/"+attempt,null,null).statusCode());assertFalse(call(assessor,"GET","/attempts/"+attempt+"/submissions",null,null).body().contains("PRIVATE-STUDENT-DRAFT"));finalAnswer(attempt,"Final implementation evidence");String result=grade("PASS");assertEquals(404,call(student,"GET","/cases/"+screenCase+"/result",null,null).statusCode());assertEquals(404,call(student,"GET","/cases/"+screenCase+"/result-draft",null,null).statusCode());publish(result);var response=call(student,"GET","/cases/"+screenCase+"/result",null,null);assertEquals(200,response.statusCode());assertFalse(response.body().contains("PRIVATE-ASSESSOR-NOTE"));assertFalse(response.body().contains("internalNote"));assertTrue(response.body().contains("\"effectiveForDecision\":true"));assertEquals(200,acceptT5());assertEquals(409,call(assessor,"POST","/cases/"+screenCase+"/result-corrections",Map.of("expectedCaseVersion",version("screening_cases",screenCase),"expectedResultVersion",version("screening_results",result),"reasonCode","REVIEWED","decisionRef","review","reason","Changed after accepted"),key()).statusCode());}
    @Test void supplementKeepsFinalHistoryAndNeverRestartsTimer()throws Exception{makePlan("WRITTEN","TEXT");invite();confirm();String attempt=start();String initialDue=f.jdbc.queryForObject("SELECT submit_by FROM screening_attempts WHERE id=?",String.class,attempt);finalAnswer(attempt,"Immutable first final");String first=f.jdbc.queryForObject("SELECT id FROM screening_submissions WHERE attempt_id=?",String.class,attempt);var request=Map.of("expectedVersion",version("screening_attempts",attempt),"expectedCaseVersion",version("screening_cases",screenCase),"submissionId",first,"dueAt",now.plusSeconds(1000),"comment","Add implementation evidence");var result=call(assessor,"POST","/attempts/"+attempt+"/supplements",request,key());ok(result,200);assertFalse(result.body().contains("answer"));String resumeKey=key();var resume=Map.of("expectedVersion",version("screening_attempts",attempt),"expectedCaseVersion",version("screening_cases",screenCase));String resumed=call(student,"POST","/attempts/"+attempt+"/supplements:resume",resume,resumeKey).body();assertEquals(resumed,call(student,"POST","/attempts/"+attempt+"/supplements:resume",resume,resumeKey).body());finalAnswer(attempt,"Immutable supplemented final");var history=call(assessor,"GET","/attempts/"+attempt+"/submissions",null,null);assertTrue(history.body().contains("Immutable first final"));assertTrue(history.body().contains("Immutable supplemented final"));assertEquals(2,f.jdbc.queryForObject("SELECT COUNT(*) FROM screening_submissions WHERE attempt_id=?",Integer.class,attempt));assertEquals(initialDue,f.jdbc.queryForObject("SELECT submit_by FROM screening_attempts WHERE id=?",String.class,attempt));}
    @Test void resultCorrectionPreservesPublishedSnapshotAndBlocksAcceptUntilNewPass()throws Exception{makePlan("WRITTEN","TEXT");invite();confirm();String attempt=start();finalAnswer(attempt,"Published evidence");String first=grade("PASS");publish(first);var snapshot=f.jdbc.queryForMap("SELECT * FROM screening_results WHERE id=?",first);var correction=Map.of("expectedCaseVersion",version("screening_cases",screenCase),"expectedResultVersion",version("screening_results",first),"reasonCode","REASSESS","decisionRef","synthetic review","reason","Additional evidence requires manual reconsideration");String key=key();String next=ok(call(assessor,"POST","/cases/"+screenCase+"/result-corrections",correction,key),201).get("id").toString();assertEquals(next,ok(call(assessor,"POST","/cases/"+screenCase+"/result-corrections",correction,key),201).get("id"));assertEquals(409,acceptT5());String visible=call(student,"GET","/cases/"+screenCase+"/result",null,null).body();assertTrue(visible.contains("\"correctionPending\":true"));assertTrue(visible.contains("\"effectiveForDecision\":false"));assertFalse(visible.contains("internalNote"));assertEquals(next,grade("FAIL"));publish(next);assertEquals(snapshot,f.jdbc.queryForMap("SELECT * FROM screening_results WHERE id=?",first));assertEquals(first,f.jdbc.queryForObject("SELECT supersedes_result_id FROM screening_results WHERE id=?",String.class,next));assertTrue(call(student,"GET","/cases/"+screenCase+"/result",null,null).body().contains("\"outcome\":\"FAIL\""));assertEquals(409,acceptT5());}
    @Test void closeAndReplacementNeverRestoreLegacyAccept()throws Exception{makePlan("INTERVIEW",null);invite();String original=plan;ok(call(manager,"POST","/plans/"+plan+"/close",reason(version("screening_plans",plan)),key()),200);assertEquals(409,acceptT5());assertEquals("CANCELLED",f.jdbc.queryForObject("SELECT state FROM screening_cases WHERE id=?",String.class,screenCase));makePlan("INTERVIEW",null);assertEquals(409,acceptT5());assertEquals(original,f.jdbc.queryForObject("SELECT origin_plan_id FROM screening_requirements WHERE proposal_item_id=?",String.class,f.f.proposalId()));assertEquals(plan,f.jdbc.queryForObject("SELECT required_plan_id FROM screening_requirements WHERE proposal_item_id=?",String.class,f.f.proposalId()));assertNull(f.jdbc.queryForObject("SELECT current_case_id FROM screening_requirements WHERE proposal_item_id=?",String.class,f.f.proposalId()));invite();assertEquals(2,f.jdbc.queryForObject("SELECT round_no FROM screening_cases WHERE id=?",Integer.class,screenCase));}
    @Test void newSharedProposalBindsToPublishedPlanAtomically()throws Exception{f.fixture();makePlan("INTERVIEW",null);assertEquals(0,f.jdbc.queryForObject("SELECT COUNT(*) FROM screening_requirements WHERE proposal_item_id=?",Integer.class,f.f.proposalId()));f.share();assertEquals(1,f.jdbc.queryForObject("SELECT COUNT(*) FROM screening_requirements WHERE proposal_item_id=?",Integer.class,f.f.proposalId()));assertEquals(409,acceptT5());}
    @Test void explicitMandateNoSelfGrantAndDraftTemplateIsolation()throws Exception{assertEquals(404,call(assessor,"POST","/plans",planInput("INTERVIEW"),key()).statusCode());plan=ok(call(manager,"POST","/plans",planInput("INTERVIEW"),key()),201).get("id").toString();assertEquals(403,call(manager,"POST","/plans/"+plan+"/assignments",Map.of("userId",primary,"capabilities",List.of("ASSESS"),"effectiveFrom",now,"effectiveUntil",close,"decisionRef","self grant forbidden"),key()).statusCode());template=ok(call(manager,"POST","/templates",templateInput("TEXT"),key()),201).get("id").toString();assertEquals(404,call(student,"GET","/templates/"+template,null,null).statusCode());ok(call(manager,"POST","/templates/"+template+"/publish",reason(1),key()),200);var update=new LinkedHashMap<>(templateInput("TEXT"));update.remove("enterpriseOrgId");update.remove("schoolOrgId");update.put("expectedVersion",2);assertEquals(409,call(manager,"PUT","/templates/"+template,update,key()).statusCode());assertEquals(404,call(f.school,"GET","/plans/"+plan,null,null).statusCode());}
    @Test void sourceRevocationNeverAutoSubmitsOrFails()throws Exception{makePlan("WRITTEN","TEXT");invite();confirm();String attempt=start();ok(call(student,"PUT","/attempts/"+attempt+"/draft",answer(attempt,"Private unfinished evidence"),key()),200);String consent=f.jdbc.queryForObject("SELECT consent_id FROM profile_shares WHERE id=(SELECT share_id FROM proposal_items WHERE id=?)",String.class,f.f.proposalId());long lineage=f.jdbc.queryForObject("SELECT version FROM student_consent_lineages WHERE student_user_id=? AND school_org_id=? AND term_id=? AND recipient_org_id=?",Long.class,id(6),id(11),id(21),id(12));f.consents.revoke(f.as(6),consent,key(),new vn.utbridora.auth.modules.student.application.StudentConsentService.Revoke(lineage,"WITHDRAWN"));assertEquals(409,call(student,"POST","/attempts/"+attempt+"/submit",answer(attempt,"Late content"),key()).statusCode());context.getBean(vn.utbridora.auth.screening.ScreeningExpiry.class).expire();assertEquals("CANCELLED",f.jdbc.queryForObject("SELECT state FROM screening_cases WHERE id=?",String.class,screenCase));assertEquals(0,f.jdbc.queryForObject("SELECT COUNT(*) FROM screening_submissions WHERE attempt_id=?",Integer.class,attempt));assertEquals(0,f.jdbc.queryForObject("SELECT COUNT(*) FROM screening_results WHERE screening_case_id=?",Integer.class,screenCase));assertEquals("SHARED",f.jdbc.queryForObject("SELECT state FROM proposal_items WHERE id=?",String.class,f.f.proposalId()));}
    @Test void publishAndT5AcceptRaceSerializesUnderCooperation()throws Exception{plan=ok(call(manager,"POST","/plans",planInput("INTERVIEW"),key()),201).get("id").toString();String reservation=f.jdbc.queryForObject("SELECT reservation_until FROM proposal_items WHERE id=?",String.class,f.f.proposalId());try(var pool=Executors.newFixedThreadPool(2)){var calls=pool.invokeAll(List.<Callable<Integer>>of(()->call(manager,"POST","/plans/"+plan+"/publish",reason(1),key()).statusCode(),this::acceptT5));assertEquals(200,calls.get(0).get());int decision=calls.get(1).get();assertTrue(Set.of(200,409).contains(decision));assertEquals(decision==200?0:1,f.jdbc.queryForObject("SELECT COUNT(*) FROM screening_requirements WHERE proposal_item_id=?",Integer.class,f.f.proposalId()));}assertEquals(reservation,f.jdbc.queryForObject("SELECT reservation_until FROM proposal_items WHERE id=?",String.class,f.f.proposalId()));}

    String upload(String attempt,byte[] bytes){return f.files.upload(f.as(6),key(),new FileContracts.ResourceRef(FileContracts.ResourceType.ASSESSMENT_ATTEMPT,attempt),FileContracts.FilePurpose.ASSESSMENT_ANSWER,new org.springframework.mock.web.MockMultipartFile("file","assessment.pdf","application/pdf",bytes)).fileId();}
    void scan(String file){try(var worker=new FileScanWorker(scans,storage,scanner)){for(int i=0;i<20&&"PENDING".equals(f.jdbc.queryForObject("SELECT scan_status FROM files WHERE id=?",String.class,file));i++)assertTrue(worker.runOne());}}
    Map<String,Object> fileAnswer(String attempt,String... ids){return Map.of("expectedVersion",version("screening_attempts",attempt),"answer",Map.of("kind","FILES","fileIds",List.of(ids),"note","Evidence"));}
    @Test void pendingAndRejectedFilesAreAtomicAndPrivateUntilFinal()throws Exception{
        makePlan("WRITTEN","FILES");invite();confirm();String attempt=start();String clean=upload(attempt,"%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\n%%EOF\n".getBytes(java.nio.charset.StandardCharsets.UTF_8));scan(clean);String pending=upload(attempt,"%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\n%%EOF\n".getBytes(java.nio.charset.StandardCharsets.UTF_8));String command=key();var input=fileAnswer(attempt,clean,pending);
        assertEquals(409,call(student,"POST","/attempts/"+attempt+"/submit",input,command).statusCode());assertEquals(0,f.jdbc.queryForObject("SELECT COUNT(*) FROM screening_submissions WHERE attempt_id=?",Integer.class,attempt));assertEquals(0,f.jdbc.queryForObject("SELECT COUNT(*) FROM screening_submission_files WHERE file_id=?",Integer.class,clean));
        assertEquals(404,f.http(assessor,"GET","/files/"+clean+"/metadata",null,null,null,true).statusCode());scan(pending);ok(call(student,"POST","/attempts/"+attempt+"/submit",input,command),200);ok(call(student,"POST","/attempts/"+attempt+"/submit",input,command),200);assertEquals(1,f.jdbc.queryForObject("SELECT COUNT(*) FROM screening_submissions WHERE attempt_id=?",Integer.class,attempt));assertEquals(200,f.http(assessor,"GET","/files/"+clean+"/metadata",null,null,null,true).statusCode());assertEquals(404,f.http(manager,"GET","/files/"+clean+"/metadata",null,null,null,true).statusCode());
        String finalId=f.jdbc.queryForObject("SELECT id FROM screening_submissions WHERE attempt_id=?",String.class,attempt);ok(call(assessor,"POST","/attempts/"+attempt+"/supplements",Map.of("expectedVersion",version("screening_attempts",attempt),"expectedCaseVersion",version("screening_cases",screenCase),"submissionId",finalId,"dueAt",now.plusSeconds(1000),"comment","Replace unsafe evidence"),key()),200);ok(call(student,"POST","/attempts/"+attempt+"/supplements:resume",Map.of("expectedVersion",version("screening_attempts",attempt),"expectedCaseVersion",version("screening_cases",screenCase)),key()),200);
        var sample=new java.io.ByteArrayOutputStream();sample.write("%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\n%%EOF\n".getBytes(java.nio.charset.StandardCharsets.UTF_8));sample.write(vn.utbridora.auth.support.ClamdFixture.eicar());String rejected=upload(attempt,sample.toByteArray());scan(rejected);assertEquals("REJECTED",f.jdbc.queryForObject("SELECT scan_status FROM files WHERE id=?",String.class,rejected));assertEquals(409,call(student,"POST","/attempts/"+attempt+"/submit",fileAnswer(attempt,clean,rejected),key()).statusCode());assertEquals(1,f.jdbc.queryForObject("SELECT COUNT(*) FROM screening_submissions WHERE attempt_id=?",Integer.class,attempt));assertEquals(0,f.jdbc.queryForObject("SELECT COUNT(*) FROM screening_submission_files WHERE file_id=?",Integer.class,rejected));
    }
    @Test void foreignAttemptFileCannotBindAndUrlModeRejectsUnsafeSchemes()throws Exception{
        makePlan("WRITTEN","FILES");invite();confirm();String first=start(),foreign=upload(first,"%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\n%%EOF\n".getBytes(java.nio.charset.StandardCharsets.UTF_8));scan(foreign);ok(call(student,"POST","/cases/"+screenCase+"/withdraw",reason(version("screening_cases",screenCase)),key()),200);invite();confirm();String second=start();assertEquals(422,call(student,"POST","/attempts/"+second+"/submit",fileAnswer(second,foreign),key()).statusCode());assertEquals(0,f.jdbc.queryForObject("SELECT COUNT(*) FROM screening_submissions WHERE attempt_id=?",Integer.class,second));
        assertEquals(400,call(student,"POST","/attempts/"+second+"/submit",Map.of("expectedVersion",1,"answer",Map.of("kind","URL","url","javascript:alert(1)","note","Unsafe")),key()).statusCode());
    }
    @Test void serverDeadlineExpiresWithoutSubmittingDraftOrChangingT5()throws Exception{
        makePlan("WRITTEN","TEXT");invite();confirm();String attempt=start();ok(call(student,"PUT","/attempts/"+attempt+"/draft",answer(attempt,"Unfinished private draft"),key()),200);f.jdbc.update("UPDATE screening_attempts SET submit_by=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 SECOND) WHERE id=?",attempt);assertEquals(409,call(student,"POST","/attempts/"+attempt+"/submit",answer(attempt,"Late final"),key()).statusCode());context.getBean(vn.utbridora.auth.screening.ScreeningExpiry.class).expire();assertEquals("EXPIRED",f.jdbc.queryForObject("SELECT state FROM screening_cases WHERE id=?",String.class,screenCase));assertEquals("EXPIRED",f.jdbc.queryForObject("SELECT state FROM screening_attempts WHERE id=?",String.class,attempt));assertEquals(0,f.jdbc.queryForObject("SELECT COUNT(*) FROM screening_submissions WHERE attempt_id=?",Integer.class,attempt));assertEquals("SHARED",f.jdbc.queryForObject("SELECT state FROM proposal_items WHERE id=?",String.class,f.f.proposalId()));assertEquals(409,acceptT5());
    }
    @Test void assignmentRevocationAndParentExpiryImmediatelyRemoveAccess()throws Exception{
        makePlan("WRITTEN","TEXT");invite();confirm();String attempt=start();finalAnswer(attempt,"Final evidence");String grant=f.jdbc.queryForObject("SELECT id FROM screening_assignments WHERE plan_id=?",String.class,plan);long beforeSecurity=f.jdbc.queryForObject("SELECT security_version FROM users WHERE id=?",Long.class,id(4));String revokeKey=key();var revokeInput=reason(version("screening_assignments",grant));ok(call(manager,"POST","/assignments/"+grant+"/revoke",revokeInput,revokeKey),200);ok(call(manager,"POST","/assignments/"+grant+"/revoke",revokeInput,revokeKey),200);assertEquals(beforeSecurity+1,f.jdbc.queryForObject("SELECT security_version FROM users WHERE id=?",Long.class,id(4)));assertEquals(401,call(assessor,"GET","/attempts/"+attempt,null,null).statusCode());assessor=f.hr=f.login("hr@example.test");assertEquals(404,call(assessor,"GET","/attempts/"+attempt,null,null).statusCode());assertEquals(404,call(assessor,"PUT","/cases/"+screenCase+"/result-draft",object("expectedCaseVersion",version("screening_cases",screenCase),"expectedResultVersion",0,"outcome","PASS","feedback","Denied","internalNote",null),key()).statusCode());assertEquals(200,call(manager,"GET","/plans/"+plan,null,null).statusCode());
        f.jdbc.update("UPDATE organization_mandates SET valid_until=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 SECOND) WHERE id=?",mandate);assertEquals(404,call(manager,"GET","/plans/"+plan,null,null).statusCode());assertEquals(200,call(student,"GET","/attempts/"+attempt,null,null).statusCode());f.jdbc.update("UPDATE organization_mandates SET valid_until=DATE_ADD(UTC_TIMESTAMP(6),INTERVAL 1 DAY) WHERE id=?",mandate);
    }
    @Test void optionPickersRespectCapabilityAndFinalCursorBindsToUserAndScope()throws Exception{
        makePlan("WRITTEN","TEXT");invite();confirm();String attempt=start();finalAnswer(attempt,"First final");String finalId=f.jdbc.queryForObject("SELECT id FROM screening_submissions WHERE attempt_id=?",String.class,attempt);ok(call(assessor,"POST","/attempts/"+attempt+"/supplements",Map.of("expectedVersion",version("screening_attempts",attempt),"expectedCaseVersion",version("screening_cases",screenCase),"submissionId",finalId,"dueAt",now.plusSeconds(1000),"comment","More evidence"),key()),200);ok(call(student,"POST","/attempts/"+attempt+"/supplements:resume",Map.of("expectedVersion",version("screening_attempts",attempt),"expectedCaseVersion",version("screening_cases",screenCase)),key()),200);finalAnswer(attempt,"Second final");var page=ok(call(student,"GET","/attempts/"+attempt+"/submissions?limit=1",null,null),200);String cursor=page.get("nextCursor").toString();assertEquals(400,call(assessor,"GET","/attempts/"+attempt+"/submissions?cursor="+cursor,null,null).statusCode());assertEquals(200,call(student,"GET","/attempts/"+attempt+"/submissions?cursor="+cursor,null,null).statusCode());f.jdbc.update("UPDATE collaboration_page_cursors SET expires_at=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 SECOND) WHERE id=?",cursor);assertEquals(410,call(student,"GET","/attempts/"+attempt+"/submissions?cursor="+cursor,null,null).statusCode());assertEquals(404,call(student,"GET","/manage-scopes/"+f.f.cooperation().cooperationId()+"/template-options",null,null).statusCode());assertEquals(404,call(assessor,"GET","/templates?enterpriseOrgId="+id(12)+"&schoolOrgId="+id(11),null,null).statusCode());assertEquals(200,call(assessor,"GET","/plans/"+plan+"/template-options",null,null).statusCode());assertFalse(call(assessor,"GET","/plans/"+plan+"/template-options",null,null).body().contains("instructions"));assertTrue(call(manager,"GET","/plans/"+plan+"/delegation-context",null,null).body().contains("allowedCapabilities"));
    }

    @Test void parallelReceiptCreationUsesCurrentReadAfterDuplicateInsert()throws Exception{
        var page=context.getBean(vn.utbridora.auth.collaboration.CollaborationPageCursors.class);var manager=context.getBean(org.springframework.transaction.PlatformTransactionManager.class);var auth=f.as(6);var barrier=new CyclicBarrier(2);String scope=key();
        try(var pool=Executors.newFixedThreadPool(2)){var work=(Callable<String>)()->new org.springframework.transaction.support.TransactionTemplate(manager).execute(status->{f.jdbc.queryForObject("SELECT COUNT(*) FROM collaboration_page_cursors WHERE scope_id=?",Integer.class,scope);try{barrier.await(5,TimeUnit.SECONDS);}catch(Exception e){throw new IllegalStateException(e);}return page.next(auth,"ASSESSMENT_FINALS",scope,"","1");});var results=pool.invokeAll(List.of(work,work));assertEquals(results.get(0).get(10,TimeUnit.SECONDS),results.get(1).get(10,TimeUnit.SECONDS));assertEquals(1,f.jdbc.queryForObject("SELECT COUNT(*) FROM collaboration_page_cursors WHERE scope_id=?",Integer.class,scope));}
    }

    @Test void parallelScreeningMessagesReplayOnceUnderCaseBoundary()throws Exception{
        makePlan("INTERVIEW",null);invite();confirm();String room=ok(f.http(student,"GET","/collaboration/conversations?ownerType=SCREENING_CASE&ownerId="+screenCase,null,null,null,true),200).get("id").toString();String operation=key();String body=JSON.writeValueAsString(object("clientMessageId",key(),"text","Concurrent Screening message","fileIds",List.of(),"resourceRef",null,"replyToMessageId",null,"mentionUserIds",List.of()));
        try(var pool=Executors.newFixedThreadPool(2)){var work=(Callable<String>)()->ok(f.http(student,"POST","/collaboration/conversations/"+room+"/messages",body,null,operation,true),201).get("id").toString();var results=pool.invokeAll(List.of(work,work));assertEquals(results.get(0).get(20,TimeUnit.SECONDS),results.get(1).get(20,TimeUnit.SECONDS));assertEquals(1,f.jdbc.queryForObject("SELECT COUNT(*) FROM collaboration_messages WHERE conversation_id=?",Integer.class,room));assertEquals(3,f.jdbc.queryForObject("SELECT COUNT(*) FROM collaboration_recipient_events WHERE conversation_id=? AND event_type='MESSAGE_CREATED'",Integer.class,room));}
    }

    void chatShareName(){
        chatShareIdentity(List.of("displayName"));
    }
    void chatShareIdentity(List<String> identityFields){
        var policies=context.getBean(vn.utbridora.auth.modules.cooperation.application.SchoolSharingPolicyService.class);var before=policies.get(f.as(2),id(21));assertEquals(0,before.version());chatPolicyBefore=before.allowedFields();
        var fields=new ArrayList<>(List.of("majorCode","skills","projects"));fields.addAll(identityFields);var policy=policies.update(f.as(2),id(21),key(),new vn.utbridora.auth.modules.cooperation.application.SchoolSharingPolicyService.Update(before.version(),fields));
        var item=f.proposals.item(f.f.proposalId());long lineage=f.jdbc.queryForObject("SELECT version FROM student_consent_lineages WHERE student_user_id=? AND term_id=? AND recipient_org_id=?",Long.class,id(6),id(21),id(12));
        var consent=f.consents.grant(f.as(6),key(),new vn.utbridora.auth.modules.student.application.StudentConsentService.GrantConsent(item.invitationId(),"INTERNSHIP_SELECTION",fields,Instant.now().plusSeconds(3600),"demo-consent-v1",policy.version(),lineage));
        f.shares.grant(f.as(2),item.proposalItemId(),key(),new vn.utbridora.auth.modules.cooperation.application.ProfileShareService.GrantProfileShare(item.proposalItemId(),consent.consentId(),consent.consentVersion(),item.version(),fields,consent.expiresAt()));
    }
    String chatRoom()throws Exception{return ok(f.http(assessor,"GET","/collaboration/conversations?ownerType=SCREENING_CASE&ownerId="+screenCase,null,null,null,true),200).get("id").toString();}
    tools.jackson.databind.JsonNode chatMembers(EnterpriseProposalIT.Session who,String room)throws Exception{var response=f.http(who,"GET","/collaboration/conversations/"+room+"/members",null,null,null,true);assertEquals(200,response.statusCode(),response.body());return JSON.readTree(response.body()).get("content");}
    tools.jackson.databind.JsonNode member(tools.jackson.databind.JsonNode members,String user){return members.valueStream().filter(n->user.equals(n.get("userId").asString())).findFirst().orElseThrow();}
    String fixtureName(String user){return f.jdbc.queryForObject("SELECT display_name FROM users WHERE id=?",String.class,user);}
    String academicName(){return f.jdbc.queryForObject("SELECT full_name FROM student_rosters WHERE user_id=? AND school_org_id=?",String.class,id(6),id(11));}
    @Test void chatIdentityKeepsUnsharedStudentAnonymousAndNamesCurrentStaff()throws Exception{
        makePlan("INTERVIEW",null);invite();confirm();String room=chatRoom();var members=chatMembers(assessor,room);
        assertTrue(member(members,id(6)).get("displayLabel").isNull());assertEquals(fixtureName(primary),member(members,primary).get("displayLabel").asString());
        assertEquals(fixtureName(id(4)),member(members,id(4)).get("displayLabel").asString());
        assertTrue(member(members,id(4)).get("staffRoles").toString().contains("SCREENING_INTERVIEWER"));
        assertTrue(member(members,primary).get("staffRoles").toString().contains("SCREENING_MANAGER"));
        assertEquals(fixtureName(id(6)),member(chatMembers(student,room),id(6)).get("displayLabel").asString());
        assertEquals(404,f.http(f.school,"GET","/collaboration/conversations/"+room+"/members",null,null,null,true).statusCode());
    }
    @Test void chatIdentityUsesConsentedNameInRosterMessagesAndMeetingOptions()throws Exception{
        chatShareName();makePlan("INTERVIEW",null);invite();confirm();String room=chatRoom();
        assertEquals(academicName(),member(chatMembers(assessor,room),id(6)).get("displayLabel").asString());
        var input=object("clientMessageId",key(),"text","Synthetic named screening chat","fileIds",List.of(),"resourceRef",null,"replyToMessageId",null,"mentionUserIds",List.of());
        ok(f.http(student,"POST","/collaboration/conversations/"+room+"/messages",JSON.writeValueAsString(input),null,key(),true),201);
        var history=f.http(assessor,"GET","/collaboration/conversations/"+room+"/messages",null,null,null,true);assertEquals(200,history.statusCode(),history.body());
        assertEquals(academicName(),JSON.readTree(history.body()).get("content").get(0).get("senderLabel").asString());
        var options=ok(call(assessor,"GET","/cases/"+screenCase+"/meeting-options",null,null),200);
        assertTrue(JSON.writeValueAsString(options).contains(academicName()));assertFalse(history.body().contains("email"));assertFalse(history.body().contains("studentCode"));
    }
    @Test void chatIdentityCodeOnlyConsentShowsOnlyStudentCode()throws Exception{
        chatShareIdentity(List.of("studentCode"));makePlan("INTERVIEW",null);invite();confirm();String room=chatRoom();
        String code=f.jdbc.queryForObject("SELECT student_code FROM student_rosters WHERE user_id=? AND school_org_id=?",String.class,id(6),id(11));
        var members=chatMembers(assessor,room);assertEquals(code,member(members,id(6)).get("displayLabel").asString());
        assertFalse(JSON.writeValueAsString(members).contains(academicName()));
    }
    @Test void chatIdentityPolicyWithdrawalRemovesNamesFromExistingMessages()throws Exception{
        chatShareName();makePlan("INTERVIEW",null);invite();confirm();String room=chatRoom();
        var input=object("clientMessageId",key(),"text","Existing candidate message","fileIds",List.of(),"resourceRef",null,"replyToMessageId",null,"mentionUserIds",List.of());
        ok(f.http(student,"POST","/collaboration/conversations/"+room+"/messages",JSON.writeValueAsString(input),null,key(),true),201);
        var policies=context.getBean(vn.utbridora.auth.modules.cooperation.application.SchoolSharingPolicyService.class);var before=policies.get(f.as(2),id(21));
        policies.update(f.as(2),id(21),key(),new vn.utbridora.auth.modules.cooperation.application.SchoolSharingPolicyService.Update(before.version(),List.of("majorCode","skills","projects")));
        assertTrue(member(chatMembers(assessor,room),id(6)).get("displayLabel").isNull());
        var history=f.http(assessor,"GET","/collaboration/conversations/"+room+"/messages",null,null,null,true);assertEquals(200,history.statusCode(),history.body());
        assertTrue(JSON.readTree(history.body()).get("content").get(0).get("senderLabel").isNull());
        assertTrue(JSON.writeValueAsString(ok(call(assessor,"GET","/cases/"+screenCase+"/meeting-options",null,null),200)).contains("\"displayLabel\":null"));
    }
    @Test void chatIdentityRevokedConsentNeverLeaksCachedName()throws Exception{
        chatShareName();makePlan("INTERVIEW",null);invite();confirm();String room=chatRoom();assertNotNull(member(chatMembers(assessor,room),id(6)).get("displayLabel").asString());
        var item=f.proposals.item(f.f.proposalId());String consent=f.jdbc.queryForObject("SELECT consent_id FROM profile_shares WHERE id=?",String.class,item.shareId());long lineage=f.jdbc.queryForObject("SELECT version FROM student_consent_lineages WHERE student_user_id=? AND term_id=? AND recipient_org_id=?",Long.class,id(6),id(21),id(12));
        f.consents.revoke(f.as(6),consent,key(),new vn.utbridora.auth.modules.student.application.StudentConsentService.Revoke(lineage,"STUDENT_REVOKED"));
        assertEquals(404,f.http(assessor,"GET","/collaboration/conversations/"+room+"/members",null,null,null,true).statusCode());
        assertEquals(404,f.http(assessor,"GET","/collaboration/conversations/"+room+"/messages",null,null,null,true).statusCode());
        assertEquals(1,chatMembers(student,room).size());
    }
    @Test void chatIdentityAssignmentRevocationRemovesFormerStaffAccess()throws Exception{
        chatShareName();makePlan("INTERVIEW",null);invite();confirm();String room=chatRoom();var grant=f.jdbc.queryForMap("SELECT id,version FROM screening_assignments WHERE plan_id=?",plan);
        ok(call(manager,"POST","/assignments/"+grant.get("id")+"/revoke",reason(((Number)grant.get("version")).longValue()),key()),200);
        assertEquals(401,f.http(assessor,"GET","/collaboration/conversations/"+room+"/members",null,null,null,true).statusCode());
        assessor=f.hr=f.login("hr@example.test");assertEquals(404,f.http(assessor,"GET","/collaboration/conversations/"+room+"/members",null,null,null,true).statusCode());
        assertEquals(2,chatMembers(manager,room).size());
    }
    @Test void chatIdentityExpiredShareAndChangedSourceRemainBlocked()throws Exception{
        chatShareName();makePlan("INTERVIEW",null);invite();confirm();String room=chatRoom();var item=f.proposals.item(f.f.proposalId());String before=f.jdbc.queryForObject("SELECT data_json FROM profile_shares WHERE id=?",String.class,item.shareId());
        try{f.jdbc.update("UPDATE profile_shares SET data_json=JSON_SET(data_json,'$.expiresAt',?) WHERE id=?",Instant.now().minusSeconds(1).toString(),item.shareId());assertEquals(404,f.http(assessor,"GET","/collaboration/conversations/"+room+"/members",null,null,null,true).statusCode());}
        finally{f.jdbc.update("UPDATE profile_shares SET data_json=? WHERE id=?",before,item.shareId());}
        f.jdbc.update("UPDATE screening_cases SET source_stamp='synthetic-source-changed' WHERE id=?",screenCase);
        assertEquals(404,f.http(assessor,"GET","/collaboration/conversations/"+room+"/members",null,null,null,true).statusCode());assertEquals(409,acceptT5());
    }
    Map<String,Object> roundInput(String method,String templateId){return object("expectedVersion",version("screening_plans",plan),"title","Synthetic required round","method",method,"templateId",templateId,"rubric",List.of("Independent round evidence"));}
    void inviteRound(int stage)throws Exception{screenCase=ok(call(manager,"POST","/plans/"+plan+"/cases",object("proposalItemId",f.f.proposalId(),"expectedProposalVersion",proposalVersion(),"planVersion",version("screening_plans",plan),"planRoundNo",stage),key()),201).get("id").toString();}
    String extraTemplate()throws Exception{var input=new LinkedHashMap<>(templateInput("TEXT"));input.put("title","Round two distinct template");String id=ok(call(manager,"POST","/templates",input,key()),201).get("id").toString();ok(call(manager,"POST","/templates/"+id+"/publish",reason(1),key()),200);return id;}

    @Test void multiRoundRequiresEveryPublishedPassAndUsesEachRoundsOwnTemplate()throws Exception{
        makePlan("WRITTEN","TEXT");String secondTemplate=extraTemplate();
        var add=roundInput("WRITTEN",secondTemplate);String addKey=key();ok(call(manager,"POST","/plans/"+plan+"/rounds",add,addKey),200);ok(call(manager,"POST","/plans/"+plan+"/rounds",add,addKey),200);
        assertEquals(1,f.jdbc.queryForObject("SELECT COUNT(*) FROM screening_plan_rounds WHERE plan_id=?",Integer.class,plan));
        assertEquals(409,call(manager,"POST","/plans/"+plan+"/cases",object("proposalItemId",f.f.proposalId(),"expectedProposalVersion",proposalVersion(),"planVersion",version("screening_plans",plan),"planRoundNo",2),key()).statusCode());
        inviteRound(1);confirm();String firstCase=screenCase;String attempt=start();finalAnswer(attempt,"Round one evidence");String firstResult=grade("PASS");publish(firstResult);
        var snapshot=f.jdbc.queryForMap("SELECT * FROM screening_results WHERE id=?",firstResult);assertEquals(409,acceptT5());
        assertTrue(call(student,"GET","/cases/"+firstCase+"/result",null,null).body().contains("\"effectiveForDecision\":false"));
        var options=ok(call(manager,"GET","/plans/"+plan+"/proposals",null,null),200);assertTrue(JSON.writeValueAsString(options).contains("\"planRoundNo\":2"));
        inviteRound(2);confirm();attempt=start();assertEquals(secondTemplate,f.jdbc.queryForObject("SELECT template_id FROM screening_attempts WHERE id=?",String.class,attempt));
        assertEquals(404,call(student,"GET","/templates/"+template+"?caseId="+screenCase,null,null).statusCode());
        finalAnswer(attempt,"Round two evidence");String result=grade("FAIL");publish(result);assertEquals(409,acceptT5());
        ok(call(assessor,"POST","/cases/"+screenCase+"/result-corrections",object("expectedCaseVersion",version("screening_cases",screenCase),"expectedResultVersion",version("screening_results",result),"reasonCode","REASSESS","decisionRef","review-round-two","reason","Independent reviewed evidence"),key()),201);
        result=grade("PASS");publish(result);assertEquals(snapshot,f.jdbc.queryForMap("SELECT * FROM screening_results WHERE id=?",firstResult));
        assertEquals(200,call(student,"GET","/cases/"+firstCase+"/result",null,null).statusCode());assertEquals(200,acceptT5());
        assertEquals(409,call(manager,"POST","/plans/"+plan+"/rounds",roundInput("INTERVIEW",null),key()).statusCode());
    }

    @Test void earlierCorrectionTemporarilyBlocksNextRoundWithoutDestroyingIt()throws Exception{
        makePlan("WRITTEN","TEXT");ok(call(manager,"POST","/plans/"+plan+"/rounds",roundInput("WRITTEN",template),key()),200);
        inviteRound(1);confirm();String first=screenCase;String attempt=start();finalAnswer(attempt,"First round");String result=grade("PASS");publish(result);
        inviteRound(2);confirm();String second=screenCase;attempt=start();
        ok(call(assessor,"POST","/cases/"+first+"/result-corrections",object("expectedCaseVersion",version("screening_cases",first),"expectedResultVersion",version("screening_results",result),"reasonCode","REASSESS","decisionRef","review-first","reason","Review before final acceptance"),key()),201);
        assertEquals(409,call(student,"POST","/attempts/"+attempt+"/submit",answer(attempt,"Blocked while previous result pending"),key()).statusCode());
        context.getBean(vn.utbridora.auth.screening.ScreeningExpiry.class).expire();assertEquals("IN_PROGRESS",f.jdbc.queryForObject("SELECT state FROM screening_cases WHERE id=?",String.class,second));assertEquals(409,acceptT5());
        screenCase=first;result=grade("PASS");publish(result);screenCase=second;finalAnswer(attempt,"Final after prior review");result=grade("PASS");publish(result);assertEquals(200,acceptT5());
    }

    @Test void roundConfigurationIsScopedVersionedBoundedAndCannotRemovePublishedObligation()throws Exception{
        makePlan("INTERVIEW",null);var input=roundInput("INTERVIEW",null);
        assertEquals(404,call(student,"POST","/plans/"+plan+"/rounds",input,key()).statusCode());
        var bad=new LinkedHashMap<>(input);bad.put("templateId",id(99));assertEquals(422,call(manager,"POST","/plans/"+plan+"/rounds",bad,key()).statusCode());
        ok(call(manager,"POST","/plans/"+plan+"/rounds",input,key()),200);assertEquals(409,call(manager,"POST","/plans/"+plan+"/rounds",input,key()).statusCode());
        assertEquals(409,call(manager,"POST","/plans/"+plan+"/rounds/2/remove",reason(version("screening_plans",plan)),key()).statusCode());
        for(int i=3;i<=5;i++)ok(call(manager,"POST","/plans/"+plan+"/rounds",roundInput("INTERVIEW",null),key()),200);
        assertEquals(422,call(manager,"POST","/plans/"+plan+"/rounds",roundInput("INTERVIEW",null),key()).statusCode());
        assertEquals(400,call(manager,"POST","/plans/"+plan+"/cases",object("proposalItemId",f.f.proposalId(),"expectedProposalVersion",proposalVersion(),"planVersion",version("screening_plans",plan),"planRoundNo",6),key()).statusCode());
    }

    @Test void appendingRoundPreservesCompletedResultButRequiresNewRoundBeforeAcceptance()throws Exception{
        makePlan("WRITTEN","TEXT");invite();confirm();String first=screenCase;String attempt=start();finalAnswer(attempt,"Existing one-round evidence");String result=grade("PASS");publish(result);
        var before=f.jdbc.queryForMap("SELECT * FROM screening_results WHERE id=?",result);var caseBefore=f.jdbc.queryForMap("SELECT * FROM screening_cases WHERE id=?",first);
        ok(call(manager,"POST","/plans/"+plan+"/rounds",roundInput("WRITTEN",template),key()),200);
        assertEquals(before,f.jdbc.queryForMap("SELECT * FROM screening_results WHERE id=?",result));assertEquals(caseBefore,f.jdbc.queryForMap("SELECT * FROM screening_cases WHERE id=?",first));assertEquals(409,acceptT5());
        inviteRound(2);confirm();attempt=start();finalAnswer(attempt,"Added second round");result=grade("PASS");publish(result);assertEquals(200,acceptT5());
    }

    @Test void retakingEarlierRoundCannotReuseAnOldLaterPass()throws Exception{
        makePlan("WRITTEN","TEXT");ok(call(manager,"POST","/plans/"+plan+"/rounds",roundInput("WRITTEN",template),key()),200);
        inviteRound(1);confirm();String first=screenCase;String attempt=start();finalAnswer(attempt,"Original first stage");String result=grade("PASS");publish(result);
        inviteRound(2);confirm();String second=screenCase;attempt=start();finalAnswer(attempt,"Original second stage");result=grade("PASS");publish(result);var oldResult=f.jdbc.queryForMap("SELECT * FROM screening_results WHERE id=?",result);
        ok(call(manager,"POST","/cases/"+first+"/cancel",reason(version("screening_cases",first)),key()),200);
        inviteRound(1);assertEquals("CANCELLED",f.jdbc.queryForObject("SELECT state FROM screening_cases WHERE id=?",String.class,second));
        confirm();attempt=start();finalAnswer(attempt,"New first stage evidence");String replacement=grade("PASS");publish(replacement);assertEquals(409,acceptT5());assertEquals(oldResult,f.jdbc.queryForMap("SELECT * FROM screening_results WHERE id=?",result));
        inviteRound(2);confirm();attempt=start();finalAnswer(attempt,"New second stage evidence");replacement=grade("PASS");publish(replacement);assertEquals(200,acceptT5());
    }

    @Test void replacingPublishedMultiRoundPlanCannotWaiveRequiredInterviewOrTest()throws Exception{
        makePlan("WRITTEN","TEXT");String old=plan;ok(call(manager,"POST","/plans/"+plan+"/rounds",roundInput("INTERVIEW",null),key()),200);
        ok(call(manager,"POST","/plans/"+plan+"/close",reason(version("screening_plans",plan)),key()),200);
        plan=ok(call(manager,"POST","/plans",planInput("WRITTEN"),key()),201).get("id").toString();
        assertEquals(409,call(manager,"POST","/plans/"+plan+"/publish",reason(version("screening_plans",plan)),key()).statusCode());
        ok(call(manager,"POST","/plans/"+plan+"/rounds",roundInput("WRITTEN",template),key()),200);
        assertEquals(409,call(manager,"POST","/plans/"+plan+"/publish",reason(version("screening_plans",plan)),key()).statusCode());
        ok(call(manager,"POST","/plans/"+plan+"/rounds/2/remove",reason(version("screening_plans",plan)),key()),200);
        ok(call(manager,"POST","/plans/"+plan+"/rounds",roundInput("INTERVIEW",null),key()),200);
        ok(call(manager,"POST","/plans/"+plan+"/publish",reason(version("screening_plans",plan)),key()),200);
        assertEquals(plan,f.jdbc.queryForObject("SELECT required_plan_id FROM screening_requirements WHERE proposal_item_id=?",String.class,f.f.proposalId()));
        assertEquals(old,f.jdbc.queryForObject("SELECT origin_plan_id FROM screening_requirements WHERE proposal_item_id=?",String.class,f.f.proposalId()));assertEquals(409,acceptT5());
    }


    Map<String,Object> decisionSummary()throws Exception{
        var response=f.http(assessor,"GET","/enterprise/cooperations/"+f.f.cooperation().cooperationId()+"/proposals",null,id(12),null,true);
        assertEquals(200,response.statusCode(),response.body());
        for(String forbidden:List.of("PRIVATE-ASSESSOR-NOTE","PRIVATE-STUDENT-DRAFT","internalNote","studentUserId","displayName","feedback","answer"))assertFalse(response.body().contains(forbidden),forbidden);
        return (Map<String,Object>)((List<Map<String,Object>>)ok(response,200).get("content")).getFirst().get("screening");
    }
    @Test void proposalSummaryDistinguishesPendingPublishedPassReviewAndFailWithoutLeakingDrafts()throws Exception{
        assertEquals("NOT_REQUIRED",decisionSummary().get("status"));makePlan("WRITTEN","TEXT");
        assertEquals("PENDING",decisionSummary().get("status"));invite();confirm();String attempt=start();
        ok(call(student,"PUT","/attempts/"+attempt+"/draft",answer(attempt,"PRIVATE-STUDENT-DRAFT"),key()),200);
        assertEquals("PENDING",decisionSummary().get("status"));finalAnswer(attempt,"Published evidence");String result=grade("PASS");
        assertEquals("PENDING",decisionSummary().get("status"));assertTrue(((List<Map<String,Object>>)decisionSummary().get("rounds")).stream().allMatch(r->r.get("outcome")==null));
        publish(result);assertEquals("PASSED",decisionSummary().get("status"));assertEquals(true,decisionSummary().get("satisfied"));
        ok(call(assessor,"POST","/cases/"+screenCase+"/result-corrections",object("expectedCaseVersion",version("screening_cases",screenCase),"expectedResultVersion",version("screening_results",result),"reasonCode","REVIEWED","decisionRef","Summary recheck","reason","Correct the published evaluation"),key()),201);
        assertEquals("REVIEWING",decisionSummary().get("status"));assertEquals(false,decisionSummary().get("satisfied"));assertEquals(409,acceptT5());
        result=grade("FAIL");publish(result);assertEquals("FAILED",decisionSummary().get("status"));assertEquals(false,decisionSummary().get("satisfied"));assertEquals(409,acceptT5());
    }
    @Test void proposalSummaryRechecksEveryRoundWhenPublishedPlanIsExtended()throws Exception{
        makePlan("WRITTEN","TEXT");invite();confirm();String attempt=start();finalAnswer(attempt,"First final");String result=grade("PASS");publish(result);
        assertEquals("PASSED",decisionSummary().get("status"));ok(call(manager,"POST","/plans/"+plan+"/rounds",roundInput("WRITTEN",template),key()),200);
        var summary=decisionSummary();assertEquals("PENDING",summary.get("status"));assertEquals(2,((Number)summary.get("requiredRounds")).intValue());assertEquals(1,((Number)summary.get("passedRounds")).intValue());assertEquals(409,acceptT5());
        inviteRound(2);confirm();attempt=start();finalAnswer(attempt,"Second final");result=grade("PASS");publish(result);
        assertEquals("PASSED",decisionSummary().get("status"));assertEquals(true,decisionSummary().get("satisfied"));assertEquals(200,acceptT5());
    }
    @Test void proposalSummaryDoesNotTreatHistoricalPassAsCurrentAfterSourceStampChanges()throws Exception{
        makePlan("WRITTEN","TEXT");invite();confirm();String attempt=start();finalAnswer(attempt,"Final evidence");String result=grade("PASS");publish(result);
        assertEquals("PASSED",decisionSummary().get("status"));f.jdbc.update("UPDATE screening_cases SET source_stamp=? WHERE id=?","synthetic-stale-source",screenCase);
        assertEquals("INVALID",decisionSummary().get("status"));assertEquals(false,decisionSummary().get("satisfied"));assertEquals(409,acceptT5());
    }

    void confirmPlan()throws Exception{ok(call(student,"POST","/cases/"+screenCase+"/respond",object("expectedVersion",version("screening_cases",screenCase),"decision","ACCEPT","expectedPlanVersion",version("screening_plans",plan)),key()),200);}
    String stageCase(int stage){return f.jdbc.queryForObject("SELECT id FROM screening_cases WHERE plan_id=? AND proposal_item_id=? AND plan_round_no=? ORDER BY round_no DESC LIMIT 1",String.class,plan,f.f.proposalId(),stage);}
    void completePass()throws Exception{String attempt=start();finalAnswer(attempt,"Evidence for current required round");String result=grade("PASS");publish(result);}
    int stageCount(int stage){return f.jdbc.queryForObject("SELECT COUNT(*) FROM screening_cases WHERE plan_id=? AND proposal_item_id=? AND plan_round_no=?",Integer.class,plan,f.f.proposalId(),stage);}

    @Test void enrollmentAutoOpensNextRoundOnceAfterPublicationWithoutStartingTimer()throws Exception{
        makePlan("WRITTEN","TEXT","AUTO");ok(call(manager,"POST","/plans/"+plan+"/rounds",roundInput("WRITTEN",template),key()),200);
        invite();assertEquals(409,call(student,"POST","/cases/"+screenCase+"/respond",object("expectedVersion",version("screening_cases",screenCase),"decision","ACCEPT"),key()).statusCode());
        confirmPlan();String first=screenCase;String attempt=start();finalAnswer(attempt,"Final first-round evidence");String result=grade("PASS");assertEquals(0,stageCount(2));
        // ASSESS can publish; automatic progression is the published plan's decision,
        // not a grant of MANAGE to the assessor.
        String grant=f.jdbc.queryForObject("SELECT id FROM screening_assignments WHERE plan_id=?",String.class,plan);
        ok(call(manager,"PUT","/assignments/"+grant,object("expectedVersion",version("screening_assignments",grant),"capabilities",List.of("ASSESS"),"effectiveFrom",now.minusSeconds(10),"effectiveUntil",close,"reasonCode","ASSESS_ONLY","decisionRef","Independent assessor"),key()),200);assessor=f.hr=f.login("hr@example.test");
        String operation=key();var body=object("expectedCaseVersion",version("screening_cases",screenCase),"expectedResultVersion",version("screening_results",result),"reasonCode","PUBLISHED","decisionRef","Reviewed result");
        ok(call(assessor,"POST","/cases/"+screenCase+"/result:publish",body,operation),200);ok(call(assessor,"POST","/cases/"+screenCase+"/result:publish",body,operation),200);
        assertEquals(1,stageCount(2));screenCase=stageCase(2);assertEquals("CONFIRMED",f.jdbc.queryForObject("SELECT state FROM screening_cases WHERE id=?",String.class,screenCase));
        assertEquals(0,f.jdbc.queryForObject("SELECT COUNT(*) FROM screening_attempts WHERE screening_case_id=?",Integer.class,screenCase));
        assertEquals(1,f.jdbc.queryForObject("SELECT COUNT(*) FROM screening_events WHERE resource_id=? AND event_type='ROUND_OPENED'",Integer.class,screenCase));
        assertEquals(409,acceptT5());assertEquals(404,call(assessor,"POST","/cases/"+first+"/advance",reason(version("screening_cases",first)),key()).statusCode());
        completePass();assertEquals(200,acceptT5());
    }
    @Test void enrollmentManagerGateUsesOriginalAgreementAndRejectsConcurrentDoubleAdvance()throws Exception{
        makePlan("WRITTEN","TEXT","MANAGER");ok(call(manager,"POST","/plans/"+plan+"/rounds",roundInput("INTERVIEW",null),key()),200);invite();confirmPlan();completePass();
        String first=screenCase;assertEquals(0,stageCount(2));String before=f.jdbc.queryForObject("SELECT accepted_snapshot FROM screening_plan_enrollments WHERE plan_id=?",String.class,plan);
        assertEquals(404,call(student,"POST","/cases/"+first+"/advance",reason(version("screening_cases",first)),key()).statusCode());
        String operation=key();var input=reason(version("screening_cases",first));Map<String,Object> opened;try(var pool=Executors.newFixedThreadPool(2)){var a=pool.submit(()->call(manager,"POST","/cases/"+first+"/advance",input,operation));var b=pool.submit(()->call(manager,"POST","/cases/"+first+"/advance",input,operation));opened=ok(a.get(30,TimeUnit.SECONDS),201);assertEquals(opened,ok(b.get(30,TimeUnit.SECONDS),201));}
        assertEquals(opened,ok(call(manager,"POST","/cases/"+first+"/advance",input,operation),201));assertEquals(409,call(manager,"POST","/cases/"+first+"/advance",input,key()).statusCode());
        screenCase=stageCase(2);assertEquals("CONFIRMED",f.jdbc.queryForObject("SELECT state FROM screening_cases WHERE id=?",String.class,screenCase));assertEquals("INTERVIEW",f.jdbc.queryForObject("SELECT method FROM screening_cases WHERE id=?",String.class,screenCase));
        assertEquals(before,f.jdbc.queryForObject("SELECT accepted_snapshot FROM screening_plan_enrollments WHERE plan_id=?",String.class,plan));
        assertEquals(0,f.jdbc.queryForObject("SELECT COUNT(*) FROM workspace_meetings WHERE owner_type='SCREENING_CASE' AND owner_id=?",Integer.class,screenCase));
        assertEquals(409,call(student,"POST","/cases/"+screenCase+"/respond",object("expectedVersion",1,"decision","ACCEPT","expectedPlanVersion",version("screening_plans",plan)),key()).statusCode());
    }
    @Test void enrollmentFailureAndWithdrawalStopProgressionWithoutDeletingResults()throws Exception{
        makePlan("WRITTEN","TEXT","AUTO");ok(call(manager,"POST","/plans/"+plan+"/rounds",roundInput("WRITTEN",template),key()),200);invite();confirmPlan();String a=start();finalAnswer(a,"Final evidence");String result=grade("FAIL");publish(result);
        assertEquals(0,stageCount(2));assertEquals("FAILED",ok(call(student,"GET","/cases/"+screenCase,null,null),200).get("progressionState"));var snapshot=f.jdbc.queryForMap("SELECT * FROM screening_results WHERE id=?",result);
        ok(call(student,"POST","/cases/"+screenCase+"/withdraw",reason(version("screening_cases",screenCase)),key()),200);
        assertEquals("STOPPED",f.jdbc.queryForObject("SELECT state FROM screening_plan_enrollments WHERE plan_id=?",String.class,plan));assertEquals(snapshot,f.jdbc.queryForMap("SELECT * FROM screening_results WHERE id=?",result));assertEquals(409,acceptT5());
    }
    @Test void enrollmentNewRequirementsNeedExplicitCurrentVersionConsentAndPreserveEvidence()throws Exception{
        makePlan("WRITTEN","TEXT","AUTO");invite();confirmPlan();completePass();String first=screenCase;long oldPlan=version("screening_plans",plan);var before=f.jdbc.queryForMap("SELECT * FROM screening_cases WHERE id=?",first);
        ok(call(manager,"POST","/plans/"+plan+"/rounds",roundInput("WRITTEN",template),key()),200);assertEquals(0,stageCount(2));assertEquals(409,acceptT5());
        context.getBean(vn.utbridora.auth.screening.ScreeningExpiry.class).expire();assertEquals(before,f.jdbc.queryForMap("SELECT * FROM screening_cases WHERE id=?",first));var view=ok(call(student,"GET","/cases/"+first,null,null),200);assertEquals("ACCEPT_CHANGES",view.get("progressionState"));assertTrue(((List<?>)view.get("capabilities")).contains("ACCEPT_PLAN"));
        var stale=object("expectedVersion",version("screening_cases",first),"expectedPlanVersion",oldPlan);assertEquals(409,call(student,"POST","/cases/"+first+"/accept-plan",stale,key()).statusCode());
        var input=object("expectedVersion",version("screening_cases",first),"expectedPlanVersion",version("screening_plans",plan));String operation=key();ok(call(student,"POST","/cases/"+first+"/accept-plan",input,operation),200);ok(call(student,"POST","/cases/"+first+"/accept-plan",input,operation),200);
        assertEquals(1,stageCount(2));assertEquals(2,f.jdbc.queryForObject("SELECT COUNT(*) FROM screening_plan_acceptances WHERE plan_id=?",Integer.class,plan));assertEquals(before,f.jdbc.queryForMap("SELECT * FROM screening_cases WHERE id=?",first));screenCase=stageCase(2);completePass();assertEquals(200,acceptT5());
    }
    @Test void enrollmentChangedSourceNeverRebindsOrOpensNextRound()throws Exception{
        makePlan("WRITTEN","TEXT","MANAGER");ok(call(manager,"POST","/plans/"+plan+"/rounds",roundInput("WRITTEN",template),key()),200);invite();confirmPlan();completePass();
        f.jdbc.update("UPDATE screening_cases SET source_stamp='synthetic-old-share' WHERE id=?",screenCase);
        assertEquals(409,call(manager,"POST","/cases/"+screenCase+"/advance",reason(version("screening_cases",screenCase)),key()).statusCode());assertEquals(0,stageCount(2));assertEquals(409,acceptT5());
        assertEquals("SOURCE_BLOCKED",ok(call(student,"GET","/cases/"+screenCase,null,null),200).get("progressionState"));
    }
    @Test void enrollmentExpiredActivityAllowsPublicationButNeverOpensAnotherRound()throws Exception{
        makePlan("WRITTEN","TEXT","AUTO");ok(call(manager,"POST","/plans/"+plan+"/rounds",roundInput("WRITTEN",template),key()),200);invite();confirmPlan();String attempt=start();finalAnswer(attempt,"On-time submission");String result=grade("PASS");
        // Preserve accepted snapshot while simulating passage of time in this fixture.
        f.jdbc.update("UPDATE screening_plans SET activity_closes_at=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 SECOND) WHERE id=?",plan);
        var store=context.getBean(vn.utbridora.auth.screening.ScreeningStore.class);
        String hash=new org.springframework.transaction.support.TransactionTemplate(context.getBean(org.springframework.transaction.PlatformTransactionManager.class)).execute(tx->store.snapshot(store.plan(plan)));
        f.jdbc.update("UPDATE screening_plan_enrollments SET accepted_snapshot=? WHERE plan_id=?",hash,plan);
        publish(result);assertEquals(0,stageCount(2));assertEquals("ACTIVITY_CLOSED",ok(call(student,"GET","/cases/"+screenCase,null,null),200).get("progressionState"));assertEquals(409,acceptT5());
    }
    @Test void enrollmentEarlierCorrectionSuspendsCurrentRoundAndNeverDuplicatesIt()throws Exception{
        makePlan("WRITTEN","TEXT","AUTO");ok(call(manager,"POST","/plans/"+plan+"/rounds",roundInput("WRITTEN",template),key()),200);invite();confirmPlan();String first=screenCase;completePass();
        String result=f.jdbc.queryForObject("SELECT published_result_id FROM screening_cases WHERE id=?",String.class,first);screenCase=stageCase(2);String second=screenCase;String attempt=start();
        ok(call(assessor,"POST","/cases/"+first+"/result-corrections",object("expectedCaseVersion",version("screening_cases",first),"expectedResultVersion",version("screening_results",result),"reasonCode","REVIEWED","decisionRef","Review before acceptance","reason","Review first-round evidence"),key()),201);
        assertEquals(409,call(student,"POST","/attempts/"+attempt+"/submit",answer(attempt,"Blocked during review"),key()).statusCode());screenCase=first;result=grade("PASS");publish(result);assertEquals(1,stageCount(2));screenCase=second;finalAnswer(attempt,"Preserved second-round work");result=grade("PASS");publish(result);assertEquals(200,acceptT5());
    }
}
