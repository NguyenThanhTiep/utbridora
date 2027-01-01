# G7-PRE01 — Kết quả và mức sẵn sàng bàn giao

**Hiện hành:** C01 phương án B đã được duyệt; C02 tạm hoãn, dùng API hiện có và không tự sửa backend; RAM R2 giữ nguyên; chủ dự án cho phép commit/push đúng mười tài liệu HANDOVER. Đọc mục “Phê duyệt bàn giao và publication” cuối tài liệu để lấy trạng thái hiện tại, không yêu cầu duyệt lại C01.

**Nhãn lịch sử:** Nội dung PRE01 và R2 bên dưới, đến trước mục phê duyệt publication, giữ trạng thái/QA tại thời điểm tương ứng. Các câu C01/publish còn chờ là lịch sử đã được phê duyệt mới thay thế, không còn là điều kiện chờ hiện hành. Số đo/metadata Docker cũ không phải kiểm chứng mới; chính sách RAM R2 tiếp tục áp dụng cho máy Duy.

Ngày01/01/2027. **Hoàn tất hồ sơ chuẩn bị; chưa gửi Duy, chưa triển khai G7 hoặc Docker DEV.** Source baseline `dbb2a25bc19566de1436e6234ac61e0c36734a6f`, branch feature/utb-dataflow. Mốc ae58 của G6 là lịch sử trước publish;1.412 source pins R1 vẫn khớp raw source tại máy owner.

## Trả lời12 câu hỏi

| Câu hỏi | Kết luận có căn cứ |
|---|---|
|1. GitHub đủ chưa? | Đủ source G1–G6 để phát triển G7. Chưa có môi trường DEV5service chạy sẵn, chưa có UI G7.10 tài liệu HANDOVER mới còn local. |
|2. Bổ sung bao nhiêu file? | **10 Markdown** cần publish sau duyệt. Không có application source G6 chưa commit. Docker/DEV/UI files tương lai do Duy tạo chưa phải số file triển khai thực tế. |
|3. Chỉ có local? | G6/R1 launchers, datasource guard, fixture orchestration, profiles/private trust, relays, monitor, build artifacts và runtime evidence. Kiểm kê107 helper metadata trong phạm vi manifest. Không chuyển nguyên các binding này. |
|4. Owner cần đóng Docker? | Không khuyến nghị. Phương án A tạo thêm công việc/runtime trên máy owner, ngoài quyền PRE01. |
|5. Duy tự đóng được? | Có cơ sở source/recipe để tự xây theoB, nhưng phải giải quyết DEV listener/datasource/TLS/provisioning; chưa kiểm chứng Docker trên máy Duy. |
|6. Chuyển DB/volume? | Không.2 DB/volume/schema/fixtures mới trên máy Duy; không dump/copy owner, không LIVE/report gốc. |
|7. Credential/anchor? | Tạo mới Gateway credential, issuer/CA/cert/truststore, trust anchors/operator/source/catalog leases và synthetic login; không cấp lại bằng cách chuyển key cũ. |
|8. Owner làm gì? | Chốt C01, nắm C02, duyệt/publish10 tài liệu bằng yêu cầu Git riêng, bảo đảm quyền clone/PR, gửi repo/branch/SHA thực/prompt. |
|9. Duy nhận gì? | Toàn tree Git đúng HANDOVER_COMMIT và10 tài liệu; không target/private/DB/volume/cache. |
|10. Duy độc lập đến đâu? | DEV bootstrap, synthetic input, toàn mã UI/API G7 và tests độc lập. Không cần source/DB bí mật owner. Full AC thiếu read fields cần CR; full Gate C còn Gate A/NiFi. |
|11. Dependency nào còn? | G7-T001 G6-T006/G1-T004 đã MET; G6-T007 deferred không thêm làm blocker. G3 freeze giữ nguyên, Gate A/NiFi chưa đủ để full T003/C. T004/T005 làm kỹ thuật độc lập nhưng giữ cạnh nghiệm thu. |
|12. Rủi ro demo? | Bootstrap fixed loopback, fixture/provisioning complexity, nested error/202, Vite fallback8080, missing drawer fields, TLS/expiry, RAM và Gate A. Có biện pháp/điều kiện dừng trong hồ sơ; không cam kết lịch khi chưa đo máy Duy. |

