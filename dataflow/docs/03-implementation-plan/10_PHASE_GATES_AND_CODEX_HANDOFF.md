# Phase gates and Codex implementation handoff

| Thuộc tính | Giá trị |
|---|---|
| Document ID | C-DOC-11 |
| Version / date | G0.4C v1.0 / 23/12/2026 |
| Status | PLANNING_BASELINE; application implementation NOT_STARTED; runtime NOT_RUN |
| Baseline | G0.4B-R2 v1.2, 19 nguồn đã đối chiếu SHA-256; branch feature/utb-dataflow, HEAD e5b2cc25ab62a050882fee15291412c9a5ab6f0f |
| Related | [Điều hướng ](README.md), [Backlog chuẩn ](09_IMPLEMENTATION_BACKLOG_AND_DEPENDENCIES.md), [Audit](13_G04C_PLANNING_AUDIT_RESULT.md) |

## Gate registry

PASS/FAIL/PARTIAL/INCONCLUSIVE/BLOCKED/NOT_RUN phản ánh evidence execution. Readiness là prerequisite có thể bắt đầu, không kết quả chạy. Workspace documentation safety đã kiểm; các runtime gates chưa chạy.

| Gate | Purpose | Entry/minimal prerequisite | Required completion evidence | Current execution |
|---|---|---|---|---|
| 0 | Workspace safety | Freshcwd/root/branch/HEAD; readtargethashes;resourceownership/currentcollisioncheck before runtime | Worktree/file fingerprints + authorizedresourceinventory | PARTIAL — docsafety checked; runtimeisolation NOT_RUN |
| A | NiFi feasibility | OwnedNiFi/JRE/NAR+minimal009/010MySQL/auth+2fixtures | EL/propertyconfig,4097ACK/metadata/EMPTY20/21/200/201,retry/lostACK/equalmtime/restart/cacheproof/resource | NOT_RUN |
| B | UTBridora integration | Authenticatedsession/scope/servicegateway;nativewriter/ledger+unique/fence+DFcommandstore | 2concurrentrequests/lostACK/tabclose/manualedit/revoke/TTL/replayCOMPLETE, no duplicateDRAFT | NOT_RUN |
| C | Core end-to-end | Gate A và B đạt đầy đủ, core backend/UI sẵn sàng | Two sources→NiFi→quality→confirm→CREATE/UPDATE→native submit/review/revision→feedback/recovery | NOT_RUN |
| D-GH | GitHub P1 readiness | CoremilestoneC;allowlistrepo/identity/grants, pagecachecontracts | Allpages/fullweek/revoke/ratelimit/fallback, live labels | NOT_RUN |
| D-JC | Jira CSV P1 readiness | CoremilestoneC;export/header/status/identityschema | Multiline/Unicode/duplicate/reopened/unknownassignee fixtures | NOT_RUN |
| D-XL | XLSX P1 readiness | CoremilestoneC;binaryv2schema/POI/limits approved | Malformedarchive/date/formula/leadingzero/locators/nativepreservation | NOT_RUN |
| D-DX | DOCX P1 readiness | REPORT_READY/currentgrants;downloadcontract/template | Noexcludeddata/downloadIDOR/audit/WordLibreOffice rendering | NOT_RUN |
| E | Final acceptance | DF-G10-T004 có bằng chứng từ đủ 55 task P0 trước đó và 82 ca P0 bắt buộc. Đối chiếu bằng chứng P1 đã triển khai | Data integrity/security/UX/recovery/perf/resources/offline/demo/docs; no mandatoryNOTRUN toclaimPASS | NOT_RUN |

Luồng thật tại DF-G7-T003 cung cấp bằng chứng demo sớm. Gate A đầy đủ cần cả DF-G3-T009 và DF-G3-T010. Chỉ chốt Gate C khi Gate A/B và luồng chạy thật đáp ứng tiêu chí. Gate E cần cả DF-G2-T007 và DF-G2-T008 qua DF-G9-T003, cùng kết quả đủ 82 ca P0. Ca chưa thực thi giữ NOT_RUN.

## Phase roadmap G1–G10

