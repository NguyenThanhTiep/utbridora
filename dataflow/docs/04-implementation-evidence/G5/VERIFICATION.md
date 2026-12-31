# G5 — Verification

30/12/2026 (+07). **IN_PROGRESS; T001–T005 chưa nghiệm thu.** [Báo cáo và traceability](G5_EVIDENCE_DECISIONS_AND_REPORT_SNAPSHOT_REPORT.md).

| Nhóm | Actual | Giới hạn |
|---|---|---|
| G4 closeout | PASS với ngoại lệ lịch sử 83 dòng | Dual03 vẫn FAIL; RESTORED=NO; không miễn trừ bảo toàn G5 |
| Backend core05 | 534/534 XML PASS, exit0 | Chưa bao gồm source/test được bổ sung sau snapshot df05 |
| Contract và renderer | Có unit test thực trong suite trên | Chưa thay Golden S1 SQL |
| Factory G5 | Unit chặn target/cổng/role/proof sai | Chưa mở DB G5 |
| PREVIEW/CONFIRM SQL | NOT_RUN | Không dùng mock để nghiệm thu |
| Concurrency/rollback/replay | NOT_RUN | Cần MySQL và transaction độc lập |
| Native session/CSRF/dual | NOT_RUN | Cần schema native mới và sentinel |
| Runtime cleanup | Không có DB G5 đã khởi chạy | Tiếp tục kiểm sau runtime |

Run [G5](../../../runtime/target/g5-20261230T033326130Z-1c5c835d/authorization.json), [core05 XML](../../../runtime/target/g5-20261230T033326130Z-1c5c835d/g5-core05-junit/summary.json). Không cộng retry hay test kế thừa vào số test mới. Sẽ append trạng thái source cuối và toàn bộ lượt runtime ở dưới.


## Checkpoint cuối — 2026-12-30 11:45:55 (+07)

**G5 PARTIAL; T001–T005 PARTIAL; STOPPED_AT=G5.** [Báo cáo cuối và phương án cần duyệt](G5_EVIDENCE_DECISIONS_AND_REPORT_SNAPSHOT_REPORT.md).

| Kiểm chứng | Actual cuối | Evidence / giới hạn |
|---|---|---|
| Backend verify/repackage | 555PASS,0FAIL/ERROR/SKIP | [XML](../../../runtime/target/g5-20261230T033326130Z-1c5c835d/g5-core10-junit/summary.json),147 source pins |
| Native selected unit/contract | 38PASS,0FAIL/ERROR/SKIP | [XML](../../../runtime/target/g5-20261230T033326130Z-1c5c835d/g5-native-unit03-junit/summary.json),966 native source pins |
| Native migration | Fresh74,validate PASS,no-op0; resume no-op0 | [Fresh](../../../runtime/target/g5-20261230T033326130Z-1c5c835d/g5-native-sql01-migration-junit/summary.json), [Resume](../../../runtime/target/g5-20261230T033326130Z-1c5c835d/g5-native-sql02-migration-junit/summary.json); current max version75 |
| Native session/permission/CSRF/sentinel | 5/5 PASS thực | [SQL](../../../runtime/target/g5-20261230T033326130Z-1c5c835d/g5-native-sql02-native-isolation-junit/summary.json); JDBC thật, mock servlet; không HTTP/browser E2E |
| XML độc lập | 599 final unique;103 mới/496 cũ rerun | [Parser ledger](../../../runtime/target/g5-20261230T033326130Z-1c5c835d/xml-final-review.json); không cộng retries |
| DF bootstrap | FAIL trước schema/Flyway | [Runtime](../../../runtime/target/g5-20261230T033326130Z-1c5c835d/g5-sql01-runtime.json); unsupported CLI option, không do RAM |
| DF migration/SQL24 / dual | NOT_RUN | Giữ failed instance; không được tự tạo thứ ba |
| S1 / decision-only / EMPTY / races | NOT_RUN trên DF | Test code/units không thay SQL acceptance; còn mandatory variants cần hoàn thiện |
| Bảo toàn native | 264/264 trước lượt02;204/204 baseline đầu | [Final QA](../../../runtime/target/g5-20261230T033326130Z-1c5c835d/final-qa-03.json); session sentinels/attrs giữ qua cron |
| Runtime cleanup | DF exited1 bootstrap;native stopped exit0;no listeners/java | Không force stop; giữ đúng2 volume/instance |
| Monitor limitation | docker-exec137 trong cleanup; không OOM; CPU/disk continuous NOT_COLLECTED | [Review](../../../runtime/target/g5-20261230T033326130Z-1c5c835d/cleanup-monitor-review.json); source correction syntax-only, không che lịch sử |
| Source/old evidence |346 artifact pin không drift;9 shared files đổi có phép | G3 phase/flow/evidence0; source hash3 shared ingestion/read/link classes đã đổi, cần SQL regression |
| Protected/AI/Git |86 metadata không đổi;8080 actions0/observed change0;Git mutation0 | Old volume contents NOT_INSPECTED; không truy cập worktree AI |

