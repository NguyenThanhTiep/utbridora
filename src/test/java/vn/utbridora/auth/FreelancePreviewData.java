package vn.utbridora.auth;
import java.time.Instant;import java.util.*;
import org.springframework.context.ApplicationContext;
import static vn.utbridora.auth.freelance.FreelanceStore.object;
/** Two disjoint project datasets in the disposable preview, reproducible through owner APIs.
 * Reviewed mandate prerequisites here are synthetic; never run this fixture against a demo/VPS DB. */
final class FreelancePreviewData {
 static Map<String,Object> create(ApplicationContext context,EnterpriseProposalIT f,int port,String primary)throws Exception{
  f.jdbc.update("INSERT IGNORE INTO school_delegation_permissions SELECT id,'PROJECT_REVIEW' FROM school_delegations WHERE user_id=? AND parent_id IS NULL",FreelanceIT.id(2));
  f.jdbc.update("INSERT IGNORE INTO school_delegation_permissions SELECT id,'PROJECT_CANCELLATION_RESOLVE' FROM school_delegations WHERE user_id=? AND parent_id IS NULL",FreelanceIT.id(2));
  String root=f.jdbc.queryForObject("SELECT id FROM organization_mandates WHERE subject_user_id=? AND kind='ENTERPRISE_PRIMARY' AND state='ACTIVE' ORDER BY id LIMIT 1",String.class,primary);
  var ceiling=new TreeSet<>(vn.utbridora.auth.onboarding.OrganizationMandateExecution.values(f.jdbc.queryForObject("SELECT permission_ceiling_json FROM organization_mandates WHERE id=?",String.class,root)));
  ceiling.addAll(Set.of("FREELANCE_PROJECT_MANAGE","FREELANCE_PROJECT_DELEGATE"));
  f.jdbc.update("UPDATE organization_mandates SET permission_ceiling_json=? WHERE id=?",vn.utbridora.auth.operations.WorkflowValues.JSON.writeValueAsString(ceiling),root);
  var s=new FreelanceIT();s.f=f;s.port=port;s.primary=primary;s.manager=f.coordinator;s.student=f.student;s.reviewer=f.school;s.now=Instant.now().truncatedTo(java.time.temporal.ChronoUnit.SECONDS);
  var a=create(s,"Bộ A · Công cụ đối soát dữ liệu");String projectA=a.get("id").toString();s.ok(s.call(s.manager,"POST","/projects/"+projectA+"/submit",s.reason(s.v("freelance_projects",projectA)),FreelanceIT.key()),200);s.review("APPROVE");s.ok(s.call(s.manager,"POST","/projects/"+projectA+"/publish",s.reason(s.v("freelance_projects",projectA)),FreelanceIT.key()),200);String agreementA=s.decide(s.offer(s.applied()).get("id").toString(),"ACCEPT",FreelanceIT.key()).get("id").toString();
  var b=create(s,"Bộ B · Tài liệu quy trình kiểm thử");String projectB=b.get("id").toString();
  return object("syntheticPrerequisites",true,"independentProjectIds",true,"datasetA",object("projectId",projectA,"agreementId",agreementA,"state","ACTIVE","purpose","Bàn giao, sửa, nghiệm thu, chat và họp"),"datasetB",object("projectId",projectB,"state","DRAFT","purpose","Duyệt, công bố, ứng tuyển, offer và giải quyết hủy"));
 }
 static Map<String,Object> create(FreelanceIT s,String title)throws Exception{var terms=s.terms(1);terms.put("title",title);var p=s.ok(s.call(s.manager,"POST","/projects",object("enterpriseOrgId",FreelanceIT.id(12),"cooperationId",s.f.f.cooperation().cooperationId(),"terms",terms),FreelanceIT.key()),201);s.project=p.get("id").toString();return p;}
}
