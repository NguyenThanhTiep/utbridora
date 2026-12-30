package vn.utbridora.dataflow.ingestion;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ArrayNode;
import java.time.*;
import java.util.*;
import static vn.utbridora.dataflow.ingestion.IngestionContracts.*;

/** Native, deterministic row validation. Transport projections and client subject values are never authority. */
public final class QualityService {
    public record WeekAssessment(boolean determined, boolean inWeek, String rule, String reason) {}
    public record Validation(CoreRowClassifier.Decision decision, WeekAssessment week) {}
    private final IngestionJson json;
    public QualityService(IngestionJson json) { this.json = Objects.requireNonNull(json); }

    public Validation validate(JdbcIngestionAuthority.Connection connection, Parsed file, NativeRecord record,
                               SourceIdentityService.Lookup identities) {
        boolean csv = file.originalHeaders() != null;
        JsonNode row = record.original();
        ArrayNode errors = json.mapper.createArrayNode(), warnings = json.mapper.createArrayNode();
        if (!row.isObject()) {
            error(errors, record, "record", "DF_SCHEMA_INVALID");
            return result(null,null,null,null,null,null,null,errors,warnings,new WeekAssessment(false,false,"DF-BR-009","Native object required"));
        }
        Set<String> allowed = new HashSet<>(csv ? NativeLexicalParser.JOURNAL_REQUIRED : NativeLexicalParser.TASK_FIELDS);
        if (csv) allowed.addAll(NativeLexicalParser.JOURNAL_OPTIONAL);
        if (!allowed.containsAll(row.propertyNames())) error(errors,record,"record","UNKNOWN_FIELD");
        if (csv && record.originalCells().size() != file.originalHeaders().size()) error(errors,record,"record","DF_SCHEMA_INVALID");
        if (csv && (!row.path("schemaVersion").isString() || !row.path("schemaVersion").asString().equals("1"))) error(errors,record,"schemaVersion","DF_SCHEMA_INVALID");
        String external = required(row,csv?"journalId":"taskKey",128,record,errors);
        String alias = required(row,csv?"studentRef":"assigneeAccountId",128,record,errors);
        String revision = required(row,"sourceRevision",64,record,errors);
        String work = required(row,"workRef",64,record,errors);
        String title = required(row,"title",200,record,errors);
        String status = required(row,csv?"declaredStatus":"status",64,record,errors);
        if (status != null && !Set.of("OPEN","IN_PROGRESS","DONE").contains(status)) error(errors,record,csv?"declaredStatus":"status","DF_SCHEMA_INVALID");
        Instant activity = timestamp(row,"updatedAt",false,record,errors);
        LocalDate date = null;
        if (csv) {
            try {
                var value=row.get("workDate");
                if(value==null||!value.isString()||!value.asString().matches("[0-9]{4}-[0-9]{2}-[0-9]{2}"))throw new IllegalArgumentException();
                date=LocalDate.parse(value.asString());
                if(date.getYear()<1000||date.getYear()>9999)throw new IllegalArgumentException();
            } catch(DateTimeException|IllegalArgumentException invalid){date=null;error(errors,record,"workDate","DF_DATE_INVALID");}
            optionalText(row,"description",2000,false,record,errors);
            optionalText(row,"evidenceRef",256,false,record,errors);
            var duration=row.get("durationMinutes");
            if(duration!=null&&(!duration.isString()||!duration.asString().matches("[0-9]*"))) error(errors,record,"durationMinutes","DF_SCHEMA_INVALID");
        } else {
            Instant created=timestamp(row,"createdAt",false,record,errors);
            timestamp(row,"dueAt",true,record,errors);
            // USER_CONFIRMED G4A-DEC-001: updatedAt measures activity/update, never completion.
            if(activity!=null)date=activity.atZone(ZoneId.of("Asia/Ho_Chi_Minh")).toLocalDate();
            if(activity!=null&&created!=null&&activity.isBefore(created))error(errors,record,"updatedAt","DF_DATE_INVALID");
            evidence(row.get("evidenceMetadata"),record,errors);
        }
        if(alias!=null){
            SourceIdentityService.Outcome identity=identities==null?null:identities.resolve(alias);
            if(identity==null||identity==SourceIdentityService.Outcome.UNVERIFIABLE)throw IngestionFailure.unavailable();
            if(identity!=SourceIdentityService.Outcome.MATCH)error(errors,record,csv?"studentRef":"assigneeAccountId",
                    identity==SourceIdentityService.Outcome.WRONG_SUBJECT?"DF_WRONG_SUBJECT":"DF_UNKNOWN_IDENTITY");
        }
        WeekAssessment week=csv?assessWeek(connection.week(),date,true):assessActivityWeek(connection.week(),activity,"updatedAt");
        if(errors.isEmpty()&&(!week.determined()||!week.inWeek()))warnings.add("DF-BR-009");
        if(errors.isEmpty()&&week.determined()&&!week.inWeek())warnings.add("EXCLUDED_WITH_REASON");
        return result(external,revision,work,title==null?null:CoreRowClassifier.canonical(title),status,date,activity,errors,warnings,week);
    }

