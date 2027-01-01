# G6-FINAL-R1 — Báo cáo thực hiện

## Tiếp nhận — 31/12/2026

HEAD `ae58d532959a95e89ec35d314553cec0256944ed`, branch `feature/utb-dataflow`, đúng ROOT, không reparse/junction ở ROOT và hai parent đã kiểm. Git có40 file entry kế thừa, không staged. Manifest gốc SHA-256 `165a98cc907fc16fa8cd727bb8a8fae4108f74ba93215a3bb988c9b4c64182a1` khớp checkpoint và chỉ thị; mọi source/proof trong manifest khớp. Không sửa ba hồ sơ G6 gốc.

Output riêng: `dataflow/runtime/target/g6-final-r1-20261231T142208031Z-454d9db3/`; attemptOwner `454d9db3` (đầy đủ trong baseline), resourceOwner vẫn `23cc4615-9b65-4c8d-847e-87216aa11d69`, RUN tài nguyên vẫn `g6-20261231T105003197Z-23cc4615`. Baseline output lưu pin source hiện tại và checkpoint/proof gốc trước R1. R1 chưa có runtime proof.

## CR-G6-R1-001 — Renewal synthetic, chờ phê duyệt cụ thể

Metadata đọc lúc14:22UTC: gateway credential và GATEWAY_GRANT trust anchor hết hạn14:23:01UTC; operator policy version3 hết hạn14:25:17UTC. Source/catalog anchor hết hạn15:25UTC; cần kiểm từng lease ký trước khi đọc/ghi. Prompt R1 cấm tự dùng lại phê duyệt một lần cho xoay khóa mới hoặc renewal vượt CR cũ.

Đề nghị một lần renewal tối đa đến `2026-12-31T23:00:00Z`, chỉ synthetic G6: giữ nguyên gateway clientId/credentialId/token/keypair/issuer/role; tăng version cấu hình thử R1, gia hạn gateway credential/trust anchor và đúng operatorId/ROOT/quyền hiện hữu. Không gia hạn client NiFi hoặc ingestion009/010. Cấu hình cũ giữ nguyên byte, profile R1 dùng bản riêng trong private có ACL.

Nếu source/catalog lease đã/sắp hết hạn: reissue signed lease cùng ROOT/connection/source/project/subject/body, version tăng đơn điệu, giữ key; catalog dùng CatalogProvisioningService dry-run/apply thật. Việc apply có thể tăng candidate/link/version/updated_at của đúng ROOT và thêm audit; cần duyệt ngoại lệ cho delta này vì bộ gốc mặc định chỉ đọc. Không sửa snapshot, quyết định, report, review, receipt, command, dữ liệu sửa tay hoặc lịch sử cũ; fingerprint trước/sau và kiểm delta chính xác. Không SQL sửa audit/history, không đổi giờ, giả chữ ký, bỏ guard hoặc đổi policy chung. Nếu không duyệt, giữ thao tác cần authority còn hạn BLOCKED; tiếp tục static/read-only.

Ba nhóm fixture REHEARSAL/LIVE/FAULT mới đã được prompt R1 cho phép trong đúng hai schema G6; không coi đề nghị renewal là quyền thay đổi người dùng/phiên/binding gốc. Không tạo tài nguyên Docker/DB/schema/volume/network mới.

## Bảng công việc đầu vào

| Nhóm | Proof cũ tái sử dụng | Thiếu / công việc R1 | Expected |
|---|---|---|---|
| CR004 |140 ca chọn lọc,005 issuer-fixture200 |001 native trên source cuối, cùng binding key mới |200 overview,409 duplicate binding, giữ reportv6 |
| Demo |Core03 trướcCR004 |REHEARSAL mới và LIVE chưaCONFIRM/handoff |Luồng5–7phút source cuối, LIVE còn nguyên |
| T001–T004 |Durable command/replay/refresh, hai session200/200 |Reservation interruption, first-write race, rollback, ACK/DELIVERY/fence/TTL24h |Một effect hoặc rollback hoàn chỉnh, recovery đúng quyền |
| T003/T005/T006 |UPDATE, submit/review/revision/history core |Manual/file/CAS/revoke/late review và toàn AC Gate B |Không ghi trái phép/trùng/ghi đè/lùi current |
| G1-T004 / T007 |Hồ sơ kế thừa cần đối chiếu |Xác minh dependency G7; deep T007 sau phần bắt buộc |Không dùng T007 làm dependency mới của G7 |

