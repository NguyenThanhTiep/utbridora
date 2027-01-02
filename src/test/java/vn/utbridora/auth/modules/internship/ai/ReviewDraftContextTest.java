package vn.utbridora.auth.modules.internship.ai;

import java.util.*;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.TestingAuthenticationToken;
import vn.utbridora.auth.ai.*;
import vn.utbridora.auth.modules.internship.domain.WorkspaceRuleException;
import vn.utbridora.auth.security.AppPrincipal;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class ReviewDraftContextTest {
    final UUID id=UUID.randomUUID();
    final TestingAuthenticationToken auth=new TestingAuthenticationToken(new AppPrincipal(id.toString(),"synthetic@synthetic.test",null,1,List.of()),null,"ROLE_ENTERPRISE");
    final AiReviewDraftAccess access=mock(AiReviewDraftAccess.class);
    final AtomicInteger calls=new AtomicInteger();
    AiConnection connection(String comment) {
        return AiTestConnections.create(AiTestConnections.environment(),(request,limit)->{
            calls.incrementAndGet();
            String content="{\"comment\":\""+comment+"\"}";
            return new AiConnection.WireResponse(200,"{\"candidates\":[{\"content\":{\"parts\":[{\"text\":"+new tools.jackson.databind.ObjectMapper().writeValueAsString(content)+"}]}}]}");
        });
    }
    AiWorkflowAssistService service(AiConnection connection){return new AiWorkflowAssistService(mock(JdbcTemplate.class),access,connection, org.mockito.Mockito.mock(vn.utbridora.auth.modules.internship.ai.StudentAssistAccess.class));}
    AiReviewDraftAccess.SubmissionContent content(int version){return new AiReviewDraftAccess.SubmissionContent("Task","Requirements",version,"Synthetic note",false);}
    @Test void mismatchedSubmissionVersionRejectsBeforeCallingProvider() {
        when(access.submission(auth,id)).thenReturn(content(2));
        assertThrows(WorkspaceRuleException.class,()->service(connection("Check evidence.")).submissionReviewDraft(auth,id,new AiWorkflowAssistService.SubmissionReviewRequest(null,1)));
        assertEquals(0,calls.get());
    }
    @Test void permissionRevokedWhileWaitingCannotBecomeFallback() {
        when(access.submission(auth,id)).thenReturn(content(1)).thenThrow(new WorkspaceRuleException(WorkspaceRuleException.Kind.DENIED));
        var failure=assertThrows(WorkspaceRuleException.class,()->service(connection("Check evidence.")).submissionReviewDraft(auth,id,null));
        assertEquals(WorkspaceRuleException.Kind.DENIED,failure.kind()); assertEquals(1,calls.get());
    }
    @Test void versionChangedWhileWaitingCannotReturnStaleComment() {
        when(access.submission(auth,id)).thenReturn(content(1),content(2));
        assertThrows(WorkspaceRuleException.class,()->service(connection("Check evidence.")).submissionReviewDraft(auth,id,null)); assertEquals(1,calls.get());
    }
    @ParameterizedTest @ValueSource(strings={"Đã kiểm tra sản phẩm và đạt yêu cầu.","Sinh viên đã hoàn thành tốt nhiệm vụ.","Đã xác minh sản phẩm.","The student completed successfully.","The work meets the requirements."})
    void unverifiedAchievementClaimFallsBackToQuestions(String claim) {
        when(access.submission(auth,id)).thenReturn(content(4));
        var result=service(connection(claim)).submissionReviewDraft(auth,id,null);
        assertEquals("local-fallback",result.mode()); assertNull(result.suggestedVerdict());
        assertFalse(result.comment().contains("đạt yêu cầu")); assertTrue(result.comment().contains("chưa đọc")); assertEquals(1,calls.get());
    }
    @Test void reportVersionMismatchHasNoProviderCall() {
        when(access.report(auth,id)).thenReturn(new AiReviewDraftAccess.ReportContent("2026-12-14",2,"Work","Issue","Plan",false));
        assertThrows(WorkspaceRuleException.class,()->service(connection("Check evidence.")).weeklyReportReviewDraft(auth,id,1)); assertEquals(0,calls.get());
    }
    @Test void reportRevocationAfterResponseIsNotFallback() {
        when(access.report(auth,id)).thenReturn(new AiReviewDraftAccess.ReportContent("2026-12-14",2,"Work","Issue","Plan",false)).thenThrow(new WorkspaceRuleException(WorkspaceRuleException.Kind.DENIED));
        assertThrows(WorkspaceRuleException.class,()->service(connection("Check evidence.")).weeklyReportReviewDraft(auth,id,2)); assertEquals(1,calls.get());
    }
    @Test void reportLocalDraftDoesNotClaimCompletion() {
        when(access.report(auth,id)).thenReturn(new AiReviewDraftAccess.ReportContent("2026-12-14",3,"Long report","","Plan",false));
        var result=service(AiTestConnections.disabled()).weeklyReportReviewDraft(auth,id,3);
        assertNull(result.suggestedVerdict()); assertEquals(3,result.sourceVersion()); assertTrue(result.comment().contains("chưa đọc"));
        assertFalse(result.comment().contains("hoàn thành đầy đủ")); verify(access,times(2)).report(auth,id);
    }
}
