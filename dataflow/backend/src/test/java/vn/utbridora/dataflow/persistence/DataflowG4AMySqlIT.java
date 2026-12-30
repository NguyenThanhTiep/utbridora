package vn.utbridora.dataflow.persistence;

import org.junit.jupiter.api.*;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.JdbcTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import vn.utbridora.dataflow.ingestion.*;
import vn.utbridora.dataflow.security.*;
import java.nio.file.*;
import java.time.*;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static vn.utbridora.dataflow.ingestion.IngestionContracts.*;

/** Opt-in only. A future separately authorized host preflight must provision a NEW verified instance, not retained G3. */
@EnabledIfEnvironmentVariable(named="DF_G4A_MYSQL_IT",matches="true")
class DataflowG4AMySqlIT {
    static javax.sql.DataSource runtime,setup;
    static G4AFix02SqlEvidence observer;
    static Path parent;
    final IngestionJson json=new IngestionJson();
    final UUID scope=UUID.randomUUID(),journal=UUID.randomUUID(),task=UUID.randomUUID(),subject=UUID.randomUUID();
    final UUID caseId=UUID.randomUUID(),term=UUID.randomUUID(),school=UUID.randomUUID(),enterprise=UUID.randomUUID(),owner=UUID.randomUUID();
    final Clock clock=Clock.systemUTC();
    JdbcTemplate jdbc,fixture;
    JdbcIngestionAuthority authority;
    RawPreparationService raw;
    IngestChunkService chunks;
    Path rawRoot;

