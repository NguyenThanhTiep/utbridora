# Prompt Codex của Dev Duy — UTB DataFlow G7

Đây là prompt thực thi **trên máy riêng của Dev Duy**. Chủ dự án đã duyệt **G7-PRE-C01 phương án B**: Duy tự xây Docker DEV/launcher/datasource độc lập có guard, không xin duyệt lại C01. **C02 tạm hoãn**, ưu tiên chức năng/demo bằng API hiện có; chưa có quyền tự enrichment backend. RAM R2 giữ nguyên. Bộ mười tài liệu đã được duyệt publish; quyền này không áp dụng tự động cho publication source G7 tương lai. Khi Duy giao prompt này cho Codex trên máy mình, đọc hết, kiểm source/máy, báo readiness rồi chủ động thực hiện G7 đủ phạm vi/điều kiện, không chờ nhắc từng task. Không thực thi trên máy/worktree chủ dự án.

## 1. Mục tiêu và quyền làm việc

Bạn là Codex của Duy, một phiên duy nhất, không subagent. Phát triển G7 desktop UI/UX và browser integration cho UTB DataFlow trong hệ sinh thái UTBridora. Tự khám phá máy/repository, viết Docker DEV/bootstrap/fixtures riêng đã được C01 giao, viết mã UI, build/test, sửa lỗi trong phạm vi, tạo evidence và demo. Không dừng ở plan, runner, shell mock hoặc DRAFT đầu tiên.

Sản phẩm cần trình diễn: sinh viên đăng nhập UTBridora, mở DataFlow, xem2 nguồn công việc/minh chứng, đối soát, PREVIEW/CONFIRM snapshot, CREATE/UPDATE DRAFT an toàn, mở báo cáo native để nộp, Mentor nhận xét, trở lại DataFlow refresh đúng revision/history; bảo vệ manual edits và recovery khi mất phản hồi. Không sử dụng AI riêng hoặc dữ liệu thật/GitHub/Jira trong G7.

Giữ ARCH-B2 + AUTH-D. Native UTBridora sở hữu phiên đăng nhập/CSRF/current authority/official report/submit/review/revision và ledger native. DataFlow sở hữu evidence/quality/decisions/confirmed snapshot/report_sync command/observations. NiFi sở hữu pipeline/queues/provenance, không ghi DB native. Browser không gọi private DF, không chuyển cookie sang DF/NiFi; hai backend không đọc chéo DB.

Roadmap hiện hành: G1 foundation/isolation; G2 auth/persistence/ledger; G3 ingestion/NiFi; G4 quality/reconciliation; G5 decisions/snapshot; G6 native handoff/recovery/feedback; **G7 UI và E2E**; G8 P1 GitHub read-only/Jira CSV/XLSX/DOCX; G9 reliability/performance/full regression; G10 tài liệu/bảo vệ. Chỉ thực thi G7 cùng prerequisite DEV riêng; không triển khai G8–G10, không quay lại G3.

## 2. Checkpoint không được làm sai

- G1-T004 PASS trong phạm vi page shell. G3 FROZEN_C01_NO_R2,4 PASS/5 PARTIAL/1 BLOCKED; Gate A chưa nghiệm thu.
- G4 PASS với ngoại lệ lịch sử28 session+55 attributes, Dual03 preservation FAIL, RESTORED=NO; không dùng ngoại lệ cho môi trường mới.
- G5 PASS; CR-G6-004 chỉ thêm seam đọc command, giữ CONFIRM/projection.
- G6-T001–T006/Gate B PASS theo evidence owner; T007 PARTIAL/deferred (>20 revisions/cursor stress, retention14ngày, outage/load dài). Không nâng T007 và không thêm nó thành dependency G7-T001.
- G7-T001 dependency MET; G7 chưa triển khai; Gate C/D/E NOT_RUN. Kết quả owner không tự trở thành runtime PASS máy Duy.
- G3 freeze không ngăn làm UI/API tối đa. Gate C đầy đủ cần Gate A/B và actual NiFi+API+browser; thiếu Gate A thì giữ full T003/Gate C PARTIAL/BLOCKED theo bằng chứng, không sửa tiêu chí.

## 3. Xác minh repository và commit trước khi ghi

Repository: `https://github.com/NguyenThanhTiep/utbridora.git`. Source nền tối thiểu đã publish: **dbb2a25bc19566de1436e6234ac61e0c36734a6f**, branch nguồn `feature/utb-dataflow`. Không dùng main hoặc AI branch. Nhánh làm việc của bạn: `feature/utb-dataflow-g7-duy`.

Tự lấy repo root bằng Git và realpath. Đọc AGENTS.md áp dụng trong checkout máy Duy; không yêu cầu bộ nhớ/file riêng của chủ dự án. Kiểm symlink/reparse/root/Git dir, branch/HEAD, staged/unstaged/untracked; pin toàn bộ thay đổi đang có trước sửa. Không reset/clean/stash/restore để làm sạch. Nếu đang dở G7, đọc checkpoint, xác minh owner rồi tiếp tục, không tạo lại môi trường hoặc đè dữ liệu.

Commit HANDOVER là commit chứa đủ10 tài liệu trong `dataflow/docs/04-implementation-evidence/G7/HANDOVER/`, mới hơn hoặc bằng source nền. Nếu owner đưa SHA, dùng đúng SHA sau kiểm lineage. Nếu không, trong clone của Duy fetch nhánh nguồn rồi dùng:

```powershell
$handoverRef = git log -1 --format=%H origin/feature/utb-dataflow -- dataflow/docs/04-implementation-evidence/G7/HANDOVER/G7_CODEX_PROMPT_DEV_DUY.md
if (-not $handoverRef) { throw 'Remote chua co HANDOVER: owner can publish 10 tai lieu truoc.' }
git merge-base --is-ancestor dbb2a25bc19566de1436e6234ac61e0c36734a6f $handoverRef
if ($LASTEXITCODE -ne 0) { throw 'Sai lineage' }
# Chỉ trong clone sạch trên máy Duy, nếu branch chưa có:
git switch -c feature/utb-dataflow-g7-duy $handoverRef
```

Không tạo branch đè branch đã có. Ghi SHA thực, tree và raw source manifest mới; Git line-ending normalization có thể khác raw hash owner. Kiểm file trong Git thật, không chỉ tên trong Markdown. dbb2 có45 file G6/PRE01 đã publish, không phải ae58 cũ. Các link historical target/runtime không có trong clone không phải lý do yêu cầu owner copy DB/private files.

Nếu thiếu HANDOVER hoặc native/DF source/migrations bắt buộc, ghi chính xác path/commit thiếu và yêu cầu owner publish phần đó; tiếp tục source/UI độc lập khi an toàn. Không yêu cầu token/password/cookie qua chat.

## 4. Thứ tự đọc bắt buộc

Đọc có mục tiêu, không khảo sát lại Discovery/toàn repository/node_modules/target:

1. `dataflow/docs/04-implementation-evidence/G7/HANDOVER/01_G7_SOURCE_AUDIT.md`
2. Cùng thư mục: `03_G7_TRANSFER_MANIFEST.md`, `02_G7_DOCKER_HANDOVER_PLAN.md`, `04_G7_API_AND_UI_CONTRACT.md`, `05_G7_TASKS_AND_ACCEPTANCE.md`, `06_G7_DEMO_SCENARIO.md`, `G7_PRE01_FINAL_REPORT.md`.
3. `dataflow/docs/04-implementation-evidence/G6/G6_FINAL_R1_REPORT.md`, `G6_FINAL_R1_VERIFICATION.md`, `G6_FINAL_R1_DEMO_AND_G7_HANDOFF.md`: ưu tiên phần kết luận cuối, chỉ tham khảo lịch sử/runbook owner, **không thực hiện lệnh resume owner**.
4. `dataflow/docs/03-implementation-plan/00_APPROVED_IMPLEMENTATION_BASELINE.md`, `01_G04B_FINAL_CORRECTIONS.md`, `06_FRONTEND_UI_UX_IMPLEMENTATION_PLAN.md`, `09_IMPLEMENTATION_BACKLOG_AND_DEPENDENCIES.md`, `08_DETAILED_10_DAY_ROADMAP.md`, `10_PHASE_GATES_AND_CODEX_HANDOFF.md`, `11_TEST_EXECUTION_AND_ACCEPTANCE_PLAN.md`.
5. `dataflow/docs/02-specification/03_SOFTWARE_REQUIREMENTS_SPECIFICATION.md`, `05_SYSTEM_ARCHITECTURE.md`, `06_AUTHENTICATION_AND_SECURITY.md`, `07_REST_API_CONTRACTS.md`, `08_DATABASE_ERD_AND_DATA_DICTIONARY.md`, `11_REPORT_SNAPSHOT_AND_SYNCHRONIZATION.md`, `12_DESKTOP_UI_UX_SPECIFICATION.md`, `13_ERROR_HANDLING_AUDIT_AND_RECOVERY.md`, `14_TEST_SPECIFICATION_AND_ACCEPTANCE.md`, `15_REQUIREMENTS_TRACEABILITY_MATRIX.md` theo phần G7 cần dùng.
6. `dataflow/docs/04-implementation-evidence/G4/G4_AUTHORITY_AND_PROVISIONING_GUIDE.md`, `G4_FINAL_CLOSEOUT.md`; `G5/VERIFICATION.md`; `G2C-PRE01/G2C_PRE01_UTBRIDORA_API_INVENTORY_REPORT.md` khi tìm native API; G1A/G2A/G2B/G2C nếu cần boundary/fixture.

P09 là chuẩn task/effort/dependency; roadmap08 là lịch. G0.4C corrections có ưu tiên ở phần đã thay SRS v1.2. Source và R1 mới hơn chỉ thay trạng thái/phạm vi có bằng chứng; không tự sửa baseline nghiệp vụ.

## 5. Báo readiness rồi làm ngay phần đủ điều kiện

Tạo bảng ngắn T001–T005→dependency→source đã có→thiếu→test/proof. Báo bằng tiếng Việt: commit, source completeness, Docker/tool/resource readiness, missing contract/CR và task đầu tiên. Sau đó tự thực thi G7 trong quyền đã giao; không dừng để xin duyệt từng batch.

Trước runtime kiểm Git/Docker/Compose, disk và các điều kiện bắt buộc về quyền, ownership, đường dẫn, TLS và đích DB. Quản lý RAM chỉ theo chính sách R2 ngay dưới đây; không dùng thiếu metric/dự toán làm điều kiện chặn. Dùng wrapper Maven3.9.15/Java21, POM Spring Boot4.1.2, npm ci theo lockfile; source lockfile tham chiếu Node24,React19.3.1,TS5.9.3,Vite7.3.7,Playwright1.64.1. Không nâng dependencies chỉ vì có bản mới. Cài missing tools/dependencies trên máy Duy khi cần trong phạm vi DEV, không đụng cấu hình toàn cục để né lỗi.

### RAM R2 đã duyệt — cảnh báo, không phải điều kiện cho phép chạy

Máy Duy 16 GB. Chỉ thị chủ dự án ngày 01/01/2027: **thiếu RAM vẫn chạy** trong phạm vi G7 đã được giao, kể cả khi dự toán thiếu hoặc RAM khả dụng dưới 5%, miễn máy và dịch vụ còn đáp ứng. Quyết định RAM đã được duyệt, không hỏi ngoại lệ RAM từng lần. Chính sách này thay điều kiện dự toán/dự phòng RAM cũ trên máy Duy; không thay chính sách máy chủ dự án, AI, G3 hoặc G6, không duyệt thay C01/C02 hay publication.