Lượt đỏ: core02/core06/native-unit02 compile; core03 một assertion; nativeSQL01 một CSRF assertion. Lượt sửa giữ nguyên golden/assertions. TLS cipher đã kiểm; CA/hostname NOT_VERIFIED. Native source không đổi sau native04; hai lớp DF thực sự dùng ở native SQL byte-identical giữa DF09 và DF10. Không tái sử dụng SQL G4 cũ như regression current shared source mới.

[Facts G5](../../../runtime/target/g5-20261230T033326130Z-1c5c835d/final-facts.json), [manifest và safety](../../../runtime/target/g5-20261230T033326130Z-1c5c835d/final-qa-03.json). Đề xuất cần chủ dự án duyệt: đúng một DF replacement G5-R1 với identity/volume mới, giữ failed DF và native G5 hiện có, không G6. Giới hạn hiện hành một DF+một native đã dùng hết, nên chưa tự thực thi.


## G5-R1 — Tiếp tục có kiểm soát — 2026-12-30 14:14:33 (+07)

**IN_PROGRESS; chưa nghiệm thu lại T001–T005.** Được duyệt đúng một DF replacement; không tạo native mới. Instance DF lỗi cũ giữ nguyên exited 1. Native retained chưa khởi động trong R1 tại checkpoint này.

- [Checkpoint R1](../../../runtime/target/g5-r1-20261230T062643679Z-243a42d9/checkpoint.json), [allocation ledger](../../../runtime/target/g5-r1-20261230T062643679Z-243a42d9/allocation-ledger.json), [defects](../../../runtime/target/g5-r1-20261230T062643679Z-243a42d9/defects-r1.json).
- Replacement: `e74f2e0fee2210ad7bbd1611dffccfd4e6a2740c4b54341e5ca4bdb0418cad74`; UUID `ab7b5a79-041d-11f2-9193-82979de2780d`. Migration V1–V3 và assertions cấu trúc đã PASS; schema BIN.
- Backend core03: 587 PASS, 0 FAIL/ERROR/SKIP. [XML](../../../runtime/target/g5-r1-20261230T062643679Z-243a42d9/r1-core03-junit/summary.json).
- SQL01: 3/24 PASS, 5 FAIL, 16 ERROR. Giữ toàn bộ [XML lỗi](../../../runtime/target/g5-r1-20261230T062643679Z-243a42d9/r1-df-sql01-confirmation-junit/summary.json). Đã sửa current read snapshot từ FOR UPDATE sang FOR SHARE dưới ROOT exclusive lock; không cấp quyền UPDATE/DELETE snapshot. Sửa fixture proof dùng thời điểm request, giữ TTL20 giây. SQL02 đang kiểm chứng lại; chưa công bố PASS.
- SQL01 RAM thấp nhất 4.971.917.312 byte; monitor không lỗi, protected metadata không đổi, cleanup không lỗi. [Runtime](../../../runtime/target/g5-r1-20261230T062643679Z-243a42d9/r1-df-sql01-runtime.json). Áp dụng reserve 5% đúng manifest R1; không đổi mặc định môi trường khác.
- Các test bổ sung F03, hai chiều race và dual native–DF đã viết nhưng chưa chạy tại checkpoint này; không thay bằng chứng SQL hoặc E2E. Không khởi động NiFi/G6.

Lịch sử trước mục R1 được giữ nguyên theo SHA-256 prefix; số test retry không cộng thành test mới.


## G5-R1 — Verification cuối — 2026-12-30 16:35:41 (+07)

