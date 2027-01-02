# G3 / Gate A — Nghiệm thu có điều kiện theo CR003 và CR004

Cập nhật 2027-01-01T14:56:11.542Z. **G3_STATUS = PASS_CONDITIONAL; Gate A = PASS_CONDITIONAL.** Hồ sơ nghiệm thu G3 đã đóng theo phạm vi mới được chủ dự án duyệt. Không phải PASS vô điều kiện hoặc nghiệm thu toàn hệ thống. Nội dung dưới đây thay thế các kết luận PARTIAL/chờ duyệt trong nhật ký lịch sử.

## Quyết định có hiệu lực

| Quyết định | Trạng thái | Phạm vi / điều kiện |
|---|---|---|
| CR-G3-R2-003 | USER_CONFIRMED | POL03: 7 nhánh không dùng được chứng minh bằng selector/source. POL04: bốn logical slots/năm consumer projections được nghiệm thu bằng binding và functional continuity TLS/auth. **16 giá trị bí mật vẫn UNKNOWN; không chứng minh exact equality từ mask/null.** [Xác nhận](../../../runtime/target/g3-final-r2-20270101T092319950Z-a7d9185e/authorization-cr003.json) |
| CR-G3-R2-004 | USER_CONFIRMED | Chuyển điều kiện RAM ≤ 80% và phép đo nghiệm thu≥ 20 phút cùng TC083 sang **DF-G9-T002**, bắt buộc trước nghiệm thu toàn hệ thống. Không miễn tiêu chí, không đổi số đo lịch sử. Các guard OOM/identity/TLS/quyền/disk/bảo toàn queue/dữ liệu vẫn giữ. [Quyết định thay đổi](../../../runtime/target/g3-final-r2-20270101T092319950Z-a7d9185e/CR-G3-R2-004.json) |

P09/P10/SRS là baseline lịch sử, không sửa giờ/task/dependency hoặc source được pin. CR004 là ngoại lệ nghiệm thu có thẩm quyền được tham chiếu tại [ma trận Gate A hiện hành](../../../runtime/target/g3-final-r2-20270101T092319950Z-a7d9185e/gate-a-conditional-acceptance.json) và [danh sách nghĩa vụ G9](../G9/G9_MANDATORY_ACCEPTANCE_OBLIGATIONS.md). Tài liệu G9 này chỉ ghi nghĩa vụ tương lai; **không bắt đầu G9**.

## Kết quả đóng dependency

| Task | Kết luận theo phạm vi mới | Dependency |
|---|---|---|
| DF-G3-T001 | PASS_INHERITED | Kế thừa AC đã chấp nhận |
| DF-G3-T002 | PASS_INHERITED | Kế thừa AC đã chấp nhận |
| DF-G3-T003 | PASS_INHERITED | Kế thừa AC đã chấp nhận |
| DF-G3-T004 | PASS_INHERITED | Kế thừa AC đã chấp nhận |
| DF-G3-T005 | PASS_CONDITIONAL | MET_FOR_REVISED_G3_SCOPE |
| DF-G3-T006 | PASS_CONDITIONAL | MET_FOR_REVISED_G3_SCOPE |
| DF-G3-T007 | PASS_CONDITIONAL | MET_FOR_REVISED_G3_SCOPE |
| DF-G3-T008 | PASS_CONDITIONAL | MET_FOR_REVISED_G3_SCOPE |
| DF-G3-T009 | PASS_CONDITIONAL | MET_FOR_REVISED_G3_SCOPE |
| DF-G3-T010 | PASS_CONDITIONAL | MET_FOR_REVISED_G3_SCOPE |

**10/10 task được chấp nhận trong phạm vi G3 đã điều chỉnh: 4 PASS_INHERITED + 6 PASS_CONDITIONAL; 0 PARTIAL/BLOCKED còn lại tại G3.** Chuỗi T005→T006→T007→T008→T009→T010 được kiểm tra theo thứ tự; không xóa hoặc đổi cạnh dependency. Sáu kết luận có điều kiện cùng mang nghĩa vụ G9-RAM-OBLIGATION-001, không chuyển DF-NFR-009 thành PASS. [AC ledger](../../../runtime/target/g3-final-r2-20270101T092319950Z-a7d9185e/ac-gap-ledger.json).

## Căn cứ nghiệm thu và giới hạn

- Kế thừa bằng chứng hợp lệ: 20/20 nhóm producer (12 có bằng chứng R2 / 8 chỉ kế thừa, có overlap), F04-08/09/14 thực, S10, ACK 4096/4097, tối đa 3 lần gửi, không auto-retry 409/429, rollback SQL, raw 2 MiB/oversize, retention/orphan 7 ngày và receipt 14 ngày. Không chạy lại test hoặc runtime.
- C-F04-12 có FetchFile ROUTE permission.denied đúng UUID và bulletin; Original giữ, SQL/HTTP delta 0, fixture mới đã khôi phục ACL/nội dung.
- A/B cùng retained instance trước config writes; strict0/semantic0; C đủ 4 services / 18 processors hợp lệ. Ba consumer có PREPARE 201 / MANIFEST_CHECK 200 / CHUNK 200 / ACK thực. Negative controls TLS/auth là bằng chứng HTTPS endpoint kế thừa, ánh xạ theo consumer/service/source; **không tuyên bố đã sửa secret/chứng thư để tạo ca âm NiFi riêng cho từng processor**. [Nghiệm thu POL03/POL04](../../../runtime/target/g3-final-r2-20270101T092319950Z-a7d9185e/persistence-pol03-pol04-acceptance.json).
- Benchmark giữ đúng **1.000 terminal / 55 receipt / 60 initial logical units**, 50 CHUNK ACK đã đối soát;66 captured attempts = 60 initial + 2 fault + 4 cached replay. Không suy census transport lịch sử từ capture. Không biến các parent FAIL/141/91/UNKNOWN thành PASS.
- Theo proof runtime cuối đã lưu: DB 10.421 dòng, core 0 / boundary ERROR 14 / auxiliary ERROR 212 được bảo toàn; loss 0 / unauthorizedDelta 0; hai container dừng,14 exec / 3 start cycles exit 0, monitor exit 0; 96 protected metadata không drift. Lượt đóng hồ sơ này **không gọi Docker/DB/HTTP**, chỉ xác minh hash proof và 2.971 source pins với 5 override CR001. Không khẳng định metadata hiện thời bằng một phép đo mới.

