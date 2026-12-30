# G0.3 — API Integration Audit

Ngày khảo sát: 22/12/2026. Hiện trạng và giới hạn dựa trên [Evidence Register](01_SOURCE_AND_EVIDENCE_REGISTER.md); mọi đề xuất là **DESIGN_V1 / NEEDS_CONFIRMATION**, chưa là SRS, code hoặc phạm vi được duyệt. Trạng thái runtime không được suy từ sự tồn tại source.

## API hiện có đã kiểm mapping

Tất cả endpoint dưới đây có prefix **/api/v1**. Trừ csrf/login được cấu hình riêng, API yêu cầu session; mutation chịu CSRF (EVD-062/082). Dòng API-020/037–042 có chức năng từ AI branch/working tree; không coi đã có trong DataFlow baseline hoặc được mở runtime. REQUIRES_ADAPTER nghĩa cần contract và cấp quyền tích hợp, không cho phép NiFi dùng ngay cookie người dùng. REUSABLE_AS_IS chỉ phù hợp gọi từ UI hiện hữu với quyền hiện hữu; chưa có API machine-to-machine được nghiệm thu cho DataFlow.

| API ID | HTTP | Endpoint | Controller.method | Request DTO/query | Response | Role | Ownership/tenant | Pagination/filter/time/version | Phân loại | Evidence |
|---|---|---|---|---|---|---|---|---|---|---|
| API-001 | GET | /auth/csrf | AuthController.csrf | — | Map token/header | public | none | — | RESTRICTED | EVD-065 |
| API-002 | POST | /auth/login | AuthController.login | Login @Valid | session/Me | account | credentials | — | RESTRICTED | EVD-065 |
| API-003 | GET | /auth/me | AuthController.me | — | Me | authenticated | self | — | REQUIRES_ADAPTER | EVD-065 |
| API-004 | GET | /auth/me/permissions | AuthController.permissions | — | PermissionGrant[] | authenticated | self | — | REQUIRES_ADAPTER | EVD-065 |
| API-005 | GET | /students/me/profile | StudentProfileController.read | termId | SelfProfileView | STUDENT | self/term | termId | REQUIRES_ADAPTER | EVD-067 |
| API-006 | GET | /school/student-rosters | StudentRosterController.list | school/term theo controller | StudentRosterDto[] | SCHOOL_STAFF | school delegation | không suy Page | RESTRICTED | EVD-075 |
| API-007 | GET | /enterprise/demands | DemandController.list | filter/page | Page<DemandDto> | ENTERPRISE | X-Organization-Id | page/size; chi tiết controller | REQUIRES_ADAPTER | EVD-074 |
| API-008 | GET | /opportunities | CooperationController.opportunities | termId/filter | Page<OpportunityView> | authenticated | current readable opportunities | page/size | REQUIRES_ADAPTER | EVD-073 |
| API-009 | GET | /enterprise/placements | PlacementController.listEnterpriseHeader | scope/filter/page | Page<PlacementView> | ENTERPRISE | enterprise/current scope | page/size | REQUIRES_ADAPTER | EVD-072 |
| API-010 | GET | /t3/context-assignments/me | WorkspaceController.assignments | — | Assignment[] | context actor | self/active assignment | — | REQUIRES_ADAPTER | EVD-068 |
| API-011 | GET | /t3/cohorts | WorkspaceController.cohorts | termId/page/size | Page<CohortDto> | HR/scoped reader | school/enterprise/term | page0,size25 default | REQUIRES_ADAPTER | EVD-068 |
| API-012 | GET | /t3/cohorts/{id}/groups | WorkspaceController.groups | page/size | Page<GroupDto> | scoped reader | cohort | page0,size25 | REQUIRES_ADAPTER | EVD-068 |
| API-013 | GET | /t3/mentors/me/groups | WorkspaceController.mentorGroups | page/size | Page<GroupDto> | MENTOR | self context | page0,size25 | REQUIRES_ADAPTER | EVD-068 |
| API-014 | GET | /t3/groups/{id}/members | WorkspaceController.groupRoster | — | GroupRoster | scoped reader | group members | no-store | REQUIRES_ADAPTER | EVD-068 |
| API-015 | GET | /t3/cases/{id} | WorkspaceController.caseRef | id | CaseRef | scoped reader | case | — | REQUIRES_ADAPTER | EVD-068 |
| API-016 | GET | /t3/tasks | WorkspaceController.tasks | groupId/caseId/state/dueFrom/dueTo/page/size | Page<TaskDto> | scoped reader | self or current group | Instant time filters; page | REQUIRES_ADAPTER | EVD-068 |
| API-017 | GET | /t3/tasks/{id} | WorkspaceController.task | id | TaskDto | scoped reader | task assignment scope | — | REQUIRES_ADAPTER | EVD-068 |
| API-018 | POST | /t3/tasks | WorkspaceController.task | CreateTask + Idempotency-Key | TaskDto | MENTOR/current writer | current group/cases | version in writer | RESTRICTED | EVD-068 |
| API-019 | PATCH | /t3/assignments/{id}/status | WorkspaceTaskController.start | StartAssignment + key | AssignmentDto | STUDENT | self/current state | expected version | RESTRICTED | EVD-069 |
| API-020 | GET | /t3/cases/{caseId}/ai-weekly-draft | AiTaskPlannerController.weeklyDraft | weekStart ISO Monday | WeeklyDraftResponse | STUDENT | self active approved case/week | VN week; no-store | REQUIRES_ADAPTER | EVD-003,001,002 |
| API-021 | POST | /t3/reports | WeeklyReportController.create | ReportInput | ReportDto | STUDENT | case self | case/week uniqueness; key | RESTRICTED | EVD-010,030 |
| API-022 | GET | /t3/reports | WeeklyReportController.list | ReportQuery(caseId,state,page,size) | ReportPage | scoped reader | case read | page/size,state; no generic date cursor | REQUIRES_ADAPTER | EVD-010,011 |
| API-023 | GET | /t3/reports/{reportId} | WeeklyReportController.read | revisionNo optional | ReportDto | scoped reader | report→case | revisionNo optional | REQUIRES_ADAPTER | EVD-010 |
| API-024 | PATCH | /t3/reports/{reportId} | WeeklyReportController.update | UpdateReport(expectedVersion,3texts,fileIds) | ReportDto | STUDENT | self report DRAFT | key + CAS | RESTRICTED | EVD-010,030 |
| API-025 | POST | /t3/reports/{reportId}/submit | WeeklyReportController.submit | SubmitReport(expectedVersion) | ReportDto | STUDENT | DRAFT/active/file guards | key + CAS | RESTRICTED | EVD-010,011 |
| API-026 | POST | /t3/reports/{reportId}/reviews | WeeklyReportController.review | ReportReview(expectedVersion,comment) | ReportDto | current MENTOR | SUBMITTED case current Mentor | key + CAS | RESTRICTED | EVD-010,026 |
| API-027 | GET | /t3/reports/{reportId}/reviews | WeeklyReportController.readReview | revisionNo optional | ReportReviewDto | scoped reader | current permission to report case | revisionNo | REQUIRES_ADAPTER | EVD-010 |
| API-028 | POST | /t3/reports/{reportId}/revisions | WeeklyReportController.revision | CreateReportRevision(expectedVersion,reasonCode) | ReportDto | STUDENT | self non-DRAFT report | key + CAS; history | RESTRICTED | EVD-010,012 |
| API-029 | GET | /files/{fileId}/metadata | FileController.metadata | reviewContext optional | FileDto | scoped reader | owner/binding/resource policy | no generic sharing by ID | RESTRICTED | EVD-077,014 |
| API-030 | GET | /files/{fileId}/content | FileController.content | fileId | content/response range per controller | scoped reader | file policy/CLEAN current | do not mirror bytes by default | RESTRICTED | EVD-077,028 |
| API-031 | GET | /notification-center | NotificationController.list | state/category and controller query | Object listing | recipient | self notification | không suy Page<T> chuẩn | RESTRICTED | EVD-078 |
| API-032 | POST | /school/student-imports/preview | StudentImportController.preview | multipart + key | ImportPreviewDto | school staff | term/delegation | roster only | RESTRICTED | EVD-076,032 |
| API-033 | GET | /t3/evaluations/{id} | EvaluationController.read | version optional | EvaluationDto | authorized actor | case/current visibility | version optional | RESTRICTED | EVD-070 |
| API-034 | GET | /t3/me/results | GradeController.result | caseId | StudentResultDto | STUDENT | self/visibility policy | — | RESTRICTED | EVD-071 |
| API-035 | GET | /collaboration/conversations/{id}/messages | CollaborationController.messages | cursor/limit | Object | member | owner/conversation | cursor pagination | RESTRICTED | EVD-079 |
| API-036 | GET | /freelance/projects | FreelanceController.projects | cursor/limit | Object | authorized/public scope as runtime | project scope; flag enabled | cursor | RESTRICTED | EVD-080 |
| API-037 | POST | /t3/cases/{caseId}/tasks/{taskId}/checklist-draft | StudentAssistController.checklist | taskVersion/assignmentVersion | StudentChecklist.Draft | STUDENT | current self active task | no-store | RESTRICTED | EVD-006,005 |
| API-038 | GET | /t3/cases/{caseId}/next-actions | StudentAssistController.actions | weekStart optional | Advice | self/scoped actor | case/current authority | 100 pages cap disclosed | REQUIRES_ADAPTER | EVD-006,015 |
| API-039 | GET | /t3/cases/{caseId}/next-actions/resolve | StudentAssistController.resolve | weekStart,key,version | Action | self/scoped actor | recheck current snapshot | 409 on mismatch | RESTRICTED | EVD-006,015 |
| API-040 | POST | /enterprise/demands/ai-draft | DemandAiController.preview | Request raw JSON + org header | Response | ENTERPRISE | current demand context | schema/version | RESTRICTED | EVD-090,109 |
| API-041 | POST | /screening/ai/plan-draft | ScreeningAiController.plan | ScreeningAiModels.Request | Response | screening writer | ScreeningAiAccess | window/round rules | RESTRICTED | EVD-091,092 |
| API-042 | POST | /t3/groups/{groupId}/ai-task-plan/commit | AiTaskPlannerController.commit | CommitRequest + key | CommitResponse | MENTOR | group/cases/context | ledger/batch/version | RESTRICTED | EVD-003,098 |

