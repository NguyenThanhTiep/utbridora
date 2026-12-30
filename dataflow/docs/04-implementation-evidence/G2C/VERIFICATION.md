# Bằng chứng kiểm chứng G2C

**Kết quả chốt: G2C PASS cho DF-G2-T006–008.** [Mục5](#5-kết-quả-chốt-và-nghiệm-thu) có hiệu lực sau các checkpoint/lượt FAIL bên dưới. G3 NOT_STARTED; full GateA/B–E NOT_RUN.

## 1. Workspace, phạm vi và preflight

25/12/2026 (+07:00), DataFlow worktree, `feature/utb-dataflow`, HEAD `e5b2cc25ab62a050882fee15291412c9a5ab6f0f`. [Báo cáo G2C](G2C_LEDGER_RETENTION_AND_REGRESSION_REPORT.md). Chỉ tiếp tục DF-G2-T006–008, chưa G3.

Git đọc root/branch/HEAD/status; baseline [146 file kế thừa và 80 native SQL](../../../runtime/target/g2c-20261225/source-baseline.json). AGENTS.md áp dụng SHA-256 `5C4E65BF4987BA292D9EF464CA4382718BDA8E20201405CD2214FE182920908E`. Không truy cập worktree AI. Hai tracked modifications frontend và toàn bộ untracked kế thừa giữ nguyên; không quy chúng cho nhiệm vụ này.

Đọc có mục tiêu OperationLedger, DataflowScopeAdapter, WeeklyReportCommands/authorization và native migration liên quan trong DataFlow worktree. Không đọc lại Discovery. Quyết định USER_CONFIRMED hiện hành: orphan ≥7 ngày + lease/locks + reference checks; raw còn cần replay phải giữ.

Runtime dùng endpoint Docker/config riêng kế thừa, internal network và owned MySQL cap 1 GiB/CPU1/buffer128MiB/maxconn20. Không chạy cùng NiFi hoặc hai MySQL probe. Budget: reserve host 20% = 3.369.858.662,4 byte, MySQL 1.073.741.824, JVM 536.870.912, overhead 268.435.456; tổng 5.248.906.854,4 byte (~4,888 GiB). Ba mẫu trước start cách nhau 10 giây. Dự trù JVM/overhead không phải RSS benchmark.

MySQL cache 8.4 Linux amd64: OCI index/repo digest `sha256:c831a0f11348d402b43d77453e17d770be2eef356615a2823fe0f5a0d6c8b9af`, platform image `sha256:ef9038553b7ea407704f16770e407ffd32f5566f125d0d94f63ff736af1d43f8`. Không pull hoặc nâng version. Actual server 8.4.10; require_secure_transport ON, account REQUIRE SSL, JDBC sslMode=REQUIRED. Chứng minh encryption, chưa chứng minh CA/hostname validation.

## 2. T006 · Build, native migrations và fence probe

| Lượt | Kết quả / artifact |
|---|---|
| native-unit-first.log | Exit 1 trước compile do PowerShell tách -Dstyle.color=never; sửa quoting, không tính PASS. |
| native-unit-r1.log | Java/test compile và 12 ca unit ban đầu đã chạy; wrapper exit 1 do JVM stderr warning + ErrorActionPreference=Stop. Không dùng làm invocation PASS. |
| native-unit-r2.log | Exit 0, 41 tests PASS: scope19 + ledger3 + adapter19; XML được giữ. |
| 11:37:23Z-d6f5cc | Native fresh migrate thực tế áp74 nhưng assertion sai kỳ vọng71; FAIL được giữ, stop0. |
| 11:40:29Z-b12db4 | Lượt thử SQL-only sai vì bỏ3 Java migrations; dừng đúng Maven PID6456 sau kiểm CIM worktree/test filter. Driver không công nhận vì thiếu completion/XML. Partial schema được giữ, không reset. |
| 11:43:39Z-d8055c | Native fresh74/validate/no-op PASS; 6 ca fence MySQL PASS; root regression41 PASS. Stop0/OOMfalse/restart0/AI preserved. |

[Inventory migration](../../../runtime/target/g2c-20261225/native-migration-inventory.json): 71 SQL + 3 Java = **74 migrations qua V75**, không phải stale SQL resources. Source/output inventory khớp; không sửa native migrations để cho test qua. Nhận định tạm ban đầu về stale resource đã được đính chính.

Lệnh điều phối chốt: `node --max-old-space-size=64 dataflow/runtime/target/g2c-20261225/native-run.mjs`. Native Maven dùng Java Temurin21.0.11/Maven3.9.15 offline, root POM giữ nguyên; filesystem locations pin ba thư mục SQL, đăng ký tường minh ba Java migrations V32/V40/V46. Không dùng classpath rộng để lẫn DataFlow schema.

[Runtime JSON chốt](../../../runtime/target/g2c-20261225/2026-12-25T11-43-39-529Z-d8055c/evidence.json), [migration log](../../../runtime/target/g2c-20261225/2026-12-25T11-43-39-529Z-d8055c/maven-migrate.log), [fence log](../../../runtime/target/g2c-20261225/2026-12-25T11-43-39-529Z-d8055c/maven-verify.log), [regression log](../../../runtime/target/g2c-20261225/2026-12-25T11-43-39-529Z-d8055c/maven-offline.log).

| Test method | Actual / chứng cứ |
|---|---|
| freshNativeSchema | 74 apply; validate; migrate lần2=0. Một bảng test-only effect, không phải migration domain mới. |
| committedReceiptAndExpiredCacheAreReadOnly | COMMITTED; purge cached body vẫn chứng minh effect1, không writer mới; TLS_AES_256_GCM_SHA384. |
| inflightCommitWaitsForActualNativeLedgerWriter | performance_schema lock wait thật; sau writer commit trả COMMITTED; effect1. |
| lockTimeoutIsUnverifiedWhileWriterMayStillCommit | Adapter trả UNVERIFIED sau timeout có giới hạn; writer về sau commit, effect1. |
| writerRollbackAllowsFencedPointInTimeAbsence | Quan sát wait; writer rollback, NOT_COMMITTED tại thời điểm fence; effect0/ledger rows0. |
| absentReaderFencesLaterWriterWithoutCreatingReservation | Missing-key/gap lock chặn writer; reader không INSERT reservation; same-key writer về sau effect1. |
| freshAuthorityDenialDoesNotReadLedgerOrCreateEffects | Deny trước ledger read/effect. |

Runtime dùng unchanged OperationLedger, current-authority test binding và SQL effect fixture. Không dùng mock làm MySQL PASS. Canonical WeeklyReport/projection thật, HTTP endpoints và provider grants chưa được nối; full Gate B/G6 NOT_RUN.

| Native final run metric | Actual |
|---|---|
| Project/service | utb-dataflow-g2c-ledger-2026-12-25t11-43-39-529z-d8055c / utb-demo-mysql |
| Container/server UUID | bee17e37528896412aa42bd83e2fd0c073dd3fd93e18648200c85d41378cf2e1 / 7b58ec89-0058-11f2-96c2-424206807414 |
| Schema/client port | utbridora_df_demo / 127.0.0.1:13309, internal3306 |
| Preflight RAM byte | 5.532.680.192 / 5.564.125.184 / 5.571.633.152 |
| Minimum host available / cgroup peak | 4.498.587.648 / 606.048.256 byte |
| Host sampled CPU peak | 32,76%; không phải full-stack benchmark |
| Start/stop UTC | 11:44:02 → 11:48:38, exit0/OOMfalse/restart0 |

Probe account chỉ SELECT/INSERT users và test effect table, SELECT/INSERT/UPDATE operation_records trong schema demo riêng. Observer chỉ có PROCESS và SELECT performance_schema/own ledger để chứng minh lock waits; đây là diagnostic grant trên disposable instance, không đề xuất cấp cho production. Connection kiểm UUID/schema/account/port trước dùng. Ba native containers/networks/volumes giữ stopped, không xóa failed probes.

## 3. T007 · Unit và runtime cleanup

ManagedRawFiles/OrphanCleanupService/JdbcRawCleanupMetadata được tạo mới, chưa tự đăng ký scheduler/bean/endpoint. Unit fixtures ở backend target trong workspace. Runtime fixtures có owner marker, UUID paths, bytes synthetic; clock được tiêm vào sau creation/mtime8ngày để thực thi thật grace rule. Không phải dữ liệu người dùng thật đã lưu8ngày.

| Lượt | Kết quả |
|---|---|
| backend-unit-r1.log | Compile FAIL do inner Lease type import; sửa tham chiếu kiểu, không đổi policy. |
| backend-unit-r2.log | Maven verify/repackage exit0; 75 tests, failure0/error0/skip1: 59 kế thừa +16 mới. Symlink case skip do Windows privilege; không công nhận PASS ca đó. |
| 11:56:41Z-9bfa04 | MySQL8cases, 7FAIL/1PASS; service fail-closed giữ bytes, stop0/AI preserved. |
| 12:01:03Z-bb7c1b | Chọn1ca chẩn đoán; SQL SELECT...FOR UPDATE bị deny cho read-only maintenance account. Không phải lỗi RAM. Stop0/AI preserved. |
| 12:04:09Z-e6df34 | Test compile FAIL vì fixture gọi helper package-private PersistenceJson từ package retention. Sửa mapper fixture giữ đúng strict options, không đổi helper production. Stop0/AI preserved. |
| backend-unit-r3.log | Exit0/repackage; 76 tests, 0failure/error, 1skip. Controlled Windows junction và lease giữa hai JVM PASS; symlink chưa có quyền vẫn SKIP. |
| 12:06:19Z-e3590b | 10 runtime cases, 9PASS/1FAIL; FOR SHARE/NOWAIT3572, reference preservation, audit deny1142/restore, Flyway validate/no-op/cross-scope/TLS PASS. Ca xóa orphan FAIL do audit dùng SYSTEM ngoài enum. Đã sửa SERVICE theo V3, không sửa schema; đang chạy lại. Stop0/AI preserved. |

[Failure đầu](../../../runtime/target/g2c-20261225/2026-12-25T11-56-41-881Z-9bfa04/maven-verify.log), [diagnostic SQL deny](../../../runtime/target/g2c-20261225/2026-12-25T12-01-03-078Z-bb7c1b/maven-verify.log). Sau chẩn đoán, đổi ROOT/run locking reads sang **FOR SHARE**, giữ nguyên grants hẹp. Bổ sung real NOWAIT publisher conflict case và migration/cross-scope regression; đang kiểm chứng, chưa gán PASS.

Grant maintenance dự kiến: SELECT trên11bảng, INSERT audit_log chỉ cho operator. Reader fault account không INSERT audit. Không UPDATE/DELETE/DDL/GRANT OPTION. Audit deny phải xảy ra sau quarantine và khôi phục bytes; commit không rõ phải giữ file. Giữ mọi source_record/receipt/manifest/frozen snapshot reference, active run và pending command. Không xóa metadata/receipt/key, không tạo EXPIRED giả.

## 4. Giới hạn tại checkpoint trước khi chốt

T006 prerequisite PASS; T007 đang sửa/kiểm chứng; T008 chưa chốt. Không nâng full test roots P09/S14 thành PASS chỉ nhờ các subcases này. No browser/API/CONFIRM/report writer end-to-end, no integrated NiFi-backend run.

CurrentServiceGrants vẫn fail-closed; credential_ref mapping/revocation contract chưa nối provider. G3 chưa bắt đầu. Gate0 PARTIAL, full GateA và B–E NOT_RUN. Actual effort UNKNOWN.

## 5. Kết quả chốt và nghiệm thu

### 5.1 Lượt chốt T007/T008

`2026-12-25T12-11-39-075Z-200ac3`: **10tests PASS, failure0/error0/skip0, Maven exit0**; sau đó offline verify/repackage exit0 với76tests, failure0/error0/skip1. [Runtime JSON](../../../runtime/target/g2c-20261225/2026-12-25T12-11-39-075Z-200ac3/evidence.json), [runtime log](../../../runtime/target/g2c-20261225/2026-12-25T12-11-39-075Z-200ac3/maven-verify.log), [offline log](../../../runtime/target/g2c-20261225/2026-12-25T12-11-39-075Z-200ac3/maven-offline.log), [JUnit đã chọn đúng phase/suite](../../../runtime/target/g2c-20261225/junit-summary.json).

| Method | Expected / Actual | Status |
|---|---|---|
| deletesOnlyOldOrphanAfterRealAuditCommit | Xóa orphan sau SQL audit commit, actor SERVICE đúng enum; file mất thật, audit1, retry thêm0effect | PASS |
| preservesRawMetadataAndPrepareReceiptNeededForReplay | Giữ bytes, source_record AVAILABLE và PREPARE receipt; audit0 | PASS |
| pendingCommandHoldsOtherwiseUnreferencedBlob | Giữ orphan có COMMAND REQUESTED cùng scope; IN_FLIGHT, audit0 | PASS |
| completedManifestReferenceIsRetainedEvenWithoutRawRow | Manifest COMPLETE còn rawFileId, không source_record vẫn giữ file | PASS |
| frozenSnapshotReferenceIsRetainedWithoutRawRow | Frozen snapshot còn reference, giữ file | PASS |
| publisherLeaseIsCheckedUnderRealParentLocks | OS lease đang giữ → LEASE_BUSY, không audit/xóa | PASS |
| missingAuditPrivilegeRestoresQuarantineWithoutDeletingBytes | File đã quarantine, INSERT audit bị MySQL1142; restore file, audit0, FAILED đúng | PASS |
| unknownScopeCannotDeleteManagedFile | Thiếu ROOT đã xác minh → fail-closed, giữ bytes | PASS |
| sharedParentFenceBlocksPublisherWithoutUpdatePrivilege | Shared ROOT lock chặn writer FOR UPDATE NOWAIT3572; hết TX writer khóa được; metadata UPDATE grant vẫn không có | PASS |
| migrationAndCrossScopeContractsRemainValidOnRetainedSchema | Flyway validate/no-op0, từ chối migrateFresh trên populated schema, đúng scope đọc được/wrong scope empty; TLS_AES_256_GCM_SHA384 | PASS |

Audit actor SYSTEM ban đầu không thuộc enum V3, là nguyên nhân ca xóa còn FAIL trong lượt9/10; bản chốt dùng SERVICE/DATAFLOW_RETENTION. Không sửa migration, enum, assertion hoặc mở rộng grants để né lỗi. Chính sách unknown commit/quarantine recovery có unit evidence, chưa fault-inject SQL commit ACK loss thật. Một lần PowerShell Docker-format diagnostic sai quoting đã dừng ở ownership guard trước SQL; không có mutation từ lệnh đó.

SQL fixture snapshot/COMMAND chỉ kiểm defensive reference retention, không phải CONFIRM hoặc report handoff nghiệp vụ hợp lệ. Clock cố định8ngày sau timestamp file, kể cả audit timestamp synthetic; wall-clock thực tế nằm trong JSON. Không dùng fixture này làm số liệu thực nghiệm8ngày hoặc full report validity.

### 5.2 Bộ test chốt theo suite

| Suite/phase | Tests | PASS | Failure | Error | SKIP |
|---|---:|---:|---:|---:|---:|
| Native fresh schema method | 1 | 1 | 0 | 0 | 0 |
| Native MySQL fence methods | 6 | 6 | 0 | 0 | 0 |
| Native scope19 +existing ledger3 +new adapter19 | 41 | 41 | 0 | 0 | 0 |
| DataFlow retention/migration scoped MySQL | 10 | 10 | 0 | 0 | 0 |
| Backend bootstrap8 +boundary7 +migration3 +retention17 +security40 +preview1 | 76 | 75 | 0 | 0 | 1 |

Không cộng các lần retry thành test độc lập. Chọn XML tường minh theo phase; XML MySQL IT còn trong surefire-reports không được tính vào offline76. Native root1+6 là hai invocation khác nhau, không chạy fresh migration lại trên populated schema. Ca symlink bị SKIP vì Windows privilege; controlled junction và cross-JVM lease thực tế PASS. Không ghi SKIP thành PASS.

Lệnh điều phối retention: `node --max-old-space-size=64 dataflow/runtime/target/g2c-20261225/retention-run.mjs`. Helper chỉ chạy module backend, Maven3.9.15 offline/private cache/settings, Java21.0.11, Boot4.1.2; forkCount0, heap208MiB/metaspace176MiB/codecache40MiB/SerialGC/CPUcount2. Runtime opt-in chỉ bật cho OrphanCleanupMySqlIT; offline tắt các MySQL opt-ins. Driver đòi exit0 +BUILD SUCCESS +fresh XML/expected count, không chỉ dựa wrapper exit.

### 5.3 Runtime ownership, dữ liệu và tài nguyên

Reuse container G2B `fd2ec2b4e07969a3de353201deed067dfe139ee081fb9855db823d59fb5aa25f`, project `utb-dataflow-g2b-2026-12-25t10-54-46-830z-0c88ca`, service df-mysql, UUID `a7ad8aab-0051-11f2-9c22-92529aaffab5`, schema utb_dataflow_demo, loopback13308. Không tạo instance DataFlow khác. Internal network/volume, image digest, mounts/limits và UUID/schema/account/internal3306 đều được guard. Relay TLS end-to-end đóng cuối lượt. Grants df_app và V1–V3 không đổi.

Tạo hai account maintenance synthetic riêng trong schema này: operator SELECT11bảng +INSERTaudit; fault reader SELECT11bảng. Không UPDATE/DELETE/DDL/GRANT OPTION; SHOW GRANTS được lưu trong runtime JSON. Hai account REQUIRE SSL. Các lần retry cuối dùng lại đúng protected maintenance credential, không lấy từ AI và không nâng quyền khi FOR UPDATE bị deny.

| Retention final metric | Actual |
|---|---|
| Ba mẫu preflight byte | 5.634.428.928 / 5.664.833.536 / 5.664.677.888 |
| Ngay trước start | 5.664.980.992byte |
| Host available thấp nhất / sau cleanup | 4.769.849.344 / 5.595.422.720byte |
| Cgroup peak | 488.226.816byte |
| Host sampled CPU peak | 31,11% |
| OOM/oom_kill/swap/guard/restart | 0 |
| Start/stop UTC | 12:12:01 →12:17:05; exit0 |

History V1–V3/checksums giữ nguyên như G2B; validate/migrate lần2 thực thi0. Sau các lượt G2C giữ synthetic metadata để review: source_connection37, ingestion_batch8, source_record3, snapshot6, receipt3, audit1, report_sync3; source_identity/processing_result/work_item/work_evidence đều0. Không DELETE metadata, reset/clean/repair/drop/truncate. G2B cuối phiên0rows là lịch sử, không còn là precondition đúng cho volume sau G2C. Không chạy lại runner G2B yêu cầu rỗng hoặc xóa dữ liệu để ép retry.

### 5.4 T008 · Contract regression và traceability

| Boundary | Bằng chứng mới trong G2C | Giới hạn |
|---|---|---|
| Migration/database | Native fresh74; DataFlow parser3/static constraints, validate/no-op0 và populated-fresh deny trên MySQL; G2B empty-schema freshV1–V3 là evidence kế thừa | Không lặp fresh DataFlow schema trong G2C; không root migration application server thật |
| Current authorization | Native scope19 và DataFlow security40 chạy lại; spoof/current authority/revoke/provider-absent fail-closed | Trusted ports dùng provider fixtures, không xác nhận browser/runtime current-grant provisioning |
| Scoped persistence | Đúng scope ROOT/child/run đọc được, wrong-scope child/run empty trên MySQL; native authority denial và post-lock revoke unit | API handlers/browser không triển khai trong G2C |
| Ledger recovery | Adapter19unit +6runtime, lock waits/gap fence/TTL cache purge/canonical effect fixture | Canonical WeeklyReport/projection thật và native writer handoff chưa nối |
| Retention/audit | OS lease/JVM/junction/age/error recovery; readonly parent fence3572, real audit deny1142/restore và actual purge/audit1 | Symlink privilegeSKIP; unknown SQL commit ACK loss/crash/integrated publisher race chưa runtime proof |

Registry mapping T006 tới DF-TC-034/062/063/036/037/061/065; T007 tới DF-TC-043/045/046/025/029/031/067/052/056/068/079; T008 tới DF-TC-038/039/040/050/051/046/052/056/068/078. Chỉ xác nhận các subcases ở trên; **full roots vẫn NOT_RUN** cho đến khi API/UI/pipeline/G6/G9 tương ứng hoàn tất. Không tự tạo requirement hoặc sửa RTM/SRS để đổi trạng thái.

### 5.5 Safety và nghiệm thu

[Runtime safety](../../../runtime/target/g2c-20261225/final-runtime-safety.json):3native demo probes +1DataFlow DB reuse đều stopped, exit0/OOMfalse/restart0;4internalnetworks không endpoint,4volumes giữ nguyên. NiFi stopped. Năm AI containers/mount references khớp từ native preflight đầu tới cuối G2C, cùng stopped; không đọc source/worktree/env/DB AI hoặc HTTP8080. Java helper0, các cổng8080/13308/13309/13318/13319/18443/18444 không listener. Plaintext synthetic root mount đã dọn sau stop; protected backups giữ riêng.

[Source safety](../../../runtime/target/g2c-20261225/final-source-safety.json):146file kế thừa,80nativeSQL và4Java migration/helper fingerprints; chỉ isolation-plan.md đổi có chủ đích. Không mất status entry, không ngoài whitelist;8newJava +2newMD. Root POM, OperationLedger, native migrations, DataFlowV1–V3, G2A, frontend, producer, spec/plan/ZIP/HTML giữ nguyên. Git diff/cached diff check exit0. Tài liệu UTF-8 và local links được kiểm; không source app đã có nào bị sửa.

[Credential scan](../../../runtime/target/g2c-20261225/credential-scan.json):9bundles synthetic DPAPI giải bảo vệ trong bộ nhớ dưới đúng CurrentUser, đối chiếu exact values với174file source/tài liệu/log/XML/JSON trong phạm vi, findings0. Source/docs đồng thời qua pattern scan. Sandbox scan đầu không giải DPAPI hợp lệ đã bị assertion chặn, không coi PASS; lượt CurrentUser hợp lệ mới được công nhận. Không xuất plaintext values hoặc link protected credential backup trong báo cáo.

| Task | Implementation status | Test status | Expected / Actual | Limitations |
|---|---|---|---|---|
| DF-G2-T006 | SOURCE_IMPLEMENTED | UNIT_VERIFIED, MYSQL_VERIFIED, prerequisite PASS | Scoped read/fence đúng binding; thiếu proof/timeout giữ UNVERIFIED; không reserve/effect từ reader | Full native report/provider/API GateB NOT_RUN |
| DF-G2-T007 | SOURCE_IMPLEMENTED | UNIT_VERIFIED, MYSQL_VERIFIED, FILESYSTEM_RUNTIME_VERIFIED, PASS trong phạm vi đã chốt | Chỉ orphan ≥7ngày, locks/lease/reference guard; audit rồi purge, preserve/restore fail-closed | Một symlinkSKIP; publisher integration/crash/final retention hardening NOT_RUN |
| DF-G2-T008 | REGRESSION_COMPLETED | CONTRACT_VERIFIED, MYSQL_VERIFIED, PASS trong phạm vi foundation | Migration/static/current-authority/scoped contracts qua bộ regression mới; lịch sử G2A/G2B không tính như lượt mới | Không browser, business handlers, full system tests hoặc integrated NiFi |

**G2C PASS; G2/T001–008 PASS trong phạm vi foundation/prerequisite của từng subphase, với các giới hạn trên.** Gate0 PARTIAL. Standalone NiFi prerequisite PASS kế thừa; full GateA/B–E NOT_RUN. Actual effort UNKNOWN. Không Git mutation/commit/push/merge, restart Docker/WSL/prune, business API ngoài hoặc deploy. **Dừng tại G2C; G3 NOT_STARTED.** Task kế tiếp khi được chỉ thị là DF-G3-T001, phải dùng managed publisher lease/ROOT-run protocol và chốt current-grant binding trước provider runtime.

