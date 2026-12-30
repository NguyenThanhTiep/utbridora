# G3B.2B — Tích hợp PG-01/PG-02, Spring Boot và MySQL

**PARTIAL — 28/12/2026 (+07:00).** Tầng 01–04 đã đạt trong phạm vi riêng; tầng 05 `BLOCKED_INSUFFICIENT_RAM`. Chưa có kết quả chạy xuyên suốt NiFi → backend → MySQL. [Verification](VERIFICATION.md). Lịch sử lỗi và các lần sửa được giữ tại mục 5 và Verification; bảng tiến độ được cập nhật theo kết quả cuối.

## 1. Checkpoint và phạm vi

Worktree `utbridora-dataflow`, branch `feature/utb-dataflow`, HEAD `e5b2cc25ab62a050882fee15291412c9a5ab6f0f`. Run mới `g3b2b-20261228T085848196Z-b181fea9`; [checkpoint](../../../runtime/target/g3b2b-20261228T085848196Z-b181fea9/checkpoint.json). Không có run G3B.2B hoặc runner G3B.2B cũ khi kiểm tra.347tệp kế thừa khớp hoàn toàn manifest nguồn cuối G3B.2A; AGENTS hash giữ nguyên. Hai JSON gốc không sửa. Inventory hiện tại72container bảo vệ, gồm NiFi G3B.2A đã dừng; không dùng số71 lịch sử làm expected.

Giữ ARCH-B2/AUTH-D/C01–C03/DF-DEC-001–012. T005–T008 PARTIAL; Gate0 PARTIAL/fullA–E NOT_RUN. Dashboard hoãn; không G3B.2C/G3B.3 hoặc phase khác. Backend mặc định không bật DB/ingestion.

## 2. Preflight và hợp đồng đã đối chiếu

| Boundary | Source / flow | Kết luận hiện tại |
|---|---|---|
|005 → API009|RawPreparationController; IngestionHeaders; core-flow005/016|POST octet-stream; generation=key;201/200; response df-run-id/df-connection-id/df-record-count/df-expected-chunks; Response FlowFile mang headers cần kiểm thực tới016 |
|007 → API010 MANIFEST_CHECK|IngestChunkController; IngestionContracts.ManifestAck; pg02-flow007/012/013|POST JSON;key=runId; không X-Chunk-Seq;200flat6fields;current authority trước handler;read-only MANIFEST |
|011 → API010 CHUNK|IngestChunkController; ChunkReceipt; pg02-flow011/012/013|key=chunkKey;seq0–9;200flat12fields;transaction/receipt replay bảo vệ bởi current authority và immutable binding |
|Security/ownership|ServiceRequestFilter/ServiceCredentialAuthentication/JdbcIngestionAuthority/OpaqueGrantBindings|BCrypt verifier, client/credential allowlist, ROOT/child hiện hành, alias ánh xạ tường minh;không mock CurrentServiceGrants |
|DB|DataflowDatabaseTarget/OwnedDataflowDataSource/DataflowMigrations|Chỉ127.0.0.1:13308/13318, schema riêng,UUID/account/port pin mỗi connection;TLS REQUIRED không phải VERIFY_IDENTITY;FRESH chỉschema mới rỗng |

Image cache Docker29 phân biệt OCI index và platform manifest. Preflight kiểm cả index pin và exactlinux/amd64platform, không nới version. Docker/CIM trong sandbox từng Access denied; kiểm chỉ đọc bằng cơ chế cấp quyền tool đã thành công, không đổi ACL/quyền hệ thống. Chưa tạo hoặc startcontainer ở preflight.

## 3. Tiến độ theo tầng

| Tầng | Trạng thái | Bằng chứng / giới hạn |
|---|---|---|
|01 Offline|PASS_SCOPED|JAR Java 21/Spring Boot thật; 198 tests PASS, 0 failure/error/skip ở bản cuối. Không thay bằng chứng runtime |
|02 MySQL riêng|PASS_SCOPED|MySQL 8.4.10 mới; V1–V3; migrate lại 0; UUID/roles/observer/TLS và constraint đúng |
|03 Backend + MySQL|PASS_SCOPED|18 ca, 66 request HTTPS nghiệp vụ từ API client; security/current grants SQL thật, replay và rollback. Chưa đi qua NiFi |
|04 NiFi riêng|PASS_SCOPED|NiFi 2.13.0/JRE 21 thật, ghép 18 processor/2 PG; VALID/STOPPED và supported import roundtrip. Không nạp FlowFile hoặc chạy ListFile |
|05 Toàn tuyến|BLOCKED_INSUFFICIENT_RAM|17 mẫu trong khoảng ba phút, không có chuỗi ba mẫu đạt ngân sách; không start cả stack. E2E/fault/restart/ACK-loss NOT_RUN |

## 4. Điểm tiếp tục

Đọc checkpoint và Verification trước khi tiếp tục. Không sử dụng fixture/raw/secret/state/DB của giai đoạn trước. Mẫu RAM sơ bộ cũ 6,32 GiB không dùng làm screening hiện tại. Chỉ chốt PASS khi đủ toàn tuyến/errors/restart/retry/rollback theo quyền người dùng. Bản source và runner của tầng 01–04 đã bàn giao, nhưng chưa có orchestrator tầng 05 hoàn chỉnh.

Khi đủ tài nguyên, tiếp tục **trong G3B.2B**: xác minh lại exact container/network/volume/UUID và secret backup mới của chính run này; xây dựng entry point resume phù hợp checkpoint đã chạy, chỉ `VALIDATED`/no-op, không gọi lệnh fresh hoặc nhánh resume dành cho setup failure. Giữ NiFi identity/sensitive key/repositories/queues. Hoàn thiện relay NiFi → HTTPS backend với CA/SAN verification, producer-driven E2E, SQL observer và fault/restart matrix. Screen lại ba mẫu cách ít nhất 10 giây cùng mẫu ngay trước start, tính cả phần tăng trưởng còn lại của dịch vụ đã chạy. Không tự chuyển G3B.2C.

## 5. Thực thi và các lỗi đã sửa

| Bước / thời điểm (+07:00) | Kết quả và cách xử lý |
|---|---|
|Offline attempt 01|195 tests: 194 PASS, 1 FAIL ở helper lease cross-JVM vì Maven chạy từ root với `-f`. Giữ log/XML và assertion. Có tạo fixture UUID mới dưới root `target/g2c-orphan-unit` và `target/g3a-raw-unit`; không đọc/xóa fixture cũ. Đây là giới hạn đường dẫn của attempt đầu, không mô tả mọi output đều nằm trong run |
|Offline attempt 02, rồi bản cuối 03 — 16:16|Đặt cả WorkingDirectory và `user.dir` vào snapshot mới: 195 PASS, sau bổ sung lifecycle là 198 PASS. Không cộng ba attempt thành ba bộ test. JAR cuối SHA-256 `0b4feb10ad438215c335df72c1275d6c0d6d15b6880a394ae1733c3e33d4ba2b` |
|DB precreate|Mount array Docker đổi thứ tự gây guard dừng trước create. Canonical comparison sắp xếp mount/object keys, vẫn giữ mọi field/value để phát hiện drift thật |
|Backend setup lần đầu|JAR đã bind HTTPS; callback Node đọc `res.socket` sau khi Node tách socket gây parent exception. Không có ca nghiệp vụ; chỉ readiness 401 và scope setup mới. Backend đóng context khi stdin EOF; exit code lần đầu không thu được, không ghi exit 0 cho lần này. Guard xác minh process đã thoát rồi stop đúng DB mới, giữ toàn bộ setup |
|Backend lần 02 — 16:34–16:43|Capture TLS metadata ngay khi nhận response và xử lý lỗi qua Promise/cleanup. Resume exact DB/volume/UUID bằng backup của run, chỉ VALIDATED/no-op; dùng fixture/raw root mới, giữ lần đầu. 18/18 ca PASS. Backend PID 1200 dừng graceful exit 0 lúc 16:43:06; MySQL dừng sau backend lúc 16:46 |
|NiFi pre-start|Container `created` chưa có NetworkID live khiến guard fail closed trước mọi start. Chỉ resume khi StartedAt zero, state created và chưa readiness/khởi tạo flow; kiểm HostConfig.NetworkMode cùng network ID/internal/labels độc lập. Khi running/exited vẫn đòi live NetworkID chính xác |
|NiFi — 17:07:53–17:08:49|Ghép graph, cấu hình và supported export/import đạt; không stub, không start ListFile, không business traffic. Stop exit 0, OOM false, restart count 0 |
|Tầng 05 — 17:12:18–17:15:13|RAM không đạt sau 17 mẫu. Không start stack, không đóng ứng dụng/AI hoặc hạ cap/reserve. Hoàn thiện artifact và evidence sau khi runtime đã dừng |

Hai file Java mới `IntegrationProcessControl`/test chỉ bổ sung lifecycle **opt-in**, token tường minh qua cấu hình riêng và stdin để parent dừng đúng application context. Mặc định tắt; không endpoint mới, không thay security chain/schema/migration hoặc bật DB/ingestion mặc định. Ba test mới và lần dừng JAR thật là bằng chứng trong phạm vi này. Các lỗi setup không bị bỏ khỏi lịch sử hoặc cộng thành ca PASS mới.

## 6. API/SQL thật và giới hạn trách nhiệm

