# G5 — Evidence decisions và confirmed report snapshot

Ngày 30/12/2026 (+07). **Đang triển khai; chưa nghiệm thu task hoặc G5.**

G4 đã được đóng offline trong [G4_FINAL_CLOSEOUT.md](../G4/G4_FINAL_CLOSEOUT.md), với ngoại lệ một lần cho đúng 83 dòng session synthetic của dual03. Bảo toàn dual03 vẫn FAIL, RESTORED=NO; không có quyền mất thêm dữ liệu. Baseline G4 được khóa trước khi sửa G5.

## Phạm vi và nguồn chuẩn

Branch `feature/utb-dataflow`, HEAD `472257eff07edcb3ea4bb2091a5106396665ad78`. Giữ ARCH-B2/AUTH-D. [P09](../../03-implementation-plan/09_IMPLEMENTATION_BACKLOG_AND_DEPENDENCIES.md) xác định task và dependency; [S07](../../02-specification/07_REST_API_CONTRACTS.md), [S08](../../02-specification/08_DATABASE_ERD_AND_DATA_DICTIONARY.md), [S10](../../02-specification/10_DATA_QUALITY_AND_RECONCILIATION.md), [S11](../../02-specification/11_REPORT_SNAPSHOT_AND_SYNCHRONIZATION.md) xác định hợp đồng. Không sửa đặc tả, kế hoạch hoặc AC.

| Task | FR / NFR | API / DB | Test root G5 | Bằng chứng cần có | Hiện trạng |
|---|---|---|---|---|---|
| DF-G5-T001 | FR009/010/011/013; NFR003/010 | 001/002/005/007; DB004–008/010 | TC052–057/059 | PREVIEW SQL vector không đổi, scope và proposal guards | SOURCE_IMPLEMENTED; SQL_NOT_RUN |
| DF-G5-T002 | FR014/015; NFR003 | 002/007; DB001/002/006–008/010 | TC059/060/015 | Atomic confirm, CAS, immutable snapshot, replay/revoke, rollback | SOURCE_IMPLEMENTED; SQL_NOT_RUN |
| DF-G5-T003 | FR011/014/024; NFR003 | 001/002/005/007; biên 003/008 thuộc G6 | TC056/057/059/060/008–013/017 | Exact renderer, fresh Golden S1 năm work/mười evidence; privacy | UNIT_PARTIAL; SQL_NOT_RUN |
| DF-G5-T004 | FR012/014/016; NFR003/004 | 001/002/005/006/007; DB001–008/010/011 | TC049/058–061/019/034 | Hai kind, durable EMPTY, restore/unmatched/binding | SOURCE_IMPLEMENTED; SQL_NOT_RUN |
| DF-G5-T005 | FR014/015; NFR003/004 | 002/007; DB001/002/006–008/010 | TC059/060/015/077 | Hai transaction thực, barriers, races, fault injection, preservation | SQL_TESTS_IN_PREPARATION |

Mọi ID rút gọn FR/NFR/API/DB/TC trong bảng có prefix `DF-` theo P09. Mapping không thay owner UI/handoff hoặc tự coi root liên giai đoạn đã hoàn tất.

## Checkpoint source và offline

Run riêng: `dataflow/runtime/target/g5-20261230T033326130Z-1c5c835d/`. Manifest `authorization.json` gắn phase G5, run ID, cổng 13338/13339 và opt-in reserve 5%. Ngoài run này mặc định 20%. Các nguồn G4/DB cũ chỉ dùng artifact công khai được phép; không mở credential hoặc DB cũ.

Đã thêm module `confirmation`, evaluator dùng chung PREVIEW/CONFIRM, renderer projection-v1, API 005/006/007 và native gateway 001/002. Feature tắt mặc định. Shared wiring giới hạn ở scope binding, grant dispatch và per-request signed proof. Registry/current authority và ROOT vẫn được kiểm cả replay. Cookie browser không chuyển sang DF. G6 writer, command, UI và NiFi chưa triển khai/chạy.

Lượt `g5-core02` đỏ do tên kiểu `Scope` trùng interface; sửa tên đầy đủ. Lượt `g5-core03`: 502 XML, một assertion đỏ ở fixture filter cũ không có body cho confirmation mới. Bổ sung case/week hợp lệ trong request test, giữ assertion. `g5-core04`: 502/502 PASS. `g5-core05`: 534/534 PASS gồm factory mới; không cộng các lượt retry thành test mới. Lượt `g5-core06` đỏ ở compile test do `Map.of` quá mười cặp; đã sửa diagnostic Golden để lấy counts bằng SQL, đang chạy lại. Những số này là checkpoint, kết quả source cuối sẽ ghi nối tiếp.

## Runtime và bảo toàn

Chưa tạo hoặc chạy MySQL G5 tại checkpoint này. Runner mới chỉ được nhận tối đa một DF và một native mới, internal network, volume mới, cap mỗi DB 1 GiB/CPU1. Cổng 13338/13339 chỉ relay loopback. FRESH đúng một lần trên schema rỗng; sau đó validate/no-op. Không retarget factory G4 hoặc truy cập instance cũ. Native dùng AI collation, DF BIN.

Trước mọi cấp phát/start/JVM: GlobalMemoryStatusEx, QPC ba mẫu cách ≥10 giây, fourth và fresh sample; ngân sách whole-JVM, remaining DB caps và helper ≥512 MiB hoặc observed+256 MiB. Chờ thêm tổng tối đa 15 phút. Scheduler test phải tắt trước lifecycle, gồm Spring Session JDBC cleanup cron; sentinel/session preservation và observer fingerprint phải được kiểm thực tế. Chưa có kết quả runtime/sentinel tại checkpoint này.

## Điểm dừng

Tiếp tục đúng G5 T001–T005, tự sửa lỗi trong phạm vi. Chưa chuyển G6, không nâng G3 hoặc Gate A–E. Chỉ ghi PASS khi đủ AC và SQL/concurrency/preservation thực.


