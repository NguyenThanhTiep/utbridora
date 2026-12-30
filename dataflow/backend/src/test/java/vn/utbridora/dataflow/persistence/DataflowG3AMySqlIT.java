package vn.utbridora.dataflow.persistence;

import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.jdbc.datasource.SingleConnectionDataSource;
import org.springframework.jdbc.support.JdbcTransactionManager;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.boot.test.context.runner.WebApplicationContextRunner;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.web.FilterChainProxy;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ObjectNode;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.core.type.TypeReference;
import vn.utbridora.dataflow.DataflowApplication;
import vn.utbridora.dataflow.retention.ManagedRawFiles;
import vn.utbridora.dataflow.ingestion.*;
import vn.utbridora.dataflow.security.CurrentServiceGrants;
import vn.utbridora.dataflow.security.ServiceOperation;
import vn.utbridora.dataflow.security.ServiceSecurityProperties;

import javax.sql.DataSource;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.SQLException;
import java.sql.SQLNonTransientConnectionException;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.Properties;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.*;
import static vn.utbridora.dataflow.ingestion.IngestionContracts.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

/**
 * Opt-in on a separately verified owned G3A instance only. The caller must first pass host RAM,
 * Docker ownership/image/port/TLS guards. Never points this suite at the populated G2B/G2C volume.
 * Compiling/skipping this class proves no SQL semantics; its execution is separately reported.
 */
@EnabledIfEnvironmentVariable(named = "DF_G3A_MYSQL_IT", matches = "true")
class DataflowG3AMySqlIT {
    private static final String HEADER = "schemaVersion,journalId,studentRef,workDate,workRef,title,declaredStatus,updatedAt,sourceRevision\n";
    private static DataSource source;
    private static DataSource faultSource;
    private static DataSource observerSource;
    private static SingleConnectionDataSource observerFixture;
    private SingleConnectionDataSource setupFixture;
    private static final Clock CLOCK = Clock.systemUTC();
    private static final IngestionJson JSON = new IngestionJson();
    private JdbcTemplate jdbc;
    private UUID scope, connection, subject, generation, owner;
    private Path rawRoot;
    private RawPreparationService raw;
    private IngestChunkService chunks;
    private ServiceSecurityProperties clients;

    @BeforeAll static void target() throws SQLException {
        assertEquals("owned-g3a-synthetic", required("DF_G3A_RESOURCE_APPROVED"));
        var target = new DataflowDatabaseTarget("127.0.0.1", Integer.parseInt(required("DF_G3A_PORT")),
                DataflowDatabaseTarget.SCHEMA, UUID.fromString(required("DF_G3A_SERVER_UUID")));
        var migration = new DataflowMigrations(target, required("DF_G3A_MIGRATION_PASSWORD"));
        String mode = required("DF_G3A_SCHEMA_MODE");
        assertTrue(Set.of("FRESH", "VALIDATED").contains(mode));
        if (mode.equals("FRESH")) assertEquals(3, migration.migrateFresh());
        assertEquals(0, migration.validateAndCheckNoReplay());
        source = new OwnedDataflowDataSource(target, OwnedDataflowDataSource.Role.RUNTIME, required("DF_G3A_APP_PASSWORD"));
        faultSource = new GuardedFixtureSource(target, "df_g3a_fault", required("DF_G3A_FAULT_PASSWORD"));
        observerFixture = new SingleConnectionDataSource(
                new GuardedFixtureSource(target, "df_g3a_observer", required("DF_G3A_OBSERVER_PASSWORD")).getConnection(), true);
        observerSource = observerFixture;
        var sql = new JdbcTemplate(source);
        assertTrue(sql.queryForObject("SELECT VERSION()", String.class).startsWith("8.4."));
        assertFalse(sql.queryForObject("SHOW SESSION STATUS LIKE 'Ssl_cipher'", (r, n) -> r.getString(2)).isBlank());
        for (String grant : sql.queryForList("SHOW GRANTS", String.class)) {
            assertFalse(grant.contains("ALL PRIVILEGES") || grant.contains("WITH GRANT OPTION"));
        }
        assertEquals("df_g3a_observer@%", new JdbcTemplate(observerSource).queryForObject("SELECT CURRENT_USER()", String.class));
    }

    @AfterAll static void closeObserver() {
        if (observerFixture != null) observerFixture.destroy();
    }
    @AfterEach void closeSetupConnection() {
        if (setupFixture != null) setupFixture.destroy();
    }

