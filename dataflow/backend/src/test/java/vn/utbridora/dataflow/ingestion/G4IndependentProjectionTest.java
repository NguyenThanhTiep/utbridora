package vn.utbridora.dataflow.ingestion;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import java.time.*;
import java.util.*;
import static org.junit.jupiter.api.Assertions.*;
import static vn.utbridora.dataflow.ingestion.IngestionContracts.*;

class G4IndependentProjectionTest {
    final UUID scope=UUID.randomUUID();final LocalDate week=LocalDate.parse("2026-12-21");
    final IngestionJson json=new IngestionJson();
    @Test void canonicalComparisonPreservesRawNativeAndArrayOrder(){
        var a=json.tree("{\"title\":\"  e\\u0301\\r\\nA  B  \",\"list\":[\"a\",\"b\"]}".getBytes(java.nio.charset.StandardCharsets.UTF_8));
        var b=json.tree("{\"list\":[\"a\",\"b\"],\"title\":\"é\\nA  B\"}".getBytes(java.nio.charset.StandardCharsets.UTF_8));
        var original=a.deepCopy();assertEquals(CanonicalSourcePayload.hash(json,a),CanonicalSourcePayload.hash(json,b));assertEquals(original,a);
        ((tools.jackson.databind.node.ObjectNode)b).set("list",json.mapper.createArrayNode().add("b").add("a"));assertNotEquals(CanonicalSourcePayload.hash(json,a),CanonicalSourcePayload.hash(json,b));
    }
    @Test void goldenHasSixCandidateKeysTwelveResultsAndTwoStatusFlagsWithoutSelection()throws Exception{
        var helper=new QualityServiceTest();var input=new ArrayList<WorkConflictProjection.Evidence>();var versions=new HashMap<String,UUID>();
        for(var format:Format.values()){
            boolean csv=format==Format.CSV;var c=QualityServiceTest.connection(csv?"JOURNAL":"TASK");var bytes=getClass().getResourceAsStream("/g4a/"+(csv?"journal.csv":"tasks.json")).readAllBytes();var parsed=helper.parser.parse(bytes,format);
            for(var record:parsed.records()){
                var result=helper.quality.validate(c,parsed,record,a->(csv?"AN01":"TASK-AN").equals(a)?SourceIdentityService.Outcome.MATCH:SourceIdentityService.Outcome.UNKNOWN).decision();if(!result.valid())continue;
                String hash=CanonicalSourcePayload.hash(json,record.original()),key=c.id()+":"+result.externalId()+":"+result.revision()+":"+hash;UUID id=versions.computeIfAbsent(key,k->UUID.randomUUID());
                input.add(new WorkConflictProjection.Evidence(scope,week,"ABC",result.workRef(),id,id,c.id(),result.externalId(),result.revision(),hash,result.status(),"DECLARED_WORK_STATUS",result.activity(),true));
            }
        }
        var actual=new WorkConflictProjection().project(scope,week,"ABC",input);
        assertEquals(6,actual.size());assertEquals(12,actual.stream().mapToInt(c->c.resultIds().size()).sum());assertEquals(2,actual.stream().mapToInt(c->c.flags().size()).sum());
        var flags=actual.stream().flatMap(c->c.flags().stream()).toList();assertEquals(1,flags.stream().map(WorkConflictProjection.Flag::groupKey).distinct().count());
        assertTrue(actual.stream().anyMatch(c->c.key().workRef().equals("UTH-47")));
        java.nio.file.Files.write(java.nio.file.Path.of("target/g4-candidate-projection.json"),json.bytes(actual));
    }
    @Test void crossScopeCannotLeakEvenIfKeysEqual(){var e=new WorkConflictProjection.Evidence(UUID.randomUUID(),week,"ABC","same",UUID.randomUUID(),UUID.randomUUID(),UUID.randomUUID(),"id","1","hash","DONE","s",Instant.parse("2026-12-22T00:00:00Z"),true);assertEquals(404,assertThrows(IngestionFailure.class,()->new WorkConflictProjection().project(scope,week,"ABC",List.of(e))).status());}
    @Test void optionalJournalTextAndEquivalentOffsetsCompareWithoutLosingNative(){
        var a=json.mapper.createObjectNode().put("journalId","J").put("updatedAt","2026-12-22T00:00:00+07:00").put("description","").put("durationMinutes","0060");var raw=a.deepCopy();
        var b=json.mapper.createObjectNode().put("journalId","J").put("updatedAt","2026-12-21T17:00:00Z").putNull("description").putNull("evidenceRef").put("durationMinutes","60");
        assertEquals(CanonicalSourcePayload.hash(json,a),CanonicalSourcePayload.hash(json,b));assertEquals(raw,a);
    }
    @Test void latestReceivedBlocksOldCompleteButLateCompletionCannotRegressActive(){
        var p=new SourceCoverageProjection();var a=new SourceCoverageProjection.Run(2,"COMPLETE",1,1,true,true,Instant.EPOCH,Instant.EPOCH.plusSeconds(2));var old=new SourceCoverageProjection.Run(1,"COMPLETE",1,1,true,true,Instant.EPOCH,Instant.EPOCH.plusSeconds(3));var pending=new SourceCoverageProjection.Run(3,"PREPARED",1,0,true,false,Instant.EPOCH.plusSeconds(4),null);
        var r=p.source(List.of(a,old,pending),true,true);assertEquals(2L,r.activeGeneration());assertEquals(3L,r.latestReceivedGeneration());assertEquals("STALE",r.coverage());assertFalse(r.businessComplete());assertEquals(Instant.EPOCH.plusSeconds(4),r.lastReceivedAt());
    }
    @Test void boundTaskNamespaceParticipatesInDigest(){
        var a=QualityServiceTest.connection("TASK");var b=new JdbcIngestionAuthority.Connection(a.scopeId(),a.id(),a.subject(),a.caseId(),a.termId(),a.schoolId(),a.enterpriseId(),a.week(),a.kind(),a.sourceSystem(),"OTHER",a.schema(),a.ruleVersion(),a.rootVersion(),a.mappingVersion());
        var record=json.mapper.createObjectNode().put("title","same");assertNotEquals(CanonicalSourcePayload.hash(json,a,record),CanonicalSourcePayload.hash(json,b,record));
    }
    @Test void distinctSemanticsAndOutsideWindowNeverProduceStatusConflict(){
        var at=Instant.parse("2026-12-22T00:00:00Z");UUID c=UUID.randomUUID();
        var a=new WorkConflictProjection.Evidence(scope,week,"ABC","W",UUID.randomUUID(),UUID.randomUUID(),c,"1","1","h","DONE","WORK_STATUS",at,true);
        var b=new WorkConflictProjection.Evidence(scope,week,"ABC","W",UUID.randomUUID(),UUID.randomUUID(),c,"2","1","h","IN_PROGRESS","BUILD_STATUS",at,true);
        var outside=new WorkConflictProjection.Evidence(scope,week,"ABC","W",UUID.randomUUID(),UUID.randomUUID(),c,"3","1","h","IN_PROGRESS","WORK_STATUS",Instant.parse("2026-12-28T00:00:00Z"),true);
        assertTrue(new WorkConflictProjection().project(scope,week,"ABC",List.of(a,b,outside)).getFirst().flags().isEmpty());
    }
    @Test void feedbackTimestampOnlyComesFromSuccessfulObservations(){
        var p=new SourceCoverageProjection();var old=Instant.parse("2026-12-22T00:00:00Z");var latest=old.plusSeconds(4);
        assertNull(p.lastFeedbackSynchronizationAt(List.of()));assertEquals(latest,p.lastFeedbackSynchronizationAt(List.of(latest,old)));
    }
    @ParameterizedTest @ValueSource(ints={1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18})
    void f03TransportScenarioNeverFabricatesDurableState(int scenario)throws Exception{
        // Table IDs follow the 18 canonical P01 rows, not processor/HTTP runtime evidence.
        var p=new SourceCoverageProjection();var now=Instant.parse("2026-12-22T00:00:00Z");
        boolean knownComplete=Set.of(6,7,8,12,14,15,16,18).contains(scenario),empty=Set.of(6,7,8).contains(scenario),partial=Set.of(5,9,10,11).contains(scenario);
        List<SourceCoverageProjection.Run> rows=knownComplete?List.of(new SourceCoverageProjection.Run(1,"COMPLETE",empty?0:21,empty?0:21,true,!empty,now,now)):partial?List.of(new SourceCoverageProjection.Run(1,scenario==11?"PARTIAL":"PREPARED",21,scenario==11?20:0,true,false,now,null)):List.of();
        var result=p.source(rows,scenario!=17,scenario!=18,scenario!=16);assertEquals(knownComplete&&scenario!=18&&scenario!=16,result.businessComplete());
        if(scenario==16)assertEquals("UNVERIFIED",result.coverage());
        if(scenario==17){assertEquals("RESTRICTED",result.coverage());assertNull(result.lastReceivedAt());}
        if(rows.isEmpty())assertNull(result.lastSuccessfulProcessingAt());
        if(empty){assertTrue(result.warnings().contains("EMPTY_SOURCE"));assertFalse(p.eligible(List.of(result),true,false,true));assertTrue(p.eligible(List.of(result),true,true,true));}
        if(scenario==18)assertTrue(result.warnings().contains("MISSING_CONTENT"));
        assertNull(p.lastFeedbackSynchronizationAt(List.of()));
        java.nio.file.Files.write(java.nio.file.Path.of("target/f03-"+String.format("%02d",scenario)+".json"),json.bytes(Map.of("id","C-F03-"+String.format("%02d",scenario),"inputDurableModel",rows,"actual",result,"level","MODEL_NOT_NIFI_OR_SQL")));
    }
}
