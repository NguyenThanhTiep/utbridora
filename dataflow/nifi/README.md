# PG-01 — Discovery, RAW và chuẩn hóa lexical

**G3B.1 PARTIAL.** Bản [core-flow.json](core-flow.json) được lấy từ Apache NiFi **2.13.0** thật, lọc diagnostic ports và giá trị môi trường, rồi import lại qua API NiFi vào group trống. Đã kiểm 12 processor STOPPED, 3 controller service, 3 input port, 6 output port và 23 connection. Không có PG-02 trong bản này.

**Checkpoint hiện hành: G3B.1-FIX01.** Người dùng duyệt ngày 28/12/2026 quy tắc `fragment.index == df.chunk.seq` trên pinned NiFi2.13.0. Native index và seq trong payload được kiểm độc lập, cùng bắt đầu từ 0. Sau sửa, 9 hành trình native/284 bản ghi/19 child đã tới CHUNK_REQUEST; mỗi UUID có đúng một event tại 015. EMPTY và 48 ca component hồi quy đạt. Control cũ 21 bản ghi/2 child giữ riêng. Xem [báo cáo FIX01](../docs/04-implementation-evidence/G3B.1/G3B1_PG01_DISCOVERY_NORMALIZATION_REPORT.md#g3b1-fix01) và [verification FIX01](../docs/04-implementation-evidence/G3B.1/VERIFICATION.md#g3b1-fix01).

Candidate đã qua import/roundtrip STOPPED và kiểm an toàn sau dừng. Required parameters cố ý chưa đặt; imported INVALID do thiếu cấu hình không chứng minh full flow chạy được. T005 và toàn T006/G3B.1 vẫn PARTIAL theo dependency. Không có PG-02 hoặc HTTP CHUNK. Khi nâng NiFi/NAR/bundle phải chạy lại native control trước khi áp dụng quy ước này.

## Cấu trúc và ranh giới

| Nhóm | Instance production |
|---|---|
| Discovery / RAW | DF-PROC-001, 002, 003, 004, 005 |
| MANIFEST initializer | DF-PROC-016 |
| Lexical / normalize / split / metadata | DF-PROC-006, 008, 009, 010, 017, 015 |

Input ports: `RAW_SEND`, `PREPARE_OK`, `VALIDATED_MANIFEST`. Output ports: `RAW_REQUEST`, `RAW_RESPONSE`, `MANIFEST_REQUEST`, `CHUNK_REQUEST`, `TRANSIENT`, `ERROR`.

`RAW_REQUEST` phải qua dispatcher PG-02 mới quay lại `RAW_SEND`. `RAW_RESPONSE` phải qua guard trước `PREPARE_OK`; MANIFEST_CHECK hợp lệ NONEMPTY mới đưa Original vào `VALIDATED_MANIFEST`. EMPTY không vào SplitRecord. PG-01 không gửi CHUNK, tạo receipt, truy cập SQL hoặc thực hiện nghiệp vụ báo cáo.

ListFile dùng **Tracking Timestamps**, Timer 5 sec, Minimum File Age 5 sec, một task, không recurse/Record Writer. Các processor còn lại Timer 0 sec, một task. Queue 3 FlowFile / `128 KB` theo NiFi; đây là back-pressure threshold, không phải hard cap cho một transaction sinh nhiều splits. NAR cache/persistent entity cache không được bật thêm.

## Import và cấu hình

1. Import flow definition bằng giao diện NiFi HTTPS riêng hoặc `POST /nifi-api/process-groups/{parentId}/process-groups/upload`, multipart file `core-flow.json`. Bản này không phải template XML hay toàn bộ `flow.json.gz` của máy chủ.
2. Giữ toàn bộ processor/port **STOPPED**, kiểm tên, version 2.13.0, relationship, 23 connection và controller-service references. Tuyệt đối không chạy hai bộ ListFile trên cùng inbox.
3. Parameter context `DF_PG01_REQUIRED_CONFIGURATION` cố ý thiếu URL API, service authorization, truststore/password, connection selectors, connection IDs và business week. Không có URL stub hoặc credential mặc định. Chưa cấu hình thì phải fail closed; processor INVALID vì thiếu parameter không được coi là lỗi import đã sửa bằng cách tắt guard.
4. Bind inbox riêng read-only, chỉ producer tin cậy được ghi. Các đường dẫn mặc định `/dataflow/inbox/journal` và `/dataflow/inbox/tasks` phải khớp selector. `DF_CONNECTION_SELECTOR` và `DF_FORMAT_SELECTOR` là **toàn bộ biểu thức EL tin cậy** đặt qua parameter; không lồng `#{parameter}` trong string literal EL. Selector ngoài hai directory hợp lệ phải trả empty. Không lấy actor, quyền, URL hay credential từ tên file.
5. `DF_SERVICE_AUTH_HEADER` và `DF_TRUSTSTORE_PASSWORD` là sensitive parameters. Authorization của InvokeHTTP là sensitive dynamic property đã kiểm bằng descriptor thật; không đưa credential vào FlowFile attribute. TLS phải xác minh CA/hostname qua truststore riêng. Không dùng cookie trình duyệt hay tắt xác minh TLS.
6. Chỉ ENABLE service/chạy flow khi đã kiểm quy ước FIX01 và các gate hợp đồng, dispatcher/manifest guard, quyền môi trường tương ứng. Không nối trực tiếp 005→006.

## Harness G3B.1 gốc — lịch sử và bằng chứng

Toàn bộ logic thử nằm trong [harness](harness/), tách khỏi flow export. `runtime.mjs` quản lý đúng một NiFi mới với internal network, image cached pin digest, heap 1 GiB/cap 2 GiB/CPU 2, RAM guard, relay TLS, synthetic API-009 và cleanup có ownership guard. Nó không chạy MySQL, backend, Maven, Docker toàn stack hoặc tài nguyên AI. Chạy lại phần còn thiếu phải giữ phạm vi G3B.1 đã duyệt và kiểm lại resource/identity guards; tài liệu không mở quyền cho phase sau.

Fixture gốc: [manifest S10](../demo/fixtures/manifest.json). `prepare-fixtures.mjs` tạo bản sao mới; `LexicalFixtureTool.java` dùng **pure parser/projection G3A đã compile** để tạo lexical response fixtures, không khởi động backend hoặc chứng minh SQL/API thật. Classpath tham chiếu phải được kiểm cùng source/artifact hashes của G3A trước khi dùng.

Trình tự cho một namespace/run mới, sau khi đã đọc quy tắc an toàn và kiểm workspace:

```powershell
node dataflow/nifi/harness/prepare-fixtures.mjs <owned-run>
# Chạy LexicalFixtureTool.java bằng JDK21 bounded, classpath G3A đã xác minh; hoàn tất JVM trước NiFi.
node --max-old-space-size=128 dataflow/nifi/harness/runtime.mjs <owned-run>
```

Driver nhận các JSON command số tăng dần trong `<owned-run>/commands/`; kết quả ở `results/`. Các module theo thứ tự: `catalog.mjs`, `build-flow.mjs`, `journeys.mjs`, `admission.mjs`, `metadata-cases.mjs`, `discovery.mjs`, `boundary-cases.mjs`, `normalization-regression.mjs`, `export-import.mjs`, `provenance.mjs`. Chạy `discovery.mjs` lần riêng với `restartOnly:true` để thử hai checkpoint restart, sau khi chốt evidence/export ban đầu. Command `{"module":"stop"}` dừng đúng runtime của phiên. Không dùng `--resume-created` cho flow đã có sensitive parameter; tùy chọn đó chỉ phục hồi lần bootstrap trống bị guard metadata ordering chặn trong lịch sử.

F04-07 đã được phục hồi bằng `--resume-retained --after=036`: xác minh baseline270/core hash/backup hash/protected metadata/owned stopped ID, mở đúng synthetic backup DPAPI trong memory, không tạo thêm container/network/volume, rồi chạy fresh screen và `recover-f04-07.mjs`. Chỉ dùng checkpoint phù hợp với state thực tế; không chạy lại command cũ hoặc dùng cơ chế này để mở phase khác.

`publish.ps1` giữ nguyên producer gốc. Do producer chỉ chấp nhận inbox tại `demo/target/*/inbox`, harness tạo vùng riêng ở đó rồi stage **cùng bytes/mtime**, Flush(true) và atomic rename sang inbox runtime riêng read-only. Không dùng inbox `.ready` cũ. Những file generated này đều là synthetic và ignored; log/evidence ở runtime target. Các script `repair`/`fix-*`/`correct-*` lưu cách tái hiện và hiệu chỉnh những failed attempts; không phải bước bắt buộc của flow mới đã có cấu hình cuối.

Runtime evidence của lần này nằm tại `../runtime/target/g3b1-20261228T035307736Z-24f9bd11/`; artifacts ignored không thay thế source harness này. Giữ các queue lỗi để review; chỉ tiêu thụ positive transport sau capture. Nếu chuyển workspace, phải mang artifacts cần review riêng và kiểm hash, không mặc định chúng được Git lưu.

## Giới hạn đã xác minh

- Tracking Timestamps cần fresh mtime tăng nghiêm ngặt từ producer. Equal/late/copied-old timestamp không có bảo đảm tổng quát; republish bằng generation mới khi cần. Không clear listing state để ép phát hiện.
- RecordPath cuối dùng bốn target loại trừ nhau dựa trên fields gốc: nonempty→trim/uppercase; null/empty→copy giá trị gốc. Chỉ sửa `normalized.title/status`; giữ fields, originalFields, locator và binding. Điều này đã kiểm trên NiFi thật với null/empty/blank/Unicode.
- Native JSON type được G3A giữ trong raw/native records; lexical envelope chỉ chứa projection đã định nghĩa. NiFi không tái tạo numeric/object/boolean bị loại khỏi lexical projection.
- Các ca sau PREPARE/CHUNK commit, SQL idempotency, full ACK/retry, tải/retention, browser và full Gate A/B–E chưa được chứng minh ở G3B.1. Hai mẫu source S10 không phải kết quả G4 12/4/4.
- F04-07 từng bị RAM guard chặn sau ba phút. Sau cleanup RAM hồi phục, driver đã sửa được kiểm trên chính lần resume07: ba fresh samples cách10,449/10,391 giây và một fresh pre-start read riêng; recovery giữ UUID/hash,0API mới. Lịch sử initial screen có một khoảng8,034 giây và pre-start reuse vẫn được giữ, không coi hồi tố thành full protocol PASS.

## Harness FIX01 hiện hành

Run: [g3b1-fix01-20261228T053123222Z-76150387](../runtime/target/g3b1-fix01-20261228T053123222Z-76150387/checkpoint.json). Namespace, fixtures, state, volume và credential đều mới. Không dùng các lệnh resume hoặc DPAPI của run cũ cho FIX01. Credential mới chỉ ở memory/stdin/private container storage; không tạo backup DPAPI mới. Sau stop, không tự reset key hay khởi động retained encrypted flow bằng identity khác. Giữ queues/state để review; muốn chạy lại cần namespace mới và chỉ thị phù hợp.

```text
node dataflow/nifi/harness/prepare-fixtures.mjs <new-owned-run> --fix01
# Chạy LexicalFixtureTool bằng JVM bounded, kết thúc trước NiFi.
node dataflow/nifi/harness/fix01-sampler-check.mjs <new-owned-run>
node --max-old-space-size=128 dataflow/nifi/harness/runtime.mjs <new-owned-run> --fix01 --subnet=<verified-unused-subnet>
```

Command JSON/kết quả từng attempt ở `commands/` và `results/`. Trình tự đã kiểm trong run này: catalog → build-flow → control guard cũ → fix01-apply → fix01-native-journeys → metadata-cases → fix01-index-cases → boundary-cases → normalization-regression → fix01-provenance → export-import(candidate) → fix01-finish → stop. Nguồn build-flow hiện hành sinh guard mới; khi tái lập control cũ phải gắn đúng guard trong snapshot trước FIX01 rồi mới chạy `fix01-control.mjs`. Module control kiểm guard khớp snapshot; không chạy mù toàn bộ command lịch sử. Các repair/inspect module chỉ ghi cách xử lý failed bootstrap attempts.

FIX01 stage bản sao bytes canonical bằng atomic rename; đây là **SYNTHETIC_BOUNDARY**, không chạy lại producer hoặc F04. API009/PREPARE/MANIFEST/EMPTY là mô phỏng. 006/008/009/010/017/015, queue, UUID/hash/route và provenance là **NIFI_RUNTIME_VERIFIED**. Component seeds M/X/N/I tách khỏi 19 native child. Numeric/UUID oracle độc lập không lấy production EL làm expected. Export hiện hành chỉ lưu candidate; không tự ghi core trước khi runtime/import/safety đạt.

Sampler đo mới GlobalMemoryStatusEx kèm QPC monotonic: ba mẫu cách ít nhất 10.000 ms và mẫu thứ tư độc lập trước start, deadline ba phút. Ngưỡng 6.054.213.223 byte khi total 16.849.293.312 byte và helper 512 MiB; reserve khi chạy là 20%. RAM VM được kiểm riêng. Heap 1 GiB nằm trong cap 2 GiB, CPU2, internal network/TLS verify; không chạy đồng thời Maven/DB.

58 case hậu sửa = J10 + M23 + X5 + N10 + I10, không cộng control, retry hoặc 69 case lịch sử. T005 còn thiếu backend commit/409 proof. Phần kỹ thuật T006 đã kiểm; toàn T006/G3B.1 vẫn PARTIAL. Gate0 PARTIAL, full Gate A/B–E NOT_RUN. Không mở T007–010/PG02, F04-08/09/14, CHUNK expansion, G3B.2 hoặc phase khác từ kết quả này.

## G3B.2A — PG-02 độc lập theo quyền mới

Người dùng đã duyệt riêng G3B.2A để xây PG-02 và kiểm trên NiFi thật với endpoints synthetic cách ly; chưa duyệt tích hợp backend/MySQL G3B.2B hoặc nghiệm thu G3B.2C. Dashboard dành cho người dùng được hoãn. [Báo cáo G3B.2A](../docs/04-implementation-evidence/G3B.2A/G3B2A_PG02_ACK_AND_RETRY_REPORT.md) và [Verification](../docs/04-implementation-evidence/G3B.2A/VERIFICATION.md) là nguồn kết quả của lần này; phần lịch sử phía trên giữ nguyên.

PG-01 `core-flow.json` giữ từng byte và quy tắc `fragment.index == chunkSeq` đã kiểm ở FIX01. PG-02 được bàn giao riêng trong [pg02-flow.json](pg02-flow.json), chưa ghép hoặc chạy hai PG cùng backend. Sáu processor: 007/011 InvokeHTTP, 012 UpdateAttribute, 013 RouteOnAttribute, 014 RetryFlowFile, 018 UpdateAttribute; một TLS service. Không thêm script processor hoặc database processor.

ACK capture 4.097 byte; giới hạn nghiệp vụ 4.096 byte, ASCII/application-json UTF-8/identity, schema phẳng nghiêm ngặt và binding/current attempt. Original giữ UUID/body/key/expected metadata. HTTP 409/429 vào ERROR sau một lần gửi; transient/unexpected-2xx/ACK hỏng dùng tối đa ba lần gửi, penalty 5 giây, không redirect. 018 xóa dữ liệu ACK/HTTP cũ; không reset retry budget.

**Chi tiết native 2.13.0:** 014 xóa `df.http.retries` và `.uuid` khi retries_exceeded. Vì vậy nhánh này thêm `df.http.exhausted=true`, `df.http.attempts.used=3`, `df.error.code=RETRY_EXHAUSTED`. 013 chặn mọi SEND/RETURN/RETRY_READY có marker exhausted; 018 giữ marker. Không coi việc counter biến mất là một unit mới. Chỉ initializer của logical unit mới, ngoài phạm vi thay đổi PG-01 lần này, có quyền khởi tạo budget. Hai marker là thuộc tính nội bộ flow, không thay đổi API/schema/business state.

Flow export chỉ giữ 5 input ports `RAW_REQUEST`, `MANIFEST_REQUEST`, `CHUNK_REQUEST`, `RAW_RESPONSE`, `TRANSIENT`; 6 output ports `RAW_SEND`, `PREPARE_OK`, `VALIDATED_MANIFEST`, `EMPTY_ACK`, `CHUNK_ACK`, `ERROR`. Diagnostic seeds/ports/collectors/error retainers không thuộc artifact bàn giao. `EMPTY_ACK`/`CHUNK_ACK` là transport boundaries, không chứng minh backend commit. Queue 3 FlowFile / `128 KB`, không expiry; phải nối ERROR tới cơ chế giữ lỗi trước khi chạy thật.

Parameter context `DF_PG02_REQUIRED_CONFIGURATION` cố ý không có giá trị cho `DF_API010_URL`, `DF_SERVICE_AUTH_HEADER`, `DF_TRUSTSTORE_PATH`, `DF_TRUSTSTORE_PASSWORD`; hai credential parameters phải sensitive. Import qua API upload được hỗ trợ, giữ STOPPED, đối chiếu bundles/relationships/EL/service references/queue trước khi cấu hình. Thiếu cấu hình thì INVALID là fail closed. Không sao chép URL stub, service key hay cookie trình duyệt vào môi trường khác; không bật nhập production hoặc nối PG-01 trước quyền G3B.2B và gate tương ứng.

Harness mới dùng namespace riêng, cached image pin digest, internal network, heap 1 GiB/cap 2 GiB/CPU2, Windows reserve 20%. Sampler ba mẫu mới cách ít nhất 10 giây và một mẫu riêng ngay trước start; helper budget tối thiểu 512 MiB, tăng theo Working Set thực đo cộng 256 MiB. Các lần chạy lại cần tính lại RAM theo workload hiện tại, không lấy số cũ làm quyền start.

Trình tự namespace mới sau khi xác minh ownership/resources và quyền thực thi: `pg02-fixtures.mjs` → `pg02-sampler-check.mjs` → `runtime.mjs <new-owned-run> --pg02 --subnet=<verified-unused-subnet>`; command modules: `pg02-build.mjs` → `pg02-test-driver.mjs` → `pg02-components.mjs` → `pg02-provenance.mjs` → `pg02-export.mjs` → `pg02-finish.mjs` → `stop`. Chạy offline oracle sau khi có bridge fixtures. Xem invocation thực tế trong Verification; không chạy mù các repair/epoch/control modules hoặc command lịch sử. Cấm resume encrypted flow bằng identity mới; retained container/state/queues giữ để review, không có credential backup mới.

T005/T006 vẫn PARTIAL. Kỹ thuật PG-02 không thay full acceptance owner/dependency của T007/T008 hoặc Gate A. Backend/MySQL, RAW wire, durable receipt/effect/recovery, retention/load/browser và full Gate A–E thuộc bước được duyệt sau, chưa phải kết quả G3B.2A.

Kết quả runtime G3B.2A: **94 HTTP +152 component =246 canonical cases PASS**, một native exhaustion control tính riêng; provenance94 Original UUID; supported STOPPED import giữ6processor/4types/1service/5inputs/6outputs/25connections. 4096 accepted;4097/prefix bị chặn;409/429 một send; retry tối đa3. 211 canonical errors/control được đối chiếu lại queue/UUID/hash. Các số này là transport synthetic và component verification, không thay full task hoặc baseline test roots. Xem hai báo cáo trên để đối chiếu cleanup và final QA hiện hành.
