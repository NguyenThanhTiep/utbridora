package vn.utbridora.dataflow.ingestion;

import org.springframework.jdbc.core.JdbcTemplate;
import tools.jackson.databind.JsonNode;

import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Objects;
import java.util.UUID;

import static vn.utbridora.dataflow.ingestion.IngestionContracts.*;

/** Scoped current locking reads: an earlier RR authorization snapshot must never hide a just-committed receipt. */
public final class IngestionRepository {
    public record Run(UUID id, UUID generation, long number, String state, Integer count, Integer chunks,
                      int terminal, int accepted, int duplicate, int invalid, Manifest manifest, String ruleVersion) {
        public Run {
            if (!generation.equals(manifest.fileGeneration()) || !Objects.equals(count, manifest.recordCount())
                    || (count == null ? chunks != null || !state.equals("QUARANTINED")
                    : !Objects.equals(chunks, manifest.chunks().size()) || terminal > count
                      || !List.of("PREPARED", "PARTIAL", "COMPLETE").contains(state)
                      || (state.equals("COMPLETE") && terminal != count))
                    || terminal != accepted + duplicate + invalid || accepted < 0 || duplicate < 0 || invalid < 0) {
                throw IngestionFailure.manifest();
            }
        }
    }
    public record Raw(UUID id, String hash, String ref, String name, Format format, String schema, LocalDate week) {}
    public record StoredOccurrence(UUID id, String state, JsonNode original) {}
    private final JdbcTemplate jdbc;
    private final IngestionJson json;
    private final SourceIdentityService identities;

    public IngestionRepository(JdbcTemplate jdbc, IngestionJson json) { this(jdbc,json,new SourceIdentityService(jdbc)); }
    public IngestionRepository(JdbcTemplate jdbc,IngestionJson json,SourceIdentityService identities){this.jdbc=jdbc;this.json=json;this.identities=java.util.Objects.requireNonNull(identities);}
    public JdbcTemplate jdbc() { return jdbc; }

    /** Read only after current authority, parent locks and immutable receipt proof have been checked. */
    public LocalDateTime receiptCommittedAt(JdbcIngestionAuthority.Connection c, Run run, int seq) {
        if (seq < -1 || seq >= 10) throw IngestionFailure.manifest();
        var rows = jdbc.query("""
                SELECT committed_at FROM ingest_receipt
                WHERE scope_key=? AND connection_id=? AND run_id=? AND chunk_seq=? AND receipt_kind=?
                FOR SHARE
                """, (row, index) -> ReceiptReplayPolicy.fromDatabase(row.getString("committed_at")),
                c.scopeId().toString(), c.id().toString(), run.id().toString(), seq, seq == -1 ? "PREPARE" : "CHUNK");
        if (rows.size() != 1) throw IngestionFailure.manifest();
        return rows.getFirst();
    }

    public Run generation(JdbcIngestionAuthority.Connection c, UUID generation) {
        return one(runQuery(c, "file_generation", generation, true));
    }

    public Run run(JdbcIngestionAuthority.Connection c, UUID run, boolean exclusive) {
        return one(runQuery(c, "id", run, exclusive));
    }

    private List<Run> runQuery(JdbcIngestionAuthority.Connection c, String column, UUID id, boolean exclusive) {
        if (!column.equals("id") && !column.equals("file_generation")) throw new IllegalArgumentException("Unapproved run key");
        return jdbc.query("""
                SELECT id,file_generation,generation_no,state,record_count,chunk_count,terminal_count,
                  accepted_count,duplicate_count,invalid_count,manifest,rule_version
                FROM ingestion_batch WHERE scope_key=? AND connection_id=? AND
                """ + column + "=?" + (exclusive ? " FOR UPDATE" : " FOR SHARE"), (row, index) ->
                new Run(UUID.fromString(row.getString("id")), UUID.fromString(row.getString("file_generation")),
                        row.getLong("generation_no"), row.getString("state"), row.getObject("record_count", Integer.class),
                        row.getObject("chunk_count", Integer.class), row.getInt("terminal_count"), row.getInt("accepted_count"),
                        row.getInt("duplicate_count"), row.getInt("invalid_count"),
                        json.mapper.readValue(row.getString("manifest"), Manifest.class), row.getString("rule_version")),
                c.scopeId().toString(), c.id().toString(), id.toString());
    }