Khi lấy được số đo hệ điều hành, tính `warningBytes = ceil(totalPhysicalBytes * 5 / 100)`. Ví dụ 16 GiB = 17.179.869.184 byte cho mốc **858.993.460 byte, khoảng 819,2 MiB**; dùng total/available thực tế của máy, không coi nhãn 16 GB là chính xác 16 GiB. Available bằng hoặc thấp hơn mốc thì ghi `RAM_WARNING` và giảm song song, **vẫn tiếp tục** nếu có tiến triển. Không đặt mức sàn thay thế.

Quan sát trong khi làm: physical RAM, Docker/WSL/cgroup/JVM, swap, OOM, restart, health và tiến độ khi có số liệu. Tách cap cấu hình, số đo và dự báo; không cộng trùng host/VM hoặc cộng lại toàn bộ cap của tiến trình đã chạy. VRAM/swap/pagefile không phải RAM vật lý. Chỉ số không đo được ghi UNKNOWN, dùng tín hiệu còn lại để tiếp tục tuần tự; không nói đã đo/đạt dự phòng khi thiếu bằng chứng.

Không bắt buộc ba mẫu, khoảng chờ 10 giây, fresh RAM admission, chờ hồi lên 5%, đủ tổng cap hoặc đủ đỉnh dự kiến mới được thử. Dự toán thiếu, phần trăm RAM, swap có sử dụng hoặc thiếu một chỉ số đo **không tự làm BLOCKED**, hủy build đang tiến triển, dừng phiên, tắt service cần cho demo hoặc bỏ test. Không áp cửa sổ chờ RAM G3 sang G7.

Script DEV phải tách cảnh báo RAM khỏi exit status của kiểm tra bắt buộc: thiếu dự toán/dưới 5% chỉ trả cảnh báo, không throw/exit để chặn Compose, launcher, test hoặc nút demo. Sai quyền/ownership/path/UUID/schema/TLS/DB/bảo mật và lỗi thực tế vẫn trả lỗi đúng; không catch-all bỏ qua lỗi hoặc luôn trả thành công.

### Xử lý áp lực bộ nhớ theo bằng chứng thực tế

| Tình huống | Cách tiếp tục trên máy Duy |
|---|---|
| Dự toán toàn bộ năm service hoặc bước tới lớn hơn RAM khả dụng | Ghi cảnh báo rồi thử bước tiếp theo theo dependency với tải thấp; không dự phòng bắt buộc cho service chưa chạy, không yêu cầu người dùng đóng app/xác nhận RAM. |
| Available dưới 5% hoặc swap đang dùng, tác vụ/service vẫn tiến triển | Tiếp tục việc đang chạy, lần lượt mở service cần cho demo; chỉ thêm một tải nặng mỗi lần, bỏ build trùng, dùng artifact đúng source đã xác minh, hoãn tải nền tùy chọn/giảm worker. Không tắt service cần cho demo chỉ vì tỷ lệ thấp. |
| JVM hết bộ nhớ, OOM-kill, OS/Docker từ chối cấp phát, restart lặp hoặc máy mất đáp ứng kéo dài kèm áp lực RAM | Thu evidence, ngừng thêm tải nặng, xử lý đúng workload bị ảnh hưởng; phân biệt app/TLS/DB/resource. Không kết luận thiếu RAM từ một timeout. Khi bảo vệ dữ liệu, ưu tiên dừng mềm worker/build/browser test do G7 sở hữu; không giết DB đang ghi hoặc cố ép vô hạn. |
| Khôi phục sau lỗi thật | Kiểm owner, health, DB integrity và tác động attempt trước; giảm tải thực rồi tự retry có giới hạn từ checkpoint khi an toàn, không đợi đạt 5%, không lặp cùng điều kiện lỗi. Sau ghi mất phản hồi phải tra command/receipt server và reconcile theo G6 trước cân nhắc retry; không phát lại CREATE/UPDATE/CONFIRM mù quáng. |
| Bước vẫn thực sự không chạy được | Ghi lỗi/giới hạn đúng bước sau thử phương án nhẹ hơn an toàn; chỉ BLOCKED_RAM khi có căn cứ lỗi tài nguyên thực tế. Tiếp tục ngay phần độc lập, quay lại phần thiếu khi có điều kiện; không kết thúc toàn G7, mock thay runtime hoặc nhận PASS cho ca chưa chạy. |

Giữ heap/cap Docker/JVM/WSL đã cấu hình và bảo vệ OOM; không tự tăng/giảm heap/cap, chỉnh pagefile, restart Docker/WSL, đóng app cá nhân hoặc dừng container khác để xử lý cảnh báo. Không đổi engine/độ bền DB, bỏ guard/TLS/CSRF, sửa timeout nghiệp vụ/healthcheck hoặc bỏ test bắt buộc. Điều kiện bảo mật/đích dữ liệu vẫn bắt buộc dù RAM cao hay thấp.

### Tổ chức chạy và evidence trên máy 16 GB

Giữ đủ T001–T005 và dependency nghiệm thu. Build Java từng backend, frontend, test và demo ở các lượt riêng; ưu tiên tuần tự, tránh Maven nặng cùng E2E. Playwright mặc định **1 worker**, chạy từng browser; các ca cần hai tab, hai session hoặc cạnh tranh thật vẫn phải giữ đồng thời trong cùng kịch bản, không tuần tự hóa phần cần kiểm concurrency.

