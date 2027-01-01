# G7 — Task mapping và điều kiện nghiệm thu

Nguồn chuẩn: [P09](../../../03-implementation-plan/09_IMPLEMENTATION_BACKLOG_AND_DEPENDENCIES.md), [P06](../../../03-implementation-plan/06_FRONTEND_UI_UX_IMPLEMENTATION_PLAN.md), [P10](../../../03-implementation-plan/10_PHASE_GATES_AND_CODEX_HANDOFF.md), [P11](../../../03-implementation-plan/11_TEST_EXECUTION_AND_ACCEPTANCE_PLAN.md), [SRS](../../../02-specification/03_SOFTWARE_REQUIREMENTS_SPECIFICATION.md), [RTM](../../../02-specification/15_REQUIREMENTS_TRACEABILITY_MATRIX.md), [S14](../../../02-specification/14_TEST_SPECIFICATION_AND_ACCEPTANCE.md).

Baseline source dbb2a25; G7 chưa thực thi. Bảng registry và trace dưới đây trích đúng5 dòng tương ứng P09, không thêm/xóa dependency. NOT_STARTED/NOT_RUN là trạng thái thiết kế G7 còn đúng, không phủ nhận Gate B G6 mới hơn.

## Registry5 task —10 giờ estimate P0

| Task | Phase | Priority | Owner | Nội dung | Giờ | Dependency | Allocation | Trạng thái |
|---|---|---|---|---|---|---|---|---|
| DF-G7-T001 | G7 | P0 | UI | Overview/evidence states + scoped refresh | 2 | DF-G6-T006, DF-G1-T004 | Day09 | NOT_STARTED |
| DF-G7-T002 | G7 | P0 | UI | Decisions/report/handoff handlers | 2 | DF-G7-T001 | Day09 | NOT_STARTED |
| DF-G7-T003 | G7 | P0 | QA | Core E2E Gate C and desktop smoke | 2 | DF-G7-T002 | Day09 | NOT_STARTED |
| DF-G7-T004 | G7 | P0 | UI | Keyboard/focus and all viewport states | 2 | DF-G7-T003 | REMAINING_BACKLOG | NOT_STARTED |
| DF-G7-T005 | G7 | P0 | QA | All UI negative/reopen/session regression | 2 | DF-G7-T004 | REMAINING_BACKLOG | NOT_STARTED |

T004/T005 ở REMAINING_BACKLOG, không được giấu bằng chỉ làm3 task Day09. Packaging/learning không có actual timesheet ở đây; không coi estimate là deadline ép PASS.

## Traceability chuẩn P09

