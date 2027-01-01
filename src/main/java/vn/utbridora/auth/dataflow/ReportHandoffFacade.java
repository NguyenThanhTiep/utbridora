package vn.utbridora.auth.dataflow;

import java.time.*;
import java.util.*;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import vn.utbridora.auth.modules.internship.api.ReportDtos.*;
import vn.utbridora.auth.modules.internship.application.WeeklyReportPorts.UnitOfWork;
import vn.utbridora.auth.modules.internship.application.WeeklyReportService;
import vn.utbridora.auth.modules.internship.infrastructure.WeeklyReportCommands;
import vn.utbridora.auth.modules.internship.domain.WeeklyReport.State;
import vn.utbridora.auth.operations.OperationLedger;
import static vn.utbridora.auth.dataflow.DataflowG6Contracts.*;
import static vn.utbridora.auth.operations.WorkflowValues.failure;

/** A short native transaction surrounds both ledgers, the canonical writer and its audit. */
public final class ReportHandoffFacade {
    enum ProbePoint { BEFORE_OUTER_LEDGER, AFTER_OUTER_RESERVATION, AFTER_CANONICAL_WRITE, BEFORE_NATIVE_COMMIT }
    @FunctionalInterface interface Probe { void at(ProbePoint point,Prepared prepared); Probe NONE=(point,prepared)->{}; }
    private final UnitOfWork work;
    private final WeeklyReportService reports;
    private final WeeklyReportCommands commands;
    private final OperationLedger ledger;
    private final Clock clock;
    private final Probe probe;
    public ReportHandoffFacade(UnitOfWork work,WeeklyReportService reports,WeeklyReportCommands commands,OperationLedger ledger,Clock clock){this(work,reports,commands,ledger,clock,Probe.NONE);}
    /** Package-only test seam. Production wiring always uses the public constructor and NONE. */
    ReportHandoffFacade(UnitOfWork work,WeeklyReportService reports,WeeklyReportCommands commands,OperationLedger ledger,Clock clock,Probe probe){this.work=work;this.reports=reports;this.commands=commands;this.ledger=ledger;this.clock=clock;this.probe=Objects.requireNonNull(probe);}

    public Receipt handoff(Authentication actor,Prepared prepared,Runnable currentAuthorization) {
        return dispatch(actor,prepared,currentAuthorization).receipt();
    }
    public record Dispatch(Receipt receipt,boolean performed) {}
    public Dispatch dispatch(Authentication actor,Prepared prepared,Runnable currentAuthorization) {
        if(TransactionSynchronizationManager.isActualTransactionActive())throw failure(503,"DF_NATIVE_TRANSACTION_OPEN");
        var performed=new java.util.concurrent.atomic.AtomicBoolean();
        return work.execute(session->{
            currentAuthorization.run();var h=prepared.command();var p=prepared.projection();
            if(!clock.instant().isBefore(prepared.deadline())||clock.instant().isBefore(prepared.reservedAt()))throw failure(409,"DF_COMMAND_EXPIRED");
            var input=new ReportInput(h.caseId(),h.weekStart(),p.completedWork(),p.difficulties(),p.nextPlan(),p.evidenceFileIds());
            var authority=h.action().equals("CREATE")?reports.authorizeCreate(actor,input):reports.authorizeChange(actor,h.targetReportId(),false);
            if(!authority.actorId().equals(prepared.scope().subjectId())||!authority.organizationId().equals(prepared.scope().schoolId()))throw failure(404,"RESOURCE_NOT_FOUND");
            probe.at(ProbePoint.BEFORE_OUTER_LEDGER,prepared);
            // Authorization precedes cached receipt replay; mutation state checks stay inside the callback.
            Receipt receipt=ledger.execute(new OperationLedger.Command(authority.actorId().toString(),authority.organizationId().toString(),"DF_DRAFT_HANDOFF",h.commandId().toString(),prepared.canonicalPayload(),h.action().equals("CREATE")?201:200),Receipt.class,()->{
                probe.at(ProbePoint.AFTER_OUTER_RESERVATION,prepared);
                currentAuthorization.run();ReportDto saved;
                if(h.action().equals("CREATE"))saved=commands.create(actor,h.commandId(),input);
                else {
                    ReportDto old=reports.read(actor,h.targetReportId(),new ReportReadQuery(null));
                    if(!old.caseId().equals(h.caseId())||!old.weekStart().equals(h.weekStart()))throw failure(404,"RESOURCE_NOT_FOUND");
                    if(prepared.previousDelivery()==null)throw failure(409,"DF_UNLINKED_DRAFT");
                    if(old.state()!=State.DRAFT)throw failure(409,"DF_REPORT_NOT_DRAFT");
                    if(!old.version().equals(h.expectedReportVersion()))throw failure(409,"DF_REPORT_VERSION_CONFLICT");
                    if(!Projection.from(old).equals(prepared.previousDelivery()))throw failure(409,"DF_MANUAL_EDIT_CONFLICT");
                    if(!p.evidenceFileIds().equals(old.evidenceFileIds()))throw failure(409,"DF_FILE_BINDING_CONFLICT");
                    saved=commands.update(actor,h.targetReportId(),h.commandId(),new UpdateReport(h.expectedReportVersion(),p.completedWork(),p.difficulties(),p.nextPlan(),old.evidenceFileIds()));
                }
                probe.at(ProbePoint.AFTER_CANONICAL_WRITE,prepared);
                currentAuthorization.run();
                if(saved.state()!=State.DRAFT||!saved.caseId().equals(h.caseId())||!saved.weekStart().equals(h.weekStart())||!Projection.from(saved).equals(p))throw failure(409,"DF_PROJECTION_MISMATCH");
                performed.set(true);
                return new Receipt(h.commandId(),h.snapshotId(),h.snapshotVersion(),saved.reportId(),saved.caseId(),saved.weekStart(),saved.revisionNo(),saved.version(),"DRAFT",Projection.from(saved),clock.instant());
            },r->r.reportId().toString());
            probe.at(ProbePoint.BEFORE_NATIVE_COMMIT,prepared);
            return new Dispatch(receipt,performed.get());
        });
    }
}
