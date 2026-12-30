# G0.4A — NiFi automation feasibility

Ngày khảo sát 23/12/2026. Phiên bản 1.0. Thiết kế mới mang trạng thái PROPOSED / NEEDS_CONFIRMATION. RUNTIME_VERIFICATION = NOT_RUN. Bằng chứng nguồn tại [Source Audit](02_UTBRIDORA_SOURCE_INTEGRATION_AUDIT.md).

## Kết luận có điều kiện

NiFi mang giá trị quan sát và điều khiển luồng đa nguồn, record routing, queue/back pressure và FlowFile provenance. Spring giữ quyền, atomic ingest, đối soát và API report. Đề xuất hai process groups NiFi cho ingestion và recovery. Mười PIPE dưới đây là năng lực logic, không phải mười groups đã triển khai. Pin exact NiFi2.x/NAR sau spike. Tài liệu component đã mở trong G4A-EVD-085 trở đi chưa chứng minh installed bundle.

| PIPE | Năng lực | Priority | Trigger / scheduling | Input → output | Processor / service / owner | h estimate |
|---|---|---|---|---|---|---|
| PIPE-001 | Excel/CSV ingestion | P0 CSV, P1 XLSX | Upload hoặc ListFile theo lịch | Raw file + connection → lexical envelope | ListFile, FetchFile, RouteOnAttribute; CSVReader/ExcelReader có điều kiện | 6 |
| PIPE-002 | GitHub ingestion | P0 fixture, P1 live Option 2 | Polling15phút đề xuất, run được cấp quyền | Repo ID + watermark → commit metadata | InvokeHTTP, EvaluateJsonPath, UpdateAttribute, JsonTreeReader | 8 live |
| PIPE-003 | Jira ingestion | P0 CSV snapshot, P2 live | Upload hoặc polling được cấp quyền | Issue account/project/window → versioned records | InvokeHTTP, JsonTreeReader, UpdateRecord | 10 live |
| PIPE-004 | UTB context synchronization | P0 | DF backend polling60s và user refresh | Scoped case/user/context → minimal cached refs | Spring API-028, không NiFi user session | 6 shared |
| PIPE-005 | Validation/normalization | P0 | Ingress terminal lexical parse | Raw locator+values → valid/invalid envelopes | ConvertRecord, ValidateRecord, UpdateRecord, RouteOnAttribute | 6 shared |
| PIPE-006 | Delivery DF | P0 | 20 record/chunk | Envelope → atomic receipt | InvokeHTTP API-027 + JsonRecordSetWriter | 10 shared |
| PIPE-007 | Quarantine | P0 | Malformed/invalid/permanent failure | RawRef+error → durable errors + FAILED | RouteOnAttribute/RouteOnContent, backend error store | 4 shared |
| PIPE-008 | Retry/replay | P0 | Transient hoặc authorized replay request | Retained source/version/parent → new run/receipt | RetryFlowFile, FetchFile, UpdateAttribute | 4 shared |
| PIPE-009 | Report synchronization | P0 draft, P1 delegated submit | User-confirmed intent | Frozen snapshot → UTB report receipt | Spring DF/UTB adapters API-025/031, không NiFi writer | 10 shared |
| PIPE-010 | Mentor feedback | P0 | Backend poll30s khi màn hình mở, 60s nền đề xuất | Report/revision → feedback/version | Spring API-029, NiFi không cần cookie | 4 shared |

PIPE IDs thuộc catalogue G0.4A, không kế thừa ý nghĩa số PIPE của Discovery. Giờ shared không được cộng lặp vào budget. Option 1 dùng hai nguồn nghiệp vụ synthetic độc lập qua file, gồm journal và task-system snapshot. Option 2 thêm GitHub scheduled collector có grant. CSV/XLSX/JSON là định dạng, không tự tạo ba nguồn nghiệp vụ.

## Policy áp dụng cho từng PIPE

Success phải có durable receipt và correlationId liên kết sourceConnection/batch/chunk/run/parent/sourceRecord/result/snapshot/delivery. NiFi attrs chỉ chứa ID và errorCode, full row/field errors nằm backend có ACL. Mọi PIPE gắn processingSignature gồm schema/transform/validation versions. Checkpoint chỉ advance khi đủ declared chunks/EOF/receipts. Không lấy processor success làm batch COMPLETE.

Failure routing tách transient, dữ liệu invalid, auth denied và revision conflict. Retry transient tối đa3lượt đề xuất, backoff+jitter, 429 tôn trọng Retry-After.401/403 dừng, 409 đối chiếu version/key, 422 không retry mù. Exhausted vào FAILED/quarantine với lý do, không silent drop. PIPE-004/009/010 do backend quản lý cùng policy receipt, không FlowFile provenance giả.

Back pressure thử nghiệm riêng gồm1000records/20perFlowFile=50FlowFiles, payload khoảng8KiB/FlowFile đo thực, threshold3FlowFiles hoặc128KiB, 1producer task. Gate sink demo rồi mở 1FlowFile/giây, quan sát queue tích lũy, upstream hạn chế, drain và đủ 1000occurrences terminal. In-flight có thể overshoot. Không áp dụng fault vào UTB/AI hiện hữu. Chưa chạy test này.

## Parsing, record schema và processor compatibility

