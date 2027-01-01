package vn.utbridora.auth.dataflow;

import java.time.Clock;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.orm.jpa.JpaTransactionManager;
import org.springframework.transaction.PlatformTransactionManager;
import vn.utbridora.auth.operations.*;
import static vn.utbridora.auth.dataflow.DataflowG6Contracts.*;

/** Uses G2C's proven fence, including its original SQL/unique key/isolation/TTL checks. */
public final class ReportHandoffRecovery {
    private final JdbcTemplate jdbc;private final PlatformTransactionManager manager;private final Clock clock;
    public ReportHandoffRecovery(JdbcTemplate jdbc,PlatformTransactionManager manager,Clock clock){this.jdbc=jdbc;this.manager=manager;this.clock=clock;}
    /** Plain canonical lookup is a report selector, never NOT_COMMITTED evidence. */
    public UUID findReport(DataflowScopeAdapter.VerifiedScope scope,Runnable currentAuthorization){currentAuthorization.run();var rows=jdbc.queryForList("SELECT id FROM internship_weekly_reports WHERE case_id=? AND week_start=?",String.class,scope.caseId().toString(),scope.weekStart());currentAuthorization.run();if(rows.size()>1)throw vn.utbridora.auth.operations.WorkflowValues.failure(503,"DF_DEPENDENCY_UNAVAILABLE");return rows.isEmpty()?null:UUID.fromString(rows.getFirst());}
    public ScopedLedgerReadAdapter.Result read(Prepared prepared,long commandVersion,Runnable currentAuthorization) {
        var h=prepared.command();
        ScopedLedgerReadAdapter.CurrentAuthority authority=request->{currentAuthorization.run();return new ScopedLedgerReadAdapter.Binding(prepared.scope().subjectId(),prepared.scope().schoolId(),h.caseId(),h.weekStart(),h.commandId(),commandVersion,prepared.reservedAt(),prepared.deadline(),prepared.canonicalPayload());};
        ScopedLedgerReadAdapter.CanonicalTarget target=(binding,effect)->{
            var rows=jdbc.queryForList("SELECT id,version FROM internship_weekly_reports WHERE case_id=? AND week_start=? FOR SHARE",h.caseId().toString(),h.weekStart());
            ScopedLedgerReadAdapter.TargetState state;
            if(effect!=null)state=rows.size()==1&&effect.toString().equals(rows.getFirst().get("id"))?ScopedLedgerReadAdapter.TargetState.MATCHING_EFFECT:ScopedLedgerReadAdapter.TargetState.CONFLICT;
            else if(h.action().equals("CREATE"))state=rows.isEmpty()?ScopedLedgerReadAdapter.TargetState.NO_EFFECT:ScopedLedgerReadAdapter.TargetState.CONFLICT;
            else state=rows.size()==1&&h.targetReportId().toString().equals(rows.getFirst().get("id"))&&h.expectedReportVersion()==((Number)rows.getFirst().get("version")).longValue()?ScopedLedgerReadAdapter.TargetState.NO_EFFECT:ScopedLedgerReadAdapter.TargetState.CONFLICT;
            return new ScopedLedgerReadAdapter.TargetProof(h.caseId(),h.weekStart(),h.commandId(),OperationLedger.payloadHash(prepared.canonicalPayload()),state,effect);
        };
        ScopedLedgerReadAdapter adapter;
        if(manager instanceof JpaTransactionManager jpa)adapter=new ScopedLedgerReadAdapter(jdbc,jpa,authority,target,clock);
        else if(manager instanceof DataSourceTransactionManager datasource)adapter=new ScopedLedgerReadAdapter(jdbc,datasource,authority,target,clock);
        else throw new IllegalArgumentException("Verified native JPA/JDBC manager required");
        return adapter.read(new ScopedLedgerReadAdapter.Request(h.caseId(),h.weekStart(),h.commandId()));
    }
}
