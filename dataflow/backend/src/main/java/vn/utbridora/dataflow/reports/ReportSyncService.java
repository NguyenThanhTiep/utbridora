package vn.utbridora.dataflow.reports;

import java.nio.charset.StandardCharsets;
import java.sql.Timestamp;
import java.time.*;
import java.util.*;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.JsonNode;
import vn.utbridora.dataflow.ingestion.*;
import vn.utbridora.dataflow.security.*;

/** Owns only the existing DF report_sync and audit tables. No native datasource or writer. */
public final class ReportSyncService {
    @FunctionalInterface public interface Access { boolean permits(CurrentServiceGrants.VerifiedRequest request, boolean commandWrite); }
    public record Result(int status, Map<String,Object> body) {}
    private static final long MAX_VERSION=9007199254740991L;
    private static final Set<String> COMMAND=Set.of("recordKind","observationKey","caseId","weekStart","commandId","snapshotId","snapshotVersion","action","targetReportId","expectedReportVersion","dispatchAttempt","expectedCommandVersion");
    private static final Set<String> DELIVERY=Set.of("recordKind","observationKey","caseId","weekStart","commandId","delivery","capturedAt");
    private static final Set<String> OBSERVATION=Set.of("recordKind","observationKey","caseId","weekStart","reportId","revisionNo","entityVersion","sourceState","projection","submittedAt","reviewedAt","reviewerUserId","reviewComment","capturedAt");
    private static final Set<String> FAILURE=Set.of("recordKind","observationKey","caseId","weekStart","commandId","failureAnchor","refreshId","reportId","stage","logicalAttempt","errorCode","effectOutcome");
    private final JdbcTemplate jdbc;
    private final TransactionTemplate writes,reads;
    private final Access access;
    private final CurrentServiceGrants grants;
    private final IngestionJson json;
    private final Clock clock;

    public ReportSyncService(JdbcTemplate jdbc,DataSourceTransactionManager manager,Access access,CurrentServiceGrants grants,IngestionJson json,Clock clock) {
        if(jdbc.getDataSource()==null||jdbc.getDataSource()!=manager.getDataSource())throw new IllegalArgumentException("One DF datasource required");
        this.jdbc=jdbc;this.access=access;this.grants=grants;this.json=json;this.clock=clock;
        writes=new TransactionTemplate(manager);writes.setIsolationLevel(TransactionDefinition.ISOLATION_REPEATABLE_READ);writes.setTimeout(15);
        reads=new TransactionTemplate(manager);reads.setReadOnly(true);reads.setTimeout(15);
    }

    public Result observe(CurrentServiceGrants.VerifiedRequest request,byte[] bytes) {
        ownBoundary();JsonNode b=json.tree(bytes);String kind=text(b,"recordKind");if(!Set.of("COMMAND_REQUESTED","DELIVERY","CURRENT","SUBMITTED","REVIEW","SYNC_FAILURE").contains(kind))throw schema();boolean command=kind.equals("COMMAND_REQUESTED");
        fields(b,command?COMMAND:kind.equals("DELIVERY")?DELIVERY:kind.equals("SYNC_FAILURE")?FAILURE:OBSERVATION);
        authorize(request,command);var scope=gateway(request);
        if(request.target().operation()!=ServiceOperation.REPORT_OBSERVATION||!id(b,"caseId").equals(scope.caseId())||!week(b).equals(scope.requestedWeek()))throw hidden();
        try{return writes.execute(tx->{String root=root(scope,true);authorize(request,command);
            Result result=command?reserve(root,scope,b):kind.equals("DELIVERY")?delivery(root,scope,b):kind.equals("SYNC_FAILURE")?failure(root,scope,b):observation(root,scope,b,kind);
            authorize(request,command);return result;
        });}catch(DuplicateKeyException conflict){throw conflict("DF_IDEMPOTENCY_CONFLICT");}
    }

    /** CR-G6-004: joins the G5 ROOT read transaction, with current authorization on both sides. */
    public List<Map<String,Object>> commands(CurrentServiceGrants.VerifiedRequest request,String selectedRoot) {
        if(!TransactionSynchronizationManager.isActualTransactionActive()||!TransactionSynchronizationManager.isCurrentTransactionReadOnly())throw IngestionFailure.unavailable();
        if(request.target().operation()!=ServiceOperation.WORK_PREVIEW||!grants.permits(request))throw hidden();
        String root=root(gateway(request),false);if(!root.equals(selectedRoot))throw hidden();
        var result=jdbc.queryForList("SELECT * FROM report_sync WHERE scope_key=? AND record_kind='COMMAND' ORDER BY created_at,id",root).stream().map(this::commandBody).toList();
        if(!grants.permits(request))throw hidden();return result;
    }

