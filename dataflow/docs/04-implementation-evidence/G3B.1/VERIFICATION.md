# Bằng chứng kiểm chứng G3B.1

**T005 PARTIAL · T006 PARTIAL · G3B.1 PARTIAL.** Ngày28/12/2026(+07:00). [Báo cáo và AC ownership](G3B1_PG01_DISCOVERY_NORMALIZATION_REPORT.md), [README/harness](../../../nifi/README.md), [core-flow.json](../../../nifi/core-flow.json).

Các kết quả bên dưới thuộc run `g3b1-20261228T035307736Z-24f9bd11`; không cộng G1B30 ACK, G3A23 SQL/195offline hoặc retry thành test mới. Không dùng processor VALID, import thành công hoặc stub201 làm full task PASS.

## 1. Evidence register

Tất cả đường dẫn artifact đều relative tới workspace; các target ignored phải được giữ riêng nếu chuyển máy/worktree.

| ID | Artifact / nguồn | Chứng minh | Giới hạn |
|---|---|---|---|
| E01 | [source-baseline](../../../runtime/target/g3b1-20261228T035307736Z-24f9bd11/source-baseline.json), G3A cuối | 270 file kế thừa/root/branch/HEAD/status; G3A prerequisite | Không chạy lại application/SQL |
| E02 | [resource-plan](../../../runtime/target/g3b1-20261228T035307736Z-24f9bd11/resource-plan.json), [IPAM/routes](../../../runtime/target/g3b1-20261228T035307736Z-24f9bd11/ipam-and-routes.json), [run-state](../../../runtime/target/g3b1-20261228T035307736Z-24f9bd11/run-state.json) | Cached image/internal network/caps/mounts/selected protected metadata | Không đọc protected data contents |
| E03 | [installed descriptors](../../../runtime/target/g3b1-20261228T035307736Z-24f9bd11/installed-descriptors.json), [final configuration](../../../runtime/target/g3b1-20261228T035307736Z-24f9bd11/final-processor-configuration.json) | Catalog/bundle/enum/property/relationships thật; Authorization sensitive=true | VALID không bảo đảm EL/RecordPath runtime |
| E04 | [journey-results](../../../runtime/target/g3b1-20261228T035307736Z-24f9bd11/journey-results.json), [captures](../../../runtime/target/g3b1-20261228T035307736Z-24f9bd11/captures), [HTTP observations](../../../runtime/target/g3b1-20261228T035307736Z-24f9bd11/synthetic-http-events.json) | Raw hash/bytes, UUID, metadata, 006/008/split/ordinal/key, real005TLS | API009/guard boundaries synthetic; native handoff blocked |
| E05 | [metadata23](../../../runtime/target/g3b1-20261228T035307736Z-24f9bd11/metadata-results.json), [boundary5](../../../runtime/target/g3b1-20261228T035307736Z-24f9bd11/boundary-results.json), [actual EL](../../../runtime/target/g3b1-20261228T035307736Z-24f9bd11/metadata-el.json) | P_META exclusivity/safe numeric guards; 010 stale overwrite; 004/016 clears; 015 init | Synthetic one-based valid seeds không chứng minh native SplitRecord hợp đồng đúng |
| E06 | [final008 regression](../../../runtime/target/g3b1-20261228T035307736Z-24f9bd11/normalization-regression.json), [null correction](../../../runtime/target/g3b1-20261228T035307736Z-24f9bd11/normalization-null-correction.json) | 10/10 final008 cases; null/empty/blank/Unicode; failed content retained | Component replay tại boundary; không mới raw/SQL proof |
| E07 | [F04 matrix](../../../runtime/target/g3b1-20261228T035307736Z-24f9bd11/f04-results.json), [mount metadata](../../../runtime/target/g3b1-20261228T035307736Z-24f9bd11/f04-mount-metadata.json), các `f04-*-state/capture` | 14 case owners/current state, listing/poll/mtime/retained errors/restart06/07 | 07giữinitialblock;08/09NOT_RUN;14backend409NOT_RUN |
| E08 | [transformations](../../../runtime/target/g3b1-20261228T035307736Z-24f9bd11/export-transformations.json), [import proof](../../../runtime/target/g3b1-20261228T035307736Z-24f9bd11/import-verification.json), [roundtrip](../../../runtime/target/g3b1-20261228T035307736Z-24f9bd11/import-roundtrip.json) | Supported download/upload; filtered export; 12STOPPED/3services/3in/6out/23links | Required env values unset; chưa full flow PASS |
| E09 | [provenance trước restart](../../../runtime/target/g3b1-20261228T035307736Z-24f9bd11/provenance-before-restart.json), [provenance cuối](../../../runtime/target/g3b1-20261228T035307736Z-24f9bd11/provenance-final.json) | Ba real queries mỗi lượt:15/13/9events và16/14/10lineage nodes | FlowFile provenance khác record-level audit; không SQL lineages; không cộng hai lượt thành case mới |
| E10 | [run RAM/cgroup](../../../runtime/target/g3b1-20261228T035307736Z-24f9bd11/run-state.json), [sampler audit](../../../runtime/target/g3b1-20261228T035307736Z-24f9bd11/ram-sampling-audit.json) | Physical byte thresholds, monitoring; corrected sampler-only và fresh resume07 runtime | Khoảng mẫu initial chưa fully conform; không nâng hồi tố |
| E11 | [final runtime observation](../../../runtime/target/g3b1-20261228T035307736Z-24f9bd11/final-runtime-observation.json) | Owned container/network/volumes/status, VM snapshot, mount RO | Write-to-RO negative probe NOT_RUN; VM CPU load snapshot cuối, không baseline/peak |
| E12 | [source/doc QA cuối](../../../runtime/target/g3b1-20261228T035307736Z-24f9bd11/documentation-and-final-source-qa.json), [credential scan cuối](../../../runtime/target/g3b1-20261228T035307736Z-24f9bd11/credential-scan-final.json) | Baseline270, owned-file hashes, whitelist/status/UTF-8/links/graph/syntax và scoped exact/fragment secret scan | Không là whole-repository secret certification hoặc application tests |
| E13 | [admission](../../../runtime/target/g3b1-20261228T035307736Z-24f9bd11/admission-results.json), [producer paths](../../../runtime/target/g3b1-20261228T035307736Z-24f9bd11/producer-path-results.json) | Producer201/raw/0byte reject3; traversal/junction/symlink3, targetpreserved | Expansion chỉ đo pure fixture; path negatives không chạy NiFi |
| E14 | [F04-07 recovery](../../../runtime/target/g3b1-20261228T035307736Z-24f9bd11/f04-07-resource-recovery.json), [prior matrix](../../../runtime/target/g3b1-20261228T035307736Z-24f9bd11/f04-before-successful-resource-recovery.json) | Cùng retained UUID/hash sau restart;0newAPI/repeatedlisting; fresh sampler | Không là backend commit/replay/wholePG02 proof |

