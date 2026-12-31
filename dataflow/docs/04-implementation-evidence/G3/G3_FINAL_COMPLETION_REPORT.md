# G3-FINAL — Báo cáo triển khai và nghiệm thu

## Checkpoint chuẩn bị — 30/12/2026 (+07)

**IN_PROGRESS. T001–T010 chưa được nghiệm thu lại trên runtime G3-FINAL.** Các kết quả G3A/G3B lịch sử giữ nguyên; không dùng XML G5 hoặc kết quả mô hình để thay SQL/NiFi/E2E mới.

Run duy nhất: `dataflow/runtime/target/g3-final-20261230T113419156Z-ce78bc0b/`. [Authorization](../../../runtime/target/g3-final-20261230T113419156Z-ce78bc0b/authorization.json), [baseline](../../../runtime/target/g3-final-20261230T113419156Z-ce78bc0b/baseline.json), [ma trận AC](../../../runtime/target/g3-final-20261230T113419156Z-ce78bc0b/ac-and-evidence-matrix.json), [checkpoint](../../../runtime/target/g3-final-20261230T113419156Z-ce78bc0b/checkpoint-pre-runtime-003.json).

### Kết quả thực hiện an toàn trước runtime

| Nhóm | Actual tại checkpoint | Giới hạn |
|---|---|---|
| Workspace | Đúng branch/HEAD; Git chỉ đọc; giữ 64 entry kế thừa | Báo cáo mới tạo trong đúng phạm vi G3 |
| Baseline bảo vệ | 1.374 pin; 831 artifact công khai trong manifest G5 kiểm SHA | Không mở hai ciphertext credential G5; không đọc volume hoặc worktree AI |
| Java offline hiện hành | 199 PASS = 178 + 21 ở hai lượt, không trùng suite | Source snapshot `df-01` khớp 162 pin hiện hành; SQL chưa chạy |
| Guard/comparator mới | 50 PASS ở XML02 | XML01 một lỗi fixture PC được giữ; không nới assertion |
| Model lịch sử | 65 PASS ở lượt chạy mới | Input A/B đã lọc chỉ đọc; không là NiFi runtime |
| TLS helper mới | 7 PASS, TLS loopback thật | Không phải NiFi hoặc SQL commit proof |
| Helper/lifecycle regression | 7 PASS ở XML04 | Các lượt lỗi trước giữ; supervisor độc lập primitive03 là diagnostic, không cộng lặp |
| Docker | Timeout ban đầu; sau đó Engine sẵn sàng, inventory 89 container đều dừng | Chưa tạo/start container G3-FINAL tại checkpoint này |

Tổng tạm thời **328 ca unique được chọn** thuộc các nhóm trên; parser ledger cuối và runtime sẽ được bổ sung. Không nhận số này là bằng chứng hoàn thành task hoặc Gate A.

### Persistence và nguồn Apache đúng phiên bản

[Review offline mới](../../../runtime/target/g3-final-20261230T113419156Z-ce78bc0b/persistence-offline-review.json) tái lập strict 9 path và 16 UNKNOWN. Source `DtoFactory` đúng tag NiFi 2.13.0 cùng API 2.16.0 được chính release POM tham chiếu chứng minh ba outer metadata arrays được dựng từ tập hợp; 8 leaf differences là thứ tự biểu diễn tại ba vị trí cụ thể. Bộ so mới giữ nested order, duplicate, type, bundle, parent, context và trường lạ. Còn một wrapper difference; không tự bỏ ID hoặc chuyển lịch sử Retry01 thành PASS. Cả 16 mask/null vẫn có giá trị UNKNOWN; không giải mã hoặc fingerprint bí mật để so sánh.

Đã pin thêm source mapper/serializer/synchronizer, SSL context và single-user provider để tiếp tục kiểm chứng. [Danh mục source Apache](../../../runtime/target/g3-final-20261230T113419156Z-ce78bc0b/official-source-tree-index.json). Source đúng release được giữ riêng trong run, không dùng nhánh main làm bằng chứng runtime.

### Sửa lỗi công cụ trong bước chuẩn bị

- Sampler mới cần chuyển process rows thành PSCustomObject trước `Measure-Object`; sửa trước khi mở JVM, giữ lỗi offline01.
- Phản chứng Parameter Context ban đầu trỏ wrapper không có binding; sửa fixture chọn đúng group có context, giữ assertion và XML đỏ.
- Worker gắn pipe không chứng minh được audit cuối sau coordinator crash; thử `detached:true` cũng không đạt. Giữ cả hai lượt; không tạo container khi cơ chế này chưa đạt.
- Supervisor độc lập dùng `Start-Process -WindowStyle Hidden`, launcher bất đồng bộ, PID/thời điểm tạo. Sửa trạng thái `NoProcessFoundForGivenId` thành owner đã thoát; các lỗi khác vẫn chặn. Crash thật exit17 rồi child EOF exit0 đã kiểm trong primitive03 và regression04.
- Metadata volume thiếu dấu đóng JSON trong preflight mới; sửa đúng formatter, giữ source lỗi; chưa có cấp phát tại thời điểm lỗi.

### Profile đã chuẩn bị, chưa thực thi

[Resource plan](../../../runtime/target/g3-final-20261230T113419156Z-ce78bc0b/resource-plans.json): MySQL 13348/cap1GiB/CPU1/volume mới riêng; NiFi HTTPS18448/heap1GiB/cap2GiB/CPU2/chín volume riêng; network internal có subnet đã đối chiếu host/VM/Docker. Cổng Spring dự kiến18148, relay18149. OCI index/platform/image cache đã pin, không pull hoặc build image.

Startup NiFi mới tách FRESH và RESUME: cấu hình BCrypt qua stdin, không đưa password vào argv; RESUME không gọi vendor `start.sh` vốn ghi lại login credentials. Cần runtime proof trước nghiệm thu. Source production database chỉ nhận 13308/13318; giữ nguyên guard đó và chuẩn bị adapter test-only strict cho đích13348 mới. Không dùng cổng hoặc DB cũ để né guard.

### Phần tiếp tục

Hoàn thiện và kiểm monitor runtime độc lập, cấp phát đúng quyền còn lại sau screening mới, rồi thực thi SQL, NiFi A/B/C và toàn ma trận G3 khi prerequisite có bằng chứng. Không dừng ở runner hoặc lần lỗi kỹ thuật tiếp theo. Gate0 giữ PARTIAL, full GateA/B–E chưa được nâng. G4/G5 giữ trạng thái đã chốt; không mở G2C-PRE01, G6–G10, UI hoặc deploy.


## Ti?p t?c G3-FINAL ? 2026-12-30T13:37:29.650Z

?? t?o **??ng m?t MySQL DataFlow G3-FINAL**, UUID `9086d404-0451-11f2-9a1e-46be5de51ced`, port relay `13348`, internal network, cap 1 GiB/CPU 1. Migration V1?V3: ?p d?ng 3, validate PASS, migrate l?n hai 0. C?c l??t ?? ho?n t?t ??u d?ng container exit 0, OOM/restart b?t th??ng 0.

