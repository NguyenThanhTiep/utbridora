# G0.4B final corrections — F01–F05

| Thuộc tính | Giá trị |
|---|---|
| Document ID | C-DOC-02 |
| Version / date | G0.4C v1.0 / 23/12/2026 |
| Status | PLANNING_BASELINE; application implementation NOT_STARTED; runtime NOT_RUN |
| Baseline | G0.4B-R2 v1.2, 19 nguồn đã đối chiếu SHA-256; branch feature/utb-dataflow, HEAD e5b2cc25ab62a050882fee15291412c9a5ab6f0f |
| Related | [Điều hướng ](README.md), [Backlog chuẩn ](09_IMPLEMENTATION_BACKLOG_AND_DEPENDENCIES.md), [Audit](13_G04C_PLANNING_AUDIT_RESULT.md) |

## Hiệu lực và evidence

Đây là **G0.4C — Approved corrections and planning baseline**. F01/F02 HIGH, F03/F04 MEDIUM, F05 LOW do người dùng cung cấp trong prompt G0.4C. Chỉ hiệu chỉ nhthiết kế; không gọi là runtime fix đã triểnkhai. Nguồn chuẩn correction tại đây, test cases ở [11](11_TEST_EXECUTION_AND_ACCEPTANCE_PLAN.md). Các kết quả R1/R2 cũ giữ lịch sử, không dùng để phủ định finding mới.

## F01 — ACK truncation

Before: capture4096 bytes, có thể nhận 4097 bytes mà4096 đầu là JSON hợp lệ; regex chỉ kiểm phần bị cắt. After: business ACK vẫn ≤4096UTF-8 bytes; **ưu tiên A: capture 4097 bytes + strict ASCII ACK grammar + explicit media/encoding guard**. Không thêm processor; sử a007/011/012/013/018.

| Phương án | Byte/encoding proof | Original/retry | Effort/dependency | Kết luận |
|---|---|---|---|---|
| A capture vượt limit | Capture4097 raw representation bytes; chỉ chấp nhận ASCII JSON grammar hiện có; khi charsetUTF8, mỗi accepted code unit đúng 1byte. Không dùng charcount cho Unicode tổng quá t | Attribute trên Original; giữ manifest/chunk bytes/key; boundedretry | Không thêm processor/service; cần chứng minh decoder/headers/EL đúng bản | DESIGN_PREFERRED; GateA bắt buộc |
| B response content bounded trước parse | Đọc full response content hoặc bounded reader có sentinel; đo actualbytes trước decode, correlate request bằng tx/unit; khôngtin Content-Length | Phải giữ Original và joinACK đúng attempt; timeout orphan xửlý riêng | StockInvokeHTTP có thể ghi fullcontent trước queue; cần quota/streambound, wait/notify/correlation hoặc custom component | Fallback change proposal nếu A không chứng minh; không tự tính vào 18 instances |

Contract ACK chỉ chứa flat6MANIFEST hoặc 12CHUNK fields đã quy định: UUID, enum, boolean và unsigned numbers; không có human text. JSON whitespace chỉ TAB/LF/CR/SPACE. Enforce byte-representation ASCII range U+0009/U+000A/U+000D/U+0020–U+007E trước length/schema; reject BOM, U+FFFD, Unicode field values/whitespace, malformed UTF8. Đây là refinement transport của ACK typed schema, không hạn chế Unicode source records/báo cáo.

HTTP response yêu cầu application/json, charset absent (JSON UTF8) hoặc UTF-8; từ chối UTF16/khác/duplicateambiguous charset. Gửi Accept-Encoding: identity, không chấp nhận Content-Encoding khác identity/absent. Enable response headers on Original với reserved prefix df.http.response.; whitelistheaders, không choheaderghiđètrusted df.expected/config. Headers và df.receipt bị 018clear mỗi attempt. Nếu installedHTTPclient tự decompress/removeheader, GateA phải chứng minh representation được đếm là UTF8 JSON sau contentcoding; không suy wirebytes từ string. Không chứng minh được thì BLOCKEDchoA, dùng Bquaexplicitdesignchange.

