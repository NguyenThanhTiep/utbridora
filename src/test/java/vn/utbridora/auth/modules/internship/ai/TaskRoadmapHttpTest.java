package vn.utbridora.auth.modules.internship.ai;

import java.util.*;
import org.junit.jupiter.api.*;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.security.authentication.TestingAuthenticationToken;
import vn.utbridora.auth.security.AppPrincipal;
import vn.utbridora.auth.modules.internship.api.WorkspaceErrors;
import vn.utbridora.auth.modules.internship.domain.WorkspaceRuleException;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class TaskRoadmapHttpTest {
    final AiTaskPlannerService service=mock(AiTaskPlannerService.class);
    final String base="/api/v1/t3/groups/00000000-0000-4000-8000-000000000007";
    final TestingAuthenticationToken auth=new TestingAuthenticationToken(new AppPrincipal("00000000-0000-4000-8000-000000000001","synthetic@example.test",null,1,List.of()),null,"ROLE_ENTERPRISE");
    MockMvc mvc;
    @BeforeEach void setup(){mvc=MockMvcBuilders.standaloneSetup(new AiTaskPlannerController(service,mock(AiWorkflowAssistService.class))).setControllerAdvice(new WorkspaceErrors()).build();}
    @ParameterizedTest @ValueSource(strings={"/ai-roadmap-context","/mentor-next-actions"}) void readsAreNoStore(String suffix)throws Exception{
        mvc.perform(get(base+suffix).principal(auth)).andExpect(status().isOk()).andExpect(header().string("Cache-Control","no-store"));
    }
    @ParameterizedTest @ValueSource(strings={"null","[]","{\"weeks\":2.5}","{\"weeks\":\"8\"}","{\"publish\":true}","{\"caseIds\":[\"1-1-1-1-1\"]}","{\"caseIds\":[null]}"}) void invalidContractRejectedBeforeService(String body)throws Exception{
        mvc.perform(post(base+"/ai-roadmap-draft").principal(auth).contentType("application/json").content(body)).andExpect(status().isBadRequest());verifyNoInteractions(service);
    }
    @Test void validDraftIsPreviewOnlyAndNoStore()throws Exception{
        mvc.perform(post(base+"/ai-roadmap-draft").principal(auth).contentType("application/json").content("{\"goal\":\"Goal\",\"project\":\"Project\",\"skills\":\"\",\"startDate\":\"2027-01-01\",\"weeks\":8,\"caseIds\":[]}")).andExpect(status().isOk()).andExpect(header().string("Cache-Control","no-store"));
        verify(service).roadmap(eq(auth),any(),argThat(r->r.weeks()==8));verify(service,never()).commit(any(),any(),any(),any());
    }
    @Test void denialUsesStandardErrorInsteadOfFallback()throws Exception{
        when(service.roadmapContext(any(),any())).thenThrow(new WorkspaceRuleException(WorkspaceRuleException.Kind.DENIED));
        mvc.perform(get(base+"/ai-roadmap-context").principal(auth)).andExpect(status().isForbidden()).andExpect(jsonPath("$.errorCode").value("ACCESS_DENIED"));
    }
    @Test void missingResolveVersionCannotNavigate()throws Exception{
        mvc.perform(get(base+"/mentor-next-actions/resolve?key=TASK").principal(auth)).andExpect(status().isBadRequest());verifyNoInteractions(service);
    }
    @Test void legacyQuickRequestStillAccepted()throws Exception{
        mvc.perform(post(base+"/ai-task-plan").principal(auth).contentType("application/json").content("{\"rawText\":\"Legacy task\",\"strategy\":\"BALANCED\",\"defaultDueAt\":null}")).andExpect(status().isOk());
        verify(service).plan(eq(auth),any(),argThat(r->r.caseIds()==null&&r.phaseStart()==null));
    }
}