| Phase | Objective/subphases | Entry | Scope | Out of scope | Exit |
|---|---|---|---|---|---|
| G1 Foundation and Runtime Isolation | G1A source/config/contract skeleton; G1B owned prerequisite probe | Gate 0 fresh + independent review/user G1 authorization | Typed bootstrap, resource ownership, early page states and synthetic producer | Không businessreportwrites/P1/production | G1 config/isolation/source-safety checklist |
| G2 Authentication, Database and Integration Gates | G2A service/current scope; G2B DB and ledger probe | G1 bootstrap + synthetic identity prerequisites | DFV1–V3 schemas, currentauthority, scoped ledger-read/fence feasibility | Không bypass CSRF/owner hoặc migration sharedAI | GateB prerequisites, full proof after G6 |
| G3 Apache NiFi Core Pipelines | G3A raw/manifest/TX; G3B NiFi routing/reliability | G2 schema/auth + immutable raw storage | 18instances/2PG/F01–F04; actualminimalbackend | KhôngdirectDB/nativewriter hoặc unapprovedP1flow | GateA full requires deferred hardening evidence too |
| G4 Data Quality and Reconciliation | G4A validation/identity/dedup; G4B coverage/conflicts | DF-G3-T004 committed chunk model | Golden counts/exactlinks/conflict flags/transport projection | Không fuzzytitle productivity scoring | Quality dataset+privacy proof |
| G5 Evidence Decisions and Report Snapshot | G5A PREVIEW; G5B CONFIRM/CAS | Quality/currentversion vector | Selected-only immutable snapshot, deterministic projection | Khôngautosubmit/AI generation | Snapshot integrity/stale/concurrency proof |
| G6 UTBridora Two-Way API Integration | G6A CREATE/UPDATE; G6B recovery/feedback | Confirmed snapshot + scoped writer/ledger prerequisites | Durablecommand/nativewriter/revision-aware observations | KhôngduplicateMentorreview/newreportdomain | GateB full;lostACK/close tab/currentauth |
| G7 Desktop UI/UX and Core E2E | G7A bind three areas; G7B accessibility/browser | G6services + G1contractshell | 12handlers, scope, states,preservedinput/nativejourney | Khôngnewfrontendapp/mobile/no-opbuttons | Gate C actualNiFi+APIs+browser |
| G8 Practical Integration Expansion B | G8A GitHub; G8B JiraCSV; G8C XLSX; G8D DOCX | CoreC + perfeaturetechnicalcontract/grants/fixtures | FourapprovedP1; noP0regression | KhôngJiraREST/XLSXexport/AI/VPS | Gate D independently perfeature |
| G9 System Testing and Hardening | G9A coresecurity/recovery; G9B benchmark/resource/regression | Coreverticalslice; P1tests onlywhenimplemented | Mandatory44evidence, concurrency, restart,offline/performance | Không fakePASS hoặc lowercriteria | Gate E evidence candidate; allmandatoryclosure required |
| G10 Demo, Documentation and Final Defense | G10A scripts/evidence; G10B rehearsal/signoff | Priorrealresults; failuresdisclosed | 5/10/15min, offlinefallback,20Q&A, accuratedocs | Khôngfixtureaslive/forgedMentorsignature | Finalacceptance/user signoff separate |

## Implementation prompt contract cho từng phase

Mọi phase tương lai chỉ được là m việc trongDataFlowworktree, giữ AIuntouched, khôngGitmutation/deployngầm. Các quyền dưới là đềxuất chứ không đã thựcthi. Nếu cầnDocker/DB/NiFi/build/tests, implementationprompt phải cấp quyền rõ choownednamespace và syntheticdata; G0.4C không thừahưởng quyền đó.

### G1 — Prompt/handoff boundaries

