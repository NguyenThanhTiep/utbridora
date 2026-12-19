package vn.utbridora.auth.freelance;

import java.time.*;import java.util.*;
import org.springframework.stereotype.Service;import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.security.core.Authentication;import org.springframework.transaction.annotation.Transactional;
import vn.utbridora.auth.collaboration.CollaborationPageCursors;
import static vn.utbridora.auth.operations.WorkflowValues.*;import static vn.utbridora.auth.meetings.MeetingData.*;
import static vn.utbridora.auth.freelance.FreelanceStore.*;

@Service @ConditionalOnProperty(name="app.freelance.enabled",havingValue="true")
public class FreelanceQuality {
 final FreelanceStore s;final FreelanceDeliveries deliveries;final FreelanceAgreementPolicy policy;final CollaborationPageCursors cursors;
 public FreelanceQuality(FreelanceStore s,FreelanceDeliveries d,FreelanceAgreementPolicy p,CollaborationPageCursors c){this.s=s;deliveries=d;policy=p;cursors=c;}
 static int milestoneCount(FreelanceStore s,Map<String,Object> g){var m=s.terms(g).milestones();return m==null?1:m.size();}
 static int milestone(FreelanceStore s,Map<String,Object> g){return Math.min(milestoneCount(s,g),1+s.jdbc.queryForObject("SELECT COUNT(*) FROM freelance_delivery_reviews WHERE agreement_id=? AND decision='ACCEPT'",Integer.class,g.get("id")));}
 static void due(FreelanceStore s,Map<String,Object> g){var terms=s.terms(g);Instant deadline=terms.milestones()==null?terms.dueAt():terms.milestones().get(milestone(s,g)-1).dueAt();if(!Instant.now().isBefore(deadline))throw failure(409,"AGREEMENT_DEADLINE_PASSED");}
 @Transactional public Map<String,Object> complete(Authentication u,String id,String key,FreelanceQualityInputs.Complete in){var p=s.forAgreement(id);s.auth.requireManage(u,p);var g=s.row("freelance_agreements",id);
  return s.command(u,p,"FREELANCE_COMPLETE",key,object("id",id,"input",in),200,()->{
   cas(g,in.expectedVersion());state(g,"DELIVERED");if(milestone(s,g)!=milestoneCount(s,g))throw failure(409,"FINAL_MILESTONE_REQUIRED");
   deliveries.review(u,id,key,new FreelanceDeliveryInputs.Review(in.expectedVersion(),in.deliveryId(),"ACCEPT",in.comment()));
   deliveries.close(u,id,key,new FreelanceInputs.Reason(in.expectedVersion()+1,"QUALITY_ACCEPTED","Nghiệm thu và hoàn tất trực tiếp"));
   s.jdbc.update("INSERT INTO freelance_quality_feedback(id,agreement_id,side,scores_json,comment,created_by) VALUES(?,?,'ENTERPRISE',?,?,?)",UUID.randomUUID().toString(),id,JSON.writeValueAsString(in.scores()),in.comment(),actor(u));
   return deliveries.get(u,id);
  });
 }
 @Transactional public Map<String,Object> feedback(Authentication u,String id,String key,FreelanceQualityInputs.Feedback in){var p=s.forAgreement(id);var g=s.row("freelance_agreements",id);if(!policy.party(u,p,g).equals("STUDENT"))throw failure(404,"RESOURCE_NOT_FOUND");
  return s.command(u,p,"FREELANCE_FEEDBACK",key,object("id",id,"input",in),201,()->{cas(g,in.expectedVersion());state(g,"CLOSED");if(s.jdbc.queryForObject("SELECT COUNT(*) FROM freelance_quality_feedback WHERE agreement_id=? AND side='STUDENT'",Integer.class,id)>0)throw failure(409,"FEEDBACK_ALREADY_SUBMITTED");
   s.jdbc.update("INSERT INTO freelance_quality_feedback(id,agreement_id,side,scores_json,comment,created_by,share_evidence) VALUES(?,?,'STUDENT',?,?,?,?)",UUID.randomUUID().toString(),id,JSON.writeValueAsString(in.scores()),in.comment(),actor(u),in.shareEvidence());s.jdbc.update("UPDATE freelance_agreements SET version=version+1 WHERE id=?",id);s.event(u,p,"AGREEMENT",id,num(g,"version")+1,"QUALITY_FEEDBACK",null,null);return get(u,id);
  });
 }
 @Transactional public Map<String,Object> get(Authentication u,String id){var p=s.forAgreement(id);var g=s.row("freelance_agreements",id);policy.party(u,p,g);var rows=s.jdbc.queryForList("SELECT side,scores_json,comment,share_evidence AS shareEvidence,created_at AS createdAt FROM freelance_quality_feedback WHERE agreement_id=? ORDER BY side",id);for(var row:rows)row.put("scores",JSON.readValue(row.remove("scores_json").toString(),Map.class));return object("id",id,"agreementVersion",num(g,"version"),"content",rows);}
 @Transactional public Map<String,Object> evidence(Authentication u,String cursor){s.auth.self(u);String after=cursors.anchor(u,"FREELANCE_EVIDENCE","SELF","",cursor);var rows=s.jdbc.queryForList("SELECT g.id FROM freelance_agreements g JOIN freelance_quality_feedback q ON q.agreement_id=g.id AND q.side='STUDENT' AND q.share_evidence=true WHERE g.student_user_id=? AND g.state='CLOSED' AND (? IS NULL OR g.id>?) ORDER BY g.id LIMIT 26",String.class,actor(u),after,after);boolean more=rows.size()>25;if(more)rows.removeLast();s.lockAgreementProjects(rows);var out=new ArrayList<Map<String,Object>>();for(String id:rows){var p=s.forAgreement(id);if(!policy.student(u,p,s.row("freelance_agreements",id)))continue;var g=s.row("freelance_agreements",id);out.add(object("agreementId",id,"title",s.terms(g).title(),"skills",s.terms(g).skills(),"state",g.get("state"),"quality",get(u,id).get("content")));}return object("content",out,"nextCursor",more?cursors.next(u,"FREELANCE_EVIDENCE","SELF","",rows.getLast()):null);}
 @Transactional public Map<String,Object> school(Authentication u,String cursor){s.auth.self(u);var scopes=s.auth.schools.currentScopes(u,"PROJECT_REVIEW");String after=cursors.anchor(u,"FREELANCE_SCHOOL_PROGRESS","SELF","",cursor);if(scopes.isEmpty())return object("available",false,"content",List.of(),"nextCursor",null);
  var schools=scopes.stream().map(r->r.schoolOrgId()).distinct().toList();var args=new ArrayList<Object>(schools);args.add(after);args.add(after);
  var ids=s.jdbc.queryForList("SELECT id FROM freelance_projects WHERE school_org_id IN ("+String.join(",",Collections.nCopies(schools.size(),"?"))+") AND (? IS NULL OR id>?) ORDER BY id LIMIT 51",String.class,args.toArray());boolean more=ids.size()>50;if(more)ids.removeLast();s.lockProjects(ids);var rows=new ArrayList<Map<String,Object>>();
  for(String id:ids){var p=s.project(id);if(!s.auth.review(u,p))continue;var r=p.get("published_revision")==null?s.current(p):s.revision(p,num(p,"published_revision"));if(p.get("published_revision")==null&&!"UNDER_REVIEW".equals(r.get("state")))continue;var counts=s.jdbc.queryForMap("SELECT COUNT(*) AS total,SUM(state='CLOSED') AS completed,SUM(state='CANCELLED') AS cancelled,SUM(state='CANCELLATION_PENDING') AS cancellationPending,SUM(state='REVISION_REQUIRED') AS revisionRequired,SUM(state NOT IN ('CLOSED','CANCELLED') AND JSON_UNQUOTE(JSON_EXTRACT(terms_json,'$.dueAt'))<?) AS overdue FROM freelance_agreements WHERE project_id=?",Instant.now().toString(),id);
   long passed=s.jdbc.queryForObject("SELECT COUNT(*) FROM freelance_applications a JOIN freelance_selection_results r ON r.application_id=a.id WHERE a.project_id=? AND r.result_no=(SELECT MAX(r2.result_no) FROM freelance_selection_results r2 WHERE r2.application_id=a.id) AND r.outcome='PASS'",Long.class,id);
   var quality=s.jdbc.queryForMap("SELECT COUNT(*) AS rated,AVG((CAST(JSON_UNQUOTE(JSON_EXTRACT(q.scores_json,'$.QUALITY')) AS DECIMAL(5,2))+CAST(JSON_UNQUOTE(JSON_EXTRACT(q.scores_json,'$.TIMELINESS')) AS DECIMAL(5,2))+CAST(JSON_UNQUOTE(JSON_EXTRACT(q.scores_json,'$.COMMUNICATION')) AS DECIMAL(5,2)))/3) AS average FROM freelance_quality_feedback q JOIN freelance_agreements g ON g.id=q.agreement_id WHERE g.project_id=? AND q.side='ENTERPRISE' AND g.state='CLOSED'",id);
   rows.add(object("projectId",id,"title",s.terms(r).title(),"schoolOrgId",p.get("school_org_id"),"termId",p.get("term_id"),"state",r.get("state"),"applications",s.jdbc.queryForObject("SELECT COUNT(*) FROM freelance_applications WHERE project_id=?",Long.class,id),"passedSelection",passed,"agreements",counts,"quality",quality));
  }return object("available",true,"content",rows,"nextCursor",more?cursors.next(u,"FREELANCE_SCHOOL_PROGRESS","SELF","",ids.getLast()):null);
 }
}
