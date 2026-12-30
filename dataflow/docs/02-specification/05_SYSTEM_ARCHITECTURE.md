# System architecture — ARCH-B2 + AUTH-D

| Thuộc tính | Giá trị |
|---|---|
| Document ID | DF-DOC-06 |
| Version / date | 1.2 / 23/12/2026 |
| Status | CURRENT_SPECIFICATION — G0.4B-R2 v1.2; RUNTIME_VERIFICATION = NOT_RUN |
| Purpose / scope | Kiến trúc kỹ thuật chính thức cấp đặc tả, toàn bộ thành phần mới chưa triển khai. |
| Approved baseline | G4AR1-DEC-001–008; USER_CONFIRMED, trừ DEC-004 là USER_CONFIRMED_AS_DESIGN_BASELINE |
| Related documents | [Điều hướng](README.md), [Approved baseline](01_APPROVED_DECISION_BASELINE.md), [RTM](15_REQUIREMENTS_TRACEABILITY_MATRIX.md) |
| Assumptions | NEEDS_RUNTIME_VERIFICATION: Gate A/B; mọi ngưỡng hiệu năng là DESIGN_TARGET_NOT_BENCHMARKED |

## AS_IS và TO_BE

Existing: UTB React frontend, Spring MVC/Security, current authority, canonical report writer/ledger và DB. New: một page/module DF trong frontend UTB, gateway/facade/client riêng, Spring Boot DF độc lập, DB DF, NiFi và controlled inbox/raw store. Modified later: route/menu/allowlist/wiring tối thiểu. Deferred: delegated/background writer, live connectors, broker, new SSO, replay console.

Không tạo một frontend shell/password system DF khác. Page chạy trong UTB origin dùng existing session; DF backend chỉ private service endpoints. Không direct DB UTB access từ DF/NiFi.

## Stack baseline đã đọc chọn lọc

| Layer | Source / khai báo | Quyết định tương thích / giới hạn |
|---|---|---|
| Java / Boot / build | pom.xml:5–11, Java 21, Spring Boot parent 4.1.2, Maven | Giữ khai báo; chưa resolve/build hoặc xác minh artifact runtime |
| Backend | pom.xml:14–21, Spring MVC/Security/Validation, JPA/JDBC/session JDBC/Flyway | DF ưu tiên Spring MVC/JDBC/Flyway tương thích; không đổi canonical writer |
| Database | MySQL connector, Flyway MySQL; R1 JDBC/DDL | MySQL riêng cho DF; exact server version Gate A/B xác minh, không nâng DB UTB |
| Frontend | web-demo/package.json:16–28, React ^19.1.0, TS ~5.9.2, Vite ^7.1.0 | Range khai báo, không claim installed lock resolution; reuse custom components/CSS, không thêm Ant Design |
| Router/state/HTTP | Discovery architecture EVD-061/081/082: custom router/History API, hooks và client hiện hữu | Thêm page route nhỏ, dùng existing client session/CSRF; không thêm global state library |
| Testing | pom.xml:31–42, Spring test/security-test/Testcontainers/Failsafe; package.json Playwright ^1.56.0 | Dùng frameworks hiện hữu khi triển khai; không chạy tại G0.4B |
| NiFi | Chưa có runtime P0 | NiFi 2.x; official component docs quan sát 2.13.0 là reference, exact version/NAR/JRE phải pin sau Gate A |

Baseline source fingerprints và giới hạn dòng đọc tại [audit](16_G04B_DESIGN_AUDIT_RESULT.md). Frameworks không tự được nâng theo phiên bản trang docs.

## System context

~~~mermaid
flowchart LR
 S[SV desktop] --> U[Existing UTBridora]
 M[Mentor desktop] --> U
 U <-->|New HTTP service contracts| D[New DataFlow backend]
 F[Manual journal CSV và task JSON] --> N[New NiFi runtime]
 N -->|New private HTTP ingestion| D
 O[Operator demo] --> N
 D --> R[New raw store và DF DB]
~~~

## Containers

~~~mermaid
flowchart TB
 B[Browser desktop] --> FE[Existing UTB frontend plus new DF page]
 FE -->|Session and CSRF - same origin| UB[Existing UTB backend plus new gateway]
 UB --> UD[(Existing UTB database and ledger)]
 UB <-->|Private HTTP - gateway identity| DF[New DF Spring Boot]
 NF[New NiFi process] -->|Private HTTP - ingest identity| DF
 IN[Controlled inbox] --> NF
 DF --> DD[(New DataFlow database)]
 DF --> RAW[New immutable raw storage]
~~~

## Components và transaction owners

~~~mermaid
flowchart LR
 P[DF page - new] --> G[Gateway controller - new]
 G --> A[Existing current authority]
 G --> H[Handoff facade - new]
 H --> C[DF service client - new]
 H --> W[Existing canonical commands]
 W --> L[Existing UTB ledger and report TX]
 C --> D[DF HTTP boundary - new]
 D --> Q[Quality and confirmation - new]
 D --> I[Raw and atomic ingest - new]
 D --> O[Command and observation mirror - new]
 Q --> DB[(DF transaction owner)]
 I --> DB
 O --> DB
~~~

Gateway read preflight transaction kết thúc trước HTTP. Sau snapshot/command ACK, fresh session/account/scope check và UTB local transaction ngắn chứa outer ledger + canonical command. HTTP POST observation ở ngoài transaction. DF có transaction riêng cho raw preparation metadata/receipt, chunk effect/receipt/counters, confirmation và observations. Không XA/distributed transaction.

## Trust boundary

