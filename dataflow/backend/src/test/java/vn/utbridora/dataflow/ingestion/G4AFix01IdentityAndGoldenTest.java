package vn.utbridora.dataflow.ingestion;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import ch.qos.logback.classic.Logger;
import ch.qos.logback.core.read.ListAppender;
import org.slf4j.LoggerFactory;
import java.nio.file.*;
import java.util.*;
import java.util.concurrent.atomic.AtomicReference;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;
import static vn.utbridora.dataflow.ingestion.IngestionContracts.*;

class G4AFix01IdentityAndGoldenTest {
    record Assessment(boolean valid,String identity,boolean weekDetermined,boolean inWeek,String reason,Object errors){}
    record Observation(String id,String source,String locator,int ordinal,Assessment currentScopedQueryModel,Assessment simulatedAttestation){}
    @Test void goldenCurrentCodeAndExplicitlySimulatedProviderStaySeparate()throws Exception{
        var f=new QualityServiceTest();var rows=new ArrayList<Observation>();int pass=0,invalid=0;
        try{
            TransactionSynchronizationManager.setActualTransactionActive(true);
            for(String name:List.of("journal.csv","tasks.json")){
                boolean csv=name.endsWith("csv");byte[] bytes=getClass().getResourceAsStream("/g4a/"+name).readAllBytes();String before=ImmutableRawStore.sha256(bytes);
                var file=f.parser.parse(bytes,csv?Format.CSV:Format.JSON);var c=QualityServiceTest.connection(csv?"JOURNAL":"TASK");var jdbc=mock(JdbcTemplate.class);
                when(jdbc.queryForList(anyString(),any(Object[].class))).thenAnswer(call->{
                    assertTrue(call.getArgument(0,String.class).contains("FOR SHARE"));
                    assertEquals(c.scopeId().toString(),call.getArgument(1));assertEquals(c.id().toString(),call.getArgument(2));
                    String alias=call.getArgument(3);return (csv?"AN01":"TASK-AN").equals(alias)?List.of(Map.of("subject_ref",c.subject().toString(),"mapping_version",1L)):List.of();
                });
                var service=new SourceIdentityService(jdbc);
                // This attestation is deliberately TEST-ONLY and derived from the synthetic O20 locator, never wired in production.
                String attestedWrong=csv?file.records().get(10).original().path("studentRef").asString():null;
                for(var record:file.records()){
                    var observed=new AtomicReference<SourceIdentityService.Outcome>();
                    SourceIdentityService.Lookup current=a->{var value=service.resolve(c,a);observed.set(value);return value;};
                    var actual=f.quality.validate(c,file,record,current);String identity=observed.get()==null?"NOT_QUERIED":observed.get().name();
                    var modeledIdentity=new AtomicReference<SourceIdentityService.Outcome>();
                    var model=f.quality.validate(c,file,record,a->{var value=Objects.equals(attestedWrong,a)?SourceIdentityService.Outcome.WRONG_SUBJECT:service.resolve(c,a);modeledIdentity.set(value);return value;});
                    int i=record.ordinal(),number=csv?(i<=6?i:i==7?13:i==8?15:i==9?17:i==10?18:20):(i<=6?i+6:i==7?14:i==8?16:19);
                    String id="O"+String.format("%02d",number);
                    rows.add(new Observation(id,csv?"A":"B",csv?"row "+(i+1)+" / ordinal "+i:record.locator().jsonPointer(),i,
                            assessment(actual,identity),assessment(model,modeledIdentity.get()==null?"NOT_QUERIED":modeledIdentity.get().name())));
                    if(actual.decision().valid())pass++;else invalid++;
                    if(number<=16){assertTrue(actual.decision().valid());assertTrue(actual.week().determined());assertTrue(actual.week().inWeek());assertTrue(actual.decision().warnings().isEmpty());}
                    if(number==17)assertTrue(f.json.write(actual.decision().errors()).contains("DF_DATE_INVALID"));
                    if(number==18)assertTrue(f.json.write(actual.decision().errors()).contains("DF_REQUIRED_VALUE"));
                    if(number==19||number==20)assertTrue(f.json.write(actual.decision().errors()).contains("DF_UNKNOWN_IDENTITY"));
                    if(number==20)assertTrue(f.json.write(model.decision().errors()).contains("DF_WRONG_SUBJECT"));
                    if(number==19)assertTrue(f.json.write(model.decision().errors()).contains("DF_UNKNOWN_IDENTITY"));
                }
                assertEquals(before,ImmutableRawStore.sha256(bytes));
            }
        }finally{TransactionSynchronizationManager.setActualTransactionActive(false);}
        assertEquals(16,pass);assertEquals(4,invalid);assertEquals(20,rows.size());
        String output=f.json.write(Map.of("scope","UNIT_REAL_SOURCE_IDENTITY_WITH_MOCK_JDBC_NOT_SQL; second column TEST_ONLY_ATTESTATION_NOT_PRODUCTION","rows",rows.stream().sorted(Comparator.comparing(Observation::id)).toList()));
        assertFalse(output.contains("OTHER-STUDENT"));assertFalse(output.contains("UNKNOWN-ACCOUNT"));
        Files.writeString(Path.of("target/g4a-fix01-golden-comparison.json"),output);
    }
    Assessment assessment(QualityService.Validation validation,String identity){return new Assessment(validation.decision().valid(),identity,validation.week().determined(),validation.week().inWeek(),validation.week().reason(),validation.decision().errors());}