H?i quy SQL ??u: 15 PASS, 6 FAIL, 2 ERROR, 0 SKIP; gi? nguy?n XML ??. ?? s?a adapter test-only cho fixture `DONE` ??ng quy t?c G4, metric ingestion audit t?ch `VALIDATION_COMPLETED` v? token synthetic thi?u trong runner. B? sung ki?m tra audit validation:commit 1:1 v? ca ?m native `done`. `sql-run03` ?ang ki?m ch?ng 24 ca, ch?a k?t lu?n PASS. Kh?ng s?a guard ho?c m? ?ng d?ng ?? ch?t.

Checkpoint ti?p nh?n: [checkpoint-pre-runtime-004.json](../../../runtime/target/g3-final-20261230T113419156Z-ce78bc0b/checkpoint-pre-runtime-004.json). NiFi m?i ch?a t?o; A/B/C, producer E2E, t?i v? NFR v?n NOT_RUN.


## Checkpoint G3-FINAL ? 2026-12-30T14:27:52.043Z

- H?i quy SQL hi?n h?nh: **30/30 PASS** (migration 1, G3A 23 + ca ?m native 1, retention SQL 5); kh?ng c?ng retry. B?o to?n 1.514 d?ng tr??c l??t retention, th?m 20 d?ng fixture m?i, kh?ng m?t/s?a d?ng c?.
- Offline/model/TLS th?nh ph?n: **370 ca duy nh?t ???c ch?n**, t?ch kh?i SQL v? runtime NiFi; c?c l??t ??/setup l?i gi? nguy?n.
- NiFi source cu?i: A2/B2 strict 0 kh?c bi?t, semantic 0, kh?ng mutation tr??c B. C `nifi-c03` ??t 4 service ENABLED/18 processor VALID, m?i processor/port nghi?p v? STOPPED, queue 0.
- 16 opaque values v?n UNKNOWN: 7 nh?nh kh?ng ?p d?ng ?? ki?m selector/source; 9 projection thu?c 4 logical slots c?n c?n consumer proof. **Ch?a full persistence PASS ho?c producer E2E**.
- C?c l?i ?? s?a trong run ri?ng: BCrypt2a/strict2b; shutdown trap wait143; optional group Parameter Context name do helper t? th?m undefined. C?c l?i/143 l?ch s? kh?ng ??i th?nh PASS.
- Hai quy?n t?o container ?? d?ng h?t (1 DataFlow MySQL + 1 NiFi), kh?ng native m?i. Gi? nguy?n t?i nguy?n/ngu?n/evidence c?.

Ti?p nh?n t? [checkpoint-pre-runtime-006.json](../../../runtime/target/g3-final-20261230T113419156Z-ce78bc0b/checkpoint-pre-runtime-006.json). Ph?n k? ti?p l? JAR th?t, authority/catalog c? ch? k? v? ki?m pipeline; ch?a nghi?m thu G3.

## Checkpoint 007 — authority có chữ ký và chuẩn bị JAR thật

Ngày 30/12/2026. Đây là cập nhật nối tiếp, chưa phải kết luận nghiệm thu G3. Các đoạn checkpoint 004/006 bị mất dấu trong lần ghi trước được giữ nguyên để bảo toàn lịch sử; các trạng thái hiện hành được diễn giải lại tại đây.

| Lớp bằng chứng | Kết quả hiện hành | Giới hạn |
|---|---|---|
| Offline/model/component | 386 ca duy nhất được chọn, gồm 370 ca checkpoint 006 và 16 ca guard mới | Không phải NiFi E2E; không cộng retry |
| SQL G3 | 30/30 PASS: migration 1, G3A 23 + native âm 1, retention 5 | Kết quả đã chạy trong run mới trên source G5 hiện hành |
| NiFi A2/B2 | Strict 0 khác biệt; semantic 0; không ghi cấu hình trước B2 | Không suy hai mask bằng nhau |
| NiFi C | 4 service ENABLED, 18 processor VALID; processor/port nghiệp vụ chưa schedule | Full persistence vẫn PARTIAL, chờ consumer thực |
| Authority đầu vào | Java kiểm 36 tài liệu ký, 72 kết quả ánh xạ, 3 ca âm và 3 kiểm tra operator | Fixture synthetic có mục đích; không mô phỏng authority để bỏ guard |
| Catalog thật | 18 scope, 108 công việc đầu vào qua CatalogProvisioningCommand có chữ ký; kiểm replay không thêm audit | Chưa seed kết quả ingestion, minh chứng hoặc snapshot |

Tài khoản `df_provisioner` chỉ có SELECT schema, INSERT work_item/audit_log và UPDATE các cột catalog cần thiết. MySQL 8 không biểu diễn REQUIRE SSL trong SHOW GRANTS: runner đã được sửa để kiểm riêng `mysql.user.ssl_type=ANY` của đúng tài khoản mới. Quyền TLS không bị nới lỏng; tài khoản ứng dụng giữ nguyên.

Lượt `pipeline-setup03` gặp race khi đọc audit JSON đúng lúc helper đang ghi. Đã giữ attempt đỏ và thêm việc đọc lại có giới hạn cho JSON chưa hoàn chỉnh. Lượt `pipeline-setup04` thực thi catalog thành công. Kiểm tra bất biến toàn bộ dòng trước lượt này phát hiện đúng 36 thay đổi ROOT/JOURNAL mới; lượt đỏ vẫn giữ nguyên. [Review delta độc lập](../../../runtime/target/g3-final-20261230T113419156Z-ce78bc0b/pipeline-inputs-preservation-review.json) xác nhận chúng là thay đổi input catalog được phép; toàn bộ 1.534 dòng có trước bước chuẩn bị không đổi hoặc mất. Không áp dụng ngoại lệ dữ liệu của G4/G5 cho G3.

Adapter transport chỉ nằm trong run riêng, nạp bên cạnh JAR thật qua PropertiesLauncher. Mã ứng dụng, POM, migration và flow nguồn được bảo toàn. Adapter DB kiểm UUID/schema/account/cipher mỗi lần mượn kết nối; adapter web giữ loopback 18148. Cấu hình riêng bật G4 authority có chữ ký, tắt confirmation, migration tự động và SQL init. Quét backend main chỉ phát hiện ApplicationRunner quản lý shutdown bằng stdin; không phát hiện scheduled cleanup.

Task tiếp theo đang chạy là kiểm JAR HTTPS và authentication/authorization thực (`backend-http01`), sau đó mới cho consumer NiFi dùng nguyên credential/truststore từ A2/B2/C. Producer S10, ACK 4096/4097, restart có queue, 5×200 và NFR kết hợp vẫn chưa được báo PASS.

