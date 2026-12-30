# G3B.2B — Runner tích hợp có cách ly

Các script này thuộc phạm vi G3B.2B đã được người dùng duyệt. Đọc [báo cáo](../../docs/04-implementation-evidence/G3B.2B/G3B2B_NIFI_BACKEND_MYSQL_INTEGRATION_REPORT.md) và [Verification](../../docs/04-implementation-evidence/G3B.2B/VERIFICATION.md) trước khi thực hiện. Dashboard cá nhân vẫn hoãn.

Checkpoint ngày 28/12/2026: **PARTIAL**. Tầng 01 (198 offline tests), 02 (DB mới), 03 (18 API/SQL cases/66 business requests) và 04 (NiFi graph/import STOPPED) đạt trong phạm vi riêng. Tầng 05 không start vì thiếu RAM: yêu cầu 8.201.696.871 byte, mẫu cuối 5.928.534.016 byte. Không có two-PG E2E hoặc ACK-loss/restart proof. Hai container B đã stop0, mọi volume/schema/fixture/state được giữ; không chạy lại lệnh fresh trên checkpoint này.

## Thành phần

| File | Trách nhiệm |
|---|---|
| common.mjs / preflight.mjs | Workspace, metadata không Env, image index/platform, IPAM/routes, RAM theo tầng và nguồn kiểm kê bảo vệ |
| build-offline.ps1 | Snapshot riêng của module backend; Maven offline/Java21; WorkingDirectory và user.dir cố định trong snapshot; giữ từng attempt |
| DatabaseTool.java / java-tool.mjs | V1–V3 FRESH/VALIDATED, guard UUID/schema/account/port/TLS, observer SELECT, fixture scope và fault1142 có kiểm soát |
| secrets.ps1 | Chỉ backup mới của run G3B.2B bằng DPAPI CurrentUser; không mở backup của giai đoạn khác |
| db-supervisor.mjs | MySQL mới, volume/network riêng, root bootstrap qua stdin/tmpfs, relay byte stream loopback13308 pin container ID, monitor và cleanup DB sau backend |
| start-backend.mjs | JAR Spring Boot thật, HTTPS/SAN, service security và current-grant SQL thật, raw root riêng, ngân sách toàn JVM |
| api-cases.mjs / finish-api.mjs | 18 ca API/SQL, observer độc lập, replay/authorization/limits/rollback, live secret scan và dừng backend có kiểm soát |
| compose-flow.mjs | Ghép hai JSON gốc thành candidate, kiểm pin/hash/identifier, 8 bridge và 4 terminal boundaries; không ghi đè hai JSON gốc |
| nifi-start.sh / nifi-controller.mjs | NiFi riêng, không stub, heap1GiB/cap2GiB/CPU2, TLS relay quản trị riêng, monitor và cleanup |
| nifi-compose-check.mjs | Supported import, 18 STOPPED/VALID +4service ENABLED, semantic roundtrip; không start ListFile hoặc gọi API nghiệp vụ |

`IntegrationProcessControl` trong backend là cấu hình **opt-in** để parent controller dừng JAR có kiểm soát qua stdin/token riêng; EOF đóng application context của đúng tiến trình con. Không thêm endpoint, không thay security chain hoặc bật database/ingestion mặc định. Ba regression tests kiểm mặc định tắt và yêu cầu danh tính tường minh. Runtime thực dùng `java -jar`.

## Chuẩn bị một run mới

