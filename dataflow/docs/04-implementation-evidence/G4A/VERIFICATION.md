# G4A — Verification

Ngày29/12/2026 (+07). **G4A PARTIAL; T001 PARTIAL; T002 PARTIAL.** [Báo cáo đầy đủ](G4A_VALIDATION_AND_SOURCE_OWNERSHIP_REPORT.md). Source đã nối production CHUNK và được kiểm offline; còn quyết định/authority/SQL proof.

| AC / task | Actual | Evidence | Giới hạn |
|---|---|---|---|
|T001 required/native/status/length|SOURCE_IMPLEMENTED;UNIT/CONTRACT_VERIFIED;exact enums/no coercion|QualityServiceTest56cases;[summary](../../../runtime/target/g4a-20261229T065839042Z-079d6338/test-summary.json)|Đơn vị source length code points kế thừa cần xác nhận |
|T001 date/week|Strict ISO/offset/calendar/microsecond/UTC;A workDate half-open VN|QualityServiceTest/CoreRowClassifierTest|B activity chưa chốt;outside có reason, không primary enum mới |
|Week/period boundary|STATIC_VERIFIED adapter→WeeklyReportPolicy giữ REPORT_WEEK_INVALID|[Native source](../../../../src/main/java/vn/utbridora/auth/dataflow/DataflowScopeAdapter.java)|Không native integration hoặc API mới |
|T002 scoped alias|Current scoped+connection ACTIVE/version/FOR SHARE;no fuzzy/cache|SourceIdentityServiceTest7cases|ROOT/current grant tại caller;MySQL NOT_RUN |
|T002 unavailable/revoke/route|UNVERIFIABLE→503;request deny trước receipt;hồi quy current scope/filter/expiry|G4AGoldenAndChunkTest;IngestChunkServiceTest;security40cases|Không full TC039/051 integration |
|T002 wrong subject/redaction|Trusted provider branch+scrub+SCOPE audit;MOCK_MVC_VERIFIED|G4AProductionMvcTest;QualityServiceTest|O20 absence chỉ UNKNOWN;production wrong-subject proof thiếu |
|Errors/audit|fieldPath/code/severity/rawValueRef;FAILED scope audit;rollback intent ở3fault steps|G4AAuditRepositoryTest;G4AGoldenAndChunkTest|Không SQL delta claim |
|Golden quality|20occurrence;16qua/4INVALID|[Golden](../../../runtime/target/g4a-20261229T065839042Z-079d6338/golden-summary.json)|O20 DF_UNKNOWN_IDENTITY actual |
|Golden CHUNK|A6/2/3;B6/2/1;tổng12/4/4|[A terminals](../../../runtime/target/g4a-20261229T065839042Z-079d6338/final-module-04/target/g4a-ingest-A-occurrences.json),[B terminals](../../../runtime/target/g4a-20261229T065839042Z-079d6338/final-module-04/target/g4a-ingest-B-occurrences.json)|Repository/TX model;PREPARE golden seeded;không4SQLreceipts |
|Compile/build|verify/repackage exit0;source/snapshot hashes khớp|[Log](../../../runtime/target/g4a-20261229T065839042Z-079d6338/final-build-04.log),[pin](../../../runtime/target/g4a-20261229T065839042Z-079d6338/final-module-04-snapshot.json)|JAR mới riêng,không thay active G3 build |
|SQL IT mới|8roots COMPILE_VERIFIED|DataflowG4AMySqlIT.class trong module cuối|MYSQL_RUNTIME_NOT_RUN;default off |
|Safety|[QA](../../../runtime/target/g4a-20261229T065839042Z-079d6338/final-qa.json),[safety](../../../runtime/target/g4a-20261229T065839042Z-079d6338/final-safety.json),[scan](../../../runtime/target/g4a-20261229T065839042Z-079d6338/secret-scan.json)|Source/Git/fixture/cache/history checks|Live NOT_INSPECTED |

## Kết quả chốt, không cộng retries

| Nhóm | Tổng | PASS | FAIL | ERROR | SKIP | NOT_RUN riêng |
|---|---:|---:|---:|---:|---:|---|
|Tests mới cuối|74|74|0|0|0|0 |
|Hồi quy offline chạy được|197|196|0|0|1|1lease-holder extra JVM không chọn chạy |
|Tổng XML cuối|271|270|0|0|1|Không cộng ca chưa chạy |
|MySQL IT G4A|8planned|0|0|0|0|8;compile verified |

