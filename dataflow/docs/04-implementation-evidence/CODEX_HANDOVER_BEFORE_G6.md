# Prompt bàn giao Codex — UTB DataFlow — trước G2C-PRE01 và G6

Bạn đang tiếp nhận UTB DataFlow từ một tài khoản Codex khác **trên cùng máy Windows**. Hãy đọc prompt này, khôi phục ngữ cảnh từ workspace, kiểm tra chỉ đọc và báo cáo mức độ sẵn sàng bằng tiếng Việt. Dùng **một Codex duy nhất**, không subagent, không giao việc sang phiên khác.

**Nhiệm vụ hiện tại chỉ là tiếp nhận. Dừng sau báo cáo readiness và chờ chủ dự án gửi prompt triển khai G6 riêng.** Chưa chạy PRE01, chưa sửa source/config, build/test, start/stop/restart/exec Docker, mở DB/NiFi/relay, gọi endpoint hoặc dữ liệu thật. Không commit/push/merge/deploy. Các quyền G6 được mô tả dưới đây là ngữ cảnh cho prompt triển khai tiếp theo, không phải lệnh thực thi trong bước bàn giao này. Không thực hiện câu “bắt đầu ngay” trích từ prompt triển khai G6 khi chỉ nhận prompt bàn giao này.

Ngày chốt nội dung: **31/12/2026, UTC+7**. Nguồn: hồ sơ local và chỉ thị người dùng trong cuộc trao đổi bàn giao. Source pins, hash manifest và Git đã được kiểm tra lại khi soạn. Docker, DB, RAM hiện tại và remote GitHub không được thăm dò trong lần soạn này; số liệu runtime dưới đây là **last verified**, không phải phép đo mới.

## 1. Workspace, Git và quy tắc đọc

```text
ROOT = D:\HKDN-TTTV-UTH\UTBridora_SourceCode\utbridora-dataflow
BRANCH = feature/utb-dataflow
HEAD = ae58d532959a95e89ec35d314553cec0256944ed
PARENT = 472257eff07edcb3ea4bb2091a5106396665ad78
OLDER_DESIGN_BASELINE = e5b2cc25ab62a050882fee15291412c9a5ab6f0f
REMOTE = origin
REMOTE_URL = https://github.com/NguyenThanhTiep/utbridora.git
```

- Commit `ae58d53`: `feat(dataflow): add G5 confirmation and preserve G3 runtime checkpoint`; đã push và đối chiếu remote/local lúc `2026-12-31T10:24:55.094Z`. Gồm 69 file: 59 Java và 10 tài liệu; không thay byte source khi publication. Không thực hiện network check mới để giả định remote vẫn như vậy.
- Git sạch ngay trước khi tạo file bàn giao này. Sau khi tạo, **chỉ file `dataflow/docs/04-implementation-evidence/CODEX_HANDOVER_BEFORE_G6.md` mới, untracked/chưa commit** là thay đổi dự kiến. Không còn thay đổi source chưa commit ở thời điểm chốt; tài khoản mới phải kiểm lại thực tế, giữ mọi thay đổi xuất hiện thêm.
- [Receipt publication](../../runtime/target/git-publish-20261231T102202113Z-5c25f362/publication-final.json) ghi old/new HEAD và xác minh 69 file. Không sửa receipt hoặc checkpoint cũ để đổi HEAD theo commit mới.
- `dataflow/runtime/target/` bị Git ignore. Checkpoint, runner, fixture, volume và phần lớn proof chi tiết **vẫn ở local**, không được đẩy lên GitHub. Clone repository khác sẽ không tự có chúng; chuyển tài khoản Codex trên cùng máy phải dùng lại đúng workspace này, không tạo clone/worktree mới.
- Git dir riêng của worktree thực tế nằm tại `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-t1-full-foundation/.git/worktrees/utbridora-dataflow`. Đây là metadata do Git worktree quản lý, **không trao quyền vào checkout AI**. Chỉ gọi Git từ ROOT; không thao tác index/HEAD/branch của AI hoặc sửa metadata thủ công.
- Đọc AGENTS áp dụng nếu tồn tại tại ROOT/các thư mục cha được phép. Tại lúc soạn không có `ROOT/AGENTS.md`; có hướng dẫn kế thừa tại `D:/HKDN-TTTV-UTH/AGENTS.md`. Đọc phần áp dụng, không phát lại chỉ thị lịch sử của các dự án khác. Chỉ thị người dùng hiện hành có ưu tiên cao hơn.
- Kiểm realpath/junction/reparse, root, branch, HEAD, Git dir/index của chính worktree, staged/unstaged/untracked bằng `git --no-optional-locks`. Không checkout/reset/clean/stash/add/commit/fetch/push, đổi config/ownership/safe.directory hoặc quét mọi worktree.
- HEAD trong checkpoint G3/G4/G5 có thể là `472257e` hoặc `e5b2cc2`, còn HEAD hiện tại là `ae58d53`. Đây là lineage publication hợp lệ, không phải lý do reset. So lineage và SHA-256 nội dung trước khi kết luận proof mất hiệu lực.

Mọi đường dẫn `dataflow/...`, `src/...`, `web-demo/...` trong prompt đều tính từ ROOT. Không cần dán lại các tài liệu vào chat. Link mở được trong workspace; nhãn/đường dẫn dạng code vẫn dùng được khi sao chép prompt.

## 2. Dự án và ownership nghiệp vụ

Đề tài: tự động thu thập, chuẩn hóa, đối soát và tổng hợp dữ liệu công việc thực tập đa nguồn bằng Apache NiFi, tích hợp UTBridora. Luồng core: nhật ký CSV + task JSON → immutable raw → manifest/CHUNK → validation/identity/dedup/exact linking/coverage → PREVIEW quyết định → CONFIRM snapshot bất biến → handoff DRAFT cho UTBridora → sinh viên nộp/revision và Mentor nhận xét trong native workflow → DataFlow quan sát đúng nội dung/phiên bản.

Giữ **ARCH-B2 + AUTH-D**:

| Thành phần | Trách nhiệm |
|---|---|
| Browser/UTBridora gateway | Same-origin session, CSRF cho POST; actor/case/term/school/enterprise lấy từ current authority trên server. Không tin header/browser tự khai quyền. |
| UTBridora | Account/session/assignment, báo cáo chính thức, canonical writer, operation ledger, DRAFT/submit/review/revision và quyền native. |
| DataFlow Spring Boot độc lập | DB riêng, nguồn minh chứng/raw, validation/quality/reconciliation, decisions, snapshot, durable handoff command và synchronization observations/mirror. Không truy cập trực tiếp DB UTBridora. |
| NiFi PG-01/PG-02 | Discovery/fetch, metadata/native/ordinal, split/route/ACK guard/bounded retry, queues và FlowFile provenance. Không nhận cookie sinh viên, không gọi native writer hoặc ghi trực tiếp DB UTBridora. **G3/NiFi đang đóng băng.** |

Backend DataFlow: Java 21, Spring Boot 4.1.2, Maven riêng tại `dataflow/backend/`; migrations V1–V3, 11 bảng logical đã duyệt. Native UTBridora có Maven/source tại ROOT; UI desktop dùng module trong `web-demo/`. Không tạo app đăng nhập/report workflow khác hoặc AI riêng. Phân biệt FlowFile provenance với traceability nghiệp vụ từng record/batch/source.

Giữ DF-DEC-001–012, G4A-DEC và G4-DEC theo đúng namespace:

