# G7 — Transfer manifest

Ngày 01/01/2027. Source Git đã publish: `dbb2a25bc19566de1436e6234ac61e0c36734a6f`. Phân loại dưới đây là cách chuyển source, không phải yêu cầu sao chép mọi file local.

## Phạm vi và số lượng

- 45 file của commit G6/PRE01 đã có trên GitHub. Không còn application change chưa commit lúc bắt đầu PRE01.
- 98 đường dẫn trọng yếu dưới đây đã pin hash; đây là tập kiểm soát chọn lọc, không phải danh sách toàn repository.
- 107 helper được kiểm kê **tên file/metadata**: 33 ở BASE, 74 ở R1. Phạm vi chỉ top-level mjs/ps1 và Java dưới runtime-src, không tuyên bố kiểm kê hết mọi nested attempt/target.
- Mười Markdown HANDOVER đã được chủ dự án duyệt publish đúng phạm vi. Các file Docker/DEV/factory tương lai do Duy tạo chưa có số lượng triển khai thực tế; không tính chúng thành file đã bàn giao.

Clone **toàn bộ tree** source branch tại commit bàn giao; không chỉ chép45 file mới hoặc thư mục frontend. Danh sách đầy đủ từng path/blob có thể tái tạo chính xác bằng `git ls-tree -r --full-tree HANDOVER_COMMIT` trên máy nhận. HANDOVER_COMMIT là commit chứa đủ10 tài liệu được phát hiện theo [quick start](08_G7_DUY_QUICK_START.md), không phải placeholder cần hỏi lịch sử chat.

## A. Các file trọng yếu nhận qua Git

Mỗi path tương đối từ root; tồn tại và đã theo dõi ở baseline. Nhận cả các dependency/import/resource được Git track, kể cả ngoài bảng chọn lọc này.

