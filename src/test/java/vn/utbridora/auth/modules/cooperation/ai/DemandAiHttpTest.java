package vn.utbridora.auth.modules.cooperation.ai;

import java.util.*;
import org.junit.jupiter.api.*;
import org.springframework.mock.web.*;
import org.springframework.security.core.Authentication;
import org.springframework.security.web.csrf.*;
import org.springframework.test.web.servlet.*;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import vn.utbridora.auth.ai.AiTestConnections;
import vn.utbridora.auth.modules.cooperation.api.*;
import vn.utbridora.auth.modules.cooperation.domain.DemandFailure;
import tools.jackson.databind.json.JsonMapper;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;

class DemandAiHttpTest {
    final DemandDraftAccess access=mock(DemandDraftAccess.class);final Authentication actor=mock(Authentication.class);
    final DemandDraftService service=new DemandDraftService(access,AiTestConnections.disabled());
    final String org=UUID.randomUUID().toString();final HttpSessionCsrfTokenRepository csrf=new HttpSessionCsrfTokenRepository();MockMvc mvc;
    @BeforeEach void setup(){when(access.load(eq(actor),eq(org),any())).thenReturn(DemandDraftFactsTest.catalog());mvc=MockMvcBuilders.standaloneSetup(new DemandAiController(service,access)).setControllerAdvice(new DemandErrorHandler()).addFilters(new CsrfFilter(csrf)).build();}
    MockHttpServletRequestBuilder postWithCsrf(String path,String body){var req=new MockHttpServletRequest();var response=new MockHttpServletResponse();var token=csrf.generateToken(req);csrf.saveToken(token,req,response);new XorCsrfTokenRequestAttributeHandler().handle(req,response,()->token);var exposed=(CsrfToken)req.getAttribute(CsrfToken.class.getName());return post(path).principal(actor).header("X-Organization-Id",org).session((MockHttpSession)req.getSession()).header(exposed.getHeaderName(),exposed.getToken()).contentType("application/json").content(body);}
    DemandDraftModels.Scope scope(){return new DemandDraftModels.Scope(UUID.randomUUID().toString(),UUID.randomUUID().toString(),"v1","skills-v1",null,null);}
    String body(){return JsonMapper.builder().build().writeValueAsString(new DemandDraftModels.Request(scope(),DemandDraftFactsTest.EXAMPLE));}
    @Test void previewRequiresExistingCsrfBoundary()throws Exception{mvc.perform(post("/api/v1/enterprise/demands/ai-draft").header("X-Organization-Id",org).contentType("application/json").content(body())).andExpect(status().isForbidden());verifyNoInteractions(access);}
    @Test void contextValidationAlsoRequiresCsrf()throws Exception{mvc.perform(post("/api/v1/enterprise/demands/ai-draft/validate-context").header("X-Organization-Id",org).contentType("application/json").content("{}")).andExpect(status().isForbidden());verifyNoInteractions(access);}
    @Test void validPreviewIsReadOnlyAndReturnsActualContext()throws Exception{mvc.perform(postWithCsrf("/api/v1/enterprise/demands/ai-draft",body())).andExpect(status().isOk()).andExpect(jsonPath("$.mode").value("local-java")).andExpect(jsonPath("$.fields.quantity").value("20")).andExpect(jsonPath("$.contextVersion").value("context"));verify(access,times(2)).load(eq(actor),eq(org),any());verifyNoMoreInteractions(access);}
    @Test void authorizationErrorStays403AndCannotBecomeFallback()throws Exception{when(access.load(eq(actor),eq(org),any())).thenThrow(new DemandFailure(403,"ACCESS_DENIED","Quyền đã thay đổi"));mvc.perform(postWithCsrf("/api/v1/enterprise/demands/ai-draft",body())).andExpect(status().isForbidden()).andExpect(jsonPath("$.errorCode").value("ACCESS_DENIED"));verify(access).load(eq(actor),eq(org),any());}
    @Test void staleContextStays409()throws Exception{doThrow(new DemandFailure(409,"CATALOG_CHANGED","Danh mục đổi")).when(access).check(eq(actor),eq(org),any());mvc.perform(postWithCsrf("/api/v1/enterprise/demands/ai-draft/validate-context",JsonMapper.builder().build().writeValueAsString(new DemandDraftModels.ContextCheck(scope(),"old")))).andExpect(status().isConflict()).andExpect(jsonPath("$.errorCode").value("CATALOG_CHANGED"));}
    @Test void unknownAiAuthorityPropertyIsRejectedBeforeAccess()throws Exception{mvc.perform(postWithCsrf("/api/v1/enterprise/demands/ai-draft",body().replaceFirst("\\{","{\"state\":\"READY\","))).andExpect(status().isBadRequest());verifyNoInteractions(access);}
    @Test void malformedRequestNeverReachesAccess()throws Exception{mvc.perform(postWithCsrf("/api/v1/enterprise/demands/ai-draft","{not-json")).andExpect(status().isBadRequest());verifyNoInteractions(access);}
}