## 2. Canonical case counts và expected/actual

| Nhóm độc lập | PASS | FAIL còn mở | BLOCKED | PARTIAL | NOT_RUN | Ý nghĩa |
|---|---:|---:|---:|---:|---:|---|
| J:10 journeys |1|0|9|0|0|9nonempty tạo19chunks/284records nhưngnative017rejectindex0;EMPTY1PASS với synthetic guard |
| M:23 P_META/015 |23|0|0|0|0|2synthetic valid→015,21invalidretained; format-onlykey không kiểm manifest membership |
| X:5 metadata boundary |5|0|0|0|0|Missing/null/nonscalar010;missingheader016;stale004 |
| N:10 final008 vectors |10|0|0|0|0|9nonemptyfixtures +null/empty/blank/Unicode vector; không cộng records như ingestion mới |
| A:producer/admission4 |3|0|0|0|1|201/raw2097153/0byte reject thật;CHUNKexpansion API NOT_RUN |
| PATH:3 producer guards |3|0|0|0|0|Traversal,junction,symlink; không đổi privilege/ACL; targetgiữhash |
| C-F04:14 |11|0|0|1|2|07đãPASSsauRAMhồi phục;08/09backendcommit;14backend409thiếu |

Các nhóm có mục tiêu/seed khác nhau. Tổng sổ case IDs trên có **69 canonical entries:56 PASS/9 BLOCKED/1 PARTIAL/3 NOT_RUN/0 FAIL còn mở**. Không cộng export/import, provenance queries, sampler-only, failed invocations hoặc historical tests vào69. Đây không phải số test roots DF-TC đã PASS. 19 native chunks bị chặn không tính là CHUNK delivered hoặc receipt.

| Điểm kiểm | Expected / actual cuối |
|---|---|
| S10 hashes | journal1280byte/SHA5d2cfb78d8395c96a8d19becf1a82ad4ffca6fadeedf2ced1940ed59d82122c6;tasks3517byte/SHA479ad159f722cedf4935a289919c9c421f036879f981e4927b95dbefcd892e08; Fetch vàstub nhậnđúng |
| 20/21/200 | 1/2/10chunks;20,20+1,10×20;logical seq0..K−1/ordinals không thiếu/lặp doflow;key từfixturemanifest, không tựsinh |
| EMPTY | Header-only hợp lệ khác0byte;[] ởMANIFEST boundary,0chunk;guarddecision môphỏng |
| Content preservation | 010/017/015 không đổi content;006 tươngđươngJSON;008 chỉ normalized.title/status;CSVmultiline startline/JSONpointer/leadingzero/Unicode giữ |
| Native type semantics | Native JSON numeric/boolean/object ởraw/nativeG3A; lexicalfields projection đúngnull/exclusion. Không stringifynativetype hoặc tuyênbốtypedrawđượcNiFitáitạo |
| P_META | Required UUID/binding;N1..200,KceilN/20;safeNat trướccast;seq0≤seq<K;countmin20;fragmentcountK/indexseq+1. Dynamic VALID vàINVALID loại trừ nhau,unmatchedretained |
| Installed fragment | index0 làactualruntime;validbody bịINVALID_METADATA;F01OPEN. Synthetic index1 validseed chỉ kiểm predicate/initializer |
| Metadata staleness | 010ignore/null-empty ghiđè stale;016missingheader→expectedempty;004xóastaleexpected/chunk/ACK/HTTP/literaldfheaders,resetretries0;bodyhash giữ |
| Limits | producer201→RECORD_LIMIT;2097153byte→RAW_LIMIT;0byte→EMPTY_BYTES;raw720207→lexical2160827>2097152,APIadmissionNOT_RUN |

