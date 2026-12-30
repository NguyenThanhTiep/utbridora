# Báo cáo G1A · Foundation và cách ly workspace

**G1A: PASS trong phạm vi G1A, sau G1A-FIX01 ngày 24/12/2026.** Maven offline, Spring context và cấu hình web server factory đạt kiểm tra. Gate 0 vẫn PARTIAL. Xem [kết quả G1A-FIX01](#cập-nhật-g1a-fix01--24122026).

## Kết quả lịch sử trước G1A-FIX01

**G1A: PARTIAL.** Đã hoàn thành C01–C03, kiểm kê tài nguyên, triển khai module backend độc lập, hợp đồng mẫu và khung giao diện. Java thuần, fixture và frontend đã có kết quả kiểm thử. Maven và Spring context còn thiếu điều kiện chạy.

## Quyền triển khai và preflight

Chủ dự án xác nhận ngày 24/12/2026 cho C01–C03 và DF-G1-T001–004. Giữ DF-DEC-001–012, ARCH-B2 + AUTH-D, P0/P1/P2 và target 10 ngày × 10 giờ. G1A chỉ có mẫu synthetic và fixture chạy cách ly.

| Kiểm tra | Kết quả |
|---|---|
| Workspace | D:/HKDN-TTTV-UTH/UTBridora_SourceCode/utbridora-dataflow |
| Branch | feature/utb-dataflow |
| HEAD lịch sử, đầu và cuối | e5b2cc25ab62a050882fee15291412c9a5ab6f0f |
| Preflight Git | Không có thay đổi tracked, 76 file untracked kế thừa. |
| Quy tắc và đường dẫn | Đã kiểm AGENTS.md áp dụng và path/reparse point. Đối chiếu hash trước khi ghi tài liệu và file dùng chung. |
| Baseline G0.4C | PASS_STATIC_WITH_RECORDED_LIMITATIONS. Báo cáo phản biện dùng snapshot trước C01–C03. |

## Xử lý phản biện C01–C03

| Mã | Trạng thái | Kết quả kiểm tra tĩnh |
|---|---|---|
| C01 | PASS | Thêm DF-G2-T008 vào DF-G9-T003. T008 vẫn chờ T007. DF-G10-T004 bao phủ 55/55 task P0 trước nó. Hồ sơ demo sớm có tiêu chí riêng với nghiệm thu Gate A, C, E. |
| C02 | PASS | Đủ 82/82 ca P0 được tham chiếu trực tiếp. Gắn DF-TC-075–088 vào Tests / evidence và có bảng chủ sở hữu bằng chứng. DF-TC-081 mới có bằng chứng G1A một phần. DF-TC-086 đầy đủ vẫn thuộc DF-G7-T004. |
| C03 | PASS | Bốn nhánh P1 có cùng DF-G7-T003 và DF-G9-T001, đồng thời phải đạt Gate C và điều kiện riêng. T019 gom T006, T009, T014, T018. T020 bao phủ 19/19 task P1 trước nó. DOCX kiểm kết xuất ở T018. |

Sắp xếp topo đủ 82 task và 100 cạnh. Đối chiếu 308 cặp truy vết theo priority hai chiều. Loại riêng 100 tham chiếu bổ trợ P1 khỏi phép đếm. Giữ 44 yêu cầu P0, 108 test roots và 187 core variants. 19 đặc tả so với ZIP checkpoint vẫn khớp từng SHA-256, gồm S14. Giờ P0/P1/dự phòng vẫn 111/41/12. Lịch 100 giờ và backlog 64 giờ giữ nguyên.

## Kết quả T001–T004

| Task ID | Acceptance criteria | Implementation status | Test status | Expected result | Actual result | Evidence path | Limitations / Remaining work |
|---|---|---|---|---|---|---|---|
| DF-G1-T001 | Đúng workspace và branch, kiểm kê đầy đủ, tách ownership, ghi điều cần kiểm runtime | PASS trong phạm vi kiểm kê G1A | PASS kiểm tra workspace và cổng | Tài nguyên có phạm vi, trạng thái và giới hạn rõ | Đủ 6 cổng. Không thấy listener tại lúc đo. CPU và đĩa đo được. Tên dự kiến được ghi riêng | [Kiểm kê tài nguyên](../../../runtime/isolation-plan.md) | RAM UNKNOWN. Schema, network, volume và quyền thực tế cần kiểm khi có quyền runtime |
| DF-G1-T002 | Maven module độc lập, typed configuration, fail closed, kiểm context hợp lệ và từ chối config sai | PARTIAL | PASS 7 kiểm tra Java thuần. Maven/Spring BLOCKED | Compile/test đầy đủ và bootstrap không dịch vụ ngoài | POM độc lập Boot 4.1.2/Java 21. Giá trị loopback đã qua kiểm tra. Chưa chạy Spring binding hoặc bootstrap | [Bằng chứng thực thi](VERIFICATION.md) | Thiếu Maven, wrapper distribution cục bộ và parent POM 4.1.2 trong cache. Cần môi trường build có sẵn tool và artifact |
| DF-G1-T003 | DTO cho overview, fixture đúng/sai scope, hiệu ứng trong bộ nhớ | PASS trong phạm vi synthetic | PASS 9 fixture | Đúng case/actor/service mới nhận dữ liệu mẫu, sai bị từ chối | Biên dịch DTO và chạy 9 kịch bản hợp lệ, sai student/case/company/assignment/service, rỗng, chưa xác minh và sai tuần | [Bằng chứng thực thi](VERIFICATION.md) | Scope check nằm trong test fixture. Full wire/contract regression và current authority thuộc giai đoạn sau |
| DF-G1-T004 | Page shell 3 khu vực, 4 trạng thái, route theo session/quyền sẵn có, không business write | PASS trong phạm vi page shell | PASS build, typecheck, 36 unit/hồi quy và browser fixture 2 viewport | Dùng được route trong scope hiện hữu và giao diện rõ trạng thái | /thuc-tap/dataflow là trang con Thực tập của tôi, lazy loading. Kiểm 1366×768 và 1920×1080, label/focus/Tab, 4 trạng thái và 0 request trong browser fixture | [Bằng chứng thực thi](VERIFICATION.md) | E2E với phiên đăng nhập và API thật chưa chạy. Không đánh Gate C PASS |

### Kiểm tra cấu hình

Backend G1A yêu cầu `DF_RUNTIME_MODE=local-demo`, cổng DataFlow riêng từ `DF_HTTP_PORT` và origin demo loopback từ `UTB_DF_ORIGIN`. POM riêng, không DB starter, migration, gateway live hoặc endpoint mới. Browser route dùng session và entry guard của Thực tập của tôi để hiển thị fixture. Ba mốc quan sát hiển thị độc lập. Hành vi factory dựa trên API [Spring Boot WebServerFactoryCustomizer](https://docs.spring.io/spring-boot/api/java/org/springframework/boot/web/server/WebServerFactoryCustomizer.html).

## Thay đổi và an toàn

**8 tài liệu kế hoạch được sửa** trong dataflow/docs/03-implementation-plan/:

- `10_PHASE_GATES_AND_CODEX_HANDOFF.md`
- `11_TEST_EXECUTION_AND_ACCEPTANCE_PLAN.md`
- `12_DEMO_AND_DEFENSE_PLAN.md`
- `13_G04C_PLANNING_AUDIT_RESULT.md`
- `05_NIFI_IMPLEMENTATION_PLAN.md`
- `07_EXPANSION_B_INTEGRATION_PLAN.md`
- `08_DETAILED_10_DAY_ROADMAP.md`
- `09_IMPLEMENTATION_BACKLOG_AND_DEPENDENCIES.md`

**15 file được tạo** trước báo cáo:

- `dataflow/runtime/isolation-plan.md`
- `dataflow/backend/pom.xml`
- `dataflow/backend/src/main/java/vn/utbridora/dataflow/DataflowApplication.java`
- `dataflow/backend/src/main/java/vn/utbridora/dataflow/DataflowProperties.java`
- `dataflow/backend/src/main/java/vn/utbridora/dataflow/DataflowSettings.java`
- `dataflow/backend/src/main/resources/application.properties`
- `dataflow/backend/src/test/java/vn/utbridora/dataflow/DataflowBootstrapTest.java`
- `dataflow/backend/src/main/java/vn/utbridora/dataflow/contract/PreviewContracts.java`
- `dataflow/backend/src/main/java/vn/utbridora/dataflow/contract/DataflowErrorResponse.java`
- `dataflow/backend/src/test/resources/contracts/synthetic-preview-cases.csv`
- `dataflow/backend/src/test/java/vn/utbridora/dataflow/SyntheticContractChecks.java`
- `dataflow/backend/src/test/java/vn/utbridora/dataflow/SyntheticPreviewContractTest.java`
- `web-demo/src/modules/dataflow/DataflowPage.tsx`
- `web-demo/src/modules/dataflow/dataflow.css`
- `web-demo/tests/unit/dataflow-foundation.unit.spec.ts`

Hai tệp evidence của phiên này là `G1A_FOUNDATION_AND_WORKSPACE_ISOLATION_REPORT.md` và `VERIFICATION.md`.

**2 file tracked được sửa**:

| File | SHA-256 trước | SHA-256 sau |
|---|---|---|
| `web-demo/src/App.tsx` | `18E4D0802A6D8C98869856A2561DD76DE9D909A5BE96B8878418A8DF837D5383` | `44FA4C7933C2F88D42E9B36EFD5617EDAF2ED8F194475A7AC3DCBF9D4345EE78` |
| `web-demo/src/routing/routes.ts` | `A1389E74C505395F1384ECFA2728824C9AE7E4278F68AD9AF6B0B50B212E3F88` | `64761C25D8B90082FEBC1EF1EA5BA10DFFB2BADAE5B23F71A1F3155EE832EB4E` |

Bốn file navigation đã được trả về đúng hash trước phiên sau khi chạy hồi quy phát hiện danh mục entry tăng ngoài chủ đích. App và routes giữ hai thay đổi cuối cần thiết cho trang con. `git diff --check` qua. Không mất file untracked kế thừa. Root POM, package/lock, 19 đặc tả và các ZIP kiểm tra đều khớp hash trước. Hai ZIP vẫn là snapshot trước C01–C03. File untracked `UTB_DataFlow_Lo_trinh_G1-G10.html` xuất hiện trong phiên ngoài thao tác của tác vụ và được giữ nguyên. Sản phẩm kiểm tra sinh trong thư mục ignored của module và frontend.

Thao tác của tác vụ không có Git mutation, deploy, Docker, DB, NiFi, API nghiệp vụ, đọc source/Git AI hoặc ghi vào AI. Các bằng chứng Git chỉ áp dụng cho DataFlow worktree.

## Công sức và điều kiện tiếp theo

G1A baseline 8 giờ. Actual effort và remaining effort của G1A là UNKNOWN, chờ xác nhận từ timesheet và phép đo build còn thiếu. Estimate toàn phạm vi giữ 164 giờ, 100 giờ trong lịch và 64 giờ backlog. F05 vẫn còn 0,5 giờ lịch sử chưa đủ chứng cứ phân bổ.

Ưu tiên còn lại là làm cho Maven và các artifact 4.1.2 có sẵn trong môi trường DataFlow, sau đó chạy compile/test offline của module và lưu kết quả Spring context. Gate 0 runtime isolation còn PARTIAL. Gate A, B, C, D, E đều NOT_RUN.

**G1B chưa thực thi.** Cần hoàn tất bằng chứng bootstrap G1A và chỉ thị riêng trước khi bắt đầu DF-G1-T005–006, probe NiFi, cấu hình runtime hoặc bất kỳ quyền truy cập bổ sung nào.

## Cập nhật G1A-FIX01 · 24/12/2026

| Hạng mục | Trạng thái hiện tại | Căn cứ |
|---|---|---|
| C01–C03 | PASS tĩnh | Giữ kết quả G1A. Hash cả 15 tài liệu kế hoạch và 19 đặc tả khớp đầu phiên. |
| DF-G1-T001 | PASS trong phạm vi kiểm kê | Worktree, branch, HEAD khớp. Đo lại 6 cổng trong inventory và 2 cổng fallback. Tại 19:52:58 +07:00, mỗi cổng có 0 listener. |
| DF-G1-T002 | PASS | Maven 3.9.15, Temurin 21.0.11 và Spring Boot 4.1.2. Compile, test và repackage module độc lập qua offline với exit 0. Spring context tải `application.properties`, bind 2 cấu hình đúng và từ chối 6 trường hợp thiếu hoặc sai. Factory Tomcat nhận `127.0.0.1` và cổng DataFlow tương ứng. |
| DF-G1-T003 | PASS trong phạm vi synthetic | Surefire thực thi `SyntheticPreviewContractTest`. Kiểm tra Java độc lập chạy lại 7 phép kiểm cấu hình và 9 fixture, exit 0. |
| DF-G1-T004 | PASS trong phạm vi page shell | Giữ bằng chứng build, typecheck, 36 ca và 2 viewport của G1A. FIX01 chỉ chạy kiểm thử backend. |
| DF-TC-081 | Bằng chứng một phần | Bổ sung Spring configuration binding và kiểm chứng module backend độc lập. Full contract regression thuộc DF-G9-T003 và vẫn NOT_RUN. |

Đã dùng Maven từ wrapper cache và resolve parent, dependency, plugin từ bản sao cache riêng dưới `dataflow/backend/target/g1a-fix01-maven/repository`. Hai lượt Maven offline đều exit 0. Surefire cuối có 9 test, 0 failure, 0 error, 0 skip. Lệnh, phiên bản và số liệu theo lớp có trong [bằng chứng thực thi](VERIFICATION.md#kiểm-chứng-g1a-fix01--24122026).

Thay đổi trong worktree gồm `dataflow/backend/src/test/java/vn/utbridora/dataflow/DataflowBootstrapTest.java` và hai báo cáo G1A. Test bổ sung coverage cho đường đọc cấu hình triển khai và factory. POM, application code, cấu hình production, frontend, 19 đặc tả, hai ZIP và HTML lộ trình khớp hash đầu phiên trong các nhóm đã đối chiếu. Git status giữ 2 mục tracked đã sửa và 94 mục untracked kế thừa. Các artifact Maven và JDK được tạo trong `dataflow/backend/target/`, thuộc Git ignore.

Actual effort **UNKNOWN** vì chưa có timesheet. Phần kiểm chứng T002 trong FIX01 đã hoàn tất. Remaining effort ngoài các tiêu chí G1A **UNKNOWN**. Registry giữ 82 task, 100 cạnh, 44 yêu cầu P0, 108 test roots, 187 core variants và 164 giờ point estimate.

Gate 0 **PARTIAL**. RAM, ownership, schema, network, volume và mount runtime còn cần xác minh. Gate A–E **NOT_RUN**. Hai context hợp lệ chạy trong tiến trình test và xác nhận cấu hình trên factory mà không mở socket HTTP. DF-G1-T005, DF-G1-T006, G1B và G2 **NOT_STARTED** trong phạm vi phiên này.
