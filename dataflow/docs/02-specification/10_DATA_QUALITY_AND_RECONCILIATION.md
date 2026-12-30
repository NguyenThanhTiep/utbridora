> **G0.4C — Approved corrections and planning baseline / 23-12-2026.** Current corrections and decisions are recorded in the G0.4C section at the end and in [implementation planning](../03-implementation-plan/README.md). Non-conflicting v1.2 content remains inherited; conflicting v1.2 statements are historical. Application/runtime verification: NOT_RUN.

# Data quality and reconciliation

| Thuộc tính | Giá trị |
|---|---|
| Document ID | DF-DOC-11 |
| Version / date | 1.2 / 23/12/2026 |
| Status | CURRENT_SPECIFICATION — G0.4B-R2 v1.2; RUNTIME_VERIFICATION = NOT_RUN |
| Purpose / scope | Nguồn chuẩn 27 rules, source schemas và đầy đủ ground truth O01–O20. |
| Approved baseline | G4AR1-DEC-001–008; USER_CONFIRMED, trừ DEC-004 là USER_CONFIRMED_AS_DESIGN_BASELINE |
| Related documents | [Điều hướng](README.md), [Approved baseline](01_APPROVED_DECISION_BASELINE.md), [RTM](15_REQUIREMENTS_TRACEABILITY_MATRIX.md) |
| Assumptions | NEEDS_RUNTIME_VERIFICATION: Gate A/B; mọi ngưỡng hiệu năng là DESIGN_TARGET_NOT_BENCHMARKED |

## Source contracts và authority

P0 hai nguồn độc lập về nghiệp vụ: A là journal SV tự khai, B là snapshot task system mô phỏng. Cả hai là FULL_WEEK_SNAPSHOT của cùng case/tuần, mỗi file ≤200 records/2 MiB. Không Jira API live hoặc XLSX. Source identity fixed AN01/TASK-AN → An; không ghép theo tên/email. Timezone Asia/Ho_Chi_Minh; business week 2026-12-21 00:00 đến 2026-12-28 00:00, half-open; normalized timestamps UTC và original offset giữ raw.

| Source field | Type / required / limit | Validation / null |
|---|---|---|
| A schemaVersion | string required =1 | Mọi row cùng file version, không tự chọn schema mới |
| A journalId/studentRef/workRef | strings required, max 128/128/64 | Không empty; workRef exact trong case; source ID không là file name |
| A workDate/updatedAt/sourceRevision | date/offset timestamp/string required, revision≤64 | Strict date tồn tại; timestamp có offset; không tự sửa 31/02 |
| A title/declaredStatus | string≤200/enum OPEN,IN_PROGRESS,DONE required | Title nonempty; status là claim, không chứng minh hoàn thành thực tế |
| A description/evidenceRef/durationMinutes | optional text≤2000/ref≤256/integer≥0 | Missing/empty optional = null; invalid type vẫn row error, không drop |
| B root schemaVersion/sourceMode/taskSystemId/projectId/capturedAt | required; version 1/FULL_WEEK_SNAPSHOT/strings≤128/timestamp | Project phải đúng connection, source mode cố định |
| B records | array 0–200 | Object type; malformed root/boundary là file error |
| B taskKey/workRef/assigneeAccountId | required strings≤128/64/128 | Stable task identity theo system/project/taskKey; unknown account INVALID |
| B title/status/createdAt/updatedAt/sourceRevision | required text≤200/enum/timestamps/revision≤64 | Không ép JSON number/object thành source string hợp lệ |
| B dueAt/evidenceMetadata | optional timestamp/list≤20 | Null hợp lệ nếu optional; extra unknown fields theo schema policy bị lỗi rõ |

CSV header bắt buộc đúng tên, không duplicate; optional columns có thể thiếu. Unknown columns/missing required header là file schema error, không tự bỏ. UTF-8 BOM chấp nhận, quoted comma/newline dùng parser chuẩn. Logical ordinal đếm data records từ 1; display row gồm header; physicalStartLine lưu riêng. JSON raw native values giữ DF trước NiFi; lexical transport text không là authority kiểu dữ liệu.

Tên journal.csv/tasks.json trong bảng là display aliases; physical generation names theo NiFi specification. Headers schema map journalId→fields.externalId, declaredStatus→fields.status; taskKey→externalId trong project. original header/key/text/type ở raw/occurrence không bị đổi theo aliases.

## Phân loại tách trục

| Trục | Giá trị / ý nghĩa |
|---|---|
| Primary processing | VALID / INVALID / DUPLICATE / UNMATCHED; PENDING là lifecycle trước finalize |
| Flags | WARNING / CONFLICT, có thể cùng tồn tại trên valid record |
| Resolution | NONE / NEEDS_CONFIRMATION / RESOLVED |
| Selection | INCLUDED / EXCLUDED theo decision version |
| Eligibility | BLOCKED khi permission/coverage/validation/conflict chưa cho confirm |

Không dùng một enum cho mọi trục. VALID vẫn có conflict flag và có thể EXCLUDED. DUPLICATE là occurrence không tạo evidence mới, không phải work trùng cần xóa. Missing evidence/unknown account không được tự suy thành work hoàn thành. Wrong-subject/unknown-identity rows chỉ hiển thị code/locator và values đã redacted cho SV; full raw cần grant operator/storage riêng, không biến connection owner thành quyền xem PII khác scope.

## Business rules — registry chuẩn

