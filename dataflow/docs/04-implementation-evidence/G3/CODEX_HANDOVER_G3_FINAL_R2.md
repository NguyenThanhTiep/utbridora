# Điểm dừng hiện hành — G3 / Gate A PASS_CONDITIONAL

Cập nhật 2027-01-01T14:56:11.542Z. Chủ dự án đã duyệt CR-G3-R2-003 và CR-G3-R2-004. Đọc phần đầu G3_FINAL_R2_REPORT.md cùng checkpoint-final.json và gate-a-conditional-acceptance.json trong run R2 duy nhất.

**G3 và Gate A đã nghiệm thu có điều kiện**:4 task PASS_INHERITED, 6 task PASS_CONDITIONAL; dependency T005–T010 đóng theo phạm vi mới. POL03/POL04 được duyệt;16 opaque values vẫn UNKNOWN. Không chạy lại ACL/continuity/benchmark hoặc các ca hợp lệ để đóng hồ sơ.

**DF-NFR-009 vẫn NOT_MET**,TC083 NOT_RUN; RAM ≤ 80% và phép đo ≥ 20 phút được chuyển sang DF-G9-T002 bởi CR004. Nghĩa vụ G9-RAM-OBLIGATION-001 là bắt buộc trước nghiệm thu toàn hệ thống; xem [G9 mandatory register](../G9/G9_MANDATORY_ACCEPTANCE_OBLIGATIONS.md). Không chạy G9 hoặc phase khác nếu chưa có chỉ thị riêng.

Runtime giữ nguyên trạng thái dừng theo proof đã lưu; DB10421,core0,boundary ERROR14,aux ERROR212. Lượt này chỉ tài liệu và hash,không gọiDocker/DB/HTTP. Giữ tuyệt đối G4–G7/AI8080, Gate B/G7/full Gate C; không commit/push/merge/deploy. BaselineP09/P10/SRS không bị sửa;CR004 là override nghiệm thu có thẩm quyền, không thay effort/registry/cạnh.

[Checkpoint](../../../runtime/target/g3-final-r2-20270101T092319950Z-a7d9185e/checkpoint-final.json) · [AC matrix](../../../runtime/target/g3-final-r2-20270101T092319950Z-a7d9185e/gate-a-conditional-acceptance.json) · [Manifest](../../../runtime/target/g3-final-r2-20270101T092319950Z-a7d9185e/gate-a-conditional-manifest.json)

---

# Lịch sử bàn giao trước quyết định mới

# Checkpoint mới nhất — đóng gap ACL, chờ tiêu chí persistence và tài nguyên

Cập nhật 2027-01-01T14:05:39.815Z. Đọc trước phần đầu G3_FINAL_R2_REPORT.md và checkpoint-final.json của run R2 hiện hữu. Không làm lại G3 hay dùng checkpoint280/19 cũ. ACL permission.denied đã PASS thật (event34953/UUID05c68ab7-8205-4158-b3a5-56644cfeac0d), file mới đã khôi phục ACL/nội dung; luồng PREPARE/MANIFEST/CHUNK/ACK sau restart PASS. Không chạy lại hai ca này.

Runtime STOPPED, DB10421 dòng, core0/boundary ERROR14/aux ERROR212; giữ nguyên tất cả. Safety: r2-accept01-safety.json (96protected drift0,2.971source pins,14exec/3cycles exit0). Source5CR001paths giữ nguyên so với trước lượt mới; không có source app mới.

G3 PARTIAL/GateA NOT_ACCEPTED,4task PASS_INHERITED/6PARTIAL. Còn CR-G3-R2-003 cần quyết định POL03/POL04; không coi UNKNOWN là equality. RAM latest87,53857%>80%, cần chủ máy tự giải phóng khoảng2GiB rồi re-screen; resource-retest-plan.json có phép tính. Không tự hạ chuẩn, tắt AI/G7 hoặc đổi caps. Quan sát GateA20phút chưa hoàn tất; G9/TC083 NOT_RUN. Chỉ tiếp tục phần chưa đạt khi đủ quyền/điều kiện; không commit/push hoặc sang phase khác.

