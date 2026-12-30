> **G0.4C — Approved corrections and planning baseline / 23-12-2026.** Current corrections and decisions are recorded in the G0.4C section at the end and in [implementation planning](../03-implementation-plan/README.md). Non-conflicting v1.2 content remains inherited; conflicting v1.2 statements are historical. Application/runtime verification: NOT_RUN.

# Desktop UI/UX specification

| Thuộc tính | Giá trị |
|---|---|
| Document ID | DF-DOC-13 |
| Version / date | 1.2 / 23/12/2026 |
| Status | CURRENT_SPECIFICATION — G0.4B-R2 v1.2; RUNTIME_VERIFICATION = NOT_RUN |
| Purpose / scope | Một trang desktop, 3 areas và 8 component specifications; không code frontend. |
| Approved baseline | G4AR1-DEC-001–008; USER_CONFIRMED, trừ DEC-004 là USER_CONFIRMED_AS_DESIGN_BASELINE |
| Related documents | [Điều hướng](README.md), [Approved baseline](01_APPROVED_DECISION_BASELINE.md), [RTM](15_REQUIREMENTS_TRACEABILITY_MATRIX.md) |
| Assumptions | NEEDS_RUNTIME_VERIFICATION: Gate A/B; mọi ngưỡng hiệu năng là DESIGN_TARGET_NOT_BENCHMARKED |

## Baseline tokens và reuse

Đã đọc style.css:3–26, portal-foundations.css và internship-shell.css đầu file. Base brand #087f8c/dark#056670; shell native T3 brand #0b927c/dark#087b68, ink#142f40, muted#64788a, canvas#f3f6fb, surface trắng. Font Inter/Segoe UI/system fallback, body 16 px, labels 14–15 px, metadata 13 px. Không tải font hoặc UI library mới mặc định; package.json chỉ React/livekit ở runtime dependencies, không Ant Design.

Trang mới nằm trong UTB shell, giữ sidebar/header/context và tokens theo shell. Dùng var(--brand-dark) cho nút có chữ trắng khi cần contrast; brand chính cho accents/selection, không đổi màu toàn UTB. [WCAG contrast minimum](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) làm cơ sở target text contrast 4.5:1; kiểm màu thực tế sau render, chưa tuyên bố accessibility certification.

## Layout desktop

~~~text
UTB sidebar | Header: UTB > DataFlow                         Account hiện hữu
            | Context: An / ABC / Mentor Bình / tuần 21–27/12
            | Last sync + trạng thái nguồn + unsaved/pending banner
            | Tabs: [Tổng quan tuần] [Đối soát minh chứng] [Báo cáo tuần]
            | Nội dung một tab; bảng rõ, không lồng panel nhiều lớp
            | Drawer chi tiết mở bên phải khi cần, focus quay lại nút gốc
~~~

Một page/route mới đề xuất /thuc-tap/dataflow trong custom router, không là REST operation. Route/menu phải ẩn khi không được quyền nhưng backend vẫn guard. Native report URL do UTB route builder tạo từ report/case đã xác minh; không nhận URL điều hướng từ file nguồn. Đã đọc routing/routes.ts:21–42: screen student-reports có path /thuc-tap/bao-cao-danh-gia. Dùng routeHref/view hiện hữu, không tự giả direct reportId query được router hỗ trợ; một case P0 dùng current native context để mở report. Gate B kiểm navigation tới đúng case/report và không hard-code path khác. Không có frontend project DF độc lập hoặc dashboard Mentor/HR/trường P0.

Viewport acceptance 1366×768 và 1920×1080; chỉ desktop. Table scroll nội bộ khi cần, sticky header hợp lý; không dùng biểu đồ trang trí. Native UTB submit/review/revision giữ trên trang hiện hữu.

## Component registry

