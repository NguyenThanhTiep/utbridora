package vn.utbridora.dataflow.ingestion;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import vn.utbridora.dataflow.retention.ManagedRawFiles;
import vn.utbridora.dataflow.security.ServiceOperation;

import javax.sql.DataSource;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static vn.utbridora.dataflow.ingestion.IngestionContracts.*;

class RawPreparationServiceTest {
    private IngestionServiceFixture f;
    @BeforeEach void setup() throws Exception { f = new IngestionServiceFixture(); }

    @Test void publicationLeaseIsHeldUntilCommitAndThenReleased() throws Exception {
        var raw = ArgumentCaptor.forClass(Manifest.class);
        doAnswer(call -> {
            Manifest manifest = call.getArgument(3);
            assertTrue(f.managed.tryLease(new ManagedRawFiles.Blob(f.scope, manifest.rawFileId())).isEmpty());
            return null;
        }).when(f.repository).insertPreparation(any(), any(), any(), raw.capture(), any(), any(), any(), any(), any());
        doAnswer(call -> {
            assertTrue(f.managed.tryLease(new ManagedRawFiles.Blob(f.scope, raw.getValue().rawFileId())).isEmpty());
            return null;
        }).when(f.manager).commit(any());
        var result = prepare(f.csv(21));
        assertEquals(201, result.httpStatus()); assertEquals(21, result.recordCount()); assertEquals(2, result.expectedChunks());
        assertEquals(21, result.envelopes().size()); verify(f.manager).commit(any());
        try (var lease = f.managed.tryLease(new ManagedRawFiles.Blob(f.scope, raw.getValue().rawFileId())).orElseThrow()) {
            assertNotNull(lease);
        }
    }
    @Test void sameGenerationReturnsOriginalCompleteRunWithoutEffectOrNewKeys() throws Exception {
        byte[] bytes = f.csv(1); var manifest = f.manifest(1);
        f.bind(f.run(manifest, "COMPLETE", 1), f.retained(bytes));
        var first = prepare(bytes); var second = prepare(bytes);
        assertEquals(200, first.httpStatus()); assertEquals(f.runId, first.runId());
        assertEquals(first.envelopes(), second.envelopes()); assertEquals(manifest.chunks().getFirst().key(), first.envelopes().getFirst().chunkKey());
        verify(f.repository, never()).insertPreparation(any(), any(), any(), any(), any(), any(), any(), any(), any());
        f.assertNoEffects();
    }
    @Test void differentBytesForSameGenerationConflictWithoutOverwriting() throws Exception {
        byte[] original = f.csv(1); f.bind(f.run(f.manifest(1), "PREPARED", 0), f.retained(original));
        assertEquals(409, assertThrows(IngestionFailure.class, () -> prepare(f.csv(2))).status());
        assertArrayEquals(original, Files.readAllBytes(f.root.resolve(f.scope + "/" + f.rawId + ".blob")));
        verify(f.manager).rollback(any()); f.assertNoEffects();
    }
    @Test void missingRetainedBytesCannotBeRestoredByReplayInput() throws Exception {
        byte[] bytes = f.csv(1); var raw = f.retained(bytes); f.bind(f.run(f.manifest(1), "PREPARED", 0), raw);
        Files.delete(f.root.resolve(raw.ref()));
        assertEquals("DF_MISSING_CONTENT", assertThrows(IngestionFailure.class, () -> prepare(bytes)).code());
        assertFalse(Files.exists(f.root.resolve(raw.ref()))); f.assertNoEffects();
    }
    @Test void malformedNativeFileIsDurableQuarantineWithUnknownCount() {
        byte[] bytes = "not,a,valid,header\n".getBytes(StandardCharsets.UTF_8);
        var result = prepare(bytes);
        assertEquals(422, result.httpStatus()); assertNull(result.recordCount()); assertNull(result.expectedChunks());
        assertTrue(result.envelopes().isEmpty()); assertEquals("DF_FILE_FORMAT", result.errorCode());
        var manifest = ArgumentCaptor.forClass(Manifest.class);
        verify(f.repository).insertPreparation(eq(f.connection), eq(f.input()), eq(result.runId()), manifest.capture(),
                eq(ImmutableRawStore.sha256(bytes)), anyString(), eq(bytes), isNull(), any(IngestionFailure.class));
        assertNull(manifest.getValue().recordCount()); assertFalse(manifest.getValue().eof());
        verify(f.manager).commit(any());
    }
    @Test void malformedReplayReturnsSameQuarantineAndNoNewEffect() throws Exception {
        byte[] bytes = "bad".getBytes(StandardCharsets.UTF_8); f.bind(f.run(f.manifest(null), "QUARANTINED", 0), f.retained(bytes));
        var result = prepare(bytes);
        assertEquals(422, result.httpStatus()); assertEquals(f.runId, result.runId()); assertNull(result.recordCount()); f.assertNoEffects();
    }
    @Test void unsupportedEnvelopeExpansionIsQuarantinedWithoutTruncation() {
        String prefix = new String(f.csv(1), StandardCharsets.UTF_8);
        byte[] bytes = prefix.replace(" Title ", "t".repeat(800_000)).getBytes(StandardCharsets.UTF_8);
        assertTrue(bytes.length < RAW_LIMIT);
        var result = prepare(bytes);
        assertEquals(422, result.httpStatus()); assertEquals("DF_ENVELOPE_LIMIT", result.errorReason());
        assertNull(result.recordCount()); assertTrue(result.envelopes().isEmpty()); verify(f.manager).commit(any());
    }
    @Test void emptySourceHasProvenZeroAndNoChunk() {
        var result = prepare(f.csv(0));
        assertEquals(201, result.httpStatus()); assertEquals(0, result.recordCount()); assertEquals(0, result.expectedChunks());
        assertTrue(result.envelopes().isEmpty());
    }
    @Test void databaseFailureRollsBackButRetainsReplayableOrphan() throws Exception {
        doThrow(new IllegalStateException("synthetic SQL fault")).when(f.repository).bumpRoot(any());
        assertThrows(IllegalStateException.class, () -> prepare(f.csv(1)));
        verify(f.manager).rollback(any()); verify(f.manager, never()).commit(any());
        var files = f.managed.candidates(100); assertEquals(1, files.size());
        assertArrayEquals(f.csv(1), Files.readAllBytes(f.root.resolve(files.getFirst().reference())));
        try (var lease = f.managed.tryLease(files.getFirst()).orElseThrow()) { assertNotNull(lease); }
    }
    @Test void revokedAuthorityStopsBeforeGenerationLookupAndPublication() throws Exception {
        when(f.authority.lockRoot(any())).thenThrow(new IngestionFailure(403, "DF_PERMISSION_DENIED"));
        assertEquals(403, assertThrows(IngestionFailure.class, () -> prepare(f.csv(1))).status());
        verify(f.repository, never()).generation(any(), any()); assertTrue(f.managed.candidates(100).isEmpty());
    }
    @Test void transactionCannotUseAnotherDatasource() {
        var manager = mock(DataSourceTransactionManager.class); when(manager.getDataSource()).thenReturn(mock(DataSource.class));
        assertThrows(IllegalArgumentException.class, () -> RawPreparationService.transactions(f.repository, manager));
    }
    private Prepared prepare(byte[] bytes) { return f.rawService.prepare(f.request(ServiceOperation.RAW_PREPARE), f.input(), bytes); }
}
