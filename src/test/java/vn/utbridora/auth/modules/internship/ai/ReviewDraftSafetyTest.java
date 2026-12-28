package vn.utbridora.auth.modules.internship.ai;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.TestingAuthenticationToken;
import vn.utbridora.auth.ai.*;
import vn.utbridora.auth.security.AppPrincipal;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class ReviewDraftSafetyTest {
    private final UUID id=UUID.fromString("00000000-0000-4000-8000-000000000011");
    private final TestingAuthenticationToken auth=new TestingAuthenticationToken(new AppPrincipal(id.toString(),"synthetic@synthetic.test",null,1,List.of()),null,"ROLE_ENTERPRISE");
    private final AiReviewDraftAccess access=mock(AiReviewDraftAccess.class);
    @Test void longNotesAndMultipleSubmissionsCannotEstablishAcceptanceOrReadArtifacts() {
        when(access.submission(auth,id)).thenReturn(new AiReviewDraftAccess.SubmissionContent("Task","Requirements",4,"A long note does not prove the contents of any attached artifact were read.",false));
        var result=new AiWorkflowAssistService(mock(JdbcTemplate.class),access,AiTestConnections.disabled(), org.mockito.Mockito.mock(vn.utbridora.auth.modules.internship.ai.StudentAssistAccess.class)).submissionReviewDraft(auth,id,null);
        assertNull(result.suggestedVerdict(),"A missing Mentor verdict must stay undecided");
        assertFalse(result.comment().contains("Đã kiểm tra"));assertFalse(result.comment().contains("đáp ứng yêu cầu"));
    }
    @Test void modelVerdictCannotReplaceTheMentorsExplicitChoice() {
        when(access.submission(auth,id)).thenReturn(new AiReviewDraftAccess.SubmissionContent("Task","Requirements",1,"Synthetic note",false));
        var common=AiTestConnections.create(AiTestConnections.environment(),(request,limit)->new AiConnection.WireResponse(200,"{\"candidates\":[{\"content\":{\"parts\":[{\"text\":\"{\\\"suggestedVerdict\\\":\\\"ACCEPT\\\",\\\"comment\\\":\\\"Please verify the evidence.\\\"}\"}]}}]}"));
        var result=new AiWorkflowAssistService(mock(JdbcTemplate.class),access,common, org.mockito.Mockito.mock(vn.utbridora.auth.modules.internship.ai.StudentAssistAccess.class)).submissionReviewDraft(auth,id,new AiWorkflowAssistService.SubmissionReviewRequest("REQUEST_REVISION"));
        assertEquals("REQUEST_REVISION",result.suggestedVerdict());
    }
}
