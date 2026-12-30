# G3A · Raw ingestion, lexical parsing, manifest và transaction

## 1. Kết quả chốt · 26/12/2026

**G3A PARTIAL — source và kiểm thử offline đã hoàn thành trong phạm vi dưới đây; MySQL runtime bị chặn do RAM. Không công nhận DF-G3-T001–004 hoặc full Gate A là runtime PASS.**

Workspace DataFlow, branch feature/utb-dataflow, HEAD e5b2cc25ab62a050882fee15291412c9a5ab6f0f. Tiếp tục sau G2C theo chỉ thị người dùng; không làm lại Discovery/G1/G2. Registry P09 là baseline kế hoạch; trạng thái thực hiện mới nhất nằm trong báo cáo này và [Verification](VERIFICATION.md).

| Task | Implementation | Bằng chứng đạt | Còn thiếu |
|---|---|---|---|
| DF-G3-T001 | SOURCE_IMPLEMENTED | Immutable raw/API009; filesystem/lease và service/MVC contracts | SQL metadata/commit/privileges, HTTP runtime |
| DF-G3-T002 | SOURCE_IMPLEMENTED, UNIT_VERIFIED | CSV/JSON native, 200/201, multiline locator, type/null/missing, strict UTF-8/Unicode | Live producer/NiFi/API integration |
| DF-G3-T003 | SOURCE_IMPLEMENTED, CONTRACT_VERIFIED | MANIFEST_CHECK/CHUNK, whole-body guards, read-only orchestration/header dispatch | SQL read-only/locks thực tế |
| DF-G3-T004 | SOURCE_IMPLEMENTED, UNIT_VERIFIED | Receipt-first replay sau COMPLETE, transaction boundary, rollback request và lease qua commit | MySQL atomicity/concurrency/visibility/unique constraints, lost ACK |

Maven offline verify/Boot repackage **187 tests:186 PASS,0failure/error,1SKIP**. Trong đó **111 ca G3A đều PASS**, 76 ca kế thừa gồm75PASS/1SKIP. Tám phương thức MySQL G3A đã biên dịch, **NOT_RUN**, không nằm trong tổng187. Chi tiết/các lượt FAIL được giữ ở Verification.

G3B/DF-G3-T005–010 và G4 chưa bắt đầu. Full Gate A/B–E NOT_RUN, Gate0 PARTIAL kế thừa. Actual effort UNKNOWN. Không đổi lịch100giờ, scope, estimate, SRS hoặc registry. G2C-PRE01 giữ **PLANNED trước DF-G6-T001**, chưa khảo sát API toàn hệ thống.

## 2. Quyết định và quyền hiện hành

**G3A-DEC-001 — USER_CONFIRMED,26/12/2026:** credential_ref là alias opaque ánh xạ tường minh tới (clientId,credentialId); kiểm client/credential và ROOT/connection hiện hành mỗi request/replay. Mã này cục bộ trong evidence, không sửa/tái đánh số DF-DEC.

[OpaqueGrantBindings](../../../backend/src/main/java/vn/utbridora/dataflow/ingestion/OpaqueGrantBindings.java) và [JdbcIngestionAuthority](../../../backend/src/main/java/vn/utbridora/dataflow/ingestion/JdbcIngestionAuthority.java) kiểm:

- Alias duy nhất, default mapping rỗng, không encode/parse tuple ngầm. Có mapping chưa đủ cấp quyền.
- Client enabled, loại NIFI, đúng operation/allowed connection; credential enabled/chưa hết hạn.
- Child JOURNAL/TASK và ROOT ACTIVE, scope/parent đúng; alias khớp cả client và credential.
- Trong transaction, khóa ROOT rồi đọc lại current binding/child trước receipt/effect. Missing/mismatch/revoke/provider failure fail-closed.
- Gateway operations vẫn fail-closed. Client/alias registry là cấu hình bất biến của instance; thay cấu hình cần rebind/restart có kiểm soát, chưa có hot reload/revocation endpoint.

G2A filter/authentication regression đã chạy lại. Grant tests mới dùng JDBC fixtures, không chứng minh provisioning/current grants trên server thật, OAuth hoặc SSO.

## 3. Raw, parser và API009

Source mới ở [package ingestion](../../../backend/src/main/java/vn/utbridora/dataflow/ingestion/RawPreparationService.java); không sửa source G2A/G2B/G2C. Mặc định không đăng ký ingestion controller. Opt-in cần dataflow.ingestion.enabled=true, DB được cấu hình rõ, raw root tuyệt đối có owner marker và grants phù hợp. Context tests kiểm default không mở SQL và thiếu prerequisite không startup.

POST /internal/v1/raw-files:prepare nhận octet-stream; generation/idempotency cùng UUID, connection lấy từ verified principal. Từ chối query/cookie/content encoding khác identity, duplicate/blank/invalid headers và selector không phù hợp. Body bounded2MiB+một byte guard. Không có public upload/provisioning endpoint hoặc browser session mới.

Publisher dùng ManagedRawFiles G2C: **ROOT/run locks → OS lease chung với cleaner → force file → atomic rename → metadata/receipt commit ACK → release lease**. Không overwrite bytes khi retry. DB rollback hoặc commit chưa rõ vẫn giữ blob để đối chiếu/replay/cleanup có kiểm soát. Không tự chạy cleanup; policy orphan≥7ngày+lease/locks/reference checks giữ nguyên.

FileChannel.force(true)/atomic move đã chạy trên filesystem; **chưa thử power loss/crash**, không cam kết fsync directory entry trên mọi OS hoặc transaction atomic xuyên filesystem và SQL. Protocol yêu cầu publisher/cleaner cùng tuân thủ lease; không chứng minh chống tiến trình cùng OS account cố ý phá protocol.

CSV giữ cell vector kể cả thiếu/thừa cột, quoted comma/newline/doubled quotes và physical start line. JSON giữ native number/object/array/null/missing và pointer. Duplicate keys/trailing tokens/root sai/UTF-8 lỗi/surrogate không ghép cặp là file error. Không âm thầm cắt ở200dòng hoặc ép number thành source string hợp lệ.