1. Xác minh root/branch/HEAD/status, đường dẫn thật và các reparse points; snapshot SHA-256 trước mọi source change. Lập `source-baseline.json` và `checkpoint.json` chứa `key`, project `utb-dataflow-g3b2b-<runId>` trong `dataflow/runtime/target/g3b2b-<runId>` mới. Runner không tự xin quyền cho giai đoạn khác hoặc tái sử dụng namespace chưa xác minh.
2. Chạy preflight chỉ đọc; đối chiếu cả OCI index lẫn linux/amd64 manifest. Không pull/build image, không đọc Env hoặc credential của container bảo vệ. Canonical comparison chỉ sắp xếp Mounts theo destination và object keys, giữ đầy đủ field/value; không bỏ qua drift thực.
3. Chạy screening trước build và từng start. `screen` dùng GlobalMemoryStatusEx/QPC với ba mẫu mới cách ít nhất10giây và mẫu thứ tư riêng. Helper tối thiểu0,75GiB, tăng theo Working Set cộng256MiB. Budget phase phải bao gồm tải sắp start và tăng trưởng còn lại của dịch vụ đang chạy. Số đo VM độc lập, không cộng vào host.
4. `build-offline.ps1` cần file `screen-01-offline-<attempt>.json` PASS. Nó tạo `offline-module-<attempt>` mới, dùng Java21/Maven3.9.15 và private cache/settings G1 đã xác minh, tắt SQL IT/runtime DB/ingestion. Không overwrite report/fixtures của lần trước. `active-build.json` chỉ đổi sau build thành công. Sau đó compile DatabaseTool bằng `java-tool.mjs compile <run>`.
5. `db-supervisor.mjs <run>` là **fresh-only**: tạo đúng một MySQL8.4 mới và volume rỗng, FRESH đúng một lần. Các endpoint JDBC đều qua loopback13308 đến container mới bằng byte relay; không kết nối các binding giữ lại của DB cũ. TLS JDBC REQUIRED có cipher thực, chưa phải CA/hostname verification. Observer chỉ SELECT; ứng dụng không root/DDL/global/cross-schema. Nạp command JSON vào `db-commands/`, đọc từng kết quả trước command phụ thuộc. Các module lần chạy này: start-backend → api-cases → finish-api → stop.
6. Dừng backend và MySQL trước `nifi-controller.mjs <run>`. NiFi dùng network riêng của chính run, volumes/repositories/inbox mới và bind nguồn chỉ đọc. `compose-flow.mjs build <run>` tạo candidate trong target; supported runtime validation/import phải đạt trước khi publish artifact.

Các lệnh trên là thành phần tái lập, **không phải một lệnh chạy toàn tuyến tầng05**. Phần kết nối NiFi đến HTTPS backend, producer-driven E2E, fault/restart sau commit và ma trận tầng05 phải tiếp tục khi đủ RAM và prerequisite. Không dùng API-client proof hoặc graph xanh thay cho E2E.

## Resume và bảo toàn dữ liệu

Run hiện hành: `g3b2b-20261228T085848196Z-b181fea9`; checkpoint và trạng thái cuối trong hai báo cáo. Không tự chạy lại lệnh fresh trên run này.

- `--retry-precreate` chỉ được dùng khi attempt cũ đã kết thúc, `owned` rỗng và chưa có backup/DB-ready. Nó không được phép tái tạo schema hoặc thay dữ liệu.
- `db-supervisor --resume-owned --after=001` là nhánh phục hồi **cụ thể cho setup callback failure đã ghi nhận trong run này**. Nó đòi proof backend đã thoát, exact DB đã stop0, lock PID cũ không còn, pin ID/project/image/network/volume/UUID và DPAPI của chính run; chỉ VALIDATED/no-op. Không chạy mù nhánh này sau các command đã PASS hoặc để thực hiện tầng05; cần thêm handoff/entry point đúng checkpoint trước lần tiếp tục đó.
- `nifi-controller --resume-created` chỉ cho container có StartedAt zero, state `created`, chưa about/readiness hoặc encrypted-flow initialization. Docker có thể để NetworkID rỗng trước start; guard phải kiểm NetworkMode cùng resource network ID/internal/labels trước start, rồi đòi live NetworkID chính xác khi running/exited. Không dùng flag này với NiFi đã chạy.
- Mọi restart NiFi sau business commit ở tầng05 phải giữ identity/sensitive key/volumes/queues của chính run và screen lại RAM; nhánh đó chưa được chứng minh bởi bootstrap resume.
- Khóa mới của run nằm trong vùng riêng, backup DPAPI CurrentUser. Không mang backup credential vào Git hoặc gói chia sẻ. Đổi tài khoản Codex không thay yêu cầu ownership và không cho phép mở credential cũ/AI. Trên tài khoản Windows khác, không mặc định backup giải được.

## Artifact và số lượng

[Combined flow](../combined-flow.json) là wrapper chứa **hai PG nghiệp vụ**,18processor/10types/4controller services. Có48connections nội bộ,8bridge và4terminal links =60production connections. Runtime diagnostic collectors nằm ngoài wrapper. Hai ERROR có holder STOPPED và không auto-terminate; positive ACK chỉ thu có kiểm soát.

Supported import verification tạo thêm một bản sao riêng STOPPED để so graph. Bản sao18processor/2PG này được đếm riêng, giữ nguyên để review; không start hai bộ ListFile cùng inbox. Cả hai JSON gốc và hợp đồng `fragment.index == chunkSeq` giữ nguyên hash. Handoff xóa mọi parameter value, URL tạm, credential và diagnostic; phải cấu hình đầy đủ và nối queues trước khi chạy. Xem đúng trạng thái tầng05 trong báo cáo trước khi suy khả năng triển khai.

## Checkpoint G3B.2B-FIX01 — source PARTIAL

