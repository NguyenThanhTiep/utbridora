package vn.utbridora.dataflow;

import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;

/** Opt-in local integration process lifecycle. No HTTP endpoint or change to service authorization. */
@Configuration(proxyBeanMethods = false)
@ConditionalOnProperty(prefix = "dataflow.integration", name = "control-stdin", havingValue = "true")
@EnableConfigurationProperties(IntegrationProcessControl.Settings.class)
class IntegrationProcessControl {
    @ConfigurationProperties(prefix = "dataflow.integration", ignoreUnknownFields = false)
    record Settings(boolean controlStdin, String controlToken) {
        Settings {
            if (controlToken == null || !controlToken.matches("[A-Za-z0-9]{32,128}")) {
                throw new IllegalArgumentException("Explicit local integration control identity required");
            }
        }
        @Override public String toString() { return "IntegrationProcessControl[configured]"; }
    }
    @Bean ApplicationRunner ownedIntegrationLifecycle(Settings settings, ConfigurableApplicationContext context) {
        return args -> {
            Thread reader = new Thread(() -> {
                try (var input = new BufferedReader(new InputStreamReader(System.in, StandardCharsets.UTF_8))) {
                    for (String line; (line = input.readLine()) != null;) {
                        byte[] command = line.getBytes(StandardCharsets.UTF_8);
                        byte[] expected = ("STOP " + settings.controlToken()).getBytes(StandardCharsets.UTF_8);
                        if (MessageDigest.isEqual(command, expected)) { context.close(); return; }
                    }
                    context.close(); // The owning controller disappeared; release only this application context.
                } catch (java.io.IOException failure) { context.close(); }
            }, "dataflow-owned-integration-lifecycle");
            reader.setDaemon(true);
            reader.start();
        };
    }
}
