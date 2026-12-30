# Test execution and acceptance plan

| Thuộc tính | Giá trị |
|---|---|
| Document ID | C-DOC-12 |
| Version / date | G0.4C v1.0 / 23/12/2026 |
| Status | PLANNING_BASELINE; application implementation NOT_STARTED; runtime NOT_RUN |
| Baseline | G0.4B-R2 v1.2, 19 nguồn đã đối chiếu SHA-256; branch feature/utb-dataflow, HEAD e5b2cc25ab62a050882fee15291412c9a5ab6f0f |
| Related | [Điều hướng ](README.md), [Backlog chuẩn ](09_IMPLEMENTATION_BACKLOG_AND_DEPENDENCIES.md), [Audit](13_G04C_PLANNING_AUDIT_RESULT.md) |

## Test baseline và trạng thái

Kế thừa88canonicalP0/deferred roots,133localvariants. Thêm54correctionvariants C-F01–F04 dướiparenthi ện hữu và 20proposedP1testroots C-P1-TC-001–020. Currentplanning inventory:108roots (88inherited+20P1),187corevariants (133+54). Không nhânvariant thành canonicalroot; không đổi82P0_REQUIRED/4DEFERRED/1N_A/1P1_OPTIONAL lịch sử.

DesignstatusTEST_DESIGNED;implementation/executionstatusNOT_RUN. Khiimplement dùng TEST_IMPLEMENTED, TEST_EXECUTED,TEST_PASSED/FAILED/BLOCKED kèmexactsource/evidence; không suyPASStừmapping. Currentmandatory44requirements đã mappingtests và implementationtasks, không claim44runtimePASS.

## F01–F04 correction variants

Preconditions chung: isolatedsyntheticcase/student/connection/week; currentauthority;ownedNiFi/DF/MySQLversions;source/raw/receipt/counter/auditbeforestate. Steps:injectinput/fault→invokeownflow/API→inspectHTTPattempts/scopedDB/receipt/audit/provenance→compareexpected và negativeassertions. Không thực hiện tại G0.4C.