- Native sở hữu official report; DF chỉ handoff DRAFT. Chỉ sinh viên sở hữu submit/revision và Mentor đang được phân công review theo chức năng native.
- Snapshot chỉ xuất các mục đã chọn, projection deterministic; không đưa dữ liệu bị loại, raw hoặc lý do nội bộ sang report. Chỉ refresh/open-page sync, không tự đồng bộ nền lúc đóng trang.
- 10 operation DataFlow/3 family và 11 bảng DF; không tự thêm operation thứ 11 hoặc bảng native cho G6.
- Opaque `credential_ref` ánh xạ tường minh `(clientId, credentialId)`, kiểm client/credential/ROOT/connection hiện hành mỗi request/replay; khác với source identity alias → subject. Credential hợp lệ không tự chứng minh chủ sở hữu dữ liệu.
- Orphan cleanup chỉ orphan ≥7 ngày, có locks/lease/reference checks; giữ raw còn cần replay. Không suy TTL run/raw từ TTL receipt.
- G3A-FIX03-DEC-001: PREPARE/CHUNK hết hạn logic sau đúng 14 × 24 giờ UTC từ `committed_at` bất biến; `now >= expiresAt` trả HTTP 409, `DF_MISSING_CONTENT`, reason `RECEIPT_EXPIRED`, không trả cached success hoặc tạo effect mới. MANIFEST_CHECK chỉ đọc, không áp dụng receipt TTL này. Không đổi giờ máy hoặc sửa row để tạo trạng thái expired.
- EXPANSION-B là hướng P1 đã duyệt: GitHub REST read-only, Jira CSV, XLSX native, DOCX. Không đồng nhất với “Option B” capacity DF-DEC-009. Technical contract/grant/schema vẫn theo gate riêng; AI riêng/Jira REST/VPS không tự được duyệt.

Các quyết định G4 cần giữ khi tạo fixture và adapter G6; nguồn chi tiết là báo cáo G4A và hướng dẫn authority/provisioning G4 trong mục 4:

| ID được ghi trong hồ sơ | Nội dung đã duyệt |
|---|---|
| G4A-DEC-001 | Nguồn A dùng workDate; B dùng updatedAt native hợp lệ làm activity instant, tuần nửa mở theo Việt Nam. updatedAt không tự chứng minh hoàn thành công việc. |
| G4A-DEC-002 | Độ dài chuỗi nghiệp vụ A/B tính bằng Unicode code point; không thay giới hạn byte hoặc số record. |
| G4A-DEC-003 | Lookup thành công nhưng không có mapping/proof thì UNKNOWN; lỗi/không xác minh được trả 503. Chỉ trusted proof về sai chủ thể mới cho WRONG_SUBJECT. |
| G4-DEC-004 | Source ownership dùng authority có chữ ký, ràng buộc đúng ROOT/connection/source/project/subject/scope/version/thời hạn; giữ high-water chống rollback và yêu cầu mapping ACTIVE để MATCH. |
| G4-DEC-005 | Current native authority được lấy qua boundary tái sử dụng policy thực; grant có giới hạn và kiểm quyền hiện hành. Không giữ transaction native xuyên I/O hoặc truy cập chéo DB. |
| G4-DEC-006 | Catalog/workRef được provision qua operator có quyền khi chưa có native contract phù hợp; signed catalog/project độc lập, dry-run mặc định, CAS/locks/audit. Không seed kết quả mong đợi để thay proof. |

Hồ sơ G4 có chỗ gọi gộp “G4-DEC-001–006”; giữ nguyên lịch sử đó, không tự đổi mã G4A thành G4 hoặc ghi đè DF-DEC cùng số. DF-DEC-010 duyệt EXPANSION-B; DF-DEC-011 duyệt hiệu chỉnh trực tiếp F01–F05 tại G0.4C; DF-DEC-012 giữ target 100 giờ và công khai backlog/EAC. Các lựa chọn triển khai không tự trở thành quyền truy cập dữ liệu vận hành.

## 3. Bộ quyết định C01–C06 mới — nguồn USER_CONFIRMED ngày 31/12/2026

Nguồn là prompt người dùng **“UTB DataFlow • G6 • Tích hợp báo cáo tuần hai chiều với UTBridora”**, được cung cấp khi làm rõ bàn giao. Không nhầm bộ này với C01–C03 hiệu chỉnh roadmap G0.4C/G1A. Trong prompt bàn giao, C02 xác định bước tiếp theo; chỉ thực thi sau khi nhận prompt triển khai G6 riêng.

| ID | Quyết định áp dụng |
|---|---|
| C01 | Đóng băng G3 tại G3-FINAL-R1; không R2, không hoàn tất hộ Gate A. Không sửa runner/flow, start/resume/exec/API/DB/mount các container G3. |
| C02 | Giai đoạn tiếp theo là G2C-PRE01 còn mở rồi G6-T001–T007. Không mở lại G2 hoặc yêu cầu G3 phải đạt 10/10 trước khi bắt đầu G6. |
| C03 | Ưu tiên mã chức năng, nghiệp vụ và tích hợp thật; có một vertical slice sớm rồi hoàn thiện nhánh còn lại. |
| C04 | Khi thiếu thời gian/tài nguyên, cho phép hoãn tải lớn/test chuyên sâu chưa ảnh hưởng luồng chính; ghi từng ca thiếu, nguy cơ, proof và điều kiện chạy lại. Giữ trách nhiệm P0 và trạng thái PARTIAL/NOT_RUN tương ứng. |
| C05 | Bàn giao để nối G7/chuẩn bị bảo vệ, chỉ chuẩn bị demo G6; dừng tại G6, không triển khai G7–G10. |
| C06 | Giữ authentication/authorization, bảo mật, chống trùng, history và data integrity. Không bỏ guard/assertion, sửa expected, đổi lỗi thành SKIP hoặc báo PASS thiếu chứng cứ. |

Với cùng trở ngại kỹ thuật của G6: sau 30 phút đánh giá nguyên nhân và phương án khác; đến 45 phút nếu chưa tiến triển thì lưu checkpoint, chuyển việc độc lập có ích rồi quay lại khi có phương án mới. Không reset đồng hồ bằng đổi attempt, không đợi đủ hạn nếu có nguy cơ dữ liệu. Không tiêu cả phiên để tối ưu công cụ hoặc dựng framework kiểm thử.

## 4. Thứ tự đọc để khôi phục ngữ cảnh

Đọc phần kết luận/cập nhật **mới nhất**, không lấy trạng thái đầu file làm hiện trạng. Các link dưới là đường dẫn đã tồn tại khi soạn.

