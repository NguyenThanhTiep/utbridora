package vn.utbridora.auth.notifications;
import java.time.*;
import java.util.*;
import org.junit.jupiter.api.*;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.jdbc.core.JdbcTemplate;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;
class FridayReportReminderTest {
    @ParameterizedTest @CsvSource({"2026-12-24T16:59:59Z,false","2026-12-24T17:00:00Z,true","2026-12-25T16:59:59Z,true","2026-12-25T17:00:00Z,false","2026-12-29T16:59:58Z,false","2026-12-29T16:59:59Z,false","2026-12-29T17:00:00Z,false"}) void vietnamFridayBoundaries(String instant,boolean eligible){assertEquals(eligible,NotificationReminders.friday(LocalDate.parse("2026-12-21"),Instant.parse(instant)));}
    @Test void anotherWeekNeverReceivesThisWeeksFriday(){assertFalse(NotificationReminders.friday(LocalDate.parse("2026-12-14"),Instant.parse("2026-12-25T01:00:00Z")));}
    @Test void repeatedJobUsesStableCaseWeekKeyAndInAppOnly(){
        var jdbc=mock(JdbcTemplate.class);var projection=mock(NotificationProjection.class);var access=mock(NotificationAccess.class);var clock=Clock.fixed(Instant.parse("2026-12-25T01:00:00Z"),ZoneOffset.UTC);var reminder=new NotificationReminders(jdbc,projection,clock,access);
        String id=UUID.randomUUID().toString(),student=UUID.randomUUID().toString();
        var row=new HashMap<String,Object>();row.put("id",id);row.put("student_user_id",student);row.put("term_id","synthetic-term");row.put("group_id","synthetic-group");row.put("start_date","2026-12-21");row.put("end_date","2027-01-31");
        when(jdbc.queryForList(contains("SELECT c.*,p.start_date"),nullable(String.class),nullable(String.class))).thenReturn(List.of(row));when(jdbc.queryForMap(contains("started_at"))).thenReturn(Map.of("started_at",LocalDateTime.parse("2026-12-01T00:00:00")));
        when(jdbc.queryForList(contains("notification_reminder_policies"),anyString())).thenReturn(List.of(Map.of("before_minutes_json","[60]","overdue_minutes",60)));
        reminder.run();reminder.run();var notices=org.mockito.ArgumentCaptor.forClass(NotificationStore.Notice.class);verify(projection,times(2)).deliverInApp(eq(student),notices.capture());assertEquals(notices.getAllValues().get(0).key(),notices.getAllValues().get(1).key());assertEquals("WEEKLY_FRIDAY:"+id+":2026-12-21",notices.getValue().key());verify(projection,never()).deliver(anyString(),argThat(n->n.key().startsWith("WEEKLY_FRIDAY:")));
    }
}
