package vn.utbridora.dataflow.persistence;

import org.springframework.dao.support.DataAccessUtils;
import org.springframework.jdbc.core.JdbcTemplate;
import tools.jackson.databind.json.JsonMapper;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

/** Immutable read only. The caller obtains current authority and ROOT/run locks first. */
public final class ReceiptRepository {
    public enum Kind { PREPARE, CHUNK }
    public enum State { PREPARED, COMMITTED, FILE_ERROR }

    public record ChunkReceipt(UUID receiptId, Kind kind, UUID connectionId, UUID runId, int chunkSeq,
                               UUID chunkKey, State state, int terminalCount, int accepted,
                               int duplicate, int invalid, RunRepository.State runState) {
        public ChunkReceipt {
            if (receiptId == null || connectionId == null || runId == null || chunkKey == null
                    || kind != Kind.CHUNK || state != State.COMMITTED || runState == null
                    || chunkSeq < 0 || chunkSeq >= 10 || terminalCount < 1 || terminalCount > 20
                    || accepted < 0 || duplicate < 0 || invalid < 0
                    || terminalCount != (long) accepted + duplicate + invalid) throw PersistenceJson.invalid();
        }
    }

    public record Receipt(UUID id, Kind kind, UUID chunkKey, String requestHash, State state, int httpStatus,
                          UUID rawFileId, ChunkReceipt chunk, Instant committedAt) {}

    private final JdbcTemplate jdbc;
    private final JsonMapper mapper;

    public ReceiptRepository(JdbcTemplate jdbc, JsonMapper mapper) {
        this.jdbc = jdbc;
        this.mapper = mapper;
    }

    public Optional<Receipt> find(CaseScopeKey scope, UUID connectionId, UUID runId, int sequence) {
        return DataAccessUtils.optionalResult(jdbc.query("""
                SELECT id, connection_id, run_id, receipt_kind, chunk_seq, chunk_key, request_hash, state, http_status,
                       response_ref, response_json, accepted_count, duplicate_count, invalid_count, terminal_count,
                       committed_at
                FROM ingest_receipt
                WHERE scope_key = ? AND connection_id = ? AND run_id = ? AND chunk_seq = ?
                """, this::map, scope.value(), connectionId.toString(), runId.toString(), sequence));
    }

    private Receipt map(ResultSet row, int index) throws SQLException {
        UUID id = PersistenceRow.uuid(row, "id");
        Kind kind = Kind.valueOf(row.getString("receipt_kind"));
        State state = State.valueOf(row.getString("state"));
        UUID key = PersistenceRow.uuid(row, "chunk_key");
        UUID raw = PersistenceRow.uuid(row, "response_ref");
        String json = row.getString("response_json");
        ChunkReceipt chunk = json == null ? null : PersistenceJson.read(mapper, json, ChunkReceipt.class);
        int sequence = row.getInt("chunk_seq");
        if (kind == Kind.PREPARE) {
            if (sequence != -1 || raw == null || chunk != null || state == State.COMMITTED) throw PersistenceJson.invalid();
        } else if (raw != null || chunk == null || state != chunk.state() || !id.equals(chunk.receiptId())
                || !key.equals(chunk.chunkKey()) || !chunk.connectionId().equals(PersistenceRow.uuid(row, "connection_id"))
                || !chunk.runId().equals(PersistenceRow.uuid(row, "run_id")) || sequence != chunk.chunkSeq()
                || chunk.accepted() != row.getInt("accepted_count") || chunk.duplicate() != row.getInt("duplicate_count")
                || chunk.invalid() != row.getInt("invalid_count") || chunk.terminalCount() != row.getInt("terminal_count")) {
            throw PersistenceJson.invalid();
        }
        return new Receipt(id, kind, key, row.getString("request_hash"), state, row.getInt("http_status"),
                raw, chunk, PersistenceRow.utc(row, "committed_at"));
    }
}
