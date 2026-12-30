> **G0.4C — Approved corrections and planning baseline / 23-12-2026.** Current corrections and decisions are recorded in the G0.4C section at the end and in [implementation planning](../03-implementation-plan/README.md). Non-conflicting v1.2 content remains inherited; conflicting v1.2 statements are historical. Application/runtime verification: NOT_RUN.

# Apache NiFi pipeline specification

| Thuộc tính | Giá trị |
|---|---|
| Document ID | DF-DOC-10 |
| Version / date | 1.2 / 23/12/2026 |
| Status | CURRENT_SPECIFICATION — G0.4B-R2 v1.2; RUNTIME_VERIFICATION = NOT_RUN |
| Purpose / scope | Nguồn chuẩn hai Process Groups P0, processor wiring và bài thử queue; chưa tạo/chạy flow. |
| Approved baseline | G4AR1-DEC-001–008; USER_CONFIRMED, trừ DEC-004 là USER_CONFIRMED_AS_DESIGN_BASELINE |
| Related documents | [Điều hướng](README.md), [Approved baseline](01_APPROVED_DECISION_BASELINE.md), [RTM](15_REQUIREMENTS_TRACEABILITY_MATRIX.md) |
| Assumptions | NEEDS_RUNTIME_VERIFICATION: Gate A/B; mọi ngưỡng hiệu năng là DESIGN_TARGET_NOT_BENCHMARKED |

## Pipeline inventory

| Pipeline ID | Process Group | Mục tiêu / trigger | Input → output | Owner / API / acceptance |
|---|---|---|---|---|
| DF-PIPE-001 | PG-01 — Source Ingestion and Normalization | Polling journal/task ready files, giữ raw/locator và chuẩn hóa | Raw CSV/JSON → durable preparation + lexical chunks | NiFi + DF; DF-API-009 PREPARE và DF-API-010 MANIFEST_CHECK; DF-TC-041–047/069 |
| DF-PIPE-002 | PG-02 — Delivery and Failure Handling | Chunk delivery, ACK check, retry/routing và queue | Lexical chunk → durable chunk receipt hoặc retained error | NiFi + DF; DF-API-010; DF-TC-018–026/031–033/067/069/070 |

PG-02 “Delivery” là **ingest delivery sang DF**, không chuyển report chính thức sang UTB. NiFi không được gọi canonical report writer. Có18processor instances/10types.017RouteOnAttribute kiểm chunk metadata;018UpdateAttribute xóa ACK/HTTP attrs trước từng attempt.007 chuyển vàoPG-02 dùng chung với011/012/013/014/018; PG-01 giữ discovery/raw/record preparation. PIPE-001 dùng shared MANIFEST lane, PIPE-002 dùng CHUNK lane; không gán business rules cho NiFi.

## Thư mục và nguồn

Logical paths trong isolated demo: inbox/journal/, inbox/tasks/, raw/. Không tạo thư mục thật ở G0.4B. journal.csv/tasks.json trong ground truth là display aliases; physical files là journal-<generationUUID>.ready.csv và tasks-<generationUUID>.ready.json. Generation UUID ổn định qua retry/restart, không lấy FlowFile UUID làm identity.

Producer ghi .part, đóng file rồi atomic rename. Controlled inbox chỉ trusted demo producer/operator, regular files, không symlink/junction/path traversal; Gate A kiểm quyền/mount và regular-file assumptions. ListFile min age 5 giây + polling 5 giây là target, không proof file đã hoàn tất. Cùng generation đổi bytes bị 409; muốn đổi nội dung phải generation mới.

Fetch Completion Strategy=None, không tự xóa/move nguồn. “Quarantine” trong P0 là durable DF error state/rawRef và NiFi error queue, không giả có processor đã di chuyển file vào folder khác. archive/quarantine filesystem nếu cần do operator thực hiện sau receipt/ACL kiểm chứng, không tính là automatic feature chưa có processor. Source file không xóa trước durable receipt.

## Sơ đồ tổng thể

~~~mermaid
flowchart LR
 I[Manual ready files] --> P1[New PG-01 discovery raw HTTP and records]
 P1 -->|Chunks with stable manifest| P2[New PG-02 delivery ACK retry]
 P2 -->|Private HTTP 010| D[New DF atomic ingest]
 D --> DB[(DF receipts and results)]
 P2 --> Q[Retained error queue]
 P2 --> A[Success after durable receipt]
~~~

## PG-01 detail

~~~mermaid
flowchart TD
 L1[ListFile001 journal] --> F[FetchFile003]
 L2[ListFile002 task] --> F
 F --> U4[RAW unit initializer004]
 U4 --> OUTR[Port P1_RAW_REQUEST to PG02]
 INR[Port P1_RAW_SEND from PG02] --> H5[Raw HTTP005]
 H5 -->|Response2xx| OUTA[Port P1_RAW_RESPONSE to PG02]
 H5 -->|Original2xx| Z[Terminate transport copy]
 H5 -->|Failure or Retry| OUTT[Port P1_TRANSIENT to PG02]
 H5 -->|No Retry| E[Port P1_ERROR retained]
 INM[Port P1_PREPARE_OK from PG02] --> U16[MANIFEST initializer016]
 U16 --> OUTM[Port P1_MANIFEST_REQUEST to PG02]
 INV[Port P1_VALIDATED_MANIFEST from PG02] --> C[ConvertRecord006]
 C -->|success| N[UpdateRecord008]
 N -->|success| S[SplitRecord009]
 S -->|splits| X[EvaluateJsonPath010]
 S -->|original| Z
 X -->|matched| G[Metadata gate017]
 X -->|failure or unmatched| E
 G -->|VALID_METADATA| U15[CHUNK initializer015]
 G -->|INVALID_METADATA or unmatched| E
 U15 --> OUTC[Port P1_CHUNK_REQUEST to PG02]
 C -->|failure| E
 N -->|failure| E
 S -->|failure| E
~~~

## PG-02 detail

