package vn.utbridora.auth.modules.internship.api;
import java.util.*;
import org.junit.jupiter.api.*;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import vn.utbridora.auth.modules.internship.infrastructure.HrPreparationService;
import vn.utbridora.auth.modules.internship.domain.WorkspaceRuleException;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
class HrPreparationHttpTest {
    private final HrPreparationService service=mock(HrPreparationService.class);private MockMvc mvc;
    private final String base="/api/v1/t3/cohorts/00000000-0000-4000-8000-000000000004/preparation";
    @BeforeEach void setup(){mvc=MockMvcBuilders.standaloneSetup(new HrPreparationController(service)).setControllerAdvice(new WorkspaceErrors()).build();}
    @Test void noStoreOnRead()throws Exception{mvc.perform(get(base)).andExpect(status().isOk()).andExpect(header().string("Cache-Control","private, no-store"));verify(service).read(null,UUID.fromString("00000000-0000-4000-8000-000000000004"),null);}
    @Test void invalidUuidRejectedBeforeService()throws Exception{mvc.perform(get(base.replace("00000000-0000-4000-8000-000000000004","bad"))).andExpect(status().isBadRequest());verifyNoInteractions(service);}
    @Test void unknownJsonCannotIntroduceCommands()throws Exception{mvc.perform(post(base+"/check").contentType("application/json").content("{\"caseIds\":[],\"expectedCohortVersion\":1,\"groupCount\":1,\"publish\":true}")).andExpect(status().isBadRequest());verifyNoInteractions(service);}
    @Test void floatGroupCountRejected()throws Exception{mvc.perform(post(base+"/check").contentType("application/json").content("{\"caseIds\":[],\"expectedCohortVersion\":1,\"groupCount\":1.5}")).andExpect(status().isBadRequest());verifyNoInteractions(service);}
    @Test void noScopeFieldsAccepted()throws Exception{mvc.perform(post(base+"/check").contentType("application/json").content("{\"caseIds\":[],\"expectedCohortVersion\":1,\"groupCount\":1,\"schoolOrgId\":\"fake\"}")).andExpect(status().isBadRequest());verifyNoInteractions(service);}
    @Test void revokedAuthorityIsDenialNotFallback()throws Exception{when(service.read(any(),any(),any())).thenThrow(new WorkspaceRuleException(WorkspaceRuleException.Kind.DENIED));mvc.perform(get(base)).andExpect(status().isForbidden());}
    @Test void staleResolveCannotReturnTarget()throws Exception{when(service.resolve(any(),any(),any(),any(),any())).thenThrow(new WorkspaceRuleException(WorkspaceRuleException.Kind.VERSION_CONFLICT));mvc.perform(get(base+"/resolve?key=GROUP&version=stale")).andExpect(status().isConflict()).andExpect(jsonPath("$.targetId").doesNotExist());}
    @Test void nullDocumentRejected()throws Exception{mvc.perform(post(base+"/check").contentType("application/json").content("null")).andExpect(status().isBadRequest());verifyNoInteractions(service);}
    @Test void abbreviatedUuidRejected()throws Exception{mvc.perform(post(base+"/check").contentType("application/json").content("{\"caseIds\":[\"1-1-1-1-1\"],\"expectedCohortVersion\":1,\"groupCount\":1}")).andExpect(status().isBadRequest());verifyNoInteractions(service);}
}
