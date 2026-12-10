package vn.utbridora.auth.api;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.lang.reflect.Proxy;
import java.sql.ResultSet;
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.TimeZone;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;

class AdminMatchingStatisticsUtcTest {
    private static final class CapturingJdbc extends JdbcTemplate {
        final List<Object> args = new ArrayList<>();
        @Override
        public <T> T queryForObject(String sql, RowMapper<T> mapper, Object... params) {
            args.addAll(List.of(params));
            LocalDateTime first = LocalDateTime.parse("2026-01-01T00:00:00"), last = LocalDateTime.parse("2026-01-01T12:30:00");
            ResultSet rs = (ResultSet) Proxy.newProxyInstance(getClass().getClassLoader(), new Class<?>[] {ResultSet.class}, (p, m, a) -> switch (m.getName()) {
                case "getLong" -> 2L;
                case "getObject" -> "first_execution_at".equals(a[0]) ? first : last;
                default -> throw new UnsupportedOperationException(m.getName());
            });
            try {return mapper.mapRow(rs, 0);} catch (java.sql.SQLException e) {throw new IllegalStateException(e);}
        }
    }

    @Test
    void bindsAndReadsUtcRegardlessOfJvmDefaultZone() {
        TimeZone original = TimeZone.getDefault();
        try {
            TimeZone.setDefault(TimeZone.getTimeZone("Asia/Ho_Chi_Minh"));
            var jdbc = new CapturingJdbc();
            var controller = new AdminController(null, null, null, null, null, null, null, jdbc);
            var stats = controller.matchingStatistics(null, Instant.parse("2026-01-01T00:00:00Z"), Instant.parse("2026-01-02T00:00:00Z"));
            assertEquals(List.of(LocalDateTime.parse("2026-01-01T00:00:00"), LocalDateTime.parse("2026-01-02T00:00:00")), jdbc.args);
            assertEquals(Instant.parse("2026-01-01T00:00:00Z"), stats.firstExecutionAt());
            assertEquals(Instant.parse("2026-01-01T12:30:00Z"), stats.lastExecutionAt());
        } finally {
            TimeZone.setDefault(original);
        }
    }
}