Đã bổ sung các thành phần riêng, không thay runner cũ: `tier05-policy.mjs` (thứ tự admission/cleanup, ownership và budget), `tier05-preflight.mjs` (config/hash và metadata chỉ đọc), `tier05.mjs` (CLI dry-run/config/metadata), `tier05-retained.mjs` (primitive resume đúng instance, VALIDATED/no-op), `tier05-https-relay.mjs` (relay HTTPS loopback với upstream CA/SAN validation), `tier05-assertions.mjs` (assertion SQL/retry và inventory 20 kịch bản), `tier05.test.mjs` (25 unit/contract tests offline).

**Chưa phải runner runtime hoàn chỉnh. Không dùng để chạy FIX02.** CLI hiện từ chối execute; chưa nối production adapters vào orchestrator. Primitive retained chỉ có source/syntax, chưa được kiểm chứng restart encrypted flow và repositories. Còn thiếu byte tunnel ngược từ NiFi đến host relay, client quản trị/config Parameter Context của group retained, producer-driven driver, provenance/queue collector và driver fault/restart/revoke cho từng kịch bản. Inventory không có nghĩa mọi driver đã viết. HTTPS relay mới có source và kiểm cổng cấu hình, chưa có TLS runtime test mới.

Lệnh offline: `node --test dataflow/nifi/integration/tier05.test.mjs`; `node dataflow/nifi/integration/tier05.mjs --dry-run`; `--check-config`. `--metadata-preflight` đọc metadata Docker và passive8080, không start hoặc đọc secret. Không dùng các flag resume setup cũ. Không chạy full stack trong FIX01.

Budget đã kiểm toán vẫn **8.201.696.871 byte** trên host hiện tại. Candidate 768 MiB MySQL + 512 MiB Spring cần **7.664.825.959 byte**, chưa runtime-validated; không áp dụng cho retained MySQL cap1GiB. NiFi2GiB/heap1GiB/CPU2 và Windows reserve20%/helper≥0,75GiB giữ nguyên. Chưa chứng minh được một ngưỡng tối ưu thấp hơn cho FIX02. Xem phần FIX01 append trong [Verification](../../docs/04-implementation-evidence/G3B.2B/VERIFICATION.md).

## Checkpoint mới nhất — FIX01 tiếp tục: source đã nối đầy đủ

**PASS_SCOPED_SOURCE_WITH_RUNTIME_LIMITATIONS** ngày28/12/2026 (+07:00), cập nhật checkpoint source PARTIAL ở trên. G3B.2B tổng thể vẫn PARTIAL; toàn tuyến và20scenario runtime NOT_RUN. Chỉ kiểm thử TLS độc lập và filesystem riêng trong lượt này; không start MySQL/NiFi hoặc mở DPAPI retained.

Entry `tier05.mjs` đã nối `tier05-driver.mjs` với retained session, backend thật, HTTPS relay, reverse tunnel và case driver. Không có fallback sang stub. API client của NiFi, parameter binding, producer, SQL observer, bounded fault/restart/revoke drivers, terminal capture, provenance/lineage, resource monitor và cleanup có source thực thi. Mỗi scenario có sourceStatus SOURCE_IMPLEMENTED, runtime NOT_RUN trước FIX02. Mock/model chỉ dùng trong unit/contract tests.

| Nhóm source mới | Trách nhiệm |
|---|---|
|tier05-driver.mjs / tier05-backend.mjs|Điều phối phase, signal/cleanup, start/resume backend, giữ TLS/raw/scopes/credential expiry, JAR/source pins |
|tier05-resources.mjs / tier05-journal.mjs / tier05-storage.mjs|RAM/QPC/VM/disk/cgroup, growth budget, owner lease + append history, SHA payload tar opaque không decrypt |
|tier05-tunnel.mjs / tier05-tunnel.py / tier05-tls-probe.py|Private18745 → stdio Docker exec exactID → host18099; TLS được giữ qua tunnel, probe401 kiểm CA/SAN |
|tier05-nifi.mjs|REST2.13 client, service disable/bind/enable, ports/processors, listing/content hashes, provenance/lineage/diagnostics |
|tier05-cases.mjs / tier05-fixtures.mjs / tier05-publish.ps1|20kịch bản, real producer .part/flush/rename, case ledger, fault hooks và SELECT before/after |
|tier05-contract.test.mjs / tier05-nifi-contract.test.mjs / tier05-publish.test.mjs|Kiểm resource/ownership/history/commit hooks, REST model, publisher trên namespace unit riêng |
|tier05-component-tests.mjs / tier05-tls.test.mjs|Sinh identity test mới, screening và TLS thật độc lập; không NiFi hoặc SQL |

