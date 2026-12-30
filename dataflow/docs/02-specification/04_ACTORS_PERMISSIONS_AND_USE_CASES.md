# Actors, permissions and use cases

| Thuộc tính | Giá trị |
|---|---|
| Document ID | DF-DOC-05 |
| Version / date | 1.1 / 23/12/2026 |
| Status | DESIGN_V1_1 — G0.4B-R1; kiểm tra tài liệu tĩnh, RUNTIME_VERIFICATION = NOT_RUN |
| Purpose / scope | Actor analysis không tự tạo role; 20 use cases và quyền theo resource. |
| Approved baseline | G4AR1-DEC-001–008; USER_CONFIRMED, trừ DEC-004 là USER_CONFIRMED_AS_DESIGN_BASELINE |
| Related documents | [Điều hướng](README.md), [Approved baseline](01_APPROVED_DECISION_BASELINE.md), [RTM](15_REQUIREMENTS_TRACEABILITY_MATRIX.md) |
| Assumptions | NEEDS_RUNTIME_VERIFICATION: Gate A/B; mọi ngưỡng hiệu năng là DESIGN_TARGET_NOT_BENCHMARKED |

## Actors và actual roles

Theo R1 G4AR1-EVD-001/007/046/049/067, core role codes là STUDENT, ENTERPRISE, SCHOOL_STAFF, ADMIN. MENTOR là context assignment, không phải enum role mới. HR và Mentor có thể cùng core ENTERPRISE nhưng khác authority chain. Operator và hai service principals là phân tích/thiết kế mới, không thêm role DB UTB.

| Actor ID | Actor / role-context | Mục tiêu / trách nhiệm | Hệ thống và login | Read/write/confirm/review | Scope / revoke / reuse boundary |
|---|---|---|---|---|---|
| ACT-01 | Sinh viên — STUDENT + self/case grants | Tổng hợp và xác nhận dữ liệu, chuyển DRAFT; submit/revision ở UTB | UTB session duy nhất | Đọc self case/week/source/errors/history; CONFIRM và handoff khi có current write grant | Không đọc SV/case khác; không tự review; logout/lock/securityVersion/revoke chặn read/effect |
| ACT-02 | Mentor doanh nghiệp — ENTERPRISE + current MENTOR context assignment | Đọc SUBMITTED/minh chứng và nhận xét tại UTB | UTB session | Read/review đúng assignment còn hiệu lực; không DF confirm thay SV | HR cùng role chưa đủ; assignment bị thay/thu hồi thì deny |
| ACT-03 | HR doanh nghiệp — ENTERPRISE + scoped organization permissions | Theo dõi thực tập/report hiện hữu | UTB session | Read progress theo DN đã được phép; không DF dashboard mới | Không có MENTOR context thì không review, không raw DF mặc định |
| ACT-04 | Cán bộ trường — SCHOOL_STAFF + delegation/current term | Theo dõi đợt thực tập/report tại UTB | UTB session | Read trong school/term được giao; không tạo snapshot thay SV | Delegation/term/org mất hiệu lực thì deny |
| ACT-05 | Admin UTBridora — ADMIN + permission tương ứng | Quản trị tài khoản/permission hiện hữu | UTB session | Không mặc định được ghi report hoặc đọc raw cá nhân | Admin role không bypass ownership/context; không service shared admin |
| ACT-06 | DataFlow Operator — Actor vận hành, không tạo role UTB mới | Provision demo, quan sát NiFi, error queue và correlation | NiFi/OS identity riêng, không tài khoản DF password P0 | Metadata vận hành theo grant; raw cần quyền OS/storage riêng được cấp | Không confirm/submit/review; không business replay UI P0; revoke OS/NiFi/storage chặn truy cập |
| ACT-07 | Apache NiFi service — NIFI_INGEST_SERVICE mới, config principal | Raw preparation, ingest và same-key retry | Service identity riêng | Chỉ DF-API-009/010 với allowed connection/run; không browser session | Không đọc snapshot hoặc ghi report; credential expired/revoked deny |
| ACT-08 | UTBridora Gateway service — UTB_GATEWAY_SERVICE mới, config principal | Preview/confirmation và observations bằng actor đã xác minh | Service identity riêng | Chỉ DF-API-005–008, one-case allowlist, assertion từ current UTB context | Không lấy quyền từ browser body; không gọi ingestion hoặc bypass revoke |

