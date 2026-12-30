> **G0.4C — Approved corrections and planning baseline / 23-12-2026.** Current corrections and decisions are recorded in the G0.4C section at the end and in [implementation planning](../03-implementation-plan/README.md). Non-conflicting v1.2 content remains inherited; conflicting v1.2 statements are historical. Application/runtime verification: NOT_RUN.

# UTB DataFlow — Bộ đặc tả G0.4B v1.2

| Thuộc tính | Giá trị |
|---|---|
| Document ID | DF-DOC-00 |
| Version / date | 1.2 / 23/12/2026 |
| Status | CURRENT_SPECIFICATION — G0.4B-R2 v1.2; RUNTIME_VERIFICATION = NOT_RUN |
| Purpose / scope | Điều hướng bộ SRS và thiết kế Option 0; chỉ tài liệu, chưa triển khai. |
| Approved baseline | G4AR1-DEC-001–008; USER_CONFIRMED, trừ DEC-004 là USER_CONFIRMED_AS_DESIGN_BASELINE |
| Related documents | [Điều hướng](README.md), [Approved baseline](01_APPROVED_DECISION_BASELINE.md), [RTM](15_REQUIREMENTS_TRACEABILITY_MATRIX.md) |
| Assumptions | NEEDS_RUNTIME_VERIFICATION: Gate A/B; mọi ngưỡng hiệu năng là DESIGN_TARGET_NOT_BENCHMARKED |

## Baseline và cách đọc

Giữ8quyết định sản phẩm và DF-DEC-009 đã USER_CONFIRMED_OPTION_B:10ngày×10giờ,target100h. Estimate96h/slack4 là checkpoint v1.0; R1 đã hiệu chỉnh113h gồm contingency12,difference13h. Actual UNKNOWN; không tự cắt chức năng hoặc cam kết100h. Bộ tài liệu v1.2 chờ independent re-review và final user approval.

Worktree DataFlow: D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow; branch feature/utb-dataflow; HEAD e5b2cc25ab62a050882fee15291412c9a5ab6f0f. Không truy cập source/Git AI trongR2/R2.1; chỉ reuse tài liệu audit lịch sử. Không dùng AI chưa merge làm dependency.

Thứ tự đọc: scope → approved decisions → business/SRS/use cases → architecture/security → API/database → NiFi/quality → synchronization/recovery → UI → tests/RTM → audit.

## Mục lục 19 tài liệu

| File | Trách nhiệm chuẩn |
|---|---|
| [README.md](README.md) | Điều hướng và checkpoint |
| [00_EXECUTIVE_SUMMARY_AND_SCOPE.md](00_EXECUTIVE_SUMMARY_AND_SCOPE.md) | Tổng quan và phạm vi |
| [01_APPROVED_DECISION_BASELINE.md](01_APPROVED_DECISION_BASELINE.md) | 8 quyết định và change control |
| [02_BUSINESS_REQUIREMENTS_AND_PROCESSES.md](02_BUSINESS_REQUIREMENTS_AND_PROCESSES.md) | Mục tiêu, yêu cầu người dùng, quy trình |
| [03_SOFTWARE_REQUIREMENTS_SPECIFICATION.md](03_SOFTWARE_REQUIREMENTS_SPECIFICATION.md) | FR/NFR chính thức |
| [04_ACTORS_PERMISSIONS_AND_USE_CASES.md](04_ACTORS_PERMISSIONS_AND_USE_CASES.md) | Actors, quyền, use cases |
| [05_SYSTEM_ARCHITECTURE.md](05_SYSTEM_ARCHITECTURE.md) | Kiến trúc và stack |
| [06_AUTHENTICATION_AND_SECURITY.md](06_AUTHENTICATION_AND_SECURITY.md) | Security và trust boundaries |
| [07_REST_API_CONTRACTS.md](07_REST_API_CONTRACTS.md) | Nguồn chuẩn HTTP/DTO |
| [08_DATABASE_ERD_AND_DATA_DICTIONARY.md](08_DATABASE_ERD_AND_DATA_DICTIONARY.md) | Nguồn chuẩn schema logic |
| [09_NIFI_PIPELINE_SPECIFICATION.md](09_NIFI_PIPELINE_SPECIFICATION.md) | Nguồn chuẩn flow NiFi |
| [10_DATA_QUALITY_AND_RECONCILIATION.md](10_DATA_QUALITY_AND_RECONCILIATION.md) | Nguồn chuẩn rules/dataset |
| [11_REPORT_SNAPSHOT_AND_SYNCHRONIZATION.md](11_REPORT_SNAPSHOT_AND_SYNCHRONIZATION.md) | Nguồn chuẩn report integrity |
| [12_DESKTOP_UI_UX_SPECIFICATION.md](12_DESKTOP_UI_UX_SPECIFICATION.md) | Nguồn chuẩn UI/actions |
| [13_ERROR_HANDLING_AUDIT_AND_RECOVERY.md](13_ERROR_HANDLING_AUDIT_AND_RECOVERY.md) | Nguồn chuẩn lỗi/recovery |
| [14_TEST_SPECIFICATION_AND_ACCEPTANCE.md](14_TEST_SPECIFICATION_AND_ACCEPTANCE.md) | Nguồn chuẩn tests/acceptance |
| [15_REQUIREMENTS_TRACEABILITY_MATRIX.md](15_REQUIREMENTS_TRACEABILITY_MATRIX.md) | RTM và coverage |
| [16_G04B_DESIGN_AUDIT_RESULT.md](16_G04B_DESIGN_AUDIT_RESULT.md) | Nghiệm thu thiết kế và tiếp tục |
| [17_PRACTICAL_INTEGRATION_EXPANSION_ASSESSMENT.md](17_PRACTICAL_INTEGRATION_EXPANSION_ASSESSMENT.md) | Đánh giá mở rộng, chưa phê duyệt thành P0 |

