# G7 — Hợp đồng frontend đối chiếu source G6

Source chuẩn: `dbb2a25bc19566de1436e6234ac61e0c36734a6f`; H06–H11 trong [source audit](01_G7_SOURCE_AUDIT.md). Đây là mô tả code hiện có, không thay S07 hay tuyên bố runtime mới. Khi máy Duy khác commit, phải đọc lại handler/DTO trước khi ghi.

## Boundary chung

Browser chỉ gọi Native Gateway cùng origin. Session lấy từ native; GET `/api/v1/auth/csrf` cung cấp `headerName,token`, dùng đúng tên header cho POST. `credentials:include`, `cache:no-store`, Accept JSON; POST Content-Type application/json. Không lưu cookie/token vào chat/log/localStorage. Gateway dựng subject/case/term/school/enterprise/week và recheck quyền hiện hành sau IO/trước writer. Không gửi actor/ROOT/payload projection tự dựng trong003.

001–004 trả Cache-Control:no-store. Chỉ001 nhận query;002–004 cấm query. 002–004 body tối đa2.097.152 byte. UUID wire36 ký tự canonical không rút gọn; weekStart ISO ngày thứ Hai. Unknown field bị chặn;003/004 còn strict duplicate/trailing/UTF8 validation. Version003/004 là số nguyên dương≤9.007.199.254.740.991; vector002 có số nguyên không âm trong cùng safe-integer range.

Native security trả nested `error` với code/message/sourceSystem/fields/correlationId/retryable; DF còn có reason. Các lỗi native nghiệp vụ khác có envelope legacy. Frontend phải normalize cả hai, không giả một shape duy nhất. HTTP202 là kết quả pending, không phải lỗi transport hay thành công ghi hoàn tất.

## DF-API-001 — Đọc overview và tìm lại command

`GET /api/v1/dataflow/work-preview`

| Query | Validation/source |
|---|---|
| caseId | UUID bắt buộc, case do user hiện tại có quyền |
| weekStart | ISO date, thứ Hai, đúng scope |
| view | overview mặc định; overview/evidence/report/history |
| cursor | Opaque string≤256, không decode/sửa/reuse giữa view/scope |
| limit | Gateway mặc định50, chấp nhận1–100. **report/history phải gửi≤20**, vì ReportSyncReadAdapter/Service giới hạn20. |

Không có filter/search/status/sort query khác; dùng filter UI trên dữ liệu được trả. Mỗi query chỉ một giá trị. Không suy `limit` là phân trang toàn bộ works/results: overview hiện phân trang snapshot history; report/history phân trang events.

| view | Body thực tế |
|---|---|
| overview/evidence | caseId,weekStart,candidateVersion,versions,coverage,coverageDetails,counters,works,results,errors,history,commands,currentSelection,hasMore,nextCursor,lastReceivedAt,lastSuccessfulProcessingAt,lastSuccessfulSyncAt |
| report/history | caseId,weekStart,commands,history,current,hasMore,nextCursor. Đây là report_sync event view, không phải snapshot-history shape phía trên. |

`versions={candidateVersion,mappingVersion,linkVersion,ruleVersion,coverageVersion,sourceVersions:UUID[]}`. `works[]`: workId,workRef,title,workVersion,statuses,evidenceCount. `results[]`: resultId,sourceVersionId,workId nullable,workRef,title,status,primaryStatus,originalLocator,selection. CSV locator có kind=CSV/physicalStartLine; JSON có kind=JSON/jsonPointer. Selection là targetKind,targetId,selection=INCLUDED|EXCLUDED,decisionVersion,reason.

Overview `history[]` chỉ snapshotId,snapshotVersion,snapshotKind,confirmedAt; không dùng nó như report review history. `coverage.A/B` ánh xạ JOURNAL/TASK. Hiển thị ba timestamp: tiếp nhận/xử lý thành công/đồng bộ phản hồi; giá trị null là chưa xác minh, không thay bằng giờ hiện tại.

`commands[]` có commandId,commandVersion,dispatchAttempt,commandState,snapshotId,snapshotVersion,action,targetReportId,expectedReportVersion,payloadHash,reservedAt,deadline,delivery. Delivery ở001 là publicEvent có sourceState/recordKind/projection…, không hoàn toàn giống receipt của003. Không hiển thị payloadHash/UUID kỹ thuật làm nhãn nghiệp vụ.

