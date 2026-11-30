package vn.utbridora.auth.modules.cooperation.integration;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.context.annotation.*;
import vn.utbridora.auth.modules.cooperation.port.TaxAuthorityLookupPort;

@Configuration(proxyBeanMethods = false)
@EnableConfigurationProperties(TaxVerificationProperties.class)
public class TaxVerificationConfiguration {
    @Bean @ConditionalOnMissingBean(TaxAuthorityLookupPort.class)
    TaxAuthorityLookupPort taxAuthorityLookupPort(TaxVerificationProperties properties) {
        if (!properties.mode().equals("live")) return new MockTaxAuthorityAdapter();
        if (properties.live().configured()) return new LiveTaxAuthorityAdapter(properties);
        return code -> new TaxAuthorityLookupPort.Unavailable(code,"LIVE_NOT_CONFIGURED",properties.live().provider(),java.time.Instant.now());
    }
}
