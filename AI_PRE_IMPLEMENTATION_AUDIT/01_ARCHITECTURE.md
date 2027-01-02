# 01. Kiến trúc và ranh giới tái sử dụng

> Audit source ngày 20/12/2026, HEAD `c4468edfbfa7e43c49b0ef5207b03b2a94d6c8d2`. Chưa triển khai. Trạng thái runtime/DB/provider thật được ghi riêng là UNVERIFIED.


## Công nghệ và dependency

EXISTING: modular monolith Java 21, Spring Boot 4.1.2; Maven wrapper 3.9.15. Web MVC, Security, Data JPA, JDBC, Validation, Spring Session JDBC, Flyway/MySQL, Actuator/Micrometer, JavaMail; một số module dùng JPA, nhiều workflow dùng JdbcTemplate và transaction rõ ràng. Căn cứ: `pom.xml:5`, `pom.xml:11`, `.mvn/wrapper/maven-wrapper.properties:3`.

Frontend: React/ReactDOM khai báo ^19.1.0; TypeScript ~5.9.2; Vite ^7.1.0; @playwright/test ^1.56.0; playwright 1.64.1; CodeceptJS 4.2.12; LiveKit client 2.26.2, server SDK 0.16.0. Đây là version khai báo, không tự coi dải ^ là version thực tế. Version lock và dependency có sẵn để baseline được ghi riêng trong evidence. Căn cứ `web-demo/package.json:20` và `pom.xml:13`.

Container source: MySQL 8.4; backend Temurin 21; frontend Node 24 và nginx unprivileged 1.28. AI semantic riêng Python 3.12.14/FastAPI 0.165.0/uvicorn 0.42.0/numpy 2.4.3; model extra pin sentence-transformers 6.3.0, torch CPU 2.15.0. Các dependency model chưa được tải/chạy trong audit. Căn cứ `Dockerfile:1` — `backend Docker build`; `web-demo/Dockerfile:1` — `frontend Docker build`; `ai-service/app/main.py:21` — `InternalBoundary.__call__`; `ai-service/requirements*.txt`.

## Luồng kiến trúc hiện tại

`React → same-origin Vite/nginx → session/CSRF/account guard → controller → policy theo tổ chức/phân công/hồ sơ → service/transaction → JPA/JDBC → MySQL + audit/ledger/outbox`.


