# G4 — Completion và bàn giao G5

Ngày 29/12/2026 (+07). **G4 PARTIAL; G5_T001_DEPENDENCY=NOT_MET; READY_FOR_G5=NO.** Công việc độc lập được phép đã triển khai và kiểm lại; chưa triển khai G5. FIX03 đã vượt blocker cổng bằng test-only target13328 và chạy đủ9 IT gốc thật. Kết quả suite chốt không thay thế bằng chứng authority còn thiếu.

## 1. Baseline, quyền và nguồn bằng chứng

Worktree duy nhất utbridora-dataflow; branch feature/utb-dataflow; HEAD e5b2cc25ab62a050882fee15291412c9a5ab6f0f. Một Codex tuần tự. [P09 registry](../../03-implementation-plan/09_IMPLEMENTATION_BACKLOG_AND_DEPENDENCIES.md) là chuẩn dependency/AC; [P01 corrections](../../03-implementation-plan/01_G04B_FINAL_CORRECTIONS.md) có18 F03; [S10](../../02-specification/10_DATA_QUALITY_AND_RECONCILIATION.md) và [S14](../../02-specification/14_TEST_SPECIFICATION_AND_ACCEPTANCE.md) là chuẩn business/test. Baseline650 public pins và prefix2report được giữ trong [baseline](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/baseline.json). Không sửa registry/roadmap/SRS.

| Local evidence ID | Phạm vi và mức kiểm chứng | Mở |
|---|---|---|
| G4-E01 | Git/baseline/public file pins; chưa suy runtime | [Baseline](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/baseline.json) |
| G4-E02 | Java21/Maven3.9.15 offline verify/repackage;400XML | [Core XML summary](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/offline-final-11-junit/summary.json) |
| G4-E03 |150 compiled classes/resources;0helper test trong production JAR; không launch JAR | [Artifact pins](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/sql-module-11-artifact-audit.json) |
| G4-E04 | Flyway thật V1–V3 applied3 lần đầu; final validate/no-op0 | [Migration history](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/migration-actual.json); [Validate04](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/validate-04-junit/summary.json) |
| G4-E05 |9 original IT real SQL/direct services, không HTTP business server | [9 IT](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/sql-nine-04-junit/summary.json) |
| G4-E06 |21 extra IT real SQL, test-only grant/catalog rõ ràng | [21 IT](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/sql-g4-extra-03-junit/summary.json) |
| G4-E07 | Independent observer SELECT-only;11-table vectors, receipts/audit/locators | [Original observers](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/sql-observer-07); [Extra observers](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/sql-observer-08) |
| G4-E08 |18 F03 model/backend projection; không NiFi/UI runtime | [Contract + actual model](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/f03-contract-and-model.json) |
| G4-E09 | Golden + link preconditions + sampled RAM + own-fixture protection | [Facts](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/final-facts.json) |
| G4-E10 | Source changes/prefix/whitelist; QA và filtered protected metadata | [Source audit](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/source-audit-latest.json); [Final QA](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/final-qa.json); [Metadata](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/inventory-final.json) |
| G4-E11 | Native27 lịch sử với4contract doubles; không rerun để tăng count | [G4A FIX02 report](../G4A/VERIFICATION.md); [Native source map](../../../runtime/target/g4a-fix02-20261229T102450-453Z-cabcba2a/native-source-map.json) |

## 2. Task/AC/dependency matrix

G3-T004 có PASS lịch sử theo pinned build; regression current build đã chạy. Chuỗi P09 giữ G3-T004→T001→T002→T003→T004→T005→T006. Independent code/test phía sau không được xem là dependency đã đạt.

| Task / AC | Dependency và requirement/test roots | Implementation | Test cụ thể | Expected → actual | Giới hạn / status |
|---|---|---|---|---|---|
| T001 · required/native/status/length | G3-T004; FR006/BR007–009/NFR003; TC048/049 | QualityService/CoreRowClassifier; code points và strict native fields | 400-core regression + sqlUnicodeBoundaryPreservesCodePointsAndNativeLocator + original Golden | SOURCE/UNIT/CONTRACT/SQL VERIFIED; giữ20 terminal | Native DB/period integration chưa có; root task PARTIAL |
| T001 · date/week/locator | TC048/049; DEC001–002 đã USER_CONFIRMED | A workDate; B updatedAt→UTC→VN [Monday,nextMonday); exact REPORT_WEEK_INVALID ở native source | Outside-week SQL, invalidRows; Unicode/multiline/strict calendar core;27 native tests lịch sử | SQL persisted warnings/locator và12/4/4; native chỉ SOURCE/UNIT/CONTRACT | Không nâng27 native mock/contract thành native integration; PARTIAL |
| T002 · alias/current scope | T001; FR007/NFR004/005; TC039/050/051 | Current NIFI credential + opaque binding, ROOT/child ACTIVE; scoped exact alias/version | sameAlias/retiredMapping/revoke; currentGrantAndWrongSubjectHideProjectionBeforeDataEscapes; connectionOutsideCurrentGrantCannotLinkOrDisclose | Đúng deny trước disclosure/effect; vector11 bảng không đổi | T001 prerequisite chưa fully closed; gateway authority production chưa nối; PARTIAL |
| T002 · O20/privacy/unavailable | DEC003; TC039/050/051 | Successful absence UNKNOWN; only trusted wrong-owner can classify WRONG_SUBJECT; source/error/audit redaction | Original Golden O20 DF_UNKNOWN_IDENTITY; typed provider test/mocks; G4CurrentAuthorityUnavailableTest | O20 INVALID UNKNOWN đúng hiện trạng; unavailable không còn bị biến thành denial giả | Không có production attestation đủ issuer/binding/revoke; S10 expected wrong-owner chưa đạt production; PARTIAL |
| T003 · canonical source/version/occurrence | T002; FR008/BR011; TC018/026/049 | CanonicalSourcePayload + immutable version + current mapping/rule signature | CanonicalEquivalent..., namespace test, mappingEpoch..., processingEpochDrift... | Raw/locator/occurrence riêng; version/result reuse đúng; rule/mapping mới không overwrite lịch sử | Independent implementation/tests đạt; prerequisite T002 còn mở → task PARTIAL |
| T003 · retry/concurrency/variant/expiry | BR024/F02; TC018/026 | Receipt-first, 14×24h UTC giữ nguyên; COMPLETE replay 0 new effects | Original replay/expiry; completeTwentyOneRowsAndConcurrentLastChunkReplayHaveNoSecondEffect; changedChunkPayloadCannotReuseCommittedReceipt; sameRevisionChangedPayloadKeepsVariantAndFlags | 21 terminal,2 CHUNK+1 PREPARE; concurrent original receipt; payload conflict409; retained variants | SQL service tests, không dropped HTTP ACK/NiFi runtime; full root xuyên phase chưa claim |
| T004 · exact link và unknown work | T003; FR009/BR012; TC052/053 | ExactWorkLinkService; không fuzzy/title/name/email; explicit current project binding; existing work_item | unknownCanonicalReferenceRemainsUnmatched; unboundJournalCannotInheritTaskProject; differentExplicitProjectCannotLinkEqualWorkRef | Không catalog→0work/0link; không binding hoặc khác project→chỉ6TASK links; primary result immutable UNMATCHED | Catalog provisioning/project ownership production chưa xác lập; không tự tạo6work từ raw; PARTIAL |
| T004 · history/conflict/rollback | FR010/BR013–015; TC052–055 phạm vi G4 | Unique active result; history preserved; status current generation/window; no manual decision | exactCatalogLinksGoldenWithoutDecisionsAndReplayWritesNothing; concurrentExactLinkingHasOneEffectSet; linkAuditFaultRollsBackAllLinksAndCounters; newerRevisionDoesNotConflictWithHistoricalStatus; semantics/window model | Với catalog6/binding ABC explicit:12 links;2flags/1group;W47+2links;0selected;rollback/replay vectors giữ | Đây là synthetic-precondition SQL proof; manual proposal/resolve/select/CAS thuộc G5, chưa thực hiện |
| T005 · F03/coverage | T004; FR012/026/027; TC049/058/025/029/031/067/046/052/056/068 | SourceCoverageProjection + G4CoverageReadService | 18 model IDs theo P01; missingAndNewPartialSourceBlockWhileOldCompleteRemainsVisible; lateOldCompletionDoesNotRegressActiveGeneration; processingEpochDrift... | Missing/PARTIAL/stale/unverified chặn; active generation không lùi; COMPLETE không suy từ ACK | Model backend + SQL, không NiFi/UI runtime; prerequisite T004 và gateway provider chưa khép → PARTIAL |
| T005 · timestamps/retention/read privacy | BR026/F03 | 3 nullable stamps từ PREPARE/batch/report_sync; ACTIVE children; no raw text | sourceCoverageIsReadOnlyAndHasThreeIndependentNullableTimestamps; unavailableRawBlocksCoverageWithoutInventingFailedRun; revokedChildIsAbsentFromCurrentProjection; feedbackTimestampOnlyComesFromSuccessfulObservations | 2received/processed stamps có SQL; feedback=null vì0 report_sync; positive feedback chỉ model; MISSING_CONTENT không đổi COMPLETE | Không tạo successful native observation/S1 giả; internal gateway grant trong IT là TEST-ONLY |
| T006 · regression/closure | T005; FR006/007/008/009/010/012; NFR003/004 | Build chốt, original9 và21extra, guard/security/G3 affected regression | 400XML399PASS1SKIP;9/9 SQL;21/21 SQL;validate/no-op1PASS; source/JAR/metadata QA | Không còn test FAIL/ERROR trên suite chốt; các lượt đỏ/lỗi giữ riêng | Full task PARTIAL vì authority/catalog/native gaps, symlinkSKIP và prerequisite chain; không tự thêm edge P09 |

Tất cả6 task giữ **PARTIAL** ở mức nghiệm thu tổng. Các subcase SQL/UNIT đã đạt không bị gọi NOT_RUN; các full test roots xuyên G4–G7/native/decision workflow chưa được gọi PASS. DF-G5-T001 phụ thuộc trực tiếp T005 theo P09; T006 không phải edge mới tự thêm.

## 3. Implementation và transaction boundary

| File / method thực | Nội dung |
|---|---|
| [CanonicalSourcePayload.hash](../../../backend/src/main/java/vn/utbridora/dataflow/ingestion/CanonicalSourcePayload.java) | NFC, newline, trim Unicode edges, optional equivalence; TASK namespace system/project; raw/native/locator không đổi |
| [IngestChunkService.ingest](../../../backend/src/main/java/vn/utbridora/dataflow/ingestion/IngestChunkService.java) | NEW effect dùng signature nifi-v1:<runRule>:m<mapping>:g4b-v3; replay/expiry trước effect; link callback cùng transaction |
| [JdbcIngestionAuthority.permits / lockRoot](../../../backend/src/main/java/vn/utbridora/dataflow/ingestion/JdbcIngestionAuthority.java) | Current credential/opaque binding/ROOT/child; denied false, unavailable propagate; mappingVersion đọc thật |
| [ExactWorkLinkService.linkCurrent](../../../backend/src/main/java/vn/utbridora/dataflow/ingestion/ExactWorkLinkService.java) | ROOT serialize; REQUIRED; explicit child.project_ref; existing scoped work only; current status facts; variant history; không select/resolve |
| [WorkConflictProjection.project](../../../backend/src/main/java/vn/utbridora/dataflow/ingestion/WorkConflictProjection.java) | Exact scope/week/project; same semantics và VN half-open window; dedupe result ID; 2 flags/1group |
| [SourceCoverageProjection.source / eligible](../../../backend/src/main/java/vn/utbridora/dataflow/ingestion/SourceCoverageProjection.java) | Latest received khác highest complete generation; không dùng transport để đổi durable state; EMPTY/retention/current-proof guards |
| [G4CoverageReadService.read](../../../backend/src/main/java/vn/utbridora/dataflow/ingestion/G4CoverageReadService.java) | Internal G4 read model; current grant checks; ACTIVE children; version vector, sanitized locator/errors, counters và3timestamps; 0 DB write |

