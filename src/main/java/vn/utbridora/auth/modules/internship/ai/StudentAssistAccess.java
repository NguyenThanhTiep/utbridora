package vn.utbridora.auth.modules.internship.ai;

import java.time.*;
import java.util.*;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.utbridora.auth.authorization.AuthorizationPolicy;
import vn.utbridora.auth.contracts.placement.PlacementReadPort;
import vn.utbridora.auth.modules.internship.api.TaskDtos.*;
import vn.utbridora.auth.modules.internship.application.WeeklyReportPorts.CaseScope;
import vn.utbridora.auth.modules.internship.domain.*;
import vn.utbridora.auth.modules.internship.infrastructure.*;
import static vn.utbridora.auth.operations.WorkflowValues.*;

/** Short, canonical authority reads. Never surrounds an external provider wait. */
@Service
public class StudentAssistAccess {
    public record TaskContext(CaseScope scope, TaskDto task, AssignmentDto assignment) {}
    @org.springframework.beans.factory.annotation.Autowired(required=false)
    @org.springframework.beans.factory.annotation.Qualifier("onboardingClock")
    private Clock clock = Clock.systemUTC();
    private final WorkspaceRuntime workspace;
    private final WeeklyReportCaseAdapter cases;
    private final WeeklyReportAccessAdapter access;
    public StudentAssistAccess(WorkspaceRuntime workspace, CaseRuntime owner, PlacementReadPort placements,
                              AuthorizationPolicy core, WorkspaceAuthority authority) {
        this.workspace=workspace;
        cases=new WeeklyReportCaseAdapter(owner,placements,owner::holdForReport);
        access=new WeeklyReportAccessAdapter(core,authority,workspace);
    }
    @Transactional public CaseScope student(Authentication auth, UUID caseId) {
        var ref=workspace.caseRef(auth,caseId); // Authorization before loading independent source data.
        if(!ref.studentUserId().toString().equals(actor(auth)))throw failure(404,"RESOURCE_NOT_FOUND");
        var scope=cases.current(caseId);
        access.requirePermission(auth,scope,"t3:workspace:read",clock.instant());
        access.requirePermission(auth,scope,"internship:student:submission_write",clock.instant());
        if(!InternshipActivityPolicy.hasRequiredStateAndStartTime(scope.caseState(),scope.placementState(),scope.effectiveAt(),clock.instant())
            ||scope.approvedAt()==null||scope.approvedAt().isAfter(clock.instant()))throw failure(409,"STATE_CONFLICT");
        return scope;
    }
    @Transactional public void week(Authentication auth,UUID caseId,LocalDate monday) {
        var scope=student(auth,caseId);
        if(monday!=null)WeeklyReportPolicy.requireWeek(monday,scope.startDate(),scope.endDate());
    }
    @Transactional public TaskContext task(Authentication auth,UUID caseId,UUID taskId) {
        var scope=student(auth,caseId);
        var task=workspace.readTask(auth,taskId);
        var assignment=task.assignments().stream().filter(a->a.caseId().equals(caseId)&&a.studentUserId().toString().equals(actor(auth))).findFirst().orElseThrow(()->failure(404,"RESOURCE_NOT_FOUND"));
        if(!Set.of(AssignmentState.NEW,AssignmentState.IN_PROGRESS,AssignmentState.REVISION_REQUIRED).contains(assignment.state()))throw failure(409,"STATE_CONFLICT");
        return new TaskContext(scope,task,assignment);
    }
}
