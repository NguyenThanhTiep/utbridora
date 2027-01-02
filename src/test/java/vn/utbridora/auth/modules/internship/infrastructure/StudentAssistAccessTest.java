package vn.utbridora.auth.modules.internship.infrastructure;
import java.time.*;
import java.util.*;
import org.junit.jupiter.api.*;
import vn.utbridora.auth.authorization.AuthorizationPolicy;
import vn.utbridora.auth.contracts.placement.PlacementReadPort;
import vn.utbridora.auth.modules.internship.ai.StudentAssistAccess;
import vn.utbridora.auth.user.Role;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;
class StudentAssistAccessTest extends WeeklyReportAdapterTestSupport {
    final CaseRuntime owner=mock(CaseRuntime.class);final PlacementReadPort placements=mock(PlacementReadPort.class);
    final WorkspaceRuntime workspace=mock(WorkspaceRuntime.class);final AuthorizationPolicy core=mock(AuthorizationPolicy.class);final WorkspaceAuthority authority=mock(WorkspaceAuthority.class);
    final StudentAssistAccess access=new StudentAssistAccess(workspace,owner,placements,core,authority);
    final org.springframework.security.core.Authentication studentAuth=auth(student);
    PlacementReadPort.PlacementView source(String state){return new PlacementReadPort.PlacementView(placement.toString(),student.toString(),school.toString(),enterprise.toString(),term.toString(),"synthetic","synthetic","synthetic",state,8,Instant.EPOCH,scope.startDate(),scope.endDate(),Instant.EPOCH,null,null,"SYNTHETIC");}
    @BeforeEach void setup(){when(workspace.caseRef(studentAuth,caseId)).thenReturn(ref(3));when(owner.read(caseId)).thenReturn(ref(3));when(placements.readCurrentForGuard(placement.toString())).thenReturn(Optional.of(source("ACTIVE")));when(core.isSelf(studentAuth,student.toString())).thenReturn(true);when(core.holdOrganization(eq(studentAuth),eq(school.toString()),eq(Role.STUDENT),anyString())).thenReturn(true);}
    @Test void currentSelfWithBothCanonicalPermissionsCanReadDraft(){assertEquals(caseId,inTransaction(()->access.student(studentAuth,caseId)).caseId());verifyNoInteractions(authority);}
    @Test void wrongActorStopsBeforePlacementOrTaskContent(){var other=auth(UUID.randomUUID());when(workspace.caseRef(other,caseId)).thenReturn(ref(3));code(404,"RESOURCE_NOT_FOUND",()->inTransaction(()->access.student(other,caseId)));verifyNoInteractions(owner,placements);}
    @Test void revokedPermissionIsNotFallback(){when(core.holdOrganization(eq(studentAuth),eq(school.toString()),eq(Role.STUDENT),anyString())).thenReturn(false);code(404,"RESOURCE_NOT_FOUND",()->inTransaction(()->access.student(studentAuth,caseId)));}
    @Test void cancelledPlacementCannotProduceChecklistOrWeeklyDraft(){when(placements.readCurrentForGuard(placement.toString())).thenReturn(Optional.of(source("CANCELLED")));code(409,"STATE_CONFLICT",()->inTransaction(()->access.student(studentAuth,caseId)));}
    @Test void selectedWeekMustIntersectPlacementAndBeMonday(){code(422,"REPORT_WEEK_INVALID",()->inTransaction(()->{access.week(studentAuth,caseId,LocalDate.parse("2026-12-22"));return true;}));code(422,"REPORT_WEEK_INVALID",()->inTransaction(()->{access.week(studentAuth,caseId,LocalDate.parse("2027-02-01"));return true;}));}
}