Tiếp nhận từ [checkpoint-pre-runtime-007.json](../../../runtime/target/g3-final-20261230T113419156Z-ce78bc0b/checkpoint-pre-runtime-007.json). Chỉ một Codex; quyền tạo mới đã dùng hết: một DataFlow MySQL, một NiFi, không native. Giữ các trạng thái Gate 0 PARTIAL và full A–E chưa nghiệm thu; dừng sau G3.

## Checkpoint 008 — S10 toàn tuyến và hai lỗi công cụ đã khoanh vùng

Ngày 30/12/2026. G3 chưa hoàn tất; cập nhật này không nâng Gate 0 hoặc Gate B–E.

S10 đã thực thi bằng producer ghi `.part` rồi atomic rename, NiFi PG-01/PG-02 thật, JAR hiện hành trên HTTPS và MySQL riêng. Sáu request gồm 2 PREPARE, 2 MANIFEST_CHECK read-only và 2 CHUNK. Đã giữ FlowFile trước từng InvokeHTTP, đối chiếu body SHA-256/correlation/run/key/sequence với wire và receipt, kiểm terminal giữ nguyên UUID/hash của Original, lưu provenance và lineage.

| Chỉ số S10 | Thực tế |
|---|---:|
| Journal / Tasks / occurrence | 11 / 9 / 20 |
| Mới / trùng / invalid | 12 / 4 / 4 |
| Processing result / work evidence | 16 / 12 |
| Receipt PREPARE / CHUNK | 2 / 2 |
| Audit ingestion có hiệu lực | 4 |
| MANIFEST_CHECK tạo receipt/effect | 0 |
| Native Tasks so đúng fixture qua SQL binary-safe | 9 |

Audit toàn scope còn gồm 12 WORK_EVIDENCE_LINKED, 3 VALIDATION_COMPLETED, 1 SCOPE_VALIDATION_FAILED và 1 CATALOG_PROVISIONED. Đây là các nhóm riêng, không cộng chúng vào bốn effect ingestion. Không CONFIRM, không tạo snapshot hoặc báo cáo chính thức.

Hai lỗi runner và một lỗi observer được giữ nguyên lịch sử:

1. `s10-pipeline01` dừng trước producer vì runner giả định controller service còn ENABLED. Cấu hình có chủ ý `autoResumeState=false` đưa chúng về DISABLED sau restart. Đã áp dụng lại passive guard, chỉ enable đúng bốn service rồi vẫn bắt buộc 18 processor VALID. Không sửa flow, key hoặc parameter nhạy cảm.
2. `s10-pipeline02` đạt các assertion nghiệp vụ nhưng attempt tổng vẫn FAIL_RECORDED do tunnel bị container stop trước, trả exit 137. Không có OOM hoặc restart bất thường. Đã sửa thứ tự đóng helper; `tunnel-cleanup01` chứng minh tunnel EOF exit 0 khi NiFi còn chạy, sau đó container exit 0. Hai terminal ACK giữ nguyên UUID/hash qua restart. Attempt đỏ cũ không đổi thành PASS.
3. Observer MySQL CLI mặc định Latin-1 làm hỏng dấu trong bản đọc JSON. [Probe chỉ đọc](../../../runtime/target/g3-final-20261230T113419156Z-ce78bc0b/unicode-observer01-proof.json) dùng HEX của dữ liệu lưu trữ xác nhận chín native Tasks đúng UTF-8 hoàn toàn; observer thêm `--default-character-set=utf8mb4`. Không UPDATE dữ liệu. Bản đọc cũ giữ nguyên và không dùng để kết luận chuỗi Unicode. Các fingerprint cũ chỉ chứng minh projection được mô tả của phiên SQL; trước mọi mutation tiếp theo phải bổ sung baseline binary-safe, không thay hash lịch sử để ép PASS.

[Review S10 độc lập](../../../runtime/target/g3-final-20261230T113419156Z-ce78bc0b/s10-current-source-independent-review.json) kết nối wire/receipt/native/source pin và tách lỗi cleanup lịch sử. Bốn logical slot opaque đã được consumer TLS/auth thật sử dụng thành công, không ghi lại secret sau restart. Giá trị opaque vẫn UNKNOWN; không kết luận exact value equality.

SQL trước S10 có 1.750 dòng; sau S10 có 1.838 dòng, thêm 88 trong scope S10, đổi hai dòng được phép trong scope, không mất dòng hoặc thay ngoài scope theo fingerprint projection đã ghi. Metadata 89 container cũ và 1.374 protected source/evidence pins không drift trong các lượt đã hoàn tất; nội dung database cũ NOT_INSPECTED.

RAM lượt S10: Available thấp nhất **3.248.766.976 byte**, used cao nhất **80,718675%**. Guard dự phòng 5% đạt, OOM/swap cgroup không ghi nhận. Đây không phải bài NFR tối thiểu 20 phút và peak ngắn đã vượt 80%, vì vậy không báo PASS DF-NFR-009/DF-TC-083. P11 ghi owner DF-TC-083 là DF-G9-T002; không tự thực thi G9 hoặc miễn tiêu chí liên quan G3.

Còn phải chạy phần còn lại của 20 kịch bản, boundary 1/19/JSON21, ACK 4096/4097 và ca âm trên NiFi hiện hành, F04-08/09/14, retry/restart có tải, 5×200/back pressure và đối chiếu toàn ma trận task/gate. Đã chuẩn bị 94 fixture ACK có danh tính mới; hiện chỉ là STATIC_FIXTURES, chưa có kết quả runtime mới cho 94 ca này.

Checkpoint tiếp nhận: [checkpoint-pre-runtime-008.json](../../../runtime/target/g3-final-20261230T113419156Z-ce78bc0b/checkpoint-pre-runtime-008.json). Hai container của run đã dừng sạch tại thời điểm checkpoint; quyền tạo mới đã dùng hết. Tiếp tục công việc được duyệt, chưa kết thúc G3 và không chuyển G6.

## Checkpoint 009 — Biên CSV/JSON và tối ưu helper đang kiểm chứng

Đây là checkpoint tiếp tục, chưa nghiệm thu G3. Nguồn ứng dụng và bằng chứng G4/G5 vẫn được bảo vệ; không tạo thêm container. Đọc [checkpoint 009](../../../runtime/target/g3-final-20261230T113419156Z-ce78bc0b/checkpoint-pre-runtime-009.json) trước khi resume.

### Kết quả mới đã xác minh

