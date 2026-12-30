# G4A — Validation và source ownership

Ngày 29/12/2026 (+07). **G4A PARTIAL; DF-G4-T001 PARTIAL; DF-G4-T002 PARTIAL.** Đã triển khai nghiệp vụ, nối production CHUNK, kiểm thử offline và repackage JAR riêng. Chưa có MySQL/NiFi runtime trong G4A.

## 1. Workspace, checkpoint và quyền

Root D:\HKDN-TTTV-UTH\UTBridora_SourceCode\utbridora-dataflow; branch feature/utb-dataflow; HEAD e5b2cc25ab62a050882fee15291412c9a5ab6f0f. [Baseline](../../../runtime/target/g4a-20261229T065839042Z-079d6338/baseline.json) ghi Git/status/untracked/diff/cached và 429 source/document pins trước sửa. [Governance](../../../runtime/target/g4a-20261229T065839042Z-079d6338/governance.json) ghi AGENTS hash/effort.

G3A T001–004 PASS chỉ theo build lịch sử G3A-FIX03; 23 SQL/195 offline và 198 offline B2B không cộng vào G4A. Baseline G4A thực chạy197ca:196PASS/1SKIP;1test tạo lease-holder JVM thứ hai không chạy do profile một JVM.

Static Review01 COMPLETE/65tests là lịch sử. Retry01 PARTIAL_WITH_PERSISTENCE_FAILURE/persistenceFAIL; B captured/CNOT_RUN;9diff/16UNKNOWN; POL01–05 chưa duyệt, không Retry02 rights. FIX02A/G3B.2B/T005–T008/Gate0 PARTIAL; fullA–E NOT_RUN; FIX02B NOT_STARTED. Guard fullstack8.201.696.871byte giữ nguyên. Giới hạn audit chuẩn bị và relay exit1 lịch sử giữ nguyên. [G3 checkpoint](../G3B.2B/VERIFICATION.md), [static review](../G3B.2B/G3B2B_FIX02A_STATIC_REVIEW_01.md), [13historical protection checks](../../../runtime/target/g4a-20261229T065839042Z-079d6338/historical-protection.json).

Ước lượng P09 giữ2giờ/task, tổng4giờ; actual effort **UNKNOWN**, không có timesheet. Không coi wall-clock là giờ công, không sửa lịch/baseline.

## 2. Nguồn và rule map

Nguồn chuẩn: [P00](../../03-implementation-plan/00_APPROVED_IMPLEMENTATION_BASELINE.md), [P01](../../03-implementation-plan/01_G04B_FINAL_CORRECTIONS.md), [P04](../../03-implementation-plan/04_BACKEND_DATABASE_AND_API_PLAN.md), [P09](../../03-implementation-plan/09_IMPLEMENTATION_BACKLOG_AND_DEPENDENCIES.md), [P10](../../03-implementation-plan/10_PHASE_GATES_AND_CODEX_HANDOFF.md), [S07](../../02-specification/07_REST_API_CONTRACTS.md), [S08](../../02-specification/08_DATABASE_ERD_AND_DATA_DICTIONARY.md), [S10](../../02-specification/10_DATA_QUALITY_AND_RECONCILIATION.md), [S13](../../02-specification/13_ERROR_HANDLING_AUDIT_AND_RECOVERY.md), [S14](../../02-specification/14_TEST_SPECIFICATION_AND_ACCEPTANCE.md). [Source map file/dòng](../../../runtime/target/g4a-20261229T065839042Z-079d6338/contract-source-map.json) lưu các phần liên quan P00–04/P08–11/S03/S04/S06–08/S10/S13–15. Không khảo sát lại Discovery.

ARCH-B2 + AUTH-D, C01–C03, G3A-DEC-001 và expiry14ngày kế thừa. Credential alias opaque→clientId/credentialId là quyền service, khác source alias→subject; credential đúng không chứng minh SV.

| Rule | Source / code trước | Thiếu gì | Thay đổi / test |
|---|---|---|---|
| Required/type/status | BR007/S07; Core classifier tối thiểu | Upper-case status sai nguồn; nhiều nhánh native types | QualityService chung; exact enum/native types/no coercion; QualityServiceTest |
| Date/offset | BR008/S08 | Precision/range/strict lexical boundary | ISO strict, offset, UTC DATETIME(6), không round; leap/range/offset/precision tests |
| Week | BR009 | Ngoài tuần bị gán lỗi date; B activity chưa chốt | A workDate half-open VN; reason riêng; B undetermined; unit boundaries |
| Identity | BR001/010/DB001/002 | Boolean không tách absence/dependency failure | Typed scoped+connection active alias, version≥1/current locking read; no fuzzy; SourceIdentityServiceTest |
| Wrong owner | S13 ERR008/O20 | FK chỉ cho identity cùng subject connection; absence không chứng minh foreign owner | Không đoán sentinel/cross-DB; UNKNOWN invalid; WRONG_SUBJECT khi trusted provider có proof |
| Field errors | S08 DB005 | Shape cũ thiếu severity/raw ref | fieldPath/code/severity/rawValueRef; ổn định, không raw; indexed metadata/canary tests |
| Audit | S13 | Chỉ ingestion commit event | VALIDATION_COMPLETED mỗi chunk mới; SCOPE_VALIDATION_FAILED khi có proof, outcome FAILED; contract/MVC/3fault models |
| Versioning | S08 processing_signature | Rule G3 không đồng nghĩa G4A | Suffix :g4a-v1 cho result mới; receipt cũ immutable, không đổi dedup key |

### Các điểm chưa chốt thuộc G4A

- **B activity:** S10 có nhiều timestamp nhưng chưa quy định field xét tuần. Giữ updatedAt projection G3, không coi đó là quyết định activity. B trả week.determined=false/inWeek=false, warning DF-BR-009 trên dòng qua validation. Không tự dùng createdAt/dueAt/capturedAt. Cần chốt và hoàn thiện trong G4A, không chuyển thiếu sót sang G4B/G9.
- **O20 authority:** fk_identity_connection_subject ràng identity.subject bằng child.subject. Không có alias trong connection chỉ chứng minh UNKNOWN, không đủ DF_WRONG_SUBJECT. Không special-case OTHER-STUDENT, không tìm toàn DB. Cần provider/attestation có thẩm quyền đúng scope; typed branch đã có model proof, chưa production proof.
- **Length unit:** Giữ code-point count của classifier cũ, không đồng nhất UTF-16/byte. Source schemas ghi max length nhưng chưa diễn đạt nhất quán đơn vị; cần xác nhận rõ.
- **Week/placement boundary:** [DataflowScopeAdapter](../../../../src/main/java/vn/utbridora/auth/dataflow/DataflowScopeAdapter.java) kiểm current account/case/placement/term/org; [WeeklyReportPolicy.requireWeek](../../../../src/main/java/vn/utbridora/auth/modules/internship/domain/WeeklyReportPolicy.java) dòng52–60 giữ REPORT_WEEK_INVALID422 khi tuần không overlap. Chỉ đọc source native, không sửa hoặc chạy native suite; chưa có integration proof tại API tương lai.
- **SQL:** 8MySQL IT mới compile; runtime NOT_RUN. Cần quyền riêng và instance/namespace G4A mới; không dùng retained hoặc tự mở target guard.

## 3. Production path và bảo toàn G3

API010 /internal/v1/ingest-chunks → headers/service principal → IngestChunkService → current credential/grant/ROOT-child-run locks → raw/hash/native parse/manifest → immutable binding/receipt/expiry/replay → chỉ effect mới: stored occurrence/native equality → CoreRowClassifier.classifyCurrent → **QualityService.validate + repository.identity → SourceIdentityService.resolve** → result/finalize/counters/receipt/audit cùng transaction.

Core facade không giữ rule song song; cả Predicate compatibility overload và production typed overload đều gọi QualityService. Giá trị lấy từ raw/occurrence đã ràng scope/run/rawRef/ordinal, không tin normalized body là authority.

- PREPARE/API009, MANIFEST_CHECK, parser/manifest source giữ nguyên. Root malformed/project mismatch vẫn là file error G3, không row INVALID giả. Raw≤2MiB, records≤200, CHUNK1–20, generation/rawRef/key/hash/ordinal/locator/header/native types và COMPLETE0 giữ nguyên.
- Current auth và binding trước receipt; replay còn hạn trả original receipt trước state/quality mới. Đổi payload409 DF_IDEMPOTENCY_CONFLICT; COMPLETE thiếu receipt MISSING_RECEIPT; tại/sau14ngày DF_MISSING_CONTENT/RECEIPT_EXPIRED. MANIFEST read-only. Không backfill hoặc sửa receipt cũ.
- Signature mới `nifi-v1:<run.ruleVersion>:g4a-v1`, tối đa79ký tự khi rule_version≤64. Không dùng lại processing result G3 khác ngữ nghĩa; không đổi SOURCE_VERSION key, canonical signature toàn hệ thống hoặc dedup T003.
- INVALID chỉ có INVALID_OCCURRENCE result và terminal occurrence; không SOURCE_VERSION hợp lệ. Dòng qua field/identity tạo/reuse SOURCE_VERSION, result **UNMATCHED** trước linking. DUPLICATE là occurrence, không primary_status processing_result.
- A ngoài tuần: warning_codes có DF-BR-009/EXCLUDED_WITH_REASON; không DF_DATE_INVALID/primary enum mới, không auto CONFIRM/selection. Result giữ UNMATCHED; reason/eligibility handoff chưa phải quyết định EXCLUDE đã confirm. Phải khép gate G4A trước consumer chọn dữ liệu.
- Error DTO nội bộ chỉ fieldPath/code/severity/rawValueRef, không raw text/path nội bộ. Khi lỗi, scrub cả projection externalId/revision/work/title/status/date/activity; raw gốc vẫn giữ protected storage. Unknown key không được phản chiếu làm message/path.
- Audit mới nằm trong TX: VALIDATION_COMPLETED một lần/chunk mới; SCOPE_VALIDATION_FAILED khi có wrong-subject proof, outcome FAILED. Reason CHUNK_n; không alias/PII. Replay không thêm result/counter/audit. Fault ở cả3audit steps assert rollback intent, không gọi là SQL rollback proof.
- API001/002/005/007 vẫn là điểm gọi tương lai phải dùng current scope/placement; không tạo endpoint do RTM. Không đổi native/auth/frontend/writer.

