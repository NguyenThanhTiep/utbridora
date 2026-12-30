# Apache NiFi implementation plan

| Thuộc tính | Giá trị |
|---|---|
| Document ID | C-DOC-06 |
| Version / date | G0.4C v1.0 / 23/12/2026 |
| Status | PLANNING_BASELINE; application implementation NOT_STARTED; runtime NOT_RUN |
| Baseline | G0.4B-R2 v1.2, 19 nguồn đã đối chiếu SHA-256; branch feature/utb-dataflow, HEAD e5b2cc25ab62a050882fee15291412c9a5ab6f0f |
| Related | [Điều hướng ](README.md), [Backlog chuẩn ](09_IMPLEMENTATION_BACKLOG_AND_DEPENDENCIES.md), [Audit](13_G04C_PLANNING_AUDIT_RESULT.md) |

## Prerequisite và boundaries

NiFi chịu discovery/fetch, record transformation, routing, split, bounded delivery/retry, back pressure và FlowFile provenance; SpringDF giữ native parsing/business validation/receipt transaction; SQL giữ constraint/counters/query. Không cho NiFi ghi UTBDB hoặc gọi submit/review. Currentcore18instances/10types/2PG; P1collector tách riêng.

G1 chọn/pin release2.x, JRE, NAR theo installedcatalog. [Admin guide](https://nifi.apache.org/nifi-docs/administration-guide.html) ghi Java21 và nhu cầu diskrepositories; không chứng minh máy đủ tài nguyên. Không auto-upgrade rootJava/Boot. Required bundles: standard processors, attributes, record reader/writer, TLS; exactartifact version phải chụp GateA. Cache client/server là conditional candidate đã đánh giá F04, không tự bật.

MinimalGateA: ownedHTTPS/privateidentity/parameters, rawstore/inbox permissions, stableproducer, realminimalAPI009/010DF+MySQLreceipts; stubACKserver chỉ initialprobe. Không ép GateA PASS trước prerequisitecode.

## Controller Services / parameters

| T hành phần | Cấu hình đề xuất | Status / bảo vệ |
|---|---|---|
| JsonTreeReader | Explicit lexical schema v1; không infer native values để coercion | OFFICIAL_DOC_REFERENCE; exactversion NEEDS_RUNTIME_VERIFICATION |
| JsonRecordSetWriter | JSONarray, giữ envelope ordinal/native fields | NEEDS_RUNTIME_VERIFICATION |
| SSL Context | Approved privateTLS trust; không disableverify | NEEDS_RUNTIME_VERIFICATION |
| Tracking cache client/server | Owned persistentstore/privateendpoint, quota/restart/eviction test | DESIGN_PROPOSED_CONDITIONAL; chưa bật, không processor |
| Parameter Context | Fixed URLs/connection/schema/week, trusted paths | Không lấyURL/actor từheader khôngtin cậy |
| Sensitive service key | Provision sauapproval, route/scope separated | Không plaintextdocs/attrs/provenance |
| Queues/retention | Target3FlowFiles/128KiB, tasks1; owned raw/content/state dirs | Measure atGateA; không broadvolume actions |

## Processor inventory — nguồn cấu hình chuẩn

Properties từ component reference cần verify exact installedrelease. Currentoverride F01:007/011capture4097bytes, limitACK4096;012/013ASCII/media/encoding/attempt guard;018clearresponseheaders. F04listingstrategy conditional theo[correction01](01_G04B_FINAL_CORRECTIONS.md).

| Processor ID | Display/type/PG | Purpose/input/output | Required properties / services | Schedule/tasks/status |
|---|---|---|---|---|
| DF-PROC-001 | ListFile journal; ListFile; PG-01 | inbox/journal/*.ready.csv → file listing | Input Directory fixed journal; File Filter ready suffix; Minimum File Age 5 sec; Recurse Subdirectories=false; no Record Writer; F04 conditional TrackingEntities, fallback controlled timestamps | Timer driven 5 sec / 1; DESIGN_PROPOSED/NEEDS_RUNTIME_VERIFICATION |
| DF-PROC-002 | ListFile tasks; ListFile; PG-01 | inbox/tasks/*.ready.json → file listing | Như 001 với task directory và JSON suffix; F04 conditional TrackingEntities, fallback controlled timestamps | Timer driven 5 sec / 1; DESIGN_PROPOSED/NEEDS_RUNTIME_VERIFICATION |
| DF-PROC-003 | Fetch raw; FetchFile; PG-01 | listing → raw bytes | File to Fetch từ absolute.path/filename; Completion Strategy=None | Timer driven 0 sec / 1; DESIGN_PROPOSED/NEEDS_RUNTIME_VERIFICATION |
| DF-PROC-004 | RAW unit initializer; UpdateAttribute; PG-01 | raw→trusted config attrs | stageRAW/retries0; fixed df.config.connectionId/schema/week/generation/correlation; delete stale df.expected.*, df.chunk.*,ACK/HTTP attrs; do not delete newly-set config/counter; Store State=Do not store state | Timer driven0sec /1; DESIGN_PROPOSED/NEEDS_RUNTIME_VERIFICATION |
| DF-PROC-005 | HTTP raw prepare; InvokeHTTP; PG-01 | raw bytes → HTTP 009 response lexical array | HTTP Method=POST; HTTP URL fixed 009; Response Generation Required=false; Response Body Ignored=false; body binary; service header sensitive | Timer driven 0 sec / 1; DESIGN_PROPOSED/NEEDS_RUNTIME_VERIFICATION |
| DF-PROC-006 | Read lexical envelopes; ConvertRecord; PG-01 | JSON array → typed lexical records | Record Reader=JsonTreeReader schema v1; Record Writer=JsonRecordSetWriter array | Timer driven 0 sec / 1; DESIGN_PROPOSED/NEEDS_RUNTIME_VERIFICATION |
| DF-PROC-007 | Whole-envelope guard; InvokeHTTP; PG-02 | Unmodified array009 →same Original +guard ACK | POST010; X-Delivery-Mode=MANIFEST_CHECK; X-Run-Id/key=runId; Response Body Attribute Name=df.receipt; Size4097 (capture only); Response Generation Required=false; JSON body; TLS/service identity | Timer driven 0 sec / 1; DESIGN_PROPOSED/NEEDS_RUNTIME_VERIFICATION |
| DF-PROC-008 | Normalize record values; UpdateRecord; PG-01 | envelopes → normalized title/status | Replacement Value Strategy=Record Path Value; /normalized/title=trim(/fields/title); /normalized/status=toUpperCase(/fields/status); reader/writer v1 | Timer driven 0 sec / 1; DESIGN_PROPOSED/NEEDS_RUNTIME_VERIFICATION |
| DF-PROC-009 | Split delivery chunks; SplitRecord; PG-01 | ≤200 envelopes → ≤10 chunks | Records Per Split=20; JsonTreeReader/JsonRecordSetWriter | Timer driven 0 sec / 1; DESIGN_PROPOSED/NEEDS_RUNTIME_VERIFICATION |
| DF-PROC-010 | Extract chunk metadata; EvaluateJsonPath; PG-01 | chunk unchanged→df.chunk.* | Destination=flowfile-attribute; Return Type=scalar; Path Not Found Behavior=ignore (never skip); Null Value Representation=empty string; paths runId/chunkSeq/chunkKey/connectionId từ first envelope; required attrs luôn overwritten | Timer driven0sec /1; DESIGN_PROPOSED/NEEDS_RUNTIME_VERIFICATION |
| DF-PROC-011 | HTTP chunk delivery; InvokeHTTP; PG-02 | chunk JSON → original + receipt attr | HTTP Method=POST; HTTP URL fixed 010; Response Body Attribute Name=df.receipt; Response Body Attribute Size4097 (capture only); Response Generation Required=false | Timer driven 0 sec / 1; DESIGN_PROPOSED/NEEDS_RUNTIME_VERIFICATION |
| DF-PROC-012 | Read receipt on original; UpdateAttribute; PG-02 | chunk + df.receipt → parsed ACK attrs | Stateless dynamic receipt fields dùng Expression Language jsonPath; không đổi content; validate identity/count/state; F01 boundary guard before success | Timer driven 0 sec / 1; DESIGN_PROPOSED/NEEDS_RUNTIME_VERIFICATION |
| DF-PROC-013 | Route dispatch/ACK/retry; RouteOnAttribute; PG-02 | attrs→ đúng một lane | Routing Strategy=Route to Property name;12dynamic predicates mụcR03-B; unmatched→retained error; F01 boundary guard before success | Timer driven0sec /1; DESIGN_PROPOSED/NEEDS_RUNTIME_VERIFICATION |
| DF-PROC-014 | Bounded HTTP retry; RetryFlowFile; PG-02 | transient raw/chunk request → same request | Retry Attribute=df.http.retries; Maximum Retries=2; Fail on Nonnumerical Overwrite=true; Penalize Retries=true; penalty duration 5 sec; Reuse Mode=Fail on Reuse | Timer driven 0 sec / 1; DESIGN_PROPOSED/NEEDS_RUNTIME_VERIFICATION |
| DF-PROC-016 | MANIFEST unit initializer; UpdateAttribute; PG-01 | prepare response→expected attrs | stageMANIFEST/retries0; df.expected.runId/connectionId/recordCount/chunkCount←df-run-id/df-connection-id/df-record-count/df-expected-chunks, replace missing bằng empty; delete df.chunk.* và staleACK; không xóa expected vừa ghi | Timer driven0sec /1; DESIGN_PROPOSED/NEEDS_RUNTIME_VERIFICATION |
| DF-PROC-015 | CHUNK unit initializer; UpdateAttribute; PG-01 | metadata verified chunk→request | stageCHUNK/retries0; giữ expected và df.chunk.*; không chạy trongretry; không thay content/key | Timer driven0sec /1; DESIGN_PROPOSED/NEEDS_RUNTIME_VERIFICATION |
| DF-PROC-017 | Validate Chunk Metadata; RouteOnAttribute; PG-01 | Extracted+expected attrs→valid/error | Route to Property name; VALID_METADATA=P_META, INVALID_METADATA=NOT P_META; pseudocode/EL mapping bên dưới; unmatched failclosed | Timer driven0sec /1; DESIGN_PROPOSED/NEEDS_RUNTIME_VERIFICATION |
| DF-PROC-018 | Clear Attempt State; UpdateAttribute; PG-02 | Same request→clean per-attempt attrs | delete df.receipt, df.ack.*, invokehttp.*; df.dispatch.counter=current df.http.retries; không resetcounter/key/body/expected/chunk attrs; Store State=Do not store state; delete df.http.response.* | Timer driven0sec /1; DESIGN_PROPOSED/NEEDS_RUNTIME_VERIFICATION |

## Wiring, attrs, content, failure and tests

| Processor reference | Incoming / outgoing / failure | Attributes / content / retry / security | Required test/demo |
|---|---|---|---|
| DF-PROC-001 | success → 003; List state không thay DB dedupe; read error bulletin, không drop; filename/path/file.size; connection A từ config; lưu provenance + request/receipt correlation tại GateA | Create filename/path/mtime; listing only; trustedreadyregex; state/cache proof | DF-TC-042/047/069/070/073; C-F01–F04; NOT_RUN |
| DF-PROC-002 | success → 003; Giữ listing state khi restart; filename/path/file.size; connection B từ config; lưu provenance + request/receipt correlation tại GateA | Create filename/path/mtime; listing only; trustedreadyregex; state/cache proof | DF-TC-042/047/069/070/073; C-F01–F04; NOT_RUN |
| DF-PROC-003 | success → 004; failure/not.found/permission.denied → error port; Không xóa/move trước durable receipt; lỗi permission không retry mù; Giữ original filename/generation; lưu provenance + request/receipt correlation tại GateA | Fetch bytes, Completion=None; preserve source; missing/ACL retained | DF-TC-042/047/069/070/073; C-F01–F04; NOT_RUN |
| DF-PROC-004 | success→P1_RAW_REQUEST/PG02-018; Mớiunit, resetcounter đúng một lần; Fixed allowed connection/source metadata | Initialize stage/counter/key once per unit; never enter from retry loop; no body mutation | DF-TC-042/047/069/070/073; C-F01–F04; NOT_RUN |
| DF-PROC-005 | Response→RAW_RESPONSE/013; Original2xx terminate; Failure/Retry→TRANSIENT/014; No Retry→error; Response200/201 được 013 kiểm; unexpected202terminalprotocolerror, rawfile giữ inbox; Raw status/correlation; no cookie | Rawbody retained; validated009response creates immutable expected metadata; Original2xx terminate once | DF-TC-042/047/069/070/073; C-F01–F04; NOT_RUN |
| DF-PROC-006 | success→008; failure→error; Chỉ sau whole-array guard; không filter/ đổi ordinal; Reader/writer giữ count/order | Only lexical/normalized fields transform/split; keep native/ordinal/manifest; 20perchunk; never fake EMPTY chunk | DF-TC-042/047/069/070/073; C-F01–F04; NOT_RUN |
| DF-PROC-007 | Original→012; Response terminate; Failure/Retry→014; No Retry→error; MANIFEST only; khôngghiCHUNKreceipt/counters. Lỗi không rollbackCOMPLETE0 tại 009; Guard/expected identity, counter | Original body/key unchanged; capture 4097; reserved responseheaders prefix; no browsercookie; no redirects;network/5xxretry;NoRetry3xx/4xx | DF-TC-042/047/069/070/073; C-F01–F04; NOT_RUN |
| DF-PROC-008 | success → 009; failure → error port; Không sửa originalFields/fields/locator; null/type business xử lý DF từ raw; Normalization signature nifi-v1 trong manifest; lưu provenance + request/receipt correlation tại GateA | Only lexical/normalized fields transform/split; keep native/ordinal/manifest; 20perchunk; never fake EMPTY chunk | DF-TC-042/047/069/070/073; C-F01–F04; NOT_RUN |
| DF-PROC-009 | splits → 010; original terminate transport copy; failure → error port; Giữ order, không drop; chunk key đã cấp trong manifest; trên installed NiFi2.13.0 đã ghim, fragment.index bắt đầu0 và so độc lập fragment.index = df.chunk.seq tại017; fragment.count; record.count; lưu provenance + request/receipt correlation tại GateA | Only lexical/normalized fields transform/split; keep native/ordinal/manifest; 20perchunk; never fake EMPTY chunk | DF-TC-042/047/069/070/073; C-F01–F04; trạng thái toàn root/gate không tự nâng; xem FIX01 bên dưới |
| DF-PROC-010 | matched→017; failure/unmatched→P1_ERROR; matched không đủ requiredpaths;ignore/null-empty xóa stale extracted values, không đụngexpected; df.chunk.runId/seq/key/connectionId riêng | Overwrite df.chunk.*; missing path ignore policy still blocked at017; no body mutation | DF-TC-042/047/069/070/073; C-F01–F04; NOT_RUN |
| DF-PROC-011 | Original → 012; Response terminate duplicate response copy; Failure/Retry → 014; No Retry → error queue; Giữ original chunk khi ACK lỗi để retry cùng bytes/key; X-Run-Id/seq/Idempotency-Key từ verified manifest attrs; lưu provenance + request/receipt correlation tại GateA | Original body/key unchanged; capture 4097; reserved responseheaders prefix; no browsercookie; no redirects;network/5xxretry;NoRetry3xx/4xx | DF-TC-042/047/069/070/073; C-F01–F04; NOT_RUN |
| DF-PROC-012 | success → 013; ACK parse/schema/key sai → contract_error, giữ chunk request để bounded retry; receiptId/run/seq/key/state; no raw errors in attrs; lưu provenance + request/receipt correlation tại GateA | Check JSON media/UTF8/identity +ASCII then length1..4096 then stricttypedshape; no validprefix bypass | DF-TC-042/047/069/070/073; C-F01–F04; NOT_RUN |
| DF-PROC-013 | raw/manifest/chunk_send→ đúng HTTP; raw_prepare_valid→016; manifest_ack_valid_empty→terminal; manifest_ack_valid_nonempty→006; chunk_ack_valid→terminal; contract_error→014; *_retry→018; raw_contract_error/unmatched→error; Predicates disjoint theo lane/counter/schema; Xem bản gR03-B, không routevague“nonempty” | 12 disjoint stage/currentattempt predicates; no fanout; error retained/boundedretry | DF-TC-042/047/069/070/073; C-F01–F04; NOT_RUN |
| DF-PROC-014 | retry→013 stage route; retries_exceeded/failure→error queue; Initial +2 retries =3 total; retry loop không qua stage initializer; không 4xx retry mù; Persist counter/correlation/key; không reset trên retry path; lưu provenance + request/receipt correlation tại GateA | Initial+2retries=3total; counter/UUID persist through restart; exhausted retained; no4xxautoretry | DF-TC-042/047/069/070/073; C-F01–F04; NOT_RUN |
| DF-PROC-016 | success→MANIFEST_REQUEST/018; Initializer một lần; retrybypass; Expected attrs bất biến trongrun | Initialize stage/counter/key once per unit; never enter from retry loop; no body mutation | DF-TC-042/047/069/070/073; C-F01–F04; NOT_RUN |
| DF-PROC-015 | success→CHUNK_REQUEST/018; Chỉsau017VALID_METADATA; Header011từdf.chunk.* đã check, giữ key/body | Initialize stage/counter/key once per unit; never enter from retry loop; no body mutation | DF-TC-042/047/069/070/073; C-F01–F04; NOT_RUN |
| DF-PROC-017 | VALID_METADATA→015;INVALID_METADATA/unmatched→P1_ERROR; Local metadata lỗi:0HTTPCHUNK,0receipt; không retrymù; Metadata predicate/evidence theoR03-A; không contentmutation | Expected vs extracted gate; seq0 valid; invalid retained with0HTTP/0DBerror implied | DF-TC-042/047/069/070/073; C-F01–F04; NOT_RUN |
| DF-PROC-018 | success→013; Mỗiinitial/retryattemptđềuqua018 trước HTTP; không quaunitin itializer; ClearstaleACK/status; dispatchcounterfresh; provenance không secret | Clear receipt/ack/invokehttp/responseheaders; preserve key/body/expected/budget; freshdispatchcounter | DF-TC-042/047/069/070/073; C-F01–F04; NOT_RUN |

PG01→PG02 ports:RAW_REQUEST, RAW_RESPONSE, MANIFEST_REQUEST, CHUNK_REQUEST, TRANSIENT, ERROR. PG02→PG01:RAW_SEND, PREPARE_OK, VALIDATED_MANIFEST. Ports/errorconnections không tính processor và không auto-terminate retainedfailure. ListFileTimer5sec/tasks1;16downstreamTimer0sec/tasks1; Retrypenalty/backoff theo exactreleaseproof, không resetbudget.

## Diagrams

~~~mermaid
flowchart LR
 IN[Trusted ready sources] --> P1[PG01 discovery raw and records]
 P1 <-->|explicit ports| P2[PG02 delivery ACK retry]
 P2 --> DF[DF API009 and API010]
 DF --> DB[(Atomic DF receipts)]
 P2 --> ERR[Retained errors]
~~~

~~~mermaid
flowchart TD
 L[001 and 002 ListFile] --> F[003 FetchFile]
 F --> U[004 RAW initializer]
 U --> PORT[RAW_REQUEST and RAW_SEND]
 PORT --> H[005 raw HTTP]
 H --> RESP[RAW_RESPONSE to PG02]
 OK[PREPARE_OK from PG02] --> M[016 MANIFEST initializer]
 M --> MP[MANIFEST_REQUEST]
 V[VALIDATED_MANIFEST NONEMPTY] --> C[006 ConvertRecord]
 C --> N[008 UpdateRecord]
 N --> S[009 SplitRecord]
 S --> X[010 EvaluateJsonPath]
 X --> G[017 metadata gate]
 G -->|valid| I[015 CHUNK initializer]
 G -->|invalid| E[Retained error]
 I --> CP[CHUNK_REQUEST]
~~~

~~~mermaid
flowchart TD
 INPUT[RAW MANIFEST CHUNK inputs] --> A[018 attempt cleaner]
 A --> R[013 router]
 R --> RAW[RAW_SEND to PG01]
 R --> M[007 MANIFEST HTTP]
 R --> C[011 CHUNK HTTP]
 M --> K[012 boundary plus ACK guard]
 C --> K
 K --> R
 R --> EMPTY[Valid EMPTY terminal]
 R --> NON[Valid NONEMPTY return PG01]
 R --> DONE[Valid CHUNK ACK terminal]
 R --> BAD[Contract error]
 BAD --> RT[014 retry]
 RT -->|retry| R
 R -->|retry ready| A
 RT -->|exhausted| ERR[Retained error]
~~~

~~~mermaid
flowchart LR
 FAULT[Transient or invalid ACK] --> R[014 increment budget]
 R -->|under3attempts| A[018 clear stale attrs]
 A --> H[Same key and body HTTP]
 H --> FAULT
 R -->|exhausted| ERR[Retained error]
 ERR --> O[Operator read-only reconcile]
 O --> P[Durable proof or UNKNOWN]
~~~

~~~mermaid
flowchart TD
 ACK[Guarded MANIFEST ACK] --> COUNT{Expected count}
 COUNT -->|0 and chunks0| E[EMPTY terminal no CHUNK]
 COUNT -->|1 to 200| S[Convert normalize split20]
 COUNT -->|over200 or mismatch| X[Retained error]
 S --> C[1 to 10 chunks]
~~~

~~~mermaid
flowchart LR
 EX[Immutable expected metadata] --> G[017 gate]
 X[Fresh extracted run key seq count] --> G
 G -->|seq0 valid and all predicates| H[015 then HTTP CHUNK]
 G -->|missing null blank stale mismatch| E[Retained local error no HTTP]
~~~

~~~mermaid
flowchart LR
 SCH[P1 schedule and granted repo] --> GH[NiFi GitHub HTTP pagination]
 GH --> CACHE[Proposed DF durable page cache]
 CACHE --> CHECK{All pages and full week}
 CHECK -->|yes| MAT[Materialize full generation]
 MAT --> PREP[Versioned raw preparation]
 CHECK -->|no| PART[PARTIAL stale no false snapshot]
~~~

## GateA/runbook

DF-G1-T005 chuẩn bị probe. DF-G3-T001–008 cung cấp bằng chứng sớm cho NiFi thật, tệp 0/20/21 dòng, ACK 4.096/4.097 byte và replay sau mất ACK cuối với 2 biên nhận cho 21 dòng. Ghi phiên bản, flow export, EL và kết quả từng ca. Gate A đầy đủ còn cần DF-G3-T009 và DF-G3-T010 cùng các ca restart, retention, late/equal-mtime, cache, tải và tài nguyên. Kịch bản tải 5 × 200 gồm 1.000 terminal occurrence, 60 HTTP request đầu và 55 biên nhận bền vững.

Demo operator cần thấy actualprocessors/queues/provenance/recordtransformation/routing/retry/backpressure/drain/recovery. Errorrunbook giữ original/key/counters, scopedread-onlyreconcile; không replaykhi đã hết budget bằng resetcounter, không clearsharedstate. Khi raw/provenanceexpired, metadata/receiptproof có thể còn; không tái tạo bytes giả, fullbusinessreplay vẫn P2.

## G3B.1-FIX01 — Quyết định index hiện hành, 28/12/2026

**G3B1-FIX01-DEC-001 — USER_CONFIRMED.** Trên image NiFi2.13.0 ghim digest `sha256:bc4f695c6ae29c51b68062a16463fb4f6c93ccac8609e774d5097af0be034672`, giữ native `fragment.index` từ 0 và so bằng `df.chunk.seq` do 010 đọc độc lập từ manifest payload. Chỉ bỏ `:plus(1)` trong phép so đó ở P_META và exact NOT. Không đổi 009/010/015, UUID/binding/numeric/count guards, payload/key/ordinal, ACK/retry/receipt hoặc API.

Control trước sửa thu trực tiếp sau 009: `(index,seq,count)=(0,0,20),(1,1,1)`; guard cũ từ chối cả hai. Sau sửa, 9 native journeys/284 records/19 children tới CHUNK_REQUEST; EMPTY và hồi quy đạt. [Bằng chứng trước/sau và giới hạn](../04-implementation-evidence/G3B.1/VERIFICATION.md#g3b1-fix01).

Quyết định chỉ thay quy ước index này cho bản cài đã xác minh, khác F01 ACK byte boundary. Không suy rộng mô tả Apache hoặc phiên bản khác; nâng version/NAR/bundle phải chạy lại native control. Trích dẫn one-up lịch sử giữ để đối chiếu. Task/requirement/test ID, RTM mapping, dependency, effort và full Gate status không đổi. T005/toàn T006/G3B.1 vẫn PARTIAL; full Gate A/B–E NOT_RUN.

ACK replay có runState tại lúc receipt commit; không bắt buộc bằng current run state. Không sửa ACK cũ hoặc lùi coverage từ receipt lịch sử. Current UI/confirmation dựa existing API005/001 và durable state.

