package vn.utbridora.auth.modules.internship.api;
import java.util.*;
import org.junit.jupiter.api.*;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import vn.utbridora.auth.modules.internship.infrastructure.WorkspaceRuntime;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
class HrGroupingControllerTest {
    private final WorkspaceRuntime runtime=mock(WorkspaceRuntime.class);private MockMvc mvc;private final UUID c=UUID.fromString("50000000-0000-4000-8000-000000000021"),student=UUID.fromString("50000000-0000-4000-8000-000000000100"),plan=UUID.fromString("50000000-0000-4000-8000-000000000600");
    @BeforeEach void setup(){mvc=MockMvcBuilders.standaloneSetup(new WorkspaceController(runtime)).setControllerAdvice(new WorkspaceErrors()).build();}
    void send(String body,int status)throws Exception{mvc.perform(post("/api/v1/t3/cohorts/"+c+"/groups:auto").header("Idempotency-Key","synthetic-key").contentType("application/json").content(body)).andExpect(status().is(status));}
    @Test void legacySizeContractRemainsValid()throws Exception{send("{\"mode\":\"PREVIEW\",\"groupSize\":5,\"expectedCohortVersion\":1}",200);verify(runtime).preview(null,c,"synthetic-key",5,1);}
    @Test void selectionUsesSameRuntimePreviewBoundary()throws Exception{send("{\"mode\":\"PREVIEW\",\"caseIds\":[\""+student+"\"],\"groupCount\":1,\"expectedCohortVersion\":1}",200);verify(runtime).previewSelection(null,c,"synthetic-key",List.of(student),1,1);}
    @Test void conflictingModesRejected()throws Exception{send("{\"mode\":\"PREVIEW\",\"groupSize\":5,\"caseIds\":[\""+student+"\"],\"groupCount\":1,\"expectedCohortVersion\":1}",400);verifyNoInteractions(runtime);}
    @Test void confirmationCannotChangeSelection()throws Exception{send("{\"mode\":\"CONFIRM\",\"planId\":\""+plan+"\",\"caseIds\":[\""+student+"\"],\"expectedCohortVersion\":1}",400);verifyNoInteractions(runtime);}
    @Test void abbreviatedIdentifiersRejected()throws Exception{send("{\"mode\":\"PREVIEW\",\"caseIds\":[\"1-1-1-1-1\"],\"groupCount\":1,\"expectedCohortVersion\":1}",400);verifyNoInteractions(runtime);}
    @Test void fractionalCountRejected()throws Exception{send("{\"mode\":\"PREVIEW\",\"caseIds\":[\""+student+"\"],\"groupCount\":1.5,\"expectedCohortVersion\":1}",400);verifyNoInteractions(runtime);}
}
