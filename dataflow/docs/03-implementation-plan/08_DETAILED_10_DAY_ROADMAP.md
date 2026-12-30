# Detailed 10-day target roadmap

| Thuộc tính | Giá trị |
|---|---|
| Document ID | C-DOC-09 |
| Version / date | G0.4C v1.0 / 23/12/2026 |
| Status | PLANNING_BASELINE; application implementation NOT_STARTED; runtime NOT_RUN |
| Baseline | G0.4B-R2 v1.2, 19 nguồn đã đối chiếu SHA-256; branch feature/utb-dataflow, HEAD e5b2cc25ab62a050882fee15291412c9a5ab6f0f |
| Related | [Điều hướng ](README.md), [Backlog chuẩn ](09_IMPLEMENTATION_BACKLOG_AND_DEPENDENCIES.md), [Audit](13_G04C_PLANNING_AUDIT_RESULT.md) |

## Cách đọc lịch

Một developer với Codex,≤10h/ngày, tổng 100 h. Task effort chuẩn ở[09](09_IMPLEMENTATION_BACKLOG_AND_DEPENDENCIES.md); không cộng lại từ các bản g. Planned100=88hP0+12hreserve, không phải 100hcoding rồi cộngQA. ScopeEAC164 h; remaining23hP0+41hP1 vẫnmandatory/approvedtheopriority, không deadlineextension tự duyệt.

Lịch này nhằm đạt coreverticalslice và evidence sớm, chưa đủ cơ sở cam kết toànP0/fullGateE trong10 ngày. GateA/B có minimalprerequisitecode;fullnegative/hardening còn backlog. P1 chưa allocationbaseline; chỉ pullforward nếu actualslack và Gate Dprerequisite đủ, cập nhật ledger không đếm trùng reserve.

## Daily allocation summary

| Day | Tasks | Work hours | Reserve | Total | Expected milestone / risk |
|---|---|---|---|---|---|
| 01 | DF-G1-T001, DF-G1-T002, DF-G1-T003, DF-G1-T004, DF-G1-T005 | 10 | 0 | 10 | Isolation/bootstrap/contract shell; resource UNKNOWN |
| 02 | DF-G1-T006, DF-G2-T001, DF-G2-T002, DF-G2-T003, DF-G2-T004 | 10 | 0 | 10 | Auth/scope/DFschema foundation; GateB prerequisites |
| 03 | DF-G2-T005, DF-G2-T006, DF-G2-T007, DF-G3-T001, DF-G9-T006 | 8 | 2 | 10 | Receipt/raw minimum; GateB probe, not fullPASS |
| 04 | DF-G3-T002, DF-G3-T003, DF-G3-T004, DF-G3-T005, DF-G3-T006 | 10 | 0 | 10 | Nativeparse/manifest/chunk/listing/split; correctness risk |
| 05 | DF-G3-T007, DF-G3-T008, DF-G4-T001, DF-G4-T002, DF-G9-T007 | 8 | 2 | 10 | ACK/retry GateA subset+quality; installedEL risk |
| 06 | DF-G4-T003, DF-G4-T004, DF-G4-T005, DF-G5-T001, DF-G5-T002 | 10 | 0 | 10 | Quality/preview/confirmation; CAS risk |
| 07 | DF-G5-T003, DF-G5-T004, DF-G6-T001, DF-G6-T002, DF-G9-T008 | 8 | 2 | 10 | Snapshot/nativeCREATE; writer lock risk |
| 08 | DF-G6-T003, DF-G6-T004, DF-G6-T005, DF-G6-T006, DF-G9-T009 | 8 | 2 | 10 | UPDATE/recovery/feedback GateB; receiptTTL risk |
| 09 | DF-G7-T001, DF-G7-T002, DF-G7-T003, DF-G9-T001, DF-G9-T010 | 8 | 2 | 10 | DesktopE2E/coreC subset+regression; UX risk |
| 10 | DF-G9-T002, DF-G10-T001, DF-G10-T002, DF-G10-T003, DF-G9-T011 | 8 | 2 | 10 | Resource/offline/demo/evidence; fullGate E mayNOTREADY |

## Mốc kiểm tra sau phản biện

| Mốc | Bằng chứng cần ghi | Khi còn thiếu |
|---|---|---|
| Cuối ngày 2 | Backend độc lập, cấu hình thiếu bị từ chối, nguồn mẫu và tài nguyên cách ly | Hoàn thành phần độc lập trước khi cho phép dịch vụ có thể ghi dữ liệu |
| Cuối ngày 5 | NiFi thật với 0/20/21 dòng, chặn ACK quá dài, replay giữ 2 biên nhận cho 21 dòng | Ghi bằng chứng Gate A sơ bộ. Ma trận restart và tải đầy đủ vẫn thuộc backlog |
| Cuối ngày 8 | CREATE/UPDATE nháp đúng quyền, không trùng, bảo vệ chỉnh sửa tay và đọc feedback đúng revision | Chặn thử lại có nguy cơ ghi trùng khi chưa rõ kết quả giao dịch |
| Ngày 9 | Demo luồng chính bằng UI thật và kiểm bàn phím, focus cơ bản | Ghi Gate A/B/C theo bằng chứng. P1 chờ Gate C đầy đủ |
| Ngày 10 | Đo tài nguyên, chạy ngoại tuyến, diễn tập khôi phục và lưu bằng chứng demo | Gate E chờ toàn bộ ca bắt buộc và điều kiện nghiệm thu |

Cuối ngày 2, 5 và 8 ghi giờ thực tế. Dự báo mới bằng giờ đã dùng cộng công sức ước tính còn lại và dự phòng chưa dùng. QA đã tính trong task. Tra ca kiểm thử và chủ sở hữu trong [registry](09_IMPLEMENTATION_BACKLOG_AND_DEPENDENCIES.md) và [test execution plan](11_TEST_EXECUTION_AND_ACCEPTANCE_PLAN.md).

## Daily implementation handoff

### Day 01

