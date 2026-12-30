package vn.utbridora.dataflow;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.boot.test.context.ConfigDataApplicationContextInitializer;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.boot.tomcat.servlet.TomcatServletWebServerFactory;
import org.springframework.core.env.StandardEnvironment;
import org.springframework.core.env.SystemEnvironmentPropertySource;

import java.net.InetAddress;
import java.util.HashMap;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

class DataflowBootstrapTest {
    @ParameterizedTest
    @CsvSource({
            "18089, http://127.0.0.1:18088",
            "18099, http://127.0.0.1:18098"
    })
    void bindsIndependentContextWithoutStartingAWebServer(int port, String origin) throws Exception {
        var environment = validEnvironment();
        environment.put("DF_HTTP_PORT", Integer.toString(port));
        environment.put("UTB_DF_ORIGIN", origin);
        var factory = new TomcatServletWebServerFactory();
        factory.setAddress(InetAddress.getByAddress(new byte[] {0, 0, 0, 0}));
        factory.setPort(8088);

        runner(environment).run(context -> {
            assertThat(context).hasNotFailed().hasSingleBean(DataflowProperties.class);
            var settings = context.getBean(DataflowProperties.class).settings();
            assertThat(settings.mode()).isEqualTo("local-demo");
            assertThat(settings.httpPort()).isEqualTo(port);
            assertThat(settings.utbOrigin()).isEqualTo(origin);
            assertThat(settings.httpAddress().getHostAddress()).isEqualTo("127.0.0.1");
            assertThat(context.getBeanNamesForType(javax.sql.DataSource.class)).isEmpty();
            context.getBean(DataflowApplication.LoopbackBinding.class).customize(factory);
            assertThat(factory.getAddress().getHostAddress()).isEqualTo("127.0.0.1");
            assertThat(factory.getPort()).isEqualTo(port);
        });
    }

    @ParameterizedTest
    @CsvSource({
            "DF_RUNTIME_MODE, ",
            "DF_RUNTIME_MODE, production",
            "DF_HTTP_PORT, ",
            "DF_HTTP_PORT, 8088",
            "UTB_DF_ORIGIN, ",
            "UTB_DF_ORIGIN, https://example.invalid"
    })
    void rejectsMissingOrInvalidEnvironment(String variable, String value) {
        var environment = validEnvironment();
        if (value == null) {
            environment.remove(variable);
        } else {
            environment.put(variable, value);
        }
        runner(environment).run(context -> {
            assertThat(context).hasFailed();
            assertThat(context.getStartupFailure()).hasRootCauseInstanceOf(IllegalArgumentException.class);
            assertThat(context.getStartupFailure()).hasStackTraceContaining(variable);
        });
    }

    private ApplicationContextRunner runner(Map<String, Object> environment) {
        String sourceName = StandardEnvironment.SYSTEM_ENVIRONMENT_PROPERTY_SOURCE_NAME;
        return new ApplicationContextRunner()
                .withUserConfiguration(DataflowApplication.class)
                .withPropertyValues("spring.config.location=classpath:/application.properties")
                .withInitializer(context -> context.getEnvironment().getPropertySources()
                        .replace(sourceName, new SystemEnvironmentPropertySource(sourceName, environment)))
                .withInitializer(new ConfigDataApplicationContextInitializer());
    }

    private Map<String, Object> validEnvironment() {
        return new HashMap<>(Map.of(
                "DF_RUNTIME_MODE", "local-demo",
                "DF_HTTP_PORT", "18089",
                "UTB_DF_ORIGIN", "http://127.0.0.1:18088"));
    }
}
