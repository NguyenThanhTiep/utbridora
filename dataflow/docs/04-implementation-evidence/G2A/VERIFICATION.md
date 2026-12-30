# Bằng chứng kiểm chứng G2A

24/12/2026 (+07:00), worktree `utbridora-dataflow`, branch `feature/utb-dataflow`, HEAD `e5b2cc25ab62a050882fee15291412c9a5ab6f0f`. [Báo cáo G2A](G2A_SERVICE_AUTHENTICATION_AND_SCOPE_REPORT.md).

## Preflight và bộ nhớ

Git chỉ đọc bằng `git --no-optional-locks rev-parse --show-toplevel`, `branch --show-current`, `rev-parse HEAD`, `status --porcelain=v2 --branch --untracked-files=all`. Root, branch, HEAD đạt, exit 0. SHA-256 114 file gồm thay đổi kế thừa và file dùng chung, kiểm đường dẫn qua `Get-Item` và cờ ReparsePoint cho các cây đích/cache. CPU 12 logical. RAM tổng 16.849.293.312 byte. D: trống hơn 181,9 GB tại các lần đo build.

| Mẫu RAM host (GlobalMemoryStatusEx) | Khả dụng | MemoryLoad |
|---|---:|---:|
| 20:55:14 preflight | 1.058.910.208 byte | 93% |
| 21:05:28 trước backend | 2.002.722.816 byte | 88% |
| 21:06:59 trước root test | 2.570.801.152 byte | 84% |
| 21:08:41 trước backend final | 2.627.215.360 byte | 84% |

Chạy test module theo thứ tự, dùng Maven JVM đơn và `-DforkCount=0`. Heap 256 MiB cho DataFlow, 384 MiB cho root test. Context kiểm thử servlet mô phỏng xử lý request trong bộ nhớ. Điều kiện NFR-009 của demo runtime vẫn chưa được đo. Toolchain Temurin 21.0.11, Maven 3.9.15, Spring Boot 4.1.2 và Spring Security 7.1.2. Artifact có trong cache riêng DataFlow từ G1A-FIX01.

## Lệnh và exit code

Executable Maven lấy từ `C:\Users\Admin\.m2\wrapper\dists\apache-maven-3.9.15\0226a00282e400185496f3b60ec5a3f029cbdc6893912937d4876d57695224e1\bin\mvn.cmd`. Biến `JAVA_HOME` và Maven JVM options chỉ đặt cho tiến trình. Settings rỗng và local repo trỏ tới thư mục `dataflow/backend/target/g1a-fix01-maven`. Maven hoạt động offline trong cả hai module.

~~~powershell
$maven = 'C:\Users\Admin\.m2\wrapper\dists\apache-maven-3.9.15\0226a00282e400185496f3b60ec5a3f029cbdc6893912937d4876d57695224e1\bin\mvn.cmd'
$build = (Resolve-Path -LiteralPath 'dataflow/backend/target/g1a-fix01-maven').Path
$settings = Join-Path $build 'settings.xml'
$repo = Join-Path $build 'repository'
$mavenArgs = @('-B','-ntp','-o','-s',$settings,'-gs',$settings,"-Dmaven.repo.local=$repo",'-Dstyle.color=never','-DforkCount=0')
$commonJvm = '-XX:MaxMetaspaceSize=192m -XX:ReservedCodeCacheSize=48m -XX:ActiveProcessorCount=2 -XX:+UseSerialGC -Xss512k'
$env:MAVEN_OPTS = "-Xms32m -Xmx256m $commonJvm"
Push-Location -LiteralPath 'dataflow/backend'
& $maven @mavenArgs -f pom.xml verify
& java.exe -Xmx64m -XX:+UseSerialGC -cp 'target/classes;target/test-classes' vn.utbridora.dataflow.SyntheticContractChecks src/test/resources/contracts/synthetic-preview-cases.csv
Pop-Location
$agent = (Resolve-Path -LiteralPath (Join-Path $repo 'org/mockito/mockito-core/5.23.0/mockito-core-5.23.0.jar')).Path
$env:MAVEN_OPTS = "-Xms32m -Xmx384m $commonJvm -javaagent:$agent"
& $maven @mavenArgs -Dtest=DataflowScopeAdapterTest -DskipITs=true test
~~~

| Lượt | Kỳ vọng | Actual / exit |
|---|---|---|
| Backend verify đầu tiên | Compile độc lập và chạy security + G1A | 48 bài, exit 0, kết thúc 21:06:41. |
| Native root test | Compile ứng dụng và test sources, chỉ chạy lớp G2A được chọn | Biên dịch 626 source và 237 test source, chạy đúng `DataflowScopeAdapterTest` 19 ca, exit 0, kết thúc 21:07:57. Dừng ở lifecycle `test`, Failsafe không chạy. |
| Backend verify khi tăng kiểm tra authorization | Kiểm tra thêm target tại AuthorizationManager | Exit 1 ở compile vì tên lambda trùng biến tham số. Đã đổi tên và chạy lại đầy đủ. |
| Backend verify cuối | Compile, chạy test và repackage module | 49 bài, exit 0, kết thúc 21:09:49. |
| Java G1A | Kiểm lại 7 settings checks và 9 fixture synthetic | 7 + 9 đạt, exit 0. |

