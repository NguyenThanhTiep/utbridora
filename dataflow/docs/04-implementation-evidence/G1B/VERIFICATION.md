# Bằng chứng kiểm chứng G1B

Xem [kết quả hiện hành — InvokeHTTP Descriptor Fix Verification](#g1b-fix02-invokehttp-descriptor-fix-verification), [Low Memory Resume](#g1b-fix02-low-memory-resume) và [lịch sử FIX01](#g1b-fix01--24122026).

## Kiểm chứng G1B trước FIX01

Thực hiện ngày 24/12/2026 (+07:00) trong `utbridora-dataflow` tại `feature/utb-dataflow`, HEAD `e5b2cc25ab62a050882fee15291412c9a5ab6f0f`. [Báo cáo G1B](G1B_RUNTIME_AND_PRODUCER_REPORT.md) và [kiểm kê cổng, quyền sở hữu](../../../runtime/isolation-plan.md).

## Lệnh, kỳ vọng và kết quả

| Phép kiểm | Lệnh hoặc thao tác | Kỳ vọng | Kết quả |
|---|---|---|---|
| Git preflight | `git --no-optional-locks rev-parse --show-toplevel`, `branch --show-current`, `rev-parse HEAD`, `status --porcelain=v2 --branch --untracked-files=all` | Đúng worktree, branch, HEAD | Exit 0 từng lệnh Git. |
| CPU, RAM, đĩa | `[Environment]::ProcessorCount`, Win32 `GlobalMemoryStatusEx` qua PowerShell, `[IO.DriveInfo]::new('D')` | Có số đo máy để quyết định runtime | 12 CPU. 20:09:34 tổng 16.849.293.312 byte, còn 1.172.926.464 byte. 20:18:54 còn 1.111.797.760 byte, load 93%, D: trống 182.600.851.456 byte. Hai lần đo thành công, exit 0. |
| Cổng chính và fallback | `netstat -ano -p tcp` và đếm LISTENING theo cổng | Xác định cổng thiết kế còn trống và socket probe đã đóng | Exit 0. Lần cuối 20:18:54, 0 listener tại 15173, 15174, 18088, 18089, 18098, 18099, 18443, 18444, 13308, 13309, 13318, 13319 và 58435. |
| Java và Maven | `java -version`, Maven cache wrapper `mvn.cmd -v` | Giữ Java 21 và Maven đã dùng ở FIX01 | Java Temurin 21.0.11 và Maven 3.9.15, exit 0. Evidence Maven verify/Spring Boot 4.1.2 kế thừa FIX01. |
| Docker phiên đầu | Docker CLI `--version`, `compose version`, `version` với pipe Windows | Xác định khả năng truy cập engine | CLI 29.5.3 và Compose 5.1.4. Cả hai pipe trả permission denied, exit 1 cho từng lượt kết nối. |
| Docker inventory sau cấp quyền cho lệnh đọc | `docker --config=dataflow/runtime/.g1b-docker-config --host=npipe:////./pipe/dockerDesktopLinuxEngine` với `version`, `info`, `image ls`, `ps -a`, `network ls`, `volume ls` | Xác định phiên bản server, image cục bộ và xung đột project | Exit 0 cho cả 7 phép đọc. Engine Linux 29.5.3, 12 CPU, 8.162.787.328 byte RAM. Cache NiFi rỗng. Image MySQL 8.4 ID `c831a0f11348`. Lọc label project và prefix network/volume trả 0 mục. |
| Compose cấu hình | `docker --config=dataflow/runtime/.g1b-docker-config compose --profile '*' -f dataflow/runtime/compose.dataflow.yaml config --quiet` và `config --format json` | Validate cú pháp và ownership boundary khi render | Exit 0 cho default và fallback. Tắt đọc dotenv mặc định bằng `COMPOSE_DISABLE_ENV_FILE=1` cho tiến trình. Đã kiểm 3 loopback bindings, 3 internal networks, 7 named volumes, 5 bind mounts dưới DataFlow, inbox read-only và hai schema. |
| Thư mục host | `Get-Item -Force`, `File.Open(CreateNew)`, `Flush(true)`, đọc lại và xóa đúng canary | Đọc/ghi host được, path không reparse | Exit 0. 10 đường dẫn qua. Container UID và mount permissions còn NOT_RUN. |
| Fixture chuẩn | Đọc block CSV/JSON S10, chuẩn hóa LF, đối chiếu byte bằng Base64 và SHA-256 | Hai file nguyên nội dung schema S10 | Exit 0. Journal 11 rows, Task 9 records, khớp bytes. |
| Producer | `powershell.exe -NoProfile -NoLogo -File dataflow/demo/Test-SourceProducer.ps1` | Đạt boundary, immutability, atomic rename và path checks | Exit 0. 27 phép kiểm. FileSystemWatcher thấy một rename từ `.part` sang `.ready.csv`. Junction negative bị chặn. |
| CLI publish | `powershell.exe -NoProfile -NoLogo -File dataflow/demo/Publish-Demo.ps1 -Source journal`, tiếp theo `-Source tasks` rồi `-Source journal` | Publish cả hai nguồn và reuse lần chạy lại | Exit 0 từng lệnh. A/B PUBLISHED rồi A REUSED cùng generation. |
| ACK lượt đầu | `node --max-old-space-size=64 dataflow/runtime/test-ack-probe.mjs` trong sandbox mặc định | Kết nối HTTP loopback | Exit 1 vì `connect EACCES`. Socket đã đóng trong finally. |
| ACK final | Cùng lệnh Node với quyền mở TCP loopback cho test | 7 tình huống HTTP synthetic và đóng socket | Exit 0. 127.0.0.1:58435. 4.096 byte, 4.097 byte có cùng prefix JSON, UTF-8, media sai, gzip, GET 405 và path sai 404. `ACK_PROBE_SOCKET_CLOSED`. Hai lệnh `node --check` cũng exit 0. |

Lệnh Compose kiểm bộ cổng fallback với `DF_NIFI_PORT=18444`, `DF_MYSQL_PORT=13318`, `UTB_DF_MYSQL_PORT=13319`. Model sinh ra được kiểm trong bộ nhớ. Credential file chỉ xuất hiện dưới dạng tên tham chiếu, provisioning chưa thực hiện. Phiên Docker inventory chỉ đọc danh sách image khớp `apache/nifi:*` và `mysql:*`, label `com.docker.compose.project=utb-dataflow-demo`, network và volume theo prefix `utb-dataflow-demo_`.

Lần producer đầu báo manifest SHA-256 nhập sai một chuỗi của Journal, exit 1. Đã đối chiếu với S10, sửa giá trị trong manifest và giữ nguyên CSV. Lượt chốt 27 phép kiểm gồm kiểm tra root JSON dạng array bị từ chối.

## Manifest và số liệu nguồn

| Generation thực tế trong inbox DataFlow | Bytes | Records | SHA-256 |
|---|---:|---:|---|
| `journal-96ebfbf9-a2be-469e-810b-f43a82b7cc05.ready.csv` | 1280 | 11 | `5d2cfb78d8395c96a8d19becf1a82ad4ffca6fadeedf2ced1940ed59d82122c6` |
| `tasks-34e408f7-2b19-4d7e-aca2-926ca035f736.ready.json` | 3517 | 9 | `479ad159f722cedf4935a289919c9c421f036879f981e4927b95dbefcd892e08` |

Manifest đầy đủ của lượt kiểm là `dataflow/demo/target/g1b-90b8295a7cc844939edc73943e71d688/fixture-evidence.json`, lưu trong vùng Git ignore. Số records của file vượt giới hạn là số mẫu được tạo trước khi gọi producer. Số `N/A` áp dụng cho nội dung chưa hoàn thành hoặc cấu trúc bị từ chối. Mtime của các ca equal/late nằm trong JSON evidence.

| Fixture | Bytes | Records | SHA-256 | Kỳ vọng |
|---|---:|---:|---|---|
| unfinished .part | 10 | N/A | `85554bb9dd4b57d6e5c850e0840dbac644cd5568d0e20a2000468b3a01a7532a` | ignored as generation |
| invalid filename | 1280 | 11 | `5d2cfb78d8395c96a8d19becf1a82ad4ffca6fadeedf2ced1940ed59d82122c6` | ignored as generation |
| canonical journal published | 1280 | 11 | `5d2cfb78d8395c96a8d19becf1a82ad4ffca6fadeedf2ced1940ed59d82122c6` | published |
| canonical task snapshot published | 3517 | 9 | `479ad159f722cedf4935a289919c9c421f036879f981e4927b95dbefcd892e08` | published |
| changed bytes new generation | 1296 | 11 | `11074d885cdaf6c047b0ba82a93d6ce5800d45ddc2328a1574cc81377c69f06f` | published under different generation |
| tasks-0.json | 152 | 0 | `db1b7a631d9a0764d2960aea6e59db771078b228239d71e3f78f3131aac9c75c` | source limits accepted |
| tasks-20.json | 6201 | 20 | `db94279aac2938f52d4b045f836d76c82fff7c1f20f6f680bedd04ecb741c36e` | source limits accepted |
| tasks-21.json | 6504 | 21 | `7ebb3c72309e6f2c551fc7c9fed224e415e143b7a33035eb21624d7c8fbce777` | source limits accepted |
| tasks-200.json | 60841 | 200 | `08479cb27a3cf4e64c935d028a92dace1c442ef9decffdc0a2eed5f6c56efa30` | source limits accepted |
| tasks-201.json | 61145 | 201 | `1e820e1a9f2c47efa0117b4d5be2423f3cfcc7ee70e8fcc1e7a080cb6ea119a0` | RECORD_LIMIT |
| journal-0.csv | 138 | 0 | `5bc1f8b02599851c5dc614508961027940cf4e243fbfbc657c3b95e4756dac70` | source limits accepted |
| empty.csv | 0 | N/A | `e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855` | EMPTY_BYTES |
| tasks-array-root.json | 3518 | N/A | `ba41b7dfecd68f8c22633c067b37db5dc1a9dad45196451e579e70067b563e2c` | TASK_ROOT |
| exact-2-mib.json | 2097152 | 9 | `a1a0fa789677c45309bdfee6d970c53d7ad46ba59bc1dd0c363f58251be20beb` | source limits accepted |
| over-2-mib.json | 2097153 | 9 | `1989976e6ff8d874e669017aa94fda65d065fb28cb5141d8707c87cad84c0322` | RAW_LIMIT before parsing |
| equal-mtime-1.csv | 1280 | 11 | `5d2cfb78d8395c96a8d19becf1a82ad4ffca6fadeedf2ced1940ed59d82122c6` | diagnostic only |
| equal-mtime-2.csv | 1296 | 11 | `11074d885cdaf6c047b0ba82a93d6ce5800d45ddc2328a1574cc81377c69f06f` | diagnostic only |
| late-mtime.csv | 1280 | 11 | `5d2cfb78d8395c96a8d19becf1a82ad4ffca6fadeedf2ced1940ed59d82122c6` | diagnostic only |

Các source fixture đại diện S10 có raw value, revision và locator độc lập với generation UUID. Bộ kiểm này xác nhận file boundary và publication. Kết quả ingestion 20 records với 12 valid, 4 duplicate, 4 invalid là ground truth dự kiến. Ingest, listing NiFi, chunk processing và full DF-TC-041–045/069/070/073 đều NOT_RUN.

## Đối chiếu an toàn

Preflight lập SHA-256 của 101 file kế thừa, gồm Git status hiện có, thêm root Maven, workspace config và frontend package/lock đã chọn. Lần cuối đối chiếu root, branch, HEAD, Git status, `git diff --check`, `git diff --cached --check` và hash. Khác hash trong nhóm file cũ chỉ có `dataflow/runtime/isolation-plan.md`. 19 đặc tả, 15 tài liệu kế hoạch, hai ZIP, HTML lộ trình, backend G1A-FIX01, root POM và frontend khớp preflight. Kiểm tra tệp mới thuộc runtime, demo và đúng hai báo cáo evidence.

ACK socket đã đóng. Hai file `.ready` được giữ lại. Fixture đối chứng, junction test và metadata nằm dưới `demo/target/`. Canary ghi/đọc host đã dọn đúng file của phép kiểm. Ghi nhận 0 container, 0 network, 0 volume, 0 schema và 0 image pull trong nhiệm vụ. Truy cập source hoặc Git worktree AI, credential thật, business API, thao tác Git thay đổi trạng thái và deploy đều 0.

Gate 0 **PARTIAL**. Gate A prerequisite **PARTIAL**, full Gate A và Gates B–E **NOT_RUN**. NiFi/JRE/NAR runtime **BLOCKED**. T006 **SYNTHETIC_VERIFIED** với 27 phép kiểm.

## G1B-FIX01 · 24/12/2026

Workspace `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow`, branch `feature/utb-dataflow`, HEAD `e5b2cc25ab62a050882fee15291412c9a5ab6f0f`. Phạm vi FIX01 chỉ xử lý phần còn thiếu của DF-G1-T005.

### Kiểm cache, image và dung lượng

Lệnh Docker chỉ định file config scope riêng của phiên bằng `--config=dataflow/runtime/.g1b-docker-config`. Các lệnh truy cập engine dùng `--host=npipe:////./pipe/dockerDesktopLinuxEngine`.

| Phép kiểm | Lệnh hoặc thao tác | Exit và kết quả |
|---|---|---|
| Engine và cache trước tải | `docker version`, `docker compose version`, `docker info`, `docker image ls --filter reference=apache/nifi:2.13.0` | Exit 0. Engine 29.5.3, Linux amd64, overlayfs, 12 CPU, engine RAM 8.162.787.328 byte, Compose v5.1.4. Cache tag rỗng. |
| Docker storage trước tải | `wsl.exe --distribution docker-desktop --exec df -Pk /mnt/docker-desktop-disk` | Exit 0. Filesystem dữ liệu ảo khả dụng 949.026.932 KiB. VHDX Docker đã xác định trên C: và C: còn khoảng 30,28 GB lúc kiểm. Phép kiểm mount đầu tiên trả exit 1 cho hai đường dẫn engine không có trong namespace WSL, sau đó đo đúng mount dữ liệu với exit 0. |
| Tag và kiến trúc | `docker manifest inspect docker.io/apache/nifi:2.13.0`, tìm descriptor Linux amd64, rồi inspect theo digest platform | Exit 0 cả hai. 11 layer, tổng payload nén 1.123.195.281 byte theo manifest. Kiến trúc khớp engine. |
| Pull đã cấp quyền | `docker --config=dataflow/runtime/.g1b-docker-config --host=npipe:////./pipe/dockerDesktopLinuxEngine pull --platform=linux/amd64 --quiet docker.io/apache/nifi:2.13.0` | **Exit 0**, 20:34:08–20:36:04 +07:00. |
| Inspect cục bộ | `docker image inspect --platform=linux/amd64 docker.io/apache/nifi:2.13.0` | Exit 0. Tag, OS/arch, size, local image ID và descriptor quan sát được. |
| Xác minh digest sau tải | Inspect local image, `docker manifest inspect docker.io/apache/nifi@sha256:bc4f695c6ae29c51b68062a16463fb4f6c93ccac8609e774d5097af0be034672` và inspect child descriptor | Exit 0 cả ba. OCI index, manifest Linux amd64 và local descriptor khớp. Config blob và số layer được kiểm riêng. |
| Docker storage sau tải | `wsl.exe --distribution docker-desktop --exec df -Pk /mnt/docker-desktop-disk` | Exit 0. Filesystem dữ liệu Docker còn 946.600.660 KiB. Ổ C: còn 27.924.152.320 byte và D: còn 182.555.852.800 byte ở sample host sau tải. |
| Kiểm phạm vi Docker cuối | `docker ps -a --filter label=com.docker.compose.project=utb-dataflow-demo`, `docker network ls --filter name=^utb-dataflow-demo_`, `docker volume ls --filter name=^utb-dataflow-demo_` | Exit 0, mỗi danh sách có 0 mục. |

Nguồn tag và release. [Docker Hub Apache NiFi 2.13.0](https://hub.docker.com/r/apache/nifi/tags?name=2.13.0), [Apache NiFi release 2.13.0](https://github.com/apache/nifi/releases/tag/rel%2Fnifi-2.13.0).

| Thuộc tính | Giá trị |
|---|---|
| Repository tag | `apache/nifi:2.13.0` |
| Repo digest / OCI index | `sha256:bc4f695c6ae29c51b68062a16463fb4f6c93ccac8609e774d5097af0be034672` |
| Linux amd64 manifest và local image ID | `sha256:2a5dfd6edfe780ac2cfce75db5532edc988f0e566f17fa9e426c37a79284003c` |
| OCI config blob digest | `sha256:e7b575d395efed2be7ceddaa4dbb1a6482b7554e5b58f194f7f410cf44c43203` |
| Size do Docker báo | 1.123.223.497 byte. Dung lượng thực trên filesystem được đo riêng. |
| Metadata Java và user | `JAVA_HOME=/usr/lib/jvm/jdk-21.0.13.1-bellsoft-x86_64`, `User=nifi`. Runtime JRE và runtime UID/GID **NOT_RUN**. |

Wrapper lượt pull/inspect ban đầu kết thúc exit 14 vì điều kiện so local image ID với config blob digest. Pull và lệnh inspect trong lượt đó đều exit 0. Phép đối chiếu tiếp theo xác nhận image ID trên engine này bằng manifest digest của platform và config blob có digest riêng.

### Headroom và runtime

| Mẫu đo bằng Win32 GlobalMemoryStatusEx | RAM tổng (byte) | Khả dụng (byte) | Khả dụng (GiB) | Windows MemoryLoad |
|---|---:|---:|---:|---:|
| Trước tải, 20:32:30 | 16.849.293.312 | 1.555.783.680 | 1,45 | 90% |
| Trong lúc tải, 20:34:40 | 16.849.293.312 | 494.956.544 | 0,46 | 97% |
| Sau tải, 20:37:07 | 16.849.293.312 | 1.052.344.320 | 0,98 | 93% |
| Kiểm lại trước khi chốt, 20:39:03 | 16.849.293.312 | 1.045.774.336 | 0,97 | 93% |

Các số trong bảng là RAM host. Compose dành heap 1 GiB và giới hạn container 2 GiB. Để giữ tối thiểu 20% RAM máy khả dụng sau mức dùng 2 GiB của container, cần khoảng 5,14 GiB trước khi khởi động. Mẫu cuối thiếu khoảng 4,16 GiB so với mức đó, chưa tính phần dư cho host và Docker.

NiFi probe dừng ở điều kiện entry. Startup, số đo RAM trong runtime, HTTPS/TLS, actual port binding, repository config, runtime NAR/catalog, quyền mount/UID, kết nối NiFi → ACK stub và capture 4.096/4.097 đều **NOT_RUN**. Số liệu ACK cục bộ và producer ở phần lịch sử giữ giá trị trong phạm vi synthetic.

### Đối chiếu phạm vi FIX01

Git chỉ đọc và SHA-256 trên 113 file đầu phiên. Đối chiếu hai nguồn `.ready` riêng. Chỉ hai tài liệu evidence G1B thay đổi. Producer, Compose, backend G1A, frontend, Maven, 19 đặc tả, 15 tài liệu kế hoạch, hai ZIP và HTML lộ trình khớp hash đầu phiên. Git diff checks exit 0. Cổng 18443/18444 và các cổng DataFlow chính/fallback có 0 listener ở lần đo cuối.

Tài nguyên giữ lại là image Apache NiFi 2.13.0 trong cache Docker. Probe process/container tạo trong FIX01 = 0, network/volume/schema tạo = 0. Thao tác trên AI worktree, tài nguyên AI, Git mutation, credential thật, MySQL runtime và UTBridora backend = 0. **G1B PARTIAL. Gate 0 PARTIAL. Gate A full và Gate B–E NOT_RUN.**

## G1B-FIX02 · 24/12/2026

### Workspace và phạm vi

Thời điểm khảo sát 22:23–22:28 (+07:00). Cwd và Git root `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow`, branch `feature/utb-dataflow`, HEAD `e5b2cc25ab62a050882fee15291412c9a5ab6f0f`. Phạm vi là phần runtime còn thiếu của DF-G1-T005. Đối chiếu chỉ dẫn workspace, [P01 hiệu chỉnh](../../03-implementation-plan/01_G04B_FINAL_CORRECTIONS.md), [P03 cách ly](../../03-implementation-plan/03_TARGET_ARCHITECTURE_AND_ENVIRONMENT.md), [P05 NiFi](../../03-implementation-plan/05_NIFI_IMPLEMENTATION_PLAN.md), [P10 gate](../../03-implementation-plan/10_PHASE_GATES_AND_CODEX_HANDOFF.md), [S09 pipeline](../../02-specification/09_NIFI_PIPELINE_SPECIFICATION.md), các tài liệu baseline/roadmap/test liên quan, [Compose hiện hành](../../../runtime/compose.dataflow.yaml), [isolation plan](../../../runtime/isolation-plan.md), [stub](../../../runtime/ack-probe.mjs), [ca thử ACK](../../../runtime/test-ack-probe.mjs) và evidence G1A/G1B/G2A/G2B. Baseline 82 task, 100 dependency edges, 164 giờ point estimate và target 100 giờ.

### Preflight và quyết định runtime

12 logical CPU. RAM tổng 16.849.293.312 byte (15,69 GiB). D: còn 181.576.847.360 byte ở cả ba mẫu.

| Mẫu Win32 GlobalMemoryStatusEx | RAM khả dụng | Windows MemoryLoad | C: khả dụng (byte) |
|---|---:|---:|---:|
| 22:23:23 | 7.259.615.232 byte / 6,76 GiB | 56% | 27.167.281.152 |
| 22:26:47 | 7.288.520.704 byte / 6,79 GiB | 56% | 27.155.509.248 |
| 22:28:06 | 7.313.117.184 byte / 6,81 GiB | 56% | 27.154.251.776 |

P03/NFR-009 dự trù giữ khoảng 3,14 GiB khả dụng để đáp ứng trần 80%, cộng tối đa 2 GiB cho container và khoảng 0,86 GiB cho phần dư. Host đạt ngưỡng sàng lọc khoảng 6 GiB với trạng thái engine quan sát được. Headroom khi engine hoạt động chưa có mẫu. Startup, ready, ACK runtime, số đo sau khi dừng container, mức dùng CPU/RAM container và OOM/restart count đều **NOT_RUN**.

Bên dưới, `$runtime` trỏ đến `dataflow/runtime` trong worktree và `$cfg` trỏ đến `$runtime/.g1b-docker-config`. Lượt render dùng `COMPOSE_DISABLE_ENV_FILE=1` và `DF_NIFI_PORT=18443` trong tiến trình kiểm tra.

| Kiểm tra | Lệnh và kết quả |
|---|---|
| Git/worktree | `git rev-parse --show-toplevel`, `git branch --show-current`, `git rev-parse HEAD`, `git status --porcelain=v2 --branch --untracked-files=all`. Root/branch/HEAD đúng và status exit 0, danh sách 141 dòng gồm 2 dòng header. |
| Host | `Get-Process -Name 'Docker Desktop','com.docker.backend','dockerd','vmmemWSL','wslservice' -ErrorAction SilentlyContinue` chỉ quan sát `wslservice` trong tập tên này. `Get-Service -Name com.docker.service` trả `Stopped`. `wsl.exe --list --running --quiet` exit 0, danh sách trống. |
| CLI/Compose | `docker "--config=$cfg" --version` exit 0, CLI 29.5.3. `docker compose version` ghi Compose v5.1.4. |
| Engine | `docker "--config=$cfg" '--host=npipe:////./pipe/dockerDesktopLinuxEngine' version --format '{{.Server.Version}}'` exit 1. Hệ thống trả `The system cannot find the file specified` cho named pipe. Lần kiểm tra lại cùng endpoint vẫn exit 1. |
| Image cache và namespace | `docker image inspect` cho `apache/nifi:2.13.0` exit 1 ở cùng engine, chưa xác định được cache hiện thời. Các truy vấn `ps`, `network ls` và `volume ls` lọc theo namespace gặp cùng lỗi pipe. Ownership và collision trên engine chưa xác minh. |
| Docker filesystem | `df -Pk /mnt/docker-desktop-disk` trả exit 0 nhưng dòng mount trả về là `/`, chưa có căn cứ dùng kết quả đó làm dung lượng Docker data filesystem. |
| Listener | `netstat.exe -ano -p tcp` exit 0 ở đầu, lần kiểm lại và cuối. 0 TCP listener tại 8080, 18443, 18444. Trạng thái container từng dùng 8080 chưa xác minh được. |
| Model NiFi | `docker "--config=$cfg" '--host=npipe:////./pipe/dockerDesktopLinuxEngine' compose --project-name utb-dataflow-fix02 --project-directory $runtime --profile nifi-probe -f "$runtime/compose.dataflow.yaml" config --format json` exit 0. Lượt phân tích JSON đầu dùng dấu phân cách dòng sai. Lượt chạy lại parse thành công và đối chiếu các trường trong bảng dưới. |
| Model đầy đủ | Cùng lệnh `compose config --format json` với `--profile '*'` thay cho `--profile nifi-probe`, exit 0. Model có `nifi-probe`, `df-mysql` và `utb-demo-mysql`. |

### Cấu hình đã render và phần cần runtime

| Mục | Bằng chứng tĩnh | Runtime |
|---|---|---|
| Service | Project `utb-dataflow-fix02`, profile chỉ có `nifi-probe`, label vai trò `nifi-prerequisite`, không dependency. Image `apache/nifi:2.13.0`, `pull_policy: never`, `restart: no`. | Không có container ID. Repo index, Linux amd64 manifest, config blob và local ID đã đối chiếu ở FIX01. Cache hiện tại chưa xác minh lại. |
| Mạng và cổng | Network nội bộ `utb-dataflow-fix02_nifi-probe`. Host loopback `127.0.0.1:18443` → TCP 8443, dự trù fallback 18444. Cấu hình không dùng host network, privileged hoặc Docker socket. | Bind, readiness và TLS trust/hostname **NOT_RUN**. |
| Repository/mount | Bind `runtime/inbox` → `/dataflow/inbox` read-only. `runtime/nifi/{flowfile,content,provenance,state}` lần lượt vào `/opt/nifi/nifi-current/{flowfile_repository,content_repository,provenance_repository,state}`. Năm volume của project dành cho config, database repository, logs, Python/NAR extensions. | UID/GID, read/write, read-only canary, retention và dung lượng repository **NOT_RUN**. |
| Heap, giới hạn và xác thực | Heap init/max 1 GiB, giới hạn 2.147.483.648 byte và 2 CPU. Secret reference là `nifi_user` và `nifi_password`. | Không provision credential. Runtime JRE, log đã lọc và auth **NOT_RUN**. |
| Installed processor và service | Kỳ vọng S09/P05 gồm ListFile, FetchFile, InvokeHTTP, ConvertRecord, UpdateRecord, SplitRecord, UpdateAttribute, EvaluateJsonPath, RouteOnAttribute, RetryFlowFile, JsonTreeReader, JsonRecordSetWriter, SSL Context Service và cache candidates. Kiến trúc core giữ 18 instances, 10 processor types và 2 process groups. | Toàn bộ catalog, bundle/version, NAR và khả năng tạo/configure **NOT_RUN**. |

| Kiểm chứng | Kỳ vọng | Kết quả FIX02 |
|---|---|---|
| F01 ACK 4.096 byte | Body hợp lệ vừa business limit. Capture đặt 4.097 byte. | **NOT_RUN**. |
| F01 ACK 4.097 byte | Sentinel còn sau prefix JSON hợp lệ dài 4.096 byte. Đếm byte UTF-8 và phân biệt capture với quyết định accept. | **NOT_RUN**. Chưa có status, header media/charset/encoding, routing, correlation hay Original retention từ NiFi. |
| Fixture mở rộng | UTF-8 multibyte, media sai, gzip, method/path sai. | Ca HTTP cục bộ trong G1B là bằng chứng kế thừa. InvokeHTTP **NOT_RUN**. |
| F02 | Metadata/binding và retry prerequisites trên installed catalog. | **NOT_RUN**. Receipt-first transaction và hiệu ứng DB ngoài phạm vi probe. |
| F03 | Quan sát transport/ACK/correlation và error routing độc lập với durable state. | **NOT_RUN**. Không tạo durable state. |
| F04 | ListFile có Tracking Entities, Tracking Timestamps và No Tracking diagnostic. Kiểm descriptor/cache/state trước thử restart và cửa sổ listing. | **NOT_RUN**. Tracking Entities còn là ứng viên có điều kiện. |

### Bảo toàn và nghiệm thu

Hai tệp `.ready` được giữ nguyên. Số bản ghi CSV và JSON dùng bằng chứng producer kế thừa.

| Nguồn | Records | Byte | UTC mtime | SHA-256 |
|---|---:|---:|---|---|
| Journal CSV | 11 | 1.280 | 2026-12-24T13:17:58Z | `5d2cfb78d8395c96a8d19becf1a82ad4ffca6fadeedf2ced1940ed59d82122c6` |
| Task JSON | 9 | 3.517 | 2026-12-24T13:17:59Z | `479ad159f722cedf4935a289919c9c421f036879f981e4927b95dbefcd892e08` |

125 hash kế thừa từ G2B khớp preflight. Fingerprint của 71 native migrations khớp checkpoint G2B. Kiểm 145 tệp theo inventory FIX02 và chạy `git diff --check` / `git diff --cached --check` (exit 0). Chỉ thay nội dung hai hồ sơ G1B. Source/Compose/fixture/ZIP và trạng thái Git kế thừa được bảo toàn. Reparse point được kiểm trên đường dẫn mục tiêu.

Tạo/start/stop container = 0. Network/volume/schema tạo hoặc xóa = 0. ACK socket do FIX02 mở = 0. AI worktree/source/Git access, AI runtime mutation, HTTP 8080, MySQL access/migration, business API calls, Git mutation, pull/rebuild và deploy = 0. Không dùng metadata không lấy được để suy ra trạng thái AI.

| Mục | Trạng thái |
|---|---|
| DF-G1-T005 | **PARTIAL**, runtime **BLOCKED** do endpoint Linux không khả dụng. |
| DF-G1-T006 | **PASS**, giữ 27 checks producer. |
| G1B, G1, Gate 0 | **PARTIAL**. Database ownership/schema/grants và NiFi runtime chưa đủ điều kiện nghiệm thu. |
| Gate A prerequisite | **PARTIAL**. Probe thực tế trong FIX02 bị chặn từ preflight. |
| Gate A full, Gate B–E | **NOT_RUN**. |
| G2A / G2B / G2C | **PASS / PARTIAL / NOT_STARTED**. |
| Actual effort | **UNKNOWN**. |


## G1B-FIX02 Resume

Lần kiểm tra tiếp tục ngày 24/12/2026, 22:40–22:41 (+07:00). Phạm vi DF-G1-T005. Git root, branch `feature/utb-dataflow` và HEAD `e5b2cc25ab62a050882fee15291412c9a5ab6f0f` khớp checkpoint. 145 SHA-256 đầu lượt và Git status khớp cuối lượt FIX02 trước. Lần này dùng lại cấu hình Compose hiện hành sau G2B và evidence G1A/G2A/G2B.

| Phép kiểm | Lệnh, exit và kết quả |
|---|---|
| Tiến trình Windows | `Get-Process -Name 'Docker Desktop','com.docker.backend','dockerd','vmmemWSL','wslservice'` với `-ErrorAction SilentlyContinue` quan sát Docker Desktop, `vmmemWSL`, `wslservice`. `Get-Service -Name com.docker.service` trả `Stopped`. `wsl.exe --list --running --quiet` exit 0, thấy distro `docker-desktop`. |
| Docker client | Với `$cfg` trỏ về `dataflow/runtime/.g1b-docker-config`, `docker "--config=$cfg" --version` exit 0, 29.5.3. `docker "--config=$cfg" compose version` exit 0, v5.1.4. |
| Endpoint | `docker "--config=$cfg" "--host=$ep" version --format '{{.Server.Version}} {{.Server.Os}}/{{.Server.Arch}}'`. Endpoint `npipe:////./pipe/dockerDesktopLinuxEngine` exit 1 ở ba lượt. Endpoint `npipe:////./pipe/docker_engine` exit 1 ở hai lượt. Cả hai trả `The system cannot find the file specified` khi mở named pipe. Phiên bản server, OS/arch và usage theo Docker API chưa xác minh lại được. |
| Inventory và 8080 | Với endpoint Linux, `docker info`, `docker image inspect --platform=linux/amd64 apache/nifi:2.13.0`, `docker ps -a --filter label=com.docker.compose.project=utb-dataflow-fix02`, `docker network ls --filter name=^utb-dataflow-fix02_`, `docker volume ls --filter name=^utb-dataflow-fix02_`, `docker ps --filter publish=8080 -q --no-trunc` đều exit 1 do cùng lỗi pipe. Cache, collision/ownership và AI container ID/image/start/health chưa xác minh được. `netstat.exe -ano -p tcp` exit 0 ở các mẫu, 0 TCP listener tại 8080, 18443, 18444. |
| WSL và đĩa | `wsl.exe -d docker-desktop --exec free -b` exit 0, 8.162.783.232 byte tổng và 7.666.413.568 byte khả dụng trong distro. Số liệu này thuộc WSL. `wsl.exe -d docker-desktop --exec df -Pk /mnt/docker-desktop-disk` exit 0 nhưng trả mount `/`; dung lượng Docker data filesystem chưa xác minh. |
| Compose | Dùng lệnh render và biến tiến trình ở mục FIX02 trước. Profile `nifi-probe` và lượt render mọi profile đều exit 0. Profile probe chỉ có `nifi-probe`, image `apache/nifi:2.13.0`, pull never, restart no, 2 GiB/2 CPU, heap 1 GiB, internal network và loopback `127.0.0.1:18443` → 8443. Inbox read-only trong model. |

| Mẫu GlobalMemoryStatusEx (+07:00) | Host khả dụng | Windows MemoryLoad | C: khả dụng | D: khả dụng |
|---|---:|---:|---:|---:|
| 22:40:20 | 6.462.279.680 byte / 6,02 GiB | 61% | 27.270.410.240 byte | 181.576.835.072 byte |
| 22:41:23 | 6.044.340.224 byte / 5,63 GiB | 64% | 27.223.126.016 byte | 181.576.835.072 byte |

Với 15,69 GiB RAM tổng, phép dự trù giữ 3,14 GiB cho host cộng 2 GiB giới hạn NiFi, còn khoảng 0,49 GiB cho ACK/client/overhead ở mẫu cuối. Mẫu này thấp hơn khoảng 0,37 GiB so với mức sàng lọc 6 GiB. Blocker trực tiếp là Docker Linux Engine chưa trả lời lệnh. Chưa tạo tài nguyên. NiFi version/JRE/UID/NAR/catalog, actual port/TLS, mount, ACK 4.096/4.097 và F01–F04 runtime đều **NOT_RUN**. Kết quả digest ở FIX01 vẫn là bằng chứng lịch sử.

`git status --porcelain=v2 --branch --untracked-files=all`, `git diff --check` và `git diff --cached --check` exit 0. Đối chiếu cuối chỉ thấy nội dung hai hồ sơ G1B thay đổi trong inventory 145 tệp. Hai fixture chuẩn giữ hash, byte và mtime. Không tạo container, network, volume hoặc ACK socket. Không thao tác AI worktree/container, gửi HTTP 8080, chạy MySQL, pull image, đổi Git, restart Docker hoặc triển khai giai đoạn khác. Giữ baseline 82 task, 100 cạnh, 164 giờ estimate và target 100 giờ. Actual effort **UNKNOWN**.


## G1B-FIX02 Preflight 2249

Ngày 24/12/2026 (+07:00). Kiểm tra chỉ đọc theo yêu cầu kiểm lại. Cú pháp endpoint và cấu hình CLI dùng như mục FIX02 Resume.

| Phép kiểm | Kết quả |
|---|---|
| `docker version --format '{{.Server.Version}} {{.Server.Os}}/{{.Server.Arch}}'` | Exit 0 trên `dockerDesktopLinuxEngine` và `docker_engine`. Cả hai trả `29.5.3 linux/amd64`. |
| `docker info --format '{{.OSType}} {{.Architecture}} {{.MemTotal}} {{.NCPU}} {{.Driver}}'` | Exit 0 trên endpoint Linux. `linux x86_64`, giới hạn engine 8.162.787.328 byte, 12 CPU và `overlayfs`. |
| `docker image inspect --platform=linux/amd64 apache/nifi:2.13.0 --format '{{.Id}} {{json .RepoDigests}} {{.Os}}/{{.Architecture}}'` | Exit 0. Local ID `sha256:2a5dfd6edfe780ac2cfce75db5532edc988f0e566f17fa9e426c37a79284003c`, repo/index `sha256:bc4f695c6ae29c51b68062a16463fb4f6c93ccac8609e774d5097af0be034672`, `linux/amd64` đều khớp FIX01. Lượt trích trường `.Descriptor.Digest` trước đó trả exit 1 do Docker CLI thiếu trường ở template. |
| `docker ps -a`, `docker network ls`, `docker volume ls` theo bộ lọc project `utb-dataflow-fix02` | Exit 0, không có mục khớp. |
| `docker ps --filter publish=8080`, `netstat.exe -ano -p tcp` | Exit 0. Không có Docker mapping khớp bộ lọc và 0 listener TCP ở 8080, 18443, 18444 tại mẫu kiểm tra. |

| Mẫu GlobalMemoryStatusEx | RAM host khả dụng | Windows MemoryLoad |
|---|---:|---:|
| 22:49:21 | 4.077.428.736 byte / 3,80 GiB | 75% |
| 22:49:39 | 4.107.649.024 byte / 3,83 GiB | 75% |

Tổng RAM host 16.849.293.312 byte. Dự trù cơ sở 5,14 GiB gồm 3,14 GiB giữ cho host và 2 GiB giới hạn NiFi. Mẫu cuối thiếu khoảng 1,31 GiB cho mức cơ sở, hoặc khoảng 2,17 GiB cho mức sàng lọc 6 GiB. **Blocker hiện hành là RAM.** Chưa chạy NiFi, ACK, MySQL hay bất kỳ runtime nào trong lượt kiểm này.

### Kiểm lại lúc 22:58 (+07:00)

GlobalMemoryStatusEx đo 5.964.185.600 byte (5,55 GiB) lúc 22:58:43 và 5.987.577.856 byte (5,58 GiB) lúc 22:58:58. Windows MemoryLoad là 64% ở cả hai mẫu. Mẫu cuối vượt dự trù cơ sở 5,14 GiB khoảng 0,44 GiB và thấp hơn mức sàng lọc 6 GiB khoảng 0,42 GiB.

`docker version` trên endpoint Linux và `docker image inspect` cho NiFi 2.13.0 đều exit 0. Server 29.5.3 `linux/amd64` và digest khớp lần kiểm 22:49. `netstat.exe -ano -p tcp` exit 0, 0 listener tại 8080, 18443 và 18444. Chưa khởi động NiFi. DF-G1-T005 giữ **PARTIAL**, runtime **NOT_RUN**.

## G1B-FIX02 Runtime 2309

Ngày 24/12/2026 (+07:00), theo yêu cầu triển khai probe. Branch `feature/utb-dataflow`, HEAD `e5b2cc25ab62a050882fee15291412c9a5ab6f0f`. Chỉ thao tác namespace `utb-dataflow-fix02`, service `nifi-probe`. Script và JSON bằng chứng nằm trong `dataflow/runtime/target/g1b-fix02-run/` đã được Git ignore.

| Bằng chứng | Kết quả |
|---|---|
| Preflight | Docker Linux 29.5.3, image cache đúng OCI index `sha256:bc4f695c6ae29c51b68062a16463fb4f6c93ccac8609e774d5097af0be034672`. Dung lượng dữ liệu Docker khả dụng 945.464.572 KiB trên đúng mount `/mnt/docker-desktop-disk` tại mẫu 23:01. |
| Compose create | Lượt có `--no-deps` trả exit 1 vì Compose 5.1.4 không hỗ trợ cờ này cho `create`. Render profile chỉ có một service và không có dependency. `compose create --no-build --pull never nifi-probe` exit 0. |
| Container và manifest | ID `0bdec403029173a2afd20ea0db756a8e86c18d79156ff1cd03197033b18e257c`. Trường `.Image` trả digest OCI index. `.ImageManifestDescriptor.digest` trả manifest platform `sha256:2a5dfd6edfe780ac2cfce75db5532edc988f0e566f17fa9e426c37a79284003c` Linux amd64, exit 0. Đối chiếu lần đầu nhầm trường `.Image` với manifest platform và đã sửa trước khi start. |
| Giới hạn và network | HostConfig xác nhận 2.147.483.648 byte, 2 CPU và không privileged. Compose render heap 1 GiB, inbox read-only và HostConfig dự kiến `127.0.0.1:18443` → 8443. Network `utb-dataflow-fix02_nifi-probe` có `Internal=true`. |
| Startup | `docker start <ID>` exit 0 lúc 23:09:13. Quan sát public cert do probe tạo, `nifi-app.log`, tiến trình Java và log lọc có `Started Server`. |
| Binding và TLS | Trong lúc chạy, `docker inspect --format '{{json .NetworkSettings.Ports}}' <ID>` trả `{"8443/tcp":[]}`. `netstat.exe -ano -p tcp` không thấy listener 18443. HTTPS client trust riêng thử loopback nhưng hết cửa sổ readiness với `ECONNREFUSED`. Chưa có bắt tay xác minh hostname, gọi login hoặc đọc NiFi REST API thành công. |
| Dừng probe | `docker stop --time 15 <ID>` exit 0. Lúc 23:11:33, `exited`, exit 0, `OOMKilled=false`, restart count 0. Network còn giữ và có 0 container hoạt động gắn vào ở lượt kiểm cuối. |
| Preflight lượt relay | Script dùng chuyển tiếp TCP chỉ bind loopback để giữ TLS end-to-end. Lượt thử dừng trước staging/start khi còn 5.155.594.240 byte (4,80 GiB), dưới dự trù khoảng 5,39 GiB gồm mức cơ sở 5,14 GiB và 0,25 GiB cho stub/client trên engine đang chạy. Relay chưa mở socket. |

Hai lệnh vận hành được thực hiện qua Docker CLI với cấu hình riêng `dataflow/runtime/.g1b-docker-config` và endpoint `npipe:////./pipe/dockerDesktopLinuxEngine`. Driver `node --max-old-space-size=64 dataflow/runtime/target/g1b-fix02-run/run.mjs` exit 1 ở lượt runtime vì HTTPS readiness timeout và exit 1 ở lượt kế tiếp vì guard RAM trước staging. Bằng chứng lần start/stop lưu trong `evidence-native-binding.json`. Bằng chứng từ chối lần relay lưu trong `evidence.json`.

| RAM host | Byte khả dụng | GiB |
|---|---:|---:|
| Trước start, 23:09:12 | 6.716.776.448 | 6,26 |
| Mẫu thấp nhất trong lượt runtime | 4.186.681.344 | 3,90 |
| Ngay sau stop, 23:11:33 | 4.527.763.456 | 4,22 |
| Kiểm sau khi dừng, 23:13:14 | 5.462.740.992 | 5,09 |
| Kiểm lại trước khi chốt, 23:14:28 | 5.519.970.304 | 5,14 |

ACK fixture đã sao lại từ stub cục bộ vào staging. Không có private ACK endpoint được xác nhận đang lắng nghe trong lượt runtime. InvokeHTTP, thử ACK 4.096/4.097, JRE/UID/NAR và catalog qua REST, quyền ghi mount và F01–F04 runtime vẫn **NOT_RUN**. DF-G1-T005, G1B, G1, Gate 0 và Gate A prerequisite **PARTIAL**. T006 **PASS** với bộ kiểm synthetic trước đó. Gate A đầy đủ và Gate B–E **NOT_RUN**.

Đối chiếu root/branch/HEAD, `git diff --check` và `git diff --cached --check` thành công. Cả hai fixture gốc khớp SHA-256, kích thước và mtime. Cổng 8080, 18443 và 18444 có 0 listener ở lần cuối. Khi lọc publish 8080, Docker exit 0 và kết quả trống ở đầu và cuối lượt. Giữ một container đã dừng, một internal network, năm volume và image cache. Xóa hai tệp synthetic credential tạm thuộc probe. Không thay Compose gốc, truy cập AI, gọi dịch vụ 8080, chạy MySQL, sửa Git hoặc xóa resource Docker.

## G1B-FIX02 Resume TLS Relay — 2026-12-24 23:22:30 (+07:00)

Lượt chỉ đọc cho DF-G1-T005. Branch `feature/utb-dataflow`, HEAD `e5b2cc25ab62a050882fee15291412c9a5ab6f0f`, worktree `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow`. Phạm vi và các giới hạn theo baseline đã duyệt. Lịch sử Runtime 2309 được giữ.

### Preflight và ngân sách RAM

Ba mẫu `GlobalMemoryStatusEx` sau khi Docker Engine ổn định, cách nhau 10 giây. Tổng RAM 16.849.293.312 byte (15,69 GiB).

| Giờ (+07:00) | Available byte | GiB | Windows MemoryLoad | C: trống (byte) | D: trống (byte) |
|---|---:|---:|---:|---:|---:|
| 23:22:30 | 6.419.877.888 | 5,979 | 61% | 26.393.235.456 | 181.574.397.952 |
| 23:22:40 | 6.429.429.760 | 5,988 | 61% | 26.393.161.728 | 181.574.397.952 |
| 23:22:50 | 6.432.198.656 | 5,990 | 61% | 26.397.380.608 | 181.574.397.952 |

Dự trù gồm 20% RAM host (3,138 GiB), NiFi tối đa 2,00 GiB và relay/stub/client 0,25 GiB. Tổng **5,388 GiB** trong điều kiện Engine đã chạy, chưa cộng phần đệm screening. Áp dụng ngưỡng vận hành riêng của phiên là `max(5,388; 6,00) = 6,00 GiB`. Dùng mẫu thấp nhất 5,979 GiB, thiếu **22.573.056 byte (21,5 MiB)**. **RAM preflight BLOCKED.** Không có mẫu trước start vì không đủ điều kiện start. Số đo CPU host bằng `GetSystemTimes` là 15,8% trên 12 logical CPU, mẫu một giây lúc 23:23:36. WMI `Get-CimInstance Win32_Processor` bị từ chối, đã thay bằng phép đo Win32.

Docker Engine báo 8.162.787.328 byte, 12 CPU, `overlayfs`. Trong Docker WSL, `free -b` cho 7.319.859.200 byte khả dụng và swap đang dùng 0, exit 0. `df -Pk /mnt/docker-desktop-disk` cho 944.531.636 KiB khả dụng trên đúng mount dữ liệu, exit 0. Số liệu WSL không thay số đo RAM vật lý Windows.

### Kết quả, lệnh và phạm vi bằng chứng

Các lệnh Docker dùng `--config=dataflow/runtime/.g1b-docker-config` và `--host=npipe:////./pipe/dockerDesktopLinuxEngine`. T005 không được nâng trạng thái bằng các bằng chứng preflight.

| Hạng mục | Expected | Actual và trạng thái |
|---|---|---|
| Workspace | Đúng branch/HEAD và hash bảo toàn | **PASS**. Git read-only `rev-parse`, `branch --show-current`, `status --porcelain=v2 --branch --untracked-files=all`, `diff --check` và `diff --cached --check` thành công. Kiểm reparse point trên các đường dẫn probe và hồ sơ. |
| Engine và image | Docker Linux amd64 và NiFi 2.13.0 đúng bản | **PASS**. CLI/Engine 29.5.3, Compose 5.1.4. `docker version`, `docker info`, `docker image inspect --platform=linux/amd64 apache/nifi:2.13.0` exit 0. Repo index `sha256:bc4f695c6ae29c51b68062a16463fb4f6c93ccac8609e774d5097af0be034672`. Local image ID và manifest platform ghi nhận `sha256:2a5dfd6edfe780ac2cfce75db5532edc988f0e566f17fa9e426c37a79284003c`. |
| Ownership, limits và mount khai báo | Chỉ resource DataFlow, heap 1 GiB theo cấu hình, memory cap 2 GiB, CPU cap 2 | **PASS tĩnh**. `ps -a` lọc cả project và service trả đúng container ID lịch sử. Inspect có image index và platform manifest riêng, 2.147.483.648 byte, 2.000.000.000 NanoCPU, privileged=false, restart policy no. `network ls` và `volume ls` lọc label project xác nhận 1 network nội bộ và 5 volume riêng. Mount source inbox nằm trong DataFlow với RW=false. Bốn bind repositories và staging nằm dưới thư mục probe. Quyền hiệu lực trong container **NOT_RUN**. |
| Startup và native publish | NiFi sẵn sàng, kiểm configured binding lẫn listener | Startup **NOT_RUN** lượt này. `HostConfig.PortBindings` còn `127.0.0.1:18443` → 8443, cổng chính và fallback không có listener hoặc xung đột Docker publish. Lượt 23:09 từng có `NetworkSettings.Ports={"8443/tcp":[]}` khi chạy và `ECONNREFUSED` trên Windows. **NATIVE_PUBLISH_BLOCKED** theo lượt lịch sử. Dữ liệu chưa tách được riêng ảnh hưởng của `Internal=true` và lớp forward port Docker Desktop. |
| TLS relay, HTTPS và trust | Chỉ Windows loopback → TCP byte relay qua đúng container → TLS NiFi 8443 | **NOT_RUN**. Đã rà driver cho byte forwarding, xác minh TLS/hostname và shutdown, không mở socket trong phiên này. Tham khảo khác biệt giữa network nội bộ và gateway modes. [Compose networks](https://docs.docker.com/reference/compose-file/networks/#internal), [Docker port publishing](https://docs.docker.com/engine/network/port-publishing/#gateway-modes). |
| Runtime JRE/NAR và catalog | Version, UID/GID, required components và descriptors | **NOT_RUN**. Image cache và manifest đã xác minh ở preflight. |
| Mount và fixture | Đọc inbox/fixture, inbox từ chối ghi, canary repo thành công | **NOT_RUN** cho quyền hiệu lực. Host kiểm lại Journal 1.280 byte, 11 records và Task 3.517 byte, 9 records theo bằng chứng fixture trước. Hai SHA-256 và UTC mtime khớp Runtime 2309. |
| ACK stub, InvokeHTTP 4.096/4.097 và negative ACK | Private endpoint, capture byte thực, guard/routing và quan sát Original | **NOT_RUN**. Không chạy stub, không tạo flow, không gửi request. |
| Stop/cleanup | Chỉ dọn probe được sở hữu | **PASS trạng thái kế thừa**. Inspect cuối exit 0, container ID `0bdec403029173a2afd20ea0db756a8e86c18d79156ff1cd03197033b18e257c` `exited`, exit 0, OOM=false, restart 0. StartedAt/FinishedAt vẫn thuộc lượt 23:09:13–23:11:33 ngày 24/12. Network có 0 endpoint hoạt động. Phiên này không tạo resource cần dọn. |
| Bảo toàn 8080 | So listener/mapping trước và sau | **PASS trong phạm vi quan sát**. `docker ps --filter publish=8080` và `netstat.exe -ano -p tcp` exit 0 ở hai đầu phiên. Không có mapping hoặc listener ở 8080. Không có HTTP request, restart, mutation ngoài DataFlow hoặc truy cập AI worktree. Không có bằng chứng xác nhận AI đang phục vụ. |

Đã rà `run.mjs`, `tls-relay.py`, `flow.mjs`, ACK stub/test và log JSON lịch sử tại `runtime/target/g1b-fix02-run/`. Driver cũ dùng ngưỡng khoảng 5,39 GiB và chưa hiện thực guard riêng trước lúc mở mỗi helper. Trước lượt runtime tiếp theo, cần đồng bộ driver với ngưỡng 6,00 GiB, xác minh ngân sách trước relay/stub và rà các ACK âm còn thiếu theo P01/P05. Thực hiện lại preflight ba mẫu và kiểm tiếp TLS qua relay diagnostic khi đủ RAM. Kết quả relay, nếu đạt, sẽ được ghi riêng với native publish.

Đối chiếu SHA-256 trên inventory 145 tệp. Hai hồ sơ G1B là tệp sửa trong lượt này. Compose gốc, driver, source, producer, fixture, backend, frontend, đặc tả, kế hoạch, ZIP và HTML giữ nguyên. Giữ container, network, volume và image kế thừa. Runtime RAM thấp nhất, RAM lúc relay/stub, container peak và teardown của một lượt start mới đều **NOT_RUN**. T005, G1B, G1, Gate 0 và Gate A prerequisite giữ **PARTIAL**. T006 **PASS**. Gate A đầy đủ và Gate B–E **NOT_RUN**. G2A **PASS**, G2B **PARTIAL**, G2C và G3 **NOT_STARTED**. Actual effort **UNKNOWN**.

## G1B-FIX02 Driver and TLS

24/12/2026 (+07:00). Phạm vi DF-G1-T005. Driver, flow và stub thay đổi dưới `runtime/target/g1b-fix02-run/`. Thêm `ack-cases.mjs` trong cùng thư mục Git ignore. Không đổi Compose gốc, topology, giới hạn 2 GiB RAM/2 CPU, heap 1 GiB hoặc trust store máy.

| Lượt | Kết quả |
|---|---|
| Ba mẫu từ 23:30:55 | 6.276.947.968 / 6.281.490.432 / 6.604.124.160 byte. Driver exit 1 vì mẫu thấp nhất thiếu 158 MiB so với 6 GiB. Không staging hoặc start. |
| Ba mẫu từ 23:31:46 | Đạt 6 GiB nhưng bộ đọc `free -b` lỗi regex. Driver exit 1 trước start. Đối chiếu định dạng thực và sửa regex. |
| Ba mẫu từ 23:32:43 | 6.643.159.040 / 6.670.823.424 / 6.565.609.472 byte. Guard Windows và Docker VM đạt. Ngay trước start, Windows còn 6.589.460.480 byte (6,14 GiB). |

| Hạng mục | Kết quả runtime |
|---|---|
| Image và startup | Docker start exit 0 trên container `0bdec403029173a2afd20ea0db756a8e86c18d79156ff1cd03197033b18e257c`, manifest NiFi 2.13.0 Linux amd64 đã pin. StartedAt 23:33:04. Giữ internal network. |
| TLS | Native port binding hiệu lực rỗng. Relay bind tại `127.0.0.1:18443`, chuyển byte đến 8443 trong container. Trust chỉ trong probe. SAN DNS `localhost` và IP `127.0.0.1`. Fingerprint chứng chỉ/peer đều là `06:31:72:9C:E1:64:DF:65:8C:FF:96:81:A1:AE:04:7A:CC:32:DB:87:34:D9:FD:CA:7D:D6:3F:69:09:36:6A:8D`. Chứng chỉ hết hạn 26/12/2026 16:09:13 UTC. Đăng nhập HTTP 201, `GET /nifi-api/flow/about` HTTP 200 và version 2.13.0. **TLS_RELAY_VERIFIED**, **NATIVE_PUBLISH_BLOCKED**. |
| JRE và NAR | `java -version` exit 0, OpenJDK `21.0.13.1+5-LTS`. UID/GID **1000/1000**. Lệnh kiểm `lib/*.nar` ghi 120 tệp. Catalog processor/controller service và descriptor chưa được truy vấn trong lượt đã chạy. |
| Mount/repository | Hai SHA-256 của fixture trong container khớp host. Write canary vào inbox bị từ chối bảo vệ read-only (`EROFS`). Bốn canary tại FlowFile, content, provenance, state đều đọc/ghi được và đã dọn. Content archive 3 giờ/90%, provenance cấu hình 30 ngày/10 GB. |
| ACK và cgroup | Windows còn 3.985.715.200 byte trước stub. `memory.current` là 2.135.920.640 byte, còn 11.563.008 byte dưới cap tính thô, thiếu ngân sách helper 32 MiB. Driver exit 1 và chưa mở stub. ACK 4.096/4.097 và các ca âm **NOT_RUN** trên InvokeHTTP. |
| Dừng | `docker stop --time 15 <ID>` exit 0. FinishedAt 23:34:31, `exited`, 0, `OOMKilled=false`, restart 0. Cổng 8080, 18443, 18444 không còn listener khi xác minh sau. |

Windows trước relay 5.023.043.584 byte, lúc HTTPS ready 4.150.878.208 byte, thấp nhất 3.985.715.200 byte, ngay sau stop 4.027.285.504 byte. `docker stats --no-stream` tại readiness ghi 1,245 GiB/2 GiB và 2,05% CPU, không phải số đo đỉnh. Lượt runtime lưu trong `evidence-resume-2026-12-24T16-32-43-064Z-79580a69.json` dưới staging. Driver ghi từng exit code, mẫu RAM và REST path/status, không lưu mật khẩu hoặc token.

### Hiệu chỉnh sau lượt runtime

Driver dùng ngưỡng tối thiểu 6,00 GiB trên mẫu thấp nhất của ba mẫu cách nhau 10 giây, đo ngay trước start và kiểm ngân sách Windows/cgroup riêng trước relay và trước stub. Với cgroup v2, ghi riêng `memory.current`, `inactive_file`, swap và OOM events. Phần file cache có thể tính vào dư địa helper bị giới hạn ở mức thấp hơn giữa một nửa `inactive_file` và 128 MiB. Giới hạn container, reserve host và ngân sách helper được giữ. Docker CLI cũng phân biệt file cache trong số đo memory usage. [Docker stats](https://docs.docker.com/reference/cli/docker/container/stats/#description), [Linux cgroup v2](https://docs.kernel.org/admin-guide/cgroup-v2.html).

Chuyển kiểm catalog và descriptors lên trước khởi động ACK stub. Bổ sung ACK schema manifest synthetic, valid 4.096, invalid 4.097 giữ cùng prefix, BOM, UTF-8 bị cắt, sai schema và chunked. Giữ ca UTF-8, media, gzip, method/path từ stub có sẵn. `node --check` và các phép kiểm logic cho 7 fixture cùng prefix byte thành công. Stub Python cập nhật còn chờ chạy với InvokeHTTP. Driver cuối chưa chạy qua các bước cgroup/catalog mới vì mẫu Windows lúc 23:35:47 chỉ còn 5.294.288.896 byte (4,93 GiB). Không đổi ngưỡng để chạy lại.

Các quan sát Docker publish/listener 8080 trước và sau trống. Không gọi 8080, truy cập AI worktree, thay tài nguyên ngoài scope, chạy MySQL hoặc restart Docker. Fixture giữ nguyên hash/size/mtime. **T005, G1B, G1, Gate 0 và Gate A prerequisite PARTIAL. T006 và G2A PASS. Gate A đầy đủ và Gate B–E NOT_RUN. G2B PARTIAL. G2C và G3 NOT_STARTED.** Actual effort UNKNOWN.

## G1B-FIX02 Catalog and ACK Queue

24/12/2026 (+07:00). DF-G1-T005. Driver lưu bằng chứng `dataflow/runtime/target/g1b-fix02-run/evidence-resume-2026-12-24T16-44-33-933Z-6f9125b4.json`. Chạy lại đúng container lịch sử, Compose gốc và internal network giữ nguyên.

| Hạng mục | Kết quả quan sát |
|---|---|
| RAM preflight | 6.737.772.544 / 6.761.115.648 / 6.781.313.024 byte trong ba mẫu 10 giây. Mẫu thấp nhất 6,27 GiB vượt 6,00 GiB. Trước start còn 6.757.367.808 byte. Docker VM khả dụng 7.330.967.552 byte. |
| Runtime và TLS | Start 23:44:55, NiFi 2.13.0, Java 21.0.13.1, 120 tệp NAR, UID/GID 1000/1000. Windows `127.0.0.1:18443` qua TCP relay, peer fingerprint khớp cert và SAN xác minh. Login HTTP 201. Native Docker publish vẫn rỗng. |
| Mount | Hai fixture đọc được trong container, SHA-256 khớp. Ghi canary vào inbox bị từ chối. Bốn repository canary đọc/ghi qua và dọn. |
| Catalog | `GET /nifi-api/flow/processor-types` và `GET /nifi-api/flow/controller-service-types` HTTP 200. Catalog có **294 processor / 128 controller service**. Tất cả 10 processor yêu cầu đều có phiên bản 2.13.0. Chín processor từ `nifi-standard-nar`. UpdateAttribute từ `nifi-update-attribute-nar`. |
| Controller service | CSVReader, JsonTreeReader và JsonRecordSetWriter từ `nifi-record-serialization-services-nar`. StandardSSLContextService từ `nifi-ssl-context-service-nar`. Bảy cache candidates, gồm MapCacheClientService và MapCacheServer từ `nifi-distributed-cache-services-nar`. Không enable cache. |
| Installed descriptors | InvokeHTTP có `Response Body Attribute Name`, `Response Body Attribute Size` và prefix header. Giá trị 4.097 được cấu hình qua REST. ListFile có `timestamps`, `entities`, `none`, entity state cache và time window. Có descriptor metadata của UpdateAttribute, EvaluateJsonPath, RouteOnAttribute và RetryFlowFile. Chưa kiểm listing, restart/state durability hoặc EL đầy đủ. |
| ACK endpoint | `docker exec -d <ID> python3 -B /dataflow/probe/ack-private.py` exit 0. Probe TCP nội bộ tại `127.0.0.1:18743` exit 0. Trước stub host còn 4.288.843.776 byte, `memory.current` 2.146.963.456 byte và `inactive_file` 729.137.152 byte, swap/OOM=0. Guard chỉ ghi nhận tối đa 128 MiB cache, giữ nguyên cap 2 GiB. |
| InvokeHTTP | `PUT /processors/{id}/run-status` cho GenerateFlowFile và InvokeHTTP đều HTTP 200. Lần chờ queue Original kết thúc `No new FlowFile in expected queue`, driver exit 1. **0 ca ACK runtime có bằng chứng capture**. Mốc log đo được cho thấy thứ tự schedule có thể chạy InvokeHTTP trước khi GenerateFlowFile xong. Chưa khẳng định nguyên nhân duy nhất. |
| Cleanup | ACK helper dừng exit 0. Relay đóng. `docker stop --time 15 <ID>` exit 0. FinishedAt 23:46:44, container exited 0, OOM false, restart 0. Giữ resource probe đã dừng. |

RAM Windows thấp nhất trong lượt là 4.223.606.784 byte (3,93 GiB), ngay sau stop 4.223.754.240 byte. Docker stats tại readiness ghi 1,247 GiB/2 GiB, CPU 14,89%. Cgroup `memory.peak` ghi 2.147.500.032 byte (có bao gồm cache). Không coi số Docker stats lúc readiness là mức đỉnh.

Sửa `dataflow/runtime/target/g1b-fix02-run/flow.mjs` để xác nhận FlowFile đã vào input queue rồi mới gọi InvokeHTTP, theo đúng UUID qua Original/No Retry và giữ các hàng đợi Failure/Retry/Response để chẩn đoán. `node --check` đạt. Bảy ca mô phỏng REST/queue trong bộ nhớ xác nhận thứ tự, UUID, kiểm byte và cleanup listing. Phép thử mô phỏng không thay capture trên NiFi thật. Lượt xác minh runtime bản sửa còn chờ Windows đạt ngưỡng ba mẫu 6,00 GiB. Mẫu sau sửa lúc 23:49:21 là 5.792.407.552 byte (5,39 GiB).

Sau probe, Docker filter 8080 và listener 8080/18443/18444/18743 đều trống. Không gọi HTTP 8080, truy cập AI worktree, sửa runtime ngoài probe, chạy MySQL hay đổi Git. Branch/HEAD, Git diff checks, source, Compose, fixture và tài nguyên probe đã xác minh phạm vi. **T005/G1B/G1/Gate 0/Gate A prerequisite PARTIAL. T006 và G2A PASS. Gate A đầy đủ và Gate B–E NOT_RUN. G2B PARTIAL. G2C và G3 NOT_STARTED.** Actual effort UNKNOWN.

## G1B-FIX02 ACK Preflight 2354

24/12/2026 (+07:00). Chỉ tiếp tục DF-G1-T005 từ [lượt catalog và ACK queue](#g1b-fix02-catalog-and-ack-queue). Đọc driver đã sửa và đối chiếu các ca F01 với P01/P05/S09/S14 và ma trận P11. `node --check` cho `run.mjs` và `flow.mjs` exit 0. Driver và flow giữ nguyên trong lượt này.

| Host RAM sau khi Docker Linux Engine hoạt động | Available byte | GiB | MemoryLoad |
|---|---:|---:|---:|
| 23:54:35 | 4.711.931.904 | 4,388 | 72% |
| 23:54:45 | 4.757.798.912 | 4,431 | 71% |
| 23:54:55 | 4.774.473.728 | 4,447 | 71% |

`GlobalMemoryStatusEx` cho 16.849.293.312 byte RAM tổng. Dự trù **5,388 GiB** gồm 20% RAM host, cap NiFi 2 GiB và 0,25 GiB cho relay/stub/client. Ngưỡng screening điều khiển startup vẫn **6,00 GiB**. Mẫu thấp nhất thiếu **1.730.519.040 byte, khoảng 1,612 GiB**. Docker WSL `free -b` exit 0, khả dụng 7.314.862.080 byte và swap đang dùng 0. Phép đo RAM Windows chặn startup trước mọi thao tác runtime.

| Kiểm tra | Bằng chứng |
|---|---|
| Workspace | Worktree DataFlow, branch `feature/utb-dataflow`, HEAD `e5b2cc25ab62a050882fee15291412c9a5ab6f0f`. Git status chỉ đọc và hai lệnh `diff --check` exit 0. |
| Engine và image | Với config probe riêng và endpoint Linux, `docker version` và `docker image inspect --platform=linux/amd64 apache/nifi:2.13.0` exit 0. Engine 29.5.3 Linux amd64, OCI index và manifest platform khớp checkpoint. |
| Ownership và giới hạn | `docker ps -a` lọc project/service, `docker inspect`, `docker network inspect` và `docker volume ls` exit 0. Đúng container lịch sử, network `Internal=true`, 0 endpoint hoạt động, 5 volume đúng label. Cap 2.147.483.648 byte/2 CPU, privileged=false, restart policy no. Heap 1 GiB và Compose được giữ. |
| Bảo toàn 8080 và probe | Trước/sau, `docker ps --filter publish=8080` và `netstat.exe -ano -p tcp` exit 0, không có mapping/listener 8080. Cổng 18443/18444/18743 cũng có 0 listener. Container `exited`, exit 0, OOM=false, restart count 0 và StartedAt/FinishedAt vẫn thuộc lượt 23:44:55–23:46:44. Hai fixture chính giữ hash/size/mtime. |

**Runtime NOT_RUN** ở lượt này. Chưa chạy kiểm nhanh HTTPS/ACK stub, telemetry request/bulletin hoặc trình tự FlowFile chờ input trước InvokeHTTP. Không có bằng chứng mới về capture 4.096 / 4.097 byte, UUID/lineage, routing hoặc các ca âm. Đã rà ca whitespace dư, prefix JSON hợp lệ + suffix, field bị cắt, UTF-8, thiếu Content-Length, chunked và malformed schema. Các ca retry sau backend commit thuộc phạm vi tích hợp sau của P11/S14. Không dùng ca mock để đánh PASS.

Hai hồ sơ G1B là thay đổi duy nhất trong inventory 145 tệp. Không thao tác container, MySQL, WSL shutdown, Docker restart, AI worktree, HTTP 8080 hoặc Git mutation. **T005/G1B/G1/Gate 0/Gate A prerequisite PARTIAL. T006/G2A PASS. Gate A đầy đủ và Gate B–E NOT_RUN. G2B PARTIAL. G2C/G3 NOT_STARTED.** Actual effort UNKNOWN.

## G1B-FIX02 Low Memory Resume

### 5.50 GiB Screening · Real InvokeHTTP ACK Verification · 25/12/2026

#### Phạm vi và điều kiện mới

Theo chỉ thị Low Memory Mode của chủ dự án, screening riêng cho G1B-FIX02 chuyển từ 6,00 xuống **5,50 GiB = 5.905.580.032 byte**. Giữ host reserve 20%, NiFi heap 1 GiB, container cap 2 GiB, CPU 2 và internal network. Không đổi DF-NFR-009, baseline G0.4C, acceptance criteria hoặc evidence lịch sử.

| Thành phần dự trù | Byte |
|---|---:|
| Host reserve, 20% của 16.849.293.312 byte | 3.369.858.662,4 |
| NiFi container, đã bao gồm heap | 2.147.483.648 |
| Relay / ACK stub / client | 100.663.296 / 33.554.432 / 134.217.728 |
| Phần đệm overhead bổ sung, dự trù bảo thủ | 67.108.864 |
| Dynamic budget | 5.852.886.630,4, tương đương 5,4509 GiB |
| Effective start threshold | max(5,50 GiB, dynamic budget) = **5.905.580.032 byte** |

64 MiB overhead là khoản dự trù chưa benchmark riêng. Docker VM đã hoạt động khi lấy mẫu Windows. Không cộng thêm heap hoặc tổng VM vào ngân sách host. Guard dùng byte gốc, ba mẫu cách nhau 10 giây, kiểm lại ngay trước start. Khi thiếu RAM, lấy mẫu 15 giây trong tối đa ba phút. Guard helper chỉ dùng phần gia tăng khi NiFi đang chạy.

#### Runtime và nguyên nhân lỗi cụ thể

Worktree và Git root DataFlow, branch `feature/utb-dataflow`, HEAD `e5b2cc25ab62a050882fee15291412c9a5ab6f0f` đúng checkpoint. Docker Linux Engine 29.5.3. NiFi giữ OCI index `sha256:bc4f695c6ae29c51b68062a16463fb4f6c93ccac8609e774d5097af0be034672` và Linux amd64 manifest `sha256:2a5dfd6edfe780ac2cfce75db5532edc988f0e566f17fa9e426c37a79284003c`. Tái sử dụng đúng container `0bdec403029173a2afd20ea0db756a8e86c18d79156ff1cd03197033b18e257c`. Kiểm labels, limits, actual mounts và ownership trước start. Evidence JRE/NAR/catalog/mount cũ được tham chiếu, không chạy lại inventory.

| Mốc Windows host (+07:00) | Available byte | GiB |
|---|---:|---:|
| Preflight 17:21:10 | 6.752.333.824 | 6,289 |
| Preflight 17:21:20 | 6.808.924.160 | 6,341 |
| Preflight 17:21:30 | 6.809.698.304 | 6,342 |
| Ngay trước start, 17:21:31 | 6.782.431.232 | 6,317 |
| Trước relay | 5.230.374.912 | 4,871 |
| HTTPS ready | 4.416.065.536 | 4,113 |
| Trước ACK stub | 4.371.652.608 | 4,071 |
| Mẫu thấp nhất đã ghi trong lượt runtime, khi cleanup | 4.283.895.808 | 3,990 |

Ổ C:/D: trước lượt còn 28.305.424.384 / 180.252.188.672 byte, vượt 10 GiB. Docker stats tại readiness là 1,255 GiB/2 GiB và 1,61% CPU. Sáu mẫu cgroup/CPU ghi không swap hoặc OOM. Peak cgroup là 2.147.495.936 byte, có gồm file cache. CPU Windows cao nhất trong các mẫu ghi được là 12,33%. Đây là mức đỉnh quan sát qua phép đo, không phải benchmark 20 phút của DF-NFR-009.

- NiFi start lúc **17:21:31**, HTTPS login 201, `GET /nifi-api/flow/about` 200, version 2.13.0. Relay bind `127.0.0.1:18443`, peer fingerprint/SAN khớp chứng chỉ probe. Native Docker publish vẫn rỗng.
- Stub private lắng nghe `127.0.0.1:18743`. Với C-F01-01 mode MANIFEST_CHECK, driver chờ được FlowFile UUID `03539bae-cc32-4e65-a0ca-4a024b99f78c` ở input, 28 byte, SHA-256 `75c5f73bdca28974208cb6b0cdc16b3faadc31089938be08ea5025801b54e37d`.
- InvokeHTTP đang STOPPED/`INVALID`. Validation error thực tế là `Response Redirects Enabled` có giá trị `false`, trong khi descriptor chỉ cho `True, False`. **Chưa schedule HTTP request**, stub observations rỗng. Hàng đợi Input có đúng FlowFile trên. Original, Response, Retry, No Retry và Failure đều rỗng. Bulletin của bốn processor probe rỗng. Provenance request/response chưa phát sinh để truy vết.
- Không quy lỗi cấu hình này thành nguyên nhân duy nhất của timeout ở các lượt lịch sử. Bản sửa chờ input đã có bằng chứng runtime thành công ở lượt này.
- Bốn processor diagnostic đã về STOPPED. Stub dừng exit 0, relay đóng và NiFi stop exit 0 lúc **17:22:42**, OOMKilled=false, restart count 0.

#### Bản sửa và lượt kiểm lại

`flow.mjs` dùng `False` đúng descriptor và chuẩn hóa các enum theo `allowableValues`. Flow probe tối thiểu gồm GenerateFlowFile → InvokeHTTP → RouteOnAttribute → sink đang dừng. Guard MANIFEST được NiFi đánh VALID trong lượt chạy nhưng chưa có FlowFile qua guard. Guard dùng schema/identity ASCII chặt, media/charset/encoding, giới hạn 1..4.096, capture 4.097. Chuẩn bị cả MANIFEST_CHECK và CHUNK. Không có business write, receipt hoặc backend/MySQL effect.

30 fixture (15 mỗi mode) gồm ACK dưới limit, đúng 4.096, 4.097, prefix + whitespace, prefix + invalid suffix, field bị cắt, UTF-8 boundary, thiếu Content-Length, chunked, sai schema, BOM, non-ASCII, sai media, sai charset và gzip. `ack-private.py` ghi timestamp/correlation/request count/body byte count trong tệp tạm của container. Driver theo cùng UUID, hash Original và phân biệt Response UUID. `node --check` và kiểm logic cục bộ 30 fixture đều exit 0. **Đó là bằng chứng logic cục bộ.**

Sau sửa, driver chạy lại ba mẫu và đợi tối đa ba phút. Các mẫu từ 17:23:12 đến 17:26:17 đều dưới 5.905.580.032 byte. Ba mẫu cuối là **5.473.673.216 / 5.486.063.616 / 5.530.800.128 byte**. Mẫu thấp nhất của cửa sổ này thiếu **431.906.816 byte = 411,9 MiB**. Lượt kiểm lại exit 1 tại guard, chưa start NiFi. Bản cuối có thêm bảo vệ callback monitoring đang chạy khi cleanup bắt đầu. Bản cuối chưa có runtime sau sửa enum.

| Ca kiểm | Mode | Expected | Actual | Status |
|---|---|---|---|---|
| ACK dưới 4.096, C-F01-01 | MANIFEST_CHECK | HTTP/capture/guard accept | FlowFile input verified, InvokeHTTP INVALID trước HTTP | BLOCKED_CONFIGURATION; correction runtime pending |
| ACK dưới 4.096, C-F01-01 | CHUNK | Accept | Chưa chạy | NOT_RUN |
| ACK đúng 4.096, C-F01-02 | Cả hai | Full capture, accept, Original giữ hash | Chưa chạy | NOT_RUN |
| ACK 4.097, C-F01-03 | Cả hai | Reject oversize | Chưa chạy | NOT_RUN |
| Prefix + whitespace, C-F01-04 | Cả hai | Reject length trước trim | Chưa chạy | NOT_RUN |
| Prefix + invalid suffix, C-F01-05 | Cả hai | Reject, không nhận JSON prefix | Chưa chạy | NOT_RUN |
| C-F01-06/07/08/09/12/13 và ca media/encoding/BOM | Theo mode áp dụng | Kết quả theo fixture | Logic local qua, capture/routing NiFi chưa chạy | NOT_RUN runtime |
| C-F01-10/11 | Backend commit/replay | Durable effects và replay có bằng chứng | Ngoài dependency G1B standalone | NOT_RUN |

HTTP_TRANSPORT_VERIFIED, NIFI_CAPTURE_VERIFIED, NIFI_ACK_GUARD_VERIFIED và ORIGINAL_PRESERVED end-to-end còn chờ. Chỉ ACK_STUB readiness và Original tại **input** có bằng chứng trong lượt này. BUSINESS_TRANSACTION_NOT_RUN áp dụng toàn bộ.

#### Lệnh và artifacts

Các lệnh Docker dùng `--config=dataflow/runtime/.g1b-docker-config` và `--host=npipe:////./pipe/dockerDesktopLinuxEngine`.

| Lệnh/thao tác | Kết quả |
|---|---|
| Git root/branch/HEAD/status; diff --check và diff --cached --check | Exit 0. |
| `node --check` cho run.mjs, flow.mjs và ack-cases.mjs | Exit 0. |
| Kiểm 30 fixture bằng Node trong bộ nhớ | Exit 0, hai mode và boundary prefix đúng. |
| `node --max-old-space-size=64 dataflow/runtime/target/g1b-fix02-run/run.mjs`, lượt đầu | Exit 1 sau thu diagnostic và stop, do InvokeHTTP INVALID. |
| Cùng lệnh, lượt sau sửa | Exit 1 tại RAM guard sau chờ có giới hạn. |
| `docker start <verified-ID>`, launch stub, stop stub, `docker stop --time 15 <verified-ID>` | Exit 0 từng thao tác trong JSON. |
| Docker version/inspect/network, netstat và WSL free -b cuối phiên | Exit 0. |

Evidence JSON riêng theo lượt trong `dataflow/runtime/target/g1b-fix02-run/`.

- `evidence-resume-2026-12-25T10-21-09-379Z-37107d44.json` lưu preflight, TLS, helper budget, input, invalid descriptor, queue/bulletin, monitoring và cleanup.
- `evidence-resume-2026-12-25T10-23-11-284Z-e5f40325.json` lưu chờ RAM và quyết định không start.
- Backup bốn probe files trước sửa tại `before-low-memory-20261225-171556/`.
- MODIFY probe `run.mjs`, `flow.mjs`, `ack-cases.mjs`, `ack-private.py` và hai hồ sơ G1B. Tạo fixture/evidence/backup riêng trong vùng probe ignored.
- Giữ container, internal network, volume và image cache kế thừa.

#### Cleanup và bảo toàn

Kiểm sau cleanup lúc 17:27 cho NiFi exited 0, không OOM/restart. Network internal có 0 endpoint hoạt động, không container Docker nào đang chạy, không listener ở 8080/18443/18444/18743. Hai tệp credential synthetic tạm đã dọn. Windows khả dụng **5.689.790.464 byte (5,299 GiB)**, thấp hơn screening 215.789.568 byte (205,8 MiB). Docker WSL khả dụng 7.255.351.296 byte, swap dùng 0, Engine vẫn hoạt động. Kiểm lại trước khi chốt lúc **17:29:12**, Windows còn **5.618.524.160 byte (5,233 GiB)**, thiếu **287.055.872 byte (273,8 MiB)** so với screening.

Metadata của **cả năm container AI** và ba named volume được bảo vệ khớp trước/sau, gồm ID/image/state/StartedAt/FinishedAt/restart/mount. Backend và MySQL vẫn exit **137 lịch sử**, frontend/scanner/Mailpit exit 0, OOM=false và restart 0. Không start/stop/restart container AI, truy cập source/Git AI, dữ liệu DB, HTTP 8080, credential thật, hoặc thay network/volume AI.

Kiểm SHA-256 và status với inventory **143 tệp** của phiên này. Ngoài hai hồ sơ G1B, các tệp thuộc inventory khớp đầu phiên. Hai fixture gốc giữ byte/hash/mtime. Không đổi Compose gốc, source backend/frontend, producer, đặc tả, kế hoạch, ZIP hoặc HTML. Phạm vi fingerprint này có danh sách lựa chọn riêng, khác số lượng 145 của các phiên lịch sử. Không có Git mutation, MySQL/UTBridora runtime, build ứng dụng, pull image hoặc deploy.

**Trạng thái cuối.** DF-G1-T005/G1B-FIX02/G1B/G1 **PARTIAL**. DF-G1-T006 và G2A **PASS**. Gate 0 và Gate A prerequisite **PARTIAL**. Gate A đầy đủ và Gate B–E **NOT_RUN**. G2B **PARTIAL**, G2C/G3 **NOT_STARTED**. Actual effort **UNKNOWN**. Remaining work là chạy lại InvokeHTTP sau sửa descriptor khi RAM đủ 5,50 GiB, hoàn thành 30 ca ACK trên NiFi thật và đối chiếu acceptance T005. Việc sửa cấu hình driver chưa thay kết quả runtime của các ca này.

## G1B-FIX02 InvokeHTTP Descriptor Fix Verification

### Kết quả hiện hành · 25/12/2026

**DF-G1-T005 PASS trong phạm vi prerequisite probe. G1B-FIX02 và G1B PASS.** Lượt mới chạy 17:37–17:41 (+07:00), runner exit 0. Đủ **30/30 fixture NiFi runtime PASS**, gồm 15 MANIFEST_CHECK và 15 CHUNK. Có 8 ACK được chấp nhận, 22 ACK bị từ chối đúng kỳ vọng, 0 FAIL, 0 BLOCKED và 0 NOT_RUN trong tập 30 fixture. Các kết quả PARTIAL/NOT_RUN ở mục lịch sử được giữ nguyên theo thời điểm.

Workspace, branch và HEAD khớp checkpoint. Dùng lại image, container, internal network, volume, TLS relay và bằng chứng JRE/NAR/catalog/mount đã đạt. Không chạy lại inventory catalog, producer, Maven hay application tests. Đối chiếu P01/P03/P05/P09/P10/P11, S09/S14 và acceptance G1B đã giao. Baseline 82 task, 100 cạnh, 164 giờ estimate, target 100 giờ giữ nguyên. Actual effort UNKNOWN.

### Descriptor, effective configuration và điều kiện trước input

Driver đối chiếu tên và giá trị với descriptor installed, lấy canonical value từ `allowableValues`. Giá trị boolean false được ánh xạ thành `False` cho Response Redirects Enabled. Không áp dụng một kiểu viết hoa chung cho các property boolean khác.

| Property | Effective value đã đọc lại |
|---|---|
| Response Redirects Enabled | `False`; allowable values `True, False` |
| Response Body Attribute Name / Size | `df.receipt` / `4097` |
| Response Generation Required | `false`; allowable values `true, false` |
| HTTP Method / URL | POST; `http://127.0.0.1:18743/g1b-ack/{mode}/{fixture}` trong container |
| Connection Timeout / Socket Read Timeout | 3 sec / 5 sec |
| Socket Write Timeout / Socket Idle Timeout | Default installed 15 secs / 5 mins; mỗi request driver vẫn có giới hạn riêng |
| Response Header Request Attributes Enabled / Prefix | `true` / `df.http.` |
| Accept-Encoding / correlation header | `identity` / UUID riêng từng request |
| RouteOnAttribute | Một property accepted và unmatched; schema/identity theo từng mode, ASCII, media, charset, encoding, length trước trim |

JSON lưu **30 configuration proofs**, mỗi proof có bốn processor STOPPED/VALID, validation errors rỗng và mọi relationship có connection hoặc auto-termination trước khi seed. Snapshot đầu có 7/38/2/4 descriptors của GenerateFlowFile/InvokeHTTP/RouteOnAttribute/UpdateAttribute. Có **0 controller-service reference** trong diagnostic flow. Sự hiện diện của SSL Context Service và record services dùng evidence catalog kế thừa; không gọi đây là kiểm thử enable từng service.

Chỉ sau kiểm tra toàn bộ cấu hình mới RUN_ONCE source, đợi input queue đúng một UUID, đọc content/hash, rồi RUN_ONCE InvokeHTTP. Mỗi fixture có đúng một request trong ACK stub theo correlation, HTTP 200 thực tế, df.receipt, header echo và Original cùng UUID. Nội dung Original là marker synthetic 28 byte, SHA-256 `75c5f73bdca28974208cb6b0cdc16b3faadc31089938be08ea5025801b54e37d` trước/sau. POST diagnostic không gửi body nghiệp vụ. FlowFile tiếp tục qua guard và được tìm trong terminal queue đúng kỳ vọng. Sink luôn dừng.

Bản sửa enum đã **RUNTIME_VERIFIED**. Không gặp INVALID mới hoặc lỗi driver trong lượt này. Cơ chế sửa lại diagnostic trong cùng NiFi session có tối đa ba lượt và cửa sổ điều khiển 120 giây, không được kích hoạt. Không restart NiFi giữa các fixture. Truy vết 30 ca thành công dùng UUID/correlation/hash và queue; không ghi nhận một provenance-query capture mới cho cả 30 ca, không suy từ đó rằng toàn bộ business lineage đã được nghiệm thu.

### Bảng 30 fixture thực tế

Wire bytes là số byte HTTP entity body stub ghi, không gồm header/chunk framing. Captured bytes dưới đây là byte UTF-8 **sau khi attribute df.receipt được decode và encode lại**, cần đọc cùng ghi chú UTF-8/gzip sau bảng. Status PASS cho ca REJECT nghĩa là guard thực sự từ chối đúng kỳ vọng.

| Test ID | Mode | Wire bytes | Captured bytes* | HTTP status | Relationship | Guard decision | Expected | Actual | Status |
|---|---|---:|---:|---:|---|---|---|---|---|
| C-F01-01 | MANIFEST_CHECK | 181 | 181 | 200 | Original → GuardAccept | ACCEPT | ACCEPT | ACCEPT; Original giữ hash | PASS |
| C-F01-02 | MANIFEST_CHECK | 4096 | 4096 | 200 | Original → GuardAccept | ACCEPT | ACCEPT | ACCEPT; Original giữ hash | PASS |
| C-F01-03 | MANIFEST_CHECK | 4097 | 4097 | 200 | Original → GuardReject | REJECT | REJECT | LENGTH; Original giữ hash | PASS |
| C-F01-04 | MANIFEST_CHECK | 4097 | 4097 | 200 | Original → GuardReject | REJECT | REJECT | LENGTH; Original giữ hash | PASS |
| C-F01-05 | MANIFEST_CHECK | 4097 | 4097 | 200 | Original → GuardReject | REJECT | REJECT | LENGTH; Original giữ hash | PASS |
| C-F01-06 | MANIFEST_CHECK | 173 | 173 | 200 | Original → GuardReject | REJECT | REJECT | SCHEMA_OR_BINDING; Original giữ hash | PASS |
| C-F01-07 | MANIFEST_CHECK | 4098 | 4099 | 200 | Original → GuardReject | REJECT | REJECT | NON_ASCII; Original giữ hash | PASS |
| C-F01-08 | MANIFEST_CHECK | 181 | 181 | 200 | Original → GuardAccept | ACCEPT | ACCEPT | ACCEPT; Original giữ hash | PASS |
| C-F01-09 | MANIFEST_CHECK | 181 | 181 | 200 | Original → GuardAccept | ACCEPT | ACCEPT | ACCEPT; Original giữ hash | PASS |
| C-F01-12 | MANIFEST_CHECK | 183 | 183 | 200 | Original → GuardReject | REJECT | REJECT | SCHEMA_OR_BINDING; Original giữ hash | PASS |
| BOM | MANIFEST_CHECK | 184 | 184 | 200 | Original → GuardReject | REJECT | REJECT | NON_ASCII; Original giữ hash | PASS |
| NON_ASCII | MANIFEST_CHECK | 169 | 169 | 200 | Original → GuardReject | REJECT | REJECT | NON_ASCII; Original giữ hash | PASS |
| MEDIA | MANIFEST_CHECK | 181 | 181 | 200 | Original → GuardReject | REJECT | REJECT | MEDIA_TYPE; Original giữ hash | PASS |
| CHARSET | MANIFEST_CHECK | 181 | 181 | 200 | Original → GuardReject | REJECT | REJECT | MEDIA_TYPE; Original giữ hash | PASS |
| ENCODING_GZIP | MANIFEST_CHECK | 136 | 216 | 200 | Original → GuardReject | REJECT | REJECT | CONTENT_ENCODING; Original giữ hash | PASS |
| C-F01-01 | CHUNK | 330 | 330 | 200 | Original → GuardAccept | ACCEPT | ACCEPT | ACCEPT; Original giữ hash | PASS |
| C-F01-02 | CHUNK | 4096 | 4096 | 200 | Original → GuardAccept | ACCEPT | ACCEPT | ACCEPT; Original giữ hash | PASS |
| C-F01-03 | CHUNK | 4097 | 4097 | 200 | Original → GuardReject | REJECT | REJECT | LENGTH; Original giữ hash | PASS |
| C-F01-04 | CHUNK | 4097 | 4097 | 200 | Original → GuardReject | REJECT | REJECT | LENGTH; Original giữ hash | PASS |
| C-F01-05 | CHUNK | 4097 | 4097 | 200 | Original → GuardReject | REJECT | REJECT | LENGTH; Original giữ hash | PASS |
| C-F01-06 | CHUNK | 322 | 322 | 200 | Original → GuardReject | REJECT | REJECT | SCHEMA_OR_BINDING; Original giữ hash | PASS |
| C-F01-07 | CHUNK | 4098 | 4099 | 200 | Original → GuardReject | REJECT | REJECT | NON_ASCII; Original giữ hash | PASS |
| C-F01-08 | CHUNK | 330 | 330 | 200 | Original → GuardAccept | ACCEPT | ACCEPT | ACCEPT; Original giữ hash | PASS |
| C-F01-09 | CHUNK | 330 | 330 | 200 | Original → GuardAccept | ACCEPT | ACCEPT | ACCEPT; Original giữ hash | PASS |
| C-F01-13 | CHUNK | 332 | 332 | 200 | Original → GuardReject | REJECT | REJECT | SCHEMA_OR_BINDING; Original giữ hash | PASS |
| BOM | CHUNK | 333 | 333 | 200 | Original → GuardReject | REJECT | REJECT | NON_ASCII; Original giữ hash | PASS |
| NON_ASCII | CHUNK | 327 | 327 | 200 | Original → GuardReject | REJECT | REJECT | NON_ASCII; Original giữ hash | PASS |
| MEDIA | CHUNK | 330 | 330 | 200 | Original → GuardReject | REJECT | REJECT | MEDIA_TYPE; Original giữ hash | PASS |
| CHARSET | CHUNK | 330 | 330 | 200 | Original → GuardReject | REJECT | REJECT | MEDIA_TYPE; Original giữ hash | PASS |
| ENCODING_GZIP | CHUNK | 179 | 315 | 200 | Original → GuardReject | REJECT | REJECT | CONTENT_ENCODING; Original giữ hash | PASS |

ACK ASCII đúng 4.096 byte được capture đầy đủ và chấp nhận ở cả hai mode. Ba ca oversize C-F01-03/04/05 mỗi mode đều capture 4.097 byte và bị từ chối dù 4.096 byte đầu là JSON hợp lệ. C-F01-04 giữ whitespace dư, không trim trước kiểm limit. Hai ca không Content-Length và hai ca chunked vẫn được đọc/kiểm nội dung, không dựa vào header length để quyết định.

C-F01-07 có wire 4.098 byte. Capture setting 4.097 cắt giữa ký tự UTF-8 hai byte, tạo replacement character khi decode. Attribute có 4.097 code units nhưng encode lại thành **4.099 byte**. Driver đối chiếu đúng kết quả decode của prefix 4.097 byte; guard từ chối non-ASCII. Các ca gzip có wire/captured-UTF8 lần lượt 136/216 và 179/315, phản ánh binary response thành text attribute, không phải byte body được bảo toàn. Guard từ chối Content-Encoding gzip. Vì vậy không dùng độ dài Java String/attribute làm chứng cứ raw-byte độc lập cho dữ liệu tùy ý. Với ACK được chấp nhận, schema chỉ cho ASCII nên code-unit length và UTF-8 byte length bằng nhau.

Mỗi dòng có đủ ACK_STUB_VERIFIED, HTTP_TRANSPORT_VERIFIED, NIFI_CAPTURE_VERIFIED, NIFI_ACK_GUARD_VERIFIED, ORIGINAL_PRESERVED và BUSINESS_TRANSACTION_NOT_RUN. Các fixture dùng identity synthetic cố định và schema flat chặt của probe. Bộ này chưa kiểm business DTO, authorization, transaction, receipt persistence, effect count hoặc concurrency. C-F01-10/11 ở hai mode, full DF-TC-069/070, retry/restart/retention, back pressure và listing/cache persistence vẫn **NOT_RUN**.

### RAM, CPU và cleanup

Screening giữ **5.905.580.032 byte = 5,50 GiB**. Dynamic budget tính lại gồm Windows reserve 20% là 3.369.858.662,4 byte, container 2.147.483.648, relay/stub/client 100.663.296/33.554.432/134.217.728 và overhead dự trù 67.108.864. Tổng dynamic budget 5.852.886.630,4 byte; effective threshold vẫn 5.905.580.032. Overhead 64 MiB là estimate bảo thủ, chưa benchmark riêng.

| Mốc/metric | Kết quả thực tế |
|---|---|
| Ba mẫu cách nhau 10 giây, 17:37:52 / 17:38:02 / 17:38:12 | 6.611.861.504 / 6.629.003.264 / 6.618.099.712 byte; thấp nhất 6,158 GiB |
| Ngay trước start, 17:38:13 | 6.596.263.936 byte / 6,143 GiB |
| Thấp nhất trong các mẫu running | 3.939.340.288 byte |
| Thấp nhất trong 40 mẫu driver, ngay sau stop 17:41:05 | 3.874.197.504 byte / 3,608 GiB |
| Mẫu đọc bổ sung lúc cleanup 17:41:03, thấp nhất trong các mẫu đã ghi | 3.846.045.696 byte / 3,582 GiB; cao hơn reserve 0,444 GiB; lưu trong safety JSON |
| Kiểm sau stop, 17:41:45 | 5.370.515.456 byte / 5,002 GiB |
| Telemetry | 40 mẫu host, RAM running khoảng 5 giây/lần; 15 mẫu cgroup/CPU/VM, một số chu kỳ kéo dài do lệnh Docker/WSL |
| Container cap / heap / CPU limit | 2 GiB / 1 GiB / 2 CPU, giữ nguyên |
| Cgroup memory.peak | 2.147.483.648 byte = 2 GiB, gồm file cache |
| inactive_file min–max đã đo | 663.547.904–1.001.021.440 byte |
| memory.events cuối | low=0, high=0, max=662, oom=0, oom_kill=0, oom_group_kill=0 |
| Swap container / Docker VM | 0 ở mọi mẫu |
| Host CPU cao nhất trong mẫu | 25,83% |
| Docker stats tại ready / sau ACK | 1.252GiB / 2GiB 7.48% / 1.378GiB / 2GiB 2.11% |
| NiFi stop, 17:41:04 | Exit 0; OOMKilled=false; restart count 0 |

`memory.events.max` cho thấy đã chạm giới hạn cgroup và có áp lực thu hồi bộ nhớ, không phải số lần OOM. Lượt này không bị RAM guard chặn, không có OOM/swap; không đủ cơ sở kết luận cấu hình luôn đủ RAM cho backend/MySQL hoặc benchmark DF-NFR-009. RAM sau stop lúc 17:41:45 chỉ 5,002 GiB, dưới screening cho một lần start mới. Mọi lần chạy tiếp vẫn cần ba mẫu và ngân sách mới.

Cả bốn processor đã STOPPED. ACK stub dừng exit 0 trước relay. Relay đóng và container dừng exit 0. Không còn listener ở 8080/18443/18444/18743. Hai synthetic credential files đã dọn. Giữ container, internal network với 0 endpoint, năm named volume và image cache kế thừa. Native Docker publish vẫn có giới hạn lịch sử; HTTPS được chứng minh qua TLS byte relay riêng, không tuyên bố đã sửa native publish.

### Artifacts và kiểm tra an toàn

- Runtime JSON [evidence-resume-2026-12-25T10-37-51-283Z-6566f48b.json](../../../runtime/target/g1b-fix02-run/evidence-resume-2026-12-25T10-37-51-283Z-6566f48b.json), SHA-256 `5483fce265215fc41c02207a7e51dfc138ac5af1aed96e6bfa5477319f7d6494`. Runner exit 0, 108 Docker checks đều exit 0.
- [Source baseline 143 tệp](../../../runtime/target/g1b-fix02-run/descriptor-verification-source-baseline.json), [metadata và cleanup sau probe](../../../runtime/target/g1b-fix02-run/descriptor-verification-final-safety.json). Những artifacts này nằm trong vùng Git ignore.
- Backup trước sửa driver tại `before-descriptor-verify-20261225-173639/`. Chỉ sửa `run.mjs`, `flow.mjs` trong probe và hai hồ sơ G1B. `ack-cases.mjs`, `ack-private.py` giữ nguyên SHA-256 so với đầu lượt.
- Đối chiếu SHA-256 143 tệp, Git root/branch/HEAD/status và diff checks. Ngoài hai hồ sơ G1B, inventory giữ hash; fixture nguồn giữ byte/hash/mtime. Không sửa application source, Compose, producer, đặc tả, kế hoạch, ZIP hoặc HTML.

Metadata cả năm AI container khớp trước/sau, ID/image/state/StartedAt/FinishedAt/restart/mount không đổi. Frontend/scanner/mailpit vẫn exit 0, backend/MySQL vẫn exit 137 lịch sử, không phải lỗi do probe. Ba named volume AI giữ tên, CreatedAt, driver và labels theo lượt kiểm metadata đối chiếu. Phép kiểm chỉ đọc metadata, không đọc nội dung volume. Không thao tác AI worktree/Git, HTTP 8080, AI runtime, DB, Docker global settings, WSL shutdown, restart Docker, pull, prune, business API, Git mutation hoặc deploy.

### Đối chiếu nghiệm thu và điểm dừng

| Tiêu chí DF-G1-T005 áp dụng cho prerequisite | Kết quả / bằng chứng |
|---|---|
| Worktree, ownership, resource isolation | PASS; root/branch/HEAD, exact container/project, actual mounts/limits và internal network |
| Image/version/JRE/NAR/catalog | PASS; digest/version mới và JRE 21.0.13.1+5-LTS, UID/GID 1000/1000, 120 NAR, 294 processors/128 services kế thừa |
| Processor/controller-service availability | PASS phạm vi presence; đủ 10 loại processor và 4 service yêu cầu trong evidence kế thừa |
| Runtime mount, source safety, TLS/private ACK readiness | PASS; reuse mount proof và TLS relay; actual mount boundary được đối chiếu trước start |
| Installed descriptors, effective properties, validation/relationships | PASS; 30 proofs × 4 processors trước input; không dependency controller service chưa bật |
| Synthetic ACK, 4.096/4.097, negative cases, Original | PASS; 30 request riêng, 30 quyết định guard đúng, 30 Original giữ UUID/hash |
| F02/F03 metadata/EL/routing feasibility | PASS phạm vi prerequisite; không chứng minh transaction/replay/durable state |
| F04 ListFile/cache feasibility | PASS phạm vi descriptors/candidate catalog kế thừa; restart/window/persistence dành cho Gate A đầy đủ |
| Resource guard và cleanup | PASS trong lượt này; reserve được giữ, không OOM/swap, helper/container dừng |
| T006 producer | PASS kế thừa 27 checks, không chạy lại |

| Hạng mục | Trạng thái hiện hành |
|---|---|
| DF-G1-T005 / G1B-FIX02 / G1B | **PASS** trong phạm vi prerequisite đã giao |
| DF-G1-T006 | **PASS**, 27 checks kế thừa |
| G1 | **ĐỀ XUẤT PASS cho phạm vi foundation G1A + G1B**; G1A-FIX01 đã PASS, không đồng nghĩa Gate 0 đầy đủ |
| Gate 0 | **PARTIAL**; database ownership/schema/grants runtime chưa được kiểm đầy đủ |
| Gate A prerequisite | **PASS trong phạm vi standalone NiFi probe** |
| Gate A đầy đủ / Gate B–E | **NOT_RUN** |
| G2A / G2B / G2C / G3 | **PASS / PARTIAL / NOT_STARTED / NOT_STARTED** |

Remaining work thuộc các gate/phases sau là DB isolation/grants/migrations runtime, full ingestion/receipt/retry/restart/back pressure/listing và business integration. Chưa có application runtime, durable write hoặc business pipeline G3 trong phiên. Dừng tại G1B, không tự thực thi giai đoạn tiếp theo.


