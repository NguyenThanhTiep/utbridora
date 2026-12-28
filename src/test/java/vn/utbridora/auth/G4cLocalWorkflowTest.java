package vn.utbridora.auth;

import java.net.*;
import java.net.http.*;
import java.time.*;
import java.util.*;
import java.util.concurrent.*;
import org.junit.jupiter.api.*;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.*;
import org.springframework.test.context.bean.override.convention.TestBean;
import java.nio.file.Path;
import java.sql.DriverManager;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import vn.utbridora.auth.organization.*;
import vn.utbridora.auth.user.*;
import static org.junit.jupiter.api.Assertions.*;

/** Real HTTP/Core/T5/JPA/JDBC/MySQL evidence using the integrated T1 V28 and T3 V29.
 * Never replaces a provider or connects to a developer/shared database. ACTIVE fixtures are
 * explicit synthetic prerequisites, not evidence of T5 approval/activation workflows.
 */
@SpringBootTest(webEnvironment=SpringBootTest.WebEnvironment.RANDOM_PORT,properties={
    "app.bootstrap.admin.email=","app.bootstrap.admin.password=","app.demo.local.enabled=false","app.t5.placement-delivery.enabled=false",
    "logging.level.org.springframework.jdbc.core=INFO", "spring.config.import=", "server.servlet.session.cookie.secure=false",
    "app.ai.external-llm-enabled=false", "app.notification-center.enabled=true", "app.notification-center.worker-enabled=false", "app.notification-center.mail-enabled=false", "spring.mail.host=127.0.0.1", "spring.mail.port=9"})
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
@org.junit.jupiter.api.condition.EnabledIfSystemProperty(named="g4c.mysql.enabled",matches="true")
class G4cLocalWorkflowTest {
    static boolean owned;
    @DynamicPropertySource static void database(DynamicPropertyRegistry p)throws Exception {
        if(!"true".equals(System.getProperty("g4c.mysql.enabled")))throw new IllegalStateException("Explicit isolated test opt-in only");
        if(Boolean.getBoolean("g6a1.mysql.enabled")){g6a1Database(p);owned=true;return;}
        int isolatedPort=Integer.parseInt(System.getProperty("g4c.mysql.port"));
        Path expected=Path.of(System.getProperty("g4c.mysql.datadir")).toAbsolutePath().normalize();
        String phase=expected.getParent().getFileName().toString();
        if(!expected.getFileName().toString().equals("mysql-data")||!(isolatedPort==34078 && (phase.startsWith("ai-v3-g4c-")||phase.equals("ai-v3-g4c1-20261222-r1")) || isolatedPort==34086 && phase.equals("ai-v3-g6a-20261223-r1")))throw new IllegalStateException("Wrong owned directory");
        String base="jdbc:mysql://127.0.0.1:"+isolatedPort+"/", flags="?useSSL=false&allowPublicKeyRetrieval=true&connectionTimeZone=UTC&forceConnectionTimeZoneToSession=true";
        try(var c=DriverManager.getConnection(base+"mysql"+flags,"root","");var q=c.createStatement();var r=q.executeQuery("SELECT @@datadir,@@port")){assertTrue(r.next());assertEquals(expected,Path.of(r.getString(1)).toAbsolutePath().normalize());assertEquals(isolatedPort,r.getInt(2));}
        try(var c=DriverManager.getConnection(base+"mysql"+flags,"root","");var q=c.createStatement()){q.execute("CREATE DATABASE IF NOT EXISTS g4c_workflow_isolated CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci");}
        owned=true;p.add("spring.datasource.url",()->base+"g4c_workflow_isolated"+flags);p.add("spring.datasource.username",()->"root");p.add("spring.datasource.password",()->"");p.add("app.files.storage-root",()->expected.getParent().resolve("isolated-files").toString());
    }
    @org.springframework.test.context.bean.override.mockito.MockitoBean org.springframework.mail.javamail.JavaMailSender mail;
    @TestBean(methodName="fridayClock") Clock onboardingClock;
    static Clock fridayClock(){return new ControlledClock();}
    @org.springframework.test.context.bean.override.mockito.MockitoSpyBean vn.utbridora.auth.notifications.NotificationStore notificationStore;
    @Autowired vn.utbridora.auth.notifications.NotificationReminders reminders;
    @Autowired vn.utbridora.auth.notifications.NotificationProjection projection;
    @Autowired vn.utbridora.auth.notifications.NotificationAccess notificationAccess;
    @Autowired org.springframework.transaction.PlatformTransactionManager transactionManager;
    @LocalServerPort int port;
    @Autowired JdbcTemplate jdbc;@Autowired PasswordEncoder encoder;
    @Autowired UserRepository users;@Autowired OrganizationRepository organizations;@Autowired MembershipRepository memberships;
    @TestBean(methodName="controlledClock") Clock submissionClock;
    static final class ControlledClock extends Clock {
        volatile Instant now;
        @Override public ZoneId getZone(){return ZoneOffset.UTC;}
        @Override public Clock withZone(ZoneId zone){return Clock.fixed(instant(),zone);}
        @Override public Instant instant(){var current=now;return current==null?Instant.now():current;}
    }
    static Clock controlledClock(){return new ControlledClock();}
    final JsonMapper json=JsonMapper.builder().build();final String password="Synthetic-T307-"+UUID.randomUUID();String hash;
    String school,enterprise,term,caseId,placement,cohort,group,task,assignment,mentorGrant,hrGrant;
    UserAccount admin,staff,coordinator,hr,mentor,student,outsider;
    @BeforeAll void passwordHash(){hash=encoder.encode(password);}
    @BeforeEach void fixture() {
        assertTrue(owned); // Every write below targets this private ephemeral container.
        ((ControlledClock)onboardingClock).now=null; // Real time unless this test explicitly fixes the observation clock.
        ((ControlledClock)submissionClock).now=Instant.now().truncatedTo(java.time.temporal.ChronoUnit.MICROS);
        ((ControlledClock)week3Clock).now = null;
        school=org(Organization.Type.UNIVERSITY);enterprise=org(Organization.Type.ENTERPRISE);term=id();
        admin=user(Role.ADMIN,null);staff=user(Role.SCHOOL_STAFF,school);coordinator=user(Role.ENTERPRISE,enterprise);
        hr=user(Role.ENTERPRISE,enterprise);mentor=user(Role.ENTERPRISE,enterprise);student=user(Role.STUDENT,school);
        outsider=user(Role.STUDENT,org(Organization.Type.UNIVERSITY));
        jdbc.update("INSERT INTO terms(id,school_org_id,term_code,start_date,end_date,status,version,created_at,updated_at) VALUES (?,?,?,'2020-01-01','2099-01-01','ACTIVE',1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))",term,school,"SYNTHETIC-"+id());
        String delegation=id();
        jdbc.update("INSERT INTO school_delegations(id,user_id,school_org_id,term_id,granted_by,decision_ref,profile_read_fields_json,valid_from,valid_until,active,version) VALUES (?,?,?,?,?,'SYNTHETIC_T307_PREREQUISITE',JSON_ARRAY(),DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 2 DAY),DATE_ADD(UTC_TIMESTAMP(6),INTERVAL 365 DAY),true,1)",delegation,staff.id,school,term,admin.id);
        jdbc.update("INSERT INTO school_delegation_permissions(assignment_id,permission_code) VALUES (?,'t3:coordinator:confirm')",delegation);
        jdbc.update("INSERT INTO enterprise_verifications(id,enterprise_org_id,school_org_id,state,submission_no,registration_code,registered_name,address,contact_name,contact_email,contact_phone,evidence_file_ids_json,missing_fields_json,decision_ref,submitter_id,submitted_at,reviewer_id,reviewed_at,version,created_at,updated_at) VALUES (?,?,?,'APPROVED',1,'SYNTHETIC','Synthetic enterprise','Synthetic address','Synthetic contact','synthetic@example.test','0901234567',JSON_ARRAY(),JSON_ARRAY(),'SYNTHETIC_T307_PREREQUISITE',?,UTC_TIMESTAMP(6),?,UTC_TIMESTAMP(6),1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))",id(),enterprise,school,coordinator.id,staff.id);
        String parent=grant("COORDINATOR",coordinator.id,staff.id,null,delegation,null);
        hrGrant=grant("HR",hr.id,coordinator.id,parent,null,null);
        placement=id();caseId=id();cohort=id();group=id();task=id();assignment=id();
        jdbc.update("INSERT INTO placements(id,student_user_id,school_org_id,enterprise_org_id,term_id,demand_id,cooperation_id,proposal_item_id,state,version,effective_at,start_date,end_date,approved_at,decision_ref) VALUES (?,?,?,?,?,?,?,?,'ACTIVE',2,DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 DAY),'2020-01-01','2099-01-01',DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 2 DAY),'SYNTHETIC_T307_PREREQUISITE')",placement,student.id,school,enterprise,term,id(),id(),id());
        jdbc.update("INSERT INTO internship_cases(id,placement_id,student_user_id,school_org_id,enterprise_org_id,term_id,state,version,last_applied_version) VALUES (?,?,?,?,?,?,'IN_PROGRESS',2,2)",caseId,placement,student.id,school,enterprise,term);
        jdbc.update("INSERT INTO internship_cohorts(id,enterprise_org_id,school_org_id,term_id,code,name,version) VALUES (?,?,?,?,?,'Synthetic T307',1)",cohort,enterprise,school,term,"T307-"+id());
        jdbc.update("INSERT INTO internship_groups(id,cohort_id,code,version) VALUES (?,?,'G1',1)",group,cohort);
        jdbc.update("INSERT INTO internship_cohort_cases(cohort_id,case_id,group_id) VALUES (?,?,?)",cohort,caseId,group);
        jdbc.update("INSERT INTO internship_tasks(id,group_id,title,description,due_at,priority,late_allowed,version) VALUES (?,?,'Synthetic T307','Synthetic description',DATE_ADD(UTC_TIMESTAMP(6),INTERVAL 1 DAY),'NORMAL',true,1)",task,group);
        jdbc.update("INSERT INTO internship_task_assignments(id,task_id,case_id,student_user_id,state,version) VALUES (?,?,?,?,'IN_PROGRESS',2)",assignment,task,caseId,student.id);
        mentorGrant=grant("MENTOR",mentor.id,hr.id,hrGrant,null,group);
    }
    private String grant(String kind,String subject,String grantor,String parent,String delegation,String assignedGroup) {
        String grant=id();
        jdbc.update("INSERT INTO internship_context_assignments(id,kind,user_id,enterprise_org_id,school_org_id,term_id,group_id,parent_assignment_id,school_delegation_id,granted_by,decision_ref,invitation_accepted,valid_from,valid_until) VALUES (?,?,?,?,?,?,?,?,?,?,'SYNTHETIC_T307_PREREQUISITE',true,DATE_SUB(UTC_DATE(),INTERVAL 1 HOUR),DATE_ADD(UTC_DATE(),INTERVAL 30 DAY))",
                grant,kind,subject,enterprise,school,term,assignedGroup,parent,delegation,grantor);return grant;
    }
    private String org(Organization.Type type) {var o=new Organization();o.name="Synthetic "+id();o.type=type;o.status=Organization.Status.VERIFIED;return organizations.saveAndFlush(o).id;}
    private UserAccount user(Role role,String org) {
        var u=new UserAccount();u.email=id()+"@example.test";u.displayName="Synthetic";u.passwordHash=hash;u.status=AccountStatus.ACTIVE;users.saveAndFlush(u);
        var m=new Membership();m.userId=u.id;m.organizationId=org;m.role=role;memberships.saveAndFlush(m);return u;
    }
    private class Browser {
        final HttpClient http=HttpClient.newBuilder().cookieHandler(new CookieManager(null,CookiePolicy.ACCEPT_ALL)).build();String csrf,context;
        HttpResponse<String> call(String method,String path,Object body,String key,boolean csrfHeader) throws Exception {
            var request=HttpRequest.newBuilder(URI.create("http://localhost:"+port+path)).timeout(Duration.ofSeconds(30)).header("Content-Type","application/json");
            if(key!=null)request.header("Idempotency-Key",key);if(context!=null)request.header("X-Context-Assignment-Id",context);
            if(csrfHeader&&csrf!=null)request.header("X-CSRF-TOKEN",csrf);
            return http.send(request.method(method,body==null?HttpRequest.BodyPublishers.noBody():HttpRequest.BodyPublishers.ofString(json.writeValueAsString(body))).build(),HttpResponse.BodyHandlers.ofString());
        }
        void csrf() throws Exception {csrf=node(call("GET","/api/v1/auth/csrf",null,null,false),200).get("token").asString();}
    }
    private Browser login(UserAccount u,String context) throws Exception {
        var b=new Browser();b.csrf();node(b.call("POST","/api/v1/auth/login",Map.of("email",u.email,"password",password),null,true),200);b.csrf();b.context=context;return b;
    }
    private JsonNode node(HttpResponse<String> response,int status) {assertEquals(status,response.statusCode(),response.body());return json.readTree(response.body());}
    private String submissions(){return "/api/v1/t3/assignments/"+assignment+"/submissions";}
    private String reviews(String submission){return "/api/v1/t3/submissions/"+submission+"/reviews";}
    private Map<String,Object> input(long version,String url){var value=new LinkedHashMap<String,Object>();value.put("expectedAssignmentVersion",version);value.put("fileIds",List.of());value.put("url",url);value.put("note",null);return value;}
    private long count(String table,String field,String value){return jdbc.queryForObject("SELECT COUNT(*) FROM "+table+" WHERE "+field+"=?",Long.class,value);}
    private static String id(){return UUID.randomUUID().toString();}


