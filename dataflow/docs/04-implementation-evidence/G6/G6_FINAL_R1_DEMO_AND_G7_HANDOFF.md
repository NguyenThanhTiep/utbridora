# G6-FINAL-R1 — Demo và bàn giao G7

## Trạng thái đầu R1

READY_FOR_G7_IMPLEMENTATION=NO; FRESH_API_REHEARSAL=NOT_RUN; LIVE_FIXTURE_READY=NOT_CREATED; BROWSER_ACTUAL=NOT_RUN. Core03 là bằng chứng lịch sử trướcCR004, không phải fresh-demo source cuối. G3 tiếp tục frozen; không triển khai G7 theo tài liệu này.

ROOT `D:\HKDN-TTTV-UTH\UTBridora_SourceCode\utbridora-dataflow`. Resource RUN `dataflow/runtime/target/g6-20261231T105003197Z-23cc4615/`; R1 output `dataflow/runtime/target/g6-final-r1-20261231T142208031Z-454d9db3/`. Chỉ hai fullID/UUID trong baseline được resume, không create/bootstrap/migrate/FRESH.

Trước lệnh runtime phải kiểm quyền còn hạn, metadata/ownership, bốn mẫuRAM và fresh admission. Helper cũ phải được đọc và pin trước sử dụng; lệnh trong hồ sơ G6 gốc chỉ là tham khảo cho đến khi có receipt thực tế R1. Không quảng cáo lệnh chưa chạy là đã kiểm.

REHEARSAL, LIVE và FAULT phải có scope/user/case/week/ROOT/key/generation và delta riêng được đăng ký trước. LIVE giữ đầu vào/PREVIEW, khôngCONFIRM/handoff/report; không tiêu LIVE để kiểm lỗi. Bộ gốc report9e0e0f11-41b4-4d0d-abd7-8141c8afb3d6/revision2/version6 chỉ đọc/replay an toàn, giữ sửa tay và reviewrevision1.

Runbook PowerShell đã kiểm, checkpoint theo bước và fallback sẽ được ghi nối tiếp sau khi có proof R1. G7-T001 chỉ mở khi G6-T006/Gate B cùng tiền nhiệm và G1-T004 đều PASS; T007 deep không tự trở thành dependency mới.


## Runbook cuối — API demo sẵn sàng, runtime đang dừng

**READY_FOR_G7_IMPLEMENTATION=YES; G6-T001–T006/Gate B PASS; T007 PARTIAL.** Đọc phần này thay trạng thái đầu R1. Đây là môi trường synthetic local chạy code UTBridora thật và DataFlow thật; chưa phải hệ thống AI/production hoặc UI G7.

### Đường dẫn và thứ tự tiếp nhận

```powershell
Set-Location 'D:\HKDN-TTTV-UTH\UTBridora_SourceCode\utbridora-dataflow'
$R1 = 'D:\HKDN-TTTV-UTH\UTBridora_SourceCode\utbridora-dataflow\dataflow\runtime\target\g6-final-r1-20261231T142208031Z-454d9db3'
$ResourceRun = 'D:\HKDN-TTTV-UTH\UTBridora_SourceCode\utbridora-dataflow\dataflow\runtime\target\g6-20261231T105003197Z-23cc4615'
git --no-optional-locks branch --show-current
git --no-optional-locks rev-parse HEAD
node "$R1\validity-status.mjs"
powershell.exe -NoProfile -File "$R1\resource-sample.ps1"
```

Các lệnh trên đã được kiểm, chỉ đọc. Branch `feature/utb-dataflow`, HEAD `ae58d532959a95e89ec35d314553cec0256944ed`. Đọc [checkpoint](../../../runtime/target/g6-final-r1-20261231T142208031Z-454d9db3/checkpoint-final.json), [report](G6_FINAL_R1_REPORT.md), [Verification](G6_FINAL_R1_VERIFICATION.md), P09/P10/P11 và phần G7 của roadmap. Pin/diff các thay đổi chưa commit, giữ nguyên shared source đã có. Không triển khai G7 nếu chưa nhận chỉ thị riêng.