Audit chung: không log mọi rule pass; effect/denied/failure/decision events theo [catalogue](13_ERROR_HANDLING_AUDIT_AND_RECOVERY.md), có correlation/scope/versions. Read-only validation không tạo business effect giả.

| Rule ID | Name / business condition | Input | Severity / result | Blocking / user action | Audit / tests |
|---|---|---|---|---|---|
| DF-BR-001 | Current authority: Mọi read/effect phải qua current account/session/case/term/org, role không đủ | Current Authentication/CaseRef/grants | BLOCK; Sai quyền → deny/hidden trước đọc; 0 effect; audit AUTHORIZATION_DENIED | Đăng nhập lại hoặc liên hệ người phụ trách | Effect/decision/denied tương ứng; DF-TC-038, DF-TC-039, DF-TC-040, DF-TC-050, DF-TC-051, DF-TC-034, DF-TC-062, DF-TC-063, DF-TC-007, DF-TC-011, DF-TC-013, DF-TC-016, DF-TC-066 |
| DF-BR-002 | Session/CSRF: Browser mutation cần session + CSRF hiện hành; service không nhận cookie SV | Session/CSRF metadata | BLOCK; Hết phiên/CSRF → 401/403; giữ proposal trong phiên, không write | Đăng nhập lại, không gửi lại mù | Effect/decision/denied tương ứng; DF-TC-038, DF-TC-039, DF-TC-040 |
| DF-BR-003 | Service least privilege: Gateway và NiFi có identity riêng, allowed connection/case, expiry/revoke | Service principal/config/request route | BLOCK; Ngoài scope → 403; không dữ liệu hoặc receipt chéo | Operator sửa provision đúng phạm vi | Effect/decision/denied tương ứng; DF-TC-038, DF-TC-039, DF-TC-040 |
| DF-BR-004 | File completeness/generation: Bỏ .part; chỉ immutable generation .ready; cùng generation đổi bytes là conflict | File/generation/mtime/raw bytes | BLOCK; Không đọc file đang ghi; giữ nguồn; file change quarantine | Đóng file và tạo generation mới | Effect/decision/denied tương ứng; DF-TC-041, DF-TC-042, DF-TC-043, DF-TC-044, DF-TC-045, DF-TC-047, DF-TC-073 |
| DF-BR-005 | Bounded schema: Raw ≤ 2 MiB, ≤ 200 records, chunk ≤ 20; UTF-8 và schema v1 | Raw bytes/record count/schema | BLOCK; Quá byte 413; schema/record limit 422; không silent truncate | Xuất đúng một snapshot đầy đủ ≤200 records/2 MiB; nếu không đáp ứng thì UNSUPPORTED, không chia file cùng source/tuần | Effect/decision/denied tương ứng; DF-TC-041, DF-TC-042, DF-TC-043, DF-TC-044, DF-TC-045, DF-TC-047, DF-TC-073 |
| DF-BR-006 | Raw trước parse: Raw bytes immutable và locator được giữ trước coercion; malformed boundary quarantine file | Raw stream/CSV headers/JSON root | BLOCK; Không fake row counter khi không parse được; lỗi có rawRef | Xem lỗi và cung cấp file hợp lệ | Effect/decision/denied tương ứng; DF-TC-043, DF-TC-045, DF-TC-046, DF-TC-041, DF-TC-044, DF-TC-047, DF-TC-025, DF-TC-029, DF-TC-031, DF-TC-067 |
| DF-BR-007 | Required/type: ID/reference/title/status bắt buộc; strings không ép null thành empty ngoài optional schema | Source field values/types | BLOCK_ROW; Row INVALID với field errors; không selected | Sửa tại nguồn, nhập generation mới | Effect/decision/denied tương ứng; DF-TC-048, DF-TC-049 |
| DF-BR-008 | Date: ISO date phải tồn tại; timestamps có offset; không dùng parser tự sửa ngày | Date/time text/offset | BLOCK_ROW; 2026-02-31 INVALID; raw text giữ nguyên | Sửa ngày tại nguồn | Effect/decision/denied tương ứng; DF-TC-048, DF-TC-049 |
| DF-BR-009 | Week/coverage time: Business week Monday đến next Monday half-open Asia/Ho_Chi_Minh; offset lưu UTC | Week/activity/placement period | BLOCK_SCOPE; Ngoài tuần EXCLUDED_WITH_REASON; tuần report phải overlap internship period | Chọn tuần đúng hoặc loại với lý do | Effect/decision/denied tương ứng; DF-TC-048, DF-TC-049, DF-TC-058 |
| DF-BR-010 | Identity: Chỉ alias map cố định đúng subject/case; unknown account và sai SV không tự ghép | Source alias/allowed subject | BLOCK_ROW; INVALID identity/scope; tên giống nhau không là proof | Yêu cầu operator xử lý nguồn/mapping sau | Effect/decision/denied tương ứng; DF-TC-039, DF-TC-050, DF-TC-051 |
| DF-BR-011 | Duplicate: Cùng external ID + revision + canonical business payload dùng lại version/result; locator là occurrence khác | ID/revision/canonical business values | INFO; DUPLICATE occurrence; không thêm evidence/work counters | Xem nguồn đã nhận | Effect/decision/denied tương ứng; DF-TC-018, DF-TC-026, DF-TC-049 |
| DF-BR-012 | Exact work reference: Chỉ exact project/workRef trong case/week làm auto-link | Project/workRef/current case | BLOCK_CONFIRM_IF_SELECTED; Thiếu workRef INVALID; key chưa khớp UNMATCHED cần xử lý | Link thủ công hợp lệ hoặc loại | Effect/decision/denied tương ứng; DF-TC-052, DF-TC-053 |
| DF-BR-013 | Manual link: Evidence hợp lệ có thể link work cùng scope với expected versions và reason; mỗi evidence một active primary work P0 | Result/target work/version/reason | INFO_AUDIT; Retire link cũ, thêm link history khi CONFIRM; không đổi raw | Preview rồi confirm proposal | Effect/decision/denied tương ứng; DF-TC-052, DF-TC-053, DF-TC-054, DF-TC-059 |
| DF-BR-014 | Content variant: Cùng external ID/revision nhưng payload thật khác → giữ variant và flag, không overwrite | Same source ID/revision variants | BLOCK_CONFIRM; CONFLICT; variant chưa xử lý không được chọn | Đối chiếu và chọn có reason | Effect/decision/denied tương ứng; DF-TC-054, DF-TC-055 |
| DF-BR-015 | Status conflict: Status khác chỉ conflict khi cùng work/field semantics/window; không suy hoàn thành từ commit | Current status values/window | BLOCK_CONFIRM; Giữ 2 flags của W42/1 group; chọn IN_PROGRESS có reason | Giải quyết hoặc exclude | Effect/decision/denied tương ứng; DF-TC-054, DF-TC-055, DF-TC-059 |
| DF-BR-016 | Selection/exclusion: EXCLUDED kết thúc tập chọn của decision hiện tại; RESTORE là decision version mới | Selection/reason/decision version | INFO_AUDIT; Không auto quay về selected; giữ raw và reason/history | Preview/CONFIRM quyết định mới | Effect/decision/denied tương ứng; DF-TC-056, DF-TC-057 |
| DF-BR-017 | Coverage/counters: Đếm occurrences, source versions, works, evidence links, flags riêng; run thiếu receipt chưa COMPLETE | Run manifests/receipts/current generation | BLOCK_OR_WARNING; Thiếu nguồn/run lỗi hiển thị coverage thiếu và chặn confirm; EMPTY source cảnh báo rõ | Chờ/sửa nguồn hoặc acknowledge EMPTY | Effect/decision/denied tương ứng; DF-TC-049, DF-TC-058 |
| DF-BR-018 | Freshness/CAS: Confirm bind candidate/mapping/link/rule/source/coverage versions; lock current scope trong TX | Expected versus current version vector | BLOCK; Stale → 409; 0 decision/snapshot mới; giữ input | Tải version mới rồi rà lại proposal | Effect/decision/denied tương ứng; DF-TC-054, DF-TC-059, DF-TC-060, DF-TC-015 |
| DF-BR-019 | Immutable projection: Snapshot và observations không ghi đè; content gồm 3 strings + ordered evidenceFileIds | Snapshot/report selected fields | BLOCK_FALSE_SAME; So normalized selected fields, không dùng metadata đổi tự nhiên | Thiếu field/proof → UNVERIFIED | Effect/decision/denied tương ứng; DF-TC-059, DF-TC-060, DF-TC-034, DF-TC-062, DF-TC-063, DF-TC-008, DF-TC-009, DF-TC-010, DF-TC-011, DF-TC-012, DF-TC-013, DF-TC-017 |
| DF-BR-020 | UI pending state: Request lỗi không mất proposal; UI nói rõ chưa lưu trước CONFIRM; logout xóa nhạy cảm | Request/UI pending proposal | USABILITY; Không full reload hoặc biến preview thành persisted decision | Sửa field/re-preview khi stale | Effect/decision/denied tương ứng; DF-TC-015, DF-TC-060, DF-TC-059, DF-TC-071, DF-TC-072 |
| DF-BR-021 | Command/key binding: COMMAND_REQUESTED durable trước UTB effect; key bind snapshot/action/target/version; retry không đổi key | Snapshot/action/target/version/key | BLOCK_DUPLICATE; Same key khác payload → 409; mở lại lấy command từ DF | Reconcile lệnh cũ | Effect/decision/denied tương ứng; DF-TC-019, DF-TC-034, DF-TC-061, DF-TC-062, DF-TC-063, DF-TC-036, DF-TC-037, DF-TC-065 |
| DF-BR-022 | Canonical report lifecycle: UTB sở hữu DRAFT→SUBMITTED→REVIEWED; SV submit/revision, current Mentor review | Report state/actor/version/files | BLOCK_STATE; Không review DRAFT; không APPROVED; không DF/NiFi auto-submit | Mở UTB để thao tác native | Effect/decision/denied tương ứng; DF-TC-034, DF-TC-062, DF-TC-063, DF-TC-004, DF-TC-005, DF-TC-014, DF-TC-064, DF-TC-001, DF-TC-002, DF-TC-003, DF-TC-007, DF-TC-006, DF-TC-012 |
| DF-BR-023 | Manual edits/revision: Không overwrite manual-edited/SUBMITTED/REVIEWED; feedback theo report/revision/content version | Current projection/history/review | BLOCK_OVERWRITE; Giữ history cũ, current watermark không lùi; thiếu quyền → UNVERIFIED | Đối chiếu ở UTB hoặc tạo revision native | Effect/decision/denied tương ứng; DF-TC-004, DF-TC-005, DF-TC-014, DF-TC-064, DF-TC-006, DF-TC-012, DF-TC-007, DF-TC-011, DF-TC-013, DF-TC-016, DF-TC-066, DF-TC-008, DF-TC-009, DF-TC-010, DF-TC-017 |
| DF-BR-024 | Atomic receipt/retry: Unique scope/connection/run/chunk; hash ngoài key; 3 attempts tổng; COMPLETE chỉ khi đủ manifest | Run/chunk/hash/receipt/attempt | BLOCK_INTEGRITY; Rollback cùng effect/receipt/counters; không silent drop/cursor sớm | Same-key retry hoặc error routing; full replay deferred | Effect/decision/denied tương ứng; DF-TC-034, DF-TC-036, DF-TC-037, DF-TC-061, DF-TC-065, DF-TC-018, DF-TC-019, DF-TC-020, DF-TC-021, DF-TC-022, DF-TC-023, DF-TC-024, DF-TC-025, DF-TC-026, DF-TC-031, DF-TC-032, DF-TC-033, DF-TC-029, DF-TC-067, DF-TC-069, DF-TC-070, DF-TC-027, DF-TC-028, DF-TC-030, DF-TC-035 |
| DF-BR-025 | Normalization: Unicode NFC, CRLF/CR→LF, trim Unicode edges; giữ internal whitespace/list order; required null invalid | Unicode/string/list fields | COMPARE; Không hash cả response; attachment IDs khác → content khác; bytes chưa đọc không được khẳng định | Xem khác biệt nội dung đã chuẩn hóa | Effect/decision/denied tương ứng; DF-TC-008, DF-TC-009, DF-TC-010, DF-TC-011, DF-TC-012, DF-TC-013, DF-TC-017 |
| DF-BR-026 | Audit/privacy/retention: Audit append actor/scope/time/resource/reason/version/correlation; không secret/raw trong logs | Effect/read/denied event metadata | AUDIT; Raw 7 ngày, metadata/audit 14 ngày demo đề xuất; content/provenance có retention riêng | Hết raw → MISSING_CONTENT; operator read đúng quyền | Effect/decision/denied tương ứng; DF-TC-046, DF-TC-052, DF-TC-056, DF-TC-068, DF-TC-069, DF-TC-070 |
| DF-BR-027 | P0 boundary: Một case/tuần, hai file schemas, một trang; không AI mới/live connectors/full replay | Approved scope and proposed action | SCOPE; Không nút chết, không background writer hoặc hidden endpoint | Đưa mở rộng vào roadmap | Effect/decision/denied tương ứng; DF-TC-015, DF-TC-059, DF-TC-071, DF-TC-072 |

