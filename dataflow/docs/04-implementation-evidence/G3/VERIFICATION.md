# G3-FINAL — Verification

30/12/2026 (+07). **IN_PROGRESS; G3 và T001–T010 chưa nghiệm thu lại.** [Báo cáo](G3_FINAL_COMPLETION_REPORT.md), [checkpoint](../../../runtime/target/g3-final-20261230T113419156Z-ce78bc0b/checkpoint-pre-runtime-003.json).

| Tầng | Actual hiện hành | Evidence | Không chứng minh |
|---|---|---|---|
| Java offline | 199 PASS, 0 FAIL/ERROR/SKIP | [178](../../../runtime/target/g3-final-20261230T113419156Z-ce78bc0b/offline02-junit/summary.json), [21](../../../runtime/target/g3-final-20261230T113419156Z-ce78bc0b/offline03-junit/summary.json) | MySQL hoặc NiFi |
| Guard/comparator | 50 PASS | [XML02](../../../runtime/target/g3-final-20261230T113419156Z-ce78bc0b/policy-and-persistence02.xml) | Persistence runtime |
| Model lịch sử chạy mới | 65 PASS | [XML](../../../runtime/target/g3-final-20261230T113419156Z-ce78bc0b/historical-model-regression01.xml) | Không hồi tố strict FAIL cũ |
| TLS helper | 7 PASS, CA/SAN hai leg kiểm thật | [XML](../../../runtime/target/g3-final-20261230T113419156Z-ce78bc0b/tls-component01.xml), [scope](../../../runtime/target/g3-final-20261230T113419156Z-ce78bc0b/tls-component01-result.json) | SQL commit, consumer NiFi |
| Helper regression | 7 PASS trên bản sửa cuối | [XML04](../../../runtime/target/g3-final-20261230T113419156Z-ce78bc0b/helper-regression04.xml) | Chưa là monitor runtime NiFi |
| NiFi/MySQL/Spring G3-FINAL | NOT_RUN tại checkpoint chuẩn bị | [Allocation ledger](../../../runtime/target/g3-final-20261230T113419156Z-ce78bc0b/allocation-ledger.json) | Không task/gate PASS mới |

Giữ các XML đỏ: comparator01, helper01/02/03 và supervisor01/02. Các sửa lỗi không thay expected/actual lịch sử. Strict A/B vẫn 9 path FAIL; phép so metadata mới còn một wrapper difference và 16 giá trị UNKNOWN, không cấp quyền C từ review offline.

RAM5% chỉ áp manifest G3-FINAL, mặc định môi trường khác20%. Các lượt Java/keytool đã có screening3+1+fresh riêng; chưa có NFR≤80%/20phút hoặc tài nguyên toàn stack. Không sửa source/schema/Git/AI, không đọc credential/volume cũ. Cần tiếp tục runtime và parser ledger cuối trước kết luận.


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

## Checkpoint 007 — đối chiếu ngày 30/12/2026

- `business-phase-guard01.xml`: 16/16 model PASS; chặn sai owner/container/JAR/port, giả full persistence, ID ngoài core, ghi parameter/processor, import và drop queue. Không gọi NiFi thật trong các ca này.
- `authority-probe02-result.json`: Java authority đầu vào đạt phạm vi đã ghi; `pipeline-setup04-catalog-proof.json`: command thật provision 18 scope/108 công việc đầu vào.
- `pipeline-inputs-preservation-review.json`: 1.534 dòng trước bước chuẩn bị giữ nguyên; đúng 36 ROOT/JOURNAL mới thay đổi bởi catalog. Attempt strict đỏ giữ nguyên, được giải thích bằng delta có danh tính, không sửa hash/expected cũ.
- SQL G3 hiện hành vẫn 30 ca PASS; offline/model/component được chọn 386 ca. Catalog là chuẩn bị input, không cộng 18 scope thành 18 test.
- Backend HTTPS đang kiểm; chưa có bằng chứng producer NiFi → JAR → SQL. Các opaque value vẫn UNKNOWN; không giải mã, fingerprint bí mật hoặc ghi lại parameter để làm xanh.

Chi tiết và giới hạn: [báo cáo G3](G3_FINAL_COMPLETION_REPORT.md), [checkpoint 007](../../../runtime/target/g3-final-20261230T113419156Z-ce78bc0b/checkpoint-pre-runtime-007.json). Chưa nghiệm thu G3 hoặc full Gate A.

## Checkpoint 008 — bằng chứng S10 và giới hạn đọc SQL

