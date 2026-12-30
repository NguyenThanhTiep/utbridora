package vn.utbridora.dataflow.persistence;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.JdbcTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.sql.SQLException;
import java.util.Set;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

/** Requires the operator-verified disposable G2B instance and two separate accounts. */
@EnabledIfEnvironmentVariable(named = "DF_G2B_MYSQL_IT", matches = "true")
class DataflowG2BMySqlIT {
    private static final String WEEK = "2026-12-21";
    private static final String HASH = "a".repeat(64);
    private static final Set<String> TABLES = Set.of("source_connection", "source_identity", "ingestion_batch",
            "source_record", "processing_result", "work_item", "work_evidence", "confirmed_weekly_snapshot",
            "ingest_receipt", "audit_log", "report_sync");

    @Test
    void freshV1ThroughV3OnMysql() {
        var target = new DataflowDatabaseTarget("127.0.0.1", Integer.parseInt(required("DF_G2B_PORT")),
                "utb_dataflow_demo", UUID.fromString(required("DF_G2B_SERVER_UUID")));
        var migration = new DataflowMigrations(target, required("DF_G2B_MIGRATION_PASSWORD"));
        assertEquals(3, migration.migrateFresh());
        assertEquals(0, migration.validateAndCheckNoReplay());
        System.out.println("DF_G2B_MIGRATIONS applied=3 validated=true secondMigrate=0");
    }

    @Test
    void migratedSchemaAndScopedConstraintsOnMysql() {
        var target = new DataflowDatabaseTarget("127.0.0.1", Integer.parseInt(required("DF_G2B_PORT")),
                "utb_dataflow_demo", UUID.fromString(required("DF_G2B_SERVER_UUID")));
        assertEquals(0, new DataflowMigrations(target, required("DF_G2B_MIGRATION_PASSWORD"))
                .validateAndCheckNoReplay());
        var source = new OwnedDataflowDataSource(target, OwnedDataflowDataSource.Role.RUNTIME, required("DF_G2B_APP_PASSWORD"));
        var jdbc = new JdbcTemplate(source);
        String version = jdbc.queryForObject("SELECT VERSION()", String.class);
        assertNotNull(version);
        assertTrue(version.startsWith("8.4."));
        String cipher = jdbc.queryForObject("SHOW SESSION STATUS LIKE 'Ssl_cipher'",
                (row, ignored) -> row.getString(2));
        assertNotNull(cipher);
        assertFalse(cipher.isBlank(), "the runtime account must actually use TLS");
        for (String grant : jdbc.queryForList("SHOW GRANTS", String.class)) {
            assertFalse(grant.contains("ALL PRIVILEGES") || grant.contains("WITH GRANT OPTION"), "unexpected application grant");
        }
        assertEquals(TABLES, Set.copyOf(jdbc.queryForList("""
                SELECT table_name FROM information_schema.tables
                WHERE table_schema = DATABASE() AND table_name <> 'flyway_schema_history'
                """, String.class)));

        new TransactionTemplate(new JdbcTransactionManager(source)).executeWithoutResult(transaction -> {
            try {
                connectionsAndRuns(jdbc);
                evidenceAndSnapshots(jdbc);
                receiptsAuditAndSync(jdbc);
            } finally {
                transaction.setRollbackOnly();
            }
        });
        assertEquals(0L, jdbc.queryForObject("SELECT COUNT(*) FROM source_connection", Long.class));
        assertEquals(0L, jdbc.queryForObject("SELECT COUNT(*) FROM audit_log", Long.class));
        assertEquals(0L, jdbc.queryForObject("SELECT COUNT(*) FROM report_sync", Long.class));
        var wrong = new OwnedDataflowDataSource(new DataflowDatabaseTarget("127.0.0.1", target.port(),
                target.schema(), UUID.randomUUID()), OwnedDataflowDataSource.Role.RUNTIME, required("DF_G2B_APP_PASSWORD"));
        var denied = assertThrows(SQLException.class, wrong::getConnection);
        assertEquals("08004", denied.getSQLState());
        System.out.println("DF_G2B_SCOPED_RUNTIME tls=" + cipher + " rollback=true wrongServerUuid=08004");
    }

