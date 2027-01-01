# G7 — Docker DEV, database và provisioning độc lập

Baseline source: `dbb2a25bc19566de1436e6234ac61e0c36734a6f`. Trạng thái **DESIGN_PROPOSED; DOCKER_NOT_IMPLEMENTED**. Đây là công việc tương lai trên máy Duy; không phải lệnh resume G6 của chủ dự án.

## Khuyến nghị phương án B

| Tiêu chí | A — Chủ dự án xây Docker DEV | B — Codex của Duy xây từ Git/hồ sơ |
|---|---|---|
| Chuẩn bị phía chủ dự án | Thêm code/config/runtime validation ngoài PRE01 | Duyệt/publish10 tài liệu và giao source đã có |
| Thời gian packaging | Ước lượng6–12 giờ kỹ thuật cần xác minh, cộng bàn giao | Duy dự trù6–12 giờ bootstrap/TLS/fixture; không đổi giờ P09 |
| Đồng bộ | Tốt nếu thử trên máy mới; chỉ thử máy chủ chưa đủ | Cùng commit/lockfiles, evidence trực tiếp máy đích |
| RAM | Chủ dự án phải thêm workload kiểm chứng | Duy đo máy mình; đổi người chạy không giảm nhu cầu RAM |
| Portable | Rủi ro mang paths/UUID máy hiện hữu | Relative paths, fresh identities, Compose DNS |
| Bảo trì/demo | Chủ dự án gánh công cụ mới | Duy sở hữu runbook và DEV environment |
| API thật | Có thể nếu đủ2 backend/2 DB | Tương đương; fixture UI không thay integration |
| Dữ liệu | Dễ nhầm volume hiện hữu khi chuẩn bị | Không chuyển DB/volume cũ; giảm nhầm đích |
| Phụ thuộc máy chủ | Cao hơn khi phải quay lại sửa bootstrap | Source và quy trình tái tạo có trong Git/hồ sơ |

**G7-PRE-C01=USER_CONFIRMED_OPTION_B:** chủ dự án đã duyệt Duy tự xây Docker DEV độc lập, gồm entrypoint/datasource DEV riêng có guard như mô tả; không xin duyệt lại C01. Packaging vẫn chưa được nghiệm thu và không nằm sẵn trong10giờ task G7 của P09. Ghi actual riêng, không sửa registry/estimate. C02 tạm hoãn: dùng API hiện có, không tự enrichment backend; thay shared security/ledger/schema/domain vẫn cần CR riêng.

## Runtime hiện hữu đã khảo sát

| Thành phần | Sự thật / giới hạn |
|---|---|
| Hai MySQL | Docker, hiện stopped,1GiB/CPU1 mỗi bên; tag mysql:8.4; digest `mysql@sha256:c831a0f11348d402b43d77453e17d770be2eef356615a2823fe0f5a0d6c8b9af` |
| Native/DF web | Java host Windows, HTTPS19361/19362; launcher opt-in ngoài Git |
| DB publish / TLS relay | Native13361/13363, DF13362/13364; Node relay truyền nguyên byte TLS qua đúng Docker exec ID |
| Network/volume | Internal network và2 volume riêng G6 giữ nguyên. Chỉ nhận diện qua [handoff lịch sử](../../G6/G6_FINAL_R1_DEMO_AND_G7_HANDOFF.md), không dùng trên máy Duy. |
| JDK/Maven | Source Java21, hai POM Spring Boot4.1.2; wrapper3.9.15. R1 báo JDK21.0.11.10; PRE01 không chạy JVM/build. |
| Node/npm | Host đọc trực tiếp24.16.0/11.13.0; lockfile React19.3.1, TS5.9.3, Vite7.3.7, Playwright1.64.1 |
| Docker/MySQL | Engine29.5.3 từ metadata; MySQL patch chính xác NOT_INSPECTED, không suy patch từ tag8.4 |
| Migration | Native71 SQL+3 Java cùng convergence resources; R1 ghi74 migration, cao nhấtV75,245 tables. DF V1–V3,12 bảng kể cả history theo R1. |
| Isolation | Launcher loại bootstrap/outbound/scheduling và JDBC session cleanup trước bean init; default JAR chưa được chứng minh tương đương |
| Trust | HTTPS apps, JDBC VERIFY_IDENTITY, CA/PKCS12, Ed25519 purpose anchors, BCrypt service/operator verifier |