## Actor × resource × action × scope × condition

| Actor reference | Resource | Action | Scope | Condition / source |
|---|---|---|---|---|
| ACT-01 | Candidate/errors/evidence/history | Read | Self + case + term + org + week | Current workspace read; DF-API-001/005 |
| ACT-01 | Confirmation plan/snapshot | Preview/confirm | Cùng scope | Current student submission_write, fresh vector, explicit consent; DF-API-002/007 |
| ACT-01 | Report handoff | Create hoặc guarded update DRAFT | Own case/week/report | Native canonical writer, current authority + expectedVersion; DF-API-003 |
| ACT-01 | Report submit/revision | Native UTB mutation | Own report | Existing domain policy; không DF API submit |
| ACT-02 | Report/review/files | Native read/review | Current MENTOR assignment | t3:workspace:read và internship:enterprise:task_write theo adapter; SUBMITTED mới review |
| ACT-03 | Enterprise progress | Native read | Verified DN được cấp | Không kế thừa quyền Mentor chỉ từ role |
| ACT-04 | School progress/report | Native read | School/term delegation | Current permission, không raw DF mặc định |
| ACT-05 | Account/permission | Native admin actions | Explicit admin permission | Không bypass report/self/assignment |
| ACT-06 | NiFi queues/provenance | Observe/retry kỹ thuật theo grant | Isolated demo process groups | NiFi RBAC; không business replay hoặc submit |
| ACT-06 | Raw store | Read có kiểm soát | Raw grant riêng | OS/storage ACL; không web raw-download API P0 |
| ACT-07 | Raw/run/chunks | Prepare/ingest/same-key retry | Allowed connection/run | Service grant còn hiệu lực; chỉ 009/010 |
| ACT-08 | Preview/snapshot/observations | Read/confirm/mirror | Verified actor + fixed case allowlist | Chỉ 005–008; không cookie hoặc role do browser gửi |

READ là t3:workspace:read, STUDENT_WRITE là internship:student:submission_write, MENTOR_WRITE là internship:enterprise:task_write theo source R1, không đổi tên permission để khớp actor phân tích.

~~~mermaid
flowchart LR
 S[ACT-01 SV] --> P[New DataFlow page qua UTB]
 S --> R[Existing UTB report và revision]
 M[ACT-02 Mentor] --> R
 H[ACT-03 HR] --> E[Existing enterprise progress]
 T[ACT-04 School] --> C[Existing school progress]
 A[ACT-05 Admin] --> U[Existing account admin]
 O[ACT-06 Operator] --> N[New NiFi runtime - cấp sau]
 N --> D[New DF ingest]
 P --> G[ACT-08 Gateway service mới]
 G --> D
~~~

## Use case specifications

Các use cases 013/014/017 là **IMPLEMENTED_EXISTING_UTBRIDORA**, tái sử dụng hoàn toàn thao tác native; vẫn phải regression ở demo. Mọi use case khác là SPECIFIED, chưa có implementation. Main flow đánh số; API/UI/TC lấy từ FR liên quan, ngoại lệ mỗi UC ghi riêng.

### DF-UC-001 — Truy cập từ UTB

| Trường | Đặc tả |
|---|---|
| Primary / secondary actors | ACT-01 / ACT-08 |
| Goal / preconditions | Truy cập từ UTB; Session/case hiện hành |
| Trigger | Mở menu DataFlow |
| Main flow | 1. Mở page; 2. gateway kiểm current context; 3. scoped preview |
| Alternative | Chưa có dữ liệu: empty state |
| Exception | 401/403/hidden 404: không đọc case khác |
| Postcondition / data changes | Context/preview hiển thị; không business write |
| Authorization | Actor/resource matrix trên + DF-BR-001, DF-BR-002, DF-BR-003, DF-BR-010 |
| Business rules | DF-BR-001, DF-BR-002, DF-BR-003, DF-BR-010, DF-BR-020, DF-BR-027 |
| Related requirements | DF-FR-001, DF-FR-007, DF-FR-029 |
| API mapping | DF-API-001, DF-API-005, DF-API-002, DF-API-007, DF-API-009, DF-API-010, DF-API-003, DF-API-004 |
| UI mapping | DF-UI-001, DF-UI-003, DF-UI-008 |
| Test mapping | DF-TC-038, DF-TC-039, DF-TC-040, DF-TC-050, DF-TC-051, DF-TC-015, DF-TC-059, DF-TC-071, DF-TC-072 |

