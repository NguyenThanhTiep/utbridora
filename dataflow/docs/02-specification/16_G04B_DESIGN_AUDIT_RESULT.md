> **G0.4C — Approved corrections and planning baseline / 23-12-2026.** Current corrections and decisions are recorded in the G0.4C section at the end and in [implementation planning](../03-implementation-plan/README.md). Non-conflicting v1.2 content remains inherited; conflicting v1.2 statements are historical. Application/runtime verification: NOT_RUN.

# G0.4B — Design audit result

| Thuộc tính | Giá trị |
|---|---|
| Document ID | DF-DOC-17 |
| Version / date | 1.2 / 23/12/2026 |
| Status | CURRENT_SPECIFICATION — G0.4B-R2 v1.2; RUNTIME_VERIFICATION = NOT_RUN |
| Purpose / scope | Kết quả đặc tả, QA và execution context cho G0.4C; không triển khai. |
| Approved baseline | G4AR1-DEC-001–008; USER_CONFIRMED, trừ DEC-004 là USER_CONFIRMED_AS_DESIGN_BASELINE |
| Related documents | [Điều hướng](README.md), [Approved baseline](01_APPROVED_DECISION_BASELINE.md), [RTM](15_REQUIREMENTS_TRACEABILITY_MATRIX.md) |
| Assumptions | NEEDS_RUNTIME_VERIFICATION: Gate A/B; mọi ngưỡng hiệu năng là DESIGN_TARGET_NOT_BENCHMARKED |

## G0.4B-R2 — CURRENT_SPECIFICATION

### 1. Executive status và independent review

R2 tự kiểm tài liệu ở cấp static design, chưa có independent re-review sau R2. Người dùng cung cấp kết quả R1:10/12 đạt, R03/R12 cần sửa. Không dùng PASS R1 làm bằng chứng R2. Source/client/flow implementation và runtime tests đều NOT_RUN; G0.4C chưa bắt đầu.

### 2. Disposition và before/after evidence

Dòng “before” tính trên18filev1.1 đầu phiên đã hash-match R1; raw SHA lưu trong bộ nhớ, không ghi đè source đang drift.

| Finding | Severity | Before issue | Before evidence | Correction | Affected file prefixes | Static evidence | Disposition / runtime limit |
|---|---|---|---|---|---|---|---|
| R03-A | HIGH | DF-PROC-010matched→015 chưa có gate rõ | 09:132 | 017RouteOnAttribute trước015/011;expected/extracted tách,ignore/null-empty,seq0valid;018clear mỗiattempt | 07,09,13,14,15 | 46routing/meta cases;source official2.13.0 | DESIGN_CORRECTED;runtimeNOT_RUN |
| R03-B | HIGH | EMPTY/NONEMPTY chưa cónamed predicates riêng | 09:83 | 013có12dynamic routes gồmempty/nonempty/dispatch/ACK/retry,portsPGtườngminh;strictACKtype/shape vàbudget3 | 07,09,13,14 | 46truthcases,strictshape regex,mutualexclusivity | DESIGN_CORRECTED;GateAELpending |
| R03-C | HIGH | 010transaction/receipt/header áp chung2modes;COMPLETE0 proof chưa rõ | 07:863 | Canonicalmode matrix;MCreadonly0receipt/counter/state;CHUNKatomicTX.009COMPLETE0businessproof độc lập ephemeralguardACK | 07,08,09,10,11,12,13,14 | 13modechecks;core3909assertions;nohiddenstate | DESIGN_CORRECTED;runtimeNOT_RUN |
| R12 | PLANNING | Delta+15h còn sót, EST0060.5h chưa giải thích | 01:v1.1line58;16:v1.1lines54/90 | Correctdelta17,96+17=113,difference13,contingency12once;ALLOCATION_UNRESOLVED0.5h khôngbịa | 01,16 | Arithmetic computed;historicalbeforeevidencegiữ | ARITHMETIC_CORRECTED_WITH_ALLOCATION_NOTE |
| DF-DEC-009 | USER_CONTEXT | R1cònchờquyếtđịnhcapacity | DirectR2prompt section2 | USER_CONFIRMED_OPTION_B,target100h,noautocut/increase;khôngphảiEXPANSION-B | 00,01,README,16,17 | Directuserquote;khônghỏi lại | RECORDED |
| EXPANSION | ASSESSMENT | Cần đánh giá ứng dụng thực tế sau fixturecore | DirectR2prompt sections12–15 | 10integrationareas,3productoptions,syntheticdemo21records→5works→selected4/17;sourceclosure/API/schemaapproval rõ | 17 | Officialrefs+parsedscenario model;noAIread/APICalls | PROPOSED_ONLY_NEEDS_APPROVAL |

R1 lines códelta+15 giữ trong phần HISTORICAL để đối chiếu bằng chứng sai, không là estimate hiện hành. Canonical arithmetic R2 bên dưới là +17h.

### 3. R03-A metadata ownership

Chọn017gate riêng để tách local metadata error trước HTTP khỏi ACK validation sau HTTP. Expected run/connection/count/chunks đến từ009headers và fixed configuration; extracted chunk attrs từ010 không ghi đè expected. Ignore/null-empty ngăn stale values; seq0 hợp lệ. UUIDkey membership và mọi row/native body vẫn phải kiểm tại backend.

Metadata lỗi được giữ ở NiFi error port với route code/correlation,0HTTPCHUNK/0receipt; backend không tự biết FAILED.018xóa stale ACK/HTTP attrs trước mỗi attempt và giữ budget/key/body;004/016/015 chỉ khởi tạo một lần/unit. Exact EL/regex còn NEEDS_RUNTIME_VERIFICATION.

### 4. R03-B routing/processor/ports

Hiện18instances/10types/2PG.017RouteOnAttribute ởPG01;018UpdateAttribute ởPG02;007MANIFESTHTTP chuyển vào sharedPG02. DF-PROC-010 làEvaluateJsonPath, khácDF-API-010.

013có12dynamic routes riêng cho dispatch/ACK/retry, trong đó EMPTY/NONEMPTY là hai predicates độc lập. RETURN cần HTTPtx mới, stale checkedCounter không success. Strict flat ACK6/12keys kiểm type/duplicate/unknown keys trước numeric comparisons; không custom script. Ports/relationships/error paths là canonical tại [NiFi spec](09_NIFI_PIPELINE_SPECIFICATION.md). Threshold3FF/128KiB vẫn là đề xuất chưa benchmark.

### 5. R03-C API010/COMPLETE0

[API contract](07_REST_API_CONTRACTS.md) định nghĩa hai mode: MANIFEST_CHECK0–200/16MiB/runIdkey, cấmX-Chunk-Seq, read validation-only; CHUNK1–20/2MiB/chunkkey, atomicDFTX với effects/receipt/counters. MANIFEST_CHECK không dùng receipt/cache để bỏ qua body validation; CHUNK cùng key/body trả receipt cũ, khác payload conflict.

009có thể commitCOMPLETE0 từ raw/schema/EOF/manifest0/PREPAREreceipt. Backend không persist/query việc NiFi đã nhận guardACK. Confirmation dùng durable business proof, explicit EMPTY acknowledgement và current guards, không claim transport passed. Guard fail/lostACK giữCOMPLETE0, retained NiFi error và0CHUNK. Nonempty thiếu receipt vẫn blocked. Muốn durable guard-success gate sau này cần CHANGE_PROPOSAL, không tự thêm bảng/enum/operation.

### 6. R12 và DF-DEC-009

| Value | Current interpretation |
|---|---|
| Historical R1 baseline | 96h |
| Added / reused / replaced | 25.5h /6h /2.5h |
| Net delta / revised R1 | 17h /113h |
| Target / difference | 100h /13h |
| Contingency | 12h đã gồm trong113;khôngcộnglần2 |
| Actual effort | UNKNOWN,khôngtimesheet |
| EST-001..008 reported revised | 14+13+22+17+16+13+6+12=113 |
| EST-006 allocation note | +1hreported;R10direct0.5h;0.5hkhácALLOCATION_UNRESOLVED. Khôngđủevidencegánvàoissuecụthể;giữknownuncertainty |
| R2 incremental | Judgmentrange2–6hLOW nếu các wiring/strictACKtestwork chưa nằm trongR1;overlapUNKNOWN. Conditional113+2..6=115..119khônglàapprovedcapacity |
| Expansion | Táchriêngởdoc17;khôngcộngvàoP0estimate |

DF-DEC-009=**USER_CONFIRMED_OPTION_B**,10days×10h,target100h. Khôngduyệt113h/115–119hthànhcapacity,khôngauto cắtUPDATE_DRAFT/JSON hoặcacceptance. Timeguidespriority,khônglýdoduynhấtloại chức năng. Không lập lịch G0.4C hoặc hỏi lại9decisions đã xác nhận.

### 7. Practical expansion assessment

[Document17](17_PRACTICAL_INTEGRATION_EXPANSION_ASSESSMENT.md) là mới: GitHubREST, JiraREST/JiraCSV, XLSXimport, DOCX/XLSXexport, cross-source reconciliation, historical AI reuse và local/VPS. Current core khác proposed expansion; EXPANSION-A/B/C khác capacityOptionB. Collector phải materialize full week sau đủ pages, không publish một page/delta như nguồn COMPLETE.

Demo JSON được parse:21records (8commits,2PR,5Jira,6Excel),20valid/1invalid, trong valid có1UNMATCHED;19links/5works. Sau lựa chọn:4works/17evidence,3DONE/1IP. Không cộng thành21completedworks. Duplicate-page variant22occurrences không tăng distinct works. Không claim live integration.

### 8. Changed/new/inherited documents

15existingfiles sửa nội dung/metadata liên quan;1newfile17. Ba existingfiles02business/04actors/06security kế thừa nguyên byte/version1.1 trong release1.2; README ghi rõ. Không viết lại các phần không ảnh hưởng chỉ để đổi version. Không file20/script/config/source. Before/after hashes được toolcheck; số byte cuối lấy từ filesystem sau QA.

### 9. Test/RTM update

Giữ88canonicalTCIDs và priorities82P0/4deferred/1NA/1optional. Reuse19case/variant cho54coverageitems và thêm35variants, thành133total (98R1+35R2). Tất cả NOT_RUN. Catalog gồm14metadata,17manifest,13mode,9integrity và1backpressure item, có parent/ref/effects/HTTP/evidence.

Giữ semantics forward/reverse R10; không gán Spring rules cho NiFi. Current API10/tables11/PIPE2/UI8 và32FR/14NFR không tăng vì proposal. RTM kiểmactualMarkdown trên15nhóm quan hệ, mandatory44/44 và orphan/variant parent/duplicate checks.

### 10. Static QA results — R2

Đã thực hiện read-back strict UTF-8, Markdown/JSON/ID/link checks trên actual files. Core contract3909custom assertions không lỗi; không dùng JSON Schema package. R2 có46routing/metadata truth cases và13mode contract cases đều đạt kỳ vọng trong mô hình bộ nhớ. Kiểm negative RTM mismatch và proposal bị đánhP0 đều bị reject; không sửa file để inject lỗi. Đây không phải NiFi EL compilation hoặc application test execution.

