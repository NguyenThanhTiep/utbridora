package vn.utbridora.dataflow.retention;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;

import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.SQLException;
import java.sql.SQLNonTransientConnectionException;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.Map;
import java.util.Properties;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.Supplier;

import static org.junit.jupiter.api.Assertions.*;
import static vn.utbridora.dataflow.retention.ManagedRawFiles.*;
import static vn.utbridora.dataflow.retention.OrphanCleanupService.*;

@EnabledIfEnvironmentVariable(named = "DF_G2C_RETENTION_IT", matches = "true")
class OrphanCleanupMySqlIT {
    private final UUID scope = UUID.randomUUID(), subject = UUID.randomUUID(), caseId = UUID.randomUUID();
    private final UUID term = UUID.randomUUID(), school = UUID.randomUUID(), enterprise = UUID.randomUUID();
    private final UUID child = UUID.randomUUID(), run = UUID.randomUUID(), generation = UUID.randomUUID();
    private final Blob blob = new Blob(scope, UUID.randomUUID());
    private static final String HASH = "a".repeat(64);
    private static final LocalDate WEEK = LocalDate.parse("2026-12-21");
    private JdbcTemplate admin, jdbc;
    private JdbcRawCleanupMetadata metadata;
    private ManagedRawFiles files;
    private Path root, active;
    private Clock clock;

    @BeforeEach void setup() throws Exception {
        admin = new JdbcTemplate(new VerifiedSource("df_migrator", required("DF_G2C_MIGRATION_PASSWORD")));
        jdbc = new JdbcTemplate(new VerifiedSource("df_cleanup_operator", required("DF_G2C_RETENTION_PASSWORD")));
        metadata = new JdbcRawCleanupMetadata(jdbc, new DataSourceTransactionManager(jdbc.getDataSource()));
        String currentVersion = admin.queryForObject("SELECT version FROM flyway_schema_history WHERE success=1 ORDER BY installed_rank DESC LIMIT 1", String.class);
        assertEquals("3", currentVersion);
        Path parent = Path.of("target/g2c-orphan-runtime").toAbsolutePath().normalize();
        Files.createDirectories(parent);
        root = Files.createTempDirectory(parent, "owned-");
        Files.writeString(root.resolve(".dataflow-owner"), required("DF_G2C_SERVER_UUID"));
        Files.createDirectory(root.resolve(scope.toString()));
        active = root.resolve(blob.reference());
        Files.writeString(active, "synthetic orphan cleanup fixture");
        files = new ManagedRawFiles(root, UUID.fromString(required("DF_G2C_SERVER_UUID")));
        Snapshot snapshot = files.snapshot(blob);
        Instant newest = snapshot.createdAt().isAfter(snapshot.modifiedAt()) ? snapshot.createdAt() : snapshot.modifiedAt();
        clock = Clock.fixed(newest.plus(Duration.ofDays(8)), ZoneOffset.UTC);
        admin.update("""
                INSERT INTO source_connection(id,scope_key,kind,subject_ref,case_ref,term_ref,school_ref,enterprise_ref,
                  week_start,schema_version,candidate_version,mapping_version,link_version,coverage_version,rule_version)
                VALUES (?,?,'CASE_SCOPE',?,?,?,?,?,?,'1',0,0,0,0,'r1')
                """, scope.toString(), scope.toString(), subject.toString(), caseId.toString(), term.toString(),
                school.toString(), enterprise.toString(), WEEK);
    }

    private OrphanCleanupService service() { return new OrphanCleanupService(files, metadata, clock); }

    @Test void sharedParentFenceBlocksPublisherWithoutUpdatePrivilege() throws Exception {
        assertTrue(metadata.withScopeLocks(scope, () -> {
            SQLException denied = assertThrows(SQLException.class, this::publisherRootLock);
            assertEquals(3572, denied.getErrorCode(), "NOWAIT must observe the held shared ROOT lock");
            return true;
        }));
        assertEquals(1, publisherRootLock(), "publisher lock must become available after cleanup transaction");
        assertTrue(Files.exists(active));
        assertEquals(0, audits());
        System.out.println("DF_G2C_CLEANUP parentSharedFence=3572 releasedAfterCommit=true metadataUpdateGrant=false");
    }

