package vn.utbridora.dataflow.retention;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Objects;
import java.util.UUID;
import java.util.function.Supplier;

import static vn.utbridora.dataflow.retention.ManagedRawFiles.Blob;

/** Metadata reads, parent locks and append-only audit on the independent DataFlow database. */
public final class JdbcRawCleanupMetadata implements OrphanCleanupService.Metadata {
    private final JdbcTemplate jdbc;
    private final TransactionTemplate transactions;

    public JdbcRawCleanupMetadata(JdbcTemplate jdbc, DataSourceTransactionManager manager) {
        this.jdbc = Objects.requireNonNull(jdbc);
        if (jdbc.getDataSource() == null || jdbc.getDataSource() != manager.getDataSource()) {
            throw new IllegalArgumentException("Cleanup requires one verified DataFlow datasource");
        }
        transactions = new TransactionTemplate(manager);
        transactions.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        transactions.setIsolationLevel(TransactionDefinition.ISOLATION_REPEATABLE_READ);
        transactions.setTimeout(10);
    }

    @Override public <T> T withScopeLocks(UUID scopeId, Supplier<T> action) {
        // Shared parent locks fence publisher FOR UPDATE without granting metadata writes.
        return transactions.execute(status -> {
            List<String> roots = jdbc.queryForList("""
                    SELECT id FROM source_connection
                    WHERE scope_key=? AND id=? AND kind='CASE_SCOPE' FOR SHARE
                    """, String.class, scopeId.toString(), scopeId.toString());
            if (roots.size() != 1) throw new IllegalStateException("Unknown cleanup scope");
            jdbc.queryForList("SELECT id FROM ingestion_batch WHERE scope_key=? ORDER BY id FOR SHARE",
                    String.class, scopeId.toString());
            return action.get();
        });
    }

    @Override public boolean hasInFlightWork(UUID scopeId) {
        Integer runs = jdbc.queryForObject("""
                SELECT COUNT(*) FROM ingestion_batch
                WHERE scope_key=? AND state IN ('PREPARING','PREPARED','PARTIAL')
                """, Integer.class, scopeId.toString());
        Integer commands = jdbc.queryForObject("""
                SELECT COUNT(*) FROM report_sync WHERE scope_key=? AND record_kind='COMMAND'
                  AND command_state IN ('REQUESTED','SYNC_PENDING','UNVERIFIED','SYNC_FAILED')
                """, Integer.class, scopeId.toString());
        return runs == null || runs > 0 || commands == null || commands > 0;
    }

    @Override public boolean hasReference(Blob blob) {
        String id = blob.blobId().toString(), ref = blob.reference();
        Integer direct = jdbc.queryForObject("""
                SELECT COUNT(*) FROM source_record
                WHERE id=? OR raw_ref=? OR raw_ref=?
                """, Integer.class, id, ref, "raw/" + ref);
        Integer receipt = jdbc.queryForObject("SELECT COUNT(*) FROM ingest_receipt WHERE response_ref=?",
                Integer.class, id);
        Integer manifest = jdbc.queryForObject("""
                SELECT COUNT(*) FROM ingestion_batch
                WHERE JSON_SEARCH(manifest,'one',?) IS NOT NULL
                   OR JSON_SEARCH(manifest,'one',?) IS NOT NULL
                   OR JSON_SEARCH(manifest,'one',?) IS NOT NULL
                """, Integer.class, id, ref, "raw/" + ref);
        Integer frozen = jdbc.queryForObject("""
                SELECT COUNT(*) FROM confirmed_weekly_snapshot
                WHERE JSON_SEARCH(JSON_ARRAY(input_vector,applied_vector,selected_works,selected_results,
                       evidence_manifest,decisions,coverage,warnings,evidence_file_ids),'one',?) IS NOT NULL
                   OR JSON_SEARCH(JSON_ARRAY(input_vector,applied_vector,selected_works,selected_results,
                       evidence_manifest,decisions,coverage,warnings,evidence_file_ids),'one',?) IS NOT NULL
                   OR JSON_SEARCH(JSON_ARRAY(input_vector,applied_vector,selected_works,selected_results,
                       evidence_manifest,decisions,coverage,warnings,evidence_file_ids),'one',?) IS NOT NULL
                """, Integer.class, id, ref, "raw/" + ref);
        return direct == null || direct > 0 || receipt == null || receipt > 0
                || manifest == null || manifest > 0 || frozen == null || frozen > 0;
    }

    @Override public void auditQuarantine(Blob blob, Instant observedAt) {
        audit(blob, observedAt, "RAW_ORPHAN_QUARANTINED", "QUARANTINED");
    }

    @Override public void auditRestore(Blob blob, Instant observedAt) {
        audit(blob, observedAt, "RAW_ORPHAN_RESTORED", "RESTORED");
    }

    private void audit(Blob blob, Instant instant, String event, String state) {
        Timestamp at = Timestamp.from(instant);
        int changed = jdbc.update("""
                INSERT INTO audit_log(id,scope_key,version,created_at,updated_at,event_key,event_type,actor_type,
                  actor_ref,resource_kind,resource_ref,correlation_id,reason,new_state,event_at,outcome)
                VALUES (?,?,1,?,?,?,?,?,?,?,?,?,?,?,?,?)
                """, UUID.randomUUID().toString(), blob.scopeId().toString(), at, at,
                UUID.randomUUID().toString(), event, "SERVICE", "DATAFLOW_RETENTION",
                "RAW_FILE", blob.blobId().toString(), UUID.randomUUID().toString(),
                "UNREFERENCED_AFTER_SEVEN_DAY_GRACE", state, at, "SUCCESS");
        if (changed != 1) throw new IllegalStateException("Cleanup audit was not persisted");
    }
}