| Path | Cách chuyển |
|---|---|
| `.dockerignore` | GIT_BASELINE; kiểm build context riêng DEV |
| `web-demo/.dockerignore` | GIT_BASELINE; không thay secret mounts bằng COPY |
| `web-demo/nginx.conf` | GIT_BASELINE; production proxy hiện có, không dùng nhầm làm Vite DEV |
| `dataflow/backend/src/test/resources/g4a/journal.csv` | GIT_BASELINE; synthetic input template |
| `dataflow/backend/src/test/resources/g4a/tasks.json` | GIT_BASELINE; synthetic input template |
| `dataflow/backend/src/test/resources/g4a/manifest.json` | GIT_BASELINE; synthetic input template |
| `src/test/java/vn/utbridora/auth/dataflow/G5NativeMigrationIT.java` | GIT_BASELINE; migration recipe, không chạy target cũ |
| `src/test/java/vn/utbridora/auth/dataflow/G4FinalNativeMigrationIT.java` | GIT_BASELINE; migration/collation recipe |
| `.mvn/wrapper/maven-wrapper.properties` | GIT_BASELINE; giữ đúng commit |
| `Dockerfile` | GIT_BASELINE; giữ đúng commit |
| `dataflow/backend/pom.xml` | GIT_BASELINE; giữ đúng commit |
| `dataflow/backend/src/main/java/vn/utbridora/dataflow/DataflowApplication.java` | GIT_BASELINE; giữ đúng commit |
| `dataflow/backend/src/main/java/vn/utbridora/dataflow/DataflowSettings.java` | GIT_BASELINE; giữ đúng commit |
| `dataflow/backend/src/main/java/vn/utbridora/dataflow/confirmation/ConfirmationConfiguration.java` | GIT_BASELINE; giữ đúng commit |
| `dataflow/backend/src/main/java/vn/utbridora/dataflow/confirmation/ConfirmationContracts.java` | GIT_BASELINE; giữ đúng commit |
| `dataflow/backend/src/main/java/vn/utbridora/dataflow/confirmation/ConfirmationController.java` | GIT_BASELINE; giữ đúng commit |
| `dataflow/backend/src/main/java/vn/utbridora/dataflow/confirmation/ConfirmationService.java` | GIT_BASELINE; giữ đúng commit |
| `dataflow/backend/src/main/java/vn/utbridora/dataflow/ingestion/CatalogProvisioningCli.java` | GIT_BASELINE; giữ đúng commit |
| `dataflow/backend/src/main/java/vn/utbridora/dataflow/ingestion/CatalogProvisioningService.java` | GIT_BASELINE; giữ đúng commit |
| `dataflow/backend/src/main/java/vn/utbridora/dataflow/ingestion/SignedAuthorityDocuments.java` | GIT_BASELINE; giữ đúng commit |
| `dataflow/backend/src/main/java/vn/utbridora/dataflow/persistence/DataflowDatabaseConfiguration.java` | GIT_BASELINE; giữ đúng commit |
| `dataflow/backend/src/main/java/vn/utbridora/dataflow/persistence/DataflowDatabaseTarget.java` | GIT_BASELINE; giữ đúng commit |
| `dataflow/backend/src/main/java/vn/utbridora/dataflow/reports/ReportSyncAuthority.java` | GIT_BASELINE; giữ đúng commit |
| `dataflow/backend/src/main/java/vn/utbridora/dataflow/reports/ReportSyncConfiguration.java` | GIT_BASELINE; giữ đúng commit |
| `dataflow/backend/src/main/java/vn/utbridora/dataflow/reports/ReportSyncController.java` | GIT_BASELINE; giữ đúng commit |
| `dataflow/backend/src/main/java/vn/utbridora/dataflow/reports/ReportSyncErrors.java` | GIT_BASELINE; giữ đúng commit |
| `dataflow/backend/src/main/java/vn/utbridora/dataflow/reports/ReportSyncReadAdapter.java` | GIT_BASELINE; giữ đúng commit |
| `dataflow/backend/src/main/java/vn/utbridora/dataflow/reports/ReportSyncService.java` | GIT_BASELINE; giữ đúng commit |
| `dataflow/backend/src/main/java/vn/utbridora/dataflow/security/ServiceSecurityProperties.java` | GIT_BASELINE; giữ đúng commit |
| `dataflow/backend/src/test/java/vn/utbridora/dataflow/ingestion/G5ApplicationHarness.java` | GIT_BASELINE; giữ đúng commit |
| `dataflow/backend/src/test/java/vn/utbridora/dataflow/ingestion/G5AuthorityScenario.java` | GIT_BASELINE; giữ đúng commit |
| `dataflow/backend/src/test/java/vn/utbridora/dataflow/ingestion/SyntheticAuthorityFixture.java` | GIT_BASELINE; giữ đúng commit |
| `dataflow/backend/src/test/java/vn/utbridora/dataflow/persistence/G5Scenario.java` | GIT_BASELINE; giữ đúng commit |
| `dataflow/backend/src/test/java/vn/utbridora/dataflow/reports/ConfirmationCommandSeamTest.java` | GIT_BASELINE; giữ đúng commit |
| `dataflow/backend/src/test/java/vn/utbridora/dataflow/reports/ReportSyncAuthorityTest.java` | GIT_BASELINE; giữ đúng commit |
| `dataflow/backend/src/test/java/vn/utbridora/dataflow/reports/ReportSyncCommandReaderTest.java` | GIT_BASELINE; giữ đúng commit |
| `dataflow/backend/src/test/java/vn/utbridora/dataflow/reports/ReportSyncErrorsTest.java` | GIT_BASELINE; giữ đúng commit |
| `dataflow/backend/src/test/java/vn/utbridora/dataflow/reports/ReportSyncServiceTest.java` | GIT_BASELINE; giữ đúng commit |
| `dataflow/docs/03-implementation-plan/09_IMPLEMENTATION_BACKLOG_AND_DEPENDENCIES.md` | GIT_BASELINE; giữ đúng commit |
| `dataflow/docs/04-implementation-evidence/CODEX_HANDOVER_BEFORE_G6.md` | GIT_BASELINE; giữ đúng commit |
| `dataflow/docs/04-implementation-evidence/G2C-PRE01/G2C_PRE01_UTBRIDORA_API_INVENTORY_REPORT.md` | GIT_BASELINE; giữ đúng commit |
| `dataflow/docs/04-implementation-evidence/G2C-PRE01/VERIFICATION.md` | GIT_BASELINE; giữ đúng commit |
| `dataflow/docs/04-implementation-evidence/G6/G6_DEMO_AND_G7_HANDOFF.md` | GIT_BASELINE; giữ đúng commit |
| `dataflow/docs/04-implementation-evidence/G6/G6_FINAL_R1_DEMO_AND_G7_HANDOFF.md` | GIT_BASELINE; giữ đúng commit |
| `dataflow/docs/04-implementation-evidence/G6/G6_FINAL_R1_REPORT.md` | GIT_BASELINE; giữ đúng commit |
| `dataflow/docs/04-implementation-evidence/G6/G6_FINAL_R1_VERIFICATION.md` | GIT_BASELINE; giữ đúng commit |
| `dataflow/docs/04-implementation-evidence/G6/G6_IMPLEMENTATION_REPORT.md` | GIT_BASELINE; giữ đúng commit |
| `dataflow/docs/04-implementation-evidence/G6/VERIFICATION.md` | GIT_BASELINE; giữ đúng commit |
| `dataflow/runtime/.gitignore` | GIT_BASELINE; giữ đúng commit |
| `dataflow/runtime/compose.dataflow.yaml` | GIT_BASELINE; giữ đúng commit |
| `mvnw` | GIT_BASELINE; giữ đúng commit |
| `mvnw.cmd` | GIT_BASELINE; giữ đúng commit |
| `pom.xml` | GIT_BASELINE; giữ đúng commit |
| `src/main/java/vn/utbridora/auth/dataflow/DataflowG5GatewayConfiguration.java` | GIT_BASELINE; giữ đúng commit |
| `src/main/java/vn/utbridora/auth/dataflow/DataflowG5GatewayController.java` | GIT_BASELINE; giữ đúng commit |
| `src/main/java/vn/utbridora/auth/dataflow/DataflowG6Boundary.java` | GIT_BASELINE; giữ đúng commit |
| `src/main/java/vn/utbridora/auth/dataflow/DataflowG6Configuration.java` | GIT_BASELINE; giữ đúng commit |
| `src/main/java/vn/utbridora/auth/dataflow/DataflowG6Contracts.java` | GIT_BASELINE; giữ đúng commit |
| `src/main/java/vn/utbridora/auth/dataflow/DataflowG6GatewayController.java` | GIT_BASELINE; giữ đúng commit |
| `src/main/java/vn/utbridora/auth/dataflow/DataflowG6GatewayService.java` | GIT_BASELINE; giữ đúng commit |
| `src/main/java/vn/utbridora/auth/dataflow/DataflowG6HttpPort.java` | GIT_BASELINE; giữ đúng commit |
| `src/main/java/vn/utbridora/auth/dataflow/DataflowG6ReadCoordinator.java` | GIT_BASELINE; giữ đúng commit |
| `src/main/java/vn/utbridora/auth/dataflow/DataflowG6ReportReadAdapter.java` | GIT_BASELINE; giữ đúng commit |
| `src/main/java/vn/utbridora/auth/dataflow/DataflowG6SessionSecurity.java` | GIT_BASELINE; giữ đúng commit |
| `src/main/java/vn/utbridora/auth/dataflow/DataflowScopeAdapter.java` | GIT_BASELINE; giữ đúng commit |
| `src/main/java/vn/utbridora/auth/dataflow/ReportHandoffFacade.java` | GIT_BASELINE; giữ đúng commit |
| `src/main/java/vn/utbridora/auth/dataflow/ReportHandoffRecovery.java` | GIT_BASELINE; giữ đúng commit |
| `src/main/java/vn/utbridora/auth/dataflow/ReportObservationMapper.java` | GIT_BASELINE; giữ đúng commit |
| `src/main/java/vn/utbridora/auth/modules/internship/api/ReportDtos.java` | GIT_BASELINE; giữ đúng commit |
| `src/main/java/vn/utbridora/auth/modules/internship/api/WeeklyReportController.java` | GIT_BASELINE; giữ đúng commit |
| `src/main/java/vn/utbridora/auth/operations/ScopedLedgerReadAdapter.java` | GIT_BASELINE; giữ đúng commit |
| `src/main/resources/application.yml` | GIT_BASELINE; giữ đúng commit |
| `src/test/java/vn/utbridora/auth/dataflow/DataflowG6BoundaryTest.java` | GIT_BASELINE; giữ đúng commit |
| `src/test/java/vn/utbridora/auth/dataflow/DataflowG6ContractTest.java` | GIT_BASELINE; giữ đúng commit |
| `src/test/java/vn/utbridora/auth/dataflow/DataflowG6FeatureGateTest.java` | GIT_BASELINE; giữ đúng commit |
| `src/test/java/vn/utbridora/auth/dataflow/DataflowG6GatewayServiceTest.java` | GIT_BASELINE; giữ đúng commit |
| `src/test/java/vn/utbridora/auth/dataflow/DataflowG6ReadCoordinatorTest.java` | GIT_BASELINE; giữ đúng commit |
| `src/test/java/vn/utbridora/auth/dataflow/DataflowG6SessionSecurityTest.java` | GIT_BASELINE; giữ đúng commit |
| `src/test/java/vn/utbridora/auth/dataflow/G4FinalNativeFixture.java` | GIT_BASELINE; giữ đúng commit |
| `src/test/java/vn/utbridora/auth/dataflow/G5R1NativeDataflowMySqlIT.java` | GIT_BASELINE; giữ đúng commit |
| `src/test/java/vn/utbridora/auth/dataflow/ReportHandoffFacadeTest.java` | GIT_BASELINE; giữ đúng commit |
| `src/test/java/vn/utbridora/auth/dataflow/ReportHandoffFaultProbeTest.java` | GIT_BASELINE; giữ đúng commit |
| `src/test/java/vn/utbridora/auth/operations/ScopedLedgerJpaAdapterTest.java` | GIT_BASELINE; giữ đúng commit |
| `web-demo/Dockerfile` | GIT_BASELINE; giữ đúng commit |
| `web-demo/package-lock.json` | GIT_BASELINE; giữ đúng commit |
| `web-demo/package.json` | GIT_BASELINE; giữ đúng commit |
| `web-demo/src/App.tsx` | GIT_BASELINE; giữ đúng commit |
| `web-demo/src/api.ts` | GIT_BASELINE; giữ đúng commit |
| `web-demo/src/components.tsx` | GIT_BASELINE; giữ đúng commit |
| `web-demo/src/modules/dataflow/DataflowPage.tsx` | GIT_BASELINE; giữ đúng commit |
| `web-demo/src/modules/dataflow/dataflow.css` | GIT_BASELINE; giữ đúng commit |
| `web-demo/src/navigation/catalog.ts` | GIT_BASELINE; giữ đúng commit |
| `web-demo/src/navigation/entryPoints.ts` | GIT_BASELINE; giữ đúng commit |
| `web-demo/src/navigation/model.ts` | GIT_BASELINE; giữ đúng commit |
| `web-demo/src/routing/routes.ts` | GIT_BASELINE; giữ đúng commit |
| `web-demo/src/ui/portal-foundations.css` | GIT_BASELINE; giữ đúng commit |
| `web-demo/tests/unit/dataflow-foundation.unit.spec.ts` | GIT_BASELINE; giữ đúng commit |
| `web-demo/vite.config.ts` | GIT_BASELINE; giữ đúng commit |

