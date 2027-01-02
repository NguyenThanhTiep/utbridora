package vn.utbridora.auth.screening;

import java.util.*;
import org.junit.jupiter.api.*;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.mock.web.*;
import org.springframework.security.core.Authentication;
import org.springframework.security.web.csrf.*;
import org.springframework.test.web.servlet.*;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import vn.utbridora.auth.ai.AiTestConnections;
import vn.utbridora.auth.operations.*;
import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.modules.cooperation.domain.DemandJson;
import static vn.utbridora.auth.screening.ScreeningAiDraftsTest.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;

class ScreeningAiHttpTest {
    final Authentication auth=mock(Authentication.class);final ScreeningAiAccess access=mock(ScreeningAiAccess.class);final ScreeningAiSave save=mock(ScreeningAiSave.class);final HttpSessionCsrfTokenRepository csrf=new HttpSessionCsrfTokenRepository();MockMvc mvc;
    final ScreeningAiAccess.Snapshot snapshot=new ScreeningAiAccess.Snapshot("synthetic","a".repeat(64),"Java SQL",java.time.Instant.parse("2030-12-31T00:00:00Z"),Map.of());
    @BeforeEach void init(){when(access.plan(eq(auth),any())).thenReturn(snapshot);mvc=MockMvcBuilders.standaloneSetup(new ScreeningAiController(new ScreeningAiDrafts(access,AiTestConnections.disabled()),save)).setControllerAdvice(new ScreeningErrors(),new OperationErrors(mock(AuditService.class))).addFilters(new CsrfFilter(csrf),new ScreeningNoStoreFilter()).build();}
    MockHttpServletRequestBuilder secured(String path,String body){var req=new MockHttpServletRequest();var res=new MockHttpServletResponse();var t=csrf.generateToken(req);csrf.saveToken(t,req,res);new XorCsrfTokenRequestAttributeHandler().handle(req,res,()->t);var exposed=(CsrfToken)req.getAttribute(CsrfToken.class.getName());return post("/api/v1/screening"+path).servletPath("/api/v1/screening"+path).principal(auth).session((MockHttpSession)req.getSession()).header(exposed.getHeaderName(),exposed.getToken()).contentType("application/json").content(body);}
    @Test void previewIsCsrfProtected()throws Exception{mvc.perform(post("/api/v1/screening/ai/plan-draft").contentType("application/json").content(DemandJson.write(request(1)))).andExpect(status().isForbidden());verifyNoInteractions(access,save);}
    @Test void applyCheckIsCsrfProtected()throws Exception{mvc.perform(post("/api/v1/screening/ai/validate-context").contentType("application/json").content("{}")).andExpect(status().isForbidden());verifyNoInteractions(access,save);}
    @Test void validPreviewNeverInvokesWriter()throws Exception{mvc.perform(secured("/ai/plan-draft",DemandJson.write(request(2)))).andExpect(status().isOk()).andExpect(jsonPath("$.rounds.length()").value(2)).andExpect(jsonPath("$.source").value("local-java")).andExpect(header().string("Cache-Control",org.hamcrest.Matchers.containsString("no-store")));verifyNoInteractions(save);}
    @ParameterizedTest @ValueSource(strings={"null","[]","{}","{\"context\":null}","{\"cooperationId\":\"foreign\"}"}) void malformedDtoIs400AndDoesNotReadOrWrite(String body)throws Exception{mvc.perform(secured("/ai/plan-draft",body)).andExpect(status().isBadRequest());verifyNoInteractions(access,save);}
    @Test void unknownNestedFieldsCannotGrantPermissions()throws Exception{String body=DemandJson.write(request(1)).replace("\"planId\":null","\"planId\":null,\"capabilities\":[\"ASSESS\"]");mvc.perform(secured("/ai/plan-draft",body)).andExpect(status().isBadRequest());verifyNoInteractions(access,save);}
    @Test void denialPropagatesAndIsNotFallback()throws Exception{when(access.plan(eq(auth),any())).thenThrow(new OperationFailure(404,"RESOURCE_NOT_FOUND","hidden",null));mvc.perform(secured("/ai/plan-draft",DemandJson.write(request(1)))).andExpect(status().isNotFound()).andExpect(jsonPath("$.errorCode").value("RESOURCE_NOT_FOUND")).andExpect(jsonPath("$.source").doesNotExist());verifyNoInteractions(save);}
    @Test void contentEndpointHasNoCandidateOrPrivateNoteFields()throws Exception{when(access.content(eq(auth),any())).thenReturn(snapshot);var req=new ScreeningAiModels.ContentRequest(new ScreeningAiModels.Context(COOP,PLAN,1L),specs(1).getFirst(),"SCORING","");mvc.perform(secured("/ai/content-draft",DemandJson.write(req))).andExpect(status().isOk()).andExpect(jsonPath("$.scoring.length()").value(2)).andExpect(jsonPath("$.internalNote").doesNotExist()).andExpect(jsonPath("$.outcome").doesNotExist()).andExpect(jsonPath("$.studentUserId").doesNotExist());verifyNoInteractions(save);}
}
