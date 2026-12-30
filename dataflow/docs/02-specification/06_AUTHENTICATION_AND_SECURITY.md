# Authentication, authorization and security

| Thuộc tính | Giá trị |
|---|---|
| Document ID | DF-DOC-07 |
| Version / date | 1.1 / 23/12/2026 |
| Status | DESIGN_V1_1 — G0.4B-R1; kiểm tra tài liệu tĩnh, RUNTIME_VERIFICATION = NOT_RUN |
| Purpose / scope | Nguồn chuẩn AUTH-D, service boundaries, revoke và privacy. |
| Approved baseline | G4AR1-DEC-001–008; USER_CONFIRMED, trừ DEC-004 là USER_CONFIRMED_AS_DESIGN_BASELINE |
| Related documents | [Điều hướng](README.md), [Approved baseline](01_APPROVED_DECISION_BASELINE.md), [RTM](15_REQUIREMENTS_TRACEABILITY_MATRIX.md) |
| Assumptions | NEEDS_RUNTIME_VERIFICATION: Gate A/B; mọi ngưỡng hiệu năng là DESIGN_TARGET_NOT_BENCHMARKED |

## Browser và current authority

Browser chỉ đăng nhập UTB. GET read dùng current session, POST cần CSRF theo security chain. Session lifetime/deployed timeout hiện tại UNKNOWN; reuse policy hiện hữu, không đặt một session lifetime DF cạnh tranh. Idle/lock/securityVersion/emergency/current assignment được kiểm theo canonical guards ở R1.

DF page không gửi cookie SV sang DF/NiFi. Gateway bỏ mọi service/subject/role headers do browser cung cấp; actor lấy từ original Authentication. Case/week trong query là yêu cầu tài nguyên, không phải quyền. Gateway load CaseRef để đối chiếu student/school/enterprise/term và current grants. Không dùng shared ADMIN hoặc tự dựng delegated principal.

~~~mermaid
sequenceDiagram
 participant B as Browser desktop
 participant U as UTB gateway mới
 participant A as Existing authority
 participant D as DF mới
 B->>U: GET preview với UTB session
 U->>A: Resolve actor và current case grants
 A-->>U: Verified scope hoặc deny
 U->>D: HTTP request - gateway credential và verified scope
 D->>D: Check service expiry allowlist và scope
 D-->>U: Scoped result
 U-->>B: Page data không có service credential
 B->>U: POST handoff với CSRF và command binding
 U->>A: Preflight guard
 U->>D: Fetch snapshot và reserve command ngoài TX
 D-->>U: Durable binding và content
 U->>A: Recheck session account scope sau HTTP
 U->>U: Short local writer and ledger TX
 U->>D: Receipt HTTP ngoài TX
 D-->>U: ACK
 U-->>B: Report link hoặc pending
~~~

## Service identity — DESIGN_PROPOSAL

Hai opaque credentials provision bằng thư viện/cơ chế Spring Security tiêu chuẩn, không thuật toán mật mã mới. Gateway principal chỉ 005–008, NiFi principal chỉ 009–010. Secret nằm trong protected server/NiFi sensitive parameter configuration, không business tables, FlowFile attributes, browser bundle, URLs, logs hoặc tài liệu. Transport TLS ở trust boundary; nếu lab loopback chọn khác phải có đánh giá threat ở gate, không mặc định bỏ auth.

Principal config có client ID, enabled, expiry, allowed connection/case và scope, không quản trị dynamic clients P0. Key hết hạn/revoked deny trước đọc/effect, kể cả receipt replay. Rotation cho phép overlap ngắn được operator kiểm soát, thu hồi key cũ và kiểm negative request; chưa hứa hot reload nếu runtime chưa hỗ trợ. Logout chỉ kết thúc session UTB, không đồng nghĩa service credential bị hủy; request mới phải qua current SV guard. Request đã commit trước logout vẫn có thể hoàn tất, không rollback lịch sử.

Gateway service gửi X-Subject-Id, X-Case-Id, X-Term-Id, X-School-Id, X-Enterprise-Id, X-Context-Observed-At, X-Correlation-Id từ server-verified context. DF chấp nhận assertion chỉ từ gateway đã xác thực và fixed allowlist; age mục tiêu ≤ 30 giây, future skew ≤ 5 giây, là DESIGN_PROPOSAL cần đồng bộ clock kiểm ở Gate B. NiFi không có quyền dùng các header này để tự chọn SV.

DF không tự biết tức thì current UTB permission khi trang đóng. Do không có P0 background user write, mỗi gateway action kiểm lại UTB. Ingestion dùng connection grant riêng đã provision, không suy quyền tạo report từ việc ingest được dữ liệu.

