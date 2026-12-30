# G3B.2A — Evidence và verification PG-02

**PASS_SCOPED_TECHNICAL_G3B2A.** Ngày28/12/2026 (+07:00). [Báo cáo](G3B2A_PG02_ACK_AND_RETRY_REPORT.md), [checkpoint](../../../runtime/target/g3b2a-20261228T061319860Z-a14fe4d4/checkpoint.json). Không cộng G1B/G3A/G3B.1/FIX01 hoặc retry thành test mới. Runtime/cleanup/static QA đã đạt; full task và Gate A–E chưa nghiệm thu.

## 1. Evidence register

| ID | Artifact | Chứng minh / giới hạn |
|---|---|---|
| B2A-E01 | [Source baseline](../../../runtime/target/g3b2a-20261228T061319860Z-a14fe4d4/source-baseline.json) | Root/branch/HEAD/status/323 hashes trước sửa; snapshots source/reference docs |
| B2A-E02 | [Resource plan](../../../runtime/target/g3b2a-20261228T061319860Z-a14fe4d4/resource-plan.json), [IPAM/routes](../../../runtime/target/g3b2a-20261228T061319860Z-a14fe4d4/ipam-and-routes.json) | Fresh internal network/caps/mounts; không dữ liệu cũ |
| B2A-E03 | [Sampler](../../../runtime/target/g3b2a-20261228T061319860Z-a14fe4d4/sampler-preflight.json), [run-state](../../../runtime/target/g3b2a-20261228T061319860Z-a14fe4d4/run-state.json) | Fresh physical/QPC screening, helper RSS/CPU/VM/disk/queue/cgroup/protected metadata; sampling có giới hạn |
| B2A-E04 | [Descriptors](../../../runtime/target/g3b2a-20261228T061319860Z-a14fe4d4/pg02-installed-descriptors.json), [configuration](../../../runtime/target/g3b2a-20261228T061319860Z-a14fe4d4/pg02-configuration-proof.json) | Six processors/bundles/properties/relationships/sensitive Authorization; VALID không là full PASS |
| B2A-E05 | [Expressions](../../../runtime/target/g3b2a-20261228T061319860Z-a14fe4d4/pg02-production-expressions.json), [offline oracle](../../../runtime/target/g3b2a-20261228T061319860Z-a14fe4d4/pg02-offline-check.json), [component oracle](../../../runtime/target/g3b2a-20261228T061319860Z-a14fe4d4/pg02-component-offline-check.json) | Independent JSON/key/type/business model không import/evaluate production EL; không runtime claim |
| B2A-E06 | [HTTP inventory](../../../runtime/target/g3b2a-20261228T061319860Z-a14fe4d4/pg02-case-inventory.json), [HTTP results](../../../runtime/target/g3b2a-20261228T061319860Z-a14fe4d4/pg02-http-results.json) | Planned94 names; actual outcomes/attempts/bodyhash/bindings, synthetic endpoint |
| B2A-E07 | [HTTP observations](../../../runtime/target/g3b2a-20261228T061319860Z-a14fe4d4/pg02-http-observations.json), [captures](../../../runtime/target/g3b2a-20261228T061319860Z-a14fe4d4/captures) | Wire counts/timing/same key/body/identity marker và native UUID; không backend authority/receipt proof |
| B2A-E08 | [Original recovery](../../../runtime/target/g3b2a-20261228T061319860Z-a14fe4d4/pg02-bootstrap-original-recovery.json), [results](../../../runtime/target/g3b2a-20261228T061319860Z-a14fe4d4/results) | Failed attempts giữ; same Original UUID/hash sau compile fix, recovery không tính ca mới |
| B2A-E09 | [Fixture epoch](../../../runtime/target/g3b2a-20261228T061319860Z-a14fe4d4/fixture-epoch-change.json), [final fixture inventory](../../../runtime/target/g3b2a-20261228T061319860Z-a14fe4d4/pg02-final-fixture-inventory.json) | Ba generations mới/two bridge keys riêng; giữ190 observations trước stub reload; không NiFi restart |
| B2A-E10 | [Native marker control](../../../runtime/target/g3b2a-20261228T061319860Z-a14fe4d4/pg02-exhausted-marker-control.json), [counter experiment FAIL](../../../runtime/target/g3b2a-20261228T061319860Z-a14fe4d4/pg02-exhausted-counter-control-attempt023.json) | Native014 xóa counter; marker/used3 còn, Original/hash giữ,0 wire; không che failure |
| B2A-E11 | [Component inventory](../../../runtime/target/g3b2a-20261228T061319860Z-a14fe4d4/pg02-component-inventory.json), [component results](../../../runtime/target/g3b2a-20261228T061319860Z-a14fe4d4/pg02-component-results.json) | 152 tên độc lập; expected literal/oracle so actual queue, input attribute equality, UUID/hash; seed không là HTTP response proof |
| B2A-E12 | [Final case ledger](../../../runtime/target/g3b2a-20261228T061319860Z-a14fe4d4/pg02-final-case-ledger.json), [runtime summary](../../../runtime/target/g3b2a-20261228T061319860Z-a14fe4d4/pg02-runtime-summary.json) |246 canonical cases,209 wire calls có phân loại,99logical units, không cộng lịch sử/retry/control |
| B2A-E13 | [Provenance](../../../runtime/target/g3b2a-20261228T061319860Z-a14fe4d4/pg02-provenance.json), [summary](../../../runtime/target/g3b2a-20261228T061319860Z-a14fe4d4/pg02-provenance-summary.json) |94Original UUID/lineage; FlowFile-level, không SQL/receipt/business audit proof |
| B2A-E14 | [Supported import](../../../runtime/target/g3b2a-20261228T061319860Z-a14fe4d4/pg02-export-import-verification.json), [stable validation](../../../runtime/target/g3b2a-20261228T061319860Z-a14fe4d4/pg02-import-stable-validation.json) |6STOPPED,25connections, semantic graph/EL/CS/queue equality;4VALID và2fail-closed HTTP đúng vì chưa cấu hình |
| B2A-E15 | [Retention proof](../../../runtime/target/g3b2a-20261228T061319860Z-a14fe4d4/pg02-final-retention-proof.json), [final configuration](../../../runtime/target/g3b2a-20261228T061319860Z-a14fe4d4/pg02-final-configuration-proof.json) |211canonical errors/control còn cùng UUID/hash; production6STOPPED/VALID, actual properties/bulletins |
| B2A-E16 | [Live scan](../../../runtime/target/g3b2a-20261228T061319860Z-a14fe4d4/pg02-live-scan.json), [Python AST](../../../runtime/target/g3b2a-20261228T061319860Z-a14fe4d4/pg02-python-syntax.json) |Exact ephemeral values/16-character fragments UTF8/UTF16LE và JWT/private-key patterns trên source/export/evidence; không decrypt private repositories/config/log volumes |
| B2A-E17 | [Final QA / changed-file hashes](../../../runtime/target/g3b2a-20261228T061319860Z-a14fe4d4/pg02-final-qa.json) |Actual root/branch/HEAD/status,323inherited hashes,26changed files trong whitelist, syntax/UTF8/local links/evidence IDs/canonical case names |
| B2A-E18 | [Post-stop safety](../../../runtime/target/g3b2a-20261228T061319860Z-a14fe4d4/pg02-post-stop-safety.json), [run-state](../../../runtime/target/g3b2a-20261228T061319860Z-a14fe4d4/run-state.json) |Owned exit0/OOMfalse/restart0;71protected metadata và passive8080 trước/sau khớp; không delete volumes/fixtures; không DB-content equality claim |

