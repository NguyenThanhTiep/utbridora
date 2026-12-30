> **G0.4C — Approved corrections and planning baseline / 23-12-2026.** Current corrections and decisions are recorded in the G0.4C section at the end and in [implementation planning](../03-implementation-plan/README.md). Non-conflicting v1.2 content remains inherited; conflicting v1.2 statements are historical. Application/runtime verification: NOT_RUN.

# REST API contracts

| Thuộc tính | Giá trị |
|---|---|
| Document ID | DF-DOC-08 |
| Version / date | 1.2 / 23/12/2026 |
| Status | CURRENT_SPECIFICATION — G0.4B-R2 v1.2; RUNTIME_VERIFICATION = NOT_RUN |
| Purpose / scope | Nguồn chuẩn 10 HTTP operations, DTO, transaction và idempotency; PROPOSED_FOR_IMPLEMENTATION. |
| Approved baseline | G4AR1-DEC-001–008; USER_CONFIRMED, trừ DEC-004 là USER_CONFIRMED_AS_DESIGN_BASELINE |
| Related documents | [Điều hướng](README.md), [Approved baseline](01_APPROVED_DECISION_BASELINE.md), [RTM](15_REQUIREMENTS_TRACEABILITY_MATRIX.md) |
| Assumptions | NEEDS_RUNTIME_VERIFICATION: Gate A/B; mọi ngưỡng hiệu năng là DESIGN_TARGET_NOT_BENCHMARKED |

## 1. Inventory và trạng thái

Không operation mới nào đang hoạt động. Giữ đúng 3 families: 001–004 browser→UTB, 005–008 gateway→DF, 009–010 NiFi→DF. Không cộng 24 API gốc hoặc 9 API bổ sung R1 vào inventory này.

| API ID | Method | Exact path | Caller → receiver | Business purpose |
|---|---|---|---|---|
| DF-API-001 | GET | /api/v1/dataflow/work-preview | Browser → UTB gateway | Xem candidate/coverage/errors/history và command cần khôi phục |
| DF-API-002 | POST | /api/v1/dataflow/confirmations | Browser → UTB gateway | Preview và xác nhận cùng một confirmation plan |
| DF-API-003 | POST | /api/v1/dataflow/handoffs | Browser → UTB gateway | Chuyển snapshot đã xác nhận thành DRAFT qua canonical writer |
| DF-API-004 | POST | /api/v1/dataflow/refresh | Browser → UTB gateway | Đối soát receipt và cập nhật report/review đúng revision |
| DF-API-005 | GET | /internal/v1/work-previews | UTB gateway → DF backend | Đọc bounded candidate, errors, decision/report history và command binding |
| DF-API-006 | GET | /internal/v1/confirmed-snapshots/{id} | UTB gateway → DF backend | Đọc đúng frozen snapshot và command binding được phép |
| DF-API-007 | POST | /internal/v1/confirmations | UTB gateway → DF backend | Validate plan rồi atomic confirm decisions/snapshot |
| DF-API-008 | POST | /internal/v1/report-observations | UTB gateway → DF backend | Ghi delivery-command state và immutable report/review observations |
| DF-API-009 | POST | /internal/v1/raw-files:prepare | NiFi → DF backend | Lưu raw trước parse và trả lexical envelopes có manifest |
| DF-API-010 | POST | /internal/v1/ingest-chunks | NiFi → DF backend | Atomic validate/normalize/persist occurrences/results/receipt/counters |

## 2. Quy tắc wire chung

JSON UTF-8, unknown structural fields bị 400; UUID string 36 ký tự; integer versions trong [0, 9007199254740991], không float. Timestamps ISO8601 UTC, source timestamp giữ original offset. Required field null/missing invalid; optional null được phép đúng trường đã ghi, arrays mặc định [] nếu optional nhưng explicit null invalid. Strings trim/NFC theo từng contract, không tự truncate. Query/path invalid 400; business invalid 422. Response Cache-Control: no-store cho dữ liệu cá nhân.

Browser GET: session cookie ở UTB origin, Accept application/json, X-Correlation-Id optional UUID server tạo khi thiếu. Browser POST thêm existing CSRF header, Content-Type application/json; header CSRF name lấy từ auth/csrf hiện hữu, không giả tên deployment. Gateway service: Authorization với credential provisioned + X-Subject-Id/X-Case-Id/X-Term-Id/X-School-Id/X-Enterprise-Id/X-Context-Observed-At/X-Correlation-Id theo [security](06_AUTHENTICATION_AND_SECURITY.md). Không browser cookie forwarding. NiFi: service Authorization và X-Connection-Id/X-Correlation-Id; không actor header từ browser.

Idempotency-Key chỉ required ở các operation ghi đã chỉ rõ. Service credentials không có giá trị mẫu trong tài liệu. 401/403 từ existing security filter có thể dùng error shape UTB gốc; client adapter phải nhận được cả shape gốc và gateway error envelope, không sửa code gốc để đổi tên lỗi.

## 3. DTO dictionary chuẩn

| DTO / field | Type / required / bound | Validation / null / output semantics |
|---|---|---|
| Context caseId/weekStart | UUID/date, required | Monday, own case/term/org, overlap internship period; query không cấp quyền |
| Preview view | enum overview/evidence/report/history, optional | Một read model cùng tuần; current candidate từ 2 active full-week files, tối đa 400 occurrences; history dùng limit 1–100 mặc định 50/cursor opaque ≤256 cùng scope, response nextCursor/hasMore; không silent truncate hoặc endpoint ẩn |
| PreviewResponse | object required | case/week, versions, coverage, counters, works/results/error details, decision/sync history, currentSelection, commands, lastSuccessfulSyncAt nullable; original fields theo quyền; unknown/wrong subject errors chỉ code/locator/redacted values |
| ConfirmationRequest.mode | PREVIEW hoặc CONFIRM, required | Cùng confirmation workflow; PREVIEW không business write; CONFIRM atomic |
| expected version vector | object required | candidate/mapping/link/coverage integers; ruleVersion 1–64 chars; sourceVersions list ≤ 400 SOURCE_VERSION UUIDs; so với authoritative manifest, không tin client tự kê thiếu nguồn |
| proposal.links | array ≤ 200, optional [] | resultId/targetWorkId UUID, expectedWorkVersion integer, reason 1–500 code points; evidence cùng scope, chỉ active valid result |
| proposal.statusResolutions | array ≤ 200, optional [] | workId UUID, expectedWorkVersion, selectedStatus OPEN/IN_PROGRESS/DONE, reason 1–500; raw không đổi |
| proposal.selectionDecisions | array ≤ 400, optional [] | targetKind WORK/EVIDENCE, targetId UUID, decision EXCLUDE/RESTORE, expectedDecisionVersion, reason 1–500 |
| proposal.acknowledgedWarnings | array ≤ 100 string codes | Không được acknowledge để bỏ qua blocking error; không null |
| expectedProjection | REPORT_READY: object required khi CONFIRM; DECISION_ONLY: null required khi CONFIRM; optional ở PREVIEW | Bằng server-computed projection từ PREVIEW; khác trả 409 PREVIEW_MISMATCH, không ghi |
| ConfirmationResponse | object required | mode/state/snapshotKind/reportReady/projection/counts/blockingErrors/warnings; snapshotId/version null ở PREVIEW, required khi CONFIRMED hoặc DECISIONS_CONFIRMED |
| HandoffRequest | object required | case/week, commandId UUID, snapshotId UUID, snapshotVersion ≥ 1, action CREATE/UPDATE_DRAFT |
| Handoff target | targetReportId và expectedReportVersion | CREATE: cả hai null, canonical create không có version input. UPDATE_DRAFT: UUID + integer required, đúng report đã bind và content chưa sửa |
| HandoffResponse | object required | DELIVERED hoặc SYNC_PENDING/SYNC_FAILED; committed true/false/null; receipt chỉ khi có proof; URL nội bộ allowlist, không URL từ source |
| RefreshRequest | case/week/refreshId required | commandId/reportId/revisionNo/beforeRevisionNo nullable; exact DTO mục8, current authority; refreshId do gateway cấp nếu browser chưa có, giữ qua retry; không writer effect |
| RefreshResponse | object required | DTO mục8: comparison/current/history/historyComplete/nextBeforeRevisionNo, syncState/commitOutcome/revisionStatus/recovery và refreshId; không dùng top-level status |
| SnapshotResponse | object required | Frozen snapshotId/version/snapshotKind/reportReady/case/week/projection (null chỉ DECISION_ONLY)/selectedResultIds/selectedSourceVersions/inputVector/appliedVector/evidenceManifest/decisions/coverage/confirmedBy/confirmedAt; command bindings đọc theo quyền |
| ReportObservation.recordKind | enum COMMAND_REQUESTED/DELIVERY/CURRENT/SUBMITTED/REVIEW/SYNC_FAILURE | Discriminated body bên dưới; không dùng arbitrary event/action |
| COMMAND_REQUESTED dispatch metadata | dispatchAttempt integer 1–3; expectedCommandVersion integer ≥0, chỉ internal 008 | Gateway reserve logical attempt trước writer; initial attempt 1/version 0. Same attempt replay không tăng; next attempt cần CAS, quá 3 deny. Không nhận metadata này từ browser; không thuộc immutable payload hash |
| observationKey | ASCII string 1–180, required | Discriminated business key mục9; failure theo command hoặc refresh, không yêu cầu reportId; hash tách unique key |
| LexicalEnvelope metadata | schemaVersion, connectionId, runId, chunkSeq, chunkKey, ordinal, rawRef, locator, sourceRevision | UUIDs từ prepare, chunkSeq ≥ 0, ordinal 1-based, rawRef opaque ≤ 256; max 20/chunk; không dùng FlowFile UUID làm run identity |
| LexicalEnvelope.originalFields | Scalar lexical projection required | Chỉ source keys có native string/null; structured/number/boolean/missing giữ native tại raw/occurrence, không stringify. Không là bản sao đầy đủ JSON; mục10 |
| LexicalEnvelope.fields | Closed nullable-string lexical projection | Native string giữ nguyên; non-string/missing→null trên wire, native type/presence kiểm từ raw; NiFi chỉ đổi normalized |
| locator | kind CSV/JSON; logicalOrdinal/physicalStartLine/jsonPointer | CSV ordinal ≥ 1/start line ≥ 1; JSON pointer /records/N và index; các trường N/A null; rawRef và field path truy ngược được |
| ChunkReceipt | object ≤ 4 KiB | receiptId/kind/connection/run/seq/chunkKey/state/counters/runState; chỉ 2xx khi effect+receipt đã commit |
| Projection | completedWork, difficulties, nextPlan, evidenceFileIds | Limits 10000/5000/5000 Unicode code points; minimum 1/0/1; strings không null; ordered UUID list ≤ 20. Create files phải [] theo canonical policy |

Report limits: R1 G4AR1-EVD-047:17–23, EVD-048:19–49; ReportDtos đọc lại tại G0.4B:12–39/53–79. Không thêm provenance field ngoài ReportJson whitelist. Selected evidence manifest DF khác canonical file attachments; lineage text phải nằm trong length limit, quá giới hạn thì chặn, không truncate.

### ReportObservation discriminator

| Kind | Required typed content | Effect / constraint |
|---|---|---|
| COMMAND_REQUESTED | commandId, snapshotId/version, action, targetReportId/version nullable theo action, canonical command envelope được dựng từ snapshot/binding, không là field body bổ sung | Lưu REQUESTED trước UTB effect và allocate attempt metadata; unique commandId và scope+binding; cùng binding khác command trả 409 COMMAND_ALREADY_EXISTS, không writer lần hai |
| DELIVERY | commandId + complete delivery receipt/projection | Immutable delivery proof; command state cập nhật có điều kiện, không làm current report lùi |
| CURRENT | reportId/revisionNo/entityVersion/state/projection/source times | Mirror current watermark chỉ tăng; observation cũ giữ history |
| SUBMITTED | reportId/revisionNo/entityVersion/projection/submittedAt | Chỉ khi thực đọc source SUBMITTED, không bịa submitted version từ REVIEWED |
| REVIEW | reportId/revisionNo/entityVersion/projection/reviewer/comment/reviewedAt/submittedAt | Gateway bảo đảm consistent pair; thiếu version tại submit giữ unknown, không gán review cho snapshot cũ |
| SYNC_FAILURE | failureAnchor C/R, commandId hoặc refreshId đúng anchor; stage, logicalAttempt 1–3, errorCode, effectOutcome; reportId nullable | Key FAIL:C hoặc FAIL:R mục9, không làm lùi delivery/current watermark; không ghi projection giả |

Mỗi observation TX kiểm gateway/scope, key và payload. Ignore capturedAt/attempt correlation khi so same business observation; immutable source values khác dưới cùng key là conflict. Không ghi event bất kỳ không thuộc lifecycle này.

## 4. Chi tiết từng operation

Wire examples dưới đây là fixture nhỏ để minh họa contract, **không phải toàn bộ ground truth 20 occurrences**. Dataset đầy đủ ở [quality](10_DATA_QUALITY_AND_RECONCILIATION.md). GET examples là query/path object mô tả URL, không gửi JSON body.

### DF-API-001 — GET /api/v1/dataflow/work-preview

| Trường | Contract |
|---|---|
| Status / purpose | PROPOSED_FOR_IMPLEMENTATION; Xem candidate/coverage/errors/history và command cần khôi phục |
| Caller / receiver | Browser / UTB gateway |
| Authorization / headers | Current UTB session; self case + t3:workspace:read; common headers ở mục 2; không Idempotency-Key bắt buộc ngoài business key đã mô tả |
| Parameters | caseId UUID, weekStart date bắt buộc; view=overview/evidence/report/history mặc định overview; cursor/limit cho history |
| Request / response DTO | Không có body → PreviewResponse + scoped UTB target metadata nếu đọc được |
| Success / side effects | 200; dependency hiện lỗi rõ; Read-only local preflight kết thúc trước HTTP 005; không ghi quyết định |
| Transaction owner | Read-only local preflight kết thúc trước HTTP 005; không ghi quyết định |
| Idempotency / concurrency / retry | Không mutation/key; bounded manual retry; CAS/unique conflicts không tự sửa payload hoặc version; transient tối đa 3 attempts với key gốc |
| Error behavior | 400 malformed; 401/403/hidden 404 scope; 409 state/version/key/stale; 422 rules; 429 nếu admission limit; 503 dependency — chỉ mã thực áp dụng theo error catalogue |
| Audit | Scoped read/correlation theo privacy policy |
| FR / TC | DF-FR-001, DF-FR-007, DF-FR-009, DF-FR-012, DF-FR-016, DF-FR-019, DF-FR-024, DF-FR-026, DF-FR-027, DF-FR-029; DF-TC-038, DF-TC-039, DF-TC-040, DF-TC-050, DF-TC-051, DF-TC-052, DF-TC-053, DF-TC-049, DF-TC-058, DF-TC-019, DF-TC-034, DF-TC-061, DF-TC-036, DF-TC-037, DF-TC-065, DF-TC-008, DF-TC-009, DF-TC-010, DF-TC-011, DF-TC-012, DF-TC-013, DF-TC-017, DF-TC-025, DF-TC-029, DF-TC-031, DF-TC-067, DF-TC-046, DF-TC-056, DF-TC-068, DF-TC-015, DF-TC-059, DF-TC-071, DF-TC-072 |

Request example:

~~~json
{
  "query": {
    "caseId": "10000000-0000-4000-8000-000000000001",
    "weekStart": "2026-12-21",
    "view": "overview"
  }
}
~~~

Response example:

~~~json
{
  "caseId": "10000000-0000-4000-8000-000000000001",
  "weekStart": "2026-12-21",
  "candidateVersion": 3,
  "versions": {
    "candidateVersion": 3,
    "mappingVersion": 1,
    "linkVersion": 1,
    "ruleVersion": "dq-v1+projection-v1",
    "coverageVersion": 2,
    "sourceVersions": [
      "a1000000-0000-4000-8000-000000000042",
      "b1000000-0000-4000-8000-000000000042"
    ]
  },
  "coverage": {
    "A": "COMPLETE",
    "B": "COMPLETE"
  },
  "counters": {
    "inputOccurrences": 2,
    "acceptedSourceVersions": 2,
    "duplicates": 0,
    "invalid": 0,
    "distinctWorks": 1,
    "selectedWorks": 1,
    "selectedEvidence": 2,
    "conflictFlags": 2,
    "conflictGroups": 1
  },
  "works": [
    {
      "workId": "90000000-0000-4000-8000-000000000042",
      "workRef": "UTH-42",
      "title": "Xây dựng chức năng đăng nhập",
      "workVersion": 1,
      "statuses": [
        "DONE",
        "IN_PROGRESS"
      ],
      "evidenceCount": 2
    }
  ],
  "errors": [],
  "history": [],
  "commands": [],
  "lastSuccessfulSyncAt": null,
  "currentSelection": [
    {
      "targetKind": "EVIDENCE",
      "targetId": "a4000000-0000-4000-8000-000000000042",
      "selection": "INCLUDED",
      "decisionVersion": 0,
      "reason": null
    },
    {
      "targetKind": "EVIDENCE",
      "targetId": "b4000000-0000-4000-8000-000000000042",
      "selection": "INCLUDED",
      "decisionVersion": 0,
      "reason": null
    }
  ]
}
~~~

### DF-API-002 — POST /api/v1/dataflow/confirmations

| Trường | Contract |
|---|---|
| Status / purpose | PROPOSED_FOR_IMPLEMENTATION; Preview và xác nhận cùng một confirmation plan |
| Caller / receiver | Browser / UTB gateway |
| Authorization / headers | Session + CSRF + current student submission_write/self case; common headers ở mục 2; Idempotency-Key required khi CONFIRM |
| Parameters | Không path/query |
| Request / response DTO | ConfirmationRequest → ConfirmationResponse |
| Success / side effects | 200 PREVIEW; 201 CONFIRM mới hoặc 200 replay; Gateway không giữ TX khi HTTP 007; DF owns atomic CONFIRM |
| Transaction owner | Gateway không giữ TX khi HTTP 007; DF owns atomic CONFIRM |
| Idempotency / concurrency / retry | CONFIRM cần UUID Idempotency-Key; PREVIEW read-only không cần key; CAS/unique conflicts không tự sửa payload hoặc version; transient tối đa 3 attempts với key gốc |
| Error behavior | 400 malformed; 401/403/hidden 404 scope; 409 state/version/key/stale; 422 rules; 429 nếu admission limit; 503 dependency — chỉ mã thực áp dụng theo error catalogue |
| Audit | Effect event cùng local TX; denied/attempt/exhaust events tách business effect |
| FR / TC | DF-FR-007, DF-FR-009, DF-FR-010, DF-FR-011, DF-FR-013, DF-FR-014, DF-FR-015, DF-FR-029; DF-TC-039, DF-TC-050, DF-TC-051, DF-TC-052, DF-TC-053, DF-TC-054, DF-TC-055, DF-TC-056, DF-TC-057, DF-TC-059, DF-TC-060, DF-TC-015, DF-TC-071, DF-TC-072 |

Request example:

~~~json
{
  "caseId": "10000000-0000-4000-8000-000000000001",
  "weekStart": "2026-12-21",
  "mode": "PREVIEW",
  "expected": {
    "candidateVersion": 3,
    "mappingVersion": 1,
    "linkVersion": 1,
    "ruleVersion": "dq-v1+projection-v1",
    "coverageVersion": 2,
    "sourceVersions": [
      "a1000000-0000-4000-8000-000000000042",
      "b1000000-0000-4000-8000-000000000042"
    ]
  },
  "proposal": {
    "links": [],
    "statusResolutions": [
      {
        "workId": "90000000-0000-4000-8000-000000000042",
        "expectedWorkVersion": 1,
        "selectedStatus": "IN_PROGRESS",
        "reason": "Đã rà soát hai nguồn cùng tuần; dùng trạng thái đang thực hiện."
      }
    ],
    "selectionDecisions": [],
    "acknowledgedWarnings": []
  },
  "expectedProjection": {
    "completedWork": "UTH-42 — Xây dựng chức năng đăng nhập: Đang thực hiện; đã đối soát DONE/IN_PROGRESS. Minh chứng: Journal J42 r1, journal.csv row 2; Task T42 r1, tasks.json /records/0; thu thập 23/12/2026 10:55 +07.",
    "difficulties": "Trạng thái UTH-42 khác nhau giữa hai nguồn; đã chọn IN_PROGRESS sau khi rà soát.",
    "nextPlan": "Gợi ý để sinh viên kiểm tra: Tiếp tục UTH-42 — Xây dựng chức năng đăng nhập.",
    "evidenceFileIds": []
  }
}
~~~

