package vn.utbridora.auth.dataflow;

import java.time.*;import java.util.*;import java.util.function.*;
import org.junit.jupiter.api.*;
import org.springframework.security.core.Authentication;
import vn.utbridora.auth.modules.internship.api.ReportDtos.*;
import vn.utbridora.auth.modules.internship.application.*;
import vn.utbridora.auth.modules.internship.infrastructure.WeeklyReportCommands;
import vn.utbridora.auth.modules.internship.domain.WeeklyReport.State;
import vn.utbridora.auth.operations.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static vn.utbridora.auth.dataflow.DataflowG6Contracts.*;

/** Business guard tests with mocked writer/ledger. Does not claim SQL atomicity. */
class ReportHandoffFacadeTest {
    final WeeklyReportService reports=mock(WeeklyReportService.class);final WeeklyReportCommands commands=mock(WeeklyReportCommands.class);final OperationLedger ledger=mock(OperationLedger.class);final Authentication actor=mock(Authentication.class);
    final UUID user=UUID.randomUUID(),school=UUID.randomUUID(),caseId=UUID.randomUUID(),report=UUID.randomUUID();final LocalDate week=LocalDate.of(2026,12,28);final Instant now=Instant.parse("2026-12-31T12:00:00Z");
    final Projection projection=new Projection("work","none","plan",List.of());
    final WeeklyReportPorts.UnitOfWork work=new WeeklyReportPorts.UnitOfWork(){public <T>T execute(Function<WeeklyReportPorts.Session,T> f){return f.apply(mock(WeeklyReportPorts.Session.class));}};
    ReportHandoffFacade facade(){return new ReportHandoffFacade(work,reports,commands,ledger,Clock.fixed(now,ZoneOffset.UTC));}
    Prepared prepared(boolean update){return new Prepared(new Handoff(caseId,week,UUID.randomUUID(),UUID.randomUUID(),1,update?"UPDATE_DRAFT":"CREATE",update?report:null,update?1L:null),UUID.randomUUID(),new DataflowScopeAdapter.VerifiedScope(user,caseId,UUID.randomUUID(),school,UUID.randomUUID(),week,now),projection,now.minusSeconds(10),now.plusSeconds(86390),update?projection:null);}
    ReportDto dto(State state,String content,List<UUID> files){return new ReportDto(report,caseId,week,1,1L,state,content,"none","plan",files,now.plusSeconds(86400),state==State.DRAFT?null:now,null,false);}
    @BeforeEach @SuppressWarnings("unchecked") void setup(){when(reports.authorizeCreate(eq(actor),any())).thenReturn(new WeeklyReportService.MutationScope(user,school));when(reports.authorizeChange(actor,report,false)).thenReturn(new WeeklyReportService.MutationScope(user,school));when(ledger.execute(any(),eq(Receipt.class),any(),any())).thenAnswer(i->((Supplier<Receipt>)i.getArgument(2)).get());}
    @Test void createUsesCanonicalDraftWriterOnly(){var p=prepared(false);when(commands.create(eq(actor),eq(p.command().commandId()),any())).thenReturn(dto(State.DRAFT,"work",List.of()));var r=facade().handoff(actor,p,()->{});assertEquals(report,r.reportId());verify(commands).create(eq(actor),eq(p.command().commandId()),any());verify(commands,never()).submit(any(),any(),any(),any());verify(commands,never()).review(any(),any(),any(),any());}
    @Test void revokedAuthorityCannotReachLedger(){var p=prepared(false);var denied=new OperationFailure(404,"RESOURCE_NOT_FOUND","hidden",null);assertSame(denied,assertThrows(OperationFailure.class,()->facade().handoff(actor,p,()->{throw denied;})));verifyNoInteractions(ledger,commands);}
    @Test void manualTextEditIsProtected(){var p=prepared(true);when(reports.read(eq(actor),eq(report),any())).thenReturn(dto(State.DRAFT,"manual edit",List.of()));assertEquals("DF_MANUAL_EDIT_CONFLICT",assertThrows(OperationFailure.class,()->facade().handoff(actor,p,()->{})).code);verify(commands,never()).update(any(),any(),any(),any());}
    @Test void addedFileIsProtectedEvenWhenTextIsUnchanged(){var p=prepared(true);when(reports.read(eq(actor),eq(report),any())).thenReturn(dto(State.DRAFT,"work",List.of(UUID.randomUUID())));assertEquals("DF_MANUAL_EDIT_CONFLICT",assertThrows(OperationFailure.class,()->facade().handoff(actor,p,()->{})).code);verifyNoInteractions(commands);}
    @Test void submittedReportCannotBeOverwritten(){var p=prepared(true);when(reports.read(eq(actor),eq(report),any())).thenReturn(dto(State.SUBMITTED,"work",List.of()));assertEquals("DF_REPORT_NOT_DRAFT",assertThrows(OperationFailure.class,()->facade().handoff(actor,p,()->{})).code);verifyNoInteractions(commands);}
    @Test void cachedReceiptRevalidatesAuthorityButDoesNotRerunMutationChecks(){var p=prepared(true);var receipt=new Receipt(p.command().commandId(),p.command().snapshotId(),1,report,caseId,week,1,2,"DRAFT",projection,now.minusSeconds(1));when(ledger.execute(any(),eq(Receipt.class),any(),any())).thenReturn(receipt);assertEquals(receipt,facade().handoff(actor,p,()->{}));verify(reports).authorizeChange(actor,report,false);verify(reports,never()).read(any(),any(),any());verifyNoInteractions(commands);}
    @Test void domainFailureDoesNotBecomeSuccessfulReceipt(){var p=prepared(false);var failure=new OperationFailure(409,"REPORT_ALREADY_EXISTS","conflict",null);when(commands.create(eq(actor),any(),any())).thenThrow(failure);assertSame(failure,assertThrows(OperationFailure.class,()->facade().handoff(actor,p,()->{})));}
    @Test void concurrentReceiptWinnerIsReportedAsReplayWithoutRunningWriter(){var p=prepared(false);var receipt=new Receipt(p.command().commandId(),p.command().snapshotId(),1,report,caseId,week,1,1,"DRAFT",projection,now);when(ledger.execute(any(),eq(Receipt.class),any(),any())).thenReturn(receipt);var result=facade().dispatch(actor,p,()->{});assertFalse(result.performed());assertEquals(receipt,result.receipt());verifyNoInteractions(commands);}
}
