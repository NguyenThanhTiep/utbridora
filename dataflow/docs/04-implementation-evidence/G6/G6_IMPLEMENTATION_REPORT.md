# G6 — Tích hợp báo cáo tuần hai chiều

**Đọc kết luận mới nhất ở cuối: “Checkpoint bàn giao G6”. Các mốc phía trên kết luận đó được giữ làm lịch sử, không phải trạng thái hiện tại.**

Run: `dataflow/runtime/target/g6-20261231T105003197Z-23cc4615/`; owner `23cc4615-9b65-4c8d-847e-87216aa11d69`; HEAD đầu phiên `ae58d532959a95e89ec35d314553cec0256944ed`. Một Codex, C01–C06 ngày 31/12/2026 đã duyệt. G3 đóng băng; G4/G5 giữ PASS cùng ngoại lệ lịch sử, không áp dụng ngoại lệ cho G6.

PRE01: 556 native operation, 82 source mapping được pin. D/P/W hiện tại đều 0 native HTTP theo định nghĩa DataFlow; private HTTP 005–008 ngoài N. Xem [inventory](../G2C-PRE01/G2C_PRE01_UTBRIDORA_API_INVENTORY_REPORT.md), [verification](../G2C-PRE01/VERIFICATION.md). P09 chỉ append PRE01; prefix nguyên byte được kiểm lại.

| Task | Dependency | Mã có sẵn / phần thiếu | Kiểm chứng hiện tại |
|---|---|---|---|
| T001 | G5-T004 + G2-T006 + PRE01 | Snapshot/schema có sẵn; thêm ReportSyncService/Authority/008 reservation/CAS | Backend compile02 PASS; chưa SQL, IN_PROGRESS |
| T002 | T001 | Canonical commands/service/ledger; thêm ReportHandoffFacade | Source mới, native chưa compile; NOT_VERIFIED |
| T003 | T002 | Native CAS/file policy; thêm delivered-baseline guard | Source mới; NOT_VERIFIED |
| T004 | T003 | ScopedLedgerReadAdapter có sẵn; còn nối recovery/refresh | NOT_STARTED |
| T005 | T004 | Native submit/review/revision có sẵn; còn refresh/observations | NOT_STARTED |
| T006 | T005 | Cần HTTP/session/CSRF/service auth thật + hai DB G6 mới | NOT_RUN |
| T007 | T006 | Không purge report_sync; cần history/revoke/reorder/TTL | NOT_RUN |

## Mốc hiện tại

- Baseline 1.375 pin; giữ file bàn giao untracked kế thừa.
- RAM ban đầu TotalPhys 16.849.293.312, Available 6.667.096.064, reserve G6 842.464.666 byte. Chưa phải admission full dual runtime.
- Compile01 offline thiếu parent trong Maven mặc định; không network. Copy cache artifact công khai G5 sang run G6, không ghi cache cũ; settings offline mới không credential. Compile02 backend 78 source PASS.
- G5 preview có guard khi tồn tại command; adapter mới chỉ cung cấp 005 view report/history, không sửa projection/confirm G5. Default overview sau command cần đánh giá tiếp; chưa tuyên bố đủ UI G7.
- Chưa Docker/DB/native HTTP/NiFi/external API. Không sửa canonical writer/ledger algorithm hoặc source/test/flow/migration G3/G4/G5 đã chốt.

G6_STATUS=IN_PROGRESS; Gate B NOT_RUN. Không G7–G10.

## CR-G6-001 — Patch bị bộ phê duyệt tự động chặn

Review từ chối patch khi đang thực hiện; kiểm tra sau đó phát hiện ba phần đầu đã được ghi trước điểm chặn. Đã gỡ riêng thay đổi shared ScopedLedgerReadAdapter do phiên này tạo và khôi phục đúng SHA-256 baseline; boundary/HTTP port bị chặn chưa tồn tại. Hai phần còn lại chỉ cập nhật canonical payload của các lớp G6 mới, không thay nguồn cũ. Lý do review: sửa shared adapter và thêm native authority/signing boundary bị coi vượt quyền ledger/security. Không dùng cách ghi khác để vượt chặn; phần writer/008 native chưa bật. Hai thay đổi cụ thể cần xác nhận:

1. Thêm overload constructor `ScopedLedgerReadAdapter(JdbcTemplate, JpaTransactionManager, CurrentAuthority, CanonicalTarget, Clock)` để dùng đúng native transaction manager và cùng datasource. Giữ constructor JDBC cũ; không đổi thuật toán read/fence, SQL, unique key, isolation, lock timeout, thứ tự quyền hoặc TTL. Kiểm hồi quy cả hai constructor và Gate B thực tế; nếu chưa đủ proof thì UNVERIFIED, không retry ghi.
2. Thêm `DataflowG6Boundary` trong package native `auth/dataflow` cho REPORT_OBSERVATION/008. Tái sử dụng DataflowScopeAdapter/current session; operation/capability/actor/root/case/week/client/credential/requestId/version/time được ràng buộc và ký bằng key synthetic G6 mới. COMMAND_REQUESTED cần SUBMISSION_WRITE; observation chỉ cần quyền đọc phù hợp. Kiểm quyền trước/sau I/O và trước native effect, không HTTP trong transaction, không sửa security policy chung hay chuyển cookie.

Lý do kỹ thuật: G5 boundary hiện chỉ chấp nhận CONFIRMATION/CONFIRMED_SNAPSHOT; dùng proof của operation khác cho 008 sẽ sai binding nên không thực hiện. Recovery adapter hiện chỉ nhận DataSourceTransactionManager, trong khi native runtime thật dùng JpaTransactionManager; không tự tạo transaction manager khác để giả cùng transaction. Giữ fail-closed và tiếp tục kiểm thử backend/native facade độc lập trong lúc chờ.

### CR-G6-001 đã được chủ dự án duyệt cụ thể

Đã nhận trả lời duyệt đúng overload và boundary; yêu cầu giữ thuật toán/quyền/SQL/TTL, hồi quy adapter cũ/mới, rollback, chữ ký/quyền/revoke và bảo toàn. Hai thay đổi đã được môi trường cho áp dụng sau phê duyệt. Backend unit01: 14/14 PASS, không thay SQL/Gate B proof.

### Đối chiếu phạm vi G6 gốc sau lần auto-review thứ hai

Auto-review tiếp tục từ chối việc thêm mapper/coordinator vì cho rằng vượt hai thay đổi CR. Đã kiểm lại prompt G6 gốc được người dùng gửi để thực thi (attachment `1b2bd6d7-103b-4197-af1f-cb1e60add52a`): dòng 2/8 giao thực hiện G6 T001–T007; dòng 41 cho thêm code riêng tại `auth/dataflow`, adapter và DF backend; dòng 51–70 yêu cầu reservation → canonical writer → UPDATE → recovery → observations. Trả lời CR còn nhắc tiếp tục G6 theo C01–C06. Vì vậy hai lớp sau là công việc G6 ban đầu, không phải ngoại lệ thêm vào CR hoặc thay security chung:

| Thành phần mới | Quyền trong prompt gốc | Giới hạn giữ nguyên |
|---|---|---|
| DataflowG6GatewayService | T001–T005; orchestrate 003/008/006, canonical facade, recovery và refresh | Chỉ package auth/dataflow; HTTP ngoài TX; dùng current authority/writer/ledger hiện có; không thêm API/table |
| ReportObservationMapper | T005/T007; ánh xạ DELIVERY/CURRENT/SUBMITTED/REVIEW đúng revision và key ổn định | Chỉ DTO translation; không writer submit/review mới, không đổi security policy |

Lần từ chối thứ hai chưa tạo hai file trên và chưa thêm payloadHash vào command response. Không chuyển sang shell để ghi phần bị chặn. Cung cấp bảng đối chiếu này trước khi yêu cầu môi trường xem lại đúng phạm vi đã được duyệt.

Sau khi đối chiếu lại chỉ thị G6 gốc và P04, môi trường đã cho áp dụng mapper/coordinator trong phạm vi T001–T005. Không cần thêm ngoại lệ bảo mật; CR-G6-001 giữ đúng hai thay đổi bổ sung đã được chủ dự án duyệt. Các lớp mới mặc định tắt bằng feature flag, chưa có proof runtime.