[Checkpoint](../../../runtime/target/g3-final-r2-20270101T092319950Z-a7d9185e/checkpoint-final.json) · [Ledger](../../../runtime/target/g3-final-r2-20270101T092319950Z-a7d9185e/ac-gap-ledger.json) · [Manifest mới](../../../runtime/target/g3-final-r2-20270101T092319950Z-a7d9185e/final-r2-acceptance-manifest.json)

---

# Lịch sử bàn giao trước cập nhật này

> Kết luận cuối R2: toàn bộ nhóm chức năng20/20 có proof, benchmark1.000/55/60 đã đạt trong phạm vi; runtime dừng. G3 PARTIAL/GateA NOT_ACCEPTED vì NFR009,actual ACL và persistence/resource acceptance limits. Đọc kết luận đầu G3_FINAL_R2_REPORT.md và checkpoint-final.json; các hướng dẫn sửa anchor và chạy ca ở phần lịch sử dưới đây không phải việc cần chạy lại. Không tự rerun runtime hoặc nâng GateA.

> C?p nh?t sau khi ti?p t?c: CR-G3-R2-002 ?? ???c USER_CONFIRMED. Benchmark ?? c? proof hi?u ch?nh `r2-close02-five-by-200-proof.json` ??t1.000terminal/55receipt/60initiallogicalunits; parent close02 v? strict preservation/cleanup PASS trong ph?m vi. ?ang ch?y c?c ca c?n thi?u t?i `r2-gaps01`. C?c s?280/19 v? b??c s?a anchor b?n d??i l? l?ch s? b?n giao ban ??u, kh?ng th?c hi?n l?i; ?u ti?n checkpoint-final.json, ac-gap-ledger.json v? ph?n c?p nh?t cu?i G3_FINAL_R2_REPORT.md. Kh?ng suy to?n b? G3/GateA PASS t? benchmark.

# Prompt bàn giao Codex — tiếp tục G3-FINAL-R2 sau CR-G3-R2-001

Sao chép toàn bộ nội dung bên dưới sang tài khoản Codex mới **trên cùng máy Windows**. Các đường dẫn là chữ thuần, không phụ thuộc liên kết của cuộc chat.

---

Bạn tiếp nhận dự án UTB DataFlow trong hệ sinh thái UTBridora, tiếp tục G3-FINAL-R2 FAST-TRACK từ checkpoint mới nhất ngày 01/01/2027. Người dùng chuyển tài khoản, không hủy nhiệm vụ. Chỉ một Codex, không subagent hoặc giao việc sang phiên khác. Dùng tiếng Việt. Khôi phục từ file trên máy, giữ nguyên tiến độ và thay đổi chưa commit.

## 1. Workspace và mục tiêu

Workspace duy nhất được làm việc:
`D:\HKDN-TTTV-UTH\UTBridora_SourceCode\utbridora-dataflow`

Branch: `feature/utb-dataflow`.
HEAD tại bàn giao: `31f129e69e739f1483acba1eeb09f8f86215aa06`.
Không checkout/reset về HEAD lịch sử `472257eff07edcb3ea4bb2091a5106396665ad78`.

Mục tiêu đã duyệt: hoàn tất G3 T001–T010 và Gate A kỹ thuật bằng NiFi 2.13.0 thật → Spring backend hiện hành → MySQL G3 thật, giữ ARCH-B2/AUTH-D, không lặp toàn suite đã có bằng chứng hợp lệ. Không suy Gate A PASS từ demo hoặc số test lớn. Nếu chưa đủ AC, ghi PARTIAL/BLOCKED/NOT_MET đúng thực tế.

Đây là nhiệm vụ G3, không phải tiếp nhận G0.4C hay triển khai G6/G7. G4–G7 đã có công việc mới hơn và được bảo vệ. Hoàn tất hoặc chặn đúng phần không thể tiếp tục an toàn rồi dừng tại G3; không tự chuyển phase.

## 2. Đọc theo thứ tự, không khảo sát lại toàn repository