    /** Existing 005 report/history views. No extra HTTP operation and no G5 projection mutation. */
    public Map<String,Object> view(CurrentServiceGrants.VerifiedRequest request,int limit,String cursor) {
        ownBoundary();if(request.target().operation()!=ServiceOperation.WORK_PREVIEW||!grants.permits(request))throw hidden();
        if(limit<1||limit>20)throw schema();var scope=gateway(request);
        return reads.execute(tx->{String root=root(scope,false);Instant before=null;String beforeId=null;
            if(cursor!=null)try{String[] p=new String(Base64.getUrlDecoder().decode(cursor),StandardCharsets.US_ASCII).split("\\|",-1);
                if(p.length!=3||!p[0].equals(root))throw schema();before=Instant.parse(p[1]);beforeId=UUID.fromString(p[2]).toString();
            }catch(RuntimeException invalid){throw schema();}
            var parameters=new ArrayList<Object>();parameters.add(root);String page="";
            if(before!=null){page=" AND (created_at<? OR (created_at=? AND id<?))";parameters.add(Timestamp.from(before));parameters.add(Timestamp.from(before));parameters.add(beforeId);}parameters.add(limit+1);
            var events=jdbc.queryForList("SELECT * FROM report_sync WHERE scope_key=?"+page+" ORDER BY created_at DESC,id DESC LIMIT ?",parameters.toArray());
            boolean more=events.size()>limit;var selected=events.stream().limit(limit).toList();
            var commands=jdbc.queryForList("SELECT * FROM report_sync WHERE scope_key=? AND record_kind='COMMAND' ORDER BY created_at,id",root);
            var current=jdbc.queryForList("SELECT * FROM report_sync WHERE scope_key=? AND record_kind='CURRENT' ORDER BY revision_no DESC,entity_version DESC LIMIT 1",root);
            var result=new LinkedHashMap<String,Object>();result.put("caseId",scope.caseId());result.put("weekStart",scope.requestedWeek());result.put("commands",commands.stream().map(this::commandBody).toList());
            result.put("history",selected.stream().map(this::publicEvent).toList());result.put("current",current.isEmpty()?null:publicEvent(current.getFirst()));result.put("hasMore",more);
            result.put("nextCursor",more?Base64.getUrlEncoder().withoutPadding().encodeToString((root+"|"+instant(selected.getLast().get("created_at"))+"|"+selected.getLast().get("id")).getBytes(StandardCharsets.US_ASCII)):null);
            if(!grants.permits(request))throw hidden();return result;
        });
    }

