package vn.utbridora.auth;
import java.time.Clock;
import java.util.*;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.ApplicationContext;
import org.springframework.test.context.*;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import static org.junit.jupiter.api.Assertions.*;
@SpringBootTest(webEnvironment=SpringBootTest.WebEnvironment.RANDOM_PORT,properties={"app.demo.local.enabled=true","DEMO_PASSWORD=Synthetic-week3-test-password-123","app.bootstrap.admin.email=admin@example.test","app.bootstrap.admin.password=Synthetic-week3-admin-password-456","app.t5.placement-delivery.enabled=false","app.collaboration.enabled=true","app.meetings.enabled=true","app.screening.enabled=true","app.screening.worker-enabled=false","app.files.scan.enabled=false","app.onboarding.mail.worker-enabled=false","app.onboarding.activation-events-enabled=false","logging.level.org.springframework.jdbc=OFF"})
@ActiveProfiles("local") @TestInstance(TestInstance.Lifecycle.PER_CLASS)
class ScreeningBrowserIT {
    @DynamicPropertySource static void db(DynamicPropertyRegistry p){ScreeningIT.database(p,false);}
    @Autowired ApplicationContext context;@LocalServerPort int port;@MockitoBean(name="placementClock") Clock clock;
    @Test void multiAccountWrittenWorkflowThroughActualHttpAndBrowser()throws Exception{
        var s=new ScreeningIT();context.getAutowireCapableBeanFactory().autowireBean(s);s.context=context;s.port=port;s.placementClock=clock;s.setup();s.fixture();s.makePlan("WRITTEN","TEXT");s.invite();s.confirm();
        boolean win=System.getProperty("os.name").toLowerCase(Locale.ROOT).contains("win");var b=win?new ProcessBuilder("cmd.exe","/c","npx.cmd playwright test tests/screening-runtime.spec.ts"):new ProcessBuilder("npx","playwright","test","tests/screening-runtime.spec.ts");b.directory(new java.io.File("web-demo"));var e=b.environment();e.put("API_PROXY_TARGET","http://localhost:"+port);e.put("E2E_PORT","5186");e.put("E2E_REPORT_FILE","../target/day4-screening-browser.xml");e.put("SCREENING_E2E","true");e.put("SCREENING_CASE",s.screenCase);e.put("SCREENING_PASSWORD","Synthetic-week3-test-password-123");e.put("SCREENING_MANAGER_EMAIL","coordinator@example.test");e.put("SCREENING_MANAGER_ID",s.primary);e.put("SCREENING_ASSESSOR_EMAIL","hr@example.test");e.put("SCREENING_ASSESSOR_ID",ScreeningIT.id(4));e.put("SCREENING_STUDENT_EMAIL","student@example.test");e.put("SCREENING_STUDENT_ID",ScreeningIT.id(6));b.redirectErrorStream(true).redirectOutput(new java.io.File("target/day4-screening-browser.log"));Process p=null;
        try{p=b.start();if(!p.waitFor(180,TimeUnit.SECONDS)){p.destroyForcibly();fail("Screening browser timed out; see safe log");}assertEquals(0,p.exitValue(),"See target/day4-screening-browser.log");assertEquals(2,s.f.jdbc.queryForObject("SELECT COUNT(*) FROM screening_submissions f JOIN screening_attempts a ON a.id=f.attempt_id WHERE a.screening_case_id=?",Integer.class,s.screenCase));assertEquals(2,s.f.jdbc.queryForObject("SELECT COUNT(*) FROM screening_results WHERE screening_case_id=? AND published_at IS NOT NULL",Integer.class,s.screenCase));s.assessor=s.f.login("hr@example.test");assertEquals(409,s.acceptT5());}
        finally{if(p!=null&&p.isAlive())p.destroyForcibly();s.cleanup();}
    }
}