1. AGENTS.md áp dụng theo ancestor của workspace. Ancestor đã biết là `D:\HKDN-TTTV-UTH\AGENTS.md`; nhiều nội dung lịch sử AI không phải quyền truy cập AI. Không vào worktree AI để tìm AGENTS.
2. Báo cáo tiến độ mới nhất:
   `D:\HKDN-TTTV-UTH\UTBridora_SourceCode\utbridora-dataflow\dataflow\docs\04-implementation-evidence\G3\G3_FINAL_R2_REPORT.md`
   Prompt gốc G3-FINAL-R2 FAST-TRACK còn trên máy tại `C:\Users\Admin\.codex-dataflow\attachments\807d7132-0d90-4c1e-8205-c68b643bb5e1\Văn bản đã dán.txt`; đọc UTF-8 khi cần đầy đủ chỉ thị/AC. CR-G3-R2-001 USER_CONFIRMED là ngoại lệ queue profile mới hơn, không được bỏ khi đọc prompt gốc.
3. Run R2 duy nhất, gọi tắt là RUN:
   `D:\HKDN-TTTV-UTH\UTBridora_SourceCode\utbridora-dataflow\dataflow\runtime\target\g3-final-r2-20270101T092319950Z-a7d9185e`
   Đọc RUN\checkpoint-final.json và RUN\ac-gap-ledger.json. Ledger này là bảng AC-gap duy nhất; cập nhật tiếp, không tạo bảng nghiệm thu cạnh tranh.
4. RUN\authorization-r2.json, RUN\authorization-cr001.json, RUN\source-git-baseline.json, RUN\baseline.json, RUN\source-epoch-003.json. Giữ epoch002 và baseline gốc, không sửa hash cũ để che drift.
5. RUN\handover-runtime-safety.json, RUN\handover-sql-no-business-proof.json, RUN\handover-state-manifest.json; tra đúng artifact được dẫn, không dump log/SQL/source/XML hàng loạt.
6. Để sửa điểm đang dở: RUN\r2-cr02-progress-chain.mjs, RUN\r2-cr-progress-chain.mjs, RUN\r2-cr02-combined-resume.mjs, RUN\r2-cr02-run-five.mjs, RUN\r1-batch-ack-drain.mjs và các guard/validator được import.
7. Khi cần đối chiếu AC, mở đúng mục trong `dataflow/docs/03-implementation-plan/`: P05 NiFi, P09 `09_IMPLEMENTATION_BACKLOG_AND_DEPENDENCIES.md`, P10 phase gates, P11 acceptance. Tra S06–S11/S13–S15, F01–F04, API009/010, S10, T009/retention qua đường dẫn trong tài liệu hiện hành. Không sửa SRS/RTM/P09 hoặc đọc lại cả Discovery.

Run BASE lịch sử:
`D:\HKDN-TTTV-UTH\UTBridora_SourceCode\utbridora-dataflow\dataflow\runtime\target\g3-final-20261230T113419156Z-ce78bc0b`

Run R1 lịch sử:
`D:\HKDN-TTTV-UTH\UTBridora_SourceCode\utbridora-dataflow\dataflow\runtime\target\g3-final-r1-20261231T012658267Z-5c4453ce`

Các locator trong RUN kiểm hash và trỏ evidence cũ; dùng chúng thay vì copy log cũ vào RUN. Runtime bị Git ignore nên không thể khôi phục chỉ bằng clone GitHub. Tài khoản Codex mới trên cùng Windows Admin có thể dùng cơ chế DPAPI/ACL hiện hành qua runner đã duyệt; không in hay chuyển bí mật vào chat.

## 3. Checkpoint chính xác

