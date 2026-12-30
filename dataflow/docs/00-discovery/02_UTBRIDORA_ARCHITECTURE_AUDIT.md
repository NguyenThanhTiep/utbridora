# G0.3 — Kiến trúc UTBridora

Ngày khảo sát: 22/12/2026. Hiện trạng và giới hạn dựa trên [Evidence Register](01_SOURCE_AND_EVIDENCE_REGISTER.md); mọi đề xuất là **DESIGN_V1 / NEEDS_CONFIRMATION**, chưa là SRS, code hoặc phạm vi được duyệt. Trạng thái runtime không được suy từ sự tồn tại source.

## Hiện trạng đã xác minh

| Lớp | Kết quả | Evidence |
|---|---|---|
| Backend/build | Maven; Java 21; Spring Boot parent4.1.2 khai báo trong source, chưa resolve/build ở G0.3 | EVD-060 |
| Web/data | Spring MVC/Security/Validation; JPA lẫn JdbcTemplate; MySQL connector/Flyway/session JDBC | EVD-060,063,084 |
| Module boundary | Nền auth/org/permission/operation/file; student; cooperation/placement; internship; screening; notifications/collaboration; freelance; AI dùng chung ở nhánh AI | EVD-062–080,090–095 |
| Controller/DTO/validation | API /api/v1, controller→application/runtime→adapter/domain; DTO record; JSON whitelist/error nghiệp vụ ở reports | EVD-010,011,029,030 |
| Authentication | Session server; đăng nhập/me/csrf; client credentials include; mutation gửi CSRF | EVD-062,065,082 |
| Authorization | Membership, tổ chức VERIFIED, security version, permission, ownership và delegation/current assignment; role chỉ là trần | EVD-004,026,063,087 |
| Transactions | Writer có transaction ngắn, ledger/idempotency, CAS expectedVersion và audit; provider wait tách transaction | EVD-011,027,033 |
| Jobs/background | NotificationWorker @Scheduled có cờ enabled; import, file scan, outbox là nền có thể tái sử dụng sau kiểm sâu | EVD-076,106; EVD-040 |
| Event/realtime | Placement outbox/projection; collaboration dùng SSE text/event-stream. Dependency LiveKit phục vụ media; chưa xác minh WebSocket riêng | EVD-060,086,107 |
| File | API metadata/content; policy resource/purpose/owner, CLEAN khi nộp; không phải đọc nội dung minh chứng bằng AI | EVD-014,028,077 |
| Audit/log | Audit theo hành động/version; event TASK_ASSIGNED/TASK_UPDATED; lỗi API có request ID | EVD-002,011,082 |
| Frontend | React19.1 khai báo; TypeScript5.9; Vite7.1; custom router/routes + History API; local hooks/session state | EVD-061,081,082,025 |
| Navigation/UI | URL theo màn hình/scope; quyền navigation không thay backend guard; component preview/DateInput/drawer dùng lại có điều kiện | EVD-066,081,017,024 |
| Database | DDL InnoDB/utf8mb4, VARCHAR36 IDs, DATETIME(6), FK/UNIQUE/CHECK/index; phiên bản CAS; UTC chuyển giờ VN ở domain | EVD-084–086,101–104,013 |
| CI/infra | .github/workflows/verify.yml có contracts/fast/integration và kiểm build/test; inventory có Compose/monitoring. Chưa kiểm runtime, Jenkins/Sonar service UNKNOWN | EVD-083,054,060 |

Bản thư viện ở đây là **phiên bản khai báo trong repository**, không là khuyến nghị nâng cấp hoặc xác nhận đã chạy. Schema nhánh main có lineage lịch sử: V32 Java nạp DDL submissions/reports khi thiếu; không suy chỉ thư mục base chứa toàn bộ CREATE TABLE (EVD-104). Migration evaluation có ở week4-t3 (EVD-103); chưa đối chiếu hết convergence lên DB live.

## Kiến trúc hiện tại

```mermaid
flowchart LR
 U["Sinh viên / DN / trường / Admin"] --> FE["React + custom router"]
 FE -->|"Session + CSRF /api/v1"| API["Spring MVC"]
 API --> AUTH["Security + scoped authorization"]
 AUTH --> CORE["Application / runtime / domain"]
 CORE --> SQL["MySQL: JPA + JDBC"]
 CORE --> FILE["File policy + storage/scan"]
 CORE --> LEDGER["OperationLedger + audit"]
 SQL --> JOB["Worker / outbox / projection"]
 JOB --> FEED["SSE + notification"]
 FEED --> FE
 CORE -. "nhánh AI" .-> AI["AiConnection / Java rules"]
```