- Required documents:00baseline,01corrections,09canonicaltasks, 04backendplan; không đọc lại toànDiscovery.
- Source survey scope: chỉ existing files của group ENV, BOOT, GW, UI, NI, DEMO trong[02](02_SOURCE_REUSE_AND_CHANGE_IMPACT.md), freshhash trước patch; không AIworktree.
- File whitelist định hướng: dataflow/backend/pom.xml; dataflow/runtime/compose.dataflow.yaml; dataflow/runtime/isolation-plan.md; dataflow/backend/src/main/java/vn/utbridora/dataflow/DataflowApplication.java; src/main/java/vn/utbridora/auth/dataflow/DataflowGatewayController.java; src/main/java/vn/utbridora/auth/dataflow/DataflowGatewayFacade.java; src/main/java/vn/utbridora/auth/dataflow/DataflowClient.java; src/main/java/vn/utbridora/auth/dataflow/ScopedLedgerReadAdapter.java; src/main/java/vn/utbridora/auth/dataflow/DataflowScopeAdapter.java; web-demo/src/modules/dataflow/DataflowPage.tsx; web-demo/src/modules/dataflow/dataflowApi.ts; web-demo/src/modules/dataflow/dataflow.css; web-demo/src/modules/dataflow/WeeklyOverview.tsx; web-demo/src/modules/dataflow/EvidenceTable.tsx; web-demo/src/modules/dataflow/EvidenceDrawer.tsx; web-demo/src/modules/dataflow/DecisionEditor.tsx; web-demo/src/modules/dataflow/ReportPreview.tsx; web-demo/src/modules/dataflow/HandoffPanel.tsx; web-demo/src/modules/dataflow/FeedbackHistory.tsx; dataflow/nifi/core-flow.json; dataflow/demo/synthetic-fixtures.json; dataflow/demo/demo-runbook.md. Sharedfile exception phải có justification, currenthash và regression; không sửa unrelatedsource.
- Tasks/sequence: DF-G1-T001 → DF-G1-T002 → DF-G1-T003 → DF-G1-T004 → DF-G1-T005 → DF-G1-T006; dependencies chi tiết09. Phase không bắt buộc trùng day; Remainingtask không tự được đánh DONE.
- Expected artifacts/tests: Typed bootstrap, resource ownership, early page states and synthetic producer; tests/unit-contract/MySQLIT/browser/NiFi theo task AC; save sanitizedlogs/DBdiff/receipts/sourceSHA. Performancechecks theoNFR001/009nếu liên quan;securitywrongactor/revoke/currentgrants bắt buộc ởdata/writerboundary.
- Allowed after future explicit authorization: tạo/sửa đúng ownedfiles, build/tests/runtimeprobe đúng phase; không tác độngsharedAIservices/volumes. Forbidden:Gitmutations, secretprintin g,prod/VPS, externalbusinesscalls ngoài grant.
- Exit gate: G1 config/isolation/source-safety checklist. Không PASSkhidepsNOTRUN, fixturethayrealruntime hoặcthiếu mandatoryproof.
- Failure handling/handoff: giữ state/raw/receipts/correlation;reportPARTIAL/BLOCKED +actual/remaining; continueindependenttasks, khôngreset/restoreuserchanges hoặc giả mscope.

### G2 — Prompt/handoff boundaries

- Required documents:00baseline,01corrections,09canonicaltasks, 04backendplan; không đọc lại toànDiscovery.
- Source survey scope: chỉ existing files của group GW, DB, QA trong[02](02_SOURCE_REUSE_AND_CHANGE_IMPACT.md), freshhash trước patch; không AIworktree.
- File whitelist định hướng: src/main/java/vn/utbridora/auth/dataflow/DataflowGatewayController.java; src/main/java/vn/utbridora/auth/dataflow/DataflowGatewayFacade.java; src/main/java/vn/utbridora/auth/dataflow/DataflowClient.java; src/main/java/vn/utbridora/auth/dataflow/ScopedLedgerReadAdapter.java; src/main/java/vn/utbridora/auth/dataflow/DataflowScopeAdapter.java; dataflow/backend/src/main/resources/db/migration/V1__connections_and_runs.sql; dataflow/backend/src/main/resources/db/migration/V2__evidence_and_snapshots.sql; dataflow/backend/src/main/resources/db/migration/V3__receipts_audit_sync.sql; dataflow/backend/src/main/java/vn/utbridora/dataflow/persistence/ConnectionRepository.java; dataflow/backend/src/main/java/vn/utbridora/dataflow/persistence/RunRepository.java; dataflow/backend/src/main/java/vn/utbridora/dataflow/persistence/ReceiptRepository.java; dataflow/backend/src/main/java/vn/utbridora/dataflow/persistence/SnapshotRepository.java; dataflow/backend/src/main/java/vn/utbridora/dataflow/persistence/SyncRepository.java; dataflow/backend/src/test/java/vn/utbridora/dataflow/DataflowContractIT.java; web-demo/tests/dataflow.ui.spec.ts; dataflow/backend/src/test/java/vn/utbridora/dataflow/DataflowRecoveryIT.java; dataflow/backend/src/test/java/vn/utbridora/dataflow/DataflowConcurrencyIT.java. Sharedfile exception phải có justification, currenthash và regression; không sửa unrelatedsource.
- Tasks/sequence: DF-G2-T001 → DF-G2-T002 → DF-G2-T003 → DF-G2-T004 → DF-G2-T005 → DF-G2-T006 → DF-G2-T007 → DF-G2-T008; dependencies chi tiết09. Phase không bắt buộc trùng day; Remainingtask không tự được đánh DONE.
- Expected artifacts/tests: DFV1–V3 schemas, currentauthority, scoped ledger-read/fence feasibility; tests/unit-contract/MySQLIT/browser/NiFi theo task AC; save sanitizedlogs/DBdiff/receipts/sourceSHA. Performancechecks theoNFR001/009nếu liên quan;securitywrongactor/revoke/currentgrants bắt buộc ởdata/writerboundary.
- Allowed after future explicit authorization: tạo/sửa đúng ownedfiles, build/tests/runtimeprobe đúng phase; không tác độngsharedAIservices/volumes. Forbidden:Gitmutations, secretprintin g,prod/VPS, externalbusinesscalls ngoài grant.
- Exit gate: GateB prerequisites, full proof after G6. Không PASSkhidepsNOTRUN, fixturethayrealruntime hoặcthiếu mandatoryproof.
- Failure handling/handoff: giữ state/raw/receipts/correlation;reportPARTIAL/BLOCKED +actual/remaining; continueindependenttasks, khôngreset/restoreuserchanges hoặc giả mscope.

