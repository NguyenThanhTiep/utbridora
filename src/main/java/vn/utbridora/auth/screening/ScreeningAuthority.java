package vn.utbridora.auth.screening;
import java.time.*;
import java.util.*;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Component;
import vn.utbridora.auth.authorization.AuthorizationPolicy;
import vn.utbridora.auth.onboarding.OrganizationAuthority;
import vn.utbridora.auth.onboarding.OnboardingIdentity;
import vn.utbridora.auth.user.Role;
import static vn.utbridora.auth.operations.WorkflowValues.*;
import static vn.utbridora.auth.meetings.MeetingData.*;
/** Separate MANAGE/INTERVIEW/ASSESS. Neither a role nor managing a plan reveals a student's draft answer. */
@Component @ConditionalOnProperty(name="app.screening.enabled",havingValue="true")
public class ScreeningAuthority {
    private final JdbcTemplate jdbc;private final OrganizationAuthority organizations;private final AuthorizationPolicy core;
    public ScreeningAuthority(JdbcTemplate jdbc,OrganizationAuthority organizations,AuthorizationPolicy core){this.jdbc=jdbc;this.organizations=organizations;this.core=core;}
    public Map<String,Object> mandate(Authentication auth,String enterprise,String school,String capability){
        return findMandate(auth,enterprise,school,capability).orElseThrow(()->failure(404,"RESOURCE_NOT_FOUND"));
    }
    public Optional<Map<String,Object>> findMandate(Authentication auth,String enterprise,String school,String capability){if(!core.isSelf(auth,actor(auth)))return Optional.empty();return organizations.findMandate(auth,enterprise,capability).filter(m->vn.utbridora.auth.onboarding.OrganizationMandateExecution.directCapability(m,capability)&&relation(enterprise,school));}
    public boolean relation(String enterprise,String school){return jdbc.queryForObject("SELECT COUNT(*) FROM cooperations c JOIN terms t ON t.id=c.term_id JOIN organizations e ON e.id=c.enterprise_org_id JOIN organizations s ON s.id=c.school_org_id WHERE c.enterprise_org_id=? AND c.school_org_id=? AND c.state='APPROVED' AND t.status='ACTIVE' AND e.status='VERIFIED' AND s.status='VERIFIED'",Integer.class,enterprise,school)>0;}
    public boolean can(Authentication auth,Map<String,Object> p,String capability){
        if(!core.isSelf(auth,actor(auth)))return false;
        if(capability.equals("MANAGE")&&findMandate(auth,str(p,"enterprise_org_id"),str(p,"school_org_id"),"SCREENING_MANAGE").isPresent())return true;
        return assignments(p).stream().anyMatch(a->actor(auth).equals(a.get("user_id"))&&values(a.get("capabilities_json")).contains(capability));
    }
    public void require(Authentication auth,Map<String,Object> p,String capability){if(!can(auth,p,capability))throw failure(404,"RESOURCE_NOT_FOUND");}
    public List<Map<String,Object>> assignments(Map<String,Object> p){return jdbc.queryForList("SELECT * FROM screening_assignments WHERE plan_id=? AND active=true AND effective_from<=UTC_TIMESTAMP(6) AND effective_until>UTC_TIMESTAMP(6) ORDER BY id FOR SHARE",p.get("id")).stream().filter(a->valid(a,p)).toList();}
    private boolean valid(Map<String,Object> a,Map<String,Object> p){
        var subject=core.currentSubject(str(a,"user_id")).orElse(null);if(subject==null||!core.holdOrganization(subject,str(p,"enterprise_org_id"),Role.ENTERPRISE,"t5:proposal:read"))return false;
        var rows=jdbc.queryForList("SELECT * FROM organization_mandates WHERE id=? FOR SHARE",a.get("root_mandate_id"));if(rows.size()!=1)return false;var m=rows.getFirst();
        if(!Objects.equals(m.get("organization_id"),p.get("enterprise_org_id"))||!Objects.equals(m.get("subject_user_id"),a.get("granted_by"))||!organizations.effective(m)||!values(m.get("permission_ceiling_json")).contains("SCREENING_DELEGATE")||time(a,"effective_from").isBefore(time(m,"valid_from"))||time(a,"effective_until").isAfter(time(m,"valid_until"))||!relation(str(p,"enterprise_org_id"),str(p,"school_org_id")))return false;
        return values(a.get("capabilities_json")).stream().allMatch(c->values(m.get("permission_ceiling_json")).contains("SCREENING_"+c));
    }
    public void student(Authentication auth,Map<String,Object> p,Map<String,Object> c){if(!actor(auth).equals(c.get("student_user_id"))||!core.holdOrganization(auth,str(p,"school_org_id"),Role.STUDENT,"student:consent:self:manage"))throw failure(404,"RESOURCE_NOT_FOUND");}
    public void read(Authentication auth,Map<String,Object> p,Map<String,Object> c){if(actor(auth).equals(c.get("student_user_id"))){student(auth,p,c);return;}if(!can(auth,p,"MANAGE")&&!can(auth,p,"INTERVIEW")&&!can(auth,p,"ASSESS"))throw failure(404,"RESOURCE_NOT_FOUND");}
    public List<String> members(Map<String,Object> p){var ids=new TreeSet<String>();for(var a:assignments(p))ids.add(str(a,"user_id"));for(String primary:jdbc.queryForList("SELECT subject_user_id FROM organization_mandates WHERE organization_id=? AND state='ACTIVE'",String.class,p.get("enterprise_org_id"))){var auth=core.currentSubject(primary).orElse(null);if(auth!=null&&can(auth,p,"MANAGE"))ids.add(primary);}return List.copyOf(ids);}
    public static Set<String> values(Object json){if(json==null)return Set.of();return new HashSet<>(JSON.readValue(json.toString(),List.class));}
}
