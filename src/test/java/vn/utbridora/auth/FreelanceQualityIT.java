package vn.utbridora.auth;

import java.time.*;import java.util.*;import org.junit.jupiter.api.*;import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.ApplicationContext;import org.springframework.test.context.*;import org.springframework.test.context.bean.override.mockito.MockitoBean;
import vn.utbridora.auth.freelance.*;import static org.junit.jupiter.api.Assertions.*;
import static vn.utbridora.auth.operations.WorkflowValues.JSON;import static vn.utbridora.auth.freelance.FreelanceStore.object;

/** All source/consent/grants and workflow mutations are confined to disposable native MySQL. */
@SpringBootTest(webEnvironment=SpringBootTest.WebEnvironment.RANDOM_PORT,properties={
 "app.demo.local.enabled=true","DEMO_PASSWORD=Synthetic-week3-test-password-123","app.bootstrap.admin.email=admin@example.test","app.bootstrap.admin.password=Synthetic-week3-admin-password-456",
 "app.t5.placement-delivery.enabled=false","app.collaboration.enabled=true","app.freelance.enabled=true","app.freelance.worker-enabled=false","app.workspace-mail.worker-enabled=false","app.files.scan.enabled=false",
 "app.onboarding.mail.worker-enabled=false","app.onboarding.activation-events-enabled=false","app.meetings.enabled=true","app.meetings.media-enabled=true","app.meetings.worker-enabled=false","app.meetings.credential-key=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=","logging.level.org.springframework.jdbc.core=INFO"})
