# UTB DataFlow — G0.4C implementation planning

| Thuộc tính | Giá trị |
|---|---|
| Document ID | C-DOC-00 |
| Version / date | G0.4C v1.0 / 23/12/2026 |
| Status | PLANNING_BASELINE; application implementation NOT_STARTED; runtime NOT_RUN |
| Baseline | G0.4B-R2 v1.2, 19 nguồn đã đối chiếu SHA-256; branch feature/utb-dataflow, HEAD e5b2cc25ab62a050882fee15291412c9a5ab6f0f |
| Related | [Điều hướng](README.md), [Backlog chuẩn](09_IMPLEMENTATION_BACKLOG_AND_DEPENDENCIES.md), [Audit](13_G04C_PLANNING_AUDIT_RESULT.md) |

## Kết quả và phạm vi

G0.4C hoàn tất phần hiệu chỉnh thiết kế và lập kế hoạch. Bộ bàn giao gồm 15 tài liệu mới; 14 tài liệu đặc tả được cập nhật đúng whitelist. Không khảo sát lại Discovery. Trước khi sửa, 19 tài liệu v1.2 đều khớp SHA-256 của bộ đã đóng gói.

DF-DEC-010–012 ghi nhận ba phê duyệt mới: hướng sản phẩm EXPANSION-B, xử lý F01–F05 và target 10 ngày × 10 giờ. Quyền này chưa cho phép thực thi G1. Application implementation: NOT_STARTED; runtime/tests: NOT_RUN. Không tạo ZIP.

## Mục lục

1. [README.md](README.md)
2. [00_APPROVED_IMPLEMENTATION_BASELINE.md](00_APPROVED_IMPLEMENTATION_BASELINE.md)
3. [01_G04B_FINAL_CORRECTIONS.md](01_G04B_FINAL_CORRECTIONS.md)
4. [02_SOURCE_REUSE_AND_CHANGE_IMPACT.md](02_SOURCE_REUSE_AND_CHANGE_IMPACT.md)
5. [03_TARGET_ARCHITECTURE_AND_ENVIRONMENT.md](03_TARGET_ARCHITECTURE_AND_ENVIRONMENT.md)
6. [04_BACKEND_DATABASE_AND_API_PLAN.md](04_BACKEND_DATABASE_AND_API_PLAN.md)
7. [05_NIFI_IMPLEMENTATION_PLAN.md](05_NIFI_IMPLEMENTATION_PLAN.md)
8. [06_FRONTEND_UI_UX_IMPLEMENTATION_PLAN.md](06_FRONTEND_UI_UX_IMPLEMENTATION_PLAN.md)
9. [07_EXPANSION_B_INTEGRATION_PLAN.md](07_EXPANSION_B_INTEGRATION_PLAN.md)
10. [08_DETAILED_10_DAY_ROADMAP.md](08_DETAILED_10_DAY_ROADMAP.md)
11. [09_IMPLEMENTATION_BACKLOG_AND_DEPENDENCIES.md](09_IMPLEMENTATION_BACKLOG_AND_DEPENDENCIES.md)
12. [10_PHASE_GATES_AND_CODEX_HANDOFF.md](10_PHASE_GATES_AND_CODEX_HANDOFF.md)
13. [11_TEST_EXECUTION_AND_ACCEPTANCE_PLAN.md](11_TEST_EXECUTION_AND_ACCEPTANCE_PLAN.md)
14. [12_DEMO_AND_DEFENSE_PLAN.md](12_DEMO_AND_DEFENSE_PLAN.md)
15. [13_G04C_PLANNING_AUDIT_RESULT.md](13_G04C_PLANNING_AUDIT_RESULT.md)

Thứ tự đọc: 00 → 01 → 02 → 03 → 09 → 08 → các kế hoạch chuyên môn 04–07 → 10 → 11–12 → 13. Registry task/effort/dependency chuẩn ở 09; daily allocation ở 08; correction chuẩn ở 01; source evidence và file impact ở 02. Không sao chép lại toàn bộ SRS.

## Tiến độ

| Nhóm | Trạng thái |
|---|---|
| Preflight/source | Đúng worktree/branch/HEAD; targeted survey 44 file source/config/test |
| F01–F02 | Đã sửa thiết kế ACK byte guard và authorized receipt-first replay; runtime NOT_RUN |
| F03–F04 | Đã phân biệt 18 tình huống transport/DB và đánh giá discovery/producer contract; runtime NOT_RUN |
| F05 | Giữ 0,5 giờ ALLOCATION_UNRESOLVED vì chưa đủ bằng chứng, không bịa hoặc cộng lại |
| Scope/backlog | 82 task, 10 phase; giữ toàn bộ P0 và bốn P1 đã duyệt |
| Schedule | 100 giờ đã xếp; point estimate 164 giờ; remaining backlog 64 giờ |
| Static QA | Kết quả và giới hạn tại audit 13; gate runtime không được tự đánh PASS |
| G1 | Planning ready để review; USER_APPROVAL_FOR_G1 PENDING; chưa thực thi |

## Baseline và giới hạn

Worktree D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow; branch feature/utb-dataflow; HEAD e5b2cc25ab62a050882fee15291412c9a5ab6f0f. Không đọc source/Git của worktree AI. Không tuyên bố toàn bộ AI worktree không đổi vì phiên khác có thể đang phát triển.

Core vẫn gồm 10 API operations, 11 logical DF tables, 2 Process Groups, 18 processor instances/10 types, 8 UI components và 12 P0 actions. Bốn P1 đã được duyệt hướng phát triển; technical contracts, schema extensions và grants vẫn cần gate phù hợp.

100 giờ gồm 88 giờ P0 và 12 giờ dự phòng. Backlog còn 23 giờ P0 và 41 giờ P1. Không cam kết full Gate E trong 10 ngày; không cắt scope hoặc tự đổi deadline. Estimate có độ tin cậy LOW, actual effort và remaining capacity chưa có timesheet để xác minh.

## Chuyển phiên và bước tiếp theo

Đọc README/00/01/09 và audit 13; kiểm tra source fingerprint trước patch. Tiếp tục task nhỏ nhất được cấp quyền, không khảo sát lại toàn repository hoặc mở AI/secret.

G1 cần independent review và explicit user authorization cho application writes, build/tests, owned runtime probes. Khi được duyệt, bắt đầu DF-G1-T001, rồi G1A/G1B theo tài liệu 10. G0.4C dừng ở tài liệu; không chạy G1, Git mutation, Docker, database, NiFi hoặc deployment.
