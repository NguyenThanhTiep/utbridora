package vn.utbridora.auth.modules.internship.ai;
import java.time.*;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.TestingAuthenticationToken;
import vn.utbridora.auth.security.AppPrincipal;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;
class G4cWeeklyEvidenceTest {
    @Test void draftDisclosesThatEvidenceContentWasNotRead() {
        var jdbc=mock(JdbcTemplate.class);var id=UUID.randomUUID();
        var auth=new TestingAuthenticationToken(new AppPrincipal("synthetic-student","s@example.test",null,1,List.of()),null,"ROLE_STUDENT");
        when(jdbc.queryForList(contains("FROM internship_cases"),eq(id.toString()),eq("synthetic-student"))).thenReturn(List.of(Map.of("id",id)));
        var draft=new WeeklyDraftTimeline(jdbc,Clock.fixed(Instant.parse("2026-12-25T01:00:00Z"),ZoneOffset.UTC)).draft(auth,id,LocalDate.parse("2026-12-21"));
        assertTrue(draft.notice().contains("minh chứng"));
        assertTrue(draft.notice().contains("chưa đọc"));
        assertEquals(Instant.parse("2026-12-29T16:59:59Z"),draft.dueAt());
        assertTrue(draft.completedWork().isBlank());verify(jdbc,never()).update(anyString(),any(Object[].class));
    }
    @Test void acceptedTaskIsNotSuggestedAsAnOutstandingTask() {
        var jdbc=mock(JdbcTemplate.class);var id=UUID.randomUUID();var aid=UUID.randomUUID();
        var auth=new TestingAuthenticationToken(new AppPrincipal("synthetic-student","s@example.test",null,1,List.of()),null,"ROLE_STUDENT");
        when(jdbc.queryForList(contains("FROM internship_cases"),eq(id.toString()),eq("synthetic-student"))).thenReturn(List.of(Map.of("id",id)));
        when(jdbc.queryForList(eq(WeeklyDraftTimeline.EVENTS),eq(id.toString()),eq("synthetic-student"),any(),any())).thenReturn(List.of(
            Map.of("assignment_id",aid,"title","Nhiệm vụ đã xác nhận","event_kind","ASSIGNED","event_at",Instant.parse("2026-12-22T01:00:00Z"),"version_no",0),
            Map.of("assignment_id",aid,"title","Nhiệm vụ đã xác nhận","event_kind","ACCEPT","event_at",Instant.parse("2026-12-23T01:00:00Z"),"version_no",1)));
        var draft=new WeeklyDraftTimeline(jdbc,Clock.systemUTC()).draft(auth,id,LocalDate.parse("2026-12-21"));
        assertTrue(draft.completedWork().contains("Mentor đã chấp nhận"));assertFalse(draft.nextPlan().contains("Nhiệm vụ đã xác nhận"));
    }
    @Test void equalTimestampsRespectSubmissionVersionAndReviewOrder() {
        var jdbc=mock(JdbcTemplate.class);var id=UUID.randomUUID();var aid=UUID.randomUUID();
        var auth=new TestingAuthenticationToken(new AppPrincipal("synthetic-student","s@example.test",null,1,List.of()),null,"ROLE_STUDENT");
        var at=Instant.parse("2027-01-18T03:01:00Z");
        when(jdbc.queryForList(contains("FROM internship_cases"),eq(id.toString()),eq("synthetic-student"))).thenReturn(List.of(Map.of("id",id)));
        // The native MySQL query currently orders tied events alphabetically by kind.
        when(jdbc.queryForList(eq(WeeklyDraftTimeline.EVENTS),eq(id.toString()),eq("synthetic-student"),any(),any())).thenReturn(List.of(
            Map.of("assignment_id",aid,"title","Tied accepted task","event_kind","ACCEPT","event_at",at,"version_no",2),
            Map.of("assignment_id",aid,"title","Tied accepted task","event_kind","REQUEST_REVISION","event_at",at,"version_no",1,"comment","Resolved issue"),
            Map.of("assignment_id",aid,"title","Tied accepted task","event_kind","SUBMITTED","event_at",at,"version_no",1),
            Map.of("assignment_id",aid,"title","Tied accepted task","event_kind","SUBMITTED","event_at",at,"version_no",2)));
        var draft=new WeeklyDraftTimeline(jdbc,Clock.fixed(at,ZoneOffset.UTC)).draft(auth,id,LocalDate.parse("2027-01-18"));
        assertEquals(4,draft.eventCount());assertTrue(draft.difficulties().isBlank());assertTrue(draft.nextPlan().isBlank(),"Accepted v2 must not wait for feedback");
        var text=draft.completedWork();assertTrue(text.indexOf("Đã nộp bản 1")<text.indexOf("Mentor yêu cầu sửa bản 1"));
        assertTrue(text.indexOf("Mentor yêu cầu sửa bản 1")<text.indexOf("Đã nộp bản 2"));
        assertTrue(text.indexOf("Đã nộp bản 2")<text.indexOf("Mentor đã chấp nhận bản 2"));
        verify(jdbc,never()).update(anyString(),any(Object[].class));
    }
}