## 2. Invocation history

| Attempt | Actual / correction |
|---|---|
| First runtime | Helper OrderedDictionary không hỗ trợ Measure-Object property; chưa start. Sửa PSCustomObject, certified never-started resume, preserve prior runtime |
| 001 | Label Fail on Reuse khác API value `fail`; sửa theo descriptor, policy giữ |
| 002 | Input thiếu incoming connection; thêm seed riêng từng port, không fanout |
| 003 | Không được chain replaceNull sau aggregate join; literal wrapper theo validator, không nới media guard |
| 004 | Smoke timeout khi012 invalid; Original gửi một lần, giữ tại007→012 |
| 005–006 | Invalid processor từng được schedule dù UI state STOPPED; config bị từ chối. Sửa STOPPED tường minh/quiescence và yêu cầu đủ6 VALID trước admission |
| 007–009 | Sáu processor VALID; parse ACK có media/ASCII/schema/binding/current attempt đúng |
| 010 | Release retained Original qua013 đúng VALIDATED_MANIFEST;0 HTTP mới; setup recovery riêng |
| 011 | Fresh MANIFEST/CHUNK smoke PASS, mỗi ca1 HTTP |
| 012 | Một valid case chạy thêm do driver tìm FAIL cũ đầu danh sách; sửa skip theo bất kỳ PASS cùng canonical name. Duplicate invocation giữ, không tăng canonical count |
| 013–018 | HTTP matrix tự động, gồm boundary/schema/status/network/timeout; phần lớn90 base cases đạt |
| 019–022 | Fresh-unit assertion ban đầu giả counter sau exhausted là3. Chặn trước admission; epoch chưa đủ prerequisite cũng bị chặn, không wire mới |
| 023 | Dynamic property cùng tên counter không thắng native cleanup: FAIL giữ nguyên, không nới assertion |
| 024 | Marker/attempts.used3/control PASS trên NiFi thật; không API/schema change |
| 025 | Fresh primary/bridge identities; giữ wire history, restart đúng stub mới của phiên, không restart NiFi |
| 026–027 | 94 current-generation HTTP names PASS; prefix/current-exhausted/fresh-unit assertions giữ |
| 028–029 | Component guard phát hiện receipt kết thúc VT bị GenerateFlowFile trim trước012; expected ERROR không đổi. Failed positive từng consume trước assertion; giữ captures/provenance, không giả còn trong queue |
| 030–035 | Fail closed vì VT chưa giải quyết; không admit input mới |
| 036 | Literal-base64 seed + input attribute equality; legal whitespace và VT chạy lại PASS. Chuyển terminal assertion trước consume/retain |
| 037–043 | Phần component còn lại và revalidation toàn bộ inputs trước sửa; không cộng revalidation thành vector mới |
| 044–048 |94native provenance queries, supported export/import, Python AST,211retained UUID/hash và live scan PASS; stable import4non-HTTP VALID/2HTTP fail closed,6processors/11ports STOPPED |
| 049–050 |Live scan sau tài liệu/source cuối:1427files/57.623.864bytes,0findings. Safe owned stop; containerexit0, không OOM/restart; giữ toàn bộ volumes/queues. Final QA chỉ chạy sau stop |