Production thay đổi3file chung ingestion và thêm5class G4;9test/support mới,6test/support kế thừa được sửa. [Source audit](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/source-audit-latest.json) ghi path/hash cụ thể. IngestionConfiguration chỉ nối link callback nội bộ, DB/ingestion mặc định vẫn off. Không tạo API/PREVIEW/CONFIRM/new schema. ROOT lock→current child→run/receipt→new effect giữ; receipt replay không revalidate/relink/reaudit. Link callback REQUIRED tham gia transaction CHUNK, fault rollback nguyên tử. Không sửa lịch sử signature/receipts cũ; G3A PASS vẫn chỉ đúng build lịch sử.

Canonical business comparison khác raw hash: source version key scoped connection/external ID/revision/canonical payload; TASK payload còn bound sourceSystem/project. Occurrence ordinal/native types/raw/locator giữ riêng. Mapping/rule epoch mới có processing result mới, không thay source-version history. Result primary UNMATCHED bất biến; link membership là relation riêng, không sửa primary để né immutable constraint.

Automatic link yêu cầu canonical work đã tồn tại trong đúng ROOT/week và child.project_ref đúng project duy nhất của active TASK. Journal unbound không được mượn project; unknown key không tự tạo work. Mọi link automatic selected=false/decision_version0. Current-generation status conflict dùng same normalized work-status semantics và activity nằm tuần VN; content variants cùng ID/revision được giữ cả lịch sử. Không tự thắng status, resolve conflict hay chọn evidence.

## 4. Đúng9 IT gốc — final run04

[Command/exit log](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/sql-nine-04.log); source [DataflowG4AMySqlIT](../../../backend/src/test/java/vn/utbridora/dataflow/persistence/DataflowG4AMySqlIT.java). Tất cả qua production repository/service/transaction trên MySQL8.4; test datasource13328 khác production wiring. HTTP status dưới đây là status contract của IngestionFailure/receipt; không khởi động HTTP business server.

| Method | Expected / actual assertion | Final | Evidence |
|---|---|---|---|
| invalidRowsHaveSafeTypedErrors | 4 error fields; không đưa alias/value người khác vào error | PASS | [XML](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/sql-nine-04-junit/TEST-vn.utbridora.dataflow.persistence.DataflowG4AMySqlIT.xml) |
| revokeDeniesBeforeCachedReceipt | Current revoke chặn trước cached receipt; direct service hidden404; 0 effect | PASS | [XML](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/sql-nine-04-junit/TEST-vn.utbridora.dataflow.persistence.DataflowG4AMySqlIT.xml) |
| replayAndExpiryDoNotRevalidateOrWrite | Replay original; đúng14 ngày RECEIPT_EXPIRED; vector11 bảng không đổi | PASS | [XML](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/sql-nine-04-junit/TEST-vn.utbridora.dataflow.persistence.DataflowG4AMySqlIT.xml) |
| retiredMappingIsNotSilentlyRestored | Mapping RETIRED → không silently restore/MATCH | PASS | [XML](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/sql-nine-04-junit/TEST-vn.utbridora.dataflow.persistence.DataflowG4AMySqlIT.xml) |
| midAuditFaultRollsBackSqlEffect | Fault audit → rollback receipt/effects/counters; giữ raw | PASS | [XML](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/sql-nine-04-junit/TEST-vn.utbridora.dataflow.persistence.DataflowG4AMySqlIT.xml) |
| manifestCheckRemainsReadOnly | MANIFEST_CHECK giữ nguyên vector11 bảng | PASS | [XML](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/sql-nine-04-junit/TEST-vn.utbridora.dataflow.persistence.DataflowG4AMySqlIT.xml) |
| sameAliasInAnotherConnectionCannotMatch | 11 INVALID; alias connection khác không được dùng | PASS | [XML](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/sql-nine-04-junit/TEST-vn.utbridora.dataflow.persistence.DataflowG4AMySqlIT.xml) |
| goldenReceiptsOccurrencesAndResults | 20 terminal; 12/4/4; 4 receipts; typed O20 UNKNOWN | PASS | [XML](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/sql-nine-04-junit/TEST-vn.utbridora.dataflow.persistence.DataflowG4AMySqlIT.xml) |
| approvedTaskUpdatedAtPersistsOutsideWeekReasonWithoutSelection | B updatedAt ngoài tuần → UNMATCHED + reason; không chọn evidence | PASS | [XML](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/sql-nine-04-junit/TEST-vn.utbridora.dataflow.persistence.DataflowG4AMySqlIT.xml) |

## 5.21 IT G4 bổ sung — final run03

[Log](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/sql-g4-extra-03.log); source [G4CompletionMySqlIT](../../../backend/src/test/java/vn/utbridora/dataflow/persistence/G4CompletionMySqlIT.java). Mỗi case scope/raw root riêng. Read grant lambda là TEST-ONLY, không wired production. Catalog6/project ABC fixture là precondition minh bạch.

| Method | Final | Observer sau commit/rollback |
|---|---|---|
| canonicalEquivalentRawCreatesDistinctOccurrencesButOneVersion | PASS | [Observer](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/sql-observer-08/canonicalEquivalentRawCreatesDistinctOccurrencesButOneVersion-after-method.json) |
| sqlUnicodeBoundaryPreservesCodePointsAndNativeLocator | PASS | [Observer](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/sql-observer-08/sqlUnicodeBoundaryPreservesCodePointsAndNativeLocator-after-method.json) |
| changedChunkPayloadCannotReuseCommittedReceipt | PASS | [Observer](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/sql-observer-08/changedChunkPayloadCannotReuseCommittedReceipt-after-method.json) |
| sameRevisionChangedPayloadKeepsVariantAndFlags | PASS | [Observer](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/sql-observer-08/sameRevisionChangedPayloadKeepsVariantAndFlags-after-method.json) |
| currentGrantAndWrongSubjectHideProjectionBeforeDataEscapes | PASS | [Observer](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/sql-observer-08/currentGrantAndWrongSubjectHideProjectionBeforeDataEscapes-after-method.json) |
| sourceCoverageIsReadOnlyAndHasThreeIndependentNullableTimestamps | PASS | [Observer](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/sql-observer-08/sourceCoverageIsReadOnlyAndHasThreeIndependentNullableTimestamps-after-method.json) |
| newerRevisionDoesNotConflictWithHistoricalStatus | PASS | [Observer](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/sql-observer-08/newerRevisionDoesNotConflictWithHistoricalStatus-after-method.json) |
| unavailableRawBlocksCoverageWithoutInventingFailedRun | PASS | [Observer](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/sql-observer-08/unavailableRawBlocksCoverageWithoutInventingFailedRun-after-method.json) |
| exactCatalogLinksGoldenWithoutDecisionsAndReplayWritesNothing | PASS | [Observer](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/sql-observer-08/exactCatalogLinksGoldenWithoutDecisionsAndReplayWritesNothing-after-method.json) |
| connectionOutsideCurrentGrantCannotLinkOrDisclose | PASS | [Observer](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/sql-observer-08/connectionOutsideCurrentGrantCannotLinkOrDisclose-after-method.json) |
| processingEpochDriftDoesNotAdvertiseCurrentCoverage | PASS | [Observer](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/sql-observer-08/processingEpochDriftDoesNotAdvertiseCurrentCoverage-after-method.json) |
| unboundJournalCannotInheritTaskProject | PASS | [Observer](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/sql-observer-08/unboundJournalCannotInheritTaskProject-after-method.json) |
| linkAuditFaultRollsBackAllLinksAndCounters | PASS | [Observer](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/sql-observer-08/linkAuditFaultRollsBackAllLinksAndCounters-after-method.json) |
| revokedChildIsAbsentFromCurrentProjection | PASS | [Observer](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/sql-observer-08/revokedChildIsAbsentFromCurrentProjection-after-method.json) |
| unknownCanonicalReferenceRemainsUnmatched | PASS | [Observer](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/sql-observer-08/unknownCanonicalReferenceRemainsUnmatched-after-method.json) |
| mappingEpochCreatesNewResultWithoutChangingSourceHistory | PASS | [Observer](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/sql-observer-08/mappingEpochCreatesNewResultWithoutChangingSourceHistory-after-method.json) |
| lateOldCompletionDoesNotRegressActiveGeneration | PASS | [Observer](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/sql-observer-08/lateOldCompletionDoesNotRegressActiveGeneration-after-method.json) |
| missingAndNewPartialSourceBlockWhileOldCompleteRemainsVisible | PASS | [Observer](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/sql-observer-08/missingAndNewPartialSourceBlockWhileOldCompleteRemainsVisible-after-method.json) |
| completeTwentyOneRowsAndConcurrentLastChunkReplayHaveNoSecondEffect | PASS | [Observer](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/sql-observer-08/completeTwentyOneRowsAndConcurrentLastChunkReplayHaveNoSecondEffect-after-method.json) |
| differentExplicitProjectCannotLinkEqualWorkRef | PASS | [Observer](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/sql-observer-08/differentExplicitProjectCannotLinkEqualWorkRef-after-method.json) |
| concurrentExactLinkingHasOneEffectSet | PASS | [Observer](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/sql-observer-08/concurrentExactLinkingHasOneEffectSet-after-method.json) |

unavailableRaw test cập nhật availability metadata trên fixture mới để mô phỏng retention; không chạy job xóa raw và không sửa fixture trước. Current run vẫn COMPLETE,4receipts giữ, read projection chặn vì thiếu proof. Không gọi đây là kết quả chạy retention scheduler thật.

## 6. Golden/audit theo giai đoạn

| Giai đoạn | Actual | Phạm vi bằng chứng |
|---|---|---|
| Parse/terminal namespace mới | A11+B9=20; A6/2/3;B6/2/1;12new/4dup/4invalid | Original SQL observer07;2COMPLETE runs |
| Storage |2RAW+20OCCURRENCE+12SOURCE_VERSION=34source_record;16results=12version+4invalid | SQL;4receipts=2PREPARE+2CHUNK |
| O13–O16 |4duplicate occurrences ordinal7/8 mỗi nguồn, source-version IDs trỏ bản VALID gốc | [Facts references](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/final-facts.json); không thêm result/link vì duplicate |
| O20 | INVALID DF_UNKNOWN_IDENTITY | Production scoped absence; DF_WRONG_SUBJECT chỉ trusted-provider model; giữ mismatch S10 |
| Fresh ingest chưa catalog |0work/0link | Unknown canonical key giữ UNMATCHED; không claim auto-create6works |
| Link có catalog/binding fixture |6works/12links;W42=2STATUS_CONFLICT flags/1group;W47 tồn tại với2links | [Read projection](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/g4-sql-projection-c1864900-dd3f-4877-98ee-597bb3efcb02.json); real SQL, catalog6 và Journal project ABC được seed tường minh |
| Decision/snapshot |0selected automatic,0snapshot | Không resolveW42/excludeW47/select5work10evidence/tạoS1 trong G4 |
| Ingest audit |2RAW_PREPARED+2INGEST_CHUNK_COMMITTED+2VALIDATION_COMPLETED | Golden original SQL6audit; UNKNOWN không phát wrong-owner audit giả |
| Link audit |12WORK_EVIDENCE_LINKED; conflict effect audit một lần | Extra observer; repeated link/replay không tăng vector/counters |
| Fault/concurrency |Audit fault rollback vector11bảng; two link workers chỉ12effect;21-row COMPLETE replay cùng receipt | Extra SQL, không transport/NiFi proof |

## 7.18 F03 — contract trích chính xác, actual model riêng

[Full11-column contract transcription + inputs/outputs](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/f03-contract-and-model.json). Mỗi ID dưới đây là một durable-state vector đại diện, transport được mô phỏng; không kết luận DB từ timeout/ACK. Các hàng có nhiều outcome hợp lệ trong P01 không bị thu gọn thành một truth runtime. EMPTY0 có PREPARE và0CHUNK/0fake rows; eligibility còn cần explicitEMPTYack, other selected work và fresh guards ở consumer G5. Không thêm guard-success durable flag.

