> **G0.4C — Approved corrections and planning baseline / 23-12-2026.** Current corrections and decisions are recorded in the G0.4C section at the end and in [implementation planning](../03-implementation-plan/README.md). Non-conflicting v1.2 content remains inherited; conflicting v1.2 statements are historical. Application/runtime verification: NOT_RUN.

# Error handling, audit and recovery

| Thuộc tính | Giá trị |
|---|---|
| Document ID | DF-DOC-14 |
| Version / date | 1.2 / 23/12/2026 |
| Status | CURRENT_SPECIFICATION — G0.4B-R2 v1.2; RUNTIME_VERIFICATION = NOT_RUN |
| Purpose / scope | Nguồn chuẩn error catalogue, command recovery và observability; chưa thực thi. |
| Approved baseline | G4AR1-DEC-001–008; USER_CONFIRMED, trừ DEC-004 là USER_CONFIRMED_AS_DESIGN_BASELINE |
| Related documents | [Điều hướng](README.md), [Approved baseline](01_APPROVED_DECISION_BASELINE.md), [RTM](15_REQUIREMENTS_TRACEABILITY_MATRIX.md) |
| Assumptions | NEEDS_RUNTIME_VERIFICATION: Gate A/B; mọi ngưỡng hiệu năng là DESIGN_TARGET_NOT_BENCHMARKED |

## Error envelope và namespace

[API contract](07_REST_API_CONTRACTS.md) định nghĩa error envelope. Error code DF dưới đây thuộc thiết kế mới. Canonical UTB source codes giữ nguyên trong sourceSystem/sourceCode, không sửa source hoặc đổi REPORT_WEEK_INVALID thành INVALID_REPORT_WEEK. Filter authentication/CSRF có thể trả existing UTB body; client wrapper phải map message đúng mà không che status/code.

Không dùng mọi mã cho mọi endpoint. Record business invalid vẫn có 200 durable chunk receipt và row errors; không rollback toàn bộ file chỉ vì một ngày sai. Whole-file malformed/schema/limit có file-level terminal error, record count có thể unknown. 503 trước effect khác 202 unknown/committed-pending sau write attempt.

## Error catalogue

Logging chung cho mọi hàng: correlation, stage, actor/client ID và scope/resource refs đã làm sạch; không token/cookie/password/full raw/stack trace ra UI. Effect/denied/attempt events tách biệt, không biến retry thành business effect audit thứ hai.

