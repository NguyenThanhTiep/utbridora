# 09. Đối chiếu bảy tính năng

> Audit source ngày 20/12/2026, HEAD `c4468edfbfa7e43c49b0ef5207b03b2a94d6c8d2`. Chưa triển khai. Trạng thái runtime/DB/provider thật được ghi riêng là UNVERIFIED.

Nguồn yêu cầu: UTbridora_Ke_hoach_AI_v1.md v1.0 ngày 20/12/2026, đúng bản người dùng cung cấp; hash trong SOURCE_MAP.plan. Nội dung là đề xuất, chưa tự trở thành nghiệp vụ đã phê duyệt. Các tên file/API/DTO dưới nhãn PROPOSED chỉ là kế hoạch thay đổi, chưa tồn tại hoặc chưa được triển khai.

| Mã | Toàn tính năng | Phần AI theo kế hoạch | Tái sử dụng chính |
| --- | --- | --- | --- |
| AI-01 | PARTIAL | MISSING | Form nhu cầu, reference/catalog, validation, draft/revision, version, khóa chống trùng và audit đã có. Chưa có API AI điền nháp nhu cầu theo mô tả. |
| AI-02 | PARTIAL | MISSING | Đã có kế hoạch nhiều vòng, mẫu đề, bài làm, phỏng vấn/meeting, kết quả và công bố; progression EACH_ROUND/AUTO/MANAGER. Chưa có lớp sinh draft kế hoạch/đề/rubric vào form. |
| AI-03 | PARTIAL | PARTIAL | Create cohort, intake preview/selection, group preview/confirm, assignment và lời mời Mentor có sẵn. Group preview chia theo sĩ số/thứ tự case, giữ snapshot versions và hạn 15 phút. |
| AI-04 | PARTIAL | PARTIAL | AI chia task, sanitize roster, balancing guardrail, UI sửa/bỏ chọn/rebalance; commit đi qua runtime.createTask và ledger; HR có thể chuyển đề xuất nhưng không commit. |
| AI-05 | PARTIAL | PARTIAL | TaskBoard cá nhân, start/submit/revision/review; weekly reports có draft/revisions/evidence và tổng hợp local; kỹ năng U có nhánh local nhưng F09 sai shape. |
| AI-06 | PARTIAL | MISSING bộ chọn hành động chuẩn theo object | U có route/actions và live counts; @chatbot có panel; notification target resolver và case closure readiness kiểm tra lại trạng thái. Chưa có read model next-actions thống nhất trên đối tượng nghiệp vụ. |
| AI-07 | PARTIAL | MISSING | Project/revision, school approval, application/selection, offer/agreement, milestones, delivery/review/revision và quality UI đã có. |

## AI-01. Tạo nhu cầu thực tập

Nguồn kế hoạch: `UTbridora_Ke_hoach_AI_v1.md:48`.


**Trạng thái:** PARTIAL; phần AI: MISSING.

**EXISTING:** Form nhu cầu, reference/catalog, validation, draft/revision, version, khóa chống trùng và audit đã có. Chưa có API AI điền nháp nhu cầu theo mô tả.

**MISSING/PARTIAL:** Trích xuất có cấu trúc; chọn trường áp dụng; đánh dấu thiếu ngày; phân biệt bắt buộc/ưu tiên và mã danh mục chưa khớp.

**Nguồn:** `src/main/java/vn/utbridora/auth/modules/cooperation/domain/DemandModels.java:14` — `DemandModels.DemandInput`; `src/main/java/vn/utbridora/auth/modules/cooperation/domain/DemandValidator.java:23` — `DemandValidator.validate`; `src/main/java/vn/utbridora/auth/modules/cooperation/application/DemandService.java:40` — `DemandService.create`; `src/main/java/vn/utbridora/auth/modules/cooperation/api/DemandController.java:12` — `DemandController`.