    public Raw raw(JdbcIngestionAuthority.Connection c, Run run) {
        var rows = jdbc.query("""
                SELECT id,raw_hash,raw_ref,file_name,source_format FROM source_record
                WHERE scope_key=? AND connection_id=? AND run_id=? AND record_kind='RAW_FILE'
                FOR SHARE
                """, (row, index) -> new Raw(UUID.fromString(row.getString("id")), row.getString("raw_hash"),
                row.getString("raw_ref"), row.getString("file_name"), Format.valueOf(row.getString("source_format")), c.schema(), c.week()),
                c.scopeId().toString(), c.id().toString(), run.id().toString());
        if (rows.size() != 1 || !rows.getFirst().id().equals(run.manifest().rawFileId())) throw IngestionFailure.manifest();
        return rows.getFirst();
    }

    public void checkPrepareReceipt(JdbcIngestionAuthority.Connection c, Run run, Raw raw) {
        var rows = jdbc.queryForList("""
                SELECT state,http_status,response_ref,chunk_key,request_hash FROM ingest_receipt
                WHERE scope_key=? AND connection_id=? AND run_id=? AND chunk_seq=-1 AND receipt_kind='PREPARE'
                FOR SHARE
                """, c.scopeId().toString(), c.id().toString(), run.id().toString());
        if (rows.size() != 1 || !raw.id().toString().equals(rows.getFirst().get("response_ref"))
                || !run.generation().toString().equals(rows.getFirst().get("chunk_key"))
                || !raw.hash().equals(rows.getFirst().get("request_hash"))) throw IngestionFailure.manifest();
        boolean failed = run.count() == null;
        if (!(failed ? "FILE_ERROR" : "PREPARED").equals(rows.getFirst().get("state"))
                || ((Number) rows.getFirst().get("http_status")).intValue() != (failed ? 422 : 201)) {
            throw IngestionFailure.manifest();
        }
    }

    public long nextGeneration(JdbcIngestionAuthority.Connection c) {
        var previous = jdbc.queryForList("""
                SELECT generation_no FROM ingestion_batch WHERE scope_key=? AND connection_id=?
                ORDER BY generation_no DESC LIMIT 1 FOR UPDATE
                """, Long.class, c.scopeId().toString(), c.id().toString());
        long value = previous.isEmpty() ? 1 : previous.getFirst() + 1;
        if (value < 1 || value > 9_007_199_254_740_991L) throw IngestionFailure.manifest();
        return value;
    }

    public void insertPreparation(JdbcIngestionAuthority.Connection c, Preparation input, UUID runId, Manifest manifest,
                                  String hash, String ref, byte[] bytes, Parsed parsed, IngestionFailure fileError) {
        boolean failed = fileError != null;
        String state = failed ? "QUARANTINED" : manifest.recordCount() == 0 ? "COMPLETE" : "PREPARED";
        jdbc.update("""
                INSERT INTO ingestion_batch(id,scope_key,connection_id,file_generation,generation_no,business_week,
                  schema_version,normalization_version,rule_version,record_count,chunk_count,eof,manifest,state)
                VALUES (?,?,?,?,?,?,?,'nifi-v1',?,?,?,?,?,?)
                """, runId.toString(), c.scopeId().toString(), c.id().toString(), input.fileGeneration().toString(),
                nextGeneration(c), c.week(), input.schemaVersion(), c.ruleVersion(), manifest.recordCount(),
                failed ? null : manifest.chunks().size(), !failed, json.write(manifest), state);
        jdbc.update("""
                INSERT INTO source_record(id,scope_key,connection_id,record_kind,run_id,raw_hash,raw_ref,generation,
                  file_name,source_format,byte_size,original_headers,availability)
                VALUES (?,?,?,'RAW_FILE',?,?,?,?,?,?,?,?,'AVAILABLE')
                """, manifest.rawFileId().toString(), c.scopeId().toString(), c.id().toString(), runId.toString(),
                hash, ref, input.fileGeneration().toString(), input.fileName(), input.format().name(), bytes.length,
                parsed == null || parsed.originalHeaders() == null ? null : json.write(parsed.originalHeaders()));
        if (parsed != null) for (NativeRecord row : parsed.records()) {
            var original = json.mapper.createObjectNode(); original.set("native", row.original());
            original.set("csvCells", json.mapper.valueToTree(row.originalCells()));
            jdbc.update("""
                    INSERT INTO source_record(id,scope_key,connection_id,record_kind,run_id,raw_file_id,
                      ordinal,physical_start_line,json_pointer,original_cells,occurrence_state,source_format)
                    VALUES (?,?,?,'OCCURRENCE',?,?,?,?,?,?,'PENDING',?)
                    """, UUID.randomUUID().toString(), c.scopeId().toString(), c.id().toString(), runId.toString(),
                    manifest.rawFileId().toString(), row.ordinal(), row.locator().physicalStartLine(), row.locator().jsonPointer(),
                    json.write(original), input.format().name());
        }
        jdbc.update("""
                INSERT INTO ingest_receipt(id,scope_key,connection_id,run_id,receipt_kind,chunk_seq,chunk_key,
                  request_hash,state,http_status,response_ref,committed_at)
                VALUES (?,?,?,?,'PREPARE',-1,?,?,?,?,?,UTC_TIMESTAMP(6))
                """, UUID.randomUUID().toString(), c.scopeId().toString(), c.id().toString(), runId.toString(),
                input.fileGeneration().toString(), hash, failed ? "FILE_ERROR" : "PREPARED", failed ? 422 : 201,
                manifest.rawFileId().toString());
    }

