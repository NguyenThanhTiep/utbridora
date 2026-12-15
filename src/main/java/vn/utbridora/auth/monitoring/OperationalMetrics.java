package vn.utbridora.auth.monitoring;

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
 * Read-only gauges for scanner backlog and mail/event queues, so Grafana can alert when files stay unscanned or queues stall.
 * Counts are read lazily on scrape and cached for {@link #TTL_MILLIS}; a missing or failing table only blanks its own gauges.
 */
@Component
public class OperationalMetrics implements MeterBinder {
    static final long TTL_MILLIS = 30_000;
    static final List<String> SCAN_STATUSES = List.of("PENDING", "CLEAN", "REJECTED");
    /** kind=mail: user-facing email; kind=event: internal outbox with a DLQ. */
    record Queue(String name, String table, String kind, List<String> pending, List<String> failed, boolean created) {}
    static final List<Queue> QUEUES = List.of(
        new Queue("activation_mail", "activation_mail_outbox", "mail", List.of("QUEUED", "SENDING", "RETRY_WAIT"), List.of("FAILED"), true),
        new Queue("org_notification", "org_notification_outbox", "mail", List.of("QUEUED", "SENDING", "RETRY_WAIT"), List.of("FAILED"), true),
        new Queue("workspace_mail", "workspace_mail_deliveries", "mail", List.of("QUEUED", "LEASED"), List.of("FAILED"), true),
        new Queue("notification_center_mail", "notification_center_mail", "mail", List.of("QUEUED", "LEASED"), List.of("FAILED"), true),
        new Queue("placement", "placement_outbox", "event", List.of("PENDING"), List.of("DLQ"), true),
        new Queue("internship_case_closed", "internship_case_closed_outbox", "event", List.of("PENDING"), List.of("DLQ"), false),
        new Queue("student_activation", "student_activation_outbox", "event", List.of("PENDING"), List.of(), false));
    private static final Logger log = LoggerFactory.getLogger(OperationalMetrics.class);

    private final JdbcTemplate jdbc;
    private final Clock clock;
    private boolean loaded;
    private long readAt;
    private Map<String, Double> values = Map.of();

    @org.springframework.beans.factory.annotation.Autowired public OperationalMetrics(JdbcTemplate jdbc) {this(jdbc, Clock.systemUTC());}
    OperationalMetrics(JdbcTemplate jdbc, Clock clock) {this.jdbc = jdbc; this.clock = clock;}

    @Override public void bindTo(MeterRegistry registry) {
        for (String status : SCAN_STATUSES) gauge(registry, "utbridora.files", "Tệp chưa xóa theo trạng thái quét virus", "files." + status, "scan_status", status);
        Gauge.builder("utbridora.files.oldest.pending", this, m -> m.value("files.oldest")).description("Tuổi tệp chờ quét lâu nhất").baseUnit("seconds").register(registry);
        Gauge.builder("utbridora.files.stored", this, m -> m.value("files.bytes")).description("Tổng dung lượng tệp chưa xóa").baseUnit("bytes").register(registry);
        // Sessions live in Spring Session JDBC, so Tomcat's own session gauge always reads 0.
        Gauge.builder("utbridora.sessions.active", this, m -> m.value("sessions")).description("Phiên đã đăng nhập còn hạn").register(registry);
        for (Queue q : QUEUES) {
            gauge(registry, "utbridora.queue.pending", "Việc đang chờ xử lý trong hàng đợi", q.name() + ".pending", "queue", q.name(), "kind", q.kind());
            if (!q.failed().isEmpty()) gauge(registry, "utbridora.queue.failed", "Việc đã lỗi (FAILED/DLQ) trong hàng đợi", q.name() + ".failed", "queue", q.name(), "kind", q.kind());
            if (q.created()) Gauge.builder("utbridora.queue.oldest.pending", this, m -> m.value(q.name() + ".oldest")).description("Tuổi việc chờ lâu nhất trong hàng đợi")
                .baseUnit("seconds").tags("queue", q.name(), "kind", q.kind()).register(registry);
        }
    }
    private void gauge(MeterRegistry registry, String name, String description, String key, String... tags) {
        Gauge.builder(name, this, m -> m.value(key)).description(description).tags(tags).register(registry);
    }

    synchronized double value(String key) {
        long now = clock.millis();
        if (!loaded || now - readAt >= TTL_MILLIS) {values = read(); readAt = now; loaded = true;}
        return values.getOrDefault(key, Double.NaN);
    }

    private Map<String, Double> read() {
        var out = new HashMap<String, Double>();
        try {
            for (String status : SCAN_STATUSES) out.put("files." + status, 0d);
            for (var row : jdbc.queryForList("SELECT scan_status, COUNT(*) AS n FROM files WHERE deleted_at IS NULL GROUP BY scan_status"))
                out.computeIfPresent("files." + row.get("scan_status"), (k, v) -> number(row.get("n")));
            out.put("files.oldest", number(jdbc.queryForObject("SELECT COALESCE(TIMESTAMPDIFF(SECOND, MIN(created_at), UTC_TIMESTAMP(6)), 0) FROM files WHERE deleted_at IS NULL AND scan_status='PENDING'", Object.class)));
            out.put("files.bytes", number(jdbc.queryForObject("SELECT COALESCE(SUM(size_bytes), 0) FROM files WHERE deleted_at IS NULL", Object.class)));
        } catch (DataAccessException unavailable) {
            SCAN_STATUSES.forEach(s -> out.remove("files." + s)); out.remove("files.oldest"); out.remove("files.bytes");
            log.debug("File metrics unavailable", unavailable);
        }
        try {
            out.put("sessions", number(jdbc.queryForObject("SELECT COUNT(*) FROM SPRING_SESSION WHERE PRINCIPAL_NAME IS NOT NULL AND EXPIRY_TIME > ?", Object.class, clock.millis())));
        } catch (DataAccessException unavailable) {
            log.debug("Session metrics unavailable", unavailable);
        }
        for (Queue q : QUEUES) try {
            String pending = in(q.pending()), failed = q.failed().isEmpty() ? "NULL" : "SUM(state IN " + in(q.failed()) + ")";
            String oldest = q.created() ? "TIMESTAMPDIFF(SECOND, MIN(CASE WHEN state IN " + pending + " THEN created_at END), UTC_TIMESTAMP(6))" : "NULL";
            var row = jdbc.queryForMap("SELECT COALESCE(SUM(state IN " + pending + "), 0) AS pending, COALESCE(" + failed + ", 0) AS failed, COALESCE(" + oldest + ", 0) AS oldest FROM " + q.table());
            out.put(q.name() + ".pending", number(row.get("pending")));
            if (!q.failed().isEmpty()) out.put(q.name() + ".failed", number(row.get("failed")));
            if (q.created()) out.put(q.name() + ".oldest", number(row.get("oldest")));
        } catch (DataAccessException unavailable) {
            log.debug("Queue metrics unavailable for {}", q.table(), unavailable);
        }
        return out;
    }
    private static String in(List<String> states) {return "('" + String.join("','", states) + "')";}
    private static double number(Object value) {return value instanceof Number n ? n.doubleValue() : 0d;}
}
