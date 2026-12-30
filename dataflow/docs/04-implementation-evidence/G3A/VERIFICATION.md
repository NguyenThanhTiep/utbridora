# Bằng chứng kiểm chứng G3A

**G3A PARTIAL. Source/offline PASS trong phạm vi đã kiểm; MySQL/HTTP runtime NOT_RUN, MySQL bị RAM guard chặn.** [Báo cáo/chốt phạm vi](G3A_RAW_INGESTION_AND_TRANSACTION_REPORT.md). Ngày26/12/2026(+07:00).

## 1. Workspace và phạm vi

Root DataFlow, branch feature/utb-dataflow, HEAD e5b2cc25ab62a050882fee15291412c9a5ab6f0f, Git chỉ đọc. SHA-256 AGENTS đã đối chiếu preflight:5C4E65BF4987BA292D9EF464CA4382718BDA8E20201405CD2214FE182920908E.

[Baseline236file](../../../runtime/target/g3a-20261226/source-baseline.json) giữ status/hash kế thừa gồm native source/migrations, G1–G2C, frontend, specs/plans/ZIP/HTML/P09. Đọc có mục tiêu baseline/corrections/P09/P10/P05, S07/API009/010, S08/V1–V3 và G2A/G2B/G2C boundaries. Không Discovery/AI.

G3A-DEC-001 USER_CONFIRMED:opaque alias→explicit(clientId,credentialId), current checks mỗi request/replay. Phạm vi DF-G3-T001–004; PRE01 PLANNED trước G6; G3B/G4 chưa bắt đầu.

## 2. Lịch sử chạy và lỗi được giữ

Log ở ignored runtime/target/g3a-20261226, không coi artifact ignored là file tracked.

| Invocation | Actual | Kết luận |
|---|---|---|
| [unit-first](../../../runtime/target/g3a-20261226/unit-first.log) | Exit0,25PASS | Parser17/store8, checkpoint sớm |
| [unit-compile-core](../../../runtime/target/g3a-20261226/unit-compile-core.log) | Source bổ sung compile,25PASS/exit0 | Checkpoint sớm |
| [unit-services-r1](../../../runtime/target/g3a-20261226/unit-services-r1.log) | Exit0,55PASS | Parser/store/manifest/classifier/authority |
| [unit-orchestration-r1](../../../runtime/target/g3a-20261226/unit-orchestration-r1.log) |20tests,19PASS/1ERROR,exit1 | Fixture empty file ghi bytes mới cùng rawID đã có bytes khác; DF_IDEMPOTENCY_CONFLICT đúng. Sửa fixture dùng owned root/rawID mới, không nới immutability |
| [unit-boundaries-r1](../../../runtime/target/g3a-20261226/unit-boundaries-r1.log) |78tests,77PASS/1ERROR,exit1 | MockMvc builder không nhận principal(null) trước gửi request. Sửa postprocessor xóa principal; policy giữ nguyên |
| Offline resource screen |1.533.100.032<1.610.612.736byte;exit75 trước Maven | Không có test result của invocation bị chặn |
| [backend-verify-r1](../../../runtime/target/g3a-20261226/backend-verify-r1.log) | **verify/repackage exit0;187tests,0failure/error,1skip;BUILD SUCCESS**, chốt09:56:17+07 | Lượt source mới nhất, gồm compile SQL IT; kết quả offline chính thức |

Không cộng retry thành test mới hoặc gọi failed invocation là PASS. Mockito/JVM stderr warnings có trong log; wrapper dùng ErrorActionPreference phù hợp, exit/XML/BUILD SUCCESS đều kiểm. Negative context startup warnings có assertion fail-closed, không phải server đang chạy.

Maven3.9.15/Temurin21.0.11, private settings/cache kế thừa, offline -o/-DforkCount=0. Một JVM heap208MiB/metaspace176MiB/codecache40MiB/ActiveProcessorCount2/SerialGC/stack512KiB. Chỉ module backend, không build native root/frontend. DATAFLOW_DATABASE_ENABLED=false; MySQL opt-ins G2B/G2C/G3A=false. Boot repackage không khởi động application.

## 3. JUnit chốt theo suite

[JUnit summary/hashes](../../../runtime/target/g3a-20261226/junit-summary.json). Chọn đúng15suite *Test, copy XML vào junit-final; không cộng XML MySQL IT cũ trong surefire-reports.

| Suite | Tests | PASS | Failure/Error | SKIP |
|---|---:|---:|---:|---:|
| ImmutableRawStoreTest |8|8|0|0|
| NativeLexicalParserTest |18|18|0|0|
| ManifestValidatorTest |16|16|0|0|
| CoreRowClassifierTest |7|7|0|0|
| IngestionAuthorityTest |8|8|0|0|
| RawPreparationServiceTest |11|11|0|0|
| IngestChunkServiceTest |9|9|0|0|
| IngestionHttpContractTest |30|30|0|0|
| IngestionConfigurationTest |4|4|0|0|
| G3A subtotal |**111**|**111**|**0**|**0**|
| Existing bootstrap8/boundary7/migration3/retention17/security40/preview1 |76|75|0|1|
| Tổng invocation cuối |**187**|**186**|**0**|**1**|

SKIP là Windows symlink privilege kế thừa; junction/cross-JVM lease vẫn chạy trong retention suite. Không đổi SKIP thành PASS. Native41/fence6/G2B MySQL/NiFi prerequisite là lịch sử, không tính như lượt chạy G3A.

## 4. Expected/actual và giới hạn

| Boundary | Expected/actual offline | Verification | Không chứng minh |
|---|---|---|---|
| Storage |Same bytes read/hash/atomic publish; khác hash không overwrite; owner/path/limit+1; missing raw409; shared cleaner lease |FILESYSTEM_RUNTIME_VERIFIED,UNIT_VERIFIED |Power loss/crash/directory fsync, SQL durability |
| Native parser |Multiline physical line/ordinal/pointer; giữ row shape/native types/null/missing; malformed/201row/Unicode boundary rõ |UNIT_VERIFIED |Live producer/NiFi/API |
| Expansion |Raw≤2MiB nhưng CHUNK>2MiB→422, giữ raw/khôngtruncate/filter/success manifest giả |UNIT_VERIFIED |Pipeline NiFi |
| Current grants |Explicit alias/triple, missing/mismatch/disabled/expiry/provider denied; gateway fail-closed; lock cần TX |UNIT_VERIFIED với JDBC fixtures |SQL provisioning/current grants hoặc hot reload |
| PREPARE |Replay run/keys cũ sauCOMPLETE/noeffect; malformed422UNKNOWN/EMPTY0; rollback giữ orphan; lease qua commit callback |CONTRACT_VERIFIED,real files/simulated TX |SQL commit/rollback/ACK-loss/concurrency |
| Manifest |Closed schema/every row/native projection, MC readonly/no receipt/recheck, EMPTY0, CHUNK key/limits/types/hash |UNIT_VERIFIED,CONTRACT_VERIFIED |SQL readonly/permissions/provenance |
| CHUNK/F02 |Auth trước receipt; originalPARTIAL replay sauCOMPLETE; new effect onCOMPLETE denied; wrongrun/key/native tamper denied; audit fault requests rollback |CONTRACT_VERIFIED với simulated coordinator |SQL atomicity/unique/effect count/locks |
| HTTP/MVC |Exact colon route; UUID/duplicates/body/header/mode/seq guards; noauth/cookie/query/gzip deny; error sanitized; admission bounded |MOCK_MVC_VERIFIED |HTTP socket/TLS/provisioned token/NiFi request |
| Boot/config |Default no ingestion/SQL; explicit thiếu target fail; owned root+mockDS wiring có một CurrentServiceGrants |CONTEXT_VERIFIED |Actual SQL connection/running server |
| RR visibility |Source current locking reads sau ROOT; prepared IT ép snapshot trước writer commit |SOURCE_REVIEWED |MYSQL_NOT_RUN; không dùng reasoning tĩnh làm runtime proof |

Classifier có guard timestamp ngoài miền DATETIME để tạo rowINVALID thay vì hỏng toàn chunk. Validation tối thiểu chưa nghiệm thu G4/full27rules. Canonical works/evidence/conflict/selection và semantic normalization/signature chưa triển khai; valid results hiện UNMATCHED.

## 5. Runtime bị chặn

[Resource screening](../../../runtime/target/g3a-20261226/resource-screen.json):ba mẫu available **1.918.644.224/1.778.782.208/1.894.490.112byte**, cách nhau10giây, total16.849.293.312. Budget **5.248.906.854,4byte**=host reserve20%+MySQL1GiB+JVM512MiB+overhead256MiB. Cả ba không đạt; **không gọi Docker/SQL**.

Current image digest/resource ownership/port/DB UUID/TLS chưa kiểm trong G3A; không dùng preflight cũ làm bằng chứng mới. Tám ca [DataflowG3AMySqlIT](../../../backend/src/test/java/vn/utbridora/dataflow/persistence/DataflowG3AMySqlIT.java) **COMPILE_VERIFIED/EXECUTION_NOT_RUN**, không tính như tám SKIP trong187. Chưa start/migrate/grant hoặc tạo account DB.

Future runner phải xác minh instance G3A riêng, host RAM/internal network/caps/TLS/UUID/port/owner/image trước opt-in; không retained G2B/G2C volume, old empty-schema runner hoặc xóa metadata để ép retry. FRESH chỉ schema mới; VALIDATED chỉ validate/no-op đúng G3A instance. Tám methods chưa thay toàn bộ mandatory proof; SQL commit ACK-loss/crash/liveHTTP vẫn cần gate phù hợp.

Offline threshold1,5GiB khác runtime budget4,888GiB. Screen không đạt dừng; sau hồi phục mới verify PASS. Windows sandbox có CreateProcessWithLogonW1326; công cụ chạy dự phòng qua approval được chấp nhận. Không đổi tài khoản/Windows/Git config hoặc dùng credential thật. Không có automatic approval rejection cần người dùng xử lý.

## 6. Traceability

| Task | Planned test roots theo P09; chưa PASS full root | G3A evidence |
|---|---|---|
| DF-G3-T001 |DF-TC-041/042/043/044/045/046/073 |Raw/parser/filesystem/service/MVC subcases |
| DF-G3-T002 |DF-TC-041/042/043/044/045/046/047/048/049 |Parser18/native-preserving envelopes |
| DF-G3-T003 |DF-TC-041/042/044/047/073 |Manifest16+MC service/header tests |
| DF-G3-T004 |DF-TC-018/019/020/021/022/023/024/025/026/031/032/033/077 |Service TX/replay9+prepared MySQL8 NOT_RUN |

Không sửa SRS/RTM để nâng roots. Browser/whole pipeline/SQL/native report writer/full ACK/recovery/retention/concurrency cần phase/gate tương ứng.

## 7. Safety và checkpoint

[Final safety](../../../runtime/target/g3a-20261226/final-source-safety.json):236file không drift,32file mới trong whitelist(19mainJava/11testJava/2MD); UTF-8/local links lỗi0; git diff/cached diff check exit0. P09 SHA256 **425a8b91cdde51bb7ac81d9ba42e66ffa46bf90042444b3a5aa93df8ecb776ac** giữ PRE01deferred. Bốn nhóm credential pattern trên source/docs mới findings0, cộng rà fixtures synthetic; không phải chứng nhận mọi secret toàn repository.

| Thao tác bởi G3A | Actual |
|---|---|
| AI source/worktree/Git/env/DB access |0 |
| AI current runtime state |NOT_INSPECTED |
| Existing app source/config/migration modifications |0; đã tạo source mới G3A trong phạm vi |
| New files ngoài whitelist |0 |
| Git mutations/commit/push/merge |0 |
| Docker/WSL/container/NiFi commands |0 |
| SQL connections/migration/grant/data mutation |0 |
| External business API/HTTP8080/deploy |0 |