DF-TC-041–047/069/070/073 chỉ có subcase coverage như E04/E05/E07/E13 và P09 mapping. Không nâng toàn root; SQL/nativeReportWriter/ACK/retention/load/PG02/browser giữ đúng owner và NOT_RUN.

## 3. Lịch sử invocation và hiệu chỉnh

[Results từng command](../../../runtime/target/g3b1-20261228T035307736Z-24f9bd11/results) và `actions` trong E02 giữ start/end/exit logic riêng. Failed invocations không đổi thành PASS:

| Invocation / attempt | Actual | Sửa trong phạm vi |
|---|---|---|
| Pre-create đầu | Docker address pool exhausted; chưa container | Đối chiếu IPAM/Windows/VM routes; explicit unused10.254.240.0/28 internal; không sửa daemon/networkcũ |
| Bootstrap kế | Guard metadata thấy thứ tự mount khác; owned NiFi stop0 | Canonical sort các metadata set; so nội dung giữ nguyên. Không phải AI resource drift |
| Commands002/003 | Enum label không phải value; prefixemptyinvalid;relationships chưa đủ | Dùng allowableValues/thực tế; prefixnull/headers-on-originalfalse; nối đủfailure/not.found/permission.denied/unmatched |
| 005/006 | Download claim của ListFile0bytes trả409;FetchELruntimeyield | Zero-content listing không cóclaim làđúng; `${absolute.path}/${filename}`; không chạyFetchkhiinputchưakiểm |
| 008–012 | Parameter nằm trongliteralEL;portstart trướcincoming;nativeindex0 | WholeELparameter,connectiontrướcstartport; giữ F01OPEN vàretainedchunk |
| 014/018/019 | JSONnull thànhempty; correctionRecordPathinfixor khônghỗtrợ | Giữoldnormalizedbody vàOriginalparse-failure; hai corrections khôngsửa fields/key; nguồncuối bốnpathsdisjoint |
| 017 | Driver xemerrortrước penalty5sec | Waitboundedchoerrorport; actualnot.found được capture/retained, kỳvọng khôngđổi |
| 021/022/023 | Fix/null-replay/F04related bộmới chạyđạt | JSONnative re-seed chính Originalfixture tạiVALIDATED_MANIFEST,FlowFileUUID mới được ghi rõ; không giảlinearrawlineage |
| 024/025/027 | Boundary5/final00810/importSTOPPED PASS | Nguồnchốt/property thực tế của008 và004; không re-enableAPI/SQL |
| 028/029 | Scanner bắtsyntheticlogin identity trong CONTENT_READ provenance | Không phải secretmaterial: redact actor thànhSYNTHETIC_OPERATOR; querylại; kiểmpassword/key/trust/sensitivekey khôngxuấthiện |
| 030 | F04-06 PASS;F04-07 exitederror doRAMscreen | GiữinvocationFAIL_RESOURCE_GUARD;canonicalcase07BLOCKED,khôngassertionPASS |
| 031/032/033/034 | Finish checks,DPAPI,sampler-only,pathguards | KhôngNiFirestart,khôngbackend/SQL |
| 037 | F04-07 recovery PASS sau RAM hồi phục | Mở đúng synthetic DPAPI trong memory,validatehash/owner/caps,3freshsamples+freshpre-start;không tạo tài nguyên hoặc chạy lại test đã đạt |

Logs/results JSON ghi trạng thái invocation, không có Maven/JUnit/SQL mới. Native API/DB/G3A reports và source của các phiên trước giữ nguyên.

## 4. RAM, CPU và disk

GlobalMemoryStatusEx;1GiB=1073741824byte;physicaltotal16849293312byte. Budget helper/overhead512MiB gồm driver128,watcher64,freshscreen64,DockerCLI96,misc/host160MiB. Pythonfixture/relay nằm trong container2GiB; heap1GiB đã nằm trongcap, không cộnglại. Đây là budget, khônghardRSSlimit cho mọihelper.

`required=ceil(max(5905580032,3369858662.4+2147483648+536870912))=6054213223byte`. Stopreserve20%=3369858662.4byte. DockerVMRAM được kiểm riêng, khôngcộng vàoWindows;VMavailable trước hai starts7171825664/7178371072byte. C/Dfree banđầu≈25.46GB/176.55GB, Dockerdatafilesystem≈964.83GB,đềutrên10GiB. VMload/CPU snapshotchỉ cócuốilượt;khôngclaimVMCPUbaseline/peak.