## Checkpoint cuối — 2026-12-30 11:45:55 (+07)

**G4 PASS với ngoại lệ lịch sử đã duyệt; G5 PARTIAL. T001–T005 đều PARTIAL. Dừng tại G5; không sẵn sàng G6.** Kết quả tại đây thay trạng thái checkpoint phía trên, giữ lịch sử các lượt đỏ.

### Kết quả theo task

| Task | Đã thực hiện | Chưa đủ để nghiệm thu | Status |
|---|---|---|---|
| DF-G5-T001 | Evaluator dùng chung; GET001/005, POST002/007 PREVIEW; DTO đóng; proposal/version/scope guards; renderer unit | Observer SQL chứng minh PREVIEW không ghi, current candidate/coverage trên DF thật | PARTIAL |
| DF-G5-T002 | ROOT-first CAS, replay trước stale-vector guard, immutable snapshot/audit cùng TX, retry gateway tối đa3 giữ key/body; current ROOT/child/proof cả replay | Atomicity/rollback/idempotency SQL và native–DF integration chưa chạy | PARTIAL |
| DF-G5-T003 | projection-v1 exact-string, code-point order, primary/evidence tie-break riêng; frozen manifest/source fields; unit limits/privacy | Fresh Golden S1 5work/10evidence, SQL conservation và snapshot bất biến chưa chạy | PARTIAL |
| DF-G5-T004 | REPORT_READY/DECISION_ONLY, SQL NULL projection, typed events qua toàn history, EXCLUDE/RESTORE/AND, EMPTY acknowledgement và snapshot006 guards | EMPTY/unmatched/re-import/new revision/binding SQL chưa chạy; F03 backend coverage G5 chưa khép đủ18 tình huống | PARTIAL |
| DF-G5-T005 | Suite SQL đã biên dịch: 24 case dự kiến, gồm hai tab/key/body, fault injection, timeout/replay, unmatched và EMPTY | 0/24 thực thi. Bidirectional races ingest/config/link/selection và đầy đủ mandatory variants còn cần hoàn thiện + kiểm chứng; không coi stale-vector tuần tự là race | PARTIAL |

G4 ở source pin trước G5 được chốt bằng 14 đối chiếu offline; dual03 vẫn FAIL, đúng83 dòng synthetic được miễn khôi phục một lần, RESTORED=NO. Không áp dụng ngoại lệ này cho G5. Các SQL G4 cũ được giữ như bằng chứng lịch sử; không dùng56 SQL cũ thay regression trên shared source mới của G5.

### Kiểm thử thực và lượt đỏ

| Suite cuối | Actual | Evidence / giới hạn |
|---|---|---|
| Backend df10 offline verify/repackage | 555/555 PASS;0fail/error/skip;exit0 | [XML](../../../runtime/target/g5-20261230T033326130Z-1c5c835d/g5-core10-junit/summary.json); 147 pin source/POM khớp |
| Native selected unit/contract | 38/38 PASS;0fail/error/skip | [XML](../../../runtime/target/g5-20261230T033326130Z-1c5c835d/g5-native-unit03-junit/summary.json); source native04 khớp966 file;16 case mới trong nhóm này |
| Native fresh migration | 74 applied, validate PASS, migrate lần hai0,0failed | [Fresh XML](../../../runtime/target/g5-20261230T033326130Z-1c5c835d/g5-native-sql01-migration-junit/summary.json);71SQL+3Java, highest version75; không nhầm count74 với max version |
| Native resume lineage | VALIDATED/no-op0;1test PASS | [Validate XML](../../../runtime/target/g5-20261230T033326130Z-1c5c835d/g5-native-sql02-migration-junit/summary.json); không FRESH lại |
| Native session/current write/CSRF/isolation | 5/5 PASS | [SQL XML](../../../runtime/target/g5-20261230T033326130Z-1c5c835d/g5-native-sql02-native-isolation-junit/summary.json); hai sentinel expired/live và attributes qua mốc cron |
| Native table metadata | 245 BASE TABLE ghi nhận;11 critical columns được assert AI/varchar36 | [Metadata](../../../runtime/target/g5-20261230T033326130Z-1c5c835d/g5-native-sql02-native-metadata.json); inventory hiện trạng, không tuyên bố kiểm245 DDL đầy đủ như audit G4 |
| DF SQL / dual / app HTTP / browser | NOT_RUN | Không lấy mock hay hai lượt riêng làm dual |

[Parser XML độc lập](../../../runtime/target/g5-20261230T033326130Z-1c5c835d/xml-final-review.json) đọc System.Xml với DTD/network resolver tắt: **599 case cuối duy nhất**, gồm555backend+38nativeunit+5nativeSQL+1migration. So với raw XML G4: **103 case mới,496 case cũ chạy lại**. Fresh/validate/retry cùng method migration không tính thành test mới. Số cuối0FAIL/ERROR/SKIP không xóa hai assertion đỏ lịch sử: core03(1FAIL) và nativeSQL01(1FAIL).

Các lượt đỏ được giữ trong run: core02 compile lỗi Scope; core03 fixture security thiếu body case/week; core06 compile Map.of quá10 cặp; native-unit02 compile do hai method test bị chèn lặp; nativeSQL01 fixture CSRF gửi raw token. Đã sửa đúng nguyên nhân, giữ assertions; CSRF sửa để lấy masked token do CsrfFilter cung cấp, không tắt CSRF. NativeSQL02 có current submission_write thật, idle-expiry denial, membership revoke, missing/wrong/matching CSRF và preservation. Transport servlet là mock; JDBC/session/JPA/authorization và MySQL/TLS là thật. Không phải HTTPS app socket hoặc browser E2E.

### Source và điểm nối dùng chung