| Error ID | Internal code / trigger | HTTP behavior | Vietnamese message / recovery | Retry eligibility | Audit / UI / test |
|---|---|---|---|---|---|
| DF-ERR-001 | DF_FILE_FORMAT: Raw CSV/JSON không parse được boundary/root | 422 file error; không chunk success giả | Tệp không đúng định dạng. Hãy kiểm tra cấu trúc tệp. Quarantine logic/rawRef, sửa nguồn/generation mới | Không | FILE_QUARANTINED; DF-UI-003; DF-TC-041 |
| DF-ERR-002 | DF_FILE_INCOMPLETE: Tên .part hoặc chưa đáp ứng producer contract | N/A discovery skipped | Tệp chưa hoàn tất, hệ thống chưa tiếp nhận. Đóng và đổi sang tên ready | Polling sau | Không effect audit giả; DF-UI-001; DF-TC-042 |
| DF-ERR-003 | DF_INPUT_LIMIT: Quá 2 MiB hoặc 200 records/file hoặc 20/chunk | 413 bytes;422 file records;400/409 invalid chunk | Tệp vượt giới hạn 200 bản ghi hoặc 2 MiB. Cần một snapshot đầy đủ trong giới hạn; nếu không đáp ứng thì nguồn chưa được hỗ trợ. Giữ nguồn, không chia/truncate/sampling | Không | INPUT_REJECTED; DF-UI-003; DF-TC-073 |
| DF-ERR-004 | DF_DUPLICATE_INPUT: Source/chunk/file đã nhận cùng key/payload | 200 receipt/reuse, INFO không phải server error | Dữ liệu đã được tiếp nhận; không đếm lại. Hiển thị receipt/counter duplicate | Same key khi cần | DUPLICATE_DETECTED/attempt; DF-UI-001; DF-TC-018 |
| DF-ERR-005 | DF_DATE_INVALID: Ngày/offset nguồn không hợp lệ | 200 chunk receipt + row INVALID | Ngày hoặc giờ của bản ghi không hợp lệ. Sửa trường tại nguồn, xem locator | Không retry row mù | VALIDATION_COMPLETED; DF-UI-003; DF-TC-048 |
| DF-ERR-006 | DF_REQUIRED_VALUE: Thiếu required ID/workRef/title/status | 200 chunk + row INVALID;422 confirmation invalid | Bản ghi thiếu thông tin bắt buộc. Sửa field được chỉ ra | Không | VALIDATION_COMPLETED; DF-UI-003; DF-TC-048 |
| DF-ERR-007 | DF_UNKNOWN_IDENTITY: Alias chưa được map | 200 chunk + row INVALID | Chưa xác định được tài khoản nguồn trong phạm vi cho phép. Không tự map theo tên; operator kiểm nguồn | Không | VALIDATION_COMPLETED; DF-UI-003; DF-TC-050 |
| DF-ERR-008 | DF_WRONG_SUBJECT: Record khai sai SV/case nguồn | 200 chunk + redacted row INVALID | Bản ghi không thuộc phạm vi dữ liệu của bạn. Loại khỏi selection, không lộ PII khác scope | Không | SCOPE_VALIDATION_FAILED; DF-UI-003; DF-TC-050 |
| DF-ERR-009 | DF_STATUS_CONFLICT: Selected work có unresolved source conflict | 200 preview flags;422 confirm blocked | Hai nguồn có trạng thái khác nhau. Hãy đối soát trước khi xác nhận. Chọn status/reason hoặc exclude | Không auto | CONFLICT_RESOLVED sau quyết định; DF-UI-004; DF-TC-054 |
| DF-ERR-010 | DF_STALE_SNAPSHOT: Expected vector khác current | 409 | Dữ liệu đã thay đổi. Lựa chọn vẫn được giữ để bạn kiểm tra lại. Refresh và re-preview, không tự cập nhật version rồi ghi | Không | CONFIRMATION_REJECTED; DF-UI-006; DF-TC-060 |
| DF-ERR-011 | DF_SESSION_EXPIRED: UTB session không còn hợp lệ | 401; sourceCode giữ SESSION_EXPIRED nếu source trả | Phiên đăng nhập đã hết hạn. Đăng nhập UTB rồi reconcile command cũ | Không auto | AUTHORIZATION_DENIED; DF-UI-008; DF-TC-072 |
| DF-ERR-012 | DF_PERMISSION_DENIED: Role/context/organization/case/term không đủ | 403 hoặc hidden 404 theo source | Bạn không có quyền truy cập dữ liệu này. Dừng; không fallback admin hoặc leak target | Không | AUTHORIZATION_DENIED; DF-UI-008; DF-TC-039 |
| DF-ERR-013 | DF_DEPENDENCY_UNAVAILABLE: DF/UTB/DB không đáp ứng; NiFi chỉ khi operator quan sát thật | 503 trước effect;202 pending nếu outcome ghi chưa rõ | Chưa thể hoàn tất do hệ thống xử lý không sẵn sàng. Cùng key/reconcile; nguồn chưa có không tự khẳng định NiFi DOWN | Có nếu network/5xx và còn budget | DEPENDENCY_FAILED/attempt; DF-UI-008; DF-TC-067 |
| DF-ERR-014 | DF_VERSION_CONFLICT: Expected report/work version cũ | 409; source VERSION_CONFLICT giữ nguyên | Dữ liệu đã được cập nhật ở nơi khác. Giữ input, đọc lại; không overwrite | Không | WRITE_REJECTED; DF-UI-006; DF-TC-015 |
| DF-ERR-015 | DF_IDEMPOTENCY_CONFLICT: Same key khác payload | 409; source IDEMPOTENCY_KEY_REUSED giữ nguyên | Mã thao tác đã gắn với dữ liệu khác. Giữ command gốc, không đổi key để vượt guard | Không | IDEMPOTENCY_CONFLICT; DF-UI-006; DF-TC-023 |
| DF-ERR-016 | DF_DELIVERY_PENDING: Report commit nhưng observation chưa ACK hoặc outcome chưa rõ | 202 | Đang đối soát kết quả chuyển bản nháp. Refresh command cũ; phân biệt committed=true/null | Chỉ same-key budget/reconcile | HANDOFF_PENDING; DF-UI-006; DF-TC-061 |
| DF-ERR-017 | DF_FEEDBACK_UNAVAILABLE: Không đủ quyền/content/consistent pair để đọc feedback | 200 với UNVERIFIED hoặc 503 khi không có result | Chưa đủ dữ liệu để xác minh nhận xét. Giữ lastSuccess/history hợp lệ; không suy feedback | Read retry phù hợp | FEEDBACK_REFRESH_FAILED; DF-UI-007; DF-TC-066 |
| DF-ERR-018 | DF_MISSING_CONTENT: Raw/provenance content đã hết retention | 409 khi cần bytes;preview 200 metadata availability | Nội dung gốc không còn trong thời gian lưu giữ. Không tạo bytes giả; yêu cầu nguồn mới, full replay deferred | Không tự replay | CONTENT_UNAVAILABLE; DF-UI-003; DF-TC-046 |
| DF-ERR-019 | DF_SERVICE_AUTH: Service credential expired/revoked/outside allowed route | 401/403 | Kết nối dịch vụ chưa được cấp quyền phù hợp. Operator kiểm provision/rotation; không đưa secret ra UI | Không | AUTHORIZATION_DENIED; DF-UI-008; DF-TC-051 |
| DF-ERR-020 | DF_RETRY_EXHAUSTED: Đã dùng 3 attempts tự động | N/A error queue hoặc gateway SYNC_FAILED | Đã hết số lần thử tự động. Dữ liệu lỗi vẫn được giữ. Reconcile read-only; không silent drop/cursor advance | Không auto tiếp | RETRY_EXHAUSTED; DF-UI-008; DF-TC-070 |
| DF-ERR-021 | DF_MANIFEST_CONFLICT: Run/chunk/ordinal/key/schema signature mismatch | 409 | Lô dữ liệu không khớp thông tin xử lý đã cấp. Giữ request, kiểm manifest; không tạo run/key mới | Không | INGEST_REJECTED; DF-UI-003; DF-TC-073 |
| DF-ERR-022 | DF_FILE_VERSION_CONFLICT: Same generation khác bytes/schema/week | 409 | Phiên bản tệp đã thay đổi sau khi tiếp nhận. Generation mới có kiểm soát; giữ raw cũ | Không | RAW_PREPARE_REJECTED; DF-UI-003; DF-TC-042 |
| DF-ERR-023 | DF_PREVIEW_MISMATCH: expectedProjection không bằng server recompute | 409 | Nội dung xem trước đã thay đổi. Hãy xem lại trước khi xác nhận. Re-preview, không persist decisions | Không | CONFIRMATION_REJECTED; DF-UI-005; DF-TC-059 |
| DF-ERR-024 | DF_COMMAND_ALREADY_EXISTS: Same binding nhưng commandId khác | 409 với scoped command reference | Đã có lệnh chuyển cho bản xác nhận này. Lấy lệnh cũ từ preview, không writer lần hai | Không key mới | HANDOFF_DEDUPLICATED; DF-UI-006; DF-TC-061 |
| DF-ERR-025 | DF_REPORT_MODIFIED: Draft đã bị sửa hoặc state không cho guarded update | 409; native STATE_CONFLICT khi phù hợp | Báo cáo trên UTBridora đã thay đổi. Hãy mở để kiểm tra. Không tự PATCH/merge/resubmit | Không | HANDOFF_REJECTED; DF-UI-006; DF-TC-064 |
| DF-ERR-026 | DF_RATE_LIMITED: Admission/service rate bound | 429 | Hệ thống đang bận. Vui lòng thử lại sau. P0 không tự retry429; hiển thị thời gian chờ nếu header hợp lệ, thao tác sau cần current authority/budget | Không auto trong P0 | ADMISSION_REJECTED; DF-UI-008; DF-TC-076 |
| DF-ERR-027 | DF_REPORT_WEEK_INVALID: Canonical selected week không overlap hoặc không Monday | 422; sourceCode REPORT_WEEK_INVALID | Tuần báo cáo không phù hợp hồ sơ thực tập. Chọn đúng tuần/scope; không sửa source error code | Không | VALIDATION_FAILED; DF-UI-006; DF-TC-048 |
| DF-ERR-028 | DF_SCHEMA_INVALID: Malformed HTTP JSON hoặc raw schema/header sai | 400 request JSON;422 raw schema | Cấu trúc dữ liệu không đúng phiên bản hỗ trợ. Sửa schema, không bỏ field âm thầm | Không | INPUT_REJECTED; DF-UI-003; DF-TC-041 |

