package dev.g7;

import java.nio.file.*;
import java.time.*;
import java.util.*;
import org.springframework.boot.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.JdbcTransactionManager;
import vn.utbridora.dataflow.ingestion.*;

/** One owned ROOT, existing CatalogProvisioningService, no fixture seed or custom SQL writer. */
public final class G7LeaseCatalog {
    public static void main(String[] args) throws Exception {
        OwnedDataSource.configureTls("dataflow");
        var json=new IngestionJson();var plan=json.tree(Files.readAllBytes(Path.of("/run/g7/dataflow/renewal.json")));
        if(!plan.path("ownerId").asString().equals(System.getenv("G7_OWNER_ID"))||!plan.path("runId").asString().equals(System.getenv("G7_RUN_ID")))
            throw new IllegalStateException("Owned renewal required");
        var scope=SignedAuthorityDocuments.parseScope(plan.path("scope"));
        var provisionSource=new OwnedDataSource("dataflow","provisioner");var jdbc=new JdbcTemplate(provisionSource);
        long rootVersion=jdbc.queryForObject("SELECT version FROM source_connection WHERE id=? AND scope_key=? AND kind='CASE_SCOPE' AND state='ACTIVE'",Long.class,scope.root().toString(),scope.root().toString());
        if(args[0].equals("inspect")) {
            System.out.println("G7_CATALOG_RESULT="+json.mapper.writeValueAsString(Map.of("rootVersion",rootVersion,"writes",0)));return;
        }
        if(!args[0].equals("apply"))throw new IllegalStateException("Explicit catalog apply required");
        long expected=plan.path("expectedRootVersion").asLong();
        var app=new SpringApplication(G7DataflowMain.class);app.setWebApplicationType(WebApplicationType.NONE);
        app.setDefaultProperties(Map.of("spring.config.location","file:/run/g7/dataflow/application.properties"));
        app.addInitializers(context->context.getBeanFactory().registerSingleton("g7LeaseClock",Clock.systemUTC()));
        try(var context=app.run()) {
            var highWater=new ProtectedAuthorityHighWater(Path.of("/g7/df-state"),json);
            var operators=new ProtectedOperatorDirectory(Path.of("/run/g7/dataflow/operators.properties"),highWater);
            var provisioner=new CatalogProvisioningService(jdbc,new JdbcTransactionManager(provisionSource),context.getBean(SignedAuthorityDocuments.class),operators,Clock.systemUTC(),Path.of("/g7/df-archive"),json);
            char[] password=Files.readString(Path.of("/run/g7/dataflow/operator-password")).toCharArray();
            try {
                UUID operator=UUID.fromString(plan.path("operatorId").asString());
                var dry=provisioner.execute(operator,password,scope,false,expected);
                var result=provisioner.execute(operator,password,scope,true,expected);
                if(!result.applied()&&!result.replay())throw new IllegalStateException("Catalog generation not applied or reconciled");
                System.out.println("G7_CATALOG_RESULT="+json.mapper.writeValueAsString(Map.of("rootVersionBefore",rootVersion,"rootVersionAfter",result.rootVersion(),"catalogVersion",result.catalogVersion(),"workCount",result.workCount(),"applied",result.applied(),"replay",result.replay())));
            } finally {Arrays.fill(password,'\0');}
        }
    }
}