Response example:

~~~json
{
  "mode": "PREVIEW",
  "state": "READY",
  "snapshotId": null,
  "snapshotVersion": null,
  "projection": {
    "completedWork": "UTH-42 — Xây dựng chức năng đăng nhập: Đang thực hiện; đã đối soát DONE/IN_PROGRESS. Minh chứng: Journal J42 r1, journal.csv row 2; Task T42 r1, tasks.json /records/0; thu thập 23/12/2026 10:55 +07.",
    "difficulties": "Trạng thái UTH-42 khác nhau giữa hai nguồn; đã chọn IN_PROGRESS sau khi rà soát.",
    "nextPlan": "Gợi ý để sinh viên kiểm tra: Tiếp tục UTH-42 — Xây dựng chức năng đăng nhập.",
    "evidenceFileIds": []
  },
  "selectedWorkCount": 1,
  "selectedEvidenceCount": 2,
  "blockingErrors": [],
  "warnings": [],
  "snapshotKind": "REPORT_READY",
  "reportReady": true
}
~~~

### DF-API-003 — POST /api/v1/dataflow/handoffs

| Trường | Contract |
|---|---|
| Status / purpose | PROPOSED_FOR_IMPLEMENTATION; Chuyển snapshot đã xác nhận thành DRAFT qua canonical writer |
| Caller / receiver | Browser / UTB gateway |
| Authorization / headers | Session + CSRF; current own case/report; guard lại sau HTTP; common headers ở mục 2; Idempotency-Key = commandId |
| Parameters | Không path/query |
| Request / response DTO | HandoffRequest → HandoffResponse |
| Success / side effects | 201 create; 200 update/replay; 202 committed nhưng mirror pending; 008 COMMAND_REQUESTED durable → 006 snapshot → fresh guards → UTB local ledger+writer TX → 008 DELIVERY ngoài TX |
| Transaction owner | 008 COMMAND_REQUESTED durable → 006 snapshot → fresh guards → UTB local ledger+writer TX → 008 DELIVERY ngoài TX |
| Idempotency / concurrency / retry | Idempotency-Key bằng commandId; payload bind bất biến; không đổi key sau timeout; CAS/unique conflicts không tự sửa payload hoặc version; transient tối đa 3 attempts với key gốc |
| Error behavior | 400 malformed; 401/403/hidden 404 scope; 409 state/version/key/stale; 422 rules; 429 nếu admission limit; 503 dependency — chỉ mã thực áp dụng theo error catalogue |
| Audit | Effect event cùng local TX; denied/attempt/exhaust events tách business effect |
| FR / TC | DF-FR-016, DF-FR-017, DF-FR-018, DF-FR-019, DF-FR-029; DF-TC-019, DF-TC-034, DF-TC-061, DF-TC-062, DF-TC-063, DF-TC-004, DF-TC-005, DF-TC-014, DF-TC-064, DF-TC-036, DF-TC-037, DF-TC-065, DF-TC-015, DF-TC-059, DF-TC-071, DF-TC-072 |

Request example:

~~~json
{
  "caseId": "10000000-0000-4000-8000-000000000001",
  "weekStart": "2026-12-21",
  "commandId": "30000000-0000-4000-8000-000000000001",
  "snapshotId": "20000000-0000-4000-8000-000000000001",
  "snapshotVersion": 1,
  "action": "CREATE",
  "targetReportId": null,
  "expectedReportVersion": null
}
~~~

Response example:

~~~json
{
  "status": "DELIVERED",
  "committed": true,
  "receipt": {
    "commandId": "30000000-0000-4000-8000-000000000001",
    "snapshotId": "20000000-0000-4000-8000-000000000001",
    "snapshotVersion": 1,
    "reportId": "40000000-0000-4000-8000-000000000001",
    "caseId": "10000000-0000-4000-8000-000000000001",
    "weekStart": "2026-12-21",
    "revisionNo": 1,
    "entityVersion": 1,
    "reportState": "DRAFT",
    "projection": {
      "completedWork": "UTH-42 — Xây dựng chức năng đăng nhập: Đang thực hiện; đã đối soát DONE/IN_PROGRESS. Minh chứng: Journal J42 r1, journal.csv row 2; Task T42 r1, tasks.json /records/0; thu thập 23/12/2026 10:55 +07.",
      "difficulties": "Trạng thái UTH-42 khác nhau giữa hai nguồn; đã chọn IN_PROGRESS sau khi rà soát.",
      "nextPlan": "Gợi ý để sinh viên kiểm tra: Tiếp tục UTH-42 — Xây dựng chức năng đăng nhập.",
      "evidenceFileIds": []
    },
    "receiptRecordedAt": "2026-12-23T04:00:00Z"
  },
  "reportUrl": "/thuc-tap/bao-cao-danh-gia"
}
~~~

### DF-API-004 — POST /api/v1/dataflow/refresh

| Trường | Contract |
|---|---|
| Status / purpose | PROPOSED_FOR_IMPLEMENTATION; Đối soát receipt và cập nhật report/review đúng revision |
| Caller / receiver | Browser / UTB gateway |
| Authorization / headers | Session + CSRF; current scoped report read, không cấp write bằng refresh; common headers ở mục 2; không Idempotency-Key bắt buộc ngoài business key đã mô tả |
| Parameters | Không path/query |
| Request / response DTO | RefreshRequest → RefreshResponse |
| Success / side effects | 200 result; 202 sync pending; 503 chưa thể đối soát; Local scoped reads/ledger lookup kết thúc trước HTTP 008; tuyệt đối không gọi writer |
| Transaction owner | Local scoped reads/ledger lookup kết thúc trước HTTP 008; tuyệt đối không gọi writer |
| Idempotency / concurrency / retry | Read-only UTB; DF observation dedupe theo sync key; không tạo command; CAS/unique conflicts không tự sửa payload hoặc version; transient tối đa 3 attempts với key gốc |
| Error behavior | 400 malformed; 401/403/hidden 404 scope; 409 state/version/key/stale; 422 rules; 429 nếu admission limit; 503 dependency — chỉ mã thực áp dụng theo error catalogue |
| Audit | Effect event cùng local TX; denied/attempt/exhaust events tách business effect |
| FR / TC | DF-FR-018, DF-FR-019, DF-FR-023, DF-FR-024, DF-FR-029; DF-TC-004, DF-TC-005, DF-TC-014, DF-TC-064, DF-TC-034, DF-TC-036, DF-TC-037, DF-TC-061, DF-TC-065, DF-TC-007, DF-TC-011, DF-TC-013, DF-TC-016, DF-TC-066, DF-TC-008, DF-TC-009, DF-TC-010, DF-TC-012, DF-TC-017, DF-TC-015, DF-TC-059, DF-TC-071, DF-TC-072 |

Request example:

~~~json
{
  "caseId": "10000000-0000-4000-8000-000000000001",
  "weekStart": "2026-12-21",
  "refreshId": "90000000-0000-4000-8000-000000000001",
  "commandId": "30000000-0000-4000-8000-000000000001",
  "reportId": "40000000-0000-4000-8000-000000000001",
  "revisionNo": null,
  "beforeRevisionNo": null
}
~~~

Response example:

~~~json
{
  "refreshId": "90000000-0000-4000-8000-000000000001",
  "comparison": "SAME_CONTENT",
  "current": {
    "reportId": "40000000-0000-4000-8000-000000000001",
    "revisionNo": 1,
    "entityVersion": 3,
    "state": "REVIEWED",
    "projection": {
      "completedWork": "UTH-42 — Xây dựng chức năng đăng nhập: Đang thực hiện; đã đối soát DONE/IN_PROGRESS. Minh chứng: Journal J42 r1, journal.csv row 2; Task T42 r1, tasks.json /records/0; thu thập 23/12/2026 10:55 +07.",
      "difficulties": "Trạng thái UTH-42 khác nhau giữa hai nguồn; đã chọn IN_PROGRESS sau khi rà soát.",
      "nextPlan": "Gợi ý để sinh viên kiểm tra: Tiếp tục UTH-42 — Xây dựng chức năng đăng nhập.",
      "evidenceFileIds": []
    },
    "review": {
      "comment": "Cần bổ sung kết quả kiểm thử.",
      "reviewedAt": "2026-12-23T05:00:00Z"
    }
  },
  "history": [
    {
      "reportId": "40000000-0000-4000-8000-000000000001",
      "revisionNo": 1,
      "entityVersion": 3,
      "state": "REVIEWED",
      "projection": {
        "completedWork": "UTH-42 — Xây dựng chức năng đăng nhập: Đang thực hiện; đã đối soát DONE/IN_PROGRESS. Minh chứng: Journal J42 r1, journal.csv row 2; Task T42 r1, tasks.json /records/0; thu thập 23/12/2026 10:55 +07.",
        "difficulties": "Trạng thái UTH-42 khác nhau giữa hai nguồn; đã chọn IN_PROGRESS sau khi rà soát.",
        "nextPlan": "Gợi ý để sinh viên kiểm tra: Tiếp tục UTH-42 — Xây dựng chức năng đăng nhập.",
        "evidenceFileIds": []
      },
      "review": {
        "comment": "Cần bổ sung kết quả kiểm thử.",
        "reviewedAt": "2026-12-23T05:00:00Z"
      },
      "comparison": "SAME_CONTENT"
    }
  ],
  "lastSuccessfulSyncAt": "2026-12-23T05:01:00Z",
  "historyComplete": true,
  "nextBeforeRevisionNo": null,
  "syncState": "SYNCED",
  "commitOutcome": "COMMITTED",
  "revisionStatus": "CURRENT",
  "recovery": {
    "commandId": "30000000-0000-4000-8000-000000000001",
    "commandState": "DELIVERED",
    "observedAt": "2026-12-23T05:01:00Z",
    "retryEligible": false,
    "reasonCode": "ALREADY_COMMITTED"
  }
}
~~~

### DF-API-005 — GET /internal/v1/work-previews

| Trường | Contract |
|---|---|
| Status / purpose | PROPOSED_FOR_IMPLEMENTATION; Đọc bounded candidate, errors, decision/report history và command binding |
| Caller / receiver | UTB gateway / DF backend |
| Authorization / headers | Gateway principal + verified scope headers + fixed allowlist; common headers ở mục 2; không Idempotency-Key bắt buộc ngoài business key đã mô tả |
| Parameters | caseId, weekStart, view/cursor/limit như 001 |
| Request / response DTO | Không có body → PreviewResponse |
| Success / side effects | 200; DF read-only snapshot; không live UTB lookup hoặc persist decision |
| Transaction owner | DF read-only snapshot; không live UTB lookup hoặc persist decision |
| Idempotency / concurrency / retry | Không mutation/key; CAS/unique conflicts không tự sửa payload hoặc version; transient tối đa 3 attempts với key gốc |
| Error behavior | 400 malformed; 401/403/hidden 404 scope; 409 state/version/key/stale; 422 rules; 429 nếu admission limit; 503 dependency — chỉ mã thực áp dụng theo error catalogue |
| Audit | Scoped read/correlation theo privacy policy |
| FR / TC | DF-FR-001, DF-FR-007, DF-FR-009, DF-FR-012, DF-FR-016, DF-FR-019, DF-FR-024, DF-FR-026, DF-FR-027; DF-TC-038, DF-TC-039, DF-TC-040, DF-TC-050, DF-TC-051, DF-TC-052, DF-TC-053, DF-TC-049, DF-TC-058, DF-TC-019, DF-TC-034, DF-TC-061, DF-TC-036, DF-TC-037, DF-TC-065, DF-TC-008, DF-TC-009, DF-TC-010, DF-TC-011, DF-TC-012, DF-TC-013, DF-TC-017, DF-TC-025, DF-TC-029, DF-TC-031, DF-TC-067, DF-TC-046, DF-TC-056, DF-TC-068 |

Request example:

~~~json
{
  "query": {
    "caseId": "10000000-0000-4000-8000-000000000001",
    "weekStart": "2026-12-21",
    "view": "evidence"
  }
}
~~~

Response example:

~~~json
{
  "caseId": "10000000-0000-4000-8000-000000000001",
  "weekStart": "2026-12-21",
  "candidateVersion": 3,
  "versions": {
    "candidateVersion": 3,
    "mappingVersion": 1,
    "linkVersion": 1,
    "ruleVersion": "dq-v1+projection-v1",
    "coverageVersion": 2,
    "sourceVersions": [
      "a1000000-0000-4000-8000-000000000042",
      "b1000000-0000-4000-8000-000000000042"
    ]
  },
  "coverage": {
    "A": "COMPLETE",
    "B": "COMPLETE"
  },
  "counters": {
    "inputOccurrences": 2,
    "acceptedSourceVersions": 2,
    "duplicates": 0,
    "invalid": 0,
    "distinctWorks": 1,
    "selectedWorks": 1,
    "selectedEvidence": 2,
    "conflictFlags": 2,
    "conflictGroups": 1
  },
  "works": [
    {
      "workId": "90000000-0000-4000-8000-000000000042",
      "workRef": "UTH-42",
      "title": "Xây dựng chức năng đăng nhập",
      "workVersion": 1,
      "statuses": [
        "DONE",
        "IN_PROGRESS"
      ],
      "evidenceCount": 2
    }
  ],
  "errors": [],
  "history": [],
  "commands": [],
  "lastSuccessfulSyncAt": null,
  "currentSelection": [
    {
      "targetKind": "EVIDENCE",
      "targetId": "a4000000-0000-4000-8000-000000000042",
      "selection": "INCLUDED",
      "decisionVersion": 0,
      "reason": null
    },
    {
      "targetKind": "EVIDENCE",
      "targetId": "b4000000-0000-4000-8000-000000000042",
      "selection": "INCLUDED",
      "decisionVersion": 0,
      "reason": null
    }
  ]
}
~~~

### DF-API-006 — GET /internal/v1/confirmed-snapshots/{id}

| Trường | Contract |
|---|---|
| Status / purpose | PROPOSED_FOR_IMPLEMENTATION; Đọc đúng frozen snapshot và command binding được phép |
| Caller / receiver | UTB gateway / DF backend |
| Authorization / headers | Gateway principal + current verified scope; snapshot phải cùng subject/case/term/week; common headers ở mục 2; không Idempotency-Key bắt buộc ngoài business key đã mô tả |
| Parameters | id UUID; không query |
| Request / response DTO | Không có body → SnapshotResponse |
| Success / side effects | 200 hoặc hidden 404; DF read-only; không đổi snapshot hoặc authorization state |
| Transaction owner | DF read-only; không đổi snapshot hoặc authorization state |
| Idempotency / concurrency / retry | Retry read có quyền; không tự chuyển sang latest snapshot; CAS/unique conflicts không tự sửa payload hoặc version; transient tối đa 3 attempts với key gốc |
| Error behavior | 400 malformed; 401/403/hidden 404 scope; 409 state/version/key/stale; 422 rules; 429 nếu admission limit; 503 dependency — chỉ mã thực áp dụng theo error catalogue |
| Audit | Scoped read/correlation theo privacy policy |
| FR / TC | DF-FR-016, DF-FR-017, DF-FR-018; DF-TC-019, DF-TC-034, DF-TC-061, DF-TC-062, DF-TC-063, DF-TC-004, DF-TC-005, DF-TC-014, DF-TC-064 |

Request example:

~~~json
{
  "path": {
    "id": "20000000-0000-4000-8000-000000000001"
  }
}
~~~

Response example:

~~~json
{
  "snapshotId": "20000000-0000-4000-8000-000000000001",
  "snapshotVersion": 1,
  "caseId": "10000000-0000-4000-8000-000000000001",
  "weekStart": "2026-12-21",
  "projection": {
    "completedWork": "UTH-42 — Xây dựng chức năng đăng nhập: Đang thực hiện; đã đối soát DONE/IN_PROGRESS. Minh chứng: Journal J42 r1, journal.csv row 2; Task T42 r1, tasks.json /records/0; thu thập 23/12/2026 10:55 +07.",
    "difficulties": "Trạng thái UTH-42 khác nhau giữa hai nguồn; đã chọn IN_PROGRESS sau khi rà soát.",
    "nextPlan": "Gợi ý để sinh viên kiểm tra: Tiếp tục UTH-42 — Xây dựng chức năng đăng nhập.",
    "evidenceFileIds": []
  },
  "selectedSourceVersions": [
    "a1000000-0000-4000-8000-000000000042",
    "b1000000-0000-4000-8000-000000000042"
  ],
  "confirmedAt": "2026-12-23T03:59:00Z",
  "commands": [
    {
      "commandId": "30000000-0000-4000-8000-000000000001",
      "action": "CREATE",
      "expectedReportVersion": null,
      "state": "REQUESTED"
    }
  ],
  "inputVector": {
    "candidateVersion": 3,
    "mappingVersion": 1,
    "linkVersion": 1,
    "ruleVersion": "dq-v1+projection-v1",
    "coverageVersion": 2,
    "sourceVersions": [
      "a1000000-0000-4000-8000-000000000042",
      "b1000000-0000-4000-8000-000000000042"
    ]
  },
  "appliedVector": {
    "candidateVersion": 4,
    "mappingVersion": 1,
    "linkVersion": 2,
    "ruleVersion": "dq-v1+projection-v1",
    "coverageVersion": 2,
    "sourceVersions": [
      "a1000000-0000-4000-8000-000000000042",
      "b1000000-0000-4000-8000-000000000042"
    ]
  },
  "coverage": {
    "A": "COMPLETE",
    "B": "COMPLETE"
  },
  "confirmedBy": "01000000-0000-4000-8000-000000000001",
  "selectedResultIds": [
    "a4000000-0000-4000-8000-000000000042",
    "b4000000-0000-4000-8000-000000000042"
  ],
  "evidenceManifest": [
    {
      "resultId": "a4000000-0000-4000-8000-000000000042",
      "sourceVersionId": "a1000000-0000-4000-8000-000000000042",
      "selectedOccurrenceId": "a2000000-0000-4000-8000-000000000042",
      "connectionId": "60000000-0000-4000-8000-000000000001",
      "rawFileId": "a3000000-0000-4000-8000-000000000001",
      "rawRef": "raw:demo-journal-g01",
      "fileGeneration": "a5000000-0000-4000-8000-000000000001",
      "displayName": "journal.csv",
      "originalLocator": {
        "kind": "CSV",
        "logicalOrdinal": 1,
        "physicalStartLine": 2,
        "displayRow": 2
      },
      "sourceRevision": "1",
      "sourceUpdatedAt": "2026-12-22T03:00:00Z",
      "collectedAt": "2026-12-23T03:55:00Z",
      "processingSignature": "schema1/nifi-v1/dq-v1",
      "mappingVersion": 1,
      "linkVersion": 2
    },
    {
      "resultId": "b4000000-0000-4000-8000-000000000042",
      "sourceVersionId": "b1000000-0000-4000-8000-000000000042",
      "selectedOccurrenceId": "b2000000-0000-4000-8000-000000000042",
      "connectionId": "60000000-0000-4000-8000-000000000002",
      "rawFileId": "b3000000-0000-4000-8000-000000000001",
      "rawRef": "raw:demo-tasks-g01",
      "fileGeneration": "b5000000-0000-4000-8000-000000000001",
      "displayName": "tasks.json",
      "originalLocator": {
        "kind": "JSON",
        "jsonPointer": "/records/0",
        "recordIndex": 0
      },
      "sourceRevision": "1",
      "sourceUpdatedAt": "2026-12-22T03:00:00Z",
      "collectedAt": "2026-12-23T03:55:00Z",
      "processingSignature": "schema1/nifi-v1/dq-v1",
      "mappingVersion": 1,
      "linkVersion": 2
    }
  ],
  "decisions": {
    "inputPlan": {
      "links": [],
      "statusResolutions": [
        {
          "workId": "90000000-0000-4000-8000-000000000042",
          "expectedWorkVersion": 1,
          "selectedStatus": "IN_PROGRESS",
          "reason": "Đã rà soát hai nguồn cùng tuần; dùng trạng thái đang thực hiện."
        }
      ],
      "selectionDecisions": [],
      "acknowledgedWarnings": []
    },
    "selectionEvents": []
  },
  "snapshotKind": "REPORT_READY",
  "reportReady": true
}
~~~