~~~mermaid
flowchart TD
 IR[Input RAW_REQUEST] --> A18[Attempt cleaner018]
 IM[Input MANIFEST_REQUEST] --> A18
 IC[Input CHUNK_REQUEST] --> A18
 A18 --> R13[Router013]
 R13 -->|raw_send| OR[Output RAW_SEND to PG01HTTP005]
 IResp[Input RAW_RESPONSE] --> R13
 R13 -->|raw_prepare_valid| OP[Output PREPARE_OK to PG01initializer016]
 R13 -->|raw_contract_error| ERR[Retained error]
 R13 -->|manifest_send| H7[Manifest HTTP007]
 R13 -->|chunk_send| H11[Chunk HTTP011]
 H7 -->|Original2xx| A12[Read ACK012]
 H11 -->|Original2xx| A12
 H7 -->|Response| Z[Terminate duplicate ACK copy]
 H11 -->|Response| Z
 A12 --> R13
 R13 -->|manifest_ack_valid_empty| EMPTY[Terminal empty manifest no CHUNK]
 R13 -->|manifest_ack_valid_nonempty| OV[Output VALIDATED_MANIFEST to PG01Convert006]
 R13 -->|chunk_ack_valid| DONE[Terminal chunk receipt]
 R13 -->|contract_error| R14[RetryFlowFile014]
 H7 -->|Failure or Retry| R14
 H11 -->|Failure or Retry| R14
 IT[Input TRANSIENT from PG01] --> R14
 R14 -->|retry| R13
 R13 -->|raw_retry or manifest_retry or chunk_retry| A18
 R14 -->|failure or retries_exceeded| ERR
 H7 -->|No Retry| ERR
 H11 -->|No Retry| ERR
 R13 -->|unmatched| ERR
~~~

### Process Group ports và lanes

| PG-01 output → PG-02 input | PG-02 output → PG-01 input | Contract |
|---|---|---|
| P1_RAW_REQUEST → RAW_REQUEST | RAW_SEND → P1_RAW_SEND | Raw bytes/key giữ nguyên;004chỉ một lần/unit,018mỗi attempt |
| P1_RAW_RESPONSE → RAW_RESPONSE | PREPARE_OK → P1_PREPARE_OK | ChỉHTTP200/201 vào016;202/204 làprotocol error |
| P1_MANIFEST_REQUEST → MANIFEST_REQUEST | VALIDATED_MANIFEST → P1_VALIDATED_MANIFEST | Whole array chưa convert;EMPTY kết thúc trongPG02,NONEMPTYmới tới006 |
| P1_CHUNK_REQUEST → CHUNK_REQUEST | Không return business lane | Metadata017đã valid;015khởi tạo unit,011gửiCHUNK |
| P1_TRANSIENT → TRANSIENT | RAW_SEND qua018/013 khi retry | Không quay lại004/016/015/017trong retry |
| P1_ERROR → retained error sink | PG02 ERR → retained error sink | Error ports/queues là connection/terminal port, không tự tính processor mới; không auto-terminate lỗi |

Ports không phải processor và không REST operation. Chỉ một destination cho mỗi named relationship; không fan-out successful delivery. Mọi đoạn “010” phải phân biệt DF-PROC-010(EvaluateJsonPath) với DF-API-010(HTTP route).

## Processor specifications

Properties có tên literal dưới đây được đối chiếu component docs 2.13.0; target installed version/NAR/JRE chưa pin. Scheduling/concurrent tasks/penalty là cấu hình đề xuất. Số ngắn 001–018 trong destination là DF-PROC cùng số. Controller Services: JsonTreeReader explicit lexical schema v1; JsonRecordSetWriter output JSON array; SSL context theo private TLS. Parameter Context giữ URLs/IDs và sensitive service key, không key trong attributes.

