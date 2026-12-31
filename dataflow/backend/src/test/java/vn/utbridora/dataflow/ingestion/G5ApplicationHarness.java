package vn.utbridora.dataflow.ingestion;

import org.springframework.context.annotation.AnnotationConfigApplicationContext;
import org.springframework.core.env.MapPropertySource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.JdbcTransactionManager;
import vn.utbridora.dataflow.security.*;
import javax.sql.DataSource;import java.time.Clock;import java.util.*;

/** Uses actual explicit application configuration without web server, migrations, jobs or native datasource. */
public final class G5ApplicationHarness implements AutoCloseable {
    private final AnnotationConfigApplicationContext context;
    public G5ApplicationHarness(DataSource source,Clock clock,Map<String,Object> properties){this(new JdbcTemplate(source),new JdbcTransactionManager(source),clock,properties);}
    public G5ApplicationHarness(JdbcTemplate jdbc,JdbcTransactionManager tx,Clock clock,Map<String,Object> properties){
        context=new AnnotationConfigApplicationContext();context.getEnvironment().getPropertySources().addFirst(new MapPropertySource("g4-final-explicit-test",new LinkedHashMap<>(properties)));
        context.registerBean(JdbcTemplate.class,()->jdbc);context.registerBean(JdbcTransactionManager.class,()->tx);context.registerBean(Clock.class,()->clock);context.register(IngestionConfiguration.class,G4AuthorityConfiguration.class,vn.utbridora.dataflow.confirmation.ConfirmationConfiguration.class);
        try{context.refresh();}catch(RuntimeException failure){context.close();throw failure;}
    }
    public <T>T bean(Class<T> type){return context.getBean(type);}
    public CurrentServiceGrants grants(){return bean(CurrentServiceGrants.class);}
    @Override public void close(){context.close();}
}
