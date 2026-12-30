# Approved implementation baseline

| Thuộc tính | Giá trị |
|---|---|
| Document ID | C-DOC-01 |
| Version / date | G0.4C v1.0 / 23/12/2026 |
| Status | PLANNING_BASELINE; application implementation NOT_STARTED; runtime NOT_RUN |
| Baseline | G0.4B-R2 v1.2, 19 nguồn đã đối chiếu SHA-256; branch feature/utb-dataflow, HEAD e5b2cc25ab62a050882fee15291412c9a5ab6f0f |
| Related | [Điều hướng ](README.md), [Backlog chuẩn ](09_IMPLEMENTATION_BACKLOG_AND_DEPENDENCIES.md), [Audit](13_G04C_PLANNING_AUDIT_RESULT.md) |

## Quyết định và thứ tự hiệu lực

G0.4C được người dùng duyệt cho chỉ nh tài liệu và lập kế hoạch. Chưa có quyền chạy G1. Quy tắc hiệu lực: correction G0.4C trong [01](01_G04B_FINAL_CORRECTIONS.md) thay phần v1.2 xung đột; nội dung v1.2 không xung đột giữ nguyên. ZIP v1.2 là bằng chứng lịch sử bất biến.

| Decision ID | Nội dung | Trạng thái | Tác động |
|---|---|---|---|
| DF-DEC-010 | EXPANSION-B product direction: Giữ P0; GitHub read-only, Jira CSV, XLSX native, DOCX là APPROVED_PRODUCT_DIRECTION_P1; technical contracts/grants chưa được tự động duyệt | USER_CONFIRMED | Áp dụng planning; không cấp runtime/credential |
| DF-DEC-011 | F01–F05 direct correction: Hiệu chỉ nh trực tiếp tại G0.4C; không G0.4B-R3 | USER_CONFIRMED | Áp dụng planning; không cấp runtime/credential |
| DF-DEC-012 | 10-day planning and capacity: Target100h, không tự cắt P0/P1 hoặc tăng deadline; backlog và EAC côngkhai | USER_CONFIRMED | Áp dụng planning; không cấp runtime/credential |

DF-DEC-001–009 không ghi đè. DF-DEC-009 vẫn USER_CONFIRMED_OPTION_B (capacity), không đồng nghĩa EXPANSION-B (product). ARCH-B2 + AUTH-D giữ UTB session/CSRF, native writer và DB riêng của DF.

## Scope có trách nhiệm rõ ràng

| Priority | Phạm vi | Trạng thái triểnkhai / thay đổi |
|---|---|---|
| P0 | DF-FR-001–030 và DF-NFR-001–014; CSV+JSON, quality, reconciliation, decisions, immutable snapshot, CREATE/UPDATE DRAFT, recovery, native submit/review/revision và feedback; NiFi thật | APPROVED; NOT_STARTED; không cắt requirement |
| P1 | GitHub REST read-only, Jira CSV, XLSX native, DOCX | APPROVED_PRODUCT_DIRECTION_P1; technical proposals ở [07](07_EXPANSION_B_INTEGRATION_PLAN.md); gate riêng trước triểnkhai |
| P2 | Jira REST, XLSX export, AI riêng, business replay console DF-FR-031, SSO mới, VPS/production, đa repository/tự động submit | DEFERRED; không mandatory trong 100 h; không có task P0 trá hình |

DF-FR-032 từng DEFERRED ở v1.2: chỉ bốn chức năng P1 ở trên được nâng trạng thái hướng phát triển, không kéo toàn bộ nhóm mở rộng vào scope. Requirements con C-P1-REQ-001–004 là planning requirements; không biến API/table extension thành P0 đã duyệt.

## Capacity và uncertainty

Nguồn effort duy nhất là task registry [09](09_IMPLEMENTATION_BACKLOG_AND_DEPENDENCIES.md). Point estimate: P0 implementation+embedded QA111 h, P1 41 h, contingency12h =164 h. Xếp lịch 100 h gồm 88 h P0 và 12 h reserve. Remaining64 h gồm 23 h P0+41 h P1; không có deadline mới được tự phê duyệt. Lịch10 ngày là target cho một developer có Codex, không cam kết toàn bộ approved scope xong.

