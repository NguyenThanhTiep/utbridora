package vn.utbridora.auth.operations;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInfo;
import org.junit.jupiter.api.Timeout;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.transaction.support.TransactionTemplate;

import java.sql.Connection;
import java.sql.SQLException;
import java.sql.SQLNonTransientConnectionException;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.Map;
import java.util.Properties;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.*;
import static vn.utbridora.auth.operations.ScopedLedgerReadAdapter.*;

/** Uses only the explicitly provisioned UTBridora demo instance owned by the DataFlow probe. */
@EnabledIfEnvironmentVariable(named = "DF_G2C_MYSQL_IT", matches = "true")
@Timeout(90)
class ScopedLedgerReadMySqlIT {
    private final Instant now = Instant.now();
    private final UUID actor = UUID.randomUUID(), organization = UUID.randomUUID(), caseId = UUID.randomUUID();
    private final UUID key = UUID.randomUUID();
    private final LocalDate week = LocalDate.parse("2026-12-21");
    private final Clock clock = Clock.fixed(now, ZoneOffset.UTC);
    private JdbcTemplate jdbc;
    private JdbcTemplate observer;
    private DataSourceTransactionManager manager;
    private TransactionTemplate transactions;
    private OperationLedger writer;

    public record Reply(String reportId) {}

    @BeforeEach
    void setup(TestInfo info) {
        jdbc = new JdbcTemplate(new VerifiedSource("df_utb_probe", required("DF_G2C_APP_PASSWORD")));
        observer = new JdbcTemplate(new VerifiedSource("df_utb_observer", required("DF_G2C_OBSERVER_PASSWORD")));
        manager = new DataSourceTransactionManager(jdbc.getDataSource());
        transactions = new TransactionTemplate(manager);
        writer = new OperationLedger(jdbc, clock);
        if (!info.getTestMethod().orElseThrow().getName().equals("freshNativeSchema")) {
            jdbc.update("""
                    INSERT INTO users(id,email,password_hash,display_name,status,security_version,failed_attempts,created_at,updated_at)
                    VALUES (?,?,'!NO_LOGIN!','DataFlow isolated probe','ACTIVE',0,0,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))
                    """, actor.toString(), actor + "@example.invalid");
        }
    }

    @Test void freshNativeSchema() throws Exception {
        var source = new VerifiedSource("df_utb_migrator", required("DF_G2C_MIGRATION_PASSWORD"));
        var migration = Flyway.configure().dataSource(source)
                .locations("filesystem:" + Path.of("src/main/resources/db/migration/base").toAbsolutePath(),
                        "filesystem:" + Path.of("src/main/resources/db/migration/main").toAbsolutePath(),
                        "filesystem:" + Path.of("src/main/resources/db/migration/week4-t3").toAbsolutePath())
                .javaMigrations(new db.migration.base.V32__converge_week3_lineages(),
                        new db.migration.base.V40__converge_week4_file_and_grade_lineages(),
                        new db.migration.base.V46__organization_onboarding())
                .cleanDisabled(true).baselineOnMigrate(false).createSchemas(false).load();
        assertEquals(0, new JdbcTemplate(source).queryForObject(
                "SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE()", Integer.class));
        assertEquals(74, migration.info().pending().length, "Expected 71 source SQL and three existing Java migrations");
        int applied = migration.migrate().migrationsExecuted;
        assertEquals(74, applied);
        migration.validate();
        assertEquals(0, migration.migrate().migrationsExecuted);
        new JdbcTemplate(source).execute("""
                CREATE TABLE df_g2c_probe_effects (
                  command_id VARCHAR(36) NOT NULL,
                  actor_id VARCHAR(36) NOT NULL,
                  organization_id VARCHAR(36) NOT NULL,
                  case_id VARCHAR(36) NOT NULL,
                  week_start DATE NOT NULL,
                  binding_hash CHAR(64) NOT NULL,
                  report_id VARCHAR(36) NOT NULL,
                  PRIMARY KEY(actor_id,organization_id,command_id),
                  CONSTRAINT fk_df_g2c_test_actor FOREIGN KEY(actor_id) REFERENCES users(id)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
                """);
        System.out.println("DF_G2C_NATIVE_SCHEMA migrations=" + applied + " secondMigrate=0 testOnlyEffectTable=true");
    }

