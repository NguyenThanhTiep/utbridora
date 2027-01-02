package vn.utbridora.auth.partner;

import java.util.*;
import java.util.regex.Pattern;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import vn.utbridora.auth.security.AppPrincipal;
import static vn.utbridora.auth.partner.AssistantController.*;

/**
 * 100% local, zero-token, zero-egress live-metrics responder for the floating Portal Assistant ("U").
 * Answers scoped personal/group/organization count queries directly from MySQL strictly for the
 * authenticated principal without ever sending database records to any external LLM or exposing
 * unconsented student PII.
 */
@Component
public class AssistantLiveStatsService {
    private static final Logger log = LoggerFactory.getLogger(AssistantLiveStatsService.class);

    private static final Pattern HOW_OR_WHERE = Pattern.compile(
        "\\b(o dau|the nao|lam sao|cach |la gi|dieu kien|dung de lam gi|dung lam gi|tai sao|vi sao|huong dan cach|huong dan thao tac|huong dan quy trinh|huong dan su dung|huong dan toi lam|huong dan minh lam|quy trinh|buoc nao|can gi)\\b");
    private static final Pattern LIVE_INTENT = Pattern.compile(
        "\\b(bao nhieu|may |con may|con bao nhieu|hien co|dang co|chua nop|chua xong|chua lam|qua han|cho duyet|cho nhan xet|cho phan hoi|cho xet|dang cho|thong ke nhanh|tom tat nhanh|thieu ky nang|so sanh ky nang|ky nang con thieu)\\b"
        + "|\\b(tien do|tinh hinh|cong viec|nhiem vu|loi moi|ho so|nhom|ky nang)\\s+(?:cua )?(?:toi|minh|em|nhom minh|nhom toi|truong minh|cong ty minh|doanh nghiep minh)\\b");

    private final JdbcTemplate jdbc;
    private final AssistantStatsAccess access;
    private final AssistantAdminStats admin;
    public AssistantLiveStatsService(JdbcTemplate jdbc,AssistantStatsAccess access){this(jdbc,access,null);}
    @org.springframework.beans.factory.annotation.Autowired
    public AssistantLiveStatsService(JdbcTemplate jdbc,AssistantStatsAccess access,AssistantAdminStats admin){this.jdbc=jdbc;this.access=access;this.admin=admin;}