- Owner R2 `a7d9185e-9e50-41aa-ba9f-e3589f0288a8`, run `g3-final-r2-20270101T092319950Z-a7d9185e`. Tái sử dụng RUN; không tạo lại stack hoặc đổi owner/authorization để né guard.
- G3: PARTIAL; Gate A NOT_ACCEPTED. T001–004 PASS_INHERITED, T005–008/T010 PARTIAL, T009 BLOCKED_RUNNER. Chưa đủ điều kiện owner acceptance.
- 20-case ledger: 11/20 nhóm có proof chức năng kế thừa, chín nhóm còn thiếu: MALFORMED, BOUNDARY_201, GENERATION_REPLAY, C-F04-14, RETRY_EXHAUSTED, HTTP409, HTTP429, ROLLBACK, CURRENT_GRANTS. Không coi chúng là đã chạy tại R2.
- Năm file ×200 retained đã có **280/1.000 terminal**, **19/55 receipt =5 PREPARE+14 CHUNK**, **6.551 dòng SQL**. Chỉ bốn CHUNK ACK đã drain có proof. Còn 36 CHUNK cần commit và 46 ACK cần được xác minh/drain. Không publish lại năm file, không tạo generation/key mới để thay workload, không reset retry.
- Capture queue gần nhất là `r2-cr02-fresh-B-core-queues.json` và `r2-cr02-fresh-B-boundary-queues.json`: **43 core +4 boundary Original**, cùng 212 auxiliary ERROR kế thừa. Đây là capture trước business; không có final-business queue capture của cr02.
- Last actual mutation thuộc `r2-cr01`: bảy CHUNK commit, 6.250→6.551 dòng; strict registered batch preservation `loss=0`, `unauthorizedDelta=0`.
- `r2-cr02`: 0 business HTTP, chưa start Spring backend/business scheduling. Fingerprint trước/sau đều đúng 6.551 dòng, khớp sau cr01. Kết quả wrapper FAIL do lỗi runner, không phải bằng chứng DB bị thay đổi.
- 15 Java tests được chọn PASS; 16 Node RAM policy/budget tests duy nhất PASS; tám contract tests profile CR001 PASS. Các adapter POOL/ROLLBACK đã compile against JAR nguồn hiện hành, mỗi profile 8/8 class byte-identical; rollback runtime còn NOT_RUN. Không cộng wrapper/compile/retry thành SQL tests.
- JAR đúng nguồn đã build offline, `r2-build-epoch.json`, SHA256 `4f1e0c825aa4f9c807e6515c2cc55a7bed03e541e58ca2602f6565fd37def502`. Reuse nếu pin còn khớp, không build lại vô ích.

## 4. Quyết định đã duyệt — không hỏi lại

User đã duyệt **CR-G3-R2-001**:

- Giữ mọi delivery queue 3 FlowFiles /128 KiB.
- Đổi riêng feedback 011→012 thành 64 FlowFiles /128 MiB.
- Đổi đúng hai external ERROR holding queue test thành 64 FlowFiles /8 MiB.
- Cập nhật kiểm tra đúng profile; giữ retry tối đa ba lần gồm lần đầu, không auto retry409/429, ACK guard, quyền, chống trùng, mục tiêu1.000/55/60, heap/cap/CPU.

Đã áp dụng runtime khi STOPPED, nội dung queue không đổi; proof `r2-cr01-cr-runtime-migration-proof.json`. Cấu hình nguồn cũng đã đổi đúng năm file và epoch003. Không cần xin lại quyền này, không tự mở rộng queue khác.

Root cause cũ là vòng feedback back pressure của RouteOnAttribute; JAR NiFi cài thật đã được javap kiểm tra trong `installed-router-scheduling-proof.json`. Sau CR, NiFi tiến được bảy CHUNK thật. Không tăng timeout vô hạn hoặc hạ assertion.

RAM policy đã duyệt: **WARNING_ONLY_G3_FINAL_R2**, 5%/budget là cảnh báo, không chặn admission chỉ vì thiếu RAM/Used>80%, không chờ lặp15phút. Giữ mọi guard khác và caps: NiFi heap1GiB/cap2GiB/CPU2; MySQL1GiB/CPU1; một JVM Spring bounded768MiB. Không stop app người dùng/G7/AI để lấy RAM. Actual OOM/crash/allocation failure/IO-disk/TLS/ownership/corruption/mất khả năng bảo toàn → dừng tải, giữ dữ liệu, stop mềm đúng G3. Không miễn DF-NFR-009 hay tự chạy G9/TC083.

## 5. Việc đầu tiên phải sửa, chưa chạy lại driver mù quáng