    @Test void committedReceiptAndExpiredCacheAreReadOnly() {
        var binding = binding(Map.of("snapshotId", UUID.randomUUID().toString()));
        Reply reply = write(binding, null, null, false);
        var reader = reader(binding, this::canonical);
        var result = reader.read(request());
        assertEquals(Outcome.COMMITTED, result.outcome());
        assertEquals(UUID.fromString(reply.reportId()), result.effectRef());
        assertNotNull(result.responseJson());
        assertEquals(Outcome.COMMITTED, reader.read(request()).outcome());
        assertEquals(1, effects());
        assertEquals(1, records());
        jdbc.update("UPDATE operation_records SET response_json=NULL,response_expires_at=NULL WHERE actor_id=?",
                actor.toString());
        var historical = reader.read(request());
        assertEquals(Outcome.COMMITTED, historical.outcome());
        assertEquals("HISTORICAL_EFFECT_ONLY", historical.reason());
        assertNull(historical.responseJson());
        var changed = binding(Map.of("snapshotId", UUID.randomUUID().toString()));
        assertEquals("BINDING_CONFLICT", reader(changed, this::canonical).read(request()).reason());
        assertEquals(1, effects());
        String cipher = jdbc.queryForObject("SHOW SESSION STATUS LIKE 'Ssl_cipher'", (row, ignored) -> row.getString(2));
        assertNotNull(cipher);
        assertFalse(cipher.isBlank());
        System.out.println("DF_G2C_RECEIPT committed=true cachePurgeSafe=true effects=1 tls=" + cipher);
    }

    @Test void inflightCommitWaitsForActualNativeLedgerWriter() throws Exception {
        var binding = binding(Map.of("value", 1));
        var entered = new CountDownLatch(1);
        var release = new CountDownLatch(1);
        try (ExecutorService pool = Executors.newFixedThreadPool(2)) {
            var write = pool.submit(() -> write(binding, entered, release, false));
            assertTrue(entered.await(12, TimeUnit.SECONDS));
            assertEquals(0, records(), "nonlocking absence is deliberately inconclusive");
            var read = pool.submit(() -> reader(binding, this::canonical).read(request()));
            awaitLockWait(() -> { assertFalse(read.isDone()); release.countDown(); });
            Reply committed = write.get(15, TimeUnit.SECONDS);
            var result = read.get(15, TimeUnit.SECONDS);
            assertEquals(Outcome.COMMITTED, result.outcome());
            assertEquals(UUID.fromString(committed.reportId()), result.effectRef());
            assertEquals(1, effects());
            System.out.println("DF_G2C_FENCE inflightCommit=COMMITTED lockWaitObserved=true effects=1");
        } finally { release.countDown(); }
    }

    @Test void lockTimeoutIsUnverifiedWhileWriterMayStillCommit() throws Exception {
        var binding = binding(Map.of("value", 2));
        var entered = new CountDownLatch(1);
        var release = new CountDownLatch(1);
        try (ExecutorService pool = Executors.newFixedThreadPool(2)) {
            var write = pool.submit(() -> write(binding, entered, release, false));
            assertTrue(entered.await(12, TimeUnit.SECONDS));
            var read = pool.submit(() -> reader(binding, this::canonical).read(request()));
            awaitLockWait(() -> {});
            var uncertain = read.get(15, TimeUnit.SECONDS);
            assertEquals(Outcome.UNVERIFIED, uncertain.outcome());
            assertEquals("LOCK_WAIT_UNVERIFIED", uncertain.reason());
            release.countDown();
            write.get(15, TimeUnit.SECONDS);
            assertEquals(1, effects());
            System.out.println("DF_G2C_FENCE timeout=UNVERIFIED eventualEffects=1");
        } finally { release.countDown(); }
    }

    @Test void writerRollbackAllowsFencedPointInTimeAbsence() throws Exception {
        var binding = binding(Map.of("value", 3));
        var entered = new CountDownLatch(1);
        var release = new CountDownLatch(1);
        try (ExecutorService pool = Executors.newFixedThreadPool(2)) {
            var write = pool.submit(() -> assertThrows(IllegalStateException.class,
                    () -> write(binding, entered, release, true)));
            assertTrue(entered.await(12, TimeUnit.SECONDS));
            var read = pool.submit(() -> reader(binding, this::canonical).read(request()));
            awaitLockWait(release::countDown);
            write.get(15, TimeUnit.SECONDS);
            assertEquals(Outcome.NOT_COMMITTED, read.get(15, TimeUnit.SECONDS).outcome());
            assertEquals(0, effects());
            assertEquals(0, records());
            System.out.println("DF_G2C_FENCE writerRollback=NOT_COMMITTED effects=0 records=0");
        } finally { release.countDown(); }
    }

