package vn.utbridora.auth.ai;

import java.util.*;
import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import org.junit.jupiter.api.Test;
import org.springframework.context.annotation.AnnotationConfigApplicationContext;
import org.springframework.core.env.MapPropertySource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.util.ReflectionTestUtils;
import vn.utbridora.auth.modules.internship.ai.*;
import vn.utbridora.auth.partner.AssistantLlmResponder;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class AiConnectionWiringTest {
    @Test void springInjectsOneSharedPolicyIntoAllThreeAdaptersWithoutStartingAnApplicationOrProvider() {
        var fake=mock(BoundedAiHttpTransport.class);
        try(var context=new AnnotationConfigApplicationContext()) {
            context.registerBean(MeterRegistry.class, SimpleMeterRegistry::new);
            context.registerBean(BoundedAiHttpTransport.class,()->fake);
            context.registerBean(JdbcTemplate.class,()->mock(JdbcTemplate.class));
            context.registerBean(AiReviewDraftAccess.class,()->mock(AiReviewDraftAccess.class));
            context.registerBean(StudentAssistAccess.class,()->mock(StudentAssistAccess.class));
            context.register(AiConnectionSettings.class,AiUsage.class,AiConnection.class,AiTaskPlannerClient.class,AiWorkflowAssistService.class,AssistantLlmResponder.class);
            context.refresh();
            var common=context.getBean(AiConnection.class);
            for(Class<?> type:List.of(AiTaskPlannerClient.class,AiWorkflowAssistService.class,AssistantLlmResponder.class))
                assertSame(common,ReflectionTestUtils.getField(context.getBean(type),"connection"));
            assertEquals("DISABLED",common.generate(AiConnection.Feature.CHATBOT,"synthetic-actor","public","input",()->{},node->true).status());
            verifyNoInteractions(fake);
        }
    }
    @Test void legacyLongTimeoutIsCappedAndModelsQuotasAndOllamaHaveNoImplicitEnablement() {
        try(var context=new AnnotationConfigApplicationContext()) {
            context.getEnvironment().getPropertySources().addFirst(new MapPropertySource("synthetic",Map.of("app.ai.task-planner.timeout-ms","45000")));
            context.register(AiConnectionSettings.class);context.refresh();
            var settings=context.getBean(AiConnectionSettings.class);
            assertEquals(20000,settings.chainMs);assertTrue(settings.geminiMs<=settings.chainMs);
            assertEquals("",settings.geminiModel);assertEquals("",settings.ollamaModel);
            assertFalse(settings.ollamaReady());assertFalse(settings.budgetConfigured());
        }
    }
}
