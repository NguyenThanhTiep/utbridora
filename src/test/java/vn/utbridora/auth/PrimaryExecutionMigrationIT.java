package vn.utbridora.auth;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.flywaydb.core.Flyway;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.containers.MySQLContainer;
import static org.junit.jupiter.api.Assertions.*;

class PrimaryExecutionMigrationIT {
    @Test void upgrade64PreservesIdentityCeilingsAndHistoryWithoutGrantingAnyDirectRights() {
        try(var mysql=new MySQLContainer<>("mysql:8.4")) {
            mysql.start();var source=new DriverManagerDataSource(mysql.getJdbcUrl(),mysql.getUsername(),mysql.getPassword());var jdbc=new JdbcTemplate(source);
            Flyway.configure().dataSource(source).target("64").load().migrate();
            String user=UUID.randomUUID().toString(),org=UUID.randomUUID().toString(),app=UUID.randomUUID().toString(),mandate=UUID.randomUUID().toString();
            jdbc.update("INSERT INTO users(id,email,password_hash,display_name,status,security_version,created_at,updated_at) VALUES(?,?,'preserved-hash-sentinel','Synthetic migration identity','ACTIVE',9,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))",user,user+"@synthetic.test");
            jdbc.update("INSERT INTO organizations(id,name,type,status,data_mode,created_at) VALUES(?,'Synthetic preserved school','UNIVERSITY','VERIFIED','DEMO',UTC_TIMESTAMP(6))",org);
            jdbc.update("INSERT INTO org_verification_policies VALUES('DIRECT-MIGRATION','DEMO','{}',REPEAT('a',64),UTC_TIMESTAMP(6))");
            jdbc.update("INSERT INTO organization_applications(id,owner_user_id,purpose,organization_type,target_organization_id,state,version,submission_no,identity_fingerprint,data_json,policy_version,missing_fields_json,created_at,updated_at) VALUES(?,?,'NEW_ORGANIZATION','UNIVERSITY',?,'APPROVED',4,1,REPEAT('b',64),'{}','DIRECT-MIGRATION','[]',UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))",app,user,org);
            jdbc.update("INSERT INTO org_application_submissions(application_id,submission_no,application_version,snapshot_json,snapshot_sha256,submitted_by,submitted_at) VALUES(?,1,3,'{}',REPEAT('c',64),?,UTC_TIMESTAMP(6))",app,user);
            jdbc.update("INSERT INTO organization_mandates(id,organization_id,subject_user_id,kind,state,version,source_application_id,source_submission_no,granted_by,decision_ref,valid_from,valid_until,permission_ceiling_json,profile_field_ceiling_json) VALUES(?,?,?,'SCHOOL_PRIMARY','ACTIVE',7,?,1,?,'SYNTHETIC-PRESERVED',UTC_TIMESTAMP(6),DATE_ADD(UTC_TIMESTAMP(6),INTERVAL 90 DAY),'[\"enterprise_verification:school:review\"]','[]')",mandate,org,user,app,user);
            var identity=jdbc.queryForList("SELECT * FROM users ORDER BY id");var previous=jdbc.queryForMap("SELECT * FROM organization_mandates WHERE id=?",mandate);var history=jdbc.queryForList("SELECT * FROM flyway_schema_history ORDER BY installed_rank");
            var latest=Flyway.configure().dataSource(source).target("65").load();assertEquals(1,latest.migrate().migrationsExecuted);latest.validate();assertEquals("65",latest.info().current().getVersion().getVersion());
            assertEquals(identity,jdbc.queryForList("SELECT * FROM users ORDER BY id"));var after=jdbc.queryForMap("SELECT * FROM organization_mandates WHERE id=?",mandate);
            assertEquals("[]",after.remove("direct_permissions_json").toString());assertEquals("[]",after.remove("direct_profile_fields_json").toString());assertEquals("NONE",after.remove("direct_scope"));assertEquals(false,after.remove("direct_configured"));assertEquals(previous,after);
            assertEquals(history,jdbc.queryForList("SELECT * FROM flyway_schema_history WHERE installed_rank<=? ORDER BY installed_rank",history.size()));
            assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM school_delegations WHERE execution_mandate_id IS NOT NULL",Integer.class));assertEquals(0,latest.migrate().migrationsExecuted);
        }
    }
}
