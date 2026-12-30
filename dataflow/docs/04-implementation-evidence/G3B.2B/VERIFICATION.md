# G3B.2B — Verification

**PARTIAL; tầng 05 BLOCKED_INSUFFICIENT_RAM.** [Báo cáo](G3B2B_NIFI_BACKEND_MYSQL_INTEGRATION_REPORT.md). Run mới `g3b2b-20261228T085848196Z-b181fea9`, ngày 28/12/2026 (+07:00). Tầng 01–04 PASS trong phạm vi riêng, chưa có E2E. Không cộng 246 ca G3B.2A, G3A/G3B.1, attempts, replay hoặc readiness thành test mới. Lịch sử dưới đây giữ nguyên; bảng AC phản ánh kết quả cuối.

## 1. AC → kiểm chứng → evidence → giới hạn

| ID | Acceptance / phép thử | Evidence dự kiến / hiện có | Giới hạn hiện tại |
|---|---|---|---|
|B2B-AC01|Workspace/hash/ownership/image/isolation|B2B-E01/E02/E11|PASS_SCOPED: 347 inherited hashes, 72 protected container; không đọc protected contents |
|B2B-AC02|Offline build/contract/regression|B2B-E03|PASS_SCOPED: final 198/198, 0 fail/error/skip; không SQL/HTTP claim từ offline |
|B2B-AC03|Fresh MySQL V1–V3/roles/observer/TLS|B2B-E04|PASS_SCOPED: fresh UUID/schema, migration no-op, constraints và rights; JDBC encryption chưa VERIFY_IDENTITY |
|B2B-AC04|HTTPS API009/010/current grants/receipt/rollback|B2B-E05/E06|PASS_SCOPED ở API client/service SQL; 18 ca/66 request; chưa request từ NiFi |
|B2B-AC05|18 processors/10 types/2 PG/4 CS/48 internal + 8 bridge links|B2B-E07/E08|PASS_SCOPED: VALID/STOPPED, thêm 4 terminal = 60 connections; supported roundtrip; chưa nạp FlowFile |
|B2B-AC06|S10 Journal11+Tasks9;6requests/4receipts/20occurrences|B2B-E05/E06; tầng 05 chưa chạy|PARTIAL: đủ API/SQL subset, producer/two-PG/provenance NOT_RUN |
|B2B-AC07|0/20/21/200/201,size/Unicode/native/manifest negatives|B2B-E05/E06|PARTIAL: API client thật đạt, real pipeline NOT_RUN |
|B2B-AC08|C-F04-08/09/14|B2B-E06/E10|PARTIAL: 08/09 NOT_RUN; 14 API-only PASS, producer/NiFi 409 NOT_RUN |
|B2B-AC09|ACK-loss/retry/max3/no409429/authorization/rollback|B2B-E05/E06/E10|PARTIAL: authorization và service SQL rollback đạt; ACK-loss/retry xuyên NiFi NOT_RUN |
|B2B-AC10|Cleanup/preservation/QA/secret scan|B2B-E09/E11/E12|PASS_SCOPED: owned stopped, metadata/ports/hash/QA; không DB-content equality claim |

## 2. Attempts và kết quả thực

Docker/CIM default sandbox bị Access denied; tool-approved read-only execution thành công, không thay Windowspermissions. Image guard ban đầu so nhầm OCIindex vớiplatformID;failclosed trước tạo tài nguyên; sửa phân biệt đủ hai lớp theo evidence G2B và cached platform descriptor.

Offline attempt01:195tests,194PASS/1FAIL. Lỗi `leaseIsRespectedByAnotherJvm`: Maven được gọi từ root với `-f` nên helper child tính `target/classes` sai. Không bỏ test hoặc nới assertion. Giữ nguyên `offline-module`, log/XML attempt01. Unit tests tạo UUID directories mới dưới root `target/g2c-orphan-unit`/`target/g3a-raw-unit` theo user.dir; không đọc/xóa fixture cũ. Launcher tiếp theo phải đặt WorkingDirectory vàuser.dir vào snapshot module mới, mọi fixture/output nằm trong run riêng. Không có DB/NiFi/backend start hoặc business call trong attempt01.

## 3. An toàn và continuation

Hai flow nguyên hash: PG01 `b8fd583e06b34b35e2fad6863b95ef7001b13da5e24767b20a4e6ee9ec3023d9`; PG02 `95530b536aa5bb048f6feb9406ed90b819aed9e4b3cdfae0b4085d78072c5855`. Không GIToverride/reset/checkout/add,AIworktree/Env/log/API/DB,HTTP8080,protectedruntime mutation,HTML hoặc deployment. Parent directories được kiểm reparse. T005–T008 PARTIAL/fullGateA–E NOT_RUN. Kết quả các tầng mới sẽ append cùng runtime/cleanup limits.

## 4. Ma trận API/SQL thật

Mỗi dòng là **một canonical case** của backend lần 02, fixture/scope mới; không có NiFi gửi request. Expected đối chiếu trong runner, actual HTTP/TLS ở E05 và SELECT trước/sau ở E06. Tất cả 18 dòng PASS trong phạm vi API/service SQL. Số request là số thực, không phải số ca độc lập.

| Case | Expected và actual đã đối chiếu | Request nghiệp vụ |
|---|---|---:|
|S10|Journal 11/Tasks 9; 6 request, 2 PREPARE + 2 CHUNK receipts, 20 occurrence, 4 effect audit; cả 2 run COMPLETE |6|
|empty|Hợp lệ 0 record, 0 CHUNK; phân biệt zero-byte; kiểm MANIFEST read-only/replay |3|
|rows20|1 chunk 20, counters/receipt/SQL đúng |4|
|rows21|2 chunk 20+1; sau COMPLETE replay chunk đầu trả historical PARTIAL, snapshot không tăng effect/không lùi state |6|
|rows200|10 chunk × 20, count/ordinal/key/manifest đúng |13|
|rows201|422, không tạo DB effect ngoài setup đã có |1|
|largeRaw|Raw vượt 2 MiB trả 413, không cắt dữ liệu |1|
|zeroByte|422, không nhầm EMPTY hợp lệ |1|
|malformed|422, không đi tiếp ingestion |1|
|unicodeBOM|UTF-8 BOM/Unicode/CSV multiline; locator physical_start_line 2 và 4 |3|
|nativeJSON|Giữ native/null/missing của 3 record |3|
|manifestBad|Variant sai thứ tự/ordinal/count/content 409, run 404/key 400; SQL read-only |7|
|auth|Credential sai 401, connection ngoài configured grant 403; không ghi ngoài scope |2|
|conflict|Cùng generation/bytes 200 replay; khác bytes 409 DF_FILE_VERSION_CONFLICT, không overwrite/effect mới |3|
|rollback|Lỗi thiếu INSERT audit SQL1142 trong service transaction; observer bằng nhau; HTTP CHUNK đúng hồi phục 200 |2|
|largeChunk|Lexical payload CHUNK trên 2 MiB trả 413, no-effect |2|
|revoke|ROOT bị revoke hiện hành khiến replay receipt cached bị từ chối 403 |4|
|alias|Alias/binding hiện hành sai khiến replay receipt cached bị từ chối 403 |4|
|**Tổng**|**18 canonical cases, không cộng readiness/setup/retry**|**66**|

