# 00. Tóm tắt audit trước triển khai AI UTbridora

> Audit source ngày 20/12/2026, HEAD `c4468edfbfa7e43c49b0ef5207b03b2a94d6c8d2`. Chưa triển khai. Trạng thái runtime/DB/provider thật được ghi riêng là UNVERIFIED.


## Kết luận

**Audit đã hoàn tất về source và baseline được phép; chưa đủ điều kiện kết luận sẵn sàng phát hành bảy tính năng AI.** Có nền đáng kể để tái sử dụng nhưng còn 18 finding: 1 P0, 10 P1, 7 P2. P0 là sai khác quyền gợi ý nhận xét theo case/version/state; cần xử lý trước mở rộng hoặc bật luồng đọc dữ liệu gửi mô hình. Không có bằng chứng live breach hoặc gọi provider thật trong audit.


| Phạm vi | Kết quả |
| --- | --- |
| Nguồn yêu cầu | UTbridora_Ke_hoach_AI_v1.md v1.0 ngày 20/12/2026; SHA-256 8164f5c8ef4a4f78d4d91092504ce1cd7c95bf45913e5bb5ebcd0f2bb3f9b316 |
| Branch / HEAD | feature/ai-plan-research-20261220 / c4468edfbfa7e43c49b0ef5207b03b2a94d6c8d2 |
| So với e5b2cc25 | e5b2cc25ab62a050882fee15291412c9a5ab6f0f có trong Git local; HEAD hơn 1 commit test/tài liệu, không có sửa code business trong diff commit đó |
| Thay đổi chưa commit trước audit | ?? docs/research/AI_PLAN_V1_RESEARCH_20261220.md |
| Bảo toàn | Không sửa source nghiệp vụ, nghiên cứu cũ, .env/private config, DB hoặc Git; chỉ ghi trong AI_PRE_IMPLEMENTATION_AUDIT. Guard cuối xem evidence/WORKSPACE_AFTER.json |
| Baseline frontend | Build + typecheck PASS; 118 unit PASS; browser fixture ghi 22 ca ok nhưng cả lượt INCOMPLETE / RUNNER INTERRUPTED (exit 1 sau ngắt), HTTP mock |
| Baseline backend | Chưa chạy test: compile bị chặn bởi AccessDeniedException tại Maven cached spring-web JAR |
| Runtime / provider / 6 phiên VPS | UNVERIFIED; không SSH/Docker/DB/mail/paid-AI call |
| Git | Không tạo/switch nhánh, commit, push, merge, reset, stash hoặc clean trong audit này |


## Những vấn đề cần xử lý trước


| Finding | Mức | Kết luận | Nguồn |
| --- | --- | --- | --- |
| F01 | P0 | Quyền gợi ý nhận xét chưa tương đương quyền theo hồ sơ | src/main/java/vn/utbridora/auth/modules/internship/ai/AiWorkflowAssistService.java:152; src/main/java/vn/utbridora/auth/modules/internship/ai/AiWorkflowAssistService.java:233; src/main/java/vn/utbridora/auth/modules/internship/infrastructure/CoreSubmissionAccess.java:53; src/main/java/vn/utbridora/auth/modules/internship/infrastructure/WeeklyReportAccessAdapter.java:47 |
| F02 | P1 | Bản nháp tuần không lọc tuần và có nội dung thiếu chứng cứ | src/main/java/vn/utbridora/auth/modules/internship/ai/AiWorkflowAssistService.java:90; web-demo/src/modules/internship/pages/StudentWeeklyReports.tsx:50; src/main/java/vn/utbridora/auth/audit/AuditService.java:93; src/main/java/vn/utbridora/auth/modules/internship/infrastructure/JdbcWorkspaceSession.java:85 |
| F03 | P1 | Gợi ý ghi đè draft và kết quả Mentor đã chọn | web-demo/src/modules/internship/pages/SubmissionWorkspace.tsx:132; web-demo/src/modules/internship/pages/StudentWeeklyReports.tsx:50 |
| F04 | P1 | Retry giao việc tạo khóa chống trùng mới | web-demo/src/modules/internship/pages/AiTaskPlanner.tsx:247; src/main/java/vn/utbridora/auth/modules/internship/ai/AiTaskPlannerService.java:214; src/main/java/vn/utbridora/auth/operations/OperationLedger.java:72; web-demo/src/modules/internship/useWorkflowCommand.tsx:7 |
| F09 | P1 | Đối chiếu kỹ năng đọc sai khóa JSON nhu cầu | src/main/java/vn/utbridora/auth/partner/AssistantLiveStatsService.java:286; src/main/java/vn/utbridora/auth/modules/cooperation/domain/DemandModels.java:14; src/main/java/vn/utbridora/auth/modules/cooperation/persistence/DemandRepository.java:38 |
| F15 | P1 | Baseline Java bị chặn trước khi chạy test | src/main/resources/application.yml:122 |


