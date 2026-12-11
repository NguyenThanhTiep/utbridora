package vn.utbridora.auth;

import java.net.URI;
import java.net.http.*;
import java.time.*;
import java.util.*;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.ApplicationContext;
import org.springframework.test.context.*;
import org.testcontainers.containers.GenericContainer;
import vn.utbridora.auth.notifications.*;
import vn.utbridora.auth.audit.AuditService;
import static org.junit.jupiter.api.Assertions.*;

/** Real isolated MySQL/session/CSRF/business commands and captured SMTP. Never demo or Internet recipients. */
@SpringBootTest(webEnvironment=SpringBootTest.WebEnvironment.RANDOM_PORT,properties={
    "app.bootstrap.admin.email=","app.bootstrap.admin.password=","app.t5.placement-delivery.enabled=false",
    "app.t3.week3.http.enabled=true","app.t3.case-closure-delivery.enabled=false","app.collaboration.enabled=true",
    "app.meetings.enabled=true","app.screening.enabled=true","app.freelance.enabled=true",
    "app.notification-center.enabled=true","app.notification-center.worker-enabled=false",
    "app.notification-center.mail-enabled=true","app.notification-center.local-preview=true",
    "app.public-url=http://localhost:8084","spring.mail.properties.mail.smtp.auth=false",
    "spring.mail.properties.mail.smtp.starttls.enable=false","app.onboarding.mail.worker-enabled=false"})
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class NotificationCenterIT {
    static final GenericContainer<?> MAIL=new GenericContainer<>("axllent/mailpit:latest").withExposedPorts(1025,8025);
    static {MAIL.start();}
    @DynamicPropertySource static void db(DynamicPropertyRegistry p){T3OperationsIT.db(p);p.add("spring.mail.host",MAIL::getHost);p.add("spring.mail.port",()->MAIL.getMappedPort(1025));}
    @Autowired ApplicationContext context;@LocalServerPort int port;
    @Autowired NotificationProjection projection;@Autowired NotificationReminders reminders;@Autowired NotificationWorker worker;@Autowired NotificationService inbox;@Autowired AuditService audit;
    @Autowired NotificationMailQueue queue;@Autowired NotificationStore store;
    T3OperationsIT f;T3OperationsIT.Browser hr,student,mentor,creator;String group,caseId,mentorGrant;
    @BeforeAll void init(){vn.utbridora.auth.support.QuietSql.apply();f=new T3OperationsIT();context.getAutowireCapableBeanFactory().autowireBean(f);f.port=port;f.hash();}
    @BeforeEach void fixture()throws Exception{f.fixture();caseId=f.readyCase();hr=f.login(f.hr,f.hrGrant);group=f.group(hr,f.cohort(hr),List.of(f.placement));mentorGrant=f.grant("MENTOR",f.mentor.id,f.hr.id,f.hrGrant,null,group);student=f.login(f.student,null);mentor=f.login(f.mentor,mentorGrant);var author=f.user(vn.utbridora.auth.user.Role.ENTERPRISE,f.enterprise);creator=f.login(author,f.grant("MENTOR",author.id,f.hr.id,f.hrGrant,null,group));for(int i=0;i<30&&projection.project()>0;i++){} f.jdbc.update("UPDATE notification_center_mail SET state='SUPPRESSED' WHERE state='QUEUED'");}
    String task()throws Exception{return f.field(f.ok(creator.call("POST","/t3/tasks",f.task(group,List.of(caseId)),f.id(),true),201),"taskId");}
    String assignment(String task){return f.jdbc.queryForObject("SELECT id FROM internship_task_assignments WHERE task_id=? AND student_user_id=?",String.class,task,f.student.id);}
    String notice(String user,String resource){return f.jdbc.queryForList("SELECT id FROM notification_center_items WHERE recipient_id=? AND resource_id=? ORDER BY sequence DESC",String.class,user,resource).getFirst();}
    String json(T3OperationsIT.Browser b,String path)throws Exception{return f.ok(b.call("GET",path,null,null,false),200);}
    long notices(String user,String resource){return f.jdbc.queryForObject("SELECT COUNT(*) FROM notification_center_items WHERE recipient_id=? AND resource_id=?",Long.class,user,resource);}
    void drain(){for(int i=0;i<100&&worker.runOne();i++){} }

    @Test void assignmentCreatesOwnNoticeAndRealAutomaticMailWithoutSendGrant()throws Exception{
        String task=task(),aid=assignment(task);projection.project();String id=notice(f.student.id,aid);
        assertTrue(json(student,"/notification-center?category=tasks").contains(id));assertEquals(404,f.login(f.otherStudent,null).call("POST","/notification-center/"+id+"/open",Map.of(),f.id(),true).statusCode());
        String target=f.ok(student.call("POST","/notification-center/"+id+"/open",Map.of(),f.id(),true),200);assertTrue(target.contains("/thuc-tap/nhiem-vu#assignment="+aid));
        drain();assertEquals("SENT",f.jdbc.queryForObject("SELECT state FROM notification_center_mail WHERE notification_id=?",String.class,id));
        var response=HttpClient.newHttpClient().send(HttpRequest.newBuilder(URI.create("http://"+MAIL.getHost()+":"+MAIL.getMappedPort(8025)+"/api/v1/search?query="+java.net.URLEncoder.encode("to:"+f.student.email,java.nio.charset.StandardCharsets.UTF_8))).GET().build(),HttpResponse.BodyHandlers.ofString());
        assertEquals(200,response.statusCode());assertTrue(response.body().contains("UT.Bridora"));
    }
    @Test void committedEventReplayAndWorkerReplayDoNotDuplicateRecipientsOrMail()throws Exception{
        String aid=assignment(task());projection.project();long before=notices(f.student.id,aid);projection.project();projection.project();assertEquals(before,notices(f.student.id,aid));
        String id=notice(f.student.id,aid);assertEquals(1,f.jdbc.queryForObject("SELECT COUNT(*) FROM notification_center_mail WHERE notification_id=?",Integer.class,id));drain();drain();assertEquals(1,f.jdbc.queryForObject("SELECT attempts FROM notification_center_mail WHERE notification_id=?",Integer.class,id));
    }
    @Test void readStatePersistsAcrossSessionsAndStaleAlreadyReadIsNoOp()throws Exception{
        String aid=assignment(task());projection.project();String id=notice(f.student.id,aid);var otherSession=f.login(f.student,null);
        f.ok(student.call("POST","/notification-center/"+id+"/read",Map.of("expectedVersion",1),f.id(),true),200);f.ok(otherSession.call("POST","/notification-center/"+id+"/read",Map.of("expectedVersion",1),f.id(),true),200);
        assertTrue(json(otherSession,"/notification-center?state=read").contains(id));assertFalse(json(otherSession,"/notification-center?state=unread").contains(id));
    }
    @Test void revokedAssignmentKeepsSafeHistoryButSuppressesMailAndNavigation()throws Exception{
        String aid=assignment(task());projection.project();String id=notice(f.mentor.id,aid);f.jdbc.update("UPDATE internship_context_assignments SET active=false WHERE id=?",mentorGrant);
        assertEquals(404,mentor.call("POST","/notification-center/"+id+"/open",Map.of(),f.id(),true).statusCode());drain();assertEquals("SUPPRESSED",f.jdbc.queryForObject("SELECT state FROM notification_center_mail WHERE notification_id=?",String.class,id));assertTrue(json(mentor,"/notification-center").contains(id));
    }
    @Test void taskRemindersUseSeparateDueGenerationsAndStopAfterSubmission()throws Exception{
        String task=task(),aid=assignment(task);f.jdbc.update("UPDATE internship_tasks SET due_at=DATE_ADD(UTC_TIMESTAMP(6),INTERVAL 120 MINUTE) WHERE id=?",task);reminders.run();reminders.run();
        assertEquals(1,f.jdbc.queryForObject("SELECT COUNT(*) FROM notification_center_items WHERE recipient_id=? AND resource_id=? AND category='deadlines'",Integer.class,f.student.id,aid));
        f.jdbc.update("UPDATE internship_tasks SET due_at=DATE_ADD(UTC_TIMESTAMP(6),INTERVAL 30 MINUTE) WHERE id=?",task);reminders.run();assertEquals(2,notices(f.student.id,aid));
        f.jdbc.update("UPDATE internship_task_assignments SET state='SUBMITTED' WHERE id=?",aid);reminders.run();drain();assertEquals(0,f.jdbc.queryForObject("SELECT COUNT(*) FROM notification_center_mail d JOIN notification_center_items n ON n.id=d.notification_id WHERE n.resource_id=? AND n.category='deadlines' AND d.state='SENT'",Integer.class,aid));
    }
    @Test void overdueNotifiesStudentAndCurrentMentorButNotOutsider()throws Exception{
        String task=task(),aid=assignment(task);f.jdbc.update("UPDATE internship_tasks SET due_at=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 MINUTE) WHERE id=?",task);reminders.run();
        assertEquals(1,notices(f.student.id,aid));assertEquals(1,notices(f.mentor.id,aid));assertEquals(0,notices(f.otherStudent.id,aid));
    }
    @Test void verificationRejectionIsDurableAndNotLostAfterNextState()throws Exception{
        String verification=f.jdbc.queryForObject("SELECT id FROM enterprise_verifications WHERE enterprise_org_id=? AND school_org_id=?",String.class,f.enterprise,f.school);
        f.tx.executeWithoutResult(s->{f.jdbc.update("UPDATE enterprise_verifications SET state='REJECTED',version=2 WHERE id=?",verification);audit.verificationChanged(f.staff.id,verification,"ENTERPRISE_VERIFICATION_REJECTED",f.school,1,2,"INVALID_EVIDENCE",null,List.of());});projection.project();String id=notice(f.hr.id,verification);
        f.jdbc.update("UPDATE enterprise_verifications SET state='NEEDS_CHANGES',version=3 WHERE id=?",verification);projection.project();assertTrue(json(hr,"/notification-center?category=verification").contains(id));
    }
    @Test void rolledBackAuditDoesNotCreateNotificationOrEmail()throws Exception{
        String verification=f.jdbc.queryForObject("SELECT id FROM enterprise_verifications WHERE enterprise_org_id=? AND school_org_id=?",String.class,f.enterprise,f.school);
        f.tx.executeWithoutResult(s->{audit.verificationChanged(f.staff.id,verification,"ENTERPRISE_VERIFICATION_REJECTED",f.school,1,2,"INVALID_EVIDENCE",null,List.of());s.setRollbackOnly();});projection.project();assertEquals(0,notices(f.hr.id,verification));
    }
    @Test void readAllCannotMarkAnotherUsersInbox()throws Exception{
        String aid=assignment(task());projection.project();f.ok(student.call("POST","/notification-center/read-all",Map.of(),f.id(),true),200);
        assertEquals(0,f.jdbc.queryForObject("SELECT COUNT(*) FROM notification_center_items WHERE recipient_id=? AND read_at IS NULL",Integer.class,f.student.id));assertTrue(f.jdbc.queryForObject("SELECT COUNT(*) FROM notification_center_items WHERE recipient_id=? AND resource_id=? AND read_at IS NULL",Integer.class,f.mentor.id,aid)>0);
    }
    String conversation()throws Exception{return f.field(json(student,"/collaboration/conversations?ownerType=GROUP&ownerId="+group),"id");}
    void message(String room,String text)throws Exception{var body=new LinkedHashMap<String,Object>();body.put("clientMessageId",f.id());body.put("text",text);body.put("fileIds",List.of());body.put("resourceRef",null);body.put("replyToMessageId",null);body.put("mentionUserIds",List.of());f.ok(hr.call("POST","/collaboration/conversations/"+room+"/messages",body,f.id(),true),201);}
    @Test void unreadChatUsesOneFifteenMinuteDigestAndDoesNotCopyPrivateText()throws Exception{
        String room=conversation();message(room,"PRIVATE SYNTHETIC MESSAGE ONE");message(room,"PRIVATE SYNTHETIC MESSAGE TWO");projection.project();
        assertEquals(2,f.jdbc.queryForObject("SELECT COUNT(*) FROM notification_center_items WHERE recipient_id=? AND category='chat'",Integer.class,f.student.id));
        assertEquals(1,f.jdbc.queryForObject("SELECT COUNT(*) FROM notification_center_mail WHERE recipient_id=? AND bucket_key LIKE 'CHAT:%'",Integer.class,f.student.id));
        f.jdbc.update("UPDATE notification_center_mail SET next_at=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 SECOND) WHERE recipient_id=?",f.student.id);
        f.jdbc.update("UPDATE notification_center_mail SET next_at=DATE_ADD(UTC_TIMESTAMP(6),INTERVAL 1 DAY) WHERE recipient_id<>? AND state='QUEUED'",f.student.id);var lease=queue.claim();var send=queue.prepare(lease);assertNotNull(send);assertEquals("Bạn có tin nhắn chưa đọc",send.title());assertFalse(send.toString().contains("PRIVATE SYNTHETIC"));queue.finish(lease,true);
    }
    @Test void readingConversationBeforeDigestSuppressesAutomaticChatMail()throws Exception{
        String room=conversation();message(room,"Already read before digest");projection.project();
        f.ok(student.call("PUT","/collaboration/conversations/"+room+"/read-cursor",Map.of("throughSequence",1,"expectedVersion",0),f.id(),true),200);
        f.jdbc.update("UPDATE notification_center_mail SET next_at=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 SECOND) WHERE recipient_id=?",f.student.id);drain();
        assertEquals("SUPPRESSED",f.jdbc.queryForObject("SELECT state FROM notification_center_mail WHERE recipient_id=? AND bucket_key LIKE 'CHAT:%'",String.class,f.student.id));
    }
    @Test void sourceInboxReadReconcilesIntoCommonReadState()throws Exception{
        String room=conversation();message(room,"Read through old source inbox");projection.project();
        String legacy=f.jdbc.queryForObject("SELECT id FROM collaboration_notifications WHERE recipient_id=? AND conversation_id=?",String.class,f.student.id,room);
        long version=f.jdbc.queryForObject("SELECT version FROM collaboration_notifications WHERE id=?",Long.class,legacy);f.ok(student.call("POST","/notifications/"+legacy+"/read",Map.of("expectedVersion",version),f.id(),true),200);projection.project();
        assertEquals(1,f.jdbc.queryForObject("SELECT COUNT(*) FROM notification_center_items WHERE source_type='COLLAB' AND source_id=? AND read_at IS NOT NULL",Integer.class,legacy));
    }
    @Test void noHistoricalEmailBurstWhenImportingOldSourceRows()throws Exception{
        String room=conversation();message(room,"Old fixture history");f.jdbc.update("UPDATE collaboration_notifications SET created_at=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 2 DAY) WHERE conversation_id=?",room);projection.project();
        assertTrue(json(student,"/notification-center?category=chat").contains("Có tin nhắn mới"));assertEquals(0,f.jdbc.queryForObject("SELECT COUNT(*) FROM notification_center_mail WHERE recipient_id=? AND bucket_key LIKE 'CHAT:%'",Integer.class,f.student.id));
    }
    @Test void mentorMustStillHaveTheTaskGroupOrAuthorizedHandover()throws Exception{
        String aid=assignment(task());projection.project();String id=notice(f.mentor.id,aid);
        f.jdbc.update("DELETE FROM internship_cohort_cases WHERE case_id=? AND group_id=?",caseId,group);
        assertEquals(404,mentor.call("POST","/notification-center/"+id+"/open",Map.of(),f.id(),true).statusCode());drain();assertEquals("SUPPRESSED",f.jdbc.queryForObject("SELECT state FROM notification_center_mail WHERE notification_id=?",String.class,id));
    }
    @Test void deliveryRetriesAreBoundedAndAnExpiredLeaseCannotAcknowledgeANewClaim()throws Exception{
        String aid=assignment(task());projection.project();String n=notice(f.student.id,aid);
        f.jdbc.update("UPDATE notification_center_mail SET next_at=DATE_ADD(UTC_TIMESTAMP(6),INTERVAL 1 DAY) WHERE notification_id<>?",n);
        var old=queue.claim();assertNotNull(queue.prepare(old));queue.finish(old,false);
        assertEquals("QUEUED",f.jdbc.queryForObject("SELECT state FROM notification_center_mail WHERE id=?",String.class,old.id()));
        f.jdbc.update("UPDATE notification_center_mail SET next_at=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 SECOND) WHERE id=?",old.id());
        var stale=queue.claim();assertNotNull(queue.prepare(stale));f.jdbc.update("UPDATE notification_center_mail SET lease_until=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 SECOND) WHERE id=?",stale.id());var current=queue.claim();queue.finish(stale,true);
        assertEquals("LEASED",f.jdbc.queryForObject("SELECT state FROM notification_center_mail WHERE id=?",String.class,current.id()));
        f.jdbc.update("UPDATE notification_center_mail SET attempts=4 WHERE id=?",current.id());assertNotNull(queue.prepare(current));queue.finish(current,false);assertEquals("FAILED",f.jdbc.queryForObject("SELECT state FROM notification_center_mail WHERE id=?",String.class,current.id()));
    }
    @Test void groupReminderPolicyUsesExistingManagerScopeAndRejectsStudentOrStaleWrites()throws Exception{
        String path="/notification-center/policies/GROUP/"+group;assertTrue(Set.of(403,404).contains(student.call("GET",path,null,null,false).statusCode()));
        assertTrue(json(mentor,path).contains("1440"));var request=Map.of("expectedVersion",0,"beforeMinutes",List.of(120,15),"overdueMinutes",30);
        assertEquals(403,mentor.call("POST",path,request,f.id(),false).statusCode());f.ok(mentor.call("POST",path,request,f.id(),true),200);assertEquals(409,mentor.call("POST",path,request,f.id(),true).statusCode());
        String task=task(),aid=assignment(task);f.jdbc.update("UPDATE internship_tasks SET due_at=DATE_ADD(UTC_TIMESTAMP(6),INTERVAL 45 MINUTE) WHERE id=?",task);reminders.run();assertEquals(1,notices(f.student.id,aid));
    }
    @Test void reportSubmissionAndMentorReviewCreateDurableRoleScopedNotices()throws Exception{
        String monday=LocalDate.now(ZoneId.of("Asia/Ho_Chi_Minh")).with(java.time.temporal.TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY)).toString();
        String report=f.field(f.ok(student.call("POST","/t3/reports",Map.of("caseId",caseId,"weekStart",monday,"completedWork","Synthetic completed work","difficulties","No difficulty","nextPlan","Continue next week","evidenceFileIds",List.of()),f.id(),true),201),"reportId");
        f.ok(student.call("POST","/t3/reports/"+report+"/submit",Map.of("expectedVersion",1),f.id(),true),200);projection.project();assertTrue(json(mentor,"/notification-center?category=reports").contains("Có báo cáo tuần đã nộp"));
        f.ok(mentor.call("POST","/t3/reports/"+report+"/reviews",Map.of("expectedVersion",2,"comment","Synthetic mentor review"),f.id(),true),200);projection.project();assertTrue(json(student,"/notification-center?category=reports").contains("Báo cáo tuần đã có phản hồi"));assertEquals(0,notices(f.otherStudent.id,caseId));
    }
    @Test void capabilityRevocationGivesOnlySubjectASafeAccountNotice()throws Exception{
        f.tx.executeWithoutResult(s->audit.workflow(f.hr.id,"CAPABILITY_REVOKED",mentorGrant,f.school,Map.of("assignmentKind","MENTOR","reasonCode","SYNTHETIC_TEST")));projection.project();
        assertTrue(json(mentor,"/notification-center?category=organization").contains("quyền nghiệp vụ"));assertEquals(0,notices(f.student.id,mentorGrant));
    }
    @Test void scheduledMeetingNotifiesInviteeAndUnansweredRsvpIsRemindedOnlyOnce()throws Exception{
        Instant start=Instant.now().plusSeconds(600).truncatedTo(java.time.temporal.ChronoUnit.SECONDS),end=start.plusSeconds(1800);
        String meeting=f.field(f.ok(hr.call("POST","/meetings",Map.of("owner",Map.of("ownerType","GROUP","ownerId",group),"title","Synthetic notification meeting","startsAt",start.toString(),"endsAt",end.toString(),"participants",List.of(Map.of("userId",f.hr.id,"role","HOST"),Map.of("userId",f.student.id,"role","ATTENDEE"))),f.id(),true),201),"id");
        context.getBean(vn.utbridora.auth.meetings.MeetingNotifications.class).deliverDue();projection.project();reminders.run();reminders.run();
        assertEquals(1,f.jdbc.queryForObject("SELECT COUNT(*) FROM notification_center_items WHERE recipient_id=? AND event_key LIKE ?",Integer.class,f.student.id,"RSVP_DUE:"+meeting+":%"));
        assertTrue(f.ok(student.call("POST","/notification-center/"+notice(f.student.id,meeting)+"/open",Map.of(),f.id(),true),200).contains("#meeting="+meeting));
        var rsvp=new HashMap<String,Object>();rsvp.put("expectedVersion",1);rsvp.put("response","ACCEPT");rsvp.put("note",null);rsvp.put("suggestedStartsAt",null);f.ok(student.call("POST","/meetings/"+meeting+"/rsvp",rsvp,f.id(),true),200);drain();assertEquals("SUPPRESSED",f.jdbc.queryForObject("SELECT d.state FROM notification_center_mail d JOIN notification_center_items n ON n.id=d.notification_id WHERE n.event_key=? AND n.recipient_id=?",String.class,"RSVP_DUE:"+meeting+":1",f.student.id));
    }
    @Test void weeklyDeadlineUsesTheDomainDeadlineAndStopsWhenTheReportIsSubmitted()throws Exception{
        LocalDate week=LocalDate.now(ZoneId.of("Asia/Ho_Chi_Minh")).with(java.time.temporal.TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
        Instant due=vn.utbridora.auth.modules.internship.domain.WeeklyReportPolicy.dueAt(week);
        var producer=new NotificationReminders(f.jdbc,projection,Clock.fixed(due.minusSeconds(1800),ZoneOffset.UTC),context.getBean(NotificationAccess.class));
        f.tx.executeWithoutResult(s->producer.run());f.tx.executeWithoutResult(s->producer.run());
        String key="WEEKLY_DUE:"+caseId+":"+week+":1:60";
        assertEquals(1,f.jdbc.queryForObject("SELECT COUNT(*) FROM notification_center_items WHERE recipient_id=? AND event_key=?",Integer.class,f.student.id,key));
        String report=f.field(f.ok(student.call("POST","/t3/reports",Map.of("caseId",caseId,"weekStart",week.toString(),"completedWork","Synthetic work","difficulties","None","nextPlan","Continue","evidenceFileIds",List.of()),f.id(),true),201),"reportId");
        f.ok(student.call("POST","/t3/reports/"+report+"/submit",Map.of("expectedVersion",1),f.id(),true),200);f.tx.executeWithoutResult(s->producer.run());f.jdbc.update("UPDATE notification_center_mail SET next_at=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 SECOND) WHERE recipient_id=?",f.student.id);drain();
        assertEquals("SUPPRESSED",f.jdbc.queryForObject("SELECT d.state FROM notification_center_mail d JOIN notification_center_items n ON n.id=d.notification_id WHERE n.recipient_id=? AND n.event_key=?",String.class,f.student.id,key));
    }
    @Test void coordinationAndCaseClosureEventsStayScopedAndDurable()throws Exception{
        String issue=f.id();f.tx.executeWithoutResult(s->{f.jdbc.update("INSERT INTO internship_coordination_issues(id,case_id,category,description,owner_user_id,state,version,created_at,updated_at) VALUES(?,?,'COMMUNICATION','Synthetic issue',?,'OPEN',1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))",issue,caseId,f.mentor.id);audit.workflow(f.hr.id,"COORDINATION_ISSUE_CHANGED",issue,f.school,Map.of("enterpriseOrgId",f.enterprise,"schoolOrgId",f.school,"operation","CREATE","version",1));});projection.project();
        assertTrue(json(student,"/notification-center?category=operations").contains("yêu cầu phối hợp"));
        f.tx.executeWithoutResult(s->{f.jdbc.update("UPDATE internship_cases SET state='COMPLETED',version=version+1 WHERE id=?",caseId);audit.workflow(f.hr.id,"CASE_CLOSED",caseId,f.school,Map.of("placementId",f.placement,"caseVersion",3,"decision","COMPLETE","decisionRef","SYNTHETIC-CLOSURE","reasonCode","SYNTHETIC_TEST"));});projection.project();
        assertTrue(json(student,"/notification-center?category=operations").contains("Hồ sơ thực tập đã kết thúc"));assertEquals(0,notices(f.otherStudent.id,caseId));
    }
    @Test void termPolicyIsInheritedByGroupsAndRequiresCurrentSchoolDelegation()throws Exception{
        String path="/notification-center/policies/TERM/"+f.term;var staff=f.login(f.staff,null);
        assertEquals(404,student.call("GET",path,null,null,false).statusCode());f.ok(staff.call("POST",path,Map.of("expectedVersion",0,"beforeMinutes",List.of(180,30),"overdueMinutes",10),f.id(),true),200);
        assertTrue(json(mentor,"/notification-center/policies/GROUP/"+group).contains("180"));f.jdbc.update("UPDATE school_delegations SET active=false WHERE id=?",f.sd);assertEquals(404,staff.call("GET",path,null,null,false).statusCode());
    }
    @Test void changingReminderPolicySuppressesQueuedMailFromTheOldSchedule()throws Exception{
        String task=task(),aid=assignment(task);f.jdbc.update("UPDATE internship_tasks SET due_at=DATE_ADD(UTC_TIMESTAMP(6),INTERVAL 120 MINUTE) WHERE id=?",task);reminders.run();String id=notice(f.student.id,aid);
        f.ok(mentor.call("POST","/notification-center/policies/GROUP/"+group,Map.of("expectedVersion",0,"beforeMinutes",List.of(15),"overdueMinutes",0),f.id(),true),200);drain();assertEquals("SUPPRESSED",f.jdbc.queryForObject("SELECT state FROM notification_center_mail WHERE notification_id=?",String.class,id));
    }
}