## Runtime theo tầng và CR-G6-002

- Full-stack admission đầu tiên: Available 6.294.216.704 < required 6.479.609.242 byte; không tạo container trong lượt đó. Chuyển đúng workload một DB/một JVM với required khoảng 4.063.690.138 byte, giữ reserve5%/DB1GiB/CPU1/JVM1280MiB/helper512MiB/overhead256MiB.
- Docker hết default address pools; đã đọc IPAM 53 network và host routes, chọn riêng `10.213.61.0/28` không trùng, internal network G6 ID `206aca9137e9cb66af7fe66768548e3e4fc3e83c1e3e4883c4f68cd23025a036`. Không prune hoặc sửa mạng cũ.
- Đã tạo đúng một MySQL DF G6: `008bda220b4baa41015a4f772eda2bee5b415fc3495d4917f8eb13b7fad3d5f9`, UUID `e5500108-050e-11f2-84a2-ee2d50f8d480`, volume `utb-df-g6-23cc4615-dataflow-db`, publish loopback13362, schema `utb_dataflow_demo`, BIN. Chưa native DB.
- MySQL client bỏ qua config bind Windows world-writable; đã dừng mềm rồi resume cùng ID, copy config G6 vào container tmpfs mode0600. Root SQL read xác minh CA/hostname/TLS cipher, UUID/schema/account/collation và 0 bảng. Không migration/fixture nghiệp vụ nào được tạo.
- JVM migration trên host bị connection-refused tại13362; chưa qua connection guard, chưa ghi FRESH intent hoặc chạy migration. Không coi internal MySQL CLI proof là JDBC/HTTP PASS.
- Auto-review từ chối helper relay G6 vì coi đó là sidecar/helper chưa duyệt. Không chạy relay hoặc dùng cách ghi khác. Chỉ thị gốc cấm container phụ và có nhắc relay/helper; để tránh suy rộng, cần duyệt cụ thể **CR-G6-002** bên dưới.

**Đề nghị CR-G6-002:** một host TCP relay riêng cho mỗi DB G6 khi cần, chỉ bind `127.0.0.1:13364` (DF) và `127.0.0.1:13363` (native), qua `docker exec` đúng full ID/owner G6 tới `127.0.0.1:3306` bên trong chính container. Không thêm container/image/network ngoài quota; không nối DB cũ. Chỉ chuyển byte, không kết thúc TLS hoặc log payload; JDBC vẫn VERIFY_IDENTITY, CA/hostname/cipher/UUID/schema/account và quyền phải được kiểm lại. Helper nằm trong budget512MiB; PID/creation/connection lifecycle có evidence, trap chỉ dừng child do chính nó tạo, không kill theo tên. Chỉ bật sau phép duyệt môi trường; Gate B vẫn cần hai app/hai DB thật, không thay bằng CLI/mock. Nếu không được duyệt thì giữ runtime BLOCKED, tiếp tục phần độc lập.

## Mốc runtime G6 sau CR-G6-002 (31/12/2026)

CR-G6-002 đã được người dùng duyệt cụ thể. Relay host chỉ loopback13363/13364, truyền TLS nguyên byte qua đúng container G6; không thêm container. DF G6: 3 migration; native G6: 74 migration (version cuối V75), validate PASS, migrate lần hai 0, failed0. Hai UUID độc lập; schema DF BIN và native AI_ci. Native ID `4214c7f24aeb0508ce77541f0440443b03d6054d47a3c63f33dd18c04d7adb5e`, UUID `23262377-0514-11f2-b96d-527b25e3a4df`, volume `utb-df-g6-23cc4615-native-db`, publish loopback13361. DF vẫn đúng ID/UUID/volume đã ghi, publish13362.

Sửa trong mã G6: thống nhất canonical command payload với native ledger bằng vector SHA-256 độc lập; ACK observation phải đúng key/command; recovery DELIVERY cập nhật được CURRENT trong cùng lượt refresh; replay tranh chấp trả200; current/history tách revision, 20 bản/trang; thời điểm sync lấy từ receipt DB. Không sửa thuật toán ledger hoặc nguồn G3/G4/G5.