### G3 — Prompt/handoff boundaries

- Required documents:00baseline,01corrections,09canonicaltasks, 05NiFiplan; không đọc lại toànDiscovery.
- Source survey scope: chỉ existing files của group ING, NI trong[02](02_SOURCE_REUSE_AND_CHANGE_IMPACT.md), freshhash trước patch; không AIworktree.
- File whitelist định hướng: dataflow/backend/src/main/java/vn/utbridora/dataflow/ingestion/RawPreparationService.java; dataflow/backend/src/main/java/vn/utbridora/dataflow/ingestion/IngestChunkService.java; dataflow/backend/src/main/java/vn/utbridora/dataflow/ingestion/RawPreparationController.java; dataflow/backend/src/main/java/vn/utbridora/dataflow/ingestion/ManifestValidator.java; dataflow/backend/src/main/java/vn/utbridora/dataflow/ingestion/ImmutableRawStore.java; dataflow/nifi/core-flow.json. Sharedfile exception phải có justification, currenthash và regression; không sửa unrelatedsource.
- Tasks/sequence: DF-G3-T001 → DF-G3-T002 → DF-G3-T003 → DF-G3-T004 → DF-G3-T005 → DF-G3-T006 → DF-G3-T007 → DF-G3-T008 → DF-G3-T009 → DF-G3-T010; dependencies chi tiết09. Phase không bắt buộc trùng day; Remainingtask không tự được đánh DONE.
- Expected artifacts/tests: 18instances/2PG/F01–F04; actualminimalbackend; tests/unit-contract/MySQLIT/browser/NiFi theo task AC; save sanitizedlogs/DBdiff/receipts/sourceSHA. Performancechecks theoNFR001/009nếu liên quan;securitywrongactor/revoke/currentgrants bắt buộc ởdata/writerboundary.
- Allowed after future explicit authorization: tạo/sửa đúng ownedfiles, build/tests/runtimeprobe đúng phase; không tác độngsharedAIservices/volumes. Forbidden:Gitmutations, secretprintin g,prod/VPS, externalbusinesscalls ngoài grant.
- Exit gate: GateA full requires deferred hardening evidence too. Không PASSkhidepsNOTRUN, fixturethayrealruntime hoặcthiếu mandatoryproof.
- Failure handling/handoff: giữ state/raw/receipts/correlation;reportPARTIAL/BLOCKED +actual/remaining; continueindependenttasks, khôngreset/restoreuserchanges hoặc giả mscope.

### G4 — Prompt/handoff boundaries

- Required documents:00baseline,01corrections,09canonicaltasks, 04backendplan; không đọc lại toànDiscovery.
- Source survey scope: chỉ existing files của group QU, QA trong[02](02_SOURCE_REUSE_AND_CHANGE_IMPACT.md), freshhash trước patch; không AIworktree.
- File whitelist định hướng: dataflow/backend/src/main/java/vn/utbridora/dataflow/quality/QualityService.java; dataflow/backend/src/main/java/vn/utbridora/dataflow/quality/ReconciliationService.java; dataflow/backend/src/main/java/vn/utbridora/dataflow/quality/IdentityResolver.java; dataflow/backend/src/main/java/vn/utbridora/dataflow/quality/DeduplicationService.java; dataflow/backend/src/test/java/vn/utbridora/dataflow/DataflowContractIT.java; web-demo/tests/dataflow.ui.spec.ts; dataflow/backend/src/test/java/vn/utbridora/dataflow/DataflowRecoveryIT.java; dataflow/backend/src/test/java/vn/utbridora/dataflow/DataflowConcurrencyIT.java. Sharedfile exception phải có justification, currenthash và regression; không sửa unrelatedsource.
- Tasks/sequence: DF-G4-T001 → DF-G4-T002 → DF-G4-T003 → DF-G4-T004 → DF-G4-T005 → DF-G4-T006; dependencies chi tiết09. Phase không bắt buộc trùng day; Remainingtask không tự được đánh DONE.
- Expected artifacts/tests: Golden counts/exactlinks/conflict flags/transport projection; tests/unit-contract/MySQLIT/browser/NiFi theo task AC; save sanitizedlogs/DBdiff/receipts/sourceSHA. Performancechecks theoNFR001/009nếu liên quan;securitywrongactor/revoke/currentgrants bắt buộc ởdata/writerboundary.
- Allowed after future explicit authorization: tạo/sửa đúng ownedfiles, build/tests/runtimeprobe đúng phase; không tác độngsharedAIservices/volumes. Forbidden:Gitmutations, secretprintin g,prod/VPS, externalbusinesscalls ngoài grant.
- Exit gate: Quality dataset+privacy proof. Không PASSkhidepsNOTRUN, fixturethayrealruntime hoặcthiếu mandatoryproof.
- Failure handling/handoff: giữ state/raw/receipts/correlation;reportPARTIAL/BLOCKED +actual/remaining; continueindependenttasks, khôngreset/restoreuserchanges hoặc giả mscope.