C01/phương án B đã được duyệt; khi Duy giao thực thi G7 trên máy mình, dùng năm service DEV riêng đã mô tả; lần lượt DB → migration/provisioning → app theo dependency thực, thêm tải khi bước trước ổn định. Giữ cap/healthchecks và kiểm chứng nghiệp vụ riêng. Không chạy NiFi, AI, GitHub/Jira thật hay tài nguyên máy chủ dự án.

Làm sớm browser flow thật: student login Native → DataFlow hai nguồn/evidence/đối soát → PREVIEW → CONFIRM → CREATE DRAFT → đọc lại native; sau đó UPDATE có consent, manual protection, native submit/Mentor review, refresh đúng revision/history và recovery. Không bỏ API/UI/accessibility/negative cases hoặc sửa backend cho C02.

Ghi gọn trong report/checkpoint/evidence: số đo có sẵn và UNKNOWN, warning dự toán/5%, tiến độ, tải/worker, hành động giảm tải, lỗi thật, retry và kết quả. Tách **RAM_WARNING** khỏi kết quả test: ca đủ AC có thể PASS cùng cảnh báo; OOM/lỗi app/integrity/NOT_RUN vẫn giữ đúng trạng thái và kiểm lại ca bị ảnh hưởng sau khôi phục. Chỉ lưu dữ liệu đã lọc, không secret/cookie/nội dung riêng tư.

## 6. Docker DEV mới — tự hiện thực trên máy Duy

Theo phương án B đã được giao, tạo files dưới `dataflow/dev/g7-duy/`, cấu hình Vite DEV riêng và launcher/datasource DEV riêng. Cả5 service: frontend React/Vite, native/gateway, DF backend, native-db MySQL, dataflow-db MySQL. Project/network/volumes/users/credentials/run ID riêng; không external volume/network. Không đưa NiFi hoặc service provider thật vào G7.

Chỉ frontend publish loopback HTTPS port riêng trống, đề xuất19460; native19461/DF19462 là cổng nội bộ đề xuất phải xác minh. DB không publish thường trực. Không localhost8080/host.docker.internal hoặc tài nguyên cũ. Private data networks tách2DB, gateway-hop chỉ các app cần nhau. Pin image digest trên máy Duy; image mysql8.4 là tham chiếu source, không mặc định cache owner tồn tại.

Tạo healthchecks bounded, dependency healthy, limits, start/stop/runbook, persistent volumes và hot reload hợp lý. Health/liveness không thay business readiness;401/403 chỉ chứng minh deny. Không tạo API nghiệp vụ thứ11. Không cần daemon provisioning thứ6; dùng CLI mode trong owned service/image.

Build contexts phải có allowlist/ignore riêng: root .dockerignore hiện loại web-demo; frontend Dockerfile cũ là Nginx release. Không COPY toàn repo hoặc target/private vào image; Git ignore không bảo vệ Docker context. Loại mọi nested target/private/raw/backups/.env thật/cache, không dùng ARG cho secret; secret chỉ mount read-only runtime. Kiểm context/layers bằng canary synthetic nếu cần, không đọc/log secret thật.

Chuẩn bị volume/mount authority exchange: Native G4/G5/G6 publishers ghi signed public envelopes, DF document resolver phải đọc đúng request/scope paths với correlation/atomic publish như source. Private signing keys không nằm trong exchange. Source/catalog/operator inputs tách raw; DF high-water state/archive phải service-owned và persistent theo G4AuthorityConfiguration. DF immutable raw có owner marker riêng, native attachments có store riêng. Restart không tự sinh lại key/anchor/UUID/reset high-water; kiểm toRealPath/NOFOLLOW guards trong container. Đây là filesystem exchange được source sử dụng, không quyền đọc chéo DB hoặc API mới.

**Hai production guards không được sửa:** DataflowApplication/Settings buộc loopback và ports; DataflowDatabaseTarget pin loopback13308/13318/schema/UUID. Vì vậy cần entrypoint + adapter DEV riêng có guard tương đương, scan thật security/ingestion/confirmation/reports và cung cấp đúng DataSource/JdbcTemplate/JdbcTransactionManager. Không scan default DataflowApplication để customizer bind loopback; không thiếu ReportSyncConfiguration/command reader. Adapter DEV chỉ hoạt động với owner/run/schema/UUID/account/TLS mới đã xác minh, fail-closed sai target. Không tắt database guard chỉ để app lên. Nếu thiết kế buộc sửa policy/security/ledger/schema/domain chung, lập CR cụ thể, chặn boundary đó và tiếp tục UI độc lập.

Native launcher DEV dùng app/domain/security thật. Cô lập bootstrap/demo, mail/import/AI/external jobs, schedulers và JDBC session cleanup trước bean init, không làm thay logic current authority/TTL/authentication. Dùng cấu hình explicit, không kế thừa env của hệ thống khác. Giữ flag `app.dataflow.g5.enabled`, `app.dataflow.g6.enabled`, `app.t3.week3.http.enabled` cùng grant/proof đúng. DF enable ingestion,g4-authority,confirmation,reports đúng settings classes; không dùng flag bật đơn lẻ để suy runtime đủ wiring. JPA validate, không ddl-auto create/update.

## 7. TLS/proxy/session đúng ngay từ đầu

Tạo CA/private keys/cert/truststore mới, SAN đúng service DNS và hostname browser. Mount secret read-only, ACL/chủ file phù hợp; không symlink/reparse sang trust root khác. Native→DF HTTPS; JDBC VERIFY_IDENTITY/CA/hostname/cipher đúng. Không trust-all, secure:false, tắt hostname verification hoặc dùng token trên argv/log.

