# Report snapshot and synchronization

| Thuộc tính | Giá trị |
|---|---|
| Document ID | DF-DOC-12 |
| Version / date | 1.2 / 23/12/2026 |
| Status | CURRENT_SPECIFICATION — G0.4B-R2 v1.2; RUNTIME_VERIFICATION = NOT_RUN |
| Purpose / scope | Nguồn chuẩn confirmation, command binding, projection và revision-bound feedback. |
| Approved baseline | G4AR1-DEC-001–008; USER_CONFIRMED, trừ DEC-004 là USER_CONFIRMED_AS_DESIGN_BASELINE |
| Related documents | [Điều hướng](README.md), [Approved baseline](01_APPROVED_DECISION_BASELINE.md), [RTM](15_REQUIREMENTS_TRACEABILITY_MATRIX.md) |
| Assumptions | NEEDS_RUNTIME_VERIFICATION: Gate A/B; mọi ngưỡng hiệu năng là DESIGN_TARGET_NOT_BENCHMARKED |

## Confirmation state và atomic boundary

UI tạo confirmation plan gồm manual links, status resolutions và selection decisions. Chưa CONFIRM thì proposal chỉ trong memory phiên và chưa là audit decision; network/validation errors phải giữ input. PREVIEW trên DF-API-002/007 tính server projection, không lưu business decisions/snapshot. CONFIRM xác thực lại current authority và toàn bộ source/candidate/mapping/link/rule/coverage vectors, lock ROOT rồi apply quyết định + audit + frozen snapshot cùng DF TX.

Client gửi expectedProjection nhận từ PREVIEW ở CONFIRM: object cho REPORT_READY, null cho DECISION_ONLY; server recompute và so để tránh xác nhận màn cũ. Không dùng client text làm proof dữ liệu nguồn. evidence_manifest freeze cả result/sourceVersion/selectedOccurrence/rawRef/originalLocator/sourceRevision/collectedAt/process/link/mapping versions cho mỗi selected evidence. Không chỉ giữ result ID rồi lấy locator mới nhất khi xem lại. input_vector là trước plan; applied_vector ghi versions sau link/resolution/selection, cả hai giữ trong snapshot. Cùng confirmation key/payload trả S1; khác payload conflict, không snapshot thứ hai.

~~~mermaid
flowchart LR
 A[Candidate và source vector hiện hành] --> P[SV sửa proposal cục bộ]
 P --> V[HTTP PREVIEW - không business write]
 V --> R[SV kiểm content và warnings]
 R --> C[HTTP CONFIRM explicit]
 C --> G{Current authority và vector còn đúng}
 G -->|Không| E[409 hoặc deny - giữ input]
 G -->|Có| T[DF local TX - decisions audit snapshot]
 T --> S[Immutable S1]
 S --> N[Source hoặc quyết định mới chỉ tạo candidate mới]
~~~

## Durable command trước report effect

DF-DB-011 COMMAND là state của delivery workflow, không delegated authorization intent. Handoff phải:
1. Browser giữ commandId UUID cho request hiện tại, gửi header cùng key. Không dùng browser storage làm nguồn khôi phục duy nhất.
2. Gateway current session/CSRF/scope preflight, resolve canonical action/target/version. Không nhận role/actor từ body.
3. POST DF-API-008 COMMAND_REQUESTED, DF kiểm snapshot scope và commit typed binding. COMMAND_REQUESTED kèm dispatchAttempt/expectedCommandVersion, allocate tối đa 3 attempts theo CAS; replay cùng attempt không tăng. Chưa durable ACK thì **không gọi UTB writer**.
4. GET DF-API-006 exact snapshot/version và command binding; validate field limits. Mọi HTTP kết thúc trước writer TX.
5. Fresh check session/account/securityVersion/current case/permission. Outer ledger dùng operation code riêng với commandId và normalized bound payload. Canonical command dùng cùng UUID trong namespace operation khác, không tự tạo key mới.
6. UTB local TX chứa outer ledger + canonical writer + native audit. Không direct table write hoặc distributed transaction.
7. Sau commit, POST DELIVERY observation/receipt sang DF ngoài TX. Mất observation → SYNC_PENDING, không làm report đã commit biến mất.
8. UI nhận report link; SV kiểm/sửa rồi submit tại UTB.

Unique command binding là scope + snapshotId/version + action + targetReportId + expectedReportVersion với null chuẩn hóa rõ. COMMAND_REQUESTED trùng binding khác commandId trả 409 COMMAND_ALREADY_EXISTS và current authorized command reference; không chạy writer thứ hai. Preview 001/005 trả pending/delivered command để browser mở lại tìm được params/key gốc.

