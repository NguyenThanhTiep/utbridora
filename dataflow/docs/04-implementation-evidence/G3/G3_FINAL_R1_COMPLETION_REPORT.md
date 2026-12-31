# G3-FINAL-R1 — Báo cáo tiếp tục nghiệm thu G3

## Checkpoint tiếp nhận — 31/12/2026 (+07)

**IN_PROGRESS; chưa nghiệm thu R1 hoặc nâng Gate A.** Quyền theo chỉ thị G3-FINAL-R1 của chủ dự án. Một Codex, không agent; dừng tại G3.

Worktree `utbridora-dataflow`, branch `feature/utb-dataflow`, HEAD `472257eff07edcb3ea4bb2091a5106396665ad78`. Giữ toàn bộ thay đổi kế thừa. Không sửa source ứng dụng/native/frontend/G4/G5, migration, POM, SRS/RTM hoặc Git.

- [Authorization R1](../../../runtime/target/g3-final-r1-20261231T012658267Z-5c4453ce/authorization.json).
- [Xác minh BASE và 1.374 pins](../../../runtime/target/g3-final-r1-20261231T012658267Z-5c4453ce/base-input-verification.json).
- [Hiện trạng tiếp quản chỉ đọc](../../../runtime/target/g3-final-r1-20261231T012658267Z-5c4453ce/initial-adoption-proof.json).
- [Ma trận task/AC/dependency trước runtime](../../../runtime/target/g3-final-r1-20261231T012658267Z-5c4453ce/r1-task-ac-matrix.json).
- [Checkpoint chuẩn bị](../../../runtime/target/g3-final-r1-20261231T012658267Z-5c4453ce/checkpoint-001-prepared.json).

BASE duy nhất là `g3-final-20261230T113419156Z-ce78bc0b`; R1 không ghi đè manifest, runner, claim hoặc artifact public đã niêm phong của BASE. Hai ID được tiếp quản từ checkpoint đã pin, đều stopped/exit0 tại intake. Không tạo container, schema, database, network hoặc volume; không dùng tài nguyên G1–G5 khác hay AI/8080. Metadata 89 container ngoài phạm vi và listener8080 ở thời điểm intake khớp BASE; nội dung DB/volume ngoài BASE không đọc.

R1 có ngân sách chờ tài nguyên riêng tối đa 1.800.000 ms; chưa dùng tại checkpoint này. Reserve5% chỉ cho R1; mặc định20% giữ nguyên. Không giảm cap NiFi2GiB/heap1GiB/CPU2, MySQL1GiB/CPU1, wholeSpring≥768MiB hoặc helper≥768MiB và margin256MiB.

Kế thừa T001–T004 PASS và các proof đúng source theo báo cáo G3-FINAL; không đếm lại thành kết quả R1. T005–T008/T010 PARTIAL, T009 BLOCKED; full Gate A chưa nghiệm thu. Giữ lịch sử attempt đỏ, SKIP và helper exit UNKNOWN, kết luận và ngoại lệ G4/G5.

Đã biên dịch lại bốn source transport vào R1: tám class trùng byte với transport đã thử; JAR giữ SHA-256 `270b41cff291b5b2d6400085f58d5fb3e2f7d4fae878bd135bb131b96ed2fe56`. Xem [artifact pins](../../../runtime/target/g3-final-r1-20261231T012658267Z-5c4453ce/r1-runtime-artifact-pins.json). Đây là compile proof, chưa là E2E.

Bước kế tiếp: lease R1 độc quyền; admission mới; RESUME NiFi và snapshot/212 ERROR Originals thụ động; RESUME đúng MySQL, đối chiếu binary-safe 1.914 dòng và V1–V3; chạy JAR thật rồi CSV21 đang dở, JSON21 và các phần còn thiếu. Chưa phát lại S10 hoặc fixture CSV21; phải reconcile trước producer.


### R1 checkpoint 004 — 2026-12-31T02:29:23.719Z

- Hai full-stack attempt 01/02 được giữ FAIL_RECORDED; 0 request nghiệp vụ, 1.914 dòng DB trước/sau, không mất/sửa ngoài phép. Lỗi thuộc runner: thiếu bản sao source chính thức và chọn snapshot core trước lúc có ACK lab.
- Probe current-revision02 đã RESUME đúng NiFi hai lần, A/B không ghi cấu hình trước B, semantic diff 0; strict diff 8 là thứ tự controllerServiceApis/dependencies theo POL01, không xóa trường hoặc sort toàn graph. Tất cả 16 opaque values vẫn UNKNOWN.
- 212 ERROR Originals giữ đúng UUID/hash/bytes/attributes/queue; auxiliary projection không đổi; hai lần dừng exit 0, monitor PASS. Probe current-revision01 dừng trước start do nhãn runner có chữ hoa, giữ lịch sử lỗi.
- R1 reference guard có 11 test PASS. Đã bắt đầu r1-boundaries03 để tiếp tục đúng CSV21 và JSON21; chưa ghi kết quả E2E cho các ca này. Không nâng task/Gate A từ probe.

### R1 checkpoint 005 — CSV21 và JSON21 đã chạy toàn tuyến

