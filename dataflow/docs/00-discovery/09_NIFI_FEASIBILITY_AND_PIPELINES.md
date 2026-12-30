# G0.3 — Apache NiFi Feasibility and Pipelines

Ngày khảo sát: 22/12/2026. Hiện trạng và giới hạn dựa trên [Evidence Register](01_SOURCE_AND_EVIDENCE_REGISTER.md); mọi đề xuất là **DESIGN_V1 / NEEDS_CONFIRMATION**, chưa là SRS, code hoặc phạm vi được duyệt. Trạng thái runtime không được suy từ sự tồn tại source.

## Kết luận khả thi có điều kiện

**NiFi phù hợp về thiết kế, chưa RUNTIME_VERIFIED.** Tài liệu Apache đang hiển thị component2.13.0, NiFi2 yêu cầu Java 21; chốt bản distribution/NAR/driver bằng spike sau phê duyệt. Nền Java UTB cũng khai báo21 nhưng hai JVM/container có budget riêng. Không cài/chạy flow/Docker trong G0.3. [Admin Guide](https://nifi.apache.org/nifi-docs/administration-guide.html) (EVD-219).

NiFi mang giá trị điều phối ingest trực quan, routing và quan sát queue/provenance; Spring có thể thay ingress/ETL đơn giản nhưng sẽ phải tự xây vận hành đó. SQL giữ uniqueness/transaction; Spring giữ authority/identity/conflict/confirmation; LLM không cần cho pipeline P0. [User Guide](https://nifi.apache.org/nifi-docs/user-guide.html) (EVD-218).

## Compatibility matrix đã đối chiếu tài liệu

| Processor / Controller Service | Vai trò dự kiến | Bundle / điều cần chú ý | Evidence chính thức |
|---|---|---|---|
| ListFile | Danh sách file, phối hợp FetchFile | nifi-standard-nar; cấu hình theo version; chưa thử installed image | [EVD-200](https://nifi.apache.org/components/org.apache.nifi.processors.standard.ListFile/) |
| FetchFile | Đọc file; Completion Strategy None bảo toàn nguồn | nifi-standard-nar; cấu hình theo version; chưa thử installed image | [EVD-201](https://nifi.apache.org/components/org.apache.nifi.processors.standard.FetchFile/) |
| GetFile | Mặc định không giữ file nguồn; không chọn làm mặc định | nifi-standard-nar; cấu hình theo version; chưa thử installed image | [EVD-202](https://nifi.apache.org/components/org.apache.nifi.processors.standard.GetFile/) |
| InvokeHTTP | HTTP cấu hình method/URL/timeout | nifi-standard-nar; cấu hình theo version; chưa thử installed image | [EVD-203](https://nifi.apache.org/components/org.apache.nifi.processors.standard.InvokeHTTP/) |
| ExcelReader | Controller Service nifi-poi-nar; XLS/XLSX | nifi-poi-nar, Controller Service; chưa thử installed image | [EVD-204](https://nifi.apache.org/components/org.apache.nifi.excel.ExcelReader/) |
| CSVReader | Controller Service đọc CSV/schema/header | nifi-record-serialization-services-nar; Controller Service; chưa thử installed image | [EVD-205](https://nifi.apache.org/components/org.apache.nifi.csv.CSVReader/) |
| JsonTreeReader | Controller Service đọc record JSON | nifi-record-serialization-services-nar; Controller Service; chưa thử installed image | [EVD-206](https://nifi.apache.org/components/org.apache.nifi.json.JsonTreeReader/) |
| JsonRecordSetWriter | Controller Service ghi JSON RecordSet | nifi-record-serialization-services-nar; Controller Service; chưa thử installed image | [EVD-207](https://nifi.apache.org/components/org.apache.nifi.json.JsonRecordSetWriter/) |
| ConvertRecord | Chuyển định dạng với reader/writer phù hợp | nifi-standard-nar; cấu hình theo version; chưa thử installed image | [EVD-208](https://nifi.apache.org/components/org.apache.nifi.processors.standard.ConvertRecord/) |
| UpdateRecord | RecordPath biến đổi trường | nifi-standard-nar; cấu hình theo version; chưa thử installed image | [EVD-209](https://nifi.apache.org/components/org.apache.nifi.processors.standard.UpdateRecord/) |
| ValidateRecord | Schema route valid/invalid | nifi-standard-nar; cấu hình theo version; chưa thử installed image | [EVD-210](https://nifi.apache.org/components/org.apache.nifi.processors.standard.ValidateRecord/) |
| QueryRecord | Calcite SQL trên records của FlowFile | nifi-standard-nar; cấu hình theo version; chưa thử installed image | [EVD-211](https://nifi.apache.org/components/org.apache.nifi.processors.standard.QueryRecord/) |
| RouteOnAttribute | Routing theo thuộc tính | nifi-standard-nar; cấu hình theo version; chưa thử installed image | [EVD-212](https://nifi.apache.org/components/org.apache.nifi.processors.standard.RouteOnAttribute/) |
| DetectDuplicate | Dedupe cache FlowFile attributes, có age-off | nifi-standard-nar; cấu hình theo version; chưa thử installed image | [EVD-213](https://nifi.apache.org/components/org.apache.nifi.processors.standard.DetectDuplicate/) |
| PutDatabaseRecord | Transaction theo nhóm record; không bảo đảm exactly-once liên hệ thống | nifi-standard-nar; cấu hình theo version; chưa thử installed image | [EVD-214](https://nifi.apache.org/components/org.apache.nifi.processors.standard.PutDatabaseRecord/) |
| DBCPConnectionPool | Pool/JDBC driver config; service NAR riêng | nifi-dbcp-service-nar; cần driver JAR phù hợp; chưa thử installed image | [EVD-215](https://nifi.apache.org/components/org.apache.nifi.dbcp.DBCPConnectionPool/) |
| RetryFlowFile | Vòng retry có giới hạn | nifi-standard-nar; cấu hình theo version; chưa thử installed image | [EVD-216](https://nifi.apache.org/components/org.apache.nifi.processors.standard.RetryFlowFile/) |
| LogAttribute | Allowlist thuộc tính, tránh log payload | nifi-standard-nar; cấu hình theo version; chưa thử installed image | [EVD-217](https://nifi.apache.org/components/org.apache.nifi.processors.standard.LogAttribute/) |

RecordReader/Writer phải dùng schema tương thích; ConvertRecord không tự giải quyết identity hay business mapping. ValidateRecord tách valid/invalid, QueryRecord dùng Calcite trên record set, không phải SQL query trực tiếp vào UTB. DetectDuplicate chỉ là cache-based FlowFile dedupe, không bảo đảm một hoạt động đa nguồn chỉ đếm một lần; cần record key và DB UNIQUE. ListFile→FetchFile với Completion Strategy None được chọn trong DESIGN_V1 để giữ nguồn; GetFile mặc định không giữ nguồn nên không chọn làm ingress mặc định. Những lựa chọn này là cấu hình đề xuất phải xác nhận trong spike (EVD-200–217).


## Phân chia trách nhiệm v1.1

| Thành phần | Chịu trách nhiệm | Giới hạn |
|---|---|---|
| NiFi | Visual orchestration, Record schema routing/normalization, queues/back pressure, bounded retry/replay, FlowFile provenance, parameters/process groups | Không sở hữu domain permission/confirmation hoặc transaction nhiều hệ thống; không đưa UI NiFi cho SV/Mentor |
| Spring DataFlow | Lexical ingress giữ raw/locator, assigned identity/grants, business row/field errors, API-109 atomic ingest, reconciliation/confirm, PDF+JSON export | Không duplicate task/report/review/AI của UTB; tự viết hết ETL có thể thay phần đơn giản nhưng mất visual queue/provenance demo nếu bỏ NiFi |
| SQL DataFlow | UNIQUE/FK/transaction/counters/CAS dưới Spring; source/result immutable | Không direct UTB writes, không “exact ly-once” liên hệ thống |
| AI UTB | Java timeline/preview nội bộ, report workflow sẵn có | P0 DataFlow không gọi model mới hoặc đưa fixture thẳng vào WeeklyDraftTimeline |

Tại sao NiFi: phải chứng minh điều phối hai nguồn nghiệp vụ, route valid/error, dừng upstream theo queue và replay có lineage quan sát được. Nếu chỉ upload→insert không dùng các năng lực này, Spring đủ làm và đề tài cần REDEFINE; không coi kéo processor là giá trị tự thân. 18 component trong compatibility matrix vẫn là danh mục đã khảo sát, **không phải 18 component bắt buộc P0**. PutDatabaseRecord/DBCPConnectionPool chỉ option kỹ thuật đã đọc, không sink P0. DetectDuplicate chỉ tối ưu phụ, không authority; LogAttribute chỉ allowlist ID/errorCode. ExcelReader P1 có điều kiện, không mặc định reader bundle đã cài.

## PIPE inventory — PLANNED / DESIGN_V1, chưa triển khai

Schema: RAW=bytes giữ hash/ACL; LE=lexical envelope gồm rawRef/original Locator/cells-as-text; NR=normalized record+versions; VR=NR+full row/field errors; RC=durable receipt; CS=immutable confirmed snapshot. API-109 có service identity riêng, khác API UTB.

| ID | Priority / mode / trigger | Input → output / mục tiêu | Processor / Controller Service | Success / transformation | Failure / retry | Queue / idempotency / lineage / tests |
|---|---|---|---|---|---|---|
| PIPE-001 | P0 OFFLINE_FILE, upload được cấp quyền | RAW CSV hoặc JSON→LE, nhập2 nguồn fixture | Spring lexical adapter trước NiFi; ListFile/FetchFile đọc LE từ drop controlled; JsonTreeReader/JsonRecordSetWriter | Giữ raw hash, original locator trước split/filter; header/schema version rõ | malformed whole file quarantine; encoding/size/schema unsupported báo rõ, không retry mù | 20 record/FF trong demo; stable sourceID; rawRef+batch; TC-001/003/004/012 |
| PIPE-002 | P1 HTTP_FIXTURE rồi LIVE_READ nếu duyệt | GitHub commit pages→LE/NR | InvokeHTTP + JsonTreeReader + UpdateRecord | repoID+SHA, Link pagination; watermark sau all receipts |401/403 stop; 429 Retry-After; transient bounded retry | Không dependency P0, HTTP fixture không phải file fixture; TC-005 |
| PIPE-003 | P2 UTB_ADAPTER sau grant | scoped refs/version→reference snapshot | InvokeHTTP + JsonTreeReader, auth contract mới | read adapter, không canonical write | deny stop, 409 refresh, không giả updatedSince | cần API-106–108 theo option; TC-011 biến thể UTB |
| PIPE-004 | P0 LOCAL_NIFI, sau lexical parse | LE→VR, normalize/type/schema/business validation | ConvertRecord theo schema string-envelope; UpdateRecord/ValidateRecord/RouteOnAttribute; JsonTreeReader+JsonRecordSetWriter | dữ liệu hợp lệ sang ingest; business invalid cùng ingest để giữ lỗi; original locator không đổi | processor parse/coercion fail→FlowFile quarantine, không hứa tách mọi row; backend kết luận row/field bền vững | schema/transform/validation versions; TC-004/012 |
| PIPE-005 | P0 LOCAL_SERVICE, VR chunks | VR→RC+source/result/candidates | InvokeHTTP→Spring API-109; không direct DB writer | một Spring transaction/chunk ghi source/results/errors/receipt/counters/audit | lostACK lookup/retry cùng key; DB rollback trước commit; auth denied stop; revision conflict giữ variant | ACK không là toàn batch COMPLETE; work count riêng; TC-002/007/013/014 |
| PIPE-006 | P0 LOCAL_NIFI, transient hoặc operator | retained LE/raw+parent/version→retry hoặc reprocess | RetryFlowFile/RouteOnAttribute/FetchFile; replay qua NiFi UI có quyền, reason audit | cùng version retry tái dùng result; rule version mới tạo result/run mới có parent |3 lượt tự động tối đa, exponential backoff+jitter, hết→FAILED; thiếu byte→MISSING_CONTENT | idempotency DB+receipt, bounded queue, no silent drop; TC-006/007/014/016 |
| PIPE-007 | P0 LOCAL_APP, sau SV confirm | CS→PDF phụ lục + JSON manifest | **Backend export**, không process group/processor NiFi | distinct work theo tuần+selected evidence, immutable references | stale/current permission fail block; không tự nộp report; errors giữ con text | snapshotVersion+format, export audit; TC-001/003/008/010/015/016 |

**7 logical pipeline, 2 process group NiFi P0**: Ingest(001/004/005), Recovery(006). PIPE-007 chạy backend; 002 P1 và 003 P2 chưa dựng. Không đếm file snapshot GitHub/Jira thành connector live. API-109 nội bộ và service auth nằm 12 h atomic ingest, không lén thêm API ngoài ngân sách.

## R08 — Thứ tự parse và durable row errors

1. API-101 giới hạn upload, lưu raw byte/hash ở controlled store trước xử lý. Không ép kiểu ngay. CSV UTF-8 fixed template; JSON v1 chọn array envelope có records; không tự nhận mọi dạng NDJSON/XLSX.
2. Lexical adapter Spring enumerate **logical CSV record ordinal + physical start line** (quoted newline có thể nhiều dòng), hoặc JSON pointer /records/N; giữ raw slice/ref và header, các cell dạng text. Không dùng thứ tự sau filter làm locator; không log toàn row.
3. CSV quote/delimiter hỏng không xác định ranh giới đáng tin hoặc JSON syntax/root hỏng: quarantine **toàn file**, giữ raw và error position khả dụng. Thiếu ID/sai kiểu/ngày sau lexical parse là **invalid record**, vẫn có source locator và field error. Unsupported schemaVersion chặn file trước normalize.
4. NiFi nhận envelope giữ locator, normalize và route cấu trúc bằng Record API. Schema string-envelope tránh coercion số/ngày quá sớm; ConvertRecord không bảo đảm “mọi lỗi từng dòng”. ValidateRecord structural validation khác business validation. Khi processor không parse được envelope, route failure nguyên FlowFile.
5. API-109 business validation kiểm ID/date/unit/mapping, persist full errors (field/code/message/raw value hoặc rawRef+locator) cùng result+receipt; không dùng attribute validation/error text có giới hạn làm kho lỗi. Invalid row chưa có stable ID vẫn lưu error result gắn batch+locator và rawRef, không tạo source identity giả; trường hợp này thuộc rejected, error ref trong receipt/audit với payload lỗi versioned. Cơ chế schema sau này có thể cần nullable source_record_id ở processing_result cho invalid lexical row, UNIQUE source+signature chỉ áp dụng source có ID; error result key batch+locator+signature riêng. Không tạo thêm bảng để che vấn đề.

**Spike specification (chưa chạy):** một fixture có valid+quantity sai kiểu+missingID+Unicode+ngày 31/02; expected valid rows giữ nguyên, từng invalid có original locator/raw value/code trong store. Fixture quote hỏng và JSON root lỗi → whole file quarantine, không bịa row isolation; schema v99 → unsupported. Đối chiếu raw hash trước/sau, error detail vượt attribute length vẫn truy vấn đủ. Spike đầu 8 h kiểm lexical→NiFi routes trước khi xây domain; lưu output tạm demo sau phê duyệt, không chạy trong G0.3.2.

## Transaction / replay / completion

Contract đầy đủ ở [Data Model](07_DATABASE_AND_DATA_MAPPING.md). NiFi không advance checkpoint chỉ vì InvokeHTTP200 nếu receipt chưa bền hoặc chunk thiếu. Một chunk mixed duplicate/new/invalid được phân loại dưới connection lock, commit phần mới và errors cùng receipt; không dựa exception UNIQUE làm thuật toán. Lỗi trước commit rollback cả chunk; mất ACK sau commit tái trả receipt. Concurrent request cùng key/requestHash chỉ một hiệu lực; khác hash 409. Retry/replay 3 cùng rule giữ source/result/work count; reprocess rule mới tăng processing version, không overwrite confirmed history. Same revision different raw hash là conflict variant. At-least-once delivery + idempotent effects, không tuyên bố exact ly-once.

## R09 — Back pressure test có thể chạm ngưỡng

Đây là cấu hình **chỉ đề xuất cho demo cách ly**, không cấu hình hay fault injection trên DB/UTB/AI hiện hữu. TC-006: 1000 records synthetic, 20 records/FlowFile→50 FF, khoảng8 KiB/FF (đo bytes thực và ghi lại). Connection test threshold **3 FlowFiles hoặc 128 KiB**, ingress 1 concurrent task. Tạm gate sink demo rồi mở với tốc độ khoảng1 FF/giây, nguồn sẵn ít nhất 20 FF trong lúc gate; queue count đủ vượt ngưỡng3 dù bytes chưa 128 KiB. Scheduling có thể overshoot hữu hạn do in-flight task; không giả hard capacity 3.

Expected: quan sát queue count/bytes/age tăng; upstream không tiếp tục enqueue vô hạn khi threshold reached; sink mở thì queue drain và upstream tiếp tục. Cuối đủ 50 receipt chunks/1000 input occurrences (nếu mỗiFF một chunk), 0 mất/nhân business rows sau dedupe đúng ground truth, không premature COMPLETE; ghi timeline threshold/pause/resume/receipt chứ không chỉ “1000 rows”. Scenario DB slow dùng DB demo mới duyệt; spike đầu có thể dùng bounded local synthetic sink để kiểm queue độc lập foundation. Không giả kết quả test đã có.

Cấu hình sử dụng bình thường sẽ chốt sau đo (gợi ý 20–200 records/FF, queue count+bytes giới hạn, 1 task trước); không lấy threshold test làm production sizing. Retry tự động tối đa 3 attempt, backoff+jitter, business 400/422 không retry; 401/403 stop; 409 reconcile; 429 chỉ HTTP collector P1. Log attrs allowlist connection/batch/run/locator/errorCode, không raw/token.

## R11 — Provenance, record trace và retention synthetic

FlowFile provenance theo FlowFile; 50 FF/1000 records không cho record-level lineage tự động. Mỗi LE/VR giữ sourceRecordId/resultId khi có, connection/batch/run/parent, locator/rawHash/rawRef, rule Versions và FlowFile/event correlation. Business trace ở DB: source→processing result→work link→confirmed snapshot→export event. Không dùng UUID FlowFile làm business identity.

| Loại / nơi giữ | Retention/quota DESIGN_V1 cho demo synthetic | Khi hết hạn / đầy |
|---|---|---|
| Raw uploads controlled store |7 ngày từ ingest; tổng256 MiB; tối đa 20 batch giữ raw, 5 MiB/file | Dừng nhận mới khi quota tới, báo operator; cleanup sau gate được duyệt, không lặng lẽ drop; tombstone/raw availability EXPIRED |
| NiFi content repository |48 giờ mục tiêu sau flow terminal; trần 256 MiB phần archived content, cộng active queue được giới hạn riêng128 MiB | Provenance event còn không đảm bảo byte; active/backpressured data không xóa để đạt age mục tiêu |
| NiFi provenance events |7 ngày hoặc 128 MiB mục tiêu | Event có thể hết trước/khác content; raw store còn thì re-ingest có parent/run, không gọi provenance replay nếu không còn bytes |
| Source/result/confirmed metadata + selected values |14 ngày từ confirm/ingest; demo dự kiến tối đa 7 ngày, kết thúc demo+7 ngày rồi đánh giá; trần DB metadata 256 MiB | Giữ references tới khi hết mọi snapshot liên quan, export/archive hoặc deny nhận mới khi quota; không hard-delete làm dangling refs |
| Export server artifacts |24 giờ, tổng64 MiB, snapshot refs kiểm quyền mỗi tải | Hết hạn regenerate từ snapshot nếu còn dữ liệu/quyền; bản người dùng tải ra ngoài không thu hồi tức thì |

Các quota là **ngân sách thiết kế**, không hứa NiFi có đúng thuộc tính cấu hình với hard byte limit tương ứng: spike phải map property/version thực (archive age/usage, repository partition/disks) và monitor disk free. Tổng các phần nêu trên khoảng1 GiB cộng active/runtime/DB overhead; không phải dự báo dung lượng cài Docker. Không xóa raw/content hoặc thay retention thật ở G0.3.2; không suy policy dữ liệu do anh nghiệp thật từ demo.

Snapshot giữ source revision/hash/result/rule IDs và selected values bất biến. Availability/quyền truy cập là projection/audit riêng, có thể chuyển EXPIRED/REVOKED/MISSING_CONTENT mà không sửa ngược confirmation. Replay: event+bytes còn và có quyền→replay; chỉ raw còn→re-ingest đúng phiên bản có parent; thiếu cả hai→**MISSING_CONTENT**, yêu cầu nguồn mới, không tạo bytes giả. Source/result metadata còn không chứng minh source thật đúng nội dung. Export đã tải ra ngoài cần chính sách xử lý riêng, revoke trong app không xóa bản ngoài.

## RAM/CPU/storage, laptop và cách bảo vệ

Chưa chạy NiFi/JVM/Docker hoặc đo laptop trong khảo sát. Java 21 là prerequisite NiFi 2.x theo tài liệu đã đọc; UTB baseline cũng khai báo Java 21 (EVD-060:11); hai JVM/container vẫn phải tách budget tài nguyên, không đổi source UTB. Pin exact NiFi 2.x/NAR sau spike; component docs không chứng minh bundle cài tại máy. DBCP/driver chỉ cần nếu option dùng DB processor sau này, không prerequisite sink P0 API-109.

Mức thử ban đầu NiFi heap1–2 GiB, Spring512 MiB–1 GiB, DB 512 MiB–1 GiB cộng OS/IDE/Docker; tổng laptop 8 GiB có thể khó khi AI song song, 16 GiB cũng cần đo, chưa xác nhận đủ CPU/RAM/disk. Không tự dừng dịch vụ hiện hữu; demo riêng chỉ sau phê duyệt runtime/resources. Nếu spike không đạt, giảm concurrent/task/batch/flow, đo lại hoặc REDEFINE NiFi; không gọi “khả thi đã kiểm”. Chứng minh khi bảo vệ bằng fixed dataset, queue timeline, failed receipt/retry, 3 replay không duplicate, reprocess version mới và MISSING_CONTENT, không chỉ screenshot flow.

## Cần phê duyệt

DEC-008/010/012/014/020/022: transaction owner, model 10 bảng, parsing split, NiFi pin/tài nguyên, retention và 114 h còn phải làm. [Scenarios](14_END_TO_END_SCENARIOS.md) và [RTM](16_SRS_INPUT_AND_TRACEABILITY.md) là tiêu chí test tương lai; G0.3.2 không cài/chạy flow, SQL hoặc ứng dụng.

Căn cứ chính thức kiểm lại G0.3.2: [ValidateRecord](https://nifi.apache.org/components/org.apache.nifi.processors.standard.ValidateRecord/) phân biệt schema/type coercion và writer invalid; [PutDatabaseRecord](https://nifi.apache.org/components/org.apache.nifi.processors.standard.PutDatabaseRecord/) mô tả transaction các record của một FlowFile, không chứng minh transaction chung với receipt backend; [NiFi User Guide — back pressure](https://nifi.apache.org/nifi-docs/user-guide.html) mô tả giới hạn scheduling theo queue count/bytes. Những khả năng công bố này không thay kết quả spike chưa chạy.


## Sơ đồ ingest và transaction v1.1

```mermaid
flowchart LR
 U["CSV journal + JSON execution fixture"] --> L["Spring lexical ingress: raw/hash/original locator"]
 L -->|"malformed whole file"| Q["Quarantine + error position"]
 L --> E["Lexical envelope giữ cells as text"]
 E --> N["NiFi PIPE-001/004 normalize/schema/route"]
 N -->|"valid hoặc business-invalid"| I["PIPE-005 InvokeHTTP API-109"]
 I --> T["Spring transaction: source/result/errors + receipt/counters"]
 T --> R["Reconcile / SV confirm snapshot"]
 R --> P["PIPE-007 backend PDF + JSON"]
 I -. "transient / lost ACK" .-> X["PIPE-006 bounded retry / lookup receipt"]
 X --> I
 N -. "parse envelope failure" .-> Q
```

```mermaid
sequenceDiagram
 participant N as NiFi service
 participant B as Spring ingest
 participant D as DataFlow DB
 N->>B: chunk key + requestHash + scoped identity
 B->>B: Recheck service grant
 B->>D: Begin transaction, connection row lock
 B->>D: Lookup receipt / classify new, duplicate, invalid
 B->>D: Write source + result + errors + receipt + counters + audit
 D-->>B: Commit
 B-->>N: Durable receipt (ACK may be lost)
 N->>B: Retry same key / receipt lookup
 B-->>N: Same committed receipt, no repeated effect
 Note over N,D: Batch complete only after all declared chunks + EOF
```
