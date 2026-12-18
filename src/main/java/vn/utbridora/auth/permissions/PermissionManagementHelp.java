package vn.utbridora.auth.permissions;

import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import vn.utbridora.auth.authorization.*;
import vn.utbridora.auth.onboarding.OrganizationAuthority;
import vn.utbridora.auth.modules.internship.infrastructure.WorkspaceAuthority;
import static vn.utbridora.auth.operations.WorkflowValues.*;
import static vn.utbridora.auth.permissions.PermissionManagement.object;

/** Stable Vietnamese help for a known workflow, never a resource-existence diagnostic. */
final class PermissionManagementHelp {
    private PermissionManagementHelp() {}
    static List<Map<String,Object>> catalog(JdbcTemplate jdbc) {
        var labels=new LinkedHashMap<String,String[]>();
        add(labels,"Hồ sơ và kết nối đối tác", "partner:profile:manage|Quản lý và công bố hồ sơ đối tác", "partner:directory:read|Đọc danh bạ đối tác đầy đủ", "partner:connection:manage|Gửi và xử lý đề nghị kết nối");
        add(labels,"Danh sách và phân công nhà trường", "schoolRosterImport:manage|Nhập danh sách sinh viên", "school:delegation:manage|Phân công cán bộ theo kỳ", "school:delegation:root_issue|Ban hành phân công gốc theo kỳ", "t3:coordinator:confirm|Xác nhận điều phối doanh nghiệp", "student_profile:school:read|Đọc hồ sơ sinh viên trong phạm vi", "school:term:manage|Quản lý kỳ thực tập", "school:catalog:manage|Quản lý danh mục nhà trường");
        add(labels,"Hợp tác và tiếp nhận", "enterprise_verification:school:review|Xét duyệt doanh nghiệp tại trường", "cooperation:school:review|Xét duyệt hợp tác", "t5:proposal:manage|Xử lý đề xuất sinh viên", "opportunity:school:publish|Công bố cơ hội thực tập", "student:preference:school:review|Xét nguyện vọng sinh viên", "student:eligibility:school:approve|Duyệt điều kiện tham gia", "student_profile:share:school:manage|Quản lý chia sẻ hồ sơ sinh viên", "placement:school:write|Quản lý tiếp nhận thực tập");
        add(labels,"Ghép nối và tư vấn", "matching:run:execute|Chạy ghép nối", "matching:school:detail_read|Đọc chi tiết ghép nối", "matching:school:nominate|Đề cử sinh viên", "matching:school:advisory_read|Đọc tư vấn ghép nối", "matching:school:advisory_manage|Quản lý tư vấn ghép nối");
        add(labels,"Điều phối, HR và Mentor", "t3:workspace:read|Đọc không gian thực tập", "t3:hr:manage|Phân công nhân sự (HR)", "t3:cohorts:manage|Quản lý đợt tiếp nhận và nhóm", "t3:mentor:invite|Mời người hướng dẫn (Mentor)", "t3:mentors:manage|Quản lý phân công Mentor", "t3:grade_visibility:manage|Quản lý phạm vi HR xem điểm", "internship:enterprise:task_write|Giao nhiệm vụ thực tập", "internship:enterprise:evaluate|Đánh giá sinh viên được hướng dẫn");
        add(labels,"Kết quả và kết thúc thực tập", "t3:grades:publish|Công bố điểm thực tập", "t3:result_policy:manage|Quản lý chính sách kết quả", "t3:coordination:manage|Xử lý điều phối thực tập", "t3:enterprise_quality:school:write|Đánh giá chất lượng doanh nghiệp", "t3:cases:close|Đóng hồ sơ thực tập");
        add(labels,"Phỏng vấn và bài test", "SCREENING_MANAGE|Quản lý kế hoạch tuyển chọn", "SCREENING_DELEGATE|Phân công người thực hiện tuyển chọn", "SCREENING_TEMPLATE_MANAGE|Quản lý mẫu bài test", "SCREENING_INTERVIEW|Phỏng vấn theo kế hoạch", "SCREENING_ASSESS|Chấm bài và công bố kết quả tuyển chọn", "MANAGE|Quản lý kế hoạch tuyển chọn", "INTERVIEW|Phỏng vấn theo kế hoạch", "ASSESS|Chấm bài và công bố kết quả tuyển chọn");
        add(labels,"Dự án Freelance", "FREELANCE_PROJECT_MANAGE|Quản lý dự án Freelance", "FREELANCE_PROJECT_DELEGATE|Phân công quản lý dự án Freelance", "PROJECT_REVIEW|Xét duyệt dự án Freelance", "PROJECT_CANCELLATION_RESOLVE|Giải quyết yêu cầu hủy dự án");
        add(labels,"Thành viên và vai trò nền", "organization:members:manage|Quản lý lời mời thành viên tổ chức", "ADMIN|Quản trị hệ thống", "SCHOOL_STAFF|Thành viên nhà trường", "ENTERPRISE|Thành viên doanh nghiệp", "STUDENT|Sinh viên");
        // Only known assignment/mandate capabilities are included. Do not imply role ceiling = effective rights.
        return labels.entrySet().stream().map(e->object("code",e.getKey(),"label",e.getValue()[0],"group",e.getValue()[1],
            "description",description(e.getKey()))).toList();
    }
    private static String description(String code) {
        if(code.equals("SCREENING_ASSESS")||code.equals("ASSESS"))return "Cho phép chấm và công bố kết quả tuyển chọn trong kế hoạch được phân công; không tự cấp quyền đọc bản nháp bài làm.";
        if(code.equals("student_profile:school:read"))return "Chỉ đọc các trường dữ liệu được chọn, trong trường/kỳ và chuỗi ủy quyền còn hiệu lực.";
        if(code.equals("PROJECT_CANCELLATION_RESOLVE")||code.equals("PROJECT_REVIEW"))return "Cần đúng trường/kỳ, nguồn hợp tác hợp lệ và người xử lý độc lập, không có xung đột lợi ích.";
        if(code.contains("DELEGATE")||code.contains("delegation")||code.equals("t3:hr:manage"))return "Chỉ cấp tiếp trong trần quyền, phạm vi và thời hạn của nguồn hiện hành; không cấp cho chính mình.";
        if(code.equals("t3:grade_visibility:manage"))return "Phân công HR giới hạn nhóm/hồ sơ chỉ phục vụ phạm vi điểm; không mở quyền quản lý HR toàn kỳ.";
        if(code.equals("SCREENING_INTERVIEW"))return "Trong ủy nhiệm đây là trần được phân công; người thực hiện vẫn cần phân công phỏng vấn theo kế hoạch.";
        if(Set.of("ADMIN","SCHOOL_STAFF","ENTERPRISE","STUDENT").contains(code))return "Vai trò nền; không thay thế quyền theo tổ chức, kỳ, kế hoạch hoặc dự án.";
        return "Chỉ có hiệu lực khi nguồn cấp, tài khoản, tổ chức, thời hạn và điều kiện nghiệp vụ tương ứng còn hợp lệ.";
    }
    private static void add(Map<String,String[]> labels,String group,String... items){for(String item:items){var pair=item.split("\\|",2);labels.put(pair[0],new String[]{pair[1],group});}}
    static List<Map<String,Object>> routes(Authentication auth,JdbcTemplate jdbc,AuthorizationPolicy core,OrganizationAuthority orgs,SchoolDelegationAccess schools,WorkspaceAuthority workspace) {
        var out=new ArrayList<Map<String,Object>>();
        if(core.hasGlobal(auth,"organization:admin:review"))out.add(route("approval","Duyệt tổ chức và cấp quyền ban đầu","Chọn gói nhiệm vụ cho đại diện; quyền nhạy cảm cần Admin độc lập xác nhận.","/admin/organization-applications","Tổ chức"));
        if(core.hasGlobal(auth,"organization:sensitive:confirm")||core.hasGlobal(auth,"organization:sensitive:propose"))out.add(route("sensitive","Đề nghị điều chỉnh quyền đại diện","Bổ sung hoặc giảm trần quyền, thu hồi ủy nhiệm qua quy trình hai Admin.","/admin/sensitive-decisions","Tổ chức"));
        if(core.hasGlobal(auth,"membership:admin:write"))out.add(route("roles","Vai trò nền của tài khoản","Quản lý vai trò nền theo đúng ranh giới tổ chức; không thay thế phân công nghiệp vụ.","/admin/users","Quản trị"));
        for(String org:orgs.effectivePrimaryOrganizations(auth)) {
            String name=jdbc.queryForObject("SELECT name FROM organizations WHERE id=?",String.class,org);
            out.add(route("members-"+org,"Thành viên · "+name,"Mời thành viên vào đúng tổ chức. Thành viên tự chấp thuận, chưa tự có phân công nghiệp vụ.","/organizations/"+org+"/members","Tổ chức"));
            if(orgs.findMandate(auth,org,"school:delegation:root_issue").isPresent())out.add(route("root-"+org,"Phân công gốc · "+name,"Chọn kỳ, cán bộ, nhóm nhiệm vụ, thời hạn và trường dữ liệu được phép đọc.","/school/setup","Nhà trường"));
            var mandate=orgs.findMandate(auth,org,"SCREENING_DELEGATE").orElse(null);
            if(mandate!=null&&hasCeiling(mandate,"SCREENING_MANAGE"))out.add(route("screening-"+org,"Phân công phỏng vấn và bài test · "+name,"Chọn kế hoạch hợp tác hợp lệ rồi phân công quản lý, phỏng vấn, chấm bài riêng.","/tuyen-chon","Tuyển chọn"));
            mandate=orgs.findMandate(auth,org,"FREELANCE_PROJECT_DELEGATE").orElse(null);
            if(mandate!=null&&hasCeiling(mandate,"FREELANCE_PROJECT_MANAGE"))out.add(route("freelance-"+org,"Phân công quản lý dự án · "+name,"Mở dự án rồi chọn người quản lý; người được phân công không tự cấp lại.","/freelance","Freelance"));
        }
        if(!schools.currentScopes(auth,"school:delegation:manage").isEmpty())out.add(route("school","Phân công cán bộ theo kỳ","Chỉ cấp phần quyền nằm trong một nguồn phân công hiện hành của bạn.","/workspace/delegations","Nhà trường"));
        if(!schools.confirmationScopes(auth).isEmpty()||workspace.assignments(auth).stream().anyMatch(a->Set.of("COORDINATOR","HR").contains(a.kind())&&a.scope().groupId()==null&&a.scope().caseId()==null))out.add(route("assignment","Điều phối, HR và Mentor","Chọn đúng trường–doanh nghiệp–kỳ để phân công hoặc thu hồi. Mentor phải chấp thuận lời mời.","/workspace/assignments","Thực tập"));
        if(workspace.assignments(auth).stream().anyMatch(a->a.kind().equals("HR")&&a.scope().groupId()==null&&a.scope().caseId()==null))out.add(route("mentor","Lời mời Mentor đã gửi","Theo dõi lời mời, người nhận, nhóm, chấp thuận và thu hồi.","/enterprise/mentor-invitations","Thực tập"));
        return out;
    }
    private static boolean hasCeiling(Map<String,Object> mandate,String code){return Arrays.asList(JSON.readValue(mandate.get("permission_ceiling_json").toString(),String[].class)).contains(code);}
    private static Map<String,Object> route(String id,String title,String description,String path,String category){return object("id",id,"title",title,"description",description,"path",path,"category",category);}
    private static Map<String,Object> step(String title,String description,String path){return object("title",title,"description",description,"path",path);}
    static Map<String,Object> help(String area) {
        if(!Set.of("general","organization","school","internship","screening","freelance","admin").contains(area))throw failure(400,"SCHEMA_VALIDATION");
        var steps=new ArrayList<Map<String,Object>>();
        steps.add(step("Kiểm tra tài khoản và phạm vi đang chọn","Xem quyền tôi được giao: đúng email, tổ chức, kỳ, nhóm; kiểm tra thời hạn và nguồn cấp. Đổi tài khoản hoặc chọn phạm vi không tự tạo thêm quyền.","/workspace/permissions"));
        switch(area) {
            case "organization" -> {steps.add(step("Đại diện chính và quyền đối tác","Nếu chỉ mới xác thực email, hãy hoàn thiện hồ sơ. Admin xét duyệt tổ chức và cấp ủy nhiệm; đọc khám phá không tự cấp quyền gửi kết nối.","/onboarding"));steps.add(step("Bổ sung hoặc thu hồi quyền đại diện","Admin có thẩm quyền mở vòng đời tổ chức, đề nghị điều chỉnh; Admin khác độc lập xác nhận.","/admin/organizations"));}
            case "school" -> {steps.add(step("Đại diện muốn trực tiếp xét duyệt hoặc nhập danh sách","Admin mở hồ sơ tổ chức → Quyền đại diện → Điều chỉnh quyền trực tiếp / giao tiếp, chọn đúng nhiệm vụ ở phần Trực tiếp thực hiện và phạm vi kỳ, rồi một Admin khác xác nhận. Đại diện không tự cấp quyền cho chính mình. Quyền đã giao cho cán bộ không bị mất khi bổ sung quyền trực tiếp.","/admin/organization-applications"));steps.add(step("Thiếu phân công cán bộ theo kỳ","Đại diện chính mở Thiết lập kỳ để cấp phân công gốc. Cán bộ có quyền phân công cấp tiếp trong trần được giao; quyền đọc hồ sơ còn cần trường dữ liệu.","/school/setup"));steps.add(step("Cấp bổ sung hoặc điều chỉnh quyền cán bộ","Người đã cấp và còn quyền quản lý chọn đúng trường/kỳ, tìm tên hoặc email rồi điều chỉnh. Nếu thiếu trần quyền, đề nghị cấp trên xử lý nguồn gốc.","/workspace/delegations"));}
            case "internship" -> {steps.add(step("Điều phối → HR → Mentor","Cán bộ trường xác nhận Điều phối; Điều phối phân công HR; HR mời Mentor theo nhóm và Mentor tự chấp thuận. Đại diện doanh nghiệp không tự bỏ qua xác nhận của trường.","/workspace/assignments"));steps.add(step("Mentor chưa nhận được phân công","HR kiểm tra trạng thái lời mời và nhóm. Muốn gia hạn hoặc đổi nhóm cần lời mời và chấp thuận mới.","/enterprise/mentor-invitations"));}
            case "screening" -> {steps.add(step("Thiếu quyền gốc tuyển chọn","Admin chọn riêng quyền trực tiếp quản lý và trần được giao tiếp cho đại diện doanh nghiệp qua ủy nhiệm. Có hợp tác được duyệt, kỳ hoạt động rồi mới chọn kế hoạch.","/admin/organizations"));steps.add(step("Thiếu quyền phỏng vấn hoặc chấm bài","Người có quyền phân công tuyển chọn mở kế hoạch, chọn đúng người và tích nhiệm vụ Quản lý, Phỏng vấn, Chấm/công bố kết quả. Chức danh HR/Mentor không tự cấp các quyền này.","/tuyen-chon"));}
            case "freelance" -> {steps.add(step("Thiếu quyền quản lý dự án","Admin chọn riêng quyền trực tiếp quản lý và quyền được phân công dự án cho đại diện. Đại diện mở dự án và phân công người quản lý trong đúng nguồn hợp tác.","/freelance"));steps.add(step("Thiếu người duyệt độc lập phía trường","Đại diện/cán bộ có quyền phân công cấp Xét duyệt dự án hoặc Giải quyết hủy theo đúng nhiệm vụ; người có xung đột lợi ích không được xét duyệt.","/workspace/delegations"));}
            case "admin" -> {steps.add(step("Vai trò nền và quyền nhạy cảm","Admin quản lý vai trò nền tại chi tiết tài khoản. Tổ chức đã quản lý phải đi luồng thành viên/ủy nhiệm; không cấp role để lách nguồn nghiệp vụ.","/admin/users"));steps.add(step("Cần Admin thứ hai","Đề nghị nhạy cảm phải do một Admin khác độc lập xác nhận; người đề nghị không tự xác nhận và người có lợi ích không được xử lý.","/admin/sensitive-decisions"));}
            default -> steps.add(step("Tìm đúng người cấp","Mở chi tiết phân công để biết người cấp và nguồn. Trong mục Cấp quyền chỉ hiện các nơi bạn hiện được quản lý; nếu không có, gửi thông tin phạm vi và nhiệm vụ cần làm cho người cấp.","/workspace/permissions"));
        }
        return object("title","Hướng dẫn khi chưa thao tác được","steps",steps,"notes",List.of(
            "Thiếu quyền, nguồn hết hạn, tổ chức bị hạn chế và điều kiện nghiệp vụ chưa đạt là các nguyên nhân khác nhau. Hướng dẫn này không kết luận tài nguyên bị ẩn có tồn tại.",
            "Sau khi cấp hoặc thu hồi, người bị ảnh hưởng có thể cần đăng nhập lại để nhận phiên làm việc mới. Không tự cấp mọi quyền để thử.",
            "Quyền vận hành đặc biệt như can thiệp khẩn cấp, chiến dịch công bố hoặc biên tập taxonomy vẫn cần quyết định riêng; Admin không mặc nhiên được dùng thay quyền nghiệp vụ."));
    }
}