## Bảng trạng thái

| Mục | Trạng thái | Căn cứ / giới hạn |
|---|---|---|
| SOURCE_AUDIT | COMPLETE_STATIC_WITH_LIMITATIONS | Source/Git/metadata có mục tiêu; không full repository/runtime audit |
| GITHUB_READINESS | G1_G6_SOURCE_READY; HANDOVER_DOCS_LOCAL_ONLY | ls-remote dbb2 khớp local;10 tài liệu chưa publish |
| DOCKER_HANDOVER_READINESS | DESIGN_READY_NOT_BUILT | Kiến trúc5services, DEV boundary và startup plan; chưa chạy máy Duy |
| DATABASE_REPRODUCIBILITY | RECIPE_SOURCE_VERIFIED; NEW_ENV_NOT_RUN |71SQL+3 Java native, DF V1–V3, factory input/catalog/current authority |
| CREDENTIAL_PROVISIONING | RECREATE_REQUIRED; NOT_PROVISIONED | Không đọc/chuyển/renew credential owner |
| API_CONTRACT_READINESS | SOURCE_VERIFIED_WITH_READ_METADATA_GAP |001–004/DTO/routing/error/state đã đối chiếu; filename/excerpt/full decision history thiếu |
| G7_TASK_MAPPING | FIVE_TASKS_MATCHED_P09 | Dependency/FR/NFR/API/DB/UI/TC giữ nguyên; G7 NOT_STARTED |
| DUY_PROMPT_READINESS | COMPLETE_FOR_STATIC_REVIEW | Prompt độc lập chat, có self-discovery commit/source/bootstrap/fixtures/tests/demo/stop |
| OWNER_ACTION_REQUIRED | C01_AND_PUBLISH_10_DOCUMENTS | Chưa tự Git mutation/gửi source/cấp quyền |
| READY_TO_HANDOVER | CONDITIONAL_NOT_YET_SHARED | Đủ hồ sơ để owner review; cần chốtC01/publish. Không phải Docker/G7 runtime PASS. |

## Những phát hiện ảnh hưởng trực tiếp

| Mã | Phát hiện | Xử lý dự kiến |
|---|---|---|
| PRE-F01 | G6 source đã publish nhưng target helpers/private profiles không có Git | Duy tái tạo từ recipe Git+02, không xin copy DB/private run |
| PRE-F02 | DF production bind/DB target cố định loopback | DEV entrypoint/datasource riêng có guards tương đương; C01, không sửa policy chung |
| PRE-F03 | Vite API/file fallback8080 | Config DEV explicit2proxy+CA, fail-closed, chỉ native G7 |
| PRE-F04 | Shared api.ts chưa parse nested DataFlow error,202 có thể bị toast success | Module-local typed transport, reuse session/CSRF/deadline, không auto mutation retry |
| PRE-F05 |001 default limit50 trái report/history max20 | G7 adapter gửi≤20 và tách3 loại history/cursors |
| PRE-F06 | DF-UI-003 yêu cầu metadata chưa có đủ ở source response | Hiển thị đúng dữ liệu hiện có; ghi missing AC, CR read-only enrichment C02 trước thay backend |
| PRE-F07 | Gate C phụ thuộc actualNiFi/Gate A đang frozen | Làm demo UI/API thật riêng, không nâng full task/gate |
| PRE-F08 | Migration native có 3 locations, collations/FK bắt buộc | 66 base+3 main+2 week4 SQL và 3 Java/convergence; fresh 1 lần, validate/no-op, giữ checksum |
| PRE-F09 | Docker context/production frontend không tương đương DEV | Root ignore loại web-demo; Nginx release không hot reload. Duy tạo DEV build context allowlist, explicit nested target/private exclusions và runtime secret mounts. |

## A. Việc chủ dự án cần làm