| UI ID | Purpose / placement | Data source / fields | Controls | Visibility/enabled/validation/permission | Empty/error/stale states |
|---|---|---|---|---|---|
| DF-UI-001 | Tổng quan tuần; Header + tab Tổng quan | 001/005; Context, source coverage, counters, lastSyncAt, report state | Làm mới dữ liệu; tab navigation | Current SV read; context một case/tuần; không sửa actor/org | Nguồn chưa có: hướng dẫn đặt file; PARTIAL/STALE có nhãn, không báo đủ nguồn |
| DF-UI-002 | Bảng đối soát; Tab Đối soát | 001/005; WorkRef/title/source statuses/evidence count/flags/selection | Xem chi tiết; Link; chọn conflict hoặc exclude | Read đúng scope; chỉ result hợp lệ được đề xuất; view pagination cục bộ ≤400 current occurrences | Không data: empty với nguồn thiếu; filter không có kết quả: giữ filter, không gọi lỗi dữ liệu |
| DF-UI-003 | Evidence/history drawer; Drawer bên phải | 001/005 view=evidence/history; Original file display name/locator/revision/text excerpt, errors, link/decision history | Mở/đóng chi tiết; xem lịch sử; chuyển trang history | Read current scope; không raw filesystem path, credential, payload hash hoặc FlowFile UUID cho SV | Raw hết hạn: metadata còn và thông báo không còn nội dung; no raw download button |
| DF-UI-004 | Decision panel; Trong drawer hoặc hàng mở rộng | 002/007 PREVIEW/CONFIRM; Target work, selectedStatus, reason, previous decisionVersion | Link; Giải quyết mâu thuẫn; Loại; Khôi phục bằng quyết định mới | Reason 1–500; đúng case/evidence/work version; chưa confirm thì chỉ proposal | Error field nằm cạnh input; giữ text; stale yêu cầu rà lại trước confirm |
| DF-UI-005 | Report preview; Tab Báo cáo | 002/007 PREVIEW; Server-computed completedWork/difficulties/nextPlan, warnings, selected evidence, codepoint counters | Xem trước; quay lại đối soát | Không tự rút gọn; quá canonical limits hoặc blocking warnings chưa resolve thì không ready | No selection: hướng dẫn chọn work; projection thay đổi gắn nhãn preview mới |
| DF-UI-006 | Confirmation/handoff bar; Cuối tab Báo cáo, sticky vừa phải | 002/003;006/007/008 qua gateway; Snapshot/version, command state, target report/version, pending/recovery action | Xác nhận; Chuyển bản nháp; Mở UTBridora; đối soát lệnh cũ | Confirm khi ready/fresh; handoff cần confirmed snapshot và quyền; một request đang chạy khóa double-click; không tự key mới | Pending phân biệt committed và unknown; lỗi không xóa command; report sửa/submitted thì chỉ mở UTB/refresh |
| DF-UI-007 | Feedback/revision history; Tab Báo cáo dưới trạng thái sync | 001/004;005/008 qua gateway; Current state/version, delivered/current comparison, comments theo revision, last successful sync | Cập nhật phản hồi; chọn revision; mở report native | Current read authority; review chỉ gắn đúng revision; không nền khi trang đóng | Thiếu quyền/content hiển thị UNVERIFIED; REVIEWED dịch là Đã nhận xét |
| DF-UI-008 | Global states và accessibility; Page-level banner/toast/focus | 001–004 theo action; Loading/empty/error/stale/success/unsaved proposal/session state | Retry phù hợp; quay lại; đăng nhập UTB khi hết phiên | Không full reload mất input; controls có accessible names/focus; logout xóa sensitive state | 400/409/503 giữ proposal trong phiên; close tab có thể mất proposal chưa confirm, durable command vẫn phục hồi |

Chung mọi component: loading skeleton/inline spinner có aria-busy, không xóa nội dung đang đọc; success inline state/toast ngắn có aria-live; error có message và retry nếu hợp lệ; stale badge + disabled confirm/handoff; empty không giả số 0 khi chưa đọc được. Retry không áp dụng 401/403/payload/stale như network. Giữ form errors cạnh field, focus first invalid; drawer trap focus/Escape/return, keyboard reach mọi nút.

## Action → business logic → API