Status chính200;400 malformed;401 hết phiên;403/404 scope/quyền;503 phụ thuộc unavailable. Mở lại trang lấy command từ001; browser không được coi localStorage là bằng chứng reservation hoặc quyền retry. GET không có idempotency key. Không polling vô hạn hoặc nền khi đóng trang.

## DF-API-002 — PREVIEW / CONFIRM

`POST /api/v1/dataflow/confirmations`. Body theo `ConfirmationContracts`:

```typescript
type Vector = {
  candidateVersion: number; mappingVersion: number; linkVersion: number;
  ruleVersion: string; coverageVersion: number; sourceVersions: string[];
};
type Projection = {
  completedWork: string; difficulties: string; nextPlan: string;
  evidenceFileIds: string[];
};
type Plan = {
  links?: {resultId:string; targetWorkId:string; expectedWorkVersion:number; reason:string}[];
  statusResolutions?: {workId:string; expectedWorkVersion:number;
    selectedStatus:'OPEN'|'IN_PROGRESS'|'DONE'; reason:string}[];
  selectionDecisions?: {targetKind:'WORK'|'EVIDENCE'; targetId:string;
    decision:'EXCLUDE'|'RESTORE'; expectedDecisionVersion:number; reason:string}[];
  acknowledgedWarnings?: string[];
};
type ConfirmationRequest = {
  caseId:string; weekStart:string; mode:'PREVIEW'|'CONFIRM';
  expected:Vector; proposal:Plan; expectedProjection?:Projection|null;
};
```

Reason NFC/trim,1–500 code points. Links/statusResolutions≤200 mỗi mảng, selectionDecisions≤400, warnings≤100; target không trùng. sourceVersions bắt buộc≤400, không trùng. ruleVersion1–64; warning1–128. Projection completedWork1–10.000, difficulties0–5.000, nextPlan1–5.000 code points; evidenceFileIds≤20. Không tự cắt/truncate text để qua validation. ID minh chứng DataFlow không tự trở thành native evidenceFileId.

PREVIEW không bắt buộc Idempotency-Key; nếu gửi phải UUID hợp lệ. CONFIRM bắt buộc một Idempotency-Key UUID và **phải có trường expectedProjection**, kể cả null cho decision-only. Gửi nguyên projection PREVIEW trả về, không tự sửa cho khớp. Snapshot quyết định-only có thể xác nhận hợp lệ nhưng không REPORT_READY để handoff.

Ví dụ tạo request từ dữ liệu thật vừa fetch trên fixture synthetic của Duy, không có UUID/hardcoded vector giả:

```typescript
const scope = {caseId: overview.caseId, weekStart: overview.weekStart};
const previewBody = { ...scope, mode:'PREVIEW', expected:overview.versions,
  proposal:{links:[],statusResolutions:[],selectionDecisions:[],acknowledgedWarnings:[]} };
// POST002 bằng transport đã có session/CSRF; proposal phải thay bằng lựa chọn thật của người dùng.
// Sau response PREVIEW và người dùng xác nhận:
const confirmationKey = crypto.randomUUID();
const confirmBody = {...previewBody, mode:'CONFIRM', expectedProjection:preview.projection};
// Giữ cùng key/body khi kết quả chưa rõ. Không gọi001 rồi âm thầm thay expected trong cùng lệnh cũ.
```

Response: mode,state,snapshotId nullable,snapshotVersion nullable,projection nullable,selectedWorkCount,selectedEvidenceCount,blockingErrors,warnings,snapshotKind,reportReady. State PREVIEW READY|DECISION_READY; CONFIRM CONFIRMED|DECISIONS_CONFIRMED. Kind REPORT_READY|DECISION_ONLY. PREVIEW200; CONFIRM201 mới/200 replay.400 schema,409 stale/idempotency/projection mismatch,422 required/warnings/business blocking,401/403/404 quyền,503 unavailable.

Gateway hiện có tối đa3 lần gọi private007 khi503 và retryable=true; browser **không bọc thêm auto-retry**. Không tự retry409/429. PREVIEW không ghi decision/snapshot; CONFIRM atomic, cùng key khác body bị chặn. Gặp409 giữ proposal, fetch version mới và yêu cầu người dùng rà lại, không silent overwrite.

## DF-API-003 — CREATE / UPDATE_DRAFT

`POST /api/v1/dataflow/handoffs`. Header Idempotency-Key bằng đúng commandId, chỉ một header.