| Start / screen | Available bytes | Trạng thái / giới hạn |
|---|---|---|
| Initial3samplesUTC04:13:45.355/55.383/14:03.417 |6915547136 /7065571328 /7074144256|Đủbyte;interval10028ms/8034ms,**protocolPARTIAL** |
| Trước initialstartUTC04:14:05.418 |7062962176|Mẫumonitor mới hơnlastscreen2sec; khôngphải forced fresh API theo samplerđãsửa |
| F04-06last3UTC04:38:24.391/34.419/44.448 |6233743360 /6251253760 /6256123904|Đạtbyte/interval≥10s;pre-startreuselastsample,additionalfreshproofthiếu |
| F04-07waitUTC04:39:50→42:50 |18samples,last5800935424;max5808377856|Khôngđủ3consecutive;lastthiếu253277799byte=241.545MiB;**khôngstart** |
| Freshsampler-onlysaucorrection |3newGlobalMemoryStatusEx,delta10431/10425ms|PASSsampler-only;0newNiFistart;khôngthaythếlịch sửruntime |
| Resume07UTC04:55:23.833/34.282/44.673 |7291236352 /7314268160 /7280537600|3freshAPIread,delta10449/10391ms;PASSscreen |
| Freshpre-startUTC04:55:45.618 |7257092096|APIreadriêng,khôngreusemẫuwatcher;VMavailable7266205696byte |

Một khoảng8.034sec được phát hiện ở QA, không được viết lại thành10sec. Driver đã sửa để đo mới từng mẫu và thêm một API read riêng ngay trước start; đã kiểm trên lần NiFi resume07. F03 được hiệu chỉnh cho nguồn cuối, còn lịch sử initial vẫn PARTIAL về protocol. Không hạ threshold hoặc yêu cầu sàng lọc.

| Metric observed | Actual |
|---|---:|
| Minimum sampled physical Available |4444680192byte≈4.139GiB |
| Configured container/heap/CPU |2147483648byte/1GiB/2CPU |
| Cgroup memory.peak |2147500032byte; transient +16384byte so configuredcap |
| Swap / OOM / oom_kill / automaticRestart |0 /0 /0 /0 |
| Sampled hostCPUpeak |46.72%;toànhost,khôngchỉNiFi |
| Stop trước lần07bịRAMchặn |2026-12-28T04:39:50.398388352Z;exit0/OOMfalse;finalstopxemmụcQA |

Không có JVM RSSpeak/cache breakdown; cgroup sátcap cần lưuý khi hardening. Không suy swap0 thànhhostpaging0, không benchmarkfullstack hoặcPASSNFR-009. Sampling cóđộphân giải,khôngchứngminhkhôngcóspikegiữahaimẫu.

## 5. Flow export, traceability và cleanup

Core SHA256 `67fceda615e45d2dce5f618a5185ee0182e5303709de5a5945694890b84f2d73`; export→sanitize→supportedupload→roundtrip thực tế. PGimport `baef743d-01a2-1000-496f-e562ce4aaaa8`,12processorsSTOPPED;3services;3input/6output;23connections. Sensitivevalues vàURLstubkhôngcó;requiredparametersunsetnênimportedflowchưasẵnsàngchạy. HeaderAuthorizationsensitivityđãasserttrênruntimeproduction005.

Ba real provenance queries: RAW UUID `eaf305b4-7373-4c07-bbd7-dbd0e77e5a14`15events/16nodes; response `b2ba42fa-da82-469a-b311-cf4bfa4cc305`13/14; mộtchunk200 `8250239f-e3e2-4569-b324-5f779bbc3b71`9/10. Khôngcộngeventschồnglặpthànhtổngbusinessrecords. Run/chunk/ordinal/rawhash/correlation đượctruyvết trongcaptures;record-levelSQLlineagevẫngoàiphạmvi.

Container owned `2aafd9bdc5e28899bd9f2602fd8f89c039080c7fa9f18c1bab4518e3f3746ef0`;project `utb-dataflow-g3b1-20261228t035307736z-24f9bd11`. Giữ5namedvolumes/conf/dbrepo/logs/extensions và4repositories/statebind,raw/fixtures/privateinbox,errorqueues. Không xóa queue/schema/volume để ép kiểm thử qua.

Protected metadata gồm69containers,trongđóAI5vàDB/G3A/G2B/G2C/NiFicũ;chỉselectedfields,khôngEnv/secret/log/content. Listener8080chỉkiểmthụđộng. So sánhtrước/sau ởrun-statechỉchứngminhmetadatađãquan sát;khôngkhẳngđịnhDBcontentsbấtbiến từmetadata.

Service/login/trust/sensitive keys tạm chỉ ở memory/stdin và private container storage; backup synthetic được mã hóa DPAPI CurrentUser trong owned run để khôi phục encrypted flow, không chứa JWT hoặc host plaintext. Tmpfs secrets mất khi stop. Không tự reset credential trong retained flow; tiếp tục phần G3B.1 còn thiếu phải dùng đúng keys/identity và các guard đã duyệt. T007–008 vẫn cần chỉ thị riêng.

