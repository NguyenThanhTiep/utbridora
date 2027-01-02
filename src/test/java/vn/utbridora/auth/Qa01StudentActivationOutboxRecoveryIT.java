package vn.utbridora.auth;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.transaction.support.TransactionTemplate;
import org.testcontainers.containers.MySQLContainer;

import vn.utbridora.auth.modules.student.port.StudentActivationEventPort;
import vn.utbridora.auth.modules.student.port.StudentActivationEventPort.StudentAccountActivatedEvent;
import vn.utbridora.auth.tokens.StudentActivationEventWorker;
import vn.utbridora.auth.tokens.StudentActivationEvents;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static vn.utbridora.auth.operations.WorkflowValues.JSON;

class Qa01StudentActivationOutboxRecoveryIT {
    @Test
    void ASX01_retryWindowPreservesPendingRowAndDoesNotReplayAcknowledgedSibling() {
        try (var mysql = new MySQLContainer<>("mysql:8.4")
            .withDatabaseName("qa_activation_recovery").withPassword(id())) {
            mysql.start();
            var ds = new DriverManagerDataSource(mysql.getJdbcUrl(), mysql.getUsername(), mysql.getPassword());
            Flyway.configure().dataSource(ds).load().migrate();
            var jdbc = new JdbcTemplate(ds);
            var manager = new DataSourceTransactionManager(ds);
            var tx = new TransactionTemplate(manager);
            Instant start = Instant.parse("2027-01-02T00:00:00Z");
            var clock = mock(Clock.class);
            var now = new AtomicReference<>(start);
            when(clock.instant()).thenAnswer(call -> now.get());
            when(clock.getZone()).thenReturn(ZoneOffset.UTC);

            String school = id(), user = id(), roster = id();
            String delayed = "00000000-0000-4000-8000-000000000001";
            String ready = "00000000-0000-4000-8000-000000000002";
            seed(jdbc, school, user, roster, delayed, ready, start);
            List<String> deliveries = new ArrayList<>();
            StudentActivationEventPort consumer = event -> {
                deliveries.add(event.eventId());
                if (delayed.equals(event.eventId()) && now.get().equals(start)) {
                    throw new IllegalStateException("Synthetic consumer failure");
                }
                return "ACK";
            };
            var dispatcher = new StudentActivationEvents(jdbc, consumer, clock, manager) {
                @Override public boolean dispatchOne() {
                    // A transaction per dispatch, matching the production Spring proxy boundary.
                    return Boolean.TRUE.equals(tx.execute(status -> super.dispatchOne()));
                }
            };
            var worker = new StudentActivationEventWorker(dispatcher, true);

            worker.tick();

            assertEquals(List.of(delayed, ready), deliveries);
            expectRow(jdbc, delayed, "PENDING", 1);
            assertNotNull(jdbc.queryForObject(
                "SELECT next_attempt_at FROM student_activation_outbox WHERE event_id=?", java.sql.Timestamp.class, delayed));
            expectRow(jdbc, ready, "ACKED", 0);
            worker.tick();
            assertEquals(List.of(delayed, ready), deliveries);

            now.set(start.plusSeconds(1));
            worker.tick();

            assertEquals(List.of(delayed, ready, delayed), deliveries);
            expectRow(jdbc, delayed, "ACKED", 1);
            expectRow(jdbc, ready, "ACKED", 0);
            assertNull(jdbc.queryForObject(
                "SELECT next_attempt_at FROM student_activation_outbox WHERE event_id=?", java.sql.Timestamp.class, delayed));
        }
    }

    private static void expectRow(JdbcTemplate jdbc, String event, String state, int attempts) {
        var row = jdbc.queryForMap("SELECT state,attempts FROM student_activation_outbox WHERE event_id=?", event);
        assertEquals(state, row.get("state"));
        assertEquals(attempts, ((Number) row.get("attempts")).intValue());
    }

    private static void seed(JdbcTemplate jdbc, String school, String user, String roster,
                             String delayed, String ready, Instant timestamp) {
        jdbc.update("INSERT INTO organizations(id,name,type,status,created_at) VALUES(?,'QA school','UNIVERSITY','VERIFIED',UTC_TIMESTAMP(6))", school);
        jdbc.update("""
            INSERT INTO users(id,email,password_hash,display_name,status,created_at,updated_at)
            VALUES(?,'qa-activation@example.invalid','synthetic-fixture','QA student','ACTIVE',UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))
            """, user);
        jdbc.update("""
            INSERT INTO student_rosters(id,school_org_id,student_code,user_id,full_name,email,major_code,term_code,created_at)
            VALUES(?,?,'QA-01',?,'QA student','qa-activation@example.invalid','QA','QA-TERM',UTC_TIMESTAMP(6))
            """, roster, school, user);
        for (int version = 1; version <= 2; version++) {
            String eventId = version == 1 ? delayed : ready;
            var event = new StudentAccountActivatedEvent(eventId, "StudentAccountActivated", 1, user, version,
                user, roster, version, school, List.of(), timestamp, id());
            jdbc.update("""
                INSERT INTO student_activation_outbox(event_id,aggregate_id,aggregate_version,roster_id,payload)
                VALUES(?,?,?,?,?)
                """, eventId, user, version, roster, JSON.writeValueAsString(event));
        }
    }

    private static String id() { return UUID.randomUUID().toString(); }
}
