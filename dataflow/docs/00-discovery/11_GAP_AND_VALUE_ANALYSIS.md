# G0.3 — Gap and Value Analysis

Ngày khảo sát: 22/12/2026. Hiện trạng và giới hạn dựa trên [Evidence Register](01_SOURCE_AND_EVIDENCE_REGISTER.md); mọi đề xuất là **DESIGN_V1 / NEEDS_CONFIRMATION**, chưa là SRS, code hoặc phạm vi được duyệt. Trạng thái runtime không được suy từ sự tồn tại source.

## Khoảng trống có bằng chứng và giả thuyết

UTB giải quyết tốt task/submission/revision/report/review/permission; AI V3 bổ sung preview và diễn đạt có kiểm soát. DataFlow có giá trị ở đầu vào và chain of evidence. Chưa có phỏng vấn hay benchmark thực nghiệm ở G0.3; không khẳng định người dùng đã tiết kiệm thời gian.

| GAP ID | Mô tả | Evidence | Actor | AS-IS | TO-BE | Giải pháp | Lợi ích/KPI cần đo | Priority | Effort gói | Risk | Mức xác thực / giả định |
|---|---|---|---|---|---|---|---|---|---|---|---|
| GAP-001 | Thiếu đường ingest hoạt động ngoài được xác minh | EVD-051,032 | SV/operator | Event nội bộ, roster import riêng | CSV+JSON từ hai nguồn fixture, nguồn rõ | NiFi + staging | Tỷ lệ record đúng schema và accepted/rejected counts | P0 | S3 12h shared | Schema nguồn khác nhau | CODE: scope đã tìm; nhu cầu thực cần phỏng vấn |
| GAP-002 | Chưa lineage từng hoạt động/evidence vào câu báo cáo | EVD-002,030,044 | SV/Mentor | Narrative text, count file tổng; không event IDs ở response | Record/evidence/work/snapshot có đường truy ngược | Lineage DB + manifest | %record có source locator và trace thành công | P0 | lineage8h | Retention bytes/quyền file | CODE_VERIFIED; mức cần trace do người dùng xác nhận |
| GAP-003 | Dedup sự kiện khác dedup công việc đa nguồn | EVD-002:62–86,027 | SV/Mentor | Gom theo assignment/event signature; command ledger | Một work item liên kết nhiều evidence | Exact refs + merge proposal human | Sai gộp/không gộp so dataset nhãn; replay delta=0 | P0 | reconcile10h | False merge | CODE: thuật toán hiện tại; hiệu quả tương lai chưa đo |
| GAP-004 | Chưa có bridge identity tài khoản nguồn→case | EVD-063,087,051 | SV/operator | UTB scope có sẵn, nguồn ngoài chưa map | Immutable source ID mapping explicit | Trusted mapping + version/confirm | False auto-match=0 trong tên trùng synthetic | P0 | trong reconcile | Cross-tenant | CODE boundary; vận hành mapping cần duyệt |
| GAP-005 | Coverage thiếu/conflict nhiều nguồn chưa được diễn đạt | EVD-002:52–108 | SV/Mentor | dataComplete kiểm thiếu audit/row sai trong DB | Missing source/stale/conflict được chỉ rõ | Quality report không LLM | %lỗi được gắn đúng record/field; missing-source accuracy | P0 | S3/S5 shared | Valid schema bị hiểu là đúng sự thật | CODE; danh mục lỗi business cần phản biện |
| GAP-006 | Chưa có receipt/replay pipeline ngoài được chứng minh | EVD-051,216,218,219 | Operator | Có job app, không bằng chứng NiFi flow | Bounded retry/DLQ/receipt idempotent | NiFi+UNIQUE SQL+audit | Lost/duplicate rows sau failure injection; queue drain time | P0 | lineage8h | Replay mất content | Kiến trúc chờ runtime spike |
| GAP-007 | Nguy cơ thao tác hai hệ thống lặp | EVD-008,300 | SV/Mentor | UTB đã có draft/submit/review | DataFlow chỉ prepare/confirm; một official report | A file handoff, đích D pane sau duyệt | Số login/entry/submission, thời gian theo task | P0 | S6 14h/S7 6h shared | A còn manual copy/attachment | HYPOTHESIS cần usability test, không user pain đã đo |
| GAP-008 | Dữ liệu ngoài IT không có cấu trúc chung | EVD-005:47–52,054,300 | SV Logistics/Kinh tế/Quản trị/Kỹ thuật | Checklist vocabulary hạn chế, chưa journal ngoài | Generic activity+quantity/unit/artefact | Template đa ngành + schema | %mẫu ngành import không cần GitHub/Jira | P0 | ingest/normalize | Thay ngôn ngữ chuyên ngành | USER_CONTEXT + design, cần user ngoài IT thử |
| GAP-009 | Retention/provenance không bảo đảm truy cập lại nội dung | EVD-044,219 | SV/operator/Mentor | Metadata không đọc byte, retention vận hành chưa kiểm | Policy có raw snapshot refs/tombstone/expiry notice | Retention theo quyền; replay fallback re-ingest | %replay có content; kiểm MISSING_CONTENT | P0 | lineage+docs | PII/disk/lỗi mất nguồn | Limitation đã ghi nhận; retention cụ thể NEEDS_CONFIRMATION |
| GAP-010 | API report đóng, chưa service contract normalized evidence | EVD-030,062,082 | Integrator/SV | Browser session+CSRF, report whitelist | Versioned adapter có service auth và scoped refs | V1 file; adapter chỉ sau duyệt | Contract cases schema/scope/version/no-write pass | P2 | adapter10–16h ngoài114h | Mất quyền/overwriting report | CODE_VERIFIED; quyền API mới chưa cấp |

