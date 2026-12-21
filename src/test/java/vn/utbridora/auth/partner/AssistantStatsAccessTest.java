package vn.utbridora.auth.partner;

import java.time.*;
import java.util.*;
import org.junit.jupiter.api.*;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.jdbc.core.JdbcTemplate;
import vn.utbridora.auth.authorization.*;
import vn.utbridora.auth.modules.internship.domain.*;
import vn.utbridora.auth.modules.internship.infrastructure.WorkspaceAuthority;
import vn.utbridora.auth.modules.student.application.StudentTermScopePort;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.security.AppPrincipal;
import vn.utbridora.auth.student.port.TermReferencePort;
import vn.utbridora.auth.user.Role;
import static vn.utbridora.auth.partner.AssistantController.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class AssistantStatsAccessTest {
    static String id(int n){return "00000000-0000-4000-8000-"+String.format("%012d",n);}
    final JdbcTemplate jdbc=mock(JdbcTemplate.class);
    final AuthorizationPolicy core=mock(AuthorizationPolicy.class);
    final SchoolDelegationAccess delegates=mock(SchoolDelegationAccess.class);
    final WorkspaceAuthority authority=mock(WorkspaceAuthority.class);
    final StudentTermScopePort links=mock(StudentTermScopePort.class);
    final TermReferencePort terms=mock(TermReferencePort.class);
    final AssistantStatsAccess access=new AssistantStatsAccess(jdbc,core,delegates,authority,links,terms);
    final AssistantKnowledge knowledge=new AssistantKnowledge(jdbc);
    final AppPrincipal p=new AppPrincipal(id(1),"synthetic@synthetic.test",null,1,List.of());
    @BeforeEach void validCurrentPrincipal(){when(core.isSelf(any(),eq(p.userId()))).thenReturn(true);when(core.hasOrganization(any(),eq(id(2)),eq(Role.STUDENT),anyString())).thenReturn(true);when(core.hasOrganization(any(),eq(id(3)),eq(Role.ENTERPRISE),anyString())).thenReturn(true);when(core.hasOrganization(any(),eq(id(2)),eq(Role.SCHOOL_STAFF),anyString())).thenReturn(true);when(links.schoolOfLinkedTerm(p.userId(),id(4))).thenReturn(Optional.of(id(2)));when(terms.findById(id(4))).thenReturn(Optional.of(new TermReferencePort.TermReference(id(4),"SYNTHETIC",id(2),LocalDate.of(2026,12,1),LocalDate.of(2026,12,31),TermReferencePort.Status.ACTIVE,1)));}
    Chat chat(String role,StatsSelection scope){return new Chat("Bao nhiêu nhiệm vụ?",List.of(),null,"STUDENT".equals(role)?"/thuc-tap/nhiem-vu":"SCHOOL_STAFF".equals(role)?"/school/overview":"/enterprise/overview",null,null,scope);}
    AssistantStatsAccess.Scope resolve(String role,StatsSelection s){var c=chat(role,s);return access.resolve(p,knowledge.portalContext(Set.of(role),c.currentPath(),null),c);}
    StatsSelection selection(String role){return new StatsSelection("ENTERPRISE".equals(role)?id(3):id(2),id(2),id(4),null,null,role);}
    WorkspaceAuthority.Assignment mentor(){return new WorkspaceAuthority.Assignment(id(5),"MENTOR",p.userId(),new WorkspaceAuthority.Scope(id(2),id(3),id(4),id(6),null),true,Instant.EPOCH,null,1,id(7),null);}
    AssistantStatsAccess.Scope mentorScope(StatsSelection s,String subrole){when(authority.selected(any())).thenReturn(mentor());var c=new Chat("Tiến độ nhóm tôi",List.of(),null,"/workspace/internship/groups",null,subrole,s);return access.resolve(p,knowledge.portalContext(Set.of("ENTERPRISE"),c.currentPath(),null,subrole),c);}
    @Test void studentScopeComesFromTheLinkedTermAndCurrentCoreAuthority(){var s=resolve("STUDENT",selection("STUDENT"));assertEquals(id(2),s.school());assertEquals(id(4),s.term());assertEquals("STUDENT",s.role());}
    @ParameterizedTest @ValueSource(strings={"school","organization","term","role"}) void aStudentCannotForgeScope(String field){var s=selection("STUDENT");var bad=new StatsSelection(field.equals("organization")?id(99):s.organizationId(),field.equals("school")?id(99):s.schoolId(),field.equals("term")?id(99):s.termId(),null,null,field.equals("role")?"ADMIN":"STUDENT");assertThrows(OperationFailure.class,()->resolve("STUDENT",bad));}
    @Test void aForeignCaseDoesNotGrantStudentAccess(){when(jdbc.queryForObject(contains("FROM internship_cases"),eq(Long.class),any(Object[].class))).thenReturn(0L);var s=selection("STUDENT");assertThrows(OperationFailure.class,()->resolve("STUDENT",new StatsSelection(s.organizationId(),s.schoolId(),s.termId(),null,id(99),"STUDENT")));}
    @Test void aStalePrincipalIsRejectedBeforeAnyScopeDataRead(){when(core.isSelf(any(),anyString())).thenReturn(false);assertThrows(OperationFailure.class,()->resolve("STUDENT",selection("STUDENT")));verifyNoInteractions(jdbc,links,terms,authority);}
    @Test void missingStudentTermRequiresAnExplicitSelection(){assertThrows(AssistantStatsAccess.SelectionRequired.class,()->resolve("STUDENT",null));verifyNoInteractions(jdbc);}
    @Test void explicitEnterpriseRequiresItsOwnCurrentPermission(){var s=selection("ENTERPRISE");assertEquals(id(3),resolve("ENTERPRISE",s).organization());assertThrows(OperationFailure.class,()->resolve("ENTERPRISE",new StatsSelection(id(99),id(2),id(4),null,null,"ENTERPRISE")));}
    @Test void selectingATermFromAnotherSchoolFails(){assertThrows(OperationFailure.class,()->resolve("ENTERPRISE",new StatsSelection(id(3),id(99),id(4),null,null,"ENTERPRISE")));}
    @Test void multipleAuthorizedOrganizationsAreNotUnioned(){when(jdbc.queryForList(contains("FROM memberships"),eq(String.class),eq(p.userId()))).thenReturn(List.of(id(3),id(8)));when(core.hasOrganization(any(),eq(id(8)),eq(Role.ENTERPRISE),anyString())).thenReturn(true);assertThrows(AssistantStatsAccess.SelectionRequired.class,()->resolve("ENTERPRISE",null));}
    @Test void aSingleOrganizationCanBeUsedByALegacyClientWithAnExplicitAllTermsLabel(){when(jdbc.queryForList(contains("FROM memberships"),eq(String.class),eq(p.userId()))).thenReturn(List.of(id(3)));var s=resolve("ENTERPRISE",null);assertEquals(id(3),s.organization());assertTrue(s.label().contains("tất cả kỳ"));}
    @ParameterizedTest @ValueSource(strings={"organization","school","term","context","subrole"}) void aMentorCannotOverrideTheVerifiedAssignment(String field){var s=new StatsSelection(field.equals("organization")?id(99):id(3),field.equals("school")?id(99):id(2),field.equals("term")?id(99):id(4),field.equals("context")?id(99):id(5),null,"ENTERPRISE");assertThrows(OperationFailure.class,()->mentorScope(s,field.equals("subrole")?"HR":"MENTOR"));}
    @Test void aMentorUsesOnlyTheSelectedGroup(){var s=mentorScope(new StatsSelection(id(3),id(2),id(4),id(5),null,"ENTERPRISE"),"MENTOR");assertEquals(id(6),s.group());assertEquals("MENTOR",s.kind());verify(authority).selected(any());}
    @Test void aMentorCannotUseAForeignCaseEvenWithTheCorrectOrganization(){when(jdbc.queryForObject(contains("FROM internship_cases"),eq(Long.class),any(Object[].class))).thenReturn(0L);assertThrows(OperationFailure.class,()->mentorScope(new StatsSelection(id(3),id(2),id(4),id(5),id(99),"ENTERPRISE"),"MENTOR"));}
    @Test void taskVisibilityDelegatesToTheCanonicalTaskGroupRule(){var s=mentorScope(new StatsSelection(id(3),id(2),id(4),id(5),null,"ENTERPRISE"),"MENTOR");when(authority.canReadTaskGroup(any(),any(),eq(UUID.fromString(id(6))),eq(UUID.fromString(id(9))))).thenReturn(true);assertTrue(access.task(p,s,id(6),id(9)));assertFalse(access.task(p,s,id(6),id(99)));}
    @Test void schoolMetricRequiresItsSpecificDelegatedPermission(){var s=resolve("SCHOOL_STAFF",selection("SCHOOL_STAFF"));doThrow(new OperationFailure(404,"RESOURCE_NOT_FOUND","synthetic",null)).when(delegates).require(any(),eq(id(2)),eq(id(4)),eq("t3:workspace:read"));assertFalse(access.metric(p,s,"t3:workspace:read"));verify(delegates).require(any(),eq(id(2)),eq(id(4)),eq("t3:workspace:read"));}
    @Test void schoolWideVerificationIsExplicitlyAuthorizedWithoutPretendingItHasATerm(){var s=resolve("SCHOOL_STAFF",selection("SCHOOL_STAFF"));assertTrue(access.metric(p,s,"enterprise_verification:school:review"));verify(delegates).require(any(),eq(id(2)),isNull(),eq("enterprise_verification:school:review"));}
    @Test void aDependencyFailureIsNotReclassifiedAsPermissionGranted(){var s=resolve("SCHOOL_STAFF",selection("SCHOOL_STAFF"));doThrow(new OperationFailure(503,"UNAVAILABLE","synthetic",null)).when(delegates).require(any(),anyString(),any(),anyString());assertThrows(OperationFailure.class,()->access.metric(p,s,"t3:workspace:read"));}
    @Test void declaringHrDoesNotCreateAnHrAssignment(){var s=resolve("ENTERPRISE",selection("ENTERPRISE"));when(authority.assignments(any())).thenReturn(List.of(mentor()));assertFalse(access.assignedHr(p,s));}
    @ParameterizedTest @ValueSource(strings={"not-an-id","1-1-1-1-1","","00000000-0000-4000-8000-000000000001;DROP"}) void malformedIdsNeverReachBusinessSql(String invalid){assertThrows(OperationFailure.class,()->resolve("ENTERPRISE",new StatsSelection(invalid,null,null,null,null,"ENTERPRISE")));verifyNoInteractions(jdbc);}
}
