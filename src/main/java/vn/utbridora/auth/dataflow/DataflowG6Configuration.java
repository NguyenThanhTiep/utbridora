package vn.utbridora.auth.dataflow;

import java.net.http.HttpClient;
import java.nio.file.*;
import java.security.*;
import java.security.spec.PKCS8EncodedKeySpec;
import java.time.*;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.PlatformTransactionManager;
import vn.utbridora.auth.modules.internship.application.WeeklyReportService;
import vn.utbridora.auth.modules.internship.infrastructure.*;
import vn.utbridora.auth.operations.OperationLedger;

@Configuration(proxyBeanMethods=false)
@ConditionalOnProperty(name={"app.dataflow.g6.enabled","app.dataflow.g5.enabled","app.t3.week3.http.enabled"},havingValue="true")
public class DataflowG6Configuration {
    @Bean DataflowG6Boundary dataflowG6Boundary(DataflowScopeAdapter scopes,DataflowG5GatewayConfiguration.Settings settings,@Qualifier("week3Clock") Clock clock)throws Exception {
        Path file=settings.privateKeyFile();if(!Files.isRegularFile(file,LinkOption.NOFOLLOW_LINKS)||!file.equals(file.toRealPath())||Files.size(file)>1024)throw new IllegalArgumentException("Protected G6 signing material required");
        var key=KeyFactory.getInstance("Ed25519").generatePrivate(new PKCS8EncodedKeySpec(Files.readAllBytes(file)));return new DataflowG6Boundary(scopes,settings,key,clock);
    }
    @Bean DataflowG6HttpPort dataflowG6HttpPort(DataflowG5GatewayConfiguration.Settings settings)throws Exception {
        Path file=settings.credentialFile();if(!Files.isRegularFile(file,LinkOption.NOFOLLOW_LINKS)||!file.equals(file.toRealPath())||Files.size(file)>4096)throw new IllegalArgumentException("Protected G6 service credential required");
        String token=Files.readString(file).strip();if(token.length()<16||token.contains("\n")||token.contains("\r"))throw new IllegalArgumentException("Invalid G6 service credential");
        return new DataflowG6HttpPort(settings.backend(),token,HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(3)).followRedirects(HttpClient.Redirect.NEVER).build());
    }
    @Bean ReportHandoffFacade reportHandoffFacade(WeeklyReportUnitOfWork work,WeeklyReportService reports,WeeklyReportCommands commands,OperationLedger ledger,@Qualifier("week3Clock") Clock clock){return new ReportHandoffFacade(work,reports,commands,ledger,clock);}
    @Bean ReportHandoffRecovery reportHandoffRecovery(JdbcTemplate jdbc,PlatformTransactionManager manager,@Qualifier("week3Clock") Clock clock){return new ReportHandoffRecovery(jdbc,manager,clock);}
    @Bean DataflowG6GatewayService dataflowG6GatewayService(DataflowG6Boundary boundary,DataflowG5GatewayBoundary snapshots,DataflowG4NativeBoundary reads,DataflowG6HttpPort port,ReportHandoffFacade writer,ReportHandoffRecovery recovery,WeeklyReportService reports,@Qualifier("week3Clock") Clock clock){return new DataflowG6GatewayService(boundary,snapshots,reads,port,writer,recovery,reports,clock);}
}