| ID | Tình huống P01 | Receipt / DB effects theo contract | Actual coverage model | Warning | Evidence |
|---|---|---|---|---|---|
| C-F03-01 | Chưa list file | Không; 0 | MISSING; complete=false | Không thêm | [Model](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/sql-module-11/target/f03-01.json) |
| C-F03-02 | FetchFile lỗi | Không mới; 0 | MISSING; complete=false | Không thêm | [Model](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/sql-module-11/target/f03-02.json) |
| C-F03-03 | RAW chưa tới backend | UNKNOWN; Không suy từ timeout | MISSING; complete=false | Không thêm | [Model](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/sql-module-11/target/f03-03.json) |
| C-F03-04 | RAW rollback | Không mới; 0DB mới; raw orphan có thể còn | MISSING; complete=false | Không thêm | [Model](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/sql-module-11/target/f03-04.json) |
| C-F03-05 | RAW commit mất ACK | PREPARE có; PREPAREdurable | PARTIAL; complete=false | Không thêm | [Model](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/sql-module-11/target/f03-05.json) |
| C-F03-06 | Empty COMPLETE0 | PREPARE; 0source rows/chunk receipts | SOURCE_SNAPSHOT_COMPLETE; complete=true | EMPTY_SOURCE | [Model](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/sql-module-11/target/f03-06.json) |
| C-F03-07 | Empty guard failure | PREPARE; 0guardwrite | SOURCE_SNAPSHOT_COMPLETE; complete=true | EMPTY_SOURCE | [Model](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/sql-module-11/target/f03-07.json) |
| C-F03-08 | Empty guard lostACK | PREPARE; 0guardwrite | SOURCE_SNAPSHOT_COMPLETE; complete=true | EMPTY_SOURCE | [Model](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/sql-module-11/target/f03-08.json) |
| C-F03-09 | Nonempty guard failure | PREPARE; 0guardwrite | PARTIAL; complete=false | Không thêm | [Model](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/sql-module-11/target/f03-09.json) |
| C-F03-10 | Metadata chặn trước HTTP | Không mới; 0CHUNK | PARTIAL; complete=false | Không thêm | [Model](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/sql-module-11/target/f03-10.json) |
| C-F03-11 | Chunk đầu commit/sau lỗi | CHUNK0; 20occurrences ví dụ | PARTIAL; complete=false | Không thêm | [Model](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/sql-module-11/target/f03-11.json) |
| C-F03-12 | Chunk cuối commit mất ACK | CHUNK0/1 có; 21terminal ví dụ;0 lần 2 | SOURCE_SNAPSHOT_COMPLETE; complete=true | Không thêm | [Model](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/sql-module-11/target/f03-12.json) |
| C-F03-13 | Exhausted trước commit | UNKNOWN/none; Không suy từclient | MISSING; complete=false | Không thêm | [Model](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/sql-module-11/target/f03-13.json) |
| C-F03-14 | Exhausted saucommit | Durable nếu retained; Không rollback giả | SOURCE_SNAPSHOT_COMPLETE; complete=true | Không thêm | [Model](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/sql-module-11/target/f03-14.json) |
| C-F03-15 | NiFi restart | Như trước; Chỉcommits cũ | SOURCE_SNAPSHOT_COMPLETE; complete=true | Không thêm | [Model](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/sql-module-11/target/f03-15.json) |
| C-F03-16 | Backend unavailable | Last known; Không suy0/FAILED | UNVERIFIED; complete=false | Không thêm | [Model](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/sql-module-11/target/f03-16.json) |
| C-F03-17 | Access revoked | Không trả cho actor bị thu hồi; 0unauthorizedeffect | RESTRICTED; complete=false | DF_PERMISSION_DENIED | [Model](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/sql-module-11/target/f03-17.json) |
| C-F03-18 | Raw retention expired | Receipt có thể còn; 0rebuild giả | SOURCE_SNAPSHOT_COMPLETE; complete=false | MISSING_CONTENT | [Model](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/sql-module-11/target/f03-18.json) |

SQL bổ sung có thật cho PARTIAL→COMPLETE21, same-key/concurrent replay, missing source/newer prepared, generation đảo thứ tự, mapping/rule drift, current revoke, MISSING_CONTENT metadata. Case last-known COMPLETE + transport UNKNOWN vẫn có thể business complete khi current proof đủ; unavailable/revoke không được nâng eligibility. Không có18 ca NiFi/HTTP/UI runtime và không cập nhật DB run FAILED từ client error.

## 8. Test accounting, lỗi và lần chốt

| Nhóm cuối | XML/executed | PASS | FAIL | ERROR | SKIP | NOT_RUN tách riêng |
|---|---:|---:|---:|---:|---:|---|
| Backend core11 |400|399|0|0|1|1extra lease-holder JVM không chọn chạy |
|9original IT04 |9|9|0|0|0|0 |
|21extra IT03 |21|21|0|0|0|0 |
|Migration validate04 |1|1|0|0|0|Không FRESH lại |
|Native boundary lịch sử |27|27|0|0|0|Không nativeDB/current native runtime; không cộng vào test mới |

400core gồm333case kế thừa đã chạy lại và67case G4/FIX03 mới (36target guards,26projection/canonical/F03,1unavailable,3read guards,1transaction). Symlink SKIP là symlinkRawNeverDeletesTarget, không đổi quyền Windows;1lease-holder extra JVM NOT_RUN độc lập, không cộng vào XML. Không cộng397/core07,9/15SQL cũ, các retry/validate/bootstrap thành test mới. Final SQL mới gồm30case khác nhau; validation là1case kỹ thuật riêng.

| Lỗi | Nguyên nhân | Sửa trong phạm vi | Evidence / actual |
|---|---|---|---|
| ERR-G4-01 | CREATED network metadata rỗng; self-subnet/template harness | Tách prestart NetworkMode/independent network owner và poststart exact NetworkID; exclude only own subnet | runtime-state-attempt*.json; không tạo MySQL thứ hai |
| ERR-G4-02 | Bootstrap01 Java Docker template quote sai trước JDBC | Pipe-delimited/backtick Go-template; bootstrap02 FRESH3/validate/no-op0 | bootstrap-01.log, bootstrap-02.log; không FRESH lại |
| ERR-G4-03 | Direct service revoke test chờ403, source đúng hidden404 | Sửa test thành strict404+DF_PERMISSION_DENIED+permits=false+full vector; P01 F02/S13 cho phép hidden404 | sql-nine-01:8PASS1FAIL → nine02/03/04:9PASS; không đổi production deny |
| ERR-G4-04 | Authority catch-all biến DB/provider failure thành false | permits chỉ false cho403/404, propagate unavailable; filter503 regression | authority-red-01.log 1FAIL → final core PASS |
| ERR-G4-05 | Inner link REQUIRES_NEW mở2connection/self-lock khi CHUNK đang giữ ROOT | REQUIRED, cùng datasource identity, outer atomic transaction | link-transaction-red-02.log 1FAIL → final core + rollback/concurrent SQL PASS |
| ERR-G4-06 | Status conflict so cả historical generations | Dùng current facts + WorkConflictProjection same semantics/VN window; giữ lịch sử | hardening-red-sql:expected0 actual2 → final extra PASS |
| ERR-G4-07 | Read current results/occurrences không lọc child REVOKED | JOIN current child ACTIVE trên cả2projection queries | hardening-red-sql:expected6 actual12 → final extra PASS |
| ERR-G4-08 | Journal chưa bind project được thừa kế project TASK | Chỉ exact child.project_ref; positive fixture bind tường minh trước PREPARE | hardening-red-sql:expected6 actual12 → final extra PASS |
| ERR-G4-09 | Tên evidence projection cố định trùng output trước | CREATE_NEW với scope UUID; không overwrite/xóa file cũ | extra02:17PASS/1ERROR FileAlreadyExists → extra03:21PASS |
| ERR-G4-10 | Compile variable scope shadow và compound var/test overload | Sửa source/test Java, giữ logs, không chạy SQL trên build lỗi | offline-final-04/09 và red-link compile logs; final11 verify exit0 |
| ERR-G4-11 | CLI reportsDirectory không đổi thư mục trên plugin cài hiện tại | Archive XML theo selector/class, parse XML DOM, đối chiếu suite totals; mỗi attempt dir riêng | archive-junit.ps1; không đổi POM/XML/assertions; không cộng cumulative XML |

Giữ sql-nine-01=8PASS1FAIL; hardening-red-sql=3FAIL thật; extra02=17PASS1ERROR; bootstrap01=1ERROR trước JDBC; compilefail không gọi testFAIL. Các lượt xanh trước chỉ là lịch sử theo snapshot tương ứng. Build chốt11 có150app classes/resources byte-identical bản corrected10; thay đổi11 chỉ test/harness output và3SQLcases. Không bỏ assertion, không sửa expectation O20, không skip lỗi để xanh.

## 9. Runtime isolation, RAM, TLS và bảo toàn

Chỉ một MySQL mới của nhiệm vụ, full ID d265d575acb1d44d7600233272cc96c326aa3a0e2377c6d4918289147cac04d4, UUID4695a271-0379-11f2-af36-6a8320f5dcdd; loopback13328 qua relay full-ID, không Docker port publish. Internal network và named volume riêng; MySQL cap1GiB/CPU1/no-extra-swap; một bounded JVM tuần tự. Server8.4.10, OCI index/platform digest được kiểm độc lập, xem [preflight](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/docker-preflight.json). Normal production allowlist vẫn13308/13318, DB mặc định off; test factory không nằm production JAR. Mỗi JDBC socket phải opt-in+proof+live metadata+UUID/schema/account/port+TLS; ca âm trước connect dùng spy/mocks, không truy cập cổng cũ.

TLS thật có cipher, require_secure_transport=ON. JDBC sslMode=REQUIRED: có mã hóa nhưng **không CA/hostname verification**. Observer SQL-side fingerprint trong container dùng VERIFY_CA; không đánh đồng hai mức. Không gọi mock handshake là TLS runtime. Migration first apply3/validate/no-op0; mọi resume cùng UUID dùng VALIDATED/validate/no-op, giữ V1–V3/history/fixtures. Setup/migrator, app, observer tách account; observer SELECT-only. Không có SQL tới retained schema ngoài instance phiên.

Total Windows RAM 16849293312byte. requiredBeforeStart=5785777767byte; reserve20%=3369858663byte. Final cycle sampled monitor minimum=5873401856byte (5.470032GiB), 44monitor samples; tổng ngân sách chờ đã dùng 145.848s/900s. Three fresh QPC≥10s +fourth +prestart/pre-JVM trong runtime-state; không hạ guard fullstack8201696871. Min runtime chỉ so reserve, khác threshold khởi động; không tuyên bố continuous minimum hoặc peak whole-JVM RSS. Không OOM/swap/restart được quan sát trong cgroup samples.

Final own container stopped exit0/OOMfalse/restart0; relay13328 đóng; giữ network/volume/schema và279source connections=93fixture scopes. Old own scopes trước final được fingerprint11bảng: before/after SHA trùng, 2992rows. Protected82container metadata và8080 thụ động đối chiếu riêng; không suy dữ liệu database/volume cũ từ metadata. Nội dung retained/AI DB không đọc. Docker/WSL không restart; không pull/build image; không NiFi/backend HTTP/nativeDB; không AI worktree/Env/log/credential/HTTP8080; không cleanup old resources. Chỉ SIGTERM own full-ID, không forcekill/prune/drop/truncate.

Audit limitations: một số mysql-startup.log và watchdog-result tên cố định ở các lượt đầu có thể đã bị thay bởi lượt sau trước khi runner đổi sang tên PID; không khôi phục/bịa log đầu. Runtime-state snapshots/XML/observer từng scope và các log PID về sau vẫn giữ. CLI reportsDirectory không có hiệu lực đã được thay bằng selector-based XML archive. Private synthetic credentials chỉ mã hóa cho resume riêng nhiệm vụ, không nằm public manifest/report. Những giới hạn này được giữ cùng lịch sử, không dùng metadata thay content proof.

