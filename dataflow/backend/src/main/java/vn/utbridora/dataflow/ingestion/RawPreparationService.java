package vn.utbridora.dataflow.ingestion;

import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;
import vn.utbridora.dataflow.security.CurrentServiceGrants.VerifiedRequest;
import vn.utbridora.dataflow.security.ServiceOperation;

import java.io.IOException;
import java.time.Clock;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;

import static vn.utbridora.dataflow.ingestion.IngestionContracts.*;

public final class RawPreparationService {
    private final IngestionRepository repository;
    private final JdbcIngestionAuthority authority;
    private final ImmutableRawStore store;
    private final NativeLexicalParser parser;
    private final LexicalEnvelopeFactory envelopes;
    private final ManifestValidator validator;
    private final IngestionJson json;
    private final Clock clock;
    private final ReceiptReplayPolicy replayPolicy;
    private final TransactionTemplate transactions;

    public RawPreparationService(IngestionRepository repository, JdbcIngestionAuthority authority,
                                 ImmutableRawStore store, NativeLexicalParser parser, LexicalEnvelopeFactory envelopes,
                                 ManifestValidator validator, IngestionJson json, Clock clock,
                                 DataSourceTransactionManager manager) {
        this.repository = repository; this.authority = authority; this.store = store; this.parser = parser;
        this.envelopes = envelopes; this.validator = validator; this.json = json; this.clock = clock;
        this.replayPolicy = new ReceiptReplayPolicy(clock);
        transactions = transactions(repository, manager);
    }

    static TransactionTemplate transactions(IngestionRepository repository, DataSourceTransactionManager manager) {
        if (repository.jdbc().getDataSource() == null || repository.jdbc().getDataSource() != manager.getDataSource()) {
            throw new IllegalArgumentException("Ingestion requires one verified DataFlow datasource");
        }
        var tx = new TransactionTemplate(manager);
        tx.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        tx.setIsolationLevel(TransactionDefinition.ISOLATION_REPEATABLE_READ);
        tx.setTimeout(30);
        return tx;
    }

    public Prepared prepare(VerifiedRequest request, Preparation input, byte[] bytes) {
        if (request == null || request.target().operation() != ServiceOperation.RAW_PREPARE
                || !input.correlationId().equals(request.correlationId())) throw new IngestionFailure(403, "DF_PERMISSION_DENIED");
        if (bytes.length > RAW_LIMIT) throw new IngestionFailure(413, "DF_INPUT_LIMIT");
        var lease = new AtomicReference<ImmutableRawStore.LeasedBlob>();
        try {
            return transactions.execute(status -> {
                var connection = authority.lockRoot(request);
                if (!connection.id().equals(input.connectionId()) || !connection.week().equals(input.businessWeek())
                        || !connection.schema().equals(input.schemaVersion())
                        || !connection.kind().equals(input.format() == Format.CSV ? "JOURNAL" : "TASK")) {
                    throw new IngestionFailure(409, "DF_FILE_VERSION_CONFLICT");
                }
                var existing = repository.generation(connection, input.fileGeneration());
                String hash = ImmutableRawStore.sha256(bytes);
                if (existing != null) {
                    var raw = repository.raw(connection, existing);
                    repository.checkPrepareReceipt(connection, existing, raw);
                    if (!raw.hash().equals(hash) || !raw.name().equals(input.fileName()) || raw.format() != input.format()) {
                        throw new IngestionFailure(409, "DF_FILE_VERSION_CONFLICT");
                    }
                    byte[] retained = readRaw(connection, raw.id(), raw.hash(), lease);
                    replayPolicy.requireAvailable(repository.receiptCommittedAt(connection, existing, -1));
                    if (existing.count() == null) {
                        try {
                            Parsed parsed = parse(connection, retained, raw.format());
                            var probe = new Manifest(input.fileGeneration(), raw.id(), parsed.records().size(), true,
                                    PROCESSING_SIGNATURE, chunks(parsed.records().size()));
                            checked(connection.id(), existing.id(), raw.ref(), parsed, probe);
                        }
                        catch (IngestionFailure error) {
                            return new Prepared(422, connection.id(), existing.id(), null, null, List.of(), error.code(), error.reason());
                        }
                        throw IngestionFailure.manifest();
                    }
                    Parsed parsed = parse(connection, retained, raw.format());
                    var projected = checked(connection.id(), existing.id(), raw.ref(), parsed, existing.manifest());
                    return new Prepared(200, connection.id(), existing.id(), existing.count(), existing.chunks(), projected, null, null);
                }
                UUID run = UUID.randomUUID(), raw = UUID.randomUUID();
                try {
                    var held = store.lease(connection.scopeId(), raw); lease.set(held); held.publish(bytes);
                } catch (IOException failed) { throw IngestionFailure.unavailable(); }
                Parsed parsed = null; IngestionFailure fileError = null;
                Manifest manifest = null; List<Envelope> projected = List.of();
                try {
                    parsed = parse(connection, bytes, input.format());
                    manifest = new Manifest(input.fileGeneration(), raw, parsed.records().size(), true,
                            PROCESSING_SIGNATURE, chunks(parsed.records().size()));
                    projected = checked(connection.id(), run, lease.get().reference(), parsed, manifest);
                } catch (IngestionFailure failure) {
                    if (failure.status() != 422) throw failure;
                    fileError = failure; parsed = null;
                    manifest = new Manifest(input.fileGeneration(), raw, null, false, PROCESSING_SIGNATURE, List.of());
                }
                Integer count = parsed == null ? null : parsed.records().size();
                repository.insertPreparation(connection, input, run, manifest, hash, lease.get().reference(), bytes, parsed, fileError);
                repository.bumpRoot(connection);
                repository.audit(connection, request.clientId(), request.correlationId(), run,
                        fileError == null ? "RAW_PREPARED" : "FILE_QUARANTINED", fileError == null ? "PREPARE" : fileError.reason(), clock.instant());
                return new Prepared(fileError == null ? 201 : 422, connection.id(), run, count, count == null ? null : manifest.chunks().size(),
                        projected, fileError == null ? null : fileError.code(), fileError == null ? null : fileError.reason());
            });
        } finally { close(lease.get()); }
    }