- `r1-boundaries03` giữ FAIL_RECORDED trước request nghiệp vụ: helper auxiliary thêm `undefined` cho `selectedRelationships` của connection xuất phát từ port; JSON lưu không có trường này. Ranh giới mới chỉ chấp nhận đúng trường helper đó với connection/source/type/group đã pin, giữ mọi giá trị JSON hiện hữu; 8 regression PASS tại `r1-aux-json-boundary02.xml`.
- `r1-boundaries04`: CSV21 đúng case/generation kế thừa và JSON21 mới đều PASS thực tế producer → ListFile/FetchFile → PG-01/PG-02 → HTTPS JAR → MySQL → ACK. Mỗi run: 21 terminal/21 accepted, split 20 + 1, 2 CHUNK receipt + 1 PREPARE receipt, 4 request; MANIFEST_CHECK read-only. `fragment.index == df.chunk.seq` là 0, 1; JSON giữ native records. Không phát lại S10.
- DB: 1.914 → 2.144 dòng; 0 mất dòng, 0 delta ngoài phép. Kiểm độc lập thêm: cả 230 dòng mới gắn được với generation/hash/run/occurrence hoặc source version/result đã đăng ký. 12 immutable `.blob` đã pin trước request R1 đầu tiên; anchor chọn nhầm đuôi `.raw` trước đó ghi 0 được giữ như lỗi chọn dữ liệu của observer, không dùng làm proof bảo toàn raw.
- Cleanup lượt 04 PASS; NiFi/MySQL/JAR dừng sạch, monitor quan sát exit độc lập, không OOM/swap/restart ngoài dự kiến. RAM thấp nhất 3.332.775.936 byte; dùng RAM cao nhất **80,22008475793812%**. Resource guard 5% của R1 được giữ; lượt này **không chứng minh đạt ngưỡng ≤80% của DF-NFR-009**. DF-TC-083 chính thức vẫn thuộc G9, NOT_RUN.
- Đang chạy `r1-matrix01` cho các biên và native/replay còn lại. Dự kiến dừng nội bộ sau phần positive để bổ sung holding fixture bảo toàn ERROR trước khi chạy nhiều negative cases; không tự xóa ERROR hay tăng threshold core để giải phóng queue. Chưa nâng task/Gate A.

### R1 cập nhật sau checkpoint 006 — matrix, pool và recovery

- `r1-matrix01` có 11 proof producer E2E hoàn chỉnh: CSV/JSON 0, 1, 19, 20, 200 và CSV Unicode/BOM/multiline. JSON Unicode đã COMPLETE và giữ native, nhưng assertion số request phát hiện PREPARE 503 → 201; lượt tổng giữ FAIL_RECORDED, không xóa lần gửi lỗi. DB 2.144 → 4.696 dòng; loss 0, unauthorized delta 0.
- Nguyên nhân transport: relay MySQL đã kiểm chứng giới hạn mỗi helper 300 giây, còn Hikari adapter có maxLifetime 600 giây. Bảy helper lịch sử có exit 91 và exit con UNKNOWN; kiểm tra PID/creation time sau đó không còn tiến trình nhưng không suy ngược thành exit 0.
- Bản sao adapter ngoài JAR đổi duy nhất maxLifetime 600 → 180 giây, giữ nguyên relay và ứng dụng. Bảy trên tám class byte-identical; class ngoài chứa hằng số lifetime thay đổi. `r1-pool-probe01`: JAR thật, MySQL thật, 12 phép đo read-only trong 331 giây, đều HTTP 200, hash response không đổi, DB 4.696 → 4.696; sáu relay helper quan sát exit 0. Đây là một bài hồi quy transport, không tính thành 12 ca producer E2E.
- Đề xuất thay relay bằng Docker Engine stream trực tiếp đã bị automatic approval review từ chối vì trái yêu cầu giữ relay đã xác minh. Không áp dụng đề xuất đó; phương án adapter lifetime với relay nguyên vẹn đã được kiểm chứng thay thế.
- `r1-recovery01` hoàn tất bốn producer proof: JSON Unicode trên adapter đã sửa, Journal/Tasks business-invalid và GENERATION_INITIAL. Sau đó GENERATION_REPLAY nhận PREPARE 200 cached rồi MANIFEST_CHECK 409 `DF_MANIFEST_CONFLICT`; runner chờ CHUNK nên hết hạn hữu hạn. Source bất biến `IngestChunkService` chỉ cho MANIFEST_CHECK khi PREPARED hoặc COMPLETE có count 0. Giữ nguyên lượt FAIL_RECORDED và ERROR Original, không sửa source bất biến để né hợp đồng.
- Recovery DB 4.696 → 4.743; loss 0, unauthorized delta 0. NiFi/MySQL exit 0, monitor clean stop; Available tối thiểu 3.292.585.984 byte, max used 80,45861079731436%, vì vậy chưa chứng minh DF-NFR-009 ≤80%.
- Đang tiếp tục `r1-postcommit01` cho C-F04-08/09 và ACK MANIFEST/CHUNK 4.096/4.097 byte; chưa ghi PASS trước khi có proof thực tế. Các draft archive ERROR không được triển khai/chạy; không tạo PG hoặc connection archive để thay đổi baseline.

### R1 checkpoint 009 — sáu ca postcommit/ACK đã có proof thực tế