Giữ nguyên cả ResourceRun và R1 output trên máy, gồm artifact build local và vùng private có ACL; chỉ copy Markdown hoặc clone Git không cung cấp đủ runtime. Không đưa password/token/cookie/private key vào chat, argv hoặc log. Credential gateway/anchor đã duyệt đến **2026-12-31 23:00 UTC = 01/01/2027 06:00 giờ VN**; lệnh validity không tự gia hạn. Credential NiFi cũ vẫn hết hạn, không dùng hoặc gia hạn trong G6.

### Tài nguyên được resume

| Thuộc tính | DataFlow | Native UTBridora |
|---|---|---|
| Container ID | `008bda220b4baa41015a4f772eda2bee5b415fc3495d4917f8eb13b7fad3d5f9` | `4214c7f24aeb0508ce77541f0440443b03d6054d47a3c63f33dd18c04d7adb5e` |
| UUID | `e5500108-050e-11f2-84a2-ee2d50f8d480` | `23262377-0514-11f2-b96d-527b25e3a4df` |
| Schema | `utb_dataflow_demo` | `utb_g6_native` |
| Volume | `utb-df-g6-23cc4615-dataflow-db` | `utb-df-g6-23cc4615-native-db` |
| Publish / TLS relay / HTTPS | 13362 / 13364 / 19362 | 13361 / 13363 / 19361 |
| Migration tham chiếu | 3 | 74, cao nhất V75 |

Image ID `sha256:c831a0f11348d402b43d77453e17d770be2eef356615a2823fe0f5a0d6c8b9af`; internal network `206aca9137e9cb66af7fe66768548e3e4fc3e83c1e3e4883c4f68cd23025a036`. Cuối R1 cả hai DB stopped/exit0/OOM false, giữ volume/schema/fixtures. Nguồn định danh vẫn ResourceRun; trạng thái cleanup mới nhất nằm trong `writer-failure-final/cleanup-owned-resources.json` của R1.

### Khởi động lại có kiểm soát

Một Codex chuẩn bị **thư mục attempt mới** dưới `dataflow/runtime/target/`, đọc và pin helper trước dùng. Giữ `g6.run` trỏ ResourceRun; `g6.output` và các output/stop/ready/intent/log phải trỏ attempt mới. Chỉ sao chép input định danh/config/fixture cần thiết, giữ ACL; không sao chép stop/ready/checkpoint/fault-plan như trạng thái đang chạy. Kiểm credential/lease/current binding và source/build hash. Không ghi đè các output R1 đã chốt hoặc chạy lại runner đã có kết quả, kể cả `writer-failure-final/run-probe.mjs`.

Trình tự sau đã được thực hiện thực tế ở R1 và lượt `writer-failure-final`. `$Attempt` phải là output mới đã chuẩn bị; block này là hướng dẫn vận hành theo điều kiện, không phải lệnh một lần có thể chạy đè hồ sơ đã có:

```powershell
# Mỗi lệnh được thực hiện tuần tự tại milestone tương ứng.
powershell.exe -NoProfile -File "$Attempt\physical-guard.ps1"
node "$Attempt\monitor03.mjs"
node "$Attempt\resume-database.mjs" dataflow
node "$Attempt\resume-native-inputs.mjs"
node "$Attempt\mysql-relay.mjs" dataflow
node "$Attempt\mysql-relay.mjs" native
node "$Attempt\admit-dataflow-two-db.mjs"
& 'C:\Program Files\Eclipse Adoptium\jdk-21.0.11.10-hotspot\bin\java.exe' "@$Attempt\dataflow-app.args"
# Chỉ tiếp tục sau ready/PID/creation-time, ownership và fresh guard hợp lệ.
node "$Attempt\admit-native-app.mjs"
& 'C:\Program Files\Eclipse Adoptium\jdk-21.0.11.10-hotspot\bin\java.exe' "@$Attempt\native-app.args"
```