Native migrations: nhận66 SQL dưới `src/main/resources/db/migration/base/`,3 dưới `src/main/resources/db/migration/main/`,2 dưới `src/main/resources/db/migration/week4-t3/` (tổng71),3 Java dưới `src/main/java/db/migration/base/` và toàn bộ resources `src/main/resources/db/convergence/`, `src/main/resources/db/legacy/`. DF nhận V1/V2/V3 ở `dataflow/backend/src/main/resources/db/migration/`. Không chọn lọc một số migration theo version hoặc copy target/classes.

Nhận các tài liệu P00–P13 tại `dataflow/docs/03-implementation-plan/`, S00–S17/README tại `dataflow/docs/02-specification/`, evidence Markdown G1A/G1B/G2A/G2B/G2C/G3/G4/G5/G6. Danh sách đọc có thứ tự ở [prompt](G7_CODEX_PROMPT_DEV_DUY.md). Tài liệu có link tới target/outputs riêng là bằng chứng lịch sử, không phải dependency runtime bắt máy Duy phải có.

## B. Helper local: giữ trên máy chủ dự án, tái tạo logic khi cần

BASE = `dataflow/runtime/target/g6-20261231T105003197Z-23cc4615/`.

R1 = `dataflow/runtime/target/g6-final-r1-20261231T142208031Z-454d9db3/`.