    @Test void absentReaderFencesLaterWriterWithoutCreatingReservation() throws Exception {
        var binding = binding(Map.of("value", 4));
        var readEntered = new CountDownLatch(1);
        var releaseRead = new CountDownLatch(1);
        var writerEntered = new CountDownLatch(1);
        try (ExecutorService pool = Executors.newFixedThreadPool(2)) {
            var read = pool.submit(() -> reader(binding, (b, effect) -> {
                readEntered.countDown();
                await(releaseRead);
                return canonical(b, effect);
            }).read(request()));
            assertTrue(readEntered.await(12, TimeUnit.SECONDS));
            assertEquals(0, records());
            var write = pool.submit(() -> write(binding, writerEntered, null, false));
            awaitLockWait(() -> {
                assertEquals(1, writerEntered.getCount(), "gap fence must block native reservation before mutation");
                releaseRead.countDown();
            });
            assertEquals(Outcome.NOT_COMMITTED, read.get(15, TimeUnit.SECONDS).outcome());
            Reply first = write.get(15, TimeUnit.SECONDS);
            Reply replay = transactions.execute(status -> writer.execute(command(binding), Reply.class, () -> {
                fail("same-key replay must not repeat effect"); return null;
            }, Reply::reportId));
            assertEquals(first, replay);
            assertEquals(1, effects());
            assertEquals(1, records());
            System.out.println("DF_G2C_FENCE gapLock=true readerReservationRows=0 sameKeyEffects=1");
        } finally { releaseRead.countDown(); }
    }

    @Test void freshAuthorityDenialDoesNotReadLedgerOrCreateEffects() {
        var checked = new AtomicInteger();
        var binding = binding(Map.of("value", 5));
        var denied = new ScopedLedgerReadAdapter(jdbc, manager, request -> {
            checked.incrementAndGet();
            throw new OperationFailure(403, "DENIED", "synthetic current authority denial", null);
        }, (b, effect) -> { fail(); return null; }, clock);
        assertEquals(403, assertThrows(OperationFailure.class, () -> denied.read(request())).status);
        assertEquals(1, checked.get());
        assertEquals(0, records());
        assertEquals(0, effects());
    }

    private ScopedLedgerReadAdapter reader(Binding b, CanonicalTarget target) {
        return new ScopedLedgerReadAdapter(jdbc, manager, request -> b, target, clock);
    }

    /** Test-only canonical effect fixture, not production report/projection validation. */
    private TargetProof canonical(Binding b, UUID effect) {
        var rows = jdbc.query("""
                SELECT report_id,binding_hash FROM df_g2c_probe_effects
                WHERE actor_id=? AND organization_id=? AND case_id=? AND week_start=? AND command_id=? FOR SHARE
                """, (row, ignored) -> Map.entry(UUID.fromString(row.getString(1)), row.getString(2)),
                b.actorId().toString(), b.organizationId().toString(), b.caseId().toString(), b.weekStart(),
                b.commandId().toString());
        String hash = OperationLedger.payloadHash(b.canonicalPayload());
        if (rows.isEmpty()) return new TargetProof(caseId, week, key, hash, TargetState.NO_EFFECT, null);
        var row = rows.getFirst();
        return new TargetProof(caseId, week, key, row.getValue(),
                row.getKey().equals(effect) ? TargetState.MATCHING_EFFECT : TargetState.CONFLICT, row.getKey());
    }

    private Reply write(Binding b, CountDownLatch entered, CountDownLatch release, boolean rollback) {
        return transactions.execute(status -> writer.execute(command(b), Reply.class, () -> {
            String report = UUID.randomUUID().toString();
            jdbc.update("""
                    INSERT INTO df_g2c_probe_effects(command_id,actor_id,organization_id,case_id,week_start,binding_hash,report_id)
                    VALUES (?,?,?,?,?,?,?)
                    """, b.commandId().toString(), b.actorId().toString(), b.organizationId().toString(), b.caseId().toString(),
                    b.weekStart(), OperationLedger.payloadHash(b.canonicalPayload()), report);
            if (entered != null) entered.countDown();
            if (release != null) await(release);
            if (rollback) throw new IllegalStateException("synthetic rollback");
            return new Reply(report);
        }, Reply::reportId));
    }