### DF-UC-002 — Tiếp nhận journal CSV

| Trường | Đặc tả |
|---|---|
| Primary / secondary actors | ACT-07 / ACT-06 |
| Goal / preconditions | Tiếp nhận journal CSV; Connection A provisioned; file ready |
| Trigger | Polling |
| Main flow | 1. List/Fetch; 2. raw prepare HTTP; 3. lexical flow; 4. ingest chunks |
| Alternative | File cũ: receipt/dedupe |
| Exception | File đổi/oversize/malformed: quarantine và lỗi |
| Postcondition / data changes | Raw/run/occurrences/results/receipts durable |
| Authorization | Actor/resource matrix trên; service/browser profile theo primary actor, không mặc định cấp quyền từ role |
| Business rules | DF-BR-004, DF-BR-005 |
| Related requirements | DF-FR-002, DF-FR-030 |
| API mapping | DF-API-009, DF-API-010 |
| UI mapping | DF-UI-001, DF-UI-003 |
| Test mapping | DF-TC-041, DF-TC-042, DF-TC-043, DF-TC-073 |

### DF-UC-003 — Tiếp nhận task JSON

| Trường | Đặc tả |
|---|---|
| Primary / secondary actors | ACT-07 / ACT-06 |
| Goal / preconditions | Tiếp nhận task JSON; Connection B provisioned; file ready |
| Trigger | Polling |
| Main flow | 1. List/Fetch; 2. raw prepare HTTP; 3. giữ pointers; 4. ingest |
| Alternative | Gửi lại: không thêm evidence |
| Exception | JSON root lỗi: quarantine file; unknown identity: row INVALID |
| Postcondition / data changes | Raw và kết quả B durable |
| Authorization | Actor/resource matrix trên; service/browser profile theo primary actor, không mặc định cấp quyền từ role |
| Business rules | DF-BR-004, DF-BR-005 |
| Related requirements | DF-FR-003, DF-FR-030 |
| API mapping | DF-API-009, DF-API-010 |
| UI mapping | DF-UI-001, DF-UI-003 |
| Test mapping | DF-TC-044, DF-TC-045, DF-TC-042, DF-TC-073 |

### DF-UC-004 — Kiểm tra và chuẩn hóa

| Trường | Đặc tả |
|---|---|
| Primary / secondary actors | ACT-07 / ACT-06 |
| Goal / preconditions | Kiểm tra và chuẩn hóa; Raw đã lưu; lexical envelopes có schema |
| Trigger | Response raw chuẩn |
| Main flow | 1. Reader/ValidateRecord; 2. UpdateRecord giữ raw; 3. SplitRecord; 4. DF business validation |
| Alternative | Thiếu optional: null theo schema |
| Exception | Transport schema lỗi: không gửi chunk sai/không COMPLETE |
| Postcondition / data changes | Result và lỗi đầy đủ, original locator giữ |
| Authorization | Actor/resource matrix trên + DF-BR-001, DF-BR-010 |
| Business rules | DF-BR-006, DF-BR-004, DF-BR-005, DF-BR-007, DF-BR-008, DF-BR-009, DF-BR-001, DF-BR-010 |
| Related requirements | DF-FR-004, DF-FR-005, DF-FR-006, DF-FR-007 |
| API mapping | DF-API-009, DF-API-010, DF-API-001, DF-API-002, DF-API-005, DF-API-007 |
| UI mapping | DF-UI-001, DF-UI-003 |
| Test mapping | DF-TC-043, DF-TC-045, DF-TC-046, DF-TC-041, DF-TC-044, DF-TC-047, DF-TC-048, DF-TC-049, DF-TC-039, DF-TC-050, DF-TC-051 |