1. Duyệt phương án B/C01 trong [owner checklist](07_G7_OWNER_CHECKLIST.md), không cần chạy Docker trên máy mình.
2. Nắm gap C02; chỉ duyệt read enrichment khi có contract/diff cụ thể nếu cần full AC.
3. Yêu cầu publish10 tài liệu sau review, gửi Duy SHA commit có HANDOVER, repo và [prompt hoàn chỉnh](G7_CODEX_PROMPT_DEV_DUY.md); bảo đảm quyền clone/PR.

## B. Việc Codex của Duy tự làm

Kiểm source/máy/guard→DEV5service→migrations/TLS/credential/catalog mới→synthetic input→G7 UI/API→browser tests/sửa lỗi→demo/runbook/evidence. Không dùng private owner hoặc chạy G3/G8–G10; không tự publication trước Duy duyệt. Tách technical readiness và full acceptance.

## Quyết định mới, không hỏi lại quyết định cũ

- **G7-PRE-C01 — khuyến nghịB**: Duy tự đóng DEV trên máy mình, được thêm entrypoint/datasource DEV độc lập có guard, không sửa shared policy. Giảm việc owner, cần effort bootstrap thực tế; trạng thái NEEDS_OWNER_CONFIRMATION.
- **G7-PRE-C02 — read metadata gap**: khuyến nghị tiếp tục core UI, chuẩn bị CR enrichment001/005 theo scope cho phần drawer thiếu. Chưa cấp quyền sửa backend; ảnh hưởng full AC metadata, không ngăn core journey.

Không yêu cầu duyệt lại ARCH-B2/AUTH-D, G3 freeze, G4/G5, G6 Gate B hay T007 deferred. Hai quyết định trên không phải C01–C06 G6.

## Bộ10 file

1. [Source audit](01_G7_SOURCE_AUDIT.md)
2. [Docker/DB/provisioning plan](02_G7_DOCKER_HANDOVER_PLAN.md)
3. [Transfer manifest](03_G7_TRANSFER_MANIFEST.md)
4. [API/UI contract](04_G7_API_AND_UI_CONTRACT.md)
5. [Tasks/acceptance](05_G7_TASKS_AND_ACCEPTANCE.md)
6. [Demo7–10 phút](06_G7_DEMO_SCENARIO.md)
7. [Owner checklist](07_G7_OWNER_CHECKLIST.md)
8. [Duy quick start](08_G7_DUY_QUICK_START.md)
9. [Prompt Codex Duy](G7_CODEX_PROMPT_DEV_DUY.md)
10. [Báo cáo này](G7_PRE01_FINAL_REPORT.md)

## Giới hạn và an toàn

PRE01 chỉ đọc Git/source/docs/metadata và tạo10 tài liệu mới dưới HANDOVER. Không sửa application/config/migration/Dockerfile/Compose hoặc evidence/checkpoint G3–G6. Không build/test/start/stop/exec/DB/dump/volume copy/credential renewal/Git mutation/HTTP8080/provider/PR/send/deploy. Nội dung DB cũ NOT_INSPECTED; không claim fingerprint DB vừa được kiểm. Metadata2 G6 ở đầu khảo sát stopped/exit0/OOM=false; paths/UUID/schema/volume theo hồ sơ lịch sử, không chuyển làm runtime Duy.

Kế thừa G6 T001–T006/GateB PASS và T007 PARTIAL; không toànG6/G7/project PASS. G4 ngoại lệ lịch sử và G3 frozen giữ nguyên. Docker Duy, native session/browser G7 và full Gate C chưa chạy trong PRE01.

## QA cuối và điểm dừng PRE01