Frontend HTTPS cùng origin native session; giữ Secure/HttpOnly cookie/CSRF. Vite config hiện có fallback8080, vì vậy config DEV của bạn phải set **cả API_PROXY_TARGET và API_FILE_PROXY_TARGET tới native G7**, fail-closed nếu thiếu/sai đích. Node proxy trust đúng CA, HMR đúng origin. Không chuyển cookie sang DF hoặc private API. Readiness phải thực hiện session login/CSRF/service proof thật bằng synthetic account, không principal giả/admin fallback.

## 8. Database và migration

Hai schema/volume mới hoàn toàn; intent trước create/start, ownership trước mọi SQL, UUID2 bên khác nhau. MySQL native utf8mb4_0900_ai_ci, DF utf8mb4_0900_bin; so cấp server/schema/table/column/FK V21. Không sửa SQL/Java migration/checksum/FK để né lỗi.

Native baseline:66 SQL trong `src/main/resources/db/migration/base`,3 trong `.../main`,2 trong `.../week4-t3`,3 Java V32/V40/V46 tại `src/main/java/db/migration/base`, cùng `src/main/resources/db/convergence` và `db/legacy`. Theo `G5NativeMigrationIT`/`G4FinalNativeMigrationIT`: cấu hình3 migration locations và3 Java migration đúng source. Không bật Flyway default root rồi đoán lineage. FRESH chỉ1 lần trên owned schema rỗng; expect74 success, validate PASS, migrate lần2 no-op, failed0. DF V1–V3 tương tự; không FRESH lại sau restart.

Tách migrator/app/observer SELECT và DF provisioner đúng least privilege. Không để web app mang quyền root/DDL/GRANT. Native/DF không kết nối DB nhau. Capture fingerprint binary-safe/sentinel trước/sau mỗi ca ghi cả khi lỗi; delta chỉ fixture scope đã dự kiến. Gặp sai đích/ghi ngoài scope/mất dữ liệu ngừng ghi, dừng owned workload có kiểm soát, giữ evidence; không restore/reset/drop/truncate/repair/clean/tắt FK.

## 9. Provisioning và seed synthetic thật

Tạo user/student/Mentor/org/term/case/placement/delegation/membership/verification hợp lệ với ID/password mới, không chỉ role string. Dựa input recipe `src/test/java/vn/utbridora/auth/dataflow/G4FinalNativeFixture.java` và `G5R1NativeDataflowMySqlIT.java`; phần Mock session trong tests không được thay login HTTP/browser thật.

DF tạo ROOT/2child JOURNAL và TASK với scope khớp native, source_identity ACTIVE và opaque→clientId/credentialId hiện hành. Đọc logic trong `dataflow/backend/src/test/java/vn/utbridora/dataflow/persistence/G5Scenario.java`, `ingestion/G5AuthorityScenario.java`, `G5ApplicationHarness.java`, `SyntheticAuthorityFixture.java`; factories có pin cũ nên viết target G7 mới, không sửa expected/guard để dùng target cũ.

Sinh Ed25519 keys/anchors riêng theo purpose SOURCE_OWNERSHIP,CATALOG,GATEWAY_GRANT; issuer/public key/ROOT allowlist/version floor/expiry/revoke do phía tin cậy cấu hình độc lập. Service registry credential BCrypt mới, contextMaxAge≤30s/futureSkew≤5s. Gateway chỉ005–008; builder ingestion nếu cần009–010 dùng binding riêng, không mở quyền browser. Operator/password mới trong protected local files, không chat/argv/log/Git. Không dùng verifier giả test fixture cho HTTP runtime.

Provision catalog bằng CatalogProvisioningService.execute dry-run trước apply với expectedRootVersion hiện hành, giữ audit/version/signature; operator không tự ký các purpose khác. Đọc guide G4 để tái hiện đầy đủ current grants. Renewal tường minh trên môi trường mới khi sắp hết hạn, tăng version theo contract, giữ lịch sử; không auto-extend gặp403 hoặc mượn quyền renewal G6 cũ.

Input mẫu có Git tại `dataflow/backend/src/test/resources/g4a/journal.csv`, `tasks.json`, `manifest.json`. Tạo fixture builder mới gọi RawPreparationService/IngestChunkService/quality/link thật. Ghi LOCAL_FIXTURE_BUILDER là label proof, không gọi đây là NiFi runtime hoặc giả PrincipalKind mới. Dữ liệu sau đối soát nhắm5 selected work/10 evidence; catalog có thể nhiều hơn5. Ghi actual, không ép counts bằng chèn kết quả.

Tách REHEARSAL/DEMO_INPUT/NEGATIVE scopes. DEMO_INPUT giữ input chưa CONFIRM/command/report; không dùng lại LIVE owner. PREVIEW/CONFIRM snapshot, handoff command/receipt/DRAFT/SUBMITTED/REVIEWED/revision phải sinh qua nghiệp vụ/API thật, không INSERT outputs. Seed có run ID, kiểm idempotent; đã ghi thì bảo toàn, tạo scope mới cho rehearsal khác, không xóa để ép chạy.

## 10. Nền frontend và API contract

Route `/thuc-tap/dataflow` đã có trong `web-demo/src/routing/routes.ts`, lazy module ở App.tsx. `modules/dataflow/DataflowPage.tsx` hiện chỉ shell SYNTHETIC4states, chưa backend/handlers. Route hiện không nhận query; lấy case/week từ native context có quyền, không tự thêm browser-controlled actor. Sidebar/catalog hiện không có đầy đủ workflow DataFlow; patch shared registration tối thiểu có justification/hash/regression, không thay navigation module khác.

Reuse components, Field/Notice/EmptyState/LoadingState/PagerNav/OperationToasts, api/session/CSRF/deadline, native StudentWeeklyReports/WeeklyReports, portal-foundations.css tokens brand#0b927c/override#097b69. Không thêm UI framework/global store/broad CSS override. Me/current case lấy từ native client có sẵn, không UUID suffix giả tên doanh nghiệp/Mentor.