| Miền | EXISTING và điểm tái sử dụng | Bằng chứng |
| --- | --- | --- |
| Authentication | JSON login qua AuthenticationManager; đổi session ID, CSRF strategy và save SecurityContext; cookie/session JDBC, kiểm securityVersion. Không tạo identity/session riêng cho AI. | `src/main/java/vn/utbridora/auth/api/AuthController.java:49` — `AuthController.login`; `src/main/java/vn/utbridora/auth/security/SecurityConfig.java:38` — `SecurityConfig.filterChain`; `src/main/java/vn/utbridora/auth/authorization/AuthorizationPolicy.java:43` — `AuthorizationPolicy.holdOrganization` |
| Authorization | RBAC cộng organization scope và policy nghiệp vụ; quyền chọn trên browser chỉ là selector; Admin kỹ thuật không tự có quyền business. | `src/main/java/vn/utbridora/auth/authorization/AuthorizationPolicy.java:43` — `AuthorizationPolicy.holdOrganization`; `src/main/java/vn/utbridora/auth/modules/internship/infrastructure/WorkspaceAuthority.java:66` — `WorkspaceAuthority.requireMentor`; `src/main/java/vn/utbridora/auth/screening/ScreeningAuthority.java:24` — `ScreeningAuthority.can`; `src/main/java/vn/utbridora/auth/freelance/FreelanceAuthority.java:6` — `FreelanceAuthority` |
| REST command | OperationLedger giữ actor/org/operation/key, payload hash, response và expiry trong transaction; policy hiện hành phải được kiểm tra cả khi trả kết quả cũ. | `src/main/java/vn/utbridora/auth/operations/OperationLedger.java:72` — `OperationLedger.executeScoped` |
| Nhu cầu–hợp tác | DemandController/Service/Repository/DTO/validator và reference ports; revision cùng audit. Giữ business write tại đây. | `src/main/java/vn/utbridora/auth/modules/cooperation/api/DemandController.java:12` — `DemandController`; `src/main/java/vn/utbridora/auth/modules/cooperation/application/DemandService.java:40` — `DemandService.create`; `src/main/java/vn/utbridora/auth/modules/cooperation/persistence/DemandRepository.java:38` — `DemandRepository.insert/update`; `src/main/java/vn/utbridora/auth/modules/cooperation/domain/DemandModels.java:14` — `DemandModels.DemandInput` |
| Tuyển chọn | ScreeningPlans/Templates/Assessments/Results/Progression và meetings; tách MANAGE/TEMPLATE_MANAGE/INTERVIEW/ASSESS. | `src/main/java/vn/utbridora/auth/screening/ScreeningPlans.java:14` — `ScreeningPlans`; `src/main/java/vn/utbridora/auth/screening/ScreeningTemplates.java:12` — `ScreeningTemplates`; `src/main/java/vn/utbridora/auth/screening/ScreeningProgression.java:15` — `ScreeningProgression`; `src/main/java/vn/utbridora/auth/screening/ScreeningAuthority.java:24` — `ScreeningAuthority.can` |
| Thực tập | WorkspaceRuntime/Authority, CaseRuntime, task/submission/report/evaluation/closure; không dùng SQL mới bỏ qua các access adapter. | `src/main/java/vn/utbridora/auth/modules/internship/infrastructure/WorkspaceRuntime.java:25` — `WorkspaceRuntime`; `src/main/java/vn/utbridora/auth/modules/internship/infrastructure/WorkspaceAuthority.java:66` — `WorkspaceAuthority.requireMentor`; `src/main/java/vn/utbridora/auth/modules/internship/infrastructure/CoreSubmissionAccess.java:53` — `CoreSubmissionAccess.requireReview`; `src/main/java/vn/utbridora/auth/modules/internship/infrastructure/WeeklyReportAccessAdapter.java:47` — `WeeklyReportAccessAdapter.isCurrentMentor`; `src/main/java/vn/utbridora/auth/modules/internship/infrastructure/CaseClosureService.java:22` — `CaseClosureService` |
| Freelance | Projects/Applications/Offers/Agreements/Deliveries/Quality, revision điều khoản và quyền trường/kỳ. | `src/main/java/vn/utbridora/auth/freelance/FreelanceProjects.java:5` — `FreelanceProjects`; `src/main/java/vn/utbridora/auth/freelance/FreelanceAuthority.java:6` — `FreelanceAuthority`; `src/main/java/vn/utbridora/auth/freelance/FreelanceDeliveries.java:18` — `FreelanceDeliveries.submit`; `src/main/java/vn/utbridora/auth/freelance/FreelanceInputs.java:7` — `FreelanceInputs.Terms` |
| Notification | NotificationService/Targets/Projection/Worker cùng mail queue; kiểm lại target khi mở. AI-06 có thể tái sử dụng ý tưởng target được backend cho phép. | `src/main/java/vn/utbridora/auth/notifications/NotificationService.java:18` — `NotificationService.list`; `src/main/java/vn/utbridora/auth/notifications/NotificationTargets.java:11` — `NotificationTargets`; `src/main/java/vn/utbridora/auth/notifications/NotificationWorker.java:16` — `NotificationWorker.tick` |
| Audit | TASK_ASSIGNED và workflow metadata cùng giao dịch; request/correlation ID và dữ liệu tối thiểu. Gợi ý AI không đồng nghĩa mutation thành công. | `src/main/java/vn/utbridora/auth/audit/AuditService.java:93` — `AuditService.taskAssigned`; `src/main/java/vn/utbridora/auth/audit/AuditService.java:118` — `AuditService.workflow`; `src/main/java/vn/utbridora/auth/modules/internship/infrastructure/JdbcWorkspaceSession.java:85` — `JdbcWorkspaceSession.insertTask` |
| AI Matching | Deterministic matching còn hoạt động; semantic shadow riêng; advisory school đã retirement 410. Không hồi sinh advisory khi tạo AI-01..07. | `src/main/java/vn/utbridora/auth/modules/matching/application/MatchingService.java:29` — `MatchingService`; `src/main/java/vn/utbridora/auth/modules/matching/semantic/SemanticConfiguration.java:12` — `SemanticConfiguration.schoolSemanticObserver`; `src/main/java/vn/utbridora/auth/modules/matching/api/AdvisoryController.java:18` — `AdvisoryController.retired` |


