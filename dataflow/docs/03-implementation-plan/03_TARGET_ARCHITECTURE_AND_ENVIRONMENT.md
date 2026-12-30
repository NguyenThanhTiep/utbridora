# Target architecture and runtime isolation

| Thuộc tính | Giá trị |
|---|---|
| Document ID | C-DOC-04 |
| Version / date | G0.4C v1.0 / 23/12/2026 |
| Status | PLANNING_BASELINE; application implementation NOT_STARTED; runtime NOT_RUN |
| Baseline | G0.4B-R2 v1.2, 19 nguồn đã đối chiếu SHA-256; branch feature/utb-dataflow, HEAD e5b2cc25ab62a050882fee15291412c9a5ab6f0f |
| Related | [Điều hướng ](README.md), [Backlog chuẩn ](09_IMPLEMENTATION_BACKLOG_AND_DEPENDENCIES.md), [Audit](13_G04C_PLANNING_AUDIT_RESULT.md) |

## Implementation baseline ARCH-B2 + AUTH-D

~~~mermaid
flowchart LR
 B[Browser desktop] --> F[UTB React page]
 F -->|session plus CSRF| U[UTB gateway and current guard]
 U -->|native local transaction| W[Canonical writer and UTB ledger]
 W --> UD[(Isolated UTB demo DB)]
 U <-->|private scoped service HTTP| D[Independent DataFlow Spring Boot]
 P[Trusted file producer] --> N[NiFi PG01 and PG02]
 N -->|ingest principal| D
 D --> DD[(Private DF DB)]
 D --> R[Immutable raw and export storage]
 G[Approved allowlist GitHub P1] -.-> N
 J[Jira CSV and XLSX P1] -.-> P
~~~

Browser chỉ dùng UTB same-origin. Gateway tái xác minh account/role/case/assignment; service requests có identity riêng và context server-constructed. NiFi không nhận cookie/CSRF của SV, không gọi native writer và không ghi database trực tiếp. DF khôngtruy cập UTB DB. Official report/submit/review/revision thuộc UTB; source records/quality/links/snapshot/mirror thuộc DF; queues/FlowFile provenance thuộc NiFi.

## Boundaries và transaction

| Boundary | Trách nhiệm / ownership | Dependency / failure |
|---|---|---|
| Existing UTB | Identity, currentauthority, native report và ledger | Không dependency AI; NiFi dừng không là m UTB dừng |
| New gateway package | Read/scope adapter, snapshot handoff, scoped ledger recovery | Fresh guard trước local write; service HTTP ngoài DB transaction |
| Independent DF | Ingestion, quality, decisions/snapshot, command/observation mirror | Local MySQL TX; raw persistence trước parse; no XA |
| NiFi | Discovery, validation/routing, record normalization, bounded delivery/retry, queues/provenance | Không suy transport error thành backend FAILED; F01–F04 |
| P1 extensions | Connector adapters và DOCX; không thay native ownership | Approved direction, technical changes có gate |

Target repository layout, classes, CREATE/MODIFY/REUSE/DO_NOT_TOUCH lấy chuẩn từ [02](02_SOURCE_REUSE_AND_CHANGE_IMPACT.md). DF dùng dataflow/backend Maven độc lập; frontend module mới dưới web-demo/src/modules/dataflow; NiFi flow artifacts chỉsinh lúc implementation được cấp quyền. Shared contract giữ JSON fixtures/DTO mapping có version, không new shared jar buộc cả hai app compile AI.

~~~mermaid
sequenceDiagram
 participant UI as Student UI
 participant U as UTB gateway
 participant D as DataFlow
 participant W as Native writer
 UI->>U: session and CSRF, snapshot command
 U->>D: scoped snapshot and durable command
 D-->>U: immutable binding
 U->>U: fresh authority
 U->>W: short local TX ledger plus writer
 W-->>U: committed native receipt
 U->>D: observation outside UTB TX
 D-->>U: mirrored or pending
 U-->>UI: success or recoverable pending
~~~

## Runtime isolation proposal — chưa thực hiện

