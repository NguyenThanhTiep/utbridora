# 04. API và DTO

> Audit source ngày 20/12/2026, HEAD `c4468edfbfa7e43c49b0ef5207b03b2a94d6c8d2`. Chưa triển khai. Trạng thái runtime/DB/provider thật được ghi riêng là UNVERIFIED.


## Quy ước bảo vệ EXISTING

API business cùng origin dùng session/CSRF, cache no-store ở các truy vấn nhạy cảm; X-Context-Assignment-Id là selector được backend xác minh, X-Organization-Id không tự cấp quyền. Mutation giữ Idempotency-Key, expectedVersion và policy nguồn. OperationLedger không thay quyền hiện hành; retry cùng body/key mới có ý nghĩa. `src/main/java/vn/utbridora/auth/security/SecurityConfig.java:38` — `SecurityConfig.filterChain`; `web-demo/src/api.ts:69` — `apiResponse`; `src/main/java/vn/utbridora/auth/operations/OperationLedger.java:72` — `OperationLedger.executeScoped`; `src/main/java/vn/utbridora/auth/modules/internship/infrastructure/WorkspaceAuthority.java:66` — `WorkspaceAuthority.requireMentor`.

JSON response của provider phải qua DTO/validator nghiệp vụ; response chat tự do không phải API tạo nhu cầu hay tạo dự án. Không đặt API key, prompt chứa PII hoặc raw provider exception vào envelope.

## Endpoint hiện có từ controller source


