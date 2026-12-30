package vn.utbridora.dataflow.persistence;

import org.springframework.dao.support.DataAccessUtils;
import org.springframework.jdbc.core.JdbcTemplate;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

/** Scoped command binding and observation metadata reads. No overwrite or generic update is exposed. */
public final class SyncRepository {
    public enum Action { CREATE, UPDATE_DRAFT }
    public enum CommandState { REQUESTED, DELIVERED, SYNC_PENDING, SYNC_FAILED, UNVERIFIED }
    public enum ObservationKind { DELIVERY, CURRENT, SUBMITTED, REVIEW, SYNC_FAILURE }
    public enum EffectOutcome { COMMITTED, NOT_COMMITTED, UNVERIFIED }

    public record Command(UUID commandId, UUID snapshotId, long snapshotVersion, Action action,
                          UUID expectedReportId, Long expectedReportVersion, String binding,
                          String payloadHash, CommandState state, int attempts, long version) {}
    public record Observation(UUID id, ObservationKind kind, UUID reportId, Integer revisionNo,
                              Long entityVersion, String payloadHash, Instant capturedAt,
                              EffectOutcome effectOutcome) {}

    private final JdbcTemplate jdbc;

    public SyncRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public Optional<Command> findCommand(CaseScopeKey scope, UUID commandId) {
        return DataAccessUtils.optionalResult(jdbc.query("""
                SELECT command_id, snapshot_id, snapshot_version, action, expected_report_id, expected_report_version,
                       command_binding, payload_hash, command_state, attempt_count, version
                FROM report_sync
                WHERE scope_key = ? AND command_unique_id = ? AND record_kind = 'COMMAND'
                """, (row, index) -> new Command(PersistenceRow.uuid(row, "command_id"),
                PersistenceRow.uuid(row, "snapshot_id"), row.getLong("snapshot_version"),
                Action.valueOf(row.getString("action")), PersistenceRow.uuid(row, "expected_report_id"),
                row.getObject("expected_report_version", Long.class), row.getString("command_binding"),
                row.getString("payload_hash"), CommandState.valueOf(row.getString("command_state")),
                row.getInt("attempt_count"), row.getLong("version")), scope.value(), commandId.toString()));
    }

    public Optional<Observation> findObservation(CaseScopeKey scope, String observationKey) {
        return DataAccessUtils.optionalResult(jdbc.query("""
                SELECT id, record_kind, report_ref, revision_no, entity_version, payload_hash, captured_at, effect_outcome
                FROM report_sync WHERE scope_key = ? AND sync_key = ? AND record_kind <> 'COMMAND'
                """, (row, index) -> {
            String outcome = row.getString("effect_outcome");
            return new Observation(PersistenceRow.uuid(row, "id"), ObservationKind.valueOf(row.getString("record_kind")),
                    PersistenceRow.uuid(row, "report_ref"), row.getObject("revision_no", Integer.class),
                    row.getObject("entity_version", Long.class), row.getString("payload_hash"),
                    PersistenceRow.utc(row, "captured_at"), outcome == null ? null : EffectOutcome.valueOf(outcome));
        }, scope.value(), observationKey));
    }
}