| Field | Day contract |
|---|---|
| Mục tiêu | Cách ly tài nguyên và kiểm tra prerequisite; Bootstrap DF và typed configuration; Chốt DTO contract và scope fixtures; Page shell và contract states sớm; GateA prerequisite probe |
| Entry criteria | G0.4C reviewed và G1explicitlyauthorized; Gate 0 fresh; không runtimecollision đã biết |
| Công việc/TaskID/priority/giờ | DF-G1-T001: Cách ly tài nguyên và kiểm tra prerequisite (P0, 2 h); DF-G1-T002: Bootstrap DF và typed configuration (P0, 2 h); DF-G1-T003: Chốt DTO contract và scope fixtures (P0, 2 h); DF-G1-T004: Page shell và contract states sớm (P0, 2 h); DF-G1-T005: GateA prerequisite probe (P0, 2 h) |
| Dependencies | DF-G1-T001, DF-G1-T002, DF-G1-T003, DF-G1-T004 |
| Source cần đọc trước | pom.xml; compose.local.yaml; src/main/java/vn/utbridora/auth/security/SecurityConfig.java; src/main/java/vn/utbridora/auth/operations/OperationLedger.java; src/main/java/vn/utbridora/auth/modules/internship/infrastructure/WeeklyReportCommands.java; web-demo/src/api.ts; web-demo/src/components.tsx; web-demo/src/ui/PagerNav.tsx; web-demo/src/ui/OperationToasts.tsx |
| Files dự kiến CREATE | dataflow/backend/pom.xml; dataflow/runtime/compose.dataflow.yaml; dataflow/runtime/isolation-plan.md; dataflow/backend/src/main/java/vn/utbridora/dataflow/DataflowApplication.java; src/main/java/vn/utbridora/auth/dataflow/DataflowGatewayController.java; src/main/java/vn/utbridora/auth/dataflow/DataflowGatewayFacade.java; src/main/java/vn/utbridora/auth/dataflow/DataflowClient.java; src/main/java/vn/utbridora/auth/dataflow/ScopedLedgerReadAdapter.java; src/main/java/vn/utbridora/auth/dataflow/DataflowScopeAdapter.java; web-demo/src/modules/dataflow/DataflowPage.tsx; web-demo/src/modules/dataflow/dataflowApi.ts; web-demo/src/modules/dataflow/dataflow.css; web-demo/src/modules/dataflow/WeeklyOverview.tsx; web-demo/src/modules/dataflow/EvidenceTable.tsx; web-demo/src/modules/dataflow/EvidenceDrawer.tsx; web-demo/src/modules/dataflow/DecisionEditor.tsx; web-demo/src/modules/dataflow/ReportPreview.tsx; web-demo/src/modules/dataflow/HandoffPanel.tsx; web-demo/src/modules/dataflow/FeedbackHistory.tsx; dataflow/nifi/core-flow.json |
| Files dự kiến MODIFY | SharedSecurityConfig/App/routeschỉpatchminimalkhi thực cần; freshhashcheck; whitelistphase[10] |
| Existing reuse | ENV: NEW_REQUIRED; BOOT: NEW_REQUIRED; GW: INTEGRATE_EXISTING; UI: EXTEND_EXISTING; NI: NEW_REQUIRED; evidence[02] |
| Technical steps | DF-G1-T001: read referencedboundary→implementservice/adapter→validateAC→unit/contract→isolatedIT→saveevidence; DF-G1-T002: read referencedboundary→implementservice/adapter→validateAC→unit/contract→isolatedIT→saveevidence; DF-G1-T003: read referencedboundary→implementservice/adapter→validateAC→unit/contract→isolatedIT→saveevidence; DF-G1-T004: read referencedboundary→implementservice/adapter→validateAC→unit/contract→isolatedIT→saveevidence; DF-G1-T005: read referencedboundary→implementservice/adapter→validateAC→unit/contract→isolatedIT→saveevidence |
| API | DF-API-001, DF-API-005, DF-API-002, DF-API-003, DF-API-004, DF-API-009, DF-API-010 |
| Database | DF-DB-001, DF-DB-008, DF-DB-011, DF-DB-003, DF-DB-009; nativeUTBwriter/ledgerchỉG2/G6scope |
| NiFi | DF-PIPE-001, DF-PIPE-002;18coreinstances, không newP1flowvô điều kiện |
| UI | DF-UI-001, DF-UI-008, DF-UI-003; contracts sớm, actualbindingG7 |
| T ổn g giờ | 10 h; bao gồmtesting/debug/config/docs/reserve đã allocation |
| Unit tests | DF-G1-T001 ACnegative/positive typedvalidation; DF-G1-T002 ACnegative/positive typedvalidation; DF-G1-T003 ACnegative/positive typedvalidation; DF-G1-T004 ACnegative/positive typedvalidation; DF-G1-T005 ACnegative/positive typedvalidation |
| Integration tests | DF-TC-068, DF-TC-069, DF-TC-071; DF-TC-068, DF-TC-069, DF-TC-071; DF-TC-038, DF-TC-039, DF-TC-040; DF-TC-015, DF-TC-059, DF-TC-071, DF-TC-072; DF-TC-069, DF-TC-070; actualDB/TX/HTTPkhi prerequisite đủ |
| Manual verification | Ownedresources/paths/ports; stubpage states; không claimfullGateA |
| Expected output | Lập resource inventory, chủ sở hữu, xác minh không dùng DB/volume AI; Ứng dụng độc lập khởi động fail-closed khithiếu config, không sửa Maven UTB; Contract fixtures wrong actor/case/service bị từ chối; Route stub lazy load chỉ synthetic; loading/error/empty có handler; Pin NiFi/JRE/NAR, stub synthetic ACK server; chưa gọi GateA full PASS |
| Completion evidence | ExactsourceSHA/diff; sanitizedlogs; request/receipt/audit/DBdiff; testreports; UI/flowshotsnếu liên quan; actualtimesheet |
| Definition of Done | ACpassed với evidence;NOT_RUN/BLOCKEDgiữ đúng; no unauthorizedchanges; handoffupdated |
| Risk | Optimistic2htasks,resource/grants/runtimeunknown; sharedfilemergeconflict; không giả mtestcriteria |
| Fallback | Stopdependentworkifgatefails;continueindependentfixture/docs/tests; remainingtasks giữ scope, reforecast không đổi deadline |
| Exit criteria | ScheduledAC đủ proof hoặcghiPARTIAL/BLOCKEDvớilýdo; checkpoint mới |
| Điều kiện sang ngày tiếp | Tasknextday chỉ startkhideps đủ; calendaradvance không phải gatePASS; không paralleldeveloper giả |

### Day 02

| Field | Day contract |
|---|---|
| Mục tiêu | Producer fixtures và source boundaries; Service authentication phân biệt gateway/ingest; Current scope/assignment adapter; Migration V1 connections/runs; Migration V2 evidence/snapshots |
| Entry criteria | Previous scheduled dependencies có evidence; taskblocked không auto đánh DONE; không skipguard để bù giờ |
| Công việc/TaskID/priority/giờ | DF-G1-T006: Producer fixtures và source boundaries (P0, 2 h); DF-G2-T001: Service authentication phân biệt gateway/ingest (P0, 2 h); DF-G2-T002: Current scope/assignment adapter (P0, 2 h); DF-G2-T003: Migration V1 connections/runs (P0, 2 h); DF-G2-T004: Migration V2 evidence/snapshots (P0, 2 h) |
| Dependencies | DF-G1-T005, DF-G1-T001, DF-G1-T002, DF-G1-T003, DF-G2-T001, DF-G2-T002, DF-G2-T003 |
| Source cần đọc trước | src/main/java/vn/utbridora/auth/security/SecurityConfig.java; src/main/java/vn/utbridora/auth/operations/OperationLedger.java; src/main/java/vn/utbridora/auth/modules/internship/infrastructure/WeeklyReportCommands.java; src/main/resources/db/migration/base/V8__common_operation_records.sql |
| Files dự kiến CREATE | dataflow/demo/synthetic-fixtures.json; dataflow/demo/demo-runbook.md; src/main/java/vn/utbridora/auth/dataflow/DataflowGatewayController.java; src/main/java/vn/utbridora/auth/dataflow/DataflowGatewayFacade.java; src/main/java/vn/utbridora/auth/dataflow/DataflowClient.java; src/main/java/vn/utbridora/auth/dataflow/ScopedLedgerReadAdapter.java; src/main/java/vn/utbridora/auth/dataflow/DataflowScopeAdapter.java; dataflow/backend/src/main/resources/db/migration/V1__connections_and_runs.sql; dataflow/backend/src/main/resources/db/migration/V2__evidence_and_snapshots.sql; dataflow/backend/src/main/resources/db/migration/V3__receipts_audit_sync.sql; dataflow/backend/src/main/java/vn/utbridora/dataflow/persistence/ConnectionRepository.java; dataflow/backend/src/main/java/vn/utbridora/dataflow/persistence/RunRepository.java; dataflow/backend/src/main/java/vn/utbridora/dataflow/persistence/ReceiptRepository.java; dataflow/backend/src/main/java/vn/utbridora/dataflow/persistence/SnapshotRepository.java; dataflow/backend/src/main/java/vn/utbridora/dataflow/persistence/SyncRepository.java |
| Files dự kiến MODIFY | SharedSecurityConfig/App/routeschỉpatchminimalkhi thực cần; freshhashcheck; whitelistphase[10] |
| Existing reuse | DEMO: NEW_REQUIRED; GW: INTEGRATE_EXISTING; GW: INTEGRATE_EXISTING; DB: NEW_REQUIRED; DB: NEW_REQUIRED; evidence[02] |
| Technical steps | DF-G1-T006: read referencedboundary→implementservice/adapter→validateAC→unit/contract→isolatedIT→saveevidence; DF-G2-T001: read referencedboundary→implementservice/adapter→validateAC→unit/contract→isolatedIT→saveevidence; DF-G2-T002: read referencedboundary→implementservice/adapter→validateAC→unit/contract→isolatedIT→saveevidence; DF-G2-T003: read referencedboundary→implementservice/adapter→validateAC→unit/contract→isolatedIT→saveevidence; DF-G2-T004: read referencedboundary→implementservice/adapter→validateAC→unit/contract→isolatedIT→saveevidence |
| API | DF-API-009, DF-API-010, DF-API-001, DF-API-005, DF-API-002, DF-API-007 |
| Database | DF-DB-003, DF-DB-004, DF-DB-005, DF-DB-009, DF-DB-001, DF-DB-002, DF-DB-006, DF-DB-007, DF-DB-008, DF-DB-010; nativeUTBwriter/ledgerchỉG2/G6scope |
| NiFi | DF-PIPE-001, DF-PIPE-002;18coreinstances, không newP1flowvô điều kiện |
| UI | DF-UI-001, DF-UI-003, DF-UI-002, DF-UI-004, DF-UI-006; contracts sớm, actualbindingG7 |
| T ổn g giờ | 10 h; bao gồmtesting/debug/config/docs/reserve đã allocation |
| Unit tests | DF-G1-T006 ACnegative/positive typedvalidation; DF-G2-T001 ACnegative/positive typedvalidation; DF-G2-T002 ACnegative/positive typedvalidation; DF-G2-T003 ACnegative/positive typedvalidation; DF-G2-T004 ACnegative/positive typedvalidation |
| Integration tests | DF-TC-041, DF-TC-042, DF-TC-043, DF-TC-044, DF-TC-045, DF-TC-073; DF-TC-038, DF-TC-039, DF-TC-040, DF-TC-050, DF-TC-051; DF-TC-038, DF-TC-039, DF-TC-040, DF-TC-050, DF-TC-051; DF-TC-041, DF-TC-042, DF-TC-043, DF-TC-044, DF-TC-045, DF-TC-039, DF-TC-050, DF-TC-051, DF-TC-073; DF-TC-018, DF-TC-026, DF-TC-049, DF-TC-052, DF-TC-053, DF-TC-059, DF-TC-060; actualDB/TX/HTTPkhi prerequisite đủ |
| Manual verification | Current actor/scope, errorpaths, observedvsdurablestate; no collateralAIchanges |
| Expected output | Ready files immutable generation, không.part được nhận; Principal tốithiểu, không cookie/token browser sang NiFi; Revoke grant/current assignment kiểm trước mọi dữ liệu/receipt; DF DB riêng; source identity không auto-map theo tên; FK nội bộ /unique business scope/version có regression |
| Completion evidence | ExactsourceSHA/diff; sanitizedlogs; request/receipt/audit/DBdiff; testreports; UI/flowshotsnếu liên quan; actualtimesheet |
| Definition of Done | ACpassed với evidence;NOT_RUN/BLOCKEDgiữ đúng; no unauthorizedchanges; handoffupdated |
| Risk | Optimistic2htasks,resource/grants/runtimeunknown; sharedfilemergeconflict; không giả mtestcriteria |
| Fallback | Stopdependentworkifgatefails;continueindependentfixture/docs/tests; remainingtasks giữ scope, reforecast không đổi deadline |
| Exit criteria | ScheduledAC đủ proof hoặcghiPARTIAL/BLOCKEDvớilýdo; checkpoint mới |
| Điều kiện sang ngày tiếp | Tasknextday chỉ startkhideps đủ; calendaradvance không phải gatePASS; không paralleldeveloper giả |