| Action | UI reference | Enabled / interaction | Processing path | Failure / retry |
|---|---|---|---|---|
| Làm mới dữ liệu | DF-UI-001/008 | Current context, không mutation pending | GET DF-API-001 →005, giữ unsaved proposal và báo cần rebase khi vector đổi | 503 retry read; không replace form âm thầm |
| Xem chi tiết | DF-UI-002/003 | Row trong scope | Drawer từ 001/005 view evidence; history dùng cursor | Deny 404/expired raw rõ, không dead download link |
| Link thủ công | DF-UI-004 | Valid/unmatched result, target work cùng scope, reason | Thêm link proposal;002/007 PREVIEW rồi CONFIRM | Sai scope/stale không persist |
| Giải quyết mâu thuẫn | DF-UI-004 | Có flags cần quyết định, selected status/reason hợp lệ | statusResolutions trong confirmation plan | Giữ raw, thiếu reason field error |
| Loại khỏi báo cáo | DF-UI-004 | Target còn trong candidate, reason | selectionDecisions EXCLUDE → PREVIEW/CONFIRM | Không loại raw/history |
| Khôi phục lựa chọn | DF-UI-004 | Excluded item được đọc, explicit reason/version | RESTORE proposal mới → PREVIEW/CONFIRM mới | S1 không đổi; stale revalidate |
| Xem trước | DF-UI-005 | Proposal valid cục bộ | POST002 mode PREVIEW →007, server recompute | Hiện full blocking errors, giữ input |
| Xác nhận | DF-UI-006 | Có server preview, không stale/blocking, write grant | POST002 mode CONFIRM + key →007 atomic | Cùng key retry giữ snapshot; khác payload 409 |
| Chuyển bản nháp | DF-UI-006 | Snapshot confirmed/target hợp lệ hoặc old command NOT_COMMITTED verified còn TTL/budget; không request thực sự đang chạy | POST003; reserve 008/fetch 006/canonical writer/observation 008 | Pending không key mới, conflict mở UTB |
| Mở UTBridora | DF-UI-006/007 | Có authorized internal report reference | Native navigation helper, không DF REST mới | Không dựng URL từ untrusted source; không report thì disabled có lý do |
| Cập nhật phản hồi | DF-UI-007 | Có current read authority | POST004 → consistent native reads →008 observations | UNVERIFIED khi thiếu proof/quyền, lastSuccess riêng |
| Đối soát lệnh cũ | DF-UI-006/007 | Command đã durable và pending/unknown | POST004 commandId; read-only lookup, không writer | SauTTL không tạo key mới; không giả success |

Các nút quyết định trước CONFIRM hiển thị **“Chưa lưu — sẽ lưu khi xác nhận”**. Rời trang khi còn proposal hỏi trong UI để tránh mất nhập; đây là interaction sản phẩm, không approval quy trình Codex. Session lỗi không tự full reload; đăng nhập lại giữ input trong cùng phiên UI nếu an toàn, không lưu raw/secret localStorage. Browser đóng có thể mất proposal chưa confirm; handoff command đã gửi phải tìm lại từ DF qua 001/005.

## UI copy và journeys

- Empty: “Chưa có dữ liệu tuần này. Đặt hai tệp đã hoàn tất vào thư mục nguồn được cấu hình.”
- Conflict: “Hai nguồn có trạng thái khác nhau. Hãy kiểm tra minh chứng và chọn nội dung báo cáo.”
- Stale: “Dữ liệu đã thay đổi. Lựa chọn của bạn vẫn được giữ; hãy làm mới và kiểm tra lại.”
- Committed/pending mirror: “UTBridora đã nhận bản nháp. Đang cập nhật trạng thái tại DataFlow.”
- Unknown outcome: “Chưa xác định được kết quả chuyển. Hãy đối soát lệnh cũ trước khi thử tiếp.”
- Revoke: “Bạn không còn quyền thực hiện thao tác này.”
- Feedback: “Đã nhận xét — revision 1”; không dùng “Đã phê duyệt”.
- UNVERIFIED: “Chưa đủ dữ liệu để xác minh nội dung và nhận xét.”