### DF-API-007 — POST /internal/v1/confirmations

| Trường | Contract |
|---|---|
| Status / purpose | PROPOSED_FOR_IMPLEMENTATION; Validate plan rồi atomic confirm decisions/snapshot |
| Caller / receiver | UTB gateway / DF backend |
| Authorization / headers | Gateway principal; verified SV scope/write assertion hiện hành; common headers ở mục 2; Idempotency-Key required khi CONFIRM |
| Parameters | Không path/query |
| Request / response DTO | ConfirmationRequest → ConfirmationResponse |
| Success / side effects | 200 PREVIEW; 201 CONFIRM; 200 replay; PREVIEW read-only; CONFIRM lock connection/candidate, CAS, decisions+snapshot+audit cùng DF TX |
| Transaction owner | PREVIEW read-only; CONFIRM lock connection/candidate, CAS, decisions+snapshot+audit cùng DF TX |
| Idempotency / concurrency / retry | UUID Idempotency-Key cho CONFIRM; lưu trong snapshot, hash ngoài unique key; CAS/unique conflicts không tự sửa payload hoặc version; transient tối đa 3 attempts với key gốc |
| Error behavior | 400 malformed; 401/403/hidden 404 scope; 409 state/version/key/stale; 422 rules; 429 nếu admission limit; 503 dependency — chỉ mã thực áp dụng theo error catalogue |
| Audit | Effect event cùng local TX; denied/attempt/exhaust events tách business effect |
| FR / TC | DF-FR-007, DF-FR-009, DF-FR-010, DF-FR-011, DF-FR-013, DF-FR-014, DF-FR-015; DF-TC-039, DF-TC-050, DF-TC-051, DF-TC-052, DF-TC-053, DF-TC-054, DF-TC-055, DF-TC-056, DF-TC-057, DF-TC-059, DF-TC-060, DF-TC-015 |

Request example:

~~~json
{
  "caseId": "10000000-0000-4000-8000-000000000001",
  "weekStart": "2026-12-21",
  "mode": "CONFIRM",
  "expected": {
    "candidateVersion": 3,
    "mappingVersion": 1,
    "linkVersion": 1,
    "ruleVersion": "dq-v1+projection-v1",
    "coverageVersion": 2,
    "sourceVersions": [
      "a1000000-0000-4000-8000-000000000042",
      "b1000000-0000-4000-8000-000000000042"
    ]
  },
  "proposal": {
    "links": [],
    "statusResolutions": [
      {
        "workId": "90000000-0000-4000-8000-000000000042",
        "expectedWorkVersion": 1,
        "selectedStatus": "IN_PROGRESS",
        "reason": "Đã rà soát hai nguồn cùng tuần; dùng trạng thái đang thực hiện."
      }
    ],
    "selectionDecisions": [],
    "acknowledgedWarnings": []
  },
  "expectedProjection": {
    "completedWork": "UTH-42 — Xây dựng chức năng đăng nhập: Đang thực hiện; đã đối soát DONE/IN_PROGRESS. Minh chứng: Journal J42 r1, journal.csv row 2; Task T42 r1, tasks.json /records/0; thu thập 23/12/2026 10:55 +07.",
    "difficulties": "Trạng thái UTH-42 khác nhau giữa hai nguồn; đã chọn IN_PROGRESS sau khi rà soát.",
    "nextPlan": "Gợi ý để sinh viên kiểm tra: Tiếp tục UTH-42 — Xây dựng chức năng đăng nhập.",
    "evidenceFileIds": []
  }
}
~~~

Response example:

~~~json
{
  "mode": "CONFIRM",
  "state": "CONFIRMED",
  "snapshotId": "20000000-0000-4000-8000-000000000001",
  "snapshotVersion": 1,
  "projection": {
    "completedWork": "UTH-42 — Xây dựng chức năng đăng nhập: Đang thực hiện; đã đối soát DONE/IN_PROGRESS. Minh chứng: Journal J42 r1, journal.csv row 2; Task T42 r1, tasks.json /records/0; thu thập 23/12/2026 10:55 +07.",
    "difficulties": "Trạng thái UTH-42 khác nhau giữa hai nguồn; đã chọn IN_PROGRESS sau khi rà soát.",
    "nextPlan": "Gợi ý để sinh viên kiểm tra: Tiếp tục UTH-42 — Xây dựng chức năng đăng nhập.",
    "evidenceFileIds": []
  },
  "selectedWorkCount": 1,
  "selectedEvidenceCount": 2,
  "blockingErrors": [],
  "warnings": [],
  "snapshotKind": "REPORT_READY",
  "reportReady": true
}
~~~

### DF-API-008 — POST /internal/v1/report-observations

| Trường | Contract |
|---|---|
| Status / purpose | PROPOSED_FOR_IMPLEMENTATION; Ghi delivery-command state và immutable report/review observations |
| Caller / receiver | UTB gateway / DF backend |
| Authorization / headers | Gateway principal + verified actor/case/week, không role từ browser; common headers ở mục 2; không Idempotency-Key bắt buộc ngoài business key đã mô tả |
| Parameters | Không path/query |
| Request / response DTO | ReportObservation discriminator contract → ObservationReceipt |
| Success / side effects | 201 mới hoặc 200 same observation; 409 khác payload/binding; DF TX cho một observation/command; không UTB writer hoặc callback |
| Transaction owner | DF TX cho một observation/command; không UTB writer hoặc callback |
| Idempotency / concurrency / retry | Business observationKey/sync_key deterministic, hash riêng; capturedAt không tạo key mới; CAS/unique conflicts không tự sửa payload hoặc version; transient tối đa 3 attempts với key gốc |
| Error behavior | 400 malformed; 401/403/hidden 404 scope; 409 state/version/key/stale; 422 rules; 429 nếu admission limit; 503 dependency — chỉ mã thực áp dụng theo error catalogue |
| Audit | Effect event cùng local TX; denied/attempt/exhaust events tách business effect |
| FR / TC | DF-FR-016, DF-FR-017, DF-FR-018, DF-FR-019, DF-FR-023, DF-FR-024; DF-TC-019, DF-TC-034, DF-TC-061, DF-TC-062, DF-TC-063, DF-TC-004, DF-TC-005, DF-TC-014, DF-TC-064, DF-TC-036, DF-TC-037, DF-TC-065, DF-TC-007, DF-TC-011, DF-TC-013, DF-TC-016, DF-TC-066, DF-TC-008, DF-TC-009, DF-TC-010, DF-TC-012, DF-TC-017 |

Request example:

~~~json
{
  "recordKind": "DELIVERY",
  "observationKey": "DELIVERY:30000000-0000-4000-8000-000000000001",
  "caseId": "10000000-0000-4000-8000-000000000001",
  "weekStart": "2026-12-21",
  "commandId": "30000000-0000-4000-8000-000000000001",
  "delivery": {
    "commandId": "30000000-0000-4000-8000-000000000001",
    "snapshotId": "20000000-0000-4000-8000-000000000001",
    "snapshotVersion": 1,
    "reportId": "40000000-0000-4000-8000-000000000001",
    "caseId": "10000000-0000-4000-8000-000000000001",
    "weekStart": "2026-12-21",
    "revisionNo": 1,
    "entityVersion": 1,
    "reportState": "DRAFT",
    "projection": {
      "completedWork": "UTH-42 — Xây dựng chức năng đăng nhập: Đang thực hiện; đã đối soát DONE/IN_PROGRESS. Minh chứng: Journal J42 r1, journal.csv row 2; Task T42 r1, tasks.json /records/0; thu thập 23/12/2026 10:55 +07.",
      "difficulties": "Trạng thái UTH-42 khác nhau giữa hai nguồn; đã chọn IN_PROGRESS sau khi rà soát.",
      "nextPlan": "Gợi ý để sinh viên kiểm tra: Tiếp tục UTH-42 — Xây dựng chức năng đăng nhập.",
      "evidenceFileIds": []
    },
    "receiptRecordedAt": "2026-12-23T04:00:00Z"
  },
  "capturedAt": "2026-12-23T04:00:01Z"
}
~~~

Response example:

~~~json
{
  "observationKey": "DELIVERY:30000000-0000-4000-8000-000000000001",
  "state": "RECORDED",
  "commandId": "30000000-0000-4000-8000-000000000001"
}
~~~

### DF-API-009 — POST /internal/v1/raw-files:prepare

