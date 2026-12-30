package vn.utbridora.dataflow.persistence;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.JdbcTransactionManager;

import javax.sql.DataSource;
import java.util.UUID;

@Configuration(proxyBeanMethods = false)
@ConditionalOnProperty(prefix = "dataflow.database", name = "enabled", havingValue = "true")
@EnableConfigurationProperties(DataflowDatabaseConfiguration.Settings.class)
class DataflowDatabaseConfiguration {
    @ConfigurationProperties(prefix = "dataflow.database", ignoreUnknownFields = false)
    record Settings(boolean enabled, String host, int port, String schema, UUID serverUuid, String password) {
        @Override
        public String toString() {
            return "DataFlow database settings [enabled=" + enabled + "]";
        }
    }

    @Bean
    DataSource dataflowDataSource(Settings settings) {
        return new OwnedDataflowDataSource(
                new DataflowDatabaseTarget(settings.host(), settings.port(), settings.schema(), settings.serverUuid()),
                OwnedDataflowDataSource.Role.RUNTIME, settings.password());
    }

    @Bean
    JdbcTemplate dataflowJdbc(DataSource dataSource) {
        return new JdbcTemplate(dataSource);
    }

    @Bean
    JdbcTransactionManager dataflowTransactions(DataSource dataSource) {
        return new JdbcTransactionManager(dataSource);
    }

    @Bean
    ConnectionRepository dataflowConnections(JdbcTemplate jdbc) {
        return new ConnectionRepository(jdbc);
    }

    @Bean
    RunRepository dataflowRuns(JdbcTemplate jdbc) {
        return new RunRepository(jdbc, PersistenceJson.mapper());
    }

    @Bean
    ReceiptRepository dataflowReceipts(JdbcTemplate jdbc) {
        return new ReceiptRepository(jdbc, PersistenceJson.mapper());
    }

    @Bean
    SnapshotRepository dataflowSnapshots(JdbcTemplate jdbc) {
        return new SnapshotRepository(jdbc, PersistenceJson.mapper());
    }

    @Bean
    SyncRepository dataflowSync(JdbcTemplate jdbc) {
        return new SyncRepository(jdbc);
    }
}