| HTTP | Path | Handler | Vị trí |
| --- | --- | --- | --- |
| GET | /api/v1/freelance/scopes | scopes | src/main/java/vn/utbridora/auth/freelance/FreelanceController.java:8 |
| GET | /api/v1/freelance/projects | projects | src/main/java/vn/utbridora/auth/freelance/FreelanceController.java:9 |
| GET | /api/v1/freelance/me/projects | mine | src/main/java/vn/utbridora/auth/freelance/FreelanceController.java:10 |
| GET | /api/v1/freelance/review-queue | queue | src/main/java/vn/utbridora/auth/freelance/FreelanceController.java:11 |
| POST | /api/v1/freelance/projects | create | src/main/java/vn/utbridora/auth/freelance/FreelanceController.java:12 |
| GET | /api/v1/freelance/projects/{id} | project | src/main/java/vn/utbridora/auth/freelance/FreelanceController.java:13 |
| GET | /api/v1/freelance/projects/{id}/application-options | applicationOptions | src/main/java/vn/utbridora/auth/freelance/FreelanceController.java:14 |
| GET | /api/v1/freelance/projects/{id}/draft | draft | src/main/java/vn/utbridora/auth/freelance/FreelanceController.java:15 |
| PUT | /api/v1/freelance/projects/{id}/draft | update | src/main/java/vn/utbridora/auth/freelance/FreelanceController.java:16 |
| POST | /api/v1/freelance/projects/{id}/revisions | revision | src/main/java/vn/utbridora/auth/freelance/FreelanceController.java:17 |
| GET | /api/v1/freelance/projects/{id}/revisions | history | src/main/java/vn/utbridora/auth/freelance/FreelanceController.java:18 |
| POST | /api/v1/freelance/projects/{id}/submit | submit | src/main/java/vn/utbridora/auth/freelance/FreelanceController.java:19 |
| POST | /api/v1/freelance/projects/{id}/publish | publish | src/main/java/vn/utbridora/auth/freelance/FreelanceController.java:20 |
| POST | /api/v1/freelance/projects/{id}/close-recruitment | close | src/main/java/vn/utbridora/auth/freelance/FreelanceController.java:21 |
| POST | /api/v1/freelance/projects/{id}/cancel | cancel | src/main/java/vn/utbridora/auth/freelance/FreelanceController.java:22 |
| POST | /api/v1/freelance/projects/{id}/review | review | src/main/java/vn/utbridora/auth/freelance/FreelanceController.java:23 |
| GET | /api/v1/freelance/projects/{id}/assignments | assignments | src/main/java/vn/utbridora/auth/freelance/FreelanceController.java:24 |
| POST | /api/v1/freelance/projects/{id}/assignments | assign | src/main/java/vn/utbridora/auth/freelance/FreelanceController.java:25 |
| POST | /api/v1/freelance/assignments/{id}/revoke | revokeAssignment | src/main/java/vn/utbridora/auth/freelance/FreelanceController.java:26 |
| PUT | /api/v1/freelance/assignments/{id} | amendAssignment | src/main/java/vn/utbridora/auth/freelance/FreelanceController.java:27 |
| POST | /api/v1/freelance/projects/{id}/application-drafts | fileDraft | src/main/java/vn/utbridora/auth/freelance/FreelanceController.java:28 |
| POST | /api/v1/freelance/projects/{id}/applications | apply | src/main/java/vn/utbridora/auth/freelance/FreelanceController.java:29 |
| GET | /api/v1/freelance/projects/{id}/applications | applications | src/main/java/vn/utbridora/auth/freelance/FreelanceController.java:30 |
| GET | /api/v1/freelance/me/applications | myApplications | src/main/java/vn/utbridora/auth/freelance/FreelanceController.java:31 |
| GET | /api/v1/freelance/applications/{id}/profile | profile | src/main/java/vn/utbridora/auth/freelance/FreelanceController.java:32 |
| GET | /api/v1/freelance/applications/{id}/offer | latestOffer | src/main/java/vn/utbridora/auth/freelance/FreelanceController.java:33 |
| POST | /api/v1/freelance/applications/{id}/withdraw | withdraw | src/main/java/vn/utbridora/auth/freelance/FreelanceController.java:34 |
| POST | /api/v1/freelance/applications/{id}/reject | reject | src/main/java/vn/utbridora/auth/freelance/FreelanceController.java:35 |
| POST | /api/v1/freelance/applications/{id}/offer | offer | src/main/java/vn/utbridora/auth/freelance/FreelanceController.java:36 |
| GET | /api/v1/freelance/offers/{id} | getOffer | src/main/java/vn/utbridora/auth/freelance/FreelanceController.java:37 |
| POST | /api/v1/freelance/offers/{id}/replace | replace | src/main/java/vn/utbridora/auth/freelance/FreelanceController.java:38 |
| POST | /api/v1/freelance/offers/{id}/revoke | revoke | src/main/java/vn/utbridora/auth/freelance/FreelanceController.java:39 |
| POST | /api/v1/freelance/offers/{id}/decision | decide | src/main/java/vn/utbridora/auth/freelance/FreelanceController.java:40 |
| GET | /api/v1/freelance/agreements/{id} | agreement | src/main/java/vn/utbridora/auth/freelance/FreelanceController.java:41 |
| GET | /api/v1/freelance/me/agreements | agreements | src/main/java/vn/utbridora/auth/freelance/FreelanceController.java:42 |
| GET | /api/v1/freelance/notifications | notices | src/main/java/vn/utbridora/auth/freelance/FreelanceController.java:43 |
| POST | /api/v1/freelance/notifications/{id}/read | markRead | src/main/java/vn/utbridora/auth/freelance/FreelanceController.java:44 |
| POST | /api/v1/freelance/agreements/{id}/deliveries | deliver | src/main/java/vn/utbridora/auth/freelance/FreelanceDeliveryController.java:8 |
| GET | /api/v1/freelance/agreements/{id}/deliveries | deliveries | src/main/java/vn/utbridora/auth/freelance/FreelanceDeliveryController.java:9 |
| GET | /api/v1/freelance/agreements/{id}/delivery-reviews | reviews | src/main/java/vn/utbridora/auth/freelance/FreelanceDeliveryController.java:10 |
| GET | /api/v1/freelance/deliveries/{id} | delivery | src/main/java/vn/utbridora/auth/freelance/FreelanceDeliveryController.java:11 |
| POST | /api/v1/freelance/agreements/{id}/delivery-review | review | src/main/java/vn/utbridora/auth/freelance/FreelanceDeliveryController.java:12 |
| POST | /api/v1/freelance/agreements/{id}/resume | resume | src/main/java/vn/utbridora/auth/freelance/FreelanceDeliveryController.java:13 |
| POST | /api/v1/freelance/agreements/{id}/close | close | src/main/java/vn/utbridora/auth/freelance/FreelanceDeliveryController.java:14 |
| POST | /api/v1/freelance/agreements/{id}/cancellations | cancel | src/main/java/vn/utbridora/auth/freelance/FreelanceDeliveryController.java:15 |
| GET | /api/v1/freelance/agreements/{id}/cancellations | cancellations | src/main/java/vn/utbridora/auth/freelance/FreelanceDeliveryController.java:16 |
| POST | /api/v1/freelance/cancellations/{id}/decision | decision | src/main/java/vn/utbridora/auth/freelance/FreelanceDeliveryController.java:17 |
| POST | /api/v1/freelance/cancellations/{id}/escalate | escalate | src/main/java/vn/utbridora/auth/freelance/FreelanceDeliveryController.java:18 |
| GET | /api/v1/freelance/cancellation-queue | queue | src/main/java/vn/utbridora/auth/freelance/FreelanceDeliveryController.java:19 |
| GET | /api/v1/freelance/applications/{id}/selection | get | src/main/java/vn/utbridora/auth/freelance/FreelanceQualityController.java:8 |
| POST | /api/v1/freelance/applications/{id}/selection/start | start | src/main/java/vn/utbridora/auth/freelance/FreelanceQualityController.java:9 |
| POST | /api/v1/freelance/applications/{id}/selection/submit | submit | src/main/java/vn/utbridora/auth/freelance/FreelanceQualityController.java:10 |
| POST | /api/v1/freelance/applications/{id}/selection/evaluate | evaluate | src/main/java/vn/utbridora/auth/freelance/FreelanceQualityController.java:11 |
| POST | /api/v1/freelance/agreements/{id}/complete | complete | src/main/java/vn/utbridora/auth/freelance/FreelanceQualityController.java:12 |
| GET | /api/v1/freelance/agreements/{id}/quality | quality | src/main/java/vn/utbridora/auth/freelance/FreelanceQualityController.java:13 |
| POST | /api/v1/freelance/agreements/{id}/quality | feedback | src/main/java/vn/utbridora/auth/freelance/FreelanceQualityController.java:14 |
| GET | /api/v1/freelance/me/evidence | evidence | src/main/java/vn/utbridora/auth/freelance/FreelanceQualityController.java:15 |
| GET | /api/v1/freelance/school/progress | school | src/main/java/vn/utbridora/auth/freelance/FreelanceQualityController.java:16 |
| POST | /api/v1/enterprise/demands | create | src/main/java/vn/utbridora/auth/modules/cooperation/api/DemandController.java:15 |
| PATCH | /api/v1/enterprise/demands/{id} | update | src/main/java/vn/utbridora/auth/modules/cooperation/api/DemandController.java:20 |
| GET | /api/v1/enterprise/demands | list | src/main/java/vn/utbridora/auth/modules/cooperation/api/DemandController.java:25 |
| PATCH | /api/v1/enterprise/demands/{id}/reopen | reopen | src/main/java/vn/utbridora/auth/modules/cooperation/api/DemandController.java:32 |
| PATCH | /api/v1/enterprise/demands/{id}/soft-delete | softDelete | src/main/java/vn/utbridora/auth/modules/cooperation/api/DemandController.java:37 |
| PATCH | /api/v1/enterprise/demands/{id}/restore | restore | src/main/java/vn/utbridora/auth/modules/cooperation/api/DemandController.java:42 |
| GET | /api/v1/enterprise/demand-references/schools | schools | src/main/java/vn/utbridora/auth/modules/cooperation/api/DemandReferenceController.java:16 |
| GET | /api/v1/enterprise/demand-references/terms | terms | src/main/java/vn/utbridora/auth/modules/cooperation/api/DemandReferenceController.java:20 |
| GET | /api/v1/enterprise/demand-references/academic-catalog | academic | src/main/java/vn/utbridora/auth/modules/cooperation/api/DemandReferenceController.java:24 |
| GET | /api/v1/enterprise/demand-references/majors | majors | src/main/java/vn/utbridora/auth/modules/cooperation/api/DemandReferenceController.java:28 |
| POST | /api/v1/t3/groups/{groupId}/ai-task-plan | plan | src/main/java/vn/utbridora/auth/modules/internship/ai/AiTaskPlannerController.java:25 |
| POST | /api/v1/t3/groups/{groupId}/ai-task-plan/commit | commit | src/main/java/vn/utbridora/auth/modules/internship/ai/AiTaskPlannerController.java:36 |
| GET | /api/v1/t3/groups/{groupId}/ai-progress | progress | src/main/java/vn/utbridora/auth/modules/internship/ai/AiTaskPlannerController.java:46 |
| GET | /api/v1/t3/cases/{caseId}/ai-weekly-draft | weeklyDraft | src/main/java/vn/utbridora/auth/modules/internship/ai/AiTaskPlannerController.java:55 |
| POST | /api/v1/t3/submissions/{submissionId}/ai-review-draft | submissionReviewDraft | src/main/java/vn/utbridora/auth/modules/internship/ai/AiTaskPlannerController.java:64 |
| POST | /api/v1/t3/reports/{reportId}/ai-review-draft | reportReviewDraft | src/main/java/vn/utbridora/auth/modules/internship/ai/AiTaskPlannerController.java:75 |
| GET | /api/v1/t3/cases/{caseId}/close/readiness | readiness | src/main/java/vn/utbridora/auth/modules/internship/api/CaseClosureController.java:12 |
| POST | /api/v1/t3/cases/{caseId}/close | close | src/main/java/vn/utbridora/auth/modules/internship/api/CaseClosureController.java:13 |
| POST | /api/v1/t3/assignments/{assignmentId}/submissions | submit | src/main/java/vn/utbridora/auth/modules/internship/api/SubmissionController.java:25 |
| GET | /api/v1/t3/assignments/{assignmentId}/submissions | history | src/main/java/vn/utbridora/auth/modules/internship/api/SubmissionController.java:39 |
| GET | /api/v1/t3/submissions/{submissionId}/reviews | read | src/main/java/vn/utbridora/auth/modules/internship/api/SubmissionReviewController.java:21 |
| POST | /api/v1/t3/submissions/{submissionId}/reviews | review | src/main/java/vn/utbridora/auth/modules/internship/api/SubmissionReviewController.java:31 |
| POST | /api/v1/t3/reports | create | src/main/java/vn/utbridora/auth/modules/internship/api/WeeklyReportController.java:25 |
| PATCH | /api/v1/t3/reports/{reportId} | update | src/main/java/vn/utbridora/auth/modules/internship/api/WeeklyReportController.java:30 |
| POST | /api/v1/t3/reports/{reportId}/submit | submit | src/main/java/vn/utbridora/auth/modules/internship/api/WeeklyReportController.java:35 |
| POST | /api/v1/t3/reports/{reportId}/reviews | review | src/main/java/vn/utbridora/auth/modules/internship/api/WeeklyReportController.java:40 |
| POST | /api/v1/t3/reports/{reportId}/revisions | revision | src/main/java/vn/utbridora/auth/modules/internship/api/WeeklyReportController.java:45 |
| GET | /api/v1/t3/reports/{reportId} | read | src/main/java/vn/utbridora/auth/modules/internship/api/WeeklyReportController.java:50 |
| GET | /api/v1/t3/reports | list | src/main/java/vn/utbridora/auth/modules/internship/api/WeeklyReportController.java:54 |
| GET | /api/v1/t3/reports/{reportId}/reviews | readReview | src/main/java/vn/utbridora/auth/modules/internship/api/WeeklyReportController.java:58 |
| GET | /api/v1/t3/context-assignments/me | assignments | src/main/java/vn/utbridora/auth/modules/internship/api/WorkspaceController.java:26 |
| GET | /api/v1/t3/cohorts | cohorts | src/main/java/vn/utbridora/auth/modules/internship/api/WorkspaceController.java:27 |
| POST | /api/v1/t3/cohorts | create | src/main/java/vn/utbridora/auth/modules/internship/api/WorkspaceController.java:29 |
| POST | /api/v1/t3/cohorts/{id}/members:batch | intake | src/main/java/vn/utbridora/auth/modules/internship/api/WorkspaceController.java:31 |
| POST | /api/v1/t3/cohorts/{id}/groups:auto | grouping | src/main/java/vn/utbridora/auth/modules/internship/api/WorkspaceController.java:34 |
| GET | /api/v1/t3/cohorts/{id}/groups | groups | src/main/java/vn/utbridora/auth/modules/internship/api/WorkspaceController.java:45 |
| GET | /api/v1/t3/mentors/me/groups | mentorGroups | src/main/java/vn/utbridora/auth/modules/internship/api/WorkspaceController.java:47 |
| GET | /api/v1/t3/groups/{id}/members | groupRoster | src/main/java/vn/utbridora/auth/modules/internship/api/WorkspaceController.java:49 |
| POST | /api/v1/t3/groups/{id}/name | renameGroup | src/main/java/vn/utbridora/auth/modules/internship/api/WorkspaceController.java:54 |
| POST | /api/v1/t3/groups/{id}/members | add | src/main/java/vn/utbridora/auth/modules/internship/api/WorkspaceController.java:58 |
| POST | /api/v1/t3/groups/{id}/members:move | move | src/main/java/vn/utbridora/auth/modules/internship/api/WorkspaceController.java:60 |
| GET | /api/v1/t3/cases/{id} | caseRef | src/main/java/vn/utbridora/auth/modules/internship/api/WorkspaceController.java:62 |
| POST | /api/v1/t3/tasks | task | src/main/java/vn/utbridora/auth/modules/internship/api/WorkspaceController.java:63 |
| GET | /api/v1/t3/tasks/{id} | task | src/main/java/vn/utbridora/auth/modules/internship/api/WorkspaceController.java:65 |
| GET | /api/v1/t3/tasks | tasks | src/main/java/vn/utbridora/auth/modules/internship/api/WorkspaceController.java:66 |
| PATCH | /api/v1/t3/assignments/{id}/status | start | src/main/java/vn/utbridora/auth/modules/internship/api/WorkspaceTaskController.java:10 |
| POST | /api/v1/public-assistant/chat | publicChat | src/main/java/vn/utbridora/auth/partner/AssistantController.java:83 |
| POST | /api/v1/assistant/chat | portalChat | src/main/java/vn/utbridora/auth/partner/AssistantController.java:89 |
| POST | /api/v1/public-assistant/feedback | publicFeedback | src/main/java/vn/utbridora/auth/partner/AssistantController.java:104 |
| POST | /api/v1/assistant/feedback | portalFeedback | src/main/java/vn/utbridora/auth/partner/AssistantController.java:112 |
| GET | /api/v1/admin/assistant/learning-logs | learningLogs | src/main/java/vn/utbridora/auth/partner/AssistantController.java:122 |
| POST | /api/v1/screening/plans | createPlan | src/main/java/vn/utbridora/auth/screening/ScreeningController.java:14 |
| PUT | /api/v1/screening/plans/{id} | updatePlan | src/main/java/vn/utbridora/auth/screening/ScreeningController.java:15 |
| GET | /api/v1/screening/plans/{id} | plan | src/main/java/vn/utbridora/auth/screening/ScreeningController.java:16 |
| POST | /api/v1/screening/plans/{id}/rounds | addRound | src/main/java/vn/utbridora/auth/screening/ScreeningController.java:17 |
| POST | /api/v1/screening/plans/{id}/rounds/{round}/remove | removeRound | src/main/java/vn/utbridora/auth/screening/ScreeningController.java:18 |
| POST | /api/v1/screening/plans/{id}/publish | publishPlan | src/main/java/vn/utbridora/auth/screening/ScreeningController.java:19 |
| POST | /api/v1/screening/plans/{id}/close | closePlan | src/main/java/vn/utbridora/auth/screening/ScreeningController.java:20 |
| POST | /api/v1/screening/plans/{id}/assignments | assign | src/main/java/vn/utbridora/auth/screening/ScreeningController.java:21 |
| POST | /api/v1/screening/assignments/{id}/revoke | revoke | src/main/java/vn/utbridora/auth/screening/ScreeningController.java:22 |
| PUT | /api/v1/screening/assignments/{id} | amendAssignment | src/main/java/vn/utbridora/auth/screening/ScreeningController.java:23 |
| POST | /api/v1/screening/plans/{id}/cases | invite | src/main/java/vn/utbridora/auth/screening/ScreeningController.java:24 |
| GET | /api/v1/screening/cases | cases | src/main/java/vn/utbridora/auth/screening/ScreeningController.java:25 |
| GET | /api/v1/screening/cases/{id} | screenCase | src/main/java/vn/utbridora/auth/screening/ScreeningController.java:26 |
| POST | /api/v1/screening/cases/{id}/respond | respond | src/main/java/vn/utbridora/auth/screening/ScreeningController.java:27 |
| POST | /api/v1/screening/cases/{id}/advance | advance | src/main/java/vn/utbridora/auth/screening/ScreeningController.java:28 |
| POST | /api/v1/screening/cases/{id}/accept-plan | acceptPlan | src/main/java/vn/utbridora/auth/screening/ScreeningController.java:29 |
| POST | /api/v1/screening/cases/{id}/withdraw | withdraw | src/main/java/vn/utbridora/auth/screening/ScreeningController.java:30 |
| POST | /api/v1/screening/cases/{id}/cancel | cancel | src/main/java/vn/utbridora/auth/screening/ScreeningController.java:31 |
| POST | /api/v1/screening/cases/{id}/interview-completion | attendance | src/main/java/vn/utbridora/auth/screening/ScreeningController.java:32 |
| POST | /api/v1/screening/templates | createTemplate | src/main/java/vn/utbridora/auth/screening/ScreeningController.java:33 |
| PUT | /api/v1/screening/templates/{id} | updateTemplate | src/main/java/vn/utbridora/auth/screening/ScreeningController.java:34 |
| POST | /api/v1/screening/templates/{id}/publish | publishTemplate | src/main/java/vn/utbridora/auth/screening/ScreeningController.java:35 |
| GET | /api/v1/screening/templates/{id} | template | src/main/java/vn/utbridora/auth/screening/ScreeningController.java:36 |
| GET | /api/v1/screening/cases/{id}/assessment-info | assessmentInfo | src/main/java/vn/utbridora/auth/screening/ScreeningController.java:37 |
| POST | /api/v1/screening/cases/{id}/attempts:start | start | src/main/java/vn/utbridora/auth/screening/ScreeningController.java:38 |
| GET | /api/v1/screening/cases/{id}/attempt | attemptByCase | src/main/java/vn/utbridora/auth/screening/ScreeningController.java:39 |
| GET | /api/v1/screening/attempts/{id} | attempt | src/main/java/vn/utbridora/auth/screening/ScreeningController.java:40 |
| PUT | /api/v1/screening/attempts/{id}/draft | draft | src/main/java/vn/utbridora/auth/screening/ScreeningController.java:41 |
| POST | /api/v1/screening/attempts/{id}/submit | submit | src/main/java/vn/utbridora/auth/screening/ScreeningController.java:42 |
| POST | /api/v1/screening/attempts/{id}/supplements | supplement | src/main/java/vn/utbridora/auth/screening/ScreeningController.java:43 |
| POST | /api/v1/screening/attempts/{id}/supplements:resume | resume | src/main/java/vn/utbridora/auth/screening/ScreeningController.java:44 |
| GET | /api/v1/screening/attempts/{id}/supplement-info | supplementInfo | src/main/java/vn/utbridora/auth/screening/ScreeningController.java:45 |
| GET | /api/v1/screening/attempts/{id}/submissions | submissions | src/main/java/vn/utbridora/auth/screening/ScreeningController.java:46 |
| PUT | /api/v1/screening/cases/{id}/result-draft | grade | src/main/java/vn/utbridora/auth/screening/ScreeningController.java:47 |
| GET | /api/v1/screening/cases/{id}/result-draft | grade | src/main/java/vn/utbridora/auth/screening/ScreeningController.java:48 |
| POST | /api/v1/screening/cases/{id}/result:publish | publishResult | src/main/java/vn/utbridora/auth/screening/ScreeningController.java:49 |
| GET | /api/v1/screening/cases/{id}/result | result | src/main/java/vn/utbridora/auth/screening/ScreeningController.java:50 |
| POST | /api/v1/screening/cases/{id}/result-corrections | correction | src/main/java/vn/utbridora/auth/screening/ScreeningController.java:51 |


