package vn.utbridora.auth;
import java.time.*;
import java.util.*;
import java.net.http.HttpResponse;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.ApplicationContext;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.*;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import vn.utbridora.auth.meetings.*;
import static org.junit.jupiter.api.Assertions.*;
import static vn.utbridora.auth.operations.WorkflowValues.JSON;
import static vn.utbridora.auth.screening.ScreeningStore.object;
@SpringBootTest(webEnvironment=SpringBootTest.WebEnvironment.RANDOM_PORT,properties={"app.demo.local.enabled=true","DEMO_PASSWORD=Synthetic-week3-test-password-123","app.bootstrap.admin.email=admin@example.test","app.bootstrap.admin.password=Synthetic-week3-admin-password-456","app.t5.placement-delivery.enabled=false","app.collaboration.enabled=true","app.meetings.enabled=true","app.meetings.media-enabled=true","app.meetings.worker-enabled=false","app.meetings.credential-key=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=","app.screening.enabled=true","app.screening.worker-enabled=false","app.files.scan.enabled=false","app.onboarding.mail.worker-enabled=false","app.onboarding.activation-events-enabled=false","logging.level.org.springframework.jdbc=OFF"})
@ActiveProfiles("local") @Import(MeetingMediaIT.Config.class) @TestInstance(TestInstance.Lifecycle.PER_CLASS)
class ScreeningInterviewIT {
    @DynamicPropertySource static void db(DynamicPropertyRegistry p){ScreeningIT.db(p);}
    @Autowired ApplicationContext context;@LocalServerPort int port;@MockitoBean(name="placementClock") Clock clock;@Autowired MeetingMediaIT.FakeMedia provider;@Autowired MeetingMediaWorker worker;
    ScreeningIT s;String meeting;
    @BeforeAll void setup()throws Exception{s=new ScreeningIT();context.getAutowireCapableBeanFactory().autowireBean(s);s.context=context;s.port=port;s.placementClock=clock;s.setup();}
    @BeforeEach void fixture(TestInfo info)throws Exception{s.fixture();provider.reset();if(info.getTags().contains("shared-screening-identity"))s.chatShareName();s.makePlan("INTERVIEW",null);s.invite();s.confirm();meeting=create();}
    @AfterEach void cleanup(){s.cleanup();}
    String key(){return ScreeningIT.key();}
    HttpResponse<String> call(EnterpriseProposalIT.Session who,String method,String path,Object body)throws Exception{return s.f.http(who,method,path,body==null?null:JSON.writeValueAsString(body),null,method.equals("GET")?null:key(),true);}
    String create()throws Exception{return s.ok(call(s.manager,"POST","/meetings",object("owner",Map.of("ownerType","SCREENING_CASE","ownerId",s.screenCase),"title","Synthetic scoped interview","startsAt",Instant.now().plusSeconds(60).truncatedTo(java.time.temporal.ChronoUnit.SECONDS),"endsAt",Instant.now().plusSeconds(660).truncatedTo(java.time.temporal.ChronoUnit.SECONDS),"participants",List.of(Map.of("userId",ScreeningIT.id(4),"role","HOST"),Map.of("userId",ScreeningIT.id(6),"role","ATTENDEE")))),201).get("id").toString();}
    long version(){return s.version("workspace_meetings",meeting);}
    Map<String,Object> expected(){return Map.of("expectedVersion",version());}
    void drain(){for(String id:s.f.jdbc.queryForList("SELECT id FROM workspace_meeting_media_jobs WHERE meeting_id=? AND state<>'CONFIRMED'",String.class,meeting)){s.f.jdbc.update("UPDATE workspace_meeting_media_jobs SET next_at=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 SECOND) WHERE id=?",id);worker.process(id);}}
    void open()throws Exception{s.ok(call(s.student,"POST","/meetings/"+meeting+"/rsvp",object("expectedVersion",version(),"response","ACCEPT","suggestedStartsAt",null,"note",null)),200);s.ok(call(s.assessor,"POST","/meetings/"+meeting+"/open",expected()),200);drain();assertEquals("OPEN",s.f.jdbc.queryForObject("SELECT state FROM workspace_meetings WHERE id=?",String.class,meeting));}
    String joinStudent()throws Exception{String admission=s.ok(call(s.student,"POST","/meetings/"+meeting+"/admissions",Map.of("scheduleVersion",1)),201).get("id").toString();s.ok(call(s.assessor,"POST","/meetings/"+meeting+"/admissions/"+admission+"/decision",Map.of("expectedVersion",1,"decision","APPROVE")),200);return s.ok(call(s.student,"POST","/meetings/"+meeting+"/join",Map.of("admissionId",admission,"scheduleVersion",1)),200).get("accessToken").toString();}
    void end()throws Exception{var r=call(s.assessor,"POST","/meetings/"+meeting+"/end",object("expectedVersion",version(),"reasonCode","HOST_DECISION","decisionRef","synthetic interview completed"));s.ok(r,202);drain();assertEquals("ENDED",s.f.jdbc.queryForObject("SELECT state FROM workspace_meetings WHERE id=?",String.class,meeting));}
    Map<String,Object> attendance(String outcome){return object("expectedVersion",s.version("screening_cases",s.screenCase),"outcome",outcome,"note","Human observation fixture; provider presence is not attendance","meetingId",meeting,"scheduleVersion",1);}
    void elapsed(){s.f.jdbc.update("UPDATE workspace_meetings SET starts_at=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 11 MINUTE),ends_at=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 MINUTE) WHERE id=?",meeting);}
    String joinHost()throws Exception{
        String admission=s.ok(call(s.assessor,"POST","/meetings/"+meeting+"/admissions",Map.of("scheduleVersion",1)),201).get("id").toString();
        return s.ok(call(s.assessor,"POST","/meetings/"+meeting+"/join",Map.of("admissionId",admission,"scheduleVersion",1)),200).get("participantIdentity").toString();
    }
    @Test @Tag("shared-screening-identity") void joinedInterviewNamesUseCurrentSharedIdentityAndExactSession()throws Exception{
        open();String path="/meetings/"+meeting+"/media-participants";
        assertEquals(404,call(s.assessor,"GET",path,null).statusCode());
        String hostIdentity=joinHost();
        assertEquals(404,call(s.student,"GET",path,null).statusCode());
        joinStudent();
        String studentIdentity=s.f.jdbc.queryForObject("SELECT identity_ref FROM workspace_meeting_identities WHERE meeting_id=? AND user_id=? AND disabled_at IS NULL AND revoked_at IS NULL",String.class,meeting,ScreeningIT.id(6));
        var response=call(s.assessor,"GET",path,null);var labels=s.ok(response,200);
        assertEquals("no-store",response.headers().firstValue("Cache-Control").orElseThrow());
        assertEquals(s.fixtureName(ScreeningIT.id(4)),labels.get(hostIdentity));
        assertEquals(s.academicName(),labels.get(studentIdentity));
        assertFalse(labels.containsKey(ScreeningIT.id(6)));
        assertFalse(labels.containsValue(s.fixtureName(ScreeningIT.id(6))));
        var studentLabels=s.ok(call(s.student,"GET",path,null),200);
        assertEquals(s.fixtureName(ScreeningIT.id(4)),studentLabels.get(hostIdentity));
        assertEquals(404,call(s.manager,"GET",path,null).statusCode());
        var differentSession=s.f.login("hr@example.test");
        assertEquals(404,call(differentSession,"GET",path,null).statusCode());
        var policies=context.getBean(vn.utbridora.auth.modules.cooperation.application.SchoolSharingPolicyService.class);
        var before=policies.get(s.f.as(2),ScreeningIT.id(21));
        policies.update(s.f.as(2),ScreeningIT.id(21),key(),new vn.utbridora.auth.modules.cooperation.application.SchoolSharingPolicyService.Update(before.version(),List.of("majorCode","skills","projects")));
        labels=s.ok(call(s.assessor,"GET",path,null),200);
        assertFalse(labels.containsKey(studentIdentity));
        assertFalse(labels.containsValue(s.academicName()));
        assertEquals(s.fixtureName(ScreeningIT.id(4)),labels.get(hostIdentity));
    }
    @Test void interviewMembershipDoesNotReleaseAnUnsharedStudentName()throws Exception{
        open();String hostIdentity=joinHost();joinStudent();
        var labels=s.ok(call(s.assessor,"GET","/meetings/"+meeting+"/media-participants",null),200);
        assertEquals(s.fixtureName(ScreeningIT.id(4)),labels.get(hostIdentity));
        assertEquals(1,labels.size());
        assertFalse(labels.containsValue(s.academicName()));
        assertFalse(labels.containsValue(s.fixtureName(ScreeningIT.id(6))));
    }
    @Test void interviewUsesTrueOwnerWaitingRoomHeldAndManualResult()throws Exception{
        assertEquals(404,call(s.student,"GET","/meetings/"+meeting+"/admissions",null).statusCode());assertEquals(404,call(s.manager,"GET","/meetings/"+meeting+"/participants",null).statusCode());open();assertEquals("IN_PROGRESS",s.f.jdbc.queryForObject("SELECT state FROM screening_cases WHERE id=?",String.class,s.screenCase));assertNotNull(joinStudent());assertEquals(409,s.call(s.assessor,"POST","/cases/"+s.screenCase+"/interview-completion",attendance("HELD"),key()).statusCode());end();elapsed();s.ok(s.call(s.assessor,"POST","/cases/"+s.screenCase+"/interview-completion",attendance("HELD"),key()),200);assertEquals("SUBMITTED",s.f.jdbc.queryForObject("SELECT state FROM screening_cases WHERE id=?",String.class,s.screenCase));String result=s.grade("PASS");s.publish(result);assertEquals(200,s.acceptT5());assertEquals("SCREENING_CASE",s.f.jdbc.queryForObject("SELECT owner_type FROM workspace_meetings WHERE id=?",String.class,meeting));assertFalse(s.call(s.student,"GET","/cases/"+s.screenCase+"/result",null,null).body().contains("PRIVATE-ASSESSOR-NOTE"));
    }
    @Test void noShowRequiresEndedElapsedMeetingAndAllowsFreshRsvpWithoutFailOrExtension()throws Exception{
        String reservation=s.f.jdbc.queryForObject("SELECT reservation_until FROM proposal_items WHERE id=?",String.class,s.f.f.proposalId());open();end();assertEquals(409,s.call(s.assessor,"POST","/cases/"+s.screenCase+"/interview-completion",attendance("NO_SHOW"),key()).statusCode());elapsed();s.ok(s.call(s.assessor,"POST","/cases/"+s.screenCase+"/interview-completion",attendance("NO_SHOW"),key()),200);assertEquals("CONFIRMED",s.f.jdbc.queryForObject("SELECT state FROM screening_cases WHERE id=?",String.class,s.screenCase));assertEquals(409,s.call(s.assessor,"POST","/cases/"+s.screenCase+"/interview-completion",attendance("NO_SHOW"),key()).statusCode());assertEquals(0,s.f.jdbc.queryForObject("SELECT COUNT(*) FROM screening_results WHERE screening_case_id=?",Integer.class,s.screenCase));assertEquals(409,s.acceptT5());String old=meeting;meeting=create();assertNull(s.f.jdbc.queryForObject("SELECT response FROM workspace_meeting_participants WHERE meeting_id=? AND user_id=?",String.class,meeting,ScreeningIT.id(6)));assertEquals(reservation,s.f.jdbc.queryForObject("SELECT reservation_until FROM proposal_items WHERE id=?",String.class,s.f.f.proposalId()));var stale=new LinkedHashMap<>(attendance("HELD"));stale.put("meetingId",old);assertEquals(409,s.call(s.assessor,"POST","/cases/"+s.screenCase+"/interview-completion",stale,key()).statusCode());
    }
    @Test void sourceWithdrawalClosesMediaAndChatBeforeProviderAcknowledges()throws Exception{
        open();joinStudent();String conversation=s.ok(call(s.student,"GET","/collaboration/conversations?ownerType=SCREENING_CASE&ownerId="+s.screenCase,null),200).get("id").toString();s.ok(call(s.student,"POST","/collaboration/conversations/"+conversation+"/messages",object("clientMessageId",key(),"text","Scoped interview chat","fileIds",List.of(),"resourceRef",null,"replyToMessageId",null,"mentionUserIds",List.of())),201);
        s.ok(s.call(s.student,"POST","/cases/"+s.screenCase+"/withdraw",s.reason(s.version("screening_cases",s.screenCase)),key()),200);assertEquals("ENDING",s.f.jdbc.queryForObject("SELECT state FROM workspace_meetings WHERE id=?",String.class,meeting));assertEquals(0,s.f.jdbc.queryForObject("SELECT COUNT(*) FROM workspace_meeting_identities WHERE meeting_id=? AND disabled_at IS NULL",Integer.class,meeting));assertEquals(409,call(s.student,"POST","/collaboration/conversations/"+conversation+"/messages",object("clientMessageId",key(),"text","Too late","fileIds",List.of(),"resourceRef",null,"replyToMessageId",null,"mentionUserIds",List.of())).statusCode());drain();assertEquals("ENDED",s.f.jdbc.queryForObject("SELECT state FROM workspace_meetings WHERE id=?",String.class,meeting));assertTrue(provider.revoked.size()>0);
    }
    @Test void revokingInterviewerAssignmentReconcilesIssuedIdentity()throws Exception{
        open();String admission=s.ok(call(s.assessor,"POST","/meetings/"+meeting+"/admissions",Map.of("scheduleVersion",1)),201).get("id").toString();s.ok(call(s.assessor,"POST","/meetings/"+meeting+"/join",Map.of("admissionId",admission,"scheduleVersion",1)),200);String grant=s.f.jdbc.queryForObject("SELECT id FROM screening_assignments WHERE plan_id=?",String.class,s.plan);s.ok(s.call(s.manager,"POST","/assignments/"+grant+"/revoke",s.reason(s.version("screening_assignments",grant)),key()),200);worker.reconcile();drain();assertEquals(401,call(s.assessor,"GET","/meetings/"+meeting,null).statusCode());s.assessor=s.f.hr=s.f.login("hr@example.test");assertEquals(404,call(s.assessor,"GET","/meetings/"+meeting,null).statusCode());assertEquals(0,s.f.jdbc.queryForObject("SELECT COUNT(*) FROM workspace_meeting_identities WHERE meeting_id=? AND revoked_at IS NULL",Integer.class,meeting));
    }
    @Test void interviewThenWrittenAssessmentBelongToSameStudentAndPlan()throws Exception{
        String written=s.extraTemplate();s.ok(s.call(s.manager,"POST","/plans/"+s.plan+"/rounds",s.roundInput("WRITTEN",written),key()),200);
        open();end();elapsed();s.ok(s.call(s.assessor,"POST","/cases/"+s.screenCase+"/interview-completion",attendance("HELD"),key()),200);
        String first=s.screenCase;String result=s.grade("PASS");s.publish(result);assertEquals(409,s.acceptT5());
        s.inviteRound(2);s.confirm();assertNotEquals(first,s.screenCase);assertEquals("WRITTEN",s.f.jdbc.queryForObject("SELECT method FROM screening_cases WHERE id=?",String.class,s.screenCase));
        assertEquals(404,createDeniedForWritten());String attempt=s.start();s.finalAnswer(attempt,"Manual written evidence after interview");result=s.grade("PASS");s.publish(result);assertEquals(200,s.acceptT5());
    }
    int createDeniedForWritten()throws Exception{return call(s.assessor,"POST","/meetings",object("owner",Map.of("ownerType","SCREENING_CASE","ownerId",s.screenCase),"title","Not an interview","startsAt",Instant.now().plusSeconds(60).truncatedTo(java.time.temporal.ChronoUnit.SECONDS),"endsAt",Instant.now().plusSeconds(660).truncatedTo(java.time.temporal.ChronoUnit.SECONDS),"participants",List.of(Map.of("userId",ScreeningIT.id(4),"role","HOST"),Map.of("userId",ScreeningIT.id(6),"role","ATTENDEE")))).statusCode();}