Trạng thái R1: IN_PROGRESS; G6/Gate B kế thừa PARTIAL, G7 chưa mở. Chưa thực hiện deployment/Git mutation/provider API hoặc thao tác tài nguyên cũ.

## Cập nhật R1 — input hai nhóm đã hoàn tất

CR-G6-R1-001 được người dùng duyệt cụ thể. Profile R1 có ACL, giữ credential/key/verifier/ID/quyền gốc; operator version4, source/catalog lease version3 đến23:00UTC. Canonical dry-run/apply chỉ đổi đúng ROOT candidate/link/version/updated_at và thêm1 audit, `lease-preservation.json` PASS. Cấu hình và hồ sơ G6 gốc nguyên byte; không gia hạn credential NiFi đang live.

Hai nhóm REHEARSAL/LIVE mới được đăng ký trước SQL và tạo bằng Golden factory/canonical catalog cùng native prerequisite factory trong hai schema G6. Mỗi nhóm có scope/student/org/term/case/assignment/ROOT riêng;0 snapshot CONFIRM,0 command,0 report/receipt/review output được seed. Builder principal riêng chỉ dùng nội bộ fixture, không chạy NiFi/009/010 hoặc gia hạn NiFi cũ. Toàn bộ hàng native có trước R1 giữ nguyên sau tạo input (`native-input-original-preservation.json`). LIVE chưa được PREVIEW qua native vì native app chưa khởi động; chưa chấm LIVE_FIXTURE_READY đầy đủ.

G1-T004: PASS_INHERITED_PAGE_SHELL_SCOPE; source App/routes khớp hash G1A ghi rõ và5file UI liên quan khớp bản đã publish472257e sau chuẩn hóa newline. Không chạy UI/G7 hoặc nâng Gate C. PRE01/G2-T006/G5-T004 kế thừa theo phạm vi proof đã đối chiếu.

Hai DB G6 đã resume đúng UUID/TLS/history trong giai đoạn SQL-only, không migrate/FRESH hoặc create resource. DF app R1 đang chạy, native app chưa chạy: latest fresh Available4.873.621.504 < required5.118.680.475 byte, thiếu245.058.971 byte (~234MiB). Guard full integration giữ nguyên; SQL-only admission không được coi là full app admission. Đã hỏi hỗ trợ tài nguyên tự nguyện, không quyền mới hoặc tự đóng app/AI. R1 chưa có CR004 native001 hoặc fresh-demo proof.

Lỗi runner đã sửa: template argfile dùng `-classpath`, adapter ban đầu chỉ khớp `-cp`; main class chưa chạy/SQL0 ở attempt lỗi, giữ log/argfile gốc. Factory/helper mới compile bằng JDK, chưa sửa application source R1. Source/build kế thừa đã pin1.740 build artifacts, không cộng140 test cũ thành test mới. Xem checkpoint R1 để tiếp tục đúng task, không chạy lại factory trên REHEARSAL/LIVE.


## Mốc kiểm chứng R1 — cập nhật thay thế trạng thái tiếp nhận

Các dòng NOT_RUN/RAM blocked ở phần lịch sử phía trên không còn mô tả kết quả mới nhất. Xem checkpoint R1 và kết luận cuối bên dưới; ba tài liệu G6 gốc được giữ nguyên.