DF unavailable/UTB unavailable/DB error cần phân biệt stage và effectOutcome. NiFi unavailable chỉ khẳng định khi operator quan sát runtime, không suy từ source chưa có file hoặc lastIngestAt cũ. API005 trả freshness/coverage, không tự thêm health/metrics endpoint bị ẩn ngoài 10 operations.

## Idempotency theo từng cấp

| Unit | Unique identity | Payload comparison / effect |
|---|---|---|
| Raw preparation | Scope + connection + fileGeneration → run; PREPARE receipt seq−1 | So bytes hash + schema/format/week; cùng generation khác content conflict; raw immutable |
| Source version | Connection + external ID + revision + canonical business payload | Reuse source version/result; occurrence/locator vẫn lưu; variant khác được giữ và flag |
| Processing result | SourceVersion + processingSignature hoặc invalidOccurrence + signature | Immutable result, rule mới không overwrite history |
| Chunk | Scope + connection + runId + chunkSeq | requestHash ngoài unique; same payload receipt cũ; khác 409; effect/receipt/counters cùng TX |
| Confirmation | Scope + confirmationKey | requestHash ngoài unique; plan/vector/projection bind; same payload cùng snapshot |
| Report command | Scope + commandId và scope + immutable command binding | DF COMMAND durable trước UTB write, outer ledger cùng canonical writer; không regenerate key |
| Observation | Scope + non-null business sync_key | Hash selected source fields, không capturedAt/attempt time; immutable observation hoặc conflict |
| Feedback | Report/revision/entityVersion/schema/kind | Lưu history, không copy review sang current revision khác |

