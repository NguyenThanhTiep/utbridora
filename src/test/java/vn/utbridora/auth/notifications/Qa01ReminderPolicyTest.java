package vn.utbridora.auth.notifications;

import java.time.Clock;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class Qa01ReminderPolicyTest {
    private final JdbcTemplate jdbc = mock(JdbcTemplate.class);
    private final NotificationReminders reminders =
            new NotificationReminders(jdbc, null, Clock.systemUTC(), null);

    private void policy(String scope, String offsets, int overdue) {
        when(jdbc.queryForList(contains("notification_reminder_policies"), eq(scope)))
                .thenReturn(List.of(Map.of("before_minutes_json", offsets, "overdue_minutes", overdue)));
    }

    @Test void R01_groupOverridesTerm() {
        policy("GROUP:g", "[15,5]", 20);
        policy("TERM:t", "[45]", 10);
        assertEquals(new NotificationReminders.Policy(List.of(15,5),20), reminders.policy("g","t"));
        verify(jdbc, never()).queryForList(anyString(),eq("TERM:t"));
    }

    @Test void R02_termOverridesGlobalWhenGroupMissing() {
        policy("TERM:t", "[60]", 15);
        policy("GLOBAL", "[120]", 30);
        assertEquals(new NotificationReminders.Policy(List.of(60),15), reminders.policy("g","t"));
        verify(jdbc, never()).queryForList(anyString(),eq("GLOBAL"));
    }

    @Test void R03_globalFallback() {
        policy("GLOBAL", "[120,30]", 10);
        assertEquals(new NotificationReminders.Policy(List.of(120,30),10), reminders.policy("g","t"));
    }

    @Test void R04_explicitEmptyOffsetsDoNotInheritGlobal() {
        policy("GROUP:g", "[]", 30);
        policy("GLOBAL", "[120]", 10);
        assertEquals(new NotificationReminders.Policy(List.of(),30), reminders.policy("g","t"));
        verify(jdbc, never()).queryForList(anyString(),eq("GLOBAL"));
    }

    @Test void R05_missingDefaultSignalsConfigurationError() {
        assertThrows(IllegalStateException.class, () -> reminders.policy("g","t"));
    }
}