Unit cuối: native57/57, backend15/15, không lỗi/SKIP. Các retry compile/Mockito harness giữ riêng trong log và XML archive, không cộng thành ca mới. Probe HTTPS đầu kỳ vọng403 sai với hợp đồng service-auth401; đã giữ lỗi công cụ, đối chiếu source/contract và chạy lại401, không thay guard. G5 Golden factory trên DB G6 tạo6 work/12 links/16 processing results/34 source records; chưa tạo snapshot hay report_sync. DataFlow Spring thật HTTPS19362 khởi động; CA/hostname và thiếu/sai token401 đã kiểm. Đã dừng app/DF DB để kiểm tiếp native tuần tự. Đây chưa phải Gate B hoặc G6 PASS.

## Native HTTP route registration — phát hiện ở core-http01

Native SecurityConfig không chứa DataFlow matcher và kết thúc denyAll. POST002 bị403 trước controller, không snapshot/report được tạo. Phạm vi G6 gốc giao AUTH-D/API001–004 thật và cho thêm auth/dataflow; đề xuất cấu hình chain mới đúng bốn route, dùng session/CSRF/AccountGuardFilter/native authority hiện có, giữ denyAll mọi method khác. Không sửa SecurityConfig hoặc nới policy chung. SHA shared security khớp baseline; xem native-g6-route-extension-review.json. Đây là wiring thuộc G6 gốc, không bổ sung quyền vào CR-G6-001.

## CR-G6-003 và mốc HTTP thực

Chủ dự án đã duyệt CR-G6-003. Xoay credential của đúng operator synthetic G6, giữ ID/ROOT/quyền/enabled, cấu hình version 2→3; gọi CatalogProvisioningService dry-run/apply catalog lease version 2. Lưu private credential có ACL và toàn bộ bản cũ. Fingerprint ghi nhận đúng ROOT candidate/link/version/updated_at và một audit mới; không sửa audit bằng SQL. Proof: `catalog-lease-preservation.json` trong run G6.

`core-http03.json`: PASS_CORE_SUBSET, 27 HTTP events thật, hai ứng dụng HTTPS và hai MySQL G6. G5 PREVIEW/CONFIRM thật → CREATE → replay → UPDATE với projection mới → native submit → Mentor review → refresh → revision 2/history. Một report, hai revision; không xóa dòng baseline. Đây chưa phải full Gate B.

`core-protection-http01.json`: thiếu session/CSRF, sai sinh viên và cùng key khác binding đều bị chặn; chỉnh sửa tay revision 2 được giữ, handoff vào nháp chưa liên kết trả DF_UNLINKED_DRAFT, refresh đọc đúng sửa tay. Replay đồng thời trả 404/404: INCONCLUSIVE, phải tìm nguyên nhân, chưa chấm PASS. Default overview sau command trả 503.

## CR-G6-004 — đề nghị seam đọc command, CHƯA ÁP DỤNG

Bằng chứng: `ConfirmationService.preview` hiện có placeholder fail-closed `G6_COMMAND_READ_NOT_ENABLED` khi report_sync đã có COMMAND. Report/history view riêng đã chạy, nhưng overview mặc định không dùng được sau handoff. Cấm sửa source G5 đã chốt nên chưa thay guard này.

Đề nghị ngoại lệ đúng hai file G5: `confirmation/ConfirmationService.java` và `ConfirmationConfiguration.java`. Thêm read-only command-reader interface/constructor overload (reader mặc định vẫn giữ hành vi fail-closed cũ); wiring qua optional provider của G6. Reader G6 trả command hiện hành trong đúng ROOT/week/current authority, chạy cùng transaction đọc/ROOT lock; kiểm quyền trước/sau. Chỉ thay placeholder bằng kết quả reader đã được nối; không che COUNT, không sửa decision/CONFIRM/CAS/projection/snapshot/schema/security/TTL, không ghi DB hoặc gọi HTTP trong reader. Test G5 cũ giữ nguyên, bổ sung old-constructor fail-closed, reader/ROOT/current-authority/revoke và runtime overview sau command. Chưa áp dụng hoặc nâng trạng thái G5/G6.