## 3. Quy tắc đếm và giới hạn

94 canonical HTTP names, chọn PASS cuối theo cả name và current fixture bodyHash; không cộng attempts/FlowFiles/events, tên giống nhưng generation cũ không thay current proof. 152 component vectors có namespace riêng:131 ACK +21 routing/retry, gồm hai stale-retry bridge dùng key riêng. Chọn outcome cuối sau exact-seed revalidation; các error cũ vẫn giữ. Offline oracle chỉ kiểm131 ACK bằng JSON/type/key/business model,21 route vectors đối chiếu actual NiFi với policy literals riêng.

Response attribute là chuỗi đã decoder. Với ASCII hợp lệ, code units=UTF-8 bytes, nên4096/4097 đối chiếu bytes fixture. Với UTF-16/gzip/malformed, không gọi chuỗi re-encoded là raw captured bytes; phải bị media/encoding/ASCII gate chặn. Không dùng Content-Length để chứng minh đủ bytes.

007/011 chỉ gọi private synthetic TLS. RAW wire integration/receipts/effect/audit/DB/restart sau commit và F04-08/09/14 thuộc2B/2C, giữ owner T005. Không nâng full T005–T008 hoặc Gate A. T005/T006 vẫn PARTIAL; Gate0 PARTIAL/full Gate A/B–E NOT_RUN.

