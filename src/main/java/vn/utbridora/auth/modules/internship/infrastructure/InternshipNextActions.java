package vn.utbridora.auth.modules.internship.infrastructure;

import java.time.*;
import java.util.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.utbridora.auth.modules.internship.ai.*;
import vn.utbridora.auth.modules.internship.api.TaskDtos.*;
import vn.utbridora.auth.operations.OperationFailure;
import static vn.utbridora.auth.operations.WorkflowValues.*;

/** Advice and resolution only. No model, ledger, notification or command dependency. */
@Service
public class InternshipNextActions {
    public record Action(String key,String title,String reason,String handler,String missing,String state,Instant dueAt,Instant assignedAt,
                         String kind,UUID taskId,UUID assignmentId,UUID submissionId,UUID reportId,String weekStart,boolean enabled,int rank,long version) {}
    public record Advice(UUID caseId,String source,String version,List<Action> actions,String coverage) {}
    @org.springframework.beans.factory.annotation.Autowired(required=false)
    @org.springframework.beans.factory.annotation.Qualifier("onboardingClock")
    private Clock clock = Clock.systemUTC();
    private final WorkspaceRuntime workspace;private final StudentAssistAccess students;private final AiReviewDraftAccess reviews;private final JdbcTemplate jdbc;
    public InternshipNextActions(WorkspaceRuntime workspace,StudentAssistAccess students,AiReviewDraftAccess reviews,JdbcTemplate jdbc){this.workspace=workspace;this.students=students;this.reviews=reviews;this.jdbc=jdbc;}
    @Transactional(isolation=org.springframework.transaction.annotation.Isolation.READ_COMMITTED) public Advice advise(Authentication auth,UUID caseId,LocalDate selectedWeek) {
        var ref=workspace.caseRef(auth,caseId);boolean own=ref.studentUserId().toString().equals(actor(auth));
        if(own)students.week(auth,caseId,selectedWeek);
        var actions=new ArrayList<Action>();int page=0;WorkspaceRuntime.Page<TaskDto> part;boolean complete=true;
        do {
            part=workspace.tasks(auth,null,caseId,null,null,null,page++,100);
            for(var task:part.content())for(var a:task.assignments())if(a.caseId().equals(caseId)) {
                if(own&&!a.studentUserId().toString().equals(actor(auth)))continue;
                String state=a.state().name();if(a.state()==AssignmentState.COMPLETED)continue;
                boolean allowed=own;
                if(!own&&a.state()==AssignmentState.SUBMITTED&&a.currentSubmissionId()!=null) {
                    try {reviews.submission(auth,a.currentSubmissionId());allowed=true;}
                    catch(OperationFailure denied){if(denied.status>=500)throw denied;}
                    catch(vn.utbridora.auth.modules.internship.domain.WorkspaceRuleException denied){if(denied.kind()==vn.utbridora.auth.modules.internship.domain.WorkspaceRuleException.Kind.UNAVAILABLE)throw denied;}
                }
                if(!own&&!allowed)continue;
                String reason=reason(state,task.dueAt(),clock.instant());
                Instant assignedAt=assignedAt(a.assignmentId());
                String kind=!own?"SUBMISSION":"TASK";
                actions.add(new Action("assignment:"+a.assignmentId(),task.title(),reason,own?"Sinh viên":"Mentor phụ trách",
                    a.state()==AssignmentState.SUBMITTED&&own?"Chờ Mentor nhận xét":"",state,task.dueAt(),assignedAt,kind,task.taskId(),a.assignmentId(),a.currentSubmissionId(),null,null,
                    !own||a.state()!=AssignmentState.SUBMITTED,rank(state,task.dueAt(),clock.instant()),a.version()));
            }
            if(page>=100&&page<part.totalPages()){complete=false;break;}
        }while(page<part.totalPages());
        LocalDate week=selectedWeek==null?LocalDate.now(clock.withZone(vn.utbridora.auth.modules.internship.domain.WeeklyReportPolicy.ZONE)).with(java.time.temporal.TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY)):selectedWeek;
        vn.utbridora.auth.modules.internship.domain.WeeklyReportPolicy.dueAt(week);
        if(own)students.week(auth,caseId,week);
        var reports=jdbc.queryForList("SELECT r.id,r.version,r.current_revision_no,v.state FROM internship_weekly_reports r JOIN internship_weekly_report_revisions v ON v.report_id=r.id AND v.revision_no=r.current_revision_no WHERE r.case_id=? AND r.week_start=?",caseId.toString(),week);
        UUID report=reports.isEmpty()?null:UUID.fromString(reports.getFirst().get("id").toString());String reportState=reports.isEmpty()?"MISSING":reports.getFirst().get("state").toString();
        boolean reportAllowed=own;
        if(!own&&"SUBMITTED".equals(reportState))try{reviews.report(auth,report);reportAllowed=true;}catch(OperationFailure denied){if(denied.status>=500)throw denied;}catch(vn.utbridora.auth.modules.internship.domain.WorkspaceRuleException denied){/* No review action without the canonical guard. */}
        if(reportAllowed)actions.add(new Action("report:"+week,"Báo cáo tuần",switch(reportState){case "DRAFT"->"Bạn có bản nháp cần hoàn thiện";case "SUBMITTED"->own?"Đang chờ Mentor nhận xét":"Có báo cáo đang chờ bạn nhận xét";case "REVIEWED"->"Báo cáo đã có nhận xét; mở để xem";default->"Chưa có báo cáo cho tuần được chọn";},own?"Sinh viên":"Mentor phụ trách","",reportState,vn.utbridora.auth.modules.internship.domain.WeeklyReportPolicy.dueAt(week),null,"REPORT",null,null,null,report,week.toString(),true,6,reports.isEmpty()?0:((Number)reports.getFirst().get("version")).longValue()));
        actions.sort(Comparator.comparingInt(Action::rank).thenComparing(Action::dueAt,Comparator.nullsLast(Comparator.naturalOrder())).thenComparing(Action::key));
        String version=digest(ref.toString()+actions.toString()+complete);
        return new Advice(caseId,"java",version,List.copyOf(actions),complete?"Đã kiểm tra đủ các trang công việc được phép của hồ sơ đang chọn.":"Danh sách chưa đầy đủ: đã kiểm tra 100 trang; không kết luận toàn bộ hồ sơ.");
    }
    @Transactional(isolation=org.springframework.transaction.annotation.Isolation.READ_COMMITTED) public Action resolve(Authentication auth,UUID caseId,LocalDate week,String key,String version) {
        var current=advise(auth,caseId,week);
        if(!current.version().equals(version))throw failure(409,"VERSION_CONFLICT");
        return current.actions().stream().filter(a->a.key().equals(key)&&a.enabled()).findFirst().orElseThrow(()->failure(409,"STATE_CONFLICT"));
    }
    static int rank(String state,Instant due,Instant now) {
        if(!Set.of("NEW","IN_PROGRESS","REVISION_REQUIRED").contains(state))return 9;
        if(due!=null&&due.isBefore(now))return 0;
        if(state.equals("REVISION_REQUIRED"))return 1;
        if(due!=null&&!due.isAfter(now.plus(Duration.ofHours(48))))return 2;
        return state.equals("IN_PROGRESS")?3:4;
    }
    static String reason(String state,Instant due,Instant now) {
        if(state.equals("SUBMITTED"))return "Đang chờ Mentor nhận xét; không cần nộp lại";
        String text=switch(state){case "REVISION_REQUIRED"->"Xem nhận xét và bắt đầu chỉnh sửa trước khi nộp lại";case "IN_PROGRESS"->"Tiếp tục công việc và chuẩn bị minh chứng";default->"Bạn chưa bắt đầu nhiệm vụ được giao";};
        if(due!=null&&due.isBefore(now))return "Đã quá hạn; "+text.toLowerCase(Locale.ROOT);
        if(due!=null&&!due.isAfter(now.plus(Duration.ofHours(48))))return "Sắp đến hạn trong 48 giờ; "+text.toLowerCase(Locale.ROOT);
        return text;
    }
    private Instant assignedAt(UUID id) {
        var values=jdbc.queryForList("SELECT MIN(created_at) AS assigned_at FROM audit_logs WHERE resource_id=? AND resource_type='task_assignment' AND action='TASK_ASSIGNED' AND result='SUCCESS'",id.toString());
        if(values.isEmpty())return null;Object at=values.getFirst().get("assigned_at");
        return at instanceof java.sql.Timestamp t?t.toInstant():at instanceof LocalDateTime t?t.toInstant(ZoneOffset.UTC):at instanceof Instant t?t:null;
    }
    private static String digest(String text){try{return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(text.getBytes(StandardCharsets.UTF_8)));}catch(java.security.NoSuchAlgorithmException unavailable){throw new IllegalStateException(unavailable);}}
}
