# Source reuse and change impact

| Thuộc tính | Giá trị |
|---|---|
| Document ID | C-DOC-03 |
| Version / date | G0.4C v1.0 / 23/12/2026 |
| Status | PLANNING_BASELINE; application implementation NOT_STARTED; runtime NOT_RUN |
| Baseline | G0.4B-R2 v1.2, 19 nguồn đã đối chiếu SHA-256; branch feature/utb-dataflow, HEAD e5b2cc25ab62a050882fee15291412c9a5ab6f0f |
| Related | [Điều hướng ](README.md), [Backlog chuẩn ](09_IMPLEMENTATION_BACKLOG_AND_DEPENDENCIES.md), [Audit](13_G04C_PLANNING_AUDIT_RESULT.md) |

## Phạm vi và chứng cứ

 Đã đọc có mục tiêu44 regular files trong DataFlow worktree tại HEADe5b2cc2, hash trước sửa tài liệu. Không đọc source/Git AI, secret, DB hoặc runtime. SOURCE_VERIFIED nghĩa là đọc code; không đồng nghĩa chạy được. DOCUMENTED_ONLY dùng cho AI roadmap/historical audit. Cache source trong phiên chỉ tái dùng khi fingerprint còn hợp lệ.

| Evidence ID | Relative path | Class/component/lines | Responsibility | Action / giới hạn |
|---|---|---|---|---|
| C-EVD-001 | pom.xml | pom.xml; dòng 7, 9, 11, 13, 24 | Java21/Boot4.1.2/Maven dependencies; không resolve/build | SOURCE_VERIFIED; EXTEND_EXISTING |
| C-EVD-002 | web-demo/package.json | package.json; dòng 1–31 | React19/TS5.9/Vite7/Playwrightkhai báo ranges | SOURCE_VERIFIED; INTEGRATE_EXISTING |
| C-EVD-003 | web-demo/src/App.tsx | App.tsx; dòng 1–40 | Custom page shell/lazy routing/session hooks/navigation | SOURCE_VERIFIED; EXTEND_EXISTING |
| C-EVD-004 | web-demo/src/main.tsx | main.tsx; dòng 1–30 | Source component được đọc trong targeted survey | SOURCE_VERIFIED; INTEGRATE_EXISTING |
| C-EVD-005 | web-demo/src/routing/routes.ts | routes.ts; dòng 41, 87 | Custom History API parse/serialize; chưa có /thuc-tap/dataflow | SOURCE_VERIFIED; EXTEND_EXISTING |
| C-EVD-006 | web-demo/src/routing/BrowserRouting.tsx | BrowserRouting.tsx; dòng 22, 93, 108 | Custom History API parse/serialize; chưa có /thuc-tap/dataflow | SOURCE_VERIFIED; INTEGRATE_EXISTING |
| C-EVD-007 | web-demo/src/modules/internship/api.ts | api.ts; dòng 4, 8 | HTTP/session/CSRF hoặc scoped assignment adapter; phân biệt apiBlob | SOURCE_VERIFIED; REUSE_EXISTING |
| C-EVD-008 | web-demo/src/modules/internship/pages/WeeklyReports.tsx | WeeklyReports.tsx; dòng 30 | Native weekly editor/list/review; deep-link, không clone workflow | SOURCE_VERIFIED; REUSE_EXISTING |
| C-EVD-009 | web-demo/src/modules/internship/pages/StudentWeeklyReports.tsx | StudentWeeklyReports.tsx; dòng 23 | Native weekly editor/list/review; deep-link, không clone workflow | SOURCE_VERIFIED; REUSE_EXISTING |
| C-EVD-010 | web-demo/src/ui/PagerNav.tsx | PagerNav.tsx; dòng 7 | Pagination component | SOURCE_VERIFIED; REUSE_EXISTING |
| C-EVD-011 | web-demo/src/ui/OperationToasts.tsx | OperationToasts.tsx; dòng 32 | Global operation toast feedback | SOURCE_VERIFIED; REUSE_EXISTING |
| C-EVD-012 | web-demo/src/ui/FormDraftRecovery.tsx | FormDraftRecovery.tsx; dòng 7, 41, 61 | Draft UI recovery; không là durable handoff authority | SOURCE_VERIFIED; REUSE_EXISTING |
| C-EVD-013 | web-demo/src/ui/portal-foundations.css | portal-foundations.css; dòng 2, 37, 38, 39, 58 | Brand green và scoped styles; không suy màu toàn app từ một selector | SOURCE_VERIFIED; REUSE_EXISTING |
| C-EVD-014 | web-demo/src/style.css | style.css; dòng 17, 18, 19, 36, 39 | Brand green và scoped styles; không suy màu toàn app từ một selector | SOURCE_VERIFIED; REUSE_EXISTING |
| C-EVD-015 | src/main/java/vn/utbridora/auth/security/SecurityConfig.java | SecurityConfig.java; dòng 25 | Session/CSRF và matcher deny policy; gateway matcher mới chưa có | SOURCE_VERIFIED; EXTEND_EXISTING |
| C-EVD-016 | src/main/java/vn/utbridora/auth/modules/internship/api/WeeklyReportController.java | WeeklyReportController.java; dòng 18, 19 | Native /api/v1/t3/reports create/update/submit/review/revision/read | SOURCE_VERIFIED; REUSE_EXISTING |
| C-EVD-017 | src/main/java/vn/utbridora/auth/modules/internship/api/ReportDtos.java | ReportDtos.java; dòng 10, 12, 22, 32, 35 | Native DTO/validation; map projection, không đổi public lifecycle | SOURCE_VERIFIED; REUSE_EXISTING |
| C-EVD-018 | src/main/java/vn/utbridora/auth/modules/internship/api/Week3HttpErrors.java | Week3HttpErrors.java; dòng 17 | Source component được đọc trong targeted survey | SOURCE_VERIFIED; INTEGRATE_EXISTING |
| C-EVD-019 | src/main/java/vn/utbridora/auth/modules/internship/infrastructure/WeeklyReportCommands.java | WeeklyReportCommands.java; dòng 20 | Authorize trước ledger; canonical writer trong outer local TX | SOURCE_VERIFIED; REUSE_EXISTING |
| C-EVD-020 | src/main/java/vn/utbridora/auth/modules/internship/infrastructure/WeeklyReportRuntimeChecks.java | WeeklyReportRuntimeChecks.java; dòng 10 | Source component được đọc trong targeted survey | SOURCE_VERIFIED; REUSE_EXISTING |
| C-EVD-021 | src/main/java/vn/utbridora/auth/modules/internship/infrastructure/WeeklyReportUnitOfWork.java | WeeklyReportUnitOfWork.java; dòng 12 | Source component được đọc trong targeted survey | SOURCE_VERIFIED; REUSE_EXISTING |
| C-EVD-022 | src/main/java/vn/utbridora/auth/modules/internship/infrastructure/JdbcWeeklyReportSession.java | JdbcWeeklyReportSession.java; dòng 16, 25, 26, 28, 29 | JDBC native tables, versioned replacement và immutable revision history | SOURCE_VERIFIED; REUSE_EXISTING |
| C-EVD-023 | src/main/java/vn/utbridora/auth/modules/internship/infrastructure/WorkspaceAuthority.java | WorkspaceAuthority.java; dòng 20, 21, 22, 24 | Current business authority, assignment/case ownership | SOURCE_VERIFIED; REUSE_EXISTING |
| C-EVD-024 | src/main/java/vn/utbridora/auth/modules/internship/infrastructure/WorkspaceRuntime.java | WorkspaceRuntime.java; dòng 25, 28, 29, 36, 37 | Cohorts/groups/tasks/context assignments; reuse reads qua guard | SOURCE_VERIFIED; INTEGRATE_EXISTING |
| C-EVD-025 | src/main/java/vn/utbridora/auth/modules/internship/infrastructure/WorkspaceAssignmentService.java | WorkspaceAssignmentService.java; dòng 17, 18, 19, 20, 21 | Cohorts/groups/tasks/context assignments; reuse reads qua guard | SOURCE_VERIFIED; INTEGRATE_EXISTING |
| C-EVD-026 | src/main/java/vn/utbridora/auth/modules/internship/infrastructure/CoreWorkspaceAccess.java | CoreWorkspaceAccess.java; dòng 16 | Current business authority, assignment/case ownership | SOURCE_VERIFIED; REUSE_EXISTING |
| C-EVD-027 | src/main/java/vn/utbridora/auth/modules/internship/domain/WeeklyReport.java | WeeklyReport.java; dòng 12, 14, 17, 25, 31 | Source component được đọc trong targeted survey | SOURCE_VERIFIED; REUSE_EXISTING |
| C-EVD-028 | src/main/java/vn/utbridora/auth/modules/internship/application/WeeklyReportService.java | WeeklyReportService.java; dòng 16, 81 | Service/domain rules hoặc audit boundaries đã đọc | SOURCE_VERIFIED; REUSE_EXISTING |
| C-EVD-029 | src/main/java/vn/utbridora/auth/operations/OperationLedger.java | OperationLedger.java; dòng 29, 40, 50, 52 | MANDATORY TX, unique scope/key, hash/TTL receipt và lock | SOURCE_VERIFIED; REUSE_EXISTING |
| C-EVD-030 | src/main/java/vn/utbridora/auth/audit/AuditService.java | AuditService.java; dòng 12, 141 | Service/domain rules hoặc audit boundaries đã đọc | SOURCE_VERIFIED; REUSE_EXISTING |
| C-EVD-031 | src/main/java/vn/utbridora/auth/files/TabularFileReader.java | TabularFileReader.java; dòng 12, 14, 18, 19 | CSV/XLSX bounded reader tự viết; candidate reuse cần gap/security assessment, không phải POI implementation | SOURCE_VERIFIED; NEEDS_VERIFICATION |
| C-EVD-032 | src/main/java/vn/utbridora/auth/files/FileSafetyValidator.java | FileSafetyValidator.java; dòng 14, 52 | File archive/malformed/resource safety pattern, không bypass file policy | SOURCE_VERIFIED; NEEDS_VERIFICATION |
| C-EVD-033 | src/test/java/vn/utbridora/auth/modules/internship/infrastructure/WeeklyReportCommandsTest.java | WeeklyReportCommandsTest.java; dòng 19 | Test-present convention; không có kết quả execution phiên này | SOURCE_VERIFIED; REUSE_EXISTING |
| C-EVD-034 | src/test/java/vn/utbridora/auth/operations/OperationLedgerIT.java | OperationLedgerIT.java; dòng 19, 22, 30 | Test-present convention; không có kết quả execution phiên này | SOURCE_VERIFIED; REUSE_EXISTING |
| C-EVD-035 | src/test/java/vn/utbridora/auth/T308ReportRuntimeIT.java | T308ReportRuntimeIT.java; dòng 34, 48, 93 | Test-present convention; không có kết quả execution phiên này | SOURCE_VERIFIED; INTEGRATE_EXISTING |
| C-EVD-036 | .github/workflows/verify.yml | verify.yml; dòng 9 | Contracts/fast/integration CI conventions; không chạy CI | SOURCE_VERIFIED; INTEGRATE_EXISTING |
| C-EVD-037 | web-demo/src/api.ts | api.ts; dòng 17, 18, 19, 22, 61 | HTTP/session/CSRF hoặc scoped assignment adapter; phân biệt apiBlob | SOURCE_VERIFIED; REUSE_EXISTING |
| C-EVD-038 | web-demo/src/components.tsx | components.tsx; dòng 7, 70, 81, 87, 100 | Field/Notice/EmptyState/useAction shared UI | SOURCE_VERIFIED; REUSE_EXISTING |
| C-EVD-039 | web-demo/src/modules/cooperation/portal/navigation.ts | navigation.ts; dòng 18, 23 | Portal navigation conventions; frontend visibility không cấp quyền | SOURCE_VERIFIED; INTEGRATE_EXISTING |
| C-EVD-040 | compose.local.yaml | compose.local.yaml; dòng 2 | Local Docker layout mẫu; không đổi, không chạy, không dùng volume hiện hữu | SOURCE_VERIFIED; INTEGRATE_EXISTING |
| C-EVD-041 | web-demo/playwright.config.ts | playwright.config.ts; dòng 1–14 | Browser runner config; không chạy | SOURCE_VERIFIED; INTEGRATE_EXISTING |
| C-EVD-042 | src/main/resources/db/migration/base/V8__common_operation_records.sql | V8__common_operation_records.sql; dòng 2 | operation_records unique actor_scope_key/operation_code/idempotency_key | SOURCE_VERIFIED; INTEGRATE_EXISTING |
| C-EVD-043 | src/main/resources/db/migration/main/V31__t3_weekly_reports.sql | V31__t3_weekly_reports.sql; dòng 3, 18, 45, 59 | Native reports/revisions/reviews/files; unique case/week; varchar UUID | SOURCE_VERIFIED; INTEGRATE_EXISTING |
| C-EVD-044 | src/main/java/vn/utbridora/auth/UtBridoraApplication.java | UtBridoraApplication.java; dòng 6, 7 | Existing Spring Boot entry point | SOURCE_VERIFIED; INTEGRATE_EXISTING |