- Đủ **10 Markdown UTF-8**, không file rỗng hoặc lỗi decode; 63 liên kết tương đối có đích, 28 bảng Markdown đúng số cột. Không có heading/fence chưa đóng hoặc trailing whitespace được phát hiện trong kiểm tra tài liệu.
- 102 mã canonical được tham chiếu đều tồn tại trong nguồn đặc tả/P09. Năm dòng registry và năm dòng trace G7 khớp P09; không đổi dependency/effort/trạng thái baseline.
- 98 path GIT_BASELINE trong transfer manifest đều tồn tại; 107 helper local được liệt kê theo đúng phạm vi top-level mjs/ps1 và Java runtime-src. Không gọi đây là kiểm toán toàn bộ nội dung helper/target.
- Ba khối lệnh PowerShell trong tài liệu parse syntax thành công, **không thực thi lệnh trong khối**. Mermaid được rà cấu trúc, chưa parser/render verification. Không chạy application tests trong PRE01.
- Quét mẫu private key/token/JWT/credential URL/AWS key không có finding; rà các đoạn credentials cho thấy chỉ schema/tên trường/quy trình, không giá trị bí mật. Prompt không chứa drive path hoặc container/run identity của owner.
- 1.412 source pins R1, 98 file trọng yếu và 5 hồ sơ checkpoint/manifest/acceptance/resource giữ hash. Tracked diff/cached diff không có thay đổi; HEAD/branch giữ dbb2/feature/utb-dataflow. Chỉ 10 file HANDOVER mới untracked, không có change ngoài phạm vi được phát hiện bằng Git status.
- Hai metadata G6 trước/sau khớp sau sắp xếp map keys và mounts theo Destination; mọi giá trị đã capture vẫn được đối chiếu, không bỏ field để qua kiểm tra. Cả hai stopped/exit0/OOM=false, image/caps/ports/networks/mounts giữ nguyên. Nội dung DB/volume không đọc. Filter publish8080 có0 dòng ở hai lần, không kết luận toàn stack AI từ filter đó; hành động AI/HTTP8080=0.

**G7_PRE01_STATUS=COMPLETE_STATIC_WITH_RECORDED_LIMITATIONS. READY_TO_HANDOVER=CONDITIONAL_ON_C01_AND_DOCUMENT_PUBLICATION. G7_EXECUTION=NOT_STARTED.**

Dừng tại PRE01: chưa đóng gói Docker thực tế, chưa commit/push, chưa gửi source/PR/cấp quyền cho Duy. Sau khi owner chốtC01 và publish bộ10 tài liệu, Duy dùng quick-start/prompt để tự dựng DEV và triển khai G7 trên máy mình. C02 và full Gate C vẫn giữ điều kiện riêng đã nêu.

## Cập nhật G7-PRE01-R2 — 01/01/2027 (lịch sử R2; chính sách RAM tiếp tục áp dụng)

Nguồn quyết định: chỉ thị trực tiếp của chủ dự án **“G7-PRE01-R2 | Máy Duy 16 GB • Thiếu RAM vẫn tiếp tục chạy”**, ngày 01/01/2027. **RAM đã được duyệt, không cần duyệt ngoại lệ RAM từng lần.** R2 áp dụng trực tiếp dù R1 chưa hoặc đã được dùng.

### Phạm vi thay thế và quyền còn chờ

- Chỉ thay quản lý bộ nhớ, tổ chức chạy và reporting liên quan trong HANDOVER cho máy Duy 16 GB. Mốc 5% là cảnh báo/giảm tải, không admission floor và không thay bằng mức sàn khác.
- Bỏ điều kiện phải đủ dự toán/tổng cap/đỉnh dự kiến, ba mẫu cách 10 giây, fresh RAM admission hoặc chờ hồi lên 5% trước thử. UNKNOWN metric, swap đang dùng và dự toán thiếu không tự chặn Compose/launcher/test/demo hay kết thúc G7.
- Có lỗi thật thì giữ lỗi/evidence, bảo vệ dữ liệu, giảm tải đúng workload G7, khôi phục/reconcile và retry có giới hạn khi an toàn; BLOCKED_RAM chỉ dành đúng bước có căn cứ thực tế sau thử nhẹ hơn.
- Giữ heap/cap Docker/JVM/WSL đã có, OOM protection, business timeouts/healthchecks, quyền/ownership/TLS/DB/session/CSRF/integrity, toàn bộ task/AC/test/dependency và hợp đồng API.
- G7-PRE-C01/phương án B vẫn NEEDS_OWNER_CONFIRMATION; G7-PRE-C02 chưa cho phép enrichment001/005; publish/giao thực thi vẫn cần quyền riêng. RAM approval không thay các trạng thái này. READY_TO_HANDOVER vẫn có điều kiện C01 và publish.
- Máy chủ dự án/AI/G3/G6 không nhận chính sách RAM mới. R2 không chạy Docker, ứng dụng, DB, lệnh trong tài liệu hoặc kiểm chứng môi trường Duy.

