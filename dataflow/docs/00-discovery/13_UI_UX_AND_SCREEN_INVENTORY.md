# G0.3 — UI/UX and Screen Inventory

Ngày khảo sát: 22/12/2026. Hiện trạng và giới hạn dựa trên [Evidence Register](01_SOURCE_AND_EVIDENCE_REGISTER.md); mọi đề xuất là **DESIGN_V1 / NEEDS_CONFIRMATION**, chưa là SRS, code hoặc phạm vi được duyệt. Trạng thái runtime không được suy từ sự tồn tại source.

## Giao diện hiện có đã đọc

EVD-088:3–31 có brand #087f8c, brand-dark #056670, surface trắng, ink #183243, canvas #f4f7f9; font Inter/Segoe UI/system fallback, base16px và font-size token12–18px; radius16px. EVD-081 dùng custom route theo scope; EVD-082 HTTP/error/session pause; EVD-017 preview, EVD-008 report fields/history/evidence, EVD-018 task drawer, EVD-024 badge/disclosure/count, EVD-025 scoped state. Đây là review source, chưa screenshot/runtime portal.

Sidebar/header/layout route tồn tại qua EVD-081 và CSS chung; chưa đọc hết CSS/navigation permission composition nên không khẳng định mọi menu theo role đã chuẩn. Data table/filter/modal/drawer/empty/loading/error có pattern trong report/preview hiện hữu. Dashboard đọc được qua placements summary nhưng không đề xuất biểu đồ trang trí. Notification hiện hữu EVD-078/106 giữ cho nghiệp vụ UTB, DF dùng status/error inline.


## Screen inventory v1.1 — 6 khu vực được mô tả, 3 P0

| ID | Name | Role | Mục đích | Dữ liệu | Hành động | Điều hướng | Empty/loading/error | API | Existing equivalent | Priority | Mode/MVP |
|---|---|---|---|---|---|---|---|---|---|---|---|
| SCR-001 | Nhập dữ liệu | DF_STUDENT | Nhập hai nguồn fixture theo template | connection/schema/coverage/batch | Upload CSV/JSON; preview; sửa file ngoài rồi re-import | SCR-002 | Chưa nguồn→mẫu; uploading; whole-file error giữ input | API-101 | UTB roster import khác domain, EVD-032 | P0 | OFFLINE_FILE; Có |
| SCR-002 | Lỗi và lineage | DF_STUDENT / scoped operator | Xem row/field lỗi và raw locator | receipt/input/new/duplicate/rejected; conflict flags; availability | Filter lỗi cơ bản, drawer raw locator+detail, receipt read | SCR-003 | Empty có lý do; processing; MISSING_CONTENT; không mất bộ lọc | API-102 | Report evidence chỉ một phần, EVD-008/014 | P0 | LOCAL_APP; Có |
| SCR-003 | Đối soát / confirm / export | DF_STUDENT | Một work nhiều evidence và snapshot tuần | assigned mapping, selected results, coverage/version vector | Accept assigned mapping; manual link/unlink; confirm; PDF+JSON | Người dùng tự mở report UTB | Unmapped/conflict block; pending; 409 refresh giữ lựa chọn để rà lại | API-103/104 | AiDraftPreview pattern, không workflow report mới | P0 | LOCAL_APP; Có |
| SCR-004 | Runs / lỗi / retry-replay | DF_OPERATOR; không dùng screen này ở P0 | Quan sát pipeline, phục hồi theo quyền | queue/run/error/receipt/storage availability | Run/retry/replay có lý do; không sửa confirmed history | →SCR-002 batch bị lỗi | Chưa run; running; exhausted/MISSING_CONTENT | API-105 | UTB NotificationCenter không phải pipeline console | P2 | DEFERRED; Không |
| SCR-005 | Evidence pane trong UTB | SV/current Mentor/reader trường | Giảm login/handoff của kiến trúc D | confirmed refs + lineage đã chia sẻ | SV chọn dữ liệu vào preview, Mentor xem evidence | Portal report hiện có | No grants→deny; loading; stale ref | API-106/107, chỉ sau duyệt | StudentWeeklyReports/EVD-008 | P2 | UTB_ADAPTER; Không |
| SCR-006 | Xem gói minh chứng được chia sẻ | Current Mentor/giảng viên có delegated read | Đọc trace, không duyệt report mới | bundle/version/source availability | Mở nguồn có quyền, ghi nhận cần bổ sung qua UTB | UTB review hiện có | Chưa sha re→deny; expired→notice; không mở raw tự do | API-102 với sha re contract mới cần duyệt | UTB readReview/files EVD-010/014 | P2 | DEFERRED; Không |

Operator P0 dùng NiFi UI sẵn có (riêng account, không sinh viên/Mentor), batch receipt read từ API-102/109; không xây SCR-004 và API-105. DF_SERVICE không là người dùng có screen. SCR-005/006 đều P2, không dùng làm tiền đề để hứa Mentor đọc lineage trực tiếp trên DF ở P0.

## Effort UI theo hành động và state

| Khu vực P0 | Nội dung | Giờ ước lượng |
|---|---|---:|
| Khu vực SCR-001 | Fixed template/source selector, upload/progress, preview/whole file errors, giữ input |4|
| Khu vực SCR-002 | Bảng cơ bản, filter lỗi, row/field drawer, receipt/count/availability states |4|
| Khu vực SCR-003 | Assigned mapping, exact/manual links, stale/conflict/coverage, confirm và export PDF+JSON |6|
| Tổng |3 khu vực, reuse pattern đã đọc; chưa bao gồm PDF backend 6 h hoặc auth 12 h |14|

Đây vẫn là estimate cần thử, không hứa đạt chỉ vì source UTB có pattern. Profile rút gọn 100 h: UI 10 h, bỏ bộ lọc phụ 4 h trong gói UI và 2 h so sánh lịch sử import thuộc ingestion; không cắt row/field error drawer hoặc stale/scope guards. Không có inline data editor đa năng, custom charts hoặc dashboard năng suất.

## Journey và handoff

SV đăng nhập DF demo được cấp → upload 2 nguồn → sửa file lỗi/re-import → nhận/kiểm mapping đã cấp → manual link → xem nguồn thiếu/record loại → confirm đúng version → tải PDF phụ lục+JSON → đăng nhập UTB và tự viết/rà report, upload PDF đúng binding. Mentor chỉ dùng UTB, đọc report+PDF nếu gate TC-008/016 đạt; không coi JSON là UX hoặc Student confirm là xác minh DN. Khi UTB không mở file được, công khai giảm lợi ích Mentor, giữ kết quả chuẩn bị cho SV. Không có WeeklyDraftTimeline tự nhận text/manifest.

## Quy tắc UX / giới hạn / cần duyệt

Desktop1366×768/1440×900, giữ brand tokens hiện có; drawer không khung lồng quá nhiều; không reload toàn trang, input sai vẫn sửa/re-import; mỗi counter có định nghĩa record vs work; mỗi lỗi có locator/action. Empty/processing/FAILED/PARTIAL khác nhau, không tô xanh COMPLETE khi thiếu chunk/nguồn. MISSING_CONTENT và scope revoked hiển thị rõ, không lộ raw ngoài quyền. Không bắt người không chuyên dùng UI NiFi.

EVD-008 UI giới hạn file lịch sử không là runtime đã kiểm; chi tiết gate ở [Architecture](12_ARCHITECTURE_OPTIONS.md). DEC-009/018 cần duyệt 3 UI và PDF appendix+JSON. Chưa mockup/code/frontend test trong G0.3.2.