Không khẳng định AI stack stopped/unchanged từ metadata chưa đọc. Hai tracked frontend modifications và các file kế thừa giữ nguyên.

**Checkpoint:** G3A SOURCE/OFFLINE_VERIFIED_WITH_LIMITATIONS; PHASE_STATUS PARTIAL; MYSQL_RUNTIME BLOCKED_INSUFFICIENT_RAM; FULL_GATE_A/B–E NOT_RUN; G3B/G4 NOT_STARTED; ACTUAL_EFFORT UNKNOWN. Đọc hai tài liệu G3A và baseline/JUnit để tiếp tục phần proof còn thiếu khi tài nguyên đạt; không làm lại phần đã có bằng chứng còn hợp lệ.


## G3A-FIX01 · 26/12/2026 · Kết quả mới nhất

**G3A-FIX01 PASS trong phạm vi tám MySQL methods và hồi quy offline; G3A tổng thể vẫn PARTIAL.** Mục này có hiệu lực sau checkpoint cũ phía trên: thay kết luận MySQL NOT_RUN/BLOCKED_INSUFFICIENT_RAM bằng SQL runtime đã kiểm chứng dưới đây. Không sửa lịch sử, SRS/RTM/P09 hoặc nâng full DF-TC/Gate A/B–E.

[Run state, invocations và metadata](../../../runtime/target/g3a-fix01-20261226T032602821Z-e1c3f02e/run-state.json), [JUnit theo đúng phase](../../../runtime/target/g3a-fix01-20261226T032602821Z-e1c3f02e/junit-summary.json), [runtime cleanup](../../../runtime/target/g3a-fix01-20261226T032602821Z-e1c3f02e/final-runtime-safety.json), [source safety](../../../runtime/target/g3a-fix01-20261226T032602821Z-e1c3f02e/final-source-safety.json), [credential scan](../../../runtime/target/g3a-fix01-20261226T032602821Z-e1c3f02e/credential-scan.json).

### Workspace và phạm vi

Branch feature/utb-dataflow, HEAD e5b2cc25ab62a050882fee15291412c9a5ab6f0f giữ nguyên. Baseline FIX01 gồm268file =236kế thừa +32G3A; không historical drift khi bắt đầu. AGENTS cấp trên đã cập nhật bởi phiên khác, hash hiện đọc47c8ba708d64f23cde5df381a5d1061d3d7d3dd1f29dbaef5f1a8b91b91c2c06; hash5c4e… phía trên là lịch sử G3A. Không đọc source/Git/env/DB AI. G3A-DEC-001 và PRE01 PLANNED trướcG6 giữ nguyên. Actual effort UNKNOWN.

### RAM và tài nguyên

Windows physical RAM đo bằng kernel32.GlobalMemoryStatusEx; total16.849.293.312byte. Required =ceil(max(4,89×1.073.741.824;20%total +1GiB MySQL +512MiB JVM +256MiB overhead)) = **5.250.597.520byte**. Budget cơ sở5.248.906.854,4byte nhỏ hơn ngưỡng screening4,89GiB; không dùng số làm tròn Task Manager.

[Screening đầu](../../../runtime/target/g3a-fix01-20261226T032602821Z-e1c3f02e/ram-screen.json) đạt cả ba mẫu5.662.363.648/5.696.176.128/5.686.571.008byte. Sau build/cấu hình lâu đã screen lại trước từng start. Lượt chốt:

| Windows UTC | Available bytes |
|---|---:|
| 03:46:31.9038147Z | 6.928.936.960 |
| 03:46:42.3262695Z | 6.968.430.592 |
| 03:46:52.7193252Z | 6.954.258.432 |
| Ngay trước start03:46:53.1678361Z | 6.951.636.992 |

MySQL cap1GiB/CPU1/buffer pool128MiB/max connections20; swap limit=memory cap. JVM một tiến trình, forkCount0, heap208MiB/metaspace176MiB/codecache40MiB/SerialGC/ActiveProcessorCount2/stack512KiB. Ba caps chính cộng424MiB, còn88MiB dự trù stack/native trong ngân sách512MiB; không có phép đo JVM RSS peak để coi đây là hard process cap. Migration JVM, test JVM và offline JVM chạy tuần tự. Offline bắt đầu sau MySQL stop.

| Metric | Lượt chốt tám ca | Toàn hai lượt runtime |
|---|---:|---:|
| Minimum sampled Windows Available | 6.121.590.784byte | 6.002.184.192byte |
| Cgroup memory.peak | 516.722.688byte | 607.064.064byte |
| Cgroup swap maximum | 0 | 0 |
| Sampled host CPU peak | 16,59% | 19,04% |
| OOM/oom_kill/restart | 0 | 0 |

Reserve Windows20%=3.369.858.662,4byte không bị chạm. Sau stop và hồi quy:Available6.779.551.744byte lúc03:48:51.7531135Z. Đây là probe synthetic, không benchmark full stack. Host commit headroom được ghi, không suy cgroup swap0 thành bằng chứng host không có paging I/O.

### Instance riêng và quyền

| Thuộc tính | Actual |
|---|---|
| Project | g3a-fix01-20261226t032602821z-e1c3f02e |
| Container | 628733c0ffff5ecf217373536f8333483b3c7fe41a898bfcd5715681c1f274b6 |
| Server UUID | e516395f-00dd-11f2-b295-d2ebd15afff0 |
| MySQL/schema | 8.4.10 / utb_dataflow_demo |
| Client/internal port | 127.0.0.1:13318 /3306 |
| Network và volume | g3a-fix01-20261226t032602821z-e1c3f02e_db; network Internal=true |
| Image cache | OCI index c831a0f11348d402b43d77453e17d770be2eef356615a2823fe0f5a0d6c8b9af |
| Linux amd64 platform image | ef9038553b7ea407704f16770e407ffd32f5566f125d0d94f63ff736af1d43f8 |
| Transport | Owned loopback docker-exec byte relay, JDBC TLS end-to-end |

Trước create đã chứng minh namespace/network/volume không trùng, port13318 không listener hoặc binding giữ chỗ của container cũ. Không pull/build image, external volume, host network, privileged, socket/AI/DB-old bind hoặc restart policy tự chạy.

Root password được truyền stdin vào bootstrap của container riêng, chỉ có plaintext trong private tmpfs, mất sau stop. Backup năm credentials synthetic mới dùng DPAPI CurrentUser trong ignored run; không host plaintext credential file, không đổi Windows ACL/quyền hệ thống, không tái dùng credential cũ. Mọi datasource của test/migration/app/observer/fault pin server UUID/schema/account/3306; runner admin dùng owned local Unix socket và identity guard, không tuyên bố socket đó là TLS. TCP JDBC bắt buộc sslMode=REQUIRED, server require_secure_transport=ON, accounts REQUIRE SSL; cipher nonempty đã assert trên kết nối thực, **chưa CA/hostname verification**, không lưu tên cipher negotiated của JDBC.

Roles tách biệt, không ALL PRIVILEGES hoặc GRANT OPTION. df_migrator chỉ SELECT/INSERT/UPDATE/CREATE/ALTER/INDEX/REFERENCES trên schema mới; df_app SELECT9bảng/INSERT7bảng +UPDATE các cột đã mô tả; không DDL/DELETE/UPDATE key/raw/receipt/result bất biến. df_g3a_fault cùng quyền phục vụ chunk nhưng không INSERT audit_log; df_g3a_observer chỉ SELECT11bảng nghiệp vụ+history, không PROCESS/global grant. Không sửa grants ở retained instance.

### Migration và dữ liệu giữ lại

FRESH chỉ chạy một lần trên schema mới đã kiểm không bảng; apply3, validate PASS, migrate lần2=0. Lượt chốt dùng VALIDATED trên cùng UUID/volume; không FRESH lại hoặc reset dữ liệu. History/checksums trước–sau không đổi:

| Version | Flyway checksum |
|---|---:|
| V1 | -1727331698 |
| V2 | -1590472856 |
| V3 | 435704910 |

Giữ dữ liệu cả attempt chưa hoàn tất lẫn attempt chốt: source_connection24,source_identity12,ingestion_batch13,source_record68,processing_result26,ingest_receipt20,audit_log20; work_item/work_evidence/snapshot/report_sync0. Đây là tổng fixture retained, không số test hoặc dữ liệu protected DB. Không clean/repair/baseline/drop/truncate/DELETE metadata.

### Lỗi và hiệu chỉnh trong phạm vi

- Docker named pipe bị sandbox deny; công cụ elevated theo quyền FIX01 đã được auto-review chấp nhận. Không đổi engine/context/ownership. Go-template inventory và một lệnh PowerShell chẩn đoán sai quoting đã sửa trước SQL; không mutation từ các lỗi đọc đó.
- Fixture cũ phát audit fault bằng Java exception trước SQL. Đổi sang account fault thật, MySQL1142, giữ mọi assertion rollback/results/receipt/counters/raw và retry. Không sửa migration, production policy hoặc mở quyền audit.
- Raw fixture root chuyển sang owned run mới; observer/fault có test-only target/TLS guards. Standalone migration entrypoint nằm trong lớp test, không tạo method JUnit thứ chín.
- Attempt02 bị runner dừng ở240giây, exit1, **không completion XML**, không tính PASS. Có83helper launches, quan sát thấy overhead tạo Docker CLI/TLS connection lặp. Giữ nguyên schema/fixtures rồi dùng VALIDATED retry.
- Chỉ fixture tái sử dụng kết nối setup tuần tự và observer qua SingleConnectionDataSource/AfterEach/AfterAll; writer/reader concurrency vẫn hai kết nối MySQL thật độc lập, vẫn tạo reader snapshot trước writer commit. Production datasource/current checks không đổi. Timeout runner hữu hạn600giây theo overhead quan sát; lượt chốt hoàn tất74,215giây, không chạm timeout. Không hạ assertion, đổi kỳ vọng hoặc tăng ngân sách RAM.
- Scanner phụ có lỗi cú pháp thừa dấu ngoặc, bị node --check chặn trước đọc credential; đã sửa và chạy thành công.

Chỉ sửa source test **DataflowG3AMySqlIT.java**, SHA256 chốt0c18fb29a4ae12c6564f9e3671ef6dca041292c7e512e9a80a1ac4b2df5a14d0. Không sửa19production classes G3A hoặc source/config/migration kế thừa. Hai báo cáo chỉ append phần FIX01; runner/log/fixture/DPAPI/artifacts nằm trong ignored run.

### Nghiệm thu và điểm dừng

| Task | Source/unit/MVC/filesystem kế thừa | SQL proof FIX01 | Nghiệm thu toàn task |
|---|---|---|---|
| DF-G3-T001 | Đã có bằng chứng như trên | PASS:raw metadata/PREPARE, unknown/empty, generation conflict, missing raw, concurrent PREPARE | PARTIAL:chưa toàn bộ sanitized HTTP+DB integration variants theo S14 |
| DF-G3-T002 | Parser18/native type/locator PASS | PASS trong luồng CSV của tám methods | PARTIAL:JSON native và quoted newline/Unicode/BOM mới có unit/filesystem; chưa SQL integration đầy đủ DF-TC-043 |
| DF-G3-T003 | Manifest16/MVC và service contracts PASS | PASS:MC lặp readonly/EMPTY0, CHUNK bindings trong các methods | PARTIAL:negative whole-envelope/live HTTP/pipeline variants chưa chứng minh đầy đủ trên SQL |
| DF-G3-T004 | Unit replay/TX/lease PASS | PASS:real rollback1142, original receipts sauCOMPLETE, current revocation, concurrent RR visibility | PARTIAL:chưa đủ tất cả DF-TC variants; ví dụ seq0 đã commit rồi seq1 SQL fault của DF-TC-031/V01; SQL commit ACK-loss/crash NOT_RUN |