## 4. Task → yêu cầu → evidence → giới hạn

| Task | FR / BR / NFR | API / DB / TC | Expected | Actual | Kết luận |
|---|---|---|---|---|---|
| T001 | FR006;BR007–009;NFR003 |API010;DB004/005/009;TC048/049 |Native fields/date/status/week;typed errors;terminal/atomicity |SOURCE_IMPLEMENTED;STATIC/UNIT/CONTRACT_VERIFIED;QualityService56ca mới và G3 regression |**PARTIAL**: Bactivity/length unit/placement integration/SQL chưa khép |
| T002 |FR007;BR001/010;NFR004/005 |API009/010;001/002/005/007 tương lai;DB001/002/004/005;TC039/050/051 |Current scoped alias/ownership;no fuzzy;redact/revoke |SOURCE_IMPLEMENTED;UNIT/CONTRACT/MOCK_MVC_VERIFIED |**PARTIAL**: O20 production proof và native cross-case/term/org/week integration/SQL chưa đủ |

Không nhận full TC039/048/049/050/051 PASS từ subset offline. Không suy6works/12links/W42/W47/S1 từ G4A.

## 5. Golden actual O01–O20

S10 copies từ dataflow/demo/fixtures, SHA theo manifest trước copy; không publish inbox/.ready. [Golden summary](../../../runtime/target/g4a-20261229T065839042Z-079d6338/golden-summary.json), [quality](../../../runtime/target/g4a-20261229T065839042Z-079d6338/final-module-04/target/g4a-golden-quality.json), [A terminals](../../../runtime/target/g4a-20261229T065839042Z-079d6338/final-module-04/target/g4a-ingest-A-occurrences.json), [B terminals](../../../runtime/target/g4a-20261229T065839042Z-079d6338/final-module-04/target/g4a-ingest-B-occurrences.json).

Actual là parser/quality/vòng CHUNK thật, repository/TX mô phỏng. Classification lấy từ finalizeOccurrence invocations; không chép expected thành actual. Ordinal riêng từng file; O-ID chỉ để đối chiếu nghiệp vụ.

| O-ID | Locator | Quality actual | Occurrence CHUNK model | Result / lỗi đã lọc |
|---|---|---|---|---|
| O01 | A row 2 / ordinal 1 | Qua field/identity | VALID | SOURCE_VERSION / UNMATCHED; Không field error |
| O02 | A row 3 / ordinal 2 | Qua field/identity | VALID | SOURCE_VERSION / UNMATCHED; Không field error |
| O03 | A row 4 / ordinal 3 | Qua field/identity | VALID | SOURCE_VERSION / UNMATCHED; Không field error |
| O04 | A row 5 / ordinal 4 | Qua field/identity | VALID | SOURCE_VERSION / UNMATCHED; Không field error |
| O05 | A row 6 / ordinal 5 | Qua field/identity | VALID | SOURCE_VERSION / UNMATCHED; Không field error |
| O06 | A row 7 / ordinal 6 | Qua field/identity | VALID | SOURCE_VERSION / UNMATCHED; Không field error |
| O07 | B /records/0 | Qua field/identity | VALID | SOURCE_VERSION / UNMATCHED; Không field error |
| O08 | B /records/1 | Qua field/identity | VALID | SOURCE_VERSION / UNMATCHED; Không field error |
| O09 | B /records/2 | Qua field/identity | VALID | SOURCE_VERSION / UNMATCHED; Không field error |
| O10 | B /records/3 | Qua field/identity | VALID | SOURCE_VERSION / UNMATCHED; Không field error |
| O11 | B /records/4 | Qua field/identity | VALID | SOURCE_VERSION / UNMATCHED; Không field error |
| O12 | B /records/5 | Qua field/identity | VALID | SOURCE_VERSION / UNMATCHED; Không field error |
| O13 | A row 8 / ordinal 7 | Qua field/identity | DUPLICATE | SOURCE_VERSION / UNMATCHED; Không field error |
| O14 | B /records/6 | Qua field/identity | DUPLICATE | SOURCE_VERSION / UNMATCHED; Không field error |
| O15 | A row 9 / ordinal 8 | Qua field/identity | DUPLICATE | SOURCE_VERSION / UNMATCHED; Không field error |
| O16 | B /records/7 | Qua field/identity | DUPLICATE | SOURCE_VERSION / UNMATCHED; Không field error |
| O17 | A row 10 / ordinal 9 | INVALID | INVALID | INVALID_OCCURRENCE / INVALID; DF_DATE_INVALID /workDate |
| O18 | A row 11 / ordinal 10 | INVALID | INVALID | INVALID_OCCURRENCE / INVALID; DF_REQUIRED_VALUE /workRef |
| O19 | B /records/8 | INVALID | INVALID | INVALID_OCCURRENCE / INVALID; DF_UNKNOWN_IDENTITY /assigneeAccountId |
| O20 | A row 12 / ordinal 11 | INVALID | INVALID | INVALID_OCCURRENCE / INVALID; DF_UNKNOWN_IDENTITY /studentRef |

| Tầng | Actual | Giới hạn |
|---|---|---|
| Field/identity |20occurrence;16qua/4INVALID |O20 UNKNOWN_IDENTITY actual, không fake WRONG_SUBJECT |
| CHUNK A model |6accepted-new/2duplicate/3invalid |Không durable SQL |
| CHUNK B model |6accepted-new/2duplicate/1invalid |B week eligibility undetermined |
| Tổng CHUNK model |12accepted-new/4duplicate/4invalid |Mock state:12source versions/12valid results;4invalid riêng; duplicates reuse result |
| Receipts |2CHUNK objects trong model |Raw/manifest PREPARE golden seed; chưa chạy golden PREPARE |
| 2PREPARE+2CHUNK durable/counter/audit delta |NOT_RUN |Không lấy mock làm4SQLreceipts hoặc zero DB delta |
| Work/link/conflict/selection/snapshot |Không triển khai G4A |Không full TC049 |

O19/O20 errors chỉ code/locator/rawValueRef. MockMvc dùng controller+service thật trả receipt, không alias/title/raw; wrong-subject provider model có SCOPE audit. Không infer name/email/account hoặc tự tạo/khôi phục mapping.

## 6. Offline build và test thực tế

Java21.0.11/Maven3.9.15; cache/settings G1 chỉ đọc để copy sang maven-cache/settings riêng G4A. Kiểm settings không có server/proxy credentials. Mỗi attempt POM/src/resources được copy/hash vào module mới, không target/private config. WorkingDirectory/user.dir/temp/raw root trong run mới; target/g3a-* của unit fixture nằm dưới snapshot G4A.

Maven -B -ntp -o -DforkCount=0; final verify/repackage. Heap208MiB/meta176MiB/code40MiB/SerialGC/CPU2/stack512KiB; một JVM làm việc. Đây không phải hard RSS cap. Lease-holder JVM thứ hai NOT_RUN; junction helper chỉ fixture mới; symlink SKIP kế thừa, không sửa assertion/OS policy.

Process environment allowlist Windows/JDK; DB/ingestion/G2B/G2C/G3A/G4A SQL opt-ins=false, không credential/URL thật. Không Docker/WSL/Testcontainers/SQL/HTTP/TCP listener/Boot server/root/frontend build/runtime runner.

[8screening samples](../../../runtime/target/g4a-20261229T065839042Z-079d6338/memory-summary.json), GlobalMemoryStatusEx: total16.849.293.312byte; threshold1.610.612.736byte; min5.401.645.056byte/5,030674GiB. Đây là minimum mẫu trước build, không continuous/runtime minimum hoặc RSS peak. Không cộng RAM VM; fullstack8.201.696.871byte giữ nguyên.

| Attempt | Tổng | PASS/FAIL/ERROR/SKIP | Exit và ý nghĩa |
|---|---:|---|---|
|baseline-module|197|196/0/0/1|0;source trước G4A |
|t001-module|44|44/0/0/0|0;T001 ban đầu |
|t002-module|31|31/0/0/0|0;typed identity/service/MVC |
|final-module-01|266|265/0/0/1|0;trước audit contracts |
|final-module-02|268|265/2/0/1|1;matcher varargs Mockito sai |
|final-module-03|268|267/0/0/1|0;sửa capture raw args, giữ outcome/count assertions |
|**final-module-04**|**271**|**270/0/0/1**|**0;source chốt+per-row proof+3audit faults;repackage** |

Không cộng retries. Bản cuối **74test mới PASS** +197hồi quy (196PASS/1SKIP). Một test JVM phụ NOT_RUN riêng;8SQL IT mới COMPILE_VERIFIED/MYSQL_RUNTIME_NOT_RUN không cộng vào271.

| Suite mới | Cases | Actual |
|---|---|---|
| G4AAuditRepositoryTest | 2 | PASS |
| G4AGoldenAndChunkTest | 7 | PASS |
| G4AProductionMvcTest | 2 | PASS |
| QualityServiceTest | 56 | PASS |
| SourceIdentityServiceTest | 7 | PASS |