## Module liên quan DataFlow

```mermaid
flowchart TD
 Placement --> Case["InternshipCase"]
 Case --> Workspace["Group / Task / Assignment"]
 Workspace --> Submission["Submission / Review / Files"]
 Submission --> Timeline["WeeklyDraftTimeline"]
 Timeline --> Preview["Preview chỉnh sửa"]
 Preview --> Reports["WeeklyReportService / Commands"]
 Reports --> Mentor["Mentor nhận xét"]
 Policy["Ownership + membership + context authority"] --> Workspace
 Policy --> Reports
 Evidence["DataFlow confirmed evidence - đề xuất"] -. "adapter đọc mới" .-> Timeline
```

## Điểm tích hợp dự kiến

```mermaid
flowchart LR
 Sources["Hai nguồn fixture CSV + JSON"] --> Upload["Spring lexical ingress: raw + locator"]
 Upload --> NiFi["NiFi: normalize / validate / route / queue"]
 NiFi -->|"API-109, service identity"| Ingest["Spring ingest: transaction records + receipt"]
 Ingest --> Staging["DB DataFlow riêng: 10 bảng logic"]
 Staging --> DFB["Backend: identity / đối soát / xác nhận"]
 DFB --> Export["PDF phụ lục minh chứng + JSON manifest"]
 Export -. "A: trao đổi file" .-> Student["Sinh viên rà soát"]
 DFB -. "D: integration contract cần duyệt" .-> UTB["UI và canonical writer UTBridora"]
```

## Tái sử dụng, độc lập và dependency

Tái sử dụng nghiệp vụ task/submission/report/review, scope guard, file policy, ledger và UI preview (EVD-010–017,026–028). Giữ NiFi repository/provenance và staging độc lập; không cho NiFi ghi bảng UTBridora hoặc dùng tài khoản quản trị nghiệp vụ. JDBC driver/NAR/version, service authentication, current scoped grants, transaction boundaries và file resource binding là dependency cần kiểm khi thiết kế adapter. Spring có thể làm ETL đơn giản; giá trị NiFi phải chứng minh qua routing, queue và replay quan sát được, không chỉ thay một endpoint upload.

## Giới hạn và cần duyệt

Không đọc cấu hình chứa secret; Compose chỉ inventory nên port/heap/volume/runtime UNKNOWN. Chưa thấy chứng cứ global state library, WebSocket app riêng, Jenkins hoặc Sonar server trong phần đọc; không kết luận chúng không tồn tại. Chọn kiến trúc, auth và tài nguyên ở DEC-006/007/012/021 trong [Decision Register](18_DECISION_REGISTER.md).


## G0.3.2 — Boundary V1.1 đang khuyến nghị

A độc lập, 3 khu vực UI, 2 process group NiFi P0; PIPE-007 là export backend từ snapshot đã confirm. Spring ingest là **chủ duy nhất transaction ghi record/kết quả/receipt/counters**; InvokeHTTP nội bộ không phải tích hợp UTB. PutDatabaseRecord không ghi P0 song song với backend. Mô hình nguồn bất biến → processing result có version → confirmed snapshot xem [Data Mapping](07_DATABASE_AND_DATA_MAPPING.md).

Không có đường DataFlow→WeeklyDraftTimeline trong P0. Mũi tên adapter trong sơ đồ module là tương lai P2. Sinh viên xuất PDF phụ lục và JSON manifest; tự tải PDF lên report UTB nếu binding/quyền/scan được kiểm sau này. Không coi dán text là input tự động của AI. Mentor chỉ đọc UTB; khả năng mở PDF và tính đủ thông tin là gate runtime, chưa chứng minh. Hai nguồn nghiệp vụ fixture có provenance mô phỏng, không phải “CSV và JSON là hai nguồn” ([Sources](08_EXTERNAL_SOURCE_ASSESSMENT.md)).

Kinh phí 114 giờ công việc còn phải làm theo giả định, actual đã dùng/còn lại UNKNOWN; thay dự toán 90 giờ v1.0. Chọn kiến trúc A, auth demo, retention và transaction đều NEEDS_CONFIRMATION.
