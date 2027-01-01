package vn.utbridora.auth.dataflow;

import jakarta.servlet.http.HttpServletRequest;
import java.time.*;
import java.util.*;
import org.springframework.security.core.Authentication;
import tools.jackson.core.StreamReadFeature;
import tools.jackson.core.json.JsonFactory;
import tools.jackson.databind.*;
import tools.jackson.databind.json.JsonMapper;
import vn.utbridora.auth.modules.internship.api.ReportDtos.*;
import vn.utbridora.auth.modules.internship.application.WeeklyReportService;
import vn.utbridora.auth.operations.*;
import static vn.utbridora.auth.dataflow.DataflowG6Contracts.*;
import static vn.utbridora.auth.operations.WorkflowValues.failure;

/** Original G6-T001–005: 003/004 orchestration; HTTP outside native transactions. */
public final class DataflowG6GatewayService {
    public record Result(int status,Map<String,Object> body) {}
    public record Refresh(UUID caseId,LocalDate weekStart,UUID refreshId,UUID commandId,UUID reportId,Integer revisionNo,Integer beforeRevisionNo) {}
    private final DataflowG6Boundary boundary;private final DataflowG5GatewayBoundary snapshots;private final DataflowG4NativeBoundary reads;private final DataflowG6HttpPort port;
    private final ReportHandoffFacade writer;private final ReportHandoffRecovery recovery;private final WeeklyReportService reports;private final Clock clock;
    private final JsonMapper json=JsonMapper.builder(JsonFactory.builder().enable(StreamReadFeature.STRICT_DUPLICATE_DETECTION).build()).enable(DeserializationFeature.FAIL_ON_TRAILING_TOKENS).build();
    public DataflowG6GatewayService(DataflowG6Boundary boundary,DataflowG5GatewayBoundary snapshots,DataflowG4NativeBoundary reads,DataflowG6HttpPort port,ReportHandoffFacade writer,ReportHandoffRecovery recovery,WeeklyReportService reports,Clock clock){this.boundary=boundary;this.snapshots=snapshots;this.reads=reads;this.port=port;this.writer=writer;this.recovery=recovery;this.reports=reports;this.clock=clock;}

    public Result handoff(HttpServletRequest request,Authentication actor,Handoff h) {
        var selected=new DataflowScopeAdapter.RequestedScope(h.caseId(),h.weekStart());var current=boundary.current(request,selected,true);
        JsonNode overview=overview(request,selected),existing=find(overview,h.commandId());boolean newCommand=existing==null;
        if(existing!=null)checkBinding(h,existing);
        int attempt=existing==null?1:integer(existing,"dispatchAttempt");long commandVersion=existing==null?0:positive(existing,"commandVersion");
        JsonNode reservation=reserve(request,selected,h,attempt,commandVersion);Prepared prepared=prepare(request,selected,h,current,overview,reservation);
        Runnable guard=()->boundary.recheck(request,selected,true,current);var outcome=recovery.read(prepared,positive(reservation,"commandVersion"),guard);Receipt receipt;boolean replay=false;
        if(outcome.outcome()==ScopedLedgerReadAdapter.Outcome.COMMITTED) {
            if(outcome.responseJson()==null)return pending(true,"HISTORICAL_EFFECT_ONLY",h.commandId(),outcome.effectRef());
            receipt=json.readValue(outcome.responseJson(),Receipt.class);verifyReceipt(h,receipt);replay=true;
        } else {
            if(outcome.outcome()!=ScopedLedgerReadAdapter.Outcome.NOT_COMMITTED)return pending(null,outcome.reason(),h.commandId(),null);
            if(!newCommand){if(attempt>=3)throw failure(409,"DF_RETRY_EXHAUSTED");reservation=reserve(request,selected,h,attempt+1,positive(reservation,"commandVersion"));if(integer(reservation,"dispatchAttempt")!=attempt+1)throw failure(409,"DF_COMMAND_CONFLICT");if(!OperationLedger.payloadHash(prepared.canonicalPayload()).equals(string(reservation,"payloadHash")))throw failure(409,"DF_IDEMPOTENCY_CONFLICT");}
            guard.run();try{var dispatched=writer.dispatch(actor,prepared,guard);receipt=dispatched.receipt();replay=!dispatched.performed();}catch(OperationFailure known){throw known;}catch(RuntimeException uncertain){recordFailure(request,selected,h,integer(reservation,"dispatchAttempt"),"WRITER","WRITER_OUTCOME_UNVERIFIED","UNVERIFIED",null);return pending(null,"WRITER_OUTCOME_UNVERIFIED",h.commandId(),null);}
        }
        return deliver(request,selected,h,receipt,replay,integer(reservation,"dispatchAttempt"));
    }