Baseline197;T00144;T00231;final01 266;final02 268 với2matcher failures;final03 268;final04 271 chốt. Lượt lỗi giữ XML/log; sửa capture raw args giữ số placeholder/args/outcome, không bỏ assertion hoặc đổi failure thành skip. [Test summary](../../../runtime/target/g4a-20261229T065839042Z-079d6338/test-summary.json),[JUnit](../../../runtime/target/g4a-20261229T065839042Z-079d6338/junit-final.json),[XML](../../../runtime/target/g4a-20261229T065839042Z-079d6338/final-module-04/target/surefire-reports). Không cộng195/198SQL-offline lịch sử G3 hoặc65static tests.

Một JVM;Java21/Maven3.9.15;-B -ntp -o -DforkCount=0. Cache/settings G4A riêng;environment allowlist không credential thật. [RAM8samples](../../../runtime/target/g4a-20261229T065839042Z-079d6338/memory-summary.json) đều≥1,5GiB;min5.401.645.056byte chỉ screening, không peak RSS/continuous minimum. Guard fullstack8.201.696.871byte không thay.

## Source và ranh giới G3

Core facade→QualityService;typed identity→SourceIdentityService, chỉ trong CHUNK effect mới sau current auth/binding/receipt. Error projections scrub, không raw log. Signature :g4a-v1 tránh reuse result cũ; receipt replay không tái validation/effect. MANIFEST read-only và expiry14ngày giữ nguyên. [Diff](../../../runtime/target/g4a-20261229T065839042Z-079d6338/source-diff.patch),[changes](../../../runtime/target/g4a-20261229T065839042Z-079d6338/changes.json),[baseline429pins](../../../runtime/target/g4a-20261229T065839042Z-079d6338/baseline.json).

S10 copies byte-identical manifest, ordinal/locator/native types giữ. Không DUPLICATE processing primary hoặc primary EXCLUDED_WITH_REASON;không auto link/work/selection/confirm. Không full TC049,6works/12links/W42/W47/S1 acceptance.

## Phần còn lại phải khép trong G4A

- Chốt B activity/length unit; kiểm week/placement ở current authority boundary thật, giữ REPORT_WEEK_INVALID.
- Có căn cứ scoped-authority để phân biệt O20 wrong subject/unknown alias; không special-case sentinel hoặc query toàn DB.
- Quyền riêng để chạy8IT trên instance/fixtures G4A mới;không retained hoặc mở guard/port.
- T001/T002 giữ PARTIAL đến đủ AC;không chuyển thiếu sót sang G4B/G9.

G3A PASS là lịch sử đúng build đã pin. Retry01 PARTIAL/persistenceFAIL/CNOT_RUN/9diff/16UNKNOWN/POL01–05 chưa duyệt. FIX02A/G3B.2B/T005–T008/Gate0 PARTIAL;fullA–E NOT_RUN;FIX02B NOT_STARTED. Audit gaps chuẩn bị/relayexit1 lịch sử giữ nguyên.

Docker/NiFi/SQL live/retained contents/AI8080/Git mutation/deploy/external API **đều0**. Live **NOT_INSPECTED**. Không sửa G3 reports/runner/flow/claim/lease/expected hash hoặc default config/schema/native/frontend/plan/SRS. Dừng G4A,không runtime hoặc phase sau.



## G4A-FIX01 — 29/12/2026 (+07)

**Đã áp dụng DEC-001–003 (USER_CONFIRMED). Source/UNIT/CONTRACT/MOCK_MVC/COMPILE verified; G4A/T001/T002 vẫn PARTIAL.** [Báo cáo mục9](G4A_VALIDATION_AND_SOURCE_OWNERSHIP_REPORT.md). Nội dung “B activity/length chưa chốt” phía trên là lịch sử, đã được thay thế trong FIX01.

