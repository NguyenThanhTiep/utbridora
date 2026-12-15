# Quản lý quyền và phân công — delta 1.0.0

Trạng thái: đặc tả triển khai để review; chưa xác nhận QA người dùng hoặc deploy. Delta cộng thêm trên main `28ad7ea`; các contract niêm phong trước đây giữ nguyên. Không thêm role nền, không tự cấp/sửa hàng loạt quyền cũ, không thay dữ liệu thực tập.

## 1. Cấp quyền ban đầu

Xác thực email chỉ tạo tài khoản ACTIVE và proof email hiện hành. Admin độc lập xét duyệt tổ chức mới tiếp tục cấp membership và mandate trong cùng giao dịch. `MandatePlan.enterprisePermissionCeiling` là trường tùy chọn, mặc định rỗng, chỉ dành ENTERPRISE. Có bảy mã hiện hữu: SCREENING_MANAGE, SCREENING_DELEGATE, SCREENING_TEMPLATE_MANAGE, SCREENING_INTERVIEW, SCREENING_ASSESS, FREELANCE_PROJECT_MANAGE, FREELANCE_PROJECT_DELEGATE. Không nhập quyền trường hoặc Admin vào trường này.

`partnerPermissionCeiling` tiếp tục có đúng ba quyền đối tác. Form nhà trường hỗ trợ 25 quyền học vụ, gồm phần kết quả, đóng hồ sơ, tư vấn và xét duyệt dự án. Chúng là trần được phân công theo trường/kỳ; mandate không tự cho đại diện đọc hồ sơ sinh viên. Field mask phải đi cùng student_profile:school:read. Người đại diện không tự cấp phân công gốc cho chính mình.

## 2. Điều chỉnh trần mandate

Giữ nguyên ADD_MANDATE_PERMISSIONS để tương thích. Thêm AMEND_MANDATE_PERMISSIONS vào POST `/api/v1/admin/sensitive-decisions`, dùng payload `{expectedVersion,permissionCodes,profileReadFields,decisionRef}`. Đây là **toàn bộ tập quyền/field mask sau điều chỉnh**, không phải phần chênh lệch. Tập rỗng được phép để thu hẹp; không đổi người nhận, tổ chức, nguồn hồ sơ hoặc thời hạn. Quyền trường/enterprise nằm đúng catalog của loại mandate; quyền mới không được lấy từ role Admin. Mã cũ ngoài nhóm UI chuẩn chỉ được giữ lại hoặc bỏ khi vẫn thuộc role catalogue hiện hành.

Admin lập đề nghị cần organization:sensitive:propose và quyền quản lý mandate tương ứng. Admin khác cần organization:sensitive:confirm và cùng quyền quản lý; cả hai không có lợi ích trong tổ chức. Người lập không tự xác nhận; nguồn quyền của người lập được kiểm lại khi xác nhận. Snapshot bind nội dung đề nghị, mandate/version, org/version, trạng thái thành viên, minh chứng và thời hạn. Căn cứ đổi thì STALE, không áp quyết định một phần. Quá hạn không áp. Idempotency replay không bỏ qua kiểm quyền hiện hành.

Áp dụng trong cùng TX: CAS mandate → thay JSON tập quyền/field → tăng version → audit ORG_MANDATE_PERMISSIONS_AMENDED → thu hồi phiên người bị ảnh hưởng. Chuỗi cấp dưới luôn kiểm trần hiện hành; thu hẹp nguồn không mở quyền từ nguồn khác, không xóa lịch sử hoặc tự khôi phục phân công đã thu hồi. Thay đổi chỉ thêm/giảm authority; không publish hồ sơ, điểm hoặc thay trạng thái nghiệp vụ. V64 chỉ thêm action vào CHECK constraint, không UPDATE/seed bản ghi có sẵn.

## 3. Điểm quản lý tập trung

Bốn GET mới: `/api/v1/permission-management/overview`, `/grants`, `/history`, `/help`. Chỉ session hiện hành hợp lệ; không bearer token. Response `private, no-store`, Vary Cookie. Route không nhận danh tính người cần xem do client chỉ định.

`received` chỉ chứa nguồn quyền của chính người xem, gồm vai trò nền, mandate, phân công trường, điều phối/HR/Mentor, tuyển chọn và dự án. `issued` chỉ chứa nguồn người xem còn được quản lý: grantor hiện hành, đúng tổ chức/kỳ/cha hoặc Admin có quyền quản lý mandate và độc lập. Quyền đã cấp và quyền thực thi hiện hành là hai danh sách khác nhau; mandate được giải thích là trần, không phải toàn bộ quyền đang thực thi. Phải hiển thị phạm vi, người nhận/người cấp, nguồn, thời hạn, quyền/field mask và trạng thái hiện hành tương ứng.