Giữ18processor/2PG/60connection; không sửa core-flow.json, pg02-flow.json hoặc combined-flow.json. `nifi-start.sh` thêm nhánh stdin thứ5 chỉ cho FIX02: bắt buộc có flow/keystore/repositories retained rồi đặt autoResumeState=false để kiểm chứng trước khi schedule. Nhánh4dòng cũ giữ hành vi cũ. Không tự tạo keystore thay thế trong nhánh FIX02. Controller services được enable riêng sau login; ListFile chạy sau cùng. Đây là thiết kế chưa có runtime proof trên container ở FIX01.

**Bằng chứng completion phải có cả SQL và terminal ACK.** Collector thành công giữ STOPPED; driver fence18processors/ports, chụp UUID/hash tại queue, drain đúng success đã chụp rồi mới schedule tiếp. Error không drop/clear. SQL COMPLETE đơn lẻ không đủ. Restart chụp UUID/hash/SQL trước/sau, giữ identity/volumes và screen lại. 429/503 tạo ở relay được đánh dấu controlled transport fault, không mô tả là phản hồi backend thật;409 conflict phải từ backend thật. Rollback1142 là service + SQL fault, tách khỏi HTTP fault.

Lệnh dùng trong FIX01:

```powershell
node --test dataflow/nifi/integration/tier05.test.mjs dataflow/nifi/integration/tier05-contract.test.mjs dataflow/nifi/integration/tier05-publish.test.mjs
node dataflow/nifi/integration/tier05.mjs --dry-run
node dataflow/nifi/integration/tier05.mjs --check-config
```

Modeled NiFi contracts dùng CA public mới do component runner sinh; không dùng secret retained. `tier05-component-tests.mjs` có screening riêng rồi chạy TLS localhost độc lập với identity mới; không cần đủ ngân sách toàn stack. Kết quả hiện hành:49unit/filesystem +5NiFi REST model +7TLS độc lập =61tests, không cộng rerun hoặc198tests kế thừa. TLS model ACK-loss không phải SQL commit proof; SQL proof thật thuộc FIX02.

Entry runtime đã chuẩn bị cho **lượt FIX02 được duyệt riêng**, chưa chạy:

```powershell
$env:UTB_DATAFLOW_PHASE_AUTHORIZATION = 'G3B.2B-FIX02'
node dataflow/nifi/integration/tier05.mjs --execute-fix02 --session dataflow/runtime/target/g3b2b-fix02-<new-session-id>
```

Biến phase là guard vận hành, không thay quyền người dùng. Không dùng lệnh runtime trong FIX01. Session mới chỉ thêm fixture/scopes/raw riêng trên MySQL B được pin, VALIDATED/no-op, không FRESH/provision. `--resume` chỉ dành cho đúng session đã tạo, source/JAR/owner identity khớp và lease cũ không còn process. Backend reuse scopes/raw/TLS; không gia hạn credential hết hạn. Ordinary in-flight pipeline có thể tiếp tục khi queued ownership và ledger rõ ràng; case API/fault/restart/revoke bị ngắt tại điểm mơ hồ hoặc retained container còn running ngoài owner được ghi BLOCKED để review. Không tự adopt process, reset budget, clear state hoặc sửa dữ liệu để resume.

FIX02 vẫn dự trù **8.201.696.871byte tối thiểu** trên total16.849.293.312 với helper floor0,75GiB; tăng theo helper Working Set+256MiB và total thực. Candidate7.664.825.959byte chưa đo, không tự áp dụng. MySQL retained vẫn1GiB/CPU1; NiFi2GiB/heap1GiB/CPU2; Spring process0,75GiB. Source hash được kiểm trước/sau mỗi screening, ba mẫu cách≥10s +mẫu thứ4; không Maven cùng runtime.

Evidence continuation: `dataflow/runtime/target/g3b2b-fix01-continue-20261228/`; TLS fixture/result riêng `g3b2b-fix01-components-1798460692903`. Giữ toàn bộ artifacts và fixture unit. Chỉ chia sẻ source, public evidence và hash; không gói private PKCS12/credential backup.

## FIX02A — 29/12/2026: đo từng dịch vụ, Docker bị chặn

**PARTIAL_DOCKER_BLOCKED_SPRING_PROFILE_VERIFIED.** Session `g3b2b-fix02a-20261229T014746909Z-11b83bd8`. Không chạy FIX02B/toàn tuyến. Endpoint Linux Engine không tồn tại; `wsl --list --verbose` xác minh Ubuntu và docker-desktop đều Stopped. Không start/restart chúng. MySQL1GiB, MySQL768MiB và NiFi2GiB đều BLOCKED trước startup; inventory Docker hiện tại và metadata resume B NOT_VERIFIED, không dùng lại số72 lịch sử làm bằng chứng mới.