    public static WeekAssessment assessWeek(LocalDate start, LocalDate activityDate, boolean journal) {
        return assessActivityWeek(start,activityDate==null?null:activityDate.atStartOfDay(ZoneId.of("Asia/Ho_Chi_Minh")).toInstant(),journal?"workDate":"updatedAt");
    }
    private static WeekAssessment assessActivityWeek(LocalDate start,Instant activity,String field) {
        if(start==null||start.getDayOfWeek()!=DayOfWeek.MONDAY)throw IngestionFailure.unavailable();
        if(activity==null)return new WeekAssessment(false,false,"DF-BR-009","Valid "+field+" required");
        boolean within=withinWeek(start,activity);
        return new WeekAssessment(true,within,"DF-BR-009",within?"Within activity business week":"EXCLUDED_WITH_REASON");
    }
    public static boolean withinWeek(LocalDate monday,Instant activity) {
        if(monday==null||monday.getDayOfWeek()!=DayOfWeek.MONDAY||activity==null)throw IngestionFailure.unavailable();
        Instant start=monday.atStartOfDay(ZoneId.of("Asia/Ho_Chi_Minh")).toInstant();
        Instant end=monday.plusDays(7).atStartOfDay(ZoneId.of("Asia/Ho_Chi_Minh")).toInstant();
        return !activity.isBefore(start)&&activity.isBefore(end);
    }
    private Validation result(String external,String revision,String work,String title,String status,LocalDate date,Instant activity,
                              ArrayNode errors,ArrayNode warnings,WeekAssessment week){
        // Wrong-owner rows may contain other people's projections. Only codes/locators leave validation.
        if(!errors.isEmpty())return new Validation(new CoreRowClassifier.Decision(null,null,null,null,null,null,null,errors,warnings),week);
        return new Validation(new CoreRowClassifier.Decision(external,revision,work,title,status,date,activity,errors,warnings),week);
    }
    private static int points(String value){return value.codePointCount(0,value.length());}
    private static String required(JsonNode row,String field,int limit,NativeRecord record,ArrayNode errors){
        return requiredAt(row,field,field,limit,record,errors);
    }
    private static String requiredAt(JsonNode row,String field,String path,int limit,NativeRecord record,ArrayNode errors){
        var value=row.get(field);
        if(value==null||value.isNull()||value.isString()&&CoreRowClassifier.canonical(value.asString()).isEmpty()){
            error(errors,record,path,"DF_REQUIRED_VALUE");return null;
        }
        if(!value.isString()||points(value.asString())>limit){error(errors,record,path,"DF_SCHEMA_INVALID");return null;}
        return value.asString();
    }
    private static void optionalText(JsonNode row,String field,int limit,boolean nullable,NativeRecord record,ArrayNode errors){
        var value=row.get(field);if(value==null||nullable&&value.isNull())return;
        if(!value.isString()||points(value.asString())>limit)error(errors,record,field,"DF_SCHEMA_INVALID");
    }
    private static Instant timestamp(JsonNode row,String field,boolean optional,NativeRecord record,ArrayNode errors){
        var value=row.get(field);if(optional&&(value==null||value.isNull()))return null;
        try{
            if(value==null||!value.isString()||!value.asString().matches("[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(?:\\.[0-9]{1,6})?(?:Z|[+-][0-9]{2}:[0-9]{2})"))throw new IllegalArgumentException();
            Instant instant=OffsetDateTime.parse(value.asString()).toInstant();
            int year=instant.atOffset(ZoneOffset.UTC).getYear();if(year<1000||year>9999)throw new IllegalArgumentException();
            return instant;
        }catch(DateTimeException|IllegalArgumentException invalid){error(errors,record,field,"DF_DATE_INVALID");return null;}
    }
    private static void evidence(JsonNode value,NativeRecord record,ArrayNode errors){
        if(value==null||value.isNull())return;
        if(!value.isArray()||value.size()>20){error(errors,record,"evidenceMetadata","DF_SCHEMA_INVALID");return;}
        int index=0;for(var item:value){
            String path="evidenceMetadata/"+index++;
            if(!item.isObject()){error(errors,record,path,"DF_SCHEMA_INVALID");continue;}
            if(!Set.of("kind","reference","label").containsAll(item.propertyNames()))error(errors,record,path,"UNKNOWN_FIELD");
            String kind=requiredAt(item,"kind",path+"/kind",256,record,errors);
            // Item errors use indexed paths; collect independently without exposing raw values or unknown keys.
            if(kind!=null&&!Set.of("NOTE","URL","FILE_REF").contains(kind))error(errors,record,path+"/kind","DF_SCHEMA_INVALID");
            var ref=item.get("reference");
            if(ref==null||!ref.isString()||ref.asString().isEmpty()||points(ref.asString())>256)error(errors,record,path+"/reference",ref==null||ref.isString()&&ref.asString().isEmpty()?"DF_REQUIRED_VALUE":"DF_SCHEMA_INVALID");
            var label=item.get("label");
            if(label!=null&&!label.isNull()&&(!label.isString()||points(label.asString())>200))error(errors,record,path+"/label","DF_SCHEMA_INVALID");
        }
    }
    private static void error(ArrayNode errors,NativeRecord record,String field,String code){
        String pointer="/"+field;
        for(var previous:errors)if(previous.path("fieldPath").asString().equals(pointer)&&previous.path("code").asString().equals(code))return;
        errors.addObject().put("fieldPath",pointer).put("code",code).put("severity","BLOCK_ROW")
                .put("rawValueRef","OCCURRENCE:"+record.ordinal()+"#"+pointer);
    }
}