## Quy ước và nguồn bằng chứng

DF-FR/DF-NFR là yêu cầu; DF-BO là mục tiêu, DF-UR là yêu cầu người dùng, DF-BR là business rule; DF-UC/API/DB/UI/PIPE/TC/RISK/DEC/ERR/PROC là các registry tương ứng. Mỗi ID chỉ có một nơi định nghĩa; xuất hiện tại RTM hoặc bảng mapping là tham chiếu. ACT-01–08 giữ actor IDs từ prompt. Mã G4AR1-* chỉ evidence/quyết định/test lịch sử, không đánh lại nghĩa.

USER_CONFIRMED là quyết định sản phẩm; SPECIFIED là đặc tả mới; DESIGN_PROPOSAL là chi tiết tối thiểu do người viết chọn; IMPLEMENTED_EXISTING_UTBRIDORA là chức năng reuse theo source audit; NEEDS_RUNTIME_VERIFICATION là giả định chưa đo; DEFERRED/OUT_OF_SCOPE không phải P0 đã triển khai. Tất cả test mới NOT_RUN.

Nguồn chính: [R1](../01-integration-feasibility-review/G04A_R1.md), fingerprint 62368ACD6E277A9EE904814163CA8D1B9327F53EAB9F063C2C5281EBDFE36699. Source register R1 mục 4 và API matrix mục 5 có 93 relative paths/179 observations, là snapshot lịch sử. G0.4B chỉ đọc chọn lọc baseline để xác minh stack/tokens/report limits/ledger và tài liệu nhà cung cấp; chi tiết tại audit. Không suy runtime từ source.

## Release v1.2 — current specification

R2 đã hoàn tất static correction R03-A/B/C và R12, có ghi rõ khoản0.5hallocation chưa xác định; independent re-review vẫnPENDING. R2.1 tiếp tục QA chỉ đọc và đóng gói sau khi chốt source. Bộ hiện hành có19Markdown. Không triển khai application, NiFi hoặc G0.4C.

| Version | Vai trò |
|---|---|
| 1.0 | Historical G0.4B:18files/385632bytes; giữ checkpoint trong audit |
| 1.1 | Historical R1:18files/585701bytes;12dispositions, nhưng re-review còn R03/R12 cần sửa |
| 1.2 | CURRENT_SPECIFICATION R2:19files, metadata gate/ACK routes/API modes/COMPLETE0 rõ; thêm expansion assessment |