Spring Boot JAR thật, DB/ingestion tắt, clients rỗng: baseline768MiB một chu kỳ, candidate512MiB hai chu kỳ. Mỗi chu kỳ241response TLS401 đúng DF_SERVICE_AUTH, concurrency2; tổng723request, không phải723test độc lập. Startup3,437/3,086/3,251s; exit0 và đóng18089 cả ba. OS peak Working Set lần lượt193.851.392 /201.220.096 /192.503.808byte, sampled peak Private Bytes171.098.112 /176.353.280 /173.977.600byte. **Không có bằng chứng candidate làm giảm RAM thực dùng.** 512MiB chỉ PASS_SCOPED ở profile DB-off/auth-denial đã đo, không là budget tích hợp hoặc OS hard cap.

225mẫu GlobalMemoryStatusEx/QPC, khoảng cách lớn nhất1,366s; NMT summary/heap/code cache/GC và26threads ghi riêng. Direct-buffer usage và per-process Windows swap UNKNOWN; paging toàn host không quy thành swap của JVM. Không suy mức dùng RAM khi có JDBC/parser/ingestion/transaction hoặc NiFi.

RAM Available trước probe7.977.381.888byte (7,430GiB); sau mọi probe/monitor chính đã dừng8.116.678.656byte (7,559GiB). Budget tích hợp giữ8.201.696.871byte, thiếu85.018.215byte/81,080MiB so mẫu cuối. Docker VM lúc đo đang dừng; còn phải screen lại sau khi engine hoạt động và không được coi đây là số dư chắc chắn cho tích hợp. MySQL B vẫn cap1GiB; Spring512chưa được duyệt cho integrated workload.

Tool mới chỉ thuộc FIX02A: `fix02a-policy.mjs`, `fix02a-host.ps1`, `fix02a-run.mjs`, `fix02a-analyze.mjs`, `fix02a-preflight.mjs`, `fix02a.test.mjs`.9unit tests mới PASS (tách61cũ), gồm byte boundary, mất chuỗi mẫu, cổng8080, từ chối protected resource, single-service gate và timeout/cleanup. Source preflight mặc định chỉ đọc; `--prepare` tạo namespace mới cho nhánh host-only khi engine unavailable. `fix02a-run.mjs <new-session>` mặc định dry-run, chỉ `--run-spring` mới chạy; không có resume hoặc execute-fix02. Session đã sealed không chạy lại.