| Hạng mục | Đối chiếu / đề xuất |
| --- | --- |
| File mới — PROPOSED | `src/main/java/vn/utbridora/auth/modules/cooperation/ai/DemandAiDraftController.java`; `src/main/java/vn/utbridora/auth/modules/cooperation/ai/DemandAiDraftService.java`; `src/main/java/vn/utbridora/auth/modules/cooperation/ai/DemandAiDtos.java`; `web-demo/src/modules/cooperation/demand/DemandAiDraftPanel.tsx` |
| File chỉnh — PROPOSED | `src/main/java/vn/utbridora/auth/security/SecurityConfig.java`; `web-demo/src/modules/cooperation/demand/DemandEditor.tsx` |
| API EXISTING | POST /api/v1/enterprise/demands; PATCH /api/v1/enterprise/demands/{id}; GET /api/v1/enterprise/demand-references/{schools\|terms\|academic-catalog\|majors}. |
| API PROPOSED | POST /api/v1/enterprise/demands/ai-draft |
| DTO request PROPOSED | DemandAiDraftRequest{description:String, schoolOrgId:UUID, termId:UUID, currentFields?:DemandInputDraft, catalogVersions?:Map}. Enterprise và actor lấy từ session/header đã kiểm tra, không tin role trong body. |
| DTO response PROPOSED | AiDraftEnvelope<DemandDraft>{suggestedFields,missingFields,unresolvedTerms,warnings,sourceVersions,mode,usage?}; DemandDraft cho phép ngày/mã chưa biết là null; chỉ khi áp dụng/lưu mới phải thỏa DemandInput. |
| Database/migration | Tận dụng demands/demand_revisions, taxonomy/catalog và operation_records. Chưa cần bảng AI hoặc migration cho gợi ý tạm. |
| Điều kiện nghiệp vụ | Quantity 1..5000 theo validator; dateRange hợp lệ, deadline và reference versions bắt buộc khi lưu; không đổi school/term của nhu cầu đã tạo. Ví dụ 20 người/12 tuần là dữ liệu demo, không là default nghiệp vụ; không suy ngày từ số tuần. |
| Quyền | cooperation:enterprise:create + account/membership/org hiện hành; giữ DemandService.authorize và references.validate; endpoint mới cần đăng ký authenticated route trong SecurityConfig. |
| Trạng thái/chuyển tiếp | Gợi ý → xem trước → người dùng áp dụng → DemandService.create/update tạo/sửa DRAFT. Hủy gợi ý không tạo demand; submit-with-cooperation vẫn là thao tác nghiệp vụ riêng. |
| Vị trí giao diện | Nút Tạo bằng AI trong DemandEditor sau khi chọn trường/kỳ; preview hai cột desktop, checkbox từng trường, giữ nội dung đã nhập. |
| Rủi ro hồi quy | Ghi đè ngày/quyền lợi; gán sai ngành hoặc đưa Docker vào bắt buộc; retry tạo trùng demand; endpoint mới mặc định bị deny nếu chưa khai báo. |

Test cần bổ sung (PROPOSED, chưa chạy):

- Giữ 20 vị trí và quyền lợi đã nêu.
- Docker chỉ là ưu tiên.
- Thiếu ngày và mã danh mục chưa khớp.
- Hủy không ghi DB.
- Lưu hai lần cùng key/body chỉ một demand.
- Sai org/kỳ/permission và source version bị chặn.

## AI-02. Kế hoạch tuyển chọn, đề và phỏng vấn

Nguồn kế hoạch: `UTbridora_Ke_hoach_AI_v1.md:62`.


**Trạng thái:** PARTIAL; phần AI: MISSING.

**EXISTING:** Đã có kế hoạch nhiều vòng, mẫu đề, bài làm, phỏng vấn/meeting, kết quả và công bố; progression EACH_ROUND/AUTO/MANAGER. Chưa có lớp sinh draft kế hoạch/đề/rubric vào form.

**MISSING/PARTIAL:** Nguồn nhu cầu đã xác nhận; draft theo từng vòng và capability; giải thích progression; tách đáp án khỏi payload học viên.

**Nguồn:** `src/main/java/vn/utbridora/auth/screening/ScreeningPlans.java:14` — `ScreeningPlans`; `src/main/java/vn/utbridora/auth/screening/ScreeningPlans.java:78` — `ScreeningPlans.validate`; `src/main/java/vn/utbridora/auth/screening/ScreeningAuthority.java:24` — `ScreeningAuthority.can`; `src/main/java/vn/utbridora/auth/screening/ScreeningTemplates.java:12` — `ScreeningTemplates`; `src/main/java/vn/utbridora/auth/screening/ScreeningInputs.java:9` — `ScreeningInputs.Plan`; `src/main/java/vn/utbridora/auth/screening/ScreeningProgression.java:15` — `ScreeningProgression`.


