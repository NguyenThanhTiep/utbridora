package vn.utbridora.auth.bootstrap;

import java.nio.file.*;import java.util.*;
import javax.sql.DataSource;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.*;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.support.TransactionTemplate;
import org.testcontainers.containers.*;
import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.authorization.AuthorizationPolicy;
import vn.utbridora.auth.organization.MembershipRepository;
import vn.utbridora.auth.partner.*;
import vn.utbridora.auth.support.ClamdFixture;
import vn.utbridora.auth.user.UserRepository;

@SpringBootTest(webEnvironment=SpringBootTest.WebEnvironment.RANDOM_PORT,properties={
 // The importer runs at V49 before the test migrates to the schema used by current entity mappings.
 "spring.flyway.target=49","spring.jpa.hibernate.ddl-auto=none",
 "spring.config.import=optional:classpath:no-private-env.properties","app.bootstrap.admin.email=","app.bootstrap.admin.password=",
 "app.partner-directory.enabled=true","app.partner-network.enabled=true","app.partner-network.worker-enabled=false","app.partner-network.activity-enabled=true",
 "app.onboarding.mail.worker-enabled=false","app.onboarding.check-worker-enabled=false","app.onboarding.import-worker-enabled=false","app.onboarding.activation-events-enabled=false","app.files.scan.enabled=false",
 "app.cooperation.tax-verification.mode=mock","app.cooperation.tax-verification.automatic.enabled=false",
 "logging.level.root=INFO","logging.level.org.springframework.jdbc=INFO","logging.level.org.springframework.boot=INFO"})