| Bằng chứng trong output R1 | Kết quả và giới hạn |
|---|---|
| `cr004-native-overview.json` | Native 001/005 thật, overview/evidence/report; giữ báo cáo sửa tay. Duplicate binding bộ gốc có thể bị chặn sớm bởi stale vector, không dùng riêng ca này chứng minh unique race. |
| `demo-rehearsal-attempt01.json` | Luồng mới đầy đủ qua hai ứng dụng/hai MySQL: PREVIEW/CONFIRM → CREATE → UPDATE → submit → Mentor review → revision 2/history. 32 sự kiện HTTP; thời gian máy 16,971 giây, không gọi đây là thời gian thuyết trình 5–7 phút. |
| `fault-first-create-race-attempt01.json` | Hai session tranh chấp trước commit; một report/outer receipt, request chờ khóa trả UNVERIFIED, binding khác key bị chặn. |
| `fault-rollback-attempt02.json`, `fault-rollback-resume04.json` | Ba boundary SQL rollback; không có report/receipt/effect audit. Giữ các attempt lỗi runner, không cộng retry thành test mới. |
| `fault-transport-reserve-attempt01.json` | Mất ACK reservation: DF còn command, native chưa có effect; session mới tìm lại từ server. |
| `fault-transport-ack-attempt01.json` | Mất phản hồi sau native commit và lỗi DELIVERY là hai ca riêng. 004 bù observation, không ghi native lần hai. |
| `fault-revoke-write-attempt01.json`, `fault-revoke-receipt-resume02.json`, `fault-revoke-refresh-attempt01.json` | Thu hồi bằng native Admin API đúng tài khoản FAULT; chặn sau fetch trước writer/receipt và trong refresh. |
| `fault-manual-review02.json` | Sửa tay trên DRAFT đã liên kết, cùng revision được bảo toàn. So với DELIVERY thật: MODIFIED; với lệnh chưa DELIVERY: UNVERIFIED. |
| `fault-two-update-cas-attempt01.json` | Một UPDATE commit; UPDATE cạnh tranh giữ 202/UNVERIFIED, không tự gửi lại và không suy rollback từ transport. |
| `fault-ordered-file-protection-attempt01.json` | Hai PDF upload thật, ordered IDs giữ nguyên. Native cho PENDING trong DRAFT; submit vẫn FILE_NOT_CLEAN. Không giả CLEAN hoặc dùng mock scanner. |
| `fault-late-review-resume02.json` | Review revision 1 đến sau CURRENT revision 2; không lùi current hoặc gắn nhầm review. Native PATCH SUBMITTED/REVIEWED và Mentor mất phân công bị chặn. |
| `fault-browser-close-reopen-resume03.json` | Chromium thật đóng context sau reservation và đăng nhập lại context mới; session/CSRF thật, không localStorage. Pin đúng leaf G6 sau kiểm CA/SAN/thời gian; không trust-all hoặc thay OS store. |
| `sql-ttl24h-attempt01.json/.xml` | 10 ca SQL, Clock constructor riêng; trước/đúng/sau hạn receipt và cửa sổ reservation. 257 bảng giữ nguyên, không đổi giờ máy hoặc timestamp row. Authority port trong test SQL là fixture; revoke HTTP thật có proof riêng. |
| `final-restart-recovery-attempt01.json` | Restart hai ứng dụng/database; explicit retry cùng key, native lifecycle guards, replay trên FAULT sau REVIEWED và history REHEARSAL giữ nguyên. Bộ gốc chỉ GET trong lượt cuối. |
| `colon-route-current-runtime.json` | Spring đăng ký đúng POST `/internal/v1/raw-files:prepare`; HTTP 401/403 đúng ranh giới credential. Không mở quyền gateway 005–008 sang 009, không coi đây là ingestion 009 thành công hoặc Gate A. |

