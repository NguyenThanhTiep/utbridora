package vn.utbridora.auth;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.UUID;
import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.exception.FlywayValidateException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.containers.MySQLContainer;
import static org.junit.jupiter.api.Assertions.*;

/** The combined main history accepts published main/workspace schemas and refuses colliding feature histories. */
class MergedBranchMigrationsIT {
    @TempDir Path temporary;

    @Test void upgradesFrom49And57PreserveUsersAndAppliedHistory() throws Exception {
        for (int previous : new int[]{49,57}) {
            try (var mysql = new MySQLContainer<>("mysql:8.4").withDatabaseName("utbridora")) {
                mysql.start();
                var ds = new DriverManagerDataSource(mysql.getJdbcUrl(),mysql.getUsername(),mysql.getPassword());
                var jdbc = new JdbcTemplate(ds);
                Flyway.configure().dataSource(ds).locations("classpath:db/migration").target(String.valueOf(previous)).load().migrate();
                jdbc.update("INSERT INTO core_locks(lock_name) VALUES('MERGED_UPGRADE_SENTINEL')");
                jdbc.update("INSERT INTO users(id,email,password_hash,display_name,status,created_at,updated_at) VALUES(?,?,'not-a-login-hash','Upgrade sentinel','ACTIVE',UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))",UUID.randomUUID().toString(),"merge-upgrade@example.test");
                var users = jdbc.queryForList("SELECT * FROM users ORDER BY id");
                var history = jdbc.queryForList("SELECT * FROM flyway_schema_history WHERE success=true ORDER BY installed_rank");
                var combined = Flyway.configure().dataSource(ds).locations("classpath:db/migration").load();
                assertEquals(67-previous,combined.migrate().migrationsExecuted);
                combined.validate();
                assertEquals("67",combined.info().current().getVersion().getVersion());
                assertEquals(users,jdbc.queryForList("SELECT * FROM users ORDER BY id"));
                assertEquals(history,jdbc.queryForList("SELECT * FROM flyway_schema_history WHERE installed_rank<=? ORDER BY installed_rank",history.size()));
                assertEquals(1,jdbc.queryForObject("SELECT COUNT(*) FROM core_locks WHERE lock_name='MERGED_UPGRADE_SENTINEL'",Integer.class));
                assertEquals(2,jdbc.queryForObject("SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='student_term_eligibilities' AND column_name IN ('study_year','accumulated_credits')",Integer.class));
                assertEquals(3,jdbc.queryForObject("SELECT COUNT(*) FROM public_articles",Integer.class));
                assertEquals(1,jdbc.queryForObject("SELECT @@FOREIGN_KEY_CHECKS",Integer.class));
                assertEquals(0,combined.migrate().migrationsExecuted);
            }
        }
    }

    @Test void addsAssistantMigrationToDatabaseAlreadyAt67() throws Exception {
        Path lineage = Files.createDirectory(temporary.resolve("without-assistant"));
        for (var resource : new PathMatchingResourcePatternResolver().getResources("classpath*:db/migration/**/V*__*.sql")) {
            String name = resource.getFilename();
            if (name.startsWith("V63__")) continue;
            try (var input = resource.getInputStream()) {
                Files.copy(input, lineage.resolve(name));
            }
        }
        try (var mysql = new MySQLContainer<>("mysql:8.4").withDatabaseName("utbridora")) {
            mysql.start();
            var ds = new DriverManagerDataSource(mysql.getJdbcUrl(), mysql.getUsername(), mysql.getPassword());
            var previous = Flyway.configure().dataSource(ds).locations("filesystem:" + lineage.toAbsolutePath())
                .javaMigrations(new db.migration.base.V32__converge_week3_lineages(),
                    new db.migration.base.V40__converge_week4_file_and_grade_lineages(),
                    new db.migration.base.V46__organization_onboarding()).load();
            previous.migrate();
            assertEquals("67", previous.info().current().getVersion().getVersion());

            var settings = new org.springframework.beans.factory.config.YamlPropertiesFactoryBean();
            settings.setResources(new ClassPathResource("application.yml"));
            boolean outOfOrder = Boolean.parseBoolean(settings.getObject().getProperty("spring.flyway.out-of-order"));
            var upgraded = Flyway.configure().dataSource(ds).locations("classpath:db/migration").outOfOrder(outOfOrder).load();
            assertEquals(1, upgraded.migrate().migrationsExecuted);
            upgraded.validate();
            assertEquals(0, upgraded.migrate().migrationsExecuted);
            assertEquals(0, new JdbcTemplate(ds).queryForObject("SELECT COUNT(*) FROM assistant_learning_logs", Integer.class));
        }
    }

    @Test void collidingFeatureV50HistoriesFailValidationWithoutRepairOrDataChange() throws Exception {
        for (String script : new String[]{"V58__school_academic_progress.sql","V62__append_mandate_permissions.sql"}) {
            Path lineage=Files.createDirectory(temporary.resolve(script));
            for(var resource:new PathMatchingResourcePatternResolver().getResources("classpath*:db/migration/**/V*__*.sql")) {
                String name=resource.getFilename();
                int version=Integer.parseInt(name.substring(1,name.indexOf("__")));
                if(version<=49)try(var in=resource.getInputStream()){Files.copy(in,lineage.resolve(name));}
            }
            try(var in=new ClassPathResource("db/migration/base/"+script).getInputStream()) {
                Files.copy(in,lineage.resolve("V50"+script.substring(script.indexOf("__"))));
            }
            try(var mysql=new MySQLContainer<>("mysql:8.4").withDatabaseName("utbridora")) {
                mysql.start();var ds=new DriverManagerDataSource(mysql.getJdbcUrl(),mysql.getUsername(),mysql.getPassword());var jdbc=new JdbcTemplate(ds);
                Flyway.configure().dataSource(ds).locations("filesystem:"+lineage.toAbsolutePath())
                    .javaMigrations(new db.migration.base.V32__converge_week3_lineages(),
                        new db.migration.base.V40__converge_week4_file_and_grade_lineages(),
                        new db.migration.base.V46__organization_onboarding()).load().migrate();
                jdbc.update("INSERT INTO core_locks(lock_name) VALUES('COLLISION_SENTINEL')");
                var history=jdbc.queryForList("SELECT * FROM flyway_schema_history ORDER BY installed_rank");
                var locks=jdbc.queryForList("SELECT * FROM core_locks ORDER BY lock_name");
                var canonical=Flyway.configure().dataSource(ds).locations("classpath:db/migration").load();
                assertThrows(FlywayValidateException.class,canonical::migrate);
                assertEquals(history,jdbc.queryForList("SELECT * FROM flyway_schema_history ORDER BY installed_rank"));
                assertEquals(locks,jdbc.queryForList("SELECT * FROM core_locks ORDER BY lock_name"));
                assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='collaboration_conversations'",Integer.class));
            }
        }
    }
}