Observations backend lần cuối có 67 entries = 66 business + 1 readiness. Setup backend lần đầu có readiness riêng và dữ liệu scope seed được giữ; không cộng vào tổng PASS trên. `normalize` trong API test client chuẩn bị body đúng hợp đồng để kiểm backend; **không chứng minh ConvertRecord/SplitRecord hoặc body từ PG-01**. Mỗi ca có scope/run/correlation, raw hash, receipts, result/counter/audit được SELECT độc lập, không dùng ACK đơn lẻ làm bằng chứng commit.

S10 phân loại quan sát accepted/duplicate/invalid là Journal 6/2/3, Tasks 6/2/1. Có 20 OCCURRENCE + 12 SOURCE_VERSION + 2 RAW_FILE = 34 source_record, 16 processing_result, 4 effect audit. Không ép phân loại 12/4/4 hoặc gọi đây là kết quả G4. Không cộng 37 receipts/37 audit của toàn schema thử nghiệm thành số của S10.

## 5. Evidence register

Các đường dẫn target dưới đây là artifacts ignored đã lọc; phải giữ cùng checkpoint/hashes khi review hoặc chuyển máy. Source tái lập ở [integration/README](../../../nifi/integration/README.md). Không chia sẻ vùng private TLS hoặc DPAPI backup.

| ID | Artifact | Chứng minh / giới hạn |
|---|---|---|
|B2B-E01|[Source baseline](../../../runtime/target/g3b2b-20261228T085848196Z-b181fea9/source-baseline.json)|Git root/branch/HEAD/status, 347 SHA-256 inherited, AGENTS hash; không AI source access |
|B2B-E02|[Preflight](../../../runtime/target/g3b2b-20261228T085848196Z-b181fea9/preflight.json)|72 protected metadata, passive8080, image index/platform/IPAM/routes/disks/VM; không Env/content |
|B2B-E03|[Final build](../../../runtime/target/g3b2b-20261228T085848196Z-b181fea9/offline-build-03.json), [XML](../../../runtime/target/g3b2b-20261228T085848196Z-b181fea9/offline-module-03/target/surefire-reports)|Fresh snapshot, exit 0, final 198 tests; các attempt trước giữ riêng, không cộng lại |
|B2B-E04|[Schema/observer](../../../runtime/target/g3b2b-20261228T085848196Z-b181fea9/02-schema-and-observer.json), [DB state](../../../runtime/target/g3b2b-20261228T085848196Z-b181fea9/db-state.json)|Fresh MySQL UUID, V1–V3, no-op, FK20/UNIQUE35/CHECK28, grants/JDBC TLS/resources; Unix bootstrap không phải TLS |
|B2B-E05|[Backend identity](../../../runtime/target/g3b2b-20261228T085848196Z-b181fea9/03-backend-ready.json), [HTTP](../../../runtime/target/g3b2b-20261228T085848196Z-b181fea9/03-http-observations-02.json), [cases](../../../runtime/target/g3b2b-20261228T085848196Z-b181fea9/03-api-cases.json)|JAR/HTTPS CA+SAN, real BCrypt/security/current grants, actual API statuses/keys/bodyhash/correlation; không Authorization values |
|B2B-E06|[API summary](../../../runtime/target/g3b2b-20261228T085848196Z-b181fea9/03-summary.json), [S10 SELECT](../../../runtime/target/g3b2b-20261228T085848196Z-b181fea9/03-sql-S10-a1-tasks-complete.json), [schema after](../../../runtime/target/g3b2b-20261228T085848196Z-b181fea9/03-schema-after-api.json)|18 ca/66 business calls; từng `03-sql-*.json` của run có before/after scope. SQL rollback1142 là service-level, không HTTP fault/NiFi proof |
|B2B-E07|[Bridge manifest](../../../runtime/target/g3b2b-20261228T085848196Z-b181fea9/04-bridge-manifest.json), [runtime validation](../../../runtime/target/g3b2b-20261228T085848196Z-b181fea9/04-runtime-validation.json)|18 STOPPED/VALID, 4 services ENABLED, 2 production PG/10types, 8 bridges; không FlowFile |
|B2B-E08|[Supported roundtrip](../../../runtime/target/g3b2b-20261228T085848196Z-b181fea9/04-export-import-proof.json), [publication](../../../runtime/target/g3b2b-20261228T085848196Z-b181fea9/04-published-artifact.json), [flow source](../../../nifi/combined-flow.json)|Sanitized export/import STOPPED, semantic equality, 16 unset parameters, no URL/credential; copy riêng 18 processor/2 PG không chạy |
|B2B-E09|[Live scan API](../../../runtime/target/g3b2b-20261228T085848196Z-b181fea9/03-live-secret-scan.json), [live scan NiFi](../../../runtime/target/g3b2b-20261228T085848196Z-b181fea9/04-live-secret-scan.json), [final scan](../../../runtime/target/g3b2b-20261228T085848196Z-b181fea9/final-secret-scan.json)|Exact operational values/fragments và patterns trong phạm vi khai báo; không decrypt private repositories hoặc secret cũ |
|B2B-E10|[Budget](../../../runtime/target/g3b2b-20261228T085848196Z-b181fea9/05-budget-inputs.json), [screening](../../../runtime/target/g3b2b-20261228T085848196Z-b181fea9/screen-05-full-stack-minimum.json), [decision](../../../runtime/target/g3b2b-20261228T085848196Z-b181fea9/05-start-decision.json)|17 mẫu fresh physical/QPC, required 8.201.696.871 byte, thiếu RAM; full stack không start |
|B2B-E11|[Final safety](../../../runtime/target/g3b2b-20261228T085848196Z-b181fea9/final-safety.json), [backend stop](../../../runtime/target/g3b2b-20261228T085848196Z-b181fea9/03-backend-stop.json), [NiFi state](../../../runtime/target/g3b2b-20261228T085848196Z-b181fea9/nifi-state.json)|Owned stop0/OOMfalse/restart0, 72 protected metadata/passive8080 equal, own sockets closed; giữ 6 volumes, không DB-content equality |
|B2B-E12|[Final QA](../../../runtime/target/g3b2b-20261228T085848196Z-b181fea9/final-qa.json), [checkpoint](../../../runtime/target/g3b2b-20261228T085848196Z-b181fea9/checkpoint.json)|Git/hash/changed-file manifest, UTF8/links/syntax/XML/secret-scan status; không Git mutation hoặc E2E claim |

