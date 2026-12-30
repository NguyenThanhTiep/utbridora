package vn.utbridora.dataflow.ingestion;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.SimpleTransactionStatus;
import vn.utbridora.dataflow.retention.ManagedRawFiles;
import vn.utbridora.dataflow.security.CurrentServiceGrants;
import vn.utbridora.dataflow.security.ServiceOperation;

import javax.sql.DataSource;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static vn.utbridora.dataflow.ingestion.IngestionContracts.*;

/** Real files and parser, simulated transaction coordinator/repository; never a SQL runtime proof. */
class IngestionServiceFixture {
    static final String HEADER = "schemaVersion,journalId,studentRef,workDate,workRef,title,declaredStatus,updatedAt,sourceRevision\n";
    final IngestionJson json = new IngestionJson();
    final UUID scope = UUID.randomUUID(), connectionId = UUID.randomUUID(), generation = UUID.randomUUID();
    final UUID runId = UUID.randomUUID(), rawId = UUID.randomUUID(), owner = UUID.randomUUID();
    final IngestionRepository repository = mock(IngestionRepository.class);
    final JdbcIngestionAuthority authority = mock(JdbcIngestionAuthority.class);
    final DataSourceTransactionManager manager = mock(DataSourceTransactionManager.class);
    final NativeLexicalParser parser = new NativeLexicalParser();
    final LexicalEnvelopeFactory envelopes = new LexicalEnvelopeFactory();
    final ManifestValidator validator = new ManifestValidator(json);
    final CoreRowClassifier classifier = spy(new CoreRowClassifier(json));
    final Clock clock = Clock.fixed(Instant.parse("2026-12-26T01:00:00Z"), ZoneOffset.UTC);
    final JdbcIngestionAuthority.Connection connection = new JdbcIngestionAuthority.Connection(scope, connectionId,
            UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(),
            LocalDate.parse("2026-12-21"), "JOURNAL", null, null, "1", "r1", 1);
    final Path root;
    final ImmutableRawStore store;
    final ManagedRawFiles managed;
    final RawPreparationService rawService;
    final IngestChunkService chunkService;

    IngestionServiceFixture() throws Exception {
        var parent = Path.of("target/g3a-service-unit").toAbsolutePath().normalize(); Files.createDirectories(parent);
        root = Files.createTempDirectory(parent, "owned-"); Files.writeString(root.resolve(".dataflow-owner"), owner.toString());
        store = new ImmutableRawStore(root, owner); managed = new ManagedRawFiles(root, owner);
        var ds = mock(DataSource.class); var jdbc = mock(JdbcTemplate.class);
        when(repository.jdbc()).thenReturn(jdbc); when(jdbc.getDataSource()).thenReturn(ds);
        when(manager.getDataSource()).thenReturn(ds);
        when(manager.getTransaction(any())).thenAnswer(invocation -> {
            TransactionDefinition definition = invocation.getArgument(0);
            assertEquals(TransactionDefinition.PROPAGATION_REQUIRES_NEW, definition.getPropagationBehavior());
            assertEquals(TransactionDefinition.ISOLATION_REPEATABLE_READ, definition.getIsolationLevel());
            assertEquals(30, definition.getTimeout());
            return new SimpleTransactionStatus();
        });
        when(authority.lockRoot(any())).thenReturn(connection);
        when(authority.lockRoot(any(), anyBoolean())).thenReturn(connection);
        when(repository.identity(any(), anyString())).thenReturn(SourceIdentityService.Outcome.UNKNOWN);
        when(repository.receiptCommittedAt(any(), any(), anyInt()))
                .thenReturn(java.time.LocalDateTime.ofInstant(clock.instant(), ZoneOffset.UTC));
        rawService = new RawPreparationService(repository, authority, store, parser, envelopes, validator, json, clock, manager);
        chunkService = new IngestChunkService(repository, authority, rawService, envelopes, validator, classifier, json, clock, manager);
        clearInvocations(repository, manager);
    }
    CurrentServiceGrants.VerifiedRequest request(ServiceOperation operation) {
        return new CurrentServiceGrants.VerifiedRequest("ingest", "key1", new ServiceOperation.Target(operation, null),
                new CurrentServiceGrants.ConnectionScope(connectionId), generation);
    }
    Preparation input() { return new Preparation(connectionId, generation, "journal.csv", Format.CSV, "1", connection.week(), generation); }
    byte[] csv(int count) {
        var text = new StringBuilder(HEADER);
        for (int i = 1; i <= count; i++) text.append("1,J").append(i).append(",AN01,2026-12-22,W").append(i)
                .append(", Title ,DONE,2026-12-22T10:00:00+07:00,1\n");
        return text.toString().getBytes(StandardCharsets.UTF_8);
    }
    Manifest manifest(Integer count) {
        var chunks = new ArrayList<Chunk>();
        if (count != null) for (int seq = 0; seq < (count + 19) / 20; seq++) {
            chunks.add(new Chunk(seq, UUID.randomUUID(), seq * 20 + 1, Math.min(count, (seq + 1) * 20)));
        }
        return new Manifest(generation, rawId, count, count != null, PROCESSING_SIGNATURE, chunks);
    }
    IngestionRepository.Run run(Manifest manifest, String state, int terminal) {
        return new IngestionRepository.Run(runId, generation, 1, state, manifest.recordCount(),
                manifest.recordCount() == null ? null : manifest.chunks().size(), terminal, terminal, 0, 0, manifest, "r1");
    }
    IngestionRepository.Raw retained(byte[] bytes) throws Exception {
        String ref;
        try (var lease = store.lease(scope, rawId)) { lease.publish(bytes); ref = lease.reference(); }
        return new IngestionRepository.Raw(rawId, ImmutableRawStore.sha256(bytes), ref, "journal.csv", Format.CSV, "1", connection.week());
    }
    void bind(IngestionRepository.Run run, IngestionRepository.Raw raw) {
        when(repository.generation(connection, generation)).thenReturn(run);
        when(repository.run(connection, runId, true)).thenReturn(run);
        when(repository.run(connection, runId, false)).thenReturn(run);
        when(repository.raw(connection, run)).thenReturn(raw);
    }
    List<Envelope> projected(byte[] bytes, Manifest manifest) {
        return envelopes.create(connectionId, runId, scope + "/" + rawId + ".blob", parser.parse(bytes, Format.CSV), manifest);
    }
    byte[] normalized(List<Envelope> rows) {
        var body = json.mapper.valueToTree(rows);
        for (var row : body) {
            var normalized = (tools.jackson.databind.node.ObjectNode) row.get("normalized");
            var fields = row.get("fields");
            if (!fields.get("title").isNull()) normalized.put("title", fields.get("title").asString().trim());
            if (!fields.get("status").isNull()) normalized.put("status", fields.get("status").asString().toUpperCase(java.util.Locale.ROOT));
        }
        return json.bytes(body);
    }
    void assertNoEffects() {
        verify(repository, never()).bumpRoot(any());
        verify(repository, never()).audit(any(), any(), any(), any(), any(), any(), any());
        verify(repository, never()).commitChunk(any(), any(), any(), any(), anyInt(), anyInt(), anyInt());
        verify(repository, never()).finalizeOccurrence(any(), any(), any(), any(), any());
    }
}