### CR-G6-004 đã duyệt, cập nhật 13:54 UTC

Chủ dự án duyệt đúng phạm vi trên. Đã thêm CommandReader/constructor overload và optional wiring ở đúng hai file G5; ReportSyncService/Configuration mới cung cấp reader G6. Count command không bị che; thiếu reader vẫn fail-closed; reader buộc transaction read-only, đúng ROOT và quyền trước/sau. Backend79/79 PASS gồm 48 ca G5 regression không sửa và 31 ca G6; native61/61 PASS gồm 22 ca ledger/adapter cũ. Không suy từ unit thành SQL/HTTP PASS.

Replay đồng thời ban đầu 404/404 do hai G6 WORK_PREVIEW ghi đè observedAt của proof slot G4 dùng chung. G6 thêm bounded read coordinator bao quanh các lượt G6 dùng boundary cũ, không sửa G4. Runtime hai session 200/200; fingerprint sau chỉ thêm session/attribute/audit đăng nhập, không đổi domain hoặc report_sync. Giới hạn: coordinator chỉ trong một JVM và các caller G6; caller G4/G5 ngoài coordinator vẫn có thể fail-closed khi tranh slot. Không tuyên bố đã loại bỏ mọi race phân tán.

Đã dừng sạch hai app, hai relay và hai DB trước mốc này; DB exit0, không OOM, giữ volume/schema. Monitor cũ ghi resourcePressure=true trong cửa sổ shutdown; các mẫu RAM đều trên reserve, JVM không vượt budget, cgroup không swap/OOM. Giữ summary gốc, chưa coi cờ đó là bằng chứng thiếu RAM hoặc xóa cờ để đạt PASS. Đang resume cùng ID dưới guard mới để kiểm CR004, không tạo replacement.

## Checkpoint bàn giao G6 — 31/12/2026

**G6_STATUS=PARTIAL; GATE_B=PARTIAL_NOT_ACCEPTED; G7_T001_DEPENDENCY=NOT_MET.** Đã có luồng nghiệp vụ chạy thật, chưa đủ mandatory proof để nghiệm thu toàn G6. Không triển khai G7 hoặc quay về G3. P09 vẫn giữ registry/lịch lịch sử, chỉ append PRE01 theo quyền; trạng thái thực ở bảng dưới.

### Chức năng và bằng chứng thực tế

| Task | Chức năng đã chạy | Trạng thái nghiệm thu / còn thiếu |
|---|---|---|
| DF-G6-T001 | G5 PREVIEW/CONFIRM thật; 008 reserve bền trước writer; 001 report view tìm command từ session mới; 3 command hiện có | PARTIAL: còn tình huống đóng tab sau reserve trước dispatch và chứng cứ đầy đủ các AC |
| DF-G6-T002 | CREATE DRAFT201, native đọc lại đúng projection; outer/inner ledger và native audit tồn tại, replay200 không thêm report | PARTIAL: chưa fault-inject giữa writer/ledger/audit và concurrency của lần CREATE đầu |
| DF-G6-T003 | Snapshot mới → UPDATE200 với nội dung khác; nháp revision2 chưa liên kết bị409, sửa tay vẫn nguyên | PARTIAL: ca manual/unlinked kết hợp; cần cô lập same-revision manual edit, thêm file, CAS hai phiên và các trạng thái chặn |
| DF-G6-T004 | Session mới refresh receipt COMMITTED; replay hai session200/200 không đổi native/DF domain | PARTIAL: mất ACK sau commit mới, DELIVERY lỗi, SQL TTL24h và revoke giữa fetch/writer chưa đủ proof |
| DF-G6-T005 | Submit native → Mentor review → refresh → revision2; history giữ review của revision1, current không nhận nhầm review cũ | PARTIAL: delayed/out-of-order arrival và revoke giữa các lần đọc cần thêm ca runtime |
| DF-G6-T006 | Hai app HTTPS, session/CSRF/service auth thật, hai DB G6; core và một phần negative/concurrency đã chạy | PARTIAL_NOT_ACCEPTED: các mandatory proof nêu dưới chưa đủ; không Gate B PASS |
| DF-G6-T007 | Hai trang cursor limit1; reject limit21 và cursor ROOT khác; refresh lặp không thêm bản ghi | PARTIAL: retention14ngày, >20 revision, mất nguồn và các biến thể sâu chưa chạy |

