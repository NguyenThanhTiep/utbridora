package vn.utbridora.auth.notifications;

import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.utbridora.auth.modules.internship.infrastructure.WorkspaceAuthority;
import vn.utbridora.auth.user.Role;
import static vn.utbridora.auth.notifications.NotificationStore.*;
import static vn.utbridora.auth.operations.WorkflowValues.*;

/** Reuses existing school/assignment management authority; never an email-send permission. */
@Service
public class NotificationPolicies {
    final JdbcTemplate jdbc;final NotificationAccess access;final NotificationReminders reminders;
    public NotificationPolicies(JdbcTemplate j,NotificationAccess a,NotificationReminders r){jdbc=j;access=a;reminders=r;}
    public record Change(Long expectedVersion,List<Integer> beforeMinutes,Integer overdueMinutes){}
    String key(Authentication auth,String kind,String id){
        access.self(auth);uuid(id);
        if("TERM".equals(kind)){
            var t=access.one("SELECT school_org_id FROM terms WHERE id=?",id);
            if(!access.school(auth,str(t,"school_org_id"),id,"t3:coordinator:confirm"))throw failure(404,"RESOURCE_NOT_FOUND");
        }else if("GROUP".equals(kind)){
            var g=access.one("SELECT c.school_org_id,c.enterprise_org_id,c.term_id FROM internship_groups g JOIN internship_cohorts c ON c.id=g.cohort_id WHERE g.id=?",id);
            WorkspaceAuthority.Assignment a;try{a=access.authority.selected(auth);}catch(vn.utbridora.auth.modules.internship.domain.WorkspaceRuleException denied){throw failure(404,"RESOURCE_NOT_FOUND");}var s=a.scope();
            if(!Set.of("HR","MENTOR").contains(a.kind())||!Objects.equals(s.schoolOrgId(),g.get("school_org_id"))||!Objects.equals(s.enterpriseOrgId(),g.get("enterprise_org_id"))||!Objects.equals(s.termId(),g.get("term_id"))
                ||s.caseId()!=null||s.groupId()!=null&&!s.groupId().equals(id)||!access.core.hasOrganization(auth,s.enterpriseOrgId(),Role.ENTERPRISE,"internship:enterprise:task_write"))throw failure(404,"RESOURCE_NOT_FOUND");
        }else throw failure(400,"SCHEMA_VALIDATION");
        return kind+":"+id;
    }
    @Transactional public Map<String,Object> read(Authentication auth,String kind,String id){
        String key=key(auth,kind,id);var rows=jdbc.queryForList("SELECT * FROM notification_reminder_policies WHERE scope_key=?",key);
        String term=kind.equals("TERM")?id:str(access.one("SELECT c.term_id FROM internship_groups g JOIN internship_cohorts c ON c.id=g.cohort_id WHERE g.id=?",id),"term_id");
        var p=reminders.policy(kind.equals("GROUP")?id:null,term);
        return Map.of("beforeMinutes",p.beforeMinutes(),"overdueMinutes",p.overdueMinutes(),"version",rows.isEmpty()?0:num(rows.getFirst(),"version"),"inherited",rows.isEmpty());
    }
    @Transactional public Map<String,Object> change(Authentication auth,String kind,String id,Change in){
        String key=key(auth,kind,id),user=access.self(auth);
        if(in==null||in.expectedVersion()==null||in.expectedVersion()<0||in.beforeMinutes()==null||in.beforeMinutes().isEmpty()||in.beforeMinutes().size()>8||in.beforeMinutes().stream().anyMatch(n->n==null||n<1||n>10080)||in.overdueMinutes()==null||in.overdueMinutes()<0||in.overdueMinutes()>10080)throw failure(400,"SCHEMA_VALIDATION");
        var offsets=in.beforeMinutes().stream().distinct().sorted(Comparator.reverseOrder()).toList();
        jdbc.queryForObject("SELECT lock_name FROM core_locks WHERE lock_name='NOTIFICATION_CENTER_PROJECTION' FOR UPDATE",String.class);
        var rows=jdbc.queryForList("SELECT version FROM notification_reminder_policies WHERE scope_key=? FOR UPDATE",key);
        long current=rows.isEmpty()?0:num(rows.getFirst(),"version");if(current!=in.expectedVersion())throw failure(409,"VERSION_CONFLICT");
        jdbc.update("INSERT INTO notification_reminder_policies(scope_key,before_minutes_json,overdue_minutes,version,updated_by,updated_at) VALUES(?,?,?,?,?,UTC_TIMESTAMP(6)) ON DUPLICATE KEY UPDATE before_minutes_json=VALUES(before_minutes_json),overdue_minutes=VALUES(overdue_minutes),version=VALUES(version),updated_by=VALUES(updated_by),updated_at=VALUES(updated_at)",key,JSON.writeValueAsString(offsets),in.overdueMinutes(),current+1,user);
        return read(auth,kind,id);
    }
}