## Nghĩa vụ bắt buộc chưa nghiệm thu toàn hệ thống

**DF-NFR-009 = NOT_MET theo số đo lịch sử; DF-TC-083 = NOT_RUN.** Peak lịch sử **89,4301994094%**; lượt scoped gần nhất **87,5385702586%**, min Available **2.099.662.848 byte**. Không đổi raw monitor, không gán PASS, không suy≥ 20 phút từ lượt chức năng 72,5 giây.

G9-RAM-OBLIGATION-001: DF-G9-T002 phải kiểm thử/đo RAM ≤ 80% trong≥ 20 phút theo TC083 trên combined isolated demo được cấp quyền, ghi workload và phần mềm song song, CPU/RAM/disk/swap/OOM/restart/queue và bảo toàn. **G9-T003 và nghiệm thu toàn hệ thống/Gate E phải kiểm nghĩa vụ đã đóng.** Chưa chạy G9; không cần chủ máy giải phóng RAM để đóng G3 ở thời điểm này. [Nghĩa vụ dạng máy đọc](../../../runtime/target/g3-final-r2-20270101T092319950Z-a7d9185e/g9-mandatory-resource-obligation.json).

Gate B/G7/full Gate C giữ nguyên trước lượt đóng hồ sơ; không tự nâng trạng thái hoặc cho phép triển khai phase tiếp. G4–G7/AI8080, DB/volume/queue/evidence không bị thao tác. Protected DB contents NOT_INSPECTED; source ứng dụng thay đổi trong lượt này 0; test/runtime starts/Git mutations/commit/push/merge/deploy=0.

Hồ sơ: [Checkpoint hiện hành](../../../runtime/target/g3-final-r2-20270101T092319950Z-a7d9185e/checkpoint-final.json) · [Ma trận nghiệm thu](../../../runtime/target/g3-final-r2-20270101T092319950Z-a7d9185e/gate-a-conditional-acceptance.json) · [Manifest Gate A](../../../runtime/target/g3-final-r2-20270101T092319950Z-a7d9185e/gate-a-conditional-manifest.json) · [43 hash hồ sơ trước được bảo toàn](../../../runtime/target/g3-final-r2-20270101T092319950Z-a7d9185e/gate-a-prior-manifest-resolutions.json).

---

# Lịch sử trước quyết định CR003/CR004 — không dùng làm trạng thái hiện hành

# G3-FINAL-R2 — Cập nhật đóng gap nghiệm thu

Cập nhật 2027-01-01T14:05:39.815Z. **Đã đóng gap ACL thực và bổ sung continuity sau restart; G3 vẫn PARTIAL, Gate A NOT_ACCEPTED.** Hai mục còn mở là RAM và quyết định tiêu chí persistence. Kết luận dưới đây thay thế trạng thái cũ; toàn bộ nhật ký phía sau được giữ nguyên.

| Điều kiện | Kết quả mới | Bằng chứng |
|---|---|---|
| C-F04-12 | PASS: Windows ACL ReadData deny trên một fixture mới; FetchFile ROUTE permission.denied đúng UUID; Original giữ, HTTP/SQL delta0; ACL và nội dung được khôi phục | [Provenance/bulletin proof](../../../runtime/target/g3-final-r2-20270101T092319950Z-a7d9185e/r2-accept01-acl-route-proof.json) |
| Persistence/continuity | A→B cùng NiFi, trước mọi config write; bốn services/18 processors hợp lệ; PREPARE201 → MANIFEST_CHECK200 → CHUNK200 → ACK thật, SQL/receipt đối chiếu | [Continuity](../../../runtime/target/g3-final-r2-20270101T092319950Z-a7d9185e/r2-accept01-active-consumer-continuity-proof.json) |
| POL03/POL04 | 7 nhánh inactive có selector/source proof, bốn logical slots/năm consumer projections có binding và functional continuity; 16 giá trị vẫn UNKNOWN. **CR-G3-R2-003 chờ người dùng quyết định**, chưa tự miễn exact equality | [Review16trường](../../../runtime/target/g3-final-r2-20270101T092319950Z-a7d9185e/r2-persistence-acceptance-review.json) |
| DF-NFR-009 | NOT_MET: peak scoped samples **87,53857%**, min Available **2.099.662.848byte**; chuẩn≤80%. Thiếu ít nhất **1.270.195.815byte (1,183GiB)** tại cùng mức peak. Cần chủ máy giải phóng khoảng2GiB rồi đo lại; không tự stop tài nguyên protected | [Resource plan](../../../runtime/target/g3-final-r2-20270101T092319950Z-a7d9185e/resource-retest-plan.json) |

Quan sát ≥20phút chưa chạy tiếp khi đã biết vượt80%; không tạo một PASS20phút từ lượt72,5giây chức năng. Monitor độc lập phủ cả startup/restart/load/cleanup; peak riêng monitor87,51253%, peak targeted sample87,53857%. Chênh lệch do thời điểm lấy mẫu, không phải cùng một mẫu. Peak lịch sử89,43020% giữ nguyên; G9/TC083 không chạy.

**Task đầy đủ vẫn 4PASS_INHERITED/6PARTIAL:** T005 chỉ còn NFR; T006/T007 còn chuỗi dependency; T008 còn dependency và quyết định POL03/POL04; T009 còn NFR/dependency; T010 còn T009. ACL không còn là blocker. Ma trận hiện hành: [AC ledger](../../../runtime/target/g3-final-r2-20270101T092319950Z-a7d9185e/ac-gap-ledger.json).

