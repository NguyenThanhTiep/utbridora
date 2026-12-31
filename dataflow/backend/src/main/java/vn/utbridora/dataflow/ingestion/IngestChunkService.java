package vn.utbridora.dataflow.ingestion;

import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.JsonNode;
import vn.utbridora.dataflow.security.CurrentServiceGrants.VerifiedRequest;
import vn.utbridora.dataflow.security.ServiceOperation;

import java.time.Clock;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;

import static vn.utbridora.dataflow.ingestion.IngestionContracts.*;

public final class IngestChunkService {
    public record Dispatch(Mode mode, UUID runId, Integer chunkSeq, UUID key) {
        public Dispatch {
            if (mode == null || runId == null || key == null
                    || (mode == Mode.MANIFEST_CHECK ? chunkSeq != null || !key.equals(runId)
                    : chunkSeq == null || chunkSeq < 0 || chunkSeq >= 10)) throw IngestionFailure.schema();
        }
    }

    private final IngestionRepository repository;
    private final JdbcIngestionAuthority authority;
    private final RawPreparationService rawService;
    private final LexicalEnvelopeFactory envelopes;
    private final ManifestValidator validator;
    private final CoreRowClassifier classifier;
    private final IngestionJson json;
    private final Clock clock;
    private final ReceiptReplayPolicy replayPolicy;
    private final TransactionTemplate transactions;
    private final java.util.function.Consumer<VerifiedRequest> afterNewChunk;

    public IngestChunkService(IngestionRepository repository, JdbcIngestionAuthority authority, RawPreparationService rawService,
                              LexicalEnvelopeFactory envelopes, ManifestValidator validator, CoreRowClassifier classifier,
                              IngestionJson json, Clock clock, DataSourceTransactionManager manager) {
        this(repository,authority,rawService,envelopes,validator,classifier,json,clock,manager,request -> {});
    }
    public IngestChunkService(IngestionRepository repository, JdbcIngestionAuthority authority, RawPreparationService rawService,
                              LexicalEnvelopeFactory envelopes, ManifestValidator validator, CoreRowClassifier classifier,
                              IngestionJson json, Clock clock, DataSourceTransactionManager manager,java.util.function.Consumer<VerifiedRequest> afterNewChunk) {
        this.repository = repository; this.authority = authority; this.rawService = rawService; this.envelopes = envelopes;
        this.validator = validator; this.classifier = classifier; this.json = json; this.clock = clock;
        this.replayPolicy = new ReceiptReplayPolicy(clock);
        transactions = RawPreparationService.transactions(repository, manager);
        this.afterNewChunk=java.util.Objects.requireNonNull(afterNewChunk);
    }