    private Map<String,Long> business(){var counts=new TreeMap<String,Long>();for(String table:List.of("internship_tasks","internship_task_assignments","internship_submissions","internship_submission_reviews","internship_weekly_reports","internship_weekly_report_revisions","operation_records","notification_center_items"))counts.put(table,jdbc.queryForObject("SELECT COUNT(*) FROM "+table,Long.class));return counts;}
    private String advice(){return "/api/v1/t3/cases/"+caseId+"/next-actions";}
    private String extraReportCase(String studentId){
        String p=id(),c=id(),extraTerm=id(),extraCohort=id(),extraGroup=id();
        // The current schema permits only one ACTIVE placement per student/term. Preserve that rule.
        jdbc.update("INSERT INTO terms(id,school_org_id,term_code,start_date,end_date,status,version,created_at,updated_at) VALUES (?,?,?,'2020-01-01','2099-01-01','ACTIVE',1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))",extraTerm,school,"G4C-EXTRA-"+id());
        jdbc.update("INSERT INTO placements(id,student_user_id,school_org_id,enterprise_org_id,term_id,demand_id,cooperation_id,proposal_item_id,state,version,effective_at,start_date,end_date,approved_at,decision_ref) VALUES (?,?,?,?,?,?,?,?,'ACTIVE',2,DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 DAY),'2020-01-01','2099-01-01',DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 2 DAY),'SYNTHETIC_G4C_EXTRA')",p,studentId,school,enterprise,extraTerm,id(),id(),id());
        jdbc.update("INSERT INTO internship_cases(id,placement_id,student_user_id,school_org_id,enterprise_org_id,term_id,state,version,last_applied_version) VALUES (?,?,?,?,?,?,'IN_PROGRESS',2,2)",c,p,studentId,school,enterprise,extraTerm);
        jdbc.update("INSERT INTO internship_cohorts(id,enterprise_org_id,school_org_id,term_id,code,name,version) VALUES (?,?,?,?,?,'G4C synthetic extra',1)",extraCohort,enterprise,school,extraTerm,"G4C-"+id());
        jdbc.update("INSERT INTO internship_groups(id,cohort_id,code,version) VALUES (?,?,'G1',1)",extraGroup,extraCohort);
        jdbc.update("INSERT INTO internship_cohort_cases(cohort_id,case_id,group_id) VALUES (?,?,?)",extraCohort,c,extraGroup);return c;
    }
    @Test void nativePortalWeeklySmoke() throws Exception {
        var script=Path.of(System.getProperty("g4c.mysql.datadir")).getParent().resolve("portal.mjs");
        var before=business();
        var process=new ProcessBuilder("C:/Program Files/nodejs/node.exe",script.toString(),Integer.toString(port),student.email,password,caseId).redirectErrorStream(true).redirectOutput(script.getParent().resolve("PORTAL.log").toFile()).start();
        assertTrue(process.waitFor(120,TimeUnit.SECONDS),"Owned browser timeout");
        assertEquals(0,process.exitValue(),"See G6A PORTAL.log");
        assertEquals(before,business());
        org.mockito.Mockito.verifyNoInteractions(mail);
    }
    @Test void weeklyDraftSeparatesEffectiveTimeFromSelectedWeek() throws Exception {
        var owner=login(student,null);
        var other=login(outsider,null);
        String path="/api/v1/t3/cases/"+caseId+"/ai-weekly-draft?weekStart=";
        var before=business();
        jdbc.update("UPDATE placements SET effective_at='2027-02-01', start_date='2027-02-01' WHERE id=?",placement);
        var denied=node(owner.call("GET",path+"2027-02-01",null,null,false),409);
        assertEquals("STATE_CONFLICT",denied.path("errorCode").asString());
        node(other.call("GET",path+"2027-02-01",null,null,false),404);
        jdbc.update("UPDATE placements SET effective_at='2026-12-10', approved_at='2026-12-09', start_date='2026-12-10', end_date='2027-02-03' WHERE id=?",placement);
        for(String week:List.of("2026-12-07","2026-12-14","2026-12-21","2027-02-01")){
            var draft=node(owner.call("GET",path+week,null,null,false),200);
            assertEquals(0,draft.path("eventCount").asInt());
            assertEquals(week,draft.path("suggestedWeekStart").asString());
        }
        for(String week:List.of("2026-12-22","2026-11-30","2027-02-08"))
            assertEquals("REPORT_WEEK_INVALID",node(owner.call("GET",path+week,null,null,false),422).path("errorCode").asString());
        assertEquals(before,business());
    }

