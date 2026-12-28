package vn.utbridora.auth.modules.internship.ai;

import java.nio.file.*;
import java.time.*;
import java.util.*;
import org.junit.jupiter.api.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.TestingAuthenticationToken;
import tools.jackson.databind.json.JsonMapper;
import vn.utbridora.auth.security.AppPrincipal;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;

class G4c1ReportQualityTest {
    static final UUID CASE=UUID.fromString("00000000-0000-4000-8000-000000000003");
    final JdbcTemplate jdbc=mock(JdbcTemplate.class);
    final TestingAuthenticationToken student=new TestingAuthenticationToken(new AppPrincipal("synthetic-student","s@example.test",null,1,List.of()),null,"ROLE_STUDENT");
    List<Map<String,Object>> history=new ArrayList<>(),backlog=new ArrayList<>();long evidence=0,missing=0;
    @BeforeEach void setup(){
        when(jdbc.queryForList(contains("FROM internship_cases"),eq(CASE.toString()),eq("synthetic-student"))).thenReturn(List.of(Map.of("id",CASE)));
        when(jdbc.queryForList(eq(WeeklyDraftTimeline.EVENTS),eq(CASE.toString()),eq("synthetic-student"),any(),any())).thenAnswer(call->{
            Instant from=((LocalDateTime)call.getArgument(3)).toInstant(ZoneOffset.UTC),until=((LocalDateTime)call.getArgument(4)).toInstant(ZoneOffset.UTC);
            return history.stream().filter(e->{Instant at=(Instant)e.get("event_at");return !at.isBefore(from)&&at.isBefore(until);}).toList();
        });
        when(jdbc.queryForObject(contains("NOT EXISTS"),eq(Long.class),eq(CASE.toString()),eq("synthetic-student"))).thenAnswer(c->missing);
        when(jdbc.queryForList(contains("SELECT DISTINCT a.id"),eq(CASE.toString()),eq("synthetic-student"),any(),any())).thenAnswer(c->backlog);
        when(jdbc.queryForObject(contains("COUNT(DISTINCT f.id)"),eq(Long.class),eq(CASE.toString()),eq("synthetic-student"),any(),any())).thenAnswer(c->evidence);
    }
    Map<String,Object> event(String id,String title,String kind,int version,String at,String comment){var e=new LinkedHashMap<String,Object>();e.put("assignment_id",id);e.put("title",title);e.put("event_kind",kind);e.put("version_no",version);e.put("event_at",Instant.parse(at));e.put("comment",comment);return e;}
    AiWorkflowAssistService.WeeklyDraftResponse draft(){return new WeeklyDraftTimeline(jdbc,Clock.fixed(Instant.parse("2026-12-25T04:00:00Z"),ZoneOffset.UTC)).draft(student,CASE,LocalDate.parse("2026-12-21"));}
    void sample(String name,AiWorkflowAssistService.WeeklyDraftResponse d)throws Exception{
        var dir=Path.of("target/g4c1-samples");Files.createDirectories(dir);var json=new LinkedHashMap<String,Object>();
        json.put("caseId",d.caseId().toString());json.put("suggestedWeekStart",d.suggestedWeekStart());json.put("taskCount",d.taskCount());json.put("eventCount",d.eventCount());json.put("dataComplete",d.dataComplete());json.put("completedWork",d.completedWork());json.put("difficulties",d.difficulties());json.put("nextPlan",d.nextPlan());json.put("mode",d.mode());json.put("notice",d.notice());json.put("dueAt",d.dueAt().toString());
        Files.writeString(dir.resolve(name+".json"),JsonMapper.builder().build().writerWithDefaultPrettyPrinter().writeValueAsString(json));
        Files.writeString(dir.resolve(name+"-facts.json"),JsonMapper.builder().build().writerWithDefaultPrettyPrinter().writeValueAsString(Map.of("events",history.stream().map(e->{var m=new LinkedHashMap<>(e);m.put("event_at",e.get("event_at").toString());return m;}).toList(),"backlog",backlog,"metadataOnlyEvidence",evidence,"missingHistory",missing)));
    }
    @Test void acceptedResubmissionKeepsReviewEvidenceButDoesNotInventCurrentDifficulties()throws Exception{
        String title="Xây dựng API quản lý sản phẩm";
        history=List.of(event("a",title,"ASSIGNED",0,"2026-12-21T01:00:00Z",null),event("a",title,"STARTED",0,"2026-12-21T02:00:00Z",null),event("a",title,"SUBMITTED",1,"2026-12-22T01:00:00Z",null),event("a",title,"REQUEST_REVISION",1,"2026-12-22T02:00:00Z","Bổ sung kiểm thử dữ liệu đầu vào"),event("a",title,"SUBMITTED",2,"2026-12-24T01:00:00Z",null),event("a",title,"ACCEPT",2,"2026-12-25T01:00:00Z","Đã xem bài nộp"));evidence=1;
        var d=draft();sample("accepted",d);
        assertTrue(d.completedWork().contains("Mentor đã chấp nhận bản 2"));assertTrue(d.completedWork().contains("Bổ sung kiểm thử dữ liệu đầu vào"));
        assertTrue(d.difficulties().isBlank(),"A resolved Mentor review is not a self-reported current difficulty");assertTrue(d.nextPlan().isBlank());
        assertEquals(1,d.completedWork().split(title,-1).length-1,"Group the task once instead of repeating its title for every event");
        assertFalse(d.completedWork().contains("đã sửa đúng"));assertTrue(d.notice().contains("chưa đọc"));
    }
    @Test void assignmentStartSubmissionAndOpenRevisionAreDifferentFacts()throws Exception{
        history=List.of(event("a","Đọc yêu cầu API","ASSIGNED",0,"2026-12-21T01:00:00Z",null),event("b","Đối chiếu SQL","STARTED",0,"2026-12-22T01:00:00Z",null),event("c","Kiểm thử dữ liệu","SUBMITTED",1,"2026-12-23T01:00:00Z",null),event("c","Kiểm thử dữ liệu","REQUEST_REVISION",1,"2026-12-24T01:00:00Z","Thêm trường hợp dữ liệu rỗng"));
        var d=draft();sample("mixed",d);assertEquals(3,d.taskCount());assertTrue(d.completedWork().contains("Được giao"));assertTrue(d.completedWork().contains("Đã nộp"));assertFalse(d.completedWork().contains("Mentor đã chấp nhận"));assertTrue(d.difficulties().contains("Thêm trường hợp dữ liệu rỗng"));assertFalse(d.difficulties().contains("Em gặp khó khăn"));
        assertTrue(d.nextPlan().contains("Đọc yêu cầu API"));assertTrue(d.nextPlan().contains("Đối chiếu SQL"));assertTrue(d.nextPlan().contains("Kiểm thử dữ liệu"));
    }
    @Test void emptyWeekDoesNotInventAnAchievementOrPlan()throws Exception{var d=draft();sample("empty",d);assertTrue(d.completedWork().isBlank());assertTrue(d.difficulties().isBlank());assertTrue(d.nextPlan().isBlank());assertEquals(0,d.eventCount());}
    @Test void duplicateEventsAreNotRepeatedInProse(){var e=event("a","Nhiệm vụ API","SUBMITTED",1,"2026-12-22T01:00:00Z",null);history=List.of(e,e);var d=draft();assertEquals(1,d.completedWork().split("Đã nộp",-1).length-1);assertEquals(1,d.eventCount());}
    @Test void severalResubmissionsRemainDistinctWithoutClaimingCorrectness()throws Exception{history=List.of(event("a","Kiểm thử API","SUBMITTED",1,"2026-12-21T01:00:00Z",null),event("a","Kiểm thử API","REQUEST_REVISION",1,"2026-12-22T01:00:00Z","Bổ sung ca biên"),event("a","Kiểm thử API","SUBMITTED",2,"2026-12-23T01:00:00Z",null),event("a","Kiểm thử API","SUBMITTED",3,"2026-12-24T01:00:00Z",null));var d=draft();assertTrue(d.completedWork().contains("bản 2"));assertTrue(d.completedWork().contains("bản 3"));assertFalse(d.completedWork().contains("chấp nhận"));assertTrue(d.difficulties().isBlank());assertTrue(d.nextPlan().contains("Theo dõi"));sample("resubmitted",d);}
    @Test void backlogOnlyProvidesPlanContextAndMissingHistoryIsExplicit(){missing=1;backlog=List.of(Map.of("id","old","title","Việc được giao từ tuần trước"));var d=draft();assertTrue(d.completedWork().isBlank());assertTrue(d.difficulties().isBlank());assertTrue(d.nextPlan().contains("Việc được giao từ tuần trước"));assertFalse(d.dataComplete());assertTrue(d.notice().contains("Thiếu lịch sử"));}
    @Test void longTitlesAndCommentsArePreservedWithoutEvidenceContentClaims()throws Exception{String title="Đối chiếu dữ liệu ".repeat(20),comment="Cần kiểm tra trường hợp ".repeat(20);history=List.of(event("a",title,"REQUEST_REVISION",2,"2026-12-22T01:00:00Z",comment));evidence=2;var d=draft();assertTrue(d.completedWork().contains(title.strip()));assertTrue(d.difficulties().contains(comment.strip()));assertTrue(d.notice().contains("Có 2 tệp"));assertTrue(d.notice().contains("chưa đọc"));sample("long",d);}
    @Test void submittedDoesNotImplyAccepted()throws Exception{history=List.of(event("a","Đối chiếu bảng dữ liệu SQL","SUBMITTED",1,"2026-12-23T01:00:00Z",null));var d=draft();sample("submitted",d);assertTrue(d.completedWork().contains("Đã nộp bản 1"));assertFalse(d.completedWork().contains("chấp nhận"));assertTrue(d.difficulties().isBlank());assertTrue(d.nextPlan().contains("Theo dõi"));}
    @AfterEach void noWrites(){verify(jdbc,never()).update(anyString(),any(Object[].class));verify(jdbc,never()).execute(anyString());}
}
