package vn.utbridora.auth.notifications;

import java.util.*;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Component;
import vn.utbridora.auth.authorization.*;
import vn.utbridora.auth.collaboration.GroupConversationOwner;
import vn.utbridora.auth.freelance.FreelanceStore;
import vn.utbridora.auth.modules.internship.infrastructure.*;
import vn.utbridora.auth.partner.NetworkNotices;
import vn.utbridora.auth.security.AppPrincipal;
import vn.utbridora.auth.user.Role;
import static vn.utbridora.auth.notifications.NotificationStore.*;
import static vn.utbridora.auth.operations.WorkflowValues.failure;

/** Current business authority is rechecked both before email delivery and resource navigation. */
@Component
public class NotificationAccess {
    final JdbcTemplate jdbc;final AuthorizationPolicy core;final SchoolDelegationAccess school;
    final GroupConversationOwner owners;final OperationsAccess operations;final CaseRuntime cases;
    final ObjectProvider<FreelanceStore> freelance;final ObjectProvider<NetworkNotices> network;final WorkspaceAuthority authority;
    public NotificationAccess(JdbcTemplate j,AuthorizationPolicy c,SchoolDelegationAccess s,GroupConversationOwner o,
        OperationsAccess a,CaseRuntime cases,ObjectProvider<FreelanceStore> f,ObjectProvider<NetworkNotices> n,WorkspaceAuthority authority){
        jdbc=j;core=c;school=s;owners=o;operations=a;this.cases=cases;freelance=f;network=n;this.authority=authority;
    }
    String self(Authentication auth){
        if(!(auth!=null&&auth.isAuthenticated()&&auth.getPrincipal() instanceof AppPrincipal p))throw failure(401,"SESSION_EXPIRED");
        if(jdbc.queryForObject("SELECT COUNT(*) FROM users u WHERE u.id=? AND u.status='ACTIVE' AND u.security_version=? AND (u.locked_until IS NULL OR u.locked_until<=UTC_TIMESTAMP(6)) AND NOT EXISTS(SELECT 1 FROM network_emergency_restrictions r WHERE r.account_id=u.id AND r.restriction_state='ACTIVE')",Integer.class,p.userId(),p.securityVersion())!=1)throw failure(401,"SESSION_EXPIRED");
        return p.userId();
    }
    boolean current(Authentication auth,Map<String,Object> n){
        try {
            String user=self(auth),kind=str(n,"resource_type"),id=str(n,"resource_id");
            if(!user.equals(n.get("recipient_id")))return false;
            return switch(kind){
                case "GROUP","SCREENING_CASE","FREELANCE_AGREEMENT","FREELANCE_APPLICATION" -> {owners.require(auth,kind,id);yield true;}
                case "MEETING" -> {var m=one("SELECT owner_type,owner_id,schedule_version FROM workspace_meetings WHERE id=?",id);owners.require(auth,str(m,"owner_type"),str(m,"owner_id"));yield jdbc.queryForObject("SELECT COUNT(*) FROM workspace_meeting_participants WHERE meeting_id=? AND schedule_version=? AND user_id=? AND removed_at IS NULL",Integer.class,id,m.get("schedule_version"),user)==1;}
                case "SELF" -> true;
                case "CASE" -> canCase(auth,id)&&(!"grades".equals(n.get("category"))||gradeVisible(auth,id));
                case "TASK_ASSIGNMENT" -> canTask(auth,id);
                case "VERIFICATION" -> {var r=one("SELECT enterprise_org_id,school_org_id FROM enterprise_verifications WHERE id=?",id);yield enterprise(auth,str(r,"enterprise_org_id"),"enterprise_verification:enterprise:manage")||school(auth,str(r,"school_org_id"),null,"enterprise_verification:school:review");}
                case "COOPERATION" -> {var r=one("SELECT enterprise_org_id,school_org_id,term_id FROM cooperations WHERE id=?",id);yield enterprise(auth,str(r,"enterprise_org_id"),"enterprise:cooperation:submit")||school(auth,str(r,"school_org_id"),str(r,"term_id"),"cooperation:school:review");}
                case "PROPOSAL" -> {var r=one("SELECT p.student_user_id,c.school_org_id,c.enterprise_org_id,c.term_id FROM proposal_items p JOIN proposal_batches b ON b.id=p.batch_id JOIN cooperations c ON c.id=b.cooperation_id WHERE p.id=?",id);yield student(auth,user,r)||enterprise(auth,str(r,"enterprise_org_id"),"t5:proposal:read")||enterprise(auth,str(r,"enterprise_org_id"),"cooperation:enterprise:read")||school(auth,str(r,"school_org_id"),str(r,"term_id"),"t5:proposal:manage");}
                case "PLACEMENT" -> {var r=one("SELECT student_user_id,school_org_id,enterprise_org_id,term_id FROM placements WHERE id=?",id);yield student(auth,user,r)||enterprise(auth,str(r,"enterprise_org_id"),"t5:proposal:read")||enterprise(auth,str(r,"enterprise_org_id"),"cooperation:enterprise:read")||school(auth,str(r,"school_org_id"),str(r,"term_id"),"placement:school:write");}
                case "NETWORK" -> network.getObject().canOpenNotice(auth,id);
                case "ORGANIZATION_NOTICE" -> jdbc.queryForObject("SELECT COUNT(*) FROM org_notification_outbox WHERE id=? AND recipient_user_id=?",Integer.class,id,user)==1;
                case "FREELANCE_EVENT" -> freelance.getObject().canReadNotification(auth,id);
                default -> false;
            };
        }catch(vn.utbridora.auth.operations.OperationFailure e){if(e.status>=500)throw e;return false;}
        catch(vn.utbridora.auth.modules.internship.domain.WorkspaceRuleException|NoSuchElementException e){return false;}
    }
    private boolean student(Authentication a,String user,Map<String,Object> r){return user.equals(r.get("student_user_id"))&&core.hasOrganization(a,str(r,"school_org_id"),Role.STUDENT,"t3:workspace:read");}
    private boolean gradeVisible(Authentication auth,String id){
        var c=one("SELECT student_user_id,school_org_id,enterprise_org_id,term_id FROM internship_cases WHERE id=?",id);
        if(!self(auth).equals(c.get("student_user_id"))){
            if(school(auth,str(c,"school_org_id"),str(c,"term_id"),"t3:grades:publish"))return true;
            return authority.assignments(auth).stream().anyMatch(a->Objects.equals(a.scope().enterpriseOrgId(),c.get("enterprise_org_id"))&&Objects.equals(a.scope().schoolOrgId(),c.get("school_org_id"))&&Objects.equals(a.scope().termId(),c.get("term_id"))
                &&(a.scope().caseId()==null||a.scope().caseId().equals(id))&&(a.scope().groupId()==null||jdbc.queryForObject("SELECT COUNT(*) FROM internship_cohort_cases WHERE case_id=? AND group_id=?",Integer.class,id,a.scope().groupId())==1)
                &&(a.kind().equals("HR")&&enterprise(auth,str(c,"enterprise_org_id"),"t3:grade_visibility:manage")||a.kind().equals("MENTOR")&&enterprise(auth,str(c,"enterprise_org_id"),"internship:enterprise:evaluate")));
        }
        boolean schoolEnabled=Boolean.TRUE.equals(jdbc.queryForObject("SELECT COALESCE((SELECT enabled FROM internship_school_result_policies WHERE school_org_id=? AND term_id=?),false)",Boolean.class,c.get("school_org_id"),c.get("term_id")));
        boolean enterpriseEnabled=Boolean.TRUE.equals(jdbc.queryForObject("SELECT COALESCE((SELECT enabled FROM internship_grade_visibility WHERE enterprise_org_id=? AND term_id=? AND scope_key=?),(SELECT enabled FROM internship_grade_visibility WHERE enterprise_org_id=? AND term_id=? AND scope_key='ORGANIZATION_TERM'),false)",Boolean.class,c.get("enterprise_org_id"),c.get("term_id"),id,c.get("enterprise_org_id"),c.get("term_id")));
        return schoolEnabled&&enterpriseEnabled&&jdbc.queryForObject("SELECT COUNT(*) FROM internship_evaluations WHERE case_id=? AND published_version IS NOT NULL",Integer.class,id)>0;
    }
    Map<String,Object> one(String sql,Object... args){var rows=jdbc.queryForList(sql,args);if(rows.isEmpty())throw failure(404,"RESOURCE_NOT_FOUND");return rows.getFirst();}
    boolean canCase(Authentication auth,String id){var c=cases.read(UUID.fromString(id));String user=((AppPrincipal)auth.getPrincipal()).userId();return user.equals(c.studentUserId().toString())&&core.hasOrganization(auth,c.schoolOrgId().toString(),Role.STUDENT,"t3:workspace:read")||operations.owner(UUID.fromString(user),c);}
    boolean canTask(Authentication auth,String id){
        var r=one("SELECT a.case_id,a.student_user_id,t.group_id,c.school_org_id,c.enterprise_org_id,c.term_id FROM internship_task_assignments a JOIN internship_tasks t ON t.id=a.task_id JOIN internship_cases c ON c.id=a.case_id WHERE a.id=?",id);
        if(self(auth).equals(r.get("student_user_id")))return student(auth,self(auth),r);
        return authority.canReadTaskNotification(auth,new vn.utbridora.auth.modules.internship.domain.WorkspaceScope(UUID.fromString(str(r,"enterprise_org_id")),UUID.fromString(str(r,"school_org_id")),UUID.fromString(str(r,"term_id"))),UUID.fromString(str(r,"group_id")),UUID.fromString(str(r,"case_id")));
    }
    boolean enterprise(Authentication a,String org,String permission){return core.hasOrganization(a,org,Role.ENTERPRISE,permission);}
    boolean school(Authentication a,String org,String term,String permission){try{school.require(a,org,term,permission);return true;}catch(vn.utbridora.auth.operations.OperationFailure e){if(e.status>=500)throw e;return false;}}
    List<String> candidates(String schoolId,String enterpriseId,String student){var users=new TreeSet<String>();if(student!=null)users.add(student);users.addAll(jdbc.queryForList("SELECT DISTINCT user_id FROM memberships WHERE active=true AND ((organization_id=? AND role='SCHOOL_STAFF') OR (organization_id=? AND role='ENTERPRISE'))",String.class,schoolId,enterpriseId));return List.copyOf(users);}
}