~~~mermaid
sequenceDiagram
 participant S as SV browser
 participant U as UTB gateway mới
 participant D as DF mới
 participant L as Existing UTB ledger and writer
 S->>U: POST handoff - session CSRF commandId
 U->>U: Current scope preflight TX ends
 U->>D: HTTP COMMAND_REQUESTED - gateway identity
 D->>D: DF command TX commits
 D-->>U: Durable binding ACK
 U->>D: HTTP GET exact snapshot
 D-->>U: Frozen projection and versions
 U->>U: Fresh session account authority check
 U->>L: Short local TX - outer ledger and canonical command
 L-->>U: Commit-confirmed receipt
 U->>D: HTTP DELIVERY outside UTB TX
 D-->>U: Observation ACK
 U-->>S: DRAFT link
~~~

Report create không tự thành update khi đã tồn tại. UPDATE_DRAFT chỉ được phép nếu report trước đã bind DF delivery, còn DRAFT, current content bằng last delivered projection và SV explicit action/CAS. Manual edit khác projection, SUBMITTED hoặc REVIEWED phải dừng và mở UTB, không merge/overwrite tự động.

## Projection và limits

| Trường | Canonical business content / constraints |
|---|---|
| completedWork | Required 1–10000 Unicode code points |
| difficulties | Required non-null, 0–5000 code points; empty hợp lệ |
| nextPlan | Required 1–5000 code points |
| evidenceFileIds | Ordered UUID list, max 20, không tự sort/dedupe; create bắt buộc [] theo source |

Nguồn R1 G4AR1-EVD-047:17–23 và EVD-048:19–49; ReportDtos hiện đọc lại ở G0.4B kiểm input/update/read version. Không thêm provenance ngoài ReportJson whitelist. Source evidence manifest giữ DF; text lineage ngắn nằm trong completedWork và phải tính length trước confirm/handoff. Quá limit chặn với lỗi field, SV giảm selection/điều chỉnh nguồn; không truncate hoặc tự rút gọn mất minh chứng.

Normalization compare v1: Unicode NFC; CRLF/CR→LF; trim Unicode whitespace đầu/cuối theo policy; giữ khoảng trắng/dòng bên trong. Null không ép thành empty; required null invalid. File ID order/cardinality giữ nguyên. State/version/dueAt/lateFlag/submittedAt/reviewedAt/capturedAt không là content comparison. So selected values trực tiếp; standardized digest chỉ tối ưu, không hash toàn response hoặc tự thiết kế thuật toán.

SAME_CONTENT chỉ chứng minh selected fields và file IDs bằng nhau, không chứng minh bytes attachments nếu chưa đọc/đối chiếu được. Thiếu quyền/content/metadata cần thiết → UNVERIFIED.

## Official lifecycle và native actions

~~~mermaid
stateDiagram-v2
 [*] --> DRAFT: SV create native hoặc guarded handoff
 DRAFT --> DRAFT: SV native edit hoặc guarded update
 DRAFT --> SUBMITTED: SV submit native
 SUBMITTED --> REVIEWED: Current Mentor nhận xét
 SUBMITTED --> DRAFT: SV creates NEW revision
 REVIEWED --> DRAFT: SV creates NEW revision
~~~

New revision không sửa state của history cũ. REVIEWED là đã nhận xét, không APPROVED. NiFi/DF không submit hoặc tạo revision thay SV trong P0.

## Refresh, late feedback và history

DF-API-004 read current report và requested/known revisions qua existing scoped services. Gateway đọc revision trước/review/sau; chỉ ghi REVIEW observation khi reportId/revisionNo/entityVersion/reviewedAt nhất quán. Nếu race, bounded re-read tối đa 3 rồi UNVERIFIED. ReportDtos.from trả version của revision được đọc, không mặc định version current root.

Nếu SV đã sửa S1, submit/review revision 1 rồi tạo revision 2 trước khi mở DF: đọc revision 1 giữ projection thực và comment 1 trong history; current 2 không nhận comment 1. Có thể khôi phục submitted **content** từ REVIEWED revision vì domain không sửa content khi review, nhưng submitted entityVersion không đọc được phải để unknown; không bịa observation SUBMITTED/version. Current watermark theo revision/entityVersion không lùi vì receipt DRAFT cũ hoặc review 1 đến muộn.

Refresh mặc định xử lý tối đa 20 revisions đã biết; response historyComplete=false/next selector nếu còn. Người dùng chọn revision cụ thể qua cùng API004, không hidden history endpoint. P0 fixture có 2 revisions; không silent truncate. Source read thiếu quyền trả availability/error, không biến cached history thành current authorized proof.