## Source fingerprints

| Evidence | SHA-256 |
|---|---|
| C-EVD-001 | A43BCAD1D8DEAFD78CF344921B3048AA06E5E8895263B72D27AE89D54B783C78 |
| C-EVD-002 | 1DA2FA34DA9D0D1A353AA9AA5DC970AC42495CC21724C12A2D683DA80118A393 |
| C-EVD-003 | 18E4D0802A6D8C98869856A2561DD76DE9D909A5BE96B8878418A8DF837D5383 |
| C-EVD-004 | 6354FD98A3C9210C547CDD1CE9057E7294BAF75F612F6365C458E66B1CB5AFA9 |
| C-EVD-005 | A1389E74C505395F1384ECFA2728824C9AE7E4278F68AD9AF6B0B50B212E3F88 |
| C-EVD-006 | 8B212AD415B17C231366121D724C022345DE9F44D4906E46EE7548FC48EC6754 |
| C-EVD-007 | 71A2E86E93391848A0079E0D935E0468BD9373F80AFF0E62C0EF4DD8C1885909 |
| C-EVD-008 | 85D73F6FAF8251DF2CB541800516FE51F766AFEEBC1810950EDF5DEF7B395887 |
| C-EVD-009 | 6FB48B62063DB3E11CF05E2E1697A0B5FF2C5DC2CB883B738281BF67D46C55AF |
| C-EVD-010 | 0436D26595AD43F0494E46916CF3BCCF21C820B16D50C1D0B471FF7E5AF57DD6 |
| C-EVD-011 | 0FAE6DBB9B066392E26A6820F0BFEDEC34086FB5D7CDF6A87A71EFCC0C20AFA5 |
| C-EVD-012 | A21FC0F7D6B1070F8D8F620F7C492810F41ECE213BD66EB277DB723ADEDB271E |
| C-EVD-013 | 24873D726105B536F0FA19143FC4581568BFF671462FC9C2F456638DEF1722BD |
| C-EVD-014 | 134704E7ED868F2891B397357C2DB1FD65EA25A950D2C0A21C0CDAAA31E859B7 |
| C-EVD-015 | 33C2229EFD3B77B5A919AA52E6F8A6487C142F5A4EED40D638582A91EA6A356A |
| C-EVD-016 | C78891FA6099F34C35C0C18ECCD764E3F111C8A35BE59180505F48F698EC23FF |
| C-EVD-017 | 4DA7B9249B9FFB92E54EE6E0BA762B797CD67A505A3BFCC35CB7FFAB9772646C |
| C-EVD-018 | 7145D1023BB7E2CFB0B0433E027DC24080A7E35D9B1B10F97D2441426F249AA6 |
| C-EVD-019 | 15EB74C135F0FABE9FEEE5283213D33D76597188A437759579BDB26887BFE0DC |
| C-EVD-020 | 68C41D9F5765DF802DF71E348F3969343CA18173CFC9EDC21BBDC2C69527E2DB |
| C-EVD-021 | E67A7B99DCBD198AB7189E9D212DD30C8AC38FCFA5A01C1A047897B971BE973C |
| C-EVD-022 | 4C8E200BE893B7019C5DBB0F81949AB43ACEF0306F792BCC3E18F3CD41C8E304 |
| C-EVD-023 | D740D38D368B7E56CF8D73E47B796FBEBD23D5735390D94909B8684CA9533136 |
| C-EVD-024 | 62FB5C4018BCC27F144DBAF713CBFD54825E18F9F30D76DA2C8560BAC765A950 |
| C-EVD-025 | 9F3AB7ED306B8943EF86E7F720B3A5CBACFE3677DFF1C3E877F96DA2B5AFC746 |
| C-EVD-026 | 65CF2BCDFD1A6D9867013903DE249C4C4306D9F2ED55D931AAF42CD8E3AB8CE1 |
| C-EVD-027 | EFA5D3F8C4CA63759B37EBA8E0EF0AA9DB968F0020611C2C802585A205FE0C3A |
| C-EVD-028 | 92C2F7DE086E7BBFADD80E9842B835806C98A04FEFAF7B24549EC5DDBC64934E |
| C-EVD-029 | AE586F226CB90C40A18333B676B3CC3832B133C4755712450DB35653928A7D72 |
| C-EVD-030 | 96ACCDA27A882CF92EE3CA53DA12D09AE21E02F967A9B791811A386FD49983E7 |
| C-EVD-031 | B5BB64E9266E88B0E0E40B0CE2DE1B31EB19824E4FC8BC0969D11ECE40AB75AC |
| C-EVD-032 | 256840A3C54B5A13191ACD70415F5CEFED569F1C4ECBEBFF94423338773AA290 |
| C-EVD-033 | F251797027F7578EBF5373D3396881A65B1CBD194D0395CC4AF8F1EED3B2F95F |
| C-EVD-034 | 12B0C01B7AC80CD81F0FB1A466606FCBB89B8EAD459A63B6A1DA54DA5408EBA4 |
| C-EVD-035 | 45D92BE86F1A651F42F08D4683C3BF85D077FF4E52082BD74E794C6020DC314D |
| C-EVD-036 | 0B5A190A490F2C606874141A742B6FC68576252DCC4816E4737300B007F8074B |
| C-EVD-037 | D4ADF4D1303241AE2CECA1F442AC1A9A74921D804146165BCD51EE1FDE2B1A18 |
| C-EVD-038 | 8AC730D39E58D8B9C1FEB96583AE99AA089351A893852B84240CA1A94A3719CC |
| C-EVD-039 | B19F042F0950945C9126A7106AB6983F1D3CC1A052EC300614354F67E721D3B5 |
| C-EVD-040 | 450EA3A164F281A26204EF3CA7E4686643DFCE11DEE333001081612195C78787 |
| C-EVD-041 | 7CC308ADD8B913E53B283A20FEB38C7B81679235C9D2945315845716C0FFF83E |
| C-EVD-042 | 38025752B80EFE046A89B2139EF392C35E9D6A662B75544EDDFD28443D8DFFD5 |
| C-EVD-043 | DD9291748ABB25CC18195F97191D48E43A3B7C09CBF73125C6E89794708447F0 |
| C-EVD-044 | 7A02EC034B96037A3282016D5DF2FC8969BD61229AF641193146AD4546EAC1BE |

