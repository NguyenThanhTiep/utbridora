package vn.utbridora.auth;

import java.time.*;
import java.util.*;
import java.util.concurrent.*;
import java.net.http.HttpResponse;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.ApplicationContext;
import org.springframework.test.context.*;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import vn.utbridora.auth.freelance.*;
import vn.utbridora.auth.files.*;
import vn.utbridora.auth.collaboration.*;
import vn.utbridora.auth.meetings.*;
import org.springframework.context.annotation.Import;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static vn.utbridora.auth.operations.WorkflowValues.JSON;
import static vn.utbridora.auth.freelance.FreelanceStore.object;

/** Actual HTTP/MySQL/Clamd; all reviewed prerequisites and resolver grants are disposable test data. */
@SpringBootTest(webEnvironment=SpringBootTest.WebEnvironment.RANDOM_PORT,properties={
 "app.demo.local.enabled=true","DEMO_PASSWORD=Synthetic-week3-test-password-123",
 "app.bootstrap.admin.email=admin@example.test","app.bootstrap.admin.password=Synthetic-week3-admin-password-456",
 "app.t5.placement-delivery.enabled=false","app.collaboration.enabled=true","app.freelance.enabled=true",
 "app.freelance.worker-enabled=false","app.workspace-mail.worker-enabled=false","app.workspace-mail.projection-enabled=false",
 "app.meetings.enabled=true","app.meetings.media-enabled=true","app.meetings.worker-enabled=false","app.meetings.credential-key=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=","app.files.scan.enabled=false",
 "app.onboarding.mail.worker-enabled=false","app.onboarding.activation-events-enabled=false",
 "logging.level.org.springframework.jdbc.core=INFO"})
