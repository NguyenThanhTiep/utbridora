package vn.utbridora.auth;

import java.time.*;
import java.util.*;
import java.util.concurrent.*;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.ApplicationContext;
import org.springframework.context.annotation.*;
import org.springframework.test.context.*;
import vn.utbridora.auth.meetings.*;
import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(webEnvironment=SpringBootTest.WebEnvironment.RANDOM_PORT,properties={
    "app.bootstrap.admin.email=","app.bootstrap.admin.password=","app.t5.placement-delivery.enabled=false",
    "app.t3.week3.http.enabled=true","app.t3.case-closure-delivery.enabled=false","app.meetings.enabled=true",
    "app.collaboration.enabled=true","app.meetings.media-enabled=true","app.meetings.worker-enabled=false",
    "app.meetings.credential-key=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=","logging.level.org.springframework.jdbc=WARN","app.notification-center.enabled=true","app.notification-center.worker-enabled=false"})
@Import(MeetingMediaIT.Config.class) @TestInstance(TestInstance.Lifecycle.PER_CLASS)
class MeetingMediaIT {
    @DynamicPropertySource static void db(DynamicPropertyRegistry p){T3OperationsIT.db(p);}
    @TestConfiguration static class Config {@Bean @Primary FakeMedia media(){return new FakeMedia();}}
    static class FakeMedia implements MeetingProvider {
        final Set<String> rooms=ConcurrentHashMap.newKeySet(),revoked=ConcurrentHashMap.newKeySet();boolean failCreate,failRemove,failDelete;int issues;Runnable onCreate;
        public void create(String r){assertFalse(org.springframework.transaction.support.TransactionSynchronizationManager.isActualTransactionActive());rooms.add(r);if(onCreate!=null)onCreate.run();if(failCreate)throw new IllegalStateException();}
        public boolean absent(String r){return !rooms.contains(r);}public void remove(String r,String i,long cutoff){assertFalse(org.springframework.transaction.support.TransactionSynchronizationManager.isActualTransactionActive());assertTrue(Math.abs(cutoff-Instant.now().getEpochSecond())<=2);if(failRemove)throw new IllegalStateException();revoked.add(i);}
        public void delete(String r){if(failDelete)throw new IllegalStateException();rooms.remove(r);}public String serverUrl(){return "wss://synthetic.livekit.cloud";}
        public String token(String r,String i,Instant exp){issues++;return "synthetic-credential-"+UUID.randomUUID();}public Event verify(String raw,String auth){throw vn.utbridora.auth.operations.WorkflowValues.failure(401,"PROVIDER_SIGNATURE_INVALID");}
        void reset(){rooms.clear();revoked.clear();failCreate=failRemove=failDelete=false;issues=0;onCreate=null;}
    }
    @Autowired ApplicationContext context;@LocalServerPort int port;@Autowired FakeMedia provider;@Autowired MeetingMediaWorker worker;@Autowired MeetingNotifications notifications;
    @Autowired vn.utbridora.auth.notifications.NotificationProjection notificationProjection;
    MeetingScheduleIT c;T3OperationsIT f;T3OperationsIT.Browser hr,student;String meeting;
    @BeforeAll void setup(){c=new MeetingScheduleIT();c.context=context;c.port=port;c.setup();f=c.f;}
    @BeforeEach void fixture()throws Exception{c.fixture();hr=c.hr;student=c.student;provider.reset();c.start=Instant.now().plusSeconds(60).truncatedTo(java.time.temporal.ChronoUnit.SECONDS);c.end=c.start.plusSeconds(1800);meeting=c.make();}
    long version(){return f.jdbc.queryForObject("SELECT version FROM workspace_meetings WHERE id=?",Long.class,meeting);}
    Map<String,Object> expected(){return Map.of("expectedVersion",version());}
    String path(String suffix){return "/meetings/"+meeting+suffix;}
    void accept()throws Exception{f.ok(student.call("POST",path("/rsvp"),c.rsvp(version(),"ACCEPT"),c.id(),true),200);}
    void open()throws Exception{f.ok(hr.call("POST",path("/open"),expected(),c.id(),true),200);}
    String request(T3OperationsIT.Browser b)throws Exception{return f.field(f.ok(b.call("POST",path("/admissions"),Map.of("scheduleVersion",1),c.id(),true),201),"id");}
    void approve(String a)throws Exception{f.ok(hr.call("POST",path("/admissions/"+a+"/decision"),Map.of("expectedVersion",1,"decision","APPROVE"),c.id(),true),200);}
    Map<String,Object> join(String a){return Map.of("admissionId",a,"scheduleVersion",1);}
    Map<String,Object> reason(){return Map.of("expectedVersion",version(),"reasonCode","HOST_DECISION","decisionRef","synthetic-media-review");}
    void drain(){for(String id:f.jdbc.queryForList("SELECT id FROM workspace_meeting_media_jobs WHERE meeting_id=? AND state<>'CONFIRMED'",String.class,meeting)){f.jdbc.update("UPDATE workspace_meeting_media_jobs SET next_at=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 SECOND) WHERE id=?",id);worker.process(id);}}
    @Test void waitingApprovalFromApprovalClockAndEncryptedExactRetry()throws Exception{
        accept();open();String aid=request(student);assertEquals(409,student.call("POST",path("/join"),join(aid),c.id(),true).statusCode());
        f.jdbc.update("UPDATE workspace_meeting_admissions SET requested_at=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 290 SECOND) WHERE id=?",aid);approve(aid);
        String actual=f.ok(student.call("GET",path("/admissions/"+aid),null,null,false),200);Instant expiry=Instant.parse(f.field(actual,"expiresAt"));assertTrue(Duration.between(Instant.now(),expiry).toSeconds()>=58);
        String key=c.id();var first=student.call("POST",path("/join"),join(aid),key,true);String body=f.ok(first,200);assertEquals("no-store",first.headers().firstValue("Cache-Control").orElseThrow());assertEquals(body,f.ok(student.call("POST",path("/join"),join(aid),key,true),200));assertEquals(1,provider.issues);
        String token=f.field(body,"accessToken");String stored=f.jdbc.queryForObject("SELECT ciphertext FROM workspace_meeting_join_receipts WHERE idempotency_key=?",String.class,key);assertFalse(stored.contains(token));assertEquals(0,f.jdbc.queryForObject("SELECT COUNT(*) FROM operation_records WHERE response_json LIKE ?",Integer.class,"%"+token+"%"));assertEquals(0,f.jdbc.queryForObject("SELECT COUNT(*) FROM audit_logs WHERE metadata_json LIKE ?",Integer.class,"%"+token+"%"));
        assertTrue(Duration.between(Instant.now(),Instant.parse(f.field(body,"expiresAt"))).toSeconds()<=90);assertEquals(404,c.mentor.call("GET",path("/admissions/"+aid),null,null,false).statusCode());
    }
    @Test void hostPolicyStillCreatesAndConsumesOwnAdmission()throws Exception{open();String aid=request(hr);String body=f.ok(hr.call("POST",path("/join"),join(aid),c.id(),true),200);assertTrue(body.contains("participantIdentity"));assertEquals("CONSUMED",f.jdbc.queryForObject("SELECT state FROM workspace_meeting_admissions WHERE id=?",String.class,aid));}
    @Test void invitedParticipantCanRespondAfterHostOpenedWithoutBypassingAdmission()throws Exception{open();assertEquals(409,student.call("POST",path("/admissions"),Map.of("scheduleVersion",1),c.id(),true).statusCode());long current=version();f.ok(student.call("POST",path("/rsvp"),c.rsvp(current,"ACCEPT"),c.id(),true),200);String admission=request(student);assertEquals("WAITING",f.jdbc.queryForObject("SELECT state FROM workspace_meeting_admissions WHERE id=?",String.class,admission));notificationProjection.project();assertEquals(1,f.jdbc.queryForObject("SELECT COUNT(*) FROM notification_center_items WHERE recipient_id=? AND resource_id=? AND title='Có người xin vào phòng chờ'",Integer.class,f.hr.id,meeting));assertEquals(409,student.call("POST",path("/join"),join(admission),c.id(),true).statusCode());approve(admission);f.ok(student.call("POST",path("/join"),join(admission),c.id(),true),200);}
    @Test void onlyJoinedSessionCanReadRoomDisplayNames() throws Exception {
        f.jdbc.update("UPDATE users SET display_name=? WHERE id=?", "Sinh vien Thu", f.student.id);
        accept();
        open();
        String hostAdmission = request(hr);
        f.ok(hr.call("POST", path("/join"), join(hostAdmission), c.id(), true), 200);
        assertEquals(404, student.call("GET", path("/media-participants"), null, null, false).statusCode());
        String admission = request(student);
        approve(admission);
        String credential = f.ok(student.call("POST", path("/join"), join(admission), c.id(), true), 200);
        String identity = f.field(credential, "participantIdentity");
        String labels = f.ok(hr.call("GET", path("/media-participants"), null, null, false), 200);
        assertFalse(labels.contains("Sinh vien Thu")); // The joined-session fence does not replace profile sharing.
        assertFalse(labels.contains(identity));
        assertFalse(labels.contains(f.student.id));
        var otherSession = f.login(f.student, null);
        assertEquals(404, otherSession.call("GET", path("/media-participants"), null, null, false).statusCode());

        String roster = c.id();
        String academicName = "Sinh vien da chia se ho ten";
        String termCode = f.jdbc.queryForObject("SELECT term_code FROM terms WHERE id=?", String.class, f.term);
        f.jdbc.update("""
            INSERT INTO student_rosters(id,school_org_id,student_code,user_id,full_name,email,major_code,term_code,created_at)
            VALUES (?,?,'MEETING01',?,?,?,'IT',?,UTC_TIMESTAMP(6))
            """, roster, f.school, f.student.id, academicName, f.student.email, termCode);
        f.jdbc.update("""
            INSERT INTO student_term_eligibilities(id,student_roster_id,term_code,user_id,school_org_id,term_id,created_at)
            VALUES (?,?,?,?,?,?,UTC_TIMESTAMP(6))
            """, c.id(), roster, termCode, f.student.id, f.school, f.term);
        f.jdbc.update("INSERT INTO school_sharing_policies VALUES (?,?,1,JSON_ARRAY('displayName'),UTC_TIMESTAMP(6),?)",
            f.school, f.term, f.staff.id);
        f.jdbc.update("""
            INSERT INTO internship_name_shares(student_user_id,school_org_id,enterprise_org_id,sharing_enabled,version,updated_at)
            VALUES (?,?,?,TRUE,1,UTC_TIMESTAMP(6))
            """, f.student.id, f.school, f.enterprise);
        labels = f.ok(hr.call("GET", path("/media-participants"), null, null, false), 200);
        assertEquals(academicName, f.json.readTree(labels).path(identity).asString());
        f.jdbc.update("UPDATE internship_name_shares SET sharing_enabled=FALSE WHERE student_user_id=?", f.student.id);
        labels = f.ok(hr.call("GET", path("/media-participants"), null, null, false), 200);
        assertFalse(f.json.readTree(labels).has(identity));
    }
    @Test void onlyJoinedHostCanPinForTheRoomAndClosedConnectionsStopBeingPinned() throws Exception {
        accept();
        open();
        String guestAdmission = request(student);
        approve(guestAdmission);
        String guest = f.field(f.ok(student.call("POST", path("/join"), join(guestAdmission), c.id(), true), 200), "participantIdentity");
        String pin = path("/presentation-pin/" + guest);
        assertEquals(404, hr.call("PUT", pin, null, null, true).statusCode());
        String hostAdmission = request(hr);
        f.ok(hr.call("POST", path("/join"), join(hostAdmission), c.id(), true), 200);
        assertEquals(404, student.call("PUT", pin, null, null, true).statusCode());
        assertEquals(204, hr.call("PUT", pin, null, null, true).statusCode());
        assertEquals(guest, f.field(f.ok(student.call("GET", path(""), null, null, false), 200), "presentationPinIdentity"));
        assertEquals(204, hr.call("DELETE", path("/presentation-pin"), null, null, true).statusCode());
        assertFalse(f.ok(student.call("GET", path(""), null, null, false), 200).contains(guest));
        assertEquals(204, hr.call("PUT", pin, null, null, true).statusCode());
        f.ok(student.call("POST", path("/leave"), Map.of(), c.id(), true), 202);
        assertFalse(f.ok(hr.call("GET", path(""), null, null, false), 200).contains(guest));
    }
    @Test void noResponseDeclineWindowAndOutsiderNeverGetTokens()throws Exception{open();assertEquals(409,student.call("POST",path("/admissions"),Map.of("scheduleVersion",1),c.id(),true).statusCode());assertEquals(404,f.login(f.otherStudent,null).call("POST",path("/admissions"),Map.of("scheduleVersion",1),c.id(),true).statusCode());assertEquals(404,student.call("GET",path("/admissions"),null,null,false).statusCode());assertEquals(0,provider.issues);}
    @Test void anInvitedStudentCanConfirmAttendanceAfterTheGroupRoomOpens() throws Exception {
        open();
        var before = f.ok(student.call("GET", path(""), null, null, false), 200);
        assertTrue(before.contains("CONFIRM_ATTENDANCE"));
        var confirmed = f.ok(student.call("POST", path("/rsvp"), c.rsvp(version(), "ACCEPT"), c.id(), true), 200);
        assertFalse(confirmed.contains("CONFIRM_ATTENDANCE"));
        assertTrue(confirmed.contains("MEDIA_ACTIVE"));
        String admission = request(student);
        var queue = f.ok(hr.call("GET", path("/admissions"), null, null, false), 200);
        assertTrue(queue.contains(admission));
        assertEquals(409, student.call("POST", path("/join"), join(admission), c.id(), true).statusCode());
        assertEquals(0, provider.issues);
    }
    @Test void expiredAdmissionAndGenerationCannotJoin()throws Exception{accept();open();String aid=request(student);approve(aid);f.jdbc.update("UPDATE workspace_meeting_admissions SET expires_at=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 SECOND) WHERE id=?",aid);assertEquals(409,student.call("POST",path("/join"),join(aid),c.id(),true).statusCode());assertEquals(409,student.call("POST",path("/admissions"),Map.of("scheduleVersion",2),c.id(),true).statusCode());assertEquals(0,provider.issues);}
    @Test void returningStudentKeepsApprovalAfterOldConnectionCloses() throws Exception {
        accept();
        open();
        assertFalse(f.ok(student.call("GET", path(""), null, null, false), 200).contains("MEDIA_REJOIN"));
        String first = request(student);
        approve(first);
        f.ok(student.call("POST", path("/join"), join(first), c.id(), true), 200);
        var returning = f.login(f.student, null);
        assertTrue(f.ok(returning.call("GET", path(""), null, null, false), 200).contains("MEDIA_REJOIN"));
        f.ok(returning.call("POST", path("/leave"), Map.of(), c.id(), true), 202);
        String approval = f.ok(returning.call("POST", path("/admissions"), Map.of("scheduleVersion", 1), c.id(), true), 201);
        assertEquals("APPROVED", f.field(approval, "state"));
        String next = f.field(approval, "id");
        assertNotEquals(first, next);
        assertEquals(409, returning.call("POST", path("/join"), join(next), c.id(), true).statusCode());
        drain();
        f.ok(returning.call("POST", path("/join"), join(next), c.id(), true), 200);
        assertEquals(2, provider.issues);
    }