Không exactly-once end-to-end claim. Thiết kế là at-least-once transport với idempotent transactional effects và unique constraints cần kiểm ở gates.

## Lost ACK và đóng tab

1. Trước effect, API008 COMMAND_REQUESTED lưu commandId/snapshot/action/target/version tại report_sync. Gateway chưa ACK bước này thì không writer.
2. UI mở lại dùng 001/005 tìm command theo scope/week/snapshot, không dựa localStorage.
3. API004 current-authorized read-only reconciliation kiểm existing ledger và canonical report, không gọi mutation để “thử xem có rồi chưa”.
4. Trong 24 giờ còn response, lấy outer receipt đúng actor/org/operation/key, verify bound fields, gửi lại DELIVERY observation. Report hiện đã SUBMITTED/REVIEWED vẫn đọc current riêng, không làm lùi mirror.
5. Sau expiry, read-only effectRef/report/revision và DF history; thiếu delivered content/version proof thì UNVERIFIED. Không writer hoặc key mới.
6. Session/grant bị revoke thì deny kể cả receipt read; command durable không là quyền thay SV.

Scoped ledger-read adapter **chưa có implementation**, dự kiến file mới cùng operations package để dùng Command scope normalization hiện hữu, không sửa thuật toán hash hoặc tạo auth principal. Facade phải authorize canonical case/report trước lookup; adapter chỉ đọc operation code DF_DRAFT_HANDOFF và binding của current actor/org, không thành API đọc toàn ledger. OperationLedger source hiện tại scope=USER actor + ORG organization, response expiry 24 giờ; Gate B phải chứng minh schema/retention/read path và outer+inner transaction. Nếu không làm được an toàn thì gap/replan, không tự thêm bảng UTB.