| Check | Result / limitation |
|---|---|
| Files | 19Markdown;15modified+1new+3inheritedunchanged;noextraoutput |
| Canonical registries | 317distinct DF IDs;0undefined/duplicate;32FR/14NFR/27BR/20UC;10API/11tables/2PIPE/8UI/9decisions/6risks |
| Tests | 88roots/133variants;82P0/4deferred/1NA/1optional;allNOT_RUN |
| RTM | 15bidirectional comparisons;forward-only0/reverse-only0;44/44mandatory;37legacyR1mappingsgiữ |
| NiFi | 18instances/10types/2PG;46STATIC_LOGICcases;EL/runtimeNOT_RUN |
| API modes | 13custommodechecks gồmforbiddenheader/body/key/size/seq0;core3909assertionsgiữ;MCkhôngpersistentreceipt/state |
| Dataset core | 11CSV+9JSON=20;12valid/4dup/4invalid;selected5works/10evidence/0attachment;0UTH47leak |
| Dataset expansion | 21source records→20valid/1invalid,1unmatched;19links/5works→selected4/17;proposedschema |
| Markdown / JSON / Mermaid | Tables/fences/28JSONblocks syntaxvalid;25Mermaidblocks structure-reviewed;parser/renderNOT_VERIFIED;exactfinaltable/link/bytecounts từfilesystemchat |
| Links | 21unique local targets tồn tại:19package docs và2workspaceexternalreferences;URLsclassifiedofficialkhôngnghĩahealthcheckedmọiURL |
| Sensitive data | 8patternfamilies+manualreview;0secretfindings. Localworkspacepaths vàsyntheticnames còn trongdocs;khôngclaimregexchứngminhhếtrủiro |
| Protected / Git checkpoint | 40/40historicalhashesgiữ;feature/utb-dataflow/HEADbaseline;59untracked,0tracked/staged/unstagedchanges |
| R12 note | Correct17hnet/113hR1/100htarget/13hdifference;EST0060.5hALLOCATION_UNRESOLVED,ghiLOWfindingđểreview |

QA đã phát hiện và sửa một reference16processor cũ trong architecture, RAW202expectation cũ và READMEcapacitydecision pending. Các nội dung R1sai+15h giữ dướiHISTORICAL với erratumR2; không là currentarithmetic. Version1.1 ở3tài liệu nguyênbyte làinheritance cóchủđích. Không metadata/runtimeproofgiảđểđạtPASS.

### 11. Official references và runtime remaining

Truy cập23/12/2026; NiFi component reference2.13.0, installedUNKNOWN. Đối chiếu official EvaluateJsonPath/RouteOnAttribute/UpdateAttribute/SplitRecord/InvokeHTTP/RetryFlowFile/EL. Apache main route() bổ sung bằng chứng3xxNoRetry, không thay pin installed release. Document17 ghi official URL/version/date/conclusion/limits choGitHub/Jira/POI/NiFiAdmin. Không business API calls, token hoặc AI worktree read.

GateA kiểm EL/regex/property/ports/headercase, nativeReaderWriter, limits/EMPTY/21rows,202/3xx/409/429, staleACK/counter,3attempts/restart/backpressure/resources. GateB kiểm UTBledger/fencing/currentauthority/TTL/atomicwriter/colonroute/manualedit/revoke. Runtime assumptions vẫn NEEDS_RUNTIME_VERIFICATION; không hạ acceptance.

### 12. Safety, packaging handoff và readiness

R2 chỉ sửa whitelist và tạo doc17;02/04/06 giữ nguyên byte. Protected historical inputs40 phải giữ nguyên; Git chỉ read-only tạiDataFlow. AIwrites/applicationwrites/Gitmutations đều0 theo lịch sử thao tác. Final safety kiểm hash/Git/path trước freeze.

Sau R2QA, freeze19sourcefiles. R2.1 chỉ read QA và ZIP tại D:/HKDN-TTTV-UTH/outputs/UTB_DataFlow/G0.4B, không sửa19nguồn hoặc tạoZIPtrongrepo. ZIPchecksum chỉ chat. Nếu packaging QA phát hiện finding mới thì báo nguyên trạng, không sửa âm thầm. References ngoài ZIP gồmR1,DiscoveryAIaudit vàofficialURLs; không đóng gói thêm file.

Independent re-review và final user approval vẫn PENDING. Có thể chuyển sang planning sau review theo nhiệm vụ riêng; chưa G0.4C/implementation/deploy. Expansion cần duyệt; DF-DEC-009 không hỏi lại.

### R2 final status — self-audit, independent review pending

| Field | Value |
|---|---|
| G04B_R2_STATUS | DOCUMENTATION_PASS_STATIC_WITH_RECORDED_LIMITATION |
| R03_METADATA_VALIDATION / MANIFEST_ROUTING / API_CONTRACT | STATIC_DESIGN_CORRECTED / STATIC_DESIGN_CORRECTED / CONSISTENT_STATIC |
| R12_ESTIMATION_CORRECTION | ARITHMETIC_CORRECTED;ALLOCATION_UNRESOLVED0.5h |
| DF_DEC_009 | USER_CONFIRMED_OPTION_B;100htarget;noP0cut |
| DOCUMENTATION_VERSION / FILE_COUNT | 1.2release /19 (3inheritedfilesv1.1) |
| NIFI_STATIC_DESIGN / RUNTIME | STATIC_LOGIC_VERIFIED / NOT_RUN |
| API / DATABASE_DESIGN_CONSISTENCY | PASS_STATIC / PASS_STATIC;runtimeconditionsremain |
| RTM / P0_REQUIREMENT_TEST_MAPPING | BIDIRECTIONAL_MATCH /44of44mandatory |
| TEST_EXECUTION | NOT_RUN |
| PRACTICAL_EXPANSION_ASSESSMENT | COMPLETED_PROPOSAL_ONLY;needsapproval |
| AI_SOURCE_WRITES / APPLICATION_SOURCE_CHANGES / GIT_MUTATIONS | 0 /0 /0 |
| READY_FOR_INDEPENDENT_RE_REVIEW | YES_FOR_PACKAGE_AFTER_FREEZE_QA |
| INDEPENDENT_RE_REVIEW / FINAL_USER_APPROVAL | PENDING /PENDING |
| READY_FOR_G04C_PLANNING | INPUT_PREPARED;noexecution |
| G04C_EXECUTION / APPLICATION_IMPLEMENTATION | NOT_STARTED /NOT_STARTED |

## HISTORICAL G0.4B-R1 v1.1 — không là trạng thái hiện hành

Giữ nguyên các số liệu và reported errors để đối chiếu. Hai dòngdelta+15h đã được R2 đính chính+17h; pendingcapacitydecision cũ được thay bởi USER_CONFIRMED_OPTION_B. Phần dưới không tự trở thành quyết định/QA hiện hành.

### 1. Executive audit result — v1.1

Bộ G0.4B v1.1 xử lý 12 phản biện ở cấp đặc tả và giữ nguyên 8 quyết định sản phẩm. QA tài liệu dùng read-back và kiểm tra tĩnh; runtime/application tests vẫn NOT_RUN. G0.4C và implementation chưa bắt đầu.

Phạm vi: 3 API families/10 operations, 11 logical DF tables/0 bảng UTB mới có điều kiện, 2 PG, 16 processor instances thuộc 10 loại, 1 trang desktop/3 khu vực/8 components/12 actions. Revised expected 113 giờ vượt capacity 100 giờ; DF-DEC-009 cần xử lý khi planning.

| G0.4B-R1 batch | Kết quả |
|---|---|
| 0 — Preflight/preservation | PASS; baseline/paths/40protectedinputs |
| 1 — Review disposition/corrections | PASS_STATIC;12/12ACCEPTED |
| 2 — Cross-document review | PASS_STATIC; API/DB/security/UI/scenarios |
| 3 — Test hardening | PASS_STATIC;88TC+98variants;executionNOT_RUN |
| 4 — Static QA | PASS_STATIC; contract/dataset/ID/RTM; Mermaid parser/render chưa xác minh |
| 5 — Version/audit | PASS;18filesv1.1, historical checkpoint giữ nguyên |
| 6 — Worktree safety | PASS theo hash/Git checkpoint; no writes ngoài whitelist |

### 2. Baseline reference và preflight

Khảo sát ngày 23/12/2026, Asia/Bangkok. Worktree D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow; branch feature/utb-dataflow; HEAD e5b2cc25ab62a050882fee15291412c9a5ab6f0f.

18 Markdown đầu phiên có tổng 385632 byte, aggregate ca61fda781a9955891cbdd8071e8b477a03190662c9b53d9dc2eb3ec2dceea96 khớp v1.0; tính trên 576 byte binary digests, không nối hex. Không content/EOL drift. Git: 58 untracked, 0 tracked/staged/unstaged changes. Ancestors và whitelist không reparse; 40 protected inputs khớp manifest.

Authorization từ direct prompt G0.4B-R1; independent review là dữ liệu phản biện. Không đọc/Git AI. Tái sử dụng source selections v1.0 còn hợp lệ; hash OperationLedger kiểm lại khớp AE586F226CB90C40A18333B676B3CC3832B133C4755712450DB35653928A7D72. Lines 23–26/54–55/85–109 chứng minh local transaction/unique ledger; scoped read adapter/fencing mới chưa triển khai.

### 3. G0.4B-R1 — Independent Review Disposition Register

Before evidence dùng fileprefix00–16 và sốdòng trênv1.0 đã hashmatch, không giả sốdòngv1.1 chưaổnđịnh. Mỗi finding được đối chiếu before-source và cross-documentimpact trướcACCEPTED; R12 planningrisk cóước lượng giả định,không giảtimesheet.