- Boundary 01–03 giữ nguyên các attempt đỏ: sai tên cột observer; thiếu `component.id` trong tham chiếu context kế thừa theo NiFi 2.13; lỗi PowerShell do replacement string chứa ký hiệu `$'`. Đã sửa riêng tool và giữ source cũ. Chưa dùng các lượt này làm bằng chứng pipeline PASS.
- Hai ACK S10 đã được chụp UUID/hash, đối chiếu receipt và request hash chuẩn hóa trong SQL, rồi mới drain theo policy một lần. Có marker `boundary-pipelines02-ack-drain-prior-S10-complete.json`; không phát lại S10 hoặc xóa dữ liệu S10.
- Context của case CSV 21 đã tạo một lần, giữ lại để resume đúng case `3808c94a-0c12-4220-8875-da6373f0a781`, generation `31ad920a-cf96-476b-892d-186ce6541451`. Chưa có producer hoặc business HTTP của case này ở checkpoint này.
- Boundary 04 bị resource guard dừng trước callback nghiệp vụ: Available 3.169.193.984 byte, yêu cầu còn lại 3.256.790.426 byte, thiếu 87.596.442 byte. Helpers được đo khoảng 1,64 GB; không hạ reserve/cap để chạy. Monitor dừng đúng NiFi/JVM/MySQL; container exit 0, không OOM/restart ngoài dự kiến.
- Sau dừng, `direct-mysql-relay01-post-boundary04-preservation.json` xác minh lại đủ 1.838 dòng bằng fingerprint binary-safe: thêm 0, mất 0, đổi 0. Phép đo này bổ sung bảo toàn sau boundary 04, không sửa fingerprint cũ có giới hạn charset.
- Bản sao producer riêng đã qua 7 ca thực offline PowerShell. Parser Docker multiplex mới qua 10 ca; helper regression 07 qua 7 ca, thay lựa chọn 06 cùng bảy test, không cộng retry thành test mới.

### Helper còn đang sửa và kiểm chứng

Thử dùng Docker Engine trực tiếp cho relay MySQL đã có TLS/JAR thật nhưng chưa nghiệm thu: lượt 01 sai fixture thiếu connection header; lượt 02 có một exec exit 141 khi đóng kênh. Giữ nguyên hai FAIL. Relay MySQL đã trả về bản riêng của run vốn được kiểm chứng; không thay source backend hoặc schema.

Relay NiFi đang được tối ưu bằng Engine stream trong Node để giảm PowerShell chạy lâu. Probe 01 đã có HTTPS/auth và tunnel TLS CA/SAN thực, nhưng đóng tunnel chưa đủ evidence; monitor audit gặp exec ID lịch sử bị Docker thu hồi. Giữ FAIL và ghi riêng exit chưa quan sát được là UNKNOWN, dù container stopped chứng minh không còn helper trong đó. Không suy exit riêng bằng 0 từ exit container.

Bản sửa tiếp theo dùng EOF ứng dụng có khung, xác nhận actual exec terminal trước đóng transport, lưu bằng chứng terminal bất biến và để monitor kiểm riêng các exec của lượt hiện tại. Probe `direct-nifi-relay02` đang chạy tại thời điểm ghi; chỉ đọc result/monitor/exit proof sau khi hoàn tất để kết luận. Không coi model hoặc HTTPS đơn lẻ là pipeline PASS.

### Phần chưa xong và điểm resume

1. Nghiệm thu relay NiFi ít RAM: TLS, packet, EOF, coordinator crash, actual exit và monitor cleanup; không hạ guard hoặc tăng timeout tùy tiện.
2. Resume boundary CSV/JSON 21 từ context/generation nêu trên; giữ `fragment.index == chunkSeq` và split 20+1. Trước DML phải có fingerprint binary-safe và allowed scope.
3. Còn ACK runtime matrix, F04-08/09/14, các biên/discovery/restart, 5×200 với queue/back pressure và bài đo NFR đúng chuẩn. Các tool ACK lab mới chỉ là chuẩn bị, chưa import hoặc chạy.
4. Giữ kết quả SQL 30, HTTP/auth 6 và S10 theo checkpoint 008; không cộng các lần probe hoặc retry thành test nghiệp vụ mới. Bằng chứng mới phải ghi đúng tầng.

G3 và full Gate A chưa PASS. Gate 0 PARTIAL; B–E không được nâng; G4/G5 giữ kết luận lịch sử. Không thực hiện G6 hoặc hành động Git ghi.

## Checkpoint 010 — API/SQL hiện hành đã qua, tiếp tục kiểm pipeline

Checkpoint này nối tiếp 009; G3 chưa nghiệm thu. Nguồn chuẩn tiếp tục tại [checkpoint 010](../../../runtime/target/g3-final-20261230T113419156Z-ce78bc0b/checkpoint-pre-runtime-010.json). Không tạo run, container hoặc database khác.

### Bằng chứng mới

- `direct-nifi-relay02` đạt TLS/auth, reverse tunnel CA/SAN, EOF và lỗi coordinator trên NiFi thật; monitor dừng sạch. Các exec cũ không còn inspect được được giữ UNKNOWN, không chuyển thành exit 0.
- Đã sửa thiếu sót của **tool sàng lọc**: phải cộng JVM đang chạy theo PID + creation time và cả monitor/helper. Monitor độc lập trước đó đã tính JVM và chặn boundary 05 trước business callback; không miễn hoặc hạ ngưỡng. Bộ 12 đối chứng JVM/wait và một đối chứng hủy login đã qua. Cửa sổ RAM thêm được lưu BEGIN/END bằng clock đơn điệu, không mất khi attempt lỗi.
- Boundary 06 đã dùng thứ tự NiFi → MySQL → JAR; JAR có lúc đủ điều kiện mở sau chờ RAM, nhưng bước tăng tải bị monitor chặn. Wire nghiệp vụ 0; chưa phát CSV/JSON 21. Phép chờ cộng dồn đã dùng 800.782 ms, còn tối đa 99.218 ms; không cấp lại cửa sổ 15 phút.
- Tiếp tục giảm overhead bằng Engine attach/start/wait cho đúng container đã có, chỉ `RESUME`; giữ nguyên entrypoint, cap, heap, volume và image. `direct-nifi-relay03` đạt kiểm chứng thật, bao gồm monitor đối chiếu PID/StartedAt và Docker wait exit 0. Sáu đối chứng từ chối FRESH, sai owner/full ID và input bootstrap đã qua.
- `api-matrix01` đạt **9 nhóm API/SQL, 21 request HTTPS thật**: 201 dòng, raw quá giới hạn, zero-byte, malformed, manifest sai 6 biến thể, authentication, CHUNK quá giới hạn, JSON native null/missing và generation replay/conflict. Đây là API-client/JAR/MySQL, **không tính thành NiFi E2E**.
- Bảo toàn sau boundary 06 đã kiểm lại: 1.838 dòng giữ nguyên hoàn toàn trước API matrix. Sau API matrix: 1.882 dòng, thêm 44 và đổi 7 dòng trong đúng scope đã đăng ký; mất 0, thay đổi ngoài scope 0. Independent container-start audit của MySQL ghi exit 0.

### Trạng thái hiện tại và phần thiếu