## Kết quả kiểm thử

Đã đọc các thuộc tính đếm trong Surefire XML. Exit code áp dụng cho lệnh chứa lớp test tương ứng.

| Suite | Tests run | Failures | Errors | Skipped | Phạm vi |
|---|---:|---:|---:|---:|---|
| `DataflowServiceSecurityTest` | 40 | 0 | 0 | 0 | Unit/contract filter, hai mock servlet context chạy Spring Security chain thật. |
| `DataflowBootstrapTest` | 8 | 0 | 0 | 0 | Hồi quy cấu hình fail-closed và loopback factory G1A. |
| `SyntheticPreviewContractTest` | 1 | 0 | 0 | 0 | Kiểm 9 fixture G1A. |
| `DataflowScopeAdapterTest` | 19 | 0 | 0 | 0 | Unit/contract native session, actor, current case/placement authority và CSRF. |
| **Tổng** | **68** | **0** | **0** | **0** | Hai lượt Maven cuối, thêm harness Java riêng. |

Surefire XML module nằm dưới `dataflow/backend/target/surefire-reports/`, root XML dưới `target/surefire-reports/`. Các output build nằm trong Git ignore. Cảnh báo Surefire về test in-process được chấp nhận để hạn chế bộ nhớ. Sáu cảnh báo binding của G1A tương ứng kiểm thử âm cấu hình.

| Test root | Expected | Actual G2A | Full root |
|---|---|---|---|
| DF-TC-038 | Actor từ phiên native, chỉ scope của actor | Native session repository cung cấp actor. Header subject/role/school/enterprise giả bị bỏ qua. | PARTIAL, browser và gateway runtime NOT_RUN |
| DF-TC-039 | Chặn case/org/term/assignment/week ngoài scope | Case B bị hidden 404 trước đọc placement. Mismatch term, school, enterprise, assignment, week và request query bị từ chối theo từng boundary. | PARTIAL, scoped DB/audit và API thật NOT_RUN |
| DF-TC-040 | POST thiếu/sai CSRF và session mất hiệu lực không qua guard | Native CSRF filter/repository từ chối POST trước adapter. Adapter chặn session mất, không có auth, idle, lock, disable và securityVersion cũ. | PARTIAL, browser logout/POST thật NOT_RUN |
| DF-TC-050 | Identity ngoài scope không được gán hoặc làm lộ dữ liệu | So stable UUID. Trùng tên/hint và identity khác bị từ chối. Missing provider và provider exception đóng quyền. | PARTIAL, ingested occurrence/row redaction NOT_RUN |
| DF-TC-051 | Credential và operation đúng, hết hạn/revoke/cross-principal bị chặn | Bao phủ cả 6 route, operation subset, duplicate/malformed headers, freshness, TLS requirement, key mới và key cũ, NiFi connection và unsupported routes. | PARTIAL, provisioning thật, runtime TLS và receipt DB NOT_RUN |

Canary test xác nhận handler/receipt path không được gọi khi deny, và grant provider chưa được gọi khi authentication/method/route/scope tĩnh sai. Provider error chỉ có một lần gọi, lỗi sanitized, `retryable=false`. Scope unit test xác nhận không gọi port placement khi case thuộc sinh viên khác và không trả nội dung của actor khác. Đây là bằng chứng unit/contract, không phải kiểm tra DB effect thực.

## Đối chiếu an toàn và file thay đổi

| Thay đổi | File |
|---|---|
| MODIFY | `dataflow/backend/pom.xml`, một dependency starter security theo BOM. |
| CREATE | Package `dataflow/backend/src/main/java/vn/utbridora/dataflow/security/` gồm `DataflowServiceSecurity`, `ServiceCredentialAuthentication`, `ServiceRequestFilter`, `ServiceOperation`, `ServiceSecurityProperties`, `CurrentServiceGrants`. |
| CREATE | `src/main/java/vn/utbridora/auth/dataflow/DataflowScopeAdapter.java`. |
| CREATE | `dataflow/backend/src/test/java/vn/utbridora/dataflow/security/DataflowServiceSecurityTest.java` và `src/test/java/vn/utbridora/auth/dataflow/DataflowScopeAdapterTest.java`. |
| CREATE | Hai tài liệu evidence G2A. |

Đối chiếu Git root, branch, HEAD, status và SHA-256. `git diff --check` và `git diff --cached --check` exit 0. Trong 114 file preflight chỉ module POM đổi hash. Root POM, native SecurityConfig, frontend, producer, Compose, 19 đặc tả, 15 kế hoạch, hai ZIP và HTML lộ trình đã đối chiếu. Các mục kế thừa được giữ trong Git status.

AI worktree access, AI container mutation, Docker restart/rebuild, live business API calls, MySQL runtime access và Git mutation đều bằng 0 trong phiên G2A. Số lần khởi động NiFi hoặc native app bằng 0.
