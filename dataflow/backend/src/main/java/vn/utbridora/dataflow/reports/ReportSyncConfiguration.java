package vn.utbridora.dataflow.reports;

import java.time.Clock;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.config.BeanPostProcessor;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.JdbcTransactionManager;
import vn.utbridora.dataflow.ingestion.*;
import vn.utbridora.dataflow.security.*;

/** Feature-scoped extension; the frozen G4/G5 authority beans and policies are left intact. */
@Configuration(proxyBeanMethods=false)
@ConditionalOnProperty(name={"dataflow.reports.enabled","dataflow.g4-authority.enabled","dataflow.confirmation.enabled","dataflow.ingestion.enabled"},havingValue="true")
public class ReportSyncConfiguration {
    @Bean vn.utbridora.dataflow.confirmation.ConfirmationService.CommandReader reportSyncCommandReader(ReportSyncService service){return service::commands;}
    @Bean ReportSyncAuthority reportSyncAuthority(SignedAuthorityDocuments docs,JdbcTemplate jdbc,ServiceSecurityProperties registry,Clock clock){return new ReportSyncAuthority(docs,jdbc,registry,clock);}
    @Bean ReportSyncService reportSyncService(JdbcTemplate jdbc,JdbcTransactionManager manager,ReportSyncAuthority authority,CurrentServiceGrants grants,IngestionJson json,Clock clock){return new ReportSyncService(jdbc,manager,authority,grants,json,clock);}
    @Bean static BeanPostProcessor reportSyncGrantExtension(ObjectProvider<ReportSyncAuthority> authority) {
        return new BeanPostProcessor(){@Override public Object postProcessAfterInitialization(Object bean,String name){
            if(!name.equals("g4CurrentServiceGrants")||!(bean instanceof CurrentServiceGrants original))return bean;
            return (CurrentServiceGrants) request->{
                if(request!=null&&request.target()!=null&&request.target().operation()==ServiceOperation.REPORT_OBSERVATION){var provider=authority.getIfAvailable();return provider!=null&&provider.permits(request,false);}
                return original.permits(request);
            };
        }};
    }
}