| Thứ tự | Tài liệu/nguồn | Mục đích |
|---|---|---|
| 1 | [dataflow/docs/04-implementation-evidence/G5/VERIFICATION.md](G5/VERIFICATION.md) | Mục “G5-R1 — Verification cuối”, 5/5 PASS, 764 ca duy nhất, PRE01 pending và giới hạn từng tầng. |
| 2 | [dataflow/docs/04-implementation-evidence/G5/G5_EVIDENCE_DECISIONS_AND_REPORT_SNAPSHOT_REPORT.md](G5/G5_EVIDENCE_DECISIONS_AND_REPORT_SNAPSHOT_REPORT.md) | Luật decisions/CONFIRM/projection, source reuse, defects và proof G5 cuối. |
| 3 | [dataflow/docs/04-implementation-evidence/G4/G4_FINAL_CLOSEOUT.md](G4/G4_FINAL_CLOSEOUT.md) | Nguồn chốt G4 PASS và ngoại lệ 83 dòng; thay kết luận checkpoint resume còn PARTIAL. |
| 4 | [dataflow/docs/04-implementation-evidence/G3/G3_FINAL_R1_COMPLETION_REPORT.md](G3/G3_FINAL_R1_COMPLETION_REPORT.md), [G3_FINAL_R1_VERIFICATION.md](G3/G3_FINAL_R1_VERIFICATION.md) | Trạng thái G3 đóng băng, số liệu cuối, sai sót/giới hạn và bảo toàn. Chỉ đọc, không làm theo lệnh resume lịch sử. |
| 5 | [R1/checkpoint-final.json](../../runtime/target/g3-final-r1-20261231T012658267Z-5c4453ce/checkpoint-final.json), [R1/final-task-ac-review.json](../../runtime/target/g3-final-r1-20261231T012658267Z-5c4453ce/final-task-ac-review.json) | T001–010, dependency, 54 variant; không cần đọc toàn manifest 20 MB. |
| 6 | [dataflow/docs/04-implementation-evidence/G2C/VERIFICATION.md](G2C/VERIFICATION.md), [G2C_LEDGER_RETENTION_AND_REGRESSION_REPORT.md](G2C/G2C_LEDGER_RETENTION_AND_REGRESSION_REPORT.md) | Scoped ledger-read/fence, T006–008 prerequisite PASS và giới hạn. |
| 7 | [dataflow/docs/03-implementation-plan/README.md](../03-implementation-plan/README.md), [00_APPROVED_IMPLEMENTATION_BASELINE.md](../03-implementation-plan/00_APPROVED_IMPLEMENTATION_BASELINE.md), [01_G04B_FINAL_CORRECTIONS.md](../03-implementation-plan/01_G04B_FINAL_CORRECTIONS.md) | Kiến trúc, quyết định, corrections G0.4C; phân biệt planning với runtime. |
| 8 | [dataflow/docs/03-implementation-plan/09_IMPLEMENTATION_BACKLOG_AND_DEPENDENCIES.md](../03-implementation-plan/09_IMPLEMENTATION_BACKLOG_AND_DEPENDENCIES.md) | Nguồn chuẩn task/effort/dependency; đọc đầy đủ mục G2C-PRE01 ở cuối và các dòng G6. |
| 9 | [dataflow/docs/03-implementation-plan/10_PHASE_GATES_AND_CODEX_HANDOFF.md](../03-implementation-plan/10_PHASE_GATES_AND_CODEX_HANDOFF.md), [11_TEST_EXECUTION_AND_ACCEPTANCE_PLAN.md](../03-implementation-plan/11_TEST_EXECUTION_AND_ACCEPTANCE_PLAN.md) | Gate B và ownership từng AC; không nâng Gate A/C/E từ G6. |
| 10 | [dataflow/docs/03-implementation-plan/02_SOURCE_REUSE_AND_CHANGE_IMPACT.md](../03-implementation-plan/02_SOURCE_REUSE_AND_CHANGE_IMPACT.md), [03_TARGET_ARCHITECTURE_AND_ENVIRONMENT.md](../03-implementation-plan/03_TARGET_ARCHITECTURE_AND_ENVIRONMENT.md), [04_BACKEND_DATABASE_AND_API_PLAN.md](../03-implementation-plan/04_BACKEND_DATABASE_AND_API_PLAN.md) | Boundaries, source reuse, durable command/HTTP ngoài TX. Port ở planning chỉ là đề xuất, không dùng thay runtime identity. |
| 11 | [dataflow/docs/02-specification/07_REST_API_CONTRACTS.md](../02-specification/07_REST_API_CONTRACTS.md), [08_DATABASE_ERD_AND_DATA_DICTIONARY.md](../02-specification/08_DATABASE_ERD_AND_DATA_DICTIONARY.md), [11_REPORT_SNAPSHOT_AND_SYNCHRONIZATION.md](../02-specification/11_REPORT_SNAPSHOT_AND_SYNCHRONIZATION.md), [13_ERROR_HANDLING_AUDIT_AND_RECOVERY.md](../02-specification/13_ERROR_HANDLING_AUDIT_AND_RECOVERY.md) | API001–008, DB008/010/011, R06–R09, binding/CAS/recovery và TTL. |
| 12 | [dataflow/docs/02-specification/14_TEST_SPECIFICATION_AND_ACCEPTANCE.md](../02-specification/14_TEST_SPECIFICATION_AND_ACCEPTANCE.md), [15_REQUIREMENTS_TRACEABILITY_MATRIX.md](../02-specification/15_REQUIREMENTS_TRACEABILITY_MATRIX.md) | DF-FR-016–024 và AC/DF-TC cần thiết cho G6. |
| 13 | [dataflow/docs/03-implementation-plan/08_DETAILED_10_DAY_ROADMAP.md](../03-implementation-plan/08_DETAILED_10_DAY_ROADMAP.md), [07_EXPANSION_B_INTEGRATION_PLAN.md](../03-implementation-plan/07_EXPANSION_B_INTEGRATION_PLAN.md), [12_DEMO_AND_DEFENSE_PLAN.md](../03-implementation-plan/12_DEMO_AND_DEFENSE_PLAN.md) | Lịch target, G8 P1 có gate và demo/bảo vệ. |

Đọc bổ sung khi cần: [G1A/VERIFICATION.md](G1A/VERIFICATION.md), [G1B/VERIFICATION.md](G1B/VERIFICATION.md), [G2A/VERIFICATION.md](G2A/VERIFICATION.md), [G2B/VERIFICATION.md](G2B/VERIFICATION.md), [G3A/VERIFICATION.md](G3A/VERIFICATION.md), [G4/G4_AUTHORITY_AND_PROVISIONING_GUIDE.md](G4/G4_AUTHORITY_AND_PROVISIONING_GUIDE.md), [G4/G4_COMPLETION_AND_G5_HANDOFF.md](G4/G4_COMPLETION_AND_G5_HANDOFF.md), [G4A/G4A_VALIDATION_AND_SOURCE_OWNERSHIP_REPORT.md](G4A/G4A_VALIDATION_AND_SOURCE_OWNERSHIP_REPORT.md). Không khảo sát lại Discovery hoặc đọc toàn repository.

**Thứ tự hiệu lực:** chỉ thị người dùng hiện hành/C01–C06 → kết luận phase mới nhất theo đúng owner → corrections G0.4C tại phần xung đột → đặc tả không xung đột. P09 là registry chuẩn, P08 là lịch chuẩn, nhưng cột `NOT_STARTED` trong bản planning lịch sử không xóa các kết quả nghiệm thu sau đó. `historicalStates.G3` trong checkpoint G5 và checkpoint G4 resume cũ là lịch sử; lấy G3-R1 và G4 closeout mới nhất. Không sửa các hồ sơ cũ cho giống trạng thái mới.

## 5. Roadmap G1–G10 và capacity

| Phase | Nội dung và hiện trạng |
|---|---|
| G1 | Foundation/isolation, bootstrap/config, current-scope/DTO và UI shell synthetic; G1A đã PASS, G1B T005/T006 prerequisite PASS. Không đồng nghĩa toàn môi trường hoặc Gate 0 PASS. |
| G2 | Service auth/current scope, DB V1–V3, scoped ledger read/fence, retention; T001–008 PASS trong phạm vi foundation/prerequisite. PRE01 riêng còn PLANNED. |
| G3 | Raw/manifest/atomic CHUNK + NiFi PG-01/02, ACK/retry/discovery/restart. **Đóng băng PARTIAL_RUNTIME_BLOCKED theo C01**, không R2. |
| G4 | Quality/identity/dedup/exact linking/conflict/coverage; T001–006 PASS với ngoại lệ 83 dòng lịch sử được chấp nhận. |
| G5 | PREVIEW decisions → CONFIRM CAS → immutable selected-only snapshot; T001–005 PASS, 764 ca đã chọn. |
| G6 | Two-way native weekly-report integration; PRE01 trước T001, rồi T001–007. **NOT_STARTED**, bước triển khai kế tiếp sau prompt riêng. |
| G7 | Nối desktop UI/UX vào API thật; G7-T001 chờ G6-T006 và G1-T004. Chưa triển khai; Gate C còn cần A/B đầy đủ. |
| G8 | EXPANSION-B. Người dùng dự kiến ưu tiên demo GitHub và Jira với dữ liệu thực của nhóm; chưa triển khai/cấp external grants. |
| G9 | System regression/hardening/concurrency/benchmark/offline/resource; phần sâu hoãn phải ghi NOT_RUN/PARTIAL, không giả PASS. |
| G10 | Demo, tài liệu, diễn tập bảo vệ và signoff; chưa triển khai. |

Baseline lịch sử: 82 task, 100 cạnh dependency, 76 execution task + 6 reserve task. Point estimate: 111 giờ P0 + 41 giờ P1 + 12 giờ reserve = 164 giờ. Target 100 giờ = 88 giờ P0 + 12 giờ reserve; backlog 64 giờ = 23 giờ P0 + 41 giờ P1. Đây không phải actual/timesheet; actual và remaining capacity chưa có số liệu tổng hợp đáng tin. Không tự đổi deadline, cắt scope hoặc cộng lại contingency. F05 còn 0,5 giờ allocation lịch sử chưa giải thích, không tự phân bổ/cộng thêm. G6 gồm 7 task P0 × 2 giờ dự toán; không ép PASS trong 14 giờ.

## 6. Tiến độ và giới hạn nghiệm thu phải giữ

