# G3-FINAL-R1 — Verification

## Mốc trước lượt toàn tuyến đầu tiên

**IN_PROGRESS.** [Báo cáo R1](G3_FINAL_R1_COMPLETION_REPORT.md) và checkpoint mới nhất trong đúng run R1 có ưu tiên theo timestamp; không dùng checkpoint tạm làm quyền tạo tài nguyên.

| Kiểm tra | Bằng chứng | Kết luận hiện tại |
|---|---|---|
| BASE/source/HEAD | base-input-verification, initial-adoption-proof | 1.374 pins khớp; đúng HEAD/branch; BASE public inputs đã đối chiếu hash |
| Runtime ownership | initial-adoption-proof | Đúng hai full ID, owner BASE, image/mount/cap/network giữ; stopped/exit0 |
| R1 authorization/budget/wait/query guards | r1-prestart-controls01.xml | 54 ca PASS; chưa thay bằng runtime proof |
| Compile classpath | r1-compile-classpath-equivalence.json | Classpath application khớp class trong JAR đã pin |
| Transport | r1-runtime-artifact-pins.json | 8 class biên dịch lại trùng byte; không đổi application JAR |
| Lab tồn đầu kỳ | inherited-lab-expected-queues.json | 212 ERROR Originals từ journal BASE; hiện là expected, chờ xác minh API sau RESUME |
| SQL tồn đầu kỳ | BASE/security-api02-binary-after.json | Mốc 1.914 dòng; chờ SELECT độc lập trên instance sau RESUME |
| Producer toàn tuyến R1 | Chưa chạy | NOT_RUN |

Các file bằng chứng nêu trên nằm tại `dataflow/runtime/target/g3-final-r1-20261231T012658267Z-5c4453ce/`. Các tập Java/SQL/ACK lịch sử trong BASE được ghi nhận là inherited, không phải test R1 mới. NiFi core có 18 instances/10types/2PG; lab phụ không cộng vào core và không đọc inbox. Opaque16 vẫn UNKNOWN, không so secret hoặc mask.

Sổ chờ R1 phải dùng clock đơn điệu/QPC, charge cả tái đo, union interval không cộng trùng, giữ thời gian qua crash/resume và chừa biên shutdown/IO. Không ghi tiếp ledger RAM của BASE hoặc tự mở thêm cửa sổ.


### R1 checkpoint 004 — 2026-12-31T02:29:23.719Z

- Hai full-stack attempt 01/02 được giữ FAIL_RECORDED; 0 request nghiệp vụ, 1.914 dòng DB trước/sau, không mất/sửa ngoài phép. Lỗi thuộc runner: thiếu bản sao source chính thức và chọn snapshot core trước lúc có ACK lab.
- Probe current-revision02 đã RESUME đúng NiFi hai lần, A/B không ghi cấu hình trước B, semantic diff 0; strict diff 8 là thứ tự controllerServiceApis/dependencies theo POL01, không xóa trường hoặc sort toàn graph. Tất cả 16 opaque values vẫn UNKNOWN.
- 212 ERROR Originals giữ đúng UUID/hash/bytes/attributes/queue; auxiliary projection không đổi; hai lần dừng exit 0, monitor PASS. Probe current-revision01 dừng trước start do nhãn runner có chữ hoa, giữ lịch sử lỗi.
- R1 reference guard có 11 test PASS. Đã bắt đầu r1-boundaries03 để tiếp tục đúng CSV21 và JSON21; chưa ghi kết quả E2E cho các ca này. Không nâng task/Gate A từ probe.

### R1 checkpoint 005 — bằng chứng mới và giới hạn tài nguyên

