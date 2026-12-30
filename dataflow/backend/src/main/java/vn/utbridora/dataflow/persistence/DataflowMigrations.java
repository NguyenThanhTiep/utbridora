package vn.utbridora.dataflow.persistence;

import org.flywaydb.core.Flyway;
import org.springframework.jdbc.core.JdbcTemplate;

import java.util.Objects;

/** An explicit migration entry point. Runtime bootstrap never invokes it. */
public final class DataflowMigrations {
    private final Flyway flyway;
    private final JdbcTemplate jdbc;

    public DataflowMigrations(DataflowDatabaseTarget target, String migrationPassword) {
        var source = new OwnedDataflowDataSource(target, OwnedDataflowDataSource.Role.MIGRATION, migrationPassword);
        this.jdbc = new JdbcTemplate(source);
        this.flyway = Flyway.configure()
                .dataSource(source)
                .defaultSchema(target.schema())
                .schemas(target.schema())
                .locations("classpath:db/migration")
                .cleanDisabled(true)
                .baselineOnMigrate(false)
                .validateOnMigrate(true)
                .createSchemas(false)
                .load();
    }

    public int migrateFresh() {
        Integer objects = jdbc.queryForObject("""
                SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE()
                """, Integer.class);
        if (!Objects.equals(objects, 0)) {
            throw new IllegalStateException("G2B migrations require an empty, verified DataFlow schema");
        }
        return flyway.migrate().migrationsExecuted;
    }

    /** A verification-only path for the same instance after V1–V3 have been applied. */
    public int validateAndCheckNoReplay() {
        flyway.validate();
        var info = flyway.info();
        if (info.pending().length != 0 || info.current() == null || !"3".equals(info.current().getVersion().getVersion())) {
            throw new IllegalStateException("Expected validated DataFlow migration history through V3");
        }
        return flyway.migrate().migrationsExecuted;
    }
}