Host relay giải quyết giới hạn Docker Windows trong G6; không phải business dependency bắt buộc cho Compose service DNS.

Root `.dockerignore` hiện loại `web-demo`, còn `web-demo/Dockerfile` build release Nginx/proxy `backend:8080`, không hot-reload Vite. Cần Dockerfile/context DEV riêng. Dùng context allowlist hoặc Dockerfile-specific ignore, loại `.git`, mọi `**/target/**`, private credentials, raw/backups/logs/cache và `.env` thật; không dựa vào Git ignore để bảo vệ Docker context. Secret chỉ mount lúc runtime, không COPY/ARG/layer. Có thể kiểm bằng canary synthetic không bí mật.

Mốc renewal G6 được báo cáo là 31/12/2026 23:00 UTC; thời điểm kiểm PRE01 01/01/2027 01:48 UTC đã qua mốc đó. Không đọc private config để khẳng định có renewal mới; không renew owner. Duy tạo trust/credentials mới với thời hạn riêng.

## Topology5 service đề xuất

```mermaid
flowchart LR
    B[Browser HTTPS cùng origin] --> F[Vite DEV G7]
    F -->|API và file HTTPS| N[Native và Gateway]
    N -->|JDBC TLS| MN[(MySQL Native mới)]
    N -->|HTTPS service auth và proof| D[DataFlow Backend]
    D -->|JDBC TLS| MD[(MySQL DataFlow mới)]
```

Service names: `frontend`, `native`, `dataflow`, `native-db`, `dataflow-db`. Project `utb-dataflow-g7-duy` hoặc suffix riêng khi trùng. Không external network/volume. Host chỉ publish frontend127.0.0.1:19460 nếu trống; native19461/DF19462 là cổng **nội bộ đề xuất**, không phải binding production đã duyệt. DB không publish thường trực. Không dùng host8080.

Tách network: edge chỉ frontend; gateway-hop frontend/native/DF; native-data native/native-db; df-data DF/dataflow-db. Mạng dữ liệu internal, không đọc chéo DB. Egress chỉ ở bước chuẩn bị dependencies cần thiết; ứng dụng không gọi provider/email/webhook thật.

Có owner/run labels, persistent volumes, bounded healthchecks, dependency healthy và graceful stop. TLS listener/liveness không đồng nghĩa readiness nghiệp vụ. Kiểm DB UUID/schema/migration/TLS/current grant và request hợp lệ riêng;401/403 chỉ là negative boundary proof. Không thêm API nghiệp vụ thứ11 để healthcheck. Migration/provisioning dùng chế độ CLI trong owned images/services; không cần daemon thứ6. Không thêm NiFi trong G7.

## Bootstrap không portable: bắt buộc xử lý trước runtime

1. `DataflowApplication.LoopbackBinding` buộc127.0.0.1; `DataflowSettings` chỉ cho18089/18099 và2 origin loopback. Chỉ đổi `server.address` không thắng customizer.
2. `DataflowDatabaseTarget` và provisioning production pin127.0.0.1:13308/13318, schema/UUID. Chỉ đổi DB_URL sang service DNS sẽ thất bại.

Hướng DEV: entrypoint/configuration và datasource adapter **riêng DEV**, không sửa các lớp/policy production. Theo cấu trúc launcher R1, scan thật `security`, `ingestion`, `confirmation`, `reports`; cung cấp một DataSource/JdbcTemplate/transaction manager đúng DB mới. Không scan `DataflowApplication` vô tình bật LoopbackBinding; không thiếu ReportSyncConfiguration/CR004 reader. `dataflow.database.enabled=false` chỉ hợp lệ khi adapter DEV thay thế đã pin owner/UUID/schema/account/TLS và có negative tests, không phải chạy bỏ guard.