## Khả năng tái sử dụng và giới hạn

| Existing code | Proposed functionality | Quyết định / lý do | File impact | Trùng lặp / merge risk |
|---|---|---|---|---|
| WeeklyReportCommands + WeeklyReportService + WeeklyReportUnitOfWork | CREATE/UPDATE DRAFT | REUSE_EXISTING; current auth trước ledger, native effects cùng TX | New ReportHandoffFacade/ScopedLedgerReadAdapter, không sửa domain | Duplicate workflow HIGH nếu copy; shared writer AI risk từ lịch sử, không kiểm AI hiện tại |
| OperationLedger/V8 | Durable native idempotency/recovery | EXTEND qua scoped read/fence adapter; execute hiện hữu không đủ chứng minh recovery absence | New adapter trong UTB; nếu unique/fence không đủ lập change request | Không assume0UTBtables vô điều kiện; GateB proof bắt buộc |
| WorkspaceAuthority/CoreWorkspaceAccess/WorkspaceAssignmentService | Current case/week/student/Mentor scope | INTEGRATE_EXISTING; không tự bind actor/org từ browser | New scope adapter | Shared policy conflict HIGH; không fork authorization |
| ReportDtos + native controller | DTO mapping, submit/review/revision | REUSE_EXISTING; giữ native error/version rules | DO_NOT_TOUCH DTO/domain/controller nếu adapter đ áp ứng | Không tạo report service thứhai |
| API client api/apiBlob + shell/router | Same-origin DF page và DOCX download | EXTEND_EXISTING bằng module riêng | App.tsx/routes.ts minimal registration; API wrapper mới | Router/session là shared hotspot; fresh read trước G1 patch |
| components/PagerNav/OperationToasts/FormDraftRecovery | Tables/forms/messages/input retention | REUSE_EXISTING; drawer focus wrapper mới nếu cần | Scoped dataflow.css, không broad CSS override | Không lấy browser draft là m business command proof |
| TabularFileReader/FileSafetyValidator | Jira CSV/XLSX parse safety | NEEDS_VERIFICATION; parser hiện có là ZIP/XML custom, chưa chứng minh đủ date/style/formula/limits | Ưu tiên adapter policy mới + POI nếu gap còn; không đưa UTB app vào DF compile dependency | Không gọi parser “ đã có POI”; duplication assessment trước thêm dependency |
| Native tests/IT/Playwright | Test conventions và fixtures pattern | REUSE_EXISTING về pattern, không copy credentials/data | New isolated tests | Test present không là test passed |

 Không tìm thấy application DataFlow implementation trong phạm vi targeted paths; dataflow hiện là tài liệu. Route định hướng /thuc-tap/dataflow chưa tồn tại trong route registry đã đọc. Source journal bên ngoài là CSV input đượcthiết kế, không nhận là native journal module đã triểnkhai. AuthApplication.java và weekly-reports.ui.spec.ts là tên thử tìm NOT_FOUND; entry đúng là UtBridoraApplication.java; không viện dẫn file test không có.