    private static void connectionsAndRuns(JdbcTemplate jdbc) {
        insertRoot(jdbc, 1, 10);
        insertRoot(jdbc, 2, 11);
        rejected(1062, () -> insertRoot(jdbc, 3, 10));
        insertChild(jdbc, 4, 1, 10);
        insertChild(jdbc, 5, 2, 11);
        rejected(1452, () -> insertChild(jdbc, 6, 1, 11, "TASK"));
        insertAlias(jdbc, 20, 1, "ACTIVE", null);
        rejected(1062, () -> insertAlias(jdbc, 21, 2, "ACTIVE", null));
        insertAlias(jdbc, 22, 2, "RETIRED", "2026-12-22 01:00:00");
        insertRun(jdbc, 30, 1, 4, 31, 32, 1, false, 0);
        rejected(1062, () -> insertRun(jdbc, 33, 1, 4, 31, 34, 2, false, 0));
        rejected(3819, () -> insertRun(jdbc, 35, 1, 4, 36, 37, 2, false, 1));
        insertRun(jdbc, 38, 1, 4, 39, 40, 2, true, 0);

        var repo = new ConnectionRepository(jdbc);
        var a = new CaseScopeKey(uuid(1));
        var b = new CaseScopeKey(uuid(2));
        assertTrue(repo.findActiveAlias(a, uuid(4), "AN01").isPresent());
        assertTrue(repo.findActiveAlias(b, uuid(4), "AN01").isEmpty());
        var runs = new RunRepository(jdbc, PersistenceJson.mapper());
        assertEquals(uuid(38), runs.latestComplete(a, uuid(4)).orElseThrow().id());
        assertTrue(runs.latestComplete(b, uuid(4)).isEmpty());
        assertTrue(repo.revokeRoot(b, 1));
        assertFalse(repo.revokeRoot(b, 1));
    }

    private static void evidenceAndSnapshots(JdbcTemplate jdbc) {
        insertRaw(jdbc, 32, 30, 31);
        insertRaw(jdbc, 40, 38, 39);
        insert(jdbc, "source_record", "id,scope_key,connection_id,record_kind,external_id,source_revision,payload_hash",
                id(41), id(1), id(4), "SOURCE_VERSION", "J42", "1", HASH);
        occurrence(jdbc, 42, 1, 4);
        rejected(1062, () -> occurrence(jdbc, 43, 1, 4));
        rejected(1452, () -> occurrence(jdbc, 44, 2, 5, 2));
        insert(jdbc, "processing_result", "id,scope_key,target_kind,source_version_id,processing_signature,primary_status",
                id(45), id(1), "SOURCE_VERSION", id(41), "p0", "VALID");
        rejected(3819, () -> insert(jdbc, "processing_result",
                "id,scope_key,target_kind,source_version_id,occurrence_id,processing_signature,primary_status",
                id(46), id(1), "SOURCE_VERSION", id(41), id(42), "invalid-target", "VALID"));
        work(jdbc, 47, "UTH-42");
        work(jdbc, 48, "UTH-43");
        link(jdbc, 49, 47);
        rejected(1062, () -> link(jdbc, 50, 48));
        snapshot(jdbc, 51, 53, 1, false, null);
        snapshot(jdbc, 52, 54, 2, true, "[]");
        rejected(1062, () -> snapshot(jdbc, 55, 53, 3, false, null));
        rejected(1062, () -> snapshot(jdbc, 56, 57, 2, true, "[]"));
        rejected(3819, () -> snapshot(jdbc, 58, 59, 3, false, "null"));

        var snapshots = new SnapshotRepository(jdbc, PersistenceJson.mapper());
        assertNull(snapshots.find(new CaseScopeKey(uuid(1)), uuid(51)).orElseThrow().projection());
        assertNotNull(snapshots.find(new CaseScopeKey(uuid(1)), uuid(52)).orElseThrow().projection());
        assertTrue(snapshots.find(new CaseScopeKey(uuid(2)), uuid(52)).isEmpty());
        var blocked = assertThrows(DataAccessException.class, () -> jdbc.update(
                "UPDATE confirmed_weekly_snapshot SET completed_work = ? WHERE scope_key = ? AND id = ?",
                "blocked", id(1), id(52)));
        int permissionError = assertInstanceOf(SQLException.class, blocked.getMostSpecificCause()).getErrorCode();
        assertTrue(permissionError == 1142 || permissionError == 1143, "immutable-memory test requires restricted application grants");
    }

