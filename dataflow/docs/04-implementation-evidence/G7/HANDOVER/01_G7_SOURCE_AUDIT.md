# G7-PRE01 — Kiểm toán source và khả năng bàn giao

Ngày: 01/01/2027. Phạm vi: kiểm tra tĩnh, Git chỉ đọc và metadata Docker đã lọc. Không build, chạy ứng dụng, đọc DB hoặc triển khai G7.

## Kết luận

**GitHub đã có source G1–G6 để Duy phát triển G7. Chưa có bộ Docker DEV G7 có thể clone rồi chạy ngay.** Chủ dự án đã duyệt G7-PRE-C01 phương án B, tạm hoãn C02 và cho phép publish đúng mười tài liệu HANDOVER. Duy tự dựng DEV theo [kế hoạch](02_G7_DOCKER_HANDOVER_PLAN.md), dùng API hiện có; bổ sung metadata cần CR riêng. Phần số liệu khảo sát dưới đây là lịch sử PRE01, không phải runtime mới. SHA source dbb2 khác SHA commit bàn giao, được pin sau publication.

| Kiểm tra | Kết quả thực tế |
|---|---|
| Worktree | `D:\HKDN-TTTV-UTH\UTBridora_SourceCode\utbridora-dataflow` |
| Branch | `feature/utb-dataflow` |
| HEAD / GitHub tại lúc khảo sát PRE01 | `dbb2a25bc19566de1436e6234ac61e0c36734a6f` |
| Parent | `ae58d532959a95e89ec35d314553cec0256944ed` |
| Remote | `https://github.com/NguyenThanhTiep/utbridora.git` |
| Upstream local branch | Chưa cấu hình; remote-tracking ref cùng SHA. Không đổi config. |
| Trước PRE01 | Modified=0, staged=0, untracked=0 |
| Commit trước PRE01 | 45 file:35 Java,10 Markdown;3.017 dòng thêm,5 dòng bỏ |
| So với source G6-R1 | Tính lại1.412 source pins: thiếu0, lệch0 |
| Kiểm soát thêm | Pin 98 đường dẫn trọng yếu và 5 hồ sơ R1; không đồng nghĩa đọc cả repository |
| Agent rules | AGENTS.md ở thư mục tổ tiên; không có bản ở root DataFlow. Không chuyển bộ nhớ riêng ngoài repo sang Duy. |

ae58 trong tài liệu G6 là HEAD lịch sử trước publish. dbb2 chứa thay đổi đã nghiệm thu; không làm gate tự đổi trạng thái. Raw hash Windows và Git blob là hai phép đo khác nhau. Duy pin commit/tree và manifest checkout mới; không buộc raw hash ở hệ điều hành khác bằng R1.

## Hiện trạng kế thừa

| Phần | Trạng thái / giới hạn |
|---|---|
| G1 | Foundation đã triển khai; G1-T004 PASS trong phạm vi page shell, không phải UI G7 |
| G2 | Service auth, persistence, ledger boundary hiện hữu; PRE01 inventory đã publish; không suy Gate E đã đóng |
| G3 | FROZEN_C01_NO_R2;4 PASS,5 PARTIAL,1 BLOCKED; Gate A chưa nghiệm thu |
| G4 | PASS; ngoại lệ28 session+55 attributes; Dual03 preservation FAIL, RESTORED=NO. Không áp dụng ngoại lệ cho dữ liệu mới. |
| G5 | PASS; CR-G6-004 read seam được duyệt, không đổi CONFIRM/projection |
| G6 | T001–T006 PASS, Gate B PASS; T007 PARTIAL theo C04 |
| G7 | NOT_STARTED; T001 dependency MET; Gate C/D/E NOT_RUN |

Nguồn mới nhất: [report R1](../../G6/G6_FINAL_R1_REPORT.md), [verification R1](../../G6/G6_FINAL_R1_VERIFICATION.md), [handoff R1](../../G6/G6_FINAL_R1_DEMO_AND_G7_HANDOFF.md), [G4 closeout](../../G4/G4_FINAL_CLOSEOUT.md), [G5 verification](../../G5/VERIFICATION.md). Runtime JSON đã kiểm trên máy chủ dự án nhưng bị Git ignore; clone nhận kết luận Markdown đã lọc, không nhận704 artifact/DB runtime gốc.

## Registry nguồn đối chiếu

Đường dẫn source tương đối repository root; runtime được kế thừa khác với source kiểm tĩnh.