- Backend thật: `backend-http02` đạt 6 ca TLS/current auth, không mutation. Lượt bean name trùng trước đó giữ đỏ; adapter đã đổi tên bean, không bật overriding.
- `s10-pipeline02-S10-proof.json`: assertion nghiệp vụ toàn tuyến đạt 20 occurrence, 12/4/4, 16 result, 4 receipt, 4 ingestion audit và 6 HTTP. Attempt tổng vẫn FAIL_RECORDED do thứ tự dừng tunnel.
- `tunnel-cleanup01-proof.json`: correction runtime PASS, helper EOF 0 trước container 0; không schedule nghiệp vụ hoặc mở MySQL/backend, giữ hai ACK S10.
- `unicode-observer01-binary-safe-native-proof.json`: dữ liệu native lưu thật đúng cả chín bản ghi; sửa client đọc UTF-8, không sửa DB. Bản Latin-1 cũ và lần review đỏ giữ nguyên. Chưa suy bảo toàn byte Unicode từ fingerprint projection cũ; baseline binary-safe bổ sung là bắt buộc trước mutation mới.
- `s10-current-source-independent-review.json`: đối chiếu sáu wire body/correlation/key với sáu input queue và SQL receipt; source thực thi được giữ trong before-fix copies đúng SHA.
- Offline/model/component vẫn 386 ca được chọn; SQL G3 vẫn 30 ca; không cộng assertion, fixture hoặc retry thành test mới. 94 ACK fixture mới chỉ STATIC, chưa runtime.
- Peak RAM S10 80,718675% trong lượt ngắn; bài chuẩn 20 phút chưa chạy, không NFR PASS. Hai owned container cuối cùng exit 0, OOM/restart bất thường 0; old resources không bị tác động trong phạm vi metadata đã đối chiếu.

Đọc [báo cáo](G3_FINAL_COMPLETION_REPORT.md) và [checkpoint 008](../../../runtime/target/g3-final-20261230T113419156Z-ce78bc0b/checkpoint-pre-runtime-008.json) để tiếp tục ma trận còn thiếu. G3 chưa nghiệm thu; dừng cuối cùng tại G3.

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


## Verification cuối G3-FINAL — 2026-12-30T20:31:51.467Z

Phần này thay trạng thái tiếp tục ở các checkpoint trước; không thay evidence lịch sử. Kết luận **PARTIAL_RUNTIME_BLOCKED**, dừng G3. Đọc [báo cáo kết luận](G3_FINAL_COMPLETION_REPORT.md), [checkpoint-final](../../../runtime/target/g3-final-20261230T113419156Z-ce78bc0b/checkpoint-final.json) và các file proof dưới đây.

| Hạng mục | Kết quả / bằng chứng chính | Giới hạn |
|---|---|---|
| Branch/HEAD/Git-only-read | [final-git-and-source-verification](../../../runtime/target/g3-final-20261230T113419156Z-ce78bc0b/final-git-and-source-verification.json) | Chỉ3doc G3 mới; inherited nguyên |
| Source/build đã thử |1.374 pins; JAR hash trong report và backend-ready | Không tính XML G5 thành test mới |
| JUnit hiện hành |[selection03](../../../runtime/target/g3-final-20261230T113419156Z-ce78bc0b/selected-junit-review03.json):199 Java +291 model;30 SQL riêng |0fail/error/skip trong lựa chọn; red archives giữ |
| AC từng backend owner |[final-task-ac-review](../../../runtime/target/g3-final-20261230T113419156Z-ce78bc0b/final-task-ac-review.json) |T001–004 PASS; không nâng full system roots |
| SQL migration/expiry/retention |sql-run02,sql-run03,retention-sql02 XML |FRESH1lần;V1–V3 nguyên;Clocktest |
| HTTPS auth/TLS |[backend-http02](../../../runtime/target/g3-final-20261230T113419156Z-ce78bc0b/backend-http02-result.json) |6ca thật;khôngNiFi |
| API/client/SQL |[api-matrix01](../../../runtime/target/g3-final-20261230T113419156Z-ce78bc0b/api-matrix01-result.json);[security-api02](../../../runtime/target/g3-final-20261230T113419156Z-ce78bc0b/security-api02-result.json) |11nhóm29request,khôngproducer |
| ACK/runtime |[ack-lab05](../../../runtime/target/g3-final-20261230T113419156Z-ce78bc0b/ack-lab05-result.json) |94HTTP+152component với synthetic endpoint |
| Pending retry/restart |[auxiliary-retry02](../../../runtime/target/g3-final-20261230T113419156Z-ce78bc0b/auxiliary-retry02-result.json) |CùngOriginal/sameinstance;khôngF04postSQL |
| Journal/artifact |[ledger](../../../runtime/target/g3-final-20261230T113419156Z-ce78bc0b/final-runtime-case-ledger.json) |16.090recordsđãhash;khôngcộngretry |
| S10 |[independentreview](../../../runtime/target/g3-final-20261230T113419156Z-ce78bc0b/s10-current-source-independent-review.json) |BusinessPASS;attemptcleanupđỏgiữ |
| 20producer scenarios |[percaseledger](../../../runtime/target/g3-final-20261230T113419156Z-ce78bc0b/final-producer-20-case-ledger.json) |1businessproof/19fullcasesmở |
| Oldresources/8080 |[runtimeverification](../../../runtime/target/g3-final-20261230T113419156Z-ce78bc0b/final-runtime-verification.json) |89metadata;oldDBNOT_INSPECTED |
| CleanupPID/listener |[processreview](../../../runtime/target/g3-final-20261230T113419156Z-ce78bc0b/final-process-and-listener-review.json) |ExactPID+creation;historicalexecUNKNOWNgiữ |
| RAM/CPU/cgroup |[statistics](../../../runtime/target/g3-final-20261230T113419156Z-ce78bc0b/final-resource-statistics.json);[freshscreen](../../../runtime/target/g3-final-20261230T113419156Z-ce78bc0b/final-resource-supplement.json) |Qualified20minNFRNOT_RUN;5%khôngmiễn80% |