| Task | FR/NFR | API | Database | Pipeline/UI | Planned tests/evidence | Acceptance gốc |
|---|---|---|---|---|---|---|
| DF-G7-T001 | DF-FR-012, DF-FR-027, DF-FR-029; DF-NFR-010, DF-NFR-011, DF-NFR-013 | DF-API-001, DF-API-005, DF-API-002, DF-API-003, DF-API-004 | DF-DB-001, DF-DB-003, DF-DB-004, DF-DB-005, DF-DB-006, DF-DB-007, DF-DB-008, DF-DB-010, DF-DB-011 | DF-PIPE-002, DF-PIPE-001; DF-UI-001, DF-UI-003, DF-UI-008 | DF-TC-049, DF-TC-058, DF-TC-046, DF-TC-052, DF-TC-056, DF-TC-068, DF-TC-015, DF-TC-059, DF-TC-071, DF-TC-072; unit+contract/IT report, sanitized request/DB/audit diff; NOT_RUN | Three timestamps/coverage chuẩn,table/drawer không lộraw ngoài quyền |
| DF-G7-T002 | DF-FR-009, DF-FR-010, DF-FR-011, DF-FR-013, DF-FR-014, DF-FR-015, DF-FR-016, DF-FR-017, DF-FR-018, DF-FR-019, DF-FR-029; DF-NFR-010 | DF-API-001, DF-API-002, DF-API-005, DF-API-007, DF-API-003, DF-API-006, DF-API-008, DF-API-004 | DF-DB-004, DF-DB-005, DF-DB-006, DF-DB-007, DF-DB-008, DF-DB-010, DF-DB-001, DF-DB-002, DF-DB-011 | DF-PIPE-002; DF-UI-002, DF-UI-003, DF-UI-004, DF-UI-005, DF-UI-006, DF-UI-008 | DF-TC-052, DF-TC-053, DF-TC-054, DF-TC-055, DF-TC-056, DF-TC-057, DF-TC-059, DF-TC-060, DF-TC-015, DF-TC-019, DF-TC-034, DF-TC-061, DF-TC-062, DF-TC-063, DF-TC-004, DF-TC-005, DF-TC-014, DF-TC-064, DF-TC-036, DF-TC-037, DF-TC-065, DF-TC-071, DF-TC-072, DF-TC-084; unit+contract/IT report, sanitized request/DB/audit diff; NOT_RUN | 12actions handlers,state400/409/503 giữ input, serverkeyrecovery. Kiểm tra luồng bàn phím và focus cơ bản. Bài đầy đủ DF-TC-086 thuộc DF-G7-T004 |
| DF-G7-T003 | DF-FR-020, DF-FR-021, DF-FR-022, DF-FR-023, DF-FR-024, DF-FR-029; DF-NFR-010, DF-NFR-011, DF-NFR-014 | DF-API-004, DF-API-008, DF-API-001, DF-API-005, DF-API-002, DF-API-003 | DF-DB-011, DF-DB-010, DF-DB-008 | N/A; DF-UI-007, DF-UI-008 | DF-TC-001, DF-TC-002, DF-TC-004, DF-TC-003, DF-TC-007, DF-TC-005, DF-TC-006, DF-TC-012, DF-TC-011, DF-TC-013, DF-TC-016, DF-TC-066, DF-TC-008, DF-TC-009, DF-TC-010, DF-TC-017, DF-TC-015, DF-TC-059, DF-TC-071, DF-TC-072, DF-TC-085; unit+contract/IT report, sanitized request/DB/audit diff; NOT_RUN | 2 nguồn →confirm→DRAFT→submit→review→feedback, NiFi thật. Bằng chứng demo sớm. Gate C cần đủ bằng chứng Gate A/B và các ca bắt buộc thuộc Gate C |
| DF-G7-T004 | DF-FR-029; DF-NFR-011, DF-NFR-012 | DF-API-001, DF-API-002, DF-API-003, DF-API-004 | DF-DB-008, DF-DB-011 | N/A; DF-UI-008 | DF-TC-015, DF-TC-059, DF-TC-071, DF-TC-072, DF-TC-085, DF-TC-086; unit+contract/IT report, sanitized request/DB/audit diff; NOT_RUN | 1366×768/1920×1080; focusreturn, labels, keyboard, contrast đo |
| DF-G7-T005 | DF-FR-015, DF-FR-019, DF-FR-029; DF-NFR-004, DF-NFR-008, DF-NFR-010 | DF-API-002, DF-API-007, DF-API-001, DF-API-003, DF-API-004, DF-API-005, DF-API-008 | DF-DB-001, DF-DB-002, DF-DB-006, DF-DB-007, DF-DB-008, DF-DB-011, DF-DB-010 | DF-PIPE-002; DF-UI-006, DF-UI-008 | DF-TC-015, DF-TC-060, DF-TC-034, DF-TC-036, DF-TC-037, DF-TC-061, DF-TC-065, DF-TC-059, DF-TC-071, DF-TC-072, DF-TC-084; unit+contract/IT report, sanitized request/DB/audit diff; NOT_RUN | Logout clears sensitive state;refresh/tabclose/sessionexpiry không lostauthority |

Các API005–008 trong mapping là private hops do gateway thực hiện, không cấp browser quyền gọi chúng. DB001=source_connection,002=source_identity,003=ingestion_batch,004=source_record,005=processing_result,006=work_item,007=work_evidence,008=confirmed_weekly_snapshot,010=audit_log,011=report_sync. Không tạo DB/table mới cho UI để né ownership.

## Source hiện có và phần phải phát triển

| Task | Hiện có | Công việc thực hiện trên Duy | Evidence / điều kiện nhận |
|---|---|---|---|
| T001 | Route/shell4 trạng thái; API001/005, coverage/current selection/commands | Typed reads, scoped native context/tuần,3 timestamp, counters, source states, evidence table/drawer, refresh/abort/empty/error; không dump raw JSON | Network thực đúng native; role/revoke/scope switch; ảnh2 viewport; DTO/source pins; không raw trái quyền |
| T002 | PREVIEW/CONFIRM G5; durable003/004 G6; native reports UI/API | Decision editor/links/resolve/exclude/RESTORE, server projection, confirm/handoff bar, explicit UPDATE, pending/recovery, native deep-link, feedback/history |12 P0 actions có handler+feedback; giữ proposal400/409/503; cùng key/binding; native effects/SQL/audit thật |
| T003 | Gate B G6 và1 login origin, chưa UI E2E G7 | Browser từ2 nguồn→CONFIRM→DRAFT→native submit/review→refresh/history; real2 app/2 DB; nêu rõ input factory | Early UI/API demo có thể PASS phạm vi nhỏ; **full T003/Gate C cần actual NiFi + Gate A/B và mandatory proof** |
| T004 | Native/shared controls và scoped CSS, chưa browser proof G7 | Keyboard confirm flow, drawer focus trap/Escape/return, accessible labels/errors, đo contrast, zoom,2 desktop sizes Chromium/Firefox có sẵn | DF-TC-085/086; screenshot/measurement/console/network; không tự gắn certification hoặc mobile coverage |
| T005 | Unit/contract bảo mật G6, command read seam | Negative400/401/403/404/409/422/429/503/202, close/reopen, revoke/session, two tabs, lost connection, no duplicated write | Realbrowser+real services cho runtime claims; logs lọc, effects/fingerprint trước/sau, source pin cuối |