| Hạng mục | Đối chiếu / đề xuất |
| --- | --- |
| File mới — PROPOSED | `src/main/java/vn/utbridora/auth/screening/ai/ScreeningAiDraftController.java`; `src/main/java/vn/utbridora/auth/screening/ai/ScreeningAiDraftService.java`; `src/main/java/vn/utbridora/auth/screening/ai/ScreeningAiDtos.java`; `web-demo/src/modules/screening/ScreeningAiDraftPanel.tsx` |
| File chỉnh — PROPOSED | `web-demo/src/modules/screening/ScreeningWorkspace.tsx`; `src/main/java/vn/utbridora/auth/screening/ScreeningPlans.java (chỉ khi cần tách helper validation tái sử dụng)` |
| API EXISTING | ScreeningController: plans CRUD/publish/rounds, templates CRUD/publish, cases, attempts, interviews/results. Xem bảng endpoint hiện có trong 04. |
| API PROPOSED | POST /api/v1/screening/ai/plan-draft; POST /api/v1/screening/ai/content-draft |
| DTO request PROPOSED | ScreeningAiRequest{cooperationId:UUID, expectedSourceVersion:long, goal?:String, rounds?:RoundDraft[]}; content request thêm planId/templateId/roundNo/contentKind. Capability phải xác minh riêng theo loại nội dung. |
| DTO response PROPOSED | AiDraftEnvelope<ScreeningDraft>{rounds[{title,method,durationMinutes,rubric,proposedDates,templateRef?}],missingFields,warnings}; không có answerKey trong response dùng chung. |
| Database/migration | Tận dụng screening_plans/plan_rounds/templates/cases/attempts/results và revision/version hiện có. Chưa chứng minh cần nơi lưu answer key riêng; trước khi có boundary kín chỉ sinh câu hỏi/tiêu chí. |
| Điều kiện nghiệp vụ | Hợp tác APPROVED, term ACTIVE; tối đa 5 vòng; activityClosesAt + 30 phút <= decisionDueAt; close không vượt kỳ; WRITTEN cần template PUBLISHED đúng version khi phát hành. Không tự mời ứng viên hoặc công bố điểm. |
| Quyền | SCREENING_MANAGE cho kế hoạch; SCREENING_TEMPLATE_MANAGE cho mẫu; INTERVIEW/ASSESS theo grant và root mandate hợp lệ. Không dùng nhãn người phụ trách chung để cấp mọi quyền. |
| Trạng thái/chuyển tiếp | DRAFT → PUBLISHED → CLOSED theo service; bài thi và case có lifecycle riêng. Chế độ chuyển vòng đã phát hành giữ quy tắc code hiện hành; interview vẫn cần lịch. Gợi ý không đổi state. |
| Vị trí giao diện | Panel trong form plan/template/round hiện có; không tạo workspace tuyển chọn AI song song; tách nội dung người soạn đề và người chấm. |
| Rủi ro hồi quy | Lộ đáp án vào template.instructions/criteria học viên được đọc; vượt capability; dùng demand chưa xác nhận; đổi progression khi đã phát hành. |

Test cần bổ sung (PROPOSED, chưa chạy):

- Vòng thứ 6 bị chặn.
- Khoảng hạn 15 phút bị chặn.
- Thiếu/nhầm version template PUBLISHED.
- Student không đọc đáp án.
- Sai capability và grant hết hạn.
- Ba progression mode và interview scheduling.
- AI không publish/invite/result tự động.

## AI-03. Thiết lập đợt và phân nhóm HR

Nguồn kế hoạch: `UTbridora_Ke_hoach_AI_v1.md:76`.


**Trạng thái:** PARTIAL; phần AI: PARTIAL.

**EXISTING:** Create cohort, intake preview/selection, group preview/confirm, assignment và lời mời Mentor có sẵn. Group preview chia theo sĩ số/thứ tự case, giữ snapshot versions và hạn 15 phút.

**MISSING/PARTIAL:** Màn tổng hợp điều kiện, lý do loại, Mentor/lời mời chờ và lịch dự kiến; chưa có thuật toán/lưu phương án cân bằng kỹ năng tùy ý.

**Nguồn:** `src/main/java/vn/utbridora/auth/modules/internship/infrastructure/WorkspaceRuntime.java:25` — `WorkspaceRuntime`; `src/main/java/vn/utbridora/auth/modules/internship/infrastructure/WorkspaceRuntime.java:122` — `WorkspaceRuntime.preview`; `src/main/java/vn/utbridora/auth/modules/internship/infrastructure/WorkspaceRuntime.java:143` — `WorkspaceRuntime.confirm`; `src/main/java/vn/utbridora/auth/modules/internship/infrastructure/WorkspaceAuthority.java:66` — `WorkspaceAuthority.requireMentor`.