| Processor ID | Name / type / group | Input → output | Main properties / Controller Service | Scheduling / tasks |
|---|---|---|---|---|
| DF-PROC-001 | ListFile journal; ListFile; PG-01 | inbox/journal/*.ready.csv → file listing | Input Directory fixed journal; File Filter ready suffix; Minimum File Age 5 sec; Recurse Subdirectories=false; no Record Writer | Timer driven 5 sec / 1 |
| DF-PROC-002 | ListFile tasks; ListFile; PG-01 | inbox/tasks/*.ready.json → file listing | Như 001 với task directory và JSON suffix | Timer driven 5 sec / 1 |
| DF-PROC-003 | Fetch raw; FetchFile; PG-01 | listing → raw bytes | File to Fetch từ absolute.path/filename; Completion Strategy=None | Timer driven 0 sec / 1 |
| DF-PROC-004 | RAW unit initializer; UpdateAttribute; PG-01 | raw→trusted config attrs | stageRAW/retries0; fixed df.config.connectionId/schema/week/generation/correlation; delete stale df.expected.*,df.chunk.*,ACK/HTTP attrs; do not delete newly-set config/counter; Store State=Do not store state | Timer driven0sec /1 |
| DF-PROC-005 | HTTP raw prepare; InvokeHTTP; PG-01 | raw bytes → HTTP 009 response lexical array | HTTP Method=POST; HTTP URL fixed 009; Response Generation Required=false; Response Body Ignored=false; body binary; service header sensitive | Timer driven 0 sec / 1 |
| DF-PROC-006 | Read lexical envelopes; ConvertRecord; PG-01 | JSON array → typed lexical records | Record Reader=JsonTreeReader schema v1; Record Writer=JsonRecordSetWriter array | Timer driven 0 sec / 1 |
| DF-PROC-007 | Whole-envelope guard; InvokeHTTP; PG-02 | Unmodified array009 →same Original +guard ACK | POST010; X-Delivery-Mode=MANIFEST_CHECK; X-Run-Id/key=runId; Response Body Attribute Name=df.receipt; Size4096; Response Generation Required=false; JSON body; TLS/service identity | Timer driven 0 sec / 1 |
| DF-PROC-008 | Normalize record values; UpdateRecord; PG-01 | envelopes → normalized title/status | Replacement Value Strategy=Record Path Value; /normalized/title=trim(/fields/title); /normalized/status=toUpperCase(/fields/status); reader/writer v1 | Timer driven 0 sec / 1 |
| DF-PROC-009 | Split delivery chunks; SplitRecord; PG-01 | ≤200 envelopes → ≤10 chunks | Records Per Split=20; JsonTreeReader/JsonRecordSetWriter | Timer driven 0 sec / 1 |
| DF-PROC-010 | Extract chunk metadata; EvaluateJsonPath; PG-01 | chunk unchanged→df.chunk.* | Destination=flowfile-attribute; Return Type=scalar; Path Not Found Behavior=ignore (never skip); Null Value Representation=empty string; paths runId/chunkSeq/chunkKey/connectionId từ first envelope; required attrs luôn overwritten | Timer driven0sec /1 |
| DF-PROC-011 | HTTP chunk delivery; InvokeHTTP; PG-02 | chunk JSON → original + receipt attr | HTTP Method=POST; HTTP URL fixed 010; Response Body Attribute Name=df.receipt; Response Body Attribute Size=4096; Response Generation Required=false | Timer driven 0 sec / 1 |
| DF-PROC-012 | Read receipt on original; UpdateAttribute; PG-02 | chunk + df.receipt → parsed ACK attrs | Stateless dynamic receipt fields dùng Expression Language jsonPath; không đổi content; validate identity/count/state | Timer driven 0 sec / 1 |
| DF-PROC-013 | Route dispatch/ACK/retry; RouteOnAttribute; PG-02 | attrs→đúng một lane | Routing Strategy=Route to Property name;12dynamic predicates mụcR03-B; unmatched→retained error | Timer driven0sec /1 |
| DF-PROC-014 | Bounded HTTP retry; RetryFlowFile; PG-02 | transient raw/chunk request → same request | Retry Attribute=df.http.retries; Maximum Retries=2; Fail on Nonnumerical Overwrite=true; Penalize Retries=true; penalty duration 5 sec; Reuse Mode=Fail on Reuse | Timer driven 0 sec / 1 |
| DF-PROC-016 | MANIFEST unit initializer; UpdateAttribute; PG-01 | prepare response→expected attrs | stageMANIFEST/retries0; df.expected.runId/connectionId/recordCount/chunkCount←df-run-id/df-connection-id/df-record-count/df-expected-chunks, replace missing bằngempty; delete df.chunk.* và staleACK; không xóa expected vừa ghi | Timer driven0sec /1 |
| DF-PROC-015 | CHUNK unit initializer; UpdateAttribute; PG-01 | metadata verified chunk→request | stageCHUNK/retries0; giữ expected và df.chunk.*; không chạy trongretry; không thay content/key | Timer driven0sec /1 |
| DF-PROC-017 | Validate Chunk Metadata; RouteOnAttribute; PG-01 | Extracted+expected attrs→valid/error | Route to Property name;VALID_METADATA=P_META,INVALID_METADATA=NOT P_META; pseudocode/EL mapping bên dưới;unmatched failclosed | Timer driven0sec /1 |
| DF-PROC-018 | Clear Attempt State; UpdateAttribute; PG-02 | Same request→clean per-attempt attrs | delete df.receipt,df.ack.*,invokehttp.*;df.dispatch.counter=current df.http.retries; không resetcounter/key/body/expected/chunk attrs; Store State=Do not store state | Timer driven0sec /1 |

| Processor reference | Relationships / destination | Retry / failure handling | Attributes / correlation / evidence |
|---|---|---|---|
| DF-PROC-001 | success → 003 | List state không thay DB dedupe; read error bulletin, không drop | filename/path/file.size; connection A từ config; lưu provenance + request/receipt correlation tại Gate A |
| DF-PROC-002 | success → 003 | Giữ listing state khi restart | filename/path/file.size; connection B từ config; lưu provenance + request/receipt correlation tại Gate A |
| DF-PROC-003 | success → 004; failure/not.found/permission.denied → error port | Không xóa/move trước durable receipt; lỗi permission không retry mù | Giữ original filename/generation; lưu provenance + request/receipt correlation tại Gate A |
| DF-PROC-004 | success→P1_RAW_REQUEST/PG02-018 | Mớiunit,resetcounterđúngmộtlần | Fixed allowed connection/source metadata |
| DF-PROC-005 | Response→RAW_RESPONSE/013; Original2xx terminate; Failure/Retry→TRANSIENT/014; No Retry→error | Response200/201được013kiểm;unexpected202terminalprotocolerror,rawfilegiữinbox | Raw status/correlation; no cookie |
| DF-PROC-006 | success→008; failure→error | Chỉ sau whole-array guard; không filter/đổi ordinal | Reader/writer giữ count/order |
| DF-PROC-007 | Original→012; Response terminate; Failure/Retry→014; No Retry→error | MANIFEST only; khôngghiCHUNKreceipt/counters. Lỗi không rollbackCOMPLETE0 tại009 | Guard/expected identity,counter |
| DF-PROC-008 | success → 009; failure → error port | Không sửa originalFields/fields/locator; null/type business xử lý DF từ raw | Normalization signature nifi-v1 trong manifest; lưu provenance + request/receipt correlation tại Gate A |
| DF-PROC-009 | splits → 010; original terminate transport copy; failure → error port | Giữ order, không drop; chunk key đã cấp trong manifest | Installed NiFi2.13.0 đã ghim: fragment.index bắt đầu0, so fragment.index = df.chunk.seq; fragment.count; record.count; lưu provenance + request/receipt correlation tại Gate A |
| DF-PROC-010 | matched→017; failure/unmatched→P1_ERROR | matched không đủrequiredpaths;ignore/null-empty xóa stale extracted values,khôngđụngexpected | df.chunk.runId/seq/key/connectionId riêng |
| DF-PROC-011 | Original → 012; Response terminate duplicate response copy; Failure/Retry → 014; No Retry → error queue | Giữ original chunk khi ACK lỗi để retry cùng bytes/key | X-Run-Id/seq/Idempotency-Key từ verified manifest attrs; lưu provenance + request/receipt correlation tại Gate A |
| DF-PROC-012 | success → 013 | ACK parse/schema/key sai → contract_error, giữ chunk request để bounded retry | receiptId/run/seq/key/state; no raw errors in attrs; lưu provenance + request/receipt correlation tại Gate A |
| DF-PROC-013 | raw/manifest/chunk_send→đúngHTTP; raw_prepare_valid→016; manifest_ack_valid_empty→terminal; manifest_ack_valid_nonempty→006; chunk_ack_valid→terminal; contract_error→014; *_retry→018; raw_contract_error/unmatched→error | Predicates disjoint theo lane/counter/schema | Xem bảngR03-B,khôngroutevague“nonempty” |
| DF-PROC-014 | retry→013 stage route; retries_exceeded/failure→error queue | Initial +2 retries =3 total; retry loop không qua stage initializer; không 4xx retry mù | Persist counter/correlation/key; không reset trên retry path; lưu provenance + request/receipt correlation tại Gate A |
| DF-PROC-016 | success→MANIFEST_REQUEST/018 | Initializer một lần;retrybypass | Expected attrs bất biến trongrun |
| DF-PROC-015 | success→CHUNK_REQUEST/018 | Chỉsau017VALID_METADATA | Header011từdf.chunk.*đãcheck,giữkey/body |
| DF-PROC-017 | VALID_METADATA→015;INVALID_METADATA/unmatched→P1_ERROR | Local metadata lỗi:0HTTPCHUNK,0receipt;khôngretrymù | Metadata predicate/evidence theoR03-A;khôngcontentmutation |
| DF-PROC-018 | success→013 | Mỗiinitial/retryattemptđềuqua018trướcHTTP;khôngquaunitinitializer | ClearstaleACK/status;dispatchcounterfresh;provenancekhôngsecret |

### Đối chiếu official docs

[InvokeHTTP](https://nifi.apache.org/components/org.apache.nifi.processors.standard.InvokeHTTP/) có hai loại request/response FlowFiles. Prepare dùng Response content, Original 2xx không parse lần hai. Ingest giữ Original kèm receipt attribute để ACK lỗi vẫn có chunk retry; response duplicate terminate. Response attribute mặc định bị giới hạn nhỏ nên đặt 4096 và contract receipt ≤ 4 KiB. Relationship names trong bảng theo docs reference, cần đối chiếu installed version tại Gate A.

[ListFile](https://nifi.apache.org/components/org.apache.nifi.processors.standard.ListFile/) và [FetchFile](https://nifi.apache.org/components/org.apache.nifi.processors.standard.FetchFile/) tách discovery/fetch; listing state không thay receipt. [ConvertRecord](https://nifi.apache.org/components/org.apache.nifi.processors.standard.ConvertRecord/) dùng reader/writer; [ValidateRecord](https://nifi.apache.org/components/org.apache.nifi.processors.standard.ValidateRecord/) tách theo record nên đã loại khỏi applied wiring; validation chuyển backend007 trước006.

[UpdateRecord](https://nifi.apache.org/components/org.apache.nifi.processors.standard.UpdateRecord/) ghi normalized fields, dùng [RecordPath trim/toUpperCase](https://nifi.apache.org/nifi-docs/record-path-guide.html). Với [SplitRecord](https://nifi.apache.org/components/org.apache.nifi.processors.standard.SplitRecord/) trên **installed NiFi2.13.0/digest đã ghim của dự án**, control FIX01 xác nhận fragment.index bắt đầu0. chunkSeq vẫn do manifest/backend cấp từ0,010 đọc độc lập từ payload;017 so **fragment.index = df.chunk.seq**, không cộng/trừ1, không suy chunkSeq từ index hoặc lấy fragment UUID làm runId. Đây là quan sát bản cài và quyết định người dùng28/12/2026, không suy rộng từ mô tả Apache cho mọi phiên bản; đổi version/bundle phải chạy lại control.

[EvaluateJsonPath](https://nifi.apache.org/components/org.apache.nifi.processors.standard.EvaluateJsonPath/) đọc scalar vào attributes; matched ở attribute mode chưa đủ chứng minh required paths tồn tại, phải kiểm nonempty. [UpdateAttribute](https://nifi.apache.org/components/org.apache.nifi.processors.attributes.UpdateAttribute/) và [Expression Language jsonPath](https://nifi.apache.org/nifi-docs/expression-language-guide.html) đọc ACK nhỏ, không đổi request content. [RouteOnAttribute](https://nifi.apache.org/components/org.apache.nifi.processors.standard.RouteOnAttribute/) cần predicates disjoint để không clone unintended. [RetryFlowFile](https://nifi.apache.org/components/org.apache.nifi.processors.standard.RetryFlowFile/) Maximum Retries=2 tương ứng initial+2, phải đếm requests thật tại gate.

## Schema, normalization và source authority

Raw parser DF lưu bytes trước parse. CSV logical ordinal/start line/header/original cells; JSON pointer/index/native original value giữ trong DF. Envelope originalFields chỉ scalar string/null, không evidenceMetadata; JSON native type/presence kiểm từ raw occurrence đã lưu, không tin coercion trong record reader. NiFi chỉ trim title/uppercase status vào normalized fields, không sửa original raw/fields/locator. DF revalidate normalized values theo manifest signature và raw authority.

Transport schema explicit: metadata required, fields/originalFields map textual scalar nullable, normalized title/status nullable. Business thiếu workRef/ngày sai/unknown account vẫn qua transport schema để DF ghi durable row error. Malformed transport dừng run/giữ error, không tách valid records rồi làm lệch ordinal/chunk manifest.

Prepare trả ordinal-sorted envelopes, chunk keys và headers df-run-id/df-connection-id/df-record-count/df-expected-chunks (ASCII). Response FlowFile005 mang headers;016 map lower-case literal names sang df.* attrs, Gate A kiểm exact header mapping. Thiếu header fail closed. Guard007 trước006. 200/file → tối đa 10 chunks; 20/chunk, chunkSeq base 0. Empty schema-valid file: prepare COMPLETE0;007 check[]/count0,013 kết thúc, không CHUNK rỗng. Request 010 giữ cùng run/seq/key/body khi retry. Không PutDatabaseRecord song song; DF là chủ duy nhất TX effect/receipt/counters.

## Retry, automation và recovery

| Sự kiện | Hành vi P0 |
|---|---|
| .part / file đang ghi | Không discovery; immutable generation/min age và producer contract |
| Cùng generation đổi bytes | 409, terminal error; không tự key mới |
| File/generation gửi lại | Prepare/chunk receipt hoặc source-version reuse, không thêm effect cũ |
| NiFi restart | Giữ queues/state/attributes; manifest keys do DF cấp vẫn dùng lại |
| DF unavailable/network/5xx | Same request bounded retry, không advance run |
| 409 payload/manifest | Không retry mù; giữ raw/chunk và lỗi để kiểm |
| 422 file/record | File error terminal; business-invalid row vẫn durable receipt/count |
| 401/403/service expiry | Dừng; operator kiểm grant, không fallback admin |
| Retry exhaust | Error queue + run PARTIAL/FAILED, correlation/rawRef; không silent drop |
| Provenance content hết hạn | Metadata không đủ replay bytes; dùng DF retained raw nếu được quyền; full business replay deferred |

NiFi P0 dùng **fixed penalty tối thiểu 5 giây giữa 2 retries**, tổng 3 attempts; R1 nêu 5/15 giây là đề xuất minh họa, không product decision. Spring client có thể backoff 5/15 theo [recovery](13_ERROR_HANDLING_AUDIT_AND_RECOVERY.md). Giữ retry counter khi restart; reset chỉ khi bắt đầu raw request hoặc chunk mới, không trong retry path.

## Back pressure experiment — chưa chạy

Dataset riêng: **5 files × 200 unique records = 1.000 records**; mỗi file 10 chunks ×20 records → **50 delivery FlowFiles và 50 chunk receipts**. Có **5 PREPARE receipts riêng**, không gọi 55 là 50. Khác bộ 20 occurrences nghiệp vụ.

Queue trước HTTP delivery: threshold 3 FlowFiles hoặc 128 KiB; producer concurrency 1. Làm chậm/gate sink cách ly, quan sát queue count/bytes/age tăng, upstream throttling và in-flight overshoot. Mở sink khoảng 1 FlowFile/giây: drain/resume, cuối cùng 50 durable chunk receipts/1.000 terminal occurrences, không duplicate effects, không COMPLETE sớm. Đo bytes thực, không coi 1.000 rows tự chứng minh pressure.

Ghi timeline, CPU/RAM/disk, request counts, receipts và counts theo cả 5 runs. Latest generation chỉ chi phối active candidate; không dùng 1.000 làm selected-work counter. Không tác động DB/UTB/AI đang chạy. Gate A xác nhận feasibility; reliability/backlog test đầy đủ thuộc QA, không hứa xong trong 4 giờ gate.

Version/property/relationship/reader schema/TLS/penalty áp dụng thực: **NEEDS_VERIFICATION_AT_GATE_A**. NiFi UI thật dành operator/người trình diễn, không tạo canvas giả hoặc đưa trang quản trị cho SV.

## R03-A — Metadata gate trước HTTP CHUNK

Quyết định DESIGN_V1_2: dùng017RouteOnAttribute riêng, dễ quan sát bằng queues/provenance. Reuse013 sẽ trộn metadata trước HTTP với ACK sau HTTP nên không chọn.017mới;018là attempt cleaner, không unit initializer. Không cố giữ16processors R1: hiện18instances/10types/2PG.

| Namespace / producer | Contract / consumer |
|---|---|
| df.config.connectionId | Fixed allowed connection ở004, không lấy actor từ file; giữ bất biến |
| df.expected.runId/connectionId/recordCount/chunkCount | 016chép từ4response009headers, missing→empty, overwrite cả4mỗi run; so connection vớiconfig. Không dùng giá trịchunk ghi đè expected |
| df.chunk.runId/connectionId/seq/key | 010đọc $[0].runId/connectionId/chunkSeq/chunkKey; Path Not Found Behavior=ignore, Null Value Representation=empty string. Không dùngskip; every path được ghi giá trị mới hoặcempty, stale attrs không được giữ |
| record.count/fragment.index/fragment.count | SplitRecord009tạo; metadata hỗ trợ kiểm local, không nguồn định danh nghiệp vụ |
| df.dispatch.counter | 018ghi counter của attempt sắp gửi; khôngreset df.http.retries |
| df.ack.checkedCounter | 012ghi currentcounter sauHTTP2xx;018xóa trước mọi call, không nhậnACK cũ |

P_META bên dưới là **pseudocode đầy đủ cho dynamic properties**, không phải custom NiFi property/function có sẵn. Mọi chuyển số phải dùng safeNat trước, không dựa AND short-circuit. Expression Language literal ví dụ ở cuối. Trạng thái DESIGN_EXPRESSION_PENDING_RUNTIME_VERIFICATION.

~~~text
UUID(s) = string matches canonical UUID pattern, nonempty, no surrounding whitespace
safeNat(s,d) = parse integer only if s matches (0|[1-9][0-9]{0,d-1}); else -1
E = expected run/connection UUID valid AND connection = config.connectionId
    AND safeNat(expected.recordCount,3) in 1..200
    AND safeNat(expected.chunkCount,2) = ceil(expected.recordCount/20)
seq = safeNat(chunk.seq,2); count = safeNat(record.count,2)
P_META = E AND UUID(chunk.runId) AND chunk.runId = expected.runId
    AND UUID(chunk.connectionId) AND chunk.connectionId = expected.connectionId
    AND UUID(chunk.key)
    AND seq >= 0 AND seq < expected.chunkCount
    AND count in 1..20
    AND count = min(20, expected.recordCount - 20*seq)
    AND safeNat(fragment.index,2) = seq
    AND safeNat(fragment.count,2) = expected.chunkCount

017 VALID_METADATA   = P_META
017 INVALID_METADATA = NOT P_META
017 unmatched        = retained error, fail closed
010 failure/unmatched = EVALUATION_FAILURE -> retained error
~~~

Missing/null/blank/invalid/old run/negative/non-numeric/out-of-range seq đều error trước011. seq=0 hợp lệ. NiFi biết key là UUID nhưng không có complete key-map trong attributes: **key membership và mọi row ordinal/native schema/body/rule kiểm bắt buộc tại DF backend**. Không tuyên bố017chứng minh được chunkKey thuộcmanifest chỉ từUUID. NếukeyUUIDhợpformat nhưngsai manifest,010CHUNKbackendreject409;0business effect/receipt mới.

016xóa df.chunk.*trước khi split;010ignore/null-empty overwrite extracted attrs kể cả missingpath.015và018không sửa extracted/expected metadata. Retry cùngchunk bypass010/017/015, giữ verified values/body/key;018chỉxóa attemptattrs. Khônginherit “metadata củachunktrước” từ stateful cache. Gate A kiểm pathmissing khi đã cài staleattrs vàmatched vẫntrue:017phải chặn,0HTTPCHUNK/0receipt. Localerror chỉ retained NiFi error/correlation; không giả DF đã nhận error update nếu không cóHTTP.

## R03-B — Dispatch, EMPTY/NONEMPTY và ACK routing

013Routing Strategy=Route to Property name. Các common terms sau là pseudocode/EL expansion bắt buộc, không các processorẩn:

~~~text
r = safeNat(df.http.retries,1) in 0..2
d = safeNat(df.dispatch.counter,1)
SEND = r valid AND d=r AND no invokehttp.tx.id AND no df.ack.checkedCounter
RETURN = r valid AND d=r AND invokehttp.tx.id nonempty
CURRENT_ACK = RETURN AND df.ack.checkedCounter = r
M = CURRENT_ACK AND stage=MANIFEST AND HTTP=200 AND strictManifestAck
    AND ack.runId=expected.runId AND ack.connectionId=expected.connectionId
    AND ack.recordCount=expected.recordCount AND ack.expectedChunks=expected.chunkCount
MC_EMPTY = M AND ack.recordCount=0 AND ack.expectedChunks=0
MC_NONEMPTY = M AND 1<=ack.recordCount<=200
    AND ack.expectedChunks=ceil(ack.recordCount/20)
C = CURRENT_ACK AND stage=CHUNK AND HTTP=200 AND strictChunkAck
    AND ack.runId=expected.runId=chunk.runId
    AND ack.connectionId=expected.connectionId=chunk.connectionId
    AND ack.chunkSeq=chunk.seq AND ack.chunkKey=chunk.key
    AND ack.state=COMMITTED AND ack.terminalCount=record.count
    AND ack.accepted+ack.duplicate+ack.invalid=record.count
    AND ack.runState in {PARTIAL,COMPLETE}
RETRY_READY = r in 1..2 AND d>=0 AND d<r
~~~

| Dynamic property | Predicate pseudocode | Destination |
|---|---|---|
| raw_send | SEND AND stage=RAW | RAW_SEND port→005 |
| manifest_send | SEND AND stage=MANIFEST AND expected headers/schema/count0..200 valid | 007 |
| chunk_send | SEND AND stage=CHUNK AND P_META | 011 |
| raw_prepare_valid | RETURN AND stage=RAW AND HTTP in200/201 | PREPARE_OK→016 |
| raw_contract_error | RETURN AND stage=RAW AND HTTP2xx excluding200/201 | Retained protocol error;không gửiraw response lại như request |
| manifest_ack_valid_empty | MC_EMPTY | Terminal,không006/008/009/011 |
| manifest_ack_valid_nonempty | MC_NONEMPTY | VALIDATED_MANIFEST→006 |
| chunk_ack_valid | C | Terminal durable chunk receipt |
| contract_error | CURRENT_ACK AND stage inMANIFEST/CHUNK AND NOT(MC_EMPTY OR MC_NONEMPTY OR C) | 014 |
| raw_retry | RETRY_READY AND stage=RAW | 018 |
| manifest_retry | RETRY_READY AND stage=MANIFEST | 018 |
| chunk_retry | RETRY_READY AND stage=CHUNK | 018 |
| unmatched (built-in) | No property matches | Retained error,khôngauto-terminate |

SEND không HTTPtx;RETURN cóHTTPtx;RETRY_READY d<r;ACK chỉd=r: ba nhóm loại trừ nhau. EMPTY/NONEMPTY disjoint0/positive;stageRAW khôngtrùngACKstage. MỗivalidFlowFile đúng1namedrelationship. Gate A và static truth table kiểm không2propscùngtrue. Missingstage/counterinvalid điunmatched/RetryFlowFilefailure, không numeric conversion loop.

018Delete Attributes Expression chỉ df.receipt,df.ack.* và invokehttp.*; không xóa properties mới df.dispatch.counter hoặcbudget/expected/chunk.012mọi dynamic value đọc **input receipt/counter trực tiếp**, không giả UpdateAttribute evaluation đọc được property vừa tạo trongcùngprocessor.012tạo checkedCounter,parsedfields,safe numeric values, strict shape flag;013mới dùng chúng. Không advanced-rule clone mode.

### Strict ACK shape và safe conversions

ACK flat object theo DTO chuẩn,6fieldsMANIFEST/12fieldsCHUNK; không unknown/duplicate keys, nested values, quoted numbers hoặc JSONnull. JSON syntax + lexical shape trước khi so sánh số. Có thể cấu hình012 bằng Expression Language isJson/matches với Parameter Context chứa hai regex bounded ở dưới; cácregex là DESIGN_EXPRESSION_PENDING_RUNTIME_VERIFICATION. Regex kiểm đúng key-count/required-key-presence và allowed typed pairs; key order không quan trọng. Không dùng jsonPath scalar text để kết luận JSONnumber khác JSONstring nếu chưa shape-check.

Nếu malformed/truncated ACK:018đã xóa body cũ,012shape=false và safeNat→-1;013contract_error→014;initial+2retries rồierror, không loopbulletin.012không đổi original request body. MANIFESTACKkhôngreceipt;CHUNKACK intermediatePARTIAL vẫn valid.

## R2 HTTP/retry protocol và Gate A

005/007/011: POST, Response Generation Required=false, Response Body Ignored=false, Response Redirects Enabled=false; service header sensitive, không cookie; response ACK attribute bound4096 cho007/011.005Response dùngcontent,Original2xxcopyterminate;007/011Original giữrequest+ACK,Responsecopyterminate. 202: RAWterminalprotocolerror,MANIFEST/CHUNKcontract_error bounded;204/otherunexpected2xx cũng invalidACK theo mode.3xxkhôngfollowredirect; reference official main route() đưa non2xx/non5xx sangNoRetry, retainedterminal. [Official source](https://raw.githubusercontent.com/apache/nifi/main/nifi-extension-bundles/nifi-standard-bundle/nifi-standard-processors/src/main/java/org/apache/nifi/processors/standard/InvokeHTTP.java) chỉbổ sung docs reference, không pin installed release; Gate A bắt buộc301/302test.4xx gồm409/429terminal;5xx/Failure→014; khôngnested3×3.

RetryFlowFile014Maximum Retries=2,Retry Attribute=df.http.retries,Fail on Nonnumerical Overwrite=true,Reuse Mode=Fail on Reuse,penalty≥5s.014retry→013 *_retry→018→013 *_send→HTTP. Không004/016/015 trong retry;018không resetbudget. MỗiRAW/MANIFEST/CHUNKunit tốiđa3HTTPattempts, đúngbody/key. Restart giữ attrs/queues;lostACKCHUNKsamekeyreceipt,khôngeffectmới.

**Ghi chép lịch sử R2 dưới đây giữ nguyên để đối chiếu; nhận định one-up đã được thay bằng quyết định FIX01 đối với installed image đã ghim, không còn là quy tắc đang có hiệu lực.**

Reference docs truy cập23/12/2026, component2.13.0;installedNiFi/NAR/JREUNKNOWN. [EvaluateJsonPath](https://nifi.apache.org/components/org.apache.nifi.processors.standard.EvaluateJsonPath/) missing-path matched/empty; [RouteOnAttribute](https://nifi.apache.org/components/org.apache.nifi.processors.standard.RouteOnAttribute/) named Boolean routes; [UpdateAttribute](https://nifi.apache.org/components/org.apache.nifi.processors.attributes.UpdateAttribute/) delete attrs; [SplitRecord](https://nifi.apache.org/components/org.apache.nifi.processors.standard.SplitRecord/) fragment.index one-up, fragment.count và record.count; [InvokeHTTP](https://nifi.apache.org/components/org.apache.nifi.processors.standard.InvokeHTTP/); [RetryFlowFile](https://nifi.apache.org/components/org.apache.nifi.processors.standard.RetryFlowFile/). ChỉSTATIC_LOGIC_VERIFICATION tạiR2; Gate A kiểm EL actual,regex,headercase/ports,stricttypes,EMPTY0/21rows/restart/budget/backpressure. No runtimePASS.

### ACK shape parameters và EL examples

Các regex dưới đây chỉ dùng với ACK≤4096bytes; không rawfile/source JSON. Key-count+presence+typed-pairs đồng thời loại unknown/duplicate keys. Bounds nghiệp vụ0..200/0..10/1..20 kiểm ở routing sau shape. Regex generic integer cap999 tránh overflow; không là acceptance cho counter999.

~~~text
MANIFEST_ACK_SHAPE = ^\s*\{(?=[\s\S]*"kind"\s*:)(?=[\s\S]*"state"\s*:)(?=[\s\S]*"connectionId"\s*:)(?=[\s\S]*"runId"\s*:)(?=[\s\S]*"recordCount"\s*:)(?=[\s\S]*"expectedChunks"\s*:)\s*(?:"kind"\s*:\s*"MANIFEST_CHECK"|"state"\s*:\s*"VALIDATED"|"connectionId"\s*:\s*"[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}"|"runId"\s*:\s*"[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}"|"recordCount"\s*:\s*(?:0|[1-9][0-9]{0,2})|"expectedChunks"\s*:\s*(?:0|[1-9][0-9]{0,2}))(?:\s*,\s*(?:"kind"\s*:\s*"MANIFEST_CHECK"|"state"\s*:\s*"VALIDATED"|"connectionId"\s*:\s*"[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}"|"runId"\s*:\s*"[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}"|"recordCount"\s*:\s*(?:0|[1-9][0-9]{0,2})|"expectedChunks"\s*:\s*(?:0|[1-9][0-9]{0,2}))){5}\s*\}\s*$
CHUNK_ACK_SHAPE = ^\s*\{(?=[\s\S]*"receiptId"\s*:)(?=[\s\S]*"kind"\s*:)(?=[\s\S]*"connectionId"\s*:)(?=[\s\S]*"runId"\s*:)(?=[\s\S]*"chunkSeq"\s*:)(?=[\s\S]*"chunkKey"\s*:)(?=[\s\S]*"state"\s*:)(?=[\s\S]*"terminalCount"\s*:)(?=[\s\S]*"accepted"\s*:)(?=[\s\S]*"duplicate"\s*:)(?=[\s\S]*"invalid"\s*:)(?=[\s\S]*"runState"\s*:)\s*(?:"receiptId"\s*:\s*"[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}"|"kind"\s*:\s*"CHUNK"|"connectionId"\s*:\s*"[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}"|"runId"\s*:\s*"[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}"|"chunkSeq"\s*:\s*(?:0|[1-9][0-9]{0,2})|"chunkKey"\s*:\s*"[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}"|"state"\s*:\s*"COMMITTED"|"terminalCount"\s*:\s*(?:0|[1-9][0-9]{0,2})|"accepted"\s*:\s*(?:0|[1-9][0-9]{0,2})|"duplicate"\s*:\s*(?:0|[1-9][0-9]{0,2})|"invalid"\s*:\s*(?:0|[1-9][0-9]{0,2})|"runState"\s*:\s*"(?:PARTIAL|COMPLETE)")(?:\s*,\s*(?:"receiptId"\s*:\s*"[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}"|"kind"\s*:\s*"CHUNK"|"connectionId"\s*:\s*"[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}"|"runId"\s*:\s*"[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}"|"chunkSeq"\s*:\s*(?:0|[1-9][0-9]{0,2})|"chunkKey"\s*:\s*"[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}"|"state"\s*:\s*"COMMITTED"|"terminalCount"\s*:\s*(?:0|[1-9][0-9]{0,2})|"accepted"\s*:\s*(?:0|[1-9][0-9]{0,2})|"duplicate"\s*:\s*(?:0|[1-9][0-9]{0,2})|"invalid"\s*:\s*(?:0|[1-9][0-9]{0,2})|"runState"\s*:\s*"(?:PARTIAL|COMPLETE)")){11}\s*\}\s*$
~~~

~~~text
Ví dụ EL literal cần Gate A compile/evaluate trên installed NiFi:
${df.receipt:isJson()}
${df.receipt:matches('#{MANIFEST_ACK_SHAPE}')}
${'df.chunk.seq':matches('^(0|[1-9][0-9]?)$')}
${'df.chunk.runId':equals(${'df.expected.runId'})}
${df.receipt:jsonPath('$.recordCount'):replaceAll('(?s)^(?!(?:0|[1-9][0-9]{0,2})$).*$','-1'):replaceEmpty('-1'):toNumber()}
~~~

safeNat trongpseudocode không processor/function NiFi tự có; cấu hình developer phải expand bằngregex validation/sentinel conversionnhưvídụ. Không dựa việcand()short-circuit để tránhparsebadnumber. Parameter substitution/quote escaping vàderivedattrs khácnode đã được GateA checklist; chưa thửELruntime.

## R2 static truth table — không phải runtime evidence

Bảng này được tính bằng mô hình logic trong bộ nhớ tương ứng pseudocode; không compile/evaluate NiFi EL. Positive/negative ACK và metadata chỉ có một route; local metadata error đi017error trước khi có thể tới013/HTTP. Cột013unmatched ởcase metadata nghĩa là lớp dispatch dự phòng cũng fail closed.

| Case | Expected route | Static result |
|---|---|---|
| ACK_COUNT_0 | manifest_ack_valid_empty | STATIC_LOGIC_PASS |
| ACK_COUNT_1 | manifest_ack_valid_nonempty | STATIC_LOGIC_PASS |
| ACK_COUNT_19 | manifest_ack_valid_nonempty | STATIC_LOGIC_PASS |
| ACK_COUNT_20 | manifest_ack_valid_nonempty | STATIC_LOGIC_PASS |
| ACK_COUNT_21 | manifest_ack_valid_nonempty | STATIC_LOGIC_PASS |
| ACK_COUNT_40 | manifest_ack_valid_nonempty | STATIC_LOGIC_PASS |
| ACK_COUNT_199 | manifest_ack_valid_nonempty | STATIC_LOGIC_PASS |
| ACK_COUNT_200 | manifest_ack_valid_nonempty | STATIC_LOGIC_PASS |
| ACK_COUNT_201 | contract_error | STATIC_LOGIC_PASS |
| MISSING_FIELD | contract_error | STATIC_LOGIC_PASS |
| NULL_FIELD | contract_error | STATIC_LOGIC_PASS |
| QUOTED_NUMBER | contract_error | STATIC_LOGIC_PASS |
| WRONG_RUN | contract_error | STATIC_LOGIC_PASS |
| WRONG_CONN | contract_error | STATIC_LOGIC_PASS |
| WRONG_COUNT | contract_error | STATIC_LOGIC_PASS |
| WRONG_CHUNKS | contract_error | STATIC_LOGIC_PASS |
| EXTRA_FIELD | contract_error | STATIC_LOGIC_PASS |
| TRUNCATED | contract_error | STATIC_LOGIC_PASS |
| DUPLICATE_KEY | contract_error | STATIC_LOGIC_PASS |
| STALE_ACK | manifest_retry | STATIC_LOGIC_PASS |
| WRONG_STAGE | unmatched | STATIC_LOGIC_PASS |
| WRONG_KIND_STAGE | contract_error | STATIC_LOGIC_PASS |
| MC_202 | contract_error | STATIC_LOGIC_PASS |
| RAW_202 | raw_contract_error | STATIC_LOGIC_PASS |
| RAW_201 | raw_prepare_valid | STATIC_LOGIC_PASS |
| SEND_RAW | raw_send | STATIC_LOGIC_PASS |
| SEND_MANIFEST | manifest_send | STATIC_LOGIC_PASS |
| RETRY_RAW | raw_retry | STATIC_LOGIC_PASS |
| RETRY_MANIFEST | manifest_retry | STATIC_LOGIC_PASS |
| RETRY_CHUNK | chunk_retry | STATIC_LOGIC_PASS |
| CHUNK_ACK | chunk_ack_valid | STATIC_LOGIC_PASS |
| CHUNK_SEND | chunk_send | STATIC_LOGIC_PASS |
| A01_MISSING_RUN | unmatched | STATIC_LOGIC_PASS |
| A02_NULL_RUN | unmatched | STATIC_LOGIC_PASS |
| A03_BLANK_RUN | unmatched | STATIC_LOGIC_PASS |
| A04_WRONG_RUN | unmatched | STATIC_LOGIC_PASS |
| A05_MISSING_KEY | unmatched | STATIC_LOGIC_PASS |
| A06_BAD_KEY | unmatched | STATIC_LOGIC_PASS |
| A07_MISSING_SEQ | unmatched | STATIC_LOGIC_PASS |
| A08_NEGATIVE_SEQ | unmatched | STATIC_LOGIC_PASS |
| A09_BAD_SEQ | unmatched | STATIC_LOGIC_PASS |
| A10_SEQ_ZERO | chunk_send | STATIC_LOGIC_PASS |
| A11_SEQ_OVER | unmatched | STATIC_LOGIC_PASS |
| A12_STALE_CLEARED | unmatched | STATIC_LOGIC_PASS |
| A13_MATCHED_MISSING | unmatched | STATIC_LOGIC_PASS |
| A14_BAD_COUNT | unmatched | STATIC_LOGIC_PASS |

004/016/015 xóa đúng df.http.retries.uuid khi khởi tạo unit mới, đặt counter0; Delete Attributes Expression không được match counter hoặc expected/config vừa ghi.018 không xóa retry UUID trong attempt loop.005 đặt Request Content-Type=application/octet-stream;007/011=application/json. Header allowlist theo mode, không gửi X-Chunk-Seq ởMANIFEST_CHECK.

Local error evidence:017ghi RouteOnAttribute.Route=INVALID_METADATA; đây là machine-readable code kèm correlation đã gán ở004 và provenance component/relationship.010failure được giữ ở error port với nguồn EVALUATION_FAILURE; không cần giả có processor LogAttribute hoặc DB error row. Error-port connection không auto-terminate; operator tra source generation/run, component và correlation theo quyền. Không thêm credential/raw vào attributes để tạo log.

## G0.4C — Approved corrections and planning baseline

Currentcount=18instances/10types/2PG:2ListFileTimer5sec/tasks1+16downstreamTimer0sec/tasks1. P1collectorlogicalPG03 chưa frozen, không cộngcurrentcount.

F01:007/011ResponseBodyAttributeSize=4097(capturelimit), businessACK≤4096UTF8bytes.012/013trướcsuccesscheckmediaUTF8/identity/strictASCII(JSONflattypedACK)thenlength1..4096/currentattempt/schema/binding;018cleardf.http.response.* và ACK/HTTPstaleattributes.MissingContent-Length/chunkedkhôngbypass. Validprefix 4096+invalidsuffix4097 bị reject, không fakereceipt;Original/key/bodygiữ, budget3attempts.F01A chỉ preferreduntilGateAproof;Bboundedcontent/correlationfallback cầnreviewcounts/resources.

F04:trackingstrategyso sánh [current correction](../03-implementation-plan/01_G04B_FINAL_CORRECTIONS.md).PreferredconditionalTrackingEntitiesvớiownedpersistentcache/NAR/privateendpoint/quota/stateproof, trongboundedtrackingwindow; không claimalloldmtime.FallbackTrackingTimestamps chỉ trustedfreshmonotonicproducer.NoTracking chỉ single-listdiagnostic, không globalretryloop.BổsungCS chỉ candidate, chưa cài/bậtvìGateANOT_RUN.

F03transporterrors không tự đổi DBstate.COMPLETE0 có thể cùng guardACKfailure;lastchunkCOMPLETElostACKtheoF02receipt-firstreplay.Ports/keys/nativebody/expectedmetadata/retrycounterkhôngreset hoặc đổi ownership.Xem [NiFi implementation plan](../03-implementation-plan/05_NIFI_IMPLEMENTATION_PLAN.md) cho18processorcontracts/diagrams/GateA.

## G3B.1-FIX01 — Quyết định index hiện hành, 28/12/2026

**G3B1-FIX01-DEC-001 — USER_CONFIRMED.** Người dùng duyệt `fragment.index == df.chunk.seq` trên image NiFi2.13.0 ghim digest `sha256:bc4f695c6ae29c51b68062a16463fb4f6c93ccac8609e774d5097af0be034672`. Index native và seq do 010 đọc từ payload là hai giá trị độc lập, cùng bắt đầu từ 0. Chỉ bỏ `:plus(1)` tại phép so index trong P_META và exact NOT; không đổi các phép cộng khác hoặc chấp nhận cả hai quy ước. Giữ các guard UUID/binding/expected/config, safeNat trước cast, N1..200, KceilN/20, seq0..K−1, fragment.countK và record.countmin20.

Control trước sửa quan sát trực tiếp sau 009 hai bộ `(0,0,20),(1,1,1)` và guard cũ từ chối cả hai. Sau sửa: 9 native journeys/284 records/19 children qua VALID_METADATA→015→CHUNK_REQUEST; không HTTP CHUNK. [Bằng chứng FIX01](../04-implementation-evidence/G3B.1/VERIFICATION.md#g3b1-fix01) tách runtime, component seeds và synthetic API/manifest boundary.

Quan sát installed runtime là căn cứ cho bản ghim này; không suy rộng tài liệu Apache cho mọi version. Nâng NiFi/NAR/bundle phải chạy lại control trước khi áp dụng. Các nhận định one-up tại phần R2 được giữ và đánh dấu lịch sử, không còn là định nghĩa hiện hành. Không đổi API/schema/ACK/retry/receipt, source-of-truth, RTM/dependency/effort hoặc whole Gate status. Đây là G3B1-F01, khác F01 ACK của G0.4C. T005/toàn T006/G3B.1 vẫn PARTIAL; full Gate A/B–E NOT_RUN.

