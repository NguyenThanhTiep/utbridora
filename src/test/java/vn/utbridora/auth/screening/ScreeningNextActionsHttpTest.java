package vn.utbridora.auth.screening;
import java.util.*;
import org.junit.jupiter.api.*;
import org.springframework.security.core.Authentication;
import org.springframework.test.web.servlet.*;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import vn.utbridora.auth.operations.*;
import vn.utbridora.auth.audit.AuditService;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;

class ScreeningNextActionsHttpTest {
    final String coop=UUID.randomUUID().toString();final Authentication auth=mock(Authentication.class);final ScreeningNextActions service=mock(ScreeningNextActions.class);MockMvc mvc;
    @BeforeEach void setup(){mvc=MockMvcBuilders.standaloneSetup(new ScreeningNextActionsController(service)).setControllerAdvice(new ScreeningErrors(),new OperationErrors(mock(AuditService.class))).addFilters(new ScreeningNoStoreFilter()).build();}
    @Test void readOnlyAdviceHasNoStoreAndNoPrivateFields()throws Exception{when(service.advise(auth,coop,null,null)).thenReturn(new ScreeningNextActions.Advice("java","version",List.of(),"Selected scope"));mvc.perform(get("/api/v1/screening/next-actions").servletPath("/api/v1/screening/next-actions").param("cooperationId",coop).principal(auth)).andExpect(status().isOk()).andExpect(header().string("Cache-Control",org.hamcrest.Matchers.containsString("no-store"))).andExpect(jsonPath("$.source").value("java")).andExpect(jsonPath("$.internalNote").doesNotExist()).andExpect(jsonPath("$.answer").doesNotExist());}
    @Test void malformedContextRejectedBeforeService()throws Exception{mvc.perform(get("/api/v1/screening/next-actions").param("cooperationId","bad-id").principal(auth)).andExpect(status().isBadRequest());verifyNoInteractions(service);}
    @Test void permissionErrorIsNotConvertedToAdvice()throws Exception{when(service.advise(eq(auth),eq(coop),isNull(),isNull())).thenThrow(new OperationFailure(404,"RESOURCE_NOT_FOUND","hidden",null));mvc.perform(get("/api/v1/screening/next-actions").param("cooperationId",coop).principal(auth)).andExpect(status().isNotFound()).andExpect(jsonPath("$.actions").doesNotExist());}
    @Test void resolveRejectsOldStateWithoutNavigationPayload()throws Exception{when(service.resolve(auth,coop,null,null,"CREATE","old")).thenThrow(new OperationFailure(409,"VERSION_CONFLICT","stale",null));mvc.perform(get("/api/v1/screening/next-actions/resolve").param("cooperationId",coop).param("key","CREATE").param("version","old").principal(auth)).andExpect(status().isConflict()).andExpect(jsonPath("$.targetId").doesNotExist());}
}
