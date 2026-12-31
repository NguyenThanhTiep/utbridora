package vn.utbridora.dataflow.persistence;
import vn.utbridora.dataflow.ingestion.*;import vn.utbridora.dataflow.security.*;import org.springframework.jdbc.core.JdbcTemplate;import org.springframework.jdbc.support.JdbcTransactionManager;import java.nio.file.*;import java.time.*;import java.util.*;import static vn.utbridora.dataflow.ingestion.IngestionContracts.*;
public final class G5Scenario {
 static javax.sql.DataSource runtime,setup,observer;static Path parent;
 public static void configure()throws Exception{var t=vn.utbridora.dataflow.persistence.G5TestTargets.environment(G5TestTarget.Role.DATAFLOW);parent=t.root;runtime=t.source("df_app",System.getenv("DF_G5_DATAFLOW_APP_PASSWORD"));setup=t.source("df_migrator",System.getenv("DF_G5_DATAFLOW_MIGRATOR_PASSWORD"));observer=t.source("df_g5_observer",System.getenv("DF_G5_DATAFLOW_OBSERVER_PASSWORD"));}
 public G5Scenario(String name)throws Exception{fixtureFor(name,false);}
     final IngestionJson json=new IngestionJson();
    final UUID scope=UUID.randomUUID(),journal=UUID.randomUUID(),task=UUID.randomUUID(),subject=UUID.randomUUID();
    final UUID caseId=UUID.randomUUID(),term=UUID.randomUUID(),school=UUID.randomUUID(),enterprise=UUID.randomUUID(),owner=UUID.randomUUID();
    final Clock clock=Clock.systemUTC();
    JdbcTemplate jdbc,fixture;
    JdbcIngestionAuthority authority;
    RawPreparationService raw;
    IngestChunkService chunks;
    Path rawRoot;