| Decision / AC | Actual | Evidence / giới hạn |
|---|---|---|
| DEC-001;T001;FR006/BR007–009/NFR003;TC048/049 | B dùng updatedAt native→UTC instant→VN half-open week; A workDate; valid B trong tuần không warning unknown | 46week/Unicode cases +2CHUNK/SQL-binding cases; native period guard chỉ đọc source |
| DEC-002;T001 | Source strings đếm code point, kể cả parser taskSystemId/projectId; bytes/count limits giữ | 199ASCII+emoji/200CP, combining e+dấu sắc, boundary/+1 mọi field; raw/offset giữ |
| DEC-003;T002;FR007/BR001/010/NFR004/005;TC039/050/051 | Successful absence UNKNOWN/INVALID; error/unverifiable503; only trusted wrong-owner →WRONG_SUBJECT | Không có suitable production attestation trong boundary đã kiểm; FK contradiction503 |
| Identity/privacy | Four outcomes riêng, same name/email/alias khác connection không ghép; no cached grant bypass | Typed provider/model tests +real in-memory controller/service/handler; không SQL thật |
| Scope failure audit | Chỉ có trusted WRONG_SUBJECT branch/model mới phát SCOPE_VALIDATION_FAILED | UNKNOWN không tạo audit sai chủ; current O20 không proof production |
| New signature | :g4a-v2 cho effect mới; không reuse v1; receipt replay vẫn original/no new audit | [Test summary](../../../runtime/target/g4a-fix01-20261229T090945255Z-4b0878fe/test-summary.json); old rows/builds không backfill |
| Rollback | Authority lỗi sau row đầu →503, rollback requested/no receipt; giữ raw | Model TX, không persisted DB delta claim |

### Golden: hai cột không trộn bằng chứng

[20row comparison](../../../runtime/target/g4a-fix01-20261229T090945255Z-4b0878fe/final-module-02/target/g4a-fix01-golden-comparison.json), [summary](../../../runtime/target/g4a-fix01-20261229T090945255Z-4b0878fe/golden-summary.json). “Đường hiện có” là real SourceIdentityService/QualityService với scoped JdbcTemplate **unit model**; không runtime SQL. Provider thứ hai là TEST-ONLY attestation, không wired production.

| Record / tầng | Đường hiện có | Provider giả lập / giới hạn |
|---|---|---|
| O01–O16 | Field/identity qua; week determined/inWeek=true; 4duplicate occurrence vẫn giữ | Không suy selected/link/work từ validation |
| O17 | INVALID DF_DATE_INVALID; week undetermined do workDate sai | Không gán outside-week thay lỗi ngày |
| O18 | INVALID DF_REQUIRED_VALUE/workRef; date/week riêng vẫn kiểm | Không drop occurrence |
| O19 | INVALID DF_UNKNOWN_IDENTITY | Vẫn UNKNOWN, không fake wrong-owner |
| O20 | **INVALID DF_UNKNOWN_IDENTITY** | **DF_WRONG_SUBJECT chỉ model**; mismatch với expected S10 được giữ, không sửa fixture/kỳ vọng |
| CHUNK model | A6/2/3;B6/2/1;tổng12mới/4dup/4invalid | PREPARE seed; không claim4SQLreceipt |
| SQL/work/link/selection/snapshot | NOT_RUN/không triển khai FIX01 | Không full TC049/6works/12links/S1 acceptance |

### XML cuối và tài nguyên

| Nhóm | XML / planned | PASS | FAIL | ERROR | SKIP | NOT_RUN riêng |
|---|---:|---:|---:|---:|---:|---|
| FIX01 mới |62|62|0|0|0|0 |
| Regression trên source chốt |271|270|0|0|1|1extra lease-holder JVM không chọn |
| Tổng cuối |333|332|0|0|1|Không cộng retries |
| MySQL IT |9=8old+1new|0|0|0|0|9;compile verified |

Focus01=114PASS;focus02=60PASS;final01=333/332PASS/1SKIP trước FK hardening;final02=333/332PASS/1SKIP source chốt. Không test failure, không bỏ assertion. [JUnit](../../../runtime/target/g4a-fix01-20261229T090945255Z-4b0878fe/junit-attempts.json), [XML](../../../runtime/target/g4a-fix01-20261229T090945255Z-4b0878fe/final-module-02/target/surefire-reports), [log](../../../runtime/target/g4a-fix01-20261229T090945255Z-4b0878fe/final-build-02.log), [snapshot](../../../runtime/target/g4a-fix01-20261229T090945255Z-4b0878fe/final-module-02-snapshot.json). Không cộng271/74G4A cũ hoặc195/198/65 lịch sử vào số test mới FIX01.

Profile offline một JVM Java21/Maven3.9.15;-B -ntp -o -DforkCount=0;cache/settings/temp/CWD/user.dir riêng,environment allowlist,SQL flags=false. [RAM4samples](../../../runtime/target/g4a-fix01-20261229T090945255Z-4b0878fe/memory-summary.json) trước start đều≥1,5GiB, min7.183.450.112byte; không peak RSS/continuous minimum. Fullstack8.201.696.871byte không thay.

### QA và phần chưa khép