| Nhóm | Kết quả hợp lệ và giới hạn |
|---|---|
| G1A-FIX01 | Maven/Spring context đã được kiểm sau blocker ban đầu; config fail-closed, contract/UI synthetic. G1A PASS; TCP/full runtime không suy từ context test. |
| G1B-FIX02 | NiFi 2.13.0/JRE 21, catalog 294 processor/128 service; đủ 10 type/4 service prerequisite. Đã kiểm 30 ca synthetic HTTP ACK guard; kế thừa 27 producer checks của T006. G1B prerequisite PASS; Gate A đầy đủ có nghiệm thu riêng. |
| G2A/G2B | Auth tách gateway/ingest và current native scope; DB V1–V3/scoped constraints/least privilege thực. Các DF-TC hệ thống/API/browser đầy đủ không tự PASS từ unit/SQL foundation. |
| G2C | T006 scoped read/fence prerequisite PASS; T007 orphan ≥7 ngày/lease/reference/audit PASS trong scope; T008 foundation regression PASS. Chốt 10 ca runtime PASS; giữ Windows symlink SKIP lịch sử. Gate B nghiệp vụ native đầy đủ chưa chạy ở phase này. |
| G3A | T001–004 backend-owner AC PASS: raw/parse/manifest/atomic receipt và fixed14-day expiry. NiFi-specific AC không chuyển sang owner backend để đóng hộ. |
| G3-FINAL-R1 | T001–004 PASS; T005–008/T010 PARTIAL; T009 BLOCKED. Tổng 4 PASS/5 PARTIAL/1 BLOCKED/0 FAIL. Có 23 physical functional producer proof, 11/20 canonical row có proof, 9 row còn thiếu. Không đếm cùng case cho EMPTY/BOUNDARY hoặc ACK_LOSS/F04 thành nhiều lần chạy. |
| G4 closeout | T001–006 PASS; `EXCEPTION_83=ACCEPTED_VERIFIED`. `PRESERVATION_DUAL03=FAIL`, `RESTORED=NO`, Dual04 PASS. Ngoại lệ chỉ gồm 28 session + 55 attributes synthetic đã mất; không cho phép mất thêm dữ liệu ở G6. |
| G5-R1 | T001–005 PASS; 764 ca duy nhất, 0 FAIL/ERROR/SKIP trong tập chọn. Proof là MySQL/session/JPA/authority/dual thật nhưng servlet chạy in-process, **không phải HTTP socket/browser E2E**. Gate B/G6 chưa được chứng minh. |

G4: 474 backend/41 native/22 native-guard/5 publisher/6 dual đã xanh; SQL 30 + 26 kế thừa theo production pin. Không cộng các nhóm trùng nhau thành tổng test mới. QA metadata lịch sử từng bị ghi lại; `QA_METADATA_REVIEW=INDEPENDENTLY_REESTABLISHED` bằng snapshot/XML/binary độc lập tại closeout, không phục dựng timestamp hoặc gộp sự cố này vào ngoại lệ 83 dòng. Native migration có 74 record thành công theo proof 71 SQL + 3 Java; phải kiểm history/version/checksum thực, không suy số lượng từ max version. Native server/schema mặc định `utf8mb4_0900_ai_ci`, DF `utf8mb4_0900_bin`; giữ các column collation riêng và FK.

G5 gồm 764 ca: 587 backend-unit + 38 native-unit + 1 DF migration + 1 native-validated + 24 original SQL + 31 durable-extra + 11 race + 56 shared-regression + 5 native-isolation + 10 dual. Nhóm 56 regression lấy từ attempt toàn lượt exit 1 vì race cũ; closure/source proof và 11 race cuối xanh được ghi rõ, không sửa exit 1 thành 0. Cipher TLS đã kiểm, CA/hostname **NOT_VERIFIED** trong các proof G4/G5 đó; G6 phải có proof của chính mình, không kế thừa một tuyên bố TLS toàn diện chưa có.

Tại G5: `G5-T004=MET`, `G2-T006=PASS` prerequisite; `READY_FOR_G6=NO_PENDING_PRE01`. Đây là yêu cầu làm PRE01 trước T001, không phải lý do chạy lại G5 hoặc đòi G3 10/10. Không có thư mục evidence G6/G2C-PRE01 hoặc run `g6-*` tại lúc soạn.

## 7. G3-FINAL-R1 đóng băng — không dùng tài nguyên của nó cho G6

```text
R3_BASE = dataflow/runtime/target/g3-final-20261230T113419156Z-ce78bc0b/
R3_R1   = dataflow/runtime/target/g3-final-r1-20261231T012658267Z-5c4453ce/
BASE_RESOURCE_OWNER = ce78bc0b-0c76-4870-b888-8bfa76969c01
R1_EVIDENCE_OWNER   = 5c4453ce-bd41-43ea-b045-1ea8b984130b
```

- BASE và R1 là evidence niêm phong. Chỉ đọc public đã lọc; không chạy module/validator cũ vì có thể tự tạo file, start runtime hoặc ghi đè metadata. Không đọc vùng private, giải DPAPI, lấy fixture/credential/backup từ đó.
- Tất cả 32 Original, key/body/hash/binding/counter, raw và pipeline state phải giữ nguyên. Không phát lại 5 file, không reset counter, purge queue, clear state, re-import flow, sửa runner/flow hoặc tạo R1 thứ hai/R2.
- Mốc cuối: DB 6.196 dòng; benchmark 5 × 200 còn 4 PREPARED + 1 PARTIAL, 6 CHUNK committed, 120/1.000 terminal, 11/55 receipt = 5 PREPARE + 6 CHUNK. Đã quan sát bảo toàn 32 core Original + 1 boundary ERROR + 212 auxiliary ERROR. Không khởi động G3 để đo lại các số này.
- CSV 21/JSON 21 thực đạt 20 + 1; đã có functional proof cho mất ACK ở PREPARE/CHUNK cuối, restart/receipt replay và ACK 4096/4097 byte thật. Bộ benchmark chưa drain xong; liveness khi 007/011 cùng RUNNING chưa chạy sau sửa runner vì RAM admission chặn JAR. Không kết luận flow sản phẩm lỗi chỉ từ runner từng giữ 007 làm đầy MANIFEST edge.
- Latest A/B09: strict 4/semantic 0, 16 opaque UNKNOWN, 0 config mutation trước B; lượt 08 từng đạt strict 0/semantic 0 trên 23 unit. Không dùng snapshot cũ thay current, không suy secret bằng nhau từ mask/null. C09 NOT_REACHED; consumer proof trước ghi riêng.
- Wait limit R1 = 1.800.000 ms; used 1.766.009 ms, remaining 33.991 ms. C01 đóng băng cả ledger này; **G6 không được kế thừa, reset hoặc sử dụng lại cửa sổ chờ R1**.
- Last stopped RAM observation: Available 4.326.088.704 byte, required 5.523.037.594 byte, thiếu 1.196.948.890 byte. Sampled R1: min Available 2.205.507.584 byte, max used 86,910385%; cgroup swap/OOM bằng 0 không đồng nghĩa Windows paging bằng 0. DF-NFR-009 chưa được xác minh đạt; DF-TC-083 chính thức thuộc G9, NOT_RUN.
- Có 12 blob thuộc anchor bảo toàn; có legacy RAW reference MISSING được giữ nguyên, không sửa để ép PASS. Helper audit có 13 entry nonzero/UNKNOWN: 7 UNKNOWN, 2 exit 141, 4 exit 1; không suy mọi helper exit 0 từ container exit 0. Các attempt đỏ, SKIP và BASE cleanup 137 còn trong lịch sử.

Các public file nhỏ cần đối chiếu trong R3_R1: `checkpoint-final.json`, `final-task-ac-review.json`, `final-producer-20-case-ledger.json`, `final-database-queue-preservation.json`, `final-resource-statistics.json`, `final-runtime-case-ledger.json`, `db-anchor-0014.json`, `final-process-and-listener-review.json`, `final-documentation-public-qa-v2.json`, `final-manifest-verification.json`. `final-correction-and-resume-plan.json` là kế hoạch **trước C01**, không được thực thi trong G6.

[R1 manifest](../../runtime/target/g3-final-r1-20261231T012658267Z-5c4453ce/final-evidence-manifest.json) có 103.499 entry, khoảng 20,6 MB; không dump vào chat hoặc đọc hết để tiếp nhận. SHA-256 file manifest:

```text
006dbd1aecf96d864ef0356794a5dba4c4a4bd919af041023d850809af330156
```

