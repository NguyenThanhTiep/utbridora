package vn.utbridora.auth.modules.cooperation.ai;

import java.net.*;
import java.net.http.*;
import java.nio.file.*;
import java.sql.DriverManager;
import java.time.*;
import java.util.*;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.annotation.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mock.env.MockEnvironment;
import org.slf4j.LoggerFactory;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.*;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import vn.utbridora.auth.ai.*;
import vn.utbridora.auth.organization.*;
import vn.utbridora.auth.user.*;
import vn.utbridora.auth.user.Role;
import vn.utbridora.auth.modules.cooperation.domain.*;
import static vn.utbridora.auth.modules.cooperation.domain.DemandModels.*;
import static org.junit.jupiter.api.Assertions.*;

/** Full production HTTP/auth/CSRF/Flyway/SQL on a positively identified, owned native MySQL datadir. */
@SpringBootTest(webEnvironment=SpringBootTest.WebEnvironment.RANDOM_PORT,properties={
    "app.bootstrap.admin.email=","app.bootstrap.admin.password=","app.demo.local.enabled=false",
    "server.servlet.session.cookie.secure=false","app.t5.demand.enabled=true","app.screening.enabled=true",
    "spring.mail.host=127.0.0.1","spring.mail.port=9","app.t5.placement-delivery.enabled=false"})