SV journey: UTB login → DataFlow menu → overview → drawer/resolve/exclude → preview/confirm → handoff → native report kiểm/sửa/submit → trở lại DF refresh. Mentor journey: đăng nhập UTB bằng tài khoản Mentor, mở report SUBMITTED được giao, đọc nguồn tham chiếu/comment; không cần mở DF hoặc NiFi. Demo hai actor có thể dùng hai browser profiles riêng, không chia sẻ session/credential.

## Requirement và test mapping

| UI reference | Related FR | Related tests |
|---|---|---|
| DF-UI-001 | DF-FR-001, DF-FR-002, DF-FR-003, DF-FR-004, DF-FR-005, DF-FR-006, DF-FR-007, DF-FR-008, DF-FR-012, DF-FR-025, DF-FR-026, DF-FR-028, DF-FR-030 | DF-TC-038, DF-TC-039, DF-TC-040, DF-TC-041, DF-TC-042, DF-TC-043, DF-TC-044, DF-TC-045, DF-TC-046, DF-TC-047, DF-TC-048, DF-TC-049, DF-TC-050, DF-TC-051, DF-TC-018, DF-TC-026, DF-TC-058, DF-TC-019, DF-TC-020, DF-TC-021, DF-TC-022, DF-TC-023, DF-TC-024, DF-TC-025, DF-TC-031, DF-TC-032, DF-TC-033, DF-TC-029, DF-TC-067, DF-TC-069, DF-TC-070, DF-TC-073 |
| DF-UI-002 | DF-FR-009, DF-FR-010, DF-FR-011 | DF-TC-052, DF-TC-053, DF-TC-054, DF-TC-055, DF-TC-056, DF-TC-057 |
| DF-UI-003 | DF-FR-002, DF-FR-003, DF-FR-004, DF-FR-005, DF-FR-006, DF-FR-007, DF-FR-008, DF-FR-009, DF-FR-010, DF-FR-011, DF-FR-025, DF-FR-026, DF-FR-027, DF-FR-028, DF-FR-030 | DF-TC-041, DF-TC-042, DF-TC-043, DF-TC-044, DF-TC-045, DF-TC-046, DF-TC-047, DF-TC-048, DF-TC-049, DF-TC-039, DF-TC-050, DF-TC-051, DF-TC-018, DF-TC-026, DF-TC-052, DF-TC-053, DF-TC-054, DF-TC-055, DF-TC-056, DF-TC-057, DF-TC-019, DF-TC-020, DF-TC-021, DF-TC-022, DF-TC-023, DF-TC-024, DF-TC-025, DF-TC-031, DF-TC-032, DF-TC-033, DF-TC-029, DF-TC-067, DF-TC-068, DF-TC-069, DF-TC-070, DF-TC-073 |
| DF-UI-004 | DF-FR-009, DF-FR-010, DF-FR-011 | DF-TC-052, DF-TC-053, DF-TC-054, DF-TC-055, DF-TC-056, DF-TC-057 |
| DF-UI-005 | DF-FR-013 | DF-TC-054, DF-TC-059 |
| DF-UI-006 | DF-FR-014, DF-FR-015, DF-FR-016, DF-FR-017, DF-FR-018, DF-FR-019 | DF-TC-059, DF-TC-060, DF-TC-015, DF-TC-019, DF-TC-034, DF-TC-061, DF-TC-062, DF-TC-063, DF-TC-004, DF-TC-005, DF-TC-014, DF-TC-064, DF-TC-036, DF-TC-037, DF-TC-065 |
| DF-UI-007 | DF-FR-020, DF-FR-021, DF-FR-022, DF-FR-023, DF-FR-024 | DF-TC-001, DF-TC-002, DF-TC-004, DF-TC-003, DF-TC-007, DF-TC-005, DF-TC-006, DF-TC-012, DF-TC-011, DF-TC-013, DF-TC-016, DF-TC-066, DF-TC-008, DF-TC-009, DF-TC-010, DF-TC-017 |
| DF-UI-008 | DF-FR-029 | DF-TC-015, DF-TC-059, DF-TC-071, DF-TC-072 |