    @org.springframework.transaction.annotation.Transactional(isolation=org.springframework.transaction.annotation.Isolation.READ_COMMITTED)
    public Optional<Answer> tryAnswer(AppPrincipal principal,AssistantKnowledge.Context context,Chat chat) {
        if(principal==null||context==null||context.publicPage()||chat==null||chat.message()==null)return Optional.empty();
        String q=TrainedIntentModel.fold(chat.message());
        if(q.isBlank()||HOW_OR_WHERE.matcher(q).find()||!LIVE_INTENT.matcher(q).find())return Optional.empty();
        try {
            var scope=access.resolve(principal,context,chat);
            Answer result=switch(scope.role()) {
                case "STUDENT"->mentions(q,"ky nang")?new AssistantSkillGap(jdbc).answer(principal.userId(),scope):student(principal,scope,q);
                case "ENTERPRISE"->scope.caseId()!=null?caseTasks(principal,scope):"MENTOR".equals(scope.kind())?mentor(principal,scope):enterprise(principal,scope);
                case "SCHOOL_STAFF"->scope.caseId()!=null?caseTasks(principal,scope):school(principal,scope);
                case "ADMIN"->admin==null?unavailable("Chưa kết nối được các hàng đợi quản trị.",scope.label()):admin.answer(principal);
                default->unavailable("Chưa xác nhận được phạm vi thống kê.",scope.label());
            };
            if(!scope.equals(access.resolve(principal,context,chat)))return Optional.of(unavailable("Phạm vi vừa thay đổi. Hãy chọn lại phạm vi rồi hỏi lại.","chưa xác nhận"));
            return Optional.of(result);
        }catch(AssistantStatsAccess.SelectionRequired missing){return Optional.of(unavailable("Hãy chọn tổ chức, trường/kỳ hoặc phân công thực tập trước khi hỏi thống kê.","chưa chọn"));}
        catch(RuntimeException failure){
            log.debug("Local stats unavailable: {}",failure.getClass().getSimpleName());
            return Optional.of(unavailable("Dữ liệu chưa đầy đủ hoặc quyền đã đổi; chưa thể xác nhận thống kê. Chọn lại phạm vi hoặc mở màn hình nghiệp vụ để kiểm tra.","chưa xác nhận"));
        }
    }
    private Answer student(AppPrincipal p,AssistantStatsAccess.Scope s,String q) {
        if(mentions(q,"loi moi","nguyen vong","offer","freelance")&&!mentions(q,"nhiem vu","tien do","qua han","chua nop")) {
            long invites=count("SELECT COUNT(*) FROM internship_invitations i JOIN proposal_items pi ON pi.id=i.proposal_item_id JOIN proposal_batches pb ON pb.id=pi.batch_id JOIN cooperations c ON c.id=pb.cooperation_id WHERE i.student_user_id=? AND i.state='PENDING' AND c.school_org_id=? AND c.term_id=?",p.userId(),s.school(),s.term());
            boolean permitted=access.metric(p,s,"student:preference:self:manage");
            String preferences=permitted?String.valueOf(count("SELECT COUNT(*) FROM student_preferences WHERE student_user_id=? AND school_org_id=? AND term_id=?",p.userId(),s.school(),s.term())):"chưa có quyền đọc";
            return answer("Lời mời đang chờ: "+invites+"; nguyện vọng đã gửi trong kỳ: "+preferences+". Số liệu Freelance thuộc phạm vi riêng; mở Freelance để kiểm tra.","LIVE_STATS_STUDENT",s,permitted&&!mentions(q,"freelance","offer"),List.of(new Action("Lời mời","route","/loi-moi")),null,null);
        }
        if(!access.metric(p,s,"t3:workspace:read"))return unavailable("Chưa có quyền đọc công việc trong phạm vi này.",s.label());
        return tasks(p,s,"a.student_user_id=? AND c.school_org_id=? AND c.term_id=? AND (? IS NULL OR a.case_id=?)",new Object[]{p.userId(),s.school(),s.term(),s.caseId(),s.caseId()},"LIVE_STATS_STUDENT");
    }
    private Answer mentor(AppPrincipal p,AssistantStatsAccess.Scope s) {
        if(s.group()==null||!access.metric(p,s,"t3:workspace:read"))return unavailable("Chưa xác nhận được nhóm Mentor đang chọn.",s.label());
        return tasks(p,s,"c.enterprise_org_id=? AND c.school_org_id=? AND c.term_id=? AND t.group_id=? AND (? IS NULL OR a.case_id=?)",new Object[]{s.organization(),s.school(),s.term(),s.group(),s.caseId(),s.caseId()},"LIVE_STATS_MENTOR");
    }
    private Answer caseTasks(AppPrincipal p,AssistantStatsAccess.Scope s) {
        if(!access.metric(p,s,"t3:workspace:read"))return unavailable("Chưa có quyền đọc hồ sơ đang chọn.",s.label());
        return tasks(p,s,"c.school_org_id=? AND c.term_id=? AND a.case_id=? AND (? IS NULL OR c.enterprise_org_id=?)",new Object[]{s.school(),s.term(),s.caseId(),s.organization(),s.organization()},"LIVE_STATS_CASE");
    }
    private Answer tasks(AppPrincipal p,AssistantStatsAccess.Scope s,String where,Object[] params,String intent) {
        String from=" FROM internship_task_assignments a JOIN internship_tasks t ON t.id=a.task_id JOIN internship_groups g ON g.id=t.group_id JOIN internship_cohorts c ON c.id=g.cohort_id WHERE "+where;
        long total=count("SELECT COUNT(*)"+from,params);boolean complete=total<=1000,denied=false;long read=0,open=0,submitted=0,revision=0,done=0,overdue=0;Set<String> seen=new HashSet<>();
        for(int offset=0;offset<Math.min(total,1000);offset+=100) {
            var args=new ArrayList<Object>(Arrays.asList(params));args.add(100);args.add(offset);
            var rows=jdbc.queryForList("SELECT a.id,a.case_id,t.group_id,a.state,CASE WHEN t.due_at<UTC_TIMESTAMP(6) AND a.state NOT IN ('SUBMITTED','COMPLETED') THEN 1 ELSE 0 END AS is_overdue"+from+" ORDER BY a.id LIMIT ? OFFSET ?",args.toArray());
            for(var row:rows) {
                if(!seen.add(String.valueOf(row.get("id")))){complete=false;continue;}
                if(!access.task(p,s,String.valueOf(row.get("group_id")),String.valueOf(row.get("case_id")))){complete=false;denied=true;continue;}
                switch(String.valueOf(row.get("state"))){case "NEW","IN_PROGRESS"->open++;case "SUBMITTED"->submitted++;case "REVISION_REQUIRED"->revision++;case "COMPLETED"->done++;default->{complete=false;continue;}}
                read++;if(row.get("is_overdue") instanceof Number n&&n.intValue()==1)overdue++;
            }
            if(rows.size()<100)break;
        }
        if(read!=total)complete=false;
        String label="STUDENT".equals(s.role())?read+" nhiệm vụ":"MENTOR".equals(s.kind())&&s.caseId()==null?"1 nhóm đang phụ trách trong phân công được chọn, "+read+" lượt giao việc":read+" lượt giao việc trong hồ sơ đang chọn";
        return answer("Tiến độ ("+label+"):\n• Việc chưa bắt đầu / đang làm: "+open+"\n• Bài nộp đang chờ Mentor nhận xét: "+submitted+"\n• Cần sửa: "+revision+"\n• Đã hoàn thành: "+done+"\n• "+overdue+("STUDENT".equals(s.role())?" nhiệm vụ đang quá hạn.":" lượt đang quá hạn."),intent,s,complete,List.of(new Action("Nhiệm vụ thực tập","route","STUDENT".equals(s.role())?"/thuc-tap/nhiem-vu":"/workspace/internship/groups")),read,denied?null:total);
    }
    private Answer enterprise(AppPrincipal p,AssistantStatsAccess.Scope s) {
        List<String> lines=new ArrayList<>();boolean complete=true;
        String filter="enterprise_org_id=? AND (? IS NULL OR school_org_id=?) AND (? IS NULL OR term_id=?)";
        Object[] args={s.organization(),s.school(),s.school(),s.term(),s.term()};
        if(access.metric(p,s,"cooperation:enterprise:create")) {
            lines.add("• Nhu cầu thực tập: "+count("SELECT COUNT(*) FROM demands WHERE "+filter+" AND soft_deleted_at IS NULL",args));
            lines.add("• Đề nghị hợp tác chờ duyệt / bổ sung: "+count("SELECT COUNT(*) FROM cooperations WHERE "+filter+" AND state IN ('SUBMITTED','NEEDS_CHANGES')",args));
            lines.add("• Hợp tác đã duyệt: "+count("SELECT COUNT(*) FROM cooperations WHERE "+filter+" AND state='APPROVED'",args));
        }else complete=false;
        if(access.metric(p,s,"t3:workspace:read") && "HR".equals(s.kind())) {
            // Current HR assignment is mandatory for T3 aggregate data, including requests from another screen.
            if(s.term()!=null && s.school()!=null && access.assignedHr(p,s)) {
                lines.add("• Đợt thực tập đang quản lý: "+count("SELECT COUNT(*) FROM internship_cohorts WHERE "+filter,args));
                lines.add("• Hồ sơ thực tập đang thực hiện: "+count("SELECT COUNT(*) FROM internship_cases WHERE "+filter+" AND state='IN_PROGRESS'",args));
            }else {complete=false;lines.add("• Chọn phân công HR để xem đợt và hồ sơ thực tập.");}
        }else complete=false;
        return answer(String.join("\n",lines),"LIVE_STATS_ENTERPRISE",s,complete,List.of(new Action("Không gian thực tập","route","/workspace/internship/overview")),null,null);
    }
    private Answer school(AppPrincipal p,AssistantStatsAccess.Scope s) {
        List<String> lines=new ArrayList<>();boolean complete=true;
        if(access.metric(p,s,"enterprise_verification:school:review"))lines.add("• Hồ sơ xác minh chờ duyệt theo trường (không gắn kỳ): "+count("SELECT COUNT(*) FROM enterprise_verifications WHERE school_org_id=? AND state='SUBMITTED'",s.school()));else complete=false;
        if(access.metric(p,s,"cooperation:school:review"))lines.add("• Hợp tác chờ duyệt trong kỳ: "+count("SELECT COUNT(*) FROM cooperations WHERE school_org_id=? AND term_id=? AND state='SUBMITTED'",s.school(),s.term()));else complete=false;
        if(access.metric(p,s,"t3:workspace:read"))lines.add("• Hồ sơ thực tập đang thực hiện trong kỳ: "+count("SELECT COUNT(*) FROM internship_cases WHERE school_org_id=? AND term_id=? AND state='IN_PROGRESS'",s.school(),s.term()));else complete=false;
        return answer(String.join("\n",lines),"LIVE_STATS_SCHOOL",s,complete,List.of(new Action("Theo dõi thực tập","route","/school/internship-cases")),null,null);
    }
    private long count(String sql,Object... args){Long n=jdbc.queryForObject(sql,Long.class,args);if(n==null||n<0)throw new IllegalStateException("Unknown count");return n;}
    private static boolean mentions(String q,String... terms){for(String term:terms)if(AssistantKnowledge.contains(q,term))return true;return false;}
    private static Answer answer(String text,String intent,AssistantStatsAccess.Scope scope,boolean complete,List<Action> actions,Long read,Long total) {
        String notice=complete?"Số liệu thuộc phạm vi đã xác nhận.":"Dữ liệu chưa đầy đủ: một số mục chưa có quyền đọc hoặc chỉ được tổng hợp một phần.";
        return new Answer(notice+"\nPhạm vi: "+scope.label()+".\n"+text,"local-db",intent,1,actions,List.of(),List.of(),new StatsCoverage(complete,read,total,scope.label(),notice));
    }
    private static Answer unavailable(String text,String scope){return new Answer(text,"local-db","LIVE_STATS_UNAVAILABLE",1,List.of(),List.of(),List.of(),new StatsCoverage(false,0L,null,scope,"Dữ liệu chưa đầy đủ; chưa thể kết luận."));}
}
