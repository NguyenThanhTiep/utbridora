# G0.3 — Role Permission Matrix

Ngày khảo sát: 22/12/2026. Hiện trạng và giới hạn dựa trên [Evidence Register](01_SOURCE_AND_EVIDENCE_REGISTER.md); mọi đề xuất là **DESIGN_V1 / NEEDS_CONFIRMATION**, chưa là SRS, code hoặc phạm vi được duyệt. Trạng thái runtime không được suy từ sự tồn tại source.

## Role code thực tế

EVD-064 xác nhận enum tài khoản chỉ có STUDENT, ENTERPRISE, SCHOOL_STAFF, ADMIN. EVD-084:92–123 /087 xác nhận context assignment COORDINATOR, HR, MENTOR; không phải ba global role mới. EVD-063:43–75 yêu cầu organization membership/VERIFIED/permission; EVD-087 yêu cầu thời hạn/cha/cấp quyền/lời mời. Không cộng role name để cấp toàn quyền.

| Actor / code | Tenant/phạm vi | Xem / tạo / sửa | Xác nhận / duyệt | File | Kích hoạt / kết thúc | Evidence |
|---|---|---|---|---|---|---|
| Sinh viên STUDENT | user self + trường/term/case/placement | Task/report của mình; tạo/sửa report DRAFT | Tự nộp; không tự ACCEPT | Owner + binding, CLEAN khi submit | Active placement, approved/start time; hết quyền khi hủy/hết scope | EVD-004,011,014 |
| Đại diện DN ENTERPRISE | tổ chức đã xác minh | Giới hạn permission; role không đủ nhận xét | Nghiệp vụ cooperation/demand theo quyền | Chỉ chia sẻ hoặc scope cho phép | Membership/security version/tổ chức; revoke chặn | EVD-063,072–074 |
| HR (ENTERPRISE + HR context) | school/enterprise/term, có thể scoped | Đợt/nhóm/phân công theo parent | Quản lý Mentor khi có t3:mentors:manage; không tự nhận xét như Mentor | Không mặc định xem mọi file | Parent COORDINATOR còn hiệu lực, assignment valid | EVD-087,105 |
| Mentor (ENTERPRISE + MENTOR context) | nhóm/case đang được giao | Task và bài nộp hiện hành; report thuộc case | Permission thực tế internship:enterprise:task_write + current Mentor; ACCEPT/REQUEST_REVISION hoặc report review | Current file guard; draft orphan không tự xem | Accepted invitation + HR parent + valid scope; revoke/hết hạn ngừng | EVD-026,029,087,014 |
| Cán bộ trường SCHOOL_STAFF | school/term được giao | Hồ sơ/đợt/kết quả theo delegation | COORDINATOR là phân công; không suy mọi staff đều duyệt | School sharing/current permission | Delegation/time/verified organization | EVD-066,087,105 |
| Giảng viên | Chưa thấy global code riêng | UNKNOWN mapping; đề xuất reader trường theo assignment | Không tự suy quyền Mentor từ tên giảng viên | Cần chính sách chia sẻ | NEEDS_CONFIRMATION ở DEC-003 | EVD-064,066,087 |
| Admin ADMIN | Global permission catalog | Quản trị theo hasGlobal, không là sinh viên/mentor tự động | Quyền quản trị khác quyền xác nhận học tập | Không đề xuất quyền đọc mặc định toàn bộ evidence | Global membership active; không bypass scoped business guard | EVD-062,063 |


## Matrix DataFlow đề xuất v1.1

| DF role | Cấp quyền / mapping | Read/create/edit | Confirm/export/revoke | Phạm vi |
|---|---|---|---|---|
| DF_STUDENT | Operator tạo tài khoản synthetic, cấp tenant/case/connection và candidate sourceAccountId | Chỉ batch/record/link trong case được cấp; chỉ accept hoặc từ chối mapping đã được cấp | Tự confirm snapshot, export khi quyền hiện hành hợp lệ | P0; không tự claim caseId/sourceAccountId trong payload |
| DF_OPERATOR | Người vận hành demo được người dùng chỉ định; quyền quản trị tách quyền nội dung | Provision account/grant/mapping, xem metadata lỗi có scope, NiFi UI và receipt; không sửa nguồn/confirmed history | Revoke DF, retry/reprocess có audit; **không confirm thay SV** | P0; không custom ops console |
| DF_SERVICE | Machine identity NiFi được provision riêng, allowlist tenant/connection, rotate/revoke được | API-109 ingest/receipt; không session/cookie SV; giới hạn request size | Không confirm, export hoặc sửa report; expiry/revoke từ DF | P0, trong gói atomic ingest 12 h |
| DF_REVIEWER | Chưa có grant live từ UTB hoặc sharing contract DF | Không thêm frontend reviewer P0 | Mentor review chính thức trong UTB | P2 |
| DN/giảng viên | Không tạo portal/account domain mới | UTB giữ guard của mình | Không ánh xạ global role thành quyền toàn bộ nguồn | OUT_OF_SCOPE P0 |

## Current scope DataFlow khác current scope UTB

P0 chỉ dùng tài khoản, tenant/case và mapping **synthetic được cấp rõ**. Mapping tuple tenant+connection+sourceAccountId→student+case do operator đề xuất trong grant; SV chỉ xác nhận trong tập đó. Không copy credential/membership DB AI hoặc lấy tên/email làm bằng chứng sở hữu. Operator cung cấp provenance “FIXTURE_ASSIGNED”, không tuyên bố quyền tài khoản nguồn thật đã được provider xác minh.

Mọi read/preview/confirm/export kiểm DF account/grant/authEpoch hiện hành. Thay mapping, link decision, coverage plan, selected source/processing versions hoặc rule version làm preview cũ STALE; confirm bị 409 tới khi xem lại. Revoke DF chặn truy cập và export ngay ở request tiếp theo, kể cả snapshot đã confirm; lịch sử xác nhận giữ nguyên, availability/quyền đọc thay đổi riêng. Cache không bypass recheck. Snapshot cũ không tự chuyển chủ khi reassign case.

Không có adapter live P0: revoke ở UTB **không tự truyền tức thì** sang DF. TC-011 kiểm revoke DF; kiểm revoke UTB nằm biến thể P2 sau API-106/grant. Access file UTB do UTB kiểm độc lập, PDF đã tải ra máy không thể thu hồi bằng revoke DF ([Retention](09_NIFI_FEASIBILITY_AND_PIPELINES.md)). Cần DEC-007/014/015/020; chưa có runtime mới.

Confirm cũng kiểm dataSelectionVersion (tập ứng viên thay sau preview). Export snapshot cũ vẫn được khi chỉ nguồn/rule mới đến và current DF permission/binding còn hợp lệ; dùng frozen values kèm notice. Thay grant/mapping/link ownership chặn xuất để rà lại. Không cập nhật ngược snapshot đã confirm.
