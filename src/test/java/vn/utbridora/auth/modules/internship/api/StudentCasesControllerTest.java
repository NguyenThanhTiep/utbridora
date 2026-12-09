package vn.utbridora.auth.modules.internship.api;

import java.util.*;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import vn.utbridora.auth.modules.internship.infrastructure.StudentCasesRuntime;
import vn.utbridora.auth.modules.internship.infrastructure.WorkspaceRuntime;
import vn.utbridora.auth.modules.internship.domain.WorkspaceRuleException;
import vn.utbridora.auth.security.AppPrincipal;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import static vn.utbridora.auth.modules.internship.domain.WorkspaceRuleException.Kind.*;

class StudentCasesControllerTest {
    private final StudentCasesRuntime runtime=mock(StudentCasesRuntime.class);
    private final org.springframework.test.web.servlet.MockMvc mvc=MockMvcBuilders.standaloneSetup(new StudentCasesController(runtime)).setControllerAdvice(new WorkspaceErrors()).build();
    private final org.springframework.security.core.Authentication actor=UsernamePasswordAuthenticationToken.authenticated(
        new AppPrincipal(UUID.randomUUID().toString(),"student@example.test",null,0,List.of()),null,List.of());
    @Test void requestCannotSelectAnotherStudentAndUsesCanonicalPageEnvelope() throws Exception {
        when(runtime.list(actor,0,25)).thenReturn(new WorkspaceRuntime.Page<>(List.of(),0,25,0,0));
        mvc.perform(get("/api/v1/t3/me/cases").principal(actor).param("studentUserId",UUID.randomUUID().toString()))
            .andExpect(status().isOk()).andExpect(jsonPath("$.content").isEmpty()).andExpect(jsonPath("$.totalElements").value(0));
        verify(runtime).list(actor,0,25);
    }
    @Test void permissionAndPaginationErrorsUseT3Envelopes() throws Exception {
        when(runtime.list(actor,0,25)).thenThrow(new WorkspaceRuleException(DENIED));
        mvc.perform(get("/api/v1/t3/me/cases").principal(actor)).andExpect(status().isForbidden()).andExpect(jsonPath("$.errorCode").value("ACCESS_DENIED"));
        when(runtime.list(actor,0,101)).thenThrow(new IllegalArgumentException("private validation detail"));
        mvc.perform(get("/api/v1/t3/me/cases").principal(actor).param("size","101")).andExpect(status().isBadRequest()).andExpect(jsonPath("$.errorCode").value("INVALID_REQUEST"));
    }
}