### DF-UC-005 — Xử lý dữ liệu lỗi

| Trường | Đặc tả |
|---|---|
| Primary / secondary actors | ACT-01 / ACT-06, ACT-07 |
| Goal / preconditions | Xử lý dữ liệu lỗi; Có error được scope cho phép |
| Trigger | Mở lỗi hoặc nhận failure |
| Main flow | 1. Xem field/locator/reason; 2. sửa tại nguồn; 3. đưa generation mới |
| Alternative | Lỗi whole-file: giữ vị trí lỗi nếu có |
| Exception | Không có raw do hết hạn: MISSING_CONTENT, không giả phục hồi |
| Postcondition / data changes | Lỗi cũ giữ history, lần nhập mới độc lập |
| Authorization | Actor/resource matrix trên + DF-BR-024 |
| Business rules | DF-BR-004, DF-BR-005, DF-BR-006, DF-BR-007, DF-BR-008, DF-BR-009, DF-BR-024 |
| Related requirements | DF-FR-005, DF-FR-006, DF-FR-026 |
| API mapping | DF-API-009, DF-API-010, DF-API-001, DF-API-005 |
| UI mapping | DF-UI-001, DF-UI-003 |
| Test mapping | DF-TC-041, DF-TC-044, DF-TC-047, DF-TC-048, DF-TC-049, DF-TC-025, DF-TC-029, DF-TC-031, DF-TC-067 |

### DF-UC-006 — Phát hiện dữ liệu trùng

| Trường | Đặc tả |
|---|---|
| Primary / secondary actors | ACT-07 / ACT-01 |
| Goal / preconditions | Phát hiện dữ liệu trùng; ID/revision/payload hợp lệ |
| Trigger | Record đã có |
| Main flow | 1. So canonical source identity; 2. dùng version/result cũ; 3. lưu occurrence DUPLICATE |
| Alternative | Payload cùng ID/revision khác: variant conflict |
| Exception | Không bỏ raw/locator của occurrence mới |
| Postcondition / data changes | Evidence/work không tăng lần hai |
| Authorization | Actor/resource matrix trên; service/browser profile theo primary actor, không mặc định cấp quyền từ role |
| Business rules | DF-BR-011 |
| Related requirements | DF-FR-008 |
| API mapping | DF-API-009, DF-API-010 |
| UI mapping | DF-UI-001, DF-UI-003 |
| Test mapping | DF-TC-018, DF-TC-026, DF-TC-049 |

### DF-UC-007 — Ghép work và evidence

| Trường | Đặc tả |
|---|---|
| Primary / secondary actors | ACT-01 / ACT-08 |
| Goal / preconditions | Ghép work và evidence; Evidence hợp lệ, candidate hiện hành |
| Trigger | Chọn Link trong đối soát |
| Main flow | 1. Exact key hoặc đề xuất manual target/reason; 2. PREVIEW; 3. CONFIRM atomic |
| Alternative | Không có target: UNMATCHED hoặc exclude |
| Exception | Sai scope/stale: deny/409, không link |
| Postcondition / data changes | Link history lưu khi confirm, raw không đổi |
| Authorization | Actor/resource matrix trên; service/browser profile theo primary actor, không mặc định cấp quyền từ role |
| Business rules | DF-BR-012, DF-BR-013 |
| Related requirements | DF-FR-009 |
| API mapping | DF-API-001, DF-API-002, DF-API-005, DF-API-007 |
| UI mapping | DF-UI-002, DF-UI-003, DF-UI-004 |
| Test mapping | DF-TC-052, DF-TC-053 |

### DF-UC-008 — Giải quyết conflict