PRE01: PASS_STATIC_WITH_LIMITED_PERMISSION_COVERAGE; 556 operation native, 82 source mapping, không unresolved route. Số D/P/W trong inventory là snapshot tại lúc PRE01; không suy thành lưu lượng runtime hoặc tính Java calls thành HTTP.

### Mã và quyền thay đổi

Thêm các lớp G6 native cho contracts, facade/recovery, authority boundary, HTTP port, coordinator/controller, observation mapper, config/session chain và 001 read adapter; thêm package DF `reports` cùng test. Các file sửa kế thừa đúng bốn file: P09 (append PRE01), ScopedLedgerReadAdapter (CR001), ConfirmationService và ConfirmationConfiguration (CR004). Không sửa canonical writer/ledger algorithm/shared SecurityConfig/schema/POM/frontend/flow hoặc source/test G3/G4 khác. Danh sách/hash chính xác nằm trong manifest cuối.

CR001–004 đều đã được người dùng duyệt, áp dụng đúng phạm vi. CR004 chỉ mở seam read-only; old constructor vẫn fail-closed khi có command mà thiếu reader. Reader bắt buộc đúng ROOT, transaction đọc và current authority trước/sau. Phần execute/CONFIRM và deterministic projection giữ nguyên.

### Kết quả cuối theo tầng

- Native61/61 unit/contract PASS (`native-unit07-cr004.log`), gồm 22 ca ledger/adapter cũ. Backend79/79 PASS (`backend-unit05-cr004.log`), gồm 48 ca G5 cũ và 31 ca G6. Tổng **140 ca duy nhất trong hai lượt cuối**, không cộng retry; không phải full application suite.
- Migration DF3/native74, validate PASS, migrate lần hai0, failed0. Không FRESH lại DB retained.
- `core-http03.json`:27 event HTTP, một report, hai snapshot, hai revision; đây là core trên source trước seam CR004. Các thay đổi writer sau mốc này không có; native read adapter mới chưa được chạy lại full dual trên source cuối.
- `core-protection-http01.json`:9 trường hợp, 7 PASS, một INCONCLUSIVE và một BLOCKED ở thời điểm cũ; giữ lịch sử. Replay được sửa và chứng minh lại tại `core-replay-runtime02.json`:6/6 nhóm PASS, hai session200/200, phân trang và bảo toàn sửa tay.
- `cr004-overview-df.json`:005 overview/evidence/report200, cùng3 command, HTTPS và SQL thật. **Issuer fixture**, không thay native session/current-authority proof. Fingerprint trước/sau CR004 dùng để kiểm reader không ghi DB.
- `business-proof02.json`:1 report,2 revision,1 review;2 outer receipts DONE; command bị native từ chối không có outer receipt;3 command DF (2 DELIVERED/1 REQUESTED), duplicate sync key0. Đây là số quan sát tại fixture, không phải bảo đảm mọi race đã được kiểm.

### RAM, điểm dừng và phần hoãn theo C04

Sau khi build xong, một lượt full dual screening thiếu399.576.474 byte; giữ nguyên proof BLOCKED. Lượt khác bốn mẫu đã đạt và resume đúng native DB. Tuy nhiên fresh screening ngay trước native app hai lần không đạt; lần cuối Available5.107.986.432 < required5.166.214.555 byte, thiếu58.228.123 byte (~55,5MiB). **Native app source cuối không khởi động**, `cr004-native-overview.mjs` đã chuẩn bị nhưng NOT_RUN. Không hạ guard hoặc chờ lặp để ép chạy.