1. Xác minh read-only realpath/reparse, repo root/branch/HEAD/tree, Git staged/unstaged/untracked và diff bằng `git --no-optional-locks`. Nếu khác HEAD, kiểm lineage/pin thực tế, giữ mọi thay đổi. Không Git mutation.
2. Xác minh source guard2971pin với năm override epoch003, hai container đúng identity và STOPPED, không còn helper/lease active. Lease mới nhất lúc bàn giao `0008-held.json` đã có released. Không xóa lock/lease để ép qua.
3. Sửa lỗi **historical/current anchor** trong G3-owned runner:
   - `r2-cr02-progress-chain.mjs` gọi `verifyPrevious(..., before6250)`.
   - Hàm con `r2-cr-progress-chain.mjs` cuối cùng gọi `verifyDatabaseAnchor(current)` trên ảnh lịch sử6.250, nhưng current anchor đã hợp lệ6.551 sau cr01.
   - Vì vậy báo DATABASE_CHANGED_SINCE_LAST_ACCEPTED_ANCHOR trước business. Repro lưu trong cr02 failure. Đối chiếu file fingerprint chứng minh DB actual trước/sau6.551 giống cr01 after.
   - Kiểm từng transition lịch sử bằng strict batch continuation validator tương ứng và transcript/receipt/body được pin; chỉ so current anchor với current actual fingerprint. Không bỏ validator, reset/reseed DB/anchor, đổi expected hoặc coi mismatch bất kỳ là hợp lệ.
4. Sửa cleanup no-business: trước khi có beforeScopes, wrapper cr02 gọi preservation với undefined gây lỗi phụ. Phải có nhánh phân biệt preflight/no-business, so fingerprint trước/sau thực tế, không chế tác PASS của guard chưa chạy. Lưu attempt đỏ và repro; hồi quy offline phần sửa trước runtime.
5. `r1-batch-ack-drain.mjs` trong RUN đã sửa để tìm transcript r1-bulk08/r2-bulk05/r2-cr01, siết TLS/connection/key/seq. Chưa có runtime drain xác nhận sau sửa. Giữ receipt/hash checks; không drain Original chỉ vì HTTP200.
6. Tạo attempt mới create-exclusive trong cùng RUN, giữ source/helper epoch mới có hash, không ghi đè artifacts cr01/cr02. Được kế thừa fresh A/B cr02 nếu thực sự cùng source/config/instance/queue và no mutation; strict4/semantic0, opaque16UNKNOWN phải ghi đúng. Không lặp restartA/B nếu proof hợp lệ đã đủ; nếu không đủ thì chạy đúng AC.
7. Resume36CHUNK còn lại, giữ bốn ACK đã drain; reconcile từng receipt và pending Original trước retry. Sau đủ1.000terminal/55receipt/60initiallogicalunits phải kiểm exact SQL delta, hash, counters, audit, lineage, backpressure và queued restart. Không báo PASS chỉ theo số đếm.

## 6. Phần tiếp theo đã chuẩn bị, chưa thực thi

Trong RUN có:
- `r2-cr-run-gaps.mjs` và `r2-cr-gaps-harness.mjs` — chỉ chạy khi benchmark thực sự đủ proof và preservation/cleanup đủ. Entry hiện pin điều kiện này; không bỏ prerequisite.
- `r2-cr-fault-case.mjs` — hồi quy F04-08/09 theo queue profile mới, sử dụng restart9/case binding guard.
- `r1-discovery-cases9.mjs` — atomic.part/ready/min-age, old/equalmtime, duplicate/state, restart sau list và sau fetch trướcHTTP, missing/unreadable source. Directory-read failure không được gọi Windows ACL permission-denied.
- `r1-core-negative-cases.mjs`, `r2-rollback-case.mjs` — prepared generation replay, exact2MiB,201/malformed, same-generation differentbytes409, current grant403, private429/503exhaustion, SQL rollback. Các file là runner, không phải test result.
- Raw2.097.153byte reject413 phải chạy cuối vì ERROR Original lớn có thể backpressure hợp lệ. Không purge ERROR để mở đường test.