| Trường | Đặc tả |
|---|---|
| Primary / secondary actors | ACT-01 / ACT-08 |
| Goal / preconditions | Giải quyết conflict; Có conflict selected chưa giải quyết |
| Trigger | Mở panel mâu thuẫn |
| Main flow | 1. Đọc hai nguồn; 2. chọn display status/reason; 3. PREVIEW và CONFIRM |
| Alternative | Chọn exclude thay resolution |
| Exception | Chưa reason hoặc source đổi: chặn confirm |
| Postcondition / data changes | Decision/audit versioned, raw status giữ |
| Authorization | Actor/resource matrix trên; service/browser profile theo primary actor, không mặc định cấp quyền từ role |
| Business rules | DF-BR-014, DF-BR-015 |
| Related requirements | DF-FR-010 |
| API mapping | DF-API-002, DF-API-007 |
| UI mapping | DF-UI-002, DF-UI-003, DF-UI-004 |
| Test mapping | DF-TC-054, DF-TC-055 |

### DF-UC-009 — Loại evidence có lý do

| Trường | Đặc tả |
|---|---|
| Primary / secondary actors | ACT-01 / ACT-08 |
| Goal / preconditions | Loại evidence có lý do; Candidate hiện hành |
| Trigger | Bấm Loại khỏi báo cáo |
| Main flow | 1. Nhập reason; 2. preview counters; 3. CONFIRM selection decision |
| Alternative | RESTORE tạo proposal/decision version mới |
| Exception | Không auto quay vào selected; stale giữ input |
| Postcondition / data changes | History giữ, selected counters đổi |
| Authorization | Actor/resource matrix trên; service/browser profile theo primary actor, không mặc định cấp quyền từ role |
| Business rules | DF-BR-016 |
| Related requirements | DF-FR-011 |
| API mapping | DF-API-002, DF-API-007 |
| UI mapping | DF-UI-002, DF-UI-003, DF-UI-004 |
| Test mapping | DF-TC-056, DF-TC-057 |

### DF-UC-010 — Xem tổng hợp tuần

| Trường | Đặc tả |
|---|---|
| Primary / secondary actors | ACT-01 / ACT-08 |
| Goal / preconditions | Xem tổng hợp tuần; Có current context |
| Trigger | Mở overview/Làm mới dữ liệu |
| Main flow | 1. GET preview; 2. đọc coverage/counters; 3. xem warnings |
| Alternative | Source EMPTY: cảnh báo; chưa có file: empty |
| Exception | Run PARTIAL/nguồn lỗi: không báo đủ nguồn |
| Postcondition / data changes | Không business write |
| Authorization | Actor/resource matrix trên; service/browser profile theo primary actor, không mặc định cấp quyền từ role |
| Business rules | DF-BR-009, DF-BR-017 |
| Related requirements | DF-FR-012 |
| API mapping | DF-API-001, DF-API-005 |
| UI mapping | DF-UI-001 |
| Test mapping | DF-TC-049, DF-TC-058 |

### DF-UC-011 — Preview và confirm snapshot

| Trường | Đặc tả |
|---|---|
| Primary / secondary actors | ACT-01 / ACT-08 |
| Goal / preconditions | Preview và confirm snapshot; Candidate và source coverage hợp lệ |
| Trigger | Xem trước/Xác nhận |
| Main flow | 1. PREVIEW plan; 2. SV rà projection; 3. CONFIRM với version vector |
| Alternative | Sửa proposal rồi preview lại |
| Exception | Stale/blocking conflict: 409/422, 0 effect |
| Postcondition / data changes | 1 immutable snapshot và effect audit |
| Authorization | Actor/resource matrix trên + DF-BR-018 |
| Business rules | DF-BR-013, DF-BR-015, DF-BR-018, DF-BR-019, DF-BR-020, DF-BR-027 |
| Related requirements | DF-FR-013, DF-FR-014, DF-FR-015, DF-FR-029 |
| API mapping | DF-API-002, DF-API-007, DF-API-001, DF-API-003, DF-API-004 |
| UI mapping | DF-UI-005, DF-UI-006, DF-UI-008 |
| Test mapping | DF-TC-054, DF-TC-059, DF-TC-060, DF-TC-015, DF-TC-071, DF-TC-072 |

### DF-UC-012 — Chuyển DRAFT