Đã dừng sạch hai container G3,14 Engine exec và3 start cycles có exit0 thực; monitor exit0; không OOM,0 process/listener G3 còn mở. DB **10.409→10.421 dòng**: chỉ delta được đăng ký của fixture mới, loss0/unauthorizedDelta0. Core queue0; giữ14 boundary ERROR (tăng1 Original ACL) và212 auxiliary ERROR. Đối chiếu96 container protected: drift0; source2.971 pins với5override CR001 vẫn đúng. Không sửa thêm source ứng dụng, không sửa tài nguyên AI/G4–G7, DB protected NOT_INSPECTED. [Safety](../../../runtime/target/g3-final-r2-20270101T092319950Z-a7d9185e/r2-accept01-safety.json).

Hai ca runtime bổ sung là ACL và luồng continuity; không chạy lại Java/Node unit suites hay benchmark đã đạt. Giữ 1.000 terminal/55receipt/60initial của benchmark cũ, không cộng luồng continuity thành số benchmark. Giữ mọi attempt đỏ. Commit/push/merge/deploy=0.

Tiếp tục từ [Checkpoint](../../../runtime/target/g3-final-r2-20270101T092319950Z-a7d9185e/checkpoint-final.json); gói hash mới tại [Manifest](../../../runtime/target/g3-final-r2-20270101T092319950Z-a7d9185e/final-r2-acceptance-manifest.json).70hash của manifest cũ đều còn đối chiếu được tại chỗ hoặc bản lưu nguyên byte: [Prior manifest resolutions](../../../runtime/target/g3-final-r2-20270101T092319950Z-a7d9185e/followup-prior-manifest-resolutions.json).

---

# Nhật ký trước cập nhật đóng gap

# G3-FINAL-R2 — Kết quả cuối và giới hạn nghiệm thu

Cập nhật 2027-01-01T13:35:59.528Z. **Thực thi chức năng đã hoàn tất trong phạm vi R2; G3 = PARTIAL, Gate A = NOT_ACCEPTED, chưa sẵn sàng owner acceptance.** Không chạy G4–G10, không commit/push. Nhật ký phía dưới là lịch sử, không thay thế kết luận này.

## Kết quả đã kiểm chứng

- **20/20 nhóm producer có bằng chứng chức năng**, gồm 12 nhóm có bằng chứng R2 và 8 nhóm chỉ kế thừa. Đây là các nhóm có overlap, không phải20 lần chạy độc lập; không cộng retry/setup thành test mới.
- Benchmark cùng năm file retained: **1.000 terminal,55 receipt,60 initial logical units,50 CHUNK ACK đã xác minh/drain**.66 lần gửi được capture được đối soát thành60 initial+2 fault+4 cached replay; không suy tổng transport từ capture. [Proof SQL/wire/ACK/provenance](../../../runtime/target/g3-final-r2-20270101T092319950Z-a7d9185e/r2-close02-five-by-200-proof.json).
- F04-08/09/14 đều có proof producer/native SQL;11 ca discovery đo đúng hợp đồng và ghi giới hạn old/equalmtime. [Discovery](../../../runtime/target/g3-final-r2-20270101T092319950Z-a7d9185e/r2-gaps01-discovery-summary.json); [PREPARE lost ACK](../../../runtime/target/g3-final-r2-20270101T092319950Z-a7d9185e/r2-gaps01-C-F04-08_PREPARE_ACK_LOSS_RESTART_CR001-proof.json); [CHUNK lost ACK](../../../runtime/target/g3-final-r2-20270101T092319950Z-a7d9185e/r2-gaps02-C-F04-09_LAST_CHUNK21_ACK_LOSS_RESTART_CR001-proof.json).
- CSV/JSON201 và malformed bị từ chối đúng; current-grants revoked replay và409 không tạo effect.429/503 exhaustion dùng fault relay cách ly với PREPARE/MANIFEST thật; không claim backend tự phát các controlled status.
- MySQL rollback thật quan sát được uncommitted writes rồi rollback,3 native CHUNK503,0 CHUNK receipt/effect. [Rollback](../../../runtime/target/g3-final-r2-20270101T092319950Z-a7d9185e/r2-tail01-rollback-proof.json).
- Raw đúng2MiB được chấp nhận;2.097.153 byte bị từ chối413, không truncate hoặc SQL effect. [Raw oversize](../../../runtime/target/g3-final-r2-20270101T092319950Z-a7d9185e/r2-tail01-RAW_2097153_BYTES_REJECTED_WITHOUT_TRUNCATION-proof.json).

## Task: tách own functional evidence và nghiệm thu đầy đủ

| Task | Trạng thái đầy đủ | Kết quả chức năng / giới hạn |
|---|---|---|
| DF-G3-T001 | PASS_INHERITED | AC owner trước và source/contract pin hợp lệ; có selected/current runtime supplement. |
| DF-G3-T002 | PASS_INHERITED | AC owner trước và source/contract pin hợp lệ; có selected/current runtime supplement. |
| DF-G3-T003 | PASS_INHERITED | AC owner trước và source/contract pin hợp lệ; có selected/current runtime supplement. |
| DF-G3-T004 | PASS_INHERITED | AC owner trước và source/contract pin hợp lệ; có selected/current runtime supplement. |
| DF-G3-T005 | PARTIAL | Discovery đạt theo hợp đồng; NFR009 và actual ACL deny chưa đóng. |
| DF-G3-T006 | PARTIAL | Normalization/splitting/boundaries đạt; dependency T005 còn PARTIAL. |
| DF-G3-T007 | PARTIAL | ACK proof kế thừa và regression hiện hành; dependency T006 chưa đóng. |
| DF-G3-T008 | PARTIAL | Retry/replay/ERROR đã có proof; dependency T007 và persistence limits. |
| DF-G3-T009 | PARTIAL | Benchmark/restart/backpressure đạt trong phạm vi; NFR009 và dependency T008. |
| DF-G3-T010 | PARTIAL | Retention/expiry kế thừa hợp lệ; dependency T009 chưa đóng. |