### Chính sách trước / sau

| Nội dung | PRE01 gốc — lịch sử, đã bị thay cho máy Duy | R2 hiện hành cho máy Duy |
|---|---|---|
|5% RAM vật lý|Reserve bắt buộc|warningBytes=ceil(totalPhysicalBytes×5/100); Available≤mốc chỉ cảnh báo|
|Dự toán thiếu/tổng cap chưa đủ|Chặn runtime/đợi đủ ngân sách|Cảnh báo, thử tuần tự bước tới theo dependency; không reserve trước service chưa chạy|
|Lấy mẫu|Ba mẫu cách10s và fresh bắt buộc|Đo nhanh/trong lúc làm khi lấy được; UNKNOWN chỉ số còn thiếu; không measurement gate|
|Dưới5% hoặc swap dùng, còn tiến triển|Có thể chặn/dừng theo guard RAM|Tiếp tục, thêm tối đa một tải nặng mỗi lần, giảm worker/tải nền tùy chọn|
|OOM/lỗi cấp phát thực|Không đổi thành thành công|Giữ evidence, bảo vệ dữ liệu, giảm tải, retry có giới hạn và kiểm lại ca bị ảnh hưởng|
|BLOCKED_RAM|“Không đủ RAM” có thể được diễn giải từ dự toán|Chỉ đúng bước có lỗi thực tế sau phương án nhẹ hơn; tiếp tục phần độc lập|
|Playwright/demo|Chưa chốt worker cho máy16GB|Một worker, từng browser; giữ đồng thời tab/session/concurrency cần thiết trong một ca; tránh build/test nặng khi demo|
|Kết quả test|Không có ngoại lệ AC|RAM_WARNING tách khỏi test outcome; đủ AC có thể PASS cùng warning, NOT_RUN/OOM/app/integrity vẫn ghi thật|

### Kiểm logic giả định — chỉ rà tài liệu, không runtime

Ví dụ totalPhysicalBytes=17.179.869.184 (16 GiB), warningBytes=858.993.460, xấp xỉ819,2 MiB. Đây là phép tính giả định, không số đo RAM máy owner hoặc Duy. Các kỳ vọng sau được đối chiếu với chính sách prompt/02 trong QA R2:

| Ca tĩnh | Giả định | Kỳ vọng đúng theo R2 |
|---|---|---|
|01A|Available4GiB, dự toán toàn bộ6GiB|RAM_WARNING, thử bước tiếp theo tuần tự, không chờ đủ6GiB|
|01B|Available4GiB, riêng bước tới4,5GiB|Cảnh báo và thử tải thấp đúng dependency, không chặn chỉ vì thiếu0,5GiB dự toán|
|02|Available600MiB dưới mốc5%, máy/service còn tiến triển|Tiếp tục, giảm song song, không chờ hồi lên5% hoặc tắt service cần demo|
|03|Không lấy được metric WSL, các guard bắt buộc khác đạt|UNKNOWN metric đó, tiếp tục dựa trên health/tiến độ/tín hiệu còn lại|
|04A|Container OOM-kill thật|Giữ lỗi/evidence, ngừng thêm tải nặng, bảo vệ dữ liệu, giảm tải và retry an toàn đúng bước|
|04B|Docker từ chối cấp phát thật|Xử lý lỗi thực của bước đó, không ghi PASS hoặc kết thúc mọi phần G7; retry an toàn, không đợi5%|
|05A|Session hết hạn|Giữ auth/clear data/relogin đúng contract, không bypass vì RAM cao/thấp|
|05B|Sai DB UUID|Chặn ghi sai target, giữ ownership guard; RAM warning không vô hiệu lỗi này|
|05C|TLS lỗi|Chặn hop lỗi, không trust-all/bỏ hostname/CSRF|
|05D|Kết quả ghi chưa rõ|Tra command/receipt server, reconcile trước cân nhắc retry; không phát lại CREATE/UPDATE/CONFIRM mù|
|05E|Playwright1worker, ca cần2tab/2session/concurrency|Một kịch bản vẫn giữ hai tab/session hoặc cạnh tranh thật, không tuần tự hóa assertion đồng thời|