    private static void receiptsAuditAndSync(JdbcTemplate jdbc) {
        receipt(jdbc, 60, 30, -1, 32, "PREPARE", HASH);
        receipt(jdbc, 61, 38, -1, 40, "PREPARE", HASH);
        receipt(jdbc, 62, 30, 0, null, "CHUNK", HASH);
        rejected(1062, () -> receipt(jdbc, 63, 30, 0, null, "CHUNK", "b".repeat(64)));
        rejected(3819, () -> receipt(jdbc, 64, 38, -2, null, "CHUNK", HASH));
        assertTrue(new ReceiptRepository(jdbc, PersistenceJson.mapper()).find(new CaseScopeKey(uuid(1)),
                uuid(4), uuid(38), 0).isEmpty());
        assertNotNull(new ReceiptRepository(jdbc, PersistenceJson.mapper()).find(new CaseScopeKey(uuid(1)),
                uuid(4), uuid(30), 0).orElseThrow().chunk());

        audit(jdbc, 65);
        rejected(1062, () -> audit(jdbc, 66));
        command(jdbc, 70, 71);
        rejected(1062, () -> command(jdbc, 72, 73));
        failure(jdbc, 74, "R");
        rejected(3819, () -> failure(jdbc, 75, "C"));
        var sync = new SyncRepository(jdbc);
        assertTrue(sync.findCommand(new CaseScopeKey(uuid(1)), uuid(71)).isPresent());
        assertTrue(sync.findCommand(new CaseScopeKey(uuid(2)), uuid(71)).isEmpty());
        assertEquals(SyncRepository.EffectOutcome.UNVERIFIED,
                sync.findObservation(new CaseScopeKey(uuid(1)), "FAIL:R:" + id(76) + ":REPORT_READ:1")
                        .orElseThrow().effectOutcome());
    }

    private static void insertRoot(JdbcTemplate jdbc, int root, int caseId) {
        insert(jdbc, "source_connection", "id,scope_key,kind,subject_ref,case_ref,term_ref,school_ref,enterprise_ref,"
                        + "week_start,schema_version,candidate_version,mapping_version,link_version,coverage_version,rule_version",
                id(root), id(root), "CASE_SCOPE", id(root == 2 ? 19 : 15), id(caseId), id(16), id(17), id(18), WEEK, "1",
                0, 0, 0, 0, "r1");
    }

    private static void insertChild(JdbcTemplate jdbc, int child, int root, int caseId) {
        insertChild(jdbc, child, root, caseId, "JOURNAL");
    }

    private static void insertChild(JdbcTemplate jdbc, int child, int root, int caseId, String kind) {
        insert(jdbc, "source_connection", "id,scope_key,kind,parent_connection_id,subject_ref,case_ref,term_ref,school_ref,"
                        + "enterprise_ref,week_start,schema_version,source_system,project_ref",
                id(child), id(root), kind, id(root), id(root == 2 ? 19 : 15), id(caseId), id(16), id(17), id(18), WEEK, "1",
                kind.equals("TASK") ? "SYNTHETIC" : null, kind.equals("TASK") ? "fixture" : null);
    }

    private static void insertAlias(JdbcTemplate jdbc, int identity, int mapping, String state, String retired) {
        insert(jdbc, "source_identity", "id,scope_key,connection_id,external_account_id,subject_ref,mapping_version,state,"
                        + "verified_by,verified_at,retired_at",
                id(identity), id(1), id(4), "AN01", id(15), mapping, state, "synthetic", "2026-12-22 00:00:00", retired);
    }

