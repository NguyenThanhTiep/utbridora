package vn.utbridora.auth;

import java.nio.file.*;
import java.time.*;
import java.util.*;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.ApplicationContext;
import org.springframework.test.context.*;
import vn.utbridora.auth.meetings.*;
import static org.junit.jupiter.api.Assertions.*;

/** Explicit opt-in, synthetic devices through production components and real Cloud; never human acceptance. */
@EnabledIfSystemProperty(named="livekit.cloud.test",matches="true")
@SpringBootTest(webEnvironment=SpringBootTest.WebEnvironment.RANDOM_PORT,properties={"app.bootstrap.admin.email=","app.bootstrap.admin.password=","app.t5.placement-delivery.enabled=false","app.t3.case-closure-delivery.enabled=false","app.t3.week3.http.enabled=true","app.collaboration.enabled=true","app.meetings.enabled=true","app.meetings.media-enabled=true","app.meetings.worker-enabled=true","logging.level.org.springframework.jdbc=OFF","logging.level.org.springframework.web=INFO"})
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class MeetingCloudIT {
    static final Map<String,String> CONFIG=load();
    static Map<String,String> load(){try{var map=new HashMap<String,String>();for(String line:Files.readAllLines(Path.of(System.getProperty("livekit.private.path")))){int at=line.indexOf('=');if(at>0&&!line.startsWith("#")){String v=line.substring(at+1).strip();if(v.length()>1&&((v.startsWith("\"")&&v.endsWith("\""))||(v.startsWith("'")&&v.endsWith("'"))))v=v.substring(1,v.length()-1);map.put(line.substring(0,at).strip(),v);}}return map;}catch(Exception e){throw new IllegalStateException("Private Cloud test configuration unavailable");}}
    @DynamicPropertySource static void db(DynamicPropertyRegistry p){T3OperationsIT.db(p);p.add("app.meetings.livekit.url",()->CONFIG.get("LIVEKIT_URL"));p.add("app.meetings.livekit.key",()->CONFIG.get("LIVEKIT_API_KEY"));p.add("app.meetings.livekit.secret",()->CONFIG.get("LIVEKIT_API_SECRET"));byte[] key=new byte[32];new java.security.SecureRandom().nextBytes(key);p.add("app.meetings.credential-key",()->Base64.getEncoder().encodeToString(key));}
    @Autowired ApplicationContext context;@LocalServerPort int port;@Autowired MeetingMediaWorker worker;@Autowired MeetingProvider provider;
    @Test void twoAuthenticatedBrowsersUseAppAdmissionSyntheticMediaRemoveAndEnd()throws Exception{vn.utbridora.auth.support.QuietSql.apply();
        var c=new MeetingScheduleIT();c.context=context;c.port=port;c.setup();c.fixture();var f=c.f;c.start=Instant.now().plusSeconds(60).truncatedTo(java.time.temporal.ChronoUnit.SECONDS);c.end=c.start.plusSeconds(1800);String meeting=c.make();f.ok(c.student.call("POST","/meetings/"+meeting+"/rsvp",c.rsvp(1,"ACCEPT"),c.id(),true),200);
        boolean windows=System.getProperty("os.name").toLowerCase(Locale.ROOT).contains("win");var b=windows?new ProcessBuilder("cmd.exe","/c","npx.cmd playwright test tests/meetings-cloud.spec.ts"):new ProcessBuilder("npx","playwright","test","tests/meetings-cloud.spec.ts");b.directory(new java.io.File("web-demo"));var env=b.environment();env.put("API_PROXY_TARGET","http://localhost:"+port);env.put("E2E_PORT","5184");env.put("E2E_REPORT_FILE","../target/day3-cloud-browser.xml");env.put("MEETING_CLOUD_E2E","true");env.put("NODE_ENV","production");var csp=java.util.regex.Pattern.compile("add_header Content-Security-Policy \"([^\"]+)\" always;").matcher(Files.readString(Path.of("web-demo/nginx.conf")));assertTrue(csp.find());env.put("E2E_CSP",csp.group(1));env.put("MEETING_PASSWORD",f.password);env.put("MEETING_HR_EMAIL",f.hr.email);env.put("MEETING_STUDENT_EMAIL",f.student.email);env.put("MEETING_HR_ID",f.hr.id);env.put("MEETING_STUDENT_ID",f.student.id);env.put("MEETING_GROUP",c.group);env.put("MEETING_ID",meeting);
        b.redirectErrorStream(true).redirectOutput(new java.io.File("target/day3-cloud-browser.log"));Process process=null;
        try{process=b.start();if(!process.waitFor(210,TimeUnit.SECONDS)){process.destroyForcibly();fail("Cloud browser timed out, see safe log");}assertEquals(0,process.exitValue(),"See target/day3-cloud-browser.log");assertEquals("ENDED",f.jdbc.queryForObject("SELECT state FROM workspace_meetings WHERE id=?",String.class,meeting));assertEquals(2,f.jdbc.queryForObject("SELECT COUNT(*) FROM workspace_meeting_identities WHERE meeting_id=? AND revoked_at IS NOT NULL",Integer.class,meeting));}
        finally{Files.writeString(Path.of("target/day3-cloud-operations.json"),vn.utbridora.auth.operations.WorkflowValues.JSON.writeValueAsString(f.jdbc.queryForList("SELECT kind,state,attempts,error_code,TIMESTAMPDIFF(SECOND,created_at,UTC_TIMESTAMP(6)) AS age_seconds FROM workspace_meeting_media_jobs WHERE meeting_id=? ORDER BY created_at",meeting)));if(process!=null&&process.isAlive())process.destroyForcibly();String state=f.jdbc.queryForObject("SELECT state FROM workspace_meetings WHERE id=?",String.class,meeting);long v=f.jdbc.queryForObject("SELECT version FROM workspace_meetings WHERE id=?",Long.class,meeting);if(state.equals("OPEN"))c.hr.call("POST","/meetings/"+meeting+"/end",c.cancel(v),c.id(),true);else if(state.equals("SCHEDULED"))c.hr.call("POST","/meetings/"+meeting+"/cancel",c.cancel(v),c.id(),true);for(int i=0;i<5;i++){for(String job:f.jdbc.queryForList("SELECT id FROM workspace_meeting_media_jobs WHERE meeting_id=? AND state<>'CONFIRMED'",String.class,meeting)){f.jdbc.update("UPDATE workspace_meeting_media_jobs SET next_at=UTC_TIMESTAMP(6) WHERE id=?",job);worker.process(job);}String room=f.jdbc.queryForObject("SELECT room_ref FROM workspace_meetings WHERE id=?",String.class,meeting);if(room==null||provider.absent(room))break;Thread.sleep(1000);}String room=f.jdbc.queryForObject("SELECT room_ref FROM workspace_meetings WHERE id=?",String.class,meeting);assertTrue(room==null||provider.absent(room),"Cloud cleanup must be confirmed");}
    }
}