G5 thêm31 file (13production classes,16test/helper,2báo cáo) và sửa9 file code/test có sẵn sau frozen G4. Feature đều tắt mặc định; không sửa configuration sản phẩm để bật DB. [Manifest thay đổi](../../../runtime/target/g5-20261230T033326130Z-1c5c835d/final-qa-03.json) liệt kê cả48 entry Git, gồm7 thay đổi kế thừa; không nhận công việc kế thừa là do phiên này tạo. G4 closeout tạo1báo cáo và append2báo cáo hiện hành, prefix lịch sử được giữ.

Ba điểm nối IngestChunkService/ExactWorkLinkService/G4CoverageReadService dùng helper ProcessingSignatures: ROOT composite dq-v1+projection-v1 giữ nguyên nhưng quality identity dùng dq-v1; legacy r1/unknown rules giữ nguyên chuỗi cũ. Không rewrite source/result/receipt lịch sử. Unit kiểm template-v1/v2 và legacy; SQL regression hiện hành còn BLOCKED. Đây là sửa shared source phục vụ G5 được cho phép tại mục2.4, không phải thực thi lại phase G3. Phải phân biệt: **G3 phase/flow/queue/evidence/hash artifacts thay đổi0; source hash ba lớp dùng chung đã đổi**. Không tuyên bố toàn bộ G3 source byte-identical.

Các hook khác: G4 grant dispatch tách write/snapshot; SignedAuthorityDocuments có proof slot riêng từng request; ServiceRequestFilter bọc body confirmation có giới hạn; DataflowScopeAdapter thêm permission submission_write riêng; hai fixture test bổ sung request hợp lệ và kiểm read không suy write. Không sửa policy production toàn cục, schema V1–V3/native71SQL+3Java, root POM, UI/HTML, NiFi hoặc native report writer. Native SQL dùng DF09 classpath; hai lớp DF thực sự dùng (IngestionJson và Scope) byte-identical với DF10, native source966 pin không đổi. Các lớp DF bị đổi không được dùng để mạo nhận dual đã chạy.

### Blocker khởi tạo DataFlow và phạm vi khôi phục cần duyệt

Runner G5 do phiên này tạo đã truyền tùy chọn server không được MySQL8.4.10 hỗ trợ: `--default-collation-for-utf8mb4=utf8mb4_0900_ai_ci`. Server báo MY-000067, initialization abort và data directory unusable. Đây là **bootstrap failure trước schema/Flyway**, không phải migration FAIL. [Runtime đỏ](../../../runtime/target/g5-20261230T033326130Z-1c5c835d/g5-sql01-runtime.json), [startup đã che secret](../../../runtime/target/g5-20261230T033326130Z-1c5c835d/g5-sql01-dataflow-startup.log), [blocking marker](../../../runtime/target/g5-20261230T033326130Z-1c5c835d/dataflow-blocked.json). Không quy lỗi này cho thiếu RAM. Đã bỏ tùy chọn khỏi bootstrap tương lai trước khi tạo native; native74 migration thực chứng minh cấu hình đó khởi động được.

| Tài nguyên G5 | Identity / trạng thái cuối |
|---|---|
| DF lỗi | fullID `c304b6ca2873e9ea1a408db062a469a92c44b6b9e86ff24ebd053c513488a75b`; UUID NOT_OBTAINED; exited1,OOMfalse,restart0; volume `utb-dataflow-g5-20261230T033326130Z-1c5c835d-dataflow_db` |
| Native retained | fullID `d16651b8ade0f92f5e69c08a83db30190e78b73b9d69acfba0a70daebe2f5e5a`; UUID `7481d9c3-0407-11f2-b7d1-2a5300c8b3fa`; stopped/exit0,OOMfalse,restart0; volume `utb-dataflow-g5-20261230T033326130Z-1c5c835d-native_db` |

Không sửa CMD của container lỗi bằng cách tạo container khác, không xóa/initialize lại volume, không clean/repair/reset, không né bằng schema khác. Đã dùng đúng một DF và một native được cấp; **không tự tạo instance thứ ba**. Runner có marker chặn resume DF lỗi. Hai role có owner/network/volume/credential độc lập và image/index/platform pin đúng.

Phương án cụ thể để chủ dự án review: cho phép đúng **một DataFlow replacement** trong lượt G5-R1, giữ failed DF stopped/volume/evidence nguyên trạng; owner/project/network/volume/credential/UUID mới, cổng13338 chỉ khi xác minh an toàn. Preflight CLI phải dùng bộ option đã chạy thành công ở native, không tùy chọn lỗi. FRESH một lần trên schema mới rỗng, V1–V3/BIN; native G5 hiện có chỉ VALIDATED/no-op sau ownership proof. Chạy24 SQL đã có, hoàn thiện các race/mandatory variant còn thiếu, rồi dual thật, không chuyển G6. **Đây là đề xuất, chưa được cấp quyền vượt cap instance.** Quyền reserve5% gắn đúng manifest G5 hiện tại; manifest/lượt replacement mới phải được duyệt rõ, không tự sao chép ngoại lệ.

### RAM, bảo toàn và cleanup

Reserve G5: ceil(16.849.293.312/20)=842.464.666 byte; ngoài opt-in vẫn20%. Native toàn JVM1280MiB, helper ít nhất512MiB/observed+256MiB, mỗi MySQL1GiB/CPU1/internal network; screen3 mẫu QPC cách≥10s+fourth+fresh. Mức thấp nhất ở nativeSQL02 **5.611.769.856 byte =5,226368GiB**,43 mẫu RAM/22 monitor rows, maxgap11.428ms; chờ thêm RAM0ms/900.000ms. Không chạy dual; công thức dual không phải số đo dual. Driver DF đầu còn nhánh dự toán JVM768MiB; đã sửa1280MiB trước mọi JVM SQL, lượt DF lỗi không chạy JVM/SQL. Các mẫu trước bootstrap có dư thực tế nhưng không gọi cấu hình guard đầu là hoàn chỉnh.

