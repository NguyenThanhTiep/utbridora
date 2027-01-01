package vn.utbridora.auth.dataflow;

import java.time.*;import java.util.*;
import org.junit.jupiter.api.Test;
import vn.utbridora.auth.modules.internship.api.ReportDtos.*;
import vn.utbridora.auth.modules.internship.domain.WeeklyReport.State;
import vn.utbridora.auth.operations.OperationLedger;
import static org.junit.jupiter.api.Assertions.*;
import static vn.utbridora.auth.dataflow.DataflowG6Contracts.*;

class DataflowG6ContractTest {
    final UUID actor=UUID.randomUUID(),caseId=UUID.randomUUID(),root=UUID.randomUUID(),report=UUID.randomUUID();
    final LocalDate week=LocalDate.of(2026,12,28);final Instant now=Instant.parse("2026-12-31T12:00:00Z");
    Handoff create(){return new Handoff(caseId,week,UUID.randomUUID(),UUID.randomUUID(),1,"CREATE",null,null);}
    @Test void createNeverAcceptsUpdateTargetOrExpectedVersion(){assertThrows(RuntimeException.class,()->new Handoff(caseId,week,UUID.randomUUID(),UUID.randomUUID(),1,"CREATE",report,1L));}
    @Test void updateRequiresExplicitActionTargetAndVersion(){assertThrows(RuntimeException.class,()->new Handoff(caseId,week,UUID.randomUUID(),UUID.randomUUID(),1,"UPDATE_DRAFT",null,null));assertThrows(RuntimeException.class,()->new Handoff(caseId,week,UUID.randomUUID(),UUID.randomUUID(),1,"AUTO_UPDATE",report,1L));}
    @Test void projectionDoesNotSilentlyTrimConfirmedContent(){assertThrows(RuntimeException.class,()->new Projection(" work ","none","plan",List.of()));}
    @Test void canonicalPayloadExcludesRequestObservationTimeButBindsActorAndScope(){var h=create();var scope=new DataflowScopeAdapter.VerifiedScope(actor,caseId,UUID.randomUUID(),UUID.randomUUID(),UUID.randomUUID(),week,now);var later=new DataflowScopeAdapter.VerifiedScope(actor,caseId,scope.termId(),scope.schoolId(),scope.enterpriseId(),week,now.plusSeconds(1));var p=new Projection("work","none","plan",List.of());var a=new Prepared(h,root,scope,p,now,now.plusSeconds(86400),null);var b=new Prepared(h,root,later,p,now,now.plusSeconds(86400),null);assertEquals(OperationLedger.payloadHash(a.canonicalPayload()),OperationLedger.payloadHash(b.canonicalPayload()));assertNotEquals(OperationLedger.payloadHash(a.canonicalPayload()),OperationLedger.payloadHash(new Prepared(h,UUID.randomUUID(),scope,p,now,now.plusSeconds(86400),null).canonicalPayload()));}
    ReportDto reviewed(){return new ReportDto(report,caseId,week,1,3L,State.REVIEWED,"work","none","plan",List.of(),now.plusSeconds(86400),now.minusSeconds(10),now,false);}
    @Test void reviewedContentCannotFabricateSubmittedObservation(){assertThrows(RuntimeException.class,()->ReportObservationMapper.observation("SUBMITTED",reviewed(),new ReportReviewDto(report,1,actor,"review",now),now));}
    @Test void lateReviewCannotBeAttachedToAnotherRevision(){assertThrows(RuntimeException.class,()->ReportObservationMapper.observation("REVIEW",reviewed(),new ReportReviewDto(report,2,actor,"review",now),now));}
    @Test void repeatedRefreshUsesStableKey(){var r=reviewed();var review=new ReportReviewDto(report,1,actor,"review",now);var a=ReportObservationMapper.observation("REVIEW",r,review,now);var b=ReportObservationMapper.observation("REVIEW",r,review,now.plusSeconds(3));assertEquals(a.get("observationKey"),b.get("observationKey"));assertNotEquals(a.get("capturedAt"),b.get("capturedAt"));}
    @Test void nativeHashMatchesIndependentBackendWireVector(){
        var scope=new DataflowScopeAdapter.VerifiedScope(vectorId(1),vectorId(2),vectorId(4),vectorId(5),vectorId(6),week,now);
        var h=new Handoff(vectorId(2),week,vectorId(7),vectorId(8),1,"CREATE",null,null);
        var p=new Prepared(h,vectorId(3),scope,new Projection("work","none","plan",List.of()),now,now.plusSeconds(86400),null);
        assertEquals("b10d653400c37c5bbf602d285e1ddcfad709e5e1f4d028b48a9ce86e125e9aa0",OperationLedger.payloadHash(p.canonicalPayload()));
    }
    private static UUID vectorId(int n){return UUID.fromString("00000000-0000-4000-8000-"+String.format("%012d",n));}
}
