package vn.utbridora.dataflow.ingestion;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.runner.WebApplicationContextRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.JdbcTransactionManager;
import vn.utbridora.dataflow.DataflowApplication;
import vn.utbridora.dataflow.security.CurrentServiceGrants;

import javax.sql.DataSource;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class IngestionConfigurationTest {
    private WebApplicationContextRunner context() {
        return new WebApplicationContextRunner().withUserConfiguration(DataflowApplication.class)
                .withPropertyValues("dataflow.runtime.mode=local-demo", "dataflow.runtime.http-port=18089",
                        "dataflow.runtime.utb-origin=http://127.0.0.1:18088");
    }
    @Test void defaultBootDoesNotRegisterIngestionOrOpenDatabase() {
        context().run(c -> {
            assertNull(c.getStartupFailure()); assertTrue(c.getBeansOfType(RawPreparationController.class).isEmpty());
            assertTrue(c.getBeansOfType(IngestChunkController.class).isEmpty());
            assertTrue(c.getBeansOfType(JdbcTemplate.class).isEmpty());
        });
    }
    @Test void explicitOptInRequiresOwnedStorageAndDatasource() {
        context().withPropertyValues("dataflow.ingestion.enabled=true").run(c -> assertNotNull(c.getStartupFailure()));
    }
    @Test void explicitOwnedTargetWiresExactlyOneCurrentGrantProviderWithoutOpeningSql() throws Exception {
        var parent = Path.of("target/g3a-context-unit").toAbsolutePath().normalize(); Files.createDirectories(parent);
        var root = Files.createTempDirectory(parent, "owned-"); var owner = UUID.randomUUID();
        Files.writeString(root.resolve(".dataflow-owner"), owner.toString());
        var ds = mock(DataSource.class);
        context().withPropertyValues("dataflow.ingestion.enabled=true", "dataflow.ingestion.raw-root=" + root,
                        "dataflow.ingestion.storage-owner=" + owner)
                .withBean(JdbcTemplate.class, () -> new JdbcTemplate(ds))
                .withBean(JdbcTransactionManager.class, () -> new JdbcTransactionManager(ds))
                .run(c -> {
                    assertNull(c.getStartupFailure()); assertEquals(1, c.getBeansOfType(CurrentServiceGrants.class).size());
                    assertInstanceOf(JdbcIngestionAuthority.class, c.getBean(CurrentServiceGrants.class));
                    assertNotNull(c.getBean(RawPreparationController.class)); assertNotNull(c.getBean(IngestChunkController.class));
                    assertNotNull(c.getBean(ExactWorkLinkService.class));
                    assertTrue(c.getBean(OpaqueGrantBindings.class).bindings().isEmpty());
                    verify(ds, never()).getConnection();
                });
    }
    @Test void relativeStoragePathIsRejectedBeforeOpeningSql() {
        assertThrows(IllegalArgumentException.class, () -> new IngestionConfiguration.Settings(true, Path.of("relative"), UUID.randomUUID()));
    }
}
