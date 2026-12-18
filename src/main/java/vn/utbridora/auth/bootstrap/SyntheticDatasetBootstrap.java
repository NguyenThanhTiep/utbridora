package vn.utbridora.auth.bootstrap;

import javax.sql.DataSource;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.*;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.support.TransactionTemplate;

@Configuration(proxyBeanMethods=false)
@Profile("local")
@ConditionalOnProperty(name="app.demo.dataset.enabled",havingValue="true")
public class SyntheticDatasetBootstrap {
    @Bean @Order(40)
    CommandLineRunner seedSyntheticDataset(JdbcTemplate jdbc,TransactionTemplate tx,DataSource ds,PasswordEncoder encoder,
        @Value("${DEMO_PASSWORD:}") String password,@Value("${DATASET_EMAIL_MODE:test}") String mode,@Value("${DATASET_GMAIL_BASE:}") String gmail){
        return args->{
            var result=new SyntheticDatasetImporter(jdbc,tx,ds,encoder).load(password,new SyntheticDatasetImporter.EmailBinding(mode,gmail));
            LoggerFactory.getLogger(getClass()).info("Synthetic dataset {}: accounts={}, rows={}; legal entities remain unverified",result.status(),result.accounts(),result.rows());
        };
    }
}