Malformed/unsupported file có source transaction ghi raw+QUARANTINED run/PREPARE receipt; response422/countUNKNOWN, không zero/envelope giả. Header-only CSV/empty JSON snapshot hợp lệ là count0/chunks0/COMPLETE, không CHUNK. Same generation+same bytes/config trả run/keys cũ; khác hash/name/format conflict; raw mất không tự khôi phục từ upload replay.

Raw≤2MiB nhưng projected MC>16MiB hoặc normalized CHUNK>2MiB bị DF_INPUT_LIMIT/DF_ENVELOPE_LIMIT, QUARANTINED; giữ raw, không truncate/filter. Count hỗ trợ để UNKNOWN thay vì phát manifest không thể vận chuyển. Đây là transport guard, không kết luận CSV sai cú pháp.

## 4. Manifest, transaction và ranh giới G4

[API010 implementation](../../../backend/src/main/java/vn/utbridora/dataflow/ingestion/IngestChunkService.java) theo [S07](../../02-specification/07_REST_API_CONTRACTS.md) và hiệu chỉnh G0.4C:

| Boundary | Source/contract hiện tại | Giới hạn |
|---|---|---|
| MANIFEST_CHECK | 0–200rows/16MiB, key=runId/khôngseq; mọi row phải khớp retained raw/manifest; không receipt/cacheflag/audit/counter business write | Service/MVC đã kiểm, SQL chưa chạy; filesystem lease lockfile có thể được tạo |
| CHUNK | 1–20rows/2MiB; seq/key/range/ordinal/rawRef/locator/revision và toàn native projection phải khớp; normalized chỉ title trim/status uppercase theo wire contract | Chưa qua NiFi thật |
| F02 replay | Current authorization → immutable binding/hash → prior receipt → current state chỉ xét cho effect mới. Giữ original PARTIAL receipt sau currentCOMPLETE | Unit/orchestration PASS; SQL concurrency/ACK loss chưa chạy |
| TX | Một verified datasource, REQUIRES_NEW/RR/timeout30s; occurrence/result/source-version/counters/receipt/ROOT/audit cùng TX | Coordinator mock kiểm request rollback/lease lifetime, không chứng minh SQL atomicity |
| Current reads | Repository FOR SHARE/FOR UPDATE tránh RR snapshot cũ che raw/receipt/alias/source/result/generation/completion | Hai ca concurrency thật đã chuẩn bị, NOT_RUN |
| Terminal rows | Invalid → INVALID_OCCURRENCE+safe errors; valid → SOURCE_VERSION/result và occurrence VALID/DUPLICATE | Valid result hiện **UNMATCHED**, không work/link/conflict/selection |

CoreRowClassifier chỉ validation tối thiểu để ingestion có terminal rows. Không nghiệm thu27business rules, golden reconciliation, semantic source hashing hoặc canonical work generation G4. Native vẫn giữ trong raw/occurrence; lexical fields chỉ bảy key, không evidenceMetadata trong fields/originalFields kể cả null.

Không ghi UTBridora DB, native ledger/report, submit/revision/review hoặc AI. Không tuyên bố exactly-once. Idempotency vẫn cần transaction/unique constraint/runtime retry proof trên MySQL.

## 5. SQL đã chuẩn bị, chưa chạy

[DataflowG3AMySqlIT](../../../backend/src/test/java/vn/utbridora/dataflow/persistence/DataflowG3AMySqlIT.java) có tám ca:21rows/hai chunks+reverse order/old receipt; malformed/empty; generation conflict/missing raw; invalid row; alias/client/credential/ROOT/child revoke; audit fault rollback; concurrent PREPARE; concurrent CHUNK với reader RR snapshot có trước writer commit. Test services+SQL khi opt-in, không thay live HTTP/TLS hoặc NiFi E2E.

V1–V3 giữ nguyên. Future runner phải xác minh **instance G3A riêng**, UUID/schema/account/TLS/port/owner/image/internal network/limits trước opt-in. Ưu tiên loopback13318 sau kiểm port. Không dùng retained volume G2B/G2C hoặc old G2B runner yêu cầu zero rows. FRESH chỉ cho schema mới; VALIDATED chỉ validate/no-op trên instance G3A đã xác minh. Không reset/clean/repair/drop/truncate để ép retry.

Grants hẹp dự kiến kiểm trên instance mới, **chưa áp dụng**:

| Bảng | UPDATE columns dự kiến |
|---|---|
| source_connection | state/version/updated_at kế thừa; candidate_version/coverage_version cho ROOT CAS |
| ingestion_batch | terminal_count/accepted_count/duplicate_count/invalid_count/state/version/updated_at |
| source_record | source_version_id/occurrence_state/version/updated_at |

Key/raw/receipt/result bất biến; app không DDL/DELETE/GRANT OPTION. Locking reads với grants hẹp, SQL syntax/parameters/types và transaction semantics cần runtime proof. Không thay grants của retained DB trong phiên này.

## 6. RAM, safety và tiếp tục

[Ba mẫu RAM](../../../runtime/target/g3a-20261226/resource-screen.json), cách nhau10giây:

| UTC26/12/2026 | Available bytes |
|---|---:|
| 02:57:46.512Z | 1.918.644.224 |
| 02:57:56.518Z | 1.778.782.208 |
| 02:58:06.525Z | 1.894.490.112 |

MySQL budget giữ **5.248.906.854,4byte** =host reserve20%+MySQL1GiB+JVM512MiB+overhead256MiB. Cả ba không đạt: **MYSQL_RUNTIME_BLOCKED_INSUFFICIENT_RAM**. Không giảm guard hoặc can thiệp AI.

Offline dùng một JVM bounded và threshold riêng1,5GiB available. Một screen1.533.100.032byte dừng trước Maven; sau hồi phục mới verify PASS. Không dùng offline làm resource gate/full-stack benchmark. Sandbox Windows từng lỗi logon1326; công cụ chạy dự phòng qua approval được chấp nhận, không đổi tài khoản/config Windows.

[Safety](../../../runtime/target/g3a-20261226/final-source-safety.json):236file kế thừa không drift; **32file mới=19mainJava+11testJava(gồm fixture/IT)+2MD**; không ngoài whitelist G3A. Hai tracked frontend modifications và P09/PRE01 giữ nguyên. Không Git mutation, Docker/DB/NiFi commands, external business API, deploy, AI source/worktree/env/DB access hoặc HTTP8080. **AI current state NOT_INSPECTED**, không suy stopped từ evidence cũ.

