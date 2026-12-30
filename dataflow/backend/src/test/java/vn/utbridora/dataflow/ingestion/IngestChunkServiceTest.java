package vn.utbridora.dataflow.ingestion;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import vn.utbridora.dataflow.retention.ManagedRawFiles;
import vn.utbridora.dataflow.security.ServiceOperation;

import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static vn.utbridora.dataflow.ingestion.IngestionContracts.*;

class IngestChunkServiceTest {
    private IngestionServiceFixture f;
    private Manifest manifest;
    private byte[] bytes;
    private IngestionRepository.Run run;
    @BeforeEach void setup() throws Exception {
        f = new IngestionServiceFixture(); bytes = f.csv(1); manifest = f.manifest(1); run = f.run(manifest, "PREPARED", 0);
        f.bind(run, f.retained(bytes));
    }
    @Test void manifestCheckIsReadonlyAndRevalidatesEveryCall() {
        var dispatch = new IngestChunkService.Dispatch(Mode.MANIFEST_CHECK, f.runId, null, f.runId);
        byte[] payload = f.json.bytes(f.projected(bytes, manifest));
        assertInstanceOf(ManifestAck.class, ingest(dispatch, payload));
        assertInstanceOf(ManifestAck.class, ingest(dispatch, payload));
        assertEquals(409, assertThrows(IngestionFailure.class, () -> ingest(dispatch, "[]".getBytes())).status());
        verify(f.repository, never()).receipt(any(), any(), anyInt(), any(), any());
        verifyNoInteractions(f.classifier); f.assertNoEffects();
    }
    @Test void manifestCheckForEmptyCompleteRunPassesWithoutReceipt() throws Exception {
        f = new IngestionServiceFixture();
        byte[] empty = f.csv(0); var m = f.manifest(0); f.bind(f.run(m, "COMPLETE", 0), f.retained(empty));
        var result = (ManifestAck) ingest(new IngestChunkService.Dispatch(Mode.MANIFEST_CHECK, f.runId, null, f.runId), "[]".getBytes());
        assertEquals(0, result.recordCount()); assertEquals(0, result.expectedChunks()); f.assertNoEffects();
    }
    @Test void originalPartialReceiptIsReplayedAfterCurrentCompleteBeforeRunStateCheck() {
        var raw = f.repository.raw(f.connection, run);
        var complete = f.run(manifest, "COMPLETE", 1); when(f.repository.run(f.connection, f.runId, true)).thenReturn(complete);
        when(f.repository.raw(f.connection, complete)).thenReturn(raw);
        var prior = new ChunkReceipt(UUID.randomUUID(), "CHUNK", f.connectionId, f.runId, 0, manifest.chunks().getFirst().key(),
                "COMMITTED", 1, 1, 0, 0, "PARTIAL");
        when(f.repository.receipt(eq(f.connection), eq(complete), eq(0), any(), any())).thenReturn(prior);
        assertSame(prior, ingest(dispatch(), payload())); verifyNoInteractions(f.classifier); f.assertNoEffects();
    }
    @Test void newChunkOnCompleteRunCannotCreateAnEffect() {
        var raw = f.repository.raw(f.connection, run);
        var complete = f.run(manifest, "COMPLETE", 1); when(f.repository.run(f.connection, f.runId, true)).thenReturn(complete);
        when(f.repository.raw(f.connection, complete)).thenReturn(raw);
        var error = assertThrows(IngestionFailure.class, () -> ingest(dispatch(), payload()));
        assertEquals(409, error.status()); assertEquals("MISSING_RECEIPT", error.reason());
        verifyNoInteractions(f.classifier); f.assertNoEffects();
    }
    @Test void committedSlotWithChangedPayloadReturnsIdempotencyConflictBeforeProjectionComparison() {
        var raw = f.repository.raw(f.connection, run);
        var complete = f.run(manifest, "COMPLETE", 1); when(f.repository.run(f.connection, f.runId, true)).thenReturn(complete);
        when(f.repository.raw(f.connection, complete)).thenReturn(raw);
        when(f.repository.receipt(eq(f.connection), eq(complete), eq(0), any(), any()))
                .thenThrow(new IngestionFailure(409, "DF_IDEMPOTENCY_CONFLICT"));
        var changed = f.json.tree(payload());
        ((tools.jackson.databind.node.ObjectNode) changed.get(0).get("fields")).put("title", "Changed");
        ((tools.jackson.databind.node.ObjectNode) changed.get(0).get("originalFields")).put("title", "Changed");
        ((tools.jackson.databind.node.ObjectNode) changed.get(0).get("normalized")).put("title", "Changed");
        assertEquals("DF_IDEMPOTENCY_CONFLICT", assertThrows(IngestionFailure.class,
                () -> ingest(dispatch(), f.json.bytes(changed))).code());
        verify(f.repository).receipt(eq(f.connection), eq(complete), eq(0), any(), any());
        verifyNoInteractions(f.classifier); f.assertNoEffects();
    }
    @Test void revokedAuthorityDeniesBeforeAnyOldReceiptRead() {
        when(f.authority.lockRoot(any(), eq(true))).thenThrow(new IngestionFailure(403, "DF_PERMISSION_DENIED"));
        assertEquals(403, assertThrows(IngestionFailure.class, () -> ingest(dispatch(), payload())).status());
        verify(f.repository, never()).run(any(), any(), anyBoolean());
        verify(f.repository, never()).receipt(any(), any(), anyInt(), any(), any()); f.assertNoEffects();
    }
    @Test void foreignRunAndWrongManifestKeyAreRejected() {
        var foreign = new IngestChunkService.Dispatch(Mode.CHUNK, UUID.randomUUID(), 0, dispatch().key());
        assertEquals(404, assertThrows(IngestionFailure.class, () -> ingest(foreign, payload())).status());
        var wrong = new IngestChunkService.Dispatch(Mode.CHUNK, f.runId, 0, UUID.randomUUID());
        assertEquals(409, assertThrows(IngestionFailure.class, () -> ingest(wrong, payload())).status()); f.assertNoEffects();
    }
    @Test void storedNativeTamperingPreventsClassificationOrAcknowledgment() {
        when(f.repository.occurrence(f.connection, run, 1)).thenReturn(new IngestionRepository.StoredOccurrence(UUID.randomUUID(), "PENDING", f.json.tree("{}".getBytes())));
        assertEquals(409, assertThrows(IngestionFailure.class, () -> ingest(dispatch(), payload())).status());
        verifyNoInteractions(f.classifier); verify(f.manager).rollback(any()); f.assertNoEffects();
    }
    @Test void validRowTerminalizesWithinSingleTransactionAndLeaseOutlivesCommit() throws Exception {
        stubOccurrence(); when(f.repository.identity(f.connection, "AN01")).thenReturn(SourceIdentityService.Outcome.MATCH);
        when(f.repository.insertSourceVersion(any(), any(), any(), any())).thenReturn(UUID.randomUUID());
        var receipt = new ChunkReceipt(UUID.randomUUID(), "CHUNK", f.connectionId, f.runId, 0, dispatch().key(), "COMMITTED", 1, 1, 0, 0, "COMPLETE");
        when(f.repository.commitChunk(eq(f.connection), eq(run), any(), any(), eq(1), eq(0), eq(0))).thenReturn(receipt);
        doAnswer(call -> {
            assertTrue(f.managed.tryLease(new ManagedRawFiles.Blob(f.scope, f.rawId)).isEmpty()); return null;
        }).when(f.manager).commit(any());
        assertSame(receipt, ingest(dispatch(), payload()));
        verify(f.repository).finalizeOccurrence(eq(f.connection), eq(run), any(), any(), eq("VALID"));
        verify(f.repository).bumpRoot(f.connection); verify(f.manager).commit(any());
        try (var lease = f.managed.tryLease(new ManagedRawFiles.Blob(f.scope, f.rawId)).orElseThrow()) { assertNotNull(lease); }
    }
    @Test void lastAuditFailureDoesNotReturnSuccessfulReceiptAndRequestsRollback() {
        stubOccurrence(); // Unmapped alias produces an INVALID_OCCURRENCE, still a terminal effect.
        doThrow(new IllegalStateException("synthetic audit failure")).when(f.repository).audit(any(), any(), any(), any(), any(), any(), any());
        assertThrows(IllegalStateException.class, () -> ingest(dispatch(), payload()));
        verify(f.repository).commitChunk(any(), any(), any(), any(), eq(0), eq(0), eq(1));
        verify(f.manager).rollback(any()); verify(f.manager, never()).commit(any());
    }
    private void stubOccurrence() {
        var nativeRecord = f.parser.parse(bytes, Format.CSV).records().getFirst();
        var original = f.json.mapper.createObjectNode(); original.set("native", nativeRecord.original());
        original.set("csvCells", f.json.mapper.valueToTree(nativeRecord.originalCells()));
        when(f.repository.occurrence(f.connection, run, 1)).thenReturn(new IngestionRepository.StoredOccurrence(UUID.randomUUID(), "PENDING", original));
    }
    private IngestChunkService.Dispatch dispatch() { return new IngestChunkService.Dispatch(Mode.CHUNK, f.runId, 0, manifest.chunks().getFirst().key()); }
    private byte[] payload() { return f.normalized(f.projected(bytes, manifest)); }
    private Object ingest(IngestChunkService.Dispatch dispatch, byte[] body) { return f.chunkService.ingest(f.request(ServiceOperation.INGEST_CHUNK), dispatch, body); }
}