## Target modules và file impact chuẩn

Các đường dẫn sau là PROPOSED cho implementation tương lai; chưa tạo. Package mới ưu tiên cùng convention vn.utbridora nhưng DF độc lập artifact, không dependency UTB executable jar hoặc AI.

| Group | Action | Package | Classes/artifacts dự kiến | Files định hướng | Reuse inputs |
|---|---|---|---|---|---|
| ENV | NEW_REQUIRED | dataflow/runtime | isolation-plan.md | dataflow/backend/pom.xml; dataflow/runtime/compose.dataflow.yaml; dataflow/runtime/isolation-plan.md | pom.xml; compose.local.yaml |
| BOOT | NEW_REQUIRED | vn.utbridora.dataflow | DataflowApplication, DataflowProperties, DataflowErrors | dataflow/backend/pom.xml; dataflow/backend/src/main/java/vn/utbridora/dataflow/DataflowApplication.java; dataflow/backend/src/main/java/vn/utbridora/dataflow/DataflowProperties.java; dataflow/backend/src/main/java/vn/utbridora/dataflow/DataflowErrors.java | pom.xml |
| GW | INTEGRATE_EXISTING | vn.utbridora.auth.dataflow | DataflowGatewayController, DataflowGatewayFacade, DataflowScopeAdapter, DataflowClient, ScopedLedgerReadAdapter | src/main/java/vn/utbridora/auth/dataflow/DataflowGatewayController.java; src/main/java/vn/utbridora/auth/dataflow/DataflowGatewayFacade.java; src/main/java/vn/utbridora/auth/dataflow/DataflowClient.java; src/main/java/vn/utbridora/auth/dataflow/ScopedLedgerReadAdapter.java; src/main/java/vn/utbridora/auth/dataflow/DataflowScopeAdapter.java | src/main/java/vn/utbridora/auth/security/SecurityConfig.java; src/main/java/vn/utbridora/auth/operations/OperationLedger.java; src/main/java/vn/utbridora/auth/modules/internship/infrastructure/WeeklyReportCommands.java |
| DB | NEW_REQUIRED | vn.utbridora.dataflow.persistence | ConnectionRepository, RunRepository, ReceiptRepository, SnapshotRepository, SyncRepository | dataflow/backend/src/main/resources/db/migration/V1__connections_and_runs.sql; dataflow/backend/src/main/resources/db/migration/V2__evidence_and_snapshots.sql; dataflow/backend/src/main/resources/db/migration/V3__receipts_audit_sync.sql; dataflow/backend/src/main/java/vn/utbridora/dataflow/persistence/ConnectionRepository.java; dataflow/backend/src/main/java/vn/utbridora/dataflow/persistence/RunRepository.java; dataflow/backend/src/main/java/vn/utbridora/dataflow/persistence/ReceiptRepository.java; dataflow/backend/src/main/java/vn/utbridora/dataflow/persistence/SnapshotRepository.java; dataflow/backend/src/main/java/vn/utbridora/dataflow/persistence/SyncRepository.java | src/main/resources/db/migration/base/V8__common_operation_records.sql |
| ING | NEW_REQUIRED | vn.utbridora.dataflow.ingestion | RawPreparationController, RawPreparationService, ManifestValidator, IngestChunkService, ImmutableRawStore | dataflow/backend/src/main/java/vn/utbridora/dataflow/ingestion/RawPreparationService.java; dataflow/backend/src/main/java/vn/utbridora/dataflow/ingestion/IngestChunkService.java; dataflow/backend/src/main/java/vn/utbridora/dataflow/ingestion/RawPreparationController.java; dataflow/backend/src/main/java/vn/utbridora/dataflow/ingestion/ManifestValidator.java; dataflow/backend/src/main/java/vn/utbridora/dataflow/ingestion/ImmutableRawStore.java | src/main/java/vn/utbridora/auth/files/TabularFileReader.java |
| NI | NEW_REQUIRED | dataflow/nifi | core-flow.json | dataflow/nifi/core-flow.json | NEW_REQUIRED |
| QU | NEW_REQUIRED | vn.utbridora.dataflow.quality | IdentityResolver, QualityService, DeduplicationService, ReconciliationService | dataflow/backend/src/main/java/vn/utbridora/dataflow/quality/QualityService.java; dataflow/backend/src/main/java/vn/utbridora/dataflow/quality/ReconciliationService.java; dataflow/backend/src/main/java/vn/utbridora/dataflow/quality/IdentityResolver.java; dataflow/backend/src/main/java/vn/utbridora/dataflow/quality/DeduplicationService.java | NEW_REQUIRED |
| SN | NEW_REQUIRED | vn.utbridora.dataflow.snapshot | ConfirmationService, SnapshotService, ProjectionRenderer | dataflow/backend/src/main/java/vn/utbridora/dataflow/snapshot/ConfirmationService.java; dataflow/backend/src/main/java/vn/utbridora/dataflow/snapshot/ProjectionRenderer.java; dataflow/backend/src/main/java/vn/utbridora/dataflow/snapshot/SnapshotService.java | src/main/java/vn/utbridora/auth/modules/internship/api/ReportDtos.java |
| SY | INTEGRATE_EXISTING | vn.utbridora.auth.dataflow | ReportHandoffFacade, ReportObservationMapper | src/main/java/vn/utbridora/auth/dataflow/ReportHandoffFacade.java; src/main/java/vn/utbridora/auth/dataflow/ReportObservationMapper.java | src/main/java/vn/utbridora/auth/modules/internship/infrastructure/WeeklyReportCommands.java; src/main/java/vn/utbridora/auth/modules/internship/application/WeeklyReportService.java |
| UI | EXTEND_EXISTING | web-demo/src/modules/dataflow | DataflowPage.tsx, WeeklyOverview.tsx, EvidenceTable.tsx, EvidenceDrawer.tsx, DecisionEditor.tsx, ReportPreview.tsx, HandoffPanel.tsx, FeedbackHistory.tsx, dataflowApi.ts | web-demo/src/modules/dataflow/DataflowPage.tsx; web-demo/src/modules/dataflow/dataflowApi.ts; web-demo/src/modules/dataflow/dataflow.css; web-demo/src/modules/dataflow/WeeklyOverview.tsx; web-demo/src/modules/dataflow/EvidenceTable.tsx; web-demo/src/modules/dataflow/EvidenceDrawer.tsx; web-demo/src/modules/dataflow/DecisionEditor.tsx; web-demo/src/modules/dataflow/ReportPreview.tsx; web-demo/src/modules/dataflow/HandoffPanel.tsx; web-demo/src/modules/dataflow/FeedbackHistory.tsx | web-demo/src/api.ts; web-demo/src/components.tsx; web-demo/src/ui/PagerNav.tsx; web-demo/src/ui/OperationToasts.tsx |
| GH | NEW_REQUIRED | vn.utbridora.dataflow.connector.github | GithubPageValidator, GithubWeekMaterializer | dataflow/nifi/github-flow.json; dataflow/backend/src/main/java/vn/utbridora/dataflow/connector/github/GithubWeekMaterializer.java; dataflow/backend/src/main/java/vn/utbridora/dataflow/connector/github/GithubPageValidator.java | NEW_REQUIRED |
| JC | NEW_REQUIRED | vn.utbridora.dataflow.connector.jiracsv | JiraCsvAdapter | dataflow/backend/src/main/java/vn/utbridora/dataflow/connector/jiracsv/JiraCsvAdapter.java | src/main/java/vn/utbridora/auth/files/TabularFileReader.java |
| XL | NEW_REQUIRED | vn.utbridora.dataflow.connector.xlsx | XlsxJournalAdapter | dataflow/backend/src/main/java/vn/utbridora/dataflow/connector/xlsx/XlsxJournalAdapter.java | src/main/java/vn/utbridora/auth/files/TabularFileReader.java; src/main/java/vn/utbridora/auth/files/FileSafetyValidator.java |
| DX | NEW_REQUIRED | vn.utbridora.dataflow.export | DocxExportService, DocxDownloadController | dataflow/backend/src/main/java/vn/utbridora/dataflow/export/DocxExportService.java; src/main/java/vn/utbridora/auth/dataflow/DocxDownloadController.java | web-demo/src/api.ts |
| QA | EXTEND_EXISTING | dataflow/backend/src/test + web-demo/tests | DataflowContractIT, DataflowRecoveryIT, DataflowConcurrencyIT, dataflow.ui.spec.ts | dataflow/backend/src/test/java/vn/utbridora/dataflow/DataflowContractIT.java; web-demo/tests/dataflow.ui.spec.ts; dataflow/backend/src/test/java/vn/utbridora/dataflow/DataflowRecoveryIT.java; dataflow/backend/src/test/java/vn/utbridora/dataflow/DataflowConcurrencyIT.java | src/test/java/vn/utbridora/auth/T308ReportRuntimeIT.java; src/test/java/vn/utbridora/auth/operations/OperationLedgerIT.java; web-demo/playwright.config.ts |
| DEMO | NEW_REQUIRED | dataflow/demo | synthetic-fixtures.json, demo-runbook.md | dataflow/demo/synthetic-fixtures.json; dataflow/demo/demo-runbook.md | NEW_REQUIRED |

CREATE = các đường dẫn group trên. MODIFY dự kiến có kiểm soát: src/main/java/vn/utbridora/auth/security/SecurityConfig.java (matcher), web-demo/src/App.tsx (lazy registration/menu), web-demo/src/routing/routes.ts (parse/serialize), web-demo/src/modules/cooperation/portal/navigation.ts ( chỉ khi type registration cần ). Migration UTB hiện có, native DTO/domain, application.yml, compose.local.yaml, shared audit, source AI là DO_NOT_TOUCH mặc định; exception phải có lý do/approval trong implementation prompt. Không đổi rootpom để bootstrap DF.

Khảo sát source còn lại chỉ theo task: service identity wiring, auth session tests, resource paths của exact version, native ledger read/fence query và migration lineage. Không scan toàn repository. Nếu shared file đổi giữ a phiên, đọc lại đúng file trước patch; không mở Git AI để “so sánh merge”.