[Test summary expected/actual](../../../runtime/target/g4a-20261229T065839042Z-079d6338/test-summary.json), [JUnit cuối](../../../runtime/target/g4a-20261229T065839042Z-079d6338/junit-final.json), [XML](../../../runtime/target/g4a-20261229T065839042Z-079d6338/final-module-04/target/surefire-reports), [log](../../../runtime/target/g4a-20261229T065839042Z-079d6338/final-build-04.log), [source pin](../../../runtime/target/g4a-20261229T065839042Z-079d6338/final-module-04-snapshot.json), [diff](../../../runtime/target/g4a-20261229T065839042Z-079d6338/source-diff.patch). Diff --no-index exit1 chỉ báo có diff; LF/CRLF warnings không thay source bytes. Attempt lỗi giữ nguyên.

IT mới mặc định tắt; require explicit approval/env, new g4a-mysql-* run/proof, exact UUID/account/schema và empty source_connection/V1–V3 provision riêng. Giữ target guard hiện có; không fallback endpoint/credential/instance cũ. IT roots:golden/errors/alias-other-connection/retired/revoke/replay-expiry/audit-rollback/MANIFEST read-only. Chưa chạy hoặc provision. Host ownership preflight tương lai vẫn bắt buộc, file proof không tự cấp quyền.

## 7. File changes và tác động G3

| File | Action | Tác động |
|---|---|---|
| [CoreRowClassifier.java](../../../backend/src/main/java/vn/utbridora/dataflow/ingestion/CoreRowClassifier.java) | MODIFY | Facade chung, bỏ rule trùng |
| [IngestChunkService.java](../../../backend/src/main/java/vn/utbridora/dataflow/ingestion/IngestChunkService.java) | MODIFY | Điểm nối CHUNK/signature/audit |
| [IngestionRepository.java](../../../backend/src/main/java/vn/utbridora/dataflow/ingestion/IngestionRepository.java) | MODIFY | Scoped lookup, warnings, outcome audit |
| [CoreRowClassifierTest.java](../../../backend/src/test/java/vn/utbridora/dataflow/ingestion/CoreRowClassifierTest.java) | MODIFY | Fixture DONE và assertion ngoài tuần theo BR009 |
| [IngestChunkServiceTest.java](../../../backend/src/test/java/vn/utbridora/dataflow/ingestion/IngestChunkServiceTest.java) | MODIFY | Stub typed lookup; giữ assertion effect |
| [IngestionServiceFixture.java](../../../backend/src/test/java/vn/utbridora/dataflow/ingestion/IngestionServiceFixture.java) | MODIFY | Fixture DONE; typed default UNKNOWN |
| [QualityService.java](../../../backend/src/main/java/vn/utbridora/dataflow/ingestion/QualityService.java) | CREATE | Rule/identity dùng trong production |
| [SourceIdentityService.java](../../../backend/src/main/java/vn/utbridora/dataflow/ingestion/SourceIdentityService.java) | CREATE | Rule/identity dùng trong production |
| [G4AAuditRepositoryTest.java](../../../backend/src/test/java/vn/utbridora/dataflow/ingestion/G4AAuditRepositoryTest.java) | CREATE | Unit/contract/MockMvc hoặc opt-in IT mới |
| [G4AGoldenAndChunkTest.java](../../../backend/src/test/java/vn/utbridora/dataflow/ingestion/G4AGoldenAndChunkTest.java) | CREATE | Unit/contract/MockMvc hoặc opt-in IT mới |
| [G4AProductionMvcTest.java](../../../backend/src/test/java/vn/utbridora/dataflow/ingestion/G4AProductionMvcTest.java) | CREATE | Unit/contract/MockMvc hoặc opt-in IT mới |
| [QualityServiceTest.java](../../../backend/src/test/java/vn/utbridora/dataflow/ingestion/QualityServiceTest.java) | CREATE | Unit/contract/MockMvc hoặc opt-in IT mới |
| [SourceIdentityServiceTest.java](../../../backend/src/test/java/vn/utbridora/dataflow/ingestion/SourceIdentityServiceTest.java) | CREATE | Unit/contract/MockMvc hoặc opt-in IT mới |
| [DataflowG4AMySqlIT.java](../../../backend/src/test/java/vn/utbridora/dataflow/persistence/DataflowG4AMySqlIT.java) | CREATE | Unit/contract/MockMvc hoặc opt-in IT mới |
| [journal.csv](../../../backend/src/test/resources/g4a/journal.csv) | CREATE | S10 copy byte-identical manifest |
| [manifest.json](../../../backend/src/test/resources/g4a/manifest.json) | CREATE | S10 copy byte-identical manifest |
| [tasks.json](../../../backend/src/test/resources/g4a/tasks.json) | CREATE | S10 copy byte-identical manifest |

Thêm báo cáo này và [VERIFICATION](VERIFICATION.md): tổng **6MODIFY+11CREATE backend+2CREATE docs**. [Before/after hashes](../../../runtime/target/g4a-20261229T065839042Z-079d6338/changes.json). Hai valid-fixture done sửa thành DONE theo enum; thêm test reject lowercase. Outside-week test cũ sửa kiểm reason/no DF_DATE_INVALID theo BR009. Không sửa SQL suite cũ để né assertion.

JAR mới chỉ trong final-module-04/target. Không cập nhật G3 active-build/JAR/cache/XML/snapshot hoặc chuyển runner sang build mới. Future integration phải pin JAR/source G4A, xét signature/audit mới; runtime G3 cũ không chứng minh source G4A.

## 8. QA, an toàn và điểm dừng

[Final QA](../../../runtime/target/g4a-20261229T065839042Z-079d6338/final-qa.json), [safety](../../../runtime/target/g4a-20261229T065839042Z-079d6338/final-safety.json), [bounded scan](../../../runtime/target/g4a-20261229T065839042Z-079d6338/secret-scan.json), [output manifest](../../../runtime/target/g4a-20261229T065839042Z-079d6338/output-manifest.json): Git/root/branch/HEAD/status/untracked/diff/cached checks;429pins với6MODIFY được phép;source/snapshot/S10 hashes;13historical checks;cache cũ;UTF-8/tables/links và output markers. Scan có phạm vi, không mở old raw/queue/lease/backup/DPAPI/credential; không chứng nhận toàn workspace không secret.

Docker/Compose/WSL/NiFi=0; SQL/JDBC live/Testcontainers=0; retained G2B/G2C/G3A contents/volume/credential=0; AIworktree/runtime/Env/log/DB/8080=0; Git mutation/deploy/external business API=0. Live state **NOT_INSPECTED**. Không suy DB content hoặc current metadata equality từ SHA source.

Không sửa default config/POM/dependency/schema/V1–V3/native/frontend/producer/flow/SRS/RTM/plan/ZIP/HTML hoặc G3 evidence. Dừng G4A. Bước nhỏ nhất để khép G4A: chốt B activity/length unit/authority O20, hoàn thiện đúng boundary, rồi chỉ khi được cấp quyền riêng chạy8IT trên instance G4A mới. Không tự Retry02/FIX02B/G4B/G5–G10/PRE01 hoặc yêu cầu setup NiFi.



## 9. G4A-FIX01 — 29/12/2026 (+07)

**SOURCE_IMPLEMENTED; UNIT/CONTRACT/MOCK_MVC_VERIFIED; COMPILE_VERIFIED. G4A/T001/T002 vẫn PARTIAL.** Phần này là cập nhật mới nhất; giữ toàn bộ lịch sử phía trên. [Verification](VERIFICATION.md), [baseline FIX01](../../../runtime/target/g4a-fix01-20261229T090945255Z-4b0878fe/baseline.json), [test summary](../../../runtime/target/g4a-fix01-20261229T090945255Z-4b0878fe/test-summary.json).

### 9.1. Quyết định được người dùng xác nhận

| Decision | Trạng thái / ngày xác nhận | Đã áp dụng | Phần còn giới hạn |
|---|---|---|---|
| G4A-DEC-001 | USER_CONFIRMED, 29/12/2026 (+07) | B dùng updatedAt native hợp lệ làm activity instant; A dùng workDate; tuần nửa mở VN | updatedAt là cập nhật, không chứng minh completion; native period integration chưa chạy |
| G4A-DEC-002 | USER_CONFIRMED, 29/12/2026 (+07) | Mọi giới hạn chuỗi nghiệp vụ A/B tính Unicode code point, kể cả taskSystemId/projectId trong parser | Không đổi byte/count limits; SQL lưu trữ chưa kiểm thật |
| G4A-DEC-003 | USER_CONFIRMED, 29/12/2026 (+07) | Lookup thành công không alias → UNKNOWN; lỗi/không xác minh → 503; WRONG_SUBJECT chỉ khi có trusted proof | Không tìm được attestation phù hợp trong boundary đã đọc; production O20 vẫn UNKNOWN |

Thay thế hai trạng thái NEEDS_CONFIRMATION về B activity và đơn vị độ dài ở G4A trước FIX01. Không yêu cầu xác nhận lại. Chỉ ngày phê duyệt được cung cấp; không tự gán giờ/phút phê duyệt. [Decision/authority/length register](../../../runtime/target/g4a-fix01-20261229T090945255Z-4b0878fe/decision-authority-and-length-register.json).

### 9.2. Preflight và bảo toàn

Đúng root DataFlow, branch feature/utb-dataflow, HEAD e5b2cc25ab62a050882fee15291412c9a5ab6f0f; Git chỉ đọc với --no-optional-locks. Đã xác minh 442 source/document pins của G4A trước sửa, tạo baseline634pins gồm source/archive/JAR/XML và lịch sử đã lọc. Kiểm realpath/reparse trước ghi; output mới độc quyền, Git ignored: g4a-fix01-20261229T090945255Z-4b0878fe.

Giữ source archive, JAR, XML, checkpoint và cache cũ; không chạy runner cũ. Cache/settings offline được copy sang chỗ ghi FIX01 riêng, hash nguồn cache trước/sau; không copy target hoặc cấu hình cá nhân. Prefix hai báo cáo cũ giữ nguyên bytes, kiểm sau append. [Changes](../../../runtime/target/g4a-fix01-20261229T090945255Z-4b0878fe/changes.json), [safety](../../../runtime/target/g4a-fix01-20261229T090945255Z-4b0878fe/final-safety.json).

