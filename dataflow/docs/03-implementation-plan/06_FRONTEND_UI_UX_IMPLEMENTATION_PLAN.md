# Desktop UI/UX implementation plan

| Thuộc tính | Giá trị |
|---|---|
| Document ID | C-DOC-07 |
| Version / date | G0.4C v1.0 / 23/12/2026 |
| Status | PLANNING_BASELINE; application implementation NOT_STARTED; runtime NOT_RUN |
| Baseline | G0.4B-R2 v1.2, 19 nguồn đã đối chiếu SHA-256; branch feature/utb-dataflow, HEAD e5b2cc25ab62a050882fee15291412c9a5ab6f0f |
| Related | [Điều hướng ](README.md), [Backlog chuẩn ](09_IMPLEMENTATION_BACKLOG_AND_DEPENDENCIES.md), [Audit](13_G04C_PLANNING_AUDIT_RESULT.md) |

## Route, shell và tokens

/thuc-tap/dataflow là PROPOSED, chưa có trong source route registry. Dùng UTB App lazy module/customHistoryAPI, session/CSRF api client và apiBlob; khôngnewfrontendapp/password. ReadfreshApp/routes/rolecontexttrướcpatch. Menuvisibility không cấp quyền backend.

ReuseField/Notice/EmptyState/PagerNav/OperationToasts; FormDraftRecovery chỉ UX, businesscommand vẫn DF. Tokencontextportal-foundations.css có base#0b927c/overrides#097b69; giữ typography hiện có, scopeddataflow.css, đoAAcontrast4.5:1. Không thêm UIframework, broadCSSoverride, nestedform hoặc dashboardtrangtrí. Chưa tạo mockup/code.

## Component inventory

| Component ID/name | Area/purpose | Existing reuse | Data/API | Role/permission | States/validation | Outcome/test |
|---|---|---|---|---|---|---|
| DF-UI-001 — T ổn g quan tuần | Header + tab T ổn g quan | Field/Notice/EmptyState; PagerNav/OperationToasts | Context, source coverage, counters, lastSyncAt, report state; 001/005 | Current SV scope; Mentor dùng native report; backend guard | Nguồn chưa có: hướng dẫn đặt file; PARTIAL/STALE có nhãn, không báo đủ nguồn; giữ proposal400/409/503 | Làm mới dữ liệu; tab navigation; DF-TC-071/072; NOT_RUN |
| DF-UI-002 — Bảng đối soát | Tab Đối soát | Field/Notice/EmptyState; PagerNav/OperationToasts | WorkRef/title/source statuses/evidence count/flags/selection; 001/005 | Current SV scope; Mentor dùng native report; backend guard | Không data: empty với nguồnthiếu; filter không có kết quả: giữ filter, không gọi lỗi dữ liệu; giữ proposal400/409/503 | Xem chi tiết; Link; chọn conflict hoặc exclude; DF-TC-071/072; NOT_RUN |
| DF-UI-003 — Evidence/history drawer | Drawer bên phải | Field/Notice/EmptyState; PagerNav/OperationToasts | Original file display name/locator/revision/text excerpt, errors, link/decision history; 001/005 view=evidence/history | Current SV scope; Mentor dùng native report; backend guard | Raw hết hạn: metadata còn và thông báo không còn nội dung; no raw download button; giữ proposal400/409/503 | Mở/ đóng chi tiết; xem lịch sử; chuyển trang history; DF-TC-071/072; NOT_RUN |
| DF-UI-004 — Decision panel | Trong drawer hoặc hàng mở rộng | Field/Notice/EmptyState; PagerNav/OperationToasts | Target work, selectedStatus, reason, previous decisionVersion; 002/007 PREVIEW/CONFIRM | Current SV scope; Mentor dùng native report; backend guard | Error field nằm cạnh input; giữ text; stale yêu cầu rà lại trước confirm; giữ proposal400/409/503 | Link; Giải quyết mâu thuẫn; Loại; Khôi phục bằng quyết định mới; DF-TC-071/072; NOT_RUN |
| DF-UI-005 — Report preview | Tab Báo cáo | Field/Notice/EmptyState; PagerNav/OperationToasts | Server-computed completedWork/difficulties/nextPlan, warnings, selected evidence, codepoint counters; 002/007 PREVIEW | Current SV scope; Mentor dùng native report; backend guard | No selection: hướng dẫn chọn work; projection thay đổi gắn nhãn preview mới; giữ proposal400/409/503 | Xem trước; quay lại đối soát; DF-TC-071/072; NOT_RUN |
| DF-UI-006 — Confirmation/handoff bar | Cuối tab Báo cáo, sticky vừa phải | Field/Notice/EmptyState; PagerNav/OperationToasts | Snapshot/version, command state, target report/version, pending/recovery action; 002/003;006/007/008 qua gateway | Current SV scope; Mentor dùng native report; backend guard | Pending phân biệt committed và unknown; lỗi không xóa command; report sử a/submitted thì chỉ mở UTB/refresh; giữ proposal400/409/503 | Xác nhận; Chuyển bản nháp; Mở UTBridora; đối soát lệnh cũ; DF-TC-071/072; NOT_RUN |
| DF-UI-007 — Feedback/revision history | Tab Báo cáo dưới trạng thái sync | Field/Notice/EmptyState; PagerNav/OperationToasts | Current state/version, delivered/current comparison, comments theo revision, last successful sync; 001/004;005/008 qua gateway | Current SV scope; Mentor dùng native report; backend guard | Thiếu quyền/content hiển thị UNVERIFIED; REVIEWED dịch là Đã nhận xét; giữ proposal400/409/503 | Cập nhật phản hồi; chọn revision; mở report native; DF-TC-071/072; NOT_RUN |
| DF-UI-008 — Global states và accessibility | Page-level banner/toast/focus | Field/Notice/EmptyState; PagerNav/OperationToasts | Loading/empty/error/stale/success/unsaved proposal/session state; 001–004 theo action | Current SV scope; Mentor dùng native report; backend guard | 400/409/503 giữ proposal trong phiên; close tab có thể mất proposal chưa confirm, durable command vẫn phục hồi; giữ proposal400/409/503 | Retry phù hợp; quay lại; đăng nhập UTB khi hết phiên; DF-TC-071/072; NOT_RUN |