### Các phép so sánh phải đọc đúng

1. A2/B2 strict0/semantic0/nonsecret equivalent;16opaque UNKNOWN;configuration write trướcB0;production import1. `nifi-c03-C-proof.json` chứng minh4service/18VALID/schedule0. Không lấy memory-only intermediate comparison có optional undefined làm wire diff. Raw historical snapshots và những comparison đó giữ nguyên.
2. Aux workload trước/sau restart có queue Original đang chờ và ERRORretained. Projection cấu hình/queue được so exact; không tuyên bố fullREST equality, không exemptsecret hoặc thay fullbackpressuretest. Các file concrete được định danh và hash trong ack-lab/journal.jsonl.
3. OldRetry01 strict9 và16UNKNOWN/FAIL vẫn giữ. Snapshot C, functionalconsumer và nguồn2.13.0 mới không hồi tố lịch sử.
4. Preservation SQL sau security-api02:1.894→1.914rows,20added/3changed trong registeredscope,loss0/unauthorized0. API01 trước đó1.838→1.882;failedsecurity01thêm12rows→1.894 giữ nguyên. Khôngresetfixture đểtestqua.
5. Selectedcurrent symlinkPASS;historicalSKIP nguyên. ModelsetupFAIL01 vàtất cảredJUnit/runnerlogs khôngxóa. Khôngcóglobaltestsum giữa các tầng.

### Các nghĩa vụ bắt buộc vẫn mở

- F04 discovery old/equalmtime/cache/permission, restartbeforefetch/HTTP và biên CSV/JSON21 chưa đủ realproducer/fullstack.
- C-F04-08/09 chưa mất ACK sau SQLcommit thật+restartNiFi. C-F04-14 API409 có, NiFi path chưa.
- T009 chưa có5×200+slow sink/backpressure timeline/1.000terminal/55receipt/60HTTP. T010 khôngđượcnângfulltask dù retentiontechnicalđạt.
- Full Gate A NOT_ACCEPTED; Gate0PARTIAL, B–ENOT_RUN. G4/G5giữkếtluận/ngoạilệgốc;khôngG6/G9.

### QA tài liệu và sealing

Ba tài liệu được append bằng UTF-8; pre-closeout-*.json giữ bytes/hash của toàn prefix để đối chiếu. closeout-doc-prefix-proof.json chứng minh lịch sử nguyên. final-documentation-and-secret-qa.json ghi UTF-8, links, reference/file existence, current pin, source/secret scan theo phạm vi. final-evidence-manifest.json niêm phong các artifact public được chọn, gồm red XML và helper scripts; private DPAPI/key/plaintext, cache và binaries bị loại rõ. Manifest không được hiểu là đã đọc nội dung database hoặc secret cũ. Không sửa defaultresourceguard, Gitconfig/index/ownership, hệ điều hành hoặc Docker context.