Lọc quyền truy cập trước count/page; không trả tổng nguồn ẩn. Search tối đa150 code point; page≥0, size1–100. Lịch sử chỉ event được phép của nguồn chính người xem hoặc nguồn đang quản lý; không trả raw audit metadata, IP, thông tin sinh viên, chứng cứ, token hay nội dung email. `/help` là hướng dẫn nghiệp vụ công khai cho người đã đăng nhập, không phải oracle kết luận tài nguyên ẩn tồn tại.

Mutation descriptor chỉ là metadata điều hướng/form. Nó không phải capability token; mọi lệnh vẫn đi endpoint native và kiểm quyền, nguồn cha, CAS, phạm vi, field mask, thời hạn, trạng thái tại thời điểm ghi.

## 4. Bốn PUT chỉnh phân công

| Route | Thay đổi được phép | Nguồn kiểm quyền |
| --- | --- | --- |
| `/api/v1/school/delegations/{id}` | Thay toàn bộ permissionCodes, profileReadFields và thời hạn; bắt buộc giữ ít nhất một quyền | Đúng grantor; đúng parent còn school:delegation:manage hoặc đúng mandate root; không vượt trần/field/time, cuối kỳ |
| `/api/v1/t3/context-assignments/{id}` | Chỉ thời hạn, căn cứ/lý do | Đúng grantor và đúng nguồn trường/Coordinator/HR đã lưu; không đổi người, loại, tổ chức, nhóm/hồ sơ |
| `/api/v1/screening/assignments/{id}` | Thay toàn bộ MANAGE/INTERVIEW/ASSESS và thời hạn | Đúng grantor/root mandate SCREENING_DELEGATE còn hiệu lực, từng khả năng nằm trong trần, không quá closesAt |
| `/api/v1/freelance/assignments/{id}` | Chỉ thời hạn, căn cứ/lý do | Đúng grantor/root mandate, dự án/hợp tác/kỳ hợp lệ, đủ MANAGE và DELEGATE |

Mentor tự chấp thuận lời mời. Chỉnh trực tiếp chỉ được thu hẹp thời hạn đã chấp thuận; đổi nhóm/gia hạn cần lời mời và chấp thuận mới. Phân công HR giới hạn nhóm/hồ sơ về điểm không trở thành HR toàn kỳ.

Cả bốn PUT cần Idempotency-Key, CSRF hiện hành, expectedVersion, reasonCode và decisionRef. Thu hồi dùng endpoint native đã có; tuyển chọn/Freelance cần cả reasonCode và decisionRef, trường/Context giữ đúng DTO thu hồi riêng. Không gửi field mới không thuộc schema. Thu hồi/lệnh sửa làm mới phiên người nhận và chuỗi phụ thuộc; audit CAPABILITY_AMENDED lưu trước/sau quyền/field/thời hạn, không lưu nội dung riêng tư của sinh viên.

## 5. Lỗi và nghiệm thu

GET native `/api/v1/freelance/projects/{id}/assignments` bổ sung `memberSearch` (tên hoặc email, tối đa150 code point) và `memberPage` (0–10000). Giữ kiểm quyền quản lý dự án, mandate DELEGATE và nguồn hợp tác hiện hành trước khi tìm thành viên. Chỉ đếm/phân trang tài khoản ACTIVE, membership ENTERPRISE active trong đúng doanh nghiệp VERIFIED và loại chính người cấp. Mỗi trang100 người; response giữ members/content cũ, cộng memberPage/memberSize/memberTotal/memberTotalPages. Không truyền query vẫn lấy100 người đầu như cũ. Không tìm người xuyên tổ chức hoặc nới quyền cấp.

401 khi phiên không còn hợp lệ; 400 sai schema/query; 403/404 theo guard native và phạm vi ẩn; 409 CAS/stale/idempotency/state; 422 vượt trần hoặc điều kiện nghiệp vụ; 503 nguồn bắt buộc không kiểm được. Không diễn giải 403/404 thành “chắc chắn chỉ thiếu role”. Không có tự cấp tất cả quyền hoặc fallback SQL.

Kiểm bắt buộc: role/cross-org/cross-term/self-grant; nguồn cha khác hoặc bị giảm/thu hồi; field mask vượt trần; hai Admin độc lập/mất quyền/stale/expiry/replay; lịch sử đúng event native; mutation payload đủ căn cứ; nâng V63→V64 bảo toàn dữ liệu/checksum/history, chạy migration lại0. UI desktop phải chọn nhóm hoặc từng quyền bằng tiếng Việt, hiển thị diff và xác nhận trước thao tác; không tự tick toàn bộ. Các receipt kiểm thử thực tế ghi riêng, không suy từ contract thành QA PASS.
