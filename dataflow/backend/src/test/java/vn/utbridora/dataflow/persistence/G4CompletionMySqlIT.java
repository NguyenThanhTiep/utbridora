package vn.utbridora.dataflow.persistence;

import org.junit.jupiter.api.*;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.JdbcTransactionManager;
import vn.utbridora.dataflow.ingestion.*;
import vn.utbridora.dataflow.security.*;
import java.nio.file.*;
import java.time.*;
import java.util.*;
import java.util.concurrent.*;
import static org.junit.jupiter.api.Assertions.*;

/** Additional G4 cases, separate from the nine original methods. Gateway grant is explicitly TEST-ONLY. */
@EnabledIfEnvironmentVariable(named="DF_G4A_MYSQL_IT",matches="true")
class G4CompletionMySqlIT {
    DataflowG4AMySqlIT f;
    @BeforeAll static void owned()throws Exception{
        if("true".equals(System.getenv("DF_G4_FINAL_MYSQL_IT"))){G4FinalTestTarget.configureLegacy();return;}
        var root=Path.of(System.getenv("DF_G4A_NEW_RUN_ROOT"));var t=new G4ATestTarget(root,"127.0.0.1",13328,UUID.fromString(System.getenv("DF_G4A_SERVER_UUID")),"true",G4ATestTarget::live);
        DataflowG4AMySqlIT.parent=root;DataflowG4AMySqlIT.setup=t.source("df_migrator",System.getenv("DF_G4A_NEW_SETUP_PASSWORD"));DataflowG4AMySqlIT.runtime=t.source("df_app",System.getenv("DF_G4A_NEW_APP_PASSWORD"));
        assertEquals(Integer.parseInt(System.getenv("DF_G4A_EXPECTED_SOURCE_CONNECTIONS")),new JdbcTemplate(DataflowG4AMySqlIT.setup).queryForObject("SELECT COUNT(*) FROM source_connection",Integer.class));
        DataflowG4AMySqlIT.observer=new G4AFix02SqlEvidence(t,root,System.getenv("DF_G4A_NEW_OBSERVER_PASSWORD"));
    }
    @BeforeEach void fixture(TestInfo info)throws Exception{f=new DataflowG4AMySqlIT();String method=info.getTestMethod().orElseThrow().getName();f.fixtureFor(method,!method.equals("unboundJournalCannotInheritTaskProject"));}
    @AfterEach void actual(TestInfo info)throws Exception{DataflowG4AMySqlIT.observer.capture(info.getTestMethod().orElseThrow().getName(),"after-method",f.scope);}
    ExactWorkLinkService linker(JdbcTemplate jdbc){return new ExactWorkLinkService(jdbc,f.authority,new JdbcTransactionManager(DataflowG4AMySqlIT.runtime));}
    void golden()throws Exception{f.ingest(f.prepare(true,f.bytes("journal.csv")));f.ingest(f.prepare(false,f.bytes("tasks.json")));}
    void catalog(){for(int n=42;n<=47;n++)f.fixture.update("INSERT INTO work_item(id,scope_key,scope_connection_id,work_ref,week_start,title,selected_status,decision_version,resolution_state,selected) VALUES (?,?,?,?,'2026-12-21',?,'OPEN',0,'NONE',0)",UUID.randomUUID().toString(),f.scope.toString(),f.scope.toString(),"UTH-"+n,"Canonical candidate "+n);}
    long count(String table){return f.jdbc.queryForObject("SELECT COUNT(*) FROM "+table+" WHERE scope_key=?",Long.class,f.scope.toString());}
    CurrentServiceGrants.VerifiedRequest gateway(UUID subject){return new CurrentServiceGrants.VerifiedRequest("test-gateway","test-key",new ServiceOperation.Target(ServiceOperation.WORK_PREVIEW,null),new CurrentServiceGrants.GatewayScope(subject,f.caseId,f.term,f.school,f.enterprise,Instant.now(),LocalDate.parse("2026-12-21")),UUID.randomUUID());}
    G4CoverageReadService reader(CurrentServiceGrants grants){return new G4CoverageReadService(f.jdbc,grants,new JdbcTransactionManager(DataflowG4AMySqlIT.runtime));}
    byte[] task(String title,String revision)throws Exception{var root=(tools.jackson.databind.node.ObjectNode)f.json.mapper.readTree(f.bytes("tasks.json"));var row=(tools.jackson.databind.node.ObjectNode)root.path("records").get(0).deepCopy();row.put("title",title);row.put("sourceRevision",revision);root.set("records",f.json.mapper.createArrayNode().add(row));return f.json.bytes(root);}