**4 task PASS_INHERITED,6 task PARTIAL,0 BLOCKED_RUNNER.** Không nâng dependency thành MET chỉ vì own test đã chạy. [Ledger duy nhất, đủ20 nhóm và lý do từng task](../../../runtime/target/g3-final-r2-20270101T092319950Z-a7d9185e/ac-gap-ledger.json).

## Vì sao chưa chốt G3/Gate A

1. **DF-NFR-009 chưa đạt:** host used RAM cao nhất **89.4302%**, Available thấp nhất **1,780,936,704 byte (1.659GiB)**. Spec yêu cầu combined isolated demo≤80%RAM máy. WARNING_ONLY cho phép chạy, không miễn NFR.18 monitor đã đóng không báo OOM; không suy resource PASS từ không OOM. Phần mềm đồng thời được giữ nguyên; không stop AI/G7/ứng dụng người dùng. Không claim đã hoàn tất toàn bộ resource observation≥20 phút của GateA; formal TC083/G9 không chạy.
2. C-F04-12 chứng minh đọc thất bại khi source thành directory, **không chứng minh Windows ACL permission.denied**. Routing có trong topology nhưng actual ACL branch chưa được nghiệm thu.
3. Persistence cuối: strict4/semantic0 trên nonsecret projection,16 opaque UNKNOWN; Snapshot C4 services/18 VALID có proof. Không suy exact secret equality từ mask/null hoặc tự miễn đầy đủ FIX02A/POL01–05.
4. Vì các điều kiện trên, task/dependency và project Gate A chưa đủ; Gate B/G7/fullGate C giữ trước R2.

## Nguồn, kiểm thử và bảo toàn

HEAD **31f129e69e739f1483acba1eeb09f8f86215aa06**, branch feature/utb-dataflow. Source guard2.971 pin với đúng5 override CR001; chỉ2 flow JSON,builder,validator và test tương ứng thay đổi. Java ứng dụng/POM/schema/authority algorithms không sửa. CR002 chỉ sửa runner đếm và phân loại replay; đối soát chính xác từng capture, không dùng≥64 để PASS. JAR hiện hành reuse theo r2-build-epoch.json.

15 Java selected executions và37 Node guard/contract/correction cases trong5 XML đạt; bốn cached-observer test đã chạy riêng nằm trong suite7 nên không cộng lần hai. Kế thừa199Java/291model-component-tool/30SQL(5retention là subset)/6HTTPS-auth/lab94HTTP+152component theo pin/contract, **không phải đã rerun**. [Metrics và nguồn test](../../../runtime/target/g3-final-r2-20270101T092319950Z-a7d9185e/final-r2-metrics.json).

DB G3 cuối **10409 dòng**; strict preservation theo từng khoảng ghi nhận loss0/unauthorizedDelta0. Core queue0; giữ13 ERROR ở boundary và212 auxiliary ERROR. Tail monitor actual process exit0,3 container-start cycle và18 Engine exec có exit0 quan sát độc lập; lock helper rollback/release tự nhiên. Hai container G3 stopped/exited0,không OOM; volume/schema/raw/fixtures/queue/evidence giữ nguyên.96 protected containers metadata không drift; protected DB contents NOT_INSPECTED. [Đối chiếu an toàn cuối](../../../runtime/target/g3-final-r2-20270101T092319950Z-a7d9185e/final-r2-safety.json).

Giữ nguyên mọi parent FAIL và141/91/UNKNOWN lịch sử; correction proof không sửa màu attempt cũ. Helper inventory đầu R2 từng retrieve full inspect vào bộ nhớ trước khi lọc; không có Env được lưu/in thành artifact, nhưng không được tuyên bố chưa từng retrieve Env. Các kiểm tra sau dùng formatted metadata; không vận hành AI/8080 hoặc G4–G7. Secret scan chỉ là kiểm tra pattern trên đầu ra chọn lọc, không bảo đảm tuyệt đối toàn bộ repository.

## Điểm dừng và tiếp tục

Đã hoàn tất các ca chức năng được phép, runtime đã dừng. **Không chạy lại benchmark/ca đã đạt**, không tự thực hiện G4–G10,không commit/push/merge/deploy. Phần cần xử lý tiếp là review/đóng các gap NFR/resource,ACL và persistence đúng quyền và AC; không tự đổi RAM cap,giảm chuẩn hoặc đóng stack được bảo vệ. [Checkpoint cuối](../../../runtime/target/g3-final-r2-20270101T092319950Z-a7d9185e/checkpoint-final.json); [Manifest](../../../runtime/target/g3-final-r2-20270101T092319950Z-a7d9185e/final-r2-manifest.json).

---

# Nhật ký tiến độ và bàn giao trước kết luận cuối

# G3-FINAL-R2 — Checkpoint bàn giao tài khoản Codex

Cập nhật ngày 01/01/2027. Dừng theo yêu cầu chuyển tài khoản của người dùng, sau attempt `r2-cr02`. Đây là báo cáo tiến độ, chưa phải nghiệm thu G3.

**G3: PARTIAL; Gate A: NOT_ACCEPTED; owner acceptance: chưa đủ điều kiện.** Không triển khai phase khác. Prompt tiếp tục nằm tại [CODEX_HANDOVER_G3_FINAL_R2.md](CODEX_HANDOVER_G3_FINAL_R2.md).

## 1. Nguồn và vị trí lưu

