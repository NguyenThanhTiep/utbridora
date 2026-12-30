# G0.3 — Source and Evidence Register

Ngày 22/12/2026. Mục lục bằng chứng được lập trước tổng hợp, được mở rộng theo các Batch. Baseline DataFlow `e5b2cc25ab62a050882fee15291412c9a5ab6f0f` (B); AI commit `31dd38dfedada2aad895338b2126de8e8c190622` (A). origin/main local=B, chưa fetch. Không đọc index binary, không thực thi Git trong AI sau lỗi ownership đã biết.

## Quy ước

Nguồn: MAIN_BASELINE, MAIN_CURRENT, AI_COMMITTED, AI_WORKING_TREE, PROJECT_DOCUMENT, USER_CONTEXT, OFFICIAL_DOCUMENTATION. Triển khai: IMPLEMENTED / PARTIAL / PLANNED / NOT_FOUND / UNKNOWN. Kiểm chứng: CODE_VERIFIED / TEST_PRESENT / TEST_RESULT_REPORTED / RUNTIME_VERIFIED / MOCK_ONLY / NEEDS_VERIFICATION. G0.3 không gán RUNTIME_VERIFIED cho production hoặc từ source đơn thuần. Quyết định: USER_CONFIRMED / DESIGN_V1 / NEEDS_CONFIRMATION.

So commit: SAME_TEXT là giống sau chuẩn hóa EOL; CONTENT_DIFFERS là khác nội dung; ABSENT_AT_COMMIT chỉ là không có tại revision, chưa chứng minh untracked. AI_WORKING_TREE có thể staged hoặc unstaged: trạng thái đầy đủ UNKNOWN. Với SAME_TEXT, code hiện tại có thể đối chiếu AI_COMMITTED; các file khác cần đọc trực tiếp. Mỗi dòng dưới cho đường dẫn tương đối worktree, locator class/component hoặc toàn bộ tài liệu đã đọc; các kết luận quan trọng dẫn thêm khoảng dòng ở tài liệu chuyên đề. Tin cậy cao cho code, trung bình cho tài liệu bàn giao, chưa xác nhận môi trường vận hành.

## Danh mục file

