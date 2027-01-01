package vn.utbridora.auth.dataflow;

import java.time.*;
import java.util.*;
import vn.utbridora.auth.modules.internship.api.ReportDtos.ReportDto;
import static vn.utbridora.auth.operations.WorkflowValues.failure;

/** Frozen 003 binding and the native ledger's durable delivery receipt. */
public final class DataflowG6Contracts {
    private DataflowG6Contracts(){}
    public record Handoff(UUID caseId,LocalDate weekStart,UUID commandId,UUID snapshotId,long snapshotVersion,
                          String action,UUID targetReportId,Long expectedReportVersion) {
        public Handoff {
            if(caseId==null||weekStart==null||weekStart.getDayOfWeek().getValue()!=1||commandId==null||snapshotId==null
                    ||snapshotVersion<1||snapshotVersion>9007199254740991L||!Set.of("CREATE","UPDATE_DRAFT").contains(action)
                    ||action.equals("CREATE")&&(targetReportId!=null||expectedReportVersion!=null)
                    ||action.equals("UPDATE_DRAFT")&&(targetReportId==null||expectedReportVersion==null||expectedReportVersion<1||expectedReportVersion>9007199254740991L))throw failure(400,"SCHEMA_VALIDATION");
        }
    }
    public record Projection(String completedWork,String difficulties,String nextPlan,List<UUID> evidenceFileIds) {
        public Projection {var content=new vn.utbridora.auth.modules.internship.domain.WeeklyReport.Content(completedWork,difficulties,nextPlan,evidenceFileIds);
            // Reject a noncanonical projection rather than silently changing the confirmed payload.
            if(!content.completedWork().equals(completedWork)||!content.difficulties().equals(difficulties)||!content.nextPlan().equals(nextPlan)||!content.evidenceFileIds().equals(evidenceFileIds))throw failure(409,"DF_PROJECTION_MISMATCH");
            evidenceFileIds=List.copyOf(evidenceFileIds);
        }
        public static Projection from(ReportDto r){return new Projection(r.completedWork(),r.difficulties(),r.nextPlan(),r.evidenceFileIds());}
    }
    public record Receipt(UUID commandId,UUID snapshotId,long snapshotVersion,UUID reportId,UUID caseId,LocalDate weekStart,
                          int revisionNo,long entityVersion,String reportState,Projection projection,Instant receiptRecordedAt) {}
    public record Prepared(Handoff command,UUID scopeKey,DataflowScopeAdapter.VerifiedScope scope,Projection projection,
                           Instant reservedAt,Instant deadline,Projection previousDelivery) {
        public Prepared {
            Objects.requireNonNull(command);Objects.requireNonNull(scopeKey);Objects.requireNonNull(scope);Objects.requireNonNull(projection);Objects.requireNonNull(reservedAt);Objects.requireNonNull(deadline);
            if(!command.caseId().equals(scope.caseId())||!command.weekStart().equals(scope.weekStart())||!deadline.equals(reservedAt.plus(Duration.ofHours(24))))throw failure(409,"DF_COMMAND_CONFLICT");
            if(command.action().equals("CREATE")&&!projection.evidenceFileIds().isEmpty())throw failure(409,"DF_PROJECTION_MISMATCH");
        }
        public Map<String,Object> canonicalPayload() {
            var p=new LinkedHashMap<String,Object>();p.put("actorId",scope.subjectId());p.put("scopeKey",scopeKey);p.put("termId",scope.termId());p.put("schoolId",scope.schoolId());p.put("enterpriseId",scope.enterpriseId());p.put("caseId",scope.caseId());p.put("weekStart",scope.weekStart());
            p.put("commandId",command.commandId());p.put("snapshotId",command.snapshotId());p.put("snapshotVersion",command.snapshotVersion());p.put("action",command.action());p.put("targetReportId",command.targetReportId());p.put("expectedReportVersion",command.expectedReportVersion());p.put("projection",projection);return Collections.unmodifiableMap(p);
        }
    }
}
