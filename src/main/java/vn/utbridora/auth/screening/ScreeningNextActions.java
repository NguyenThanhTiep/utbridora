package vn.utbridora.auth.screening;

import java.time.*;
import java.util.*;
import org.springframework.stereotype.Service;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.operations.OperationLedger;
import static vn.utbridora.auth.operations.WorkflowValues.*;
import static vn.utbridora.auth.meetings.MeetingData.*;

/** AI-06 owner projection. SELECTs and current guards only; no LLM or command dependency. */
@Service @ConditionalOnProperty(name="app.screening.enabled",havingValue="true")
public class ScreeningNextActions {
    public record Action(String key,String label,String reason,String owner,List<String> missing,boolean allowed,String target,String targetId) {}
    public record Advice(String source,String version,List<Action> actions,String coverage) {}
    final ScreeningStore s;
    public ScreeningNextActions(ScreeningStore store){s=store;}
    @Transactional public Advice advise(Authentication auth,String cooperation,String planId,String caseId){
        var c=s.cooperation(uuid(cooperation));var actions=new ArrayList<Action>();
        Map<String,Object> p=null,selectedCase=null;
        if(caseId!=null){selectedCase=s.screenCase(uuid(caseId));p=s.casePlan(selectedCase);if(planId!=null&&!planId.equals(p.get("id")))throw failure(404,"RESOURCE_NOT_FOUND");s.authority.read(auth,p,selectedCase);}
        else if(planId!=null){p=s.plan(uuid(planId));if(!s.authority.can(auth,p,"MANAGE")&&!s.authority.can(auth,p,"INTERVIEW")&&!s.authority.can(auth,p,"ASSESS"))throw failure(404,"RESOURCE_NOT_FOUND");}
        if(p!=null&&!Objects.equals(p.get("cooperation_id"),c.get("id")))throw failure(404,"RESOURCE_NOT_FOUND");
        boolean root=s.authority.findMandate(auth,str(c,"enterprise_org_id"),str(c,"school_org_id"),"SCREENING_MANAGE").isPresent();
        boolean author=s.authority.findMandate(auth,str(c,"enterprise_org_id"),str(c,"school_org_id"),"SCREENING_TEMPLATE_MANAGE").isPresent();
        if(p==null&&!root&&!author)throw failure(404,"RESOURCE_NOT_FOUND");
        var term=s.jdbc.queryForMap("SELECT status,end_date FROM terms WHERE id=? FOR SHARE",c.get("term_id"));
        boolean live="APPROVED".equals(c.get("state"))&&"ACTIVE".equals(term.get("status"))&&term.get("end_date") instanceof java.sql.Date d&&Instant.now().isBefore(d.toLocalDate().plusDays(1).atStartOfDay(ZoneId.of("Asia/Ho_Chi_Minh")).toInstant());
        if(!live){actions.add(blocked("SOURCE","Chưa thể tiếp tục tuyển chọn","Hợp tác hoặc kỳ chưa đủ điều kiện.","Nhà trường và người quản lý tuyển chọn","Hợp tác APPROVED, kỳ ACTIVE và chưa hết hạn"));return advice(auth,c,p,selectedCase,actions,false);}
        if(root||author){
            boolean template=s.jdbc.queryForObject("SELECT COUNT(*) FROM screening_templates WHERE enterprise_org_id=? AND school_org_id=? AND state='PUBLISHED'",Integer.class,c.get("enterprise_org_id"),c.get("school_org_id"))>0;
            if(!template)actions.add(new Action("TEMPLATE","Chuẩn bị mẫu đề","Chưa có mẫu đề đã phát hành; vẫn có thể lập vòng chỉ phỏng vấn.","Người có quyền quản lý mẫu đề",List.of("Soạn, lưu và phát hành mẫu qua luồng chuẩn"),author,author?"TEMPLATES":null,author?str(c,"id"):null));
        }
        boolean partial=false;
        if(p==null&&root){
            var drafts=s.jdbc.queryForList("SELECT id FROM screening_plans WHERE cooperation_id=? AND state IN ('DRAFT','PUBLISHED') ORDER BY id LIMIT 21",c.get("id"));partial=drafts.size()>20;
            for(var row:drafts.stream().limit(20).toList()){var draft=s.plan(str(row,"id"));if(s.authority.can(auth,draft,"MANAGE"))actions.add(open("PLAN:"+draft.get("id"),"DRAFT".equals(draft.get("state"))?"Tiếp tục kế hoạch nháp":"Tiếp tục kế hoạch tuyển chọn","DRAFT".equals(draft.get("state"))?"Đã có bản nháp; kiểm tra và sửa trước khi lưu/phát hành.":"Kế hoạch đã phát hành; mở đúng kế hoạch để theo dõi và quản lý theo quyền hiện hành.","Người quản lý tuyển chọn","PLAN",str(draft,"id")));}
            if(drafts.isEmpty())actions.add(open("CREATE","Tạo kế hoạch tuyển chọn","Hợp tác đã duyệt, kỳ còn hiệu lực và bạn có quyền quản lý.","Người quản lý tuyển chọn","CREATE",str(c,"id")));
        }
        if(p!=null&&selectedCase==null){
            boolean manage=s.authority.can(auth,p,"MANAGE");
            if("DRAFT".equals(p.get("state")))actions.add(new Action("PLAN:"+p.get("id"),"Tiếp tục kế hoạch nháp","Kế hoạch chưa phát hành; chỉ mở màn hình để kiểm tra.","Người quản lý tuyển chọn",manage?List.of():List.of("Phân công MANAGE hiện hành"),manage,manage?"PLAN":null,manage?str(p,"id"):null));
            if(manage&&"PUBLISHED".equals(p.get("state")))partial|=invite(auth,c,p,actions);
            if(s.authority.can(auth,p,"ASSESS")){
                var rows=s.jdbc.queryForList("SELECT id FROM screening_cases WHERE plan_id=? AND state IN ('SUBMITTED','RESULT_DRAFT','RESULT_CORRECTION_PENDING') ORDER BY id LIMIT 21",p.get("id"));partial|=rows.size()>20;
                for(var row:rows.stream().limit(20).toList()){var candidate=s.screenCase(str(row,"id"));assessment(auth,s.casePlan(candidate),candidate,actions);}
            }
        }
        if(selectedCase!=null)assessment(auth,p,selectedCase,actions);
        if(actions.isEmpty())actions.add(blocked("WAIT","Chưa có thao tác tiếp theo","Chưa có công việc phù hợp quyền và trạng thái hiện tại.","Người phụ trách tuyển chọn","Kiểm tra phân công và trạng thái hồ sơ"));
        return advice(auth,c,p,selectedCase,actions,partial);
    }
    boolean invite(Authentication auth,Map<String,Object> coop,Map<String,Object> p,List<Action> actions){
        if(!Instant.now().isBefore(time(p,"activity_closes_at"))){actions.add(blocked("INVITE","Chưa thể mời ứng viên","Đã hết hạn hoạt động tuyển chọn.","Người quản lý tuyển chọn","Mốc hoạt động còn hiệu lực"));return false;}
        var rows=s.jdbc.queryForList("SELECT i.id FROM proposal_items i JOIN proposal_batches b ON b.id=i.batch_id WHERE b.cooperation_id=? AND i.state='SHARED' ORDER BY i.id LIMIT 21",coop.get("id"));
        if(rows.isEmpty())actions.add(blocked("INVITE","Chưa có hồ sơ đủ điều kiện mời","Chưa có hồ sơ SHARED trong phạm vi này; không liệt kê hồ sơ chưa chia sẻ.","Nhà trường và sinh viên","Hồ sơ SHARED, chia sẻ/consent/giữ chỗ và lời mời thực tập hợp lệ"));
        for(var row:rows.stream().limit(20).toList()){
            String id=str(row,"id");boolean valid=true;String reason="Hồ sơ đã chia sẻ, đồng ý và giữ chỗ còn hiệu lực; có vòng tiếp theo hợp lệ.";
            try{
                for(var round:s.rounds(p))if("WRITTEN".equals(round.get("method"))){
                    if(round.get("templateId")==null)throw failure(422,"ASSESSMENT_TEMPLATE_REQUIRED");
                    var t=s.template(str(round,"templateId"));if(!"PUBLISHED".equals(t.get("state"))||!Objects.equals(t.get("enterprise_org_id"),p.get("enterprise_org_id"))||!Objects.equals(t.get("school_org_id"),p.get("school_org_id")))throw failure(422,"ASSESSMENT_TEMPLATE_INVALID");
                }
                var source=s.source.require(auth,id);if(!Objects.equals(source.cooperationId(),p.get("cooperation_id"))||!Instant.now().isBefore(source.latestAllowedAt())||time(p,"decision_due_at").isAfter(source.latestAllowedAt()))throw failure(409,"SCREENING_SOURCE_INVALID");
                var req=s.jdbc.queryForList("SELECT required_plan_id FROM screening_requirements WHERE proposal_item_id=? FOR UPDATE",id);
                if(req.isEmpty()||!Objects.equals(req.getFirst().get("required_plan_id"),p.get("id"))||s.nextRound(auth,p,id)<1)throw failure(409,"SCREENING_SOURCE_INVALID");
            }catch(OperationFailure e){if(!Set.of(403,404,409,422).contains(e.status))throw e;valid=false;reason="Chưa thể mời: mẫu đề, chia sẻ, consent, giữ chỗ, hạn, kế hoạch bắt buộc hoặc vòng trước chưa hợp lệ.";}
            actions.add(new Action("INVITE:"+id,"Kiểm tra lời mời cho hồ sơ …"+id.substring(Math.max(0,id.length()-8)),reason,"Người quản lý tuyển chọn",valid?List.of():List.of("Xác minh nguồn chia sẻ/consent/giữ chỗ, hạn và vòng tuyển chọn"),valid,valid?"INVITE":null,valid?id:null));
        }
        return rows.size()>20;
    }
    void assessment(Authentication auth,Map<String,Object> p,Map<String,Object> c,List<Action> actions){
        if(!Set.of("SUBMITTED","RESULT_DRAFT","RESULT_CORRECTION_PENDING").contains(str(c,"state")))return;
        boolean allowed=s.authority.can(auth,p,"ASSESS");
        if(allowed)try{s.live(auth,p,c);s.undecided(c);}catch(OperationFailure e){if(!Set.of(403,404,409).contains(e.status))throw e;allowed=false;}
        actions.add(new Action("ASSESS:"+c.get("id"),"Mở hồ sơ chờ đánh giá","Bài làm hoặc bản nhận xét đang chờ người có quyền kiểm tra; không tự chấm hoặc công bố.","Người được phân công ASSESS",allowed?List.of():List.of("Quyền ASSESS và nguồn chia sẻ/đồng ý/giữ chỗ còn hiệu lực; hồ sơ chưa được quyết định"),allowed,allowed?"CASE":null,allowed?str(c,"id"):null));
    }
    @Transactional public Action resolve(Authentication auth,String cooperation,String plan,String candidate,String key,String version){
        var current=advise(auth,cooperation,plan,candidate);if(!Objects.equals(current.version(),version))throw failure(409,"VERSION_CONFLICT");
        return current.actions().stream().filter(a->a.allowed()&&a.key().equals(key)).findFirst().orElseThrow(()->failure(409,"SCREENING_ACTION_UNAVAILABLE"));
    }
    static Action open(String key,String label,String reason,String owner,String target,String id){return new Action(key,label,reason,owner,List.of(),true,target,id);}
    static Action blocked(String key,String label,String reason,String owner,String missing){return new Action(key,label,reason,owner,List.of(missing),false,null,null);}
    static Advice advice(Authentication auth,Map<String,Object> c,Map<String,Object> p,Map<String,Object> candidate,List<Action> actions,boolean partial){String coverage=partial?"Chỉ kiểm tra tối đa 20 đối tượng mỗi nhóm; mở danh sách chuẩn để xem thêm.":"Theo hợp tác/kế hoạch/hồ sơ đang chọn; không thống kê toàn hệ thống.";return new Advice("java",OperationLedger.payloadHash(List.of(actor(auth),c.get("id"),c.get("version"),p==null?"":List.of(p.get("id"),p.get("version")),candidate==null?"":List.of(candidate.get("id"),candidate.get("version")),actions,coverage)),List.copyOf(actions),coverage);}
}