### G5 — Prompt/handoff boundaries

- Required documents:00baseline,01corrections,09canonicaltasks, 04backendplan; không đọc lại toànDiscovery.
- Source survey scope: chỉ existing files của group SN, QA trong[02](02_SOURCE_REUSE_AND_CHANGE_IMPACT.md), freshhash trước patch; không AIworktree.
- File whitelist định hướng: dataflow/backend/src/main/java/vn/utbridora/dataflow/snapshot/ConfirmationService.java; dataflow/backend/src/main/java/vn/utbridora/dataflow/snapshot/ProjectionRenderer.java; dataflow/backend/src/main/java/vn/utbridora/dataflow/snapshot/SnapshotService.java; dataflow/backend/src/test/java/vn/utbridora/dataflow/DataflowContractIT.java; web-demo/tests/dataflow.ui.spec.ts; dataflow/backend/src/test/java/vn/utbridora/dataflow/DataflowRecoveryIT.java; dataflow/backend/src/test/java/vn/utbridora/dataflow/DataflowConcurrencyIT.java. Sharedfile exception phải có justification, currenthash và regression; không sửa unrelatedsource.
- Tasks/sequence: DF-G5-T001 → DF-G5-T002 → DF-G5-T003 → DF-G5-T004 → DF-G5-T005; dependencies chi tiết09. Phase không bắt buộc trùng day; Remainingtask không tự được đánh DONE.
- Expected artifacts/tests: Selected-only immutable snapshot, deterministic projection; tests/unit-contract/MySQLIT/browser/NiFi theo task AC; save sanitizedlogs/DBdiff/receipts/sourceSHA. Performancechecks theoNFR001/009nếu liên quan;securitywrongactor/revoke/currentgrants bắt buộc ởdata/writerboundary.
- Allowed after future explicit authorization: tạo/sửa đúng ownedfiles, build/tests/runtimeprobe đúng phase; không tác độngsharedAIservices/volumes. Forbidden:Gitmutations, secretprintin g,prod/VPS, externalbusinesscalls ngoài grant.
- Exit gate: Snapshot integrity/stale/concurrency proof. Không PASSkhidepsNOTRUN, fixturethayrealruntime hoặcthiếu mandatoryproof.
- Failure handling/handoff: giữ state/raw/receipts/correlation;reportPARTIAL/BLOCKED +actual/remaining; continueindependenttasks, khôngreset/restoreuserchanges hoặc giả mscope.

### G6 — Prompt/handoff boundaries