**G5_R1_STATUS=PASS; G5_T001–T005=PASS; G5_STATUS=PASS; STOPPED_AT=G5.** Checkpoint hiện hành thay trạng thái G5 lịch sử ở trên; giữ nguyên prefix và các lượt đỏ. [Báo cáo chi tiết](G5_EVIDENCE_DECISIONS_AND_REPORT_SNAPSHOT_REPORT.md), [facts cuối](../../../runtime/target/g5-r1-20261230T062643679Z-243a42d9/final-facts.json), [task acceptance map](../../../runtime/target/g5-r1-20261230T062643679Z-243a42d9/final-task-acceptance-map.json).

| Nhóm cuối | PASS unique | Attempt | Maven exit |
|---|---|---|---|
| backend-unit | 587 | `r1-core07` | 0 |
| native-unit | 38 | `r1-native-unit02` | 0 |
| df-migration | 1 | `r1-df-sql08-migration` | 0 |
| native-validated | 1 | `r1-native-sql01-validated` | 0 |
| original-g5-sql24 | 24 | `r1-df-sql08-confirmation` | 0 |
| g5-durable-extra | 31 | `r1-df-sql08-confirmation` | 0 |
| g5-races | 11 | `r1-df-sql07-confirmation` | 0 |
| shared-regression56 | 56 | `r1-df-sql04-confirmation` | 1 |
| native-isolation | 5 | `r1-native-sql01-selected` | 0 |
| native-df-dual | 10 | `r1-dual01-dual` | 0 |

[Parser XML độc lập](../../../runtime/target/g5-r1-20261230T062643679Z-243a42d9/final01-xml-review.json):764unique,0FAIL/ERROR/SKIP; không cộng retry/phaseXML cũ. Original24 tách extra42(31durable+11races),shared56 chạy lại trên DF mới. SQL04 toàn lượt exit1 do hai race lỗi cũ; chỉ chọn56regression xanh với [closure proof source cuối](../../../runtime/target/g5-r1-20261230T062643679Z-243a42d9/legacy56-current-source-proof.json),11race thay thế cuối đã xanh.

- [DF08/native04 source+51screening](../../../runtime/target/g5-r1-20261230T062643679Z-243a42d9/final-source-and-screen-review.json):162/988pins khớp source hiện tại; [207main payload byte-identical](../../../runtime/target/g5-r1-20261230T062643679Z-243a42d9/cp-final01-classpath-equivalence.json); [2JAR không test/private artifact](../../../runtime/target/g5-r1-20261230T062643679Z-243a42d9/package-final01-package-review.json). Backend verify/repackage587 và nativeunit38 đều exit0.
- [Defects và lượt đỏ](../../../runtime/target/g5-r1-20261230T062643679Z-243a42d9/final-defect-ledger.json): sửa immutable readFOR SHARE, scalar-before-coverage, freshTTL20/globalreadproof; sửa deadlock ROOT bằng exactPRIMARY/currentrecheck/service-ownedTX. Giữ assertions/golden/grants và toàn attempt.
- [Runtime/data safety](../../../runtime/target/g5-r1-20261230T062643679Z-243a42d9/final-runtime-review.json): đúng1DF replacement/0native mới; failedDFcũexited1; nativeUUID giữ; nativeparent325/264/204,sentinel/attributes giữ;386native và21.188DF rows trước dual giữ,grants không đổi. Không cộng subset/attempt.
- [RAM18monitor/662mẫu](../../../runtime/target/g5-r1-20261230T062643679Z-243a42d9/resource-final01-resource-review.json): reserve5% chỉ R1; min4.304.269.312byte≈4,009 GiB;0OOM/swap/restart;0gap≥30s;1pre-startCPUfield thiếu, disk đủ. [PID+creation ownership](../../../runtime/target/g5-r1-20261230T062643679Z-243a42d9/final-process-ownership-review.json):0recordedhelperalive;29PID-onlyfalsepair được loại theo ancestry/time,không dừng process hệ thống. Không nâng NFR/gate.
- [Credential seal](../../../runtime/target/g5-r1-20261230T062643679Z-243a42d9/seal01-credential-seal.json):243fixtureprivatekeysDPAPI/ACL,0plaintext còn; parent nguyên. [Static/prefix/Git/UTF8/link](../../../runtime/target/g5-r1-20261230T062643679Z-243a42d9/review-final01-static-safety.json); [scanpublic cuối](../../../runtime/target/g5-r1-20261230T062643679Z-243a42d9/scan-final01-public-secret-scan.json).
- MySQL/session/JPA/authority/dual thực; servlet/in-process, không HTTPsocket/browser. CipherTLS verified;CA/hostnameNOT_VERIFIED. Nativewriter/NiFi/UI/fullA–E NOT_RUN. G4/G3 lịch sử giữ, không dùng ngoại lệ83 cho G5.
- Cleanup:2DBđãchạyexited0;failedDFexited1;0listener13338/13339,0privateendpoint,0ownedhelper. Giữ3instance/volume/schema/fixtures. AI8080actions0/observedchange0;protectedmetadata87khôngdrift,oldvolumesNOT_INSPECTED;Gitmutation0.