| Trường | Đặc tả |
|---|---|
| Primary / secondary actors | ACT-01 / ACT-08 |
| Goal / preconditions | Chuyển DRAFT; Confirmed snapshot còn được quyền đọc; command bind |
| Trigger | Bấm Chuyển bản nháp |
| Main flow | 1. Reserve command durable DF; 2. fetch snapshot; 3. fresh UTB guard/TX writer+ledger; 4. observation ngoài TX |
| Alternative | Report có sẵn: chỉ update DRAFT bound và content chưa bị sửa |
| Exception | Lost ACK: pending/reconcile cùng command; không key mới |
| Postcondition / data changes | DRAFT/ledger atomic, mirror eventual có proof |
| Authorization | Actor/resource matrix trên + DF-BR-021, DF-BR-001, DF-BR-022, DF-BR-023 |
| Business rules | DF-BR-021, DF-BR-001, DF-BR-019, DF-BR-022, DF-BR-023, DF-BR-020, DF-BR-027 |
| Related requirements | DF-FR-016, DF-FR-017, DF-FR-018, DF-FR-029 |
| API mapping | DF-API-001, DF-API-003, DF-API-005, DF-API-006, DF-API-008, DF-API-004, DF-API-002 |
| UI mapping | DF-UI-006, DF-UI-008 |
| Test mapping | DF-TC-019, DF-TC-034, DF-TC-061, DF-TC-062, DF-TC-063, DF-TC-004, DF-TC-005, DF-TC-014, DF-TC-064, DF-TC-015, DF-TC-059, DF-TC-071, DF-TC-072 |

### DF-UC-013 — Nộp report tại UTB

| Trường | Đặc tả |
|---|---|
| Primary / secondary actors | ACT-01 / UTBridora hiện hữu |
| Goal / preconditions | Nộp report tại UTB; Own DRAFT, active scope/version/file policy |
| Trigger | SV bấm Nộp ở trang UTB |
| Main flow | 1. Mở report native; 2. kiểm nội dung; 3. native submit |
| Alternative | File chưa CLEAN: xử lý tại UTB |
| Exception | State/owner/version sai: canonical error, không submit |
| Postcondition / data changes | SUBMITTED, không DF auto-submit |
| Authorization | Actor/resource matrix trên + DF-BR-022 |
| Business rules | DF-BR-022 |
| Related requirements | DF-FR-020 |
| API mapping | N/A — native UTB; dùng G4A-API-007/008/009 tương ứng, không API DF mới |
| UI mapping | DF-UI-007 |
| Test mapping | DF-TC-001, DF-TC-002, DF-TC-004 |

### DF-UC-014 — Mentor xem/nhận xét

| Trường | Đặc tả |
|---|---|
| Primary / secondary actors | ACT-02 / UTBridora hiện hữu |
| Goal / preconditions | Mentor xem/nhận xét; Current assignment; SUBMITTED |
| Trigger | Mentor mở report |
| Main flow | 1. Đọc report/evidence theo quyền; 2. nhập comment; 3. native review |
| Alternative | Chưa SUBMITTED: không review |
| Exception | Assignment bị thay/409: 0 review mới |
| Postcondition / data changes | REVIEWED, không gọi là APPROVED |
| Authorization | Actor/resource matrix trên + DF-BR-022 |
| Business rules | DF-BR-022 |
| Related requirements | DF-FR-021 |
| API mapping | N/A — native UTB; dùng G4A-API-007/008/009 tương ứng, không API DF mới |
| UI mapping | DF-UI-007 |
| Test mapping | DF-TC-001, DF-TC-003, DF-TC-007 |

### DF-UC-015 — Đồng bộ feedback đúng revision

