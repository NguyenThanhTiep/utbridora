package vn.utbridora.auth.partner;

import vn.utbridora.auth.ai.AiConnection;
import vn.utbridora.auth.ai.AiTestConnections;

import java.io.IOException;
import java.time.LocalDate;
import java.util.*;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.TestingAuthenticationToken;
import vn.utbridora.auth.modules.internship.ai.*;
import vn.utbridora.auth.modules.internship.domain.WorkspaceRuleException;
import vn.utbridora.auth.partner.*;
import vn.utbridora.auth.security.AppPrincipal;
import static vn.utbridora.auth.partner.AssistantController.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class AiAdapterConnectionTest {
    private static final UUID RESOURCE=UUID.fromString("00000000-0000-4000-8000-000000000001");
    private final TestingAuthenticationToken auth=new TestingAuthenticationToken(new AppPrincipal(RESOURCE.toString(),"synthetic@example.test",null,1,List.of()),null,"ROLE_ENTERPRISE");
    private final AiReviewDraftAccess reviews=mock(AiReviewDraftAccess.class);
    private final JdbcTemplate jdbc=mock(JdbcTemplate.class);
    private final AtomicInteger calls=new AtomicInteger();
    private AiConnection connection(AiConnection.Transport transport) {
        return AiTestConnections.create(AiTestConnections.environment(),(r,m)->{calls.incrementAndGet();return transport.exchange(r,m);});
    }
    private TaskPlanAnonymizer.SanitizedInput input() {
        return TaskPlanAnonymizer.sanitize("- Prepare weekly chart",List.of(new TaskPlanAnonymizer.Candidate(RESOURCE,"Student",null,null,0,0,0)));
    }
    @Test void reviewAuthorizationFailsBeforeCommonTransportOrPromptInputsAreRead() {
        when(reviews.submission(auth,RESOURCE)).thenThrow(new WorkspaceRuleException(WorkspaceRuleException.Kind.DENIED));
        var service=new AiWorkflowAssistService(jdbc,reviews,connection((r,m)->{throw new AssertionError();}), org.mockito.Mockito.mock(vn.utbridora.auth.modules.internship.ai.StudentAssistAccess.class));
        assertThrows(WorkspaceRuleException.class,()->service.submissionReviewDraft(auth,RESOURCE,null));
        assertEquals(0,calls.get());verifyNoInteractions(jdbc);verify(reviews).submission(auth,RESOURCE);
    }
    @Test void javaFallbackPreservesMentorsRequestedVerdictAndDoesNotMutateContentOrDatabase() {
        var content=new AiReviewDraftAccess.SubmissionContent("Synthetic task","Requirements",2,"Existing student content",false);
        when(reviews.submission(auth,RESOURCE)).thenReturn(content);
        var request=new AiWorkflowAssistService.SubmissionReviewRequest("REQUEST_REVISION");
        var service=new AiWorkflowAssistService(jdbc,reviews,connection((r,m)->{throw new IOException("private error");}), org.mockito.Mockito.mock(vn.utbridora.auth.modules.internship.ai.StudentAssistAccess.class));
        var result=service.submissionReviewDraft(auth,RESOURCE,request);
        assertEquals("local-fallback",result.mode());assertEquals("REQUEST_REVISION",result.suggestedVerdict());
        assertEquals("Existing student content",content.note());assertEquals("REQUEST_REVISION",request.verdict());
        assertEquals(1,calls.get());verifyNoInteractions(jdbc);
    }
    @Test void actualReviewGuardIsReenteredAndRevocationBlocksOllamaAfterGeminiFailure() {
        var content=new AiReviewDraftAccess.SubmissionContent("Task","Requirements",2,"Student content",false);
        when(reviews.submission(auth,RESOURCE)).thenReturn(content).thenThrow(new WorkspaceRuleException(WorkspaceRuleException.Kind.DENIED));
        var env=AiTestConnections.environment().withProperty("app.ai.connection.ollama-enabled","true").withProperty("app.ai.connection.ollama-measured-ms","1000");
        var common=AiTestConnections.create(env,(r,m)->{calls.incrementAndGet();return new AiConnection.WireResponse(503,"");});
        var service=new AiWorkflowAssistService(jdbc,reviews,common, org.mockito.Mockito.mock(vn.utbridora.auth.modules.internship.ai.StudentAssistAccess.class));
        assertThrows(WorkspaceRuleException.class,()->service.submissionReviewDraft(auth,RESOURCE,null));
        assertEquals(1,calls.get());verify(reviews,times(2)).submission(auth,RESOURCE);verifyNoInteractions(jdbc);
    }
    @Test void taskParserRejectsInventedRecipientsRatherThanAssigningThem() {
        var c=connection((r,m)->gemini("{\"tasks\":[{\"title\":\"Task\",\"description\":\"Description\",\"priority\":\"HIGH\",\"dueDate\":\"2026-12-25\",\"assigneeTokens\":[\"SV_999\"]}]}",true));
        var result=new AiTaskPlannerClient(c).generate("actor","group",input(),"BALANCED",LocalDate.of(2026,12,20),null,LocalDate.of(2026,12,25), () -> {});
        assertEquals("fallback",result.mode());assertEquals(List.of("SV_1"),result.tasks().getFirst().assigneeTokens());assertEquals(1,calls.get());
    }
    @Test void taskParserRejectsInvalidDatesAndMissingFields() {
        var c=connection((r,m)->gemini("{\"tasks\":[{\"title\":\"Task\",\"dueDate\":\"invalid\"}]}",false));
        var result=new AiTaskPlannerClient(c).generate("actor","group",input(),"BALANCED",LocalDate.of(2026,12,20),null,LocalDate.of(2026,12,25), () -> {});
        assertEquals("fallback",result.mode());assertEquals(1,calls.get());
    }
    @Test void actualChatbotAndPlannerAdaptersConsumeTheSameProjectBudget() {
        var env=AiTestConnections.environment().withProperty("app.ai.connection.project-rpm","1");
        var common=AiTestConnections.create(env,(r,m)->{calls.incrementAndGet();return gemini("{\"reply\":\"Synthetic guidance\",\"actionTargets\":[\"/invented/recipient\"],\"suggestions\":[],\"inScope\":true}",false);});
        var context=new AssistantKnowledge(jdbc).publicContext("ENTERPRISE");
        var chat=new Chat("Tại sao tôi chưa thấy bước tiếp theo sau khi gửi đề nghị hợp tác?",List.of(),"ENTERPRISE",null,null);
        var local=new Answer("Local guidance", "local-ml", "CLARIFY", 0.1, List.of(), List.of(), List.of());
        var enhanced=new AssistantLlmResponder(common).enhance("public:synthetic",chat,context,local,()->{});
        assertTrue(enhanced.isPresent());assertEquals("hybrid-gemini",enhanced.orElseThrow().mode());
        assertTrue(enhanced.orElseThrow().actions().stream().noneMatch(a->a.target().equals("/invented/recipient")));
        var plan=new AiTaskPlannerClient(common).generate("mentor","group",input(),"BALANCED",LocalDate.of(2026,12,20),null,LocalDate.of(2026,12,25), () -> {});
        assertEquals("fallback",plan.mode());assertTrue(plan.note().contains("QUOTA"));assertEquals(1,calls.get());
    }
    @Test void deterministicAndHighRiskChatDoNotConsumeTheSharedModelBudget() {
        var c=connection((r,m)->{throw new AssertionError();});
        var responder=new AssistantLlmResponder(c);var knowledge=new AssistantKnowledge(jdbc);
        var context=knowledge.publicContext("ENTERPRISE");
        var greeting=new Chat("xin chào",List.of(),"ENTERPRISE",null,null);
        var local=new Answer("Hello", "local-ml", "GREETING", 1, List.of(), List.of(), List.of());
        assertTrue(responder.enhance("actor",greeting,context,local,()->{}).isEmpty());
        var sensitive=new Chat("Tại sao contact a@synthetic.test b@synthetic.test c@synthetic.test không được?",List.of(),"ENTERPRISE",null,null);
        assertTrue(responder.enhance("actor",sensitive,context,local,()->{}).isEmpty());assertEquals(0,calls.get());
    }
    private static AiConnection.WireResponse gemini(String content, boolean ignored) {
        var json=tools.jackson.databind.json.JsonMapper.builder().build();
        return new AiConnection.WireResponse(200,json.writeValueAsString(Map.of("candidates",List.of(Map.of("content",Map.of("parts",List.of(Map.of("text",content))))))));
    }
}