- `r1-postcommit01` hoàn tất sáu ca: C-F04-08 PREPARE mất ACK sau commit + restart; C-F04-09 CHUNK cuối 21 dòng mất ACK khi COMPLETE + restart; MANIFEST_CHECK và CHUNK chấp nhận ACK đúng 4.096 byte; cả hai mode từ chối ACK 4.097 byte có prefix 4.096 byte là JSON hợp lệ rồi retry đúng Original/key/body lấy receipt hoặc phản hồi read-only.
- PREPARE loss: 1 terminal, 2 receipt, 3 HTTP ban đầu + 1 retry. Last CHUNK21 loss: 21 terminal, 3 receipt, 4 HTTP ban đầu + 1 retry; SQL trước fault đã COMPLETE. Retry counter 1, Original UUID/hash/attributes/queue được giữ qua restart; các ERROR cũ và ACK của CHUNK đầu cùng được bảo toàn. Không có duplicate effect sau replay.
- Mỗi ACK 4.096 byte cần một lần gửi; mỗi ACK 4.097 byte được kiểm cần hai lần gửi. MANIFEST_CHECK vẫn read-only, không có receipt riêng. Có cả Content-Length và chunked trong tập ca; những tổ hợp protocol khác giữ nguồn bằng chứng NiFi synthetic cũ theo đúng tầng, không tự nâng thành backend E2E.
- DB 4.743 → 4.918 dòng; loss 0, unauthorized delta 0. NiFi/MySQL dừng exit 0, OOM false, restart count ngoài kiểm soát 0. Available thấp nhất 2.682.785.792 byte, max used 84,07775482138868%; không dùng reserve 5% để báo đạt ngưỡng 80%.
- **Giới hạn helper:** audit `0530-owned-mysql-tls-bytes` ghi actual child exit 141, timeout false, đã closed; không đổi thành 0 hoặc UNKNOWN. Runner tổng ghi PASS cho các ca nghiệp vụ nhưng không được dùng nhãn đó để khẳng định mọi helper exit 0. Thời gian helper dưới 300 giây; cần giữ điều tra EOF/disconnect riêng. Relay đã xác minh vẫn nguyên vẹn.
- `r1-bulk01` đã bắt đầu bài 5 × 200 với dữ liệu/fixture mới đã đăng ký; chưa có kết quả nghiệm thu tải tại checkpoint này. Các helper discovery giữ case context qua restart có 13 model guard PASS (`r1-retained-case03.xml`); kiểm tra đường dẫn producer/fault riêng có 8 PASS (`r1-discovery-producer01.xml`). Đây là model/tool, không phải NiFi runtime PASS.

### R1 checkpoint 010 — bổ sung observer và tiếp tục đúng pending RAW

- Dừng có kiểm soát `r1-bulk01` khi phát hiện timeline chưa thu trường tuổi queue; đồng thời bổ sung proof không COMPLETE sớm từ từng ACK backend thật và đối chiếu `response_json` của receipt SQL. Lượt cũ giữ `FAIL_RECORDED / COORDINATOR_CONTROLLED_STOP_REQUEST`, không sửa nguồn hoặc kết quả cũ.
- Bốn file đã phát còn đúng bốn RAW Original: ba ở `018e9049-0a5a-3a1b-6963-872b636d553f`, một ở `3bf6b518-5540-3716-38d6-b9eacf3ee856`. UUID/hash/binding nằm trong `r1-bulk01-final-core-queues.json` và plan resume có pin SHA-256. Không có HTTP nghiệp vụ; DB 4.918 → 4.918, loss 0, unauthorized delta 0. Hai container exit 0; mọi helper của lượt này có actual exit 0.
- Candidate thứ năm thuộc case `9634527c-19ed-42fd-bbf1-caa2805e44b3` mới được đăng ký, chưa có source publication. Bản tiếp tục phải xác minh không file/part/queued generation/SQL run trước khi phát dữ liệu mới lần đầu; không phát lại bốn generation đã tồn tại.
- Observer mới đọc `FlowFileSummaryDTO.queuedDuration` trên NiFi thật và đối chiếu delta với thời gian đơn điệu của cùng UUID đang bị giữ; không lấy tuổi file nguồn làm tuổi queue. Guard progress yêu cầu COMPLETE chỉ ở ACK thứ mười có receipt/seq duy nhất; sau đó phải khớp receipt SQL độc lập.
- Có 17 model guard PASS tại `r1-pending-bulk-observer01.xml`. Harness mới chỉ cho phép tiếp tục bốn RAW đã ghi nhận: giữ UUID/hash/binding khi còn queued, hoặc phải có PREPARE receipt/raw bền + wire và SEND/DROP provenance thực tế nếu Original đã được xử lý theo hợp đồng. Mọi ERROR và input khác vẫn chịu kiểm tra nghiêm; không bỏ `priorCore` để né assertion.
- `r1-bulk02` đang chạy bằng `r1-run-five-by-200-resume.mjs`; chưa kết luận benchmark/T009 PASS. Ngân sách chờ cộng dồn đã ghi tại cuối screening Spring lượt 01 là 819.782 ms, còn 980.218 ms; mọi lượt sau tiếp tục cùng ledger, không reset.
- Các callback discovery và negative đã được sao chép nguyên thân hàm sang module mới để chạy chung một chu kỳ sau benchmark (`r1-run-remaining-combined.mjs`), chưa thực thi. Rollback adapter mới chỉ chuẩn bị source; chưa compile hoặc runtime. Không có thay đổi application/core flow hoặc tài nguyên runtime mới.