### Hash trước sửa và so sánh untracked

Đã đọc đủ mười file, lưu nội dung trước và SHA-256 trong bộ nhớ. Không stage để xem diff; không tạo file backup/script thứ11. Bảng là hash **trước R2**, không tự tham chiếu hash sau của báo cáo này.

| File | SHA-256 trước R2 |
|---|---|
| `01_G7_SOURCE_AUDIT.md` | `fff6380838d8787442653f59b64105f2659d3b37a26d2cd0f03f5a5b463e05d3` |
| `02_G7_DOCKER_HANDOVER_PLAN.md` | `29fb33a8f91db069627c2ec34eed029c21370460cfdc9ea4980b01d80a7f78a0` |
| `03_G7_TRANSFER_MANIFEST.md` | `d277e0178007e1cddcf4e5989b47d50bfac448b426c5e61694ecf64a5a830db6` |
| `04_G7_API_AND_UI_CONTRACT.md` | `96bd7c4446db4c429394cb824e43a1c5363acef5afcbcdecda28e363b02f5de2` |
| `05_G7_TASKS_AND_ACCEPTANCE.md` | `322a162ac64e0e9a59c9802934d6db3864fb21026ad1a6977f95da8a9f4ba144` |
| `06_G7_DEMO_SCENARIO.md` | `04f0a95b34b8f61388e0005a499abfdfc69b695d0c81e5d827e58becdd6adaf6` |
| `07_G7_OWNER_CHECKLIST.md` | `dff6369a566729c806e8cd41763dc8a818d81f2e1870ed83add6ef34374d45b5` |
| `08_G7_DUY_QUICK_START.md` | `62a5ef9c254907e4648a9dc9b6f6eb90f9b74736c493f643c7149cbbb3749e52` |
| `G7_CODEX_PROMPT_DEV_DUY.md` | `653aa2465bdaf73104015375142dc459e8938dac7f4159226a3bd05104c05206` |
| `G7_PRE01_FINAL_REPORT.md` | `1ebb74ddccbe003be086a23df2f11e249ad6493a3f0f70efefac9a19eee046d2` |

### Giới hạn và phần còn chờ

Không triển khai G7, không xác minh runtime Duy. Source G1–G6 vẫn lấy mốc dbb2a25bc19566de1436e6234ac61e0c36734a6f; chưa gán SHA chứa HANDOVER tương lai. C01/phương án B và quyền publish chưa duyệt; C02 cần CR riêng nếu bổ sung metadata drawer. Giữ G3 frozen/Gate A chưa nghiệm thu, G4/G5 PASS cùng ngoại lệ lịch sử, G1-T004 và G6-T001–T006/Gate B PASS kế thừa, G6-T007 PARTIAL. Full Gate C vẫn cần A/B/NiFi/API/browser thật.

### Kết quả QA mới của R2

