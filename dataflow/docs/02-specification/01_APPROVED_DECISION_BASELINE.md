> **G0.4C — Approved corrections and planning baseline / 23-12-2026.** Current corrections and decisions are recorded in the G0.4C section at the end and in [implementation planning](../03-implementation-plan/README.md). Non-conflicting v1.2 content remains inherited; conflicting v1.2 statements are historical. Application/runtime verification: NOT_RUN.

# Approved decision baseline

| Thuộc tính | Giá trị |
|---|---|
| Document ID | DF-DOC-02 |
| Version / date | 1.2 / 23/12/2026 |
| Status | CURRENT_SPECIFICATION — G0.4B-R2 v1.2; RUNTIME_VERIFICATION = NOT_RUN |
| Purpose / scope | Nguồn chuẩn 8 quyết định sản phẩm, scope/capacity và change control. |
| Approved baseline | G4AR1-DEC-001–008; USER_CONFIRMED, trừ DEC-004 là USER_CONFIRMED_AS_DESIGN_BASELINE |
| Related documents | [Điều hướng](README.md), [Approved baseline](01_APPROVED_DECISION_BASELINE.md), [RTM](15_REQUIREMENTS_TRACEABILITY_MATRIX.md) |
| Assumptions | NEEDS_RUNTIME_VERIFICATION: Gate A/B; mọi ngưỡng hiệu năng là DESIGN_TARGET_NOT_BENCHMARKED |

## Quyết định có hiệu lực

Nguồn USER_CONTEXT: prompt G0.4B ngày 23/12/2026 ghi nhận lời duyệt “Tôi duyệt 8 đề xuất trên, chốt 10 ngày mỗi ngày 10 tiếng.” Không cần phê duyệt lại. Trạng thái PENDING trong R1 là lịch sử, không sửa R1.

| Local decision ID | Historical mapping | Quyết định | Status |
|---|---|---|---|
| DF-DEC-001 | G4AR1-DEC-001 | Option 0; 10 ngày × 10 giờ = 100 giờ; expected 96; best 76/worst 146 | USER_CONFIRMED |
| DF-DEC-002 | G4AR1-DEC-002 | ARCH-B2 + AUTH-D; session UTB, DF backend/DB riêng, không delegated writer | USER_CONFIRMED |
| DF-DEC-003 | G4AR1-DEC-003 | Một SV/Mentor/DN/case/tuần; journal CSV UTF-8 và task JSON synthetic; inbox scheduled | USER_CONFIRMED |
| DF-DEC-004 | G4AR1-DEC-004 | 3 families/10 operations; DF 11 logical tables; UTB 0 integration tables mới nếu ledger/schema đủ | USER_CONFIRMED_AS_DESIGN_BASELINE |
| DF-DEC-005 | G4AR1-DEC-005 | DF chỉ handoff DRAFT; SV submit/revision và Mentor review tại UTB; không enum mới | USER_CONFIRMED |
| DF-DEC-006 | G4AR1-DEC-006 | Immutable snapshot, selected projection, history; sync khi mở/refresh, không nền khi đóng trang | USER_CONFIRMED |
| DF-DEC-007 | G4AR1-DEC-007 | P0 bounded retry/idempotency/receipt/error routing/audit/raw/provenance; full replay/UI/grant engine hoãn | USER_CONFIRMED |
| DF-DEC-008 | G4AR1-DEC-008 | Không thêm vào P0; ưu tiên GitHub có grant → XLSX → Jira CSV → Word → Jira live → dashboard → background → replay UI | USER_CONFIRMED |

## Capacity và ranh giới thời gian

| Package | Expected giờ | Nội dung |
|---|---:|---|
| EST-001 | 14 | Planning G0.4B/C 4 + setup 2 + gates 8 |
| EST-002 | 12 | Gateway và service auth |
| EST-003 | 16 | NiFi, raw/DB/receipt |
| EST-004 | 12 | Quality, snapshot, UI |
| EST-005 | 12 | DRAFT, command recovery và revision feedback |
| EST-006 | 12 | QA và sửa lỗi nghiệm thu |
| EST-007 | 6 | Tài liệu 4 + rehearsal 2 |
| EST-008 | 12 | Contingency |
| Tổng | 96 | Capacity 100, dư 4 ngoài contingency đã tính |

Không tính lại contingency thành 24 giờ; không lấy 4 giờ dư để thêm GitHub. Planning và setup/gates là 14 giờ đầu, tương đương 1,4 ngày ở 10 giờ/ngày, phải sang ngày thứ hai. Không lập kế hoạch từng ngày tại đây; G0.4C chưa bắt đầu.