### R1 checkpoint 011 — khôi phục context và kiểm tra lại revision có RAW đang chờ

- `r1-bulk02` giữ FAIL_RECORDED trước business HTTP: guard phát hiện PG-01 vẫn gắn context của case thứ năm sau controlled stop. DB vẫn 4.918 dòng, không mất hoặc sửa ngoài phép. Lỗi teardown thuộc runner: cờ dừng nghiệp vụ cũng chặn việc trả binding về context gốc.
- `r1-context-recovery01` chỉ thực hiện một phép trả binding về context gốc đã xác minh ownership; không ghi parameter, enable service hoặc scheduling. Phép trả binding thành công, nhưng lượt tổng giữ FAIL_RECORDED vì helper passive queue chỉ chấp nhận phase B. Không dùng nhãn tổng này làm bằng chứng hoàn tất recovery.
- `r1-queued-revision01` kiểm chứng lại bằng hai lần RESUME NiFi thật: full core/auxiliary A/B, bốn RAW Original, 212 ERROR cũ và một ERROR manifest bên ngoài được giữ nguyên. PASS; strict diff 4, semantic diff 0, 16 opaque values UNKNOWN; không ghi cấu hình, không enable service, không chạy MySQL/backend. Monitor tới clean stop PASS; hai container đều stopped, exit 0 ở lần quan sát cuối.
- REST context con thực tế chỉ trả sáu local parameter; không coi đó là toàn bộ inherited parameter. Guard mới kiểm riêng parent thực tế và metadata tham chiếu. View dẫn nguồn AUTH/TLS được gắn nhãn derived; không gọi đó là raw API hoặc proof giá trị bí mật. 13 model v2 PASS thay cho 13 model cũ không áp dụng đúng shape runtime; giữ XML cũ nhưng không cộng cả hai tập.
- Harness4 sửa teardown để cờ dừng nghiệp vụ không ngăn thao tác bảo toàn; vẫn giữ monitor admission guard và mọi allowlist. Rollback adapter đã compile, runtime chưa chạy.
- `r1-bulk03` giữ FAIL_RECORDED do sandbox từ chối Docker named pipe trước khi lấy lease/start; 0 business HTTP. Docker Engine kiểm tra chỉ đọc qua quyền thực thi ngoài sandbox trả phiên bản 29.5.3. Đã tiếp tục cùng bốn RAW bằng `r1-bulk04`, chưa có kết quả benchmark tại checkpoint này. Không tạo lại file đã phát hoặc reset ngân sách chờ.

### R1 checkpoint 012 — resource stop và giảm overhead sampler

- `r1-bulk04` bị monitor dừng có kiểm soát trước producer: 0 business HTTP, chưa phát file thứ năm. Mẫu gây dừng có Available 2.914.385.920 byte so với required 2.943.708.570 byte, thiếu 29.322.650 byte. Đây là thiếu ngân sách tài nguyên, không phải bằng chứng lỗi nghiệp vụ hoặc OOM.
- Hai container đều stopped/exit 0, OOM false, automatic restart 0; không có cleanup error của monitor. Giữ FAIL_RECORDED và các lỗi phụ của coordinator: guard chặn quản trị sau admission-stop; observer SQL cuối không chạy được vì monitor đã dừng DB. Có fingerprint trước runtime và 0 business request nhưng **chưa có fingerprint sau độc lập cho lượt 04**; phải xác minh lại ở lượt tiếp theo, không suy thành bảo toàn SQL PASS.
- Phân tích actual process metadata cho thấy sampler có hai PowerShell khi qua worker. Chỉ tối ưu role `host-telemetry`: Node gọi trực tiếp đúng `telemetry.ps1`, giữ nguyên `memory.ps1`, GlobalMemoryStatusEx, QPC, CIM, process identity, CPU/disk, monitor độc lập và mọi phép tính resource guard. Allowlist chỉ nhận script/argument/root đã ràng buộc; exit thực tế được Node parent quan sát, không tự báo exit của chính sampler.
- Phép đo host thật trong `r1-single-sampler-runtime-proof01.json`: hai PowerShell có tổng working set 187.379.712 byte so với một process sampler 93.761.536 byte. Đây là phép đo đôi tuần tự, không cam kết lượng RAM trống tương lai. 10 kiểm tra sampler (`r1-single-sampler02.xml`) và 7 hồi quy helper (`r1-helper-after-sampler01.xml`) PASS. Lượt sampler01 đỏ do CIM trong sandbox bị chặn được giữ nguyên.
- Lưu preimage/hash trước và sau ở `r1-single-sampler-before.json` và `r1-single-sampler-source-change.json`; không sửa relay MySQL, JAR, core flow, cap hoặc reserve. Monitor source pins bổ sung module sampler mới. `r1-bulk05` đang tiếp tục, dùng nguyên wait ledger R1 và bốn RAW chờ cũ; chưa nghiệm thu T009/Gate A.