## Giới hạn, lỗi và dữ liệu nhạy cảm

EVD-011/030/082: schema invalid400, session401, denied403 hoặc hidden404 tùy guard, state/version409, invalid week422, dependency unavailable503; không chuẩn hóa mọi controller về một error DTO nếu chưa kiểm. ApiError giữ request ID, fieldErrors, Retry-After khi có. Profile/me có thuộc tính liên hệ, review/note và file chứa nội dung nhạy cảm: không export toàn bộ chỉ vì đọc được. Auth login là credential path, không đề xuất NiFi giả lập sinh viên.

Worklog/timesheet/daily report API: NOT_FOUND trong tìm kiếm EVD-054; không dựng endpoint giả. Lecturer API/global role riêng: UNKNOWN; authority theo delegation/context cần EVD-066/087. Evidence hiện là /files và joins submission/report, chưa có API external evidence generic.


## Minimum Integration Contract — DESIGN_V1 v1.1

| Thành phần | Nội dung / kiểm soát |
|---|---|
| Envelope | schemaVersion, tenantScope từ grant, connectionId, batchId/runId, parentRunId, chunkNo, total Chunks/EOF, capturedAt, requestHash |
| Nguồn bất biến | externalObjectId, externalRevision, rawHash/rawRef, sourceAccountId, original locator; same ID/revision khác payload thành conflict variant |
| Lần xử lý | sourceRecordId + processing Signature(schema/transform/validation versions); normalized output hash, full row/field errors; pipelineVersion riêng để truy nguyên |
| Hoạt động | scoped workItemId, shared reference/manual link, sourceStatus, occurredAt/timezone, duration/quantity có nguồn; không cộng lặp |
| Snapshot | selected sourceRecordIds+processingResultIds, values được chọn, expected authEpoch/mappingVersion/linkVersion/coveragePlanVersion/ruleVersions; immutable sau SV confirm |
| Receipt | Key tenant+connection+batchId+chunkNo; requestHash bằng nhau trả receipt cũ, khác trả 409; chunk commit chưa là batch complete |
| Counter | inputOccurrences=newAccepted+duplicateAccepted+rejected; processingCreated riêng; conflict là nhãn chồng, workItemCount là distinct sau linking |
| Quyền | API-101–104: DF session + CSRF khi dùng cookie, current tenant/case; API-109: service identity không browser cookie, server derives allowed connection |
| Lỗi | 400/422 lỗi dữ liệu không retry mù; 401/403 dừng; 409 version/hash conflict; 429 tôn trọng Retry-After; transient 5 xx bounded retry với cùng receipt key |
| Dữ liệu | Không log raw/token, allowlist source/ref, full errors ở DB có ACL; URL evidence không tự fetch. PDF+manifest chỉ từ snapshot có quyền |