| Review ID / severity | Original finding / before evidence | Root cause | Disposition / corrective decision | Affected documents |
|---|---|---|---|---|
| R01 / HIGH | 13 downstream dùng scheduling đã gỡ; 09:93–105; 05:29 | Dùng reference NiFi cũ khi mô tả NiFi2 | ACCEPTED — Timer driven5s/0s,1task; exact runtime pin tạiGateA | [05_SYSTEM_ARCHITECTURE.md](05_SYSTEM_ARCHITECTURE.md), [09_NIFI_PIPELINE_SPECIFICATION.md](09_NIFI_PIPELINE_SPECIFICATION.md), [14_TEST_SPECIFICATION_AND_ACCEPTANCE.md](14_TEST_SPECIFICATION_AND_ACCEPTANCE.md) |
| R02 / HIGH | Chia full snapshot201→200+1 có thể mất active; 13:27; 08:291; 10:56/299 | Thông báo chunk/file không phân biệt full-week semantics | ACCEPTED — Reject>200/2MiB; generation/coverage/producer ordering rõ | [08_DATABASE_ERD_AND_DATA_DICTIONARY.md](08_DATABASE_ERD_AND_DATA_DICTIONARY.md), [10_DATA_QUALITY_AND_RECONCILIATION.md](10_DATA_QUALITY_AND_RECONCILIATION.md), [13_ERROR_HANDLING_AUDIT_AND_RECOVERY.md](13_ERROR_HANDLING_AUDIT_AND_RECOVERY.md), [14_TEST_SPECIFICATION_AND_ACCEPTANCE.md](14_TEST_SPECIFICATION_AND_ACCEPTANCE.md) |
| R03 / HIGH | ValidateRecord tách record làm lệch20+1; 09:114–118/139; 07:861–863 | Nhầm record validation với atomic transport validation | ACCEPTED — 007whole-array backend010guard trước006; thêm016,không filter | [07_REST_API_CONTRACTS.md](07_REST_API_CONTRACTS.md), [09_NIFI_PIPELINE_SPECIFICATION.md](09_NIFI_PIPELINE_SPECIFICATION.md), [14_TEST_SPECIFICATION_AND_ACCEPTANCE.md](14_TEST_SPECIFICATION_AND_ACCEPTANCE.md) |
| R04 / HIGH | 4xx terminal nhưng TC yêu cầu409/429retry; 09:113/119; 13:50/110; 14:187 | Policy client-specific chưa chốt | ACCEPTED — P0noauto409/429;3attempt/unit; ACK/reuse/counterrõ | [07_REST_API_CONTRACTS.md](07_REST_API_CONTRACTS.md), [09_NIFI_PIPELINE_SPECIFICATION.md](09_NIFI_PIPELINE_SPECIFICATION.md), [13_ERROR_HANDLING_AUDIT_AND_RECOVERY.md](13_ERROR_HANDLING_AUDIT_AND_RECOVERY.md), [14_TEST_SPECIFICATION_AND_ACCEPTANCE.md](14_TEST_SPECIFICATION_AND_ACCEPTANCE.md) |
| R05 / HIGH | UNMATCHED EXCLUDE chưa có persistence; 04:181; 07:46–49; 08:169/197–199 | Gắn selection vào link bắt buộcworkId | ACCEPTED — Result identity +typed snapshot decision events, ROOT-CAS và DECISION_ONLY checkpoint khi0selected works | [04_ACTORS_PERMISSIONS_AND_USE_CASES.md](04_ACTORS_PERMISSIONS_AND_USE_CASES.md), [07_REST_API_CONTRACTS.md](07_REST_API_CONTRACTS.md), [08_DATABASE_ERD_AND_DATA_DICTIONARY.md](08_DATABASE_ERD_AND_DATA_DICTIONARY.md), [10_DATA_QUALITY_AND_RECONCILIATION.md](10_DATA_QUALITY_AND_RECONCILIATION.md), [12_DESKTOP_UI_UX_SPECIFICATION.md](12_DESKTOP_UI_UX_SPECIFICATION.md), [14_TEST_SPECIFICATION_AND_ACCEPTANCE.md](14_TEST_SPECIFICATION_AND_ACCEPTANCE.md), [15_REQUIREMENTS_TRACEABILITY_MATRIX.md](15_REQUIREMENTS_TRACEABILITY_MATRIX.md) |
| R06 / HIGH | Difficulties tự lộUTH-47/reason excluded; 10:282–312; 12:42; 14:221 | Projection chưa có privacy/template rule | ACCEPTED — Projection-v1selected only;3fields deterministic/no private reason | [07_REST_API_CONTRACTS.md](07_REST_API_CONTRACTS.md), [10_DATA_QUALITY_AND_RECONCILIATION.md](10_DATA_QUALITY_AND_RECONCILIATION.md), [11_REPORT_SNAPSHOT_AND_SYNCHRONIZATION.md](11_REPORT_SNAPSHOT_AND_SYNCHRONIZATION.md), [12_DESKTOP_UI_UX_SPECIFICATION.md](12_DESKTOP_UI_UX_SPECIFICATION.md), [14_TEST_SPECIFICATION_AND_ACCEPTANCE.md](14_TEST_SPECIFICATION_AND_ACCEPTANCE.md) |
| R07 / MEDIUM | Refresh DTO/examples thiếucomparison/historyComplete; 07:56–57/325–353; 11:104 | Contract dictionary và examples khácnguồn | ACCEPTED — Onecanonical DTO,phântrục,beforeRevisionNo trên004 | [07_REST_API_CONTRACTS.md](07_REST_API_CONTRACTS.md), [11_REPORT_SNAPSHOT_AND_SYNCHRONIZATION.md](11_REPORT_SNAPSHOT_AND_SYNCHRONIZATION.md), [12_DESKTOP_UI_UX_SPECIFICATION.md](12_DESKTOP_UI_UX_SPECIFICATION.md), [14_TEST_SPECIFICATION_AND_ACCEPTANCE.md](14_TEST_SPECIFICATION_AND_ACCEPTANCE.md) |
| R08 / MEDIUM | SYNC_FAILURE trướcreport chưa key; 07:59–61/75–82; 08:253–255 | Dùng content observation identity cho command failures | ACCEPTED — FAIL:C/R command/refresh-stage-attempt;latefailure chỉhistory | [07_REST_API_CONTRACTS.md](07_REST_API_CONTRACTS.md), [08_DATABASE_ERD_AND_DATA_DICTIONARY.md](08_DATABASE_ERD_AND_DATA_DICTIONARY.md), [11_REPORT_SNAPSHOT_AND_SYNCHRONIZATION.md](11_REPORT_SNAPSHOT_AND_SYNCHRONIZATION.md), [13_ERROR_HANDLING_AUDIT_AND_RECOVERY.md](13_ERROR_HANDLING_AUDIT_AND_RECOVERY.md), [14_TEST_SPECIFICATION_AND_ACCEPTANCE.md](14_TEST_SPECIFICATION_AND_ACCEPTANCE.md) |
| R09 / HIGH | Đóngtab saureserve làm nút chuyển bị kẹt; 12:61–64; 13:73–77/104–112; 14:131 | Pending không phân biệt effect proof/safe retry | ACCEPTED — Fenced scoped lookup +same-command explicit button +state/recovery matrix | [06_AUTHENTICATION_AND_SECURITY.md](06_AUTHENTICATION_AND_SECURITY.md), [07_REST_API_CONTRACTS.md](07_REST_API_CONTRACTS.md), [08_DATABASE_ERD_AND_DATA_DICTIONARY.md](08_DATABASE_ERD_AND_DATA_DICTIONARY.md), [11_REPORT_SNAPSHOT_AND_SYNCHRONIZATION.md](11_REPORT_SNAPSHOT_AND_SYNCHRONIZATION.md), [12_DESKTOP_UI_UX_SPECIFICATION.md](12_DESKTOP_UI_UX_SPECIFICATION.md), [13_ERROR_HANDLING_AUDIT_AND_RECOVERY.md](13_ERROR_HANDLING_AUDIT_AND_RECOVERY.md), [14_TEST_SPECIFICATION_AND_ACCEPTANCE.md](14_TEST_SPECIFICATION_AND_ACCEPTANCE.md) |
| R10 / MEDIUM | 11FR↔PIPE forward-only; 15:17/23–52/115–116 | Gộp data dependency với direct execution | ACCEPTED — Canonical forward registry;reversegenerated;remove11directedges | [03_SOFTWARE_REQUIREMENTS_SPECIFICATION.md](03_SOFTWARE_REQUIREMENTS_SPECIFICATION.md), [15_REQUIREMENTS_TRACEABILITY_MATRIX.md](15_REQUIREMENTS_TRACEABILITY_MATRIX.md), [16_G04B_DESIGN_AUDIT_RESULT.md](16_G04B_DESIGN_AUDIT_RESULT.md) |
| R11 / MEDIUM | JSON array metadata vs scalar transport; 10:24–28; 09:137–141; 07:62–65 | Emptyarrayfixture che mất native type contract | ACCEPTED — Structured raw-only;scalar projection+raw scoped lookup;rich5rowexample | [07_REST_API_CONTRACTS.md](07_REST_API_CONTRACTS.md), [09_NIFI_PIPELINE_SPECIFICATION.md](09_NIFI_PIPELINE_SPECIFICATION.md), [10_DATA_QUALITY_AND_RECONCILIATION.md](10_DATA_QUALITY_AND_RECONCILIATION.md), [14_TEST_SPECIFICATION_AND_ACCEPTANCE.md](14_TEST_SPECIFICATION_AND_ACCEPTANCE.md) |
| R12 / PLANNING | Gates đòi code chưa có nhưng tính nhưsetup; 01:EST-001–008; 08:272; 14:255–264 | Không tách prerequisite implementation và feasibility acceptance | ACCEPTED — Prerequisite slices EST002–005;gate4h proof window;delta+15h/revised113h | [01_APPROVED_DECISION_BASELINE.md](01_APPROVED_DECISION_BASELINE.md), [14_TEST_SPECIFICATION_AND_ACCEPTANCE.md](14_TEST_SPECIFICATION_AND_ACCEPTANCE.md), [16_G04B_DESIGN_AUDIT_RESULT.md](16_G04B_DESIGN_AUDIT_RESULT.md) |

| Review ID | Affected FR/NFR/BR/UC | Affected API/DB/PIPE/UI | Test scenarios | Static verification | Remaining runtime | Effort impact / final status |
|---|---|---|---|---|---|---|
| R01 | DF-FR-002, DF-FR-003, DF-FR-028 | DF-PIPE-001, DF-PIPE-002, DF-PROC-001, DF-PROC-016 | DF-TC-070 | Scheduling inventory/static docs; 16instances10types | Installed NiFi/NAR/JRE/properties/relationships | Net+0.5h / CLOSED_IN_SPECIFICATION |
| R02 | DF-FR-030, DF-BR-004, DF-BR-005, DF-BR-017 | DF-API-009, DF-DB-003, DF-UI-001 | DF-TC-073 | Không còn hướng dẫn chiafile;14 boundary/ordering variants | Limits/generation races/EMPTY/STALE | Net+1h / CLOSED_IN_SPECIFICATION |
| R03 | DF-FR-005, DF-FR-006, DF-FR-028, DF-NFR-003 | DF-API-010, DF-PIPE-001, DF-PROC-007, DF-PROC-016 | DF-TC-043, DF-TC-070 | Wiring/manifest-check DTO/count/order assertions | NEEDS_GATE_A_VERIFICATION; actual header/ReaderWriter/heap | Net+3h / CLOSED_IN_SPECIFICATION |
| R04 | DF-FR-025, DF-FR-026, DF-BR-024 | DF-API-009, DF-API-010, DF-PROC-014 | DF-TC-022, DF-TC-025, DF-TC-070, DF-TC-076 | HTTP outcome matrix/client ownership disjoint | Actual HTTP count/penalty/restart/lostACK | Net+1h / CLOSED_IN_SPECIFICATION |
| R05 | DF-FR-009, DF-FR-011, DF-FR-014, DF-BR-016, DF-UC-009 | DF-API-002, DF-API-005, DF-API-007, DF-DB-008, DF-UI-004 | DF-TC-053, DF-TC-056, DF-TC-057, DF-TC-060 | Typed event schema/current lookup/version/reimport và decision-only boundary review | CAS race/index/query cost/retention behavior | Net+4h / CLOSED_IN_SPECIFICATION |
| R06 | DF-FR-013, DF-FR-014, DF-BR-019, DF-NFR-005 | DF-API-002, DF-DB-008, DF-UI-005 | DF-TC-056, DF-TC-059, DF-TC-064 | Recompute golden counts/projection privacy assertions | Delivered/native/Mentor content checks | Net+1h / CLOSED_IN_SPECIFICATION |
| R07 | DF-FR-023, DF-FR-024, DF-BR-023 | DF-API-004, DF-DB-011, DF-UI-007 | DF-TC-066 | Required/type/enum/key validator +0/1/20/21page model | Scoped revision reads/races/error adapters | Net+1h / CLOSED_IN_SPECIFICATION |
| R08 | DF-FR-018, DF-FR-023, DF-BR-021 | DF-API-008, DF-DB-011 | DF-TC-065 | Key length/typedanchor/samepayload/stale merge assertions | Unique key TX/conflict/late delivery order | Net+0.5h / CLOSED_IN_SPECIFICATION |
| R09 | DF-FR-018, DF-FR-019, DF-FR-029, DF-NFR-008, DF-UC-019 | DF-API-003, DF-API-004, DF-DB-011, DF-UI-006 | DF-TC-064, DF-TC-082 | Existing Ledger lines23–26/85–109 chứng minh unique/TX, adapter thiết kế có điều kiện | GateBfencedabsence/lock/isolation/authority +outerinnerTX;NOT_RUN | Net+3h / CLOSED_IN_SPECIFICATION |
| R10 | DF-FR-001, DF-FR-007, DF-FR-009, DF-FR-027 | DF-PIPE-001, DF-PIPE-002 | DF-TC-081 | Parse actual forward/reverse sets for allrelations | Không runtime coverage claim | Net+0.5h / CLOSED_IN_SPECIFICATION |
| R11 | DF-FR-003, DF-FR-006, DF-BR-007, DF-NFR-003 | DF-API-009, DF-API-010, DF-DB-004 | DF-TC-045 | Native fieldpresence/type/locator/reference static checks | NiFi reader/writer native preservation/retry onrealstack | Net+1.5h / CLOSED_IN_SPECIFICATION |
| R12 | DF-NFR-007, DF-NFR-014, DF-DEC-009 | DF-API-009, DF-API-010, DF-API-003 | DF-TC-063, DF-TC-069, DF-TC-081 | Arithmetic96+17=113;baseline100,contingency12no doublecount | RuntimegatesINCONCLUSIVE nếuthiếuevidence;actualUNKNOWN | Tổng+17h;actualUNKNOWN / CLOSED_IN_SPECIFICATION |

