package vn.utbridora.auth.modules.internship.ai;

import java.time.*;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;
import vn.utbridora.auth.authorization.AuthorizationPolicy;
import vn.utbridora.auth.contracts.placement.PlacementReadPort;
import vn.utbridora.auth.modules.internship.api.TaskDtos.AssignmentState;
import vn.utbridora.auth.modules.internship.application.WeeklyReportPorts.CaseScope;
import vn.utbridora.auth.modules.internship.domain.*;
import vn.utbridora.auth.modules.internship.infrastructure.*;
import static vn.utbridora.auth.operations.WorkflowValues.failure;

/** Read-only effects, with the same current authority/source fences as Review commands.
 * Only identifier/state metadata is read before authorization. Content is loaded last, while
 * guards are still held; no model call, Review, ledger reservation or business update occurs here. */
@Service
public class AiReviewDraftAccess {
    public record SubmissionContent(String title, String description, int versionNo, String note, boolean lateFlag) {}
    public record ReportContent(String weekStart, int revNo, String work, String diff, String plan, boolean lateFlag) {}
    private record SubmissionTarget(UUID assignmentId, UUID taskId, UUID caseId, UUID studentId,
                                    UUID groupId, WorkspaceScope scope, AssignmentState state,
                                    long version, UUID currentSubmissionId) {}
    private record ReportTarget(UUID caseId, LocalDate weekStart, int revisionNo, long version, WeeklyReport.State state) {}
    private static final String SUBMISSION_TARGET = """
        SELECT s.assignment_id,a.task_id,a.case_id,a.student_user_id,a.state,a.version,a.current_submission_id,
               t.group_id,c.enterprise_org_id,c.school_org_id,c.term_id
        FROM internship_submissions s JOIN internship_task_assignments a ON a.id=s.assignment_id
        JOIN internship_tasks t ON t.id=a.task_id JOIN internship_groups g ON g.id=t.group_id
        JOIN internship_cohorts c ON c.id=g.cohort_id WHERE s.id=?
        """;
    private static final String REPORT_TARGET = """
        SELECT r.case_id,r.week_start,r.current_revision_no,r.version,rev.state
        FROM internship_weekly_reports r JOIN internship_weekly_report_revisions rev
        ON rev.report_id=r.id AND rev.revision_no=r.current_revision_no WHERE r.id=?
        """;
    @org.springframework.beans.factory.annotation.Autowired(required=false)
    @org.springframework.beans.factory.annotation.Qualifier("onboardingClock")
    private Clock clock = Clock.systemUTC();
    private final JdbcTemplate jdbc;
    private final TransactionTemplate transactions;
    private final CoreSubmissionAccess submissions;
    private final WeeklyReportAccessAdapter reports;
    private final WeeklyReportCaseAdapter cases;

    public AiReviewDraftAccess(PlatformTransactionManager manager, JdbcTemplate jdbc, AuthorizationPolicy core,
                              WorkspaceAuthority authority, WorkspaceRuntime workspace, CaseRuntime caseOwner,
                              PlacementReadPort placements) {
        this.jdbc = Objects.requireNonNull(jdbc);
        transactions = new TransactionTemplate(Objects.requireNonNull(manager));
        transactions.setIsolationLevel(TransactionDefinition.ISOLATION_READ_COMMITTED);
        submissions = new CoreSubmissionAccess(core, new CoreWorkspaceAccess(core, authority), authority);
        reports = new WeeklyReportAccessAdapter(core, authority, workspace);
        cases = new WeeklyReportCaseAdapter(caseOwner, placements, caseOwner::holdForReport);
    }

    public SubmissionContent submission(Authentication actor, UUID submissionId) {
        return transactions.execute(status -> {
            transaction();
            var target = submissionTarget(Objects.requireNonNull(submissionId));
            submissions.requireReview(actor, target.scope(), target.groupId(), target.caseId());
            var scope = cases.current(target.caseId());
            sameCase(target, scope); active(scope);
            cases.holdForMutation(scope); // Placement -> Case, as in the canonical Review paths.
            lock("SELECT id FROM internship_tasks WHERE id=? FOR SHARE", target.taskId());
            lock("SELECT id FROM internship_task_assignments WHERE id=? FOR UPDATE", target.assignmentId());
            var current = submissionTarget(submissionId);
            if (!sameTarget(target, current)) throw failure(409, "VERSION_CONFLICT");
            submissions.requireReview(actor, current.scope(), current.groupId(), current.caseId());
            sameCase(current, scope); active(scope);
            SubmissionPolicy.requireReview(current.state(), current.version(), target.version(), submissionId, current.currentSubmissionId());
            if (Boolean.TRUE.equals(jdbc.queryForObject(
                    "SELECT EXISTS(SELECT 1 FROM internship_submission_reviews WHERE submission_id=?)", Boolean.class, submissionId.toString()))) {
                throw failure(409, "STATE_CONFLICT");
            }
            var row = one(jdbc.queryForList("""
                SELECT t.title,t.description,s.version_no,s.note,s.late_flag
                FROM internship_submissions s JOIN internship_task_assignments a ON a.id=s.assignment_id
                JOIN internship_tasks t ON t.id=a.task_id WHERE s.id=?
                """, submissionId.toString()));
            return new SubmissionContent(text(row,"title"), text(row,"description"), number(row,"version_no").intValue(),
                    text(row,"note"), flag(row.get("late_flag")));
        });
    }

