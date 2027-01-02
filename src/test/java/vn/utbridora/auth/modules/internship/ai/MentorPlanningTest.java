package vn.utbridora.auth.modules.internship.ai;

import java.time.*;
import java.util.*;
import org.junit.jupiter.api.*;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import vn.utbridora.auth.authorization.AuthorizationPolicy;
import vn.utbridora.auth.contracts.placement.PlacementReadPort;
import vn.utbridora.auth.modules.internship.infrastructure.*;
import vn.utbridora.auth.modules.internship.api.TaskDtos.*;
import vn.utbridora.auth.modules.internship.domain.*;
import vn.utbridora.auth.security.AppPrincipal;
import vn.utbridora.auth.student.port.TermReferencePort;
import vn.utbridora.auth.user.Role;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;

class MentorPlanningTest {
    final UUID group=UUID.randomUUID(),enterprise=UUID.randomUUID(),school=UUID.randomUUID(),term=UUID.randomUUID(),student=UUID.randomUUID(),placement=UUID.randomUUID(),caseId=UUID.randomUUID(),taskId=UUID.randomUUID(),assignmentId=UUID.randomUUID(),submissionId=UUID.randomUUID();
    final LocalDate today=LocalDate.now(TaskRoadmap.ZONE);
    final TestingAuthenticationToken auth=new TestingAuthenticationToken(new AppPrincipal(UUID.randomUUID().toString(),"synthetic@example.test",null,1,List.of()),null,"ROLE_ENTERPRISE");
    final JdbcTemplate jdbc=mock(JdbcTemplate.class);
    final WorkspaceRuntime runtime=mock(WorkspaceRuntime.class);
    final WorkspaceAuthority authority=mock(WorkspaceAuthority.class);
    final AuthorizationPolicy core=mock(AuthorizationPolicy.class);
    final TermReferencePort terms=mock(TermReferencePort.class);
    final PlacementReadPort placements=mock(PlacementReadPort.class);
    final CaseRuntime cases=mock(CaseRuntime.class);
    final AiTaskPlannerClient client=mock(AiTaskPlannerClient.class);
    final AiReviewDraftAccess reviews=mock(AiReviewDraftAccess.class);
    AiTaskPlannerService service;
    WorkspaceAuthority.Assignment grant(String kind){return new WorkspaceAuthority.Assignment("grant",kind,"actor",new WorkspaceAuthority.Scope(school.toString(),enterprise.toString(),term.toString(),group.toString(),null),true,Instant.EPOCH,null,1,null,null);}
    @BeforeEach void setup(){
        service=new AiTaskPlannerService(jdbc,runtime,authority,core,terms,client,new TransactionTemplate(mock(PlatformTransactionManager.class)));
        ReflectionTestUtils.setField(service,"placements",placements);ReflectionTestUtils.setField(service,"caseOwner",cases);ReflectionTestUtils.setField(service,"reviews",reviews);
        when(authority.selected(auth)).thenReturn(grant("MENTOR"));
        when(authority.canReadScope(eq(auth),any(),eq(group))).thenReturn(true);
        when(core.holdOrganization(eq(auth),eq(enterprise.toString()),eq(Role.ENTERPRISE),anyString())).thenReturn(true);
        when(core.hasOrganization(eq(auth),eq(enterprise.toString()),eq(Role.ENTERPRISE),anyString())).thenReturn(true);
        when(jdbc.queryForList(anyString(),any(Object[].class))).thenAnswer(call->{String sql=call.getArgument(0);return sql.contains("SELECT c.enterprise_org_id")?List.of(Map.of("enterprise_org_id",enterprise.toString(),"school_org_id",school.toString(),"term_id",term.toString())):List.of();});
        when(terms.findById(term.toString())).thenReturn(Optional.of(new TermReferencePort.TermReference(term.toString(),"TEST",school.toString(),today.minusDays(1),today.plusDays(120),TermReferencePort.Status.ACTIVE,1)));
        when(runtime.groupRoster(auth,group)).thenReturn(new WorkspaceRuntime.GroupRoster(group,1,List.of(new WorkspaceRuntime.GroupStudent(caseId,"Sinh viên giả","IN_PROGRESS","SYN123456")),List.of(),Map.of()));
        when(cases.read(caseId)).thenReturn(new CaseRuntime.CaseRef(caseId,placement,student,school,enterprise,term,"IN_PROGRESS",1));
        when(placements.readCurrentForGuard(placement.toString())).thenReturn(Optional.of(new PlacementReadPort.PlacementView(placement.toString(),student.toString(),school.toString(),enterprise.toString(),term.toString(),"demand","coop","proposal","ACTIVE",1,Instant.EPOCH,today,today.plusDays(100),Instant.EPOCH,null,null,"proof")));
        when(client.roadmap(anyString(),anyString(),eq(group),any(),anyInt(),any(),any())).thenAnswer(call->{Runnable guard=call.getArgument(6);guard.run();return new TaskRoadmap.Response(group,"fallback","local",null,call.getArgument(5),TaskRoadmap.manual(call.getArgument(4)));});
        when(runtime.tasks(auth,group,null,null,null,null,0,20)).thenReturn(new WorkspaceRuntime.Page<>(List.of(),0,20,0,0));
    }
    TaskRoadmap.Request request(int weeks){return new TaskRoadmap.Request("Đối chiếu mẫu","Khảo sát chất lượng nước","",today,weeks,List.of(caseId));}
    @AfterEach void noWrites(){verify(jdbc,never()).update(anyString(),any(Object[].class));verify(jdbc,never()).execute(anyString());verify(runtime,never()).createTaskBatch(any(),anyString(),any(),any());
        assertTrue(mockingDetails(runtime).getInvocations().stream().allMatch(i->Set.of("tasks","groupRoster").contains(i.getMethod().getName())),"Read-only advice must not invoke a business command");
        assertTrue(mockingDetails(jdbc).getInvocations().stream().allMatch(i->i.getArguments().length==0 || !(i.getArgument(0) instanceof String sql) || sql.stripLeading().startsWith("SELECT")),"No DML, call or command SQL");
    }
    @Test void authorizedMentorOnlyReturnsEphemeralFramework(){assertEquals(group,service.roadmap(auth,group,request(12)).groupId());verify(client).roadmap(anyString(),eq(group.toString()),eq(group),any(),eq(12),any(),any());}
    @Test void contextReadsRosterOnceAndOnlyOffersCurrentlyValidRecipients(){
        var context=service.roadmapContext(auth,group);assertEquals(List.of(caseId),context.members().stream().map(AiTaskPlannerService.GroupMemberOption::caseId).toList());assertTrue(context.memberWindows().containsKey(caseId));verify(runtime,times(1)).groupRoster(auth,group);verifyNoInteractions(client);
    }
    @ParameterizedTest @ValueSource(strings={"HR","STUDENT","ADMIN","PROPOSED","PENDING"}) void nonMentorNeverReadsCaseOrCallsAI(String kind){
        when(authority.selected(auth)).thenReturn(grant(kind));assertThrows(WorkspaceRuleException.class,()->service.roadmap(auth,group,request(8)));verifyNoInteractions(client,cases,placements);
    }
    @Test void revokedScopeHasNoModelCall(){when(authority.canReadScope(eq(auth),any(),eq(group))).thenReturn(false);assertThrows(WorkspaceRuleException.class,()->service.roadmap(auth,group,request(8)));verifyNoInteractions(client,cases);}
    @Test void foreignCaseNotSentToProvider(){var r=request(8);assertThrows(WorkspaceRuleException.class,()->service.roadmap(auth,group,new TaskRoadmap.Request(r.goal(),r.project(),"",today,8,List.of(UUID.randomUUID()))));verifyNoInteractions(client,cases);}
    @Test void caseScopedMentorCannotSelectAnotherCase(){doThrow(new WorkspaceRuleException(WorkspaceRuleException.Kind.SCOPE_MISMATCH)).when(authority).requireMentor(any(),any(),any(),any());assertThrows(WorkspaceRuleException.class,()->service.roadmap(auth,group,request(8)));verifyNoInteractions(client,cases);}
    @Test void closedTermHasNoProviderCall(){when(terms.findById(anyString())).thenReturn(Optional.of(new TermReferencePort.TermReference(term.toString(),"T",school.toString(),today.minusDays(100),today.minusDays(1),TermReferencePort.Status.ACTIVE,2)));assertThrows(WorkspaceRuleException.class,()->service.roadmap(auth,group,request(8)));verifyNoInteractions(client,cases);}
    @Test void placementBoundsAreIndependentFromTerm(){assertThrows(IllegalArgumentException.class,()->service.roadmap(auth,group,new TaskRoadmap.Request("Goal","Project","",today.plusDays(30),12,List.of(caseId))));verifyNoInteractions(client);}
    @Test void memberLeavingDuringProviderCannotReturnDraft(){
        when(client.roadmap(anyString(),anyString(),any(),any(),anyInt(),any(),any())).thenAnswer(call->{when(runtime.groupRoster(auth,group)).thenReturn(new WorkspaceRuntime.GroupRoster(group,2,List.of(),List.of(),Map.of()));((Runnable)call.getArgument(6)).run();throw new AssertionError("Guard did not reject");});
        assertThrows(WorkspaceRuleException.class,()->service.roadmap(auth,group,request(8)));
    }
    @Test void revocationDuringProviderCannotReturnFallback(){
        when(client.roadmap(anyString(),anyString(),any(),any(),anyInt(),any(),any())).thenAnswer(call->{when(authority.canReadScope(eq(auth),any(),eq(group))).thenReturn(false);((Runnable)call.getArgument(6)).run();throw new AssertionError("Guard did not reject");});assertThrows(WorkspaceRuleException.class,()->service.roadmap(auth,group,request(8)));
    }
    TaskDto task(){return new TaskDto(taskId,group,"Việc giả","Nội dung",Instant.now(),TaskPriority.NORMAL,true,1L,List.of(new AssignmentDto(assignmentId,caseId,student,AssignmentState.SUBMITTED,2L,submissionId)));}
    void pending(){when(runtime.tasks(auth,group,null,null,null,null,0,20)).thenReturn(new WorkspaceRuntime.Page<>(List.of(task()),0,20,1,1));}
    @Test void ai06EmptyGroupAndResolveHaveZeroAIAndWrites(){var next=service.nextActions(auth,group);assertEquals("java",next.source());assertEquals("PREPARE",next.actions().getFirst().key());assertNotNull(service.resolveNext(auth,group,"PREPARE",next.actions().getFirst().version()));verifyNoInteractions(client,reviews);}
    @Test void ai06UsesCurrentF01GuardBeforeReviewNavigation(){pending();var next=service.nextActions(auth,group);var review=next.actions().stream().filter(a->a.key().startsWith("REVIEW")).findFirst().orElseThrow();assertTrue(review.allowed());assertEquals(submissionId,review.submissionId());assertEquals(assignmentId,service.resolveNext(auth,group,review.key(),review.version()).assignmentId());verify(reviews,times(2)).submission(auth,submissionId);verifyNoInteractions(client);}
    @Test void ai06F01DenialIsBlockedAndNeverExposesSubmission(){pending();when(reviews.submission(auth,submissionId)).thenThrow(new WorkspaceRuleException(WorkspaceRuleException.Kind.DENIED));var review=service.nextActions(auth,group).actions().get(1);assertFalse(review.allowed());assertNull(review.submissionId());assertThrows(RuntimeException.class,()->service.resolveNext(auth,group,review.key(),review.version()));verifyNoInteractions(client);}
    @Test void ai06RechecksRevocationBeforeNavigation(){var action=service.nextActions(auth,group).actions().getFirst();when(authority.canReadScope(eq(auth),any(),eq(group))).thenReturn(false);assertThrows(WorkspaceRuleException.class,()->service.resolveNext(auth,group,action.key(),action.version()));verifyNoInteractions(client);}
    @Test void ai06RejectsStaleSubmissionVersion(){pending();var action=service.nextActions(auth,group).actions().get(1);when(runtime.tasks(auth,group,null,null,null,null,0,20)).thenReturn(new WorkspaceRuntime.Page<>(List.of(),0,20,0,0));assertThrows(RuntimeException.class,()->service.resolveNext(auth,group,action.key(),action.version()));verifyNoInteractions(client);}
    @Test void phaseCommitRejectsDeadlineOutsideCurrentPlacementAndPhaseBeforeWriter(){
        var item=new AiTaskPlannerService.CommitItem("Task","Description",today.plusDays(20).atStartOfDay(TaskRoadmap.ZONE).toInstant(),TaskPriority.NORMAL,List.of(caseId),true);
        assertThrows(IllegalArgumentException.class,()->service.commit(auth,group,"phase-operation",new AiTaskPlannerService.CommitRequest(List.of(item),today,today.plusDays(13))));verifyNoInteractions(client);
    }
    @Test void revokedMentorCannotConfirmPhaseEvenAfterSuccessfulPreview(){
        service.roadmap(auth,group,request(8));clearInvocations(client);when(authority.canReadScope(eq(auth),any(),eq(group))).thenReturn(false);
        var item=new AiTaskPlannerService.CommitItem("Task","Description",today.atTime(17,0).atZone(TaskRoadmap.ZONE).toInstant(),TaskPriority.NORMAL,List.of(caseId),true);
        assertThrows(WorkspaceRuleException.class,()->service.commit(auth,group,"phase-operation",new AiTaskPlannerService.CommitRequest(List.of(item),today,today.plusDays(13))));verifyNoInteractions(client);
    }
    @Test void changedSourceVersionRejectsCachedPhaseBeforeApplyOrProvider(){
        var version=service.roadmap(auth,group,request(8)).contextVersion();clearInvocations(client);
        when(cases.read(caseId)).thenReturn(new CaseRuntime.CaseRef(caseId,placement,student,school,enterprise,term,"IN_PROGRESS",2));
        var check=new AiTaskPlannerService.PlanRequest("Selected phase","BALANCED",null,List.of(caseId),today,today.plusDays(13),version);
        assertThrows(WorkspaceRuleException.class,()->service.validatePlanning(auth,group,check));
        assertThrows(WorkspaceRuleException.class,()->service.plan(auth,group,check));verifyNoInteractions(client);
    }
    @Test void staleRoadmapCannotConfirmEvenIfRecipientsRemainAuthorized(){
        var version=service.roadmap(auth,group,request(8)).contextVersion();clearInvocations(client);
        when(cases.read(caseId)).thenReturn(new CaseRuntime.CaseRef(caseId,placement,student,school,enterprise,term,"IN_PROGRESS",2));
        var item=new AiTaskPlannerService.CommitItem("Task","Description",today.atTime(17,0).atZone(TaskRoadmap.ZONE).toInstant(),TaskPriority.NORMAL,List.of(caseId),true);
        assertThrows(WorkspaceRuleException.class,()->service.commit(auth,group,"phase-operation",new AiTaskPlannerService.CommitRequest(List.of(item),today,today.plusDays(13),version,List.of(caseId))));verifyNoInteractions(client);
    }
    @ParameterizedTest @ValueSource(ints={29,30,31}) void batchLimitsDelegateOnlyValidSizes(int count){
        var item=new AiTaskPlannerService.CommitItem("Task","Description",Instant.now(),TaskPriority.NORMAL,List.of(caseId),true);
        var items=Collections.nCopies(count,item);
        if(count==31){assertThrows(RuntimeException.class,()->service.commit(auth,group,"synthetic-operation",new AiTaskPlannerService.CommitRequest(items)));verifyNoInteractions(client);}
        else {when(runtime.createTaskBatch(eq(auth),anyString(),eq(group),any())).thenReturn(new WorkspaceRuntime.TaskBatch(Collections.nCopies(count,task())));assertEquals(count,service.commit(auth,group,"synthetic-operation",new AiTaskPlannerService.CommitRequest(items)).createdCount());clearInvocations(runtime);}
    }
}
