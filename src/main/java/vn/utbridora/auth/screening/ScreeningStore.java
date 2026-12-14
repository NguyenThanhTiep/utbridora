package vn.utbridora.auth.screening;
import java.time.*;
import java.util.*;
import java.util.function.Supplier;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Component;
import vn.utbridora.auth.audit.AuditService;
import vn.utbridora.auth.modules.cooperation.port.ScreeningSourcePort;
import vn.utbridora.auth.operations.OperationLedger;
import static vn.utbridora.auth.operations.WorkflowValues.*;
import static vn.utbridora.auth.meetings.MeetingData.*;

@Component @ConditionalOnProperty(name="app.screening.enabled",havingValue="true")
public class ScreeningStore {
    final JdbcTemplate jdbc;final ScreeningAuthority authority;final ScreeningSourcePort source;final OperationLedger ledger;final AuditService audit;
    public ScreeningStore(JdbcTemplate jdbc,ScreeningAuthority authority,ScreeningSourcePort source,OperationLedger ledger,AuditService audit){this.jdbc=jdbc;this.authority=authority;this.source=source;this.ledger=ledger;this.audit=audit;}
    public Map<String,Object> cooperation(String id){
        // Serialize this cooperation, but only share the term status read. A joined
        // FOR UPDATE also locks the common term exclusively and creates a cycle
        // with Freelance owner scans that already hold a shared term lock.
        var rows=jdbc.queryForList("SELECT * FROM cooperations WHERE id=? FOR UPDATE",uuid(id));
        if(rows.isEmpty())throw failure(404,"RESOURCE_NOT_FOUND");var c=rows.getFirst();
        var terms=jdbc.queryForList("SELECT status FROM terms WHERE id=? FOR SHARE",c.get("term_id"));
        if(terms.isEmpty())throw failure(404,"RESOURCE_NOT_FOUND");c.put("term_status",terms.getFirst().get("status"));return c;
    }
    public Map<String,Object> plan(String id){var refs=jdbc.queryForList("SELECT cooperation_id FROM screening_plans WHERE id=?",uuid(id));if(refs.isEmpty())throw failure(404,"RESOURCE_NOT_FOUND");cooperation(str(refs.getFirst(),"cooperation_id"));var result=jdbc.queryForMap("SELECT * FROM screening_plans WHERE id=? FOR UPDATE",id);result.put("_rounds",rounds(result));return result;}
    public Map<String,Object> screenCase(String id){var refs=jdbc.queryForList("SELECT plan_id,proposal_item_id FROM screening_cases WHERE id=?",uuid(id));if(refs.isEmpty())throw failure(404,"RESOURCE_NOT_FOUND");plan(str(refs.getFirst(),"plan_id"));String proposal=str(refs.getFirst(),"proposal_item_id");jdbc.queryForMap("SELECT id FROM proposal_items WHERE id=? FOR UPDATE",proposal);jdbc.queryForList("SELECT proposal_item_id FROM screening_requirements WHERE proposal_item_id=? FOR UPDATE",proposal);return jdbc.queryForMap("SELECT * FROM screening_cases WHERE id=? FOR UPDATE",id);}
    public Map<String,Object> attempt(String id){var refs=jdbc.queryForList("SELECT screening_case_id FROM screening_attempts WHERE id=?",uuid(id));if(refs.isEmpty())throw failure(404,"RESOURCE_NOT_FOUND");screenCase(str(refs.getFirst(),"screening_case_id"));return jdbc.queryForMap("SELECT * FROM screening_attempts WHERE id=? FOR UPDATE",id);}
    public Map<String,Object> template(String id){var rows=jdbc.queryForList("SELECT * FROM screening_templates WHERE id=? FOR UPDATE",uuid(id));if(rows.isEmpty())throw failure(404,"RESOURCE_NOT_FOUND");return rows.getFirst();}
    public int stage(Map<String,Object> c){return c.get("plan_round_no") instanceof Number n?n.intValue():1;}
    @SuppressWarnings("unchecked") Map<String,Object> rootPlan(Map<String,Object> p){return p.get("_root_plan") instanceof Map<?,?> r?(Map<String,Object>)r:p;}
    public List<Map<String,Object>> rounds(Map<String,Object> p){
        p=rootPlan(p);
        var rounds=new ArrayList<Map<String,Object>>();rounds.add(object("roundNo",1,"title","Vòng 1","method",p.get("method"),"templateId",p.get("template_id"),"templateVersion",p.get("template_version"),"rubric",decoded(p.get("rubric_json"))));
        for(var r:jdbc.queryForList("SELECT * FROM screening_plan_rounds WHERE plan_id=? ORDER BY round_no",p.get("id")))rounds.add(object("roundNo",r.get("round_no"),"title",r.get("title"),"method",r.get("method"),"templateId",r.get("template_id"),"templateVersion",r.get("template_version"),"rubric",decoded(r.get("rubric_json"))));
        return rounds;
    }
    public Map<String,Object> roundPlan(Map<String,Object> p,int round){
        p=rootPlan(p);
        if(round==1)return p;
        var rows=jdbc.queryForList("SELECT * FROM screening_plan_rounds WHERE plan_id=? AND round_no=?",p.get("id"),round);
        if(rows.isEmpty())throw failure(422,"SCREENING_ROUND_INVALID");
        var r=rows.getFirst();var result=new LinkedHashMap<>(p);result.put("_root_plan",p);for(String key:List.of("method","template_id","template_version","rubric_json"))result.put(key,r.get(key));return result;
    }
    public Map<String,Object> casePlan(Map<String,Object> c){return roundPlan(plan(str(c,"plan_id")),stage(c));}
    public Optional<Map<String,Object>> latestRound(String proposal,String plan,int round){return jdbc.queryForList("SELECT * FROM screening_cases WHERE proposal_item_id=? AND plan_id=? AND plan_round_no=? ORDER BY round_no DESC LIMIT 1 FOR UPDATE",proposal,plan,round).stream().findFirst();}
    public boolean passed(Map<String,Object> c){return "RESULT_PUBLISHED".equals(c.get("state"))&&c.get("draft_result_id")==null&&c.get("published_result_id")!=null&&jdbc.queryForObject("SELECT COUNT(*) FROM screening_results WHERE id=? AND screening_case_id=? AND outcome='PASS' AND published_at IS NOT NULL",Integer.class,c.get("published_result_id"),c.get("id"))==1;}
    public void previousPassed(Authentication auth,Map<String,Object> p,String proposal,int stage){
        for(int i=1;i<stage;i++){
            var before=latestRound(proposal,str(p,"id"),i).orElseThrow(()->failure(409,"SCREENING_PREVIOUS_ROUND_REQUIRED"));
            if(!passed(before))throw failure(409,"SCREENING_PREVIOUS_ROUND_REQUIRED");
            sourceLive(auth,roundPlan(p,i),before);
        }
    }
    public boolean singleInvitation(Map<String,Object> p){return "AUTO".equals(p.get("progression_mode"))||"MANAGER".equals(p.get("progression_mode"));}
    public Optional<Map<String,Object>> enrollment(Map<String,Object> p,String proposal){return jdbc.queryForList("SELECT * FROM screening_plan_enrollments WHERE plan_id=? AND proposal_item_id=? FOR UPDATE",p.get("id"),proposal).stream().findFirst();}
    public String snapshot(Map<String,Object> p){return OperationLedger.payloadHash(snapshotValue(p));}
    public Map<String,Object> snapshotValue(Map<String,Object> p){p=rootPlan(p);return object("rounds",rounds(p),"mode",p.get("progression_mode"),"opens",time(p,"opens_at"),"activity",time(p,"activity_closes_at"),"decision",time(p,"decision_due_at"),"close",time(p,"closes_at"));}
    public void acceptedPlan(Map<String,Object> p,Map<String,Object> c){
        if(!singleInvitation(p))return;
        state(p,"PUBLISHED");var e=enrollment(p,str(c,"proposal_item_id")).orElseThrow(()->failure(409,"SCREENING_PLAN_ACCEPTANCE_REQUIRED"));
        if("STOPPED".equals(e.get("state")))throw failure(409,"SCREENING_PLAN_STOPPED");
        if("INVITED".equals(c.get("state"))&&"INVITED".equals(e.get("state"))&&Objects.equals(c.get("id"),e.get("invitation_case_id")))return;
        if(!"ACCEPTED".equals(e.get("state"))||!Objects.equals(e.get("accepted_snapshot"),snapshot(p)))throw failure(409,"SCREENING_PLAN_ACCEPTANCE_REQUIRED");
    }
    public int nextRound(Authentication auth,Map<String,Object> p,String proposal){
        if(singleInvitation(p)){var e=enrollment(p,proposal);if(e.isPresent()&&!"STOPPED".equals(e.get().get("state")))return 0;}
        int count=rounds(p).size();
        for(int i=1;i<=count;i++){
            var c=latestRound(proposal,str(p,"id"),i);
            if(c.isEmpty()||Set.of("DECLINED","EXPIRED","WITHDRAWN","CANCELLED").contains(c.get().get("state"))){previousPassed(auth,p,proposal,i);return i;}
            if(!passed(c.get()))return 0;
            live(auth,roundPlan(p,i),c.get());
        }
        return 0;
    }
    public boolean allRoundsPassed(Authentication auth,Map<String,Object> p,String proposal){
        for(int i=1;i<=rounds(p).size();i++){
            var c=latestRound(proposal,str(p,"id"),i);if(c.isEmpty()||!passed(c.get())||!isLive(auth,roundPlan(p,i),c.get()))return false;
        }
        return true;
    }
    public List<Map<String,Object>> progress(Map<String,Object> p,String proposal){
        var result=new ArrayList<Map<String,Object>>();for(var r:rounds(p)){
            int n=((Number)r.get("roundNo")).intValue();var c=latestRound(proposal,str(p,"id"),n);
            result.add(object("roundNo",n,"caseId",c.map(x->x.get("id")).orElse(null),"title",r.get("title"),"method",r.get("method"),"state",c.isEmpty()?"NOT_INVITED":c.get().get("state"),"passed",c.isPresent()&&passed(c.get())));
        }return result;
    }
    public ScreeningSourcePort.Source live(Authentication auth,Map<String,Object> p,Map<String,Object> c){var source=sourceLive(auth,p,c);acceptedPlan(p,c);return source;}
    public ScreeningSourcePort.Source sourceLive(Authentication auth,Map<String,Object> p,Map<String,Object> c){
        var s=source.require(auth,str(c,"proposal_item_id"));if(!s.stamp().equals(c.get("source_stamp"))||!Instant.now().isBefore(time(c,"latest_allowed_at"))||!Instant.now().isBefore(s.latestAllowedAt())||Set.of("DECLINED","WITHDRAWN","EXPIRED","CANCELLED").contains(c.get("state")))throw failure(409,"SCREENING_SOURCE_INVALID");
        var req=jdbc.queryForList("SELECT current_case_id,required_plan_id FROM screening_requirements WHERE proposal_item_id=? FOR UPDATE",c.get("proposal_item_id"));if(req.isEmpty()||!Objects.equals(req.getFirst().get("required_plan_id"),p.get("id"))||!Objects.equals(latestRound(str(c,"proposal_item_id"),str(p,"id"),stage(c)).map(x->x.get("id")).orElse(null),c.get("id")))throw failure(409,"SCREENING_ROUND_REPLACED");
        previousPassed(auth,p,str(c,"proposal_item_id"),stage(c));return s;
    }
    public boolean isLive(Authentication auth,Map<String,Object> p,Map<String,Object> c){try{live(auth,p,c);return true;}catch(vn.utbridora.auth.operations.OperationFailure e){if(Set.of(401,403,404,409).contains(e.status))return false;throw e;}}
    public void undecided(Map<String,Object> c){if(jdbc.queryForObject("SELECT COUNT(*) FROM proposal_items WHERE id=? AND state='SHARED' AND placement_id IS NULL",Integer.class,c.get("proposal_item_id"))!=1)throw failure(409,"T5_ALREADY_DECIDED");}
    public static void cas(Map<String,Object> row,long expected){if(num(row,"version")!=expected||expected>=9_007_199_254_740_991L)throw failure(409,"VERSION_CONFLICT");}
    public static void state(Map<String,Object> row,String... states){if(!Set.of(states).contains(row.get("state")))throw failure(409,"STATE_CONFLICT");}
    @SuppressWarnings("unchecked") public Map<String,Object> command(Authentication auth,String enterprise,String op,String key,Object payload,int status,Supplier<Map<String,Object>> effect){return ledger.execute(new OperationLedger.Command(actor(auth),enterprise,op,key,payload,status),Map.class,()->effect.get(),r->str(r,"id"));}
    public void event(Authentication auth,String resource,String id,String type,long version,String reason,String ref){String event=UUID.randomUUID().toString();jdbc.update("INSERT INTO screening_events(id,resource_type,resource_id,event_type,version,actor_id,reason_code,decision_ref,created_at) VALUES(?,?,?,?,?,?,?,?,UTC_TIMESTAMP(6))",event,resource,id,type,version,auth==null?null:actor(auth),reason,ref);audit.workflow(auth==null?null:actor(auth),"SCREENING_"+resource+"_CHANGED",id,null,Map.of("version",version,"eventType",type));if(resource.equals("CASE"))notify(event,id,type,version);}
    private void notify(String event,String id,String type,long version){
        jdbc.update("INSERT IGNORE INTO collaboration_conversations(id,owner_type,owner_id,created_at) VALUES(?,'SCREENING_CASE',?,UTC_TIMESTAMP(6))",UUID.randomUUID().toString(),id);String conversation=jdbc.queryForObject("SELECT id FROM collaboration_conversations WHERE owner_type='SCREENING_CASE' AND owner_id=?",String.class,id);var c=jdbc.queryForMap("SELECT * FROM screening_cases WHERE id=?",id);var p=jdbc.queryForMap("SELECT * FROM screening_plans WHERE id=?",c.get("plan_id"));var recipients=new TreeSet<>(authority.members(p));recipients.add(str(c,"student_user_id"));
        String title=switch(type){case "RESULT_PUBLISHED"->"Có kết quả tuyển chọn đã công bố";case "RESULT_CORRECTION_REQUESTED"->"Kết quả tuyển chọn đang được xem xét lại";case "SUPPLEMENT_REQUESTED"->"Bài tuyển chọn cần bổ sung";case "INVITED"->"Bạn có lời mời tuyển chọn";case "ROUND_OPENED"->"Vòng tuyển chọn tiếp theo đã mở";case "PLAN_CHANGED"->"Kế hoạch tuyển chọn thay đổi, cần xác nhận lại";case "PLAN_ACCEPTED"->"Ứng viên đã xác nhận toàn bộ kế hoạch";default->"Hồ sơ tuyển chọn có cập nhật";};
        for(String user:recipients){jdbc.update("INSERT IGNORE INTO collaboration_notifications(id,event_id,recipient_id,conversation_id,safe_title,created_at,notification_type,resource_type,resource_id) SELECT ?,?,?,?, ?,UTC_TIMESTAMP(6),'SCREENING_CHANGED','SCREENING_CASE',? FROM users WHERE id=? AND status='ACTIVE'",UUID.randomUUID().toString(),event,user,conversation,title,id,user);jdbc.update("INSERT IGNORE INTO collaboration_recipient_events(id,event_id,recipient_id,recipient_security_version,conversation_id,event_type,resource_version,created_at) SELECT ?,?,?,security_version,?,'NOTIFICATION_CREATED',?,UTC_TIMESTAMP(6) FROM users WHERE id=? AND status='ACTIVE'",UUID.randomUUID().toString(),event,user,conversation,version,user);}
    }
    public void transition(Authentication auth,Map<String,Object> c,String next,String event,String reason,String ref){jdbc.update("UPDATE screening_cases SET state=?,version=version+1 WHERE id=?",next,c.get("id"));if(Set.of("DECLINED","WITHDRAWN","EXPIRED","CANCELLED").contains(next))closeMedia(str(c,"id"),next);event(auth,"CASE",str(c,"id"),event,num(c,"version")+1,reason,ref);}
    private void closeMedia(String owner,String state){
        for(var m:jdbc.queryForList("SELECT * FROM workspace_meetings WHERE owner_type='SCREENING_CASE' AND owner_id=? AND state IN ('SCHEDULED','OPEN','ENDING') ORDER BY id FOR UPDATE",owner)){
            String id=str(m,"id");long fence=num(m,"media_fence")+1;boolean room=m.get("room_ref")!=null;
            jdbc.update("UPDATE workspace_meetings SET state=?,media_desired='ABSENT',media_enforcement=?,media_fence=?,version=version+1 WHERE id=?",m.get("state").equals("SCHEDULED")?"CANCELLED":"ENDING",room?"PENDING":"CONFIRMED",fence,id);
            jdbc.update("UPDATE workspace_meeting_admissions SET state='EXPIRED',version=version+1 WHERE meeting_id=? AND state IN ('WAITING','APPROVED')",id);
            jdbc.update("UPDATE workspace_meeting_identities SET disabled_at=COALESCE(disabled_at,UTC_TIMESTAMP(6)) WHERE meeting_id=?",id);
            jdbc.update("UPDATE workspace_meeting_join_receipts SET ciphertext=NULL WHERE meeting_id=?",id);
            jdbc.update("UPDATE workspace_meeting_reminders SET state='SUPPRESSED' WHERE meeting_id=? AND state='PENDING'",id);
            if(room)jdbc.update("INSERT INTO workspace_meeting_media_jobs(id,meeting_id,kind,media_fence,schedule_version,reason_code,decision_ref,next_at,created_at) VALUES(?,?,'END',?,?,?,?,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))",UUID.randomUUID().toString(),id,fence,num(m,"schedule_version"),"SCREENING_"+state,owner);
        }
    }
    public static Map<String,Object> object(Object... pairs){var map=new LinkedHashMap<String,Object>();for(int i=0;i<pairs.length;i+=2)map.put(pairs[i].toString(),pairs[i+1]);return map;}
    public static Object decoded(Object value){return value==null?null:JSON.readValue(value.toString(),Object.class);}
}