    public ChunkReceipt receipt(JdbcIngestionAuthority.Connection c, Run run, int seq, UUID key, String requestHash) {
        var rows = jdbc.queryForList("""
                SELECT id,chunk_key,request_hash,response_json,http_status,state,terminal_count,accepted_count,
                  duplicate_count,invalid_count FROM ingest_receipt
                WHERE scope_key=? AND connection_id=? AND run_id=? AND chunk_seq=? AND receipt_kind='CHUNK'
                FOR SHARE
                """, c.scopeId().toString(), c.id().toString(), run.id().toString(), seq);
        if (rows.isEmpty()) return null;
        if (rows.size() != 1) throw IngestionFailure.manifest();
        var row = rows.getFirst();
        if (!key.toString().equals(row.get("chunk_key")) || !requestHash.equals(row.get("request_hash"))) {
            throw new IngestionFailure(409, "DF_IDEMPOTENCY_CONFLICT");
        }
        ChunkReceipt receipt = json.mapper.readValue(row.get("response_json").toString(), ChunkReceipt.class);
        if (!receipt.receiptId().toString().equals(row.get("id")) || !receipt.kind().equals("CHUNK")
                || !receipt.connectionId().equals(c.id()) || !receipt.runId().equals(run.id()) || receipt.chunkSeq() != seq
                || !receipt.chunkKey().equals(key) || !receipt.state().equals("COMMITTED")
                || !"COMMITTED".equals(row.get("state")) || ((Number) row.get("http_status")).intValue() != 200
                || receipt.terminalCount() != ((Number) row.get("terminal_count")).intValue()
                || receipt.accepted() != ((Number) row.get("accepted_count")).intValue()
                || receipt.duplicate() != ((Number) row.get("duplicate_count")).intValue()
                || receipt.invalid() != ((Number) row.get("invalid_count")).intValue()
                || receipt.terminalCount() != receipt.accepted() + receipt.duplicate() + receipt.invalid()
                || receipt.terminalCount() != run.manifest().chunks().get(seq).lastOrdinal() - seq * 20
                || !List.of("PARTIAL", "COMPLETE").contains(receipt.runState())) throw IngestionFailure.manifest();
        return receipt;
    }

    public StoredOccurrence occurrence(JdbcIngestionAuthority.Connection c, Run run, int ordinal) {
        var rows = jdbc.query("""
                SELECT id,occurrence_state,original_cells FROM source_record
                WHERE scope_key=? AND connection_id=? AND run_id=? AND raw_file_id=? AND ordinal=? AND record_kind='OCCURRENCE'
                FOR UPDATE
                """, (row, index) -> new StoredOccurrence(UUID.fromString(row.getString("id")),
                row.getString("occurrence_state"), json.mapper.readTree(row.getString("original_cells"))),
                c.scopeId().toString(), c.id().toString(), run.id().toString(), run.manifest().rawFileId().toString(), ordinal);
        if (rows.size() != 1 || !rows.getFirst().state().equals("PENDING")) throw IngestionFailure.manifest();
        return rows.getFirst();
    }

