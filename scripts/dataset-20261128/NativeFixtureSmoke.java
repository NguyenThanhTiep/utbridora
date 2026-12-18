package vn.utbridora.auth.bootstrap;

import java.nio.file.*;
import java.util.*;
import org.flywaydb.core.Flyway;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.*;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.transaction.support.TransactionTemplate;
import static vn.utbridora.auth.operations.WorkflowValues.JSON;

/** Test harness hard-pinned to the owned native test port. No Docker or live credentials. */
public class NativeFixtureSmoke {
    static int checks=0;
    static void need(boolean value,String reason){checks++;if(!value)throw new AssertionError(reason);}
    public static void main(String[] args)throws Exception{
        var config=JSON.readTree(Files.readString(Path.of(args[0])));String url=config.get("url").asText();
        if(!url.startsWith("jdbc:mysql://127.0.0.1:19328/utbridora?"))throw new IllegalArgumentException("Owned native test target only");
        var control=new DriverManagerDataSource(url.replace("/utbridora?","/?"),config.get("username").asText(),config.get("password").asText());
        var admin=new JdbcTemplate(control);
        boolean exists=admin.queryForObject("SELECT COUNT(*) FROM information_schema.schemata WHERE schema_name='utbridora'",Integer.class)!=0;
        if(exists && (args.length!=3 || !args[2].equals("--resume-empty")))throw new IllegalStateException("Native test schema already exists; preserve prior evidence");
        if(!exists)admin.execute("CREATE DATABASE utbridora CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci");
        var ds=new DriverManagerDataSource(url,config.get("username").asText(),config.get("password").asText());var j=new JdbcTemplate(ds);
        if(exists)need(j.queryForObject("SELECT COUNT(*) FROM users",Long.class)==0 && j.queryForObject("SELECT COUNT(*) FROM organizations",Long.class)==0,"Only resume the empty owned test attempt");
        Flyway.configure().dataSource(ds).locations("classpath:db/migration").cleanDisabled(true).load().migrate();
        var loader=new SyntheticDatasetImporter(j,new TransactionTemplate(new DataSourceTransactionManager(ds)),ds,new BCryptPasswordEncoder());
        var binding=new SyntheticDatasetImporter.EmailBinding("test","");String password="Native-synthetic-fixture-test-20261128!";
        for(String table:j.queryForList("SELECT table_name FROM information_schema.tables WHERE table_schema=DATABASE()",String.class)){long n=j.queryForObject("SELECT COUNT(*) FROM `"+table+"`",Long.class);if(n>0)System.out.println("NATIVE_PREFLIGHT_TABLE "+table+" rows="+n);}
        j.execute("CREATE TABLE IF NOT EXISTS portable_demo_receipts (fixture_id VARCHAR(64) PRIMARY KEY,sha256 CHAR(64) NOT NULL,state VARCHAR(16) NOT NULL,created_at DATETIME(6) NOT NULL)");
        if(j.queryForObject("SELECT COUNT(*) FROM information_schema.triggers WHERE trigger_schema=DATABASE() AND trigger_name='reject_synthetic_receipt'",Integer.class)==0)
            j.execute("CREATE TRIGGER reject_synthetic_receipt BEFORE INSERT ON portable_demo_receipts FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Owned synthetic atomicity test'");
        boolean failed=false;try{loader.load(password,binding);}catch(RuntimeException expected){for(Throwable e=expected;e!=null;e=e.getCause())if(e.getMessage()!=null && e.getMessage().contains("Owned synthetic atomicity test"))failed=true;if(!failed)throw expected;}
        need(failed,"Late failure must reject");need(j.queryForObject("SELECT COUNT(*) FROM users",Long.class)==0,"Late failure rolls back users");
        need(j.queryForObject("SELECT COUNT(*) FROM internship_cases",Long.class)==0,"Late failure rolls back workflow");
        need(j.queryForObject("SELECT COUNT(*) FROM portable_demo_receipts",Long.class)==0,"No receipt after rollback");
        need(j.queryForObject("SELECT taxonomy_version FROM taxonomy_catalog_state WHERE id=1",Integer.class)==1,"Catalog upsert rolls back");
        j.execute("DROP TRIGGER reject_synthetic_receipt");
        var result=loader.load(password,binding);need(result.status().equals("NEW_DATASET_IMPORTED"),"Import result");
        var manifest=JSON.readTree(new org.springframework.core.io.ClassPathResource(SyntheticDatasetImporter.ROOT+"manifest.json").getContentAsByteArray());
        for(var field:manifest.get("tables").properties())need(j.queryForObject("SELECT COUNT(*) FROM `"+field.getKey()+"`",Long.class)==field.getValue().asLong(),"Count "+field.getKey());
        for(var t:List.of("one_time_tokens","activation_mail_outbox","SPRING_SESSION","files","enterprise_verifications","operation_records"))need(j.queryForObject("SELECT COUNT(*) FROM `"+t+"`",Long.class)==0,"No pending/private/verified data "+t);
        need(j.queryForObject("SELECT COUNT(*) FROM organizations WHERE status='VERIFIED'",Long.class)==0,"No fake verification");
        need(j.queryForObject("SELECT COUNT(*) FROM match_runs r WHERE (SELECT COUNT(*) FROM match_results v WHERE v.run_id=r.id AND v.overall_status='MATCH')<>80",Long.class)==0,"Real rule candidate counts");
        need(j.queryForObject("SELECT @@FOREIGN_KEY_CHECKS",Integer.class)==1,"FK stays enabled");
        need(j.queryForObject("SELECT COUNT(*) FROM users WHERE id LIKE 'd3142026-%'",Long.class)==0,"Legacy fixture absent");
        String id=j.queryForObject("SELECT id FROM users ORDER BY id LIMIT 1",String.class);
        need(new BCryptPasswordEncoder().matches(password,j.queryForObject("SELECT password_hash FROM users WHERE id=?",String.class,id)),"Runtime-generated password");
        j.update("UPDATE users SET display_name='Owned replay preservation check' WHERE id=?",id);
        need(loader.load(password,binding).status().equals("ALREADY_IMPORTED_NO_CHANGE"),"Replay no-op");
        need(j.queryForObject("SELECT display_name FROM users WHERE id=?",String.class,id).equals("Owned replay preservation check"),"Replay preserves edit");
        boolean bindingRejected=false;try{loader.load(password,new SyntheticDatasetImporter.EmailBinding("gmail","controlled-local-test@gmail.com"));}catch(IllegalStateException expected){bindingRejected=true;}
        need(bindingRejected,"Changing email binding cannot overwrite receipt");
        var proof=new LinkedHashMap<String,Object>();proof.put("status","NATIVE_MYSQL_FIXTURE_IMPORT_ROLLBACK_REPLAY_PASS");proof.put("checks",checks);proof.put("mysqlVersion",j.queryForObject("SELECT VERSION()",String.class));proof.put("rows",result.rows());proof.put("sharedDockerUsed",false);proof.put("existingDevDatabaseConnected",false);proof.put("modelCalls",0);proof.put("mailSent",0);proof.put("liveApiUiAcceptance",false);proof.put("taxVerification",false);
        Files.writeString(Path.of(args[1]),JSON.writeValueAsString(proof)+"\n",StandardOpenOption.CREATE_NEW);
        System.out.println("NATIVE_FIXTURE_SMOKE_PASS checks="+checks+" rows="+result.rows());
    }
}