## Scheduler và hạ tầng

SOURCE_MAP lập chỉ mục 21 callback @Scheduled, ngoài executor chuyên dụng. Có activation/import/mail, file scan, placement/case outbox, screening/Freelance expiry, meetings media/reminders, notification và retention. Nhiều worker có cờ riêng; không suy mọi worker đang bật và không đổi cờ trong audit. Xem danh sách trigger/file/dòng trong SOURCE_MAP.schedulers; `src/main/java/vn/utbridora/auth/notifications/NotificationWorker.java:16` — `NotificationWorker.tick`. FileScanWorker tránh đăng ký TaskScheduler dùng chung; provider HTTP không nên chiếm scheduler nghiệp vụ.

CI source có contracts, fast và 5 integration shard, sau đó verify yêu cầu mọi nhóm success (`.github/workflows/verify.yml:110` — `integration matrix`; `.github/workflows/verify.yml:182` — `verify job`). CI lịch sử trên e5b2cc25 không chứng minh HEAD này hay provider thật đã đạt. Dockerfile backend skipTests khi package; release gate phải đến từ CI/baseline riêng.

## Quy định kiến trúc và độ tin cậy tài liệu

Đã đối chiếu AGENTS.md (ngoài repo), phần trạng thái main/deploy đầu file và phần phê duyệt tài liệu từ dòng 1494. Giữ SRS v1.2.4 và Contract Pack v1.1 đúng hash đã duyệt; nhãn Candidate cũ không phủ nhận phê duyệt. Không chỉnh snapshot/SQL lịch sử, không reset/stash/commit hay tác động Docker/DB đang dùng. Yêu cầu audit hiện tại hạn chế ghi chỉ trong thư mục báo cáo.

Đã đọc docs/core/ARCHITECTURE.md, AUTHORIZATION.md, AUDIT_LOG.md; INTERNSHIP_WORK_QUEUES và SCHOOL_MATCHING_AI_RETIREMENT. F16: một số mô tả core cũ không còn đủ mới; source hiện có private file pipeline và durable notification/mail queues. Không lấy câu “chưa có” trong tài liệu lịch sử làm lý do tạo trùng module.

PROPOSED: một provider adapter dùng chung và DTO gợi ý theo từng module; giữ quy tắc, quyền và đường ghi canonical. Chưa có căn cứ tách microservice generative, hàng đợi phân tán hay AI-admin UI cho demo sáu người.

## Version lock và dependency dùng cho baseline

| Dependency | Lock | Package có sẵn |
| --- | --- | --- |
| react | 19.3.1 | 19.3.1 |
| react-dom | 19.3.1 | 19.3.1 |
| typescript | 5.9.3 | 5.9.3 |
| vite | 7.3.7 | 7.3.7 |
| @playwright/test | 1.64.1 | 1.64.1 |
| playwright | 1.64.1 | 1.64.1 |
| codeceptjs | 4.2.12 | 4.2.12 |
| livekit-client | 2.26.2 | 2.26.2 |

Nguồn version: package-lock.json và package metadata có sẵn; không chạy clean install. Node v24.16.0. Spring Boot/Security transitive chưa được xác minh bằng một backend build thành công trong audit; không suy toàn bộ runtime dependency từ tài liệu cũ.
