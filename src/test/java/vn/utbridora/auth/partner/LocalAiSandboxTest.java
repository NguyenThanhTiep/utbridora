package vn.utbridora.auth.partner;

import java.time.Clock;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.ConfigDataApplicationContextInitializer;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.files.FileReadPort;
import vn.utbridora.auth.files.FileService;
import vn.utbridora.auth.onboarding.PartnerAuthority;
import vn.utbridora.auth.operations.OperationErrors;
import vn.utbridora.auth.operations.OperationLedger;

import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class LocalAiSandboxTest {
    private static final String PATH = "/api/v1/partner-discovery/eligibility";
    private final PartnerAuthority authority = mock(PartnerAuthority.class);
    private final DirectoryReadBudget budget = mock(DirectoryReadBudget.class);
    private final Authentication viewer = mock(Authentication.class);
    private final ApplicationContextRunner context = new ApplicationContextRunner()
            .withInitializer(new ConfigDataApplicationContextInitializer())
            .withBean(PartnerProfiles.class, () -> new PartnerProfiles(mock(JdbcTemplate.class),
                    authority, budget, mock(FileReadPort.class), mock(OperationLedger.class),
                    mock(AuditService.class), Clock.systemUTC()))
            .withInitializer(ctx -> {
                var beans = ctx.getBeanFactory();
                beans.registerSingleton("mediaFiles", mock(FileService.class));
                beans.registerSingleton("references", mock(PartnerReferences.class));
                beans.registerSingleton("connections", mock(ConnectionReadiness.class));
                beans.registerSingleton("activity", mock(PartnerActivity.class));
                beans.registerSingleton("candidates", mock(DirectoryCandidates.class));
            });

    private MockMvc portal(PartnerProfiles profiles) {
        var errors = new PartnerErrors(mock(OperationErrors.class));
        return MockMvcBuilders.standaloneSetup(
                new PartnerController(profiles, mock(PartnerReferences.class), errors))
                .setControllerAdvice(errors).build();
    }

    @Test
    void directoryStaysDisabledByDefault() {
        context.run(ctx -> {
            portal(ctx.getBean(PartnerProfiles.class)).perform(get(PATH).servletPath(PATH).principal(viewer))
                    .andExpect(status().isServiceUnavailable())
                    .andExpect(jsonPath("$.errorCode").value("DEPENDENCY_UNAVAILABLE"));
            verifyNoInteractions(authority, budget);
        });
    }

    @Test
    void sandboxUsesTheCurrentViewersEligibilityAndKeepsRealFailuresVisible() {
        context.withPropertyValues("spring.profiles.active=local-ai-sandbox").run(ctx -> {
            var mvc = portal(ctx.getBean(PartnerProfiles.class));
            when(authority.current(viewer)).thenReturn("viewer");
            when(authority.eligibility(viewer)).thenReturn(Map.of("eligible", false, "reason", "EMAIL_PROOF_REQUIRED"));
            mvc.perform(get(PATH).servletPath(PATH).principal(viewer))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.eligible").value(false))
                    .andExpect(jsonPath("$.reason").value("EMAIL_PROOF_REQUIRED"));
            verify(budget).consume("viewer");

            when(authority.current(viewer)).thenThrow(new DataAccessResourceFailureException("offline"));
            mvc.perform(get(PATH).servletPath(PATH).principal(viewer))
                    .andExpect(status().isServiceUnavailable())
                    .andExpect(jsonPath("$.errorCode").value("DEPENDENCY_UNAVAILABLE"));
        });
    }
}