`boundary-pipelines07` đang kiểm lại CSV/JSON 21 sau hai tối ưu helper đã chứng minh. Đọc result và monitor của attempt này trước khi resume; không suy PASS từ việc khởi động được dịch vụ. Case CSV vẫn dùng context/generation đã ghi tại 009. Nếu chưa có file producer thì chưa phát; nếu đã phát, phải đọc evidence/queue/SQL thực và giữ nguyên generation.

Đã chuẩn bị policy/journal/builder/driver ACK lab riêng, 94 fixture HTTP và 152 vector thành phần mới. **Chưa import/tạo lab hoặc chạy các fixture này ở thời điểm checkpoint.** Lab không đọc inbox, không mở backend/MySQL, không được sửa core/Parameter Context gốc hoặc xóa ERROR; chỉ có capability riêng sau authentication và kiểm core quiescent. Các model và file chuẩn bị không được tính là NiFi runtime.

Giữ các thiếu sót đã nêu: full matrix discovery/restart, ACK 4.096/4.097 byte thực, F04-08/09/14, bounded retry, 5×200/back pressure, bài đo NFR đủ chuẩn và nghiệm thu T001–T010/Gate A. Giá trị opaque vẫn UNKNOWN; không suy bằng nhau từ mask. G4/G5, Gate 0 và B–E giữ kết luận lịch sử; không làm G6.

## Checkpoint 011 — Full-stack bị chặn, ACK runtime độc lập đang chạy

Tiếp tục từ [checkpoint 011](../../../runtime/target/g3-final-20261230T113419156Z-ce78bc0b/checkpoint-pre-runtime-011.json). Không chạy lại G0 hoặc tạo tài nguyên thay thế. Các đoạn trước là lịch sử tại thời điểm ghi.

### Kết luận mới đã có bằng chứng

- `boundary-pipelines07` kết thúc `FAIL_RECORDED` do không đủ RAM mở JAR, wire nghiệp vụ 0. Monitor và hai container dừng sạch. Cửa sổ chờ thêm đã **hết**; ledger đo 902.633 ms, gồm phần vượt danh nghĩa 2.633 ms khi hoàn tất chu kỳ đo. Giữ số thực, không ghi thành 900.000 hoặc cấp thêm cửa sổ. Các lượt sau chỉ được chạy nếu các mẫu đạt ngay.
- 9 nhóm API/SQL hiện hành đã qua với 21 request thật. Bảo toàn 1.838 → 1.882 dòng, thêm 44 và đổi 7 dòng trong scope đăng ký; mất 0, đổi ngoài scope 0. MySQL đã dừng, volume/schema/raw giữ lại.
- ACK lab dùng đúng NiFi đã có, hai group phụ trợ tách khỏi core, 6 processor PG-02 + 17 harness, 15 port và 1 SSL service riêng kế thừa Parameter Context. Không thêm intake đọc inbox; không ghi Parameter Context gốc hoặc source ứng dụng. Một wrapper lab trống đã được xác minh và adopt sau lỗi import dependency; không tạo wrapper thay thế.
- `ack-lab02` có hai ACK dương đúng UUID/hash nhưng tổng lượt FAIL vì relay quản trị hết hạn idle rồi bị tái dùng. Đã sửa bằng deadline socket **nhàn rỗi** 5 giây; timeout request 15 giây và relay 30 giây giữ nguyên. Bốn model chống đóng nhầm request và rò listener đã qua.
- `ack-lab03` đạt runtime thật và cleanup: cả MANIFEST/CHUNK đúng 4.096 byte chấp nhận một lần; 4.097 byte bị giữ tại ERROR sau đúng 3 lần gửi. Bốn ca này chưa thay cho toàn ma trận hoặc backend E2E.
- `ack-lab04` FAIL ở adapter đăng ký handle query provenance, không bỏ guard để qua. Đã dùng adapter đi qua transport wrapper, thêm hai model seam; query tạm của lượt lỗi không được hồi tố là đã cleanup thành công.
- JUnit được chọn đã đếm từ XML: **199 Java offline + 275 model/component = 474 PASS**, 0 FAIL/ERROR/SKIP trong tập này; SQL hiện hành **30/30 PASS**. Giữ SKIP symlink Windows kế thừa như một giới hạn riêng, không biến nó thành runtime PASS.

### Công việc đang thực hiện

`ack-lab05` đang chạy 94 fixture HTTP và 152 vector thành phần trên NiFi thật, MySQL/backend đều dừng. Mỗi Original được đăng ký từ queue/seed riêng, đối chiếu UUID/hash, truy vấn provenance và lineage native; ERROR được chuyển vào queue riêng và giữ lại. Sáu ca đã có trước được chạy lại dưới source epoch mới, không cộng thành ca mới.

**Không sửa bất kỳ file nào trong `ack-lab05-runtime-source-pins.json` khi lượt này còn chạy.** Đọc journal append-only `ack-lab/journal.jsonl` và result/monitor trước resume. Có marker dừng coordinator riêng theo owner/run nếu cần dừng có kiểm soát; không giả marker lỗi monitor hoặc xóa claim.

### Phần còn thiếu và mức nghiệm thu

T001–T004 có backend/XML/API/SQL để rà AC theo owner; xem `task-evidence-owner-review01.json`, chỉ là draft, chưa phải nghiệm thu cuối. Dependency T001 lấy đúng P09, không lấy dòng diễn giải nhầm trong ma trận khởi tạo.

T005/T006 còn thiếu ma trận producer → NiFi → JAR → MySQL ngoài S10. F04-08/09/14 xuyên suốt, restart/back pressure 5×200 với 1.000 terminal/55 receipt/60 HTTP và một số discovery/biên chưa có bằng chứng đủ tầng. T007/T008 chỉ có technical proof một phần và dependency chưa đóng. T010 có retention SQL thật nhưng dependency T009 chưa đạt. Không gộp các tầng riêng để coi là E2E.

Core A2/B2 strict/semantic 0 và consumer proof S10 vẫn giữ phạm vi cũ; 16 opaque values không được miễn hoặc coi bằng nhau từ mask. Lab mới là revision phụ trợ, chưa có chu kỳ A/B/C riêng sau thêm lab. TC083 formal thuộc G9-T002 theo P11; chưa chạy G9 hoặc bài kết hợp đủ ≥20 phút. Giữ G3/full Gate A chưa PASS, Gate 0 PARTIAL và B–E NOT_RUN. Dừng tại G3.


## Nghiệm thu cuối G3-FINAL — 2026-12-30T20:31:51.467Z

**Kết luận: PARTIAL_RUNTIME_BLOCKED; chưa đủ điều kiện G3 PASS. Dừng tại G3.** Việc còn thiếu không được chuyển sang G6/G9 để đóng G3. Đã hoàn tất các phần độc lập được kiểm chứng dưới đây; không hạ AC, bỏ test hoặc nới guard.

### 1. Phạm vi và nguồn chốt