    private int publisherRootLock() throws SQLException {
        try (Connection connection = admin.getDataSource().getConnection()) {
            connection.setAutoCommit(false);
            try (var statement = connection.prepareStatement(
                    "SELECT id FROM source_connection WHERE scope_key=? AND id=? FOR UPDATE NOWAIT")) {
                statement.setString(1, scope.toString()); statement.setString(2, scope.toString());
                try (var rows = statement.executeQuery()) { return rows.next() ? 1 : 0; }
            } finally { connection.rollback(); }
        }
    }

    @Test void migrationAndCrossScopeContractsRemainValidOnRetainedSchema() {
        var target = new vn.utbridora.dataflow.persistence.DataflowDatabaseTarget("127.0.0.1",
                Integer.parseInt(required("DF_G2C_PORT")), "utb_dataflow_demo", UUID.fromString(required("DF_G2C_SERVER_UUID")));
        var migrations = new vn.utbridora.dataflow.persistence.DataflowMigrations(target, required("DF_G2C_MIGRATION_PASSWORD"));
        assertEquals(0, migrations.validateAndCheckNoReplay());
        assertThrows(IllegalStateException.class, migrations::migrateFresh, "populated schema must never be treated as fresh");
        seedRun(blob.blobId(), "COMPLETE");
        var own = new vn.utbridora.dataflow.persistence.CaseScopeKey(scope);
        var wrong = new vn.utbridora.dataflow.persistence.CaseScopeKey(UUID.randomUUID());
        var connections = new vn.utbridora.dataflow.persistence.ConnectionRepository(jdbc);
        assertTrue(connections.findRoot(own).isPresent());
        assertTrue(connections.findChild(own, child).isPresent());
        assertTrue(connections.findChild(wrong, child).isEmpty());
        var runs = new vn.utbridora.dataflow.persistence.RunRepository(jdbc,
                tools.jackson.databind.json.JsonMapper.builder()
                        .enable(tools.jackson.databind.DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES,
                                tools.jackson.databind.DeserializationFeature.FAIL_ON_TRAILING_TOKENS,
                                tools.jackson.databind.DeserializationFeature.FAIL_ON_NULL_FOR_PRIMITIVES,
                                tools.jackson.databind.DeserializationFeature.FAIL_ON_MISSING_CREATOR_PROPERTIES)
                        .disable(tools.jackson.databind.MapperFeature.ALLOW_COERCION_OF_SCALARS).build());
        assertEquals(run, runs.latestComplete(own, child).orElseThrow().id());
        assertTrue(runs.latestComplete(wrong, child).isEmpty());
        assertEquals(3, admin.queryForObject("SELECT COUNT(*) FROM flyway_schema_history WHERE success=1", Integer.class));
        String cipher = jdbc.queryForObject("SHOW SESSION STATUS LIKE 'Ssl_cipher'", (row, index) -> row.getString(2));
        assertNotNull(cipher); assertFalse(cipher.isBlank());
        System.out.println("DF_G2C_REGRESSION flywayValidated=true secondMigrate=0 populatedFreshDenied=true crossScopeEmpty=true tls=" + cipher);
    }

