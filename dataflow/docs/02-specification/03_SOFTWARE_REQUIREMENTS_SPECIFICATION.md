> **G0.4C — Approved corrections and planning baseline / 23-12-2026.** Current corrections and decisions are recorded in the G0.4C section at the end and in [implementation planning](../03-implementation-plan/README.md). Non-conflicting v1.2 content remains inherited; conflicting v1.2 statements are historical. Application/runtime verification: NOT_RUN.

# Software Requirements Specification — Option 0

| Thuộc tính | Giá trị |
|---|---|
| Document ID | DF-DOC-04 |
| Version / date | 1.2 / 23/12/2026 |
| Status | CURRENT_SPECIFICATION — G0.4B-R2 v1.2; RUNTIME_VERIFICATION = NOT_RUN |
| Purpose / scope | SRS chính thức cấp đặc tả; chưa triển khai hoặc nghiệm thu runtime. |
| Approved baseline | G4AR1-DEC-001–008; USER_CONFIRMED, trừ DEC-004 là USER_CONFIRMED_AS_DESIGN_BASELINE |
| Related documents | [Điều hướng](README.md), [Approved baseline](01_APPROVED_DECISION_BASELINE.md), [RTM](15_REQUIREMENTS_TRACEABILITY_MATRIX.md) |
| Assumptions | NEEDS_RUNTIME_VERIFICATION: Gate A/B; mọi ngưỡng hiệu năng là DESIGN_TARGET_NOT_BENCHMARKED |

## 1. Purpose, scope và product perspective

Sản phẩm là dịch vụ chuẩn bị minh chứng/report bổ trợ UTB, không thay hệ thống quản lý thực tập hoặc AI. Scope và 8 quyết định tại [baseline](01_APPROVED_DECISION_BASELINE.md) có hiệu lực. SRS mới mang SPECIFIED, không có nghĩa đã được nghiệm thu.

Thuật ngữ: occurrence là một lần record xuất hiện; source version là nội dung nguồn có ID/revision/payload xác định; evidence là processing result hợp lệ được liên kết; work là công việc chuẩn bị báo cáo, không phải Task chính thức UTB; snapshot là tập selected values bất biến; receipt là kết quả durable của lệnh; revisionNo khác entityVersion.

## 2. Môi trường, users và constraints

Desktop browser → UTB frontend/session → gateway → DF Spring Boot/DB riêng; NiFi riêng gọi ingestion. Stack và boundaries tại [Architecture](05_SYSTEM_ARCHITECTURE.md). ACT-01–08 tại [Actors](04_ACTORS_PERMISSIONS_AND_USE_CASES.md). Một case/tuần, hai schemas, max 200 records/file; không giả multi-tenant administration đã có.

Không direct UTB DB writes, không shared DB credentials, không cookie forwarding, không service giả ADMIN, không AI dependency. Existing report feature flag/DI/schema/ledger và NiFi/NAR/resources cần Gate A/B. Không nâng framework. 10 operations đều PROPOSED_FOR_IMPLEMENTATION.

## 3. Cách đọc requirement profiles

Mỗi FR dưới đây dùng input/output DTO của API tham chiếu; test IDs là acceptance cụ thể, không phải test đã chạy. Business goal và processing/success trong catalogue cùng với contract chuyên sâu cấu thành đặc tả, không yêu cầu copy DTO vào từng hàng.

| Profile | Preconditions / authorization | Input / processing / output / exception mặc định |
|---|---|---|
| ACT-01 | Session/CSRF theo method, current account/case/term/org và quyền tài nguyên; recheck trước effect | Browser proposal hoặc scoped read; input invalid 400/422, stale 409, deny 401/403/hidden 404, dependency 503; không mất proposal |
| ACT-02 | Native UTB current Mentor context assignment, version và SUBMITTED | Reuse report review; state/ownership errors theo canonical mapper, không DF write |
| ACT-07 | NiFi service chưa expired/revoked, allowed connection và run manifest | Raw bytes/lexical records; batch/record errors durable; transient retry hữu hạn, không silent drop |
| ACT-06 | Operator theo OS/NiFi RBAC và raw grant riêng; không mặc định có quyền SV | Quan sát/khôi phục theo scope, denied action audit; full replay không P0 |

