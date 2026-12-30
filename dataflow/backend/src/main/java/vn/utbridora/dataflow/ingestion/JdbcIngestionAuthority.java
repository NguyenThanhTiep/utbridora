package vn.utbridora.dataflow.ingestion;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import vn.utbridora.dataflow.security.CurrentServiceGrants;
import vn.utbridora.dataflow.security.ServiceOperation;
import vn.utbridora.dataflow.security.ServiceSecurityProperties;

import java.time.Clock;
import java.time.LocalDate;
import java.util.List;
import java.util.Objects;
import java.util.UUID;

import static vn.utbridora.dataflow.security.CurrentServiceGrants.*;

/** Current DataFlow connection grants only; gateway authority remains fail-closed until its own provider exists. */
public final class JdbcIngestionAuthority implements CurrentServiceGrants {
    public record Connection(UUID scopeId, UUID id, UUID subject, UUID caseId, UUID termId, UUID schoolId,
                             UUID enterpriseId, LocalDate week, String kind, String sourceSystem,
                             String project, String schema, String ruleVersion, long rootVersion, long mappingVersion) {
        public Connection { if(mappingVersion<1)throw IngestionFailure.unavailable(); }
        public Connection(UUID scopeId, UUID id, UUID subject, UUID caseId, UUID termId, UUID schoolId,
                          UUID enterpriseId, LocalDate week, String kind, String sourceSystem,
                          String project, String schema, String ruleVersion, long rootVersion) {
            this(scopeId,id,subject,caseId,termId,schoolId,enterpriseId,week,kind,sourceSystem,project,schema,ruleVersion,rootVersion,1);
        }
    }

    private final JdbcTemplate jdbc;
    private final ServiceSecurityProperties clients;
    private final OpaqueGrantBindings bindings;
    private final Clock clock;
    private final java.util.function.Consumer<Connection> additionalAccess;

    public JdbcIngestionAuthority(JdbcTemplate jdbc, ServiceSecurityProperties clients, OpaqueGrantBindings bindings, Clock clock) {
        this(jdbc,clients,bindings,clock,c->{});
    }
    public JdbcIngestionAuthority(JdbcTemplate jdbc,ServiceSecurityProperties clients,OpaqueGrantBindings bindings,Clock clock,java.util.function.Consumer<Connection> additionalAccess){
        this.jdbc = Objects.requireNonNull(jdbc); this.clients = Objects.requireNonNull(clients);
        this.bindings = Objects.requireNonNull(bindings); this.clock = Objects.requireNonNull(clock);
        this.additionalAccess=Objects.requireNonNull(additionalAccess);
    }

    @Override public boolean permits(VerifiedRequest request) {
        try { read(request, false); return true; }
        catch (IngestionFailure denied) {
            if(denied.status()==403||denied.status()==404)return false;
            throw denied;
        }
    }

    public Connection read(VerifiedRequest request, boolean lockChild) {
        return read(request, lockChild ? " FOR UPDATE" : "");
    }

    private Connection read(VerifiedRequest request, String locking) {
        if (request == null || !(request.scope() instanceof ConnectionScope scope) || request.target() == null
                || (request.target().operation() != ServiceOperation.RAW_PREPARE
                && request.target().operation() != ServiceOperation.INGEST_CHUNK)
                || !currentCredential(request, scope.connectionId())) throw denied();
        if (!locking.isEmpty() && !TransactionSynchronizationManager.isActualTransactionActive()) {
            throw new IllegalStateException("A transaction is required for ingestion grant locking");
        }
        List<Connection> found = jdbc.query("""
                SELECT child.id,child.scope_key,child.subject_ref,child.case_ref,child.term_ref,child.school_ref,
                  child.enterprise_ref,child.week_start,child.kind,child.source_system,child.project_ref,
                  child.schema_version,child.credential_ref,root.rule_version,root.version AS root_version,root.mapping_version
                FROM source_connection child
                JOIN source_connection root ON root.id=child.scope_key AND root.scope_key=child.scope_key
                  AND root.kind='CASE_SCOPE' AND root.state='ACTIVE'
                WHERE child.id=? AND child.id<>child.scope_key AND child.parent_connection_id=root.id
                  AND child.kind IN ('JOURNAL','TASK') AND child.state='ACTIVE'
                """ + locking, (row, index) -> {
            if (!bindings.matches(row.getString("credential_ref"), request.clientId(), request.credentialId())) throw denied();
            return new Connection(UUID.fromString(row.getString("scope_key")), UUID.fromString(row.getString("id")),
                    UUID.fromString(row.getString("subject_ref")), UUID.fromString(row.getString("case_ref")),
                    UUID.fromString(row.getString("term_ref")), UUID.fromString(row.getString("school_ref")),
                    UUID.fromString(row.getString("enterprise_ref")), row.getObject("week_start", LocalDate.class),
                    row.getString("kind"), row.getString("source_system"), row.getString("project_ref"),
                    row.getString("schema_version"), row.getString("rule_version"), row.getLong("root_version"),row.getLong("mapping_version"));
        }, scope.connectionId().toString());
        if (found.size() != 1) throw new IngestionFailure(404, "DF_PERMISSION_DENIED");
        additionalAccess.accept(found.getFirst());
        return found.getFirst();
    }

    public Connection lockRoot(VerifiedRequest request) {
        return lockRoot(request, true);
    }

    public Connection lockRoot(VerifiedRequest request, boolean exclusive) {
        if (!TransactionSynchronizationManager.isActualTransactionActive()) throw new IllegalStateException("ROOT lock requires transaction");
        Connection before = read(request, false);
        String locking = exclusive ? " FOR UPDATE" : " FOR SHARE";
        var roots = jdbc.queryForList("SELECT id FROM source_connection WHERE id=? AND scope_key=? AND kind='CASE_SCOPE'" + locking,
                String.class, before.scopeId().toString(), before.scopeId().toString());
        if (roots.size() != 1) throw denied();
        Connection current = read(request, locking);
        if (!current.scopeId().equals(before.scopeId())) throw denied();
        return current;
    }

    private boolean currentCredential(VerifiedRequest request, UUID connection) {
        return clients.clients().stream().anyMatch(client -> client.enabled() && client.clientId().equals(request.clientId())
                && client.kind() == ServiceOperation.PrincipalKind.NIFI && client.operations().contains(request.target().operation())
                && client.connectionIds().contains(connection) && client.credentials().stream().anyMatch(credential ->
                credential.enabled() && credential.credentialId().equals(request.credentialId())
                        && credential.expiresAt().isAfter(clock.instant())));
    }

    private static IngestionFailure denied() { return new IngestionFailure(403, "DF_PERMISSION_DENIED"); }
}