    private Result reserve(String root,CurrentServiceGrants.GatewayScope scope,JsonNode b) {
        UUID command=id(b,"commandId"),snapshot=id(b,"snapshotId");long version=positive(b,"snapshotVersion");String action=text(b,"action");UUID target=nullableId(b,"targetReportId");Long expected=nullableVersion(b,"expectedReportVersion");
        if(!Set.of("CREATE","UPDATE_DRAFT").contains(action)||action.equals("CREATE")&&(target!=null||expected!=null)||action.equals("UPDATE_DRAFT")&&(target==null||expected==null))throw schema();
        long attemptLong=positive(b,"dispatchAttempt");if(attemptLong>3)throw conflict("DF_RETRY_EXHAUSTED");int attempt=(int)attemptLong;long expectedVersion=nonnegative(b,"expectedCommandVersion");String key="COMMAND:"+command;checkKey(b,key);
        var snapshots=jdbc.queryForList("SELECT * FROM confirmed_weekly_snapshot WHERE scope_key=? AND id=? AND snapshot_version=? FOR SHARE",root,snapshot.toString(),version);
        if(snapshots.size()!=1)throw hidden();var frozen=snapshots.getFirst();
        if(!"REPORT_READY".equals(frozen.get("snapshot_kind")))throw new IngestionFailure(422,"DF_REQUIRED_VALUE","DECISION_ONLY_SNAPSHOT");
        if(!scope.subjectId().toString().equals(frozen.get("confirmed_by"))||!scope.requestedWeek().toString().equals(frozen.get("week_start").toString()))throw hidden();
        var canonical=commandPayload(root,scope,b,frozen);
        String hash=json.hash(json.mapper.valueToTree(canonical));var rows=jdbc.queryForList("SELECT * FROM report_sync WHERE scope_key=? AND sync_key=? FOR UPDATE",root,key);
        if(!rows.isEmpty()){var old=rows.getFirst();equalHash(old,hash);int oldAttempt=((Number)old.get("attempt_count")).intValue();long oldVersion=number(old,"version");
            if(attempt<=oldAttempt)return new Result(200,commandBody(old));
            if(attempt!=oldAttempt+1||expectedVersion!=oldVersion||"DELIVERED".equals(old.get("command_state"))||!clock.instant().isBefore(instant(old.get("created_at")).plus(Duration.ofHours(24))))throw conflict("DF_COMMAND_CONFLICT");
            int changed=jdbc.update("UPDATE report_sync SET attempt_count=?,version=version+1,updated_at=UTC_TIMESTAMP(6) WHERE id=? AND version=? AND attempt_count=?",attempt,old.get("id"),expectedVersion,oldAttempt);
            if(changed!=1)throw conflict("DF_COMMAND_CONFLICT");audit(root,scope,"HANDOFF_ATTEMPT_RESERVED",command);return new Result(200,commandBody(jdbc.queryForMap("SELECT * FROM report_sync WHERE id=?",old.get("id"))));
        }
        if(attempt!=1||expectedVersion!=0)throw conflict("DF_COMMAND_CONFLICT");
        var current=jdbc.queryForMap("SELECT candidate_version,mapping_version,link_version,coverage_version,rule_version FROM source_connection WHERE id=?",root);JsonNode applied=tree(frozen.get("applied_vector"));
        for(var field:Map.of("candidateVersion","candidate_version","mappingVersion","mapping_version","linkVersion","link_version","coverageVersion","coverage_version","ruleVersion","rule_version").entrySet())
            if(!applied.path(field.getKey()).asString().equals(current.get(field.getValue()).toString()))throw conflict("DF_STALE_SNAPSHOT");
        UUID row=UUID.randomUUID();jdbc.update("""
            INSERT INTO report_sync(id,scope_key,record_kind,snapshot_id,snapshot_version,sync_key,payload_hash,
            command_id,command_state,action,expected_report_id,expected_report_version,attempt_count)
            VALUES (?,?,'COMMAND',?,?,?,?,?,'REQUESTED',?,?,?,1)
            """,row.toString(),root,snapshot.toString(),version,key,hash,command.toString(),action,target==null?null:target.toString(),expected);
        audit(root,scope,"HANDOFF_COMMAND_REQUESTED",command);return new Result(201,commandBody(jdbc.queryForMap("SELECT * FROM report_sync WHERE id=?",row.toString())));
    }