## 10. Handoff kỹ thuật cho DF-G5-T001 — chưa triển khai G5

Consumer tương lai dùng G4CoverageReadService.read(VerifiedRequest). Đây là internal G4 input projection; WORK_PREVIEW chỉ reuse operation tag cho authorization, chưa có PREVIEW endpoint, decision proposal, CAS/CONFIRM, snapshot hoặc S1. Production gateway current-grant provider phải có trước khi nối consumer; không thay bằng r→true từ test.

| Input/output | Contract thực và việc consumer phải giữ |
|---|---|
| Input request |target.operation WORK_PREVIEW; GatewayScope subjectId/caseId/termId/schoolId/enterpriseId/requestedWeek Monday/observedAt; authenticated client/key do existing service layer xác minh |
| Current authority |Trước SQL, trong TX và cuối read; ROOT active exact5scope/week; current ACTIVE children. Không cache quyền. Provider lỗi503, denied hidden404 |
| Version vector |candidateVersion/mappingVersion/linkVersion/coverageVersion/ruleVersion của ROOT; G5 sau này phải recheck vector/current authority, không coi read projection là confirmation |
| Evidence/work |results immutable current signature/latest COMPLETE; raw locator metadata/occurrences/errors sanitized; works+links IDs vàversions; primaryUNMATCHED khác derived link membership |
| Conflict |conflict_codes/groupKey/resolution_state và source normalized status giữ; no winning status; current window/semantics; history không overwrite |
| Coverage |required JOURNAL/TASK; latestReceivedGeneration khác activeGeneration; newer PREPARED/PARTIAL và drift chặn; retired child không xuất current results |
| Timestamps |lastReceivedAt PREPARE committed_at; lastSuccessfulProcessingAt terminal batch; lastFeedbackSynchronizationAt successful report_sync, hiệnnull; không fill now |
| Counters |occurrences/sourceVersions/links/linkedWorks/duplicates/invalid khác nhau; tránh cộng duplicate occurrence thành evidence mới |
| Eligibility |sourcesComplete là điều kiện nguồn; G5 vẫn phải xét exact links, unresolved conflicts, selected-valid evidence, empty acknowledgment/otherwork và fresh authority. Không đồng nhất với REPORT_READY |
| Stale/replay |Receipt replay nguyên bản, không advance generation/link/audit. New rule/mapping epoch cần reprocess và vector mới; old snapshots/receipts không backfill |
| Fixtures/evidence |Original observers07; extras08; named scope vàprojection trong final-facts. Catalog6/projectABC/grant synthetic là tiền điều kiện kiểm thử, chưa là quyền/luồng production |

Safe rerun: không chạy mù runtime-final11.mjs vì attempt paths đã tồn tại và count279đã thay initial189. Giữ full ID/UUID/volume; kiểm current metadata/reservations/RAM, own credential resume hợp lệ, VALIDATED only; snapshot+attempt+scope mới, expected count từ fixture plan; observer read-only, no FRESH/clean/repair. Checkpoint ghi bước còn lại; không tự mở phaseG5.

## 11. Blocker còn thật và điểm dừng

1. O20: không có approved production issuer/attestation chứng minh wrong-owner ngoài scoped alias lookup. Cần exact source/alias/connection/case/subject binding, evidence/version, UTC validity/revoke/error/privacy. Absence vẫn UNKNOWN/INVALID; không global lookup/name/email/sentinel/FK bypass.
2. Native period/current authority:27 source/mock/contract lịch sử còn hợp lệ nhưng chưa native DB integration; quyền nhiệm vụ chỉ một DataFlow MySQL, cấm mượn retained/native DB. Không xóa gap bằng cách đổi nhãn.
3. Catalog/explicit project: existing work_item đúng scope/week mới auto-link. Chưa có production path/provenance tạo canonical catalog và phê chuẩn Journal project binding. SQL chứng minh6/12 có tiền điều kiện, không chứng minh ingest raw tự sinh6works. Cần xác lập ownership/provisioning theo BR012, không tự tạo chính sách.

Các phần độc lập G4 đã code/build/test/SQL/QA trong quyền. Không còn lỗi test chốt để xin prompt FIX kỹ thuật mới. Chưa đủ căn cứ chốt6task PASS hoặc mở dependency vào G5. **G5_T001_DEPENDENCY=NOT_MET; READY_FOR_G5=NO; G5 NOT_STARTED.**

Giữ G3A PASS lịch sử; G3/G3B.2B-FIX02A/Retry01 PARTIAL; persistence FAIL; Snapshot B đã chụp (USER_CONTEXT), C NOT_RUN;9diff/16UNKNOWN; POL01–05 chưa duyệt; T005–T008/Gate0 PARTIAL; fullA–E NOT_RUN; FIX02B NOT_STARTED. Không sửa G3 flow/claim/lease/pin/checkpoint. Không commit/push/merge/deploy, không G5/UI/NiFi hoặc phase sau.

## 12. Kiểm tra cuối và artifact review

650 baseline pins:639 nguyên trạng,11 thay đổi được phép gồm3source+6test/support+2report append;14source/test files mới trong backend và2report G4 mới. Không missing inherited Git entry, branch/HEAD khớp;2diff checks exit0. Không có thay đổi ngoài whitelist được phát hiện; prefix2report G4A trùng hash trước nhiệm vụ. [Source diff so FIX02](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/source-diff.patch), [public manifest](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/output-manifest.json), [secret scan](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/secret-scan.json), [helper PID readback](../../../runtime/target/g4a-fix03-20261229T110443539Z-68d5ccd4/helper-cleanup.json). Manifest loại private resume material và cache. Source diff là Git --no-index/read-only, exit1 chỉ khác nội dung; không stage/index mutation.


## G4-FINAL — Chốt thực thi và blocker native · 2026-12-29 23:17:30 +07

**G4_STATUS = PARTIAL; G5_T001_DEPENDENCY = NOT_MET; READY_FOR_G5 = NO.** Phần DataFlow đã có bằng chứng mới, native migration thất bại ở V21 và không được repair/reset hoặc tạo replacement trong quyền hiện tại. Không tự triển khai G5. Kết quả này cập nhật readiness hiện hành; giữ toàn bộ phần lịch sử phía trên.

### Phạm vi, quyết định và nguồn

Một Codex, worktree \utbridora-dataflow, branch feature/utb-dataflow, HEAD e5b2cc25ab62a050882fee15291412c9a5ab6f0f. Baseline nguồn và4 prefix báo cáo lưu tại [baseline](../../../runtime/target/g4-final-20261229T131329887Z-4826d9e8/baseline.json); [facts chốt](../../../runtime/target/g4-final-20261229T131329887Z-4826d9e8/final-facts.json). Chỉ thị chủ dự án G4-FINAL ngày29/12 là nguồn USER_CONFIRMED cho G4-DEC-004/005/006, không thay DF-DEC cùng số hoặc G4-DEC-001–003. Ed25519 packages, persistent high-water, internal native publisher và CLI provisioning là lựa chọn triển khai trong quyền đã cấp, không phải phê duyệt thêm product scope.

| Quyết định | Mã ứng dụng và trạng thái actual |
|---|---|
| G4-DEC-004 | SignedAuthorityDocuments/SignedSourceOwnership; trust anchors theo purpose/issuer/ROOT, exact connection/alias/source/project/subject/scope, version/time/revoke; ProtectedAuthorityHighWater chống rollback/equivocation qua restart. SourceIdentityService vẫn đòi mapping ACTIVE để MATCH; proof foreign hợp lệ mới WRONG, thiếu proof UNKNOWN, contradiction/outage503. SQL mới đã đạt với issuer tổng hợp độc lập, không phải directory vận hành ngoài được cấp quyền. |
| G4-DEC-005 | DataflowScopeAdapter.resolveProof tái sử dụng native policy/repositories; DataflowG4NativeBoundary và PublisherConfiguration có guard trước/sau port, grant ngắn hạn, không giữ native TX xuyên I/O. G4AuthorityConfiguration cung cấp production CurrentServiceGrants/G4CoverageReadService; phía DF kiểm registry/ROOT/child/current signed proof. Native context thật đã viết/compile nhưng chưa chạy guard SQL vì migrationV21; không gán lambda/mock thành proof native. |
| G4-DEC-006 | CatalogProvisioningCli/Command/Service, CatalogProvisionerDataSource và ProtectedOperatorDirectory; default dry-run, operator credential qua stdin, independent signed catalog/project, ROOT CAS/locks, least privilege, immutable archive/audit, reauthorization trước commit và persistent policy high-water. SQL cấp6works thực tế, không seed work cho ca nghiệm thu mới. |

Không tìm được contract native hiện hành đủ workRef/project/ROOT/tuần và quyền qua boundary mà không thêm API hoặc nối chéo DB; đã dùng nhánh provisioning được006 duyệt. Chi tiết ownership/source ID/scope/version/quyền, mẫu payload tổng hợp và vận hành tại [hướng dẫn](G4_AUTHORITY_AND_PROVISIONING_GUIDE.md). Mẫu chưa ký không được dùng làm authority. Trust anchors/key operational vẫn phải được cấp riêng ngoài JAR.

### Task và acceptance

| Task | AC / dependency | Expected vs actual trong bản chốt | Full status |
|---|---|---|---|
| DF-G4-T001 | TC048/049; dependency G3-T004 | Required/native/status/date/Unicode; A.workDate, B.updatedAt và cửa sổ Việt Nam được kiểm unit/SQL; native period SQL chưa chạy do V21. | PARTIAL |
| DF-G4-T002 | TC039/050/051; dependency T001 | SignedSourceOwnership và ACTIVE mapping thật; O19 UNKNOWN, O20 WRONG khi có proof; outage/issuer/signature/scope/revoke/contradiction kiểm SQL. Native session/current actor chưa kiểm được. | PARTIAL |
| DF-G4-T003 | TC018/026/049; dependency T002 | Canonical/variant, occurrence locator riêng, mapping/rule epoch, receipt-first/14ngày, concurrent replay đã đạt SQL. AC DataFlow đạt; chưa đóng prerequisite T002. | PARTIAL |
| DF-G4-T004 | TC052–055 phần G4; dependency T003 | Operator command thật cấp6work/binding; ba đối chứng,12link, W42/W47, rollback/concurrent/replay và catalog version mới đạt SQL; full gate còn chuỗi prerequisite. | PARTIAL |
| DF-G4-T005 | TC049/058/025/029/031/067/046/052/056/068, F03; dependency T004 | Current read/coverage/timestamps/readonly và G4 production grants đạt phía DataFlow; Native→grant→DF→native recheck đồng thời NOT_RUN. | PARTIAL |
| DF-G4-T006 | P09 full regression; dependency T005 | 463 backend,30original SQL,26new SQL,38native unit/contract đạt; mandatory native27 và dual6 chưa chạy. | PARTIAL |

AC DataFlow của T003/T004 có bằng chứng SQL đạt, nhưng không nâng full task qua chuỗi prerequisite chưa đóng. Cạnh trực tiếp G5-T001 chỉ từ G4-T005; T006 là QA bắt buộc để chốt G4, không tự thêm cạnh dependency. Không chuyển thiếu native authority/period sang G5/G9.

### Kết quả chạy — không cộng retry

