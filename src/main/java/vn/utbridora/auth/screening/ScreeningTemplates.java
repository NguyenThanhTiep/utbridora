package vn.utbridora.auth.screening;
import java.util.*;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import static vn.utbridora.auth.screening.ScreeningInputs.*;
import static vn.utbridora.auth.screening.ScreeningStore.*;
import static vn.utbridora.auth.meetings.MeetingData.*;
import static vn.utbridora.auth.operations.WorkflowValues.*;
@Service @ConditionalOnProperty(name="app.screening.enabled",havingValue="true")
public class ScreeningTemplates {
    private final ScreeningStore s;
    public ScreeningTemplates(ScreeningStore s){this.s=s;}
    @Transactional public Map<String,Object> create(Authentication auth,String key,Template in){s.authority.mandate(auth,in.enterpriseOrgId().toString(),in.schoolOrgId().toString(),"SCREENING_TEMPLATE_MANAGE");return s.command(auth,in.enterpriseOrgId().toString(),"ASSESSMENT_TEMPLATE_CREATE",key,in,201,()->{String id=UUID.randomUUID().toString();s.jdbc.update("INSERT INTO screening_templates(id,enterprise_org_id,school_org_id,creator_id,title,instructions,duration_minutes,answer_mode,criteria_json,created_at) VALUES(?,?,?,?,?,?,?,?,?,UTC_TIMESTAMP(6))",id,in.enterpriseOrgId().toString(),in.schoolOrgId().toString(),actor(auth),in.title(),in.instructions(),in.durationMinutes(),in.answerMode(),JSON.writeValueAsString(in.criteria()));s.event(auth,"TEMPLATE",id,"CREATED",1,null,null);return view(s.template(id));});}
    @Transactional public Map<String,Object> update(Authentication auth,String id,String key,TemplateUpdate in){var t=s.template(id);manage(auth,t);return s.command(auth,str(t,"enterprise_org_id"),"ASSESSMENT_TEMPLATE_UPDATE",key,object("id",id,"input",in),200,()->{cas(t,in.expectedVersion());state(t,"DRAFT");s.jdbc.update("UPDATE screening_templates SET title=?,instructions=?,duration_minutes=?,answer_mode=?,criteria_json=?,version=version+1 WHERE id=?",in.title(),in.instructions(),in.durationMinutes(),in.answerMode(),JSON.writeValueAsString(in.criteria()),id);s.event(auth,"TEMPLATE",id,"UPDATED",num(t,"version")+1,null,null);return view(s.template(id));});}
    @Transactional public Map<String,Object> publish(Authentication auth,String id,String key,Reason in){var t=s.template(id);manage(auth,t);return s.command(auth,str(t,"enterprise_org_id"),"ASSESSMENT_TEMPLATE_PUBLISH",key,object("id",id,"input",in),200,()->{cas(t,in.expectedVersion());state(t,"DRAFT");s.jdbc.update("UPDATE screening_templates SET state='PUBLISHED',version=version+1 WHERE id=?",id);s.event(auth,"TEMPLATE",id,"PUBLISHED",num(t,"version")+1,in.reasonCode(),in.decisionRef());return view(s.template(id));});}
    @Transactional public Map<String,Object> get(Authentication auth,String id,String caseId){var t=s.template(id);if(caseId==null){manage(auth,t);return view(t);}var c=s.screenCase(caseId);var p=s.plan(str(c,"plan_id"));s.authority.student(auth,p,c);s.live(auth,p,c);if(!Objects.equals(t.get("id"),p.get("template_id"))||!Objects.equals(t.get("version"),p.get("template_version"))||!"PUBLISHED".equals(t.get("state"))||s.jdbc.queryForObject("SELECT COUNT(*) FROM screening_attempts WHERE screening_case_id=?",Integer.class,caseId)!=1)throw failure(404,"RESOURCE_NOT_FOUND");return view(t);}
    @Transactional public Map<String,Object> info(Authentication auth,String caseId){var c=s.screenCase(caseId);var p=s.plan(str(c,"plan_id"));s.authority.student(auth,p,c);s.live(auth,p,c);if(p.get("template_id")==null)throw failure(404,"RESOURCE_NOT_FOUND");var t=s.template(str(p,"template_id"));return object("title",t.get("title"),"durationMinutes",t.get("duration_minutes"),"answerMode",t.get("answer_mode"));}
    void manage(Authentication auth,Map<String,Object> t){s.authority.mandate(auth,str(t,"enterprise_org_id"),str(t,"school_org_id"),"SCREENING_TEMPLATE_MANAGE");}
    static Map<String,Object> view(Map<String,Object> t){return object("id",t.get("id"),"version",num(t,"version"),"state",t.get("state"),"title",t.get("title"),"instructions",t.get("instructions"),"durationMinutes",t.get("duration_minutes"),"answerMode",t.get("answer_mode"),"criteria",decoded(t.get("criteria_json")),"enterpriseOrgId",t.get("enterprise_org_id"),"schoolOrgId",t.get("school_org_id"));}
}