### Day 03

| Field | Day contract |
|---|---|
| Mục tiêu | Migration V3 receipts/audit/sync; Scoped ledger read/fence GateB probe; Raw retention và orphan cleanup; Immutable raw storage + API009 |
| Entry criteria | Previous scheduled dependencies có evidence; taskblocked không auto đánh DONE; không skipguard để bù giờ |
| Công việc/TaskID/priority/giờ | DF-G2-T005: Migration V3 receipts/audit/sync (P0, 2 h); DF-G2-T006: Scoped ledger read/fence GateB probe (P0, 2 h); DF-G2-T007: Raw retention và orphan cleanup (P0, 2 h); DF-G3-T001: Immutable raw storage + API009 (P0, 2 h); DF-G9-T006: Contingency allocation 1 (RESERVE, 2 h) |
| Dependencies | DF-G2-T004, DF-G2-T005, DF-G2-T006, DF-G2-T003, DF-G2-T002, DF-G1-T005, DF-G1-T006 |
| Source cần đọc trước | src/main/resources/db/migration/base/V8__common_operation_records.sql; src/main/java/vn/utbridora/auth/security/SecurityConfig.java; src/main/java/vn/utbridora/auth/operations/OperationLedger.java; src/main/java/vn/utbridora/auth/modules/internship/infrastructure/WeeklyReportCommands.java; src/main/java/vn/utbridora/auth/files/TabularFileReader.java |
| Files dự kiến CREATE | dataflow/backend/src/main/resources/db/migration/V1__connections_and_runs.sql; dataflow/backend/src/main/resources/db/migration/V2__evidence_and_snapshots.sql; dataflow/backend/src/main/resources/db/migration/V3__receipts_audit_sync.sql; dataflow/backend/src/main/java/vn/utbridora/dataflow/persistence/ConnectionRepository.java; dataflow/backend/src/main/java/vn/utbridora/dataflow/persistence/RunRepository.java; dataflow/backend/src/main/java/vn/utbridora/dataflow/persistence/ReceiptRepository.java; dataflow/backend/src/main/java/vn/utbridora/dataflow/persistence/SnapshotRepository.java; dataflow/backend/src/main/java/vn/utbridora/dataflow/persistence/SyncRepository.java; src/main/java/vn/utbridora/auth/dataflow/DataflowGatewayController.java; src/main/java/vn/utbridora/auth/dataflow/DataflowGatewayFacade.java; src/main/java/vn/utbridora/auth/dataflow/DataflowClient.java; src/main/java/vn/utbridora/auth/dataflow/ScopedLedgerReadAdapter.java; src/main/java/vn/utbridora/auth/dataflow/DataflowScopeAdapter.java; dataflow/backend/src/main/java/vn/utbridora/dataflow/ingestion/RawPreparationService.java; dataflow/backend/src/main/java/vn/utbridora/dataflow/ingestion/IngestChunkService.java; dataflow/backend/src/main/java/vn/utbridora/dataflow/ingestion/RawPreparationController.java; dataflow/backend/src/main/java/vn/utbridora/dataflow/ingestion/ManifestValidator.java; dataflow/backend/src/main/java/vn/utbridora/dataflow/ingestion/ImmutableRawStore.java |
| Files dự kiến MODIFY | SharedSecurityConfig/App/routeschỉpatchminimalkhi thực cần; freshhashcheck; whitelistphase[10] |
| Existing reuse | DB: NEW_REQUIRED; GW: INTEGRATE_EXISTING; DB: NEW_REQUIRED; ING: NEW_REQUIRED; evidence[02] |
| Technical steps | DF-G2-T005: read referencedboundary→implementservice/adapter→validateAC→unit/contract→isolatedIT→saveevidence; DF-G2-T006: read referencedboundary→implementservice/adapter→validateAC→unit/contract→isolatedIT→saveevidence; DF-G2-T007: read referencedboundary→implementservice/adapter→validateAC→unit/contract→isolatedIT→saveevidence; DF-G3-T001: read referencedboundary→implementservice/adapter→validateAC→unit/contract→isolatedIT→saveevidence |
| API | DF-API-001, DF-API-003, DF-API-005, DF-API-006, DF-API-008, DF-API-004, DF-API-009, DF-API-010 |
| Database | DF-DB-008, DF-DB-011, DF-DB-010, DF-DB-003, DF-DB-009, DF-DB-004, DF-DB-005, DF-DB-006, DF-DB-007, DF-DB-001; nativeUTBwriter/ledgerchỉG2/G6scope |
| NiFi | DF-PIPE-002, DF-PIPE-001;18coreinstances, không newP1flowvô điều kiện |
| UI | DF-UI-006, DF-UI-001, DF-UI-003; contracts sớm, actualbindingG7 |
| T ổn g giờ | 10 h; bao gồmtesting/debug/config/docs/reserve đã allocation |
| Unit tests | DF-G2-T005 ACnegative/positive typedvalidation; DF-G2-T006 ACnegative/positive typedvalidation; DF-G2-T007 ACnegative/positive typedvalidation; DF-G3-T001 ACnegative/positive typedvalidation |
| Integration tests | DF-TC-019, DF-TC-034, DF-TC-061, DF-TC-036, DF-TC-037, DF-TC-065, DF-TC-018, DF-TC-020, DF-TC-021, DF-TC-022, DF-TC-023, DF-TC-024, DF-TC-025, DF-TC-026, DF-TC-031, DF-TC-032, DF-TC-033, DF-TC-046, DF-TC-052, DF-TC-056, DF-TC-068; DF-TC-034, DF-TC-062, DF-TC-063, DF-TC-036, DF-TC-037, DF-TC-061, DF-TC-065; DF-TC-043, DF-TC-045, DF-TC-046, DF-TC-025, DF-TC-029, DF-TC-031, DF-TC-067, DF-TC-052, DF-TC-056, DF-TC-068; DF-TC-041, DF-TC-042, DF-TC-043, DF-TC-044, DF-TC-045, DF-TC-046, DF-TC-073; actualDB/TX/HTTPkhi prerequisite đủ |
| Manual verification | Current actor/scope, errorpaths, observedvsdurablestate; no collateralAIchanges |
| Expected output | Receipt unique và audit atomic; không tạo UTB table khi chưa cần; Chứng minh ledger-readthiếu thì UNVERIFIED; không coi NOT_FOUND là NOT_COMMITTED; Không xóa referenced raw/receipt đang cần replay; expired có state có bằng chứng; Bytes durable trước parse, same generation khác hash409 |
| Completion evidence | ExactsourceSHA/diff; sanitizedlogs; request/receipt/audit/DBdiff; testreports; UI/flowshotsnếu liên quan; actualtimesheet |
| Definition of Done | ACpassed với evidence;NOT_RUN/BLOCKEDgiữ đúng; no unauthorizedchanges; handoffupdated |
| Risk | Optimistic2htasks,resource/grants/runtimeunknown; sharedfilemergeconflict; không giả mtestcriteria |
| Fallback | Stopdependentworkifgatefails;continueindependentfixture/docs/tests; remainingtasks giữ scope, reforecast không đổi deadline |
| Exit criteria | ScheduledAC đủ proof hoặcghiPARTIAL/BLOCKEDvớilýdo; checkpoint mới |
| Điều kiện sang ngày tiếp | Tasknextday chỉ startkhideps đủ; calendaradvance không phải gatePASS; không paralleldeveloper giả |