G3A-FIX01 hoàn thành đúng scope đã duyệt; **không tự chạy thêm đợt HTTP/NiFi/SQL-fault mở rộng để nâng gate**. Mô phỏng mất delivery ACK là bỏ qua receipt sau service commit rồi gọi lại; không fault-inject mất ACK của SQL COMMIT hoặc HTTP socket thật. Không tuyên bố exactly-once/full27qualityrules. Valid results vẫn UNMATCHED, không canonical work/link/conflict/selection G4.

G3A tổng thể PARTIAL_WITH_MYSQL_PROOF; blocker RAM cũ được giải quyết trong FIX01. Gate0 PARTIAL; standalone NiFi prerequisite PASS kế thừa; full Gate A/B–E NOT_RUN; G3B/G4 NOT_STARTED. Không commit/push/merge/deploy hoặc tự làm bước tiếp theo.

### Cleanup và bảo vệ

MySQL riêng exited0/OOMfalse/restart0, attach/helper/relay đóng; network riêng0endpoint, volume/schema/synthetic data/failed attempts giữ để review. Không host listener8080/13308/13309/13318/13319/18443/18444 ở final check; binding13318 vẫn thuộc stopped container retained, không tự coi port đã hết reservation.

Năm AI containers đang exited ở preflight, giữ cùng ID/image/status/StartedAt/FinishedAt/restart/OOM/port/mount references ở final. Bốn G2B/G2C DB containers và NiFi cũ cùng protected named volume references khớp trước–sau. Không read Env/log/business API/SQL của AI hoặc SQL/mount đọc dữ liệu protected DB. Metadata preservation **không chứng minh nội dung nghiệp vụ bên trong DB**; không quy thay đổi ngoài phiên cho nhiệm vụ.

Final source safety đối chiếu268file:chỉ test Java và hai MD thay đổi có chủ đích, không file mất hoặc untracked mới ngoài ignored run; git status tracked/cached giữ nguyên, diff/check PASS, links/UTF-8 kiểm. P09/PRE01, SRS/RTM, root POM, V1–V3/native migrations, G1/G2, frontend, producer, Compose chung, isolation-plan, HTML/ZIP giữ nguyên. Credential scan dùng DPAPI CurrentUser của riêng năm secret synthetic, exact values và đoạn16ký tự trong bộ nhớ; không đọc credential protected của phiên khác.

### Tám phương thức MySQL — actual/expected

Nguồn tên là lớp test hiện hành và XML mới, không suy từ mô tả. [Runtime attempt03 XML](../../../runtime/target/g3a-fix01-20261226T032602821Z-e1c3f02e/attempt-03/TEST-vn.utbridora.dataflow.persistence.DataflowG3AMySqlIT.xml) và [sanitized log](../../../runtime/target/g3a-fix01-20261226T032602821Z-e1c3f02e/attempt-03/process.log).

| Test method | Expected/actual | Seconds | Status |
|---|---|---:|---|
| reverseOrderTwentyOneRowsAndLostLastAckReturnOriginalReceiptsAfterComplete |21rows/2chunks;seq1 PARTIAL→seq0 COMPLETE;replay cả hai trả receipt cũ,counters/effects/audit không tăng |4,472|PASS|
| malformedIsDurableUnknownWhileEmptyIsProvenCompleteZero |Raw giữ bytes,QUARANTINED/countUNKNOWN;replay không effect;empty generation mới COMPLETE0 |3,406|PASS|
| sameGenerationConflictAndMissingRawNeverOverwriteRetainedBytes |Different bytes409/old bytes nguyên;missing raw409,không recreate hoặc metadata effect |3,419|PASS|
| invalidDateAndUnmappedAliasBecomeTerminalErrorsWithoutSourceVersion |Invalid row/result/counter terminal1,COMPLETE;SOURCE_VERSION0 |3,342|PASS|
| currentAliasCredentialAndRootChildRevocationDenyReceiptReplay |Client/key disabled/expired/alias mismatch/root-child revoke deny trước receipt;restorefixture→receipt cũ,không effect mới |3,552|PASS|
| auditFaultRollsBackReceiptResultsCountersAndPreservesRawForRetry |MySQL1142 thực;mọi staged effect/root/counter/receipt rollback;raw còn,retry accepted1 |7,237|PASS|
| concurrentPrepareSeesCommittedRawEvenAfterEarlierRepeatableReadSnapshot |Hai kết nối thật,cùnggeneration→một201/một200,cùngrun,oneaudit;raw/receipt mới visible sauROOT |9,714|PASS|
| concurrentChunkSeesReceiptCommittedAfterItsEarlierRepeatableReadSnapshot |Reader snapshot trước writercommit;currentreads thấyreceipt;samereceipt,oneCHUNK/result,khôngdoubleaudit |9,785|PASS|

Suite8executed/8PASS/0FAIL/0ERROR/0SKIP, Maven exit0 và BUILD SUCCESS; suite time68,63s gồm setup/teardown. Không cộng migration standalone hoặc attempt02 không XML vào8.

| Phase | UTC start → finish | +07 start | Exit/completion |
|---|---|---|---|
| Compile fixture | Lưu trong compile-r1.log |10:31:43 chốt |Exit0/BUILD SUCCESS,không SQL |
| Migration standalone attempt01 |03:39:44.006→03:40:03.578 |10:39:44 |Exit0,3apply/validate/no-op0 |
| Runtime attempt02 |03:40:22.565→03:44:23.487 |10:40:22 |Exit1/bounded timeout,no completion XML |
| Runtime attempt03 |03:47:06.122→03:48:20.337 |10:47:06 |Exit0/BUILD SUCCESS,8/8PASS |
| Offline attempt04 |03:48:39.217→03:48:51.276 |10:48:39 |Exit0/verify/repackage BUILD SUCCESS,187/186/1 |

Commands đã lọc:node runner --resume; Maven offline/private settings/cache,module backend,-Dtest=DataflowG3AMySqlIT test cho runtime; verify cho offline, forkCount0; chỉ runtime G3A opt-in true, G2B/G2C false. Credentials chỉ environment/stdin theo process cần dùng; không command line/log. Source/test chốt có trước cả runtime attempt03 và offline attempt04.

Hồi quy offline tách riêng:15suite,187tests/186PASS/0failure/error/1SKIP. 111G3A unit/contract đềuPASS; SKIP Windows symlink kế thừa, junction/cross-JVM lease vẫn có bằng chứng riêng. MySQL đã stopped trước offline; XML runtime cũ không cộng vào187. Không tạo thêm tests để tăng số lượng.

### QA chốt FIX01

Đối chiếu268file:265file không đổi, chỉ1test Java và2báo cáo append theo whitelist; historical prefix của cả hai báo cáo giữ byte-for-byte. UTF-8/local links/Git diff và cached diff check đạt. Quét source/docs/log/XML/fixtures với5credential synthetic riêng trong bộ nhớ:0findings. Kiểm PID/CreationDate sau cleanup:0owned helpers còn chạy.

Unicode/JSON native có unit evidence; filesystem proof chung của immutable storage không thay cho SQL roundtrip của parser variants còn thiếu. Không dùng PASS FIX01 để suy full task hoặc gate đã đủ.

QA đã phát hiện pipe PowerShell làm mất dấu ở phần append; phần này được ghi lại từ payload UTF-8 chuẩn, giữ nguyên prefix lịch sử. Scan và source/link checks được chạy lại sau sửa; không cần chạy lại tests vì không đổi source đã kiểm.


## G3A-FIX02 · 26/12/2026 · Rà acceptance và kiểm chứng bổ sung

**Checkpoint mở FIX02: IN_PROGRESS.** Có hiệu lực sau nhận định tổng quát FIX01; kết luận từng task sẽ căn cứ bảng dưới và kết quả chốt, không coi toàn bộ variants của root đa phase là prerequisite của mỗi task. Lịch sử G3A/FIX01 giữ nguyên.

Nguồn: [P09 registry](../../03-implementation-plan/09_IMPLEMENTATION_BACKLOG_AND_DEPENDENCIES.md), [P10 handoff](../../03-implementation-plan/10_PHASE_GATES_AND_CODEX_HANDOFF.md), [P11 ownership](../../03-implementation-plan/11_TEST_EXECUTION_AND_ACCEPTANCE_PLAN.md), [P04 backend](../../03-implementation-plan/04_BACKEND_DATABASE_AND_API_PLAN.md), [S07 API](../../02-specification/07_REST_API_CONTRACTS.md), [S14 tests](../../02-specification/14_TEST_SPECIFICATION_AND_ACCEPTANCE.md). G0.4C correction/P11 cụ thể có ưu tiên so với mô tả tổng quát/test-root references; không sửa nguồn chuẩn.

