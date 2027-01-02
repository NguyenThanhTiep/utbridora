package vn.utbridora.auth.freelance;

import java.nio.charset.StandardCharsets;import java.security.*;import java.util.*;
import org.springframework.stereotype.Service;import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;import org.springframework.security.core.Authentication;import org.springframework.transaction.annotation.Transactional;
import static vn.utbridora.auth.operations.WorkflowValues.*;import static vn.utbridora.auth.meetings.MeetingData.*;import static vn.utbridora.auth.freelance.FreelanceAiModels.*;

/** Short guard transaction, completed before any provider call. No expire() or view that writes. */
@Service @ConditionalOnProperty(name="app.freelance.enabled",havingValue="true")
public class FreelanceAiAccess {
 final FreelanceStore s;final FreelanceAgreementPolicy policy;
 public FreelanceAiAccess(FreelanceStore s,FreelanceAgreementPolicy policy){this.s=s;this.policy=policy;}
 @Transactional public Context require(Authentication u,Request in){
  s.auth.self(u);
  if(in.kind()==Kind.PROJECT&&in.objectId()==null){
   var rows=s.jdbc.queryForList("SELECT id,enterprise_org_id,school_org_id,term_id,state,version FROM cooperations WHERE id=? FOR SHARE",in.cooperationId().toString());
   if(rows.size()!=1)throw failure(404,"RESOURCE_NOT_FOUND");var p=new HashMap<>(rows.getFirst());p.put("cooperation_id",p.get("id"));
   s.auth.mandate(u,str(p,"enterprise_org_id"),"FREELANCE_PROJECT_MANAGE");
   if(!s.auth.source(p))throw failure(404,"RESOURCE_NOT_FOUND");
   return new Context(stamp(List.of(p)),null,"NEW",0,0,0,0);
  }
  String id=in.objectId().toString();boolean agreement=in.kind()==Kind.CHECKLIST||in.kind()==Kind.DELIVERY;
  var p=agreement?s.forAgreement(id):s.project(id);
  if(in.cooperationId()!=null&&!in.cooperationId().toString().equals(p.get("cooperation_id")))throw failure(404,"RESOURCE_NOT_FOUND");
  if(agreement){
   var metadata=metadata(s,"AGREEMENT",id);
   if(!policy.party(u,p,metadata).equals("STUDENT"))throw failure(404,"RESOURCE_NOT_FOUND");
   FreelanceStore.cas(metadata,in.expectedVersion()==null?-1:in.expectedVersion());FreelanceStore.state(metadata,"ACTIVE","REVISION_REQUIRED");
   var g=s.row("freelance_agreements",id);policy.due(g);FreelanceQuality.due(s,g);
   var t=s.terms(g);int milestone=FreelanceQuality.milestone(s,g),deliveries=(int)num(g,"latest_delivery_version");
   return new Context(stamp(List.of(p,g,milestone)),t,str(g,"state"),num(g,"project_revision"),num(g,"version"),milestone,deliveries);
  }
  if(in.kind()==Kind.PROJECT)s.auth.requireManage(u,p);else if(in.kind()==Kind.REVIEW)s.auth.requireReview(u,p);else s.auth.student(u,p);
  if(in.kind()!=Kind.APPLICATION)FreelanceStore.cas(p,in.expectedVersion()==null?-1:in.expectedVersion());
  if(in.kind()==Kind.APPLICATION&&p.get("published_revision")==null)throw failure(404,"RESOURCE_NOT_FOUND");
  long rev=in.kind()==Kind.APPLICATION?num(p,"published_revision"):num(p,"current_revision");
  if(in.revision()==null||in.revision()!=rev)throw failure(409,"VERSION_CONFLICT");
  var metadata=revisionMetadata(s,p,rev);
  if(in.kind()==Kind.PROJECT)FreelanceStore.state(metadata,"DRAFT","NEEDS_CHANGES","REJECTED","APPROVED","PUBLISHED","RECRUITMENT_CLOSED");
  else if(in.kind()==Kind.REVIEW)FreelanceStore.state(metadata,"UNDER_REVIEW");
  else {FreelanceStore.state(metadata,"PUBLISHED");s.open(p,rev);if(s.jdbc.queryForObject("SELECT COUNT(*) FROM freelance_applications WHERE live_slot=?",Integer.class,id+":"+actor(u))!=0)throw failure(409,"STATE_CONFLICT");}
  var r=s.revision(p,rev);
  String company=null;
  if(in.kind()==Kind.REVIEW){var names=s.jdbc.queryForList("SELECT name FROM organizations WHERE id=?",str(p,"enterprise_org_id"));if(!names.isEmpty())company=Objects.toString(names.getFirst().get("name"),null);}
  String contextStamp=company==null?stamp(List.of(p,r)):stamp(List.of(p,r,Map.of("enterpriseName",company)));
  return new Context(contextStamp,s.terms(r),str(r,"state"),rev,num(p,"version"),0,0,company);
 }
 static Map<String,Object> metadata(FreelanceStore s,String kind,String id){
  // A denied reader must never fetch terms_json,selected_snapshot_json,message or artifact bytes.
  String query=switch(kind){case "AGREEMENT"->"SELECT id,project_id,project_revision,student_user_id,state,version,latest_delivery_version FROM freelance_agreements WHERE id=? FOR UPDATE";case "APPLICATION"->"SELECT id,project_id,project_revision,student_user_id,state,version,sharing_active FROM freelance_applications WHERE id=? FOR UPDATE";default->throw new IllegalArgumentException();};
  var rows=s.jdbc.queryForList(query,uuid(id));if(rows.size()!=1)throw failure(404,"RESOURCE_NOT_FOUND");return rows.getFirst();
 }
 static Map<String,Object> revisionMetadata(FreelanceStore s,Map<String,Object> p,long revision){var rows=s.jdbc.queryForList("SELECT project_id,revision,state FROM freelance_project_revisions WHERE project_id=? AND revision=? FOR UPDATE",p.get("id"),revision);if(rows.size()!=1)throw failure(404,"RESOURCE_NOT_FOUND");return rows.getFirst();}
 static String stamp(Object value){try{return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(JSON.writeValueAsString(value).getBytes(StandardCharsets.UTF_8)));}catch(NoSuchAlgorithmException e){throw new IllegalStateException(e);}}
}