## Decision flow

~~~mermaid
flowchart TD
 R[Raw và locator durable] --> P{Transport parse được}
 P -->|Không| F[File quarantine - count unknown]
 P -->|Có| V{Field identity date scope hợp lệ}
 V -->|Không| I[INVALID - durable row errors]
 V -->|Có| D{Source version đã có}
 D -->|Có| DU[DUPLICATE occurrence - reuse result]
 D -->|Không| A[VALID source result]
 A --> K{Exact work key}
 K -->|Chưa khớp| U[UNMATCHED - cần link hoặc exclude]
 K -->|Khớp| C{Conflict selected}
 U --> M[Manual proposal có reason]
 C -->|Có| M
 C -->|Không| S[Eligible selection]
 M --> E{SV quyết định}
 E -->|Resolve hoặc link hợp lệ| S
 E -->|Exclude| EX[EXCLUDED proposal - không vào report]
 EX --> CF
 S --> CF[PREVIEW rồi CONFIRM - REPORT_READY hoặc DECISION_ONLY]
~~~

~~~mermaid
flowchart LR
 JA[Journal J42 DONE] --> W[Canonical W42]
 TB[Task T42 IN_PROGRESS] --> W
 W --> C[1 conflict group - 2 flags]
 C --> R[SV chọn IN_PROGRESS và reason]
 R --> K[Giữ hai nguồn raw và resolution history]
 K --> S[Selected work với 2 evidence]
 W47[W47 và 2 evidence] --> X[EXCLUDED có reason]
