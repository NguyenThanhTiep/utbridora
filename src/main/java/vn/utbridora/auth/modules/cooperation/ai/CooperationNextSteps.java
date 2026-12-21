package vn.utbridora.auth.modules.cooperation.ai;

import java.time.*;
import java.util.*;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.utbridora.auth.authorization.AuthorizationPolicy;
import vn.utbridora.auth.modules.cooperation.application.*;
import vn.utbridora.auth.modules.cooperation.domain.*;
import vn.utbridora.auth.modules.cooperation.persistence.*;
import vn.utbridora.auth.screening.ScreeningAuthority;
import vn.utbridora.auth.screening.ScreeningNextActions;
import vn.utbridora.auth.user.Role;

/** AI-06 uses canonical current authority and Java rules only. No LLM or business command dependency. */
@Service
public class CooperationNextSteps {
    public record Action(String code,String label,String href,String targetId) {}
    public record Advice(String source,String summary,List<Action> actions) {}
    private final DemandService demands; private final DemandRepository repository;
    private final CooperationService cooperations; private final TermRepository terms;
    private final ObjectProvider<ScreeningAuthority> screening; private final AuthorizationPolicy core;
    private final ObjectProvider<ScreeningNextActions> screeningActions;
    public CooperationNextSteps(DemandService demands,DemandRepository repository,CooperationService cooperations,
            TermRepository terms,ObjectProvider<ScreeningAuthority> screening,AuthorizationPolicy core,ObjectProvider<ScreeningNextActions> screeningActions) {
        this.demands=demands;this.repository=repository;this.cooperations=cooperations;this.terms=terms;this.screening=screening;this.core=core;
        this.screeningActions=screeningActions;
    }
    @Transactional
    public Advice demand(Authentication actor,String enterprise,String id,long version) {
        demands.checkWorkspaceAccess(actor,enterprise);DemandValidator.uuid(id,"demandId");DemandValidator.version(version);
        var d=repository.findForRead(id,enterprise).orElseThrow(()->new DemandFailure(404,"RESOURCE_NOT_FOUND","Không tìm thấy nhu cầu."));
        if(d.version()!=version) throw DemandDraftAccess.stale("VERSION_CONFLICT");
        if(d.deletedAt()!=null) return new Advice("java","Nhu cầu đã xóa; chưa có thao tác tiếp theo.",List.of());
        if(d.cooperationId()!=null && core.holdOrganization(actor,enterprise,Role.ENTERPRISE,"enterprise:cooperation:submit"))
            return cooperation(actor,enterprise,d.cooperationId(),false,null);
        if("DRAFT".equals(d.state()) && repository.draftEditable(id))
            return new Advice("java","Kiểm tra thông tin, danh mục và thời hạn trước khi lưu hoặc gửi hợp tác.",
                List.of(new Action("EDIT_DEMAND","Kiểm tra / bổ sung bản nháp",null,id)));
        return new Advice("java","Chưa có thao tác hợp lệ trong phạm vi hiện tại.",List.of());
    }
    @Transactional
    public Advice cooperation(Authentication actor,String organization,String id,boolean schoolSide,Long version) {
        // This owner projection checks exact organization + school delegation + term + current session.
        var detail=cooperations.reviewDetail(actor,DemandValidator.uuid(organization,"X-Organization-Id"),DemandValidator.uuid(id,"cooperationId"),schoolSide);
        var c=detail.cooperation();if(version!=null && c.version()!=DemandValidator.version(version)) throw DemandDraftAccess.stale("VERSION_CONFLICT");
        var actions=new ArrayList<Action>();String summary;
        if("SUBMITTED".equals(c.state())) {
            summary=schoolSide?"Hồ sơ đang chờ xét duyệt. Kiểm tra minh chứng trước khi quyết định.":"Đề nghị hợp tác đã được gửi và đang chờ nhà trường xét duyệt. Sau khi được phê duyệt, bạn có thể chuẩn bị tuyển chọn nếu có quyền phù hợp.";
            if(schoolSide) actions.add(new Action("REVIEW_COOPERATION","Mở hồ sơ cần xét duyệt",href(true,c),c.cooperationId()));
        } else if(Set.of("DRAFT","NEEDS_CHANGES","REJECTED").contains(c.state())) {
            summary=switch(c.state()) {
                case "NEEDS_CHANGES" -> "Nhà trường yêu cầu bổ sung. Xem phản hồi và cập nhật hồ sơ qua luồng chỉnh sửa hiện hành trước khi gửi lại.";
                case "REJECTED" -> "Hợp tác đã bị từ chối. Xem phản hồi; chỉ thực hiện thao tác tiếp theo nếu hồ sơ hiện cho phép.";
                default -> "Hồ sơ hợp tác đang soạn. Kiểm tra thông tin và thời hạn trước khi gửi bằng thao tác chuẩn.";
            };
            if(!schoolSide) actions.add(new Action("OPEN_COOPERATION",switch(c.state()) {
                case "NEEDS_CHANGES" -> "Bổ sung hồ sơ hợp tác";case "REJECTED" -> "Xem phản hồi từ chối";default -> "Hoàn thiện hồ sơ hợp tác";
            },href(false,c),c.cooperationId()));
        } else if("APPROVED".equals(c.state())) {
            summary="Hợp tác đã duyệt. Chỉ gợi ý tuyển chọn khi kỳ còn hiệu lực và có quyền quản lý hiện hành.";
            var term=terms.findById(c.termId()).orElse(null);var authority=screening.getIfAvailable();
            LocalDate today=LocalDate.now(ZoneId.of("Asia/Ho_Chi_Minh"));
            if(!schoolSide && term!=null && c.schoolOrgId().equals(term.schoolOrgId) && term.status==TermStatus.ACTIVE
                    && term.endDate!=null && !term.endDate.isBefore(today) && authority!=null
                    && authority.findMandate(actor,c.enterpriseOrgId(),c.schoolOrgId(),"SCREENING_MANAGE").isPresent()) {
                // Reuse the owner projection: never infer a plan or its MANAGE grant from the root permission.
                var owner=screeningActions.getIfAvailable();
                if(owner!=null) {
                    var advice=owner.advise(actor,c.cooperationId(),null,null);
                    for(var a:advice.actions())if(a.allowed()&&Set.of("CREATE","PLAN").contains(a.target())&&actions.size()<5) {
                        boolean plan="PLAN".equals(a.target());
                        actions.add(new Action("OPEN_SCREENING",plan?"Tiếp tục kế hoạch tuyển chọn":"Lập kế hoạch tuyển chọn",
                            "/tuyen-chon?cooperationId="+c.cooperationId()+(plan?"&planId="+DemandValidator.uuid(a.targetId(),"planId"):""),plan?a.targetId():c.cooperationId()));
                    }
                    if(advice.actions().stream().filter(a->a.allowed()&&"PLAN".equals(a.target())).count()>5)summary+=" Đang hiển thị tối đa 5 kế hoạch; mở danh sách tuyển chọn để xem thêm.";
                }
            }
        } else summary="Chưa có thao tác tiếp theo cho trạng thái hiện tại.";
        return new Advice("java",summary,List.copyOf(actions));
    }
    private static String href(boolean school,CooperationService.CooperationDto c) {
        return "/"+(school?"school":"enterprise")+"/cooperations?orgId="+(school?c.schoolOrgId():c.enterpriseOrgId())
            +"&schoolId="+c.schoolOrgId()+"&termId="+c.termId()+"&recordId="+c.cooperationId();
    }
}