<a id="g3b1-final-cleanup"></a>

### Chốt QA sau dừng

**Hoàn tất cleanup và QA tĩnh.** Supervisor lần chính PID24692 và lần phục hồi PID9520 đều thoát; hai wrapper kết thúc exit0. Đây là exit của driver/cleanup, không biến các failed invocations hoặc phase PARTIAL thành PASS.

| Kiểm tra cuối | Actual / evidence |
|---|---|
| Owned NiFi stop | 28/12/2026 **11:58:33.577795+07:00**, exited0/OOMfalse/automaticRestart0; containerID giữ nguyên |
| Helper/PID/listener | [Cleanup](../../../runtime/target/g3b1-20261228T035307736Z-24f9bd11/process-cleanup.json) lúc12:04:12+07:00:0owned supervisor/child còn sống;0listener trong tập8080/18443/18444/13308/13309/13318/13319; không HTTP/TCPprobe8080 |
| Physical RAM sau dừng |6226186240byte lúc05:04:12.114Z, total16849293312byte, MemoryLoad63%; không dùng số này nâng hồi tố screening cũ |
| Protected metadata |69containers trước/sau khớp canonical selected fields; AI5/DB/NiFi cũ giữ ID/image/status/timestamps/restart/ports/network/mount refs; listener8080khớp. Không SQL/mount đọc data contents |
| Retained owned resources |1stoppedNiFi,internalnetwork,5namedvolumes,4repository/statebind,inbox/raw/fixtures/failedqueues; không xóa dữ liệu hoặc queue lỗi |
| Baseline/source |270/270file giữ SHA-256; inherited Git status entries giữ; changes ngoài whitelist0; root/branch/HEAD giữ nguyên; diff/cached-diff check exit0 |
| Owned deliverables |41files: core-flow+README,37harness sources,2reports. File/hash/size chi tiết trong E12; không application source/config/migration/spec/RTM/backlog/producer/HTML/ZIP edits |
| UTF-8 / links / IDs |3Markdownfiles UTF-8; tất cả relative links/anchors có đích;14EvidenceIDs định nghĩa duy nhất; không evidence reference không tồn tại |
| Syntax / graph |27MJSmodules `node --check` PASS;6PowerShellfiles AST parse PASS. Import graph so source/destination theo tên và mappedIDs khớp;12processors/3services/3input/6output/23links; Authorization sensitive=true cả core và roundtrip |
| Credential review |Exact values +16char fragments UTF-8/UTF-16LE, JWT/literal Bearer patterns trong owned source/docs/text artifacts:0findings. DPAPI được mở trong memory cho scanner, không in/log values, không credential thật. Không scan protected AI/DB hoặc tuyên bố toàn repository sạch |
| Business/runtime scope |0newMySQL/backend/nativeapp,0SQL/JDBC/migration/grants,0externalbusinessAPI,0HTTP8080,0Gitmutation/commit/push/merge/deploy; chỉ official tech docs và private synthetic endpoints |

Sampler initial gap8034ms, labels của failed invocations, resource block07 đầu tiên và các failed normalization attempts được giữ. [Hiệu chỉnh timestamp/nhãn07](../../../runtime/target/g3b1-20261228T035307736Z-24f9bd11/evidence-label-correction.json) chỉ gắn end của canonical07 vào successful invocation037; priorResourceBlock vẫn giữ mốc start/end/error cũ. Không đổi assertion, raw bytes hoặc kết quả thử.

**Checkpoint cuối:** T005 PARTIAL vì F04-08/09 và backend409 của14 chưa kiểm; T006 PARTIAL vì dependency và G3B1-F01. F04-06/07 PASS runtime, F02/F03 đã hiệu chỉnh và kiểm nguồn cuối, initial guard protocol vẫn có giới hạn lịch sử. Gate0 PARTIAL/fullGateA/B–E NOT_RUN. Không thực thi T007–010/G4/G6/G9/P1/PRE01. Actual effort UNKNOWN;82tasks/100edges/164h estimate/100h target giữ nguyên.

<a id="g3b1-fix01"></a>

## G3B.1-FIX01 — verification mới, 28/12/2026 (+07:00)

