# G1B · Cách ly runtime, prerequisite NiFi và producer synthetic

**Trạng thái hiện hành: G1B PASS trong phạm vi prerequisite probe.** Xem [InvokeHTTP Descriptor Fix Verification](#g1b-fix02-invokehttp-descriptor-fix-verification). Các mục phía trước là bằng chứng lịch sử theo thời điểm.

**G1B-FIX01 PARTIAL.** Đã tải và xác minh image Apache NiFi 2.13.0 cho Linux amd64. RAM khả dụng ở lần đo cuối là 0,97 GiB, thấp hơn mức 5–6 GiB trước khi chạy probe. DF-G1-T005 vẫn PARTIAL. Xem [kết quả FIX01](#cập-nhật-g1b-fix01--24122026).

## Kết quả lịch sử trước FIX01

**G1B PARTIAL.** DF-G1-T006 đạt kiểm thử producer synthetic. DF-G1-T005 có bằng chứng host, Compose và ACK stub. Phần NiFi runtime còn **BLOCKED** vì cache engine thiếu `apache/nifi:2.13.0` và Windows đang dùng 93% RAM. G1 vẫn **PARTIAL**.

## Phiên và phạm vi

| Thuộc tính | Giá trị |
|---|---|
| Thời điểm | 24/12/2026, +07:00 |
| Worktree | `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow` |
| Branch / HEAD | `feature/utb-dataflow` / `e5b2cc25ab62a050882fee15291412c9a5ab6f0f` |
| Phạm vi đã cấp quyền | DF-G1-T005 và DF-G1-T006, tài nguyên độc lập DataFlow, dữ liệu synthetic |
| Checkpoint vào | G1A PASS sau FIX01. Maven 3.9.15, Temurin 21.0.11, Spring Boot 4.1.2 và 9 test Surefire theo [bằng chứng G1A](../G1A/VERIFICATION.md). TCP bind của backend vẫn NOT_RUN. |
| Baseline | DF-DEC-001–012, ARCH-B2 + AUTH-D, 82 task, 164 giờ point estimate, target 100 giờ |

## DF-G1-T005 · Kết quả prerequisite

| Hạng mục | Trạng thái | Kết quả |
|---|---|---|
| Inventories host | RUNTIME_VERIFIED | 12 logical CPU, RAM tổng 16.849.293.312 byte, RAM còn 1.111.797.760 byte, D: trống 182.600.851.456 byte, NTFS. 0 listener trên cả 12 cổng thiết kế và fallback. |
| Inventories Docker | RUNTIME_VERIFIED | CLI và Linux engine 29.5.3, Compose v5.1.4. Engine báo 12 CPU và 8.162.787.328 byte RAM. Lọc project/prefix DataFlow không thấy tài nguyên khớp. |
| Cache image | RUNTIME_VERIFIED | Có `mysql:8.4`, ID rút gọn `c831a0f11348`. Danh sách `apache/nifi:*` rỗng. |
| Compose | STATIC_VERIFIED | Mô hình profile opt-in, loopback port mapping cho hai bộ cổng, 3 network internal, 7 named volume, 5 bind mount thuộc DataFlow. Inbox chỉ đọc ở NiFi. Hai DB có tên schema, volume, network và credential file khác nhau. Tất cả service đặt `pull_policy: never`. |
| Host inbox và repository | RUNTIME_VERIFIED | 10 đường dẫn qua kiểm tra reparse point và đọc lại byte thử ghi. NiFi container UID, mount và hiệu lực ACL còn NOT_RUN. |
| NiFi/JRE/NAR đã cài | BLOCKED | NiFi `2.13.0` là tag ứng viên theo S09/P05. Release Dockerfile chọn Java 21. Tag/digest thực tế, JRE build, bundle và catalog cài đặt chưa thể xác minh. Dung lượng, retention/quota và write access của repository khi chạy NiFi chưa đo. |
| ACK server | SYNTHETIC_VERIFIED | Socket 127.0.0.1:58435 qua 7 ca HTTP. Chốt socket đóng và 0 listener. Probe chỉ dùng marker synthetic, chạy từ client Node cục bộ. |
| Container, DB và JAR G1A | NOT_RUN | Runtime container cần NiFi image và headroom. JAR G1A chưa chạy socket, schema và cross-schema grants chưa được kiểm. |

Nguồn kỹ thuật đối chiếu release, đường dẫn mặc định của repository và Java image. [NiFi 2.13.0](https://github.com/apache/nifi/releases/tag/rel%2Fnifi-2.13.0), [Dockerfile của release](https://raw.githubusercontent.com/apache/nifi/rel/nifi-2.13.0/nifi-docker/dockerhub/Dockerfile), [NiFi System Administrator’s Guide](https://nifi.apache.org/nifi-docs/administration-guide.html).

### Catalog tham chiếu S09/P05

| Nhóm | Thành phần | Loại bằng chứng |
|---|---|---|
| Discovery và truyền tải | ListFile, FetchFile, InvokeHTTP | Catalog công khai, NAR chuẩn. Catalog trên engine NOT_RUN. |
| Record | ConvertRecord, UpdateRecord, SplitRecord, JsonTreeReader, JsonRecordSetWriter | Processor chuẩn và dịch vụ Record. Schema lexical, giữ thứ tự/ordinal và array writer cần kiểm trên installed version. |
| Metadata và routing | UpdateAttribute, EvaluateJsonPath, RouteOnAttribute, RetryFlowFile | Kiểu attribute/EL/route/retry có trong tài liệu component. Kiểm attempt state, schema và các nhánh lỗi trên NiFi còn NOT_RUN. |
| TLS và state | StandardSSLContextService, tùy chọn distributed map cache | Đối chiếu lớp dịch vụ công khai. Catalog, private TLS trust và persistent state còn NOT_RUN. |

Registry giữ 18 processor instances, 10 loại và 2 process groups. [Catalog ListFile](https://nifi.apache.org/components/org.apache.nifi.processors.standard.ListFile/), [InvokeHTTP](https://nifi.apache.org/components/org.apache.nifi.processors.standard.InvokeHTTP/), [JsonTreeReader](https://nifi.apache.org/components/org.apache.nifi.json.JsonTreeReader/), [JsonRecordSetWriter](https://nifi.apache.org/components/org.apache.nifi.json.JsonRecordSetWriter/), [StandardSSLContextService](https://nifi.apache.org/components/org.apache.nifi.ssl.StandardSSLContextService/).

### F01–F04

| Finding | Bằng chứng đã có | Bằng chứng Gate A còn thiếu |
|---|---|---|
| F01 | Tài liệu InvokeHTTP mô tả cắt response body attribute theo byte. Stub gửi 4.096 byte và 4.097 byte với 4.096 byte đầu là JSON hợp lệ, cùng ca UTF-8, media sai và gzip. | Capture 4.097 byte, acceptance ≤4.096, ASCII/charset/media/encoding guard, header prefix, quan hệ Original và retry trên NiFi thực. |
| F02 | Đối chiếu khả năng set/xóa metadata, JSON path, route trên attribute và bounded retry với P01. | Immutable binding, receipt-first, lock/replay, quyền hiện hành và effect SQL của API-009/010 thật. |
| F03 | Đường HTTP synthetic có status/header/body đo được. P01 tách transport outcome, coverage và durable DB state. | Chuỗi attempt/route, projection trên durable read và bằng chứng transaction thực tế. |
| F04 | Producer có mtime tăng nghiêm ngặt khi publish nội dung mới trong cùng thư mục. Equal/late mtime có fixture riêng. | Tracking Entities cần NAR cache, private endpoint, quota, state persistence và restart/window test. Tracking Timestamps còn cần chứng minh timestamp precision và mtime nhìn từ mount. No Tracking thuộc diagnostic. |

[Apache InvokeHTTP](https://nifi.apache.org/components/org.apache.nifi.processors.standard.InvokeHTTP/), [Apache ListFile](https://nifi.apache.org/components/org.apache.nifi.processors.standard.ListFile/), [P01](../../03-implementation-plan/01_G04B_FINAL_CORRECTIONS.md).

## DF-G1-T006 · Producer và fixture

**PASS trong phạm vi producer.** Ghi UTF-8 binary vào `.part` trong cùng thư mục, flush, đóng tệp, đặt mtime rồi đổi tên bằng `File.Move` không ghi đè. FileSystemWatcher trên NTFS quan sát sự kiện rename. Publish cùng bytes trả generation cũ. Dữ liệu thay đổi dùng generation mới. Thử ép generation đã publish với bytes khác trả `FILE_VERSION_CONFLICT`. Junction, đường dẫn qua `..` và directory ngoài inbox bị từ chối. Producer chạy trên inbox có quyền quản lý giới hạn cho DataFlow/operator theo S09.

File S10 đối chiếu khớp bytes sau chuẩn hóa LF của code block. Journal A có 11 records, Task B có 9 records. **12 valid, 4 duplicate, 4 invalid** là kỳ vọng cho lần ingest đầu trong namespace mới theo S10/S14. Các biến thể lỗi ở dưới `dataflow/demo/target/` tách khỏi inbox demo. CSV logical ordinal và JSON native fields/pointer được giữ bằng cách publish nguyên bytes.

27 phép kiểm chạy thành công, gồm 0/20/21/200/201 records, 2 MiB và 2 MiB + 1 byte, UTF-8, mtime, atomic publication, filename và đường dẫn. [Manifest fixture](../../../demo/fixtures/manifest.json), [producer CLI](../../../demo/Publish-Demo.ps1), [kết quả chi tiết](VERIFICATION.md).

## Artifacts và tài nguyên phiên

| Nhóm | Thay đổi |
|---|---|
| Runtime | `runtime/compose.dataflow.yaml`, `runtime/.gitignore`, `runtime/ack-probe.mjs`, `runtime/test-ack-probe.mjs` mới. Bổ sung phần G1B vào `runtime/isolation-plan.md`. |
| Producer | `demo/SourceProducer.psm1`, `demo/Publish-Demo.ps1`, `demo/Test-SourceProducer.ps1` và 3 file trong `demo/fixtures/` mới. |
| Evidence | Báo cáo này và `VERIFICATION.md` mới. |
| Output ignored được giữ | Hai tệp ready S10, lock file riêng mỗi nguồn, test output và fixture evidence dưới `demo/target/`. |
| Runtime đã dừng | ACK probe chạy trong tiến trình Node test, socket đã đóng. Canary host đã dọn từng tệp. |
| Docker và DB | Container/network/volume/schema tạo trong phiên = 0. Pull/rebuild/restart = 0. |

Đối chiếu hash các file kế thừa và Git status chỉ đọc được ghi trong [bằng chứng an toàn](VERIFICATION.md#đối-chiếu-an-toàn). Thao tác source/Git trong AI worktree = 0. Business API, credential thật, migration, native writer và Git mutation = 0.

## Gate và công sức

| Mục | Kết luận |
|---|---|
| DF-G1-T005 | PARTIAL, NiFi runtime BLOCKED |
| DF-G1-T006 | PASS, SYNTHETIC_VERIFIED |
| G1B / G1 | PARTIAL / PARTIAL |
| Gate 0 | PARTIAL, còn runtime ownership/mount/schema proof |
| Gate A | Prerequisite PARTIAL. Nghiệm thu Gate A đầy đủ NOT_RUN |
| Gate B–E / G2 / G3 / P1 | NOT_RUN / NOT_STARTED |
| Effort | Actual UNKNOWN. Registry ghi T005 2 giờ và T006 2 giờ. Khối lượng còn lại tại T005 chưa có estimate cập nhật, giữ nguyên point estimate 164 giờ. |

Để chốt T005 cần headroom phù hợp P03, image 2.13.0 trong cache hoặc quyền tải chính thức, credential probe cục bộ và bằng chứng runtime về digest, JRE, NAR/catalog, loopback HTTPS, mounts và khả năng kết nối NiFi tới ACK stub trong namespace DataFlow. Gate A đầy đủ còn cần API-009/010 thật, MySQL, service authentication và pipeline thuộc G2/G3.

## Cập nhật G1B-FIX01 · 24/12/2026

| Hạng mục | Trạng thái | Bằng chứng |
|---|---|---|
| Preflight | PASS | Đúng worktree, branch và HEAD. 12 logical CPU, 12 cổng chính/fallback có 0 listener. Kiểm lại mount path và 2 tệp nguồn `.ready`. |
| Image NiFi | VERIFIED | `docker.io/apache/nifi:2.13.0`, Linux amd64, 11 layer, Docker báo 1.123.223.497 byte. Pull exit 0 và đối chiếu descriptor OCI thành công. |
| JRE và user trên image | METADATA_VERIFIED | `JAVA_HOME=/usr/lib/jvm/jdk-21.0.13.1-bellsoft-x86_64`, user cấu hình `nifi`. Lệnh `java -version` và UID/GID trong container **NOT_RUN**. |
| RAM | BLOCKED cho probe | Tổng 15,69 GiB. Khả dụng 1,45 GiB trước tải, 0,46 GiB trong lúc tải, 0,98 GiB ngay sau tải và 0,97 GiB ở lần đo cuối. Windows báo 93% ở lần đo cuối. |
| Docker storage | VERIFIED | Docker Desktop data filesystem còn khoảng 902,75 GiB ảo, ổ C: giữ VHDX còn khoảng 26 GiB vật lý. Ổ D: dùng cho repository DataFlow còn khoảng 170 GiB. |
| Runtime NiFi | NOT_RUN | Version thực thi, NAR đã nạp, processor/controller service catalog, HTTPS/TLS, port, mount/UID/permission, repository config, logs, memory và ACK 4.096/4.097 từ NiFi đều chờ phép chạy. |

Image ID trên engine và manifest digest của platform đều là `sha256:2a5dfd6edfe780ac2cfce75db5532edc988f0e566f17fa9e426c37a79284003c`. Repo digest là `apache/nifi@sha256:bc4f695c6ae29c51b68062a16463fb4f6c93ccac8609e774d5097af0be034672`. Repo digest trỏ đến OCI index, trong đó descriptor Linux amd64 khớp image cục bộ. [Tag do Apache công bố trên Docker Hub](https://hub.docker.com/r/apache/nifi/tags?name=2.13.0).

P03 và NFR-009 đặt target dùng tối đa 80% RAM máy. Với 15,69 GiB RAM, cần giữ lại ít nhất 3,14 GiB sau khi chạy. Compose dự kiến heap 1 GiB và giới hạn container 2 GiB, nên cần khoảng **5,14 GiB khả dụng trước probe** để dự trù hết giới hạn container, chưa tính phần dư cho host/Docker. So với mức 0,97 GiB ở lần đo cuối, cần giải phóng khoảng **4,16 GiB** để đạt mức đó, hoặc **khoảng 4–5 GiB** để đạt dải mục tiêu 5–6 GiB. RAM allocation của engine 7,60 GiB là chỉ số riêng.

Image đã tải được giữ trong cache cho lần kiểm tiếp theo. Container, network, volume và schema tạo trong FIX01 đều bằng 0. Cấu hình Compose vẫn dùng `pull_policy: never`. Chỉ hai hồ sơ G1B được cập nhật. Bằng chứng 27 phép kiểm T006 và 7 ca ACK synthetic cục bộ được kế thừa. Xem [lệnh, số liệu và đối chiếu FIX01](VERIFICATION.md#g1b-fix01--24122026).

**DF-G1-T005, G1B, G1 và Gate 0 vẫn PARTIAL. DF-G1-T006 PASS theo phạm vi synthetic. Gate A đầy đủ và Gate B–E NOT_RUN.** G2/G3 và P1 tiếp tục ở checkpoint trước đó. Baseline 82 task, 100 cạnh, 164 giờ point estimate và target 100 giờ đã được đối chiếu. Actual effort **UNKNOWN**.

## Cập nhật G1B-FIX02 · 24/12/2026

**DF-G1-T005 PARTIAL. Runtime NiFi BLOCKED tại Docker Engine.** Ngày 24/12/2026, từ 22:23 đến 22:28 (+07:00), Windows báo dùng 56% RAM với 6,76–6,81 GiB khả dụng. Số đo đạt ngưỡng sàng lọc khoảng 6 GiB trước probe. Docker CLI và Compose chạy được, nhưng kết nối endpoint Linux đã dùng ở G2B trả exit 1 do thiếu named pipe `dockerDesktopLinuxEngine`. Cả hai lần kiểm tra TCP đều ghi nhận 0 listener trên 8080, 18443 và 18444. Metadata của dịch vụ tại 8080 chưa xác minh được.

| Hạng mục | Kết quả FIX02 |
|---|---|
| Workspace và hồ sơ kế thừa | Đúng worktree, branch và HEAD. 125 SHA-256 kế thừa từ G2B khớp lúc bắt đầu. Hai fixture chuẩn khớp SHA-256. |
| Compose | Kiểm tĩnh thành công. Profile chỉ chọn `nifi-probe`, dùng image `apache/nifi:2.13.0`, `pull_policy: never`, loopback `127.0.0.1:18443`, heap 1 GiB, giới hạn 2 GiB/2 CPU và network nội bộ. |
| Image hiện có và Docker storage | Image/digests đã xác minh ở FIX01. Cache, dung lượng filesystem dữ liệu Docker và ownership thực tế của namespace cần kiểm lại khi endpoint hoạt động. |
| Runtime NiFi | **NOT_RUN**. JRE/UID/GID, catalog/NAR, HTTPS/trust, bind thực, permissions, repository và số đo runtime chưa có bằng chứng mới. |
| Synthetic ACK và F01 | Bảy ca ACK cục bộ kế thừa. InvokeHTTP thật, routing, correlation và capture 4.096/4.097 byte **NOT_RUN**. |
| F02–F04 | Giữ thiết kế G0.4C. Installed descriptors và ListFile/cache prerequisites **NOT_RUN**. |
| Bảo toàn | Không tạo/start/stop container, network hay volume. Không gọi HTTP vào 8080. Chỉ cập nhật hai hồ sơ G1B. |

**Checkpoint.** T006 giữ **PASS** với 27 phép kiểm producer synthetic. G1B, G1 và Gate 0 giữ **PARTIAL**. Gate A prerequisite **PARTIAL**, đợt xác minh runtime trong FIX02 **BLOCKED**. Gate A đầy đủ và Gate B–E **NOT_RUN**. G2A **PASS**, G2B **PARTIAL**, G2C **NOT_STARTED**. Actual effort **UNKNOWN**.

Điều kiện tiếp tục T005 là endpoint Linux hoạt động và headroom vẫn đạt sau khi engine lên. Khi đó cần kiểm cache đúng digest, listener/metadata tối thiểu của 8080, disk dữ liệu Docker và ownership namespace trước khi chạy riêng NiFi. [Số liệu và lệnh FIX02](VERIFICATION.md#g1b-fix02--24122026).


## G1B-FIX02 Resume

**DF-G1-T005 PARTIAL. Runtime BLOCKED.** Lần kiểm tra lại ngày 24/12/2026 (22:40–22:41 +07:00) quan sát Docker Desktop và WSL đang chạy. Cả endpoint `dockerDesktopLinuxEngine` và `docker_engine` đều trả exit 1 vì thiếu named pipe. RAM khả dụng giảm từ 6,02 xuống 5,63 GiB, dưới mức sàng lọc khoảng 6 GiB ở lần đo cuối. Compose xác nhận profile `nifi-probe` vẫn có heap 1 GiB, giới hạn 2 GiB/2 CPU và cổng loopback `127.0.0.1:18443`.

Image đã xác minh ở FIX01. Cache hiện tại, dung lượng Docker data filesystem và ownership namespace chưa kiểm lại được qua Engine. NiFi, HTTPS, catalog/mount và InvokeHTTP ACK 4.096/4.097 byte tiếp tục **NOT_RUN**. Cổng 8080 có 0 listener tại các mẫu. Metadata container chưa xác minh được. Không tạo, chạy hoặc dừng runtime trong lần tiếp tục này.

T006 giữ **PASS** với 27 phép kiểm producer. G1B, G1, Gate 0 và Gate A prerequisite giữ **PARTIAL**. Gate A đầy đủ và Gate B–E **NOT_RUN**. G2A **PASS**, G2B **PARTIAL**, G2C **NOT_STARTED**. Xem [lệnh, số đo và bằng chứng bảo toàn](VERIFICATION.md#g1b-fix02-resume).


## G1B-FIX02 Preflight 2249

**Docker Linux Engine đã phục hồi. DF-G1-T005 vẫn PARTIAL vì thiếu RAM.** Lúc 22:49 ngày 24/12/2026 (+07:00), Docker Server 29.5.3 trả lời trên cả hai endpoint. Image NiFi 2.13.0 Linux amd64 có sẵn và khớp local ID/repo digest tại FIX01. Namespace đích chưa có container, network hoặc volume khớp bộ lọc. Không quan sát listener TCP tại 8080, 18443 hoặc 18444 ở mẫu kiểm tra.

RAM host còn 3,80–3,83 GiB (Windows MemoryLoad 75%). Mẫu cuối thấp hơn khoảng 1,31 GiB so với mức cơ sở 5,14 GiB và 2,17 GiB so với mức sàng lọc khoảng 6 GiB. NiFi chưa khởi động. Gate A prerequisite vẫn **PARTIAL**, runtime **NOT_RUN**. [Bằng chứng kiểm lại](VERIFICATION.md#g1b-fix02-preflight-2249).

Kiểm lại lúc 22:58 (+07:00) thấy Engine và image cache vẫn khả dụng. RAM host tăng lên 5,55–5,58 GiB (64%), còn thiếu khoảng 0,42 GiB so với mức sàng lọc 6 GiB ở mẫu cuối. NiFi chưa khởi động. [Số đo và lệnh kiểm](VERIFICATION.md#g1b-fix02-preflight-2249).

## G1B-FIX02 Runtime 2309

**Đã khởi động và dừng NiFi probe. DF-G1-T005 vẫn PARTIAL.** Docker chạy đúng image NiFi 2.13.0 Linux amd64 với giới hạn 2 GiB RAM và 2 CPU. Mẫu RAM trước khi start là 6,26 GiB. Log của container có mốc `Started Server`. Docker không ghi nhận port publish thực tế tại `127.0.0.1:18443` trong network nội bộ đã xác minh. Client Windows nhận `ECONNREFUSED`. Probe đã dừng lúc 23:11:33 (+07:00), exit 0, không OOM, restart count 0.

Lượt tiếp theo chuẩn bị chuyển tiếp TLS qua loopback, giữ network nội bộ. Lượt đó dừng ở preflight vì RAM chưa đạt dự trù. HTTPS trust end-to-end, catalog/JRE/NAR, quyền mount trong container và ACK InvokeHTTP **NOT_RUN**. Lưu container đã dừng, image, network và volume riêng để đối chiếu. T006 **PASS**, Gate A prerequisite **PARTIAL**, Gate A đầy đủ và Gate B–E **NOT_RUN**. [Bằng chứng runtime](VERIFICATION.md#g1b-fix02-runtime-2309).

## G1B-FIX02 Resume TLS Relay — 2026-12-24 23:22:30 (+07:00)

**G1B-FIX02 RESUME BLOCKED tại preflight RAM.** Docker Linux 29.5.3, image NiFi 2.13.0 Linux amd64 và quyền sở hữu probe đã được xác minh. Ba mẫu RAM Windows sau khi Engine ổn định là **5,979 / 5,988 / 5,990 GiB**. Mẫu thấp nhất thiếu 22.573.056 byte, tương đương khoảng **21,5 MiB**, so với ngưỡng bắt buộc 6,00 GiB.

Container NiFi kế thừa vẫn dừng với exit 0, không OOM và restart count 0. Không quan sát listener TCP tại 8080, 18443 hoặc 18444, hay container Docker publish 8080 ở hai đầu phiên. Native publish vẫn chưa được giải quyết theo bằng chứng Runtime 2309. Lượt này chưa chạy relay, HTTPS/TLS, JRE/NAR/catalog, quyền mount hiệu lực hoặc InvokeHTTP ACK. Không đổi topology hay giới hạn đã duyệt. [Số đo và bằng chứng](VERIFICATION.md#g1b-fix02-resume-tls-relay--2026-12-24-232230-0700).

T005, G1B, G1, Gate 0 và Gate A prerequisite giữ **PARTIAL**. T006 **PASS**. Gate A đầy đủ và Gate B–E **NOT_RUN**. G2A **PASS**, G2B **PARTIAL**, G2C và G3 **NOT_STARTED**. Actual effort **UNKNOWN**.

## G1B-FIX02 Driver and TLS

24/12/2026 (+07:00). **TLS_RELAY_VERIFIED.** Probe Windows dùng relay byte TCP `127.0.0.1:18443` qua đúng container DataFlow. TLS xác minh fingerprint/SAN, login HTTP 201, REST trả NiFi **2.13.0**. Java **21.0.13.1+5-LTS**, UID/GID **1000/1000**, inventory **120 tệp NAR**. Inbox đọc được hai fixture chuẩn và trả EROFS khi thử ghi. Bốn repository canary đọc/ghi thành công. Native Docker publish vẫn **NATIVE_PUBLISH_BLOCKED**.

Lượt runtime dừng trước ACK khi cgroup chỉ còn khoảng 11 MiB theo phép tính không tách file cache. Giới hạn 2 GiB và guard Windows 6,00 GiB giữ nguyên. Driver đã bổ sung đo `inactive_file`, OOM/swap và đưa catalog lên trước khi khởi động stub. ACK fixture 4.096/4.097 byte và ca âm đã qua phép kiểm logic cục bộ. Catalog/descriptor REST và InvokeHTTP thực tế vẫn **NOT_RUN**. Container đã dừng, exit 0, không OOM, restart count 0. **T005/G1B PARTIAL.** [Chi tiết kiểm chứng](VERIFICATION.md#g1b-fix02-driver-and-tls).

## G1B-FIX02 Catalog and ACK Queue

24/12/2026 (+07:00). **Catalog và private ACK endpoint đã xác minh. T005/G1B vẫn PARTIAL.** NiFi 2.13.0 qua TLS relay trả catalog 294 processor và 128 controller service, gồm 10 processor và 4 controller service yêu cầu. ListFile trả các lựa chọn `timestamps`, `entities`, `none`. Stub lắng nghe nội bộ tại `127.0.0.1:18743`.

Hai lệnh `RUN_ONCE` trả HTTP 200 nhưng chưa quan sát được Original FlowFile trong hàng đợi trước timeout. Đã sửa driver flow để chờ đầu vào trước InvokeHTTP và truy vết cùng UUID qua hàng đợi. Bảy ca mô phỏng qua, chưa có kết quả ACK runtime 4.096/4.097. Probe đã dừng exit 0, không OOM hay restart. RAM cuối chưa đạt 6,00 GiB để xác minh bản sửa trên NiFi. [Bằng chứng và lệnh kiểm](VERIFICATION.md#g1b-fix02-catalog-and-ack-queue).

## G1B-FIX02 ACK Preflight 2354

24/12/2026 (+07:00). **Lượt kiểm InvokeHTTP bị chặn tại preflight RAM.** Docker Linux Engine 29.5.3, digest NiFi 2.13.0 Linux amd64 và container DataFlow đã được xác minh. Ba mẫu Windows cách nhau 10 giây nằm trong khoảng **4,388–4,447 GiB**. Mẫu thấp nhất thiếu khoảng **1,612 GiB** so với ngưỡng bắt buộc 6,00 GiB. Container giữ trạng thái dừng, exit 0, không OOM. Không mở relay, stub hoặc gửi request. Bằng chứng TLS, catalog, mount, stub và các mô phỏng ở lượt trước giữ nguyên phạm vi. [Số đo và lệnh kiểm](VERIFICATION.md#g1b-fix02-ack-preflight-2354).

**DF-G1-T005/G1B PARTIAL.** ACK đúng 4.096 byte, ACK 4.097 byte có prefix JSON hợp lệ, các ca âm và chẩn đoán queue trên driver đã sửa vẫn **NOT_RUN**. T006 **PASS**. Gate A đầy đủ và Gate B–E **NOT_RUN**.

## G1B-FIX02 Low Memory Resume

### 5.50 GiB Screening · Real InvokeHTTP ACK Verification · 25/12/2026

**T005/G1B/G1 PARTIAL.** Chủ dự án duyệt screening 5,50 GiB riêng cho probe. Lượt 17:21 có ba mẫu RAM thấp nhất 6,289 GiB, đạt ngưỡng. NiFi chạy, TLS relay/REST và ACK stub sẵn sàng. Driver xác nhận FlowFile 28 byte ở input queue, giữ UUID và hash. InvokeHTTP bị `INVALID` do giá trị `false` của `Response Redirects Enabled` khác bộ giá trị installed `True, False`. Stub chưa nhận request. Đây là lỗi cấu hình diagnostic trong lượt này.

Đã sửa thành `False` và chuẩn hóa giá trị theo descriptor. Lượt kiểm lại chờ RAM tối đa ba phút theo chỉ thị, nhưng chưa có ba mẫu liên tiếp đạt 5,50 GiB. Mẫu thấp nhất trong cửa sổ ba mẫu cuối thiếu 411,9 MiB. Vì vậy bản sửa InvokeHTTP còn **NEEDS_RUNTIME_VERIFICATION**, ACK 4.096/4.097 và ca âm cho cả hai mode **NOT_RUN** trên NiFi. Đã chuẩn bị và kiểm logic cục bộ 30 fixture, cùng diagnostic guard RouteOnAttribute theo schema/identity.

Container dừng exit 0, OOM=false, restart 0. Năm container AI và ba volume bảo vệ khớp metadata đầu/cuối. T006 và G2A giữ PASS, Gate 0/Gate A prerequisite PARTIAL, Gate A đầy đủ và Gate B–E NOT_RUN, G2B PARTIAL, G2C/G3 NOT_STARTED. [Bằng chứng Low Memory](VERIFICATION.md#g1b-fix02-low-memory-resume).

## G1B-FIX02 InvokeHTTP Descriptor Fix Verification

25/12/2026, 17:37–17:41 (+07:00). **DF-G1-T005, G1B-FIX02 và G1B PASS trong phạm vi prerequisite probe.** Runner exit 0. Bản sửa InvokeHTTP đã được kiểm chứng trên NiFi 2.13.0 thật, dùng lại container/image/TLS relay đã đạt.

Installed descriptor ánh xạ boolean false thành canonical `False` cho Response Redirects Enabled. Đọc lại effective properties, allowable values, validation, state, service references và relationship coverage trước input ở cả 30 ca. Có 120 processor validation snapshots, tất cả STOPPED/VALID trước khi seed. Không gặp INVALID mới và không cần restart hay retry sửa cấu hình trong phiên.

| Nhóm | Kết quả runtime |
|---|---|
| MANIFEST_CHECK | 15/15 PASS |
| CHUNK | 15/15 PASS |
| Valid ACK đúng 4.096 byte | 2/2 capture đầy đủ, guard ACCEPT |
| ACK 4.097; prefix + whitespace; prefix + invalid suffix | 6/6 guard REJECT, giữ sentinel/dữ liệu dư |
| Tổng | **30 đã chạy, 30 PASS, 0 FAIL, 0 BLOCKED, 0 NOT_RUN** trong tập fixture |
| Request / Original | 30 request riêng theo correlation; 30 Original giữ UUID/content hash |

Tám ACK được chấp nhận và 22 ACK bị từ chối đúng kỳ vọng. HTTP 200 không được dùng riêng để chốt PASS. Mỗi ca đối chiếu actual stub request, capture, status/header, terminal queue và hash. Capture setting 4.097, acceptance tối đa 4.096 và strict schema/identity ASCII vẫn giữ nguyên. UTF-8 bị cắt có thể tạo replacement character khiến attribute encode lại dài 4.099 byte; ca này bị từ chối. Byte binary gzip encode lại thành text cũng không phải raw byte count. [Bảng 30 ca và giới hạn decode](VERIFICATION.md#g1b-fix02-invokehttp-descriptor-fix-verification).

| Tài nguyên | Số đo |
|---|---|
| Screening / dynamic budget | 5,50 / 5,4509 GiB; effective threshold 5.905.580.032 byte |
| Ba mẫu trước chạy | Thấp nhất 6,158 GiB, cách nhau 10 giây |
| Ngay trước start / thấp nhất trong các mẫu / ngay sau stop | 6,143 / 3,582 / 3,608 GiB; mẫu thấp nhất bổ sung lúc cleanup nằm trong safety JSON |
| Sau stop lúc 17:41:45 | 5,002 GiB |
| Cgroup peak / OOM / swap / restart | 2 GiB gồm cache / 0 / 0 / 0 |
| Windows CPU cao nhất trong mẫu | 25,83% |

Không bị RAM guard chặn trong lượt này. Cgroup đã chạm cap và thu hồi bộ nhớ, chưa chứng minh đủ RAM khi chạy thêm backend/MySQL hoặc benchmark dài. Heap 1 GiB, container 2 GiB/2 CPU và reserve Windows 20% giữ nguyên. Lần start mới vẫn cần sàng lọc lại.

Processor/stub/relay/NiFi đã dừng; container exit 0, không OOM. Cổng 8080/18443/18444/18743 không còn listener. Dọn đúng hai credential synthetic tạm, giữ image, container, network và năm volume probe. Năm container AI giữ nguyên metadata trước/sau, ba named volume AI giữ metadata đối chiếu. Không truy cập dữ liệu/source AI hay gọi HTTP 8080.

Chỉ sửa hai hồ sơ G1B và hai driver files `run.mjs`, `flow.mjs` trong vùng probe ignored. Hai module fixture/stub giữ hash. Inventory 143 tệp chỉ khác hai hồ sơ G1B, source ứng dụng/Compose/spec/plans/producer và fixture nguồn được bảo toàn. JSON runtime riêng `evidence-resume-2026-12-25T10-37-51-283Z-6566f48b.json`, source baseline và safety proof nằm dưới `dataflow/runtime/target/g1b-fix02-run/`.

**Nghiệm thu.** T005 và T006 cùng PASS nên G1B PASS, đủ cơ sở **đề xuất PASS G1 foundation theo phạm vi G1A+G1B**. Gate A prerequisite PASS cho standalone NiFi probe. Gate 0 vẫn PARTIAL do database ownership/schema/grants runtime, Gate A đầy đủ và Gate B–E NOT_RUN. G2A PASS, G2B PARTIAL, G2C/G3 NOT_STARTED. Actual effort UNKNOWN.

C-F01-10/11 sau backend commit/replay, full DF-TC-069/070, receipt/transaction/concurrency/restart/back pressure/listing persistence và benchmark vẫn NOT_RUN theo dependency. Diagnostic POST không gửi payload nghiệp vụ; không triển khai G3. Native Docker publish chưa được sửa, transport đã kiểm chứng là TLS relay riêng. Dừng sau cập nhật evidence, không tự chuyển phase.