    @BeforeAll static void requireFreshOwnedTarget() throws Exception {
        if("true".equals(System.getenv("DF_G4_FINAL_MYSQL_IT"))){G4FinalTestTarget.configureLegacy();return;}
        assertEquals("new-owned-g4a-only",required("DF_G4A_RESOURCE_APPROVED"));
        parent=Path.of(required("DF_G4A_NEW_RUN_ROOT")).toAbsolutePath().normalize();
        Path isolatedTarget=Path.of(System.getProperty("user.dir")).toAbsolutePath().normalize();
        while(isolatedTarget!=null&&!(isolatedTarget.getFileName()!=null&&isolatedTarget.getFileName().toString().equals("target")
                &&isolatedTarget.getParent()!=null&&isolatedTarget.getParent().getFileName().toString().equals("runtime")))isolatedTarget=isolatedTarget.getParent();
        assertNotNull(isolatedTarget,"G4A IT must run from a fresh isolated module snapshot");
        assertEquals(isolatedTarget,parent.getParent());
        assertTrue(parent.getFileName().toString().matches("g4a-fix03-[A-Za-z0-9-]+"));
        assertEquals(parent,parent.toRealPath());assertFalse(Files.isSymbolicLink(parent));
        Path proofFile=parent.resolve("ownership-public.json");assertEquals(proofFile,proofFile.toRealPath());assertFalse(Files.isSymbolicLink(proofFile));
        var proof=new IngestionJson().mapper.readTree(Files.readAllBytes(proofFile));
        assertEquals("FRESH_G4A_INSTANCE",proof.path("purpose").asString());
        assertEquals(parent.getFileName().toString(),proof.path("runId").asString());
        assertTrue(proof.path("containerId").asString().matches("[a-f0-9]{64}"));
        assertEquals("VALIDATED",required("DF_G4A_SCHEMA_MODE"));
        UUID server=UUID.fromString(required("DF_G4A_SERVER_UUID"));assertEquals(server.toString(),proof.path("serverUuid").asString());
        int port=Integer.parseInt(required("DF_G4A_PORT"));assertEquals(port,proof.path("hostPort").asInt());
        // Preserve the existing guarded target contract. No fallback endpoint, UUID, retained credential or migration.
        var target=new G4ATestTarget(parent,required("DF_G4A_HOST"),port,server,required("DF_G4A_MYSQL_IT"),G4ATestTarget::live);
        setup=target.source("df_migrator",required("DF_G4A_NEW_SETUP_PASSWORD"));
        runtime=target.source("df_app",required("DF_G4A_NEW_APP_PASSWORD"));
        var sql=new JdbcTemplate(setup);
        assertEquals(proof.path("expectedSourceConnections").asInt(-1),sql.queryForObject("SELECT COUNT(*) FROM source_connection",Integer.class));
        assertEquals(3,sql.queryForObject("SELECT COUNT(*) FROM flyway_schema_history WHERE success=1 AND version IN ('1','2','3')",Integer.class));
        observer=new G4AFix02SqlEvidence(target,parent,required("DF_G4A_NEW_OBSERVER_PASSWORD"));
    }
    @BeforeEach void fixture(TestInfo testInfo) throws Exception { fixtureFor(testInfo.getTestMethod().orElseThrow().getName()); }
    void fixtureFor(String method) throws Exception {
        fixtureFor(method,false);
    }
    void fixtureFor(String method,boolean bindJournalProject) throws Exception {
        jdbc=new JdbcTemplate(runtime);fixture=new JdbcTemplate(setup);
        observer.capture(method,"before-fixture",scope);
        rawRoot=Files.createTempDirectory(parent,"raw-new-");Files.writeString(rawRoot.resolve(".dataflow-owner"),owner.toString(),StandardOpenOption.CREATE_NEW);
        fixture.update("""
            INSERT INTO source_connection(id,scope_key,kind,subject_ref,case_ref,term_ref,school_ref,enterprise_ref,
              week_start,schema_version,candidate_version,mapping_version,link_version,coverage_version,rule_version)
            VALUES (?,?,'CASE_SCOPE',?,?,?,?,?,'2026-12-21','1',0,1,0,0,'r1')
            """,scope.toString(),scope.toString(),subject.toString(),caseId.toString(),term.toString(),school.toString(),enterprise.toString());
        for(var id:List.of(journal,task)){
            boolean csv=id.equals(journal);
            fixture.update("""
                INSERT INTO source_connection(id,scope_key,kind,parent_connection_id,subject_ref,case_ref,term_ref,
                  school_ref,enterprise_ref,week_start,schema_version,credential_ref,source_system,project_ref)
                VALUES (?,?,?,?,?,?,?,?,?,'2026-12-21','1','g4a-opaque',?,?)
                """,id.toString(),scope.toString(),csv?"JOURNAL":"TASK",scope.toString(),subject.toString(),caseId.toString(),term.toString(),school.toString(),enterprise.toString(),csv?null:"TASKSYS",csv&&!bindJournalProject?null:"ABC");
            fixture.update("""
                INSERT INTO source_identity(id,scope_key,connection_id,external_account_id,subject_ref,mapping_version,
                  state,verified_by,verified_at) VALUES (?,?,?,?,?,1,'ACTIVE','synthetic-g4a',UTC_TIMESTAMP(6))
                """,UUID.randomUUID().toString(),scope.toString(),id.toString(),csv?"AN01":"TASK-AN",subject.toString());
        }
        services(jdbc,clock);
        observer.capture(method,"before-method",scope);
    }
    @AfterEach void recordActualSql(TestInfo testInfo) throws Exception {
        if(observer!=null)observer.capture(testInfo.getTestMethod().orElseThrow().getName(),"after-method",scope);
    }
    void services(JdbcTemplate sql,Clock time) throws Exception {
        var credential=new ServiceSecurityProperties.Credential("g4a-key",true,time.instant().plus(Duration.ofDays(60)),"$2a$04$"+"a".repeat(53));
        var registry=new ServiceSecurityProperties(Duration.ofSeconds(30),Duration.ofSeconds(5),List.of(new ServiceSecurityProperties.Client("g4a-client",ServiceOperation.PrincipalKind.NIFI,true,Set.of(ServiceOperation.RAW_PREPARE,ServiceOperation.INGEST_CHUNK),Set.of(),Set.of(journal,task),List.of(credential))));
        authority=new JdbcIngestionAuthority(sql,registry,new OpaqueGrantBindings(List.of(new OpaqueGrantBindings.Binding("g4a-opaque","g4a-client","g4a-key",true))),time);
        var repo=new IngestionRepository(sql,json);var envelopes=new LexicalEnvelopeFactory();var validator=new ManifestValidator(json);var tx=new JdbcTransactionManager(runtime);
        raw=new RawPreparationService(repo,authority,new ImmutableRawStore(rawRoot,owner),new NativeLexicalParser(),envelopes,validator,json,time,tx);
        var links=new ExactWorkLinkService(sql,authority,tx);
        chunks=new IngestChunkService(repo,authority,raw,envelopes,validator,new CoreRowClassifier(json),json,time,tx,r->links.linkCurrent(r));
    }
    CurrentServiceGrants.VerifiedRequest request(UUID connection,ServiceOperation op){return new CurrentServiceGrants.VerifiedRequest("g4a-client","g4a-key",new ServiceOperation.Target(op,null),new CurrentServiceGrants.ConnectionScope(connection),UUID.randomUUID());}
    Prepared prepare(boolean csv,byte[] bytes){UUID c=csv?journal:task,g=UUID.randomUUID();var r=request(c,ServiceOperation.RAW_PREPARE);return raw.prepare(r,new Preparation(c,g,csv?"journal.csv":"tasks.json",csv?Format.CSV:Format.JSON,"1",LocalDate.parse("2026-12-21"),r.correlationId()),bytes);}
    byte[] bytes(String name)throws Exception{return getClass().getResourceAsStream("/g4a/"+name).readAllBytes();}
    byte[] payload(Prepared p){var body=json.mapper.valueToTree(p.envelopes());for(var row:body){var n=(tools.jackson.databind.node.ObjectNode)row.path("normalized");var f=row.path("fields");if(!f.path("title").isNull())n.put("title",f.path("title").asString().trim());if(!f.path("status").isNull())n.put("status",f.path("status").asString().toUpperCase(Locale.ROOT));}return json.bytes(body);}
    ChunkReceipt ingest(Prepared p){var first=p.envelopes().getFirst();return (ChunkReceipt)chunks.ingest(request(p.connectionId(),ServiceOperation.INGEST_CHUNK),new IngestChunkService.Dispatch(Mode.CHUNK,p.runId(),0,first.chunkKey()),payload(p));}
    Map<String,Integer> counts(){var result=new TreeMap<String,Integer>();for(String t:List.of("source_record","processing_result","ingest_receipt","audit_log"))result.put(t,jdbc.queryForObject("SELECT COUNT(*) FROM "+t+" WHERE scope_key=?",Integer.class,scope.toString()));return result;}
    @Test void goldenReceiptsOccurrencesAndResults()throws Exception{var a=ingest(prepare(true,bytes("journal.csv")));var b=ingest(prepare(false,bytes("tasks.json")));assertEquals(12,a.accepted()+b.accepted());assertEquals(6,a.accepted());assertEquals(2,a.duplicate());assertEquals(3,a.invalid());assertEquals(6,b.accepted());assertEquals(2,b.duplicate());assertEquals(1,b.invalid());assertInvalid(journal,9,"DF_DATE_INVALID");assertInvalid(journal,10,"DF_REQUIRED_VALUE");assertInvalid(task,9,"DF_UNKNOWN_IDENTITY");assertInvalid(journal,11,"DF_UNKNOWN_IDENTITY");assertEquals(4,a.duplicate()+b.duplicate());assertEquals(4,a.invalid()+b.invalid());assertEquals(20,jdbc.queryForObject("SELECT COUNT(*) FROM source_record WHERE scope_key=? AND record_kind='OCCURRENCE'",Integer.class,scope.toString()));assertEquals(4,counts().get("ingest_receipt"));assertEquals(4,jdbc.queryForObject("SELECT COUNT(*) FROM processing_result WHERE scope_key=? AND target_kind='INVALID_OCCURRENCE'",Integer.class,scope.toString()));}
    @Test void invalidRowsHaveSafeTypedErrors()throws Exception{ingest(prepare(true,bytes("journal.csv")));for(var text:jdbc.queryForList("SELECT CAST(field_errors AS CHAR) FROM processing_result WHERE scope_key=? AND primary_status='INVALID'",String.class,scope.toString())){assertFalse(text.contains("OTHER-STUDENT"));assertFalse(text.contains("Không thuộc"));var errors=json.mapper.readTree(text);for(var e:errors)assertEquals(Set.of("fieldPath","code","severity","rawValueRef"),e.propertyNames());}}
    @Test void sameAliasInAnotherConnectionCannotMatch()throws Exception{var input=new String(bytes("journal.csv"),java.nio.charset.StandardCharsets.UTF_8).replace("AN01","TASK-AN");var receipt=ingest(prepare(true,input.getBytes(java.nio.charset.StandardCharsets.UTF_8)));assertEquals(11,receipt.invalid());assertEquals(0,receipt.accepted());}
    @Test void retiredMappingIsNotSilentlyRestored()throws Exception{fixture.update("UPDATE source_identity SET state='RETIRED',retired_at=UTC_TIMESTAMP(6) WHERE scope_key=? AND connection_id=?",scope.toString(),journal.toString());var receipt=ingest(prepare(true,bytes("journal.csv")));assertEquals(11,receipt.invalid());}
    @Test void revokeDeniesBeforeCachedReceipt()throws Exception{var p=prepare(true,bytes("journal.csv"));ingest(p);fixture.update("UPDATE source_connection SET state='REVOKED' WHERE id=?",scope.toString());var before=counts();var durable=observer.vector(scope);var denial=assertThrows(IngestionFailure.class,()->ingest(p));assertEquals(404,denial.status());assertEquals("DF_PERMISSION_DENIED",denial.code());assertFalse(authority.permits(request(journal,ServiceOperation.INGEST_CHUNK)));assertEquals(before,counts());assertEquals(durable,observer.vector(scope));}
    @Test void replayAndExpiryDoNotRevalidateOrWrite()throws Exception{var p=prepare(true,bytes("journal.csv"));var first=ingest(p);var before=counts();var durable=observer.vector(scope);assertEquals(first,ingest(p));assertEquals(before,counts());assertEquals(durable,observer.vector(scope));var committed=jdbc.queryForObject("SELECT committed_at FROM ingest_receipt WHERE scope_key=? AND run_id=? AND receipt_kind='CHUNK'",java.time.LocalDateTime.class,scope.toString(),p.runId().toString());services(jdbc,Clock.fixed(committed.toInstant(ZoneOffset.UTC).plus(Duration.ofDays(14)),ZoneOffset.UTC));assertEquals("RECEIPT_EXPIRED",assertThrows(IngestionFailure.class,()->ingest(p)).reason());assertEquals(before,counts());assertEquals(durable,observer.vector(scope));}
    @Test void midAuditFaultRollsBackSqlEffect()throws Exception{var p=prepare(true,bytes("journal.csv"));var before=counts();var durable=observer.vector(scope);var faulty=new JdbcTemplate(runtime){@Override public int update(String sql,Object... args){if(sql.stripLeading().startsWith("INSERT INTO audit_log"))throw new org.springframework.dao.DataAccessResourceFailureException("synthetic-g4a-fault");return super.update(sql,args);}};services(faulty,clock);assertThrows(RuntimeException.class,()->ingest(p));assertEquals(before,counts());assertEquals(durable,observer.vector(scope));assertEquals(0,jdbc.queryForObject("SELECT terminal_count FROM ingestion_batch WHERE scope_key=? AND id=?",Integer.class,scope.toString(),p.runId().toString()));}
    @Test void manifestCheckRemainsReadOnly()throws Exception{var p=prepare(true,bytes("journal.csv"));var before=counts();var durable=observer.vector(scope);assertInstanceOf(ManifestAck.class,chunks.ingest(request(journal,ServiceOperation.INGEST_CHUNK),new IngestChunkService.Dispatch(Mode.MANIFEST_CHECK,p.runId(),null,p.runId()),json.bytes(p.envelopes())));assertEquals(before,counts());assertEquals(durable,observer.vector(scope));}
    @Test void approvedTaskUpdatedAtPersistsOutsideWeekReasonWithoutSelection()throws Exception{
        var source=(tools.jackson.databind.node.ObjectNode)json.mapper.readTree(bytes("tasks.json"));
        var record=(tools.jackson.databind.node.ObjectNode)source.path("records").get(0).deepCopy();
        record.put("updatedAt","2026-12-28T00:00:00+07:00");record.put("status","DONE");
        source.set("records",json.mapper.createArrayNode().add(record));var prepared=prepare(false,json.bytes(source));var receipt=ingest(prepared);assertEquals(1,receipt.accepted());assertEquals(0,receipt.invalid());
        var result=jdbc.queryForMap("SELECT primary_status,normalized_status,work_date,CAST(warning_codes AS CHAR) AS warnings FROM processing_result WHERE scope_key=?",scope.toString());
        assertEquals("UNMATCHED",result.get("primary_status"));assertEquals("DONE",result.get("normalized_status"));assertEquals("2026-12-28",result.get("work_date").toString());
        String warnings=result.get("warnings").toString();assertTrue(warnings.contains("DF-BR-009"));assertTrue(warnings.contains("EXCLUDED_WITH_REASON"));
        assertEquals(LocalDateTime.parse("2026-12-27T17:00:00"),jdbc.queryForObject("SELECT activity_at FROM processing_result WHERE scope_key=?",LocalDateTime.class,scope.toString()));
        assertEquals(0,jdbc.queryForObject("SELECT COUNT(*) FROM work_evidence WHERE scope_key=?",Integer.class,scope.toString()));
    }
    void assertInvalid(UUID connection,int ordinal,String code) {
        var error=jdbc.queryForObject("SELECT CAST(p.field_errors AS CHAR) FROM processing_result p JOIN source_record s ON s.id=p.occurrence_id AND s.scope_key=p.scope_key WHERE p.scope_key=? AND s.connection_id=? AND s.ordinal=? AND s.occurrence_state='INVALID'",String.class,scope.toString(),connection.toString(),ordinal);
        assertTrue(error.contains(code));assertFalse(error.contains("OTHER-STUDENT"));
    }
    static String required(String key){String value=System.getenv(key);if(value==null||value.isBlank())throw new IllegalStateException("Missing explicit G4A prerequisite");return value;}
}