| Hạng mục | Đối chiếu / đề xuất |
| --- | --- |
| File mới — PROPOSED | `src/main/java/vn/utbridora/auth/modules/internship/ai/HrSetupDraftService.java`; `src/main/java/vn/utbridora/auth/modules/internship/ai/HrSetupDtos.java`; `web-demo/src/modules/internship/pages/HrSetupDraftPanel.tsx` |
| File chỉnh — PROPOSED | `src/main/java/vn/utbridora/auth/modules/internship/ai/AiTaskPlannerController.java hoặc controller HR riêng`; `web-demo/src/modules/internship/pages/CohortManagement.tsx`; `web-demo/src/modules/internship/pages/HrGroupManagement.tsx` |
| API EXISTING | WorkspaceController: cohort create/intake, group preview/confirm, add/move member; mentor invitation APIs và assignment read APIs. |
| API PROPOSED | POST /api/v1/t3/ai/cohort-setup-draft (gợi ý, không ghi) |
| DTO request PROPOSED | HrSetupDraftRequest{termId:UUID, cohortId?:UUID, groupSize:int, expectedCohortVersion?:long}; nguồn hồ sơ/Mentor do backend load đúng assignment, không nhận danh sách cá nhân tùy ý để gửi provider. |
| DTO response PROPOSED | AiDraftEnvelope<HrSetupDraft>{eligibleCount,excludedReasons,groupPreview?,mentorOptions,pendingInvitationSummary,unfilledGroups,proposedSchedule,sourceVersions}; lịch gắn Dự kiến. |
| Database/migration | Tận dụng cohorts/groups/cohort_cases/grouping_plans/context_assignments/mentor_invitation_refs. Chưa cần schema cho lịch nháp. Cân bằng kỹ năng cần mở rộng đúng model preview/confirm nếu quyết định triển khai, không chỉ đổi nhóm trên UI. |
| Điều kiện nghiệp vụ | Chỉ hồ sơ/placement được intake đúng scope; không trùng membership; stale/expired preview phải tính lại. Đếm/chia nhóm/lịch nên dùng Java. Một Mentor một nhóm chỉ là giả định demo cần chốt, không giới hạn chính thức. |
| Quyền | HR hiện hành đúng enterprise/school/term + t3:cohorts:manage; Mentor chỉ được gợi ý trong dữ liệu HR có quyền đọc; không tự tạo grant/lời mời. |
| Trạng thái/chuyển tiếp | Preview không phải nhóm đã tạo; confirm qua ledger mới ghi. Lời mời Mentor có lifecycle riêng, không suy PENDING là đã nhận quyền. Đổi dữ liệu sau preview phải recheck. |
| Vị trí giao diện | Panel tại CohortManagement/HrGroupManagement và tái sử dụng mời Mentor hiện có; không thêm bảng quản trị AI riêng. |
| Rủi ro hồi quy | Tính nhóm từ hồ sơ không hợp lệ; gửi mời trùng; bỏ snapshot guard; lưu lịch thứ Sáu làm thay deadline weekly report hiện có. |

Test cần bổ sung (PROPOSED, chưa chạy):

- 20 hồ sơ hợp lệ xuất hiện một lần trong 4 nhóm.
- 3 Mentor cho 4 nhóm theo giả định demo hiển thị thiếu.
- Dữ liệu đổi/preview hết hạn.
- Hồ sơ đã thuộc nhóm bị loại.
- Lời mời chờ không gửi lại.
- HR khác kỳ/org bị chặn.

## AI-04. Lộ trình và chia công việc Mentor

Nguồn kế hoạch: `UTbridora_Ke_hoach_AI_v1.md:89`.


**Trạng thái:** PARTIAL; phần AI: PARTIAL.

**EXISTING:** AI chia task, sanitize roster, balancing guardrail, UI sửa/bỏ chọn/rebalance; commit đi qua runtime.createTask và ledger; HR có thể chuyển đề xuất nhưng không commit.

**MISSING/PARTIAL:** Khung lộ trình theo tuần, phân rã giai đoạn, sản phẩm/criteria/phụ thuộc có cấu trúc và chống retry trùng ở UI; bản thử 2–12 tuần chưa được xác định.

**Nguồn:** `src/main/java/vn/utbridora/auth/modules/internship/ai/AiTaskPlannerService.java:26` — `AiTaskPlannerService.PlanRequest`; `src/main/java/vn/utbridora/auth/modules/internship/ai/AiTaskPlannerClient.java:22` — `AiTaskPlannerClient`; `src/main/java/vn/utbridora/auth/modules/internship/ai/AiTaskPlannerService.java:214` — `AiTaskPlannerService.commit`; `src/main/java/vn/utbridora/auth/modules/internship/infrastructure/WorkspaceRuntime.java:68` — `WorkspaceRuntime.createTask`; `web-demo/src/modules/internship/pages/AiTaskPlanner.tsx:247` — `AiTaskPlanner.commitPlan`; `src/main/java/vn/utbridora/auth/modules/internship/ai/AiTaskPlannerService.java:347` — `AiTaskPlannerService.loadCaseWorkloads`.


