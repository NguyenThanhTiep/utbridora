package vn.utbridora.auth.modules.internship.ai;

import java.time.*;
import java.util.*;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import tools.jackson.databind.json.JsonMapper;
import vn.utbridora.auth.ai.*;
import static org.junit.jupiter.api.Assertions.*;

class TaskRoadmapTest {
    final LocalDate start=LocalDate.of(2027,1,1);
    final TaskRoadmap.Window allowed=new TaskRoadmap.Window(start,start.plusDays(100));
    final TaskPlanAnonymizer.SanitizedInput input=TaskPlanAnonymizer.sanitize("Khảo sát chất lượng nước, bạn Nguyễn Văn An; an@example.test",List.of(
        new TaskPlanAnonymizer.Candidate(UUID.randomUUID(),"Nguyễn Văn An","Nguyễn Văn An","SYN123456",0,0,0)));
    static final JsonMapper JSON=JsonMapper.builder().build();
    @ParameterizedTest @ValueSource(ints={2,8,12}) void validWeeksInclusiveCivilDays(int weeks){
        var result=TaskRoadmap.window(start,weeks,allowed);assertEquals(start.plusDays(weeks*7L-1),result.endDate());
    }
    @ParameterizedTest @ValueSource(ints={-1,0,1,13,100}) void invalidWeeksNeverClipped(int weeks){
        assertThrows(IllegalArgumentException.class,()->TaskRoadmap.window(start,weeks,allowed));
    }
    @Test void termAndPlacementWindowAreHardBounds(){
        assertThrows(IllegalArgumentException.class,()->TaskRoadmap.window(start.minusDays(1),2,allowed));
        assertThrows(IllegalArgumentException.class,()->TaskRoadmap.window(start.plusDays(90),2,allowed));
        assertThrows(IllegalArgumentException.class,()->TaskRoadmap.window(null,2,allowed));
    }
    @Test void civilRangeAcrossYearAndLeapMonth(){
        var from=LocalDate.of(2028,2,25);assertEquals(LocalDate.of(2028,3,9),TaskRoadmap.window(from,2,new TaskRoadmap.Window(from,from.plusDays(30))).endDate());
        assertEquals(LocalDate.of(2027,1,7),TaskRoadmap.window(LocalDate.of(2026,12,25),2,new TaskRoadmap.Window(LocalDate.of(2026,12,1),start.plusDays(30))).endDate());
    }
    @Test void selectedPhaseCannotEscapeOrInvert(){
        TaskRoadmap.phase(allowed,start,start.plusDays(13));
        assertThrows(IllegalArgumentException.class,()->TaskRoadmap.phase(allowed,start,start.minusDays(1)));
        assertThrows(IllegalArgumentException.class,()->TaskRoadmap.phase(allowed,start.minusDays(1),start));
        assertThrows(IllegalArgumentException.class,()->TaskRoadmap.phase(allowed,start,start.plusDays(101)));
    }
    String framework(int from,int to){return JSON.writeValueAsString(Map.of("name","Khảo sát","goal","Đối chiếu mẫu","phases",List.of(Map.of("name","Chuẩn bị","goal","Lập danh sách","fromWeek",from,"toWeek",to,"deliverable","Bảng mẫu","criteria","Có nguồn kiểm chứng"))));}
    static AiConnection.WireResponse wire(String text){return new AiConnection.WireResponse(200,JSON.writeValueAsString(Map.of("candidates",List.of(Map.of("content",Map.of("parts",List.of(Map.of("text",text))))))));}
    @Test void generatedFrameworkUsesSharedConnectionAndAnonymizedInput(){
        var calls=new AtomicInteger();var guards=new AtomicInteger();
        var common=AiTestConnections.create(AiTestConnections.environment(),(r,m)->{calls.incrementAndGet();String body=body(r);assertFalse(body.contains("Nguyễn Văn An"));assertFalse(body.contains("an@example.test"));assertFalse(body.contains(input.slots().getFirst().caseId().toString()));return wire(framework(1,12));});
        var result=new AiTaskPlannerClient(common).roadmap("actor","scope",UUID.randomUUID(),input,12,allowed,guards::incrementAndGet);
        assertEquals("gemini",result.mode());assertEquals(1,calls.get());assertTrue(guards.get()>=3);assertEquals(12,result.framework().phases().getFirst().toWeek());
    }
    @ParameterizedTest @ValueSource(strings={"{}","{\"name\":1}","{\"phases\":[]}"}) void malformedJsonUsesManualFramework(String text){
        var common=AiTestConnections.create(AiTestConnections.environment(),(r,m)->wire(text));
        var result=new AiTaskPlannerClient(common).roadmap("actor","scope",UUID.randomUUID(),input,8,allowed,()->{});
        assertEquals("fallback",result.mode());assertEquals(4,result.framework().phases().size());assertTrue(result.notice().contains("nhập tay"));
    }
    @Test void gapsOverlapAndInventedFieldsRejected(){
        assertFalse(TaskRoadmap.valid(JSON.readTree(framework(2,12)),12));
        assertFalse(TaskRoadmap.valid(JSON.readTree(framework(1,13)),12));
        assertFalse(TaskRoadmap.valid(JSON.readTree(framework(1,8)),12));
        assertFalse(TaskRoadmap.valid(JSON.readTree(framework(1,12).replace("\"name\":\"Khảo sát\"","\"caseId\":\"invented\",\"name\":\"Khảo sát\"")),12));
    }
    @Test void revokedGuardNeverBecomesFallbackOrCallsProvider(){
        var calls=new AtomicInteger();var common=AiTestConnections.create(AiTestConnections.environment(),(r,m)->{calls.incrementAndGet();return wire(framework(1,8));});
        assertThrows(SecurityException.class,()->new AiTaskPlannerClient(common).roadmap("actor","scope",UUID.randomUUID(),input,8,allowed,()->{throw new SecurityException();}));assertEquals(0,calls.get());
    }
    @ParameterizedTest @ValueSource(ints={19,20,21}) void taskGenerationLimitIsValidatedWithoutTruncation(int count){
        var tasks=new ArrayList<Map<String,Object>>();for(int i=0;i<count;i++)tasks.add(Map.of("title","Việc "+i,"description","Kết quả cần nộp","priority","NORMAL","dueDate","2027-01-10","assigneeTokens",List.of("SV_1")));
        var common=AiTestConnections.create(AiTestConnections.environment(),(r,m)->wire(JSON.writeValueAsString(Map.of("tasks",tasks))));
        var result=new AiTaskPlannerClient(common).generate("actor","scope",input,"BALANCED",start,allowed.endDate(),start.plusDays(13),()->{},start);
        if(count<=20){assertEquals("gemini",result.mode());assertEquals(count,result.tasks().size());}else assertEquals("fallback",result.mode());
    }
    @Test void phaseDeadlineOutsideRangeIsRejected(){
        var common=AiTestConnections.create(AiTestConnections.environment(),(r,m)->wire("{\"tasks\":[{\"title\":\"Việc\",\"description\":\"Kết quả\",\"priority\":\"NORMAL\",\"dueDate\":\"2027-02-01\",\"assigneeTokens\":[\"SV_1\"]}]}"));
        assertEquals("fallback",new AiTaskPlannerClient(common).generate("actor","scope",input,"BALANCED",start,allowed.endDate(),start.plusDays(13),()->{},start).mode());
    }
    @Test void disabledFrameworkDoesNotPretendContentWasGenerated(){
        var result=new AiTaskPlannerClient(AiTestConnections.disabled()).roadmap("actor","scope",UUID.randomUUID(),input,2,allowed,()->{});
        assertEquals("fallback",result.mode());assertTrue(result.framework().phases().getFirst().goal().contains("bổ sung"));
    }
    @Test void localParserRejectsTwentyOneInsteadOfSilentlyDroppingLast(){
        var lines=String.join("\n",java.util.stream.IntStream.range(0,21).mapToObj(i->"Nhiệm vụ "+i).toList());
        var raw=TaskPlanAnonymizer.sanitize(lines,List.of(new TaskPlanAnonymizer.Candidate(UUID.randomUUID(),"Test",null,null,0,0,0)));
        assertThrows(IllegalArgumentException.class,()->new AiTaskPlannerClient(AiTestConnections.disabled()).generate("actor","scope",raw,"BALANCED",start,null,start.plusDays(7),()->{}));
    }
    @Test void pastedInternalIdentifiersAreScrubbedBeforeProviderInput(){
        String internal=UUID.randomUUID().toString();
        var sanitized=TaskPlanAnonymizer.sanitize("caseId="+internal+"; liên hệ example@synthetic.test",List.of());
        assertFalse(sanitized.sanitizedText().contains(internal));assertFalse(sanitized.sanitizedText().contains("example@synthetic.test"));assertTrue(sanitized.redactedCount()>=2);
    }
    @Test void unselectedVisibleStudentIsStillAnonymizedButCannotBeAssigned(){
        var selected=UUID.randomUUID();var other=UUID.randomUUID();
        var full=TaskPlanAnonymizer.sanitize("Nguyễn Văn An làm việc cùng Trần Thị Bình",List.of(
            new TaskPlanAnonymizer.Candidate(selected,"Nguyễn Văn An","Nguyễn Văn An","SYN123456",0,0,0),
            new TaskPlanAnonymizer.Candidate(other,"Trần Thị Bình","Trần Thị Bình","SYN123457",0,0,0)));
        var restricted=TaskPlanAnonymizer.restrict(full,Set.of(selected));
        assertFalse(restricted.sanitizedText().contains("Nguyễn Văn An"));assertFalse(restricted.sanitizedText().contains("Trần Thị Bình"));
        assertEquals(1,restricted.slots().size());assertEquals(selected,restricted.slots().getFirst().caseId());assertTrue(restricted.byToken().values().stream().noneMatch(s->s.caseId().equals(other)));
    }
    @Test void ollamaFailoverUsesSameGuardAndNoSeparateClient(){
        var calls=new AtomicInteger();var guard=new AtomicInteger();
        var env=AiTestConnections.environment().withProperty("app.ai.connection.ollama-enabled","true").withProperty("app.ai.connection.ollama-measured-ms","1000");
        var common=AiTestConnections.create(env,(r,m)->calls.incrementAndGet()==1?new AiConnection.WireResponse(503,""):
            new AiConnection.WireResponse(200,JSON.writeValueAsString(Map.of("message",Map.of("content",framework(1,8))))));
        var result=new AiTaskPlannerClient(common).roadmap("actor","scope",UUID.randomUUID(),input,8,allowed,guard::incrementAndGet);
        assertEquals("ollama",result.mode());assertEquals(2,calls.get());assertEquals(4,guard.get());
    }
    @Test void revocationBeforeFailoverPreventsSecondTransportAndFallback(){
        var calls=new AtomicInteger();var guards=new AtomicInteger();
        var env=AiTestConnections.environment().withProperty("app.ai.connection.ollama-enabled","true").withProperty("app.ai.connection.ollama-measured-ms","1000");
        var common=AiTestConnections.create(env,(r,m)->{calls.incrementAndGet();return new AiConnection.WireResponse(503,"");});
        assertThrows(SecurityException.class,()->new AiTaskPlannerClient(common).roadmap("actor","scope",UUID.randomUUID(),input,8,allowed,()->{if(guards.incrementAndGet()==3)throw new SecurityException();}));assertEquals(1,calls.get());
    }
    static String body(java.net.http.HttpRequest request) {
        var bytes=new java.io.ByteArrayOutputStream();
        request.bodyPublisher().orElseThrow().subscribe(new java.util.concurrent.Flow.Subscriber<java.nio.ByteBuffer>() {
            public void onSubscribe(java.util.concurrent.Flow.Subscription s){s.request(Long.MAX_VALUE);}
            public void onNext(java.nio.ByteBuffer b){byte[] part=new byte[b.remaining()];b.get(part);bytes.writeBytes(part);}
            public void onError(Throwable e){throw new AssertionError(e);}
            public void onComplete(){}
        });
        return bytes.toString(java.nio.charset.StandardCharsets.UTF_8);
    }
}