**Hiệu chỉnh G3A-FIX03 ngày26/12/2026:** [G3A-FIX03-DEC-001 USER_CONFIRMED](../03-implementation-plan/00_APPROVED_IMPLEMENTATION_BASELINE.md#g3a-fix03-receipt-policy) quy định replay PREPARE normal/file-error/empty có cửa sổ cố định14×24h từ committed_at của chính receipt, UTC/DATETIME(6). Còn hạn giữ hợp đồng200 same-prepare/422 same-file-error và body gốc; tại/sau expiresAt trả409 `DF_MISSING_CONTENT`, reason `RECEIPT_EXPIRED`, retryable=false, no-store, không cached success payload. Current auth/connection/ROOT/run/immutable metadata/hash/raw proof được kiểm trước expiry; sai bytes/binding giữ lỗi hiện hành, không lộ tuổi receipt cho actor sai quyền. Hết hạn không tạo lại raw/run/generation/receipt, không gia hạn, không audit/counter/access timestamp mới. Không có TTL runtime hoặc clock từ request; timestamp hỏng fail-closed theo integrity contract. Không thay lifecycle/retention vật lý của raw.

| Trường | Contract |
|---|---|
| Status / purpose | PROPOSED_FOR_IMPLEMENTATION; Lưu raw trước parse và trả lexical envelopes có manifest |
| Caller / receiver | NiFi / DF backend |
| Authorization / headers | NiFi principal + allowed connection; không nhận browser actor; common headers ở mục 2; Idempotency-Key = fileGeneration; raw metadata headers mục 5 |
| Parameters | Không path/query; metadata trong headers đã định nghĩa |
| Request / response DTO | Raw binary UTF-8; application/octet-stream → LexicalEnvelope[]; run/record/chunk metadata trong từng envelope |
| Success / side effects | 201 prepared mới; 200 same prepare; 422 durable file error; Immutable raw write trước metadata/manifest/PREPARE receipt commit; orphan bytes sau rollback không là business effect |
| Transaction owner | Immutable raw write trước metadata/manifest/PREPARE receipt commit; orphan bytes sau rollback không là business effect |
| Idempotency / concurrency / retry | Idempotency-Key=fileGeneration UUID; cùng generation khác bytes conflict; CAS/unique conflicts không tự sửa payload hoặc version; transient tối đa 3 attempts với key gốc |
| Error behavior | 400 malformed; 401/403/hidden 404 scope; 409 state/version/key/stale; 422 rules; 429 nếu admission limit; 503 dependency — chỉ mã thực áp dụng theo error catalogue |
| Audit | Effect event cùng local TX; denied/attempt/exhaust events tách business effect |
| FR / TC | DF-FR-002, DF-FR-003, DF-FR-004, DF-FR-005, DF-FR-007, DF-FR-008, DF-FR-025, DF-FR-026, DF-FR-028, DF-FR-030; DF-TC-041, DF-TC-042, DF-TC-043, DF-TC-044, DF-TC-045, DF-TC-046, DF-TC-047, DF-TC-039, DF-TC-050, DF-TC-051, DF-TC-018, DF-TC-026, DF-TC-049, DF-TC-019, DF-TC-020, DF-TC-021, DF-TC-022, DF-TC-023, DF-TC-024, DF-TC-025, DF-TC-031, DF-TC-032, DF-TC-033, DF-TC-029, DF-TC-067, DF-TC-069, DF-TC-070, DF-TC-073 |

Raw request example, Content-Type: application/octet-stream:

~~~csv
schemaVersion,journalId,studentRef,workDate,workRef,title,declaredStatus,updatedAt,sourceRevision
1,J42,AN01,2026-12-22,UTH-42,Xây dựng chức năng đăng nhập,DONE,2026-12-22T10:00:00+07:00,1
~~~

Response example:

~~~json
[
  {
    "schemaVersion": "1",
    "connectionId": "60000000-0000-4000-8000-000000000001",
    "runId": "50000000-0000-4000-8000-000000000001",
    "chunkSeq": 0,
    "chunkKey": "70000000-0000-4000-8000-000000000001",
    "ordinal": 1,
    "rawRef": "raw:demo-journal-g01",
    "locator": {
      "kind": "CSV",
      "logicalOrdinal": 1,
      "physicalStartLine": 2,
      "jsonPointer": null
    },
    "sourceRevision": "1",
    "fields": {
      "externalId": "J42",
      "studentRef": "AN01",
      "workRef": "UTH-42",
      "title": "Xây dựng chức năng đăng nhập",
      "status": "DONE",
      "workDate": "2026-12-22",
      "updatedAt": "2026-12-22T10:00:00+07:00"
    },
    "normalized": {
      "title": null,
      "status": null
    },
    "originalFields": {
      "schemaVersion": "1",
      "journalId": "J42",
      "studentRef": "AN01",
      "workDate": "2026-12-22",
      "workRef": "UTH-42",
      "title": "Xây dựng chức năng đăng nhập",
      "declaredStatus": "DONE",
      "updatedAt": "2026-12-22T10:00:00+07:00",
      "sourceRevision": "1"
    }
  }
]
~~~

### DF-API-010 — POST /internal/v1/ingest-chunks

**Hiệu chỉnh F02 G3A-FIX03 ngày26/12/2026:** cửa sổ [cố định14ngày](../03-implementation-plan/00_APPROVED_IMPLEMENTATION_BASELINE.md#g3a-fix03-receipt-policy) chỉ áp dụng khi CHUNK replay receipt đã có. Sau current auth/ROOT/run/binding/hash/proof, `now < committed_atUTC+14×24h` trả original receipt200, kể cả original PARTIAL sau current COMPLETE; tại/sau biên409 `DF_MISSING_CONTENT`/`RECEIPT_EXPIRED`, retryable=false, không cached payload và zero business/audit/counter writes. Same-key different-payload vẫn `DF_IDEMPOTENCY_CONFLICT`; wrong binding vẫn `DF_MANIFEST_CONFLICT`; COMPLETE thiếu receipt vẫn reason `MISSING_RECEIPT`. Receipt expired còn tồn tại không được đổi thành absence/new effect. MANIFEST_CHECK không tạo/replay receipt nên không thêm expiry/cache flag. Slot khác hoặc chunk mới chưa có receipt vẫn theo current eligibility, không áp TTL của PREPARE hoặc receipt khác cho toàn run. Clock server inject/UTC/microsecond, không request/config TTL, không sửa receipt/schema hoặc purge; chính sách không tự chống clock rollback.

| Trường | Contract |
|---|---|
| Status / caller | PROPOSED_FOR_IMPLEMENTATION; NiFi→DF backend, service identity riêng |
| Method / route | POST /internal/v1/ingest-chunks; không path/query parameters |
| Mode selector | X-Delivery-Mode=MANIFEST_CHECK hoặcCHUNK; absent=CHUNK, blank/unknown400. NiFi luôn gửi explicit mode |
| Authentication / authorization | Service credential hiện hành, allowed connection/run/ROOT/case/week; không browsercookie/actor. X-Connection-Id vàX-Run-Id phải thuộc grant hiện hành |
| Request / response | JSON UTF-8 lexical array→ManifestCheckAck hoặcChunkReceipt theo bảng chuẩn dưới |
| Transaction / receipt / counters | **Không có rule chung áp cho cảhai modes**; MANIFEST_CHECK read-only validation, CHUNK local writeTX+receipt. Xem matrix |
| Error / retry | Auth401/403/hidden404; schema/header400; manifest409;limit413/422;dependency503. Không auto409/429;3attempts/logicalunit transient. No distributedTX |
| FR / TC | DF-FR-002, DF-FR-003, DF-FR-004, DF-FR-005, DF-FR-006, DF-FR-007, DF-FR-008, DF-FR-025, DF-FR-026, DF-FR-028, DF-FR-030; DF-TC-041, DF-TC-042, DF-TC-043, DF-TC-044, DF-TC-045, DF-TC-047, DF-TC-048, DF-TC-049, DF-TC-039, DF-TC-050, DF-TC-051, DF-TC-018, DF-TC-026, DF-TC-019, DF-TC-020, DF-TC-021, DF-TC-022, DF-TC-023, DF-TC-024, DF-TC-025, DF-TC-031, DF-TC-032, DF-TC-033, DF-TC-029, DF-TC-067, DF-TC-069, DF-TC-070, DF-TC-073 |

| Contract dimension | MANIFEST_CHECK | CHUNK |
|---|---|---|
| Method / route | POST /internal/v1/ingest-chunks | Cùngmethod/route,khôngoperationmới |
| Required integration headers | X-Delivery-Mode=MANIFEST_CHECK,X-Connection-Id,X-Run-Id,Idempotency-Key=runId;Content-Type application/json | X-Delivery-Mode=CHUNK (hoặcdefault),X-Connection-Id,X-Run-Id,X-Chunk-Seq,Idempotency-Key=chunkKey |
| Forbidden integration headers | X-Chunk-Seq vàX-Chunk-Key, kểcả0/blank→400;không fakeactor headers | X-Chunk-Key không cần/không nhận làmkey thay Idempotency-Key; actorheaders cấm |
| Auth / scope | Current service+connection grant; đọc run/immutablemanifest đã PREPARED hoặcCOMPLETE0 vàraw occurrence authority | Cùngguard; body/headers/everyrow cùngrun/connection/scope,không chỉfirstrow |
| Request bound | LexicalEnvelope[]0–200;≤16MiB;normalized null ởmọirow | LexicalEnvelope[]1–20;≤2MiB;samechunkseq/key;normalized đúngrule |
| Validation | Wholearray beforeconvert/split:count/ordinal1..N/order/no dup/schema/rawRef/locator/revision/keys;key phải=runId;revalidatebody mỗi call | Native type/presence từretainedraw;exactmanifestordinals/range/seq/key,processing signature/normalization,expected count;servicegrant lại trước effect |
| Transaction boundary | Short read-only DF transaction/consistent immutablemanifest lookup;không gọi write ledger/receipt TX | ROOT→run→source/results/work/link→counters/receipt/audit trongmộtlocalDFTX;rollbackcùngnhau |
| Persistent side effects | 0CHUNKreceipt/result/work/counter/runstate update;không persist “validated”flag. Securitytechnicallogs/deniedaudit theoexistingpolicy không business effect | Insert/reuse sourceversion,finalizeoccurrences/results/links,atomiccounters+CHUNKreceipt+effectaudit;không UTBwrite |
| Idempotency / unique | Stable runId requestidentity;**không**useUQrun/chunkSeq,khôngreceipt/cacheđểbỏquabody. Cùngkey/body revalidate;bodykhácmanifest→reject | UQ(scope,connection,run,seq);keybindmanifest chunkUUID;hashseparate. Samekey/body→receiptcũ,countersunchanged;payloadkhác409 |
| Response | 200 ManifestCheckAck:kindMANIFEST_CHECK,stateVALIDATED,connectionId,runId,recordCount,expectedChunks;≤4KiB;ephemeral | 200 ChunkReceipt COMMITTED,counts/runState;≤4KiB;persistent effect proof |
| Completion | Không tự chuyển runCOMPLETE,không rollback009COMPLETE0 | COMPLETEchỉEOF+đủallchunkreceipts/terminaloccurrences,counterconsistent;intermediatePARTIALvalid |
| Audit / logging | READ_VALIDATION attempt/correlation technical log,không business successaudit/receipt giả;khôngPII/raw/secret | Effectaudit cùngTX;attempt/denied/exhaust tách;replaykhôngeffectauditlần2 |
| Error specifics | 400schema/forbiddenheader/key mismatch;409manifest;422>200rows;413>16MiB;404unknownrunhidden;không fakeACK | 400empty/>20/malformedheader;409manifest/key/payload;413>2MiB;businessinvalidrow vẫn200terminalinvalid,khôngfilter |
| Retry owner | NiFiMANIFESTunit budget3;samewholearray/runkey;lostvalidationACK khôngeffectđểreplay | NiFiCHUNKunit budget3;samechunk/body/key;lostACK→samekeyreceipt. No409/429auto |

**Các JSON request/response ngay dưới là CHUNK examples.** Whole-array MANIFEST_CHECK và EMPTY examples tại mục10/R03-C dùng cùng route với headers riêng.

Request example:

~~~json
[
  {
    "schemaVersion": "1",
    "connectionId": "60000000-0000-4000-8000-000000000001",
    "runId": "50000000-0000-4000-8000-000000000001",
    "chunkSeq": 0,
    "chunkKey": "70000000-0000-4000-8000-000000000001",
    "ordinal": 1,
    "rawRef": "raw:demo-journal-g01",
    "locator": {
      "kind": "CSV",
      "logicalOrdinal": 1,
      "physicalStartLine": 2,
      "jsonPointer": null
    },
    "sourceRevision": "1",
    "fields": {
      "externalId": "J42",
      "studentRef": "AN01",
      "workRef": "UTH-42",
      "title": "Xây dựng chức năng đăng nhập",
      "status": "DONE",
      "workDate": "2026-12-22",
      "updatedAt": "2026-12-22T10:00:00+07:00"
    },
    "normalized": {
      "title": "Xây dựng chức năng đăng nhập",
      "status": "DONE"
    },
    "originalFields": {
      "schemaVersion": "1",
      "journalId": "J42",
      "studentRef": "AN01",
      "workDate": "2026-12-22",
      "workRef": "UTH-42",
      "title": "Xây dựng chức năng đăng nhập",
      "declaredStatus": "DONE",
      "updatedAt": "2026-12-22T10:00:00+07:00",
      "sourceRevision": "1"
    }
  }
]
~~~

Response example:

~~~json
{
  "receiptId": "80000000-0000-4000-8000-000000000001",
  "kind": "CHUNK",
  "connectionId": "60000000-0000-4000-8000-000000000001",
  "runId": "50000000-0000-4000-8000-000000000001",
  "chunkSeq": 0,
  "chunkKey": "70000000-0000-4000-8000-000000000001",
  "state": "COMMITTED",
  "terminalCount": 1,
  "accepted": 1,
  "duplicate": 0,
  "invalid": 0,
  "runState": "COMPLETE"
}
~~~

## 5. Raw binary, chunk manifest và HTTP routing

009 nhận **application/octet-stream**, body là nguyên raw UTF-8 CSV/JSON, không JSON base64 giả. Headers required: X-Connection-Id UUID thuộc principal, X-File-Generation UUID bằng Idempotency-Key, X-File-Name basename ≤ 180 không path separators, X-Source-Format CSV/JSON, X-Schema-Version=1, X-Business-Week date trong fixed scope. NiFi lấy các giá trị từ trusted configuration/generation manifest, không lấy actor từ file. Body bytes ≤ 2 MiB; BOM UTF-8 chấp nhận nhưng raw bytes giữ nguyên. Mọi generation phải immutable. P0 nhận FULL_WEEK_SNAPSHOT cho mỗi source; DF cấp generation_no tăng khi prepare, latest COMPLETE generation thay active file source, không ghi đè history. File đang lỗi/preparing hiển thị STALE/PARTIAL và chặn confirm, không âm thầm coi file cũ là dữ liệu mới. Source versions được dùng lại; run duplicate counters khác gauge distinct active valid versions.

Prepare lưu raw bytes và file hash trước parse; DF cấp runId/chunkKeys, lưu declared ordinal manifest. Response array theo original ordinal, mỗi row có runId/chunkSeq/chunkKey và rawRef/locator. chunkSeq = floor((ordinal − 1)/20), base 0. Bất kỳ business-invalid row vẫn đi qua envelope để DF ghi terminal errors; không lọc trước split. Malformed boundary làm lỗi whole-file, record count unknown, không trả envelope thành công giả. Empty file hợp schema có manifest0/COMPLETE tại prepare;010 MANIFEST_CHECK xác minh[], không CHUNK.

010 CHUNK nhận array1–20 vàheaders run/seq/key; MANIFEST_CHECK nhận0–200,run/key=runId vàcấmseqheader. Cảhai kiểmmọirow theo manifest; matrixchuẩnởoperation010. Sai/reorder/missing/extra ordinal hoặc normalized rule signature không đúng → 409 MANIFEST_CONFLICT; chưa đủ chunks giữ PARTIAL. No additional finalize API: prepare đã khai EOF/total chunks; BusinessCOMPLETE nonempty chỉkhi đủCHUNKreceipts/occurrences terminal;EMPTY0COMPLETEđược009xácđịnh độc lập,khôngchờpersistMANIFEST_CHECK.

Path raw-files:prepare giữ nguyên baseline. Đây là literal segment, dấu colon chỉ có ý nghĩa regex variable khi trong cú pháp variable pattern. [Spring request mapping](https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-requestmapping.html) mô tả literal/variable patterns. Chưa chạy stack/proxy cụ thể: Gate B kiểm route colon end-to-end và không double-encode; nếu fail phải change-control path và effort, không âm thầm đổi count.

## 6. UI actions và recovery không có endpoint ẩn

Manual link/conflict/exclusion/RESTORE là các quyết định của **một confirmation plan**: UI tạo proposal cục bộ → 002/007 PREVIEW → SV CONFIRM cùng workflow. Không có generic action endpoint hoặc individual save API. Quyết định chỉ durable khi CONFIRM; UI phải nói rõ “Chưa lưu — sẽ lưu khi xác nhận”. GET 001/005 trả details/errors/history theo view, không raw-download endpoint mới. Source identity mapping là provisioned cố định, không có nút quản trị connector/mapping P0.

Trước writer, 003 gọi 008 COMMAND_REQUESTED và phải nhận durable ACK. Command envelope bind snapshot/action/target/version; close tab dùng 001/005 tìm lại command. 004 chỉ đọc/reconcile và gửi observations, không tạo command hoặc report. 008 chỉ ghi lifecycle command/report observations, không thực thi report writer.

Report tồn tại: canonical unique case/week + existing report reads; CREATE không chuyển thành UPDATE tự động. UPDATE chỉ khi report DRAFT đã bind delivery trước, current projection bằng delivered baseline, explicit consent và CAS. Manual edit hoặc submitted/reviewed → không overwrite. Same old command replay trong TTL kiểm quyền trước ledger nhưng không áp precondition mutation mới để cản receipt cũ; đọc current riêng.

Sau commit mà POST observation lỗi: 202 SYNC_PENDING, committed=true nếu đã có proof; nếu commit outcome chưa rõ thì committed=null và đối soát, không báo chắc chắn thất bại để tạo key mới. Sau ledger response expiry 24 giờ: scoped read-only reconciliation; thiếu delivered proof → UNVERIFIED, tuyệt đối không sinh command mới để ghi lại.

## 7. Error namespace và ví dụ

Error catalogue chuẩn tại [Recovery](13_ERROR_HANDLING_AUDIT_AND_RECOVERY.md). DF codes mới không thay tên canonical UTB codes: REPORT_WEEK_INVALID, STATE_CONFLICT, VERSION_CONFLICT, IDEMPOTENCY_KEY_REUSED, IDEMPOTENCY_RESPONSE_EXPIRED được giữ trong sourceCode khi bọc lỗi. Không đổi REPORT_WEEK_INVALID thành INVALID_REPORT_WEEK trong source.

~~~json
{
  "error": {
    "code": "DF_STALE_SNAPSHOT",
    "message": "Dữ liệu đã thay đổi. Hãy làm mới và kiểm tra lại lựa chọn.",
    "sourceSystem": "DATAFLOW",
    "sourceCode": null,
    "fieldErrors": [],
    "correlationId": "a0000000-0000-4000-8000-000000000001",
    "retryable": false
  }
}
~~~

Không gọi API thật hoặc sửa endpoint/source ở G0.4B.

## G0.4B-R1 — Evidence decision DTO (R05)

proposal.selectionDecisions giữ input schema tại mục3; EVIDENCE.targetId chính xác là processing_result.id, expectedDecisionVersion=0 nếu chưa có event. 001/005 response currentSelection là array các {targetKind,targetId,selection:INCLUDED/EXCLUDED,decisionVersion,reason:null|string}; không có event thì reason=null. 002/007 PREVIEW không lưu; CONFIRM ghi ConfirmedDecisions theo [database](08_DATABASE_ERD_AND_DATA_DICTIONARY.md), mọi target vẫn current theo ROOT-lock/CAS. 006 trả decisions schema đã freeze cả unmatched excluded events, không chỉ selected results; bao gồm DECISION_ONLY checkpoint không có report projection.

## 8. G0.4B-R1 — Canonical Refresh DTO (R07/R09)

DESIGN_V1_1. Tất cả fields trong bảng là required khi không ghi optional; JSON null phân biệt missing. Unknown field→400. Request body có caseId UUID, weekStart Monday ISO date, refreshId UUID (gateway cấp nếu lần đầu browser gửi null; response luôn non-null và client giữ qua retry), commandId/reportId UUID nullable, revisionNo integer≥1 nullable, beforeRevisionNo integer≥1 nullable. Không command/report thì gateway resolve theo current authorized case/week. revisionNo và beforeRevisionNo không cùng non-null. Cross-scope selector→hidden404, expired session401/revoked403, không trả cached payload kèm lỗi.

| Response field | Type / enum / null / validation |
|---|---|
| refreshId | UUID non-null; operation identity do gateway xác minh theo actor/case/week; cùng logical retry dùng lại |
| comparison | SAME_CONTENT / MODIFIED_IN_UTBRIDORA / UNVERIFIED; non-null. Không report hoặc thiếu proof→UNVERIFIED |
| current | null nếu không có report/proof đọc; nếu có ReportView: reportId UUID, revisionNo≥1, entityVersion≥0, state DRAFT/SUBMITTED/REVIEWED, projection đủ4fields, review null hoặc {comment:string1–2000,reviewedAt:UTC}; review chỉ đúng report/revision |
| history | ReportView cộng comparison, array0–20; revision DESC, unique reportId/revision, đủ quyền; không tự gắn review cũ sang current mới |
| lastSuccessfulSyncAt | UTC hoặc null; lỗi mới không tự đổi last successful timestamp |
| historyComplete | boolean non-null: true khi quét hết selector hoặc có proof no-report. Nếu source chưa đọc được: false, history=[], nextBeforeRevisionNo=null và syncState=UNVERIFIED/SYNC_FAILED; không tuyên bố history rỗng là không có history |
| nextBeforeRevisionNo | integer≥1 hoặc null; còn trang đọc được→min revisionNo đã trả,false; hết→null,true; source unavailable→null,false, UI chỉ refresh lại và không bật next-page |
| syncState | SYNCED / SYNC_PENDING / SYNC_FAILED / UNVERIFIED; độc lập content comparison |
| commitOutcome | COMMITTED / NOT_COMMITTED / UNVERIFIED; proof theo recovery, không suy từ syncState |
| revisionStatus | NONE / CURRENT / NEW_REVISION_AVAILABLE; new revision độc lập comparison/sync |
| recovery | null nếu không command; object {commandId:UUID,commandState:REQUESTED/IN_PROGRESS/DELIVERED/EXPIRED,observedAt:UTC,retryEligible:boolean,reasonCode:string1–64}; chỉ true nếu fenced NOT_COMMITTED + TTL/budget/current authority/binding hợp lệ |

Pagination API004: body beforeRevisionNo=null → tối đa20 revisions mới nhất; sau đó gửi nguyên context/reportId và beforeRevisionNo=nextBeforeRevisionNo, refreshId mới cho một thao tác người dùng mới. revisionNo chọn1revision qua cùng endpoint; response history chỉ revision đó, historyComplete báo hết selector (không tuyên bố toàn bộ report đã tải). 0 revisions→[],true,null; 1→[1],true,null; 20→[20..1],true,null; 21→[21..2],false,2 rồi before2→[1],true,null. Current luôn đọc current root riêng, có thể mới hơn page history; watermark (revisionNo,entityVersion) không giảm bởi comment1 đến muộn khi current2.

HTTP200 khi đủ read result kể cả no-report;202 khi pending reconcile;503 nếu dependency không cho result;401/403/404 không kèm cached report. Response error dùng error envelope, không pretend là RefreshResponse. Các wire variants ở dưới dùng cùng DTO; đây là contract examples, không runtime results.

### Refresh wire variants

~~~json
[
  {
    "name": "NO_REPORT",
    "request": {
      "caseId": "10000000-0000-4000-8000-000000000001",
      "weekStart": "2026-12-21",
      "refreshId": "90000000-0000-4000-8000-000000000001",
      "commandId": "30000000-0000-4000-8000-000000000001",
      "reportId": null,
      "revisionNo": null,
      "beforeRevisionNo": null
    },
    "response": {
      "refreshId": "90000000-0000-4000-8000-000000000001",
      "comparison": "UNVERIFIED",
      "current": null,
      "history": [],
      "lastSuccessfulSyncAt": "2026-12-23T05:01:00Z",
      "historyComplete": true,
      "nextBeforeRevisionNo": null,
      "syncState": "SYNCED",
      "commitOutcome": "NOT_COMMITTED",
      "revisionStatus": "NONE",
      "recovery": {
        "commandId": "30000000-0000-4000-8000-000000000001",
        "commandState": "REQUESTED",
        "observedAt": "2026-12-23T05:01:00Z",
        "retryEligible": true,
        "reasonCode": "FENCED_ABSENT"
      }
    }
  },
  {
    "name": "DRAFT",
    "request": {
      "caseId": "10000000-0000-4000-8000-000000000001",
      "weekStart": "2026-12-21",
      "refreshId": "90000000-0000-4000-8000-000000000001",
      "commandId": "30000000-0000-4000-8000-000000000001",
      "reportId": "40000000-0000-4000-8000-000000000001",
      "revisionNo": null,
      "beforeRevisionNo": null
    },
    "response": {
      "refreshId": "90000000-0000-4000-8000-000000000001",
      "comparison": "SAME_CONTENT",
      "current": {
        "reportId": "40000000-0000-4000-8000-000000000001",
        "revisionNo": 1,
        "entityVersion": 3,
        "state": "DRAFT",
        "projection": {
          "completedWork": "UTH-42 — Xây dựng chức năng đăng nhập: Đang thực hiện; đã đối soát DONE/IN_PROGRESS. Minh chứng: Journal J42 r1, journal.csv row 2; Task T42 r1, tasks.json /records/0; thu thập 23/12/2026 10:55 +07.",
          "difficulties": "Trạng thái UTH-42 khác nhau giữa hai nguồn; đã chọn IN_PROGRESS sau khi rà soát.",
          "nextPlan": "Gợi ý để sinh viên kiểm tra: Tiếp tục UTH-42 — Xây dựng chức năng đăng nhập.",
          "evidenceFileIds": []
        },
        "review": null
      },
      "history": [
        {
          "reportId": "40000000-0000-4000-8000-000000000001",
          "revisionNo": 1,
          "entityVersion": 3,
          "state": "DRAFT",
          "projection": {
            "completedWork": "UTH-42 — Xây dựng chức năng đăng nhập: Đang thực hiện; đã đối soát DONE/IN_PROGRESS. Minh chứng: Journal J42 r1, journal.csv row 2; Task T42 r1, tasks.json /records/0; thu thập 23/12/2026 10:55 +07.",
            "difficulties": "Trạng thái UTH-42 khác nhau giữa hai nguồn; đã chọn IN_PROGRESS sau khi rà soát.",
            "nextPlan": "Gợi ý để sinh viên kiểm tra: Tiếp tục UTH-42 — Xây dựng chức năng đăng nhập.",
            "evidenceFileIds": []
          },
          "review": null,
          "comparison": "SAME_CONTENT"
        }
      ],
      "lastSuccessfulSyncAt": "2026-12-23T05:01:00Z",
      "historyComplete": true,
      "nextBeforeRevisionNo": null,
      "syncState": "SYNCED",
      "commitOutcome": "COMMITTED",
      "revisionStatus": "CURRENT",
      "recovery": {
        "commandId": "30000000-0000-4000-8000-000000000001",
        "commandState": "DELIVERED",
        "observedAt": "2026-12-23T05:01:00Z",
        "retryEligible": false,
        "reasonCode": "ALREADY_COMMITTED"
      }
    }
  },
  {
    "name": "SUBMITTED",
    "request": {
      "caseId": "10000000-0000-4000-8000-000000000001",
      "weekStart": "2026-12-21",
      "refreshId": "90000000-0000-4000-8000-000000000001",
      "commandId": "30000000-0000-4000-8000-000000000001",
      "reportId": "40000000-0000-4000-8000-000000000001",
      "revisionNo": null,
      "beforeRevisionNo": null
    },
    "response": {
      "refreshId": "90000000-0000-4000-8000-000000000001",
      "comparison": "SAME_CONTENT",
      "current": {
        "reportId": "40000000-0000-4000-8000-000000000001",
        "revisionNo": 1,
        "entityVersion": 3,
        "state": "SUBMITTED",
        "projection": {
          "completedWork": "UTH-42 — Xây dựng chức năng đăng nhập: Đang thực hiện; đã đối soát DONE/IN_PROGRESS. Minh chứng: Journal J42 r1, journal.csv row 2; Task T42 r1, tasks.json /records/0; thu thập 23/12/2026 10:55 +07.",
          "difficulties": "Trạng thái UTH-42 khác nhau giữa hai nguồn; đã chọn IN_PROGRESS sau khi rà soát.",
          "nextPlan": "Gợi ý để sinh viên kiểm tra: Tiếp tục UTH-42 — Xây dựng chức năng đăng nhập.",
          "evidenceFileIds": []
        },
        "review": null
      },
      "history": [
        {
          "reportId": "40000000-0000-4000-8000-000000000001",
          "revisionNo": 1,
          "entityVersion": 3,
          "state": "SUBMITTED",
          "projection": {
            "completedWork": "UTH-42 — Xây dựng chức năng đăng nhập: Đang thực hiện; đã đối soát DONE/IN_PROGRESS. Minh chứng: Journal J42 r1, journal.csv row 2; Task T42 r1, tasks.json /records/0; thu thập 23/12/2026 10:55 +07.",
            "difficulties": "Trạng thái UTH-42 khác nhau giữa hai nguồn; đã chọn IN_PROGRESS sau khi rà soát.",
            "nextPlan": "Gợi ý để sinh viên kiểm tra: Tiếp tục UTH-42 — Xây dựng chức năng đăng nhập.",
            "evidenceFileIds": []
          },
          "review": null,
          "comparison": "SAME_CONTENT"
        }
      ],
      "lastSuccessfulSyncAt": "2026-12-23T05:01:00Z",
      "historyComplete": true,
      "nextBeforeRevisionNo": null,
      "syncState": "SYNCED",
      "commitOutcome": "COMMITTED",
      "revisionStatus": "CURRENT",
      "recovery": {
        "commandId": "30000000-0000-4000-8000-000000000001",
        "commandState": "DELIVERED",
        "observedAt": "2026-12-23T05:01:00Z",
        "retryEligible": false,
        "reasonCode": "ALREADY_COMMITTED"
      }
    }
  },
  {
    "name": "REVIEWED",
    "request": {
      "caseId": "10000000-0000-4000-8000-000000000001",
      "weekStart": "2026-12-21",
      "refreshId": "90000000-0000-4000-8000-000000000001",
      "commandId": "30000000-0000-4000-8000-000000000001",
      "reportId": "40000000-0000-4000-8000-000000000001",
      "revisionNo": null,
      "beforeRevisionNo": null
    },
    "response": {
      "refreshId": "90000000-0000-4000-8000-000000000001",
      "comparison": "SAME_CONTENT",
      "current": {
        "reportId": "40000000-0000-4000-8000-000000000001",
        "revisionNo": 1,
        "entityVersion": 3,
        "state": "REVIEWED",
        "projection": {
          "completedWork": "UTH-42 — Xây dựng chức năng đăng nhập: Đang thực hiện; đã đối soát DONE/IN_PROGRESS. Minh chứng: Journal J42 r1, journal.csv row 2; Task T42 r1, tasks.json /records/0; thu thập 23/12/2026 10:55 +07.",
          "difficulties": "Trạng thái UTH-42 khác nhau giữa hai nguồn; đã chọn IN_PROGRESS sau khi rà soát.",
          "nextPlan": "Gợi ý để sinh viên kiểm tra: Tiếp tục UTH-42 — Xây dựng chức năng đăng nhập.",
          "evidenceFileIds": []
        },
        "review": {
          "comment": "Cần bổ sung kết quả kiểm thử.",
          "reviewedAt": "2026-12-23T05:00:00Z"
        }
      },
      "history": [
        {
          "reportId": "40000000-0000-4000-8000-000000000001",
          "revisionNo": 1,
          "entityVersion": 3,
          "state": "REVIEWED",
          "projection": {
            "completedWork": "UTH-42 — Xây dựng chức năng đăng nhập: Đang thực hiện; đã đối soát DONE/IN_PROGRESS. Minh chứng: Journal J42 r1, journal.csv row 2; Task T42 r1, tasks.json /records/0; thu thập 23/12/2026 10:55 +07.",
            "difficulties": "Trạng thái UTH-42 khác nhau giữa hai nguồn; đã chọn IN_PROGRESS sau khi rà soát.",
            "nextPlan": "Gợi ý để sinh viên kiểm tra: Tiếp tục UTH-42 — Xây dựng chức năng đăng nhập.",
            "evidenceFileIds": []
          },
          "review": {
            "comment": "Cần bổ sung kết quả kiểm thử.",
            "reviewedAt": "2026-12-23T05:00:00Z"
          },
          "comparison": "SAME_CONTENT"
        }
      ],
      "lastSuccessfulSyncAt": "2026-12-23T05:01:00Z",
      "historyComplete": true,
      "nextBeforeRevisionNo": null,
      "syncState": "SYNCED",
      "commitOutcome": "COMMITTED",
      "revisionStatus": "CURRENT",
      "recovery": {
        "commandId": "30000000-0000-4000-8000-000000000001",
        "commandState": "DELIVERED",
        "observedAt": "2026-12-23T05:01:00Z",
        "retryEligible": false,
        "reasonCode": "ALREADY_COMMITTED"
      }
    }
  },
  {
    "name": "MANUAL_EDIT",
    "request": {
      "caseId": "10000000-0000-4000-8000-000000000001",
      "weekStart": "2026-12-21",
      "refreshId": "90000000-0000-4000-8000-000000000001",
      "commandId": "30000000-0000-4000-8000-000000000001",
      "reportId": "40000000-0000-4000-8000-000000000001",
      "revisionNo": null,
      "beforeRevisionNo": null
    },
    "response": {
      "refreshId": "90000000-0000-4000-8000-000000000001",
      "comparison": "MODIFIED_IN_UTBRIDORA",
      "current": {
        "reportId": "40000000-0000-4000-8000-000000000001",
        "revisionNo": 1,
        "entityVersion": 3,
        "state": "REVIEWED",
        "projection": {
          "completedWork": "UTH-42 — Xây dựng chức năng đăng nhập: Đang thực hiện; đã đối soát DONE/IN_PROGRESS. Minh chứng: Journal J42 r1, journal.csv row 2; Task T42 r1, tasks.json /records/0; thu thập 23/12/2026 10:55 +07.\nSinh viên chỉnh sửa nội dung tại UTBridora.",
          "difficulties": "Trạng thái UTH-42 khác nhau giữa hai nguồn; đã chọn IN_PROGRESS sau khi rà soát.",
          "nextPlan": "Gợi ý để sinh viên kiểm tra: Tiếp tục UTH-42 — Xây dựng chức năng đăng nhập.",
          "evidenceFileIds": []
        },
        "review": {
          "comment": "Cần bổ sung kết quả kiểm thử.",
          "reviewedAt": "2026-12-23T05:00:00Z"
        }
      },
      "history": [
        {
          "reportId": "40000000-0000-4000-8000-000000000001",
          "revisionNo": 1,
          "entityVersion": 3,
          "state": "REVIEWED",
          "projection": {
            "completedWork": "UTH-42 — Xây dựng chức năng đăng nhập: Đang thực hiện; đã đối soát DONE/IN_PROGRESS. Minh chứng: Journal J42 r1, journal.csv row 2; Task T42 r1, tasks.json /records/0; thu thập 23/12/2026 10:55 +07.\nSinh viên chỉnh sửa nội dung tại UTBridora.",
            "difficulties": "Trạng thái UTH-42 khác nhau giữa hai nguồn; đã chọn IN_PROGRESS sau khi rà soát.",
            "nextPlan": "Gợi ý để sinh viên kiểm tra: Tiếp tục UTH-42 — Xây dựng chức năng đăng nhập.",
            "evidenceFileIds": []
          },
          "review": {
            "comment": "Cần bổ sung kết quả kiểm thử.",
            "reviewedAt": "2026-12-23T05:00:00Z"
          },
          "comparison": "MODIFIED_IN_UTBRIDORA"
        }
      ],
      "lastSuccessfulSyncAt": "2026-12-23T05:01:00Z",
      "historyComplete": true,
      "nextBeforeRevisionNo": null,
      "syncState": "SYNCED",
      "commitOutcome": "COMMITTED",
      "revisionStatus": "CURRENT",
      "recovery": {
        "commandId": "30000000-0000-4000-8000-000000000001",
        "commandState": "DELIVERED",
        "observedAt": "2026-12-23T05:01:00Z",
        "retryEligible": false,
        "reasonCode": "ALREADY_COMMITTED"
      }
    }
  },
  {
    "name": "NEW_REVISION_LATE_REVIEW",
    "request": {
      "caseId": "10000000-0000-4000-8000-000000000001",
      "weekStart": "2026-12-21",
      "refreshId": "90000000-0000-4000-8000-000000000001",
      "commandId": "30000000-0000-4000-8000-000000000001",
      "reportId": "40000000-0000-4000-8000-000000000001",
      "revisionNo": null,
      "beforeRevisionNo": null
    },
    "response": {
      "refreshId": "90000000-0000-4000-8000-000000000001",
      "comparison": "MODIFIED_IN_UTBRIDORA",
      "current": {
        "reportId": "40000000-0000-4000-8000-000000000001",
        "revisionNo": 2,
        "entityVersion": 4,
        "state": "DRAFT",
        "projection": {
          "completedWork": "UTH-42 — Xây dựng chức năng đăng nhập: Đang thực hiện; đã đối soát DONE/IN_PROGRESS. Minh chứng: Journal J42 r1, journal.csv row 2; Task T42 r1, tasks.json /records/0; thu thập 23/12/2026 10:55 +07.\nSinh viên chỉnh sửa nội dung tại UTBridora.",
          "difficulties": "Trạng thái UTH-42 khác nhau giữa hai nguồn; đã chọn IN_PROGRESS sau khi rà soát.",
          "nextPlan": "Gợi ý để sinh viên kiểm tra: Tiếp tục UTH-42 — Xây dựng chức năng đăng nhập.",
          "evidenceFileIds": []
        },
        "review": null
      },
      "history": [
        {
          "reportId": "40000000-0000-4000-8000-000000000001",
          "revisionNo": 2,
          "entityVersion": 4,
          "state": "DRAFT",
          "projection": {
            "completedWork": "UTH-42 — Xây dựng chức năng đăng nhập: Đang thực hiện; đã đối soát DONE/IN_PROGRESS. Minh chứng: Journal J42 r1, journal.csv row 2; Task T42 r1, tasks.json /records/0; thu thập 23/12/2026 10:55 +07.\nSinh viên chỉnh sửa nội dung tại UTBridora.",
            "difficulties": "Trạng thái UTH-42 khác nhau giữa hai nguồn; đã chọn IN_PROGRESS sau khi rà soát.",
            "nextPlan": "Gợi ý để sinh viên kiểm tra: Tiếp tục UTH-42 — Xây dựng chức năng đăng nhập.",
            "evidenceFileIds": []
          },
          "review": null,
          "comparison": "MODIFIED_IN_UTBRIDORA"
        },
        {
          "reportId": "40000000-0000-4000-8000-000000000001",
          "revisionNo": 1,
          "entityVersion": 3,
          "state": "REVIEWED",
          "projection": {
            "completedWork": "UTH-42 — Xây dựng chức năng đăng nhập: Đang thực hiện; đã đối soát DONE/IN_PROGRESS. Minh chứng: Journal J42 r1, journal.csv row 2; Task T42 r1, tasks.json /records/0; thu thập 23/12/2026 10:55 +07.",
            "difficulties": "Trạng thái UTH-42 khác nhau giữa hai nguồn; đã chọn IN_PROGRESS sau khi rà soát.",
            "nextPlan": "Gợi ý để sinh viên kiểm tra: Tiếp tục UTH-42 — Xây dựng chức năng đăng nhập.",
            "evidenceFileIds": []
          },
          "review": {
            "comment": "Cần bổ sung kết quả kiểm thử.",
            "reviewedAt": "2026-12-23T05:00:00Z"
          },
          "comparison": "SAME_CONTENT"
        }
      ],
      "lastSuccessfulSyncAt": "2026-12-23T05:01:00Z",
      "historyComplete": true,
      "nextBeforeRevisionNo": null,
      "syncState": "SYNCED",
      "commitOutcome": "COMMITTED",
      "revisionStatus": "NEW_REVISION_AVAILABLE",
      "recovery": {
        "commandId": "30000000-0000-4000-8000-000000000001",
        "commandState": "DELIVERED",
        "observedAt": "2026-12-23T05:01:00Z",
        "retryEligible": false,
        "reasonCode": "ALREADY_COMMITTED"
      }
    }
  },
  {
    "name": "UNVERIFIED",
    "request": {
      "caseId": "10000000-0000-4000-8000-000000000001",
      "weekStart": "2026-12-21",
      "refreshId": "90000000-0000-4000-8000-000000000001",
      "commandId": "30000000-0000-4000-8000-000000000001",
      "reportId": "40000000-0000-4000-8000-000000000001",
      "revisionNo": null,
      "beforeRevisionNo": null
    },
    "response": {
      "refreshId": "90000000-0000-4000-8000-000000000001",
      "comparison": "UNVERIFIED",
      "current": null,
      "history": [],
      "lastSuccessfulSyncAt": "2026-12-23T05:01:00Z",
      "historyComplete": false,
      "nextBeforeRevisionNo": null,
      "syncState": "UNVERIFIED",
      "commitOutcome": "UNVERIFIED",
      "revisionStatus": "CURRENT",
      "recovery": {
        "commandId": "30000000-0000-4000-8000-000000000001",
        "commandState": "DELIVERED",
        "observedAt": "2026-12-23T05:01:00Z",
        "retryEligible": false,
        "reasonCode": "INSUFFICIENT_PROOF"
      }
    }
  },
  {
    "name": "PENDING_DELIVERY",
    "request": {
      "caseId": "10000000-0000-4000-8000-000000000001",
      "weekStart": "2026-12-21",
      "refreshId": "90000000-0000-4000-8000-000000000001",
      "commandId": "30000000-0000-4000-8000-000000000001",
      "reportId": "40000000-0000-4000-8000-000000000001",
      "revisionNo": null,
      "beforeRevisionNo": null
    },
    "response": {
      "refreshId": "90000000-0000-4000-8000-000000000001",
      "comparison": "SAME_CONTENT",
      "current": {
        "reportId": "40000000-0000-4000-8000-000000000001",
        "revisionNo": 1,
        "entityVersion": 3,
        "state": "REVIEWED",
        "projection": {
          "completedWork": "UTH-42 — Xây dựng chức năng đăng nhập: Đang thực hiện; đã đối soát DONE/IN_PROGRESS. Minh chứng: Journal J42 r1, journal.csv row 2; Task T42 r1, tasks.json /records/0; thu thập 23/12/2026 10:55 +07.",
          "difficulties": "Trạng thái UTH-42 khác nhau giữa hai nguồn; đã chọn IN_PROGRESS sau khi rà soát.",
          "nextPlan": "Gợi ý để sinh viên kiểm tra: Tiếp tục UTH-42 — Xây dựng chức năng đăng nhập.",
          "evidenceFileIds": []
        },
        "review": {
          "comment": "Cần bổ sung kết quả kiểm thử.",
          "reviewedAt": "2026-12-23T05:00:00Z"
        }
      },
      "history": [
        {
          "reportId": "40000000-0000-4000-8000-000000000001",
          "revisionNo": 1,
          "entityVersion": 3,
          "state": "REVIEWED",
          "projection": {
            "completedWork": "UTH-42 — Xây dựng chức năng đăng nhập: Đang thực hiện; đã đối soát DONE/IN_PROGRESS. Minh chứng: Journal J42 r1, journal.csv row 2; Task T42 r1, tasks.json /records/0; thu thập 23/12/2026 10:55 +07.",
            "difficulties": "Trạng thái UTH-42 khác nhau giữa hai nguồn; đã chọn IN_PROGRESS sau khi rà soát.",
            "nextPlan": "Gợi ý để sinh viên kiểm tra: Tiếp tục UTH-42 — Xây dựng chức năng đăng nhập.",
            "evidenceFileIds": []
          },
          "review": {
            "comment": "Cần bổ sung kết quả kiểm thử.",
            "reviewedAt": "2026-12-23T05:00:00Z"
          },
          "comparison": "SAME_CONTENT"
        }
      ],
      "lastSuccessfulSyncAt": "2026-12-23T05:01:00Z",
      "historyComplete": true,
      "nextBeforeRevisionNo": null,
      "syncState": "SYNC_PENDING",
      "commitOutcome": "COMMITTED",
      "revisionStatus": "CURRENT",
      "recovery": {
        "commandId": "30000000-0000-4000-8000-000000000001",
        "commandState": "REQUESTED",
        "observedAt": "2026-12-23T05:01:00Z",
        "retryEligible": false,
        "reasonCode": "DELIVERY_ACK_MISSING"
      }
    }
  },
  {
    "name": "HISTORY_PAGE_21",
    "request": {
      "caseId": "10000000-0000-4000-8000-000000000001",
      "weekStart": "2026-12-21",
      "refreshId": "90000000-0000-4000-8000-000000000001",
      "commandId": "30000000-0000-4000-8000-000000000001",
      "reportId": "40000000-0000-4000-8000-000000000001",
      "revisionNo": null,
      "beforeRevisionNo": null
    },
    "response": {
      "refreshId": "90000000-0000-4000-8000-000000000001",
      "comparison": "SAME_CONTENT",
      "current": {
        "reportId": "40000000-0000-4000-8000-000000000001",
        "revisionNo": 21,
        "entityVersion": 23,
        "state": "REVIEWED",
        "projection": {
          "completedWork": "UTH-42 — Xây dựng chức năng đăng nhập: Đang thực hiện; đã đối soát DONE/IN_PROGRESS. Minh chứng: Journal J42 r1, journal.csv row 2; Task T42 r1, tasks.json /records/0; thu thập 23/12/2026 10:55 +07.",
          "difficulties": "Trạng thái UTH-42 khác nhau giữa hai nguồn; đã chọn IN_PROGRESS sau khi rà soát.",
          "nextPlan": "Gợi ý để sinh viên kiểm tra: Tiếp tục UTH-42 — Xây dựng chức năng đăng nhập.",
          "evidenceFileIds": []
        },
        "review": {
          "comment": "Cần bổ sung kết quả kiểm thử.",
          "reviewedAt": "2026-12-23T05:00:00Z"
        }
      },
      "history": [
        {
          "reportId": "40000000-0000-4000-8000-000000000001",
          "revisionNo": 21,
          "entityVersion": 23,
          "state": "REVIEWED",
          "projection": {
            "completedWork": "UTH-42 — Xây dựng chức năng đăng nhập: Đang thực hiện; đã đối soát DONE/IN_PROGRESS. Minh chứng: Journal J42 r1, journal.csv row 2; Task T42 r1, tasks.json /records/0; thu thập 23/12/2026 10:55 +07.",
            "difficulties": "Trạng thái UTH-42 khác nhau giữa hai nguồn; đã chọn IN_PROGRESS sau khi rà soát.",
            "nextPlan": "Gợi ý để sinh viên kiểm tra: Tiếp tục UTH-42 — Xây dựng chức năng đăng nhập.",
            "evidenceFileIds": []
          },
          "review": {
            "comment": "Cần bổ sung kết quả kiểm thử.",
            "reviewedAt": "2026-12-23T05:00:00Z"
          },
          "comparison": "SAME_CONTENT"
        },
        {
          "reportId": "40000000-0000-4000-8000-000000000001",
          "revisionNo": 20,
          "entityVersion": 22,
          "state": "REVIEWED",
          "projection": {
            "completedWork": "UTH-42 — Xây dựng chức năng đăng nhập: Đang thực hiện; đã đối soát DONE/IN_PROGRESS. Minh chứng: Journal J42 r1, journal.csv row 2; Task T42 r1, tasks.json /records/0; thu thập 23/12/2026 10:55 +07.",
            "difficulties": "Trạng thái UTH-42 khác nhau giữa hai nguồn; đã chọn IN_PROGRESS sau khi rà soát.",
            "nextPlan": "Gợi ý để sinh viên kiểm tra: Tiếp tục UTH-42 — Xây dựng chức năng đăng nhập.",
            "evidenceFileIds": []
          },
          "review": {
            "comment": "Cần bổ sung kết quả kiểm thử.",
            "reviewedAt": "2026-12-23T05:00:00Z"
          },
          "comparison": "SAME_CONTENT"
        },
        {
          "reportId": "40000000-0000-4000-8000-000000000001",
          "revisionNo": 19,
          "entityVersion": 21,
          "state": "REVIEWED",
          "projection": {
            "completedWork": "UTH-42 — Xây dựng chức năng đăng nhập: Đang thực hiện; đã đối soát DONE/IN_PROGRESS. Minh chứng: Journal J42 r1, journal.csv row 2; Task T42 r1, tasks.json /records/0; thu thập 23/12/2026 10:55 +07.",
            "difficulties": "Trạng thái UTH-42 khác nhau giữa hai nguồn; đã chọn IN_PROGRESS sau khi rà soát.",
            "nextPlan": "Gợi ý để sinh viên kiểm tra: Tiếp tục UTH-42 — Xây dựng chức năng đăng nhập.",
            "evidenceFileIds": []
          },
          "review": {
            "comment": "Cần bổ sung kết quả kiểm thử.",
            "reviewedAt": "2026-12-23T05:00:00Z"
          },
          "comparison": "SAME_CONTENT"
        },
        {
          "reportId": "40000000-0000-4000-8000-000000000001",
          "revisionNo": 18,
          "entityVersion": 20,
          "state": "REVIEWED",
          "projection": {
            "completedWork": "UTH-42 — Xây dựng chức năng đăng nhập: Đang thực hiện; đã đối soát DONE/IN_PROGRESS. Minh chứng: Journal J42 r1, journal.csv row 2; Task T42 r1, tasks.json /records/0; thu thập 23/12/2026 10:55 +07.",
            "difficulties": "Trạng thái UTH-42 khác nhau giữa hai nguồn; đã chọn IN_PROGRESS sau khi rà soát.",
            "nextPlan": "Gợi ý để sinh viên kiểm tra: Tiếp tục UTH-42 — Xây dựng chức năng đăng nhập.",
            "evidenceFileIds": []
          },
          "review": {
            "comment": "Cần bổ sung kết quả kiểm thử.",
            "reviewedAt": "2026-12-23T05:00:00Z"
          },
          "comparison": "SAME_CONTENT"
        },
        {
          "reportId": "40000000-0000-4000-8000-000000000001",
          "revisionNo": 17,
          "entityVersion": 19,
          "state": "REVIEWED",
          "projection": {
            "completedWork": "UTH-42 — Xây dựng chức năng đăng nhập: Đang thực hiện; đã đối soát DONE/IN_PROGRESS. Minh chứng: Journal J42 r1, journal.csv row 2; Task T42 r1, tasks.json /records/0; thu thập 23/12/2026 10:55 +07.",
            "difficulties": "Trạng thái UTH-42 khác nhau giữa hai nguồn; đã chọn IN_PROGRESS sau khi rà soát.",
            "nextPlan": "Gợi ý để sinh viên kiểm tra: Tiếp tục UTH-42 — Xây dựng chức năng đăng nhập.",
            "evidenceFileIds": []
          },
          "review": {
            "comment": "Cần bổ sung kết quả kiểm thử.",
            "reviewedAt": "2026-12-23T05:00:00Z"
          },
          "comparison": "SAME_CONTENT"
        },
        {
          "reportId": "40000000-0000-4000-8000-000000000001",
          "revisionNo": 16,
          "entityVersion": 18,
          "state": "REVIEWED",
          "projection": {
            "completedWork": "UTH-42 — Xây dựng chức năng đăng nhập: Đang thực hiện; đã đối soát DONE/IN_PROGRESS. Minh chứng: Journal J42 r1, journal.csv row 2; Task T42 r1, tasks.json /records/0; thu thập 23/12/2026 10:55 +07.",
            "difficulties": "Trạng thái UTH-42 khác nhau giữa hai nguồn; đã chọn IN_PROGRESS sau khi rà soát.",
            "nextPlan": "Gợi ý để sinh viên kiểm tra: Tiếp tục UTH-42 — Xây dựng chức năng đăng nhập.",
            "evidenceFileIds": []
          },
          "review": {
            "comment": "Cần bổ sung kết quả kiểm thử.",
            "reviewedAt": "2026-12-23T05:00:00Z"
          },
          "comparison": "SAME_CONTENT"
        },
        {
          "reportId": "40000000-0000-4000-8000-000000000001",
          "revisionNo": 15,
          "entityVersion": 17,
          "state": "REVIEWED",
          "projection": {
            "completedWork": "UTH-42 — Xây dựng chức năng đăng nhập: Đang thực hiện; đã đối soát DONE/IN_PROGRESS. Minh chứng: Journal J42 r1, journal.csv row 2; Task T42 r1, tasks.json /records/0; thu thập 23/12/2026 10:55 +07.",
            "difficulties": "Trạng thái UTH-42 khác nhau giữa hai nguồn; đã chọn IN_PROGRESS sau khi rà soát.",
            "nextPlan": "Gợi ý để sinh viên kiểm tra: Tiếp tục UTH-42 — Xây dựng chức năng đăng nhập.",
            "evidenceFileIds": []
          },
          "review": {
            "comment": "Cần bổ sung kết quả kiểm thử.",
            "reviewedAt": "2026-12-23T05:00:00Z"
          },
          "comparison": "SAME_CONTENT"
        },
        {
          "reportId": "40000000-0000-4000-8000-000000000001",
          "revisionNo": 14,
          "entityVersion": 16,
          "state": "REVIEWED",
          "projection": {
            "completedWork": "UTH-42 — Xây dựng chức năng đăng nhập: Đang thực hiện; đã đối soát DONE/IN_PROGRESS. Minh chứng: Journal J42 r1, journal.csv row 2; Task T42 r1, tasks.json /records/0; thu thập 23/12/2026 10:55 +07.",
            "difficulties": "Trạng thái UTH-42 khác nhau giữa hai nguồn; đã chọn IN_PROGRESS sau khi rà soát.",
            "nextPlan": "Gợi ý để sinh viên kiểm tra: Tiếp tục UTH-42 — Xây dựng chức năng đăng nhập.",
            "evidenceFileIds": []
          },
          "review": {
            "comment": "Cần bổ sung kết quả kiểm thử.",
            "reviewedAt": "2026-12-23T05:00:00Z"
          },
          "comparison": "SAME_CONTENT"
        },
        {
          "reportId": "40000000-0000-4000-8000-000000000001",
          "revisionNo": 13,
          "entityVersion": 15,
          "state": "REVIEWED",
          "projection": {
            "completedWork": "UTH-42 — Xây dựng chức năng đăng nhập: Đang thực hiện; đã đối soát DONE/IN_PROGRESS. Minh chứng: Journal J42 r1, journal.csv row 2; Task T42 r1, tasks.json /records/0; thu thập 23/12/2026 10:55 +07.",
            "difficulties": "Trạng thái UTH-42 khác nhau giữa hai nguồn; đã chọn IN_PROGRESS sau khi rà soát.",
            "nextPlan": "Gợi ý để sinh viên kiểm tra: Tiếp tục UTH-42 — Xây dựng chức năng đăng nhập.",
            "evidenceFileIds": []
          },
          "review": {
            "comment": "Cần bổ sung kết quả kiểm thử.",
            "reviewedAt": "2026-12-23T05:00:00Z"
          },
          "comparison": "SAME_CONTENT"
        },
        {
          "reportId": "40000000-0000-4000-8000-000000000001",
          "revisionNo": 12,
          "entityVersion": 14,
          "state": "REVIEWED",
          "projection": {
            "completedWork": "UTH-42 — Xây dựng chức năng đăng nhập: Đang thực hiện; đã đối soát DONE/IN_PROGRESS. Minh chứng: Journal J42 r1, journal.csv row 2; Task T42 r1, tasks.json /records/0; thu thập 23/12/2026 10:55 +07.",
            "difficulties": "Trạng thái UTH-42 khác nhau giữa hai nguồn; đã chọn IN_PROGRESS sau khi rà soát.",
            "nextPlan": "Gợi ý để sinh viên kiểm tra: Tiếp tục UTH-42 — Xây dựng chức năng đăng nhập.",
            "evidenceFileIds": []
          },
          "review": {
            "comment": "Cần bổ sung kết quả kiểm thử.",
            "reviewedAt": "2026-12-23T05:00:00Z"
          },
          "comparison": "SAME_CONTENT"
        },
        {
          "reportId": "40000000-0000-4000-8000-000000000001",
          "revisionNo": 11,
          "entityVersion": 13,
          "state": "REVIEWED",
          "projection": {
            "completedWork": "UTH-42 — Xây dựng chức năng đăng nhập: Đang thực hiện; đã đối soát DONE/IN_PROGRESS. Minh chứng: Journal J42 r1, journal.csv row 2; Task T42 r1, tasks.json /records/0; thu thập 23/12/2026 10:55 +07.",
            "difficulties": "Trạng thái UTH-42 khác nhau giữa hai nguồn; đã chọn IN_PROGRESS sau khi rà soát.",
            "nextPlan": "Gợi ý để sinh viên kiểm tra: Tiếp tục UTH-42 — Xây dựng chức năng đăng nhập.",
            "evidenceFileIds": []
          },
          "review": {
            "comment": "Cần bổ sung kết quả kiểm thử.",
            "reviewedAt": "2026-12-23T05:00:00Z"
          },
          "comparison": "SAME_CONTENT"
        },
        {
          "reportId": "40000000-0000-4000-8000-000000000001",
          "revisionNo": 10,
          "entityVersion": 12,
          "state": "REVIEWED",
          "projection": {
            "completedWork": "UTH-42 — Xây dựng chức năng đăng nhập: Đang thực hiện; đã đối soát DONE/IN_PROGRESS. Minh chứng: Journal J42 r1, journal.csv row 2; Task T42 r1, tasks.json /records/0; thu thập 23/12/2026 10:55 +07.",
            "difficulties": "Trạng thái UTH-42 khác nhau giữa hai nguồn; đã chọn IN_PROGRESS sau khi rà soát.",
            "nextPlan": "Gợi ý để sinh viên kiểm tra: Tiếp tục UTH-42 — Xây dựng chức năng đăng nhập.",
            "evidenceFileIds": []
          },
          "review": {
            "comment": "Cần bổ sung kết quả kiểm thử.",
            "reviewedAt": "2026-12-23T05:00:00Z"
          },
          "comparison": "SAME_CONTENT"
        },
        {
          "reportId": "40000000-0000-4000-8000-000000000001",
          "revisionNo": 9,
          "entityVersion": 11,
          "state": "REVIEWED",
          "projection": {
            "completedWork": "UTH-42 — Xây dựng chức năng đăng nhập: Đang thực hiện; đã đối soát DONE/IN_PROGRESS. Minh chứng: Journal J42 r1, journal.csv row 2; Task T42 r1, tasks.json /records/0; thu thập 23/12/2026 10:55 +07.",
            "difficulties": "Trạng thái UTH-42 khác nhau giữa hai nguồn; đã chọn IN_PROGRESS sau khi rà soát.",
            "nextPlan": "Gợi ý để sinh viên kiểm tra: Tiếp tục UTH-42 — Xây dựng chức năng đăng nhập.",
            "evidenceFileIds": []
          },
          "review": {
            "comment": "Cần bổ sung kết quả kiểm thử.",
            "reviewedAt": "2026-12-23T05:00:00Z"
          },
          "comparison": "SAME_CONTENT"
        },
        {
          "reportId": "40000000-0000-4000-8000-000000000001",
          "revisionNo": 8,
          "entityVersion": 10,
          "state": "REVIEWED",
          "projection": {
            "completedWork": "UTH-42 — Xây dựng chức năng đăng nhập: Đang thực hiện; đã đối soát DONE/IN_PROGRESS. Minh chứng: Journal J42 r1, journal.csv row 2; Task T42 r1, tasks.json /records/0; thu thập 23/12/2026 10:55 +07.",
            "difficulties": "Trạng thái UTH-42 khác nhau giữa hai nguồn; đã chọn IN_PROGRESS sau khi rà soát.",
            "nextPlan": "Gợi ý để sinh viên kiểm tra: Tiếp tục UTH-42 — Xây dựng chức năng đăng nhập.",
            "evidenceFileIds": []
          },
          "review": {
            "comment": "Cần bổ sung kết quả kiểm thử.",
            "reviewedAt": "2026-12-23T05:00:00Z"
          },
          "comparison": "SAME_CONTENT"
        },
        {
          "reportId": "40000000-0000-4000-8000-000000000001",
          "revisionNo": 7,
          "entityVersion": 9,
          "state": "REVIEWED",
          "projection": {
            "completedWork": "UTH-42 — Xây dựng chức năng đăng nhập: Đang thực hiện; đã đối soát DONE/IN_PROGRESS. Minh chứng: Journal J42 r1, journal.csv row 2; Task T42 r1, tasks.json /records/0; thu thập 23/12/2026 10:55 +07.",
            "difficulties": "Trạng thái UTH-42 khác nhau giữa hai nguồn; đã chọn IN_PROGRESS sau khi rà soát.",
            "nextPlan": "Gợi ý để sinh viên kiểm tra: Tiếp tục UTH-42 — Xây dựng chức năng đăng nhập.",
            "evidenceFileIds": []
          },
          "review": {
            "comment": "Cần bổ sung kết quả kiểm thử.",
            "reviewedAt": "2026-12-23T05:00:00Z"
          },
          "comparison": "SAME_CONTENT"
        },
        {
          "reportId": "40000000-0000-4000-8000-000000000001",
          "revisionNo": 6,
          "entityVersion": 8,
          "state": "REVIEWED",
          "projection": {
            "completedWork": "UTH-42 — Xây dựng chức năng đăng nhập: Đang thực hiện; đã đối soát DONE/IN_PROGRESS. Minh chứng: Journal J42 r1, journal.csv row 2; Task T42 r1, tasks.json /records/0; thu thập 23/12/2026 10:55 +07.",
            "difficulties": "Trạng thái UTH-42 khác nhau giữa hai nguồn; đã chọn IN_PROGRESS sau khi rà soát.",
            "nextPlan": "Gợi ý để sinh viên kiểm tra: Tiếp tục UTH-42 — Xây dựng chức năng đăng nhập.",
            "evidenceFileIds": []
          },
          "review": {
            "comment": "Cần bổ sung kết quả kiểm thử.",
            "reviewedAt": "2026-12-23T05:00:00Z"
          },
          "comparison": "SAME_CONTENT"
        },
        {
          "reportId": "40000000-0000-4000-8000-000000000001",
          "revisionNo": 5,
          "entityVersion": 7,
          "state": "REVIEWED",
          "projection": {
            "completedWork": "UTH-42 — Xây dựng chức năng đăng nhập: Đang thực hiện; đã đối soát DONE/IN_PROGRESS. Minh chứng: Journal J42 r1, journal.csv row 2; Task T42 r1, tasks.json /records/0; thu thập 23/12/2026 10:55 +07.",
            "difficulties": "Trạng thái UTH-42 khác nhau giữa hai nguồn; đã chọn IN_PROGRESS sau khi rà soát.",
            "nextPlan": "Gợi ý để sinh viên kiểm tra: Tiếp tục UTH-42 — Xây dựng chức năng đăng nhập.",
            "evidenceFileIds": []
          },
          "review": {
            "comment": "Cần bổ sung kết quả kiểm thử.",
            "reviewedAt": "2026-12-23T05:00:00Z"
          },
          "comparison": "SAME_CONTENT"
        },
        {
          "reportId": "40000000-0000-4000-8000-000000000001",
          "revisionNo": 4,
          "entityVersion": 6,
          "state": "REVIEWED",
          "projection": {
            "completedWork": "UTH-42 — Xây dựng chức năng đăng nhập: Đang thực hiện; đã đối soát DONE/IN_PROGRESS. Minh chứng: Journal J42 r1, journal.csv row 2; Task T42 r1, tasks.json /records/0; thu thập 23/12/2026 10:55 +07.",
            "difficulties": "Trạng thái UTH-42 khác nhau giữa hai nguồn; đã chọn IN_PROGRESS sau khi rà soát.",
            "nextPlan": "Gợi ý để sinh viên kiểm tra: Tiếp tục UTH-42 — Xây dựng chức năng đăng nhập.",
            "evidenceFileIds": []
          },
          "review": {
            "comment": "Cần bổ sung kết quả kiểm thử.",
            "reviewedAt": "2026-12-23T05:00:00Z"
          },
          "comparison": "SAME_CONTENT"
        },
        {
          "reportId": "40000000-0000-4000-8000-000000000001",
          "revisionNo": 3,
          "entityVersion": 5,
          "state": "REVIEWED",
          "projection": {
            "completedWork": "UTH-42 — Xây dựng chức năng đăng nhập: Đang thực hiện; đã đối soát DONE/IN_PROGRESS. Minh chứng: Journal J42 r1, journal.csv row 2; Task T42 r1, tasks.json /records/0; thu thập 23/12/2026 10:55 +07.",
            "difficulties": "Trạng thái UTH-42 khác nhau giữa hai nguồn; đã chọn IN_PROGRESS sau khi rà soát.",
            "nextPlan": "Gợi ý để sinh viên kiểm tra: Tiếp tục UTH-42 — Xây dựng chức năng đăng nhập.",
            "evidenceFileIds": []
          },
          "review": {
            "comment": "Cần bổ sung kết quả kiểm thử.",
            "reviewedAt": "2026-12-23T05:00:00Z"
          },
          "comparison": "SAME_CONTENT"
        },
        {
          "reportId": "40000000-0000-4000-8000-000000000001",
          "revisionNo": 2,
          "entityVersion": 4,
          "state": "REVIEWED",
          "projection": {
            "completedWork": "UTH-42 — Xây dựng chức năng đăng nhập: Đang thực hiện; đã đối soát DONE/IN_PROGRESS. Minh chứng: Journal J42 r1, journal.csv row 2; Task T42 r1, tasks.json /records/0; thu thập 23/12/2026 10:55 +07.",
            "difficulties": "Trạng thái UTH-42 khác nhau giữa hai nguồn; đã chọn IN_PROGRESS sau khi rà soát.",
            "nextPlan": "Gợi ý để sinh viên kiểm tra: Tiếp tục UTH-42 — Xây dựng chức năng đăng nhập.",
            "evidenceFileIds": []
          },
          "review": {
            "comment": "Cần bổ sung kết quả kiểm thử.",
            "reviewedAt": "2026-12-23T05:00:00Z"
          },
          "comparison": "SAME_CONTENT"
        }
      ],
      "lastSuccessfulSyncAt": "2026-12-23T05:01:00Z",
      "historyComplete": false,
      "nextBeforeRevisionNo": 2,
      "syncState": "SYNCED",
      "commitOutcome": "COMMITTED",
      "revisionStatus": "CURRENT",
      "recovery": {
        "commandId": "30000000-0000-4000-8000-000000000001",
        "commandState": "DELIVERED",
        "observedAt": "2026-12-23T05:01:00Z",
        "retryEligible": false,
        "reasonCode": "ALREADY_COMMITTED"
      }
    }
  }
]
~~~

Permission-denied variant: HTTP403, body error.code=DF_PERMISSION_DENIED theo error envelope; không fields report/history/projection. Session401 và hidden404 tương tự; không dùng success DTO để chứa lỗi.

## 9. G0.4B-R1 — Observation identity (R08)

Mọi key ASCII≤180, unique(scope_key,sync_key), payload_hash tách key. Identical key + semantic payload trả receipt cũ; khác payload→409 DF_IDEMPOTENCY_CONFLICT. observedAt/correlation/transport retry count không thuộc semantic hash, source content/version/failure classification có thuộc hash; không update immutable event để che conflict.

| Kind | Canonical key / required identity |
|---|---|
| COMMAND_REQUESTED | COMMAND:{commandId}; immutable snapshot/action/target/version binding. dispatchAttempt/expectedCommandVersion là riêng CAS metadata, same-attempt replay không tăng |
| DELIVERY | DELIVERY:{commandId}; receipt/projection/binding immutable |
| CURRENT | CURRENT:{reportId}:{revisionNo}:{entityVersion}:v1 |
| SUBMITTED | SUBMITTED:{reportId}:{revisionNo}:{entityVersion}:v1 |
| REVIEW | REVIEW:{reportId}:{revisionNo}:{entityVersion}:v1; comment/source pair đúng revision |
| SYNC_FAILURE command | FAIL:C:{commandId}:{stage}:{logicalAttempt}; reportId nullable kể cả trước creation |
| SYNC_FAILURE refresh | FAIL:R:{refreshId}:{stage}:{logicalAttempt}; reportId nullable khi chưa resolve; scope là actor/case/week đã authorize |

stage enum PREPARE_DISPATCH/WRITER/DELIVERY_OBSERVATION/REPORT_READ/REVIEW_READ/REFRESH_OBSERVATION (≤24 ASCII); logicalAttempt integer1–3 thuộc logical source action, không tăng khi chỉ gửi lại observation. Tệ nhất key content với UUID36, revision/entityVersion≤16digits là81; failure key≤70 (prefix7+UUID36+colon+stage24+colon+digit), đều<180. Lỗi mới cần logical attempt mới hoặc refresh operation mới; không dùng timestamp/new UUID mỗi lần retransmit để né dedupe. Một attempt/stage chỉ phát một terminal failure; classifier đóng băng code/outcome trước retry observation, nếu phát hiện proof mới ghi DELIVERY/CURRENT riêng, không sửa failure payload.

refreshId gateway nhận UUID do page tạo cho thao tác refresh, normalize/bind current actor/case/week; khi null cấp một lần và trả response. Nếu response mất thì browser giữ UUID đã tạo là ưu tiên; không có UUID ban đầu và response mất chỉ là read operation mới, không write report. Gateway giữ cùng refreshId khi retry source read/observation trong một request; user refresh mới→UUID mới. Không browser storage authority cho command.

Late failure chỉ append history, không thay DELIVERED proof hoặc giảm current watermark; syncState aggregate chọn success proof đã xác minh trước stale failure. Mất ACK sau UTB commit giữ effectOutcome COMMITTED khi có receipt, không false. Failure đã gửi chưa ACK phải dùng cùng payload/key khi retry; budget observation tách logical unit nhưng không tự dispatch writer.

### Observation wire variants

~~~json
[
  {
    "recordKind": "COMMAND_REQUESTED",
    "observationKey": "COMMAND:30000000-0000-4000-8000-000000000001",
    "caseId": "10000000-0000-4000-8000-000000000001",
    "weekStart": "2026-12-21",
    "commandId": "30000000-0000-4000-8000-000000000001",
    "snapshotId": "20000000-0000-4000-8000-000000000001",
    "snapshotVersion": 1,
    "action": "CREATE",
    "targetReportId": null,
    "expectedReportVersion": null,
    "dispatchAttempt": 1,
    "expectedCommandVersion": 0
  },
  {
    "recordKind": "SYNC_FAILURE",
    "observationKey": "FAIL:C:30000000-0000-4000-8000-000000000001:WRITER:1",
    "caseId": "10000000-0000-4000-8000-000000000001",
    "weekStart": "2026-12-21",
    "commandId": "30000000-0000-4000-8000-000000000001",
    "failureAnchor": "C",
    "refreshId": null,
    "reportId": null,
    "stage": "WRITER",
    "logicalAttempt": 1,
    "errorCode": "NETWORK_OUTCOME_UNKNOWN",
    "effectOutcome": "UNVERIFIED"
  },
  {
    "recordKind": "SYNC_FAILURE",
    "observationKey": "FAIL:C:30000000-0000-4000-8000-000000000001:DELIVERY_OBSERVATION:1",
    "caseId": "10000000-0000-4000-8000-000000000001",
    "weekStart": "2026-12-21",
    "commandId": "30000000-0000-4000-8000-000000000001",
    "failureAnchor": "C",
    "refreshId": null,
    "reportId": "40000000-0000-4000-8000-000000000001",
    "stage": "DELIVERY_OBSERVATION",
    "logicalAttempt": 1,
    "errorCode": "OBSERVATION_ACK_MISSING",
    "effectOutcome": "COMMITTED"
  },
  {
    "recordKind": "SYNC_FAILURE",
    "observationKey": "FAIL:R:90000000-0000-4000-8000-000000000001:REPORT_READ:1",
    "caseId": "10000000-0000-4000-8000-000000000001",
    "weekStart": "2026-12-21",
    "failureAnchor": "R",
    "commandId": null,
    "refreshId": "90000000-0000-4000-8000-000000000001",
    "reportId": null,
    "stage": "REPORT_READ",
    "logicalAttempt": 1,
    "errorCode": "SOURCE_UNAVAILABLE",
    "effectOutcome": "UNVERIFIED"
  }
]
~~~

Mỗi object là một request008; gateway bổ sung current context/service headers. COMMAND_REQUESTED canonical command envelope dựng từ frozen snapshot + typed binding như mục4, không nhận actor từ body. Failure retry cùng object trả cùng receipt; sau DELIVERY failure chỉ thêm history. Refresh mới dùng refreshId mới và key FAIL:R khác.

## 10. G0.4B-R1 — Whole-envelope guard và JSON native authority (R03/R11)

Làm rõ operation010 hiện có, không thêm endpoint/table: header X-Delivery-Mode enum MANIFEST_CHECK/CHUNK, absent=CHUNK. 009 response headers required df-run-id/df-connection-id/df-record-count/df-expected-chunks (ASCII), kể cả empty[]. MANIFEST_CHECK dùng NiFi identity/connection/X-Run-Id; body toàn array0–200 từ009, không chunk selectors; Idempotency-Key=runId cho validation-only. CHUNK giữ header seq/chunkKey và1–20rows. Unknown mode400. Whole-array lexical bytes≤16MiB, chunk≤2MiB; raw vẫn≤2MiB, schema giới hạn field/cell lengths; oversize413, không truncate.

MANIFEST_CHECK trước **bất kỳ record reader/coercion/split**: backend parse nghiêm ngặt toàn array, kiểm total count theo manifest, ordinal1..N không missing/duplicate/reorder, mỗi connection/run/schema/rawRef/locator/sourceRevision/chunkSeq/chunkKey đúng manifest immutable. Kiểm closed envelope types/presence và normalized={title:null,status:null}. Backend009 self-check trước trả201/200. Fail→409 DF_MANIFEST_CONFLICT hoặc400 DF_SCHEMA_INVALID, không chunk receipt/result/counter effects, không chuyểnCOMPLETE; nếu009đãcommitCOMPLETE0 thìgiữnguyên businessstate. Guard success200 ManifestCheckAck {kind:MANIFEST_CHECK,state:VALIDATED,connectionId,runId,recordCount,expectedChunks};≤4KiB, không persistent receipt. Same key/body cho cùng ACK; body đổi vẫn validate, không shortcut success theo key.

Sau guard, ConvertRecord/UpdateRecord không lọc; SplitRecord20 giữ order. 010 CHUNK kiểm lại exact ordinal set/normalized values theo raw; không tin fragment.index thay manifest. Corruption sau guard→chunk reject/PARTIAL nếu prefix đã commit; không giả distributed rollback. Business-invalid row vẫn envelope hợp schema, đi20+1, ghi row error durable.

Native JSON chỉ ở DF raw/source_record.OCCURRENCE.original_cells. Wire không chuyển evidenceMetadata, kể cả null; rawRef+ordinal+JSON pointer làm scoped lookup, không raw-read endpoint mới. Ingest đọc native theo manifest, kiểm type/presence trước projection. Canonical source signature giữ field presence/native types/array order; không đồng nhất null/missing, 0/false, numeric string/number hay object/string.

| JSON task field | Native schema / behavior |
|---|---|
| taskKey/workRef/assigneeAccountId | required non-null strings≤128/64/128, nonempty |
| title/status | required non-null string≤200; status OPEN/IN_PROGRESS/DONE |
| createdAt/updatedAt/sourceRevision | required offset timestamp/offset timestamp/revision string1–64 |
| dueAt | optional, null hợp lệ; missing khác null trong raw/signature; non-null phải timestamp string |
| evidenceMetadata | optional null hoặc array0–20. Item closed object {kind:NOTE/URL/FILE_REF,reference:string1–256,label:null hoặc string≤200}; kind/reference required, label optional. Không fetch URL/upload. Wrong array/item type→row INVALID |
| Unknown record field | Raw giữ; row INVALID UNKNOWN_FIELD, không reader bỏ để biến valid |
| Unknown root / malformed JSON | File schema/structural422; raw giữ nếu đã nhận, count UNKNOWN nếu chưa phân định records, không success manifest giả |

originalFields chỉ chứa source keys có native string/null **trừ evidenceMetadata luôn bỏ**; number/boolean/array/object không stringify. fields là nullable-string lexical aliases; unsupported native values→null nhưng ingest vẫn kiểm original_cells nên không biến invalid thành valid. 009/010 CSV examples ở mục4 vẫn đúng; JSON fixture dưới đây riêng, không thay golden20.

### JSON source →009 response→010 guard/chunk

~~~json
{
  "rawRequest009": {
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
        "dueAt": null,
        "evidenceMetadata": [
          {
            "kind": "NOTE",
            "reference": "synthetic-note-42",
            "label": "Minh chứng mô phỏng"
          }
        ]
      },
      {
        "taskKey": "T43",
        "workRef": "UTH-43",
        "assigneeAccountId": "TASK-AN",
        "title": "Xây dựng chức năng đăng nhập",
        "status": "IN_PROGRESS",
        "createdAt": "2026-12-21T08:00:00+07:00",
        "updatedAt": "2026-12-22T10:00:00+07:00",
        "sourceRevision": "1",
        "dueAt": null,
        "evidenceMetadata": null
      },
      {
        "taskKey": "T44",
        "workRef": "UTH-44",
        "assigneeAccountId": "TASK-AN",
        "title": "Xây dựng chức năng đăng nhập",
        "status": "IN_PROGRESS",
        "createdAt": "2026-12-21T08:00:00+07:00",
        "updatedAt": "2026-12-22T10:00:00+07:00",
        "sourceRevision": "1"
      },
      {
        "taskKey": "T45",
        "workRef": "UTH-45",
        "assigneeAccountId": "TASK-AN",
        "title": "Xây dựng chức năng đăng nhập",
        "status": "IN_PROGRESS",
        "createdAt": "2026-12-21T08:00:00+07:00",
        "updatedAt": "2026-12-22T10:00:00+07:00",
        "sourceRevision": "1",
        "dueAt": null,
        "evidenceMetadata": {
          "kind": "NOTE",
          "reference": "wrong-array-type"
        }
      },
      {
        "taskKey": "T46",
        "workRef": "UTH-46",
        "assigneeAccountId": "TASK-AN",
        "title": "Xây dựng chức năng đăng nhập",
        "status": "IN_PROGRESS",
        "createdAt": "2026-12-21T08:00:00+07:00",
        "updatedAt": "2026-12-22T10:00:00+07:00",
        "sourceRevision": "1",
        "dueAt": null,
        "evidenceMetadata": [
          {
            "kind": "NOTE",
            "reference": "synthetic-note-42",
            "label": "Minh chứng mô phỏng"
          }
        ],
        "unexpectedNative": 0
      }
    ]
  },
  "response009": [
    {
      "schemaVersion": "1",
      "connectionId": "60000000-0000-4000-8000-000000000002",
      "runId": "50000000-0000-4000-8000-000000000002",
      "chunkSeq": 0,
      "chunkKey": "70000000-0000-4000-8000-000000000002",
      "ordinal": 1,
      "rawRef": "raw:demo-json-native-g01",
      "locator": {
        "kind": "JSON",
        "logicalOrdinal": 1,
        "physicalStartLine": null,
        "jsonPointer": "/records/0"
      },
      "sourceRevision": "1",
      "fields": {
        "externalId": "T42",
        "studentRef": "TASK-AN",
        "workRef": "UTH-42",
        "title": "Xây dựng chức năng đăng nhập",
        "status": "IN_PROGRESS",
        "workDate": null,
        "updatedAt": "2026-12-22T10:00:00+07:00"
      },
      "normalized": {
        "title": null,
        "status": null
      },
      "originalFields": {
        "taskKey": "T42",
        "workRef": "UTH-42",
        "assigneeAccountId": "TASK-AN",
        "title": "Xây dựng chức năng đăng nhập",
        "status": "IN_PROGRESS",
        "createdAt": "2026-12-21T08:00:00+07:00",
        "updatedAt": "2026-12-22T10:00:00+07:00",
        "sourceRevision": "1",
        "dueAt": null
      }
    },
    {
      "schemaVersion": "1",
      "connectionId": "60000000-0000-4000-8000-000000000002",
      "runId": "50000000-0000-4000-8000-000000000002",
      "chunkSeq": 0,
      "chunkKey": "70000000-0000-4000-8000-000000000002",
      "ordinal": 2,
      "rawRef": "raw:demo-json-native-g01",
      "locator": {
        "kind": "JSON",
        "logicalOrdinal": 2,
        "physicalStartLine": null,
        "jsonPointer": "/records/1"
      },
      "sourceRevision": "1",
      "fields": {
        "externalId": "T43",
        "studentRef": "TASK-AN",
        "workRef": "UTH-43",
        "title": "Xây dựng chức năng đăng nhập",
        "status": "IN_PROGRESS",
        "workDate": null,
        "updatedAt": "2026-12-22T10:00:00+07:00"
      },
      "normalized": {
        "title": null,
        "status": null
      },
      "originalFields": {
        "taskKey": "T43",
        "workRef": "UTH-43",
        "assigneeAccountId": "TASK-AN",
        "title": "Xây dựng chức năng đăng nhập",
        "status": "IN_PROGRESS",
        "createdAt": "2026-12-21T08:00:00+07:00",
        "updatedAt": "2026-12-22T10:00:00+07:00",
        "sourceRevision": "1",
        "dueAt": null
      }
    },
    {
      "schemaVersion": "1",
      "connectionId": "60000000-0000-4000-8000-000000000002",
      "runId": "50000000-0000-4000-8000-000000000002",
      "chunkSeq": 0,
      "chunkKey": "70000000-0000-4000-8000-000000000002",
      "ordinal": 3,
      "rawRef": "raw:demo-json-native-g01",
      "locator": {
        "kind": "JSON",
        "logicalOrdinal": 3,
        "physicalStartLine": null,
        "jsonPointer": "/records/2"
      },
      "sourceRevision": "1",
      "fields": {
        "externalId": "T44",
        "studentRef": "TASK-AN",
        "workRef": "UTH-44",
        "title": "Xây dựng chức năng đăng nhập",
        "status": "IN_PROGRESS",
        "workDate": null,
        "updatedAt": "2026-12-22T10:00:00+07:00"
      },
      "normalized": {
        "title": null,
        "status": null
      },
      "originalFields": {
        "taskKey": "T44",
        "workRef": "UTH-44",
        "assigneeAccountId": "TASK-AN",
        "title": "Xây dựng chức năng đăng nhập",
        "status": "IN_PROGRESS",
        "createdAt": "2026-12-21T08:00:00+07:00",
        "updatedAt": "2026-12-22T10:00:00+07:00",
        "sourceRevision": "1"
      }
    },
    {
      "schemaVersion": "1",
      "connectionId": "60000000-0000-4000-8000-000000000002",
      "runId": "50000000-0000-4000-8000-000000000002",
      "chunkSeq": 0,
      "chunkKey": "70000000-0000-4000-8000-000000000002",
      "ordinal": 4,
      "rawRef": "raw:demo-json-native-g01",
      "locator": {
        "kind": "JSON",
        "logicalOrdinal": 4,
        "physicalStartLine": null,
        "jsonPointer": "/records/3"
      },
      "sourceRevision": "1",
      "fields": {
        "externalId": "T45",
        "studentRef": "TASK-AN",
        "workRef": "UTH-45",
        "title": "Xây dựng chức năng đăng nhập",
        "status": "IN_PROGRESS",
        "workDate": null,
        "updatedAt": "2026-12-22T10:00:00+07:00"
      },
      "normalized": {
        "title": null,
        "status": null
      },
      "originalFields": {
        "taskKey": "T45",
        "workRef": "UTH-45",
        "assigneeAccountId": "TASK-AN",
        "title": "Xây dựng chức năng đăng nhập",
        "status": "IN_PROGRESS",
        "createdAt": "2026-12-21T08:00:00+07:00",
        "updatedAt": "2026-12-22T10:00:00+07:00",
        "sourceRevision": "1",
        "dueAt": null
      }
    },
    {
      "schemaVersion": "1",
      "connectionId": "60000000-0000-4000-8000-000000000002",
      "runId": "50000000-0000-4000-8000-000000000002",
      "chunkSeq": 0,
      "chunkKey": "70000000-0000-4000-8000-000000000002",
      "ordinal": 5,
      "rawRef": "raw:demo-json-native-g01",
      "locator": {
        "kind": "JSON",
        "logicalOrdinal": 5,
        "physicalStartLine": null,
        "jsonPointer": "/records/4"
      },
      "sourceRevision": "1",
      "fields": {
        "externalId": "T46",
        "studentRef": "TASK-AN",
        "workRef": "UTH-46",
        "title": "Xây dựng chức năng đăng nhập",
        "status": "IN_PROGRESS",
        "workDate": null,
        "updatedAt": "2026-12-22T10:00:00+07:00"
      },
      "normalized": {
        "title": null,
        "status": null
      },
      "originalFields": {
        "taskKey": "T46",
        "workRef": "UTH-46",
        "assigneeAccountId": "TASK-AN",
        "title": "Xây dựng chức năng đăng nhập",
        "status": "IN_PROGRESS",
        "createdAt": "2026-12-21T08:00:00+07:00",
        "updatedAt": "2026-12-22T10:00:00+07:00",
        "sourceRevision": "1",
        "dueAt": null
      }
    }
  ],
  "manifestCheckResponse010": {
    "kind": "MANIFEST_CHECK",
    "state": "VALIDATED",
    "connectionId": "60000000-0000-4000-8000-000000000002",
    "runId": "50000000-0000-4000-8000-000000000002",
    "recordCount": 5,
    "expectedChunks": 1
  },
  "chunkRequest010": [
    {
      "schemaVersion": "1",
      "connectionId": "60000000-0000-4000-8000-000000000002",
      "runId": "50000000-0000-4000-8000-000000000002",
      "chunkSeq": 0,
      "chunkKey": "70000000-0000-4000-8000-000000000002",
      "ordinal": 1,
      "rawRef": "raw:demo-json-native-g01",
      "locator": {
        "kind": "JSON",
        "logicalOrdinal": 1,
        "physicalStartLine": null,
        "jsonPointer": "/records/0"
      },
      "sourceRevision": "1",
      "fields": {
        "externalId": "T42",
        "studentRef": "TASK-AN",
        "workRef": "UTH-42",
        "title": "Xây dựng chức năng đăng nhập",
        "status": "IN_PROGRESS",
        "workDate": null,
        "updatedAt": "2026-12-22T10:00:00+07:00"
      },
      "normalized": {
        "title": "Xây dựng chức năng đăng nhập",
        "status": "IN_PROGRESS"
      },
      "originalFields": {
        "taskKey": "T42",
        "workRef": "UTH-42",
        "assigneeAccountId": "TASK-AN",
        "title": "Xây dựng chức năng đăng nhập",
        "status": "IN_PROGRESS",
        "createdAt": "2026-12-21T08:00:00+07:00",
        "updatedAt": "2026-12-22T10:00:00+07:00",
        "sourceRevision": "1",
        "dueAt": null
      }
    },
    {
      "schemaVersion": "1",
      "connectionId": "60000000-0000-4000-8000-000000000002",
      "runId": "50000000-0000-4000-8000-000000000002",
      "chunkSeq": 0,
      "chunkKey": "70000000-0000-4000-8000-000000000002",
      "ordinal": 2,
      "rawRef": "raw:demo-json-native-g01",
      "locator": {
        "kind": "JSON",
        "logicalOrdinal": 2,
        "physicalStartLine": null,
        "jsonPointer": "/records/1"
      },
      "sourceRevision": "1",
      "fields": {
        "externalId": "T43",
        "studentRef": "TASK-AN",
        "workRef": "UTH-43",
        "title": "Xây dựng chức năng đăng nhập",
        "status": "IN_PROGRESS",
        "workDate": null,
        "updatedAt": "2026-12-22T10:00:00+07:00"
      },
      "normalized": {
        "title": "Xây dựng chức năng đăng nhập",
        "status": "IN_PROGRESS"
      },
      "originalFields": {
        "taskKey": "T43",
        "workRef": "UTH-43",
        "assigneeAccountId": "TASK-AN",
        "title": "Xây dựng chức năng đăng nhập",
        "status": "IN_PROGRESS",
        "createdAt": "2026-12-21T08:00:00+07:00",
        "updatedAt": "2026-12-22T10:00:00+07:00",
        "sourceRevision": "1",
        "dueAt": null
      }
    },
    {
      "schemaVersion": "1",
      "connectionId": "60000000-0000-4000-8000-000000000002",
      "runId": "50000000-0000-4000-8000-000000000002",
      "chunkSeq": 0,
      "chunkKey": "70000000-0000-4000-8000-000000000002",
      "ordinal": 3,
      "rawRef": "raw:demo-json-native-g01",
      "locator": {
        "kind": "JSON",
        "logicalOrdinal": 3,
        "physicalStartLine": null,
        "jsonPointer": "/records/2"
      },
      "sourceRevision": "1",
      "fields": {
        "externalId": "T44",
        "studentRef": "TASK-AN",
        "workRef": "UTH-44",
        "title": "Xây dựng chức năng đăng nhập",
        "status": "IN_PROGRESS",
        "workDate": null,
        "updatedAt": "2026-12-22T10:00:00+07:00"
      },
      "normalized": {
        "title": "Xây dựng chức năng đăng nhập",
        "status": "IN_PROGRESS"
      },
      "originalFields": {
        "taskKey": "T44",
        "workRef": "UTH-44",
        "assigneeAccountId": "TASK-AN",
        "title": "Xây dựng chức năng đăng nhập",
        "status": "IN_PROGRESS",
        "createdAt": "2026-12-21T08:00:00+07:00",
        "updatedAt": "2026-12-22T10:00:00+07:00",
        "sourceRevision": "1"
      }
    },
    {
      "schemaVersion": "1",
      "connectionId": "60000000-0000-4000-8000-000000000002",
      "runId": "50000000-0000-4000-8000-000000000002",
      "chunkSeq": 0,
      "chunkKey": "70000000-0000-4000-8000-000000000002",
      "ordinal": 4,
      "rawRef": "raw:demo-json-native-g01",
      "locator": {
        "kind": "JSON",
        "logicalOrdinal": 4,
        "physicalStartLine": null,
        "jsonPointer": "/records/3"
      },
      "sourceRevision": "1",
      "fields": {
        "externalId": "T45",
        "studentRef": "TASK-AN",
        "workRef": "UTH-45",
        "title": "Xây dựng chức năng đăng nhập",
        "status": "IN_PROGRESS",
        "workDate": null,
        "updatedAt": "2026-12-22T10:00:00+07:00"
      },
      "normalized": {
        "title": "Xây dựng chức năng đăng nhập",
        "status": "IN_PROGRESS"
      },
      "originalFields": {
        "taskKey": "T45",
        "workRef": "UTH-45",
        "assigneeAccountId": "TASK-AN",
        "title": "Xây dựng chức năng đăng nhập",
        "status": "IN_PROGRESS",
        "createdAt": "2026-12-21T08:00:00+07:00",
        "updatedAt": "2026-12-22T10:00:00+07:00",
        "sourceRevision": "1",
        "dueAt": null
      }
    },
    {
      "schemaVersion": "1",
      "connectionId": "60000000-0000-4000-8000-000000000002",
      "runId": "50000000-0000-4000-8000-000000000002",
      "chunkSeq": 0,
      "chunkKey": "70000000-0000-4000-8000-000000000002",
      "ordinal": 5,
      "rawRef": "raw:demo-json-native-g01",
      "locator": {
        "kind": "JSON",
        "logicalOrdinal": 5,
        "physicalStartLine": null,
        "jsonPointer": "/records/4"
      },
      "sourceRevision": "1",
      "fields": {
        "externalId": "T46",
        "studentRef": "TASK-AN",
        "workRef": "UTH-46",
        "title": "Xây dựng chức năng đăng nhập",
        "status": "IN_PROGRESS",
        "workDate": null,
        "updatedAt": "2026-12-22T10:00:00+07:00"
      },
      "normalized": {
        "title": "Xây dựng chức năng đăng nhập",
        "status": "IN_PROGRESS"
      },
      "originalFields": {
        "taskKey": "T46",
        "workRef": "UTH-46",
        "assigneeAccountId": "TASK-AN",
        "title": "Xây dựng chức năng đăng nhập",
        "status": "IN_PROGRESS",
        "createdAt": "2026-12-21T08:00:00+07:00",
        "updatedAt": "2026-12-22T10:00:00+07:00",
        "sourceRevision": "1",
        "dueAt": null
      }
    }
  ],
  "chunkResponse010": {
    "receiptId": "80000000-0000-4000-8000-000000000002",
    "kind": "CHUNK",
    "connectionId": "60000000-0000-4000-8000-000000000002",
    "runId": "50000000-0000-4000-8000-000000000002",
    "chunkSeq": 0,
    "chunkKey": "70000000-0000-4000-8000-000000000002",
    "state": "COMMITTED",
    "terminalCount": 5,
    "accepted": 3,
    "duplicate": 0,
    "invalid": 2,
    "runState": "COMPLETE"
  }
}
~~~

