# G0.3 — Executive Summary

Discovery v1.1, cập nhật G0.3.2 ngày 22/12/2026. Hiện trạng dẫn [Evidence Register](01_SOURCE_AND_EVIDENCE_REGISTER.md). Mọi thiết kế mới là **DESIGN_V1 / NEEDS_CONFIRMATION**; chưa là SRS hoặc scope được duyệt. Test DataFlow bên dưới là dự kiến, chưa chạy.

**Đề xuất: GO_WITH_SCOPE_REDUCTION, có điều kiện về spike và capacity thực.** V1.1 ưu tiên chất lượng/truy vết minh chứng đa nguồn bằng NiFi, giữ UTB làm nơi báo cáo chính thức, không AI mới. Đây là phương án chờ người dùng duyệt và phản biện lại.

| Câu hỏi | Kết luận / bằng chứng / giới hạn |
|---|---|
| UTBridora đang làm gì? |Auth/scoped permissions, hồ sơ/placement/workspace/task, submission/revision/review, report tuần/evaluation, files/notifications; source snapshot, không khẳng định toàn bộ runtime. EVD-010–014/062–089/101–107.|
| AI đang làm gì? |7 feature roadmap, 6 feature có code theo phạm vi snapshot và AI-07 PLANNED; checklist có LLM tùy cấu hình, weekly report timeline Java local-db. G4 C/G4 C.1/G3 A.3 có source/test/reported receipts riêng, không runtime DataFlow. EVD-001–033/050/055/090–098/100/108–115.|
| Năng lực thiếu? |Chưa chứng minh external evidence ingestion/identity bridge/cross-source work reconciliation và record lineage trong phạm vi đã tìm; không suy thiếu toàn repo từ một working file. EVD-002/030/051.|
| Vì sao cần DataFlow? |Chuẩn bị dữ liệu đã chuẩn hóa, đối soát và xác nhận trước report; tách nguồn minh chứng khỏi diễn đạt AI và report workflow. GAP-001–010.|
| Vấn đề thực tế? |Nhiều xuất xứ cùng việc, lỗi định dạng/identity/coverage, khó truy nguyên/replay. Boundary code có bằng chứng, tần suất/pain/tiết kiệm thời gian còn giả thuyết cần thử.|
| Ai dùng chính? |DF_STUDENT và DF_OPERATOR được provision demo grants; DF_SERVICE nội bộ. Mentor chỉ UTB, không reviewer UI DF P0. EVD-063/064/087 và role proposal.|
| Vì sao NiFi? |Có thể thể hiện orchestration/record routing/queue/provenance/replay; Spring giữ business guard/atomic receipt/export, SQL giữ transaction/keys. Nếu chỉ upload→insert thì Spring đủ, cần REDEFINE giá trị NiFi. EVD-200–219.|
| Tích hợp UTB thế nào? |A manual handoff: PDF phụ lục dễ đọc + JSON manifest, SV tự upload PDF đúng report binding. Gate scan/quyền/Mentor mở chưa runtime. Text paste không làm WeeklyDraftTimeline nhận DataFlow. EVD-008/014/028/030.|
| Hoạt động độc lập phần nào? |2 nguồn nghiệp vụ fixture qua CSV+JSON, quality/identity/manual linking/lineage/retry/reprocess/confirm/export bằng demo grants DF; không biết tức thì UTB revoke khi thiếu adapter.|
| Có AI riêng? |Không P0; không model/gateway/SSO/AI adapter mới. Reuse workflow/Java/preview UTB theo contract hiện có; adapter evidence tự động P2 sau nhu cầu/grant rõ.|
| Khả thi 15 ngày? |Forward estimate khuyến nghị 114 h, rút 100 h, extended 142 h.114 h có 18 h QA/docs+14 hbuffer; 3 UI, 2 NiFiPG, 10 logicaltables, 5 P0 DF API families. H_used/capacity/ngày còn lại UNKNOWN nên chưa thể cam kết 15 ngày.|
| Có nên phát triển tiếp? |Có điều kiện hai nguồn fixture thực sự khác xuất xứ nghiệp vụ, NiFi spike đạt và người dùng duyệt capacity/rules/handoff. Không claim ROI/áp dụng UTH; nếu NiFi fail hoặc chỉ xây lại report/checklist thì REDEFINE.|

## V1.1 thay đổi gì so với đề xuất v1.0?

Giữ 2 nguồn nghiệp vụ mô phỏng có cùng work reference: journalCSV+repoactivityJSON (CNTT) hoặc journalCSV+warehouseexecution JSON (Logistics). CSV/JSON là định dạng, không tự là hai nguồn. Giữ exact-reference/manual links, source/result/snapshot immutable, row/field errors, Spring atomic records+receipt, versioned reprocess và bounded NiFi queue/recovery. Giảm 4→3 UI, 3→2 NiFiPG vì PIPE-007 xuất ở backend; model 9→10 bảng logic, API-105console hoãn và thêm API-109 nội bộ (9 family đề xuất tổng, 5 P0). XLSX và live GitHub P1 có giờ riêng, không nằm 114 h.

PDF phụ lục có activity/source/locator/revision/capturedAt/limitations, JSON dành cho máy. Student confirm khác DN đã kiểm chứng. Chưa kiểm end-to-end upload/scan/Mentor open; nếu gate không đạt, giảm lợi ích Mentor xuống gói SV chuẩn bị, không tự thêm pane/public link/SSO/API UTB. Sinh viên vẫn 2 login khi dùng cả hai hệ thống, Mentor 1 UTB nếu handoff đạt; chi phí thao tác phải đo.

## Chưa được chứng minh / trạng thái bàn giao

15 hash sai định dạng đã phục hồi với byte đối chiếu (14 file hiện tại, 1 bản lưu lịch sử); 78 fingerprint còn lại chỉ kiểm định dạng ở G0.3.2. EVD-033 working hiện tại drift so snapshot lịch sử, không sửa source hoặc suy toàn AI unchanged.93 source links ngoài ZIP không chứa source bytes. CộtM/C/W thiếu evidence được giữ UNKNOWN, không dùng GitHub main để chứng minh dirtyAI.

NiFi installedversion/NAR/RAM/disk/benchmark chưa kiểm; không runtime/DB/provider/API nghiệp vụ trong G0.3.2. Mermaid parser/render NOT VERIFIED. V2 gốc chưa xác minh, phỏng vấn/ROI và actual time UNKNOWN. R01–R12 được xử lý ở cấp tài liệu, thiết kế/test runtime vẫn NEEDS_VERIFICATION; 23 decision NEEDS_CONFIRMATION, independentre-review PENDING. Đọc [NiFi](09_NIFI_FEASIBILITY_AND_PIPELINES.md),[Overlap](10_FEATURE_OVERLAP_MATRIX.md),[Scope](15_MVP_SCOPE_AND_ESTIMATION.md),[Decisions](18_DECISION_REGISTER.md),[Audit](20_G03_AUDIT_RESULT.md).