### Day 04

| Field | Day contract |
|---|---|
| Mục tiêu | Native CSV/JSON lexical parsing; Manifest validator hai mode API010; Atomic CHUNK + receipt-first replay F02; PG01 discovery/fetch/metadata F04; PG01 record normalization/splitting |
| Entry criteria | Previous scheduled dependencies có evidence; taskblocked không auto đánh DONE; không skipguard để bù giờ |
| Công việc/TaskID/priority/giờ | DF-G3-T002: Native CSV/JSON lexical parsing (P0, 2 h); DF-G3-T003: Manifest validator hai mode API010 (P0, 2 h); DF-G3-T004: Atomic CHUNK + receipt-first replay F02 (P0, 2 h); DF-G3-T005: PG01 discovery/fetch/metadata F04 (P0, 2 h); DF-G3-T006: PG01 record normalization/splitting (P0, 2 h) |
| Dependencies | DF-G3-T001, DF-G3-T002, DF-G3-T003, DF-G3-T004, DF-G3-T005 |
| Source cần đọc trước | src/main/java/vn/utbridora/auth/files/TabularFileReader.java |
| Files dự kiến CREATE | dataflow/backend/src/main/java/vn/utbridora/dataflow/ingestion/RawPreparationService.java; dataflow/backend/src/main/java/vn/utbridora/dataflow/ingestion/IngestChunkService.java; dataflow/backend/src/main/java/vn/utbridora/dataflow/ingestion/RawPreparationController.java; dataflow/backend/src/main/java/vn/utbridora/dataflow/ingestion/ManifestValidator.java; dataflow/backend/src/main/java/vn/utbridora/dataflow/ingestion/ImmutableRawStore.java; dataflow/nifi/core-flow.json |
| Files dự kiến MODIFY | Không sharedUTBsource; chỉ ownednewmodule |
| Existing reuse | ING: NEW_REQUIRED; ING: NEW_REQUIRED; ING: NEW_REQUIRED; NI: NEW_REQUIRED; NI: NEW_REQUIRED; evidence[02] |
| Technical steps | DF-G3-T002: read referencedboundary→implementservice/adapter→validateAC→unit/contract→isolatedIT→saveevidence; DF-G3-T003: read referencedboundary→implementservice/adapter→validateAC→unit/contract→isolatedIT→saveevidence; DF-G3-T004: read referencedboundary→implementservice/adapter→validateAC→unit/contract→isolatedIT→saveevidence; DF-G3-T005: read referencedboundary→implementservice/adapter→validateAC→unit/contract→isolatedIT→saveevidence; DF-G3-T006: read referencedboundary→implementservice/adapter→validateAC→unit/contract→isolatedIT→saveevidence |
| API | DF-API-009, DF-API-010 |
| Database | DF-DB-003, DF-DB-004, DF-DB-005, DF-DB-009, DF-DB-001, DF-DB-010; nativeUTBwriter/ledgerchỉG2/G6scope |
| NiFi | DF-PIPE-001, DF-PIPE-002;18coreinstances, không newP1flowvô điều kiện |
| UI | DF-UI-001, DF-UI-003; contracts sớm, actualbindingG7 |
| T ổn g giờ | 10 h; bao gồmtesting/debug/config/docs/reserve đã allocation |
| Unit tests | DF-G3-T002 ACnegative/positive typedvalidation; DF-G3-T003 ACnegative/positive typedvalidation; DF-G3-T004 ACnegative/positive typedvalidation; DF-G3-T005 ACnegative/positive typedvalidation; DF-G3-T006 ACnegative/positive typedvalidation |
| Integration tests | DF-TC-041, DF-TC-042, DF-TC-043, DF-TC-044, DF-TC-045, DF-TC-046, DF-TC-047, DF-TC-048, DF-TC-049; DF-TC-041, DF-TC-044, DF-TC-047, DF-TC-042, DF-TC-073; DF-TC-018, DF-TC-026, DF-TC-049, DF-TC-019, DF-TC-020, DF-TC-021, DF-TC-022, DF-TC-023, DF-TC-024, DF-TC-025, DF-TC-031, DF-TC-032, DF-TC-033; DF-TC-041, DF-TC-042, DF-TC-043, DF-TC-044, DF-TC-045, DF-TC-046, DF-TC-073; DF-TC-041, DF-TC-044, DF-TC-047, DF-TC-069, DF-TC-070, DF-TC-042, DF-TC-073; actualDB/TX/HTTPkhi prerequisite đủ |
| Manual verification | Current actor/scope, errorpaths, observedvsdurablestate; no collateralAIchanges |
| Expected output | Mọi row giữ native/locator, 200/201 và malformed có kết quả rõ; MANIFEST_CHECK read-only, 0..200; CHUNK1..20; whole-body guard; 21 records,2chunks, lostACK cuối trả receipt cũ 200, không counter/audit lần 2; Listing strategy qua GateA; equal/oldmtime có expected rõ; không promise vô hạn; 0/20/21/200 đúng routing, giữ ordinal/key/native body |
| Completion evidence | ExactsourceSHA/diff; sanitizedlogs; request/receipt/audit/DBdiff; testreports; UI/flowshotsnếu liên quan; actualtimesheet |
| Definition of Done | ACpassed với evidence;NOT_RUN/BLOCKEDgiữ đúng; no unauthorizedchanges; handoffupdated |
| Risk | Optimistic2htasks,resource/grants/runtimeunknown; sharedfilemergeconflict; không giả mtestcriteria |
| Fallback | Stopdependentworkifgatefails;continueindependentfixture/docs/tests; remainingtasks giữ scope, reforecast không đổi deadline |
| Exit criteria | ScheduledAC đủ proof hoặcghiPARTIAL/BLOCKEDvớilýdo; checkpoint mới |
| Điều kiện sang ngày tiếp | Tasknextday chỉ startkhideps đủ; calendaradvance không phải gatePASS; không paralleldeveloper giả |

### Day 05