### R1 checkpoint 014 — năm Original còn nguyên, sửa gửi đồng thời và observer

- Bulk05 đã phát file thứ năm lần đầu, generation `a554f6ee-b826-4b8c-af8e-facaa1a768f3`; cả năm generation nằm trong `r1-bulk05-resumed-five-source-plan.json`. Không chạy lại entry phát file thứ năm của Bulk01 sau mốc này.
- Lượt tổng FAIL_RECORDED: RAW PREPARE và MANIFEST_CHECK có thể chồng nhau dù relay đặt khoảng cách bắt đầu một giây. `IngestionAdmission` hiện hành dùng một permit và `tryAcquire`, trả HTTP 429 khi bận. Có một native HTTP 429 được ghi tại MANIFEST_CHECK. Body lỗi native chưa được giữ trước assertion, nên các code lỗi lấy từ source chỉ là CODE_VERIFIED.
- Observer `afterBackend` cũ ném assertion trước khi relay gửi response. NiFi vì vậy nhận IOException, không nhận status 429. Giữ nguyên wire/provenance và attribute IOException; không mô tả đây là bằng chứng NiFi tự retry một HTTP 429 đã nhận.
- Cuối lượt: bốn run PREPARED, terminal 0; file thứ năm chưa có run. Năm Original vẫn queued, gồm ba MANIFEST, một RAW response và một RAW ở nhánh TRANSIENT dẫn tới RetryFlowFile. Counter đều 0 tại snapshot, chưa bị reset. DB 4.918 → 5.734, loss 0, unauthorized delta 0; anchor mới `db-anchor-0010.json`. Monitor tới clean stop PASS, cả hai container exit 0, không OOM/automatic restart. Available thấp nhất 3.269.812.224 byte, max used 80,5937723116776%.
- Bản tiếp tục dùng mutex ở private test sink cho đúng một request backend tại một thời điểm, giữ khoảng cách tối thiểu một giây và mọi chính sách backend. Observer ghi assertion rồi trả native response nguyên trạng; không làm mất ACK chỉ vì assertion của công cụ. Có 12 regression/model checks PASS ở `r1-serial-business01.xml`.
- `r1-bulk06` đang chạy bằng `r1-run-five-by-200-continue5.mjs`, harness5. Không phát file mới, không đổi generation/context của bộ dữ liệu, không đổi retry counter. Guard disposition chỉ cho phép đúng năm unit đã niêm phong tiếp tục qua flow; phải có SQL/provenance/lineage thực tế khi chúng được tiêu thụ. ERROR cũ vẫn được giữ. 60 logical initial HTTP units sẽ được đối chiếu riêng với số backend request/retry thực tế; không xóa native 429 hoặc lần transport lỗi khỏi lịch sử.

### R1 checkpoint 015 — A/B phải gắn với queue hiện tại

- `r1-bulk06` giữ FAIL_RECORDED trước C và business request. Guard phát hiện ảnh tham chiếu lịch sử chứa bốn RAW, trong khi queue hiện tại có năm unit ở các bước khác nhau. Assertion `3 != 0` được giữ nguyên; đây không phải lỗi SQL hoặc mất queue. DB 5.734 → 5.734, loss 0, unauthorized delta 0; monitor clean stop PASS, hai container exit 0, không OOM.
- Harness6 chụp A mới từ trạng thái hiện tại, full auxiliary và năm unit; dừng mềm NiFi qua EOF, RESUME đúng cùng ID, chụp B trước mọi cấu hình/enable. MySQL và JAR chỉ start sau B. Guard stopped/queue cũ không sửa hoặc bỏ assertion. Ảnh lịch sử chỉ dùng so cấu hình; không bắt queue chứa các unit mới phải giống queue lịch sử trước khi ingest.
- Có 8 kiểm tra guard PASS ở `r1-fresh-combined-ab01.xml`: cặp current-five-unit đi qua guard nguyên vẹn, stale A bị chặn, sai count/byte/owner hoặc service/processor hoạt động đều bị chặn. Đây là regression với snapshot, không phải chứng cứ runtime restart của lượt tiếp theo.
- `r1-bulk07` đang chạy bằng `r1-run-five-by-200-continue6.mjs`; chưa nghiệm thu tải. Không tạo file/generation mới. Ledger chờ vẫn dùng chung; tại admission Spring cuối của lượt 06 đã dùng 1.250.678 ms, còn 549.322 ms. Xem ledger thực tế nếu thời điểm sau đã phát sinh chờ thêm.

### R1 checkpoint 017 — tiếp tục sau bulk08 (2026-12-31T09:25:39.324Z)