Cột Path nối với prefix cho ra đường dẫn chính xác. **Không copy/chạy nguyên** các helper này trên Duy: hardcoded run/UUID/ports/private config/build outputs. Table là inventory, không phải kết luận mọi helper đều đã đọc nội dung. Những helper được đọc có mục tiêu: launcher R1AppMain, R1FixtureMain/R1Scenario, ownership datasource, relay, policy-expiry logic; kết hợp evidence G6 và recipe Git để lập kế hoạch.

| Prefix | Path | Xử lý |
|---|---|---|
| BASE | `admit-native-app.mjs` | OWNER_ONLY; không chuyển runtime binding |
| BASE | `api008-security-probe.mjs` | OWNER_ONLY; không chuyển runtime binding |
| BASE | `core-http.mjs` | OWNER_ONLY; không chuyển runtime binding |
| BASE | `core-http02.mjs` | OWNER_ONLY; không chuyển runtime binding |
| BASE | `core-http03.mjs` | OWNER_ONLY; không chuyển runtime binding |
| BASE | `core-protection-http.mjs` | OWNER_ONLY; không chuyển runtime binding |
| BASE | `core-replay-runtime02.mjs` | OWNER_ONLY; không chuyển runtime binding |
| BASE | `cr004-native-overview.mjs` | OWNER_ONLY; không chuyển runtime binding |
| BASE | `cr004-overview-df.mjs` | OWNER_ONLY; không chuyển runtime binding |
| BASE | `final-artifacts.mjs` | OWNER_ONLY; không chuyển runtime binding |
| BASE | `final-docker-metadata.mjs` | OWNER_ONLY; không chuyển runtime binding |
| BASE | `http-client.mjs` | OWNER_ONLY; không chuyển runtime binding |
| BASE | `jvm-sample.ps1` | OWNER_ONLY; không chuyển runtime binding |
| BASE | `monitor.mjs` | OWNER_ONLY; không chuyển runtime binding |
| BASE | `mysql-relay.mjs` | OWNER_ONLY; không chuyển runtime binding |
| BASE | `native-auth-probe.mjs` | OWNER_ONLY; không chuyển runtime binding |
| BASE | `own-databases.mjs` | OWNER_ONLY; không chuyển runtime binding |
| BASE | `prepare-runtime.mjs` | OWNER_ONLY; không chuyển runtime binding |
| BASE | `preview-profile.mjs` | OWNER_ONLY; không chuyển runtime binding |
| BASE | `renew-synthetic-fixture-authority.mjs` | OWNER_ONLY; không chuyển runtime binding |
| BASE | `resource-sample.ps1` | OWNER_ONLY; không chuyển runtime binding |
| BASE | `resume-database-before-cr004.mjs` | OWNER_ONLY; không chuyển runtime binding |
| BASE | `resume-database.mjs` | OWNER_ONLY; không chuyển runtime binding |
| BASE | `resume-native-dual.mjs` | OWNER_ONLY; không chuyển runtime binding |
| BASE | `runtime-src/g6/G6AppMain.java` | OWNER_ONLY; không chuyển runtime binding |
| BASE | `runtime-src/g6/G6BusinessProofMain.java` | OWNER_ONLY; không chuyển runtime binding |
| BASE | `runtime-src/g6/G6CatalogLeaseMain.java` | OWNER_ONLY; không chuyển runtime binding |
| BASE | `runtime-src/g6/G6Fingerprint.java` | OWNER_ONLY; không chuyển runtime binding |
| BASE | `runtime-src/g6/G6FingerprintMain.java` | OWNER_ONLY; không chuyển runtime binding |
| BASE | `runtime-src/g6/G6NativeFixtureMain.java` | OWNER_ONLY; không chuyển runtime binding |
| BASE | `runtime-src/g6/G6OwnedDataSource.java` | OWNER_ONLY; không chuyển runtime binding |
| BASE | `runtime-src/vn/utbridora/dataflow/persistence/G6FixtureMain.java` | OWNER_ONLY; không chuyển runtime binding |
| BASE | `stop-owned-g6.mjs` | OWNER_ONLY; không chuyển runtime binding |
| R1 | `admit-dataflow-two-db.mjs` | OWNER_ONLY; không chuyển runtime binding |
| R1 | `admit-dataflow-two-db07.mjs` | OWNER_ONLY; không chuyển runtime binding |
| R1 | `admit-native-app.mjs` | OWNER_ONLY; không chuyển runtime binding |
| R1 | `colon-route-check.mjs` | OWNER_ONLY; không chuyển runtime binding |
| R1 | `cr004-native-overview.mjs` | OWNER_ONLY; không chuyển runtime binding |
| R1 | `create-acceptance.mjs` | OWNER_ONLY; không chuyển runtime binding |
| R1 | `demo.mjs` | OWNER_ONLY; không chuyển runtime binding |
| R1 | `derive-final-evidence-v2.mjs` | OWNER_ONLY; không chuyển runtime binding |
| R1 | `derive-final-evidence.mjs` | OWNER_ONLY; không chuyển runtime binding |
| R1 | `fault-browser-resume02.mjs` | OWNER_ONLY; không chuyển runtime binding |
| R1 | `fault-browser-resume03.mjs` | OWNER_ONLY; không chuyển runtime binding |
| R1 | `fault-browser.mjs` | OWNER_ONLY; không chuyển runtime binding |
| R1 | `fault-common-before-selection-fix.mjs` | OWNER_ONLY; không chuyển runtime binding |
| R1 | `fault-common.mjs` | OWNER_ONLY; không chuyển runtime binding |
| R1 | `fault-files.mjs` | OWNER_ONLY; không chuyển runtime binding |
| R1 | `fault-late-review-resume02.mjs` | OWNER_ONLY; không chuyển runtime binding |
| R1 | `fault-late-review.mjs` | OWNER_ONLY; không chuyển runtime binding |
| R1 | `fault-manual-review02.mjs` | OWNER_ONLY; không chuyển runtime binding |
| R1 | `fault-manual.mjs` | OWNER_ONLY; không chuyển runtime binding |
| R1 | `fault-proxy-attempt01-source.mjs` | OWNER_ONLY; không chuyển runtime binding |
| R1 | `fault-proxy-before-late-review.mjs` | OWNER_ONLY; không chuyển runtime binding |
| R1 | `fault-proxy.mjs` | OWNER_ONLY; không chuyển runtime binding |
| R1 | `fault-race.mjs` | OWNER_ONLY; không chuyển runtime binding |
| R1 | `fault-revoke-receipt-resume02.mjs` | OWNER_ONLY; không chuyển runtime binding |
| R1 | `fault-revoke.mjs` | OWNER_ONLY; không chuyển runtime binding |
| R1 | `fault-rollback-attempt02.mjs` | OWNER_ONLY; không chuyển runtime binding |
| R1 | `fault-rollback-resume03.mjs` | OWNER_ONLY; không chuyển runtime binding |
| R1 | `fault-rollback-resume04.mjs` | OWNER_ONLY; không chuyển runtime binding |
| R1 | `fault-rollback.mjs` | OWNER_ONLY; không chuyển runtime binding |
| R1 | `fault-transport.mjs` | OWNER_ONLY; không chuyển runtime binding |
| R1 | `fault-ttl-commit.mjs` | OWNER_ONLY; không chuyển runtime binding |
| R1 | `fault-update-cas.mjs` | OWNER_ONLY; không chuyển runtime binding |
| R1 | `final-qa-v2.mjs` | OWNER_ONLY; không chuyển runtime binding |
| R1 | `final-qa.mjs` | OWNER_ONLY; không chuyển runtime binding |
| R1 | `final-restart-recovery.mjs` | OWNER_ONLY; không chuyển runtime binding |
| R1 | `http-client.mjs` | OWNER_ONLY; không chuyển runtime binding |
| R1 | `jvm-sample.ps1` | OWNER_ONLY; không chuyển runtime binding |
| R1 | `monitor.mjs` | OWNER_ONLY; không chuyển runtime binding |
| R1 | `monitor02.mjs` | OWNER_ONLY; không chuyển runtime binding |
| R1 | `monitor03.mjs` | OWNER_ONLY; không chuyển runtime binding |
| R1 | `mysql-relay.mjs` | OWNER_ONLY; không chuyển runtime binding |
| R1 | `owned-resources.mjs` | OWNER_ONLY; không chuyển runtime binding |
| R1 | `physical-guard.ps1` | OWNER_ONLY; không chuyển runtime binding |
| R1 | `preflight-after-mini.mjs` | OWNER_ONLY; không chuyển runtime binding |
| R1 | `preflight-after.mjs` | OWNER_ONLY; không chuyển runtime binding |
| R1 | `preflight.mjs` | OWNER_ONLY; không chuyển runtime binding |
| R1 | `prepare-fault-inputs.mjs` | OWNER_ONLY; không chuyển runtime binding |
| R1 | `resource-sample.ps1` | OWNER_ONLY; không chuyển runtime binding |
| R1 | `resume-database.mjs` | OWNER_ONLY; không chuyển runtime binding |
| R1 | `resume-native-dual.mjs` | OWNER_ONLY; không chuyển runtime binding |
| R1 | `resume-native-inputs.mjs` | OWNER_ONLY; không chuyển runtime binding |
| R1 | `resume-native-inputs02.mjs` | OWNER_ONLY; không chuyển runtime binding |
| R1 | `resume-native-inputs03.mjs` | OWNER_ONLY; không chuyển runtime binding |
| R1 | `runtime-src/g6r1/R1AppMain.java` | OWNER_ONLY; không chuyển runtime binding |
| R1 | `runtime-src/g6r1/R1FingerprintMain.java` | OWNER_ONLY; không chuyển runtime binding |
| R1 | `runtime-src/g6r1/R1LeaseApplyMain.java` | OWNER_ONLY; không chuyển runtime binding |
| R1 | `runtime-src/g6r1/R1NativeFixtureMain.java` | OWNER_ONLY; không chuyển runtime binding |
| R1 | `runtime-src/g6r1/R1NativeUnitMain.java` | OWNER_ONLY; không chuyển runtime binding |
| R1 | `runtime-src/g6r1/R1ObserverMain.java` | OWNER_ONLY; không chuyển runtime binding |
| R1 | `runtime-src/g6r1/R1SqlTtlMain.java` | OWNER_ONLY; không chuyển runtime binding |
| R1 | `runtime-src/vn/utbridora/auth/dataflow/R1FaultFixtureConfiguration.java` | OWNER_ONLY; không chuyển runtime binding |
| R1 | `runtime-src/vn/utbridora/auth/operations/R1LedgerKeys.java` | OWNER_ONLY; không chuyển runtime binding |
| R1 | `runtime-src/vn/utbridora/dataflow/persistence/R1FixtureMain.java` | OWNER_ONLY; không chuyển runtime binding |
| R1 | `runtime-src/vn/utbridora/dataflow/persistence/R1Scenario.java` | OWNER_ONLY; không chuyển runtime binding |
| R1 | `screen-full-after-user-memory.mjs` | OWNER_ONLY; không chuyển runtime binding |
| R1 | `screen-full-before-faults.mjs` | OWNER_ONLY; không chuyển runtime binding |
| R1 | `screen-full-before-faults02.mjs` | OWNER_ONLY; không chuyển runtime binding |
| R1 | `screen-full-before-restart.mjs` | OWNER_ONLY; không chuyển runtime binding |
| R1 | `screen-full-before-restart03.mjs` | OWNER_ONLY; không chuyển runtime binding |
| R1 | `seal-r1.mjs` | OWNER_ONLY; không chuyển runtime binding |
| R1 | `start-native-user-trial.mjs` | OWNER_ONLY; không chuyển runtime binding |
| R1 | `stop-owned-g6-final.mjs` | OWNER_ONLY; không chuyển runtime binding |
| R1 | `stop-owned-g6.mjs` | OWNER_ONLY; không chuyển runtime binding |
| R1 | `validity-status.mjs` | OWNER_ONLY; không chuyển runtime binding |

