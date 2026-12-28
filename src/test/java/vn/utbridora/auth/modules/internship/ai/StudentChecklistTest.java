package vn.utbridora.auth.modules.internship.ai;
import java.time.*;
import java.util.*;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.*;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.security.authentication.TestingAuthenticationToken;
import tools.jackson.databind.json.JsonMapper;
import vn.utbridora.auth.ai.*;
import vn.utbridora.auth.modules.internship.api.TaskDtos.*;
import vn.utbridora.auth.modules.internship.application.WeeklyReportPorts.CaseScope;
import vn.utbridora.auth.security.AppPrincipal;
import static vn.utbridora.auth.operations.WorkflowValues.failure;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;
class StudentChecklistTest {
    final UUID user=UUID.randomUUID(),caseId=UUID.randomUUID(),taskId=UUID.randomUUID(),assignmentId=UUID.randomUUID(),group=UUID.randomUUID();
    final StudentAssistAccess access=mock(StudentAssistAccess.class);
    final TestingAuthenticationToken auth=new TestingAuthenticationToken(new AppPrincipal(user.toString(),"s@example.test",null,1,List.of()),null,"ROLE_STUDENT");
    final AtomicInteger calls=new AtomicInteger();
    final AssignmentDto assignment=new AssignmentDto(assignmentId,caseId,user,AssignmentState.IN_PROGRESS,2L,null);
    final TaskDto task=new TaskDto(taskId,group,"API sản phẩm","Thêm sửa xóa và kiểm thử API; s@example.test",Instant.now().plusSeconds(1000),TaskPriority.NORMAL,true,1L,List.of(assignment));
    final CaseScope scope=new CaseScope(caseId,UUID.randomUUID(),user,UUID.randomUUID(),UUID.randomUUID(),UUID.randomUUID(),"IN_PROGRESS","ACTIVE",Instant.EPOCH,Instant.EPOCH,LocalDate.parse("2026-12-01"),LocalDate.parse("2027-01-31"),1,1);
    final StudentAssistAccess.TaskContext ctx=new StudentAssistAccess.TaskContext(scope,task,assignment);
    final StudentChecklist.Request request=new StudentChecklist.Request(1L,2L);
    static final JsonMapper JSON=JsonMapper.builder().build();
    @BeforeEach void setup(){when(access.task(auth,caseId,taskId)).thenReturn(ctx);}
    String valid(){return "{\"steps\":[{\"action\":\"READ\",\"evidence\":\"API sản phẩm\"},{\"action\":\"DO\",\"evidence\":\"Thêm sửa xóa\"},{\"action\":\"CHECK\",\"evidence\":\"kiểm thử API\"}]}";}
    AiConnection fake(int status,String body){return AiTestConnections.create(AiTestConnections.environment(),(r,max)->{calls.incrementAndGet();assertFalse(r.bodyPublisher().isEmpty());return new AiConnection.WireResponse(status,body);});}
    String envelope(String value){return JSON.writeValueAsString(Map.of("candidates",List.of(Map.of("content",Map.of("parts",List.of(Map.of("text",value)))))));}
    @Test void disabledProviderReturnsSessionOnlyFallback(){var draft=new StudentChecklist(access,AiTestConnections.disabled()).draft(auth,caseId,taskId,request);assertEquals("local-fallback",draft.mode());assertEquals(5,draft.steps().size());assertEquals(2,draft.assignmentVersion());verify(access,times(2)).task(auth,caseId,taskId);}
    @Test void validFakeGeminiUsesOnlyGroundedClosedActions(){var draft=new StudentChecklist(access,fake(200,envelope(valid()))).draft(auth,caseId,taskId,request);assertEquals("gemini",draft.mode());assertEquals(3,draft.steps().size());assertEquals(1,calls.get());assertFalse(draft.steps().toString().contains("s@example.test"));}
    @ParameterizedTest @ValueSource(ints={429,500,503}) void providerHttpErrorsRemainUsableWithoutBusinessWrites(int code){var draft=new StudentChecklist(access,fake(code,"{}")).draft(auth,caseId,taskId,request);assertEquals("local-fallback",draft.mode());assertEquals(1,calls.get());verify(access,times(2)).task(auth,caseId,taskId);}
    @Test void timeoutAndQuotaUseExistingConnection(){var connection=AiTestConnections.create(AiTestConnections.environment(),(r,max)->{calls.incrementAndGet();throw new java.net.http.HttpTimeoutException("synthetic");});assertEquals("local-fallback",new StudentChecklist(access,connection).draft(auth,caseId,taskId,request).mode());assertEquals(1,calls.get());
        var quota=AiTestConnections.create(AiTestConnections.environment().withProperty("app.ai.connection.project-rpm","0"),(r,max)->{throw new AssertionError("quota must reject transport");});assertEquals("local-fallback",new StudentChecklist(access,quota).draft(auth,caseId,taskId,request).mode());}
    @ParameterizedTest @ValueSource(strings={"{}","{\"steps\":[]}","not json","{\"steps\":[{\"action\":\"WRITE_SECRET\",\"evidence\":\"API\"}]}","{\"answer\":\"hidden\"}"}) void invalidJsonHasBoundedFallback(String value){assertEquals("local-fallback",new StudentChecklist(access,fake(200,envelope(value))).draft(auth,caseId,taskId,request).mode());assertEquals(1,calls.get());}
    @Test void mismatchedVersionDeniedBeforeAnyProvider(){assertThrows(RuntimeException.class,()->new StudentChecklist(access,fake(200,envelope(valid()))).draft(auth,caseId,taskId,new StudentChecklist.Request(9L,2L)));assertEquals(0,calls.get());}
    @Test void denialBeforePromptNeverCallsProvider(){when(access.task(auth,caseId,taskId)).thenThrow(failure(404,"RESOURCE_NOT_FOUND"));assertThrows(RuntimeException.class,()->new StudentChecklist(access,fake(200,envelope(valid()))).draft(auth,caseId,taskId,request));assertEquals(0,calls.get());}
    @Test void revocationAfterProviderNeverBecomesFallback(){var connection=AiTestConnections.create(AiTestConnections.environment(),(r,max)->{calls.incrementAndGet();when(access.task(auth,caseId,taskId)).thenThrow(failure(404,"RESOURCE_NOT_FOUND"));return new AiConnection.WireResponse(200,envelope(valid()));});assertThrows(RuntimeException.class,()->new StudentChecklist(access,connection).draft(auth,caseId,taskId,request));assertEquals(1,calls.get());}
    @Test void noUnknownRequirementOrExtraFieldCanPassSchema(){assertTrue(StudentChecklist.valid(JSON.readTree(valid()),task.title()+"\n"+task.description()));assertFalse(StudentChecklist.valid(JSON.readTree(valid().replace("Thêm sửa xóa","Triển khai thanh toán")),task.title()+task.description()));assertFalse(StudentChecklist.valid(JSON.readTree(valid().replace("\"steps\":","\"secret\":true,\"steps\":")),task.title()+task.description()));}
    @Test void providerPayloadNeverContainsStudentAccountOrInternalScope() {
        var privateTask=new TaskDto(taskId,group,task.title(),"Thêm sửa xóa và kiểm thử API; Nguyễn Văn Kiểm; s@example.test; "+caseId+" https://example.test/private?token=synthetic-hidden",task.dueAt(),task.priority(),true,1L,List.of(assignment));
        when(access.task(auth,caseId,taskId)).thenReturn(new StudentAssistAccess.TaskContext(scope,privateTask,assignment));
        var connection=AiTestConnections.create(AiTestConnections.environment(),(request,max)->{
            var bytes=new java.io.ByteArrayOutputStream();var complete=new java.util.concurrent.CompletableFuture<Void>();
            request.bodyPublisher().orElseThrow().subscribe(new java.util.concurrent.Flow.Subscriber<java.nio.ByteBuffer>(){
                public void onSubscribe(java.util.concurrent.Flow.Subscription s){s.request(Long.MAX_VALUE);}
                public void onNext(java.nio.ByteBuffer b){byte[] part=new byte[b.remaining()];b.get(part);bytes.writeBytes(part);}
                public void onError(Throwable t){complete.completeExceptionally(t);}public void onComplete(){complete.complete(null);}
            });complete.join();String payload=bytes.toString(java.nio.charset.StandardCharsets.UTF_8);
            assertFalse(payload.contains("s@example.test"));for(UUID id:List.of(user,caseId,assignmentId,taskId,group))assertFalse(payload.contains(id.toString()));
            assertFalse(payload.contains("Nguyễn"));assertFalse(payload.contains("synthetic-hidden"));assertFalse(payload.contains("example.test"));
            return new AiConnection.WireResponse(200,envelope(valid()));
        });
        assertEquals("gemini",new StudentChecklist(access,connection).draft(auth,caseId,taskId,request).mode());
    }
    @Test void unknownTaskTermsAndNegationAreNotSentToExternalModel(){assertTrue(StudentChecklist.modelContext("không xóa dữ liệu API").isEmpty());assertTrue(StudentChecklist.modelContext("Nguyễn Văn An mã hồ sơ riêng").isEmpty());
        var privateTask=new TaskDto(taskId,group,"Trao đổi phương án","Nguyễn Văn An",task.dueAt(),task.priority(),true,1L,List.of(assignment));
        when(access.task(auth,caseId,taskId)).thenReturn(new StudentAssistAccess.TaskContext(scope,privateTask,assignment));
        assertEquals("NO_SAFE_CONTEXT",new StudentChecklist(access,fake(200,envelope(valid()))).draft(auth,caseId,taskId,request).status());assertEquals(0,calls.get());
    }
}
