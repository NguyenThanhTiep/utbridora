package vn.utbridora.auth.monitoring;

import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.Gauge;
import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.binder.MeterBinder;
import java.time.Clock;
import java.util.*;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * Read-only business gauges for the admin dashboard: records per state, review waits, tax-code checks, matching advisories and
 * overdue internship work. Same lazy cache as {@link OperationalMetrics}; a missing or failing table only blanks its own gauges.
 * Signature checks are counted where they run (SignatureAttestationService); the counters are pre-registered here so the first
 * INVALID result is not lost to Prometheus' missing first sample.
 */
@Component
public class BusinessMetrics implements MeterBinder {
    static final long TTL_MILLIS = OperationalMetrics.TTL_MILLIS;
    /** States come from each table's CHECK constraint; reviewState also exposes how long its oldest record has waited. */
    record Records(String kind, String table, String where, List<String> states, String reviewState) {}
    static final List<Records> RECORDS = List.of(
        new Records("org_application", "organization_applications", "", List.of("DRAFT", "SUBMITTED", "NEEDS_CHANGES", "APPROVED", "REJECTED", "WITHDRAWN", "EXPIRED"), "SUBMITTED"),
        new Records("enterprise_verification", "enterprise_verifications", "", List.of("DRAFT", "SUBMITTED", "NEEDS_CHANGES", "APPROVED", "REJECTED"), "SUBMITTED"),
        new Records("demand", "demands", " WHERE soft_deleted_at IS NULL", List.of("DRAFT", "READY"), null),
        new Records("cooperation", "cooperations", "", List.of("DRAFT", "SUBMITTED", "NEEDS_CHANGES", "APPROVED", "REJECTED", "CANCELLED"), "SUBMITTED"),
        new Records("placement", "placements", "", List.of("PENDING_APPROVAL", "APPROVED", "ACTIVE", "CANCELLED", "COMPLETED"), null),
        new Records("matching_advisory", "matching_advisory_jobs", "", List.of("QUEUED", "RUNNING", "READY", "NO_DATA", "FAILED", "STALE", "REVOKED", "EXPIRED"), null),
        new Records("internship_case", "internship_cases", "", List.of("WAITING_START", "IN_PROGRESS", "COMPLETED", "TERMINATED", "CANCELLED"), null));
    /** Tax-code (MST) lookups: school verification of an enterprise, and organization registration checks. */
    static final Map<String, String> CHECKS = Map.of("enterprise_verification", "verification_tax_checks", "organization_registration", "network_check_jobs");
    static final List<String> CHECK_STATES = List.of("PENDING", "PROCESSING", "COMPLETED", "FAILED");
    static final Map<String, String> OVERDUE = new LinkedHashMap<>();
    static final Map<String, String> LATE = new LinkedHashMap<>();
    static {
        OVERDUE.put("task", "SELECT COUNT(*) FROM internship_task_assignments a JOIN internship_tasks t ON t.id=a.task_id JOIN internship_cases c ON c.id=a.case_id "
            + "WHERE c.state='IN_PROGRESS' AND a.state IN ('NEW','IN_PROGRESS','REVISION_REQUIRED') AND t.due_at<UTC_TIMESTAMP(6)");
        OVERDUE.put("weekly_report", "SELECT COUNT(*) FROM internship_weekly_reports r JOIN internship_cases c ON c.id=r.case_id WHERE c.state='IN_PROGRESS' AND r.due_at<UTC_TIMESTAMP(6) "
            + "AND NOT EXISTS (SELECT 1 FROM internship_weekly_report_revisions v WHERE v.report_id=r.id AND v.submitted_at IS NOT NULL)");
        // No evaluation deadline is stored, so "late" means the internship period has ended without a published evaluation.
        OVERDUE.put("evaluation", "SELECT COUNT(*) FROM internship_cases c JOIN placements p ON p.id=c.placement_id WHERE c.state IN ('IN_PROGRESS','COMPLETED') AND p.end_date<UTC_DATE() "
            + "AND NOT EXISTS (SELECT 1 FROM internship_evaluations e WHERE e.case_id=c.id AND e.published_version IS NOT NULL)");
        LATE.put("task", "SELECT COUNT(DISTINCT assignment_id) FROM internship_submissions WHERE late_flag=1");
        LATE.put("weekly_report", "SELECT COUNT(DISTINCT report_id) FROM internship_weekly_report_revisions WHERE late_flag=1 AND submitted_at IS NOT NULL");
    }
    static final List<String> SIGNATURE_PURPOSES = List.of("SCHOOL_VERIFICATION", "ORGANIZATION_REGISTRATION");
    static final List<String> SIGNATURE_RESULTS = List.of("VALID", "INVALID", "NOT_PROVIDED");
    private static final Logger log = LoggerFactory.getLogger(BusinessMetrics.class);

    private final JdbcTemplate jdbc;
    private final Clock clock;
    private boolean loaded;
    private long readAt;
    private Map<String, Double> values = Map.of();

    @org.springframework.beans.factory.annotation.Autowired public BusinessMetrics(JdbcTemplate jdbc) {this(jdbc, Clock.systemUTC());}
    BusinessMetrics(JdbcTemplate jdbc, Clock clock) {this.jdbc = jdbc; this.clock = clock;}