| Nhóm chọn làm kết quả | Actual | Tầng và giới hạn |
|---|---|---|
| Backend source chốt df-12 |463/463PASS,0FAIL/ERROR/SKIP; verify/repackage exit0 | [XML ledger](../../../runtime/target/g4-final-20261229T131329887Z-4826d9e8/final-df-source-02-junit/summary.json); symlink và lease-holder JVM phụ đều actualPASS, không sửa Windows policy. Test runtime SQL dùng Maven classes, chưa chạy JAR/HTTPS/UI. |
| Original DataflowG4AMySqlIT |9/9PASS | [9 XML](../../../runtime/target/g4-final-20261229T131329887Z-4826d9e8/df-final01-legacy-nine-junit/summary.json) |
| Original G4CompletionMySqlIT |21/21PASS | [21 XML](../../../runtime/target/g4-final-20261229T131329887Z-4826d9e8/df-final01-legacy-twentyone-junit/summary.json) |
| G4FinalDecisionMySqlIT |21/21PASS | [ownership/catalog XML](../../../runtime/target/g4-final-20261229T131329887Z-4826d9e8/df-newfinal01-new-decisions-junit/summary.json); issuer/signature/scope/expiry/alias-project/contradiction, RETIRED mapping, operator/current revoke, rollback/CAS/concurrency/version/replay. |
| G4FinalGatewayMySqlIT |5/5PASS | [Gateway XML](../../../runtime/target/g4-final-20261229T131329887Z-4826d9e8/df-newfinal01-new-gateway-junit/summary.json); actual configured DF provider/filter/read + MySQL; **mock servlet**, synthetic issuer, không native session integration. |
| Native unit/contract source chốt |38/38PASS | [native XML](../../../runtime/target/g4-final-20261229T131329887Z-4826d9e8/native-final-compile-03-junit/summary.json): DataflowScopeAdapterTest19 + ScopedLedgerReadAdapterTest19. Có doubles, không là native runtime authority. Không cộng27 lịch sử. |
| Native migration |FAIL ở V21;20success/1failed | [migration log](../../../runtime/target/g4-final-20261229T131329887Z-4826d9e8/native-sql04-migration.log); không đủ74, không repair/baseline/clean. |
| Native guard / publisher SQL |22 +5 defined;0executed | NOT_RUN_BLOCKED_NATIVE_V21 |
| Hai context đồng thời |6defined;0executed | NOT_RUN_BLOCKED_NATIVE_V21; không ghép hai bên riêng thành E2E |

[30 method-source proof](../../../runtime/target/g4-final-20261229T131329887Z-4826d9e8/legacy-30-method-source-proof.json) xác nhận30 thân hàm/assertion gốc không đổi. 30SQL chạy trên df-10; [177 production class/resource equality](../../../runtime/target/g4-final-20261229T131329887Z-4826d9e8/production-class-equality-df10-df12.json) chứng minh đúng byte production của df-12; các thay đổi sau đó chỉ test/diagnostic/public anchor metadata. Tất cả26SQL mới chạy df-12. Observer df_g4a_observer độc lập, SELECT sau commit, vector11bảng và identity/TLS mới; nhãn capture SELECT_ONLY_FRESH_FIX02 là nhãn helper kế thừa, không phải dùng instance FIX02 hoặc FRESH lần nữa.

### Golden mới và các đối chứng

[Golden mới nhất](../../../runtime/target/g4-final-20261229T131329887Z-4826d9e8/g4-final-golden-501d6034-5746-4115-b2c4-93e4d6570022.json) và [public trust anchors](../../../runtime/target/g4-final-20261229T131329887Z-4826d9e8/authority-501d6034-5746-4115-b2c4-93e4d6570022/trust-anchors-public.json). Cùng bytes S10, scope/generation mới; source manager tổng hợp độc lập raw, catalog manager/operator riêng, actual application provider và command. A11→6mới/2trùng/3lỗi; B9→6/2/1. Tổng20occurrence,12/4/4,16result,4receipt đúng2PREPARE+2CHUNK,6work/12link; W42 hai STATUS_CONFLICT flag/một group; W47 còn hai link;0selected và0snapshot. O19 UNKNOWN, O20 có proof WRONG_SUBJECT với một SCOPE_VALIDATION_FAILED đã lọc; không công bố ID chủ khác trong lỗi/projection/audit. Thiếu foreign attestation vẫn UNKNOWN trong ca riêng, không reclassify receipt cũ.

Không catalog→0work/0link. Catalog có nhưng Journal chưa bind hoặc project khác→6TASK link, không mượn project TASK. Dry-run0DBdelta; fault audit rollback work/binding/ROOT/history; concurrent apply một effect set; same catalog replay0delta; new authorized catalog giữ nguyên historical primary/link/conflict. selected_status OPEN chỉ là giá trị kỹ thuật schema khi selected=false/decision_version0/resolutionNONE, không phải quyết định sinh viên.

### Read contract bàn giao cho G5 — chưa bật G5

G4CoverageReadService.read(VerifiedRequest) là read model nội bộ, WORK_PREVIEW chỉ tag quyền, không endpoint PREVIEW. Projection gồm ROOT/context; vector candidate/mapping/link/coverage/rule; source coverage; immutable processing results; current works/links/occurrences với locator; counters/warnings; ba Instant độc lập lastReceivedAt, lastSuccessfulProcessingAt, lastFeedbackSynchronizationAt. Feedback có thểNULL; không dùng transport outcome để tự đặt DB FAILED. MISSING/PARTIAL/EMPTY/generation không lùi và18F03 model được chạy trong backend/SQL theo lớp đã ghi, không là18NiFi/UI runtime.

SQL read0write và current ROOT/child/grant guards đã kiểm phía DF; denied404 ở read service, credential/route/filter có401/403 riêng; provider503 không trả projection. Native session→current scope→grant→DF→native postcheck vẫn thiếu proof runtime. Không giao G5 sử dụng đường này như đã nghiệm thu. File/API/DTO boundary cụ thể xem guide, G4CoverageReadService, G4GatewayCurrentGrants, DataflowScopeAdapter và DataflowG4NativeBoundary; không browser-subject self declaration, không cookie sang NiFi, không cross-DB app code.

### Lỗi, nguyên nhân và giới hạn còn lại

| Lỗi | Actual / xử lý | Kết luận |
|---|---|---|
| Scope Java shadow / Map.of quá10entry / JdbcSession không public | Sửa compile, giữ log các snapshot đỏ | Final backend463 +native38 compile/unit xanh |
| Grant-provider exception từng trả403 | Regression đỏ1case; ServiceRequestFilter trả503 sanitized; không gọi handler | Final security/core/Gateway xanh |
| Docker index/platform, CREATED NetworkID, mount order | Phân biệt hai pin đã duyệt, kiểm independent network trước start/attachment khi running, canonical sort mounts | Không đổi image allowlist hoặc metadata tài nguyên cũ; runtime sau sửa đạt |
| Cached sampler DLL bị Windows ApplicationControl chặn | Khôi phục nguyên sampler GlobalMemoryStatusEx/QPC đã kiểm, không sửa policy | Lượt native đó dừng trước allocation; lỗi không tính SQLPASS |
| Một guarded connection failure ở fixture | df-final01 mới17PASS/1ERROR trước ca concurrency; loại/cause cũ bị sanitize | Thêm stage/SQLState/vendor/safe reason và relay diagnostics. Final21PASS không tái hiện; không khẳng định đã biết nguyên nhân gốc hay nới timeout10s |
| Native checksum resource / pending validation | Bổ sung đúng legacy/shape/schema resources; kiểm0tables/0applied/74pending trước migrate, postvalidate/noop vẫn bắt buộc | Không sửa migration hoặc FRESH lần2 |
| Native bootstrap collation | Schema_bin, native source columns_ai_ci, V21 FK3780 | **OPEN BLOCKER**; code tạo mới đã sửa nhưng schema thất bại giữ nguyên |

[Quyết định khôi phục native cần cấp quyền riêng](G4_FINAL_NATIVE_BLOCKER_AND_RECOVERY_DECISION.md) ghi actual owner/UUID/history, R1 khuyến nghị giữ instance lỗi và cấp thêm đúng một replacement độc lập. Chưa được duyệt, chưa thực thi. Không sửa FK/history/role/policy để lấyPASS.

### Tài nguyên, dữ liệu và an toàn

Chỉ hai MySQL mới của G4-FINAL: DF13328 và native13329, độc lập project/owner/internal network/volume/account; index/platform đúng pin8.4, server8.4.10. Không publish host, byte relay exclusivefullID, cap1GiB/CPU1/no-extra-swap. MySQL/JVM chạy tuần tự; chưa chạy đồng thời haiDB. TLS cipher được kiểm mỗi JDBC connection; CA/hostname NOT_VERIFIED.

Windows total16.849.293.312byte; reserve3.369.858.663byte. Start budget DF5.785.777.767, native6.322.648.679, dual7.396.390.503byte;3sample cách≥10giây+fourth+fresh. Tổng chờ thêm RAM 200136ms/900.000ms, không reset. Minimum Available trong runtime 5144915968byte≈4.792GiB, cao hơn reserve; ngưỡng start không dùng để so với RAM đã cấp cho workload đang chạy. Peak cgroup đọc được DF609128448byte/native606703616byte; sampled OOM/swap/restart0; maximum monitor gap10564ms, không coi sampling là continuous trace. Raw metrics/helper RSS/provenance của test có trong runtime ledgers, không suy máy đủ RAM fullstackG3; guard8.201.696.871byte giữ nguyên.

[Cleanup/ownership cuối](../../../runtime/target/g4-final-20261229T131329887Z-4826d9e8/owned-state-final.json): cả hai exited0/OOMfalse/restart0, network0endpoint, không listener13328/13329,8080 thụ động trước/sau không đổi. Volume/schema/history/fixtures lỗi đều giữ. DF final có341source_connection,2254source_record,947processing_result,304receipt; đây là tổng nhiều scope/test gồm fixture đỏ, không phải một Golden.0snapshot/0report_sync. [Fingerprint trước/sau](../../../runtime/target/g4-final-20261229T131329887Z-4826d9e8/df-newfinal01-runtime.json) giữ toàn bộ row cũ đã đối chiếu; không xóa partial fixture của lượt connection lỗi. [53 signer tổng hợp niêm phong](../../../runtime/target/g4-final-20261229T131329887Z-4826d9e8/sealed-signers-public.json): DPAPI CurrentUser đã roundtrip, plaintext mới thu hồi; không đọc bí mật cũ. Backup phục vụ resume nằm trong vùng ignored, không đưa vào tài liệu/JAR.

Giữ ARCH-B2/AUTH-D,11bảng/10operation P0; production port guard unchanged. Không applicationcrossDB, native integrationtable, shared-policy/writer/ledger/role/publicAPI mới. Không AI worktree/source/env/log/volume/DB, không HTTP/TCP8080, không Docker/WSL restart/prune, không Git mutation/commit/push/merge/deploy. Chỉ metadata inventory cũ được đối chiếu; không kết luận byte dữ liệu bên trong AI khi không truy cập. Báo cáo G4A giữ nguyên; hai báo cáo G4 chỉ append. Danh mục thay đổi/hash và kiểm UTF8/link/secret ở source-qa-final.json sau khi đóng báo cáo.

G3A PASS theo build lịch sử; G3/G3B.2B-FIX02A PARTIAL, Retry01 PARTIAL, persistenceFAIL, SnapshotB đã chụp/CNOT_RUN,9diff/16UNKNOWN giữ nguyên. Gate0PARTIAL, fullA–ENOT_RUN, FIX02BNOT_STARTED, G2C-PRE01 trướcG6. **READY_FOR_G5 = NO** vì native authority/period và dual integration còn thiếu, không vì chưa phê duyệt lại004–006.


## R1 — Kết quả thực thi và checkpoint cuối

Cập nhật 2026-12-30 00:16:37 (+07). **G4_STATUS = PARTIAL; G5_T001_DEPENDENCY = NOT_MET; READY_FOR_G5 = NO. G5 = NOT_STARTED.** Phê duyệt R1 đã được thực hiện; không còn chờ quyền tạo replacement. Lỗi bootstrap V21 đã được giải quyết trên đúng một replacement; sáu ca dual integration chưa chạy vì resource guard. Các mục trước là lịch sử, không ghi lại lượt đỏ thành PASS.

### Phạm vi thay đổi và kiểm tra trước migration

Replacement: container `d214d11d6498161e28fe45b2fedb07a50df799459445030b87555a3f7d329690`, server UUID `d53c7113-03a5-11f2-b74a-de2bb0960bfc`, schema `utbridora_df_demo`, relay loopback 13329. Owner/project/network nội bộ/volume/credential riêng; MySQL 8.4.10 đúng image index/platform pin, RAM cap 1 GiB, CPU 1, không cấp thêm swap. [Resource proof](../../../runtime/target/g4-final-r1-20261229T163038694Z-b4ab1e17/native-resource.json) ràng buộc đầy đủ danh tính.