    private Result delivery(String root,CurrentServiceGrants.GatewayScope scope,JsonNode b) {
        UUID command=id(b,"commandId");String key="DELIVERY:"+command;checkKey(b,key);JsonNode d=b.path("delivery");
        fields(d,Set.of("commandId","snapshotId","snapshotVersion","reportId","caseId","weekStart","revisionNo","entityVersion","reportState","projection","receiptRecordedAt"));
        if(!id(d,"commandId").equals(command)||!id(d,"caseId").equals(scope.caseId())||!week(d).equals(scope.requestedWeek())||!"DRAFT".equals(text(d,"reportState")))throw hidden();
        var commands=jdbc.queryForList("SELECT * FROM report_sync WHERE scope_key=? AND sync_key=? FOR UPDATE",root,"COMMAND:"+command);if(commands.size()!=1)throw hidden();var parent=commands.getFirst();
        if(!id(d,"snapshotId").toString().equals(parent.get("snapshot_id"))||positive(d,"snapshotVersion")!=number(parent,"snapshot_version"))throw conflict("DF_IDEMPOTENCY_CONFLICT");
        var frozen=jdbc.queryForMap("SELECT * FROM confirmed_weekly_snapshot WHERE scope_key=? AND id=? FOR SHARE",root,parent.get("snapshot_id"));JsonNode p=projection(d);
        if(!text(p,"completedWork").equals(frozen.get("completed_work"))||!text(p,"difficulties").equals(frozen.get("difficulties"))||!text(p,"nextPlan").equals(frozen.get("next_plan"))||!p.path("evidenceFileIds").equals(tree(frozen.get("evidence_file_ids"))))throw conflict("DF_PROJECTION_MISMATCH");
        String hash=json.hash(d);if(existing(root,key,hash)!=null)return new Result(200,ack(root,key,command));UUID report=id(d,"reportId");
        if(parent.get("expected_report_id")!=null&&!report.toString().equals(parent.get("expected_report_id")))throw conflict("DF_IDEMPOTENCY_CONFLICT");
        if("CREATE".equals(parent.get("action"))&&p.path("evidenceFileIds").size()!=0)throw conflict("DF_PROJECTION_MISMATCH");
        insertContent(root,"DELIVERY",key,hash,command,parent.get("id").toString(),UUID.fromString(parent.get("snapshot_id").toString()),number(parent,"snapshot_version"),report,positive(d,"revisionNo"),positive(d,"entityVersion"),"DRAFT",p,null,null,null,null,requiredInstant(d,"receiptRecordedAt"),null);
        jdbc.update("UPDATE report_sync SET command_state='DELIVERED',version=version+1,updated_at=UTC_TIMESTAMP(6) WHERE id=?",parent.get("id"));audit(root,scope,"HANDOFF_DELIVERY_RECORDED",command);return new Result(201,ack(root,key,command));
    }

    private Result observation(String root,CurrentServiceGrants.GatewayScope scope,JsonNode b,String kind) {
        if(!Set.of("CURRENT","SUBMITTED","REVIEW").contains(kind))throw schema();UUID report=id(b,"reportId");long revision=positive(b,"revisionNo"),version=positive(b,"entityVersion");String state=text(b,"sourceState");
        if(!Set.of("DRAFT","SUBMITTED","REVIEWED").contains(state)||kind.equals("SUBMITTED")&&!state.equals("SUBMITTED")||kind.equals("REVIEW")&&!state.equals("REVIEWED"))throw schema();
        requireLinked(root,report);String key=kind+":"+report+":"+revision+":"+version+":v1";checkKey(b,key);JsonNode p=projection(b);Instant captured=requiredInstant(b,"capturedAt");
        Instant submitted=nullableInstant(b,"submittedAt"),reviewed=nullableInstant(b,"reviewedAt");UUID reviewer=nullableId(b,"reviewerUserId");String comment=nullableText(b,"reviewComment");
        if(state.equals("DRAFT")&&(submitted!=null||reviewed!=null||reviewer!=null||comment!=null)||state.equals("SUBMITTED")&&(submitted==null||reviewed!=null||reviewer!=null||comment!=null)||state.equals("REVIEWED")&&(submitted==null||reviewed==null||reviewer==null||comment==null||comment.isBlank()||comment.codePointCount(0,comment.length())>2000||reviewed.isBefore(submitted)))throw schema();
        var semantic=b.deepCopy();((tools.jackson.databind.node.ObjectNode)semantic).remove("capturedAt");String hash=json.hash(semantic);if(existing(root,key,hash)!=null)return new Result(200,ack(root,key,null));
        insertContent(root,kind,key,hash,null,null,null,null,report,revision,version,state,p,submitted,reviewed,reviewer,comment,null,captured);audit(root,scope,"REPORT_OBSERVATION_RECORDED",report);return new Result(201,ack(root,key,null));
    }

