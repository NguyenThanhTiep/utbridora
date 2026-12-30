# G0.4A — Bidirectional API Matrix

Ngày khảo sát 23/12/2026. Phiên bản 1.0. Thiết kế mới mang trạng thái PROPOSED / NEEDS_CONFIRMATION. RUNTIME_VERIFICATION = NOT_RUN. Bằng chứng nguồn tại [Source Audit](02_UTBRIDORA_SOURCE_INTEGRATION_AUDIT.md).

## Cách đọc và phạm vi đếm

24 HTTP operations hiện có được kiểm mapping lại, 4 REUSE_AS_IS ở auth browser, 19 REUSE_WITH_ADAPTER, 1 UNSUITABLE làm ingest ngoài. Không EXTEND_EXISTING trong operation catalogue này, không có service-to-service operation sẵn được xác nhận.7 family mới NEW_ENDPOINT_REQUIRED, tất cả PROPOSED. Family là lower bound, không đồng nghĩa một route. Hai scope cùng path không đếm hai lần. Effort từng hàng là chỉ báo công việc adapter, có overlap và **không cộng** với budget package.

Mọi existing operation dùng session server. Mutation browser cần CSRF, Idempotency-Key UUID cho report/file commands. Runtime NOT_RUN toàn bộ. Pagination mặc định report/task page0, size25, max100, không updatedSince generic. Errors chung400schema, 401session, 403CSRF/permission, 404 hidden-scope, 409version/state/key conflict, 422business/file/week, 503dependency. Error cụ thể phụ thuộc endpoint, không khẳng định tất cả đều phát mọi mã. SecurityConfig denyAll cho route chưa allowlist.