Success của từng FR là processing/result nêu trong hàng đạt và test mapped thỏa mãn; DB effect/audit/UI phải theo TC. Trigger nằm ở catalogue. Dependencies: ingestion cần provisioned connection và Gate A; UI/confirmation cần candidate từ ingestion; handoff cần confirmed snapshot + Gate B; feedback cần report hiện hữu và current read authority. Native use cases tái sử dụng UTB, không tính như module DF mới.

## 4. Functional requirements — nguồn chuẩn ID

| FR ID | Name / actor / priority / owner | Trigger / processing và success criteria | Business goal / user requirement |
|---|---|---|---|
| DF-FR-001 | Truy cập đúng current scope; ACT-01; P0; NEW_GATEWAY | Mở DataFlow: Session hiện hành → xác minh actor/case/term/org/current grants; sai scope từ chối trước đọc dữ liệu | Giữ một login và chặn dữ liệu chéo; DF-UR-001 |
| DF-FR-002 | Tiếp nhận journal CSV; ACT-07; P0; NIFI_DF | File .ready.csv xuất hiện: Nhận UTF-8 journal theo schema A, version/generation rõ, không lấy .part | Giảm chép nhật ký; DF-UR-002 |
| DF-FR-003 | Tiếp nhận task JSON; ACT-07; P0; NIFI_DF | File .ready.json xuất hiện: Nhận schema B records array, giữ JSON pointer và source revision | Tổng hợp nguồn nhiệm vụ độc lập; DF-UR-002 |
| DF-FR-004 | Giữ raw và original locator; ACT-07; P0; DF | Raw preparation: Lưu immutable bytes trước lexical parse; CSV giữ ordinal/start line/header/text; JSON giữ pointer/index/value | Truy xuất minh chứng; DF-UR-002 |
| DF-FR-005 | Kiểm schema và lexical envelope; ACT-07; P0; NIFI_DF | Raw response vào record flow: Chỉ response đúng contract vào reader; không xử lý original hai lần; malformed file quarantine | Không silent drop; DF-UR-002 |
| DF-FR-006 | Kiểm dữ liệu nghiệp vụ; ACT-07; P0; DF | Ingest chunk: Validate required/type/date/week/work key, lưu mọi row/field error và terminal classification | Phát hiện lỗi có thể sửa; DF-UR-003 |
| DF-FR-007 | Identity và ownership nguồn; ACT-07; P0; DF_GATEWAY | Ingest hoặc đọc/confirm: Chỉ alias đã map tới đúng SV/case/term; unknown/sai SV INVALID; không tự claim theo tên | Ngăn ghép nhầm; DF-UR-003 |
| DF-FR-008 | Chống trùng occurrence/source version; ACT-07; P0; DF | Record/file được gửi lại: Cùng external ID/revision/payload dùng lại source version/result; vẫn lưu occurrence và locator | Không đếm đôi minh chứng; DF-UR-003 |
| DF-FR-009 | Liên kết work và evidence; ACT-01; P0; DF | So sánh hoặc đề xuất link: Exact key trong scope hoặc manual link có lý do; không fuzzy title; lưu link history khi confirm | Một work có nhiều minh chứng; DF-UR-003 |
| DF-FR-010 | Giải quyết conflict; ACT-01; P0; DF | Hai nguồn khác status/content: Giữ raw hai phía, yêu cầu selected value/reason; unresolved blocking ngăn confirm | Không suy hoàn thành từ evidence; DF-UR-003 |
| DF-FR-011 | Exclude và khôi phục quyết định; ACT-01; P0; DF | Chọn loại/khôi phục: Loại evidence/work có reason; RESTORE tạo decision version mới và revalidate, không auto-loop | SV kiểm soát nội dung báo cáo; DF-UR-003 |
| DF-FR-012 | Coverage và tổng hợp tuần; ACT-01; P0; DF | Mở preview hoặc nguồn đổi: Đếm theo run terminal/source versions/work/selection; tách flags, duplicates, invalid; công khai thiếu nguồn | Không báo cáo đủ nguồn giả; DF-UR-003 |
| DF-FR-013 | Preview confirmation plan; ACT-01; P0; DF | Bấm Xem trước: Validate proposal link/resolve/selection, tính projection; PREVIEW không lưu business decision/snapshot | Xem kết quả trước xác nhận; DF-UR-004 |
| DF-FR-014 | Xác nhận snapshot bất biến; ACT-01; P0; DF | Bấm Xác nhận: CONFIRM atomic: guard/version checks → decisions/links → frozen snapshot; cùng key trả cùng snapshot | Đóng băng bằng chứng đã chọn; DF-UR-004 |
| DF-FR-015 | Chặn snapshot stale/concurrent; ACT-01; P0; DF | Version/authority đổi khi confirm: CAS candidate/mapping/link/rule/coverage/source versions; stale trả 409 và giữ proposal UI | Không xác nhận dữ liệu cũ; DF-UR-004 |
| DF-FR-016 | Lưu và tìm lại handoff command; ACT-01; P0; DF_GATEWAY | Bấm Chuyển bản nháp/mở lại trang: COMMAND_REQUESTED durable tại DF trước UTB write; preview trả command binding để dùng lại key sau đóng tab | Khôi phục không dựa localStorage; DF-UR-005 |
| DF-FR-017 | Chuyển DRAFT qua writer UTB; ACT-01; P0; UTB_DF | Handoff đã có durable command: HTTP lấy snapshot kết thúc trước TX; fresh guard → outer ledger + canonical command → commit; receipt ngoài TX | Tích hợp API hai chiều thật; DF-UR-005 |
| DF-FR-018 | Bảo vệ report hiện hữu; ACT-01; P0; UTB_DF | Case/week đã có report: Không PATCH manual edits/SUBMITTED/REVIEWED; update chỉ DRAFT đã bind, projection còn khớp và explicit CAS | Không ghi đè công sức SV; DF-UR-005 |
| DF-FR-019 | Receipt và lost ACK; ACT-01; P0; UTB_DF | Timeout/pending/mở lại: Reconcile same command hiện hành; trong TTL lấy lại receipt; sau TTL read-only, thiếu proof UNVERIFIED; không key mới | Không tạo report trùng; DF-UR-005 |
| DF-FR-020 | SV nộp tại UTB; ACT-01; P0; EXISTING_UTB | SV mở report native: Reuse owner DRAFT → SUBMITTED với expectedVersion và file policy; DF không submit | Giữ quyền nộp chính thức; DF-UR-005 |
| DF-FR-021 | Mentor nhận xét tại UTB; ACT-02; P0; EXISTING_UTB | Mở SUBMITTED: Reuse current assignment; SUBMITTED → REVIEWED; không review DRAFT hoặc gọi là APPROVED | Giữ nghiệp vụ nhận xét; DF-UR-005 |
| DF-FR-022 | Revision mới tại UTB; ACT-01; P0; EXISTING_UTB | SV cần bổ sung: Reuse native revision từ state hợp lệ, giữ history; không tự gửi snapshot cũ | Không ghi đè lịch sử; DF-UR-005 |
| DF-FR-023 | Refresh feedback có scope; ACT-01; P0; UTB_DF | Mở trang/bấm Cập nhật phản hồi: Đọc report/review đúng revision bằng current quyền, gửi observation DF ngoài TX; không sync nền khi đóng trang | Nhận phản hồi đúng quyền; DF-UR-006 |
| DF-FR-024 | So projection và giữ revision history; ACT-01; P0; DF_GATEWAY | Có report observation: So selected fields, loại metadata; lưu delivered/current/submitted/review riêng; không lùi current hoặc gán review cũ sang mới | Biết nội dung thực sự được nhận xét; DF-UR-006 |
| DF-FR-025 | Bounded retry và receipts; ACT-07; P0; NIFI_DF | Network/5xx phù hợp: Tối đa 3 attempts tổng, backoff, same key; không retry payload/permission/stale; không advance run thiếu receipt | Khôi phục lỗi tạm thời; DF-UR-007 |
| DF-FR-026 | Error routing và quarantine; ACT-06; P0; NIFI_DF | Lỗi terminal/exhausted: Giữ raw/error/correlation, run PARTIAL/FAILED rõ; không drop, không fake COMPLETE | Lỗi có thể truy vết; DF-UR-007 |
| DF-FR-027 | Audit và nguồn gốc; ACT-01; P0; DF | Xem chi tiết/lịch sử: Mọi effect có actor/scope/time/reason/versions; UI chỉ xem dữ liệu được cấp, operator raw cần quyền riêng | Kiểm tra lại quyết định; DF-UR-007 |
| DF-FR-028 | NiFi queue/provenance/back pressure; ACT-06; P0; NIFI | Demo vận hành cách ly: Hai process groups thật, queue/delivery receipts có correlation, 5×200 records/50 chunks; đo pause/drain | Chứng minh giá trị NiFi; DF-UR-007 |
| DF-FR-029 | UI giữ input khi lỗi; ACT-01; P0; UI | Validation/stale/timeout: Một trang desktop 3 areas; không full reload, giữ proposal trong phiên; logout xóa dữ liệu nhạy cảm; chỉ nút có handler | Sử dụng được với người không kỹ thuật; DF-UR-008 |
| DF-FR-030 | Giới hạn đầu vào và file generation; ACT-07; P0; NIFI_DF | Phát hiện file: Tối đa 200 records/file, 2 MiB raw, 20 records/chunk; file immutable generation, quá giới hạn lỗi rõ | Giữ demo bounded; DF-UR-002 |
| DF-FR-031 | Business replay đầy đủ; ACT-06; DEFERRED; DEFERRED | Yêu cầu replay chủ động: DEFERRED: run grant/operator UI/parented replay; không tính acceptance P0 | Nâng cấp vận hành; DF-UR-007 |
| DF-FR-032 | Live connectors và xuất mở rộng; ACT-01; DEFERRED; DEFERRED | Có grant/time sau core: DEFERRED: GitHub/XLSX/Jira/Word; không implementation chi tiết ở G0.4B | Mở rộng sau MVP; DF-UR-008 |

