package vn.utbridora.auth.dataflow;

import org.junit.jupiter.api.Test;import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;import org.springframework.jdbc.core.JdbcTemplate;
import org.flywaydb.core.Flyway;import vn.utbridora.dataflow.persistence.G4FinalTestTarget;import vn.utbridora.dataflow.ingestion.IngestionJson;
import java.nio.file.*;import java.util.*;
import static org.junit.jupiter.api.Assertions.*;

@EnabledIfEnvironmentVariable(named="DF_G4_FINAL_MYSQL_IT",matches="true")
public class G4FinalNativeMigrationIT {
    @Test void nativeLineageFreshOnceThenValidateAndNoOp()throws Exception{
        var t=G4FinalTestTarget.environment(G4FinalTestTarget.Role.NATIVE);var ds=t.source("g4_native_migrator",System.getenv("DF_G4_FINAL_NATIVE_MIGRATOR_PASSWORD"));var jdbc=new JdbcTemplate(ds);var json=new IngestionJson();Path history=t.root.resolve("native-migration-history.json");
        assertEquals("utf8mb4_0900_ai_ci",jdbc.queryForObject("SELECT DEFAULT_COLLATION_NAME FROM information_schema.schemata WHERE schema_name=DATABASE()",String.class),"Native bootstrap collation must match immutable native lineage before DDL");
        var flyway=Flyway.configure().dataSource(ds).defaultSchema(t.role.schema).schemas(t.role.schema).createSchemas(false).cleanDisabled(true).baselineOnMigrate(false).validateOnMigrate(true)
                .locations("filesystem:"+Path.of("src/main/resources/db/migration/base").toAbsolutePath(),"filesystem:"+Path.of("src/main/resources/db/migration/main").toAbsolutePath(),"filesystem:"+Path.of("src/main/resources/db/migration/week4-t3").toAbsolutePath())
                .javaMigrations(new db.migration.base.V32__converge_week3_lineages(),new db.migration.base.V40__converge_week4_file_and_grade_lineages(),new db.migration.base.V46__organization_onboarding()).load();
        if("FRESH".equals(System.getenv("DF_G4_FINAL_NATIVE_SCHEMA_MODE"))){
            assertFalse(Files.exists(history));assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE()",Integer.class));Files.writeString(t.root.resolve("native-fresh-invoked.json"),"{\"mode\":\"FRESH_ONCE\"}",StandardOpenOption.CREATE_NEW);assertEquals(74,flyway.migrate().migrationsExecuted);
            var rows=jdbc.queryForList("SELECT version,description,type,script,checksum,success FROM flyway_schema_history ORDER BY installed_rank");assertEquals(74,rows.size());Files.write(history,json.bytes(rows),StandardOpenOption.CREATE_NEW);
        }else{assertEquals("VALIDATED",System.getenv("DF_G4_FINAL_NATIVE_SCHEMA_MODE"));if(!Files.exists(history)){
            // The first invocation failed during immutable checksum resolution, before any DDL.
            // Resume that same initialization under VALIDATED only on the proven zero-table owned target.
            assertTrue(Files.isRegularFile(t.root.resolve("native-fresh-invoked.json")));assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE()",Integer.class));var pending=flyway.info();assertNull(pending.current());assertEquals(0,pending.applied().length);assertEquals(74,pending.pending().length);assertEquals(74,pending.all().length);assertEquals(74,flyway.migrate().migrationsExecuted);var rows=jdbc.queryForList("SELECT version,description,type,script,checksum,success FROM flyway_schema_history ORDER BY installed_rank");assertEquals(74,rows.size());Files.write(history,json.bytes(rows),StandardOpenOption.CREATE_NEW);Files.writeString(t.root.resolve("native-initialization-resumed.json"),"{\"mode\":\"VALIDATED_ZERO_HISTORY_PENDING_INITIALIZATION\",\"sameInstance\":true,\"noFreshAgain\":true}",StandardOpenOption.CREATE_NEW);
        }else assertEquals(json.tree(Files.readAllBytes(history)),json.mapper.valueToTree(jdbc.queryForList("SELECT version,description,type,script,checksum,success FROM flyway_schema_history ORDER BY installed_rank")));}
        flyway.validate();assertEquals(0,flyway.migrate().migrationsExecuted);assertEquals(74,jdbc.queryForObject("SELECT COUNT(*) FROM flyway_schema_history WHERE success=1",Integer.class));assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM flyway_schema_history WHERE success=0",Integer.class));
        var columns=jdbc.queryForList("SELECT TABLE_NAME,COLUMN_NAME,COLUMN_TYPE,CHARACTER_SET_NAME,COLLATION_NAME FROM information_schema.columns WHERE table_schema=DATABASE() AND ((table_name IN ('users','terms','organizations') AND column_name='id') OR (table_name IN ('placements','internship_cases') AND column_name IN ('student_user_id','school_org_id','enterprise_org_id','term_id'))) ORDER BY table_name,column_name");assertEquals(11,columns.size());for(var column:columns){assertEquals("utf8mb4",column.get("CHARACTER_SET_NAME"));assertEquals("utf8mb4_0900_ai_ci",column.get("COLLATION_NAME"));assertEquals("varchar(36)",column.get("COLUMN_TYPE"));}Files.write(t.root.resolve("native-collation-verified.json"),json.bytes(Map.of("columns",columns,"schema",jdbc.queryForList("SELECT schema_name,default_character_set_name,default_collation_name FROM information_schema.schemata WHERE schema_name=DATABASE()"),"server",jdbc.queryForMap("SELECT @@character_set_server AS charset,@@collation_server AS collation,@@default_collation_for_utf8mb4 AS utf8mb4_default"))),StandardOpenOption.CREATE_NEW);
    }
}