[Baseline634pins](../../../runtime/target/g4a-fix01-20261229T090945255Z-4b0878fe/baseline.json), [decision/authority/length register](../../../runtime/target/g4a-fix01-20261229T090945255Z-4b0878fe/decision-authority-and-length-register.json), [changes](../../../runtime/target/g4a-fix01-20261229T090945255Z-4b0878fe/changes.json), [QA](../../../runtime/target/g4a-fix01-20261229T090945255Z-4b0878fe/final-qa.json), [safety](../../../runtime/target/g4a-fix01-20261229T090945255Z-4b0878fe/final-safety.json), [scan](../../../runtime/target/g4a-fix01-20261229T090945255Z-4b0878fe/secret-scan.json), [output manifest](../../../runtime/target/g4a-fix01-20261229T090945255Z-4b0878fe/output-manifest.json). 8Java modify+3newtest classes; append2reports, old prefix byte hashes giữ. Standard S10, flows, migrations/POM/config/native/frontend/plan/SRS/G3 evidence và các archive/JAR/cache cũ giữ nguyên.

B/length không còn chờ xác nhận. T001 còn SQL/native-period integration; T002 còn suitable authority cho O20 và SQL/native integration. Contract tối thiểu tương lai gồm issuer có thẩm quyền, exact scope/source/alias binding, version/time-validity/revoke/error/privacy; xem báo cáo. Không provider giả hoặc quyền truy vấn rộng trong production.

G4A-FIX02 cần quyền mới cho runtime, isolated fresh target/fixtures và budget mới, pin exact source/JAR v2, chạy9IT/boundary checks; không reuse retained hoặc tự mở guard. Chưa cấp quyền qua FIX01, không hỏi lại3decisions.

Docker/NiFi/SQL live/retained contents/AI8080/Git mutation/deploy/external API **đều0**. Live **NOT_INSPECTED**. G3 integrated PARTIAL;G3A-T004 PASS chỉ lịch sử;StaticReview01 COMPLETE;Retry01 PARTIAL;persistenceFAIL;9diff/16UNKNOWN;POL01–05 chưa duyệt;CNOT_RUN;Gate0 PARTIAL;fullA–E NOT_RUN;FIX02B NOT_STARTED. Dừng FIX01, không tự FIX02/Retry02/FIX02B/G4B.


## G4A-FIX02 + G-PARALLEL-01 — 29/12/2026 (+07)

**FIX02 PARTIAL; SQL BLOCKED_ALLOWLIST_PORTS_RESERVED. G4A/T001/T002 giữ PARTIAL.** [Báo cáo mục10](G4A_VALIDATION_AND_SOURCE_OWNERSHIP_REPORT.md). Khảo sát G-PARALLEL-01 đã hoàn tất trong phạm vi nguồn chỉ đọc, một Codex làm tuần tự.

| Nhóm | Actual chốt | Giới hạn |
|---|---|---|
| Backend offline | **333 XML:332PASS/0FAIL/0ERROR/1SKIP**; verify/repackage exit0 | 1 lease-holder extra JVM NOT_RUN; symlink SKIP kế thừa |
| Native boundary | **27PASS =19 kế thừa+8 mới** | 13 native source byte-identical; 4 test contract doubles; không native DB/authority integration |
| 9 MySQL IT gốc | COMPILE_VERIFIED; **9NOT_RUN/0executed** | Không XML SQL, observer delta, persisted receipts/audit/rollback hoặc TLS proof |
| Build pin | 90 snapshot pins; **137 app classes/resources khớp FIX01** | Test/harness được sửa riêng; không runtime app/JAR |
| O20 | UNKNOWN/INVALID trên đường hiện có theo source/unit; trusted wrong-owner branch vẫn có test | Không có production attestation phù hợp trong boundary khảo sát; không ép S10 |
| Git/source safety | Root/branch/HEAD khớp; diff/cached check exit0; thay đổi kế thừa giữ | App/POM/migration/guard/native/frontend/flow/G3/plan/SRS không sửa |

### Blocker runtime và RAM

Docker Engine local đang hoạt động; cached MySQL index/platform Linux amd64 khớp pin. Sandbox denied ban đầu đã được giải quyết bằng read-only approval, không đổi quyền/cấu hình Docker. **Cả13308 và13318 có binding của container retained đang dừng**: G2B fd2ec2b4… / G3A628733c0…. Listener0 không làm mất reservation. Không có đích hợp lệ để cấp phát; không mở cổng khác hoặc sửa guard.

