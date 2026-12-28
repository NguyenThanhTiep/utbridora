package vn.utbridora.auth.modules.internship.api;

import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import vn.utbridora.auth.modules.internship.domain.WorkspaceRuleException;
import vn.utbridora.auth.modules.internship.infrastructure.WorkspaceTaskActions;
import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class WorkspaceTaskErrorsTest {
    @Test void taskStartConflictUsesExisting409Envelope() {
        var actions=mock(WorkspaceTaskActions.class);
        when(actions.start(any(),anyString(),anyString(),any()))
            .thenThrow(new WorkspaceRuleException(WorkspaceRuleException.Kind.STATE_CONFLICT));
        var mvc=MockMvcBuilders.standaloneSetup(new WorkspaceTaskController(actions))
            .setControllerAdvice(new WorkspaceErrors()).build();
        assertDoesNotThrow(()->mvc.perform(patch("/api/v1/t3/assignments/00000000-0000-4000-8000-000000000001/status")
            .header("Idempotency-Key","g6a1-conflict-mapping").contentType("application/json")
            .content("{\"expectedVersion\":1,\"state\":\"IN_PROGRESS\"}"))
            .andExpect(status().isConflict()));
        verify(actions).start(any(),anyString(),anyString(),any());
    }
}