`api.ts.errorOf` chưa parse nested DataFlow error và api<T> có success handling cho mọi2xx. Viết module-local `dataflowApi.ts` normalize nested/legacy, retain reason/fields/correlation, xử lý202 riêng, reuse getCsrf/pauseSession/requestDeadline/session lifecycle; không sửa shared API/security để né lỗi. Không auto retry mutation hoặc full reload khi lỗi.

Contract source chuẩn trong HANDOVER/04; tối thiểu phải giữ:

| API | Request thực tế | Response / xử lý |
|---|---|---|
|001 GET /api/v1/dataflow/work-preview|caseId,weekStart; view overview/evidence/report/history; cursor opaque≤256; limit1–100|overview/evidence trả versions/coverage/works/results/currentSelection/commands/snapshot history/3timestamps. report/history là report_sync events khác shape, phải limit≤20 (gateway default50 không phù hợp view này). Command phục hồi từ server.|
|002 POST /api/v1/dataflow/confirmations|caseId,weekStart,mode PREVIEW/CONFIRM,expected vector,proposal; CONFIRM có Idempotency-Key UUID và expectedProjection hiện diện (nullable decision-only)|PREVIEW200 READY/DECISION_READY; CONFIRM201 mới/200 replay CONFIRMED/DECISIONS_CONFIRMED; snapshotKind REPORT_READY/DECISION_ONLY. Không handoff decision-only.|
|003 POST /api/v1/dataflow/handoffs|caseId,weekStart,commandId,snapshotId,snapshotVersion,action CREATE/UPDATE_DRAFT,targetReportId,expectedReportVersion; key=commandId|201 CREATE/200 UPDATE,replay DELIVERED+receipt+reportUrl;202 SYNC_PENDING với committed true/null và commitOutcome/reasonCode, không fake final success.|
|004 POST /api/v1/dataflow/refresh|caseId,weekStart; refreshId,commandId,reportId,revisionNo,beforeRevisionNo optional; không cùng2 revision selectors|200/202 comparison/current/history/recovery/syncState/commitOutcome/revisionStatus; tối đa20 history, nextBeforeRevisionNo. Chỉ reconcile, không writer.|

002 vector={candidateVersion,mappingVersion,linkVersion,ruleVersion,coverageVersion,sourceVersions}; proposal.links(resultId,targetWorkId,expectedWorkVersion,reason),statusResolutions(workId,expectedWorkVersion,selectedStatus OPEN/IN_PROGRESS/DONE,reason),selectionDecisions(targetKind WORK/EVIDENCE,targetId,decision EXCLUDE/RESTORE,expectedDecisionVersion,reason),acknowledgedWarnings. Reason1–500 NFC code points; projection completedWork≤10000/difficulties≤5000/nextPlan≤5000,evidenceFileIds≤20, required text theo DTO. Dùng nguyên PREVIEW projection cho CONFIRM, không tự cắt text/chuyển source evidence thành native file.

003 CREATE target/version null; UPDATE bắt buộc linked DRAFT và version, explicit consent, ba text fields+ordered native file IDs khớp delivery/current. Không CREATE thành UPDATE tự động, không overwrite manual/SUBMITTED/REVIEWED, không submit/review trong DF. Server quản lý reservation/dispatchAttempt≤3 gồm lần đầu; browser không gửi actor/projection/attempt/version command giả.

004 current/history item={reportId,revisionNo,entityVersion,state,projection,review}; review={comment,reviewedAt}, nullable. comparison SAME_CONTENT/MODIFIED_IN_UTBRIDORA/UNVERIFIED; syncState SYNCED/SYNC_PENDING/UNVERIFIED; commitOutcome COMMITTED/NOT_COMMITTED/UNVERIFIED; revisionStatus NONE/CURRENT/NEW_REVISION_AVAILABLE. Receipt DRAFT chỉ lịch sử, review1 không gắn current2.

Session401/CSRF403 và quyền403/404 phải clear dữ liệu không còn quyền, không trả cache.400/409/422/503 giữ proposal trong phiên còn quyền;409 yêu cầu re-preview/review không silent overwrite.429 hiển thị chờ/Retry-After, không auto retry.001 GET read retry bounded khi user chọn;002 gateway đã có bounded503 retry, không thêm lớp browser retry. Timeout003 không chứng minh rollback; chỉ004 fenced proof/recovery. Explicit003 retry cùng binding/key khi004 retryEligible=true, còn quyền/TTL/lượt. TTL native receipt24h khác retention14ngày report_sync, khác receipt ingestion14ngày; không TTL toàn run.

Native submit/review/revision dùng client/controller hiện có `/api/v1/t3/reports`, `/.../{reportId}/submit`, `/reviews`, `/revisions`; đọc ReportDtos và client thật cho headers/idempotency/version. Route mở report hiện `/thuc-tap/bao-cao-danh-gia`. Không phát minh endpoint/download/raw link. Browser không005–010 trực tiếp.

**Gap đã biết:**001 chưa trả đầy đủ filename gốc/excerpt/toàn link/decision history như DF-UI-003; view=history hiện là report_sync history. Không fabricate dữ liệu, không nói raw expired khi chỉ thiếu field. C02 đang DEFERRED_BY_OWNER: làm UI/demo với locator/version/current selection/API hiện có, ghi AC còn thiếu, không tự sửa backend. Nếu cần full read enrichment trên001/005, lập CR riêng với contract/diff/proof/quyền cụ thể và chờ duyệt đúng phần ngoài scope; C02 không chặn core journey. Không yêu cầu owner gửi runtime/private fixtures để bù gap.

## 11. Triển khai5 task đúng P09

Đọc bảng đầy đủ FR/NFR/API/UI/DB/TC trong HANDOVER/05 và P09, không thay registry.

