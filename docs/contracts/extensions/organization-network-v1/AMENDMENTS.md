# Các thay đổi so với contract nền

Phiên bản1.0 ngày29/11/2026. Các thay đổi dưới đây áp dụng cho implementation mới theo SRS mạng lưới đã chốt. File nguồn cũ và snapshot đã gắn với dữ liệu lịch sử giữ nguyên. Căn cứ từng file/hash ở [SOURCES](SOURCES.json).

| Mã | Quy tắc cũ hoặc khoảng trống | Quy tắc hiệu lực mới | Tương thích và chủ trì |
| --- | --- | --- | --- |
| AMD-01 | Policy ORG-DEMO-1/ORG-OPERATIONAL-1 đặt automaticLegalLookup=false; schema chỉ nhận hai ID | Thêm ORG-DEMO-2/ORG-OPERATIONAL-2 có lookup hỗ trợ, giữ checklist người duyệt. DRAFT chọn policy mới trước submit; snapshot cũ giữ policy cũ | T1; mở enum schema hiệu lực, không UPDATE rules của policy1; hoạt động vận hành không nhận mock như bằng chứng thật |
| AMD-02 | Lookup/job T5 cần quyền doanh nghiệp hoặc reviewer trường; job FK enterprise_verifications | Application owner/reviewer dùng context APPLICATION có FK riêng, không cần role doanh nghiệp; T5 vẫn scope cặp trường–doanh nghiệp | T1 orchestration/T5 adapter; không mở quyền public cho tax-lookup, không tái sử dụng arbitrary ID vào FK T5 |
| AMD-03 | TaxVerificationConfiguration chọn Mock khi mode live thiếu config | LIVE thiếu config/provider lỗi→UNAVAILABLE đúng nguồn; MOCK chỉ explicit mode; không bypass bằng cache khác mode/provider | T5; sửa cả wiring, cache key, unit expectation và cách hiển thị, không gọi provider thật để kiểm tài liệu |
| AMD-04 | verification_tax_checks unique một row/lần gửi, recheck có thể ghi lại result_json | Context bất biến, generation mới cho mỗi recheck, attempts/results append; current result theo context+generation | T5/T1; giữ endpoint DTO cũ qua projection adapter. Archive result_json cũ một lần với provenance thực có/LEGACY_UNKNOWN, không dựng lịch sử không tồn tại |
| AMD-05 | Vòng đời v1 cho phép reviewer tự quyết định nhạy cảm; suspend/revoke là direct effect | Maker đề xuất typed plan, checker độc lập xác nhận và apply nguyên tử. Direct route nhạy cảm cần matching receipt. Emergency deny-only có rà24h và lift hai người | T1; approvalId optional để parse request cũ, thiếu proof trả409, không cấp quyền cũ âm thầm. Mọi service/internal port đều chặn bypass |
| AMD-06 | Chưa có profile/directory/connection/ReviewCase contract | Thêm operations, capabilities, current publication, unique pair, shared quota, projections, concern entries và emergency guards | T5/T1; profile cũ không tự công bố; không tự tạo kết nối cho quan hệ T5 cũ; bước DRAFT private của ReviewCase chỉ tạo upload root trước SUBMITTED |
| AMD-07 | CP-WS2 đã quy định URL hoặc file nhưng runtime chỉ URL | Cùng endpoint/DTO, hoàn thiện requireAndBindAll và append/read ordered refs ở bảng đã có, giữ v1/v2 và current read policy | T3/T1/FE; không đổi FR-15, không tạo bảng submission thứ hai, không sửa V29/V45 hoặc checksum đã chạy |

CSRF được hiệu chỉnh ở OpenAPI hiệu lực: browser lấy headerName/token từ auth/csrf. Source HttpSessionCsrfTokenRepository hiện dùng mặc định X-CSRF-TOKEN; literal X-XSRF-TOKEN của bản đặc tả vòng đời không được hardcode vào client mới. Session cookie SESSION và cơ chế xác thực hiện có giữ nguyên.

Không đổi model/renderer/policy matching AI, canonical nomination, consent/share, T5 approval semantics hoặc privacy release. Mọi capability thêm trong bundle là SPECIFIED, phải được migration/catalog/guard và kiểm hồi quy thực hiện trước khi bật UI.
