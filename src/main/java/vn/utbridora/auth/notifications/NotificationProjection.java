package vn.utbridora.auth.notifications;

import java.time.*;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import static vn.utbridora.auth.notifications.NotificationStore.*;
import static vn.utbridora.auth.operations.WorkflowValues.JSON;

/** Projects committed sources, never a browser's current-state approximation or a role grant. */
@Component
public class NotificationProjection {
    final NotificationStore store;final NotificationAccess access;final JdbcTemplate jdbc;
    public NotificationProjection(NotificationStore s,NotificationAccess a,JdbcTemplate j){store=s;access=a;jdbc=j;}
    @Transactional public int project(){
        jdbc.queryForObject("SELECT lock_name FROM core_locks WHERE lock_name='NOTIFICATION_CENTER_PROJECTION' FOR UPDATE",String.class);
        int count=collaboration()+network()+organization()+freelance()+audit();reconcileRead();return count;
    }
    private void reconcileRead(){
        jdbc.update("UPDATE notification_center_items n JOIN collaboration_notifications s ON n.source_id=s.id AND n.recipient_id=s.recipient_id SET n.read_at=s.read_at,n.version=n.version+1 WHERE n.source_type='COLLAB' AND n.read_at IS NULL AND s.read_at IS NOT NULL");
        jdbc.update("UPDATE notification_center_items n JOIN network_notifications s ON n.source_id=s.id AND n.recipient_id=s.recipient_user_id SET n.read_at=s.read_at,n.version=n.version+1 WHERE n.source_type='NETWORK' AND n.read_at IS NULL AND s.read_at IS NOT NULL");
        jdbc.update("UPDATE notification_center_items n JOIN freelance_notifications s ON n.source_id=s.id AND n.recipient_id=s.recipient_id SET n.read_at=s.read_at,n.version=n.version+1 WHERE n.source_type='FREELANCE' AND n.read_at IS NULL AND s.read_at IS NOT NULL");
    }
    private int collaboration(){
        var rows=jdbc.queryForList("SELECT n.*,c.owner_type,c.owner_id FROM collaboration_notifications n JOIN collaboration_conversations c ON c.id=n.conversation_id LEFT JOIN notification_center_sources x ON x.source_type='COLLAB' AND x.source_id=n.id WHERE x.source_id IS NULL ORDER BY n.created_at,n.id LIMIT 200");
        for(var r:rows){String type=str(r,"notification_type"),owner=str(r,"owner_type"),oid=str(r,"owner_id"),event=str(r,"event_id");
            String category=switch(type){case "MEETING_CHANGED"->"meetings";case "SCREENING_CHANGED"->"screening";case "FREELANCE_CHANGED"->"freelance";default->"chat";};
            String resource=category.equals("chat")?owner:category.equals("meetings")?"MEETING":category.equals("screening")?"SCREENING_CASE":"FREELANCE_EVENT";
            String rid=category.equals("chat")?oid:category.equals("freelance")?event:str(r,"resource_id");
            String key=category.equals("freelance")?"FREELANCE:"+event:"COLLAB:"+str(r,"id");
            var scope=ownerScope(owner,oid);
            store.insert(str(r,"recipient_id"),notice(key,"COLLAB",str(r,"id"),category,resource,rid,owner,oid,scope,str(r,"safe_title"),"Mở nội dung để xem cập nhật theo quyền hiện hành.",time(r,"created_at")),time(r,"read_at"),true);
            store.processedNow("COLLAB",str(r,"id"));
        }return rows.size();
    }
    private int network(){
        var rows=jdbc.queryForList("SELECT n.* FROM network_notifications n LEFT JOIN notification_center_sources x ON x.source_type='NETWORK' AND x.source_id=n.id WHERE x.source_id IS NULL ORDER BY n.created_at,n.id LIMIT 200");
        for(var r:rows){String event=str(r,"event_type");String title=event.contains("REMINDER")?"Đề nghị kết nối đang chờ phản hồi":event.contains("EXPIRED")?"Đề nghị kết nối đã hết hạn":event.startsWith("REVIEW")?"Hồ sơ xem xét có cập nhật":"Đề nghị kết nối có cập nhật";
            store.insert(str(r,"recipient_user_id"),notice("NETWORK:"+str(r,"id"),"NETWORK",str(r,"id"),"network","NETWORK",str(r,"id"),null,null,Map.of(),title,"Mở đề nghị hoặc hồ sơ xem xét để xử lý.",time(r,"created_at")),time(r,"read_at"),false);
            store.processedNow("NETWORK",str(r,"id"));
        }return rows.size();
    }
    private int organization(){
        var rows=jdbc.queryForList("SELECT n.* FROM org_notification_outbox n LEFT JOIN notification_center_sources x ON x.source_type='ORG' AND x.source_id=n.id WHERE n.recipient_user_id IS NOT NULL AND n.template_code<>'NETWORK_EVENT_V1' AND x.source_id IS NULL ORDER BY n.created_at,n.id LIMIT 200");
        for(var r:rows){String code=str(r,"template_code");String title=code.contains("MEMBER")?"Lời mời thành viên có cập nhật":code.contains("MANDATE")?"Quyền đại diện của bạn đã thay đổi":code.contains("NOMINATION")?"Đề cử đại diện có cập nhật":code.contains("EMERGENCY")?"Phạm vi tài khoản hoặc tổ chức có thay đổi":"Hồ sơ tổ chức có cập nhật";
            store.insert(str(r,"recipient_user_id"),notice("ORG:"+str(r,"id"),"ORG",str(r,"id"),"organization","ORGANIZATION_NOTICE",str(r,"id"),null,null,Map.of(),title,"Mở hồ sơ tổ chức hoặc lời mời để xem trạng thái hiện hành.",time(r,"created_at")),null,false);
            store.processedNow("ORG",str(r,"id"));
        }return rows.size();
    }
    private int freelance(){
        var rows=jdbc.queryForList("SELECT n.id AS notice_id,n.recipient_id,n.read_at,e.* FROM freelance_notifications n JOIN freelance_events e ON e.id=n.event_id LEFT JOIN notification_center_sources x ON x.source_type='FREELANCE' AND x.source_id=n.id WHERE x.source_id IS NULL ORDER BY e.created_at,n.id LIMIT 200");
        for(var r:rows){var p=access.one("SELECT school_org_id,enterprise_org_id,term_id FROM freelance_projects WHERE id=?",r.get("project_id"));String id=str(r,"id");
            store.insert(str(r,"recipient_id"),notice("FREELANCE:"+id,"FREELANCE",str(r,"notice_id"),"freelance","FREELANCE_EVENT",id,null,null,p,freelanceTitle(str(r,"event_type")),"Mở dự án, đơn ứng tuyển hoặc công việc liên quan để xem cập nhật.",time(r,"created_at")),time(r,"read_at"),true);
            store.processedNow("FREELANCE",str(r,"notice_id"));
        }return rows.size();
    }
    private int audit(){
        var rows=jdbc.queryForList("SELECT a.* FROM audit_logs a JOIN notification_center_settings s ON s.id=1 LEFT JOIN notification_center_sources x ON x.source_type='AUDIT' AND x.source_id=a.id WHERE a.created_at>=DATE_SUB(s.started_at,INTERVAL 90 DAY) AND a.result='SUCCESS' AND x.source_id IS NULL AND (a.action LIKE 'ENTERPRISE_VERIF%' OR a.action LIKE 'COOPERATION_%' OR a.action LIKE 'PROPOSAL_%' OR a.action LIKE 'INTERNSHIP_INVITATION_%' OR a.action='INVITATION_RESPONDED' OR a.action LIKE 'PROFILE_SHARE%' OR a.action LIKE 'PLACEMENT_%' OR a.action LIKE 'TASK_%' OR a.action LIKE 'SUBMISSION_%' OR a.action LIKE 'MEETING_ADMISSION_%' OR a.action LIKE 'WEEKLY_REPORT_%' OR a.action LIKE 'EVALUATION_%' OR a.action LIKE 'CASE_%' OR a.action LIKE 'INTERNSHIP_CASE_%' OR a.action LIKE 'COORDINATION_%' OR a.action LIKE 'ORG_MANDATE_%' OR a.action LIKE 'CONTEXT_ASSIGNMENT_%' OR a.action IN ('GROUP_MEMBERSHIP_CHANGED','GRADE_VISIBILITY_CHANGED','SCHOOL_RESULT_VISIBILITY_CHANGED','CAPABILITY_GRANTED','CAPABILITY_REVOKED','HIRING_INTEREST_CHANGED')) ORDER BY a.created_at,a.id LIMIT 300");
        for(var r:rows){try{projectAudit(r);}catch(vn.utbridora.auth.operations.OperationFailure missing){if(missing.status!=404)throw missing;}store.processedNow("AUDIT",str(r,"id"));}return rows.size();
    }
    private void projectAudit(Map<String,Object> e){
        String action=str(e,"action"),id=str(e,"resource_id");if(action==null||id==null)return;
        String resource=null,rid=id,category=null,title=null,owner=null,ownerId=null;
        Map<String,Object> scope=null;String student=null;
        if(Set.of("ENTERPRISE_VERIFICATION_SUBMITTED","ENTERPRISE_VERIFICATION_REJECTED","ENTERPRISE_VERIFICATION_CHANGES_REQUESTED","ENTERPRISE_VERIFIED").contains(action)){
            resource="VERIFICATION";category="verification";scope=access.one("SELECT school_org_id,enterprise_org_id FROM enterprise_verifications WHERE id=?",id);
            title=switch(action){case "ENTERPRISE_VERIFICATION_REJECTED"->"Hồ sơ xác minh doanh nghiệp bị từ chối";case "ENTERPRISE_VERIFICATION_SUBMITTED"->"Có hồ sơ xác minh doanh nghiệp cần duyệt";case "ENTERPRISE_VERIFIED"->"Hồ sơ xác minh doanh nghiệp đã được duyệt";default->"Hồ sơ xác minh cần bổ sung";};
        }else if(action.startsWith("COOPERATION_")&&!action.contains("DRAFT")){
            var rows=jdbc.queryForList("SELECT school_org_id,enterprise_org_id,term_id FROM cooperations WHERE id=?",id);if(rows.isEmpty())return;scope=rows.getFirst();resource="COOPERATION";category="cooperation";title="Đề nghị hợp tác có cập nhật";
        }else if(action.equals("PROPOSAL_ITEM_DECIDED")||action.startsWith("INTERNSHIP_INVITATION_")||action.equals("INVITATION_RESPONDED")||action.equals("PROFILE_SHARED")||action.equals("PROFILE_SHARE_REVOKED")){
            if(action.startsWith("INTERNSHIP_INVITATION_")||action.equals("INVITATION_RESPONDED")){var links=jdbc.queryForList("SELECT proposal_item_id FROM internship_invitations WHERE id=?",String.class,id);if(links.isEmpty())return;rid=links.getFirst();}
            if(action.startsWith("PROFILE_SHARE")){var links=jdbc.queryForList("SELECT id FROM proposal_items WHERE share_id=?",String.class,id);if(links.isEmpty())return;rid=links.getFirst();}
            var rows=jdbc.queryForList("SELECT p.student_user_id,c.school_org_id,c.enterprise_org_id,c.term_id FROM proposal_items p JOIN proposal_batches b ON b.id=p.batch_id JOIN cooperations c ON c.id=b.cooperation_id WHERE p.id=?",rid);if(rows.isEmpty())return;
            scope=rows.getFirst();student=str(scope,"student_user_id");resource="PROPOSAL";category="proposal";title=action.contains("EXPIRED")?"Lời mời hoặc đề xuất thực tập đã hết hạn":action.contains("REVOKED")?"Lời mời hoặc đề xuất thực tập đã được rút lại":action.contains("INVITATION")?"Lời mời thực tập có cập nhật":"Hồ sơ ứng viên thực tập có cập nhật";
        }else if(action.startsWith("PLACEMENT_")){
            scope=access.one("SELECT school_org_id,enterprise_org_id,term_id,student_user_id FROM placements WHERE id=?",id);student=str(scope,"student_user_id");resource="PLACEMENT";category="placement";
            title=switch(action){case "PLACEMENT_CREATED"->"Hồ sơ tiếp nhận thực tập đang chờ phê duyệt";case "PLACEMENT_APPROVED"->"Hồ sơ tiếp nhận thực tập đã được duyệt";case "PLACEMENT_CANCELLED"->"Hồ sơ tiếp nhận thực tập đã bị hủy";case "PLACEMENT_COMPLETED"->"Hồ sơ tiếp nhận thực tập đã hoàn tất";case "PLACEMENT_ACTIVATED"->"Hồ sơ thực tập đã bắt đầu có hiệu lực";default->"Hồ sơ tiếp nhận thực tập có cập nhật";};
        }else if(action.equals("TASK_ASSIGNED")||action.equals("TASK_UPDATED")||action.equals("TASK_COMMENTED")||action.startsWith("SUBMISSION_")){
            if(action.startsWith("SUBMISSION_")){rid=meta(e,"assignmentId");if(rid==null)return;}
            var rows=jdbc.queryForList("SELECT c.* FROM internship_task_assignments a JOIN internship_cases c ON c.id=a.case_id WHERE a.id=?",rid);if(rows.isEmpty())return;scope=rows.getFirst();student=str(scope,"student_user_id");resource="TASK_ASSIGNMENT";category="tasks";
            title=action.equals("TASK_ASSIGNED")?"Bạn có nhiệm vụ thực tập được giao":action.equals("TASK_COMMENTED")?"Nhiệm vụ thực tập có bình luận mới":action.equals("SUBMISSION_REVIEWED")?"Bài nộp nhiệm vụ đã có phản hồi":action.startsWith("SUBMISSION_")?"Có bài nộp nhiệm vụ thực tập":"Nhiệm vụ thực tập có cập nhật";
        }else if(action.equals("MEETING_ADMISSION_REQUESTED")){
            var m=access.one("SELECT host_user_id,owner_type,owner_id FROM workspace_meetings WHERE id=?",id);
            if(Objects.equals(m.get("host_user_id"),e.get("actor_id")))return;
            var n=notice("AUDIT:"+str(e,"id"),"AUDIT",str(e,"id"),"meetings","MEETING",id,str(m,"owner_type"),str(m,"owner_id"),ownerScope(str(m,"owner_type"),str(m,"owner_id")),"Có người xin vào phòng chờ","Mở phòng họp để duyệt yêu cầu tham gia.",time(e,"created_at"));
            deliver(str(m,"host_user_id"),n);return;
        }else if(action.startsWith("WEEKLY_REPORT_")&&!action.contains("DRAFT")){
            rid=meta(e,"caseId");if(rid==null)return;scope=access.one("SELECT * FROM internship_cases WHERE id=?",rid);resource="CASE";student=str(scope,"student_user_id");category="reports";owner="WEEKLY_REPORT";ownerId=id;title=action.contains("SUBMITTED")?"Có báo cáo tuần đã nộp":action.contains("REVIEWED")?"Báo cáo tuần đã có phản hồi":"Báo cáo tuần có cập nhật";
        }else if(action.startsWith("EVALUATION_")&&!action.contains("DRAFT_SAVED")){
            rid=meta(e,"caseId");if(rid==null)return;scope=access.one("SELECT * FROM internship_cases WHERE id=?",rid);resource="CASE";student=str(scope,"student_user_id");category="grades";owner="EVALUATION";ownerId=id;title=action.contains("PUBLISHED")?"Đánh giá thực tập đã được công bố":action.contains("REVISION")?"Đánh giá thực tập đang được điều chỉnh":"Có đánh giá thực tập đã nộp";
        }else if(action.equals("GROUP_MEMBERSHIP_CHANGED")||action.equals("HIRING_INTEREST_CHANGED")||action.startsWith("CASE_")||action.startsWith("COORDINATION_")||action.startsWith("INTERNSHIP_CASE_")){
            rid=meta(e,"caseId");if(rid==null)rid=id;
            if(action.startsWith("COORDINATION_")){var linked=jdbc.queryForList("SELECT case_id FROM internship_coordination_issues WHERE id=?",String.class,id);if(linked.isEmpty())return;rid=linked.getFirst();}
            var rows=jdbc.queryForList("SELECT * FROM internship_cases WHERE id=?",rid);if(rows.isEmpty())return;scope=rows.getFirst();student=str(scope,"student_user_id");resource="CASE";category="operations";title=action.equals("GROUP_MEMBERSHIP_CHANGED")?"Phân nhóm thực tập đã thay đổi":action.contains("CLOSED")?"Hồ sơ thực tập đã kết thúc":"Hồ sơ thực tập có yêu cầu phối hợp hoặc cập nhật";
        }else if(action.equals("GRADE_VISIBILITY_CHANGED")||action.equals("SCHOOL_RESULT_VISIBILITY_CHANGED")){
            var fields=JSON.readTree(e.get("metadata_json").toString());if(!fields.path("enabled").asBoolean())return;
            String term=meta(e,"termId");if(term==null&&meta(e,"caseId")!=null)term=str(access.one("SELECT term_id FROM internship_cases WHERE id=?",meta(e,"caseId")),"term_id");
            if(term==null&&action.equals("SCHOOL_RESULT_VISIBILITY_CHANGED"))term=id;
            // HR audit uses the term as resource id; a case-specific policy also supplies caseId.
            if(term==null)term=id;
            String onlyCase=meta(e,"caseId"),enterprise=meta(e,"enterpriseOrgId");
            for(var c:jdbc.queryForList("SELECT * FROM internship_cases WHERE term_id=? AND (? IS NULL OR id=?) AND (? IS NULL OR enterprise_org_id=?)",term,onlyCase,onlyCase,enterprise,enterprise)){
                var n=notice("AUDIT:"+str(e,"id")+":"+str(c,"id"),"AUDIT",str(e,"id"),"grades","CASE",str(c,"id"),"EVALUATION",null,c,"Kết quả thực tập đã được mở xem","Mở kết quả thực tập để xem theo quyền hiện hành.",time(e,"created_at"));deliver(str(c,"student_user_id"),n);
            }return;
        }else if(action.equals("CAPABILITY_GRANTED")||action.equals("CAPABILITY_REVOKED")){
            var users=jdbc.queryForList("SELECT user_id FROM internship_context_assignments WHERE id=? UNION SELECT user_id FROM school_delegations WHERE id=?",String.class,id,id);
            for(String user:users)store.insert(user,notice("AUDIT:"+str(e,"id"),"AUDIT",str(e,"id"),"organization","SELF",id,null,null,Map.of(),"Phân công hoặc quyền nghiệp vụ của bạn đã thay đổi","Mở tài khoản để kiểm tra phạm vi và nhiệm vụ hiện hành.",time(e,"created_at")),null,true);return;
        }else if(action.startsWith("ORG_MANDATE_")||action.startsWith("CONTEXT_ASSIGNMENT_")){
            if(action.equals("ORG_MANDATE_REVOKED")&&jdbc.queryForObject("SELECT COUNT(*) FROM org_notification_outbox o JOIN organization_mandates m ON m.subject_user_id=o.recipient_user_id WHERE m.id=? AND o.template_code='ORG_MANDATE_REVOKED_V1' AND o.created_at BETWEEN DATE_SUB(?,INTERVAL 5 SECOND) AND DATE_ADD(?,INTERVAL 5 SECOND)",Integer.class,id,e.get("created_at"),e.get("created_at"))>0)return;
            var users=action.startsWith("ORG_")
                ? jdbc.queryForList("SELECT subject_user_id FROM organization_mandates WHERE id=?",String.class,id)
                : jdbc.queryForList("SELECT user_id FROM internship_context_assignments WHERE id=?",String.class,id);
            for(String user:users)store.insert(user,notice("AUDIT:"+str(e,"id"),"AUDIT",str(e,"id"),"organization","SELF",id,null,null,Map.of(),"Phân công hoặc quyền đại diện của bạn đã thay đổi","Mở tài khoản và kiểm tra phạm vi hiện hành.",time(e,"created_at")),null,true);return;
        }else return;
        var n=notice("AUDIT:"+str(e,"id"),"AUDIT",str(e,"id"),category,resource,rid,owner,ownerId,scope,title,"Mở nội dung liên quan để kiểm tra và xử lý theo quyền hiện hành.",time(e,"created_at"));
        if(category.equals("grades")&&!action.equals("EVALUATION_PUBLISHED"))student=null;
        for(String user:access.candidates(str(scope,"school_org_id"),str(scope,"enterprise_org_id"),student))if(!Objects.equals(user,e.get("actor_id"))&&!(category.equals("grades")&&!action.equals("EVALUATION_PUBLISHED")&&Objects.equals(user,scope.get("student_user_id"))))deliver(user,n);
    }
    void deliver(String user,Notice n){var subject=access.core.currentSubject(user).orElse(null);if(subject==null)return;var candidate=new HashMap<String,Object>();candidate.put("recipient_id",user);candidate.put("resource_type",n.resource());candidate.put("resource_id",n.resourceId());candidate.put("category",n.category());if(access.current(subject,candidate))store.insert(user,n,null,true);}
    Map<String,Object> ownerScope(String kind,String id){
        var rows=switch(kind){case "GROUP"->jdbc.queryForList("SELECT c.school_org_id,c.enterprise_org_id,c.term_id FROM internship_groups g JOIN internship_cohorts c ON c.id=g.cohort_id WHERE g.id=?",id);case "SCREENING_CASE"->jdbc.queryForList("SELECT p.school_org_id,p.enterprise_org_id,p.term_id FROM screening_cases c JOIN screening_plans p ON p.id=c.plan_id WHERE c.id=?",id);case "FREELANCE_APPLICATION"->jdbc.queryForList("SELECT p.school_org_id,p.enterprise_org_id,p.term_id FROM freelance_applications a JOIN freelance_projects p ON p.id=a.project_id WHERE a.id=?",id);case "FREELANCE_AGREEMENT"->jdbc.queryForList("SELECT p.school_org_id,p.enterprise_org_id,p.term_id FROM freelance_agreements a JOIN freelance_projects p ON p.id=a.project_id WHERE a.id=?",id);default->List.<Map<String,Object>>of();};return rows.isEmpty()?Map.of():rows.getFirst();
    }
    static Notice notice(String key,String source,String sourceId,String category,String resource,String resourceId,String owner,String ownerId,Map<String,Object> scope,String title,String message,Instant at){return new Notice(key,source,sourceId,category,resource,resourceId,owner,ownerId,str(scope,"school_org_id"),str(scope,"enterprise_org_id"),str(scope,"term_id"),title,message,at);}
    private static String meta(Map<String,Object> e,String field){if(e.get("metadata_json")==null)return null;var v=JSON.readTree(e.get("metadata_json").toString()).get(field);return v==null||v.isNull()?null:v.asString();}
    private static String freelanceTitle(String event){return switch(event){case "APPLIED"->"Có đơn ứng tuyển Freelance";case "CREATED","REPLACED"->"Có dự án hoặc offer Freelance mới";case "ACCEPTED"->"Công việc Freelance đã được chấp nhận";case "DELIVERED"->"Có sản phẩm Freelance đã nộp";case "REVISION_REQUIRED"->"Sản phẩm Freelance cần chỉnh sửa";case "CANCELLED","CANCELLATION_REQUESTED","CANCELLATION_ESCALATED","CANCELLATION_REJECTED"->"Yêu cầu hủy Freelance có cập nhật";case "CLOSED"->"Công việc Freelance đã hoàn tất";default->"Công việc Freelance có cập nhật";};}
}
