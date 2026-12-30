package vn.utbridora.dataflow;

import org.junit.jupiter.api.Test;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import static org.assertj.core.api.Assertions.assertThat;

class IntegrationProcessControlTest {
    private final ApplicationContextRunner runner = new ApplicationContextRunner().withUserConfiguration(IntegrationProcessControl.class);
    @Test void defaultHasNoStdinControl() {
        runner.run(context -> assertThat(context).hasNotFailed().doesNotHaveBean(ApplicationRunner.class));
    }
    @Test void optedInControlNeedsExplicitIdentity() {
        runner.withPropertyValues("dataflow.integration.control-stdin=true").run(context -> assertThat(context).hasFailed());
    }
    @Test void localIdentityEnablesOnlyLifecycleRunner() {
        runner.withPropertyValues("dataflow.integration.control-stdin=true", "dataflow.integration.control-token=00000000000000000000000000000001")
                .run(context -> assertThat(context).hasNotFailed().hasSingleBean(ApplicationRunner.class));
    }
}