~~~

RESTORE không có arrow tự động quay lại selected: SV tạo proposal mới, version checks và CONFIRM mới. S1 cũ không đổi.

## Full synthetic fixtures

Nhân vật An/Bình/ABC hoàn toàn synthetic. Đây là complete fixture fresh namespace cho ground truth, không phải dữ liệu runtime. Timestamp source mặc định 22/12/2026 10:00 +07. Duplicate rows có business payload giống nguyên bản.

### Journal CSV — 11 data rows

~~~csv
schemaVersion,journalId,studentRef,workDate,workRef,title,declaredStatus,updatedAt,sourceRevision,description,evidenceRef,durationMinutes
1,J42,AN01,2026-12-22,UTH-42,Xây dựng chức năng đăng nhập,DONE,2026-12-22T10:00:00+07:00,1,,journal:42,60
1,J43,AN01,2026-12-22,UTH-43,Kiểm tra biểu mẫu,DONE,2026-12-22T10:00:00+07:00,1,,journal:43,60
1,J44,AN01,2026-12-22,UTH-44,Chuẩn hóa lỗi,DONE,2026-12-22T10:00:00+07:00,1,,journal:44,60
1,J45,AN01,2026-12-22,UTH-45,Viết hướng dẫn,DONE,2026-12-22T10:00:00+07:00,1,,journal:45,60
1,J46,AN01,2026-12-22,UTH-46,Rà soát dữ liệu,DONE,2026-12-22T10:00:00+07:00,1,,journal:46,60
1,J47,AN01,2026-12-22,UTH-47,Khảo sát mở rộng,OPEN,2026-12-22T10:00:00+07:00,1,,journal:47,30
1,J42,AN01,2026-12-22,UTH-42,Xây dựng chức năng đăng nhập,DONE,2026-12-22T10:00:00+07:00,1,,journal:42,60
1,J43,AN01,2026-12-22,UTH-43,Kiểm tra biểu mẫu,DONE,2026-12-22T10:00:00+07:00,1,,journal:43,60
1,J48,AN01,2026-02-31,UTH-48,Kiểm tra dữ liệu lỗi,DONE,2026-12-22T10:00:00+07:00,1,,journal:48,60
1,J49,AN01,2026-12-22,,Thiếu mã công việc,DONE,2026-12-22T10:00:00+07:00,1,,journal:49,60
1,J50,OTHER-STUDENT,2026-12-22,UTH-50,Không thuộc phạm vi,DONE,2026-12-22T10:00:00+07:00,1,,journal:50,60
~~~

