package dev.g7;

import javax.sql.DataSource;
import org.flywaydb.core.Flyway;
import org.springframework.boot.*;
import org.springframework.boot.autoconfigure.EnableAutoConfiguration;
import org.springframework.boot.persistence.autoconfigure.EntityScan;
import org.springframework.context.annotation.*;
import org.springframework.beans.factory.config.BeanFactoryPostProcessor;
import org.springframework.beans.factory.config.BeanPostProcessor;
import org.springframework.beans.factory.support.BeanDefinitionRegistry;
import org.springframework.data.jpa.repository.config.EnableJpaRepositories;
import org.springframework.session.jdbc.config.annotation.web.http.EnableJdbcHttpSession;

/** Separate opt-in DEV launcher. No production configuration or policy is changed. */
@SpringBootConfiguration
@EnableAutoConfiguration
@EntityScan("vn.utbridora.auth")
@EnableJpaRepositories("vn.utbridora.auth")
@ComponentScan(basePackages="vn.utbridora.auth", excludeFilters={
    @ComponentScan.Filter(type=FilterType.REGEX, pattern="vn\\.utbridora\\.auth\\.bootstrap\\..*"),
    @ComponentScan.Filter(type=FilterType.REGEX, pattern="vn\\.utbridora\\.auth\\.UtBridoraApplication")
})
public class G7NativeMain {
    @Bean DataSource dataSource() { return new OwnedDataSource("native", "app"); }
    @Bean @Primary java.time.Clock g7PrimaryClock() { return java.time.Clock.systemUTC(); }
    @Bean static BeanPostProcessor disableJdbcSessionCleanupBeforeInitialization() {
        return new BeanPostProcessor() {
            @Override public Object postProcessBeforeInitialization(Object bean,String name) {
                if(bean instanceof org.springframework.session.jdbc.JdbcIndexedSessionRepository repository)
                    repository.setCleanupCron("-");
                return bean;
            }
        };
    }
    @Bean static BeanFactoryPostProcessor disableBackgroundBeforeInitialization() {
        return factory -> {
            var registry = (BeanDefinitionRegistry) factory;
            String name = org.springframework.scheduling.config.TaskManagementConfigUtils.SCHEDULED_ANNOTATION_PROCESSOR_BEAN_NAME;
            if (registry.containsBeanDefinition(name)) registry.removeBeanDefinition(name);
        };
    }
    public static void main(String[] args) throws Exception {
        OwnedDataSource.configureTls("native");
        if (args.length == 1 && args[0].equals("migrate")) { migrate(); return; }
        if (args.length != 0) throw new IllegalArgumentException("Unsupported G7 native mode");
        var app = new SpringApplication(G7NativeMain.class);
        app.setDefaultProperties(java.util.Map.of("spring.config.location", "file:/run/g7/native/application.properties"));
        var context=app.run();
        if(context.containsBean(org.springframework.scheduling.config.TaskManagementConfigUtils.SCHEDULED_ANNOTATION_PROCESSOR_BEAN_NAME) || context.getBeanNamesForType(org.springframework.scheduling.annotation.ScheduledAnnotationBeanPostProcessor.class).length != 0) {
            context.close();
            throw new IllegalStateException("G7 native scheduling isolation failed");
        }
        System.out.println("G7_NATIVE_ISOLATION schedulingProcessor=ABSENT jdbcCleanup=DISABLED bootstrapScan=EXCLUDED");
    }
    private static void migrate() {
        var source = new OwnedDataSource("native", "migrator");
        var jdbc = new org.springframework.jdbc.core.JdbcTemplate(source);
        String schema = jdbc.queryForObject("SELECT DATABASE()", String.class);
        var flyway = Flyway.configure().dataSource(source).defaultSchema(schema).schemas(schema).createSchemas(false)
                .cleanDisabled(true).baselineOnMigrate(false).validateOnMigrate(true)
                .locations("classpath:db/migration/base", "classpath:db/migration/main", "classpath:db/migration/week4-t3")
                .javaMigrations(new db.migration.base.V32__converge_week3_lineages(),
                    new db.migration.base.V40__converge_week4_file_and_grade_lineages(),
                    new db.migration.base.V46__organization_onboarding()).load();
        int before = jdbc.queryForObject("SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE()", Integer.class);
        int applied = flyway.migrate().migrationsExecuted;
        flyway.validate();
        if (before == 0 && applied != 74 || before > 0 && applied != 0 || flyway.migrate().migrationsExecuted != 0
                || jdbc.queryForObject("SELECT COUNT(*) FROM flyway_schema_history WHERE success=1", Integer.class) != 74
                || jdbc.queryForObject("SELECT COUNT(*) FROM flyway_schema_history WHERE success=0", Integer.class) != 0)
            throw new IllegalStateException("Unexpected native migration lineage");
        System.out.println("G7_NATIVE_MIGRATIONS validated=74 applied=" + applied + " secondMigrate=0 failed=0");
    }
}
