package vn.utbridora.auth.freelance;
import java.time.Instant;import java.util.*;import org.springframework.stereotype.Service;import org.springframework.security.core.Authentication;import org.springframework.transaction.annotation.Transactional;import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import static vn.utbridora.auth.operations.WorkflowValues.*;import static vn.utbridora.auth.meetings.MeetingData.*;

/** Java-only navigation. Deliberately has no provider, ledger, notification or command dependency. */
@Service @ConditionalOnProperty(name="app.freelance.enabled",havingValue="true")
public class FreelanceNextActions {
 final FreelanceStore s;final FreelanceAgreementPolicy policy;
 public record Action(String key,String title,String reason,String handler,List<String> missing,boolean enabled){}
 public record Advice(String source,String version,String kind,String id,long objectVersion,Long sourceRevision,List<Action> actions,String coverage){}
 public FreelanceNextActions(FreelanceStore s,FreelanceAgreementPolicy p){this.s=s;policy=p;}
 @Transactional public Advice advise(Authentication u,String kind,String id){
  s.auth.self(u);uuid(id);if(!Set.of("PROJECT","AGREEMENT","APPLICATION").contains(kind))throw failure(400,"SCHEMA_VALIDATION");
  var actions=new ArrayList<Action>();Map<String,Object> p,entity;String state;Long sourceRevision=null;
  if(kind.equals("AGREEMENT")){
   p=s.forAgreement(id);var metadata=FreelanceAiAccess.metadata(s,"AGREEMENT",id);String side=policy.party(u,p,metadata);entity=s.row("freelance_agreements",id);state=str(entity,"state");var caps=policy.capabilities(u,p,entity);
   if(side.equals("STUDENT")){boolean due=policy.writable(entity);boolean ready=due&&Set.of("ACTIVE","REVISION_REQUIRED").contains(state);
    actions.add(new Action("DELIVER",state.equals("REVISION_REQUIRED")?"Chuẩn bị bản sửa":"Chuẩn bị bàn giao","Chỉ mở form bàn giao hiện hành; không gửi sản phẩm.","Sinh viên",ready?List.of():List.of("Cần đang thực hiện hoặc được yêu cầu sửa, trong hạn mốc"),ready));
    if(ready)try{FreelanceQuality.due(s,entity);}catch(vn.utbridora.auth.operations.OperationFailure e){if(e.status!=409)throw e;actions.set(0,new Action("DELIVER","Kiểm tra hạn mốc","Hạn mốc hiện tại đã hết; chưa thể bàn giao.","Sinh viên",List.of("Hạn mốc còn hiệu lực"),false));}
   }else actions.add(new Action("REVIEW_DELIVERY","Xem bản bàn giao mới nhất","Đối chiếu sản phẩm và tiêu chí trước khi tự quyết định.","Người phụ trách dự án",caps.contains("REVIEW")?List.of():List.of("Cần có bản bàn giao đang chờ nghiệm thu"),caps.contains("REVIEW")));
  }else if(kind.equals("APPLICATION")){
   p=s.forApplication(id);entity=FreelanceAiAccess.metadata(s,"APPLICATION",id);boolean own=actor(u).equals(entity.get("student_user_id"));
   if(own){s.auth.own(u,entity);s.auth.student(u,p);}else {s.auth.requireManage(u,p);if(!Boolean.TRUE.equals(entity.get("sharing_active")))throw failure(404,"RESOURCE_NOT_FOUND");var student=s.auth.core.currentSubject(str(entity,"student_user_id")).orElseThrow(()->failure(404,"RESOURCE_NOT_FOUND"));s.auth.student(student,p);}
   state=str(entity,"state");actions.add(new Action("APPLICATION","Xem đơn và điều kiện hiện hành",own?"Bạn tự xác nhận offer trong hạn nếu có; không nhận việc tự động.":"Dùng luồng đánh giá/offer chuẩn; kiểm tra năng lực và chia sẻ trước khi gửi.",own?"Sinh viên":"Người phụ trách dự án",List.of(),true));
  }else {
   p=s.project(id);boolean manage=s.auth.manage(u,p),review=s.auth.review(u,p);if(!manage&&!review)s.auth.student(u,p);
   if(!manage&&!review&&p.get("published_revision")==null)throw failure(404,"RESOURCE_NOT_FOUND");
   sourceRevision=manage||review?num(p,"current_revision"):num(p,"published_revision");entity=FreelanceAiAccess.revisionMetadata(s,p,sourceRevision);state=str(entity,"state");
   if(!manage&&!review)FreelanceStore.state(entity,"PUBLISHED","RECRUITMENT_CLOSED");
   if(manage){boolean edit=Set.of("DRAFT","NEEDS_CHANGES","REJECTED","APPROVED","PUBLISHED","RECRUITMENT_CLOSED").contains(state);actions.add(new Action("EDIT",state.equals("DRAFT")?"Tiếp tục bản nháp":"Mở bản sửa đổi","Đổi điều khoản sau duyệt cần phiên bản mới và duyệt lại.","Người phụ trách dự án",edit?List.of():List.of("Chờ trường xử lý bản gửi duyệt"),edit));
    actions.add(new Action("PUBLISH","Kiểm tra trước công bố","Chỉ mở điều khoản; công bố bằng nút chuẩn riêng.","Người phụ trách dự án",state.equals("APPROVED")?List.of():List.of("Bản hiện tại phải được trường duyệt"),state.equals("APPROVED")));
   }else if(review)actions.add(new Action("REVIEW","Rà soát bản gửi duyệt","Quyết định phải đúng phiên bản gửi duyệt.","Cán bộ trường được phân công",state.equals("UNDER_REVIEW")?List.of():List.of("Không có bản đang chờ trường duyệt"),state.equals("UNDER_REVIEW")));
   else {boolean ready=true;try{s.open(p,num(p,"published_revision"));}catch(vn.utbridora.auth.operations.OperationFailure e){if(e.status!=409)throw e;ready=false;}
    ready=ready&&s.jdbc.queryForObject("SELECT COUNT(*) FROM freelance_applications WHERE live_slot=?",Integer.class,id+":"+actor(u))==0;
    actions.add(new Action("APPLY","Chuẩn bị đơn ứng tuyển","Tự chọn thông tin chia sẻ và xác nhận đồng ý; chưa gửi đơn.","Sinh viên",ready?List.of():List.of("Cần còn hạn nhận đơn và không có đơn đang hiệu lực"),ready));}
  }
  return new Advice("java",FreelanceAiAccess.stamp(List.of(p,entity,actions)),kind,id,num(kind.equals("PROJECT")?p:entity,"version"),sourceRevision,List.copyOf(actions),"Chỉ đối tượng hiện tại; không thống kê toàn hệ thống.");
 }
 @Transactional public Map<String,String> resolve(Authentication u,String kind,String id,String key,String version){var current=advise(u,kind,id);if(!current.version().equals(version)||current.actions().stream().noneMatch(a->a.key().equals(key)&&a.enabled()))throw failure(409,"VERSION_CONFLICT");return Map.of("kind",kind,"id",id,"action",key,"version",version);}
}