    private Result failure(String root,CurrentServiceGrants.GatewayScope scope,JsonNode b) {
        String anchor=text(b,"failureAnchor"),stage=text(b,"stage"),outcome=text(b,"effectOutcome"),code=text(b,"errorCode");UUID command=nullableId(b,"commandId"),refresh=nullableId(b,"refreshId"),report=nullableId(b,"reportId");long attempt=positive(b,"logicalAttempt");String parent=null;
        if(attempt>3||code.isEmpty()||code.length()>64||!Set.of("COMMITTED","NOT_COMMITTED","UNVERIFIED").contains(outcome))throw schema();
        if(anchor.equals("C")){if(command==null||refresh!=null||!Set.of("PREPARE_DISPATCH","WRITER","DELIVERY_OBSERVATION").contains(stage))throw schema();var rows=jdbc.queryForList("SELECT id FROM report_sync WHERE scope_key=? AND record_kind='COMMAND' AND command_id=?",root,command.toString());if(rows.size()!=1)throw hidden();parent=rows.getFirst().get("id").toString();}
        else if(!anchor.equals("R")||refresh==null||command!=null||!Set.of("REPORT_READ","REVIEW_READ","REFRESH_OBSERVATION").contains(stage))throw schema();
        if(report!=null&&command==null)requireLinked(root,report);String key="FAIL:"+anchor+":"+(command==null?refresh:command)+":"+stage+":"+attempt;checkKey(b,key);String hash=json.hash(b);if(existing(root,key,hash)!=null)return new Result(200,ack(root,key,command));
        jdbc.update("""
            INSERT INTO report_sync(id,scope_key,record_kind,parent_sync_id,sync_key,payload_hash,command_id,
            report_ref,failure_anchor,refresh_id,stage,logical_attempt,error_code,effect_outcome)
            VALUES (?,?,'SYNC_FAILURE',?,?,?,?,?,?,?,?,?,?,?)
            """,UUID.randomUUID().toString(),root,parent,key,hash,command==null?null:command.toString(),report==null?null:report.toString(),anchor,refresh==null?null:refresh.toString(),stage,attempt,code,outcome);
        audit(root,scope,"REPORT_SYNC_FAILURE_RECORDED",command==null?refresh:command);return new Result(201,ack(root,key,command));
    }