P09 DF-G6-T001: G5-T004 đãMET,G2-T006giữPASSlịch sử. **G2C-PRE01cònPLANNED**, phải làm trước G6-T001; R1 không cấp quyền thực hiện. **READY_FOR_G6=NO_PENDING_PRE01**; chưaG6/writer/UI/NiFi.

| Trường | Kết quả cuối |
|---|---|
| G5_R1_STATUS / G5_STATUS | PASS / PASS, giới hạn tầng kiểm chứng ghi dưới |
| NEW_DF_REPLACEMENT_COUNT / NEW_NATIVE_COUNT | 1 / 0; tổng G5 giữ 3 instance |
| FAILED_DF_UNTOUCHED / RETAINED_NATIVE_IDENTITY | YES, exited1 / ID và UUID đúng parent |
| DF_MIGRATION_V1_V3 / NATIVE_VALIDATED | FRESH3 một lần, validate PASS, no-op0 / VALIDATED no-op0, không FRESH native |
| G5_T001 / T002 / T003 / T004 / T005 | PASS / PASS / PASS / PASS / PASS |
| DF_SQL_ORIGINAL_24 / EXTRA / DUAL / SHARED_REGRESSION | 24/24 / 42/42 (=31+11) / 10/10 / 56/56 |
| PREVIEW_WRITES / CONFIRM_EFFECTS / REPLAY_EXTRA_EFFECTS | 0 / một bộ effect nguyên tử cho CONFIRM mới hợp lệ / 0; không diễn giải thành một dòng SQL |
| S1 / DECISION_ONLY / EMPTY / F03 / RACES | PASS / PASS / PASS / 18/18 backend PASS / 11/11 bổ sung PASS |
| TESTS_FINAL / FAIL / ERROR / SKIP / NOT_RUN / INHERITED | 764 unique / 0 / 0 / 0 / 0 mandatory G5; các tầng ngoài phạm vi NOT_RUN / 0 XML phase cũ dùng thay actual |
| RAM_RESERVE / BUDGETS / MIN_AVAILABLE | 5%=842.464.666 byte chỉ manifest R1, mặc định khác20%; mỗi MySQL1GiB/CPU1, whole-JVM1280MiB, helper≥512MiB hoặc observed+256MiB; min4.304.269.312byte≈4,009 GiB |
| OOM / SWAP / MONITOR_GAPS | 0 / 0 / không gap≥30s; một field CPU thiếu; giới hạn PID-only được ghi rõ |
| NATIVE_PRESERVATION / SENTINELS / DF_PRESERVATION | native386/386 trước dual và parent325/264/204 giữ; sentinel/attributes giữ; DF21.188/21.188 trước dual giữ; không cộng các subset hoặc attempt |
| G3_PHASE_CHANGES / SHARED_HOOKS / NIFI_STARTS / G6_ACTIONS | 0 / R1 không sửa, giữ thay đổi G5 trước R1 và đã hồi quy hiện hành56 / 0 / 0 |
| AI_8080_ACTIONS / OBSERVED_CHANGES | 0 / 0 theo metadata và listener thụ động; không HTTP8080 |
| CLEANUP | DF/native exited0, OOMfalse,restart0; failed DF vẫn exited1; helper0/listener0/private endpoints0; giữ toàn bộ volume/schema/fixture/evidence |
| READY_FOR_G6 / REMAINING_PREREQUISITES | NO_PENDING_PRE01; dependency P09 G5-T004 đã MET, G2-T006 kế thừa PASS; cần G2C-PRE01 trước G6-T001 và chỉ thị giai đoạn kế tiếp |
| STOPPED_AT | G5 |