| Mã | File / symbol / vị trí | Điều chứng minh |
|---|---|---|
| H01 | `web-demo/src/modules/dataflow/DataflowPage.tsx`: DataflowPage, syntheticSources | Shell4 trạng thái,3 vùng; chưa có backend call/handler G7 |
| H02 | `web-demo/src/routing/routes.ts`:47,96; `web-demo/src/App.tsx`:54–55,163,607–608 | Route `/thuc-tap/dataflow` đã có; lazy student workspace; query route hiện bị từ chối |
| H03 | `web-demo/src/navigation/entryPoints.ts`, `catalog.ts`; `web-demo/tests/unit/dataflow-foundation.unit.spec.ts` | Quyền/menu workspace; test route/shell, không browser E2E |
| H04 | `web-demo/src/api.ts`: getCsrf,apiResponse,errorOf,pauseSession | Session/CSRF/deadline reuse; errorOf chưa đọc nested DataFlow error |
| H05 | `web-demo/vite.config.ts`: server.proxy | API/file fallback localhost:8080; phải cấu hình riêng G7 |
| H06 | `src/main/java/vn/utbridora/auth/dataflow/DataflowG5GatewayController.java`: preview,confirm | 001/002; query whitelist; bounded retry503 trong gateway |
| H07 | Cùng package: `DataflowG6GatewayController.java`, `DataflowG6Contracts.java` | 003/004, closed fields, key binding, Monday/UUID/version validation |
| H08 | Cùng package: `DataflowG6GatewayService.java`, `ReportHandoffFacade.java`, `ReportHandoffRecovery.java`, `ReportObservationMapper.java` | Reservation, writer, recovery, CURRENT/history, pending body |
| H09 | Cùng package: `DataflowG6SessionSecurity.java`, `DataflowScopeAdapter.java`, `DataflowG5GatewayConfiguration.java`, `DataflowG6Boundary.java` | Session/CSRF/current authority, HTTPS scoped proof; không cookie forwarding |
| H10 | `dataflow/backend/src/main/java/vn/utbridora/dataflow/confirmation/ConfirmationContracts.java`, `ConfirmationService.java` | Vector, proposal, EXCLUDE/RESTORE, projection, overview/snapshot |
| H11 | `dataflow/backend/src/main/java/vn/utbridora/dataflow/reports/ReportSyncService.java`, `ReportSyncReadAdapter.java` | report/history view≤20, COMMAND/stable observations trên V3 |
| H12 | `dataflow/backend/src/main/java/vn/utbridora/dataflow/DataflowApplication.java`, `DataflowSettings.java`, `persistence/DataflowDatabaseTarget.java` | Bootstrap buộc loopback/cổng; không chỉ đổi Compose hostname |
| H13 | `dataflow/backend/src/main/java/vn/utbridora/dataflow/security/ServiceSecurityProperties.java`, `ingestion/SignedAuthorityDocuments.java`, `CatalogProvisioningService.java` | BCrypt verifier, Ed25519 purposes, expiry/current scope, catalog dry-run/apply |
| H14 | `dataflow/backend/src/test/java/vn/utbridora/dataflow/persistence/G5Scenario.java`, `ingestion/G5AuthorityScenario.java`, `G5ApplicationHarness.java`, `SyntheticAuthorityFixture.java` | Recipe input/authority trên DB mới; không chạy test target cũ nguyên trạng |
| H15 | `src/test/java/vn/utbridora/auth/dataflow/G4FinalNativeFixture.java`, `G5R1NativeDataflowMySqlIT.java`; native ReportDtos/WeeklyReportController | Native identity/case/assignment và workflow thật |
| H16 | P06/P09/P10/P11, roadmap08, S03/S07/S08/S12/S14/S15 | Task/dependency/AC; NOT_RUN trong thiết kế cũ không phủ nhận R1 mới hơn |
| H17 | Wrapper properties, hai POM, package-lock, Dockerfiles, `dataflow/runtime/compose.dataflow.yaml` | Toolchain; Compose hiện hữu chỉ profiles probe/database |
| H18 | G6-R1 checkpoint/manifest/resource-allocation; helper trong transfer manifest | Bằng chứng lịch sử và phụ thuộc Windows; không phải portable artifact đã publish |

## Thiếu gì nếu chỉ clone

1. Compose/Dockerfile DEV đủ5 service, HTTPS, healthcheck, resource guard chưa được xây/kiểm trên máy Duy.
2. Launcher, datasource UUID guard, profiles, fixture builder và monitor G6 nằm trong `dataflow/runtime/target/`. Chúng gắn binding máy hiện tại và private material, không copy nguyên.
3. Gateway credential, issuer key, CA/leaf/truststore, operator, source/catalog leases phải tạo mới; đây không phải source bị quên push.
4. DEV bootstrap cần listener/DataSource riêng, không sửa production guard. Factories lịch sử có port/UUID pin; không đổi expected hoặc chạy vào DB cũ.
5. UI G7, typed API adapter, evidence drawer/decisions/handoff/history và browser suite chưa có.

Docker build cần allowlist context riêng: root `.dockerignore` loại `web-demo`; Dockerfile frontend hiện là production Nginx, không Vite DEV. Không mặc định ignore cũ đã loại mọi private runtime lồng nhau. Duy phải có ignore cho build DEV, loại `**/target/**`, private materials và dùng runtime secret mounts, không COPY toàn repo chứa dữ liệu local.

**Bộ mười tài liệu đã được chủ dự án duyệt publish trong chỉ thị bàn giao mới nhất.** Source G6 đã có trên Git; chỉ commit/push đúng HANDOVER cho đợt này. Không force-add helper/private runtime hoặc sửa source ứng dụng.

## Giới hạn kiểm chứng

Đọc metadata đúng2 ID G6: stopped/exit0/OOM=false/cap1GiB/CPU1; image/network/volume khớp hồ sơ. Không exec/DB/Env/log/bind-file contents. Filter publish8080 không có dòng; không đủ kết luận toàn AI đã dừng hoặc không tồn tại. Không HTTP8080.

Không build/test lại trong PRE01, không thử Docker Duy, không renew G6. Số69 native/79 backend kế thừa/10 SQL TTL là kết quả R1, không phải test vừa chạy. T007 còn deferred >20 revision/cursor stress, retention14ngày và outage/load dài.

Đọc tiếp: [manifest](03_G7_TRANSFER_MANIFEST.md), [API/UI](04_G7_API_AND_UI_CONTRACT.md), [tasks](05_G7_TASKS_AND_ACCEPTANCE.md), [prompt](G7_CODEX_PROMPT_DEV_DUY.md).