### Task JSON — 9 records

~~~json
{
  "schemaVersion": "1",
  "sourceMode": "FULL_WEEK_SNAPSHOT",
  "taskSystemId": "TASKSYS",
  "projectId": "ABC",
  "capturedAt": "2026-12-22T10:00:00+07:00",
  "records": [
    {
      "taskKey": "T42",
      "workRef": "UTH-42",
      "assigneeAccountId": "TASK-AN",
      "title": "Xây dựng chức năng đăng nhập",
      "status": "IN_PROGRESS",
      "createdAt": "2026-12-21T08:00:00+07:00",
      "updatedAt": "2026-12-22T10:00:00+07:00",
      "sourceRevision": "1",
      "dueAt": "2026-12-27T17:00:00+07:00",
      "evidenceMetadata": []
    },
    {
      "taskKey": "T43",
      "workRef": "UTH-43",
      "assigneeAccountId": "TASK-AN",
      "title": "Kiểm tra biểu mẫu",
      "status": "DONE",
      "createdAt": "2026-12-21T08:00:00+07:00",
      "updatedAt": "2026-12-22T10:00:00+07:00",
      "sourceRevision": "1",
      "dueAt": "2026-12-27T17:00:00+07:00",
      "evidenceMetadata": []
    },
    {
      "taskKey": "T44",
      "workRef": "UTH-44",
      "assigneeAccountId": "TASK-AN",
      "title": "Chuẩn hóa lỗi",
      "status": "DONE",
      "createdAt": "2026-12-21T08:00:00+07:00",
      "updatedAt": "2026-12-22T10:00:00+07:00",
      "sourceRevision": "1",
      "dueAt": "2026-12-27T17:00:00+07:00",
      "evidenceMetadata": []
    },
    {
      "taskKey": "T45",
      "workRef": "UTH-45",
      "assigneeAccountId": "TASK-AN",
      "title": "Viết hướng dẫn",
      "status": "DONE",
      "createdAt": "2026-12-21T08:00:00+07:00",
      "updatedAt": "2026-12-22T10:00:00+07:00",
      "sourceRevision": "1",
      "dueAt": "2026-12-27T17:00:00+07:00",
      "evidenceMetadata": []
    },
    {
      "taskKey": "T46",
      "workRef": "UTH-46",
      "assigneeAccountId": "TASK-AN",
      "title": "Rà soát dữ liệu",
      "status": "DONE",
      "createdAt": "2026-12-21T08:00:00+07:00",
      "updatedAt": "2026-12-22T10:00:00+07:00",
      "sourceRevision": "1",
      "dueAt": "2026-12-27T17:00:00+07:00",
      "evidenceMetadata": []
    },
    {
      "taskKey": "T47",
      "workRef": "UTH-47",
      "assigneeAccountId": "TASK-AN",
      "title": "Khảo sát mở rộng",
      "status": "OPEN",
      "createdAt": "2026-12-21T08:00:00+07:00",
      "updatedAt": "2026-12-22T10:00:00+07:00",
      "sourceRevision": "1",
      "dueAt": "2026-12-27T17:00:00+07:00",
      "evidenceMetadata": []
    },
    {
      "taskKey": "T42",
      "workRef": "UTH-42",
      "assigneeAccountId": "TASK-AN",
      "title": "Xây dựng chức năng đăng nhập",
      "status": "IN_PROGRESS",
      "createdAt": "2026-12-21T08:00:00+07:00",
      "updatedAt": "2026-12-22T10:00:00+07:00",
      "sourceRevision": "1",
      "dueAt": "2026-12-27T17:00:00+07:00",
      "evidenceMetadata": []
    },
    {
      "taskKey": "T44",
      "workRef": "UTH-44",
      "assigneeAccountId": "TASK-AN",
      "title": "Chuẩn hóa lỗi",
      "status": "DONE",
      "createdAt": "2026-12-21T08:00:00+07:00",
      "updatedAt": "2026-12-22T10:00:00+07:00",
      "sourceRevision": "1",
      "dueAt": "2026-12-27T17:00:00+07:00",
      "evidenceMetadata": []
    },
    {
      "taskKey": "T48",
      "workRef": "UTH-48",
      "assigneeAccountId": "UNKNOWN-ACCOUNT",
      "title": "Kiểm tra dữ liệu lỗi",
      "status": "DONE",
      "createdAt": "2026-12-21T08:00:00+07:00",
      "updatedAt": "2026-12-22T10:00:00+07:00",
      "sourceRevision": "1",
      "dueAt": "2026-12-27T17:00:00+07:00",
      "evidenceMetadata": []
    }
  ]
}
~~~