HTTP nội bộ NiFi→Spring DataFlow là API-109; không nằm trong số adapter UTB. Spring `@Transactional` tương lai sở hữu cả ghi source/result, receipt, counter và audit trong DB DataFlow; không endpoint/SQL nào được tạo tại G0.3.2. Định nghĩa khóa, chunk completion và atomic failure ở [Data Mapping](07_DATABASE_AND_DATA_MAPPING.md). NiFi không ghi trực tiếp bảng UTB hoặc song song ghi P0 bằng PutDatabaseRecord.

## API đề xuất và số lượng tối thiểu từng mức

Đây là **9 operation family thiết kế**, không phải 9 endpoint hiện hữu; auth foundation tính riêng. Các path internal dưới là tên đề xuất, chưa tồn tại.

| ID | Family | V1/A | V2/B | V3/C hoặc D | Priority / mode |
|---|---|---|---|---|---|
| API-101 | Upload lexical preview/submit CSV hoặc JSON, giữ raw+locator | Mới DF | Giữ | Giữ | P0 OFFLINE_FILE |
| API-102 | Records/errors/lineage/batch receipt, read scoped | Mới DF | Giữ | Giữ | P0 LOCAL_APP |
| API-103 | Accept assigned mapping, manual links, versioned confirm | Mới DF | Giữ | Giữ | P0 LOCAL_APP |
| API-104 | Xuất PDF phụ lục + JSON manifest từ confirmed snapshot | Mới DF | Giữ | Giữ | P0 LOCAL_APP |
| API-105 | Custom operator orchestration console | Không cần; dùng NiFi UI + receipt | Tùy scope | Tùy scope | P2 DEFERRED |
| API-106 | UTB read adapter: current granted case/assignment/version | Không | Mới UTB/adapter | Giữ | P2 UTB_ADAPTER |
| API-107 | UTB consume confirmed refs vào preview; không tự submit | Không | Không | Mới UTB | P2 UTB_ADAPTER |
| API-108 | UTB receipt/version diff, origin tags chống loop | Không | Không | Mới UTB | P2 UTB_ADAPTER |
| API-109 | Internal chunk ingest + receipt lookup: đề xuất POST /internal/v1/ingest-chunks và GET /internal/v1/ingest-receipts/{batchId}/{chunkNo} | Mới DF | Giữ | Giữ | P0 LOCAL_SERVICE |