- Workspace: `D:\HKDN-TTTV-UTH\UTBridora_SourceCode\utbridora-dataflow`.
- Branch: `feature/utb-dataflow`; HEAD: `31f129e69e739f1483acba1eeb09f8f86215aa06`.
- Run R2 duy nhất: `dataflow/runtime/target/g3-final-r2-20270101T092319950Z-a7d9185e/`.
- Owner R2: `a7d9185e-9e50-41aa-ba9f-e3589f0288a8`. Runtime bị Git ignore; đổi tài khoản trên cùng máy phải giữ nguyên thư mục này.
- Ledger duy nhất: `ac-gap-ledger.json`; checkpoint: `checkpoint-final.json` trong run trên. Các tên artifact dưới đây tương đối với run R2, trừ khi ghi rõ nguồn kế thừa.
- Mốc nguồn: `baseline.json` gồm 2.971 pin; `source-epoch-002.json` và `source-epoch-003.json` ghi các delta được duyệt, không thay baseline gốc.

## 2. Task và mức hoàn thành

| Task | Trước R2 | Checkpoint hiện tại | Phần còn lại |
|---|---|---|---|
| DF-G3-T001 | PASS | PASS_INHERITED | Giữ bằng chứng raw/PREPARE, lease và current authority; chưa sửa Java |
| DF-G3-T002 | PASS | PASS_INHERITED | Giữ parser/ordinal/locator; hồi quy đúng phần bị ảnh hưởng |
| DF-G3-T003 | PASS | PASS_INHERITED | MANIFEST_CHECK read-only và hai mode không đổi |
| DF-G3-T004 | PASS | PASS_INHERITED | Transaction/receipt-first/14 ngày không đổi |
| DF-G3-T005 | PARTIAL | PARTIAL | Discovery/F04 còn thiếu runtime và điều kiện NFR liên quan |
| DF-G3-T006 | PARTIAL | PARTIAL | 201/malformed/exact raw boundary và dependency T005 |
| DF-G3-T007 | PARTIAL | PARTIAL | Lab/native ACK cũ còn bằng chứng; chưa đóng dependency và regression profile mới |
| DF-G3-T008 | PARTIAL | PARTIAL | 409/429/exhaustion, discovery/restart, dependency và các giới hạn persistence |
| DF-G3-T009 | BLOCKED | BLOCKED_RUNNER | Workload retained mới đạt 280/1.000 terminal, 19/55 receipt; còn 36 CHUNK cần commit |
| DF-G3-T010 | PARTIAL | PARTIAL | Retention technical kế thừa; dependency T009 chưa đóng |

20-case ledger vẫn có **11/20 nhóm có bằng chứng chức năng kế thừa**, chưa thêm nhóm producer hoàn tất mới tại R2. Không cộng attempt/setup/retry thành ca test mới. Sau thay đổi queue profile, các hồi quy bị ảnh hưởng vẫn đang chờ; không suy đủ AC từ con số 11/20.

## 3. Kết quả R2 thực tế

1. Build backend hiện hành offline, 15/15 Java tests được chọn đạt; `r2-build01-junit/summary.json`. JAR và hash nằm trong `r2-build-epoch.json`, SHA-256 `4f1e0c825aa4f9c807e6515c2cc55a7bed03e541e58ca2602f6565fd37def502`. Không đổi POM/dependency/source Java.
2. 16 ca Node policy/budget RAM duy nhất đạt, `r2-ram-guards.xml`; không đếm lần chạy lặp. Profile POOL và ROLLBACK được biên dịch offline against nguồn hiện hành, mỗi profile có 8/8 class byte-identical với profile R1 đã kiểm. ROLLBACK mới chỉ compile, chưa phải SQL runtime PASS.
3. Đã renew quyền synthetic và dry-run/apply/replay catalog bằng canonical provisioner cho 11 ROOT: `r2-renew01-preservation.json`. Chỉ 11 ROOT counters/version và 11 audit catalog được thay đổi; 6.196 → 6.207 dòng, dữ liệu khác giữ nguyên. Không sửa grants/schema hay tạo lại DB.
4. Bài retained 5×200 được tiếp tục trên chính năm file/generation cũ, không publish lại. `r2-bulk05` thêm một CHUNK; `r2-cr01` thêm bảy CHUNK. Checkpoint hiện tại: **280 terminal, 19 receipt = 5 PREPARE +14 CHUNK**, 6.551 dòng SQL. Bốn CHUNK ACK đã drain có proof; chưa drain thêm trong `r2-cr01`.
5. `r2-cr01-binary-preservation.json`: so 6.250 dòng cũ, thêm đúng 301 dòng từ bảy receipt và các delta được đăng ký, `loss=0`, `unauthorizedDelta=0`. Cả fingerprint trước/sau `r2-cr02` đều khớp fingerprint sau `r2-cr01`, 6.551 dòng. `r2-cr02` có **0 business HTTP**.
6. Queue gần nhất được capture tại `r2-cr02` fresh B, trước mọi business scheduling: **43 core Original +4 boundary Original**, ngoài ra 212 auxiliary ERROR kế thừa. Giữ nguyên cả ERROR. Không có final queue capture riêng sau business ở `r2-cr02`, vì chưa đi vào business.

Mục tiêu chưa đổi: **1.000 terminal, 55 receipt, 60 initial logical HTTP units**. Captured wire attempts phải tách retry/fault; không gọi chúng là tổng số transport thực nếu thiếu provenance cho các request bị chặn trước capture.

## 4. CR-G3-R2-001 đã được người dùng duyệt

Root cause: vòng feedback có thể deadlock khi RouteOnAttribute cần output khả dụng nhưng các edge đều bị back pressure. Đã đối chiếu JAR processor NiFi 2.13.0 cài thực tế; proof trong `installed-router-scheduling-proof.json`.

