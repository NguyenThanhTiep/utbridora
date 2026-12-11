package vn.utbridora.auth;

import java.net.*;
import java.net.http.*;
import java.time.*;
import java.util.*;
import org.junit.jupiter.api.*;
import static org.junit.jupiter.api.Assertions.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.*;
import org.testcontainers.containers.MySQLContainer;
import vn.utbridora.auth.authorization.*;
import vn.utbridora.auth.user.*;
import static vn.utbridora.auth.operations.WorkflowValues.JSON;

/** Real authenticated HTTP + MySQL. No shared demo database, SMTP, permission bypass or provider. */
@SpringBootTest(webEnvironment=SpringBootTest.WebEnvironment.RANDOM_PORT,properties={
    "app.demo.local.enabled=true","DEMO_PASSWORD=Synthetic-hub-user-password-123",
    "app.bootstrap.admin.email=admin@example.test","app.bootstrap.admin.password=Synthetic-hub-admin-password-456",
    "app.t5.placement-delivery.enabled=false","app.screening.enabled=true","app.freelance.enabled=true"})
@ActiveProfiles("local")
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class PermissionManagementIT {
    static final MySQLContainer<?> MYSQL=new MySQLContainer<>("mysql:8.4").withDatabaseName("utbridora");
    static {MYSQL.start();}
    @DynamicPropertySource static void database(DynamicPropertyRegistry r){r.add("spring.datasource.url",MYSQL::getJdbcUrl);r.add("spring.datasource.username",MYSQL::getUsername);r.add("spring.datasource.password",MYSQL::getPassword);}
    @Autowired JdbcTemplate jdbc;@Autowired AuthorizationPolicy core;@Autowired UserRepository users;@Autowired MembershipService memberships;
    @Autowired org.springframework.security.crypto.password.PasswordEncoder passwords;
    @org.springframework.boot.test.web.server.LocalServerPort int port;
    static String id(int n){return "00000000-0000-4000-8000-"+String.format("%012d",n);}
    record Session(HttpClient client,String header,String token){}
    record Reply(int status,tools.jackson.databind.JsonNode body,HttpHeaders headers){}
    String url(String path){return "http://localhost:"+port+"/api/v1"+path;}
    Session login(String email)throws Exception{
        var client=HttpClient.newBuilder().cookieHandler(new CookieManager(null,CookiePolicy.ACCEPT_ALL)).build();
        var csrf=JSON.readTree(client.send(HttpRequest.newBuilder(URI.create(url("/auth/csrf"))).GET().build(),HttpResponse.BodyHandlers.ofString()).body());
        String pw=email.equals("admin@example.test")?"Synthetic-hub-admin-password-456":"Synthetic-hub-user-password-123";
        var reply=client.send(HttpRequest.newBuilder(URI.create(url("/auth/login"))).header("Content-Type","application/json").header(csrf.get("headerName").asString(),csrf.get("token").asString()).POST(HttpRequest.BodyPublishers.ofString(JSON.writeValueAsString(Map.of("email",email,"password",pw)))).build(),HttpResponse.BodyHandlers.ofString());
        assertEquals(200,reply.statusCode());csrf=JSON.readTree(client.send(HttpRequest.newBuilder(URI.create(url("/auth/csrf"))).GET().build(),HttpResponse.BodyHandlers.ofString()).body());
        return new Session(client,csrf.get("headerName").asString(),csrf.get("token").asString());
    }
    Reply call(Session s,String method,String path,Object body,String key)throws Exception{
        var b=HttpRequest.newBuilder(URI.create(url(path))).header("Content-Type","application/json");
        if(!method.equals("GET"))b.header(s.header(),s.token());if(key!=null)b.header("Idempotency-Key",key);
        var r=s.client().send(b.method(method,body==null?HttpRequest.BodyPublishers.noBody():HttpRequest.BodyPublishers.ofString(JSON.writeValueAsString(body))).build(),HttpResponse.BodyHandlers.ofString());
        return new Reply(r.statusCode(),r.body().isBlank()?null:JSON.readTree(r.body()),r.headers());
    }
    Reply get(Session s,String path)throws Exception{return call(s,"GET",path,null,null);}
    Map<String,Object> grant(String user,List<String> codes,String ref,boolean root){
        var body=new LinkedHashMap<String,Object>();body.put("userId",user);body.put("permissionCodes",codes);body.put("profileReadFields",List.of());body.put("validFrom",Instant.now().minusSeconds(30).toString());body.put("validUntil",Instant.now().plusSeconds(root?7200:3600).toString());body.put("decisionRef",ref);
        if(root){body.put("schoolOrgId",id(11));body.put("termId",id(21));}return body;
    }
    @AfterEach void clear(){SecurityContextHolder.clearContext();}
    @Test @Order(2) @org.junit.jupiter.api.condition.EnabledIfSystemProperty(named="permission.management.browser",matches="true")
    void desktopBrowserUsesRealScopedGrantAmendAndRevokeApis()throws Exception {
        String adminId=jdbc.queryForObject("SELECT id FROM users WHERE email='admin@example.test'",String.class);
        SecurityContextHolder.getContext().setAuthentication(core.currentSubject(adminId).orElseThrow());
        var target=new UserAccount();target.id=id(702);target.email="hub-browser-candidate@example.test";target.displayName="Người nhận phân công trình duyệt";target.passwordHash=passwords.encode("Synthetic-hub-user-password-123");target.status=AccountStatus.ACTIVE;users.saveAndFlush(target);memberships.grant(adminId,target.id,Role.SCHOOL_STAFF,id(11));
        jdbc.update("INSERT INTO terms(id,school_org_id,term_code,start_date,end_date,status,version,created_at,updated_at) VALUES(?,?,'HUB-BROWSER-TERM','2020-01-01','2099-01-01','ACTIVE',1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))",id(703),id(11));
        var root=grant(id(2),List.of("school:delegation:manage","cooperation:school:review","placement:school:write"),"DEMO-HUB-BROWSER-ROOT",true);root.put("termId",id(703));
        var issued=call(login("admin@example.test"),"POST","/admin/school-delegations",root,UUID.randomUUID().toString());assertEquals(201,issued.status(),issued.body().toString());
        var child=call(login("school@example.test"),"POST","/school/terms/"+id(703)+"/delegations",grant(target.id,List.of("cooperation:school:review"),"HUB-BROWSER-CHILD",false),UUID.randomUUID().toString());assertEquals(201,child.status(),child.body().toString());String assignment=child.body().get("id").asString();
        var oldRecipient=login(target.email);long before=jdbc.queryForObject("SELECT security_version FROM users WHERE id=?",Long.class,target.id);
        var config=new LinkedHashMap<String,String>();config.put("password","Synthetic-hub-user-password-123");config.put("actorEmail","school@example.test");config.put("targetEmail",target.email);config.put("targetName",target.displayName);config.put("assignmentId",assignment);config.put("organizationName",jdbc.queryForObject("SELECT name FROM organizations WHERE id=?",String.class,id(11)));config.put("grantorName",jdbc.queryForObject("SELECT display_name FROM users WHERE id=?",String.class,id(2)));
        runPermissionBrowser(config,"amend");
        assertEquals(2,jdbc.queryForObject("SELECT version FROM school_delegations WHERE id=?",Integer.class,assignment));assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM audit_logs WHERE action='CAPABILITY_AMENDED' AND resource_id=?",Integer.class,assignment));assertEquals(before+1,jdbc.queryForObject("SELECT security_version FROM users WHERE id=?",Long.class,target.id));assertEquals(401,get(oldRecipient,"/permission-management/overview").status());
        assertEquals(Set.of("cooperation:school:review","placement:school:write"),new HashSet<>(jdbc.queryForList("SELECT permission_code FROM school_delegation_permissions WHERE assignment_id=?",String.class,assignment)));
        var freshRecipient=login(target.email);runPermissionBrowser(config,"revoke");
        assertEquals(3,jdbc.queryForObject("SELECT version FROM school_delegations WHERE id=?",Integer.class,assignment));assertFalse(jdbc.queryForObject("SELECT active FROM school_delegations WHERE id=?",Boolean.class,assignment));assertEquals(401,get(freshRecipient,"/permission-management/overview").status());
        assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM audit_logs WHERE action='CAPABILITY_REVOKED' AND resource_id=?",Integer.class,assignment));
        var history=get(login("school@example.test"),"/permission-management/history?kind=SCHOOL_DELEGATION&id="+assignment);assertEquals(3,history.body().get("totalElements").asInt());
    }
    private void runPermissionBrowser(Map<String,String> config,String phase)throws Exception {
        java.nio.file.Path artifacts=java.nio.file.Path.of("target","permission-management-live").toAbsolutePath();java.nio.file.Files.createDirectories(artifacts);
        boolean windows=System.getProperty("os.name").toLowerCase(Locale.ROOT).contains("win");
        var builder=windows?new ProcessBuilder("cmd.exe","/c","npm.cmd run test:e2e -- permission-management-live.spec.ts"):new ProcessBuilder("npm","run","test:e2e","--","permission-management-live.spec.ts");
        builder.directory(new java.io.File("web-demo"));var env=builder.environment();env.put("API_PROXY_TARGET","http://localhost:"+port);env.put("E2E_PORT","5192");env.put("E2E_PERMISSION_MANAGEMENT",JSON.writeValueAsString(config));env.put("E2E_PERMISSION_PHASE",phase);env.put("PERMISSION_LIVE_ARTIFACTS",artifacts.toString());env.put("E2E_REPORT_FILE","../target/permission-management-live-"+phase+".xml");
        builder.redirectErrorStream(true).redirectOutput(artifacts.resolve(phase+"-browser.log").toFile());var process=builder.start();
        if(!process.waitFor(180,java.util.concurrent.TimeUnit.SECONDS)){process.descendants().forEach(ProcessHandle::destroyForcibly);process.destroyForcibly();fail("Permission browser timeout; inspect target/permission-management-live");}
        assertEquals(0,process.exitValue(),"See target/permission-management-live/"+phase+"-browser.log");
    }
    @Test @Order(1) void scopedHubFindAmendHistoryRevokeAndSessionInvalidation()throws Exception{
        var anon=HttpClient.newHttpClient().send(HttpRequest.newBuilder(URI.create(url("/permission-management/overview"))).GET().build(),HttpResponse.BodyHandlers.ofString());assertEquals(401,anon.statusCode());
        String adminId=jdbc.queryForObject("SELECT id FROM users WHERE email='admin@example.test'",String.class);
        SecurityContextHolder.getContext().setAuthentication(core.currentSubject(adminId).orElseThrow());
        var target=new UserAccount();target.id=id(701);target.email="hub-candidate@example.test";target.displayName="Người nhận phân công thử";target.passwordHash=passwords.encode("Synthetic-hub-user-password-123");target.status=AccountStatus.ACTIVE;users.saveAndFlush(target);memberships.grant(adminId,target.id,Role.SCHOOL_STAFF,id(11));
        var admin=login("admin@example.test");var schoolBefore=login("school@example.test");var targetBefore=login(target.email);
        var initial=get(schoolBefore,"/permission-management/grants?view=issued&kind=SCHOOL_DELEGATION&search=hub-candidate");assertEquals(200,initial.status(),initial.body().toString());assertEquals(0,initial.body().get("totalElements").asInt());
        var root=call(admin,"POST","/admin/school-delegations",grant(id(2),List.of("school:delegation:manage","cooperation:school:review"),"DEMO-HUB-ROOT",true),UUID.randomUUID().toString());assertEquals(201,root.status(),root.body().toString());
        assertEquals(401,get(schoolBefore,"/permission-management/overview").status());var school=login("school@example.test");
        var child=call(school,"POST","/school/terms/"+id(21)+"/delegations",grant(target.id,List.of("cooperation:school:review"),"HUB-CHILD",false),UUID.randomUUID().toString());assertEquals(201,child.status(),child.body().toString());String assignment=child.body().get("id").asString();
        assertEquals(401,get(targetBefore,"/permission-management/overview").status());var recipient=login(target.email);
        var found=get(school,"/permission-management/grants?view=issued&kind=SCHOOL_DELEGATION&search=hub-candidate&state=effective");assertEquals(200,found.status(),found.body().toString());assertEquals(1,found.body().get("totalElements").asInt());
        var row=found.body().get("content").get(0);assertEquals(target.email,row.get("email").asString());assertEquals(target.displayName,row.get("displayName").asString());assertTrue(row.get("canAmend").asBoolean());assertTrue(row.get("canRevoke").asBoolean());assertTrue(found.headers().firstValue("Cache-Control").orElse("").contains("no-store"));
        var own=get(recipient,"/permission-management/grants?view=received&kind=SCHOOL_DELEGATION");assertEquals(1,own.body().get("totalElements").asInt());assertFalse(own.body().get("content").get(0).get("canAmend").asBoolean());
        assertEquals(0,get(recipient,"/permission-management/grants?view=issued&search=school").body().get("totalElements").asInt());
        assertEquals(404,get(admin,"/permission-management/history?kind=SCHOOL_DELEGATION&id="+assignment).status());
        assertEquals(400,get(school,"/permission-management/grants?view=issued&size=101").status());assertEquals(400,get(school,"/permission-management/grants?view=all-users").status());assertEquals(400,get(school,"/permission-management/help?area=unknown").status());
        assertEquals(400,get(school,"/permission-management/overview?userId="+target.id).status());assertEquals(400,get(school,"/permission-management/grants?view=received&view=issued").status());
        var help=get(recipient,"/permission-management/help?area=screening");assertEquals(200,help.status());assertTrue(help.body().get("steps").size()>1);
        var values=JSON.readValue(row.get("amendment").get("values").toString(),LinkedHashMap.class);values.put("reasonCode","TASK_SCOPE_UPDATED");values.put("decisionRef","HUB-AMEND");values.put("validUntil",Instant.now().plusSeconds(1800).toString());
        var changed=call(school,"PUT","/school/delegations/"+assignment,values,UUID.randomUUID().toString());assertEquals(200,changed.status(),changed.body().toString());assertEquals(2,changed.body().get("version").asInt());assertEquals(401,get(recipient,"/permission-management/overview").status());
        var history=get(school,"/permission-management/history?kind=SCHOOL_DELEGATION&id="+assignment);assertEquals(200,history.status(),history.body().toString());assertEquals(2,history.body().get("totalElements").asInt());assertTrue(history.body().toString().contains("CAPABILITY_AMENDED"));assertFalse(history.body().toString().contains("metadataJson"));
        var stale=call(school,"PUT","/school/delegations/"+assignment,values,UUID.randomUUID().toString());assertEquals(409,stale.status());
        var revoked=call(school,"DELETE","/school/delegations/"+assignment,Map.of("expectedVersion",2,"reasonCode","TASK_ENDED"),UUID.randomUUID().toString());assertEquals(200,revoked.status(),revoked.body().toString());
        assertEquals(0,get(school,"/permission-management/grants?view=issued&kind=SCHOOL_DELEGATION&search=hub-candidate&state=effective").body().get("totalElements").asInt());assertEquals(1,get(school,"/permission-management/grants?view=issued&kind=SCHOOL_DELEGATION&search=hub-candidate&state=inactive").body().get("totalElements").asInt());
        var fresh=login(target.email);var finalOwn=get(fresh,"/permission-management/grants?view=received&kind=SCHOOL_DELEGATION");assertFalse(finalOwn.body().get("content").get(0).get("effective").asBoolean());
    }
}