- Required documents:00baseline,01corrections,09canonicaltasks, 04backendplan; không đọc lại toànDiscovery.
- Source survey scope: chỉ existing files của group SY, QA trong[02](02_SOURCE_REUSE_AND_CHANGE_IMPACT.md), freshhash trước patch; không AIworktree.
- File whitelist định hướng: src/main/java/vn/utbridora/auth/dataflow/ReportHandoffFacade.java; src/main/java/vn/utbridora/auth/dataflow/ReportObservationMapper.java; dataflow/backend/src/test/java/vn/utbridora/dataflow/DataflowContractIT.java; web-demo/tests/dataflow.ui.spec.ts; dataflow/backend/src/test/java/vn/utbridora/dataflow/DataflowRecoveryIT.java; dataflow/backend/src/test/java/vn/utbridora/dataflow/DataflowConcurrencyIT.java. Sharedfile exception phải có justification, currenthash và regression; không sửa unrelatedsource.
- Tasks/sequence: DF-G6-T001 → DF-G6-T002 → DF-G6-T003 → DF-G6-T004 → DF-G6-T005 → DF-G6-T006 → DF-G6-T007; dependencies chi tiết09. Phase không bắt buộc trùng day; Remainingtask không tự được đánh DONE.
- Expected artifacts/tests: Durablecommand/nativewriter/revision-aware observations; tests/unit-contract/MySQLIT/browser/NiFi theo task AC; save sanitizedlogs/DBdiff/receipts/sourceSHA. Performancechecks theoNFR001/009nếu liên quan;securitywrongactor/revoke/currentgrants bắt buộc ởdata/writerboundary.
- Allowed after future explicit authorization: tạo/sửa đúng ownedfiles, build/tests/runtimeprobe đúng phase; không tác độngsharedAIservices/volumes. Forbidden:Gitmutations, secretprintin g,prod/VPS, externalbusinesscalls ngoài grant.
- Exit gate: GateB full;lostACK/close tab/currentauth. Không PASSkhidepsNOTRUN, fixturethayrealruntime hoặcthiếu mandatoryproof.
- Failure handling/handoff: giữ state/raw/receipts/correlation;reportPARTIAL/BLOCKED +actual/remaining; continueindependenttasks, khôngreset/restoreuserchanges hoặc giả mscope.

### G7 — Prompt/handoff boundaries

- Required documents:00baseline,01corrections,09canonicaltasks, 06UIplan; không đọc lại toànDiscovery.
- Source survey scope: chỉ existing files của group UI, QA trong[02](02_SOURCE_REUSE_AND_CHANGE_IMPACT.md), freshhash trước patch; không AIworktree.
- File whitelist định hướng: web-demo/src/modules/dataflow/DataflowPage.tsx; web-demo/src/modules/dataflow/dataflowApi.ts; web-demo/src/modules/dataflow/dataflow.css; web-demo/src/modules/dataflow/WeeklyOverview.tsx; web-demo/src/modules/dataflow/EvidenceTable.tsx; web-demo/src/modules/dataflow/EvidenceDrawer.tsx; web-demo/src/modules/dataflow/DecisionEditor.tsx; web-demo/src/modules/dataflow/ReportPreview.tsx; web-demo/src/modules/dataflow/HandoffPanel.tsx; web-demo/src/modules/dataflow/FeedbackHistory.tsx; dataflow/backend/src/test/java/vn/utbridora/dataflow/DataflowContractIT.java; web-demo/tests/dataflow.ui.spec.ts; dataflow/backend/src/test/java/vn/utbridora/dataflow/DataflowRecoveryIT.java; dataflow/backend/src/test/java/vn/utbridora/dataflow/DataflowConcurrencyIT.java. Sharedfile exception phải có justification, currenthash và regression; không sửa unrelatedsource.
- Tasks/sequence: DF-G7-T001 → DF-G7-T002 → DF-G7-T003 → DF-G7-T004 → DF-G7-T005; dependencies chi tiết09. Phase không bắt buộc trùng day; Remainingtask không tự được đánh DONE.
- Expected artifacts/tests: 12handlers, scope, states,preservedinput/nativejourney; tests/unit-contract/MySQLIT/browser/NiFi theo task AC; save sanitizedlogs/DBdiff/receipts/sourceSHA. Performancechecks theoNFR001/009nếu liên quan;securitywrongactor/revoke/currentgrants bắt buộc ởdata/writerboundary.
- Allowed after future explicit authorization: tạo/sửa đúng ownedfiles, build/tests/runtimeprobe đúng phase; không tác độngsharedAIservices/volumes. Forbidden:Gitmutations, secretprintin g,prod/VPS, externalbusinesscalls ngoài grant.
- Exit gate: Gate C actualNiFi+APIs+browser. Không PASSkhidepsNOTRUN, fixturethayrealruntime hoặcthiếu mandatoryproof.
- Failure handling/handoff: giữ state/raw/receipts/correlation;reportPARTIAL/BLOCKED +actual/remaining; continueindependenttasks, khôngreset/restoreuserchanges hoặc giả mscope.

### G8 — Prompt/handoff boundaries