Observer SELECT ở lượt02 so multiset digest: **264/264** dòng trước lượt02 giữ nguyên; baseline trước lượt01 **204/204** giữ nguyên. Sentinel expired/live cùng attributes được assert trước/sau context và mốc cron; expiry denial dùng session mới của chính test, không đọc/xóa sentinel cũ. Lượt01 fingerprint orchestration ban đầu dùng admin SELECT; lượt02 chuyển sang account observer SELECT riêng. Không đọc dữ liệu DB/volume các phase cũ để chứng minh bảo toàn.

Giới hạn monitor được giữ: một docker-exec trả137 trong cleanup nativeSQL02, sau khi test đã exit0; mysqld dừng mềm exit0, OOM/swap/restart0, fingerprint trước shutdown đạt. [Review riêng](../../../runtime/target/g5-20261230T033326130Z-1c5c835d/cleanup-monitor-review.json) không xóa lỗi khỏi evidence cũ; timestamp chính xác của lỗi không được lưu. Source runner tương lai đã chặn việc coi lỗi bất kỳ là shutdown bình thường: phải có stopping flag và live stopped/exit0/noOOM/noRestart. Sửa harness này mới kiểm syntax, không thêm runtime PASS. CPU/disk có preflight và final observations, **không có continuous series**; không nâng resource NFR/Gate từ bộ số đo này. TLS cipher verified; CA/hostname NOT_VERIFIED.

[Safety QA](../../../runtime/target/g5-20261230T033326130Z-1c5c835d/final-qa-03.json): 86 container metadata kế thừa không đổi; AI8080 passive trước/sau trống, actions0; thêm đúng2 container G5; cả hai không chạy, relay13338/13339 không listener. Đối chiếu223 PID đã biết,0 còn hiện diện; toàn hệ thống không có java.exe/javaw.exe ở kiểm tra cuối. Failed DF exit1 được ghi riêng, không gán exit0. Giữ volume/schema/history/fixtures/evidence; credential G5 nằm trong DPAPI CurrentUser riêng. Không private key plaintext được tạo bởi SQL DF vì constructor fixture đó chưa chạy. Scan48 file reviewable không có literal credential G5 hoặc PEM private key; không mở credential cũ.

346 pin artifact lịch sử và1.468 lượt frozen pin được so;9 file dùng chung thay đổi đúng phạm vi,0 drift ngoài whitelist;147 pin backend/966 native khớp source đã kiểm. Migrations/flows/SRS/plans/root POM/HTML giữ hash. Git read-only, branch/HEAD không đổi;0commit/push/merge/deploy,0NiFi,0API ngoài,0AI actions. Không có mất thêm dữ liệu đã quan sát trong phạm vi G5; nội dung volume ngoài phạm vi NOT_INSPECTED.

### Điểm bàn giao

1. Đọc chương này và [VERIFICATION](VERIFICATION.md); lấy [facts](../../../runtime/target/g5-20261230T033326130Z-1c5c835d/final-facts.json) làm checkpoint G5. Không áp NEXT của các phase cũ.
2. Dừng trước khi tạo replacement; yêu cầu rõ quyền vượt giới hạn một DF. Không start DF lỗi hoặc bất kỳ DB G2/G3/G4.
3. Khi có quyền cụ thể, bắt đầu bằng resource/bootstrap preflight; source hiện tại đã biên dịch nhưng SQL DF còn0/24. Hoàn thiện các race/variant còn thiếu trong T005 và kiểm regression của shared hooks. Giữ scope T001–T005, không G6/UI/NiFi/writer.
4. Chỉ nâng G5 PASS sau observer/atomicity/Golden/EMPTY/concurrency/current-native–DF và toàn mandatory AC thực. Không chuyển phần thiếu sang G6/G9.

`G4_DUAL03_DATA_PRESERVATION=FAIL; G4_EXCEPTION_83=ACCEPTED_VERIFIED; G4_RESTORED=NO; G4_QA_METADATA_REVIEW=INDEPENDENTLY_REESTABLISHED; G4_T006=PASS; G4_STATUS=PASS; READY_FOR_G5=YES_AT_LOCKED_BASELINE; G5_T001_TO_T005=PARTIAL,PARTIAL,PARTIAL,PARTIAL,PARTIAL; G5_STATUS=PARTIAL; G5_PREVIEW_WRITES=NOT_MEASURED; CONFIRM_EFFECTS=NOT_RUN; REPLAY_EXTRA_EFFECTS=NOT_RUN; G5_S1=NOT_RUN; DECISION_ONLY=NOT_RUN; EMPTY=NOT_RUN; CONCURRENCY=NOT_RUN; NIFI_STARTS=0; G6_ACTIONS=0; AI_8080_ACTIONS=0; AI_8080_OBSERVED_CHANGES=0; STOPPED_AT=G5`


## G5-R1 — Tiếp tục có kiểm soát — 2026-12-30 14:14:33 (+07)

**IN_PROGRESS; chưa nghiệm thu lại T001–T005.** Được duyệt đúng một DF replacement; không tạo native mới. Instance DF lỗi cũ giữ nguyên exited 1. Native retained chưa khởi động trong R1 tại checkpoint này.