**Contract gaps phải ghi rõ:** report/history001 cần limit≤20; shared client chưa parse nested error/202 đúng; drawer chưa đủ filename/excerpt/full decision history (H10/H11, xem [API](04_G7_API_AND_UI_CONTRACT.md)). C02 đã được chủ dự án tạm hoãn để ưu tiên core UI/demo bằng API hiện có. Không giảm AC hoặc fabricate label/history; chưa cho phép tự sửa backend, phần read enrichment vẫn cần CR riêng ngoài G7 UI thuần.

## PASS / PARTIAL / BLOCKED

- PASS từng task chỉ khi dependency đã đạt đúng phạm vi và toàn AC liên quan có bằng chứng source cuối; mock/unit không thay integration/browser/NiFi.
- PARTIAL khi đã có chức năng/evidence hữu ích nhưng còn mandatory proof hoặc trường dữ liệu đọc chưa được cung cấp. Ghi chính xác ca/FR/UI/TC còn thiếu.
- BLOCKED đúng thao tác không thể làm an toàn: thiếu source bắt buộc, thay đổi DEV vượt phạm vi C01 đã duyệt mà chưa có CR, TLS/ownership/grant sai. Theo RAM R2 đã duyệt cho máy Duy 16 GB, thiếu dự toán, Available≤5%, swap đang dùng hoặc thiếu metric chỉ là RAM_WARNING/UNKNOWN, không tự chặn bước hay toàn phiên. Chỉ BLOCKED_RAM cho đúng bước có lỗi tài nguyên thực tế sau khi đã thử phương án nhẹ hơn an toàn; tiếp tục phần độc lập và quay lại phần còn thiếu, không bỏ test hay hạ AC.
- Security/data-integrity regression là FAIL cần sửa; không đổi assertion/expected/skip thành pass.
- G6-T007 deferred không được thêm thành dependency G7-T001. G3 đóng băng không ngăn phát triển UI/API, nhưng không được nâng Gate A/C.
- Dependency T004→T003 và T005→T004 giữ nguyên. Có thể hiện thực/kiểm thử độc lập T004/T005 khi T003 bị Gate A chặn; ghi TECHNICAL_EVIDENCE_AVAILABLE / TASK_PARTIAL_DEPENDENCY_PENDING, không giả prerequisite full PASS.

## 12 actions và states tối thiểu

Theo đúng12 actions S12: Làm mới dữ liệu; Xem chi tiết; Link thủ công; Giải quyết mâu thuẫn; Loại khỏi báo cáo; Khôi phục lựa chọn; Xem trước; Xác nhận; Chuyển bản nháp; Mở UTBridora; Cập nhật phản hồi; Đối soát lệnh cũ. UPDATE_DRAFT là variant có guard của handoff, không phải cách tự đổi số12. DOCX là P1, không thêm vào12.

Chỉ sinh viên đúng scope sử dụng DF decisions/handoff; Mentor dùng native report/review. READ không ngầm cấp submission_write. Hiển thị tiếng Việt, workRef/title và organization/student labels từ nguồn có quyền; UUID kỹ thuật chỉ dùng internal binding. Scope/logout/revoke xóa dữ liệu nhạy cảm, proposal không được sống lại dưới tài khoản khác.

Desktop1366×768/1920×1080; zoom đo ít nhất100%/125%/150% như bộ kỹ thuật bổ sung, không tự biến thành ngưỡng SRS mới. Contrast text≥4.5:1 theo NFR012; bảng scroll nội bộ; drawer đóng trả focus đúng phần tử, lỗi cạnh input. Giữ CSS responsive cũ, không làm mobile mới.

## Hồ sơ Duy phải trả

- Report từng task/dependency/AC và technical-vs-full status; FR/NFR/API/UI/DB/TC mapping cuối.
- Browser results phân biệt fixture/UI+2backend+2 DB/NiFi, console/network đã lọc; không HAR/cookie/token thô.
- Migration validate/no-op, target UUID/account/TLS, source Git/raw hashes theo checkout; DB sentinel/delta/effect counts trước/sau.
- Scoped CREATE/UPDATE/submit/review/revision/manual/lostACK/reopen cases; đo duplicates/unauthorized effects trong phạm vi, không universal proof.
- Resource samples có sẵn/caps/OOM/swap/UNKNOWN, RAM_WARNING và tiến độ/giảm tải/retry; tách cảnh báo khỏi kết quả test, ca đủ AC vẫn có thể PASS dưới mốc 5%. Giữ nguyên lỗi thật/NOT_RUN và kiểm lại ca bị ảnh hưởng sau khôi phục; lifecycle stop giữ data, demo runbook/rehearsal, unresolved CR và ca còn thiếu.
- Summary riêng UI_API_DEMO_READY, G7_TASK_ACCEPTANCE, GATE_C; không tuyên bố toàn dự án PASS.

Đọc [demo](06_G7_DEMO_SCENARIO.md) và [prompt](G7_CODEX_PROMPT_DEV_DUY.md). Gate C còn chờ Gate A của G3 và luồng NiFi thật; không tự chạy R2/G8/G9/G10 để đóng gate.
