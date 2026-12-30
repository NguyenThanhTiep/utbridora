package vn.utbridora.dataflow.ingestion;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ObjectNode;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import static org.junit.jupiter.api.Assertions.*;
import static vn.utbridora.dataflow.ingestion.IngestionContracts.*;

class QualityServiceTest {
    final IngestionJson json=new IngestionJson();
    final NativeLexicalParser parser=new NativeLexicalParser();
    final QualityService quality=new QualityService(json);
    static JdbcIngestionAuthority.Connection connection(String kind){return new JdbcIngestionAuthority.Connection(UUID.randomUUID(),UUID.randomUUID(),UUID.randomUUID(),UUID.randomUUID(),UUID.randomUUID(),UUID.randomUUID(),UUID.randomUUID(),LocalDate.parse("2026-12-21"),kind,"TASKSYS","ABC","1","r1",1);}
    ObjectNode task(){return (ObjectNode)json.tree("""
        {"taskKey":"T1","workRef":"W1","assigneeAccountId":"TASK-AN","title":"Title","status":"DONE",
        "createdAt":"2026-12-21T00:00:00+07:00","updatedAt":"2026-12-22T10:00:00+07:00","sourceRevision":"1"}
        """.getBytes(StandardCharsets.UTF_8));}
    Parsed parsed(JsonNode row){return new Parsed(null,json.mapper.createObjectNode(),List.of(new NativeRecord(1,new Locator("JSON",1,null,"/records/0"),row,null)));}
    QualityService.Validation validate(JsonNode row){var file=parsed(row);return quality.validate(connection("TASK"),file,file.records().getFirst(),a->SourceIdentityService.Outcome.MATCH);}
    @ParameterizedTest @ValueSource(strings={"taskKey","workRef","assigneeAccountId","title","status","sourceRevision"})
    void missingAndNullRequiredAreErrors(String field){var row=task();row.remove(field);assertFalse(validate(row).decision().valid());row.putNull(field);assertFalse(validate(row).decision().valid());row.put(field,"");assertFalse(validate(row).decision().valid());}
    @ParameterizedTest @ValueSource(strings={"42","true","{}","[]"})
    void nativeTypesNeverCoerceToSourceStrings(String nativeJson){var row=task();row.set("taskKey",json.tree(nativeJson.getBytes(StandardCharsets.UTF_8)));assertFalse(validate(row).decision().valid());assertEquals(json.tree(nativeJson.getBytes(StandardCharsets.UTF_8)),row.get("taskKey"));}
    @ParameterizedTest @ValueSource(strings={"taskKey","workRef","assigneeAccountId","title","sourceRevision"})
    void unicodeCodePointLimitsAndPlusOne(String field){int max=switch(field){case "workRef","sourceRevision"->64;case "title"->200;default->128;};var row=task();row.put(field,"\uD83D\uDE80".repeat(max));assertTrue(validate(row).decision().valid());row.put(field,"\uD83D\uDE80".repeat(max+1));assertFalse(validate(row).decision().valid());}
    @ParameterizedTest @ValueSource(strings={"done"," DONE","CLOSED","","42"})
    void statusIsExactEnum(String status){var row=task();row.put("status",status);assertFalse(validate(row).decision().valid());}
    @ParameterizedTest @ValueSource(strings={"2026-02-31T10:00:00Z","2026-12-22T10:00:00","2026-12-22T10:00:00+25:00","2026-12-22T10:00:00.1234567Z","0999-12-31T23:59:59Z","1000-01-01T00:00:00+07:00","2026-12-22T24:00:00Z"})
    void strictTimestampsRejectInvalidOffsetPrecisionAndDatabaseRange(String value){var row=task();row.put("updatedAt",value);var result=validate(row).decision();assertFalse(result.valid());assertTrue(json.write(result.errors()).contains("DF_DATE_INVALID"));}
    @Test void utcMicrosecondsAndEquivalentOffsetsAreExact(){var row=task();row.put("updatedAt","2026-12-21T17:00:00.123456Z");var a=validate(row);row.put("updatedAt","2026-12-22T00:00:00.123456+07:00");assertEquals(a.decision().activity(),validate(row).decision().activity());assertEquals(123456000,a.decision().activity().getNano());}
    @Test void leapDayStrictAndMissingOffsetRemainNative(){var row=task();row.put("createdAt","2024-02-29T01:00:00Z");assertTrue(validate(row).decision().valid());row.put("createdAt","2025-02-29T01:00:00Z");assertFalse(validate(row).decision().valid());}
    @Test void independentErrorsStableAndRedacted(){var row=task();row.put("CANARY-NAME-EMAIL-SECRET","CANARY-NAME-EMAIL-SECRET");row.put("title","");row.put("status","CANARY-NAME-EMAIL-SECRET");row.put("updatedAt","CANARY-NAME-EMAIL-SECRET");var file=parsed(row);var a=quality.validate(connection("TASK"),file,file.records().getFirst(),x->SourceIdentityService.Outcome.WRONG_SUBJECT);var b=quality.validate(connection("TASK"),file,file.records().getFirst(),x->SourceIdentityService.Outcome.WRONG_SUBJECT);assertEquals(a.decision().errors(),b.decision().errors());assertTrue(a.decision().errors().size()>=5);for(var error:a.decision().errors())assertEquals(java.util.Set.of("fieldPath","code","severity","rawValueRef"),error.propertyNames());assertFalse(json.write(a).contains("CANARY"));}
    @Test void evidenceClosedObjectsIndexedErrorsAndSize(){var row=task();var evidence=json.mapper.createArrayNode();for(int i=0;i<20;i++)evidence.addObject().put("kind","NOTE").put("reference","x");row.set("evidenceMetadata",evidence);assertTrue(validate(row).decision().valid());evidence.addObject().put("kind","NOTE").put("reference","x");assertFalse(validate(row).decision().valid());row.set("evidenceMetadata",json.tree("[{\"kind\":\"BAD\",\"reference\":42,\"label\":false},{\"kind\":null,\"extra\":\"CANARY\"}]".getBytes(StandardCharsets.UTF_8)));var e=validate(row).decision().errors();assertTrue(json.write(e).contains("/evidenceMetadata/0/kind"));assertTrue(json.write(e).contains("/evidenceMetadata/1/kind"));assertFalse(json.write(e).contains("CANARY"));}
    @Test void evidenceBoundaryReferenceAndLabel(){var row=task();var evidence=json.mapper.createArrayNode();var item=evidence.addObject().put("kind","URL").put("reference","x".repeat(256)).put("label","\u1EC7".repeat(200));row.set("evidenceMetadata",evidence);assertTrue(validate(row).decision().valid());item.put("reference","x".repeat(257));item.put("label","x".repeat(201));assertEquals(2,validate(row).decision().errors().size());}
    @Test void optionalEvidenceAndDueDateTypes(){var row=task();row.putNull("dueAt");row.putNull("evidenceMetadata");assertTrue(validate(row).decision().valid());row.put("dueAt",false);row.put("evidenceMetadata",false);assertFalse(validate(row).decision().valid());}
    @Test void weekHalfOpenAndSourceBUsesApprovedUpdatedAt(){LocalDate monday=LocalDate.parse("2026-12-21");assertFalse(QualityService.assessWeek(monday,monday.minusDays(1),true).inWeek());assertTrue(QualityService.assessWeek(monday,monday,true).inWeek());assertTrue(QualityService.assessWeek(monday,monday.plusDays(6),true).inWeek());assertFalse(QualityService.assessWeek(monday,monday.plusDays(7),true).inWeek());assertTrue(validate(task()).week().determined());assertTrue(validate(task()).week().inWeek());assertTrue(validate(task()).decision().warnings().isEmpty());}
    @Test void invalidReportScopeDoesNotBecomeRowDateError(){assertThrows(IngestionFailure.class,()->QualityService.assessWeek(LocalDate.parse("2026-12-22"),LocalDate.parse("2026-12-22"),true));}
    @Test void exactInstantsAroundWeekAndOtherOffsetAreHalfOpen(){var week=LocalDate.parse("2026-12-21");var start=java.time.OffsetDateTime.parse("2026-12-21T00:00:00+07:00").toInstant();var end=java.time.OffsetDateTime.parse("2026-12-28T00:00:00+07:00").toInstant();assertFalse(QualityService.withinWeek(week,start.minusNanos(1)));assertTrue(QualityService.withinWeek(week,start));assertTrue(QualityService.withinWeek(week,end.minusNanos(1)));assertFalse(QualityService.withinWeek(week,end));assertTrue(QualityService.withinWeek(week,java.time.Instant.parse("2026-12-20T17:00:00Z")));}
    @Test void providerUnavailableIsNotUnknownAlias(){var row=task();var file=parsed(row);assertEquals(503,assertThrows(IngestionFailure.class,()->quality.validate(connection("TASK"),file,file.records().getFirst(),a->null)).status());}
    @Test void wrongSubjectAndUnknownAreDistinctOnlyWithAuthority(){var row=task();var file=parsed(row);var c=connection("TASK");for(var outcome:List.of(SourceIdentityService.Outcome.UNKNOWN,SourceIdentityService.Outcome.WRONG_SUBJECT)){var result=quality.validate(c,file,file.records().getFirst(),a->outcome);assertFalse(result.decision().valid());assertTrue(json.write(result.decision().errors()).contains(outcome==SourceIdentityService.Outcome.UNKNOWN?"DF_UNKNOWN_IDENTITY":"DF_WRONG_SUBJECT"));assertFalse(json.write(result).contains("TASK-AN"));}}
    QualityService.Validation journal(String field,String value){
        var fields=new java.util.LinkedHashMap<String,String>();
        fields.put("schemaVersion","1");fields.put("journalId","J1");fields.put("studentRef","AN01");fields.put("workDate","2026-12-22");fields.put("workRef","W1");fields.put("title","Title");fields.put("declaredStatus","DONE");fields.put("updatedAt","2026-12-22T10:00:00+07:00");fields.put("sourceRevision","1");fields.put(field,value);
        String cells=fields.values().stream().map(v->"\""+v.replace("\"","\"\"")+"\"").collect(java.util.stream.Collectors.joining(","));
        var file=parser.parse((String.join(",",fields.keySet())+"\n"+cells).getBytes(StandardCharsets.UTF_8),Format.CSV);
        return quality.validate(connection("JOURNAL"),file,file.records().getFirst(),a->SourceIdentityService.Outcome.MATCH);
    }
    @ParameterizedTest @ValueSource(strings={"journalId","studentRef","workRef","title","sourceRevision","description","evidenceRef"})
    void journalLimitsAndPlusOneKeepNativeQuotedUnicode(String field){int max=switch(field){case "workRef","sourceRevision"->64;case "title"->200;case "description"->2000;case "evidenceRef"->256;default->128;};assertTrue(journal(field,"\uD83D\uDE80".repeat(max)).decision().valid());assertFalse(journal(field,"\uD83D\uDE80".repeat(max+1)).decision().valid());}
    @ParameterizedTest @ValueSource(strings={"-1","1.1","+1","1e2","true","1 "})
    void durationIsNonnegativeIntegerText(String value){assertFalse(journal("durationMinutes",value).decision().valid());}
    @ParameterizedTest @ValueSource(strings={"","0","0009","999999999999999999999999999999"})
    void optionalDurationDoesNotIntroduceAnUndocumentedMaximum(String value){assertTrue(journal("durationMinutes",value).decision().valid());}
    @Test void journalSchemaAndCalendarStayStrict(){assertFalse(journal("schemaVersion","2").decision().valid());assertFalse(journal("workDate","2026-02-31").decision().valid());assertTrue(journal("workDate","2024-02-29").decision().valid());assertFalse(journal("workDate","2024-02-29").week().inWeek());}
}