| Field | Day contract |
|---|---|
| Mục tiêu | PG02 ACK byte guard F01; PG02 retry/ports + GateA core; Required/date/status/week validation; Source identity and ownership |
| Entry criteria | Previous scheduled dependencies có evidence; taskblocked không auto đánh DONE; không skipguard để bù giờ |
| Công việc/TaskID/priority/giờ | DF-G3-T007: PG02 ACK byte guard F01 (P0, 2 h); DF-G3-T008: PG02 retry/ports + GateA core (P0, 2 h); DF-G4-T001: Required/date/status/week validation (P0, 2 h); DF-G4-T002: Source identity and ownership (P0, 2 h); DF-G9-T007: Contingency allocation 2 (RESERVE, 2 h) |
| Dependencies | DF-G3-T006, DF-G3-T007, DF-G3-T004, DF-G4-T001 |
| Source cần đọc trước | NiFi exactversion docs + priorownedflow/config; không AI |
| Files dự kiến CREATE | dataflow/nifi/core-flow.json; dataflow/backend/src/main/java/vn/utbridora/dataflow/quality/QualityService.java; dataflow/backend/src/main/java/vn/utbridora/dataflow/quality/ReconciliationService.java; dataflow/backend/src/main/java/vn/utbridora/dataflow/quality/IdentityResolver.java; dataflow/backend/src/main/java/vn/utbridora/dataflow/quality/DeduplicationService.java |
| Files dự kiến MODIFY | Không sharedUTBsource; chỉ ownednewmodule |
| Existing reuse | NI: NEW_REQUIRED; NI: NEW_REQUIRED; QU: NEW_REQUIRED; QU: NEW_REQUIRED; evidence[02] |
| Technical steps | DF-G3-T007: read referencedboundary→implementservice/adapter→validateAC→unit/contract→isolatedIT→saveevidence; DF-G3-T008: read referencedboundary→implementservice/adapter→validateAC→unit/contract→isolatedIT→saveevidence; DF-G4-T001: read referencedboundary→implementservice/adapter→validateAC→unit/contract→isolatedIT→saveevidence; DF-G4-T002: read referencedboundary→implementservice/adapter→validateAC→unit/contract→isolatedIT→saveevidence |
| API | DF-API-009, DF-API-010, DF-API-001, DF-API-005, DF-API-002, DF-API-007 |
| Database | DF-DB-003, DF-DB-009, DF-DB-010, DF-DB-004, DF-DB-005, DF-DB-001, DF-DB-002; nativeUTBwriter/ledgerchỉG2/G6scope |
| NiFi | DF-PIPE-002, DF-PIPE-001;18coreinstances, không newP1flowvô điều kiện |
| UI | DF-UI-001, DF-UI-003; contracts sớm, actualbindingG7 |
| T ổn g giờ | 10 h; bao gồmtesting/debug/config/docs/reserve đã allocation |
| Unit tests | DF-G3-T007 ACnegative/positive typedvalidation; DF-G3-T008 ACnegative/positive typedvalidation; DF-G4-T001 ACnegative/positive typedvalidation; DF-G4-T002 ACnegative/positive typedvalidation |
| Integration tests | DF-TC-018, DF-TC-019, DF-TC-020, DF-TC-021, DF-TC-022, DF-TC-023, DF-TC-024, DF-TC-025, DF-TC-026, DF-TC-031, DF-TC-032, DF-TC-033, DF-TC-069, DF-TC-070; DF-TC-018, DF-TC-019, DF-TC-020, DF-TC-021, DF-TC-022, DF-TC-023, DF-TC-024, DF-TC-025, DF-TC-026, DF-TC-031, DF-TC-032, DF-TC-033, DF-TC-029, DF-TC-067, DF-TC-069, DF-TC-070; DF-TC-048, DF-TC-049; DF-TC-039, DF-TC-050, DF-TC-051; actualDB/TX/HTTPkhi prerequisite đủ |
| Manual verification | Current actor/scope, errorpaths, observedvsdurablestate; no collateralAIchanges |
| Expected output | 4096 accepted,4097 blocked kể cả valid-prefix; Original giữ nguyên; 18instances/10types/2PG;≤3attempts, no409/429retry; metadata gate trước HTTP; Golden12valid/4dup/4invalid; giữ mọi terminal occurrence; Hai người trùng tên không ghép; mapping có current scope |
| Completion evidence | ExactsourceSHA/diff; sanitizedlogs; request/receipt/audit/DBdiff; testreports; UI/flowshotsnếu liên quan; actualtimesheet |
| Definition of Done | ACpassed với evidence;NOT_RUN/BLOCKEDgiữ đúng; no unauthorizedchanges; handoffupdated |
| Risk | Optimistic2htasks,resource/grants/runtimeunknown; sharedfilemergeconflict; không giả mtestcriteria |
| Fallback | Stopdependentworkifgatefails;continueindependentfixture/docs/tests; remainingtasks giữ scope, reforecast không đổi deadline |
| Exit criteria | ScheduledAC đủ proof hoặcghiPARTIAL/BLOCKEDvớilýdo; checkpoint mới |
| Điều kiện sang ngày tiếp | Tasknextday chỉ startkhideps đủ; calendaradvance không phải gatePASS; không paralleldeveloper giả |

### Day 06

| Field | Day contract |
|---|---|
| Mục tiêu | Dedup source/version/occurrence; Exact work linking + conflict detection; Coverage vs transport projection F03; Preview decisions no writes; CONFIRM CAS immutable snapshot |
| Entry criteria | Previous scheduled dependencies có evidence; taskblocked không auto đánh DONE; không skipguard để bù giờ |
| Công việc/TaskID/priority/giờ | DF-G4-T003: Dedup source/version/occurrence (P0, 2 h); DF-G4-T004: Exact work linking + conflict detection (P0, 2 h); DF-G4-T005: Coverage vs transport projection F03 (P0, 2 h); DF-G5-T001: Preview decisions no writes (P0, 2 h); DF-G5-T002: CONFIRM CAS immutable snapshot (P0, 2 h) |
| Dependencies | DF-G4-T002, DF-G4-T003, DF-G4-T004, DF-G4-T005, DF-G5-T001 |
| Source cần đọc trước | src/main/java/vn/utbridora/auth/modules/internship/api/ReportDtos.java |
| Files dự kiến CREATE | dataflow/backend/src/main/java/vn/utbridora/dataflow/quality/QualityService.java; dataflow/backend/src/main/java/vn/utbridora/dataflow/quality/ReconciliationService.java; dataflow/backend/src/main/java/vn/utbridora/dataflow/quality/IdentityResolver.java; dataflow/backend/src/main/java/vn/utbridora/dataflow/quality/DeduplicationService.java; dataflow/backend/src/main/java/vn/utbridora/dataflow/snapshot/ConfirmationService.java; dataflow/backend/src/main/java/vn/utbridora/dataflow/snapshot/ProjectionRenderer.java; dataflow/backend/src/main/java/vn/utbridora/dataflow/snapshot/SnapshotService.java |
| Files dự kiến MODIFY | Không sharedUTBsource; chỉ ownednewmodule |
| Existing reuse | QU: NEW_REQUIRED; QU: NEW_REQUIRED; QU: NEW_REQUIRED; SN: NEW_REQUIRED; SN: NEW_REQUIRED; evidence[02] |
| Technical steps | DF-G4-T003: read referencedboundary→implementservice/adapter→validateAC→unit/contract→isolatedIT→saveevidence; DF-G4-T004: read referencedboundary→implementservice/adapter→validateAC→unit/contract→isolatedIT→saveevidence; DF-G4-T005: read referencedboundary→implementservice/adapter→validateAC→unit/contract→isolatedIT→saveevidence; DF-G5-T001: read referencedboundary→implementservice/adapter→validateAC→unit/contract→isolatedIT→saveevidence; DF-G5-T002: read referencedboundary→implementservice/adapter→validateAC→unit/contract→isolatedIT→saveevidence |
| API | DF-API-009, DF-API-010, DF-API-001, DF-API-002, DF-API-005, DF-API-007 |
| Database | DF-DB-003, DF-DB-004, DF-DB-005, DF-DB-009, DF-DB-006, DF-DB-007, DF-DB-008, DF-DB-010, DF-DB-001, DF-DB-011, DF-DB-002; nativeUTBwriter/ledgerchỉG2/G6scope |
| NiFi | DF-PIPE-001, DF-PIPE-002;18coreinstances, không newP1flowvô điều kiện |
| UI | DF-UI-001, DF-UI-003, DF-UI-002, DF-UI-004, DF-UI-005, DF-UI-006; contracts sớm, actualbindingG7 |
| T ổn g giờ | 10 h; bao gồmtesting/debug/config/docs/reserve đã allocation |
| Unit tests | DF-G4-T003 ACnegative/positive typedvalidation; DF-G4-T004 ACnegative/positive typedvalidation; DF-G4-T005 ACnegative/positive typedvalidation; DF-G5-T001 ACnegative/positive typedvalidation; DF-G5-T002 ACnegative/positive typedvalidation |
| Integration tests | DF-TC-018, DF-TC-026, DF-TC-049; DF-TC-052, DF-TC-053, DF-TC-054, DF-TC-055; DF-TC-049, DF-TC-058, DF-TC-025, DF-TC-029, DF-TC-031, DF-TC-067, DF-TC-046, DF-TC-052, DF-TC-056, DF-TC-068; DF-TC-052, DF-TC-053, DF-TC-054, DF-TC-055, DF-TC-056, DF-TC-057, DF-TC-059; DF-TC-059, DF-TC-060, DF-TC-015; actualDB/TX/HTTPkhi prerequisite đủ |
| Manual verification | Current actor/scope, errorpaths, observedvsdurablestate; no collateralAIchanges |
| Expected output | Retry HTTP không nhân occurrence; source duplicate vẫn có locator riêng; Không fuzzy title; một work nhiều evidence; DONE/IP conflict rõ; Last received/processed/feedback tách biệt, UNKNOWN không giả FAILED; Link/exclude/resolve preview không persist decisions; Atomic current guards + candidate/mapping/source versions,409 giữ proposal |
| Completion evidence | ExactsourceSHA/diff; sanitizedlogs; request/receipt/audit/DBdiff; testreports; UI/flowshotsnếu liên quan; actualtimesheet |
| Definition of Done | ACpassed với evidence;NOT_RUN/BLOCKEDgiữ đúng; no unauthorizedchanges; handoffupdated |
| Risk | Optimistic2htasks,resource/grants/runtimeunknown; sharedfilemergeconflict; không giả mtestcriteria |
| Fallback | Stopdependentworkifgatefails;continueindependentfixture/docs/tests; remainingtasks giữ scope, reforecast không đổi deadline |
| Exit criteria | ScheduledAC đủ proof hoặcghiPARTIAL/BLOCKEDvớilýdo; checkpoint mới |
| Điều kiện sang ngày tiếp | Tasknextday chỉ startkhideps đủ; calendaradvance không phải gatePASS; không paralleldeveloper giả |

