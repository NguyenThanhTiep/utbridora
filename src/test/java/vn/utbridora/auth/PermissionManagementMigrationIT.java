package vn.utbridora.auth;

import java.util.*;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.containers.MySQLContainer;
import static org.junit.jupiter.api.Assertions.*;

/** V63 remains authoritative: V64 only adds a governed decision action, never replays a decision. */
class PermissionManagementMigrationIT {
    @Test void upgrade63To64PreservesAuthorityPendingDecisionsAndAllInstalledChecksums() {
        try(var mysql=new MySQLContainer<>("mysql:8.4")) {
            mysql.start();var source=new DriverManagerDataSource(mysql.getJdbcUrl(),mysql.getUsername(),mysql.getPassword());
            var jdbc=new JdbcTemplate(source);
            Flyway.configure().dataSource(source).target("63").load().migrate();
            String user=id(),maker=id(),checker=id(),org=id(),application=id(),mandate=id(),decision=id();
            for(String who:List.of(user,maker,checker))jdbc.update("INSERT INTO users(id,email,password_hash,display_name,status,security_version,created_at,updated_at) VALUES(?,?,'not-a-login-hash','Synthetic migration sentinel','ACTIVE',9,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))",who,who+"@synthetic.test");
            jdbc.update("INSERT INTO organizations(id,name,type,status,data_mode,created_at) VALUES(?,'Synthetic migration organization','ENTERPRISE','VERIFIED','DEMO',UTC_TIMESTAMP(6))",org);
            jdbc.update("INSERT INTO memberships(id,user_id,organization_id,role,active,created_at,updated_at) VALUES(?,?,?,'ENTERPRISE',true,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))",id(),user,org);
            jdbc.update("INSERT INTO org_verification_policies VALUES('SYNTHETIC-V63','DEMO','{}',REPEAT('a',64),UTC_TIMESTAMP(6))");
            jdbc.update("INSERT INTO organization_applications(id,owner_user_id,purpose,organization_type,target_organization_id,state,version,submission_no,identity_fingerprint,data_json,policy_version,missing_fields_json,created_at,updated_at) VALUES(?,?,'NEW_ORGANIZATION','ENTERPRISE',?,'APPROVED',4,1,REPEAT('b',64),'{}','SYNTHETIC-V63','[]',UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))",application,user,org);
            jdbc.update("INSERT INTO org_application_submissions(application_id,submission_no,application_version,snapshot_json,snapshot_sha256,submitted_by,submitted_at) VALUES(?,1,3,'{}',REPEAT('c',64),?,UTC_TIMESTAMP(6))",application,user);
            jdbc.update("INSERT INTO organization_mandates(id,organization_id,subject_user_id,kind,state,version,source_application_id,source_submission_no,granted_by,decision_ref,valid_from,valid_until,permission_ceiling_json,profile_field_ceiling_json) VALUES(?,?,?,'ENTERPRISE_PRIMARY','ACTIVE',7,?,1,?,'SYNTHETIC-EXISTING',UTC_TIMESTAMP(6),DATE_ADD(UTC_TIMESTAMP(6),INTERVAL 90 DAY),'[\"partner:profile:manage\"]','[]')",mandate,org,user,application,maker);
            jdbc.update("INSERT INTO org_application_history(id,application_id,application_version,submission_no,actor_id,action,from_state,to_state,decision_ref,occurred_at) VALUES(?,?,4,1,?,'ORG_APPLICATION_DECIDED','SUBMITTED','APPROVED','SYNTHETIC-EXISTING',UTC_TIMESTAMP(6))",id(),application,maker);
            jdbc.update("INSERT INTO audit_logs(id,actor_id,action,resource_type,resource_id,result,created_at,metadata_json) VALUES(?,?,'ORG_MANDATE_GRANTED','organization_lifecycle',?,'SUCCESS',UTC_TIMESTAMP(6),'{\"version\":7}')",id(),maker,mandate);
            insertDecision(jdbc,decision,"ADD_MANDATE_PERMISSIONS",mandate,maker,null);
            var protectedTables=List.of("users","memberships","organizations","organization_applications","org_application_submissions","org_application_history","organization_mandates","network_sensitive_decisions","audit_logs","role_permissions");
            var before=snapshot(jdbc,protectedTables);
            var checksums=checksums(jdbc,protectedTables);
            var installed=jdbc.queryForList("SELECT * FROM flyway_schema_history ORDER BY installed_rank");
            assertThrows(org.springframework.dao.DataAccessException.class,()->insertDecision(jdbc,id(),"AMEND_MANDATE_PERMISSIONS",mandate,maker,null));
            var latest=Flyway.configure().dataSource(source).target("64").load();assertEquals(1,latest.migrate().migrationsExecuted);latest.validate();
            assertEquals("64",latest.info().current().getVersion().getVersion());
            assertEquals(before,snapshot(jdbc,protectedTables));assertEquals(checksums,checksums(jdbc,protectedTables));
            assertEquals(installed,jdbc.queryForList("SELECT * FROM flyway_schema_history WHERE installed_rank<=? ORDER BY installed_rank",installed.size()));
            assertEquals("PROPOSED",jdbc.queryForObject("SELECT state FROM network_sensitive_decisions WHERE id=?",String.class,decision));
            assertEquals(7,jdbc.queryForObject("SELECT version FROM organization_mandates WHERE id=?",Integer.class,mandate));
            insertDecision(jdbc,id(),"AMEND_MANDATE_PERMISSIONS",mandate,maker,checker);
            assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM network_sensitive_decisions WHERE action='AMEND_MANDATE_PERMISSIONS'",Integer.class));
            assertThrows(org.springframework.dao.DataAccessException.class,()->jdbc.update("UPDATE network_sensitive_decisions SET mandate_id=NULL,organization_id=? WHERE action='AMEND_MANDATE_PERMISSIONS'",org));
            assertEquals(0,latest.migrate().migrationsExecuted);assertEquals(0,latest.migrate().migrationsExecuted);
        }
    }
    private static void insertDecision(JdbcTemplate jdbc,String id,String action,String mandate,String maker,String checker) {
        jdbc.update("INSERT INTO network_sensitive_decisions(id,action,mandate_id,plan_json,snapshot_json,snapshot_sha256,maker_user_id,checker_user_id,reason,evidence_json,created_at,expires_at) VALUES(?,?,?,'{}','{}',REPEAT('d',64),?,?,'Synthetic preserved proposal','[]',UTC_TIMESTAMP(6),DATE_ADD(UTC_TIMESTAMP(6),INTERVAL 1 DAY))",id,action,mandate,maker,checker);
    }
    private static Map<String,List<Map<String,Object>>> snapshot(JdbcTemplate jdbc,List<String> tables) {
        var out=new TreeMap<String,List<Map<String,Object>>>();
        for(String table:tables)out.put(table,jdbc.queryForList("SELECT * FROM "+table+" ORDER BY "+(table.equals("role_permissions")?"role,permission_code":table.equals("org_application_submissions")?"application_id,submission_no":"id")));
        return out;
    }
    private static Map<String,Object> checksums(JdbcTemplate jdbc,List<String> tables) {
        var out=new TreeMap<String,Object>();for(String table:tables)out.put(table,jdbc.queryForMap("CHECKSUM TABLE "+table).get("Checksum"));return out;
    }
    private static String id(){return UUID.randomUUID().toString();}
}