- Đọc/kiểm tĩnh đủ **10 Markdown UTF-8**, không thêm tệp thứ 11. So sánh trước/sau riêng cả file untracked bằng bản nội dung và SHA-256 trong bộ nhớ, không stage.
- **7 file sửa:** 02,05,06,07,08, prompt Duy và báo cáo này. **3 file giữ nguyên từng byte:** source audit01, transfer manifest03 và API/UI contract04. Không cần cập nhật hash manifest03 vì không có hash tài liệu RAM mới được nhúng ở đó; hash trước của báo cáo này chỉ là lịch sử, không tự tham chiếu hash sau.
- **65 liên kết tương đối** có đích, **33 bảng** đúng số cột; heading/fence/whitespace/UTF-8 không phát hiện lỗi. **104 mã canonical**, gồm pipeline IDs, đều tồn tại trong P09; tập ID trước/sau bằng nhau.
- Prompt giữ đủ **15 mục lớn**; các mục1–4,6–12 và phần mở đầu giữ nguyên nội dung từng byte. Chỉ mục5 và các phần tổ chức test/demo/checkpoint/reporting liên quan ở13–15 đổi. Các dòng registry/trace P09 của5 task, bảng demo, API/DTO/12actions/UI/security và dependency không bị thay.
- Chỉ một chính sách RAM hiện hành trong prompt; policy dùng trong02/prompt đồng nhất. Không còn admission rule cũ về đủ dự toán/tổng cap, ba mẫu cách10s/fresh hoặc sàn5% đang áp dụng. Các câu “không bắt buộc/không chặn” là chỉ thị R2; mô tả trước/sau và QA PRE01 được gắn nhãn lịch sử.
- Kiểm tĩnh **11 tình huống** trong5 nhóm yêu cầu:4GiB so với dự toán6GiB/bước4,5GiB,600MiB vẫn responsive,UNKNOWN WSL,OOM-kill/Docker allocation refusal,session hết hạn/saiUUID/TLS/unknown write và1worker giữ2session/concurrency. Kỳ vọng khớp chính sách; đây không phải11 test runtime.
- Phép tính giả định16GiB cho warningBytes **858.993.460**,600MiB=629.145.600 byte dưới mốc vẫn được tiếp tục khi đáp ứng. Không đọc RAM thực của owner/Duy hoặc tuyên bố đã đạt reserve.
- Ba khối PowerShell parse syntax thành công, không chạy lệnh trong khối. Các khối lệnh không bị sửa; không thêm lệnh phá dữ liệu. Quét mẫu secret/private key/token/JWT/credential URL/AWS key không có finding; prompt không thêm drive path/container/run identity của owner.
- Git chỉ đọc: HEAD vẫn dbb2a25bc19566de1436e6234ac61e0c36734a6f, branch feature/utb-dataflow, cùng lineage source. Tracked diff và staged diff rỗng; status vẫn chỉ10 Markdown HANDOVER untracked. Nội dung7 tệp đã đổi được kiểm bằng bản trước trong bộ nhớ, không nhầm status untracked không đổi với nội dung không đổi.
- R2 không đọc/đo lại Docker, DB, G3/G6 runtime hay1412source pins; những số liệu/metadata đó ở phần PRE01 là lịch sử. Không ứng dụng/build/runtime test, Docker action, HTTP, DB/migration/provisioning/renewal/dump, source/config/security edit, Git mutation, PR, deploy hoặc gửi dữ liệu. Không kết luận trạng thái hiện tại của AI/DB từ QA Markdown.

### Trạng thái chốt và việc còn chờ

```text
G7_PRE01_R2=COMPLETE_STATIC
DUY_RAM_POLICY=CONTINUE_ON_LOW_RAM_5PCT_WARNING_ONLY
G7_EXECUTION=NOT_STARTED
DUY_RUNTIME=NOT_VERIFIED
READY_TO_HANDOVER=CONDITIONAL_ON_C01_AND_DOCUMENT_PUBLICATION
```

Các giá trị trên là trạng thái tài liệu; không nhận runtime/demo/Gate C PASS. RAM đã duyệt, không hỏi lại. Chủ dự án còn cần chốt riêng C01/phương án B và cho phép publish10 tài liệu trước khi gửi prompt thực thi G7 cho Duy. C02 vẫn chưa cho mở rộng001/005 và cần CR cụ thể nếu muốn bổ sung. Dừng sau cập nhật hồ sơ R2, chưa publish/giao thực thi.

## Phê duyệt bàn giao và publication — 01/01/2027 (hiện hành)

Nguồn: chỉ thị trực tiếp của chủ dự án sau R2, duyệt C01 phương án B, tạm hoãn C02, giữ RAM R2 và yêu cầu commit/push đúng mười tài liệu HANDOVER.

