package vn.utbridora.dataflow.persistence;

import org.springframework.dao.support.DataAccessUtils;
import org.springframework.jdbc.core.JdbcTemplate;
import tools.jackson.databind.json.JsonMapper;
import vn.utbridora.dataflow.contract.PreviewContracts.Versions;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Scoped, immutable snapshot projection. Selection events and manifest interpretation belong to CONFIRM. */
public final class SnapshotRepository {
    public enum Kind { REPORT_READY, DECISION_ONLY }

    public record Projection(String completedWork, String difficulties, String nextPlan, List<UUID> evidenceFileIds) {
        public Projection {
            evidenceFileIds = List.copyOf(evidenceFileIds);
            if (completedWork == null || completedWork.isEmpty() || completedWork.codePointCount(0, completedWork.length()) > 10000
                    || difficulties == null || difficulties.codePointCount(0, difficulties.length()) > 5000
                    || nextPlan == null || nextPlan.isEmpty() || nextPlan.codePointCount(0, nextPlan.length()) > 5000
                    || evidenceFileIds.size() > 20) throw PersistenceJson.invalid();
        }
    }

    public record Snapshot(UUID id, LocalDate week, long version, Kind kind, Versions input, Versions applied,
                           List<UUID> selectedResultIds, Projection projection) {
        public Snapshot {
            selectedResultIds = List.copyOf(selectedResultIds);
            if (new HashSet<>(selectedResultIds).size() != selectedResultIds.size()
                    || (kind == Kind.REPORT_READY && (projection == null || selectedResultIds.isEmpty()))
                    || (kind == Kind.DECISION_ONLY && (projection != null || !selectedResultIds.isEmpty()))) {
                throw PersistenceJson.invalid();
            }
        }
    }

    private final JdbcTemplate jdbc;
    private final JsonMapper mapper;

    public SnapshotRepository(JdbcTemplate jdbc, JsonMapper mapper) {
        this.jdbc = jdbc;
        this.mapper = mapper;
    }

    public Optional<Snapshot> find(CaseScopeKey scope, UUID snapshotId) {
        return DataAccessUtils.optionalResult(jdbc.query("""
                SELECT id, week_start, snapshot_version, snapshot_kind, input_vector, applied_vector,
                       selected_results, completed_work, difficulties, next_plan, evidence_file_ids
                FROM confirmed_weekly_snapshot WHERE scope_key = ? AND id = ?
                """, this::map, scope.value(), snapshotId.toString()));
    }

    private Snapshot map(ResultSet row, int index) throws SQLException {
        Kind kind = Kind.valueOf(row.getString("snapshot_kind"));
        String completed = row.getString("completed_work");
        String difficulties = row.getString("difficulties");
        String next = row.getString("next_plan");
        String files = row.getString("evidence_file_ids");
        Projection projection = null;
        if (kind == Kind.REPORT_READY) {
            projection = new Projection(completed, difficulties, next, PersistenceJson.ids(mapper, files));
        } else if (completed != null || difficulties != null || next != null || files != null) {
            throw PersistenceJson.invalid();
        }
        return new Snapshot(PersistenceRow.uuid(row, "id"), row.getObject("week_start", LocalDate.class),
                row.getLong("snapshot_version"), kind, PersistenceJson.read(mapper, row.getString("input_vector"), Versions.class),
                PersistenceJson.read(mapper, row.getString("applied_vector"), Versions.class),
                PersistenceJson.ids(mapper, row.getString("selected_results")), projection);
    }
}