class PartnerDatasetDemoIT {
 static final MySQLContainer<?> MYSQL=new MySQLContainer<>("mysql:8.4").withDatabaseName("utbridora").withPassword(UUID.randomUUID().toString()).withUrlParam("rewriteBatchedStatements","true");
 static final GenericContainer<?> CLAMD=ClamdFixture.start();
 static final GenericContainer<?> MAIL=new GenericContainer<>("axllent/mailpit:latest").withExposedPorts(1025,8025);
 static final Path ROOT;
 static{try{ROOT=Files.createTempDirectory("partner-dataset-demo-it-");}catch(Exception e){throw new ExceptionInInitializerError(e);}MYSQL.start();MAIL.start();}
 @DynamicPropertySource static void properties(DynamicPropertyRegistry r){
  r.add("spring.datasource.url",MYSQL::getJdbcUrl);r.add("spring.datasource.username",MYSQL::getUsername);r.add("spring.datasource.password",MYSQL::getPassword);
  r.add("app.files.storage-root",ROOT::toString);r.add("app.files.scan.host",CLAMD::getHost);r.add("app.files.scan.port",()->CLAMD.getMappedPort(3310));
  r.add("spring.mail.host",MAIL::getHost);r.add("spring.mail.port",()->MAIL.getMappedPort(1025));
  r.add("app.onboarding.mail.key-id",()->"demo-it");r.add("app.onboarding.mail.keys",()->"{\"demo-it\":\""+Base64.getEncoder().encodeToString(new byte[32])+"\"}");
 }
 @Autowired JdbcTemplate jdbc;@Autowired DataSource ds;@Autowired TransactionTemplate tx;@Autowired PasswordEncoder encoder;
 @Autowired UserRepository users;@Autowired MembershipRepository memberships;@Autowired AuditService audit;
 @Autowired ConfigurableApplicationContext context;@Autowired AuthorizationPolicy authority;@Autowired PartnerProfiles profiles;@LocalServerPort int port;
 @Test void fullDatasetPreparesThroughCurrentServicesWithoutResetForgedMetricsOrDuplicateEffects()throws Exception{
  var importer=new SyntheticDatasetImporter(jdbc,tx,ds,encoder);
  var binding=new SyntheticDatasetImporter.EmailBinding("test","");String password="Synthetic-demo-test-password-20261130";
  assertEquals("NEW_DATASET_IMPORTED",importer.load(password,binding).status());
  assertEquals(49,jdbc.queryForObject("SELECT MAX(CAST(version AS UNSIGNED)) FROM flyway_schema_history",Integer.class));
  assertEquals(35,jdbc.queryForObject("SELECT COUNT(*) FROM organizations WHERE status='PENDING'",Integer.class));
  String preservedUser=jdbc.queryForObject("SELECT id FROM users ORDER BY id LIMIT 1",String.class);String passwordHash=jdbc.queryForObject("SELECT password_hash FROM users WHERE id=?",String.class,preservedUser);
  // Import remains tested at V49; current owner services require the current schema.
  Flyway.configure().dataSource(ds).load().migrate();
  new AdminBootstrap().createAdminIfConfigured(users,memberships,encoder,"admin@dataset-demo.example.test","Synthetic-admin-test-password-20261130",tx,jdbc,audit).run();
  jdbc.execute("CREATE TABLE partner_demo_scope(id INT PRIMARY KEY,scope_id VARCHAR(64),server_uuid VARCHAR(64),created_at DATETIME(6))");jdbc.update("INSERT INTO partner_demo_scope VALUES(1,?,@@server_uuid,UTC_TIMESTAMP(6))",PartnerDemoBootstrap.SCOPE);
  var demo=new PartnerDemoBootstrap();context.getAutowireCapableBeanFactory().autowireBean(demo);demo.expectedServer=jdbc.queryForObject("SELECT @@server_uuid",String.class);demo.adminEmail="admin@dataset-demo.example.test";demo.prepare();
  assertEquals(2000,jdbc.queryForObject("SELECT COUNT(*) FROM student_profiles",Integer.class));assertEquals(2081,jdbc.queryForObject("SELECT COUNT(*) FROM users",Integer.class));assertEquals(passwordHash,jdbc.queryForObject("SELECT password_hash FROM users WHERE id=?",String.class,preservedUser));
  assertEquals(25,jdbc.queryForObject("SELECT COUNT(*) FROM organizations WHERE status='VERIFIED' AND data_mode='DEMO'",Integer.class));assertEquals(10,jdbc.queryForObject("SELECT COUNT(*) FROM organizations WHERE status='PENDING'",Integer.class));
  assertEquals(25,jdbc.queryForObject("SELECT COUNT(*) FROM organization_mandates WHERE state='ACTIVE'",Integer.class));assertEquals(100,jdbc.queryForObject("SELECT COUNT(*) FROM files WHERE scan_status='CLEAN'",Integer.class));
  assertEquals(18,jdbc.queryForObject("SELECT COUNT(*) FROM partner_audience_release_entries WHERE audience='EMAIL_VERIFIED_DISCOVERY'",Integer.class));assertEquals(25,jdbc.queryForObject("SELECT COUNT(*) FROM partner_audience_release_entries WHERE audience='VERIFIED_PARTNER'",Integer.class));
  assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM partner_activity_artifacts",Integer.class));assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM enterprise_verifications",Integer.class));
  assertEquals(Set.of("PENDING","NEEDS_INFORMATION","ACCEPTED","DECLINED"),new HashSet<>(jdbc.queryForList("SELECT state FROM network_connections",String.class)));
  var summary=PartnerJson.stored(jdbc.queryForObject("SELECT payload FROM partner_demo_steps WHERE step_key='ALL_DONE'",String.class));String earlyEmail=summary.get("earlyViewerEmail").asString(),ownerEmail=summary.get("verifiedRepresentativeEmail").asString(),org=summary.get("verifiedOrganizationId").asString();
  var early=authority.currentSubject(jdbc.queryForObject("SELECT id FROM users WHERE email=?",String.class,earlyEmail)).orElseThrow();var owner=authority.currentSubject(jdbc.queryForObject("SELECT id FROM users WHERE email=?",String.class,ownerEmail)).orElseThrow();
  var limited=profiles.list(early,null,true,Map.of(),0,25);assertEquals(18,limited.get("totalElements"));assertFalse(PartnerJson.encode(limited).contains("\"contacts\""));assertEquals(25,profiles.list(owner,org,false,Map.of(),0,25).get("totalElements"));
  int audits=jdbc.queryForObject("SELECT COUNT(*) FROM audit_logs",Integer.class);demo.prepare();assertEquals(audits,jdbc.queryForObject("SELECT COUNT(*) FROM audit_logs",Integer.class));assertEquals("ALREADY_IMPORTED_NO_CHANGE",importer.load("Synthetic-demo-test-password-20261130",new SyntheticDatasetImporter.EmailBinding("test","")).status());
  var combined=Flyway.configure().dataSource(ds).locations("classpath:db/migration").load();
  combined.migrate();combined.validate();assertEquals("76",combined.info().current().getVersion().getVersion());
  assertEquals(3,jdbc.queryForObject("SELECT COUNT(*) FROM public_articles",Integer.class));
  long usersBefore=jdbc.queryForObject("SELECT COUNT(*) FROM users",Long.class);
  var upgradedReplay=importer.load(password,binding);
  assertEquals("ALREADY_IMPORTED_NO_CHANGE",upgradedReplay.status());
  assertEquals(0,upgradedReplay.rows());
  assertEquals(usersBefore,jdbc.queryForObject("SELECT COUNT(*) FROM users",Long.class));
  Files.writeString(Path.of("target/partner-dataset-demo-result.json"),PartnerJson.encode(PartnerJson.obj("status","ISOLATED_INTEGRATION_PASS_NOT_QA","students",2000,"users",2081,"verifiedDemo",25,"pending",10,"cleanFiles",100,"early",18,"full",25,"liveTaxCalls",0,"mailDelivered",false,"replayNoChange",true,"summary",PartnerJson.wire(summary))));
 }
}