| Task | Tiêu chí cụ thể | Nguồn file + dòng/symbol | Mức kiểm chứng phải có | Evidence hiện có | Khoảng trống thực | Task/phase chịu trách nhiệm | Hành động FIX02 | Trạng thái sau kiểm |
|---|---|---|---|---|---|---|---|---|
| T001 | Raw durable trước parse; lease giữ qua commit | P09:124;P04 RawPreparationService.prepare;S08:278 | Filesystem + transaction integration | Store8/service11;FIX01 PREPARESQL | Chưa assert lease trong actual commit callback | DF-G3-T001 | Real SQL commit synchronization + FS lease | PENDING |
| T001 | Generation immutable, malformed UNKNOWN, EMPTY0 | P09:124;S07 API009 | Unit/contract + SQL | FIX01 ba methods tương ứng, hash khớp | Không bắt chạy lại chỉ để tăng số | DF-G3-T001 | Reuse; regression khi shared fixture thay đổi | VERIFIED_IN_FIX01 |
| T001/T003 | Sanitized request/status + DB/audit delta, auth hiện hành | P04:48/70;P09:124–127;S14:185/193/210 | Controller contract + real SQL; không có yêu cầu socket riêng tại G3A | MVC30/security40 riêng SQL8 | Chưa cùng real filter/grants/controller/SQL boundary | DF-G3-T001/T003/T004 | MockMvc + real BCrypt/filter/current SQL grants; ghi đúng tầng, không TCP/TLS HTTP | PENDING |
| T002 | CSV BOM/Unicode/multiline, original cells/physical lines | P09:125;S14:115/210;NativeLexicalParser.csv | Native parser + SQL roundtrip | Parser18/unit;CSV SQL đơn giản | Chưa native Unicode/locator roundtrip | DF-G3-T002 | Prepare/ingest CSV bytes + SQL/FS assertions | PENDING |
| T002 | JSON native number/object/array/null/missing/pointer | S07 mục10;S14 R03;S08 source_record | Native parser + SQL roundtrip | Parser/type guard unit | Chưa TASK JSON native SQL | DF-G3-T002 | TASK connection riêng, giữ native values và invalid occurrences | PENDING |
| T002 | 200/201, malformed/limit không silent truncate | P09:125;S07 API009 | Unit/SQL mức file/occurrence | Unit boundary18;SQL malformed/empty | Chưa durable boundary200/201 | DF-G3-T002 | SQL200rows/201quarantine;oversize trước TX | PENDING |
| T003 | MC read-only/revalidate mọi row sau lần đúng | P09:126;S07:877–891/1959 | Service + scoped DB delta | Manifest16/FIX01 MC readonly | Negative full-envelope SQL chưa có | DF-G3-T003 | Shape/type/last ordinal/order/locator/native projection/binding negatives | PENDING |
| T003 | Header/mode/body limits bị chặn đúng boundary | S07 API010;S14 C03/C05/C06/C07/C10/C12 | Controller/validator contract; không ép vào SQL | MVC30/manifest16, hash còn hiệu lực | Không cần mọi malformed header chạm DB | DF-G3-T003 | Reuse + representative real-filter SQL contract | VERIFIED_AT_CONTRACT_LAYER |
| T004 | Prefix seq0 commit, seq1 real SQL rollback/retry | S14:524/568 DF-TC-031/V01;P09:127 | Real MySQL transaction/delta | FIX01 audit fault single chunk | Thiếu committed-prefix variant | DF-G3-T004 | 21rows/2chunks,fault account1142,original receipts replay | PENDING |
| T004 | Receipt-first COMPLETE/payload/key/current grant | P11:36–44/80 C-F02-01–09;P01 F02 | Scoped SQL + controller status where applicable | FIX01 completed replay/revoke/concurrent writer | Khác payload chính xác code;missing receipt;active generation/two retries | DF-G3-T004 | Bổ sung đúng F02 branches;không đổi receipt cũ | PENDING |
| T004 | Expired receipt proof không tái effect | P11 C-F02-05;S08 DF-DB-009:227/229;V3 ck_receipt_kind | Defined expired state + fail-closed reader | Missing raw guard;body luôn retained | S08 cho nullable/≥14d nhưng V3 buộc CHUNK body object;chưa TTL/expired marker cụ thể | T004 reader;T010 retention producer | Xác minh nguồn mâu thuẫn,không sửa V1–V3/không bịa TTL hoặc fixture trái CHECK;hoàn tất nhánh độc lập | NEEDS_CONTRACT_RECONCILIATION |
| T004 | Mất delivery ACK sau commit | P09:127;P11 C-F02-01;S14 DF-TC-019–021 | SQL effect/replay + contract; transport retry riêng | FIX01 bỏ qua receipt rồi replay | Không chứng minh mất HTTP socket hoặc SQL ACK | T004 core;T007/T008 transport | Giữ ba mức proof tách biệt;không ép TCP khi AC chưa yêu cầu | CORE_VERIFIED_TRANSPORT_NOT_RUN |
| G3B | NiFi ACK bytes/retry/listing/restart/back pressure | P09:128–133;P11 C-F01/C-F04;P10 G3 | NiFi/provenance/runtime full flow | Standalone prerequisite lịch sử | Chưa triển khai pipeline | T005–010,G9-T001/002/004 | Chuyển đúng owner,giữ NOT_RUN | OUTSIDE_FIX02_NOT_RUN |
| G6/G9 | Native command SQL ACK-loss/recovery và full restart/chaos | P10 G6/G9;P09 G6-T004,G9-T004;S13 command recovery | Native writer/ledger/real system | G2C prerequisite,không native handoff | Không dependency của raw/parser task khi chỉ có root mapping | G6 integration/G9 hardening;DF restart T009 | Không tự chuyển test khó;chỉ các scenario đúng component/owner được để sau | OUTSIDE_FIX02_NOT_RUN |

Workspace FIX02 đã xác minh root/branch/HEAD,268hash khớp checkpoint FIX01; AGENTS hash47c8ba708d64f23cde5df381a5d1061d3d7d3dd1f29dbaef5f1a8b91b91c2c06 không đổi. G3A-DEC-001 và PRE01 PLANNED trướcG6 giữ nguyên. Không bắt đầu G3B/G4/G9. Runtime chỉ được chạy sau fresh RAM/ownership guard; actual effort UNKNOWN.

<a id="g3a-fix02-result"></a>

### Kết quả kiểm chứng chốt G3A-FIX02 · 26/12/2026 (+07:00)

