package vn.utbridora.dataflow.persistence;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import vn.utbridora.dataflow.DataflowApplication;

import javax.sql.DataSource;
import java.sql.SQLException;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

class DatabaseBoundaryTest {
    private static final UUID SERVER = UUID.fromString("8b88bba0-c04f-4403-89c3-e580c14ea253");
    private static final CaseScopeKey ROOT = new CaseScopeKey(new UUID(0, 1));
    private static final UUID SOURCE = new UUID(0, 2);
    private static final UUID OTHER = new UUID(0, 3);

    @Test
    void bootstrapIgnoresInheritedUnapprovedDatasourceWithoutOptIn() {
        new ApplicationContextRunner().withUserConfiguration(DataflowApplication.class)
                .withPropertyValues("dataflow.runtime.mode=local-demo", "dataflow.runtime.http-port=18089",
                        "dataflow.runtime.utb-origin=http://127.0.0.1:18088",
                        "spring.datasource.url=jdbc:mysql://foreign.example:3306/AI")
                .run(context -> {
                    assertTrue(context.getBeansOfType(DataSource.class).isEmpty());
                    assertTrue(context.getBeansOfType(DataflowMigrations.class).isEmpty());
                    assertTrue(context.getBeansOfType(ConnectionRepository.class).isEmpty());
                });
    }

    @Test
    void explicitRuntimeConfigRegistersOnlyOwnedDatasourceAndRepositories() {
        runtime("127.0.0.1", 13308, "utb_dataflow_demo").run(context -> {
            assertNull(context.getStartupFailure());
            assertInstanceOf(OwnedDataflowDataSource.class, context.getBean(DataSource.class));
            assertNotNull(context.getBean(ConnectionRepository.class));
            assertNotNull(context.getBean(SyncRepository.class));
            assertTrue(context.getBeansOfType(DataflowMigrations.class).isEmpty());
        });
    }

    @Test
    void wrongSchemaOrNativePortNeverRegistersDatasource() {
        runtime("127.0.0.1", 3306, "utb_dataflow_demo").run(context -> assertNotNull(context.getStartupFailure()));
        runtime("127.0.0.1", 13308, "utbridora_df_demo").run(context -> assertNotNull(context.getStartupFailure()));
        runtime("127.0.0.2", 13308, "utb_dataflow_demo").run(context -> assertNotNull(context.getStartupFailure()));
    }

    @Test
    void approvedHostIsNotEnoughWithoutDatabaseAndAccountFingerprint() throws SQLException {
        var target = new DataflowDatabaseTarget("127.0.0.1", 13318, "utb_dataflow_demo", SERVER);
        assertTrue(OwnedDataflowDataSource.identityMatches(target, OwnedDataflowDataSource.Role.RUNTIME,
                SERVER.toString(), "utb_dataflow_demo", "df_app@%", 3306));
        assertFalse(OwnedDataflowDataSource.identityMatches(target, OwnedDataflowDataSource.Role.RUNTIME,
                OTHER.toString(), "utb_dataflow_demo", "df_app@%", 3306));
        assertFalse(OwnedDataflowDataSource.identityMatches(target, OwnedDataflowDataSource.Role.RUNTIME,
                SERVER.toString(), "utb_dataflow_demo", "df_migrator@%", 3306));
        assertFalse(OwnedDataflowDataSource.identityMatches(target, OwnedDataflowDataSource.Role.MIGRATION,
                SERVER.toString(), "utbridora_df_demo", "df_migrator@%", 3306));
        var source = new OwnedDataflowDataSource(target, OwnedDataflowDataSource.Role.RUNTIME, "synthetic-local-test");
        assertEquals("08004", assertThrows(SQLException.class,
                () -> source.getConnection("root", "synthetic-local-test")).getSQLState());
    }