| Body field | Quy tắc |
|---|---|
| caseId,weekStart | Scope hiện hành; Monday |
| commandId | UUID mới cho lệnh mới sau ý định user; dùng lại key/binding lệnh chưa rõ kết quả |
| snapshotId,snapshotVersion | Snapshot CONFIRM đúng chủ thể/tuần, REPORT_READY và current vector |
| action | CREATE hoặc UPDATE_DRAFT; không UPDATE/AUTO_UPDATE |
| targetReportId,expectedReportVersion | CREATE:null/absent cả hai; UPDATE_DRAFT:bắt buộc đúng linked DRAFT và version |

Không có projection/actor/dispatchAttempt/commandVersion trong browser body. Reservation008 được ACK bền trước native writer. Snapshot006, current authority và transaction/fence đều do gateway quản lý. CREATE không tự đổi thành UPDATE.

201 CREATE mới hoặc200 UPDATE/replay:

```typescript
type Delivered = {
  status:'DELIVERED'; committed:true; reportUrl:string;
  receipt:{commandId:string; snapshotId:string; snapshotVersion:number;
    reportId:string; caseId:string; weekStart:string; revisionNo:number;
    entityVersion:number; reportState:'DRAFT'; projection:Projection; receiptRecordedAt:string};
};
type Pending = {
  status:'SYNC_PENDING'; syncState:'SYNC_PENDING'; committed:true|false|null;
  commitOutcome:'COMMITTED'|'NOT_COMMITTED'|'UNVERIFIED'; retryEligible:false;
  reasonCode:string; commandId:string; reportId:string|null;
};
```

Pending trả202. Code hiện tại sử dụng committed=true hoặc null trong các nhánh pending; type false là khả năng helper biểu diễn, không phải khẳng định có runtime false đã đạt. `reportUrl` thực tế `/thuc-tap/bao-cao-danh-gia`. Receipt DRAFT là lịch sử delivery, không đại diện current sau submit/review.

UPDATE cần user đồng ý, DELIVERY cho đúng target/version, ba trường văn bản và ordered file IDs chưa bị chỉnh tay, current DRAFT và CAS hợp lệ. Giữ file native hợp lệ/thứ tự. Không tự nộp, tạo revision hay report khác khi409. Các code nguồn gồm DF_IDEMPOTENCY_CONFLICT,DF_COMMAND_CONFLICT,DF_RETRY_EXHAUSTED,DF_PROJECTION_MISMATCH,DF_SNAPSHOT_BINDING_CONFLICT; conflict cụ thể của writer phải giữ typed code thực tế, không đổi tất cả thành nút Retry.

503/timeout không chứng minh rollback. Khóa double-click trong tab và dựa server binding qua hai tab. Khi pending chỉ cho refresh/reconcile; explicit retry003 chỉ khi004 cho retryEligible=true, cùng key/payload, còn hạn/quyền/lượt. Gateway tổng tối đa3 dispatch kể cả đầu; không retry409/429/lỗi quyền.

## DF-API-004 — Chỉ reconcile / refresh

`POST /api/v1/dataflow/refresh`. Body: caseId,weekStart bắt buộc; refreshId,commandId,reportId,revisionNo,beforeRevisionNo optional/null. UUID canonical; revision số nguyên dương≤Integer.MAX_VALUE; không đồng thời revisionNo và beforeRevisionNo. Không query, không bắt buộc Idempotency-Key. Nên gửi refreshId riêng cho intent và commandId rõ để tránh vô tình chọn lệnh mới nhất bị từ chối.

Response200 hoặc202: refreshId,comparison,current nullable,history[],lastSuccessfulSyncAt nullable,historyComplete,nextBeforeRevisionNo nullable,syncState,commitOutcome,revisionStatus,recovery nullable.

| Field | Giá trị/shape thực tế |
|---|---|
| comparison | SAME_CONTENT / MODIFIED_IN_UTBRIDORA / UNVERIFIED |
| syncState | SYNCED / SYNC_PENDING / UNVERIFIED |
| commitOutcome | COMMITTED / NOT_COMMITTED / UNVERIFIED theo fenced ledger proof |
| revisionStatus | NONE / CURRENT / NEW_REVISION_AVAILABLE |
| current/history item | reportId,revisionNo,entityVersion,state=DRAFT/SUBMITTED/REVIEWED,projection,review nullable; history thêm comparison |
| review | comment,reviewedAt; không tự gán sang revision khác |
| recovery | commandId,commandState,observedAt,retryEligible,reasonCode |
| paging | history tối đa20; dùng nextBeforeRevisionNo làm beforeRevisionNo lượt sau; không dùng cursor001 thay field này |