Rà các fixture/precondition theo dữ liệu synthetic hiện có, không seed kết quả. Có thể cần sửa lỗi runner thông thường trong G3 scope khi có repro. Khi protected source/quyền mới bắt buộc, dừng đúng phần và trình CR cụ thể; không bỏ guard hay mở quyền.

T010: chỉ kế thừa retentionSQL/receipt14ngày nếu pin/contract còn đúng; orphan≥7ngày có lease/reference, giữ raw replay, không sửa giờ host hay xóa raw cũ. T009 chưa đủ thì T010 vẫn PARTIAL.

## 7. Tài nguyên retained duy nhất được phép vận hành

Owner gốc tài nguyên: `ce78bc0b-0c76-4870-b888-8bfa76969c01` (khác owner R2 nhưng binding reuse đã kiểm; không đổi label/owner).

NiFi:
- Full ID `59d2f76dbd362d5c57f9fa975fccf8c745f4bd0f3169fe58ba4363d02d80bd79`.
- Image `sha256:bc4f695c6ae29c51b68062a16463fb4f6c93ccac8609e774d5097af0be034672`.
- Project `utb-df-g3-final-ce78bc0b-nifi`; NiFi2.13.0/JRE21.

MySQL:
- Full ID `9ea40a66916c7ebcab84431340e8705c0bde667285a2b26b1478def67be1c2cb`.
- Image `sha256:c831a0f11348d402b43d77453e17d770be2eef356615a2823fe0f5a0d6c8b9af`.
- Project `utb-df-g3-final-ce78bc0b-dataflow`; MySQL8.4.10.
- Server UUID `9086d404-0451-11f2-9a1e-46be5de51ced`; schema `utb_dataflow_demo`, utf8mb4_0900_bin, V1–V3 validated/no-op. Tuyệt đối không FRESH/migration sửa/grants/account changes.

Resource profile có đầy đủ network/mount/volume trong RUN; dùng `runtime-common.mjs` resource()/own()/protection(), không đoán volume từ tên hoặc chỉ tin cổng. Relay ports scoped: MySQL13348, NiFi18448, backendHTTPS18148, privatefault18149. Không Docker published ports. JDBC retained dùng TLS sslModeREQUIRED + exactID/UUID/schema/cipher, không được gọi đó là CA/hostname VERIFY_IDENTITY; HTTPSNiFi/backend có CA/SAN proof. Không hạ TLS hoặc đổi profile ngầm.

Bàn giao: hai container exited0/OOMfalse/restart0, monitor cuối process-handle exit0, các Engine exec cuối đã kết thúc, không listener scoped còn LISTENING. Verify lại trước resume. Không container mới/replacement hoặc hai stackG3. Không Docker/WSL restart, pull image/dependency, prune/down/rm volume, DROP/TRUNCATE/clean/repair/reset, reseed fixtures hoặc forcekill theo tên.

## 8. Bảo vệ tuyệt đối và Git