Các bản nested `writer-failure-final/`, build outputs, report outputs và checkpoint thuộc hồ sơ owner-only; không chạy lại để lấy demo trên Duy. R1 resource/source pins đã kiểm không được sửa để làm portable.

## C. Tạo mới trên máy Duy

Các path sau là **định hướng file mới**, chưa tồn tại và không phải source bị thiếu phải chủ dự án viết trước. Codex Duy có thể gộp file khi có lý do; ghi exact manifest sau triển khai.

| Path/nhóm dự kiến trên Duy | Nội dung phải tái tạo |
|---|---|
| `dataflow/dev/g7-duy/compose.g7-dev.yaml` |5 services, own labels/networks/volumes/limits/healthchecks |
| `dataflow/dev/g7-duy/Dockerfile.native` | Native build Java21 và DEV entrypoint; không trộn image AI |
| `dataflow/dev/g7-duy/Dockerfile.dataflow` | DF module build và DEV bootstrap/datasource có guard |
| `dataflow/dev/g7-duy/Dockerfile.frontend` | Vite HTTPS/hot reload, lockfile-based install |
| `dataflow/dev/g7-duy/.env.example` | Public port/hostname/path/flag names, không secret thật |
| `web-demo/vite.dataflow-dev.config.ts` | Proposed DEV config fail-closed cho hai API proxy và CA/HMR |
| `dataflow/dev/g7-duy/README.md` | Start/stop/persistence/fresh-vs-resume/renewal/demo thực đã kiểm |
| `dataflow/dev/g7-duy/` bootstrap/provisioning code mới | Pin owner/UUID/schema/TLS/account; native migrations; signed authority/catalog; factory input synthetic |
| `dataflow/runtime/target/g7-duy-<run>/` | Duy tự sinh run ID; private secret files, CA/leaf, usernames/passwords, logs/DB fingerprints, evidence. Bị ignore. |
| `web-demo/src/modules/dataflow/` và test tương ứng | Các file chức năng G7 theo P10; không phải chuyển từ owner |