### Day 07

| Field | Day contract |
|---|---|
| Mục tiêu | Deterministic selected-only projection; Decision-only/EMPTY and binding rules; Persist handoff command before writer; CREATE DRAFT through canonical writer |
| Entry criteria | Previous scheduled dependencies có evidence; taskblocked không auto đánh DONE; không skipguard để bù giờ |
| Công việc/TaskID/priority/giờ | DF-G5-T003: Deterministic selected-only projection (P0, 2 h); DF-G5-T004: Decision-only/EMPTY and binding rules (P0, 2 h); DF-G6-T001: Persist handoff command before writer (P0, 2 h); DF-G6-T002: CREATE DRAFT through canonical writer (P0, 2 h); DF-G9-T008: Contingency allocation 3 (RESERVE, 2 h) |
| Dependencies | DF-G5-T002, DF-G5-T003, DF-G5-T004, DF-G2-T006, DF-G6-T001 |
| Source cần đọc trước | src/main/java/vn/utbridora/auth/modules/internship/api/ReportDtos.java; src/main/java/vn/utbridora/auth/modules/internship/infrastructure/WeeklyReportCommands.java; src/main/java/vn/utbridora/auth/modules/internship/application/WeeklyReportService.java |
| Files dự kiến CREATE | dataflow/backend/src/main/java/vn/utbridora/dataflow/snapshot/ConfirmationService.java; dataflow/backend/src/main/java/vn/utbridora/dataflow/snapshot/ProjectionRenderer.java; dataflow/backend/src/main/java/vn/utbridora/dataflow/snapshot/SnapshotService.java; src/main/java/vn/utbridora/auth/dataflow/ReportHandoffFacade.java; src/main/java/vn/utbridora/auth/dataflow/ReportObservationMapper.java |
| Files dự kiến MODIFY | Không sharedUTBsource; chỉ ownednewmodule |
| Existing reuse | SN: NEW_REQUIRED; SN: NEW_REQUIRED; SY: INTEGRATE_EXISTING; SY: INTEGRATE_EXISTING; evidence[02] |
| Technical steps | DF-G5-T003: read referencedboundary→implementservice/adapter→validateAC→unit/contract→isolatedIT→saveevidence; DF-G5-T004: read referencedboundary→implementservice/adapter→validateAC→unit/contract→isolatedIT→saveevidence; DF-G6-T001: read referencedboundary→implementservice/adapter→validateAC→unit/contract→isolatedIT→saveevidence; DF-G6-T002: read referencedboundary→implementservice/adapter→validateAC→unit/contract→isolatedIT→saveevidence |
| API | DF-API-002, DF-API-007, DF-API-001, DF-API-004, DF-API-005, DF-API-008, DF-API-003, DF-API-006 |
| Database | DF-DB-006, DF-DB-007, DF-DB-008, DF-DB-010, DF-DB-001, DF-DB-002, DF-DB-011, DF-DB-003, DF-DB-004, DF-DB-005; nativeUTBwriter/ledgerchỉG2/G6scope |
| NiFi | DF-PIPE-002;18coreinstances, không newP1flowvô điều kiện |
| UI | DF-UI-002, DF-UI-003, DF-UI-004, DF-UI-006, DF-UI-007, DF-UI-001; contracts sớm, actualbindingG7 |
| T ổn g giờ | 10 h; bao gồmtesting/debug/config/docs/reserve đã allocation |
| Unit tests | DF-G5-T003 ACnegative/positive typedvalidation; DF-G5-T004 ACnegative/positive typedvalidation; DF-G6-T001 ACnegative/positive typedvalidation; DF-G6-T002 ACnegative/positive typedvalidation |
| Integration tests | DF-TC-056, DF-TC-057, DF-TC-059, DF-TC-060, DF-TC-008, DF-TC-009, DF-TC-010, DF-TC-011, DF-TC-012, DF-TC-013, DF-TC-017; DF-TC-049, DF-TC-058, DF-TC-059, DF-TC-060, DF-TC-019, DF-TC-034, DF-TC-061; DF-TC-019, DF-TC-034, DF-TC-061, DF-TC-036, DF-TC-037, DF-TC-065; DF-TC-034, DF-TC-062, DF-TC-063, DF-TC-004, DF-TC-005, DF-TC-014, DF-TC-064; actualDB/TX/HTTPkhi prerequisite đủ |
| Manual verification | Current actor/scope, errorpaths, observedvsdurablestate; no collateralAIchanges |
| Expected output | Golden5works/10evidence;0attachments,0excluded UTH47 leak; COMPLETE0 dựa durable009+explicitack; decision-only không handoff; Đóng tab vẫn tìm lại command key từ DF, không dựa browserstorage; Fresh guard+outerledger+canonical writer cùng UTBTX; HTTP ngoài TX |
| Completion evidence | ExactsourceSHA/diff; sanitizedlogs; request/receipt/audit/DBdiff; testreports; UI/flowshotsnếu liên quan; actualtimesheet |
| Definition of Done | ACpassed với evidence;NOT_RUN/BLOCKEDgiữ đúng; no unauthorizedchanges; handoffupdated |
| Risk | Optimistic2htasks,resource/grants/runtimeunknown; sharedfilemergeconflict; không giả mtestcriteria |
| Fallback | Stopdependentworkifgatefails;continueindependentfixture/docs/tests; remainingtasks giữ scope, reforecast không đổi deadline |
| Exit criteria | ScheduledAC đủ proof hoặcghiPARTIAL/BLOCKEDvớilýdo; checkpoint mới |
| Điều kiện sang ngày tiếp | Tasknextday chỉ startkhideps đủ; calendaradvance không phải gatePASS; không paralleldeveloper giả |

### Day 08