    @Test void deletesOnlyOldOrphanAfterRealAuditCommit() throws Exception {
        assertTrue(metadata.withScopeLocks(scope, () -> true), "real metadata lock contract");
        assertEquals(Outcome.DELETED, service().clean(blob).outcome());
        assertFalse(Files.exists(active));
        assertEquals(1, audits());
        assertEquals("RAW_ORPHAN_QUARANTINED", admin.queryForObject(
                "SELECT event_type FROM audit_log WHERE scope_key=?", String.class, scope.toString()));
        assertEquals("SERVICE", admin.queryForObject(
                "SELECT actor_type FROM audit_log WHERE scope_key=?", String.class, scope.toString()));
        assertTrue(service().sweep(10).isEmpty());
        assertEquals(1, audits());
        System.out.println("DF_G2C_CLEANUP deletedOrphan=true audit=1 retryEffects=0 syntheticClockDays=8");
    }

    @Test void preservesRawMetadataAndPrepareReceiptNeededForReplay() {
        seedRun(blob.blobId(), "COMPLETE");
        admin.update("""
                INSERT INTO source_record(id,scope_key,connection_id,record_kind,run_id,raw_hash,raw_ref,generation,
                  file_name,source_format,byte_size,original_headers,availability)
                VALUES (?,?,?,'RAW_FILE',?,?,?,?,?,'CSV',32,'["journalId"]','AVAILABLE')
                """, blob.blobId().toString(), scope.toString(), child.toString(), run.toString(),
                HASH, blob.reference(), generation.toString(), "synthetic.csv");
        admin.update("""
                INSERT INTO ingest_receipt(id,scope_key,connection_id,run_id,receipt_kind,chunk_seq,chunk_key,
                  request_hash,state,http_status,response_ref,committed_at)
                VALUES (?,?,?,?,'PREPARE',-1,?,?,'PREPARED',200,?,UTC_TIMESTAMP(6))
                """, UUID.randomUUID().toString(), scope.toString(), child.toString(), run.toString(),
                UUID.randomUUID().toString(), HASH, blob.blobId().toString());
        assertEquals(Outcome.REFERENCED, service().clean(blob).outcome());
        assertTrue(Files.exists(active));
        assertEquals(1, admin.queryForObject("SELECT COUNT(*) FROM ingest_receipt WHERE scope_key=?", Integer.class, scope.toString()));
        assertEquals("AVAILABLE", admin.queryForObject("SELECT availability FROM source_record WHERE id=?", String.class, blob.blobId().toString()));
        assertEquals(0, audits());
        System.out.println("DF_G2C_CLEANUP replayReference=RETAINED receiptUnchanged=true");
    }

    @Test void pendingCommandHoldsOtherwiseUnreferencedBlob() {
        UUID snapshot = snapshot(false);
        UUID command = UUID.randomUUID();
        admin.update("""
                INSERT INTO report_sync(id,scope_key,record_kind,snapshot_id,snapshot_version,sync_key,payload_hash,
                  command_id,command_state,action,attempt_count)
                VALUES (?,?,'COMMAND',?,1,?,?,?,'REQUESTED','CREATE',1)
                """, UUID.randomUUID().toString(), scope.toString(), snapshot.toString(), "COMMAND:" + command, HASH, command.toString());
        assertEquals(Outcome.IN_FLIGHT, service().clean(blob).outcome());
        assertTrue(Files.exists(active));
        assertEquals(0, audits());
    }

    @Test void completedManifestReferenceIsRetainedEvenWithoutRawRow() {
        seedRun(blob.blobId(), "COMPLETE");
        assertEquals(0, admin.queryForObject("SELECT COUNT(*) FROM source_record WHERE scope_key=?", Integer.class, scope.toString()));
        assertEquals(Outcome.REFERENCED, service().clean(blob).outcome());
        assertTrue(Files.exists(active));
        assertEquals(0, audits());
    }

    @Test void frozenSnapshotReferenceIsRetainedWithoutRawRow() {
        snapshot(true);
        assertEquals(Outcome.REFERENCED, service().clean(blob).outcome());
        assertTrue(Files.exists(active));
        assertEquals(0, audits());
    }