- [Checkpoint R1](../../../runtime/target/g5-r1-20261230T062643679Z-243a42d9/checkpoint.json), [allocation ledger](../../../runtime/target/g5-r1-20261230T062643679Z-243a42d9/allocation-ledger.json), [defects](../../../runtime/target/g5-r1-20261230T062643679Z-243a42d9/defects-r1.json).
- Replacement: `e74f2e0fee2210ad7bbd1611dffccfd4e6a2740c4b54341e5ca4bdb0418cad74`; UUID `ab7b5a79-041d-11f2-9193-82979de2780d`. Migration V1–V3 và assertions cấu trúc đã PASS; schema BIN.
- Backend core03: 587 PASS, 0 FAIL/ERROR/SKIP. [XML](../../../runtime/target/g5-r1-20261230T062643679Z-243a42d9/r1-core03-junit/summary.json).
- SQL01: 3/24 PASS, 5 FAIL, 16 ERROR. Giữ toàn bộ [XML lỗi](../../../runtime/target/g5-r1-20261230T062643679Z-243a42d9/r1-df-sql01-confirmation-junit/summary.json). Đã sửa current read snapshot từ FOR UPDATE sang FOR SHARE dưới ROOT exclusive lock; không cấp quyền UPDATE/DELETE snapshot. Sửa fixture proof dùng thời điểm request, giữ TTL20 giây. SQL02 đang kiểm chứng lại; chưa công bố PASS.
- SQL01 RAM thấp nhất 4.971.917.312 byte; monitor không lỗi, protected metadata không đổi, cleanup không lỗi. [Runtime](../../../runtime/target/g5-r1-20261230T062643679Z-243a42d9/r1-df-sql01-runtime.json). Áp dụng reserve 5% đúng manifest R1; không đổi mặc định môi trường khác.
- Các test bổ sung F03, hai chiều race và dual native–DF đã viết nhưng chưa chạy tại checkpoint này; không thay bằng chứng SQL hoặc E2E. Không khởi động NiFi/G6.

Lịch sử trước mục R1 được giữ nguyên theo SHA-256 prefix; số test retry không cộng thành test mới.


## G5-R1 — Nghiệm thu cuối — 2026-12-30 16:35:41 (+07)

**G5_R1_STATUS=PASS; DF-G5-T001–T005=PASS; G5_STATUS=PASS; STOPPED_AT=G5.** Mục này là checkpoint hiện hành, thay kết luận trạng thái G5 ở các mục lịch sử phía trên. Giữ nguyên toàn bộ nội dung, lượt lỗi và ngoại lệ lịch sử. [Facts/checkpoint cuối](../../../runtime/target/g5-r1-20261230T062643679Z-243a42d9/final-facts.json); [ma trận nghiệm thu từng task và method/XML](../../../runtime/target/g5-r1-20261230T062643679Z-243a42d9/final-task-acceptance-map.json).

### 1. Phạm vi, identity và migration

Branch/HEAD giữ `feature/utb-dataflow` / `472257eff07edcb3ea4bb2091a5106396665ad78`. [Authorization R1](../../../runtime/target/g5-r1-20261230T062643679Z-243a42d9/authorization.json) và [ledger cấp phát một lần](../../../runtime/target/g5-r1-20261230T062643679Z-243a42d9/allocation-ledger.json) ràng buộc đúng một replacement. Không tạo native/helper/probe container hoặc Testcontainers. Có tổng ba MySQL G5, chỉ replacement và native retained được chạy trong R1.

| Đích | Container ID / server UUID | Kết quả |
|---|---|---|
| DF replacement mới | `e74f2e0fee2210ad7bbd1611dffccfd4e6a2740c4b54341e5ca4bdb0418cad74` / `ab7b5a79-041d-11f2-9193-82979de2780d` | `utb_dataflow_demo`, BIN, relay loopback13338; cuối exited0 |
| Native retained | `d16651b8ade0f92f5e69c08a83db30190e78b73b9d69acfba0a70daebe2f5e5a` / `7481d9c3-0407-11f2-b7d1-2a5300c8b3fa` | `utbridora_df_demo`, AI collation, relay13339; VALIDATED/no-op0; cuối exited0 |
| DF lỗi cũ | `c304b6ca2873e9ea1a408db062a469a92c44b6b9e86ff24ebd053c513488a75b`; UUID chưa có | Luôn stopped/exited1; không start/exec/mount hoặc đọc credential của DF lỗi |

Image cached MySQL8.4.10 pin index `sha256:c831a0f11348d402b43d77453e17d770be2eef356615a2823fe0f5a0d6c8b9af`, platform `sha256:ef9038553b7ea407704f16770e407ffd32f5566f125d0d94f63ff736af1d43f8`; project/network/volume/owner riêng trong [resource DF](../../../runtime/target/g5-r1-20261230T062643679Z-243a42d9/dataflow-resource.json), [resource native](../../../runtime/target/g5-r1-20261230T062643679Z-243a42d9/native-resource.json). Dùng bootstrap đã bỏ CLI option unsupported, không đổi image để né lỗi. Trước FRESH kiểm datadir/schema rỗng, đúng3 pending. V1–V3 apply đúng một lần, validate PASS, migrate lần hai0,0failed/pending. Kiểm11 bảng nghiệp vụ,20FK,35UNIQUE,28CHECK,11PK và charset/collation; Flyway history tách riêng. Các lượt resume chỉ VALIDATED/no-op. [DF history](../../../runtime/target/g5-r1-20261230T062643679Z-243a42d9/dataflow-migration-history.json), [migration XML cuối](../../../runtime/target/g5-r1-20261230T062643679Z-243a42d9/r1-df-sql08-migration-junit/summary.json), [native validate XML](../../../runtime/target/g5-r1-20261230T062643679Z-243a42d9/r1-native-sql01-validated-junit/summary.json). Native giữ74 migration lịch sử, không nhầm max version75 với số lượng74; không repair/reset/clean/DDL ép khớp.

### 2. Nghiệm thu theo P09 và prompt R1

| Task | Status | Bằng chứng thực và hành vi | Trace |
|---|---|---|---|
| DF-G5-T001 | PASS | PREVIEW dùng evaluator chung; observer độc lập so cả 11 bảng nghiệp vụ, không ghi decisions/effect/audit/snapshot; DTO/vector/scope và native authority/CSRF. | TC052–057/059; original24 + durable31 + unit/dual |
| DF-G5-T002 | PASS | ROOT khóa chính xác; current authorization trước replay; CAS/typed decisions/audit/snapshot cùng transaction; rollback, stale/projection conflict, timeout, ACK-loss và replay không thêm effect. | TC059/060/015; original24 + durable31 + races11 + dual10 |
| DF-G5-T003 | PASS | Golden S1 mới qua PREPARE/CHUNK/quality/link; projection exact-string chỉ selected; 5 work/10 evidence, 0 attachment giả; S1 bất biến khi có S2/template mới. | TC056/057/059/060/008–013/017; original24 + durable31 + renderer units |
| DF-G5-T004 | PASS | REPORT_READY/DECISION_ONLY, SQL NULL projection; selection history/version/AND; unmatched EXCLUDE→RESTORE→link/re-import/revision; EMPTY durable và đủ 18 biến thể F03 backend. | TC049/058–061/019/034; original24 + durable31 + dual |
| DF-G5-T005 | PASS | Hai connection/transaction thật và barrier hữu hạn; hai tab/key/body; ingest/config/link/selection hai thứ tự; fault/rollback/constraint/retry; dual và hồi quy56 trên DF mới. | TC059/060/015/077; original24 + races11 + durable31 + shared56 + native5/dual10 |