- Required documents:00baseline,01corrections,09canonicaltasks, 07P1plan; không đọc lại toànDiscovery.
- Source survey scope: chỉ existing files của group GH, JC, XL, DX, QA trong[02](02_SOURCE_REUSE_AND_CHANGE_IMPACT.md), freshhash trước patch; không AIworktree.
- File whitelist định hướng: dataflow/nifi/github-flow.json; dataflow/backend/src/main/java/vn/utbridora/dataflow/connector/github/GithubWeekMaterializer.java; dataflow/backend/src/main/java/vn/utbridora/dataflow/connector/github/GithubPageValidator.java; dataflow/backend/src/main/java/vn/utbridora/dataflow/connector/jiracsv/JiraCsvAdapter.java; dataflow/backend/src/main/java/vn/utbridora/dataflow/connector/xlsx/XlsxJournalAdapter.java; dataflow/backend/src/main/java/vn/utbridora/dataflow/export/DocxExportService.java; src/main/java/vn/utbridora/auth/dataflow/DocxDownloadController.java; dataflow/backend/src/test/java/vn/utbridora/dataflow/DataflowContractIT.java; web-demo/tests/dataflow.ui.spec.ts; dataflow/backend/src/test/java/vn/utbridora/dataflow/DataflowRecoveryIT.java; dataflow/backend/src/test/java/vn/utbridora/dataflow/DataflowConcurrencyIT.java. Sharedfile exception phải có justification, currenthash và regression; không sửa unrelatedsource.
- Tasks/sequence: bốn nhánh DF-G8-T001–006, DF-G8-T007–009, DF-G8-T010–014 và DF-G8-T015–018 có đầu vào chung và nghiệm thu riêng. T019 hồi quy sau cả bốn nhánh, T020 chốt sau T019. Xem [registry](09_IMPLEMENTATION_BACKLOG_AND_DEPENDENCIES.md).
- Expected artifacts/tests: FourapprovedP1; noP0regression; tests/unit-contract/MySQLIT/browser/NiFi theo task AC; save sanitizedlogs/DBdiff/receipts/sourceSHA. Performancechecks theoNFR001/009nếu liên quan;securitywrongactor/revoke/currentgrants bắt buộc ởdata/writerboundary.
- Allowed after future explicit authorization: tạo/sửa đúng ownedfiles, build/tests/runtimeprobe đúng phase; không tác độngsharedAIservices/volumes. Forbidden:Gitmutations, secretprintin g,prod/VPS, externalbusinesscalls ngoài grant.
- Exit gate: Gate D independently perfeature. Không PASSkhidepsNOTRUN, fixturethayrealruntime hoặcthiếu mandatoryproof.
- Failure handling/handoff: giữ state/raw/receipts/correlation;reportPARTIAL/BLOCKED +actual/remaining; continueindependenttasks, khôngreset/restoreuserchanges hoặc giả mscope.

### G9 — Prompt/handoff boundaries

- Required documents:00baseline,01corrections,09canonicaltasks, 11testplan +12demo; không đọc lại toànDiscovery.
- Source survey scope: chỉ existing files của group QA trong[02](02_SOURCE_REUSE_AND_CHANGE_IMPACT.md), freshhash trước patch; không AIworktree.
- File whitelist định hướng: dataflow/backend/src/test/java/vn/utbridora/dataflow/DataflowContractIT.java; web-demo/tests/dataflow.ui.spec.ts; dataflow/backend/src/test/java/vn/utbridora/dataflow/DataflowRecoveryIT.java; dataflow/backend/src/test/java/vn/utbridora/dataflow/DataflowConcurrencyIT.java. Sharedfile exception phải có justification, currenthash và regression; không sửa unrelatedsource.
- Tasks/sequence: DF-G9-T001 → DF-G9-T002 → DF-G9-T003 → DF-G9-T004 → DF-G9-T005; dependencies chi tiết09. Phase không bắt buộc trùng day; Remainingtask không tự được đánh DONE.
- Expected artifacts/tests: Mandatory44evidence, concurrency, restart,offline/performance; tests/unit-contract/MySQLIT/browser/NiFi theo task AC; save sanitizedlogs/DBdiff/receipts/sourceSHA. Performancechecks theoNFR001/009nếu liên quan;securitywrongactor/revoke/currentgrants bắt buộc ởdata/writerboundary.
- Allowed after future explicit authorization: tạo/sửa đúng ownedfiles, build/tests/runtimeprobe đúng phase; không tác độngsharedAIservices/volumes. Forbidden:Gitmutations, secretprintin g,prod/VPS, externalbusinesscalls ngoài grant.
- Exit gate: Gate E evidence candidate; allmandatoryclosure required. Không PASSkhidepsNOTRUN, fixturethayrealruntime hoặcthiếu mandatoryproof.
- Failure handling/handoff: giữ state/raw/receipts/correlation;reportPARTIAL/BLOCKED +actual/remaining; continueindependenttasks, khôngreset/restoreuserchanges hoặc giả mscope.

