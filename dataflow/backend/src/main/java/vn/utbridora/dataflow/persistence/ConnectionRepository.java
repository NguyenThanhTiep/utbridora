package vn.utbridora.dataflow.persistence;

import org.springframework.dao.support.DataAccessUtils;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;

import java.time.LocalDate;
import java.util.Optional;
import java.util.UUID;

public final class ConnectionRepository {
    private static final String SCOPED_CONNECTION = """
            SELECT id, kind, parent_connection_id, subject_ref, case_ref, term_ref, school_ref, enterprise_ref,
                   week_start, state, schema_version, version
            FROM source_connection
            WHERE scope_key = ? AND id = ?
            """;
    private static final RowMapper<Connection> CONNECTION = (row, index) -> new Connection(
            PersistenceRow.uuid(row, "id"), Kind.valueOf(row.getString("kind")),
            PersistenceRow.uuid(row, "parent_connection_id"), PersistenceRow.uuid(row, "subject_ref"),
            PersistenceRow.uuid(row, "case_ref"), PersistenceRow.uuid(row, "term_ref"),
            PersistenceRow.uuid(row, "school_ref"), PersistenceRow.uuid(row, "enterprise_ref"),
            row.getObject("week_start", LocalDate.class), State.valueOf(row.getString("state")),
            row.getString("schema_version"), row.getLong("version"));

    public enum Kind { CASE_SCOPE, JOURNAL, TASK }
    public enum State { ACTIVE, REVOKED, CLOSED }

    public record Connection(UUID id, Kind kind, UUID parentId, UUID subjectId, UUID caseId, UUID termId,
                             UUID schoolId, UUID enterpriseId, LocalDate weekStart, State state,
                             String schemaVersion, long version) {}
    public record Identity(UUID subjectId, long mappingVersion) {}

    private final JdbcTemplate jdbc;

    public ConnectionRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public Optional<Connection> findRoot(CaseScopeKey scope) {
        return DataAccessUtils.optionalResult(jdbc.query(SCOPED_CONNECTION + " AND kind = 'CASE_SCOPE'",
                CONNECTION, scope.value(), scope.value()));
    }

    public Optional<Connection> findChild(CaseScopeKey scope, UUID connectionId) {
        return DataAccessUtils.optionalResult(jdbc.query(SCOPED_CONNECTION + " AND kind IN ('JOURNAL','TASK')",
                CONNECTION, scope.value(), connectionId.toString()));
    }

    public Optional<Identity> findActiveAlias(CaseScopeKey scope, UUID connectionId, String externalAccountId) {
        return DataAccessUtils.optionalResult(jdbc.query("""
                SELECT si.subject_ref, si.mapping_version
                FROM source_identity si
                JOIN source_connection child ON child.scope_key = si.scope_key AND child.id = si.connection_id
                JOIN source_connection root ON root.scope_key = child.scope_key AND root.id = child.parent_connection_id
                WHERE si.scope_key = ? AND si.connection_id = ? AND si.active_alias_key = ?
                  AND child.state = 'ACTIVE' AND root.state = 'ACTIVE'
                """, (row, index) -> new Identity(PersistenceRow.uuid(row, "subject_ref"), row.getLong("mapping_version")),
                scope.value(), connectionId.toString(), externalAccountId));
    }

    /** A scoped repository CAS, with no exposed configuration mutation endpoint. */
    public boolean revokeRoot(CaseScopeKey scope, long expectedVersion) {
        if (expectedVersion < 1) throw new IllegalArgumentException("Invalid expected ROOT version");
        return jdbc.update("""
                UPDATE source_connection SET state = 'REVOKED', version = version + 1, updated_at = UTC_TIMESTAMP(6)
                WHERE scope_key = ? AND id = ? AND kind = 'CASE_SCOPE' AND state = 'ACTIVE' AND version = ?
                """, scope.value(), scope.value(), expectedVersion) == 1;
    }
}