[Preflight](../../../runtime/target/g4a-fix02-20261229T102450-453Z-cabcba2a/docker-preflight.json), [runtime metadata after](../../../runtime/target/g4a-fix02-20261229T102450-453Z-cabcba2a/runtime-safety-after.json). 82 container được so metadata chọn lọc, gồm5 AI; khớp. 8080 chỉ kiểm listener thụ động, không request. Không suy DB contents từ metadata.

Ngưỡng SQL tính lại: max(5.250.597.520,ceil20%total+1GiB MySQL+768MiB whole-JVM+512MiB helpers/Docker) = **5.785.777.767 byte**. Bốn mẫu mới đều đạt, ba mẫu đầu cách >10s, min **7.413.186.560 byte /6,904068GiB**, thời lượng21.852ms. [RAM evidence](../../../runtime/target/g4a-fix02-20261229T102450-453Z-cabcba2a/sql-ram-screen.json). Đây là screening; pre-start/pre-IT/runtime/OOM/swap/peak **NOT_RUN/không có container mới**. Không phải blocker thiếu RAM tại mẫu này. Fullstack guard8.201.696.871byte giữ nguyên; VM pressure/route/subnet chưa nghiệm thu đầy đủ.

0 container/network/volume/schema/account/relay mới; không có tài nguyên runtime phiên để stop. Build helpers hoàn tất; [PID readback](../../../runtime/target/g4a-fix02-20261229T102450-453Z-cabcba2a/helper-cleanup.json). Không delete/reset/cleanup bất kỳ tài nguyên cũ.

### Phạm vi kiểm và phần còn thiếu

T001 có regression Unicode/updatedAt/VN week và native adapter giữ exact REPORT_WEEK_INVALID; còn SQL storage/warnings/IT9 và native DB integration. T002 có source trace/FK/current-grant/privacy regression; còn SQL proof và production O20 authority. [9method inventory](../../../runtime/target/g4a-fix02-20261229T102450-453Z-cabcba2a/it-inventory.json), [JUnit các lượt](../../../runtime/target/g4a-fix02-20261229T102450-453Z-cabcba2a/offline-junit.json), [exit cuối](../../../runtime/target/g4a-fix02-20261229T102450-453Z-cabcba2a/final-offline-02-result.json), [XML cuối](../../../runtime/target/g4a-fix02-20261229T102450-453Z-cabcba2a/final-module-02/target/surefire-reports), [native XML](../../../runtime/target/g4a-fix02-20261229T102450-453Z-cabcba2a/native-module-01/target/surefire-reports), [native harness limits](../../../runtime/target/g4a-fix02-20261229T102450-453Z-cabcba2a/native-source-map.json).

Không cộng retries: offline01 goal-splat và offline02 PowerShell stderr-wrapper failures giữ log; source/test assertions không nới. Final-offline02 source chốt exit0; SQL opt-ins tắt. Backend333 gồm62FIX01 tests đã chạy lại, không gọi62case mới FIX02. Golden20/16qua4INVALID và12/4/4 là model, không4SQLreceipt.

### G-PARALLEL-01 và bước đề xuất

[13 nguồn/dòng/hash và23task dependency](../../../runtime/target/g4a-fix02-20261229T102450-453Z-cabcba2a/g-parallel-01-survey.json): không có entry tương ứng trong P09, không thêm task/effort/dependency. O20 thiếu nguồn xác nhận sở hữu ngoài alias lookup scoped; không global query/name/email/sentinel/FK bypass. Hợp đồng authority tương lai phải có issuer/grant, exact scope/source/alias binding, version/evidence ID, UTC validity/revoke, kết quả tối thiểu và xử lý lỗi503; PROPOSED, chưa triển khai.

Route /thuc-tap/dataflow và synthetic shell đã có; DTO/handlers cho scope/version/coverage/evidence/preview/confirm/snapshot/handoff/recovery/feedback còn cần các task G4–G6. Không code UI hoặc chốt G7. Thứ tự P09: khép T001/T002→G4T003/004/005/006→G5→**G2C-PRE01 trước G6T001**→G6→G7 theo dependency. Xử lý reservation cổng và authority cần quyết định riêng; chưa có ngoại lệ guard/reservation được áp dụng.

### QA và an toàn