## Authorization decisions

| Tình huống | Decision / HTTP | DB effect / audit | UI |
|---|---|---|---|
| SV A đọc dữ liệu B | Hidden scope 404 | 0 read result/effect, denied correlation không lộ subject B | “Không tìm thấy dữ liệu trong phạm vi của bạn.” |
| Sai case/org/term | 404 hoặc 403 theo canonical mapper | 0 write; AUTHORIZATION_DENIED | Giữ context hợp lệ, không tự đổi scope |
| Mentor đã thay thế | Native UTB deny | 0 review; existing audit | Thông báo không còn quyền nhận xét |
| Account locked/securityVersion cũ | 401/403 theo filter gốc | 0 effect | Yêu cầu đăng nhập/liên hệ admin |
| Revoke khi HTTP đang chờ | Fresh guard trước TX deny | Command DF có thể REQUESTED nhưng 0 UTB report effect; không coi FAILED chắc chắn nếu chưa reconcile | “Quyền đã thay đổi. Không thể tiếp tục.” |
| Session hết trước ghi DRAFT | 401; không dùng service grant thay thế | 0 report effect; giữ command binding server-side | Đăng nhập lại rồi reconcile lệnh cũ |
| Credential service hết hạn | 401 | 0 DF effect, no receipt leak | Gateway báo dependency/auth issue phù hợp, không đưa key ra UI |
| Service gọi ngoài scope | 403 | 0 effect; audit client/action/scope | Operator kiểm provision, không auto tăng quyền |
| Snapshot của người khác | Hidden 404 | 0 report write | Không tìm thấy snapshot được phép |
| Operator đọc raw không grant | OS/storage/NiFi deny, không web endpoint mới | 0 bytes; log denied theo scope | Không đưa raw vào page operator mặc định |

## Privacy, retention và fail-closed

Chỉ synthetic trong demo mặc định. Source identity là alias được map, không chứng minh bằng tên/email giống nhau. Data class: external IDs/identity refs/confidential work text; không secret plaintext. Raw và selected content chỉ đọc đúng subject/case; record unknown/wrong subject trong file bị INVALID, page SV chỉ nhận code/locator và fields đã redacted để không lộ PII ngoài scope; raw snippet không mặc nhiên là attachment public.

Retention DESIGN_PROPOSAL: raw 7 ngày; processing/audit/receipt/snapshot metadata tối thiểu 14 ngày cho demo; NiFi content 48 giờ, provenance 7 ngày. Không xóa command/receipt trước hết recovery window hoặc khi pending chưa được đối soát; quá retention đánh dấu availability, không tạo lại dữ liệu mất. Cleanup phải được cấp riêng khi triển khai; không có thao tác xóa thật ở đây.

Audit giữ actor ID/service client, scope refs, time UTC, resource/event/correlation, old/new versions và reason; không token/cookie/password/full raw. Browser không lưu service key hoặc full raw vào localStorage. Proposal chưa confirm giữ trong memory phiên; logout xóa, browser close có thể mất proposal chưa lưu nhưng command đã durable phải phục hồi từ DF. Thông báo UI nói rõ sự khác biệt này.

Các quyết định deny không tự retry; 401/403 không làm hệ thống fallback admin. Nếu không xác minh current authority hoặc content, fail closed/UNVERIFIED. Xem [API](07_REST_API_CONTRACTS.md), [recovery](13_ERROR_HANDLING_AUDIT_AND_RECOVERY.md), [tests](14_TEST_SPECIFICATION_AND_ACCEPTANCE.md).

## G0.4B-R1 — Recovery và native-data privacy review

Current session/account/role/assignment/case/term/school/enterprise guard trước mọi read/receipt replay, recheck sau HTTP và trước writer. Gateway allowlist chỉ005–008; NiFi principal chỉ009–010 và provisioned connection (MANIFEST_CHECK cũng check grant), không cookie forwarding/admin fallback. GET không mutation/CSRF mới; mọi browserPOST dùng existing CSRF, service routes service auth. Credential expired/revoked→deny, không tự retry401/403. Logout xóa sensitive browser state; localStorage không recovery authority.

Raw/structured evidenceMetadata chỉ DF retained raw/occurrence theo granted operator/service access; không tự gửi Mentor hoặc source URL fetch. Wrong-subject canary phải redacted khỏi preview/audit/log/attrs/report. Snapshot decision reasons chỉ DF history, report dùng selected projection. Retention không purge current decision hoặc pending command proof để reset versions/keys. Fenced ledger read vẫn dùng actor/org server scope, operation allowlist, không read-all-ledger endpoint; safe-retry fail closed nếu Gate B chưa chứng minh concurrency.