| Queue | Profile được duyệt |
|---|---|
| 59 core connection còn lại, gồm delivery | Giữ 3 FlowFiles /128 KiB |
| Chỉ feedback 011→012 | 64 FlowFiles /128 MiB |
| Hai external ERROR holding queue của test | 64 FlowFiles /8 MiB |

`authorization-cr001.json` ghi USER_CONFIRMED. `r2-cr01-cr-runtime-migration-proof.json` chứng minh chỉ đổi capacity của đúng ba connection khi STOPPED, không đổi nội dung queue hoặc scheduling. Sau đổi, NiFi đã tiến thêm bảy CHUNK commit thật, chứng minh vòng tắc trước đó đã được giải quyết trong lượt này; chưa thay cho full workload PASS.

Nguồn sửa đúng năm file: `dataflow/nifi/pg02-flow.json`, `combined-flow.json`, `harness/pg02-build.mjs`, `integration/tier05-nifi.mjs`, `integration/tier05-nifi-contract.test.mjs`. Diff: 15 insertions, 5 deletions tại thời điểm kiểm. Tám ca contract đạt trong `r2-cr001-contract.xml`, gồm từ chối nới delivery, sai đích feedback, sai capacity và expiration. Không thay ACK guard, retry≤3, heap/cap/CPU, hash, quyền hoặc chống trùng.

## 5. Hai lỗi runner mới nhất và cách tiếp tục

- `r2-cr01` FAIL_RECORDED: ACK drain chỉ tìm transcript R1, bỏ sót ACK R2 cũ dù receipt/hash đúng. Đã sửa bản helper trong run `r1-batch-ack-drain.mjs` để tra các transcript R2 tường minh; đồng thời siết TLS/connection/key/sequence. **Sửa này chưa đi tới bước drain để được runtime xác nhận**, vì lượt sau dừng ở lỗi anchor.
- `r2-cr02` FAIL_RECORDED: `r2-cr02-progress-chain.mjs` gọi hàm kiểm lịch sử trên fingerprint 6.250 dòng; hàm con lại so với **current** anchor 6.551 dòng. Assertion `DATABASE_CHANGED_SINCE_LAST_ACCEPTED_ANCHOR` do áp sai thời điểm anchor. Fingerprint DB thực tế trước/sau vẫn đúng 6.551 dòng và giống byte-digest với cuối `r2-cr01`; không có business write trong lượt này.
- Cleanup preservation wrapper của `r2-cr02` còn lỗi thứ cấp `beforeScopes` chưa được khởi tạo khi preflight fail (`Cannot read properties of undefined (reading 'ingest_receipt')`). Không có `r2-cr02-binary-preservation.json`; không báo wrapper PASS. Proof fingerprint trước/sau độc lập phải được phân biệt với guard chưa chạy xong.

Việc đầu tiên của phiên mới: sửa G3-owned runner để kiểm từng transition lịch sử bằng validator tương ứng, nhưng **chỉ kiểm current anchor với current fingerprint**. Giữ kiểm tra đầy đủ row/column/receipt/hash và zero unauthorized delta. Bổ sung nhánh cleanup no-business an toàn khi preflight chưa có beforeScopes. Lưu repro và hồi quy offline trước runtime. Không reset anchor, không đổi DB để khớp lỗi tool, không bỏ batch continuation guard. Có thể kế thừa A/B `r2-cr02` nếu chứng minh cùng instance, cấu hình, queue và không có mutation; không bắt buộc restart lại vô ích.

Sau đó tạo attempt mới create-exclusive trong cùng run R2, resume đúng 36 CHUNK còn lại, reconcile receipt trước mọi retry. Driver `r2-cr02-run-five.mjs` còn lỗi trên, **không chạy lại mù quáng**. Các file `r2-cr-run-gaps.mjs`, `r2-cr-gaps-harness.mjs`, `r2-cr-fault-case.mjs` chỉ được chuẩn bị, **NOT_RUN**; chỉ dùng sau benchmark và preservation đầy đủ. Chúng bao gồm discovery, F04-08/09 regression, ca âm, rollback và raw oversize cuối cùng.

## 6. Persistence, F04, retention và giới hạn

- `r2-cr01-fresh-A-B-proof.json`: strict0/semantic0. `r2-cr02-fresh-A-B-proof.json`: strict4/semantic0; không mô tả strict4 thành strict0. Cả hai cùng retained NiFi, queue thực, 0 configuration mutation trước B, 16 opaque UNKNOWN. Delta profile được duyệt là thay đổi epoch có chủ đích, không phải old/new persistence equality.
- Snapshot C đã có ở `r2-cr01`; C của `r2-cr02` chưa thực hiện. Không claim C mới PASS. POL01–05, exact opaque equality và mọi điều kiện Gate A còn phải đối chiếu đầy đủ.
- F04-08/09 có bằng chứng producer/native SQL/ACK loss/restart từ R1, giữ giới hạn cleanup cũ. Hồi quy profile CR mới đã chuẩn bị nhưng chưa chạy. F04-14 và các discovery matrix còn thiếu runtime.
- Retention/expiry SQL cũ chỉ kế thừa trong phạm vi pin/contract hợp lệ. Receipt 14×24 giờ UTC từ committed_at bất biến; orphan chỉ xóa thật khi ≥7 ngày, có lease và reference checks, giữ raw cần replay. Không xóa dữ liệu cũ trong R2. T010 còn dependency T009.

## 7. Tài nguyên, RAM và cleanup