V1 có **5 family DF mới (101–104, 109), 0 adapter UTB mới**, cộng auth demo và internal service identity trong foundation/atomic ingest. NiFi UI quản trị dùng quyền riêng; sinh viên không truy cập nó. V2 lower-bound 5 DF+1 UTB read family. V3 lower-bound 5 DF+3 UTB families; nếu mở console mới thêm 105. Không mặc định có quyền API vì Controller tồn tại.

## Handoff A và giới hạn file

EVD-008 snapshot component StudentWeeklyReports.tsx: 134, 165–175 khai báo UI chấp nhận PDF/PNG/JPEG, tối đa 10 MiB/file, 20 file và binding/purpose WEEKLY_REPORT. Đây là **CODE_VERIFIED UI lịch sử**, chưa xác minh mọi hạn chế backend hoặc upload→scan→Mentor open E 2 E. EVD-014/028 xác nhận ownership/binding/CLEAN liên quan report. Không suy JSON là file Mentor đọc được. PDF phụ lục có activity, source label, locator, revision, collectedAt, selected values và limitations; JSON manifest đi cùng cho máy, không tự chèn ReportJson (EVD-030).

Gate tương lai TC-008/016: sinh viên đúng scope upload PDF dưới report đúng binding; scan đạt CLEAN; Mentor current assignment mở được file. Nếu gate thất bại, A vẫn chuẩn bị dữ liệu cho SV, lợi ích Mentor giảm; không tự thêm pane/public link/SSO/UTB write API. Đề xuất PDF giới hạn 5 MiB, không khẳng định backend đã hỗ trợ giá trị đó.

Version vector khi confirm có thêm dataSelectionVersion/candidate-set version, để phát hiện dữ liệu đến sau preview. Counters newAccepted/duplicateAccepted/rejected là occurrence classification theo processing key, không số source rows vật lý; sourceRowsCreated/processingCreated đếm riêng, định nghĩa tại Data Mapping. Export lịch sử dùng frozen IDs/values, current DF permission/binding; nguồn mới chỉ tạo notice, thay grant/mapping/link có thể chặn xuất để rà lại.
