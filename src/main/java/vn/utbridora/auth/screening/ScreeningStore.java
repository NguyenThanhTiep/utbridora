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
    final JdbcTemplate jdbc;final ScreeningAuthority authority;final ScreeningSourcePort source;final OperationLedger ledger;private final AuditService audit;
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
    public Map<String,Object> plan(String id){var refs=jdbc.queryForList("SELECT cooperation_id FROM screening_plans WHERE id=?",uuid(id));if(refs.isEmpty())throw failure(404,"RESOURCE_NOT_FOUND");cooperation(str(refs.getFirst(),"cooperation_id"));return jdbc.queryForMap("SELECT * FROM screening_plans WHERE id=? FOR UPDATE",id);}
    public Map<String,Object> screenCase(String id){var refs=jdbc.queryForList("SELECT plan_id,proposal_item_id FROM screening_cases WHERE id=?",uuid(id));if(refs.isEmpty())throw failure(404,"RESOURCE_NOT_FOUND");plan(str(refs.getFirst(),"plan_id"));String proposal=str(refs.getFirst(),"proposal_item_id");jdbc.queryForMap("SELECT id FROM proposal_items WHERE id=? FOR UPDATE",proposal);jdbc.queryForList("SELECT proposal_item_id FROM screening_requirements WHERE proposal_item_id=? FOR UPDATE",proposal);return jdbc.queryForMap("SELECT * FROM screening_cases WHERE id=? FOR UPDATE",id);}
    public Map<String,Object> attempt(String id){var refs=jdbc.queryForList("SELECT screening_case_id FROM screening_attempts WHERE id=?",uuid(id));if(refs.isEmpty())throw failure(404,"RESOURCE_NOT_FOUND");screenCase(str(refs.getFirst(),"screening_case_id"));return jdbc.queryForMap("SELECT * FROM screening_attempts WHERE id=? FOR UPDATE",id);}
    public Map<String,Object> template(String id){var rows=jdbc.queryForList("SELECT * FROM screening_templates WHERE id=? FOR UPDATE",uuid(id));if(rows.isEmpty())throw failure(404,"RESOURCE_NOT_FOUND");return rows.getFirst();}
    public ScreeningSourcePort.Source live(Authentication auth,Map<String,Object> p,Map<String,Object> c){
        var s=source.require(auth,str(c,"proposal_item_id"));if(!s.stamp().equals(c.get("source_stamp"))||!Instant.now().isBefore(time(c,"latest_allowed_at"))||!Instant.now().isBefore(s.latestAllowedAt())||Set.of("DECLINED","WITHDRAWN","EXPIRED","CANCELLED").contains(c.get("state")))throw failure(409,"SCREENING_SOURCE_INVALID");
        var req=jdbc.queryForList("SELECT current_case_id,required_plan_id FROM screening_requirements WHERE proposal_item_id=? FOR UPDATE",c.get("proposal_item_id"));if(req.isEmpty()||!Objects.equals(req.getFirst().get("current_case_id"),c.get("id"))||!Objects.equals(req.getFirst().get("required_plan_id"),p.get("id")))throw failure(409,"SCREENING_ROUND_REPLACED");return s;
    }
    public boolean isLive(Authentication auth,Map<String,Object> p,Map<String,Object> c){try{live(auth,p,c);return true;}catch(vn.utbridora.auth.operations.OperationFailure e){if(Set.of(401,403,404,409).contains(e.status))return false;throw e;}}
    public void undecided(Map<String,Object> c){if(jdbc.queryForObject("SELECT COUNT(*) FROM proposal_items WHERE id=? AND state='SHARED' AND placement_id IS NULL",Integer.class,c.get("proposal_item_id"))!=1)throw failure(409,"T5_ALREADY_DECIDED");}
    public static void cas(Map<String,Object> row,long expected){if(num(row,"version")!=expected||expected>=9_007_199_254_740_991L)throw failure(409,"VERSION_CONFLICT");}
    public static void state(Map<String,Object> row,String... states){if(!Set.of(states).contains(row.get("state")))throw failure(409,"STATE_CONFLICT");}
    @SuppressWarnings("unchecked") public Map<String,Object> command(Authentication auth,String enterprise,String op,String key,Object payload,int status,Supplier<Map<String,Object>> effect){return ledger.execute(new OperationLedger.Command(actor(auth),enterprise,op,key,payload,status),Map.class,()->effect.get(),r->str(r,"id"));}
    public void event(Authentication auth,String resource,String id,String type,long version,String reason,String ref){String event=UUID.randomUUID().toString();jdbc.update("INSERT INTO screening_events(id,resource_type,resource_id,event_type,version,actor_id,reason_code,decision_ref,created_at) VALUES(?,?,?,?,?,?,?,?,UTC_TIMESTAMP(6))",event,resource,id,type,version,auth==null?null:actor(auth),reason,ref);audit.workflow(auth==null?null:actor(auth),"SCREENING_"+resource+"_CHANGED",id,null,Map.of("version",version,"eventType",type));if(resource.equals("CASE"))notify(event,id,type,version);}
    private void notify(String event,String id,String type,long version){
        jdbc.update("INSERT IGNORE INTO collaboration_conversations(id,owner_type,owner_id,created_at) VALUES(?,'SCREENING_CASE',?,UTC_TIMESTAMP(6))",UUID.randomUUID().toString(),id);String conversation=jdbc.queryForObject("SELECT id FROM collaboration_conversations WHERE owner_type='SCREENING_CASE' AND owner_id=?",String.class,id);var c=jdbc.queryForMap("SELECT * FROM screening_cases WHERE id=?",id);var p=jdbc.queryForMap("SELECT * FROM screening_plans WHERE id=?",c.get("plan_id"));var recipients=new TreeSet<>(authority.members(p));recipients.add(str(c,"student_user_id"));
        String title=switch(type){case "RESULT_PUBLISHED"->"Có kết quả tuyển chọn đã công bố";case "RESULT_CORRECTION_REQUESTED"->"Kết quả tuyển chọn đang được xem xét lại";case "SUPPLEMENT_REQUESTED"->"Bài tuyển chọn cần bổ sung";case "INVITED"->"Bạn có lời mời tuyển chọn";default->"Hồ sơ tuyển chọn có cập nhật";};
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