- G3 retained NiFi/MySQL IDs và image/owner/project được ghi trong `handover-runtime-safety.json`, không tạo container mới. MySQL UUID `9086d404-0451-11f2-9a1e-46be5de51ced`, schema `utb_dataflow_demo`, utf8mb4_0900_bin, V1–V3 giữ nguyên.
- Tám lượt monitor R2 đã đóng, không báo OOM. Minimum Windows Available quan sát toàn R2: **1.788.014.592 byte**; maximum used **89,3882%**, từ `r2-bulk05-monitor-final.json`. Đây là host usage gồm workload đồng thời, không phải riêng RSS G3. Quyền WARNING_ONLY không miễn DF-NFR-009≤80%; điều kiện này chưa đạt trong quan sát trên. TC083 formal/G9 không chạy.
- Handover 10:54 UTC ngày 01/01/2027: hai container G3 STOPPED/exited0, OOM=false, restart count0; lease `0008` released. Monitor cuối actual process exit0, ba container-start cycle và tám Engine exec có exit0 quan sát độc lập. Không listener LISTENING ở 13348/18448/18148/18149 tại kiểm tra bàn giao.
- Không tô xanh lịch sử: `r2-cr01` có một helper MySQL TLS bytes exit141; monitor cleanup PASS không phủ nhận exit141 đó. Attempt compile cũ bị worker chặn exit91 trước javac; attempt sửa sau compile đạt. Lịch sử R1 có các exit141/UNKNOWN được giữ nguyên.
- Đối chiếu metadata mới nhất: 98 container, 96 ngoài G3 được bảo vệ không drift; listener thụ động 8080/19460 không có ở thời điểm đo. Không truy vấn nội dung DB protected. Một helper inventory ban đầu đã lấy full inspect vào bộ nhớ trước khi lọc; không lưu/in Env ra artifact, nhưng không được tuyên bố tuyệt đối “chưa hề retrieve Env”. Các kiểm tra tiếp theo dùng Docker formatted metadata.
- G4/G5/G6, G7 owner clone, AI/8080 không được vận hành hoặc sửa bởi R2. Giữ các ngoại lệ lịch sử G4 và trạng thái Gate B/G7/full Gate C trước R2. G8–G10 NOT_RUN.

## 8. Trạng thái bàn giao

Đã dừng theo yêu cầu người dùng, giữ toàn bộ container/volume/schema/fixture/queue/raw/evidence. Source guard khớp 2.971 pin với đúng năm override được khai báo; staging rỗng, HEAD không đổi. Báo cáo này và prompt bàn giao là hai tài liệu mới; không có commit/push/merge/deploy.

**Tiếp tục G3-FINAL-R2 từ lỗi runner trên; không quay về G0.4C, không làm lại G3 từ đầu và không chuyển sang G4–G10.**

## Ti?p t?c sau b?n giao ? r2-cr03

Ng??i d?ng ?? y?u c?u ti?p t?c G3. Ngu?n/branch/HEAD v? 2.971 pin v?i n?m override ???c ki?m l?i; hai resource G3 ??ng identity, 96 protected container kh?ng drift. ?? th?m runner CR03, gi? to?n b? validator: l?ch s? ki?m theo t?ng transition v? current anchor ch? ki?m v?i fingerprint hi?n t?i. Ba ca offline regression PASS (`r2-cr03-chain-regression.xml`); preflight MySQL th?t x?c nh?n chain v? current6.551d?ng (`r2-cr03-interrupted08-reconciliation.json`). B?ng ch?ng A/B cr02 ???c k? th?a sau khi ki?m l?i ??ng43core+4boundary v? config, kh?ng ch?y restart th?a. ?ang th?c thi, ch?a n?ng tr?ng th?i task/GateA. Checkpoint v? ledger trong RUN l? ngu?n ti?n ?? m?i nh?t.

### CR03 d?ng ? c?n duy?t CR-G3-R2-002

Ti?n ?? m?i:500/1.000terminal,30/55receipt(5PREPARE+25CHUNK),7.824d?ngSQL,14/50ACK?? drain. L??tcr03 c?12HTTP nh?ng11receiptm?i; bulletin InvokeHTTP ghi SocketTimeout, c?ng Original/bytes v? retry1?2. StrictSQLpreservation PASS, loss0/unauthorizedDelta0. Observer d?ng v? ?p uniqueness c?a commit m?i l?n cached receipt; disposition guard c?n thi?u transcriptcr01 trong whitelist n?n ch?a b?o queue-preservation to?n b?PASS. Hai container d?ngexit0,kh?ngOOM;96protected kh?ngdrift.

Auto-review t? ch?i patch c? ?i?u ki?n>=64 v? thay expected khi ch?a c? quy?n ri?ng; patchkh?ng?pd?ng. ?? l?p RUN/CR-G3-R2-002.json ?? duy?t ph?n lo?i cachedreplay, ??i so?t ch?nh x?c t?ng attempt, resume theo receiptth?t, kh?ngn?i1000/55/60/max3. Helper ph?n lo?i m?i ch? chu?n b?, b?n Node regressionPASS; ch?a n?i runtime. G3/GateA v?nPARTIAL/NOT_ACCEPTED.

### CR-G3-R2-002 ?? ???c duy?t ? cr04 ?ang ch?y

Ng??i d?ng ?? duy?t r? CR002 trong chat; `authorization-cr002.json` l?u x?c nh?n, proposal c? gi? nguy?n. B?n b? auto-review ch?n kh?ng ???c ?p d?ng. B?n m?i gi? ch?nh x?c60initiallogicalunits,55receipt,1.000terminal,max3; ph?n lo?i t?ng cached replay/fault b?ng transcript/binding/body/nativeResponseHash, kh?ng d?ng>=64 ?? nghi?m thu. B?y Node regression ??t, kh?ng c?ng b?n ca ?? ch?y l?p. ??i chi?u offline ba transition ??n7.824d?ng/25CHUNK??t. Runtime `r2-cr04` ?ang ch?y; ch?a coi helper/ledger model th?nh NiFi runtimePASS.

### CR04 ?? ho?n t?t s? li?u nghi?p v?; s?a b?ng ch?ng kh?ng ph?t l?i t?i