### 9.3. Đường gọi production và quyết định thời gian

API010 → current service authentication/grant → ROOT/child/run current locks → raw/native/manifest/binding → receipt replay/expiry → **chỉ effect mới**: stored occurrence match → CoreRowClassifier → QualityService.validate → scoped identity → result/finalize/counters/receipt/audit. Không classifier song song.

B lấy updatedAt từ native record, parse ISO strict/offset/calendar/range/microsecond và quy về Instant UTC; withinWeek dùng Asia/Ho_Chi_Minh, khoảng [2026-12-21T00:00:00+07:00, 2026-12-28T00:00:00+07:00). Dòng B hợp lệ trong tuần có determined=true/inWeek=true, không warning “chưa xác định”. Ngày/offset gốc không đổi.

- 2026-12-20T17:00:00Z nằm trong; 2026-12-27T17:00:00Z nằm ngoài. Hai phía biên ±1microsecond, offset +07/-05/Z và UTC day khác VN day được kiểm.
- Không fallback createdAt/dueAt/capturedAt/Clock khi updatedAt thiếu/sai. createdAt/dueAt vẫn theo quy tắc riêng; giữ createdAt≤updatedAt kế thừa. Có ca createdAt trước tuần/updatedAt trong tuần, createdAt trong tuần/updatedAt ngoài tuần, dueAt/capturedAt khác tuần, ngày nhuận và DONE chỉnh sửa ở tuần sau.
- A vẫn workDate. WorkDate không hợp lệ được clear khỏi projection nội bộ trước khi xét tuần, tránh gán outside-week từ date không dùng được.
- Ngoài tuần không là lỗi ngày: giữ occurrence, warning DF-BR-009/EXCLUDED_WITH_REASON; không primary enum mới, không auto selection/CONFIRM. Primary result vẫn UNMATCHED, **không suy selectable từ UNMATCHED**.
- Hai case trong G4AFix01IdentityAndGoldenTest chạy CHUNK thật với repo/TX model, bắt result arguments rồi gọi IngestionRepository.result thật qua JdbcTemplate mock: warnings được bind vào warning_codes; SOURCE_VERSION/UNMATCHED giữ nguyên. Đây là SQL-binding contract proof, không persisted SQL.
- [Native scope adapter](../../../../src/main/java/vn/utbridora/auth/dataflow/DataflowScopeAdapter.java) → [WeeklyReportPolicy.requireWeek](../../../../src/main/java/vn/utbridora/auth/modules/internship/domain/WeeklyReportPolicy.java) vẫn là boundary REPORT_WEEK_INVALID/overlap kỳ thực tập. Chỉ đọc source native, không sửa hoặc chạy native suite.

### 9.4. Unicode và processing signature

Đã rà parser → validator → classifier: A journalId/studentRef/workRef/title/revision/description/evidenceRef; B taskKey/assigneeAccountId/workRef/title/revision, nested reference/label; root taskSystemId/projectId. Sửa threshold UTF-16 của hai root references thành codePointCount. Giữ helper code point trong QualityService. ASCII UUID/credential grammar, UTF-16 cursor của parser, byte limits và element counts không bị đổi thành business string quota.

Ca đối chứng CSV/JSON: 199ASCII +1emoji ngoài BMP =200CP được nhận; thêm1CP bị từ chối. e+dấu sắc tổ hợp tính2CP; 100cặp=200CP được nhận, 101cặp bị từ chối dù NFC có thể ngắn hơn. Có boundary/+1 cho từng field nguồn và nested reference/label, missing/null/empty/wrong native type. Fixture CSV/JSON phát sinh dưới target/g4a-fix01-fixtures của snapshot mới; bytes/native values giữ nguyên. Projection title có canonicalization kế thừa **sau** kiểm quota, không dùng để né quota.

Signature effect mới đổi từ :g4a-v1 sang **:g4a-v2** vì semantics tuần/length/identity đã đổi. Wire manifest nifi-v1, dedup source-version key, root rule_version và dữ liệu cũ không đổi. New result lookup chỉ dùng v2, có test không reuse result v1. Receipt hợp lệ vẫn trả body cũ trước validation, không tạo result v2 khi replay. Không backfill hoặc tự xử lý lại generation cũ.

### 9.5. Authority và O20

| Nguồn khả dụng | Xác minh được | Có foreign-owner attestation cho O20? |
|---|---|---|
| ServiceRequestFilter / CurrentServiceGrants | Principal/method/route/current service grant | Không; credential_ref không là source alias |
| JdbcIngestionAuthority | Client/credential hiện hành; ROOT/child/current locks; scope/connection/source/project và tuple case/subject/term/org/week theo FK | Không |
| SourceIdentityService / source_identity | Exact scoped+connection active alias, current FOR SHARE, version≥1 | Absence chỉ UNKNOWN; không chứng minh foreign owner |
| ConnectionRepository.findActiveAlias | Cùng bảng scoped identity | Không có fact bổ sung vượt FK |
| Native DataflowScopeAdapter | Current account/case/placement/term/org/week | Không phải source-account alias registry |

V1 fk_identity_connection_subject bắt identity.subject bằng child.subject. Row khác subject mâu thuẫn invariant; FIX01 xử lý **UNVERIFIABLE →503**, không coi là attestation sai chủ. Lookup thành công không có row vẫn UNKNOWN/INVALID. Không tra toàn DB, không fuzzy name/email, không hardcode OTHER-STUDENT vào production, không thay FK/schema, không đăng ký provider giả.

Không tìm thấy nguồn phù hợp **trong các boundary đã đọc**; không tuyên bố đã khảo sát mọi hệ thống hoặc trạng thái deployed. WRONG_SUBJECT vẫn có nhánh ở QualityService cho Lookup tin cậy và được kiểm bằng model rõ ràng. Test provider không phải proof production.

Hợp đồng tối thiểu đề xuất cho nguồn tương lai — chưa triển khai/cấp quyền:
1. Bên cấp phải có thẩm quyền với tài khoản nguồn, ví dụ registry nguồn của đơn vị quản lý được duyệt; chưa chỉ định provider thật. Một tên/chuỗi fixture không là chứng cứ.
2. Assertion ràng scope_key, case/subject/term/school/enterprise/week, connection/source/project và alias reference chính xác; chỉ trả belongs-to-expected-subject/outcome, không PII của chủ khác.
3. Có assertion/version/evidence ID, issuer, observed/issued time, validFrom/validUntil UTC, current revoke/version checks. Request grant mất hiệu lực phải deny trước receipt/effect; không dùng cached proof để vượt revoke.
4. MATCH/UNKNOWN/WRONG_SUBJECT phải phân biệt với lỗi/unavailable/invalid binding. Chỉ trusted negative-owner fact trả WRONG_SUBJECT; không xác minh được →503, không giả thành lỗi alias.
5. Không mở quyền query toàn DB/endpoint mới mặc định. Nếu có remote I/O tương lai, thiết kế ngoài SQL TX và recheck version/binding khi vào TX; không thêm HTTP trong lock hiện tại. Cần phê duyệt contract và quyền riêng.

### 9.6. Golden actual — giữ nguyên S10

[Golden summary](../../../runtime/target/g4a-fix01-20261229T090945255Z-4b0878fe/golden-summary.json), [comparison hai cột](../../../runtime/target/g4a-fix01-20261229T090945255Z-4b0878fe/final-module-02/target/g4a-fix01-golden-comparison.json). Cột đường hiện có gọi QualityService/SourceIdentityService thật với **JdbcTemplate scoped-query model**, không SQL thật. Cột thứ hai là attestation TEST-ONLY. Không ghép provider model vào production.

| O-ID / nguồn | Locator | Tuần actual (determined / inWeek) | Đường hiện có — scoped-query unit model | Provider giả lập — chỉ test | Occurrence CHUNK model |
|---|---|---|---|---|---|
| O01 / A | row 2 / ordinal 1 | true / true | MATCH; Qua validation | MATCH; Qua validation | VALID |
| O02 / A | row 3 / ordinal 2 | true / true | MATCH; Qua validation | MATCH; Qua validation | VALID |
| O03 / A | row 4 / ordinal 3 | true / true | MATCH; Qua validation | MATCH; Qua validation | VALID |
| O04 / A | row 5 / ordinal 4 | true / true | MATCH; Qua validation | MATCH; Qua validation | VALID |
| O05 / A | row 6 / ordinal 5 | true / true | MATCH; Qua validation | MATCH; Qua validation | VALID |
| O06 / A | row 7 / ordinal 6 | true / true | MATCH; Qua validation | MATCH; Qua validation | VALID |
| O07 / B | /records/0 | true / true | MATCH; Qua validation | MATCH; Qua validation | VALID |
| O08 / B | /records/1 | true / true | MATCH; Qua validation | MATCH; Qua validation | VALID |
| O09 / B | /records/2 | true / true | MATCH; Qua validation | MATCH; Qua validation | VALID |
| O10 / B | /records/3 | true / true | MATCH; Qua validation | MATCH; Qua validation | VALID |
| O11 / B | /records/4 | true / true | MATCH; Qua validation | MATCH; Qua validation | VALID |
| O12 / B | /records/5 | true / true | MATCH; Qua validation | MATCH; Qua validation | VALID |
| O13 / A | row 8 / ordinal 7 | true / true | MATCH; Qua validation | MATCH; Qua validation | DUPLICATE |
| O14 / B | /records/6 | true / true | MATCH; Qua validation | MATCH; Qua validation | DUPLICATE |
| O15 / A | row 9 / ordinal 8 | true / true | MATCH; Qua validation | MATCH; Qua validation | DUPLICATE |
| O16 / B | /records/7 | true / true | MATCH; Qua validation | MATCH; Qua validation | DUPLICATE |
| O17 / A | row 10 / ordinal 9 | false / false | MATCH; DF_DATE_INVALID /workDate | MATCH; DF_DATE_INVALID /workDate | INVALID |
| O18 / A | row 11 / ordinal 10 | true / true | MATCH; DF_REQUIRED_VALUE /workRef | MATCH; DF_REQUIRED_VALUE /workRef | INVALID |
| O19 / B | /records/8 | true / true | UNKNOWN; DF_UNKNOWN_IDENTITY /assigneeAccountId | UNKNOWN; DF_UNKNOWN_IDENTITY /assigneeAccountId | INVALID |
| O20 / A | row 12 / ordinal 11 | true / true | UNKNOWN; DF_UNKNOWN_IDENTITY /studentRef | WRONG_SUBJECT; DF_WRONG_SUBJECT /studentRef | INVALID |