    private Result deliver(HttpServletRequest request,DataflowScopeAdapter.RequestedScope scope,Handoff h,Receipt receipt,boolean replay,int attempt) {
        try{post(request,scope,false,ReportObservationMapper.delivery(receipt,clock.instant()));}
        catch(OperationFailure e){if(Set.of(401,403,404).contains(e.status))throw e;recordFailure(request,scope,h,attempt,"DELIVERY_OBSERVATION","DELIVERY_OBSERVATION_FAILED","COMMITTED",receipt.reportId());return pending(true,"SYNC_PENDING",h.commandId(),receipt.reportId());}
        var b=new LinkedHashMap<String,Object>();b.put("status","DELIVERED");b.put("committed",true);b.put("receipt",receipt);b.put("reportUrl","/thuc-tap/bao-cao-danh-gia");return new Result(h.action().equals("CREATE")&&!replay?201:200,b);
    }

    public Result refresh(HttpServletRequest request,Authentication actor,Refresh input) {
        if(input.caseId()==null||input.weekStart()==null||input.weekStart().getDayOfWeek().getValue()!=1||input.revisionNo()!=null&&input.revisionNo()<1||input.beforeRevisionNo()!=null&&input.beforeRevisionNo()<1||input.revisionNo()!=null&&input.beforeRevisionNo()!=null)throw failure(400,"SCHEMA_VALIDATION");
        var selected=new DataflowScopeAdapter.RequestedScope(input.caseId(),input.weekStart());var before=boundary.current(request,selected,false);Runnable guard=()->boundary.recheck(request,selected,false,before);
        UUID refresh=input.refreshId()==null?UUID.randomUUID():input.refreshId();JsonNode overview=overview(request,selected);
        JsonNode command=input.commandId()!=null?find(overview,input.commandId()):input.reportId()!=null?findReport(overview,input.reportId()):latestCommand(overview);
        if(input.commandId()!=null&&command==null)throw failure(404,"RESOURCE_NOT_FOUND");
        UUID reportId;String commitOutcome="UNVERIFIED",sync="SYNCED";Map<String,Object> recoveryInfo=null;JsonNode delivery=command==null?null:command.path("delivery");
        if(command!=null){var h=command(command,input.caseId(),input.weekStart());var prepared=prepare(request,selected,h,before,overview,command);var outcome=recovery.read(prepared,positive(command,"commandVersion"),guard);commitOutcome=outcome.outcome().name();reportId=outcome.effectRef();boolean retry=false;
            if(outcome.outcome()==ScopedLedgerReadAdapter.Outcome.NOT_COMMITTED&&integer(command,"dispatchAttempt")<3&&clock.instant().isBefore(prepared.deadline()))try{retry=DataflowG6Boundary.same(before,boundary.current(request,selected,true));}catch(OperationFailure noWrite){if(!Set.of(401,403,404).contains(noWrite.status))throw noWrite;}
            guard.run();String state=outcome.reason().equals("IN_PROGRESS")?"IN_PROGRESS":!clock.instant().isBefore(prepared.deadline())?"EXPIRED":outcome.outcome()==ScopedLedgerReadAdapter.Outcome.COMMITTED?"DELIVERED":"REQUESTED";
            recoveryInfo=Map.of("commandId",h.commandId(),"commandState",state,"observedAt",outcome.observedAt(),"retryEligible",retry,"reasonCode",outcome.reason());
            if(outcome.outcome()==ScopedLedgerReadAdapter.Outcome.COMMITTED&&outcome.responseJson()!=null){Receipt r=json.readValue(outcome.responseJson(),Receipt.class);verifyReceipt(h,r);post(request,selected,false,ReportObservationMapper.delivery(r,clock.instant()));delivery=json.valueToTree(r);}
            else if(outcome.outcome()==ScopedLedgerReadAdapter.Outcome.COMMITTED&&(delivery==null||delivery.isNull()||delivery.isMissingNode()))sync="SYNC_PENDING";
            if(reportId==null&&h.targetReportId()!=null)reportId=h.targetReportId();
            if(outcome.outcome()==ScopedLedgerReadAdapter.Outcome.UNVERIFIED)sync="UNVERIFIED";
            if(reportId==null){boolean noReport=outcome.outcome()==ScopedLedgerReadAdapter.Outcome.NOT_COMMITTED&&h.action().equals("CREATE");return refreshResponse(noReport?200:202,refresh,null,List.of(),noReport,null,"UNVERIFIED",noReport?"SYNC_PENDING":"UNVERIFIED",commitOutcome,"NONE",recoveryInfo,null);}
        }else{
            reportId=recovery.findReport(before.scope(),guard);
            if(input.reportId()!=null&&!input.reportId().equals(reportId))throw failure(404,"RESOURCE_NOT_FOUND");
            if(reportId==null)return refreshResponse(200,refresh,null,List.of(),true,null,"UNVERIFIED","SYNCED","UNVERIFIED","NONE",null,null);
        }
        if(input.reportId()!=null&&!input.reportId().equals(reportId))throw failure(404,"RESOURCE_NOT_FOUND");
        guard.run();ReportDto current=reports.read(actor,reportId,new ReportReadQuery(null));checkReport(input,current);ReportReviewDto review=review(actor,current);guard.run();
        boolean linked=delivery!=null&&!delivery.isNull()&&!delivery.isMissingNode();
        Instant successful=null;
        if(linked){JsonNode ack=post(request,selected,false,ReportObservationMapper.observation("CURRENT",current,review,clock.instant()));successful=ack.path("lastSuccessfulSyncAt").isString()?Instant.parse(ack.path("lastSuccessfulSyncAt").asString()):null;if(current.state().name().equals("SUBMITTED"))post(request,selected,false,ReportObservationMapper.observation("SUBMITTED",current,null,clock.instant()));if(review!=null)post(request,selected,false,ReportObservationMapper.observation("REVIEW",current,review,clock.instant()));}
        var history=new ArrayList<Map<String,Object>>();int start=input.revisionNo()!=null?input.revisionNo():input.beforeRevisionNo()==null?current.revisionNo():Math.min(current.revisionNo(),input.beforeRevisionNo()-1);int next=start;
        while(next>=1&&history.size()<20){ReportDto old=next==current.revisionNo()?current:reports.read(actor,reportId,new ReportReadQuery(next));checkReport(input,old);ReportReviewDto oldReview=next==current.revisionNo()?review:review(actor,old);guard.run();if(linked&&oldReview!=null)post(request,selected,false,ReportObservationMapper.observation("REVIEW",old,oldReview,clock.instant()));var view=new LinkedHashMap<String,Object>(ReportObservationMapper.reportView(old,oldReview));view.put("comparison",comparison(delivery,old));history.add(view);next--;if(input.revisionNo()!=null)break;}
        ReportDto checked=reports.read(actor,reportId,new ReportReadQuery(null));if(!checked.equals(current))throw failure(409,"DF_REPORT_VERSION_CONFLICT");guard.run();boolean complete=input.revisionNo()!=null||next<1;Integer cursor=complete||history.isEmpty()?null:((Number)history.getLast().get("revisionNo")).intValue();
        boolean newRevision=input.revisionNo()!=null&&input.revisionNo()<current.revisionNo()||delivery!=null&&!delivery.isNull()&&!delivery.isMissingNode()&&delivery.path("revisionNo").asInt()<current.revisionNo();
        return refreshResponse(200,refresh,ReportObservationMapper.reportView(current,review),history,complete,cursor,comparison(delivery,current),sync,commitOutcome,newRevision?"NEW_REVISION_AVAILABLE":"CURRENT",recoveryInfo,successful);
    }