    private void insertContent(String root,String kind,String key,String hash,UUID command,String parent,UUID snapshot,Long snapshotVersion,UUID report,long revision,long version,String state,JsonNode p,Instant submitted,Instant reviewed,UUID reviewer,String comment,Instant receipt,Instant captured) {
        jdbc.update("""
            INSERT INTO report_sync(id,scope_key,record_kind,parent_sync_id,snapshot_id,snapshot_version,sync_key,payload_hash,
            command_id,report_ref,revision_no,entity_version,source_state,completed_work,difficulties,next_plan,evidence_file_ids,
            reviewer_ref,review_comment,submitted_at,reviewed_at,receipt_recorded_at,captured_at,last_successful_sync_at)
            VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,UTC_TIMESTAMP(6))
            """,UUID.randomUUID().toString(),root,kind,parent,snapshot==null?null:snapshot.toString(),snapshotVersion,key,hash,command==null?null:command.toString(),report.toString(),revision,version,state,text(p,"completedWork"),text(p,"difficulties"),text(p,"nextPlan"),json.write(p.path("evidenceFileIds")),reviewer==null?null:reviewer.toString(),comment,timestamp(submitted),timestamp(reviewed),timestamp(receipt),timestamp(captured));
    }
    private Map<String,Object> commandBody(Map<String,Object> row) {
        var out=new LinkedHashMap<String,Object>();out.put("commandId",row.get("command_id"));out.put("commandVersion",row.get("version"));out.put("dispatchAttempt",row.get("attempt_count"));out.put("commandState",row.get("command_state"));out.put("snapshotId",row.get("snapshot_id"));out.put("snapshotVersion",row.get("snapshot_version"));out.put("action",row.get("action"));out.put("targetReportId",row.get("expected_report_id"));out.put("expectedReportVersion",row.get("expected_report_version"));out.put("payloadHash",row.get("payload_hash"));out.put("reservedAt",instant(row.get("created_at")));out.put("deadline",instant(row.get("created_at")).plus(Duration.ofHours(24)));
        var delivery=jdbc.queryForList("SELECT * FROM report_sync WHERE scope_key=? AND sync_key=?",row.get("scope_key"),"DELIVERY:"+row.get("command_id"));out.put("delivery",delivery.isEmpty()?null:publicEvent(delivery.getFirst()));return out;
    }
    private Map<String,Object> publicEvent(Map<String,Object> row) {
        var out=new LinkedHashMap<String,Object>();for(var p:Map.of("recordKind","record_kind","observationKey","sync_key","commandId","command_id","reportId","report_ref","snapshotId","snapshot_id","snapshotVersion","snapshot_version","revisionNo","revision_no","entityVersion","entity_version","sourceState","source_state").entrySet())out.put(p.getKey(),row.get(p.getValue()));
        out.put("projection",row.get("completed_work")==null?null:Map.of("completedWork",row.get("completed_work"),"difficulties",row.get("difficulties"),"nextPlan",row.get("next_plan"),"evidenceFileIds",tree(row.get("evidence_file_ids"))));
        for(var p:Map.of("submittedAt","submitted_at","reviewedAt","reviewed_at","receiptRecordedAt","receipt_recorded_at","capturedAt","captured_at").entrySet())out.put(p.getKey(),row.get(p.getValue())==null?null:instant(row.get(p.getValue())));
        out.put("reviewerUserId",row.get("reviewer_ref"));out.put("reviewComment",row.get("review_comment"));out.put("errorCode",row.get("error_code"));out.put("effectOutcome",row.get("effect_outcome"));return out;
    }
    private Map<String,Object> existing(String root,String key,String hash){var rows=jdbc.queryForList("SELECT * FROM report_sync WHERE scope_key=? AND sync_key=?",root,key);if(rows.isEmpty())return null;equalHash(rows.getFirst(),hash);return rows.getFirst();}
    private void requireLinked(String root,UUID report){if(jdbc.queryForObject("SELECT COUNT(*) FROM report_sync WHERE scope_key=? AND report_ref=? AND record_kind='DELIVERY'",Long.class,root,report.toString())<1)throw hidden();}
    private String root(CurrentServiceGrants.GatewayScope g,boolean lock){var rows=jdbc.queryForList("SELECT id FROM source_connection WHERE id=scope_key AND kind='CASE_SCOPE' AND state='ACTIVE' AND subject_ref=? AND case_ref=? AND term_ref=? AND school_ref=? AND enterprise_ref=? AND week_start=?"+(lock?" FOR UPDATE":" FOR SHARE"),String.class,g.subjectId().toString(),g.caseId().toString(),g.termId().toString(),g.schoolId().toString(),g.enterpriseId().toString(),g.requestedWeek());if(rows.size()!=1)throw hidden();return rows.getFirst();}
    private void audit(String root,CurrentServiceGrants.GatewayScope scope,String event,UUID ref){jdbc.update("INSERT INTO audit_log(id,scope_key,event_key,event_type,actor_type,actor_ref,resource_kind,resource_ref,correlation_id,event_at,outcome) VALUES (?,?,?,?,'USER',?,'REPORT_SYNC',?,?,UTC_TIMESTAMP(6),'SUCCESS')",UUID.randomUUID().toString(),root,UUID.randomUUID().toString(),event,scope.subjectId().toString(),ref.toString(),UUID.randomUUID().toString());}
    private void authorize(CurrentServiceGrants.VerifiedRequest r,boolean write){if(!access.permits(r,write))throw hidden();}
    private static CurrentServiceGrants.GatewayScope gateway(CurrentServiceGrants.VerifiedRequest r){if(r==null||!(r.scope() instanceof CurrentServiceGrants.GatewayScope g)||g.requestedWeek()==null)throw hidden();return g;}
    private JsonNode tree(Object value){return json.tree(value.toString().getBytes(StandardCharsets.UTF_8));}
    private static void ownBoundary(){if(TransactionSynchronizationManager.isActualTransactionActive())throw IngestionFailure.unavailable();}
    private static void equalHash(Map<String,Object> row,String hash){if(!hash.equals(row.get("payload_hash")))throw conflict("DF_IDEMPOTENCY_CONFLICT");}
    private static void checkKey(JsonNode b,String key){if(!key.equals(text(b,"observationKey")))throw schema();}
    private Map<String,Object> ack(String root,String key,UUID command){var out=new LinkedHashMap<String,Object>();out.put("observationKey",key);out.put("state","RECORDED");out.put("commandId",command);var rows=jdbc.queryForList("SELECT last_successful_sync_at FROM report_sync WHERE scope_key=? AND sync_key=?",root,key);if(rows.size()!=1)throw IngestionFailure.unavailable();Object at=rows.getFirst().get("last_successful_sync_at");out.put("lastSuccessfulSyncAt",at==null?null:instant(at));return out;}
    /** Same immutable tree as native Prepared.canonicalPayload; neither observation time nor attempt is hashed. */
    Map<String,Object> commandPayload(String root,CurrentServiceGrants.GatewayScope scope,JsonNode b,Map<String,Object> frozen){
        var p=new LinkedHashMap<String,Object>();p.put("actorId",scope.subjectId());p.put("scopeKey",root);p.put("termId",scope.termId());p.put("schoolId",scope.schoolId());p.put("enterpriseId",scope.enterpriseId());p.put("caseId",scope.caseId());p.put("weekStart",scope.requestedWeek());
        p.put("commandId",id(b,"commandId"));p.put("snapshotId",id(b,"snapshotId"));p.put("snapshotVersion",positive(b,"snapshotVersion"));p.put("action",text(b,"action"));p.put("targetReportId",nullableId(b,"targetReportId"));p.put("expectedReportVersion",nullableVersion(b,"expectedReportVersion"));
        p.put("projection",Map.of("completedWork",frozen.get("completed_work"),"difficulties",frozen.get("difficulties"),"nextPlan",frozen.get("next_plan"),"evidenceFileIds",tree(frozen.get("evidence_file_ids"))));return p;
    }
    public static JsonNode projection(JsonNode b){JsonNode p=b.path("projection");fields(p,Set.of("completedWork","difficulties","nextPlan","evidenceFileIds"));String work=text(p,"completedWork"),d=text(p,"difficulties"),plan=text(p,"nextPlan");if(work.isBlank()||plan.isBlank()||work.codePointCount(0,work.length())>10000||d.codePointCount(0,d.length())>5000||plan.codePointCount(0,plan.length())>5000||!p.path("evidenceFileIds").isArray()||p.path("evidenceFileIds").size()>20)throw schema();Set<UUID> unique=new HashSet<>();for(JsonNode id:p.path("evidenceFileIds"))if(!unique.add(uuid(id)))throw schema();return p;}
    public static void fields(JsonNode b,Set<String> allowed){if(!b.isObject()||b.propertyNames().stream().anyMatch(k->!allowed.contains(k)))throw schema();}
    public static String text(JsonNode b,String field){JsonNode n=b.path(field);if(!n.isString())throw schema();return n.asString();}
    public static UUID id(JsonNode b,String field){return uuid(b.path(field));}
    private static UUID uuid(JsonNode n){if(!n.isString())throw schema();try{String s=n.asString();UUID id=UUID.fromString(s);if(s.length()!=36||!id.toString().equalsIgnoreCase(s))throw schema();return id;}catch(IllegalArgumentException e){throw schema();}}
    private static UUID nullableId(JsonNode b,String f){return b.path(f).isMissingNode()||b.path(f).isNull()?null:id(b,f);}
    private static String nullableText(JsonNode b,String f){return b.path(f).isMissingNode()||b.path(f).isNull()?null:text(b,f);}
    private static Instant nullableInstant(JsonNode b,String f){String s=nullableText(b,f);try{return s==null?null:Instant.parse(s);}catch(DateTimeException e){throw schema();}}
    private static Instant requiredInstant(JsonNode b,String f){try{return Instant.parse(text(b,f));}catch(DateTimeException invalid){throw schema();}}
    private static Long nullableVersion(JsonNode b,String f){return b.path(f).isMissingNode()||b.path(f).isNull()?null:positive(b,f);}
    public static long nonnegative(JsonNode b,String f){JsonNode n=b.path(f);if(!n.isIntegralNumber()||!n.toString().matches("0|[1-9][0-9]{0,15}"))throw schema();long v=n.asLong();if(v>MAX_VERSION)throw schema();return v;}
    public static long positive(JsonNode b,String f){long n=nonnegative(b,f);if(n<1)throw schema();return n;}
    private static LocalDate week(JsonNode b){try{LocalDate d=LocalDate.parse(text(b,"weekStart"));if(d.getDayOfWeek().getValue()!=1)throw schema();return d;}catch(DateTimeException e){throw schema();}}
    private static long number(Map<String,Object> row,String k){return ((Number)row.get(k)).longValue();}
    private static Instant instant(Object v){return v instanceof Timestamp t?t.toInstant():v instanceof LocalDateTime d?d.toInstant(ZoneOffset.UTC):(Instant)v;}
    private static Timestamp timestamp(Instant v){return v==null?null:Timestamp.from(v);}
    private static IngestionFailure schema(){return IngestionFailure.schema();}
    private static IngestionFailure hidden(){return new IngestionFailure(404,"DF_PERMISSION_DENIED");}
    private static IngestionFailure conflict(String code){return new IngestionFailure(409,code);}
}