    @Test void hostCanReturnToTheSameOpenRoomWithoutDisturbingAnAttendee() throws Exception {
        accept();
        open();
        String guest = request(student);
        approve(guest);
        String guestIdentity = f.field(f.ok(student.call("POST", path("/join"), join(guest), c.id(), true), 200), "participantIdentity");
        String first = request(hr);
        f.ok(hr.call("POST", path("/join"), join(first), c.id(), true), 200);
        assertTrue(f.ok(hr.call("GET", path(""), null, null, false), 200).contains("MEDIA_REJOIN"));
        f.ok(hr.call("POST", path("/leave"), Map.of(), c.id(), true), 202);
        drain();
        String next = request(hr);
        assertNotEquals(first, next);
        f.ok(hr.call("POST", path("/join"), join(next), c.id(), true), 200);
        assertFalse(provider.revoked.contains(guestIdentity));
        assertEquals("OPEN", f.field(f.ok(hr.call("GET", path(""), null, null, false), 200), "state"));
        assertEquals(1, provider.rooms.size());
    }
    @Test void removeBlocksImmediatelyAndMustRevokeBeforeConfirmed()throws Exception{accept();open();String aid=request(student);approve(aid);String key=c.id(),joined=f.ok(student.call("POST",path("/join"),join(aid),key,true),200);String identity=f.field(joined,"participantIdentity");var input=reason();String removeKey=c.id();String op=f.ok(hr.call("POST",path("/participants/"+f.student.id+"/remove"),input,removeKey,true),202);assertEquals(op,f.ok(hr.call("POST",path("/participants/"+f.student.id+"/remove"),input,removeKey,true),202));assertFalse(provider.revoked.contains(identity));assertEquals(404,student.call("POST",path("/join"),join(aid),key,true).statusCode());provider.failRemove=true;drain();assertFalse(provider.revoked.contains(identity));assertTrue(f.ok(hr.call("GET",path("/media-operations/"+f.field(op,"id")),null,null,false),200).contains("FAILED"));provider.failRemove=false;drain();assertTrue(provider.revoked.contains(identity));}
    @Test void endingPersistedBeforeProviderFailureAndAllIssuedIdentitiesRevoked()throws Exception{accept();open();String a=request(student);approve(a);f.ok(student.call("POST",path("/join"),join(a),c.id(),true),200);String h=request(hr);f.ok(hr.call("POST",path("/join"),join(h),c.id(),true),200);String op=f.ok(hr.call("POST",path("/end"),reason(),c.id(),true),202);assertEquals("ENDING",f.jdbc.queryForObject("SELECT state FROM workspace_meetings WHERE id=?",String.class,meeting));assertEquals(409,hr.call("POST",path("/admissions"),Map.of("scheduleVersion",1),c.id(),true).statusCode());provider.failDelete=true;drain();assertEquals("DEGRADED",f.jdbc.queryForObject("SELECT media_enforcement FROM workspace_meetings WHERE id=?",String.class,meeting));assertEquals(2,provider.revoked.size());provider.failDelete=false;drain();assertEquals("ENDED",f.jdbc.queryForObject("SELECT state FROM workspace_meetings WHERE id=?",String.class,meeting));assertTrue(provider.rooms.isEmpty());assertTrue(f.ok(hr.call("GET",path("/media-operations/"+f.field(op,"id")),null,null,false),200).contains("CONFIRMED"));}
    @Test void providerOpenFailureDoesNotReportOpenAndBlocksReschedule()throws Exception{provider.failCreate=true;assertEquals(503,hr.call("POST",path("/open"),expected(),c.id(),true).statusCode());assertEquals("SCHEDULED",f.jdbc.queryForObject("SELECT state FROM workspace_meetings WHERE id=?",String.class,meeting));assertEquals(409,hr.call("PUT",path("/schedule"),c.schedule(version()),c.id(),true).statusCode());f.ok(hr.call("POST",path("/cancel"),c.cancel(version()),c.id(),true),200);drain();assertTrue(provider.rooms.isEmpty());assertEquals("CANCELLED",f.jdbc.queryForObject("SELECT state FROM workspace_meetings WHERE id=?",String.class,meeting));}
    @Test void lateProviderCreateAfterCancellationCannotReopenAndIsCleaned()throws Exception{provider.onCreate=()->{try{f.ok(hr.call("POST",path("/cancel"),c.cancel(version()),c.id(),true),200);}catch(Exception e){throw new RuntimeException(e);}};assertEquals(503,hr.call("POST",path("/open"),expected(),c.id(),true).statusCode());provider.onCreate=null;drain();assertTrue(provider.rooms.isEmpty());assertEquals("CANCELLED",f.jdbc.queryForObject("SELECT state FROM workspace_meetings WHERE id=?",String.class,meeting));}
    @Test void rescheduleExpiresWaitingAndForcesCurrentRsvp()throws Exception{accept();String aid=request(student);f.ok(hr.call("PUT",path("/schedule"),c.schedule(version()),c.id(),true),200);assertEquals("EXPIRED",f.jdbc.queryForObject("SELECT state FROM workspace_meeting_admissions WHERE id=?",String.class,aid));assertEquals(409,student.call("POST",path("/admissions"),Map.of("scheduleVersion",2),c.id(),true).statusCode());}
    @Test void invitationsAndReminderAreDurableDeduplicatedAndSafe()throws Exception{assertEquals(1,f.jdbc.queryForObject("SELECT COUNT(*) FROM collaboration_notifications WHERE resource_id=?",Integer.class,meeting));String body=f.ok(student.call("GET","/notifications",null,null,false),200);assertTrue(body.contains("MEETING_CHANGED"));assertFalse(body.contains("Synthetic group meeting"));notifications.deliverDue();notifications.deliverDue();assertEquals(3,f.jdbc.queryForObject("SELECT COUNT(*) FROM collaboration_notifications WHERE resource_id=?",Integer.class,meeting));assertEquals("DONE",f.jdbc.queryForObject("SELECT state FROM workspace_meeting_reminders WHERE meeting_id=?",String.class,meeting));}
    @Test void oldReminderGenerationAndCancelledSchedulesAreSuppressed()throws Exception{f.ok(hr.call("PUT",path("/schedule"),c.schedule(version()),c.id(),true),200);assertEquals("SUPPRESSED",f.jdbc.queryForObject("SELECT state FROM workspace_meeting_reminders WHERE meeting_id=? AND schedule_version=1",String.class,meeting));f.ok(hr.call("POST",path("/cancel"),c.cancel(version()),c.id(),true),200);f.jdbc.update("UPDATE workspace_meeting_reminders SET due_at=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 SECOND) WHERE meeting_id=?",meeting);notifications.deliverDue();assertEquals(0,f.jdbc.queryForObject("SELECT COUNT(*) FROM workspace_meeting_reminders WHERE meeting_id=? AND state='DONE'",Integer.class,meeting));}
    @Test void logoutAndOwnerRevocationCleanActiveMedia()throws Exception{accept();open();String aid=request(student);approve(aid);f.ok(student.call("POST",path("/join"),join(aid),c.id(),true),200);f.jdbc.update("DELETE FROM SPRING_SESSION WHERE PRINCIPAL_NAME=?",f.student.email);worker.reconcile();drain();assertEquals(1,provider.revoked.size());f.jdbc.update("UPDATE internship_context_assignments SET active=false WHERE id=?",f.hrGrant);worker.reconcile();drain();assertEquals("ENDED",f.jdbc.queryForObject("SELECT state FROM workspace_meetings WHERE id=?",String.class,meeting));}
    @Test void parallelJoinsConsumeOnceAndChangedIntentOrSessionCannotReplay()throws Exception{accept();open();String aid=request(student);approve(aid);String key=c.id();var other=f.login(f.student,null);try(var pool=Executors.newFixedThreadPool(2)){var results=pool.invokeAll(List.<Callable<Integer>>of(()->student.call("POST",path("/join"),join(aid),key,true).statusCode(),()->other.call("POST",path("/join"),join(aid),c.id(),true).statusCode()));assertEquals(List.of(200,409),results.stream().map(x->{try{return x.get();}catch(Exception e){throw new RuntimeException(e);}}).sorted().toList());}assertEquals(1,provider.issues);}
    @Test void webhookDuplicateAndStalePresenceNeverEndsOrProvesAttendance()throws Exception{open();String room=f.jdbc.queryForObject("SELECT room_ref FROM workspace_meetings WHERE id=?",String.class,meeting);var event=new MeetingProvider.Event(c.id(),"room_finished",room,null,Instant.now());worker.webhook(event);worker.webhook(event);assertEquals(1,f.jdbc.queryForObject("SELECT COUNT(*) FROM workspace_meeting_webhooks WHERE meeting_id=?",Integer.class,meeting));assertEquals("OPEN",f.jdbc.queryForObject("SELECT state FROM workspace_meetings WHERE id=?",String.class,meeting));assertEquals(401,hr.call("POST","/integrations/livekit/webhooks",Map.of(),null,false).statusCode());}
}