Proof: gọiN là bytes được capture, min(actual,4097). UTF8decoder tham chiếu dùng newString, không bỏ byte lỗi. Nếu prefix4097toànASCII thì length4097→reject. Nếu có multibyte/malformed/BOM thì strict ASCIIgate→reject. NếuacceptedASCIIlength≤4096 thì dưới giả địnhcapture/decoder trên không thể cheoversizeprefix. Vìvậy validJSONprefix+whitespace4096 rồi invalidsuffix không success. Content-Length missing/lying/chunked không thamgia quyết định; Content-Length chấp nhận không phải proof.

Pseudocodethiết kế: clearACK→HTTPcapture 4097→media/encoding+ASCII→length1..4096→strictshape+currentattempt+identity/counts→success; bất kỳfail→contract_error→014 tối đa3attempts/unit, Original/key/body giữ. Không giả receipt mới; backend có thể đã commit nên F02 phải replay trước newstatecheck.

Đối chiếu [InvokeHTTP](https://nifi.apache.org/components/org.apache.nifi.processors.standard.InvokeHTTP/) và [Apache source onTrigger](https://raw.githubusercontent.com/apache/nifi/main/nifi-extension-bundles/nifi-standard-bundle/nifi-standard-processors/src/main/java/org/apache/nifi/processors/standard/InvokeHTTP.java): bytebuffer/capture và charset decode là reference SOURCE_VERIFIED_PUBLIC_MOVING_MAIN, không phải installedbinaryproof; tag2.13.0 rawsource khôngtruy cập được tại G0.4C. GateA ghi exactversion/digest, behavior của stream, headerprefix, decoder và 4096/4097fixtures. [EL guide](https://nifi.apache.org/nifi-docs/expression-language-guide.html) chỉ là reference; expression còn NEEDS_RUNTIME_VERIFICATION.

## F02 — Receipt-first replay

Before: guard PREPARED/COMPLETE0 chung có thể từ chối CHUNK cuối sau COMPLETE. After: manifest prepared là immutable proof, không đồng nhất current run state.

**Bổ sung F02 ngày26/12/2026 — G3A-FIX03-DEC-001 USER_CONFIRMED:** [quyết định cửa sổ cố định14ngày](00_APPROVED_IMPLEMENTATION_BASELINE.md#g3a-fix03-receipt-policy) có hiệu lực cho PREPARE và CHUNK. Trong trình tự replay bên dưới, sau current authority/ROOT/run/binding/hash/proof và trước trả original response, kiểm `nowUTC` ở microsecond với `committed_atUTC + 14×24h`; tại/sau biên trả409 `DF_MISSING_CONTENT`/`RECEIPT_EXPIRED`, `retryable=false`, zero effect/audit. Receipt còn row/body/key/hash không được coi là absent để tạo effect. Original PARTIAL giữ nguyên khi current COMPLETE; mỗi receipt có mốc riêng. Không áp TTL cho MANIFEST_CHECK/run/raw/slot mới. Không thêm config TTL, purge hoặc sửa V3. Nội dung “verified receipt200” và cột Identical replay trong matrix chỉ áp dụng khi receipt còn hạn; expired column vẫn409. Phần cleanup payload/tombstone phía sau là thiết kế riêng T010, chưa được triển khai bởi quyết định reader này.

Trình tự: service auth→current grant→scope/connection→validate request native types/size/mode→resolve run+immutable manifest→ROOTlock→runlock→đọc receipt bất biến trong scope sau ROOT/run locks (không lấy receipt row lock sớm)→verify key binding→hash+canonical payload/full ordinal match→return verified committed receipt200 nếu replay. Chỉ khi **không có receipt** mới xét new-effect eligibility PREPARED/PARTIAL. Effect+counts+receipt+audit commit cùng DFTX; no HTTPtrongTX. Reader không trả receipt trước current authorization.

UQ(scope, connection, run, chunk_seq) không gồm hash; cùng key khác body409. Sau lock phải đọc lạimanifest/run/currentgrant version theo cùng ordering; không lockreceipt trước run. Replay không activateoldgeneration hoặc advancewatermark. Storedcanonicalproof phải đủ sosánh; chỉ hash có thể không đủ nếu phần cònthiếu do retention. Auth denial xảyra trướcstate/receiptdisclosure.

| State | New CHUNK | Identical replay | Samekey differentbody | Missingreceipt | Wrongmanifest | Revokedgrant | Expiredreceipt | Concurrentretry |
|---|---|---|---|---|---|---|---|---|
| PREPARING | 409 DF_MANIFEST_CONFLICT | 409; chưa có immutable manifest đủ proof | 409 nếu key đã bind, nếu chưa bind trả lỗi manifest trước | 409, không synthesize receipt | 409 | 403/hidden404 | 409 DF_MISSING_CONTENT | Serialize ROOT/run, không tạo effect |
| PREPARED | 200 nếu chunk/manifest/guards hợp lệ | 200 chỉ khi committed receipt và invariants được xác minh; bất nhất thì 409 | 409 DF_IDEMPOTENCY_CONFLICT | Cho new effect chỉ khi slot manifest chưa nhận | 409 DF_MANIFEST_CONFLICT | 403/hidden404 | 409 DF_MISSING_CONTENT | Một commit, loser same payload replay200 |
| PARTIAL | 200 cho manifest chunk chưa nhận | 200 original receipt | 409 DF_IDEMPOTENCY_CONFLICT | Cho next legitimate chunk, không chữa slot bất nhất | 409 DF_MANIFEST_CONFLICT | 403/hidden404 | 409 DF_MISSING_CONTENT | Lock run, unique slot, counts một lần |
| COMPLETE | 409 DF_MANIFEST_CONFLICT;0new effect | 200 original receipt; không đổi active generation | 409 DF_IDEMPOTENCY_CONFLICT | 409 DF_MANIFEST_CONFLICT reason MISSING_RECEIPT | 409 DF_MANIFEST_CONFLICT | 403/hidden404 | 409 DF_MISSING_CONTENT;0effect | Cả hai retry200 cùng receipt;0newaudit |
| QUARANTINED | 409 DF_MANIFEST_CONFLICT | 200 chỉ khi receipt/immutable binding còn trusted; integrity failure thì 409 | 409 DF_IDEMPOTENCY_CONFLICT nếu binding/proof hợp lệ | 409 DF_MANIFEST_CONFLICT | 409 DF_MANIFEST_CONFLICT | 403/hidden404 | 409 DF_MISSING_CONTENT | Replay read-only; không unquarantine |
| FAILED | 409 DF_MANIFEST_CONFLICT | 200 nếu proof trusted; thất bại transport không tự là FAILED DB | 409 DF_IDEMPOTENCY_CONFLICT nếu proof hợp lệ | 409 DF_MANIFEST_CONFLICT | 409 DF_MANIFEST_CONFLICT | 403/hidden404 | 409 DF_MISSING_CONTENT | Không reopen/new effect |
| MISSING_CONTENT (availability, không enum run mới ) | 409 DF_MISSING_CONTENT nếu cần proof đã mất | 200 khi receipt+canonical binding đủ còn; nếuthiếu proof409 | 409 DF_IDEMPOTENCY_CONFLICT nếu đủ proof so sánh | 409 DF_MISSING_CONTENT | 409 DF_MANIFEST_CONFLICT khi xác minh được | 403/hidden404 | 409 DF_MISSING_CONTENT | Không dựng raw/receipt giả |

MISSING_CONTENT là availability view, không thêm run enum. Serviceinvalid401/403; actorwrongscopehidden404; grant revoked403 hoặc hidden404theocanonicalguard. Errorcodes reuse DF_IDEMPOTENCY_CONFLICT, DF_MANIFEST_CONFLICT, DF_MISSING_CONTENT; reason MISSING_RECEIPT/RECEIPT_EXPIRED là diagnostic detail, không endpoint/table mới.

Requiredproof21 records:chunk0=20commit→PARTIAL; chunk1=1commit→COMPLETE; dropACK;retrychunk1samekey/body→200originalreceipt,2CHUNKreceipts,21terminal,0duplicateoccurrence/result/link/counter/effectaudit. Two concurrent retries trả cùng receipt. Activegeneration đổi vẫn read-onlyreplay được nếuauthority/binding/proofcũ còn hợp lệ; không coirun cũ là currentcoverage.

## F03 — Transport không là database state

Bảng sau định nghĩa18 tình huống. NiFi/HTTP/DFdurable/coverage/confirmation/UI là các trục độc lập. UNKNOWN phải được giữ nếu không có durableproof; không thêm healthAPI, notificationendpoint hoặc transportstatetable.

| Tình huống | NiFi | Backend biết | DB effects | Receipt | Coverage | Confirm | UI | Operator | Recovery | Evidence |
|---|---|---|---|---|---|---|---|---|---|---|
| Chưa list file | Không FlowFile | Không biết file; không tự FAILED | 0 | Không | UNKNOWN/MISSING | Không với required source | Chưa tiếp nhận nguồn | Kiểm inbox/producer/list state | Publish đúng contract | Producer+listing evidence |
| FetchFile lỗi | Retained failure | Có thể chưa có run | 0 | Không mới | UNKNOWN/MISSING | Không nếuthiếu required source | Chưa đọc được tệp | Kiểm quyền/file | Fetch lại cùng generation; budget rõ | Fetch provenance+raw presence |
| RAW chưa tới backend | Failure/timeout | UNKNOWN; có thể 0run | Không suy từ timeout | UNKNOWN | UNKNOWN/MISSING | Không nếu chưa có đủ durable proof | Chưa xác minh tiếp nhận | Scoped reconcile | Samekey bounded retry | HTTP timeline+DB scoped query |
| RAW rollback | Failure/5xx | Nếu có rollback proof:0commit; client thườngUNKNOWN | 0DB mới; raw orphan có thể còn | Không mới | Chưa đủ | Không | Tiếp nhận chưa xác minh | Kiểm rollback/orphan | Samekey retry | TX log sanitized+DBdiff |
| RAW commit mất ACK | Retrying/exhausted | Run PREPARED hoặc COMPLETE0 đã có thể tồn tại | PREPAREdurable | PREPARE có | Theo durable run | Chỉ đủ business proof+freshguards | Tiếp nhận gần nhất; transport chưa xác minh | Reconcile same generation | 009replay cùngbytes/key | Receipt/rawhash/correlation |
| Empty COMPLETE0 | Empty terminal | COMPLETE0 từ009; không guardflagdurable | 0source rows/chunk receipts | PREPARE | SOURCE_SNAPSHOT_COMPLETE/EMPTY | ExplicitEMPTYack+otherwork+freshguard | Nguồn rỗng đã xử lý | Không tạo task giả | Không cần CHUNK | 009proof+manifest0 |
| Empty guard failure | Retained contracterror | VẫnCOMPLETE0 nếu 009commit | 0guardwrite | PREPARE | BusinessEMPTY; transportUNKNOWN | Không lấyACK là m DBgate; giữ EMPTYwarning | Không chứng minh toànpipeline thành công | Kiểmcontract | Bounded guard retry; no rollback | NiFifailure+DBbusiness proof |
| Empty guard lostACK | Retrying | VẫnCOMPLETE0 có thể | 0guardwrite | PREPARE | BusinessEMPTY | Như trên | Xử lý nguồn rỗng; ACK chưa xác minh | Reconcile | Guardread-onlyretry | HTTP/DBseparateproof |
| Nonempty guard failure | Contracterror | PREPARED nếu chưa CHUNK | 0guardwrite | PREPARE | PARTIAL/UNVERIFIED | Không trước terminal đủ | Lô chưa xử lý đầy đủ | Giữarray/original | Sửa contract; budget | Guardfailure+missingreceipts |
| Metadata chặn trước HTTP | 017retainederror | Không biết lỗi NiFi; không DBerror tự phát | 0CHUNK | Không mới | PARTIAL/MISSING | Không nếuthiếu terminal | Nguồn chưa đủ dữ liệu đã xử lý | Kiểmexpected/extracted attrs | Không đổikey/bypassgate | 0HTTPCHUNK+provenance |
| Chunk đầu commit/sau lỗi | Retrying/exhausted | PARTIAL nếu có receipt đầu | 20occurrences ví dụ | CHUNK0 | PARTIAL | Không | Đã xử lý một phần | Xác minh missingseq | Retryseq1samekey | Receiptset+counts |
| Chunk cuối commit mất ACK | Transporterror | COMPLETE có thể | 21terminal ví dụ;0 lần 2 | CHUNK0/1 có | Businesscomplete; transportUNKNOWN | Theo durableproof/currentguards | Đã xử lý; đang xác minh gửi | Receipt-first F02 | Samekeyread-onlyreplay | 2receipts/21terminal |
| Exhausted trước commit | Errorqueue | UNKNOWN; chỉ 0 nếu có proof | Không suy từclient | UNKNOWN/none | UNKNOWN/PARTIAL | Chặn khi chưa đủ proof | Hết lần thử; kết quả chưa xác minh | Read-only reconcile | Operator riêng có budget/runbook | 3attempts+DBdiff |
| Exhausted saucommit | Errorqueue | COMPLETE/PARTIAL đã commit có thể | Không rollback giả | Durable nếu retained | TheoDB | TheoDBproof+guards | Transport lỗi; business có thể đã nhận | Reconcile | Samekey proof;0duplicate | Receipt/counterbeforeafter |
| NiFi restart | Queued/recovered | Không đổi DB chỉ vìrestart | Chỉcommits cũ | Như trước | Không tự FRESH | Không nâng eligibility | Trạng thái vậnchuyển chưa xác minh | Kiểmrepos/state | Resume samekey/counter | Queue+state+DBdiff |
| Backend unavailable | HTTPfailure | Last known, currentUNKNOWN | Không suy0/FAILED | Last known | STALE/UNVERIFIED | Không xác nhận mớithiếu currentproof | Chưa lấy dữ liệu mới | Operator kiểm đúng stack | Boundedretry; không resetkey | Timeout+lastSuccess |
| Access revoked | NoRetry/denied | Không lộ state/receipt trái scope | 0unauthorizedeffect | Không trả cho actor bị thu hồi | UNVERIFIED/RESTRICTED | Không | Không còn quyền | Dừngauto; không fallbackadmin | Cấp lại quyền hợp lệ rồi reconcile | 401/403/hidden404+audit |
| Raw retention expired | Content unavailable | Availability MISSING_CONTENT; run cũ không tự FAILED | 0rebuild giả | Receipt có thể còn | Theo metadata; proofthiếu thì UNVERIFIED | Chặn nếu proof cần bị mất | Nộidunggố chế t hạn lưu | Kiểmretention | Nguồngeneration mới; fullreplaydeferred | Retentionmetadata+receiptavailability |

UI/API001/005 bổ sung projection nullablelastReceivedAt từPREPAREcommitted_at; lastSuccessfulProcessingAt từterminalbatchdurable; lastFeedbackSynchronizationAt từreport_sync successfulobservation. Per-source derived fields lấyexistingtimestamps, không persist trùng table mới. lastReceived không phải lastfilepublished; coverage chỉ snapshot nguồn hệ thống đã biết. UI phải ghi “Lần tiếp nhận gần nhất ”, không “Mọi nguồn đã đồng bộ ” chỉ từtimestamp. COMPLETE0confirm dùng 009business proof+explicitEMPTYack+currentauthority/otherselectedwork; không query guard-successflag không tồn tại.

## F04 — Scheduling và discovery

Currentcore giữ 18instances/10types/2PG:2ListFileTimer5sec/tasks1 và 16downstreamTimer0sec/tasks1. Oldtest2ListFile/14downstream là HISTORICAL_SUPERSEDED_BY_G04C_F04; không acceptancecurrent.

| Listingstrategy | Equal/latemtime | State/dependency | Lựa chọn |
|---|---|---|---|
| Tracking Timestamps | Không bảo đảm latefile cũ watermark; equalmtime phải test đúng version | Managedlocalstate; không cache mới | Fallback chỉ trustedproducerfreshstrictlymonotonicmtime; copiedoldmtimerepublish mới |
| Tracking Entities | Theoentitykey/mtime/size trongtrackingwindow; oldfile ngoài window vẫn có thể bỏqua | Persistentcache client/server, NAR,privateendpoint/ownedstorage; restartdurability phải chứng minh | Preferred conditional GateA; không tự cấp quyền cài/bật cache tại G0.4C |
| No Tracking | Thấy lại mọieligiblefile, bao gồm oldmtime | Có thể relist liên tục, requests bất kểperFlowFileretrybudget | Chỉsingle-list diagnostic/operatorrecovery; không defaultautoingest |

[Apache ListFile](https://nifi.apache.org/components/org.apache.nifi.processors.standard.ListFile/) mô tảwindow/cache và cácstrategy; [MapCacheServer](https://nifi.apache.org/components/org.apache.nifi.distributed.cache.server.map.MapCacheServer/) / [client](https://nifi.apache.org/components/org.apache.nifi.distributed.cache.client.MapCacheClientService/) là candidatescontroller services, không processor. Đánh giá dependency:haiCSbổsung và persistentownedvolume/privateport, NARavailability,quota/eviction/restart/loststate cần GateAproof. Khôngredis/externalsystemmặc định. Chưa đủ proof→INCONCLUSIVE; không promote productionstrategy hoặc tuyênbố đã thêm cache.

Producercontract:trustedregularfiles; write.part→close/fsyncwhenavailable→atomicrenameready; samefilesystem; UUIDgeneration ổn định; immutablebytes;filenamejournal-UUID.ready.csv/tasks-UUID.ready.json;UTF8CSV/JSONversionknown; minage5s. Mtime phải freshtrongtrackingwindow; filecopy giữ oldmtime phải quaproducerrepublish trước ready. Kiểm sửa lại đồng generation trả 409FILE_VERSION_CONFLICT; duplicatebytesreplay; giữ nguồn đến durableproof, không auto-delete. Người vận hành không clear shared state; recovery chỉ ownedprocessor sau audit và duplicate-safetyproof.

## F05 — Allocation

EST-006 tăng1 h nhưng R10directmapping chỉ 0.5 h. Đối chiếu lại cácmappingv1.2 không có evidenceđộc lập cho0.5 h còn lại: giữ ALLOCATION_UNRESOLVED, LOW, không bị a. 113 h không đổi; không cộng0.5 h lần hai. Planningreforecast164 h là ledger mới, có 12hreserve một lần, actualUNKNOWN. Không tạo approvalvòng riêng.

## Affected files và test binding

| Finding | Spec sources | Implementation tasks | Tests | Runtime |
|---|---|---|---|---|
| F01 | 07,09,13,14,15,16 | DF-G3-T007,DF-G3-T008 | C-F01-01–13;DF-TC-047/070 | NOT_RUN |
| F02 | 07,08,10,13,14,15 | DF-G3-T004,DF-G3-T010 | C-F02-01–09;DF-TC-018–026 | NOT_RUN |
| F03 | 07,08,09,10,12,13,14,15 | DF-G4-T005,DF-G7-T001 | C-F03-01–18 | NOT_RUN |
| F04 | 09,14,15 | DF-G3-T005,DF-G3-T009 | C-F04-01–14 | NOT_RUN |
| F05 | 01,16 | Không newimplementationtask; historicalallocationreview | Effortledgerarithmetic | N/A |

Chỉ các file whitelist được sửa; README/00/03/17 đồng bộ phê duyệt. Không sử afiles05/06/11vì ngoài whitelist; chúng vẫn là v1.2inherited và được áp dụngcurrentoverlay từREADME.

### F02 — Khóa và cleanup đã làm rõ tại static review

Receipt lookup/replay là scoped immutable read sau ROOT/run locks, không lock child receipt trước work/link. Mọi writer và retention cleanup phải dùng cùng ROOT/run ordering. Với new effect: sau kiểm tra absence dưới khóa parent, lấy work/link locks theo UUID đã sắp xếp rồi ghi effects và receipt/audit cuối transaction. Existing receipt không bị sửa khi replay. Cleanup có thể loại response payload theo retention nhưng phải giữ durable key/hash binding/tombstone để không cho effect cũ chạy lại; không tự thêm bảng tombstone nếu row hiện hữu đủ. Gate B phải chứng minh isolation và cleanup race này trên MySQL.

### Receipt replay và trạng thái tại thời điểm commit

Original receipt, kể cả trường runState, phản ánh thời điểm chunk đó commit. Ví dụ replay chunk 0 sau khi run đã COMPLETE vẫn có thể trả receipt gốc ghi PARTIAL; không sửa receipt cũ thành trạng thái mới và không dùng ACK đó để lùi durable current run/coverage. UI đọc current state qua API005/001 hiện hữu; NiFi chỉ xác minh delivery proof đúng immutable binding, không suy current database state từ receipt lịch sử.
