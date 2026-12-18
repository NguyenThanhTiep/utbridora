package vn.utbridora.auth;

import java.time.Duration;import java.util.*;import org.junit.jupiter.api.*;import static org.junit.jupiter.api.Assertions.*;import org.springframework.beans.factory.annotation.Autowired;import org.springframework.test.context.*;import vn.utbridora.auth.files.*;import vn.utbridora.auth.support.ClamdFixture;

/** Real clean-file UI path; inherited ACTIVE fixtures are synthetic prerequisites, not T5 approval proof. */
class CleanTaskSubmissionBrowserIT extends T309WorkflowBrowserIT {
    static final org.testcontainers.containers.GenericContainer<?> CLAMD=ClamdFixture.start();
    @DynamicPropertySource static void scanner(DynamicPropertyRegistry p){p.add("app.files.scan.host",CLAMD::getHost);p.add("app.files.scan.port",()->CLAMD.getMappedPort(3310));}
    @Autowired FileScanService scans;@Autowired FileStorage storage;@Autowired FileScanner scanner;
    @AfterAll void stopScanner(){CLAMD.stop();}
    @Test void realCleanTaskFilesPersistAndCurrentMentorCanDownloadAndAccept()throws Exception{
        var config=new LinkedHashMap<String,String>();config.put("password",password);config.put("studentEmail",student.email);config.put("mentorEmail",mentor.email);config.put("mentorContext",mentorGrant);config.put("cohortId",cohort);config.put("groupId",group);config.put("assignmentId",assignment);
        var builder=System.getProperty("os.name").toLowerCase(Locale.ROOT).contains("win")?new ProcessBuilder("cmd.exe","/c","npx.cmd playwright test tests/clean-task-submission-runtime.spec.ts"):new ProcessBuilder("npx","playwright","test","tests/clean-task-submission-runtime.spec.ts");builder.directory(new java.io.File("web-demo"));var env=builder.environment();env.put("API_PROXY_TARGET","http://localhost:"+port);env.put("E2E_PORT","5197");env.put("E2E_REPORT_FILE","../target/clean-task-submission-browser.xml");env.put("E2E_CLEAN_TASK_CONFIG",json.writeValueAsString(config));builder.redirectErrorStream(true).redirectOutput(new java.io.File("target/clean-task-submission-browser.log"));var process=builder.start();long until=System.nanoTime()+Duration.ofMinutes(5).toNanos();try(var worker=new FileScanWorker(scans,storage,scanner)){while(process.isAlive()&&System.nanoTime()<until){worker.runOne();Thread.sleep(150);}}finally{if(process.isAlive()){process.destroyForcibly();fail("Clean task browser exceeded deadline");}}assertEquals(0,process.exitValue(),"See target/clean-task-submission-browser.log");assertEquals("COMPLETED",jdbc.queryForObject("SELECT state FROM internship_task_assignments WHERE id=?",String.class,assignment));assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM internship_submissions WHERE assignment_id=?",Integer.class,assignment));assertNull(jdbc.queryForObject("SELECT url FROM internship_submissions WHERE assignment_id=?",String.class,assignment));
    }
}
