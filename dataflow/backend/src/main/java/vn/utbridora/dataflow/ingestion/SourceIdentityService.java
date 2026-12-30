package vn.utbridora.dataflow.ingestion;

import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/** Source-account identity, never the service credential alias. No fuzzy or cross-connection lookup. */
public final class SourceIdentityService {
    public enum Outcome { MATCH, UNKNOWN, WRONG_SUBJECT, UNVERIFIABLE }
    @FunctionalInterface public interface Lookup { Outcome resolve(String alias); }
    @FunctionalInterface public interface Ownership { Outcome resolve(JdbcIngestionAuthority.Connection connection,String alias); }
    private final JdbcTemplate jdbc;
    private final Ownership ownership;
    /** Compatibility path for already pinned legacy tests; application wiring supplies independent ownership explicitly. */
    public SourceIdentityService(JdbcTemplate jdbc) { this(jdbc,null); }
    public SourceIdentityService(JdbcTemplate jdbc,Ownership ownership) { this.jdbc = java.util.Objects.requireNonNull(jdbc);this.ownership=ownership; }

    public Outcome resolve(JdbcIngestionAuthority.Connection connection, String alias) {
        if (!TransactionSynchronizationManager.isActualTransactionActive()) throw IngestionFailure.unavailable();
        try {
            var rows = jdbc.queryForList("""
                    SELECT subject_ref,mapping_version FROM source_identity
                    WHERE scope_key=? AND connection_id=? AND active_alias_key=?
                      AND state='ACTIVE' AND retired_at IS NULL AND mapping_version>=1
                    FOR SHARE
                    """, connection.scopeId().toString(), connection.id().toString(), alias);
            Outcome independent=ownership==null?null:ownership.resolve(connection,alias);
            if(independent==Outcome.UNVERIFIABLE||independent==null&&ownership!=null)return Outcome.UNVERIFIABLE;
            if (rows.isEmpty()) return independent==Outcome.WRONG_SUBJECT?Outcome.WRONG_SUBJECT:Outcome.UNKNOWN;
            if (rows.size() != 1) return Outcome.UNVERIFIABLE;
            var subject = rows.getFirst().get("subject_ref");
            var version = rows.getFirst().get("mapping_version");
            if (!(subject instanceof String id) || !(version instanceof Number n) || n.longValue() < 1) return Outcome.UNVERIFIABLE;
            // DEC-003: a row contradicting fk_identity_connection_subject is an integrity failure,
            // not an authorized foreign-owner attestation. A missing alias remains UNKNOWN above.
            try { if(!connection.subject().equals(java.util.UUID.fromString(id)))return Outcome.UNVERIFIABLE;return ownership==null?Outcome.MATCH:independent==Outcome.MATCH?Outcome.MATCH:independent==Outcome.WRONG_SUBJECT?Outcome.UNVERIFIABLE:Outcome.UNKNOWN; }
            catch (IllegalArgumentException malformed) { return Outcome.UNVERIFIABLE; }
        } catch (DataAccessException failure) { throw IngestionFailure.unavailable(); }
    }
}