### Ground truth

| Occurrence | Source | Original locator | Identity | External ID / workRef | Source status | Expected primary | Conflict flag | Canonical work | Expected decision |
|---|---|---|---|---|---|---|---|---|---|
| O01 | A | row 2 / ordinal 1 | AN01 | J42 / UTH-42 | DONE | VALID | C1 | W42 | INCLUDE |
| O02 | A | row 3 / ordinal 2 | AN01 | J43 / UTH-43 | DONE | VALID | — | W43 | INCLUDE |
| O03 | A | row 4 / ordinal 3 | AN01 | J44 / UTH-44 | DONE | VALID | — | W44 | INCLUDE |
| O04 | A | row 5 / ordinal 4 | AN01 | J45 / UTH-45 | DONE | VALID | — | W45 | INCLUDE |
| O05 | A | row 6 / ordinal 5 | AN01 | J46 / UTH-46 | DONE | VALID | — | W46 | INCLUDE |
| O06 | A | row 7 / ordinal 6 | AN01 | J47 / UTH-47 | OPEN | VALID | — | W47 | EXCLUDE có reason |
| O07 | B | /records/0 | TASK-AN | T42 / UTH-42 | IN_PROGRESS | VALID | C2 | W42 | Resolve IN_PROGRESS |
| O08 | B | /records/1 | TASK-AN | T43 / UTH-43 | DONE | VALID | — | W43 | INCLUDE |
| O09 | B | /records/2 | TASK-AN | T44 / UTH-44 | DONE | VALID | — | W44 | INCLUDE |
| O10 | B | /records/3 | TASK-AN | T45 / UTH-45 | DONE | VALID | — | W45 | INCLUDE |
| O11 | B | /records/4 | TASK-AN | T46 / UTH-46 | DONE | VALID | — | W46 | INCLUDE |
| O12 | B | /records/5 | TASK-AN | T47 / UTH-47 | OPEN | VALID | — | W47 | EXCLUDE cùng work |
| O13 | A | row 8 / ordinal 7 | AN01 | J42 / UTH-42 | DONE | DUPLICATE O01 | ref C1, không flag mới | W42 | Reuse version/result |
| O14 | B | /records/6 | TASK-AN | T42 / UTH-42 | IN_PROGRESS | DUPLICATE O07 | ref C2, không flag mới | W42 | Reuse version/result |
| O15 | A | row 9 / ordinal 8 | AN01 | J43 / UTH-43 | DONE | DUPLICATE O02 | — | W43 | Reuse |
| O16 | B | /records/7 | TASK-AN | T44 / UTH-44 | DONE | DUPLICATE O09 | — | W44 | Reuse |
| O17 | A | row 10 / ordinal 9 | AN01 | J48 / UTH-48 | DONE | INVALID DATE 2026-02-31 | — | — | Field error workDate |
| O18 | A | row 11 / ordinal 10 | AN01 | J49 / missing workRef | DONE | INVALID required | — | — | Field error workRef |
| O19 | B | /records/8 | UNKNOWN-ACCOUNT | T48 / UTH-48 | DONE | INVALID identity | — | — | Không tự map |
| O20 | A | row 12 / ordinal 11 | OTHER-STUDENT | J50 / UTH-50 | DONE | INVALID scope | — | — | Không selected |

Tất cả sourceRevision=1. C1/C2 thuộc W42 và cùng semantics/window theo fixture; duplicate chỉ tham chiếu flag cũ, không sinh flag thứ ba/thứ tư. W42 chọn IN_PROGRESS có reason đã rà soát hai nguồn. W47 loại cả work và 2 evidence với reason “Chưa đưa công việc khảo sát mở rộng vào báo cáo tuần này”. Raw DONE/OPEN không sửa.

## Expected counters theo giai đoạn

| Giai đoạn | Kết quả dự kiến |
|---|---|
| Parse hai file | A11 + B9 =20 input occurrences; 2 raw preparation receipts |
| Terminal ingest fresh namespace | 12 accepted-new +4 duplicate +4 invalid =20; A6/2/3, B6/2/1 |
| Link | 6 distinct works,12 valid result/evidence links; 2 flags trong 1 conflict group |
| Resolve W42 | Conflict group resolved 1, unresolved 0; flags history vẫn 2 |
| Exclude W47 | 1 work và 2 valid evidence không selected; raw/history giữ |
| Confirm S1 | 5 selected works/10 selected evidence,1 immutable snapshot |
| Accounting sau selection | 10 selected-valid +2 excluded-valid +4 duplicate +4 invalid =20 |
| Canonical attachments | evidenceFileIds=[] khi create; 10 source evidence không là 10 UTB file attachments |

Dashboard phân biệt run accepted-new/duplicate counters với gauge distinct active valid source versions. Re-import cùng file/key trả receipts cũ, không tăng counters; generation mới chứa source version cũ có thể accepted-new 0 nhưng active source versions vẫn dùng lại được. Không buộc mọi lần nhập phải có 12 accepted-new. History pagination không silent truncate, current candidate từ latest COMPLETE full-week file mỗi source.