Worktree duy nhất \utbridora-dataflow, branch feature/utb-dataflow, HEAD 472257eff07edcb3ea4bb2091a5106396665ad78. Một Codex, không subagent. Giữ nguyên G4/G5 và ngoại lệ lịch sử của chúng; không đọc database/credential/volume cũ hoặc worktree AI. Build/JAR hiện hành đã chạy có SHA-256 `270b41cff291b5b2d6400085f58d5fb3e2f7d4fae878bd135bb131b96ed2fe56`. Chỉ adapter/công cụ/fixture riêng dưới run được sửa; source ứng dụng, native, frontend, POM, migration và SRS/RTM giữ nguyên.

[Source/Git proof](../../../runtime/target/g3-final-20261230T113419156Z-ce78bc0b/final-git-and-source-verification.json) xác minh 1.374 pins, không drift; thay đổi Git-visible của phiên chỉ ba tài liệu G3 mới. Trạng thái inherited được giữ nguyên. [Checkpoint cuối](../../../runtime/target/g3-final-20261230T113419156Z-ce78bc0b/checkpoint-final.json) ghi owner, full IDs, UUID, schema, source, kết quả và giới hạn resume.

### 2. T001–T010 theo owner, dependency và AC

| Task | Owner | Trạng thái | Bằng chứng/khoảng trống quyết định |
|---|---|---|---|
| DF-G3-T001 | ING | PASS | Raw immutable/PREPARE, giới hạn byte, generation/hash, lease, current grant |
| DF-G3-T002 | ING | PASS | Parser native CSV/JSON, BOM/multiline/Unicode, ordinal/locator và biên |
| DF-G3-T003 | ING | PASS | MANIFEST_CHECK read-only, manifest toàn mảng và hai mode |
| DF-G3-T004 | ING | PASS | Atomic CHUNK, receipt-first, concurrent RR, rollback và hạn 14 ngày |
| DF-G3-T005 | NI | PARTIAL | S10 đạt đường thực; thiếu ma trận discovery/F04 và fault sau commit |
| DF-G3-T006 | NI | PARTIAL | Giữ fragment.index == chunkSeq; chưa đủ CSV/JSON21, các biên trên toàn tuyến |
| DF-G3-T007 | NI | PARTIAL | 94 HTTP +152 component trên NiFi thật đạt; còn dependency T006 và fault postcommit |
| DF-G3-T008 | NI | PARTIAL | Retry≤3, không409/429 và restart Original đạt technical; full Gate A chưa đủ |
| DF-G3-T009 | NI | BLOCKED | Chưa có 5×200, timeline back pressure và số liệu SQL/ACK thực bắt buộc |
| DF-G3-T010 | ING | PARTIAL | 5 retention SQL và expiry/concurrent replay đạt; dependency T009 chưa đạt |

[Ma trận AC đầy đủ](../../../runtime/target/g3-final-20261230T113419156Z-ce78bc0b/final-task-ac-review.json) chứa canonical P09, dependency đúng nguồn, mapping từng tên test/XML và 54 correction variants. T001 không dùng dòng diễn giải dependency nhầm trong ma trận ban đầu. G1/G2 được kế thừa đúng phạm vi foundation/prerequisite đã nghiệm thu, không nâng các full DF-TC roots. Các suite G4/G5 56 SQL không chạy lại vì source bảo vệ không đổi; 23 G3A hiện hành, ca âm native riêng và S10 thực đã thực thi trên tích hợp hiện tại. 764 ca G5 không được tính thành ca G3 mới.

### 3. Số liệu đã kiểm tra theo từng tầng

| Tầng được chọn | PASS | FAIL | ERROR | SKIP | NOT_RUN/giới hạn |
|---|---:|---:|---:|---:|---|
| Java offline hiện hành | 199 | 0 | 0 | 0 | 0 trong tập được chọn |
| Model/component/tool hiện hành | 291 | 0 | 0 | 0 | Không là runtime NiFi/SQL |
| MySQL thật: migration1 + G3A24 + retention5 | 30 | 0 | 0 | 0 | G3A24 =23 mapping lịch sử +1 negative native status |
| HTTPS authentication/TLS với JAR thật | 6 | 0 | 0 | 0 | Không là producer E2E |
| API-client → JAR → SQL | 11 nhóm | 0 | 0 | 0 | 29 request thật; không có NiFi trong tầng này |
| NiFi → synthetic ACK HTTP | 94 | 0 | 0 | 0 | Không giả backend commit |
| Component trên NiFi thật | 152 | 0 | 0 | 0 | Có UUID/hash và native provenance/lineage |
| NiFi pending retry qua restart | 1 | 0 | 0 | 0 | Endpoint synthetic, không là F04-08/09 |
| Producer → PG01 → PG02 → JAR → MySQL → ACK | 1 S10 nghiệp vụ | 0 assertion nghiệp vụ S10 | 0 | 0 | 19/20 kịch bản chưa đủ bằng chứng toàn tuyến; S10 attempt gốc còn FAIL cleanup |
| 5×200/back pressure thực đầy đủ | 0 | 0 | 0 | 0 | NOT_RUN dưới resource guard |

[JUnit selection](../../../runtime/target/g3-final-20261230T113419156Z-ce78bc0b/selected-junit-review03.json) được đếm từ testcase XML, không cộng retry; 490 offline/model và 30 SQL là các tập riêng. Ca symlink ở lịch sử G2C/G3A từng SKIP vẫn giữ nguyên XML. Ca current `OrphanCleanupServiceTest.symlinkRawNeverDeletesTarget` đã tự chạy PASS; không chuyển SKIP cũ thành PASS. [Ledger theo tầng và attempt](../../../runtime/target/g3-final-20261230T113419156Z-ce78bc0b/final-runtime-case-ledger.json) giữ nguyên 28 result mang FAIL_RECORDED và các kết quả khác; đây là số attempt/probe, không phải 28 ca nghiệp vụ mới. XML final-affected-models01 có một lỗi setup trùng thư mục; đã chạy output mới02 đủ23 PASS, không xóa thư mục hoặc claim cũ.

### 4. Persistence, Snapshot C và opaque values