Actual quality:20occurrence,16qua/4INVALID. CHUNK loop model vẫn A6/2/3, B6/2/1, tổng12accepted-new/4duplicate/4invalid; [A terminals](../../../runtime/target/g4a-fix01-20261229T090945255Z-4b0878fe/final-module-02/target/g4a-ingest-A-occurrences.json), [B terminals](../../../runtime/target/g4a-fix01-20261229T090945255Z-4b0878fe/final-module-02/target/g4a-ingest-B-occurrences.json). O17 DF_DATE_INVALID; O18 DF_REQUIRED_VALUE; O19 DF_UNKNOWN_IDENTITY; **O20 actual DF_UNKNOWN_IDENTITY**, khác expectation DF_WRONG_SUBJECT của S10. Không sửa fixture chuẩn/kỳ vọng S10 để hợp thức chênh lệch.

Golden PREPARE vẫn seeded raw/manifest; chỉ có2CHUNK receipt objects trong model, không claim4durable SQL receipts. Không claim DB delta=0 từ mock, không works/links/selection/snapshot hoặc full TC049.

### 9.7. Kiểm chứng và AC theo task

| Task / requirement | Expected | Actual / evidence | Kết luận |
|---|---|---|---|
| T001 FR006/BR007–009/NFR003;TC048/049 | B updatedAt/A workDate, strict time/week/code points; keep native | SOURCE_IMPLEMENTED;UNIT/CONTRACT_VERIFIED; [46week/Unicode cases](../../../runtime/target/g4a-fix01-20261229T090945255Z-4b0878fe/test-summary.json), 2CHUNK/SQL-binding models | PASS_SCOPED cho decisions implementation; **task PARTIAL** vì SQL/native period integration chưa chạy |
| T002 FR007/BR001/010/NFR004/005;TC039/050/051 | Current scope, exact mapping, four identity outcomes, redaction, fail-closed | 10identity/golden cases +6privacy cases; real controller/service/handler with repo model; FK inconsistency503 | **PARTIAL**: production foreign-owner source cho O20 chưa có; SQL/native authority integration chưa đủ |

Bốn outcomes sau request được phép: MATCH qua bước danh tính; successful absence UNKNOWN→row INVALID; trusted wrong-owner→DF_WRONG_SUBJECT/row INVALID/model audit; unverifiable/error→503. Có lỗi authority sau row đầu: assert rollback requested/no receipt returned/raw preserved, không giả là SQL atomicity proof. Request revoke bị deny trước receipt và row lookup. Same name/email/alias ở connection khác không ghép; retired/current read/replay/expiry hồi quy giữ.

Canary được kiểm qua actual in-memory controller → service → exception handler: response/receipt, invalid result DTO, audit args và log không chứa private alias/title/name/email/auth marker. Throwing dependency tạo503 và log chỉ type=IllegalStateException, không message/raw; SCOPE_VALIDATION_FAILED chỉ với trusted-provider model WRONG_SUBJECT. Current UNKNOWN không phát audit sai chủ. Không listener hoặc HTTP/TCP thật.

| Attempt | XML | PASS / FAIL / ERROR / SKIP | Ý nghĩa |
|---|---:|---|---|
| focus-module-01 |114|114/0/0/0|Focused baseline+rules, trước bổ sung thêm cases |
| focus-module-02 |60|60/0/0/0|Focused FIX01, trước2SQL-binding cases |
| final-module-01 |333|332/0/0/1|Verify/repackage trước hardening FK contradiction |
| **final-module-02** |**333**|**332/0/0/1**|**Source chốt, verify/repackage exit0** |

Bản cuối: **62case mới FIX01 PASS** (46week/Unicode +10identity/golden +6privacy); **271regression =270PASS/1SKIP**. Một lease-holder JVM phụ NOT_RUN riêng. MySQL IT **9roots =8kế thừa+1mới**, chỉ COMPILE_VERIFIED; MYSQL_RUNTIME_NOT_RUN. Không cộng retries,74case mới G4A trước đây hoặc195/198/65 lịch sử vào số mới FIX01.

Không failed Maven attempt. Các snapshot/log/XML từng lượt giữ nguyên; bước chuẩn bị lệnh ban đầu chưa khởi động Maven không được tính là lượt test. [JUnit](../../../runtime/target/g4a-fix01-20261229T090945255Z-4b0878fe/junit-attempts.json), [XML cuối](../../../runtime/target/g4a-fix01-20261229T090945255Z-4b0878fe/final-module-02/target/surefire-reports), [log cuối](../../../runtime/target/g4a-fix01-20261229T090945255Z-4b0878fe/final-build-02.log), [test summary](../../../runtime/target/g4a-fix01-20261229T090945255Z-4b0878fe/test-summary.json).

Java21/Maven3.9.15, -B -ntp -o -DforkCount=0; một JVM làm việc, profile heap208/meta176/code40MiB/CPU2/SerialGC/stack512KiB. Cache/settings/temp/workingDir/user.dir riêng FIX01; skip personal Maven rc; environment allowlist, toàn bộ live SQL opt-ins=false. Snapshot89file khớp source. [RAM4samples](../../../runtime/target/g4a-fix01-20261229T090945255Z-4b0878fe/memory-summary.json) ≥1,5GiB; minimum screening **7.183.450.112byte / 6.690109GiB**, không phải continuous runtime minimum/RSS peak. Không đổi guard fullstack8.201.696.871byte.

Expectation cũ→mới, không nới assertion:
- B valid: undetermined/false → determined/true/no warning, DEC-001.
- Result signature :g4a-v1 → :g4a-v2; vẫn kiểm đúng số result/dedup.
- JDBC row khác subject: WRONG_SUBJECT → UNVERIFIABLE/503, DEC-003+FK; nhánh trusted WRONG_SUBJECT còn test riêng.
- Tám SQL roots cũ giữ assertion; thêm1outside-week B/DONE/UNMATCHED/warnings/UTC/no auto link IT, chưa chạy.

### 9.8. File và QA

| File | Action | Mục đích |
|---|---|---|
| [IngestChunkService.java](../../../backend/src/main/java/vn/utbridora/dataflow/ingestion/IngestChunkService.java) | MODIFY | Signature :g4a-v2 cho effect mới |
| [NativeLexicalParser.java](../../../backend/src/main/java/vn/utbridora/dataflow/ingestion/NativeLexicalParser.java) | MODIFY | Root source/project limits tính code point |
| [QualityService.java](../../../backend/src/main/java/vn/utbridora/dataflow/ingestion/QualityService.java) | MODIFY | B updatedAt; clear invalid workDate before week |
| [SourceIdentityService.java](../../../backend/src/main/java/vn/utbridora/dataflow/ingestion/SourceIdentityService.java) | MODIFY | FK contradiction → UNVERIFIABLE/503 |
| [G4AGoldenAndChunkTest.java](../../../backend/src/test/java/vn/utbridora/dataflow/ingestion/G4AGoldenAndChunkTest.java) | MODIFY | Expectation B week/signature theo DEC-001 |
| [QualityServiceTest.java](../../../backend/src/test/java/vn/utbridora/dataflow/ingestion/QualityServiceTest.java) | MODIFY | Expectation B week/signature theo DEC-001 |
| [SourceIdentityServiceTest.java](../../../backend/src/test/java/vn/utbridora/dataflow/ingestion/SourceIdentityServiceTest.java) | MODIFY | Expectation fail-closed theo DEC-003 |
| [DataflowG4AMySqlIT.java](../../../backend/src/test/java/vn/utbridora/dataflow/persistence/DataflowG4AMySqlIT.java) | MODIFY | Thêm 1 IT ngoài tuần B; 8 root cũ giữ |
| [G4AFix01IdentityAndGoldenTest.java](../../../backend/src/test/java/vn/utbridora/dataflow/ingestion/G4AFix01IdentityAndGoldenTest.java) | CREATE | Kiểm thử FIX01; không provider/endpoint production mới |
| [G4AFix01PrivacyContractTest.java](../../../backend/src/test/java/vn/utbridora/dataflow/ingestion/G4AFix01PrivacyContractTest.java) | CREATE | Kiểm thử FIX01; không provider/endpoint production mới |
| [G4AFix01WeekAndUnicodeTest.java](../../../backend/src/test/java/vn/utbridora/dataflow/ingestion/G4AFix01WeekAndUnicodeTest.java) | CREATE | Kiểm thử FIX01; không provider/endpoint production mới |

Append đúng hai Markdown G4A; không sửa phần cũ. **8Java MODIFY +3Java test CREATE +2docs APPEND**. [Diff](../../../runtime/target/g4a-fix01-20261229T090945255Z-4b0878fe/source-diff.patch), [changes](../../../runtime/target/g4a-fix01-20261229T090945255Z-4b0878fe/changes.json), [snapshot](../../../runtime/target/g4a-fix01-20261229T090945255Z-4b0878fe/final-module-02-snapshot.json), [QA](../../../runtime/target/g4a-fix01-20261229T090945255Z-4b0878fe/final-qa.json), [scan](../../../runtime/target/g4a-fix01-20261229T090945255Z-4b0878fe/secret-scan.json), [manifest](../../../runtime/target/g4a-fix01-20261229T090945255Z-4b0878fe/output-manifest.json).