~~~mermaid
sequenceDiagram
 participant B as Browser
 participant U as UTB gateway
 participant L as Existing ledger and report
 participant D as DF command mirror
 B->>U: Handoff command C đã reserve DF
 U->>L: Local writer and ledger TX
 L-->>U: Commit
 U->>D: Delivery observation
 Note over U,D: ACK hoặc response có thể mất
 B->>U: Đóng tab rồi mở lại preview
 U->>D: GET current scoped commands
 D-->>U: C và immutable original binding
 B->>U: POST refresh command C
 U->>L: Current authorization rồi read-only receipt lookup
 L-->>U: Receipt còn TTL hoặc expired proof state
 U->>D: Same-key delivery observation hoặc UNVERIFIED
 D-->>U: Durable ACK
 U-->>B: Current report và recovery status
~~~

Nếu chưa biết writer đã commit hay chưa, scoped fenced read chỉ trả NOT_COMMITTED khi đủ proof theo R09; còn lại UNVERIFIED, không giả DELIVERED. Chỉ explicit retry handoff cùng command/payload còn budget/quyền mới có thể đi đường writer; không refresh tự ghi. Khi ledger row IN_PROGRESS từ transaction khác, chờ hữu hạn/409 in-progress, không coi row đó đã durable success.

## Retry policy P0

Automatic attempts tối đa 3 tính cả lần đầu cho mỗi raw-prepare/chunk/confirmation/handoff request unit; nested clients không nhân budget thành 9 lần. Gateway là owner budget cho một command; DF không tự callback writer. NiFi counter được giữ trong durable FlowFile, reset chỉ cho unit mới, không retry loop. Command attempt metadata ở DF được reserve bằng internal 008 COMMAND_REQUESTED: dispatchAttempt 1–3 và expectedCommandVersion. Cùng attempt replay không tăng, next attempt CAS và không vượt 3. Chưa ACK reservation thì không writer. Reopen mặc định read-only; không reset counter hoặc dùng key mới.

Network/timeout/5xx phù hợp có backoff. NiFi fixed penalty 5 giây/2 retries; Spring client target 5 rồi 15 giây, không giữ DB TX khi đợi. 400/401/403/404/409 payload/stale/422 không retry mù. P0 không auto retry409 hoặc429 ở bất kỳ client nào; in-progress→pending/reconcile, Retry-After chỉ thông báo chờ. Explicit command retry chỉ sau fenced NOT_COMMITTED theo matrix, giữ binding/budget.

Sau exhaust, dừng tự động và lưu error/raw/run/command refs. Mở lại mặc định read-only reconcile; không silently reset attempt budget. Operator kỹ thuật chỉ resume cùng retained request/key sau kiểm authority và reason nếu được giao runtime, không tạo new processing run để giả retry. Full business replay có parentRun/grant engine/replay UI **DEFERRED**, R14 chưa đáp ứng đầy đủ.

## Audit events và metrics

| Event group | Fields / atomicity |
|---|---|
| SOURCE_RECEIVED / RAW_STORED | Connection/generation/rawRef/run/correlation/time; chuẩn bị metadata/receipt cùng DF TX |
| VALIDATION_COMPLETED / DUPLICATE_DETECTED | Run/chunk, terminal counters, result/occurrence refs; không full row trong log |
| CONFLICT_RESOLVED / EVIDENCE_EXCLUDED / RESTORED / MANUAL_LINKED | Actor/reason/old-new decision/link versions; chỉ khi CONFIRM, cùng TX snapshot |
| SNAPSHOT_CONFIRMED | Subject/case/week/input-applied vectors/snapshot/key; không credential |
| HANDOFF_REQUESTED / DRAFT_COMMITTED / RECEIPT_SYNCHRONIZED | Command/snapshot/report/revision/version, effectOutcome; native UTB audit và DF mirror phân biệt |
| FEEDBACK_REFRESHED | Source revision/version, comparison/availability, lastSuccess |
| AUTHORIZATION_DENIED / RETRY_EXHAUSTED | Client/actor known hoặc anonymous, scrubbed scope/correlation/stage/reason, không leak resource existence |

DF audit_log append-only; effect audit trong business TX, attempts/denied riêng. Retention và raw grant theo security/data dictionary. Không coi một FlowFile provenance event là audit cho mọi record: link FlowFile/correlation → run/chunk → occurrence/result → work/snapshot → command/report/revision.