- Lịch sử Retry01 giữ strict9, 16 UNKNOWN và FAIL gốc. Đối chiếu release `rel/nifi-2.13.0` bằng các Java source chính thức đã pin: metadata multiset đúng ba vị trí, wrapper ID dẫn xuất có nguồn, không sort/loại ID toàn cục.
- [A2/B2 trên source cuối](../../../runtime/target/g3-final-20261230T113419156Z-ce78bc0b/current-persistence-final-source-comparison.json): strict differences0, semantic differences0 trên projection cấu hình có thể quan sát; một lần import production, configuration mutations trước B bằng0. Không re-import/restore hoặc ghi lại secret.
- [Snapshot C](../../../runtime/target/g3-final-20261230T113419156Z-ce78bc0b/nifi-c03-C-proof.json):4 controller service ENABLED,18 processor VALID, processor/port schedule calls0, queues core rỗng tại C. Các memory comparison cũ có2 path optional `undefined` do capture helper; file pre/post-json-boundary lưu đúng omission chỉ ở metadata name không có trên wire JSON. Không sửa snapshot lịch sử hoặc bỏ phân biệt null/absent.
- 7 opaque null có selector/dependency inactive và không fallback;9 mask thuộc4 logical slots có mapping consumer và TLS/auth thật, gồm S10. **Cả16 giá trị vẫn UNKNOWN**; không in/decrypt/so fingerprint secret hay coi mask bằng nhau. Không dùng functional proof để tuyên bố exact value equality.
- Bài workload riêng `auxiliary-retry02` giữ projection cấu hình, toàn bộ ERROR Originals và pending Original qua restart; không thay A2/B2 rỗng hoặc miễn full Gate A. Aux có23 processor (6 PG02 +17 harness),15 port,1 service kế thừa context; core business vẫn18 instances/10types/2PG.

### 5. ACK, retry và fault còn thiếu

[ACK runtime chốt](../../../runtime/target/g3-final-20261230T113419156Z-ce78bc0b/ack-lab05-result.json) cùng journal 16.090 artifact đã đối chiếu hash: ACK4096 byte hợp lệ được chấp nhận;4097 byte bị từ chối kể cả4096 đầu là JSON hợp lệ, whitespace/suffix và biên UTF-8. Kiểm media/encoding/schema/duplicate key/binding/stale/counter; Original giữ UUID/hash. Tối đa3 lần gửi gồm lần đầu; HTTP409/429 không tự retry; ERROR được giữ trong queue riêng, không drop/auto-terminate. 94+152 là số ca duy nhất của source epoch chốt, không cộng các probe hoặc lần chạy lặp.

[Restart/retry runtime](../../../runtime/target/g3-final-20261230T113419156Z-ce78bc0b/auxiliary-retry02-result.json) đạt: Original `3778d7c9-2784-4e20-86e7-125db5b36f1d` đã gửi503 trước; sau lỗi tool, đúng Original được tìm lại, không seed mới; giữ retry=1/dispatch=1, UUID/body/key/binding qua stop/start cùng instance. Lần gửi thứ2 nhận200, terminal VALIDATED_MANIFEST, native provenance/lineage truy vết được; các ERROR trước vẫn nguyên. So trước/sau được chụp trước enable/config write của chu kỳ mới.

**C-F04-08, C-F04-09:** chưa gây mất ACK sau PREPARE/CHUNK commit thật rồi restart NiFi trên full stack. **C-F04-14:** API409/generation conflict có proof, NiFi routing với backend thật chưa có. Không lấy stub/replay SQL riêng để thay các ca này. C-F01-10/11 postcommit do đó cũng chưa đủ bằng chứng NiFi/backend đồng thời.

### 6. Golden S10, biên và back pressure

[S10 business proof](../../../runtime/target/g3-final-20261230T113419156Z-ce78bc0b/s10-current-source-independent-review.json) đã đi đúng producer .part → atomic.ready → ListFile/FetchFile → PG01 → PG02 → HTTPS JAR → MySQL → ACK. 11 Journal +9 Tasks,20 occurrence,12 mới/4 trùng/4 invalid,16 processing result,12 work_evidence,4 receipt (2 PREPARE +2 CHUNK),4 ingestion audit;2 MANIFEST_CHECK read-only không receipt/effect. Audit toàn scope còn có12 WORK_EVIDENCE_LINKED,3 VALIDATION_COMPLETED,1 SCOPE_VALIDATION_FAILED,1 CATALOG_PROVISIONED; không ép thành bốn audit tổng. Không fake O20, seed output, CONFIRM hoặc tạo báo cáo chính thức. Native9 Task đã được so binary-safe UTF-8; observer Latin-1 cũ giữ giới hạn, không UPDATE dữ liệu để sửa kết quả đọc.

S10 attempt gốc còn FAIL do tunnel exit137 sau container stop, không phải OOM. [Cleanup correction](../../../runtime/target/g3-final-20261230T113419156Z-ce78bc0b/tunnel-cleanup01-proof.json) chứng minh EOF tunnel trước stop NiFi và container exit0; không hồi tố attempt đỏ thành PASS. Hai ACK dương đã được đối chiếu SQL/hash rồi drain hợp lệ một lần; marker còn trong run. Không phát lại S10.

Các biên backend/SQL đã qua riêng; còn thiếu producer/NiFi toàn tuyến cho 1/19/20/21/200/201 và JSON21 split20+1, một số discovery old/equalmtime/cache/permission/.part/restart. Case CSV21 được giữ để resume, business wire0 ở các boundary attempt bị chặn. [20-case ledger](../../../runtime/target/g3-final-20261230T113419156Z-ce78bc0b/final-producer-20-case-ledger.json) phân biệt từng kịch bản.

**5×200 vẫn NOT_RUN đúng hợp đồng:** chưa chứng minh timeline queue3 FlowFiles/128KiB, sink~1/s,1.000 terminal,55 receipt và60 initial HTTP trên full stack. Một bài pending retry qua restart không thay thế ma trận này; không đánh T009 PASS.

### 7. Receipt expiry và retention

30 SQL hiện hành gồm5 retention thật và24 G3A (23+1): giữ V1–V3, apply3/validatePASS/no-op0; không FRESH lại, repair/drop/truncate hoặc sửa migration. Raw publisher lease giữ đến commit; current ROOT/grant/alias được kiểm trước receipt. PREPARE/CHUNK hết hạn đúng committed_at bất biến +14×24h UTC; now<expiry còn hạn, now>=expiry trả409 DF_MISSING_CONTENT/sourceCode RECEIPT_EXPIRED không cached success/effect mới. Clock test cô lập, không đổi giờ hệ thống; không biến thành TTL của run/raw/MANIFEST_CHECK.

Retention chỉ canary mới đã đăng ký: dưới7ngày giữ; đúng/trên7ngày chỉ xóa khi không reference/lease/run cần replay; hai cleaner đồng thời không double-delete/audit. Bốn deletion hợp lệ thuộc canary, sáu canary còn giữ; không mất dòng dữ liệu ngoài phép. T010 technical đạt, dependency T009 chưa đạt.

### 8. Tài nguyên, NFR và số vòng chạy

[Telemetry tổng hợp](../../../runtime/target/g3-final-20261230T113419156Z-ce78bc0b/final-resource-statistics.json) có1.080 mẫu. Windows Available thấp nhất 3.114.762.240 byte (2.900848GiB), used cao nhất 81,513989%. CPU host sampled peak 100%; không là benchmark đạt chuẩn. Cgroup NiFi max current 2.147.483.648 byte, peak 2.147.520.512 byte; cap được pin2GiB, heap1GiB/CPU2, có max/reclaim events (max sampled counter6.375). Peak accounting không được dùng để suy OOM. MySQL cap1GiB/CPU1, peak 618.942.464 byte. Cgroup OOM/oom_kill, swap và automatic Docker restart quan sát đều0; Windows paging chưa được chứng minh bằng0.