| Evidence ID | Nguồn / revision | File tương đối | Locator / điều chứng minh | So commit A | Kiểm chứng / giới hạn |
|---|---|---|---|---|---|
| EVD-001 | AI_WORKING_TREE; A + working file | [`src/main/java/vn/utbridora/auth/modules/internship/ai/AiWorkflowAssistService.java`](../../../../utbridora-t1-full-foundation/src/main/java/vn/utbridora/auth/modules/internship/ai/AiWorkflowAssistService.java) | AiWorkflowAssistService.java, dòng 1–189: Nháp tuần Java và gợi ý nhận xét Mentor | CONTENT_DIFFERS | CODE_VERIFIED; không chứng minh runtime; tin cậy cao trong phạm vi đọc |
| EVD-002 | AI_WORKING_TREE; A + working file | [`src/main/java/vn/utbridora/auth/modules/internship/ai/WeeklyDraftTimeline.java`](../../../../utbridora-t1-full-foundation/src/main/java/vn/utbridora/auth/modules/internship/ai/WeeklyDraftTimeline.java) | WeeklyDraftTimeline.java, dòng 1–117: SQL và thuật toán dựng timeline tuần | CONTENT_DIFFERS | CODE_VERIFIED; không chứng minh runtime; tin cậy cao trong phạm vi đọc |
| EVD-003 | AI_WORKING_TREE; A + working file | [`src/main/java/vn/utbridora/auth/modules/internship/ai/AiTaskPlannerController.java`](../../../../utbridora-t1-full-foundation/src/main/java/vn/utbridora/auth/modules/internship/ai/AiTaskPlannerController.java) | AiTaskPlannerController.java, dòng 1–140: Endpoint AI/planning/report | SAME_TEXT | CODE_VERIFIED; không chứng minh runtime; tin cậy cao trong phạm vi đọc |
| EVD-004 | AI_WORKING_TREE; A + working file | [`src/main/java/vn/utbridora/auth/modules/internship/ai/StudentAssistAccess.java`](../../../../utbridora-t1-full-foundation/src/main/java/vn/utbridora/auth/modules/internship/ai/StudentAssistAccess.java) | StudentAssistAccess.java, dòng 1–50: Quyền self/case/placement/tuần | ABSENT_AT_COMMIT | CODE_VERIFIED; không chứng minh runtime; tin cậy cao trong phạm vi đọc |
| EVD-005 | AI_WORKING_TREE; A + working file | [`src/main/java/vn/utbridora/auth/modules/internship/ai/StudentChecklist.java`](../../../../utbridora-t1-full-foundation/src/main/java/vn/utbridora/auth/modules/internship/ai/StudentChecklist.java) | StudentChecklist.java, dòng 1–54: Checklist phiên, vocabulary, guard | ABSENT_AT_COMMIT | CODE_VERIFIED; không chứng minh runtime; tin cậy cao trong phạm vi đọc |
| EVD-006 | AI_WORKING_TREE; A + working file | [`src/main/java/vn/utbridora/auth/modules/internship/api/StudentAssistController.java`](../../../../utbridora-t1-full-foundation/src/main/java/vn/utbridora/auth/modules/internship/api/StudentAssistController.java) | StudentAssistController.java, dòng 1–20: Endpoint checklist/next-actions/resolve | ABSENT_AT_COMMIT | CODE_VERIFIED; không chứng minh runtime; tin cậy cao trong phạm vi đọc |
| EVD-007 | AI_WORKING_TREE; A + working file | [`src/main/java/vn/utbridora/auth/notifications/NotificationReminders.java`](../../../../utbridora-t1-full-foundation/src/main/java/vn/utbridora/auth/notifications/NotificationReminders.java) | NotificationReminders.java, dòng 1–105: Nhắc hạn và Friday in-app | CONTENT_DIFFERS | CODE_VERIFIED; không chứng minh runtime; tin cậy cao trong phạm vi đọc |
| EVD-008 | AI_WORKING_TREE; A + working file | [`web-demo/src/modules/internship/pages/StudentWeeklyReports.tsx`](../../../../utbridora-t1-full-foundation/web-demo/src/modules/internship/pages/StudentWeeklyReports.tsx) | StudentWeeklyReports.tsx, dòng 1–200: Form báo cáo, preview, lưu/nộp, minh chứng | CONTENT_DIFFERS | CODE_VERIFIED; không chứng minh runtime; tin cậy cao trong phạm vi đọc |
| EVD-009 | AI_WORKING_TREE; A + working file | [`web-demo/src/modules/internship/aiWeeklyDraft.ts`](../../../../utbridora-t1-full-foundation/web-demo/src/modules/internship/aiWeeklyDraft.ts) | aiWeeklyDraft.ts, dòng 1–6: Đường dẫn API nháp theo tuần | SAME_TEXT | CODE_VERIFIED; không chứng minh runtime; tin cậy cao trong phạm vi đọc |
| EVD-010 | AI_WORKING_TREE; A + working file | [`src/main/java/vn/utbridora/auth/modules/internship/api/WeeklyReportController.java`](../../../../utbridora-t1-full-foundation/src/main/java/vn/utbridora/auth/modules/internship/api/WeeklyReportController.java) | WeeklyReportController.java, dòng 1–62: API report canonical | SAME_TEXT | CODE_VERIFIED; không chứng minh runtime; tin cậy cao trong phạm vi đọc |
| EVD-011 | AI_WORKING_TREE; A + working file | [`src/main/java/vn/utbridora/auth/modules/internship/application/WeeklyReportService.java`](../../../../utbridora-t1-full-foundation/src/main/java/vn/utbridora/auth/modules/internship/application/WeeklyReportService.java) | WeeklyReportService.java, dòng 1–217: Report service/quyền/version/file/audit | SAME_TEXT | CODE_VERIFIED; không chứng minh runtime; tin cậy cao trong phạm vi đọc |
| EVD-012 | AI_WORKING_TREE; A + working file | [`src/main/java/vn/utbridora/auth/modules/internship/domain/WeeklyReport.java`](../../../../utbridora-t1-full-foundation/src/main/java/vn/utbridora/auth/modules/internship/domain/WeeklyReport.java) | WeeklyReport.java, dòng 1–141: Report aggregate, revision, states | SAME_TEXT | CODE_VERIFIED; không chứng minh runtime; tin cậy cao trong phạm vi đọc |
| EVD-013 | AI_WORKING_TREE; A + working file | [`src/main/java/vn/utbridora/auth/modules/internship/domain/WeeklyReportPolicy.java`](../../../../utbridora-t1-full-foundation/src/main/java/vn/utbridora/auth/modules/internship/domain/WeeklyReportPolicy.java) | WeeklyReportPolicy.java, dòng 1–73: Mốc tuần, hạn nộp và giới hạn | SAME_TEXT | CODE_VERIFIED; không chứng minh runtime; tin cậy cao trong phạm vi đọc |
| EVD-014 | AI_WORKING_TREE; A + working file | [`src/main/java/vn/utbridora/auth/modules/internship/infrastructure/WeeklyReportFilePolicy.java`](../../../../utbridora-t1-full-foundation/src/main/java/vn/utbridora/auth/modules/internship/infrastructure/WeeklyReportFilePolicy.java) | WeeklyReportFilePolicy.java, dòng 1–58: File policy gắn report root | SAME_TEXT | CODE_VERIFIED; không chứng minh runtime; tin cậy cao trong phạm vi đọc |
| EVD-015 | AI_WORKING_TREE; A + working file | [`src/main/java/vn/utbridora/auth/modules/internship/infrastructure/InternshipNextActions.java`](../../../../utbridora-t1-full-foundation/src/main/java/vn/utbridora/auth/modules/internship/infrastructure/InternshipNextActions.java) | InternshipNextActions.java, dòng 1–86: Ưu tiên Java và revalidation trước điều hướng | ABSENT_AT_COMMIT | CODE_VERIFIED; không chứng minh runtime; tin cậy cao trong phạm vi đọc |
| EVD-016 | AI_WORKING_TREE; A + working file | [`web-demo/src/modules/internship/pages/StudentChecklist.tsx`](../../../../utbridora-t1-full-foundation/web-demo/src/modules/internship/pages/StudentChecklist.tsx) | StudentChecklist.tsx, dòng 1–38: UI checklist/progress/regen/error | ABSENT_AT_COMMIT | CODE_VERIFIED; không chứng minh runtime; tin cậy cao trong phạm vi đọc |
| EVD-017 | AI_WORKING_TREE; A + working file | [`web-demo/src/modules/internship/AiDraftPreview.tsx`](../../../../utbridora-t1-full-foundation/web-demo/src/modules/internship/AiDraftPreview.tsx) | AiDraftPreview.tsx, dòng 1–67: UI preview/apply/no-op/manual text | CONTENT_DIFFERS | CODE_VERIFIED; không chứng minh runtime; tin cậy cao trong phạm vi đọc |
| EVD-018 | AI_WORKING_TREE; A + working file | [`web-demo/src/modules/internship/pages/TaskBoard.tsx`](../../../../utbridora-t1-full-foundation/web-demo/src/modules/internship/pages/TaskBoard.tsx) | TaskBoard.tsx, dòng 1–395: Task board/priority/drawer integration | CONTENT_DIFFERS | CODE_VERIFIED; không chứng minh runtime; tin cậy cao trong phạm vi đọc |
| EVD-019 | AI_WORKING_TREE; A + working file | [`web-demo/tests/g4c1-ux.ui.spec.ts`](../../../../utbridora-t1-full-foundation/web-demo/tests/g4c1-ux.ui.spec.ts) | g4c1-ux.ui.spec.ts, dòng 1–62: Test UX01–UX08 desktop, mock routes | ABSENT_AT_COMMIT | TEST_PRESENT; không chạy lại; tin cậy cao trong phạm vi đọc |
| EVD-020 | AI_WORKING_TREE; A + working file | [`src/test/java/vn/utbridora/auth/modules/internship/ai/G4cWeeklyEvidenceTest.java`](../../../../utbridora-t1-full-foundation/src/test/java/vn/utbridora/auth/modules/internship/ai/G4cWeeklyEvidenceTest.java) | G4cWeeklyEvidenceTest.java, dòng 1–32: Test minh chứng metadata và ACCEPT | ABSENT_AT_COMMIT | TEST_PRESENT; không chạy lại; tin cậy cao trong phạm vi đọc |
| EVD-021 | AI_WORKING_TREE; A + working file | [`src/test/java/vn/utbridora/auth/modules/internship/ai/WeeklyDraftRegressionTest.java`](../../../../utbridora-t1-full-foundation/src/test/java/vn/utbridora/auth/modules/internship/ai/WeeklyDraftRegressionTest.java) | WeeklyDraftRegressionTest.java, dòng 1–34: Test không suy diễn công việc tuần | CONTENT_DIFFERS | TEST_PRESENT; không chạy lại; tin cậy cao trong phạm vi đọc |
| EVD-022 | AI_WORKING_TREE; A + working file | [`src/test/java/vn/utbridora/auth/modules/internship/ai/StudentChecklistTest.java`](../../../../utbridora-t1-full-foundation/src/test/java/vn/utbridora/auth/modules/internship/ai/StudentChecklistTest.java) | StudentChecklistTest.java, dòng 1–64: Test checklist/guard/provider/fallback | ABSENT_AT_COMMIT | TEST_PRESENT; không chạy lại; tin cậy cao trong phạm vi đọc |
| EVD-023 | AI_WORKING_TREE; A + working file | [`web-demo/tests/unit/g4c1-preview.spec.ts`](../../../../utbridora-t1-full-foundation/web-demo/tests/unit/g4c1-preview.spec.ts) | g4c1-preview.spec.ts, dòng 1–8: Unit keepPreview và giờ Việt Nam | ABSENT_AT_COMMIT | TEST_PRESENT; không chạy lại; tin cậy cao trong phạm vi đọc |
| EVD-024 | AI_WORKING_TREE; A + working file | [`web-demo/src/modules/internship/pages/InternshipNextActions.tsx`](../../../../utbridora-t1-full-foundation/web-demo/src/modules/internship/pages/InternshipNextActions.tsx) | InternshipNextActions.tsx, dòng 1–50: UI next-actions, badges, mở rộng và resolve | ABSENT_AT_COMMIT | CODE_VERIFIED; không chứng minh runtime; tin cậy cao trong phạm vi đọc |
| EVD-025 | AI_WORKING_TREE; A + working file | [`web-demo/src/ai/AiPreviewSession.ts`](../../../../utbridora-t1-full-foundation/web-demo/src/ai/AiPreviewSession.ts) | AiPreviewSession.ts, dòng 1–38: Preview session/baseline/cancel/scope | CONTENT_DIFFERS | CODE_VERIFIED; không chứng minh runtime; tin cậy cao trong phạm vi đọc |
| EVD-026 | AI_WORKING_TREE; A + working file | [`src/main/java/vn/utbridora/auth/modules/internship/ai/AiReviewDraftAccess.java`](../../../../utbridora-t1-full-foundation/src/main/java/vn/utbridora/auth/modules/internship/ai/AiReviewDraftAccess.java) | AiReviewDraftAccess.java, dòng 1–171: Guard nhận xét Mentor và bản hiện hành | SAME_TEXT | CODE_VERIFIED; không chứng minh runtime; tin cậy cao trong phạm vi đọc |
| EVD-027 | AI_WORKING_TREE; A + working file | [`src/main/java/vn/utbridora/auth/modules/internship/infrastructure/WeeklyReportCommands.java`](../../../../utbridora-t1-full-foundation/src/main/java/vn/utbridora/auth/modules/internship/infrastructure/WeeklyReportCommands.java) | WeeklyReportCommands.java, dòng 1–67: Canonical report commands/OperationLedger | SAME_TEXT | CODE_VERIFIED; không chứng minh runtime; tin cậy cao trong phạm vi đọc |
| EVD-028 | AI_WORKING_TREE; A + working file | [`src/main/java/vn/utbridora/auth/modules/internship/infrastructure/WeeklyReportFileAdapter.java`](../../../../utbridora-t1-full-foundation/src/main/java/vn/utbridora/auth/modules/internship/infrastructure/WeeklyReportFileAdapter.java) | WeeklyReportFileAdapter.java, dòng 1–32: File binding/CLEAN khi nộp report | SAME_TEXT | CODE_VERIFIED; không chứng minh runtime; tin cậy cao trong phạm vi đọc |
| EVD-029 | AI_WORKING_TREE; A + working file | [`src/main/java/vn/utbridora/auth/modules/internship/api/SubmissionDtos.java`](../../../../utbridora-t1-full-foundation/src/main/java/vn/utbridora/auth/modules/internship/api/SubmissionDtos.java) | SubmissionDtos.java, dòng 1–90: DTO submission/files/url/review/version | SAME_TEXT | CODE_VERIFIED; không chứng minh runtime; tin cậy cao trong phạm vi đọc |
| EVD-030 | AI_WORKING_TREE; A + working file | [`src/main/java/vn/utbridora/auth/modules/internship/api/ReportJson.java`](../../../../utbridora-t1-full-foundation/src/main/java/vn/utbridora/auth/modules/internship/api/ReportJson.java) | ReportJson.java, dòng 1–112: Whitelist JSON report, không có provenance | SAME_TEXT | CODE_VERIFIED; không chứng minh runtime; tin cậy cao trong phạm vi đọc |
| EVD-031 | AI_WORKING_TREE; A + working file | [`src/test/java/vn/utbridora/auth/modules/internship/ai/WeeklyDraftTimelineTest.java`](../../../../utbridora-t1-full-foundation/src/test/java/vn/utbridora/auth/modules/internship/ai/WeeklyDraftTimelineTest.java) | WeeklyDraftTimelineTest.java, dòng 1–83: Test weekly timeline/boundary/incomplete | SAME_TEXT | TEST_PRESENT; không chạy lại; tin cậy cao trong phạm vi đọc |
| EVD-032 | AI_WORKING_TREE; A + working file | [`src/main/java/vn/utbridora/auth/onboarding/StudentImportFilePolicy.java`](../../../../utbridora-t1-full-foundation/src/main/java/vn/utbridora/auth/onboarding/StudentImportFilePolicy.java) | StudentImportFilePolicy.java, dòng 1–22: File import hiện có dành cho roster | SAME_TEXT | CODE_VERIFIED; không chứng minh runtime; tin cậy cao trong phạm vi đọc |
| EVD-033 | AI_WORKING_TREE; A + working file | [`src/main/java/vn/utbridora/auth/ai/AiConnection.java`](../../../../utbridora-t1-full-foundation/src/main/java/vn/utbridora/auth/ai/AiConnection.java) | AiConnection.java, dòng 1–176: Dịch vụ kết nối provider AI dùng chung | CONTENT_DIFFERS | CODE_VERIFIED; không chứng minh runtime; tin cậy cao trong phạm vi đọc |
| EVD-040 | PROJECT_DOCUMENT; local 22/12 | [`ai-v3-g4c-20261222-r1/RESULTS.md`](../../../../../outputs/ai-v3-g4c-20261222-r1/RESULTS.md) | RESULTS.md, dòng 1–43: Receipt và phạm vi kiểm chứng | N/A | TEST_RESULT_REPORTED; đối chiếu EVD-050; tin cậy trung bình trong phạm vi đọc |
| EVD-041 | PROJECT_DOCUMENT; local 22/12 | [`ai-v3-g4c1-20261222-r1/RESULTS.md`](../../../../../outputs/ai-v3-g4c1-20261222-r1/RESULTS.md) | RESULTS.md, dòng 1–45: Receipt và phạm vi kiểm chứng | N/A | TEST_RESULT_REPORTED; đối chiếu EVD-050; tin cậy trung bình trong phạm vi đọc |
| EVD-042 | PROJECT_DOCUMENT; local 22/12 | [`ai-v3-g4c1-20261222-r1/RESULT.json`](../../../../../outputs/ai-v3-g4c1-20261222-r1/RESULT.json) | RESULT.json, dòng 1–54: Receipt và phạm vi kiểm chứng | N/A | TEST_RESULT_REPORTED; đối chiếu EVD-050; tin cậy trung bình trong phạm vi đọc |
| EVD-043 | PROJECT_DOCUMENT; local 22/12 | [`ai-v3-g4c1-20261222-r1/FINAL_INPUT_ATTRIBUTION.json`](../../../../../outputs/ai-v3-g4c1-20261222-r1/FINAL_INPUT_ATTRIBUTION.json) | FINAL_INPUT_ATTRIBUTION.json, dòng 1–27: Receipt và phạm vi kiểm chứng | N/A | TEST_RESULT_REPORTED; đối chiếu EVD-050; tin cậy trung bình trong phạm vi đọc |
| EVD-044 | PROJECT_DOCUMENT; local 22/12 | [`ai-v3-g4c-20261222-r1/G4C_EVENT_MAPPING.md`](../../../../../outputs/ai-v3-g4c-20261222-r1/G4C_EVENT_MAPPING.md) | G4C_EVENT_MAPPING.md, dòng 1–14: Receipt và phạm vi kiểm chứng | N/A | TEST_RESULT_REPORTED; đối chiếu EVD-050; tin cậy trung bình trong phạm vi đọc |
| EVD-060 | MAIN_BASELINE; B | [`pom.xml`](../../../pom.xml) | pom.xml, dòng 1–45: pom | SAME_TEXT | CODE_VERIFIED; không chứng minh runtime; tin cậy cao trong phạm vi đọc |
| EVD-061 | MAIN_BASELINE; B | [`web-demo/package.json`](../../../web-demo/package.json) | package.json, dòng 1–30: package | CONTENT_DIFFERS | CODE_VERIFIED; không chứng minh runtime; tin cậy cao trong phạm vi đọc |
| EVD-062 | MAIN_BASELINE; B | [`src/main/java/vn/utbridora/auth/security/SecurityConfig.java`](../../../src/main/java/vn/utbridora/auth/security/SecurityConfig.java) | SecurityConfig.java, dòng 1–169: SecurityConfig | CONTENT_DIFFERS | CODE_VERIFIED; không chứng minh runtime; tin cậy cao trong phạm vi đọc |
| EVD-063 | MAIN_BASELINE; B | [`src/main/java/vn/utbridora/auth/authorization/AuthorizationPolicy.java`](../../../src/main/java/vn/utbridora/auth/authorization/AuthorizationPolicy.java) | AuthorizationPolicy.java, dòng 1–83: AuthorizationPolicy | SAME_TEXT | CODE_VERIFIED; không chứng minh runtime; tin cậy cao trong phạm vi đọc |
| EVD-064 | MAIN_BASELINE; B | [`src/main/java/vn/utbridora/auth/user/Role.java`](../../../src/main/java/vn/utbridora/auth/user/Role.java) | Role.java, dòng 1–2: Role | SAME_TEXT | CODE_VERIFIED; không chứng minh runtime; tin cậy cao trong phạm vi đọc |
| EVD-065 | MAIN_BASELINE; B | [`src/main/java/vn/utbridora/auth/api/AuthController.java`](../../../src/main/java/vn/utbridora/auth/api/AuthController.java) | AuthController.java, dòng 1–165: HTTP mapping và DTO được controller sử dụng | SAME_TEXT | CODE_VERIFIED; không chứng minh runtime; tin cậy cao trong phạm vi đọc |
| EVD-066 | MAIN_BASELINE; B | [`src/main/java/vn/utbridora/auth/api/NavigationScopeController.java`](../../../src/main/java/vn/utbridora/auth/api/NavigationScopeController.java) | NavigationScopeController.java, dòng 1–42: HTTP mapping và DTO được controller sử dụng | SAME_TEXT | CODE_VERIFIED; không chứng minh runtime; tin cậy cao trong phạm vi đọc |
| EVD-067 | MAIN_BASELINE; B | [`src/main/java/vn/utbridora/auth/modules/student/api/StudentProfileController.java`](../../../src/main/java/vn/utbridora/auth/modules/student/api/StudentProfileController.java) | StudentProfileController.java, dòng 1–29: HTTP mapping và DTO được controller sử dụng | SAME_TEXT | CODE_VERIFIED; không chứng minh runtime; tin cậy cao trong phạm vi đọc |
| EVD-068 | MAIN_BASELINE; B | [`src/main/java/vn/utbridora/auth/modules/internship/api/WorkspaceController.java`](../../../src/main/java/vn/utbridora/auth/modules/internship/api/WorkspaceController.java) | WorkspaceController.java, dòng 1–99: HTTP mapping và DTO được controller sử dụng | CONTENT_DIFFERS | CODE_VERIFIED; không chứng minh runtime; tin cậy cao trong phạm vi đọc |
| EVD-069 | MAIN_BASELINE; B | [`src/main/java/vn/utbridora/auth/modules/internship/api/WorkspaceTaskController.java`](../../../src/main/java/vn/utbridora/auth/modules/internship/api/WorkspaceTaskController.java) | WorkspaceTaskController.java, dòng 1–12: HTTP mapping và DTO được controller sử dụng | SAME_TEXT | CODE_VERIFIED; không chứng minh runtime; tin cậy cao trong phạm vi đọc |
| EVD-070 | MAIN_BASELINE; B | [`src/main/java/vn/utbridora/auth/modules/internship/api/EvaluationController.java`](../../../src/main/java/vn/utbridora/auth/modules/internship/api/EvaluationController.java) | EvaluationController.java, dòng 1–63: HTTP mapping và DTO được controller sử dụng | SAME_TEXT | CODE_VERIFIED; không chứng minh runtime; tin cậy cao trong phạm vi đọc |
| EVD-071 | MAIN_BASELINE; B | [`src/main/java/vn/utbridora/auth/modules/internship/api/GradeController.java`](../../../src/main/java/vn/utbridora/auth/modules/internship/api/GradeController.java) | GradeController.java, dòng 1–53: HTTP mapping và DTO được controller sử dụng | SAME_TEXT | CODE_VERIFIED; không chứng minh runtime; tin cậy cao trong phạm vi đọc |
| EVD-072 | MAIN_BASELINE; B | [`src/main/java/vn/utbridora/auth/modules/cooperation/api/PlacementController.java`](../../../src/main/java/vn/utbridora/auth/modules/cooperation/api/PlacementController.java) | PlacementController.java, dòng 1–220: HTTP mapping và DTO được controller sử dụng | SAME_TEXT | CODE_VERIFIED; không chứng minh runtime; tin cậy cao trong phạm vi đọc |
| EVD-073 | MAIN_BASELINE; B | [`src/main/java/vn/utbridora/auth/modules/cooperation/api/CooperationController.java`](../../../src/main/java/vn/utbridora/auth/modules/cooperation/api/CooperationController.java) | CooperationController.java, dòng 1–45: HTTP mapping và DTO được controller sử dụng | SAME_TEXT | CODE_VERIFIED; không chứng minh runtime; tin cậy cao trong phạm vi đọc |
| EVD-074 | MAIN_BASELINE; B | [`src/main/java/vn/utbridora/auth/modules/cooperation/api/DemandController.java`](../../../src/main/java/vn/utbridora/auth/modules/cooperation/api/DemandController.java) | DemandController.java, dòng 1–47: HTTP mapping và DTO được controller sử dụng | SAME_TEXT | CODE_VERIFIED; không chứng minh runtime; tin cậy cao trong phạm vi đọc |
| EVD-075 | MAIN_BASELINE; B | [`src/main/java/vn/utbridora/auth/student/StudentRosterController.java`](../../../src/main/java/vn/utbridora/auth/student/StudentRosterController.java) | StudentRosterController.java, dòng 1–35: HTTP mapping và DTO được controller sử dụng | SAME_TEXT | CODE_VERIFIED; không chứng minh runtime; tin cậy cao trong phạm vi đọc |
| EVD-076 | MAIN_BASELINE; B | [`src/main/java/vn/utbridora/auth/onboarding/StudentImportController.java`](../../../src/main/java/vn/utbridora/auth/onboarding/StudentImportController.java) | StudentImportController.java, dòng 1–69: HTTP mapping và DTO được controller sử dụng | SAME_TEXT | CODE_VERIFIED; không chứng minh runtime; tin cậy cao trong phạm vi đọc |
| EVD-077 | MAIN_BASELINE; B | [`src/main/java/vn/utbridora/auth/files/FileController.java`](../../../src/main/java/vn/utbridora/auth/files/FileController.java) | FileController.java, dòng 1–49: HTTP mapping và DTO được controller sử dụng | SAME_TEXT | CODE_VERIFIED; không chứng minh runtime; tin cậy cao trong phạm vi đọc |
| EVD-078 | MAIN_BASELINE; B | [`src/main/java/vn/utbridora/auth/notifications/NotificationController.java`](../../../src/main/java/vn/utbridora/auth/notifications/NotificationController.java) | NotificationController.java, dòng 1–27: HTTP mapping và DTO được controller sử dụng | SAME_TEXT | CODE_VERIFIED; không chứng minh runtime; tin cậy cao trong phạm vi đọc |
| EVD-079 | MAIN_BASELINE; B | [`src/main/java/vn/utbridora/auth/collaboration/CollaborationController.java`](../../../src/main/java/vn/utbridora/auth/collaboration/CollaborationController.java) | CollaborationController.java, dòng 1–70: HTTP mapping và DTO được controller sử dụng | SAME_TEXT | CODE_VERIFIED; không chứng minh runtime; tin cậy cao trong phạm vi đọc |
| EVD-080 | MAIN_BASELINE; B | [`src/main/java/vn/utbridora/auth/freelance/FreelanceController.java`](../../../src/main/java/vn/utbridora/auth/freelance/FreelanceController.java) | FreelanceController.java, dòng 1–45: HTTP mapping và DTO được controller sử dụng | SAME_TEXT | CODE_VERIFIED; không chứng minh runtime; tin cậy cao trong phạm vi đọc |
| EVD-081 | MAIN_BASELINE; B | [`web-demo/src/routing/routes.ts`](../../../web-demo/src/routing/routes.ts) | routes.ts, dòng 1–170: routes | CONTENT_DIFFERS | CODE_VERIFIED; không chứng minh runtime; tin cậy cao trong phạm vi đọc |
| EVD-082 | MAIN_BASELINE; B | [`web-demo/src/api.ts`](../../../web-demo/src/api.ts) | api.ts, dòng 1–129: api | SAME_TEXT | CODE_VERIFIED; không chứng minh runtime; tin cậy cao trong phạm vi đọc |
| EVD-083 | MAIN_BASELINE; B | [`.github/workflows/verify.yml`](../../../.github/workflows/verify.yml) | verify.yml, dòng 1–197: verify | SAME_TEXT | CODE_VERIFIED; không chứng minh runtime; tin cậy cao trong phạm vi đọc |
| EVD-084 | MAIN_BASELINE; B | [`src/main/resources/db/migration/base/V21__internship_runtime.sql`](../../../src/main/resources/db/migration/base/V21__internship_runtime.sql) | V21__internship_runtime.sql, dòng 1–157: DDL/version/constraint lịch sử, không là schema DB live | SAME_TEXT | CODE_VERIFIED; không chứng minh runtime; tin cậy cao trong phạm vi đọc |
| EVD-085 | MAIN_BASELINE; B | [`src/main/resources/db/migration/base/V11__t2_student_profiles.sql`](../../../src/main/resources/db/migration/base/V11__t2_student_profiles.sql) | V11__t2_student_profiles.sql, dòng 1–125: DDL/version/constraint lịch sử, không là schema DB live | SAME_TEXT | CODE_VERIFIED; không chứng minh runtime; tin cậy cao trong phạm vi đọc |
| EVD-086 | MAIN_BASELINE; B | [`src/main/resources/db/migration/base/V20__placement_read_and_delivery.sql`](../../../src/main/resources/db/migration/base/V20__placement_read_and_delivery.sql) | V20__placement_read_and_delivery.sql, dòng 1–48: DDL/version/constraint lịch sử, không là schema DB live | SAME_TEXT | CODE_VERIFIED; không chứng minh runtime; tin cậy cao trong phạm vi đọc |
| EVD-087 | MAIN_BASELINE; B | [`src/main/java/vn/utbridora/auth/modules/internship/infrastructure/WorkspaceAuthority.java`](../../../src/main/java/vn/utbridora/auth/modules/internship/infrastructure/WorkspaceAuthority.java) | WorkspaceAuthority.java, dòng 1–158: WorkspaceAuthority | CONTENT_DIFFERS | CODE_VERIFIED; không chứng minh runtime; tin cậy cao trong phạm vi đọc |
| EVD-088 | MAIN_BASELINE; B | [`web-demo/src/style.css`](../../../web-demo/src/style.css) | style.css, dòng 1–1138: style | SAME_TEXT | CODE_VERIFIED; không chứng minh runtime; tin cậy cao trong phạm vi đọc |
| EVD-089 | MAIN_BASELINE; B | [`src/main/java/vn/utbridora/auth/organization/Organization.java`](../../../src/main/java/vn/utbridora/auth/organization/Organization.java) | Organization.java, dòng 1–17: Organization | SAME_TEXT | CODE_VERIFIED; không chứng minh runtime; tin cậy cao trong phạm vi đọc |
| EVD-090 | AI_WORKING_TREE; A + working file | [`src/main/java/vn/utbridora/auth/modules/cooperation/api/DemandAiController.java`](../../../../utbridora-t1-full-foundation/src/main/java/vn/utbridora/auth/modules/cooperation/api/DemandAiController.java) | DemandAiController.java, dòng 1–29: HTTP mapping và DTO được controller sử dụng | SAME_TEXT | CODE_VERIFIED; không chứng minh runtime; tin cậy cao trong phạm vi đọc |
| EVD-091 | AI_WORKING_TREE; A + working file | [`src/main/java/vn/utbridora/auth/screening/ScreeningAiController.java`](../../../../utbridora-t1-full-foundation/src/main/java/vn/utbridora/auth/screening/ScreeningAiController.java) | ScreeningAiController.java, dòng 1–20: HTTP mapping và DTO được controller sử dụng | SAME_TEXT | CODE_VERIFIED; không chứng minh runtime; tin cậy cao trong phạm vi đọc |
| EVD-092 | AI_WORKING_TREE; A + working file | [`src/main/java/vn/utbridora/auth/screening/ScreeningAiDrafts.java`](../../../../utbridora-t1-full-foundation/src/main/java/vn/utbridora/auth/screening/ScreeningAiDrafts.java) | ScreeningAiDrafts.java, dòng 1–46: ScreeningAiDrafts | SAME_TEXT | CODE_VERIFIED; không chứng minh runtime; tin cậy cao trong phạm vi đọc |
| EVD-093 | AI_WORKING_TREE; A + working file | [`src/main/java/vn/utbridora/auth/modules/internship/infrastructure/HrPreparationService.java`](../../../../utbridora-t1-full-foundation/src/main/java/vn/utbridora/auth/modules/internship/infrastructure/HrPreparationService.java) | HrPreparationService.java, dòng 1–146: HrPreparationService | SAME_TEXT | CODE_VERIFIED; không chứng minh runtime; tin cậy cao trong phạm vi đọc |
| EVD-094 | AI_WORKING_TREE; A + working file | [`src/main/java/vn/utbridora/auth/ai/AiConnectionSettings.java`](../../../../utbridora-t1-full-foundation/src/main/java/vn/utbridora/auth/ai/AiConnectionSettings.java) | AiConnectionSettings.java, dòng 1–59: AiConnectionSettings | SAME_TEXT | CODE_VERIFIED; không chứng minh runtime; tin cậy cao trong phạm vi đọc |
| EVD-095 | AI_WORKING_TREE; A + working file | [`src/main/java/vn/utbridora/auth/ai/AiAdmission.java`](../../../../utbridora-t1-full-foundation/src/main/java/vn/utbridora/auth/ai/AiAdmission.java) | AiAdmission.java, dòng 1–52: AiAdmission | SAME_TEXT | CODE_VERIFIED; không chứng minh runtime; tin cậy cao trong phạm vi đọc |
| EVD-096 | PROJECT_DOCUMENT; A + working file | [`docs/research/AI_V3_PROGRESS.md`](../../../../utbridora-t1-full-foundation/docs/research/AI_V3_PROGRESS.md) | AI_V3_PROGRESS.md, dòng 1–129: AI_V3_PROGRESS | CONTENT_DIFFERS | NEEDS_VERIFICATION với trạng thái lịch sử; tin cậy trung bình trong phạm vi đọc |
| EVD-097 | PROJECT_DOCUMENT; A + working file | [`docs/research/AI_PLAN_V1_RESEARCH_20261220.md`](../../../../utbridora-t1-full-foundation/docs/research/AI_PLAN_V1_RESEARCH_20261220.md) | AI_PLAN_V1_RESEARCH_20261220.md, dòng 1–222: AI_PLAN_V1_RESEARCH_20261220 | ABSENT_AT_COMMIT | NEEDS_VERIFICATION với trạng thái lịch sử; tin cậy trung bình trong phạm vi đọc |
| EVD-098 | AI_WORKING_TREE; A + working file | [`src/main/java/vn/utbridora/auth/modules/internship/ai/AiTaskPlannerService.java`](../../../../utbridora-t1-full-foundation/src/main/java/vn/utbridora/auth/modules/internship/ai/AiTaskPlannerService.java) | AiTaskPlannerService.java, dòng 1–584: AiTaskPlannerService | SAME_TEXT | CODE_VERIFIED; không chứng minh runtime; tin cậy cao trong phạm vi đọc |
| EVD-100 | PROJECT_DOCUMENT; local 22/12 | [`UTbridora_Codex_V3/UTbridora_Ke_hoach_AI_v3.md`](../../../../../UTbridora_Codex_V3/UTbridora_Ke_hoach_AI_v3.md) | UTbridora_Ke_hoach_AI_v3.md, dòng 1–318: UTbridora_Ke_hoach_AI_v3 | N/A | NEEDS_VERIFICATION với trạng thái lịch sử; tin cậy trung bình trong phạm vi đọc |
| EVD-101 | MAIN_BASELINE; B | [`src/main/resources/db/migration/main/V31__t3_weekly_reports.sql`](../../../src/main/resources/db/migration/main/V31__t3_weekly_reports.sql) | V31__t3_weekly_reports.sql, dòng 1–72: DDL/version/constraint lịch sử, không là schema DB live | SAME_TEXT | CODE_VERIFIED; không chứng minh runtime; tin cậy cao trong phạm vi đọc |
| EVD-102 | MAIN_BASELINE; B | [`src/main/resources/db/migration/main/V29__t3_submission_review_comment.sql`](../../../src/main/resources/db/migration/main/V29__t3_submission_review_comment.sql) | V29__t3_submission_review_comment.sql, dòng 1–65: DDL/version/constraint lịch sử, không là schema DB live | SAME_TEXT | CODE_VERIFIED; không chứng minh runtime; tin cậy cao trong phạm vi đọc |
| EVD-103 | MAIN_BASELINE; B | [`src/main/resources/db/migration/week4-t3/V38__t3_rubric_evaluation_history.sql`](../../../src/main/resources/db/migration/week4-t3/V38__t3_rubric_evaluation_history.sql) | V38__t3_rubric_evaluation_history.sql, dòng 1–65: DDL/version/constraint lịch sử, không là schema DB live | SAME_TEXT | CODE_VERIFIED; không chứng minh runtime; tin cậy cao trong phạm vi đọc |
| EVD-104 | MAIN_BASELINE; B | [`src/main/java/db/migration/base/V32__converge_week3_lineages.java`](../../../src/main/java/db/migration/base/V32__converge_week3_lineages.java) | V32__converge_week3_lineages.java, dòng 1–79: DDL/version/constraint lịch sử, không là schema DB live | SAME_TEXT | CODE_VERIFIED; không chứng minh runtime; tin cậy cao trong phạm vi đọc |
| EVD-105 | MAIN_BASELINE; B | [`src/main/java/vn/utbridora/auth/modules/internship/infrastructure/AssignmentManagementReadService.java`](../../../src/main/java/vn/utbridora/auth/modules/internship/infrastructure/AssignmentManagementReadService.java) | AssignmentManagementReadService.java, dòng 1–160: AssignmentManagementReadService | SAME_TEXT | CODE_VERIFIED; không chứng minh runtime; tin cậy cao trong phạm vi đọc |
| EVD-106 | MAIN_BASELINE; B | [`src/main/java/vn/utbridora/auth/notifications/NotificationWorker.java`](../../../src/main/java/vn/utbridora/auth/notifications/NotificationWorker.java) | NotificationWorker.java, dòng 1–35: NotificationWorker | SAME_TEXT | CODE_VERIFIED; không chứng minh runtime; tin cậy cao trong phạm vi đọc |
| EVD-107 | MAIN_BASELINE; B | [`src/main/java/vn/utbridora/auth/collaboration/CollaborationStreamController.java`](../../../src/main/java/vn/utbridora/auth/collaboration/CollaborationStreamController.java) | CollaborationStreamController.java, dòng 1–52: HTTP mapping và DTO được controller sử dụng | SAME_TEXT | CODE_VERIFIED; không chứng minh runtime; tin cậy cao trong phạm vi đọc |
| EVD-108 | AI_WORKING_TREE; A + working file | [`src/main/java/vn/utbridora/auth/modules/internship/ai/AiTaskPlannerClient.java`](../../../../utbridora-t1-full-foundation/src/main/java/vn/utbridora/auth/modules/internship/ai/AiTaskPlannerClient.java) | AiTaskPlannerClient.java, dòng1–463; provider/schema/fallback hoặc test method cụ thể | SAME_TEXT | CODE_VERIFIED; cao về code, runtime chưa kiểm |
| EVD-109 | AI_WORKING_TREE; A + working file | [`src/main/java/vn/utbridora/auth/modules/cooperation/ai/DemandDraftService.java`](../../../../utbridora-t1-full-foundation/src/main/java/vn/utbridora/auth/modules/cooperation/ai/DemandDraftService.java) | DemandDraftService.java, dòng1–95; provider/schema/fallback hoặc test method cụ thể | CONTENT_DIFFERS | CODE_VERIFIED; cao về code, runtime chưa kiểm |
| EVD-110 | AI_WORKING_TREE; A + working file | [`src/test/java/vn/utbridora/auth/modules/cooperation/ai/DemandDraftServiceTest.java`](../../../../utbridora-t1-full-foundation/src/test/java/vn/utbridora/auth/modules/cooperation/ai/DemandDraftServiceTest.java) | DemandDraftServiceTest.java, dòng1–91; provider/schema/fallback hoặc test method cụ thể | SAME_TEXT | TEST_PRESENT; cao về code, runtime chưa kiểm |
| EVD-111 | AI_WORKING_TREE; A + working file | [`src/test/java/vn/utbridora/auth/modules/internship/infrastructure/HrPreparationServiceTest.java`](../../../../utbridora-t1-full-foundation/src/test/java/vn/utbridora/auth/modules/internship/infrastructure/HrPreparationServiceTest.java) | HrPreparationServiceTest.java, dòng1–87; provider/schema/fallback hoặc test method cụ thể | SAME_TEXT | TEST_PRESENT; cao về code, runtime chưa kiểm |
| EVD-112 | AI_WORKING_TREE; A + working file | [`src/test/java/vn/utbridora/auth/screening/ScreeningAiDraftsTest.java`](../../../../utbridora-t1-full-foundation/src/test/java/vn/utbridora/auth/screening/ScreeningAiDraftsTest.java) | ScreeningAiDraftsTest.java, dòng1–51; provider/schema/fallback hoặc test method cụ thể | SAME_TEXT | TEST_PRESENT; cao về code, runtime chưa kiểm |
| EVD-113 | AI_WORKING_TREE; A + working file | [`src/main/java/vn/utbridora/auth/modules/cooperation/ai/DemandDraftFacts.java`](../../../../utbridora-t1-full-foundation/src/main/java/vn/utbridora/auth/modules/cooperation/ai/DemandDraftFacts.java) | DemandDraftFacts.java, dòng1–174; gợi ý catalog có điều kiện và tách câu chỉ dẫn AI-01 G3A.3 | CONTENT_DIFFERS | CODE_VERIFIED; source có thật, chưa runtime |
| EVD-114 | AI_WORKING_TREE; A + working file | [`src/main/java/vn/utbridora/auth/modules/cooperation/ai/DemandDraftText.java`](../../../../utbridora-t1-full-foundation/src/main/java/vn/utbridora/auth/modules/cooperation/ai/DemandDraftText.java) | DemandDraftText.java, dòng1–49; gợi ý catalog có điều kiện và tách câu chỉ dẫn AI-01 G3A.3 | CONTENT_DIFFERS | CODE_VERIFIED; source có thật, chưa runtime |
| EVD-115 | PROJECT_DOCUMENT; local22/12 | [`ai-v3-g3a3-20261222-r1/RESULTS.md`](../../../../../outputs/ai-v3-g3a3-20261222-r1/RESULTS.md) | RESULTS.md dòng1–46; bàn giao G3A.3,480 ca reported, API không mới, giới hạn mock/SQL/portal | N/A | TEST_RESULT_REPORTED; không raw JUnit parse, tin cậy trung bình |