| Hạng mục | Đối chiếu / đề xuất |
| --- | --- |
| File mới — PROPOSED | `src/main/java/vn/utbridora/auth/modules/internship/ai/MentorRoadmapDraftService.java`; `src/main/java/vn/utbridora/auth/modules/internship/ai/RoadmapDtos.java`; `web-demo/src/modules/internship/pages/MentorRoadmapDraftPanel.tsx` |
| File chỉnh — PROPOSED | `src/main/java/vn/utbridora/auth/modules/internship/ai/AiTaskPlannerController.java`; `src/main/java/vn/utbridora/auth/modules/internship/ai/AiTaskPlannerService.java`; `src/main/java/vn/utbridora/auth/modules/internship/ai/AiTaskPlannerClient.java`; `web-demo/src/modules/internship/pages/AiTaskPlanner.tsx` |
| API EXISTING | POST /api/v1/t3/groups/{groupId}/ai-task-plan; POST .../ai-task-plan/commit; GET .../ai-progress; canonical POST /api/v1/t3/tasks. |
| API PROPOSED | POST /api/v1/t3/groups/{groupId}/ai-roadmap-draft; giữ commit hiện có cho task được chọn |
| DTO request PROPOSED | RoadmapDraftRequest{goal:String,weeks:int,startDate:LocalDate,phase?:String,expectedGroupVersion:long}; khoảng weeks là quyết định cần xác nhận, không tự đóng băng 2–12 chỉ vì nhắc bản thử. |
| DTO response PROPOSED | AiDraftEnvelope<RoadmapDraft>{milestones[{week,deliverables,acceptanceCriteria}],tasks[{draftId,title,description,priority,dueAt,caseTokens,dependsOnDraftIds?}],warnings,sourceVersions}. Không coi draftId là taskId đã lưu. |
| Database/migration | Task/assignment/ledger hiện có đủ để ghi task. Quan hệ phụ thuộc/lộ trình bền chưa có DTO tương ứng; chỉ đề xuất schema sau khi chốt persistence/enforcement, chưa đề xuất bảng mới ngay. |
| Điều kiện nghiệp vụ | Sinh tối đa 20 task/lần, commit tối đa 30. Chia khung dài thành đợt ngắn. Tải mở ưu tiên 3/2/1, revision +1, overdue +2; SUBMITTED/COMPLETED không tính tải mở. Kiểm trùng/phụ thuộc trước giao; không đổi limit để vừa ví dụ 12 tuần. |
| Quyền | Mentor đúng group/case, internship:enterprise:task_write và chain còn hiệu lực; HR chỉ preview/chuyển đề xuất. Mỗi case kiểm riêng ở createTask. |
| Trạng thái/chuyển tiếp | Draft roadmap không là trạng thái nghiệp vụ. Confirm tạo task/assignment NEW, sau đó theo canonical lifecycle. Retry phải cùng body/key; không tạo task khi chỉ mở gợi ý. |
| Vị trí giao diện | Mở rộng AI chia việc hiện có trong TaskBoard; giữ desktop balance strip, chỉnh từng task, bỏ chọn và preview theo phase. |
| Rủi ro hồi quy | Task trùng sau timeout; ghi vào case vừa chuyển nhóm; phụ thuộc chỉ có trên UI nhưng được giới thiệu đã enforce; tiêu chí viết đè mô tả cũ. |

Test cần bổ sung (PROPOSED, chưa chạy):

- Sinh 20/commit 30 và từ chối quá giới hạn.
- HR không commit.
- Mentor khác case/group.
- Retry cùng key không trùng sau mất phản hồi.
- Phụ thuộc vòng/trùng/đảo thứ tự.
- Term end và ngày quá khứ.
- Rebalance local không gọi AI.

## AI-05. Trợ lý cá nhân và báo cáo tuần sinh viên

Nguồn kế hoạch: `UTbridora_Ke_hoach_AI_v1.md:101`.


**Trạng thái:** PARTIAL; phần AI: PARTIAL.

**EXISTING:** TaskBoard cá nhân, start/submit/revision/review; weekly reports có draft/revisions/evidence và tổng hợp local; kỹ năng U có nhánh local nhưng F09 sai shape.

**MISSING/PARTIAL:** Lọc đúng tuần từ sự kiện, diễn giải tồn đọng và completeness; checklist cá nhân tách state task; preview không ghi đè và không khẳng định việc thiếu chứng cứ.

**Nguồn:** `src/main/java/vn/utbridora/auth/modules/internship/ai/AiWorkflowAssistService.java:90` — `AiWorkflowAssistService.weeklyReportDraft`; `web-demo/src/modules/internship/pages/StudentWeeklyReports.tsx:50` — `StudentWeeklyReports.loadWeeklyAutoDraft`; `src/main/java/vn/utbridora/auth/modules/internship/domain/WeeklyReportPolicy.java:63` — `WeeklyReportPolicy.dueAt`; `src/main/java/vn/utbridora/auth/modules/internship/infrastructure/WorkspaceTaskActions.java:21` — `WorkspaceTaskActions.start`; `src/main/java/vn/utbridora/auth/modules/internship/domain/SubmissionPolicy.java:52` — `SubmissionPolicy.requireReview`; `src/main/java/vn/utbridora/auth/audit/AuditService.java:93` — `AuditService.taskAssigned`.