    public Object ingest(VerifiedRequest request, Dispatch dispatch, byte[] bytes) {
        if (request == null || request.target().operation() != ServiceOperation.INGEST_CHUNK) {
            throw new IngestionFailure(403, "DF_PERMISSION_DENIED");
        }
        var lease = new AtomicReference<ImmutableRawStore.LeasedBlob>();
        try {
            return transactions.execute(status -> {
                boolean chunkMode = dispatch.mode() == Mode.CHUNK;
                var connection = authority.lockRoot(request, chunkMode);
                var run = repository.run(connection, dispatch.runId(), chunkMode);
                if (run == null) throw new IngestionFailure(404, "DF_PERMISSION_DENIED");
                var raw = repository.raw(connection, run);
                repository.checkPrepareReceipt(connection, run, raw);
                if (run.count() == null) throw IngestionFailure.manifest();
                byte[] retained = rawService.readRaw(connection, raw.id(), raw.hash(), lease);
                Parsed nativeFile = rawService.parse(connection, retained, raw.format());
                var all = envelopes.create(connection.id(), run.id(), raw.ref(), nativeFile, run.manifest());
                if (!chunkMode) {
                    if (!(run.state().equals("PREPARED") || run.state().equals("COMPLETE") && run.count() == 0)) {
                        throw IngestionFailure.manifest();
                    }
                    validator.validate(bytes, Mode.MANIFEST_CHECK, all);
                    return new ManifestAck("MANIFEST_CHECK", "VALIDATED", connection.id(), run.id(), run.count(), run.chunks());
                }
                int seq = dispatch.chunkSeq();
                if (seq >= run.manifest().chunks().size()) throw IngestionFailure.manifest();
                Chunk chunk = run.manifest().chunks().get(seq);
                if (!chunk.key().equals(dispatch.key())) throw IngestionFailure.manifest();
                List<Envelope> expected = all.subList(chunk.firstOrdinal() - 1, chunk.lastOrdinal());
                JsonNode body = validator.read(bytes, Mode.CHUNK);
                validator.validateBinding(body, expected);
                String hash = json.hash(body);
                // Authorization and immutable binding precede receipt replay; current run state only governs a NEW effect.
                ChunkReceipt prior = repository.receipt(connection, run, seq, dispatch.key(), hash);
                validator.validateParsed(body, Mode.CHUNK, expected);
                if (prior != null) {
                    replayPolicy.requireAvailable(repository.receiptCommittedAt(connection, run, seq));
                    return prior;
                }
                if (run.state().equals("COMPLETE")) {
                    throw new IngestionFailure(409, "DF_MANIFEST_CONFLICT", "MISSING_RECEIPT");
                }
                if (!List.of("PREPARED", "PARTIAL").contains(run.state())) throw IngestionFailure.manifest();
                int accepted = 0, duplicate = 0, invalid = 0;
                // New validator semantics never reuse a G3 processing result. Receipt replay above stays immutable.
                String signature = ProcessingSignatures.current(run.manifest().processingSignature(),run.ruleVersion(),connection.mappingVersion());
                boolean wrongSubject = false;
                for (int ordinal = chunk.firstOrdinal(); ordinal <= chunk.lastOrdinal(); ordinal++) {
                    NativeRecord record = nativeFile.records().get(ordinal - 1);
                    var occurrence = repository.occurrence(connection, run, ordinal);
                    JsonNode stored = occurrence.original();
                    if (!stored.isObject() || !stored.path("native").equals(record.original())
                            || !stored.path("csvCells").equals(json.mapper.valueToTree(record.originalCells()))) {
                        throw IngestionFailure.manifest();
                    }
                    var result = classifier.classifyCurrent(connection, nativeFile, record, alias -> repository.identity(connection, alias));
                    for (JsonNode error : result.errors()) if (error.path("code").asString().equals("DF_WRONG_SUBJECT")) wrongSubject = true;
                    if (!result.valid()) {
                        repository.result(connection, null, occurrence.id(), signature, null, null, null, null, null, result.errors(), result.warnings());
                        repository.finalizeOccurrence(connection, run, occurrence, null, "INVALID"); invalid++;
                        continue;
                    }
                    String payloadHash = CanonicalSourcePayload.hash(json,connection,record.original());
                    UUID version = repository.sourceVersion(connection, result.externalId(), result.revision(), payloadHash);
                    boolean existed = version != null;
                    if (!existed) version = repository.insertSourceVersion(connection, result.externalId(), result.revision(), payloadHash);
                    if (!repository.resultExists(connection, version, signature)) {
                        repository.result(connection, version, occurrence.id(), signature, result.workRef(), result.title(),
                                result.status(), result.workDate(), result.activity(), result.errors(), result.warnings());
                    }
                    repository.finalizeOccurrence(connection, run, occurrence, version, existed ? "DUPLICATE" : "VALID");
                    if (existed) duplicate++; else accepted++;
                }
                ChunkReceipt receipt = repository.commitChunk(connection, run, chunk, hash, accepted, duplicate, invalid);
                repository.bumpRoot(connection);
                repository.audit(connection, request.clientId(), request.correlationId(), run.id(), "INGEST_CHUNK_COMMITTED",
                        "CHUNK_" + seq, clock.instant());
                repository.audit(connection, request.clientId(), request.correlationId(), run.id(), "VALIDATION_COMPLETED",
                        "CHUNK_" + seq, clock.instant());
                if (wrongSubject) repository.audit(connection, request.clientId(), request.correlationId(), run.id(), "SCOPE_VALIDATION_FAILED",
                        "CHUNK_" + seq, clock.instant());
                afterNewChunk.accept(request);
                return receipt;
            });
        } finally { RawPreparationService.close(lease.get()); }
    }
}