Credential mới chỉ ở memory/stdin/private container storage, Authorization sensitive. Export phải unset parameters/bỏ URL synthetic/diagnostics/secret rồi supported import STOPPED. Docker chỉ metadata chọn trường và passive8080, không Env/log/content AI/DB/NiFi cũ; metadata equality không chứng minh DB contents. Dashboard, backend/MySQL và phase khác chưa thực hiện.

## 4. Ma trận kỹ thuật HTTP đã chạy

Mỗi dòng gồm MANIFEST và CHUNK trừ trường hợp ghi riêng. Tất cả94 case hiện hành đã PASS; đây là request tới stub synthetic HTTPS, không phải phản hồi từ backend thật.

| Nhóm | Expected / actual đã đối chiếu |
|---|---|
| ACK hợp lệ, EMPTY, recordCount21/200, PARTIAL | Một HTTP; đúng VALIDATED_MANIFEST/EMPTY_ACK/CHUNK_ACK, không tạo business effect |
| ASCII đúng4096 bytes | Một HTTP, receipt4096, success đúng mode |
| ACK4097;4096 đầu là JSON hợp lệ + ký tự thứ4097;8192 whitespace | Capture4097, không success; ba sends tối đa rồi ERROR retained |
| Truncated, BOM, Unicode, malformed UTF8 | Không success; guard không coi chuỗi decoder là raw-byte evidence cho encoding ngoài profile |
| Wrong/missing media, ambiguous charset, UTF16/gzip | Fail closed; không tin Content-Length hoặc tự nâng limit |
| Không Content-Length, chunked transfer, mixed-case header | ACK profile hợp lệ vẫn accepted; không phụ thuộc header length |
| Unknown/duplicate key, wrong binding | Không success; same Original/hash/key và bounded retry |
| Unexpected201/202/204 | Ba lần gửi tối đa rồi ERROR; RAW PREPARE200/201 chỉ được kiểm component riêng |
| 301/302 và400/401/403/404/409/413/422/429 | Một wire call, ERROR; redirect tắt,409/429 không auto retry |
| 429 Retry-After hợp lệ/không hợp lệ/thiếu | Đều một wire call, không sleep/retry tự động theo Retry-After |
| 500/502/503/504, disconnect, read timeout | Ba wire calls tối đa; connect/read/write timeout5sec cố định |
| 503 rồi valid ACK | Hai wire calls; UUID/body/key/binding không đổi |
| Bốn logical units mới sau exhaustion | Budget bắt đầu0 cho unit mới; UUID/key/run khác unit đã hết lượt; unit cũ vẫn retained, marker/used3 còn |

Driver capture input→018→013→queue trước007/011 trước khi cho cả sáu processor chạy liên tục. Stub đo độc lập số requests, timestamp, request hash/key/mode/binding/identity/Accept-Encoding; asserted gaps retry ít nhất5.000ms. Không dùng vòng HTTP trong driver để giả native RetryFlowFile.

## 5. Component matrix và oracle

| Tập | Số vector | Đối chiếu |
|---|---:|---|
| MANIFEST/CHUNK ACK shape và binding | 131 | Missing/null/wrongtype/duplicate từng field; unknown/nested/root types; VT/FF; escaped key; numeric fraction/exponent/negative/leadingzero/huge; wrong UUID/count/key/seq/sum/state; media/encoding/case; response namespace không overwrite binding; business invalid/duplicate counters hợp lệ |
| Dispatch/retry/ports | 21 | RAW send/prepare200/201/reject202; missing/invalid stage/counter; future/stale dispatch; stale cached ACK; exhausted marker qua018 vẫn chặn resetcounter; nonnumeric/foreign native owner; hai bridge buộc HTTP mới |

