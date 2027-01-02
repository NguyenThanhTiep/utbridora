package dev.g7;

import java.nio.file.*;
import java.time.*;
import java.util.*;
import org.springframework.boot.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.JdbcTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.JsonNode;
import vn.utbridora.dataflow.ingestion.*;
import vn.utbridora.dataflow.security.*;
import static vn.utbridora.dataflow.ingestion.IngestionContracts.*;

/** LOCAL_FIXTURE_BUILDER: real ingestion/quality/link services, not NiFi or HTTP ingestion proof. */
public final class G7DataflowSeed {
    private static String s(JsonNode value,String key) { return value.path(key).asString(); }
    public static void main(String[] args) throws Exception {
        OwnedDataSource.configureTls("dataflow");
        var json=new IngestionJson();
        var input=json.tree(Files.readAllBytes(Path.of("/run/g7/dataflow/seed-input.json")));
        if(!s(input,"ownerId").equals(System.getenv("G7_OWNER_ID")) || !s(input,"runId").equals(System.getenv("G7_RUN_ID")))
            throw new IllegalStateException("Seed ownership mismatch");
        var setupSource=new OwnedDataSource("dataflow","migrator");var setup=new JdbcTemplate(setupSource);
        if(setup.queryForObject("SELECT COUNT(*) FROM flyway_schema_history WHERE success=1",Integer.class)!=3)
            throw new IllegalStateException("Validated DataFlow lineage required");
        var tx=new TransactionTemplate(new JdbcTransactionManager(setupSource));
        for(var scope:input.path("scopes")) tx.executeWithoutResult(status->seedConnections(setup,scope));
        var app=new SpringApplication(G7DataflowMain.class);
        app.setWebApplicationType(WebApplicationType.NONE);
        app.setDefaultProperties(Map.of("spring.config.location","file:/run/g7/dataflow/application.properties"));
        app.addInitializers(context->context.getBeanFactory().registerSingleton("g7FixtureClock",Clock.systemUTC()));
        try(var context=app.run()) {
            var provisionSource=new OwnedDataSource("dataflow","provisioner");
            var provisioner=new CatalogProvisioningService(new JdbcTemplate(provisionSource),new JdbcTransactionManager(provisionSource),
                context.getBean(SignedAuthorityDocuments.class),new ProtectedOperatorDirectory(Path.of("/run/g7/dataflow/operators.properties"),
                new ProtectedAuthorityHighWater(Path.of("/g7/df-state"),json)),Clock.systemUTC(),Path.of("/g7/df-archive"),json);
            for(var value:input.path("scopes")) {
                var scope=new SignedAuthorityDocuments.Scope(UUID.fromString(s(value,"root")),UUID.fromString(s(value,"subject")),
                    UUID.fromString(s(value,"caseId")),UUID.fromString(s(value,"term")),UUID.fromString(s(value,"school")),UUID.fromString(s(value,"enterprise")),LocalDate.parse(s(value,"week")));
                long version=setup.queryForObject("SELECT version FROM source_connection WHERE id=?",Long.class,s(value,"root"));
                char[] password=Files.readString(Path.of("/run/g7/dataflow/operator-password")).toCharArray();
                var preview=provisioner.execute(UUID.fromString(s(value,"operator")),password,scope,false,version);
                var applied=provisioner.execute(UUID.fromString(s(value,"operator")),password,scope,true,version);
                Arrays.fill(password,'\0');
                System.out.println("G7_CATALOG scope="+s(value,"label")+" dryRunWorks="+preview.workCount()+" applied="+applied.applied()+" replay="+applied.replay());
                for(String kind:List.of("journal","task")) ingest(context,setup,json,value,kind);
                System.out.println("G7_DATAFLOW_INPUT scope="+s(value,"label")+" results="+setup.queryForObject("SELECT COUNT(*) FROM processing_result WHERE scope_key=?",Long.class,s(value,"root"))
                    +" links="+setup.queryForObject("SELECT COUNT(*) FROM work_evidence WHERE scope_key=? AND link_state='ACTIVE'",Long.class,s(value,"root")));
                if(setup.queryForObject("SELECT COUNT(*) FROM confirmed_weekly_snapshot WHERE scope_key=?",Long.class,s(value,"root"))!=0
                    || setup.queryForObject("SELECT COUNT(*) FROM report_sync WHERE scope_key=?",Long.class,s(value,"root"))!=0)
                    System.out.println("G7 existing outputs retained; no output creation performed by input builder");
            }
        }
    }
    private static void seedConnections(JdbcTemplate jdbc,JsonNode p) {
        String root=s(p,"root");
        if(jdbc.queryForObject("SELECT COUNT(*) FROM source_connection WHERE id=?",Integer.class,root)>0) {
            if(jdbc.queryForObject("SELECT COUNT(*) FROM source_connection WHERE scope_key=? AND subject_ref=? AND case_ref=?",Integer.class,
                    root,s(p,"subject"),s(p,"caseId"))!=3) throw new IllegalStateException("Existing input binding mismatch");
            return;
        }
        jdbc.update("INSERT INTO source_connection(id,scope_key,kind,subject_ref,case_ref,term_ref,school_ref,enterprise_ref,week_start,schema_version,candidate_version,mapping_version,link_version,coverage_version,rule_version) VALUES (?,?,'CASE_SCOPE',?,?,?,?,?,?,'1',0,1,0,0,'dq-v1+projection-v1')",
            root,root,s(p,"subject"),s(p,"caseId"),s(p,"term"),s(p,"school"),s(p,"enterprise"),s(p,"week"));
        for(String kind:List.of("journal","task")) {
            boolean csv=kind.equals("journal");
            jdbc.update("INSERT INTO source_connection(id,scope_key,kind,parent_connection_id,subject_ref,case_ref,term_ref,school_ref,enterprise_ref,week_start,schema_version,credential_ref,source_system,project_ref) VALUES (?,?,?,?,?,?,?,?,?,?,'1','g7-builder-opaque',?,?)",
                s(p,kind),root,csv?"JOURNAL":"TASK",root,s(p,"subject"),s(p,"caseId"),s(p,"term"),s(p,"school"),s(p,"enterprise"),s(p,"week"),csv?null:"TASKSYS",csv?null:"ABC");
            jdbc.update("INSERT INTO source_identity(id,scope_key,connection_id,external_account_id,subject_ref,mapping_version,state,verified_by,verified_at) VALUES (?,?,?,?,?,1,'ACTIVE','G7_LOCAL_FIXTURE_BUILDER',UTC_TIMESTAMP(6))",
                UUID.randomUUID().toString(),root,s(p,kind),csv?"AN01":"TASK-AN",s(p,"subject"));
        }
    }
    private static CurrentServiceGrants.VerifiedRequest request(UUID connection,ServiceOperation operation) {
        return new CurrentServiceGrants.VerifiedRequest("g7-local-builder","g7-builder-key",new ServiceOperation.Target(operation,null),
            new CurrentServiceGrants.ConnectionScope(connection),UUID.randomUUID());
    }
    private static void ingest(org.springframework.context.ConfigurableApplicationContext context,JdbcTemplate jdbc,IngestionJson json,JsonNode scope,String kind) throws Exception {
        String connection=s(scope,kind);
        var existing=jdbc.queryForList("SELECT state FROM ingestion_batch WHERE connection_id=?",String.class,connection);
        if(!existing.isEmpty()) {
            if(existing.size()!=1 || !existing.getFirst().equals("COMPLETE")) throw new IllegalStateException("Partial existing ingestion requires checkpoint reconciliation");
            System.out.println("G7 ingestion input preserved for "+s(scope,"label")+"/"+kind);return;
        }
        boolean csv=kind.equals("journal");
        var raw=context.getBean(RawPreparationService.class);var chunks=context.getBean(IngestChunkService.class);
        UUID id=UUID.fromString(connection);var request=request(id,ServiceOperation.RAW_PREPARE);
        String name=csv?"journal.csv":"tasks.json";
        byte[] bytes=Files.readAllBytes(Path.of("/run/g7/dataflow/inputs").resolve(s(scope,"label")).resolve(name));
        var prepared=raw.prepare(request,new Preparation(id,UUID.randomUUID(),name,csv?Format.CSV:Format.JSON,"1",LocalDate.parse(s(scope,"week")),request.correlationId()),bytes);
        if(prepared.envelopes().isEmpty()) return;
        var body=json.mapper.valueToTree(prepared.envelopes());
        for(var row:body) {
            var normalized=(tools.jackson.databind.node.ObjectNode)row.path("normalized");var fields=row.path("fields");
            if(!fields.path("title").isNull()) normalized.put("title",fields.path("title").asString().trim());
            if(!fields.path("status").isNull()) normalized.put("status",fields.path("status").asString().toUpperCase(Locale.ROOT));
        }
        chunks.ingest(request(id,ServiceOperation.INGEST_CHUNK),new IngestChunkService.Dispatch(Mode.CHUNK,prepared.runId(),0,prepared.envelopes().getFirst().chunkKey()),json.bytes(body));
    }
}
