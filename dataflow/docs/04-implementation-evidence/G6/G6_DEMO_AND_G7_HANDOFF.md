# G6 — Demo API và bàn giao G7

**Các đoạn đầu được giữ làm lịch sử. Dùng runbook cập nhật bên dưới, không lấy trạng thái “chưa có tài nguyên” đầu phiên làm hiện trạng.**

Đang triển khai; **chưa có demo runtime đã kiểm chứng**. Không dùng môi trường G3/G4/G5 để thay G6.

Mục tiêu demo 5–7 phút: session sinh viên synthetic → G5 PREVIEW/CONFIRM → 003 CREATE DRAFT → đọc native → UPDATE với consent/delivered baseline → submit native → Mentor được phân công review → 004 refresh → revision/history. Các bước hiện NOT_VERIFIED.

003 là đường yêu cầu ghi native duy nhất; 004 chỉ đối soát; 008 lưu command/observations. UI chỉ bật thao tác khi đủ current authority, REPORT_READY, binding/version/receipt proof; thiếu proof thì pending/khóa retry thiếu an toàn.

G7-T001 chờ G6-T006 và G1-T004. Gate C cần A/B. Chưa có port/container/DB G6 hoặc lệnh start/resume đã kiểm chứng. Không đưa credential/cookie/token vào tài liệu. Chỉ resume đúng ID G6 với ownership/RAM proof; không resource/secret phase cũ.

## Runbook cập nhật — môi trường G6 retained

**API_CORE_DEMONSTRATED=YES_HISTORICAL_CORE03; FINAL_SOURCE_FULL_DUAL=NOT_RUN; G6_PASS=NO; GATE_B_PASS=NO; READY_FOR_G7_IMPLEMENTATION=NO.** Luồng đã chứng minh bằng client HTTPS, chưa có thao tác trình duyệt thật. Hiện runtime được dừng để bảo toàn và giải phóng RAM.

ROOT: `D:\HKDN-TTTV-UTH\UTBridora_SourceCode\utbridora-dataflow`; RUN: `dataflow/runtime/target/g6-20261231T105003197Z-23cc4615/`; owner `23cc4615-9b65-4c8d-847e-87216aa11d69`. Giữ đúng hai DB sau, không tạo replacement hoặc FRESH lại:

| Role | Container ID | UUID | Volume / schema | Port |
|---|---|---|---|---|
| DF |008bda220b4baa41015a4f772eda2bee5b415fc3495d4917f8eb13b7fad3d5f9|e5500108-050e-11f2-84a2-ee2d50f8d480|utb-df-g6-23cc4615-dataflow-db / utb_dataflow_demo|publish13362; opaque TLS relay13364; appHTTPS19362|
| Native |4214c7f24aeb0508ce77541f0440443b03d6054d47a3c63f33dd18c04d7adb5e|23262377-0514-11f2-b96d-527b25e3a4df|utb-df-g6-23cc4615-native-db / utb_g6_native|publish13361; opaque TLS relay13363; appHTTPS19361|

Image cached `sha256:c831a0f11348d402b43d77453e17d770be2eef356615a2823fe0f5a0d6c8b9af`; network internal `206aca9137e9cb66af7fe66768548e3e4fc3e83c1e3e4883c4f68cd23025a036`, subnet10.213.61.0/28. Không pull/buildimage/NiFi/AI8080/DB cũ.

### Tiếp nhận và khởi động lại có kiểm soát

1. Đọc `checkpoint-final.json`, `resource-allocation.json`, manifest và admission history trong RUN. Kiểm worktree/HEAD/status/hash hiện hành; không reset hoặc xóa stop marker. Xác minh ID/image/owner/mount/UUID/schema/account/TLS/CA/hostname/quota. Giữ tất cả credential synthetic trong private có ACL; không copy vào terminal/chat/Git.
2. Screen RAM thực với `resource-sample.ps1`, ngân sách `runtime-budgets.json`. Reserve5% chỉ G6; không đổi guard để chạy. DF896MiB đã profile; native1280MiB; DB1GiB/CPU1 mỗi bên. Tách build khỏi integration. Trước resume hãy **archive** các stop/admission/ready file cũ, giữ lịch sử; không chạy lệnh cũ mù quáng vì helpers có output CREATE_NEW/quota guard.
3. `resume-database.mjs dataflow` chỉ resume đúng DF ID khi native stopped; bốn mẫu RAM. `mysql-relay.mjs dataflow` chỉ loopback13364; chạy `monitor.mjs` đã rà lifecycle. DF Java argfile `dataflow-app-profile-candidate896.args` dùng trial launcher loại scheduler/bootstrap/session cleanup trước init, không app config cũ.
4. Khi DF ready và đủ guard, `resume-native-dual.mjs` screen bốn mẫu/kiểm history74 rồi resume đúng native ID; `mysql-relay.mjs native` bind13363. Ngay trước `native-app.args`, phải có fresh PASS từ `admit-native-app.mjs`. Lượt cuối đã BLOCKED, không được bỏ qua. Không suy từ database ready thành app đủ RAM.
5. Kiểm thời hạn service credential, trust anchors, source/catalog lease và operator **trước** API. Chúng là synthetic có thời hạn ngắn; có thể đã hết hạn khi đọc runbook. Không giải mã secret cũ, kéo dài ngày máy hoặc sửa chữ ký để né guard. Nếu cần renew ngoài CR003/004, ghi rõ phạm vi; dùng canonical provisioning dry-run/apply và quyền phù hợp. Không tự phát lại runner tạo fixture/CONFIRM/CREATE lịch sử.
6. Khi cả hai app thật đã ready, chạy **một lần** `node <RUN>/cr004-native-overview.mjs`; file proof cùng tên chưa tồn tại vì hiện NOT_RUN. Nó kiểm overview/evidence, concurrency overview+replay, cùng binding key mới bị409 và giữ nguyên bản sửa tay. Đây chưa đóng toàn mandatory Gate B.