Chi tiết 18 ca và request ở [Verification mục 4](VERIFICATION.md#4-ma-trận-apisql-thật). Có 67 observations của lần backend cuối: **66 request nghiệp vụ + 1 readiness**; lần setup đầu có readiness riêng, không cộng vào 66. `CurrentServiceGrants` là SQL thật qua `JdbcIngestionAuthority`, BCrypt/filter thật, kiểm ROOT/child/client/credential/alias hiện hành; không cấp Gateway hoặc dùng authority mock. HTTPS client kiểm trust anchor riêng cùng SAN localhost/127.0.0.1. JDBC `sslMode=REQUIRED`/`REQUIRE SSL` có cipher, **chưa chứng minh CA/hostname verification cho JDBC**.

S10 bằng API client: Journal 11 + Tasks 9, 2 PREPARE + 2 MANIFEST_CHECK + 2 CHUNK = 6 request; 2 run COMPLETE, 2 receipt PREPARE và 2 receipt CHUNK; 20 OCCURRENCE, 12 SOURCE_VERSION, 2 RAW_FILE, 16 processing_result; 4 effect audit (2 RAW_PREPARED, 2 INGEST_CHUNK_COMMITTED). Counters quan sát: Journal accepted 6/duplicate 2/invalid 3; Tasks 6/2/1. Không ép 12/4/4 hoặc nghiệm thu G4. MANIFEST_CHECK đối chiếu trước/sau bằng SELECT không đổi DB nghiệp vụ.

Ca rows21 chứng minh replay CHUNK đầu sau COMPLETE trả historical PARTIAL mà không tăng effect/counters/audit hoặc lùi durable state. Ca rollback gây lỗi SQL 1142 thực trong service transaction bằng tài khoản fault chỉ của fixture mới; observer trước/sau bằng nhau, request HTTP bình thường sau đó hồi phục. **Đây không phải fault được tiêm qua HTTP, ACK-loss hoặc NiFi retry proof.**

| Tiêu chí | Trạng thái hiện tại |
|---|---|
|C-F04-08: NiFi restart sau PREPARE commit|NOT_RUN, cần tầng 05 |
|C-F04-09: NiFi restart sau CHUNK commit/21 dòng|NOT_RUN, cần tầng 05 |
|C-F04-14: cùng generation/cùng bytes replay; khác bytes 409|PASS ở API thật; chưa producer-driven hoặc NiFi routing 409. Tổng thể PARTIAL |
|ACK-loss sau commit, transient/max 3, no retry 409/429 xuyên hai PG|NOT_RUN trong B; không lấy bằng chứng synthetic G3B.2A thay thế |
|Native UTBridora/current user/Gateway, browser, load/retention/NFR-009|NOT_RUN; current grants DataFlow không chứng minh các boundary này |

Tổng counts của cả schema thử nghiệm (37 receipts/audits, 17 batch, 265 result...) còn chứa các scope setup, boundary và fault. Chỉ dùng snapshot theo scope/run để kết luận từng ca; không gọi tổng schema là kết quả S10.

## 7. Flow ghép và artifact bàn giao

[combined-flow.json](../../../nifi/combined-flow.json), SHA-256 `4e32a19c5e6caa58be5ac18b1c291a2f78696a5fd682369748df3df8628b633f`, 327.177 byte. Đã supported import vào group trống STOPPED và đối chiếu semantic graph/EL/bundle/parameter references. Xóa 16 parameter values, URL tạm, credential và diagnostics trước bàn giao. Có wrapper chứa đúng **2 PG nghiệp vụ**, không tính wrapper như PG thứ ba. Bản xác minh import thêm 18 processor/2 PG STOPPED được đếm riêng; không chạy hai bộ ListFile cùng inbox.

| Đường đi | Port / boundary |
|---|---|
|PG-01 → PG-02|RAW_REQUEST, RAW_RESPONSE, MANIFEST_REQUEST, CHUNK_REQUEST, TRANSIENT |
|PG-02 → PG-01|RAW_SEND, PREPARE_OK, VALIDATED_MANIFEST |
|Terminal riêng|ERROR_PG01, ERROR_PG02, EMPTY_ACK, CHUNK_ACK |

Inventory production: 12 + 6 processor, 10 types, 3 + 1 controller service, 23 + 25 internal connections + 8 bridges + 4 terminals = 60. Runtime có 18 STOPPED/VALID và 4 services ENABLED. Queue 3 FlowFile/128 KB, không expiry, lỗi giữ queue, collector ngoài inventory. **Không có FlowFile được nạp, provenance nghiệp vụ hoặc request từ NiFi tới backend trong tầng 04.** Hợp đồng `fragment.index == df.chunk.seq` và hash cả hai JSON gốc giữ nguyên.

Source tái lập nằm trong [integration/README.md](../../../nifi/integration/README.md), không chỉ trong target ignored. Các helper hiện là primitives tầng 01–04; nhánh resume chỉ cho các lỗi setup được mô tả, không phải một lệnh chạy E2E hoặc generic restart sau commit. Raw/evidence target ignored cần giữ riêng cùng manifest nếu chuyển máy; không chia sẻ backup credential/private TLS.

## 8. Tài nguyên, cách ly và cleanup

Run dùng 1 internal network mới `10.254.240.64/28`, không published container ports; 2 container mới và **6 volume được giữ**: 1 DB + 4 NiFi được cấu hình tên + 1 anonymous `nar_extensions` do image tạo. Bind repositories/inbox/raw đều của run; inbox/source/truststore read-only theo kế hoạch. Không gắn datadir/volume của giai đoạn trước. DB UUID `ad9f9d47-029f-11f2-9c36-fa548c67da39`, container `e1c18db8bd43…`; NiFi `0376b6415406…`. Định danh đầy đủ, image index/platform và mount nằm trong evidence, không suy ownership chỉ từ port.

MySQL mới dùng V1–V3 FRESH đúng một lần, validate và migrate lại 0; mọi resume VALIDATED/no-op. Đã kiểm 11 bảng nghiệp vụ + Flyway history, 20 FK, 35 UNIQUE ngoài PK, 28 CHECK. Root chỉ bootstrap Unix socket của container mới; không gọi socket bootstrap là TLS. Runtime df_app không root/DDL/global/cross-schema; observer SELECT, fixture/fault tách quyền. Loopback relay 13308 pin exact container ID, không kết nối các DSN DB cũ; mỗi connection kiểm UUID/account/schema/internal port/TLS. Cổng backend 18089 và quản trị NiFi 18443, không gọi 8080.

| Workload / phép đo | Kết quả |
|---|---|
|MySQL|Cap 1 GiB, CPU 1, swap limit bằng cap; cgroup peak lớn nhất 610.480.128 byte, max events/OOM/swap 0 trong các mẫu |
|Backend|Whole-process budget 805.306.368 byte, heap 192 MiB; peak Working Set quan sát 201.994.240 byte; không dùng riêng heap làm toàn budget |
|NiFi|Heap 1 GiB, cap 2 GiB, CPU 2; cgroup peak 2.147.504.128 byte, max events 5.758 ở mẫu cuối, có CPU throttling/reclaim, OOM/swap 0, restart 0. Chạm cap là giới hạn thực, không kết luận dư RAM |
|Host trong DB/backend; NiFi riêng|244 và 10 mẫu; Available thấp nhất lần lượt 5.685.809.152 và 4.421.599.232 byte, đều trên reserve 20% của host. Không suy không paging hoặc NFR-009 PASS |
|Tầng 05|Required 8.201.696.871 byte (7,638 GiB); 17 mẫu từ 17:12:18 đến 17:15:13. Available cuối 5.928.534.016 byte (5,521 GiB), thiếu 2.273.162.855 byte = 2.167,857 MiB (2,117 GiB). Không có ba mẫu liên tiếp đủ |

Ngân sách tầng 05 = ceil(20% × 16.849.293.312 + NiFi 2 GiB + MySQL 1 GiB + toàn Spring 0,75 GiB + helper tối thiểu 0,75 GiB). Helper được tách JVM đã tính riêng, dùng Working Set và margin 256 MiB; không cộng VM vào host hoặc trừ hai lần RAM đang dùng. Trial MySQL 768 MiB/Spring 512 MiB **NOT_RUN**, không mặc định đạt hoặc tự giảm cap để ép chạy.

Backend cuối graceful exit 0; MySQL và NiFi exit 0/OOM false/restart 0; relay/helper của phiên đã kết thúc, listener 13308/18089/18443 đóng. Cả 72 protected container metadata và passive listener 8080 khớp trước/sau; không truy vấn nội dung DB/Env/log/credential được bảo vệ. Metadata equality không chứng minh DB contents equality. Giữ toàn bộ volume, schema, raw, state, fixture và failed-attempt evidence, không prune/delete/clean.

## 9. Source, QA và trạng thái nhiệm vụ

347 hash kế thừa, gồm hai flow gốc, application source trước phiên, formal baseline/specs và HTML, được kiểm lại. Chỉ **thêm** 2 Java lifecycle/test, thư mục `dataflow/nifi/integration/`, combined JSON và 2 báo cáo B; không sửa các file kế thừa. Kết quả chi tiết/count/hashes ở `final-qa.json`, kiểm metadata ở `final-safety.json` trong [evidence run](../../../runtime/target/g3b2b-20261228T085848196Z-b181fea9/checkpoint.json). UTF-8, links, syntax, XML, source safety, diff checks và secret scans được ghi phạm vi thực; scan không đọc/decrypt secret cũ hoặc private repositories.

| Task / gate | Kết luận |
|---|---|
|DF-G3-T005 / T006|PARTIAL; còn full pipeline và discovery/restart acceptance |
|DF-G3-T007 / T008|PARTIAL; giữ scoped technical proof G3B.2A, chưa nghiệm thu xuyên backend/DB |
|Gate 0|PARTIAL |
|Full Gate A/B/C/D/E|NOT_RUN; không nâng baseline/gate |
|G3B.2B|PARTIAL; tầng 05 BLOCKED_INSUFFICIENT_RAM |

Không commit/push/merge/deploy, không sửa Git config/ownership, HTML, AI hoặc database lịch sử. Không chạy G3B.2C/G3B.3/G4/G6/G9/P1/PRE01/Dashboard. Dừng tại checkpoint này.

## 10. Lệnh và đầu vào đã dùng

Đây là lịch sử với đường dẫn run rút gọn, **không phải hướng dẫn chạy lại fresh trên checkpoint cuối**. Commands không chứa credential; cấu hình nhạy cảm đi qua stdin/env của tiến trình con hoặc private storage mới. Exit/result của từng tầng được lưu ở evidence, lỗi setup ở mục 5 không bị đổi thành thành công.

| Lệnh / cơ chế | Kết quả |
|---|---|
|`powershell.exe -NoProfile -File dataflow/nifi/integration/build-offline.ps1 -RunDirectory <run> -Attempt 03`|Snapshot mới; Maven offline verify/repackage, exit 0, 198 tests |
|`node dataflow/nifi/integration/java-tool.mjs compile <run>`|Compile DatabaseTool Java 21, source/JAR hash pin; không dùng quyền SQL của ứng dụng để migrate |
|`node dataflow/nifi/integration/db-supervisor.mjs <run>`; nhánh setup recovery `--resume-owned --after=001`|Fresh một lần; recovery đã kiểm exact ownership và chỉ VALIDATED/no-op. Không lặp lệnh này sau checkpoint cuối |
|Command queue riêng của DB supervisor: `start-backend` → `api-cases` → `finish-api` → `stop`|JAR thật, case matrix, observer, stop backend trước DB; service/token không ở command line |
|`node dataflow/nifi/integration/compose-flow.mjs build <run>`; `node dataflow/nifi/integration/nifi-controller.mjs <run>`|Candidate và NiFi graph/import verification. Có một certified `--resume-created` trước lần start đầu; không phải generic restart |
|Metadata Docker chọn trường; `git diff --check`; `git diff --cached --check`; syntax/UTF8/link/hash checks|Chỉ đọc và lưu bằng chứng; không Git/Docker protected mutation |

## 11. G3B.2B-FIX01 — checkpoint source chưa hoàn tất

Ngày 28/12/2026 (+07:00). **FIX01 PARTIAL; G3B.2B PARTIAL.** Đây là phần bổ sung, không thay kết quả 01–04 hoặc history ở trên. Không có start/build/runtime, SQL mutation, đọc DPAPI hoặc gọi API mới trong FIX01. Evidence mới tại `dataflow/runtime/target/g3b2b-fix01-20261228/`.

| Nội dung A–K | Kết quả thực tế / giới hạn |
|---|---|
|A. Runner tầng05|SOURCE_PARTIAL: state sequencing + cleanup + fail-closed CLI; chưa nối real production adapters và chưa có execute entry point |
|B. File|7 module/test mới `tier05*.mjs` trong integration; append README và hai báo cáo. Runner/flow/application/migration cũ không sửa |
|C. Offline|25 unit/contract tests PASS, 0 fail/skip; dry-run/config PASS; không cộng 198 offline hoặc 18 API/SQL cũ vào số mới |
|D. Runtime từng tầng|NOT_RUN trong FIX01; kế thừa 01–04 còn hợp lệ. Chỉ đọc metadata chọn trường/passive8080 |
|E. Resume|Source primitive pin exact IDs/project/image/network/mount/UUID, credentials backup đúng run, migration chỉ VALIDATED/no-op. Chưa kiểm restore encrypted flow/identity/repositories/restart thực; không đánh SAFE_RESUME_RUNTIME_PASS |
|F. HTTPS|Source relay loopback18089/18099, CA/SAN validation upstream và certificate riêng phía NiFi; không disable TLS. Chưa có tunnel NiFi→host hoặc runtime certificate/hostname proof mới |
|G. E2E|Inventory 20 kịch bản, assertion COMPLETE/occurrences/receipts/counters/S10 audit/no-effect/bounded retry. Chưa triển khai đầy đủ driver publish/fault/restart/provenance/queue cho từng case; SOURCE_PREPARED, không E2E PASS |
|H. RAM|Budget hiện hành 8.201.696.871 byte; candidate 7.664.825.959 byte. Chỉ tính toán, không giảm guard hoặc sửa container retained |
|I. FIX02 dự trù|Vẫn 8.201.696.871 byte (giả sử total16.849.293.312, helper0,75GiB); tăng nếu helper/host/workload đổi. Không công nhận candidate thấp hơn trước đo kiểm riêng |
|J. Còn thiếu|Adapter wiring; tunnel TLS ngược; retained NiFi parameter binding; source producer + SQL/provenance/queue collection; fault/restart/revoke drivers; controller resource monitor/checkpoint continuation; thử tối ưu từng tầng |
|K. Bảo toàn|Metadata exact hai owned containers exited0 +72protected/passive8080 khớp. Không Git mutation, source AI, protected contents hoặc runtime mutation. Hash QA và changed paths ghi trong evidence FIX01 |

Tính candidate: MySQL768MiB so với peak610.480.128 byte còn 194.826.240 byte headroom; chưa đo startup/dirty pages/concurrency. Spring whole-process512MiB so với peak201.994.240 byte còn334.876.672 byte; peak Working Set cũ không phải bảo đảm upper bound. Các trần JVM hiện tại heap192+metaspace160+code32+direct32MiB chưa tính đầy đủ threads/native/GC; không coi Xmx là toàn budget. Helper giữ floor0,75GiB và margin256MiB; không Maven đồng thời runtime. NiFi đã có reclaim tại2GiB nên không giảm. Không chỉnh pagefile/WSL hoặc tắt ứng dụng.

**Chưa READY FOR FIX02.** Thiếu code kể trên là giới hạn source riêng, không quy thành blocker RAM. Ngưỡng7,64GiB không được dùng để ngăn làm source. T005–T008 PARTIAL; Gate0PARTIAL/fullA–ENOT_RUN; chưa G3B.2C hoặc phase khác.

## 12. FIX01 tiếp tục — nghiệm thu phạm vi source và kiểm thử độc lập

Ngày28/12/2026 (+07:00). **PASS_SCOPED_SOURCE_WITH_RUNTIME_LIMITATIONS.** Phần này cập nhật kết luận source chưa hoàn tất tại mục11, giữ lịch sử. **G3B.2B PARTIAL; full pipeline và20scenario runtime NOT_RUN.** Chưa thực thi FIX02 hoặc phase tiếp theo.

| Nội dung A–K | Kết quả cập nhật |
|---|---|
|A. Source runner|Entry phase05 nối đủ preflight → ownership → MySQL → backend → HTTPS → NiFi → connections/groups → producer/cases → SQL/evidence → cleanup. Có CLI dry-run/check-config và entry runtime bị guard bởi quyền FIX02 riêng |
|B. Files|17file integration mới; sửa7module FIX01 trước, nifi-start.sh và append3Markdown =28file source/docs trong continuation. Chi tiết path/bytes/SHA trong final-qa.json. Không sửa application hoặc3flowJSON |
|C. Offline/component|49unit/filesystem tests +5NiFi REST model contracts +7TLS localhost thật =61PASS,0fail/skip. Không cộng rerun,25test lịch sử hoặc198tests application kế thừa |
|D. Từng tầng runtime|Không start MySQL, NiFi hoặc Spring. Chỉ keytool bounded +Node TLS test riêng; không tối ưu runtime MySQL768/Spring512. Model contract không chứng minh REST runtime mới |
|E. Resume|ExactID/project/role/owner/image/caps/network/mount/UUID/account/TLS; VALIDATED/no-op. Backend giữ scope/raw owner/TLS và expiry. Opaque encrypted flow/keystore được hash payload, không hash tar metadata hoặc decrypt. NiFi boot hold, kiểm queues/UUID/hash trước schedule. Resume mơ hồ bị BLOCKED, không tự sửa dữ liệu |
|F. HTTPS|Relay host18099 → backend18089 kiểm CA/SAN; reverse18745 private trong NiFi qua Dockerexec/stdin/stdout, không publish LAN.7component tests kiểm hai TLS legs/negative SAN/CA/allowlist/ACK-loss model/body limit; tunnel Docker/Linux/NiFi còn cần FIX02 |
|G. E2E source|20scenario có driver; S10 cần20occurrence/4receipts/4audit, terminal UUID/hash thực; biên0/20/21/200/201, Unicode/native/multiline, manifest, replay/conflict, ACK-loss/retry, grants/revoke, rollback vàrestart08/09. Runtime tất cả NOT_RUN |
|H/I. RAM|Budget hiện hành8.201.696.871bytes, candidate7.664.825.959bytes chưa được đo/áp dụng. Giữ guardWindows20%, NiFi2GiB/heap1GiB, MySQL1GiB, Spring0,75GiB, helper≥0,75GiB. Cần screen mới tại FIX02 |
|J. Còn thiếu để chạy toàn tuyến|Quyền FIX02 rõ ràng, fresh screening +VM/disk headroom, stopped-storage/credential validity và real network/REST/runtime acceptance. Không còn adapter chỉ để trống; code mới vẫn có thể phát hiện vấn đề khi chạy thật, không cam kết runtime PASS |
|K. Bảo toàn|Không đọc DPAPI retained, không start protected/owned containers, không SQL/API nghiệp vụ thật ngoài TLS synthetic riêng. Metadata/hash/status/ports và scope QA được lưu trong evidence continuation |

Source inventory và lệnh ở [README checkpoint mới](../../../nifi/integration/README.md#checkpoint-mới-nhất--fix01-tiếp-tục-source-đã-nối-đầy-đủ). Evidence mới tại `dataflow/runtime/target/g3b2b-fix01-continue-20261228/`: baseline, offline-tests.tap, nifi-contract-tests.tap, dry-run.json, final-safety.json, final-qa.json và checkpoint.json. TLS test record riêng tại `g3b2b-fix01-components-1798460692903/result.json`; password mới chỉ ở memory/env, không đưa identity private vào gói review.

### 12.1. Budget trước/sau phương án tối ưu

| Thành phần | Hiện hành / cơ sở | Candidate / giới hạn |
|---|---|---|
|Windows reserve|ceil20%×16.849.293.312 =3.369.858.663bytes|Giữ nguyên, không chỉnh pagefile/WSL/ứng dụng |
|NiFi|2.147.483.648bytes/heap1GiB/CPU2; peak cũ2.147.504.128, có reclaim|Không giảm |
|MySQL|1.073.741.824bytes/CPU1; peak610.480.128|805.306.368bytes, margin194.826.240 so peak cũ. Chưa đo startup/concurrency nên NOT_VALIDATED; không đổi cap/volume retained |
|Spring whole-process|805.306.368bytes; Working Set peak201.994.240|536.870.912bytes chưa đo. Heap192+meta160+code32+direct32MiB =416MiB; dự trù32stack×512KiB=16MiB còn80MiB cho native/GC/TLS. Thread/native chưa có NMT proof, không coi tổng này là upper bound |
|Helper|805.306.368bytes floor; tăng theo RSS riêng +256MiB|Giữ floor; loại backendPID đã tính khỏi helper để không cộng hai lần; đóng helper của phiên khi hết việc |
|Tổng ban đầu|8.201.696.871bytes =7,638GiB|7.664.825.959bytes =7,138GiB; chỉ estimate, không làm ngưỡng start FIX02 |

Số đo của TLS unit dùng budget riêng4.712.035.943bytes, đạt3mẫu≥10s +mẫu thứ4 trước khởi động. Đây không là đo full stack hoặc resource optimization. Quá trình unit không có OOM của workload server, không chứng minh NFR-009. Max events/reclaim NiFi cũ vẫn là giới hạn cần quan sát khi FIX02.

### 12.2. Quy tắc proof và các giới hạn tiếp tục

SQL COMPLETE không tự làm case PASS: success collector giữ STOPPED đến khi chụp terminal Original UUID/content hash; fence cả processor và port trước khi drain success. ERROR giữ nguyên. Rerun ledger không reset retry counter hoặc generation. Manifest SELECT before/after không được đổi business data. ACK-loss hook đòi receipt SQL thực trước khi drop response; test TLS độc lập chỉ dùng receipt model và được phân loại riêng.

429/503 có kiểm soát là transport injection ở relay, ghi riêng request nhận tại relay, request thực chuyển backend, injected response và unknown transport outcome.409 conflict dùng phản hồi backend thật qua NiFi; không sửa file đã publish, dùng producer ở location mới với cùng generation để kiểm âm. Rollback1142 đi qua service/SQL fault rồi release chunk NiFi thật; không mô tả fault đó là HTTP-injected.

F04-08/09 driver restart sạch, không tự mô tả là crash. Giữ encrypted flow, key, raw và repositories; source mới đặt autoResumeState=false để không tự gửi request trước kiểm chứng. Credential hết hạn, source/JAR drift, queued ownership không rõ hoặc active retained instance ngoài lease đều fail closed. Full recovery với những trạng thái đó cần review riêng; không được gọi source này là đã chứng minh mọi dạng crash.

T005–T008 tiếp tục PARTIAL; Gate0 PARTIAL/fullA–E NOT_RUN. Không Git mutation, deployment, G3B.2C/G3B.3/G4/G6/G9/P1/PRE01 hoặc Dashboard setup. Source sẵn sàng bước vào lượt FIX02 **có điều kiện**, không phải nghiệm thu tích hợp.

## 13. FIX02A — Đo RAM và tối ưu từng dịch vụ, 29/12/2026

**PARTIAL_DOCKER_BLOCKED_SPRING_PROFILE_VERIFIED.** Hoàn thành phần đủ điều kiện: đo Windows và3chu kỳ Spring riêng. MySQL/NiFi BLOCKED vì thiếu engine/VM, không phải dùng ngưỡng7,64GiB chặn các phép đo riêng. Dừng FIX02A; chưa FIX02B, chưa toàn tuyến.

Session mới: `dataflow/runtime/target/g3b2b-fix02a-20261229T014746909Z-11b83bd8/`. Root/branch/HEAD khớp checkpoint,391hash source kế thừa khớp trước sửa; không Git mutations. Active JAR giữ SHA-256 `0b4feb10ad438215c335df72c1275d6c0d6d15b6880a394ae1733c3e33d4ba2b`, Java21; không build Maven. AGENTS hash không đổi. Phạm vi chỉ thêm6tool/test có prefixfix02a trong integration và append3Markdown này. Không sửa entry toàn tuyến, application, migration, frontend, HTML hoặc3flowJSON.

### 13.1. Điều kiện môi trường và inventory

Linux Engine tại endpoint đã xác minh trả named pipe not found trước và sau. Read-only `wsl --list --verbose` xác minh Ubuntu/docker-desktop Stopped; không exec vào VM hoặc khởi động/chỉnh cấu hình nó. Lượt đọc WSL trong sandbox không thành công, lượt tool-approved read-only thành công; không sửa ACL/quyền hệ thống. Vì vậy inventory containers/networks/volumes hiện tại, image cache/digests và VM/disk headroom Docker **UNKNOWN/NOT_VERIFIED**, không dump inspect hoặc tìm DSN khác. Không suy mọi container cũ stopped chỉ từ WSL status, không dùng mốc72 làm current inventory.

MySQL B UUIDad9f9d47-029f-11f2-9c36-fa548c67da39 và hai full container IDs chỉ đọc từ hồ sơ công khai để loại trừ, không dùng cấp quyền. Không query SQL/mount/copy/đọc volume hoặc mở DPAPI cũ. DPAPI riêng session mới dùng Protect để lưu, chỉ Unprotect trong bộ nhớ khi scan cuối; không mở backup cũ. Quá trình seal không có app/service nào còn dùng các token đó. Không start/stop/rebuild AI hoặc gọi HTTP/TCP8080. Chỉ netstat thụ động trước/sau, kết quả khớp.

### 13.2. Windows, screening và tải đo

Host total16.849.293.312byte, R=ceil20%=3.369.858.663byte. Helper Working Set lớn nhất quan sát233.943.040byte (223,105MiB), loại PID backend khỏi helper; cộng256MiB vẫn thấp hơn floor768MiB, nên H=805.306.368byte. Registry đo owner Node/sampler/client descendants; đây là sampled maximum, không khẳng định đỉnh tuyệt đối của mọi allocation.

Available trước probe7.977.381.888byte =7,429516GiB; sau các probe và monitor chính đã dừng8.116.678.656byte =7,559246GiB (3mẫu post-cleanup, chọn mẫu cuối). Min toàn phiên7.728.697.344byte =7,197910GiB, cao hơn reserve4.358.838.681byte.225mẫu GlobalMemoryStatusEx/QPC; gap lớn nhất1.365,754ms, không mất monitor bắt buộc hoặc guard event. Global pages-input tối đa736pages/s, output0 trong mẫu; không gán paging host cho Java hoặc tuyên bố JVM swap0. Commit/load/CPU/paging/disks/process metrics có trong host-samples.ndjson vàCSV.

| Probe | Ngưỡng start byte | 3mẫu Available đạt, cách≥10s | Mẫu4 screening | Check thêm ngay trước spawn |
|---|---:|---|---:|---:|
|Spring baseline768|4.980.471.399|7.929.286.656;7.921.868.800;7.906.914.304|7.929.913.344|7.939.330.048 |
|Spring candidate512/cycle1|4.980.471.399|7.927.046.144;7.921.311.744;7.932.739.584|7.931.805.696|7.914.561.536 |
|Spring candidate512/cycle2|4.980.471.399|7.965.405.184;8.001.761.280;8.041.508.864|8.040.579.072|8.035.856.384 |
|MySQL1GiB /768MiB|NOT_RUN|BLOCKED trước screen vì engine thiếu|N/A|N/A |
|NiFi2GiB|NOT_RUN|BLOCKED trước screen vì engine/VM thiếu|N/A|N/A |

Candidate vẫn screen bằng baseline service768MiB như đã yêu cầu. Ngoài screening3+1 còn check độc lập mới trước spawn; không đếm thành test mới. Keytool chạy riêng sau screening cho helper budget512MiB, không cùng Spring. Thời điểm process bắt đầu08:53:49,08:54:53 và08:55:59 (+07:00), các lượt tuần tự, có phục hồi RAM sau mỗi stop.

Profile: JAR thật, TLS CA/SAN localhost được kiểm, bind127.0.0.1:18089, DB/ingestion false, clients rỗng. Socket audit theo đúng PID ở readiness và sau từng round chỉ thấy loopback server, không outbound DB. Static conditional DB/ingestion +explicit config được kiểm trước chạy; sampling socket không là bằng chứng loại bỏ mọi transient ngắn hơn mẫu. Không thêm endpoint hoặc đổi security. Mỗi cycle: readiness timeout →idle10s →3round×80request, concurrency2, delay50ms/worker →cooldown5s →stop bằng IntegrationProcessControl.241TLS response401/cycle, tổng723response đúng DF_SERVICE_AUTH; không dữ liệu nghiệp vụ, không authenticated handler, JDBC, parser, ingestion hoặc transaction.

### 13.3. Kết quả Spring trong đúng profile đã chạy

| Chỉ số | Baseline768/1 | Candidate512/1 | Candidate512/2 |
|---|---:|---:|---:|
|Startup readiness|3.437ms|3.086ms|3.251ms |
|Live process samples|37|37|37 |
|Sampled peak Working Set byte|182.132.736|187.400.192|184.180.736 |
|OS PeakWorkingSet tại mẫu live cuối byte|193.851.392|201.220.096|192.503.808 |
|Sampled peak Private Bytes|171.098.112|176.353.280|173.977.600 |
|Min host Available|7.762.833.408|7.728.697.344|7.840.948.224 |
|Max NMT committed qua snapshots|138.842.112|134.969.344|138.658.816 |
|Max threads quan sát|26|26|26 |
|Auth/TLS requests|241|241|241 |
|Latency p95|3,059ms|3,119ms|2,932ms |
|App CPU trung bình,1core=100%|19,170%|16,474%|18,035% |
|GC IDs riêng /max pause|41 /37,019ms|39 /33,751ms|40 /38,268ms |
|Stop ms /exit|105 /0|103 /0|104 /0 |
|Cgroup/reclaim/container swap|N/A,host JVM|N/A,host JVM|N/A,host JVM |
|Per-process Windows swap /direct usage|UNKNOWN /UNKNOWN|UNKNOWN /UNKNOWN|UNKNOWN /UNKNOWN |
|Functional profile|PASS_SCOPED|PASS_SCOPED|PASS_SCOPED |

Sampled peak không phải đỉnh tuyệt đối cả lifetime; OS high-water mark được đọc khi process còn sống, không suy về khoảng sau mẫu cuối. NMTsummary/baseline/diff, GC.heap_info, Compiler.codecache vàGC log được giữ theoPID/creationTime đã kiểm, không attach PID không rõ. NMT committed/reserved không cộng với Working Set hoặc Private Bytes, cũng không gọi reserved virtual là RAM vật lý. CPUhost đỉnh29,021/29,086/34,336% còn gồm ứng dụng khác, không quy hết cho probe.

Baseline JVM: heap192MiB, meta160, code32, direct32, stack512KiB, ActiveProcessorCount2, SerialGC. Candidate: heap160, meta128, code32, direct16, stack512KiB, cùng thread/CPU/function profile. Cả hai NMTsummary enabled; overhead NMT riêng UNKNOWN, không làm ablation. Tomcat max12threads, total thực quan sát26. Direct actual chưa có MXBean/agent nên UNKNOWN, không tắt guard hoặc thêm endpoint để đo. Không có OutOfMemoryError trong stdout/GC logs, exit0, không restart bất thường. Không khẳng định không host paging hoặc Windows workload swap0.

**Đánh giá:**512MiB đáp ứng tải DB-off/auth-denial đã đo, nhưng candidate1 có WS/private cao hơn baseline, candidate2 private cũng cao hơn. Chưa có bằng chứng giảm RAM thực dùng hoặc cải thiện hiệu năng có ý nghĩa. Không đủ xác nhận512MiB cho Spring tích hợp. Giữ budget768MiB chính thức; confidence giới hạn bởi baseline1/candidate2, idle/tải nhẹ, OS cache và tải nền không được kiểm soát bằng cách dừng ứng dụng.

### 13.4. MySQL và NiFi

MySQL baseline1GiB vàcandidate768MiB: BLOCKED_ENGINE_ENDPOINT_MISSING, không tạo container/network/volume/account/schema hoặc mở JDBC. Startup/idle/load/TLS/commit/rollback/restart/fingerprint mới NOT_RUN; mọi peak mới UNKNOWN. NiFi2GiB/heap1GiB/CPU2: cũng BLOCKED, không import graph, mở encrypted flow/key/repository hoặc thực hiện REST mới. Restart trên resource mới NOT_RUN. Các peak610.480.128byte MySQL và2.147.504.128byte NiFi ở run B vẫn là lịch sử, không là số đo FIX02A.

### 13.5. Bốn ngân sách FIX02B

Các phép cộng sau là dự toán, **không cộng peak đơn lẻ thành peak đồng thời**. H thực đo vẫn dùng floor768MiB; R theo total hiện tại. So với mẫu post-cleanup8.116.678.656byte:

| Phương án | MySQL/Spring MiB | Budget byte | GiB | Dư/thiếu byte, MiB | Áp dụng B retained |
|---|---|---:|---:|---|---|
|Giữ baseline|1024/768|8.201.696.871|7,638425|Thiếu85.018.215;81,080MiB|Giữ budget này, vẫn thiếu tại mẫu cuối |
|Chỉ giảm Spring|1024/512|7.933.261.415|7,388425|Dư183.417.241;174,920MiB|Chưa duyệt:512chỉ đo DB-off |
|Chỉ giảm MySQL|768/768|7.933.261.415|7,388425|Dư183.417.241;174,920MiB|Không áp dụng: B cap1GiB,768chưa thử |
|Giảm cả hai|768/512|7.664.825.959|7,138425|Dư451.852.697;430,920MiB|Giả định cả hai, không áp dụng B |

Docker VM lúc đo đang dừng; sau khi engine hoạt động Available và phụ phí sẽ khác. VM headroom/Docker disk UNKNOWN, không được coi các số dư trên là READY hoặc thay ngưỡng chính thức. MySQL B cap1GiB được giữ, không trừ256MiB hypothetical. FIX02B cần quyền riêng, engine/read-only inventory/image/ownership/VM/disk hợp lệ rồi3mẫu≥10s+mẫu4 mới, budget ít nhất8.201.696.871byte với total/H hiện tại, tăng nếu helper/host đổi.

Nếu chỉ còn5GiB Available: với total/H tham khảo, Spring riêng cần4.638425GiB vàMySQL riêng4.888425GiB có thể đủ nhưng phải screen/cóengine; NiFi riêng5.888425GiB phải hoãn. Không dùng ngưỡng full stack chặn source/unit test hoặc Spring riêng. Trong môi trường hiện tại chỉ Spring thực sự chạy được vì Docker chưa khả dụng. Không tự chuyển máy, nâng RAM, tắt app hoặc chỉnh pagefile/WSL.

### 13.6. Bảo toàn, QA và giới hạn evidence

| Tài nguyên phiên | Số /trạng thái |
|---|---|
|Spring app PID|7864,12452,12504; đúng creationTime; tuần tự, tất cả exit0 |
|Monitor chính|225sample, exit0; sau đó đo thêm3post-cleanup, không còn dịch vụ thử |
|Loopback18089|Dùng lần lượt, đóng sau từng stop;18089/18099/18443/13308 không listener khi kiểm cuối |
|Docker container/network/volume mới|0/0/0; không gọi lệnh Docker mutation |
|Private TLS/credential mới|Encrypted PKCS12 +DPAPI riêng current user trong session; profiles sealed, clients rỗng, không token còn dùng bởi process sống |
|Run B/AI/G2B/G2C/G3A|Không truy cập contents, env, credential, DB, volume hoặc đổi trạng thái. Current Docker metadata NOT_VERIFIED doengineunavailable |
|Listener8080|Thụ động trước/sau khớp, không kết nối hoặc probe |

Tools mới:6files prefixfix02a; default dry-run, single-trial gate, reject8080/protected IDs và không có full-stack/resume flags.9unit tests mới PASS, không cộng61history. JSON/NDJSON/CSV,NMT/GC,screens/results vàcode/hash manifest ở session. Analyzer ban đầu gặp stderr.log không tồn tại vì process không emit stderr; đã sửa đọc đúng absence (không bịa file hoặc sửa số đo). Source instrumentation được syntax/unit check trước launch; byte hash instrument mới ghi trong lúc đo sau baseline startup, không mô tả là hash lưu trước probe đầu. App/JAR391hash kế thừa được kiểm trước từng trial và cuối phiên. Sau runtime chỉ bổ sung preflight/analyzer và guard cho lần chạy tương lai; không thay logs hoặc cấu hình đã đo.

Hồ sơ toàn vẹn cuối:final-qa.json, final-safety.json, analysis.json, host-samples.csv, docker-skipped-attempts.json, checkpoint.json. Pattern/live-value scan chỉ dùng secret của session mới, không mở backup cũ; không đưa private fixtures vào scan/public docs. Không thay đặc tả/kế hoạch, application, migration, frontend/HTML, Git config/ownership hoặc commit/push/merge/deploy. Metadata khớp của listener không chứng minh Docker/DB contents. **FIX02A PARTIAL; G3B.2B/T005–T008 PARTIAL; Gate0PARTIAL/fullA–ENOT_RUN.** Không SAFE_RESUME_RUNTIME_PASS, không READY tuyệt đối; dừng chờ FIX02B riêng.

## 14. FIX02A continuation — 29/12/2026

**PARTIAL_NIFI_RESTART_BLOCKED_MYSQL_AND_NIFI_STARTUP_VERIFIED.** Docker đã hoạt động, MySQL hai cấu hình và NiFi startup/import đã được kiểm trên tài nguyên mới. NiFi restart chưa chạy vì screening không đạt. Đây là cập nhật mục 13, không thay lịch sử bằng runtime PASS toàn tuyến.

Session: `g3b2b-fix02a-continue-20261229T022712244Z-72412378`. [Analysis](../../../runtime/target/g3b2b-fix02a-continue-20261229T022712244Z-72412378/analysis.json), [CSV](../../../runtime/target/g3b2b-fix02a-continue-20261229T022712244Z-72412378/host-samples.csv), [verification](VERIFICATION.md#11-fix02a-continuation--29122026). Root/branch/HEAD khớp checkpoint. 397 file kế thừa và JAR được đối chiếu trước thử nghiệm; instrument pin lưu trước từng attempt. JAR SHA-256 vẫn `0b4feb10ad438215c335df72c1275d6c0d6d15b6880a394ae1733c3e33d4ba2b`. Không chạy lại Spring: 3 chu kỳ / 723 phản hồi / 225 mẫu của session sealed chỉ là bằng chứng kế thừa, không cộng vào số mới.

### 14.1. Docker, AI và phạm vi bảo vệ

Engine 29.5.3, Compose 5.1.4, Linux amd64; VM báo RAM 8.162.787.328 byte, 12 CPU. Preflight VM MemAvailable 7.342.190.592 byte, Docker disk free 960.702.066.688 byte; đây là RAM VM, không cộng vào RAM Windows. Image cache được đối chiếu cả OCI index và manifest Linux amd64:

| Image | OCI index | Platform manifest |
|---|---|---|
| MySQL 8.4, runtime 8.4.10 | `c831a0f11348d402b43d77453e17d770be2eef356615a2823fe0f5a0d6c8b9af` | `ef9038553b7ea407704f16770e407ffd32f5566f125d0d94f63ff736af1d43f8` |
| Apache NiFi 2.13.0 | `bc4f695c6ae29c51b68062a16463fb4f6c93ccac8609e774d5097af0be034672` | `2a5dfd6edfe780ac2cfce75db5532edc988f0e566f17fa9e426c37a79284003c` |

Inventory ban đầu: 74 container, 36 network, 105 volume. Tất cả container đã ở trạng thái exited, gồm năm container thuộc `utbridora-permissions-20261212`; không có AI auto-start quan sát được. Passive listener 8080 rỗng trước/sau. Metadata từng resource ban đầu khớp cuối phiên, không suy an toàn từ số lượng bằng nhau. Không dump Env/command/secret/log của hệ thống khác, không đọc AI worktree/Git/DB hoặc backup cũ. Không start/stop AI, engine hay WSL. Chỉ đọc VM đang Running; không khởi động distro để kiểm tra.

### 14.2. RAM, overhead và admission

Host total 16.849.293.312 byte; reserve R = 3.369.858.663 byte. Helper Working Set cao nhất quan sát 373.010.432 byte (355,730 MiB); cộng 256 MiB vẫn dưới floor 768 MiB, nên H = 805.306.368 byte. Helper gồm Node, sampler, client/JVM bounded và Docker CLI do phiên tạo, không có Spring service trong lần này.

Available đầu phiên sau khi Docker hoạt động: **6.594.674.688 byte / 6,141769 GiB**. Sau mọi workload/monitor liên tục đã dừng: ba mẫu 5.991.186.432; 5.983.100.928; **5.990.395.904 byte / 5,578991 GiB**. Không diễn giải chênh lệch này thành leak hoặc quy hết cho một dịch vụ; có cache VM và tải nền không được kiểm soát bằng cách đóng ứng dụng.

Có **1.219 mẫu liên tục mới** trên 8 attempt, max gap 2.638,323 ms; không cộng lại bản sao mẫu trong screening/CSV hoặc 225 mẫu cũ. Available thấp nhất 4.349.825.024 byte, trên R 979.966.361 byte. Sampling cgroup có gap tới 4,202 giây do query/inspection; dùng kernel high-water mark được đọc trong lúc chạy, không gọi đây là đỉnh lifetime sau mẫu cuối. Commit/paging/CPU/đĩa nằm trong NDJSON; host paging không được coi là swap của workload.

Các giá trị dưới đây là byte. Mỗi bộ ba cách nhau ít nhất 10 giây; sau mẫu 4 còn có kiểm fresh ngay trước lệnh start được lưu ở `immediate-cycle*.json`.

| Profile / cycle | Ngưỡng | Ba mẫu đạt | Mẫu 4 | Check thêm trước start |
|---|---:|---|---:|---:|
| MySQL baseline / 1 | 5.248.906.855 | 6.510.477.312; 6.537.560.064; 6.599.589.888 | 6.619.090.944 | 6.615.523.328 |
| MySQL baseline / 2 | 5.248.906.855 | 6.295.486.464; 6.322.073.600; 6.461.595.648 | 6.455.586.816 | 6.454.439.936 |
| MySQL candidate / 1 | 5.248.906.855 | 6.372.302.848; 6.431.674.368; 6.449.594.368 | 6.445.641.728 | 6.430.715.904 |
| MySQL candidate / 2 | 5.248.906.855 | 6.146.035.712; 6.257.868.800; 6.304.677.888 | 6.298.804.224 | 6.298.312.704 |
| NiFi / 1, attempt cuối | 6.322.648.679 | 6.749.138.944; 6.766.735.360; 6.805.835.776 | 6.768.050.176 | 6.767.337.472 |
| NiFi / restart | 6.322.648.679 | Không có bộ ba đạt | Không có | Không start |

Candidate MySQL vẫn dự trù baseline 1 GiB lúc startup; không dựa vào cap 768 MiB để giảm guard. Trước mỗi start còn kiểm lại source/JAR, ownership, VM headroom ít nhất cap + 256 MiB, disk free và port loopback. Không Maven trong lúc đo.

### 14.3. MySQL baseline và candidate

Canonical baseline: `mysql-baseline-20261229T024855793Z-3d7484`; candidate: `mysql-candidate-20261229T025203843Z-97cf69`. Mỗi bên có container/network/volume mới, CPU 1, buffer pool 128 MiB, max connections 20, swap cap 0, cùng image và tải. `memory.max`, `memory.swap.max`, `cpu.max` được kiểm trực tiếp trong mỗi chu kỳ.

| Kết quả | Baseline 1.024 MiB | Candidate 768 MiB |
|---|---:|---:|
| Server UUID mới | `8889e3dc-0332-11f2-aca6-f2d0646b096a` | `f8030897-0332-11f2-961d-d2e360df4256` |
| Canonical cycles | 2 | 2 |
| Readiness lần đầu / restart | 11.244 / 3.453 ms | 11.148 / 2.082 ms |
| Cgroup peak | 504.569.856 byte / 481,195 MiB | 504.446.976 byte / 481,078 MiB |
| Khoảng tới cap theo peak đã đọc | 542,805 MiB | 286,922 MiB |
| Host Available min trong attempt | 5,653202 GiB | 5,489422 GiB |
| OOM / swap / memory.max events | 0 / 0 / 0 | 0 / 0 / 0 |
| Stop hai lần, SIGTERM; exit | 1.871 / 1.878 ms; 0 / 0 | 1.909 / 1.904 ms; 0 / 0 |
| SQL CLI latency p95, cycle 1 / 2 | 269 / 393 ms | 286 / 438 ms |
| Server batch20 commit, cycle 1 / 2 | 12.116 / 8.860 µs | 11.575 / 8.595 µs |
| Trạng thái | PASS_SCOPED | PASS_SCOPED |

Quy trình mỗi bên: xác minh fresh empty schema và UUID khác các DB bảo vệ → tạo account synthetic riêng → FRESH V1–V3 đúng một lần → validate/no-op → quan sát 12 bảng, FK 20 / UNIQUE 35 / CHECK 28 → tạo thêm bảng thử `fix02a_probe` riêng instance → idle 10 giây → batch 20 dòng commit, một rollback và 2 worker × 10 commit → SELECT độc lập bởi observer → cooldown → stop mềm → screen mới → restart cùng container/volume → so UUID, fingerprint toàn bộ dữ liệu thử và checksums migration trước khi ghi thêm → VALIDATED/no-op.

Mỗi cycle có 40 dòng mới; kết quả sau hai cycle là 80 dòng, SUM(n)=4.760, 80 ID khác nhau, payload đúng và không dòng rollback. Cả hai giữ nguyên fingerprint sau restart. Native TCP client dùng TLS 1.3 và VERIFY_CA với CA của chính instance mới; account REQUIRE SSL. Guarded migration/JDBC helper dùng REQUIRED, **chưa VERIFY_IDENTITY**. Bootstrap Unix socket ghi riêng, không coi là TLS proof.

SQL latency qua CLI gồm chi phí spawn Docker/client, không phải latency SQL thuần. Server batch time được ghi riêng. CPU throttling có quan sát (nr_throttled tối đa 33 mỗi profile), dù không memory reclaim/max event. Raw CPU/stat/delta có trong analysis và cgroup NDJSON; không lấy throttled time làm host CPU usage.

Cap giảm 256 MiB nhưng peak thực chỉ thấp hơn **122.880 byte / 0,117 MiB**. Tải nhỏ, cache chia sẻ và thời điểm quan sát không cho phép kết luận tiết kiệm RAM vật lý 256 MiB. Candidate chỉ được xác minh cho profile SQL synthetic này; không thay cap B hoặc budget tích hợp. Không Spring, ingestion transaction hay NiFi trong các phép đo MySQL.

### 14.4. NiFi: startup/import đạt, restart bị chặn

Attempt có runtime: `nifi-20261229T030039978Z-c44833`. Instance/9 volume mới, heap 1 GiB / cap 2 GiB / CPU 2, internal network, không published port. HTTPS byte relay chỉ bind loopback 18443 vào full ID đã kiểm; CA/SAN được xác minh, credential synthetic mới qua stdin, không nằm trong CLI/log/source.

| Kiểm chứng | Actual |
|---|---|
| Readiness / stop | 27.656 ms / 1.915 ms, exit 0; SIGTERM, không force kill |
| Installed runtime | NiFi 2.13.0; JRE 21.0.13.1; UID 1000; 120 NAR |
| Installed catalog | 294 processor types / 128 controller service types; đủ type/bundle được flow tham chiếu |
| Graph | 2 PG nghiệp vụ + wrapper; 18 processor / 10 loại / 4 CS ENABLED / 60 connection |
| Trạng thái | Tất cả processor/port STOPPED, active thread 0, queue 0; không review-copy graph |
| Semantic check | Download graph so với source gốc khớp; lưu hash cấu trúc và parameter, không công bố giá trị parameter |
| Cgroup peak / cap | 2.147.500.032 / 2.147.483.648 byte; high-water quan sát nhỉnh cap 16 KiB, không diễn giải thành trần RAM mềm |
| Pressure | memory.max events 6.154; pgscan 310.894; pgsteal 308.524; nr_throttled 277 |
| OOM / workload swap / Docker auto-restart | 0 / 0 / 0 |
| Heap / GC | Max heap REST 1.024 MB; heap used 783,5 → 799,5 → 209 MB. Young GC 19 → 20 lần, 471 → 483 ms; concurrent GC 10 lần / 56 ms; old GC 0 |
| Runtime business load | 0 producer file; 0 ingestion/business request; 101 REST quản trị, không tính thành 101 test |

Đây là **PASS_SCOPED cho startup/catalog/import/STOPPED graph**, không là throughput hoặc reliability PASS. Reclaim/throttling ngay cả khi graph STOPPED cho thấy cap 2 GiB có áp lực; không giảm heap/cap. Processor scheduling, producer, ACK loss, backend/MySQL E2E và provenance lineage chưa chạy trong FIX02A.

Sau stop, restart được screen bằng cùng ngưỡng 6.322.648.679 byte. 18 mẫu / 176,903 giây, Available cuối 5.996.314.624 byte, thiếu 326.334.055 byte / **311,216 MiB**, không có chuỗi đạt. **Không restart; persistence sau restart, key/flow reload và parameter transition trên installed runtime NOT_RUN.** Source có nhánh VALIDATED giữ key/flow/repositories và explicit controller-service enable dưới hold policy; chưa coi source đó là runtime proof.

### 14.5. Attempt history và sửa lỗi runner

| Attempt | Kết quả và phạm vi bảo toàn |
|---|---|
| `mysql-baseline-20261229T023505400Z-35156b` | Default address pools cạn; dừng trước tạo network/container. Sửa chọn subnet private tường minh, đối chiếu Docker/Windows/VM routes; không xóa network cũ |
| `mysql-baseline-20261229T023654567Z-1b73b3` | Guard phát hiện Windows bind path khác biểu diễn Linux Desktop. Sửa quy đổi chính xác `/run/desktop/mnt/host/d/` ↔ `D:/`, không nới sang path lân cận. Giữ container CREATED, chưa start |
| `mysql-baseline-20261229T023908746Z-6d45f9` | Cycle đầu đạt. Poll restart đọc nhầm exit 0 cũ trước khi start hoàn tất; kiểm lại exact ID thấy instance mới của phiên đang chạy, gửi SIGTERM và xác nhận exit 0. `restart-poll-recovery.json` giữ actual trước/sau; không dùng snapshot cleanup ban đầu làm bằng chứng cuối |
| `mysql-baseline-20261229T024346977Z-13bcd3` | Hai cycle functional/restart PASS; giữ riêng. Sau đó bổ sung kiểm cap thực cgroup, đo hai canonical profile bằng cùng instrument; không cộng lại cycle này vào canonical count |
| `nifi-20261229T025535667Z-4cd6b0` | Screening 3 phút không có bộ ba đạt; giữ CREATED, chưa start |
| NiFi attempt runtime mới | Chỉ thêm một attempt sau khi 3 mẫu hậu cleanup mới đều vượt ngưỡng. Vẫn screen 3+1 lại, không dùng mẫu hậu cleanup để cấp quyền start; startup đạt, restart sau đó bị chặn như mục 14.4 |

Start đã sửa thành chờ Docker detached-start acknowledgement rồi mới attach stdin; so StartedAt để phân biệt exit cũ với lần chạy hiện tại. Stop có barrier với resource observer, đợi attach helper đóng, không SIGKILL/remove container. Test hồi quy giữ nguyên assertion trạng thái mới. Tất cả lỗi, logs và fixture của attempt trước giữ riêng; không repair/reset dữ liệu để ép PASS.

### 14.6. Bốn ngân sách và khả năng FIX02B

R/H thực đo như mục 14.2; NiFi luôn 2 GiB. Các dòng giảm là dự toán, không phải phép thử đồng thời. So với Available cuối 5.990.395.904 byte:

| MySQL / Spring MiB | Budget byte | GiB | Thiếu byte / MiB | Áp dụng B retained |
|---|---:|---:|---|---|
| 1024 / 768 | 8.201.696.871 | 7,638425 | 2.211.300.967 / 2.108,861 | Guard hiện hành giữ nguyên |
| 1024 / 512 | 7.933.261.415 | 7,388425 | 1.942.865.511 / 1.852,861 | Spring integrated 512 chưa kiểm |
| 768 / 768 | 7.933.261.415 | 7,388425 | 1.942.865.511 / 1.852,861 | Không áp dụng: B vẫn cap 1 GiB |
| 768 / 512 | 7.664.825.959 | 7,138425 | 1.674.430.055 / 1.596,861 | Hai giảm giả định; không áp dụng B |

**Chưa đủ điều kiện FIX02B trên trạng thái laptop đã đo.** Không kết luận laptop 16 GB luôn không chạy được; Available thay đổi theo workload và VM/cache. Không dùng peak riêng cộng thành bằng chứng toàn tuyến, không hạ guard 8.201.696.871 byte. Mẫu cuối còn thiếu 332.252.775 byte / **316,861 MiB** cho NiFi riêng; cần screening 3+1 mới khi có đủ RAM để hoàn thiện restart trước. Không auto-start lại vì một mẫu tăng.

Nếu chỉ còn 5 GiB, Spring riêng (~4,638 GiB) và MySQL riêng (~4,888 GiB) có thể được screen độc lập; NiFi riêng (~5,888 GiB) và full stack phải hoãn. Không đổi môi trường, đóng app, ép cache/pagefile/WSL hoặc coi nâng phần cứng là điều kiện bắt buộc. Sau NiFi restart còn phải review contract/ownership/credential/grants/queue/TLS tunnel của B; metadata phù hợp không chứng minh SAFE_RESUME_RUNTIME_PASS. Không mở DPAPI B, không tự gia hạn credential hoặc đổi lease.

### 14.7. Cleanup, kiểm thử và giới hạn

Tạo mới 7 container, 7 internal network, 23 volume. Cuối phiên: 5 container exited 0, 2 CREATED chưa từng start, không workload sống; network mới không endpoint. Giữ mọi volume/schema/fixture và evidence. Không biến CREATED thành exited bằng cách start thử. Helper/relay/monitor kết thúc, port riêng đóng. Các khoảng runtime khác container không overlap theo timestamps Docker, kể cả restart bị ngắt đã được khôi phục cleanup; không dựa vào mock single-service model làm bằng chứng duy nhất.

Bộ guard hiện hành **21/21 PASS = 9 kế thừa + 12 mới**. Các test mới kiểm CLI fail-closed, UUID cũ, identity/mount/cap/network, Docker Desktop path translation, subnet/route collision, stale exit 0, cap cgroup/swap/CPU, thiếu counter và OOM. Không cộng rerun, 61 FIX01 hoặc 198 build tests cũ. Canonical runtime mới: 4 MySQL cycles + 1 NiFi cycle; không cộng attempts/readiness/REST calls thành test mới.

9 file mới trong integration: `fix02a-docker-preflight.mjs`, `fix02a-trial-context.mjs`, `fix02a-docker-trial.mjs`, `fix02a-mysql.mjs`, `fix02a-nifi.mjs`, `fix02a-credentials.ps1`, `fix02a-mysql-start.sh`, `fix02a-nifi-start.sh`, `fix02a-docker.test.mjs`. Sáu tool cũ không đổi. Chỉ append README và hai báo cáo; không sửa app, migration, frontend/HTML, ba flow hoặc runner FIX02 chính thức. Hash/JAR/Git status, syntax/UTF-8/links, live-value/pattern scan và manifest ở `final-qa.json`, `secret-scan.json`, `resource-final-identities.json`, `final-safety.json` của session mới. Metadata không chứng minh contents của database cũ.

**FIX02A continuation PARTIAL; MySQL độc lập PASS_SCOPED; NiFi startup/import PASS_SCOPED; NiFi restart BLOCKED. G3B.2B/T005–T008 PARTIAL; Gate 0 PARTIAL; full Gate A–E NOT_RUN. FIX02B NOT_STARTED.** Không commit/push/merge/deploy, HTTP 8080 hoặc API ngoài. Dừng tại FIX02A.

## 15. FIX02A NiFi persistence — 29/12/2026

**PARTIAL_RESTART_BLOCKED_PERSISTENCE_NOT_RUN.** Đã thực thi đúng một lần runner NiFi-only trên một instance mới, import một lần, lưu snapshot A và kiểm storage sau stop. Restart không được cấp phép bởi RAM screening; snapshot B/C và persistence qua restart chưa chạy. Không dùng sự tồn tại của file/volume hoặc unit test để thay kết quả runtime còn thiếu.

Session mới `g3b2b-fix02a-continue-20261229T033502753Z-6716ce9a`. [Analysis](../../../runtime/target/g3b2b-fix02a-continue-20261229T033502753Z-6716ce9a/analysis.json), [CSV mẫu đo](../../../runtime/target/g3b2b-fix02a-continue-20261229T033502753Z-6716ce9a/host-samples.csv), [kết quả persistence](../../../runtime/target/g3b2b-fix02a-continue-20261229T033502753Z-6716ce9a/persistence-result.json), [verification](VERIFICATION.md#12-fix02a-nifi-persistence--29122026). Giữ nguyên mục 14 và toàn bộ session SEALED trước.

### 15.1. Baseline và phạm vi thực thi

Root/branch/HEAD khớp `feature/utb-dataflow` / `e5b2cc25ab62a050882fee15291412c9a5ab6f0f`. Đã đối chiếu 406 file kế thừa từ baseline + final manifest mới nhất, JAR và ba flow trước khi ghi. Baseline mới lưu trước sửa tool. Chỉ cho overlay runtime pin ở bốn tool FIX02A đã khai báo; không thay hash app/flow/JAR để cho drift qua. AGENTS hash giữ nguyên. Dùng các hàm preflight hiện có để kiểm Docker/VM/image/inventory; không dùng nhánh prepare legacy để chấp nhận checkpoint cũ không khớp.

Session purpose `NIFI_PERSISTENCE`, allowedRoles chỉ `nifi`, maxNewInstances=1, PREPARED và nonce mới. Dry-run thật trả đúng một role, hai chu kỳ, không full stack. Execution được gọi một lần bằng `--run-single nifi`; không resume flag, biến cấp quyền FIX02 hoặc docker restart. Persistent allocation claim ngăn tạo instance thay thế. Không MySQL, Spring, Maven, JDBC, producer, stub hoặc pipeline business.

Preflight thực tế có **81 container, 43 network, 128 volume** cần bảo vệ, gồm 7/7/23 resource của session trước và hai container CREATED chưa start. Tất cả container đang dừng; AI `utbridora-permissions-20261212` không tự khởi động, passive 8080 rỗng. Giữ nguyên các ID, mounts, image, network, trạng thái và timestamps đã chọn đến cuối; không exec/mount/read contents của chúng. Image NiFi Linux amd64 có sẵn vẫn khớp OCI index/platform manifest ở mục 14.1, không pull/build hay restart Docker/WSL.

### 15.2. Screening riêng trước cấp phát và hai lần start

Host total 16.849.293.312 byte; R=ceil20%=3.369.858.663 byte. Helper Working Set cao nhất 290.816.000 byte / 277,344 MiB; cộng 256 MiB dưới floor, nên H=805.306.368 byte. Ngưỡng NiFi riêng **6.322.648.679 byte** giữ nguyên. Không cộng RAM VM vào Windows hoặc lấy guard full stack để chặn probe riêng.

Available đầu phiên khi Docker hoạt động 6.678.777.856 byte / 6,220097 GiB. Có 302 mẫu GlobalMemoryStatusEx/QPC mới, max gap 1.382,662 ms; min 4.295.536.640 byte / 4,000530 GiB, trên R 925.677.977 byte. Không vi phạm reserve hoặc mất monitor bắt buộc.

Các giá trị trong bảng là byte; mẫu trong mỗi bộ ba cách nhau ít nhất 10 giây. Toàn bộ timestamp UTC/+07:00 và QPC nằm trong các file `screen-*.json` của attempt `nifi-20261229T034559382Z-5d2308`.

| Bước | Mẫu 1; 2; 3 | Mẫu 4 | Fresh trước start | Kết quả / khoảng tới ngưỡng |
|---|---|---:|---:|---|
| Trước cấp phát | 7.112.900.608; 7.099.166.720; 7.052.267.520 | 7.031.701.504 | Không phải start | PASS; mẫu 4 dư 676,205 MiB |
| Start chu kỳ 1 | 6.929.551.360; 6.961.057.792; 6.964.649.984 | 6.964.244.480 | 6.976.143.360 | PASS; fresh dư 623,221 MiB |
| Start chu kỳ 2 | Không có bộ ba đạt | Không có | Không có | BLOCKED; không gọi Docker start |

Chu kỳ 2 có **17 mẫu / 170,205 giây**: min 4.723.363.840, max=last 5.848.178.688 byte, thiếu **474.469.991 byte / 452,490 MiB** tại mẫu cuối. Các chuỗi đều không đạt. Không chờ vòng screening khác, cấp phát thêm instance, ép reclaim, hạ guard hoặc dùng số đo chu kỳ 1 để cấp phép restart.

Sau mọi workload/monitor liên tục đã dừng, ba mẫu hậu cleanup là 5.574.262.784; 5.624.860.672; **5.658.189.824 byte / 5,269600 GiB**. Đây là quan sát sau cleanup, không phải admission mới. Chênh lệch RAM không tự chứng minh leak hay quy hết cho NiFi; tải nền/cache VM vẫn biến động.

### 15.3. Chu kỳ và identity thực tế

Container mới duy nhất: `4b8786d6cbb8552de30a98a8558496bf8cdd14a906f7a4e7143207ceed0c2861`; project `utb-df-np-28bc5ac3-1d793f71`; network ID `c5d22c5647c6d69d39cc95168fe12db3bf63f021935bc64d61d601bf55c5ed79`. Full labels/nonce/image/mounts/volume names ở `identity-cycle1.json` và `final-safety.json`; không dùng short ID hoặc port để cấp quyền. Subnet private mới được kiểm Docker/Windows/VM routes; không dọn pool cũ.

| Tiêu chí | Chu kỳ 1 | Chu kỳ 2 |
|---|---|---|
| Container / storage | Instance mới + 9 volume mới | Dự kiến giữ nguyên; chưa start |
| StartedAt | 10:47:03.156 (+07:00) | NOT_STARTED, không có StartedAt mới |
| Docker State.Pid trên VM | 13379 lúc running | NOT_RUN |
| HTTPS / readiness | CA+SAN verified; 29.994 ms | NOT_RUN |
| Import | 1 lần thành công | 0 lần; không re-import hoặc restore export |
| Graph | 2 PG nghiệp vụ + wrapper; 18 processor / 10 loại / 4 CS / 60 connection | NOT_RUN |
| Trạng thái | 18 processor và 24 port STOPPED, active thread 0; 60 queue rỗng; 4 CS ENABLED | NOT_RUN |
| Dừng | SIGTERM, 1.968 ms, exit 0 | Không có process để dừng |
| FinishedAt | 10:48:05.391 (+07:00) | Không thay bởi lần start thứ hai |
| Docker auto-restart | 0 | 0; không phải bằng chứng restart chủ đích |

194 phản hồi REST quản trị trong chu kỳ 1 không được tính thành 194 test. **0 business request**, không mở API ingestion hoặc backend. 9 config mutation của chu kỳ 1 là import + tạo/bind hai Parameter Context + enable bốn service; snapshot A chụp sau các thao tác đó. Sau A runner đóng băng config. Không có REST cấu hình chu kỳ 2 vì chưa start.

### 15.4. Snapshot A/B/C và storage

[Snapshot A runtime](../../../runtime/target/g3b2b-fix02a-continue-20261229T033502753Z-6716ce9a/nifi-20261229T034559382Z-5d2308/snapshot-A.json) chứa ID thực, parent/group mapping, toàn bộ configuration đã chuẩn hóa, relationships/back pressure, service references, 2 Parameter Context và bindings. Hash cấu hình `c6be64f61a6f47dfe42d0014e6787c1f3f347a50d2bc58c89350ff36aa93e00e` được kiểm lại từ artifact đã lưu.

| Nhóm kiểm | A | B trước config mutation | C sau enable service | Kết luận hiện tại |
|---|---|---|---|---|
| Runtime IDs, graph, relationship, group mapping | Đã chụp và kiểm đủ số lượng | NOT_RUN | NOT_RUN | Chưa có đối chiếu persistence |
| Property/config và Parameter Context ID/value/ref | Đã chụp, giá trị nhạy cảm che/HMAC khi API cho đọc | NOT_RUN | NOT_RUN | Không xuất plaintext hoặc tự suy secret còn nguyên |
| Processor/port/queue/thread | STOPPED / 0 / 0 | NOT_RUN | NOT_RUN | Chỉ xác minh chu kỳ 1 |
| Controller service | 4 ENABLED | Chưa quan sát hold state thực tế | NOT_RUN | Quy tắc ENABLED→DISABLED ở B mới có model test |
| Certificate / key / keystore identity | Public cert và fingerprint nội bộ đã ghi | NOT_RUN | NOT_RUN | Không kết luận cùng identity qua restart |
| Flow đã lưu và repositories | HEAD metadata sau stop đạt | Không boot lại | NOT_RUN | Sự tồn tại file không chứng minh NiFi đã đọc/giải mã lại |

Sau stop, [storage metadata](../../../runtime/target/g3b2b-fix02a-continue-20261229T033502753Z-6716ce9a/nifi-20261229T034559382Z-5d2308/storage-after-cycle1.json) xác minh flow regular file 20.419 byte, keystore regular file 1.050 byte, cùng state/flowfile/content/provenance/database repository directories. Dùng Docker archive **HEAD**, không GET/copy file hoặc export material khóa; chỉ nhắm full ID mới đã kiểm. Hash key/keystore được tính bên trong container mới trước stop, không xuất plaintext khóa. Flow-file hash chỉ là mốc quan sát; không đặt điều kiện byte-equality cho file mã hóa mà NiFi có thể ghi lại hợp lệ.

Helper giữ ID/config/property thay đổi thực trong canonical hash; revision/timestamp/counters và validation diagnostics được giữ tách, có lý do loại trừ. Referencing component IDs vẫn so sánh, không dùng revision/validation của chúng làm cấu hình parameter. Sensitive response có thể là opaque từ API; không coi mask bằng nhau là chứng minh plaintext bằng nhau. Cơ chế GET snapshot B trước mọi config PUT/POST, chỉ enable đúng service sau B và kiểm C VALID đã có **offline model tests**, chưa runtime vì restart bị chặn. Các DTO và operation được đối chiếu [NiFi REST API 2.13.0](https://nifi.apache.org/nifi-docs/rest-api.html); tài liệu không thay bằng chứng installed runtime.

### 15.5. Tài nguyên, GC và cleanup

Giữ heap 1 GiB, cap thật `memory.max=2.147.483.648`, swap.max=0 và CPU quota 2; không giảm để chạy. 28 mẫu cgroup, max gap 6.018 ms khi đọc REST/inventory; kernel high-water được đọc trong lúc chạy, không gọi sampled maximum là đỉnh tuyệt đối lifetime.

| Chỉ số | Actual chu kỳ 1 |
|---|---:|
| Cgroup peak | 2.147.524.608 byte / 2.048,039 MiB; high-water nhỉnh memory.max 40 KiB |
| memory.max events / observed delta | 6.037 / 6.037 |
| pgscan / pgsteal | 335.349 / 330.814; không quy thành số byte tiết kiệm duy nhất |
| nr_throttled / throttled delta | 229 / 45.694.355 µs; không phải host CPU usage |
| OOM / workload swap / unexpected restart | 0 / 0 / 0 |
| Heap REST | 775 → 791 → 807 MB, max 1.024 MB |
| GC qua snapshots | Young 18 lần / 432 ms; concurrent 8 / 31 ms; old 0 |

Có pressure/reclaim ngay khi graph STOPPED; không suy đủ RAM cho ingestion/E2E hoặc full stack. Commit/paging/CPU host lưu trong NDJSON/CSV; host paging không đồng nghĩa swap của JVM. Log filter của chính instance mới không phát hiện pattern lỗi decrypt/flow-load trong phạm vi kiểm; không đọc log của instance cũ.

Finally xác nhận container mới exited 0, relay/helper/monitor kết thúc, listener riêng đóng, network không endpoint. Giữ 1 container, 1 internal network, 9 volume và mọi evidence; NiFi chỉ nhận SIGTERM, không SIGKILL/remove/prune. Exit và listener của helper đã đóng; runner kế thừa không ghi audit riêng phương thức kết thúc từng Docker CLI relay, nên tiêu chí chỉ dùng graceful signal cho mọi helper chưa được chứng minh độc lập. Metadata 81 container / 43 network / 128 volume có trước khớp cuối, gồm AI và toàn bộ resource của session SEALED trước. Không suy DB-content equality từ metadata. Không đọc old key/keystore/DPAPI/volume, source/Git/DB AI, HTTP/TCP 8080 hoặc thay trạng thái tài nguyên cũ.

### 15.6. Source QA, giới hạn và điểm dừng

Chỉ sửa bốn tool `fix02a-trial-context.mjs`, `fix02a-docker-trial.mjs`, `fix02a-nifi.mjs`, `fix02a-nifi-start.sh`; thêm `fix02a-persistence.mjs` và `fix02a-persistence.test.mjs`; append đúng ba Markdown. Không app/schema/migration/frontend/HTML, ba flow JSON hoặc runner tích hợp chính thức changes. Instrument được pin trước sole execution; baseline trước sửa được giữ để review.

**31 guard/model tests PASS = 21 kế thừa + 10 mới**, gồm full-config/ref/relationship drift, identity thay nhưng count giữ nguyên, service hold và C validation, sensitive redaction, write-before-B/re-import block, HEAD không đọc nội dung và NiFi-only role. Không cộng các rerun, 723 phản hồi Spring hoặc SQL cycles cũ. Runtime hiện tại chỉ có chu kỳ 1; B/C unit tests không tạo kết quả runtime.

Theo mẫu hậu cleanup, NiFi riêng còn thiếu **664.458.855 byte / 633,677 MiB**; guard full stack **8.201.696.871 byte** vẫn giữ, thiếu 2.543.507.047 byte / 2.425,677 MiB ở mẫu đó. Cần screening mới khi RAM đủ cho restart; không tự dùng số đo đơn lẻ hoặc cấp phát instance khác trong prompt này. Không đóng app, ép reclaim, chỉnh Docker/WSL/pagefile/Defender/ACL/power hoặc chuyển môi trường. Không tự tiếp tục FIX02B dù RAM tăng sau đó.

**NIFI_RESTART=RESTART_BLOCKED; NIFI_PERSISTENCE=PERSISTENCE_NOT_RUN; FIX02A=PARTIAL.** Giữ giới hạn Spring DB-off và MySQL độc lập. **G3B.2B/T005–T008 PARTIAL; Gate 0 PARTIAL; full Gate A–E NOT_RUN; FIX02B NOT_STARTED.** Dừng và bàn giao một instance đã dừng an toàn; không commit/push/merge/deploy.


## 16. FIX02A Resume Cycle 2 — 29/12/2026

Cập nhật sau cleanup ngày 29/12/2026 (+07:00). **FIX02A PARTIAL; PERSISTENCE NOT VERIFIED.** RAM đủ, nhưng công cụ quản trị HTTPS gặp lỗi. [Checkpoint](../../../runtime/target/g3b2b-fix02a-cycle2-20261229T043706749Z-63465944/checkpoint.json), [analysis](../../../runtime/target/g3b2b-fix02a-cycle2-20261229T043706749Z-63465944/analysis.json), [kết quả](../../../runtime/target/g3b2b-fix02a-cycle2-20261229T043706749Z-63465944/result.json).

### 16.1. Baseline và quyền

Root/branch/HEAD khớp e5b2cc25ab62a050882fee15291412c9a5ab6f0f. Dùng đúng container4b8786d6cbb8552de30a98a8558496bf8cdd14a906f7a4e7143207ceed0c2861, project utb-df-np-28bc5ac3-1d793f71, role fix02a-nifi và owner/network theo prompt. Parent vẫn CLOSED_WITH_RECORDED_LIMITATIONS; parent evidence, allocation claim, snapshot A và script bind không sửa. SHA cấu hình A c6be64f61a6f47dfe42d0014e6787c1f3f347a50d2bc58c89350ff36aa93e00e được phân biệt hash byte file A.

Entry [fix02a-cycle2.mjs](../../../nifi/integration/fix02a-cycle2.mjs) mặc định dry-run; OS mutex theo full ID + parent attempt, lease PID/OS creation/nonce, execution claim và start intent fsync/create-exclusive. Không fresh allocation/import/business routes/runner tầng05, không mở lại RAM deadline. Phục hồi một lần đúng synthetic credential của target bằng DPAPI CurrentUser để đăng nhập mới; không tạo credential/key hoặc dùng JWT cũ.

Preflight xác minh full ownership, exited 0/PID 0/StartedAt/FinishedAt cũ, image/platform Linux amd64, heap1 GiB/cap2 GiB/CPU2, restart policy no, privileged false, không published port.9 volume có thật,2 bind RO, inbox không có file nghiệp vụ, không container khác dùng chung storage; internal network0 endpoint. HEAD trước start: flow20.419 byte/keystore1.050 byte/5 thư mục. Startup thực có VALIDATED, giữ key/repository, không generate keystore trong nhánh đó và autoResumeState=false.

### 16.2. RAM và runtime

GlobalMemoryStatusEx + QPC. Host total16.849.293.312 byte; R=ceil20%=3.369.858.663 byte; H=max768 MiB,tổng helper WS+256 MiB. Ngưỡng=max6.322.648.679 byte và ngân sách hiện đo; không hạ full-stack guard8.201.696.871 byte. Chỉ một cửa sổ900 giây, đạt sau29,509 giây.

| Mẫu | UTC 29/12/2026 | Available byte | Ngưỡng byte | Kết quả |
|---|---|---:|---:|---|
| 1 | 04:46:25.3839037 | 6.829.187.072 | 6.322.648.679 | PASS |
| 2 | 04:46:37.4641916 | 6.845.403.136 | 6.322.648.679 | PASS |
| 3 | 04:46:49.8260404 | 6.838.706.176 | 6.322.648.679 | PASS |
| Thứ tư | 04:46:50.5396148 | 6.834.081.792 | 6.322.648.679 | PASS |
| Fresh | 04:46:54.8937865 | 6.786.785.280 | 6.322.648.679 | PASS |

170 host samples: min4.171.399.168 byte > reserve trong khoảng đo, max gap1,339 giây; helper WS peak857.477.120 byte.28 cgroup samples: peak2 GiB, memory.max events555, pgscan/pgsteal73.197/71.675, delta throttled_usec4.913.216. Các mẫu có swap 0/OOM 0/effective swap.max0/CPU2/cap2 GiB. State cuối OOMKilled=false/restart 0. Helper peak là runtime, không thay prestart overhead.

| Mục | Thực tế |
|---|---|
| Start mới | 1, durable intent + acknowledgment full ID |
| StartedAt / PID | 2026-12-29T04:46:55.551987321Z /14912 |
| TLS identity | CA/SAN localhost+127.0.0.1/fingerprint/thời hạn khớp A; không tắt verification |
| Auth |11 POST attempts,0completed-response audit; không coi request là login/readiness PASS |
| Snapshot | A giữ nguyên; B NOT_CAPTURED; C NOT_RUN |
| Config write trước/sau B |0/0; chưa GET graph hoặc enable service |
| Import/business request mới |0/0; không cộng import1 lịch sử |
| Stop | SIGTERM; exit 0/PID 0; FinishedAt2026-12-29T04:50:05.325055578Z |
| Thời gian stop | Khoảng1.920 ms từ signal request |
| Tạo container/network/volume |0/0/0 |

### 16.3. Hai lỗi công cụ và sửa chữa

Worker audit dùng CopyToAsync vào stream có buffer, không flush từng gói nhỏ nên TLS handshake chờ buffer/EOF. Đã đổi async binary pump flush mỗi chunk; test thật nhận 5 byte trước EOF đạt.

Sau đó Node detach IncomingMessage.socket trước event end; callback đọc r.socket.authorized gây TypeError/coordinator exit1. Đã chụp authorized lúc response callback còn socket và chuyển lỗi callback thành Promise rejection. Hồi quy detached socket, untrusted/aborted/oversize và streaming đạt. **Sửa callback chỉ được kiểm offline; không start lại runtime retest.**

Bằng chứng: coordinator-error.json, coordinator-state-at-crash.json, executed-source-archive.json trong child.7source lịch sử chỉ lưu khi bytes khớp SHA pin trước chạy; không dùng bản sửa hồi tố runtime.49 unique tests PASS=31 kế thừa+18 mới, không cộng rerun. Lượt trung gian47/48 gặp đúng guard PRIOR_START_INTENT_REQUIRES_REVIEW khi test dùng prestart context cũ sau start; đã tách kiểm A thuần và thêm test spent-entry bị chặn trước helper. Không bypass/xóa intent hoặc nới acceptance.

A có9API_OPAQUE_MASK+7API_OPAQUE_NULL; nội dung UNKNOWN. Không coi mask/HMAC khác cơ sở là equality. Guard chặn enable nếu thiếu dữ liệu nhạy cảm quan trọng; lượt này chưa có observable A/B comparison.

### 16.4. Cleanup, bảo toàn và giới hạn

Recovery entry chỉ cleanup, không start/attach/credential restore. Lấy lại mutex, xác minh full ID/owner/intent/StartedAt mới do nhiệm vụ này start rồi SIGTERM. Giữ container exited 0/PID 0, listener 18443 đóng, network0 endpoint và9 volume.82containers/44networks/137volumes trước/sau cùng selected metadata ngoài thay đổi target; AI/passive8080 không đổi, listener 8080 rỗng. Không suy DB-content equality từ metadata.

4 helper (mutex/host monitor/startup attach/TLS relay) thiếu termination audit khi coordinator thoát.8PID worker/child hiện vắng nhưng mechanism/exit code còn thiếu vẫn UNKNOWN. **Target cleanup PASS_SCOPED; all-helper graceful-only NOT VERIFIED; không SEALED success.** Helper cleanup/post-check có audit riêng; không force kill do công cụ, không đường SIGKILL fallback. Add-Type compiler con không có lifecycle audit riêng.

Host sample cuối04:49:14.8632079 UTC trước FinishedAt, nên không khẳng định monitor liên tục tới cleanup. GC/REST diagnostics/boot-log filter/key fingerprints B NOT_RUN; VM-disk runtime coverage chưa đầy đủ. HEAD sau stop: flow20.429 byte so với20.419 trước, keystore1.050 byte và5 thư mục còn. NiFi có thể ghi lại flow nhưng chưa có B để giải thích nội dung; ghi nhận byte drift, không thay A/expected hoặc restore file cũ. Chưa chứng minh clean persistence, graph runtime18 processor/24 port/60 queue, in-flight/crash/mất ACK/commit recovery hoặc run B.

### 16.5. QA và điểm dừng

Thêm 9 tool/test fix02a-cycle2* trong integration và append đúng3Markdown. Không legacy tool/bind script/application/schema/migration/flow/runner toàn tuyến/frontend/HTML changes. [QA](../../../runtime/target/g3b2b-fix02a-cycle2-20261229T043706749Z-63465944/final-qa.json), [scan có giới hạn](../../../runtime/target/g3b2b-fix02a-cycle2-20261229T043706749Z-63465944/secret-scan.json), [an toàn](../../../runtime/target/g3b2b-fix02a-cycle2-20261229T043706749Z-63465944/final-safety.json).

**NIFI_RESTART=STARTED_ONCE_EXIT0_PROBE_INCOMPLETE; PERSISTENCE=PERSISTENCE_NOT_VERIFIED; CLEANUP=TARGET_PASS_SCOPED_WITH_HELPER_AUDIT_GAPS; FIX02A=PARTIAL.** T005–T008/Gate0 PARTIAL; full Gate A–E NOT_RUN; FIX02B NOT_STARTED. Dừng FIX02A. Child đã dùng1 start: không rerun/xóa claim/mở lại900 giây hoặc tạo instance khác. Runtime tiếp theo cần chỉ thị rõ và kiểm checkpoint sau stop, gồm flow20.429 byte; không tự thay baseline A. Không MySQL/Spring/Maven/JDBC/producer/stub, Git mutation, engine/WSL restart, AI access, external business API hoặc deploy.


## 17. FIX02A Cycle 2 Retry 01 — 29/12/2026

Cập nhật sau runtime/cleanup ngày 29/12/2026 (+07:00). **RETRY01 PARTIAL_WITH_PERSISTENCE_FAILURE; HTTPS/AUTH PASS_SCOPED; B đã chụp; C NOT_RUN; FIX02A PARTIAL.** [Đánh giá cuối](../../../runtime/target/g3b2b-fix02a-cycle2-retry01-20261229T052802732Z-041bcd41/final-assessment.json), [checkpoint](../../../runtime/target/g3b2b-fix02a-cycle2-retry01-20261229T052802732Z-041bcd41/checkpoint.json), [analysis](../../../runtime/target/g3b2b-fix02a-cycle2-retry01-20261229T052802732Z-041bcd41/analysis.json).

### 17.1. Quyền, baseline và chuyển giao lease

Đúng worktree/branch feature/utb-dataflow/HEAD e5b2cc25ab62a050882fee15291412c9a5ab6f0f. Container duy nhất 4b8786d6cbb8552de30a98a8558496bf8cdd14a906f7a4e7143207ceed0c2861; project utb-df-np-28bc5ac3-1d793f71, role fix02a-nifi, owner/network/image theo prompt. Mốc admission là StartedAt04:46:55.551987321Z/FinishedAt04:50:05.325055578Z sau recovery, flow20.429 byte. Snapshot A và SHA cấu hình gốc vẫn giữ riêng, không dùng Cycle1 timestamps làm current state.

Lease cũ thực đọc là RELEASED, có EOF/releasedUtc; checkpoint HELD được giữ làm lịch sử. Không sửa lease/claim/evidence cũ. Đã lấy đúng mutex key816659690d76a9365d9d844dd710a0c8121b3f4998124c9944d260e620a95931, đối chiếu11process identity thuộc owner/guard/helper còn cần kiểm và recovery: đều ABSENT tại lúc đọc. Chỉ kết luận chuyển giao khi kết hợp PID+creation, recovery đã kết thúc, target đúng mốc stopped, hash cũ nguyên và mutex đã lấy được. PID absence không tự cấp quyền. [Biên bản](../../../runtime/target/g3b2b-fix02a-cycle2-retry01-20261229T052802732Z-041bcd41/lease-succession.json).

Claim Retry01 gắn cố định full ID+child+FinishedAt cũ, scan claim chéo thư mục dưới cùng mutex; intent create-exclusive/fsync ngay trước một start bổ sung. Giữ khóa qua cleanup/đối chiếu cuối rồi mới EOF lease của Retry01. Không dùng lại spent intent của Cycle2.

Preflight kiểm source417file trước sửa, overlay tường minh cho hai test chỉ đổi output/worker injection; pin690artifact của child cũ,20parent artifacts, JAR, ba flow, script bind/reparse. Đủ9 volume/2RO binds/inbox rỗng, không share storage, image/platform Linux amd64, heap1 GiB/cap2 GiB/CPU2, restart policy no, không publish/privileged. HEAD chỉ đọc trên target, không xuất key/volume content; subnet/route giữ owned bridge và không overlap route khác. Dry-run không mở credential.

### 17.2. Chuẩn bị, offline và source thực thi

DLL helper thử nghiệm bị Windows Application Control chặn; đã bỏ đường tải DLL, không thay policy/ACL/Defender và không byte-load để đi vòng. Worker cuối dùng runspace .NET có sẵn; monitor gọi script native hiện hữu, dùng OS process trace để ghi compiler csc/cvtres. Hai source thử nghiệm đã lưu artifact abandoned rồi bỏ khỏi source.

Giữ49 ca hồi quy và các assertion hiện có, chuyển artifact test sang Retry01 để không ghi vào child đã đóng. Trước runtime: **62 PASS=49 cũ+13 mới**, gồm HTTPS loopback thật qua đúng worker/relay/client, CA/SAN sai, split/abort/timeout/cancel, lease/PID reuse/claim/900s và mô phỏng coordinator exit17. Monitor thật còn chạy tới sau synthetic workload exit0. Không coi component synthetic là NiFi PASS.

Source runtime được copy/hash trong [execution-pin](../../../runtime/target/g3b2b-fix02a-cycle2-retry01-20261229T052802732Z-041bcd41/execution-pin.json) và executed-sources/ trước start; không sửa code giữa lần chạy thật. Sau stop phát hiện hai lỗi chỉ ở nhãn báo cáo: nhánh persistence FAIL bị mapper gán Retry PASS; helper exit1 có đầy đủ audit bị gom vào “audit thiếu”. Đã sửa classifier và thêm2ca, **64 PASS=49 cũ+15 mới** sau chạy; không cộng rerun. Không runtime retest bản sửa classifier.

Raw [execution-result](../../../runtime/target/g3b2b-fix02a-cycle2-retry01-20261229T052802732Z-041bcd41/execution-result.json) giữ nguyên nhãn cũ; [final-assessment](../../../runtime/target/g3b2b-fix02a-cycle2-retry01-20261229T052802732Z-041bcd41/final-assessment.json), checkpoint và kết luận mục này là đánh giá cuối. Thay nhãn không đổi B/diff hoặc nâng persistence. Source cuối được pin riêng; các bản runtime và post-runtime không bị nhập làm một.

### 17.3. RAM và tài nguyên

GlobalMemoryStatusEx/QPC; total16.849.293.312 byte, R=ceil20%=3.369.858.663 byte. H=max768 MiB,857.477.120+256 MiB,measuredHelper+448 MiB future growth+256 MiB. Không cộng VM vào host. Ngưỡng=max6.322.648.679 và R+2 GiB+H; giữ full-stack guard8.201.696.871 byte.

| Mẫu | UTC 29/12/2026 | Available byte | Ngưỡng byte |
|---|---|---:|---:|
| 1 | 2026-12-29T05:46:59.7025810+00:00 | 6.941.229.056 | 6.829.028.967 |
| 2 | 2026-12-29T05:47:11.8074708+00:00 | 6.937.202.688 | 6.834.906.727 |
| 3 | 2026-12-29T05:47:23.9060274+00:00 | 6.912.438.272 | 6.828.054.119 |
| Thứ tư | 2026-12-29T05:47:24.9218898+00:00 | 6.916.157.440 | 6.828.148.327 |
| Fresh cuối trước dispatch | 2026-12-29T05:47:29.9983310+00:00 | 6.869.213.184 | 6.834.886.247 |

Một cửa sổ900 giây,13screen samples, bộ3+1+fresh đạt; screen PASS sau150,187 giây, sau đó còn mẫu fresh sau restore trước intent. Fresh dư32,737 MiB. Không reset deadline/hạ guard/đóng app.

211 host samples; min4.183.789.568 byte/3,896458 GiB > reserve; helper WS peak1.033.035.776 byte/985,180 MiB; max gap1,367 giây. Monitor cuối2026-12-29T05:48:28.7064401+00:00, sau FinishedAt.8 cgroup samples: peak2.147.504.128 byte (hơi vượt2 GiB theo kernel peak accounting), effective memory.max2 GiB/CPU2/swap.max0; swap0/OOM0 trong mẫu, final OOMfalse/restart0. Reclaim/throttling/counters/VM-disk/3GC snapshots ở analysis, cgroup.ndjson, environment-runtime-* và diagnostics.json; không benchmark full stack.

### 17.4. HTTPS, A/B/C và drift

| Hạng mục | Kết quả thực tế |
|---|---|
| Start bổ sung |1, đúng full ID; không start lại |
| StartedAt/PID mới |2026-12-29T05:47:30.57903595Z /16263 |
| HTTPS/auth | CA/SAN/fingerprint/hạn khớp A;1 POST login hoàn tất201, GET có xác thực đọc about2.13.0 |
| Readiness |2 GET timeout10s có audit, retry hữu hạn trước auth; không lặp POST thiếu bằng chứng |
| HTTP tổng |125 request start/123 headers+bodycomplete/2failed GET;121JSON parse |
| A | Giữ nguyên config SHA c6be64f61a6f47dfe42d0014e6787c1f3f347a50d2bc58c89350ff36aa93e00e |
| B | RUNTIME_CAPTURED; SHA dca60728d5c6ba329cce7af9a922961c4622c9744e6b870dcb13daa0dac85365 |
| C | NOT_RUN_GUARD_REJECTED |
| Config write trước/sau B |0/0 |
| Import/business request/new container-network-volume |0/0/0-0-0 |

B có đúng3groups gồm2businessPG,18 processors/10types,24 ports,4 CS,60connections/queues,2PC/binding. Runtime component IDs của các tập khớp A.18 processors/24 ports STOPPED, active0,60 queues rỗng;4 CS DISABLED/VALID dưới hold, không enable.

[Canonical diff](../../../runtime/target/g3b2b-fix02a-cycle2-retry01-20261229T052802732Z-041bcd41/comparison-A-B.json) **FAIL_OBSERVABLE_CONFIGURATION_DRIFT** với9 đường dẫn. [Phân loại](../../../runtime/target/g3b2b-fix02a-cycle2-retry01-20261229T052802732Z-041bcd41/drift-analysis.json):

| Nhóm | Bằng chứng và xử lý |
|---|---|
|1 đường dẫn identity association | Wrapper group versionedComponentId từ không có/null thành e40ae123-a29b-33ed-88a2-f4cc9c228748; group.id thực không đổi. Nguyên nhân UNKNOWN, không tự bỏ qua |
|4 đường dẫn descriptor dependencies | CSV reader Schema Application Strategy.dependencies đổi thứ tự; secondary set comparison thấy cùng phần tử |
|4 đường dẫn controllerServiceApis | Hai TLS services đổi thứ tự SSLContextProvider/SSLContextService; secondary set comparison thấy cùng phần tử |
|16 giá trị nhạy cảm |9API_OPAQUE_MASK+7API_OPAQUE_NULL vẫn UNKNOWN; không coi mask/HMAC khác cơ sở là equality |

Phân tích thứ tự chỉ là chẩn đoán; không sửa normalizer, A, expected hash hoặc kết quả FAIL. Key và keystore fingerprints B khớp A; flow-byte SHA khác. Dù sau này giải thích được thứ tự/identity association, guard UNKNOWN quan trọng vẫn phải xử lý theo policy được duyệt trước enable.

Flow lưu: Cycle1 20.419 → sauCycle2 20.429 → sauRetry01 **20.423 byte**; keystore1.050 byte/mtime giữ,5repository/state còn. Chưa chứng minh nguyên nhân byte drift; không suy từ số byte rằng plaintext đúng hoặc mất dữ liệu. Boot log read-only lọc Docker và timestamp NiFi:561current lines,10 old tail lines bị loại,0 pattern decrypt/flow/repository error trong phạm vi; multiline không timestamp và tail bound là giới hạn.

### 17.5. Cleanup, an toàn và điểm dừng

SIGTERM khoảng2.213 ms, FinishedAt2026-12-29T05:48:13.771151224Z, exit0/PID0, listener18443đóng, network0 endpoint,9 volume giữ. Monitor tiếp tục tới sau xác nhận stop; compiler csc/cvtres có OS START/STOP/exit0.104 helper runtime đều có PID/creation/termination/code/close;103exit0 và1TLS relay exit1 tự nhiên ở startup. Stderr cụ thể của exit1 không lưu nên nguyên nhân UNKNOWN; không suy từ hai timeout. Đây là nonzero đã audit, khác audit gap. Coordinator exit0 riêng;18 helper QA chỉ đọc sau runtime exit0.

Cleanup target/runtime PASS_SCOPED_WITH_ONE_NONZERO_EXIT. Chuẩn bị offline ban đầu có4worker tải DLL thất bại trước creation audit đầy đủ; giữ UNKNOWN và không SEALED toàn phiên. Không hồi tố bốn audit gap của Cycle2.

Inventory82containers/44networks/137volumes ngoài thay đổi target khớp trước/sau và lần QA sau stop; passive8080rỗng/AI không đổi. Không đọc AI/source/Git/Env/log/DB/credential, không start MySQL/Spring/Maven/JDBC/producer/stub/processor/port, không commit/push/merge/deploy, không restart Docker/WSL hoặc xóa tài nguyên.

Scope cuối:7 tool/test mới fix02a-retry01*,2test FIX02A cũ chỉnh riêng output/worker injection, append3Markdown; không app/migration/frontend/flow/bind/runner tầng05/plan/SRS/HTML changes. [QA](../../../runtime/target/g3b2b-fix02a-cycle2-retry01-20261229T052802732Z-041bcd41/final-qa.json), [an toàn](../../../runtime/target/g3b2b-fix02a-cycle2-retry01-20261229T052802732Z-041bcd41/final-safety.json), [bounded secret scan](../../../runtime/target/g3b2b-fix02a-cycle2-retry01-20261229T052802732Z-041bcd41/secret-scan.json).

**RETRY01 PARTIAL; HTTPS/AUTH PASS_SCOPED; B CAPTURED; C NOT_RUN; PERSISTENCE FAIL theo canonical comparison; FIX02A PARTIAL.** G3B.2B/T005–T008/Gate0 PARTIAL; full Gate A–E NOT_RUN; FIX02B NOT_STARTED. Quyền một start bổ sung đã tiêu; giữ claim. Dừng tại Retry01. Bước tiếp theo là review tĩnh9 diff/16 UNKNOWN và policy, không tự enable, thay A hoặc chạy lại.

Giờ UTC gốc và QPC giữ nguyên; [bản dẫn xuất UTC/+07, bytes/GiB](../../../runtime/target/g3b2b-fix02a-cycle2-retry01-20261229T052802732Z-041bcd41/host-samples-plus07.ndjson) đổi nhãn múi giờ ở độ chính xác millisecond, không đổi đồng hồ hệ thống. [Lệnh đã lọc](../../../runtime/target/g3b2b-fix02a-cycle2-retry01-20261229T052802732Z-041bcd41/commands-summary.json) chỉ là bản ghi, không dùng để rerun session đã đóng.


## 18. FIX02A Static Review 01 ? 29/12/2026

**STATIC_REVIEW_COMPLETE trong phạm vi tĩnh; persistence lịch sử vẫn FAIL.** [Báo cáo Static Review 01](G3B2B_FIX02A_STATIC_REVIEW_01.md). Ngày 2026-12-29 13:45:17 +07:00. Pure extraction và 65 kiểm thử mới PASS/0fail/error/skip; không chạy suite TLS/runtime cũ.

Tái lập 9 path=4dependency+4API TLS+1wrapper. Reader thực là JsonTreeReader2.13.0, không phải CSVReader. Đa tập khớp nhưng order semantics đúng release còn UNRESOLVED. UUID dẫn xuất wrapper khớp B; đường gọi NiFi/thời điểm materialization chưa chứng minh. Giả thuyết chỉ synthetic, không áp lên A/B/runner.

16UNKNOWN=9mask+7opaque-null;4hàng binding trực tiếp+5hàng corroborated;0secret equality;16hàng hiện chặn.7ứng viên N/A chưa duyệt; nếu đủ căn cứ được duyệt còn9hàng chặn. POL01–05 và điều kiện cụ thể trong báo cáo; không tạo Retry02 rights.

[QA](../../../runtime/target/g3b2b-fix02a-static-review01-20261229T061305712Z-7c48c3ec/final-qa.json), [hai mô hình](../../../runtime/target/g3b2b-fix02a-static-review01-20261229T061305712Z-7c48c3ec/models.json). Runtime/Docker/DB/AI/8080 calls0; live NOT_INSPECTED. Retry01 PARTIAL; persistence FAIL; C NOT_RUN; FIX02A/G3B.2B/T005–T008/Gate0 PARTIAL; fullA–E NOT_RUN; FIX02B NOT_STARTED. Giữ guard8.201.696.871byte, audit limits chuẩn bị và relay exit1; không SEALED. Dừng Static Review01.