| Phạm vi | Kết quả | Proof trong thư mục R1 |
|---|---|---|
| CSV21 reserved, JSON21 | PASS full producer/NiFi/JAR/MySQL/ACK, 20 + 1, 21 terminal mỗi run | `r1-boundaries04-BOUNDARY_CSV_21-proof.json`, `r1-boundaries04-BOUNDARY_JSON_21-proof.json` |
| MANIFEST_CHECK | PASS read-only, 0 receipt riêng | Các before/after manifest SQL của lượt 04 |
| Dữ liệu cũ/mới | 1.914 → 2.144; loss 0; unauthorized delta 0; 230 dòng mới có registration | `r1-boundaries04-binary-preservation.json`, `r1-boundaries04-insert-registration-independent-review.json` |
| Cleanup | PASS; monitor tới clean stop; không OOM/swap | `r1-boundaries04-result.json`, `r1-boundaries04-monitor-final.json`, các exit audit |
| RAM lượt 04 | min Available 3.332.775.936 byte; max used 80,22008475793812% | `r1-boundaries04-monitor-final.json` và samples; **chưa đạt ≤80%** |
| Auxiliary JSON boundary | 8 PASS; không bỏ trường REST hiện hữu; null/absent khác nhau | `r1-aux-json-boundary02.xml` |
| Registration/queue guard | 13 test mới PASS + 11 reference guard regression PASS | `r1-preservation-guard01.xml`; 11 regression không cộng lại như test mới |
| Phạm vi tiếp tục | Matrix positive đang chạy; negative/fault/restart/5×200 còn thiếu | `checkpoint-005.json`; DF-TC-083/Gate B–E chưa nâng |

### Bổ sung matrix / transport pool / recovery — chưa nghiệm thu G3

| Phạm vi | Actual | Proof R1 |
|---|---|---|
| CSV/JSON 0/1/19/20/200; CSV Unicode | 11 proof producer E2E PASS; giữ matrix tổng FAIL vì ca cuối có transport retry ngoài expected | `r1-matrix01-*-proof.json`, `r1-matrix01-result.json` |
| Bảo toàn sau matrix | 2.144 → 4.696 dòng, loss 0, unauthorized delta 0 | `r1-matrix01-binary-preservation.json`, registered insertion proof |
| Relay lifetime | 300 giây so với pool cũ 600 giây; adapter riêng mới 180 giây, không thay relay | `r1-pool-runtime-artifact-pins.json`, source change và compile proof |
| Pool runtime regression | Một bài, 12 phép đo/331 giây; 12 HTTP 200; sáu helper exit 0; DB không đổi | `r1-pool-probe01-result.json`, `r1-pool-probe01-relay-lifecycle.json`, business preservation |
| Historical helper exit | Bảy exit 91; actual child exit UNKNOWN, PID sau đó không còn | `r1-matrix01-legacy-relay-process-review.json` |
| Unicode JSON / business-invalid | Ba proof mới PASS trên pool adapter cuối | `r1-recovery01-UNICODE_TASKS_POOL_REGRESSION-proof.json`, `r1-recovery01-BUSINESS_INVALID_JOURNAL-proof.json`, `r1-recovery01-BUSINESS_INVALID_TASKS-proof.json` |
| Generation replay COMPLETE | PREPARE cached 200; MANIFEST_CHECK 409; runner timeout, chưa tuyên bố full replay PASS | `r1-recovery01-wire-events.jsonl`, final boundary queues; `IngestChunkService` hiện hành |
| Recovery preservation / cleanup | 4.696 → 4.743, loss 0, unauthorized delta 0; containers exit 0 | `r1-recovery01-binary-preservation.json`, `r1-recovery01-monitor-final.json` |
| Runtime đang tiếp tục | Postcommit loss/restart và ACK byte boundaries | `r1-postcommit01-*`; chưa nâng task/Gate |

Không dùng draft ERROR archive hoặc các model dành cho draft làm bằng chứng nghiệm thu. Đề xuất direct MySQL stream bị automatic approval review từ chối và không được áp dụng; relay cũ được giữ nguyên.

### R1 checkpoint 009 — postcommit/ACK: kết quả và cleanup tách riêng