Không ghi secret vào .env.example hoặc image layers. Với private runtime root mới, Duy kiểm ignore/ACL trước ghi. Prefix run là quy tắc sinh ID, không phải đường dẫn có sẵn cần copy.

## D. Tuyệt đối không chuyển

| Đường dẫn/tài nguyên owner | Lý do |
|---|---|
| BASE/R1 `private/`, gồm secrets.json, app profiles, DB bootstrap accounts/TLS, login fixtures, token/cookie/key/truststore | Identity/quyền riêng; public certificate đi cùng binding cũ cũng không tái dùng |
| BASE/R1 backups/fingerprints có readable rows, BLOB hoặc password verifier | Có thể chứa dữ liệu nhạy cảm dù synthetic; không phải source fixture |
| G6 volume/schema/container/network, LIVE inputs và report gốc version6 | Giữ nguyên dữ liệu/evidence/demo của owner; không export/dump/copy |
| G3 containers/queues/raw/receipts/ledger/wait counters | Đóng băng C01, không lấy fixture bằng cách start/exec |
| Mọi DB/volume/secret G2B/G2C/G3A/G4/G5 và stack AI | Ngoài phạm vi; không truy cập hoặc chuyển |
| `node_modules/`, Maven cache, target/classes, JAR/build bundles hiện hữu | Tái build từ Git/lockfiles trên Duy; không portable nguồn đã publish |
| `.env*` riêng, private config người dùng ngoài repo, credential store của Docker/Git | Không cần nhận để phát triển G7 |