| Requirement reference | API | UI | Business rules | Use cases | Acceptance test IDs |
|---|---|---|---|---|---|
| DF-FR-001 | DF-API-001, DF-API-005 | DF-UI-001 | DF-BR-001, DF-BR-002, DF-BR-003 | DF-UC-001 | DF-TC-038, DF-TC-039, DF-TC-040 |
| DF-FR-002 | DF-API-009, DF-API-010 | DF-UI-001, DF-UI-003 | DF-BR-004, DF-BR-005 | DF-UC-002 | DF-TC-041, DF-TC-042, DF-TC-043 |
| DF-FR-003 | DF-API-009, DF-API-010 | DF-UI-001, DF-UI-003 | DF-BR-004, DF-BR-005 | DF-UC-003 | DF-TC-044, DF-TC-045 |
| DF-FR-004 | DF-API-009, DF-API-010 | DF-UI-001, DF-UI-003 | DF-BR-006 | DF-UC-004, DF-UC-020 | DF-TC-043, DF-TC-045, DF-TC-046 |
| DF-FR-005 | DF-API-009, DF-API-010 | DF-UI-001, DF-UI-003 | DF-BR-004, DF-BR-005, DF-BR-006 | DF-UC-004, DF-UC-005 | DF-TC-041, DF-TC-044, DF-TC-047 |
| DF-FR-006 | DF-API-010 | DF-UI-001, DF-UI-003 | DF-BR-007, DF-BR-008, DF-BR-009 | DF-UC-004, DF-UC-005 | DF-TC-048, DF-TC-049 |
| DF-FR-007 | DF-API-001, DF-API-002, DF-API-005, DF-API-007, DF-API-009, DF-API-010 | DF-UI-001, DF-UI-003 | DF-BR-001, DF-BR-010 | DF-UC-001, DF-UC-004 | DF-TC-039, DF-TC-050, DF-TC-051 |
| DF-FR-008 | DF-API-009, DF-API-010 | DF-UI-001, DF-UI-003 | DF-BR-011 | DF-UC-006 | DF-TC-018, DF-TC-026, DF-TC-049 |
| DF-FR-009 | DF-API-001, DF-API-002, DF-API-005, DF-API-007 | DF-UI-002, DF-UI-003, DF-UI-004 | DF-BR-012, DF-BR-013 | DF-UC-007 | DF-TC-052, DF-TC-053 |
| DF-FR-010 | DF-API-002, DF-API-007 | DF-UI-002, DF-UI-003, DF-UI-004 | DF-BR-014, DF-BR-015 | DF-UC-008 | DF-TC-054, DF-TC-055 |
| DF-FR-011 | DF-API-002, DF-API-007 | DF-UI-002, DF-UI-003, DF-UI-004 | DF-BR-016 | DF-UC-009 | DF-TC-056, DF-TC-057 |
| DF-FR-012 | DF-API-001, DF-API-005 | DF-UI-001 | DF-BR-009, DF-BR-017 | DF-UC-010 | DF-TC-049, DF-TC-058 |
| DF-FR-013 | DF-API-002, DF-API-007 | DF-UI-005 | DF-BR-013, DF-BR-015, DF-BR-018 | DF-UC-011 | DF-TC-054, DF-TC-059 |
| DF-FR-014 | DF-API-002, DF-API-007 | DF-UI-006 | DF-BR-018, DF-BR-019 | DF-UC-011 | DF-TC-059, DF-TC-060 |
| DF-FR-015 | DF-API-002, DF-API-007 | DF-UI-006 | DF-BR-018, DF-BR-020 | DF-UC-011 | DF-TC-015, DF-TC-060 |
| DF-FR-016 | DF-API-001, DF-API-003, DF-API-005, DF-API-006, DF-API-008 | DF-UI-006 | DF-BR-021 | DF-UC-012, DF-UC-019 | DF-TC-019, DF-TC-034, DF-TC-061 |
| DF-FR-017 | DF-API-003, DF-API-006, DF-API-008 | DF-UI-006 | DF-BR-001, DF-BR-019, DF-BR-021, DF-BR-022 | DF-UC-012 | DF-TC-034, DF-TC-062, DF-TC-063 |
| DF-FR-018 | DF-API-003, DF-API-004, DF-API-006, DF-API-008 | DF-UI-006 | DF-BR-022, DF-BR-023 | DF-UC-012, DF-UC-016 | DF-TC-004, DF-TC-005, DF-TC-014, DF-TC-064 |
| DF-FR-019 | DF-API-001, DF-API-003, DF-API-004, DF-API-005, DF-API-008 | DF-UI-006 | DF-BR-021, DF-BR-024 | DF-UC-019 | DF-TC-034, DF-TC-036, DF-TC-037, DF-TC-061, DF-TC-065 |
| DF-FR-020 | Native UTB theo use case | DF-UI-007 | DF-BR-022 | DF-UC-013 | DF-TC-001, DF-TC-002, DF-TC-004 |
| DF-FR-021 | Native UTB theo use case | DF-UI-007 | DF-BR-022 | DF-UC-014 | DF-TC-001, DF-TC-003, DF-TC-007 |
| DF-FR-022 | Native UTB theo use case | DF-UI-007 | DF-BR-022, DF-BR-023 | DF-UC-017 | DF-TC-005, DF-TC-006, DF-TC-012 |
| DF-FR-023 | DF-API-004, DF-API-008 | DF-UI-007 | DF-BR-001, DF-BR-023 | DF-UC-015 | DF-TC-007, DF-TC-011, DF-TC-013, DF-TC-016, DF-TC-066 |
| DF-FR-024 | DF-API-001, DF-API-004, DF-API-005, DF-API-008 | DF-UI-007 | DF-BR-019, DF-BR-023, DF-BR-025 | DF-UC-015, DF-UC-016 | DF-TC-008, DF-TC-009, DF-TC-010, DF-TC-011, DF-TC-012, DF-TC-013, DF-TC-017 |
| DF-FR-025 | DF-API-009, DF-API-010 | DF-UI-001, DF-UI-003 | DF-BR-024 | DF-UC-018, DF-UC-019 | DF-TC-018, DF-TC-019, DF-TC-020, DF-TC-021, DF-TC-022, DF-TC-023, DF-TC-024, DF-TC-025, DF-TC-026, DF-TC-031, DF-TC-032, DF-TC-033 |
| DF-FR-026 | DF-API-001, DF-API-005, DF-API-009, DF-API-010 | DF-UI-001, DF-UI-003 | DF-BR-006, DF-BR-024 | DF-UC-005, DF-UC-018 | DF-TC-025, DF-TC-029, DF-TC-031, DF-TC-067 |
| DF-FR-027 | DF-API-001, DF-API-005 | DF-UI-003 | DF-BR-026 | DF-UC-020 | DF-TC-046, DF-TC-052, DF-TC-056, DF-TC-068 |
| DF-FR-028 | DF-API-009, DF-API-010 | DF-UI-001, DF-UI-003 | DF-BR-024, DF-BR-026 | DF-UC-018, DF-UC-020 | DF-TC-069, DF-TC-070 |
| DF-FR-029 | DF-API-001, DF-API-002, DF-API-003, DF-API-004 | DF-UI-008 | DF-BR-020, DF-BR-027 | DF-UC-001, DF-UC-011, DF-UC-012 | DF-TC-015, DF-TC-059, DF-TC-071, DF-TC-072 |
| DF-FR-030 | DF-API-009, DF-API-010 | DF-UI-001, DF-UI-003 | DF-BR-004, DF-BR-005 | DF-UC-002, DF-UC-003 | DF-TC-042, DF-TC-073 |
| DF-FR-031 | N/A — deferred, chưa có API P0 | N/A — deferred | DF-BR-024 | DF-UC-018 | DF-TC-027, DF-TC-028, DF-TC-030, DF-TC-035 |
| DF-FR-032 | N/A — deferred, chưa có API P0 | N/A — deferred | N/A — extension chưa đặc tả | N/A — extension | DF-TC-074 |