Ba areas: (1)tổngquanstudent/company/Mentor/week, sourcecoverage,received/processed/feedbacktimestamps,counters/conflicts/sync; (2)evidence table/source/statuscomparison,drawerlocator/manual-link/include-exclude/resolve/unsavedwarning; (3)reportpreview/selectedevidence/snapshotversion/confirm/create-updateDRAFT/nativeopen/recovery/revisionfeedback. DOCXdownload chỉ sauP1Gate D. Không choSV/Mentor dùng NiFiadmin.

## Action binding

| Action | API / scope | Validation/error | Success/test |
|---|---|---|---|
| Refresh/week/context | DF-API-001/005 | Abort stale request; scopechange clears data;401login flow | F03timestamps/coverage;DF-TC-038–040 |
| Evidence drawer | Scoped preview detail; no raw-bypass endpoint | Missingcontent warning; authorized locator only; focusreturn | DF-TC-068/071 |
| Link/resolve/include-exclude/PREVIEW | DF-API-002/007 | Reason/currentversion; retaininvalidfields; preview no write | DF-TC-052–059 |
| CONFIRM | DF-API-002/007 | CAS+freshauthority;409re-preview, không autooverwrite | Immutable snapshot;DF-TC-060 |
| CREATE DRAFT | DF-API-003 | Durable servercommand; timeout không key mới | DRAFTbinding hoặc PENDING;DF-TC-061–063 |
| UPDATE DRAFT | DF-API-003 | ExplicitboundDRAFT,manualedit/state/version409 | DF-TC-064 |
| Open/submit/review/revision native | Existing /api/v1/t3/reports | KhôngDFsubmit/review service | DF-TC-001–017 |
| Refresh feedback/recover | DF-API-004/008 và commandread | Expiredreadonly/UNVERIFIED; correctrevision, monotonicwatermark | DF-TC-061/062/065/066 |
| DOCXdownload P1 | C-P1-API-004/005 proposed | REPORT_READY/currentgrant/excludedcontentguard | C-P1-TC-018/020 |

Bảng trên gộpaction để giải thích binding; baselinechi tiết12P0actions ở[UI spec](../02-specification/12_DESKTOP_UI_UX_SPECIFICATION.md) vẫn giữ. DOCX là extensionaction riêng không âmthầm tính vào 12.

## States và user journeys

Loading:timeout/abort/retry; Empty: hướng dẫn nguồn;PARTIAL/STALE/UNVERIFIED:timestamp và nextaction; Error: giữ proposal; Success:durableproof; Disabled:lýdo; Permissiondenied: không lộpayload; Unsavedchanges:warnkhi đổi tuần/route; Confirmation:showselectedsummary; Recovery: không write không proof. Không button không handler, link chế t, spinnerinfinite, fullreloadhayxóaformkhi400/409/503.

SV:UTBlogin→DFsourcecoverage→reviewevidence/conflict→preview→confirm→handoff→nativeedit/submit→DFfeedbackrefresh. Mộtlogin/cùngorigin. Mentor:nativeSUBMITTEDreport→authorizedevidence→review; SVrefresh nhận nhận xét đúng revision. Không newMentorapprovalworkflow.

TasksDF-G1-T004contractstub sớm;DF-G7-T001–005actualUIbinding/keyboard/browser. Localhooks/reducer đủ, không newglobalstore. BusinesscommandDFdurable, logoutclear sensitiveUIstate. Escapeexternaltext,URLallowlist/noopener; không renderHTMLtừ nguồn.

Acceptance1366×768 và 1920×1080:keyboard/focustrap-return,accessiblelabels/error, tableinternalscroll, nooverflow,12actions,401/403/409/503/refresh/tabclose/sessionexpiry; currentpermissions. Gate C cầnactualbrowser/API/NiFi, không thay bằng mockcontractstub.