| Hạng mục | Đối chiếu / đề xuất |
| --- | --- |
| File mới — PROPOSED | `src/main/java/vn/utbridora/auth/modules/internship/ai/WeeklyEvidenceQuery.java (nếu không có query owner phù hợp)`; `web-demo/src/modules/internship/pages/PersonalTaskChecklist.tsx` |
| File chỉnh — PROPOSED | `src/main/java/vn/utbridora/auth/modules/internship/ai/AiWorkflowAssistService.java`; `src/main/java/vn/utbridora/auth/modules/internship/ai/AiTaskPlannerController.java`; `web-demo/src/modules/internship/pages/StudentWeeklyReports.tsx`; `web-demo/src/modules/internship/pages/TaskBoard.tsx`; `src/main/java/vn/utbridora/auth/partner/AssistantLiveStatsService.java` |
| API EXISTING | GET /api/v1/t3/cases/{caseId}/ai-weekly-draft; WeeklyReportController reports CRUD/submit/review/revise; WorkspaceTaskController start; SubmissionController submit. |
| API PROPOSED | Bổ sung weekStart cho GET ai-weekly-draft; POST /api/v1/t3/assignments/{assignmentId}/ai-checklist-draft nếu cần LLM phân rã |
| DTO request PROPOSED | WeeklyDraftQuery{weekStart:LocalDate}; optional/default current-week hay required là quyết định compatibility. ChecklistRequest{expectedAssignmentVersion:long}. Backend kiểm self/case/permission. |
| DTO response PROPOSED | WeeklyDraftResponse mở rộng actualWeekStart,windowStart,windowEnd,evidenceCoverage,eventCounts,sourceVersions,completedWork,difficulties,nextPlan,mode; ChecklistDraft{steps[],sourceVersion}. Thiếu chứng cứ phải biểu diễn rõ. |
| Database/migration | Dùng reports/revisions, submissions/reviews và audit TASK_ASSIGNED. Chưa cần bảng mới. Checklist chỉ local/tạm nếu chưa có yêu cầu lưu bền. Không backfill assigned_at từ due_at. |
| Điều kiện nghiệp vụ | Khoảng tuần nửa mở thứ Hai 00:00 đến thứ Hai kế tiếp theo VN, query UTC. Tồn đọng từ trước không thành hoàn thành trong tuần. Cần tái dựng lịch sử theo sự kiện, không lấy trạng thái hiện tại thay cho quá khứ. Deadline canonical của report là weekStart+8 ngày 23:59:59 VN, khác lịch thứ Sáu dự kiến của kế hoạch. |
| Quyền | Self + quyền student submission/workspace theo case/placement hiện hành; dùng lại report/case policies, không chỉ kiểm student_user_id. |
| Trạng thái/chuyển tiếp | Checklist tick không gọi start/submit. Thực tập REVISION_REQUIRED phải start lại IN_PROGRESS rồi mới submit; reports DRAFT → SUBMITTED → REVIEWED, revise theo service. Sinh viên tự sửa/lưu/nộp. |
| Vị trí giao diện | Trong drawer nhiệm vụ và form StudentWeeklyReports; giữ selector tuần, preview theo từng trường, danh sách trễ/cần sửa/hạn gần. Không đổi màu chủ đạo. |
| Rủi ro hồi quy | Báo cáo sai lịch sử; tiết lộ case khác; draft trả muộn ghi vào tuần mới; checklist tự submit; nhầm deadline dự kiến với chính thức. |

Test cần bổ sung (PROPOSED, chưa chạy):

- Hai tuần sát nhau.
- Nộp sát nửa đêm VN.
- Tuần trống không bịa hoạt động.
- Việc qua nhiều tuần.
- Lịch sử thiếu audit báo PARTIAL.
- Chọn tuần khác trong khi chờ.
- Checklist không đổi state.
- Thu hồi quyền khi chờ.

## AI-06. Điều phối quy trình và bước tiếp theo

Nguồn kế hoạch: `UTbridora_Ke_hoach_AI_v1.md:109`.


**Trạng thái:** PARTIAL; phần AI: MISSING bộ chọn hành động chuẩn theo object.

**EXISTING:** U có route/actions và live counts; @chatbot có panel; notification target resolver và case closure readiness kiểm tra lại trạng thái. Chưa có read model next-actions thống nhất trên đối tượng nghiệp vụ.