| Ca | Actual | Proof R1 |
|---|---|---|
| C-F04-08 | PREPARE 201 đã commit → mất ACK → Original retry 1 → NiFi restart → cached 200; 1 terminal, 2 receipt, không effect mới từ replay | `r1-postcommit01-C-F04-08_PREPARE_ACK_LOSS_RESTART-proof.json` |
| C-F04-09 | Last CHUNK21 đã COMPLETE trước fault; cùng UUID/body/key qua restart; 21 terminal, 2 CHUNK + 1 PREPARE receipt, replay không tăng effect | `r1-postcommit01-C-F04-09_LAST_CHUNK21_ACK_LOSS_RESTART-proof.json` |
| MANIFEST ACK 4.096 | Một lần gửi, accepted; read-only | `r1-postcommit01-REAL_MANIFEST_ACK_4096-proof.json` |
| MANIFEST ACK 4.097 | Prefix 4.096 JSON hợp lệ, chunked; bị từ chối rồi retry, read-only, 0 receipt MANIFEST | `r1-postcommit01-C-F01-11_REAL_MANIFEST_ACK_4097_RETRY-proof.json` |
| CHUNK ACK 4.096 | Chunked, một lần gửi, accepted | `r1-postcommit01-REAL_CHUNK_ACK_4096-proof.json` |
| CHUNK ACK 4.097 | Content-Length, prefix 4.096 JSON hợp lệ; bị từ chối, retry lấy receipt gốc, SQL không thêm effect | `r1-postcommit01-C-F01-10_REAL_CHUNK_ACK_4097_RETRY-proof.json` |
| DB preservation | 4.743 → 4.918; loss 0, unauthorized delta 0 | `r1-postcommit01-binary-preservation.json`, registered insertion proof, `db-anchor-0007.json` |
| Container / monitor | Cả hai container exit 0; không OOM/restart ngoài kiểm soát; monitor tới clean stop | `r1-postcommit01-monitor-final.json` |
| Helper limitation | Một actual child exit 141, closed, timeout false; không được báo tất cả helper exit 0 | Audit `0530-owned-mysql-tls-bytes` trong `r1-postcommit01-result.json` |
| RAM | Available min 2.682.785.792 byte; max used 84,07775482138868%; DF-NFR-009 ≤80% chưa được chứng minh | Monitor samples/final của lượt postcommit |
| Tiếp tục | `r1-bulk01` đang chạy, chưa chốt T009 | Chỉ ghi PASS sau timeline, queued restart, 1.000 terminal / 55 receipt / 60 initial HTTP thực tế |

### R1 checkpoint 010 — observer correction, không xóa lịch sử

| Nội dung | Actual | Evidence R1 |
|---|---|---|
| `r1-bulk01` | Controlled stop vì thiếu phép đo tuổi queue; giữ FAIL_RECORDED; 0 HTTP nghiệp vụ | `r1-bulk01-coordinator-stop-request.json`, `r1-bulk01-result.json` |
| Pending inputs | 4 RAW Original đúng UUID/hash/binding, không phát lại | `r1-bulk01-final-core-queues.json`, `r1-bulk-resume-plan.json` |
| DB / cleanup | 4.918 → 4.918, loss 0, unauthorized delta 0; containers và helper actual exit 0 | `r1-bulk01-binary-preservation.json`, monitor final, audit |
| Tuổi queue mới | Thu REST `queuedDuration`; phải calibrate bằng cùng UUID và monotonic delta trên runtime | `r1-bulk-observation-policy.mjs`; runtime còn chờ |
| Không COMPLETE sớm | Actual ACK từng CHUNK, chỉ COMPLETE sau 10 unit riêng; receipt SQL cuối phải khớp body đã quan sát | Observer mới; chưa nhận PASS từ model |
| Guard regression | 17 model PASS: sai UUID/queue/hash/binding, ERROR không được phép tiêu thụ, tuổi thiếu/sai đơn vị và progress sai | `r1-pending-bulk-observer01.xml` |
| Resume hiện tại | `r1-bulk02` đang chạy; 4 RAW được tiếp tục, chỉ file thứ năm được phát lần đầu sau reconciliation | `r1-run-five-by-200-resume.mjs`, source preparation và runtime pins |
| Sổ chờ | 819.782 ms đã dùng / 980.218 ms còn lại tại screening Spring lượt 01; không phải snapshot hiện tại nếu lượt sau đã chờ thêm | `r1-bulk01-spring-start-screen-summary.json`, `ram-wait-r1.jsonl` |

