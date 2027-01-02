package vn.utbridora.auth.notifications;

import java.time.*;
import java.util.*;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import static vn.utbridora.auth.notifications.NotificationStore.*;
import static vn.utbridora.auth.notifications.NotificationProjection.notice;
import static vn.utbridora.auth.operations.WorkflowValues.JSON;

/** Due-date generation is part of the dedupe key. Submitted/closed tasks never get new reminders. */
@Component
public class NotificationReminders {
    final JdbcTemplate jdbc;final NotificationProjection projection;final Clock clock;final NotificationAccess access;
    public NotificationReminders(JdbcTemplate j,NotificationProjection p,@Qualifier("onboardingClock")Clock clock,NotificationAccess access){jdbc=j;projection=p;this.clock=clock;this.access=access;}
    public record Policy(List<Integer> beforeMinutes,int overdueMinutes){}
    Policy policy(String group,String term){
        for(String key:List.of("GROUP:"+group,"TERM:"+term,"GLOBAL")){
            var rows=jdbc.queryForList("SELECT * FROM notification_reminder_policies WHERE scope_key=?",key);
            if(!rows.isEmpty()){var r=rows.getFirst();var offsets=new ArrayList<Integer>();for(var n:JSON.readTree(r.get("before_minutes_json").toString()))offsets.add(n.asInt());return new Policy(offsets,((Number)r.get("overdue_minutes")).intValue());}
        }throw new IllegalStateException("Missing default reminder policy");
    }
    @Transactional public int run(){
        jdbc.queryForObject("SELECT lock_name FROM core_locks WHERE lock_name='NOTIFICATION_CENTER_PROJECTION' FOR UPDATE",String.class);
        String after=jdbc.queryForObject("SELECT reminder_cursor FROM notification_center_settings WHERE id=1",String.class);
        var rows=jdbc.queryForList("SELECT a.id AS assignment_id,a.student_user_id,a.state AS assignment_state,t.due_at,t.group_id,c.* FROM internship_task_assignments a JOIN internship_tasks t ON t.id=a.task_id JOIN internship_cases c ON c.id=a.case_id JOIN placements p ON p.id=c.placement_id WHERE a.state IN ('NEW','IN_PROGRESS','REVISION_REQUIRED') AND c.state='IN_PROGRESS' AND p.state='ACTIVE' AND p.effective_at<=UTC_TIMESTAMP(6) AND (? IS NULL OR a.id>?) ORDER BY a.id LIMIT 200",after,after);
        for(var r:rows)task(r);
        jdbc.update("UPDATE notification_center_settings SET reminder_cursor=? WHERE id=1",rows.size()<200?null:str(rows.getLast(),"assignment_id"));
        weekly();rsvp();return rows.size();
    }
    private void task(Map<String,Object> r){
        Instant due=time(r,"due_at"),now=clock.instant();var p=policy(str(r,"group_id"),str(r,"term_id"));
        if(due.isBefore(time(jdbc.queryForMap("SELECT started_at FROM notification_center_settings WHERE id=1"),"started_at").minusSeconds(86400)))return;
        List<Integer> offsets=p.beforeMinutes().stream().distinct().sorted().toList();int slot=-1;
        if(!now.isBefore(due.plusSeconds(p.overdueMinutes()*60L)))slot=0;
        else if(now.isBefore(due))for(int offset:offsets)if(!now.isBefore(due.minusSeconds(offset*60L))){slot=offset;break;}
        if(slot<0)return;
        String key="TASK_DUE:"+str(r,"assignment_id")+":"+due.toEpochMilli()+":"+slot;
        String title=slot==0?"Nhiệm vụ thực tập đã quá hạn nộp":"Nhiệm vụ thực tập sắp đến hạn nộp";
        var n=notice(key,"REMINDER",str(r,"assignment_id"),"deadlines","TASK_ASSIGNMENT",str(r,"assignment_id"),null,null,r,title,
            "Hạn nộp: "+due.atZone(ZoneId.of("Asia/Ho_Chi_Minh")).format(java.time.format.DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm"))+". Mở nhiệm vụ để nộp bài hoặc kiểm tra tình trạng.",now);
        projection.deliver(str(r,"student_user_id"),n);
        if(slot==0)for(String user:access.candidates(str(r,"school_org_id"),str(r,"enterprise_org_id"),null))if(!user.equals(r.get("student_user_id")))projection.deliver(user,n);
    }
    private void weekly(){
        String after=jdbc.queryForObject("SELECT report_cursor FROM notification_center_settings WHERE id=1",String.class);
        var rows=jdbc.queryForList("SELECT c.*,p.start_date,p.end_date,(SELECT group_id FROM internship_cohort_cases cc WHERE cc.case_id=c.id LIMIT 1) AS group_id FROM internship_cases c JOIN placements p ON p.id=c.placement_id WHERE c.state='IN_PROGRESS' AND p.state='ACTIVE' AND p.effective_at<=UTC_TIMESTAMP(6) AND (? IS NULL OR c.id>?) ORDER BY c.id LIMIT 200",after,after);
        Instant now=clock.instant(),cutoff=time(jdbc.queryForMap("SELECT started_at FROM notification_center_settings WHERE id=1"),"started_at").minusSeconds(86400);
        LocalDate monday=now.atZone(ZoneId.of("Asia/Ho_Chi_Minh")).toLocalDate().with(java.time.temporal.TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
        for(var c:rows)for(LocalDate week:List.of(monday.minusWeeks(1),monday)){
            LocalDate start=LocalDate.parse(c.get("start_date").toString()),end=LocalDate.parse(c.get("end_date").toString());
            if(week.isAfter(end)||week.plusDays(6).isBefore(start))continue;
            Instant due=vn.utbridora.auth.modules.internship.domain.WeeklyReportPolicy.dueAt(week);if(due.isBefore(cutoff))continue;
            var reports=jdbc.queryForList("SELECT r.current_revision_no,v.state FROM internship_weekly_reports r JOIN internship_weekly_report_revisions v ON v.report_id=r.id AND v.revision_no=r.current_revision_no WHERE r.case_id=? AND r.week_start=?",c.get("id"),week);
            if(!reports.isEmpty()&&!"DRAFT".equals(reports.getFirst().get("state")))continue;
            if(friday(week,now)) {
                var friday=notice("WEEKLY_FRIDAY:"+str(c,"id")+":"+week,"REMINDER",str(c,"id"),"reports","CASE",str(c,"id"),"WEEKLY_REPORT",null,c,"Bạn có báo cáo tuần cần hoàn thiện",
                    "Hãy kiểm tra nội dung và nộp trước hạn "+due.atZone(ZoneId.of("Asia/Ho_Chi_Minh")).format(java.time.format.DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm"))+".",now);
                projection.deliverInApp(str(c,"student_user_id"),friday);
            }
            int generation=reports.isEmpty()?1:((Number)reports.getFirst().get("current_revision_no")).intValue();var p=policy(str(c,"group_id"),str(c,"term_id"));int slot=slot(due,now,p);if(slot<0)continue;
            var n=notice("WEEKLY_DUE:"+str(c,"id")+":"+week+":"+generation+":"+slot,"REMINDER",str(c,"id"),"reports","CASE",str(c,"id"),"WEEKLY_REPORT",null,c,slot==0?"Báo cáo tuần đã quá hạn nộp":"Báo cáo tuần sắp đến hạn nộp","Tuần từ "+week+". Mở Báo cáo tuần để hoàn tất và nộp báo cáo.",now);
            projection.deliver(str(c,"student_user_id"),n);
            if(slot==0)for(String user:access.candidates(str(c,"school_org_id"),str(c,"enterprise_org_id"),null))if(!user.equals(c.get("student_user_id")))projection.deliver(user,n);
        }
        jdbc.update("UPDATE notification_center_settings SET report_cursor=? WHERE id=1",rows.size()<200?null:str(rows.getLast(),"id"));
    }
    private int slot(Instant due,Instant now,Policy p){
        if(!now.isBefore(due.plusSeconds(p.overdueMinutes()*60L)))return 0;
        if(now.isBefore(due))for(int offset:p.beforeMinutes().stream().distinct().sorted().toList())if(!now.isBefore(due.minusSeconds(offset*60L)))return offset;
        return -1;
    }
    static boolean friday(LocalDate week,Instant now){
        var date=now.atZone(vn.utbridora.auth.modules.internship.domain.WeeklyReportPolicy.ZONE).toLocalDate();
        return week.getDayOfWeek()==DayOfWeek.MONDAY&&date.equals(week.plusDays(4));
    }
    private void rsvp(){
        for(var m:jdbc.queryForList("SELECT * FROM workspace_meetings WHERE state IN ('SCHEDULED','OPEN') AND starts_at<=DATE_ADD(UTC_TIMESTAMP(6),INTERVAL 15 MINUTE) AND ends_at>UTC_TIMESTAMP(6) ORDER BY starts_at,id LIMIT 100")){
            for(String user:jdbc.queryForList("SELECT user_id FROM workspace_meeting_participants WHERE meeting_id=? AND schedule_version=? AND response IS NULL AND removed_at IS NULL AND user_id<>?",String.class,m.get("id"),m.get("schedule_version"),m.get("host_user_id"))){
                String owner=str(m,"owner_type"),oid=str(m,"owner_id");
                projection.deliver(user,notice("RSVP_DUE:"+str(m,"id")+":"+m.get("schedule_version"),"REMINDER",str(m,"id"),"meetings","MEETING",str(m,"id"),owner,oid,projection.ownerScope(owner,oid),"Cuộc họp sắp bắt đầu, bạn chưa phản hồi tham dự","Mở lịch họp, chọn Tham dự và gửi phản hồi trước khi xin vào phòng.",clock.instant()));
            }
        }
    }
    boolean currentForMail(Map<String,Object> n){
        String key=str(n,"event_key");
        if(key.startsWith("WEEKLY_DUE:")){
            String[] parts=key.split(":");
            var scopes=jdbc.queryForList("SELECT c.term_id,(SELECT group_id FROM internship_cohort_cases cc WHERE cc.case_id=c.id LIMIT 1) AS group_id FROM internship_cases c JOIN placements p ON p.id=c.placement_id WHERE c.id=? AND c.state='IN_PROGRESS' AND p.state='ACTIVE'",n.get("resource_id"));if(scopes.isEmpty())return false;
            var scope=scopes.getFirst();Instant due=vn.utbridora.auth.modules.internship.domain.WeeklyReportPolicy.dueAt(LocalDate.parse(parts[2]));
            if(slot(due,clock.instant(),policy(str(scope,"group_id"),str(scope,"term_id")))!=Integer.parseInt(parts[4]))return false;
            var reports=jdbc.queryForList("SELECT r.current_revision_no,v.state FROM internship_weekly_reports r JOIN internship_weekly_report_revisions v ON v.report_id=r.id AND v.revision_no=r.current_revision_no WHERE r.case_id=? AND r.week_start=?",n.get("resource_id"),parts[2]);
            return reports.isEmpty()?parts[3].equals("1"):"DRAFT".equals(reports.getFirst().get("state"))&&num(reports.getFirst(),"current_revision_no")==Integer.parseInt(parts[3]);
        }
        if(key.startsWith("TASK_DUE:")){
            String[] parts=key.split(":");var rows=jdbc.queryForList("SELECT a.state,t.due_at,t.group_id,c.term_id,c.state AS case_state,p.state AS placement_state FROM internship_task_assignments a JOIN internship_tasks t ON t.id=a.task_id JOIN internship_cases c ON c.id=a.case_id JOIN placements p ON p.id=c.placement_id WHERE a.id=?",n.get("resource_id"));
            if(rows.isEmpty())return false;var r=rows.getFirst();
            return Set.of("NEW","IN_PROGRESS","REVISION_REQUIRED").contains(r.get("state"))&&"IN_PROGRESS".equals(r.get("case_state"))&&"ACTIVE".equals(r.get("placement_state"))&&time(r,"due_at").toEpochMilli()==Long.parseLong(parts[2])&&slot(time(r,"due_at"),clock.instant(),policy(str(r,"group_id"),str(r,"term_id")))==Integer.parseInt(parts[3]);
        }
        if(key.startsWith("RSVP_DUE:"))return jdbc.queryForObject("SELECT COUNT(*) FROM workspace_meetings m JOIN workspace_meeting_participants p ON p.meeting_id=m.id AND p.schedule_version=m.schedule_version WHERE m.id=? AND m.schedule_version=? AND p.user_id=? AND p.response IS NULL AND p.removed_at IS NULL AND m.state IN ('SCHEDULED','OPEN') AND m.ends_at>UTC_TIMESTAMP(6)",Integer.class,n.get("resource_id"),Long.parseLong(key.split(":")[2]),n.get("recipient_id"))==1;
        return true;
    }
}
