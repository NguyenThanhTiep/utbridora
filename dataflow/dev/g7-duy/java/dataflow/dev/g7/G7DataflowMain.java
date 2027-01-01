package dev.g7;

import javax.sql.DataSource;
import org.flywaydb.core.Flyway;
import org.springframework.boot.*;
import org.springframework.boot.autoconfigure.EnableAutoConfiguration;
import org.springframework.context.annotation.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.JdbcTransactionManager;

/** Scans real G4/G5/G6 security and services, never the production loopback bootstrap. */
@SpringBootConfiguration
@EnableAutoConfiguration
@ComponentScan(basePackages={"vn.utbridora.dataflow.security", "vn.utbridora.dataflow.ingestion",
    "vn.utbridora.dataflow.confirmation", "vn.utbridora.dataflow.reports"})
public class G7DataflowMain {
    @Bean DataSource dataSource() { return new OwnedDataSource("dataflow", "app"); }
    @Bean JdbcTemplate jdbcTemplate(DataSource dataSource) { return new JdbcTemplate(dataSource); }
    @Bean JdbcTransactionManager transactionManager(DataSource dataSource) { return new JdbcTransactionManager(dataSource); }
    public static void main(String[] args) throws Exception {
        OwnedDataSource.configureTls("dataflow");
        if (args.length == 1 && args[0].equals("migrate")) {
            var source = new OwnedDataSource("dataflow", "migrator");
            var jdbc = new JdbcTemplate(source);
            String schema = jdbc.queryForObject("SELECT DATABASE()", String.class);
            int before = jdbc.queryForObject("SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE()", Integer.class);
            var flyway = Flyway.configure().dataSource(source).defaultSchema(schema).schemas(schema).createSchemas(false)
                    .cleanDisabled(true).baselineOnMigrate(false).validateOnMigrate(true).locations("classpath:db/migration").load();
            int applied = flyway.migrate().migrationsExecuted;
            flyway.validate();
            if (before == 0 && applied != 3 || before > 0 && applied != 0 || flyway.migrate().migrationsExecuted != 0
                    || jdbc.queryForObject("SELECT COUNT(*) FROM flyway_schema_history WHERE success=1", Integer.class) != 3
                    || jdbc.queryForObject("SELECT COUNT(*) FROM flyway_schema_history WHERE success=0", Integer.class) != 0)
                throw new IllegalStateException("Unexpected DataFlow migration lineage");
            System.out.println("G7_DATAFLOW_MIGRATIONS validated=3 applied=" + applied + " secondMigrate=0 failed=0");
            return;
        }
        if (args.length != 0) throw new IllegalArgumentException("Unsupported G7 DataFlow mode");
        var app = new SpringApplication(G7DataflowMain.class);
        app.setDefaultProperties(java.util.Map.of("spring.config.location", "file:/run/g7/dataflow/application.properties"));
        app.run();
    }
}