Các mã trong bảng mapping là tham chiếu, không định nghĩa lại. FR native 020–022 là IMPLEMENTED_EXISTING_UTBRIDORA theo R1, vẫn cần regression/runtime acceptance trong môi trường demo. FR-031/032 không thuộc acceptance P0.

## 5. Non-functional requirements

Mọi threshold là **DESIGN_TARGET_NOT_BENCHMARKED**. Test environment chung: isolated local demo, synthetic data, một user, ghi CPU/RAM/disk/JRE/browser/NiFi version; không chạy trên worktree AI hoặc production. Evidence gồm measurements/logs đã ẩn dữ liệu nhạy cảm và kết quả đúng/sai, không chỉ ảnh minh họa.

| NFR ID | Attribute | Proposed threshold / acceptance | Measurement method | Expected evidence / test |
|---|---|---|---|---|
| DF-NFR-001 | Performance | Preview 200 records p95 ≤ 2 giây; ingest 20 records p95 ≤ 3 giây | Đo ≥ 20 requests warm, một SV, không tính startup; ghi hardware/versions và latency distribution | Measurement record + DF-TC-075; NOT_RUN |
| DF-NFR-002 | Reliability | 3 attempts tổng; transient fault được phục hồi hoặc terminal ERROR rõ | Fault network/503/lost ACK; đối chiếu attempts, receipts, không report đôi | Measurement record + DF-TC-076; NOT_RUN |
| DF-NFR-003 | Data integrity | 0 lost/duplicate effects, counters khớp ground truth, snapshot/history bất biến | Race/rollback/retry trên DB cách ly, so rows và manifests | Measurement record + DF-TC-077; NOT_RUN |
| DF-NFR-004 | Security | 100% case/role/service-scope negative cases trong bộ test bị deny trước effect | Dùng synthetic accounts, session/CSRF/revoke race; kiểm 0 unauthorized writes | Measurement record + DF-TC-078; NOT_RUN |
| DF-NFR-005 | Privacy | 0 token/cookie/password/raw nhạy cảm trong app log/provenance attributes; raw read có quyền | Canary synthetic markers, log/attribute inspection, không credential thật | Measurement record + DF-TC-079; NOT_RUN |
| DF-NFR-006 | Auditability | Mỗi business effect có 1 effect audit cùng transaction; retry attempts phân biệt | Join effect/receipt/audit theo correlation và event key, kiểm completeness | Measurement record + DF-TC-080; NOT_RUN |
| DF-NFR-007 | Maintainability | Không sửa AI classes/canonical DTO/lifecycle; module boundaries được review | Source change review và contract regression, không coi số dòng code là chất lượng | Measurement record + DF-TC-081; NOT_RUN |
| DF-NFR-008 | Recoverability | Đóng tab sau commit vẫn tìm được command từ DF; TTL expiry không tạo effect mới | Restart/reopen trong TTL và sau TTL, read-only recovery/UNVERIFIED | Measurement record + DF-TC-082; NOT_RUN |
| DF-NFR-009 | Resources | Không OOM; combined isolated demo ≤ 80% RAM máy, disk free ≥ 10 GiB và queue không mất | Đo CPU/RAM/disk trong ≥ 20 phút ở Gate A/QA; phần mềm song song được ghi nhận, không tắt phiên khác | Measurement record + DF-TC-083; NOT_RUN |
| DF-NFR-010 | Usability | Không mất proposal khi 400/409/503; 100% nút P0 có đường xử lý và feedback | Walkthrough task-based, xác nhận preserved input và thông báo tiếng Việt | Measurement record + DF-TC-084; NOT_RUN |
| DF-NFR-011 | Desktop compatibility | Hoàn thành luồng ở viewport 1366×768 và 1920×1080 trên Chromium/Firefox desktop có sẵn | Browser tests sau triển khai, bảng scroll nội bộ, không thiết kế mobile | Measurement record + DF-TC-085; NOT_RUN |
| DF-NFR-012 | Accessibility | Keyboard hoàn thành confirm flow, focus trap/return của drawer, labels/errors đọc được, contrast text theo WCAG AA 4.5:1 | Kiểm keyboard/accessible names và đo contrast token thực tế, không tự tuyên bố certification | Measurement record + DF-TC-086; NOT_RUN |
| DF-NFR-013 | Observability | Có queue/run/receipt/error/lastSync counters và correlation cho cả đường lỗi | Đối chiếu UI/counters/audit/provenance với ground truth, không thêm monitoring stack | Measurement record + DF-TC-087; NOT_RUN |
| DF-NFR-014 | Offline readiness | Luồng P0 chạy trên isolated local stack khi ngắt Internet sau chuẩn bị dependencies | CSV/JSON synthetic, NiFi/HTTP UTB↔DF thật; không thay acceptance bằng mocks | Measurement record + DF-TC-088; NOT_RUN |