rawRequest009 là raw body application/octet-stream; các phần khác là messages riêng, wrapper minh họa không là DTO endpoint. Wrong type/unknown field rows4/5 →2errors, accepted3, không filter. Empty records=[]→009[]/COMPLETE0,010 MANIFEST_CHECK xác minh0 rồi dừng, không CHUNK. Malformed body (records array chưa đóng)→422/count UNKNOWN; cùng generation/body replay run/manifest cũ. dueAt=null giữ scalar null, missing không thêm key; evidenceMetadata chỉ ở raw/occurrence.

ReportObservation.capturedAt là optional UTC; server dùng receivedAt nếu thiếu, không thuộc semantic hash. COMMAND_REQUESTED envelope là giá trị server dựng từ immutable snapshot và typed binding, không yêu cầu body generic payload/canonical field ẩn. Selection current lookup và response examples đã đồng bộ; snapshot006 bắt buộc decisions ngay cả selectionEvents=[].

009 kiểm lexical response≤16MiB trước success; vượt bound thì413 DF_INPUT_LIMIT/file quarantine, không truncate hoặc trả manifest success giả. Raw≤2MiB không thay kiểm response size; source lỗi không được confirm như fresh.

## 11. Decision-only confirmation contract (R05 bổ sung)

ConfirmationResponse bổ sung required snapshotKind REPORT_READY/DECISION_ONLY và reportReady boolean. PREVIEW report-ready: stateREADY,projection hợp lệ,snapshotId/version=null. PREVIEW decision-only: stateDECISION_READY,projection=null,selectedWorkCount/selectedEvidenceCount=0,snapshotId/version=null. CONFIRM tương ứng stateCONFIRMED hoặcDECISIONS_CONFIRMED, snapshotId/version bắt buộc; reportReady=false chỉDECISION_ONLY. Blocking errors vẫn chặn mutation; không có selection lẫn quyết định cần lưu→422.