[641baselinepins](../../../runtime/target/g4a-fix02-20261229T102450-453Z-cabcba2a/baseline.json), [changes](../../../runtime/target/g4a-fix02-20261229T102450-453Z-cabcba2a/changes.json), [QA](../../../runtime/target/g4a-fix02-20261229T102450-453Z-cabcba2a/final-qa.json), [safety](../../../runtime/target/g4a-fix02-20261229T102450-453Z-cabcba2a/final-safety.json), [scan](../../../runtime/target/g4a-fix02-20261229T102450-453Z-cabcba2a/secret-scan.json), [manifest](../../../runtime/target/g4a-fix02-20261229T102450-453Z-cabcba2a/output-manifest.json). Một test MODIFY +một helper CREATE +append2reports; historical prefixes giữ nguyên.

Docker **11read/0mutation**; SQL/JDBC live0; retained contents0; AIworktree/8080active requests0; Git mutation/commit/push/merge/deploy0; external businessAPI0. Runtime selective metadata INSPECTED; **data contents NOT_INSPECTED**.

G3 PARTIAL/G3A-T004 historicalPASS;StaticReview01 COMPLETE;Retry01 PARTIAL;persistenceFAIL;9diff/16UNKNOWN;POL01–05 chưa duyệt;SnapshotCNOT_RUN;Gate0PARTIAL;fullA–ENOT_RUN;FIX02BNOT_STARTED. **Dừng FIX02+survey; không chuyển phase.**


QA chốt FIX02: **172 local links hợp lệ; 641 baseline pins =638 unchanged+1 test MODIFY+2 report APPEND; 137 compiled app files byte-identical FIX01**. Parser XML ban đầu gộp nhầm self-closing testcase (326 thay333); đã sửa parser và đối chiếu đủ333 testcase/unique IDs với suite totals, XML/assertion gốc giữ nguyên. Đây là lỗi công cụ QA, không phải test application failure.


## G4A-FIX03 / G4 completion — 29/12/2026

**FIX03 SQL đã kiểm thật:9/9 IT gốc PASS trên final11; G4A/T001/T002 vẫn PARTIAL theo coverage authority/native.** Một MySQL riêng13328 test-only, normal production guard vẫn13308/13318/default off. V1–V3 first apply3/validate/no-op0; mọi resume VALIDATED cùng fullID/UUID. Không chạm retained DB.

[Ma trận AC, đúng9methods,21extraSQL,F03,Golden,audit,lỗi vàG5 handoff](../G4/G4_COMPLETION_AND_G5_HANDOFF.md). [Verification G4](../G4/VERIFICATION.md).

| Nhóm chốt | Actual | Giới hạn |
|---|---|---|
|Core11|400XML399PASS/1SKIP;verify exit0|1extra lease-holder JVM NOT_RUN; không cộng retries|
|Original SQL04|9/9PASS; independent11table observer|Direct service status contract, không HTTP runtime|
|Extra SQL03|21/21PASS;same MySQL|Catalog6+projectABC+gateway grant TEST-ONLY|
|Golden|A6/2/3;B6/2/1;20occ;12SV+4invalid results;4receipts|O20 vẫn DF_UNKNOWN_IDENTITY production; không sửa S10|
|Native|27source/unit/contract lịch sử hợp lệ|Không nativeDB/current authority integration|
|Runtime|1GiBMySQL/CPU1, sequential boundedJVM;reserve20%;stopped0/noOOM/restart0|Screening threshold5785777767byte; min final monitor5873401856byte; sampled, không continuous|
|Safety|650baselinepins + append-only prefixes; source/backendG4 whitelist|Protected82metadata/8080 thụ động; oldcontents không đọc|

Đã sửa unavailable authority masking, inner transaction self-lock, old-generation false conflict, REVOKED child projection và implicit project inheritance; giữ RED/XML/lượt harness lỗi. Tên projection artifact nay có UUIDscope, CREATE_NEW giữ output cũ. [Facts](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/final-facts.json) · [Core XML](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/offline-final-11-junit/summary.json) · [SQL9](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/sql-nine-04-junit/summary.json) · [SQL21](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/sql-g4-extra-03-junit/summary.json) · [Final QA](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/final-qa.json).

T001 còn native-period/current integration; T002 còn suitable production O20 authority và native/gateway current provider. B activity/length decisions đã USER_CONFIRMED, không hỏi lại. Chỉ triển khai phần độc lập T003–006 theo quyền mới, không ghi dependency đã đạt. G4PARTIAL;G5_T001_DEPENDENCY=NOT_MET;READY_FOR_G5=NO. G3 historical statuses/Gate0/fullA–E/FIX02B giữ nguyên; không G5/G3retry/NiFi/UI/Gitmutation/deploy.