~~~mermaid
sequenceDiagram
 participant S as SV
 participant U as UTB existing report
 participant G as Gateway mới
 participant D as DF mirror mới
 S->>U: Sửa draft S1 và submit revision 1
 U->>U: Mentor review revision 1
 S->>U: Tạo revision 2 DRAFT
 S->>G: Refresh khi mở lại DF
 G->>U: Read current revision 2
 U-->>G: Current2 và version
 G->>U: Read revision 1 - review 1 - read revision 1
 U-->>G: Consistent content1 và comment 1
 G->>D: REVIEW observation revision 1
 G->>D: CURRENT observation revision 2
 D-->>G: History1 riêng - current 2 không có review 1
 G-->>S: NEW_REVISION_AVAILABLE và nội dung đã sửa
~~~

## Trạng thái mirror và failure semantics

| DF state | Điều kiện / UI behavior |
|---|---|
| SAME_CONTENT | Có đủ quyền/proof, canonical selected fields bằng delivered projection; state-only change không modified |
| MODIFIED_IN_UTBRIDORA | Content hoặc ordered attachment IDs khác; giữ delivered S1 và current riêng |
| NEW_REVISION_AVAILABLE | Current revision tăng; history cũ không gắn sang mới |
| UNVERIFIED | Thiếu quyền/content, inconsistent pair, expired receipt thiếu proof hoặc unknown commit outcome |
| SYNC_PENDING | Command/observation chưa được đối soát xong; lastSuccessfulSyncAt giữ riêng |
| SYNC_FAILED | Retry budget hết/terminal error, không báo report thất bại chắc chắn nếu effect outcome chưa rõ |

Ledger response TTL 24 giờ được đọc lại từ OperationLedger: source lines 95–109. Scoped receipt-read adapter mới phải check current actor/organization/ownership trước query existing operation row; không writer trong refresh. Trong TTL có thể lấy lại outer receipt đúng command; sau TTL chỉ read-only reconcile bằng effectRef/report/snapshot nếu đủ proof. Không re-execute hoặc tạo key mới. 0 bảng UTB mới chỉ khả thi nếu Gate B chứng minh adapter/schema/retention này.

No background synchronization khi đóng trang. Một request đã được server nhận có thể hoàn tất; không dùng browser cancel như đảm bảo chưa commit. Xem [recovery](13_ERROR_HANDLING_AUDIT_AND_RECOVERY.md) và tests R1 mapping ở [test specification](14_TEST_SPECIFICATION_AND_ACCEPTANCE.md).

## G0.4B-R1 — Command state machine và proof (R09)

DESIGN_V1_1. Ba trục độc lập: command REQUESTED/IN_PROGRESS/EXPIRED, effect COMMITTED/NOT_COMMITTED/UNVERIFIED, synchronization DELIVERED/SYNC_PENDING/SYNC_FAILED. committed=true/false/null tương ứng effect proof, không suy từ HTTP timeout. DF command không phải UTB authorization grant.

~~~mermaid
stateDiagram-v2
 [*] --> REQUESTED: DF durable reserve
 REQUESTED --> IN_PROGRESS: dispatch reserved and writer running
 REQUESTED --> NOT_COMMITTED: scoped fenced absence proof
 IN_PROGRESS --> UNVERIFIED: timeout or lock timeout
 IN_PROGRESS --> COMMITTED: atomic UTB receipt
 NOT_COMMITTED --> IN_PROGRESS: explicit same-command retry
 COMMITTED --> DELIVERED: immutable delivery ACK
 COMMITTED --> SYNC_PENDING: delivery ACK unavailable
 SYNC_PENDING --> DELIVERED: read-only receipt reconciliation
 UNVERIFIED --> COMMITTED: authorized receipt proof
 UNVERIFIED --> NOT_COMMITTED: authorized fenced lookup
 REQUESTED --> EXPIRED: response recovery window elapsed
 UNVERIFIED --> EXPIRED: window elapsed
 EXPIRED --> DELIVERED: read-only historical proof only
~~~

NOT_COMMITTED chỉ là kết quả **tại thời điểm đọc có fencing**, không là suy đoán từ ledger absent. Adapter UTB mới cùng operations package dùng server-derived actor/org + operation DF_DRAFT_HANDOFF + command UUID, current scope guard trước query; read transaction ngắn trên existing operation_records với locking read đúng complete unique key và isolation InnoDB REPEATABLE READ đã xác minh. SELECT FOR UPDATE phải chờ competing writer giữ cùng key kết thúc; timeout →IN_PROGRESS/UNVERIFIED, không false. Không insert reservation khi đọc. Exact-key absence sau lock + canonical target/case-week read không có effect/binding mâu thuẫn mới đủ point-in-time NOT_COMMITTED. Proof trả commandId/binding hash/observedAt/commandVersion/deadline; không sử dụng absence từ nonlocking SELECT hoặc replica.

