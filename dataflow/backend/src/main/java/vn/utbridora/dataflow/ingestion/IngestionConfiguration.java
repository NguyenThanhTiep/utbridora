package vn.utbridora.dataflow.ingestion;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.JdbcTransactionManager;
import vn.utbridora.dataflow.security.ServiceSecurityProperties;

import java.io.IOException;
import java.nio.file.Path;
import java.time.Clock;
import java.util.UUID;

@Configuration(proxyBeanMethods = false)
@ConditionalOnProperty(prefix = "dataflow.ingestion", name = "enabled", havingValue = "true")
@EnableConfigurationProperties({IngestionConfiguration.Settings.class, OpaqueGrantBindings.class, ServiceSecurityProperties.class})
class IngestionConfiguration {
    @ConfigurationProperties(prefix = "dataflow.ingestion", ignoreUnknownFields = false)
    record Settings(boolean enabled, Path rawRoot, UUID storageOwner) {
        public Settings {
            if (enabled && (rawRoot == null || !rawRoot.isAbsolute() || storageOwner == null)) {
                throw new IllegalArgumentException("Explicit owned ingestion raw storage is required");
            }
        }
    }
    @Bean IngestionJson ingestionJson() { return new IngestionJson(); }
    @Bean IngestionAdmission ingestionAdmission() { return new IngestionAdmission(); }
    @Bean NativeLexicalParser nativeLexicalParser() { return new NativeLexicalParser(); }
    @Bean LexicalEnvelopeFactory lexicalEnvelopeFactory() { return new LexicalEnvelopeFactory(); }
    @Bean ManifestValidator manifestValidator(IngestionJson json) { return new ManifestValidator(json); }
    @Bean CoreRowClassifier coreRowClassifier(IngestionJson json) { return new CoreRowClassifier(json); }
    @Bean ImmutableRawStore immutableRawStore(Settings settings) throws IOException {
        return new ImmutableRawStore(settings.rawRoot(), settings.storageOwner());
    }
    @Bean JdbcIngestionAuthority ingestionAuthority(JdbcTemplate jdbc, ServiceSecurityProperties clients,
                                                   OpaqueGrantBindings bindings, Clock clock,org.springframework.beans.factory.ObjectProvider<SignedSourceOwnership> ownership) {
        var provider=ownership.getIfAvailable();return provider==null?new JdbcIngestionAuthority(jdbc,clients,bindings,clock):new JdbcIngestionAuthority(jdbc,clients,bindings,clock,provider::requireAccess);
    }
    @Bean IngestionRepository ingestionRepository(JdbcTemplate jdbc, IngestionJson json,org.springframework.beans.factory.ObjectProvider<SourceIdentityService> identities) {var provider=identities.getIfAvailable();return provider==null?new IngestionRepository(jdbc,json):new IngestionRepository(jdbc,json,provider);}
    @Bean ExactWorkLinkService exactWorkLinkService(JdbcTemplate jdbc,JdbcIngestionAuthority authority,JdbcTransactionManager manager,org.springframework.beans.factory.ObjectProvider<CatalogProvisioningService> catalog){var service=catalog.getIfAvailable();return service==null?new ExactWorkLinkService(jdbc,authority,manager):new ExactWorkLinkService(jdbc,authority,manager,service::permitsLinks);}
    @Bean RawPreparationService rawPreparationService(IngestionRepository repository, JdbcIngestionAuthority authority,
            ImmutableRawStore store, NativeLexicalParser parser, LexicalEnvelopeFactory envelopes, ManifestValidator validator,
            IngestionJson json, Clock clock, JdbcTransactionManager manager) {
        return new RawPreparationService(repository, authority, store, parser, envelopes, validator, json, clock, manager);
    }
    @Bean IngestChunkService ingestChunkService(IngestionRepository repository, JdbcIngestionAuthority authority,
            RawPreparationService raw, LexicalEnvelopeFactory envelopes, ManifestValidator validator, CoreRowClassifier classifier,
            IngestionJson json, Clock clock, JdbcTransactionManager manager,ExactWorkLinkService links) {
        return new IngestChunkService(repository, authority, raw, envelopes, validator, classifier, json, clock, manager,request -> links.linkCurrent(request));
    }
}