Danh sách là mapping tĩnh, không phải kết quả gọi HTTP. Prefix được ghép từ RequestMapping và method mapping; schema phân trang có thể khác giữa core Spring Page, T3 Page và cursor của screening/Freelance. Không ép một response shape cho mọi module. SOURCE_MAP.apis giữ bản chỉ mục đầy đủ hơn.

## DTO canonical có thể tái sử dụng


| DTO / lớp | Trường và điều kiện đáng lưu ý | Nguồn |
| --- | --- | --- |
| DemandInput | schoolOrgId, termId, title, quantity, description, location, benefits, deadline, required{majorCodes,skills,dateRange}, preferred, catalog/taxonomy versions. UpdateDemand{expectedVersion,data}. | `src/main/java/vn/utbridora/auth/modules/cooperation/domain/DemandModels.java:14` — `DemandModels.DemandInput`; `src/main/java/vn/utbridora/auth/modules/cooperation/domain/DemandValidator.java:23` — `DemandValidator.validate` |
| ScreeningInputs.Plan/Round/Template | cooperationId, method, opensAt/activityClosesAt/decisionDueAt/closesAt, templateId, rubric, progressionMode; sửa có expectedVersion; không có answer key kín dùng chung. | `src/main/java/vn/utbridora/auth/screening/ScreeningInputs.java:9` — `ScreeningInputs.Plan`; `src/main/java/vn/utbridora/auth/screening/ScreeningPlans.java:78` — `ScreeningPlans.validate`; `src/main/java/vn/utbridora/auth/screening/ScreeningTemplates.java:12` — `ScreeningTemplates` |
| CohortGroupDtos / WorkspaceRuntime | CreateCohort(termId,code,name), GroupingPlan(planId,cohortVersion,expiresAt,groups); confirm dùng plan/version, không nhận nhóm tùy ý để bỏ guard. | `src/main/java/vn/utbridora/auth/modules/internship/infrastructure/WorkspaceRuntime.java:122` — `WorkspaceRuntime.preview`; `src/main/java/vn/utbridora/auth/modules/internship/infrastructure/WorkspaceRuntime.java:143` — `WorkspaceRuntime.confirm` |
| PlanRequest / PlanResponse | rawText,strategy,defaultDueAt; response groupId,mode,modelUsed,canCommit,privacySummary,members,tasks. CommitRequest.tasks dùng title/description/dueAt/priority/caseIds/lateAllowed. | `src/main/java/vn/utbridora/auth/modules/internship/ai/AiTaskPlannerService.java:26` — `AiTaskPlannerService.PlanRequest`; `src/main/java/vn/utbridora/auth/modules/internship/ai/AiTaskPlannerService.java:214` — `AiTaskPlannerService.commit` |
| WeeklyDraftResponse / ReviewDraftResponse | caseId,suggestedWeekStart,taskCount,completedWork,difficulties,nextPlan,mode; review mode,suggestedVerdict,comment,privacySummary. Chưa có tuần đầu vào/sourceVersion đầy đủ. | `src/main/java/vn/utbridora/auth/modules/internship/ai/AiWorkflowAssistService.java:90` — `AiWorkflowAssistService.weeklyReportDraft`; `src/main/java/vn/utbridora/auth/modules/internship/ai/AiWorkflowAssistService.java:152` — `AiWorkflowAssistService.submissionReviewDraft` |
| FreelanceInputs.Terms | schoolId,title,scope,deliverables,acceptanceCriteria,skills,capacity,applyFrom/applyUntil/workStart/dueAt,referenceFee,currency,selection,milestones; Revision thêm expectedVersion. | `src/main/java/vn/utbridora/auth/freelance/FreelanceInputs.java:7` — `FreelanceInputs.Terms` |