    private void awaitLockWait(Runnable observed) throws SQLException {
        try (Connection connection = observer.getDataSource().getConnection();
             var statement = connection.prepareStatement("""
                     SELECT COUNT(*) FROM performance_schema.data_lock_waits w
                     JOIN performance_schema.data_locks b ON b.ENGINE_LOCK_ID=w.BLOCKING_ENGINE_LOCK_ID
                     WHERE b.OBJECT_SCHEMA=DATABASE() AND b.OBJECT_NAME='operation_records'
                     """)) {
            long end = System.nanoTime() + TimeUnit.SECONDS.toNanos(4);
            do {
                try (var result = statement.executeQuery()) {
                    assertTrue(result.next());
                    if (result.getInt(1) > 0) { observed.run(); return; }
                }
                try { Thread.sleep(25); } catch (InterruptedException interrupted) {
                    Thread.currentThread().interrupt(); fail("interrupted");
                }
            } while (System.nanoTime() < end);
            fail("actual MySQL lock wait not observed");
        }
    }

    private Binding binding(Object payload) {
        return new Binding(actor, organization, caseId, week, key, 1, now.minusSeconds(30), now.plusSeconds(3600), payload);
    }
    private Request request() { return new Request(caseId, week, key); }
    private OperationLedger.Command command(Binding b) {
        return new OperationLedger.Command(actor.toString(), organization.toString(), "DF_DRAFT_HANDOFF", key.toString(),
                b.canonicalPayload(), 201);
    }
    private int effects() { return jdbc.queryForObject("SELECT COUNT(*) FROM df_g2c_probe_effects WHERE actor_id=?", Integer.class, actor.toString()); }
    private int records() { return jdbc.queryForObject("SELECT COUNT(*) FROM operation_records WHERE actor_id=?", Integer.class, actor.toString()); }
    private static void await(CountDownLatch latch) {
        try { if (!latch.await(20, TimeUnit.SECONDS)) throw new IllegalStateException("bounded synthetic latch timeout"); }
        catch (InterruptedException e) { Thread.currentThread().interrupt(); throw new IllegalStateException(e); }
    }
    private static String required(String name) {
        String value = System.getenv(name);
        if (value == null || value.isBlank()) throw new IllegalStateException("Missing owned G2C probe setting");
        return value;
    }

    private static final class VerifiedSource extends DriverManagerDataSource {
        private final String account;
        private final String expectedUuid;
        private VerifiedSource(String account, String password) {
            int port = Integer.parseInt(required("DF_G2C_PORT"));
            if (port != 13309 && port != 13319) throw new IllegalArgumentException("Unapproved demo port");
            this.account = account;
            expectedUuid = UUID.fromString(required("DF_G2C_SERVER_UUID")).toString();
            setUsername(account); setPassword(password);
            setUrl("jdbc:mysql://127.0.0.1:" + port + "/utbridora_df_demo?sslMode=REQUIRED&connectionTimeZone=UTC"
                    + "&forceConnectionTimeZoneToSession=true&connectTimeout=3000&socketTimeout=15000"
                    + "&allowMultiQueries=false&allowPublicKeyRetrieval=false");
        }
        @Override protected Connection getConnectionFromDriver(Properties properties) throws SQLException {
            if (!account.equals(properties.getProperty("user"))) throw new SQLNonTransientConnectionException("Account mismatch", "08004");
            Connection c = super.getConnectionFromDriver(properties);
            try (var statement = c.createStatement(); var row = statement.executeQuery(
                    "SELECT @@server_uuid,DATABASE(),CURRENT_USER(),@@port,@@read_only+@@super_read_only")) {
                if (!row.next() || !expectedUuid.equals(row.getString(1)) || !"utbridora_df_demo".equals(row.getString(2))
                        || !row.getString(3).startsWith(account + "@") || row.getInt(4) != 3306 || row.getInt(5) != 0) {
                    throw new SQLNonTransientConnectionException("Unverified isolated demo identity", "08004");
                }
                return c;
            } catch (SQLException rejected) { c.close(); throw rejected; }
        }
    }
}