Task PASS thuộc trách nhiệm G5 backend/SQL/contract, không nâng toàn bộ root test liên giai đoạn thành UI/handoff/native-writer PASS. [Ma trận method/attempt/XML theo task](../../../runtime/target/g5-r1-20261230T062643679Z-243a42d9/final-task-acceptance-map.json) dẫn tới định danh case thực; các test có thể chứng minh nhiều task nên không cộng các dòng task thành tổng test.

PREVIEW có observer read-only và equality multiset cả11 bảng trong một independent RR read transaction; business writes=0. CONFIRM mới tạo đúng bộ decisions/version/audit/snapshot cùng transaction, không phải một row duy nhất; cùng key/body replay200 có0 effect thêm, khác payload409. S1 được dựng mới qua PREPARE/CHUNK/quality/link, không seed kết quả đích: A11+B9=20 occurrence,12new/4duplicate/4invalid,16result/4receipt/6work/12link; sau lựa chọn5work/10evidence,1snapshot,0attachment giả; conservation10selected-valid+2excluded-valid+4duplicate+4invalid=20. Exact renderer/privacy loại UTH-47, private reason, canary, dữ liệu sai chủ; S1 và frozen occurrence/locator/timestamp không đổi khi có S2/template mới.

DECISION_ONLY kiểm cả bốn projection column SQL NULL, API projection=null, selected lists/manifest rỗng, typed events/version vẫn đủ; 0decision/0selected bị422. Writer guard chặn decision-only đúng contract, không gọi native writer. EMPTY dựa PREPARE durable COMPLETE0+explicit ack, không suy commit từ transport ACK hoặc tạo receipt MANIFEST_CHECK. 18 F03 là biến thể backend G5, không mượn chứng cứ NiFi/UI.

### 3. Bộ test cuối và source thực chạy

| Nhóm | PASS unique | Attempt chọn | Maven exit |
|---|---|---|---|
| backend-unit | 587 | `r1-core07` | 0 |
| native-unit | 38 | `r1-native-unit02` | 0 |
| df-migration | 1 | `r1-df-sql08-migration` | 0 |
| native-validated | 1 | `r1-native-sql01-validated` | 0 |
| original-g5-sql24 | 24 | `r1-df-sql08-confirmation` | 0 |
| g5-durable-extra | 31 | `r1-df-sql08-confirmation` | 0 |
| g5-races | 11 | `r1-df-sql07-confirmation` | 0 |
| shared-regression56 | 56 | `r1-df-sql04-confirmation` | 1 |
| native-isolation | 5 | `r1-native-sql01-selected` | 0 |
| native-df-dual | 10 | `r1-dual01-dual` | 0 |

**Tổng764 unique PASS,0FAIL/ERROR/SKIP**, [parser XML độc lập](../../../runtime/target/g5-r1-20261230T062643679Z-243a42d9/final01-xml-review.json), [quy tắc chọn suite](../../../runtime/target/g5-r1-20261230T062643679Z-243a42d9/final-suite-selection.json). Không cộng retry, request hay migration-run thành test mới. Backend587=555case có sẵn chạy lại+32factorycase R1. Original SQL24 tách extra42=31durable+11races; shared56 là case G4 chạy lại trên DB R1 mới, không phải chức năng G5 mới. Không dùng XML G4/G3 hoặc parent G5 để thay actual hiện hành.

Shared56 được chọn từ SQL04 có56case xanh nhưng **Maven của toàn SQL04 exit1** do hai lỗi race cũ. Không tuyên bố toàn lượt đó xanh. [Đối chiếu assertion tương đương](../../../runtime/target/g5-r1-20261230T062643679Z-243a42d9/legacy-regression-assertion-proof.json) xác nhận50method/56variant; [closure shared56 trên source cuối](../../../runtime/target/g5-r1-20261230T062643679Z-243a42d9/legacy56-current-source-proof.json) chứng minh context G4 chỉ explicit-register ingestion/authority, không load ConfirmationService; toàn dependency dùng chung giữ pin. Race lỗi đã được sửa và thay bằng11case SQL07 PASS trên source cuối.

[Source/screen QA](../../../runtime/target/g5-r1-20261230T062643679Z-243a42d9/final-source-and-screen-review.json): DF `df-08`162pins và native `native-04`988pins khớp SHA hiện tại lẫn snapshot đã build/test. [Classpath cuối](../../../runtime/target/g5-r1-20261230T062643679Z-243a42d9/cp-final01-classpath-equivalence.json):207main classes/resources native/dual byte-identical với bare JAR DF08. [JAR review](../../../runtime/target/g5-r1-20261230T062643679Z-243a42d9/package-final01-package-review.json): executable/bare archive đúng layout,0test-helper/private artifact. Backend verify/repackage exit0 và native unit/contract exit0 trên snapshot cuối. Native main không đổi do R1.

### 4. Lượt lỗi, root cause và bản sửa

[Defect ledger cuối](../../../runtime/target/g5-r1-20261230T062643679Z-243a42d9/final-defect-ledger.json) giữ attempt, expected/actual, root cause, correction và XML; toàn bộ log/XML/input/fixture của lượt đỏ còn nguyên.