expectedProjection tại CONFIRM REPORT_READY bắt buộc object bằng server preview; DECISION_ONLY bắt buộc null. Cả hai giữ expected vector/Idempotency-Key/current authority và ROOT-CAS, decisions+audit+snapshot cùng TX. SnapshotResponse006 bổ sung required snapshotKind/reportReady, projection nullable **chỉ DECISION_ONLY**, và typed decisions dù selected lists rỗng. 003 từ chối DECISION_ONLY với422 DF_REQUIRED_VALUE/reason DECISION_ONLY_SNAPSHOT,0UTBwriter. Không endpoint thứ11 hoặc bảng mới.

Ví dụ bên dưới là các messages riêng của cùng confirmation workflow: existing valid result chưa có link có thể loại và lưu khi0selectedworks. Không coi checkpoint là report đã sẵn sàng.

~~~json
{
  "confirmationRequest": {
    "caseId": "10000000-0000-4000-8000-000000000001",
    "weekStart": "2026-12-21",
    "mode": "CONFIRM",
    "expected": {
      "candidateVersion": 3,
      "mappingVersion": 1,
      "linkVersion": 1,
      "ruleVersion": "dq-v1+projection-v1",
      "coverageVersion": 2,
      "sourceVersions": [
        "c1000000-0000-4000-8000-000000000052"
      ]
    },
    "proposal": {
      "links": [],
      "statusResolutions": [],
      "selectionDecisions": [
        {
          "targetKind": "EVIDENCE",
          "targetId": "c4000000-0000-4000-8000-000000000052",
          "decision": "EXCLUDE",
          "expectedDecisionVersion": 0,
          "reason": "Minh chứng chưa liên kết công việc trong tuần."
        }
      ],
      "acknowledgedWarnings": [
        "SOURCE_B_EMPTY"
      ]
    },
    "expectedProjection": null
  },
  "confirmationResponse": {
    "mode": "CONFIRM",
    "state": "DECISIONS_CONFIRMED",
    "snapshotKind": "DECISION_ONLY",
    "reportReady": false,
    "snapshotId": "20000000-0000-4000-8000-000000000002",
    "snapshotVersion": 2,
    "projection": null,
    "selectedWorkCount": 0,
    "selectedEvidenceCount": 0,
    "blockingErrors": [],
    "warnings": [
      "NO_REPORT_READY"
    ]
  },
  "snapshotResponse": {
    "snapshotId": "20000000-0000-4000-8000-000000000002",
    "snapshotVersion": 2,
    "snapshotKind": "DECISION_ONLY",
    "reportReady": false,
    "projection": null,
    "selectedResultIds": [],
    "selectedSourceVersions": [],
    "evidenceManifest": [],
    "decisions": {
      "inputPlan": {
        "links": [],
        "statusResolutions": [],
        "selectionDecisions": [
          {
            "targetKind": "EVIDENCE",
            "targetId": "c4000000-0000-4000-8000-000000000052",
            "decision": "EXCLUDE",
            "expectedDecisionVersion": 0,
            "reason": "Minh chứng chưa liên kết công việc trong tuần."
          }
        ],
        "acknowledgedWarnings": [
          "SOURCE_B_EMPTY"
        ]
      },
      "selectionEvents": [
        {
          "targetKind": "EVIDENCE",
          "targetId": "c4000000-0000-4000-8000-000000000052",
          "decision": "EXCLUDE",
          "fromVersion": 0,
          "toVersion": 1,
          "reason": "Minh chứng chưa liên kết công việc trong tuần.",
          "actorId": "01000000-0000-4000-8000-000000000001",
          "decidedAt": "2026-12-23T06:00:00Z",
          "sourceVersionId": "c1000000-0000-4000-8000-000000000052",
          "processingSignature": "schema1/nifi-v1/dq-v1"
        }
      ]
    },
    "caseId": "10000000-0000-4000-8000-000000000001",
    "weekStart": "2026-12-21",
    "inputVector": {
      "candidateVersion": 3,
      "mappingVersion": 1,
      "linkVersion": 1,
      "ruleVersion": "dq-v1+projection-v1",
      "coverageVersion": 2,
      "sourceVersions": [
        "c1000000-0000-4000-8000-000000000052"
      ]
    },
    "appliedVector": {
      "candidateVersion": 4,
      "mappingVersion": 1,
      "linkVersion": 1,
      "ruleVersion": "dq-v1+projection-v1",
      "coverageVersion": 2,
      "sourceVersions": [
        "c1000000-0000-4000-8000-000000000052"
      ]
    },
    "coverage": {
      "A": "COMPLETE",
      "B": "EMPTY"
    },
    "confirmedBy": "01000000-0000-4000-8000-000000000001",
    "confirmedAt": "2026-12-23T06:00:00Z",
    "commands": []
  },
  "reopenedSelection": {
    "targetKind": "EVIDENCE",
    "targetId": "c4000000-0000-4000-8000-000000000052",
    "selection": "EXCLUDED",
    "decisionVersion": 1,
    "reason": "Minh chứng chưa liên kết công việc trong tuần."
  }
}
~~~