Historical R1:96+25.5−6−2.5=113 h ( đã gồm 12 h contingency). R2 conditional incremental2–6 h có overlap UNKNOWN. Reforecast G0.4C P0 point123 h gồm reserve12 =113+4hR2 assumption+6hcorrection/runtime risk allowance; phân bổ này là ước lượng mới có chủ đích, không bằng chứng actual. P1point41 nằm trong range30–52 h. Không cộng113,2–6 và 164 thành tổng mới. Actual effort/timesheet/remaining capacity UNKNOWN. F05 còn 0.5 h lịch sử chưa giải thích; không tính lại vào 164 h.

## Change control

C-P1-API-* và C-P1-DB-* là namespaces PROPOSED, không tăng10API/11table P0. GateA có thể thay NiFi transport strategy nếu proof thất bại; phải cập nhật processor inventory, tests và estimate cùng lần review. Không tự mua tên miền, cấp grants, dùng AI worktree hoặc đổi deadline.

Điểm cần chốt sau review: technical schema/locators P1, cache/listing strategy đúng bản NiFi, download contract, storage/checkpoint extension và resource budget. Các phê duyệt sản phẩm/capacity nêu trên không hỏi lại.

## Bổ sung G3A-FIX03 — cửa sổ replay receipt, 26/12/2026

<a id="g3a-fix03-receipt-policy"></a>

**G3A-FIX03-DEC-001 · USER_CONFIRMED.** Nguồn: yêu cầu người dùng “G3A-FIX03 — Receipt hết hạn logic 14 ngày”, ngày 26/12/2026. Quyết định này thay phần chưa xác định TTL/biểu diễn expiry tại FIX02 và phương án configurable TTL từng được đề xuất nhưng chưa duyệt. Không thay hoặc tái sử dụng mã DF-DEC cũ.

Áp dụng cho PREPARE/API-009 (kể cả committed file-error/empty) và CHUNK/API-010: `expiresAt = committed_at + Duration.ofDays(14)`, cố định 14 × 24 giờ theo UTC. `committed_at` bất biến được persist cùng transaction receipt; không phải phép đo thời điểm vật lý ACK COMMIT. DATETIME(6) được đọc thành LocalDateTime và gắn UTC, Clock server được inject; so sánh ở microsecond: `now < expiresAt` còn hạn, `now >= expiresAt` hết hạn. Không có TTL từ config/request/connection hoặc clock từ header; replay không gia hạn. Timestamp thiếu/hỏng/out-of-range fail-closed theo lỗi integrity hiện hành, không thay bằng now.

Sau current authentication/authority, parent ROOT/run locks và immutable key/binding/hash/proof checks, receipt hết hạn trả **409 DF_MISSING_CONTENT, reason RECEIPT_EXPIRED, retryable=false**, không cached success body. Còn hạn giữ original response theo hợp đồng; riêng PREPARE successful replay vẫn200, durable file-error replay422. Không tạo lại effect/run/raw/generation/receipt, không ghi audit/counter/access timestamp và không sửa row/body/key/hash/committed_at/version. Receipt có hạn riêng, không phụ thuộc thời điểm batch COMPLETE hoặc replay generation mới.

MANIFEST_CHECK không replay receipt và không có TTL này. PREPARE receipt hết hạn không tự cấm một CHUNK mới chưa nhận; slot khác/current run vẫn theo eligibility và current guards hiện hành. Logical expiry không là run enum/coverage mới. Giữ nguyên V1–V3/CHECK/schema, không thêm marker/backfill/purge/tombstone. Purge và races retention sâu vẫn DF-G3-T010, NOT_RUN. Đây là chính sách dựa trên Clock tin cậy, chưa có marker bất khả đảo hoặc bằng chứng chống host clock rollback. Thay cửa sổ sau này cần quyết định/versioning riêng.

Nghiệm thu reader C-F02-05 thuộc T004, xem [P11](11_TEST_EXECUTION_AND_ACCEPTANCE_PLAN.md#g3a-fix03-expiry-tests) và [evidence G3A](../04-implementation-evidence/G3A/VERIFICATION.md). Không đổi 82 task/100 dependency edges, priority/estimate164h/target100h/PRE01 hoặc trạng thái global root/gate.
