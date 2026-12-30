package vn.utbridora.dataflow.persistence;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.jdbc.core.JdbcTemplate;
import org.flywaydb.core.Flyway;
import java.nio.file.*;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;

@EnabledIfEnvironmentVariable(named="DF_G4A_MYSQL_IT",matches="true")
class G4DatabaseBootstrapIT {
    @Test void freshOnceThenValidateNoOp()throws Exception{
        var root=Path.of(System.getenv("DF_G4A_NEW_RUN_ROOT"));var target=new G4ATestTarget(root,"127.0.0.1",13328,UUID.fromString(System.getenv("DF_G4A_SERVER_UUID")),"true",G4ATestTarget::live);
        var ds=target.source("df_migrator",System.getenv("DF_G4A_NEW_SETUP_PASSWORD"));var jdbc=new JdbcTemplate(ds);
        assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE()",Integer.class));
        var flyway=Flyway.configure().dataSource(ds).defaultSchema(G4ATestTarget.SCHEMA).schemas(G4ATestTarget.SCHEMA).locations("classpath:db/migration").cleanDisabled(true).baselineOnMigrate(false).validateOnMigrate(true).createSchemas(false).load();
        assertEquals(3,flyway.migrate().migrationsExecuted);flyway.validate();assertEquals(0,flyway.migrate().migrationsExecuted);
        assertEquals(12,jdbc.queryForObject("SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE()",Integer.class));
        var rows=jdbc.queryForList("SELECT version,checksum,success FROM flyway_schema_history ORDER BY installed_rank");assertEquals(3,rows.size());
        Files.write(root.resolve("migration-actual.json"),new vn.utbridora.dataflow.ingestion.IngestionJson().bytes(rows),StandardOpenOption.CREATE_NEW);
    }
}