**MISSING/PARTIAL:** Backend chọn action theo quyền/state/version thật, blockers và người chịu trách nhiệm; completeness toàn nhóm; cập nhật khi đổi vai trò/nhóm/lưu.

**Nguồn:** `src/main/java/vn/utbridora/auth/partner/AssistantController.java:90` — `AssistantController.portalChat`; `src/main/java/vn/utbridora/auth/partner/AssistantLiveStatsService.java:128` — `AssistantLiveStatsService.answerEnterprise`; `web-demo/src/modules/collaboration/GroupChat.tsx:331` — `GroupChat.triggerChatbotCommand`; `src/main/java/vn/utbridora/auth/notifications/NotificationTargets.java:11` — `NotificationTargets`; `src/main/java/vn/utbridora/auth/modules/internship/infrastructure/CaseClosureService.java:22` — `CaseClosureService`; `web-demo/src/routing/routes.ts:21` — `screenPaths`.


| Hạng mục | Đối chiếu / đề xuất |
| --- | --- |
| File mới — PROPOSED | `src/main/java/vn/utbridora/auth/workflow/nextaction/NextActionController.java`; `src/main/java/vn/utbridora/auth/workflow/nextaction/NextActionProvider.java`; `src/main/java/vn/utbridora/auth/workflow/nextaction/NextActionDtos.java`; `Module-specific NextActions provider trong cooperation/screening/internship/freelance`; `web-demo/src/components/NextActionPanel.tsx` |
| File chỉnh — PROPOSED | `src/main/java/vn/utbridora/auth/security/SecurityConfig.java`; `web-demo/src/navigation/catalog.ts (chỉ nếu cần entry được duyệt)`; `Các workspace/form đã có; không thêm route nếu chỉ dùng panel` |
| API EXISTING | AssistantController chat, /api/v1/t3/cases/{caseId}/close/readiness, notification open resolver, canonical read endpoints từng module. |
| API PROPOSED | GET /api/v1/workflow/next-actions?resourceType=...&resourceId=... (resourceType allowlist) |
| DTO request PROPOSED | NextActionQuery{resourceType:enum,resourceId:UUID}; context assignment chỉ là selector, authority phải xác minh từ session/data. |
| DTO response PROPOSED | NextActionsResponse{sourceVersions,scope,completeness,actions[{code,label,reason,ownerKind,target,blockedBy[],enabled}]}. Target chỉ từ backend allowlist; không có lệnh tự ghi. |
| Database/migration | Read model từ bảng nghiệp vụ hiện có; không tạo workflow state hay bảng next_actions. Chưa cần migration. |
| Điều kiện nghiệp vụ | Java quyết định action; LLM chỉ diễn đạt tùy chọn. Không chuyển bước khi mở gợi ý. Đọc đủ toàn nhóm để kết luận hoàn thành; nếu chỉ một page phải báo phạm vi/truncated. |
| Quyền | Dùng lại policy của mỗi resource và mutation; AI-06 không cấp quyền. Backend từ chối resource ngoài phạm vi theo mẫu 403/404 hiện hành. |
| Trạng thái/chuyển tiếp | Cooperation chờ trường → screening khi nguồn hợp lệ → HR khi group thiếu Mentor → student NEW/IN_PROGRESS/revision → Mentor SUBMITTED → bỏ khỏi chờ khi COMPLETED. Freelance dùng lifecycle riêng. |
| Vị trí giao diện | Panel nhỏ trong workspace/detail đúng đối tượng, liên kết serializer route hiện có; đóng dữ liệu khi revoked/context đổi; không thay toàn bộ U. |
| Rủi ro hồi quy | Counts theo membership bị nhầm là policy theo case; link mở sai object; kết luận nhóm từ page; action cache stale sau revoke. |

Test cần bổ sung (PROPOSED, chưa chạy):

- Không có quyền không thấy action.
- State/version đổi làm refresh.
- Mở action không mutation.
- Group nhiều trang.
- Link đúng case/latest submission.
- Revoke khi panel đang mở.
- Không gọi LLM khi Java đã đủ.

## AI-07. Trợ lý quản lý dự án Freelance

Nguồn kế hoạch: `UTbridora_Ke_hoach_AI_v1.md:125`.


**Trạng thái:** PARTIAL; phần AI: MISSING.

**EXISTING:** Project/revision, school approval, application/selection, offer/agreement, milestones, delivery/review/revision và quality UI đã có.

**MISSING/PARTIAL:** Sinh/rà soát nội dung theo từng bên; chỉ ra thiếu/không hợp lý, trợ lý ứng tuyển và handover từ minh chứng đúng phiên bản.

