package vn.utbridora.auth.monitoring;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import java.math.BigDecimal;
import java.sql.SQLException;
import java.time.*;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.BadSqlGrammarException;
import org.springframework.jdbc.core.JdbcTemplate;

class OperationalMetricsTest {
    static final class TestClock extends Clock {
        long millis;
        @Override public long millis() {return millis;}
        @Override public Instant instant() {return Instant.ofEpochMilli(millis);}
        @Override public ZoneId getZone() {return ZoneOffset.UTC;}
        @Override public Clock withZone(ZoneId zone) {return this;}
    }

    private static JdbcTemplate jdbc() {
        var jdbc = mock(JdbcTemplate.class);
        when(jdbc.queryForList(startsWith("SELECT scan_status"))).thenReturn(List.of(Map.of("scan_status", "PENDING", "n", 3L), Map.of("scan_status", "CLEAN", "n", 10L)));
        when(jdbc.queryForObject(contains("scan_status='PENDING'"), eq(Object.class))).thenReturn(1200L);
        when(jdbc.queryForObject(contains("SUM(size_bytes)"), eq(Object.class))).thenReturn(new BigDecimal("2048"));
        when(jdbc.queryForObject(contains("FROM SPRING_SESSION"), eq(Object.class), anyLong())).thenReturn(2L);
        when(jdbc.queryForMap(anyString())).thenReturn(Map.of("pending", BigDecimal.ZERO, "failed", BigDecimal.ZERO, "oldest", 0L));
        when(jdbc.queryForMap(contains("FROM workspace_mail_deliveries"))).thenReturn(Map.of("pending", new BigDecimal("4"), "failed", new BigDecimal("1"), "oldest", 900L));
        return jdbc;
    }

    @Test void gaugesReportScannerBacklogAndQueueStateFromOneCachedRead() {
        var jdbc = jdbc(); var clock = new TestClock(); var registry = new SimpleMeterRegistry();
        new OperationalMetrics(jdbc, clock).bindTo(registry);
        assertEquals(3, registry.get("utbridora.files").tag("scan_status", "PENDING").gauge().value());
        assertEquals(10, registry.get("utbridora.files").tag("scan_status", "CLEAN").gauge().value());
        assertEquals(0, registry.get("utbridora.files").tag("scan_status", "REJECTED").gauge().value());
        assertEquals(1200, registry.get("utbridora.files.oldest.pending").gauge().value());
        assertEquals(2048, registry.get("utbridora.files.stored").gauge().value());
        assertEquals(2, registry.get("utbridora.sessions.active").gauge().value());
        assertEquals(4, registry.get("utbridora.queue.pending").tag("queue", "workspace_mail").tag("kind", "mail").gauge().value());
        assertEquals(1, registry.get("utbridora.queue.failed").tag("queue", "workspace_mail").gauge().value());
        assertEquals(900, registry.get("utbridora.queue.oldest.pending").tag("queue", "workspace_mail").gauge().value());
        // Queues without a failure state or creation time expose only what they have.
        assertNull(registry.find("utbridora.queue.failed").tag("queue", "student_activation").gauge());
        assertNull(registry.find("utbridora.queue.oldest.pending").tag("queue", "internship_case_closed").gauge());
        verify(jdbc, times(1)).queryForList(startsWith("SELECT scan_status"));
        clock.millis += OperationalMetrics.TTL_MILLIS;
        registry.get("utbridora.files.stored").gauge().value();
        verify(jdbc, times(2)).queryForList(startsWith("SELECT scan_status"));
    }

    @Test void springCreatesTheBeanThroughItsAutowiredConstructor() {
        // Two constructors exist (one for tests); Spring must still pick the production one.
        try (var context = new org.springframework.context.annotation.AnnotationConfigApplicationContext()) {
            context.registerBean(JdbcTemplate.class, () -> mock(JdbcTemplate.class));
            context.register(OperationalMetrics.class);
            context.refresh();
            assertNotNull(context.getBean(OperationalMetrics.class));
        }
    }

    @Test void aMissingTableBlanksOnlyItsOwnGauges() {
        var jdbc = jdbc(); var registry = new SimpleMeterRegistry();
        when(jdbc.queryForMap(contains("FROM placement_outbox"))).thenThrow(new BadSqlGrammarException("metrics", "SELECT", new SQLException("Table doesn't exist")));
        new OperationalMetrics(jdbc, new TestClock()).bindTo(registry);
        assertTrue(Double.isNaN(registry.get("utbridora.queue.pending").tag("queue", "placement").gauge().value()));
        assertTrue(Double.isNaN(registry.get("utbridora.queue.failed").tag("queue", "placement").gauge().value()));
        assertEquals(4, registry.get("utbridora.queue.pending").tag("queue", "workspace_mail").gauge().value());
        assertEquals(3, registry.get("utbridora.files").tag("scan_status", "PENDING").gauge().value());
    }

    @Test void unavailableFileTableBlanksFileGaugesWithoutBreakingQueues() {
        var jdbc = jdbc(); var registry = new SimpleMeterRegistry();
        when(jdbc.queryForList(startsWith("SELECT scan_status"))).thenThrow(new BadSqlGrammarException("metrics", "SELECT", new SQLException("Table doesn't exist")));
        new OperationalMetrics(jdbc, new TestClock()).bindTo(registry);
        assertTrue(Double.isNaN(registry.get("utbridora.files").tag("scan_status", "PENDING").gauge().value()));
        assertTrue(Double.isNaN(registry.get("utbridora.files.stored").gauge().value()));
        assertEquals(1, registry.get("utbridora.queue.failed").tag("queue", "workspace_mail").gauge().value());
    }
}