Trong run có 27 NiFi actual starts/26 lần tiếp theo cùng container và 26 MySQL starts/25 lần tiếp theo, đếm unique StartedAt từ stop/monitor/Engine proof, không phải tạo instance mới. Hai stop NiFi lịch sử exit143 giữ nguyên; wrapper signal-forwarding đã sửa và lượt cuối exit0. S10 helper exit137 và các historical-exit-unknown marker vẫn giữ đúng trạng thái; container stopped chỉ chứng minh không còn chạy trong container.

Reserve5% chỉ cho owner/run này:842.464.666 byte; default20% giữ nguyên. Tổng chờ thực 902.632,2169ms; cách cộng làm tròn bảo thủ 902.634ms, vượt danh nghĩa15phút do kết thúc mẫu khoảng2,63giây, đã ghi nhận; không cấp lại cửa sổ.

Đo cuối 2026-12-30T20:27:58.1137882+00:00: Available 4.742.242.304 byte. Ngân sách sàn mở đồng thời NiFi2GiB+MySQL1GiB+Spring768MiB+helper768MiB+reserve là 5.674.302.874 byte; **thiếu tối thiểu 932.060.570 byte (0.868049GiB)**. Overhead đo thực có thể tăng yêu cầu; không trừ phần chưa đo hoặc hạ cap để chạy. Bản đo này không phải admission/start mới.

DF-NFR-009 không được miễn bởi screening5%. DF-TC-083 owner DF-G9-T002 theo P11:115; bài combined≥20phút đúng workload **NOT_RUN**, sampled peak ngắn vượt80%. Không báo NFR PASS hoặc tự chạy G9. Resource-related obligations của G3/T009 vẫn mở, không chuyển chúng sang G9 để đóng G3.

### 9. Lỗi công cụ đã tự xử lý và lịch sử giữ lại

- Bootstrap fixture/schema/account và lựa chọn observer được sửa ở bản riêng; các attempt SQL đỏ giữ nguyên, schema apply đúng một lần.
- NiFi verifier2a/2b và forwarding SIGTERM được truy nguồn installed2.13.0, sửa bootstrap riêng trước import; không thay key/secret để qua persistence.
- Metadata order, wrapper mapping, capture `undefined` và property descriptors được kiểm theo đúng release/path; không bỏ unknown fields hoặc nới secret equality.
- Relay packet trước EOF, trusted response sau detach socket, supervisor/PID+creation/actual Engine exit, idle socket và source ownership có regression; các exec lịch sử không quan sát được vẫn UNKNOWN. MySQL direct-stream exit141 bị loại, giữ relay đã chứng minh.
- Producer PowerShell replacement dùng callback; observer thêm UTF-8 và binary fingerprint; không sửa raw/DB cũ.
- Admission tool được sửa để cộng JVM đang chạy và monitor/helper; monitor độc lập đã chặn tải trước business khi thiếu RAM, không có exemption.
- Native provenance adapter phải đi qua wrapper đăng ký query handle trước DELETE; giữ FAIL cũ.
- Retry-restart tool quan sát thiếu transition/penalty: giữ attempt01 FAIL; resume đúng Original, endpoint state khôi phục từ một request thật đã ghi. Deadline35s có phép tính2×5s penalty+15s request không đổi+10s quan sát, không đổi processor timeout/retry/AC.
- Final helper regression lần01 trùng thư mục output bị fail-closed; dùng output02, giữ claim/thư mục và XML đỏ. 23/23 ca trên source cuối đã qua.

### 10. Bảo toàn, cleanup và điểm dừng

[Runtime ownership cuối](../../../runtime/target/g3-final-20261230T113419156Z-ce78bc0b/final-runtime-verification.json), [PID/listener cuối](../../../runtime/target/g3-final-20261230T113419156Z-ce78bc0b/final-process-and-listener-review.json):0 runtime PID đúng creation còn sống;0 listener mới;8080 thụ động rỗng như baseline; hai container stopped/exit0/OOMfalse/restart0. Giữ container, network internal, volumes, schema/history, private DPAPI, raw/repositories, tất cả fixture và ERROR Originals để review. Không dừng/xóa tài nguyên ngoài run. Metadata89 container cũ không drift; nội dung DB/volume cũ **NOT_INSPECTED**.

Sau DML cuối, DB riêng có1.914 dòng. Fingerprint binary-safe trước/sau API và revoke/alias:loss0,unauthorizedChanges0; mọi delta chỉ trong scope fixture đã ghi. NiFi-only sau đó không start MySQL hoặc ghi SQL. Các fingerprint Latin-1 cũ được giữ với giới hạn; không đổi expected hash lịch sử.

Chỉ ba Markdown G3 và ignored run hiện hành có nội dung mới; không source AI/ứng dụng/native/frontend/G4/G5/POM/migration/Compose/HTML, Git mutation, external business API, commit/push/merge/deploy. Public evidence sẽ được quét secret và manifest hash riêng; bằng chứng QA là final-documentation-and-secret-qa.json, manifest là final-evidence-manifest.json trong cùng run. Không có ZIP/upload.

```text
G3_STATUS = PARTIAL_RUNTIME_BLOCKED
T001_TO_T010 = 4_PASS / 5_PARTIAL / 1_BLOCKED
FIX02A_PERSISTENCE = SCOPED_NONSECRET_AB_PASS; 16_OPAQUE_VALUES_UNKNOWN
SNAPSHOT_C = PASS_SCOPED
FIX02B_PRODUCER_E2E = PARTIAL_S10_BUSINESS_PROOF_ONLY
GATE_0 / FULL_GATE_A / GATES_B_TO_E = PARTIAL / NOT_ACCEPTED / NOT_RUN
DF_NFR_009 / DF_TC_083 = NOT_VERIFIED / NOT_RUN
RAM_RESERVE_THIS_RUN = 5%
NEW_DF / NEW_NIFI / NEW_NATIVE = 1 / 1 / 0
OLD_RESOURCE_MUTATIONS / DATA_LOSS = 0 / 0_IN_OBSERVED_SCOPE
G4_G5_SOURCE_AND_EVIDENCE_DRIFT = 0_OF_1374_PROTECTED_PINS
AI_8080_ACTIONS / OBSERVED_CHANGES = 0 / 0_METADATA_SCOPE
CLEANUP = CURRENT_OWNED_STOPPED; HISTORICAL_HELPER_EXIT_UNKNOWNS_RETAINED
REMAINING_BLOCKERS = RAM; FULL_PRODUCER_FAULT_MATRIX; F04_08_09_14; FIVE_BY_200
G6_ACTIONS = 0
STOPPED_AT = G3
```