JAR mới chỉ ở final-module-02/target, SHA256 **4c27d37cda697920696ff422a66861f88a7e12d512743a4ad207fc787ec60442**. Không cập nhật old JAR/active-build/runner/cache/XML/archive. Cutover tương lai phải pin exact JAR/source, không chỉ nhìn suffix v2; generation/receipt cũ không tự revalidate hoặc backfill.

### 9.9. Điều kiện G4A-FIX02 và điểm dừng

1. Quyền riêng rõ ràng trước SQL runtime; target/project/image/network/mount/UUID/schema/account/port được xác minh trên **instance/fixtures mới**, không retained G2/G3. Không tự mở port guard.
2. Budget/screening mới đúng workload được duyệt, không suy runtime readiness từ RAM offline. Không sửa ngân sách fullstack8.201.696.871byte.
3. Dùng source/JAR FIX01 đã pin; chạy9IT và native period/current-scope integration trong quyền được cấp; kiểm persisted errors/warnings/counters/receipt/audit/rollback/replay.
4. Muốn khép expected O20 cần nguồn wrong-owner authority thật và contract được duyệt; nếu chưa có, giữ UNKNOWN/INVALID và T002 PARTIAL. Không hỏi lại DEC-001–003.
5. Không cần setup NiFi cho kiểm chứng SQL riêng; NiFi/Retry02/FIX02B/G4B không tự thuộc FIX02.

Docker/Compose/WSL/NiFi=0; SQL/JDBC live/Testcontainers=0; retained contents/secret/Env/backup=0; AIworktree/AI8080=0; Git mutation/commit/push/merge/deploy/external API=0. Live **NOT_INSPECTED**; không kết luận equality dữ liệu/metadata sống từ SHA.

G3A-T004 PASS theo build lịch sử; G3 integrated/G3B.2B PARTIAL; Static Review01 COMPLETE; Retry01 PARTIAL; persistence FAIL theo phép so cũ;9diff/16UNKNOWN;POL01–05 chưa duyệt;C NOT_RUN;Gate0 PARTIAL;fullA–E NOT_RUN;FIX02B NOT_STARTED. **Dừng G4A-FIX01**, chưa tự thực hiện FIX02 hoặc phase sau.


## 10. G4A-FIX02 và G-PARALLEL-01 — 29/12/2026 (+07)

**G4A-FIX02 PARTIAL; SQL BLOCKED_ALLOWLIST_PORTS_RESERVED; G4A/T001/T002 vẫn PARTIAL. G-PARALLEL-01 COMPLETE trong phạm vi khảo sát tĩnh.** Một phiên Codex làm tuần tự, không subagent, tài khoản, branch, worktree hoặc bản sao repo phát triển khác. [Số liệu chốt](../../../runtime/target/g4a-fix02-20261229T102450-453Z-cabcba2a/facts.json), [baseline](../../../runtime/target/g4a-fix02-20261229T102450-453Z-cabcba2a/baseline.json), [checkpoint](../../../runtime/target/g4a-fix02-20261229T102450-453Z-cabcba2a/checkpoint.json).

### 10.1. Preflight, phiên bản và phạm vi

Đúng DataFlow root, branch feature/utb-dataflow, HEAD e5b2cc25ab62a050882fee15291412c9a5ab6f0f. Đã đọc quy định áp dụng và đối chiếu hồ sơ FIX01/G0.4C cùng các phần hợp đồng liên quan; không chạy runner cũ. [Git trước](../../../runtime/target/g4a-fix02-20261229T102450-453Z-cabcba2a/git-before.json), [Git sau](../../../runtime/target/g4a-fix02-20261229T102450-453Z-cabcba2a/git-after.json) đều chỉ đọc, hai diff checks exit 0; giữ các thay đổi dirty/untracked kế thừa, gồm hai file frontend.

Baseline 641 file công khai đã lọc; 89 pin nguồn/POM/resources FIX01 khớp. JAR FIX01 vẫn SHA-256 4c27d37cda697920696ff422a66861f88a7e12d512743a4ad207fc787ec60442. Không ghi vào run/cache/archive/JAR/XML cũ hoặc active-build. Output mới độc quyền, realpath/reparse đã kiểm, được Git ignore: `dataflow/runtime/target/g4a-fix02-20261229T102450-453Z-cabcba2a`.

Bản build cuối FIX02 có 90 pin nguồn/POM/resources. **137 file classes/resources ứng dụng biên dịch khớp từng byte với FIX01**, không khác biệt. Chỉ test/harness thay đổi. JAR offline mới SHA-256 01c21e8a1b27f4ef66e63e0e473431b6d40aa9088482c1af64e496905e8c21d5; không được dùng làm runtime. Các test ngoại tuyến dùng classes Maven compile, không tuyên bố chạy trực tiếp JAR. SQL chưa chạy bằng bất kỳ artifact nào. [Snapshot cuối](../../../runtime/target/g4a-fix02-20261229T102450-453Z-cabcba2a/final-module-02-snapshot.json), [compiled application pins](../../../runtime/target/g4a-fix02-20261229T102450-453Z-cabcba2a/facts.json).

### 10.2. Runner/test đã chuẩn bị và giới hạn

Giữ đúng 9 tên method IT gốc và các assertion nghiệp vụ cũ; bổ sung kiểm từng nguồn và O17–O20, fingerprint observer trên 11 bảng theo scope cho replay/revoke/expiry/rollback/MANIFEST_CHECK. Helper observer chỉ SELECT, kiểm UUID/schema/account/internal port và TLS cipher trên mỗi connection; ghi counts/hash/projection đã lọc. **Toàn bộ phần observer/SQL mới chỉ COMPILE_VERIFIED**, chưa có hành vi JDBC thực để nghiệm thu.

Điều chỉnh test harness, không sửa guard ứng dụng:
- Prefix output trước đây g4a-mysql-* không phù hợp output FIX02 được cấp quyền; đổi sang g4a-fix02-* dưới đúng runtime/target, giữ realpath/proof/runId/full container-ID/UUID/port checks.
- IT yêu cầu VALIDATED; kiểm source_connection bằng expectedSourceConnections được runner ghi trong ownership proof của chính target thay vì mặc định mọi lượt đều 0. FRESH tương lai vẫn phải chứng minh schema rỗng trên instance mới; không dùng cơ chế này để bỏ empty-schema guard.
- Observer theo attempt mới, không ghi đè evidence cũ. Chưa tạo ownership-public.json, credential, provisioning hoặc migration khi target chưa hợp lệ. Chưa có runtime coordinator/lifecycle được kiểm thật.

[IT source](../../../backend/src/test/java/vn/utbridora/dataflow/persistence/DataflowG4AMySqlIT.java), [observer helper](../../../backend/src/test/java/vn/utbridora/dataflow/persistence/G4AFix02SqlEvidence.java), [inventory 9 method](../../../runtime/target/g4a-fix02-20261229T102450-453Z-cabcba2a/it-inventory.json). Mặc định DF_G4A_MYSQL_IT tắt; G2/G3 SQL và database/ingestion opt-ins đều false trong build.

### 10.3. Kết quả 9 IT trên MySQL

Điều kiện chung: target mới có ownership proof đầy đủ, cổng hợp lệ theo guard, UUID/schema/account/TLS đúng, V1–V3 đã apply một lần rồi VALIDATED, namespace fixture/attempt riêng. **Không ca nào được discovery/execution bằng MySQL thật ở phiên này.** Static method inventory và class compile không thay thế JUnit SQL execution.

| Method gốc | Expected từ assertion/hợp đồng | Actual SQL / evidence | Status |
|---|---|---|---|
| `goldenReceiptsOccurrencesAndResults` | S10: A 6/2/3; B 6/2/1; 20 occurrence; 4 receipt; O17–O20 đúng mã. | NOT_RUN; không có SQL delta/observer thực | NOT_RUN |
| `invalidRowsHaveSafeTypedErrors` | Lỗi có đúng fieldPath/code/severity/rawValueRef; không alias/tiêu đề sai chủ. | NOT_RUN; không có SQL delta/observer thực | NOT_RUN |
| `sameAliasInAnotherConnectionCannotMatch` | Alias chỉ có ở connection khác không match; 11 INVALID, 0 accepted. | NOT_RUN; không có SQL delta/observer thực | NOT_RUN |
| `retiredMappingIsNotSilentlyRestored` | Mapping RETIRED không tự khôi phục; 11 INVALID. | NOT_RUN; không có SQL delta/observer thực | NOT_RUN |
| `revokeDeniesBeforeCachedReceipt` | Revoke ROOT từ chối trước receipt; không đổi counts/vector. | NOT_RUN; không có SQL delta/observer thực | NOT_RUN |
| `replayAndExpiryDoNotRevalidateOrWrite` | Replay receipt còn hạn không effect; đúng 14 ngày RECEIPT_EXPIRED; vector không đổi. | NOT_RUN; không có SQL delta/observer thực | NOT_RUN |
| `midAuditFaultRollsBackSqlEffect` | Audit fault rollback counts/vector; terminal_count vẫn 0. | NOT_RUN; không có SQL delta/observer thực | NOT_RUN |
| `manifestCheckRemainsReadOnly` | MANIFEST_CHECK trả typed ack, không receipt/effect hoặc vector delta. | NOT_RUN; không có SQL delta/observer thực | NOT_RUN |
| `approvedTaskUpdatedAtPersistsOutsideWeekReasonWithoutSelection` | B updatedAt đúng cuối tuần: UTC activity; warning DF-BR-009/EXCLUDED_WITH_REASON; UNMATCHED; 0 work link. | NOT_RUN; không có SQL delta/observer thực | NOT_RUN |