Monitor/relay/app là tiến trình kỹ thuật chạy song song với quá trình điều khiển; không chạy block trên như một script chặn tuần tự trong cùng terminal. Lượt bổ sung có `run-probe.mjs` làm bằng chứng điều phối PID/ready/graceful cleanup, không phải runner demo để phát lại. Khi chuẩn bị attempt demo mới, giữ đúng baseline helper đã kiểm và bỏ công việc fault, không tạo API điều khiển công khai hoặc nới grant.

Reserve G6 5%, mỗi MySQL 1 GiB/CPU1, DF toàn JVM 896 MiB, native 1.280 MiB, helper 768 MiB, overhead 256 MiB. Bốn mẫu và fresh sample phải được lưu. Ngoại lệ preallocation của lượt R1 được ghi riêng theo chỉ thị mới của người dùng; không coi mọi screening PASS hoặc tự áp dụng ngoại lệ sang G7. Giữ physical/JVM guard độc lập 5 giây và dừng đúng G6 khi OOM/swap/reserve/ownership có vấn đề. Không restart Docker/WSL hoặc tắt ứng dụng/AI để lấy RAM.

Không FRESH/migrate/repair/reset, không tạo replacement/container/DB/volume/network mới. Xác minh server UUID/schema/account/TLS/collation trước ghi; JDBC VERIFY_IDENTITY. Các scheduler/bootstrap/session cleanup/outbound jobs phải được cô lập như launcher R1 trước bean init. Không dùng port 8080, kể cả health check.

### Chọn dữ liệu và diễn tập 5–7 phút

REHEARSAL đã dùng, report `4bdfed31-2e38-435d-8e86-544097c9fd84`, current revision 2/version 5; review ở revision 1. LIVE có case/ROOT/actor riêng, chỉ input/PREVIEW. Các lệnh sau đã được chạy thành công khi runtime R1 đang hoạt động:

```powershell
node "$R1\demo.mjs" --group LIVE --mode preview
node "$R1\demo.mjs" --group REHEARSAL --mode review
node "$R1\demo.mjs" --group REHEARSAL --mode recover
```

Nếu output runtime ở attempt mới, helper demo/cấu hình phải được đối chiếu lại để đọc đúng fixture và ghi output mới. Không sửa binding/key hoặc đưa về fixture rỗng để ép chạy.

| Phút trình bày | Thao tác | Kết quả cần thấy |
|---|---|---|
| 0–1 | LIVE PREVIEW | 5 công việc, 10 minh chứng; truy nguyên được nguồn; chưa có report. |
| 1–2 | Sinh viên CONFIRM và CREATE qua 003 | Native DRAFT, report ID/receipt thật; DF chỉ mirror. |
| 2–3 | Đổi lựa chọn và UPDATE rõ ràng | Cùng report, version tăng; giữ kiểm tra manual/files/CAS. |
| 3–4 | Sinh viên submit native, Mentor native review | SUBMITTED rồi REVIEWED; không tạo workflow thứ hai ở DF. |
| 4–5 | 004 refresh | Đúng nội dung/nhận xét/revision; tách CURRENT và DELIVERY. |
| 5–7 | Native revision mới, xem history | Current 2 không nhận nhầm review 1; review cũ còn đúng phiên bản. |

Lệnh ghi LIVE dưới đây **chưa chạy** để giữ nguyên bộ demo. Chỉ dùng lúc người trình bày chủ động xác nhận, sau runtime/lease/fixture precondition đạt. Cùng code path đã được diễn tập đầy đủ trên REHEARSAL mới:

```powershell
node "$R1\demo.mjs" --group LIVE --mode fresh --confirm LIVE
```