    @Override public void bindTo(MeterRegistry registry) {
        for (Records r : RECORDS) {
            for (String state : r.states()) gauge(registry, "utbridora.records", "Bản ghi nghiệp vụ theo trạng thái", null, r.kind() + "." + state, "kind", r.kind(), "state", state);
            if (r.reviewState() != null) gauge(registry, "utbridora.review.oldest.pending", "Tuổi bản ghi chờ duyệt lâu nhất", "seconds", r.kind() + ".review", "kind", r.kind());
        }
        for (String check : CHECKS.keySet()) {
            for (String state : CHECK_STATES) gauge(registry, "utbridora.checks", "Lượt tra MST theo trạng thái", null, check + "." + state, "check", check, "state", state);
            gauge(registry, "utbridora.checks.retrying", "Lượt tra MST đang thử lại vì nguồn tra không phản hồi", null, check + ".retrying", "check", check);
            gauge(registry, "utbridora.checks.overdue", "Thời gian lượt tra MST đến hạn mà chưa được xử lý", "seconds", check + ".overdue", "check", check);
        }
        gauge(registry, "utbridora.matching.advisory.waiting", "Tuổi yêu cầu trợ lý đối chiếu chưa xong lâu nhất", "seconds", "advisory.waiting");
        OVERDUE.keySet().forEach(item -> gauge(registry, "utbridora.internship.overdue", "Việc thực tập quá hạn chưa nộp", null, "overdue." + item, "item", item));
        LATE.keySet().forEach(item -> gauge(registry, "utbridora.internship.late", "Việc thực tập đã nộp trễ", null, "late." + item, "item", item));
        for (String purpose : SIGNATURE_PURPOSES) for (String result : SIGNATURE_RESULTS)
            Counter.builder("utbridora.signature.checks").description("Lượt kiểm chữ ký số theo kết quả").tags("purpose", purpose, "result", result).register(registry);
    }
    private void gauge(MeterRegistry registry, String name, String description, String unit, String key, String... tags) {
        Gauge.builder(name, this, m -> m.value(key)).description(description).baseUnit(unit).tags(tags).register(registry);
    }

    synchronized double value(String key) {
        long now = clock.millis();
        if (!loaded || now - readAt >= TTL_MILLIS) {values = read(); readAt = now; loaded = true;}
        return values.getOrDefault(key, Double.NaN);
    }

    private Map<String, Double> read() {
        var out = new HashMap<String, Double>();
        for (Records r : RECORDS) try {
            String age = r.reviewState() == null ? "NULL" : "TIMESTAMPDIFF(SECOND, MIN(submitted_at), UTC_TIMESTAMP(6))";
            var counts = new HashMap<String, Double>();
            r.states().forEach(s -> counts.put(r.kind() + "." + s, 0d));
            double review = 0;
            for (var row : jdbc.queryForList("SELECT state, COUNT(*) AS n, " + age + " AS age FROM " + r.table() + r.where() + " GROUP BY state")) {
                counts.computeIfPresent(r.kind() + "." + row.get("state"), (k, v) -> number(row.get("n")));
                if (Objects.equals(row.get("state"), r.reviewState())) review = number(row.get("age"));
            }
            out.putAll(counts);
            if (r.reviewState() != null) out.put(r.kind() + ".review", review);
        } catch (DataAccessException unavailable) {
            log.debug("Record metrics unavailable for {}", r.table(), unavailable);
        }
        for (var check : CHECKS.entrySet()) try {
            // Overdue: a due PENDING attempt, or a PROCESSING lease that expired, still waiting for the worker.
            var row = jdbc.queryForMap("SELECT COALESCE(SUM(state='PENDING'),0) AS pending, COALESCE(SUM(state='PROCESSING'),0) AS processing, "
                + "COALESCE(SUM(state='COMPLETED'),0) AS completed, COALESCE(SUM(state='FAILED'),0) AS failed, COALESCE(SUM(state='PENDING' AND attempt_count>0),0) AS retrying, "
                + "COALESCE(TIMESTAMPDIFF(SECOND, MIN(CASE WHEN state='PENDING' AND next_attempt_at<=UTC_TIMESTAMP(6) THEN next_attempt_at "
                + "WHEN state='PROCESSING' AND lease_until<=UTC_TIMESTAMP(6) THEN lease_until END), UTC_TIMESTAMP(6)),0) AS overdue FROM " + check.getValue());
            for (String state : CHECK_STATES) out.put(check.getKey() + "." + state, number(row.get(state.toLowerCase(Locale.ROOT))));
            out.put(check.getKey() + ".retrying", number(row.get("retrying")));
            out.put(check.getKey() + ".overdue", number(row.get("overdue")));
        } catch (DataAccessException unavailable) {
            log.debug("Tax check metrics unavailable for {}", check.getValue(), unavailable);
        }
        try {
            out.put("advisory.waiting", number(jdbc.queryForObject("SELECT COALESCE(TIMESTAMPDIFF(SECOND, MIN(created_at), UTC_TIMESTAMP(6)), 0) FROM matching_advisory_jobs "
                + "WHERE state IN ('QUEUED','RUNNING') AND expires_at>UTC_TIMESTAMP(6)", Object.class)));
        } catch (DataAccessException unavailable) {
            log.debug("Matching advisory metrics unavailable", unavailable);
        }
        count(out, "overdue.", OVERDUE);
        count(out, "late.", LATE);
        return out;
    }
    private void count(Map<String, Double> out, String prefix, Map<String, String> queries) {
        for (var q : queries.entrySet()) try {
            out.put(prefix + q.getKey(), number(jdbc.queryForObject(q.getValue(), Object.class)));
        } catch (DataAccessException unavailable) {
            log.debug("Internship metrics unavailable for {}", q.getKey(), unavailable);
        }
    }
    private static double number(Object value) {return value instanceof Number n ? n.doubleValue() : 0d;}
}
