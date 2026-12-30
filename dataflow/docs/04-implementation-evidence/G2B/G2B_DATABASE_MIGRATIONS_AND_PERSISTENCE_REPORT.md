# G2B · Database DataFlow độc lập, migration và scoped persistence

**G2B PASS trong phạm vi DF-G2-T003–005.** Xem [kết quả runtime ngày 25/12/2026](#g2b-runtime-resume--25122026). Các mục ngày 24/12 bên dưới giữ lịch sử source/offline và blocker khi đó. [Chi tiết phép kiểm](VERIFICATION.md#g2b-runtime-resume--25122026).

## Phạm vi và dependency

Chủ dự án cấp quyền G2B cho DF-G2-T003, T004 và T005 với baseline 6 giờ, trước G1B-FIX02. G2A/T002 đã PASS trong phạm vi unit/contract và là dependency trực tiếp của T003. T004 phụ thuộc T003, T005 phụ thuộc T004. Dependency DF-G1-T005 của G3 vẫn trong P09.

Workspace `D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow`, branch `feature/utb-dataflow`, HEAD `e5b2cc25ab62a050882fee15291412c9a5ab6f0f`. Ngày 24/12/2026 (+07:00). ARCH-B2 + AUTH-D, DF-DEC-001–012, C01–C03, 82 task, 100 cạnh, 44 yêu cầu P0, 82 ca P0, 108 test roots, 187 core variants, 164 giờ estimate và target 100 giờ giữ nguyên qua đối chiếu. Actual effort **UNKNOWN**.

Các căn cứ đã kiểm gồm P00–P04, P08–P11, S01/S03/S05–S08/S10–S11/S13–S15, Compose, isolation và evidence G1A/G1B/G2A. [P01 corrections](../../03-implementation-plan/01_G04B_FINAL_CORRECTIONS.md), [P04](../../03-implementation-plan/04_BACKEND_DATABASE_AND_API_PLAN.md), [P09](../../03-implementation-plan/09_IMPLEMENTATION_BACKLOG_AND_DEPENDENCIES.md), [S08](../../02-specification/08_DATABASE_ERD_AND_DATA_DICTIONARY.md), [G2A](../G2A/G2A_SERVICE_AUTHENTICATION_AND_SCOPE_REPORT.md).

## Runtime và quyền sở hữu

| Thuộc tính | Kết quả |
|---|---|
| Host preflight | 12 CPU, RAM tổng 16.849.293.312 byte, khả dụng 1.633.181.696 byte (1,52 GiB), Windows load 90%, D: còn 181.732.974.592 byte lúc 21:34:51. |
| MySQL image | Cache `mysql:8.4`, Linux amd64, ID `sha256:c831a0f11348d402b43d77453e17d770be2eef356615a2823fe0f5a0d6c8b9af`, repo digest cùng SHA, engine 29.5.3. Phiên bản server chi tiết NOT_RUN. |
| Target dự kiến | Instance DataFlow riêng, 127.0.0.1:13308 hoặc 13318, schema `utb_dataflow_demo`, project suffix G2B nếu cần tránh trùng. Các cổng được kiểm listener trước phiên. |
| Compose | Chỉ `df-mysql` và secret tham chiếu riêng của nó thay đổi. Giới hạn 1 GiB, 1 CPU, InnoDB buffer pool 128 MiB, 20 connections. Đã bỏ provision `df_app` qua MYSQL_USER để tránh quyền mặc định toàn schema. Config model trước/sau khớp với NiFi, UTBridora demo MySQL, network và volume. |
| Headroom | 20% RAM host cần giữ khoảng 3,14 GiB theo NFR-009. Cộng 1 GiB MySQL, khoảng 0,5 GiB dự trù JVM test và 0,25 GiB phụ phí host/Docker cho thấy cần khoảng 4,89 GiB khả dụng trước probe. Các sample thấp hơn mức này. |
| Tạo/dừng/giữ | Phiên G2B tạo 0 container, network, volume hoặc schema. Image được kiểm kê sẵn có. MySQL runtime **BLOCKED**. |

Guard JDBC chỉ nhận host 127.0.0.1, cổng 13308/13318 và schema được duyệt; kiểm UUID server, current schema, account và port phía server trước giao connection. Kết nối JDBC yêu cầu SSL. Mặc định không đăng ký DataSource. Cấu hình `SPRING_DATASOURCE_*` không chọn được target cho lớp này. Runtime dùng `df_app`, migration dùng `df_migrator` khi được provision trên instance mới. `migrateFresh()` gọi tường minh, kiểm schema rỗng, không `clean`, `repair` hoặc baseline. [Isolation và provisioning boundary](../../../runtime/isolation-plan.md).

## Matrix schema và lớp thực thi

| DF-DB | Bảng / migration | SQL kiểm tĩnh | Repository hoặc transaction sau |
|---|---|---|---|
| 001 | source_connection / V1 | ROOT duy nhất case/week, một child mỗi kind/scope, FK parent cùng scope/week/subject/case/term/org, phiên bản và kind checks. | Current case/connection authority riêng với client grant. CAS revoke ROOT có expected version. |
| 002 | source_identity / V1 | FK child cùng scope và canonical subject. UQ mapping version, một alias active bằng generated key. | Query alias đúng scope/connection, chỉ khi child/ROOT active. Bump mapping/candidate version và retire/append thuộc TX mapping. |
| 003 | ingestion_batch / V1 | UQ scope/connection/generation và generation_no. FK child/week, self replay scoped. CHECK counters, EOF/manifest/chunks và local COMPLETE. | Latest COMPLETE sắp generation_no giảm dần. Server cấp số dưới ROOT lock. Đủ receipts, ordinal ranges và COMPLETE0 cần TX. |
| 004 | source_record / V2 | Scoped connection/run/generation và self FK. Một RAW mỗi run, UQ version theo payload, occurrence theo raw/ordinal. CSV line hoặc JSON pointer, shape theo kind. | Referenced row kind, locator semantics, native payload và finalize OCCURRENCE một lần thuộc parser/ingest. |
| 005 | processing_result / V2 | Exactly-one scoped target, UQ result/signature, JSON arrays. Version bất biến, không có mutable selection flag. | Kiểm kind nguồn tham chiếu, selection và kết quả nghiệp vụ sau. |
| 006 | work_item / V2 | FK ROOT/week, UQ work_ref/scope/week, state/CAS columns. | Projection cache giữ riêng với selection authority. Work update chỉ sau ROOT và sorted locks trong business TX. |
| 007 | work_evidence / V2 | Work/result FK cùng scope, work_id NN, UQ link history và generated active-result. | Một primary active link được giới hạn vật lý. Chọn evidence, kiểm result hợp lệ và retire/add atomic sau. |
| 008 | confirmed_weekly_snapshot / V2 | ROOT/week FK, UQ confirmation và snapshot version. DECISION_ONLY projection SQL NULL, selected arrays rỗng. REPORT_READY có projection và selected evidence. | Typed vectors, selected UUIDs và projection read-only. Decision/manifest validation và cấm handoff decision-only trong nghiệp vụ sau. |
| 009 | ingest_receipt / V3 | UQ scope/connection/run/chunk_seq, hash tách key. PREPARE seq −1 vs CHUNK seq 0–9, scoped RAW ref, JSON chunk shape. | Lookup immutable theo full scope, không lấy receipt lock sớm. F02 binding/replay-before-state/atomic effects thuộc G3. |
| 010 | audit_log / V3 | UQ event_key, indexes scope/correlation/resource, append-only version, SYSTEM denied không có connection FK bắt buộc. | Service tạo sanitized audit event và effect TX sau. Không ghi audit giả. |
| 011 | report_sync / V3 | Snapshot scoped version, parent scoped COMMAND, UQ scope/key, generated command identity và canonical binding. SYNC_FAILURE C/R, stage, attempt và effect outcome. | Repo query command và observation metadata theo scope. Không update history, lifecycle writer/recovery thuộc phase sau. |

Các migration dùng MySQL InnoDB, utf8mb4 binary collation cho identifiers nghiệp vụ, ASCII binary cho UUID/scope/hash, UTC DATETIME(6) và native JSON. DDL gồm exactly 11 bảng nghiệp vụ, 20 scoped FK, 35 unique keys ngoài PK, 28 CHECK và 6 generated keys. Test tĩnh kiểm đích UQ của FK, kiểm thứ tự và profile kind/nullability. Quy tắc effective/check timing, typed nội dung lồng nhau và lock isolation cần MySQL hoặc business TX. [MySQL 8.4 CHECK](https://dev.mysql.com/doc/refman/8.4/en/create-table-check-constraints.html), [MySQL 8.4 FK](https://dev.mysql.com/doc/refman/8.4/en/create-table-foreign-keys.html).

MANIFEST_CHECK là read-only và không có receipt kind mới. COMPLETE0 có local guard cho zero counters, EOF và manifest. Bằng chứng đủ PREPARE/no CHUNK chỉ có thể chốt trong transaction sau. JSON lưu trữ ≤4 KiB là guard về storage representation, niềm tin về wire ACK 4096/4097 vẫn thuộc Gate A.

## CurrentServiceGrants

Port và fail-closed G2A được giữ. `source_connection.state` và alias identity chỉ chứng minh dữ liệu binding trong scope; không thay thế principal grant hoặc current authority tại UTBridora. S06/S08 ghi `credential_ref` là config alias mà chưa chốt quan hệ với `clientId` hay `credentialId` trong G2A. Cần quyết định kiểu binding và quy tắc thu hồi tương ứng trước khi nối provider runtime. Không thêm grant table hoặc lưu secret trong schema.

## Nghiệm thu G2B

| Task ID | Acceptance criteria | Implementation status | Test status | Expected result | Actual result | Evidence path | Limitations |
|---|---|---|---|---|---|---|---|
| DF-G2-T003 | V1 đúng 001–003, scope, alias, generation và repo | SOURCE_IMPLEMENTED, STATIC_VERIFIED | UNIT_VERIFIED subset, MYSQL BLOCKED | Đúng 3 bảng, bind parameter, scoped reads và CAS | Offline structural/contract kiểm được V1, identity target và simulated CAS | [Verification](VERIFICATION.md) | Fresh migrations, duplicate key và permission thật NOT_RUN. |
| DF-G2-T004 | V2 đúng 004–008, scoped FK, exactly one target, snapshot hai kinds | SOURCE_IMPLEMENTED, STATIC_VERIFIED | CONTRACT_VERIFIED subset, MYSQL BLOCKED | 5 bảng, không cross-scope, projection DECISION_ONLY SQL NULL | Cấu trúc scope/kind và snapshot/typed JSON checks offline | [Verification](VERIFICATION.md) | MySQL CHECK semantics và immutable account grants NOT_RUN. |
| DF-G2-T005 | V3 đúng 009–011, receipt/audit/sync binding | SOURCE_IMPLEMENTED, STATIC_VERIFIED | CONTRACT_VERIFIED subset, MYSQL BLOCKED | 3 bảng, key không chứa hash, fail anchor rõ, không MANIFEST_CHECK receipt | Lookup scoped và static matrix. Không cấp quyền business mới | [Verification](VERIFICATION.md) | Aggregate counters/receipts, rollback MySQL, DB effects và replay đầy đủ NOT_RUN. |

Điều kiện chốt còn lại là headroom phù hợp, identity/role của MySQL DataFlow mới, apply/validate/no-replay V1–V3 và negative tests trên MySQL 8.4. Đã chuẩn bị `DataflowG2BMySqlIT` opt-in. G2 chưa PASS vì G2C chưa chạy. G1B/G1/Gate 0 vẫn PARTIAL. Gate A–E NOT_RUN.

## G2B Runtime Resume · 25/12/2026

**G2B PASS trong phạm vi DF-G2-T003–005.** Đã khép phần MySQL runtime từng bị RAM chặn. Source SQL và production persistence giữ nguyên, bổ sung bằng chứng runtime trên instance DataFlow riêng. Lượt nghiệm thu gồm **2 runtime test methods PASS + 59 offline tests PASS**; một lỗi fixture ở lượt đầu đã sửa và giữ nguyên lịch sử failure.

| Nội dung | Kết quả hiện hành |
|---|---|
| MySQL | 8.4.10, Linux amd64, image cache cùng repo digest đã duyệt |
| V1→V3 | Apply 3 migrations, validate PASS, migrate lại 0 |
| Schema | 11 bảng nghiệp vụ + Flyway history; 20 FK, 35 UQ ngoài PK, 28 CHECK, 6 generated expressions |
| Negative SQL | 17 ca qua, gồm 10 duplicate, 2 cross-binding FK và 5 CHECK rejections |
| Scoped persistence | Năm repo kiểm trên MySQL, cross-scope empty, CAS stale bị từ chối |
| Snapshot và target guard | DECISION_ONLY SQL NULL; immutable UPDATE deny; UUID sai bị từ chối 08004 |
| Fixture cleanup | 11 bảng nghiệp vụ đều 0 dòng sau rollback, history V1–V3 giữ lại |
| SQL accounts/TLS | Migrator riêng; df_app quyền theo bảng và 3 cột CAS; TLS_AES_256_GCM_SHA384 |

Project `utb-dataflow-g2b-2026-12-25t10-54-46-830z-0c88ca`, container `fd2ec2b4e07969a3de353201deed067dfe139ee081fb9855db823d59fb5aa25f`, loopback client 127.0.0.1:13308 và schema `utb_dataflow_demo`. Server UUID `a7ad8aab-0051-11f2-9c22-92529aaffab5`. Network internal và volume riêng cùng suffix `_df-db`. Native Docker publish còn giới hạn nên dùng byte relay vào đúng container, giữ JDBC TLS end-to-end và UUID guard. Không kết nối DB AI hoặc native UTBridora.

Preflight ban đầu phân biệt lại OCI index c831 với platform image ef903; không đổi image. Lỗi fixture FK ban đầu do trùng JOURNAL kind trước khi kiểm FK. Đã dùng kind TASK chưa tồn tại, ordinal/signature không trùng cho các ca cần cô lập ràng buộc, giữ nguyên expected error codes. Fresh migrations đã PASS nên lượt retry xác minh đúng UUID và bảng rỗng rồi reuse container, không reset/recreate/drop/repair.

RAM tính riêng cho MySQL + JVM, cần khoảng **4,888 GiB** trước start để giữ reserve Windows 20%. Hai lượt trước start có **6,401 / 6,188 GiB**, mẫu thấp nhất toàn bộ runtime **5,356 GiB**. Không có OOM/swap hoặc resource guard. MySQL cap 1 GiB/1 CPU, buffer pool 128 MiB. Cgroup peak cao nhất 606.674.944 byte. Không suy kết quả này thành benchmark stack đầy đủ.

Chỉ sửa một source test, hai hồ sơ G2B và isolation plan; SQL V1–V3, application source và Compose gốc giữ nguyên. Runtime helper/log/JSON/Surefire nằm trong target ignored. Năm container AI giữ metadata và trạng thái stopped; NiFi không chạy. MySQL đã dừng exit 0, restart 0, không listener ở các cổng đã kiểm. Giữ đúng 1 container/1 network/1 volume/1 schema đã tạo, dọn plaintext credential tạm và giữ bản DPAPI riêng.

| Hạng mục | Trạng thái |
|---|---|
| DF-G2-T003 / T004 / T005 | **PASS**, MYSQL_VERIFIED theo phạm vi |
| G2B | **PASS** |
| G2 | **PARTIAL**, G2C chưa thực hiện |
| Gate 0 | **PARTIAL**, chưa đủ toàn bộ environment/integration boundary proof |
| Gate A prerequisite / full A / B–E | PASS trong NiFi standalone scope / NOT_RUN / NOT_RUN |
| G2C / G3 | **NOT_STARTED** |

CurrentServiceGrants vẫn fail-closed, chưa quyết định credential_ref gắn clientId hay credentialId. Full receipt/replay/concurrency, ledger fence, raw retention, nested JSON business validation và API-009/API-010 transaction chưa nằm trong kết quả này. Actual effort UNKNOWN; baseline 82 task/100 cạnh/164 giờ estimate/100 giờ target giữ nguyên.

[Chi tiết ba lượt, schema/constraint matrix, Maven và safety](VERIFICATION.md#g2b-runtime-resume--25122026). Dừng sau G2B; bước kế tiếp là G2C/DF-G2-T006 khi có chỉ thị, chưa tự triển khai.

