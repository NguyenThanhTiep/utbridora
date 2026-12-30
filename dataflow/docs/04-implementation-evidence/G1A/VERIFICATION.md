# Bằng chứng kiểm tra G1A

Kết quả hiện hành nằm ở [Kiểm chứng G1A-FIX01](#kiểm-chứng-g1a-fix01--24122026).

## Kiểm tra G1A trước FIX01

Các dòng kết quả dưới đây được trích từ các lệnh đã thực hiện. Exit code được ghi riêng cho mỗi nhóm kiểm tra. Maven không có exit code vì chưa chạy.

| Kiểm tra | Lệnh hoặc thao tác đã thực hiện | Kết quả |
|---|---|---|
| Git preflight và đối chiếu cuối | `git --no-optional-locks rev-parse --show-toplevel`, `branch --show-current`, `rev-parse HEAD`, `status --porcelain=v2 --branch --untracked-files=all`, `diff --check`, `Get-FileHash` | Exit 0. Đúng worktree và branch. HEAD đầu và cuối khớp. |
| C01–C03 | Đọc lại 8 tài liệu đã sửa. Parse registry và ca P0 từ S14 trong bộ nhớ, DFS topo và truy vết hai chiều | 82 task và 100 quan hệ. 55/55 tiền đề P0, 19/19 tiền đề P1, 82/82 mã ca P0, 308 cặp truy vết hai chiều và 100 tham chiếu bổ trợ. Giữ nguyên giờ và lịch. |
| Cổng và tài nguyên | `netstat -ano -p tcp`, chỉ đếm LISTENING ở 6 cổng đề xuất. `Get-CimInstance Win32_OperatingSystem` và `[IO.DriveInfo]` | netstat exit 0, cả 6 cổng có 0 listener tại 19:18:55 +07:00. 12 logical CPU, 183.364.014.080 byte đĩa D khả dụng. RAM UNKNOWN. |
| JDK compile | `javac -encoding UTF-8 --release 21 -d dataflow/backend/target/g1a-jdk-check` với DataflowSettings.java, PreviewContracts.java, DataflowErrorResponse.java và SyntheticContractChecks.java | Exit 0. Java Temurin 21.0.11. |
| JDK synthetic checks | `java -cp dataflow/backend/target/g1a-jdk-check vn.utbridora.dataflow.SyntheticContractChecks dataflow/backend/src/test/resources/contracts/synthetic-preview-cases.csv` | Exit 0. 7 kiểm tra cấu hình và 9 fixture qua. |
| Maven/Spring Boot | `Get-Command mvn,mvn.cmd` và kiểm tra sự tồn tại của wrapper distribution và parent POM 4.1.2 trong cache của phiên này | BLOCKED. Maven không có trên PATH, wrapper distribution và parent POM đều thiếu. Spring context tests có source và còn NOT_RUN. |
| Dependencies frontend | `npm.cmd ci --offline --ignore-scripts --no-audit --no-fund --logs-max=0` trong web-demo | Exit 0. 90 gói từ cache offline. |
| Typecheck | `node node_modules/typescript/bin/tsc -p tsconfig.json --noEmit`, `node node_modules/typescript/bin/tsc -p tests/tsconfig.json` | Cả hai exit 0. Build cuối tiếp tục chạy typecheck sau thay đổi route. |
| Build frontend | `npm.cmd run build --offline --logs-max=0` | Exit 0. Typecheck app và tests, Vite build thành công. Vite báo cảnh báo kích thước chunk > 500 kB trên bundle tổng thể. |
| Unit và hồi quy | `node node_modules/@playwright/test/cli.js test --config playwright.unit.config.ts dataflow-foundation.unit.spec.ts url-routing.unit.spec.ts navigation-foundation.spec.ts` | Exit 0. 36 passed, gồm 2 ca DataFlow. |
| Browser fixture | `node --input-type=module -` nhận harness trong bộ nhớ. Bundle component thật với esbuild, nạp bằng page.setContent trong browser offline, chặn mọi request | Exit 0. Hai viewport 1366×768 và 1920×1080 qua kiểm tra tràn ngang, label, Tab/focus và cả bốn trạng thái. 0 request. |

Trích kết quả JDK:

~~~text
PASS: 7 settings checks and 9 synthetic contract fixtures
{"compile":0,"execute":0,"springContext":"NOT_RUN","databaseOrService":"NOT_RUN"}
~~~

Trích kết quả trình duyệt:

~~~text
PASS: 1366x768 no page overflow, label, keyboard focus and 4 local states
PASS: 1920x1080 no page overflow, label, keyboard focus and 4 local states
PASS: no external requests and no service used
~~~

Hai lượt unit ban đầu giúp xác định vấn đề CSS trong harness và số lượng mục điều hướng cố định. Harness SSR sau đó bundle CSS dạng rỗng trong bài test tĩnh. Route DataFlow chuyển thành trang con của màn hiện hữu, giữ nguyên các bảng điều hướng và assertion hồi quy gốc. Bài browser fixture sử dụng CSS thực của trang và token nền. Kết quả chốt là lần chạy cuối trong bảng.

Phép kiểm JDK xác nhận Java thuần và logic fixture. Spring binding runtime, session thật, DB, NiFi và các Gate A–E vẫn NOT_RUN. DF-TC-081 chỉ có bằng chứng một phần.

## Kiểm chứng G1A-FIX01 · 24/12/2026

Maven 3.9.15 chạy từ `C:\Users\Admin\.m2\wrapper\dists\apache-maven-3.9.15\0226a00282e400185496f3b60ec5a3f029cbdc6893912937d4876d57695224e1\bin\mvn.cmd`. Java là Eclipse Adoptium Temurin 21.0.11. `JAVA_HOME` chỉ đặt cho tiến trình lệnh. Cache artifact sẵn có được sao chép với `robocopy`, exit 1 cho biết đã sao chép file. Maven dùng cache, settings rỗng và output dưới `dataflow/backend/target/`. Hai tham số `-s` và `-gs` chọn file settings riêng của phép kiểm. Không cần tải artifact.

Lệnh Maven chạy từ `dataflow/backend/`. Biến PowerShell bên dưới chỉ đường dẫn tuyệt đối xác định trong phiên kiểm chứng.

~~~powershell
$maven = 'C:\Users\Admin\.m2\wrapper\dists\apache-maven-3.9.15\0226a00282e400185496f3b60ec5a3f029cbdc6893912937d4876d57695224e1\bin\mvn.cmd'
$private = (Resolve-Path -LiteralPath 'target/g1a-fix01-maven').Path
$settings = Join-Path $private 'settings.xml'
$repo = Join-Path $private 'repository'
& $maven -B -ntp -o -s $settings -gs $settings "-Dmaven.repo.local=$repo" -Dstyle.color=never -f pom.xml verify
~~~

| Kiểm tra | Kết quả |
|---|---|
| Maven offline ban đầu | Exit 0. Biên dịch 5 source và 3 test source với release 21. Chạy 4 test ban đầu. |
| Maven offline sau bổ sung coverage | Exit 0 lúc 19:54:27 +07:00. Biên dịch lại test, chạy Surefire 3.5.6 và repackage JAR bằng plugin Spring Boot 4.1.2. |
| Artifact đã resolve | Parent Spring Boot 4.1.2, Web MVC starter và test starter của POM, cùng compiler, Surefire, JAR và Spring Boot plugin. JAR đóng gói có Spring Boot, Boot WebMVC và Boot Tomcat 4.1.2, Spring WebMVC 7.0.10 và Tomcat Embed Core 11.0.27. |
| Spring context hợp lệ | 2 cấu hình `local-demo` đi qua `application.properties` và `@ConfigurationProperties`. Cổng backend 18089/18099, origin tương ứng `http://127.0.0.1:18088` / `http://127.0.0.1:18098`. Không có bean `DataSource`. |
| Spring context từ chối cấu hình | Với mỗi biến `DF_RUNTIME_MODE`, `DF_HTTP_PORT`, `UTB_DF_ORIGIN`, context từ chối một ca thiếu và một ca sai. Assertions kiểm tra lý do từ chối cho đúng biến. Sáu cảnh báo refresh tương ứng các ca âm dự kiến. |
| Loopback và port | Bean customizer từ Spring context áp dụng lên `TomcatServletWebServerFactory` thật, ghi đè địa chỉ `0.0.0.0` và cổng 8088 đặt trước bằng `127.0.0.1` và cổng DataFlow hợp lệ. Phép kiểm dừng tại cấu hình factory, chưa mở socket. |
| JDK độc lập | `javac -encoding UTF-8 --release 21` biên dịch bốn source Java thuần vào `target/g1a-fix01-jdk`, exit 0. `SyntheticContractChecks` chạy trên CSV fixture, exit 0. |
| Cổng DataFlow | `netstat -ano -p tcp`, exit 0. Không thấy listener tại 15173, 18088, 18089, 18098, 18099, 18443, 13308 và 13309 lúc 19:52:58 +07:00. |

Đã đọc hai báo cáo XML trong `dataflow/backend/target/surefire-reports/` sinh lúc 19:54:25 +07:00. Exit code 0 áp dụng cho lượt Maven chứa cả hai lớp.

| Lớp kiểm thử | Tests run | Failures | Errors | Skipped |
|---|---:|---:|---:|---:|
| `DataflowBootstrapTest` | 8 | 0 | 0 | 0 |
| `SyntheticPreviewContractTest` | 1 | 0 | 0 | 0 |
| **Tổng** | **9** | **0** | **0** | **0** |

~~~text
BUILD SUCCESS
MAVEN_VERIFY_EXIT=0
JAVAC_EXIT=0
PASS: 7 settings checks and 9 synthetic contract fixtures
JAVA_FIXTURE_EXIT=0
~~~

Đối chiếu đầu và cuối bằng Git chỉ đọc và SHA-256. Root, branch và HEAD khớp, `git diff --check` exit 0. Trong 59 file được băm, thay đổi thuộc test bootstrap và hai báo cáo G1A. Root POM, file dùng chung, 19 đặc tả, 15 tài liệu kế hoạch, hai ZIP và HTML lộ trình khớp hash. Git status giữ nguyên các mục kế thừa. Toàn bộ thao tác giới hạn trong DataFlow, dùng Maven offline và context test cục bộ. Không truy cập worktree AI, dịch vụ nghiệp vụ, Docker, database hay NiFi.

G1A **PASS** theo phạm vi trên. Test factory xác nhận cấu hình loopback, còn TCP bind thực tế chưa được đo. Gate 0 **PARTIAL**, Gate A–E **NOT_RUN** và DF-TC-081 vẫn có bằng chứng một phần.