    private static void insertRun(JdbcTemplate jdbc, int run, int root, int source, int generation, int raw,
                                  int number, boolean empty, int terminal) {
        String chunks = empty ? "[]" : "[{\"seq\":0,\"key\":\"" + id(67) + "\",\"firstOrdinal\":1,\"lastOrdinal\":1}]";
        String manifest = "{\"fileGeneration\":\"" + id(generation) + "\",\"rawFileId\":\"" + id(raw)
                + "\",\"recordCount\":" + (empty ? 0 : 1) + ",\"eof\":true,\"processingSignature\":\"p0\",\"chunks\":" + chunks + "}";
        insert(jdbc, "ingestion_batch", "id,scope_key,connection_id,file_generation,generation_no,business_week,schema_version,"
                        + "normalization_version,rule_version,record_count,chunk_count,eof,manifest,state,terminal_count",
                id(run), id(root), id(source), id(generation), number, WEEK, "1", "n1", "r1", empty ? 0 : 1,
                empty ? 0 : 1, true, manifest, empty ? "COMPLETE" : "PREPARED", terminal);
    }

    private static void insertRaw(JdbcTemplate jdbc, int raw, int run, int generation) {
        insert(jdbc, "source_record", "id,scope_key,connection_id,record_kind,run_id,raw_hash,raw_ref,generation,file_name,"
                        + "source_format,byte_size,original_headers,availability",
                id(raw), id(1), id(4), "RAW_FILE", id(run), HASH, "synthetic", id(generation), "journal.csv",
                "CSV", 16, "[\"journalId\"]", "AVAILABLE");
    }

    private static void occurrence(JdbcTemplate jdbc, int row, int root, int source) {
        occurrence(jdbc, row, root, source, 1);
    }

    private static void occurrence(JdbcTemplate jdbc, int row, int root, int source, int ordinal) {
        insert(jdbc, "source_record", "id,scope_key,connection_id,record_kind,raw_file_id,source_version_id,ordinal,"
                        + "physical_start_line,original_cells,occurrence_state",
                id(row), id(root), id(source), "OCCURRENCE", id(32), id(41), ordinal, ordinal + 1, "{\"journalId\":\"J42\"}", "VALID");
    }

    private static void work(JdbcTemplate jdbc, int work, String ref) {
        insert(jdbc, "work_item", "id,scope_key,scope_connection_id,work_ref,week_start,title,selected_status,"
                        + "decision_version,resolution_state",
                id(work), id(1), id(1), ref, WEEK, "Synthetic ABC", "DONE", 0, "NONE");
    }

    private static void link(JdbcTemplate jdbc, int link, int work) {
        insert(jdbc, "work_evidence", "id,scope_key,work_id,result_id,link_version,link_state,link_kind,selected,"
                        + "decision_version,decision,decided_at,resolution_state",
                id(link), id(1), id(work), id(45), 1, "ACTIVE", "EXACT", true, 0, "INCLUDE", "2026-12-22 00:00:00", "NONE");
    }

    private static void snapshot(JdbcTemplate jdbc, int snapshot, int key, int version, boolean ready, String files) {
        String vector = "{\"candidateVersion\":1,\"mappingVersion\":1,\"linkVersion\":1,\"ruleVersion\":\"r1\","
                + "\"coverageVersion\":1,\"sourceVersions\":[]}";
        insert(jdbc, "confirmed_weekly_snapshot", "id,scope_key,scope_connection_id,week_start,snapshot_version,confirmation_key,"
                        + "request_hash,confirmed_by,confirmed_at,snapshot_kind,input_vector,applied_vector,selected_works,"
                        + "selected_results,evidence_manifest,decisions,coverage,warnings,completed_work,difficulties,next_plan,evidence_file_ids",
                id(snapshot), id(1), id(1), WEEK, version, id(key), HASH, id(15), "2026-12-22 01:00:00",
                ready ? "REPORT_READY" : "DECISION_ONLY", vector, vector, ready ? "[{}]" : "[]", ready ? "[\"" + id(45) + "\"]" : "[]",
                ready ? "[{}]" : "[]", "{\"inputPlan\":{},\"selectionEvents\":[]}", "{}", "[]",
                ready ? "Synthetic" : null, ready ? "" : null, ready ? "Continue" : null, files);
    }

