# G0.3 — UTBridora / UTB DataFlow Discovery v1.1

Cập nhật G0.3.2 ngày 22/12/2026. Mục tiêu: khảo sát source và chuẩn bị đầu vào phản biện G0.4/SRS/kế hoạch, **chưa viết SRS chính thức hoặc code ứng dụng**. Tiếp tục bằng chứng G0.3/G0.3.1, xử lý R01–R12 của Independent Review v1.0; không bắt đầu lại discovery.

## Workspace và revision

- DataFlow: `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow`, branch `feature/utb-dataflow`, baseline/HEAD được kiểm `e5b2cc25ab62a050882fee15291412c9a5ab6f0f`.
- AI read-only: `utbridora-t1-full-foundation`; branch/HEAD snapshot lịch sử `feature/ai-plan-research-20261220` / `31dd38dfedada2aad895338b2126de8e8c190622`. G0.3.2 không chạy Git AI, không khẳng định HEAD/source toàn AI còn nguyên. EVD-033 có drift được ghi riêng.
- MAIN_CURRENT là origin/main local tại khảo sát gốc, chưa fetch; không khẳng định remote mới nhất. Chỉ chỉnh 22 Markdown trong discovery; ngoại lệ output được người dùng chỉ định là ZIPv1.1, giữ ZIPv1.0.

## Trạng thái công việc

| Nhóm | Trạng thái tài liệu | Kết quả / giới hạn |
|---|---|---|
| G0.3 Batch 1 hiện trạng |Hoàn thành snapshot có giới hạn|12 nhóm module, 30 CAP, 7 AI, roles/evidence; không khảo sát lại toàn source|
| Batch 2 integration/NiFi |Cập nhật v1.1|42 API hiện có, 9 family đề xuất(5 P0), 20 bảng UTB/10 logicDF, 7 logicalPIPE/2 NiFiPG P0|
| Batch 3 overlap/product |Cập nhật v1.1|40 FEAT có evidence đúngM/C/W, 10 gap, 4 kiến trúc, 6 screen(3 P0), 10 scenarios|
| Batch 4 requirements/plan |Cập nhật v1.1|28 requirements, 12 rules, 16 TC, 25 risk/23 decision; 100/114/142 h forward estimate|
| G0.3.1 reviewpackage |Lịch sử v1.0 được giữ|QA cũ bỏ sót 15 hash, đính chính tạiG0.3.2; không nâng thành independentapproval|
| G0.3.2 R01–R12 |Documentation QA PASS; chuẩn bị gói phản biện|Disposition/kết quả kiểm thực ở Audit Result; runtime NOT RUN, approvalPENDING|

## Mục lục — 21 tài liệu còn lại

- [00_EXECUTIVE_SUMMARY.md](00_EXECUTIVE_SUMMARY.md)
- [01_SOURCE_AND_EVIDENCE_REGISTER.md](01_SOURCE_AND_EVIDENCE_REGISTER.md)
- [02_UTBRIDORA_ARCHITECTURE_AUDIT.md](02_UTBRIDORA_ARCHITECTURE_AUDIT.md)
- [03_BUSINESS_CAPABILITY_AUDIT.md](03_BUSINESS_CAPABILITY_AUDIT.md)
- [04_AI_FEATURE_AUDIT.md](04_AI_FEATURE_AUDIT.md)
- [05_ROLE_PERMISSION_MATRIX.md](05_ROLE_PERMISSION_MATRIX.md)
- [06_API_INTEGRATION_AUDIT.md](06_API_INTEGRATION_AUDIT.md)
- [07_DATABASE_AND_DATA_MAPPING.md](07_DATABASE_AND_DATA_MAPPING.md)
- [08_EXTERNAL_SOURCE_ASSESSMENT.md](08_EXTERNAL_SOURCE_ASSESSMENT.md)
- [09_NIFI_FEASIBILITY_AND_PIPELINES.md](09_NIFI_FEASIBILITY_AND_PIPELINES.md)
- [10_FEATURE_OVERLAP_MATRIX.md](10_FEATURE_OVERLAP_MATRIX.md)
- [11_GAP_AND_VALUE_ANALYSIS.md](11_GAP_AND_VALUE_ANALYSIS.md)
- [12_ARCHITECTURE_OPTIONS.md](12_ARCHITECTURE_OPTIONS.md)
- [13_UI_UX_AND_SCREEN_INVENTORY.md](13_UI_UX_AND_SCREEN_INVENTORY.md)
- [14_END_TO_END_SCENARIOS.md](14_END_TO_END_SCENARIOS.md)
- [15_MVP_SCOPE_AND_ESTIMATION.md](15_MVP_SCOPE_AND_ESTIMATION.md)
- [16_SRS_INPUT_AND_TRACEABILITY.md](16_SRS_INPUT_AND_TRACEABILITY.md)
- [17_RISK_REGISTER.md](17_RISK_REGISTER.md)
- [18_DECISION_REGISTER.md](18_DECISION_REGISTER.md)
- [19_IMPLEMENTATION_PLAN_INPUT.md](19_IMPLEMENTATION_PLAN_INPUT.md)
- [20_G03_AUDIT_RESULT.md](20_G03_AUDIT_RESULT.md)