@Import(G3a2LocalHttpTest.AiFixture.class)
@EnabledIfSystemProperty(named="g3a2l.mysql.enabled",matches="true")
class G3a2LocalHttpTest {
    static final JsonMapper JSON=JsonMapper.builder().build();
    static final AtomicInteger PROVIDER_CALLS=new AtomicInteger();
    static G3a2ControlledTransport controlled;
    static final String D01=DemandDraftStructuredTest.D01.replaceFirst("(?s)^.*?cần tuyển","Một doanh nghiệp mô phỏng cần tuyển")+"\nDữ liệu mô phỏng dành riêng cho kiểm thử.";
    static final String SCHEMA="g3a2l_0900";
    @DynamicPropertySource static void database(DynamicPropertyRegistry p)throws Exception{
        int port=Integer.parseInt(System.getProperty("g3a2l.mysql.port","34076"));
        Path expected=Path.of(System.getProperty("g3a2l.mysql.datadir")).toAbsolutePath().normalize();
        String base="jdbc:mysql://127.0.0.1:"+port+"/";
        String flags="?useSSL=false&allowPublicKeyRetrieval=true&serverTimezone=UTC";
        try(var c=DriverManager.getConnection(base+"mysql"+flags,"root","");var s=c.createStatement();var r=s.executeQuery("SELECT @@datadir")){
            assertTrue(r.next());assertEquals(expected.toString().toLowerCase(Locale.ROOT),Path.of(r.getString(1)).toAbsolutePath().normalize().toString().toLowerCase(Locale.ROOT),"Only owned datadir may be used");
        }
        try(var c=DriverManager.getConnection(base+"mysql"+flags,"root","");var s=c.createStatement()){s.execute("CREATE DATABASE IF NOT EXISTS "+SCHEMA+" CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci");}
        p.add("spring.datasource.url",()->base+SCHEMA+flags);p.add("spring.datasource.username",()->"root");p.add("spring.datasource.password",()->"");
        p.add("spring.flyway.enabled",()->"true");p.add("app.files.storage-root",()->expected.getParent().resolve("isolated-files").toString());
    }
    @TestConfiguration static class AiFixture {
        @Bean @Primary AiConnection fixtureConnection(AiUsage usage)throws java.io.IOException{
            var settings=G3a2ControlledTransport.settings(Path.of(System.getProperty("g3a2l.output")));
            AiConnection.Transport fake=(request,max)->{PROVIDER_CALLS.incrementAndGet();
                if(Integer.getInteger("g3a2l.fake.status",200)==503)return new AiConnection.WireResponse(503,"{}");
                String content=JSON.writeValueAsString(Map.of("title","Chuyên viên phân tích hóa chất và kiểm soát môi trường"));
                return new AiConnection.WireResponse(200,JSON.writeValueAsString(Map.of("candidates",List.of(Map.of("finishReason","STOP","content",Map.of("parts",List.of(Map.of("text",content))))))));
            };
            controlled=new G3a2ControlledTransport(Boolean.getBoolean("g3a2l.live.enabled")?new BoundedAiHttpTransport():fake,settings,Path.of(System.getProperty("g3a2l.output")));
            return new AiConnection(settings,controlled,usage,Clock.systemUTC(),System::nanoTime);
        }
    }
    @MockitoBean JavaMailSender mail;
    @Autowired JdbcTemplate jdbc;@Autowired UserRepository users;@Autowired OrganizationRepository organizations;
    @Autowired MembershipRepository memberships;@Autowired PasswordEncoder encoder;
    @LocalServerPort int port;
    String org,school,term,delegation;UserAccount enterprise,staff,admin;
    final String password="Synthetic-G3a2l-"+UUID.randomUUID();
    String id(){return UUID.randomUUID().toString();}
    String organization(Organization.Type type){var o=new Organization();o.name=type==Organization.Type.ENTERPRISE?"Doanh nghiệp mô phỏng G3A2L":"Trường mô phỏng G3A2L";o.type=type;o.status=Organization.Status.VERIFIED;return organizations.saveAndFlush(o).id;}
    UserAccount user(Role role,String organization){var u=new UserAccount();u.email=id()+"@example.test";u.displayName="Tài khoản mô phỏng";u.status=AccountStatus.ACTIVE;u.passwordHash=encoder.encode(password);users.saveAndFlush(u);var m=new Membership();m.userId=u.id;m.organizationId=organization;m.role=role;memberships.saveAndFlush(m);return u;}
    @BeforeEach void fixture(){
        org=organization(Organization.Type.ENTERPRISE);school=organization(Organization.Type.UNIVERSITY);term=id();
        enterprise=user(Role.ENTERPRISE,org);staff=user(Role.SCHOOL_STAFF,school);admin=user(Role.ADMIN,null);
        jdbc.update("INSERT INTO terms(id,school_org_id,term_code,start_date,end_date,status,version,created_at,updated_at) VALUES (?,?,'Kỳ mô phỏng 2026–2027','2026-08-20','2027-04-07','ACTIVE',1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))",term,school);
        jdbc.update("INSERT INTO academic_catalogs(term_id,school_org_id,catalog_version) VALUES (?,?,'v1')",term,school);
        for(var m:Map.of("BIO","Công nghệ sinh học","ENV","Kỹ thuật môi trường").entrySet())jdbc.update("INSERT INTO academic_catalog_entries(term_id,kind,code,name,major_codes,status) VALUES (?,'MAJOR',?,?,JSON_ARRAY(),'ACTIVE')",term,m.getKey(),m.getValue());
        String category=id();jdbc.update("INSERT INTO skill_categories(id,category_code,name,normalized_name,status,version,created_at,updated_at) VALUES (?,?,?,?,'ACTIVE',1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))",category,"CAT_"+category,"Synthetic "+category,"synthetic "+category);
        for(var s:Map.of("CHEM_2","Chuẩn độ","SEC_4","Python","ENG_4","Giao tiếp tiếng Anh","IND_2","Lập kế hoạch sản xuất").entrySet())jdbc.update("INSERT IGNORE INTO skills(id,skill_code,name,normalized_name,category_id,status,version,created_at,updated_at) VALUES (?,?,?,?,?,'ACTIVE',1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))",id(),s.getKey(),s.getValue(),s.getValue().toLowerCase(Locale.ROOT),category);
        jdbc.update("INSERT INTO enterprise_verifications(id,enterprise_org_id,school_org_id,state,submission_no,registration_code,registered_name,address,contact_name,contact_email,contact_phone,evidence_file_ids_json,missing_fields_json,decision_ref,created_at,updated_at) VALUES (?,?,?,'APPROVED',1,'SYNTHETIC','Synthetic','Synthetic','Synthetic','fixture@example.test','0000000000',JSON_ARRAY(),JSON_ARRAY(),'G3A2L',UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))",id(),org,school);
        delegation=id();jdbc.update("INSERT INTO school_delegations(id,user_id,school_org_id,term_id,granted_by,decision_ref,profile_read_fields_json,valid_from,valid_until,active,version) VALUES (?,?,?,?,?,'G3A2L',JSON_ARRAY(),DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 DAY),DATE_ADD(UTC_TIMESTAMP(6),INTERVAL 30 DAY),true,1)",delegation,staff.id,school,term,admin.id);
        jdbc.update("INSERT INTO school_delegation_permissions VALUES (?,'cooperation:school:review')",delegation);
    }
    class Session {
        HttpClient client=HttpClient.newBuilder().cookieHandler(new CookieManager(null,CookiePolicy.ACCEPT_ALL)).build();String token,header;
        Session(UserAccount user)throws Exception{csrf();var r=call("POST","/auth/login",Map.of("email",user.email,"password",password),org,id(),true);assertEquals(200,r.statusCode(),"Synthetic login");csrf();}
        void csrf()throws Exception{var r=client.send(HttpRequest.newBuilder(URI.create(url("/auth/csrf"))).GET().build(),HttpResponse.BodyHandlers.ofString());var b=JSON.readTree(r.body());header=b.path("headerName").asString();token=b.path("token").asString();}
        HttpResponse<String> call(String method,String path,Object body,String scope,String key,boolean csrf)throws Exception{
            var q=HttpRequest.newBuilder(URI.create(url(path))).timeout(Duration.ofSeconds(30)).header("Content-Type","application/json");
            if(scope!=null)q.header("X-Organization-Id",scope);if(key!=null)q.header("Idempotency-Key",key);if(csrf)q.header(header,token);
            return client.send(q.method(method,body==null?HttpRequest.BodyPublishers.noBody():HttpRequest.BodyPublishers.ofString(JSON.writeValueAsString(body))).build(),HttpResponse.BodyHandlers.ofString());
        }
        JsonNode request(String method,String path,Object body,String scope,String key,int expected)throws Exception{var r=call(method,path,body,scope,key,!method.equals("GET"));var b=JSON.readTree(r.body());assertEquals(expected,r.statusCode(),"HTTP "+method+" "+path+" error="+b.path("errorCode").asString());return b;}
        JsonNode get(String path,String scope)throws Exception{return request("GET",path,null,scope,null,200);}
    }
    String url(String p){return "http://127.0.0.1:"+port+"/api/v1"+p;}
    Map<String,Object> scope(){var s=new LinkedHashMap<String,Object>();s.put("schoolOrgId",school);s.put("termId",term);s.put("academicCatalogVersion","v1");s.put("taxonomyVersion","skills-v1");s.put("demandId",null);s.put("expectedVersion",null);return s;}
    DemandInput input(JsonNode draft){
        var f=draft.path("fields");return new DemandInput(school,term,f.path("title").asString(),20,f.path("description").asString(),f.path("location").asString(),f.path("benefits").asString(),Instant.parse("2027-01-05T10:00:00Z"),new RequiredCriteria(List.of("BIO","ENV"),List.of(new SkillCriterion("CHEM_2",null,null),new SkillCriterion("SEC_4",null,null)),new DateRange(LocalDate.parse("2027-01-11"),LocalDate.parse("2027-04-04"))),List.of(new SkillCriterion("ENG_4",null,null),new SkillCriterion("IND_2",null,null)),"v1","skills-v1");
    }
    void datesAndThresholds(JsonNode dto){var d=dto.path("data");assertEquals("2027-01-11",d.path("required").path("dateRange").path("startDate").asString());assertEquals("2027-04-04",d.path("required").path("dateRange").path("endDate").asString());assertEquals("2027-01-05T10:00:00Z",d.path("deadline").asString());assertEquals(2,d.path("required").path("majorCodes").size());for(var s:d.path("required").path("skills")){assertTrue(s.path("minLevel").isNull());assertTrue(s.path("minYearsPractice").isNull());}for(var s:d.path("preferred")){assertTrue(s.path("minLevel").isNull());assertTrue(s.path("minYearsPractice").isNull());}}
    String rootMandate(){
        String app=id(),root=id(),policy=jdbc.queryForObject("SELECT policy_version FROM org_verification_policies ORDER BY policy_version LIMIT 1",String.class),hash=vn.utbridora.auth.operations.OperationLedger.payloadHash(List.of(app,"synthetic reviewed authority prerequisite"));
        jdbc.update("INSERT INTO organization_applications(id,owner_user_id,purpose,organization_type,target_organization_id,state,version,submission_no,identity_fingerprint,data_json,policy_version,missing_fields_json,created_at,updated_at) VALUES(?,?,'JOIN_REPRESENTATIVE','ENTERPRISE',?,'APPROVED',3,1,?,'{}',?,'[]',UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))",app,enterprise.id,org,hash,policy);
        jdbc.update("INSERT INTO org_application_submissions(application_id,submission_no,application_version,snapshot_json,snapshot_sha256,submitted_by,submitted_at) VALUES(?,1,2,'{}',?,?,UTC_TIMESTAMP(6))",app,hash,enterprise.id);
        jdbc.update("INSERT INTO organization_mandates(id,organization_id,subject_user_id,kind,state,source_application_id,source_submission_no,granted_by,decision_ref,valid_from,valid_until,permission_ceiling_json,profile_field_ceiling_json) VALUES(?,?,?,'ENTERPRISE_PRIMARY','ACTIVE',?,1,?,'SYNTHETIC_REVIEWED_ROOT',DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 DAY),DATE_ADD(UTC_TIMESTAMP(6),INTERVAL 30 DAY),?,'[]')",root,org,enterprise.id,app,admin.id,JSON.writeValueAsString(List.of("SCREENING_MANAGE","SCREENING_DELEGATE","SCREENING_TEMPLATE_MANAGE","SCREENING_INTERVIEW","SCREENING_ASSESS")));return root;
    }
    DemandInput controlInput(){return new DemandInput(school,term,"Nhu cầu đối chứng mô phỏng",2,"Bản đối chứng có ngưỡng do người dùng nhập.","Đà Nẵng","Quyền lợi đối chứng",Instant.parse("2027-01-04T10:00:00Z"),new RequiredCriteria(List.of("BIO"),List.of(new SkillCriterion("CHEM_2",3,new java.math.BigDecimal("1.0"))),new DateRange(LocalDate.parse("2027-01-12"),LocalDate.parse("2027-04-03"))),List.of(new SkillCriterion("SEC_4",4,new java.math.BigDecimal("0.5"))),"v1","skills-v1");}
    @Test void fullStackBrowserPreviewSaveSubmitApproveRoundtrip()throws Exception{
        String root=rootMandate();var e=new Session(enterprise);var control=e.request("POST","/enterprise/demands",controlInput(),org,id(),201);String controlId=control.path("demandId").asString(),controlBefore=jdbc.queryForObject("SELECT data_json FROM demands WHERE id=?",String.class,controlId);
        String attempt=System.getProperty("g3a2l.browser.attempt");assertNotNull(attempt,"Explicit unique browser attempt required");Path output=Path.of(System.getProperty("g3a2l.output")),result=output.resolve(attempt+"_RESULT.json");assertFalse(Files.exists(result),"Do not overwrite prior receipt");
        var process=new ProcessBuilder("C:/Program Files/nodejs/node.exe",output.resolve("full-stack-browser.cjs").toString());var env=process.environment();env.put("API_PROXY_TARGET","http://127.0.0.1:"+port);env.put("G3A2L_LIVE",System.getProperty("g3a2l.live.enabled","false"));env.put("G3A2L_ATTEMPT",attempt);env.put("G3A2L_ENTERPRISE",enterprise.email);env.put("G3A2L_SCHOOL",staff.email);env.put("G3A2L_PASSWORD",password);env.put("G3A2L_ORG",org);env.put("G3A2L_SCHOOL_ORG",school);env.put("G3A2L_TERM",term);env.put("G3A2L_D01",D01);env.put("G3A2L_ENTERPRISE_ID",enterprise.id);
        process.redirectErrorStream(true).redirectOutput(output.resolve(attempt+".log").toFile());
        G3a2ControlledTransport.scenario=attempt.contains("RETRY")?"D01_UI_RECOVERY_AFTER_503":"D01_FULL_STACK_UI";
        try{var child=process.start();boolean finished=child.waitFor(5,java.util.concurrent.TimeUnit.MINUTES);if(!finished)child.destroyForcibly();assertTrue(finished,"Owned browser runner deadline");var r=JSON.readTree(Files.readString(result));controlled.complete(r.path("resultMode").asString(),r.path("resultStatus").asString(),null);assertEquals(0,child.exitValue(),"See sanitized full-stack receipt");assertEquals("PASS",r.path("status").asString());
            String demand=r.path("demandId").asString(),coop=r.path("cooperationId").asString();var data=JSON.readTree(jdbc.queryForObject("SELECT data_json FROM demands WHERE id=?",String.class,demand));
            assertEquals("2027-01-11",data.path("required").path("dateRange").path("startDate").asString());assertEquals(2,data.path("required").path("skills").size());assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM cooperations WHERE demand_id=?",Integer.class,demand));assertEquals("APPROVED",jdbc.queryForObject("SELECT state FROM cooperations WHERE id=?",String.class,coop));assertEquals(controlBefore,jdbc.queryForObject("SELECT data_json FROM demands WHERE id=?",String.class,controlId));
            var loaded=e.get("/enterprise/demands?termId="+term,org).path("content");for(var item:loaded)if(item.path("demandId").asString().equals(controlId))assertEquals(JSON.readTree(controlBefore),item.path("data"));
            long version=r.path("cooperationVersion").asLong();int calls=PROVIDER_CALLS.get();jdbc.update("UPDATE organization_mandates SET state='REVOKED',version=version+1 WHERE id=?",root);assertTrue(e.get("/enterprise/cooperations/"+coop+"/next-steps?version="+version,org).path("actions").isEmpty());assertEquals(calls,PROVIDER_CALLS.get());
        }finally{G3a2ControlledTransport.scenario=null;}
    }
    @Test void manualThresholdsAndSubmittedSnapshotArePreserved()throws Exception{
        var e=new Session(enterprise);var t=new Session(staff);var d=e.request("POST","/enterprise/demands",controlInput(),org,id(),201);String demand=d.path("demandId").asString();var sent=e.request("POST","/enterprise/demands/submit-with-cooperation",Map.of("demandId",demand,"expectedDemandVersion",1),org,id(),200);var c=sent.path("cooperation");String coop=c.path("cooperationId").asString();
        var before=t.get("/school/cooperations/"+coop,school).path("demand").path("data");assertEquals(3,before.path("required").path("skills").get(0).path("minLevel").asInt());assertEquals(1.0,before.path("required").path("skills").get(0).path("minYearsPractice").asDouble());assertEquals(0.5,before.path("preferred").get(0).path("minYearsPractice").asDouble());
        var returned=t.request("PATCH","/school/cooperations/"+coop+"/decision",new vn.utbridora.auth.modules.cooperation.application.CooperationService.Decision(c.path("version").asLong(),"REQUEST_INFO","ADDITIONAL_INFO_REQUIRED","G3A2L",List.of("description")),school,id(),200);
        var working=e.get("/enterprise/demands?termId="+term,org).path("content").get(0);var next=controlInput();var changed=new DemandInput(next.schoolOrgId(),next.termId(),"Bản làm việc đã chỉnh",next.quantity(),"Mô tả mới của bản làm việc",next.location(),next.benefits(),next.deadline(),new RequiredCriteria(next.required().majorCodes(),next.required().skills(),new DateRange(LocalDate.parse("2027-01-13"),LocalDate.parse("2027-04-02"))),next.preferred(),next.academicCatalogVersion(),next.taxonomyVersion());
        e.request("PATCH","/enterprise/demands/"+demand,Map.of("expectedVersion",working.path("version").asLong(),"data",changed),org,id(),200);
        assertEquals("2027-01-13",e.get("/enterprise/cooperations/"+coop,org).path("demand").path("data").path("required").path("dateRange").path("startDate").asString());assertEquals(before,t.get("/school/cooperations/"+coop,school).path("demand").path("data"),"School retains last SUBMIT snapshot while enterprise edits");
        assertTrue(e.get("/enterprise/cooperations/"+coop+"/next-steps?version="+returned.path("version").asLong(),org).path("summary").asString().contains("bổ sung"));
    }
    Map<String,Integer> businessCounts(){var result=new TreeMap<String,Integer>();for(String table:List.of("demands","demand_revisions","cooperations","cooperation_history","screening_plans","screening_plan_rounds","screening_events","operation_records"))result.put(table,jdbc.queryForObject("SELECT COUNT(*) FROM "+table,Integer.class));return result;}
    @Test void currentScopeParentGrantAndTermAreRecheckedWithoutAiOrBusinessWrites()throws Exception{
        String root=rootMandate();var e=new Session(enterprise);var t=new Session(staff);var d=e.request("POST","/enterprise/demands",controlInput(),org,id(),201);String demand=d.path("demandId").asString();var sent=e.request("POST","/enterprise/demands/submit-with-cooperation",Map.of("demandId",demand,"expectedDemandVersion",1),org,id(),200);String coop=sent.path("cooperation").path("cooperationId").asString();var approved=t.request("PATCH","/school/cooperations/"+coop+"/decision",new vn.utbridora.auth.modules.cooperation.application.CooperationService.Decision(sent.path("cooperation").path("version").asLong(),"APPROVE",null,"G3A2L",List.of()),school,id(),200);long version=approved.path("version").asLong();
        Instant now=Instant.now().truncatedTo(java.time.temporal.ChronoUnit.SECONDS);var plan=e.request("POST","/screening/plans",new vn.utbridora.auth.screening.ScreeningInputs.Plan(UUID.fromString(coop),"INTERVIEW",now.plusSeconds(3600),now.plusSeconds(10800),null,List.of("Tiêu chí công khai mô phỏng"),now.plusSeconds(7200),now.plusSeconds(9000)),org,id(),201);String planId=plan.path("id").asString();var delegate=user(Role.ENTERPRISE,org);
        e.request("POST","/screening/plans/"+planId+"/assignments",new vn.utbridora.auth.screening.ScreeningInputs.Assignment(UUID.fromString(delegate.id),List.of("MANAGE"),now.minusSeconds(60),now.plusSeconds(7200),"SYNTHETIC"),org,id(),201);var hr=new Session(delegate);
        int calls=PROVIDER_CALLS.get();var counts=businessCounts();String path="/enterprise/cooperations/"+coop+"/next-steps?version="+version,query="/screening/next-actions?cooperationId="+coop+"&planId="+planId;
        var a=e.get(path,org).path("actions").get(0);assertEquals(planId,a.path("targetId").asString());assertTrue(a.path("href").asString().contains("planId="+planId));var advice=hr.get(query,org);String key=advice.path("actions").get(0).path("key").asString();assertTrue(advice.path("actions").get(0).path("allowed").asBoolean());
        hr.get("/screening/next-actions/resolve?cooperationId="+coop+"&planId="+planId+"&key="+URLEncoder.encode(key,java.nio.charset.StandardCharsets.UTF_8)+"&version="+advice.path("version").asString(),org);
        e.request("GET",path,null,school,null,404);t.request("GET",path,null,org,null,403);e.request("GET","/enterprise/demands/"+id()+"/next-steps?version=1",null,org,null,404);e.request("GET",path.replace("version="+version,"version="+(version-1)),null,org,null,409);assertEquals(counts,businessCounts());assertEquals(calls,PROVIDER_CALLS.get());
        jdbc.update("UPDATE terms SET end_date='2026-12-20' WHERE id=?",term);assertTrue(e.get(path,org).path("actions").isEmpty());assertFalse(hr.get(query,org).path("actions").get(0).path("allowed").asBoolean());jdbc.update("UPDATE terms SET end_date='2027-04-07' WHERE id=?",term);
        jdbc.update("UPDATE organization_mandates SET state='REVOKED',version=version+1 WHERE id=?",root);assertTrue(e.get(path,org).path("actions").isEmpty());hr.request("GET",query,null,org,null,404);assertEquals(counts,businessCounts());assertEquals(calls,PROVIDER_CALLS.get());
        jdbc.update("UPDATE memberships SET active=false WHERE user_id=? AND organization_id=?",enterprise.id,org);e.request("GET",path,null,org,null,403);assertEquals(counts,businessCounts());assertEquals(calls,PROVIDER_CALLS.get());
    }
    @Test void isolatedFullFlywayHttpPreviewSaveSubmitApproveRoundtrip()throws Exception{
        assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM flyway_schema_history WHERE success=false",Integer.class));
        var e=new Session(enterprise);var t=new Session(staff);int before=jdbc.queryForObject("SELECT COUNT(*) FROM demands",Integer.class);
        var draft=e.request("POST","/enterprise/demands/ai-draft",Map.of("scope",scope(),"description",D01),org,null,200);
        assertEquals(2,draft.path("required").size());assertEquals(2,draft.path("preferred").size());assertEquals(2,draft.path("majorCodes").size());
        e.request("POST","/enterprise/demands/ai-draft/validate-context",Map.of("scope",scope(),"contextVersion",draft.path("contextVersion").asString()),org,null,200);
        assertEquals(before,jdbc.queryForObject("SELECT COUNT(*) FROM demands",Integer.class),"Preview/context check cannot save");
        String key=id();var payload=input(draft);var d=e.request("POST","/enterprise/demands",payload,org,key,201);String demand=d.path("demandId").asString();datesAndThresholds(d);
        assertEquals(d,e.request("POST","/enterprise/demands",payload,org,key,201));assertEquals(before+1,jdbc.queryForObject("SELECT COUNT(*) FROM demands",Integer.class));
        assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM demand_revisions WHERE demand_id=?",Integer.class,demand));
        var list=e.get("/enterprise/demands?termId="+term,org);var listed=new ArrayList<JsonNode>();list.path("content").forEach(listed::add);datesAndThresholds(listed.stream().filter(n->n.path("demandId").asString().equals(demand)).findFirst().orElseThrow());
        String saved=jdbc.queryForObject("SELECT data_json FROM demands WHERE id=?",String.class,demand);assertEquals(JSON.readTree(JSON.writeValueAsString(payload)),JSON.readTree(saved));
        String submitKey=id();var command=Map.of("demandId",demand,"expectedDemandVersion",1);var submitted=e.request("POST","/enterprise/demands/submit-with-cooperation",command,org,submitKey,200);
        assertEquals(submitted,e.request("POST","/enterprise/demands/submit-with-cooperation",command,org,submitKey,200));
        var c=submitted.path("cooperation");String coop=c.path("cooperationId").asString();long version=c.path("version").asLong();
        var ed=e.get("/enterprise/cooperations/"+coop,org);var sd=t.get("/school/cooperations/"+coop,school);datesAndThresholds(ed.path("demand"));datesAndThresholds(sd.path("demand"));
        int ai=PROVIDER_CALLS.get();String original=jdbc.queryForObject("SELECT data_json FROM demands WHERE id=?",String.class,demand);
        var en=e.get("/enterprise/cooperations/"+coop+"/next-steps?version="+version,org);assertTrue(en.path("summary").asString().contains("chờ"));assertTrue(en.path("actions").isEmpty());
        var sn=t.get("/school/cooperations/"+coop+"/next-steps?version="+version,school);assertEquals("REVIEW_COOPERATION",sn.path("actions").get(0).path("code").asString());assertEquals(ai,PROVIDER_CALLS.get());assertEquals(original,jdbc.queryForObject("SELECT data_json FROM demands WHERE id=?",String.class,demand));
        var decision=new vn.utbridora.auth.modules.cooperation.application.CooperationService.Decision(version,"APPROVE",null,"G3A2L",List.of());
        e.request("PATCH","/school/cooperations/"+coop+"/decision",decision,school,id(),404);
        var approved=t.request("PATCH","/school/cooperations/"+coop+"/decision",decision,school,id(),200);assertEquals("APPROVED",approved.path("state").asString());
        datesAndThresholds(e.get("/enterprise/cooperations/"+coop,org).path("demand"));datesAndThresholds(t.get("/school/cooperations/"+coop,school).path("demand"));
        e.request("GET","/enterprise/cooperations/"+coop+"/next-steps?version="+version,null,org,null,409);
        jdbc.update("UPDATE school_delegations SET active=false WHERE id=?",delegation);t.request("GET","/school/cooperations/"+coop+"/next-steps?version="+approved.path("version").asLong(),null,school,null,404);
    }
    @Test @EnabledIfSystemProperty(named="g3a2l.live.enabled",matches="true")
    void controlledLiveD01()throws Exception{
        var log=(ch.qos.logback.classic.Logger)LoggerFactory.getLogger(DemandDraftService.class);
        var capture=new ch.qos.logback.core.read.ListAppender<ch.qos.logback.classic.spi.ILoggingEvent>();capture.start();log.addAppender(capture);
        try{
            var e=new Session(enterprise);int before=jdbc.queryForObject("SELECT COUNT(*) FROM demands",Integer.class);
            G3a2ControlledTransport.scenario="D01";
            var draft=e.request("POST","/enterprise/demands/ai-draft",Map.of("scope",scope(),"description",D01),org,null,200);
            String reason=capture.list.stream().map(ch.qos.logback.classic.spi.ILoggingEvent::getFormattedMessage)
                .filter(s->s.matches("AI feature=DEMAND_DRAFT validationReason=(SCHEMA_INVALID|GROUNDING_FAILED|PHRASING_INVALID)"))
                .reduce((a,b)->b).map(s->s.substring(s.indexOf("validationReason=")+17)).orElse(null);
            controlled.complete(draft.path("mode").asString(),draft.path("status").asString(),reason);
            assertEquals(before,jdbc.queryForObject("SELECT COUNT(*) FROM demands",Integer.class),"Real preview may not save");
            assertEquals("2027-01-11",draft.path("fields").path("startDate").asString());assertEquals(2,draft.path("majorCodes").size());
            assertEquals(2,draft.path("required").size());assertEquals(2,draft.path("preferred").size());
            assertEquals("gemini",draft.path("mode").asString(),"Current provider output must be accepted; fallback remains evidence of PARTIAL, not Gemini PASS");
        }finally{G3a2ControlledTransport.scenario=null;log.detachAppender(capture);capture.stop();}
    }
}