Bootstrap phân biệt native `utf8mb4_0900_ai_ci` với DataFlow `utf8mb4_0900_bin`. Đã kiểm server/schema native trước DDL; sau migration kiểm 11 column của users/terms/organizations/placements/internship_cases, gồm các cặp FK liên quan V21: cùng utf8mb4/AI, varchar(36). [Collation thực tế](../../../runtime/target/g4-final-r1-20261229T163038694Z-b4ab1e17/native-collation-verified.json). Đã đối chiếu 86 tài nguyên nguồn/checksum/convergence, gồm 71 SQL và 3 Java migration: [Migration source pins](../../../runtime/target/g4-final-r1-20261229T163038694Z-b4ab1e17/migration-source-preflight.json). FRESH đúng một lần trên schema replacement mới rỗng đã qua ownership guard. Không sửa migration, FK hoặc lịch sử failed cũ.

Giới hạn collation: chưa có readback riêng cấp **table mặc định** sau migration. Lượt SELECT bổ sung `r1-native-metadata-final` bị chặn RAM trước start, không có test/SQL nào trong lượt này; [Metadata audit bị chặn](../../../runtime/target/g4-final-r1-20261229T163038694Z-b4ab1e17/r1-native-metadata-final-runtime.json). Không suy table default từ column hoặc source DDL. Server/schema và 11 column nói trên đã được kiểm bằng SQL thật; inventory table cần bổ sung khi đủ tài nguyên.

### Kết quả kiểm thử theo tầng

| Nhóm | Kết quả thực tế | Evidence |
|---|---|---|
| Backend trên source cuối R1 | 469/469 PASS, 0 FAIL/ERROR/SKIP; verify/repackage exit 0. Bao gồm sáu ca mới kiểm parent resource binding. | [JUnit 469](../../../runtime/target/g4-final-r1-20261229T163038694Z-b4ab1e17/r1-core-final-junit/summary.json) |
| Production backend | 177 class/resource byte-identical với parent df-12; R1 không đổi production code. | [Byte comparison](../../../runtime/target/g4-final-r1-20261229T163038694Z-b4ab1e17/production-class-equality.json) |
| SQL kế thừa đúng pin | 30 historical MySQL IT + 26 SQL mới PASS từ G4-FINAL; giữ kết quả, không cộng retry thành test mới. | [Facts và nguồn kế thừa](../../../runtime/target/g4-final-r1-20261229T163038694Z-b4ab1e17/r1-facts.json) |
| Native unit/contract | 38/38 PASS; không thay cho native SQL. | [JUnit 38](../../../runtime/target/g4-final-r1-20261229T163038694Z-b4ab1e17/r1-native-compile-01-junit/summary.json) |
| Native migration | 74 thành công, 0 failed; Flyway validate PASS; migrate lần hai thực thi 0 migration. Một ca JUnit kiểm toàn bộ lineage. | [JUnit migration](../../../runtime/target/g4-final-r1-20261229T163038694Z-b4ab1e17/r1-native03-migration-junit/summary.json); [History](../../../runtime/target/g4-final-r1-20261229T163038694Z-b4ab1e17/native-migration-history.json) |
| Native guard SQL | 22/22 PASS trên replacement thật. | [JUnit 22](../../../runtime/target/g4-final-r1-20261229T163038694Z-b4ab1e17/r1-native03-guards-junit/summary.json) |
| Native publisher SQL | 5/5 PASS trên replacement thật. | [JUnit 5](../../../runtime/target/g4-final-r1-20261229T163038694Z-b4ab1e17/r1-native03-publisher-junit/summary.json) |
| Kiểm tra chữ ký độc lập | 5/5 native-issued grants được kiểm bằng public key; không ghi private key vào báo cáo. | [Signature audit](../../../runtime/target/g4-final-r1-20261229T163038694Z-b4ab1e17/native-published-grants-audit.json) |
| Dual-context integration | **0/6 thực thi; NOT_RUN_BLOCKED_INSUFFICIENT_RAM**. Hai DB chưa được start cùng nhau. | [Dual runtime](../../../runtime/target/g4-final-r1-20261229T163038694Z-b4ab1e17/r1-dual01-runtime.json) |

Native guard dùng UserAccount/UserRepository, AuthorizationPolicy/CaseRuntime/JdbcPlacementRead, BCrypt và JDBC SessionRepository/SecurityContextRepository thực tế trong context hẹp; không chạy app jobs hoặc AI. Publisher kiểm grant, transaction boundary và các ca revoke/version/security drift/port failure. Servlet/read-port transport trong suite là in-process; không phải HTTP socket, HTTPS hoặc UI E2E. Không ghép native 27 ca và SQL phía DataFlow thành bằng chứng dual.

### Resource guard và nguyên nhân dừng

Giữ reserve Windows 20% = 3.369.858.663 byte, MySQL 1 GiB mỗi instance, native JVM budget 1.280 MiB và helper 512 MiB. Giữ ba mẫu cách nhau ít nhất 10 giây, mẫu thứ tư và fresh sample; mẫu sát start/JVM không đạt buộc lấy lại toàn chuỗi. Không giảm guard. Native screening tham chiếu 6.322.648.679 byte; dual 7.396.390.503 byte.

Ngưỡng dual **7,396,390,503 byte = 6.888425 GiB**. Mẫu screening dual cuối: **6,226,132,992 byte = 5.798538 GiB**, thiếu **1,170,257,511 byte ≈ 1.090 GiB**. Đây là mẫu tại 2026-12-30T00:03:24.5727518+07:00, không phải cam kết RAM hiện thời.

Ngân sách chờ RAM R1 dùng chung cho native và dual: 900.000 ms; thực đo pause cộng dồn **900.005 ms** (sai số timer 5 ms), không reset giữa attempt. Hết cửa sổ thì dừng dual trước start. Lượt metadata SELECT cuối không mở thêm cửa sổ, bị guard từ chối ngay. Native chạy thành công có minimum Available **5,093,777,408 byte ≈ 4.744 GiB**; đây là minimum khi workload đang hoạt động, không phải ngưỡng khởi động. Cgroup peak native 643866624 byte, swap/oom/restart đều 0 trong bằng chứng runtime. [Native runtime và cleanup](../../../runtime/target/g4-final-r1-20261229T163038694Z-b4ab1e17/r1-native03-runtime.json).

### Đối chiếu P09 và dependency

| Task | Trạng thái cuối | Căn cứ nghiệm thu / phần còn thiếu |
|---|---|---|
| DF-G4-T001 | PASS | TC048/049: required/status/date/Unicode/week, SQL kế thừa và native period/placement thực tế. |
| DF-G4-T002 | PASS | TC039/050/051: scope/alias/ownership SQL, native current session/authority/guard và publisher đã kiểm thật; bằng chứng nối cả hai DB thuộc T005 còn thiếu. |
| DF-G4-T003 | PASS | TC018/026/049: canonical occurrence, receipt/retry/dedup/version/locator qua suite SQL kế thừa; production bytes giữ nguyên. |
| DF-G4-T004 | PASS | TC052–055 trong G4: application operator catalog/project, exact links/conflict/rollback và negative SQL đã PASS; không triển khai decision/selection G5. |
| DF-G4-T005 | PARTIAL | Read-only coverage/timestamps/current-access phía DF có SQL; sáu ca native → gateway → DF dual chưa chạy. |
| DF-G4-T006 | PARTIAL | Hồi quy backend/SQL và native 27 ca đạt; mandatory dual và readback table collation bổ sung chưa có. |

Đọc P09, không sửa registry/effort/dependency. Cạnh trực tiếp của DF-G5-T001 là DF-G4-T005; T006 là QA bắt buộc. G4 còn PARTIAL và chưa chuyển phần thiếu sang G5/G9. Giữ nguyên G4-DEC-001–006, ARCH-B2/AUTH-D, checkpoint G3 và full Gate A–E chưa chạy.

### Lỗi, sửa chữa và an toàn

| Mục | Root cause / xử lý | Kết quả |
|---|---|---|
| V21 MySQL 3780 trên native cũ | Bootstrap cũ dùng schema BIN cho lineage native AI. Replacement mới dùng AI; giữ instance failed nguyên trạng. | Replacement 74 migration PASS; lỗi/history cũ không bị sửa. |
| Native attempts 01/02 | RAM thay đổi sát start/JVM dù mẫu trước đạt. Runner kiểm lại toàn chuỗi trong cùng ngân sách; không tăng timeout hay hạ threshold. | Giữ hai lượt bị chặn; attempt 03 thực thi SQL PASS. |
| Parent DF target binding | R1 cần dùng đúng resource parent đã được chủ dự án cho resume. Test factory chỉ nhận DATAFLOW với full ID/UUID/proof hash và manifest R1 tường minh. | Sáu test mới PASS; production target guard giữ nguyên. |
| Dual và metadata SELECT | Available chưa đạt guard, hết cửa sổ. | NOT_RUN; không đổi thành PASS hoặc giả lập integration. |
| Kiểm tra helper PID | Windows tái sử dụng PID node cũ thành svchost trước khi toàn run kết thúc. | Giữ báo cáo đầu; đối chiếu tên/thời điểm quan sát xác nhận PID khác, không tác động tiến trình đó. |

R1 sửa ba file test/harness trong workspace: `G4FinalTestTarget.java`, `G4FinalTestTargetTest.java`, `G4FinalNativeMigrationIT.java`; các script/snapshot/evidence riêng nằm trong run R1. Production application giữ nguyên source đã kiểm ở parent. Không thay root POM, migrations, FK, HTML, NiFi flow, Git state hay hệ thống AI.

[Owned state](../../../runtime/target/g4-final-r1-20261229T163038694Z-b4ab1e17/owned-state-r1-final.json): replacement và DataFlow parent stopped, exit 0, không OOM/restart; private network không endpoint, không listener 13328/13329. Native failed `0790f5be83a51302e95f20096e9d349a800c4c12594065101bd0632c580af214` stopped và metadata không đổi. [Protected comparison](../../../runtime/target/g4-final-r1-20261229T163038694Z-b4ab1e17/protected-metadata-final.json): 85/85 container kế thừa không đổi; đúng một replacement được thêm. So sánh metadata và SHA-256 nguồn không thay cho hash nội dung volume; không đọc SQL/credential/volume database cũ. AI 8080 chỉ quan sát listener thụ động, không HTTP/start/stop/restart.

[Process cleanup](../../../runtime/target/g4-final-r1-20261229T163038694Z-b4ab1e17/owned-processes-final.json): kiểm 137 PID đã biết, không còn helper/JVM/relay thuộc R1; không đọc command line hay dừng PID khác. Năm private signer synthetic mới được niêm phong CurrentUser DPAPI, round-trip đúng, plaintext đã dọn; fixtures và database không đổi: [Signer seal](../../../runtime/target/g4-final-r1-20261229T163038694Z-b4ab1e17/sealed-signers-public.json). Giữ volume/schema/history/fixtures/evidence để review.

Checkpoint tiếp tục: dùng đúng replacement R1 và parent DF; chỉ VALIDATED/no-op, scope/attempt mới; không FRESH, repair/reset hay thêm instance. Sau khi có đủ RAM và cửa sổ thực thi hợp lệ, cần inventory table collation rồi chạy sáu dual integration, sửa lỗi thực tế trong G4 và hồi quy liên quan. Không chạy lại 74 migrations, 22 guard hoặc 5 publisher nếu source/pin vẫn còn hợp lệ. Không tự G5. Facts chuẩn: [R1 facts](../../../runtime/target/g4-final-r1-20261229T163038694Z-b4ab1e17/r1-facts.json).


### R1 — Kiểm tra cuối sau mọi attempt