## 6. External interfaces, errors và acceptance

Nguồn chuẩn [API](07_REST_API_CONTRACTS.md), [Database](08_DATABASE_ERD_AND_DATA_DICTIONARY.md), [NiFi](09_NIFI_PIPELINE_SPECIFICATION.md), [Rules/dataset](10_DATA_QUALITY_AND_RECONCILIATION.md), [Report](11_REPORT_SNAPSHOT_AND_SYNCHRONIZATION.md), [UI](12_DESKTOP_UI_UX_SPECIFICATION.md), [Recovery](13_ERROR_HANDLING_AUDIT_AND_RECOVERY.md). Không định nghĩa lại contract độc lập ở SRS.

MVP chỉ được nghiệm thu khi [16 acceptance conditions](14_TEST_SPECIFICATION_AND_ACCEPTANCE.md) có runtime evidence: NiFi thật, HTTP hai hệ thống thật, dữ liệu đúng, quyền đúng, không duplicate/overwrite và feedback đúng revision. Mocks/export/ảnh không thay thế acceptance. [RTM](15_REQUIREMENTS_TRACEABILITY_MATRIX.md) liên kết từ objective đến evidence kỳ vọng.

## 7. G0.4B-R1 — Requirement clarifications

Không tạo FR/NFR mới hoặc đổi priority32FR/14NFR. DF-FR-002–006/008/030: một full-week file/source/generation, reject>200/2MiB, guard010whole array trước split20, nativeJSON authority ởDF; không chiafileparts. DF-FR-009/011/014/015: EVIDENCE target=resultId, snapshot decision history/ROOT-CAS là selection authority kể cảUNMATCHED; projection-v1 khôngexcludedcontent. DF-FR-016–019/023/024/029: command recovery proof/TTL/budget, Refresh DTO phântrục/pagination, stablefailurekeys. DF-FR-025/026/028: client-specific retry, noauto409/429, no3×3. DF-FR-027 audit/lineage làDATA_DEPENDENCY từpipeline; khôngNiFiowner của confirmation/report. Canonical direct mappings ở [RTM](15_REQUIREMENTS_TRACEABILITY_MATRIX.md). DF-NFR-003/004/005/008/010 và tests bổ sung negative assertions cho integrity/privacy/recovery. Tất cả vẫn SPECIFIED/NOT_RUN.