**T001/T002/T003 PASS; T004 PARTIAL, cụ thể C-F02-05 receipt retention expired chưa có contract biểu diễn/TTL được duyệt. G3A tổng thể PARTIAL.** [Ma trận acceptance, nguồn/owner và phân tích lỗi](G3A_RAW_INGESTION_AND_TRANSACTION_REPORT.md#g3a-fix02-result) có hiệu lực sau nhận định tổng quát FIX01. Không có blocker RAM trong các invocation đã chạy.

Run: `g3a-fix02-20261226T040546285Z-8779c105`. Artifacts ở ignored runtime/target, không coi là file tracked:

- [Baseline268/hash/status](../../../runtime/target/g3a-fix02-20261226T040546285Z-8779c105/source-baseline.json).
- [Run state/identity/screens/metrics/invocations](../../../runtime/target/g3a-fix02-20261226T040546285Z-8779c105/run-state.json).
- [JUnit summary theo phase và từng method](../../../runtime/target/g3a-fix02-20261226T040546285Z-8779c105/junit-summary.json).
- [SQL source-chốt XML attempt-02](../../../runtime/target/g3a-fix02-20261226T040546285Z-8779c105/attempt-02/TEST-vn.utbridora.dataflow.persistence.DataflowG3AMySqlIT.xml), [log](../../../runtime/target/g3a-fix02-20261226T040546285Z-8779c105/attempt-02/process.log).
- [Offline verify/repackage log attempt-03](../../../runtime/target/g3a-fix02-20261226T040546285Z-8779c105/attempt-03/process.log).
- [Final source/links/prefix safety](../../../runtime/target/g3a-fix02-20261226T040546285Z-8779c105/final-source-safety.json), [PID/listener cleanup](../../../runtime/target/g3a-fix02-20261226T040546285Z-8779c105/process-cleanup.json), [credential scan](../../../runtime/target/g3a-fix02-20261226T040546285Z-8779c105/credential-scan.json).

#### Invocation, source SHA và kết quả không cộng trùng

| Invocation | UTC → finish; ngày26/12 | Actual/exit | Vai trò |
|---|---|---|---|
| compile-r1 | Thời gian đầy đủ trong compile-r1.log | test-compile/BUILD SUCCESS/exit0 | Compile16SQLmethods trước chạy; không SQL proof |
| SQL attempt-01 |04:18:16.973→04:20:04.491 |16tests/15PASS/1FAIL/0ERROR/0SKIP;exit1 | Phát hiện changed payload trả sai code; không tính như source-chốt PASS |
| unit-red | Giữ unit-red.log và unit-red-xml |26tests/24PASS/2FAIL;exit1 | Chứng minh code/reason assertions đỏ trước patch |
| unit-green | Hoàn tất04:24:21 (+07:11:24:21), log giữ |26tests/26PASS/0FAIL/0ERROR/0SKIP;exit0 | Hai suites validator16/chunk10 sau patch; subset của offline |
| SQL attempt-02 |04:26:41.626→04:28:33.296 (+07:11:26:41) |16tests/16PASS/0FAIL/0ERROR/0SKIP;exit0/BUILD SUCCESS |8regression FIX01 +8methods mới; suite107,9s gồm setup/teardown |
| Offline attempt-03 |04:29:04.519→04:29:18.017 (+07:11:29:04) |188tests/187PASS/0FAIL/0ERROR/1SKIP;verify/repackage exit0 | MySQL đã stop04:29:02.665;15suites XML riêng, không tính SQL XML cũ |

Command đã lọc: `node --max-old-space-size=64 <owned-run>/run.mjs --resume`; Maven3.9.15/Temurin21.0.11, module backend, offline `-o`, private settings/cache kế thừa; runtime `-Dtest=DataflowG3AMySqlIT test`, offline `verify`, `-DforkCount=0`. Runtime chỉ G3A MySQL opt-in=true; G2B/G2C=false. Credentials không nằm trong command line/log. Một JVM heap208MiB/metaspace176MiB/codecache40MiB/SerialGC/ActiveProcessorCount2/stack512KiB; không thêm server JVM. Cấu hình JVM không phải bằng chứng hard RSS cap512MiB; không đo RSS peak. Warnings JVM/negative startup được giữ trong log; exit/XML/BUILD SUCCESS được đối chiếu.

| Source chốt | SHA-256 |
|---|---|
| ingestion/IngestChunkService.java |ff4d3b5e9c763fe47f354b945a44980560fc2a548f41e6c1c60252780fbc8a6c |
| ingestion/ManifestValidator.java |725c784fa2abed807e45d0fc8057e5937e375d418aae439b6f13abfb0d5d3598 |
| test ingestion/IngestChunkServiceTest.java |da5173ef11d336a905f26a24c198de2ed43937f0e45839ca3cf260a990f53c9a |
| test persistence/DataflowG3AMySqlIT.java |0caa6c25c86b55aaad941d506e1a57448c7cbcc7396445c9474615e9be9872db |

Bốn hash ghi ngay trong invocation SQL attempt-02 và offline attempt-03 trùng current source; không dùng kết quả source cũ để chốt. Thay đổi do FIX02:2production ingestion classes/2test Java/2MD append; tên đầy đủ và hash trước/sau trong final-source-safety. Một unit mới làm tổng offline187→188, G3A subtotal111→112, IngestChunkServiceTest9→10.187PASS là actual cuối; không dùng số lịch sử186PASS của FIX01. SKIP vẫn Windows symlink privilege kế thừa; junction/cross-JVM lease trong suite retention vẫn có bằng chứng, không đổi Windows privilege.

#### Tám methods SQL mới — actual/asserted delta

| Method trong DataflowG3AMySqlIT | AC và actual/asserted effect | Seconds | Status |
|---|---|---:|---|
| csvNativeBomMultilineRoundTripsThroughSql |T002:raw bytes/hash/size nguyên;2occurrences/native/csvCells tiếng Việt/comma/CRLF/emoji,physical2/4;CHUNKaccepted2;canonical result title LF |3,399|PASS|
| taskJsonNativeTypesAndPointersRoundTripThroughSql |T002:TASK JSON+BOM4native records giữ number/object/array/boolean/null/missing;/records/0…3;4occurrences,accepted1/invalid3/COMPLETE |3,513|PASS|
| fileBoundaryCountsAreDurableWithoutTruncation |T001/T002:200rows→200occurrences/10chunks;newgen201→422/countUNKNOWN/rawretained/noocc;2MiB+1→413/scoped DB vector không đổi |4,241|PASS|
| manifestNegativeVariantsNeverPersistValidationBypass |T003:validMC trước/sau12negatives;shape/type/extra400;binding/projection/order…409;receipt/effect/audit/counts/ROOT không đổi, không bypass flag |4,042|PASS|
| prefixRollbackAndRetryPreserveCommittedChunk |T004/DF-TC-031/V01:seq0receiptPARTIAL20;seq1faultMySQL1142→0receiptseq1,terminal20,prefixrows/counters/raw nguyên;retry1→COMPLETE21/audit3;replay nguyên/no delta |7,539|PASS|
| completedReplayVariantsDoNotCreateNewEffects |T004 C-F02-02/03/06/08/09:changedbodyIDEMP409;wrongkeyMANIFEST409;oldgenreplay noROOTadvance;two concurrent retries same receipt/no delta;missingrawMISSING_CONTENT;defensive COMPLETE-missingreceipt đúng reason/no effect |7,714|PASS|
| publisherLeaseRemainsHeldAcrossActualSqlCommit |T001:raw bytes trước INSERTbatch;3actualTXcallbacks đều không lấy lease thứhai;afterCommit thấyPREPAREreceipt1;afterCompletion COMMITTED;return rồi lease khả dụng |3,313|PASS|
| authenticatedMvcUsesRealGrantsAndSql |T001/T003/T004:real FilterChainProxy/BCrypt/currentSQLgrants/controller/service;401/noeffect,201/raw2,200/MCreadonly,409/sanitized/noeffect,200/CHUNK,200/originalreplay/noeffect,403/ROOTrevoke/noeffect |5,644|PASS|

Tên/seconds lấy XML mới; một method có nhiều assertions/variants, không biến chúng thành số test JUnit mới. Read-only kiểm business tables/ROOT vector; technical lease/lockfile không phải business write. Unit/controller negatives bị chặn trước service không bắt buộc có SQL query. SQL lease test instrument callback trên JdbcTemplate thật, không thay database bằng mock. Concurrency dùng independent JDBC connections, không chia sẻ fixture SingleConnectionDataSource giữa workers.

#### Tám regression FIX01 chạy lại trên source chốt

| Method | Seconds | Actual |
|---|---:|---|
| reverseOrderTwentyOneRowsAndLostLastAckReturnOriginalReceiptsAfterComplete |4,194|PASS;21rows/2chunks,original PARTIAL receipt replay sauCOMPLETE,no duplicate effects |
| malformedIsDurableUnknownWhileEmptyIsProvenCompleteZero |3,422|PASS;UNKNOWN/quarantine/immutable raw;empty generation COMPLETE0 |
| sameGenerationConflictAndMissingRawNeverOverwriteRetainedBytes |3,458|PASS;differentbytes409,missingraw409,không overwrite/recreate |
| invalidDateAndUnmappedAliasBecomeTerminalErrorsWithoutSourceVersion |3,386|PASS;terminal invalid,không SOURCE_VERSION |
| currentAliasCredentialAndRootChildRevocationDenyReceiptReplay |3,669|PASS;current revocation deny,restorefixture trả original receipt |
| auditFaultRollsBackReceiptResultsCountersAndPreservesRawForRetry |6,771|PASS;real MySQL1142,rollback toàn chunk và giữ raw,retryaccepted1 |
| concurrentPrepareSeesCommittedRawEvenAfterEarlierRepeatableReadSnapshot |9,772|PASS;two connections/snapshot trướccommit;201/200 cùngrun,audit1 |
| concurrentChunkSeesReceiptCommittedAfterItsEarlierRepeatableReadSnapshot |9,777|PASS;current read thấy receipt sauwritercommit,CHUNK/result1/audit2 |

#### Tầng proof và giới hạn chính xác

| Boundary | Kết luận | Không suy ra |
|---|---|---|
| Storage/native parsing/manifest/actual SQL transactions |FILESYSTEM_RUNTIME_VERIFIED,MYSQL_RUNTIME_VERIFIED;gắn methods/suite tương ứng |Power loss/fsync/disk crash/full27G4rules |
| Sanitized controller/auth + SQL |MOCK_MVC_WITH_REAL_SECURITY_AND_SQL_VERIFIED;secure servlet request là fixture |Không embedded HTTP server/socket/TLS handshake của API-009/010;không browser/NiFi |
| Lost delivery receipt sau service commit |SQL committed effects + bỏ qua returned receipt rồi replay original |Không fault HTTP socket response hoặc ACK của SQL COMMIT |
| Ingestion SQL COMMIT ACK-loss/crash |NOT_RUN;P09/P11 lostACK core không mô tả fault SQL COMMIT riêng;source/owner đối chiếu trong report |Không đổi tên mô phỏng hoặc tự tuyên bố chuyển G9/PASS |
| Expired receipt C-F02-05 |NEEDS_CONTRACT_RECONCILIATION/PARTIAL trực tiếp T004 |Missing raw đã409 không chứng minh receipt expiry;không invent TTL/disable CHECK |
| NiFi restart/DF restart/native writer/system matrix |NOT_RUN đúng T005–010/G6/G9 owners |Không nâng full root/Gate từ backend contributor |

#### RAM và runtime identity

GlobalMemoryStatusEx Windows total16.849.293.312byte; required=ceil(max(4,89GiB;20%total+1GiBMySQL+512MiBJVM+256MiBoverhead))=**5.250.597.520byte**. Không dùng RAM Docker VM/Task Manager làm physical Available. Sau compile/unit lâu, screen lại đủ3mẫu10giây và ngay trước start.

| Lượt chốt/UTC | Available bytes |
|---|---:|
|04:25:54.7827284Z |6.103.232.512 |
|04:26:05.1910316Z |6.106.529.792 |
|04:26:15.6419204Z |6.117.507.072 |

Mẫu thứ3 được đo ngay trước docker start (container StartedAt04:26:16.500897007Z), không có build/cấu hình dài xen giữa. Các lượt screening đầu/attempt-01 cũng giữ trong ram-screen/run-state; không chỉ lấy mẫu tốt cuối. Trong toàn runtime FIX02 và lượt chốt:minimum sampled Windows Available **5.139.316.736byte**; cgroup memory.peak **596.377.600byte**; sampled host CPU peak **14,67%**;cgroup swap max0;OOM/oom_kill/restart0. Available thấp nhất nhỏ hơn ngưỡng cho phép start4,89GiB nhưng cao hơn stop reserve20%=3.369.858.662,4byte; hai ngưỡng phục vụ hai thời điểm khác nhau, không hạ guard start. Không có điều kiện stop reserve/OOM được kích hoạt. Sau stop+offline Available5.742.436.352byte04:29:18.578Z.

MySQL cap1GiB/CPU1/buffer128MiB/maxconnections20;swaplimit=memorycap;internal network,không privileged/hostnetwork/socketmount;không NiFi/native MySQL đồng thời. Cgroup swap0 không chứng minh host không paging I/O;CPU/RAM là sampled probe synthetic,không benchmark hoặc cam kết fullstack.

| Identity/transport | Actual |
|---|---|
| Container retained |628733c0ffff5ecf217373536f8333483b3c7fe41a898bfcd5715681c1f274b6 |
| Project/network/volume |g3a-fix01-20261226t032602821z-e1c3f02e;network/volume suffix_db;internal=true |
| Server/schema/client/internal port |MySQL8.4.10;UUIDe516395f-00dd-11f2-b295-d2ebd15afff0;utb_dataflow_demo;127.0.0.1:13318/3306 |
| Cached image index |sha256:c831a0f11348d402b43d77453e17d770be2eef356615a2823fe0f5a0d6c8b9af |
| Linux amd64 platform image |sha256:ef9038553b7ea407704f16770e407ffd32f5566f125d0d94f63ff736af1d43f8 |
| JDBC |Owned loopback byte relay qua exact container;UUID/schema/account/internalport guard;sslMode=REQUIRED,require_secure_transport=ON,accounts REQUIRE SSL;nonempty cipher asserted thực |
| CA/hostname verification |NOT_VERIFIED;không nói TLS_REQUIRED đồng nghĩa VERIFY_IDENTITY;không lưu negotiated cipher name |
| Admin |Owned Unix socket để identity/validate/snapshot;không gọi là TLS |
| Roles |df_app/df_g3a_fault/df_g3a_observer/df_migrator kế thừa đúng quyền hẹp;không thay grants;fault account thiếuINSERTaudit→1142 |
| Migrations |VALIDATED/no-op0,sameUUID/schema;V1=-1727331698,V2=-1590472856,V3=435704910;history/checksums trước/sau khớp;không FRESH/provision |

Data fixtures mới dùng UUID/connection/generation/raw root riêng FIX02. Fingerprint **183rows/12scopes FIX01** giữ SHA256e0c6318c317d2823e8440a8880f9f7c6ade24c0a7c3bf60576822096995b8779 trước/sau. Tổng retained sau cả failed+PASS FIX02:source_connection90/source_identity46/ingestion_batch51/source_record731/processing_result137/ingest_receipt83/audit_log83;work_item/work_evidence/snapshot/report_sync0. Đây là fixture counts,không test count hoặc dữ liệu DB bảo vệ. Ca missingraw chỉ xóa đúng một raw synthetic mới của case để mô phỏng lỗi,không cleanup raw cũ. Không DELETE/UPDATEreceipt hoặc audit để ép test.

#### Cleanup, QA và giới hạn bảo vệ

MySQL retained exited0/OOMfalse/restart0 lúc04:29:02.665Z; attach/relay/watcher/JVM wrapper kết thúc;không helper PID thuộc run còn sống theo đối chiếu PID/CreationDate. Final listener metadata không có8080/13308/13309/13318/13319/18443/18444;không gọi HTTP các cổng này. Binding13318 vẫn nằm trên stopped container,không coi đã hết reservation. Network internal0endpoints khi container stop;volume/schema/fixtures/audit/receipts vàfailedattempts giữ nguyên để review.

Năm container AI quan sát exited và giữ cùng ID/image/state/timestamps/restart/OOM/ports/mount references;4G2B/G2CDB+1NiFi và12protected named-volume references cũng khớp. Không source/Git/env/log/credential/SQLAI,không SQL/mount đọc DB G2B/G2C. Selective metadata equality chỉ chứng minh metadata,không chứng minh nội dung nghiệp vụ bên trong protected DB.

268baselinefiles:262unchanged,6changed đúng whitelist;không missing/newuntracked ngoài ignored run.4Javahash đồng nhất giữa finalSQL/offline/current;hai report prefix trướcFIX02 byte-for-byte nguyên. UTF-8/relative links/anchors/Markdown tables phần append/diffcheck/cached diffcheck đạt;tracked status kế thừa giữ nguyên. Root/branch/HEAD/AGENTS hash như preflight. Sáu secret synthetic riêng được DPAPI CurrentUser giải trong memory để scan exact vàfragments16ký tự,findings0;old encrypted FIX01backup hash giữ nguyên,không host plaintext credential file. Scan source/docs/log/XML/fixtures trong phạm vi run,không khẳng định toàn repository không secret.

Sandbox ban đầu từ chối CIM read;đã dùng approval hợp lệ cho cùng thao tác read-only và ghi process-cleanup,không đổi sandbox/quyềnWindows. Không có automatic-approval rejection còn chặn. Không Gitmutation/commit/push/merge/deploy,không imagepull/build/containerdelete/volumedelete/engine-or-WSLrestart. Không sửa sharedsource/migration/SRS/RTM/P09/P10/P11/frontend/HTML/ZIP/isolation-plan. Không phát sinh source mới ngoài whitelist;runner/artifacts chỉ ignored run.

**Điểm dừng:**T001–T003PASS;T004PARTIAL(C-F02-05/P11:40/80).Cần hợp đồng expiry/availability được duyệt rồi implement reader+SQL expiry case phù hợp mà giữ immutable proof;không lấy retention≥14ngày làm TTL tự động. G3AtổngthểPARTIAL;Gate0PARTIAL/fullGateA/B–ENOT_RUN;standaloneNiFiprerequisitePASSkếthừa;G3B/G4/G9NOT_STARTED;G3A-DEC-001/PRE01/baseline82tasks100edges164h/100htarget giữ nguyên;actualeffortUNKNOWN.

<a id="g3a-fix03-result"></a>

## G3A-FIX03 · 26/12/2026 · Kiểm chứng policy14ngày

**SOURCE/OFFLINE PASS trong phạm vi đã chạy; SQL và expiry MockMvc+SQL NOT_RUN/BLOCKED_INSUFFICIENT_RAM. T004/G3A vẫn PARTIAL.** Contract blocker cũ của FIX02 đã được người dùng giải quyết bằng G3A-FIX03-DEC-001; thiếu runtime proof là blocker hiện tại. [Ma trận case và task](G3A_RAW_INGESTION_AND_TRANSACTION_REPORT.md#g3a-fix03-result) và [quyết định bền vững P00](../../03-implementation-plan/00_APPROVED_IMPLEMENTATION_BASELINE.md#g3a-fix03-receipt-policy) có hiệu lực sau phần lịch sử phía trên.

Run ignored: `g3a-fix03-20261226T051025578Z-3ed6f94d`.

- [Source baseline268/status/AGENTS](../../../runtime/target/g3a-fix03-20261226T051025578Z-3ed6f94d/source-baseline.json).
- [Unit28 và source hashes](../../../runtime/target/g3a-fix03-20261226T051025578Z-3ed6f94d/unit-result.json), [log UTF-8 của unit-r4](../../../runtime/target/g3a-fix03-20261226T051025578Z-3ed6f94d/unit-r4.utf8.log).
- [Offline invocation/nguồn/RAM/CPU](../../../runtime/target/g3a-fix03-20261226T051025578Z-3ed6f94d/offline-state.json), [verify/repackage log](../../../runtime/target/g3a-fix03-20261226T051025578Z-3ed6f94d/offline-verify.log).
- [JUnit summary16suites, SQL compiled/NOT_RUN](../../../runtime/target/g3a-fix03-20261226T051025578Z-3ed6f94d/junit-summary.json).
- [RAM screening đầu](../../../runtime/target/g3a-fix03-20261226T051025578Z-3ed6f94d/ram-screen-initial.json), [screen lại sau build](../../../runtime/target/g3a-fix03-20261226T051025578Z-3ed6f94d/ram-screen.json).
- [Metadata chọn lọc](../../../runtime/target/g3a-fix03-20261226T051025578Z-3ed6f94d/metadata-only.json), [so sánh canonical](../../../runtime/target/g3a-fix03-20261226T051025578Z-3ed6f94d/metadata-comparison.json).
- [Safety/hash/links/prefix](../../../runtime/target/g3a-fix03-20261226T051025578Z-3ed6f94d/final-source-safety.json).

### Chính sách và proof levels

PREPARE/API-009 và CHUNK/API-010 dùng cùng ReceiptReplayPolicy; WINDOW cố định Duration.ofDays(14). Repository chỉ bổ sung SELECT committed_at scoped/FOR SHARE sau current auth và ROOT/run locks. Chuỗi timestamp SQL được parse strict thành LocalDateTime, gắn UTC; now từ Clock inject truncate microsecond. Trước biên còn hạn; tại/sau biên409 DF_MISSING_CONTENT/RECEIPT_EXPIRED. ExceptionHandler convention status409→retryable=false/no-store, không cached body. Timestamp thiếu/hỏng/out-of-range→DF_MANIFEST_CONFLICT; không lấy now thay mốc. Production Clock.systemUTC kế thừa G2 không đổi. Không request clock/TTL/config hoặc schema mutation.

PREPARE malformed/empty không có ngoại lệ; original PARTIAL receipt có hạn riêng khi batch COMPLETE. Current revoke/hash/binding guards vẫn trước expiry; missing raw/proof guard có thể từ chối sớm đúng contract. MANIFEST_CHECK không có TTL receipt và slot mới không chịu TTL của receipt khác. Không side effect/audit/renew trong expired replay branch. T010 purge/tombstone/race sâu vẫn NOT_RUN. Đây là clock-based policy, không chứng minh chống host clock rollback hoặc marker expiry bất khả đảo.

| Tầng | Actual | Giới hạn |
|---|---|---|
| Source/helper/repository/service wiring |SOURCE_VERIFIED, compile PASS |Không thay cho SQL read/locks hoặc HTTP response thực |
| Unit policy |7methods/7PASS |Clock fixture, không14ngày thực hoặc DB clock change |
| Raw/chunk unit regression trong unit-r4 |11+10=21PASS |Repository/TX fixtures, không SQL semantics |
| Offline full module |195executed/194PASS/0FAIL/0ERROR/1SKIP;verify/repackage exit0 |SQL opt-ins false; không chạy API server/NiFi/native |
| SQL inherited16methods +expiry7methods |23methods COMPILE_VERIFIED;0executed tạiFIX03 |Không cộng XML IT cũ trong backend/target hoặc16PASS lịch sử vào lượt này |
| Expiry MockMvc real filter/current grants/MySQL |Test source compile PASS;execution NOT_RUN |Không socket/TLS API proof; SQL blocked trướcstart |
| Persisted vector/concurrency/reader recreation trên DB |Assertions đã viết,execution NOT_RUN |Chưa thực nghiệm zero delta cho source FIX03 |

Chi tiết từng case PREPARE normal/file-error/empty,CHUNK PARTIAL/COMPLETE,ba biên,current generation,two concurrent replays,revoke,wrong payload/key/binding,other slots/MC,recreated reader vàsanitized API errors nằm trong report. Mỗi path có assertion riêng trong23methods; không gộp hai paths thành một SQL PASS.

### Invocations và lỗi fixture được giữ

| Invocation | UTC/+07 vàactual | Kết luận |
|---|---|---|
| unit-r1 |Compile thất bại: method test MVC mới thiếu throws Exception;0tests của invocation |Sửa signature fixture, không sửa policy/security; log giữ |
| unit-r2 |27tests/26PASS/1FAIL;exit1 |Unit mới kỳ vọng reason=null; IngestionFailure.manifest hiện có reason=DF_MANIFEST_CONFLICT. Sửa expected chính xác theo convention, không nới assertion hoặc đổi production policy |
| unit-r3 |27/27PASS,hoàn tất05:17:35Z/12:17:35+07 |Checkpoint cũ trước bổ sung strict DB timestamp parser,không đại diện source chốt |
| unit-r4 |28/28PASS,exit0/BUILD SUCCESS;hoàn tất05:21:24Z/12:21:24+07 |7policy+11raw+10chunk;SQL23methods compile cùng lượt |
| Offline final |05:24:37.677Z→05:25:06.921Z (12:24:37→12:25:06+07),exit0/BUILD SUCCESS |195tests/194PASS/0FAIL/0ERROR/1SKIP,verify/repackage |
| Docker preflight kế thừa |Assert RAM Eligible trước lệnh Docker đầu tiên không đạt |Guard block,không runtime proof/khôngSQL;metadata-only sau đó là lệnh chỉ đọc riêng |
| SQL runtime |NOT_RUN |Không start container/relay/JDBC/migration/test;không completion XML mới để tính PASS/SKIP |

PowerShell redirected unit logs là UTF-16LE; giữ bytes lịch sử và tạo bản unit-r4.utf8.log sau nhận diện BOM, không decode nhầm thành “thiếu BUILD SUCCESS”. Lỗi kiểm tra log ban đầu không đổi kết quả XML. Unit source hashes được ghi sau completion và không patch source từ đó; final offline snapshot7hash trước start, kiểm lại sau finish/current. Invocations lỗi không có complete source-hash capture không được dùng để nghiệm thu source chốt; lịch sử lỗi và nguồn sửa đã ghi rõ.

Command đã lọc: Maven3.9.15/Temurin21.0.11,module backend,`-o -DforkCount=0`,private settings/cache G1 kế thừa. Unit selector ReceiptReplayPolicyTest/RawPreparationServiceTest/IngestChunkServiceTest;offline `verify`. DATAFLOW_DATABASE_ENABLED=false;G2B/G2C/G3A SQL opt-ins=false. Một JVM heap208MiB/metaspace176MiB/codecache40MiB/ActiveProcessorCount2/SerialGC/stack512KiB. Không native root/frontend build hoặc embedded API server. Caps không phải hard RSS cap; JVM RSS peak chưa đo. Mockito/JVM warnings và negative context failures expected giữ trong log.

Final offline16suites so với15suites FIX02: thêm ReceiptReplayPolicyTest7tests,188→195;G3A subtotal112→119. Các suite kế thừa còn76tests/75PASS/1SKIP. Symlink Windows SKIP giữ nguyên, không đổi Windows privilege; junction/cross-JVM retention evidence không bị hạ hoặc cộng lại. Unit-r4 là subset của offline, không cộng28vào195; runtime23methods compile không là23SKIP hoặc SQL PASS.

### Runtime identity và giới hạn an toàn

Tham chiếu retained từ FIX01/FIX02:container628733c0ffff5ecf217373536f8333483b3c7fe41a898bfcd5715681c1f274b6,MySQL8.4.10,UUIDe516395f-00dd-11f2-b295-d2ebd15afff0,schemautb_dataflow_demo,client127.0.0.1:13318/internal3306,projectg3a-fix01-20261226t032602821z-e1c3f02e. **Đây là identity lịch sử cho resume; FIX03 chưa xác minh UUID/schema/account qua SQL.** Chỉ metadata container hiện tại đã đọc,không lấy tên/port làm đủ pin target đểstart.

MySQL workload cap dự kiến giữ1GiB/CPU1/buffer128MiB/maxconn20/swaplimit=memory;JDBC TLS REQUIRED/REQUIRE SSL/cipher checks sẽ phải xác minh lại khi đượcstart. TLS/cipher/CA-hostname/no-op/Flyway runtime và fingerprint tất cả FIX01/FIX02 data **NOT_RUN trongFIX03**. File V1–V3 hash nguyên;checksum V1=-1727331698,V2=-1590472856,V3=435704910 là lịch sử FIX02,không phải query mới. Không FRESH/reset/clean/repair/baseline/drop/truncate/provision/grant hoặc receipt UPDATE/DELETE.

Không target workload start nên không có container peak/OOM/swap metrics mới;không gọi OOM0 lịch sử là kết quả SQL test. Metadata target vẫn exited0/OOMfalse/restart0,StartedAt04:26:16.500897007Z/FinishedAt04:29:02.665290796Z nhưFIX02. Không tạo relay/stub/appserver/credentials backup/raw root SQL;không mởDPAPI. Bảo toàn toàn bộ retained volumes/fixtures bằng cách không start/mutate/readSQL;không chứng nhận nội dung DB bằngmetadata.

Hai mẫu protected metadata05:22:25.136Z và05:28:17.980Z:5AI running,4G2B/G2CDB vàNiFi exited;ID/image/state/timestamps/restart/OOM/port/mount references tương đương sau chuẩn hóa thứ tự object keys/metadata arrays. Raw JSON.stringify từng báofalse do thứ tự metadata,canonical value diff=0;không coi đó là drift nghiệp vụ. Trạng thái trước mẫu05:22 ởFIX03 không được quan sát,không khẳng định toàn bộ khoảng chuyển phiênAI bất biến. Không source/Git/env/log/credential/databaseAI,không SQL/mount đọcG2B/G2C,khôngHTTP8080 hoặc login/start/stopAI.

QA source/docs:268baselinefiles,12file hiện hữu thay đổi đúngscope và2Javafile mới sau append;256file baseline còn lại giữhash. Tổng270file được bao phủ baseline+newfiles,không file mất/newuntracked ngoàiwhitelist;hai tracked frontend edits kế thừa giữ nguyên. Bảy hash source/test chốt khớp offline/current;hai report trướcFIX03 byte-for-byte nguyên. P09/P10/S14/RTM/rootPOM/V1–V3/G1/G2/native/frontend/producer/sharedCompose/isolation-plan/HTML/ZIP nguyênhash. UTF-8/local links/anchors/tables/diffcheck/cached diffcheck được kiểm;scope không là scan bảo mật toànrepository.

Không Gitmutations/stage/commit/push/pull/fetch/switch/merge/reset/restore/stash/clean/deploy,không Docker/WSL restart/prune/down/deletecontainer/deletevolume/killbyname,không owner/ACL/Windowsprivilege/sandbox change. Tool approval cho metadata/offline là recovery hợp lệ,không automatic approval rejection cònchặn. Các hoạt động DockerFIX03 chỉ metadata inspect;không có SQL connection,không external business API.

**Điểm dừng:** SOURCE/OFFLINE_VERIFIED_WITH_LIMITATIONS;C-F02-05 contract resolved/USER_CONFIRMED,SQL+expiryMockMvc NOT_RUN/BLOCKED_INSUFFICIENT_RAM;T001–T003PASSkếthừa,T004/G3APARTIAL. Gate0PARTIAL;fullGateA/B–ENOT_RUN;G3B/G4/G9NOT_STARTED;standaloneNiFiprerequisitePASSlịchsử;PRE01PLANNEDtrướcG6;82tasks/100edges/164hestimate/100htarget khôngđổi;actualeffortUNKNOWN. Resume đúng FIX0323SQLmethods khi guardRAM/identity đạt,rồi offline regression;không tự làm G3B.


### RAM v? an to?n ch?t FIX03

| Ph?m vi | Actual |
|---|---|
| GlobalMemoryStatusEx total/SQL required | 16.849.293.312 / 5250597520 byte |
| Screen sau build | 19 m?u,10gi?y/m?u,t?i ?a180gi?y; 2026-12-26T05:26:03.4844161+00:00 ? 2026-12-26T05:29:03.4736124+00:00 |
| Available cu?i/min trong screen sau build | 2760171520 / 2760171520 byte |
| Thi?u so ng??ng SQL | 2490426000 byte; kh?ng c?3m?u li?n ti?p ??t |
| Screen ??u | 19 m?u; cu?i5178064896 byte;kh?ng ??3m?u li?n ti?p |
| Offline guard ri?ng | Start2GiB (3m?u),stop1,5GiB;JVM512MiB budget+1,5GiB headroom;kh?ng d?ng guard n?y ?? startSQL |
| Offline sampled Available min / CPU host peak | 2617548800 byte / 82.39%;kh?ng l? JVM CPU/RSS peak |
| SQL workload m?i | 0start/0connection/0migration/0grant/0relay;container peak/swap/OOM m?i N/A |

C? [spot sample unit](../../../runtime/target/g3a-fix03-20261226T051025578Z-3ed6f94d/ram-observations.json) Available1.121.021.952byte l?c05:21:20.971Z. Unit ?? ho?n t?t exit0 l?c05:21:24;?? ki?m ti?n tr?nh k?t th?c v? kh?ng m? workload m?i cho ??n khi ?? budget offline. Kh?ng kh?ng ??nh nguy?n nh?n gi?m RAM ho?c to?n h? th?ng kh?ng ch?u paging. Sau build ch? ?o l?i t?i ?a3ph?t;kh?ng h? ng??ng SQL ho?c d?ng ?ng d?ng kh?c. [Facts t?ng h?p](../../../runtime/target/g3a-fix03-20261226T051025578Z-3ed6f94d/verification-facts.json), [cleanup PID/listener](../../../runtime/target/g3a-fix03-20261226T051025578Z-3ed6f94d/process-cleanup.json) v? [credential review](../../../runtime/target/g3a-fix03-20261226T051025578Z-3ed6f94d/credential-scan.json) gi? ?? review.

Offline wrapper kh?ng c?n PID s?ng;kh?ng Java Maven c?a backend DataFlow c?n ch?y theo query ch? ??c. Listener127.0.0.1:8080 v?n hi?n h?u trong metadata,???c gi? nguy?n,kh?ng g?iHTTP;kh?ng listener13318/18089/18099. Container G3A retained v?n exited0 t?FIX02,kh?ng ph?i container ???c FIX03 start r?istop. Kh?ng helper/relay/server SQL m?i ?? d?n. Pattern scan4nh?m tr?nsource/docs/artifacts UTF-8/UTF-16LE findings0;0credentials m?i/0DPAPI,kh?ng d?ng scan n?y ?? ch?ng nh?n to?nrepository ho?c b? m?t ???c b?o v?. C?c con s? v? gi?i h?n n?y kh?ng thay th? SQL/concurrency/expiry MockMvc proof.

<a id="g3a-fix03-resume-20261228"></a>

## G3A-FIX03 resume28/12/2026 — kết quả có hiệu lực mới nhất

**C-F02-05 reader, T004 và G3A PASS trong phạm vi đã duyệt.** Thay trạng thái runtime BLOCKED/PARTIAL của26/12 bằng kết quả dưới đây; không sửa lịch sử, không nâng full Gate A/B–E hoặc triển khai G3B/G4/G9. [Báo cáo/chốt task](G3A_RAW_INGESTION_AND_TRANSACTION_REPORT.md#g3a-fix03-resume-20261228).

Run: `g3a-fix03-20261228T032402186Z-e9630992`. [Baseline270/hash/status](../../../runtime/target/g3a-fix03-20261228T032402186Z-e9630992/source-baseline.json), [run-state/identity/invocations/RAM](../../../runtime/target/g3a-fix03-20261228T032402186Z-e9630992/run-state.json), [JUnit/source-hash summary](../../../runtime/target/g3a-fix03-20261228T032402186Z-e9630992/junit-summary.json), [fixture correction](../../../runtime/target/g3a-fix03-20261228T032402186Z-e9630992/fixture-correction.json), [source/prefix/link safety](../../../runtime/target/g3a-fix03-20261228T032402186Z-e9630992/final-source-safety.json).

### Expected/actual C-F02-05

| Case | Expected | Actual trên source chốt |
|---|---|---|
| PREPARE normal:−1µs/đúng/sau expiresAt | Original replay200 trước hạn;409 tại/sau, zero delta | PASS; mốc đọc committed_at DB, body/run/manifest giữ nguyên |
| PREPARE malformed:ba biên | Original file-error422 trước hạn;409 tại/sau, không raw/run mới | PASS; UNKNOWN/quarantine và original error giữ nguyên |
| PREPARE empty:ba biên | Original replay200/[]/COMPLETE0 trước hạn;409 tại/sau | PASS; không fake0count hoặc tạo lại generation |
| CHUNK original PARTIAL sau current COMPLETE | −1µs original PARTIAL200;tại/sau409;không sửa current COMPLETE | PASS; receipt timestamp/body/version/counters/audit không đổi |
| Current generation đổi | Tuổi theo chính receipt cũ; không activateoldrun/advanceROOT | PASS; PREPARE/CHUNK cũ expired, receipt mới vẫn hợp lệ |
| Hai expired retries đồng thời, mỗi path | Hai independent SQL connections đều409, không effect/receipt/audit mới | PASS cho PREPARE và CHUNK riêng; không mock SQL concurrency |
| Current authority revoke | Deny trước expiry disclosure;zero delta | PASS; service hidden404 DF_PERMISSION_DENIED, MVC403; không RECEIPT_EXPIRED leak |
| Same key khác payload/wrong key/binding | Giữ FILE_VERSION/IDEMPOTENCY/MANIFEST contract, không che bởi expiry | PASS; sau fixture restore, correct replay vẫn expiry409 |
| Receipt khác/slot mới/MC | Không TTL toànrun/connection/raw hoặc MC;slot chưa nhận theo current state | PASS; MC sau PREPAREexpiry read-only;newCHUNK hợp lệ, expired slot không được tạo effect |
| Reader/policy tạo lại | Cùng persisted timestamp/cùng now→cùng expiry;không cache/renew | PASS; services mới đọc cùng retained DB proof |
| API-009 vàAPI-010,ba biên | Đúng status/code/diagnostic reason/retryable=false/no-store/no cached success | PASS MockMvc+real filter/current grants/MySQL; reason trên wire là error.sourceCode |
| Timestamp/UTC/precision/integrity |14×24h cố định,now>=expiresAt expired;invalid không fallback now |7unitpolicy PASS; SQL kiểm timestamp roundtrip DATETIME(6) ở cả hai paths |

Persisted vector lấy toàn bộ cột11bảng theo scope, gồm receipt row/body/key/hash/committed_at/version,run counters/state,raw metadata,occurrence/result/audit vàROOT;raw bytes được SHA-256 trước/sau. Expired/rejected replay không có persisted business delta. Technical locks/lease không được tính thành business write. Các ca expiry tạo receipt bằng workflow hợp lệ rồi dịch Clock đọc theo timestamp DB; không UPDATE receipt/body/committed_at, không xóa proof để giả expiry, không đổi Windows/Docker/MySQL clock.

Policy production từ26/12 giữ nguyên; dùng Clock inject/UTC và WINDOW14ngày cố định. Không thêm request/config TTL,expiry marker,enum,table,V4/backfill/purge hoặc endpoint/error field mới. MANIFEST_CHECK không replay receipt; slot khác không bị TTL receipt cũ. Current auth/ROOT/run/immutable binding/hash/raw proof trước expiry; lỗi thiếu raw có guard riêng, không dùng missing raw thay cho expired receipt. Clock rollback/physical COMMIT ACK timestamp vẫn ngoài proof.

### Lịch sử lỗi và cách đọc số test

SQL attempt-01:23executed/21PASS/2FAIL/0ERROR/0SKIP,exit1. Hai failure nằm ở assertion fixture, không phải thiếu RAM: diagnostic field thực tế là error.sourceCode (DataflowErrorResponse/S07), và direct service ROOT-revoke trả hidden404 trong JdbcIngestionAuthority.read; filter HTTP trả403 theo contract. Chỉ sửa hai vị trí test, bổ sung assert DF_PERMISSION_DENIED; không đổi DTO/security/policy hoặc hạ assertion zero-delta/sanitization. Failed XML/log và synthetic data giữ để review.

Source chốt chạy lại toàn23methods;16regression FIX02 và7methods mới đều PASS/khôngSKIP. Offline sau stop MySQL chọn đúng16suites *Test,195tests/195PASS/0FAIL/0ERROR/0SKIP; không cộng runtime XML cũ trong backend/target. Ca symlinkRawNeverDeletesTarget nay thực sự chạy PASS0,008s: Files.createSymbolicLink thành công và hai assert UNSAFE_FILE/target preserved đều hoàn tất. Test và source retention giữ nguyên; nhiệm vụ không đổi Windows privilege/ACL hoặc system config, không xác định nguyên nhân môi trường khác26/12. Giữ nguyên1SKIP trong evidence lịch sử, không chỉnh XML cũ hoặc gọi SKIP cũ thành PASS. Bảy policy unit thuộc195,không cộng riêng. Native41/NiFi prerequisite là lịch sử,không tính vào resume.

Command đã lọc: `node --max-old-space-size=64 <owned-run>/run.mjs --resume`;Maven3.9.15/Temurin21.0.11,modulebackend,offline−o/private settings-cache kế thừa,`-DforkCount=0`;runtime selector DataflowG3AMySqlIT,DF_G3A_MYSQL_IT=true,G2B/G2C=false;offline verify/repackage sau runtime stop. Một JVM heap208MiB/metaspace176MiB/codecache40MiB/SerialGC/ActiveProcessorCount2/stack512KiB. JVM caps không phải hard RSS512MiB;RSS peak chưa đo. Source hashes theo từng invocation và XML mới trong JUnit summary; không dùng kết quả source trước patch để chốt.

### Identity, TLS, dữ liệu và giới hạn

Đúng retained container628733c0ffff5ecf217373536f8333483b3c7fe41a898bfcd5715681c1f274b6/projectg3a-fix01-20261226t032602821z-e1c3f02e/network-volume_db internal,MySQL8.4.10,UUIDe516395f-00dd-11f2-b295-d2ebd15afff0,schemautb_dataflow_demo,client127.0.0.1:13318/internal3306. Image cache/index c831a0f11348d402b43d77453e17d770be2eef356615a2823fe0f5a0d6c8b9af vàlinuxamd64ef9038553b7ea407704f16770e407ffd32f5566f125d0d94f63ff736af1d43f8 được kiểm lại. Không pull/build image,không volume/instance mới hoặc Compose chung.

Mọi app/migration/observer/fault JDBC pin UUID/schema/account/internalport. JDBC sslMode=REQUIRED/serverrequire_secure_transport/REQUIRE SSL accounts vànonempty cipher được assert trên connection thực;chưa CA/hostname verification hoặc negotiated cipher name capture. Observer fingerprint dùng mysql client TLS REQUIRED quyền SELECT;admin identity/history dùng Unix socket,không gọi socket là TLS. Root không dùng làm app. Roles/grants hẹp giữ nguyên;fault1142 thật vàrollback giữ trong16regression. Không FRESH/provision/grant/clean/repair/baseline/drop/truncate/delete receipt metadata.

Flyway VALIDATED/validate/no-op0;V1=-1727331698,V2=-1590472856,V3=435704910,history/checksums trước/sau khớp. Observer fingerprint toàn44scope/1.221row FIX01/FIX02 dùng key/id/canonical column hash,so trước/sau cả hai attempts;không SQL vào G2B/G2C hoặc mount đọc volume protected. Dữ liệu và failed attempts mới dùng scope/UUID/raw root owned riêng,giữ sau stop. Missing-raw negative regression chỉ xóa một raw synthetic mới đúngcase,không cleanup raw cũ.

Đây là SQL+filesystem+MockMvc real security/grants integration,không embedded HTTP socket/TLS API,browser,Nifi pipeline,SQL COMMIT ACK-loss hoặc crash proof. Clock test là controlled read time,không thực nghiệm chờ14ngày. T010 purge/tombstone/retention races sâu và G3B/G6/G9 matrices giữ NOT_RUN đúngowner.

Phần số liệu RAM bị mất dấu ở append26/12 được giữ nguyên như lịch sử; dữ liệu UTF-8 mới và artifact28/12 dưới đây có hiệu lực cho lần nghiệm thu này. AGENTS áp dụng hash84fd780330abb669234b508fd96e2e129c5786350cf9eac116bec62f719d344d;thay đổi memory bên ngoài phiên so với26/12 đã được đọc,không sửa AGENTS hoặc AI worktree. Source baseline270 không drift trước resume;source production/config/G1/G2/native/frontend/producer/SRS/P00/P01/P09/P10/P11/S14/RTM/migrations/HTML/ZIP giữ nguyên so với đầu resume. Chỉ1test Java và2report append thay đổi;hai report prefix byte-for-byte giữ nguyên.

**Checkpoint mới:** G3A-FIX03 PASS;C-F02-05 reader PASS;T001/T002/T003/T004 PASS;G3A PASS theo scope. Gate0 PARTIAL/fullGateA/B–E NOT_RUN;G3B/G4/G9 NOT_STARTED;standaloneNiFi prerequisite PASS lịch sử. PRE01 PLANNED trướcG6,82tasks/100edges/164hestimate/100htarget giữ nguyên;actualeffortUNKNOWN. Dừng sau G3A;G3B chỉ là bước đề xuất kế tiếp.


### Số liệu chốt, artifact và cleanup ngày28/12

| Invocation | UTC bắt đầu → kết thúc | Exit | Actual |
|---|---|---:|---|
| attempt-01/runtime | 2026-12-28T03:26:53.920Z → 2026-12-28T03:29:20.913Z | 1 | 23 tests; 21 PASS/2 FAIL/0 ERROR/0 SKIP |
| attempt-02/runtime | 2026-12-28T03:32:11.867Z → 2026-12-28T03:34:40.173Z | 0 | 23 tests; 23 PASS/0 FAIL/0 ERROR/0 SKIP |
| attempt-03/offline | 2026-12-28T03:35:12.734Z → 2026-12-28T03:35:24.382Z | 0 | 195 PASS/0 FAIL/0 ERROR/0 SKIP; verify/repackage |

[XML SQL chốt](../../../runtime/target/g3a-fix03-20261228T032402186Z-e9630992/attempt-02/TEST-vn.utbridora.dataflow.persistence.DataflowG3AMySqlIT.xml), [log SQL](../../../runtime/target/g3a-fix03-20261228T032402186Z-e9630992/attempt-02/process.log), [log offline](../../../runtime/target/g3a-fix03-20261228T032402186Z-e9630992/attempt-03/process.log). SQL chốt và offline cùng7source hashes dưới đây; source hiện tại khớp. Suite23methods gồm16hồi quy và7methods mới,không cộng23methods của retry đầu hoặc wrappers vào tổng.

| Method expiry mới | Seconds | Actual |
|---|---:|---|
| expiredPrepareAndChunkMvcExposeOnlySanitized409 | 6,67 | PASS |
| chunkPartialReceiptUsesPersistedMicrosecondBoundaryAfterComplete | 4,279 | PASS |
| expiredReceiptDoesNotExpireManifestOrOtherChunkSlots | 4,956 | PASS |
| expiredReplayAfterNewGenerationDoesNotReactivateOldRun | 3,695 | PASS |
| expiredReplayStillChecksAuthorityHashAndImmutableBindingFirst | 3,718 | PASS |
| prepareExpiryBoundariesPreserveNormalMalformedAndEmptyReceipts | 4,28 | PASS |
| concurrentExpiredPrepareAndChunkReplaysHaveZeroDelta | 9,986 | PASS |

| UTC trước lượt chốt | Available byte | GiB |
|---|---:|---:|
| 2026-12-28T03:31:25.0866691+00:00 | 6.602.321.920 | 6.149 |
| 2026-12-28T03:31:35.5028714+00:00 | 6.640.836.608 | 6.185 |
| 2026-12-28T03:31:45.8966273+00:00 | 6.629.662.720 | 6.174 |
| 2026-12-28T03:31:46.3359691+00:00 (ngay trước start) | 6.625.927.168 | 6.171 |

Windows physical total 16.849.293.312byte; required=ceil(max(4,89GiB;20%total+1GiBMySQL+512MiBJVM+256MiBoverhead))=5.250.597.520byte. [Screen đầu](../../../runtime/target/g3a-fix03-20261228T032402186Z-e9630992/ram-screen.json) đủ3mẫu cách10giây; sau sửa fixture/chuẩn bị đã screen lại trước từng start và đo ngay trước start như bảng. Không dùng RAM DockerVM thay physical Windows; không hạ ngưỡng hoặc dừng ứng dụng khác.

| Metric quan sát | Lượt SQL chốt | Toàn hai lượt SQL |
|---|---:|---:|
| Minimum sampled Windows Available | 5.724.483.584byte (5.331GiB) | 5.680.136.192byte (5.290GiB) |
| MySQL cgroup memory.peak | 532.013.056byte | 600.580.096byte |
| Cgroup swap maximum | 0 | 0 |
| OOM/oom_kill/restart |0/0/0|0/0/0|
| Sampled CPU host peak | 20.94% | 20.94% |

Reserve20%=3.369.858.662,4byte không bị chạm trong sampled runtime;MySQL cap1GiB/CPU1/buffer128MiB/maxconn20,swaplimit=memorycap. Host memory lấy2giây/mẫu,cgroup/CPU khoảng5giây;đây là sampled synthetic probe,không fullstack benchmark hoặc bằng chứng host không paging. Cgroup swap0 không chứng minh host paging0. Maven/test forkCount0;helper lease JVM32MiB kế thừa chỉ trong offline khi MySQL đã dừng,không server JVM mới. JVM RSS peak chưa đo. Sau stop/offline:Available7.132.348.416byte lúc2026-12-28T03:35:24.8253150+00:00.

MySQL stop hoàn tất2026-12-28T03:35:10.785000874Z,exit0/OOMfalse/restart0,trước offline2026-12-28T03:35:12.734Z. [Cleanup PID/listener](../../../runtime/target/g3a-fix03-20261228T032402186Z-e9630992/process-cleanup.json):0owned helper còn sống,0listener trong tập cổng kiểm8080/13308/13309/13318/13319/18089/18099/18443/18444;không HTTP các cổng này. Binding13318 vẫn thuộc stopped container retained,không coi đã hết reservation. [Network/volume safety](../../../runtime/target/g3a-fix03-20261228T032402186Z-e9630992/final-runtime-safety.json):internal=true,0endpoint,volume giữ lại;network ID khớp container,không cleanup/delete container/volume/schema hoặc fixtures.

Fingerprint observer trước/sau:44scope/1.221row,SHA256 **c47c6f27d7a11d94ee9f171796c60f003a24f7ac32da9935c8b16a9e17e5f4fc**,khớp cả dữ liệu trước failed attempt và sau retry. History3migrations trước/sau nguyên. Tổng retained sau cả attempts là fixture inventory,không test count: source_connection=184; source_identity=94; ingestion_batch=111; source_record=1691; processing_result=383; work_item=0; work_evidence=0; confirmed_weekly_snapshot=0; ingest_receipt=189; audit_log=189; report_sync=0.

Năm AI hiện quan sát **exited**,4DB G2B/G2C vàNiFi cũngexited;giữ cùng ID/image/status/StartedAt/FinishedAt/restart/OOM/port/mount references trước/sau resume. Frontend/backend IDs có thay đổi từ evidence26/12,đã lấy current metadata trước mutation,không gán thay đổi giữa phiên cho tác vụ. 10containers/12protected named-volume metadata khớp. Metadata không chứng minh business contents bên trong protected DB;không SQL/mount đọc chúng hoặc source/Git/env/log/credential AI. Không start/stop/restartAI hoặcHTTP8080. Các runtime khác ngoài tập đối chiếu không có mutation bởi lệnh task,không tuyên bố đã kiểm toànhost.

Sáu credentials synthetic G3A chỉ mở DPAPI CurrentUser trong memory/stdin/environment cho process cần dùng;backup encrypted retained cũ khớp hash,không host plaintext credential file hoặc thay grants. [Credential scan](../../../runtime/target/g3a-fix03-20261228T032402186Z-e9630992/credential-scan.json) exact values vàfragments16ký tự,UTF-8/UTF-16LE,findings0;không in credentials. [Final source safety](../../../runtime/target/g3a-fix03-20261228T032402186Z-e9630992/final-source-safety.json):270baselinefiles,267giữhash,đúng1test Java và2report append thay đổi;khôngmissing/newuntracked ngoàiignoredrun. UTF-8/local links/anchors/tables,diffcheck/cached diffcheck đạt;historical prefix nguyên. Không đổi Git state/config/ownership/safe.directory,Windows privilege/ACL/sandbox,không commit/push/merge/deploy/HTML/ZIP.

| Source chốt | SHA-256 |
|---|---|
| ReceiptReplayPolicy.java | bbbad98102754b94823763943099cd0949c7a59733090647bb3e1fc0858e36c5 |
| IngestionRepository.java | 6c88b5a828b6df82fafb38ed040f0862f0b3e6013ebe9bdb3d246b91ea8ee143 |
| RawPreparationService.java | 41b0dd14e0ff9a0fcc4f67f017c1218586fce042942a96aa812a6300210df18d |
| IngestChunkService.java | a0ac79f7fa06bc2d17e7d55a5b5c449678962dc222e2520ad00f5b2816b2b0c8 |
| ReceiptReplayPolicyTest.java | 9eb736916c97cf92a7d02d2f519bacd7163e9523fc34ed747272efd85b4f97ce |
| IngestionServiceFixture.java | f954cc546175d7b111f54097a1aafcef55eda9f7da0edd75d9ce94185662bb2d |
| DataflowG3AMySqlIT.java | 694b41d14751f47c2121ad5cdac00cf01de2a249378b87454023eba6f75b1cd4 |

Kết luận: C-F02-05 reader được chứng minh thực tế;T004/G3A PASS. Gate0 PARTIAL/fullGateA/B–ENOT_RUN;G3B/G4/G9 chưa thực hiện.