@ActiveProfiles("local") @TestInstance(TestInstance.Lifecycle.PER_CLASS) @Import(MeetingMediaIT.Config.class)
class FreelanceDeliveryIT {
 @DynamicPropertySource static void db(DynamicPropertyRegistry p){ScreeningIT.database(p,true);}
 @Autowired ApplicationContext context; @LocalServerPort int port;
 @MockitoBean(name="placementClock") Clock placementClock;
 @MockitoBean WorkspaceMailTransport smtp;
 @Autowired WorkspaceNoticeMail notices; @Autowired WorkspaceMailQueue mail;
 @Autowired CollaborationEvents events;
 @Autowired MeetingMediaIT.FakeMedia provider; @Autowired MeetingMediaWorker mediaWorker;
 FreelanceIT s; String agreement;
 @BeforeAll void setup()throws Exception{s=new FreelanceIT();context.getAutowireCapableBeanFactory().autowireBean(s);s.context=context;s.port=port;s.placementClock=placementClock;s.smtp=smtp;s.setup();
  s.f.jdbc.update("INSERT INTO school_delegation_permissions SELECT id,'PROJECT_CANCELLATION_RESOLVE' FROM school_delegations WHERE user_id=? AND parent_id IS NULL",id(2));}
 @BeforeEach void fixture()throws Exception{s.fixture();provider.reset();s.published(2);agreement=s.decide(s.offer(s.applied()).get("id").toString(),"ACCEPT",key()).get("id").toString();}
 @AfterEach void cleanup(){s.cleanup();}
 static String key(){return FreelanceIT.key();} static String id(int n){return FreelanceIT.id(n);}
 long version(){return s.v("freelance_agreements",agreement);}
 @Test void screeningBoundaryDoesNotUpgradeSharedTermLockDuringFreelanceOwnerScan()throws Exception{
  var transactions=new org.springframework.transaction.support.TransactionTemplate(context.getBean(org.springframework.transaction.PlatformTransactionManager.class));
  var termHeld=new CountDownLatch(1);var projectHeld=new CountDownLatch(1);
  var screening=new vn.utbridora.auth.screening.ScreeningStore(s.f.jdbc,null,null,null,null);
  String cooperation=s.f.jdbc.queryForObject("SELECT cooperation_id FROM freelance_projects WHERE id=?",String.class,s.project);
  try(var pool=Executors.newFixedThreadPool(2)){
   var reader=pool.submit(()->transactions.execute(status->{s.f.jdbc.queryForObject("SELECT id FROM terms WHERE id=? FOR SHARE",String.class,id(21));termHeld.countDown();await(projectHeld);s.f.jdbc.queryForObject("SELECT id FROM freelance_projects WHERE id=? FOR UPDATE",String.class,s.project);return true;}));
   var owner=pool.submit(()->transactions.execute(status->{await(termHeld);s.f.jdbc.queryForObject("SELECT id FROM freelance_projects WHERE id=? FOR UPDATE",String.class,s.project);projectHeld.countDown();assertEquals("ACTIVE",screening.cooperation(cooperation).get("term_status"));return true;}));
   assertTrue(reader.get(15,TimeUnit.SECONDS));assertTrue(owner.get(15,TimeUnit.SECONDS));
  }
 }
 static void await(CountDownLatch latch){try{assertTrue(latch.await(5,TimeUnit.SECONDS));}catch(InterruptedException e){Thread.currentThread().interrupt();throw new AssertionError(e);}}
 @Test void parallelProjectNoticesAgreementsAndSseDoNotLockProjectsInDifferentOrders()throws Exception{
  String first=agreement;s.published(2);String second=s.decide(s.offer(s.applied()).get("id").toString(),"ACCEPT",key()).get("id").toString();
  var watched=new LinkedHashSet<>(List.of("FREELANCE_AGREEMENT|"+second,"FREELANCE_AGREEMENT|"+first));
  try(var pool=Executors.newFixedThreadPool(5)){
   for(int round=0;round<10;round++){
    var start=new CyclicBarrier(5);var jobs=pool.invokeAll(List.<Callable<Integer>>of(
     ()->{start.await();return s.call(s.manager,"GET","/me/projects",null,null).statusCode();},
     ()->{start.await();return s.call(s.manager,"GET","/notifications",null,null).statusCode();},
     ()->{start.await();return s.call(s.student,"GET","/me/agreements",null,null).statusCode();},
     ()->{start.await();assertFalse(events.poll(s.f.as(6),0,watched).revoked());return 200;},
     ()->{start.await();assertTrue(events.start(s.f.as(6),null).watched().containsAll(watched));return 200;}));
    for(var job:jobs)assertEquals(200,job.get(20,TimeUnit.SECONDS));
   }
  }
  assertEquals(2,s.f.jdbc.queryForObject("SELECT COUNT(*) FROM freelance_agreements WHERE id IN (?,?) AND state='ACTIVE' AND latest_delivery_version=0",Integer.class,first,second));
 }
 String path(String suffix){return "/agreements/"+agreement+suffix;}
 HttpResponse<String> post(EnterpriseProposalIT.Session u,String suffix,Object body)throws Exception{return s.call(u,"POST",path(suffix),body,key());}
 Map<String,Object> deliver(String url)throws Exception{return s.ok(post(s.student,"/deliveries",object("expectedVersion",version(),"artifact",object("kind","URL","url",url,"note","Delivery note"))),201);}
 Map<String,Object> review(String d,String decision)throws Exception{return s.ok(post(s.manager,"/delivery-review",object("expectedVersion",version(),"deliveryId",d,"decision",decision,"comment","Explicit review of this version")),200);}
 Map<String,Object> cancel(EnterpriseProposalIT.Session who)throws Exception{return s.ok(post(who,"/cancellations",object("expectedVersion",version(),"reasonCode","SCOPE_CHANGED","detail","Please resolve the changed scope explicitly.")),201);}
 Map<String,Object> decide(EnterpriseProposalIT.Session who,Map<String,Object> c,String decision)throws Exception{return s.ok(s.call(who,"POST","/cancellations/"+c.get("id")+"/decision",object("expectedVersion",c.get("version"),"decision",decision,"decisionRef","synthetic-explicit-resolution","comment","Reviewed the cancellation request"),key()),200);}
 String state(){return s.f.jdbc.queryForObject("SELECT state FROM freelance_agreements WHERE id=?",String.class,agreement);}
 @Test void deliveryVersionsReviewsAndCloseAreExplicitImmutableAndIdempotent()throws Exception{
  int placements=s.f.jdbc.queryForObject("SELECT COUNT(*) FROM placements",Integer.class);String terms=s.f.jdbc.queryForObject("SELECT terms_json FROM freelance_agreements WHERE id=?",String.class,agreement);
  String command=key();var body=object("expectedVersion",version(),"artifact",object("kind","URL","url","https://example.test/v1","note",null));var first=s.ok(s.call(s.student,"POST",path("/deliveries"),body,command),201);
  assertEquals(first,s.ok(s.call(s.student,"POST",path("/deliveries"),body,command),201));assertEquals(1,((Number)first.get("versionNo")).intValue());
  assertEquals(404,post(s.student,"/delivery-review",object("expectedVersion",version(),"deliveryId",first.get("id"),"decision","ACCEPT","comment","Not allowed")).statusCode());
  review(first.get("id").toString(),"REQUEST_REVISION");s.ok(post(s.student,"/resume",Map.of("expectedVersion",version(),"reasonCode","REVISION_STARTED")),200);
  var second=deliver("https://example.test/v2");assertEquals(409,post(s.manager,"/delivery-review",object("expectedVersion",version(),"deliveryId",first.get("id"),"decision","ACCEPT","comment","Old delivery")).statusCode());
  review(second.get("id").toString(),"ACCEPT");assertEquals("ACCEPTED",state());assertEquals(409,post(s.student,"/deliveries",body).statusCode());
  s.ok(post(s.manager,"/close",s.reason(version())),200);assertEquals("CLOSED",state());s.seats(0,1);
  var history=s.ok(s.call(s.student,"GET",path("/deliveries"),null,null),200);assertEquals(2,((List<?>)history.get("content")).size());assertTrue(history.toString().contains("https://example.test/v1"));
  assertEquals(terms,s.f.jdbc.queryForObject("SELECT terms_json FROM freelance_agreements WHERE id=?",String.class,agreement));assertEquals(placements,s.f.jdbc.queryForObject("SELECT COUNT(*) FROM placements",Integer.class));verifyNoInteractions(smtp);
 }
 @Test void strictArtifactsStaleVersionsDeadlineAndForeignReaderFailClosed()throws Exception{
  assertEquals(400,post(s.student,"/deliveries",object("expectedVersion",version(),"artifact",Map.of("kind","TEXT","text","not accepted"))).statusCode());
  assertEquals(400,post(s.student,"/deliveries",object("expectedVersion",version(),"artifact",Map.of("kind","URL","url","http://example.test","note","invalid"))).statusCode());
  assertEquals(409,post(s.student,"/deliveries",object("expectedVersion",0,"artifact",object("kind","URL","url","https://example.test","note",null))).statusCode());
  assertEquals(404,s.call(s.reviewer,"GET",path("/deliveries"),null,null).statusCode());
  s.f.jdbc.update("UPDATE freelance_agreements SET terms_json=JSON_SET(terms_json,'$.applyFrom',?,'$.applyUntil',?,'$.workStart',?,'$.dueAt',?) WHERE id=?",s.now.minusSeconds(600).toString(),s.now.minusSeconds(500).toString(),s.now.minusSeconds(300).toString(),s.now.minusSeconds(1).toString(),agreement);
  assertEquals(409,post(s.student,"/deliveries",object("expectedVersion",version(),"artifact",object("kind","URL","url","https://example.test","note",null))).statusCode());assertEquals("ACTIVE",state());
 }
 String upload(String owner,byte[] bytes){return s.f.files.upload(s.f.as(6),key(),new FileContracts.ResourceRef(FileContracts.ResourceType.FREELANCE_AGREEMENT,owner),FileContracts.FilePurpose.FREELANCE_DELIVERY,new org.springframework.mock.web.MockMultipartFile("file","delivery.pdf","application/pdf",bytes)).fileId();}
 static final byte[] PDF=CollaborationIT.PDF;
 @Test void filesNeedCleanOwnBindingAndPublishAllOrNothing()throws Exception{
  String clean=upload(agreement,PDF);s.scan(clean);String pending=upload(agreement,PDF);
  var input=object("expectedVersion",version(),"artifact",object("kind","FILES","fileIds",List.of(clean,pending),"note",null));
  assertEquals(409,post(s.student,"/deliveries",input).statusCode());assertEquals(0,s.f.jdbc.queryForObject("SELECT COUNT(*) FROM freelance_delivery_files WHERE file_id=?",Integer.class,clean));assertEquals(404,s.f.http(s.manager,"GET","/files/"+clean+"/metadata",null,null,null,true).statusCode());
  var bytes=new java.io.ByteArrayOutputStream();bytes.write(PDF);bytes.write(vn.utbridora.auth.support.ClamdFixture.eicar());String rejected=upload(agreement,bytes.toByteArray());s.scan(rejected);((Map<String,Object>)input.get("artifact")).put("fileIds",List.of(clean,rejected));assertEquals(409,post(s.student,"/deliveries",input).statusCode());
  s.scan(pending);((Map<String,Object>)input.get("artifact")).put("fileIds",List.of(clean,pending));var d=s.ok(post(s.student,"/deliveries",input),201);assertEquals(200,s.f.http(s.manager,"GET","/files/"+clean+"/metadata",null,null,null,true).statusCode());
  assertEquals(404,s.f.http(s.reviewer,"GET","/files/"+clean+"/metadata",null,null,null,true).statusCode());review(d.get("id").toString(),"REQUEST_REVISION");s.ok(post(s.student,"/resume",Map.of("expectedVersion",version(),"reasonCode","REVISION_STARTED")),200);
  var next=deliver("https://example.test/new-version");review(next.get("id").toString(),"ACCEPT");s.ok(post(s.manager,"/close",s.reason(version())),200);assertEquals(200,s.f.http(s.student,"GET","/files/"+clean+"/metadata",null,null,null,true).statusCode());
  assertEquals(2,s.f.jdbc.queryForObject("SELECT COUNT(*) FROM freelance_delivery_files WHERE delivery_id=?",Integer.class,d.get("id")));
 }
 @Test void cancellationRejectRestoresEveryAllowedStateAndKeepsOccupiedSeat()throws Exception{
  for(String wanted:List.of("ACTIVE","DELIVERED","REVISION_REQUIRED","ACCEPTED")){
   if(wanted.equals("DELIVERED"))deliver("https://example.test/review");
   if(wanted.equals("REVISION_REQUIRED")){String d=s.f.jdbc.queryForObject("SELECT id FROM freelance_deliveries WHERE agreement_id=? ORDER BY version_no DESC LIMIT 1",String.class,agreement);review(d,"REQUEST_REVISION");}
   if(wanted.equals("ACCEPTED")){s.ok(post(s.student,"/resume",Map.of("expectedVersion",version(),"reasonCode","REVISION_STARTED")),200);review(deliver("https://example.test/accepted").get("id").toString(),"ACCEPT");}
   var c=cancel(s.student);assertEquals("CANCELLATION_PENDING",state());assertEquals(409,post(s.student,"/deliveries",object("expectedVersion",version(),"artifact",object("kind","URL","url","https://example.test","note",null))).statusCode());decide(s.manager,c,"REJECT_CANCEL");assertEquals(wanted,state());
  }
  var c=cancel(s.manager);assertEquals(403,s.call(s.manager,"POST","/cancellations/"+c.get("id")+"/decision",object("expectedVersion",1,"decision","ACCEPT_CANCEL","decisionRef","self","comment","Not allowed"),key()).statusCode());decide(s.student,c,"ACCEPT_CANCEL");assertEquals("CANCELLED",state());s.seats(0,1);
 }
 @Test void enterpriseCounterpartyMeansOtherBusinessSideAndResolverSeesOnlyMetadata()throws Exception{
  s.ok(s.call(s.manager,"POST","/projects/"+s.project+"/assignments",object("userId",id(4),"effectiveFrom",s.now.minusSeconds(1),"effectiveUntil",s.now.plusSeconds(3600),"decisionRef","synthetic-second-manager"),key()),201);s.f.hr=s.f.login("hr@example.test");
  var c=cancel(s.manager);assertEquals(403,s.call(s.f.hr,"POST","/cancellations/"+c.get("id")+"/decision",object("expectedVersion",1,"decision","ACCEPT_CANCEL","decisionRef","same-side","comment","Not allowed"),key()).statusCode());
  assertEquals(404,s.call(s.reviewer,"GET","/agreements/"+agreement,null,null).statusCode());assertEquals(0,((List<?>)s.ok(s.call(s.reviewer,"GET","/cancellation-queue",null,null),200).get("content")).size());
  c=s.ok(s.call(s.student,"POST","/cancellations/"+c.get("id")+"/escalate",s.reason(1),key()),200);var queue=s.ok(s.call(s.reviewer,"GET","/cancellation-queue",null,null),200);assertTrue(queue.toString().contains(c.get("id").toString()));assertFalse(queue.toString().contains("artifact"));
  var outcome=decide(s.reviewer,c,"REJECT_CANCEL");assertEquals(Set.of("id","state","version"),outcome.keySet());assertEquals("ACTIVE",state());
 }
 @Test void concurrentDeliverAndCancelSerializesWithoutPartialVersion()throws Exception{
  long expected=version();try(var pool=Executors.newFixedThreadPool(2)){var results=pool.invokeAll(List.<Callable<Integer>>of(
   ()->post(s.student,"/deliveries",object("expectedVersion",expected,"artifact",object("kind","URL","url","https://example.test/race","note",null))).statusCode(),
   ()->post(s.manager,"/cancellations",object("expectedVersion",expected,"reasonCode","SCOPE_CHANGED","detail","Explicit competing command")).statusCode()));
   assertEquals(List.of(201,409),results.stream().map(x->{try{return x.get();}catch(Exception e){throw new RuntimeException(e);}}).sorted().toList());}
  assertEquals(expected+1,version());assertTrue(Set.of("DELIVERED","CANCELLATION_PENDING").contains(state()));s.seats(0,1);
 }
 String conversation()throws Exception{return s.ok(s.f.http(s.student,"GET","/collaboration/conversations?ownerType=FREELANCE_AGREEMENT&ownerId="+agreement,null,null,null,true),200).get("id").toString();}
 Map<String,Object> message(String text,String reply){return object("clientMessageId",key(),"text",text,"fileIds",List.of(),"resourceRef",null,"replyToMessageId",reply,"mentionUserIds",List.of());}
 Map<String,Object> send(EnterpriseProposalIT.Session u,String room,String text)throws Exception{return s.ok(s.f.http(u,"POST","/collaboration/conversations/"+room+"/messages",JSON.writeValueAsString(message(text,null)),null,key(),true),201);}
 @Test void agreementConversationUsesActualOwnerAndRevocationAlsoEndsSseAccess()throws Exception{
  String room=conversation();var first=send(s.student,room,"Private coordination");var reply=message("Reply",first.get("id").toString());reply.put("mentionUserIds",List.of(id(6)));s.ok(s.f.http(s.manager,"POST","/collaboration/conversations/"+room+"/messages",JSON.writeValueAsString(reply),null,key(),true),201);
  assertEquals(404,s.f.http(s.reviewer,"GET","/collaboration/conversations?ownerType=FREELANCE_AGREEMENT&ownerId="+agreement,null,null,null,true).statusCode());
  var watch=events.start(s.f.as(6),null);assertTrue(watch.watched().contains("FREELANCE_AGREEMENT|"+agreement));
  var c=cancel(s.student);assertEquals(409,s.f.http(s.student,"POST","/collaboration/conversations/"+room+"/messages",JSON.writeValueAsString(message("Blocked",null)),null,key(),true).statusCode());decide(s.manager,c,"REJECT_CANCEL");send(s.student,room,"Restored coordination");
  s.f.jdbc.update("UPDATE student_term_eligibilities SET school_approved=false WHERE user_id=? AND term_id=?",id(6),id(21));try{assertTrue(events.poll(s.f.as(6),watch.after(),watch.watched()).revoked());assertEquals(404,s.f.http(s.student,"GET","/collaboration/conversations?ownerType=FREELANCE_AGREEMENT&ownerId="+agreement,null,null,null,true).statusCode());}finally{s.f.jdbc.update("UPDATE student_term_eligibilities SET school_approved=true WHERE user_id=? AND term_id=?",id(6),id(21));}
 }
 @Test void digestIsOptInBucketedDeduplicatedUnreadAndCurrentPermissionOnly()throws Exception{
  String room=conversation();send(s.student,room,"Never put this body in email");send(s.student,room,"Second private body");assertTrue(notices.project()>0);assertEquals(0,notices.project());
  assertEquals(1,s.f.jdbc.queryForObject("SELECT COUNT(*) FROM workspace_notice_events WHERE conversation_id=? AND recipient_id=? AND kind='DIGEST'",Integer.class,room,s.primary));
  s.f.jdbc.update("UPDATE workspace_mail_deliveries SET state='SUPPRESSED' WHERE notice_id IS NULL OR recipient_id<>?",s.primary);s.f.jdbc.update("UPDATE workspace_mail_deliveries SET next_at=UTC_TIMESTAMP(6) WHERE notice_id IS NOT NULL AND recipient_id=?",s.primary);
  var lease=mail.claim();assertNotNull(lease);assertNull(mail.prepare(lease));verifyNoInteractions(smtp);
  s.f.jdbc.update("INSERT INTO collaboration_notification_preferences(user_id,important_email,chat_digest,version) VALUES(?,true,true,1) ON DUPLICATE KEY UPDATE chat_digest=true",s.primary);
  try{var notice=s.f.jdbc.queryForObject("SELECT id FROM workspace_notice_events WHERE conversation_id=? AND recipient_id=?",String.class,room,s.primary);var subject=s.f.core.currentSubject(s.primary).orElseThrow();assertEquals(new WorkspaceNoticeMail.Target("AGREEMENT",agreement),notices.target(subject,notice));
   assertFalse(s.f.jdbc.queryForMap("SELECT * FROM workspace_notice_events WHERE id=?",notice).toString().contains("Never put this body"));
   s.f.jdbc.update("UPDATE organization_mandates SET valid_until=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 SECOND) WHERE id=?",s.mandate);try{assertNull(notices.target(subject,notice));}finally{s.f.jdbc.update("UPDATE organization_mandates SET valid_until=DATE_ADD(UTC_TIMESTAMP(6),INTERVAL 1 DAY) WHERE id=?",s.mandate);}
  }finally{s.f.jdbc.update("UPDATE collaboration_notification_preferences SET chat_digest=false WHERE user_id=?",s.primary);}
 }
 Map<String,Object> meetingInput(){Instant start=Instant.now().plusSeconds(3600).truncatedTo(java.time.temporal.ChronoUnit.SECONDS);return object("owner",Map.of("ownerType","FREELANCE_AGREEMENT","ownerId",agreement),"title","Private agreement review","startsAt",start,"endsAt",start.plusSeconds(1800),"participants",List.of(Map.of("userId",s.primary,"role","HOST"),Map.of("userId",id(6),"role","ATTENDEE")));}
 @Test void calendarUsesAgreementWindowRsvpAndStopsOnPendingCancellation()throws Exception{
  var input=meetingInput();assertEquals(404,s.f.http(s.student,"POST","/meetings",JSON.writeValueAsString(input),null,key(),true).statusCode());
  String meeting=s.ok(s.f.http(s.manager,"POST","/meetings",JSON.writeValueAsString(input),null,key(),true),201).get("id").toString();
  s.ok(s.f.http(s.student,"POST","/meetings/"+meeting+"/rsvp",JSON.writeValueAsString(object("expectedVersion",1,"response","ACCEPT","suggestedStartsAt",null,"note",null)),null,key(),true),200);
  assertEquals(404,s.f.http(s.reviewer,"GET","/meetings/"+meeting,null,null,null,true).statusCode());
  input.put("endsAt",s.now.plusSeconds(5*86400));assertEquals(422,s.f.http(s.manager,"POST","/meetings",JSON.writeValueAsString(input),null,key(),true).statusCode());
  var c=cancel(s.student);assertEquals("CANCELLED",s.f.jdbc.queryForObject("SELECT state FROM workspace_meetings WHERE id=?",String.class,meeting));assertEquals("ABSENT",s.f.jdbc.queryForObject("SELECT media_desired FROM workspace_meetings WHERE id=?",String.class,meeting));
  assertEquals(404,s.f.http(s.manager,"POST","/meetings",JSON.writeValueAsString(meetingInput()),null,key(),true).statusCode());decide(s.manager,c,"REJECT_CANCEL");assertEquals("CANCELLED",s.f.jdbc.queryForObject("SELECT state FROM workspace_meetings WHERE id=?",String.class,meeting));s.ok(s.f.http(s.manager,"POST","/meetings",JSON.writeValueAsString(meetingInput()),null,key(),true),201);
 }
 @Test void importantMeetingMailRechecksGenerationRecipientAndOptOut()throws Exception{
  String meeting=s.ok(s.f.http(s.manager,"POST","/meetings",JSON.writeValueAsString(meetingInput()),null,key(),true),201).get("id").toString();notices.project();
  String notice=s.f.jdbc.queryForObject("SELECT id FROM workspace_notice_events WHERE resource_type='MEETING' AND resource_id=? AND recipient_id=?",String.class,meeting,id(6));assertNotNull(notices.target(s.f.as(6),notice));
  s.f.jdbc.update("INSERT INTO collaboration_notification_preferences(user_id,important_email,chat_digest,version) VALUES(?,false,false,1) ON DUPLICATE KEY UPDATE important_email=false",id(6));try{assertNull(notices.target(s.f.as(6),notice));}finally{s.f.jdbc.update("UPDATE collaboration_notification_preferences SET important_email=true WHERE user_id=?",id(6));}
  var schedule=meetingInput();schedule.remove("owner");schedule.put("expectedVersion",1);schedule.put("reason","Reviewed new time");s.ok(s.f.http(s.manager,"PUT","/meetings/"+meeting+"/schedule",JSON.writeValueAsString(schedule),null,key(),true),200);assertNull(notices.target(s.f.as(6),notice));notices.project();verifyNoInteractions(smtp);
 }
 Map<String,Object> mediaCall(EnterpriseProposalIT.Session u,String meeting,String suffix,Object body,int code)throws Exception{return s.ok(s.f.http(u,"POST","/meetings/"+meeting+suffix,JSON.writeValueAsString(body),null,key(),true),code);}
 String activeMedia()throws Exception{var input=meetingInput();Instant start=Instant.now().plusSeconds(60).truncatedTo(java.time.temporal.ChronoUnit.SECONDS);input.put("startsAt",start);input.put("endsAt",start.plusSeconds(1800));String meeting=s.ok(s.f.http(s.manager,"POST","/meetings",JSON.writeValueAsString(input),null,key(),true),201).get("id").toString();mediaCall(s.student,meeting,"/rsvp",object("expectedVersion",1,"response","ACCEPT","suggestedStartsAt",null,"note",null),200);mediaCall(s.manager,meeting,"/open",Map.of("expectedVersion",s.v("workspace_meetings",meeting)),200);return meeting;}
 String joinStudent(String meeting)throws Exception{String admission=mediaCall(s.student,meeting,"/admissions",Map.of("scheduleVersion",1),201).get("id").toString();assertEquals(409,s.f.http(s.student,"POST","/meetings/"+meeting+"/join",JSON.writeValueAsString(Map.of("admissionId",admission,"scheduleVersion",1)),null,key(),true).statusCode());mediaCall(s.manager,meeting,"/admissions/"+admission+"/decision",Map.of("expectedVersion",1,"decision","APPROVE"),200);return mediaCall(s.student,meeting,"/join",Map.of("admissionId",admission,"scheduleVersion",1),200).get("participantIdentity").toString();}
 void drain(String meeting){for(String job:s.f.jdbc.queryForList("SELECT id FROM workspace_meeting_media_jobs WHERE meeting_id=? AND state<>'CONFIRMED' ORDER BY created_at,id",String.class,meeting)){s.f.jdbc.update("UPDATE workspace_meeting_media_jobs SET next_at=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 SECOND) WHERE id=?",job);mediaWorker.process(job);}}
 @Test void agreementMediaRequiresRsvpWaitingApprovalAndCancellationEnforcementRetries()throws Exception{
  String meeting=activeMedia();assertEquals(404,s.f.http(s.reviewer,"POST","/meetings/"+meeting+"/admissions",JSON.writeValueAsString(Map.of("scheduleVersion",1)),null,key(),true).statusCode());String identity=joinStudent(meeting);assertEquals(1,provider.issues);
  cancel(s.manager);assertEquals("ABSENT",s.f.jdbc.queryForObject("SELECT media_desired FROM workspace_meetings WHERE id=?",String.class,meeting));assertEquals(409,s.f.http(s.student,"POST","/meetings/"+meeting+"/admissions",JSON.writeValueAsString(Map.of("scheduleVersion",1)),null,key(),true).statusCode());
  provider.failDelete=true;drain(meeting);assertTrue(provider.revoked.contains(identity));assertFalse(provider.rooms.isEmpty());assertEquals("DEGRADED",s.f.jdbc.queryForObject("SELECT media_enforcement FROM workspace_meetings WHERE id=?",String.class,meeting));provider.failDelete=false;drain(meeting);assertTrue(provider.rooms.isEmpty());assertEquals("ENDED",s.f.jdbc.queryForObject("SELECT state FROM workspace_meetings WHERE id=?",String.class,meeting));s.seats(0,1);
 }
 @Test void expiredHostMandateRevokesActiveAgreementMediaWithoutChangingBusinessState()throws Exception{
  String meeting=activeMedia(),identity=joinStudent(meeting);s.f.jdbc.update("UPDATE organization_mandates SET valid_until=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 SECOND) WHERE id=?",s.mandate);try{mediaWorker.reconcile();drain(meeting);assertTrue(provider.revoked.contains(identity));assertTrue(provider.rooms.isEmpty());assertEquals("ACTIVE",state());assertEquals(404,s.f.http(s.manager,"GET","/meetings/"+meeting,null,null,null,true).statusCode());}finally{s.f.jdbc.update("UPDATE organization_mandates SET valid_until=DATE_ADD(UTC_TIMESTAMP(6),INTERVAL 1 DAY) WHERE id=?",s.mandate);}
 }
 @Test void isolatedBackupRestorePreservesEveryTableAndFlywayHistory()throws Exception{
  review(deliver("https://example.test/restore-evidence").get("id").toString(),"ACCEPT");send(s.manager,conversation(),"Private restore evidence");cancel(s.student);notices.project();
  var db=EnterpriseProposalIT.MYSQL;String restored="workspace_day6_restore";assertEquals("test",db.getUsername());
  var export=db.execInContainer("sh","-c","MYSQL_PWD=\"$MYSQL_ROOT_PASSWORD\" mysqldump -uroot --single-transaction --no-tablespaces --set-gtid-purged=OFF utbridora > /tmp/day6-restore.sql");assertEquals(0,export.getExitCode(),"Disposable test dump failed");
  var create=db.execInContainer("mysql","-uroot","-p"+db.getPassword(),"-e","CREATE DATABASE "+restored+"; GRANT ALL ON "+restored+".* TO 'test'@'%'");assertEquals(0,create.getExitCode(),"Disposable restore schema creation failed");
  var restore=db.execInContainer("sh","-c","MYSQL_PWD=\"$MYSQL_ROOT_PASSWORD\" mysql -uroot "+restored+" < /tmp/day6-restore.sql");assertEquals(0,restore.getExitCode(),"Disposable SQL restore failed");
  var tables=s.f.jdbc.queryForList("SELECT table_name FROM information_schema.tables WHERE table_schema=DATABASE() AND table_type='BASE TABLE' ORDER BY table_name",String.class);var evidence=new LinkedHashMap<String,Object>();
  for(String table:tables){assertTrue(table.matches("[a-zA-Z0-9_]+"));long before=s.f.jdbc.queryForObject("SELECT COUNT(*) FROM `"+table+"`",Long.class),after=s.f.jdbc.queryForObject("SELECT COUNT(*) FROM "+restored+".`"+table+"`",Long.class);assertEquals(before,after,table);var sums=s.f.jdbc.queryForList("CHECKSUM TABLE utbridora.`"+table+"`, "+restored+".`"+table+"`");assertNotNull(sums.getFirst().get("Checksum"),table);assertEquals(sums.getFirst().get("Checksum"),sums.getLast().get("Checksum"),table);evidence.put(table,object("rows",before,"checksum",sums.getFirst().get("Checksum")));}
  var base=context.getBean(org.flywaydb.core.Flyway.class);base.validate();String restoreUrl=db.getJdbcUrl().replace("/utbridora","/"+restored);var flyway=org.flywaydb.core.Flyway.configure().dataSource(restoreUrl,db.getUsername(),db.getPassword()).locations(base.getConfiguration().getLocations()).load();flyway.validate();
  String hash=db.execInContainer("sha256sum","/tmp/day6-restore.sql").getStdout().trim().split(" ")[0];assertTrue(hash.matches("[a-f0-9]{64}"));java.nio.file.Files.writeString(java.nio.file.Path.of("target/day6-restore-proof.json"),JSON.writeValueAsString(object("status","ISOLATED_TEST_DATABASE_RESTORE_PASS","dumpSha256",hash,"tables",evidence,"flywayValidated",true,"productionOrDemoDatabaseAccess",false)));
 }
}
