# Kiểm kê cách ly tài nguyên DataFlow

Kết quả hiện hành [MySQL G2B runtime](#mysql-g2b-runtime--25122026). [Kiểm kê G1B ngày 24/12](#kiểm-kê-g1b--24122026) được giữ làm lịch sử; bằng chứng NiFi và database mới được liên kết ở mục hiện hành.

## Kiểm kê G1A

DF-G1-T001 · 24/12/2026 · feature/utb-dataflow · e5b2cc25ab62a050882fee15291412c9a5ab6f0f

VERIFIED ghi nhận kết quả quan sát trong phạm vi đã kiểm. DESIGN_PROPOSED ghi tên và chủ sở hữu dự kiến. UNKNOWN ghi thông tin chưa xác định. BLOCKED ghi điều kiện thiếu để thực hiện một phép kiểm.

| Tài nguyên | Giá trị và chủ sở hữu dự kiến | Trạng thái và bằng chứng |
|---|---|---|
| Frontend demo | 127.0.0.1:15173, DataFlow demo | DESIGN_PROPOSED. VERIFIED: không thấy TCP LISTENING tại thời điểm kiểm |
| UTBridora demo | 127.0.0.1:18088, UTBridora demo dành riêng cho DataFlow | DESIGN_PROPOSED. VERIFIED: không thấy TCP LISTENING |
| Backend DataFlow | 127.0.0.1:18089, DataFlow demo | DESIGN_PROPOSED. VERIFIED: không thấy TCP LISTENING |
| NiFi HTTPS | 127.0.0.1:18443, DataFlow demo | DESIGN_PROPOSED. VERIFIED: không thấy TCP LISTENING |
| MySQL DataFlow | 127.0.0.1:13308, utb_dataflow_demo, DataFlow demo | DESIGN_PROPOSED. VERIFIED: không thấy TCP LISTENING. UNKNOWN: schema và quyền thực tế |
| MySQL UTBridora demo | 127.0.0.1:13309, utbridora_df_demo, UTBridora demo dành riêng cho DataFlow | DESIGN_PROPOSED. VERIFIED: không thấy TCP LISTENING. UNKNOWN: schema và quyền thực tế |
| Compose project | utb-dataflow-demo, DataFlow demo | DESIGN_PROPOSED. UNKNOWN: tên khả dụng trong Docker |
| Network | utb_df_demo_net, DataFlow demo | DESIGN_PROPOSED. UNKNOWN: tên khả dụng trong Docker |
| Volumes | utb_df_demo_*, DataFlow demo | DESIGN_PROPOSED. UNKNOWN: tên khả dụng và mount thực |
| Storage | dataflow/runtime/ dành riêng cho DataFlow. Chính sách thư mục dữ liệu sẽ được kiểm trước khi cấp phát | VERIFIED: đường dẫn kiểm kê trong worktree DataFlow. DESIGN_PROPOSED: inbox và vùng dữ liệu runtime |
| CPU / đĩa | Máy phát triển | VERIFIED: 12 logical CPU, 183.364.014.080 byte khả dụng trên D: tại thời điểm đo |
| RAM | Máy phát triển | UNKNOWN: Win32_OperatingSystem không trả số liệu cho phiên này |
| Toolchain | Java 21.0.11, Node v24.16.0, npm 11.13.0 | VERIFIED qua lệnh version. Maven không có trên PATH, repo có wrapper. Chưa thấy web-demo/node_modules. |

Phép đo cổng lúc 19:18:55 +07:00 dùng `netstat -ano -p tcp`, exit 0. Chỉ lưu số socket LISTENING cho sáu cổng. Kiểm lại trước khi bind và xác minh kết quả của chính bind. Nếu trùng, chọn cổng DataFlow khác theo kiến trúc và giữ nguyên tiến trình đang sử dụng cổng.

Trong G1A các địa chỉ trên chỉ thuộc inventory, không được dùng để mở kết nối DB, khởi động NiFi hay tạo Compose resource. Backend mới yêu cầu xác nhận ngữ cảnh cục bộ cùng cổng riêng. Cấu hình mặc định của UTBridora và web-demo có thể trỏ đến môi trường đang dùng, vì vậy phép kiểm frontend chỉ dùng fixture và trình kiểm tra tĩnh. DB, network, volume, filesystem permissions và nguồn cấu hình của bản chạy thực phải được kiểm trước khi khởi động ở giai đoạn được cấp quyền. Xác minh thêm RAM, các cổng phải bind, ownership, mount, JRE/NAR và vòng đời services khi chuẩn bị G1B.

Bằng chứng lệnh đo được lưu trong [báo cáo G1A](../docs/04-implementation-evidence/G1A/G1A_FOUNDATION_AND_WORKSPACE_ISOLATION_REPORT.md).

## Kiểm kê G1B · 24/12/2026

**Gate 0 PARTIAL.** Đã xác minh worktree, cổng, engine inventory và quyền đọc/ghi bằng canary trên host. Ownership, quyền ghi và schema khi chạy trong container còn chờ probe. Máy có 12 logical CPU, tổng RAM 16.849.293.312 byte, khả dụng 1.111.797.760 byte ở lần đo cuối. Windows báo mức sử dụng 93%. Ổ D: có 182.600.851.456 byte trống, filesystem NTFS.

| Tài nguyên | Cổng chính / fallback | Tình trạng phiên G1B |
|---|---|---|
| Frontend DataFlow demo | 15173 / 15174 | 0 listener ở cả hai cổng |
| UTBridora demo riêng | 18088 / 18098 | 0 listener ở cả hai cổng |
| DataFlow backend | 18089 / 18099 | 0 listener. Kết quả G1A kiểm tới Tomcat factory |
| NiFi HTTPS | 18443 / 18444 | 0 listener. Compose xuất cổng qua loopback |
| DataFlow MySQL | 13308 / 13318 | 0 listener. Profile riêng với schema dự kiến `utb_dataflow_demo` |
| UTBridora demo MySQL | 13309 / 13319 | 0 listener. Instance và network riêng với schema dự kiến `utbridora_df_demo` |
| ACK probe | 58435, tạm thời | HTTP synthetic trên 127.0.0.1, đã đóng và xác nhận 0 listener |

Compose project dự kiến `utb-dataflow-demo`. Engine inventory đã lọc đúng label project và prefix network/volume, không thấy mục khớp tại thời điểm đọc. Compose tự thêm prefix project cho container, ba network và bảy named volume. Khi phát hiện tên trùng với tài nguyên chưa xác minh ownership, cần chọn project suffix và xác minh cả bind mounts, cổng, labels và volume ở lần kiểm mới trước khi tạo container.

Thư mục `inbox/{journal,tasks}`, `raw`, `exports`, `logs`, `fixtures` và `nifi/{flowfile,content,provenance,state}` có trong DataFlow worktree. Đã kiểm reparse point và đọc lại một byte thử ghi trên từng thư mục, sau đó xóa đúng canary do phép kiểm tạo. Hai file S10 đã publish theo generation và giữ cho lần kiểm tiếp theo. NiFi nhận inbox dạng chỉ đọc. Các mount repository riêng cùng quyền hiệu lực của user trong container cần kiểm sau khi image khả dụng. Provisioning credential cục bộ chưa thực hiện.

[Compose DataFlow](compose.dataflow.yaml), [kết quả G1B](../docs/04-implementation-evidence/G1B/G1B_RUNTIME_AND_PRODUCER_REPORT.md) và [bằng chứng lệnh](../docs/04-implementation-evidence/G1B/VERIFICATION.md).

## Cách ly MySQL G2B · 24/12/2026

**Runtime MySQL BLOCKED vì headroom host.** Đã xác minh cache `mysql:8.4` trên engine Linux amd64. Phép kiểm chỉ đọc trả về 0 tài nguyên trong namespace DataFlow đã lọc. Cổng dự kiến là `127.0.0.1:13308`, fallback `13318`. Schema `utb_dataflow_demo` chỉ thuộc instance DataFlow riêng.

Compose giữ profile hiện hữu và cấu hình riêng `df-mysql` với 1 GiB giới hạn RAM, 1 CPU, InnoDB buffer pool 128 MiB và tối đa 20 kết nối. Root secret còn là tham chiếu file cục bộ. Việc khai báo `MYSQL_USER` tự động cho DataFlow được bỏ để quyền ứng dụng không được cấp toàn schema theo mặc định của image. Cấu hình NiFi, UTBridora demo MySQL, network và volume hiện hữu qua đối chiếu model với exit 0.

| Vai trò | Phạm vi khi runtime được phép |
|---|---|
| Admin khởi tạo | Kiểm ID/labels, network, volume, loopback port và UUID server của container mới thuộc DataFlow. Cấp hai account synthetic trong đúng instance; secret lấy từ kho cục bộ. |
| `df_migrator` | Chỉ quyền cần cho Flyway và DDL trên schema DataFlow đã xác minh. Chạy `DataflowMigrations.migrateFresh()` với guard danh tính và schema rỗng. |
| `df_app` | SELECT và INSERT theo bảng cần cho fixture cho phép; UPDATE chỉ các cột CAS được dùng. Bảng lịch sử dùng INSERT/SELECT. Account này không có DDL, quyền trên schema khác hoặc GRANT OPTION. |

Khi đủ headroom, chuỗi kiểm chứng bắt đầu bằng kiểm tra lại cache, port, mount và ownership của project suffix mới. Chỉ khởi chạy `df-mysql` từ Compose với profile `database-boundaries`, `--no-deps --no-build --pull never`. Ghi UUID server, `DATABASE()`, `CURRENT_USER()`, port và schema fingerprint trước phép ghi. Tách credential migration và runtime. Sau test, dừng đúng container đã kiểm ownership và giữ volume/evidence cho review. Phiên G2B này tạo 0 container, network, volume hoặc schema.

Runtime app dùng opt-in `dataflow.database.enabled` và các trường `host`, `port`, `schema`, `server-uuid`, `password`. Username là `df_app`; host/port cố định theo P03 và connection được kiểm server UUID, schema và account trước khi sử dụng. Cấu hình mặc định vẫn bootstrap không DB. Cơ chế Flyway chỉ gọi tường minh bằng account riêng, không migration khi app khởi động.

[Báo cáo G2B](../docs/04-implementation-evidence/G2B/G2B_DATABASE_MIGRATIONS_AND_PERSISTENCE_REPORT.md) và [bằng chứng quyết định runtime](../docs/04-implementation-evidence/G2B/VERIFICATION.md).

## MySQL G2B Runtime · 25/12/2026

**DataFlow MySQL isolation MYSQL_VERIFIED; G2B PASS trong phạm vi T003–005.** Kết quả này cập nhật blocker RAM ngày 24/12, giữ các phần cũ làm lịch sử. [Evidence G2B hiện hành](../docs/04-implementation-evidence/G2B/VERIFICATION.md#g2b-runtime-resume--25122026). NiFi prerequisite và 30 ACK runtime cases đã PASS trong [G1B](../docs/04-implementation-evidence/G1B/VERIFICATION.md#g1b-fix02-invokehttp-descriptor-fix-verification); NiFi giữ trạng thái dừng khi kiểm DB.

| Tài nguyên | Hiện trạng đã xác minh |
|---|---|
| Project/service | `utb-dataflow-g2b-2026-12-25t10-54-46-830z-0c88ca` / `df-mysql` |
| Container | `fd2ec2b4e07969a3de353201deed067dfe139ee081fb9855db823d59fb5aa25f`; hiện exited 0, OOM=false, restart=0 |
| Image | Cache mysql:8.4 Linux amd64, actual server 8.4.10; OCI index c831a0f11348…, platform image ef9038553b7e… |
| Client endpoint | 127.0.0.1:13308; fallback 13318 chỉ dành cho preflight/phương án riêng được xác minh |
| Server UUID/schema | `a7ad8aab-0051-11f2-9c22-92529aaffab5` / `utb_dataflow_demo` |
| Network | `utb-dataflow-g2b-2026-12-25t10-54-46-830z-0c88ca_df-db`, Internal=true, 0 endpoint sau stop |
| Volume | `utb-dataflow-g2b-2026-12-25t10-54-46-830z-0c88ca_df-db`, tạo riêng DataFlow, giữ lại schema qua V3 |
| Database | 11 bảng nghiệp vụ + Flyway history 3 migrations success; 11 bảng nghiệp vụ 0 dòng sau rollback |
| Limits | MySQL cap 1 GiB, CPU 1, buffer pool 128 MiB, max connections 20 |
| Accounts | df_migrator chỉ quản trị schema DataFlow; df_app SELECT/INSERT theo 11 bảng và UPDATE state/version/updated_at của source_connection |
| Transport | Server require_secure_transport=ON, accounts REQUIRE SSL; JDBC TLS_AES_256_GCM_SHA384 |
| Storage/cleanup | Credential test synthetic lưu bảo vệ DPAPI trong vùng ignored; plaintext mount file đã dọn sau stop; không xóa volume hoặc schema |

Loopback endpoint được cung cấp bằng byte relay qua đúng container do native publish trong internal network chưa hoạt động. Không mở host network hoặc public listener. UUID/schema/account guard được kiểm trên mỗi JDBC connection; sslMode=REQUIRED không phải CA/hostname verification. Relay đã đóng cuối lượt. Khi resume cần kiểm lại ownership, resource budget và khôi phục đúng credential synthetic riêng bằng cơ chế bảo vệ cục bộ; không lấy credential hoặc tài nguyên từ AI. Backend DB opt-in vẫn tắt mặc định.

Một container/network/volume/schema được tạo mới, cùng container được dùng hai lượt để sửa fixture, không recreate/reset/drop/repair. Hai lần đều giữ Windows reserve 20%; cgroup không OOM/swap, shutdown exit 0. Cổng 8080/13308/13318/18443/18444 không listener ở lần kiểm cuối. Năm container AI giữ metadata và trạng thái stopped; không thao tác dữ liệu hoặc source AI.

Gate 0 vẫn PARTIAL: chưa có toàn bộ runtime boundary proof của UTBridora demo và hệ tích hợp. G2B PASS không đồng nghĩa full Gate B hoặc G2 hoàn tất. G2C/ledger fence/retention và G3 chưa bắt đầu. CurrentServiceGrants vẫn fail-closed; contract credential_ref với clientId/credentialId cần chốt trước provider runtime.

## MySQL G2C · Ledger fence và orphan cleanup · 25/12/2026

**G2C/T006–008 PASS trong phạm vi prerequisite adapters và probes; G3 NOT_STARTED.** Mục này cập nhật trạng thái G2C chưa bắt đầu của mục G2B phía trên, giữ phần cũ làm lịch sử. [Báo cáo G2C](../docs/04-implementation-evidence/G2C/G2C_LEDGER_RETENTION_AND_REGRESSION_REPORT.md), [verification](../docs/04-implementation-evidence/G2C/VERIFICATION.md).

| Tài nguyên | Ownership / trạng thái cuối |
|---|---|
| Native probe1 | Project utb-dataflow-g2c-ledger-2026-12-25t11-37-23-186z-d6f5cc; migrate74 thành công nhưng assertion sai71; giữ stopped/evidence |
| Native probe2 | Project utb-dataflow-g2c-ledger-2026-12-25t11-40-29-841z-b12db4; SQL-only selection bị dừng vì thiếu3 Java migrations; giữ partial schema/stopped |
| Native probe3 chốt | Project utb-dataflow-g2c-ledger-2026-12-25t11-43-39-529z-d8055c; service utb-demo-mysql; container bee17e37528896412aa42bd83e2fd0c073dd3fd93e18648200c85d41378cf2e1 |
| Native schema/UUID | utbridora_df_demo / 7b58ec89-0058-11f2-96c2-424206807414; 74 native migrations=71SQL+3Java quaV75; test-only df_g2c_probe_effects |
| Native endpoint/accounts | Loopback13309, fallback13319; df_migrator schema riêng; df_utb_probe chỉ users/test effects/operation_records; df_utb_observer PROCESS +SELECT performance_schema/own ledger cho lock proof |
| DataFlow DB reuse | Đúng G2B fd2ec2b4e07969a3de353201deed067dfe139ee081fb9855db823d59fb5aa25f; UUID a7ad8aab-0051-11f2-9c22-92529aaffab5; schema utb_dataflow_demo quaV3; client13308 |
| Cleanup grants | df_cleanup_operator SELECT11bảng +INSERT audit_log; df_cleanup_reader SELECT11bảng, không INSERT audit; cảhai không UPDATE/DELETE/DDL/GRANT OPTION; REQUIRE SSL |
| Networks/volumes | Mỗi native project có riêng `<project>_df-db`, Internal=true và named volume riêng. DataFlow dùng lại project G2B. Cuối cùng4DBnetworks không endpoint;4volumes giữ lại |
| Limits/transport | Chạy tuần tự từng MySQL, cap1GiB/CPU1/buffer128MiB/maxconn20; TLS JDBC qua loopback byte relay vào đúng owned container; không public bind/host network |
| Stop | Cả4MySQL exited0/OOMfalse/restart0; NiFi stopped; relay đóng, Java helper0; không xóa resource hoặc reset schema |

Native chốt có7runtime methods PASS (fresh migration1 +fence6) và41unit/contract regression PASS. Retention chốt `2026-12-25T12-11-39-075Z-200ac3`:10MySQL cases PASS, backend76tests với75PASS/1symlinkSKIP; junction và cross-JVM lease PASS. Shared ROOT/run FOR SHARE locks được NOWAIT3572 chứng minh chặn publisher, không mở quyền metadata UPDATE. Audit dùng actor_type SERVICE theo V3. Test clock sau creation/mtime8ngày; chỉ xóa raw synthetic trong target do test sở hữu, không xóa raw/inbox kế thừa.

DataFlow DB hiện giữ37source_connection,8ingestion_batch,3source_record,6snapshot,3receipt,1audit,3report_sync;4bảng nghiệp vụ còn lại0dòng. Đây là tổng synthetic fixtures của cả các lượt G2C, không phải dữ liệu production hoặc test count. Flyway3history/checksums giữ nguyên, không metadata DELETE/clean/repair/drop. Không chạy runner G2B zero-row trên volume này; không xóa fixture để thỏa điều kiện cũ.

RAM screening riêng MySQL yêu cầu5.248.906.854,4byte với reserve host20%, không dùng ngưỡng NiFi để thay thế. Native final minimum4.498.587.648byte/cgroup peak606.048.256byte; retention final minimum4.769.849.344byte/peak488.226.816byte, không OOM/swap/guard. Không suy thành benchmark integrated stack. Năm AI containers và mount references giữ nguyên stopped; không HTTP8080, restartDocker/WSL hoặc truy cập AIworktree/env/DB. Cổng8080/13308/13309/13318/13319/18443/18444 không listener cuối lượt.

Tổng G2C tạo3nativecontainers/3internalnetworks/3volumes/3schemas, reuse1DataFlowDB; không thay Compose gốc, native migrations, DataFlowV1–V3 hoặc grants df_app. Plaintext synthetic root mount đã dọn sau stop; protected local backups giữ để controlled resume. Gate0 PARTIAL vì integrated gateway/current-authority/runtime chưa đủ; full GateA/B–E NOT_RUN. CurrentServiceGrants vẫn fail-closed; không biến diagnostic grants thành quyền runtime production.