Runtime/index, hồi quy, roundtrip và cleanup đã đạt; kết luận đóng gói cuối được nối sau QA tài liệu. Phần lịch sử phía trên giữ nguyên bytes. Run mới `g3b1-fix01-20261228T053123222Z-76150387`; không sửa artifact hoặc mở DPAPI run cũ. **G3B1-FIX01-DEC-001 — USER_CONFIRMED**, người dùng28/12/2026, chỉ thay quy ước index trên pinned NiFi2.13.0; không sửa F01 ACK. [Báo cáo hiện hành và bảng9 luồng](G3B1_PG01_DISCOVERY_NORMALIZATION_REPORT.md#g3b1-fix01).

### FX01 evidence register

Các path artifact relative từ workspace, ignored artifacts phải mang riêng khi chuyển máy. Evidence không thay source harness hoặc runtime proof của phase khác.

| ID | Artifact | Chứng minh / giới hạn |
|---|---|---|
| FX01-E01 | [source-baseline](../../../runtime/target/g3b1-fix01-20261228T053123222Z-76150387/source-baseline.json) | 311 inherited hashes, root/branch/HEAD/status, snapshot core/source/spec/reports; không đọc source AI |
| FX01-E02 | [resource-plan](../../../runtime/target/g3b1-fix01-20261228T053123222Z-76150387/resource-plan.json), [IPAM/routes](../../../runtime/target/g3b1-fix01-20261228T053123222Z-76150387/ipam-and-routes.json) | Fresh namespace, caps, internal subnet10.254.240.16/28, RO inbox; không đổi mạng cũ |
| FX01-E03 | [legacy-control21](../../../runtime/target/g3b1-fix01-20261228T053123222Z-76150387/legacy-control-21.json) | Native009 trước010:0,1; old guard reject2, giữ queue riêng; không tính post-fix |
| FX01-E04 | [index transition](../../../runtime/target/g3b1-fix01-20261228T053123222Z-76150387/index-rule-transition.json) | Chỉ equality017; 11 processor config khác giữ, exact NOT |
| FX01-E05 | [native journeys](../../../runtime/target/g3b1-fix01-20261228T053123222Z-76150387/native-journey-results.json), [captures](../../../runtime/target/g3b1-fix01-20261228T053123222Z-76150387/captures) | 9 journeys/284 records/19 native children, body/UUID/key/ordinal/hash/route; EMPTY riêng; synthetic API/manifest boundary |
| FX01-E06 | [mapping38](../../../runtime/target/g3b1-fix01-20261228T053123222Z-76150387/regression-case-mapping.json), [M23](../../../runtime/target/g3b1-fix01-20261228T053123222Z-76150387/metadata-results.json) | 23 metadata +5 boundary +10 normalization old/new mapping; synthetic component seeds |
| FX01-E07 | [I10](../../../runtime/target/g3b1-fix01-20261228T053123222Z-76150387/index-regression-results.json), [reuse coverage](../../../runtime/target/g3b1-fix01-20261228T053123222Z-76150387/index-regression-coverage.json) | +1 trong range bị equality chặn, missing cả hai reject; không đếm lại M01/M02/M17/M18 hoặc indexK |
| FX01-E08 | [X5](../../../runtime/target/g3b1-fix01-20261228T053123222Z-76150387/boundary-results.json), [N10](../../../runtime/target/g3b1-fix01-20261228T053123222Z-76150387/normalization-regression.json) | Missing/null/non-scalar/stale/header; null/empty/blank/Unicode giữ final008; không SQL |
| FX01-E09 | [provenance19](../../../runtime/target/g3b1-fix01-20261228T053123222Z-76150387/fix01-provenance.json), [summary](../../../runtime/target/g3b1-fix01-20261228T053123222Z-76150387/fix01-provenance-summary.json) | 19 real native UUID queries, mỗi UUID đúng1 event015; FlowFile lineage khác record-level SQL audit |
| FX01-E10 | [import verification](../../../runtime/target/g3b1-fix01-20261228T053123222Z-76150387/import-verification.json), [roundtrip](../../../runtime/target/g3b1-fix01-20261228T053123222Z-76150387/import-roundtrip.json) | 12 STOPPED/9 types/3 services/3 input/6 output/23 links; semantic graph/EL/bundle/service refs; required params unset |
| FX01-E11 | [sampler preflight](../../../runtime/target/g3b1-fix01-20261228T053123222Z-76150387/sampler-preflight.json), [run-state](../../../runtime/target/g3b1-fix01-20261228T053123222Z-76150387/run-state.json) | Fresh Windows/QPC samples + separate fourth; VM/CPU/disk/queue/cgroup/attempt/cleanup; sampling có giới hạn |
| FX01-E12 | [pre-stop safety](../../../runtime/target/g3b1-fix01-20261228T053123222Z-76150387/fix01-pre-stop-safety.json), [credential scan](../../../runtime/target/g3b1-fix01-20261228T053123222Z-76150387/fix01-live-credential-scan.json), [process cleanup](../../../runtime/target/g3b1-fix01-20261228T053123222Z-76150387/fix01-process-cleanup.json) | Scope/hash/prefix/credential trước dừng và PID/listener/RAM sau dừng; final offline QA nối bên dưới |
| FX01-E13 | [core publication](../../../runtime/target/g3b1-fix01-20261228T053123222Z-76150387/core-publication.json), [final QA](../../../runtime/target/g3b1-fix01-20261228T053123222Z-76150387/fix01-final-qa.json) | Candidate hash bằng core sau runtime/import/cleanup/safety; source manifest/UTF-8/links/syntax/status cuối |

### Canonical case counts, expected/actual

| Bộ hậu sửa | PASS | FAIL/BLOCKED/NOT_RUN trong bộ | Expected/actual |
|---|---:|---:|---|
| J10 | 10 | 0 | 9 native journeys +1 EMPTY boundary; 284 records/19 children |
| M23 | 23 | 0 | 3 valid/20 invalid; nền index0, M02 valid seq1/index1 |
| X5 | 5 | 0 | Missing/null/non-scalar010, missingheader016, stale004 |
| N10 | 10 | 0 | 9 canonical nonempty + null/empty/blank/Unicode vector |
| I10 | 10 | 0 | 1 valid9,9 +9 invalid; +1 trong range có lỗi oracle INDEX_EQUALITY |
| Tổng | 58 | 0 | Control riêng1 scenario/2 children; không cộng retry hoặc old69 |

Valid0,0/1,1 tái dùng M01/M02; wrong record.count/fragment.count tái dùng M17/M18. I05 `(9,10)` đồng thời index=K, đếm một. I02/I03 `(0,1),(1,2)` vẫn trong range và chỉ equality sai; I04 `(1,0)` reject. Missing/empty/negative/non-numeric và bothmissing đều reject. Negative giữ UUID/bodyhash, initializer015Calls0 và 0 CHUNK_REQUEST. M23 chỉ chứng minh017 check UUID format, không backend manifest membership.

19 native children từ009 được capture trước010, index=seq0..K−1. Hash trước010/sau010/sau017/sau015 bằng nhau; VALID_METADATA exclusivity, một terminal capture và một event015/UUID. 19 real queries mỗi query10 events/11 lineage nodes, không cộng thành business records hoặc test. EMPTY0 child/0 splitter invocation, guard mô phỏng. Không có HTTP CHUNK. Fixture staging/API009/PREPARE/MANIFEST là SYNTHETIC_BOUNDARY; không producer/backend proof.

### Attempts và hiệu chỉnh harness

[Results từng command](../../../runtime/target/g3b1-fix01-20261228T053123222Z-76150387/results) giữ start/end/status/error; timestamp UTC trong JSON tương ứng +07:00 trong báo cáo. Không đổi failed invocation thành PASS:

| Commands | Actual / xử lý |
|---|---|
| 001 | Catalog pinned runtime đạt |
| 002–008 | Fresh bootstrap failures: sensitivity phải ở config cùng properties; flags-only bị API bỏ qua; deepEqual thô gặp Authorization masked.007 diagnostic không in giá trị.008 đã sửa sensitivity nhưng assertion masked-value thất bại |
| 009 | Control tiếp tục cùng raw đã giữ ở input005, không republish;2 native children đúng và bị guard cũ reject |
| 010 | Single-token index correction; exact NOT/11 other processor configs giữ |
| 011–017 | Native J, M, I, X, N, provenance và candidate/import đều đạt |
| 018 | Scoped scan FAIL vì synthetic login identifier tại import-status.body.revision.lastModifier; giữ scan/command result cũ |
| 019 | Che riêng actor thành SYNTHETIC_OPERATOR; không password/token/key, không đổi runtime/assertion. Quét exact/16char fragments UTF-8/UTF-16LE và JWT đạt0 findings |
| 020 | Stop đúng owned runtime; supervisor exit0, không thành test mới |

[Actor redaction evidence](../../../runtime/target/g3b1-fix01-20261228T053123222Z-76150387/import-actor-redaction.json) lưu hash trước/sau, không giá trị gốc. [Scan018](../../../runtime/target/g3b1-fix01-20261228T053123222Z-76150387/fix01-live-credential-scan-attempt018.json) giữ nguyên. Source export giờ che actor trước lưu; configure helper giữ dynamic sensitivity khi cập nhật. Descriptor005Authorization sensitive=true như core cũ; không đổi auth policy/ACK/retry/receipt. Không mở DPAPI hoặc credential cũ.

Runtime/import semantic diff chỉ017 equality và scoped comments. P05/S09/S14 sửa active formula; P01/P03/P09/P10/P11/S07/S10/S15 giữ. Giữ200/201/raw limit, ordinal/manifest/backend409/error semantics và whole DF-TC-073 NOT_RUN. Generator/oracle độc lập; metadata seeds không thay native009.

### RAM, queue và cleanup

Physical total16.849.293.312 byte; required6.054.213.223 byte, reserve20%=3.369.858.662,4 byte. Helper512MiB, heap1GiB trong cap2GiB/CPU2, memory-swap=memory. Fresh sampler preflight riêng đạt, không thay runtime screening.

| Fresh runtime sample (+07:00) | Available bytes | Kiểm |
|---|---:|---|
| 12:37:10.552 | 7.229.972.480 | Mẫu1, fresh API |
| 12:37:20.952 | 7.231.369.216 | UTC gap10.400ms/QPC10.399,0683ms |
| 12:37:31.333 | 7.272.026.112 | UTC gap10.381ms/QPC10.386,0023ms |
| 12:37:32.378 | 7.254.253.568 | Mẫu4 độc lập ngay trước start12:37:32.681; VMavailable7.269.625.856 byte kiểm riêng |

Minimum sampled Windows Available4.574.666.752 byte≈4,260GiB, trên reserve;555 host samples/108 resource samples. Cgroup peak2.147.504.128 byte, transient cao hơn cap20KiB; max counter6967/CPU throttling ghi nhận, không coi cap là RSS breakdown. Swap/OOM/oom_kill/restart tự động0. Sampled host CPU peak47,66%;18 VM CPU/load snapshots, minimum VMavailable5.654.454.272 byte. Minimum free C24.002.113.536/D176.480.620.544/Docker962.839.703.552 byte, đều>10GiB. Không JVM RSS/cache peak, không NFR-009/full-stack benchmark hoặc khẳng định không spike giữa mẫu/host paging.

Owned NiFi72a171c219de… dừng12:55:41.175274+07:00, exit0/OOMfalse/restart0; wrapper/supervisor exit0. Process cleanup12:56:32+07:00:0 owned supervisor/sampler,0 listener trong tập18443/18444/8080/13308/13309/13318/13319, không active probe8080. RAM sau dừng6.064.308.224 byte. 70 protected containers/AI5 và passive8080 khớp selected metadata trước/sau; không suy DB contents từ metadata. Chỉ namespace FIX01 mới bị stop; không Docker/WSL restart, prune, network cũ hoặc DB/AI mutation.

Giữ stopped container/internal network mới/5named volumes/4repository-state binds/raw/fixtures/errorqueues. Tmpfs credentials mất khi stop; không DPAPI mới, không tự restart encrypted retained flow bằng keys mới. Credential scan scoped trước dừng đạt, không chứng nhận toàn repository hoặc protected resources sạch secret. QA phát hiện pipe PowerShell làm mất dấu ở phần Markdown vừa bổ sung; đã viết lại phần mới bằng UTF-8 trực tiếp, giữ prefix lịch sử; final QA kiểm lại encoding/links bên dưới.

### Trạng thái task và phạm vi chưa chạy

T005 PARTIAL vì backend commit/409; technical T006 index/normalization runtime đạt riêng; toàn T006/G3B.1 PARTIAL do P09 prerequisite. Gate0 PARTIAL/full Gate A/B–E NOT_RUN. F04-08/09/14, CHUNK expansion, backend/SQL receipts, PG02/ACK/retry/retention/load/browser NOT_RUN trong FIX01; không chạy lại F04/restart. Không đổi task/requirement/test mapping, dependency, effort hoặc RTM; actual effort UNKNOWN,82tasks/100edges/164h estimate/100h target giữ. Không T007–010/G3B.2/G4/G6/G9/P1/PRE01.

### Chốt sau publication và QA tài liệu

**FIX01 PASS / G3B1-F01 CLOSED.** 9/9 native journeys, 284 records/19 native children, EMPTY và 48 component regression cases đạt; 58 canonical entries hậu sửa. Guard cũ/control, failed attempts và old69 ledger vẫn riêng. Core SHA-256 mới `b8fd583e06b34b35e2fad6863b95ef7001b13da5e24767b20a4e6ee9ec3023d9`, phát hành13:01:41.817+07:00; prior SHA `67fceda615e45d2dce5f618a5185ee0182e5303709de5a5945694890b84f2d73` giữ trong snapshot.

[Pre-publication static QA](../../../runtime/target/g3b1-fix01-20261228T053123222Z-76150387/fix01-static-qa.json) đã kiểm39 MJS/6 PowerShell/6 Markdown và106 local links trước phần chốt này. [Final QA](../../../runtime/target/g3b1-fix01-20261228T053123222Z-76150387/fix01-final-qa.json) kiểm lại links/UTF-8/prefix/hash/status sau publication, kèm path/hash của toàn bộ thay đổi. Cả226 inherited porcelain-v2 status entries giữ nguyên; 12 entry mới đều là harness trong whitelist. Không có tracked/staged mutation mới, diff/cached-diff check đạt. Hai tracked frontend modifications kế thừa vẫn giữ hash/status, không phải thay đổi FIX01.

Live credential scan trước stop đã kiểm exact synthetic values và16char fragments UTF-8/UTF-16LE; final document scan kiểm thêm JWT/private-key patterns. Không dùng kết quả này chứng nhận toàn repository hoặc protected data. Báo cáo không chứa plaintext synthetic credential; đổi phần chú thích/tiếng Việt sau dừng không lấy credential từ runtime. Chỉ ghi observation metadata cho70 containers/AI5, không khẳng định nội dung DB bất biến.

**T005 PARTIAL / technical T006 PASS scoped FIX01 / whole T006 PARTIAL / G3B.1 PARTIAL / Gate0 PARTIAL / full Gate A/B–E NOT_RUN.** Không nâng whole DF-TC root, không đổi schema/API/ACK/retry/receipt/RTM/dependency/effort. Không bắt đầu T007–010/G3B.2. Runtime/helper của FIX01 đã dừng, volume/state/raw/failed queues và evidence giữ để review.