BASE manifest SHA-256: `e8ceb38a321b9468828e272a7867db5c1587ffd465e3369ada87a5cf51404586`; BASE checkpoint SHA-256: `027130875acbcd9c7046a02b8e4db1d3a760821ece92e0f9b2223adddb68c422`. Khi soạn bàn giao, 1.374 protected pin khớp và manifest R1 còn đúng hash; chưa có runtime mới. File bàn giao này nằm ngoài manifest cũ; không sửa manifest để đưa nó vào.

## 8. Runtime roots và tài nguyên phải bảo vệ

Các alias sau là **đường dẫn chính xác dưới ROOT**, chỉ để đọc public metadata. Trạng thái là theo evidence cuối; **Docker hiện tại NOT_INSPECTED trong phiên bàn giao**. Không suy danh tính từ tên/port; cùng port 13329/13338 từng thuộc instance lỗi và replacement khác nhau.

| Alias | Runtime root |
|---|---|
| R4_BASE | `dataflow/runtime/target/g4-final-20261229T131329887Z-4826d9e8/` |
| R4_R1 | `dataflow/runtime/target/g4-final-r1-20261229T163038694Z-b4ab1e17/` |
| R4_RESUME | `dataflow/runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/` |
| R4_CLOSE | `dataflow/runtime/target/g4-closeout-20261230T032850979Z-0dade6da/` |
| R5_BASE | `dataflow/runtime/target/g5-20261230T033326130Z-1c5c835d/` |
| R5_R1 | `dataflow/runtime/target/g5-r1-20261230T062643679Z-243a42d9/` |

Đọc chốt G4 tại [R4_CLOSE/closeout-verification.json](../../runtime/target/g4-closeout-20261230T032850979Z-0dade6da/closeout-verification.json), [R4_CLOSE/xml-review.json](../../runtime/target/g4-closeout-20261230T032850979Z-0dade6da/xml-review.json). Đọc G5 tại [R5_R1/checkpoint-final.json](../../runtime/target/g5-r1-20261230T062643679Z-243a42d9/checkpoint-final.json), [final-facts.json](../../runtime/target/g5-r1-20261230T062643679Z-243a42d9/final-facts.json), [final-task-acceptance-map.json](../../runtime/target/g5-r1-20261230T062643679Z-243a42d9/final-task-acceptance-map.json), [final01-xml-review.json](../../runtime/target/g5-r1-20261230T062643679Z-243a42d9/final01-xml-review.json), [final-runtime-review.json](../../runtime/target/g5-r1-20261230T062643679Z-243a42d9/final-runtime-review.json), [final-evidence-manifest.json](../../runtime/target/g5-r1-20261230T062643679Z-243a42d9/final-evidence-manifest.json).

### Container exclusion list chính

**Không start/stop/restart/exec/API/DB/mount hoặc dùng dữ liệu của bất kỳ instance cũ nào dưới đây trong G6. Không tạo replacement cho chúng.**

| Instance | Full container ID | Port lịch sử | Last verified |
|---|---|---|---|
| G3-FINAL NiFi | `59d2f76dbd362d5c57f9fa975fccf8c745f4bd0f3169fe58ba4363d02d80bd79` | HTTPS relay 18448; private tunnel 18745 | stopped/exit 0, 9 named volumes + 3 bind; không dùng G6 |
| G3-FINAL MySQL | `9ea40a66916c7ebcab84431340e8705c0bde667285a2b26b1478def67be1c2cb` | relay 13348 | stopped/exit 0, UUID `9086d404-0451-11f2-9a1e-46be5de51ced` |
| G4 DataFlow retained | `e5f991fdf6873cedd0a3ebdab9740fe6cf5d32bf297eeaea29258574b9075376` | 13328 | stopped/exit 0, UUID `39c1cdce-0396-11f2-83b8-aa0531c72d81` |
| G4 native lỗi V21 | `0790f5be83a51302e95f20096e9d349a800c4c12594065101bd0632c580af214` | 13329 | stopped, giữ nguyên migration lỗi/history/volume |
| G4 native R1 hợp lệ | `d214d11d6498161e28fe45b2fedb07a50df799459445030b87555a3f7d329690` | 13329 | stopped/exit 0, UUID `d53c7113-03a5-11f2-b74a-de2bb0960bfc` |
| G5 DataFlow lỗi bootstrap | `c304b6ca2873e9ea1a408db062a469a92c44b6b9e86ff24ebd053c513488a75b` | 13338 | giữ exited 1, không repair/clean |
| G5 native retained | `d16651b8ade0f92f5e69c08a83db30190e78b73b9d69acfba0a70daebe2f5e5a` | 13339 | stopped/exit 0, UUID `7481d9c3-0407-11f2-b7d1-2a5300c8b3fa` |
| G5-R1 DataFlow hợp lệ | `e74f2e0fee2210ad7bbd1611dffccfd4e6a2740c4b54341e5ca4bdb0418cad74` | 13338 | stopped/exit 0, UUID `ab7b5a79-041d-11f2-9193-82979de2780d` |

G3 JAR endpoint 18148 và relay 18149 là endpoint G3 cũ, cũng không dùng cho G6. Image MySQL 8.4.10 đã ghi trong profiles: `sha256:c831a0f11348d402b43d77453e17d770be2eef356615a2823fe0f5a0d6c8b9af`; NiFi 2.13.0 image `sha256:bc4f695c6ae29c51b68062a16463fb4f6c93ccac8609e774d5097af0be034672`. Đây là identity tham chiếu, không phải xác nhận cache hiện tại hoặc quyền pull/run.

### Volume, network và profile

| Instance/profile | Volume chính cần giữ |
|---|---|
| G3 MySQL; R3_BASE/`resource-DATAFLOW-ready.json` | `utb-df-g3-final-ce78bc0b-dataflow_db` |
| G3 NiFi; R3_BASE/`resource-NIFI-revision-0002.json` | Prefix `utb-df-g3-final-ce78bc0b-nifi_` + 9 suffix chính xác: `conf`, `content_repository`, `flowfile_repository`, `database_repository`, `provenance_repository`, `state`, `logs`, `nar_extensions`, `python_extensions` |
| G4 DataFlow; R4_BASE/`dataflow-resource.json` | `utb-dataflow-g4-final-20261229T131329887Z-4826d9e8-dataflow_db` |
| G4 native lỗi; R4_BASE/`native-resource.json` | `utb-dataflow-g4-final-20261229T131329887Z-4826d9e8-native_db` |
| G4 native R1; R4_R1/`native-resource.json` | `utb-dataflow-g4-final-r1-20261229T163038694Z-b4ab1e17-native_db` |
| G5 DF lỗi; R5_BASE/`dataflow-resource.json` | `utb-dataflow-g5-20261230T033326130Z-1c5c835d-dataflow_db` |
| G5 native; R5_BASE/`native-resource.json` | `utb-dataflow-g5-20261230T033326130Z-1c5c835d-native_db` |
| G5-R1 DF; R5_R1/`dataflow-resource.json` | `utb-dataflow-g5-r1-20261230T062643679Z-243a42d9-dataflow_db` |

G3 networks: `utb-df-g3-final-ce78bc0b-nifi_private` và `utb-df-g3-final-ce78bc0b-dataflow_private`. G4/G5 profiles ghi project/networkId/owner/image/serverUUID riêng; không đoán từ suffix. G3 bind vào BASE `scripts/`, `inbox/`, `tls-public/`; raw ở BASE `pipeline-raw/`. Không ghi/xóa/sửa các đường runtime đó trong G6, kể cả để lấy dữ liệu demo. Dùng đúng schema/volume mới của G6 khi được duyệt, không kết nối schema cùng tên trên instance cũ.

Những môi trường khác cũng bị loại trừ dưới `dataflow/runtime/target/`: `g1b-fix02-run/`, `g2b-runtime-20261225/`, `g2c-20261225/`, `g3a-fix01-20261226T032602821Z-e1c3f02e/`, `g3a-fix03-20261228T032402186Z-e9630992/`, `g3b1-fix01-20261228T053123222Z-76150387/`, `g3b2a-20261228T061319860Z-a14fe4d4/` và các `g3b2b-*`/`g4a-*` cũ. Ví dụ G3A MySQL full ID `628733c0ffff5ecf217373536f8333483b3c7fe41a898bfcd5715681c1f274b6`, port 13318, không được resume.