- Không truy cập source/Git/worktree AI `D:\HKDN-TTTV-UTH\UTBridora_SourceCode\utbridora-t1-full-foundation`, không đọc Env/log/credential/volume/DB AI; không HTTP/TCP8080, kể cả healthcheck. Không Gemini/Ollama/GitHub/Jira/SMTP hay dịch vụ ngoài. Chỉ metadata Docker đã lọc và listener thụ động.
- Không truy cập/vận hành G1–G2/G4–G7 DB hoặc runtime. Đặc biệt G7 owner clone `C:\Users\Admin\utb-g7-owner-r1`, project `utb-dataflow-g7-duy-5b1acd21`, HTTPS19460 và năm container của project là protected. Không stop/start/restart/rehearse/seed/HTTP/SQL/mount chúng. G3 runtime được phép chỉ đúng hai fullID đã nêu.
- Không sửa IngestChunkService, ExactWorkLinkService, G4CoverageReadService, processing signatures, shared authority/security/ledger/writer/snapshot/report_sync, V1–V3, POM/dependency, defaultCompose, SRS/RTM/P09. Không mở rộng scope dưới tên sửa runner.
- Giữ G4/G5/G6 đã chốt và các ngoại lệ lịch sử (G4:28session+55attributes, Dual03preservationFAIL, RESTORED=NO). GateB kế thừa/notretestedR2, G7/fullGateC giữ trướcR2; G8–G10NOT_RUN; protectedDBcontentsNOT_INSPECTED.
- 98container tại bàn giao,96protected không drift theo metadata. Không suy DB content equality từ metadata. Một helper inventory đầu R2 từng full-inspect trong bộ nhớ trước khi lọc; không có Env lưu/in artifact nhưng không được phủ nhận giới hạn này. Dùng formatted inspect các bước sau.
- Git chỉ đọc, staging rỗng. Có năm file nguồn chưa commit, tất cả thuộc CR001: `dataflow/nifi/pg02-flow.json`, `dataflow/nifi/combined-flow.json`, `dataflow/nifi/harness/pg02-build.mjs`, `dataflow/nifi/integration/tier05-nifi.mjs`, `dataflow/nifi/integration/tier05-nifi-contract.test.mjs`. Hai tài liệu mới là report và prompt này. Không stage/commit/push/merge/fetch/pull/reset/stash/checkout/clean hoặc đổi config/index.

## 9. Bằng chứng, RAM và các giới hạn không được che

- `r2-cr01` runtime bảy commit nhưng parentrunFAIL do ACKlookup. Một helper MySQLTLSbytes exit141; giữ nguyên, không suy mọi helperexit0 từ containerstop0.
- `r2-cr02` parentrunFAIL preflight;192auditedops cuối đều closed/exit0. Monitor cuối actualexit0;3containerstartcycles và8Engineexec cuối đều exit0 quan sát riêng. Cleanup vật lý sạch khác với preservation wrapper còn lỗi.
- R2 global minimumAvailable1.788.014.592byte, hostmaxused89,3882%, không OOM theo tám monitor đã đóng. RunpermissionWARNING_ONLY không làm NFR≤80% thànhPASS. Không tự chạy formal20phútTC083/G9, không tự miễn AC GateA liên quan NFR.
- Persistence cr01 strict0/semantic0, cr02 strict4/semantic0;16opaqueUNKNOWN. Không hash/decrypt/print secret để ép equality. Ghi đúng functional equivalence/exact equality và POL01–05.
- Thống kê test phải tách inherited/new/physical layer/runner errors. Không rerun toàn199Java/291model/30SQL/lab94+152/S10 nếu proof còn hợp lệ. Không coi mock compile hoặc API riêng là NiFi producer E2E.

## 10. Cách tiếp tục và điểm dừng

Sau khi đọc và kiểm read-only, báo ngắn workspace/checkpoint/sai lệch/task đầu tiên, rồi tự sửa runner trong quyền G3-R2/CR001 đã duyệt và tiếp tục nếu an toàn; không hỏi lại cùng quyền. Không lặp cùng lỗi mà không có thay đổi có căn cứ. Mỗi sửa có repro, rootcause, delta nhỏ, hồi quy bị ảnh hưởng; giữ attempt đỏ. Không bỏ assertion/test, đổi expected/TTL/counter/key, giả lập PASS hoặc tăng timeout vô hạn.

Append báo cáo G3_FINAL_R2_REPORT.md, cập nhật checkpoint-final.json và ledger duy nhất trong RUN; lưu source/helper/build/flow epoch và actual proof. Đầu ra cuối phân biệt G3/GateA/owneracceptance, T001–010, producercoverage, F04,5×200,T010,NFR, test từng tầng, data/source/protectedmetadata, cleanup và việc còn thiếu. Dừng mềm đúng ownedG3 theo PID/fullID/creationtime, giữ DB/volume/queue/raw/evidence; không forcekill tài nguyên khác. Không ZIP/HTML/upload hoặc tự làm G4–G10.

Bắt đầu bằng xác minh nguồn và proof fingerprint, **sửa lỗi áp current anchor lên lịch sử**; không chạy lại r2-cr02 driver nguyên trạng và không làm lại G3 từ đầu.
