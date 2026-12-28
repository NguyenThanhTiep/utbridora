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
          SELECT a.id assignment_id,a.title,'ASSIGNED' event_kind,l.created_at event_at,0 version_no,NULL comment
          FROM own a JOIN audit_logs l ON l.resource_id=a.id AND l.resource_type='task_assignment'
          AND l.action='TASK_ASSIGNED' AND l.result='SUCCESS'
          UNION ALL
          SELECT a.id,a.title,'STARTED',l.created_at,0,NULL FROM own a JOIN audit_logs l
          ON l.resource_id=a.id AND l.resource_type='task_assignment' AND l.action='TASK_UPDATED'
          AND l.result='SUCCESS' AND JSON_UNQUOTE(JSON_EXTRACT(l.metadata_json,'$.toStatus'))='IN_PROGRESS'
          UNION ALL
          SELECT a.id,a.title,'SUBMITTED',s.submitted_at,s.version_no,NULL FROM own a
          JOIN internship_submissions s ON s.assignment_id=a.id
          UNION ALL
          SELECT a.id,a.title,r.verdict,r.created_at,r.reviewed_version_no,r.comment FROM own a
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
        Instant observed=clock.instant();
        Instant cutoff=until.isBefore(observed.plusNanos(1000))?until:observed.plusNanos(1000);
        var rows=jdbc.queryForList(EVENTS,caseId.toString(),user,LocalDateTime.ofInstant(from,ZoneOffset.UTC),LocalDateTime.ofInstant(cutoff,ZoneOffset.UTC));
        // Submission versions and their reviews define the causal order when timestamps tie.
        // Alphabetical event-kind order can otherwise make accepted work appear to await review.
        rows=new ArrayList<>(rows);
        rows.sort(Comparator.comparing((Map<String,Object> row)->instant(row.get("event_at")),Comparator.nullsFirst(Comparator.naturalOrder()))
            .thenComparing(row->Objects.toString(row.get("assignment_id"),""))
            .thenComparingLong(WeeklyDraftTimeline::eventVersion)
            .thenComparingInt(row->eventStage(Objects.toString(row.get("event_kind"),""))));
        Long missing=jdbc.queryForObject("""
            SELECT COUNT(*) FROM internship_task_assignments a WHERE a.case_id=? AND a.student_user_id=?
            AND NOT EXISTS (SELECT 1 FROM audit_logs l WHERE l.resource_id=a.id AND l.resource_type='task_assignment'
              AND l.action='TASK_ASSIGNED' AND l.result='SUCCESS')
            """,Long.class,caseId.toString(),user);
        boolean complete=missing!=null&&missing==0;
        List<String> work=new ArrayList<>(),issues=new ArrayList<>(),next=new ArrayList<>();
        Set<String> tasks=new HashSet<>();int count=0;
        Map<String,String> lastKind=new LinkedHashMap<>(),titles=new HashMap<>(),lastComment=new HashMap<>();
        Map<String,List<String>> narratives=new LinkedHashMap<>();Set<String> seen=new HashSet<>();
        for(var row:rows) {
            Instant at=instant(row.get("event_at"));String kind=Objects.toString(row.get("event_kind"),"");
            if(at==null||at.isBefore(from)||!at.isBefore(until)||at.isAfter(observed)||!Set.of("ASSIGNED","STARTED","SUBMITTED","ACCEPT","REQUEST_REVISION").contains(kind)) {complete=false;continue;}
            String title=Objects.toString(row.get("title"),"").strip();
            if(title.isEmpty()||row.get("assignment_id")==null){complete=false;continue;}
            String assignment=row.get("assignment_id").toString(),version=Objects.toString(row.get("version_no"),""),comment=Objects.toString(row.get("comment"),"").strip();
            if(!seen.add(assignment+"|"+kind+"|"+at+"|"+version+"|"+comment))continue;
            String suffix=" ("+DATE.format(at)+").";
            var narrative=narratives.computeIfAbsent(assignment,id->new ArrayList<>());
            switch(kind) {
                case "ASSIGNED" -> narrative.add("Được giao nhiệm vụ; em cần đối chiếu yêu cầu trước khi thực hiện"+suffix);
                case "STARTED" -> narrative.add("Em có ghi nhận bắt đầu thực hiện nhiệm vụ"+suffix);
                case "SUBMITTED" -> narrative.add("Đã nộp bản "+version+" để Mentor xem xét"+suffix);
                case "ACCEPT" -> narrative.add("Mentor đã chấp nhận bản "+version+suffix);
                case "REQUEST_REVISION" -> {narrative.add("Mentor yêu cầu sửa bản "+version+(comment.isEmpty()?"":": “"+comment+"”")+suffix);lastComment.put(assignment,"Mentor yêu cầu sửa bản "+version+(comment.isEmpty()?"":": “"+comment+"”"));}
            }
            tasks.add(assignment);lastKind.put(assignment,kind);titles.put(assignment,title);count++;
        }
        narratives.forEach((id,parts)->work.add("- "+titles.get(id)+": "+String.join(" ",parts)));
        lastKind.forEach((id,kind)->{String title=titles.get(id);switch(kind){
            case "ASSIGNED" -> next.add("- Rà soát yêu cầu nhiệm vụ: "+title+".");
            case "STARTED" -> next.add("- Tiếp tục phần việc đang thực hiện: "+title+".");
            case "REQUEST_REVISION" -> {next.add("- Xem nhận xét và bắt đầu chỉnh sửa theo luồng chuẩn: "+title+".");issues.add("- Nội dung cần xử lý đối với "+title+": "+lastComment.get(id)+". Đây là yêu cầu chỉnh sửa, không phải khó khăn do sinh viên tự khai.");}
            case "SUBMITTED" -> next.add("- Theo dõi phản hồi của Mentor, không tự nộp trùng: "+title+".");
            default -> { /* Accepted work is not an outstanding task. */ }
        }});
        var backlog=jdbc.queryForList("""
            SELECT DISTINCT a.id,t.title FROM internship_task_assignments a JOIN internship_tasks t ON t.id=a.task_id
            WHERE a.case_id=? AND a.student_user_id=? AND EXISTS (SELECT 1 FROM audit_logs l
              WHERE l.resource_id=a.id AND l.resource_type='task_assignment' AND l.action='TASK_ASSIGNED' AND l.result='SUCCESS' AND l.created_at<?)
              AND NOT EXISTS (SELECT 1 FROM internship_submissions s JOIN internship_submission_reviews r ON r.submission_id=s.id
                WHERE s.assignment_id=a.id AND r.verdict='ACCEPT' AND r.created_at<?)
            ORDER BY a.id
            """,caseId.toString(),user,LocalDateTime.ofInstant(cutoff,ZoneOffset.UTC),LocalDateTime.ofInstant(cutoff,ZoneOffset.UTC));
        for(var item:backlog)if(item.get("id")!=null&&!tasks.contains(item.get("id").toString()))next.add("- Rà soát việc đã được giao chưa có xác nhận hoàn thành trước cuối tuần: "+Objects.toString(item.get("title"),"Nhiệm vụ")+"; kiểm tra trạng thái hiện hành trước khi tiếp tục.");
        String notice=count==0?"Chưa có sự kiện được ghi nhận trong tuần đã chọn; hãy tự bổ sung nếu có. Không tự suy ra đã làm hoặc đã hoàn thành.":"Chỉ tổng hợp các sự kiện có thời điểm trong tuần đã chọn; không thay thế việc tự rà soát báo cáo.";
        if(!complete)notice+=" Thiếu lịch sử hoặc dữ liệu không đọc được; bản tổng hợp chưa đầy đủ.";
        Long evidence=jdbc.queryForObject("""
            SELECT COUNT(DISTINCT f.id) FROM internship_task_assignments a
            JOIN internship_submissions s ON s.assignment_id=a.id
            JOIN internship_submission_files sf ON sf.submission_id=s.id
            JOIN files f ON f.id=sf.file_id AND f.deleted_at IS NULL AND f.scan_status='CLEAN' AND f.owner_user_id=a.student_user_id
            JOIN file_bindings b ON b.file_id=f.id AND b.binding_kind='TASK_ASSIGNMENT' AND b.resource_id=a.id AND b.purpose='SUBMISSION'
            WHERE a.case_id=? AND a.student_user_id=? AND s.submitted_at>=? AND s.submitted_at<?
            """,Long.class,caseId.toString(),user,LocalDateTime.ofInstant(from,ZoneOffset.UTC),LocalDateTime.ofInstant(cutoff,ZoneOffset.UTC));
        notice+=evidence!=null&&evidence>0?" Có "+evidence+" tệp minh chứng của bài nộp trong tuần có metadata kiểm tra an toàn; cần rà soát quyền và tệp khi sử dụng.":" Chưa ghi nhận tệp minh chứng đã kiểm tra an toàn trong các bài nộp tuần này; có thể bổ sung thủ công.";
        notice+=" Minh chứng: hệ thống chưa đọc nội dung tệp/liên kết; kiểm tra các minh chứng của bài nộp trước khi tự gắn vào báo cáo. Không tự đính kèm minh chứng.";
        return new AiWorkflowAssistService.WeeklyDraftResponse(caseId,monday.toString(),tasks.size(),String.join("\n",work),String.join("\n",issues),String.join("\n",next),"local-db",count,complete,notice,due);
    }
    private static long eventVersion(Map<String,Object> row) {
        Object value=row.get("version_no");
        if(value instanceof Number number)return number.longValue();
        try{return Long.parseLong(Objects.toString(value,"0"));}catch(NumberFormatException invalid){return 0;}
    }
    private static int eventStage(String kind) {
        return switch(kind){case "ASSIGNED"->0;case "STARTED"->1;case "SUBMITTED"->2;default->3;};
    }
    private static Instant instant(Object value) {
        if(value instanceof Instant at)return at;
        if(value instanceof java.sql.Timestamp at)return at.toInstant();
        if(value instanceof LocalDateTime at)return at.toInstant(ZoneOffset.UTC);
        return null;
    }
}