| Trường | Đặc tả |
|---|---|
| Primary / secondary actors | ACT-01 / ACT-08 |
| Goal / preconditions | Đồng bộ feedback đúng revision; Current read authority; report hiện hữu |
| Trigger | Mở trang hoặc Cập nhật phản hồi |
| Main flow | 1. Đọc current và revision/review nhất quán; 2. POST observations; 3. hiển thị đúng history |
| Alternative | Review revision 1 khi current 2: lưu history 1 |
| Exception | Thiếu quyền/không ổn định: UNVERIFIED; không suy nhận xét |
| Postcondition / data changes | Current watermark không lùi, lastSync rõ |
| Authorization | Actor/resource matrix trên + DF-BR-001, DF-BR-023 |
| Business rules | DF-BR-001, DF-BR-023, DF-BR-019, DF-BR-025 |
| Related requirements | DF-FR-023, DF-FR-024 |
| API mapping | DF-API-004, DF-API-008, DF-API-001, DF-API-005 |
| UI mapping | DF-UI-007 |
| Test mapping | DF-TC-007, DF-TC-011, DF-TC-013, DF-TC-016, DF-TC-066, DF-TC-008, DF-TC-009, DF-TC-010, DF-TC-012, DF-TC-017 |

### DF-UC-016 — Phát hiện report đã sửa

| Trường | Đặc tả |
|---|---|
| Primary / secondary actors | ACT-01 / ACT-08 |
| Goal / preconditions | Phát hiện report đã sửa; Delivered projection và scoped current content |
| Trigger | Refresh |
| Main flow | 1. Normalize selected fields; 2. so projection; 3. báo modified hoặc same |
| Alternative | Chỉ state đổi: không báo modified |
| Exception | Thiếu content/attachment proof: UNVERIFIED |
| Postcondition / data changes | Giữ delivered và current riêng |
| Authorization | Actor/resource matrix trên + DF-BR-022, DF-BR-023 |
| Business rules | DF-BR-022, DF-BR-023, DF-BR-019, DF-BR-025 |
| Related requirements | DF-FR-018, DF-FR-024 |
| API mapping | DF-API-003, DF-API-004, DF-API-006, DF-API-008, DF-API-001, DF-API-005 |
| UI mapping | DF-UI-006, DF-UI-007 |
| Test mapping | DF-TC-004, DF-TC-005, DF-TC-014, DF-TC-064, DF-TC-008, DF-TC-009, DF-TC-010, DF-TC-011, DF-TC-012, DF-TC-013, DF-TC-017 |

### DF-UC-017 — Tạo revision tại UTB

| Trường | Đặc tả |
|---|---|
| Primary / secondary actors | ACT-01 / UTBridora hiện hữu |
| Goal / preconditions | Tạo revision tại UTB; Own SUBMITTED/REVIEWED và version hợp lệ |
| Trigger | SV yêu cầu bổ sung |
| Main flow | 1. Native create revision; 2. edit DRAFT; 3. submit khi SV chọn |
| Alternative | Không cần bổ sung: giữ revision cũ |
| Exception | DRAFT hiện hành không tạo revision chồng, canonical error |
| Postcondition / data changes | ReportId giữ, revision tăng; history cũ không đổi |
| Authorization | Actor/resource matrix trên + DF-BR-022, DF-BR-023 |
| Business rules | DF-BR-022, DF-BR-023 |
| Related requirements | DF-FR-022 |
| API mapping | N/A — native UTB; dùng G4A-API-007/008/009 tương ứng, không API DF mới |
| UI mapping | DF-UI-007 |
| Test mapping | DF-TC-005, DF-TC-006, DF-TC-012 |

### DF-UC-018 — Retry tự động

| Trường | Đặc tả |
|---|---|
| Primary / secondary actors | ACT-07 / ACT-06 |
| Goal / preconditions | Retry tự động; Transient error, còn grant và attempt budget |
| Trigger | Network/5xx phù hợp |
| Main flow | 1. Giữ payload/key; 2. backoff; 3. retry tổng tối đa 3 attempts |
| Alternative | 2xx durable receipt: kết thúc |
| Exception | Exhausted: ERROR; 401/403/409 payload/422 không retry mù |
| Postcondition / data changes | Không effect trùng hoặc advance thiếu receipt |
| Authorization | Actor/resource matrix trên + DF-BR-024, DF-BR-026 |
| Business rules | DF-BR-024, DF-BR-006, DF-BR-026 |
| Related requirements | DF-FR-025, DF-FR-026, DF-FR-028, DF-FR-031 |
| API mapping | DF-API-009, DF-API-010, DF-API-001, DF-API-005 |
| UI mapping | DF-UI-001, DF-UI-003 |
| Test mapping | DF-TC-018, DF-TC-019, DF-TC-020, DF-TC-021, DF-TC-022, DF-TC-023, DF-TC-024, DF-TC-025, DF-TC-026, DF-TC-031, DF-TC-032, DF-TC-033, DF-TC-029, DF-TC-067, DF-TC-069, DF-TC-070, DF-TC-027, DF-TC-028, DF-TC-030, DF-TC-035 |