    @Test void writtenThenInterviewKeepsOneStudentAndRequiresBothRealWorkflowResults()throws Exception{
        s.ok(s.call(s.manager,"POST","/plans/"+s.plan+"/close",s.reason(s.version("screening_plans",s.plan)),key()),200);
        s.makePlan("WRITTEN","TEXT");s.ok(s.call(s.manager,"POST","/plans/"+s.plan+"/rounds",s.roundInput("INTERVIEW",null),key()),200);
        s.inviteRound(1);s.confirm();String first=s.screenCase;String attempt=s.start();s.finalAnswer(attempt,"Written practical evidence");String result=s.grade("PASS");s.publish(result);assertEquals(409,s.acceptT5());
        s.inviteRound(2);s.confirm();assertEquals("INTERVIEW",s.f.jdbc.queryForObject("SELECT method FROM screening_cases WHERE id=?",String.class,s.screenCase));
        meeting=create();open();end();elapsed();s.ok(s.call(s.assessor,"POST","/cases/"+s.screenCase+"/interview-completion",attendance("HELD"),key()),200);
        result=s.grade("PASS");s.publish(result);assertEquals(200,s.acceptT5());
        assertEquals(2,s.f.jdbc.queryForObject("SELECT COUNT(*) FROM screening_cases WHERE plan_id=? AND student_user_id=?",Integer.class,s.plan,ScreeningIT.id(6)));
        assertEquals(200,s.call(s.student,"GET","/cases/"+first+"/result",null,null).statusCode());
    }

}