Lock kết thúc trước HTTP/UI; writer cũ có thể bắt đầu sau proof. Vì vậy explicit retry giữ **cùng commandId, cùng canonical payload**, re-authorize và đi existing unique ledger trong cùng report TX để serialize/replay, không dựa proof để bỏ ledger. READ_COMMITTED, thiếu index, không thể chứng minh lock/authority/unique behavior hoặc không phân biệt effect đã commit mà receipt mất →Gate B INCONCLUSIVE/BLOCKED cho retry, UI chỉ reconcile; nếu cần bảng/API mới mới ghi CHANGE_REQUEST_REQUIRED, không âm thầm thêm.

Nút hiện có “Chuyển bản nháp” đổi nhãn “Thử lại lệnh chuyển trước đó” chỉ khi effect NOT_COMMITTED có proof hiện hành (target chưa đổi), command chưa quá24h từ reservation, dispatchAttempt<3 và quyền còn hiệu lực. Trước khi writer: recheck current authority sau HTTP snapshot/reservation; reserve next attempt CAS tại DF, không nhận attempt từ browser. Request cũ concurrent sẽ serialize ở ledger, tối đa một report effect.

COMMITTED cần outer receipt/effectRef/snapshot/projection binding đủ; mất DELIVERY thì chỉ gửi lại observation. EXPIRED không writer dù effect được suy là chưa thấy; thiếu proof →UNVERIFIED, hướng dẫn mở report native. Manual edit/SUBMITTED/REVIEWED không eligible UPDATE hay CREATE→UPDATE fallback; existing committed receipt có thể đọc lại sau current auth, current report vẫn đọc riêng.

## G0.4B-R1 — Refresh/observation consistency (R07/R08)

Canonical request/response ở [API mục8/9](07_REST_API_CONTRACTS.md). comparison chỉSAME_CONTENT/MODIFIED_IN_UTBRIDORA/UNVERIFIED; syncState riêngSYNCED/SYNC_PENDING/SYNC_FAILED/UNVERIFIED; revisionStatus riêngNONE/CURRENT/NEW_REVISION_AVAILABLE; commitOutcome riêngCOMMITTED/NOT_COMMITTED/UNVERIFIED. Vì vậy new revision có thể đồng thời modified+syncpending; không ép vàoenum duy nhất.

Pagination history20 qua body beforeRevisionNo/nextBeforeRevisionNo trên004; current luôn đọc riêng. SYNC_FAILURE key FAIL:C command/stage/attempt hoặc FAIL:R refreshId/stage/attempt, reportId có thểnull; retry không cấp key mới. Latefailure không xóa delivery proof/giảm current watermark. Review1 đến muộn giữ history1 khi current2; thiếu content/version/authority→UNVERIFIED, không fake SAME_CONTENT.

Một request003 mới thấy COMMAND đã tồn tại phải đi recovery/proof; không dùng replay ACK của dispatchAttempt cũ để phát writer mới. Chỉ HTTP retry nội bộ của cùng reservation giữ attempt cũ; facade gọi writer tối đa một lần trong logical dispatch đó. Request mới đủ proof phải reserve next attempt bằng CAS. Duplicate/stale reservation trả current state và không cấp dispatch mới. Existing ledger cùng key vẫn serialize request cũ hoàn tất muộn; Gate B/TC064 phải kiểm overlap này.

DECISION_ONLY checkpoint chỉ xác nhận decision history, projection=null và reportReady=false; không phải report snapshot eligible handoff. CONFIRM không có selected work chỉ thành công khi có decision mutation hợp lệ và đủ scope/coverage guards. Report-ready snapshot cũ không đổi, handoff003 chặn decision-only trước writer.

## R2 — Confirmation không phụ thuộc state không tồn tại

Không kiểm một flag “MANIFEST_CHECK đã thành công” chưa được persist. Source EMPTY eligibility dựa raw/schema/manifest/PREPAREreceipt COMPLETE0 từ009, explicit acknowledgement và các guards hiện hữu. Mất/lỗi guardACK chỉ là transport diagnostic tạiNiFi; không rollback dữ liệu đãcommit và không sinh selected evidence cho nguồnEMPTY. Nonempty phải có đủ CHUNKreceipts. Muốn durable transport guard gate tươnglai cầnchange proposal; hiện không thêm table/enum/API.