| ID | Capability / direction | Method | Actual endpoint | Controller / evidence | Suitability | Effort estimate h |
|---|---|---|---|---|---|---|
| G4A-API-001 | Login / DF→UTB hoặc user→UTB | POST | `/api/v1/auth/login` | AuthController.java / G4A-EVD-015 | REUSE_AS_IS | 0 |
| G4A-API-002 | Không body bắt buộc / DF→UTB hoặc user→UTB | POST | `/api/v1/auth/logout` | AuthController.java / G4A-EVD-015 | REUSE_AS_IS | 0 |
| G4A-API-003 | Không / UTB→DF | GET | `/api/v1/auth/csrf` | AuthController.java / G4A-EVD-015 | REUSE_AS_IS | 0 |
| G4A-API-004 | Không / UTB→DF | GET | `/api/v1/auth/me` | AuthController.java / G4A-EVD-015 | REUSE_AS_IS | 0 |
| G4A-API-005 | ReportInput / DF→UTB hoặc user→UTB | POST | `/api/v1/t3/reports` | WeeklyReportController.java / G4A-EVD-001 | REUSE_WITH_ADAPTER | 2 |
| G4A-API-006 | UpdateReport / DF→UTB hoặc user→UTB | PATCH | `/api/v1/t3/reports/{reportId}` | WeeklyReportController.java / G4A-EVD-001 | REUSE_WITH_ADAPTER | 2 |
| G4A-API-007 | SubmitReport / DF→UTB hoặc user→UTB | POST | `/api/v1/t3/reports/{reportId}/submit` | WeeklyReportController.java / G4A-EVD-001 | REUSE_WITH_ADAPTER | 2 |
| G4A-API-008 | ReportReview / DF→UTB hoặc user→UTB | POST | `/api/v1/t3/reports/{reportId}/reviews` | WeeklyReportController.java / G4A-EVD-001 | REUSE_WITH_ADAPTER | 1 |
| G4A-API-009 | CreateReportRevision / DF→UTB hoặc user→UTB | POST | `/api/v1/t3/reports/{reportId}/revisions` | WeeklyReportController.java / G4A-EVD-001 | REUSE_WITH_ADAPTER | 2 |
| G4A-API-010 | ReportReadQuery revisionNo optional / UTB→DF | GET | `/api/v1/t3/reports/{reportId}` | WeeklyReportController.java / G4A-EVD-001 | REUSE_WITH_ADAPTER | 1 |
| G4A-API-011 | ReportQuery caseId, state, page, size / UTB→DF | GET | `/api/v1/t3/reports` | WeeklyReportController.java / G4A-EVD-001 | REUSE_WITH_ADAPTER | 1 |
| G4A-API-012 | ReportReadQuery / UTB→DF | GET | `/api/v1/t3/reports/{reportId}/reviews` | WeeklyReportController.java / G4A-EVD-001 | REUSE_WITH_ADAPTER | 1 |
| G4A-API-013 | Multipart file/resourceType/resourceId/purpose / DF→UTB hoặc user→UTB | POST | `/api/v1/files` | FileController.java / G4A-EVD-027 | REUSE_WITH_ADAPTER | 3 |
| G4A-API-014 | reviewContextType/Id optional / UTB→DF | GET | `/api/v1/files/{fileId}/metadata` | FileController.java / G4A-EVD-027 | REUSE_WITH_ADAPTER | 1 |
| G4A-API-015 | Range + reviewContext optional / UTB→DF | GET | `/api/v1/files/{fileId}/content` | FileController.java / G4A-EVD-027 | REUSE_WITH_ADAPTER | 1 |
| G4A-API-016 | UUID path / UTB→DF | GET | `/api/v1/t3/cases/{id}` | WorkspaceController.java / G4A-EVD-020 | REUSE_WITH_ADAPTER | 2 |
| G4A-API-017 | groupId/caseId/state/dueFrom/dueUntil/page/size / UTB→DF | GET | `/api/v1/t3/tasks` | WorkspaceController.java / G4A-EVD-020 | REUSE_WITH_ADAPTER | 2 |
| G4A-API-018 | Không / UTB→DF | GET | `/api/v1/t3/context-assignments/me` | WorkspaceController.java / G4A-EVD-020 | REUSE_WITH_ADAPTER | 1 |
| G4A-API-019 | termId / UTB→DF | GET | `/api/v1/students/me/profile/academic-identity` | StudentProfileController.java / G4A-EVD-026 | REUSE_WITH_ADAPTER | 1 |
| G4A-API-020 | X-Organization-Id + filters/page/size / UTB→DF | GET | `/api/v1/school/placements/progress` | PlacementController.java / G4A-EVD-025 | REUSE_WITH_ADAPTER | 2 |
| G4A-API-021 | X-Organization-Id + filters/page/size / UTB→DF | GET | `/api/v1/enterprise/placements/progress` | PlacementController.java / G4A-EVD-025 | REUSE_WITH_ADAPTER | 2 |
| G4A-API-022 | state/category/org/term/search/cursor/limit / UTB→DF | GET | `/api/v1/notification-center` | NotificationController.java / G4A-EVD-030 | REUSE_WITH_ADAPTER | 1 |
| G4A-API-023 | caseId / UTB→DF | GET | `/api/v1/t3/cases/{caseId}/ai-weekly-draft` | AiTaskPlannerController.java / G4A-EVD-035 | UNSUITABLE | 0 |
| G4A-API-024 | Không / UTB→DF | GET | `/api/v1/auth/me/permissions` | AuthController.java / G4A-EVD-015 | REUSE_WITH_ADAPTER | 1 |

## DTO, quyền, tác động và test theo cùng ID