## API/DTO cần bổ sung — toàn bộ PROPOSED


| Feature | Endpoint gợi ý | Request | Response |
| --- | --- | --- | --- |
| AI-01 | POST /api/v1/enterprise/demands/ai-draft | DemandAiDraftRequest{description:String, schoolOrgId:UUID, termId:UUID, currentFields?:DemandInputDraft, catalogVersions?:Map}. Enterprise và actor lấy từ session/header đã kiểm tra, không tin role trong body. | AiDraftEnvelope<DemandDraft>{suggestedFields,missingFields,unresolvedTerms,warnings,sourceVersions,mode,usage?}; DemandDraft cho phép ngày/mã chưa biết là null; chỉ khi áp dụng/lưu mới phải thỏa DemandInput. |
| AI-02 | POST /api/v1/screening/ai/plan-draft; POST /api/v1/screening/ai/content-draft | ScreeningAiRequest{cooperationId:UUID, expectedSourceVersion:long, goal?:String, rounds?:RoundDraft[]}; content request thêm planId/templateId/roundNo/contentKind. Capability phải xác minh riêng theo loại nội dung. | AiDraftEnvelope<ScreeningDraft>{rounds[{title,method,durationMinutes,rubric,proposedDates,templateRef?}],missingFields,warnings}; không có answerKey trong response dùng chung. |
| AI-03 | POST /api/v1/t3/ai/cohort-setup-draft (gợi ý, không ghi) | HrSetupDraftRequest{termId:UUID, cohortId?:UUID, groupSize:int, expectedCohortVersion?:long}; nguồn hồ sơ/Mentor do backend load đúng assignment, không nhận danh sách cá nhân tùy ý để gửi provider. | AiDraftEnvelope<HrSetupDraft>{eligibleCount,excludedReasons,groupPreview?,mentorOptions,pendingInvitationSummary,unfilledGroups,proposedSchedule,sourceVersions}; lịch gắn Dự kiến. |
| AI-04 | POST /api/v1/t3/groups/{groupId}/ai-roadmap-draft; giữ commit hiện có cho task được chọn | RoadmapDraftRequest{goal:String,weeks:int,startDate:LocalDate,phase?:String,expectedGroupVersion:long}; khoảng weeks là quyết định cần xác nhận, không tự đóng băng 2–12 chỉ vì nhắc bản thử. | AiDraftEnvelope<RoadmapDraft>{milestones[{week,deliverables,acceptanceCriteria}],tasks[{draftId,title,description,priority,dueAt,caseTokens,dependsOnDraftIds?}],warnings,sourceVersions}. Không coi draftId là taskId đã lưu. |
| AI-05 | Bổ sung weekStart cho GET ai-weekly-draft; POST /api/v1/t3/assignments/{assignmentId}/ai-checklist-draft nếu cần LLM phân rã | WeeklyDraftQuery{weekStart:LocalDate}; optional/default current-week hay required là quyết định compatibility. ChecklistRequest{expectedAssignmentVersion:long}. Backend kiểm self/case/permission. | WeeklyDraftResponse mở rộng actualWeekStart,windowStart,windowEnd,evidenceCoverage,eventCounts,sourceVersions,completedWork,difficulties,nextPlan,mode; ChecklistDraft{steps[],sourceVersion}. Thiếu chứng cứ phải biểu diễn rõ. |
| AI-06 | GET /api/v1/workflow/next-actions?resourceType=...&resourceId=... (resourceType allowlist) | NextActionQuery{resourceType:enum,resourceId:UUID}; context assignment chỉ là selector, authority phải xác minh từ session/data. | NextActionsResponse{sourceVersions,scope,completeness,actions[{code,label,reason,ownerKind,target,blockedBy[],enabled}]}. Target chỉ từ backend allowlist; không có lệnh tự ghi. |
| AI-07 | POST /api/v1/freelance/ai/draft với mode yêu cầu allowlist hoặc endpoint riêng cho project-review/application/delivery; chọn cuối sau rà soát contract | FreelanceAiRequest{kind:enum,projectId?:UUID,agreementId?:UUID,expectedProjectRevision?:long,expectedAgreementVersion?:long,goal?:String}; server xác minh role và chỉ lấy dữ liệu được phép cho kind. | AiDraftEnvelope<FreelanceDraft>{scope,deliverables,acceptanceCriteria,skills,capacity,milestones?,suggestedText,missingFields,warnings,sourceVersions}; fee thiếu giữ null ở draft, không tự biến thành 0. |


Envelope dùng chung được đề xuất: requestId,feature,mode,modelUsed?,suggestions,missingFields,warnings,sourceVersions,usage? và processing/fallback reason có cấu trúc. Usage thiếu phải null/unknown, không thay bằng 0; token local mới là 0 có căn cứ. Error semantics nên theo module: 401 phiên hết hạn, 403/404 quyền/phạm vi, 409 stale/version/idempotency, 422 dữ liệu/ngày/danh mục, 429 limiter; provider timeout/quota là lỗi tạo gợi ý, không giả là lỗi lưu business. Cần chọn response fallback hay lỗi tường minh theo loại yêu cầu, ghi rõ mode.

Compatibility cần chốt: weekStart optional với default current-week có thể giữ client cũ, nhưng client mới luôn gửi tuần đã chọn; không âm thầm diễn giải dữ liệu cũ là đúng lịch sử. Các path mới ngoài wildcard hiện tại phải thêm authenticated matcher chính xác; giữ anyRequest().denyAll().