## 6. Runtime graph và tài nguyên

Flow ghép có đúng 8 bridge ports theo prompt, 48 internal + 8 bridge + 4 terminal = 60 connections. Hai ERROR giữ queue riêng; diagnostic/collector nằm ngoài production inventory. 18 production processor và bản sao import 18 processor đều STOPPED; 4 production services ENABLED. **Không có file producer được publish, không ListFile running, không request nghiệp vụ hoặc NiFi provenance trong tầng 04.** Không gọi graph xanh là E2E PASS. SHA hai flow gốc giữ nguyên; combined source SHA-256 `4e32a19c5e6caa58be5ac18b1c291a2f78696a5fd682369748df3df8628b633f`.

RAM trước các start đã screen theo tầng bằng ba mẫu fresh/QPC cách ≥10s và mẫu thứ tư, rồi kiểm ngay trước start. Tầng 05 có 17 mẫu/175 giây: total 16.849.293.312 byte, required 8.201.696.871 byte, cuối available 5.928.534.016 byte, thiếu **2.273.162.855 byte / 2.167,857 MiB**. Không có chuỗi ba mẫu đủ và không start stack. Reserve20% + NiFi2GiB/MySQL1GiB/Spring process0,75GiB/helper≥0,75GiB không hạ; không cộng VM vào host hoặc trừ hai lần used memory. Trial cap nhỏ hơn NOT_RUN.

MySQL peak 610.480.128 byte; backend peak Working Set 201.994.240 byte; NiFi cgroup peak 2.147.504.128 byte với max events 5.758 và throttling/reclaim, OOM/swap0 trong mẫu. NiFi đã chạm cap2GiB dù không OOM. Host minima 5.685.809.152 byte ở DB/backend và 4.421.599.232 byte ở NiFi riêng, trên reserve20%. Không kết luận không host paging hoặc đủ RAM chạy đồng thời/NFR-009 PASS. CPU totals/time series nằm trong E04/E11, không lấy throttled time làm host CPU usage.

## 7. Lịch sử bổ sung và điểm dừng

Sau lỗi attempt01 đã sửa launcher WorkingDirectory/user.dir, giữ assertion: attempt02 195 PASS; bản cuối thêm 3 lifecycle tests, **198 PASS/0fail/0error/0skip**, JAR được dùng ở runtime. Không đếm XML attempts nhiều lần.

Backend callback lỗi `res.socket` sau response-end được sửa bằng capture metadata trước, Promise rejection và cleanup; setup cũ giữ nguyên. JAR đầu đóng theo EOF, **không biết exit code**; controller xác minh process/socket đã đóng rồi dừng đúng DB mới. Resume DB chỉ VALIDATED/no-op, giữ fixture/raw cũ và tạo scope/raw root mới cho API matrix. Backend cuối graceful stop0, DB stop sau backend. NiFi guard `created` thiếu NetworkID live được sửa bằng kiểm network resource/NetworkMode độc lập trước start và đòi live ID khi running; chỉ certified never-started resume, không nới guard cho namespace khác. Chi tiết ở report mục 5, log/checkpoints cũ giữ nguyên.

Source thêm 2 Java lifecycle/test, 15 file integration (gồm README), combined JSON và 2 báo cáo, **20 file mới**; 347 inherited files không đổi. Lifecycle mặc định tắt, không endpoint/security/schema thay đổi. Đã kiểm build/syntax/links/hash/secret theo E12, không lấy offline model thay runtime. Cả 2 container B đã stop0, 1 internal network và 6 volume giữ nguyên; helper/relay kết thúc, own listeners đóng. 72 protected metadata và passive8080 trước/sau khớp. Không truy vấn protected DB hoặc kết luận DB contents bất biến từ metadata.

Final QA ban đầu không giải mã được backup mới bằng DPAPI trong default sandbox (`Key not valid for use in specified state`), nên không ghi PASS ở lần đó; giữ `final-qa-failure.json`. Scan lại qua cơ chế tool đã cấp quyền trong đúng tài khoản Windows tạo backup của run: PASS, không in/lưu secret hoặc thay OS/cryptographic protections. Chỉ đọc backup mới của B, không mở credential cũ/AI. Kiểm tra static cuối được ghi riêng sau bước này.

**T005–T008 PARTIAL; Gate0 PARTIAL; full A/B/C/D/E NOT_RUN.** F04-08/09 NOT_RUN; F04-14 API subset PASS/NiFi409 NOT_RUN. Full two-PG producer/commit/restart/ACK-loss/retry/fault matrix còn thiếu vì tầng05 chưa chạy, và full orchestrator/relay entry point còn cần hoàn thiện. Không tự nâng Gate A hoặc chuyển G3B.2C/G3B.3/G4/G6/G9/P1/PRE01/Dashboard. Dừng G3B.2B với kết quả PARTIAL.

## 8. FIX01 — source checkpoint PARTIAL

Ngày28/12/2026 (+07:00), evidence mới `dataflow/runtime/target/g3b2b-fix01-20261228/`. History và artifacts run B cũ giữ nguyên. 7 file mới `tier05*.mjs`, append3Markdown, không sửa application/flow/runner cũ. Chưa hoàn thành toàn bộ FIX01; không ghi PASS cho phạm vi code còn thiếu.

| Kiểm chứng | Kết quả / giới hạn |
|---|---|
|Offline Node unit/contract|25/25 PASS,0fail/skip; `offline-tests.tap`. Adapter giả trong orchestration tests chỉ kiểm sequencing/cleanup, không thay real adapter/runtime |
|Dry-run/config|PASS_OFFLINE_PLAN_ONLY. Trả explicit `PARTIAL_RUNTIME_ADAPTERS_AND_CASE_DRIVERS_REQUIRED`; không mở secret hoặc gọi Docker |
|Ownership/current metadata|`metadata-preflight.json`: exact2owned còn exited0, image/mount/network/caps/project đúng;72protected/passive8080 equal. Không là proof giải mã/restart encrypted flow |
|Policy/SQL assertions|No-effect, receipt counts, COMPLETE/counters, retry tối đa3, 409/429 không retry; inventory20case. Không có receipt mới hoặc business effect trong FIX01 |
|HTTPS relay|SOURCE_IMPLEMENTED, kiểm port allowlist/reject8080; upstream rejectUnauthorized=true/CA/SAN. Chưa test TLS/network mới; fault callback chỉ interface, chưa commit-proof driver |
|Retained session primitives|SOURCE_PARTIAL/SYNTAX_VERIFIED; VALIDATED only, không FRESH/provision/reset. Khôi phục storage runtime chưa kiểm; chưa wiring toàn orchestrator |
|RAM|Current8.201.696.871bytes; candidate7.664.825.959bytes NOT_RUNTIME_VALIDATED. Không measured optimization, không cap change |
|Thiếu source|Runtime wiring + resource monitor; reverse tunnel; NiFi binding/client; producer/queue/provenance; từng fault/restart/revoke case driver và interrupted-case resume |
|Task/gate|FIX01 PARTIAL/NOT_READY_FOR_FIX02; G3B.2B PARTIAL; T005–T008PARTIAL/fullA–ENOT_RUN |