## Bằng chứng tổng hợp và thao tác

| Evidence ID | Nguồn | Phạm vi / locator | Xác minh / giới hạn |
|---|---|---|---|
| EVD-050 | PROJECT_DOCUMENT + AI_WORKING_TREE | OUT/ai-v3-g4c1-20261222-r1: JAVA_FINAL/junit, NATIVE_FINAL/junit, UNIT_FINAL_R10.xml, BROWSER_FINAL_R10.xml | Parse độc lập 269 +4 Java, 156 unit, 190 browser; failure/error/skip=0. 33/33 file EVD-001–033 khớp actual/tested hash manifest Java/native/frontend; không chạy test. TEST_RESULT_REPORTED, mock/native cách ly; không production. |
| EVD-051 | AI_WORKING_TREE | Tìm boundary tên Jira/NiFi, api.github.com, atlassian và external_evidence/source_system trong Java main + frontend TS/TSX | 0 match, rg exit1; không chứng minh mọi script/service ngoài không có connector. Tin cậy trung bình; kiểm lại khi tích hợp. |
| EVD-052 | AI_COMMITTED + AI_WORKING_TREE | Git DataFlow show/diff/ls-tree trên A/B; so từng file với A | EVD-002 khác A; 10/33 file đầu không tồn tại tại A; không suy staged/untracked. Nhánh/ref đọc được; AI Git status UNKNOWN. |
| EVD-053 | MAIN_CURRENT | `git rev-parse refs/remotes/origin/main`, `git log -1` tại DataFlow | origin/main local=B, ngày commit19/12/2026; chưa liên hệ remote, không claim GitHub hiện tại. |
| EVD-054 | MAIN_BASELINE | Tìm tên và từ khóa timesheet/attendance/check-in/daily-report/worklog trong backend/frontend internship; inventory compose/CI | 0 match về nhật ký/attendance trong phạm vi này. Jenkins/SonarQube không tìm thấy file cấu hình theo tên đã tìm; chưa loại trừ service ngoài. NOT_FOUND có giới hạn. |
| EVD-055 | PROJECT_DOCUMENT + AI_WORKING_TREE | OUT/ai-v3-g3a3-20261222-r1/TEST_RESULTS.json, status; AI progress EVD-096:3–15; helper EVD-113/114 | Progress và EVD-110 đổi đồng thời; đã refresh.480 ca chỉ TEST_RESULT_REPORTED, raw JUnit/attribution chưa parse. RESULTS.md lúc đầu chưa có, cuối phiên đã đọc EVD-115; không cộng G4C.1. Hash TEST_RESULTS `8a71d8e1601363246c6ba44c38c0231777529de50af2906b9a6aab2c6772b373`. Không ảnh hưởng boundary external evidence. |
| EVD-300 | USER_CONTEXT | Chat: Updated Execution Context và yêu cầu gốc G0.3 bổ sung 22/12/2026 | USER_CONFIRMED: khảo sát, 22 tài liệu, desktop, 1 dev/15 ngày/90–120 h, chỉ ghi discovery, AI read-only, không G0.4/code/build/runtime. Tên đề tài và kiến trúc còn dự kiến. |

