package vn.utbridora.auth.partner;

import java.util.*;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.stereotype.Component;
import vn.utbridora.auth.onboarding.OrganizationReview;
import vn.utbridora.auth.onboarding.OrganizationGovernance;
import vn.utbridora.auth.operations.OperationFailure;
import vn.utbridora.auth.security.AppPrincipal;
import static vn.utbridora.auth.partner.AssistantController.*;

/** Reuses queue projections, including independence, assignment and underlying permission filters. */
@Component
public class AssistantAdminStats {
    private final OrganizationReview applications;private final OrganizationGovernance decisions;private final NetworkReviewCases cases;
    public AssistantAdminStats(OrganizationReview applications,OrganizationGovernance decisions,NetworkReviewCases cases){this.applications=applications;this.decisions=decisions;this.cases=cases;}
    Answer answer(AppPrincipal principal) {
        var auth=UsernamePasswordAuthenticationToken.authenticated(principal,null,principal.getAuthorities());
        List<String> lines=new ArrayList<>();boolean complete=true;Long evaluated=null,total=null;
        try{lines.add("• Hồ sơ tổ chức chờ duyệt trong hàng đợi bạn được đọc: "+total(applications.list(auth,"SUBMITTED",0,1)));}catch(OperationFailure denied){if(!denied(denied))throw denied;complete=false;}
        try {
            long proposed=0,read=0,expected=-1;
            for(int page=0;page<10;page++) {
                var result=decisions.list(auth,page,100);long count=total(result);if(expected<0)expected=count;else if(expected!=count)complete=false;
                if(!(result.get("content") instanceof List<?> rows)||!(result.get("page") instanceof Number p)||p.intValue()!=page)throw new IllegalStateException("Invalid scoped page");
                for(var row:rows){if(!(row instanceof Map<?,?> item)||!(item.get("state") instanceof String state))throw new IllegalStateException("Invalid scoped decision");if(state.equals("PROPOSED"))proposed++;read++;}
                if(rows.size()<100||read>=count)break;
            }
            evaluated=read;total=expected;if(read!=expected)complete=false;
            lines.add("• Quyết định nhạy cảm đang đề xuất trong "+read+" bản ghi đã đọc: "+proposed);
        }catch(OperationFailure denied){if(!denied(denied))throw denied;complete=false;}
        try{long open=total(cases.list(auth,true,"SUBMITTED",0,1))+total(cases.list(auth,true,"UNDER_REVIEW",0,1));lines.add("• Hồ sơ rà soát đang mở trong hàng đợi bạn được đọc: "+open);}catch(OperationFailure denied){if(!denied(denied))throw denied;complete=false;}
        String notice=complete?"Đã tổng hợp các hàng đợi được phép đọc.":"Dữ liệu chưa đầy đủ: thiếu quyền ở một hàng đợi hoặc chỉ đọc được một phần.";
        return new Answer(notice+"\n"+String.join("\n",lines),"local-db","LIVE_STATS_ADMIN",1,List.of(new Action("Xét duyệt tổ chức","route","/admin/organization-applications")),List.of(),List.of(),new StatsCoverage(complete,evaluated,total,"hàng đợi quản trị theo quyền hiện hành",notice));
    }
    private static boolean denied(OperationFailure failure){return failure.status==403||failure.status==404;}
    private static long total(Map<String,Object> page){if(!(page.get("totalElements") instanceof Number n)||n.longValue()<0)throw new IllegalStateException("Unknown scoped total");return n.longValue();}
}
