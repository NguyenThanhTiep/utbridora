package vn.utbridora.auth.freelance;

import java.time.*;import java.math.*;import java.util.*;
import org.springframework.stereotype.Service;import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.security.core.Authentication;import org.springframework.transaction.annotation.Transactional;
import static vn.utbridora.auth.operations.WorkflowValues.*;
import static vn.utbridora.auth.meetings.MeetingData.*;
import static vn.utbridora.auth.freelance.FreelanceStore.*;
import static vn.utbridora.auth.freelance.FreelanceQualityInputs.*;

/** One application is the consent/source boundary; no second invitation or copied grant. */
@Service @ConditionalOnProperty(name="app.freelance.enabled",havingValue="true")
public class FreelanceSelection {
 final FreelanceStore s;final FreelanceApplications applications;
 public FreelanceSelection(FreelanceStore s,FreelanceApplications a){this.s=s;applications=a;}
 Map<String,Object> authorize(Authentication u,String id){var p=s.forApplication(id);var a=s.row("freelance_applications",id);s.auth.self(u);
  if(actor(u).equals(a.get("student_user_id")))s.auth.student(u,p);else{s.auth.requireManage(u,p);if(!Boolean.TRUE.equals(a.get("sharing_active")))throw failure(404,"RESOURCE_NOT_FOUND");var student=s.auth.core.currentSubject(str(a,"student_user_id")).orElseThrow(()->failure(404,"RESOURCE_NOT_FOUND"));s.auth.student(student,p);}return p;
 }
 Selection policy(Map<String,Object> p,Map<String,Object> a){return s.terms(s.revision(p,num(a,"project_revision"))).selection();}
 boolean live(Map<String,Object> p,Map<String,Object> a){try{s.open(p,num(a,"project_revision"));return "APPLIED".equals(a.get("state"));}catch(vn.utbridora.auth.operations.OperationFailure e){if(Set.of(404,409).contains(e.status))return false;throw e;}}
 @Transactional public Map<String,Object> get(Authentication u,String id){var p=authorize(u,id);return view(u,p,s.row("freelance_applications",id));}
 Map<String,Object> view(Authentication u,Map<String,Object> p,Map<String,Object> a){
  var rule=policy(p,a);String id=str(a,"id");boolean own=actor(u).equals(a.get("student_user_id"));
  var attempts=s.jdbc.queryForList("SELECT * FROM freelance_selection_attempts WHERE application_id=?",id);
  var results=s.jdbc.queryForList("SELECT id,result_no AS resultNo,scores_json,total100,outcome,feedback,meeting_id AS meetingId,meeting_schedule_version AS meetingScheduleVersion,created_at AS createdAt FROM freelance_selection_results WHERE application_id=? ORDER BY result_no DESC",id);
  for(var r:results){r.put("scores",JSON.readValue(r.remove("scores_json").toString(),Map.class));r.put("total100",((Number)r.get("total100")).doubleValue());}
  Map<String,Object> attempt=null;
  if(!attempts.isEmpty()){var r=attempts.getFirst();attempt=object("version",num(r,"version"),"startedAt",time(r,"started_at"),"submitBy",time(r,"submit_by"),"submittedAt",time(r,"submitted_at"),"answer",own||r.get("submitted_at")!=null?r.get("answer_json")==null?null:JSON.readValue(str(r,"answer_json"),String.class):null);}
  var caps=new ArrayList<String>();if(rule!=null&&live(p,a)){
   if(own&&written(rule)){if(attempt==null)caps.add("START");else if(attempt.get("submittedAt")==null&&Instant.now().isBefore((Instant)attempt.get("submitBy")))caps.add("SUBMIT");}
   if(!own)caps.add("EVALUATE");if(interview(rule))caps.add("INTERVIEW");
  }
  var interviews=!own&&interview(rule)?s.jdbc.queryForList("SELECT id,title,schedule_version AS scheduleVersion FROM workspace_meetings WHERE owner_type='FREELANCE_APPLICATION' AND owner_id=? AND state='ENDED' ORDER BY starts_at DESC,id LIMIT 100",id):List.of();
  return object("id",id,"applicationId",id,"applicationVersion",num(a,"version"),"policy",rule,"attempt",attempt,"results",results,"interviews",interviews,"capabilities",caps);
 }
 @Transactional public Map<String,Object> start(Authentication u,String id,String key,Start in){var p=authorize(u,id);var a=s.row("freelance_applications",id);s.auth.own(u,a);var rule=policy(p,a);
  return s.command(u,p,"FREELANCE_SELECTION_START",key,object("id",id,"input",in),200,()->{
   cas(a,in.expectedVersion());s.open(p,num(a,"project_revision"));state(a,"APPLIED");if(!written(rule))throw failure(409,"METHOD_MISMATCH");
   if(s.jdbc.queryForObject("SELECT COUNT(*) FROM freelance_selection_attempts WHERE application_id=?",Integer.class,id)==0){Instant now=Instant.now(),end=min(now.plusSeconds(rule.durationMinutes()*60L),s.terms(s.revision(p,num(a,"project_revision"))).applyUntil());s.jdbc.update("INSERT INTO freelance_selection_attempts(application_id,started_at,submit_by) VALUES(?,?,?)",id,utc(now),utc(end));}
   return view(u,p,a);
  });
 }
 @Transactional public Map<String,Object> submit(Authentication u,String id,String key,Submit in){var p=authorize(u,id);var a=s.row("freelance_applications",id);s.auth.own(u,a);
  return s.command(u,p,"FREELANCE_SELECTION_SUBMIT",key,object("id",id,"input",in),200,()->{
   s.open(p,num(a,"project_revision"));state(a,"APPLIED");var rows=s.jdbc.queryForList("SELECT * FROM freelance_selection_attempts WHERE application_id=? FOR UPDATE",id);if(rows.isEmpty())throw failure(409,"ASSESSMENT_START_REQUIRED");var attempt=rows.getFirst();cas(attempt,in.expectedVersion());if(attempt.get("submitted_at")!=null)throw failure(409,"ASSESSMENT_ALREADY_SUBMITTED");if(!Instant.now().isBefore(time(attempt,"submit_by")))throw failure(409,"ASSESSMENT_DEADLINE_PASSED");
   s.jdbc.update("UPDATE freelance_selection_attempts SET answer_json=?,submitted_at=UTC_TIMESTAMP(6),version=version+1 WHERE application_id=?",JSON.writeValueAsString(in.answer()),id);
   s.jdbc.update("UPDATE freelance_applications SET version=version+1 WHERE id=?",id);s.event(u,p,"APPLICATION",id,num(a,"version")+1,"ASSESSMENT_SUBMITTED",null,null);return view(u,p,s.row("freelance_applications",id));
  });
 }
 @Transactional public Map<String,Object> evaluate(Authentication u,String id,String key,Evaluate in){var p=authorize(u,id);s.auth.requireManage(u,p);var a=s.row("freelance_applications",id);var rule=policy(p,a);
  return s.command(u,p,"FREELANCE_SELECTION_EVALUATE",key,object("id",id,"input",in),200,()->{
   cas(a,in.expectedVersion());s.open(p,num(a,"project_revision"));state(a,"APPLIED");if(rule==null)throw failure(409,"SELECTION_NOT_REQUIRED");if(actor(u).equals(a.get("student_user_id")))throw failure(403,"CONFLICT_OF_INTEREST");
   if(written(rule)&&s.jdbc.queryForObject("SELECT COUNT(*) FROM freelance_selection_attempts WHERE application_id=? AND submitted_at IS NOT NULL",Integer.class,id)!=1)throw failure(409,"ASSESSMENT_FINAL_REQUIRED");
   if(interview(rule)){
    if(in.meetingId()==null||in.meetingScheduleVersion()==null)throw failure(409,"INTERVIEW_HELD_REQUIRED");
    int count=s.jdbc.queryForObject("SELECT COUNT(*) FROM workspace_meetings m WHERE m.id=? AND m.owner_type='FREELANCE_APPLICATION' AND m.owner_id=? AND m.schedule_version=? AND m.state='ENDED' AND EXISTS(SELECT 1 FROM workspace_meeting_admissions d WHERE d.meeting_id=m.id AND d.schedule_version=m.schedule_version AND d.user_id=? AND d.state='CONSUMED') AND EXISTS(SELECT 1 FROM workspace_meeting_admissions d JOIN workspace_meeting_participants h ON h.meeting_id=d.meeting_id AND h.schedule_version=d.schedule_version AND h.user_id=d.user_id AND h.role='HOST' AND h.removed_at IS NULL WHERE d.meeting_id=m.id AND d.schedule_version=m.schedule_version AND d.state='CONSUMED')",Integer.class,in.meetingId().toString(),id,in.meetingScheduleVersion(),a.get("student_user_id"));
    if(count!=1)throw failure(409,"INTERVIEW_HELD_REQUIRED");
   }else if(in.meetingId()!=null||in.meetingScheduleVersion()!=null)throw failure(400,"SCHEMA_VALIDATION");
   var codes=rule.criteria().stream().map(Criterion::code).collect(java.util.stream.Collectors.toSet());if(!in.scores().keySet().equals(codes))throw failure(422,"SCORE_CRITERIA_MISMATCH");
   BigDecimal total=BigDecimal.ZERO;for(var criterion:rule.criteria())total=total.add(score(in.scores().get(criterion.code())).multiply(BigDecimal.valueOf(criterion.weight())).divide(BigDecimal.valueOf(5)));
   total=total.setScale(2,RoundingMode.HALF_UP);String outcome=total.compareTo(BigDecimal.valueOf(rule.passMark()))>=0?"PASS":"FAIL";
   if(in.offerConfirmBy()!=null&&!outcome.equals("PASS"))throw failure(422,"SELECTION_PASS_REQUIRED");
   int number=s.jdbc.queryForObject("SELECT COALESCE(MAX(result_no),0)+1 FROM freelance_selection_results WHERE application_id=?",Integer.class,id);
   s.jdbc.update("INSERT INTO freelance_selection_results(id,application_id,result_no,scores_json,total100,outcome,feedback,meeting_id,meeting_schedule_version,evaluated_by) VALUES(?,?,?,?,?,?,?,?,?,?)",UUID.randomUUID().toString(),id,number,JSON.writeValueAsString(in.scores()),total,outcome,in.feedback(),in.meetingId()==null?null:in.meetingId().toString(),in.meetingScheduleVersion(),actor(u));
   s.jdbc.update("UPDATE freelance_applications SET version=version+1 WHERE id=?",id);s.event(u,p,"APPLICATION",id,num(a,"version")+1,"SELECTION_"+outcome,null,null);
   Map<String,Object> offer=null;if(in.offerConfirmBy()!=null)offer=applications.offer(u,id,key,new FreelanceInputs.Offer(num(a,"version")+1,in.offerConfirmBy()));var result=view(u,p,s.row("freelance_applications",id));if(offer!=null)result.put("offer",offer);return result;
  });
 }
 static void requirePassed(FreelanceStore s,Map<String,Object> application){var p=s.forApplication(str(application,"id"));var rule=s.terms(s.revision(p,num(application,"project_revision"))).selection();if(rule==null)return;
  var latest=s.jdbc.queryForList("SELECT outcome FROM freelance_selection_results WHERE application_id=? ORDER BY result_no DESC LIMIT 1",String.class,application.get("id"));if(latest.isEmpty()||!latest.getFirst().equals("PASS"))throw failure(409,"SELECTION_PASS_REQUIRED");
 }
}