**Nguồn:** `src/main/java/vn/utbridora/auth/freelance/FreelanceProjects.java:5` — `FreelanceProjects`; `src/main/java/vn/utbridora/auth/freelance/FreelanceInputs.java:7` — `FreelanceInputs.Terms`; `src/main/java/vn/utbridora/auth/freelance/FreelanceAuthority.java:6` — `FreelanceAuthority`; `src/main/java/vn/utbridora/auth/freelance/FreelanceDeliveries.java:18` — `FreelanceDeliveries.submit`; `src/main/java/vn/utbridora/auth/freelance/FreelanceQualityInputs.java:14` — `FreelanceQualityInputs.Selection`.


| Hạng mục | Đối chiếu / đề xuất |
| --- | --- |
| File mới — PROPOSED | `src/main/java/vn/utbridora/auth/freelance/ai/FreelanceAiDraftController.java`; `src/main/java/vn/utbridora/auth/freelance/ai/FreelanceAiDraftService.java`; `src/main/java/vn/utbridora/auth/freelance/ai/FreelanceAiDtos.java`; `web-demo/src/modules/freelance/FreelanceAiDraftPanel.tsx` |
| File chỉnh — PROPOSED | `web-demo/src/modules/freelance/FreelanceWorkspace.tsx`; `web-demo/src/modules/freelance/FreelanceDetails.tsx` |
| API EXISTING | FreelanceController projects/draft/revisions/review/publish/applications/offers; FreelanceDeliveryController submit/review/resume; QualityController selection/quality. |
| API PROPOSED | POST /api/v1/freelance/ai/draft với mode yêu cầu allowlist hoặc endpoint riêng cho project-review/application/delivery; chọn cuối sau rà soát contract |
| DTO request PROPOSED | FreelanceAiRequest{kind:enum,projectId?:UUID,agreementId?:UUID,expectedProjectRevision?:long,expectedAgreementVersion?:long,goal?:String}; server xác minh role và chỉ lấy dữ liệu được phép cho kind. |
| DTO response PROPOSED | AiDraftEnvelope<FreelanceDraft>{scope,deliverables,acceptanceCriteria,skills,capacity,milestones?,suggestedText,missingFields,warnings,sourceVersions}; fee thiếu giữ null ở draft, không tự biến thành 0. |
| Database/migration | Tận dụng project_revisions/terms_json, applications, agreements, deliveries/reviews. Không tạo ScreeningPlan thực tập cho Freelance. Chưa cần bảng mới cho trợ lý nháp. |
| Điều kiện nghiệp vụ | Capacity 1..20; applyFrom < applyUntil <= workStart < dueAt; referenceFee/currency theo Terms khi lưu. Một bàn giao mặc định hoặc tối đa 5 mốc, hạn tăng và mốc cuối bằng dueAt. Trọng số selection criteria tổng 100, không diễn giải mọi quality score đều là thang 100. |
| Quyền | Enterprise FREELANCE_PROJECT_MANAGE theo mandate/grant; school PROJECT_REVIEW theo term và no-interest; student enrolled/self/consent đúng application/agreement. Không dùng role string từ body. |
| Trạng thái/chuyển tiếp | Draft điều khoản → gửi school review → APPROVED/PUBLISHED; đổi điều khoản tạo revision để xét lại. Agreement ACTIVE → DELIVERED → ACCEPTED/CLOSED hoặc REVISION_REQUIRED; submit cho phép trực tiếp từ REVISION_REQUIRED, khác nhiệm vụ thực tập. |
| Vị trí giao diện | Nút trong form project, school review và student application/delivery hiện có; chỉ cho kind theo capability, không tạo workspace Freelance AI song song. |
| Rủi ro hồi quy | Lộ dữ liệu bên khác hoặc draft chưa được phép; thay điều khoản không revision; nộp/nghiệm thu sai mốc; tự mời/nhận việc; fee giả. |

Test cần bổ sung (PROPOSED, chưa chạy):

- Đổi điều khoản đã duyệt phải revision.
- School chỉ thấy version được gửi.
- Student consent/ownership.
- Mốc 6, sai thứ tự, hạn cuối lệch.
- Selection weights khác 100.
- Nộp bản sửa trực tiếp.
- AI không publish/offer/accept/review tự động.

## Dùng chung và giới hạn

PROPOSED: thêm backend ai/generation/AiGenerationGateway và provider adapters, schema/usage/size/deadline chung; đây là transport, không sở hữu quyền hoặc state nghiệp vụ. Unit tests theo từng source loader/policy và fake provider; integration/Playwright theo đúng canonical mutation. Chưa tạo bất kỳ class/component/API/migration nêu trong kế hoạch. Thay đổi tối thiểu từng đợt, không gộp bảy tính năng thành một controller biết mọi bảng.