| Resource | Existing assumption | Proposed value | Risk | Verification | Fallback | Ownership |
|---|---|---|---|---|---|---|
| Frontend | Source Vite; current runtime UNKNOWN | 127.0.0.1:15173 | Port collision | G1 authorized local port check | 15174 sau cập nhật config | DF demo |
| UTB backend | Mẫu compose8088; runtime UNKNOWN | 127.0.0.1:18088 | AI/backend khác | G1 owned process/port inventory | 18098 | UTB demo only |
| DF backend | Chưa có | 127.0.0.1:18089 | Gateway target sai | Typed config và loopback binding | 18099 | DF |
| NiFi HTTPS | Chưa có | 127.0.0.1:18443 | Admin UI public/collision | Exact installed config/port | 18444 | DF operator |
| DF MySQL | Không dùng DB AI | 127.0.0.1:13308; schema utb_dataflow_demo | Cross-schema/grant | Owned instance/account test | 13318 | DF only |
| UTB demo MySQL | Native migrations main lineage | 127.0.0.1:13309; schema utbridora_df_demo | Accidental AI DB | Fresh disposable DB fingerprint | 13319 | UTB demo only |
| DB accounts | Credential chưa cấp | df_app / utb_df_app; values provision riêng | Cross-DB access | Deny query outside own schema | Separate instances | Owner provisions |
| Compose project/containers | Không thay project hiện hữu | utb-dataflow-demo; df-demo-* | Name/ownership collision | Inspect only own resources khi authorized | Unique run suffix | DF operator |
| Network/volumes | Không shared AI | utb_df_demo_net; utb_df_demo_* | Data loss/shared volumes | Labels/mount ownership checklist | New project suffix | DF operator |
| NiFi repositories | Chưa tạo | dataflow/runtime/nifi/{flowfile, content, provenance, state} | Shared state/raw retention | Canonical mount paths/quota | Separate disk if approved | DF only |
| Inbox/raw/export/log/fixtures | Logical paths only | dataflow/runtime/{inbox, raw, exports, logs, fixtures} | Traversal/raw leaks | Regular-file ACL and retention tests | Owned temp demo root | DF operator |
| Cache candidate | Chưa triểnkhai | Private service only; owned state; no host port | Eviction/state-loss/security | GateA proof before enabling strategy | Controlled timestamp producer | CONDITIONAL |
| Environment | Không đọc secrets | DF_* và UTB_DF_* prefix; separate config | Wrong inherited env | Typed fail-closed startup | Explicit environment selection | Developer |
| Browser sessions | UTB owns auth | Dedicated local origin/profile | Cookie collision/PII persistence | Session/logout/revoke tests | Separate browser profile | Student/Mentor demo |

Mọi port/value là DESIGN_PROPOSED, chưa scan network hoặc xác minh trống. Không dùng database/schema/volume của AI, không yêu cầu dừng container khác. Chỉ project-owned services có thể được thao tác khi prompt G1 cấp runtime rights. Cấm broad compose down, system prune, volume deletion ngoài namespace và expose NiFi admin côngkhai.

## Resource budget cần đo

Hypothesis cho local synthetic demo: DF heap0.5–1GiB, UTB heap1–2GiB, NiFi heap1–2GiB, MySQL tổng 0.5–1.5GiB, cộng OS/browser/Docker overhead. Đây không phải minimum của vendor hoặc máy đã đủ. G1/GateA đo actual freeRAM/CPU/disk, G9 chạy ≥20phút; target NFR009 combined≤80%RAM và diskfree≥10GiB, không OOM; provenance/content quota và retention ghi rõ. Nếu không đủ: giả m concurrency/fixture throughput, tăng pause/backpressure trong owned stack, xin chọn tài nguyên khác; không tắt AI hay cắt P0.

## Merge và security boundaries

Shared hotspots: SecurityConfig, App, routes, navigation và ledger-read/fencing. Ưu tiên new adapters, patch nhỏ, source/hash checkpoint trước từng thay đổi. Merge risk với AI lấy từ lịch sử G0.4A/B, chưa kiểm trạng thái AI hiện tại. Không tự merge main/AI trong planning hay bootstrap.

Service secrets provision ngoài docs, sensitive NiFi parameters không đưa vào attributes/provenance. Scope signing/TLS theo established library, chưa cấp credential; không tựthiết kế account/password system DF mới. Source URLs/exports không chứa token; audit download và raw read theo current quyền.