| Tham chiếu | Service class | Request → response | Role / ownership / precondition | Side effect | Pagination / test / modification |
|---|---|---|---|---|---|
| Chi tiết G4A-API-001 | AuthenticationManager / AccountService / EffectivePermissionService | Login → Me | User hợp lệ | Tạo session | Không pagination hoặc UNKNOWN chi tiết; Test endpoint riêng UNKNOWN; giữ boundary hiện tại |
| Chi tiết G4A-API-002 | AuthenticationManager / AccountService / EffectivePermissionService | Không body bắt buộc → Message | Session hiện hành | Invalidate session | Không pagination hoặc UNKNOWN chi tiết; Test endpoint riêng UNKNOWN; giữ boundary hiện tại |
| Chi tiết G4A-API-003 | AuthenticationManager / AccountService / EffectivePermissionService | Không → headerName/token | Public | Cấp CSRF | Không pagination hoặc UNKNOWN chi tiết; Test endpoint riêng UNKNOWN; giữ boundary hiện tại |
| Chi tiết G4A-API-004 | AuthenticationManager / AccountService / EffectivePermissionService | Không → Me | Self | Read user/memberships | Không pagination hoặc UNKNOWN chi tiết; Test endpoint riêng UNKNOWN; giữ boundary hiện tại |
| Chi tiết G4A-API-005 | WeeklyReportCommands / WeeklyReportService | ReportInput → ReportDto | STUDENT self + active case | Tạo DRAFT, files phải rỗng | Không pagination hoặc UNKNOWN chi tiết; G4A-EVD-048 TEST_PRESENT, test chính lifecycle, không bao phủ mọi route; thêm scoped service transport, giữ writer/DTO |
| Chi tiết G4A-API-006 | WeeklyReportCommands / WeeklyReportService | UpdateReport → ReportDto | STUDENT self + DRAFT | CAS update + audit | Không pagination hoặc UNKNOWN chi tiết; G4A-EVD-048 TEST_PRESENT, test chính lifecycle, không bao phủ mọi route; thêm scoped service transport, giữ writer/DTO |
| Chi tiết G4A-API-007 | WeeklyReportCommands / WeeklyReportService | SubmitReport → ReportDto | STUDENT self + DRAFT | SUBMITTED, CLEAN file check | Không pagination hoặc UNKNOWN chi tiết; G4A-EVD-048 TEST_PRESENT, test chính lifecycle, không bao phủ mọi route; thêm scoped service transport, giữ writer/DTO |
| Chi tiết G4A-API-008 | WeeklyReportCommands / WeeklyReportService | ReportReview → ReportDto | Current MENTOR + SUBMITTED | REVIEWED + comment | Không pagination hoặc UNKNOWN chi tiết; G4A-EVD-048 TEST_PRESENT, test chính lifecycle, không bao phủ mọi route; thêm scoped service transport, giữ writer/DTO |
| Chi tiết G4A-API-009 | WeeklyReportCommands / WeeklyReportService | CreateReportRevision → ReportDto | STUDENT self + SUBMITTED/REVIEWED | Revision mới DRAFT, giữ history | Không pagination hoặc UNKNOWN chi tiết; G4A-EVD-048 TEST_PRESENT, test chính lifecycle, không bao phủ mọi route; thêm scoped service transport, giữ writer/DTO |
| Chi tiết G4A-API-010 | WeeklyReportCommands / WeeklyReportService | ReportReadQuery revisionNo optional → ReportDto | Self/current scoped reader | Read revision | Không pagination hoặc UNKNOWN chi tiết; G4A-EVD-048 TEST_PRESENT, test chính lifecycle, không bao phủ mọi route; thêm scoped service transport, giữ writer/DTO |
| Chi tiết G4A-API-011 | WeeklyReportCommands / WeeklyReportService | ReportQuery caseId, state, page, size → ReportPage | Scoped case read | Read page | page/size; G4A-EVD-048 TEST_PRESENT, test chính lifecycle, không bao phủ mọi route; thêm scoped service transport, giữ writer/DTO |
| Chi tiết G4A-API-012 | WeeklyReportCommands / WeeklyReportService | ReportReadQuery → ReportReviewDto | Scoped read, review tồn tại | Read comment/reviewer/time | Không pagination hoặc UNKNOWN chi tiết; G4A-EVD-048 TEST_PRESENT, test chính lifecycle, không bao phủ mọi route; thêm scoped service transport, giữ writer/DTO |
| Chi tiết G4A-API-013 | FileService | Multipart file/resourceType/resourceId/purpose → FileDto | Owner đúng binding | Upload PENDING scan | Không pagination hoặc UNKNOWN chi tiết; G4A-EVD-048 TEST_PRESENT, test chính lifecycle, không bao phủ mọi route; thêm scoped service transport, giữ writer/DTO |
| Chi tiết G4A-API-014 | FileService | reviewContextType/Id optional → FileDto | FileAccess + binding | Read metadata | Không pagination hoặc UNKNOWN chi tiết; G4A-EVD-048 TEST_PRESENT, test chính lifecycle, không bao phủ mọi route; thêm scoped service transport, giữ writer/DTO |
| Chi tiết G4A-API-015 | FileService | Range + reviewContext optional → Binary/Range | Current file guard | Download | Không pagination hoặc UNKNOWN chi tiết; G4A-EVD-048 TEST_PRESENT, test chính lifecycle, không bao phủ mọi route; thêm scoped service transport, giữ writer/DTO |
| Chi tiết G4A-API-016 | WorkspaceRuntime / WorkspaceService / CaseRuntime | UUID path → CaseRuntime.CaseRef | Self or scoped case reader | Read case refs | Không pagination hoặc UNKNOWN chi tiết; Test endpoint riêng UNKNOWN; thêm scoped service transport, giữ writer/DTO |
| Chi tiết G4A-API-017 | WorkspaceRuntime / WorkspaceService / CaseRuntime | groupId/caseId/state/dueFrom/dueUntil/page/size → Page<TaskDto> | Workspace permission + per-assignment | Read tasks/assignments | page/size; Test endpoint riêng UNKNOWN; thêm scoped service transport, giữ writer/DTO |
| Chi tiết G4A-API-018 | WorkspaceRuntime / WorkspaceService / CaseRuntime | Không → List<Assignment> | Self | Read chain-valid context assignments | Không pagination hoặc UNKNOWN chi tiết; Test endpoint riêng UNKNOWN; thêm scoped service transport, giữ writer/DTO |
| Chi tiết G4A-API-019 | StudentProfileService | termId → AcademicIdentityView | Self + term | Read studentCode/user/school | Không pagination hoặc UNKNOWN chi tiết; Test endpoint riêng UNKNOWN; thêm scoped service transport, giữ writer/DTO |
| Chi tiết G4A-API-020 | PlacementService | X-Organization-Id + filters/page/size → ProgressPage<ProgressCounters> | School read scoped term | Read aggregates | Không pagination hoặc UNKNOWN chi tiết; Test endpoint riêng UNKNOWN; thêm scoped service transport, giữ writer/DTO |
| Chi tiết G4A-API-021 | PlacementService | X-Organization-Id + filters/page/size → ProgressPage<ProgressCounters> | Enterprise read scope | Read aggregates | Không pagination hoặc UNKNOWN chi tiết; Test endpoint riêng UNKNOWN; thêm scoped service transport, giữ writer/DTO |
| Chi tiết G4A-API-022 | NotificationService | state/category/org/term/search/cursor/limit → NotificationService.Page | Recipient self | Read notifications | cursor/limit; Test endpoint riêng UNKNOWN; thêm scoped service transport, giữ writer/DTO |
| Chi tiết G4A-API-023 | AiWorkflowAssistService | caseId → WeeklyDraftResponse | Self, baseline guard hạn chế hơn AI working | Java draft từ dữ liệu nội bộ | Không pagination hoặc UNKNOWN chi tiết; Test endpoint riêng UNKNOWN; giữ boundary hiện tại |
| Chi tiết G4A-API-024 | AuthenticationManager / AccountService / EffectivePermissionService | Không → List<PermissionGrant> | Self | Read effective grants, không đủ thay case guard | Không pagination hoặc UNKNOWN chi tiết; Test endpoint riêng UNKNOWN; thêm scoped service transport, giữ writer/DTO |