## Expected preview và DRAFT content

~~~json
{
  "completedWork": "UTH-42 — Xây dựng chức năng đăng nhập: Đang thực hiện; đã đối soát DONE/IN_PROGRESS. Minh chứng: Journal J42 r1, journal.csv row 2; Task T42 r1, tasks.json /records/0; thu thập 23/12/2026 11:00 +07.\nUTH-43 — Kiểm tra biểu mẫu: Hoàn thành theo nguồn, SV đã rà soát. Minh chứng: Journal J43 r1, journal.csv row 3; Task T43 r1, tasks.json /records/1; thu thập 23/12/2026 11:00 +07.\nUTH-44 — Chuẩn hóa lỗi: Hoàn thành theo nguồn, SV đã rà soát. Minh chứng: Journal J44 r1, journal.csv row 4; Task T44 r1, tasks.json /records/2; thu thập 23/12/2026 11:00 +07.\nUTH-45 — Viết hướng dẫn: Hoàn thành theo nguồn, SV đã rà soát. Minh chứng: Journal J45 r1, journal.csv row 5; Task T45 r1, tasks.json /records/3; thu thập 23/12/2026 11:00 +07.\nUTH-46 — Rà soát dữ liệu: Hoàn thành theo nguồn, SV đã rà soát. Minh chứng: Journal J46 r1, journal.csv row 6; Task T46 r1, tasks.json /records/4; thu thập 23/12/2026 11:00 +07.",
  "difficulties": "Trạng thái UTH-42 khác nhau giữa hai nguồn; đã chọn IN_PROGRESS sau khi rà soát.",
  "nextPlan": "Gợi ý để sinh viên kiểm tra: Tiếp tục UTH-42 — Xây dựng chức năng đăng nhập.",
  "evidenceFileIds": []
}
~~~

completedWork liệt kê 5 works, không đưa W47 hoặc duplicate/invalid vào output. Manifest S1 giữ 10 selected result IDs, source IDs/revisions, rawRefs/locators, mapping/link/rule/coverage versions và quyết định loại/resolution. Đây là content dự kiến có sự xác nhận của SV, không AI hoặc đánh giá khách quan năng suất.

Sau handoff, DRAFT thuộc đúng case/week, version thực từ canonical writer. SV có thể sửa ở UTB; không tự coi nó còn nguyên S1. Expected Mentor feedback sample để test: “Đã đọc báo cáo. Bổ sung kết quả kiểm thử đăng nhập UTH-42.” Sau SV submit và Mentor nhập comment ở UTB, state REVIEWED; không gọi là đã phê duyệt.

Malformed-file, quoted newline, Unicode, unknown types và back pressure 5×200 là fixtures test riêng, không sửa 20 occurrences trên để ép coverage.


Original locator trong bảng dùng display row gồm header; ví dụ O17 row 10 tương ứng data ordinal 9 và physical start line thực tế do parser ghi. Nếu quoted newline xuất hiện, physical start line không được suy bằng ordinal + 1.

Timestamp thu thập trong expected DRAFT trên là giá trị synthetic cố định 23/12/2026 11:00 +07 cho fixture nội dung. Runtime phải render collectedAt thực của selected occurrence và kiểm bằng run metadata; không báo đây là thời điểm thu thập đã đo. Embedded lineage được freeze với snapshot, không thay bằng thời điểm refresh. Mentor chỉ nhận references/cảnh báo trong report P0; full raw không tự được công khai hoặc trở thành UTB file attachment.

## G0.4B-R1 — Deterministic projection v1 (R06)

DESIGN_V1_1; projection rule=projection-v1, thuộc composite ROOT ruleVersion=dq-v1+projection-v1. Source manifest, selected decisions và version quy tắc giống nhau cho cùng ba strings/ordered file IDs. Không lấy thời điểm click PREVIEW làm nội dung. Quy tắc này làm cụ thể DF-BR-016/019/025, không thêm AI.

| Field | Quy tắc chính xác |
|---|---|
| completedWork | Sort selected works theo workRef bằng Unicode code-point order, tie-break work UUID; tối thiểu một valid selected evidence/work. Mỗi work một dòng như golden ở trên. Title từ primary selected evidence: JOURNAL trước TASK rồi externalId/sourceVersionId; status dùng resolution đã confirm. OPEN=Chưa bắt đầu, IN_PROGRESS=Đang thực hiện, DONE=Hoàn thành theo nguồn, SV đã rà soát. Có status conflict đã resolve thì thêm “; đã đối soát DONE/IN_PROGRESS” theo sorted raw status codes. Evidence sort JOURNAL/TASK, externalId, resultId; mỗi mục “Journal J42 r1, journal.csv row 2” hoặc “Task T42 r1, tasks.json /records/0”. CollectedAt lấy selected occurrence đã freeze, format dd/MM/yyyy HH:mm +07, cùng timestamp thì in một lần; khác timestamp thì ghi cạnh từng evidence. CSV physical line chỉ dùng khi đã lưu, không suy từ ordinal nếu quoted newline |
| difficulties | Chỉ selected work có resolved status conflict: mỗi dòng “Trạng thái {workRef} khác nhau giữa hai nguồn; đã chọn {selectedStatus} sau khi rà soát.” theo thứ tự works. Không có → empty string. Không copy reason riêng tư |
| nextPlan | Có OPEN/IN_PROGRESS: “Gợi ý để sinh viên kiểm tra: ” + các mục “Tiếp tục {workRef} — {title}” theo thứ tự works, phân cách “; ” và kết thúc “.”. Tất cả DONE: “Gợi ý để sinh viên kiểm tra: Chưa có công việc OPEN/IN_PROGRESS trong tập đã chọn.” Không bịa hoạt động mới |
| evidenceFileIds | CREATE=[]; không upload/map source evidence thành UTB attachment. UPDATE giữ ordered IDs đã được canonical guard cho phép; không sort/dedupe IDs |
| Limits | completedWork 1–10000, difficulties 0–5000, nextPlan 1–5000 Unicode code points, strings non-null; quá giới hạn →422 field error, 0 snapshot/handoff. Không selection và không decision mutation cần lưu →422. Nếu có decision hợp lệ, chỉ lưu DECISION_ONLY checkpoint với projection=null theo DB; không tạo report rỗng |