### 4. Documents changed

Cả 18 whitelist files đồng bộ version 1.1. Sửa phần kỹ thuật liên quan và giữ tài liệu lịch sử; không viết lại toàn bộ bộ đặc tả. SHA-256 đầu/cuối so sánh theo raw bytes, kể cả file untracked. Không file thứ 19/script/backup/ZIP; không tự nhúng checksum của audit vào chính nó.

### 5. Before/after correction matrix

| Review | Before → After |
|---|---|
| R01 | 13 downstream dùng scheduling đã gỡ → Timer driven5s/0s,1task; exact runtime pin tạiGateA |
| R02 | Chia full snapshot201→200+1 có thể mất active → Reject>200/2MiB; generation/coverage/producer ordering rõ |
| R03 | ValidateRecord tách record làm lệch20+1 → 007whole-array backend010guard trước006; thêm016,không filter |
| R04 | 4xx terminal nhưng TC yêu cầu409/429retry → P0noauto409/429;3attempt/unit; ACK/reuse/counterrõ |
| R05 | UNMATCHED EXCLUDE chưa có persistence → Result identity +typed immutable snapshot decision events,ROOT-CAS |
| R06 | Difficulties tự lộUTH-47/reason excluded → Projection-v1selected only;3fields deterministic/no private reason |
| R07 | Refresh DTO/examples thiếucomparison/historyComplete → Onecanonical DTO,phântrục,beforeRevisionNo trên004 |
| R08 | SYNC_FAILURE trướcreport chưa key → FAIL:C/R command/refresh-stage-attempt;latefailure chỉhistory |
| R09 | Đóngtab saureserve làm nút chuyển bị kẹt → Fenced scoped lookup +same-command explicit button +state/recovery matrix |
| R10 | 11FR↔PIPE forward-only → Canonical forward registry;reversegenerated;remove11directedges |
| R11 | JSON array metadata vs scalar transport → Structured raw-only;scalar projection+raw scoped lookup;rich5rowexample |
| R12 | Gates đòi code chưa có nhưng tính nhưsetup → Prerequisite slices EST002–005;gate4h proof window;delta+15h/revised113h |

### 6. API contract consistency

Giữ 10 method/path. MANIFEST_CHECK là header mode validation-only của010 chưa triển khai, default CHUNK giữ tương thích; không endpoint/table/permission mới. Guard không ghi business effect/chunk receipt/counter; phí một call/file đã estimate.

Refresh004 có canonical DTO, states độc lập và pagination trên cùng endpoint. Observation008 có key theo discriminator; lexical JSON dùng native raw authority. Custom static checks kiểm required/unexpected fields, types, enums, nullability, IDs, bindings, states và counters. Authorization/transaction semantics là MANUAL_REVIEW; không gọi đây là JSON Schema library hoặc runtime validation.

### 7. Database integrity review

Giữ 11 logical tables. Typed snapshot decision history/ROOT lock/CAS xử lý UNMATCHED mà không fake work hoặc sửa immutable result. work_evidence.work_id vẫn NOT NULL; selection cache không là authority.

Đã phân biệt FK/UQ/generated columns/local CHECK với application checks trong transaction. Không CHECK subquery cross-row/table. Manifest receipts/counters và current decisions cần query dưới lock. Late failure không làm lùi delivery/current proof. Exact MySQL version/index/query plan/isolation/existing UTB schema vẫn cần runtime verification.

### 8. NiFi feasibility review

Timerdriven5sListFile/0sdownstream/task1if supported;16instances10types2PG.007InvokeHTTPguard trước006;ValidateRecordremoved vìper-recordrouting. RAWResponse005,guardOriginal007,CHUNKOriginal011/ACK4096 vàbounded014routesđượcđặc tả. Noauto409/429;3attempts/unit;ReuseFail vàclearACK/retryUUIDchỉunitmới.5×200=1000,50CHUNKdeliveries/receipts+5PREPAREriêng,+5guardcalls khôngreceipts;threshold3FF/128KiBchưabenchmark.