    private List<Envelope> checked(UUID connection, UUID run, String ref, Parsed parsed, Manifest manifest) {
        var projected = envelopes.create(connection, run, ref, parsed, manifest);
        byte[] all = json.bytes(projected);
        if (all.length > MANIFEST_LIMIT) throw envelopeLimit();
        validator.validate(all, Mode.MANIFEST_CHECK, projected);
        // NiFi normalization repeats title/status. Budget the actual normalized payload, without dropping values.
        for (Chunk chunk : manifest.chunks()) {
            var normalized = new ArrayList<Envelope>();
            for (Envelope e : projected.subList(chunk.firstOrdinal() - 1, chunk.lastOrdinal())) {
                var values = new java.util.LinkedHashMap<String, String>();
                String title = e.fields().get("title"), status = e.fields().get("status");
                values.put("title", title == null ? null : title.trim());
                values.put("status", status == null ? null : status.toUpperCase(java.util.Locale.ROOT));
                normalized.add(new Envelope(e.schemaVersion(), e.connectionId(), e.runId(), e.chunkSeq(), e.chunkKey(),
                        e.ordinal(), e.rawRef(), e.locator(), e.sourceRevision(), e.fields(), values, e.originalFields()));
            }
            if (json.bytes(normalized).length > RAW_LIMIT) throw envelopeLimit();
        }
        return projected;
    }

    private static IngestionFailure envelopeLimit() {
        return new IngestionFailure(422, "DF_INPUT_LIMIT", "DF_ENVELOPE_LIMIT");
    }
    private static List<Chunk> chunks(int count) {
        var chunks = new ArrayList<Chunk>();
        for (int seq = 0; seq < (count + 19) / 20; seq++) {
            chunks.add(new Chunk(seq, UUID.randomUUID(), seq * 20 + 1, Math.min(count, (seq + 1) * 20)));
        }
        return chunks;
    }

    Parsed parse(JdbcIngestionAuthority.Connection connection, byte[] bytes, Format format) {
        Parsed parsed = parser.parse(bytes, format);
        if (parsed.rootMetadata() != null && (!connection.sourceSystem().equals(parsed.rootMetadata().get("taskSystemId").asString())
                || !connection.project().equals(parsed.rootMetadata().get("projectId").asString()))) {
            throw new IngestionFailure(422, "DF_FILE_FORMAT", "SOURCE_BINDING_MISMATCH");
        }
        return parsed;
    }

    byte[] readRaw(JdbcIngestionAuthority.Connection connection, UUID raw, String hash,
                   AtomicReference<ImmutableRawStore.LeasedBlob> lease) {
        try {
            var held = store.lease(connection.scopeId(), raw); lease.set(held); return held.read(hash);
        } catch (IOException failure) { throw new IngestionFailure(409, "DF_MISSING_CONTENT"); }
    }

    static void close(ImmutableRawStore.LeasedBlob lease) {
        if (lease != null) try { lease.close(); }
        catch (IOException failed) { throw IngestionFailure.unavailable(); }
    }
}