Danh mục lịch sử đầy đủ hơn có trong [R3_R1/inventory-ready01.json](../../runtime/target/g3-final-r1-20261231T012658267Z-5c4453ce/inventory-ready01.json) và [r1-final18-runtime-source-audit.json](../../runtime/target/g3-final-r1-20261231T012658267Z-5c4453ce/r1-final18-runtime-source-audit.json): 89 container ngoài hai ID G3 được đối chiếu nguyên trạng ở lần kiểm cuối. Không biến inventory thành allowlist sử dụng. Không truy vấn nội dung DB/volume cũ; giữ `NOT_INSPECTED` đúng phạm vi.

## 9. Bảo vệ tuyệt đối AI và Docker 8080

Worktree cấm truy cập: `D:\HKDN-TTTV-UTH\UTBridora_SourceCode\utbridora-t1-full-foundation`; branch AI `feature/ai-plan-research-20261220`; stack `utbridora-permissions-20261212` gồm frontend/backend/MySQL/scanner/mailpit. Bảo vệ dù các thành phần đang chạy hay dừng.

- Không đọc/sửa source, Git trong checkout AI, env/log/mount/credential/backup/DB của AI. Không nhầm source test có tên AI đang mở trong IDE với một nhiệm vụ sửa AI.
- Không start/stop/restart/rebuild/exec/network-connect AI. Không TCP/HTTP vào port 8080, kể cả health check. Không tự dừng AI để lấy RAM.
- Khi prompt runtime G6 cho phép, chỉ metadata Docker đã lọc và listener 8080 thụ động trước/sau; không `inspect Env` hoặc đọc command line/credential hệ thống khác. Trong bước tiếp nhận này không cần gọi Docker.
- Không restart Docker Desktop/Engine/WSL, sửa pagefile/firewall/Defender/Windows, prune, xóa cache/volume hoặc kill theo tên. Không đóng app người dùng.

## 10. Bước tiếp theo: G2C-PRE01, sau đó G6 — chưa thực thi ở bàn giao

### PRE01: kiểm kê tĩnh API ngay trước G6-T001

Đã PLANNED trong P09; chưa có hai hồ sơ đầu ra tại lúc chốt. Đây là checklist bổ sung, không thêm task thứ 83/cạnh/giờ/gate vào registry. Trong bước tiếp nhận chỉ nhận diện prerequisite; khi chủ dự án gửi prompt G6 mới thực hiện PRE01 rồi tự tiếp tục task G6 theo phạm vi được giao.

1. Chỉ source/docs, không build/start/endpoint/network/DB/Docker trong PRE01. Inventory mọi module HTTP native UTBridora: ghép controller/method prefix, constants/interface/mapping điều kiện; cặp duy nhất METHOD+PATH_TEMPLATE, giữ colon/version/regex có ý nghĩa, không suy HEAD/OPTIONS.
2. Loại test/infrastructure/UI redirect/outbound và 10 operation DataFlow mới khỏi mẫu số native. Server source là authority; client/test/OpenAPI chỉ đối chiếu. Chỗ chưa phân giải ghi UNKNOWN và giới hạn coverage.
3. Phân biệt `N` native operation, `D` direct HTTP hiện tại, `P` HTTP P0 dự kiến, `W` native workflow, `J` Java nội bộ, `R` runtime proof. Tính D/N, P/N, `(D∪W)/N` cùng mốc và theo module; không cộng trùng hoặc tính Java call thành HTTP. Không dùng tỷ lệ tĩnh làm lưu lượng runtime.
4. Đối chiếu DF-API001–010 đúng chiều. Xuất **hai file dự kiến, chưa tồn tại**: `dataflow/docs/04-implementation-evidence/G2C-PRE01/G2C_PRE01_UTBRIDORA_API_INVENTORY_REPORT.md` và `dataflow/docs/04-implementation-evidence/G2C-PRE01/VERIFICATION.md`. Chỉ cập nhật mục PRE01 có sẵn trong P09; giữ nguyên registry/effort/dependency/lịch/gate. Không dựng dự án công cụ kiểm kê riêng.

### G6: kết quả demo nghiệp vụ cần đạt sau khi được lệnh triển khai

Một sinh viên thử có thể đưa snapshot G5 thật sang DRAFT native thật, UPDATE an toàn, tự submit qua UTBridora, Mentor được phân công review, refresh về DF đúng nội dung/revision. Có recovery sau mất ACK, bảo vệ sửa tay, runbook demo API 5–7 phút và hợp đồng để G7 nối UI. Không autosubmit hoặc tạo workflow review mới trong DF.

| Task | Phần phải thực hiện/kiểm chứng |
|---|---|
| G6-T001 | Durable COMMAND_REQUESTED/reservation trên report_sync qua 003/008 trước writer; kiểm snapshot qua 006 đã CONFIRM/REPORT_READY, binding bất biến, CAS expectedCommandVersion/dispatchAttempt. Chưa có durable ACK thì không writer. Dependency G5-T004 + G2-T006 đã MET theo scope evidence, PRE01 phải hoàn tất. |
| G6-T002 | CREATE DRAFT native bằng canonical writer; outer ledger `DF_DRAFT_HANDOFF` + inner ledger/report/audit trong native TX ngắn, current authority ngay trước đọc receipt/ghi. HTTP ngoài TX. Ghi DELIVERY qua 008 sau commit; phân biệt committed=true/SYNC_PENDING với committed=null/chưa rõ. Không biến CREATE thành UPDATE. |
| G6-T003 | UPDATE chỉ DRAFT đúng DELIVERY/binding/version và đồng ý rõ; so cả 3 trường văn bản cùng ordered file IDs theo chuẩn G5. Chặn sửa tay/thêm file/stale/nháp không liên kết/SUBMITTED/REVIEWED. Không ghi đè hoặc tự tạo report khác/revision. |
| G6-T004 | 004 chỉ đọc/đối soát, không writer. Fencing/locking read đúng operation_records key USER/ORG/op/commandId và REPEATABLE READ để kết luận NOT_COMMITTED; thiếu proof thì UNVERIFIED/pending. Cùng key/payload, tối đa 3 lần tính cả lần đầu, CAS reserve; không retry 409/429/lỗi quyền. Native receipt 24 giờ khác G3 receipt 14 ngày. Sau TTL chỉ đối soát, không tạo key mới/thực thi lại. |
| G6-T005 | Native submit/review/revision; refresh observations COMMAND_REQUESTED/DELIVERY/CURRENT/SUBMITTED/REVIEW/SYNC_FAILURE. Không tạo SUBMITTED content từ bản REVIEWED, không gắn review muộn của revision 1 sang revision 2; không lùi current/xóa chứng cứ thành công hoặc trả cache khi hết quyền. |
| G6-T006 | Gate B cần HTTP socket thật giữa hai ứng dụng và hai MySQL G6, session/CSRF/service auth thật. Chứng minh CREATE → UPDATE → submit → review → refresh → revision/history; sai scope, revoke, rollback, concurrency, mất ACK và sửa tay. MockMvc/in-process/SQL riêng chỉ ghi đúng tầng; chưa đóng/mở browser thật phải khai giới hạn. |
| G6-T007 | History/late/out-of-order, 2 revision, thiếu nội dung, đổi file, refresh lặp, mất nguồn, revoke, pagination tối đa 20/cursor; report_sync giữ history ≥14 ngày, không purge pending command. Ca sâu hoãn theo C04 vẫn PARTIAL/NOT_RUN, không nâng Gate B khi thiếu proof bắt buộc. |

API contract:

| Browser/native gateway | DataFlow/private hoặc hành vi |
|---|---|
| 001 GET `/api/v1/dataflow/work-preview` | 005 GET `/internal/v1/work-previews`; mở lại tìm lệnh theo quyền |
| 002 POST `/api/v1/dataflow/confirmations` | 007 POST `/internal/v1/confirmations`; dùng G5 hiện có |
| 003 POST `/api/v1/dataflow/handoffs` | Yêu cầu CREATE/UPDATE duy nhất; 006 đọc snapshot; 008 reserve/delivery |
| 004 POST `/api/v1/dataflow/refresh` | Native current/history → 008 POST `/internal/v1/report-observations`; không writer |
| 006 GET `/internal/v1/confirmed-snapshots/{id}` | Snapshot theo current scope và điều kiện chuyển |

