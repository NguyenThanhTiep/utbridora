package vn.utbridora.auth.modules.internship.ai;

import java.time.*;
import java.time.format.DateTimeFormatter;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import vn.utbridora.auth.modules.internship.domain.WeeklyReportPolicy;
import vn.utbridora.auth.modules.internship.domain.WorkspaceRuleException;
import static vn.utbridora.auth.modules.internship.domain.WorkspaceRuleException.Kind.DENIED;
import static vn.utbridora.auth.operations.WorkflowValues.*;

/** Deterministic event summary. Current assignment state and task deadlines are not historical evidence. */
final class WeeklyDraftTimeline {
    private static final ZoneId ZONE=WeeklyReportPolicy.ZONE;
    private static final DateTimeFormatter DATE=DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm").withZone(ZONE);
    private final JdbcTemplate jdbc;
    private final Clock clock;
    WeeklyDraftTimeline(JdbcTemplate jdbc,Clock clock){this.jdbc=jdbc;this.clock=clock;}
    static final String EVENTS="""
        WITH own AS (
          SELECT a.id,t.title FROM internship_task_assignments a
          JOIN internship_tasks t ON t.id=a.task_id WHERE a.case_id=? AND a.student_user_id=?
        )
        SELECT e.* FROM (
          SELECT a.id assignment_id,a.title,'ASSIGNED' event_kind,l.created_at event_at,0 version_no
          FROM own a JOIN audit_logs l ON l.resource_id=a.id AND l.resource_type='task_assignment'
          AND l.action='TASK_ASSIGNED' AND l.result='SUCCESS'
          UNION ALL
          SELECT a.id,a.title,'STARTED',l.created_at,0 FROM own a JOIN audit_logs l
          ON l.resource_id=a.id AND l.resource_type='task_assignment' AND l.action='TASK_UPDATED'
          AND l.result='SUCCESS' AND JSON_UNQUOTE(JSON_EXTRACT(l.metadata_json,'$.toStatus'))='IN_PROGRESS'
          UNION ALL
          SELECT a.id,a.title,'SUBMITTED',s.submitted_at,s.version_no FROM own a
          JOIN internship_submissions s ON s.assignment_id=a.id
          UNION ALL
          SELECT a.id,a.title,r.verdict,r.created_at,r.reviewed_version_no FROM own a
          JOIN internship_submissions s ON s.assignment_id=a.id
          JOIN internship_submission_reviews r ON r.submission_id=s.id AND r.reviewed_version_no=s.version_no
        ) e WHERE e.event_at>=? AND e.event_at<? ORDER BY e.event_at,e.assignment_id,e.event_kind
        """;
    AiWorkflowAssistService.WeeklyDraftResponse draft(Authentication auth,UUID caseId,LocalDate selected) {
        String user=actor(auth);
        if(jdbc.queryForList("SELECT id FROM internship_cases WHERE id=? AND student_user_id=?",caseId.toString(),user).isEmpty())throw new WorkspaceRuleException(DENIED);
        LocalDate monday=selected==null?LocalDate.now(clock.withZone(ZONE)).with(java.time.temporal.TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY)):selected;
        Instant from,until,due;
        try {
            due=WeeklyReportPolicy.dueAt(monday);
            from=monday.atStartOfDay(ZONE).toInstant();until=monday.plusWeeks(1).atStartOfDay(ZONE).toInstant();
        }catch(DateTimeException invalid){throw failure(422,"REPORT_WEEK_INVALID");}
        var rows=jdbc.queryForList(EVENTS,caseId.toString(),user,LocalDateTime.ofInstant(from,ZoneOffset.UTC),LocalDateTime.ofInstant(until,ZoneOffset.UTC));
        Long missing=jdbc.queryForObject("""
            SELECT COUNT(*) FROM internship_task_assignments a WHERE a.case_id=? AND a.student_user_id=?
            AND NOT EXISTS (SELECT 1 FROM audit_logs l WHERE l.resource_id=a.id AND l.resource_type='task_assignment'
              AND l.action='TASK_ASSIGNED' AND l.result='SUCCESS')
            """,Long.class,caseId.toString(),user);
        boolean complete=missing!=null&&missing==0;
        List<String> work=new ArrayList<>(),issues=new ArrayList<>(),next=new ArrayList<>();
        Set<String> tasks=new HashSet<>();int count=0;
        for(var row:rows) {
            Instant at=instant(row.get("event_at"));String kind=Objects.toString(row.get("event_kind"),"");
            if(at==null||at.isBefore(from)||!at.isBefore(until)||!Set.of("ASSIGNED","STARTED","SUBMITTED","ACCEPT","REQUEST_REVISION").contains(kind)) {complete=false;continue;}
            String title=Objects.toString(row.get("title"),"").strip();
            if(title.isEmpty()||row.get("assignment_id")==null){complete=false;continue;}
            String suffix=" — "+title+" ("+DATE.format(at)+").";
            switch(kind) {
                case "ASSIGNED" -> {work.add("- Được giao nhiệm vụ"+suffix);next.add("- Rà soát yêu cầu nhiệm vụ: "+title+".");}
                case "STARTED" -> work.add("- Có ghi nhận bắt đầu làm"+suffix);
                case "SUBMITTED" -> work.add("- Đã nộp bản "+row.get("version_no")+suffix);
                case "ACCEPT" -> work.add("- Mentor đã chấp nhận bản "+row.get("version_no")+suffix);
                case "REQUEST_REVISION" -> {issues.add("- Mentor yêu cầu sửa bản "+row.get("version_no")+suffix);next.add("- Xem nhận xét và chuẩn bị bản sửa: "+title+".");}
            }
            tasks.add(row.get("assignment_id").toString());count++;
        }
        String notice=count==0?"Chưa có sự kiện được ghi nhận trong tuần đã chọn; hãy tự bổ sung nếu có. Không tự suy ra đã làm hoặc đã hoàn thành.":"Chỉ tổng hợp các sự kiện có thời điểm trong tuần đã chọn; không thay thế việc tự rà soát báo cáo.";
        if(!complete)notice+=" Thiếu lịch sử hoặc dữ liệu không đọc được; bản tổng hợp chưa đầy đủ.";
        return new AiWorkflowAssistService.WeeklyDraftResponse(caseId,monday.toString(),tasks.size(),String.join("\n",work),String.join("\n",issues),String.join("\n",next),"local-db",count,complete,notice,due);
    }
    private static Instant instant(Object value) {
        if(value instanceof Instant at)return at;
        if(value instanceof java.sql.Timestamp at)return at.toInstant();
        if(value instanceof LocalDateTime at)return at.toInstant(ZoneOffset.UTC);
        return null;
    }
}