Mặc định exclusion reasons, excluded work/evidence, raw errors và unknown/wrong-scope values chỉ ở DF history theo quyền; không tự truyền sang **bất kỳ** trường report nào. Preview/CONFIRM response/snapshot/DRAFT/Mentor content trước manual edit đều dùng cùng projection. Manual edit tại UTB là nội dung do SV chịu trách nhiệm, DF chỉ báo MODIFIED_IN_UTBRIDORA và không overwrite; nếu SV tự gõ tên work bị loại, đây không phải lỗi projection tự sinh.

DF-TC-056/059/064 phải kiểm ba trường không có UTH-47, private reason, wrong-subject canary; snapshot cũ byte-for-byte không đổi sau nguồn mới.

## Selection persistence (R05)

Nguồn chuẩn schema/CAS là [database, Selection authority](08_DATABASE_ERD_AND_DATA_DICTIONARY.md). DF-BR-016: targetKind=EVIDENCE dùng processing_result.id; version0 khi chưa có snapshot event. EXCLUDE unmatched lưu trong immutable snapshot decisions, không cần work link. PREVIEW chưa lưu; CONFIRM ROOT-lock/CAS quyết định và snapshot cùng TX; RESTORE/new revision không sửa processing_result. Liên kết nguồn mới không tự phục hồi evidence đã loại.

## JSON structured metadata (R11)

[API mục10](07_REST_API_CONTRACTS.md) là schema/cặp message chuẩn. evidenceMetadata giữ native trong DF raw/occurrence, không xuất fields/originalFields; dueAt=null đi scalar, missing không thêm key. Source signature giữ presence/type/array order; null/missing/empty string/[]/0/false/"0" không đồng nhất. Ingest xác minh run/ordinal/pointer/rawRef/schema/revision rồi đọc native original_cells, không kết luận type từ lexical coercion.

Fixture native riêng5rows tại API: array có1NOTE valid, null valid, missing optional valid, object thay array INVALID, unknown field INVALID →3valid/2invalid/5terminal. Golden vẫn9JSON/20total. Ngày sai vẫn business row error; root malformed/schema error file-level.

Projection version là một phần ROOT ruleVersion, ví dụ dq-v1+projection-v1; processingSignature nguồn vẫn schema1/nifi-v1/dq-v1. Đổi template phải bump ROOT ruleVersion/candidate vector; snapshot freeze vector cũ, không tự render lại theo template mới.

Khi loại toàn bộ evidence/work, UI có thể CONFIRM quyết định vào DECISION_ONLY checkpoint để không mất history. Đây không là nội dung báo cáo: projection=null, reportReady=false; không gọi handoff. Rule tạo ba strings chỉ áp dụng REPORT_READY có selected work. DF-BR-016/019 được làm rõ bởi kind constraint, không bịa hoạt động khi không có selection.

## R2 — Business completeness và transport diagnostics

EMPTY là coverage của full snapshot hợp schema có0records được009xác định bền vững. Guard MANIFEST_CHECK không là receipt/state lưu DB. Vì vậy COMPLETE0 giữ nguyên kể cả guard error/lostACK; NiFi phải báo retained error cho operator và không giả validation success. Student confirm vẫn cần current authority, vector/freshness, explicit EMPTY acknowledgement và selected work hợp lệ; nếu không có selected work chỉ decision-only theo R05. Không tuyên bố UI đã biết guard-success từ businessCOMPLETE.

Nonempty nguồn thiếu receipt tiếp tục PREPARED/PARTIAL và chặn confirm. Local metadata error trướcHTTP không tự cập nhật DBFAILED. Reference canonical ở [API modes](07_REST_API_CONTRACTS.md).

## G0.4C — Approved corrections and planning baseline

F02/F03 có precedence:durableprocessingstate/coveragekháctransportoutcome; RAW chưa tớibackend/017blockkhông tự DBerror; nonemptythiếu receipt chặn eligibility; COMPLETE0 không rollback giả do mất guardACK. SamekeyCHUNKreceipt-firstreplayauthorizedsau COMPLETEkhôngnewqualityresult/occurrence/link/counter/audit. Currentcoverage chỉ snapshot đã tiếp nhận, không proofmọifileupstream đã list.

Golden20 và selected5works/10evidence không đổi. [18 transport scenarios](../03-implementation-plan/01_G04B_FINAL_CORRECTIONS.md) và 54correctionvariants là currentacceptance.P1sourceoptionalworkRef/unmatched/schema cần versionedextension, không nhétfixtureGitHub/XLSXvàoP0CSV/JSONcontract.