Native focused cuối: **69/69**, gồm 61 ca kế thừa chạy lại và 8 ca R1 mới. Backend 79 ca, gồm 48 hồi quy G5, được kế thừa đúng source pin; không mô tả là vừa chạy lại trong R1. SQL TTL 10 ca là tầng riêng.

LIVE đã PREVIEW lại đạt 5 công việc/10 minh chứng, vẫn 0 CONFIRM/snapshot, 0 command và 0 report. Có 99 hàng input LIVE được đối chiếu fingerprint, không đổi. Bộ gốc native không mất hoặc thay hàng; DF chỉ có bốn cột ROOT renewal đã duyệt thay đổi ở hàng có trước R1. Phần thêm mới nằm trong các ROOT/actor synthetic và observation được phép.

14 outer receipts R1 có join chính xác tới inner ledger, effect audit, DELIVERY và payload hash. Mỗi lệnh thành công có bốn probe cùng connection và transaction thực. Đây là quan sát trên các ca đã chạy, không phải chứng minh tổng quát mọi lịch tranh chấp.

## Tài nguyên và các lượt không đạt được giữ lại

Monitor 01 đã dừng an toàn nhưng thiếu chẩn đoán nguyên nhân. Monitor 02 xác định `docker exec` đọc cgroup quá hạn; các mẫu ghi được không có OOM/swap/restart hoặc JVM vượt budget. Monitor 03 tách Windows AvailablePhys/JVM guard 5 giây khỏi probe Docker có timeout hữu hạn, giữ toàn bộ ngưỡng. Không đổi Docker Desktop/WSL hoặc hệ thống AI để xử lý.

Người dùng tiếp tục chỉ thị cho chạy dù thiếu ngân sách preallocation. Chuỗi screening cuối có một mẫu thiếu khoảng 21,6 MiB; **không nâng chuỗi đó thành PASS**. Fresh lúc bật native có Available 5.188.845.568 byte, required 5.184.622.798 byte, thiếu 0. Áp dụng ngoại lệ có ghi nhận cho chuỗi preallocation; reserve vật lý 5%, cap DB 1 GiB/CPU 1, native 1.280 MiB, DF 896 MiB và helper 768 MiB vẫn giữ nguyên. Không dùng kết quả này để tuyên bố đạt NFR tải/hiệu năng toàn dự án.

Auto-review đã chặn runner có replay trên bộ gốc trước khi chạy. Phương án an toàn đã bỏ mọi POST của bộ gốc; bộ gốc chỉ GET, còn replay/submit/review chạy trên FAULT riêng. Không cần mở rộng quyền cho thao tác đã bỏ.

Lỗi PowerShell truyền UTF-8 qua stdin ở một đoạn append R1 đã được sửa từ bản UTF-8 trực tiếp. Bản đoạn lỗi và hash được lưu trong output để giữ lịch sử; không sửa các tài liệu G6 gốc.

## Điểm chốt còn lại tại mốc này

Rà AC phát hiện nhánh WRITER technical-failure trước commit còn cần SQL proof cho SYNC_FAILURE. Đang bổ sung đúng một ca trên FAULT_ROLLBACK, dùng test hook riêng trên classpath; không thay mã nghiệp vụ, không tạo container/schema/volume, không dùng LIVE. Kết luận cuối phải tham chiếu kết quả ca này và cleanup sau nó. T007 sâu vẫn hoãn theo C04; chưa triển khai G7.


## Kết luận cuối G6-FINAL-R1 — đủ điều kiện mở G7

**READY_FOR_G7_IMPLEMENTATION=YES. Gate B=PASS trong phạm vi G6. G6 tổng thể vẫn PARTIAL vì T007 sâu chưa hoàn tất. G7 chưa triển khai.** Phần này thay thế trạng thái tiếp nhận và các mốc pending phía trên.