Đọc hai tài liệu G3A và baseline/JUnit để tiếp tục phần proof còn thiếu. Preflight tài nguyên/ownership mới rồi chạy MySQL trên instance G3A cách ly; giữ failed attempts/synthetic data. Bổ sung commit ACK-loss/crash/HTTP proof ở gate phù hợp; tám prepared methods không bao phủ toàn roots. Chỉ nghiệm thu T004 khi prerequisite thực tế đạt. **Chưa chuyển G3B/G4; full DF-TC roots và Gate A/B–E không được nâng PASS từ unit/MVC subcases.**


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

Chi tiết tám method và từng invocation tại [Verification FIX01](VERIFICATION.md#g3a-fix01--26122026--kết-quả-mới-nhất).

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

### Kết quả chốt G3A-FIX02 · 26/12/2026 (+07:00)

**T001 PASS; T002 PASS; T003 PASS; T004 PARTIAL. G3A tổng thể PARTIAL, còn đúng C-F02-05 về receipt hết hạn cần thống nhất biểu diễn/chính sách.** Kết luận này thay bảng đánh giá tổng quát FIX01 đối với từng task; không thay lịch sử chạy. RAM không còn là blocker của đợt kiểm chứng này. Toàn bộ phần độc lập đã thực hiện; không giữ T001–T003 PARTIAL vì Gate A hoặc một variant của T004.

Run mới: `g3a-fix02-20261226T040546285Z-8779c105`. Bằng chứng theo invocation, source SHA-256, XML, actual/asserted DB delta và giới hạn tầng kiểm chứng ở [VERIFICATION — FIX02](VERIFICATION.md#g3a-fix02-result). P09 vẫn là registry chuẩn; trạng thái NOT_STARTED trong bản kế hoạch lịch sử không phải kết quả runtime hiện hành. Không sửa registry/SRS/RTM để nâng trạng thái.

#### Acceptance đã đối chiếu sau kiểm

Quy tắc ưu tiên: correction G0.4C/P11 cụ thể cho F02, rồi hợp đồng S07/S08 và AC của P09/P10; mapping test root đa phase không tự tạo prerequisite cho mọi contributor. P04 yêu cầu service/controller contract/repository SQL; không có AC G3A riêng buộc mở socket HTTP. P10:54/65/76 cũng ghi kiểm chứng theo từng task. Không lấy MockMvc làm chứng cứ TCP/TLS.

| Task | Tiêu chí cụ thể | Nguồn file + dòng/symbol | Mức kiểm chứng phải có | Evidence hiện có | Khoảng trống thực | Task/phase chịu trách nhiệm | Hành động FIX02 | Trạng thái sau kiểm |
|---|---|---|---|---|---|---|---|---|
| DF-G3-T001 | Raw durable trước parse; generation bất biến; khác bytes409; malformed UNKNOWN/EMPTY0 | P09:124; S07 API-009; RawPreparationService.prepare | Filesystem, service contract và SQL transaction | Unit/store/service và FIX01 SQL; hash trước FIX02 khớp | Lease trước/sau actual commit chưa assert | T001 | Thêm publisherLeaseRemainsHeldAcrossActualSqlCommit; chạy lại regression PREPARE/hash/UNKNOWN/EMPTY | PASS |
| DF-G3-T001 | Lease bao phủ publish→SQL commit, metadata không xuất hiện trước raw | P04 raw plan; S08 raw lifecycle; ManagedRawFiles.tryLease | Actual JDBC transaction + filesystem lock | G2C lease và FIX01 rollback | Thiếu actual synchronization proof | T001 | Raw đã có đúng bytes khi INSERT batch; lease bận trong beforeCommit/afterCommit/afterCompletion; đủ 3 callbacks, COMMITTED; sau return lấy lease được | PASS; không chứng minh power loss/fsync |
| DF-G3-T001/T003 | Request/status/error sanitization + DB delta với auth hiện hành | P04:48/70; P09:124/126; S07 API-009/010 | Controller contract, security filter/current grants và SQL thật | MVC30/security40 tách SQL | Thiếu cùng chain thực | T001/T003; replay thuộc T004 | MockMvc web context với production FilterChainProxy/BCrypt/token synthetic, current SQL grants/controller/service; 401/201/200/409/200/200/403 đúng, negative/replay không effect | PASS ở tầng MockMvc+MySQL; HTTP socket NOT_RUN |
| DF-G3-T002 | CSV BOM/Unicode/quoted newline, giữ original cells và physical start line | P09:125; S14:115/210 DF-TC-043; NativeLexicalParser.csv | Native parser và SQL roundtrip | Parser18; CSV SQL đơn giản | Chưa roundtrip tiếng Việt/CRLF/locator | T002 | CSV 2 rows, physical lines2/4; dấu phẩy/CRLF/emoji nguyên trong native/cells; raw bytes/hash/size giữ; accepted2 | PASS |
| DF-G3-T002 | JSON number/object/array/boolean/null/missing; pointer/ordinal không ép kiểu | S07 native-preserving projection; S14 R03/DF-TC-043; S08 source_record | Native parser và SQL roundtrip | Unit có native cases | Thiếu TASK JSON trong SQL | T002 | TASK child riêng, UTF-8 BOM, 4 native records giữ đúng cây JSON/pointers /records/0…3; lexical sai kiểu null; accepted1/invalid3/COMPLETE | PASS |
| DF-G3-T002 | 200/201/oversize/malformed không truncate | P09:125; S07 API-009 | Unit/contract + durable file/occurrence evidence | Parser boundary và FIX01 malformed/empty | Thiếu durable boundary200/201 | T002 | 200→200 occurrences/10chunks;201→422/countUNKNOWN/0occurrences, raw nguyên;2MiB+1→413/no DB delta | PASS |
| DF-G3-T003 | MANIFEST_CHECK read-only/revalidate toàn body sau lần đúng | P09:126; S07:877–891/1959 | Service + scoped DB delta | Validator16 và FIX01 MC | Thiếu negative whole-envelope SQL | T003 | 12 negatives shape/type/ordinal/run/connection/locator/projection/normalized/missing/order/duplicate/extra;400 hoặc409 đúng; DB counts/ROOT vector không đổi; valid cuối vẫn200 | PASS |
| DF-G3-T003 | MC0…200/CHUNK1…20, closed shape/header/mode/limit | P09:126; S07 API-010; S14 C03/C05/C06/C07/C10/C12 | Controller/validator contract; không ép malformed headers vào SQL | MVC30/validator16/parser18 và EMPTY0 SQL | Không thiếu proof SQL cho request bị chặn trước persistence | T003 | Chạy lại suites trên source chốt, representative authenticated MVC+SQL và 200/201 boundary; không nới guards | PASS |
| DF-G3-T004 | Seq0 commit20, seq1 real SQL fault rollback, retry1 và replay receipts gốc | S14:524/568 DF-TC-031/V01; P09:127 | Real MySQL + scoped rows/counters/audit delta | FIX01 chỉ single-chunk audit fault | Thiếu committed prefix | T004 | Fault account thật/MySQL1142; seq0 rows/receipt giữ, seq1 receipt0/terminal20, raw còn; retry→21/COMPLETE, audit3; replay cả hai no delta | PASS cho variant này |
| DF-G3-T004 | Receipt-first/current authorization/hash/binding/concurrency/generation | P11:36–44/80 C-F02; P01:34–47; S07:2844–2856 | SQL và controller status theo boundary | FIX01 replay/revoke/RR concurrency | Thiếu changedbody đúng code/missing-receipt reason/two retries/old generation | T004 | Hai production fixes và tests như dưới; original PARTIAL receipt giữ sau COMPLETE; reader/writer và hai replay dùng independent connections | PASS cho C-F02-01…04/06…09 |
| DF-G3-T004 | Expired receipt proof phải409, không new effect | P11:40/80 C-F02-05; S08:227/229; V3 ck_receipt_kind:33–42; P01:115 | Defined expired state + fail-closed reader + SQL test | Missing raw đã409; CHUNK receipt body hiện giữ nguyên | Chưa có TTL/expired marker được duyệt; CHECK không cho CHUNK body NULL | T004 reader; T010 cleanup/races riêng | Ghi đối chiếu nguồn, hỏi phương án TTL logic hoặc giữ PARTIAL; chưa có phê duyệt nên không thêm TTL, không phá CHECK hoặc sửa migration | PARTIAL — NEEDS_CONTRACT_RECONCILIATION |

T001–T003 đã đủ AC và dependency thực tế trong phạm vi backend G3A. T004 không PASS vì C-F02-05 được P11 gán trực tiếp cho T004; không chuyển ca này sang G9 để né. Các negative/header cases từ suite unit/contract có ý nghĩa ở boundary tương ứng, không tuyên bố mọi request malformed đã chạm SQL.

#### F02 — chốt từng variant

| Variant | Actual evidence trên source chốt | Kết luận |
|---|---|---|
| C-F02-01 | 21 rows/2chunks, bỏ qua receipt trả về sau service commit rồi replay; receipt cũ, counter/audit không tăng | PASS core backend; không phải fault HTTP/SQL COMMIT ACK |
| C-F02-02 | Changed payload cùng committed slot trả409 DF_IDEMPOTENCY_CONFLICT; DB vector không đổi | PASS |
| C-F02-03 | Hai concurrent retries qua hai kết nối MySQL độc lập cùng trả original receipt, không effect/audit mới | PASS |
| C-F02-04 | Current client/credential/alias/ROOT/child revoke chặn trước receipt; MVC ROOT revoke403; restoration fixture chỉ để kiểm lại receipt nguyên | PASS |
| C-F02-05 | Chưa có state/TTL xác định receipt hết hạn; không dùng missing raw thay cho expired receipt | PARTIAL; cần quyết định và SQL controlled-state proof |
| C-F02-06 | Fixture COMPLETE không có CHUNK receipt→409 DF_MANIFEST_CONFLICT/reason MISSING_RECEIPT; không tạo effect | PASS; fixture phòng vệ không phải workflow completion hợp lệ |
| C-F02-07 | PARTIAL seq0→seq1 legitimate, real SQL fault rollback/retry rồi COMPLETE | PASS |
| C-F02-08 | Generation mới đã active/COMPLETE; replay generation cũ trả receipt cũ, không advance ROOT hoặc activate run cũ | PASS |
| C-F02-09 | Wrong key/immutable binding409; negative envelope không bypass hoặc effect | PASS |

Điểm mơ hồ duy nhất còn ảnh hưởng task: S08 nói retention tối thiểu ≥14 ngày, không quy định expiry chính xác; nullable response_json tổng quát không đồng nghĩa CHUNK được NULL, vì V3 hiện ràng buộc CHUNK phải đủ JSON object. P01:115 cho cleanup loại response payload nhưng giữ key/hash/tombstone; schema hiện chưa biểu diễn trạng thái đó. Không tự chọn “đủ14 ngày là expired”, không disable CHECK, không xóa/sửa receipt để test qua. Một phương án đã đưa ra chờ người dùng là logical expiry bằng committed_at + configurable retention ≥14 ngày, default14, vẫn giữ row/body/key/hash; đây chưa phải quyết định được duyệt và chưa triển khai. Vì còn variant trực tiếp của T004, G3A tổng thể vẫn PARTIAL.

#### Lỗi đã tìm và sửa trong package ingestion

| Lỗi | Red evidence | Hiệu chỉnh nhỏ | Green evidence |
|---|---|---|---|
| Same key đổi payload bị projection comparison trả DF_MANIFEST_CONFLICT sớm | SQL attempt-01:16executed/15PASS/1FAIL; unit-red có assertion code fail | ManifestValidator tách strict structure, immutable binding và full projection; IngestChunkService kiểm binding rồi receipt hash trước so sánh projection | Unit-green26/26; SQL attempt-02 16/16; offline188/187/1 |
| COMPLETE thiếu receipt không có reason MISSING_RECEIPT | Unit-red assertion reason fail | Nhánh COMPLETE/new effect trả đúng code409/reason; không cho create effect | Các lượt green trên cùng source SHA |

Authorization/current grant/ROOT/run/raw proof vẫn đi trước receipt; schema và immutable binding sai vẫn bị từ chối; full native/normalized projection vẫn được kiểm trước success hoặc new effect. Không đổi receipt để phản ánh batch state hiện tại. Bổ sung một unit bảo vệ thứ tự hash và tăng assertion của unit COMPLETE sẵn có. Không sửa repository schema, G1/G2 authorization policy hoặc migrations.

#### Các phần giữ đúng owner, chưa chạy

| Phần kiểm chứng | Nguồn và owner | Trạng thái/điều kiện |
|---|---|---|
| NiFi discovery, native envelope/split, ACK byte4096/4097, retry routing/HTTP delivery loss | P09:128–131; DF-G3-T005–008; P11 C-F01/C-F04 | NOT_RUN; G3B cần pipeline thực/metadata/provenance; standalone prerequisite cũ không thay full Gate A |
| NiFi restart/DF restart/back pressure/full1000records/60HTTP | S14 DF-TC-032/033; P09:132 DF-G3-T009; P11:100 DF-TC-087→G9-T002 | NOT_RUN; cần runtime riêng theo AC, không phải kết quả service replay |
| Cleanup retention và concurrent replay/active-generation race sâu | P09:133 DF-G3-T010; P01:115 | NOT_RUN; cần thống nhất availability/expiry và locks; reader C-F02-05 vẫn là khoảng trống T004, không chuyển owner |
| Native report command lost ACK/expiry/ledger reconcile | P09:148 DF-G6-T004; P11:89/95 DF-TC-076/082; S13 | NOT_RUN; thuộc writer/ledger native, không kết luận từ ingestion receipt |
| Full mandatory-root closure, concurrency/restart/security regression toàn hệ thống | P09:159–161 DF-G9-T003–005; P11 multi-contributor table | NOT_RUN; không nâng toàn DF-TC/root/Gate từ contributor G3A |
| Mất ACK của SQL COMMIT trong ingestion | Đối chiếu P09:127/P11 C-F02-01 chỉ rõ lost delivery response; S14:524/568 cần real SQL rollback đã làm | NOT_RUN; chưa có AC G3A riêng buộc inject COMMIT ACK-loss. Không đổi tên service-receipt loss thành COMMIT-loss; nếu SRS được làm rõ yêu cầu này thì cần probe có guard riêng, không mặc định “đã chuyển G9” |

#### Source safety, runtime và điểm dừng

Runtime SQL chỉ dùng instance G3A-FIX01 retained đã pin ID/UUID/schema/image/network/role, VALIDATED/no-op, không FRESH/provision/grant. Tám regression cũ và tám methods mới đều PASS; offline chạy sau MySQL stop:188tests/187PASS/0FAIL/0ERROR/1SKIP, tăng một unit so với FIX01. Không cộng retry hoặc SQL vào offline. Các số RAM/TLS/CPU và invocation cụ thể trong VERIFICATION.

Baseline268files:262 giữ hash, chỉ hai production classes ingestion, hai test Java và hai báo cáo G3A thay đổi. Bản lịch sử cả hai báo cáo trước FIX02 giữ byte-for-byte; không file mất hoặc untracked mới ngoài ignored run. Bảo toàn hai tracked frontend modifications kế thừa. Giữ P09/PRE01, SRS/RTM/P10/P11, root POM, V1–V3/native migrations, G1/G2, frontend/producer/Compose chung/isolation-plan/HTML/ZIP. Không có application/source writes ngoài G3A được duyệt.

MySQL exited0/OOMfalse/restart0; attach/JVM wrapper/relay/watcher đã kết thúc; network internal giữ, volume/schema/dữ liệu và failed attempts giữ để review. PID/creation-time và listener metadata đã đối chiếu, không gọi HTTP8080. Fingerprint183rows thuộc12scopes FIX01 trước/sau không đổi. Metadata10protected containers (5AI,4G2B/G2C,1NiFi) và12named-volume references khớp trước/sau; đây không phải chứng nhận nội dung nghiệp vụ protected DB. Không source/Git/env/log/credential/SQL AI hoặc SQL G2B/G2C.

Git chỉ đọc, branch/HEAD/status tracked/cached giữ nguyên; không commit/push/merge/deploy, không Docker/WSL restart/prune/down, không xóa container/volume, không đổi ownership/ACL/Windows/sandbox. Sáu credentials synthetic của riêng run chỉ DPAPI CurrentUser/in-memory/environment/stdin, không host plaintext credential file. Credential scan, UTF-8, local links/anchors và diff checks có artifact chốt; phạm vi không phải chứng nhận toàn repository.

**Checkpoint:** `G3A_FIX02=COMPLETED_WITH_RECORDED_CONTRACT_BLOCKER`; `DF-G3-T001=PASS`; `DF-G3-T002=PASS`; `DF-G3-T003=PASS`; `DF-G3-T004=PARTIAL_C-F02-05`; `G3A=PARTIAL`. `Gate0=PARTIAL`; standalone NiFi prerequisite PASS kế thừa; full Gate A/B–E NOT_RUN. G3B/G4/G9 không bắt đầu. G3A-DEC-001 giữ nguyên; PRE01 PLANNED trướcG6;82tasks/100dependency edges/164hbaseline/100htarget giữ nguyên;actual effort UNKNOWN. Chưa đủ prerequisite để tự làm task G3B kế tiếp, dừng theo phạm vi FIX02.

<a id="g3a-fix03-result"></a>

## G3A-FIX03 · 26/12/2026 · Receipt hết hạn logic cố định14ngày

**SOURCE/OFFLINE_VERIFIED; MYSQL_AND_EXPIRY_MOCKMVC_NOT_RUN — BLOCKED_INSUFFICIENT_RAM. T004 và G3A vẫn PARTIAL.** Quyết định nghiệp vụ đã được duyệt và triển khai; điểm chặn không còn là lựa chọn TTL chưa rõ như FIX02, mà là thiếu SQL/MockMvc+SQL proof trên source mới. Không nâng trạng thái chỉ từ unit hoặc16SQLmethods của phiên trước.

### Quyết định và hiện thực

**G3A-FIX03-DEC-001 USER_CONFIRMED**, nguồn yêu cầu người dùng “G3A-FIX03 — Receipt hết hạn logic14ngày”, ngày26/12/2026. Nguồn bền vững: [P00 — quyết định](../../03-implementation-plan/00_APPROVED_IMPLEMENTATION_BASELINE.md#g3a-fix03-receipt-policy), được làm rõ hẹp tại P01/F02, S07/API-009/010, S08/DF-DB-009 và [P11/C-F02-05](../../03-implementation-plan/11_TEST_EXECUTION_AND_ACCEPTANCE_PLAN.md#g3a-fix03-expiry-tests). Không hỏi lại chính sách đã duyệt, không dùng configurable TTL từng được đề xuất ở FIX02.

`expiresAt = committed_at + Duration.ofDays(14)`, cố định14×24h theo UTC cho từng PREPARE và CHUNK. `now < expiresAt` còn hạn, `now >= expiresAt` hết hạn. committed_at được DB persist cùng receipt transaction hiện hành, không đổi cách tạo timestamp và không coi là physical COMMIT ACK time. Projection đọc DATETIME(6) thành LocalDateTime không qua timezone mặc định JVM rồi gắn UTC; Clock đọc truncate microsecond. Dữ liệu null/hỏng/out-of-range/không đúng precision fail-closed theo DF_MANIFEST_CONFLICT, không dùng now thay mốc.

ReceiptReplayPolicy dùng chung hai paths, cửa sổ private constant; Clock đã inject vào service được truyền vào policy. Production vẫn dùng Clock.systemUTC tại DataflowServiceSecurity, không sửa G2/config, không nhận TTL/clock qua request hoặc runtime setting. Policy dựa trên đồng hồ; không có marker expiry bất khả đảo hoặc chứng minh chống host clock rollback. Đổi cửa sổ sau này cần quyết định/versioning riêng.

| Thành phần | Thay đổi trực tiếp và ranh giới |
|---|---|
| ReceiptReplayPolicy.java | Helper mới: parse timestamp SQL không phụ thuộc timezone JVM, kiểm integrity và14ngày ở microsecond; hết hạn409 DF_MISSING_CONTENT/reason RECEIPT_EXPIRED |
| IngestionRepository.receiptCommittedAt | SELECT scoped theo connection/run/seq/kind, bind parameters, FOR SHARE sau ROOT/run locks đã có; không INSERT/UPDATE/DELETE hoặc lock receipt sớm |
| RawPreparationService.prepare | Chỉ nhánh generation đã có: current auth/metadata/hash/raw proof trước policy, policy trước trả200/422; normal/file-error/empty cùng cửa sổ; không catch expiry thành success file-error |
| IngestChunkService.ingest | Sau current auth/immutable binding/hash/full proof và tìm receipt thật, kiểm tuổi trước trả original body; receipt expired không bị đổi thành absence/new effect |
| Mode/new slot | MANIFEST_CHECK không gọi policy receipt; slot chưa có receipt vẫn theo run/manifest/current guards. TTL của PREPARE/receipt khác không expire toàn run |
| HTTP error convention | ExceptionHandler hiện có tạo409/no-store/DF_MISSING_CONTENT/RECEIPT_EXPIRED/retryable=false, không cached payload. Đây là source review; expiry MockMvc+SQL chưa thực thi |

Giữ body/key/hash/committed_at/version/counters/audit/ROOT/raw/run/generation; expired read không gia hạn, không access timestamp hoặc audit mới. V1–V3/CHECK/schema không thay; không V4/backfill/purge/tombstone/expiry marker/enum run mới. T010 cleanup và retention races sâu tiếp tục NOT_RUN.

### Expected/actual và các bằng chứng còn thiếu

Unit policy7methods đã PASS, bao gồm−1µs/đúng biên/sau biên, timezone UTC độc lập display zone, precision, reader tạo lại và dữ liệu timestamp hỏng. Raw11/chunk10 unit hồi quy cùng invocation PASS. Các SQL methods đã compile; **không có method SQL hoặc expiry MockMvc+SQL nào thực thi ở FIX03**. Bảng này phân biệt source/unit với proof bắt buộc để tránh chuyển pending thành PASS.

| Case | Expected | Actual source/unit | MySQL/MockMvc+SQL FIX03 cần có |
|---|---|---|---|
| PREPARE normal, ba biên | −1µs original200/body; tại/sau409/code/reason/false; zero delta | Common policy boundary PASS, successful replay unit hiện có PASS; path SOURCE_VERIFIED | NOT_RUN; prepareExpiryBoundariesPreserveNormalMalformedAndEmptyReceipts |
| PREPARE malformed, ba biên | −1µs original422/error; tại/sau expiry409, không run/raw mới | File-error replay unit PASS; policy chung PASS | NOT_RUN; cùng method nhưng assertions riêng cho malformed |
| PREPARE empty, ba biên | −1µs original200/[]/COMPLETE0; tại/sau expiry409 | Policy chung PASS, empty behavior unit hiện có PASS; expiry path SOURCE_VERIFIED | NOT_RUN; cùng method nhưng assertions riêng cho empty |
| CHUNK PARTIAL sau current COMPLETE, ba biên | Trước hạn original PARTIAL200; tại/sau expiry409, không sửa COMPLETE/receipt | Original receipt unit hồi quy và policy boundary PASS riêng | NOT_RUN; chunkPartialReceiptUsesPersistedMicrosecondBoundaryAfterComplete |
| Current generation đã đổi | Receipt cũ dùng mốc riêng, không activateoldrun/advanceROOT | Source giữ ordering/current guards | NOT_RUN; expiredReplayAfterNewGenerationDoesNotReactivateOldRun |
| Hai expired replay đồng thời, cả hai paths | Hai independent JDBC connections đều409, toàn persisted vector nguyên | Không dùng mock concurrency để thay SQL proof | NOT_RUN; concurrentExpiredPrepareAndChunkReplaysHaveZeroDelta |
| Current authority revoked | Auth deny trước receipt/expiry disclosure; không DB delta | Security40/unit và source ordering giữ nguyên; chưa expiry+SQL proof | NOT_RUN; service method và cả hai MVC paths đã viết |
| Same-key khác payload/wrong key/binding | Giữ FILE_VERSION/IDEMPOTENCY/MANIFEST code hiện hành; không để expiry che lỗi | Các unit cũ PASS; source hash/binding trước expiry | NOT_RUN; expiredReplayStillChecksAuthorityHashAndImmutableBindingFirst +16SQLregression |
| Receipt khác/slot mới/MC | Không TTL toàn run; MC readonly không expiry; slot mới hợp lệ vẫn nhận | Policy chỉ gọi ở found-receipt branch; SOURCE_VERIFIED | NOT_RUN; expiredReceiptDoesNotExpireManifestOrOtherChunkSlots |
| Reader/bean tạo lại | Cùng committed_at/cùng now→cùng kết quả; không cache/renew | Policy recreation unit PASS | NOT_RUN; PREPARE/CHUNK methods tạo lại services và dùng timestamp DB |
| Exact API error, cả009 và010 | 409 DF_MISSING_CONTENT/RECEIPT_EXPIRED/retryable=false/no cached body; revoked403 không expiry leak | Handler convention SOURCE_VERIFIED; không gọi source là HTTP proof | NOT_RUN; expiredPrepareAndChunkMvcExposeOnlySanitized409 |
| Timestamp thiếu/hỏng/out-of-range | Integrity fail-closed, không fallback now | Unit PASS, gồm strict parse/ngày sai/precision và unusable Clock | Không sửa receipt để tạo fixture trái schema; SQL roundtrip timestamp hợp lệ vẫn cần methods trên |

Proof fixture dự kiến chụp toàn bộ cột11bảng trong scope, receipt body/key/hash/committed_at/version, ROOT/run metadata/counters và raw bytes/hash trước/sau; clocks lấy mốc từ committed_at DB đã roundtrip, không UPDATE receipt/body/timestamp hoặc đổi đồng hồ host/MySQL. Các assertion mới đã compile nhưng **persisted zero-delta chưa được nghiệm thu thực nghiệm** vì SQL chưa chạy. Cũng chưa thực hiện lost SQL COMMIT ACK/crash, NiFi hoặc HTTP socket/TLS của API.

### Kết quả task và điểm dừng

| Task | Trạng thái | Phạm vi kết luận |
|---|---|---|
| DF-G3-T001 | PASS kế thừa FIX02 | AC raw nền tảng đã đủ; source mới qua unit/offline,16methods SQL regression FIX03 chưa chạy |
| DF-G3-T002 | PASS kế thừa FIX02 | Native parser/locator AC giữ nguyên, hồi quy offline PASS; không khảo sát/chạy lại vì tăng số lượng |
| DF-G3-T003 | PASS kế thừa FIX02 | Manifest AC giữ nguyên, unit/controller contracts offline PASS; full gate/NiFi không được suy PASS |
| DF-G3-T004 | PARTIAL | C-F02-05 đã rõ contract và có source/unit; còn SQL7methods mới+16regression, expiry MockMvc real grants/SQL và persisted vectors |
| G3A tổng thể | PARTIAL — MYSQL_RUNTIME_BLOCKED_INSUFFICIENT_RAM | Không dùng source/unit/offline để đóng mandatory runtime; không chuyển C-F02-05 sangG9 |

Chi tiết invocation, XML mới, RAM và QA tại [VERIFICATION/FIX03](VERIFICATION.md#g3a-fix03-result). Đã tạo195offline tests actual194PASS/0FAIL/0ERROR/1SKIP; tăng7policy unit so với188FIX02, không tính SQL XML cũ hoặc retry. Các failed invocation của fixture/unit được giữ và chẩn đoán, không gọi là PASS.

Chỉ sửa7file source/test G3A và7tài liệu được duyệt (P00/P01/P11/S07/S08 + append hai báo cáo). Trong đó ReceiptReplayPolicy và test là2file mới. Hai report giữ toàn bộ prefix trướcFIX03 byte-for-byte. Không P09/P10/S14/RTM/rootPOM/G1/G2/native/frontend/producer/Compose/isolation-plan/HTML/ZIP, không đổi82tasks/100edges/164h/100h/PRE01 hoặc DF-DEC cũ. Actual effort UNKNOWN.

MySQL không start và không kết nối SQL/migrate/grant; không tạo credentials/DPAPI backup mới hoặc raw fixtures SQL. Không root làm app, không dùng retained volume để init. TLS/UUID/schema/account/no-op/checksums runtime và fingerprint nội dung FIX01+FIX02 **NOT_RUN trong FIX03**, không lấy metadata/hash migration source làm proof SQL. Instance tham chiếu retained vẫn được giữ để resume, không FRESH/reset/clean/repair/delete.

Metadata chọn lọc hiện hành ghi5AI running,4DB G2B/G2C vàNiFi exited. Trạng thái này thay thông tin5AI exited của FIX02; không dùng lịch sử stopped để start/stop AI, không gán thay đổi giữa phiên cho nhiệm vụ. Các mẫu metadata trong FIX03 được so giá trị sau chuẩn hóa thứ tự key/array, không dùng raw JSON order để kết luận drift. Metadata không chứng minh nội dung nghiệp vụ DB. Không Env/log/source/Git/credential/SQL AI hoặc SQL/mount đọc G2B/G2C, không HTTP8080. Không start/stop runtime bảo vệ.

**Checkpoint:** G3A-FIX03 SOURCE/OFFLINE_VERIFIED_WITH_LIMITATIONS; C-F02-05 MYSQL/MOCKMVC_SQL NOT_RUN vì RAM; T001–T003 PASS kế thừa, T004/G3A PARTIAL; Gate0 PARTIAL, full GateA/B–E NOT_RUN, standaloneNiFi prerequisite PASS lịch sử; G3B/G4/G9 NOT_STARTED. Khi RAM đủ mới xác minh runtime identity/ownership/TLS và chạy VALIDATED23methods trên namespace mới, rồi offline regression; không triển khai G3B trước prerequisite. Quyết định14ngày không cần hỏi lại. Dừng trong phạm vi G3A.


RAM/cleanup/source hashes v? gi?i h?n ch?t: [VERIFICATION FIX03](VERIFICATION.md#g3a-fix03-result).

<a id="g3a-fix03-resume-20261228"></a>

## G3A-FIX03 tiếp tục ngày 28/12/2026 — chốt kiểm chứng runtime

**DF-G3-T001–T004 PASS; G3A PASS trong phạm vi foundation/raw ingestion/transaction/receipt reader đã duyệt.** Kết quả này thay checkpoint PARTIAL/BLOCKED_INSUFFICIENT_RAM ngày26/12 đối với phần còn thiếu C-F02-05. Full Gate A/B–E vẫn NOT_RUN; Gate0 PARTIAL; G3B/G4/G9 chưa bắt đầu. Không suy từ G3A PASS rằng toàn phase G3/NiFi hoặc toàn hệ thống đã nghiệm thu.

Nguồn: [VERIFICATION — resume28/12](VERIFICATION.md#g3a-fix03-resume-20261228), gồm XML riêng theo invocation, source hashes, expected/actual, RAM, fingerprint và cleanup. Mọi lịch sử FIX01/FIX02/FIX03 phía trên được giữ nguyên byte-for-byte trước phần append này.

### Phần đã hoàn tất

| Task | Trạng thái cuối | Bằng chứng phù hợp AC |
|---|---|---|
| DF-G3-T001 | PASS | AC raw/lease/durability nền tảng đã đạt FIX02; hồi quy SQL16 và offline trên source chốt đạt, PREPARE expiry không tạo lại raw/run/generation |
| DF-G3-T002 | PASS | Native CSV/JSON/BOM/Unicode/locator/200–201 boundary giữ nguyên, hồi quy SQL và parser offline đạt |
| DF-G3-T003 | PASS | Manifest/envelope guards và MC read-only đạt; expiry của receipt khác không biến thành TTL MANIFEST_CHECK |
| DF-G3-T004 | PASS | C-F02-05 reader có SQL và MockMvc+security/current grants/MySQL thật: trước/đúng/sau biên, concurrent replay, revoked authority, immutable binding/hash, slot khác và persisted zero-delta |

Policy đã duyệt vẫn cố định **14×24 giờ UTC** từ `committed_at` bất biến của từng PREPARE/CHUNK. Tại/sau biên trả409 `DF_MISSING_CONTENT`, diagnostic reason `RECEIPT_EXPIRED`, `retryable=false`. Trên wire, diagnostic reason nằm tại **`error.sourceCode`** theo DataflowErrorResponse/S07 hiện có; không tạo field JSON `reason` hoặc đổi schema lỗi. Trước hạn giữ response replay theo contract (PREPARE normal/empty200, file-error422, CHUNK original receipt200). Không runtime TTL/config/request clock, không gia hạn receipt hoặc ghi effect/audit/access timestamp khi hết hạn.

### Hai lỗi fixture được sửa sau SQL lượt đầu

Lượt đầu chạy đủ23methods:21PASS/2FAIL,0ERROR/0SKIP; bằng chứng giữ ở attempt-01. Chỉ sửa DataflowG3AMySqlIT.java:

- Assertion HTTP đọc nhầm `error.reason`; đổi sang `error.sourceCode`, giữ nguyên status/code/retryable/no-store/sanitization và zero-delta assertions.
- Direct service authority khi ROOT không còn ACTIVE trả hidden404 `DF_PERMISSION_DENIED`; sửa kỳ vọng403 thành404 và bổ sung assert code chính xác. MVC current-grant filter vẫn phải trả403; giữ các assert không lộ expiry và positive control sau restore fixture.

Đây là hiệu chỉnh test theo error DTO và authorization contract hiện hữu, không thay production policy, không nới guard, không cho phép thêm status tùy ý. Source production/G1/G2/security/DTO/config/migrations giữ nguyên. Lượt chốt chạy lại đủ23methods sau patch; không dùng21PASS của lượt lỗi để cộng thêm test.

### Kết luận dữ liệu và phạm vi

Instance G3A-FIX01/FIX02 retained được xác minh lại, dùng VALIDATED/validate/no-op. Dữ liệu mới nằm trong UUID/scope/raw root FIX03 riêng; giữ cả failed attempts. Observer quyền SELECT kiểm fingerprint toàn bộ44scope/1.221row FIX01/FIX02 trước/sau; không UPDATE receipt/timestamps/body để tạo expiry. V3/CHECK/schema/body/key/hash và immutable proof giữ nguyên; không FRESH/provision/grant/repair/clean/drop/truncate.

Bộ chốt23SQLmethods gồm16regression và7methods expiry mới; offline195tests/195PASS/0SKIP sau MySQL stop. Ca symlink từng SKIP nay thực sự chạy PASS theo XML mới; không sửa test đó hoặc thay Windows privilege/ACL, không đổi lịch sử SKIP của26/12. Unit7policy là subset của offline, không cộng thêm. MockMvc+SQL là tầng integration kiểm thực tế, **không phải HTTP socket/TLS API hoặc browser/NiFi proof**. Clock test dùng timestamp đã roundtrip DB; không chờ14ngày hoặc đổi đồng hồ hệ thống. Policy vẫn có giới hạn clock-based, chưa chống host clock rollback hoặc có expiry marker bất khả đảo.

Purge payload/tombstone, retention race sâu T010, SQL COMMIT ACK-loss/crash, NiFi pipeline/restart/back pressure, native writer/G6 và full system/G9 giữ NOT_RUN theo owner đã đối chiếu. Không chuyển hoặc xóa requirement để chốt PASS. PRE01 PLANNED trướcG6,82tasks/100edges/164h estimate/100h target và các quyết định cũ giữ nguyên;actual effort UNKNOWN.

Resume này chỉ sửa1test Java và append2báo cáo; không source ứng dụng/config/migration khác. Không HTML/ZIP/Git mutation/commit/push/merge/deploy. Các số tài nguyên và safety cụ thể nằm trong VERIFICATION mới; đoạn RAM mất dấu của append cũ được giữ như lịch sử, phần UTF-8 mới có hiệu lực cho kết quả lần này.

**Điểm dừng:** G3A-FIX03 PASS; C-F02-05 reader PASS; T004/G3A PASS. Chỉ đề xuất chuẩn bị G3B sau đây, chưa thực thi G3B/G4/G9. Full Gate A/B–E NOT_RUN, Gate0 PARTIAL; standalone NiFi prerequisite PASS là evidence lịch sử, không phải lượt FIX03.


Số RAM,invocations,hashes,fingerprint vàcleanup: [VERIFICATION mới](VERIFICATION.md#g3a-fix03-resume-20261228).