Không đọc nội dung các file secret kể trên trong PRE01. Path là phân loại tránh chuyển nhầm, không phải checklist mở file.

## E. Mười tài liệu cần publish

- [01_G7_SOURCE_AUDIT.md](01_G7_SOURCE_AUDIT.md)
- [02_G7_DOCKER_HANDOVER_PLAN.md](02_G7_DOCKER_HANDOVER_PLAN.md)
- [03_G7_TRANSFER_MANIFEST.md](03_G7_TRANSFER_MANIFEST.md)
- [04_G7_API_AND_UI_CONTRACT.md](04_G7_API_AND_UI_CONTRACT.md)
- [05_G7_TASKS_AND_ACCEPTANCE.md](05_G7_TASKS_AND_ACCEPTANCE.md)
- [06_G7_DEMO_SCENARIO.md](06_G7_DEMO_SCENARIO.md)
- [07_G7_OWNER_CHECKLIST.md](07_G7_OWNER_CHECKLIST.md)
- [08_G7_DUY_QUICK_START.md](08_G7_DUY_QUICK_START.md)
- [G7_CODEX_PROMPT_DEV_DUY.md](G7_CODEX_PROMPT_DEV_DUY.md)
- [G7_PRE01_FINAL_REPORT.md](G7_PRE01_FINAL_REPORT.md)

C01/phương án B đã được duyệt; C02 được chủ dự án tạm hoãn, chỉ dùng API hiện có và cần CR riêng nếu bổ sung metadata. Quyền publish đúng mười tài liệu đã có. Sau đối chiếu SHA remote, owner gửi repo/branch/SHA/prompt và xác nhận quyền clone/PR của Duy; không cần dựng Docker ở owner hoặc chuyển private runtime. Quy trình Git và xác nhận source ở [checklist](07_G7_OWNER_CHECKLIST.md).