RESTORE version1+manual link cùng scope trong plan tiếp theo tạo eventv2 và REPORT_READY khi có selected evidence; checkpointv1 không đổi. Nếu sourceB EMPTY, cần acknowledged warning SOURCE_B_EMPTY; request ví dụ phải được explicit acknowledge trước CONFIRM.

Compatibility note: API counts/families và logical table counts giữ baseline. DTO fields/discriminator ởv1.1 làm rõ các sửa đổi được giao, chưa có client implementation/deployed contract được xác minh. Developer phải dùng schema v1.1; nếu phát hiện client/schema đang triển khai khác, ghi compatibility change review trước sửa runtime, không tự coi tương thích đã được kiểm.

## R03-C — COMPLETE0, validation-only và confirmation eligibility

Chọn phương án **không lưu thêm trạng thái MANIFEST_CHECK**. Backend biết009đã parse/validate nguồn vàcommit raw/manifest/PREPAREreceipt; backend không biết NiFi đã nhận successACK007 hay chưa. Không có field MANIFEST_VALIDATED cóthểquery P0; không dùngprovenance/log nhưDBbusinessflag. Không thêm enum/table/operation.

| Trục | Empty full snapshot hợp lệ | Nếu007/010MANIFEST_CHECK lỗi hoặcACKmất |
|---|---|---|
| Business processing | 009COMMIT:record_count0,chunk_count0,EOFtrue,terminal0,PREPAREreceipt;stateCOMPLETE/coverageEMPTY | GiữCOMPLETE0,bằngchứngraw/schema/manifest từ009khôngbịrollbackgiả |
| Manifest validation call | 010chỉđọcbody[] so vớistoredmanifest;successACKephemeral | KhôngfakeVALIDATED;noCHUNKreceipt/counter/result/work;log/retainedrequest ởNiFi;backendkhôngqueryđược“ACKđãnhận” |
| Transport lane | NiFinhậnvalidEMPTYACK→terminal,no006/008/009/011 | NiFichưathànhcông:boundedretrytransient/malformedACK,samebody/runkey;4xx/3xxterminal,errorretained. Khôngchunkrỗng |
| Student confirmation | Eligibility dựa **durablebusinessdata009** +currentauthority/freshness/EMPTYwarningacknowledged/otherselectedworks, không phụthuộcACKstatekhônglưu | Cóthểconfirm nếuđủbusinessguards vàexplicitEMPTYack;UIchỉnóiEMPTYxácđịnhtạiPREPARE,khôngnóiNiFifullpipelineđãsuccess. Nếucả2EMPTY/0selected và0decisionmutation→422;decision-only theoR05 |