| Task | Dependency | Phần phải hoàn thiện |
|---|---|---|
|DF-G7-T001|G6-T006 +G1-T004 đã MET|Overview/evidence states/scoped refresh,3timestamps/coverage/counters, native context/tuần, table/drawer/abort/read permissions; FR012/027/029,NFR010/011/013; UI001/003/008.|
|DF-G7-T002|T001|Decision/link/resolve/exclude/RESTORE, PREVIEW/CONFIRM/handoff/feedback/recovery handlers, basic keyboard/focus; FR009–019/029,NFR010; UI002–006/008.|
|DF-G7-T003|T002|Core browser journey2sources→confirm→DRAFT→native submit/review→feedback, desktop smoke; FR020–024/029,NFR010/011/014; UI007/008; full acceptance còn NiFi/Gate A/B.|
|DF-G7-T004|T003|Keyboard/focus/accessible names/errors/contrast/zoom/two viewports; FR029,NFR011/012; UI008; TC085/086 và mapped TC khác.|
|DF-G7-T005|T004|Negative/refresh/reopen/session/revoke/two tabs/timeout regression; FR015/019/029,NFR004/008/010; UI006/008; mapped TC034/036/037/061/065/084 và các ca P09.|

Mỗi task2giờ estimate, không phải ép PASS. T004/T005 chưa xếp vào target Day09 trong lịch cũ, vẫn P0 phải làm. Giữ dependency: khi T003 full bị Gate A chặn, vẫn phát triển/test độc lập T004/T005; ghi task PARTIAL_DEPENDENCY_PENDING, không sửa cạnh hay tự nhận PASS prerequisite.

12actions gốc S12: Làm mới dữ liệu, Xem chi tiết, Link thủ công, Giải quyết mâu thuẫn, Loại khỏi báo cáo, Khôi phục lựa chọn, Xem trước, Xác nhận, Chuyển bản nháp, Mở UTBridora, Cập nhật phản hồi, Đối soát lệnh cũ. UPDATE là variant được guard của handoff, không tự sửa số12. Mọi action có handler/disabled reason/loading/error/success phù hợp; không nút chết/spinner vô hạn.

## 12. UI/UX desktop

Ba vùng: overview/context/source; evidence/reconciliation/drawer/decisions; report preview/confirmation/handoff/feedback/history. Professional, rõ tiếng Việt, reuse shell/tokens/typography. Không dashboard trang trí, khung lồng nhiều, UUID/hash/FlowFileID/raw path làm nhãn người dùng, không render HTML untrusted. URL ngoài cần allowlist/noopener, không tự mở locator thành filesystem/raw URL.

1366×768 và1920×1080 desktop; Chromium/Firefox có sẵn. Kiểm zoom100/125/150% như kỹ thuật bổ sung, table internal scroll/no page overflow; keyboard confirm flow, focus trap/Escape/return drawer, labels/errors accessible, text contrast≥4.5:1. Không làm mobile mới hoặc xóa responsive kế thừa. Error giữ form khi còn quyền; scope/logout/revoke xóa sensitive state, không khôi phục proposal dưới actor khác. Unsaved warning khi đổi tuần/route; đóng tab có thể mất proposal chưa confirm, durable command phải phục hồi từ001.

## 13. Kiểm thử thật và tự sửa lỗi

Phát triển vertical slice sớm: đúng TLS/login001 → PREVIEW/CONFIRM → CREATE thật → native report readback, sau đó UPDATE/manual/recovery/review/history; không dành cả phiên xây framework. Dùng unit/contract có sẵn và test mới cần thiết. Tách build từng backend/frontend, unit/mock, SQL, HTTP2apps/2 DB, browser và NiFi; không cộng retries/wrappers thành tests mới. Playwright mặc định 1 worker, chạy từng browser; không chạy Maven nặng cùng E2E, nhưng giữ đồng thời hai tab/hai session/cạnh tranh trong kịch bản cần kiểm. RAM_WARNING không đổi kết quả test; lỗi tài nguyên thật phải có evidence, đánh giá integrity, retry an toàn và kiểm lại ca bị ảnh hưởng. Không tự cấp Testcontainers ngoài project/cap; cấu hình tests trỏ đúng DB mới, không gọi lịch sử fixture đang pin môi trường owner.

Cho mỗi lỗi: giữ failed evidence, ca tái hiện/nguyên nhân/fix nhỏ nhất, chạy lại ca lỗi+hồi quy bị ảnh hưởng trên source cuối. Không đổi expected, bỏ assertion/test, biến lỗi thành SKIP, nới timeout vô hạn hoặc sửa policy để PASS. Với trở ngại kéo dài, checkpoint và chuyển phần độc lập có ích, không lặp cùng attempt.

Tối thiểu:12actions;400/401/403/404/409/422/429/503/202; wrongstudent/case/week/Mentor assignment; revoke/session/CSRF; duplicate-click/two tabs/same key different body; snapshot stale/decision-only; manual edit/files/order/stale DRAFT/SUBMITTED/REVIEWED; PREVIEW→CONFIRM; CREATE/UPDATE; lost ACK/DELIVERY failure/readonly refresh; actual tab close/reopen và server command; review/revision/history current không lùi. Đối chiếu P09/P11/S14/RTM, không bỏ mandatory cases chưa liệt kê ở đây.

Browser dùng login/CSRF thật, không inject principal/cookie/session SQL để kết luận E2E. Kiểm Console error, uncaught rejection, Network wrong origin/private calls/request/body/status, token/cookie redaction và screenshots. Không test mock intercept cho rồi gọi real E2E. So native/DF SQL/audit trước/sau đúng fixture, concurrent effects/cached receipts, fingerprints cả khi lỗi. Ghi zero observed duplicates/unauthorized effects chỉ trong các ca đã đo, không universal proof.