    @Test void completeAssignmentRevisionWeeklyReportCycleThroughRealHttp()throws Exception {
        assertEquals(75,jdbc.queryForObject("SELECT MAX(CAST(version AS UNSIGNED)) FROM flyway_schema_history WHERE success=true",Integer.class));
        var owner=login(student,null);var reviewer=login(mentor,mentorGrant);
        var created=node(reviewer.call("POST","/api/v1/t3/tasks",Map.of("groupId",group,"title","API sản phẩm mô phỏng G4C","description","Thêm sửa xóa và kiểm thử API sản phẩm","dueAt",Instant.now().plusSeconds(86400).toString(),"priority","HIGH","caseIds",List.of(caseId),"lateAllowed",true),id(),true),201);
        task=created.path("taskId").asString();assignment=created.path("assignments").get(0).path("assignmentId").asString();
        long taskVersion=created.path("version").asLong(),v=created.path("assignments").get(0).path("version").asLong();
        var before=business();var suggested=node(owner.call("GET",advice(),null,null,false),200);assertTrue(suggested.path("actions").toString().contains("NEW"));
        var checklist=node(owner.call("POST","/api/v1/t3/cases/"+caseId+"/tasks/"+task+"/checklist-draft",Map.of("taskVersion",taskVersion,"assignmentVersion",v),null,true),200);assertEquals("local-fallback",checklist.path("mode").asString());assertEquals(before,business());
        node(owner.call("PATCH","/api/v1/t3/assignments/"+assignment+"/status",Map.of("expectedVersion",v,"state","IN_PROGRESS"),id(),true),200);v++;
        var first=node(owner.call("POST",submissions(),input(v,"https://example.test/g4c-v1"),id(),true),201);v++;
        String firstId=first.path("submissionId").asString();var toReview=node(reviewer.call("GET",advice(),null,null,false),200);assertTrue(toReview.path("actions").toString().contains(firstId));
        node(reviewer.call("POST",reviews(firstId),Map.of("expectedAssignmentVersion",v,"verdict","REQUEST_REVISION","comment","Bổ sung kiểm thử dữ liệu đầu vào"),id(),true),201);v++;
        node(owner.call("POST",submissions(),input(v,"https://example.test/skip-start"),id(),true),409);
        node(owner.call("PATCH","/api/v1/t3/assignments/"+assignment+"/status",Map.of("expectedVersion",v,"state","IN_PROGRESS"),id(),true),200);v++;
        var second=node(owner.call("POST",submissions(),input(v,"https://example.test/g4c-v2"),id(),true),201);v++;
        String secondId=second.path("submissionId").asString();var advice2=node(reviewer.call("GET",advice(),null,null,false),200);assertTrue(advice2.path("actions").toString().contains(secondId));assertFalse(advice2.path("actions").toString().contains(firstId));
        node(reviewer.call("POST",reviews(secondId),Map.of("expectedAssignmentVersion",v,"verdict","ACCEPT","comment","Đã đối chiếu sản phẩm mô phỏng"),id(),true),201);
        var monday=LocalDate.now(ZoneId.of("Asia/Ho_Chi_Minh")).with(java.time.temporal.TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
        var draft=node(owner.call("GET","/api/v1/t3/cases/"+caseId+"/ai-weekly-draft?weekStart="+monday,null,null,false),200);
        assertEquals(monday.toString(),draft.path("suggestedWeekStart").asString());assertTrue(draft.path("completedWork").asString().contains("Mentor đã chấp nhận"));assertTrue(draft.path("completedWork").asString().contains("Bổ sung kiểm thử"),"The historical review remains in the factual narrative");assertTrue(draft.path("difficulties").asString().isBlank(),"An accepted revision is not a current self-reported difficulty");assertTrue(draft.path("notice").asString().contains("chưa đọc"));
        var report=node(owner.call("POST","/api/v1/t3/reports",Map.of("caseId",caseId,"weekStart",monday.toString(),"completedWork",draft.path("completedWork").asString(),"difficulties",draft.path("difficulties").asString(),"nextPlan","Rà soát kết quả và chuẩn bị tuần sau","evidenceFileIds",List.of()),id(),true),201);
        String rid=report.path("reportId").asString();var submitted=node(owner.call("POST","/api/v1/t3/reports/"+rid+"/submit",Map.of("expectedVersion",report.path("version").asLong()),id(),true),200);
        var reviewed=node(reviewer.call("POST","/api/v1/t3/reports/"+rid+"/reviews",Map.of("expectedVersion",submitted.path("version").asLong(),"comment","Đã xem báo cáo mô phỏng, tiếp tục kế hoạch"),id(),true),200);
        assertEquals("REVIEWED",reviewed.path("state").asString());assertEquals("COMPLETED",jdbc.queryForObject("SELECT state FROM internship_task_assignments WHERE id=?",String.class,assignment));assertEquals(2,count("internship_submissions","assignment_id",assignment));org.mockito.Mockito.verifyNoInteractions(mail);
    }
    @Test void readAndResolveAreZeroWriteAndRevocationDoesNotRedirect()throws Exception {
        var owner=login(student,null);var other=login(outsider,null);var before=business();var current=node(owner.call("GET",advice(),null,null,false),200);var action=current.path("actions").get(0);
        String path=advice()+"/resolve?key="+URLEncoder.encode(action.path("key").asString(),java.nio.charset.StandardCharsets.UTF_8)+"&version="+current.path("version").asString();node(owner.call("GET",path,null,null,false),200);assertEquals(before,business());
        node(other.call("GET",advice(),null,null,false),404);
        jdbc.update("UPDATE internship_task_assignments SET version=version+1 WHERE id=?",assignment);node(owner.call("GET",path,null,null,false),409);
        assertEquals(403,owner.call("POST","/api/v1/t3/cases/"+caseId+"/tasks/"+task+"/checklist-draft",Map.of("taskVersion",1,"assignmentVersion",2),null,false).statusCode());
        jdbc.update("UPDATE placements SET state='CANCELLED',cancelled_at=UTC_TIMESTAMP(6) WHERE id=?",placement);node(owner.call("GET",advice(),null,null,false),409);org.mockito.Mockito.verifyNoInteractions(mail);
    }
    @Test void fridayIsDurablyUniqueUnderConcurrentJobsAndRecreatedComponent()throws Exception {
        String anotherCase=extraReportCase(student.id);var anotherStudent=user(Role.STUDENT,school);String anotherStudentCase=extraReportCase(anotherStudent.id);
        var now=Instant.now().atZone(ZoneId.of("Asia/Ho_Chi_Minh")).toLocalDate().with(java.time.temporal.TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
        ((ControlledClock)onboardingClock).now=now.plusDays(4).atTime(10,0).atZone(ZoneId.of("Asia/Ho_Chi_Minh")).toInstant();
        var pool=Executors.newFixedThreadPool(2);try{var a=pool.submit(()->reminders.run());var b=pool.submit(()->reminders.run());a.get(30,TimeUnit.SECONDS);b.get(30,TimeUnit.SECONDS);}finally{pool.shutdownNow();}
        String key="WEEKLY_FRIDAY:"+caseId+":"+now;
        assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM notification_center_items WHERE recipient_id=? AND event_key=?",Integer.class,student.id,key));
        assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM notification_center_items WHERE recipient_id=? AND event_key=?",Integer.class,student.id,"WEEKLY_FRIDAY:"+anotherCase+":"+now));
        assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM notification_center_items WHERE recipient_id=? AND event_key=?",Integer.class,anotherStudent.id,"WEEKLY_FRIDAY:"+anotherStudentCase+":"+now));
        var recreated=new vn.utbridora.auth.notifications.NotificationReminders(jdbc,projection,onboardingClock,notificationAccess);new org.springframework.transaction.support.TransactionTemplate(transactionManager).execute(s->recreated.run());
        assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM notification_center_items WHERE recipient_id=? AND event_key=?",Integer.class,student.id,key));
        assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM notification_center_mail m JOIN notification_center_items n ON n.id=m.notification_id WHERE n.event_key=?",Integer.class,key));
        var notice=jdbc.queryForMap("SELECT id FROM notification_center_items WHERE recipient_id=? AND event_key=?",student.id,key);var owner=login(student,null);
        var target=node(owner.call("POST","/api/v1/notification-center/"+notice.get("id")+"/open",Map.of(),null,true),200);assertTrue(target.path("href").asString().contains("weekStart="+now));assertTrue(target.path("href").asString().contains(caseId));org.mockito.Mockito.verifyNoInteractions(mail);
        ((ControlledClock)onboardingClock).now=now.plusDays(11).atTime(10,0).atZone(ZoneId.of("Asia/Ho_Chi_Minh")).toInstant();
        new org.springframework.transaction.support.TransactionTemplate(transactionManager).execute(s->recreated.run());
        assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM notification_center_items WHERE recipient_id=? AND event_key=?",Integer.class,student.id,"WEEKLY_FRIDAY:"+caseId+":"+now.plusWeeks(1)));
        LocalDate submittedWeek=now.plusWeeks(2);var report=node(owner.call("POST","/api/v1/t3/reports",Map.of("caseId",caseId,"weekStart",submittedWeek.toString(),"completedWork","Báo cáo mô phỏng đã xác nhận", "difficulties","", "nextPlan","Kế hoạch mô phỏng", "evidenceFileIds",List.of()),id(),true),201);
        node(owner.call("POST","/api/v1/t3/reports/"+report.path("reportId").asString()+"/submit",Map.of("expectedVersion",report.path("version").asLong()),id(),true),200);
        ((ControlledClock)onboardingClock).now=submittedWeek.plusDays(4).atTime(10,0).atZone(ZoneId.of("Asia/Ho_Chi_Minh")).toInstant();reminders.run();
        assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM notification_center_items WHERE recipient_id=? AND event_key=?",Integer.class,student.id,"WEEKLY_FRIDAY:"+caseId+":"+submittedWeek));
    }
    @Test void weeklyEvidenceCountsOnlyOwnCleanBoundMetadataWithoutReadingOrAttachingFiles()throws Exception {
        var owner=login(student,null);var submission=node(owner.call("POST",submissions(),input(2,"https://example.test/evidence-metadata"),id(),true),201);
        for(int i=0;i<3;i++){
            String file=id();jdbc.update("INSERT INTO files(id,owner_user_id,storage_key,original_name,content_type,size_bytes,sha256,classification,scan_status,created_at) VALUES (?,?,?,'minh-chung-mo-phong.pdf','application/pdf',4,?,'PRIVATE',?,UTC_TIMESTAMP(6))",file,i==1?outsider.id:student.id,"g4c-synthetic-"+file,"0".repeat(64),i==2?"PENDING":"CLEAN");
            jdbc.update("INSERT INTO file_bindings(id,file_id,binding_kind,purpose,resource_id,created_at) VALUES (?,?,'TASK_ASSIGNMENT','SUBMISSION',?,UTC_TIMESTAMP(6))",id(),file,assignment);
            jdbc.update("INSERT INTO internship_submission_files(submission_id,file_id,ordinal) VALUES (?,?,?)",submission.path("submissionId").asString(),file,i+1);
        }
        var before=business();var draft=node(owner.call("GET","/api/v1/t3/cases/"+caseId+"/ai-weekly-draft",null,null,false),200);
        assertTrue(draft.path("notice").asString().contains("Có 1 tệp minh chứng"));assertTrue(draft.path("notice").asString().contains("chưa đọc"));assertEquals(before,business());
        assertFalse(draft.toString().contains("g4c-synthetic-"));assertFalse(draft.toString().contains(outsider.id));org.mockito.Mockito.verifyNoInteractions(mail);
    }
    @Test @org.junit.jupiter.api.condition.EnabledIfSystemProperty(named="g6a1.mysql.enabled",matches="true") void g6a1DeniedScopesAndRevokedMembershipHaveNoWeeklyContentReadsOrWrites()throws Exception{
        assertTrue(Boolean.getBoolean("g6a1.mysql.enabled"));
        var owner=login(student,null);var other=login(outsider,null);var schoolUser=login(staff,null);var hrUser=login(hr,hrGrant);var mt=login(mentor,mentorGrant);
        String weekly="/api/v1/t3/cases/"+caseId+"/ai-weekly-draft";node(owner.call("GET",weekly,null,null,false),200);
        String roadmap="/api/v1/t3/groups/"+group+"/ai-roadmap-context";node(mt.call("GET",roadmap,null,null,false),200);
        var before=business();String schema=jdbc.queryForObject("SELECT DATABASE()",String.class);
        var digestsBefore=jdbc.queryForList("SELECT DIGEST,DIGEST_TEXT,COUNT_STAR FROM performance_schema.events_statements_summary_by_digest WHERE SCHEMA_NAME=?",schema);
        var results=new ArrayList<Object>();
        for(var pair:List.of(Map.entry("P06 wrongstudent",other),Map.entry("P03 schoolrole notstudent",schoolUser))){var r=pair.getValue().call("GET",weekly,null,null,false);assertTrue(Set.of(403,404).contains(r.statusCode()),r.body());assertFalse(r.body().contains("completedWork"));results.add(Map.of("case",pair.getKey(),"status",r.statusCode(),"body",json.readTree(r.body())));}
        for(var pair:List.of(Map.entry("P08 HR notMentor",hrUser),Map.entry("P07 unrelatedstudent",other))){var r=pair.getValue().call("GET",roadmap,null,null,false);assertTrue(Set.of(403,404).contains(r.statusCode()),r.body());results.add(Map.of("case",pair.getKey(),"status",r.statusCode()));}
        var wrongGroup=mt.call("GET","/api/v1/t3/groups/"+id()+"/ai-roadmap-context",null,null,false);assertTrue(Set.of(403,404).contains(wrongGroup.statusCode()));results.add(Map.of("case","P05 wronggroup","status",wrongGroup.statusCode()));
        jdbc.update("UPDATE internship_context_assignments SET valid_from=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 2 DAY),valid_until=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 DAY) WHERE id=?",mentorGrant);
        var expired=mt.call("GET",roadmap,null,null,false);assertTrue(Set.of(403,404).contains(expired.statusCode()),expired.body());results.add(Map.of("case","P09 expiredassignment","status",expired.statusCode()));
        jdbc.update("UPDATE memberships SET active=false WHERE user_id=?",student.id);
        var revoked=owner.call("GET",weekly,null,null,false);assertTrue(Set.of(401,403,404).contains(revoked.statusCode()),revoked.body());assertFalse(revoked.body().contains("completedWork"));results.add(Map.of("case","W17 revokedbeforegenerate","status",revoked.statusCode()));
        jdbc.update("UPDATE memberships SET active=true WHERE user_id=?",student.id);owner.csrf();owner.csrf="invalid-synthetic-csrf";
        var badCsrf=owner.call("POST","/api/v1/t3/cases/"+caseId+"/tasks/"+task+"/checklist-draft",Map.of("taskVersion",1,"assignmentVersion",2),null,true);assertEquals(403,badCsrf.statusCode());results.add(Map.of("case","P20 badcsrf","status",badCsrf.statusCode()));
        owner.csrf();node(owner.call("POST","/api/v1/auth/logout",Map.of(),null,true),200);var loggedOut=owner.call("GET",weekly,null,null,false);assertTrue(Set.of(401,403).contains(loggedOut.statusCode()));results.add(Map.of("case","P19 invalidatedsession","status",loggedOut.statusCode()));
        assertEquals(before,business());org.mockito.Mockito.verifyNoInteractions(mail);
        var digestsAfter=jdbc.queryForList("SELECT DIGEST,DIGEST_TEXT,COUNT_STAR FROM performance_schema.events_statements_summary_by_digest WHERE SCHEMA_NAME=?",schema);
        var old=new HashMap<String,Long>();for(var row:digestsBefore)old.put(String.valueOf(row.get("DIGEST")),((Number)row.get("COUNT_STAR")).longValue());
        var delta=new ArrayList<Object>();for(var row:digestsAfter){long n=((Number)row.get("COUNT_STAR")).longValue()-old.getOrDefault(String.valueOf(row.get("DIGEST")),0L);if(n>0){String q=String.valueOf(row.get("DIGEST_TEXT"));delta.add(Map.of("count",n,"sqlDigest",q));assertFalse(q.toLowerCase(Locale.ROOT).matches("(?s)select.*(completed_work|next_plan|submission.*note|review.*comment).*from.*internship_.*"),"Denied requests must not load protected weekly/submission content: "+q);}}
        java.nio.file.Files.writeString(Path.of(System.getProperty("g3a2l.output")).resolve("G6A1_PERMISSION_NATIVE.json"),json.writeValueAsString(Map.of("status","PASS","results",results,"businessBefore",before,"businessAfter",business(),"sqlDigestDelta",delta,"provider","disabled","providerCalls",0,"protectedContentReadAssertion","No weekly work/nextPlan or submission/review content SELECT; authorization metadata is permitted")));
    }
    @Test @org.junit.jupiter.api.condition.EnabledIfSystemProperty(named="g6a1.worker.lock",matches="true")
    void g6a1NotificationSourceReadsMustNotBlockAuthenticatedLogin()throws Exception{
        assertEquals("g6a1_worker_it",jdbc.queryForObject("SELECT DATABASE()",String.class));
        LocalDate week=LocalDate.now(ZoneId.of("Asia/Ho_Chi_Minh")).with(java.time.temporal.TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
        ((ControlledClock)onboardingClock).now=week.plusDays(4).atTime(10,0).atZone(ZoneId.of("Asia/Ho_Chi_Minh")).toInstant();
        var inserted=new CountDownLatch(1);var release=new CountDownLatch(1);var held=new java.util.concurrent.atomic.AtomicBoolean();
        org.mockito.Mockito.doAnswer(call->{Object result=call.callRealMethod();var n=(vn.utbridora.auth.notifications.NotificationStore.Notice)call.getArgument(1);if(student.id.equals(call.getArgument(0))&&n.key().startsWith("WEEKLY_FRIDAY:")&&held.compareAndSet(false,true)){inserted.countDown();release.await();}return result;}).when(notificationStore).insert(org.mockito.ArgumentMatchers.anyString(),org.mockito.ArgumentMatchers.any(),org.mockito.ArgumentMatchers.any(),org.mockito.ArgumentMatchers.anyBoolean(),org.mockito.ArgumentMatchers.any());
        var loginBrowser=new Browser();loginBrowser.csrf(); // Initialize real HTTP/CSRF before holding worker transaction.
        var pool=Executors.newFixedThreadPool(2);Future<Integer> worker=null;Future<Browser> login=null;var waits=new ArrayList<Object>();
        try{worker=pool.submit(()->reminders.run());assertTrue(inserted.await(15,TimeUnit.SECONDS),"Actual JDBC notice was inserted inside the real reminder transaction");
            login=pool.submit(()->{node(loginBrowser.call("POST","/api/v1/auth/login",Map.of("email",student.email,"password",password),null,true),200);loginBrowser.csrf();return loginBrowser;});long deadline=System.nanoTime()+TimeUnit.SECONDS.toNanos(3);
            while(!login.isDone()&&System.nanoTime()<deadline){var rows=jdbc.queryForList("SELECT r.OBJECT_NAME AS object_name,r.LOCK_MODE AS requesting_mode,b.LOCK_MODE AS blocking_mode FROM performance_schema.data_lock_waits w JOIN performance_schema.data_locks r ON r.ENGINE_LOCK_ID=w.REQUESTING_ENGINE_LOCK_ID JOIN performance_schema.data_locks b ON b.ENGINE_LOCK_ID=w.BLOCKING_ENGINE_LOCK_ID WHERE r.OBJECT_SCHEMA=DATABASE() ");waits.addAll(rows);if(!rows.isEmpty())break;Thread.sleep(50);}
            java.nio.file.Files.writeString(Path.of(System.getProperty("g3a2l.output")).resolve(System.getProperty("g6a1.lock.receipt","WORKER_LOCK")+".json"),json.writeValueAsString(Map.of("blockedUserRowLocks",waits,"workerTransactionHeldAfterRealInsert",true,"loginCompletedWhileWorkerHeld",login.isDone(),"sourceSchema","g6a1_worker_it","scope","Controlled pause after real store insert. No SQL/business response mocked. No SMTP.")));
            assertTrue(waits.isEmpty(),"Worker transaction must not block real authenticated login: "+waits);
            var signed=login.get(5,TimeUnit.SECONDS);node(signed.call("GET","/api/v1/auth/me",null,null,false),200);
        }finally{
            try{
                var diagnostic=new LinkedHashMap<String,Object>();
                diagnostic.put("locks",jdbc.queryForList("SELECT r.OBJECT_SCHEMA,r.OBJECT_NAME,r.INDEX_NAME,r.LOCK_MODE AS requesting_mode,b.LOCK_MODE AS blocking_mode,w.REQUESTING_THREAD_ID,w.BLOCKING_THREAD_ID FROM performance_schema.data_lock_waits w JOIN performance_schema.data_locks r ON r.ENGINE_LOCK_ID=w.REQUESTING_ENGINE_LOCK_ID JOIN performance_schema.data_locks b ON b.ENGINE_LOCK_ID=w.BLOCKING_ENGINE_LOCK_ID WHERE r.OBJECT_SCHEMA=DATABASE()"));
                diagnostic.put("statements",jdbc.queryForList("SELECT THREAD_ID,EVENT_NAME,DIGEST_TEXT FROM performance_schema.events_statements_current WHERE CURRENT_SCHEMA=DATABASE()"));
                diagnostic.put("transactions",jdbc.queryForList("SELECT trx_id,trx_mysql_thread_id,trx_state,trx_isolation_level,trx_rows_locked,trx_rows_modified FROM information_schema.innodb_trx WHERE trx_mysql_thread_id IN (SELECT PROCESSLIST_ID FROM performance_schema.threads WHERE PROCESSLIST_DB=DATABASE())"));
                diagnostic.put("stacks",Thread.getAllStackTraces().entrySet().stream().filter(e->e.getKey().getName().contains("exec-")||e.getKey().getName().startsWith("pool-")).map(e->Map.of("thread",e.getKey().getName(),"state",e.getKey().getState().toString(),"stack",Arrays.stream(e.getValue()).map(Object::toString).toList())).toList());
                java.nio.file.Files.writeString(Path.of(System.getProperty("g3a2l.output")).resolve(System.getProperty("g6a1.lock.receipt")+"_DIAG.json"),json.writeValueAsString(diagnostic));
            }finally{release.countDown();try{if(worker!=null)worker.get(15,TimeUnit.SECONDS);if(login!=null)login.get(15,TimeUnit.SECONDS);}finally{pool.shutdownNow();org.mockito.Mockito.reset(notificationStore);}}
        }
        assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM notification_center_items WHERE recipient_id=? AND event_key=?",Integer.class,student.id,"WEEKLY_FRIDAY:"+caseId+":"+week));
        reminders.run();assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM notification_center_items WHERE recipient_id=? AND event_key=?",Integer.class,student.id,"WEEKLY_FRIDAY:"+caseId+":"+week));
    }
    @Test @org.junit.jupiter.api.condition.EnabledIfSystemProperty(named="g6a1.mysql.enabled",matches="true")
    void g6a1CommittedNotificationSurvivesCursorRollbackAndReplaysWithoutDuplication()throws Exception{
        String key="G6A1_RECOVERY:"+caseId;
        var n=new vn.utbridora.auth.notifications.NotificationStore.Notice(key,"REMINDER",caseId,"reports","CASE",caseId,"WEEKLY_REPORT",null,school,enterprise,term,"Nh?c th? ph?c h?i G6A1","D? li?u t?ng h?p ki?m th?",Instant.now());
        var tx=new org.springframework.transaction.support.TransactionTemplate(transactionManager);var inserted=new java.util.concurrent.atomic.AtomicReference<String>();
        tx.execute(status->{jdbc.queryForObject("SELECT lock_name FROM core_locks WHERE lock_name='NOTIFICATION_CENTER_PROJECTION' FOR UPDATE",String.class);inserted.set(notificationStore.insert(student.id,n,null,true));status.setRollbackOnly();return null;});
        assertNotNull(inserted.get());assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM notification_center_items WHERE id=? AND recipient_id=? AND event_key=?",Integer.class,inserted.get(),student.id,key));
        assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM notification_center_mail WHERE notification_id=?",Integer.class,inserted.get()));
        assertNull(notificationStore.insert(student.id,n,null,true));
        assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM notification_center_items WHERE recipient_id=? AND event_key=?",Integer.class,student.id,key));
        assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM notification_center_mail WHERE notification_id=?",Integer.class,inserted.get()));
        long before=jdbc.queryForObject("SELECT COUNT(*) FROM notification_center_items",Long.class);
        var denied=new vn.utbridora.auth.notifications.NotificationStore.Notice(key+":DENIED","REMINDER",caseId,"reports","CASE",caseId,null,null,school,enterprise,term,"B? t? ch?i","Kh?ng l?u",Instant.now());
        assertNull(notificationStore.insert(student.id,denied,null,true,()->false));assertEquals(before,jdbc.queryForObject("SELECT COUNT(*) FROM notification_center_items",Long.class));
        org.mockito.Mockito.verifyNoInteractions(mail);
        java.nio.file.Files.writeString(Path.of(System.getProperty("g3a2l.output")).resolve("RECOVERY24.json"),json.writeValueAsString(Map.of("status","PASS","notificationId",inserted.get(),"sourceCursorTransactionRolledBack",true,"recipientEventCount",1,"mailQueueCount",1,"replayCreatedDuplicate",false,"deniedGuardCreatedNotice",false,"fakeMailInteractions",0)));
    }
 static void g6a1Database(DynamicPropertyRegistry p)throws Exception{
  // Explicit additional owned target for Linux. Never relax the historical Windows guards.
  String base="jdbc:mysql://utb-g6a1-mysql-20261223-r1:3306/";
  String flags="?useSSL=false&allowPublicKeyRetrieval=true&connectionTimeZone=UTC&forceConnectionTimeZoneToSession=true";
  String schema=System.getProperty("g6a1.mysql.schema","g6a1_student_it");assertTrue(Set.of("g6a1_student_it","g6a1_worker_it").contains(schema));
  String expected="39ab0a03-fe8e-11f1-8373-d2487a2194a8",password="G6a1-synthetic-only-20261223";
  assertEquals(expected,System.getProperty("g6a1.mysql.server-uuid"));
  try(var c=DriverManager.getConnection(base+"mysql"+flags,"root",password);var q=c.createStatement();var row=q.executeQuery("SELECT @@server_uuid,DATABASE()")){
   assertTrue(row.next());assertEquals(expected,row.getString(1));assertEquals("mysql",row.getString(2));
  }
  try(var c=DriverManager.getConnection(base+"mysql"+flags,"root",password);var q=c.createStatement()){
   q.execute("CREATE DATABASE IF NOT EXISTS "+schema+" CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci");
  }
  p.add("spring.datasource.url",()->base+schema+flags);p.add("spring.datasource.username",()->"root");p.add("spring.datasource.password",()->password);
  p.add("app.files.storage-root",()->"/receipts/student-it-files");
 }

    @Test @org.junit.jupiter.api.condition.EnabledIfSystemProperty(named="g6a1.mysql.enabled",matches="true")
    void g6a1WeeklyHistoricalStatesAndInactiveRemindersStayReadOnly()throws Exception{
        var owner=login(student,null);var reviewer=login(mentor,mentorGrant);
        var monday=LocalDate.now(ZoneId.of("Asia/Ho_Chi_Minh")).with(java.time.temporal.TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
        String path="/api/v1/t3/cases/"+caseId+"/ai-weekly-draft?weekStart="+monday;
        var stages=new ArrayList<Map<String,Object>>();
        var report=node(owner.call("POST","/api/v1/t3/reports",Map.of("caseId",caseId,"weekStart",monday.toString(),"completedWork","Synthetic manual weekly record","difficulties","","nextPlan","Synthetic next week","evidenceFileIds",List.of()),id(),true),201);
        String rid=report.path("reportId").asString();
        for(String state:List.of("DRAFT","SUBMITTED","REVIEWED")){
            if(state.equals("SUBMITTED"))report=node(owner.call("POST","/api/v1/t3/reports/"+rid+"/submit",Map.of("expectedVersion",report.path("version").asLong()),id(),true),200);
            if(state.equals("REVIEWED"))report=node(reviewer.call("POST","/api/v1/t3/reports/"+rid+"/reviews",Map.of("expectedVersion",report.path("version").asLong(),"comment","Synthetic authorized human review"),id(),true),200);
            assertEquals(state,report.path("state").asString());var before=business();var result=node(owner.call("GET",path,null,null,false),200);assertEquals(before,business());
            stages.add(Map.of("state",state,"status",200,"reportVersion",report.path("version").asLong(),"draft",result,"writes",0));
        }
        String ended=extraReportCase(student.id),cancelled=extraReportCase(student.id),active=extraReportCase(student.id);
        jdbc.update("UPDATE internship_cases SET state='COMPLETED' WHERE id=?",ended);
        jdbc.update("UPDATE placements SET state='CANCELLED',cancelled_at=UTC_TIMESTAMP(6) WHERE id=(SELECT placement_id FROM internship_cases WHERE id=?)",cancelled);
        var before=business();
        node(owner.call("GET","/api/v1/t3/cases/"+ended+"/ai-weekly-draft?weekStart="+monday,null,null,false),409);
        node(owner.call("GET","/api/v1/t3/cases/"+cancelled+"/ai-weekly-draft?weekStart="+monday,null,null,false),409);
        assertEquals(before,business());
        ((ControlledClock)onboardingClock).now=monday.plusDays(4).atTime(10,0).atZone(ZoneId.of("Asia/Ho_Chi_Minh")).toInstant();
        var pool=Executors.newSingleThreadExecutor();try{pool.submit(()->reminders.run()).get(30,TimeUnit.SECONDS);}finally{pool.shutdownNow();}
        for(String excluded:List.of(caseId,ended,cancelled))assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM notification_center_items WHERE recipient_id=? AND event_key=?",Integer.class,student.id,"WEEKLY_FRIDAY:"+excluded+":"+monday));
        assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM notification_center_items WHERE recipient_id=? AND event_key=?",Integer.class,student.id,"WEEKLY_FRIDAY:"+active+":"+monday));
        org.mockito.Mockito.verifyNoInteractions(mail);
        java.nio.file.Files.writeString(Path.of(System.getProperty("g3a2l.output")).resolve("WSTATES24.json"),json.writeValueAsString(Map.of("status","PASS","stages",stages,"ended",ended,"cancelled",cancelled,"reviewed",caseId,"activeControl",active,"inactiveWeeklyStatus",409,"inactiveReminderCounts",0,"activeReminderCount",1,"observation",Map.of("clock",onboardingClock.instant().toString(),"providerCalls",0,"mailTransportCalls",0))));
    }

    @Test @org.junit.jupiter.api.condition.EnabledIfSystemProperty(named="g6a1.worker.crash",matches="true")
    void g6a1WorkerCrashBetweenCommittedNoticeAndSourceCursorReplaysOnce()throws Exception{
        assertEquals("g6a1_worker_it",jdbc.queryForObject("SELECT DATABASE()",String.class));
        Path folder=Path.of(System.getProperty("g3a2l.output")),marker=folder.resolve("CRASH24_READY.json");
        if(Boolean.getBoolean("g6a1.worker.crash.replay")){
            var saved=json.readTree(java.nio.file.Files.readString(marker));String user=saved.path("recipient").asString(),key=saved.path("key").asString(),noticeId=saved.path("noticeId").asString();
            ((ControlledClock)onboardingClock).now=Instant.parse(saved.path("clock").asString());
            assertEquals(noticeId,jdbc.queryForObject("SELECT id FROM notification_center_items WHERE recipient_id=? AND event_key=?",String.class,user,key));
            var pool=Executors.newSingleThreadExecutor();try{pool.submit(()->{reminders.run();reminders.run();}).get(30,TimeUnit.SECONDS);}finally{pool.shutdownNow();}
            assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM notification_center_items WHERE recipient_id=? AND event_key=?",Integer.class,user,key));
            assertEquals(noticeId,jdbc.queryForObject("SELECT id FROM notification_center_items WHERE recipient_id=? AND event_key=?",String.class,user,key));
            assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM notification_center_mail WHERE notification_id=?",Integer.class,noticeId));
            org.mockito.Mockito.verifyNoInteractions(mail);
            java.nio.file.Files.writeString(folder.resolve("CRASH24_RECOVERY.json"),json.writeValueAsString(Map.of("status","PASS","marker",saved,"sameCommittedNoticeId",true,"countAfterTwoWorkerRuns",1,"mailRows",0,"schema","g6a1_worker_it")));
            return;
        }
        assertFalse(java.nio.file.Files.exists(marker),"Each crash probe has a unique immutable marker");
        LocalDate week=LocalDate.now(ZoneId.of("Asia/Ho_Chi_Minh")).with(java.time.temporal.TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
        ((ControlledClock)onboardingClock).now=week.plusDays(4).atTime(10,0).atZone(ZoneId.of("Asia/Ho_Chi_Minh")).toInstant();
        var paused=new java.util.concurrent.atomic.AtomicBoolean();
        org.mockito.Mockito.doAnswer(call->{Object result=call.callRealMethod();var n=(vn.utbridora.auth.notifications.NotificationStore.Notice)call.getArgument(1);
            if(student.id.equals(call.getArgument(0))&&n.key().startsWith("WEEKLY_FRIDAY:")&&paused.compareAndSet(false,true)){
                assertNotNull(result);assertTrue(org.springframework.transaction.support.TransactionSynchronizationManager.isActualTransactionActive());
                java.nio.file.Files.writeString(marker,json.writeValueAsString(Map.of("status","HELD_AFTER_COMMITTED_NOTICE_BEFORE_SOURCE_CURSOR","recipient",student.id,"caseId",caseId,"week",week.toString(),"key",n.key(),"noticeId",result.toString(),"clock",onboardingClock.instant().toString(),"schema","g6a1_worker_it")));
                new CountDownLatch(1).await(30,TimeUnit.SECONDS);throw new AssertionError("Fault controller must terminate this owned JVM at the held boundary");
            }return result;
        }).when(notificationStore).insert(org.mockito.ArgumentMatchers.anyString(),org.mockito.ArgumentMatchers.any(),org.mockito.ArgumentMatchers.any(),org.mockito.ArgumentMatchers.anyBoolean(),org.mockito.ArgumentMatchers.any());
        reminders.run();fail("The crash injection may never complete as a passing JUnit case");
    }

    @TestBean(methodName = "controlledClock") Clock week3Clock;

    @Test
    void g6a1WeeklyDeadlineAndEventsUseTheirObservationClocks() throws Exception {
        var actor = login(student, null);
        var reviewer = login(mentor, mentorGrant);
        var now = Instant.now().truncatedTo(java.time.temporal.ChronoUnit.SECONDS);
        var week = now.atZone(ZoneId.of("Asia/Ho_Chi_Minh")).toLocalDate()
            .with(java.time.temporal.TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
        var taskResponse = node(reviewer.call("POST", "/api/v1/t3/tasks", Map.of(
            "groupId", group, "title", "G6A1 observed event", "description", "Synthetic observation boundary",
            "dueAt", now.plusSeconds(86400).toString(), "priority", "HIGH",
            "caseIds", List.of(caseId), "lateAllowed", true), id(), true), 201);
        String assignmentId = taskResponse.path("assignments").get(0).path("assignmentId").asString();
        Instant futureEvent = week.plusDays(5).atTime(10, 0).atZone(ZoneId.of("Asia/Ho_Chi_Minh")).toInstant();
        // Move one real audit event to a controlled future timestamp. The event itself came from the owner.
        assertEquals(1, jdbc.update("UPDATE audit_logs SET created_at=? WHERE action='TASK_ASSIGNED' AND resource_id=?",
            java.time.LocalDateTime.ofInstant(futureEvent, ZoneOffset.UTC), assignmentId));
        var observation = (ControlledClock) onboardingClock;
        String weekly = "/api/v1/t3/cases/" + caseId + "/ai-weekly-draft?weekStart=" + week;
        var counts = business();
        observation.now = futureEvent.minusSeconds(1);
        var early = node(actor.call("GET", weekly, null, null, false), 200);
        observation.now = futureEvent;
        var reached = node(actor.call("GET", weekly, null, null, false), 200);
        assertEquals(0, early.path("eventCount").asInt());
        assertEquals(1, reached.path("eventCount").asInt());
        assertEquals(counts, business());
        observation.now = null;

        var submitClock = (ControlledClock) week3Clock;
        var slots = new ArrayList<Map<String, Object>>();
        for (int offset : List.of(-1, 1)) {
            String selectedCase = offset < 0 ? caseId : extraReportCase(student.id);
            var due = vn.utbridora.auth.modules.internship.domain.WeeklyReportPolicy.dueAt(week);
            submitClock.now = due.plusSeconds(offset);
            var draft = node(actor.call("POST", "/api/v1/t3/reports", Map.of(
                "caseId", selectedCase, "weekStart", week.toString(), "completedWork", "Synthetic deadline test",
                "difficulties", "", "nextPlan", "Synthetic continuation", "evidenceFileIds", List.of()), id(), true), 201);
            String path = "/api/v1/t3/reports/" + draft.path("reportId").asString();
            var submitted = node(actor.call("POST", path + "/submit",
                Map.of("expectedVersion", draft.path("version").asLong()), id(), true), 200);
            assertEquals(offset > 0, submitted.path("lateFlag").asBoolean());
            var persisted = node(actor.call("GET", path, null, null, false), 200);
            assertEquals(submitted.path("lateFlag"), persisted.path("lateFlag"));
            slots.add(Map.of("clock", submitClock.instant().toString(), "dueAt", due.toString(),
                "late", persisted.path("lateFlag").asBoolean(), "status", 200));
        }
        java.nio.file.Files.writeString(Path.of(System.getProperty("g3a2l.output")).resolve("WEEKLY25_CLOCKS.json"),
            json.writeValueAsString(Map.of("status", "PASS", "beforeFutureEvent", early.path("eventCount").asInt(),
                "atEvent", reached.path("eventCount").asInt(), "eventTimestamp", futureEvent.toString(), "submissions", slots)));
    }

    @Test
    void g6a1RevokedRecipientCannotResolveNoticeAndExpiredSessionCannotRead() throws Exception {
        var owner = login(student, null);
        var week = LocalDate.now(ZoneId.of("Asia/Ho_Chi_Minh"))
            .with(java.time.temporal.TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
        ((ControlledClock) onboardingClock).now = week.plusDays(4).atTime(10, 0)
            .atZone(ZoneId.of("Asia/Ho_Chi_Minh")).toInstant();
        var pool = Executors.newSingleThreadExecutor();
        try {
            pool.submit(() -> reminders.run()).get(30, TimeUnit.SECONDS);
        } finally {
            pool.shutdownNow();
        }
        String noticeId = jdbc.queryForObject(
            "SELECT id FROM notification_center_items WHERE recipient_id=? AND event_key=?",
            String.class, student.id, "WEEKLY_FRIDAY:" + caseId + ":" + week);
        String openPath = "/api/v1/notification-center/" + noticeId + "/open";
        var adviceBefore = node(owner.call("GET", advice(), null, null, false), 200);
        String resolvePath = advice() + "/resolve?key=" + java.net.URLEncoder.encode(
            adviceBefore.path("actions").get(0).path("key").asString(), java.nio.charset.StandardCharsets.UTF_8)
            + "&version=" + adviceBefore.path("version").asString();
        node(owner.call("GET", resolvePath, null, null, false), 200);
        var notice = node(owner.call("POST", openPath, Map.of(), null, true), 200);
        assertTrue(notice.path("href").asString().contains(caseId));
        var before = business();
        assertEquals(1, jdbc.update("UPDATE memberships SET active=false WHERE user_id=?", student.id));
        try {
            var denied = owner.call("POST", openPath, Map.of(), null, true);
            assertTrue(Set.of(403, 404).contains(denied.statusCode()), denied.body());
            assertFalse(json.readTree(denied.body()).has("href"));
            var blockedResolve = owner.call("GET", resolvePath, null, null, false);
            assertTrue(Set.of(403, 404).contains(blockedResolve.statusCode()), blockedResolve.body());
            assertFalse(json.readTree(blockedResolve.body()).has("href"));
            assertEquals(before, business());
            assertEquals(1, jdbc.update("UPDATE memberships SET active=true WHERE user_id=?", student.id));
            node(owner.call("GET", advice(), null, null, false), 200);
            long expiredAt = Instant.now().minusSeconds(1).toEpochMilli();
            // Spring Session evaluates idle time using last access and its actual max interval.
            assertEquals(1, jdbc.update(
                "UPDATE SPRING_SESSION SET LAST_ACCESS_TIME=? - MAX_INACTIVE_INTERVAL * 1000, EXPIRY_TIME=? WHERE PRINCIPAL_NAME IN (?,?)",
                expiredAt, expiredAt, student.id, student.email));
            var expired = owner.call("GET", advice(), null, null, false);
            assertEquals(401, expired.statusCode(), expired.body());
            assertEquals(before, business());
            java.nio.file.Files.writeString(Path.of(System.getProperty("g3a2l.output")).resolve("PERMISSION25_REVOKED_NOTICE_SESSION.json"),
                json.writeValueAsString(Map.of("status", "PASS", "beforeRevokeNotice", notice, "afterRevokeStatus", denied.statusCode(),
                    "expiredStatus", expired.statusCode(), "nextActionResolveAfterRevoke", blockedResolve.statusCode(), "businessCountsUnchanged", true)));
        } finally {
            jdbc.update("UPDATE memberships SET active=true WHERE user_id=?", student.id);
        }
    }
}