- Bulk07 bị resource guard khi dừng NiFi để restart; không hạ ngưỡng. MySQL-only readback02 đã đối chiếu 55 sentinel của năm bản sao bảo vệ, 12 raw blob và binary anchor: 5.938 dòng, chỉ thêm RAW PREPARE thứ năm đã đăng ký.
- Bulk08 fresh A/B chứa đúng 23 unit: strict 0, semantic 0, 16 opaque UNKNOWN, không cấu hình trước B. Sáu native CHUNK HTTP 200 đã commit 120 terminal; DB capture 5.938 → 6.196. Lượt tổng vẫn FAIL_RECORDED vì runner giữ processor007, MANIFEST 171.647 byte làm đầy edge128KiB, ngăn router013 trả ACK. Cuối lượt giữ 32 Original.
- Guard bảo toàn cũ chưa hỗ trợ cập nhật occurrence/run PREPARED từ attempt trước. Guard bổ sung đối chiếu sáu receipt, wire/body/hash, 120 ordinal/native gốc và counter; các cột khác bất biến. Có 10 checks PASS ở r1-batch-continuation02.xml; giữ XML01 đỏ (8 PASS/2 FAIL). Không chấp nhận binary delta thiếu field delta giải thích. Tại checkpoint017, current SQL readback còn chờ Bulk09.
- Bulk08 monitor tới clean stop PASS, Available thấp nhất 2.660.106.240 byte, RAM dùng đỉnh84,212357%; hai container exit0, không OOM hoặc automatic restart. DF-NFR-009/DF-TC-083 chưa PASS.
- Tiếp nhận17: 0 PID runtime R1 còn sống theo creation identity, 0 listener riêng; passive8080 không listener. Bulk09 tiếp tục chính32 Original và năm generation cũ, không phát file mới. Phương án sửa runner cho 007/011 cùng RUNNING, SQL observer ngoài đường HTTP5giây. Chưa chạy tới bước đó tại thời điểm ghi checkpoint.
- Nguồn ứng dụng và core flow chưa thay đổi bởi R1. Chưa nâng T009/GateA. Đoạn checkpoint017 do chính lượt này tạo ban đầu bị PowerShell pipeline chuyển chữ có dấu thành dấu hỏi; preimage được giữ trong r1-checkpoint017-encoding-preimages.json. Chỉ sửa lại đoạn mới này; toàn bộ prefix lịch sử trước checkpoint017 và prefix checkpoint009 vẫn nguyên hash.

## Kết luận R1 cuối — PARTIAL_RUNTIME_BLOCKED (2026-12-31T09:48:54.452Z)

**G3 chưa PASS. Có 4 task PASS, 5 PARTIAL, 1 BLOCKED; dừng tại G3.**

Bulk09 tiếp nhận đúng32 Original và cùng năm file đã phát. MySQL đọc lại khớp6.196 dòng, đối chiếu sáu CHUNK đã commit/120 occurrence với wire, native, hash, receipt và counter; loss0, unauthorized delta0. Sau đó RAM admission chặn JVM Spring trước khi mở ứng dụng hoặc phát thêm business request. Lượt này có0 business request,0 fixture mới, DB6.196 →6.196. Không thực hiện phương án mở007/011 đồng thời trên runtime; runner đã chuẩn bị chưa phải bằng chứng liveness PASS.

### Nghiệm thu theo P09

| Task | Trạng thái | AC/actual và phần còn thiếu | Proof |
|---|---|---|---|
| DF-G3-T001 | PASS | Backend owner AC inherited; new actual CSV21/JSON21/raw fault consumer proofs. | [AC/dependency](../../../runtime/target/g3-final-r1-20261231T012658267Z-5c4453ce/final-task-ac-review.json) |
| DF-G3-T002 | PASS | Inherited199 selected Java and30SQL; actual0/1/19/20/21/200, Unicode and business-invalid.201/malformed extra producer coverage still missing under T005/T006. | [AC/dependency](../../../runtime/target/g3-final-r1-20261231T012658267Z-5c4453ce/final-task-ac-review.json) |
| DF-G3-T003 | PASS | Backend SQL owner AC inherited; read-only native manifest and split boundaries verified. | [AC/dependency](../../../runtime/target/g3-final-r1-20261231T012658267Z-5c4453ce/final-task-ac-review.json) |
| DF-G3-T004 | PASS | Inherited transaction/UTC14-day SQL plus real last-CHUNK21 lostACK/COMPLETE replay. | [AC/dependency](../../../runtime/target/g3-final-r1-20261231T012658267Z-5c4453ce/final-task-ac-review.json) |
| DF-G3-T005 | PARTIAL | F04-08/09 now producer functional PASS. Equal/oldmtime, list/fetch restart, missing/unreadable and generation producer matrix still incomplete. | [AC/dependency](../../../runtime/target/g3-final-r1-20261231T012658267Z-5c4453ce/final-task-ac-review.json) |
| DF-G3-T006 | PARTIAL | Both21 split20+1 and0/1/19/20/200 verified. T005 dependency and201/malformed/exact2MiB extra producer cases remain open. | [AC/dependency](../../../runtime/target/g3-final-r1-20261231T012658267Z-5c4453ce/final-task-ac-review.json) |
| DF-G3-T007 | PARTIAL | Native4096/4097 after commit and read-onlyMANIFEST demonstrated; dependency T006 remains open. | [AC/dependency](../../../runtime/target/g3-final-r1-20261231T012658267Z-5c4453ce/final-task-ac-review.json) |
| DF-G3-T008 | PARTIAL | Inherited94HTTP/152vectors; real commit loss/restart added. Producer409/429/exhausted remain unrun; lateststrict4/semantic0/opaque16UNKNOWN. | [AC/dependency](../../../runtime/target/g3-final-r1-20261231T012658267Z-5c4453ce/final-task-ac-review.json) |
| DF-G3-T009 | BLOCKED | Same five files prepared;120/1000 terminal,11/55 receipts,32 Original queued. RAM admission blocked JAR; corrected all-HTTP-running runner not executed. | [AC/dependency](../../../runtime/target/g3-final-r1-20261231T012658267Z-5c4453ce/final-task-ac-review.json) |
| DF-G3-T010 | PARTIAL | Inherited five retentionSQL and UTC14-day tests remain valid. T009 dependency unmet. | [AC/dependency](../../../runtime/target/g3-final-r1-20261231T012658267Z-5c4453ce/final-task-ac-review.json) |