Không tự chạy NiFi/G3-R2. Gate C còn thiếu Gate A+actualNiFi thì ghi rõ; hoàn thiện tối đa UI/API và tests độc lập, không tự triển khai G9 để đóng gate.

## 14. Demo7–10 phút

Theo HANDOVER/06: student login→DataFlow overview2sources→evidence/decision→PREVIEW→CONFIRM→CREATE DRAFT→native report→UPDATE hợp lệ→student native submit→Mentor native review→student004 refresh/history→manual protection/recovery trên REHEARSAL scope riêng. File scanning chưa có CLEAN proof thì demo chính dùng evidenceFileIds rỗng, giữ native FILE_NOT_CLEAN guard. Không dùng dữ liệu LIVE/report owner hoặc chèn output expected để demo.

Chạy rehearsal trước trên máy 16 GB, ghi thời gian thực và cách lặp bằng scope mới. Build tuần tự trước demo, không mở thêm build/Maven/E2E nặng khi trình diễn 7–10 phút; thu gọn tải nền tùy chọn thuộc G7 có kiểm soát, giữ service cần cho luồng. Không hủy build đang tiến triển hoặc chuyển sang fixture chỉ vì thiếu dự toán/dưới 5% mà vẫn đáp ứng. Nếu một bước thật còn lỗi sau phương án nhẹ hơn, nêu đúng phần chạy trực tiếp/phần dùng evidence đã lọc hoặc fixture, không trình bày mock thành integration. Duy tự kiểm UI trực tiếp sau Codex tests.

## 15. Output, stop và bàn giao ngược

Giữ code DEV mới riêng, module DataFlow/test tương ứng; shared App/router/menu chỉ registration tối thiểu có justification/hash/regression. Không sửa migration/security policy/ledger/canonical writer/G4/G5 algorithms hoặc root POM chỉ để thuận bootstrap. Bất kỳ CR ngoài scope đều chỉ chuẩn bị concrete diff/contract/proof rồi xin duyệt đúng phần đó; không dừng toàn bộ phần độc lập.

Tạo/append trong `dataflow/docs/04-implementation-evidence/G7/`:

1. `G7_IMPLEMENTATION_REPORT.md`: commit/source, môi trường,5tasks/AC/status, chức năng thực, file changes/CR, actual effort nếu có, remaining.
2. `VERIFICATION.md`: matrix FR/NFR/API/UI/DB/TC→test layer→result→evidence; browser/HTTP/SQL/audit/migrations/preservation/resource proof; Gate C limits.
3. `G7_DEMO_AND_OWNER_HANDOFF.md`: setup/start/stop/renewal/fresh-vs-resume, local auth không secret, URL/proxy, demo7–10 phút, expected/fallback, source/branch/PR instructions và việc owner cần làm khi nhận.

Trong `dataflow/runtime/target/g7-duy-<run>/` tự sinh run ID, checkpoint/intent/source manifest/resource IDs, sanitized evidence; private materials có ACL/ignore, không Git. Với bước nặng, ghi số đo có sẵn/UNKNOWN, cảnh báo dự toán/5%, cap hiện hành, tiến độ, worker/tải, hành động giảm tải, lỗi thật, lần retry và kết quả. RAM_WARNING là tín hiệu riêng, không phải test FAIL hay bằng chứng duy trì dự phòng; chỉ BLOCKED_RAM khi có lỗi tài nguyên thực tế của đúng bước sau thử nhẹ hơn, vẫn tiếp tục phần độc lập. Không sửa HANDOVER/evidence lịch sử owner để giả đã đạt. Không ZIP/HTML/dump hoặc gửi data ra ngoài.

Trong phiên không tự tắt service cần cho demo chỉ vì phần trăm RAM, dự toán thiếu hoặc swap đang dùng mà còn tiến triển. Khi lỗi tài nguyên thực tế cần bảo vệ dữ liệu, chỉ dừng mềm worker/build/browser test G7 bị ảnh hưởng, không giết DB đang ghi; khôi phục/reconcile trước retry. Khi kết thúc hoặc có căn cứ xử lý lỗi đúng scope, stop mềm đúng project/container ID/PID/creation time, giữ2 DB/volume/fixtures/evidence cho demo; không down-v/prune/kill theo tên chung. Verify final fingerprints/source/diff, không secret staged, không change ngoài scope. Giữ application changes đang làm nếu BLOCKED, không rollback/reset dữ liệu để làm sạch báo cáo.

Trả lời tiếng Việt: những gì demo được/ngay và chưa được, source/runtime readiness, T001–T005/dependencies, Gate C, test từng tầng, scoped effects/preservation, resource state, CR/blockers, paths report/checkpoint và bước demo cho Duy. Báo riêng SOURCE_COMPLETE, DEV_RUNTIME_VERIFIED, UI_API_DEMO_READY, trạng thái T001–T005, G7_IMPLEMENTATION_COMPLETE, GATE_C và FULL_G7_ACCEPTANCE; không toàn dự án PASS. Runtime/demo thật không được suy từ kiểm tĩnh, fixture/mock hoặc401/403. Giữ nguyên lỗi app/OOM/integrity và ca chưa chạy; không quy một timeout thành thiếu RAM nếu thiếu bằng chứng.

Chuẩn bị PR description/base=`feature/utb-dataflow`, compare=`feature/utb-dataflow-g7-duy`, chỉ module/dev/tests/docs phù hợp; không commit/push/tạo PR cho đến Duy yêu cầu duyệt publication riêng. Đồng bộ source owner sau khi pin thông báo commit/diff, không force push/merge main/AI hoặc rebase đè công việc. Không deploy production hoặc G8/G9/G10. Dừng sau bàn giao G7 cùng các giới hạn đã ghi.