| Variant ID | Parent | Scenario | Task | Expected outcome/evidence | Status |
|---|---|---|---|---|---|
| C-F01-01 | DF-TC-070 | ACK hợp lệ dưới4096 | DF-G3-T007 | RunbothMANIFEST/CHUNK;strictmedia/ASCII/≤4096 bytes;oversize/truncationnoACKsuccess; Originalkept; postcommitreplaynoeffect; captureactualbytefixture+HTTP/NiFiprovenance | TEST_DESIGNED / NOT_RUN |
| C-F01-02 | DF-TC-070 | ACK đúng 4096 bytes | DF-G3-T007 | RunbothMANIFEST/CHUNK;strictmedia/ASCII/≤4096 bytes;oversize/truncationnoACKsuccess; Originalkept; postcommitreplaynoeffect; captureactualbytefixture+HTTP/NiFiprovenance | TEST_DESIGNED / NOT_RUN |
| C-F01-03 | DF-TC-070 | ACK4097 bytes | DF-G3-T007 | RunbothMANIFEST/CHUNK;strictmedia/ASCII/≤4096 bytes;oversize/truncationnoACKsuccess; Originalkept; postcommitreplaynoeffect; captureactualbytefixture+HTTP/NiFiprovenance | TEST_DESIGNED / NOT_RUN |
| C-F01-04 | DF-TC-070 | ACK4097 whitespace dư | DF-G3-T007 | RunbothMANIFEST/CHUNK;strictmedia/ASCII/≤4096 bytes;oversize/truncationnoACKsuccess; Originalkept; postcommitreplaynoeffect; captureactualbytefixture+HTTP/NiFiprovenance | TEST_DESIGNED / NOT_RUN |
| C-F01-05 | DF-TC-070 | ValidJSONprefix 4096 + invalidsuffix | DF-G3-T007 | RunbothMANIFEST/CHUNK;strictmedia/ASCII/≤4096 bytes;oversize/truncationnoACKsuccess; Originalkept; postcommitreplaynoeffect; captureactualbytefixture+HTTP/NiFiprovenance | TEST_DESIGNED / NOT_RUN |
| C-F01-06 | DF-TC-070 | ACK cắt giữ a field | DF-G3-T007 | RunbothMANIFEST/CHUNK;strictmedia/ASCII/≤4096 bytes;oversize/truncationnoACKsuccess; Originalkept; postcommitreplaynoeffect; captureactualbytefixture+HTTP/NiFiprovenance | TEST_DESIGNED / NOT_RUN |
| C-F01-07 | DF-TC-070 | UTF8 multibyte boundary | DF-G3-T007 | RunbothMANIFEST/CHUNK;strictmedia/ASCII/≤4096 bytes;oversize/truncationnoACKsuccess; Originalkept; postcommitreplaynoeffect; captureactualbytefixture+HTTP/NiFiprovenance | TEST_DESIGNED / NOT_RUN |
| C-F01-08 | DF-TC-070 | Không Content-Length | DF-G3-T007 | RunbothMANIFEST/CHUNK;strictmedia/ASCII/≤4096 bytes;oversize/truncationnoACKsuccess; Originalkept; postcommitreplaynoeffect; captureactualbytefixture+HTTP/NiFiprovenance | TEST_DESIGNED / NOT_RUN |
| C-F01-09 | DF-TC-070 | Chunked transfer | DF-G3-T007 | RunbothMANIFEST/CHUNK;strictmedia/ASCII/≤4096 bytes;oversize/truncationnoACKsuccess; Originalkept; postcommitreplaynoeffect; captureactualbytefixture+HTTP/NiFiprovenance | TEST_DESIGNED / NOT_RUN |
| C-F01-10 | DF-TC-070 | OversizeACK sau backendcommit | DF-G3-T007 | RunbothMANIFEST/CHUNK;strictmedia/ASCII/≤4096 bytes;oversize/truncationnoACKsuccess; Originalkept; postcommitreplaynoeffect; captureactualbytefixture+HTTP/NiFiprovenance | TEST_DESIGNED / NOT_RUN |
| C-F01-11 | DF-TC-070 | Retry samekey sauoversize | DF-G3-T007 | RunbothMANIFEST/CHUNK;strictmedia/ASCII/≤4096 bytes;oversize/truncationnoACKsuccess; Originalkept; postcommitreplaynoeffect; captureactualbytefixture+HTTP/NiFiprovenance | TEST_DESIGNED / NOT_RUN |
| C-F01-12 | DF-TC-070 | Malformed MANIFEST_CHECK ACK | DF-G3-T007 | RunbothMANIFEST/CHUNK;strictmedia/ASCII/≤4096 bytes;oversize/truncationnoACKsuccess; Originalkept; postcommitreplaynoeffect; captureactualbytefixture+HTTP/NiFiprovenance | TEST_DESIGNED / NOT_RUN |
| C-F01-13 | DF-TC-070 | Malformed CHUNK ACK | DF-G3-T007 | RunbothMANIFEST/CHUNK;strictmedia/ASCII/≤4096 bytes;oversize/truncationnoACKsuccess; Originalkept; postcommitreplaynoeffect; captureactualbytefixture+HTTP/NiFiprovenance | TEST_DESIGNED / NOT_RUN |
| C-F02-01 | DF-TC-026 | 21 records lostACK lastchunk COMPLETE replay | DF-G3-T004 | F02state/statusmatrix;21terminal/2CHUNKreceipts;200sameverifiedreceipt;409key/binding/expired;403revoke;0counter/auditduplicate | TEST_DESIGNED / NOT_RUN |
| C-F02-02 | DF-TC-026 | Samekey different payload | DF-G3-T004 | F02state/statusmatrix;21terminal/2CHUNKreceipts;200sameverifiedreceipt;409key/binding/expired;403revoke;0counter/auditduplicate | TEST_DESIGNED / NOT_RUN |
| C-F02-03 | DF-TC-026 | Two concurrent retries | DF-G3-T004 | F02state/statusmatrix;21terminal/2CHUNKreceipts;200sameverifiedreceipt;409key/binding/expired;403revoke;0counter/auditduplicate | TEST_DESIGNED / NOT_RUN |
| C-F02-04 | DF-TC-026 | Grant revoked before replay | DF-G3-T004 | F02state/statusmatrix;21terminal/2CHUNKreceipts;200sameverifiedreceipt;409key/binding/expired;403revoke;0counter/auditduplicate | TEST_DESIGNED / NOT_RUN |
| C-F02-05 | DF-TC-026 | Receipt hết hạn logic cố định14ngày, PREPARE/CHUNK;G3A-FIX03-DEC-001 | DF-G3-T004 | [Biên UTC/DATETIME(6), current auth, key/hash/binding,409 DF_MISSING_CONTENT/RECEIPT_EXPIRED/retryable=false,original response trước hạn,zero persisted delta](#g3a-fix03-expiry-tests);không purge/renew/absence;schemaV3 nguyên | TEST_DESIGNED / NOT_RUN; kết quả từng tầng xem evidence G3A, không nâng global root/gate |
| C-F02-06 | DF-TC-026 | COMPLETE missingreceipt | DF-G3-T004 | F02state/statusmatrix;21terminal/2CHUNKreceipts;200sameverifiedreceipt;409key/binding/expired;403revoke;0counter/auditduplicate | TEST_DESIGNED / NOT_RUN |
| C-F02-07 | DF-TC-026 | PARTIAL nextlegitimatechunk | DF-G3-T004 | F02state/statusmatrix;21terminal/2CHUNKreceipts;200sameverifiedreceipt;409key/binding/expired;403revoke;0counter/auditduplicate | TEST_DESIGNED / NOT_RUN |
| C-F02-08 | DF-TC-026 | Replay afteractivegenerationchange | DF-G3-T004 | F02state/statusmatrix;21terminal/2CHUNKreceipts;200sameverifiedreceipt;409key/binding/expired;403revoke;0counter/auditduplicate | TEST_DESIGNED / NOT_RUN |
| C-F02-09 | DF-TC-026 | Wrong immutablemanifestbinding | DF-G3-T004 | F02state/statusmatrix;21terminal/2CHUNKreceipts;200sameverifiedreceipt;409key/binding/expired;403revoke;0counter/auditduplicate | TEST_DESIGNED / NOT_RUN |
| C-F03-01 | DF-TC-067 | Chưa list file | DF-G4-T005 | 18-rowstatecontract01;distinguishknown/unknown; noimpliedDBwrite;UIcoverage/timestamps/proofcorrect | TEST_DESIGNED / NOT_RUN |
| C-F03-02 | DF-TC-067 | FetchFile lỗi | DF-G4-T005 | 18-rowstatecontract01;distinguishknown/unknown; noimpliedDBwrite;UIcoverage/timestamps/proofcorrect | TEST_DESIGNED / NOT_RUN |
| C-F03-03 | DF-TC-067 | RAW chưa tới backend | DF-G4-T005 | 18-rowstatecontract01;distinguishknown/unknown; noimpliedDBwrite;UIcoverage/timestamps/proofcorrect | TEST_DESIGNED / NOT_RUN |
| C-F03-04 | DF-TC-067 | RAW rollback | DF-G4-T005 | 18-rowstatecontract01;distinguishknown/unknown; noimpliedDBwrite;UIcoverage/timestamps/proofcorrect | TEST_DESIGNED / NOT_RUN |
| C-F03-05 | DF-TC-067 | RAW commit mất ACK | DF-G4-T005 | 18-rowstatecontract01;distinguishknown/unknown; noimpliedDBwrite;UIcoverage/timestamps/proofcorrect | TEST_DESIGNED / NOT_RUN |
| C-F03-06 | DF-TC-067 | Empty COMPLETE0 | DF-G4-T005 | 18-rowstatecontract01;distinguishknown/unknown; noimpliedDBwrite;UIcoverage/timestamps/proofcorrect | TEST_DESIGNED / NOT_RUN |
| C-F03-07 | DF-TC-067 | Empty guard failure | DF-G4-T005 | 18-rowstatecontract01;distinguishknown/unknown; noimpliedDBwrite;UIcoverage/timestamps/proofcorrect | TEST_DESIGNED / NOT_RUN |
| C-F03-08 | DF-TC-067 | Empty guard lostACK | DF-G4-T005 | 18-rowstatecontract01;distinguishknown/unknown; noimpliedDBwrite;UIcoverage/timestamps/proofcorrect | TEST_DESIGNED / NOT_RUN |
| C-F03-09 | DF-TC-067 | Nonempty guard failure | DF-G4-T005 | 18-rowstatecontract01;distinguishknown/unknown; noimpliedDBwrite;UIcoverage/timestamps/proofcorrect | TEST_DESIGNED / NOT_RUN |
| C-F03-10 | DF-TC-067 | Metadata chặn trước HTTP | DF-G4-T005 | 18-rowstatecontract01;distinguishknown/unknown; noimpliedDBwrite;UIcoverage/timestamps/proofcorrect | TEST_DESIGNED / NOT_RUN |
| C-F03-11 | DF-TC-067 | Chunk đầu commit/sau lỗi | DF-G4-T005 | 18-rowstatecontract01;distinguishknown/unknown; noimpliedDBwrite;UIcoverage/timestamps/proofcorrect | TEST_DESIGNED / NOT_RUN |
| C-F03-12 | DF-TC-067 | Chunk cuối commit mất ACK | DF-G4-T005 | 18-rowstatecontract01;distinguishknown/unknown; noimpliedDBwrite;UIcoverage/timestamps/proofcorrect | TEST_DESIGNED / NOT_RUN |
| C-F03-13 | DF-TC-067 | Exhausted trước commit | DF-G4-T005 | 18-rowstatecontract01;distinguishknown/unknown; noimpliedDBwrite;UIcoverage/timestamps/proofcorrect | TEST_DESIGNED / NOT_RUN |
| C-F03-14 | DF-TC-067 | Exhausted saucommit | DF-G4-T005 | 18-rowstatecontract01;distinguishknown/unknown; noimpliedDBwrite;UIcoverage/timestamps/proofcorrect | TEST_DESIGNED / NOT_RUN |
| C-F03-15 | DF-TC-067 | NiFi restart | DF-G4-T005 | 18-rowstatecontract01;distinguishknown/unknown; noimpliedDBwrite;UIcoverage/timestamps/proofcorrect | TEST_DESIGNED / NOT_RUN |
| C-F03-16 | DF-TC-067 | Backend unavailable | DF-G4-T005 | 18-rowstatecontract01;distinguishknown/unknown; noimpliedDBwrite;UIcoverage/timestamps/proofcorrect | TEST_DESIGNED / NOT_RUN |
| C-F03-17 | DF-TC-067 | Access revoked | DF-G4-T005 | 18-rowstatecontract01;distinguishknown/unknown; noimpliedDBwrite;UIcoverage/timestamps/proofcorrect | TEST_DESIGNED / NOT_RUN |
| C-F03-18 | DF-TC-067 | Raw retention expired | DF-G4-T005 | 18-rowstatecontract01;distinguishknown/unknown; noimpliedDBwrite;UIcoverage/timestamps/proofcorrect | TEST_DESIGNED / NOT_RUN |
| C-F04-01 | DF-TC-042 | Two names equalmtime | DF-G3-T005 | F04producer/strategywindowcontract; no.part; replayidempotent;oldmtimeoutsidewindowexplicitwarning/republish; restartdurabilityandretainedfailure | TEST_DESIGNED / NOT_RUN |
| C-F04-02 | DF-TC-042 | Late newfile belowwatermark | DF-G3-T005 | F04producer/strategywindowcontract; no.part; replayidempotent;oldmtimeoutsidewindowexplicitwarning/republish; restartdurabilityandretainedfailure | TEST_DESIGNED / NOT_RUN |
| C-F04-03 | DF-TC-042 | Copiedfile keepsoldmtime | DF-G3-T005 | F04producer/strategywindowcontract; no.part; replayidempotent;oldmtimeoutsidewindowexplicitwarning/republish; restartdurabilityandretainedfailure | TEST_DESIGNED / NOT_RUN |
| C-F04-04 | DF-TC-042 | Unfinished.part | DF-G3-T005 | F04producer/strategywindowcontract; no.part; replayidempotent;oldmtimeoutsidewindowexplicitwarning/republish; restartdurabilityandretainedfailure | TEST_DESIGNED / NOT_RUN |
| C-F04-05 | DF-TC-042 | Atomicrename toready | DF-G3-T005 | F04producer/strategywindowcontract; no.part; replayidempotent;oldmtimeoutsidewindowexplicitwarning/republish; restartdurabilityandretainedfailure | TEST_DESIGNED / NOT_RUN |
| C-F04-06 | DF-TC-042 | Restart afterlist beforefetch | DF-G3-T005 | F04producer/strategywindowcontract; no.part; replayidempotent;oldmtimeoutsidewindowexplicitwarning/republish; restartdurabilityandretainedfailure | TEST_DESIGNED / NOT_RUN |
| C-F04-07 | DF-TC-042 | Restart afterfetch beforeHTTP | DF-G3-T005 | F04producer/strategywindowcontract; no.part; replayidempotent;oldmtimeoutsidewindowexplicitwarning/republish; restartdurabilityandretainedfailure | TEST_DESIGNED / NOT_RUN |
| C-F04-08 | DF-TC-042 | Restart afterPREPAREcommit | DF-G3-T005 | F04producer/strategywindowcontract; no.part; replayidempotent;oldmtimeoutsidewindowexplicitwarning/republish; restartdurabilityandretainedfailure | TEST_DESIGNED / NOT_RUN |
| C-F04-09 | DF-TC-042 | Restart afterCHUNKcommit | DF-G3-T005 | F04producer/strategywindowcontract; no.part; replayidempotent;oldmtimeoutsidewindowexplicitwarning/republish; restartdurabilityandretainedfailure | TEST_DESIGNED / NOT_RUN |
| C-F04-10 | DF-TC-042 | Duplicate listing | DF-G3-T005 | F04producer/strategywindowcontract; no.part; replayidempotent;oldmtimeoutsidewindowexplicitwarning/republish; restartdurabilityandretainedfailure | TEST_DESIGNED / NOT_RUN |
| C-F04-11 | DF-TC-042 | Source removed beforefetch | DF-G3-T005 | F04producer/strategywindowcontract; no.part; replayidempotent;oldmtimeoutsidewindowexplicitwarning/republish; restartdurabilityandretainedfailure | TEST_DESIGNED / NOT_RUN |
| C-F04-12 | DF-TC-042 | Source unreadable | DF-G3-T005 | F04producer/strategywindowcontract; no.part; replayidempotent;oldmtimeoutsidewindowexplicitwarning/republish; restartdurabilityandretainedfailure | TEST_DESIGNED / NOT_RUN |
| C-F04-13 | DF-TC-042 | Samegeneration samebytes | DF-G3-T005 | F04producer/strategywindowcontract; no.part; replayidempotent;oldmtimeoutsidewindowexplicitwarning/republish; restartdurabilityandretainedfailure | TEST_DESIGNED / NOT_RUN |
| C-F04-14 | DF-TC-042 | Samegeneration differentbytes | DF-G3-T005 | F04producer/strategywindowcontract; no.part; replayidempotent;oldmtimeoutsidewindowexplicitwarning/republish; restartdurabilityandretainedfailure | TEST_DESIGNED / NOT_RUN |

F01-01/02/08/09 validACKcases→successonlyiftypedproofmatches. F01-03/04/05/06/07/12/13→contracterrorretained/boundedretry; Unicodehumantext không thuộc ACKschema dùsourcecontent vẫn Unicode. F01-10/11phải chứng minhtransporterror cùng DBCOMPLETE và receipt-firstreplay. Không dùng Content-Length là mactualsize.

F02expectedHTTP:validreplay200;newPREPARED/PARTIAL200theocontract;COMPLETEnew/missingreceipt409DF_MANIFEST_CONFLICT; changedbody409DF_IDEMPOTENCY_CONFLICT; expiredproof409DF_MISSING_CONTENT; wrongbinding409DF_MANIFEST_CONFLICT;revoked403/hidden404;serviceinvalid401/403. Activegenerationchangedreplay200 nếu proof và auth valid, không activateoldrun. Bổ sung26/12/2026: replay phải còn cửa sổ14×24h UTC từ committed_at; expired receipt đúng scope/key/hash/binding→409DF_MISSING_CONTENT/reasonRECEIPT_EXPIRED/retryable=false,zero delta;current authority và lỗi binding/hash vẫn ưu tiên. PREPARE normal/empty replay200, file-error422 khi còn hạn;không áp TTL cho MANIFEST_CHECK hoặc toàn run.

<a id="g3a-fix03-expiry-tests"></a>

### Bổ sung C-F02-05 — G3A-FIX03, ngày26/12/2026

Nguồn phê duyệt: [G3A-FIX03-DEC-001](00_APPROVED_IMPLEMENTATION_BASELINE.md#g3a-fix03-receipt-policy). Tạo receipt synthetic bằng workflow hợp lệ; đọc committed_at thực đã roundtrip DATETIME(6), gắn UTC rồi điều khiển Clock đọc, không UPDATE timestamp/body/state/receipt để tạo expiry và không đổi đồng hồ host/DB.

| Case bắt buộc | Expected và mức proof |
|---|---|
| PREPARE normal/file-error/empty tại expiresAt−1µs,expiresAt,expiresAt+ | Trước hạn original status/body theo contract; tại/sau409DF_MISSING_CONTENT/RECEIPT_EXPIRED/retryable=false; SQL thật + unit; không tạo raw/run/generation mới |
| CHUNK original PARTIAL sau current COMPLETE tại ba biên | Trước hạn original PARTIAL200; tại/sau409; SQL thật, không sửa receipt/current state |
| Current generation đổi, hai expired retries đồng thời, reader tạo lại | Giữ mốc receipt cũ, không activateoldrun/advanceROOT; hai kết nối SQL độc lập đều từ chối/zero delta; không reset tuổi theo bean/cache |
| Revoke, same-key khác payload, wrong binding/key | Auth deny trước expiry disclosure; giữ code/reason hiện hành; zero delta; SQL và representative MockMvc real filter/grants/SQL |
| Receipt khác/slot mới, MANIFEST_CHECK | Không TTL toànrun; MC readonly không có receipt TTL; slot mới theo eligibility hiện hành, expired slot không tạo effect |
| API-009 và API-010 error contract | MockMvc + security/current grants/MySQL thật assert409/code/reason/retryable=false/no cached payload/sanitization; không gọi là TCP/TLS runtime |
| Persisted vector | So trước/sau receipt row/body/key/hash/committed_at/version,run counters/state,raw bytes/hash,occurrence/result/audit vàROOT; expired replay zero writes |
| Timestamp/clock integrity | Unit microsecond/UTC/invalid timestamp fail-closed; production dùng injected Clock.systemUTC, không TTL runtime hoặc clock từ request |

Reader expiry thuộc T004; purge/tombstone và retention race sâu giữ T010 NOT_RUN. Đây là expected mới thay phần chưa xác định ở FIX02; execution/task status ở [evidence G3A](../04-implementation-evidence/G3A/VERIFICATION.md), không đồng nghĩa full DF-TC-026/Gate A/B–E PASS.

## Chủ sở hữu bằng chứng cho 14 ca P0

Task đóng góp ghi kết quả trong phần việc của mình. Task tổng hợp đối chiếu assertion gốc trong S14 và lưu đường dẫn bằng chứng thực tế trước khi kết luận.

| Test case | Task đóng góp | Task tổng hợp | Trạng thái |
|---|---|---|---|
| DF-TC-075 | Cùng task tổng hợp | DF-G9-T002 | NOT_RUN |
| DF-TC-076 | DF-G3-T008 | DF-G6-T004 | NOT_RUN |
| DF-TC-077 | DF-G3-T004 | DF-G5-T005 | NOT_RUN |
| DF-TC-078 | DF-G2-T008 | DF-G9-T004 | NOT_RUN |
| DF-TC-079 | DF-G2-T007 | DF-G9-T004 | NOT_RUN |
| DF-TC-080 | DF-G6-T002 | DF-G9-T003 | NOT_RUN |
| DF-TC-081 | DF-G1-T002 | DF-G9-T003 | NOT_RUN |
| DF-TC-082 | Cùng task tổng hợp | DF-G6-T004 | NOT_RUN |
| DF-TC-083 | Cùng task tổng hợp | DF-G9-T002 | NOT_RUN |
| DF-TC-084 | DF-G7-T002 | DF-G7-T005 | NOT_RUN |
| DF-TC-085 | DF-G7-T003 | DF-G7-T004 | NOT_RUN |
| DF-TC-086 | Cùng task tổng hợp | DF-G7-T004 | NOT_RUN |
| DF-TC-087 | DF-G3-T009 | DF-G9-T002 | NOT_RUN |
| DF-TC-088 | Cùng task tổng hợp | DF-G10-T003 | NOT_RUN |

DF-TC-081 tại DF-G1-T002 chỉ cung cấp bằng chứng một phần về cấu trúc source, cấu hình có kiểu, hợp đồng và backend độc lập. DF-G9-T003 tổng hợp sau full contract regression. G7-T002 kiểm bàn phím và focus cơ bản. DF-G7-T004 chạy trọn DF-TC-086.

## P1 execution matrix

| Test ID | Parent requirement | Scenario/task | Precondition/dataset | Outcome/evidence | Automation/status/owner |
|---|---|---|---|---|---|
| C-P1-TC-001 | C-P1-REQ-001 | GitHub grants/identity/allowlist contract; DF-G8-T001 | CoreC;technicalcontract/grants; synthetic21sourcefixture; liveonlyifauthorized | C-P1-REQ-001: GitHub grants/identity/allowlist contract; fixture/offline fallback; không phá P0; TEST_DESIGNED, runtime NOT_RUN;API/DB/auditdiff; DOCXactualrenderifapplicable | Unit/contract/IT/browser candidate;TEST_DESIGNED/NOT_RUN; GH |
| C-P1-TC-002 | C-P1-REQ-001 | GitHub NiFi paging collection; DF-G8-T002 | CoreC;technicalcontract/grants; synthetic21sourcefixture; liveonlyifauthorized | C-P1-REQ-001: GitHub NiFi paging collection; fixture/offline fallback; không phá P0; TEST_DESIGNED, runtime NOT_RUN;API/DB/auditdiff; DOCXactualrenderifapplicable | Unit/contract/IT/browser candidate;TEST_DESIGNED/NOT_RUN; GH |
| C-P1-TC-003 | C-P1-REQ-001 | Durable page cache/checkpoint/fullweek; DF-G8-T003 | CoreC;technicalcontract/grants; synthetic21sourcefixture; liveonlyifauthorized | C-P1-REQ-001: Durable page cache/checkpoint/fullweek; fixture/offline fallback; không phá P0; TEST_DESIGNED, runtime NOT_RUN;API/DB/auditdiff; DOCXactualrenderifapplicable | Unit/contract/IT/browser candidate;TEST_DESIGNED/NOT_RUN; GH |
| C-P1-TC-004 | C-P1-REQ-001 | Commits/PR mapping and revisions; DF-G8-T004 | CoreC;technicalcontract/grants; synthetic21sourcefixture; liveonlyifauthorized | C-P1-REQ-001: Commits/PR mapping and revisions; fixture/offline fallback; không phá P0; TEST_DESIGNED, runtime NOT_RUN;API/DB/auditdiff; DOCXactualrenderifapplicable | Unit/contract/IT/browser candidate;TEST_DESIGNED/NOT_RUN; GH |
| C-P1-TC-005 | C-P1-REQ-001 | Rate limit/revoke/lost page recovery; DF-G8-T005 | CoreC;technicalcontract/grants; synthetic21sourcefixture; liveonlyifauthorized | C-P1-REQ-001: Rate limit/revoke/lost page recovery; fixture/offline fallback; không phá P0; TEST_DESIGNED, runtime NOT_RUN;API/DB/auditdiff; DOCXactualrenderifapplicable | Unit/contract/IT/browser candidate;TEST_DESIGNED/NOT_RUN; GH |
| C-P1-TC-006 | C-P1-REQ-001 | Live/synthetic collector E2E gate; DF-G8-T006 | CoreC;technicalcontract/grants; synthetic21sourcefixture; liveonlyifauthorized | C-P1-REQ-001: Live/synthetic collector E2E gate; fixture/offline fallback; không phá P0; TEST_DESIGNED, runtime NOT_RUN;API/DB/auditdiff; DOCXactualrenderifapplicable | Unit/contract/IT/browser candidate;TEST_DESIGNED/NOT_RUN; GH |
| C-P1-TC-007 | C-P1-REQ-002 | Jira CSV schema/header/status contract; DF-G8-T007 | CoreC;technicalcontract/grants; synthetic21sourcefixture; liveonlyifauthorized | C-P1-REQ-002: Jira CSV schema/header/status contract; fixture/offline fallback; không phá P0; TEST_DESIGNED, runtime NOT_RUN;API/DB/auditdiff; DOCXactualrenderifapplicable | Unit/contract/IT/browser candidate;TEST_DESIGNED/NOT_RUN; JC |
| C-P1-TC-008 | C-P1-REQ-002 | Jira CSV parser/multiline/Unicode; DF-G8-T008 | CoreC;technicalcontract/grants; synthetic21sourcefixture; liveonlyifauthorized | C-P1-REQ-002: Jira CSV parser/multiline/Unicode; fixture/offline fallback; không phá P0; TEST_DESIGNED, runtime NOT_RUN;API/DB/auditdiff; DOCXactualrenderifapplicable | Unit/contract/IT/browser candidate;TEST_DESIGNED/NOT_RUN; JC |
| C-P1-TC-009 | C-P1-REQ-002 | Jira identity/export timestamp mapping; DF-G8-T009 | CoreC;technicalcontract/grants; synthetic21sourcefixture; liveonlyifauthorized | C-P1-REQ-002: Jira identity/export timestamp mapping; fixture/offline fallback; không phá P0; TEST_DESIGNED, runtime NOT_RUN;API/DB/auditdiff; DOCXactualrenderifapplicable | Unit/contract/IT/browser candidate;TEST_DESIGNED/NOT_RUN; JC |
| C-P1-TC-010 | C-P1-REQ-003 | XLSX binary extension and template; DF-G8-T010 | CoreC;technicalcontract/grants; synthetic21sourcefixture; liveonlyifauthorized | C-P1-REQ-003: XLSX binary extension and template; fixture/offline fallback; không phá P0; TEST_DESIGNED, runtime NOT_RUN;API/DB/auditdiff; DOCXactualrenderifapplicable | Unit/contract/IT/browser candidate;TEST_DESIGNED/NOT_RUN; XL |
| C-P1-TC-011 | C-P1-REQ-003 | POI bounded workbook parser; DF-G8-T011 | CoreC;technicalcontract/grants; synthetic21sourcefixture; liveonlyifauthorized | C-P1-REQ-003: POI bounded workbook parser; fixture/offline fallback; không phá P0; TEST_DESIGNED, runtime NOT_RUN;API/DB/auditdiff; DOCXactualrenderifapplicable | Unit/contract/IT/browser candidate;TEST_DESIGNED/NOT_RUN; XL |
| C-P1-TC-012 | C-P1-REQ-003 | Native dates/formula/leading zero rules; DF-G8-T012 | CoreC;technicalcontract/grants; synthetic21sourcefixture; liveonlyifauthorized | C-P1-REQ-003: Native dates/formula/leading zero rules; fixture/offline fallback; không phá P0; TEST_DESIGNED, runtime NOT_RUN;API/DB/auditdiff; DOCXactualrenderifapplicable | Unit/contract/IT/browser candidate;TEST_DESIGNED/NOT_RUN; XL |
| C-P1-TC-013 | C-P1-REQ-003 | Sheet/row/cell locator + manifest; DF-G8-T013 | CoreC;technicalcontract/grants; synthetic21sourcefixture; liveonlyifauthorized | C-P1-REQ-003: Sheet/row/cell locator + manifest; fixture/offline fallback; không phá P0; TEST_DESIGNED, runtime NOT_RUN;API/DB/auditdiff; DOCXactualrenderifapplicable | Unit/contract/IT/browser candidate;TEST_DESIGNED/NOT_RUN; XL |
| C-P1-TC-014 | C-P1-REQ-003 | XLSX invalid/security fixtures; DF-G8-T014 | CoreC;technicalcontract/grants; synthetic21sourcefixture; liveonlyifauthorized | C-P1-REQ-003: XLSX invalid/security fixtures; fixture/offline fallback; không phá P0; TEST_DESIGNED, runtime NOT_RUN;API/DB/auditdiff; DOCXactualrenderifapplicable | Unit/contract/IT/browser candidate;TEST_DESIGNED/NOT_RUN; XL |
| C-P1-TC-015 | C-P1-REQ-004 | DOCX download contract/current grants; DF-G8-T015 | CoreC;technicalcontract/grants; synthetic21sourcefixture; liveonlyifauthorized | C-P1-REQ-004: DOCX download contract/current grants; fixture/offline fallback; không phá P0; TEST_DESIGNED, runtime NOT_RUN;API/DB/auditdiff; DOCXactualrenderifapplicable | Unit/contract/IT/browser candidate;TEST_DESIGNED/NOT_RUN; DX |
| C-P1-TC-016 | C-P1-REQ-004 | XWPF template and selected fields; DF-G8-T016 | CoreC;technicalcontract/grants; synthetic21sourcefixture; liveonlyifauthorized | C-P1-REQ-004: XWPF template and selected fields; fixture/offline fallback; không phá P0; TEST_DESIGNED, runtime NOT_RUN;API/DB/auditdiff; DOCXactualrenderifapplicable | Unit/contract/IT/browser candidate;TEST_DESIGNED/NOT_RUN; DX |
| C-P1-TC-017 | C-P1-REQ-004 | DOCX tables/Unicode pagination; DF-G8-T017 | CoreC;technicalcontract/grants; synthetic21sourcefixture; liveonlyifauthorized | C-P1-REQ-004: DOCX tables/Unicode pagination; fixture/offline fallback; không phá P0; TEST_DESIGNED, runtime NOT_RUN;API/DB/auditdiff; DOCXactualrenderifapplicable | Unit/contract/IT/browser candidate;TEST_DESIGNED/NOT_RUN; DX |
| C-P1-TC-018 | C-P1-REQ-004 | Browser download/audit authorization; DF-G8-T018 | CoreC;technicalcontract/grants; synthetic21sourcefixture; liveonlyifauthorized | C-P1-REQ-004: Browser download/audit authorization; fixture/offline fallback; không phá P0; TEST_DESIGNED, runtime NOT_RUN;API/DB/auditdiff; DOCXactualrenderifapplicable | Unit/contract/IT/browser candidate;TEST_DESIGNED/NOT_RUN; DX |
| C-P1-TC-019 | C-P1-REQ-001, C-P1-REQ-002, C-P1-REQ-003, C-P1-REQ-004 | Expansion integration regression; DF-G8-T019 | CoreC;technicalcontract/grants; synthetic21sourcefixture; liveonlyifauthorized | C-P1-REQ-004: Expansion integration regression; fixture/offline fallback; không phá P0; TEST_DESIGNED, runtime NOT_RUN;API/DB/auditdiff; DOCXactualrenderifapplicable | Unit/contract/IT/browser candidate;TEST_DESIGNED/NOT_RUN; QA |
| C-P1-TC-020 | C-P1-REQ-004 | DOCX Word/LibreOffice rendering + P1 Gate D; DF-G8-T020 | CoreC;technicalcontract/grants; synthetic21sourcefixture; liveonlyifauthorized | C-P1-REQ-004: DOCX Word/LibreOffice rendering + P1 Gate D; fixture/offline fallback; không phá P0; TEST_DESIGNED, runtime NOT_RUN;API/DB/auditdiff; DOCXactualrenderifapplicable | Unit/contract/IT/browser candidate;TEST_DESIGNED/NOT_RUN; QA |

DF-G8-T018 lưu bằng chứng tải xuống và kết xuất Word/LibreOffice khi triển khai DOCX riêng. DF-G8-T019 hồi quy chung sau nghiệm thu bốn nhánh. DF-G8-T020 đối chiếu lại bằng chứng và chạy lại khi có thay đổi ảnh hưởng.

## Test execution groups

| Group / phase | Parent scope / priority | Preconditions and dataset | Expected / evidence | Automation / execution / owner |
|---|---|---|---|---|
| Unit / G1–G8 | FR/NFR each task;P0/P1 separate | Typedcontracts/goldencases;clock/random controlled | Parser/status/key/preview/projectionedgeproof; JUnitreports | JUnit existingpattern; NOT_RUN; serviceowner |
| Repository/TX/concurrency / G2/G3/G5/G6/G9 | NFR003/004/008; P0 | DisposableMySQL;UQ/CAS/locks; twoconnections | Rollbacknoeffects;1winner;receipt/counter/auditatomic; DBdiff | TestcontainersIT; NOT_RUN;DF/UTBowners |
| Controller/contract / G1–G8 | All10P0API;5P1proposalsseparate | Session/CSRF/serviceprincipals; nativeJSONnegativefields | 400/401/403/404/409/413/422/429/503typederrors; fullresponse | MockMVC/HTTPIT; NOT_RUN;gateway/APIowners |
| Authorization / G2/G6/G7/G9 | FR001/007/017–024,NFR004/005; P0 | Wrongstudent/Mentor/case, revokedgrant, sessionexpiry | 0unauthorizedread/write; no crossreceipt/URLleak | Securitytest+actualIT; NOT_RUN; gateway |
| NiFi runtime/restart/recovery / G3/G9 | FR025/026/028/030; P0 | RealNiFi+DF+DB, ownedfaultin jection | F01–F04;lostACK/backpressure/restart;flow/provenance+DBdiff | Runtimeflowharness/manual; NOT_RUN; operator |
| Browser/E2E/regression / G7/G9 | FR029, nativeworkflow; P0 | Realbackend/session,2viewports; contractstubnotacceptance | Refresh/tabclose/unsaved/400/409/503/nativesubmit/review/revision; no duplicateDRAFT | Playwright; NOT_RUN;UI/QA |
| Performance/offline / G9 | NFR001/009/014; P0 | 5files×200; warm≥20requests; ownedoffline | Latencydistribution/resources≥20min;queuepause/drain; noOOM; correctcounts | Metrics/manual; NOT_RUN; QA |
| Exportrendering / G8/G9 | C-P1-REQ-004; P1 | Currentgrant/REPORT_READY;Unicode/longtable/excludeddata | SafeDOCXdownload+Word/LibreOfficevisualrender+audit; noforgedsignature | Browser+manualrender; NOT_RUN;DX/QA |
| Demoacceptance / G10 | Allimplementedscopes | Frozenisolatedfixtures/backupprocedure | Actualfeaturesonly;labelsynthetic/live;failure/offlinefallback | Manualrehearsal; NOT_RUN; developer |

## Mandatory scenario checklist

Duplicate source/HTTP/DRAFT/native submit;wrongstudent/Mentor/case; revoke;missing/malformedfile/invalidrecord/partialingestion;networktimeout/rollback/concurrentrequests;refresh/tabclose/sessionexpiry;stalesnapshot/manualedit/lostACK;backpressure/restart;GitHubpagination/JiraCSVmapping/XLSXinvalidcell/DOCXcontent/downloadauthorization. Bindcoretotheinherited[14spec](../02-specification/14_TEST_SPECIFICATION_AND_ACCEPTANCE.md) andtaskregistry; P1totableabove. No mandatoryscenariodroppedbecause100 h.

Benchmark:5×200=1000terminaloccurrences;5PREPAREreceipts+50CHUNKreceipts=55durablereceipts;5MANIFEST_CHECKvalidationsnotdurablebusinessreceipt;60HTTPrequestswithoutretryandwithoutrediscovery. Isolateonelistingcycle/controlledsourceconditions; duplicate-listtestseparatelycountHTTPrequests, noeffectduplication. Groundtruth20=12valid+4duplicate+4invalid→6works/12links→selected5works/10evidence;0UTBattachments.

## Gate execution order

Gate 0fresh→A/Bprerequisites→incrementalA/Bproof→Ccore→DperapprovedP1→Eallmandatoryevidence. Mô hình tĩnh G0.4C chỉ kiểm tra logicthiết kế; không thay kết quả chạy EL/HTTP/MySQL/browser. Trong lịch 100 giờ vẫn còn backlog hardening bắt buộc, vì vậy không được đánh Gate E PASS trước.