    void fixtureFor(String method,boolean bindJournalProject) throws Exception {
        jdbc=new JdbcTemplate(runtime);fixture=new JdbcTemplate(setup);
        
        rawRoot=Files.createTempDirectory(parent,"raw-new-");Files.writeString(rawRoot.resolve(".dataflow-owner"),owner.toString(),StandardOpenOption.CREATE_NEW);
        fixture.update("""
            INSERT INTO source_connection(id,scope_key,kind,subject_ref,case_ref,term_ref,school_ref,enterprise_ref,
              week_start,schema_version,candidate_version,mapping_version,link_version,coverage_version,rule_version)
            VALUES (?,?,'CASE_SCOPE',?,?,?,?,?,'2026-12-21','1',0,1,0,0,'dq-v1+projection-v1')
            """,scope.toString(),scope.toString(),subject.toString(),caseId.toString(),term.toString(),school.toString(),enterprise.toString());
        for(var id:List.of(journal,task)){
            boolean csv=id.equals(journal);
            fixture.update("""
                INSERT INTO source_connection(id,scope_key,kind,parent_connection_id,subject_ref,case_ref,term_ref,
                  school_ref,enterprise_ref,week_start,schema_version,credential_ref,source_system,project_ref)
                VALUES (?,?,?,?,?,?,?,?,?,'2026-12-21','1','g5-opaque',?,?)
                """,id.toString(),scope.toString(),csv?"JOURNAL":"TASK",scope.toString(),subject.toString(),caseId.toString(),term.toString(),school.toString(),enterprise.toString(),csv?null:"TASKSYS",csv&&!bindJournalProject?null:"ABC");
            fixture.update("""
                INSERT INTO source_identity(id,scope_key,connection_id,external_account_id,subject_ref,mapping_version,
                  state,verified_by,verified_at) VALUES (?,?,?,?,?,1,'ACTIVE','synthetic-g4a',UTC_TIMESTAMP(6))
                """,UUID.randomUUID().toString(),scope.toString(),id.toString(),csv?"AN01":"TASK-AN",subject.toString());
        }
        services(jdbc,clock);
        
    }
    void services(JdbcTemplate sql,Clock time) throws Exception {
        var credential=new ServiceSecurityProperties.Credential("g5-key",true,time.instant().plus(Duration.ofDays(60)),"$2a$04$"+"a".repeat(53));
        var registry=new ServiceSecurityProperties(Duration.ofSeconds(30),Duration.ofSeconds(5),List.of(new ServiceSecurityProperties.Client("g5-client",ServiceOperation.PrincipalKind.NIFI,true,Set.of(ServiceOperation.RAW_PREPARE,ServiceOperation.INGEST_CHUNK),Set.of(),Set.of(journal,task),List.of(credential))));
        authority=new JdbcIngestionAuthority(sql,registry,new OpaqueGrantBindings(List.of(new OpaqueGrantBindings.Binding("g5-opaque","g5-client","g5-key",true))),time);
        var repo=new IngestionRepository(sql,json);var envelopes=new LexicalEnvelopeFactory();var validator=new ManifestValidator(json);var tx=new JdbcTransactionManager(runtime);
        raw=new RawPreparationService(repo,authority,new ImmutableRawStore(rawRoot,owner),new NativeLexicalParser(),envelopes,validator,json,time,tx);
        var links=new ExactWorkLinkService(sql,authority,tx);
        chunks=new IngestChunkService(repo,authority,raw,envelopes,validator,new CoreRowClassifier(json),json,time,tx,r->links.linkCurrent(r));
    }
    CurrentServiceGrants.VerifiedRequest request(UUID connection,ServiceOperation op){return new CurrentServiceGrants.VerifiedRequest("g5-client","g5-key",new ServiceOperation.Target(op,null),new CurrentServiceGrants.ConnectionScope(connection),UUID.randomUUID());}
    Prepared prepare(boolean csv,byte[] bytes){UUID c=csv?journal:task,g=UUID.randomUUID();var r=request(c,ServiceOperation.RAW_PREPARE);return raw.prepare(r,new Preparation(c,g,csv?"journal.csv":"tasks.json",csv?Format.CSV:Format.JSON,"1",LocalDate.parse("2026-12-21"),r.correlationId()),bytes);}
    byte[] bytes(String name)throws Exception{return getClass().getResourceAsStream("/g4a/"+name).readAllBytes();}
    byte[] payload(Prepared p){var body=json.mapper.valueToTree(p.envelopes());for(var row:body){var n=(tools.jackson.databind.node.ObjectNode)row.path("normalized");var f=row.path("fields");if(!f.path("title").isNull())n.put("title",f.path("title").asString().trim());if(!f.path("status").isNull())n.put("status",f.path("status").asString().toUpperCase(Locale.ROOT));}return json.bytes(body);}
    ChunkReceipt ingest(Prepared p){var first=p.envelopes().getFirst();return (ChunkReceipt)chunks.ingest(request(p.connectionId(),ServiceOperation.INGEST_CHUNK),new IngestChunkService.Dispatch(Mode.CHUNK,p.runId(),0,first.chunkKey()),payload(p));}
    Map<String,Integer> counts(){var result=new TreeMap<String,Integer>();for(String t:List.of("source_record","processing_result","ingest_receipt","audit_log"))result.put(t,jdbc.queryForObject("SELECT COUNT(*) FROM "+t+" WHERE scope_key=?",Integer.class,scope.toString()));return result;}

 public SignedAuthorityDocuments.Scope scope(){return new SignedAuthorityDocuments.Scope(scope,subject,caseId,term,school,enterprise,LocalDate.parse("2026-12-21"));}
 public UUID journal(){return journal;}public UUID task(){return task;}public UUID owner(){return owner;}public Path raw(){return rawRoot;}public Clock clock(){return clock;}public JdbcTemplate setup(){return fixture;}public JdbcTemplate app(){return jdbc;}public static javax.sql.DataSource runtimeSource(){return runtime;}public static javax.sql.DataSource observerSource(){return observer;}
 public void useApplication(G5ApplicationHarness a){authority=a.bean(JdbcIngestionAuthority.class);raw=a.bean(RawPreparationService.class);chunks=a.bean(IngestChunkService.class);}
 public Prepared prepare(boolean a)throws Exception{return prepare(a,bytes(a?"journal.csv":"tasks.json"));}
 public List<ChunkReceipt> golden()throws Exception{return List.of(ingest(prepare(true)),ingest(prepare(false)));}
 public Prepared prepareBytes(boolean a,byte[] b){return prepare(a,b);}public ChunkReceipt ingestPrepared(Prepared p){return ingest(p);}public byte[] resource(String n)throws Exception{return bytes(n);}
 public CurrentServiceGrants.VerifiedRequest nifi(UUID c,ServiceOperation o){return request(c,o);}
}