    @Test void publisherLeaseIsCheckedUnderRealParentLocks() throws Exception {
        try (var held = files.tryLease(blob).orElseThrow()) {
            assertEquals(Outcome.LEASE_BUSY, service().clean(blob).outcome());
            assertTrue(Files.exists(active));
            assertEquals(0, audits());
        }
    }

    @Test void missingAuditPrivilegeRestoresQuarantineWithoutDeletingBytes() {
        var deniedJdbc = new JdbcTemplate(new VerifiedSource("df_cleanup_reader", required("DF_G2C_RETENTION_READ_PASSWORD")));
        var denied = new JdbcRawCleanupMetadata(deniedJdbc, new DataSourceTransactionManager(deniedJdbc.getDataSource()));
        var actualCode = new AtomicInteger();
        Metadata guarded = new Metadata() {
            @Override public <T> T withScopeLocks(UUID scopeId, Supplier<T> action) { return denied.withScopeLocks(scopeId, action); }
            @Override public boolean hasInFlightWork(UUID scopeId) { return denied.hasInFlightWork(scopeId); }
            @Override public boolean hasReference(Blob blob) { return denied.hasReference(blob); }
            @Override public void auditRestore(Blob blob, Instant at) { denied.auditRestore(blob, at); }
            @Override public void auditQuarantine(Blob blob, Instant at) {
                assertTrue(files.isQuarantined(blob), "filesystem stage must precede denied audit");
                try { denied.auditQuarantine(blob, at); }
                catch (DataAccessException failure) {
                    actualCode.set(assertInstanceOf(SQLException.class, failure.getMostSpecificCause()).getErrorCode());
                    throw failure;
                }
            }
        };
        var result = new OrphanCleanupService(files, guarded, clock).clean(blob);
        assertEquals(Outcome.FAILED, result.outcome());
        assertTrue(actualCode.get() == 1142 || actualCode.get() == 1143);
        assertTrue(Files.exists(active));
        assertFalse(files.isQuarantined(blob));
        assertEquals(0, audits());
        System.out.println("DF_G2C_CLEANUP auditDenied=" + actualCode.get() + " bytesRestored=true deleted=false");
    }

    @Test void unknownScopeCannotDeleteManagedFile() throws Exception {
        Blob unknown = new Blob(UUID.randomUUID(), UUID.randomUUID());
        Files.createDirectory(root.resolve(unknown.scopeId().toString()));
        Path unknownFile = root.resolve(unknown.reference());
        Files.writeString(unknownFile, "preserve unknown scope");
        assertEquals(Outcome.FAILED, service().clean(unknown).outcome());
        assertTrue(Files.exists(unknownFile));
        assertEquals(0, audits());
    }

    private int audits() { return admin.queryForObject("SELECT COUNT(*) FROM audit_log WHERE scope_key=?", Integer.class, scope.toString()); }

    private void seedRun(UUID raw, String state) {
        admin.update("""
                INSERT INTO source_connection(id,scope_key,kind,parent_connection_id,subject_ref,case_ref,term_ref,
                  school_ref,enterprise_ref,week_start,schema_version)
                VALUES (?,?,'JOURNAL',?,?,?,?,?,?,?,'1')
                """, child.toString(), scope.toString(), scope.toString(), subject.toString(), caseId.toString(),
                term.toString(), school.toString(), enterprise.toString(), WEEK);
        String manifest = "{\"fileGeneration\":\"" + generation + "\",\"rawFileId\":\"" + raw
                + "\",\"recordCount\":0,\"eof\":true,\"processingSignature\":\"p0\",\"chunks\":[]}";
        admin.update("""
                INSERT INTO ingestion_batch(id,scope_key,connection_id,file_generation,generation_no,business_week,
                  schema_version,normalization_version,rule_version,record_count,chunk_count,eof,manifest,state)
                VALUES (?,?,?,?,1,?,'1','n1','r1',0,0,1,?,?)
                """, run.toString(), scope.toString(), child.toString(), generation.toString(), WEEK, manifest, state);
    }