    @ParameterizedTest @EnumSource(SourceIdentityService.Outcome.class)
    void fourIdentityOutcomesRedactDtoAndDoNotLogCanary(SourceIdentityService.Outcome outcome){
        var f=new QualityServiceTest();var row=f.task();row.put("assigneeAccountId","CANARY-ACCOUNT");row.put("title","CANARY-OTHER-PERSON-EMAIL-SECRET");var file=f.parsed(row);
        var logger=(Logger)LoggerFactory.getLogger(IngestionExceptionHandler.class);var appender=new ListAppender<ch.qos.logback.classic.spi.ILoggingEvent>();appender.start();logger.addAppender(appender);
        try{
            if(outcome==SourceIdentityService.Outcome.UNVERIFIABLE){var e=assertThrows(IngestionFailure.class,()->f.quality.validate(QualityServiceTest.connection("TASK"),file,file.records().getFirst(),a->outcome));assertEquals(503,e.status());assertFalse(e.toString().contains("CANARY"));}
            else{var result=f.quality.validate(QualityServiceTest.connection("TASK"),file,file.records().getFirst(),a->outcome);if(outcome==SourceIdentityService.Outcome.MATCH)assertTrue(result.decision().valid());else{assertFalse(result.decision().valid());assertFalse(f.json.write(result).contains("CANARY"));assertTrue(f.json.write(result.decision().errors()).contains(outcome==SourceIdentityService.Outcome.UNKNOWN?"DF_UNKNOWN_IDENTITY":"DF_WRONG_SUBJECT"));}}
            assertTrue(appender.list.stream().noneMatch(e->e.getFormattedMessage().contains("CANARY")));
        }finally{logger.detachAppender(appender);appender.stop();}
    }
    @Test void sameDisplayNameOrEmailAndAliasElsewhereCannotSupplySourceIdentity(){
        var c=QualityServiceTest.connection("TASK");var other=QualityServiceTest.connection("TASK");var jdbc=mock(JdbcTemplate.class);var service=new SourceIdentityService(jdbc);
        // Display name/email may be identical; neither is a query input or ownership proof.
        var displayA=Map.of("name","SAME-DISPLAY","email","SAME-EMAIL");var displayB=Map.copyOf(displayA);assertEquals(displayA,displayB);
        when(jdbc.queryForList(anyString(),any(Object[].class))).thenAnswer(call->call.getArgument(1).equals(other.scopeId().toString())&&call.getArgument(2).equals(other.id().toString())?List.of(Map.of("subject_ref",other.subject().toString(),"mapping_version",1L)):List.of());
        try{TransactionSynchronizationManager.setActualTransactionActive(true);assertEquals(SourceIdentityService.Outcome.UNKNOWN,service.resolve(c,"SAME-ALIAS"));assertEquals(SourceIdentityService.Outcome.MATCH,service.resolve(other,"SAME-ALIAS"));}finally{TransactionSynchronizationManager.setActualTransactionActive(false);}
    }
    @Test void authorityFailureAfterOneRowRequestsRollbackWithoutReturningReceipt()throws Exception{
        var f=new IngestionServiceFixture();byte[] bytes=f.csv(2);var m=f.manifest(2);var run=f.run(m,"PREPARED",0);var raw=f.retained(bytes);f.bind(run,raw);
        for(var row:f.parser.parse(bytes,Format.CSV).records()){
            var original=f.json.mapper.createObjectNode();original.set("native",row.original());original.set("csvCells",f.json.mapper.valueToTree(row.originalCells()));
            when(f.repository.occurrence(f.connection,run,row.ordinal())).thenReturn(new IngestionRepository.StoredOccurrence(UUID.randomUUID(),"PENDING",original));
        }
        when(f.repository.identity(any(),anyString())).thenReturn(SourceIdentityService.Outcome.MATCH,SourceIdentityService.Outcome.UNVERIFIABLE);
        when(f.repository.insertSourceVersion(any(),any(),any(),any())).thenReturn(UUID.randomUUID());
        var error=assertThrows(IngestionFailure.class,()->f.chunkService.ingest(f.request(vn.utbridora.dataflow.security.ServiceOperation.INGEST_CHUNK),new IngestChunkService.Dispatch(Mode.CHUNK,f.runId,0,m.chunks().getFirst().key()),f.normalized(f.projected(bytes,m))));
        assertEquals(503,error.status());verify(f.manager).rollback(any());verify(f.manager,never()).commit(any());
        verify(f.repository,times(1)).finalizeOccurrence(any(),any(),any(),any(),eq("VALID"));verify(f.repository,never()).commitChunk(any(),any(),any(),any(),anyInt(),anyInt(),anyInt());verify(f.repository,never()).audit(any(),any(),any(),any(),any(),any(),any());
        assertArrayEquals(bytes,Files.readAllBytes(f.root.resolve(raw.ref())));
    }
    @Test void changedWeekSemanticsNeverReuseV1Result()throws Exception{
        var f=new IngestionServiceFixture();byte[] bytes=f.csv(1);var m=f.manifest(1);var run=f.run(m,"PREPARED",0);f.bind(run,f.retained(bytes));UUID version=UUID.randomUUID();
        var row=f.parser.parse(bytes,Format.CSV).records().getFirst();var original=f.json.mapper.createObjectNode();original.set("native",row.original());original.set("csvCells",f.json.mapper.valueToTree(row.originalCells()));
        when(f.repository.occurrence(f.connection,run,1)).thenReturn(new IngestionRepository.StoredOccurrence(UUID.randomUUID(),"PENDING",original));when(f.repository.identity(any(),anyString())).thenReturn(SourceIdentityService.Outcome.MATCH);when(f.repository.sourceVersion(any(),any(),any(),any())).thenReturn(version);
        when(f.repository.resultExists(any(),any(),anyString())).thenAnswer(call->call.getArgument(2,String.class).endsWith(":g4a-v1"));
        f.chunkService.ingest(f.request(vn.utbridora.dataflow.security.ServiceOperation.INGEST_CHUNK),new IngestChunkService.Dispatch(Mode.CHUNK,f.runId,0,m.chunks().getFirst().key()),f.normalized(f.projected(bytes,m)));
        verify(f.repository).result(eq(f.connection),eq(version),any(),eq("nifi-v1:r1:m1:g4b-v3"),any(),any(),any(),any(),any(),any(),any());verify(f.repository,never()).insertSourceVersion(any(),any(),any(),any());verify(f.repository).finalizeOccurrence(eq(f.connection),eq(run),any(),eq(version),eq("DUPLICATE"));
    }
    @ParameterizedTest @CsvSource({"2026-12-22T10:00:00+07:00,true","2026-12-28T00:00:00+07:00,false"})
    void taskWeekReasonCrossesChunkAndActualRepositorySqlBinding(String updated,boolean inside)throws Exception{
        var f=new IngestionServiceFixture();var data=new G4AFix01WeekAndUnicodeTest();var row=data.f.task();row.put("updatedAt",updated);byte[] bytes=f.json.bytes(data.root(row));
        var c=new JdbcIngestionAuthority.Connection(f.scope,f.connectionId,f.connection.subject(),f.connection.caseId(),f.connection.termId(),f.connection.schoolId(),f.connection.enterpriseId(),f.connection.week(),"TASK","TASKSYS","ABC","1","r1",1);
        var manifest=f.manifest(1);var run=f.run(manifest,"PREPARED",0);String ref;try(var lease=f.store.lease(c.scopeId(),f.rawId)){lease.publish(bytes);ref=lease.reference();}
        when(f.authority.lockRoot(any(),anyBoolean())).thenReturn(c);when(f.repository.run(c,f.runId,true)).thenReturn(run);
        when(f.repository.raw(c,run)).thenReturn(new IngestionRepository.Raw(f.rawId,ImmutableRawStore.sha256(bytes),ref,"tasks.json",Format.JSON,"1",c.week()));
        var parsed=f.parser.parse(bytes,Format.JSON);var nativeRow=parsed.records().getFirst();var original=f.json.mapper.createObjectNode();original.set("native",nativeRow.original());original.set("csvCells",f.json.mapper.valueToTree(nativeRow.originalCells()));
        when(f.repository.occurrence(c,run,1)).thenReturn(new IngestionRepository.StoredOccurrence(UUID.randomUUID(),"PENDING",original));when(f.repository.identity(any(),anyString())).thenReturn(SourceIdentityService.Outcome.MATCH);UUID version=UUID.randomUUID();when(f.repository.insertSourceVersion(any(),any(),any(),any())).thenReturn(version);
        var chunk=manifest.chunks().getFirst();var expected=new ChunkReceipt(UUID.randomUUID(),"CHUNK",c.id(),run.id(),0,chunk.key(),"COMMITTED",1,1,0,0,"COMPLETE");when(f.repository.commitChunk(eq(c),eq(run),any(),any(),eq(1),eq(0),eq(0))).thenReturn(expected);
        var body=f.envelopes.create(c.id(),run.id(),ref,parsed,manifest);
        assertEquals(expected,f.chunkService.ingest(f.request(vn.utbridora.dataflow.security.ServiceOperation.INGEST_CHUNK),new IngestChunkService.Dispatch(Mode.CHUNK,run.id(),0,chunk.key()),f.normalized(body)));
        var calls=mockingDetails(f.repository).getInvocations().stream().filter(i->i.getMethod().getName().equals("result")).toList();assertEquals(1,calls.size());Object[] a=calls.getFirst().getArguments();
        var warnings=(tools.jackson.databind.JsonNode)a[10];assertEquals(inside?0:2,warnings.size());if(!inside){assertEquals("DF-BR-009",warnings.get(0).asString());assertEquals("EXCLUDED_WITH_REASON",warnings.get(1).asString());}
        var sql=mock(JdbcTemplate.class);var actualRepository=new IngestionRepository(sql,f.json);
        actualRepository.result(c,(UUID)a[1],(UUID)a[2],(String)a[3],(String)a[4],(String)a[5],(String)a[6],(java.time.LocalDate)a[7],(java.time.Instant)a[8],(tools.jackson.databind.JsonNode)a[9],warnings);
        var insert=mockingDetails(sql).getInvocations().stream().filter(i->i.getMethod().getName().equals("update")).findFirst().orElseThrow();Object[] values=(Object[])insert.getRawArguments()[1];
        assertEquals("SOURCE_VERSION",values[2]);assertEquals("UNMATCHED",values[11]);assertEquals(f.json.write(warnings),values[13]);assertEquals("nifi-v1:r1:m1:g4b-v3",values[5]);
        assertEquals(updated,parsed.records().getFirst().original().path("updatedAt").asString());verify(f.manager).commit(any());
    }
}