Không start dịch vụ, không đổi container/volume/schema/credential/flow của run B hoặc hệ thống khác. Không đọc backup hoặc nội dung AI. Files baseline/hash/status, syntax/UTF8/links và scope scan được lưu `final-qa.json`; đây là QA nguồn, không runtime test. Kết quả RAM cũ không dùng làm screening cho lần start tương lai.

## 9. FIX01 tiếp tục — kết quả mới nhất

**PASS_SCOPED_SOURCE_WITH_RUNTIME_LIMITATIONS.** Mục này cập nhật source PARTIAL tại mục8. G3B.2B vẫn PARTIAL; tất cả E2E real NiFi/backend/MySQL mới NOT_RUN. Ngày28/12/2026 (+07:00), run evidence `g3b2b-fix01-continue-20261228`.

| ID | Phép kiểm | Actual / giới hạn |
|---|---|---|
|B2BF1-E01|Baseline/current source|baseline.json +final-qa.json: root/branch/HEAD/status,17new/11modified, hash manifest; không thay app/flowJSON |
|B2BF1-E02|Unit/orchestration/SQL-hook models|offline-tests.tap:49PASS/0fail/skip, gồm26foundation +17contract +6publisher filesystem. Mô hình clock/SQL không thay runtime |
|B2BF1-E03|NiFi REST model|nifi-contract-tests.tap:5PASS, 18processor/60connections/4CS, disable-bind-enable, receiver-first, held007, no drop/state clear. Không gọi NiFi thật |
|B2BF1-E04|TLS components thật|`g3b2b-fix01-components-1798460692903`:7PASS; fresh3+4sample, CA/SAN trusted/untrusted, auth header forwarding, controlled429, modeled ACK loss và oversize no-prefix-forward. Không SQL/NiFi |
|B2BF1-E05|CLI/entry/import|dry-run.json, --check-config, syntax/import proof: source đầy đủ; execute bị khóa nếu chưa có FIX02 authorization. Dry-run không mở Docker/secret |
|B2BF1-E06|Resume/source controls|retainedSession +journal/storage/backend source: no FRESH/provision/reset, same identity/expiry, append history, lease +source/JAR pin. Restore runtime chưa chạy |
|B2BF1-E07|Case drivers|20ID tương ứng source spec; actual terminalACK UUID/hash bắt buộc ngoài SQL commit. MC read-only, idempotency, drop-after-SQL-commit, bounded retries, revoke, rollback/restart có assertions.20real scenarios NOT_RUN |
|B2BF1-E08|Resources|Resource guard dùng physical/QPC, remaining growth, VM/disk, RSS helper loại backend, cgroup/OOM/swap/restart và emergency owned stop. Budget verified8.201.696.871; candidate7.664.825.959 NOT_VALIDATED |
|B2BF1-E09|Final protection|final-safety.json/final-qa.json: metadata +passive8080, original3flow hash, inherited changes/status/UTF8/links/syntax/pattern scan; không protected content access |

61canonical tests hiện hành =49+5+7; không cộng các rerun hoặc25/198/246ca lịch sử. Có real TLS/file IO component proof; không có new MySQL/NiFi/Spring process, live DPAPI read hoặc API nghiệp vụ ngoài synthetic localhost TLS test. Private TLS fixtures mới giữ riêng; không đưa vào source/export.

