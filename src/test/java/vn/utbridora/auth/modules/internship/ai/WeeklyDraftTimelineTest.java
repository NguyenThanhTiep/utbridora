package vn.utbridora.auth.modules.internship.ai;

import java.time.*;
import java.util.*;
import org.junit.jupiter.api.*;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.TestingAuthenticationToken;
import vn.utbridora.auth.security.AppPrincipal;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.modules.internship.domain.WorkspaceRuleException;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class WeeklyDraftTimelineTest {
    private static final UUID CASE=UUID.fromString("00000000-0000-4000-8000-000000000010");
    private final JdbcTemplate jdbc=mock(JdbcTemplate.class);
    private final TestingAuthenticationToken student=new TestingAuthenticationToken(new AppPrincipal("student","student@synthetic.test",null,1,List.of()),null,"ROLE_STUDENT");
    private List<Map<String,Object>> history=List.of();
    private long missing;
    @BeforeEach void setup() {
        when(jdbc.queryForList(contains("FROM internship_cases"),eq(CASE.toString()),eq("student"))).thenReturn(List.of(Map.of("id",CASE.toString())));
        when(jdbc.queryForList(eq(WeeklyDraftTimeline.EVENTS),eq(CASE.toString()),eq("student"),any(),any())).thenAnswer(call->{
            Instant from=((LocalDateTime)call.getArgument(3)).toInstant(ZoneOffset.UTC),until=((LocalDateTime)call.getArgument(4)).toInstant(ZoneOffset.UTC);
            return history.stream().filter(r->{Instant at=(Instant)r.get("event_at");return at==null||!at.isBefore(from)&&at.isBefore(until);}).toList();
        });
        when(jdbc.queryForObject(contains("NOT EXISTS"),eq(Long.class),eq(CASE.toString()),eq("student"))).thenAnswer(call->missing);
    }
    private WeeklyDraftTimeline timeline(String now) {return new WeeklyDraftTimeline(jdbc,Clock.fixed(Instant.parse(now),ZoneOffset.UTC));}
    private Map<String,Object> event(String kind,String at,String title) {return Map.of("assignment_id","assignment-1","title",title,"event_kind",kind,"event_at",Instant.parse(at),"version_no",1);}
    @Test void futureEventsAreExcludedAtIncidentTime() {
        history=List.of(event("STARTED","2026-12-22T06:51:10Z","Observed"),
                        event("ACCEPT","2026-12-22T06:51:11Z","Future"));
        var draft=timeline("2026-12-22T06:51:10Z").draft(student,CASE,LocalDate.parse("2026-12-21"));
        assertEquals(1,draft.eventCount());
        assertFalse(draft.completedWork().contains("Future"));
    }
    @ParameterizedTest @ValueSource(strings={"2026-12-14","2026-12-21","2026-12-28","2027-01-04","2026-11-30"})
    void selectedWeekHasVietnamMidnightHalfOpenWindowAndExistingTuesdayDeadline(String selected) {
        LocalDate week=LocalDate.parse(selected);
        var draft=timeline("2027-02-01T10:00:00Z").draft(student,CASE,week);
        assertEquals(selected,draft.suggestedWeekStart());
        assertEquals(week.plusDays(8).atTime(23,59,59).atZone(ZoneId.of("Asia/Ho_Chi_Minh")).toInstant(),draft.dueAt());
        verify(jdbc).queryForList(WeeklyDraftTimeline.EVENTS,CASE.toString(),"student",week.atStartOfDay().minusHours(7),week.plusWeeks(1).atStartOfDay().minusHours(7));
    }
    @Test void adjacentWeeksDoNotInferCompletionFromAnEarlierAssignmentOrDueDate() {
        history=List.of(event("ASSIGNED","2026-12-14T01:00:00Z","Long task"),event("SUBMITTED","2026-12-21T01:00:00Z","Long task"),event("ACCEPT","2026-12-28T01:00:00Z","Long task"));
        var timeline=timeline("2027-01-01T00:00:00Z");
        var first=timeline.draft(student,CASE,LocalDate.parse("2026-12-14"));
        var second=timeline.draft(student,CASE,LocalDate.parse("2026-12-21"));
        var third=timeline.draft(student,CASE,LocalDate.parse("2026-12-28"));
        assertEquals(1,first.eventCount());assertFalse(first.completedWork().contains("chấp nhận"));
        assertTrue(second.completedWork().contains("Đã nộp"));assertFalse(second.completedWork().contains("chấp nhận"));
        assertTrue(third.completedWork().contains("chấp nhận"));
    }
    @Test void sundayMondayVietnamMidnightDoesNotLeakTheNeighboringWeek() {
        history=List.of(event("SUBMITTED","2026-12-20T16:59:59.999999Z","Sunday event"),event("SUBMITTED","2026-12-20T17:00:00Z","Monday event"));
        var timeline=timeline("2026-12-20T17:00:00Z");
        var previous=timeline.draft(student,CASE,LocalDate.parse("2026-12-14"));
        var next=timeline.draft(student,CASE,LocalDate.parse("2026-12-21"));
        assertTrue(previous.completedWork().contains("Sunday event"));assertFalse(previous.completedWork().contains("Monday event"));
        assertTrue(next.completedWork().contains("Monday event"));assertFalse(next.completedWork().contains("Sunday event"));
    }
    @ParameterizedTest @CsvSource({"2026-12-20T16:59:59Z,2026-12-14","2026-12-20T17:00:00Z,2026-12-21","2027-01-03T17:00:00Z,2027-01-04"})
    void legacyClientsUseCurrentVietnamWeekAndEchoIt(String now,String expected) {
        assertEquals(expected,timeline(now).draft(student,CASE,null).suggestedWeekStart());
    }
    @Test void emptyWeekAndMissingHistoryNeverFabricateActivity() {
        missing=1;
        var draft=timeline("2026-12-20T00:00:00Z").draft(student,CASE,LocalDate.parse("2026-12-14"));
        assertEquals(0,draft.eventCount());assertEquals(0,draft.taskCount());assertTrue(draft.completedWork().isBlank());
        assertTrue(draft.difficulties().isBlank());assertTrue(draft.nextPlan().isBlank());assertFalse(draft.dataComplete());assertTrue(draft.notice().contains("Thiếu lịch sử"));
    }
    @Test void invalidTimestampIsOmittedAndReportedAsIncomplete() {
        var row=new HashMap<>(event("ACCEPT","2026-12-16T00:00:00Z","Unproven"));row.remove("event_at");history=List.of(row);
        var draft=timeline("2026-12-20T00:00:00Z").draft(student,CASE,LocalDate.parse("2026-12-14"));
        assertTrue(draft.completedWork().isBlank());assertFalse(draft.dataComplete());
    }
    @Test void nonMondayIsRejectedBeforeReadingTaskHistory() {
        assertThrows(OperationFailure.class,()->timeline("2026-12-20T00:00:00Z").draft(student,CASE,LocalDate.parse("2026-12-15")));
        verify(jdbc,never()).queryForList(eq(WeeklyDraftTimeline.EVENTS),any(),any(),any(),any());
    }
    @Test void foreignCaseIsDeniedBeforeReadingAnyHistory() {
        when(jdbc.queryForList(contains("FROM internship_cases"),eq(CASE.toString()),eq("student"))).thenReturn(List.of());
        assertThrows(WorkspaceRuleException.class,()->timeline("2026-12-20T00:00:00Z").draft(student,CASE,null));
        verify(jdbc,never()).queryForList(eq(WeeklyDraftTimeline.EVENTS),any(),any(),any(),any());verify(jdbc,never()).update(anyString(),any(Object[].class));
    }
}