Metrics demo lấy từ existing NiFi UI và DF read model/logs: files detected/prepared, records terminal, accepted-new/duplicates/invalid, distinct active valid versions, conflict groups/flags, queue count/bytes/age, attempts/exhaust, delivery/pending, durations và lastSuccessfulSyncAt. Không thêm Grafana/Prometheus/Kafka/Redis hoặc DF metrics HTTP endpoint P0. Đo runtime phải ghi namespace/run set và counter/gauge semantics, không trộn 20 golden occurrences với 1.000 technical records.

## G0.4B-R1 — Recovery matrix (R09)

Proof/CAS/fencing định nghĩa ở [synchronization](11_REPORT_SNAPSHOT_AND_SYNCHRONIZATION.md). Không có background writer hay endpoint thứ11. API004 chỉ đọc UTB và ghi DF observations; API003 là đường explicit writer duy nhất.

| Failure point | DF command / ledger evidence | Report effect / committed | Allowed UI / retry | Forbidden action | HTTP / audit / final state |
|---|---|---|---|---|---|
| Đóng trước reserve | Không command; scoped read không binding | NONE / false chỉ khi chưa dispatch | Xem trước rồi chuyển mới khi read xác minh không command | Dùng browser absence làm proof | 200 read; create sau explicit consent / HANDOFF_REQUESTED |
| Sau reserve trước writer | REQUESTED; fenced exact-key absence + canonical scoped absence | NONE tại observedAt / false | Nút thử lại lệnh cũ; same binding/key, TTL<24h, budget<3, fresh auth | New key; refresh tự write | 200 refresh NOT_COMMITTED; explicit003 200/201 hoặc202 / RECOVERY_CHECKED |
| Writer đang chạy | IN_PROGRESS hoặc lock wait timeout | UNKNOWN / null | Đối soát hữu hạn | Writer probe/new key | 202 hoặc409 REQUEST_IN_PROGRESS; READ_PENDING |
| Sau commit trước DELIVERY / lost ACK | DONE receipt đúng key/binding còn TTL | COMMITTED / true | 004 khôi phục receipt và DELIVERY | Writer mới hoặc đổi CREATE→UPDATE | 200/202; RECEIPT_SYNCHRONIZED / DELIVERED hoặc SYNC_PENDING |
| Refresh liên tục | Same command, read-only, observation keys stable | Không effect mới | Hiện current proof/history | Reset attempt/clone writer | 200/202; attempt audit, 0 report writes |
| Hai tab / thiết bị khác | Command từ001/005, CAS attempt + UTB unique ledger | Tối đa một effect | Cùng command; stale attempt409 rồi reconcile | Mỗi tab key mới cùng binding | 409 COMMAND_ALREADY_EXISTS/CAS hoặc receipt200; dedupe audit |
| Session expired/revoke | Deny trước read và sau HTTP trước writer | committed=null trừ proof còn authorized; không leak | Đăng nhập lại rồi current scope read | Cached receipt bypass | 401/403/hidden404; AUTHORIZATION_DENIED, 0 unauthorized writes |
| Manual edit | Receipt lịch sử có thể tồn tại, current projection khác | COMMITTED nếu proof; current modified | Mở UTB, xem diff/history | Overwrite/auto PATCH | 200 MODIFIED hoặc409 guarded write; HANDOFF_REJECTED |
| SUBMITTED/REVIEWED | Native state mới; receipt cũ đọc theo quyền | Giữ effect thật | Mở UTB/revision native | DF auto revision/submit | 200 read/409 writer; history không đổi |
| Hết TTL24h | EXPIRED; historical effectRef/content proof đủ hoặc không | true nếu đủ proof, null nếu thiếu | Read-only reconcile và mở report gốc | Writer re-execute/key mới | 200 verified hoặc UNVERIFIED; expired audit |
| Retry exhausted / failure terminal | attempt_count=3 hoặc4xx | Không suy false từ lỗi | Chỉ reconcile, giữ request/raw/history | Reset budget/operator resend như unit mới | 202 pending/failed hoặc4xx; RETRY_EXHAUSTED |
| DF observation unavailable | Immutable UTB proof có, mirror pending | true nếu đã thấy commit, null nếu chưa | Cùng observation key/payload, bounded owner | Xóa receipt/proof hay tạo report lại | 202 SYNC_PENDING; immutable delivery giữ nguyên |