| Attempt | Actual lịch sử / nguyên nhân | Sửa và kiểm lại |
|---|---|---|
| core01 trước JVM | Mounts order khiến false metadata drift; chưa có test runtime | Sort metadata ổn định, không loại field; core02 trở đi chạy đúng |
| SQL01 | 3PASS/5FAIL/16ERROR; immutable snapshot FOR UPDATE đòi quyền cấm, proof fixture quá20s | FOR SHARE dưới ROOT exclusive; fresh proof per request giữTTL20; không nới grants |
| SQL02 | 22PASS/1FAIL/1ERROR; stale mapping bị coverage422 che, read proofversion lặp | Scalar vector trước coverage→409; global WORK_PREVIEW version đơn điệu, proof slot request riêng |
| SQL04 | 95PASS/2ERROR; outer TX harness tự giữ ROOT khi PREPARE REQUIRES_NEW | Dùng actual PREPARE transaction độc lập; lưu trace/latch đầy đủ |
| SQL05 | Original24 PASS, race10/11; deadlock ingest-before | Điều tra bằng SQL/lock/EXPLAIN; giữ lỗi, không chấp nhận deadlock như kết quả dự kiến |
| SQL06 | Race3PASS/8ERROR;7expected business409 chưa map ngoài TX,1deadlock thật | Map IngestionFailure ngoài owned TX; lock exception vẫn FAIL; bản sửa ROOT dưới đây |
| SQL07/08, native, dual | Race11+ambient1 PASS; original24+durable31 PASS; native5 và dual10 PASS | Source cuối và regression liên quan đã kiểm |

Bản sửa production R1 duy nhất là `ConfirmationService`: discovery ROOT ngoài transaction, khóa đúng `id/scope_key` bằng `FORCE INDEX(PRIMARY)`, recheck tuple/week/current binding trong transaction trước quyền/replay/effect; từ chối ambient transaction để service sở hữu boundary. Query business-tuple cũ chọn secondary index `ix_connection_case_state`/ref3 và có thể chạm child trước ROOT, gây deadlock thực với PREPARE. Query mới PRIMARY/const1; EXPLAIN và hai thứ tự ingest/config/link/selection có lock-attempt/acquired,connectionID,commit/rollback và observer trong JSON race của run. Không hạ assertion, sửa golden theo actual, tăng timeout vô hạn hoặc đổi policy để PASS.

### 5. RAM, TLS và giới hạn tầng kiểm chứng

[Tổng hợp18monitor/662mẫu](../../../runtime/target/g5-r1-20261230T062643679Z-243a42d9/resource-final01-resource-review.json) và [51screening QPC/source](../../../runtime/target/g5-r1-20261230T062643679Z-243a42d9/final-source-and-screen-review.json): mỗi start/JVM có3mẫu cách≥10s, fourth và fresh;0ms chờ bổ sung. Host total16.849.293.312byte; reserve5%=842.464.666byte đúng manifest R1, môi trường khác mặc định20%. MySQL mỗi1GiB/CPU1; whole SQL JVM1280MiB; helper≥512MiB hoặc observed+256MiB; tính remaining cap thực, không hạ guard. Trước dual: fresh trước DFstart5.908.316.160byte(required3.526.819.226), trước nativestart5.787.734.016byte(required4.147.326.362). Thấp nhất4.304.269.312byte≈4,009 GiB; observedOOM/swap/restart0, không gap≥30s, disk samples đủ.

Có một field CPU thiếu tại SQL04 pre-start, trước migration/JVM; RAM/disk/VM vẫn có mẫu, không xóa hoặc giả bù dữ liệu. Telemetry descendant cũ chỉ dùng PID cha số học có thể thu nhầm29processpair hệ thống/ứng dụng khi PID tái sử dụng; [ownership review PID+creation](../../../runtime/target/g5-r1-20261230T062643679Z-243a42d9/final-process-ownership-review.json) dựng lại chuỗi owner hợp lệ,2574ownedpair,0còn sống;0Java bị loại nhầm. Số đo Available/cgroup nguyên gốc giữ nguyên, helper chưa bao giờ dưới512MiB; không dừng các tiến trình bị phân loại nhầm. Đây là giới hạn monitor lịch sử, không phải lý do tắt guard hoặc nâng NFR/Gate.

JDBC dùng TLS REQUIRED, có cipher/secure transport thực. **CA/hostname NOT_VERIFIED**; không thêm custom trust-all để vượt lỗi. Native sessions/JDBC/JPA/current authority và hai DB thật; servlet/DF dispatch là mock servlet/in-process, không phải app HTTP socket hay browser E2E. Full HTTP/UI/native writer/NiFi/phase gates vẫn NOT_RUN.

### 6. Bảo toàn dữ liệu, source và cleanup

[Runtime safety cuối](../../../runtime/target/g5-r1-20261230T062643679Z-243a42d9/final-runtime-review.json): native retained parent325/325, subset264/264 và204/204 giữ; sau native tests386/386 trước dual giữ cả sentinel/attributes; DF21.188/21.188 trước dual giữ. Các số là baseline subset từng lượt, không cộng để tạo tổng dòng duy nhất. Fingerprint multiset có BLOB HEX, observer read-only; grants trước/sau đúng hash, không sửa native grants. Những fixture R1 mới được tạo trong scope riêng; không xóa fixture cũ hoặc snapshot/receipt/raw/history để ép test.

Đúng một DF mới,0native mới;87metadata resource bảo vệ không drift; AI8080actions0/observedchanges0 theo inspect chọn field và listener thụ động, không truy cập source/log/env/DB/API AI. Không truy vấn hoặc đọc volume G2/G3/G4. Nội dung volume ngoài phạm vi NOT_INSPECTED. Hai DB kết thúc exited0/OOMfalse/restart0; failed DF vẫn exited1; recordedhelper0,listener13338/13339=0,private network endpoints0. Giữ cả3G5 instance/network/volume/schema/fixtures/evidence. [Niêm phong credential](../../../runtime/target/g5-r1-20261230T062643679Z-243a42d9/seal01-credential-seal.json):243signingkey synthetic riêng R1 được DPAPI CurrentUser, round-tripSHA/ACL kiểm trước dọn plaintext;0privateDER plaintext còn lại,2database credentialfile tiếp tục encrypted. Parent không bị ghi.