Chi tiết bảng screening/peak/budget và giới hạn tại [báo cáo mục13](../../docs/04-implementation-evidence/G3B.2B/G3B2B_NIFI_BACKEND_MYSQL_INTEGRATION_REPORT.md#13-fix02a--đo-ram-và-tối-ưu-từng-dịch-vụ-29122026) và [verification mục10](../../docs/04-implementation-evidence/G3B.2B/VERIFICATION.md#10-fix02a--29122026-đo-độc-lập). Giữ session/fixture/log/DPAPI mới riêng để review; không đưa private keys/config vào gói chia sẻ. Không Docker resource mới, không đọc DPAPI cũ, không SQL hoặc volume cũ. Passive8080 khớp trước/sau, còn Docker inventory không kiểm được. G3B.2B/T005–T008 PARTIAL; Gate0PARTIAL/fullA–ENOT_RUN.

## FIX02A continuation — 29/12/2026, Docker hoạt động

**PARTIAL_NIFI_RESTART_BLOCKED_MYSQL_AND_NIFI_STARTUP_VERIFIED.** Mục này cập nhật blocker Docker của lượt trước; giữ nguyên kết quả Spring và lịch sử bên trên. Session mới `g3b2b-fix02a-continue-20261229T022712244Z-72412378`, không ghi đè session Spring đã sealed.

| Phạm vi | Kết quả mới |
|---|---|
| Docker / bảo vệ AI | Engine Linux amd64 29.5.3, Compose 5.1.4; 74 container / 36 network / 105 volume có trước khớp metadata cuối. Năm container stack AI vẫn exited, không tự khởi động; passive 8080 rỗng trước/sau |
| MySQL 1.024 MiB và 768 MiB | Mỗi cấu hình có instance/volume mới; 2 chu kỳ, TLS, V1–V3 và no-op, commit/rollback, concurrency 2, UUID/fingerprint sau restart PASS_SCOPED. Cap thực kiểm bằng cgroup |
| NiFi 2.13.0 | Startup/HTTPS/JRE/NAR/catalog/import graph STOPPED PASS_SCOPED; 2 PG nghiệp vụ + wrapper, 18 processor / 10 loại / 4 CS / 60 connection. Không producer hoặc ingestion |
| NiFi restart | BLOCKED_INSUFFICIENT_RAM: 18 mẫu trong 176,903 giây; không restart, không tuyên bố persistence PASS |
| RAM cuối | Available 5.990.395.904 byte / 5,578991 GiB; thiếu 316,861 MiB cho NiFi riêng, 2.108,861 MiB cho guard full stack hiện hành |

Hai MySQL cuối có peak 481,195 / 481,078 MiB: cap giảm 256 MiB nhưng peak thực chỉ chênh 0,117 MiB. Đây là kiểm chứng tải SQL synthetic độc lập; không đủ xác nhận budget tích hợp. MySQL B giữ cap 1 GiB, Spring 512 MiB vẫn chỉ có proof DB-off. NiFi có 6.154 memory.max events, reclaim và throttling dù không OOM/swap; giữ heap 1 GiB / cap 2 GiB.

Nhánh host-only `fix02a-run.mjs` vẫn chỉ chạy Spring. Nhánh mới [fix02a-docker-trial.mjs](fix02a-docker-trial.mjs) mặc định dry-run khi chỉ truyền session; thực thi chỉ nhận `--run-single mysql-baseline`, `mysql-candidate` hoặc `nifi`. [Preflight Docker](fix02a-docker-preflight.mjs) chỉ tạo session mới sau khi đối chiếu checkpoint/hash và inventory. Các trial yêu cầu instrument pin trước launch, session PREPARED, exact full ID/nonce/image/mount/network/caps, một dịch vụ, screening 3+1 và finally cleanup. Không có nhánh full stack/resume. Session đã SEALED không chạy lại; chuẩn bị lần tiếp theo phải đối chiếu manifest checkpoint mới, không tự cập nhật hash để chấp nhận drift.

Đã thêm 9 file có prefix `fix02a`, giữ nguyên 6 tool trước. Bộ guard hiện hành **21 PASS = 9 kế thừa + 12 mới**, không cộng các lần rerun hoặc 61 test FIX01. MySQL dùng JAR/classes trích từ JAR đã pin; không Maven/build ứng dụng. Tài nguyên mới giữ lại: **7 container (5 exited 0, 2 created chưa từng start), 7 internal network không endpoint, 23 volume**. Không xóa resource, mở backup cũ, thay source ứng dụng/flow/migration hoặc thay engine/WSL/AI.

Chi tiết và evidence: [báo cáo mục 14](../../docs/04-implementation-evidence/G3B.2B/G3B2B_NIFI_BACKEND_MYSQL_INTEGRATION_REPORT.md#14-fix02a-continuation--29122026), [verification mục 11](../../docs/04-implementation-evidence/G3B.2B/VERIFICATION.md#11-fix02a-continuation--29122026), [analysis mới](../../runtime/target/g3b2b-fix02a-continue-20261229T022712244Z-72412378/analysis.json). **Dừng FIX02A. T005–T008 PARTIAL; Gate 0 PARTIAL; full Gate A–E và FIX02B NOT_RUN/NOT_STARTED.**

## FIX02A NiFi persistence — 29/12/2026, một instance mới

**PARTIAL_RESTART_BLOCKED_PERSISTENCE_NOT_RUN.** Session mới `g3b2b-fix02a-continue-20261229T033502753Z-6716ce9a`, purpose `NIFI_PERSISTENCE`. Chỉ một lần gọi execution, một container mới; không dùng lại phiên SEALED hoặc chạy MySQL/Spring/Maven/JDBC. Kết quả Spring và MySQL trước vẫn là kế thừa, không chạy/cộng lại.

| Phần | Actual |
|---|---|
| Preallocation và start 1 | Screening 3+1 đạt, ngưỡng 6.322.648.679 byte; có check fresh trước start |
| Chu kỳ 1 | Import đúng 1 lần; HTTPS/graph VALID, snapshot A đủ ID/config/ref/relationship, 18 processor/24 port STOPPED, queue 0; stop exit 0 |
| Storage sau stop | Docker archive HEAD xác minh flow, keystore và 5 repository/state directories; không GET/export nội dung key |
| Chu kỳ 2 | 17 mẫu / 170,205 giây không đạt; cuối thiếu 452,490 MiB. Không gọi start lần hai |
| Snapshot B/C | NOT_RUN; chưa chứng minh tự đọc lại cấu hình/flow mã hóa hoặc persistence qua restart |

Instance duy nhất `4b8786d6cbb8552de30a98a8558496bf8cdd14a906f7a4e7143207ceed0c2861` giữ exited 0 cùng 1 internal network và 9 volume mới. Không replacement/re-import/export restore. 81 container / 43 network / 128 volume có trước khớp metadata; AI vẫn dừng, passive 8080 rỗng, không truy cập nội dung hoặc credential cũ.

Runner purpose này chặn MySQL và cấp phát lần hai bằng persistent claim; screen trước cấp phát và mỗi start. [Snapshot helper](fix02a-persistence.mjs) và [test](fix02a-persistence.test.mjs) bổ sung canonical snapshot, sensitive-value redaction/HMAC, GET-only B, audit chặn mọi config write trước B và chỉ cho enable đúng CS sau so sánh. **31 guard/model tests PASS = 21 kế thừa + 10 mới; B/C vẫn chưa có runtime proof.**

Mẫu RAM hậu cleanup 5.658.189.824 byte / 5,269600 GiB, thiếu 633,677 MiB cho NiFi riêng. Giữ heap 1 GiB, cap 2 GiB và guard full stack 8.201.696.871 byte. NiFi peak chạm cap, 6.037 max events/reclaim, không OOM/swap; không dùng startup đơn lẻ xác nhận tải tích hợp.

[Báo cáo mục 15](../../docs/04-implementation-evidence/G3B.2B/G3B2B_NIFI_BACKEND_MYSQL_INTEGRATION_REPORT.md#15-fix02a-nifi-persistence--29122026), [verification mục 12](../../docs/04-implementation-evidence/G3B.2B/VERIFICATION.md#12-fix02a-nifi-persistence--29122026), [analysis](../../runtime/target/g3b2b-fix02a-continue-20261229T033502753Z-6716ce9a/analysis.json). Không chạy lại session đã seal. **T005–T008/Gate 0 PARTIAL; full Gate A–E NOT_RUN; FIX02B NOT_STARTED. Dừng FIX02A.**


## FIX02A Resume Cycle 2 — 29/12/2026

**Start đúng retained NiFi1lần; FIX02A PARTIAL, persistence chưa kiểm chứng.** [Entry dry-run](fix02a-cycle2.mjs), [guard](fix02a-cycle2-core.mjs), [test](fix02a-cycle2.test.mjs), [stream/HTTPS test](fix02a-cycle2-stream.test.mjs).

RAM3+1+fresh đạt sau29,509s; fresh6.786.785.280≥6.322.648.679 byte. Heap1 GiB/cap2 GiB/CPU2/swap.max0. TLS CA/SAN/fingerprint khớp A. Worker được sửa flush gói nhỏ; sau đó callback HTTPS detached-socket làm coordinator exit1. Đã sửa và49 offline tests PASS, không start lại runtime retest. B chưa chụp, C NOT_RUN;0import/config write/business request.9 mask+7 null trong A không chứng minh plaintext equality.

Cleanup xác minh intent/StartedAt/ownership rồi SIGTERM: exit 0/PID 0, listener 18443 đóng, network0 endpoint,9 volume giữ.82/44/137inventory khớp ngoài target, AI/passive8080 giữ.4 helper thiếu termination audit,8PID hiện vắng nhưng mechanism UNKNOWN; không SEALED success. Flow sau stop20.429vs20.419 byte trước; không tự thay A hoặc suy cấu hình bằng nhau.

[Báo cáo mục16](../../docs/04-implementation-evidence/G3B.2B/G3B2B_NIFI_BACKEND_MYSQL_INTEGRATION_REPORT.md#16-fix02a-resume-cycle-2--29122026), [verification mục13](../../docs/04-implementation-evidence/G3B.2B/VERIFICATION.md#13-fix02a-resume-cycle-2--29122026), [checkpoint](../../runtime/target/g3b2b-fix02a-cycle2-20261229T043706749Z-63465944/checkpoint.json), [analysis](../../runtime/target/g3b2b-fix02a-cycle2-20261229T043706749Z-63465944/analysis.json), [QA](../../runtime/target/g3b2b-fix02a-cycle2-20261229T043706749Z-63465944/final-qa.json).

Parent/A/bind giữ nguyên; pin source trước chạy tách source sửa cuối. Child có execution/start claim: không rerun/xóa claim. Runtime tiếp theo cần chỉ thị rõ và kiểm checkpoint sau stop. T005–T008/Gate0 PARTIAL; full Gate A–E NOT_RUN; FIX02B NOT_STARTED. Dừng FIX02A.


## FIX02A Cycle 2 Retry 01 — 29/12/2026

**HTTPS/auth thật đã đạt và snapshot B đã chụp; RETRY01/FIX02A vẫn PARTIAL vì canonical A/B comparison FAIL.** [Entry](fix02a-retry01.mjs), [coordinator](fix02a-retry01-coordinator.mjs), [core](fix02a-retry01-core.mjs), [tests](fix02a-retry01.test.mjs).

Dùng đúng retained target, cùng mutex và quyền Retry01 riêng; actual lease cũ RELEASED, không sửa lease/claim lịch sử. RAM3+1+fresh đạt trong một900s window; fresh6.869.213.184≥6.834.886.247 byte, dự trù helper gồm supervisor/growth. Start đúng1lần;1 POST login hoàn tất201 và authenticated GET2.13.0. B ghi đúng IDs/counts/STOPPED/queue0;0config write/import/business request,0Docker resource mới.

9 canonical diff paths gồm8array-order paths và1wrapper versionedComponentId mới;16sensitive mask/null vẫn UNKNOWN. Không đổi A/hash/normalizer để đạt PASS, không enable; C NOT_RUN. Key/keystore fingerprint khớp A, flow sau stop20.423 byte; byte drift chưa giải thích đầy đủ.

Supervisor giữ monitor qua stop; SIGTERM/exit0/PID0,9 volume giữ, network0 endpoint, relay đóng.104runtime helpers có end audit,1relay natural exit1; cause cụ thể UNKNOWN. Chuẩn bị DLL thử nghiệm bị policy chặn đã bỏ;4worker chuẩn bị thiếu metadata không hồi tố PASS. Không SEALED toàn session.

62offline tests trước runtime;64sau2classifier fixes, không runtime retest và không cộng rerun. [Raw execution](../../runtime/target/g3b2b-fix02a-cycle2-retry01-20261229T052802732Z-041bcd41/execution-result.json) có nhãn mapper cũ; dùng [final-assessment](../../runtime/target/g3b2b-fix02a-cycle2-retry01-20261229T052802732Z-041bcd41/final-assessment.json), [checkpoint](../../runtime/target/g3b2b-fix02a-cycle2-retry01-20261229T052802732Z-041bcd41/checkpoint.json), [analysis](../../runtime/target/g3b2b-fix02a-cycle2-retry01-20261229T052802732Z-041bcd41/analysis.json), [QA](../../runtime/target/g3b2b-fix02a-cycle2-retry01-20261229T052802732Z-041bcd41/final-qa.json). [Báo cáo mục17](../../docs/04-implementation-evidence/G3B.2B/G3B2B_NIFI_BACKEND_MYSQL_INTEGRATION_REPORT.md#17-fix02a-cycle-2-retry-01--29122026), [verification mục14](../../docs/04-implementation-evidence/G3B.2B/VERIFICATION.md#14-fix02a-cycle-2-retry-01--29122026).

Không rerun child/claim hoặc tự chuyển FIX02B. Tiếp theo cần review tĩnh diff/UNKNOWN/policy. T005–T008/Gate0 PARTIAL; full Gate A–E NOT_RUN; FIX02B NOT_STARTED. Dừng Retry01.


## FIX02A Static Review 01 ? 29/12/2026

**STATIC_REVIEW_COMPLETE trong phạm vi tĩnh; persistence lịch sử vẫn FAIL.** [Báo cáo Static Review 01](../../docs/04-implementation-evidence/G3B.2B/G3B2B_FIX02A_STATIC_REVIEW_01.md). Ngày 2026-12-29 13:45:17 +07:00. Pure extraction và 65 kiểm thử mới PASS/0fail/error/skip; không chạy suite TLS/runtime cũ.

Tái lập 9 path=4dependency+4API TLS+1wrapper. Reader thực là JsonTreeReader2.13.0, không phải CSVReader. Đa tập khớp nhưng order semantics đúng release còn UNRESOLVED. UUID dẫn xuất wrapper khớp B; đường gọi NiFi/thời điểm materialization chưa chứng minh. Giả thuyết chỉ synthetic, không áp lên A/B/runner.

16UNKNOWN=9mask+7opaque-null;4hàng binding trực tiếp+5hàng corroborated;0secret equality;16hàng hiện chặn.7ứng viên N/A chưa duyệt; nếu đủ căn cứ được duyệt còn9hàng chặn. POL01–05 và điều kiện cụ thể trong báo cáo; không tạo Retry02 rights.

[QA](../../runtime/target/g3b2b-fix02a-static-review01-20261229T061305712Z-7c48c3ec/final-qa.json), [hai mô hình](../../runtime/target/g3b2b-fix02a-static-review01-20261229T061305712Z-7c48c3ec/models.json). Runtime/Docker/DB/AI/8080 calls0; live NOT_INSPECTED. Retry01 PARTIAL; persistence FAIL; C NOT_RUN; FIX02A/G3B.2B/T005–T008/Gate0 PARTIAL; fullA–E NOT_RUN; FIX02B NOT_STARTED. Giữ guard8.201.696.871byte, audit limits chuẩn bị và relay exit1; không SEALED. Dừng Static Review01.