    @Test void sqlUnicodeBoundaryPreservesCodePointsAndNativeLocator()throws Exception{
        String title="a".repeat(199)+"🚀";var p=f.prepare(false,task(title,"1"));f.ingest(p);
        assertEquals(200,f.jdbc.queryForObject("SELECT CHAR_LENGTH(title) FROM processing_result WHERE scope_key=?",Integer.class,f.scope.toString()));
        assertEquals(title,f.jdbc.queryForObject("SELECT title FROM processing_result WHERE scope_key=?",String.class,f.scope.toString()));
        assertEquals("/records/0",f.jdbc.queryForObject("SELECT json_pointer FROM source_record WHERE scope_key=? AND record_kind='OCCURRENCE'",String.class,f.scope.toString()));
        var bad=f.ingest(f.prepare(false,task(title+"x","2")));assertEquals(1,bad.invalid());assertEquals(1,count("processing_result")-1);
    }
    @Test void canonicalEquivalentRawCreatesDistinctOccurrencesButOneVersion()throws Exception{
        f.ingest(f.prepare(false,task("  e\u0301\r\nA  B  ","1")));f.ingest(f.prepare(false,task("é\nA  B","1")));
        assertEquals(1,f.jdbc.queryForObject("SELECT COUNT(*) FROM source_record WHERE scope_key=? AND record_kind='SOURCE_VERSION'",Integer.class,f.scope.toString()));
        assertEquals(2,f.jdbc.queryForObject("SELECT COUNT(*) FROM source_record WHERE scope_key=? AND record_kind='OCCURRENCE'",Integer.class,f.scope.toString()));
        assertEquals(1,count("processing_result"));
    }
    @Test void mappingEpochCreatesNewResultWithoutChangingSourceHistory()throws Exception{
        var bytes=task("Same","1");f.ingest(f.prepare(false,bytes));
        f.fixture.update("UPDATE source_connection SET mapping_version=mapping_version+1,version=version+1,updated_at=UTC_TIMESTAMP(6) WHERE id=?",f.scope.toString());
        f.ingest(f.prepare(false,bytes));assertEquals(2,count("processing_result"));
        assertEquals(1,f.jdbc.queryForObject("SELECT COUNT(*) FROM source_record WHERE scope_key=? AND record_kind='SOURCE_VERSION'",Integer.class,f.scope.toString()));
    }
    @Test void exactCatalogLinksGoldenWithoutDecisionsAndReplayWritesNothing()throws Exception{
        golden();catalog();var service=linker(f.jdbc);assertEquals(12,service.linkCurrent(f.request(f.journal,ServiceOperation.INGEST_CHUNK)));
        assertEquals(6,count("work_item"));assertEquals(12,count("work_evidence"));
        assertEquals(2,f.jdbc.queryForObject("SELECT COUNT(*) FROM work_evidence WHERE scope_key=? AND JSON_CONTAINS(conflict_codes,JSON_QUOTE('STATUS_CONFLICT'))",Integer.class,f.scope.toString()));
        assertEquals(1,f.jdbc.queryForObject("SELECT COUNT(DISTINCT conflict_group_key) FROM work_evidence WHERE scope_key=? AND resolution_state='UNRESOLVED'",Integer.class,f.scope.toString()));
        assertEquals(0,f.jdbc.queryForObject("SELECT COUNT(*) FROM work_evidence WHERE scope_key=? AND (selected=1 OR decision_version<>0)",Integer.class,f.scope.toString()));
        var before=DataflowG4AMySqlIT.observer.vector(f.scope);assertEquals(0,service.linkCurrent(f.request(f.journal,ServiceOperation.INGEST_CHUNK)));assertEquals(before,DataflowG4AMySqlIT.observer.vector(f.scope));
        assertEquals(0,count("confirmed_weekly_snapshot"));
    }
    @Test void unknownCanonicalReferenceRemainsUnmatched()throws Exception{golden();assertEquals(0,linker(f.jdbc).linkCurrent(f.request(f.journal,ServiceOperation.INGEST_CHUNK)));assertEquals(0,count("work_evidence"));assertEquals(0,count("work_item"));}
    @Test void linkAuditFaultRollsBackAllLinksAndCounters()throws Exception{
        golden();catalog();var before=DataflowG4AMySqlIT.observer.vector(f.scope);
        var fault=new JdbcTemplate(DataflowG4AMySqlIT.runtime){@Override public int update(String sql,Object... args){if(sql.stripLeading().startsWith("INSERT INTO audit_log"))throw new org.springframework.dao.DataAccessResourceFailureException("owned-link-fault");return super.update(sql,args);}};
        assertThrows(RuntimeException.class,()->linker(fault).linkCurrent(f.request(f.journal,ServiceOperation.INGEST_CHUNK)));assertEquals(before,DataflowG4AMySqlIT.observer.vector(f.scope));
    }
    @Test void concurrentExactLinkingHasOneEffectSet()throws Exception{
        golden();catalog();var pool=Executors.newFixedThreadPool(2);try{var a=pool.submit(()->linker(f.jdbc).linkCurrent(f.request(f.journal,ServiceOperation.INGEST_CHUNK)));var b=pool.submit(()->linker(f.jdbc).linkCurrent(f.request(f.journal,ServiceOperation.INGEST_CHUNK)));assertEquals(12,a.get(60,TimeUnit.SECONDS)+b.get(60,TimeUnit.SECONDS));assertEquals(12,count("work_evidence"));}finally{pool.shutdown();assertTrue(pool.awaitTermination(15,TimeUnit.SECONDS));}
    }
    @Test void sameRevisionChangedPayloadKeepsVariantAndFlags()throws Exception{
        f.ingest(f.prepare(false,task("Original","1")));catalog();linker(f.jdbc).linkCurrent(f.request(f.task,ServiceOperation.INGEST_CHUNK));
        f.ingest(f.prepare(false,task("Different","1")));linker(f.jdbc).linkCurrent(f.request(f.task,ServiceOperation.INGEST_CHUNK));
        assertEquals(2,f.jdbc.queryForObject("SELECT COUNT(*) FROM source_record WHERE scope_key=? AND record_kind='SOURCE_VERSION'",Integer.class,f.scope.toString()));
        assertEquals(2,f.jdbc.queryForObject("SELECT COUNT(*) FROM work_evidence WHERE scope_key=? AND JSON_CONTAINS(conflict_codes,JSON_QUOTE('CONTENT_VARIANT'))",Integer.class,f.scope.toString()));
    }
    @Test void sourceCoverageIsReadOnlyAndHasThreeIndependentNullableTimestamps()throws Exception{
        golden();catalog();linker(f.jdbc).linkCurrent(f.request(f.task,ServiceOperation.INGEST_CHUNK));var before=DataflowG4AMySqlIT.observer.vector(f.scope);
        var model=reader(r->true).read(gateway(f.subject));assertTrue(model.sourcesComplete());assertEquals(12,model.results().size());assertEquals(12,model.links().size());assertNotNull(model.lastReceivedAt());assertNotNull(model.lastSuccessfulProcessingAt());assertNull(model.lastFeedbackSynchronizationAt());assertEquals(before,DataflowG4AMySqlIT.observer.vector(f.scope));
        Files.write(DataflowG4AMySqlIT.parent.resolve("g4-sql-projection-"+f.scope+".json"),f.json.bytes(model),StandardOpenOption.CREATE_NEW);
    }
    @Test void missingAndNewPartialSourceBlockWhileOldCompleteRemainsVisible()throws Exception{
        f.ingest(f.prepare(true,f.bytes("journal.csv")));var first=reader(r->true).read(gateway(f.subject));assertFalse(first.sourcesComplete());assertEquals("MISSING",first.sources().get("TASK").coverage());
        f.prepare(true,f.bytes("journal.csv"));var stale=reader(r->true).read(gateway(f.subject));assertEquals("STALE",stale.sources().get("JOURNAL").coverage());assertFalse(stale.sourcesComplete());
    }
    @Test void lateOldCompletionDoesNotRegressActiveGeneration()throws Exception{
        var old=f.prepare(true,f.bytes("journal.csv"));var newest=f.prepare(true,f.bytes("journal.csv"));f.ingest(newest);f.ingest(old);
        assertEquals(2L,reader(r->true).read(gateway(f.subject)).sources().get("JOURNAL").activeGeneration());
    }
    @Test void currentGrantAndWrongSubjectHideProjectionBeforeDataEscapes()throws Exception{
        golden();var before=DataflowG4AMySqlIT.observer.vector(f.scope);assertEquals(404,assertThrows(IngestionFailure.class,()->reader(r->false).read(gateway(f.subject))).status());assertEquals(404,assertThrows(IngestionFailure.class,()->reader(r->true).read(gateway(UUID.randomUUID()))).status());assertEquals(before,DataflowG4AMySqlIT.observer.vector(f.scope));
    }
    @Test void processingEpochDriftDoesNotAdvertiseCurrentCoverage()throws Exception{
        var bytes=task("Stable","1");f.ingest(f.prepare(false,bytes));
        f.fixture.update("UPDATE source_connection SET mapping_version=mapping_version+1,version=version+1,updated_at=UTC_TIMESTAMP(6) WHERE id=?",f.scope.toString());
        assertFalse(reader(r->true).read(gateway(f.subject)).sources().get("TASK").businessComplete());
        f.ingest(f.prepare(false,bytes));assertTrue(reader(r->true).read(gateway(f.subject)).sources().get("TASK").businessComplete());
        f.fixture.update("UPDATE source_connection SET rule_version='r2',version=version+1,updated_at=UTC_TIMESTAMP(6) WHERE id=?",f.scope.toString());
        assertFalse(reader(r->true).read(gateway(f.subject)).sources().get("TASK").businessComplete());f.ingest(f.prepare(false,bytes));assertTrue(reader(r->true).read(gateway(f.subject)).sources().get("TASK").businessComplete());
    }
    IngestionContracts.ChunkReceipt chunk(IngestionContracts.Prepared p,int seq,byte[] body){var first=p.envelopes().stream().filter(e->e.chunkSeq()==seq).findFirst().orElseThrow();return (IngestionContracts.ChunkReceipt)f.chunks.ingest(f.request(f.task,ServiceOperation.INGEST_CHUNK),new IngestChunkService.Dispatch(IngestionContracts.Mode.CHUNK,p.runId(),seq,first.chunkKey()),body);}
    byte[] body(IngestionContracts.Prepared p,int seq){var all=f.json.mapper.readTree(f.payload(p));var out=f.json.mapper.createArrayNode();for(var row:all)if(row.path("chunkSeq").asInt()==seq)out.add(row);return f.json.bytes(out);}
    @Test void completeTwentyOneRowsAndConcurrentLastChunkReplayHaveNoSecondEffect()throws Exception{
        var source=(tools.jackson.databind.node.ObjectNode)f.json.mapper.readTree(task("Row","1"));var row=source.path("records").get(0);var records=f.json.mapper.createArrayNode();for(int i=0;i<21;i++){var copy=(tools.jackson.databind.node.ObjectNode)row.deepCopy();copy.put("taskKey","ITEM-"+i);copy.put("workRef","WORK-"+i);records.add(copy);}source.set("records",records);
        var p=f.prepare(false,f.json.bytes(source));var first=chunk(p,0,body(p,0));assertEquals("PARTIAL",first.runState());var bytes=body(p,1);var last=chunk(p,1,bytes);assertEquals("COMPLETE",last.runState());var before=DataflowG4AMySqlIT.observer.vector(f.scope);
        var pool=Executors.newFixedThreadPool(2);try{var a=pool.submit(()->chunk(p,1,bytes));var b=pool.submit(()->chunk(p,1,bytes));assertEquals(last,a.get(60,TimeUnit.SECONDS));assertEquals(last,b.get(60,TimeUnit.SECONDS));}finally{pool.shutdown();assertTrue(pool.awaitTermination(15,TimeUnit.SECONDS));}
        assertEquals(before,DataflowG4AMySqlIT.observer.vector(f.scope));assertEquals(3,count("ingest_receipt"));assertEquals(21,f.jdbc.queryForObject("SELECT terminal_count FROM ingestion_batch WHERE scope_key=?",Integer.class,f.scope.toString()));
    }
    @Test void changedChunkPayloadCannotReuseCommittedReceipt()throws Exception{
        var p=f.prepare(false,task("Original","1"));f.ingest(p);var before=DataflowG4AMySqlIT.observer.vector(f.scope);var changed=f.json.mapper.readTree(f.payload(p));((tools.jackson.databind.node.ObjectNode)changed.get(0).path("normalized")).put("title","different");
        var error=assertThrows(IngestionFailure.class,()->chunk(p,0,f.json.bytes(changed)));assertEquals(409,error.status());assertEquals("DF_IDEMPOTENCY_CONFLICT",error.code());assertEquals(before,DataflowG4AMySqlIT.observer.vector(f.scope));
    }
    @Test void unboundJournalCannotInheritTaskProject()throws Exception{
        golden();catalog();assertEquals(6,linker(f.jdbc).linkCurrent(f.request(f.task,ServiceOperation.INGEST_CHUNK)));
        assertEquals(6,count("work_evidence"));
    }
    @Test void newerRevisionDoesNotConflictWithHistoricalStatus()throws Exception{
        f.ingest(f.prepare(false,task("Work","1")));catalog();linker(f.jdbc).linkCurrent(f.request(f.task,ServiceOperation.INGEST_CHUNK));
        var changed=(tools.jackson.databind.node.ObjectNode)f.json.mapper.readTree(task("Work","2"));((tools.jackson.databind.node.ObjectNode)changed.path("records").get(0)).put("status","DONE");
        f.ingest(f.prepare(false,f.json.bytes(changed)));assertEquals(2,count("work_evidence"));
        assertEquals(0,f.jdbc.queryForObject("SELECT COUNT(*) FROM work_evidence WHERE scope_key=? AND JSON_CONTAINS(conflict_codes,JSON_QUOTE('STATUS_CONFLICT'))",Integer.class,f.scope.toString()));
        assertEquals(1,reader(r->true).read(gateway(f.subject)).results().size());
    }
    @Test void revokedChildIsAbsentFromCurrentProjection()throws Exception{
        golden();f.fixture.update("UPDATE source_connection SET state='REVOKED',version=version+1,updated_at=UTC_TIMESTAMP(6) WHERE id=?",f.task.toString());
        var result=reader(r->true).read(gateway(f.subject));assertEquals("MISSING",result.sources().get("TASK").coverage());
        assertEquals(6,result.results().size());assertEquals(11,result.occurrences().size());assertFalse(result.sourcesComplete());
    }
    @Test void unavailableRawBlocksCoverageWithoutInventingFailedRun()throws Exception{
        golden();f.fixture.update("UPDATE source_record SET availability='MISSING_CONTENT',version=version+1,updated_at=UTC_TIMESTAMP(6) WHERE scope_key=? AND connection_id=? AND record_kind='RAW_FILE'",f.scope.toString(),f.journal.toString());
        var before=DataflowG4AMySqlIT.observer.vector(f.scope);var result=reader(r->true).read(gateway(f.subject));
        assertFalse(result.sourcesComplete());assertTrue(result.sources().get("JOURNAL").warnings().contains("MISSING_CONTENT"));
        assertEquals(2,f.jdbc.queryForObject("SELECT COUNT(*) FROM ingestion_batch WHERE scope_key=? AND state='COMPLETE'",Integer.class,f.scope.toString()));assertEquals(4,count("ingest_receipt"));assertEquals(before,DataflowG4AMySqlIT.observer.vector(f.scope));
    }
    @Test void connectionOutsideCurrentGrantCannotLinkOrDisclose()throws Exception{
        golden();catalog();var before=DataflowG4AMySqlIT.observer.vector(f.scope);
        var denied=assertThrows(IngestionFailure.class,()->linker(f.jdbc).linkCurrent(f.request(UUID.randomUUID(),ServiceOperation.INGEST_CHUNK)));
        assertEquals(403,denied.status());assertEquals("DF_PERMISSION_DENIED",denied.code());assertEquals(before,DataflowG4AMySqlIT.observer.vector(f.scope));
    }
    @Test void differentExplicitProjectCannotLinkEqualWorkRef()throws Exception{
        f.fixture.update("UPDATE source_connection SET project_ref='OTHER',version=version+1,updated_at=UTC_TIMESTAMP(6) WHERE id=?",f.journal.toString());
        golden();catalog();assertEquals(6,linker(f.jdbc).linkCurrent(f.request(f.task,ServiceOperation.INGEST_CHUNK)));assertEquals(6,count("work_evidence"));
    }
}
