import java.lang.reflect.Proxy;
import java.sql.ResultSet;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.TimeZone;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import vn.utbridora.auth.api.AdminController;

/**
 * Reproduces BUG-T4-09-01 under JVM timezone Asia/Ho_Chi_Minh (+07:00)
 * against AdminController.matchingStatistics without modifying src/main/java.
 */
public final class BugT409UtcProbe {
    private static final class StubJdbc extends JdbcTemplate {
        @Override
        public <T> T queryForObject(String sql, RowMapper<T> mapper, Object... params) {
            LocalDateTime utcStored = LocalDateTime.parse("2026-01-01T00:00:00");
            Timestamp ts = Timestamp.valueOf(utcStored);
            ResultSet rs = (ResultSet) Proxy.newProxyInstance(
                StubJdbc.class.getClassLoader(),
                new Class<?>[] { ResultSet.class },
                (proxy, method, args) -> switch (method.getName()) {
                    case "getLong" -> 1L;
                    case "getTimestamp" -> ts;
                    case "getObject" -> utcStored;
                    default -> throw new UnsupportedOperationException(method.getName());
                }
            );
            try {
                return mapper.mapRow(rs, 0);
            } catch (java.sql.SQLException e) {
                throw new IllegalStateException(e);
            }
        }
    }

    public static void main(String[] args) {
        TimeZone original = TimeZone.getDefault();
        try {
            TimeZone.setDefault(TimeZone.getTimeZone("Asia/Ho_Chi_Minh"));
            AdminController controller = new AdminController(null, null, null, null, null, null, null, new StubJdbc());
            AdminController.MatchingStatistics stats = controller.matchingStatistics(
                null,
                Instant.parse("2026-01-01T00:00:00Z"),
                Instant.parse("2026-01-02T00:00:00Z")
            );
            System.out.println("{\"firstExecutionAt\":\"" + stats.firstExecutionAt() + "\",\"lastExecutionAt\":\"" + stats.lastExecutionAt() + "\"}");
        } finally {
            TimeZone.setDefault(original);
        }
    }
}