Mọi row là thiết kế, runtime NOT_RUN. UI reload không phụ thuộc localStorage; proposal chưa CONFIRM có thể mất khi đóng tab và phải nói rõ. Current authority sau mỗi HTTP và ngay trước ledger replay/writer vẫn bắt buộc.

## G0.4B-R1 — Client-specific HTTP policy (R04)

DESIGN_V1_1; bảng này cụ thể hóa bounded retry, không có nested3×3. attempt=HTTP call đã phát ra, gồm initial; retry unit identity không đổi. Retry eligible ở bảng status chỉ áp dụng cho owner trong bảng client; không client con tự lặp lần nữa. Đợi/backoff ngoài DB TX.

| Client / logical unit | Retry owner / maximum | Delay / immutable key-body | Terminal outcome / audit / UI |
|---|---|---|---|
| NiFi raw009 | FlowFile RAW004/014,3attempts | Fixed penalty≥5s; generation/bytes/headers giữ | Error queue, latest received lỗi/PARTIAL/STALE; INPUT/EXHAUST audit, yêu cầu sửa nguồn/grant |
| NiFi manifest guard010 | FlowFile MANIFEST016/014,3 | ≥5s; runId/whole original array giữ | Không split khi không validACK; retained error/run chưacomplete |
| NiFi chunk010 | FlowFile CHUNK015/014,3 | ≥5s; manifest run/seq/key/body giữ | ACKvalid hoặc retained request/PARTIAL; 0duplicate effect |
| UTB gateway→DF005/006/007 | Gateway client,3/HTTPunit | 5s rồi15s; confirmation key/vector/projection cố định nếu007 | 503 trước effect hoặc pending khi confirmation outcome chưa rõ; same-key read/reconcile, không tự đổi selection/version |
| Browser→gateway | Browser không auto retry mutation;1automatic attempt. Read button là thao tác explicit | Không tạo key mới vì timeout; handoff lần sau cùng command sau reconcile | Giữ form/command;401login,403deny,409re-preview,202pending;0implicit writer replay |
| Handoff command003 | Facade phát writer tối đa1lần/dispatch; tổng command dispatch≤3 do008CAS, retry explicit khi đủ proof | Cùng command/binding, TTL<24h; không retry writer trong HTTP client loop | committed true/false/null theo proof; UNKNOWN chỉreconcile, report effect≤1 |
| Report observation008 | Gateway observation client3/event, không kéo writer chạy lại | 5/15s; deterministic sync_key/payload. Next dispatchAttempt chỉ do003CAS, không observation retry | SYNC_PENDING/FAILED history; immutable delivery không lùi; audit OBSERVATION_FAILED |
| Read-only refresh004 | Gateway source read3tổng cho unit gồm race re-read/network, không3×3; browser no auto mutation | refreshId/current selectors giữ,5/15s; không writer | 200verified/202pending/503unavailable; current watermark/lastSuccess không lùi |