R2 làm rõ DF-FR-005/025/028: metadata gate017 và named ACK routes, cleaner018 trước mỗi attempt; DF-API-010 phân mode read-only MANIFEST_CHECK và atomic-write CHUNK. COMPLETE0 eligibility dựa009business proof, không flag guard-success chưa lưu. Phạm vi32FR/14NFR không đổi; các connector/export trong tài liệu17 là proposal, không P0 mới.

## G0.4C — Approved corrections and planning baseline

F01–F04 hiệu chỉ nh acceptance của DF-FR-005/008/012/025/026/028/030 và NFR002/003/013; không tạo “runtime implemented”. F01 ACK limit4096UTF8bytes/capture4097+strictASCII/media guard;F02authorize/binding/receipt-firstreplaytrướcnew-stateeligibility; F03transportUNKNOWN không suyDBFAILED; F04current18 instances=2ListFile+16downstream.

DF-FR-032 hiện có bốn subrequirements C-P1-REQ-001–004 APPROVED_PRODUCT_DIRECTION_P1 ở [P1 plan](../03-implementation-plan/07_EXPANSION_B_INTEGRATION_PLAN.md). Chỉ GitHubread-only/JiraCSV/XLSXnative/DOCX được nâng productstatus;JiraREST/XLSXexport/AI/VPS/businessreplay vẫn DEFERRED. Olddeferredtestmappingcho umbrella không là mandatoryruntimeproof của bốnP1; P1testmappings mới được nêu riêng. [Current corrections](../03-implementation-plan/01_G04B_FINAL_CORRECTIONS.md) có precedence với đoạn cũ xungđột.