## Quy ước / thứ tự đọc

EVD-nnn định nghĩa tại register, fingerprint/hash và trích dẫn không định nghĩa ID mới. Nguồn: MAIN_BASELINE/MAIN_CURRENT/AI_COMMITTED/AI_WORKING_TREE/PROJECT_DOCUMENT/USER_CON TEXT/OFFICIAL_DOCUMENTATION. Triển khai IMPLEMENTED/PARTIAL/PLANNED/NOT_FOUND/UNKNOWN; kiểm chứng CODE_VERIFIED/TEST_PRESENT/TEST_RESULT_REPORTED/RUNTIME_VERIFIED/MOCK_ONLY/NEEDS_VERIFICATION. Source tồn tại không là runtime PASS. Quyết định USER_CONFIRMED/DESIGN_V1/NEEDS_CONFIRMATION; toàn bộ 23 decision sản phẩm còn NEEDS_CONFIRMATION, requirements PROPOSED. Priority P0/P1/P2/OUT_OF_SCOPE tách executionmode OFFLINE_FILE, LOCAL_APP/SERVICE/NIFI, HTTP_FIXTURE/LIVE_READ, UTB_ADAPTER.

Đọc Executive Summary→AI Audit→NiFi→Overlap→Architecture/MVP→Decision Register→Audit Result. v1.1 khuyến nghị A, 2 nguồn file fixture, 3 UI, Spring atomic ingest, backend PDF appendix+JSON; 114 h còn phải làm hoặc 100 h rút gọn. Actual used/remaining/day UNKNOWN, không còn tuyên bố SAFE 90 h fit 15 ngày.

## Giới hạn / tiếp tục nếu chuyển phiên

Đọc README, Evidence Register, Audit Result và đúng phần v1.1; không lấy kế hoạch 90 h/4 UI/9 tablev1.0 làm hiện hành.93 source files lịch sử/126 Evidence IDs; source không nằm ZIP, 93 links ngoài gói cần workspace tương ứng. G0.3.2 đối chiếu 15 file/hash được phản biện, 14 current bytes+1 historical copy; 78 hash còn lại chỉ FORMAT_VALID trong phiên này. EVD-033current drift, không tự sửa lại AI hoặc đọc lại toàn repo. Đọc đúng file khi kết luận cần refresh; không quét 37 worktree, build outputs, node_modules hoặc secret/indexbinary.

V2 gốc, remote mới nhất, AI full working status, NiFi runtime/resources/retention property/handoff PDF/grants thật/ROI/time capacity vẫn có giới hạn. Mermaid chỉ review fence/cấu trúc, **parser/render NOT VERIFIED**; không cài thêm tool để đổi nhãn. Không gọi API nghiệp vụ hoặc provider, không Docker/DB/deploy/source/Git mutation. BảngR 01–R12 và QA cuối ở Audit là checkpoint chuẩn; không tự làmG0.4 hoặc hỏi duyệt từng Batch.

## Điểm dừng

USER APPROVAL: **PENDING**. INDEPENDENT RE-REVIEW: **PENDING**. G0.4: **NOT STARTED**. APPLICATION IMPLEMENTATION: **NOT STARTED**. ZIPv1.1 chỉ đóng gói sau QA, đúng 22 Markdownroot, không source/secret/tệp tạm. SHA 256 ZIP báo bên ngoài gói, không ghi checksum tự tham chiếu vào chính Markdown đóng gói.