| Mục | Trạng thái hiện hành / phạm vi |
|---|---|
| G7-PRE-C01 | USER_CONFIRMED_OPTION_B — Duy tự xây Docker DEV/launcher/datasource độc lập có guard trên máy mình, không xin duyệt lại C01 |
| G7-PRE-C02 | DEFERRED_BY_OWNER — ưu tiên chức năng/demo bằng API hiện có; không tự sửa backend/enrichment001/005, CR riêng nếu cần |
| DUY_RAM_POLICY | CONTINUE_ON_LOW_RAM_5PCT_WARNING_ONLY — giữ nguyên R2, không yêu cầu duyệt ngoại lệ RAM |
| PUBLISH_APPROVAL | USER_CONFIRMED_EXACT_TEN_DOCUMENTS_ON_feature/utb-dataflow |
| READY_TO_HANDOVER | APPROVED_FOR_PINNED_SOURCE_HANDOVER — nhận đúng commit đã publish đủ mười file, không còn chờ phê duyệt C01 |
| G7_EXECUTION_ON_OWNER | NOT_STARTED; không có quyền thực thi G7 trên owner |
| DUY_RUNTIME | NOT_VERIFIED; Docker/G7/Gate C không nhận PASS từ publication |

Source G1–G6 tối thiểu vẫn là dbb2a25bc19566de1436e6234ac61e0c36734a6f. SHA bàn giao là **commit chứa đủ mười tài liệu**; pin sau push bằng remote ref và Git tree/blob. Không dùng ae58/dbb2 thay SHA bàn giao hoặc nhúng SHA tương lai vào chính nội dung commit. Tin nhắn gửi Duy sau xác minh phải ghi SHA thực tế.

Đợt này chỉ cập nhật chỉ dẫn/phê duyệt và publish tài liệu. Không sửa application source, triển khai G7 trên owner, build/runtime/Docker/DB/volume/LIVE/G3–G6/AI8080, force push, merge main, cấp quyền GitHub, gửi tin hoặc tạo PR. C02/AC/Gate A/C và giới hạn lịch sử giữ đúng phạm vi, không coi deferred metadata thành đã triển khai.

Chủ dự án chỉ cần nhận kết quả xác minh publication, bảo đảm Duy có quyền đọc repo, rồi gửi tin nhắn đã soạn; không cần chốt lại C01/RAM. Duy clone/pin commit, tạo feature/utb-dataflow-g7-duy, mở prompt và giao Codex kiểm môi trường rồi chủ động triển khai G7 trên máy Duy.

### QA trước commit tài liệu đã duyệt

- Kiểm lại đủ 10 Markdown UTF-8: 65 liên kết tương đối có đích, 34 bảng đúng cấu trúc, không lỗi heading/fence/whitespace phát hiện. Quét mẫu secret/private key/token/JWT/credential URL/AWS key không có finding; prompt không chứa đường dẫn/container binding của owner.
- C01 được ghi USER_CONFIRMED_OPTION_B trong chỉ dẫn hiện hành; C02 DEFERRED_BY_OWNER và không tự sửa backend. Các trạng thái chờ duyệt PRE01/R2 chỉ nằm trong phần lịch sử, không yêu cầu Duy duyệt lại C01.
- RAM R2 giữ nguyên hành vi; chỉ sửa câu ghi nhận C01 đã duyệt khi giao G7. Mốc5% vẫn chỉ cảnh báo. Mười dòng registry/trace của5task không đổi; bảng/DTO examples API và bảng demo không đổi. Tập104mã tham chiếu giữ nguyên.
- Ba khối PowerShell parse syntax thành công, không chạy khối lệnh trong quá trình kiểm tài liệu. Không runtime/app/Docker/DB/G3–G6/AI action.
- Git trước stage: branch feature/utb-dataflow, HEAD dbb2a25bc19566de1436e6234ac61e0c36734a6f, đúng lineage; staged/unmerged rỗng, chỉ10file HANDOVER untracked. Được phép stage đúng10file này, commit/push thường. Nếu index/xung đột hoặc source thay đổi xen vào thì giữ nguyên và báo, không gộp file khác.
- Publication được xác minh sau lệnh push: remote SHA phải bằng commit local và tree chứa đúng10file có blob khớp nội dung đã rà. SHA thực tế được ghi trong tin nhắn bàn giao sau xác minh; tài liệu dùng cơ chế pin commit, không tự tham chiếu SHA chưa tồn tại.