Luồng API mới đã chạy từ PREVIEW/CONFIRM thật của G5 đến CREATE/UPDATE DRAFT, sinh viên submit native, Mentor được phân công review, revision mới và history. LIVE vẫn giữ nguyên đầu vào: 0 snapshot CONFIRM, 0 command, 0 report; có thể dùng cho buổi demo sau khi chuẩn bị runtime hợp lệ. Chưa có UI G7 hoặc deployment production.

| Task | Kết quả | Căn cứ chính |
|---|---|---|
| DF-G6-T001 | PASS | Reservation bền vững, thiếu ACK không writer, browser thật đóng/mở context và tìm lại command từ server. G5-T004/G2-T006/PRE01 kế thừa đúng nguồn. |
| DF-G6-T002 | PASS | CREATE tranh chấp trước commit, một hiệu ứng; outer/inner ledger, writer và audit cùng native transaction. |
| DF-G6-T003 | PASS | UPDATE hợp lệ, sửa tay cùng revision, tệp native có thứ tự, stale và hai UPDATE cạnh tranh đều được bảo vệ. |
| DF-G6-T004 | PASS | Lost ACK và DELIVERY failure riêng biệt; fenced read, SQL TTL 24 giờ, max 3 explicit attempts, restart/reopen và no duplicate. |
| DF-G6-T005 | PASS | Native submit/review/revision, late review, current/history tách đúng phiên bản, revoke không trả dữ liệu cache. |
| DF-G6-T006 | PASS | Gate B: đối chiếu 29 test roots theo biến thể G6, HTTP hai ứng dụng/hai MySQL, SQL/audit/transaction/browser và quyền hiện hành. |
| DF-G6-T007 | PARTIAL | Hoãn >20 revision thật, retention 14 ngày, mất nguồn dài và tải sâu theo C04. Giữ trách nhiệm P0 cho lần hoàn thiện sau. |

G1-T004 PASS trong phạm vi page shell, dựa vào hash source và bằng chứng G1 hợp lệ. Vì vậy dependency G7-T001 đã MET. Không thêm T007 làm dependency mới, không nâng Gate A/C/D/E hoặc kết luận toàn dự án PASS.

### Kết quả kiểm chứng và sửa đổi

- Native selected cuối **69/69**, không failure/error/SKIP; 61 ca kế thừa được chạy lại, 8 ca R1 mới. SQL TTL **10 ca thực** dùng Clock constructor riêng. Backend **79 ca kế thừa đúng source pin**, trong đó 48 hồi quy G5; không tính là vừa chạy lại.
- Có 362 sự kiện HTTP client phân biệt bằng thời điểm, hai upload thật không nằm trong bộ đếm đó; request trong browser và các HTTP nội bộ không cộng vào tổng này. Không cộng retry thành test mới.
- 14 outer receipts mới có join chính xác với 14 inner ledger, 14 effect audit và 14 DELIVERY; 14 lệnh có probe cùng connection/transaction. Tạo 11 report synthetic mới trong 14 nhóm R1; 24 snapshot mới và 25 command mới, gồm cả lệnh bị chặn/rollback hợp lệ. Quan sát 0 duplicate effect và 0 unauthorized write trong phạm vi đo.
- Ca bổ sung [WRITER technical failure](../../../runtime/target/g6-final-r1-20261231T142208031Z-454d9db3/writer-failure-final/writer-technical-failure-history.json) PASS: HTTP 202/UNVERIFIED; native 0 report/receipt/effect audit; DF ghi đúng một SYNC_FAILURE, stage WRITER, attempt 1. 004 sau đó mới chứng minh NOT_COMMITTED, không tự gọi writer.
- Mã ứng dụng R1 chỉ sửa `ReportHandoffFacade` để có test seam package-private, constructor production mặc định NONE; thêm `ReportHandoffFaultProbeTest` và `DataflowG6FeatureGateTest`. Không thay canonical writer, ledger algorithm, authorization policy, schema, migration, POM hoặc frontend.
- Lỗi đã xử lý thuộc helper: đọc socket TLS sau khi detach, selection phải dùng RESTORE, đọc JSON trước khi ghi xong, temp launcher và chẩn đoán sampler/Docker timeout. Các attempt đỏ giữ lại. Lượt unit có XML 69/69 nhưng tool exit không rõ được giữ và chạy xác nhận lại exit 0. Không sửa expected của ứng dụng để che lỗi.