Ma trận giữ dependency và owner,10 owner AC và54 correction variants. Không dùng kết quả G4/G5 hoặc model để đóng producer E2E. [Ma trận đầy đủ](../../../runtime/target/g3-final-r1-20261231T012658267Z-5c4453ce/final-task-ac-review.json).

### Bằng chứng mới và phần kế thừa

| Tầng | PASS đã chọn | FAIL/ERROR/SKIP đã chọn | Phạm vi và giới hạn |
|---|---|---|---|
| BASE Java offline |199|0/0/0|Kế thừa đúng source pin; SKIP lịch sử và XML đỏ cũ giữ nguyên ngoài tập chọn|
| BASE model/component |291=262+29|0/0/0|Không nâng thành E2E|
| BASE SQL thật |30|0/0/0|1migration+23G3A+1native-negative+5retention; không rerun vô ích|
| BASE HTTPS/TLS; API |6;11nhóm/29request|Theo ledger BASE|Giữ tầng riêng|
| BASE NiFi synthetic |94HTTP+152vector;1pendingretryrestart|Theo ledger BASE|Không phải backend commit+lostACK|
| R1 Node/XML |243unique|0/0/0|254row trừ11duplicate; gồm7helper regression kế thừa chạy lại và1probe host thật; không phải243 test ứng dụng mới|
| R1 producer thật |23 physical case có functional proof|Không gộp với tổng attempt|11/20 canonical row có proof gồm S10 kế thừa;9row bắt buộc còn thiếu|
| R1 runtime attempt/probe |6|17 FAIL_RECORDED|23result file; lỗi công cụ, tài nguyên và workflow giữ nguyên. Có functional case PASS bên trong attempt FAIL|

[XML index](../../../runtime/target/g3-final-r1-20261231T012658267Z-5c4453ce/final-junit-review.json); [Ledger từng tầng](../../../runtime/target/g3-final-r1-20261231T012658267Z-5c4453ce/final-runtime-case-ledger.json); [20 kịch bản](../../../runtime/target/g3-final-r1-20261231T012658267Z-5c4453ce/final-producer-20-case-ledger.json). Bốn file XML R1 đỏ có tổng6 failure row vẫn giữ; các XML draft/superseded không cộng vào243.

CSV21 và JSON21 thực tế đều20+1, fragment.index từ0 khớp chunkSeq;0/1/19/20/200, Unicode và business-invalid có producer proof. Sáu ca postcommit chứng minh PREPARE lostACK/restart, CHUNK cuối21 COMPLETE rồi replay cùng key/body, ACK4096 chấp nhận và4097 có valid4096JSONprefix bị chặn/retry receipt cũ cho cả MANIFEST_CHECK và CHUNK. Không nhân retry thành test mới, không phát lại S10.

### RAM và điểm chặn thực tế

- Lần đo sau cleanup: Available **4326088704 byte** (4.028984 GiB); ngân sách full stack **5523037594 byte**, thiếu **1196948890 byte** (1.114746 GiB). Đây là một observation, không phải admission đủ3mẫu.
- Wait ledger cộng dồn **1.766.009/1.800.000ms**, còn **33.991ms**; không reset hoặc cấp window mới. Bulk09 kết thúc ở WAIT_DEADLINE_BEFORE_BOUNDED_IO: margin22giây cộng yêu cầu boundedIO12giây khiến phần còn lại không đủ chu kỳ xác nhận khi vẫn thiếu RAM. Không mô tả đã dùng đủ30phút hoặc coi đây là application FAIL.
- R1 sampled Available min **2.205.507.584 byte**, used max **86,910385%**. Reserve R1=5%; mặc định ngoàiR1 vẫn20%. Cgroup swap0/OOM0, Windows paging UNKNOWN. DF-NFR-009 chưa xác minh đạt; DF-TC-083/G9 NOT_RUN.
- Tất cả starts quan sát được: NiFi26, MySQL18, đều RESUME trên hai ID cũ. Lần start tiếp theo cùngID:25/17; không đồng nhất chúng với số fault-restart trong một case. Automatic restart0; không tạo container/volume/network/DB mới.

[Tài nguyên và wait ledger tổng hợp](../../../runtime/target/g3-final-r1-20261231T012658267Z-5c4453ce/final-resource-statistics.json); [Mẫu mới sau cleanup](../../../runtime/target/g3-final-r1-20261231T012658267Z-5c4453ce/r1-close18-resource-observation.json).

### Bảo toàn và giới hạn