    private ReportReviewDto review(Authentication actor,ReportDto r){return r.state().name().equals("REVIEWED")?reports.readReview(actor,r.reportId(),new ReportReadQuery(r.revisionNo())):null;}
    private String comparison(JsonNode delivery,ReportDto report){return delivery==null||delivery.isNull()||delivery.isMissingNode()?"UNVERIFIED":projection(delivery.path("projection")).equals(Projection.from(report))?"SAME_CONTENT":"MODIFIED_IN_UTBRIDORA";}
    private static Result refreshResponse(int status,UUID id,Map<String,Object> current,List<Map<String,Object>> history,boolean complete,Integer next,String comparison,String sync,String outcome,String revision,Map<String,Object> recovery,Instant successful){var b=new LinkedHashMap<String,Object>();b.put("refreshId",id);b.put("comparison",comparison);b.put("current",current);b.put("history",history);b.put("lastSuccessfulSyncAt",successful);b.put("historyComplete",complete);b.put("nextBeforeRevisionNo",next);b.put("syncState",sync);b.put("commitOutcome",outcome);b.put("revisionStatus",revision);b.put("recovery",recovery);return new Result(status,b);}
    private static JsonNode latestCommand(JsonNode overview){JsonNode result=null;for(JsonNode c:overview.path("commands"))result=c;return result;}