[Static safety/prefix/Git/link/UTF8](../../../runtime/target/g5-r1-20261230T062643679Z-243a42d9/review-final01-static-safety.json) và [public credential scan cuối](../../../runtime/target/g5-r1-20261230T062643679Z-243a42d9/scan-final01-public-secret-scan.json) bổ sung sau append.509baseline source/docs/flow pins đối chiếu;8existing source/test files đổi đúng whitelist,16new test/helper files;27parent artifacts giữSHA;982parent-nativepins kiểm. R1 không đổi migrations/SRS/RTM/planning/rootPOM/UI/native writer/G3flow/evidence. Hai doc chỉ append, SHA prefix lịch sử giữ. Source G5 trước R1 đã đổi ba shared ingestion/read/link classes và ProcessingSignatures; R1 không viết lại các hook đó,56SQL hiện hành đã chạy. Không tuyên bố toàn source G3 byte-identical. Git chỉ đọc, không stage/commit/push/merge/deploy.

### 7. Checkpoint bàn giao và giới hạn giữ nguyên

G4 PASS với ngoại lệ lịch sử83dòng; `G4_DUAL03_DATA_PRESERVATION=FAIL; RESTORED=NO`, không áp dụng miễn trừ cho G5. Giữ G3PARTIAL/persistenceFAIL/9diff/16UNKNOWN,SnapshotCNOT_RUN,FIX02BNOT_STARTED; Gate0PARTIAL,fullA–E NOT_RUN. Historical symlinkSKIP không chuyển thành currentPASS; không nằm trong764case G5 đã chọn. Actual effort UNKNOWN; không sửa kế hoạch hoặc estimate.

P09 yêu cầu DF-G6-T001 có DF-G5-T004 và DF-G2-T006. G5-T004 nay PASS; G2-T006 giữ PASS lịch sử theo [G2C](../G2C/VERIFICATION.md). Tuy nhiên **G2C-PRE01 vẫn PLANNED**, là checklist phải làm lúc bàn giao trước G6-T001; prompt R1 loại trừ việc thực hiện PRE01. Vì vậy **READY_FOR_G6=NO_PENDING_PRE01**, không tự bắt đầu PRE01/G6 hoặc gọi writer. Bước sau cần chỉ thị riêng để thực hiện đúng checklist còn thiếu; không tạo task/dependency mới trong registry.

| Trường | Kết quả cuối |
|---|---|
| G5_R1_STATUS / G5_STATUS | PASS / PASS, giới hạn tầng kiểm chứng ghi dưới |
| NEW_DF_REPLACEMENT_COUNT / NEW_NATIVE_COUNT | 1 / 0; tổng G5 giữ 3 instance |
| FAILED_DF_UNTOUCHED / RETAINED_NATIVE_IDENTITY | YES, exited1 / ID và UUID đúng parent |
| DF_MIGRATION_V1_V3 / NATIVE_VALIDATED | FRESH3 một lần, validate PASS, no-op0 / VALIDATED no-op0, không FRESH native |
| G5_T001 / T002 / T003 / T004 / T005 | PASS / PASS / PASS / PASS / PASS |
| DF_SQL_ORIGINAL_24 / EXTRA / DUAL / SHARED_REGRESSION | 24/24 / 42/42 (=31+11) / 10/10 / 56/56 |
| PREVIEW_WRITES / CONFIRM_EFFECTS / REPLAY_EXTRA_EFFECTS | 0 / một bộ effect nguyên tử cho CONFIRM mới hợp lệ / 0; không diễn giải thành một dòng SQL |
| S1 / DECISION_ONLY / EMPTY / F03 / RACES | PASS / PASS / PASS / 18/18 backend PASS / 11/11 bổ sung PASS |
| TESTS_FINAL / FAIL / ERROR / SKIP / NOT_RUN / INHERITED | 764 unique / 0 / 0 / 0 / 0 mandatory G5; các tầng ngoài phạm vi NOT_RUN / 0 XML phase cũ dùng thay actual |
| RAM_RESERVE / BUDGETS / MIN_AVAILABLE | 5%=842.464.666 byte chỉ manifest R1, mặc định khác20%; mỗi MySQL1GiB/CPU1, whole-JVM1280MiB, helper≥512MiB hoặc observed+256MiB; min4.304.269.312byte≈4,009 GiB |
| OOM / SWAP / MONITOR_GAPS | 0 / 0 / không gap≥30s; một field CPU thiếu; giới hạn PID-only được ghi rõ |
| NATIVE_PRESERVATION / SENTINELS / DF_PRESERVATION | native386/386 trước dual và parent325/264/204 giữ; sentinel/attributes giữ; DF21.188/21.188 trước dual giữ; không cộng các subset hoặc attempt |
| G3_PHASE_CHANGES / SHARED_HOOKS / NIFI_STARTS / G6_ACTIONS | 0 / R1 không sửa, giữ thay đổi G5 trước R1 và đã hồi quy hiện hành56 / 0 / 0 |
| AI_8080_ACTIONS / OBSERVED_CHANGES | 0 / 0 theo metadata và listener thụ động; không HTTP8080 |
| CLEANUP | DF/native exited0, OOMfalse,restart0; failed DF vẫn exited1; helper0/listener0/private endpoints0; giữ toàn bộ volume/schema/fixture/evidence |
| READY_FOR_G6 / REMAINING_PREREQUISITES | NO_PENDING_PRE01; dependency P09 G5-T004 đã MET, G2-T006 kế thừa PASS; cần G2C-PRE01 trước G6-T001 và chỉ thị giai đoạn kế tiếp |
| STOPPED_AT | G5 |

