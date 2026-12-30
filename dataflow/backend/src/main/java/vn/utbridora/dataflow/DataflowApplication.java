package vn.utbridora.dataflow;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.web.server.WebServerFactoryCustomizer;
import org.springframework.boot.web.server.servlet.ConfigurableServletWebServerFactory;
import org.springframework.context.annotation.Bean;
import org.springframework.core.Ordered;

@SpringBootApplication
@EnableConfigurationProperties(DataflowProperties.class)
public class DataflowApplication {
    public static void main(String[] args) {
        SpringApplication.run(DataflowApplication.class, args);
    }

    @Bean
    LoopbackBinding dataflowLoopbackBinding(DataflowProperties properties) {
        return new LoopbackBinding(properties.settings());
    }

    record LoopbackBinding(DataflowSettings settings)
            implements WebServerFactoryCustomizer<ConfigurableServletWebServerFactory>, Ordered {
        @Override
        public int getOrder() {
            return Ordered.LOWEST_PRECEDENCE;
        }

        @Override
        public void customize(ConfigurableServletWebServerFactory factory) {
            factory.setAddress(settings.httpAddress());
            factory.setPort(settings.httpPort());
        }
    }
}
