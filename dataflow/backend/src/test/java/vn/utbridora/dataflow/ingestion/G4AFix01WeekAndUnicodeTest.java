package vn.utbridora.dataflow.ingestion;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.*;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ObjectNode;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.time.*;
import java.util.*;
import java.util.stream.Stream;
import static org.junit.jupiter.api.Assertions.*;
import static vn.utbridora.dataflow.ingestion.IngestionContracts.*;

class G4AFix01WeekAndUnicodeTest {
    final QualityServiceTest f=new QualityServiceTest();
    static Stream<Arguments> boundaries(){return Stream.of(
            Arguments.of("2026-12-20T16:59:59.999999Z",false),Arguments.of("2026-12-20T17:00:00Z",true),
            Arguments.of("2026-12-20T17:00:00.000001Z",true),Arguments.of("2026-12-27T16:59:59.999999Z",true),
            Arguments.of("2026-12-27T17:00:00Z",false),Arguments.of("2026-12-27T17:00:00.000001Z",false),
            Arguments.of("2026-12-21T00:00:00+07:00",true),Arguments.of("2026-12-28T00:00:00+07:00",false),
            Arguments.of("2026-12-20T12:00:00-05:00",true),Arguments.of("2026-12-27T12:00:00-05:00",false));}
    @ParameterizedTest @MethodSource("boundaries")
    void approvedUpdatedAtUsesMicrosecondHalfOpenInstantsAndPreservesNative(String updated,boolean inside){
        var row=f.task();row.put("createdAt","2026-12-10T00:00:00Z");row.put("updatedAt",updated);
        var file=f.parsed(row);var before=file.records().getFirst().original();
        var result=f.quality.validate(QualityServiceTest.connection("TASK"),file,file.records().getFirst(),a->SourceIdentityService.Outcome.MATCH);
        assertTrue(result.decision().valid());assertTrue(result.week().determined());assertEquals(inside,result.week().inWeek());
        assertEquals(OffsetDateTime.parse(updated).toInstant(),result.decision().activity());
        assertEquals(before,file.records().getFirst().original());assertEquals(updated,file.records().getFirst().original().path("updatedAt").asString());
        if(inside)assertTrue(result.decision().warnings().isEmpty(),"Valid B must never regress to unknown-week warning");
        else{assertEquals(List.of("DF-BR-009","EXCLUDED_WITH_REASON"),f.json.mapper.convertValue(result.decision().warnings(),List.class));assertTrue(result.decision().errors().isEmpty());}
    }
    @Test void onlyUpdatedAtDeterminesTaskWeek(){
        var row=f.task();row.put("createdAt","2026-12-19T00:00:00Z");row.put("dueAt","2030-01-01T00:00:00Z");assertTrue(f.validate(row).week().inWeek());
        row.put("createdAt","2026-12-22T00:00:00Z");row.put("updatedAt","2026-12-28T00:00:00+07:00");row.put("dueAt","2026-12-23T00:00:00Z");assertFalse(f.validate(row).week().inWeek());
        var root=root(row);root.put("capturedAt","2030-01-01T00:00:00Z");var parsed=f.parser.parse(f.json.bytes(root),Format.JSON);
        var result=f.quality.validate(QualityServiceTest.connection("TASK"),parsed,parsed.records().getFirst(),a->SourceIdentityService.Outcome.MATCH);assertFalse(result.week().inWeek());
        row.put("updatedAt","2026-12-22T10:00:00+07:00");row.put("createdAt","2026-12-19T00:00:00Z");root=root(row);root.put("capturedAt","2030-01-01T00:00:00Z");parsed=f.parser.parse(f.json.bytes(root),Format.JSON);
        assertTrue(f.quality.validate(QualityServiceTest.connection("TASK"),parsed,parsed.records().getFirst(),a->SourceIdentityService.Outcome.MATCH).week().inWeek());
    }
    @ParameterizedTest @ValueSource(strings={"missing","null","empty","offset","date","precision","number"})
    void invalidUpdatedAtNeverFallsBackOrBecomesOutsideWeek(String kind){
        var row=f.task();switch(kind){case "missing"->row.remove("updatedAt");case "null"->row.putNull("updatedAt");case "empty"->row.put("updatedAt","");case "offset"->row.put("updatedAt","2026-12-22T10:00:00");case "date"->row.put("updatedAt","2026-02-31T10:00:00Z");case "precision"->row.put("updatedAt","2026-12-22T10:00:00.1234567Z");default->row.put("updatedAt",42);}
        row.put("dueAt","2026-12-23T10:00:00Z");var result=f.validate(row);assertFalse(result.decision().valid());assertFalse(result.week().determined());assertFalse(result.week().inWeek());assertTrue(result.decision().warnings().isEmpty());assertTrue(f.json.write(result.decision().errors()).contains("DF_DATE_INVALID"));
    }
    @Test void doneUpdatedLaterIsAnUpdateClaimNotCompletion(){var row=f.task();assertEquals("DONE",f.validate(row).decision().status());row.put("sourceRevision","2");row.put("updatedAt","2026-12-28T10:00:00+07:00");var changed=f.validate(row);assertTrue(changed.decision().valid());assertEquals("DONE",changed.decision().status());assertEquals("2",changed.decision().revision());assertFalse(changed.week().inWeek());assertEquals(Instant.parse("2026-12-28T03:00:00Z"),changed.decision().activity());}
    @Test void leapDayAndInvalidCalendarNeverUseCapturedOrDueDate(){var row=f.task();row.put("createdAt","2024-02-28T00:00:00Z");row.put("updatedAt","2024-02-29T00:00:00Z");assertTrue(f.validate(row).decision().valid());assertTrue(f.validate(row).week().determined());assertFalse(f.validate(row).week().inWeek());row.put("updatedAt","2025-02-29T00:00:00Z");assertFalse(f.validate(row).decision().valid());assertFalse(f.validate(row).week().determined());}
    @ParameterizedTest @ValueSource(strings={"CSV","JSON"})
    void titleHasTwoHundredCodePointsNotUtf16BytesOrGraphemes(String format)throws Exception{
        String emoji="x".repeat(199)+"\uD83D\uDE80",combining="e\u0301".repeat(100);
        for(var value:List.of(emoji,combining)){
            assertEquals(200,value.codePointCount(0,value.length()));
            assertTrue(validateTitle(format,value).decision().valid());assertFalse(validateTitle(format,value+"x").decision().valid());
            Path parent=Path.of("target/g4a-fix01-fixtures");Files.createDirectories(parent);Path out=Files.createTempDirectory(parent,"unicode-").resolve("source."+format.toLowerCase());
            byte[] document;
            if(format.equals("CSV"))document=(IngestionServiceFixture.HEADER+"1,J1,AN01,2026-12-22,W1,\""+value.replace("\"","\"\"")+"\",DONE,2026-12-22T10:00:00+07:00,1\n").getBytes(StandardCharsets.UTF_8);
            else{var nativeRow=f.task();nativeRow.put("title",value);document=f.json.bytes(root(nativeRow));}
            Files.write(out,document);var file=f.parser.parse(Files.readAllBytes(out),Format.valueOf(format));
            assertTrue(f.quality.validate(QualityServiceTest.connection(format.equals("CSV")?"JOURNAL":"TASK"),file,file.records().getFirst(),a->SourceIdentityService.Outcome.MATCH).decision().valid());
            assertEquals(value,file.records().getFirst().original().path("title").asString());assertArrayEquals(document,Files.readAllBytes(out));
        }
        assertTrue(emoji.length()>200);assertTrue(emoji.getBytes(StandardCharsets.UTF_8).length>200);assertFalse(validateTitle(format,"e\u0301".repeat(101)).decision().valid());
    }
    QualityService.Validation validateTitle(String format,String text){if(format.equals("CSV"))return f.journal("title",text);var row=f.task();row.put("title",text);return f.validate(row);}
    @ParameterizedTest @ValueSource(strings={"missing","null","empty","number","boolean","object","array"})
    void jsonTitleNativeStatesStayDistinctAndInvalid(String kind){var row=f.task();switch(kind){case "missing"->row.remove("title");case "null"->row.putNull("title");case "empty"->row.put("title","");case "number"->row.put("title",42);case "boolean"->row.put("title",true);case "object"->row.set("title",f.json.mapper.createObjectNode());default->row.set("title",f.json.mapper.createArrayNode());}var original=row.deepCopy();assertFalse(f.validate(row).decision().valid());assertEquals(original,row);}
    @Test void csvHasTextualNullAndNumberNotJsonNullOrNumber(){assertTrue(f.journal("title","null").decision().valid());assertTrue(f.journal("title","42").decision().valid());assertFalse(f.journal("title","").decision().valid());assertEquals(422,assertThrows(IngestionFailure.class,()->f.parser.parse("schemaVersion,journalId\n1,J1".getBytes(StandardCharsets.UTF_8),Format.CSV)).status());}
    @ParameterizedTest @ValueSource(strings={"taskSystemId","projectId"})
    void rootSourceReferencesUseCodePointsAndStillEnforceConnectionBinding(String field)throws Exception{
        String boundary="x".repeat(127)+"\uD83D\uDE80";var root=root(f.task());root.put(field,boundary);var parsed=f.parser.parse(f.json.bytes(root),Format.JSON);assertEquals(boundary,parsed.rootMetadata().path(field).asString());
        var fixture=new IngestionServiceFixture();var c=QualityServiceTest.connection("TASK");var bound=new JdbcIngestionAuthority.Connection(c.scopeId(),c.id(),c.subject(),c.caseId(),c.termId(),c.schoolId(),c.enterpriseId(),c.week(),c.kind(),root.path("taskSystemId").asString(),root.path("projectId").asString(),c.schema(),c.ruleVersion(),c.rootVersion());
        assertEquals(parsed.rootMetadata(),fixture.rawService.parse(bound,f.json.bytes(root),Format.JSON).rootMetadata());
        root.put(field,boundary+"x");assertEquals("DF_JSON_SCHEMA",assertThrows(IngestionFailure.class,()->f.parser.parse(f.json.bytes(root),Format.JSON)).reason());
    }
    @ParameterizedTest @ValueSource(strings={"reference","label"})
    void nestedMetadataLimitsCountSupplementaryAndCombiningCodePoints(String field){int max=field.equals("reference")?256:200;var row=f.task();var item=f.json.mapper.createObjectNode().put("kind","NOTE").put("reference","ref");item.put(field,"x".repeat(max-1)+"\uD83D\uDE80");var list=f.json.mapper.createArrayNode().add(item);row.set("evidenceMetadata",list);assertTrue(f.validate(row).decision().valid());item.put(field,"e\u0301".repeat(max/2));assertTrue(f.validate(row).decision().valid());item.put(field,"e\u0301".repeat(max/2)+"x");assertFalse(f.validate(row).decision().valid());}
    static Stream<Arguments> businessLimits(){return Stream.of(
        Arguments.of("CSV","journalId",128),Arguments.of("CSV","studentRef",128),Arguments.of("CSV","workRef",64),Arguments.of("CSV","sourceRevision",64),Arguments.of("CSV","title",200),Arguments.of("CSV","description",2000),Arguments.of("CSV","evidenceRef",256),
        Arguments.of("JSON","taskKey",128),Arguments.of("JSON","assigneeAccountId",128),Arguments.of("JSON","workRef",64),Arguments.of("JSON","sourceRevision",64),Arguments.of("JSON","title",200));}
    @ParameterizedTest @MethodSource("businessLimits")
    void everySourceBusinessLimitCountsOriginalCodePoints(String format,String field,int max){
        for(var boundary:List.of("x".repeat(max-1)+"\uD83D\uDE80","e\u0301".repeat(max/2))){
            assertEquals(max,boundary.codePointCount(0,boundary.length()));
            if(format.equals("CSV")){assertTrue(f.journal(field,boundary).decision().valid());assertFalse(f.journal(field,boundary+"x").decision().valid());}
            else{var row=f.task();row.put(field,boundary);assertTrue(f.validate(row).decision().valid());assertEquals(boundary,row.path(field).asString());row.put(field,boundary+"x");assertFalse(f.validate(row).decision().valid());assertEquals(boundary+"x",row.path(field).asString());}
        }
    }
    ObjectNode root(JsonNode row){var root=f.json.mapper.createObjectNode().put("schemaVersion","1").put("sourceMode","FULL_WEEK_SNAPSHOT").put("taskSystemId","TASKSYS").put("projectId","ABC").put("capturedAt","2026-12-22T00:00:00Z");root.set("records",f.json.mapper.createArrayNode().add(row));return root;}
}