    private static void receipt(JdbcTemplate jdbc, int receipt, int run, int seq, Integer raw, String kind, String hash) {
        boolean prepare = kind.equals("PREPARE");
        String body = prepare ? null : "{\"receiptId\":\"" + id(receipt) + "\",\"kind\":\"CHUNK\",\"connectionId\":\"" + id(4)
                + "\",\"runId\":\"" + id(run) + "\",\"chunkSeq\":" + seq + ",\"chunkKey\":\"" + id(67)
                + "\",\"state\":\"COMMITTED\",\"terminalCount\":1,\"accepted\":1,\"duplicate\":0,\"invalid\":0,\"runState\":\"COMPLETE\"}";
        insert(jdbc, "ingest_receipt", "id,scope_key,connection_id,run_id,receipt_kind,chunk_seq,chunk_key,request_hash,state,"
                        + "http_status,response_ref,response_json,accepted_count,terminal_count,committed_at",
                id(receipt), id(1), id(4), id(run), kind, seq, id(67), hash, prepare ? "PREPARED" : "COMMITTED",
                200, raw == null ? null : id(raw), body, prepare ? 0 : 1, prepare ? 0 : 1, "2026-12-22 00:00:00");
    }

    private static void audit(JdbcTemplate jdbc, int row) {
        insert(jdbc, "audit_log", "id,scope_key,event_key,event_type,actor_type,resource_kind,correlation_id,event_at,outcome",
                id(row), "SYSTEM", id(68), "AUTHORIZATION_DENIED", "ANONYMOUS", "SERVICE", id(69), "2026-12-22 00:00:00", "DENIED");
    }

    private static void command(JdbcTemplate jdbc, int row, int command) {
        insert(jdbc, "report_sync", "id,scope_key,record_kind,snapshot_id,snapshot_version,sync_key,payload_hash,command_id,"
                        + "command_state,action,attempt_count",
                id(row), id(1), "COMMAND", id(52), 2, "COMMAND:" + id(command), HASH, id(command), "REQUESTED", "CREATE", 1);
    }

    private static void failure(JdbcTemplate jdbc, int row, String anchor) {
        insert(jdbc, "report_sync", "id,scope_key,record_kind,sync_key,payload_hash,failure_anchor,refresh_id,stage,"
                        + "logical_attempt,error_code,effect_outcome",
                id(row), id(1), "SYNC_FAILURE", "FAIL:" + anchor + ":" + id(76) + ":REPORT_READ:1", HASH, anchor, id(76),
                "REPORT_READ", 1, "DF_SOURCE_UNAVAILABLE", "UNVERIFIED");
    }

    private static void insert(JdbcTemplate jdbc, String table, String columns, Object... args) {
        jdbc.update("INSERT INTO " + table + " (" + columns + ") VALUES ("
                + String.join(",", java.util.Collections.nCopies(args.length, "?")) + ")", args);
    }

    private static void rejected(int errorCode, Runnable operation) {
        var denied = assertThrows(DataAccessException.class, operation::run);
        var sql = assertInstanceOf(SQLException.class, denied.getMostSpecificCause());
        assertEquals(errorCode, sql.getErrorCode());
        System.out.println("DF_G2B_EXPECTED_REJECTION code=" + sql.getErrorCode() + " sqlState=" + sql.getSQLState());
    }

    private static String required(String name) {
        String value = System.getenv(name);
        if (value == null || value.isBlank()) throw new IllegalStateException("Missing approved test setting " + name);
        return value;
    }

    private static UUID uuid(int tail) {
        return new UUID(0, tail);
    }

    private static String id(int tail) {
        return uuid(tail).toString();
    }
}
