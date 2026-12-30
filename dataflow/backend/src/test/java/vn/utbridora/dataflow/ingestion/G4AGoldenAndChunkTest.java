package vn.utbridora.dataflow.ingestion;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import tools.jackson.databind.JsonNode;
import java.nio.file.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;
import static vn.utbridora.dataflow.ingestion.IngestionContracts.*;

/** Executes the real parser/validator/chunk loop with a simulated repository and TX. Never SQL proof. */
class G4AGoldenAndChunkTest {
    record Observation(String id,String locator,boolean valid,String errors) {}
    @Test void goldenTwentyRowsRetainLocatorsAndExposeTheUnprovenO20Code() throws Exception {
        var json=new IngestionJson();var parser=new NativeLexicalParser();var quality=new QualityService(json);
        var observations=new ArrayList<Observation>();int pass=0,invalid=0;
        for(String name:List.of("journal.csv","tasks.json")){
            byte[] bytes=getClass().getResourceAsStream("/g4a/"+name).readAllBytes();boolean csv=name.endsWith("csv");
            var file=parser.parse(bytes,csv?Format.CSV:Format.JSON);var connection=QualityServiceTest.connection(csv?"JOURNAL":"TASK");
            for(var row:file.records()){
                var result=quality.validate(connection,file,row,a->Set.of("AN01","TASK-AN").contains(a)?SourceIdentityService.Outcome.MATCH:SourceIdentityService.Outcome.UNKNOWN);
                int i=row.ordinal();int number=csv?(i<=6?i:i==7?13:i==8?15:i==9?17:i==10?18:20):(i<=6?i+6:i==7?14:i==8?16:19);
                String id="O"+String.format("%02d",number),errors=json.write(result.decision().errors());
                if(result.decision().valid())pass++;else invalid++;
                observations.add(new Observation(id,csv?"row "+(i+1)+" / ordinal "+i:row.locator().jsonPointer(),result.decision().valid(),errors));
                if(number<=16)assertTrue(result.decision().valid(),id);
                if(number==17)assertTrue(errors.contains("DF_DATE_INVALID"));
                if(number==18)assertTrue(errors.contains("DF_REQUIRED_VALUE"));
                if(number==19||number==20){assertTrue(errors.contains("DF_UNKNOWN_IDENTITY"));assertFalse(errors.contains(number==19?"UNKNOWN-ACCOUNT":"OTHER-STUDENT"));}
            }
        }
        assertEquals(16,pass);assertEquals(4,invalid);assertEquals(20,observations.size());
        Path out=Path.of("target/g4a-golden-quality.json");Files.createDirectories(out.getParent());Files.writeString(out,json.write(observations.stream().sorted(Comparator.comparing(Observation::id)).toList()));
    }
    @ParameterizedTest @ValueSource(strings={"journal.csv","tasks.json"})
    void actualChunkLoopKeepsTwelveNewFourDuplicateFourInvalidAcrossBothSources(String name) throws Exception {
        var f=new IngestionServiceFixture();boolean csv=name.endsWith("csv");byte[] bytes=getClass().getResourceAsStream("/g4a/"+name).readAllBytes();
        var c=new JdbcIngestionAuthority.Connection(f.scope,f.connectionId,f.connection.subject(),f.connection.caseId(),f.connection.termId(),f.connection.schoolId(),f.connection.enterpriseId(),f.connection.week(),csv?"JOURNAL":"TASK","TASKSYS","ABC","1","r1",1);
        when(f.authority.lockRoot(any(),anyBoolean())).thenReturn(c);
        var file=f.parser.parse(bytes,csv?Format.CSV:Format.JSON);var manifest=f.manifest(file.records().size());var run=f.run(manifest,"PREPARED",0);var rawId=manifest.rawFileId();String ref;
        try(var lease=f.store.lease(c.scopeId(),rawId)){lease.publish(bytes);ref=lease.reference();}
        var raw=new IngestionRepository.Raw(rawId,ImmutableRawStore.sha256(bytes),ref,name,csv?Format.CSV:Format.JSON,"1",c.week());
        when(f.repository.run(c,f.runId,true)).thenReturn(run);when(f.repository.raw(c,run)).thenReturn(raw);
        when(f.repository.identity(eq(c),anyString())).thenAnswer(call->Set.of("AN01","TASK-AN").contains(call.getArgument(1,String.class))?SourceIdentityService.Outcome.MATCH:SourceIdentityService.Outcome.UNKNOWN);
        var versions=new HashMap<String,UUID>();
        var storedResults=new HashSet<String>();
        when(f.repository.sourceVersion(eq(c),anyString(),anyString(),anyString())).thenAnswer(call->versions.get(call.getArgument(1)+":"+call.getArgument(2)+":"+call.getArgument(3)));
        when(f.repository.insertSourceVersion(eq(c),anyString(),anyString(),anyString())).thenAnswer(call->{UUID id=UUID.randomUUID();versions.put(call.getArgument(1)+":"+call.getArgument(2)+":"+call.getArgument(3),id);return id;});
        when(f.repository.resultExists(eq(c),any(),anyString())).thenAnswer(call->storedResults.contains(call.getArgument(1)+":"+call.getArgument(2)));
        doAnswer(call->{if(call.getArgument(1)!=null)storedResults.add(call.getArgument(1)+":"+call.getArgument(3));return null;})
                .when(f.repository).result(any(),any(),any(),anyString(),any(),any(),any(),any(),any(),any(),any());
        var occurrenceOrdinals=new HashMap<UUID,Integer>();
        for(var row:file.records()){
            var original=f.json.mapper.createObjectNode();original.set("native",row.original());original.set("csvCells",f.json.mapper.valueToTree(row.originalCells()));
            UUID occurrenceId=UUID.randomUUID();occurrenceOrdinals.put(occurrenceId,row.ordinal());
            when(f.repository.occurrence(c,run,row.ordinal())).thenReturn(new IngestionRepository.StoredOccurrence(occurrenceId,"PENDING",original));
        }
        when(f.repository.commitChunk(eq(c),eq(run),any(),anyString(),anyInt(),anyInt(),anyInt())).thenAnswer(call->new ChunkReceipt(UUID.randomUUID(),"CHUNK",c.id(),run.id(),0,manifest.chunks().getFirst().key(),"COMMITTED",file.records().size(),call.getArgument(4),call.getArgument(5),call.getArgument(6),"COMPLETE"));
        var body=f.envelopes.create(c.id(),run.id(),ref,file,manifest);var chunk=manifest.chunks().getFirst();
        var receipt=(ChunkReceipt)f.chunkService.ingest(f.request(vn.utbridora.dataflow.security.ServiceOperation.INGEST_CHUNK),new IngestChunkService.Dispatch(Mode.CHUNK,run.id(),0,chunk.key()),f.normalized(body));
        assertEquals(6,receipt.accepted());assertEquals(2,receipt.duplicate());assertEquals(csv?3:1,receipt.invalid());
        assertEquals(6,versions.size());assertEquals(6,storedResults.size());
        verify(f.repository,times(csv?9:7)).result(eq(c),any(),any(),contains(":m1:g4b-v3"),any(),any(),any(),any(),any(),any(),any());
        verify(f.repository,times(file.records().size())).finalizeOccurrence(eq(c),eq(run),any(),any(),anyString());
        verify(f.repository).audit(eq(c),any(),any(),eq(run.id()),eq("VALIDATION_COMPLETED"),eq("CHUNK_0"),any());
        verify(f.manager).commit(any());
        Files.writeString(Path.of("target/g4a-ingest-"+(csv?"A":"B")+".json"),f.json.write(receipt));
        var terminals=mockingDetails(f.repository).getInvocations().stream().filter(i->i.getMethod().getName().equals("finalizeOccurrence"))
                .map(i->Map.of("ordinal",occurrenceOrdinals.get(i.getArgument(2,IngestionRepository.StoredOccurrence.class).id()),"classification",i.getArgument(4,String.class),"sourceVersionPresent",i.getArgument(3)!=null)).toList();
        assertEquals(file.records().size(),terminals.size());
        Files.writeString(Path.of("target/g4a-ingest-"+(csv?"A":"B")+"-occurrences.json"),f.json.write(terminals));
    }
    @Test void missingAuthorityRollsBackWithoutReceiptOrInvalidIdentityFabrication() throws Exception {
        var f=new IngestionServiceFixture();var bytes=f.csv(1);var m=f.manifest(1);var run=f.run(m,"PREPARED",0);f.bind(run,f.retained(bytes));
        var row=f.parser.parse(bytes,Format.CSV).records().getFirst();var original=f.json.mapper.createObjectNode();original.set("native",row.original());original.set("csvCells",f.json.mapper.valueToTree(row.originalCells()));
        when(f.repository.occurrence(f.connection,run,1)).thenReturn(new IngestionRepository.StoredOccurrence(UUID.randomUUID(),"PENDING",original));
        when(f.repository.identity(any(),anyString())).thenReturn(SourceIdentityService.Outcome.UNVERIFIABLE);
        assertEquals(503,assertThrows(IngestionFailure.class,()->f.chunkService.ingest(f.request(vn.utbridora.dataflow.security.ServiceOperation.INGEST_CHUNK),new IngestChunkService.Dispatch(Mode.CHUNK,f.runId,0,m.chunks().getFirst().key()),f.normalized(f.projected(bytes,m)))).status());
        verify(f.manager).rollback(any());f.assertNoEffects();verify(f.repository,never()).insertSourceVersion(any(),any(),any(),any());
    }
    @ParameterizedTest @ValueSource(strings={"INGEST_CHUNK_COMMITTED","VALIDATION_COMPLETED","SCOPE_VALIDATION_FAILED"})
    void eachAuditFaultRequestsRollbackAfterEffectAndKeepsRaw(String event) throws Exception {
        var f=new IngestionServiceFixture();byte[] bytes=f.csv(1);var m=f.manifest(1);var run=f.run(m,"PREPARED",0);var raw=f.retained(bytes);f.bind(run,raw);
        var row=f.parser.parse(bytes,Format.CSV).records().getFirst();var original=f.json.mapper.createObjectNode();original.set("native",row.original());original.set("csvCells",f.json.mapper.valueToTree(row.originalCells()));
        when(f.repository.occurrence(f.connection,run,1)).thenReturn(new IngestionRepository.StoredOccurrence(UUID.randomUUID(),"PENDING",original));
        when(f.repository.identity(any(),anyString())).thenReturn(SourceIdentityService.Outcome.WRONG_SUBJECT);
        doThrow(new IllegalStateException("synthetic-audit-fault")).when(f.repository).audit(any(),any(),any(),any(),eq(event),any(),any());
        assertThrows(IllegalStateException.class,()->f.chunkService.ingest(f.request(vn.utbridora.dataflow.security.ServiceOperation.INGEST_CHUNK),new IngestChunkService.Dispatch(Mode.CHUNK,f.runId,0,m.chunks().getFirst().key()),f.normalized(f.projected(bytes,m))));
        verify(f.repository).commitChunk(any(),any(),any(),any(),eq(0),eq(0),eq(1));verify(f.manager).rollback(any());verify(f.manager,never()).commit(any());
        assertArrayEquals(bytes,Files.readAllBytes(f.root.resolve(raw.ref())));
    }
}