Tổng: **9 planned, 0 executed, 9 NOT_RUN**. Không có XML SQL mới, SQL connection, persisted observer row/delta, server UUID, schema, migration, TLS cipher hoặc commit proof. Không có SQL application failure để phân loại; blocker hiện tại là preflight target. Exit 0 của offline không được gọi SQL 9/9 PASS.

S10 được giữ nguyên bytes. Các bài ngoại tuyến cuối vẫn kiểm 20 occurrence, quality 16 qua/4 INVALID, CHUNK model A6/2/3+B6/2/1. O17 DATE_INVALID, O18 REQUIRED_VALUE, O19 UNKNOWN, O20 hiện có UNKNOWN; provider giả lập mới trả WRONG_SUBJECT. Đây là unit/model; không suy có 2 PREPARE+2 CHUNK receipt bền vững hoặc full TC049. [20 dòng, hai cột model](../../../runtime/target/g4a-fix02-20261229T102450-453Z-cabcba2a/final-module-02/target/g4a-fix01-golden-comparison.json), [A model](../../../runtime/target/g4a-fix02-20261229T102450-453Z-cabcba2a/final-module-02/target/g4a-ingest-A-occurrences.json), [B model](../../../runtime/target/g4a-fix02-20261229T102450-453Z-cabcba2a/final-module-02/target/g4a-ingest-B-occurrences.json).

### 10.4. Docker, cổng, RAM và cleanup

Sandbox ban đầu từ chối named pipe; phép đọc metadata được thực hiện lại qua cơ chế approval của môi trường, thành công, không đổi quyền Windows/context/daemon. Một lỗi field template version của CLI được sửa trong công cụ mới, không phải lỗi ứng dụng. Lưu riêng [sandbox attempt](../../../runtime/target/g4a-fix02-20261229T102450-453Z-cabcba2a/docker-preflight-attempt01-sandbox-denied.json), [template attempt](../../../runtime/target/g4a-fix02-20261229T102450-453Z-cabcba2a/docker-preflight-attempt02-cli-template.json), [preflight chốt](../../../runtime/target/g4a-fix02-20261229T102450-453Z-cabcba2a/docker-preflight.json).

Engine local Linux dd3d55b1-5554-4e43-adad-871eb2ec8aa6, Docker 29.5.3, VM memory từ info 8.162.783.232 byte, 12 CPU. Cache MySQL Linux amd64 khớp index c831a0f11348d402b43d77453e17d770be2eef356615a2823fe0f5a0d6c8b9af và platform ef9038553b7ea407704f16770e407ffd32f5566f125d0d94f63ff736af1d43f8. Không pull/build image. Phiên bản server MySQL thực **NOT_RUN**, không suy từ tag/image.

| Cổng allowlist | Listener thụ động | Binding container cũ đang dừng | Kết luận |
|---|---|---|---|
| 127.0.0.1:13308 | 0 tại mẫu | G2B fd2ec2b4e07969a3de353201deed067dfe139ee081fb9855db823d59fb5aa25f | Không chiếm hoặc nối vào đích cũ |
| 127.0.0.1:13318 | 0 tại mẫu | G3A 628733c0ffff5ecf217373536f8333483b3c7fe41a898bfcd5715681c1f274b6 | Không chiếm hoặc nối vào đích cũ |

Không có cổng guard nào không vướng reservation. Quyền FIX02 không cho bỏ qua binding container dừng hoặc thêm cổng mới. Không tạo network/volume/container trước khi đủ điều kiện; không listener relay hoặc SQL phát sinh.

Ngân sách sàng lọc SQL: max(5.250.597.520, ceil(20% total)+1GiB MySQL+768MiB toàn JVM+512MiB helper/Docker growth) = **5.785.777.767 byte** với total 16.849.293.312. 768/512MiB là ngân sách bảo thủ, không phải RSS đo được. Không cộng VM free vào Windows. Giữ fullstack guard 8.201.696.871 byte.

| Giai đoạn | Ngưỡng / ngân sách | Actual | Giới hạn |
|---|---|---|---|
| Offline build | 1.610.612.736 byte; một JVM heap208/meta176/code40MiB/CPU2/SerialGC | 6 mẫu lưu; min 7279853568 byte | Screening; không RSS/peak liên tục |
| SQL screening | 5.785.777.767 byte | 3 mẫu cách ≥10s + mẫu xác nhận thứ tư; min **7.413.186.560 byte / 6,904068GiB**; tất cả đạt | 21.852ms; không cần chờ đủ 15 phút khi chuỗi đạt |
| Ngay trước start | Phải đo lại khi có target hợp lệ | NOT_RUN; không có start/allocation | Không dùng mẫu thứ tư làm pre-start proof |
| MySQL đã chạy / trước IT | Remaining growth+JVM+reserve hoặc ngưỡng bảo thủ | NOT_RUN | Không có MySQL mới |
| Runtime/cleanup cgroup | reserve20%, OOM/restart/swap/peak | NOT_APPLICABLE cho container mới | VM pressure/route/subnet/cgroup chưa đủ kiểm; không claim runtime readiness |

[RAM SQL theo thời gian](../../../runtime/target/g4a-fix02-20261229T102450-453Z-cabcba2a/sql-ram-screen.json). Các mẫu offline riêng nằm dưới run; [tổng hợp](../../../runtime/target/g4a-fix02-20261229T102450-453Z-cabcba2a/facts.json). Không hạ ngưỡng, thay pagefile/WSL, đóng app hoặc dừng AI.

Cleanup: 0 container/network/volume/schema/account mới; 0 relay/socket SQL; không có tài nguyên runtime của phiên để stop. Không phát SIGTERM/SIGKILL, xóa volume/network/container hay thu hồi credential cũ. Không credential synthetic được provision hoặc DPAPI backup tạo trong FIX02. Các build/helper đã hoàn tất; [PID readback](../../../runtime/target/g4a-fix02-20261229T102450-453Z-cabcba2a/helper-cleanup.json) xác nhận các PID build được ghi nhận đã thoát. Hai lượt harness ban đầu chưa có PID registration đầy đủ; không tuyên bố đã quan sát mọi tiến trình trên host.

[82 container metadata trước/sau](../../../runtime/target/g4a-fix02-20261229T102450-453Z-cabcba2a/runtime-safety-after.json) khớp các trường được chọn, gồm 5 container đúng project AI; mẫu 8080 thụ động không đổi. Docker **11 lệnh chỉ đọc, 0 mutation**. Không kết nối HTTP/TCP8080 hoặc SQL/volume/log/Env/credential AI. Đây là metadata, **nội dung DB/retained data NOT_INSPECTED**, không chứng minh business-data equality. Named-volume driver/labels độc lập, VM pressure và route/subnet không được nghiệm thu đầy đủ vì target bị chặn trước cấp phát.

### 10.5. Offline và native verification

| Nhóm chốt, không cộng retries | XML | PASS | FAIL | ERROR | SKIP | NOT_RUN riêng |
|---|---:|---:|---:|---:|---:|---|
| Backend final-module-02 | 333 | 332 | 0 | 0 | 1 | 1 lease-holder extra JVM |
| Native adapter/policy | 27 | 27 | 0 | 0 | 0 | Native DB/current-authority integration |
| SQL DataflowG4AMySqlIT | 0 executed / 9 planned | 0 | 0 | 0 | 0 | 9 compile verified |

Backend vẫn chứa 62 FIX01 cases trong 333, không gọi là 62 case mới FIX02. Native gồm **19 case kế thừa +8 mới**. Chạy tuần tự Java21/Maven3.9.15 offline, -B -ntp -o -DforkCount=0, cache/settings/temp/user.dir/CWD riêng, allowlist environment, không server/listener/Testcontainers hoặc tải dependency. SKIP symlink kế thừa; không đổi quyền Windows.

Native harness dùng **13 source native hiện tại byte-identical**, gồm DataflowScopeAdapter, WeeklyReportPolicy, activity policy/session/principal/placement contracts; **4 contract doubles chỉ test** cho AuthorizationPolicy, CaseRuntime, UserAccount, UserRepository. Có native code thật tại boundary nhưng authority/repository là mock, không gọi JPA/SQL/UTB runtime. Kiểm account/role/self/case/student/school/enterprise/term/placement/revoke, Monday/overlap/no-overlap và exact 422 REPORT_WEEK_INVALID; thêm case drift, placement ID, future approval. Không gọi kết quả này native integration PASS. [native sources và doubles](../../../runtime/target/g4a-fix02-20261229T102450-453Z-cabcba2a/native-source-map.json), [XML native](../../../runtime/target/g4a-fix02-20261229T102450-453Z-cabcba2a/native-module-01/target/surefire-reports).

Lịch sử runner:
- offline-01 exit1 do PowerShell splat một chuỗi goal thành ký tự, Maven nhận phase v; chưa có test. Sửa công cụ mới bằng mảng goal tường minh.
- offline-02 wrapper exit1 do PowerShell nâng JVM stderr warning thành lỗi; XML 333 không có failure nhưng không có build exit proof đáng tin cho lượt này, không dùng nghiệm thu.
- offline-03 và final-offline-01 exit0; final-offline-02 exit0 sau khi chốt observer guard từng connection. Giữ mọi log/XML, không đổi assertion để đạt PASS.
- Parser lệnh đọc XML một lần bị lỗi quoting shell trước thực thi; chuyển sang script riêng. Không tính là test failure hoặc lượt test.

[JUnit mọi lượt](../../../runtime/target/g4a-fix02-20261229T102450-453Z-cabcba2a/offline-junit.json), [build log chốt](../../../runtime/target/g4a-fix02-20261229T102450-453Z-cabcba2a/final-offline-02.log), [exit code](../../../runtime/target/g4a-fix02-20261229T102450-453Z-cabcba2a/final-offline-02-result.json), [XML backend chốt](../../../runtime/target/g4a-fix02-20261229T102450-453Z-cabcba2a/final-module-02/target/surefire-reports). Không cộng các lượt retry hoặc số G3/FIX01 lịch sử vào kết quả phiên.