17file mới và11file sửa trong continuation; danh sách đầy đủ/path/bytes/SHA ở final-qa.json. `nifi-start.sh` là file runner kế thừa duy nhất thay behavior theo nhánh opt-in dòng stdin thứ5; nhánh4dòng cũ không đổi. Bắt buộc có keystore/flow/repositories trước start, không reset khi thiếu. NiFi auto-resume tắt cho FIX02; services và processors chỉ arm sau kiểm chứng. Property và REST được đối chiếu với [NiFi2.13 REST API](https://nifi.apache.org/nifi-docs/rest-api.html) và [Administration Guide](https://nifi.apache.org/nifi-docs/administration-guide.html); tài liệu không thay installed runtime proof.

Resume giới hạn: ordinary in-flight case chỉ tiếp tục khi source/JAR/case binding và queued ownership rõ ràng. Active container ngoài lease, API-negative/fault/restart/revoke bị ngắt tại trạng thái mơ hồ, credential hết hạn hoặc source drift ghi BLOCKED/review. Không auto-adopt hoặc chỉnh fixture/SQL để đi tiếp. Linux Docker reverse tunnel, new bootstrap hold policy, actual Parameter Context transitions và whole-stack fault timing cần FIX02 trên đúng installed2.13.

**FIX01 source scope PASS với giới hạn trên. READY_FOR_FIX02: CONDITIONAL_ON_EXPLICIT_AUTHORIZATION_AND_FRESH_PREFLIGHT.** Không start full stack tại FIX01, không giảm resource guard. T005–T008 PARTIAL; Gate0 PARTIAL/fullA–ENOT_RUN. F04-08/09 runtime NOT_RUN; F04-14 chỉ kế thừa API subset cũ, chưa có NiFi409 mới. G3B.2B PARTIAL.

## 10. FIX02A — 29/12/2026, đo độc lập

**PARTIAL_DOCKER_BLOCKED_SPRING_PROFILE_VERIFIED.** Đây là phép đo mới, không thay FIX01 source PASS thành runtime PASS. Session `g3b2b-fix02a-20261229T014746909Z-11b83bd8`; [báo cáo mục13](G3B2B_NIFI_BACKEND_MYSQL_INTEGRATION_REPORT.md#13-fix02a--đo-ram-và-tối-ưu-từng-dịch-vụ-29122026).

| ID | Artifact trong session | Actual /giới hạn |
|---|---|---|
|F2A-E01|baseline.json, instrument-source-manifest.json, final-qa.json|Git no-optional-locks/root/branch/HEAD,391inherited source/JAR pins. New instrument hash ghi sau baseline launch; không giả timestamp pre-start |
|F2A-E02|wsl-observation.json, final-safety.json, docker-skipped-attempts.json|Linux pipe thiếu, docker-desktop/Ubuntu Stopped; MySQL/NiFi BLOCKED. Không start engine/WSL hoặc dùng72history làm current inventory |
|F2A-E03|host-samples.ndjson, host-samples.csv, host-before.json, host-postcleanup.json|225GlobalMemoryStatusEx/QPC samples, maxgap1,366s; before7.977.381.888bytes, after8.116.678.656bytes, R3.369.858.663; commit/CPU/paging/disks recorded |
|F2A-E04|screen-spring-*.json, immediate-spring-*.json|3spacedsamples+mẫu4 vàcheckthêm trướcspawn; ngưỡng4.980.471.399byte cảcandidate; không hạ guard theo512giả định |
|F2A-E05|spring-baseline-1/result.json +NMT/GC/logs|PASS_SCOPED DB-off/TLS-denial;241requests, ready3437ms, peakOSWS193.851.392/private171.098.112bytes, exit0 |
|F2A-E06|spring-candidate-1/result.json +NMT/GC/logs|PASS_SCOPED DB-off;241requests, ready3086ms, peakOSWS201.220.096/private176.353.280bytes, exit0 |
|F2A-E07|spring-candidate-2/result.json +NMT/GC/logs|PASS_SCOPED DB-off;241requests, ready3251ms, peakOSWS192.503.808/private173.977.600bytes, exit0 |
|F2A-E08|analysis.json|NMTsnapshots, CPU/GC/latency/minAvailable,4budgets; không cộng peaks riêng thành concurrent proof. Directusage vàworkloadswapUNKNOWN |
|F2A-E09|sockets-*.json, passive8080-before/after.json, closed-runner-lock.json|Own PIDs/creationTime, no outbound DB trong các audit, listener18089đóng;8080passivekhớp. Docker metadata hiện tại không kiểm được |
|F2A-E10|unit-tests.tap, final-qa.json|9newunitPASS: byte formulas/1byte boundary/streak reset/protectedIDs/8080/single-trial/timeout cleanup/flags. Không cộng61oldtests hoặc723requests thành roots |

Phép thử Spring chỉ có unauthenticated denial path, DB/ingestionfalse, clients rỗng; không đổi security/addendpoint. Mỗi cycle readiness +idle10s+3round×80requests concurrency2+cooldown5s. Baseline JVM192/160/32/32MiB(heap/meta/code/direct), candidate160/128/32/16; stack512KiB, ActiveProcessorCount2, SerialGC, NMTsummary cùng bật.26threads quan sát, không phải trần32threads. Profile budget768/512là soft monitoring budget, không OS hard cap. NMTreserved không là physicalRAM; sampled/OS-recordedpeaks có giới hạn, NMT overheadUNKNOWN. Không OOM trong logs/exit, nhưng không đo được per-process Windows swap; globalpaging không thay bằng chứng đó.

Candidate512chạy được profile riêng ở2cycles nhưng không giảm WS/private nhất quán; **không xác nhận512cho tích hợp**. MySQL768vàNiFi mới hoàn toàn NOT_RUN doengine. Cả4budget sau probe(Windows8.116.678.656bytes) là: baseline8.201.696.871thiếu81,080MiB; Spring-only7.933.261.415dư174,920MiB; MySQL-only cùng7.933.261.415dư174,920MiB; both7.664.825.959dư430,920MiB. Các cấu hình giảm chưa duyệt; B MySQL vẫn1GiB. Docker VM đang dừng nên các sốdưkhôngđủđểREADY; cầnengine/VM/disk/ownership/source/screen mới ởFIX02B.

Resume B chỉ thẩm định hồ sơ công khai, current metadata/DPAPI account validity/credential expiry/encrypted flow/queue/tunnel đều chưa kiểm được hoặc không mở. Không SAFE_RESUME_RUNTIME_PASS.0newDockerresource/0oldvolumeaccess/0oldDPAPIread; giữfixtures/log/newencryptedcredentialriêng. 3JavaPIDs7864/12452/12504stop0, samplerstop0, cổng riêng đóng. Không đụng AIworktree/API/DB/env/log/credentials, không restart engine/WSL, không pagefile/power/Defender/ACL/cache changes. **DừngFIX02A; fullstack/GateA–E NOT_RUN, T005–T008 PARTIAL.**

## 11. FIX02A continuation — 29/12/2026

**PARTIAL_NIFI_RESTART_BLOCKED_MYSQL_AND_NIFI_STARTUP_VERIFIED.** Cập nhật phần MySQL/NiFi bị chặn do engine ở mục 10; không đổi kết luận Spring chỉ có DB-off/auth-denial proof. [Báo cáo mục 14](G3B2B_NIFI_BACKEND_MYSQL_INTEGRATION_REPORT.md#14-fix02a-continuation--29122026).

Evidence mới nằm trong `dataflow/runtime/target/g3b2b-fix02a-continue-20261229T022712244Z-72412378/`, tách session Spring đã sealed. Các path bên dưới tính từ session này; canonical baseline/candidate/NiFi lần lượt là `mysql-baseline-20261229T024855793Z-3d7484`, `mysql-candidate-20261229T025203843Z-97cf69`, `nifi-20261229T030039978Z-c44833`.

| ID | Artifact | Actual / giới hạn |
|---|---|---|
| F2AC-E01 | `baseline.json`, `instrument-pin*.json`, mỗi attempt `instrument-pin-before.json` | 397 inherited pins/JAR, branch/HEAD/status; pin instrument trước attempt, các sửa giữa attempts có lịch sử |
| F2AC-E02 | `preflight.json`, `environment-*.json` từng attempt | Engine/Compose Linux amd64, VM/CPU/disk, image index + platform cache; không restart Docker/WSL |
| F2AC-E03 | `final-safety.json`, `resource-final-identities.json` | 74 container / 36 network / 105 volume ban đầu khớp selected fields; 5 AI exited, passive 8080 rỗng. Không DB-content equality claim |
| F2AC-E04 | `host-samples.csv`, `analysis.json`, `host-postcleanup.json` | 1.219 mẫu mới + post-cleanup riêng, min 4.349.825.024 byte > reserve. H floor 768 MiB, actual helper peak 355,730 MiB; không dùng RAM VM cộng host |
| F2AC-E05 | Baseline `screen-cycle*.json`, `immediate-cycle*.json`, `cgroup.ndjson` | 3+1 và fresh trước start/restart, effective cap 1 GiB, swap cap 0, CPU 1. Peak 481,195 MiB; OOM/swap/max events 0 |
| F2AC-E06 | Candidate cùng các file, `cycle*-result.json` | Screen vẫn dự trù 1 GiB, cap thực 768 MiB; 2 cycles PASS, peak 481,078 MiB; không phải proof tiết kiệm 256 MiB vật lý |
| F2AC-E07 | Cả hai `schema-after-v3.json`, `restart-validation.json`, `state.json` | UUID fresh; FRESH 3 migrations rồi VALIDATED/no-op, FK20/UNIQUE35/CHECK28. TLS, 40 → 80 dòng, rollback 0, concurrency 2, UUID/fingerprint giữ sau restart. Native VERIFY_CA, JDBC REQUIRED |
| F2AC-E08 | NiFi `readiness-cycle1.json`, `installed-catalog.json`, `graph-cycle1.json`, `definition-cycle1.json` | 2.13.0/JRE21/120NAR, 294/128 catalog, 2 business PG + wrapper /18 processors/10 types/4 CS/60 links; VALID/STOPPED, queue 0, source semantic equality |
| F2AC-E09 | NiFi `cycle1-result.json`, `cgroup.ndjson` | Heap REST 1.024 MB, CPU2/cap2GiB, peak 2.048,016 MiB, 6.154 max events và reclaim/throttling; OOM/swap0. 101 management REST operations không phải 101 test; 0 business request |
| F2AC-E10 | NiFi `screen-cycle2.json`, `state.json` | 18 mẫu/176,903s, thiếu 311,216 MiB tại mẫu cuối. Restart/persistence/key reload NOT_RUN; không nâng thành PASS từ source |
| F2AC-E11 | `unit-tests-final.tap`, history attempt folders, `restart-poll-recovery.json` trong attempt bị ngắt | 21 guard tests PASS =9 cũ+12 mới; address-pool/mount/start race có evidence và regression. Giữ failed/functional attempts riêng, không cộng lại |
| F2AC-E12 | `final-qa.json`, `secret-scan.json`, `checkpoint.json` | Scope/hash/UTF-8/syntax/links/Git/scan; chỉ decrypt credential mới của continuation để scan bằng CurrentUser chuẩn. Không backup cũ hoặc crypto bypass |

Canonical runtime gồm 4 SQL service cycles và 1 NiFi startup/import cycle; Spring 3 cycles/723 responses và 61 FIX01 tests là kế thừa, không chạy/cộng lại. MySQL profiles đều stop/restart exit 0; NiFi startup stop exit 0, restart bị chặn. 7 container mới gồm 5 exited 0 + 2 CREATED chưa start, 7 network không endpoint và 23 volume giữ lại. Runtime intervals khác container không overlap.

RAM sau cleanup 5.990.395.904 byte / 5,578991 GiB. Bốn budget là 8.201.696.871 / 7.933.261.415 / 7.933.261.415 / 7.664.825.959 byte; lần lượt thiếu 2.108,861 / 1.852,861 / 1.852,861 / 1.596,861 MiB. Đây là dự toán, chưa có concurrent test. Giữ guard hiện hành; B cap 1 GiB, Spring integrated 512 chưa kiểm. NiFi riêng còn thiếu 316,861 MiB theo mẫu hậu cleanup; bắt buộc screen mới để tiếp tục restart. Không tự tiếp tục vì số đo đơn lẻ thay đổi.

**Dừng FIX02A: PARTIAL. T005–T008 PARTIAL; Gate 0 PARTIAL; full Gate A–E NOT_RUN; FIX02B NOT_STARTED.** Không app/flow/schema-source/HTML changes, không AI/old DB/old credential access, Git mutation, engine/WSL restart hoặc API ngoài. Các nội dung runtime chưa chạy được ghi rõ, không lấy model/source thay bằng chứng thật.

## 12. FIX02A NiFi persistence — 29/12/2026

**PARTIAL_RESTART_BLOCKED_PERSISTENCE_NOT_RUN.** Một session mới, một lần execute, một instance mới; không thay hoặc mở lại bất kỳ instance SEALED nào. [Báo cáo mục 15](G3B2B_NIFI_BACKEND_MYSQL_INTEGRATION_REPORT.md#15-fix02a-nifi-persistence--29122026).

Root evidence: `dataflow/runtime/target/g3b2b-fix02a-continue-20261229T033502753Z-6716ce9a/`. Attempt runtime: `nifi-20261229T034559382Z-5d2308`. Các path trong bảng tính từ root evidence.

| ID | Artifact | Kết quả / giới hạn |
|---|---|---|
| NP-E01 | `baseline.json`, `preflight.json`, `instrument-pin.json` | 406 inherited pins/JAR/3 flow; baseline trước sửa; scope overlay chỉ 4 tool được duyệt. 81 container / 43 network / 128 volume bảo vệ, không old contents read |
| NP-E02 | `dry-run.json`, `one-instance-allocation.json` | NIFI_PERSISTENCE, role chỉ nifi, maxNewInstances1; dry-run thật, sole execution; không replacement |
| NP-E03 | Attempt `screen-preallocation.json`, `screen-cycle1.json`, `immediate-cycle1.json` | Cả hai 3+1 đạt trước cấp phát/start; fresh start 6.976.143.360 ≥ 6.322.648.679 byte |
| NP-E04 | `host-samples.csv`, `analysis.json`, `host-postcleanup.json` | 302 physical/QPC samples, max gap 1,383s; min 4.295.536.640 > reserve; H floor768MiB, helper peak277,344MiB |
| NP-E05 | Attempt `identity-cycle1.json`, `readiness-cycle1.json`, `cycle1-result.json` | Full ID mới, VM State.Pid13379, StartedAt mới; HTTPS CA/SAN; ready29.994ms, stop1.968ms/exit0; không phải lần restart thứ hai |
| NP-E06 | Attempt `snapshot-A.json`, `graph-cycle1.json`, `definition-cycle1.json` | A runtime đủ IDs/config/refs/relationships: 3 groups gồm2business,18processors/10types/4CS/60connections/24ports/2PC; STOPPED/queue0, source semantics khớp |
| NP-E07 | Attempt `mutation-audit.json`, `key-fingerprints-A.json`, `configuration-load-log-cycle1.json` | Import1, config writes9 ởcycle1, sau A đóng băng; hash nội bộ không key export; filter log mới không decrypt/flow-load error. Pre-B runtime guard NOT_RUN |
| NP-E08 | Attempt `storage-after-cycle1.json` | HEAD sau stop: flow20.419byte, keystore1.050byte,5repository/state directories; không GET/copy/export content; chỉ là existence checkpoint |
| NP-E09 | Attempt `screen-cycle2.json`, `persistence-result.json` | 17 samples/170,205s không đạt; last5.848.178.688byte, thiếu452,490MiB; không start2, B/C/persistence NOT_RUN |
| NP-E10 | Attempt `cgroup.ndjson`, `cycle1-result.json` | Effective cap2GiB/heap1GiB/CPU2, peak2.048,039MiB,6.037max events/reclaim, OOM/swap0; GC recorded, không benchmark tải |
| NP-E11 | `offline-tests.tap` | 31PASS =21 kế thừa+10 mới; snapshot/audit/head/role models. Không thay runtime B/C |
| NP-E12 | `final-safety.json`, `final-qa.json`, `secret-scan.json`, `checkpoint.json` | Exact new identity/old metadata, scope/hash/UTF-8/links/syntax/scan, helper/port cleanup; không DB-content equality claim |

Đối chiếu A/B/C thực tế: **A đã chụp; B và C chưa được chụp** vì RAM chặn trước start. Không có khác biệt cấu hình runtime để chấp nhận hoặc bác bỏ; quy tắc service hold chỉ là thiết kế/model tại lượt này. Không re-import, replay configuration, đổi key hoặc restore từ export. Storage tồn tại và certificate chu kỳ 1 không chứng minh NiFi đã tự đọc flow sau restart.

Mẫu hậu cleanup 5.658.189.824 byte / 5,269600 GiB; thiếu 633,677 MiB cho NiFi riêng. Full-stack guard giữ8.201.696.871byte; không suy khả năng chạy đồng thời từ lần đo này. Spring và MySQL không chạy lại. Giữ **1 container exited0, 1 internal network không endpoint, 9 volume**; toàn bộ resources cũ và AI khớp selected metadata/passive8080rỗng. Không old secret/volume access, engine/WSL restart, OS settings change, Git mutation hoặc phase tiếp theo.

**NIFI_RESTART: RESTART_BLOCKED. PERSISTENCE: NOT_RUN. FIX02A: PARTIAL. T005–T008/Gate0 PARTIAL; full Gate A–E NOT_RUN; FIX02B NOT_STARTED.**


## 13. FIX02A Resume Cycle 2 — 29/12/2026

**FIX02A PARTIAL; persistence chưa kiểm chứng.** Child g3b2b-fix02a-cycle2-20261229T043706749Z-63465944; parent không sửa. [Checkpoint](../../../runtime/target/g3b2b-fix02a-cycle2-20261229T043706749Z-63465944/checkpoint.json), [analysis](../../../runtime/target/g3b2b-fix02a-cycle2-20261229T043706749Z-63465944/analysis.json), [báo cáo](G3B2B_NIFI_BACKEND_MYSQL_INTEGRATION_REPORT.md#16-fix02a-resume-cycle-2--29122026).

| ID | Artifact trong child | Kết quả/giới hạn |
|---|---|---|
| C2-E01 | baseline.json, binding.json, git-before.json, instrument-pin.json | Root/branch/HEAD, inherited/parent/A/bind hash; config SHA tách file-byte SHA |
| C2-E02 | inventory-before.json, storage-before.json, image.json, heap-policy.json | Exact ID/owner/9volumes/2RO binds/inbox/image; HEAD20.419/1.050; VALIDATED |
| C2-E03 | lease.json, execution-claim.json, start-intent.json, dry-run.json | OS mutex, PID/creation/nonce;1 start tối đa; không fresh allocation |
| C2-E04 | ram-screen.json, ram-fourth.json, ram-immediate.json |3+1+fresh PASS/29,509s; fresh6.786.785.280≥6.322.648.679 byte; một900s window |
| C2-E05 | host-samples.ndjson, cgroup.ndjson, analysis.json |170 host/28 cgroup, min4.171.399.168 byte, peak2 GiB; thiếu đoạn cuối sau coordinator crash |
| C2-E06 | identity-after-start.json, tls-identity.json | StartedAt/PID mới; CA/SAN/fingerprint khớp, chưa readiness/graph PASS |
| C2-E07 | management-audit.json, coordinator-error.json |11 auth attempts/0completed audit;0config mutation/import/business request; coordinator exit1 |
| C2-E08 | executed-source-archive.json, executed-sources/ |7source lịch sử khớp pin; không hồi tố source đã sửa |
| C2-E09 | offline-tests-corrected.txt, live-stream-test.txt |49PASS=31 old+18 new; stream trước EOF/detached socket/negative cases; runtime retest NOT_RUN |
| C2-E10 | coordinator-recovery-1798519801891/result.json | Cleanup-only/ownership theo intent/StartedAt; SIGTERM/exit 0/PID 0; không second start |
| C2-E11 | recovery storage-after.json, inventory-after.json | Flow20.429vs20.419 byte; keystore1.050;82/44/137inventory/passive8080giữ |
| C2-E12 | helpers/, recovery helper-lifecycle.json, postcleanup-process-audit/processes.json |4 helper thiếu termination audit;8PID hiện vắng, mechanism UNKNOWN |
| C2-E13 | final-qa.json, final-safety.json, secret-scan.json | Scope/hash/prefix/links/UTF-8/syntax/scan; không thay runtime |

A giữ nguyên, B NOT_CAPTURED, C NOT_RUN. Chưa GET graph18 processor/24 port/60 queue trong cycle2, không enable service.9 mask+7 null nhạy cảm vẫn UNKNOWN; không coi mask equality là plaintext equality. Key/keystore B, boot-log filter, GC NOT_RUN. CA equality chỉ là TLS identity.

Cleanup target exit 0/PID 0/network0 endpoint/listener 18443 đóng/9 volume giữ; all-helper graceful-only NOT VERIFIED. Host sample cuối04:49:14.8632079 UTC trước FinishedAt04:50:05.325055578 UTC; không khẳng định monitor liên tục tới stop. Add-Type compiler con không audit lifecycle riêng. Bản sửa cuối chỉ offline PASS, quyền start đã dùng.

**NIFI_RESTART: STARTED_ONCE_EXIT0_PROBE_INCOMPLETE; PERSISTENCE: PERSISTENCE_NOT_VERIFIED; FIX02A: PARTIAL; T005–T008/Gate0: PARTIAL; full Gate A–E: NOT_RUN; FIX02B: NOT_STARTED.** Cần chỉ thị mới trước runtime tiếp theo; giữ parent/A/claim và checkpoint sau stop.


## 14. FIX02A Cycle 2 Retry 01 — 29/12/2026

**RETRY01 PARTIAL_WITH_PERSISTENCE_FAILURE.** [Kết luận chuẩn](../../../runtime/target/g3b2b-fix02a-cycle2-retry01-20261229T052802732Z-041bcd41/final-assessment.json), [checkpoint](../../../runtime/target/g3b2b-fix02a-cycle2-retry01-20261229T052802732Z-041bcd41/checkpoint.json), [báo cáo mục17](G3B2B_NIFI_BACKEND_MYSQL_INTEGRATION_REPORT.md#17-fix02a-cycle-2-retry-01--29122026). Raw execution giữ nhãn mapper cũ để audit, không dùng PASS_SCOPED cũ làm kết luận persistence.

| ID | Artifact Retry01 | Đã xác minh/giới hạn |
|---|---|---|
| R01-E01 | baseline.json, source-overlays.json, execution-pin.json, executed-sources/ |417source pre-edit/690child/20parent/bind/JAR; source runtime tách post-runtime |
| R01-E02 | lease-succession.json, lease.json, retry01-right-claim.json, start-intent.json | Actual lease cũ RELEASED;11PID identity ABSENT kết hợp recovery/mutex/target/hash; không sửa claim cũ |
| R01-E03 | dry-run*.json, storage-before.json, image.json, route-check.json | Exact identity/mốc recovery/9 volume/2RO binds/inbox/heap/cap/internal route; HEAD20.429/1.050 |
| R01-E04 | offline-tests-final.txt, https-component-result.json, supervisor-component-result.json |62 PASS trước runtime=49 old+13 new; real loopback worker/relay/client, crash coordinator; không NiFi proof |
| R01-E05 | ram-screen.json, ram-fourth.json, ram-last-before-dispatch.json |13screen/150,187s;3+1+fresh đạt, fresh6.869.213.184≥6.834.886.247 byte; một900s window |
| R01-E06 | identity-after-start.json, tls-identity.json, readiness.json, https-events.ndjson | Start1/PID16263; TLS thật,1 POST hoàn tất201+authenticated GET2.13.0;125attempts/123complete/2GETtimeout |
| R01-E07 | snapshot-B.json, comparison-A-B.json, drift-analysis.json | B runtime;9 canonical paths khác:8array-order paths qua secondary check+1versionedComponentId;16 UNKNOWN; không đổi policy |
| R01-E08 | mutation-audit.json, coordinator-result.json |0config write trước/sau B,0import/business request; C NOT_RUN,4 CS DISABLED/VALID |
| R01-E09 | key-fingerprints-B.json, storage-after.json, boot-log-readonly-assessment.json | Key/keystore khớp A, flow byteSHA khác; HEAD20.423/1.050/5dirs;561current/10 old loglines excluded/0selected error |
| R01-E10 | host-samples.ndjson, cgroup.ndjson, diagnostics.json, environment-runtime-* |211 host/8 cgroup; min4.183.789.568 byte>reserve; max gap1,367s; monitor sau stop; GC snapshot/không benchmark |
| R01-E11 | identity-after-stop.json, stop-request.json, monitor-stop-request.json | SIGTERM/exit0/PID0/FinishedAt05:48:13.771151224Z; monitor còn mẫu05:48:28.7064401 UTC |
| R01-E12 | helper-lifecycle.json, coordinator-lifecycle.json, compiler-and-descendant-audit.json |104runtime helpers đầy đủ end audit:103exit0/1relayexit1; coordinator0; csc/cvtres0; không suy cause exit1 |
| R01-E13 | post-runtime-readonly-qa/, inventory-after.json, git-after.json |18QA helpers exit0;82/44/137inventory ngoài target/passive8080giữ; không old DB-content claim |
| R01-E14 | offline-tests-postexecution.txt, final-assessment.json, final-qa.json |64 PASS sau2classifier fixes; source cuối chưa runtime retest; raw source/result giữ; chuẩn bị DLL worker audit còn giới hạn |
| R01-E15 | final-safety.json, secret-scan.json | Scope/hash/append-prefix/UTF-8/link/syntax/bounded public scan; private fixture artifacts không chia sẻ |

B ghi3groups/18 processors/10types/24 ports/4 CS/60connections/2PC; các runtime IDs khớp, processors/ports STOPPED, active0/queues0. Canonical FAIL không được đổi thành PASS bằng secondary set comparison.16 mask/null UNKNOWN; C bị guard chặn. Không enable/property change/reset/import/replay.

Old parent/child/recovery/A/claim/bind không sửa. DLL bị Application Control chặn trong offline đã bỏ, không đổi OS policy;4worker chuẩn bị thiếu metadata vẫn UNKNOWN. Runtime helper exit1 đã biết code/mechanism khác với UNKNOWN; không SEALED toàn session.

**HTTPS/AUTH PASS_SCOPED; B RUNTIME_CAPTURED; C NOT_RUN; PERSISTENCE FAIL_OBSERVABLE_CONFIGURATION_DRIFT; RETRY01/FIX02A PARTIAL.** T005–T008/Gate0 PARTIAL; full Gate A–E NOT_RUN; FIX02B NOT_STARTED. Một start đã dùng; checkpoint sau stop mới có flow20.423 byte, không tự rebaseline A hoặc chạy tiếp.


## 15. FIX02A Static Review 01 ? 29/12/2026

**STATIC_REVIEW_COMPLETE trong phạm vi tĩnh; persistence lịch sử vẫn FAIL.** [Báo cáo Static Review 01](G3B2B_FIX02A_STATIC_REVIEW_01.md). Ngày 2026-12-29 13:45:17 +07:00. Pure extraction và 65 kiểm thử mới PASS/0fail/error/skip; không chạy suite TLS/runtime cũ.

Tái lập 9 path=4dependency+4API TLS+1wrapper. Reader thực là JsonTreeReader2.13.0, không phải CSVReader. Đa tập khớp nhưng order semantics đúng release còn UNRESOLVED. UUID dẫn xuất wrapper khớp B; đường gọi NiFi/thời điểm materialization chưa chứng minh. Giả thuyết chỉ synthetic, không áp lên A/B/runner.

16UNKNOWN=9mask+7opaque-null;4hàng binding trực tiếp+5hàng corroborated;0secret equality;16hàng hiện chặn.7ứng viên N/A chưa duyệt; nếu đủ căn cứ được duyệt còn9hàng chặn. POL01–05 và điều kiện cụ thể trong báo cáo; không tạo Retry02 rights.

[QA](../../../runtime/target/g3b2b-fix02a-static-review01-20261229T061305712Z-7c48c3ec/final-qa.json), [hai mô hình](../../../runtime/target/g3b2b-fix02a-static-review01-20261229T061305712Z-7c48c3ec/models.json). Runtime/Docker/DB/AI/8080 calls0; live NOT_INSPECTED. Retry01 PARTIAL; persistence FAIL; C NOT_RUN; FIX02A/G3B.2B/T005–T008/Gate0 PARTIAL; fullA–E NOT_RUN; FIX02B NOT_STARTED. Giữ guard8.201.696.871byte, audit limits chuẩn bị và relay exit1; không SEALED. Dừng Static Review01.