004 không writer, kể cả khi NOT_COMMITTED. Nó có thể ghi observations/DELIVERY phục hồi vào DF qua private008 ngoài native transaction. Mất nguồn/thiếu proof giữ UNVERIFIED; expired24h read-only, không tạo key mới. Current SUBMITTED/REVIEWED và receipt DRAFT phải hiển thị riêng. Review revision1 đến muộn vẫn ở1 khi current là2; không dựng bản SUBMITTED từ nội dung REVIEWED.

## Native workflow và giao diện

Reuse `web-demo/src/modules/internship/pages/StudentWeeklyReports.tsx`, `WeeklyReports.tsx`, `web-demo/src/modules/internship/api.ts`; current case có helper `getMyCase` trong `web-demo/src/modules/student/api.ts`. Native `/api/v1/t3/reports`: GET list/detail/reviews; PATCH report; POST `/{reportId}/submit`, `/reviews`, `/revisions`. Payload DTO SubmitReport(expectedVersion),ReportReview(expectedVersion,comment1–2000),CreateReportRevision(expectedVersion,reasonCode). Giữ permissions/CSRF/Idempotency-Key theo client/controller native hiện có; không xây DF submit/review writer mới.

| UI action/state | Điều kiện và phản hồi |
|---|---|
| Mở tuần/refresh | Context có quyền từ native; abort request cũ, không render scope cũ khi response đến muộn |
| Quyết định/link/resolve | Chỉ chỉnh proposal cục bộ, reason/version đúng; không giả đã lưu trước CONFIRM |
| PREVIEW/CONFIRM | Snapshot/vector còn fresh; CONFIRM sau rà projection/warnings; decision-only không handoff |
| CREATE/UPDATE | Confirmed REPORT_READY, đúng grant, không pending; UPDATE phải linked DRAFT và explicit consent |
|202 | “Đang đối soát kết quả” hoặc “Đã ghi, chờ đồng bộ” theo committed; không toast thành công cuối |
|401 | Pause session, ẩn/clear dữ liệu nhạy cảm; đăng nhập native lại; command phục hồi từ server |
|403/404 | Clear dữ liệu không còn quyền, không dùng cache; không lộ chủ thể khác |
|400/409/422/503 | Giữ proposal trong phiên còn quyền; field error cạnh input; stale yêu cầu review lại; không full-page reload |
|429 | Hiển thị chờ và Retry-After nếu có; không auto-retry |
| Đổi route/tuần | Cảnh báo proposal chưa CONFIRM; đóng tab có thể mất proposal, không mất durable command |
| History | Phân biệt snapshot history, report_sync event history và native revision history; không trộn cursor/version |

## Ba khoảng trống frontend cần thấy trước khi làm

1. `api.ts.errorOf` chưa đọc `error.code/reason/fields`; api<T> coi mọi2xx như mutation success. Cần `modules/dataflow/dataflowApi.ts` normalize nested/legacy, xử lý202 riêng, reuse getCsrf/pauseSession/requestDeadline. Không sửa API client chung chỉ để né lỗi; nếu cần shared change phải có justification/hash/regression và quyền tương ứng.
2.001 mặc định limit50 nhưng report/history≤20; adapter phải gửi limit20. Không sửa backend limit để thuận UI.
3.001 hiện **không trả đầy đủ tên tệp gốc, source excerpt hay toàn bộ link/selection decision event history** mà S12/DF-UI-003 mô tả. results chỉ có locator/version/title/current selection; view=history là report_sync history. Không bịa raw-expired/filename, không gọi private006 từ browser. Hiển thị dữ liệu có thật và trạng thái chưa được cung cấp; ghi AC còn thiếu. **G7-PRE-C02=DEFERRED_BY_OWNER:** ưu tiên chức năng/demo bằng API hiện có, chưa được tự bổ sung backend. Nếu cần metadata đầy đủ, lập CR enrichment read-only trên001/005 với contract/diff/quyền cụ thể; không endpoint11 hoặc raw bypass. Không đánh T001/T002/full UI PASS cho phần chưa có bằng chứng.

Cấu hình proxy và TLS bắt buộc ở [kế hoạch Docker](02_G7_DOCKER_HANDOVER_PLAN.md). Hợp đồng private005–008 chỉ để biết boundary; browser không có grant/cookie tới chúng. Xem [tasks](05_G7_TASKS_AND_ACCEPTANCE.md) và [demo](06_G7_DEMO_SCENARIO.md).