### 10.6. Ma trận nghiệm thu T001/T002

| Task / tiêu chí | Đã kiểm trong FIX02 | Phần thiếu / trạng thái |
|---|---|---|
| T001 required/native/status/Unicode | 333 backend regression; source ứng dụng FIX01 không đổi | SQL storage/codepoint/no truncation chưa chạy; PARTIAL |
| T001 A.workDate/B.updatedAt/tuần VN | Unit boundary/microsecond/offset hồi quy; DEC001–002 giữ | IT thứ9 NOT_RUN |
| T001 Monday/placement REPORT_WEEK_INVALID | 27 native unit/contract, mã422/code đúng tại adapter thật | Authority/DB/HTTP native integration NOT_RUN |
| T002 current service grant/ROOT/child | Source trace + hồi quy unit/security | SQL revoke/replay/current reads/lock proof NOT_RUN |
| T002 exact identity/mapping ACTIVE/retired | Source/FIX01 tests giữ; FK không nới | SQL alias/retired tests NOT_RUN |
| T002 O20 wrong-owner authority | Điểm chặn xác định cụ thể, UNKNOWN an toàn | Chưa có production attestation phù hợp; PARTIAL |
| T002 audit/redaction/rollback | Offline unit/contract/MockMvc regression | Observer SQL/counters/audit/rollback persisted proof NOT_RUN |

Không nâng T001/T002/G4A; không dùng native mock hoặc repository IT để thay browser/NiFi/HTTP transport/full TC039/049/050/051. DEC001–003 vẫn USER_CONFIRMED, không hỏi lại.

### 10.7. G-PARALLEL-01 — khảo sát chỉ đọc, không triển khai phase

Không tìm thấy entry G-PARALLEL-01 trong P09 đã đọc. Đây là khảo sát đề xuất được người dùng duyệt trong phiên hiện tại, **không thêm task, effort hoặc dependency vào registry**. [13 nguồn khảo sát, dòng/hash và 23 task dependency](../../../runtime/target/g4a-fix02-20261229T102450-453Z-cabcba2a/g-parallel-01-survey.json).

| Boundary / nguồn | Điều xác minh được | Điểm chặn / rủi ro |
|---|---|---|
| V1; SourceIdentityService.resolve | FK subject/child; exact alias trong scope/connection, ACTIVE, FOR SHARE. | Không có row ≠ xác nhận người khác sở hữu; row mâu thuẫn FK →503. |
| JdbcIngestionAuthority.read/lockRoot | Current client/credential; ROOT/child ACTIVE; opaque binding; subject/case/term/org/source/project. | Không phải source-account directory có quyền xác nhận sai chủ. |
| QualityService/CoreRowClassifier/IngestChunkService | Có typed Lookup, nhánh wrong-subject/audit và receipt-first. | Injection seam hoặc model test không chứng minh provider production. |
| DataflowScopeAdapter.resolve/matches | Phiên/account/self/current STUDENT grant, case, placement, org/term/week. | Không sở hữu thông tin chủ tài khoản nguồn ngoài; native DB chưa chạy. |

Không thấy provider/attestation sai chủ có thẩm quyền và được phép sử dụng trong các boundary đã đọc. Không kết luận toàn bộ repository/deployment không có. Không tra DB ngoài scope, tên/email, hardcode sentinel hoặc sửa fixture/FK.

Hợp đồng tối thiểu tương lai — **PROPOSED, chưa phê duyệt**: issuer thực sự quản lý source account; grant đọc đúng subject/case/term/school/enterprise/connection/source/project/exact alias; assertion/evidence ID+issuer version+issuedAt/notBefore/expiresAt UTC; current revoke/version; MATCH/UNKNOWN/trusted WRONG_SUBJECT/UNVERIFIABLE riêng. Chỉ trả kết quả tối thiểu thuộc expected subject, không foreign PII/global search. Không remote HTTP trong SQL lock hiện tại; cần thiết kế recheck/fence riêng khi được duyệt. Không provider hay endpoint mới được tạo.

Frontend hiện có route /thuc-tap/dataflow trong App/routes và DataflowPage synthetic (khác mô tả route còn PROPOSED ở P06 lịch sử). Có thể tái sử dụng shell, Field/Notice/EmptyState/LoadingState/PagerNav/OperationToasts và session/CSRF client sau review riêng. **Không sửa frontend.** Thiếu binding DTO/handler cho verified scope/case/week, candidate/input versions, coverage+counters+3timestamps, redacted evidence/history, proposal/PREVIEW/CONFIRM, immutable snapshot, command recovery/handoff và revision-aware feedback. Operation allowlist hiện có không đồng nghĩa các endpoint dịch vụ G4–G6 đã triển khai hoặc có quyền runtime.

Thứ tự một Codex theo P09, chỉ là đề xuất:
1. Khép đích FIX02 và SQL9; khép/ra quyết định rõ về authority O20 và các acceptance chưa đủ trước khi nâng T002.
2. G4-T003 ← T002; T004 ← T003; T005 ← T004; T006 ← T005. Việc dedup/exact-link/coverage có thể đọc contract và chuẩn bị checklist offline khi được duyệt, không tự code trước prerequisite.
3. G5-T001 ← G4-T005, rồi T002→T003→T004→T005 theo registry; CAS/projection/selection không thuộc FIX02.
4. **G2C-PRE01 tại lần bàn giao G6, trước G6-T001**; không khảo sát toàn bộ API ở phiên này. G6-T001 cần G5-T004 và G2-T006; sau đó canonical CREATE/UPDATE, recovery, feedback và native integration.
5. G7-T001 cần G6-T006+G1-T004; T002→T003→T004→T005. G7 UI8components/12actions và Gate C chưa được thực thi.

Chuẩn bị offline khả thi cho lần được duyệt: DTO examples từ S07, bảng mapping field/error/empty/loading/409/503/session, test vectors selected-only/CAS, checklist identity/retention/receipt-replay. Không mock server/UI hoặc roadmap modification trong FIX02; không chốt G7 PASS.

### 10.8. Quyết định còn cần chủ dự án và điểm dừng

- **Đường kết nối SQL:** cần phương án loopback hợp lệ trước runtime. Có thể xem xét phê duyệt riêng relay tạm gắn full-ID mới tại một cổng guard với ngoại lệ reservation được nêu rõ, hoặc thay đổi allowlist trong nhiệm vụ riêng sau review. Khuyến nghị giữ guard hiện tại và chỉ chọn ngoại lệ relay hẹp khi có xác nhận không tranh chấp restart đích cũ. FIX02 hiện tại **không có quyền tự áp dụng ngoại lệ**; không tạo instance chờ cổng.
- **O20:** cần owner/source-directory authority và hợp đồng có thể kiểm chứng; nếu chỉ có absence thì giữ UNKNOWN/INVALID. Việc thay acceptance S10 hoặc bỏ yêu cầu authority cần quyết định riêng, không thực hiện ngầm.
- **Tiếp tục G4–G7:** chỉ sau prerequisite/evidence và chỉ thị phase tương ứng; không coi khảo sát này là approval thực thi.

### 10.9. File, QA và bảo toàn

**MODIFY** một test DataflowG4AMySqlIT.java; **CREATE** một test-support G4AFix02SqlEvidence.java; **APPEND** đúng hai báo cáo G4A, giữ prefix 44.499/12.948 byte. Source ứng dụng/POM/V1–V3/Flyway config/target guard/security/native/frontend/flow/fixture chuẩn/SRS/plan/G3/HTML không sửa. Công cụ/output mới chỉ dưới ignored run.

[File manifest](../../../runtime/target/g4a-fix02-20261229T102450-453Z-cabcba2a/changes.json), [test diff](../../../runtime/target/g4a-fix02-20261229T102450-453Z-cabcba2a/test-diff.patch), [QA](../../../runtime/target/g4a-fix02-20261229T102450-453Z-cabcba2a/final-qa.json), [source safety](../../../runtime/target/g4a-fix02-20261229T102450-453Z-cabcba2a/final-safety.json), [bounded scan](../../../runtime/target/g4a-fix02-20261229T102450-453Z-cabcba2a/secret-scan.json), [output manifest](../../../runtime/target/g4a-fix02-20261229T102450-453Z-cabcba2a/output-manifest.json). Quét giới hạn source/test thay đổi, phần append, output/log/XML do phiên tạo; không mở secret/backup/DPAPI cũ và không khẳng định toàn repo không secret.

Docker read11/mutation0; MySQL/SQL/JDBC live0; retained contents0; AI worktree/8080 active requests0; Git mutation/commit/push/merge/deploy0; external business/provider API0. Metadata runtime được đọc có chọn lọc; nội dung DB/retained **NOT_INSPECTED**.

Giữ G3 PARTIAL; G3A-T004 PASS chỉ build lịch sử; G3B.2B-FIX02A PARTIAL; Static Review01 COMPLETE; Retry01 PARTIAL; persistence FAIL;9diff/16UNKNOWN; POL01–05 chưa duyệt; Snapshot C NOT_RUN; Gate0 PARTIAL; full A–E NOT_RUN; FIX02B NOT_STARTED. **Dừng sau FIX02 và khảo sát**, không Retry02/FIX02B/G4B/G5–G7.


### 10.10. QA chốt

**172 local links hợp lệ; 641 baseline pins =638 unchanged+1 test MODIFY+2 report APPEND; 137 compiled application files byte-identical FIX01.** Bước QA đầu phát hiện parser gộp nhầm self-closing testcase (326 parsed so với333 suite totals); đã sửa parser non-greedy và đối chiếu đủ333 testcase/unique IDs, giữ nguyên XML/assertion. Lỗi QA parser và lần PASS cuối được lưu trong qa-history.json ở output mới; không tính thành test failure hay test mới.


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