## Family chưa tồn tại

| ID | Method | PROPOSED path/family | Mục đích | Direction | Auth / ownership | Implementation | Suitability | h shared |
|---|---|---|---|---|---|---|---|---|
| G4A-API-025 | POST/GET | `/api/v1/dataflow/**` | UTB gateway + user intent | UTB↔DF | User session + CSRF, owner guards | Gateway/intent creation PROPOSED | NEW_ENDPOINT_REQUIRED | 8 |
| G4A-API-026 | POST/GET | `/internal/v1/portal/**` | DF query/confirm/receipt | UTB→DF | Provisioned service + trusted actor/case envelope | DF domain facade PROPOSED | NEW_ENDPOINT_REQUIRED | 8 |
| G4A-API-027 | POST/GET | `/internal/v1/ingest-chunks` | DF atomic ingest/receipt | NiFi→DF | Service scoped connection | API-109 cũ vẫn PLANNED | NEW_ENDPOINT_REQUIRED | 10 |
| G4A-API-028 | GET | `/api/v1/integrations/dataflow/context` | UTB scope/context read | UTB→DF, DF caller | Service client grant + current case/user guards | Scoped read adapter PROPOSED | NEW_ENDPOINT_REQUIRED | 6 |
| G4A-API-029 | GET | `/api/v1/integrations/dataflow/report-feedback` | UTB report/review versions | UTB→DF, DF caller | Service grant + current report guard | Revision-bound read adapter PROPOSED | NEW_ENDPOINT_REQUIRED | 4 |
| G4A-API-030 | POST | `/internal/v1/replay-requests` | DF replay request/receipt | Operator→DF→NiFi | Operator session authenticated through gateway | CLI/runbook request + reason PROPOSED | NEW_ENDPOINT_REQUIRED | 4 |
| G4A-API-031 | POST/GET | `/api/v1/integrations/dataflow/report-deliveries` | UTB delivery/receipt | DF→UTB | Service credential + one-use user intent | Delivery facade PROPOSED | NEW_ENDPOINT_REQUIRED | 10 |