@ActiveProfiles("local") @TestInstance(TestInstance.Lifecycle.PER_CLASS) @org.springframework.context.annotation.Import(MeetingMediaIT.Config.class)
class FreelanceQualityIT {
 @DynamicPropertySource static void db(DynamicPropertyRegistry p){ScreeningIT.database(p,true);}
 @Autowired ApplicationContext context;@LocalServerPort int port;@MockitoBean(name="placementClock") Clock placementClock;@MockitoBean WorkspaceMailTransport smtp;
 @Autowired vn.utbridora.auth.meetings.MeetingMediaWorker mediaWorker;
 FreelanceIT s;
 @BeforeAll void setup()throws Exception{s=new FreelanceIT();context.getAutowireCapableBeanFactory().autowireBean(s);s.context=context;s.port=port;s.placementClock=placementClock;s.smtp=smtp;s.setup();}
 @BeforeEach void fixture(){s.fixture();}@AfterEach void cleanup(){s.cleanup();}
 String key(){return FreelanceIT.key();}
 Map<String,Object> selection(String mode){return object("mode",mode,"instructions","Giải thích giải pháp và kiểm tra hai tình huống.","durationMinutes",30,"passMark",60,"criteria",List.of(object("code","TECH","label","Chuyên môn","weight",70),object("code","EXPLAIN","label","Giải thích","weight",30)));}
 void published(String mode,boolean milestones)throws Exception{var terms=s.terms(2);if(mode!=null)terms.put("selection",selection(mode));if(milestones)terms.put("milestones",List.of(object("title","Bản thử","acceptanceCriteria","Chạy được mẫu thử","dueAt",s.now.plusSeconds(3*86400+3600)),object("title","Bàn giao cuối","acceptanceCriteria","Đủ tài liệu và sản phẩm","dueAt",terms.get("dueAt"))));
  s.project=s.ok(s.call(s.manager,"POST","/projects",object("enterpriseOrgId",FreelanceIT.id(12),"cooperationId",s.f.f.cooperation().cooperationId(),"terms",terms),key()),201).get("id").toString();s.ok(s.call(s.manager,"POST","/projects/"+s.project+"/submit",s.reason(s.v("freelance_projects",s.project)),key()),200);s.review("APPROVE");s.ok(s.call(s.manager,"POST","/projects/"+s.project+"/publish",s.reason(s.v("freelance_projects",s.project)),key()),200);
 }
 String path(String app){return "/applications/"+app+"/selection";}
 Map<String,Object> get(String app)throws Exception{return s.ok(s.call(s.manager,"GET",path(app),null,null),200);}
 void submit(String app)throws Exception{s.ok(s.call(s.student,"POST",path(app)+"/start",Map.of("expectedVersion",s.v("freelance_applications",app)),key()),200);s.ok(s.call(s.student,"POST",path(app)+"/submit",object("expectedVersion",1,"answer","Bài làm có giải thích và minh chứng https://example.test/work"),key()),200);}
 Map<String,Object> grade(String app,int score,boolean offer){return object("expectedVersion",s.v("freelance_applications",app),"scores",object("TECH",score,"EXPLAIN",score),"feedback","Đánh giá dựa trên bài làm và trao đổi.","meetingId",null,"meetingScheduleVersion",null,"offerConfirmBy",offer?s.now.plusSeconds(1800):null);}
 String agreement(String mode,boolean milestones)throws Exception{published(mode,milestones);String app=s.applied();if(mode!=null){submit(app);s.ok(s.call(s.manager,"POST",path(app)+"/evaluate",grade(app,4,false),key()),200);}return s.decide(s.offer(app).get("id").toString(),"ACCEPT",key()).get("id").toString();}
 String deliver(String agreement)throws Exception{return s.ok(s.call(s.student,"POST","/agreements/"+agreement+"/deliveries",object("expectedVersion",s.v("freelance_agreements",agreement),"artifact",object("kind","URL","url","https://example.test/delivery","note",null)),key()),201).get("id").toString();}
 Map<String,Object> complete(String g,String d){return object("expectedVersion",s.v("freelance_agreements",g),"deliveryId",d,"scores",object("QUALITY",4,"TIMELINESS",5,"COMMUNICATION",4),"comment","Sản phẩm đáp ứng tiêu chí đã thống nhất.");}
 @Test void writtenApplicationNeedsNoSecondInvitationButCannotBypassFinalSubmissionOrPass()throws Exception{
  published("WRITTEN",false);String app=s.applied();assertEquals(409,s.call(s.manager,"POST","/applications/"+app+"/offer",object("expectedVersion",1,"confirmBy",s.now.plusSeconds(1800)),key()).statusCode());assertEquals(409,s.call(s.manager,"POST",path(app)+"/evaluate",grade(app,5,false),key()).statusCode());
  submit(app);assertEquals(409,s.call(s.student,"POST",path(app)+"/submit",object("expectedVersion",2,"answer","Không được sửa bản đã nộp"),key()).statusCode());
  s.ok(s.call(s.manager,"POST",path(app)+"/evaluate",grade(app,2,false),key()),200);assertEquals(409,s.call(s.manager,"POST","/applications/"+app+"/offer",object("expectedVersion",s.v("freelance_applications",app),"confirmBy",s.now.plusSeconds(1800)),key()).statusCode());
  var body=grade(app,4,true);String op=key();var passed=s.ok(s.call(s.manager,"POST",path(app)+"/evaluate",body,op),200);assertTrue(passed.containsKey("offer"));assertEquals(passed,s.ok(s.call(s.manager,"POST",path(app)+"/evaluate",body,op),200));assertEquals(2,s.f.jdbc.queryForObject("SELECT COUNT(*) FROM freelance_selection_results WHERE application_id=?",Integer.class,app));s.seats(1,0);
  assertEquals("SELECTED_PENDING_CONFIRM",s.f.jdbc.queryForObject("SELECT state FROM freelance_applications WHERE id=?",String.class,app));assertEquals(0,s.f.jdbc.queryForObject("SELECT COUNT(*) FROM freelance_agreements WHERE application_id=?",Integer.class,app));
 }
 @Test void invalidOfferRollsBackResultAndScoreCriteriaCannotBeForged()throws Exception{
  published("WRITTEN",false);String app=s.applied();submit(app);long version=s.v("freelance_applications",app);var invalid=grade(app,4,true);invalid.put("offerConfirmBy",s.now.plusSeconds(4*86400));assertEquals(422,s.call(s.manager,"POST",path(app)+"/evaluate",invalid,key()).statusCode());assertEquals(version,s.v("freelance_applications",app));assertEquals(0,s.f.jdbc.queryForObject("SELECT COUNT(*) FROM freelance_selection_results WHERE application_id=?",Integer.class,app));s.seats(0,0);
  invalid=grade(app,5,false);invalid.put("scores",Map.of("TECH",5));assertEquals(422,s.call(s.manager,"POST",path(app)+"/evaluate",invalid,key()).statusCode());invalid.put("scores",object("TECH",6,"EXPLAIN",5));assertEquals(422,s.call(s.manager,"POST",path(app)+"/evaluate",invalid,key()).statusCode());
 }
 @Test void testDeadlineAndSubjectCurrentAuthorityAreRechecked()throws Exception{
  published("WRITTEN",false);String app=s.applied();s.ok(s.call(s.student,"POST",path(app)+"/start",Map.of("expectedVersion",1),key()),200);assertEquals(404,s.call(s.reviewer,"GET",path(app),null,null).statusCode());assertEquals(404,s.call(s.reviewer,"POST",path(app)+"/submit",object("expectedVersion",1,"answer","Foreign answer"),key()).statusCode());
  s.f.jdbc.update("UPDATE freelance_selection_attempts SET submit_by=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 SECOND) WHERE application_id=?",app);assertEquals(409,s.call(s.student,"POST",path(app)+"/submit",object("expectedVersion",1,"answer","Late answer"),key()).statusCode());
  s.f.jdbc.update("UPDATE student_term_eligibilities SET school_approved=false WHERE user_id=? AND term_id=?",FreelanceIT.id(6),FreelanceIT.id(21));try{assertEquals(404,s.call(s.manager,"GET",path(app),null,null).statusCode());}finally{s.f.jdbc.update("UPDATE student_term_eligibilities SET school_approved=true WHERE user_id=? AND term_id=?",FreelanceIT.id(6),FreelanceIT.id(21));}
 }
 @Test void profileReviewUsesSameCompactDecisionAndLegacyProjectsStayUnchanged()throws Exception{
  published("PROFILE",false);String app=s.applied();s.ok(s.call(s.manager,"POST",path(app)+"/evaluate",grade(app,4,true),key()),200);assertEquals(0,s.f.jdbc.queryForObject("SELECT COUNT(*) FROM freelance_selection_attempts WHERE application_id=?",Integer.class,app));
  published(null,false);String old=s.applied();assertFalse((Boolean)s.ok(s.call(s.student,"GET","/me/applications",null,null),200).containsKey("unexpected"));s.offer(old);s.seats(1,0);
 }
 @Test void interviewOwnerIsPrivateAndUnheldOrWrongMeetingCannotCountAsInterview()throws Exception{
  published("INTERVIEW",false);String app=s.applied();String conversation="/collaboration/conversations?ownerType=FREELANCE_APPLICATION&ownerId="+app;
  assertEquals(200,s.f.http(s.student,"GET",conversation,null,null,null,true).statusCode());assertEquals(404,s.f.http(s.reviewer,"GET",conversation,null,null,null,true).statusCode());
  var input=object("owner",object("ownerType","FREELANCE_APPLICATION","ownerId",app),"title","Phỏng vấn ứng viên dự án","startsAt",s.now.plusSeconds(60),"endsAt",s.now.plusSeconds(900),"participants",List.of(object("userId",s.primary,"role","HOST"),object("userId",FreelanceIT.id(6),"role","ATTENDEE")));
  String meeting=s.ok(s.f.http(s.manager,"POST","/meetings",JSON.writeValueAsString(input),null,key(),true),201).get("id").toString();assertEquals(404,s.f.http(s.student,"POST","/meetings",JSON.writeValueAsString(input),null,key(),true).statusCode());var body=grade(app,5,true);body.put("meetingId",meeting);body.put("meetingScheduleVersion",1);assertEquals(409,s.call(s.manager,"POST",path(app)+"/evaluate",body,key()).statusCode());
  s.f.jdbc.update("UPDATE workspace_meetings SET state='ENDED' WHERE id=?",meeting);assertEquals(409,s.call(s.manager,"POST",path(app)+"/evaluate",body,key()).statusCode());
 }
 Map<String,Object> media(EnterpriseProposalIT.Session who,String meeting,String suffix,Object body,int code)throws Exception{return s.ok(s.f.http(who,"POST","/meetings/"+meeting+suffix,JSON.writeValueAsString(body),null,key(),true),code);}
 @Test void actualNativeInterviewWithBothAdmissionsAndEndedMeetingCanLeadToOffer()throws Exception{
  published("INTERVIEW",false);String app=s.applied();Instant start=Instant.now().plusSeconds(60).truncatedTo(java.time.temporal.ChronoUnit.SECONDS);
  var input=object("owner",object("ownerType","FREELANCE_APPLICATION","ownerId",app),"title","Phỏng vấn năng lực thực tế","startsAt",start,"endsAt",start.plusSeconds(900),"participants",List.of(object("userId",s.primary,"role","HOST"),object("userId",FreelanceIT.id(6),"role","ATTENDEE")));
  String meeting=s.ok(s.f.http(s.manager,"POST","/meetings",JSON.writeValueAsString(input),null,key(),true),201).get("id").toString();
  media(s.student,meeting,"/rsvp",object("expectedVersion",1,"response","ACCEPT","suggestedStartsAt",null,"note",null),200);
  media(s.manager,meeting,"/open",Map.of("expectedVersion",s.v("workspace_meetings",meeting)),200);
  String host=media(s.manager,meeting,"/admissions",Map.of("scheduleVersion",1),201).get("id").toString();media(s.manager,meeting,"/join",object("admissionId",host,"scheduleVersion",1),200);
  String student=media(s.student,meeting,"/admissions",Map.of("scheduleVersion",1),201).get("id").toString();media(s.manager,meeting,"/admissions/"+student+"/decision",object("expectedVersion",1,"decision","APPROVE"),200);media(s.student,meeting,"/join",object("admissionId",student,"scheduleVersion",1),200);
  var body=grade(app,4,true);body.put("meetingId",meeting);body.put("meetingScheduleVersion",1);assertEquals(409,s.call(s.manager,"POST",path(app)+"/evaluate",body,key()).statusCode());
  media(s.manager,meeting,"/end",object("expectedVersion",s.v("workspace_meetings",meeting),"reasonCode","INTERVIEW_FINISHED","decisionRef","Hai bên đã tham gia phỏng vấn"),202);
  for(String job:s.f.jdbc.queryForList("SELECT id FROM workspace_meeting_media_jobs WHERE meeting_id=? AND state<>'CONFIRMED'",String.class,meeting)){s.f.jdbc.update("UPDATE workspace_meeting_media_jobs SET next_at=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 SECOND) WHERE id=?",job);mediaWorker.process(job);}
  assertEquals("ENDED",s.f.jdbc.queryForObject("SELECT state FROM workspace_meetings WHERE id=?",String.class,meeting));s.ok(s.call(s.manager,"POST",path(app)+"/evaluate",body,key()),200);s.seats(1,0);
 }
 @Test void completeAndQualityFeedbackAreAtomicVersionedAndNotVisibleToSchool()throws Exception{
  String g=agreement("WRITTEN",false),d=deliver(g);var body=complete(g,d);String op=key();var finished=s.ok(s.call(s.manager,"POST","/agreements/"+g+"/complete",body,op),200);assertEquals("CLOSED",finished.get("state"));assertEquals(finished,s.ok(s.call(s.manager,"POST","/agreements/"+g+"/complete",body,op),200));
  assertEquals(1,s.f.jdbc.queryForObject("SELECT COUNT(*) FROM freelance_delivery_reviews WHERE agreement_id=?",Integer.class,g));assertEquals(1,s.f.jdbc.queryForObject("SELECT COUNT(*) FROM freelance_quality_feedback WHERE agreement_id=?",Integer.class,g));assertEquals(404,s.call(s.reviewer,"GET","/agreements/"+g+"/quality",null,null).statusCode());
  body=object("expectedVersion",s.v("freelance_agreements",g),"scores",object("QUALITY",4,"TIMELINESS",4,"COMMUNICATION",5),"comment","Được hướng dẫn rõ ràng.","shareEvidence",true);op=key();s.ok(s.call(s.student,"POST","/agreements/"+g+"/quality",body,op),201);s.ok(s.call(s.student,"POST","/agreements/"+g+"/quality",body,op),201);assertEquals(1,((List<?>)s.ok(s.call(s.student,"GET","/me/evidence",null,null),200).get("content")).size());assertEquals(0,((List<?>)s.ok(s.call(s.manager,"GET","/me/evidence",null,null),200).get("content")).size());
 }
 @Test void optionalMilestonesRequireEachAcceptanceBeforeFinalCompletion()throws Exception{
  String g=agreement(null,true),d=deliver(g);assertEquals(409,s.call(s.manager,"POST","/agreements/"+g+"/complete",complete(g,d),key()).statusCode());var first=s.ok(s.call(s.manager,"POST","/agreements/"+g+"/delivery-review",object("expectedVersion",s.v("freelance_agreements",g),"deliveryId",d,"decision","ACCEPT","comment","Mốc thử đã đạt"),key()),200);assertEquals("ACTIVE",first.get("state"));assertEquals(2,((Number)first.get("currentMilestone")).intValue());String second=deliver(g);assertEquals(2,s.f.jdbc.queryForObject("SELECT milestone_no FROM freelance_deliveries WHERE id=?",Integer.class,second));s.ok(s.call(s.manager,"POST","/agreements/"+g+"/complete",complete(g,second),key()),200);
 }
 @Test void schoolProgressUsesCurrentDelegationAndNeverReturnsPrivateAnswers()throws Exception{
  published("WRITTEN",false);String app=s.applied();submit(app);s.ok(s.call(s.manager,"POST",path(app)+"/evaluate",grade(app,4,false),key()),200);
  var progress=s.ok(s.call(s.reviewer,"GET","/school/progress",null,null),200);assertEquals(true,progress.get("available"));assertTrue(progress.toString().contains(s.project));assertFalse(progress.toString().contains("Bài làm có"));assertFalse(progress.toString().contains(FreelanceIT.id(6)));assertEquals(false,s.ok(s.call(s.student,"GET","/school/progress",null,null),200).get("available"));
 }
 @Test void malformedSelectionAndMilestonePolicyNeverCreatesProject()throws Exception{
  var terms=s.terms(1);var rule=selection("WRITTEN");rule.put("criteria",List.of(object("code","TECH","label","Thiếu trọng số","weight",50)));terms.put("selection",rule);assertEquals(400,s.call(s.manager,"POST","/projects",object("enterpriseOrgId",FreelanceIT.id(12),"terms",terms),key()).statusCode());
  terms.remove("selection");terms.put("milestones",List.of(object("title","Sai hạn","acceptanceCriteria","Có kết quả","dueAt",s.now.plusSeconds(3*86400))));assertEquals(400,s.call(s.manager,"POST","/projects",object("enterpriseOrgId",FreelanceIT.id(12),"terms",terms),key()).statusCode());
 }
 @Test void schoolSummaryExcludesUnsubmittedDraftsAndUsesPublishedRevision()throws Exception{
  var draft=s.ok(s.call(s.manager,"POST","/projects",object("enterpriseOrgId",FreelanceIT.id(12),"cooperationId",s.f.f.cooperation().cooperationId(),"terms",s.terms(1)),key()),201).get("id").toString();
  assertFalse(s.ok(s.call(s.reviewer,"GET","/school/progress",null,null),200).toString().contains(draft));
  published("WRITTEN",false);var terms=s.terms(2);terms.put("title","Private unsubmitted successor");s.ok(s.call(s.manager,"POST","/projects/"+s.project+"/revisions",object("expectedVersion",s.v("freelance_projects",s.project),"terms",terms),key()),201);
  var summary=s.ok(s.call(s.reviewer,"GET","/school/progress",null,null),200).toString();assertTrue(summary.contains(s.project));assertFalse(summary.contains("Private unsubmitted successor"));
 }
 @Test @org.junit.jupiter.api.condition.EnabledIfSystemProperty(named="freelance.quality.browser",matches="true")
 void actualBrowserCompletesCompactQualityWorkflowWithoutDemoMutations()throws Exception{
  published("WRITTEN",false);boolean win=System.getProperty("os.name").toLowerCase(Locale.ROOT).contains("win");
  for(String endpoint:List.of("/scopes","/projects","/me/projects","/me/applications","/me/agreements","/notifications","/cancellation-queue"))assertEquals(200,s.call(s.student,"GET",endpoint,null,null).statusCode(),endpoint);
  var builder=win?new ProcessBuilder("cmd.exe","/c","npx.cmd playwright test tests/freelance-quality-runtime.spec.ts"):new ProcessBuilder("npx","playwright","test","tests/freelance-quality-runtime.spec.ts");
  builder.directory(new java.io.File("web-demo"));var env=builder.environment();env.put("API_PROXY_TARGET","http://localhost:"+port);env.put("E2E_PORT","5197");env.put("E2E_REPORT_FILE","../target/freelance-quality-browser.xml");env.put("FREELANCE_QUALITY_E2E","true");env.put("FREELANCE_PASSWORD","Synthetic-week3-test-password-123");env.put("FREELANCE_QUALITY_PROJECT",s.project);env.put("WORKSPACE_SCREENSHOT_ROOT",new java.io.File("target/freelance-quality-screenshots").getAbsolutePath());
  builder.redirectErrorStream(true).redirectOutput(new java.io.File("target/freelance-quality-browser.log"));var process=builder.start();
  try{assertTrue(process.waitFor(240,java.util.concurrent.TimeUnit.SECONDS),"Browser deadline");assertEquals(0,process.exitValue(),"See target/freelance-quality-browser.log");assertEquals(1,s.f.jdbc.queryForObject("SELECT COUNT(*) FROM freelance_agreements WHERE project_id=? AND state='CLOSED'",Integer.class,s.project));assertEquals(2,s.f.jdbc.queryForObject("SELECT COUNT(*) FROM freelance_quality_feedback q JOIN freelance_agreements g ON g.id=q.agreement_id WHERE g.project_id=?",Integer.class,s.project));}finally{if(process.isAlive())process.destroyForcibly();}
 }
}
