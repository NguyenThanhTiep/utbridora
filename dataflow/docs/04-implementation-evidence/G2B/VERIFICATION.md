# Bằng chứng kiểm chứng G2B

Kết quả hiện hành [G2B Runtime Resume ngày 25/12/2026](#g2b-runtime-resume--25122026) — G2B PASS trong phạm vi migrations/scoped persistence. Các mục trước section này là lịch sử ngày 24/12.

24/12/2026 (+07:00), branch `feature/utb-dataflow`, HEAD `e5b2cc25ab62a050882fee15291412c9a5ab6f0f`. [Báo cáo G2B](G2B_DATABASE_MIGRATIONS_AND_PERSISTENCE_REPORT.md), [cách ly DB](../../../runtime/isolation-plan.md).

## Preflight và quyết định runtime

Git root, branch, HEAD và status kiểm chỉ đọc. Hash preflight gồm 125 file kế thừa hoặc dùng chung, thêm một fingerprint gộp của 71 native migration. Worktree và target paths đã kiểm reparse point. Cổng 13308/13318 và các cổng DataFlow/MySQL demo liên quan có 0 listener tại preflight. `netstat -ano -p tcp` exit 0.

| Mẫu `GlobalMemoryStatusEx` | RAM khả dụng | Windows MemoryLoad |
|---|---:|---:|
| 21:34:51 trước triển khai | 1.633.181.696 byte (1,52 GiB) | 90% |
| 21:50:08 trước kiểm Compose/verify | 933.249.024 byte (0,87 GiB) | 94% |
| 21:50:48 trước lượt verify đầu | 1.458.778.112 byte (1,36 GiB) | 91% |
| 21:55:35 sau verify | 1.134.387.200 byte (1,06 GiB) | 93% |

Tổng RAM 16.849.293.312 byte. D: còn 181.563.564.032 byte ở mẫu cuối. Runtime G2B dự trù 3,14 GiB để giữ 20% host khả dụng, 1 GiB giới hạn MySQL, 0,5 GiB cho JVM test và 0,25 GiB cho host/Docker, khoảng 4,89 GiB trước probe. Mẫu cuối thiếu khoảng 3,83 GiB. Vì vậy MySQL runtime **BLOCKED**. Không có sample runtime MySQL hoặc số đo peak Maven.

Truy cập Docker chỉ đọc qua `--host=npipe:////./pipe/dockerDesktopLinuxEngine` và config riêng `dataflow/runtime/.g1b-docker-config`. `docker version`, `docker image inspect mysql:8.4` và lọc `ps/network ls/volume ls` theo project DataFlow exit 0. Image Linux amd64 `sha256:c831a0f11348d402b43d77453e17d770be2eef356615a2823fe0f5a0d6c8b9af`, Docker Engine 29.5.3. Các danh sách resource theo project không có mục khớp.

`docker compose --project-directory dataflow/runtime --profile '*' -f - config --format json` với Compose trước khi sửa, rồi `-f dataflow/runtime/compose.dataflow.yaml config --format json` với bản G2B đều exit 0. Đối chiếu model cho thấy NiFi, UTBridora demo MySQL, networks và volumes khớp. Service DataFlow MySQL có loopback, pull-policy never và 1 GiB giới hạn. Cả hai phép kiểm chạy với dotenv tự động tắt.

## Lệnh Maven và hồi quy

Temurin 21.0.11, Maven 3.9.15 và Boot 4.1.2. Cache DataFlow riêng dùng Spring JDBC 7.0.10, MySQL Connector/J 9.7.0, Flyway Core/MySQL 12.4.0 và Spring Security 7.1.2 theo BOM. Settings tách khỏi settings người dùng. `JAVA_HOME` và JVM options đặt trong tiến trình. Tắt opt-in MySQL IT/DB runtime cho lượt offline. Maven giữ một JVM, không fork các test JVM.

~~~powershell
$maven = 'C:\Users\Admin\.m2\wrapper\dists\apache-maven-3.9.15\0226a00282e400185496f3b60ec5a3f029cbdc6893912937d4876d57695224e1\bin\mvn.cmd'
$private = (Resolve-Path -LiteralPath 'dataflow/backend/target/g1a-fix01-maven').Path
$settings = Join-Path $private 'settings.xml'
$repo = Join-Path $private 'repository'
$env:MAVEN_OPTS = '-Xms32m -Xmx208m -XX:MaxMetaspaceSize=176m -XX:ReservedCodeCacheSize=40m -XX:ActiveProcessorCount=2 -XX:+UseSerialGC -Xss512k'
Push-Location -LiteralPath 'dataflow/backend'
& $maven -B -ntp -o -s $settings -gs $settings "-Dmaven.repo.local=$repo" -Dstyle.color=never -DforkCount=0 -f pom.xml verify
& java.exe -Xmx64m -XX:+UseSerialGC -cp 'target/classes;target/test-classes' vn.utbridora.dataflow.SyntheticContractChecks src/test/resources/contracts/synthetic-preview-cases.csv
Pop-Location
~~~

| Lượt | Kết quả và exit code |
|---|---|
| Verify 21:51:06 | Exit 1 ở testCompile do constructor helper Flyway `ParsingContext`. Sửa test theo dependency thực tế, source chính đã compile. |
| Verify 21:51:56 | Exit 1. Flyway giữ comment đầu statement, matcher của hai ca static chưa bỏ comment dẫn đầu. Sửa test matcher, giữ nguyên migration. |
| Verify cuối 21:54:04 | Exit 0. 59 tests, 0 failure, 0 error, 0 skipped. Repackage thành công. |
| Java G1A | Exit 0, 7 settings checks và 9 synthetic fixtures. |
| MySQL, DB account grants, fresh V1→V3, validate/second migrate, INFORMATION_SCHEMA, DML | NOT_RUN, không có exit code. |

## Kiểm thử offline

| Suite | Tests | Failures | Errors | Skipped |
|---|---:|---:|---:|---:|
| MigrationDefinitionTest [S] | 3 | 0 | 0 | 0 |
| DatabaseBoundaryTest [U] | 7 | 0 | 0 | 0 |
| DataflowServiceSecurityTest | 40 | 0 | 0 | 0 |
| DataflowBootstrapTest | 8 | 0 | 0 | 0 |
| SyntheticPreviewContractTest | 1 | 0 | 0 | 0 |

Đọc Surefire XML của cả năm suite trong `dataflow/backend/target/surefire-reports/`, xác nhận report MySQL IT vắng mặt. Root module và native adapter không chạy lại vì G2B không sửa native source. Flyway MySQL parser được dùng để tách statement và xác minh cấu trúc/count/UQ targets offline. Parser không chạy DDL trên engine.

[S] Kiểm 3/5/3 statement và đúng thứ tự 11 bảng, composite FK bắt đầu bằng scope, unique target đủ cột; generated keys và điều kiện nullable ở các bảng quan trọng. [U] Kiểm UUID và typed JSON, query bind scope/connection/run/key, fake CAS row-count, mặc định không DB và guard rejects sai host/port/schema/account. Đây là STATIC_VERIFIED và UNIT_VERIFIED/CONTRACT_VERIFIED ở phần tương ứng, không phải MYSQL_VERIFIED.

| Migration | Tables | FK | UQ ngoài PK | CHECK | Generated | SHA-256 |
|---|---:|---:|---:|---:|---:|---|
| V1 | 3 | 4 | 13 | 8 | 2 | `4ED9A84601C59F7FF38DAF4A433157D0619D34900A8266C612AE6B116A532FC7` |
| V2 | 5 | 12 | 16 | 9 | 2 | `5DD85A25677BCC487E87ACDC9CC8691D52DD5F20938D3E590B8E3A2811F8ABD0` |
| V3 | 3 | 4 | 6 | 11 | 2 | `BA85311629184AA240D6292EA0F618821495F4C16552DF81967FE2B323062802` |

## Kiểm thử MySQL chuẩn bị sẵn

`DataflowG2BMySqlIT` chỉ được chọn tường minh bằng `-Dtest=DataflowG2BMySqlIT` và opt-in `DF_G2B_MYSQL_IT=true` sau khi đã xác minh ownership. Nó nhận port và UUID đã kiểm, credential test khác nhau cho `df_migrator` và `df_app`, từ các biến `DF_G2B_PORT`, `DF_G2B_SERVER_UUID`, `DF_G2B_MIGRATION_PASSWORD`, `DF_G2B_APP_PASSWORD`. Test áp đúng ba migration lên schema rỗng đã guard, validate, gọi lại migrate và yêu cầu 0 replay. Phần DML synthetic sau đó nằm trong transaction rollback, kiểm các lỗi UQ/FK/CHECK, scoped reads, immutable UPDATE deny và CAS stale. Chưa có SQLState thực tế vì instance chưa khởi chạy.

## Traceability test roots P09/S14

| Test root | Requirement | Migration | Phần G2B kiểm chứng | Trạng thái toàn root |
|---|---|---|---|---|
| DF-TC-018 | DF-FR-008, DF-FR-025 | V2, V3 | Receipt key, run và read binding [S/U] | NOT_RUN full |
| DF-TC-019 | DF-FR-016, DF-FR-025 | V3 | Receipt key, run và read binding [S/U] | NOT_RUN full |
| DF-TC-020 | DF-FR-025 | V3 | Receipt key, run và read binding [S/U] | NOT_RUN full |
| DF-TC-021 | DF-FR-025 | V3 | Receipt key, run và read binding [S/U] | NOT_RUN full |
| DF-TC-022 | DF-FR-025 | V3 | Receipt key, run và read binding [S/U] | NOT_RUN full |
| DF-TC-023 | DF-FR-025 | V3 | Receipt key, run và read binding [S/U] | NOT_RUN full |
| DF-TC-024 | DF-FR-025 | V3 | Receipt key, run và read binding [S/U] | NOT_RUN full |
| DF-TC-025 | DF-FR-025, DF-FR-026 | V3 | Receipt key, run và read binding [S/U] | NOT_RUN full |
| DF-TC-026 | DF-FR-008, DF-FR-025 | V2, V3 | Receipt key, run và read binding [S/U] | NOT_RUN full |
| DF-TC-031 | DF-FR-025, DF-FR-026 | V3 | Receipt key, run và read binding [S/U] | NOT_RUN full |
| DF-TC-032 | DF-FR-025 | V3 | Receipt key, run và read binding [S/U] | NOT_RUN full |
| DF-TC-033 | DF-FR-025 | V3 | Receipt key, run và read binding [S/U] | NOT_RUN full |
| DF-TC-034 | DF-FR-016, DF-FR-017, DF-FR-019 | V3 | COMMAND binding và scope read [S/U] | NOT_RUN full |
| DF-TC-036 | DF-FR-019 | V3 | COMMAND binding và scope read [S/U] | NOT_RUN full |
| DF-TC-037 | DF-FR-019 | V3 | COMMAND binding và scope read [S/U] | NOT_RUN full |
| DF-TC-039 | DF-FR-001, DF-FR-007 | V1 | Binding scope/alias và hồi quy security [U] | NOT_RUN full |
| DF-TC-041 | DF-FR-002, DF-FR-005 | V1 | Generation/counts/manifest/locator ở DDL [S] | NOT_RUN full |
| DF-TC-042 | DF-FR-002, DF-FR-030 | V1 | Generation/counts/manifest/locator ở DDL [S] | NOT_RUN full |
| DF-TC-043 | DF-FR-002, DF-FR-004 | V1 | Generation/counts/manifest/locator ở DDL [S] | NOT_RUN full |
| DF-TC-044 | DF-FR-003, DF-FR-005 | V1 | Generation/counts/manifest/locator ở DDL [S] | NOT_RUN full |
| DF-TC-045 | DF-FR-003, DF-FR-004 | V1 | Generation/counts/manifest/locator ở DDL [S] | NOT_RUN full |
| DF-TC-046 | DF-FR-004, DF-FR-027 | V3 | Generation/counts/manifest/locator ở DDL [S] | NOT_RUN full |
| DF-TC-049 | DF-FR-006, DF-FR-008, DF-FR-012 | V2 | Generation/counts/manifest/locator ở DDL [S] | NOT_RUN full |
| DF-TC-050 | DF-FR-007 | V1 | Binding scope/alias và hồi quy security [U] | NOT_RUN full |
| DF-TC-051 | DF-FR-007 | V1 | Binding scope/alias và hồi quy security [U] | NOT_RUN full |
| DF-TC-052 | DF-FR-009, DF-FR-027 | V2, V3 | Work/link/snapshot kind và khóa/CAS [S/U] | NOT_RUN full |
| DF-TC-053 | DF-FR-009 | V2 | Work/link/snapshot kind và khóa/CAS [S/U] | NOT_RUN full |
| DF-TC-056 | DF-FR-011, DF-FR-027 | V3 | Work/link/snapshot kind và khóa/CAS [S/U] | NOT_RUN full |
| DF-TC-059 | DF-FR-013, DF-FR-014, DF-FR-029 | V2 | Work/link/snapshot kind và khóa/CAS [S/U] | NOT_RUN full |
| DF-TC-060 | DF-FR-014, DF-FR-015 | V2 | Work/link/snapshot kind và khóa/CAS [S/U] | NOT_RUN full |
| DF-TC-061 | DF-FR-016, DF-FR-019 | V3 | COMMAND binding và scope read [S/U] | NOT_RUN full |
| DF-TC-065 | DF-FR-019 | V3 | COMMAND binding và scope read [S/U] | NOT_RUN full |
| DF-TC-068 | DF-FR-027 | V3 | Audit key/SYSTEM structure [S] | NOT_RUN full |
| DF-TC-073 | DF-FR-030 | V1 | Generation/counts/manifest/locator ở DDL [S] | NOT_RUN full |

Các row thuộc cùng scope được JOIN theo scope/connection/run ở lớp DDL hoặc repo. ROOT→run→sorted work/link→snapshot/receipt/audit vẫn là thứ tự khi bổ sung business TX. Repository receipt chỉ đọc, CAS G2B chỉ đổi ROOT khi state/version hợp lệ. Snapshot read-only và observation read-only. Chưa kiểm chứng concurrency, idempotency effect, aggregate receipts hoặc rollback trên engine.

## Đối chiếu an toàn

Git status chỉ thêm file thuộc backend persistence/resources/test và hai hồ sơ G2B. Dùng `git diff --check`, `git diff --cached --check` với exit 0. Trong 125 file đầu phiên chỉ thay POM DataFlow, Compose DataFlow và isolation plan. Hash gộp của 71 native migration khớp đầu phiên. Root POM, native SecurityConfig, source G2A, frontend, producer, tài liệu baseline, ZIP và HTML được giữ nguyên.

AI worktree access, AI container mutation, native database access, live business API calls và Git mutation đều bằng 0. Không có container, network, volume hoặc schema DataFlow tạo/dừng trong G2B. Image MySQL trong cache là tài nguyên kế thừa. Kết luận **G2B PARTIAL**. Actual effort **UNKNOWN**.

## G2B Runtime Resume · 25/12/2026

### Kết luận và nguồn bằng chứng

**DF-G2-T003, T004, T005 và G2B PASS trong phạm vi migrations/scoped persistence.** Đã hoàn tất MySQL verification còn thiếu ngày 24/12. Lượt kiểm chốt có một test migration PASS, một test scoped runtime PASS và 59 test hồi quy offline PASS. Có một lượt kiểm fixture trước đó FAIL, được giữ nguyên bằng chứng và sửa đúng fixture trước khi chạy lại. Không cộng các lần chạy lại thành số test độc lập mới.

Worktree, branch `feature/utb-dataflow` và HEAD `e5b2cc25ab62a050882fee15291412c9a5ab6f0f` khớp checkpoint. Tiếp tục G2B theo chỉ thị làm phần tiếp theo sau G1B; không bắt đầu G2C/G3. Đối chiếu P09/P10, evidence G2B và phạm vi G2B đã cấp quyền. Không khảo sát lại Discovery hoặc thay baseline/decision. Actual effort UNKNOWN.

| Lượt | Kết quả thực tế | Artifact |
|---|---|---|
| 17:54:09, 2026-12-25T10-54-09-570Z-53207e | Preflight FAIL do guard nhầm OCI index với platform image ID; chưa tạo resource, AI preserved | [JSON](../../../runtime/target/g2b-runtime-20261225/2026-12-25T10-54-09-570Z-53207e/evidence.json) |
| 17:54:46, 2026-12-25T10-54-46-830Z-0c88ca | Tạo instance riêng; fresh V1→V3/validate/second migrate PASS. Fixture FK bị unique key chặn trước, scoped test FAIL. Rollback và stop exit 0 | [JSON](../../../runtime/target/g2b-runtime-20261225/2026-12-25T10-54-46-830Z-0c88ca/evidence.json), [migration log](../../../runtime/target/g2b-runtime-20261225/2026-12-25T10-54-46-830Z-0c88ca/maven-migrate.log), [fixture failure log](../../../runtime/target/g2b-runtime-20261225/2026-12-25T10-54-46-830Z-0c88ca/maven-verify.log) |
| 17:58:47, 2026-12-25T10-58-47-992Z-9e2ef7 | Reuse đúng container/server UUID, kiểm 11 bảng rỗng trước retry. Scoped runtime PASS, offline 59 PASS; stop exit 0 | [JSON](../../../runtime/target/g2b-runtime-20261225/2026-12-25T10-58-47-992Z-9e2ef7/evidence.json), [runtime log](../../../runtime/target/g2b-runtime-20261225/2026-12-25T10-58-47-992Z-9e2ef7/maven-verify.log), [offline log](../../../runtime/target/g2b-runtime-20261225/2026-12-25T10-58-47-992Z-9e2ef7/maven-offline.log) |

### Ownership, image, transport và quyền

| Thành phần | Giá trị đã xác minh |
|---|---|
| Project / service | `utb-dataflow-g2b-2026-12-25t10-54-46-830z-0c88ca` / `df-mysql` |
| Container ID | `fd2ec2b4e07969a3de353201deed067dfe139ee081fb9855db823d59fb5aa25f`, tạo mới đúng một lần trong nhiệm vụ |
| Image tag / platform | `mysql:8.4`, cache Linux amd64; server thực tế **8.4.10** |
| OCI index / repository digest | `sha256:c831a0f11348d402b43d77453e17d770be2eef356615a2823fe0f5a0d6c8b9af` |
| Platform image ID / descriptor digest | `sha256:ef9038553b7ea407704f16770e407ffd32f5566f125d0d94f63ff736af1d43f8` |
| Schema / server UUID | `utb_dataflow_demo` / `a7ad8aab-0051-11f2-9c22-92529aaffab5` |
| Internal MySQL port / loopback client port | 3306 / 127.0.0.1:13308, không dùng cổng AI |
| Network / volume | `utb-dataflow-g2b-2026-12-25t10-54-46-830z-0c88ca_df-db`; network Internal=true, named volume mới và riêng DataFlow |
| MySQL limits | 1 GiB, 1 CPU, buffer pool 128 MiB, tối đa 20 connections |
| TLS | `require_secure_transport=ON`, cả hai SQL account REQUIRE SSL; JDBC dùng cipher **TLS_AES_256_GCM_SHA384** |

Tag và approved repo digest cùng resolve về platform ID ef903; OCI index c831 giữ nguyên. Sửa guard để so đúng lớp định danh, không pull/nâng image. Actual container Image trả c831. Không lấy digest hệ thống AI làm quyền sử dụng container/volume AI; chỉ tạo container mới từ image cache đã được cấp quyền.

Internal network có cùng giới hạn native Docker publish như probe NiFi. Client dùng byte relay chỉ bind 127.0.0.1:13308, đi qua `docker exec` vào đúng container DataFlow đến 127.0.0.1:3306. TLS JDBC giữ end-to-end; không public bind, host network hoặc proxy giải mã. `sslMode=REQUIRED` chứng minh encryption, không phải CA/hostname certificate validation. Connection guard kiểm UUID, DATABASE(), CURRENT_USER() và port 3306 trước khi trả connection.

Trước DDL/DML, probe đối chiếu container ID/labels, own network, mount, loopback binding và identity root@localhost trong schema mới. Lượt resume kiểm lại cùng UUID và 0 dòng trong 11 bảng, không reset schema hoặc sửa Flyway history. Account migration có quyền trên schema DataFlow riêng. Account `df_app` chỉ SELECT/INSERT trên 11 bảng, cùng UPDATE riêng ba cột `state,version,updated_at` của source_connection. Không có DDL, DELETE, GRANT OPTION hoặc quyền dữ liệu ngoài schema. SHOW GRANTS được lưu trong JSON. Root chỉ dùng provision và đọc proof trên instance mới; không trở thành runtime account.

Credential synthetic được tạo riêng, truyền vào test bằng environment tiến trình, không qua đối số Maven hay log. Bản lưu riêng được Windows DPAPI CurrentUser bảo vệ trong vùng ignored. Plaintext root file tạm đã xóa sau khi dừng; muốn resume phải phục hồi có kiểm soát cho đúng instance, không lấy credential AI. Không liên kết credential backup trong báo cáo.

### V1–V3 và schema thực tế

| Version | Flyway script | Checksum thực tế | Success |
|---|---|---:|---|
| 1 | V1__connections_and_runs.sql | −1727331698 | 1 |
| 2 | V2__evidence_and_snapshots.sql | −1590472856 | 1 |
| 3 | V3__receipts_audit_sync.sql | 435704910 | 1 |

`migrateFresh()` áp đúng ba migration. Flyway validate PASS, lần migrate tiếp theo thực thi 0; lượt resume cũng validate và migrate no-op. Ba SQL source giữ nguyên SHA-256 đã ghi ở mục lịch sử. Không clean, repair, baseline, DROP hoặc TRUNCATE. Database có **11 bảng nghiệp vụ + flyway_schema_history**.

| Bảng nghiệp vụ | FK | UQ ngoài PK | CHECK | Generated expression | Dòng sau rollback |
|---|---:|---:|---:|---:|---:|
| audit_log | 0 | 1 | 2 | 0 | 0 |
| confirmed_weekly_snapshot | 1 | 3 | 3 | 0 | 0 |
| ingest_receipt | 2 | 1 | 2 | 0 | 0 |
| ingestion_batch | 2 | 5 | 3 | 0 | 0 |
| processing_result | 2 | 3 | 2 | 0 | 0 |
| report_sync | 2 | 4 | 7 | 2 | 0 |
| source_connection | 1 | 6 | 3 | 1 | 0 |
| source_identity | 1 | 2 | 2 | 1 | 0 |
| source_record | 6 | 6 | 2 | 1 | 0 |
| work_evidence | 2 | 2 | 1 | 1 | 0 |
| work_item | 1 | 2 | 1 | 0 | 0 |
| **Tổng 11 bảng** | **20** | **35** | **28** | **6** | **0** |

Số liệu lấy từ INFORMATION_SCHEMA của instance đã pin, tách generated expression khỏi DEFAULT_GENERATED. Tổng khớp bộ kiểm tĩnh trước đó. Flyway history có ba dòng success và được giữ trong volume; các bảng nghiệp vụ không giữ fixture sau rollback.

### Constraint matrix và scoped persistence

| Case ID | Trường hợp | MySQL error | SQLState | Actual | Status |
|---|---|---:|---|---|---|
| DB-N01 | ROOT trùng case/week | 1062 | 23000 | Bị từ chối đúng ràng buộc | PASS |
| DB-N02 | Child sai parent business binding, kind TASK chưa dùng | 1452 | 23000 | Bị từ chối đúng ràng buộc | PASS |
| DB-N03 | Alias ACTIVE trùng | 1062 | 23000 | Bị từ chối đúng ràng buộc | PASS |
| DB-N04 | Generation trùng | 1062 | 23000 | Bị từ chối đúng ràng buộc | PASS |
| DB-N05 | Counters run không khớp | 3819 | HY000 | Bị từ chối đúng ràng buộc | PASS |
| DB-N06 | Occurrence trùng raw/ordinal | 1062 | 23000 | Bị từ chối đúng ràng buộc | PASS |
| DB-N07 | Occurrence cross-scope, ordinal chưa dùng | 1452 | 23000 | Bị từ chối đúng ràng buộc | PASS |
| DB-N08 | Processing result có hai target | 3819 | HY000 | Bị từ chối đúng ràng buộc | PASS |
| DB-N09 | Một result có hai active work links | 1062 | 23000 | Bị từ chối đúng ràng buộc | PASS |
| DB-N10 | Confirmation key trùng | 1062 | 23000 | Bị từ chối đúng ràng buộc | PASS |
| DB-N11 | Snapshot version trùng | 1062 | 23000 | Bị từ chối đúng ràng buộc | PASS |
| DB-N12 | DECISION_ONLY dùng JSON null thay SQL NULL | 3819 | HY000 | Bị từ chối đúng ràng buộc | PASS |
| DB-N13 | Receipt same key khác request hash | 1062 | 23000 | Bị từ chối đúng ràng buộc | PASS |
| DB-N14 | CHUNK seq −2 | 3819 | HY000 | Bị từ chối đúng ràng buộc | PASS |
| DB-N15 | Audit event_key trùng | 1062 | 23000 | Bị từ chối đúng ràng buộc | PASS |
| DB-N16 | Hai COMMAND cùng binding snapshot/action | 1062 | 23000 | Bị từ chối đúng ràng buộc | PASS |
| DB-N17 | Failure anchor C không có command binding | 3819 | HY000 | Bị từ chối đúng ràng buộc | PASS |

Có 10 UNIQUE rejections, 2 FK rejections và 5 CHECK rejections, đều trên MySQL thật. Ngoài 17 ca trên, test xác nhận UPDATE snapshot bằng df_app bị permission deny 1142 hoặc 1143, và connection với UUID sai bị guard từ chối SQLState 08004. Không ghi chính xác một mã permission riêng khi log chỉ giữ assertion chấp nhận hai mã hợp lệ.

Năm repository Connection/Run/Receipt/Snapshot/Sync được dùng với JdbcTemplate thật. Đã kiểm active alias/current ROOT, latest COMPLETE, scope khác trả empty, ROOT revoke CAS thành công rồi stale CAS thất bại, receipt key/run binding, DECISION_ONLY projection SQL NULL, REPORT_READY projection đọc được, COMMAND/observation scoped read và effect_outcome UNVERIFIED. Giao dịch fixture rollback; đối chiếu bằng root trên schema riêng xác nhận cả 11 bảng đều 0 dòng.

Fixture FK ban đầu dùng JOURNAL trong scope đã có JOURNAL, nên vi phạm UQ trước FK. Bản sửa dùng TASK hợp lệ ở kind chưa dùng để cô lập parent binding. Tương tự, cross-scope occurrence dùng ordinal chưa trùng và ca exactly-one-target dùng processing signature riêng. Giữ nguyên expected error codes, không nới assertion hoặc thay schema.

SQL constraints và restricted grants được MYSQL_VERIFIED trong phạm vi fixture. Chưa kiểm business transaction, concurrency, race/fencing, receipt-first replay effects, typed JSON nested validation đầy đủ hoặc selection/CONFIRM rules. Fixture REPORT_READY dùng shape SQL tối thiểu, không phải bằng chứng một báo cáo nghiệp vụ hợp lệ. MANIFEST_CHECK không thêm receipt/bảng/kind mới. Zero-run local shape không thay proof API-009/API-010 COMPLETE0.

### Maven, test reports và tài nguyên

Lệnh điều phối là `node --max-old-space-size=64 dataflow/runtime/target/g2b-runtime-20261225/run.mjs`. Lượt retry thêm run key 2026-12-25T10-54-46-830Z-0c88ca, pin đúng resource đã tạo. Helper `maven.ps1` chỉ gọi Maven 3.9.15 offline cho module `dataflow/backend/pom.xml`, private cache/settings kế thừa; Java Temurin 21.0.11, Boot 4.1.2. Dùng `-DforkCount=0`, heap 208 MiB, metaspace 176 MiB, code cache 40 MiB, ActiveProcessorCount=2, SerialGC.

| Phép kiểm | Invocation được chọn | Kết quả |
|---|---|---|
| Fresh migration | `-Dtest=DataflowG2BMySqlIT#freshV1ThroughV3OnMysql test` | 1 test PASS, 0 failure/error/skip; exit 0 |
| Scoped runtime sau sửa fixture | `-Dtest=DataflowG2BMySqlIT#migratedSchemaAndScopedConstraintsOnMysql test` | 1 test PASS, 0 failure/error/skip; exit 0 |
| Offline module regression | `verify`, MySQL IT opt-in=false | 59 tests PASS, 0 failure/error/skip; repackage exit 0 |

Hai runtime methods được chọn tường minh ở hai lượt, không chạy fresh migration trên schema đã có dữ liệu/history. Surefire XML/TXT được sao vào từng phase dưới thư mục evidence. Lượt offline chạy đúng năm suite 8+7+3+40+1=59; XML IT còn trong thư mục reports từ lượt trước không được cộng vào 59. Native adapter 19 test và full G2 regression không chạy lại vì source native không đổi, không ghi nhận như phép kiểm mới.

Resource budget tính riêng cho MySQL, không dùng screening 5,50 GiB của NiFi. Host reserve 3.369.858.662,4 byte + MySQL 1.073.741.824 + JVM 536.870.912 + overhead/helpers 268.435.456 = **5.248.906.854,4 byte, khoảng 4,888 GiB**. Phần JVM/overhead là dự trù có giới hạn, không phải standalone RSS benchmark. Hai lượt runtime đều có ba mẫu Windows cách nhau 10 giây trước start.

| Metric | Fresh instance / fixture retry |
|---|---|
| Ba mẫu preflight (byte) | 6.906.613.760 / 6.940.012.544 / 6.930.456.576 / 6.632.529.920 / 6.658.764.800 / 6.654.595.072 |
| RAM ngay trước start | 6,401 / 6,188 GiB |
| RAM thấp nhất đã ghi | 5,356 / 5,401 GiB |
| RAM sau cleanup | 5,765 / 5,687 GiB |
| Cgroup peak | 606.674.944 / 521.412.608 byte |
| OOM, oom_kill, swap, restart | 0 ở cả hai lượt |
| Host CPU cao nhất trong mẫu | 33,31% / 33,74% |
| Dừng container | Exit 0 lúc 17:56:55 / 18:00:59 |
| Kiểm lại 18:02:18 | RAM 6,047 GiB; MySQL/NiFi dừng; cổng 8080/13308/13318/18443/18444 không listener |

Không chạm reserve 20%, không có RAM guard hoặc OOM/swap. Không suy thành benchmark stack đầy đủ hay DF-NFR-009 đã PASS.

### Safety, nghiệm thu và điểm dừng

Chỉ thay source test `DataflowG2BMySqlIT.java`, hai hồ sơ G2B và isolation plan. Không sửa production source, V1–V3, root POM, Compose gốc, native SQL, G2A security, frontend, producer, spec, plan, ZIP hoặc HTML. [Baseline 143 file và 80 native SQL trong phạm vi fingerprint](../../../runtime/target/g2b-runtime-20261225/source-baseline.json), [runtime safety](../../../runtime/target/g2b-runtime-20261225/final-runtime-safety.json). 80 SQL là tập mọi tệp SQL dưới src/main/resources/db của lần này, khác tập 71 migration đã chọn trong phiên cũ.

Tổng nhiệm vụ tạo **1 container, 1 internal network, 1 named volume, 1 schema nghiệp vụ**. Cùng container được start/stop hai lượt để sửa fixture. Giữ database qua V3, image/cache, network và volume phục vụ review. Không xóa resource cũ. MySQL và NiFi đều dừng cuối phiên. Plaintext root secret đã dọn, encrypted local backup được giữ. Năm AI container giữ metadata trong mọi lượt và cùng trạng thái stopped. Không truy cập AI worktree/Git/env/DB, gọi HTTP 8080, restart Docker/WSL, prune, business API, Git mutation, commit/push/merge hoặc deploy.

| Task ID | Acceptance criteria | Implementation status | Test status | Expected | Actual | Evidence | Limitations |
|---|---|---|---|---|---|---|---|
| DF-G2-T003 | V1, scope, identity/generation và repo | SOURCE_IMPLEMENTED | MYSQL_VERIFIED, RUNTIME_VERIFIED, PASS | V1 apply và constraints/scoped reads/CAS đúng | 3 bảng V1, key/FK/CHECK và repo được kiểm thật | Runtime JSON/Surefire | Grant persistence và business authority chưa nối |
| DF-G2-T004 | V2, scoped FK, kind, snapshot/history | SOURCE_IMPLEMENTED | MYSQL_VERIFIED, RUNTIME_VERIFIED, PASS | 5 bảng, scope isolation, SQL NULL đúng và restricted writes | 12 FK V2; exactly-one target, active link, snapshot keys và UPDATE deny qua | Runtime JSON/Surefire | Full nested schema/decision transaction/concurrency thuộc phase sau |
| DF-G2-T005 | V3, receipt/audit/sync bindings | SOURCE_IMPLEMENTED | MYSQL_VERIFIED, RUNTIME_VERIFIED, PASS | 3 bảng, key/binding đúng, không MANIFEST_CHECK receipt | Same-key khác hash, seq, audit key, COMMAND/failure và scoped lookup qua | Runtime JSON/Surefire | F02 replay/effect atomicity và ledger fence chưa chạy |

**G2B PASS; G2 PARTIAL vì G2C chưa thực hiện.** G1B/T005/T006 giữ PASS theo evidence G1B mới nhất, Gate A prerequisite PASS trong standalone NiFi scope. Gate 0 giữ PARTIAL vì chưa đủ toàn bộ environment/integration boundary proof, gồm UTBridora demo DB và integrated runtime. Gate A đầy đủ, Gate B–E NOT_RUN. G2C/G3 NOT_STARTED. Chưa nối CurrentServiceGrants: credential_ref binding với clientId/credentialId và revocation contract vẫn cần chốt trước provider runtime, fail-closed G2A giữ nguyên.

Dừng sau DF-G2-T003–005. Bước kế tiếp khi được chỉ thị là G2C, bắt đầu DF-G2-T006 scoped ledger-read/fence; chưa thực thi T006–008, raw cleanup hoặc G3.