Input equality kiểm ở queue trước processor, gồm receipt whitespace, null→absent và từng attribute. Oracle không import production EL. Component negative được seed retry counter2 để kiểm nhánh guard/exhaustion ngay; điều này không có nghĩa đã có hai wire sends trước đó. Bridge cases được đếm wire riêng. Same Original UUID và request body hash kiểm tại terminal. Error cuối giữ queue riêng; success chỉ consume sau capture và assertion đúng terminal.

## 6. Runtime result và kiểm cuối

| Acceptance slice | Kết quả runtime | Giới hạn |
|---|---|---|
| Six production processors / descriptor / sensitivity |PASS|Đúng pinned2.13.0; không kết luận port/cấu hình của namespace khác |
|4096/4097/valid-prefix/decoder/media|PASS|ASCII profile; không tin Content-Length |
|131schema/binding ACK +21route/retry vectors|152/152PASS|Cả152 có exact input equality; không thêm vào baseline test roots |
|94HTTP và bounded native retry|94/94PASS|198canonical requests; tổng vật lý209 có9setup/retired và2bridges |
|No auto409/429retry|PASS|8paths, một request/path; retry timing5sec kiểm độc lập |
|Original/provenance|PASS|94UUID, same body hash/key; không SQL idempotency/commit proof |
|Error queues|PASS|211canonical errors/control thực còn trong queue, không drop/clear |
|Supported export/import|PASS|6processors/4types/1service/5input/6output/25connections;4parameters unset |
|PG-01/source baseline|PASS tại runtime proof|323inherited hashes, chỉ runtime.mjs/README là inherited changes được phép |
|Cleanup/static QA|PASS|Owned stopexit0,71protected metadata/passive8080 khớp; hash/status/link/syntax/UTF8 checks trong E17/E18 |

Offline:94fixtures/98responses và131ACK oracle PASS; không dùng thay runtime. Control024 riêng và các failed attempts không cộng vào246canonical cases. Primitive vector/body là synthetic; không có backend/MySQL, SQL receipt/effect/audit diff, full RAW wire, combined2PG runtime, load/retention/browser hoặc Gate A–E.

RAM và overhead bytes ở báo cáo mục9, chi tiết time series E03/E12. Có cgroup max/reclaim events; OOM/swap0 trong mẫu không chứng minh không host paging hoặc đủ RAM cho2B. Source/evidence scan không đọc secret cũ hoặc nội dung các private config/log/repository volumes. Các artifact runtime bị Git ignore, cần giữ nguyên/chuyển riêng cùng hashes khi review máy khác.

## 7. Final static QA và bảo toàn nguồn

58MJS syntax files,7PowerShell AST files,Python AST PASS; strict UTF8, tất cả relative links tồn tại, không Evidence ID definition hoặc canonical case name trùng.26changed files nằm trong whitelist:2inherited runtime/README +24new (21harness +PG02JSON +2reports);321inherited files còn nguyên, formal baseline/specs và source ứng dụng không thay đổi. Final manifest E17 chứa từng path/bytes/SHA-256; không coi ignored runtime artifacts là source đã commit.

Một đề xuất cache syntax QA theo hash đã bị automatic review từ chối trước khi áp dụng. Giữ nguyên toàn bộ assertions và chạy đầy đủ Node/PowerShell checks; không bypass rejection hoặc dùng cached result làm PASS. Static QA chạy lại sau cập nhật bàn giao cuối; runtime tests không chạy lại ngoài nhu cầu sửa harness đã ghi nhận.

Task states: T005 PARTIAL; T006 PARTIAL; T007/T008 technical PASS_SCOPED_G3B2A, full tasks PARTIAL. Gate0 PARTIAL; full Gate A/B/C/D/E NOT_RUN. Backend/MySQL/combined PG01-PG02/business commit/receipt/recovery/browser/load/retention NOT_RUN trong phiên này. No new application source, Git mutation, deployment hoặc external business call. **Dừng sau G3B.2A; chờ review trước quyền G3B.2B.**