DEV listener0.0.0.0 chỉ trong private container, host publish loopback. DEV datasource nhận service DNS nhưng kiểm ownership, UUID sau initialization, least privilege, TLS CA/hostname/cipher và target trước ghi. Profile/launcher DEV không được tự bật trong production artifact. Nếu bắt buộc thay shared security/ledger/schema/domain, chặn boundary đó và xin CR. Phương án DEV riêng này thuộc C01 đã duyệt trong [owner checklist](07_G7_OWNER_CHECKLIST.md); chỉ thay đổi vượt phạm vi đó mới cần CR, không xin duyệt lại chính phương án B.

## TLS, proxy, session

### Filesystem authority và dữ liệu bền vững

Năm container vẫn cần nhiều named volume/secret mounts riêng, không chỉ hai DB volumes. Code `DataflowG5GatewayBoundary.publish`, `DataflowG6Boundary` và native G4 publisher phát signed proof ra filesystem, không gửi toàn proof qua một API mới. Nếu hai backend không thấy đúng exchange/document paths, service auth hợp lệ vẫn thất bại. Duy phải map publisher/exchange và DF document resolver theo source, giữ atomic publish và request correlation, không thay bằng thư mục key/trust-all.

| Vùng G7 mới | Quyền / persistence |
|---|---|
| Native DB / DF DB | Hai volume tách biệt, chỉ DB đúng bên được gắn |
| Signed authority exchange | Native publisher ghi, DF đọc các public envelopes; G4/G5/G6 path/correlation phải khớp resolver. Không private signing key trong vùng trao đổi. |
| Source/catalog input và operator policy | Do quy trình quản trị fixture G7 tạo; đúng issuer/purpose/signature/version; không browser/raw ghi vào |
| Authority high-water state / archive | DF service-owned, bền sau restart, tách input và raw; theo G4AuthorityConfiguration, không reset version floor để nhận lại gói cũ |
| DF immutable raw | Owner marker mới, dữ liệu input riêng Duy; bền để trace, không browser direct download |
| Native attachment store | Volume riêng nếu test file; không sửa verdict CLEAN, không chia sẻ raw DF |
| Private keys/CA/credential files | Protected mounts theo từng app/issuer, sinh lần đầu có intent; restart dùng lại, không tự regenerate làm sai anchor/binding |

Đối chiếu đường dẫn tuyệt đối **trong container** với toRealPath/NOFOLLOW guards; không dùng path máy owner. Fixture CLI có thể ghi input/catalog theo quyền được cấp nhưng không trở thành web service có quyền rộng. Kiểm restart giữ DB UUID, authority high-water, signature trust và raw owner.

- Sinh CA mới; cert SAN cho native/dataflow/DB service names và hostname browser đã chọn. Private key ngoài Git/image layers, mounts read-only, ACL đúng user chạy.
- Vite frontend HTTPS cùng origin; giữ Secure/HttpOnly cookie và CSRF native. Tin CA local theo cơ chế của máy Duy, không trust-all/secure:false/tắt hostname verification/tắt TLS verification toàn Node.
- Vite config DEV riêng phải set **cả** `API_PROXY_TARGET=https://native:19461` và `API_FILE_PROXY_TARGET` cùng native, fail-closed khi thiếu/sai đích. CA của Node proxy phải được cấu hình; không fallback8080 hoặc host.docker.internal.
- Native→DF dùng credential/proof; browser cookie chỉ đi native. Hot reload Vite bind nội bộ/HMR đúng HTTPS hostname; CLI dev mặc định hiện bind127.0.0.1 nên cần config container riêng.

## Migration và fixture mới