    /** Defensive SQL reference fixture, not a valid CONFIRM or report handoff business scenario. */
    private UUID snapshot(boolean referencesBlob) {
        UUID id = UUID.randomUUID();
        String vector = "{\"candidateVersion\":1,\"mappingVersion\":1,\"linkVersion\":1,\"ruleVersion\":\"r1\",\"coverageVersion\":1,\"sourceVersions\":[]}";
        String evidence = referencesBlob ? "[{\"rawFileId\":\"" + blob.blobId() + "\",\"rawRef\":\"" + blob.reference() + "\"}]" : "[]";
        admin.update("""
                INSERT INTO confirmed_weekly_snapshot(id,scope_key,scope_connection_id,week_start,snapshot_version,
                  confirmation_key,request_hash,confirmed_by,confirmed_at,snapshot_kind,input_vector,applied_vector,
                  selected_works,selected_results,evidence_manifest,decisions,coverage,warnings,
                  completed_work,difficulties,next_plan,evidence_file_ids)
                VALUES (?,?,?,?,1,?,?,?,UTC_TIMESTAMP(6),?,?,?,?,?,?,?,?,?,?,?,?,?)
                """, id.toString(), scope.toString(), scope.toString(), WEEK, UUID.randomUUID().toString(), HASH,
                subject.toString(), referencesBlob ? "REPORT_READY" : "DECISION_ONLY", vector, vector,
                referencesBlob ? "[{}]" : "[]", referencesBlob ? "[\"" + UUID.randomUUID() + "\"]" : "[]", evidence,
                "{\"inputPlan\":{},\"selectionEvents\":[]}", "{}", "[]",
                referencesBlob ? "Synthetic" : null, referencesBlob ? "" : null, referencesBlob ? "Next" : null,
                referencesBlob ? "[]" : null);
        return id;
    }

    private static String required(String name) {
        String value = System.getenv(name);
        if (value == null || value.isBlank()) throw new IllegalStateException("Missing isolated G2C retention setting");
        return value;
    }

    private static final class VerifiedSource extends DriverManagerDataSource {
        private final String account, expectedUuid, url;
        private VerifiedSource(String account, String password) {
            int port = Integer.parseInt(required("DF_G2C_PORT"));
            if (port != 13308 && port != 13318 || !java.util.Set.of("df_migrator","df_cleanup_operator","df_cleanup_reader").contains(account)) {
                throw new IllegalArgumentException("Unapproved DataFlow maintenance target");
            }
            this.account = account;
            expectedUuid = UUID.fromString(required("DF_G2C_SERVER_UUID")).toString();
            url = "jdbc:mysql://127.0.0.1:" + port + "/utb_dataflow_demo?sslMode=REQUIRED&connectionTimeZone=UTC"
                    + "&forceConnectionTimeZoneToSession=true&connectTimeout=3000&socketTimeout=15000"
                    + "&allowMultiQueries=false&allowPublicKeyRetrieval=false";
            setUrl(url); setUsername(account); setPassword(password);
        }
        @Override protected Connection getConnectionFromDriver(Properties properties) throws SQLException {
            if (!url.equals(getUrl()) || !account.equals(properties.getProperty("user"))) throw new SQLNonTransientConnectionException("Target mismatch","08004");
            Connection c = super.getConnectionFromDriver(properties);
            try (var statement = c.createStatement(); var row = statement.executeQuery(
                    "SELECT @@server_uuid,DATABASE(),CURRENT_USER(),@@port")) {
                if (!row.next() || !expectedUuid.equals(row.getString(1)) || !"utb_dataflow_demo".equals(row.getString(2))
                        || !row.getString(3).startsWith(account + "@") || row.getInt(4) != 3306) {
                    throw new SQLNonTransientConnectionException("Unverified maintenance instance","08004");
                }
                return c;
            } catch (SQLException rejected) { c.close(); throw rejected; }
        }
    }
}