009/010 vẫn thuộc ingestion G3 đóng băng, không phải lý do mở NiFi. Với G6 CREATE, `completedWork`, `difficulties`, `nextPlan` lấy đúng selected projection và `evidenceFileIds` ban đầu rỗng; UPDATE bảo vệ ordered file IDs hiện hành. Giữ HTTP 201 tạo mới/200 update-replay/202 pending theo S07, không tự tạo contract mới.

### Source reuse chính xác để khảo sát có mục tiêu

Các file sau đã tồn tại; chỉ đọc trong tiếp nhận. Khi triển khai riêng phải pin trước và giữ boundary, không coi danh sách là quyền sửa domain đã chốt:

- Native report API/DTO: `src/main/java/vn/utbridora/auth/modules/internship/api/WeeklyReportController.java`, `ReportDtos.java` trong cùng thư mục. Controller native có prefix `/api/v1/t3/reports`, POST create, PATCH `/{reportId}`, POST submit/reviews/revisions, GET list/detail/reviews; mapping có feature flag. Phải kiểm method + prefix/flag thực tế khi PRE01, không suy route từ tên planning hoặc bỏ dấu colon ở các mapping khác.
- Native service/domain: `src/main/java/vn/utbridora/auth/modules/internship/application/WeeklyReportService.java`; canonical commands/transaction tại `src/main/java/vn/utbridora/auth/modules/internship/infrastructure/WeeklyReportCommands.java`, `WeeklyReportUnitOfWork.java`. Không sửa canonical writer/ledger algorithm/security chung để né contract.
- Ledger: `src/main/java/vn/utbridora/auth/operations/OperationLedger.java`, `ScopedLedgerReadAdapter.java`; tests `src/test/java/vn/utbridora/auth/operations/OperationLedgerIT.java`, `ScopedLedgerReadMySqlIT.java`; `src/test/java/vn/utbridora/auth/T308ReportRuntimeIT.java`.
- Current native scope: `src/main/java/vn/utbridora/auth/dataflow/DataflowScopeAdapter.java`; G5 gateway thật là `DataflowG5GatewayBoundary.java`, `DataflowG5GatewayController.java`, `DataflowG5GatewayConfiguration.java`, `DataflowG5HttpPort.java` trong cùng package. Feature flag `app.dataflow.g5.enabled`; backend confirmation flag `dataflow.confirmation.enabled`. Không bật chúng trong tiếp nhận.
- DF: `dataflow/backend/src/main/java/vn/utbridora/dataflow/security/CurrentServiceGrants.java`; `confirmation/ConfirmationService.java`, `ConfirmationController.java`, `ConfirmationContracts.java`, `DeterministicProjection.java` dưới package `vn/utbridora/dataflow/`. Dùng interface/adapter, không thay luật xác nhận/projection đã nghiệm thu.
- `dataflow/backend/src/main/resources/db/migration/V1__connections_and_runs.sql`, `V2__evidence_and_snapshots.sql`, `V3__receipts_audit_sync.sql`; report_sync thuộc schema đã duyệt. Không sửa migration/history/schema để qua test.
- Tên `ReportHandoffFacade.java`, `ReportObservationMapper.java`, generic `DataflowGatewayController` trong kế hoạch là định hướng; hiện chưa có hai file handoff/observation trong package native, không được báo đã triển khai. Kiểm và reuse lớp G5 thật trước khi thêm adapter G6.
- UI shell: `web-demo/src/modules/dataflow/DataflowPage.tsx`; flow source `dataflow/nifi/core-flow.json`, `pg02-flow.json`, `combined-flow.json`. Không sửa frontend/flow khi tiếp nhận hoặc trong G6 ngoài phạm vi được giao.

### Môi trường G6 chỉ được cấp khi nhận prompt triển khai riêng

- Tối đa hai MySQL **mới, riêng G6**, native + DF mỗi bên một schema/volume riêng, internal network tối thiểu; hai Spring app build đúng source G6 chạy host. Không NiFi/container phụ/replacement/Compose chung/pull hoặc build image. Chỉ dùng image cache đã xác minh. Nếu đã có run G6 dở, xác minh owner và tính vào quota, không cấp lại.
- Chọn port loopback riêng sau khi kiểm listener/reserved range/mount, không tái dùng port phase cũ. Không dùng 8080. Port/ID/UUID của G6 hiện **UNASSIGNED/NOT_CREATED**, không tự điền giả.
- Duy nhất run mới `dataflow/runtime/target/g6-<UTC>-<nonce>/` khi được triển khai; pin source, intent/ownership, resources, fingerprint/sentinel/delta, build/output/log/checkpoint vào đó. Không thực thi runner cũ trong thư mục niêm phong.
- G6 mới được chấp thuận reserve Windows 5% riêng ngày 31/12/2026; `ceil(TotalPhys × 5 / 100)` theo byte. TotalPhys tham chiếu 16.849.293.312 byte cho reserve 842.464.666 byte. Đo Windows AvailablePhys thực; không cộng cache/swap/pagefile/VM Available vào host Available. Không đổi mặc định 20% ngoài G6 hoặc động vào wait ledger G3.
- Ngân sách DB/JVM/helper/disk theo guard và workload thật. Tham chiếu G5: mỗi MySQL cap 1 GiB/CPU 1, whole-JVM 1280 MiB, helper ≥512 MiB hoặc observed + 256 MiB. Đây không phải chứng minh máy đủ chạy G6. Tính cả hai JVM/metaspace/direct/native/relay/monitor, cgroup/commit/VM overhead và mức tăng tạm lúc stop/start; không lấy Xmx thay whole-JVM. Disk ≥10 GiB theo chuẩn hiện hành. Tách build/test và giải phóng đúng helper G6 không cần trước integration.
- Thiếu RAM thì thực hiện code/tầng độc lập đủ điều kiện, ghi BLOCKED đúng phần; không chờ lặp, hạ guard/bảo mật hoặc lấy DB cũ. Không kế thừa cửa sổ 30 phút của G3. Gate B chỉ PASS với hai app/hai DB và proof bắt buộc thật.
- G6 chỉ dùng account/key/data synthetic mới; không dùng DB/volume/secret/backup/tài khoản cũ của bất kỳ phase nào. Không đọc file secret hoặc yêu cầu user gửi mật khẩu/token/cookie. Đổi tài khoản Codex không đồng nghĩa đổi Windows user; không coi DPAPI CurrentUser cũ là quyền giải mã trong G6.
- Trước mọi ghi: UUID/schema/account/TLS/cipher/current permissions/checksums/Flyway/history/owner/mount phải đúng G6. Bootstrap một lần DB mới rỗng bằng migration hiện hành đã kiểm; tách migrator/app/observer SELECT. CA/hostname phải kiểm đúng, không trust-all.
- Cô lập Spring Session cleanup/scheduler/TTL/delete jobs/AI/outbound trước bean initialization để tránh sự cố 83 dòng. Giữ guard nghiệp vụ. Fingerprint binary-safe theo bảng/khóa/cột/BLOB trước/sau cả ca lỗi; chỉ fixture G6 mới, không insert sẵn report/receipt/review/expected result giả E2E. Mất dữ liệu/nhầm đích/ngoài scope thì ngừng ghi, bảo toàn, không tự restore/reset.
- Phạm vi sửa file trong G6 sau khi được lệnh: code tích hợp riêng trong `src/main/java/vn/utbridora/auth/dataflow/`, adapter chuyên biệt đúng package khi cần, `dataflow/backend/`, test/config thử riêng và docs G6. Không sửa native writer/ledger algorithm/security chung/POM gốc/schema/frontend, hoặc source/test/artifact đã chốt G3/G4/G5. Ưu tiên thêm adapter mới; phát sinh nhu cầu vượt whitelist phải ghi change request cụ thể và tiếp tục phần độc lập.

## 11. Kinh nghiệm tránh lặp lỗi và bảo toàn bằng chứng