| Field | Day contract |
|---|---|
| Mục tiêu | UPDATE DRAFT + manual edit/version; Recovery/expiry/lost ACK command; Feedback and revision observation; GateB full + native workflow smoke |
| Entry criteria | Previous scheduled dependencies có evidence; taskblocked không auto đánh DONE; không skipguard để bù giờ |
| Công việc/TaskID/priority/giờ | DF-G6-T003: UPDATE DRAFT + manual edit/version (P0, 2 h); DF-G6-T004: Recovery/expiry/lost ACK command (P0, 2 h); DF-G6-T005: Feedback and revision observation (P0, 2 h); DF-G6-T006: GateB full + native workflow smoke (P0, 2 h); DF-G9-T009: Contingency allocation 4 (RESERVE, 2 h) |
| Dependencies | DF-G6-T002, DF-G6-T003, DF-G6-T004, DF-G6-T005 |
| Source cần đọc trước | src/main/java/vn/utbridora/auth/modules/internship/infrastructure/WeeklyReportCommands.java; src/main/java/vn/utbridora/auth/modules/internship/application/WeeklyReportService.java; src/test/java/vn/utbridora/auth/T308ReportRuntimeIT.java; src/test/java/vn/utbridora/auth/operations/OperationLedgerIT.java; web-demo/playwright.config.ts |
| Files dự kiến CREATE | src/main/java/vn/utbridora/auth/dataflow/ReportHandoffFacade.java; src/main/java/vn/utbridora/auth/dataflow/ReportObservationMapper.java; dataflow/backend/src/test/java/vn/utbridora/dataflow/DataflowContractIT.java; web-demo/tests/dataflow.ui.spec.ts; dataflow/backend/src/test/java/vn/utbridora/dataflow/DataflowRecoveryIT.java; dataflow/backend/src/test/java/vn/utbridora/dataflow/DataflowConcurrencyIT.java |
| Files dự kiến MODIFY | Không sharedUTBsource; chỉ ownednewmodule |
| Existing reuse | SY: INTEGRATE_EXISTING; SY: INTEGRATE_EXISTING; SY: INTEGRATE_EXISTING; QA: EXTEND_EXISTING; evidence[02] |
| Technical steps | DF-G6-T003: read referencedboundary→implementservice/adapter→validateAC→unit/contract→isolatedIT→saveevidence; DF-G6-T004: read referencedboundary→implementservice/adapter→validateAC→unit/contract→isolatedIT→saveevidence; DF-G6-T005: read referencedboundary→implementservice/adapter→validateAC→unit/contract→isolatedIT→saveevidence; DF-G6-T006: read referencedboundary→implementservice/adapter→validateAC→unit/contract→isolatedIT→saveevidence |
| API | DF-API-003, DF-API-004, DF-API-006, DF-API-008, DF-API-001, DF-API-005 |
| Database | DF-DB-008, DF-DB-011, DF-DB-010; nativeUTBwriter/ledgerchỉG2/G6scope |
| NiFi | N/A;18coreinstances, không newP1flowvô điều kiện |
| UI | DF-UI-006, DF-UI-007; contracts sớm, actualbindingG7 |
| T ổn g giờ | 10 h; bao gồmtesting/debug/config/docs/reserve đã allocation |
| Unit tests | DF-G6-T003 ACnegative/positive typedvalidation; DF-G6-T004 ACnegative/positive typedvalidation; DF-G6-T005 ACnegative/positive typedvalidation; DF-G6-T006 ACnegative/positive typedvalidation |
| Integration tests | DF-TC-004, DF-TC-005, DF-TC-014, DF-TC-064; DF-TC-034, DF-TC-036, DF-TC-037, DF-TC-061, DF-TC-065; DF-TC-001, DF-TC-002, DF-TC-004, DF-TC-003, DF-TC-007, DF-TC-005, DF-TC-006, DF-TC-012, DF-TC-011, DF-TC-013, DF-TC-016, DF-TC-066, DF-TC-008, DF-TC-009, DF-TC-010, DF-TC-017; DF-TC-034, DF-TC-062, DF-TC-063, DF-TC-004, DF-TC-005, DF-TC-014, DF-TC-064, DF-TC-036, DF-TC-037, DF-TC-061, DF-TC-065, DF-TC-001, DF-TC-002, DF-TC-003, DF-TC-007, DF-TC-006, DF-TC-012, DF-TC-011, DF-TC-013, DF-TC-016, DF-TC-066, DF-TC-008, DF-TC-009, DF-TC-010, DF-TC-017; actualDB/TX/HTTPkhi prerequisite đủ |
| Manual verification | Current actor/scope, errorpaths, observedvsdurablestate; no collateralAIchanges |
| Expected output | ChỉboundDRAFT, currentprojection+CAS;manualedit/SUBMITTED deny; Samekeyreconcile, expiredread-onlyUNVERIFIED,0duplicateDRAFT; Native submit/review/revision reuse; mirror đúng revision, no watermarkregression; Concurrent/lostACK/tabclose/manuallyedited/grantrevoked không duplicate |
| Completion evidence | ExactsourceSHA/diff; sanitizedlogs; request/receipt/audit/DBdiff; testreports; UI/flowshotsnếu liên quan; actualtimesheet |
| Definition of Done | ACpassed với evidence;NOT_RUN/BLOCKEDgiữ đúng; no unauthorizedchanges; handoffupdated |
| Risk | Optimistic2htasks,resource/grants/runtimeunknown; sharedfilemergeconflict; không giả mtestcriteria |
| Fallback | Stopdependentworkifgatefails;continueindependentfixture/docs/tests; remainingtasks giữ scope, reforecast không đổi deadline |
| Exit criteria | ScheduledAC đủ proof hoặcghiPARTIAL/BLOCKEDvớilýdo; checkpoint mới |
| Điều kiện sang ngày tiếp | Tasknextday chỉ startkhideps đủ; calendaradvance không phải gatePASS; không paralleldeveloper giả |

### Day 09

| Field | Day contract |
|---|---|
| Mục tiêu | Overview/evidence states + scoped refresh; Decisions/report/handoff handlers; Core E2E Gate C and desktop smoke; Early system regression and fault sweep |
| Entry criteria | Previous scheduled dependencies có evidence; taskblocked không auto đánh DONE; không skipguard để bù giờ |
| Công việc/TaskID/priority/giờ | DF-G7-T001: Overview/evidence states + scoped refresh (P0, 2 h); DF-G7-T002: Decisions/report/handoff handlers (P0, 2 h); DF-G7-T003: Core E2E Gate C and desktop smoke (P0, 2 h); DF-G9-T001: Early system regression and fault sweep (P0, 2 h); DF-G9-T010: Contingency allocation 5 (RESERVE, 2 h) |
| Dependencies | DF-G6-T006, DF-G1-T004, DF-G7-T001, DF-G7-T002, DF-G7-T003 |
| Source cần đọc trước | web-demo/src/api.ts; web-demo/src/components.tsx; web-demo/src/ui/PagerNav.tsx; web-demo/src/ui/OperationToasts.tsx; src/test/java/vn/utbridora/auth/T308ReportRuntimeIT.java; src/test/java/vn/utbridora/auth/operations/OperationLedgerIT.java; web-demo/playwright.config.ts |
| Files dự kiến CREATE | web-demo/src/modules/dataflow/DataflowPage.tsx; web-demo/src/modules/dataflow/dataflowApi.ts; web-demo/src/modules/dataflow/dataflow.css; web-demo/src/modules/dataflow/WeeklyOverview.tsx; web-demo/src/modules/dataflow/EvidenceTable.tsx; web-demo/src/modules/dataflow/EvidenceDrawer.tsx; web-demo/src/modules/dataflow/DecisionEditor.tsx; web-demo/src/modules/dataflow/ReportPreview.tsx; web-demo/src/modules/dataflow/HandoffPanel.tsx; web-demo/src/modules/dataflow/FeedbackHistory.tsx; dataflow/backend/src/test/java/vn/utbridora/dataflow/DataflowContractIT.java; web-demo/tests/dataflow.ui.spec.ts; dataflow/backend/src/test/java/vn/utbridora/dataflow/DataflowRecoveryIT.java; dataflow/backend/src/test/java/vn/utbridora/dataflow/DataflowConcurrencyIT.java |
| Files dự kiến MODIFY | SharedSecurityConfig/App/routeschỉpatchminimalkhi thực cần; freshhashcheck; whitelistphase[10] |
| Existing reuse | UI: EXTEND_EXISTING; UI: EXTEND_EXISTING; QA: EXTEND_EXISTING; QA: EXTEND_EXISTING; evidence[02] |
| Technical steps | DF-G7-T001: read referencedboundary→implementservice/adapter→validateAC→unit/contract→isolatedIT→saveevidence; DF-G7-T002: read referencedboundary→implementservice/adapter→validateAC→unit/contract→isolatedIT→saveevidence; DF-G7-T003: read referencedboundary→implementservice/adapter→validateAC→unit/contract→isolatedIT→saveevidence; DF-G9-T001: read referencedboundary→implementservice/adapter→validateAC→unit/contract→isolatedIT→saveevidence |
| API | DF-API-001, DF-API-005, DF-API-002, DF-API-003, DF-API-004, DF-API-007, DF-API-006, DF-API-008, DF-API-009, DF-API-010 |
| Database | DF-DB-001, DF-DB-003, DF-DB-004, DF-DB-005, DF-DB-006, DF-DB-007, DF-DB-008, DF-DB-010, DF-DB-011, DF-DB-002, DF-DB-009; nativeUTBwriter/ledgerchỉG2/G6scope |
| NiFi | DF-PIPE-002, DF-PIPE-001;18coreinstances, không newP1flowvô điều kiện |
| UI | DF-UI-001, DF-UI-003, DF-UI-008, DF-UI-002, DF-UI-004, DF-UI-005, DF-UI-006, DF-UI-007; contracts sớm, actualbindingG7 |
| T ổn g giờ | 10 h; bao gồmtesting/debug/config/docs/reserve đã allocation |
| Unit tests | DF-G7-T001 ACnegative/positive typedvalidation; DF-G7-T002 ACnegative/positive typedvalidation; DF-G7-T003 ACnegative/positive typedvalidation; DF-G9-T001 ACnegative/positive typedvalidation |
| Integration tests | DF-TC-049, DF-TC-058, DF-TC-046, DF-TC-052, DF-TC-056, DF-TC-068, DF-TC-015, DF-TC-059, DF-TC-071, DF-TC-072; DF-TC-052, DF-TC-053, DF-TC-054, DF-TC-055, DF-TC-056, DF-TC-057, DF-TC-059, DF-TC-060, DF-TC-015, DF-TC-019, DF-TC-034, DF-TC-061, DF-TC-062, DF-TC-063, DF-TC-004, DF-TC-005, DF-TC-014, DF-TC-064, DF-TC-036, DF-TC-037, DF-TC-065, DF-TC-071, DF-TC-072; DF-TC-001, DF-TC-002, DF-TC-004, DF-TC-003, DF-TC-007, DF-TC-005, DF-TC-006, DF-TC-012, DF-TC-011, DF-TC-013, DF-TC-016, DF-TC-066, DF-TC-008, DF-TC-009, DF-TC-010, DF-TC-017, DF-TC-015, DF-TC-059, DF-TC-071, DF-TC-072; DF-TC-018, DF-TC-019, DF-TC-020, DF-TC-021, DF-TC-022, DF-TC-023, DF-TC-024, DF-TC-025, DF-TC-026, DF-TC-031, DF-TC-032, DF-TC-033, DF-TC-029, DF-TC-067, DF-TC-046, DF-TC-052, DF-TC-056, DF-TC-068, DF-TC-069, DF-TC-070; actualDB/TX/HTTPkhi prerequisite đủ |
| Manual verification | Current actor/scope, errorpaths, observedvsdurablestate; no collateralAIchanges |
| Expected output | Three timestamps/coverage chuẩn,table/drawer không lộraw ngoài quyền; 12actions handlers,state400/409/503 giữ input, serverkeyrecovery; 2 nguồn →confirm→DRAFT→submit→review→feedback, NIFi thật; không mockruntime; Chạy critical P0 regression, quyền/retry/rollback/duplicates có diff evidence |
| Completion evidence | ExactsourceSHA/diff; sanitizedlogs; request/receipt/audit/DBdiff; testreports; UI/flowshotsnếu liên quan; actualtimesheet |
| Definition of Done | ACpassed với evidence;NOT_RUN/BLOCKEDgiữ đúng; no unauthorizedchanges; handoffupdated |
| Risk | Optimistic2htasks,resource/grants/runtimeunknown; sharedfilemergeconflict; không giả mtestcriteria |
| Fallback | Stopdependentworkifgatefails;continueindependentfixture/docs/tests; remainingtasks giữ scope, reforecast không đổi deadline |
| Exit criteria | ScheduledAC đủ proof hoặcghiPARTIAL/BLOCKEDvớilýdo; checkpoint mới |
| Điều kiện sang ngày tiếp | Tasknextday chỉ startkhideps đủ; calendaradvance không phải gatePASS; không paralleldeveloper giả |