Các helper/argfile chỉ có ở workspace local bị Git ignore; clone GitHub không đủ để demo. Bản hiện tại giữ report `9e0e0f11-41b4-4d0d-abd7-8141c8afb3d6`, revision2/DRAFT/version6 có câu sửa tay. **Không reset report, tự nộp lại hoặc tạo key mới để diễn lại CREATE cho cùng binding.**

### Diễn tập API 5–7 phút

| Phút | Thao tác | Kết quả đã chứng minh / giới hạn |
|---|---|---|
|0–1|Giới thiệu Golden5work/10evidence và hai CONFIRM snapshot đã lưu; xem core-http03 có request/response đã lọc|Đầu vào G5 thật; không dùng snapshot chèn sẵn làm E2E|
|1–2|Session synthetic qua `Browser.login('student')` trong http-client;001 `view=report` tìm command đã lưu|Cookie/CSRF chỉ trong bộ nhớ, không hiển thị bí mật|
|2–3|Replay đúng UPDATE command cũ từ core-http03, rồi nativeGET report hiện tại|200, không tăng effect hoặc đổi bản sửa tay; CREATE/UPDATE lần đầu xem proof lịch sử|
|3–5|004 refresh command cũ, xem current revision2 và history revision1|Review thuộc revision1; current revision2 không gắn nhầm review|
|5–6|Xem case bảo toàn manual, sai session/CSRF/chủ thể, cursor và replay concurrency|Proof ở protection/replay; không biểu diễn lỗi bằng cách sửa dữ liệu chốt|
|6–7|Nêu Gate B còn thiếu, G3 đóng băng và hợp đồng G7|Không tuyên bố đã PASS toàn G6 hoặc chạy lại CREATE live trên cùng fixture|

Luồng từ đầu CREATE→UPDATE→submit→Mentor review→revision mới **đã chạy trong core-http03**, nhưng replay cả buổi từ đầu cần fixture G6 mới được xác minh và budget đủ; chưa có runner fresh-demo toàn phần. Runbook này phân biệt trình diễn lại dữ liệu retained và chạy mới toàn luồng.

Payload mẫu đã lọc cho004 (đặt scope thực từ `g6-fixture.json` và dùng session/CSRF local, không dán token):

```json
{"caseId":"26aed3f9-821b-4ab0-8ba0-6206fa02a1bd","weekStart":"2026-12-21","commandId":"bb568620-6677-45a8-84d5-5242595d4c96"}
```

### Hợp đồng để G7 nối sau khi dependency đạt

001/005 trả command từ server, không lệ thuộc localStorage.002/007 dùng G5 PREVIEW/CONFIRM.003 là yêu cầu CREATE/UPDATE duy nhất, có Idempotency-Key=commandId và binding snapshot/action/target/version;004 chỉ reconcile, không writer.008 là private service, không browser. Browser cùng-origin UTBridora, session thật và CSRF POST; không chuyển cookie sang DF.

UI tách comparison, syncState, commitOutcome, revisionStatus; `committed=null` không được hiển thị như rollback, `committed=true/SYNC_PENDING` không gửi CREATE mới. Chỉ bật UPDATE khi DRAFT linked/current version/projection/files đúng và có consent; chặn manual/stale/unlinked/SUBMITTED/REVIEWED. Retry chỉ khi current authority + NOT_COMMITTED/fence + key/payload cũ + deadline + CAS attempt≤3; không tự retry409/429. Hiển thị lý do guard, quyền mất thì không dùng cache. Lịch sử gắn reportId/revision/entityVersion, không dựng SUBMITTED content từ REVIEWED.

G7-T001 còn chờ G6-T006 và G1-T004; G6-T006 hiện PARTIAL. Gate C vẫn cần A/B. Không bắt đầu G7 theo tài liệu này.

### Dừng và tiếp tục

Ghi stop marker app, chờ đúng PID/creation/session exit0; chụp fingerprint observer; dừng monitor có ghi lý do trước controlled DB shutdown; relay đóng listener/EOF child rồi xác nhận exit; `stop-owned-g6.mjs` kiểm owner/image/cap/fullID và soft-stop đúng hai DB. Giữ volume/schema/fixture/receipt/audit/raw/proof. Kiểm listener riêng và metadata trước/sau; không kill theo tên, prune hoặc xóa stop/evidence cũ. Xem `cleanup-owned-resources.json` và safety proof để biết trạng thái cuối, không dùng ready file cũ làm trạng thái sống.