| HTTP / machine code | Eligibility / path | Final state / message / audit |
|---|---|---|
| 200/201 | Parse expected ACK/DTO; không retry nếu valid | Success chỉ durable receipt cho writes; AUDIT effect đúng1 |
| 202 / PENDING | RAW009 terminal protocol error; MANIFEST/CHUNK bounded contract_error; handoff/refresh chỉ reconcile | Không khẳng định thất bại ghi; “Đang đối soát kết quả” |
| 400 / DF_SCHEMA_INVALID | Terminal, no auto | Giữ request lỗi/field errors, INPUT_REJECTED |
| 401 / SESSION_EXPIRED hoặc service auth | Terminal, no auto | Đăng nhập/provision, không leak cached data; AUTHORIZATION_DENIED |
| 403 / permission | Terminal, no auto | Không fallback actor/admin;0unauthorized effects |
| 404 / hidden/not found | Terminal, no auto | Không reveal existence; current scope message |
| 409 / payload key conflict | Terminal, no auto | Giữ key/payload gốc, IDEMPOTENCY_CONFLICT |
| 409 / version-stale | Terminal, no auto | Giữ form, re-preview explicit, WRITE_REJECTED |
| 409 / manifest | Terminal, no auto | Error queue; không key/ordinal mới, INGEST_REJECTED |
| 409 / REQUEST_IN_PROGRESS | **Không auto P0 kể cả machine code rõ** | Pending/reconcile; không biến409khác thànhtransient |
| 413 / DF_INPUT_LIMIT | Terminal | Một full-week snapshot trong giới hạn hoặcUNSUPPORTED;0truncate |
| 422 / file/schema/business | File/confirmation terminal. Business-invalid ingest row vẫn200durable receipt | Giữ row/file error; không retry row để biến valid |
| 429 / DF_RATE_LIMITED | Không auto P0; Retry-After absent/invalid/valid đều không scheduler tự phát request | Hiển thị chờ nếu header hợp lệ, không vượt budget; ADMISSION_REJECTED |
| 500/502/503/504 | NiFi/Gateway DF/observation owner retry nếu trước limit; handoff effect unknown thìreconcile | 3attempts hết→retained failure/pending, không inferfalse |
| Network timeout/connection failure | Same retry owners; giữ request, không advance cursor/run | LostACK saucommit→same-keyreceipt, không effect mới |
| Malformed/truncated ACK | NiFi contract_error bounded3, giữ Original | Error queue nếu hết; không nhận Response copy như new request |
| LostACK aftercommit | Same-key retry trong unit đối với ingest/observation; command→004receipt proof | DELIVERED nếu có proof; UNVERIFIED nếu thiếu, không report đôi |

TC022 sửa: hai concurrent ingest requests có thể200replay hoặc409REQUEST_IN_PROGRESS **terminal cho NiFi**, request còn lại commit; operator/read kiểm receipt, không generic retry409. Muốn retry unit đã exhaust không reset counter như unit mới. TC025/070/076 variants phải kiểm401/403/422/409in-progress-vs-payload/429Retry-After valid-invalid-missing/503/lostACK với request-count thật và0duplicate effects.

## R2 — Phân biệt lỗi trước HTTP và lỗi ACK sau HTTP

Metadata gate017 giữ request tại error port khi runId/key/seq/count không hợp lệ; có error code/correlation/provenance, **0 HTTP CHUNK**,0successfulreceipt,0effects. Backend chưa nhận request nên không tự suy ingestion_batch.state=FAILED. Gate013unmatched fail closed, không silent drop.

MANIFEST_CHECK của010 không ghi receipt/counter/effect; lost ACK chỉ retry validation cùng array/runkey. COMPLETE0 đã commit ở009 không bị rollback hoặc trở thành “guard passed” giả. Eligibility theo [API COMPLETE0](07_REST_API_CONTRACTS.md); nguồn EMPTY cần explicit acknowledgement, không UI health flag suy đoán.

RAW202 là terminal protocol error: Response retained, original raw bytes còn trong controlled inbox. MANIFEST/CHUNK202 hoặc malformed/truncated ACK →contract_error, tối đa3attempts cùng key/body. Unexpected3xx không redirect, NoRetry terminal theo reference source và phải GateA xác minh.4xx409/429 không auto retry. Mọi attempt trước005/007/011 qua018clearACK/HTTPattrs, không reset unit counter. Retry014→013→018 bypass004/016/015; không nested3×3.

## G0.4C — Approved corrections and planning baseline

Transporterror/timeoutkhôngproofDBFAILED hoặc nocommit. F01oversize/invalidACK→contract_error→bounded014retry→retainederror, giữ Original/key/body và correlation; backend có thể đã commit, F02samekeyreplay phải trả verifiedreceipt200nếucurrentauth/binding/proof đủ .0fakeguardreceipt/0fakeDBerrorvìlocalmetadatafailure.

F02errorreuse:409DF_IDEMPOTENCY_CONFLICT(changedbody),409DF_MANIFEST_CONFLICT(wrongbinding/COMPLETE missingreceipt),409DF_MISSING_CONTENT(expiredrequiredproof);403/hidden404revoked;401/403serviceinvalid. Existingcodes không tự thêmcanonicalendpoint/table. [State/recovery matrix](../03-implementation-plan/01_G04B_FINAL_CORRECTIONS.md) phânbiệt18scenarios;noresetbudget/nokeybypass.