Các controller/service mới chỉ là DESIGN_PROPOSAL, tên class chi tiết chưa tồn tại. Request proposed gồm correlationId, clientId, actorRef, caseRef, termRef, contextVersion, requestHash, expiry. User intent thêm snapshotId/hash, action(CREATE_DRAFT/UPDATE_DRAFT/SUBMIT/REVISION), reportId, expectedVersion, contextAssignmentId và audit reason. Response gồm receiptId, state, reportId, reportVersion, revisionNo, sourceSnapshotId, errors. Không nhận role/owner trực tiếp từ browser body.

## Bắt buộc trả lời

Có đủ domain workflow nhưng chưa đủ service authentication/delegation/lineage transport. Phương án khuyến nghị cần sửa UTB gateway/config/allowlist, provisioned service client+grant, delivery/read facades và tests, không sửa AI. Đề xuất2bảng UTB mới để giữ integration client/grants và user intents. Giữ nguyên bảng report/ledger hiện hữu. DataFlow database riêng12bảng logic. Migration chỉ là phương án, chưa viết SQL.

Không sửa UTB thì chỉ khai thác browser session APIs bằng thao tác người dùng, chưa đáp ứng tự động hai chiều theo boundary service đề xuất. Không cho NiFi giữ cookie SV. Auth4operations reuse browser không là API backend dùng chung. Tái dùng toàn bộ lifecycle đúng3states, không thêm approve/reject giả. Muốn structured request-changes/approval phải nghiên cứu riêng, ngoài P0. Merge risks ở[AI Audit](10_AI_OVERLAP_AND_MERGE_RISK.md).

## Payload và minh chứng Mentor đọc được trong Option1

G4A-API-031 nhận integration envelope có intentId,snapshotRef và content đã xác nhận. Adapter lấy case/week/action/current actor từ intent được kiểm,không tin actorId do browser tự khai. Khi gọi canonical writer chỉ dùng đúng ReportInput/UpdateReport whitelist. Không nhét lineage fields vào ReportJson hiện hữu. Create luôn evidenceFileIds rỗng.

completedWork chứa phần tổng hợp và danh sách minh chứng ngắn có source label,external ID,locator/revision,collectedAt và limitations. Mentor đọc phần này trong report UTB sau API delivery. Full machine manifest giữ trong DF snapshot/report_sync,UTB intent giữ snapshot reference/digest và receipt correlation. Giới hạn10000codepoints completedWork,5000difficulties/nextPlan phải kiểm trước intent. Quá dài yêu cầu SV rút gọn/chọn subset có lý do,không silent truncate. Source riêng tư không tự có quyền mở chỉ vì URL xuất hiện. Đây là metadata trace,không chứng nhận nội dung DN đúng sự thật.

Nếu thêm file attachment thì phải create report→upload đúng WEEKLY_REPORT binding→chờ CLEAN→PATCH với expectedVersion mới. Option1 không phụ thuộc Word/PDF export hoặc tự mở public link. Gate R16 kiểm Mentor đọc đúng nội dung/metadata đã gửi và phản hồi đúng revision,không dùng export thành công thay service roundtrip.