Officialdocs đãtra cứu23/12/2026: [NIFI-11813](https://issues.apache.org/jira/browse/NIFI-11813), [scheduling](https://nifi.apache.org/nifi-docs/user-guide.html), [ValidateRecord](https://nifi.apache.org/components/org.apache.nifi.processors.standard.ValidateRecord/), [InvokeHTTP](https://nifi.apache.org/components/org.apache.nifi.processors.standard.InvokeHTTP/), [SplitRecord](https://nifi.apache.org/components/org.apache.nifi.processors.standard.SplitRecord/), [RetryFlowFile](https://nifi.apache.org/components/org.apache.nifi.processors.standard.RetryFlowFile/). InstalledNiFi/NAR/JREUNKNOWN; runtimeNOT_RUN.

### 9. Security/privacy review

Một UTB session/CSRF hiện hữu; current actor/case/term/school/enterprise/assignment kiểm trước read và sau HTTP, ngay trước writer/ledger replay. Service principals và route/connection allowlists riêng, không cookie forwarding/admin fallback.

Raw/native data chỉ DF theo quyền; wrong-subject values redacted khỏi UI/audit/log/attributes/report. Exclusion reason không tự công khai. Metadata retention giữ current decision/pending command proof; raw expiry không reset version/key. Security tests NOT_RUN.

### 10. UI action và recovery review

Giữ 1 page/3 areas/8 components/12 actions. Nút chuyển dùng lại ở chế độ thử lệnh cũ khi có fenced NOT_COMMITTED proof và còn quyền/TTL/budget. IN_PROGRESS/UNVERIFIED/EXPIRED chỉ cho reconcile hoặc mở native report. SELECT thường không có ledger row không là proof chưa commit.

Recovery không phụ thuộc browser storage. Loading/success/error/empty/stale/permission-denied có đường xử lý; lỗi không reload toàn trang hoặc mất proposal. Không thêm operator console/NiFi UI cho SV. Browser execution NOT_RUN.

### 11. Dataset recalculation

Đã parse CSV/JSON nhúng thực tế: 11CSV+9JSON=20 occurrences; 12valid source versions, 4duplicates, 4invalid; 6works/12links; 2flags trong1conflict group. Chọn W42=IN_PROGRESS, loại W47 còn5works/10evidence, 2excluded-valid và0UTBattachments.

Duplicates: J42/J43/T42/T44. Invalid: J48 sai ngày, J49 thiếu workRef, J50 sai subject, T48 unknown account. Projection tính lại khớp từng field golden, cả ba strings không chứa UTH-47/private reason. Native JSON fixture5rows ở API là dataset riêng. Đây là phép tính tài liệu, không kết quả ingest runtime.

### 12. Test coverage recalculation

Giữ 88 canonical TC IDs: 82 P0_REQUIRED, 4 DEFERRED, 1 NOT_APPLICABLE, 1 P1_OPTIONAL. Thêm 98 local variants, không renumber/new root TC. Tất cả NOT_RUN. 30 P0 FR +14 NFR có mandatory test mapping; 37 historical R1 scenarios còn traceable. Design coverage không là tỷ lệ test đạt.

### 13. RTM bidirectional consistency

Đã parse actual Markdown forward/reverse và kiểm set differences trên15nhóm quan hệ. Forward-only=0; reverse-only=0. FR↔PIPE còn18direct pairs sau khi bỏ11cặp DATA_DEPENDENCY gán nhầm. BO↔UR,UR↔FR,FR↔BR/UC/API/DB/PIPE/UI/TC,NFR↔TC vàAPI/UI/PIPE↔TC khớp semantics.

314 distinct DF IDs, tăng2 do DF-PROC-016 và DF-DEC-009. Không undefined ID/duplicate canonical definition/P0 requirement thiếu mandatory mapping. Test declaration↔RTM kiểm riêng, không dùng44/44 để suy các quan hệ khác đúng.

### 14. Mermaid verification limitations

23 Mermaid blocks được kiểm cấu trúc thủ công: node/participant references, labels, relationships, state transitions, terminal/error paths và khớp văn bản. Không có mmdc/mermaid-cli; không cài thêm.

MERMAID_STRUCTURE_REVIEWED; MERMAID_PARSER_NOT_VERIFIED; MERMAID_RENDER_NOT_VERIFIED. Không báo parser/render PASS.

### 15. Static QA execution evidence

Đã thực hiện PowerShell read-back strict UTF-8 và JavaScript checks trong bộ nhớ; không lưu script/package/artifact. Bộ kiểm tra parse Markdown tables/fences/JSON, canonical IDs/ranges/links, dataset và actual RTM forward/reverse sets. Các lần sửa sau QA đều được read-back và kiểm lại trước khi kết thúc.

| Check | Kết quả / giới hạn |
|---|---|
| File/UTF-8 | 18 whitelist Markdown, không rỗng; version1.1, strict UTF-8; không replacement character/mojibake pattern |
| Markdown/JSON | Bảng đúng số cột, fences đóng;26JSON blocks parse được; số bảng/link/kích thước cuối phiên lấy trực tiếp từ filesystem và báo ở chat |
| API semantic examples | 24JSON blocks ở API,3909custom static assertions; required/unexpected keys, type/enum/nullability, ID/binding, projection chain, receipt counters và native references. Không dùng JSON Schema library; authorization/TX semantics MANUAL_REVIEW |
| Validator negative controls | 5/5 lỗi tài liệu giả lập bị bắt: thiếu historyComplete, thêm top-level status, comparison enum sai, ordinal trùng và structured array lọt scalar wire. Chỉ sửa bản sao trong bộ nhớ, không application tests |
| Dataset | Parse actual golden CSV/JSON;20=12+4+4;5selectedworks/10evidence; projection khớp3strings+[];0excluded-content leak |
| RTM | 15set comparisons, forward-only0/reverse-only0;44/44P0 requirements có mandatory TC;37historical R1 mappings còn |
| Canonical IDs | 314definitions/0undefined/0duplicate; +DF-PROC-016/+DF-DEC-009 giải thích được;98local variants unique(parent,Vxx) |
| Internal links | 19unique targets tồn tại, gồm18whitelist files và G04A_R1.md ở thư mục lịch sử; không giả R1 nằm trong gói18file |
| Mermaid | 23blocks, structure reviewed; parser/render NOT_VERIFIED, không cài thêm |
| Sensitive data | Pattern scan và manual review trên18outputs; không private key/token/cookie/password thật hoặc raw PII thật. Không đọc secret files để kiểm |
| NiFi static | 16instances/10types/2PG, scheduling/relationship/ACK/retry/guard lanes nhất quán ở mức design; runtime NEEDS_GATE_A_VERIFICATION |
| Effort | 96+17=113;100−113=−13; contingency12 tính một lần; actualUNKNOWN |

QA đã phát hiện và sửa ba table cells có dấu pipe chưa escape, thiếu currentSelection/decisions trong một số JSON examples, projection wire chưa đồng nhất template mới và thiếu FR004 trong API010 FR mapping. Các vấn đề bổ sung thuộc consistency của sửa đổi R1, không đổi phạm vi sản phẩm. Không tuyên bố runtime PASS từ các kiểm tra này.

### 16. Effort delta — estimates, không actual

Historical baseline96h/capacity100h/contingency12/slack4. Added/reused/replaced là ước lượng thực thi sau này, không phải giờ viết tài liệu đã đo. Reused work đã nằm trong baseline package; removed là công việc thiết kế cũ được thay thế, không cắt acceptance.

| Review | Original allocation | Added h | Reused baseline h | Removed/replaced h | Net delta h | Confidence / runtime dependency |
|---|---|---|---|---|---|---|
| R01 | EST-003 | 0.5 | 0 | 0 | 0.5 | LOW; Config/scheduling verification; GateA/B/QA |
| R02 | EST-003 | 1.5 | 0.5 | 0 | 1 | LOW; Generation/state/limit tests; GateA/B/QA |
| R03 | EST-003 | 5 | 1 | 1 | 3 | LOW; Whole-array guard, initializer, ACK modes; GateA/B/QA |
| R04 | EST-003/002 | 2 | 0.5 | 0.5 | 1 | LOW; Client routing policy and variants; GateA/B/QA |
| R05 | EST-004 | 5 | 1 | 0 | 4 | LOW; Decision events lookup/CAS/reload; GateA/B/QA |
| R06 | EST-004 | 1.5 | 0.5 | 0 | 1 | LOW; Deterministic projection/privacy; GateA/B/QA |
| R07 | EST-005 | 2 | 0.5 | 0.5 | 1 | LOW; Refresh DTO/page selectors; GateA/B/QA |
| R08 | EST-005 | 1 | 0.5 | 0 | 0.5 | LOW; Failure key/discriminator; GateA/B/QA |
| R09 | EST-005/002 | 4 | 1 | 0 | 3 | LOW; Fenced read and command recovery; GateA/B/QA |
| R10 | EST-006 | 0.5 | 0 | 0 | 0.5 | LOW; RTM registries/checks; GateA/B/QA |
| R11 | EST-003/004 | 2.5 | 0.5 | 0.5 | 1.5 | LOW; Native authority and rich fixture; GateA/B/QA |

Added25.5−reuse6−replaced2.5=net17h. Baseline96+17=113h; range107–124h (net11–28), confidence LOW, actual UNKNOWN. Contingency12 đã nằm trong113; available slack=−13h. Schedule risk HIGH; chưa đủ căn cứ cam kết10ngày.

| Package | Original h | Net delta h | Revised h | Allocation note |
|---|---|---|---|---|
| EST-001 | 14 | 0 | 14 | Planning4+setup2+gates8; prerequisite code không tính gate |
| EST-002 | 12 | 1 | 13 | Auth/gateway reusable slice |
| EST-003 | 16 | 6 | 22 | Raw/manifest guard/receipt/NiFi/native JSON |
| EST-004 | 12 | 5 | 17 | Selection lookup/CAS/projection/UI |
| EST-005 | 12 | 4 | 16 | Fencedrecovery/RefreshDTO/failurekeys |
| EST-006 | 12 | 1 | 13 | Parameterizedvariants/RTMregressionQA,khôngbỏnegativeassertions |
| EST-007 | 6 | 0 | 6 | Docs4/rehearsal2 |
| EST-008 | 12 | 0 | 12 | Contingencyincludedonce |
| Total | 96 | 17 | 113 | Capacity100;13over,actualUNKNOWN |

Feasibility spike, minimal PoC, reusable/full implementation, integration acceptance và regression QA được phân biệt ở test spec. Cut line chỉ là đề xuất: trước hết loại phần trang trí/console ngoàiP0 (đã không estimate nên chưa có giờ tiết kiệm); nếu vẫn giữ100h thì cân nhắc hoãn UPDATE_DRAFT hoặc nguồnJSON **chỉ sau khi người dùng duyệt đổi baseline**, ước giảm4–6h/mục, còn uncertainty và không bảo đảm vừa100h. Không cắt access control, integrity, idempotency, recovery hoặc QA. Khuyến nghị re-estimate sau gate và xử lý DF-DEC-009; chưa áp dụng thay đổi nào.

### 17. Gate A revised requirements

Gate A là cửa sổ feasibility 4h sau dependencies setup. Raw009/manifest010/chunk receipt code tối thiểu từEST-003; auth subset từEST-002. Prerequisite ước6–9h nằm trong EST-003=22h và EST-002=13h, không cộng thêm hoặc tính vào4h gate.

Minimum evidence: installed versions, 2sources/21rows, bad transport/business row, headers/Reader-Writer/schema, retry/lostACK và resources. PASS khi đủ bằng chứng hẹp; thiếu code/time/runtime là INCONCLUSIVE; incompatibility/loss là FAIL/REPLAN. Full back pressure/matrix/browser acceptance vẫn ở finalQA.

### 18. Gate B revised requirements

Gate B là cửa sổ feasibility 4h sau minimal gateway/auth EST-002 và ledger-read/fencing/outer-writer/command-mirror EST-005. Prerequisite ước6–10h nằm trong EST-002=13h và EST-005=16h; auth dùng chung không tính hai lần.

Minimum evidence: HTTP thật/current authority, outer+inner ledger/writer atomicity, đóng tab sau reserve, fenced absence hoặc fail closed, lostACK/manual-edit/revoke. Thiếu index/isolation/adapter proof là INCONCLUSIVE và block safe retry; cần bảng/API ngoài baseline thì CHANGE_REQUEST_REQUIRED. Không yêu cầu full product trước gate hoặc hạ final acceptance.

### 19. Remaining blockers và risks

Không có blocker truy cập nguồn/ghi tài liệu. Runtime risks còn lại: installed compatibility/resources/heap16MiB, header mapping, native type/Reader-Writer, decision lookup/index, ledger fencing/authority/TTL, DB constraints/colon route. Safe retry fail closed nếu Gate B chưa đủ proof.

Estimate113>capacity100, actualUNKNOWN; DF-DEC-009 cần planning decision. Sáu risk IDs v1.0 giữ nghĩa ở historical checkpoint; chưa chạy gate để đóng risk.

### 20. Protected input verification

Preflight và checkpoint23/12/2026 14:43:54+07:00: 40/40protected inputs không drift; G04A_R1.md và ZIP G0.4A đúng expected hashes. Manifest giữ nguyên ở historical checkpoint.

Git trước/sau checkpoint: feature/utb-dataflow, HEAD e5b2cc25ab62a050882fee15291412c9a5ab6f0f, 58untracked và0tracked/staged/unstaged changes. Chỉ whitelist18 được ghi bởi tác vụ; content hashes chứng minh untracked docs đã sửa. Không kiểm toàn AI worktree; chỉ xác nhận AI source writes by this task=0.

### 21. G0.4C planning handoff — chưa thực hiện

Đọc v1.1,12dispositions,canonical API/DB/NiFi/recovery,tests/RTM và gate prerequisites. Planning cần xử lý DF-DEC-009,actual timesheet nếu có,prerequisite allocation/resources; không dùng96h như revised estimate.

Đây là đầu vào planning, không tạo lịch từng ngày/roadmap mới/file G0.4C. Dừng sau R1 để independent re-review; chưa implementation.

### 22. Final verdict — current v1.1

| Field | Value |
|---|---|
| G04B_R1_STATUS | DOCUMENTATION_PASS; pending independent re-review |
| SPECIFICATION_VERSION | 1.1 |
| INDEPENDENT_REVIEW_FINDINGS | 12 |
| ACCEPTED / PARTIALLY_ACCEPTED / REJECTED_WITH_EVIDENCE | 12 /0 /0 |
| BLOCKED / CHANGE_REQUEST_REQUIRED (finding dispositions) | 0 /0 |
| HIGH_FINDINGS_UNRESOLVED / MEDIUM_FINDINGS_UNRESOLVED | 0 /0 ở cấp design; runtime assumptions chưa chạy |
| DOCUMENTATION_QA | PASS_STATIC; Mermaid parser/render chưa xác minh |
| API_CONTRACT_CONSISTENCY / DATABASE_DESIGN_CONSISTENCY | PASS_STATIC / PASS_STATIC |
| NIFI_STATIC_DESIGN / NIFI_RUNTIME_VERIFICATION | PASS_STATIC / NOT_RUN |
| UI_RECOVERY_DESIGN / REPORT_PROJECTION_DESIGN | PASS_STATIC / PASS_STATIC |
| RTM_BIDIRECTIONAL_CONSISTENCY | PASS_STATIC, forward-only0/reverse-only0 |
| P0_REQUIREMENT_TEST_MAPPING | 44/44 mandatory mappings |
| TEST_EXECUTION | NOT_RUN;88scenarios+98localvariants |
| MERMAID_VERIFICATION | STRUCTURE_REVIEWED; PARSER_NOT_VERIFIED; RENDER_NOT_VERIFIED |
| BASELINE_CAPACITY_HOURS / BASELINE_EXPECTED_HOURS | 100 /96 |
| REVISED_EXPECTED_HOURS / ACTUAL_EFFORT_HOURS | 113 (107–124,LOW confidence) / UNKNOWN |
| ADDITIONAL_USER_DECISIONS | 1:DF-DEC-009 về capacity/scope khi planning;8approved decisions không hỏi lại |
| PROTECTED_INPUTS | 40/40 hashes preserved; final safety checkpoint ghi tại mục20 |
| AI_SOURCE_WRITES_BY_THIS_TASK / APPLICATION_SOURCE_CHANGES / GIT_MUTATIONS | 0 /0 /0 |
| READY_FOR_INDEPENDENT_RE_REVIEW | YES |
| READY_FOR_G04C_PLANNING | YES_WITH_CAPACITY_DECISION; planning cần DF-DEC-009 và runtime gate inputs |
| G04C_EXECUTION / APPLICATION_IMPLEMENTATION | NOT_STARTED / NOT_STARTED |

Documentation PASS không đồng nghĩa runtime PASS hoặc cam kết10ngày. Không tự thực hiện G0.4C, source/flow/migration, ZIP, commit/push/merge/deploy. Dừng cho independent re-review.

Ghi chú lịch sử v1.0 ở trên giữ nguyên. Correction bổ sung trước khi đóng R1: DECISION_ONLY checkpoint cho phép lưu quyết định khi không có selected work, không tạo projection/report giả;98localvariants. R05 added effort5−reuse1=net4h thay net2h, tổng delta17h, revised113h (107–124), contingency12 giữ nguyên. Đây là clarifying persistence trong11bảng/10operations, không phạm vi sản phẩm mới. Cần GateA/B/QA xác minh discriminator/null constraints và UI no-handoff. Refresh UNVERIFIED giữ historyComplete=false/nextBeforeRevisionNo=null khi chưa đọc được source, không tuyên bố quét hết history.

### Historical v1.0 checkpoint — không phải kết quả hiện hành

Phần dưới giữ nguyênnội dungv1.0 đểđối chiếulịch sử. Số312IDs/15processors/96h/QApassởđây **không phải** sốv1.1. Headingđượclùimộtcấp; khôngsửagiátrịmanifest/fingerprint.

### 1. Executive verdict và baseline

Bộ 18 Markdown đã có nội dung SPECIFIED, dựa trên 8 quyết định USER_CONFIRMED mới nhất. 30 P0 FR, 2 deferred FR và 14 NFR được đặc tả; không biến product approval thành document acceptance hoặc runtime PASS. Chưa G0.4C/G1, chưa runtime spike.

Worktree/root: D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow. Branch trước/sau feature/utb-dataflow; HEAD trước/sau e5b2cc25ab62a050882fee15291412c9a5ab6f0f. R1 input đúng fingerprint 62368ACD6E277A9EE904814163CA8D1B9327F53EAB9F063C2C5281EBDFE36699 và size 164022 bytes lịch sử. Không chỉnh input.

### 2. Batch status

| Batch | Work | Status / limitation |
|---|---|---|
| 0 | Preflight/input integrity/output ancestors | COMPLETED |
| 1 | Approved decisions, summary, business | SPECIFIED |
| 2 | SRS/actors/permissions/use cases | SPECIFIED |
| 3 | Architecture/auth/security/isolation | SPECIFIED |
| 4 | API/database/dictionary/ERD | SPECIFIED; runtime assumptions còn |
| 5 | NiFi/source schemas/rules/ground truth | SPECIFIED; flow chưa chạy |
| 6 | Snapshot/handoff/revision/recovery | SPECIFIED; ledger-read adapter chưa code |
| 7 | Desktop UI/components/actions | SPECIFIED; chưa frontend |
| 8 | Tests/acceptance/RTM | SPECIFIED; mọi test NOT_RUN |
| 9 | Cross-document/read-back/hash/Git QA | COMPLETED_STATIC_QA; Mermaid chưa render |

### 3. Coverage inventory

| Registry | Actual specified count |
|---|---:|
| Documents | 18 |
| Business objectives / user requirements | 6 /8 |
| FR / P0 / deferred | 32 /30 /2 |
| NFR / rules / use cases / actors | 14 /27 /20 /8 |
| API families / operations | 3 /10 |
| DF logical tables / conditional UTB new tables | 11 /0 |
| NiFi process groups / logical pipelines | 2 /2 |
| Processor instances / distinct types | 15 /11 |
| Desktop page / areas / components / action mappings | 1 /3 /8 /12 |
| Tests | 88 =82 P0_REQUIRED +4 DEFERRED +1 NOT_APPLICABLE +1 P1_OPTIONAL |
| Mermaid diagrams | 22 |
| Runtime tests executed | 0 |

Source/semantic coverage khác execution coverage. RTM không là code coverage hoặc test pass rate. Số API gốc R1 24 =22 both +2 modified và 9 supplemental không được cộng vào 10 operations mới. Không phụ thuộc AI weekly draft.

### 4. Những điểm đã làm cụ thể và consistency review

| Liên kết thiết kế | Kết quả / giới hạn |
|---|---|
| Decisions ↔ summary/SRS | Giữ Option 0, B2/AUTH-D, one case/week, 100-hour capacity và deferred scope |
| Business ↔ FR/UC/permissions | BO/UR mapping có owner, actual core roles và Mentor context; không tạo 8 DB roles |
| Architecture ↔ auth/API | Một UTB origin/login, service identities tách, không cookie forwarding hoặc delegated writer |
| API ↔ UI | 12 actions có 10 operations hoặc native navigation; confirmation PREVIEW/CONFIRM là một workflow cohesive, không generic action endpoint |
| API ↔ DB | Raw/occurrence/result, confirmations và command/observations có typed discriminator, constraints và lifecycle; không JSON blob chung |
| API ↔ NiFi | Có InvokeHTTP sau Fetch; raw chỉ Response vào reader; ingest Original giữ chunk/ACK để retry; no hidden finalize/status endpoint |
| DB ↔ reconciliation/snapshot | ROOT lock/version owner, latest full-week generation, immutable snapshot và input/applied vectors |
| Source schema ↔ dataset/counters | CSV 11 dòng / JSON 9 records đầy đủ,20=12+4+4;6 works/12 links→5/10; flags không cộng input |
| Lifecycle ↔ feedback | DRAFT→SUBMITTED→REVIEWED, native submit/revision, review đúng content/revision |
| Handoff ↔ recovery | COMMAND_REQUESTED durable trước UTB effect; reopen tìm lại key; 24h expiry chỉ read-only/UNVERIFIED nếu thiếu proof |
| NFR ↔ test methods | Targets có environment/method/evidence, chưa benchmark |
| Scope ↔ effort | Không thêm live API/XLSX/Word/dashboard/full replay/SSO/public deploy |
| AI boundary ↔ future changes | Impact matrix trong architecture; không sửa/import AI classes; không cam kết không conflict |

Formal orphan/ID/link/table/JSON checks được ghi ở phần QA cuối sau read-back. Không dùng mapping giả để bù requirement chưa có handler. Các N/A có lý do tại RTM: native UTB data/API ngoài inventory DF, service không có thao tác SV, source review không cần bảng/API mới, deferred chưa implementation.

### 5. Source/evidence đã đọc chọn lọc

Nguồn chính là R1 đầy đủ. G0.4B không khảo sát lại 93 AI files và **không đọc source AI**. Có 11 baseline files được lưu fingerprint/line selections dưới đây; thêm bounded text searches để tìm actual router/components. Không coi source/library declaration là runtime.

| Source Evidence ID | Relative path | Source location / what proves | SHA-256 |
|---|---|---|---|
| DF-SRC-001 | pom.xml | 1–45; code/declared contract only | A43BCAD1D8DEAFD78CF344921B3048AA06E5E8895263B72D27AE89D54B783C78 |
| DF-SRC-002 | web-demo/package.json | 1–30; code/declared contract only | 1DA2FA34DA9D0D1A353AA9AA5DC970AC42495CC21724C12A2D683DA80118A393 |
| DF-SRC-003 | web-demo/src/style.css | Selected token/color/font lines trong 1–80; code/declared contract only | 134704E7ED868F2891B397357C2DB1FD65EA25A950D2C0A21C0CDAAA31E859B7 |
| DF-SRC-004 | web-demo/src/ui/portal-foundations.css | Selected token/color/font lines trong 1–80; code/declared contract only | 24873D726105B536F0FA19143FC4581568BFF671462FC9C2F456638DEF1722BD |
| DF-SRC-005 | web-demo/src/ui/internship-shell.css | Selected token/color/font lines trong 1–80; code/declared contract only | B904A43C83E1E6E24CCCB1FBEA8AE2940A8D7096369FD053B69BBDF3A57DADD1 |
| DF-SRC-006 | src/main/java/vn/utbridora/auth/modules/internship/api/ReportDtos.java | 1–89; code/declared contract only | 4DA7B9249B9FFB92E54EE6E0BA762B797CD67A505A3BFCC35CB7FFAB9772646C |
| DF-SRC-007 | src/main/java/vn/utbridora/auth/operations/OperationLedger.java | 1–161; code/declared contract only | AE586F226CB90C40A18333B676B3CC3832B133C4755712450DB35653928A7D72 |
| DF-SRC-008 | web-demo/src/ui/PagerNav.tsx | 1–40 và selected controls/aria rows; code/declared contract only | 0436D26595AD43F0494E46916CF3BCCF21C820B16D50C1D0B471FF7E5AF57DD6 |
| DF-SRC-009 | web-demo/src/ui/OperationToasts.tsx | 1–35; code/declared contract only | 0FAE6DBB9B066392E26A6820F0BFEDEC34086FB5D7CDF6A87A71EFCC0C20AFA5 |
| DF-SRC-010 | web-demo/src/modules/internship/pages/WeeklyReports.tsx | 1–40 và selected context/aria/role rows; code/declared contract only | 85D73F6FAF8251DF2CB541800516FE51F766AFEEBC1810950EDF5DEF7B395887 |
| DF-SRC-011 | web-demo/src/routing/routes.ts | 1–42,131–142,153–163; code/declared contract only | A1389E74C505395F1384ECFA2728824C9AE7E4278F68AD9AF6B0B50B212E3F88 |

NiFi/Spring/WCAG official references có link ngay trong tài liệu chuyên sâu; component docs quan sát 2.13.0 không có nghĩa runtime đã pin 2.13.0/JRE. G4AR1-EVD-047/048 source content policy được dùng từ R1; ReportDtos/OperationLedger được đọc lại để kiểm compatibility cụ thể. AI HEAD hiện tại UNKNOWN vì không chạy Git AI.

### 6. Input preservation manifest

Trước/sau checkpoint 2026-12-23 12:05:56 +07:00 đến 2026-12-23 12:05:57 +07:00,40 input fingerprints khớp: 22 Discovery + 16 G0.4A + R1 + ZIP. Đây là fingerprint bytes, không chỉ số lượng/tên. Không sửa ZIP hoặc nén ZIP mới.

| Input relative path | Initial SHA-256 | End comparison |
|---|---|---|
| dataflow/docs/00-discovery/00_EXECUTIVE_SUMMARY.md | 0B1548C1177B18D488346EC68011E91187934C7A0ADE6EC3FC536E25F69BCAF9 | MATCH |
| dataflow/docs/00-discovery/01_SOURCE_AND_EVIDENCE_REGISTER.md | 5BDD078E3DBCC064844CEED82F7195D5A2620D2F2AE78D860501785A0C844AA2 | MATCH |
| dataflow/docs/00-discovery/02_UTBRIDORA_ARCHITECTURE_AUDIT.md | 5998D79353306C16AF0C5998B239C59F4BCB5D8CDA04B73DE5B86091B1371F9A | MATCH |
| dataflow/docs/00-discovery/03_BUSINESS_CAPABILITY_AUDIT.md | 75DCEAEDCBCDDF3AB85841366FF50C54EE0A58382B3F9A3DB60345E35D4F11CC | MATCH |
| dataflow/docs/00-discovery/04_AI_FEATURE_AUDIT.md | 464089D631D5697FA60E5CE0A13D6779A796759890EDACEB46A608CB416123BD | MATCH |
| dataflow/docs/00-discovery/05_ROLE_PERMISSION_MATRIX.md | 17ACC8A71CEB36D469D638EC519E71693FB59628487CE4261F3CC9B49F2DE7E1 | MATCH |
| dataflow/docs/00-discovery/06_API_INTEGRATION_AUDIT.md | 4C4C9B900CD8094870F3ADA8E793AA6067DA312587177D111A9B316C712C4ABB | MATCH |
| dataflow/docs/00-discovery/07_DATABASE_AND_DATA_MAPPING.md | 481CC8B7FFB1CFCCE7B2F64F634D493D24057E5B0F5AB9F21204EE90C5919A6E | MATCH |
| dataflow/docs/00-discovery/08_EXTERNAL_SOURCE_ASSESSMENT.md | 6754C7CDE891DCD0813F07C135AEC63731E92E715CE912B3CB836DF6D4781550 | MATCH |
| dataflow/docs/00-discovery/09_NIFI_FEASIBILITY_AND_PIPELINES.md | C86D81FA9C690801B668A3F3850620C0856124230C9379AFD8F547E5A1AB2820 | MATCH |
| dataflow/docs/00-discovery/10_FEATURE_OVERLAP_MATRIX.md | 23CA03619E85AD482E59E558D82D0363B6783AAF7A73D5A83B26BF9F1F49DC0C | MATCH |
| dataflow/docs/00-discovery/11_GAP_AND_VALUE_ANALYSIS.md | 7371A20BF3D22DAA901F3932ACB7F65F971EA1EE41990E034CCE6D0D0C671890 | MATCH |
| dataflow/docs/00-discovery/12_ARCHITECTURE_OPTIONS.md | 118E320780FFEF9F9697DD2F9475D1BEBE9DBD97881140E45EA10D64E2844525 | MATCH |
| dataflow/docs/00-discovery/13_UI_UX_AND_SCREEN_INVENTORY.md | 0BEDC1A3BDE75C974E6B48309F7D9DB0D82E5F02243A6E7320BA25DCDA05D9E3 | MATCH |
| dataflow/docs/00-discovery/14_END_TO_END_SCENARIOS.md | AE730B59992E48E254C2E6436D722384590895FDE1BA0A7E5FA26D0F174A331D | MATCH |
| dataflow/docs/00-discovery/15_MVP_SCOPE_AND_ESTIMATION.md | 7CFC93C606E15C4C3CD9617EB3C503FB14A0A420B893F8C45D688A75CB95BD23 | MATCH |
| dataflow/docs/00-discovery/16_SRS_INPUT_AND_TRACEABILITY.md | 098CF890C652DB8114DB39CB10FB35311BF1116B4DF2E02B64263ACF18D09D9E | MATCH |
| dataflow/docs/00-discovery/17_RISK_REGISTER.md | 4682CC9703CF500504AC058C8B67C51F62EC4C61C349D0A86E375046D725AF97 | MATCH |
| dataflow/docs/00-discovery/18_DECISION_REGISTER.md | 073973D3EF6A5FF03259329834498726B67FA0DA4F99C82350EBFA3B96E94780 | MATCH |
| dataflow/docs/00-discovery/19_IMPLEMENTATION_PLAN_INPUT.md | 7E1BB08A3C9D86832D3DC793F45FB82A74515C411F1068D365092FE33F294473 | MATCH |
| dataflow/docs/00-discovery/20_G03_AUDIT_RESULT.md | 0DDA7C41F56721722B8EF27EFE0DDE2194F88CC234C54E9D522AA9166546F596 | MATCH |
| dataflow/docs/00-discovery/README.md | B4B9C435E40E250C21C4B0D546B7937DFC1393F06B9289C2C8907FA4756ADA48 | MATCH |
| dataflow/docs/01-integration-feasibility/00_EXECUTIVE_DECISION_SUMMARY.md | AA8293C59667C5FDEA058156525DF1B17B37540F4A30148DFB100A9674A3621B | MATCH |
| dataflow/docs/01-integration-feasibility/01_BASELINE_AND_CHANGE_ANALYSIS.md | 7576D5E885E32D4C6FD88A5F3A631E1BCBA9CBE5C013DC7C0EE5FC078BD9F065 | MATCH |
| dataflow/docs/01-integration-feasibility/02_UTBRIDORA_SOURCE_INTEGRATION_AUDIT.md | C552DEEAB19A0614F3D08AE413FC5BB5AE29E94E09A2A36000B5947A91B9EC72 | MATCH |
| dataflow/docs/01-integration-feasibility/03_BIDIRECTIONAL_API_MATRIX.md | 4DBEB3169CA6B6402E2E6107AB4A56DF196B1A1993BD97A730CA1420642D857E | MATCH |
| dataflow/docs/01-integration-feasibility/04_AUTH_IDENTITY_AND_PERMISSION_OPTIONS.md | 65D48354EAE9EA3C867EA692A7E2BFE3973527C898048E51356E368FD26037F2 | MATCH |
| dataflow/docs/01-integration-feasibility/05_NIFI_AUTOMATION_FEASIBILITY.md | 65DBB3ABD515A6A66454DE61E50F877F2D9EFB7CA5320B82B4BEE8368E776B68 | MATCH |
| dataflow/docs/01-integration-feasibility/06_EXTERNAL_CONNECTORS_ASSESSMENT.md | FC92E52FCECE8303757285E6020F061BBEAD192BE6ADCEA6AB02BF68A2F7973B | MATCH |
| dataflow/docs/01-integration-feasibility/07_DATA_QUALITY_AND_RECONCILIATION.md | 7B3BD8A10B502F58BA2A2056CB78EDBC8CF86441E165BBC1D79EEB6228E4AAA9 | MATCH |
| dataflow/docs/01-integration-feasibility/08_ARCHITECTURE_AND_DATA_OWNERSHIP.md | 23A9703313326AF6765C9960D9E9607C8F3FF77AEA680BBE05DA5606D2DD4ED9 | MATCH |
| dataflow/docs/01-integration-feasibility/09_ROLE_AND_END_TO_END_WORKFLOWS.md | AA9E76AA6ADE156B7E2EA5DFC1883546A8D8AC074F9EB4314EE833E4154480C2 | MATCH |
| dataflow/docs/01-integration-feasibility/10_AI_OVERLAP_AND_MERGE_RISK.md | 0F48224C07454973E83EB837AFED52B3A9D2C7C8FBF10CF0DCB4476C70A097F9 | MATCH |
| dataflow/docs/01-integration-feasibility/11_TEN_DAY_MVP_FEASIBILITY.md | 5B676727C361A8115179525A850A8D72C51BBC2A3891F9A107EF2F10A1CE42D4 | MATCH |
| dataflow/docs/01-integration-feasibility/12_DEMO_AND_DEFENSE_STRATEGY.md | B4822C598193ABD80196E4098B1A75C8A504770200F270EBC3FDDF2EE8D8A36C | MATCH |
| dataflow/docs/01-integration-feasibility/13_DECISION_AND_RISK_REGISTER.md | AD3F012BC926084A11891028346D6D05F786675F3864948A6EEBBD220FCE50F1 | MATCH |
| dataflow/docs/01-integration-feasibility/14_G04A_AUDIT_RESULT.md | B524964FAB37D016F226C16FF9C859111182E625382D03DF9850041B01EA33AB | MATCH |
| dataflow/docs/01-integration-feasibility/README.md | F2B5CF9E07103089E095439B5E28CA0462F55C47B87E366811EEBC1D2B57AC4D | MATCH |
| dataflow/docs/01-integration-feasibility-review/G04A_R1.md | 62368ACD6E277A9EE904814163CA8D1B9327F53EAB9F063C2C5281EBDFE36699 | MATCH |
| dataflow/docs/UTB_DataFlow_G04A_Integration_Feasibility_v1.0.zip | BA0B1EEE9F2FC4FDA3354EAD6C1AD870BC386E5545BE9B381A4D53D743A98113 | MATCH |

11 selected baseline source hashes cũng khớp checkpoint, không suy toàn repository/AI unchanged. G0.4B chỉ ghi 18 Markdown dưới 02-specification, không script/temp/source/config. Thư mục output/ancestors đã kiểm không reparse trước ghi.

### 7. Effort review và unresolved assumptions

Giữ baseline expected 96 giờ, best 76/worst 146, capacity 100 và dư 4 ngoài contingency 12 đã tính. Planning 4 là tổng G0.4B/G0.4C, không cộng thêm 4 cho mỗi giai đoạn. Setup 2 + gates 8 + planning 4 = 14 giờ đầu, phải sang ngày thứ hai ở 10 giờ/ngày. Không lập lịch từng ngày.

Command reservation/read adapter, confirmation plan và raw typed occurrence là cách làm cụ thể phần đã nằm trong EST-003/004/005, không feature mới hoặc API/bảng thêm. 15 processor instances có thêm metadata extractor/stage initializer để bảo đảm retry đúng, vẫn hai groups. Không giảm giờ để khớp target. Sensitivity nếu Gate B làm EST-005 tăng 2–6 giờ: total 98–102, dư 2 đến thiếu 2 so 100 khi vẫn giữ contingency; đây là risk scenario, chưa là estimate update hoặc duyệt tăng thời gian.

Actual effort chưa có timesheet, không bịa số giờ G0.4B đã dùng hoặc số giờ planning còn lại. Test cases là scenarios/parameterized assertions, không 88 lần manual deployment; preparation/automation vẫn nằm trong budget, không miễn phí. Nếu không đủ 12 giờ QA theo evidence thực phải REPLAN, không hạ acceptance hoặc lấy buffer để mở rộng.

| Risk ID | Critical runtime assumption / risk | Gate / mitigation / evidence | Owner |
|---|---|---|---|
| DF-RISK-001 | NiFi installed compatibility: Version/NAR/JRE, response/original routing, record schema, ACK/counter behavior chưa chạy | Gate A + DF-TC-047/069/070; fail thì REPLAN | Developer/operator |
| DF-RISK-002 | Tài nguyên và offline stack: CPU/RAM/disk, downloads và xung đột local chưa đo; không mặc định VPS đủ | Gate A + DF-TC-083/088; không dừng phiên khác | Developer/operator |
| DF-RISK-003 | UTB feature flag/DI/schema: app.t3.week3.http.enabled và ledger/report tables active chưa xác minh runtime | Gate B + DF-TC-063; không fake principal/direct DB write | UTB owner/developer |
| DF-RISK-004 | Current authority và ledger recovery: Fresh guards, outer/inner transaction và scoped read adapter cần chứng minh; response TTL24h không là infinite receipt | Gate B + DF-TC-061/062/065; thiếu proof UNVERIFIED, không key mới | UTB owner/developer |
| DF-RISK-005 | 11-table integrity: Discriminators, active generated keys, ROOT lock và immutable observation constraints chưa enforce trên DB | DF-TC-060/073/077; fail thì đánh giá schema/effort, không giấu gap | Developer/QA |
| DF-RISK-006 | Capacity và test effort: Expected 96 có dự phòng 12 nhưng worst 146; test specification không làm QA/setup miễn phí | Gates hiệu chỉnh estimate; giữ QA/contingency, không tự thêm optional features | User/developer |

OPEN_DECISIONS: NO_ADDITIONAL_PRODUCT_DECISIONS_REQUIRED. Tất cả 8 nhóm quyết định cũ giữ đã duyệt. Sáu assumptions/risk trên cần kiểm, không phải quyền tự thực hiện runtime hoặc tự đổi scope.

### 8. Final file inventory

| File | Purpose / canonical responsibility | Status |
|---|---|---|
| [README.md](README.md) | Navigation/checkpoint | SPECIFIED |
| [00_EXECUTIVE_SUMMARY_AND_SCOPE.md](00_EXECUTIVE_SUMMARY_AND_SCOPE.md) | Executive scope | SPECIFIED |
| [01_APPROVED_DECISION_BASELINE.md](01_APPROVED_DECISION_BASELINE.md) | Approved decisions/capacity | SPECIFIED |
| [02_BUSINESS_REQUIREMENTS_AND_PROCESSES.md](02_BUSINESS_REQUIREMENTS_AND_PROCESSES.md) | Business objectives/processes | SPECIFIED |
| [03_SOFTWARE_REQUIREMENTS_SPECIFICATION.md](03_SOFTWARE_REQUIREMENTS_SPECIFICATION.md) | SRS FR/NFR | SPECIFIED |
| [04_ACTORS_PERMISSIONS_AND_USE_CASES.md](04_ACTORS_PERMISSIONS_AND_USE_CASES.md) | Actors/permissions/use cases | SPECIFIED |
| [05_SYSTEM_ARCHITECTURE.md](05_SYSTEM_ARCHITECTURE.md) | Architecture/stack/change impact | SPECIFIED |
| [06_AUTHENTICATION_AND_SECURITY.md](06_AUTHENTICATION_AND_SECURITY.md) | Authentication/security | SPECIFIED |
| [07_REST_API_CONTRACTS.md](07_REST_API_CONTRACTS.md) | HTTP contracts | SPECIFIED |
| [08_DATABASE_ERD_AND_DATA_DICTIONARY.md](08_DATABASE_ERD_AND_DATA_DICTIONARY.md) | Database/ERD/dictionary | SPECIFIED |
| [09_NIFI_PIPELINE_SPECIFICATION.md](09_NIFI_PIPELINE_SPECIFICATION.md) | NiFi flow/processors | SPECIFIED |
| [10_DATA_QUALITY_AND_RECONCILIATION.md](10_DATA_QUALITY_AND_RECONCILIATION.md) | Quality/rules/full fixtures | SPECIFIED |
| [11_REPORT_SNAPSHOT_AND_SYNCHRONIZATION.md](11_REPORT_SNAPSHOT_AND_SYNCHRONIZATION.md) | Snapshot/report/revision | SPECIFIED |
| [12_DESKTOP_UI_UX_SPECIFICATION.md](12_DESKTOP_UI_UX_SPECIFICATION.md) | Desktop UI/actions | SPECIFIED |
| [13_ERROR_HANDLING_AUDIT_AND_RECOVERY.md](13_ERROR_HANDLING_AUDIT_AND_RECOVERY.md) | Errors/recovery/audit | SPECIFIED |
| [14_TEST_SPECIFICATION_AND_ACCEPTANCE.md](14_TEST_SPECIFICATION_AND_ACCEPTANCE.md) | Test specification/acceptance | SPECIFIED |
| [15_REQUIREMENTS_TRACEABILITY_MATRIX.md](15_REQUIREMENTS_TRACEABILITY_MATRIX.md) | RTM/coverage | SPECIFIED |
| [16_G04B_DESIGN_AUDIT_RESULT.md](16_G04B_DESIGN_AUDIT_RESULT.md) | Design audit/execution context | SPECIFIED |

Output sizes được kiểm từ file thật và báo trong chat, không tự khai hash của chính tài liệu vào nội dung tạo circular checksum.

### 9. Final QA and safety

Read-back strict UTF-8: 18/18 hợp lệ, không file rỗng hoặc ngoài danh sách. Nội dung file khớp bản dựng. Có 312 DF ID definitions ở đúng owner registries, không duplicate/undefined ID hoặc range reference. 111 Markdown tables đúng số cột, 22 JSON blocks parse hợp lệ; CSV/JSON fixture có 11+9 records và đúng 4 duplicate pairs.

Links: 122 internal link occurrences, 19 unique targets đều có đích; 15 official documentation links được dẫn tại phần chuyên sâu. 22 Mermaid diagrams đã kiểm fences/labels/relationships bằng đọc cấu trúc; không có mmdc/parser sẵn, MERMAID_RENDER_NOT_VERIFIED. Không cài công cụ.

Coverage thiết kế: 30/30 P0 FR và 14/14 NFR có mandatory test mapping; 10/10 API và 8/8 UI components có FR; 27/27 rules, 20/20 use cases, 11/11 tables và 2/2 pipelines có mục đích/mapping. Không test orphan hoặc P0 requirement thiếu test. Native/deferred/service N/A có lý do trong RTM. Đây không phải code coverage hoặc runtime pass rate.

Arithmetic: 100 capacity − 96 expected = 4 slack; contingency 12 đã nằm trong 96. Ground truth 20 = 12 + 4 + 4, selected 5 works/10 evidence, 2 flags thuộc 1 group; technical 5 × 200 = 1.000 và 1.000 / 20 = 50 chunks, thêm 5 raw preparation receipts đếm riêng.

QA đã bắt và sửa lỗi biên tập trong 16 ô SHA của manifest/source register bằng cách khôi phục chính xác từ fingerprints gốc. Sau sửa, tất cả 40 input fingerprints và 11 source fingerprints đúng nguyên ký tự; không áp formatter lên technical literals. Protected input bytes không bị thay đổi. Không credential pattern hoặc app source-code block trong 18 outputs; chỉ JSON/CSV/Mermaid/text examples theo phạm vi.

Final input/source preservation checkpoint: 2026-12-23 12:19:41 +07:00–2026-12-23 12:19:42 +07:00; 22 Discovery + 16 G0.4A + R1 + ZIP khớp trước/sau, 11 selected baseline source hashes không drift. Không suy toàn AI hoặc ngoài phạm vi unchanged.

Git đầu 40 untracked/no tracked changes, cuối 58/no tracked changes; đúng 18 paths mới dưới 02-specification, không removed pre-existing paths. Root/branch/HEAD đúng. AI source changes by this task=0, application source/config/migration changes=0, Git mutations=0; không Docker/DB/runtime/API/provider/deploy/ZIP operations.

QA limitations: chưa render Mermaid; chưa resolve/build dependencies, run tests, kiểm runtime resources/permissions/transactions hoặc validate DB constraints. Các assumptions được giao Gate A/B và future QA, không thay bằng claim PASS.

### 10. G0.4C execution context — chưa bắt đầu

Đọc README, approved baseline, API/DB/NiFi/synchronization/recovery và audit này trước. Giữ canonical registries/IDs và 8 quyết định đã duyệt. G0.4C là task kế hoạch riêng sau khi người dùng giao, không tự tiếp tục ở đây.

Critical path đầu vào cho kế hoạch: scope/contract → setup/gates → gateway/ingest → quality/snapshot → handoff/feedback → QA → rehearsal. Gate A 4 giờ, B 4 giờ; đây không phải lịch triển khai từng ngày. Nếu gate fail thì estimate lại và dùng change control. Không biến 100 giờ thành cam kết; baseline đúng là 96, capacity 100, contingency 12 và slack 4.

Contracts cần giữ khi chuyển phiên: 10 operations/3 families; confirmations PREVIEW/CONFIRM plan; report observations gồm durable COMMAND_REQUESTED; scoped ledger-read adapter cùng existing operations package, 0 UTB new integration tables có điều kiện. DF 11 typed logical tables; root scope lock; files full-week latest-generation; no source overwrite. NiFi raw response vs chunk original/ACK routing và 3 attempts, split one-up/base 0. Dataset 20 và technical 5×200 tách biệt. Native submit/review/revision, feedback đúng version. R14 full replay vẫn deferred.

Chưa có runtime, source implementation hoặc DB migration. Không khởi động/dừng service, không đọc credential, không sửa AI hoặc files ngoài 18 outputs. Nếu QA cần sửa, chỉ sửa 18 tài liệu này.

### 11. Final verdict fields

| Field | Value |
|---|---|
| G04B_DOCUMENTATION_STATUS | COMPLETED_PENDING_DOCUMENT_REVIEW |
| PRODUCT_SCOPE_APPROVAL | USER_CONFIRMED |
| APPROVED_DECISIONS | 8, bao gồm conditional design baseline DEC-004 |
| SRS_STATUS | SPECIFIED_PENDING_DOCUMENT_REVIEW |
| ARCHITECTURE_STATUS | SPECIFIED_ARCH_B2_AUTH_D |
| API_CONTRACT_STATUS | SPECIFIED_10_PROPOSED_OPERATIONS |
| DATABASE_DESIGN_STATUS | SPECIFIED_11_LOGICAL_TABLES |
| NIFI_DESIGN_STATUS | SPECIFIED_NEEDS_GATE_A |
| UI_UX_SPECIFICATION_STATUS | SPECIFIED_DESKTOP |
| TEST_SPECIFICATION_STATUS | SPECIFIED_88_NOT_RUN |
| TRACEABILITY_STATUS | PLANNED_COVERAGE_COMPLETE_44_P0_REQUIREMENTS |
| CROSS_DOCUMENT_QA | STATIC_QA_COMPLETE; MERMAID_RENDER_NOT_VERIFIED |
| CAPACITY_HOURS | 100 |
| EXPECTED_EFFORT_HOURS | 96, baseline chưa đo runtime |
| REMAINING_CAPACITY_HOURS | 4, slack ngoài estimate chứ không phải actual work remaining |
| RUNTIME_VERIFICATION | NOT_RUN |
| OPEN_CRITICAL_GAPS | 0 unallocated P0 contract/orphan gaps; 6 mandatory runtime assumptions |
| ADDITIONAL_USER_DECISIONS | NO_ADDITIONAL_PRODUCT_DECISIONS_REQUIRED |
| READY_FOR_G04C | YES_FOR_PLANNING_ONLY; G04C_NOT_STARTED |
| APPLICATION_IMPLEMENTATION | NOT_STARTED |

## G0.4C — Approved corrections and planning baseline

AuditR1/R2/R2.1trênđây giữ historychoZIPv1.2; không sửa lại thành runtimePASS. Userreportedindependentreview5findingsF01/F02HIGH,F03/F04MEDIUM, F05LOW và đã duyệt correction trực tiếp tại G0.4C. [G0.4C audit](../03-implementation-plan/13_G04C_PLANNING_AUDIT_RESULT.md) là planningreadiness mới.

F01capture/ASCIIbyteproofpreferredGateA; F02authorizedreceipt-firstreplayafterCOMPLETE;F03transport/DBstate18-rowmatrix;F04current18/10/2inventoryvàconditionaldiscoverydependency; F05ALLOCATION_UNRESOLVED0.5 h không bị a/doublecount. ProductP1fourfeaturesapproveddirection;10daytarget100h/EAC164h/remaining64hcôngkhai. G1/applicationNOT_STARTED, runtimeNOT_RUN. Không tạo ZIP mới.