Mọi action P0 có business handler hoặc native navigation; không NiFi management UI cho SV, không button GitHub/Jira/Word chưa có nghiệp vụ. Không tạo mockup HTML/CSS/React ở giai đoạn này.


Baseline components đọc chọn lọc: PagerNav.tsx có aria-label/aria-current/aria-live và controls phân trang; OperationToasts.tsx có alert/live region và dismiss action; WeeklyReports.tsx phân student/Mentor, dùng contextId/caseId và StudentWeeklyReports. Chỉ reuse có review, không sửa component native hoặc suy tests đã pass. Fingerprints/dòng đọc tại audit.

## G0.4B-R1 — Recovery states và selection privacy

DF-UI-004 hiển thị currentSelection theo processing_result.id kể cả UNMATCHED chưa có work link; chỉ CONFIRM mới lưu. Đóng/mở vẫn EXCLUDED/version hiện hành; RESTORE cần reason mới; new source revision yêu cầu rà lại.

DF-UI-005 chỉ hiển thị selected projection theo rule projection-v1. Exclusion reason nằm drawer history, không tự đi vào ba trường report.

DF-UI-006: đang có request **thực sự chạy** thì disable double-click. Sau reload, không disable vô hạn chỉ vì có command: đọc proof qua001/004. NOT_COMMITTED verified + còn TTL/quyền/budget → cùng nút chuyển đổi thành “Thử lại lệnh chuyển trước đó”, handler003 dùng commandId/binding lấy từ server. IN_PROGRESS/UNVERIFIED/EXPIRED/budget exhausted → nút write disabled có lý do + “Cập nhật phản hồi”004 và “Mở UTBridora” native còn dùng theo quyền. COMMITTED/mirror pending chỉ reconcile004; không writer. Không có thêm action row/UI component.

Mọi action giữ input trong lỗi400/409/503; clear sensitive state khi logout/revoke; stale phải re-preview trước confirm, không tự thay lựa chọn. Loading không reload toàn trang; success/error inline theo component registry. Các trạng thái permission-denied/empty/raw-expired phải có copy tiếng Việt và đường quay lại; không NiFi admin UI cho SV.

Nếu đã loại toàn bộ evidence, nút Xác nhận hiện có đổi copy “Lưu quyết định”; response DECISIONS_CONFIRMED lưu DECISION_ONLY checkpoint, projection=null. Hiển thị “Đã lưu quyết định, chưa có công việc để chuyển báo cáo”; nút Chuyển bản nháp disabled có lý do, Link/Khôi phục vẫn dùng workflow hiện có. Không thêm action/component.

R2 UI: nhãn EMPTY nghĩa là “DataFlow đã xác định nguồn không có bản ghi tại bước tiếp nhận”; không đổi thành “NiFi đã hoàn tất mọi bước”. UI không có guard-success state để query. Chỉ operator xem retained NiFi errors/provenance; sinh viên vẫn phải acknowledge EMPTY và đủ business guards trước CONFIRM.

## G0.4C — Approved corrections and planning baseline

F03currentUI có lastReceivedAt/lastSuccessfulProcessingAt/lastFeedbackSynchronizationAt riêng và per-sourcecoverage.UNKNOWN/STALE/PARTIALkhôngnóiallsourcesupdated; không suyNiFiDOWNtừ nguồn chưa có lastreceived. COMPLETE0business proof không đồng nghĩaalltransportACKsuccess.

Giữ1page/3areas/8components/12P0actions;[UI implementation plan](../03-implementation-plan/06_FRONTEND_UI_UX_IMPLEMENTATION_PLAN.md) bindcurrentguards/handlers/400/409/503/inputretention/keyboard. DOCXdownloadP1 là extensionaction, chưa implemented, không tự thêm vào 12P0. NativeMentorreview/submit/revisionvẫnUTB, không newworkflow.