-14 anchor liên tiếp: BASE1.914 →R16.196 dòng; toàn bộ1.914 khóa dòng BASE vẫn có. Các delta nội dung được đối chiếu bằng chuỗi binary/column/registered-generation proof. Sáu CHUNK của bulk08 được MySQL readback độc lập ở bulk09; không restore hoặc sửa fixture cũ. [DB/queue preservation](../../../runtime/target/g3-final-r1-20261231T012658267Z-5c4453ce/final-database-queue-preservation.json).
- Năm file benchmark giữ đúng generation, raw hash và runId. Hiện4 PREPARED+1PARTIAL, **120/1.000 terminal**, **11/55 receipt** (5PREPARE+6CHUNK). Có16 backend request lịch sử (bao gồm native429 chưa giao tớiNiFi và một MANIFEST replay), không phải60 initial request đã hoàn tất.32 Original còn ở core;1 ERROR ở boundary;212 ERROR lab cũ còn nguyên. Không reset counter2 của MANIFEST còn một lần gửi hợp lệ.
- A/B mới nhất09: strict4, semantic0, opaque16UNKNOWN; trước B0 config mutation. Lượt08 đã có strict0/semantic0 trên23unit, không lấy nó thay số liệu mới nhất. SnapshotC của lượt09 NOT_REACHED; các consumer proof trước vẫn ghi riêng. Gate0 PARTIAL, GateA core PARTIAL, FullGateA NOT_ACCEPTED, B–E NOT_RUN.
-12 raw blob thuộc anchor bất biến được giữ. Các RAW reference legacy MISSING được ghi nhận nguyên trạng, không sửa và không tuyên bố tất cả raw cũ có file. Nội dung DB/volume ngoài instance được phép NOT_INSPECTED.
- R1 có7 child-exit UNKNOWN từ relay cũ ở matrix;2 exit141 đã quan sát ở bulk04/postcommit;4 command exit1 ở các attempt lỗi. Đây là13 entry trong audit root-result, không phải thống kê toàn bộ subprocess. Không đổi chúng thành0. Exit container0 không chứng minh exit mọi helper.
- Kiểm1374 protected pins và94.427 BASE manifest artifact đều khớp;89 container ngoài scope và passive8080 giữ nguyên. G4 giữ ngoại lệ cũ28session+55attributes, Dual03 preservation FAIL, RESTORED=NO; G5-R1 PASS764 giữ nguyên.

### Lỗi đã xử lý và phần chưa kiểm chứng

Runner/observer đã sửa riêng trongR1: pool lifetime180s phù hợp relay300s và đã có probe331s; một request backend tại một thời điểm, cách tối thiểu1s; assertion observer không làm mất native response; sampler giảm một PowerShell nhưng giữ guard; tunnel chỉ đăng ký drain listener khi backpressure; raw audit bỏ optional undefined để so JSON đúng; A/B gắn queue hiện tại; guard tiếp tục run đối chiếu CHUNK/ordinal thay vì từ chối mọi cập nhật run cũ. Giữ toàn bộ attempt trước và source preimage/hash.

Chưa thực thi: corrected all-HTTP-running continuation, phần còn lại của F04 discovery,9canonical producer row, exact2MiB/oversize producer, rollback producer và JAR pause/resume cho các restart sau. Không kết luận lỗi flow sản phẩm từ bulk08 vì runner đã giữ007; cần kiểm đúng all007/011 RUNNING trước khi quyết định candidate. Không nâng timeout, hạ assertion, reset retry, sửa shared source hoặc sửa flow cũ.

Automatic approval review từng từ chối thay MySQL relay qua Docker Engine trực tiếp; thao tác không được áp dụng. Đã giữ relay cũ và dùng phương án pool lifetime riêng. Đây không phải quyền thay relay ở lần resume.

### Bàn giao

Đọc [checkpoint-final](../../../runtime/target/g3-final-r1-20261231T012658267Z-5c4453ce/checkpoint-final.json) → [AC](../../../runtime/target/g3-final-r1-20261231T012658267Z-5c4453ce/final-task-ac-review.json) → [resume tối thiểu](../../../runtime/target/g3-final-r1-20261231T012658267Z-5c4453ce/final-correction-and-resume-plan.json). Dùng entry32-unit r1-run-five-batch32-resume10.mjs với attempt label mới khi đủ điều kiện; không dùng entry23-unit, không phát lại năm file. Giữ wait ledger33.991ms, đo lại đầy đủ; không tự cấp thêm thời gian chờ. Các bước sau benchmark theo dependency, dừng G3.

File thay đổi bởiR1: helper/fixture/evidence trong một thư mụcR1 và hai báo cáo này; runtime ghi vào các đường inbox/pipeline-raw cùng volume có sẵn đã được duyệt. Application/core-flow writes0, Git mutation0, AI8080 action0, new resource0, external business API/provider0, deploy0, G6 action0. Chỉ hai báo cáo mới xuất hiện thêm so Git status tiếp nhận; toàn bộ thay đổi kế thừa giữ nguyên.

Các artifact final-process-and-listener-review.json, final-documentation-public-qa.json và final-evidence-manifest.json được xuất ở bước đóng gói sau đoạn này; phải đọc kết quả thực tế, không suy PASS từ tên file. BASE niêm phong không thay đổi.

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