    private Prepared prepare(HttpServletRequest request,DataflowScopeAdapter.RequestedScope selected,Handoff h,DataflowScopeAdapter.AuthorityProof authority,JsonNode overview,JsonNode reservation) {
        checkBinding(h,reservation);return snapshots.invoke(request,selected,"CONFIRMED_SNAPSHOT",UUID.randomUUID(),c->{JsonNode frozen=decoded(port.snapshot(c.scope(),c.correlationId(),h.snapshotId()));
            if(!h.snapshotId().equals(UUID.fromString(string(frozen,"snapshotId")))||positive(frozen,"snapshotVersion")!=h.snapshotVersion()||!h.caseId().equals(UUID.fromString(string(frozen,"caseId")))||!h.weekStart().toString().equals(string(frozen,"weekStart"))||!"REPORT_READY".equals(string(frozen,"snapshotKind"))||!frozen.path("reportReady").asBoolean()||!authority.scope().subjectId().equals(UUID.fromString(string(frozen,"confirmedBy"))))throw failure(409,"DF_SNAPSHOT_BINDING_CONFLICT");
            Projection p=projection(frozen.path("projection")),previous=null;
            if(h.action().equals("UPDATE_DRAFT"))for(JsonNode old:overview.path("commands")){JsonNode d=old.path("delivery");if(!d.isNull()&&!d.isMissingNode()&&h.targetReportId().toString().equals(d.path("reportId").asString())&&d.path("entityVersion").asLong()==h.expectedReportVersion()){Projection found=projection(d.path("projection"));if(previous!=null&&!previous.equals(found))throw failure(409,"DF_OBSERVATION_CONFLICT");previous=found;}}
            var prepared=new Prepared(h,c.root(),authority.scope(),p,Instant.parse(string(reservation,"reservedAt")),Instant.parse(string(reservation,"deadline")),previous);if(!OperationLedger.payloadHash(prepared.canonicalPayload()).equals(string(reservation,"payloadHash")))throw failure(409,"DF_IDEMPOTENCY_CONFLICT");return prepared;
        });
    }
    private JsonNode reserve(HttpServletRequest request,DataflowScopeAdapter.RequestedScope scope,Handoff h,int attempt,long version){var b=(tools.jackson.databind.node.ObjectNode)json.valueToTree(h);b.put("recordKind","COMMAND_REQUESTED").put("observationKey","COMMAND:"+h.commandId()).put("dispatchAttempt",attempt).put("expectedCommandVersion",version);JsonNode ack=post(request,scope,true,b);if(!h.commandId().equals(UUID.fromString(string(ack,"commandId")))||integer(ack,"dispatchAttempt")!=attempt)throw failure(409,"DF_COMMAND_CONFLICT");return ack;}
    private JsonNode post(HttpServletRequest request,DataflowScopeAdapter.RequestedScope scope,boolean command,Object body){JsonNode input=json.valueToTree(body);return boundary.observe(request,scope,command,c->{JsonNode ack=decoded(port.observe(c.scope(),c.correlation(),json.writeValueAsBytes(body)));if(!command&&(!"RECORDED".equals(ack.path("state").asString())||!input.path("observationKey").equals(ack.path("observationKey"))||input.hasNonNull("commandId")&&!input.path("commandId").equals(ack.path("commandId"))))throw failure(503,"DF_OBSERVATION_ACK_MISMATCH");return ack;});}
    private void recordFailure(HttpServletRequest request,DataflowScopeAdapter.RequestedScope scope,Handoff h,int attempt,String stage,String code,String outcome,UUID report){var b=new LinkedHashMap<String,Object>();b.put("recordKind","SYNC_FAILURE");b.put("observationKey","FAIL:C:"+h.commandId()+":"+stage+":"+attempt);b.put("caseId",h.caseId());b.put("weekStart",h.weekStart());b.put("commandId",h.commandId());b.put("failureAnchor","C");b.put("refreshId",null);b.put("reportId",report);b.put("stage",stage);b.put("logicalAttempt",attempt);b.put("errorCode",code);b.put("effectOutcome",outcome);try{post(request,scope,false,b);}catch(OperationFailure unavailable){if(Set.of(401,403,404).contains(unavailable.status))throw unavailable;/* Failure history itself can be pending; never claim native rollback or retry a writer here. */}}
    private JsonNode overview(HttpServletRequest request,DataflowScopeAdapter.RequestedScope scope){return DataflowG6ReadCoordinator.read(()->reads.read(request,scope,c->{try{return decoded(port.reports(c.scope(),UUID.randomUUID(),null));}catch(RuntimeException known){throw known;}catch(Exception unavailable){throw failure(503,"DF_DEPENDENCY_UNAVAILABLE");}}));}
    private JsonNode decoded(DataflowG6HttpPort.Response r){JsonNode b;try{b=json.readTree(r.bytes());if(!b.isObject())throw failure(503,"DF_DEPENDENCY_UNAVAILABLE");}catch(RuntimeException invalid){throw failure(503,"DF_DEPENDENCY_UNAVAILABLE");}if(r.status()<200||r.status()>299){String code=b.path("error").path("code").asString();if(code==null||!code.matches("[A-Z][A-Z0-9_]{0,63}"))code="DF_DEPENDENCY_UNAVAILABLE";throw failure(Set.of(400,401,403,404,409,422,429,503).contains(r.status())?r.status():503,code);}return b;}
    private Projection projection(JsonNode n){try{return json.treeToValue(n,Projection.class);}catch(RuntimeException invalid){throw failure(409,"DF_PROJECTION_MISMATCH");}}
    private static JsonNode find(JsonNode overview,UUID id){for(JsonNode c:overview.path("commands"))if(id.toString().equals(c.path("commandId").asString()))return c;return null;}
    private static JsonNode findReport(JsonNode overview,UUID report){if(report==null)return null;JsonNode found=null;for(JsonNode c:overview.path("commands"))if(report.toString().equals(c.path("delivery").path("reportId").asString()))found=c;return found;}
    private static Handoff command(JsonNode n,UUID caseId,LocalDate week){return new Handoff(caseId,week,UUID.fromString(string(n,"commandId")),UUID.fromString(string(n,"snapshotId")),positive(n,"snapshotVersion"),string(n,"action"),n.path("targetReportId").isNull()?null:UUID.fromString(string(n,"targetReportId")),n.path("expectedReportVersion").isNull()?null:positive(n,"expectedReportVersion"));}
    private static void checkBinding(Handoff h,JsonNode n){if(!h.equals(command(n,h.caseId(),h.weekStart())))throw failure(409,"DF_IDEMPOTENCY_CONFLICT");}
    private static void verifyReceipt(Handoff h,Receipt r){if(!h.commandId().equals(r.commandId())||!h.snapshotId().equals(r.snapshotId())||h.snapshotVersion()!=r.snapshotVersion()||!h.caseId().equals(r.caseId())||!h.weekStart().equals(r.weekStart())||!"DRAFT".equals(r.reportState())||h.targetReportId()!=null&&!h.targetReportId().equals(r.reportId()))throw failure(409,"DF_IDEMPOTENCY_CONFLICT");}
    private static void checkReport(Refresh f,ReportDto r){if(!f.caseId().equals(r.caseId())||!f.weekStart().equals(r.weekStart()))throw failure(404,"RESOURCE_NOT_FOUND");}
    private static String string(JsonNode n,String key){if(!n.path(key).isString())throw failure(503,"DF_DEPENDENCY_UNAVAILABLE");return n.path(key).asString();}
    private static long positive(JsonNode n,String key){var v=n.path(key);if(!v.isIntegralNumber()||!v.toString().matches("[1-9][0-9]{0,15}")||v.asLong()>9007199254740991L)throw failure(503,"DF_DEPENDENCY_UNAVAILABLE");return v.asLong();}
    private static int integer(JsonNode n,String key){long v=positive(n,key);if(v>3&&key.equals("dispatchAttempt")||v>Integer.MAX_VALUE)throw failure(503,"DF_DEPENDENCY_UNAVAILABLE");return (int)v;}
    private static Result pending(Boolean committed,String reason,UUID command,UUID report){var b=new LinkedHashMap<String,Object>();b.put("status","SYNC_PENDING");b.put("syncState","SYNC_PENDING");b.put("committed",committed);b.put("commitOutcome",committed==null?"UNVERIFIED":committed?"COMMITTED":"NOT_COMMITTED");b.put("retryEligible",false);b.put("reasonCode",reason);b.put("commandId",command);b.put("reportId",report);return new Result(202,b);}
}