| Bước | Quy trình / bằng chứng Duy phải tạo |
|---|---|
| Intent | Run ID, image digest máy Duy, port trống, owner,2 volume/schema mới rỗng; ghi UUID mới sau initialize |
| Charset | Native server/schema/table/column utf8mb4_0900_ai_ci; DF utf8mb4_0900_bin; đối chiếu FK V21. Không đổi migration/tắt FK. |
| Native | Giữ 71 SQL+3 Java, db/convergence và db/legacy. Theo G5NativeMigrationIT/G4FinalNativeMigrationIT: 66 SQL ở db/migration/base, 3 ở main, 2 ở week4-t3; đúng ba locations và Java migrations V32/V40/V46. FRESH đúng 1 lần trên mới rỗng; validate PASS; migrate lần 2 no-op; failed0. |
| DataFlow | V1/V2/V3 đúng checksum; migrator/app/observer/provisioner tách biệt. Observer SELECT, app không DDL/GRANT/catalog write trái policy. |
| Native identity | User/student/Mentor/org/term/placement/case/membership/verification/delegation synthetic hợp lệ, ID mới và thời gian còn hạn. Theo H15; không chỉ gắn role để bỏ qua chain. |
| DF scope | ROOT/subject/case/term/school/enterprise/week khớp native, JOURNAL CSV và TASK JSON, identity/opaque binding mới |
| Authority | Ed25519 SOURCE_OWNERSHIP/CATALOG/GATEWAY_GRANT riêng; public anchors cài độc lập, ROOTs/version floor/UTC expiry/revoke; operator policy/BCrypt riêng |
| Catalog | `CatalogProvisioningService.execute(operator,password,scope,false,expectedRootVersion)` rồi apply=true sau kiểm dry-run; audit phải do service thật tạo |
| Inputs | Mẫu g4a/journal.csv, tasks.json, manifest.json trong Git; lấy logic G5Scenario/G5AuthorityScenario/G5ApplicationHarness, ký đúng binding mới; gọi RawPreparationService/IngestChunkService và quality/link thật |
| Outputs | PREVIEW→CONFIRM qua service/API thật; command/receipt/report/submit/review/revision không seed sẵn. Factory không được trở thành web auth bypass. |

Golden nhắm5 công việc được chọn/10 minh chứng sau đối soát; không ép catalog/raw chỉ có5. Mẫu có thêm work/conflict; ghi actual counts và công thức đếm. Fixture builder gọi service thật vẫn **không phải NiFi runtime**. G5 test targets chứa pin riêng: viết target/launcher G7 mới, không sửa expected hoặc dùng factory quyền rộng làm application runtime.

Tách UI fixture/mock, API integration, REHEARSAL, DEMO_INPUT và NEGATIVE. DEMO_INPUT chỉ có input chưa CONFIRM/command/report. Các bộ không dùng chung scope. Seed có run/scope và trạng thái idempotent; đã có report thì tạo scope mới cho lượt rehearsal, giữ lịch sử. Week là thứ Hai theo case/term; không đổi đồng hồ máy để giả hạn.

## Credentials/renewal máy Duy

Tạo mới Gateway credential/token file, issuer keys, CA/leaf/truststore, operator, ownership/catalog lease và synthetic logins. Gateway chỉ005–008; builder ingestion nếu cần009–010 phải dùng principal/binding riêng. Giữ contextMaxAge≤30s/futureSkew≤5s, current grants mỗi request/replay. Không dùng verifier giả trong factory cho HTTP runtime.

Secret đọc từ protected file/stdin, không argv/log/chat/Git. Renew là thao tác quản trị tường minh: kiểm binding, tăng version theo contract, dry-run/apply catalog khi cần, giữ audit/history. Không auto-extend khi403. Quyền gia hạn G6 cũ đến06:00VN01/01/2027 không áp dụng cho Duy và không được mặc định còn hạn.

## RAM, start/stop, persistence — R2 hiện hành cho máy Duy

Các cap ứng viên trong thiết kế ban đầu chưa phải số đo runtime: DB 1 GiB×2 + native 1.536 MiB + DF 1.024 MiB + Vite 768 MiB = 5.376 MiB. Không dùng tổng này làm điều kiện bắt buộc còn đủ RAM trước start. Nếu môi trường DEV đã được cấu hình, giữ nguyên heap/cap hiện có, không tự đổi để xử lý thiếu dự toán.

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

Sau restart vẫn validate/no-op và kiểm UUID/fingerprint/sentinel, không FRESH lại DB có dữ liệu. Khi kết thúc hoặc cần xử lý lỗi thật, stop mềm đúng workload/project sở hữu, giữ volume/schema/fixtures/evidence; không prune/down-v/reset. Codex Duy ghi và kiểm lệnh trên máy mình; tài liệu R2 chưa chứng minh startup hoặc demo đã chạy.

Đọc tiếp: [manifest](03_G7_TRANSFER_MANIFEST.md), [API](04_G7_API_AND_UI_CONTRACT.md), [demo](06_G7_DEMO_SCENARIO.md), [prompt](G7_CODEX_PROMPT_DEV_DUY.md).