Các finding còn lại về provider chung, quota/usage, câu nhận xét thiếu chứng cứ, JSON/size, cấu hình triển khai, phạm vi U, badge nhiều phiên, fee Freelance, prototype và tài liệu cũ được ghi trong FINDINGS.json cùng bằng chứng và test cần thêm.

## Tình trạng bảy tính năng


| Tính năng | Trạng thái | Kết luận ngắn |
| --- | --- | --- |
| AI-01 — Tạo nhu cầu thực tập | PARTIAL | MISSING |
| AI-02 — Kế hoạch tuyển chọn, đề và phỏng vấn | PARTIAL | MISSING |
| AI-03 — Thiết lập đợt và phân nhóm HR | PARTIAL | PARTIAL |
| AI-04 — Lộ trình và chia công việc Mentor | PARTIAL | PARTIAL |
| AI-05 — Trợ lý cá nhân và báo cáo tuần sinh viên | PARTIAL | PARTIAL |
| AI-06 — Điều phối quy trình và bước tiếp theo | PARTIAL | MISSING bộ chọn hành động chuẩn theo object |
| AI-07 — Trợ lý quản lý dự án Freelance | PARTIAL | MISSING |


AI-01/02/07 có nghiệp vụ/form nhưng thiếu tích hợp sinh draft chuyên biệt; AI-03/04/05/06 tái sử dụng nền hiện có và cần hoàn thiện. Không tính chatbot tự do là đủ chức năng biểu mẫu hoặc quyền. School matching advisory đã retirement và không nằm trong kế hoạch phục hồi.

## Phạm vi đề xuất và quyết định tiếp theo

Giữ Spring/React/MySQL/Flyway và màu desktop hiện có; tái dùng canonical API/DTO/policy/ledger/audit trước khi tạo abstraction mới. Chưa chứng minh cần bảng AI mới; timestamp giao việc đã có qua TASK_ASSIGNED, cần kiểm completeness/retention trên bản sao trước quyết định schema. Mọi endpoint/file mới trong báo cáo đều PROPOSED, không phải code đã tạo.

Nguồn kế hoạch là đề xuất, không tự nâng giả định demo thành nghiệp vụ chính thức. Cần chốt prototype, scope thống kê, weeks, lịch/deadline, Mentor capacity, answer-key boundary, persistence, fee và môi trường baseline. Xem 12; không cần cung cấp secret.

## Cách đọc gói

01 kiến trúc; 02 schema/migrations/khóa/index; 03 AI; 04 API/DTO; 05 quyền; 06 workflow; 07 desktop; 08 triển khai; 09 từng feature và file dự kiến; 10 command/kết quả; 11 trình tự triển khai; 12 câu hỏi. FINDINGS.json là danh sách vấn đề có machine-readable evidence; SOURCE_MAP.json là map file/class/method/dòng/hash. Evidence chứa log đã lọc và guard workspace. ZIP chỉ chứa báo cáo/evidence theo allowlist, không có snapshot source, node_modules, target/dist, .env hay key.
