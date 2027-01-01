package vn.utbridora.dataflow.confirmation;
import org.springframework.context.annotation.*;import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;import org.springframework.jdbc.core.JdbcTemplate;import org.springframework.jdbc.support.JdbcTransactionManager;import vn.utbridora.dataflow.ingestion.*;import vn.utbridora.dataflow.security.*;import java.time.Clock;
@Configuration(proxyBeanMethods=false) @ConditionalOnProperty(name={"dataflow.confirmation.enabled","dataflow.g4-authority.enabled","dataflow.ingestion.enabled"},havingValue="true")
public class ConfirmationConfiguration {
 @Bean ConfirmationAuthority confirmationAuthority(SignedAuthorityDocuments docs,JdbcTemplate jdbc,ServiceSecurityProperties registry,Clock clock){return new ConfirmationAuthority(docs,jdbc,registry,clock);}
 @Bean ConfirmationService confirmationService(JdbcTemplate jdbc,CurrentServiceGrants grants,JdbcTransactionManager manager,IngestionJson json,Clock clock,CatalogProvisioningService catalog,org.springframework.beans.factory.ObjectProvider<ConfirmationService.CommandReader> commands){return new ConfirmationService(jdbc,grants,manager,json,clock,catalog,commands.getIfAvailable());}
}