Giữ raw bytes/file hash, logical CSV record ordinal+physical start line hoặc JSON pointer **trước** split/filter/coercion. Cell ban đầu dạng text. Malformed quotes/JSON root không xác định ranh giới thì quarantine cả file. Missing ID, sai ngày/quantity sau lexical parse lưu lỗi record cụ thể cùng rawRef/locator. ValidateRecord không cứu byte đã bị coercion trước đó. Business validation và durable error result thuộc Spring. File đang ghi cần atomic rename hoặc stable-size window trước FetchFile, không advance khi source còn thay đổi.

ListFile/FetchFile giữ nguồn theo completion policy được kiểm sau spike. InvokeHTTP cho source metadata và internal ingest. RouteOnAttribute cho status, RouteOnContent chỉ pattern hữu hạn trên content không nhạy cảm. ConvertRecord/ValidateRecord/UpdateRecord/QueryRecord dùng RecordReader/Writer cùng schema. SplitRecord chia chunk nhưng bảo toàn original locator. MergeRecord chỉ khi cần batching, không tự merge work item. EvaluateJsonPath lấy pagination metadata, UpdateAttribute correlation. DetectDuplicate cache chỉ tối ưu phụ. RetryFlowFile không thay DB idempotency. CSVReader/JsonTreeReader/JsonRecordSetWriter cần schema version pin. ExcelReader thuộc nifi-poi-nar theo tài liệu công bố, installed presence còn NEEDS_VERIFICATION. Không thêm processor chỉ để tăng số lượng.

## R14 đường nhập replay reason

Operator đăng nhập UTB, quyền DF_OPERATOR được cấp riêng. CLI hoặc HTTP client được phê duyệt gửi replay request qua gateway bằng session operator+CSRF, nhập reason bắt buộc, sourceConnectionId, parentRunId, source/result versions và mode RETRY_SAME_VERSION/REPROCESS_NEW_VERSION. Không truyền token qua URL hoặc lưu cookie trong NiFi flow. API-030 tạo request record trong audit_log có schema/version, kiểm current operator scope. Operator chỉ thao tác từ công cụ quản trị riêng, sinh viên không dùng.

DF trả replayRequestId một lần, NiFi nhận job từ queue/drop được provision hoặc backend dispatch theo runbook. NiFi gọi API-027 với service identity+replayRequestId. Backend kiểm request chưa consumed, đúng actor/scope/source/versions và ghi audit cùng receipt. UUID FlowFile không xác minh operator. Provenance ghi hành trình kỹ thuật, business audit giữ actor đã xác thực và reason trước dispatch. Replay từ NiFi UI thiếu replayRequestId hợp lệ bị từ chối cho effect ghi DB. Vận hành emergency chỉ xem provenance, không bypass business audit. Effort4h replay request tối thiểu nằm package recovery, không console riêng.

## Dataflow đề xuất

```mermaid
flowchart LR
 F[Journal CSV và task-system JSON] --> L[Raw store + lexical locator]
 G[GitHub polling P1] --> L
 J[Jira CSV hoặc live P2] --> L
 L --> V[PIPE-005 normalize và schema]
 V -->|valid hoặc row errors| I[PIPE-006 Spring atomic ingest]
 L -->|malformed| Q[PIPE-007 quarantine]
 I --> D[(DF records và receipt)]
 I -. transient .-> R[PIPE-008 bounded retry]
 R --> I
 D --> S[SV reconcile và confirm]
 S --> B[Backend PIPE-009 delivery]
 B --> U[UTB canonical writer]
 U --> FB[Backend PIPE-010 feedback]
```

## Failure, retry và replay

```mermaid
flowchart TD
 A[Failure] --> T{Transient và đủ quyền?}
 T -->|Có| R[Retry same key hữu hạn]
 T -->|Không| Q[FAILED hoặc quarantine]
 R --> C{Durable receipt?}
 C -->|Có| S[Return existing effect]
 C -->|Không| Q
 Q --> O[Operator nhập reason qua API-030]
 O --> B{Còn content và current scope?}
 B -->|Có| N[New run có parent và explicit versions]
 B -->|Không| M[MISSING_CONTENT hoặc DENIED]
 N --> R
```

## Laptop và spike sau này

RAM tổng/free chưa đọc được vì CIM bị chặn. Không nâng quyền. CPU logical12, driveD khoảng173GiB free và executable metadata ở G4A-EVD-084 không là benchmark. Ước lượng NiFi heap1–2GiB, UTB JVM0.75–1.5GiB, DF0.5–1GiB, DB0.5–1GiB, frontend/browser/IDE/OS/Docker thêm4–7GiB tùy sử dụng.8GiB rủi ro thiếu cao, 16GiB cần đo và giảm đồng thời, 24/32GiB nhiều headroom hơn nhưng vẫn cần đo. Không tự dừng AI đang chạy.

Repository quotas cần phân biệt active queue, content archive, provenance events và raw store. Đo RSS/disk/queue age/GC sau spike, port plan mới phải kiểm availability bằng cách được phép, không đoán port trống. Có thể serve DFfrontend build qua gateway sau này để giảm dev server, không cần hai browser profiles cho SV. Spike đầu6h tối thiểu gồm parse/routing/queue và internal HTTP receipt đơn giản trên môi trường cách ly sau phê duyệt runtime. Không cài/chạy NiFi trong G0.4A.

