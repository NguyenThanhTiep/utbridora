package vn.utbridora.auth.notifications;

import java.util.*;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Component;
import static vn.utbridora.auth.notifications.NotificationStore.*;
import static vn.utbridora.auth.operations.WorkflowValues.failure;

/** Only fixed same-origin application routes are emitted. URLs carry IDs, never credentials. */
@Component
public class NotificationTargets {
    final NotificationAccess access;
    public NotificationTargets(NotificationAccess a){access=a;}
    String href(Authentication auth,Map<String,Object> n){
        String resource=str(n,"resource_type"),id=str(n,"resource_id"),user=access.self(auth);UUID.fromString(id);
        if("CASE".equals(resource)&&str(n,"event_key")!=null&&str(n,"event_key").startsWith("WEEKLY_FRIDAY:")){
            var c=access.one("SELECT student_user_id FROM internship_cases WHERE id=?",id);
            if(!user.equals(c.get("student_user_id")))throw failure(404,"RESOURCE_NOT_FOUND");
            String week=str(n,"event_key").split(":")[2];vn.utbridora.auth.modules.internship.domain.WeeklyReportPolicy.dueAt(java.time.LocalDate.parse(week));
            return "/thuc-tap/bao-cao-danh-gia#case="+id+"&weekStart="+week;
        }
        return switch(resource){
            case "SELF" -> "/tai-khoan";
            case "GROUP","FREELANCE_AGREEMENT","FREELANCE_APPLICATION" -> conversation(resource,id);
            case "SCREENING_CASE" -> "/tuyen-chon?recordId="+id;
            case "MEETING" -> {var m=access.one("SELECT owner_type,owner_id FROM workspace_meetings WHERE id=?",id);yield conversation(str(m,"owner_type"),str(m,"owner_id"))+"#meeting="+id;}
            case "TASK_ASSIGNMENT" -> {var a=access.one("SELECT case_id,student_user_id FROM internship_task_assignments WHERE id=?",id);yield (user.equals(a.get("student_user_id"))?"/thuc-tap/nhiem-vu":"/workspace/cases/"+a.get("case_id"))+"#assignment="+id;}
            case "CASE" -> {var c=access.one("SELECT student_user_id FROM internship_cases WHERE id=?",id);boolean own=user.equals(c.get("student_user_id"));yield own?(Set.of("reports","grades").contains(str(n,"category"))?"/thuc-tap/bao-cao-danh-gia#"+("grades".equals(n.get("category"))?"result":"case")+"="+id:"/thuc-tap/cua-toi#case="+id):"grades".equals(n.get("category"))?"/workspace/evaluations#result="+id:"/workspace/cases/"+id+("reports".equals(n.get("category"))?"#case="+id:"");}
            case "NETWORK" -> {var r=access.one("SELECT target_type,target_id,scope_org_id FROM network_notifications WHERE id=? AND recipient_user_id=?",id,user);yield "CONNECTION".equals(r.get("target_type"))?"/partners/connections/"+r.get("target_id")+"?workspace="+r.get("scope_org_id"):(access.jdbc.queryForObject("SELECT COUNT(*) FROM network_review_cases WHERE id=? AND assigned_reviewer_id=?",Integer.class,r.get("target_id"),user)>0?"/admin/review-cases/":"/partners/review-cases/")+r.get("target_id");}
            case "ORGANIZATION_NOTICE" -> {var r=access.one("SELECT application_id,template_code FROM org_notification_outbox WHERE id=? AND recipient_user_id=?",id,user);yield r.get("application_id")!=null?"/onboarding/applications/"+r.get("application_id"):str(r,"template_code").contains("MEMBER")?"/onboarding/member-invitations":"/onboarding";}
            case "FREELANCE_EVENT" -> {var e=access.one("SELECT resource_type,resource_id,project_id FROM freelance_events WHERE id=?",id);boolean assignment="ASSIGNMENT".equals(e.get("resource_type"));yield "/freelance?resourceType="+(assignment?"PROJECT":e.get("resource_type"))+"&recordId="+(assignment?e.get("project_id"):e.get("resource_id"));}
            case "PROPOSAL","PLACEMENT","COOPERATION","VERIFICATION" -> portal(auth,n,resource,id);
            default -> throw failure(404,"RESOURCE_NOT_FOUND");
        };
    }
    private String portal(Authentication auth,Map<String,Object> n,String kind,String id){
        String school=str(n,"school_org_id"),enterprise=str(n,"enterprise_org_id"),term=str(n,"term_id");
        String permission=switch(kind){case "VERIFICATION"->"enterprise_verification:school:review";case "COOPERATION"->"cooperation:school:review";case "PLACEMENT"->"placement:school:write";default->"t5:proposal:manage";};
        if(kind.equals("PLACEMENT")){var p=access.one("SELECT student_user_id FROM placements WHERE id=?",id);if(access.self(auth).equals(p.get("student_user_id")))return "/thuc-tap/cua-toi";}
        String proposalScope="";
        if(kind.equals("PROPOSAL")){var p=access.one("SELECT p.student_user_id,p.invitation_id,p.batch_id,b.cooperation_id FROM proposal_items p JOIN proposal_batches b ON b.id=p.batch_id WHERE p.id=?",id);if(access.self(auth).equals(p.get("student_user_id")))return p.get("invitation_id")==null?"/loi-moi":"/loi-moi/"+p.get("invitation_id");proposalScope="&cooperationId="+p.get("cooperation_id")+"&proposalId="+p.get("batch_id");}
        boolean schoolSide=access.school(auth,school,term,permission);String page=switch(kind){case "VERIFICATION"->"verifications";case "COOPERATION"->"cooperations";case "PROPOSAL"->"proposals";default->"placements";};
        return "/"+(schoolSide?"school":"enterprise")+"/"+page+"?orgId="+(schoolSide?school:enterprise)+(school!=null?"&schoolId="+school:"")+(term!=null?"&termId="+term:"")+"&recordId="+id+proposalScope;
    }
    private static String conversation(String type,String id){if(!Set.of("GROUP","SCREENING_CASE","FREELANCE_AGREEMENT","FREELANCE_APPLICATION").contains(type))throw failure(404,"RESOURCE_NOT_FOUND");UUID.fromString(id);return "/trao-doi?ownerType="+type+"&ownerId="+id;}
}
