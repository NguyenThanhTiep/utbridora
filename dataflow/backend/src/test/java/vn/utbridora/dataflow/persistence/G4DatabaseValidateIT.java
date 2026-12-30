package vn.utbridora.dataflow.persistence;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.flywaydb.core.Flyway;
import org.springframework.jdbc.core.JdbcTemplate;
import java.nio.file.*;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
@EnabledIfEnvironmentVariable(named="DF_G4A_MYSQL_IT",matches="true")
class G4DatabaseValidateIT {
    @Test void sameOwnedHistoryValidatesWithoutMigrationReplay()throws Exception{
        var root=Path.of(System.getenv("DF_G4A_NEW_RUN_ROOT"));var target=new G4ATestTarget(root,"127.0.0.1",13328,UUID.fromString(System.getenv("DF_G4A_SERVER_UUID")),"true",G4ATestTarget::live);
        var ds=target.source("df_migrator",System.getenv("DF_G4A_NEW_SETUP_PASSWORD"));var jdbc=new JdbcTemplate(ds);var json=new vn.utbridora.dataflow.ingestion.IngestionJson();
        var before=jdbc.queryForList("SELECT version,checksum,success FROM flyway_schema_history ORDER BY installed_rank");
        assertEquals(json.mapper.readTree(Files.readAllBytes(root.resolve("migration-actual.json"))),json.mapper.valueToTree(before));
        var flyway=Flyway.configure().dataSource(ds).defaultSchema(G4ATestTarget.SCHEMA).schemas(G4ATestTarget.SCHEMA).locations("classpath:db/migration").cleanDisabled(true).baselineOnMigrate(false).validateOnMigrate(true).createSchemas(false).load();flyway.validate();assertEquals(0,flyway.migrate().migrationsExecuted);
        assertEquals(before,jdbc.queryForList("SELECT version,checksum,success FROM flyway_schema_history ORDER BY installed_rank"));
    }
}
