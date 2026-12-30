package vn.utbridora.dataflow.persistence;

import org.springframework.dao.support.DataAccessUtils;
import org.springframework.jdbc.core.JdbcTemplate;
import tools.jackson.databind.json.JsonMapper;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public final class RunRepository {
    private static final String SCOPED_RUN = """
            SELECT id, file_generation, generation_no, business_week, state, manifest, version
            FROM ingestion_batch
            WHERE scope_key = ? AND connection_id = ?
            """;

    public enum State { PREPARING, PREPARED, PARTIAL, COMPLETE, QUARANTINED, FAILED }

    public record Chunk(int seq, UUID key, int firstOrdinal, int lastOrdinal) {
        public Chunk {
            if (seq < 0 || seq >= 10 || key == null || firstOrdinal < 1 || lastOrdinal < firstOrdinal
                    || lastOrdinal > 200 || lastOrdinal - firstOrdinal >= 20) throw PersistenceJson.invalid();
        }
    }

    public record Manifest(UUID fileGeneration, UUID rawFileId, Integer recordCount, boolean eof,
                           String processingSignature, List<Chunk> chunks) {
        public Manifest {
            chunks = List.copyOf(chunks);
            if (fileGeneration == null || chunks.size() > 10 || (recordCount != null
                    && (recordCount < 0 || recordCount > 200 || chunks.size() != (recordCount + 19) / 20))) {
                throw PersistenceJson.invalid();
            }
        }
    }

    public record Run(UUID id, UUID generation, long generationNo, LocalDate week, State state,
                      Manifest manifest, long version) {}

    private final JdbcTemplate jdbc;
    private final JsonMapper mapper;

    public RunRepository(JdbcTemplate jdbc, JsonMapper mapper) {
        this.jdbc = jdbc;
        this.mapper = mapper;
    }

    public Optional<Run> findGeneration(CaseScopeKey scope, UUID connectionId, UUID generation) {
        return DataAccessUtils.optionalResult(jdbc.query(SCOPED_RUN + " AND file_generation = ?", this::map,
                scope.value(), connectionId.toString(), generation.toString()));
    }

    public Optional<Run> latestComplete(CaseScopeKey scope, UUID connectionId) {
        return DataAccessUtils.optionalResult(jdbc.query(
                SCOPED_RUN + " AND state = 'COMPLETE' ORDER BY generation_no DESC LIMIT 1",
                this::map, scope.value(), connectionId.toString()));
    }

    private Run map(ResultSet row, int index) throws SQLException {
        UUID generation = PersistenceRow.uuid(row, "file_generation");
        Manifest manifest = PersistenceJson.read(mapper, row.getString("manifest"), Manifest.class);
        State state = State.valueOf(row.getString("state"));
        if (!generation.equals(manifest.fileGeneration())) throw PersistenceJson.invalid();
        if ((state == State.PREPARED || state == State.PARTIAL || state == State.COMPLETE)
                && (!manifest.eof() || manifest.rawFileId() == null || manifest.recordCount() == null
                    || manifest.processingSignature() == null || manifest.processingSignature().isBlank())) {
            throw PersistenceJson.invalid();
        }
        return new Run(PersistenceRow.uuid(row, "id"), generation, row.getLong("generation_no"),
                row.getObject("business_week", LocalDate.class), state, manifest, row.getLong("version"));
    }
}