    public boolean mapped(JdbcIngestionAuthority.Connection c, String alias) {
        var identities = jdbc.queryForList("""
                SELECT id FROM source_identity
                WHERE scope_key=? AND connection_id=? AND active_alias_key=? AND subject_ref=? AND state='ACTIVE'
                FOR SHARE
                """, String.class, c.scopeId().toString(), c.id().toString(), alias, c.subject().toString());
        return identities.size() == 1;
    }

    public SourceIdentityService.Outcome identity(JdbcIngestionAuthority.Connection c, String alias) {
        return identities.resolve(c, alias);
    }

    public UUID sourceVersion(JdbcIngestionAuthority.Connection c, String external, String revision, String hash) {
        var rows = jdbc.queryForList("""
                SELECT id FROM source_record WHERE scope_key=? AND connection_id=? AND record_kind='SOURCE_VERSION'
                  AND external_id=? AND source_revision=? AND payload_hash=?
                FOR SHARE
                """, String.class, c.scopeId().toString(), c.id().toString(), external, revision, hash);
        if (rows.size() > 1) throw IngestionFailure.manifest();
        return rows.isEmpty() ? null : UUID.fromString(rows.getFirst());
    }

    public UUID insertSourceVersion(JdbcIngestionAuthority.Connection c, String external, String revision, String hash) {
        UUID id = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO source_record(id,scope_key,connection_id,record_kind,external_id,source_revision,payload_hash)
                VALUES (?,?,?,'SOURCE_VERSION',?,?,?)
                """, id.toString(), c.scopeId().toString(), c.id().toString(), external, revision, hash);
        return id;
    }

    public boolean resultExists(JdbcIngestionAuthority.Connection c, UUID version, String signature) {
        var results = jdbc.queryForList("SELECT id FROM processing_result WHERE scope_key=? AND source_version_id=? AND processing_signature=? FOR SHARE",
                String.class, c.scopeId().toString(), version.toString(), signature);
        return results.size() == 1;
    }

    public void result(JdbcIngestionAuthority.Connection c, UUID version, UUID occurrence, String signature,
                       String workRef, String title, String status, LocalDate date, Instant activity, JsonNode errors) {
        result(c, version, occurrence, signature, workRef, title, status, date, activity, errors, json.mapper.createArrayNode());
    }

    public void result(JdbcIngestionAuthority.Connection c, UUID version, UUID occurrence, String signature,
                       String workRef, String title, String status, LocalDate date, Instant activity, JsonNode errors, JsonNode warnings) {
        jdbc.update("""
                INSERT INTO processing_result(id,scope_key,target_kind,source_version_id,occurrence_id,processing_signature,
                  work_ref,title,normalized_status,work_date,activity_at,primary_status,field_errors,warning_codes)
                VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)
                """, UUID.randomUUID().toString(), c.scopeId().toString(), version == null ? "INVALID_OCCURRENCE" : "SOURCE_VERSION",
                version == null ? null : version.toString(), version == null ? occurrence.toString() : null, signature,
                workRef, title, status, date, activity == null ? null : Timestamp.from(activity),
                version == null ? "INVALID" : "UNMATCHED", json.write(errors), json.write(warnings));
    }

    public void finalizeOccurrence(JdbcIngestionAuthority.Connection c, Run run, StoredOccurrence occurrence,
                                   UUID sourceVersion, String state) {
        int changed = jdbc.update("""
                UPDATE source_record SET source_version_id=?,occurrence_state=?,version=version+1,updated_at=UTC_TIMESTAMP(6)
                WHERE scope_key=? AND connection_id=? AND run_id=? AND id=? AND occurrence_state='PENDING'
                """, sourceVersion == null ? null : sourceVersion.toString(), state,
                c.scopeId().toString(), c.id().toString(), run.id().toString(), occurrence.id().toString());
        if (changed != 1) throw IngestionFailure.manifest();
    }

    public ChunkReceipt commitChunk(JdbcIngestionAuthority.Connection c, Run run, Chunk chunk,
                                    String hash, int accepted, int duplicate, int invalid) {
        int total = accepted + duplicate + invalid;
        if (total != chunk.lastOrdinal() - chunk.firstOrdinal() + 1 || run.count() == null) throw IngestionFailure.manifest();
        boolean complete = run.terminal() + total == run.count();
        if (complete) {
            var pending = jdbc.queryForList("""
                    SELECT id FROM source_record WHERE scope_key=? AND connection_id=? AND run_id=?
                      AND record_kind='OCCURRENCE' AND occurrence_state='PENDING'
                    FOR SHARE
                    """, String.class, c.scopeId().toString(), c.id().toString(), run.id().toString());
            var priorReceipts = jdbc.queryForList("""
                    SELECT id FROM ingest_receipt WHERE scope_key=? AND connection_id=? AND run_id=? AND receipt_kind='CHUNK' FOR SHARE
                    """, String.class, c.scopeId().toString(), c.id().toString(), run.id().toString());
            if (!pending.isEmpty() || priorReceipts.size() != run.chunks() - 1) throw IngestionFailure.manifest();
        }
        String state = complete ? "COMPLETE" : "PARTIAL";
        int changed = jdbc.update("""
                UPDATE ingestion_batch SET terminal_count=terminal_count+?,accepted_count=accepted_count+?,
                  duplicate_count=duplicate_count+?,invalid_count=invalid_count+?,state=?,version=version+1,updated_at=UTC_TIMESTAMP(6)
                WHERE scope_key=? AND connection_id=? AND id=? AND state IN ('PREPARED','PARTIAL')
                  AND terminal_count=? AND terminal_count+?<=record_count
                """, total, accepted, duplicate, invalid, state, c.scopeId().toString(), c.id().toString(), run.id().toString(),
                run.terminal(), total);
        if (changed != 1) throw IngestionFailure.manifest();
        var receipt = new ChunkReceipt(UUID.randomUUID(), "CHUNK", c.id(), run.id(), chunk.seq(), chunk.key(),
                "COMMITTED", total, accepted, duplicate, invalid, state);
        String response = json.write(receipt);
        if (response.getBytes(java.nio.charset.StandardCharsets.UTF_8).length > 4096) throw IngestionFailure.unavailable();
        jdbc.update("""
                INSERT INTO ingest_receipt(id,scope_key,connection_id,run_id,receipt_kind,chunk_seq,chunk_key,request_hash,
                  state,http_status,response_json,accepted_count,duplicate_count,invalid_count,terminal_count,committed_at)
                VALUES (?,?,?,?,'CHUNK',?,?,?,'COMMITTED',200,?,?,?,?,?,UTC_TIMESTAMP(6))
                """, receipt.receiptId().toString(), c.scopeId().toString(), c.id().toString(), run.id().toString(),
                chunk.seq(), chunk.key().toString(), hash, response, accepted, duplicate, invalid, total);
        return receipt;
    }

    public void bumpRoot(JdbcIngestionAuthority.Connection c) {
        int changed = jdbc.update("""
                UPDATE source_connection SET candidate_version=candidate_version+1,coverage_version=coverage_version+1,
                  version=version+1,updated_at=UTC_TIMESTAMP(6)
                WHERE scope_key=? AND id=? AND kind='CASE_SCOPE' AND state='ACTIVE' AND version=?
                  AND candidate_version<9007199254740991 AND coverage_version<9007199254740991 AND version<9007199254740991
                """, c.scopeId().toString(), c.scopeId().toString(), c.rootVersion());
        if (changed != 1) throw new IngestionFailure(409, "DF_VERSION_CONFLICT");
    }

    public void audit(JdbcIngestionAuthority.Connection c, String client, UUID correlation, UUID resource, String event,
                      String reason, Instant at) {
        jdbc.update("""
                INSERT INTO audit_log(id,scope_key,event_key,event_type,actor_type,actor_ref,resource_kind,resource_ref,
                  correlation_id,reason,event_at,outcome)
                VALUES (?,?,?,?,'SERVICE',?,'INGESTION_RUN',?,?,?,?,?)
                """, UUID.randomUUID().toString(), c.scopeId().toString(), UUID.randomUUID().toString(), event, client,
                resource.toString(), correlation.toString(), reason, Timestamp.from(at),
                "SCOPE_VALIDATION_FAILED".equals(event) ? "FAILED" : "SUCCESS");
    }

    private static Run one(List<Run> rows) {
        if (rows.size() > 1) throw IngestionFailure.manifest();
        return rows.isEmpty() ? null : rows.getFirst();
    }
}