- Tài liệu append có nhiều trạng thái cũ; ưu tiên mục chốt đúng thời gian và owner, giữ lịch sử FAIL/SKIP/UNKNOWN. Không đóng task từ tên file hoặc tổng “PASS” của tầng khác.
- Bằng chứng G4/G5 dual in-process không thay HTTP/browser G6. Bound API/TX/authority/receipt khác mock; chỉ chấm Gate B theo mandatory AC, không theo số lượng test.
- Đừng dump manifest 20 MB hoặc hàng chục nghìn JSON helper để “khôi phục ngữ cảnh”; dùng checkpoint/task map/summary nhỏ rồi tìm theo proof cần thiết. Không chạy lại hàng trăm test công cụ thay luồng CREATE thật.
- Đã kiểm lại 1.374 source/project pin khi soạn; cần đặc biệt giữ `IngestChunkService.java`, `ExactWorkLinkService.java`, `G4CoverageReadService.java`, `ProcessingSignatures.java` cùng confirmation/projection G5. Commit publication không trao quyền sửa tiếp các thành phần đã chốt trong G6.
- Relay lifecycle từng gây SIGPIPE 141/timeout/exit 137; giữ evidence, không tăng timeout vô hạn hoặc force kill. Dừng đúng process thuộc G6 theo PID + creation time/ID, đóng EOF và kiểm Engine/helper exit thực; container exit không thay helper exit. Mọi runtime cũ hiện chỉ bảo toàn.
- Hikari lifetime/relay idle có thể làm request sau vài phút lỗi dù pool ban đầu khỏe; relay observer không được chặn đường ACK 5 giây hoặc biến assertion thành mất ACK. Đây là kinh nghiệm thiết kế G6, không cho phép dùng/sửa relay G3.
- TLS cipher verified khác CA/hostname verified. Hash/row count không khôi phục được nội dung đã mất; đếm dòng không đủ chống sửa dữ liệu. So canonical JSON phải giữ null/missing/native bytes/Unicode/ordered files; không dùng `.trim()` để né byte limit hoặc normalize khác G5.
- Recheck current quyền trước receipt/writer và sau HTTP; không giữ TX/lock xuyên HTTP. Read permission không suy ra `internship:student:submission_write`. Không dùng service credential làm bằng chứng sinh viên sở hữu nguồn.
- Giữ nguồn UTF-8 có dấu; PowerShell pipeline mặc định đã từng làm mất chữ, dùng ghi UTF-8 tường minh. Bốn whitespace warning kế thừa trong test/báo cáo G5 được giữ để không đổi sealed hash; không tự “format cả repo”.
- Không tự giải quyết thiếu RAM bằng tắt AI/WSL/Docker/prune/pagefile hoặc hạ allocation. Không chạy build/test/migration/Docker chỉ vì chúng được nhắc trong một checkpoint lịch sử.

## 12. G8 và mục tiêu báo cáo

USER_CONTEXT mới nhất: ưu tiên chuẩn bị khả năng demo **GitHub và Jira với dữ liệu thực tế của nhóm** ở G8. Hiện chỉ là định hướng, chưa có quyền truy cập repository/project/token/dữ liệu hoặc gọi API thật. Hướng P1 đã duyệt vẫn GitHub REST read-only và Jira CSV; không tự đổi thành Jira REST.

Khi đến phase G8 và được duyệt mới chốt repo/project/actor/identity/allowlist/grants/privacy/cách lấy dữ liệu và fallback offline. Không gọi GitHub/Jira/Gemini/SMTP/webhook hoặc dùng dữ liệu thật ở bàn giao, PRE01 hay G6. XLSX native/DOCX vẫn nằm trong hướng P1 đã duyệt, chưa tự loại khỏi scope hoặc âm thầm ép vào G6. Không triển khai G8 trước Gate C/per-feature gates khi chưa có quyết định riêng.

Mục tiêu gần là G6 luồng chức năng/API và handoff cho desktop G7 để kịp báo cáo. Ưu tiên tính đúng của nghiệp vụ cốt lõi, không biến ưu tiên tiến độ thành miễn trừ security/integrity/idempotency/critical recovery. Test chuyên sâu được hoãn phải có danh mục, nguy cơ và điều kiện tiếp tục, không chấm toàn dự án PASS.

## 13. Việc phải làm ngay khi tài khoản Codex mới tiếp nhận

1. Xác minh chỉ đọc ROOT/realpath/branch/HEAD/index/status và các thay đổi chưa commit. Quan hệ commit: `ae58d53` có parent `472257e`; nếu HEAD đổi thì kiểm lineage và báo thực tế, không quay về commit cũ. Giữ file bàn giao untracked và mọi thay đổi mới.
2. Đọc mục 4 theo thứ tự, chỉ source/artifact công khai cần thiết trong workspace. Xác nhận source pin/hash checkpoint/manifest tham chiếu; nếu thiếu tệp local thì ghi MISSING, không tái tạo fixture/volume để giả bằng chứng. Không import/chạy module runtime cũ để kiểm hash.
3. Đối chiếu G5-T004 và G2-T006, PRE01 PLANNED, G6-T001–007 NOT_STARTED; nhận C01 đóng băng G3. Lập bảng readiness/điểm chưa rõ, chưa tạo runtime/docs G6 hoặc chạy inventory PRE01 đầy đủ.
4. Xác nhận giới hạn: Docker/DB/nội dung volume cũ **NOT_INSPECTED_NOW**, RAM hiện tại **NOT_MEASURED**, quyền runtime **WAITING_FOR_SEPARATE_G6_PROMPT**. Phép đo lịch sử không thay admission.
5. Báo ngắn bằng tiếng Việt: workspace/Git thực; trạng thái G1–G5/ngoại lệ; dependency PRE01/G6; đường dẫn đủ/thiếu; C01–06 đã hiểu; bước kế tiếp và giới hạn tài nguyên/quyền. Phân biệt `READY_FOR_G6_PROMPT` với `READY_TO_EXECUTE_G6`, `G6_PASS`, `GATE_B_PASS`.
6. **Dừng và chờ prompt triển khai G6 riêng từ chủ dự án.** Không tự bắt đầu PRE01, G6, G7–G10 hoặc quay về G3.

Khi triển khai G6 sau này, đầu ra đã được định hướng trong prompt riêng: hai Markdown PRE01; ba Markdown trong `dataflow/docs/04-implementation-evidence/G6/` là `G6_IMPLEMENTATION_REPORT.md`, `VERIFICATION.md`, `G6_DEMO_AND_G7_HANDOFF.md`; cùng `checkpoint-final.json`/manifest/resource proof trong run G6 mới. Những đường dẫn G6/PRE01 này **chưa tồn tại tại lúc soạn**, không được đọc như bằng chứng đã hoàn tất. Không tạo ZIP/HTML, không upload, không commit/push/deploy khi chỉ được giao triển khai G6.

## 14. Checklist tự kiểm trước báo cáo readiness

- [ ] Đúng DataFlow worktree; không truy cập checkout AI; không lẫn Git metadata worktree với quyền vào AI.
- [ ] HEAD/parent/status thực đã đối chiếu; lịch sử publication không bị suy thành source drift.
- [ ] Giữ G4 PASS + ngoại lệ 83 dòng/Dual03 FAIL/RESTORED=NO và G5 PASS 764 ca; không dùng checkpoint lịch sử đã được thay thế để hạ hoặc nâng trạng thái.
- [ ] G3 đóng băng PARTIAL, 4/5/1; 32 Original/6.196 dòng/6 CHUNK/120 terminal/11 receipt/33.991 ms chỉ là mốc bảo toàn, không khởi động kiểm lại.
- [ ] PRE01 là prerequisite còn mở trước G6-T001; G5-T004/G2-T006 đã MET theo đúng scope; không bắt G3 hoàn tất trước G6.
- [ ] G6 dùng môi trường mới, tối đa 2 MySQL, không NiFi hoặc resource/secret cũ; reserve 5% chỉ G6, không reset cửa sổ G3; runtime chỉ sau prompt riêng và guard thực.
- [ ] Không kết luận Gate A/B/C/E hoặc HTTP/browser proof ngoài bằng chứng; test hoãn phải ghi NOT_RUN/PARTIAL.
- [ ] Chỉ báo cáo tiếp nhận; không sửa source/config/Git/Docker/DB, không external API/dữ liệu thật, không deploy.

**Kết thúc prompt bàn giao. Hãy tiếp nhận chỉ đọc, báo cáo readiness và chờ chỉ thị G6 riêng.**