### DF-UC-019 — Phục hồi lost ACK

| Trường | Đặc tả |
|---|---|
| Primary / secondary actors | ACT-01 / ACT-08, ACT-07 |
| Goal / preconditions | Phục hồi lost ACK; Command/run binding đã durable |
| Trigger | Mở lại tab/retry |
| Main flow | 1. Đọc command từ preview; 2. scoped reconcile ledger/receipt; 3. gửi lại observation |
| Alternative | Sau TTL: read-only; report đã submitted/reviewed vẫn giữ current |
| Exception | Revoke deny; thiếu proof UNVERIFIED, không new key |
| Postcondition / data changes | Recovery không phụ thuộc browser storage |
| Authorization | Actor/resource matrix trên + DF-BR-021, DF-BR-024 |
| Business rules | DF-BR-021, DF-BR-024 |
| Related requirements | DF-FR-016, DF-FR-019, DF-FR-025 |
| API mapping | DF-API-001, DF-API-003, DF-API-005, DF-API-006, DF-API-008, DF-API-004, DF-API-009, DF-API-010 |
| UI mapping | DF-UI-006, DF-UI-001, DF-UI-003 |
| Test mapping | DF-TC-019, DF-TC-034, DF-TC-061, DF-TC-036, DF-TC-037, DF-TC-065, DF-TC-018, DF-TC-020, DF-TC-021, DF-TC-022, DF-TC-023, DF-TC-024, DF-TC-025, DF-TC-026, DF-TC-031, DF-TC-032, DF-TC-033 |

### DF-UC-020 — Xem nguồn gốc/lịch sử

| Trường | Đặc tả |
|---|---|
| Primary / secondary actors | ACT-01 / ACT-06 |
| Goal / preconditions | Xem nguồn gốc/lịch sử; Read scope hiện hành |
| Trigger | Mở chi tiết/history |
| Main flow | 1. GET preview chi tiết; 2. original locator/result/link history; operator dùng NiFi correlation |
| Alternative | Raw hết hạn: metadata và availability riêng |
| Exception | Raw không grant: deny, không lộ bytes |
| Postcondition / data changes | Read-only, audit read theo chính sách |
| Authorization | Actor/resource matrix trên + DF-BR-026, DF-BR-024 |
| Business rules | DF-BR-006, DF-BR-026, DF-BR-024 |
| Related requirements | DF-FR-004, DF-FR-027, DF-FR-028 |
| API mapping | DF-API-009, DF-API-010, DF-API-001, DF-API-005 |
| UI mapping | DF-UI-001, DF-UI-003 |
| Test mapping | DF-TC-043, DF-TC-045, DF-TC-046, DF-TC-052, DF-TC-056, DF-TC-068, DF-TC-069, DF-TC-070 |


Service use cases có UI chỉ để quan sát kết quả, không yêu cầu SV mở NiFi. Bảng API/UI mapping là tham chiếu registry chuẩn, không tăng số endpoint/screens.

## G0.4B-R1 — UC clarification

DF-UC-009/011: EVIDENCE targetId là immutable processing_result.id. Khi UNMATCHED, EXCLUDE có reason/version vẫn được PREVIEW rồi CONFIRM mà không tạo work. Mở lại đọc currentSelection từ snapshot event history; RESTORE dùng version mới, link thủ công cùng scope rồi confirm; stale/concurrent request 409, giữ form, 0 snapshot/decision phụ. Decision reasons giữ DF; report chỉ nhận selected projection. DF-UC-019 recovery dùng [recovery matrix](13_ERROR_HANDLING_AUDIT_AND_RECOVERY.md), không coi thiếu receipt là chưa commit.
