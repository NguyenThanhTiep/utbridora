package vn.utbridora.auth;

import java.time.*;
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.util.concurrent.*;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.ApplicationContext;
import org.springframework.test.context.*;
import static org.junit.jupiter.api.Assertions.*;

/** Isolated real HTTP/session/CSRF/owner/MySQL. T3 prerequisites are synthetic, not demo data. */
@SpringBootTest(webEnvironment=SpringBootTest.WebEnvironment.RANDOM_PORT,properties={
    "app.bootstrap.admin.email=","app.bootstrap.admin.password=","app.t5.placement-delivery.enabled=false",
    "app.t3.week3.http.enabled=true","app.t3.case-closure-delivery.enabled=false","app.meetings.enabled=true",
    "logging.level.org.springframework.jdbc=WARN"})
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class MeetingScheduleIT {
    @DynamicPropertySource static void db(DynamicPropertyRegistry p){T3OperationsIT.db(p);}
    @Autowired ApplicationContext context;@LocalServerPort int port;
    T3OperationsIT f;T3OperationsIT.Browser hr,student,mentor;String group,caseId;Instant start,end;
    @BeforeAll void setup(){vn.utbridora.auth.support.QuietSql.apply();f=new T3OperationsIT();context.getAutowireCapableBeanFactory().autowireBean(f);f.port=port;f.hash();}
    @BeforeEach void fixture()throws Exception{f.fixture();caseId=f.readyCase();hr=f.login(f.hr,f.hrGrant);group=f.group(hr,f.cohort(hr),List.of(f.placement));String m=f.grant("MENTOR",f.mentor.id,f.hr.id,f.hrGrant,null,group);student=f.login(f.student,null);mentor=f.login(f.mentor,m);start=Instant.now().plusSeconds(7200).truncatedTo(ChronoUnit.SECONDS);end=start.plusSeconds(1800);}
    String id(){return T3OperationsIT.id();}
    Map<String,Object> create(){return new LinkedHashMap<>(Map.of("owner",Map.of("ownerType","GROUP","ownerId",group),"title","Synthetic group meeting","startsAt",start.toString(),"endsAt",end.toString(),"participants",List.of(Map.of("userId",f.hr.id,"role","HOST"),Map.of("userId",f.student.id,"role","ATTENDEE"))));}
    String make()throws Exception{return f.field(f.ok(hr.call("POST","/meetings",create(),id(),true),201),"id");}
    Map<String,Object> schedule(long version){var body=create();body.remove("owner");body.put("expectedVersion",version);body.put("reason","Move to another time");body.put("startsAt",start.plusSeconds(3600).toString());body.put("endsAt",end.plusSeconds(3600).toString());return body;}
    Map<String,Object> rsvp(long version,String response){var value=new LinkedHashMap<String,Object>();value.put("expectedVersion",version);value.put("response",response);value.put("suggestedStartsAt",null);value.put("note",null);return value;}
    Map<String,Object> cancel(long version){return Map.of("expectedVersion",version,"reasonCode","CHANGE_PLAN","decisionRef","synthetic-calendar-review");}
    long count(String table,String meeting){return f.jdbc.queryForObject("SELECT COUNT(*) FROM "+table+" WHERE meeting_id=?",Long.class,meeting);}
    String query(){return "/meetings?ownerType=GROUP&ownerId="+group+"&from="+start.minusSeconds(3600)+"&until="+end.plusSeconds(86400)+"&limit=1";}

    @Test void durableCreateReplayAndStrictScope()throws Exception{
        String key=id();var input=create();String body=f.ok(hr.call("POST","/meetings",input,key,true),201),meeting=f.field(body,"id");
        assertEquals(body,f.ok(hr.call("POST","/meetings",input,key,true),201));assertEquals(1,count("workspace_meeting_schedules",meeting));assertEquals(1,count("workspace_meeting_events",meeting));
        input.put("title","Changed intent");assertEquals(409,hr.call("POST","/meetings",input,key,true).statusCode());
        assertEquals("SCHEDULED",f.field(f.ok(student.call("GET","/meetings/"+meeting,null,null,false),200),"state"));
        assertEquals(404,f.login(f.otherStudent,null).call("GET","/meetings/"+meeting,null,null,false).statusCode());
        assertEquals(404,student.call("POST","/meetings",create(),id(),true).statusCode());assertEquals(404,f.login(f.admin,null).call("GET","/meetings/"+meeting,null,null,false).statusCode());
        assertEquals(403,hr.call("POST","/meetings",create(),id(),false).statusCode());
        assertFalse(body.contains("token"));assertFalse(body.contains("@"));assertTrue(body.contains("ABSENT"));
    }
    @Test void reschedulePreservesSnapshotsAndRequiresFreshRsvp()throws Exception{
        String meeting=make();var reply=rsvp(1,"PROPOSE_TIME");reply.put("suggestedStartsAt",start.plusSeconds(600).toString());reply.put("note","Private availability note");
        String body=f.ok(student.call("POST","/meetings/"+meeting+"/rsvp",reply,id(),true),200);assertEquals(start.toString(),f.field(body,"startsAt"));
        assertEquals(409,hr.call("PUT","/meetings/"+meeting+"/schedule",schedule(1),id(),true).statusCode());
        String key=id();var change=schedule(2);String changed=f.ok(hr.call("PUT","/meetings/"+meeting+"/schedule",change,key,true),200);assertEquals(changed,f.ok(hr.call("PUT","/meetings/"+meeting+"/schedule",change,key,true),200));
        assertEquals(2,count("workspace_meeting_schedules",meeting));assertEquals(4,count("workspace_meeting_participants",meeting));
        assertEquals("PROPOSE_TIME",f.jdbc.queryForObject("SELECT response FROM workspace_meeting_participants WHERE meeting_id=? AND schedule_version=1 AND user_id=?",String.class,meeting,f.student.id));
        assertNull(f.jdbc.queryForObject("SELECT response FROM workspace_meeting_participants WHERE meeting_id=? AND schedule_version=2 AND user_id=?",String.class,meeting,f.student.id));
        assertEquals(409,student.call("POST","/meetings/"+meeting+"/rsvp",rsvp(2,"ACCEPT"),id(),true).statusCode());
        f.ok(student.call("POST","/meetings/"+meeting+"/rsvp",rsvp(3,"ACCEPT"),id(),true),200);assertEquals(2,count("workspace_meeting_responses",meeting));
        assertFalse(f.ok(student.call("GET","/meetings/"+meeting+"/participants",null,null,false),200).contains("Private availability note"));
    }
    @Test void cancellationIsTerminalAuditedAndIdempotent()throws Exception{
        String meeting=make(),key=id();var input=cancel(1);String result=f.ok(hr.call("POST","/meetings/"+meeting+"/cancel",input,key,true),200);
        assertEquals("CANCELLED",f.field(result,"state"));assertEquals(result,f.ok(hr.call("POST","/meetings/"+meeting+"/cancel",input,key,true),200));
        assertEquals(409,student.call("POST","/meetings/"+meeting+"/rsvp",rsvp(2,"ACCEPT"),id(),true).statusCode());assertEquals(409,hr.call("PUT","/meetings/"+meeting+"/schedule",schedule(2),id(),true).statusCode());
        assertEquals(2,count("workspace_meeting_events",meeting));assertEquals("CHANGE_PLAN",f.jdbc.queryForObject("SELECT reason_code FROM workspace_meeting_events WHERE meeting_id=? AND meeting_version=2",String.class,meeting));
        assertEquals("synthetic-calendar-review",f.jdbc.queryForObject("SELECT decision_ref FROM workspace_meeting_events WHERE meeting_id=? AND meeting_version=2",String.class,meeting));
        assertEquals(2,f.jdbc.queryForObject("SELECT COUNT(*) FROM audit_logs WHERE resource_type='meeting' AND resource_id=?",Integer.class,meeting));
    }
    @Test void currentOwnerAndParentRevocationOverrideCopiedInvitation()throws Exception{
        String meeting=make();f.jdbc.update("UPDATE internship_context_assignments SET active=false WHERE id=?",f.hrGrant);
        assertEquals(404,hr.call("POST","/meetings/"+meeting+"/cancel",cancel(1),id(),true).statusCode());
        assertEquals(404,mentor.call("POST","/meetings",create(),id(),true).statusCode());
        f.jdbc.update("UPDATE internship_cases SET state='CANCELLED',version=version+1 WHERE id=?",caseId);
        assertEquals(404,student.call("GET","/meetings/"+meeting,null,null,false).statusCode());assertEquals(404,student.call("POST","/meetings/"+meeting+"/rsvp",rsvp(1,"ACCEPT"),id(),true).statusCode());
        assertEquals(1,count("workspace_meeting_events",meeting));
    }
    @Test void validationRejectsOutsidersDurationUnknownAndCoercedFields()throws Exception{
        var data=create();data.put("participants",List.of(Map.of("userId",f.hr.id,"role","HOST"),Map.of("userId",f.otherStudent.id,"role","ATTENDEE")));assertEquals(422,hr.call("POST","/meetings",data,id(),true).statusCode());
        data=create();data.put("participants",List.of(Map.of("userId",f.hr.id,"role","HOST"),Map.of("userId",f.hr.id,"role","ATTENDEE")));assertEquals(400,hr.call("POST","/meetings",data,id(),true).statusCode());
        data=create();data.put("endsAt",start.plusSeconds(481*60).toString());assertEquals(422,hr.call("POST","/meetings",data,id(),true).statusCode());
        data=create();data.put("startsAt","2029-01-01T01:00:00Z");data.put("endsAt","2029-01-01T02:00:00Z");assertEquals(422,hr.call("POST","/meetings",data,id(),true).statusCode());
        data=create();data.put("title",42);assertEquals(400,hr.call("POST","/meetings",data,id(),true).statusCode());
        data=create();data.put("unexpected","not allowed");assertEquals(400,hr.call("POST","/meetings",data,id(),true).statusCode());
        String meeting=make();var reply=rsvp(1,"ACCEPT");reply.put("expectedVersion",1.5);assertEquals(400,student.call("POST","/meetings/"+meeting+"/rsvp",reply,id(),true).statusCode());
        reply=rsvp(1,"PROPOSE_TIME");assertEquals(400,student.call("POST","/meetings/"+meeting+"/rsvp",reply,id(),true).statusCode());
        assertEquals(1,count("workspace_meeting_events",meeting));
    }
    @Test void calendarCursorBindsSubjectRangeOwnerAndExpiry()throws Exception{
        make();make();String cursor=f.field(f.ok(hr.call("GET",query(),null,null,false),200),"nextCursor");
        assertEquals(200,hr.call("GET",query()+"&cursor="+cursor,null,null,false).statusCode());
        assertEquals(400,student.call("GET",query()+"&cursor="+cursor,null,null,false).statusCode());
        assertEquals(400,hr.call("GET",query().replace(end.plusSeconds(86400).toString(),end.plusSeconds(90000).toString())+"&cursor="+cursor,null,null,false).statusCode());
        f.jdbc.update("UPDATE collaboration_page_cursors SET expires_at=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 SECOND) WHERE id=?",cursor);
        assertEquals(410,hr.call("GET",query()+"&cursor="+cursor,null,null,false).statusCode());
        assertEquals(400,hr.call("GET",query().replace(end.plusSeconds(86400).toString(),end.plusSeconds(100*86400).toString()),null,null,false).statusCode());
    }
    @Test void concurrentScheduleCasCommitsExactlyOneGeneration()throws Exception{
        String meeting=make();var other=f.login(f.hr,f.hrGrant);try(var pool=Executors.newFixedThreadPool(2)){
            var calls=pool.invokeAll(List.<Callable<Integer>>of(()->hr.call("PUT","/meetings/"+meeting+"/schedule",schedule(1),id(),true).statusCode(),()->other.call("PUT","/meetings/"+meeting+"/schedule",schedule(1),id(),true).statusCode()));
            assertEquals(List.of(200,409),calls.stream().map(v->{try{return v.get();}catch(Exception e){throw new RuntimeException(e);}}).sorted().toList());
        }
        assertEquals(2,count("workspace_meeting_schedules",meeting));assertEquals(2,count("workspace_meeting_events",meeting));
    }
    @Test void ownerCalendarMetadataDoesNotGrantAnUninvitedOrganizerParticipantDetails()throws Exception{
        var input=create();input.put("participants",List.of(Map.of("userId",f.mentor.id,"role","HOST"),Map.of("userId",f.student.id,"role","ATTENDEE")));
        String meeting=f.field(f.ok(hr.call("POST","/meetings",input,id(),true),201),"id");
        assertEquals(404,hr.call("GET","/meetings/"+meeting,null,null,false).statusCode());assertEquals(404,hr.call("GET","/meetings/"+meeting+"/participants",null,null,false).statusCode());
        String listed=f.ok(hr.call("GET",query(),null,null,false),200);var caps=f.json.readTree(listed).get("content").get(0).get("capabilities");assertFalse(caps.toString().contains("READ"));
        assertEquals(200,mentor.call("GET","/meetings/"+meeting,null,null,false).statusCode());
    }
    @Test void attendeeSeesOnlyTheirInvitationAndTheHost()throws Exception{
        var input = create();
        input.put("participants", List.of(
            Map.of("userId", f.hr.id, "role", "HOST"),
            Map.of("userId", f.student.id, "role", "ATTENDEE"),
            Map.of("userId", f.mentor.id, "role", "ATTENDEE")));
        String meeting = f.field(f.ok(hr.call("POST", "/meetings", input, id(), true), 201), "id");
        String path = "/meetings/" + meeting + "/participants";
        var attendeeView = f.json.readTree(f.ok(student.call("GET", path, null, null, false), 200));
        assertEquals(2, attendeeView.size());
        assertFalse(attendeeView.toString().contains(f.mentor.id));
        var hostView = f.json.readTree(f.ok(hr.call("GET", path, null, null, false), 200));
        assertEquals(3, hostView.size());
        var mentorView = f.json.readTree(f.ok(mentor.call("GET", path, null, null, false), 200));
        assertEquals(2, mentorView.size());
        assertFalse(mentorView.toString().contains(f.student.id));
        var mentorCapabilities = f.json.readTree(f.ok(mentor.call("GET", "/meetings/" + meeting, null, null, false), 200)).get("capabilities").toString();
        assertFalse(mentorCapabilities.contains("VIEW_PARTICIPANTS"));
        assertFalse(mentorCapabilities.contains("RESCHEDULE"));
        assertEquals(404, mentor.call("PUT", "/meetings/" + meeting + "/schedule", schedule(1), id(), true).statusCode());
        assertEquals(404, mentor.call("POST", "/meetings/" + meeting + "/cancel", cancel(1), id(), true).statusCode());

        input.put("participants", List.of(
            Map.of("userId", f.mentor.id, "role", "HOST"),
            Map.of("userId", f.student.id, "role", "ATTENDEE"),
            Map.of("userId", f.hr.id, "role", "ATTENDEE")));
        var created = f.json.readTree(f.ok(mentor.call("POST", "/meetings", input, id(), true), 201));
        assertTrue(created.get("capabilities").toString().contains("VIEW_PARTICIPANTS"));
        assertTrue(created.get("capabilities").toString().contains("RESCHEDULE"));
        var ownRoster = f.json.readTree(f.ok(mentor.call("GET", "/meetings/" + created.get("id").asString() + "/participants", null, null, false), 200));
        assertEquals(3, ownRoster.size());
    }
    @Test @org.junit.jupiter.api.condition.EnabledIfSystemProperty(named="frontend.e2e",matches="true")
    void browserCalendarPersistsAcrossTwoSessions()throws Exception{
        boolean windows=System.getProperty("os.name").toLowerCase(Locale.ROOT).contains("win");
        var builder=windows?new ProcessBuilder("cmd.exe","/c","npx.cmd playwright test tests/meetings-runtime.spec.ts"):new ProcessBuilder("npx","playwright","test","tests/meetings-runtime.spec.ts");
        builder.directory(new java.io.File("web-demo"));var env=builder.environment();env.put("API_PROXY_TARGET","http://localhost:"+port);env.put("E2E_PORT","5184");env.put("E2E_REPORT_FILE","../target/day3-calendar-runtime.xml");
        env.put("MEETING_E2E","true");env.put("MEETING_PASSWORD",f.password);env.put("MEETING_HR_EMAIL",f.hr.email);env.put("MEETING_STUDENT_EMAIL",f.student.email);env.put("MEETING_HR_ID",f.hr.id);env.put("MEETING_STUDENT_ID",f.student.id);env.put("MEETING_GROUP",group);
        builder.redirectErrorStream(true).redirectOutput(new java.io.File("target/day3-calendar-runtime.log"));var process=builder.start();
        try{if(!process.waitFor(150,TimeUnit.SECONDS)){process.destroyForcibly();fail("Calendar browser timeout");}assertEquals(0,process.exitValue(),"See target/day3-calendar-runtime.log");
            String meeting=f.jdbc.queryForObject("SELECT id FROM workspace_meetings WHERE owner_id=?",String.class,group);assertEquals("CANCELLED",f.jdbc.queryForObject("SELECT state FROM workspace_meetings WHERE id=?",String.class,meeting));assertEquals(2,count("workspace_meeting_schedules",meeting));assertEquals(2,count("workspace_meeting_responses",meeting));assertEquals(5,count("workspace_meeting_events",meeting));
        }finally{if(process.isAlive())process.destroyForcibly();}
    }
}