### Giới hạn phải giữ khi review

Literal-colon được kiểm bằng mapping Spring thực và POST trả 401/403 đúng credential boundary; native DRAFT/DI/schema được kiểm qua luồng ghi thật. Không dùng 403 để tuyên bố handler ingestion đã xử lý thành công. Positive 009/010, NiFi và Gate A thuộc phần G3 đang đóng băng; gateway vẫn chỉ có 005–008. Không mở rộng grant để biến kiểm tra G6 thành triển khai G3.

Tệp thử là upload native hợp lệ cho DRAFT ở trạng thái PENDING; submit vẫn bị FILE_NOT_CLEAN. Không giả kết quả antivirus CLEAN. Hai UPDATE cạnh tranh cho một thành công và một 202/UNVERIFIED; không gọi request thua là NOT_COMMITTED chỉ từ transport. Các malformed DTO/pair được kiểm ở tầng unit/contract; runtime còn có old-read 409 khi revision đổi giữa các lần đọc.

### RAM, bảo toàn và điểm dừng

Người dùng đã chỉ thị tiếp tục dù thiếu preallocation. Lượt bổ sung có fresh shortfall 476.446.107 byte so với ngân sách đầy đủ, được chạy thử theo chỉ thị mới; **không ghi full guard PASS**. Reserve vật lý 5% và mọi cap vẫn giữ. AvailablePhys thấp nhất được ghi là **3.910.295.552 byte, khoảng 3,64 GiB**, trên reserve 842.464.666 byte. Không ghi nhận OOM, swap hoặc automatic restart ở hai DB G6. Chưa benchmark tải/hiệu năng toàn dự án hoặc toàn bộ helper process tree ở mọi phase.

Đối chiếu 1.410 pin nguồn cũ: chỉ một file G6 thay đổi trong phạm vi; 13 proof G6 gốc và 1.740 build artifacts kế thừa giữ hash. Không mất hoặc sửa hàng native có trước R1; chỉ bốn cột ROOT renewal đã duyệt đổi ở DF. Báo cáo gốc giữ revision 2/version 6/nội dung sửa tay và review revision 1. 99 hàng input LIVE không đổi. Metadata 91 container ngoài G6 không đổi; nội dung DB/volume G3/G4/G5/AI NOT_INSPECTED.

Hai ứng dụng, observer, relay, monitor và helper đã dừng sạch; hai MySQL G6 stopped, exit 0, OOM false, restartCount 0; giữ nguyên ID/UUID/schema/volume/fixture. Không container/database/volume/network mới. Không truy cập worktree AI, HTTP/TCP 8080, không khởi động NiFi, Git mutation, provider/business API ngoài, commit/push/merge/deploy/ZIP/HTML.

Auto-review chặn replay của bộ gốc trước thực thi; runner cuối đã loại toàn bộ original POST, chỉ GET original và thao tác trên FAULT riêng. Không còn thao tác đó chờ phê duyệt.

Nguồn chốt: [ma trận AC](../../../runtime/target/g6-final-r1-20261231T142208031Z-454d9db3/acceptance-matrix-final.json), [audit/preservation](../../../runtime/target/g6-final-r1-20261231T142208031Z-454d9db3/final-business-audit-and-preservation-v2.json), [checkpoint R1](../../../runtime/target/g6-final-r1-20261231T142208031Z-454d9db3/checkpoint-final.json), [Verification](G6_FINAL_R1_VERIFICATION.md), [runbook và bàn giao G7](G6_FINAL_R1_DEMO_AND_G7_HANDOFF.md). **STOPPED_AT=G6.**