Reserve G6 vẫn842.464.666 byte trên TotalPhys16.849.293.312; DF whole-JVM896MiB đã profile theo phê duyệt, native1280MiB, mỗi DB1GiB, helper768MiB, overhead256MiB. Summary/JSONL giữ số mẫu và minima thực, kể cả cờ monitor shutdown lịch sử; không biến thiếu admission headroom thành OOM đã xảy ra.

| Proof còn thiếu | Nguy cơ / điều kiện tiếp tục |
|---|---|
| Native001 overview/evidence trên source CR004 và cùng-binding/new-key rejection (`cr004-native-overview.mjs`) | RAM admission chưa đủ; resume cùng2ID, đủ guard rồi chạy runner một lần; không tái seed/reset |
| First-write concurrency, mất ACK ngay sau commit, lỗi DELIVERY và rollback giữa writer/ledger/audit | Mandatory Gate B; cần fixture G6 mới tách demo, fault injection có kiểm soát, fingerprint và SQL locks/effects; không suy từ replay đã commit |
| SQL boundary TTL24h, revoke giữa fetch/writer/receipt, stale/CAS/files/same-revision manual | Mandatory bảo mật/toàn vẹn; thiếu proof thì giữ fail-closed/UNVERIFIED, không bật retry thiếu fencing |
| History >20 revision, delayed/out-of-order, nguồn tạm mất, retention14ngày | C04 hoãn phần sâu/tải; T007 vẫn PARTIAL; Clock cô lập, không đổi giờ máy/xóa dữ liệu |
| Đóng/mở trình duyệt thật | Client session mới mới chỉ mô phỏng reopen; browser NOT_RUN |

Các ca chưa chạy vẫn là trách nhiệm P0, không bị loại khỏi scope. Chưa đủ căn cứ chốt G6 PASS hoặc nhận Gate B; Gate A/C/E không nâng trạng thái. G3 vẫn frozen4/5/1, G4/G5 giữ PASS cùng ngoại lệ lịch sử, không áp dụng ngoại lệ cho G6.

Đã dừng workload G6 có kiểm soát và giữ DB/volume/schema/fixture để review; kết quả lifecycle/metadata/hash cuối ở checkpoint và safety proof. Không truy vấn DB cũ. Không Git mutation, AI8080 API, NiFi, external provider, ZIP/HTML hoặc deployment. Thời điểm đầu/cuối và wall-clock interval trong checkpoint; interval gồm thời gian chờ quyền/tài nguyên, không phải timesheet actual effort.

### Safety closeout

Đối chiếu1.375 pin:1.371 giữ nguyên, đúng4 file kế thừa đổi có phê duyệt, không missing; P09 giữ nguyên prefix, execute/CONFIRM và evaluate G5 cùng nội dung sau chuẩn hóa newline. Git HEAD/branch không đổi. Có40 entry Git gồm1 file bàn giao untracked kế thừa; nhiệm vụ tạo/sửa39 file, không stage/commit/push.

Metadata91 container kế thừa không đổi, không mất ID; chỉ thêm2G6 đúng quota và đã stopped/exit0/OOMfalse/restart0. So mount theo destination cùng mọi field/source hash, vì thứ tự mảng Docker không ổn định; giữ comparator v1/order-sensitive và proof hiệu chỉnh, không bỏ kiểm mount. Listener thụ động8080/13363/13364/19361/19362 cuối không có listener. Không HTTP8080 hoặc đọc Env/log/DB cũ. Monitor vòng cuối resourcePressure=false; cờ vòng shutdown trước vẫn được giữ.

Quét secret có giá trị synthetic đã biết và private-key marker trong source/docs/public proof không phát hiện;0 link nội bộ hỏng; diff check PASS. Kết quả chi tiết: [checkpoint](../../../runtime/target/g6-20261231T105003197Z-23cc4615/checkpoint-final.json), [safety](../../../runtime/target/g6-20261231T105003197Z-23cc4615/final-safety-review.json), [manifest](../../../runtime/target/g6-20261231T105003197Z-23cc4615/final-evidence-manifest.json). Các kiểm tra này không thay thế mandatory Gate B còn thiếu.
