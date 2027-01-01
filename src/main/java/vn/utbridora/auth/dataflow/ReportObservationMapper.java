package vn.utbridora.auth.dataflow;

import java.time.*;
import java.util.*;
import vn.utbridora.auth.modules.internship.api.ReportDtos.*;
import static vn.utbridora.auth.dataflow.DataflowG6Contracts.*;
import static vn.utbridora.auth.operations.WorkflowValues.failure;

/** G6-T005/T007 DTO adapter. Read times never form observation identities. */
public final class ReportObservationMapper {
    private ReportObservationMapper(){}
    public static Map<String,Object> reportView(ReportDto report,ReportReviewDto review){
        // Use the same exact revision-pair validation as a CURRENT observation.
        observation("CURRENT",report,review,report.dueAt());var b=new LinkedHashMap<String,Object>();b.put("reportId",report.reportId());b.put("revisionNo",report.revisionNo());b.put("entityVersion",report.version());b.put("state",report.state().name());b.put("projection",Projection.from(report));b.put("review",review==null?null:Map.of("comment",review.comment(),"reviewedAt",review.reviewedAt()));return b;
    }
    public static Map<String,Object> observation(String kind,ReportDto r,ReportReviewDto review,Instant capturedAt) {
        if(!Set.of("CURRENT","SUBMITTED","REVIEW").contains(kind)||kind.equals("SUBMITTED")&&!r.state().name().equals("SUBMITTED")||kind.equals("REVIEW")&&!r.state().name().equals("REVIEWED"))throw failure(409,"DF_OBSERVATION_CONFLICT");
        if(r.state().name().equals("REVIEWED")&&(review==null||!review.reportId().equals(r.reportId())||review.revisionNo()!=r.revisionNo()||!review.reviewedAt().equals(r.reviewedAt())))throw failure(409,"DF_OBSERVATION_CONFLICT");
        if(!r.state().name().equals("REVIEWED")&&review!=null)throw failure(409,"DF_OBSERVATION_CONFLICT");
        var b=new LinkedHashMap<String,Object>();b.put("recordKind",kind);b.put("observationKey",kind+":"+r.reportId()+":"+r.revisionNo()+":"+r.version()+":v1");b.put("caseId",r.caseId());b.put("weekStart",r.weekStart());b.put("reportId",r.reportId());b.put("revisionNo",r.revisionNo());b.put("entityVersion",r.version());b.put("sourceState",r.state().name());b.put("projection",Projection.from(r));b.put("submittedAt",r.submittedAt());b.put("reviewedAt",r.reviewedAt());b.put("reviewerUserId",review==null?null:review.reviewerUserId());b.put("reviewComment",review==null?null:review.comment());b.put("capturedAt",capturedAt);return b;
    }
    public static Map<String,Object> delivery(Receipt r,Instant at){var b=new LinkedHashMap<String,Object>();b.put("recordKind","DELIVERY");b.put("observationKey","DELIVERY:"+r.commandId());b.put("caseId",r.caseId());b.put("weekStart",r.weekStart());b.put("commandId",r.commandId());b.put("delivery",r);b.put("capturedAt",at);return b;}
}