Đây là quyếtđịnh kỹthuật làmrõbaselineCOMPLETE0/validation-only,khôngcamkếtend-to-endtransportgatechưađượcduyệt. Nếu tươnglai muốn **bắt buộc query durable guard-success** trướcconfirm, cầnCHANGE_PROPOSAL ghi evidence/state/contract mới vàeffort; khônggiảđãcótrong11bảng.

Nonemptyrun chưa đủCHUNKreceipts vẫnPREPARED/PARTIAL vàblockconfirm. Lỗi local017 khôngtựUPDATErunFAILED;backend chưa nhậncall thìchỉbiếtstateđangthiếureceipt. Retainederror/NiFioperator làtransportdiagnostic,khônghealthAPIẩn. API005đọcbusinesscoverage,khôngtuyênbốNiFiDOWN/guardACKsuccess.

Ví dụMCempty: X-Delivery-Mode=MANIFEST_CHECK,X-Run-Id=<runUUID>,X-Connection-Id=<connectionUUID>,Idempotency-Key=<same runUUID>,khôngX-Chunk-Seq;body[]→ACK200recordCount0/expectedChunks0. Samekeybody[extra]→409/countmismatch,COMPLETE0khôngđổi. MC201rows→422;CHUNK[]→400;unknownmode400;payloadlimits16MiB/2MiB kiểmstreambound.

## R2 — Complete mode message examples

Mỗi message là một HTTP request/response độc lập. Wrapper chỉ phục vụ đọc/QA tài liệu, không là DTO endpoint. Empty run đã có durable PREPARE proof; mode validation không ghi proof mới.

~~~json
{
  "exampleType": "R2_MODE_MESSAGES",
  "messages": [
    {
      "mode": "MANIFEST_CHECK",
      "request": {
        "method": "POST",
        "route": "/internal/v1/ingest-chunks",
        "headers": {
          "X-Connection-Id": "60000000-0000-4000-8000-000000000001",
          "Content-Type": "application/json",
          "X-Delivery-Mode": "MANIFEST_CHECK",
          "X-Run-Id": "50000000-0000-4000-8000-000000000000",
          "Idempotency-Key": "50000000-0000-4000-8000-000000000000"
        },
        "body": []
      },
      "response": {
        "http": 200,
        "body": {
          "kind": "MANIFEST_CHECK",
          "state": "VALIDATED",
          "connectionId": "60000000-0000-4000-8000-000000000001",
          "runId": "50000000-0000-4000-8000-000000000000",
          "recordCount": 0,
          "expectedChunks": 0
        }
      },
      "businessPrecondition": {
        "recordCount": 0,
        "chunkCount": 0,
        "eof": true,
        "state": "COMPLETE",
        "prepareReceiptPresent": true
      }
    },
    {
      "mode": "MANIFEST_CHECK",
      "request": {
        "method": "POST",
        "route": "/internal/v1/ingest-chunks",
        "headers": {
          "X-Connection-Id": "60000000-0000-4000-8000-000000000001",
          "Content-Type": "application/json",
          "X-Delivery-Mode": "MANIFEST_CHECK",
          "X-Run-Id": "50000000-0000-4000-8000-000000000001",
          "Idempotency-Key": "50000000-0000-4000-8000-000000000001"
        },
        "body": [
          {
            "schemaVersion": "1",
            "connectionId": "60000000-0000-4000-8000-000000000001",
            "runId": "50000000-0000-4000-8000-000000000001",
            "chunkSeq": 0,
            "chunkKey": "70000000-0000-4000-8000-000000000001",
            "ordinal": 1,
            "rawRef": "raw:demo-journal-g01",
            "locator": {
              "kind": "CSV",
              "logicalOrdinal": 1,
              "physicalStartLine": 2,
              "jsonPointer": null
            },
            "sourceRevision": "1",
            "fields": {
              "externalId": "J42",
              "studentRef": "AN01",
              "workRef": "UTH-42",
              "title": "Xây dựng chức năng đăng nhập",
              "status": "DONE",
              "workDate": "2026-12-22",
              "updatedAt": "2026-12-22T10:00:00+07:00"
            },
            "normalized": {
              "title": null,
              "status": null
            },
            "originalFields": {
              "schemaVersion": "1",
              "journalId": "J42",
              "studentRef": "AN01",
              "workDate": "2026-12-22",
              "workRef": "UTH-42",
              "title": "Xây dựng chức năng đăng nhập",
              "declaredStatus": "DONE",
              "updatedAt": "2026-12-22T10:00:00+07:00",
              "sourceRevision": "1"
            }
          }
        ]
      },
      "response": {
        "http": 200,
        "body": {
          "kind": "MANIFEST_CHECK",
          "state": "VALIDATED",
          "connectionId": "60000000-0000-4000-8000-000000000001",
          "runId": "50000000-0000-4000-8000-000000000001",
          "recordCount": 1,
          "expectedChunks": 1
        }
      }
    },
    {
      "mode": "CHUNK",
      "request": {
        "method": "POST",
        "route": "/internal/v1/ingest-chunks",
        "headers": {
          "X-Connection-Id": "60000000-0000-4000-8000-000000000001",
          "Content-Type": "application/json",
          "X-Delivery-Mode": "CHUNK",
          "X-Run-Id": "50000000-0000-4000-8000-000000000001",
          "X-Chunk-Seq": "0",
          "Idempotency-Key": "70000000-0000-4000-8000-000000000001"
        },
        "body": [
          {
            "schemaVersion": "1",
            "connectionId": "60000000-0000-4000-8000-000000000001",
            "runId": "50000000-0000-4000-8000-000000000001",
            "chunkSeq": 0,
            "chunkKey": "70000000-0000-4000-8000-000000000001",
            "ordinal": 1,
            "rawRef": "raw:demo-journal-g01",
            "locator": {
              "kind": "CSV",
              "logicalOrdinal": 1,
              "physicalStartLine": 2,
              "jsonPointer": null
            },
            "sourceRevision": "1",
            "fields": {
              "externalId": "J42",
              "studentRef": "AN01",
              "workRef": "UTH-42",
              "title": "Xây dựng chức năng đăng nhập",
              "status": "DONE",
              "workDate": "2026-12-22",
              "updatedAt": "2026-12-22T10:00:00+07:00"
            },
            "normalized": {
              "title": "Xây dựng chức năng đăng nhập",
              "status": "DONE"
            },
            "originalFields": {
              "schemaVersion": "1",
              "journalId": "J42",
              "studentRef": "AN01",
              "workDate": "2026-12-22",
              "workRef": "UTH-42",
              "title": "Xây dựng chức năng đăng nhập",
              "declaredStatus": "DONE",
              "updatedAt": "2026-12-22T10:00:00+07:00",
              "sourceRevision": "1"
            }
          }
        ]
      },
      "response": {
        "http": 200,
        "body": {
          "receiptId": "80000000-0000-4000-8000-000000000001",
          "kind": "CHUNK",
          "connectionId": "60000000-0000-4000-8000-000000000001",
          "runId": "50000000-0000-4000-8000-000000000001",
          "chunkSeq": 0,
          "chunkKey": "70000000-0000-4000-8000-000000000001",
          "state": "COMMITTED",
          "terminalCount": 1,
          "accepted": 1,
          "duplicate": 0,
          "invalid": 0,
          "runState": "COMPLETE"
        }
      }
    }
  ]
}
~~~

## G0.4C — Approved corrections and planning baseline

### Current API-010 handling order — F01/F02/F03

Serviceauthentication→current authorization→scope/connection→requeststructure/nativebytes→resolveimmutablemanifest→ROOT/runlocks→immutable receipt read dưới ROOT/run locks; không lấy child receipt row lock sớm→verifykeybinding/hash/canonicalpayload→returnoriginalverifiedreceipt200. Chỉ **không có receipt** mới xét current run PREPARED/PARTIAL để tạo neweffect. Không áp guard PREPARED/COMPLETE0 chung trước receipt replay. COMPLETE không cho neweffect, nhưng lastchunklostACK replay hợp lệ trả 200 cùng receipt;0counter/audit/effectlần2. Samekeydifferentbody409DF_IDEMPOTENCY_CONFLICT;missingreceiptCOMPLETE/wrongmanifest409DF_MANIFEST_CONFLICT; expiredproof409DF_MISSING_CONTENT;revoked403/hidden404trướcreceiptlookup/disclosure. MISSING_CONTENT là availability không newrunenum. Replayrunold không reactivategeneration.

MANIFEST_CHECK vẫnreadonlyvalidation/0businessreceipt; CHUNK giữ effect/receipt/counter/auditlocalTX. ACK typedflat6/12fields vẫn limit 4096UTF8 bytes; serializer outputASCII JSON grammar,application/json UTF8, identityencoding;source/reportUnicode không bị hạn chế. NiFi007/011capture4097,validateencoding/ASCII/boundary trước success, không dựaContent-Length. GateAphảiprovecapture/decoderinstalled; fallbackcontentstrategy chưa approved.

API001/005per-sourceprojectionnullablelastReceivedAt=PREPAREcommitted_at, lastSuccessfulProcessingAt=durableterminalbatch, lastFeedbackSynchronizationAt=report_syncsuccessfulobservation; khôngnewtable/healthAPI. Knownreceivedsnapshot không là upstreamfullycaughtup. COMPLETE0proofdựa009durablebusinessdata+explicitEMPTYack/currentguards, không queryguard-successstate chưa lưu.

State/statusmatrix đầy đủ ở [F01–F03 correction](../03-implementation-plan/01_G04B_FINAL_CORRECTIONS.md); examplesv1.2 không xungđột vẫn hợp lệ. P1contracts5 operations dùng C-P1-API riêng PROPOSED, không âmthầmtăng10P0 operations.

### F02 — Original receipt không phải current run state

Receipt replay giữ nguyên runState tại thời điểm commit của receipt. Replay chunk 0 sau khi run COMPLETE có thể trả original receipt ghi PARTIAL; không sửa receipt cũ, không lùi durable run/coverage hoặc reactivate generation cũ. UI/current confirmation lấy existing API005/001 và current authority, không suy current database state chỉ từ ACK lịch sử.
