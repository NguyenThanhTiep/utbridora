package vn.utbridora.auth.modules.internship.infrastructure;
import java.time.*;
import java.util.*;
import org.junit.jupiter.api.*;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.jdbc.core.JdbcTemplate;
import vn.utbridora.auth.modules.internship.ai.*;
import vn.utbridora.auth.modules.internship.api.TaskDtos.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;
import static vn.utbridora.auth.operations.WorkflowValues.failure;
class InternshipNextActionsTest extends WeeklyReportAdapterTestSupport {
    final WorkspaceRuntime workspace=mock(WorkspaceRuntime.class);final StudentAssistAccess students=mock(StudentAssistAccess.class);final AiReviewDraftAccess reviews=mock(AiReviewDraftAccess.class);final JdbcTemplate jdbc=mock(JdbcTemplate.class);
    final InternshipNextActions service=new InternshipNextActions(workspace,students,reviews,jdbc);
    final org.springframework.security.core.Authentication actor=auth(student);
    final LocalDate week=LocalDate.parse("2026-12-21");
    TaskDto task(AssignmentState state){return task(state,student,caseId);}
    TaskDto task(AssignmentState state,UUID who,UUID caseRef){var a=new AssignmentDto(UUID.randomUUID(),caseRef,who,state,1L,state==AssignmentState.SUBMITTED?UUID.randomUUID():null);return new TaskDto(UUID.randomUUID(),UUID.randomUUID(),"Công việc kiểm thử","Yêu cầu mô phỏng",Instant.now().plusSeconds(30000),TaskPriority.NORMAL,true,0L,List.of(a));}
    void tasks(List<TaskDto> tasks){when(workspace.tasks(eq(actor),isNull(),eq(caseId),isNull(),isNull(),isNull(),eq(0),eq(100))).thenReturn(new WorkspaceRuntime.Page<>(tasks,0,100,tasks.size(),1));}
    @BeforeEach void setup(){when(workspace.caseRef(actor,caseId)).thenReturn(ref(3));tasks(List.of());}
    @AfterEach void noBusinessWrites(){assertTrue(mockingDetails(jdbc).getInvocations().stream().allMatch(i->i.getMethod().getName().startsWith("query")));assertEquals(Set.of(WorkspaceRuntime.class,StudentAssistAccess.class,AiReviewDraftAccess.class,JdbcTemplate.class,Clock.class),new HashSet<>(Arrays.stream(InternshipNextActions.class.getDeclaredFields()).map(java.lang.reflect.Field::getType).toList()));}
    @Test void emptyCaseOnlyOffersChosenWeeklyReport(){var result=service.advise(actor,caseId,week);assertEquals(1,result.actions().size());assertEquals("MISSING",result.actions().getFirst().state());assertEquals("2026-12-21",result.actions().getFirst().weekStart());verifyNoInteractions(reviews);}
    @Test void submittedAndCompletedAreNeverStudentResubmissionSuggestions(){tasks(List.of(task(AssignmentState.SUBMITTED),task(AssignmentState.COMPLETED)));var result=service.advise(actor,caseId,week);var submitted=result.actions().stream().filter(a->a.state().equals("SUBMITTED")).findFirst().orElseThrow();assertFalse(submitted.enabled());assertTrue(submitted.reason().contains("không cần nộp lại"));assertTrue(result.actions().stream().noneMatch(a->a.state().equals("COMPLETED")));}
    @Test void allPagesAndOneHundredOneTasksAreIncluded(){var list=new ArrayList<TaskDto>();for(int i=0;i<100;i++)list.add(task(AssignmentState.NEW));when(workspace.tasks(eq(actor),isNull(),eq(caseId),isNull(),isNull(),isNull(),eq(0),eq(100))).thenReturn(new WorkspaceRuntime.Page<>(list,0,100,101,2));var second=task(AssignmentState.REVISION_REQUIRED);when(workspace.tasks(eq(actor),isNull(),eq(caseId),isNull(),isNull(),isNull(),eq(1),eq(100))).thenReturn(new WorkspaceRuntime.Page<>(List.of(second),1,100,101,2));var result=service.advise(actor,caseId,week);assertEquals(102,result.actions().size());assertEquals(second.taskId(),result.actions().getFirst().taskId());assertTrue(result.coverage().contains("đủ"));}
    @Test void anotherStudentsCaseNeverLeaksIntoOwnActions(){tasks(List.of(task(AssignmentState.NEW,UUID.randomUUID(),UUID.randomUUID()),task(AssignmentState.NEW,UUID.randomUUID(),caseId)));assertEquals(1,service.advise(actor,caseId,week).actions().size());}
    @Test void resolveChecksCurrentVersionAndDoesNotChooseAnotherTarget(){tasks(List.of(task(AssignmentState.NEW)));var before=service.advise(actor,caseId,week);var action=before.actions().getFirst();assertEquals(action.key(),service.resolve(actor,caseId,week,action.key(),before.version()).key());code(409,"STATE_CONFLICT",()->service.resolve(actor,caseId,week,"wrong",before.version()));when(workspace.caseRef(actor,caseId)).thenReturn(ref(4));code(409,"VERSION_CONFLICT",()->service.resolve(actor,caseId,week,action.key(),before.version()));}
    @Test void permissionRevocationBeforeResolveFailsClosed(){var before=service.advise(actor,caseId,week);when(workspace.caseRef(actor,caseId)).thenThrow(failure(404,"RESOURCE_NOT_FOUND"));code(404,"RESOURCE_NOT_FOUND",()->service.resolve(actor,caseId,week,before.actions().getFirst().key(),before.version()));}
    @Test void mentorUsesF01OnExactCurrentSubmission(){var mentorActor=auth(mentor);when(workspace.caseRef(mentorActor,caseId)).thenReturn(ref(3));var task=task(AssignmentState.SUBMITTED);when(workspace.tasks(eq(mentorActor),isNull(),eq(caseId),isNull(),isNull(),isNull(),eq(0),eq(100))).thenReturn(new WorkspaceRuntime.Page<>(List.of(task),0,100,1,1));var result=service.advise(mentorActor,caseId,week);assertEquals(task.assignments().getFirst().currentSubmissionId(),result.actions().getFirst().submissionId());verify(reviews).submission(mentorActor,task.assignments().getFirst().currentSubmissionId());verifyNoInteractions(students);}
    @Test void mentorWithoutReviewAuthorityReceivesNoReviewTarget(){var mentorActor=auth(mentor);when(workspace.caseRef(mentorActor,caseId)).thenReturn(ref(3));var task=task(AssignmentState.SUBMITTED);when(workspace.tasks(eq(mentorActor),isNull(),eq(caseId),isNull(),isNull(),isNull(),eq(0),eq(100))).thenReturn(new WorkspaceRuntime.Page<>(List.of(task),0,100,1,1));when(reviews.submission(any(),any())).thenThrow(failure(403,"ACCESS_DENIED"));assertTrue(service.advise(mentorActor,caseId,week).actions().isEmpty());}
    @ParameterizedTest @CsvSource({"NEW,0","REVISION_REQUIRED,0","IN_PROGRESS,0"}) void unfinishedOverdueWorkComesFirst(String state,int rank){assertEquals(rank,InternshipNextActions.rank(state,Instant.EPOCH,Instant.now()));}
    @ParameterizedTest @CsvSource({"REVISION_REQUIRED,1","IN_PROGRESS,3","NEW,4","SUBMITTED,9","COMPLETED,9"}) void absentDeadlineDoesNotInventOne(String state,int rank){assertEquals(rank,InternshipNextActions.rank(state,null,Instant.now()));}
}