Nguồn REST tham khảo đúng [NiFi 2.13.0](https://nifi.apache.org/nifi-docs/rest-api.html); sự có mặt của trường DTO không thay thế phép đo runtime hoặc việc calibrate đơn vị. Chưa nâng T009, Gate A hoặc G3 từ bước chuẩn bị observer.

### R1 checkpoint 011 — actual API shape và revision sau recovery

| Kiểm tra | Actual | Evidence R1 |
|---|---|---|
| Bulk02 | FAIL_RECORDED trước business HTTP, context con chưa được trả về sau controlled stop; DB 4.918 → 4.918 | `r1-bulk02-result.json`, binary preservation |
| Trả context gốc | Một phép binding restore thành công; helper kiểm queue sau đó sai phase nên tổng lượt vẫn FAIL_RECORDED | `r1-context-recovery01-recovered-global-comparison.json`, result |
| Fresh A/B, full auxiliary | PASS; strict 4 / semantic 0, opaque 16 UNKNOWN; 0 config write, 0 business request | `r1-queued-revision01-proof.json`, A/B core, A/B aux comparison |
| Queue bảo toàn | Bốn RAW + 212 ERROR auxiliary + một ERROR manifest ngoài core; không drain ERROR | Queue snapshots của `r1-queued-revision01` |
| Thu dọn queued revision | PASS monitor tới clean stop, không OOM/restart ngoài dự kiến | `r1-queued-revision01-monitor-final.json`, independent exit audits |
| Context inheritance guard | Sáu local parameter và parent thực tế kiểm riêng; 13 model v2 PASS; tập model cũ được giữ nhưng không dùng chứng minh shape runtime | `r1-case-pre-c-v2-02.xml`, `r1-case-chain-v2-source-change.json` |
| Bulk03 / Bulk04 | 03 lỗi quyền Docker sandbox trước start; 04 đang tiếp tục đúng pending inputs qua quyền thực thi cần thiết | `r1-bulk03-result.json`, `r1-bulk04-runtime-source-pins.json` |

Chưa nâng T005–T010 hoặc Gate A từ các probe này. Nguồn ứng dụng và core flow không thay đổi bởi R1.

### R1 checkpoint 012 — resource stop trước tải và sampler mới

| Phạm vi | Actual | Evidence R1 |
|---|---|---|
| Bulk04 | FAIL_RECORDED do monitor resource budget; thiếu 29.322.650 byte tại mẫu gây dừng, 0 business HTTP/producer publication mới | `r1-bulk04-admission-stop.json`, monitor samples, result |
| Cleanup | Hai container stopped/exit 0, không OOM hoặc automatic restart, monitor cleanup errors rỗng | `r1-bulk04-monitor-final.json`, independent exit audit |
| SQL sau Bulk04 | NOT_VERIFIED ở lượt này: monitor đã dừng DB trước observer cuối; giữ lỗi đọc thay vì báo preservation PASS | `r1-bulk04-preservation-error.json` |
| Tối ưu sampler | Bỏ một PowerShell trung gian cho đúng role telemetry; giữ sampler, guard và resource cap | `r1-single-sampler-source-change.json` và preimage |
| Actual sampler | Working set 187.379.712 → 93.761.536 byte trong phép đo đôi; Node quan sát actual exit 0 | `r1-single-sampler-runtime-proof01.json` |
| Kiểm thử | 10 sampler checks PASS, 7 helper regression PASS; giữ XML đỏ của thử trong sandbox | `r1-single-sampler02.xml`, `r1-helper-after-sampler01.xml`, `r1-single-sampler01.xml` |
| Tiếp tục | Bulk05 đang chạy cùng bốn RAW và cùng ledger; không hạ điều kiện để ép chạy | `r1-bulk05-runtime-source-pins.json` |

### R1 checkpoint 014 — backend admission và observer

| Phạm vi | Actual | Evidence R1 |
|---|---|---|
| Bảo toàn sau Bulk04 | Binary anchor 4.918 dòng khớp ở lần đọc trước Bulk05 | `r1-bulk05-database-anchor-validation.json` |
| Nguồn thứ năm | Đã phát đúng một lần; generation `a554f6ee-b826-4b8c-af8e-facaa1a768f3` | `r1-bulk05-resumed-five-source-plan.json`, producer proof |
| Bulk05 | FAIL_RECORDED; 4 PREPARE 201 và 1 MANIFEST native 429; chưa có CHUNK commit | `r1-bulk05-wire-events.jsonl`, scope snapshots |
| Nguyên nhân | Request bắt đầu cách một giây vẫn có thể overlap; backend có Semaphore(1). Observer assertion đóng response trước khi gửi native429 | `r1-bulk05-root-cause-and-continuation.json`, source và relay pins |
| NiFi thực nhận | MANIFEST Original giữ IOException, không có client status429; RAW thứ năm ở nhánh TRANSIENT | `r1-bulk05-final-core-queues.json` |
| SQL và raw | 4.918 → 5.734, loss 0, unauthorized delta 0; raw anchor được giữ | `r1-bulk05-binary-preservation.json`, final raw audit, anchor0010 |
| Cleanup | Monitor clean stop PASS; hai container exit 0, OOM false, automatic restart 0 | `r1-bulk05-monitor-final.json` |
| Sửa runner | Tuần tự một request qua backend tới khi nhận xong; observer không đổi/làm mất native ACK khi assertion lỗi; 12 checks PASS | `r1-serial-business01.xml`, module source pins |
| Resume | Bulk06 tiếp tục năm Original, không producer publication mới; chưa kết luận T009/Gate A | `r1-run-five-by-200-continue5.mjs`, runtime pins |

### R1 checkpoint 015 — không dùng stale queue làm A của guard hiện tại

| Nội dung | Actual | Evidence R1 |
|---|---|---|
| Bulk06 | FAIL_RECORDED vì old A bốn RAW so với current năm unit; 0 business HTTP | `r1-bulk06-failure.json`, result |
| DB / cleanup | 5.734 → 5.734, loss 0, unauthorized delta 0; monitor tới clean stop PASS | `r1-bulk06-binary-preservation.json`, monitor final |
| Fix | Fresh A/B thực tế qua restart mềm cùng ID, full auxiliary, before any config/enable; sau đó mới MySQL/JAR | `r1-fresh-combined-ab.mjs`, `r1-combined-harness6.mjs` |
| Guard regression | 8 PASS; giữ nguyên `assertR1CoreStopped` và `passiveServiceGuard`, không sort/xóa metadata | `r1-fresh-combined-ab01.xml` |
| Coverage tạm | 11/20 canonical rows có producer proof; 9 còn thiếu, không dùng native429 ngoài dự kiến thay canonical HTTP429 | `r1-current-producer20-coverage01.json` |
| Đang chạy | Bulk07 với nguyên năm generation; chưa báo runtime A/B hoặc benchmark PASS | `r1-bulk07-runtime-source-pins.json` |

### R1 checkpoint 017 — queue32 và guard tiếp tục run

| Hạng mục | Actual | Evidence R1 |
|---|---|---|
| Readback sau07 | MySQL-only PASS; 5.938 dòng, 55 backup sentinel và raw được giữ | r1-interrupted07-readback02-proof.json |
| Restart08 | Fresh A/B23 unit strict0/semantic0, opaque16 UNKNOWN | r1-bulk08-fresh-A-B-proof.json |
| Tiến độ08 | Sáu CHUNK200,120terminal; DB capture6.196;32Original giữ lại | r1-bulk08-wire-events.jsonl, binary-after, final-core-queues |
| Lỗi08 | Runner giữ007 làm đầy MANIFEST edge; overall FAIL_RECORDED | r1-bulk08-failure-diagnostics.json, failure.json |
| Guard bổ sung |10PASS, từng receipt/body/ordinal/native/counter; current SQL readback chờ09 | r1-batch-continuation02.xml |
| Cleanup08 | Monitor tới clean stop PASS; hai container exit0,OOMfalse | r1-bulk08-monitor-final.json, independent exit audit |
| Tiếp nhận17 | 0PID runtime và0listener riêng; passive8080 không listener | r1-resume17-process-and-listener-review.json |
| Resume09 | Giữ publication/generation/counter; chưa nghiệm thu | r1-bulk09-runtime-source-pins.json |

Sửa encoding riêng đoạn checkpoint017 do lượt này tạo; giữ preimage và hash prefix trước017 trong r1-checkpoint017-encoding-preimages.json. Không thay nội dung các checkpoint trước.

## R1 final verification — PARTIAL_RUNTIME_BLOCKED (2026-12-31T09:48:54.452Z)

| Nhóm | Actual | Proof |
|---|---|---|
| Task/dependency/AC |4PASS,5PARTIAL,1BLOCKED,0FAIL;54variant giữ owner|[AC](../../../runtime/target/g3-final-r1-20261231T012658267Z-5c4453ce/final-task-ac-review.json)|
| Producer |23 physical functional proof;11/20canonical;9còn thiếu|[20case](../../../runtime/target/g3-final-r1-20261231T012658267Z-5c4453ce/final-producer-20-case-ledger.json)|
| Boundary |CSV21/JSON21 đều20+1;0/1/19/20/200 vàUnicode đã chứng minh|[Ledger](../../../runtime/target/g3-final-r1-20261231T012658267Z-5c4453ce/final-runtime-case-ledger.json)|
| Fault sau commit |PREPARE/CHUNK lostACK restart;4096/4097 cho hai mode PASS functional|[Postcommit](../../../runtime/target/g3-final-r1-20261231T012658267Z-5c4453ce/r1-postcommit01-result.json)|
| Benchmark |5file cũ;120/1000terminal,11/55receipts;32Original chưa drain|[DB/queue](../../../runtime/target/g3-final-r1-20261231T012658267Z-5c4453ce/final-database-queue-preservation.json)|
| Bulk09 |0business request;DB6196→6196;JAR chưa start vìRAM|[Result](../../../runtime/target/g3-final-r1-20261231T012658267Z-5c4453ce/r1-bulk09-result.json)|
| RAM |Available4326088704,required5523037594,thiếu1196948890byte|[Mẫu mới](../../../runtime/target/g3-final-r1-20261231T012658267Z-5c4453ce/r1-close18-resource-observation.json)|
| Wait |1766009/1800000ms;còn33991ms,không đủ bounded cycle khi vẫn thiếu|[Resources](../../../runtime/target/g3-final-r1-20261231T012658267Z-5c4453ce/final-resource-statistics.json)|
| NFR |Usedmax86,910385%;NFR chưaPASS;TC083/G9 NOT_RUN|[Runtime audit](../../../runtime/target/g3-final-r1-20261231T012658267Z-5c4453ce/r1-final18-runtime-source-audit.json)|
| A/B |Lateststrict4/semantic0,opaque16UNKNOWN;0config trướcB;C09NOT_REACHED|[A/B09](../../../runtime/target/g3-final-r1-20261231T012658267Z-5c4453ce/r1-bulk09-fresh-A-B-proof.json)|
| XML R1 |243unique PASS,0FAIL/ERROR/SKIP chọn;11duplicate không cộng;giữ6failure row lịch sử|[XML](../../../runtime/target/g3-final-r1-20261231T012658267Z-5c4453ce/final-junit-review.json)|
| Runtime attempts |6PASS,17FAIL_RECORDED;không coi là17productbug|[Runtime ledger](../../../runtime/target/g3-final-r1-20261231T012658267Z-5c4453ce/final-runtime-case-ledger.json)|
| SQL preservation |14anchor,1914→6196dòng,loss0/unauthorized0 theo phạm vi đo|[Preservation](../../../runtime/target/g3-final-r1-20261231T012658267Z-5c4453ce/final-database-queue-preservation.json)|
| Raw |12anchorblob giữ;legacyMISSING không sửa/không tuyên bố cóđủfile|[Raw](../../../runtime/target/g3-final-r1-20261231T012658267Z-5c4453ce/r1-bulk09-final-raw-audit.json)|
| Cleanup |Hai containerstopped exit0,OOMfalse;helperUNKNOWN/nonzero vẫn giữ|[Monitor09](../../../runtime/target/g3-final-r1-20261231T012658267Z-5c4453ce/r1-bulk09-monitor-final.json)|
| Source/safety |1374pins và94427BASEfiles khớp;89outsidecontainer giữ;source/Git/AIactions0|[Safety](../../../runtime/target/g3-final-r1-20261231T012658267Z-5c4453ce/r1-final18-runtime-source-audit.json)|

Inherited selected:199Java,291model/component,30SQL;6TLS,11APIgroup/29request,94HTTPsynthetic,152NiFivector và1pendingretry. Không cộng chúng thành tổngE2E. T010 giữ technical retention/expiry proof, chưa đóng dependencyT009. Gate0PARTIAL, GateAcorePARTIAL/FullNOT_ACCEPTED, B–ENOT_RUN. G4/G5 giữ trạng thái và ngoại lệ lịch sử. SKIP và XML đỏ cũ không xóa.

[Checkpoint](../../../runtime/target/g3-final-r1-20261231T012658267Z-5c4453ce/checkpoint-final.json); [Resume](../../../runtime/target/g3-final-r1-20261231T012658267Z-5c4453ce/final-correction-and-resume-plan.json). Phần kiểm process/listener, tài liệu/secret scan và manifest được ghi trong artifact cuối sau khi append báo cáo; xem receipt đóng gói tiếp theo. Không tự chạy G4/G9/G6.

### Receipt đóng gói và trạng thái máy cuối

- Process/listener review:0 owned runtime PID còn sống,0 listener riêng; passive8080 không listener. Kiểm theo PID+creation time, không truy cập HTTP8080.
- QA lần1 đã kiểm103.466 text/artifact public,0 finding trong4nhóm pattern,0lỗi Markdown/link,1374pins khớp; không đọc/decrypt credential thêm để so sánh. Đây là scan hữu hạn, không chứng minh không có mọi dạng secret chưa biết. Kết quả lần1 ở final-documentation-public-qa.json; sau receipt này chạy QA lần2 vào final-documentation-public-qa-v2.json để hash khớp văn bản cuối.
-15 Spring JVM start thực tế có owner R1, ngoài26NiFi/18MySQL RESUME.0 owned runtime còn sống. Giữ nguyên các exit UNKNOWN/141/1 lịch sử.
- Manifest public ở final-evidence-manifest.json và hash ở final-evidence-manifest.sha256, loại private/cache/binary inputs theo phạm vi được ghi; không ZIP/upload hoặc thay BASE niêm phong.

G3_FINAL_R1_STATUS = PARTIAL_RUNTIME_BLOCKED
TASKS_PASS_PARTIAL_BLOCKED_FAILED = 4/5/1/0
GATE_0 / GATE_A_CORE / FULL_GATE_A / GATES_B_TO_E = PARTIAL / PARTIAL / NOT_ACCEPTED / NOT_RUN
FIX02A_STRICT_SEMANTIC / OPAQUE_UNKNOWN / SNAPSHOT_C = LATEST_4/0 (prior08_0/0) / 16_UNKNOWN / CURRENT09_NOT_REACHED;PRIOR_C_PROOF_RETAINED
FIX02B_PRODUCER_E2E / SCENARIOS_COVERED = 23_NEW_PHYSICAL_FUNCTIONAL_PROOFS / 11_OF_20_WITH_INHERITED_S10
CSV21 / JSON21 / S10_EVIDENCE = PASS_20+1 / PASS_20+1 / INHERITED_FUNCTIONAL_PASS_WITH_HISTORICAL_CLEANUP_FAILURE
F04_08 / F04_09 / F04_14 / F01_10_11 = FUNCTIONAL_PASS / FUNCTIONAL_PASS / NOT_RUN_PRODUCER / FUNCTIONAL_PASS_BOTH_MODES
ACK_4096_4097 / MAX_ATTEMPTS / RETRY_409_429 = REAL_BACKEND_FUNCTIONAL_PASS / 3_POLICY;NOT_ALL_PRODUCER_NEGATIVES_RUN / SYNTHETIC_NIFI_PASS;PRODUCER_NOT_RUN
FIVE_BY_200 / BACK_PRESSURE / TERMINAL / RECEIPTS / INITIAL_HTTP = PARTIAL / REAL_HELD_QUEUE_AND_RESTART_PROVED;DRAIN_NOT_DONE / 120_OF_1000 / 11_OF_55 / 60_REQUIRED_UNITS_NOT_FINISHED;16_BACKEND_REQUESTS_RECORDED
RETENTION / REPLAY / DUPLICATE_EFFECTS = INHERITED_5_SQL_PASS / BACKEND_SQL_AND_POSTCOMMIT_FUNCTIONAL_PASS;GENERATION_PRODUCER_PENDING / 0_IN_ACCEPTED_LOSTACK_CASES;BENCHMARK_INCOMPLETE
RAM_RESERVE_R1 = 5%
WAIT_LIMIT_MS_R1 = 1800000
WAIT_USED_MS / WAIT_REMAINING_MS / AVAILABLE_MIN_BYTES / USED_MAX_PERCENT = 1766009 / 33991 / 2205507584 / 86.91038524191845
DF_NFR_009 / DF_TC_083 / OOM / SWAP = NOT_VERIFIED / NOT_RUN_G9 / 0_OBSERVED / CGROUP_0;WINDOWS_PAGING_UNKNOWN
REUSED_CONTAINER_FULL_IDS = NIFI59d2f76dbd362d5c57f9fa975fccf8c745f4bd0f3169fe58ba4363d02d80bd79;MYSQL9ea40a66916c7ebcab84431340e8705c0bde667285a2b26b1478def67be1c2cb
NEW_CONTAINERS / NEW_VOLUMES_NETWORKS_DATABASES = 0 / 0
STARTS / CONTROLLED_RESTARTS / UNEXPECTED_RESTARTS = NIFI26_MYSQL18_SPRING15 / SAME_ID_SUBSEQUENT_RESUMES_NIFI25_MYSQL17;NOT_ALL_ARE_FAULT_RESTARTS / 0_ENGINE_AUTORESTARTS
DB_ROWS_BEFORE_AFTER / LOSS / UNAUTHORIZED_DELTA / QUEUE_PRESERVATION = 1914_TO_6196 / 0_IN_SCOPED_PROOF / 0_IN_REGISTERED_ANCHOR_CHAIN / 32CORE_1BOUNDARY_212AUX_RETAINED_AT_FINAL_PASSIVE_B_NO_LATER_SCHEDULING
G4_G5_DRIFT / AI_8080_ACTIONS / OBSERVED_CHANGES = 0_PROTECTED_PINS / 0 / 89_OUTSIDE_CONTAINERS_UNCHANGED;PASSIVE8080_EMPTY
CLEANUP / HISTORICAL_LIMITATIONS / REMAINING_BLOCKERS = OWNED_RUNTIME_STOPPED_EXIT0_NO_LIVE_HELPERS / HISTORICAL_UNKNOWN_AND_NONZERO_EXITS_AND_RAW_MISSING_PRESERVED / RAM_1196948890_BYTES_SHORT_AND_REQUIRED_RUNTIME_MATRIX_PENDING
G6_ACTIONS = 0
STOPPED_AT = G3

Các dòng trên là dữ liệu trạng thái, không thay ma trận AC hoặc các giới hạn đã nêu. Bản resume giữ nguyên32Original, sáu CHUNK đã commit, generation/key/hash/counter và14anchor; không reset hoặc cấp lại30phút chờ.
