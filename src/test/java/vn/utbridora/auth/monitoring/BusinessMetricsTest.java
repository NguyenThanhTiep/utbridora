package vn.utbridora.auth.monitoring;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import java.math.BigDecimal;
import java.sql.SQLException;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.BadSqlGrammarException;
import org.springframework.jdbc.core.JdbcTemplate;

class BusinessMetricsTest {
    private static JdbcTemplate jdbc() {
        var jdbc = mock(JdbcTemplate.class);
        when(jdbc.queryForList(startsWith("SELECT state, COUNT(*)"))).thenReturn(List.of());
        when(jdbc.queryForList(contains("FROM organization_applications"))).thenReturn(List.of(
            row("state", "SUBMITTED", "n", 3L, "age", 7200L), row("state", "APPROVED", "n", 25L, "age", 99999L)));
        when(jdbc.queryForMap(anyString())).thenReturn(row("pending", BigDecimal.ZERO, "processing", BigDecimal.ZERO, "completed", BigDecimal.ZERO,
            "failed", BigDecimal.ZERO, "retrying", BigDecimal.ZERO, "overdue", 0L));
        when(jdbc.queryForMap(contains("FROM verification_tax_checks"))).thenReturn(row("pending", new BigDecimal("2"), "processing", BigDecimal.ZERO,
            "completed", new BigDecimal("4"), "failed", BigDecimal.ONE, "retrying", BigDecimal.ONE, "overdue", 400L));
        when(jdbc.queryForObject(anyString(), eq(Object.class))).thenReturn(0L);
        when(jdbc.queryForObject(contains("FROM internship_task_assignments"), eq(Object.class))).thenReturn(5L);
        return jdbc;
    }
    private static Map<String, Object> row(Object... pairs) {
        var out = new LinkedHashMap<String, Object>();
        for (int i = 0; i < pairs.length; i += 2) out.put((String) pairs[i], pairs[i + 1]);
        return out;
    }

    @Test void gaugesReportStatesReviewWaitsTaxChecksAndOverdueWork() {
        var registry = new SimpleMeterRegistry();
        var jdbc = jdbc();
        new BusinessMetrics(jdbc, new OperationalMetricsTest.TestClock()).bindTo(registry);
        assertEquals(3, registry.get("utbridora.records").tag("kind", "org_application").tag("state", "SUBMITTED").gauge().value());
        assertEquals(0, registry.get("utbridora.records").tag("kind", "org_application").tag("state", "REJECTED").gauge().value());
        // Only the waiting (SUBMITTED) row's age counts, not the age of approved records.
        assertEquals(7200, registry.get("utbridora.review.oldest.pending").tag("kind", "org_application").gauge().value());
        assertEquals(0, registry.get("utbridora.review.oldest.pending").tag("kind", "cooperation").gauge().value());
        assertNull(registry.find("utbridora.review.oldest.pending").tag("kind", "demand").gauge());
        assertEquals(1, registry.get("utbridora.checks").tag("check", "enterprise_verification").tag("state", "FAILED").gauge().value());
        assertEquals(1, registry.get("utbridora.checks.retrying").tag("check", "enterprise_verification").gauge().value());
        assertEquals(400, registry.get("utbridora.checks.overdue").tag("check", "enterprise_verification").gauge().value());
        assertEquals(0, registry.get("utbridora.checks.overdue").tag("check", "organization_registration").gauge().value());
        assertNull(registry.find("utbridora.matching.advisory.waiting").gauge());
        assertNull(registry.find("utbridora.records").tag("kind", "matching_advisory").gauge());
        verify(jdbc, never()).queryForList(contains("matching_advisory"));
        verify(jdbc, never()).queryForObject(contains("matching_advisory"), eq(Object.class));
        assertEquals(5, registry.get("utbridora.internship.overdue").tag("item", "task").gauge().value());
        assertEquals(0, registry.get("utbridora.internship.late").tag("item", "weekly_report").gauge().value());
        assertEquals(0, registry.get("utbridora.signature.checks").tag("purpose", "SCHOOL_VERIFICATION").tag("result", "INVALID").counter().count());
    }

    @Test void springCreatesTheBeanThroughItsAutowiredConstructor() {
        try (var context = new org.springframework.context.annotation.AnnotationConfigApplicationContext()) {
            context.registerBean(JdbcTemplate.class, () -> mock(JdbcTemplate.class));
            context.register(BusinessMetrics.class);
            context.refresh();
            assertNotNull(context.getBean(BusinessMetrics.class));
        }
    }

    @Test void aMissingTableBlanksOnlyItsOwnGauges() {
        var jdbc = jdbc(); var registry = new SimpleMeterRegistry();
        when(jdbc.queryForMap(contains("FROM network_check_jobs"))).thenThrow(new BadSqlGrammarException("metrics", "SELECT", new SQLException("Table doesn't exist")));
        when(jdbc.queryForList(contains("FROM cooperations"))).thenThrow(new BadSqlGrammarException("metrics", "SELECT", new SQLException("Table doesn't exist")));
        new BusinessMetrics(jdbc, new OperationalMetricsTest.TestClock()).bindTo(registry);
        assertTrue(Double.isNaN(registry.get("utbridora.checks.overdue").tag("check", "organization_registration").gauge().value()));
        assertTrue(Double.isNaN(registry.get("utbridora.records").tag("kind", "cooperation").tag("state", "SUBMITTED").gauge().value()));
        assertTrue(Double.isNaN(registry.get("utbridora.review.oldest.pending").tag("kind", "cooperation").gauge().value()));
        assertEquals(400, registry.get("utbridora.checks.overdue").tag("check", "enterprise_verification").gauge().value());
        assertEquals(3, registry.get("utbridora.records").tag("kind", "org_application").tag("state", "SUBMITTED").gauge().value());
    }
}