## Giá trị độc lập và lợi ích từng actor

**DataFlow Value Without AI:** normalize/validate theo schema, identity có xác nhận, đối soát nhiều minh chứng, record lineage, missing-source disclosure và replay idempotent vẫn hoạt động không LLM. Với doanh nghiệp độc lập, có thể dùng staging/quality/export không cần UTB; nhưng quyền xác nhận và thuật ngữ task/review phải được đặc tả riêng, chưa là thị trường đã kiểm chứng.

Sinh viên giảm nhập lại metadata bằng import, vẫn tự chịu trách nhiệm nội dung báo cáo; Mentor dự kiến xem bảng nguồn trong PDF đính kèm UTB nếu gate file đạt; giảng viên đọc dữ liệu UTB theo quyền sẵn có, chưa có reader DF P0, không mặc định được mọi evidence; Admin/operator chẩn đoán lỗi từng nguồn và replay có kiểm soát. Lợi ích này là TO-BE, chưa là kết quả đạt được.

## Quy trình thay đổi

AS-IS đã thấy: công việc UTB → internal events → Java report preview → SV sửa/lưu/nộp → Mentor nhận xét. Hoạt động ngoài chưa có đường ingest được xác minh, có thể phải nhập tay nhưng tần suất cần khảo sát. TO-BE DESIGN_V1: raw ngoài → NiFi → normalized staging → đối soát → SV confirm → package minh bạch → UTB report chính thức. Không yêu cầu Mentor duyệt thêm báo cáo DataFlow.

## Kế hoạch đo KPI — chưa có số đo

Hai nguồn nghiệp vụ độc lập mô phỏng, xuất xứ và nhãn fixture ở [Source Assessment](08_EXTERNAL_SOURCE_ASSESSMENT.md). Chọn dataset cố định có ground truth trước thử: same-work evidence, same-title different-work, mixed duplicate/new/errors, missing source window, source revision conflict và multiweek work. Ghi rõ số input occurrences, unique source versions, selected processing results và distinct work/week, không cộng conflict flags vào total.

Thiết kế before/after: cùng một nhiệm vụ tổng hợp tuần trên **cùng dataset/version**, một lượt thủ công và một lượt DataFlow; counterbalance thứ tự khi có nhiều người. Ghi task minutes, số thao tác, lỗi bỏ sót/gộp sai, trace success, confidence interval chỉ khi đủ mẫu; tối thiểu báo n người/n lượt và từng kết quả thô đã giảm PII. n hiện tại=0, chưa thử. Pilot 1–3 người nếu được đồng ý chỉ là usability sơ bộ, không suy ROI hoặc mức áp dụng UTH. Chi phí thêm 2 login/upload PDF cũng tính vào tổng task time.

Đo kỹ thuật riêng: invalid row/field recall/precision so ground truth, false merge/split, retry 3 không tăng effect, reprocess đổi version giữ lịch sử, receipt count lúc mất ACK, queue pause/drain theo TC-006, MISSING_CONTENT và current DF scope. Kết quả giả lập/fixture không là thực nghiệm trên do anh nghiệp thật. Tính giá trị triển khai độc lập chỉ là giả thuyết cần phỏng vấn; kế hoạch tài nguyên/114 h chưa khẳng định feasible 15 ngày.