Source pin: **127 file backend + 968 file native snapshot khớp source đã kiểm thử**, root POM không đổi; 86 migration/convergence resources không drift. Xem [final source pin QA](../../../runtime/target/g4-final-r1-20261229T163038694Z-b4ab1e17/final-source-pin-qa.json). SHA-256 giữ nguyên bằng chứng kiểm thử; không chạy lại suite không bị ảnh hưởng.

Sau cả attempt SELECT bị RAM chặn, kiểm tra cuối **142 PID đã biết, 0 tiến trình thuộc R1 còn sống**; con số 137 ở mục trước là lần kiểm trước attempt cuối. 85 container kế thừa giữ nguyên metadata, replacement và DataFlow stopped/exit0, native failed stopped không đổi; không listener 13328/13329. Năm signer synthetic mới đã DPAPI-sealed. Giữ nguyên toàn bộ volume/schema/history/fixtures.

Trạng thái cuối vẫn **T001–T004 PASS; T005–T006 PARTIAL; G4 PARTIAL; G5_T001_DEPENDENCY NOT_MET; READY_FOR_G5 NO**. Phần thiếu: sáu dual integration và inventory collation mặc định cấp table. Resource guard giữ nguyên và cửa sổ chờ R1 đã hết. Không tự triển khai G5.


## G4-FINAL-R1-RESUME — Checkpoint 2026-12-30 10:11:16 (+07)

**G4_STATUS=PARTIAL; G5_T001_DEPENDENCY=MET; READY_FOR_G5=NO; STOPPED_AT=G4.** T005 có sáu ca dual thực đạt trên bản sửa cuối; QA toàn G4 chưa đạt vì sự cố bảo toàn session synthetic cũ. Không tự chuyển G5 hoặc sửa Gate/G3. Chương này thay trạng thái hiện hành ở các mục lịch sử phía trên, giữ nguyên các lượt đỏ.

### Baseline và phạm vi

HEAD thực tế `472257eff07edcb3ea4bb2091a5106396665ad78`, branch feature/utb-dataflow; khác e5b2cc2 do commit/push đã được chủ dự án yêu cầu ở phiên trước. Đầu phiên Git sạch; phiên này không stage/commit/push/config mutation. Giữ ARCH-B2/AUTH-D, G4-DEC-001–006. Chỉ resume đúng R1 native d214d11d…/UUID d53c7113… tại13329 và parent DataFlow e5f991fd…/UUID39c1cdce… tại13328; full IDs, proof hashes, owner/project/network/volume/image và source reference trong [Manifest](../../../runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/resume-authorization.json). Native lỗi V21 vẫn stopped, metadata không đổi; không truy cập dữ liệu/credential của nó.

Sửa năm file test/harness G4, không đổi production, POM gốc, schema, migration, FK, frontend, HTML, NiFi, SRS hay kế hoạch: G4FinalTestTarget, G4FinalTestTargetTest, G4FinalNativeContext, G4FinalNativeDataflowMySqlIT và G4ResumeIsolationTest. New-run opt-in buộc đúng hai fullID/UUID và original proof SHA; không mở production port guard. [Source QA](../../../runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/source-final.json). Native compile gồm969 file, backend127; 86 migration/convergence tài nguyên và production177 class/resource kế thừa không mất hiệu lực do thay domain. Không đếm tests kế thừa là test mới.

### Collation, lineage và dữ liệu

[Matrix expected/actual](../../../runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/resume-dual02-collation-review.json): **245/245 BASE TABLE**, ENGINE/collation khớp DDL; 11/11 column trọng yếu giữ varchar36/utf8mb4/AI, FK internship_cases.student_user_id → users.id đúng. Bảng framework flyway_schema_history có nguồn DDL từ Flyway; 244 bảng còn lại có reference SQL đã pin. [Charset và account TLS](../../../runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/native-table-charset-and-account-tls.json) lấy charset bằng join information_schema.COLLATIONS, không suy từ tên cột. Native server/schema/default table AI; column binary/ascii/as_cs có chỉ định riêng được giữ nguyên. DataFlow vẫn BIN. Không ALTER hay ép đồng nhất column/table.

Native74 và DF3 history được SELECT đối chiếu mọi field có trong bản gốc, checksum/version/success không đổi, không failed. Native71SQL+3Java và source checksum còn đúng pin; validate/no-op74 và3 của R1 được kế thừa. **Không chạy FRESH, migrate, repair/reset/clean/baseline hoặc sửa history trong phiên này.** TLS có cipher được factory kiểm mỗi connection, REQUIRE SSL cho accounts; CA/hostname chưa verify. Hai UUID/server/schema/account khác nhau được kiểm trước JDBC effect; observer fingerprint dùng tài khoản SELECT riêng.

### Kết quả kiểm thử mới và kế thừa

| Suite | Actual | Evidence |
|---|---|---|
| Backend offline verify/repackage |474/474 PASS, 0 fail/error/skip; gồm năm ca resume target mới |[XML474](../../../runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/resume-core01-junit/summary.json) |
| Native final unit/contract + isolation |41/41 PASS, gồm ba ca mới; compile source cuối |[XML41](../../../runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/resume-native-isolation02-junit/summary.json) |
| Native guard SQL bản cuối |22/22 PASS |[XML22](../../../runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/resume-dual04-guards-junit/summary.json) |
| Native publisher SQL bản cuối |5/5 PASS |[XML5](../../../runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/resume-dual04-publisher-junit/summary.json) |
| Dual bản cuối |6/6 PASS, 0 failure/error/skip, exit0 |[XML6](../../../runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/resume-dual04-dual-boundary-junit/summary.json) |
| Dual lượt đỏ giữ nguyên |4 PASS, 2 FAIL; không gộp retry thành tests mới |[XML đỏ](../../../runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/resume-dual03-dual-boundary-junit/summary.json) |
| Kế thừa |30 historical +26 SQL mới, original native74 migration; production/domain không đổi |R1/parent evidence ở các mục trước; không gọi là rerun mới |

| Method dual | Expected | Actual cuối |
|---|---|---|
| nativeSessionToActualGrantAndReadPreservesIndependentDataVector | Native session → signed grant → current projection; no TX over port; vector unchanged; sources/timestamps/counts | PASS |
| revokeNativeMembershipAfterReadDiscardsProjectionAndInvalidatesGrant | Post-read native revoke returns404, discards projection, revokes grant; DF vector unchanged | PASS |
| nativeVersionDriftAfterReadNeverReturnsOldProjection | Post-read version drift503/DF_G4_SCOPE_DRIFT; no stale projection or DF effect | PASS |
| localRootRevocationAfterNativeGrantHidesRead | Direct read hidden404 and transport filter403; no projection; four receipts retained | PASS |
| unavailableNativeGrantIs503AndNoProjectionOrDatabaseEffect | Missing provider503, no projection or DF effect | PASS |
| forgedGatewayScopeAndIngestTokenCannotReuseNativeGrant | Wrong subject / ingest credential403 with no projection or subject leakage | PASS |

SessionRepository/JPA/UserRepository/AuthorizationPolicy/CaseRuntime/JdbcPlacementRead/native publisher và DataFlow ServiceRequestFilter/G4CoverageReadService chạy thật với hai MySQL đồng thời. **Mock servlet và lời gọi port in-process là lớp transport thử nghiệm; không phải HTTP socket, HTTPS hoặc browser E2E.** No TX native over I/O và read-only DF vector được assertions kiểm. Child-revoke/stale-context variants kế thừa từ SQL gateway riêng, không tự gọi chúng là dual mới. [Runtime cuối](../../../runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/resume-dual04-runtime.json).

Golden observer mới:20 occurrence,12 accepted/4 duplicate/4 invalid,16 result,4 receipt,6 work,12 link,0 confirmed snapshot; [Golden summary](../../../runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/golden-observer-final.json). W42 hai flags/một group, W47 hai links và selected0 kế thừa bằng chứng SQL/domain không đổi; reader SELECT phụ đã chọn nhầm before-method rồi gặp DB đã cleanup khi sửa sang after-method, không được dùng làm proof mới cho các chi tiết đó. Không sửa golden theo actual. A.workDate/B.updatedAt, code point/Vietnam week, O19 UNKNOWN/O20 authoritative WRONG và provider503 vẫn thuộc regression hợp lệ; không PREVIEW/CONFIRM/S1.

### Các lỗi và sự cố bảo toàn phải review

1. resume-dual01: runner đọc history DF3 chỉ có version/checksum/success nhưng đòi description/type/script không được lưu. Sửa so sánh theo field gốc, giữ exact count/checksum; không sửa DB. resume-dual02: fingerprint cũ từ chối identifier có số. Sửa whitelist identifier chuẩn và mười ca kiểm tra, vẫn chặn backtick/semicolon/ký tự SQL nguy hiểm. Hai lượt chưa ghi fixture.
2. resume-dual03: helper bắt cả denial phải HTTP200 làm hai ca lỗi. Bản sửa truyền403/503 đúng error contract, assert null projection/redaction code; giữ direct hidden404 riêng trong ROOT case. Ba unit isolation/denial mới PASS, sau đó toàn6 cuối PASS. Không bỏ assertion hoặc nới policy.
3. **Bảo toàn dữ liệu lượt03 KHÔNG ĐẠT:** observer kiểm587 dòng native có trước attempt, thiếu **28 SPRING_SESSION +55 SPRING_SESSION_ATTRIBUTES**. Không thiếu digest ở bảng native khác; DataFlow giữ5531/5531 dòng trước lượt03. Constructor Spring Session JDBC4.1.1 mặc định cron0* mỗi phút; afterPropertiesSet tự tạo scheduler dọn session hết hạn toàn schema, attributes xóa theo session. Fixture review ban đầu đã bỏ sót lifecycle này. [Hồ sơ review](../../../runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/DATA_PRESERVATION_REVIEW.md) và [Bytecode dependency](../../../runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/spring-session-lifecycle-bytecode.txt).
4. Đã gọi setCleanupCron("-") **chỉ trong fixture test**; unit chứng minh không tạo taskScheduler/JDBC cleanup, không đổi login/timeout/permission production. Lượt04 fingerprint đầy đủ cả session giữ tất cả dòng tồn tại trước lượt04 ở cả hai DB. **Điều này không khôi phục83 dòng cũ, không làm lượt03 thành PASS.** Không có backup nội dung session được xác minh trước sự cố, hash không phải backup. Không tự restore/recreate fixture cũ hay tạo database khác. Cần chủ dự án review ngoại lệ lịch sử hoặc phương án restore từ bản sao hợp lệ nếu có; chưa phê duyệt phương án nào.
5. Có một lần validator kế thừa ghi lại metadata/timestamp file QA cũ đầu phiên. Đã ghi [Incident](../../../runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/incident.json); không tự tuyên bố mọi byte evidence cũ nguyên vẹn. Source/test output khác vẫn được đối chiếu độc lập trên snapshot mới; mọi output tiếp theo thuộc phiên mới.

### Tài nguyên, cleanup và giới hạn

Opt-in5% chỉ cho run này, reserve **842.464.666 byte**, native JVM1280MiB, mỗi MySQL cap1GiB/CPU1, helper ít nhất512MiB và tăng theo helperRSS+256MiB. Model mặc định20%, sai opt-in và ngưỡng5% được kiểm trước runtime; không đổi guard/script chung. Dual cơ sở4.868.996.506 byte; ba mẫu QPC cách≥10s+fourth+fresh trước từng start/JVM. Min Available toàn lượt03/04 **4731113472 byte ≈ 4.406 GiB**, pause chờRAM thêm0ms/900000ms; không hạ cap. Không OOM/swap/restart trong monitor đã ghi. Guard20% khởi động gốc chưa được nghiệm thu theo profile gốc; không nâng NFR hoặc Gate từ ngoại lệ5%. CPU/disk/VM headroom được kiểm trước chạy, memory/cgroup/helper/commit lấy mẫu; không tuyên bố quan sát liên tục hoặc benchmark toàn hệ thống.