    @Test
    void repositoriesBindScopeAndIdentifiersInsteadOfConcatenatingInput() {
        var jdbc = new RecordingJdbc();
        var mapper = PersistenceJson.mapper();
        var connections = new ConnectionRepository(jdbc);
        String alias = "AN01' OR '1'='1";
        assertTrue(connections.findActiveAlias(ROOT, SOURCE, alias).isEmpty());
        jdbc.verify(List.of(ROOT.rootId().toString(), SOURCE.toString(), alias));
        assertTrue(jdbc.sql.contains("active_alias_key = ?"));
        assertFalse(jdbc.sql.contains(alias));

        assertTrue(new RunRepository(jdbc, mapper).latestComplete(ROOT, SOURCE).isEmpty());
        jdbc.verify(List.of(ROOT.rootId().toString(), SOURCE.toString()));
        assertTrue(jdbc.sql.contains("ORDER BY generation_no DESC"));
        assertTrue(new ReceiptRepository(jdbc, mapper).find(ROOT, SOURCE, OTHER, -1).isEmpty());
        jdbc.verify(List.of(ROOT.rootId().toString(), SOURCE.toString(), OTHER.toString(), -1));
        assertFalse(jdbc.sql.contains("FOR UPDATE"));
        assertTrue(new SnapshotRepository(jdbc, mapper).find(ROOT, OTHER).isEmpty());
        jdbc.verify(List.of(ROOT.rootId().toString(), OTHER.toString()));
        assertTrue(new SyncRepository(jdbc).findCommand(ROOT, OTHER).isEmpty());
        jdbc.verify(List.of(ROOT.rootId().toString(), OTHER.toString()));
        assertTrue(new SyncRepository(jdbc).findObservation(ROOT, alias).isEmpty());
        jdbc.verify(List.of(ROOT.rootId().toString(), alias));
        assertFalse(jdbc.sql.contains(alias));
    }

    @Test
    void casRequiresOneChangedRowAndBindsOriginalVersion() {
        var jdbc = new RecordingJdbc();
        var connections = new ConnectionRepository(jdbc);
        jdbc.updated = 1;
        assertTrue(connections.revokeRoot(ROOT, 7));
        jdbc.verify(List.of(ROOT.rootId().toString(), ROOT.rootId().toString(), 7L));
        assertTrue(jdbc.sql.contains("version = version + 1"));
        assertTrue(jdbc.sql.contains("AND version = ?"));
        jdbc.updated = 0;
        assertFalse(connections.revokeRoot(ROOT, 7));
    }

    @Test
    void typedJsonPreservesGenerationAndRejectsCoercedCountsOrMalformedProjection() {
        var mapper = PersistenceJson.mapper();
        String original = """
                {"fileGeneration":"00000000-0000-0000-0000-000000000003","rawFileId":null,
                 "recordCount":0,"eof":true,"processingSignature":"synthetic-v1","chunks":[]}
                """;
        assertEquals(OTHER, PersistenceJson.read(mapper, original, RunRepository.Manifest.class).fileGeneration());
        assertThrows(RuntimeException.class, () -> PersistenceJson.read(mapper,
                original.replace("\"recordCount\":0", "\"recordCount\":\"0\""), RunRepository.Manifest.class));
        assertThrows(RuntimeException.class, () -> PersistenceJson.read(mapper,
                original.replace("\"recordCount\":0", "\"recordCount\":201"), RunRepository.Manifest.class));
        assertThrows(RuntimeException.class, () -> PersistenceJson.ids(mapper, "null"));
        assertEquals(List.of(OTHER), PersistenceJson.ids(mapper, "[\"" + OTHER + "\"]"));
    }

    private static ApplicationContextRunner runtime(String host, int port, String schema) {
        return new ApplicationContextRunner().withUserConfiguration(DataflowDatabaseConfiguration.class)
                .withPropertyValues("dataflow.database.enabled=true", "dataflow.database.host=" + host,
                        "dataflow.database.port=" + port, "dataflow.database.schema=" + schema,
                        "dataflow.database.server-uuid=" + SERVER, "dataflow.database.password=synthetic-test");
    }

    private static final class RecordingJdbc extends JdbcTemplate {
        private String sql;
        private List<Object> bound;
        private int updated;

        @Override
        public <T> List<T> query(String statement, RowMapper<T> rowMapper, Object... args) {
            sql = statement;
            bound = List.of(args);
            return List.of();
        }

        @Override
        public int update(String statement, Object... args) {
            sql = statement;
            bound = List.of(args);
            return updated;
        }

        void verify(List<Object> expected) {
            assertTrue(sql.contains("scope_key = ?"));
            assertEquals(expected, bound);
        }
    }
}