S? li?u th?c t? cu?i:1.000terminal,55receipt,50ACK??drain,10.099d?ngSQL,corequeue0,gi?boundaryERROR1. SQLstrictpreservation loss0/unauthorizedDelta0. ??i so?t capture:60initialunits,66capturedattempts=60+2fault+4cachedreplay; kh?ng suy to?n b? transport t? capture. Parentcr04 v?nFAIL v? t?n artifactbackpressure kh?ngt?n t?i v? disposition guard nh?m splitfragment ch?a c?chunk.seq l?MANIFEST. ?? x?c ??nh actualsealedbulk07timeline/queue-age v?bulk08continuation; t?o corrective closeoutr2-close01 ch???cSQL/provenance, kh?ngproducer/businessHTTP/replay. ?ang ch?y, ch?a c?ng b?benchmark/task/GateAPASS.

### Close02 ? benchmark proof hi?u ch?nh PASS trong ph?m vi

`r2-close02-five-by-200-proof.json` x?c minh actualSQL b?ng snapshotcommit, native receipt/wire/bodyhash,50ACK,provenance/DROP cho30Original, queuecore0/ERROR1;1.000terminal/55receipt/60initiallogicalunits. Close02 businessHTTP0, strictbinarypreservation loss0/unauthorizedDelta0, monitorcleanupPASS, parentresultPASS. Parentcr04FAIL v?close01FAIL gi? nguy?n. Kh?ng rerun t?i, kh?ng mi?n NFR ho?c taskdependency. ?? chuy?n sang `r2-gaps01` cho c?c ca producer c?n thi?u.

### Gaps01 ? 11 ca discovery th?c t? ?? ??t

`r2-gaps01-discovery-summary.json` g?m F04-01/02/03/04/05/06/07/10/11/12/13: .part/naming/nested,minage,atomicready,old/equalmtime v?recovery,duplicate/reuse,hai queuedrestart tr??cHTTP,missing/unreadable fetch. ??y l? k?t qu? runtime theo t?ng expected, kh?ng ph?i11nh?mproducer20m?i. Old/equalmtime c?gi?i h?nproducercontract; unreadable directorykh?ngch?ngminhWindowsACLdeny. F04-08/09?angh?iquyprofileCR001;F04-14v?nch?ach?yt?i m?c n?y.

### Gaps01 d?ng tr??c faultCHUNK; ROOT21 catalog ?? ??ng b?

F04-08 m?iPASS. F04-09 g?p503tr??c fault doROOTrows21auditv1/signedcatalogv2; guardpermitsLinksfailclosed, kh?ngs?asharedsource. Gaps01strictpreservationPASS loss0/unauthorizedDelta0,10.156d?ng;haiCHUNKOriginal?anggi?,retries0,m?iunit??g?im?tl?nnative503,PREPAREc?nnguy?n21PENDING. Renew02toolguardch?c?choph?p11ROOTc?n?nd?ngkh?ngSQLdelta. Renew03helperm?i pin??ngROOT21,canonicaldryrun/applyCAS/replayPASS,10.156?10.157,??ngm?tauditv?ROOTcounters/version;kh?ng??iquy?n/policy/workingdata. ?angsettlehaiOriginalb?ngstrictbatchvalidatorv?iplan21????ngk?;kh?ngpublishl?i,kh?ngreset,kh?ngn?ngattemptF04-09c?th?nhPASS.

### Settle01 ? effect ho?n t?t, disposition correction tr??c ca m?i

HaiOriginalc?ho?nt?t21record,haiCHUNKreceiptv?haiACK;kh?ngpublish/reset. SQLstrictcontinuation d?ngunchangedvalidatorv?iplan21????ngk?PASS,10.247d?ng,loss0/unauthorizedDelta0. Parentsettle01v?nFAIL v?dispositionhelperc?nconstant10fragmentc?aBULK200;metadataactualfile21l?2fragment20+1. Gaps02b?tbu?cki?mactualSQL/receipt/hash/drainv?provenanceDROPv?iexpected2??ngcasetr??cm?iproducerm?i. Kh?ng??iBULK200expected10,kh?ngreplayhaiCHUNK??xong.

### Tail01 ?? k?t th?c; t?ng h?p cu?i ch?a ho?n t?t

`r2-tail01-result.json`: PASS_COMBINED_CASES_CURRENT_SOURCE. Correction exhaustion, MySQL rollback qua rowlock th?c v? raw2.097.153byte reject413 ??u ?? c? proof; strict preservation loss0/unauthorizedDelta0, monitorcleanstopPASS. Ng??i d?ng ng?t phi?n tr??c ph?n t?ng h?p cu?i. Ch?a c?p nh?t nghi?m thu ??y ??20nh?m/10task/NFR/manifest n?n G3/GateA ch?a ???c c?ng b?PASS. Checkpoint ?? ghi runtimekh?ngc?nactive v? c?c proof ?? ti?p t?c t?ng h?p, kh?ng ch?y l?i c?c ca ?? ??t.


## Tiếp tục đóng gap nghiệm thu theo yêu cầu chủ dự án

Bắt đầu 2027-01-01T13:52:03.499Z. Kết luận PARTIAL trước đó giữ nguyên cho tới khi có bằng chứng mới. Chỉ xử lý permission.denied, persistence/POL và tài nguyên trong G3; không phát lại benchmark đã đạt. RAM mới đo Available 6.245.830.656 byte, total 16.849.293.312 byte; đây là baseline trước start, chưa phải NFR PASS.

**CR-G3-R2-003 — NEEDS_USER_DECISION:** đề xuất POL03: chỉ đánh dấu nhánh không sử dụng là N/A khi selector/descriptor đúng release chứng minh; POL04: nghiệm thu binding và functional continuity TLS/auth thực cho bốn logical slots/năm consumer projections. Mọi giá trị opaque vẫn UNKNOWN; không tuyên bố exact secret equality. Không miễn chuẩn RAM 80%, không đổi bảo mật/credential/source ứng dụng. Chi tiết nằm trong `CR-G3-R2-003.json` của run R2.