~~~mermaid
flowchart LR
 B[Untrusted browser parameters] -->|Session CSRF current guard| G[UTB boundary]
 G -->|Gateway service identity and verified scope| D[DF boundary]
 N[NiFi principal] -->|Connection-scoped identity| I[DF ingestion boundary]
 D --> DB[(DF private DB)]
 I --> DB
 G --> U[(UTB private DB)]
 X[No cookie forwarding] -.-> D
~~~

## Data ownership

~~~mermaid
flowchart LR
 U[UTB owner - users cases reports reviews] -->|External refs only| D[DF owner - raw results links snapshot mirror]
 N[NiFi owner - queues FlowFile provenance] -->|Correlation IDs| D
 D -->|Confirmed selected content through gateway| U
 U -->|Scoped report and review observations| D
~~~

UTB IDs không là FK xuyên database. NiFi không phải source of truth của work-level audit. Raw store thuộc DF, chỉ NiFi/service gửi bytes; OS/volume quyền đọc theo cấp riêng.

## Logical local deployment — chưa tạo

~~~mermaid
flowchart TB
 H[Isolated local demo host - resources unmeasured] --> UB[UTB demo backend and frontend]
 H --> DF[DF backend]
 H --> NF[NiFi 2.x isolated process]
 H --> SQL[Separate UTB and DF schemas or instances with distinct accounts]
 H --> VOL[Controlled inbox and immutable raw volumes]
 UB <-->|Private HTTP| DF
 NF -->|Private HTTP| DF
 DF --> SQL
 UB --> SQL
 NF --> VOL
 DF --> VOL
~~~

Hai DB logical có accounts riêng; cùng engine/instance chỉ khi owner cấp và isolation được chứng minh, không dùng DB AI đang chạy. Port/heap/disk/image chỉ được chọn sau quan sát tài nguyên và kiểm xung đột trong runtime task sau. Không mặc định localhost bypass auth hoặc existing VPS đủ tài nguyên. NiFi dừng không được làm UTB ngừng phục vụ; DF unavailable thì gateway báo lỗi/pending rõ.

## Cấu trúc source tương lai — chỉ mô tả

~~~text
dataflow/backend/          Spring Boot DF: api, ingestion, quality, reconciliation, snapshot, synchronization, audit
dataflow/frontend/         Chỉ khi cần đóng gói page; P0 ưu tiên module dưới web-demo/src/modules/dataflow
dataflow/nifi/             Flow definitions được tạo ở giai đoạn triển khai
UTB integration package   Gateway controller/facade/client/ledger-read adapter tách khỏi AI
~~~

Không tạo các đường dẫn trên trong G0.4B. Không tạo monorepo dependency chéo vào AI. Source layout chi tiết và migration numbering thuộc change review sau.

## Future Change Impact Matrix

| Existing component | Baseline / dự kiến đổi | AI có thể cùng sửa? / conflict | Giảm conflict / tạo file mới | Regression |
|---|---|---|---|---|
| SecurityConfig | Existing allowlists; thêm gateway path | Có; cao | New config component nếu ordering cho phép; chỉ matcher cần thiết | Session/CSRF/denyAll tests |
| WorkspaceController | Case/tasks/context API hiện hữu | Có theo R1; cao | Không sửa, gọi existing service/port | Case/assignment scope |
| WorkspaceRuntime | Current scope/task operations | Có; cao | Adapter/facade mới, không copy code AI | Current context/revoke |
| WorkspaceAuthority | Guard/assignment chain | Có; cao | Reuse, không fork policy | Wrong actor/expired Mentor |
| AiTaskPlannerController | Weekly draft khác AI | Có; cao | Không đụng; không dependency P0 | AI boundary/no calls |
| StudentWeeklyReports.tsx | Native editor/submit/revision | Có; cao | Page DF riêng, deep link native | Native report lifecycle |
| Frontend routing | Custom router/History API | Có thể; trung bình | Một route module mới, patch tối thiểu | Back/forward/menu |
| Navigation | Role-based menu | Có thể; trung bình | Scoped entry, không menu giả cấp quyền | Visibility và backend deny |
| Shared API client | Session/CSRF/error handling | Có thể; trung bình | DF client wrapper riêng | Existing calls không đổi |
| Migration numbering | UTB nhiều lineage; DF chưa có schema | Có thể; cao | DF migration namespace riêng; UTB 0 new tables có điều kiện | Empty DF migration + existing UTB regression sau |
| Canonical report DTO/domain | Fixed parser và lifecycle | Có thể; cao | Không đổi; map DTO trong facade mới | Whitelist/length/version/file policy |

Không cam kết không có merge conflict. Trước thay đổi shared file phải đọc snapshot mới đúng file; không chạy Git AI trong nhiệm vụ này.

## G0.4B-R1 — NiFi và recovery boundaries

Downstream dùng Timer driven0sec/tasks1 thay scheduling đã bị gỡ; ListFile5sec. Applied flow18instances/10types/2PG theo [NiFi spec](09_NIFI_PIPELINE_SPECIFICATION.md). Whole-envelope guard qua010 validation-only trước record conversion/split; Spring giữ native JSON/manifest authority. Không thêm table/operation. UTB scoped ledger-read/fencing adapter và outer writer facade chưa triển khai; Gate B phải chứng minh current authority/unique locking, không coi read absence thông thường là NOT_COMMITTED.

R2 applied NiFi inventory:18processor instances/10types/2PG.007MANIFEST HTTP chuyển vàoPG-02 shared routing/ACK/retry;017gate metadata ởPG-01,018attempt cleaner ởPG-02. Các input/output ports được định nghĩa tạiNiFi spec. Guard validation-only không thêm transaction ghi/receipt; DB businessCOMPLETE0 độc lập transportACK.