Script lưu key/payload/checkpoint trước ghi và từ chối fresh trên binding đã dùng. Dừng giữa chừng: xem `demo-live-attempt01.json` nếu đã có; chọn review/recover sau xác minh quyền/receipt, không tạo key mới để né timeout. `LIVE recover` chỉ có ý nghĩa sau khi đã có attempt; nhánh recover đã kiểm trên REHEARSAL. Mất ACK không đồng nghĩa rollback; IN_PROGRESS/UNVERIFIED không cho ghi lại thiếu fencing. Không tự retry 409/429; tối đa 3 lần explicit cùng key khi đúng điều kiện.

### Dừng và fallback

Ghi stop marker cho đúng app theo PID/creation time, chờ exit0; chụp fingerprint/backup bằng observer khi DB còn chạy. Chốt monitor tải, giữ physical guard trong cleanup; đóng relay bằng EOF và xác minh child/listener; chạy helper `stop-owned-g6-final.mjs` đã kiểm trên đúng ID rồi dừng physical guard. Giữ schema/volume/fixtures và mọi attempt, không force kill hoặc xóa dữ liệu. R1 đã hoàn tất quy trình này sau cả hai lượt.

Khi không đủ điều kiện chạy trực tiếp, dùng evidence đã chạy, ghi nhãn rõ. Lệnh fallback chỉ đọc sau đã được kiểm:

```powershell
$Demo = Get-Content -Encoding UTF8 -Raw "$R1\demo-rehearsal-attempt01.json" | ConvertFrom-Json
$Demo | Select-Object status,reportId,phase,actualSeconds | Format-List
Get-Content -Encoding UTF8 -Raw "$R1\final-business-audit-and-preservation-v2.json" |
  ConvertFrom-Json | Select-Object status,newR1ReportCount,newR1OuterReceipts,duplicateReportCaseWeeks | Format-List
```

Thời gian máy của REHEARSAL là 16,971 giây; 5–7 phút là kịch bản thuyết trình, không phải benchmark hoặc thời gian chạy đã đo.

### Hợp đồng cho G7

001→005 tìm command/trạng thái; 002→007 dùng PREVIEW/CONFIRM G5; 003 là đường yêu cầu CREATE/UPDATE duy nhất; 006 đọc snapshot; 008 ghi command/delivery/observation; 004 đọc native và đối soát, không writer. Session/CSRF thuộc UTBridora cùng origin; actor/scope dựng trên server, không chuyển cookie sang DF/NiFi. Native submit/review/revision dùng API hiện hữu `/api/v1/t3/reports`.

UI tách `comparison`, `syncState`, `commitOutcome`, `revisionStatus`; receipt DRAFT là lịch sử, không thay current SUBMITTED/REVIEWED. UPDATE chỉ khi linked DRAFT, current permission/version/projection/file order đều hợp lệ và có xác nhận. MODIFIED hoặc UNVERIFIED giữ nội dung và khóa ghi thiếu an toàn. Command bị từ chối chưa DELIVERY có thể cho comparison UNVERIFIED; chọn đúng DELIVERY đã commit khi giải thích thay đổi native. Lý do UNLINKED có thể là thiếu proof cho phiên bản hiện tại, không được khẳng định report chưa từng liên kết.

Theo dõi typed lỗi 400/401/403/404/409/422/429/503 và 202 pending; giữ form nhập và key khi xử lý lỗi, không full-page reload để né state, không background sync khi đóng trang. Chưa có UI G7 được nghiệm thu; không gắn nhãn browser API tab proof thành UI E2E.

G7-T001 phụ thuộc G6-T006 + G1-T004, hiện MET. T007 vẫn PARTIAL; Gate C còn phụ thuộc A/B và luồng UI tương ứng. G3 frozen tại G3-FINAL-R1; G4/G5 PASS cùng ngoại lệ lịch sử giữ nguyên; G8 GitHub/Jira chỉ là hướng demo tương lai. **Dừng tại G6, chờ chỉ thị G7 riêng.**