### G10 — Prompt/handoff boundaries

- Required documents:00baseline,01corrections,09canonicaltasks, 11testplan +12demo; không đọc lại toànDiscovery.
- Source survey scope: chỉ existing files của group DEMO, QA trong[02](02_SOURCE_REUSE_AND_CHANGE_IMPACT.md), freshhash trước patch; không AIworktree.
- File whitelist định hướng: dataflow/demo/synthetic-fixtures.json; dataflow/demo/demo-runbook.md; dataflow/backend/src/test/java/vn/utbridora/dataflow/DataflowContractIT.java; web-demo/tests/dataflow.ui.spec.ts; dataflow/backend/src/test/java/vn/utbridora/dataflow/DataflowRecoveryIT.java; dataflow/backend/src/test/java/vn/utbridora/dataflow/DataflowConcurrencyIT.java. Sharedfile exception phải có justification, currenthash và regression; không sửa unrelatedsource.
- Tasks/sequence: DF-G10-T001 → DF-G10-T002 → DF-G10-T003 → DF-G10-T004; dependencies chi tiết09. Phase không bắt buộc trùng day; Remainingtask không tự được đánh DONE.
- Expected artifacts/tests: 5/10/15min, offlinefallback,20Q&A, accuratedocs; tests/unit-contract/MySQLIT/browser/NiFi theo task AC; save sanitizedlogs/DBdiff/receipts/sourceSHA. Performancechecks theoNFR001/009nếu liên quan;securitywrongactor/revoke/currentgrants bắt buộc ởdata/writerboundary.
- Allowed after future explicit authorization: tạo/sửa đúng ownedfiles, build/tests/runtimeprobe đúng phase; không tác độngsharedAIservices/volumes. Forbidden:Gitmutations, secretprintin g,prod/VPS, externalbusinesscalls ngoài grant.
- Exit gate: Finalacceptance/user signoff separate. Không PASSkhidepsNOTRUN, fixturethayrealruntime hoặcthiếu mandatoryproof.
- Failure handling/handoff: giữ state/raw/receipts/correlation;reportPARTIAL/BLOCKED +actual/remaining; continueindependenttasks, khôngreset/restoreuserchanges hoặc giả mscope.


## G1 cụ thể — chưa thựcthi

G1A bắt đầu DF-G1-T001: freshworktree/hash và project resource inventory được cấp quyền, đối chiếuports/paths/names mà không dừng AI. Sau đó DF-G1-T002 độc lậpDFpom/bootstrap và typedconfig,DF-G1-T003DTOscopefixtures,DF-G1-T004UIcontractshell. G1B DF-G1-T005NiFiprerequisiteprobe/JRE/NAR/cache feasibility;DF-G1-T006immutableproducerfixtures. G1 chưa được tự CREATE/reportbusinesswrites.

Nguồn cần đọc:rootpom, UTBridoraApplication,SecurityConfig/currentauthority,APIclient/App/routes, sourceevidence44filemanifest chỉ đọc file liên quan. Whitelistproposed từgroupsENV/BOOT/GW/UI/NI/DEMO; không rootpomchange,sourcedomain/DTO/AI/oldSQL. Quyềnthiếu chotươnglai:applicationfilewrites,build/testexecution,ownedlocalDocker/DB/NiFiprerequisiteprobes; không đồng nghĩaexternalAPIgrants/deploy.

AcceptanceG1:cleanownedbootstrap/failclosedconfig, earlypagecontractstates, confirmedresourceisolation, versionedfixtureproducer,GateA/Bprerequisiteplan và evidenceNOTRUN/PARTIALtrunghthực;AIwrite0/Gitmutation0/no sharedruntimeimpact. Không chuyểnG2 nếuthiếu dependency thực sự.

## Cross-session handoff template

~~~text
Phase/subphase:
Worktree/branch/HEAD/source fingerprints:
Approved scope and exact file whitelist:
Task IDs DONE / PARTIAL / BLOCKED / NOT_STARTED:
Actual effort / remaining estimate / reserve consumed:
Current gate execution and evidence paths:
Owned runtime resources and current versions:
Contracts/schema changes approved / proposed:
Synthetic datasets and expected counters:
Changed files and shared-file merge risks:
Receipts/commands needing read-only recovery:
Known failures and forbidden actions:
Next smallest task, prerequisites and acceptance:
AI writes / Git mutations / external calls bythis task:
~~~

 Không ghi secrets/rawproductiondata tronghandoff. Không coi đổi tài khoản/chat là quyền mở rộngscope hoặc bỏ qua current-source checks.
