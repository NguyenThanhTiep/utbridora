package vn.utbridora.auth.dataflow;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import static org.junit.jupiter.api.Assertions.*;

/** Conditional wiring only. Enabled behavior is verified by the isolated real HTTP/SQL evidence. */
class DataflowG6FeatureGateTest {
    @ParameterizedTest
    @ValueSource(strings={"app.dataflow.g6.enabled","app.dataflow.g5.enabled","app.t3.week3.http.enabled"})
    void anyDisabledIntegrationPrerequisiteDoesNotCreateWriter(String disabled) {
        new ApplicationContextRunner().withUserConfiguration(DataflowG6Configuration.class)
                .withPropertyValues("app.dataflow.g6.enabled=true","app.dataflow.g5.enabled=true",
                        "app.t3.week3.http.enabled=true",disabled+"=false")
                .run(context->{
                    assertNull(context.getStartupFailure());
                    assertEquals(0,context.getBeansOfType(ReportHandoffFacade.class).size());
                    assertEquals(0,context.getBeansOfType(DataflowG6GatewayService.class).size());
                    assertEquals(0,context.getBeansOfType(DataflowG6HttpPort.class).size());
                });
    }

    @Test
    void disabledG6DoesNotRegisterHandoffOrRefreshController() {
        new ApplicationContextRunner().withUserConfiguration(DataflowG6GatewayController.class)
                .withPropertyValues("app.dataflow.g6.enabled=false")
                .run(context->{
                    assertNull(context.getStartupFailure());
                    assertEquals(0,context.getBeansOfType(DataflowG6GatewayController.class).size());
                });
    }
}