## Official documentation đã mở ngày 22/12/2026

Tài liệu component hiển thị NiFi 2.13.0 khi đọc; đây là reference kiểm tra 2.x, **chưa pin bản triển khai**. Không suy có đầy đủ NAR/JDBC driver trong môi trường local; phải kiểm ở foundation sau khi duyệt. Tin cậy cao về trang chính thức, NEEDS_VERIFICATION về lắp đặt/chạy thực tế.

| Evidence ID | Nhà cung cấp / locator | Nguồn URL | Điều hỗ trợ |
|---|---|---|---|
| EVD-200 | ListFile | [Tài liệu chính thức](https://nifi.apache.org/components/org.apache.nifi.processors.standard.ListFile/) | Danh sách file, phối hợp FetchFile |
| EVD-201 | FetchFile | [Tài liệu chính thức](https://nifi.apache.org/components/org.apache.nifi.processors.standard.FetchFile/) | Đọc file; Completion Strategy None bảo toàn nguồn |
| EVD-202 | GetFile | [Tài liệu chính thức](https://nifi.apache.org/components/org.apache.nifi.processors.standard.GetFile/) | Mặc định không giữ file nguồn; không chọn làm mặc định |
| EVD-203 | InvokeHTTP | [Tài liệu chính thức](https://nifi.apache.org/components/org.apache.nifi.processors.standard.InvokeHTTP/) | HTTP cấu hình method/URL/timeout |
| EVD-204 | ExcelReader | [Tài liệu chính thức](https://nifi.apache.org/components/org.apache.nifi.excel.ExcelReader/) | Controller Service nifi-poi-nar; XLS/XLSX |
| EVD-205 | CSVReader | [Tài liệu chính thức](https://nifi.apache.org/components/org.apache.nifi.csv.CSVReader/) | Controller Service đọc CSV/schema/header |
| EVD-206 | JsonTreeReader | [Tài liệu chính thức](https://nifi.apache.org/components/org.apache.nifi.json.JsonTreeReader/) | Controller Service đọc record JSON |
| EVD-207 | JsonRecordSetWriter | [Tài liệu chính thức](https://nifi.apache.org/components/org.apache.nifi.json.JsonRecordSetWriter/) | Controller Service ghi JSON RecordSet |
| EVD-208 | ConvertRecord | [Tài liệu chính thức](https://nifi.apache.org/components/org.apache.nifi.processors.standard.ConvertRecord/) | Chuyển định dạng với reader/writer phù hợp |
| EVD-209 | UpdateRecord | [Tài liệu chính thức](https://nifi.apache.org/components/org.apache.nifi.processors.standard.UpdateRecord/) | RecordPath biến đổi trường |
| EVD-210 | ValidateRecord | [Tài liệu chính thức](https://nifi.apache.org/components/org.apache.nifi.processors.standard.ValidateRecord/) | Schema route valid/invalid |
| EVD-211 | QueryRecord | [Tài liệu chính thức](https://nifi.apache.org/components/org.apache.nifi.processors.standard.QueryRecord/) | Calcite SQL trên records của FlowFile |
| EVD-212 | RouteOnAttribute | [Tài liệu chính thức](https://nifi.apache.org/components/org.apache.nifi.processors.standard.RouteOnAttribute/) | Routing theo thuộc tính |
| EVD-213 | DetectDuplicate | [Tài liệu chính thức](https://nifi.apache.org/components/org.apache.nifi.processors.standard.DetectDuplicate/) | Dedupe cache FlowFile attributes, có age-off |
| EVD-214 | PutDatabaseRecord | [Tài liệu chính thức](https://nifi.apache.org/components/org.apache.nifi.processors.standard.PutDatabaseRecord/) | Transaction theo nhóm record; không bảo đảm exactly-once liên hệ thống |
| EVD-215 | DBCPConnectionPool | [Tài liệu chính thức](https://nifi.apache.org/components/org.apache.nifi.dbcp.DBCPConnectionPool/) | Pool/JDBC driver config; service NAR riêng |
| EVD-216 | RetryFlowFile | [Tài liệu chính thức](https://nifi.apache.org/components/org.apache.nifi.processors.standard.RetryFlowFile/) | Vòng retry có giới hạn |
| EVD-217 | LogAttribute | [Tài liệu chính thức](https://nifi.apache.org/components/org.apache.nifi.processors.standard.LogAttribute/) | Allowlist thuộc tính, tránh log payload |
| EVD-218 | NiFi User Guide | [Tài liệu chính thức](https://nifi.apache.org/nifi-docs/user-guide.html) | Queue/back pressure, parameter context/process group, provenance UI |
| EVD-219 | NiFi Admin Guide | [Tài liệu chính thức](https://nifi.apache.org/nifi-docs/administration-guide.html) | Java 21, repository/content retention và replay có điều kiện |
| EVD-220 | GitHub pagination | [Tài liệu chính thức](https://docs.github.com/en/rest/using-the-rest-api/using-pagination-in-the-rest-api) | Link header / per_page theo endpoint |
| EVD-221 | GitHub rate limits | [Tài liệu chính thức](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api) | Hạn mức theo phương thức xác thực, không giả định quota |
| EVD-222 | Jira REST v3 | [Tài liệu chính thức](https://developer.atlassian.com/cloud/jira/platform/rest/v3/intro/) | Auth, permission, pagination; phải chốt endpoint/version |
| EVD-223 | Jenkins API | [Tài liệu chính thức](https://www.jenkins.io/doc/book/using/remote-access-api/) | Remote read API/XML/JSON; quyền instance riêng |
| EVD-224 | SonarQube API | [Tài liệu chính thức](https://docs.sonarsource.com/sonarqube-server/extension-guide/web-api) | API theo version, bearer token và quyền |
| EVD-225 | Sheets limits | [Tài liệu chính thức](https://developers.google.com/workspace/sheets/api/limits) | Quota và backoff; chưa kiểm project cụ thể |

## Fingerprint snapshot

| Evidence ID | SHA-256 file bytes |
|---|---|
| EVD-001 | `6262335978484e813f79d1738b5b8aaf42c199b2bfe7ee4ddbbfe311c946c921` |
| EVD-002 | `d07fbb7afe0db8b564b5666cb803f11268ec304209db06dea75ba27db85a543c` |
| EVD-003 | `c5dd7c7e01c947efd0b315682d9f93f0e518e2f733a8fb0561fbe11b68012fe5` |
| EVD-004 | `e257b31696de615e62aef4c41ecff5b5420374ff6bf8950999d50e035e289042` |
| EVD-005 | `efa965b4ea03f09cce1e3cad41f3c75d03a9f18fe5aa883fa4c39faa06496b1e` |
| EVD-006 | `9b5ea7561cf17c7dd2add7ed72fc50779e44e9151df341da2f7d47793ef86daf` |
| EVD-007 | `49adab6f9dcbac878136723d4c3ac3726eb18689fc6bd29952a1692d8d28559e` |
| EVD-008 | `dc479cb8f75133b2d9282ed927e37a6496e7b35941360770c3fa72d7c6abffd3` |
| EVD-009 | `fba90f601e2d7e15024adee65ede707b0bf3e19b30c1fa16ace52c8b9a45e1e3` |
| EVD-010 | `c78891fa6099f34c35c0c18eccd764e3f111c8a35be59180505f48f698ec23ff` |
| EVD-011 | `92c2f7de086e7bbfadd80e9842b835806c98a04fefaf7b24549ec5ddbc64934e` |
| EVD-012 | `efa5d3f8c4ca63759b37eba8e0ef0aa9db968f0020611c2c802585a205fe0c3a` |
| EVD-013 | `8dce563f1e120b6622b6ddcf7069cbd4c82a34cb6631ee6c46cbb6a8058cdeba` |
| EVD-014 | `1757ed4ebb1781ad8e5d7fa3a4b2a0459444390b5c4f839fb0cdfdf05e711dee` |
| EVD-015 | `5e58b47734b5468c1dcd184e3bd245cc57f6060f244c5f0f0106cfd960e3dc79` |
| EVD-016 | `28bc235c9bb9b3c912af50f96d2ddf31de856fdb5097e3749128de72c9cb864b` |
| EVD-017 | `d4c4e1825a6387277fec156bfcf206c1cdc56fa95e121d4d6e3fd8a9f2754d9a` |
| EVD-018 | `8325f43251011004625a3b0bdf98d341b1fe3d96e9a54b989a018e8c8f9b450d` |
| EVD-019 | `b899ae6e54b53efa0769a8dbda1c798838911c61f6d926c79c93f7162693e3b9` |
| EVD-020 | `846bddf4fb931ef6daf8761017367279095ff24b60c8122ec380ae2afc5ad7de` |
| EVD-021 | `bb3aca47b3bca831b2431ee284a3b01ffeeb0239b2391d6d32adb8d004a56072` |
| EVD-022 | `9ca7bfae6831f5df1e41d29819869a39f8ce015c1b8e66b0975cec9efd0f0b8c` |
| EVD-023 | `c11cf9fb6fc68eedea3c3a90d6a260636bdbe53517fc3100e17fc8e2dde712e0` |
| EVD-024 | `880f8f75532cbea34335ab5750f3458f08c471cd1becf9aa034f22f9218f8753` |
| EVD-025 | `438a59e94183de3d7353182e3f2c1ca93ca3c211605541d54477f07b6409846f` |
| EVD-026 | `1664d3fe9ad0d06a4a58607b1693b328149c5d12953f8d2a5561ab664027d489` |
| EVD-027 | `15eb74c135f0fabe9feee5283213d33d76597188a437759579bdb26887bfe0dc` |
| EVD-028 | `7d51bfcd72bd22aba35f62a2116d5196c57a319aaf21ece6c907ea782140b726` |
| EVD-029 | `7cac80234ec5ea336ea61111a58d55422ddd0f28a83598cd6ebb118561ab8d05` |
| EVD-030 | `960f3d5a734cd1a7dae8e2e5398288a5f021bfa2a3c8a40861d3ab7b46f150e5` |
| EVD-031 | `4a18484a0d2c8cb05bac7c7537db8f0feeae2a88eb874b873956b18f04d683d8` |
| EVD-032 | `3f921845d88d6efa8a26aeda18e2be6f015b02a82e13f65f403c332f419f6a72` |
| EVD-033 | `04b937557e678ba444898c1329357e895b8a101f588c35ca656c0a5f4934d3b6` |
| EVD-040 | `934a9cd718efa5cfa5fb158bc927162e4f92b78f139011abcecda95c2382f33a` |
| EVD-041 | `3519782feb2c67f67bfcad518198d7266510a2ba4fdd4a5169b5b314d383ec97` |
| EVD-042 | `83e77183b3d92efd6bec3479073aed2412a7b87da51fc0ace58688c09eb6155c` |
| EVD-043 | `d98b40b77c7506d40f48b51c81388a747c3fc9fd9fa8981487858c70c3bc300a` |
| EVD-044 | `887b0eff829e5dd2bd99f15bfe53960d29713e1559f6cfc2854160cbe2a50b75` |
| EVD-060 | `a43bcad1d8deafd78cf344921b3048aa06e5e8895263b72d27ae89d54b783c78` |
| EVD-061 | `1da2fa34da9d0d1a353aa9aa5dc970ac42495cc21724c12a2d683da80118a393` |
| EVD-062 | `33c2229efd3b77b5a919aa52e6f8a6487c142f5a4eed40d638582a91ea6a356a` |
| EVD-063 | `73b8ddfb9c9e40a0fc34c5c2c50493bac944077847ca9feebc09cefd0952150d` |
| EVD-064 | `4a9d1d853f3647fc93c5568983b4690825c65914d44acca7a2b52e2394e822bc` |
| EVD-065 | `7e7dedd7a820bc50d7c77a41875efeeb171962776f6931104a58cf4f2a37190a` |
| EVD-066 | `a67fc362f769c7c040e6e39eb798825973f6f2c9339b5a65750f9d86318b31c6` |
| EVD-067 | `fc4c97dcf4f42b3f6ff9f0da8c5dca559b09c91f6270da93c5bcaebaabcd5beb` |
| EVD-068 | `d8c047da6b7cfb511c4ad2c95168fb659ef523a7396a5d5d363b2d5a5e617ad7` |
| EVD-069 | `f5113ef1874315f3a1b8773d0e971aae5a040136a49bca19eae247417a0ef0fe` |
| EVD-070 | `fdc8a4200dd45a584892039de25f916094c925448c9885cd27e9158a6eba3206` |
| EVD-071 | `71a24124b455a6a3da5f89a04cc51830650b44e718e9862b50b87ca298ba215e` |
| EVD-072 | `1eab7ede101360de573ba60c7220f3c11ac6ec4f9490fa885d458a4081192a17` |
| EVD-073 | `619c8bde0a8fdb81a8ec4b06de05dac266fcb1364fc7135cdd776f65ad712f06` |
| EVD-074 | `db5775c994138238eb69ca7f54d8a09c708aadbde68aeecae61dddb29529d8d3` |
| EVD-075 | `ef3fd8d3c81505371ec06e382a267d08a4755ca744a724cd1ad569d3f09d94ea` |
| EVD-076 | `b9fae33fc22dbb3f494a7d2fb6e1a64f4f97f2ec2743c720db686bad0f0c2aad` |
| EVD-077 | `4850002551cda7103e492296c7ad92aa29a2884479a39a8bbe941633202acbe1` |
| EVD-078 | `97885f87bc6215584acd2a84391eeb614405d8da98004b2df4e6c18556741a1e` |
| EVD-079 | `cd818fd726357d8d5de0b222cb9c103a717afca231f4ae5bb213f1ac24d67c9a` |
| EVD-080 | `cd6d0b31da63af92a3be08ba6ed8794459bd9e2b80474032e9e60034eb9b1104` |
| EVD-081 | `a1389e74c505395f1384ecfa2728824c9ae7e4278f68ad9af6b0b50b212e3f88` |
| EVD-082 | `d4adf4d1303241ae2ceca1f442ac1a9a74921d804146165bcd51ee1fde2b1a18` |
| EVD-083 | `0b5a190a490f2c606874141a742b6fc68576252dcc4816e4737300b007f8074b` |
| EVD-084 | `d10a0140a99059f1265848d2d1ae083785a709bbf4f34608316d27a1e210a332` |
| EVD-085 | `c23fb924aa4b9c98e0a909dbb41d63363641fe8f4b3461aeb1be33542ab4f9fd` |
| EVD-086 | `ece96c5f6718f988747172fb49ca91bef0c3a9605a2af0a1a24bd78d097bfdc8` |
| EVD-087 | `d740d38d368b7e56cf8d73e47b796fbebd23d5735390d94909b8684ca9533136` |
| EVD-088 | `134704e7ed868f2891b397357c2db1fd65ea25a950d2c0a21c0cdaaa31e859b7` |
| EVD-089 | `da0ea8abaf15d31d382d781233c2b7aa75d75b7616b782b667252f7dc50fcf5a` |
| EVD-090 | `059687176eafa0642139eace1b4d760d759046242f4245260b06c6ba45d74890` |
| EVD-091 | `9d2d19d77a4afaa8880397aaceed41f8446b82978a26aa8e54987b35273d4da1` |
| EVD-092 | `12786ebf250309ad0416d9254345421a4c2fc7849766695ec8b77b96c89ce2b7` |
| EVD-093 | `b026ec188d0180975b800c90daa151b42afbefa6d63ef2fc5339de2516c9b08f` |
| EVD-094 | `8582637323c3b3491874b8ec0d2ed0bb841c8ca2683a46e2eb0977457b1b7fdc` |
| EVD-095 | `495d6bcca42a84d8f005a91f5ce55835dd53cea176e23194f1dd0484d36771f4` |
| EVD-096 | `4cc8771693cf37e405c902211c03b8ae5114c1c09abb1c37656ae0499f7e0c3a` |
| EVD-097 | `3318b191cf1a4da20b4298f8e58af05bd19e063cfdd1b88346fba077128d06f5` |
| EVD-098 | `d527fc368d0dbf46aadd4c9fb440b852cc03c5d74d2f7092fbc77c6630f1c1ef` |
| EVD-100 | `9fe730880dfb8aa7a4fa4884a94cc5e9a6d351e079837baa56b4b07c23fadf57` |
| EVD-101 | `dd9291748abb25cc18195f97191d48e43a3b7c09cbf73125c6e89794708447f0` |
| EVD-102 | `07c65ce97f59deabf373a450c0b2188aa064244b7581f3174fa1090e16a2a48a` |
| EVD-103 | `59756f32a40e155b8fa8ef619e9c0d4cef8dd918cd66f916c0984c635b612dbd` |
| EVD-104 | `812260cd67c6e2ea31d5f682ac3b711ef69639090411a3496fa953979bfee129` |
| EVD-105 | `e2c576bd9e16eb0e073dd860102184eddb1bc9ced2bd6988df2cc50e78f6a5bf` |
| EVD-106 | `8138c9bc4613e1836b680944f2a6532db278b5e3177c946ca8456eecc8072e4f` |
| EVD-107 | `a1fa37a4624f58c2724102a12ebc1100df9f0d6f366630e5c2a1e3f635be5fa9` |
| EVD-108 | `af9df6a58a8bb01dc6f34ba384009696e9a89282591b5364b4dad83aba5f1968` |
| EVD-109 | `f991fa6d21f600d1719a885c8c137523aef17f233b3258773f20aca54fa919e3` |
| EVD-110 | `0be2aa7f53663f06a7004624eb0ac71e98d8a7af986e6c97221b2d6f1dd35dd5` |
| EVD-111 | `ad30170d529b7d9a526a7c787ea6e0f06377777fa39a76fcaaa867ba56156cec` |
| EVD-112 | `8455c756c53d48f31ae21e0569a44694a2f6da4bb9647bd3b494e8bce20bc56f` |
| EVD-113 | `41611163574d587a4d6cf585b0b57685803c972821762a6130f3acc36dda56b0` |
| EVD-114 | `1b6d1599c057b105cb22ec6b36ab3ac072f35d078c80ac2a7e5e23a9183b4dd6` |
| EVD-115 | `c4dcc3009a0ed3ec06689cae7da2c498ae0a68768308fa739f8b101a6a399863` |

## Coverage limitations

Không đọc secret/tài khoản thật/binary index/ảnh hoặc dependencies build. Không fetch; MAIN_CURRENT chỉ ref local. V1 có bản research EVD-097; V2 chưa tìm được bản gốc có thể đọc trong phạm vi tài liệu đã xác định (UNKNOWN), V3 đọc Markdown EVD-100. Lời khai lịch sử đã duyệt nằm ở EVD-096/040/041 không biến các thiết kế mới của DataFlow thành USER_CONFIRMED. G0.3 có lần kiểm cuối lịch sử. G0.3.2 chỉ đối chiếu 15 fingerprint được phản biện; không rehash toàn AI hoặc suy HEAD hiện tại từ ref cũ. Dẫn nguồn ngoài không phải lời cho phép thao tác trên ứng dụng hay hạ tầng.

## Drift đã xử lý

Kiểm hash phát hiện EVD-096 (progress) và EVD-110 (test AI-01) đổi trong lúc G0.3 chạy; đã đọc lại đúng2 file và mở thêm helper phụ thuộc EVD-113/114. Progress mới báo G3A.3 PASS kỹ thuật mock cho AI-01 mô tả tự nhiên. Source hiện có tách câu chỉ dẫn/phủ định và gợi ý Java/Git/ngành từ catalog khi yêu cầu, không thay Spring Boot/MySQL bằng từ gần nghĩa. Đây là mở rộng soạn nhu cầu, không connector hay đối soát work evidence đa nguồn. G5/G6 vẫn PLANNED. Bản progress cũ ghi G3A.3 chỉ đề xuất là **lịch sử**, đã bị thay bởi snapshot mới.

EVD-055 ghi TEST_RESULTS.json mới đã đọc metadata, status `PASS within selected scopes`; progress nêu346 Java/58 unit/76 browser =480. **Chưa parse raw JUnit/attribution của G3A.3**, và RESULTS.md lúc kiểm đầu chưa có; sau đó đã đọc bàn giao mới EVD-115. Vì vậy chỉ TEST_RESULT_REPORTED cho480, không cộng vào619 G4C.1, không RUNTIME_VERIFIED và không claim đã kiểm toàn bộ UX G3A.3. Các kết luận trùng lặp DataFlow giữ nguyên vì scope mới vẫn AI-01/canonical demand; phần catalog normalization hiện hữu càng cần reuse thay vì xây taxonomy/AI riêng.



## QA G0.3 lịch sử — đã đính chính tại G0.3.2

Sau refresh2 file drift EVD-096/110, mở thêm helper EVD-113/114 và bàn giao EVD-115, kiểm lại **93/93 file giữ nguyên hash**, AI ref vẫn31dd38df và DataFlow baseline/branch giữ nguyên. Bộ22 file:126 Evidence IDs định nghĩa duy nhất,226links (93source links) không hỏng,41 bảng đúng số cột; không phát hiện lỗi ID/UTF-8/fence/credential pattern trong lần kiểm đó. QA này đã bỏ sót 15 SHA-256 có khoảng trắng; khẳng định không lỗi định dạng fingerprint trước đây bị rút lại. Git chỉ22 file discovery untracked, không tracked changes hoặc path ngoài discovery. Đây là kiểm chứng tài liệu/source snapshot, không ứng dụng runtime.


## G0.3.1 — Làm rõ snapshot và khả năng review độc lập

Đã đọc lại riêng EVD-096 do dẫn chiếu dòng bị lệch và hash tài liệu tiến độ thay đổi. Snapshot cập nhật có129 dòng, SHA-256 nằm ở bảng fingerprint; đầu tài liệu vẫn ghi G3A.3 PASS kỹ thuật mock và G5/G6 chờ giao. Tài liệu có bổ sung ghi nhận runtime local của một nhiệm vụ khác; G0.3.1 chỉ đọc lời khai PROJECT_DOCUMENT, không truy cập runtime, không nâng thành RUNTIME_VERIFIED. Dòng cũ cuối progress nói G3A.3 chưa triển khai là lịch sử được chính tài liệu đánh dấu.92 file nguồn còn lại giữ bằng chứng snapshot G0.3, không khảo sát hay rehash toàn bộ trong G0.3.1.

Gói ZIP chỉ chứa22 Markdown theo whitelist.84 liên kết giữa tài liệu mở được ngay sau giải nén tại cùng một thư mục;93 liên kết source tương đối đã xác minh trong workspace gốc, nhưng source không được phép đưa vào ZIP nên không tự đầy đủ trong gói độc lập.49 liên kết web là tài liệu công khai đã ghi nguồn ở G0.3, không truy cập lại Internet ở G0.3.1. Người phản biện có thể kiểm logic/traceability của tài liệu; kiểm chứng lại code cần quyền đọc đúng source snapshot/commit tương ứng. Không dùng việc liên kết source mở được tại máy này để tuyên bố gói ZIP tự chứa source evidence.
## G0.3.2 — R01: đối chiếu fingerprint, không thay snapshot lịch sử

Regex kiểm toàn bộ 93 ô fingerprint: `^[0-9a-fA-F]{64}$`. Phát hiện 15 ô sai; phục hồi từ hash gốc đã thu khi đọc file, sau đó Get-File Hash đúng 15 file liên quan lúc 14: 29: 12 +07: 00. 14 file hiện tại khớp hash gốc. Riêng EVD-033 đã drift; đọc hash đúng bản lưu đầu vào G4 C.1 trong thư mục workspace của gói kiểm thử lịch sử, khớp hash gốc. Không sao chép source, không cập nhật hash hiện tại vào hàng lịch sử.

| Evidence | Hash lịch sử sau phục hồi | Đối chiếu byte G0.3.2 | Giới hạn |
|---|---|---|---|
| EVD-005 | `efa965b4ea03f09cce1e3cad41f3c75d03a9f18fe5aa883fa4c39faa06496b1e` | CURRENT_BYTES_MATCH_HISTORICAL_HASH | Chỉ file này ở thời điểm kiểm; không xác nhận toàn AI |
| EVD-012 | `efa5d3f8c4ca63759b37eba8e0ef0aa9db968f0020611c2c802585a205fe0c3a` | CURRENT_BYTES_MATCH_HISTORICAL_HASH | Chỉ file này ở thời điểm kiểm; không xác nhận toàn AI |
| EVD-022 | `9ca7bfae6831f5df1e41d29819869a39f8ce015c1b8e66b0975cec9efd0f0b8c` | CURRENT_BYTES_MATCH_HISTORICAL_HASH | Chỉ file này ở thời điểm kiểm; không xác nhận toàn AI |
| EVD-025 | `438a59e94183de3d7353182e3f2c1ca93ca3c211605541d54477f07b6409846f` | CURRENT_BYTES_MATCH_HISTORICAL_HASH | Chỉ file này ở thời điểm kiểm; không xác nhận toàn AI |
| EVD-029 | `7cac80234ec5ea336ea61111a58d55422ddd0f28a83598cd6ebb118561ab8d05` | CURRENT_BYTES_MATCH_HISTORICAL_HASH | Chỉ file này ở thời điểm kiểm; không xác nhận toàn AI |
| EVD-033 | `04b937557e678ba444898c1329357e895b8a101f588c35ca656c0a5f4934d3b6` | HISTORICAL_COPY_BYTES_MATCH; CURRENT_DRIFT | Bản lưu ai-v3-g4 c 1-20261222-r 1/workspace; hash working mới 3745927ef8632983027a6c8a16326a7780780a39908b107e0176bd9594b844e7; không tái audit hành vi mới |
| EVD-063 | `73b8ddfb9c9e40a0fc34c5c2c50493bac944077847ca9feebc09cefd0952150d` | CURRENT_BYTES_MATCH_HISTORICAL_HASH | Chỉ file này ở thời điểm kiểm; không xác nhận toàn AI |
| EVD-071 | `71a24124b455a6a3da5f89a04cc51830650b44e718e9862b50b87ca298ba215e` | CURRENT_BYTES_MATCH_HISTORICAL_HASH | Chỉ file này ở thời điểm kiểm; không xác nhận toàn AI |
| EVD-074 | `db5775c994138238eb69ca7f54d8a09c708aadbde68aeecae61dddb29529d8d3` | CURRENT_BYTES_MATCH_HISTORICAL_HASH | Chỉ file này ở thời điểm kiểm; không xác nhận toàn AI |
| EVD-075 | `ef3fd8d3c81505371ec06e382a267d08a4755ca744a724cd1ad569d3f09d94ea` | CURRENT_BYTES_MATCH_HISTORICAL_HASH | Chỉ file này ở thời điểm kiểm; không xác nhận toàn AI |
| EVD-086 | `ece96c5f6718f988747172fb49ca91bef0c3a9605a2af0a1a24bd78d097bfdc8` | CURRENT_BYTES_MATCH_HISTORICAL_HASH | Chỉ file này ở thời điểm kiểm; không xác nhận toàn AI |
| EVD-087 | `d740d38d368b7e56cf8d73e47b796fbebd23d5735390d94909b8684ca9533136` | CURRENT_BYTES_MATCH_HISTORICAL_HASH | Chỉ file này ở thời điểm kiểm; không xác nhận toàn AI |
| EVD-094 | `8582637323c3b3491874b8ec0d2ed0bb841c8ca2683a46e2eb0977457b1b7fdc` | CURRENT_BYTES_MATCH_HISTORICAL_HASH | Chỉ file này ở thời điểm kiểm; không xác nhận toàn AI |
| EVD-106 | `8138c9bc4613e1836b680944f2a6532db278b5e3177c946ca8456eecc8072e4f` | CURRENT_BYTES_MATCH_HISTORICAL_HASH | Chỉ file này ở thời điểm kiểm; không xác nhận toàn AI |
| EVD-115 | `c4dcc3009a0ed3ec06689cae7da2c498ae0a68768308fa739f8b101a6a399863` | CURRENT_BYTES_MATCH_HISTORICAL_HASH | Chỉ file này ở thời điểm kiểm; không xác nhận toàn AI |

EVD-033 là AI_WORKING_TREE lịch sử; bản sao test khớp bytes không chứng minh mọi source AI hiện tại giống snapshot. 78 fingerprint còn lại chỉ **FORMAT_VALID; NOT_INDEPENDENTLY_VERIFIED trong G0.3.2** (giữ chứng cứ G0.3/G0.3.1). EVD-096 giữ hash refresh G0.3.1, không phục hồi hash cũ. Kết quả 93/93 đúng định dạng không có nghĩa 93/93 source matched trong phiên này. Nguyên nhân phù hợp quan sát: bước chuẩn hóa khoảng cách văn bản trước đây chèn khoảng trắng vào chuỗi hex; không áp dụng bước đó lên hash/code ở v1.1.

## G0.3.2 — R12: phạm vi bằng chứng độc lập

ZIP chỉ chứa 22 Markdown, **93 source links không chứa bytes source**. Liên kết tương đối ngoài gói chỉ mở khi người đọc có đúng workspace; GitHub main không chứng minh AI chưa commit. So SAME_TEXT là so nội dung chuẩn hóa EOL, không phải so raw SHA. Trong Overlap Matrix, từng cột nêu M (MAIN_BASELINE), C (AI_COMMITTED), W (AI_WORKING_TREE lịch sử), P (PROJECT_DOCUMENT); thiếu so commit phù hợp thì giữ UNKNOWN. NOT_FOUND chỉ có hiệu lực trong phạm vi tìm đã ghi, không chứng minh toàn repo không có.

USER_CON TEXT EVD-300 được bổ sung bởi yêu cầu G0.3.2; bản Independent Review v1.0 do người dùng cung cấp là đầu vào phản biện R01–R12, không phải bằng chứng runtime hay quyết định sản phẩm đã phê duyệt. Báo cáo phản biện đòi sửa đổi; trạng thái độc lập mới là **RE-REVIEW PENDING**. Các ví dụ mã dưới là trích ngắn từ snapshot đã quan sát, không chứa credential; xem hash lịch sử trong bảng fingerprint, không tuyên bố byte hiện tại được hash lại ngoài 15 trường hợp R01.

**EVD-002 — src/main/java/vn/utbridora/auth/modules/internship/ai/WeeklyDraftTimeline.java**. Revision A + working lịch sử, quan sát G0.3 ngày 22/12/2026; SHA-256 `d07fbb7afe0db8b564b5666cb803f11268ec304209db06dea75ba27db85a543c`. So commit A: CONTENT_DIFFERS; baseline B: ABSENT_AT_COMMIT. Trích dòng (không phải chương trình thực thi):

```text
22:           SELECT a.id,t.title FROM internship_task_assignments a
25:         SELECT e.* FROM (
26:           SELECT a.id assignment_id,a.title,'ASSIGNED' event_kind,l.created_at event_at,0 version_no,NULL comment
27:           FROM own a JOIN audit_logs l ON l.resource_id=a.id AND l.resource_type='task_assignment'
```

**EVD-030 — src/main/java/vn/utbridora/auth/modules/internship/api/ReportJson.java**. Revision A + working lịch sử, quan sát G0.3 ngày 22/12/2026; SHA-256 `960f3d5a734cd1a7dae8e2e5398288a5f021bfa2a3c8a40861d3ab7b46f150e5`. So commit A: SAME_TEXT; baseline B: SAME_TEXT. Trích dòng (không phải chương trình thực thi):

```text
23:         return parse(body, Set.of("caseId", "weekStart", "completedWork", "difficulties", "nextPlan", "evidenceFileIds"),
28:         return parse(body, Set.of("expectedVersion", "completedWork", "difficulties", "nextPlan", "evidenceFileIds"),
33:         return parse(body, Set.of("expectedVersion"), f -> new SubmitReport(version(f.get("expectedVersion"))));
36:         return parse(body, Set.of("expectedVersion", "comment"),
```

**EVD-028 — src/main/java/vn/utbridora/auth/modules/internship/infrastructure/WeeklyReportFileAdapter.java**. Revision A + working lịch sử, quan sát G0.3 ngày 22/12/2026; SHA-256 `7d51bfcd72bd22aba35f62a2116d5196c57a319aaf21ece6c907ea782140b726`. So commit A: SAME_TEXT; baseline B: SAME_TEXT. Trích dòng (không phải chương trình thực thi):

```text
19:         var resource = new ResourceRef(ResourceType.WEEKLY_REPORT, reportId.toString());
21:             FileDto file = clean ? files.requireCleanBound(id.toString(), resource, FilePurpose.WEEKLY_REPORT, context)
24:                     || file.purpose() != FilePurpose.WEEKLY_REPORT || file.deletedAt() != null) {
27:             if (file.scanStatus() != FileMetadata.ScanStatus.PENDING && file.scanStatus() != FileMetadata.ScanStatus.CLEAN) {
```