Ba tài liệu không đổi nội dung được kế thừa nguyên byte/version1.1 trong release1.2:02_BUSINESS_REQUIREMENTS_AND_PROCESSES.md,04_ACTORS_PERMISSIONS_AND_USE_CASES.md,06_AUTHENTICATION_AND_SECURITY.md. Đây không phải thiếu đồng bộ version; các contract chuyên môn v1.2 ở07/08/09/13/14 và audit là nguồn hiện hành khi cần đối chiếu chi tiết R2.

## Quyết định và phạm vi

Giữ8quyết định sản phẩm; DF-DEC-009 đã USER_CONFIRMED_OPTION_B:10ngày×10h,target100h. Không hỏi duyệt lại và không tự cắt UPDATE_DRAFT/JSON/P0. Historical R1 estimate113h=96+17,contingency12đã gồm,difference13h; actualUNKNOWN. R2 incremental và expansion estimates được tách riêng, không ép số để chứng minh chắc chắn100h.

Core vẫn CSV/JSON synthetic, ARCH-B2+AUTH-D,mộtUTBsession,10APIoperations/3families,11DFtables,0newUTBtableconditional,mộtpage/3areas/8components/12actions. R2NiFi:18instances/10types/2PG. GitHub/Jira/XLSX/DOCX/export/VPS/AI reuse ở tài liệu17 là PROPOSED_EXPANSION/NEEDS_APPROVAL; EXPANSION-B không phải DF-DEC-009 Option B.

## Corrected R03 highlights

017RouteOnAttribute kiểm extracted chunk metadata trước015/011; expected/extracted namespaces tách riêng, seq0 hợp lệ, missing/null/blank/stale bị chặn.018xóa ACK/HTTP state trước từng attempt và không reset retry budget.

013có named EMPTY/NONEMPTY predicates riêng, dispatch/ACK/retry mutually exclusive. MANIFEST_CHECK chỉ read validation, CHUNK mới ghi effects/receipts/counters. COMPLETE0 có durable proof tại009; backend không giả có trạng thái guard-success chưa persist. Confirmation dùng business completeness/current authority/EMPTY acknowledgement.

## QA, giới hạn và tiếp tục

88canonicaltests,133localvariants, tất cảNOT_RUN. RTM giữ mapping R10; static logic/JSON/dataset/link/ID checks đã được ghi ởaudit;46routing/meta và13modecases trong bộ nhớ đạt kỳ vọng, không làruntimePASS. Mermaid chỉstructure review nếu không có renderer. InstalledNiFi/NAR/JRE,EL/property/header behavior,DBconstraints,ledgerfencing/authority/TTL và resource targets cầnGateA/B.

Thứ tự đọc: README→01baseline→16audit CURRENT_SPECIFICATION→07API/08DB/09NiFi→10quality/11snapshot/13recovery→14tests/15RTM→17expansion. Nếu chuyển phiên, đọc checkpoint CURRENT_SPECIFICATION và tiếp tục phần chưa hoàn tất; không đọc lại AI/repository từ đầu.

Sau R2staticQA, freeze19sourcefiles rồi thực hiện R2.1 không sửa nguồn. ZIP chỉ tại output được người dùng chỉ định, checksum chỉ báo chat. Không upload/commit/push/merge/deploy hoặc bắt đầuG0.4C. Independent re-review và final user approval vẫnPENDING.

## G0.4C — Approved corrections and planning baseline

Bộ kế hoạch hiện hành gồm [15 tài liệu G0.4C](../03-implementation-plan/README.md). Đọc [corrections F01–F05](../03-implementation-plan/01_G04B_FINAL_CORRECTIONS.md) trước các đoạn v1.2 có xung đột. Phần v1.2 không xung đột vẫn kế thừa. File05/06/11/02/04 giữ bytes vì ngoài whitelist; mọi nhận định cũ loại GitHub/JiraCSV/XLSX/DOCX k hỏi hướng phát triển được thay bằng DF-DEC-010, không coi chúng là OUT_OF_SCOPE.

Current core vẫn10API/11logicaltables/2PG/18instances/10types. ProductP1 bốn tính năng đã duyệt; technicalAPI/DB extensions còn PROPOSED. DF-DEC-010–012 mới giữ lịch sử 001–009. Runtime/application NOT_STARTED/NOT_RUN. ZIPv1.2 bất biến; không tạo ZIP tại G0.4C.