Actual effort G0.4B chưa được theo dõi bằng timesheet, không suy giờ công từ số tài liệu hoặc tool calls. 96 giờ là estimate có điều kiện, không cam kết. Gate A/B phải hiệu chỉnh nếu dependency, resource hoặc contract không đủ.

## Conditional assumptions và change control

DESIGN_PROPOSAL trong các tài liệu chuyên sâu làm cụ thể scope đã duyệt, chưa tự trở thành kết quả runtime. Trọng yếu: literal-colon route, scoped read lại existing ledger, file/envelope processing, 11-table discriminator integrity và tiêu thụ tài nguyên.

Khi thêm operation/table hoặc phát hiện cần tăng effort: ghi nguyên nhân, FR/API/DB/TC bị ảnh hưởng, giải pháp tối thiểu, delta giờ, tác động acceptance và yêu cầu duyệt nếu thay đổi sản phẩm/thời gian. Không cố giữ số đếm khi tính đúng không bảo đảm. Không bỏ guard, integrity, QA hoặc contingency để giữ tổng.

Đã chọn confirmation plan và report_sync command state trong các contracts được duyệt, không thêm chức năng quản trị mới. Chi phí nằm trong EST-004/005, có risk cần kiểm ở Gate B. Nếu adapter đọc receipt không thể dùng schema cũ thì REPLAN, không âm thầm thêm bảng UTB.

Historical v1.0 checkpoint: chưa có quyết định phát sinh. Tại v1.2, DF-DEC-009 đã USER_CONFIRMED_OPTION_B: target100h, chưa tự cắt chức năng. Technical clarifications và estimates không tự phê duyệt scope mở rộng. Bộ tài liệu này chưa được nghiệm thu riêng chỉ vì baseline đã duyệt.

## R12 — Effort checkpoint và DF-DEC-009

Historical R1 estimate: added25.5h − reused6h − replaced2.5h = net17h;96+17=113h, gồm contingency12h một lần. Planning target100h; difference13h. Actual effort UNKNOWN. R2 incremental và expansion estimates ghi riêng ở audit/tài liệu17, không nhập nhằng với R1 hoặc approved capacity.

| Decision ID | Quyết định / giới hạn | Status |
|---|---|---|
| DF-DEC-009 | Người dùng: “Tôi chọn phương án B, giữ 10 ngày mỗi ngày 10 tiếng.” Selected option B; planning horizon10days, daily capacity10h, target100h. Không tự tăng capacity hoặc cắt UPDATE_DRAFT/JSON/P0. Estimate phục vụ ưu tiên, không là lý do duy nhất loại chức năng có giá trị; không hạ quality/security/integrity/idempotency/recovery/tests | USER_CONFIRMED_OPTION_B |

Giữ8quyết định trước; không hỏi duyệt lại DF-DEC-009. Đây không phải EXPANSION-B và chưa phê duyệt connector/export/VPS. Allocation0.5h EST-006 chưa được R1 giải thích đầy đủ phải ghi ALLOCATION_UNRESOLVED, không bịa timesheet hoặc sửa số để ép100h.

## G0.4C — Approved corrections and planning baseline

DF-DEC-001–009 giữ lịch sử. Các quyết định mới sau009:

| Decision ID | User decision | Status | Boundary |
|---|---|---|---|
| DF-DEC-010 | EXPANSION-B: GitHubread-only, JiraCSV, XLSXnative, DOCX; giữ P0 | USER_CONFIRMED | APPROVED_PRODUCT_DIRECTION_P1; không tự cấp technicaldesign/grants |
| DF-DEC-011 | Xử lý F01–F05 trực tiếp tại G0.4C | USER_CONFIRMED | Chỉ correction/design/planning, khôngG0.4B-R3/runtime |
| DF-DEC-012 | 10 ngày ×10 giờ, target100h; ưu tiêncorrectness/E2E/NiFi | USER_CONFIRMED | CôngkhaiEAC/backlog; không cắtP0/P1 hoặc autoextenddeadline |

[Effort ledger](../03-implementation-plan/09_IMPLEMENTATION_BACKLOG_AND_DEPENDENCIES.md) là reforecast mới 164 h, không actual.Historical96+25.5−6−2.5=113 h, contingency12 đã gồm; EST006+1 h chỉ R10direct0.5 h có evidence, còn 0.5hALLOCATION_UNRESOLVED không bị a/cộng lần hai. DF-DEC-009 vẫn USER_CONFIRMED_OPTION_B100htarget, không nhầmEXPANSION-B.