### Day 10

| Field | Day contract |
|---|---|
| Mục tiêu | Benchmark/offline/resource evidence; Core/quality/NiFi demo rehearsal; Documents/evidence/index and defense Q&A; Offline backup/reset recovery rehearsal |
| Entry criteria | Previous scheduled dependencies có evidence; taskblocked không auto đánh DONE; không skipguard để bù giờ |
| Công việc/TaskID/priority/giờ | DF-G9-T002: Benchmark/offline/resource evidence (P0, 2 h); DF-G10-T001: Core/quality/NiFi demo rehearsal (P0, 2 h); DF-G10-T002: Documents/evidence/index and defense Q&A (P0, 2 h); DF-G10-T003: Offline backup/reset recovery rehearsal (P0, 2 h); DF-G9-T011: Contingency allocation 6 (RESERVE, 2 h) |
| Dependencies | DF-G9-T001, DF-G9-T002, DF-G10-T001, DF-G10-T002 |
| Source cần đọc trước | src/test/java/vn/utbridora/auth/T308ReportRuntimeIT.java; src/test/java/vn/utbridora/auth/operations/OperationLedgerIT.java; web-demo/playwright.config.ts |
| Files dự kiến CREATE | dataflow/backend/src/test/java/vn/utbridora/dataflow/DataflowContractIT.java; web-demo/tests/dataflow.ui.spec.ts; dataflow/backend/src/test/java/vn/utbridora/dataflow/DataflowRecoveryIT.java; dataflow/backend/src/test/java/vn/utbridora/dataflow/DataflowConcurrencyIT.java; dataflow/demo/synthetic-fixtures.json; dataflow/demo/demo-runbook.md |
| Files dự kiến MODIFY | Không sharedUTBsource; chỉ ownednewmodule |
| Existing reuse | QA: EXTEND_EXISTING; DEMO: NEW_REQUIRED; DEMO: NEW_REQUIRED; DEMO: NEW_REQUIRED; evidence[02] |
| Technical steps | DF-G9-T002: read referencedboundary→implementservice/adapter→validateAC→unit/contract→isolatedIT→saveevidence; DF-G10-T001: read referencedboundary→implementservice/adapter→validateAC→unit/contract→isolatedIT→saveevidence; DF-G10-T002: read referencedboundary→implementservice/adapter→validateAC→unit/contract→isolatedIT→saveevidence; DF-G10-T003: read referencedboundary→implementservice/adapter→validateAC→unit/contract→isolatedIT→saveevidence |
| API | DF-API-009, DF-API-010, DF-API-001, DF-API-002, DF-API-003, DF-API-004, DF-API-005 |
| Database | DF-DB-003, DF-DB-009, DF-DB-001, DF-DB-004, DF-DB-008, DF-DB-011, DF-DB-005, DF-DB-006, DF-DB-007, DF-DB-010; nativeUTBwriter/ledgerchỉG2/G6scope |
| NiFi | DF-PIPE-001, DF-PIPE-002;18coreinstances, không newP1flowvô điều kiện |
| UI | DF-UI-001, DF-UI-003, DF-UI-008; contracts sớm, actualbindingG7 |
| T ổn g giờ | 10 h; bao gồmtesting/debug/config/docs/reserve đã allocation |
| Unit tests | DF-G9-T002 ACnegative/positive typedvalidation; DF-G10-T001 ACnegative/positive typedvalidation; DF-G10-T002 ACnegative/positive typedvalidation; DF-G10-T003 ACnegative/positive typedvalidation |
| Integration tests | DF-TC-069, DF-TC-070, DF-TC-042, DF-TC-073; DF-TC-069, DF-TC-070, DF-TC-015, DF-TC-059, DF-TC-071, DF-TC-072; DF-TC-046, DF-TC-052, DF-TC-056, DF-TC-068; DF-TC-018, DF-TC-019, DF-TC-020, DF-TC-021, DF-TC-022, DF-TC-023, DF-TC-024, DF-TC-025, DF-TC-026, DF-TC-031, DF-TC-032, DF-TC-033, DF-TC-029, DF-TC-067, DF-TC-069, DF-TC-070; actualDB/TX/HTTPkhi prerequisite đủ |
| Manual verification | Current actor/scope, errorpaths, observedvsdurablestate; no collateralAIchanges |
| Expected output | 5×200 đúng60HTTPinitial/55durablereceipts, resource measurements, offlinecore; Demo5/10/15phút, nêu đúng completed vsplanned, offlinefallback; Ảnh/log/DBdiffsanitized,20Q&A; không chữ ký /approval giả; Chỉprojectownednamespace; restore không đụngAI; timeboxedhandoff |
| Completion evidence | ExactsourceSHA/diff; sanitizedlogs; request/receipt/audit/DBdiff; testreports; UI/flowshotsnếu liên quan; actualtimesheet |
| Definition of Done | ACpassed với evidence;NOT_RUN/BLOCKEDgiữ đúng; no unauthorizedchanges; handoffupdated |
| Risk | Optimistic2htasks,resource/grants/runtimeunknown; sharedfilemergeconflict; không giả mtestcriteria |
| Fallback | Stopdependentworkifgatefails;continueindependentfixture/docs/tests; remainingtasks giữ scope, reforecast không đổi deadline |
| Exit criteria | Demo/evidenceavailable; report remaining23hP0+41hP1 và gateexecution thật; không fakefinalacceptance |
| Điều kiện sang ngày tiếp | Tasknextday chỉ startkhideps đủ; calendaradvance không phải gatePASS; không paralleldeveloper giả |

## Remaining và capacity reconciliation

| Bucket | Hours | Status / cut line |
|---|---|---|
| Scheduled P0 | 88 | Coretarget +embeddedQA;44 tasks |
| Scheduled reserve | 12 | 6allocations×2 h; chưa tiêuthụ |
| Remaining P0 | 23 | 12tasksnegative/hardening/finalsignoff; không cut |
| Remaining P1 | 41 | 20 tasks; conditionalaftergates, notOUT_OF_SCOPE |
| EAC | 164 | PointLOWconfidence; actualUNKNOWN; không commitdeadline |

Criticalpath/fulldependencyDAGchu ẩn tại 09. KhôngchoDay08/09P1 thaymandatorycore không evidence. Nếu tiếnđộchậm, cutline là **dừng pullforwardP1 và báo P0 cònthiếu**, không xóaP0hayP1k hỏi scope. QAphânbổtrongmọitask và G9/G10, không để hết ngày cuối.

## Reserve là ngân sách xuyên phase

DF-G9-T006–011 là sáu dòng reserve được quản lý trong bucket QA của G9, không phải runtime tasks có prerequisite Gate C/G7. Chúng chỉ được tiêu thụ cho incident/debug của phase đang được phép, sau Gate 0 và theo quyền của phase đó. Allocation ở Day 03/05/07/08/09/10 không kích hoạt G9 sớm, không thay task bị chậm thành DONE và không tự cấp quyền chạy tests/runtime. Nếu chưa dùng thì ghi UNCONSUMED_RESERVE; không tính thành feature output hoặc tự chuyển thành P1 cam kết.