[Final safety](../../../runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/final-safety.json):84 container ngoài hai đích không đổi metadata, 0 added/removed, passive8080 không đổi. Hai DB stopped/exit0, OOMfalse/restart0, relay13328/13329 đóng; không NiFi, G3, AI, Docker/WSL restart hoặc API ngoài. [Process proof](../../../runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/process-final.json):180 PID đối chiếu,0 owned alive; không dừng PID khác.22 signer synthetic mới niêm phong CurrentUser DPAPI, round-trip kiểm đúng, plaintext dọn; giữ schemas/volumes/history/fixtures/evidence. **Runtime cleanup hoàn tất; bảo toàn dữ liệu lịch sử không đạt vì83 dòng đã nêu.**

| Task theo P09 | Status | AC / giới hạn |
|---|---|---|
| DF-G4-T001 | PASS | TC048/049: required/date/status/week; backend474 and real native22, domain unchanged. |
| DF-G4-T002 | PASS | TC039/050/051: current native session/authority, signed scope and source ownership; native22/publisher5/dual6. |
| DF-G4-T003 | PASS | TC018/026/049: canonical/locator/replay/dedup; valid inherited SQL30+26 on unchanged production. |
| DF-G4-T004 | PASS | TC052–055 G4: operator catalog/project, exact linking/conflicts; inherited SQL and new dual Golden. No decision/selection. |
| DF-G4-T005 | PASS | Six final dual methods PASS, real two-server context and no cross-DB application connection; old SQL/F03 variants inherited separately. |
| DF-G4-T006 | PARTIAL | Technical regression final PASS, but pre-attempt native sessions not preserved. Requires owner review; no restore authorized. |

Cạnh trực tiếp G5-T001 chỉ từ T005: **MET** ở tầng functional. QA T006 và readiness toàn G4: **PARTIAL/NO** vì bảo toàn dữ liệu cần review. Không chuyển sang G5, không chuyển thiếu sót sang G9. [Facts](../../../runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/resume-facts.json) là checkpoint mới; các chỉ thị NEXT tự chuyển phase trước đây không được áp dụng.

`G4_TABLE_COLLATION=PASS; G4_DUAL=6/6 PASS,0 FAIL,0 ERROR,0 SKIP,0 NOT_RUN; G4_T001_TO_T006=PASS,PASS,PASS,PASS,PASS,PARTIAL; G4_STATUS=PARTIAL; G5_T001_DEPENDENCY=MET; READY_FOR_G5=NO; G3_ACTIONS_THIS_SESSION=0; NIFI_STARTS_THIS_SESSION=0; AI_8080_ACTIONS_AND_OBSERVED_CHANGES=0/0; CLEANUP=RUNTIME_STOPPED_EXIT0_WITH_RECORDED_DATA_PRESERVATION_INCIDENT; STOPPED_AT=G4`


## G4-FINAL-CLOSEOUT — 2026-12-30 10:33:25 (+07)

**T001–T006 PASS; G4 PASS với ngoại lệ một lần đã được chủ dự án duyệt có điều kiện và nay ACCEPTED_VERIFIED. G5_T001_DEPENDENCY=MET; READY_FOR_G5=YES.** Không xóa hoặc đổi nhãn FAIL lịch sử. Chỉ thị mới cho chuyển G5 và dừng sau G5; không G3/NiFi/G6.

| Kết luận | Nguồn và phép đối chiếu | Kết quả / giới hạn |
|---|---|---|
| CLOSE-001 — Exact native and parent DataFlow identity/proof chain | `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow/dataflow/runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/resume-authorization.json`; `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow/dataflow/runtime/target/g4-final-r1-20261229T163038694Z-b4ab1e17/native-resource.json`; `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow/dataflow/runtime/target/g4-final-20261229T131329887Z-4826d9e8/dataflow-resource.json` | PASS |
| CLOSE-002 — Recomputed multiset: exactly 28+55 old native rows missing; no other missing digests | `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow/dataflow/runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/resume-dual03-native-prior-before.json`; `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow/dataflow/runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/resume-dual03-native-prior-final.json` | PASS; Digest comparisons cannot reconstruct row content or map individual session/attribute parent IDs. Insertions are permitted separately; an old-row modification is detected as a missing digest. |
| CLOSE-003 — DataFlow old rows preserved, independently recomputed | `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow/dataflow/runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/resume-dual03-prior-fixtures-before.json`; `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow/dataflow/runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/resume-dual03-prior-fixtures-after.json` | PASS |
| CLOSE-004 — Synthetic provenance: absent initial container, unique new empty volume/schema, FRESH0tables, exclusively synthetic fixtures, stopped continuity | `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow/dataflow/runtime/target/g4-final-r1-20261229T163038694Z-b4ab1e17/native-resource.json`; `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow/dataflow/runtime/target/g4-final-r1-20261229T163038694Z-b4ab1e17/r1-native01-inventory-before.json`; `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow/dataflow/runtime/target/g4-final-r1-20261229T163038694Z-b4ab1e17/r1-native03-runtime.json`; `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow/dataflow/runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/docker-preflight.json`; `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow/dataflow/runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/native-01/src/test/java/vn/utbridora/auth/dataflow/G4FinalNativeFixture.java` | PASS; No inspected content of unrelated volumes. Exclusive synthetic environment is established by empty-schema proof, source/snapshot, unique owned mount and stopped metadata continuity, not by session-table names alone. Individual session expiry/ID links are not available from hashes. |
| CLOSE-005 — Session parent-child schema relationship exists | `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow/dataflow/runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/resume-dual02-collation.json` | PASS; Individual digest-to-parent correlation unavailable. FK schema plus immutable migration provides relationship; no fabricated per-row mapping. |
| CLOSE-006 — Cleanup lifecycle and prevention before bean initialization | `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow/dataflow/runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/spring-session-lifecycle-bytecode.txt`; `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow/dataflow/runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/native-01/src/test/java/vn/utbridora/auth/dataflow/G4FinalNativeContext.java`; `src/test/java/vn/utbridora/auth/dataflow/G4FinalNativeContext.java`; `src/test/java/vn/utbridora/auth/dataflow/G4ResumeIsolationTest.java` | PASS; No individual historical expiry timestamp is asserted. Cause is supported by default job/lifecycle, broad expiry DELETE and confinement of missing old digests to session tables. |
| CLOSE-007-NATIVE — Dual04 preserves all rows existing immediately before it | `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow/dataflow/runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/resume-dual04-native-prior-before.json`; `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow/dataflow/runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/resume-dual04-native-prior-final.json` | PASS; Does not restore the 83 missing historical rows. |
| CLOSE-007-DATAFLOW — Dual04 preserves all rows existing immediately before it | `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow/dataflow/runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/resume-dual04-prior-fixtures-before.json`; `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow/dataflow/runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/resume-dual04-prior-fixtures-after.json` | PASS; Does not restore the 83 missing historical rows. |
| CLOSE-008 — Independent raw XML hash/count/zero fail/error/skip validation | `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow/dataflow/runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/*-junit/*.xml`; `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow/dataflow/runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/*-junit/summary.json` | PASS; XML is one primary evidence stream; duplicated Markdown summaries are not independent tests. |
| CLOSE-009 — Final workspace/snapshot source pin remains valid | `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow/dataflow/runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/source-final.json` | PASS; Source pin check has output only in new closeout folder; no inherited validator executed. |
| CLOSE-010 — Production177 class/resource identical to parent; SQL30+26 inheritance valid | `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow/dataflow/runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/df-01/target/classes`; `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow/dataflow/runtime/target/g4-final-20261229T131329887Z-4826d9e8/df-12/target/classes`; `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow/dataflow/runtime/target/g4-final-20261229T131329887Z-4826d9e8/legacy-30-method-source-proof.json` | PASS |
| CLOSE-011 — QA metadata incident isolated; primary snapshot/XML hashes independently rechecked | `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow/dataflow/runtime/target/g4-final-r1-20261229T163038694Z-b4ab1e17/final-source-pin-qa.json`; `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow/dataflow/runtime/target/g4-final-r1-20261229T163038694Z-b4ab1e17/final-source-pin-qa.mjs`; `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow/dataflow/runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/incident.json`; `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow/dataflow/runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/source-final.json` | PASS; The overwritten QA at timestamp and original file-byte provenance are not trusted. Original timestamp cannot be restored. This incident is excluded from the 83-row exception; mandatory source/binary/XML checks are re-established independently here. |
| CLOSE-012 — 245 tables/11 columns/FK/actual charset verified | `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow/dataflow/runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/resume-dual02-collation-review.json`; `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow/dataflow/runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/native-table-charset-and-account-tls.json` | PASS |
| CLOSE-013 — Protected metadata and clean shutdown evidence | `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow/dataflow/runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/final-safety.json`; `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow/dataflow/runtime/target/g4-final-r1-resume-20261230T023507912Z-19b901cc/process-final.json` | PASS; Historical metadata/OS observations only; no current Docker or protected volume content inspection during offline closeout. |

Bằng chứng máy đọc: [14 đối chiếu độc lập](../../../runtime/target/g4-closeout-20261230T032850979Z-0dade6da/closeout-verification.json), [raw XML parser](../../../runtime/target/g4-closeout-20261230T032850979Z-0dade6da/xml-review.json), [baseline trước sửa](../../../runtime/target/g4-closeout-20261230T032850979Z-0dade6da/baseline.json). Không coi hai Markdown trùng nội dung là hai nguồn độc lập. XML 474/41/22/5/6 được đọc lại bằng System.Xml với DTD/network resolver tắt, SHA từng file khớp archive; 30+26 SQL kế thừa khớp raw XML và production177 class/resource. Không có test runtime mới ở closeout. Validator regex XML ban đầu đọc thiếu testcase đã được thay parser chuẩn, giữ bản lỗi trong output mới; không sửa test để khớp parser.

Nguồn gốc synthetic dựa trên container chưa tồn tại trước R1, volume riêng mới/schema0tables trước FRESH được test, source fixture độc quyền UUID mới/email synthetic.invalid, users54 phù hợp 27 fixture hai user, đúng mount duy nhất và stopped continuity từ R1 đến resume. Không suy nguồn gốc từ tên session table. Multiset tính lại587 dòng: thiếu28 session+55 attributes; không thiếu digest bảng khác; DataFlow5531/5531 giữ nguyên. FK session/attributes có trong metadata; digest không chứa ID/expiry nên không gán cha/con hoặc giờ hết hạn cho từng dòng. Không inspect nội dung volume ngoài artifact.

**PRESERVATION_DUAL03=FAIL; RESTORED=NO; EXCEPTION_83=ACCEPTED_VERIFIED; PRESERVATION_DUAL04=PASS.** Ngoại lệ chỉ đúng83 dòng synthetic lịch sử, không cho phép mất thêm dữ liệu hoặc nâng mọi NFR/gate. Không có backup nội dung được xác minh; hash không phục hồi nội dung. setCleanupCron("-") trong fixture trước lifecycle được source/unit41 và dual04 fingerprint kiểm chứng, không thay production expiry/login.

**QA_METADATA_REVIEW=INDEPENDENTLY_REESTABLISHED.** QA cũ bị ghi lại không còn là authority về timestamp/original bytes; không phục dựng thời gian. Source snapshots, pin, XML gốc và binary177 đã đối chiếu lại riêng, không cần dùng timestamp bị ảnh hưởng. Sự cố QA được xử lý bằng chứng độc lập, không gộp vào ngoại lệ83. Giữ toàn bộ hồ sơ cũ.

AC T001–T005 giữ các kiểm chứng G4 hiện hành; T006 chốt hồi quy hợp lệ kèm ngoại lệ đã duyệt và giới hạn proof in-process/mock servlet trên hai MySQL thật, không HTTP/browser E2E. S10 chi tiết W42/W47/selected0 giữ từ SQL hợp lệ không đổi production. Collation245/245, columns11/11; nguyên tắc tài nguyên profile5% lịch sử không tự nâng formal20% hay Gate0/A–E. Closeout chỉ đọc artifact, không Docker/DB/credential/DPAPI cũ. G3 và evidence gốc giữ nguyên byte theo baseline phiên, trừ append các báo cáo G4 được duyệt.