    /** Standalone setup invocation, not a ninth JUnit test. Only the new owned empty schema may use this. */
    public static void main(String[] args) {
        assertArrayEquals(new String[]{"migrate-fresh"}, args);
        assertEquals("owned-g3a-synthetic", required("DF_G3A_RESOURCE_APPROVED"));
        assertEquals("FRESH", required("DF_G3A_SCHEMA_MODE"));
        var target = new DataflowDatabaseTarget("127.0.0.1", Integer.parseInt(required("DF_G3A_PORT")),
                DataflowDatabaseTarget.SCHEMA, UUID.fromString(required("DF_G3A_SERVER_UUID")));
        var migrations = new DataflowMigrations(target, required("DF_G3A_MIGRATION_PASSWORD"));
        assertEquals(3, migrations.migrateFresh());
        assertEquals(0, migrations.validateAndCheckNoReplay());
        System.out.println("DF_G3A_MIGRATION applied=3 validated=true secondMigrate=0");
    }
    @BeforeEach void setup() throws Exception {
        // Fixture-only connection reuse avoids a Docker CLI + TLS handshake for every assertion.
        // Physical connections still pass target guards; concurrent writer/reader below use independent source connections.
        setupFixture = new SingleConnectionDataSource(source.getConnection(), true);
        jdbc = new JdbcTemplate(setupFixture); scope = UUID.randomUUID(); connection = UUID.randomUUID(); subject = UUID.randomUUID();
        generation = UUID.randomUUID(); owner = UUID.randomUUID();
        Path parent = Path.of(required("DF_G3A_RAW_ROOT")).toAbsolutePath().normalize();
        assertTrue(parent.startsWith(Path.of("../runtime/target").toAbsolutePath().normalize()));
        assertEquals(parent, parent.toRealPath());
        assertEquals(required("DF_G3A_RUN_OWNER"), Files.readString(parent.resolve(".dataflow-owner")).trim());
        rawRoot = Files.createTempDirectory(parent, "owned-"); Files.writeString(rawRoot.resolve(".dataflow-owner"), owner.toString());
        UUID caseId = UUID.randomUUID(), term = UUID.randomUUID(), school = UUID.randomUUID(), enterprise = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO source_connection(id,scope_key,kind,subject_ref,case_ref,term_ref,school_ref,enterprise_ref,
                  week_start,schema_version,candidate_version,mapping_version,link_version,coverage_version,rule_version)
                VALUES (?,?,'CASE_SCOPE',?,?,?,?,?,'2026-12-21','1',0,1,0,0,'r1')
                """, scope.toString(), scope.toString(), subject.toString(), caseId.toString(), term.toString(), school.toString(), enterprise.toString());
        jdbc.update("""
                INSERT INTO source_connection(id,scope_key,kind,parent_connection_id,subject_ref,case_ref,term_ref,
                  school_ref,enterprise_ref,week_start,schema_version,credential_ref)
                VALUES (?,?,'JOURNAL',?,?,?,?,?,?,'2026-12-21','1','opaque-g3a')
                """, connection.toString(), scope.toString(), scope.toString(), subject.toString(), caseId.toString(), term.toString(), school.toString(), enterprise.toString());
        jdbc.update("""
                INSERT INTO source_identity(id,scope_key,connection_id,external_account_id,subject_ref,mapping_version,
                  state,verified_by,verified_at) VALUES (?,?,?,'AN01',?,1,'ACTIVE','synthetic-g3a',UTC_TIMESTAMP(6))
                """, UUID.randomUUID().toString(), scope.toString(), connection.toString(), subject.toString());
        clients = properties(true, true, CLOCK.instant().plusSeconds(3600));
        var services = services(jdbc, clients, "opaque-g3a"); raw = services.raw(); chunks = services.chunks();
    }

    @Test void reverseOrderTwentyOneRowsAndLostLastAckReturnOriginalReceiptsAfterComplete() {
        var prepared = prepare(csv(21));
        assertEquals(201, prepared.httpStatus()); assertEquals(21, prepared.recordCount()); assertEquals(2, prepared.expectedChunks());
        var before = counts();
        var check = new IngestChunkService.Dispatch(Mode.MANIFEST_CHECK, prepared.runId(), null, prepared.runId());
        assertInstanceOf(ManifestAck.class, chunks.ingest(request(ServiceOperation.INGEST_CHUNK), check, JSON.bytes(prepared.envelopes())));
        assertInstanceOf(ManifestAck.class, chunks.ingest(request(ServiceOperation.INGEST_CHUNK), check, JSON.bytes(prepared.envelopes())));
        assertEquals(before, counts());
        var first = chunk(prepared, 1); assertEquals("PARTIAL", first.runState()); assertEquals(1, first.accepted());
        var last = chunk(prepared, 0); assertEquals("COMPLETE", last.runState()); assertEquals(20, last.accepted());
        before = counts();
        assertEquals(first, chunk(prepared, 1)); assertEquals(last, chunk(prepared, 0)); assertEquals(before, counts());
        assertEquals(21, count("source_record", "record_kind='SOURCE_VERSION'"));
        assertEquals(21, count("processing_result", "primary_status='UNMATCHED'"));
        assertEquals(0, count("work_item", "1=1")); assertEquals(0, count("work_evidence", "1=1"));
        var replay = prepare(csv(21)); assertEquals(200, replay.httpStatus()); assertEquals(prepared.envelopes(), replay.envelopes());
        assertEquals(before, counts());
        assertEquals("COMPLETE", jdbc.queryForObject("SELECT state FROM ingestion_batch WHERE id=?", String.class, prepared.runId().toString()));
    }
    @Test void malformedIsDurableUnknownWhileEmptyIsProvenCompleteZero() throws Exception {
        byte[] bad = "bad header\n".getBytes(StandardCharsets.UTF_8);
        var failure = prepare(bad); assertEquals(422, failure.httpStatus()); assertNull(failure.recordCount());
        assertEquals("QUARANTINED", jdbc.queryForObject("SELECT state FROM ingestion_batch WHERE id=?", String.class, failure.runId().toString()));
        String ref = jdbc.queryForObject("SELECT raw_ref FROM source_record WHERE scope_key=? AND record_kind='RAW_FILE'", String.class, scope.toString());
        assertArrayEquals(bad, Files.readAllBytes(rawRoot.resolve(ref)));
        var before = counts(); assertEquals(422, prepare(bad).httpStatus()); assertEquals(before, counts());
        generation = UUID.randomUUID(); var empty = prepare(csv(0)); assertEquals(0, empty.recordCount()); assertEquals(0, empty.expectedChunks());
        assertEquals("COMPLETE", jdbc.queryForObject("SELECT state FROM ingestion_batch WHERE id=?", String.class, empty.runId().toString()));
    }
    @Test void sameGenerationConflictAndMissingRawNeverOverwriteRetainedBytes() throws Exception {
        var prepared = prepare(csv(1)); var before = counts();
        assertEquals(409, assertThrows(IngestionFailure.class, () -> prepare(csv(2))).status()); assertEquals(before, counts());
        String ref = jdbc.queryForObject("SELECT raw_ref FROM source_record WHERE scope_key=? AND record_kind='RAW_FILE'", String.class, scope.toString());
        assertArrayEquals(csv(1), Files.readAllBytes(rawRoot.resolve(ref))); Files.delete(rawRoot.resolve(ref));
        assertEquals("DF_MISSING_CONTENT", assertThrows(IngestionFailure.class, () -> prepare(csv(1))).code());
        assertFalse(Files.exists(rawRoot.resolve(ref))); assertEquals(before, counts()); assertNotNull(prepared.runId());
    }
    @Test void invalidDateAndUnmappedAliasBecomeTerminalErrorsWithoutSourceVersion() {
        byte[] invalid = new String(csv(1), StandardCharsets.UTF_8).replace("2026-12-22", "2026-02-31").replace("AN01", "UNMAPPED").getBytes(StandardCharsets.UTF_8);
        var prepared = prepare(invalid); var receipt = chunk(prepared, 0);
        assertEquals(1, receipt.invalid()); assertEquals("COMPLETE", receipt.runState());
        assertEquals(0, count("source_record", "record_kind='SOURCE_VERSION'"));
        assertEquals(1, count("processing_result", "target_kind='INVALID_OCCURRENCE'"));
    }
    @Test void currentAliasCredentialAndRootChildRevocationDenyReceiptReplay() throws Exception {
        var prepared = prepare(csv(1)); var receipt = chunk(prepared, 0); var before = counts();
        for (var client : List.of(properties(false, true, CLOCK.instant().plusSeconds(60)),
                properties(true, false, CLOCK.instant().plusSeconds(60)), properties(true, true, Instant.EPOCH))) {
            assertEquals(403, assertThrows(IngestionFailure.class, () -> chunk(services(jdbc, client, "opaque-g3a").chunks(), prepared, 0)).status());
        }
        assertEquals(403, assertThrows(IngestionFailure.class, () -> chunk(services(jdbc, clients, "different-alias").chunks(), prepared, 0)).status());
        for (UUID id : List.of(connection, scope)) {
            state(id, "REVOKED"); assertThrows(IngestionFailure.class, () -> chunk(prepared, 0)); state(id, "ACTIVE");
        }
        assertEquals(receipt, chunk(prepared, 0));
        // Revocation intentionally increments ROOT version; immutable business effect counts remain unchanged.
        assertEquals(before.subList(0, 7), counts().subList(0, 7));
    }
    @Test void auditFaultRollsBackReceiptResultsCountersAndPreservesRawForRetry() throws Exception {
        var prepared = prepare(csv(1)); var before = counts();
        JdbcTemplate fault = new JdbcTemplate(faultSource);
        var service = services(fault, clients, "opaque-g3a");
        var denied = assertThrows(DataAccessException.class, () -> chunk(service.chunks(), prepared, 0));
        assertEquals(1142, assertInstanceOf(SQLException.class, denied.getMostSpecificCause()).getErrorCode());
        assertEquals(before, counts()); assertEquals("PREPARED", jdbc.queryForObject("SELECT state FROM ingestion_batch WHERE id=?", String.class, prepared.runId().toString()));
        assertEquals(0, jdbc.queryForObject("SELECT terminal_count FROM ingestion_batch WHERE id=?", Integer.class, prepared.runId().toString()));
        assertEquals(1, chunk(prepared, 0).accepted());
    }
    @Test void concurrentPrepareSeesCommittedRawEvenAfterEarlierRepeatableReadSnapshot() throws Exception {
        var writerAtAudit = new CountDownLatch(1); var readerSnapshot = new CountDownLatch(1);
        var writer = services(blockAtAudit(writerAtAudit, readerSnapshot), clients, "opaque-g3a");
        var reader = services(signalInitialSnapshot(readerSnapshot), clients, "opaque-g3a");
        try (var pool = Executors.newFixedThreadPool(2)) {
            var a = pool.submit(() -> writer.raw().prepare(request(ServiceOperation.RAW_PREPARE), input(), csv(1)));
            assertTrue(writerAtAudit.await(10, TimeUnit.SECONDS));
            var b = pool.submit(() -> reader.raw().prepare(request(ServiceOperation.RAW_PREPARE), input(), csv(1)));
            var created = a.get(15, TimeUnit.SECONDS); var replay = b.get(15, TimeUnit.SECONDS);
            assertEquals(201, created.httpStatus()); assertEquals(200, replay.httpStatus()); assertEquals(created.runId(), replay.runId());
            assertEquals(1, count("ingestion_batch", "1=1")); assertEquals(1, count("audit_log", "1=1"));
        }
    }
    @Test void concurrentChunkSeesReceiptCommittedAfterItsEarlierRepeatableReadSnapshot() throws Exception {
        var prepared = prepare(csv(1));
        var writerAtAudit = new CountDownLatch(1); var readerSnapshot = new CountDownLatch(1);
        var writer = services(blockAtAudit(writerAtAudit, readerSnapshot), clients, "opaque-g3a");
        var reader = services(signalInitialSnapshot(readerSnapshot), clients, "opaque-g3a");
        try (var pool = Executors.newFixedThreadPool(2)) {
            var a = pool.submit(() -> chunk(writer.chunks(), prepared, 0)); assertTrue(writerAtAudit.await(10, TimeUnit.SECONDS));
            var b = pool.submit(() -> chunk(reader.chunks(), prepared, 0));
            assertEquals(a.get(15, TimeUnit.SECONDS), b.get(15, TimeUnit.SECONDS));
            assertEquals(1, count("ingest_receipt", "receipt_kind='CHUNK'"));
            assertEquals(1, count("processing_result", "1=1")); assertEquals(2, count("audit_log", "1=1"));
        }
    }

    @Test void csvNativeBomMultilineRoundTripsThroughSql() throws Exception {
        String title = "Đối soát, dữ liệu\r\nLogistics";
        byte[] bytes = ("\uFEFF" + HEADER + "1,U1,AN01,2026-12-22,W1,\"" + title
                + "\",done,2026-12-22T10:00:00+07:00,1\r\n"
                + "1,U2,AN01,2026-12-22,W2,Kế hoạch 🚚,done,2026-12-22T11:00:00+07:00,1\r\n").getBytes(StandardCharsets.UTF_8);
        var prepared = prepare(bytes); assertEquals(2, prepared.recordCount());
        assertRaw(prepared, bytes);
        var rows = nativeRows(prepared);
        assertEquals(2, rows.size()); assertEquals(2, ((Number) rows.get(0).get("physical_start_line")).intValue());
        assertEquals(4, ((Number) rows.get(1).get("physical_start_line")).intValue());
        var first = JSON.mapper.readTree(rows.getFirst().get("original_cells").toString());
        assertEquals(title, first.path("native").path("title").asString());
        assertEquals(title, first.path("csvCells").get(5).asString());
        assertEquals(2, chunk(prepared, 0).accepted());
        assertEquals("Đối soát, dữ liệu\nLogistics", jdbc.queryForObject(
                "SELECT title FROM processing_result WHERE scope_key=? AND work_ref='W1'", String.class, scope.toString()));
        assertRaw(prepared, bytes);
    }

    @Test void taskJsonNativeTypesAndPointersRoundTripThroughSql() throws Exception {
        connection = UUID.randomUUID();
        jdbc.update("""
                INSERT INTO source_connection(id,scope_key,kind,parent_connection_id,subject_ref,case_ref,term_ref,
                  school_ref,enterprise_ref,week_start,schema_version,credential_ref,source_system,project_ref)
                SELECT ?,scope_key,'TASK',id,subject_ref,case_ref,term_ref,school_ref,enterprise_ref,week_start,
                  '1','opaque-g3a','TASKSYS','ABC' FROM source_connection WHERE id=? AND scope_key=?
                """, connection.toString(), scope.toString(), scope.toString());
        jdbc.update("""
                INSERT INTO source_identity(id,scope_key,connection_id,external_account_id,subject_ref,mapping_version,
                  state,verified_by,verified_at) VALUES (?,?,?,'AN01',?,1,'ACTIVE','synthetic-fix02',UTC_TIMESTAMP(6))
                """, UUID.randomUUID().toString(), scope.toString(), connection.toString(), subject.toString());
        clients = properties(true, true, CLOCK.instant().plusSeconds(3600));
        var rebound = services(jdbc, clients, "opaque-g3a"); raw = rebound.raw(); chunks = rebound.chunks();
        String text = """
                {"schemaVersion":"1","sourceMode":"FULL_WEEK_SNAPSHOT","taskSystemId":"TASKSYS","projectId":"ABC",
                 "capturedAt":"2026-12-22T12:00:00+07:00","records":[
                  {"taskKey":"T1","assigneeAccountId":"AN01","workRef":"W1","title":"Đơn hàng","status":"DONE",
                   "createdAt":"2026-12-21T10:00:00+07:00","updatedAt":"2026-12-22T10:00:00+07:00","sourceRevision":"1",
                   "dueAt":null,"evidenceMetadata":[{"kind":"NOTE","reference":"minh chứng","label":null}]},
                  {"taskKey":42,"title":{"text":"Sai kiểu"},"status":false,"createdAt":null,"sourceRevision":[]},
                  null,{"title":null,"evidenceMetadata":[]}]}
                """;
        byte[] bytes = ("\uFEFF" + text).getBytes(StandardCharsets.UTF_8);
        var prepared = raw.prepare(request(ServiceOperation.RAW_PREPARE), new Preparation(connection, generation,
                "tasks.json", Format.JSON, "1", LocalDate.parse("2026-12-21"), generation), bytes);
        assertEquals(4, prepared.recordCount()); assertRaw(prepared, bytes);
        var rows = nativeRows(prepared); var original = JSON.tree(text.getBytes(StandardCharsets.UTF_8)).get("records");
        for (int i = 0; i < 4; i++) {
            assertEquals(i + 1, ((Number) rows.get(i).get("ordinal")).intValue());
            assertEquals("/records/" + i, rows.get(i).get("json_pointer")); assertNull(rows.get(i).get("physical_start_line"));
            var saved = JSON.mapper.readTree(rows.get(i).get("original_cells").toString());
            assertEquals(original.get(i), saved.get("native")); assertTrue(saved.get("csvCells").isNull());
        }
        var wire = prepared.envelopes().get(1);
        assertNull(wire.fields().get("externalId")); assertNull(wire.fields().get("title"));
        assertFalse(prepared.envelopes().getFirst().originalFields().containsKey("evidenceMetadata"));
        var receipt = chunk(prepared, 0); assertEquals(1, receipt.accepted()); assertEquals(3, receipt.invalid());
        assertEquals("COMPLETE", receipt.runState()); assertRaw(prepared, bytes);
        assertEquals(original.get(1), JSON.mapper.readTree(nativeRows(prepared).get(1).get("original_cells").toString()).get("native"));
    }

    @Test void fileBoundaryCountsAreDurableWithoutTruncation() throws Exception {
        var full = prepare(csv(200)); assertEquals(200, full.recordCount()); assertEquals(10, full.expectedChunks());
        assertEquals(200, nativeRows(full).size()); assertRaw(full, csv(200));
        generation = UUID.randomUUID(); var tooMany = prepare(csv(201));
        assertEquals(422, tooMany.httpStatus()); assertNull(tooMany.recordCount()); assertTrue(tooMany.envelopes().isEmpty());
        assertTrue(nativeRows(tooMany).isEmpty()); assertRaw(tooMany, csv(201));
        var before = counts(); byte[] oversized = new byte[RAW_LIMIT + 1];
        assertEquals(413, assertThrows(IngestionFailure.class, () -> prepare(oversized)).status()); assertEquals(before, counts());
        assertEquals(200, nativeRows(full).size());
    }

    @Test void manifestNegativeVariantsNeverPersistValidationBypass() {
        var prepared = prepare(csv(2)); var before = counts();
        var dispatch = new IngestChunkService.Dispatch(Mode.MANIFEST_CHECK, prepared.runId(), null, prepared.runId());
        byte[] valid = JSON.bytes(prepared.envelopes());
        assertInstanceOf(ManifestAck.class, chunks.ingest(request(ServiceOperation.INGEST_CHUNK), dispatch, valid));
        assertEquals(before, counts());
        for (String kind : List.of("shape", "type", "ordinal", "run", "connection", "locator", "projection", "normalized", "missing", "order", "duplicate", "extra")) {
            JsonNode body = JSON.tree(valid); ObjectNode last = (ObjectNode) body.get(1);
            switch (kind) {
                case "shape" -> body = JSON.mapper.createObjectNode();
                case "type" -> ((ObjectNode) last.get("fields")).put("title", 42);
                case "ordinal" -> last.put("ordinal", 99);
                case "run" -> last.put("runId", UUID.randomUUID().toString());
                case "connection" -> last.put("connectionId", UUID.randomUUID().toString());
                case "locator" -> ((ObjectNode) last.get("locator")).put("physicalStartLine", 99);
                case "projection" -> ((ObjectNode) last.get("originalFields")).put("title", "changed");
                case "normalized" -> ((ObjectNode) last.get("normalized")).put("title", "Title");
                case "missing" -> ((ArrayNode) body).remove(1);
                case "order" -> { var a = body.get(0); ((ArrayNode) body).set(0, last); ((ArrayNode) body).set(1, a); }
                case "duplicate" -> ((ArrayNode) body).set(1, body.get(0));
                case "extra" -> last.put("unknown", "value");
            }
            byte[] input = JSON.bytes(body);
            var error = assertThrows(IngestionFailure.class, () -> chunks.ingest(request(ServiceOperation.INGEST_CHUNK), dispatch, input), kind);
            assertEquals(List.of("shape", "type", "extra").contains(kind) ? 400 : 409, error.status(), kind);
            assertEquals(before, counts(), kind);
        }
        assertInstanceOf(ManifestAck.class, chunks.ingest(request(ServiceOperation.INGEST_CHUNK), dispatch, valid)); assertEquals(before, counts());
    }

    @Test void prefixRollbackAndRetryPreserveCommittedChunk() throws Exception {
        var prepared = prepare(csv(21)); var prefix = chunk(prepared, 0); assertEquals("PARTIAL", prefix.runState());
        var before = counts(); var prefixRows = jdbc.queryForList("SELECT * FROM ingest_receipt WHERE scope_key=? AND run_id=? AND chunk_seq=0", scope.toString(), prepared.runId().toString());
        var fault = services(new JdbcTemplate(faultSource), clients, "opaque-g3a");
        var denied = assertThrows(DataAccessException.class, () -> chunk(fault.chunks(), prepared, 1));
        assertEquals(1142, assertInstanceOf(SQLException.class, denied.getMostSpecificCause()).getErrorCode());
        assertEquals(before, counts()); assertEquals(prefixRows, jdbc.queryForList("SELECT * FROM ingest_receipt WHERE scope_key=? AND run_id=? AND chunk_seq=0", scope.toString(), prepared.runId().toString()));
        assertEquals(20, jdbc.queryForObject("SELECT terminal_count FROM ingestion_batch WHERE id=?", Integer.class, prepared.runId().toString()));
        assertEquals(0, count("ingest_receipt", "receipt_kind='CHUNK' AND chunk_seq=1")); assertRaw(prepared, csv(21));
        var last = chunk(prepared, 1); assertEquals(1, last.accepted()); assertEquals("COMPLETE", last.runState());
        before = counts(); assertEquals(prefix, chunk(prepared, 0)); assertEquals(last, chunk(prepared, 1)); assertEquals(before, counts());
        assertEquals(21, count("processing_result", "1=1")); assertEquals(3, count("audit_log", "1=1"));
    }

    @Test void completedReplayVariantsDoNotCreateNewEffects() throws Exception {
        var old = prepare(csv(1)); var receipt = chunk(old, 0); var before = counts();
        var changed = JSON.mapper.valueToTree(old.envelopes());
        for (var row : changed) { ((ObjectNode) row.get("fields")).put("title", "changed"); ((ObjectNode) row.get("originalFields")).put("title", "changed"); ((ObjectNode) row.get("normalized")).put("title", "changed"); ((ObjectNode) row.get("normalized")).put("status", "DONE"); }
        var error = assertThrows(IngestionFailure.class, () -> chunks.ingest(request(ServiceOperation.INGEST_CHUNK),
                new IngestChunkService.Dispatch(Mode.CHUNK, old.runId(), 0, old.envelopes().getFirst().chunkKey()), JSON.bytes(changed)));
        assertEquals("DF_IDEMPOTENCY_CONFLICT", error.code()); assertEquals(before, counts());
        assertEquals("DF_MANIFEST_CONFLICT", assertThrows(IngestionFailure.class, () -> chunks.ingest(request(ServiceOperation.INGEST_CHUNK),
                new IngestChunkService.Dispatch(Mode.CHUNK, old.runId(), 0, UUID.randomUUID()), normalizedBody(old, 0))).code());
        generation = UUID.randomUUID(); var newer = prepare(new String(csv(1), StandardCharsets.UTF_8).replace("Title", "New title").getBytes(StandardCharsets.UTF_8)); chunk(newer, 0);
        before = counts(); assertEquals(receipt, chunk(old, 0)); assertEquals(before, counts());
        var first = services(new JdbcTemplate(source), clients, "opaque-g3a"); var second = services(new JdbcTemplate(source), clients, "opaque-g3a");
        var ready = new CountDownLatch(2); var start = new CountDownLatch(1);
        try (var pool = Executors.newFixedThreadPool(2)) {
            var a = pool.submit(() -> { ready.countDown(); await(start); return chunk(first.chunks(), old, 0); });
            var b = pool.submit(() -> { ready.countDown(); await(start); return chunk(second.chunks(), old, 0); });
            assertTrue(ready.await(10, TimeUnit.SECONDS)); start.countDown();
            assertEquals(receipt, a.get(20, TimeUnit.SECONDS)); assertEquals(receipt, b.get(20, TimeUnit.SECONDS));
        }
        assertEquals(before, counts()); assertEquals(2L, jdbc.queryForObject("SELECT MAX(generation_no) FROM ingestion_batch WHERE scope_key=?", Long.class, scope.toString()));
        String ref = jdbc.queryForObject("SELECT raw_ref FROM source_record WHERE scope_key=? AND run_id=? AND record_kind='RAW_FILE'", String.class, scope.toString(), old.runId().toString());
        Files.delete(rawRoot.resolve(ref));
        assertEquals("DF_MISSING_CONTENT", assertThrows(IngestionFailure.class, () -> chunk(old, 0)).code()); assertEquals(before, counts());
        generation = UUID.randomUUID(); var missing = prepare(csv(1));
        jdbc.update("UPDATE ingestion_batch SET state='COMPLETE',terminal_count=1,accepted_count=1,version=version+1,updated_at=UTC_TIMESTAMP(6) WHERE scope_key=? AND id=?",
                scope.toString(), missing.runId().toString()); // Defensive inconsistent-state fixture, never a valid completion workflow.
        before = counts(); var absent = assertThrows(IngestionFailure.class, () -> chunk(missing, 0));
        assertEquals("DF_MANIFEST_CONFLICT", absent.code()); assertEquals("MISSING_RECEIPT", absent.reason()); assertEquals(before, counts());
    }

    @Test void publisherLeaseRemainsHeldAcrossActualSqlCommit() throws Exception {
        var managed = new ManagedRawFiles(rawRoot, owner); var callbacks = new AtomicInteger();
        JdbcTemplate instrumented = new JdbcTemplate(jdbc.getDataSource()) {
            @Override public int update(String sql, Object... args) {
                if (sql.stripLeading().startsWith("INSERT INTO ingestion_batch")) {
                    try {
                        var candidates = managed.candidates(100); assertEquals(1, candidates.size()); var blob = candidates.getFirst();
                        assertArrayEquals(csv(1), Files.readAllBytes(rawRoot.resolve(blob.reference())));
                        assertLeaseBusy(managed, blob);
                        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                            @Override public void beforeCommit(boolean readOnly) { assertLeaseBusy(managed, blob); callbacks.incrementAndGet(); }
                            @Override public void afterCommit() { assertLeaseBusy(managed, blob); assertEquals(1, count("ingest_receipt", "receipt_kind='PREPARE'")); callbacks.incrementAndGet(); }
                            @Override public void afterCompletion(int status) { assertEquals(STATUS_COMMITTED, status); assertLeaseBusy(managed, blob); callbacks.incrementAndGet(); }
                        });
                    } catch (java.io.IOException e) { throw new IllegalStateException(e); }
                }
                return super.update(sql, args);
            }
        };
        var service = services(instrumented, clients, "opaque-g3a"); var prepared = service.raw().prepare(request(ServiceOperation.RAW_PREPARE), input(), csv(1));
        assertEquals(3, callbacks.get()); assertRaw(prepared, csv(1));
        try (var released = managed.tryLease(managed.candidates(100).getFirst()).orElseThrow()) { assertNotNull(released); }
    }

    @Test void authenticatedMvcUsesRealGrantsAndSql() {
        String token = required("DF_G3A_HTTP_TOKEN"); String verifier = new BCryptPasswordEncoder(4).encode(token);
        new WebApplicationContextRunner().withUserConfiguration(DataflowApplication.class)
                .withBean(JdbcTemplate.class, () -> jdbc).withBean(JdbcTransactionManager.class, () -> new JdbcTransactionManager(jdbc.getDataSource()))
                .withPropertyValues("dataflow.runtime.mode=local-demo", "dataflow.runtime.http-port=18089", "dataflow.runtime.utb-origin=http://127.0.0.1:18088",
                        "dataflow.ingestion.enabled=true", "dataflow.ingestion.raw-root=" + rawRoot, "dataflow.ingestion.storage-owner=" + owner,
                        "dataflow.ingestion-grants.bindings[0].alias=opaque-g3a", "dataflow.ingestion-grants.bindings[0].client-id=ingest",
                        "dataflow.ingestion-grants.bindings[0].credential-id=key1", "dataflow.ingestion-grants.bindings[0].enabled=true",
                        "dataflow.service-security.clients[0].client-id=ingest", "dataflow.service-security.clients[0].kind=NIFI",
                        "dataflow.service-security.clients[0].enabled=true", "dataflow.service-security.clients[0].operations[0]=RAW_PREPARE",
                        "dataflow.service-security.clients[0].operations[1]=INGEST_CHUNK", "dataflow.service-security.clients[0].connection-ids[0]=" + connection,
                        "dataflow.service-security.clients[0].credentials[0].credential-id=key1", "dataflow.service-security.clients[0].credentials[0].enabled=true",
                        "dataflow.service-security.clients[0].credentials[0].expires-at=" + CLOCK.instant().plusSeconds(3600),
                        "dataflow.service-security.clients[0].credentials[0].verifier=" + verifier)
                .run(context -> {
                    assertNull(context.getStartupFailure());
                    MockMvc mvc = MockMvcBuilders.webAppContextSetup(context.getSourceApplicationContext()).addFilters(context.getBean(FilterChainProxy.class)).build();
                    var before = counts();
                    var unauth = mvc.perform(post("/internal/v1/raw-files:prepare").secure(true).contentType("application/octet-stream").content(csv(1))).andReturn().getResponse();
                    assertEquals(401, unauth.getStatus()); assertEquals(before, counts());
                    var request = mvcBase("/internal/v1/raw-files:prepare", token).contentType("application/octet-stream")
                            .header("X-File-Generation", generation.toString()).header("Idempotency-Key", generation.toString())
                            .header("X-File-Name", "journal.csv").header("X-Source-Format", "CSV").header("X-Schema-Version", "1").header("X-Business-Week", "2026-12-21").content(csv(2));
                    var response = mvc.perform(request).andReturn().getResponse(); assertEquals(201, response.getStatus());
                    var prepared = new Prepared(201, connection, UUID.fromString(response.getHeader("df-run-id")),
                            Integer.valueOf(response.getHeader("df-record-count")), Integer.valueOf(response.getHeader("df-expected-chunks")),
                            JSON.mapper.readValue(response.getContentAsByteArray(), new TypeReference<List<Envelope>>() {}), null, null);
                    assertRaw(prepared, csv(2)); before = counts();
                    var manifest = mvcBase("/internal/v1/ingest-chunks", token).contentType("application/json").header("X-Delivery-Mode", "MANIFEST_CHECK")
                            .header("X-Run-Id", prepared.runId().toString()).header("Idempotency-Key", prepared.runId().toString()).content(JSON.bytes(prepared.envelopes()));
                    assertEquals(200, mvc.perform(manifest).andReturn().getResponse().getStatus()); assertEquals(before, counts());
                    var invalid = JSON.mapper.valueToTree(prepared.envelopes()); ((ObjectNode) invalid.get(1)).put("ordinal", 99);
                    var denied = mvc.perform(manifest.content(JSON.bytes(invalid))).andReturn().getResponse();
                    assertEquals(409, denied.getStatus()); assertFalse(denied.getContentAsString().contains("AN01")); assertEquals(before, counts());
                    var send = mvcBase("/internal/v1/ingest-chunks", token).contentType("application/json").header("X-Delivery-Mode", "CHUNK")
                            .header("X-Run-Id", prepared.runId().toString()).header("X-Chunk-Seq", "0").header("Idempotency-Key", prepared.envelopes().getFirst().chunkKey().toString()).content(normalizedBody(prepared, 0));
                    var committed = mvc.perform(send).andReturn().getResponse(); assertEquals(200, committed.getStatus());
                    before = counts(); assertEquals(committed.getContentAsString(), mvc.perform(send).andReturn().getResponse().getContentAsString()); assertEquals(before, counts());
                    state(scope, "REVOKED"); before = counts(); assertEquals(403, mvc.perform(send).andReturn().getResponse().getStatus()); assertEquals(before, counts());
                    System.out.println("DF_G3A_FIX02_MVC realAuthentication=true realGrants=true realSql=true TCP=false statuses=401,201,200,409,200,200,403");
                });
    }

    @Test void prepareExpiryBoundariesPreserveNormalMalformedAndEmptyReceipts() throws Exception {
        longLivedCredentials();
        for (byte[] bytes : List.of(csv(1), "malformed".getBytes(StandardCharsets.UTF_8), csv(0))) {
            generation = UUID.randomUUID(); Preparation input = input(); var prepared = prepare(bytes);
            Instant expiry = committed(prepared, -1).plus(Duration.ofDays(14));
            var before = proof();
            var replay = prepareWith(reader(expiry.minusNanos(1000)), input, bytes);
            assertEquals(prepared.httpStatus() == 422 ? 422 : 200, replay.httpStatus());
            assertEquals(prepared.runId(), replay.runId()); assertEquals(prepared.recordCount(), replay.recordCount());
            assertEquals(prepared.envelopes(), replay.envelopes()); assertEquals(prepared.errorCode(), replay.errorCode());
            assertEquals(prepared.errorReason(), replay.errorReason()); assertEquals(before, proof());
            assertExpired(() -> prepareWith(reader(expiry), input, bytes)); assertEquals(before, proof());
            assertExpired(() -> prepareWith(reader(expiry.plusSeconds(1)), input, bytes)); assertEquals(before, proof());
            // Recreating the reader cannot reset a persisted receipt's age.
            assertExpired(() -> prepareWith(reader(expiry), input, bytes)); assertEquals(before, proof());
            assertRaw(prepared, bytes);
        }
    }

    @Test void chunkPartialReceiptUsesPersistedMicrosecondBoundaryAfterComplete() throws Exception {
        longLivedCredentials(); var prepared = prepare(csv(21));
        var partial = chunk(prepared, 0); assertEquals("PARTIAL", partial.runState());
        assertEquals("COMPLETE", chunk(prepared, 1).runState());
        Instant expiry = committed(prepared, 0).plus(Duration.ofDays(14)); var before = proof();
        assertEquals(partial, chunk(reader(expiry.minusNanos(1000)).chunks(), prepared, 0)); assertEquals(before, proof());
        assertExpired(() -> chunk(reader(expiry).chunks(), prepared, 0)); assertEquals(before, proof());
        assertExpired(() -> chunk(reader(expiry.plusSeconds(1)).chunks(), prepared, 0)); assertEquals(before, proof());
        assertExpired(() -> chunk(reader(expiry).chunks(), prepared, 0)); assertEquals(before, proof());
        assertEquals("COMPLETE", jdbc.queryForObject("SELECT state FROM ingestion_batch WHERE id=?", String.class, prepared.runId().toString()));
    }

    @Test void expiredReplayAfterNewGenerationDoesNotReactivateOldRun() throws Exception {
        longLivedCredentials(); Preparation oldInput = input(); var old = prepare(csv(1)); chunk(old, 0);
        Instant prepareExpiry = committed(old, -1).plus(Duration.ofDays(14));
        Instant chunkExpiry = committed(old, 0).plus(Duration.ofDays(14));
        generation = UUID.randomUUID(); var current = prepare(csv(2)); var currentReceipt = chunk(current, 0);
        var before = proof();
        assertExpired(() -> prepareWith(reader(prepareExpiry), oldInput, csv(1))); assertEquals(before, proof());
        assertExpired(() -> chunk(reader(chunkExpiry).chunks(), old, 0)); assertEquals(before, proof());
        assertEquals(currentReceipt, chunk(reader(chunkExpiry).chunks(), current, 0)); assertEquals(before, proof());
    }

    @Test void concurrentExpiredPrepareAndChunkReplaysHaveZeroDelta() throws Exception {
        longLivedCredentials(); Preparation input = input(); var prepared = prepare(csv(1)); chunk(prepared, 0);
        Instant expiry = committed(prepared, 0).plus(Duration.ofDays(14)).plusSeconds(1); var before = proof();
        for (boolean prepareMode : List.of(true, false)) {
            try (var pool = Executors.newFixedThreadPool(2)) {
                var start = new CountDownLatch(1);
                var a = pool.submit(() -> { await(start); var reader = servicesAt(new JdbcTemplate(source), clients, "opaque-g3a", Clock.fixed(expiry, ZoneOffset.UTC));
                    return assertExpired(() -> { if (prepareMode) prepareWith(reader, input, csv(1)); else chunk(reader.chunks(), prepared, 0); }); });
                var b = pool.submit(() -> { await(start); var reader = servicesAt(new JdbcTemplate(source), clients, "opaque-g3a", Clock.fixed(expiry, ZoneOffset.UTC));
                    return assertExpired(() -> { if (prepareMode) prepareWith(reader, input, csv(1)); else chunk(reader.chunks(), prepared, 0); }); });
                start.countDown(); assertEquals(a.get(30, TimeUnit.SECONDS).code(), b.get(30, TimeUnit.SECONDS).code());
            }
            assertEquals(before, proof());
        }
    }

    @Test void expiredReplayStillChecksAuthorityHashAndImmutableBindingFirst() throws Exception {
        longLivedCredentials(); Preparation input = input(); var prepared = prepare(csv(1)); chunk(prepared, 0);
        Instant expired = committed(prepared, 0).plus(Duration.ofDays(14)).plusSeconds(1); var reader = reader(expired);
        state(scope, "REVOKED"); var before = proof();
        var deniedPrepare = assertThrows(IngestionFailure.class, () -> prepareWith(reader, input, csv(1)));
        var deniedChunk = assertThrows(IngestionFailure.class, () -> chunk(reader.chunks(), prepared, 0));
        // Direct service authority hides an unavailable ROOT as404; the HTTP grant filter below returns403.
        assertEquals(404, deniedPrepare.status()); assertEquals(404, deniedChunk.status());
        assertEquals("DF_PERMISSION_DENIED", deniedPrepare.code()); assertEquals("DF_PERMISSION_DENIED", deniedChunk.code());
        assertNotEquals("RECEIPT_EXPIRED", deniedPrepare.reason()); assertNotEquals("RECEIPT_EXPIRED", deniedChunk.reason());
        assertEquals(before, proof()); state(scope, "ACTIVE"); before = proof();
        assertEquals("DF_FILE_VERSION_CONFLICT", assertThrows(IngestionFailure.class,
                () -> prepareWith(reader, input, csv(2))).code());
        var wrongFile = new Preparation(connection, generation, "other.csv", Format.CSV, "1", input.businessWeek(), input.correlationId());
        assertEquals("DF_FILE_VERSION_CONFLICT", assertThrows(IngestionFailure.class,
                () -> prepareWith(reader, wrongFile, csv(1))).code());
        JsonNode changed = JSON.tree(normalizedBody(prepared, 0));
        ((ObjectNode) changed.get(0).get("fields")).put("title", "changed");
        ((ObjectNode) changed.get(0).get("originalFields")).put("title", "changed");
        ((ObjectNode) changed.get(0).get("normalized")).put("title", "changed");
        UUID key = prepared.envelopes().getFirst().chunkKey();
        var dispatch = new IngestChunkService.Dispatch(Mode.CHUNK, prepared.runId(), 0, key);
        assertEquals("DF_IDEMPOTENCY_CONFLICT", assertThrows(IngestionFailure.class,
                () -> reader.chunks().ingest(request(ServiceOperation.INGEST_CHUNK), dispatch, JSON.bytes(changed))).code());
        assertEquals("DF_MANIFEST_CONFLICT", assertThrows(IngestionFailure.class,
                () -> reader.chunks().ingest(request(ServiceOperation.INGEST_CHUNK),
                        new IngestChunkService.Dispatch(Mode.CHUNK, prepared.runId(), 0, UUID.randomUUID()), normalizedBody(prepared, 0))).code());
        JsonNode wrongBinding = JSON.tree(normalizedBody(prepared, 0)); ((ObjectNode) wrongBinding.get(0)).put("rawRef", "wrong");
        assertEquals("DF_MANIFEST_CONFLICT", assertThrows(IngestionFailure.class,
                () -> reader.chunks().ingest(request(ServiceOperation.INGEST_CHUNK), dispatch, JSON.bytes(wrongBinding))).code());
        assertEquals(before, proof()); assertExpired(() -> prepareWith(reader, input, csv(1)));
        assertExpired(() -> chunk(reader.chunks(), prepared, 0)); assertEquals(before, proof());
    }

    @Test void expiredReceiptDoesNotExpireManifestOrOtherChunkSlots() throws Exception {
        longLivedCredentials(); var prepared = prepare(csv(41));
        Instant prepareExpiry = committed(prepared, -1).plus(Duration.ofDays(14)); var before = proof();
        var reader = reader(prepareExpiry);
        assertInstanceOf(ManifestAck.class, reader.chunks().ingest(request(ServiceOperation.INGEST_CHUNK),
                new IngestChunkService.Dispatch(Mode.MANIFEST_CHECK, prepared.runId(), null, prepared.runId()), JSON.bytes(prepared.envelopes())));
        assertEquals(before, proof());
        assertEquals("PARTIAL", chunk(reader.chunks(), prepared, 0).runState());
        Instant chunkExpiry = committed(prepared, 0).plus(Duration.ofDays(14)); reader = reader(chunkExpiry);
        var expiryReader = reader;
        before = proof(); assertExpired(() -> chunk(expiryReader.chunks(), prepared, 0)); assertEquals(before, proof());
        var next = chunk(reader.chunks(), prepared, 1); assertEquals("PARTIAL", next.runState()); assertEquals(20, next.accepted());
        assertTrue(committed(prepared, 1).plus(Duration.ofDays(14)).isAfter(chunkExpiry));
        before = proof(); assertEquals(next, chunk(reader.chunks(), prepared, 1)); assertEquals(before, proof());
        assertExpired(() -> chunk(expiryReader.chunks(), prepared, 0)); assertEquals(before, proof());
        assertEquals("COMPLETE", chunk(reader.chunks(), prepared, 2).runState());
    }

    @Test void expiredPrepareAndChunkMvcExposeOnlySanitized409() throws Exception {
        longLivedCredentials(); String token = required("DF_G3A_HTTP_TOKEN");
        var clock = new MutableClock(CLOCK.instant()); String verifier = new BCryptPasswordEncoder(4).encode(token);
        new WebApplicationContextRunner().withUserConfiguration(DataflowApplication.class)
                .withBean("fix03Clock", Clock.class, () -> clock, definition -> definition.setPrimary(true))
                .withBean(JdbcTemplate.class, () -> jdbc).withBean(JdbcTransactionManager.class, () -> new JdbcTransactionManager(jdbc.getDataSource()))
                .withPropertyValues("dataflow.runtime.mode=local-demo", "dataflow.runtime.http-port=18089", "dataflow.runtime.utb-origin=http://127.0.0.1:18088",
                        "dataflow.ingestion.enabled=true", "dataflow.ingestion.raw-root=" + rawRoot, "dataflow.ingestion.storage-owner=" + owner,
                        "dataflow.ingestion-grants.bindings[0].alias=opaque-g3a", "dataflow.ingestion-grants.bindings[0].client-id=ingest",
                        "dataflow.ingestion-grants.bindings[0].credential-id=key1", "dataflow.ingestion-grants.bindings[0].enabled=true",
                        "dataflow.service-security.clients[0].client-id=ingest", "dataflow.service-security.clients[0].kind=NIFI",
                        "dataflow.service-security.clients[0].enabled=true", "dataflow.service-security.clients[0].operations[0]=RAW_PREPARE",
                        "dataflow.service-security.clients[0].operations[1]=INGEST_CHUNK", "dataflow.service-security.clients[0].connection-ids[0]=" + connection,
                        "dataflow.service-security.clients[0].credentials[0].credential-id=key1", "dataflow.service-security.clients[0].credentials[0].enabled=true",
                        "dataflow.service-security.clients[0].credentials[0].expires-at=" + CLOCK.instant().plus(Duration.ofDays(60)),
                        "dataflow.service-security.clients[0].credentials[0].verifier=" + verifier)
                .run(context -> {
                    assertNull(context.getStartupFailure());
                    MockMvc mvc = MockMvcBuilders.webAppContextSetup(context.getSourceApplicationContext()).addFilters(context.getBean(FilterChainProxy.class)).build();
                    var upload = mvcBase("/internal/v1/raw-files:prepare", token).contentType("application/octet-stream")
                            .header("X-File-Generation", generation.toString()).header("Idempotency-Key", generation.toString())
                            .header("X-File-Name", "journal.csv").header("X-Source-Format", "CSV").header("X-Schema-Version", "1").header("X-Business-Week", "2026-12-21").content(csv(1));
                    var response = mvc.perform(upload).andReturn().getResponse(); assertEquals(201, response.getStatus());
                    var prepared = new Prepared(201, connection, UUID.fromString(response.getHeader("df-run-id")), 1, 1,
                            JSON.mapper.readValue(response.getContentAsByteArray(), new TypeReference<List<Envelope>>() {}), null, null);
                    var send = mvcBase("/internal/v1/ingest-chunks", token).contentType("application/json").header("X-Delivery-Mode", "CHUNK")
                            .header("X-Run-Id", prepared.runId().toString()).header("X-Chunk-Seq", "0").header("Idempotency-Key", prepared.envelopes().getFirst().chunkKey().toString()).content(normalizedBody(prepared, 0));
                    var original = mvc.perform(send).andReturn().getResponse(); assertEquals(200, original.getStatus()); var before = proof();
                    Instant prepareExpiry = committed(prepared, -1).plus(Duration.ofDays(14));
                    Instant chunkExpiry = committed(prepared, 0).plus(Duration.ofDays(14));
                    clock.now = prepareExpiry.minusNanos(1000); assertEquals(200, mvc.perform(upload).andReturn().getResponse().getStatus()); assertEquals(before, proof());
                    clock.now = prepareExpiry; assertExpiredMvc(mvc.perform(upload).andReturn().getResponse(), token, prepared); assertEquals(before, proof());
                    clock.now = prepareExpiry.plusSeconds(1); assertExpiredMvc(mvc.perform(upload).andReturn().getResponse(), token, prepared); assertEquals(before, proof());
                    clock.now = chunkExpiry.minusNanos(1000); var fresh = mvc.perform(send).andReturn().getResponse();
                    assertEquals(200, fresh.getStatus()); assertEquals(original.getContentAsString(), fresh.getContentAsString()); assertEquals(before, proof());
                    clock.now = chunkExpiry; assertExpiredMvc(mvc.perform(send).andReturn().getResponse(), token, prepared); assertEquals(before, proof());
                    clock.now = chunkExpiry.plusSeconds(1); assertExpiredMvc(mvc.perform(send).andReturn().getResponse(), token, prepared); assertEquals(before, proof());
                    state(scope, "REVOKED"); before = proof();
                    var deniedPrepare = mvc.perform(upload).andReturn().getResponse(); var deniedChunk = mvc.perform(send).andReturn().getResponse();
                    assertEquals(403, deniedPrepare.getStatus()); assertEquals(403, deniedChunk.getStatus());
                    assertFalse(deniedPrepare.getContentAsString().contains("RECEIPT_EXPIRED"));
                    assertFalse(deniedChunk.getContentAsString().contains("RECEIPT_EXPIRED")); assertEquals(before, proof());
                    System.out.println("DF_G3A_FIX03_MVC paths=PREPARE,CHUNK before=200 exact=409 after=409 revoked=403 realSecurity=true realSql=true TCP=false");
                });
    }

    private static void assertExpiredMvc(org.springframework.mock.web.MockHttpServletResponse response, String token, Prepared prepared) throws Exception {
        assertEquals(409, response.getStatus()); assertEquals("no-store", response.getHeader("Cache-Control"));
        JsonNode error = JSON.tree(response.getContentAsByteArray()).path("error");
        assertEquals("DF_MISSING_CONTENT", error.path("code").asString());
        // The existing canonical error DTO carries the diagnostic reason in sourceCode.
        assertEquals("RECEIPT_EXPIRED", error.path("sourceCode").asString());
        assertTrue(error.path("retryable").isBoolean()); assertFalse(error.path("retryable").asBoolean());
        for (String privateValue : List.of(token, prepared.runId().toString(), "receiptId", "runState", "AN01", "Title")) {
            assertFalse(response.getContentAsString().contains(privateValue), "Cached or sensitive success data in expiry error");
        }
    }
    private void longLivedCredentials() throws Exception {
        clients = properties(true, true, CLOCK.instant().plus(Duration.ofDays(60)));
        var services = services(jdbc, clients, "opaque-g3a"); raw = services.raw(); chunks = services.chunks();
    }
    private Services reader(Instant now) throws Exception { return servicesAt(jdbc, clients, "opaque-g3a", Clock.fixed(now, ZoneOffset.UTC)); }
    private Prepared prepareWith(Services services, Preparation input, byte[] bytes) {
        var original = request(ServiceOperation.RAW_PREPARE);
        var request = new CurrentServiceGrants.VerifiedRequest(original.clientId(), original.credentialId(), original.target(), original.scope(), input.correlationId());
        return services.raw().prepare(request, input, bytes);
    }
    private Instant committed(Prepared prepared, int seq) {
        LocalDateTime value = jdbc.queryForObject("SELECT committed_at FROM ingest_receipt WHERE scope_key=? AND run_id=? AND chunk_seq=?",
                (row, n) -> row.getObject(1, LocalDateTime.class), scope.toString(), prepared.runId().toString(), seq);
        assertNotNull(value); assertEquals(0, value.getNano() % 1000); return value.toInstant(ZoneOffset.UTC);
    }
    private record Proof(List<String> rows, List<String> rawFiles) {}
    private Proof proof() throws Exception {
        var rows = new ArrayList<String>(); var observer = new JdbcTemplate(observerSource);
        for (String table : List.of("source_connection", "source_identity", "ingestion_batch", "source_record", "processing_result",
                "work_item", "work_evidence", "confirmed_weekly_snapshot", "ingest_receipt", "audit_log", "report_sync")) {
            rows.addAll(observer.query("SELECT * FROM " + table + " WHERE scope_key=? ORDER BY id", (row, n) -> {
                var values = new ArrayList<String>(); values.add(table);
                for (int i = 1; i <= row.getMetaData().getColumnCount(); i++) values.add(row.getString(i));
                return JSON.write(values);
            }, scope.toString()));
        }
        var files = new ArrayList<String>();
        for (String ref : observer.queryForList("SELECT raw_ref FROM source_record WHERE scope_key=? AND record_kind='RAW_FILE' ORDER BY id", String.class, scope.toString())) {
            Path file = rawRoot.resolve(ref).normalize(); assertTrue(file.startsWith(rawRoot));
            assertTrue(Files.isRegularFile(file, java.nio.file.LinkOption.NOFOLLOW_LINKS));
            files.add(ref + ":" + ImmutableRawStore.sha256(Files.readAllBytes(file)));
        }
        return new Proof(List.copyOf(rows), List.copyOf(files));
    }
    private static IngestionFailure assertExpired(org.junit.jupiter.api.function.Executable action) {
        var failure = assertThrows(IngestionFailure.class, action);
        assertEquals(409, failure.status()); assertEquals("DF_MISSING_CONTENT", failure.code()); assertEquals("RECEIPT_EXPIRED", failure.reason());
        return failure;
    }
    private static final class MutableClock extends Clock {
        volatile Instant now;
        MutableClock(Instant now) { this.now = now; }
        @Override public ZoneId getZone() { return ZoneOffset.UTC; }
        @Override public Clock withZone(ZoneId zone) { return Clock.fixed(now, zone); }
        @Override public Instant instant() { return now; }
    }

    private static void assertLeaseBusy(ManagedRawFiles managed, ManagedRawFiles.Blob blob) {
        try { var unexpected = managed.tryLease(blob); if (unexpected.isPresent()) { unexpected.get().close(); fail("Publisher lease released before commit callbacks completed"); } }
        catch (java.io.IOException e) { throw new IllegalStateException(e); }
    }
    private MockHttpServletRequestBuilder mvcBase(String route, String token) {
        return post(route).secure(true).header("Authorization", "Bearer " + token).header("X-Correlation-Id", generation.toString()).header("X-Connection-Id", connection.toString());
    }
    private List<java.util.Map<String, Object>> nativeRows(Prepared p) {
        return jdbc.queryForList("SELECT ordinal,physical_start_line,json_pointer,original_cells FROM source_record WHERE scope_key=? AND run_id=? AND record_kind='OCCURRENCE' ORDER BY ordinal", scope.toString(), p.runId().toString());
    }
    private void assertRaw(Prepared p, byte[] expected) throws Exception {
        var row = jdbc.queryForMap("SELECT raw_ref,raw_hash,byte_size FROM source_record WHERE scope_key=? AND run_id=? AND record_kind='RAW_FILE'", scope.toString(), p.runId().toString());
        assertEquals(ImmutableRawStore.sha256(expected), row.get("raw_hash")); assertEquals(expected.length, ((Number) row.get("byte_size")).intValue());
        assertArrayEquals(expected, Files.readAllBytes(rawRoot.resolve(row.get("raw_ref").toString())));
    }
    private byte[] normalizedBody(Prepared prepared, int seq) {
        var tree = JSON.mapper.valueToTree(prepared.envelopes().stream().filter(e -> e.chunkSeq() == seq).toList());
        for (var row : tree) {
            var n = (ObjectNode) row.get("normalized"); var f = row.get("fields");
            if (!f.get("title").isNull()) n.put("title", f.get("title").asString().trim());
            if (!f.get("status").isNull()) n.put("status", f.get("status").asString().toUpperCase(java.util.Locale.ROOT));
        }
        return JSON.bytes(tree);
    }

    private record Services(RawPreparationService raw, IngestChunkService chunks) {}
    private Services services(JdbcTemplate sql, ServiceSecurityProperties registry, String alias) throws Exception {
        return servicesAt(sql, registry, alias, CLOCK);
    }
    private Services servicesAt(JdbcTemplate sql, ServiceSecurityProperties registry, String alias, Clock clock) throws Exception {
        var authority = new JdbcIngestionAuthority(sql, registry,
                new OpaqueGrantBindings(List.of(new OpaqueGrantBindings.Binding(alias, "ingest", "key1", true))), clock);
        var repository = new IngestionRepository(sql, JSON); var parser = new NativeLexicalParser();
        var envelopes = new LexicalEnvelopeFactory(); var validator = new ManifestValidator(JSON);
        var manager = new JdbcTransactionManager(sql.getDataSource());
        var rawService = new RawPreparationService(repository, authority, new ImmutableRawStore(rawRoot, owner), parser, envelopes, validator, JSON, clock, manager);
        return new Services(rawService, new IngestChunkService(repository, authority, rawService, envelopes, validator,
                new CoreRowClassifier(JSON), JSON, clock, manager));
    }
    private JdbcTemplate blockAtAudit(CountDownLatch reached, CountDownLatch release) {
        return new JdbcTemplate(source) {
            @Override public int update(String sql, Object... args) {
                if (sql.stripLeading().startsWith("INSERT INTO audit_log")) {
                    reached.countDown(); await(release);
                }
                return super.update(sql, args);
            }
        };
    }
    private JdbcTemplate signalInitialSnapshot(CountDownLatch ready) {
        var signalled = new AtomicBoolean();
        return new JdbcTemplate(source) {
            @Override public <T> List<T> query(String sql, RowMapper<T> mapper, Object... args) {
                var rows = super.query(sql, mapper, args);
                if (sql.contains("JOIN source_connection root") && !sql.contains("FOR ") && signalled.compareAndSet(false, true)) ready.countDown();
                return rows;
            }
        };
    }
    private static void await(CountDownLatch latch) {
        try { assertTrue(latch.await(10, TimeUnit.SECONDS)); }
        catch (InterruptedException e) { Thread.currentThread().interrupt(); throw new IllegalStateException("Interrupted G3A fixture", e); }
    }
    private ServiceSecurityProperties properties(boolean clientOn, boolean keyOn, Instant expiry) {
        // Verifier is a valid synthetic bcrypt fixture; service calls below start from an already verified request.
        String verifier = "$2a$04$" + "a".repeat(53);
        return new ServiceSecurityProperties(Duration.ofSeconds(30), Duration.ofSeconds(5), List.of(
                new ServiceSecurityProperties.Client("ingest", ServiceOperation.PrincipalKind.NIFI, clientOn,
                        Set.of(ServiceOperation.RAW_PREPARE, ServiceOperation.INGEST_CHUNK), Set.of(), Set.of(connection),
                        List.of(new ServiceSecurityProperties.Credential("key1", keyOn, expiry, verifier)))));
    }
    private CurrentServiceGrants.VerifiedRequest request(ServiceOperation operation) {
        return new CurrentServiceGrants.VerifiedRequest("ingest", "key1", new ServiceOperation.Target(operation, null),
                new CurrentServiceGrants.ConnectionScope(connection), generation);
    }
    private Preparation input() { return new Preparation(connection, generation, "journal.csv", Format.CSV, "1", LocalDate.parse("2026-12-21"), generation); }
    private Prepared prepare(byte[] bytes) { return raw.prepare(request(ServiceOperation.RAW_PREPARE), input(), bytes); }
    private ChunkReceipt chunk(Prepared prepared, int seq) { return chunk(chunks, prepared, seq); }
    private ChunkReceipt chunk(IngestChunkService service, Prepared prepared, int seq) {
        var rows = prepared.envelopes().stream().filter(e -> e.chunkSeq() == seq).toList();
        var body = JSON.mapper.valueToTree(rows);
        for (var e : body) {
            var normalized = (tools.jackson.databind.node.ObjectNode) e.get("normalized");
            if (!e.path("fields").path("title").isNull()) normalized.put("title", e.get("fields").get("title").asString().trim());
            if (!e.path("fields").path("status").isNull()) normalized.put("status", e.get("fields").get("status").asString().toUpperCase(java.util.Locale.ROOT));
        }
        return (ChunkReceipt) service.ingest(request(ServiceOperation.INGEST_CHUNK),
                new IngestChunkService.Dispatch(Mode.CHUNK, prepared.runId(), seq, rows.getFirst().chunkKey()), JSON.bytes(body));
    }
    private byte[] csv(int count) {
        var value = new StringBuilder(HEADER);
        for (int i = 1; i <= count; i++) value.append("1,J").append(i).append(",AN01,2026-12-22,W").append(i)
                .append(",Title,done,2026-12-22T10:00:00+07:00,1\n");
        return value.toString().getBytes(StandardCharsets.UTF_8);
    }
    private int count(String table, String condition) {
        assertTrue(Set.of("source_connection", "ingestion_batch", "source_record", "processing_result", "ingest_receipt", "audit_log", "work_item", "work_evidence").contains(table));
        return new JdbcTemplate(observerSource).queryForObject("SELECT COUNT(*) FROM " + table + " WHERE scope_key=? AND " + condition, Integer.class, scope.toString());
    }
    private List<Object> counts() {
        var result = new ArrayList<Object>();
        for (String table : List.of("ingestion_batch", "source_record", "processing_result", "ingest_receipt", "audit_log", "work_item", "work_evidence")) result.add(count(table, "1=1"));
        result.add(new JdbcTemplate(observerSource).queryForMap("SELECT candidate_version,coverage_version,version FROM source_connection WHERE id=?", scope.toString()));
        return result;
    }
    private void state(UUID id, String state) {
        jdbc.update("UPDATE source_connection SET state=?,version=version+1,updated_at=UTC_TIMESTAMP(6) WHERE scope_key=? AND id=?", state, scope.toString(), id.toString());
    }
    private static String required(String name) {
        String value = System.getenv(name); if (value == null || value.isBlank()) throw new IllegalStateException("Missing explicit G3A runtime prerequisite: " + name);
        return value;
    }

    /** Test-only identities; production G2B datasource/roles are deliberately unchanged. */
    private static final class GuardedFixtureSource extends DriverManagerDataSource {
        private final DataflowDatabaseTarget target;
        private final String account;
        GuardedFixtureSource(DataflowDatabaseTarget target, String account, String password) {
            assertTrue(Set.of("df_g3a_fault", "df_g3a_observer").contains(account));
            this.target = target; this.account = account;
            setUrl(target.jdbcUrl()); setUsername(account); setPassword(password);
        }
        @Override protected Connection getConnectionFromDriver(Properties properties) throws SQLException {
            if (!account.equals(properties.getProperty("user")) || !getPassword().equals(properties.getProperty("password"))
                    || !target.jdbcUrl().equals(getUrl())) throw new SQLNonTransientConnectionException("Unverified G3A fixture target", "08004");
            Connection result = null;
            try {
                result = super.getConnectionFromDriver(properties);
                try (var statement = result.createStatement()) {
                    try (var identity = statement.executeQuery("SELECT @@server_uuid,DATABASE(),CURRENT_USER(),@@port,@@require_secure_transport")) {
                        if (!identity.next() || !target.serverUuid().toString().equals(identity.getString(1))
                                || !target.schema().equals(identity.getString(2)) || !(account + "@%").equals(identity.getString(3))
                                || identity.getInt(4) != 3306 || !identity.getBoolean(5)) throw new SQLException("G3A identity mismatch", "08004");
                    }
                    try (var cipher = statement.executeQuery("SHOW SESSION STATUS LIKE 'Ssl_cipher'")) {
                        if (!cipher.next() || cipher.getString(2).isBlank()) throw new SQLException("G3A fixture requires TLS", "08004");
                    }
                }
                return result;
            } catch (SQLException error) {
                if (result != null) try { result.close(); } catch (SQLException ignored) { }
                throw new SQLNonTransientConnectionException("G3A fixture connection/identity check failed", error.getSQLState(), error.getErrorCode());
            }
        }
    }
}
