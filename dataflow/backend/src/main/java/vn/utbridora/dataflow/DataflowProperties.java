package vn.utbridora.dataflow;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "dataflow.runtime", ignoreUnknownFields = false)
public record DataflowProperties(String mode, Integer httpPort, String utbOrigin) {
    public DataflowProperties {
        new DataflowSettings(mode, httpPort, utbOrigin);
    }

    DataflowSettings settings() {
        return new DataflowSettings(mode, httpPort, utbOrigin);
    }
}