    public ReportContent report(Authentication actor, UUID reportId) {
        return transactions.execute(status -> {
            transaction(); reports.currentUser(actor);
            var target = reportTarget(Objects.requireNonNull(reportId));
            var scope = cases.current(target.caseId());
            mentor(actor, scope); active(scope);
            cases.holdForMutation(scope);
            lock("SELECT id FROM internship_weekly_reports WHERE id=? FOR UPDATE", reportId);
            var current = reportTarget(reportId);
            if (!target.caseId().equals(current.caseId()) || !target.weekStart().equals(current.weekStart())
                    || target.revisionNo()!=current.revisionNo()) throw failure(409, "VERSION_CONFLICT");
            mentor(actor, scope); active(scope);
            // Same version/state/week prerequisites as WeeklyReportService.change + WeeklyReport.review.
            WeeklyReportPolicy.nextVersion(current.version(), target.version());
            if (current.state()!=WeeklyReport.State.SUBMITTED) throw failure(409, "STATE_CONFLICT");
            WeeklyReportPolicy.requireWeek(current.weekStart(), scope.startDate(), scope.endDate());
            var row = one(jdbc.queryForList("""
                SELECT r.week_start,rev.revision_no,rev.completed_work,rev.difficulties,rev.next_plan,
                       CASE WHEN rev.submitted_at IS NOT NULL AND rev.submitted_at>r.due_at THEN 1 ELSE 0 END AS is_late
                FROM internship_weekly_reports r JOIN internship_weekly_report_revisions rev
                ON rev.report_id=r.id AND rev.revision_no=r.current_revision_no WHERE r.id=?
                """, reportId.toString()));
            if (number(row,"revision_no").intValue()!=current.revisionNo()
                    || !text(row,"week_start").equals(current.weekStart().toString())) throw failure(409, "VERSION_CONFLICT");
            return new ReportContent(current.weekStart().toString(), current.revisionNo(), text(row,"completed_work"),
                    text(row,"difficulties"), text(row,"next_plan"), flag(row.get("is_late")));
        });
    }

    private SubmissionTarget submissionTarget(UUID id) {
        var row = one(jdbc.queryForList(SUBMISSION_TARGET, id.toString()));
        return new SubmissionTarget(uuid(row,"assignment_id"), uuid(row,"task_id"), uuid(row,"case_id"), uuid(row,"student_user_id"),
                uuid(row,"group_id"), new WorkspaceScope(uuid(row,"enterprise_org_id"),uuid(row,"school_org_id"),uuid(row,"term_id")),
                AssignmentState.valueOf(text(row,"state")), number(row,"version").longValue(), nullableUuid(row,"current_submission_id"));
    }
    private ReportTarget reportTarget(UUID id) {
        var row = one(jdbc.queryForList(REPORT_TARGET, id.toString()));
        return new ReportTarget(uuid(row,"case_id"), LocalDate.parse(text(row,"week_start")), number(row,"current_revision_no").intValue(),
                number(row,"version").longValue(), WeeklyReport.State.valueOf(text(row,"state")));
    }
    private void mentor(Authentication actor, CaseScope scope) {
        var now = clock.instant();
        reports.requirePermission(actor, scope, "internship:enterprise:task_write", now);
        if (!reports.isCurrentMentor(actor, scope, now)) throw failure(404, "RESOURCE_NOT_FOUND");
    }
    private static void sameCase(SubmissionTarget target, CaseScope scope) {
        if (!target.caseId().equals(scope.caseId()) || !target.studentId().equals(scope.studentUserId())
                || !target.scope().enterpriseOrgId().equals(scope.enterpriseOrgId())
                || !target.scope().schoolOrgId().equals(scope.schoolOrgId()) || !target.scope().termId().equals(scope.termId())) {
            throw failure(404, "RESOURCE_NOT_FOUND");
        }
    }
    private static boolean sameTarget(SubmissionTarget before, SubmissionTarget after) {
        return before.assignmentId().equals(after.assignmentId()) && before.taskId().equals(after.taskId())
                && before.caseId().equals(after.caseId()) && before.studentId().equals(after.studentId())
                && before.groupId().equals(after.groupId()) && before.scope().equals(after.scope());
    }
    private void active(CaseScope scope) {
        var now = clock.instant();
        if (!InternshipActivityPolicy.hasRequiredStateAndStartTime(scope.caseState(),scope.placementState(),scope.effectiveAt(),now)
                || scope.approvedAt()==null || scope.approvedAt().isAfter(now)) throw failure(409, "STATE_CONFLICT");
    }
    private void lock(String sql, UUID id) { one(jdbc.queryForList(sql,id.toString())); }
    private static Map<String,Object> one(List<Map<String,Object>> rows) {
        if (rows.isEmpty()) throw failure(404, "RESOURCE_NOT_FOUND");
        if (rows.size()!=1) throw failure(503, "DEPENDENCY_UNAVAILABLE");
        return rows.getFirst();
    }
    private static String text(Map<String,Object> row, String key) { return row.get(key)==null?"":row.get(key).toString(); }
    private static Number number(Map<String,Object> row, String key) {
        if (!(row.get(key) instanceof Number number)) throw failure(503, "DEPENDENCY_UNAVAILABLE");
        return number;
    }
    private static UUID uuid(Map<String,Object> row, String key) { return UUID.fromString(text(row,key)); }
    private static UUID nullableUuid(Map<String,Object> row, String key) { return row.get(key)==null?null:uuid(row,key); }
    private static boolean flag(Object value) { return Boolean.TRUE.equals(value) || value instanceof Number number && number.intValue()==1; }
    private static void transaction() {
        if (!TransactionSynchronizationManager.isActualTransactionActive() || TransactionSynchronizationManager.isCurrentTransactionReadOnly()
                || !Objects.equals(TransactionSynchronizationManager.getCurrentTransactionIsolationLevel(),TransactionDefinition.ISOLATION_READ_COMMITTED)) {
            throw failure(503, "DEPENDENCY_UNAVAILABLE");
        }
    }
}
