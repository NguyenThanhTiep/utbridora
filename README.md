# UT.Bridora – Team 1 Core Platform

Nền tảng dùng chung cho T2–T5: xác thực, phân quyền theo tổ chức, quản lý tài khoản, audit log và giao diện quản trị tiếng Việt.

Repository: [NguyenThanhTiep/utbridora](https://github.com/NguyenThanhTiep/utbridora) — private; thành viên cần được cấp quyền truy cập.

**Công nghệ:** Java 21 · Spring Boot 4.1.2 · MySQL 8.4 · Flyway · React/TypeScript. Kiến trúc Modular Monolith, Spring Security, session JDBC, cookie HttpOnly và CSRF.

[Bộ test cơ bản BE/FE](docs/testing/BASIC_BE_FE.md): 66 ca giao diện CodeceptJS theo chức năng và 80 lượt kiểm tra backend JUnit, chạy cục bộ bằng dữ liệu giả lập.

## Demo danh bạ đầy đủ bằng Docker

Chỉ cần Docker Desktop (Linux containers) và Windows PowerShell; Java/Maven/Node đều chạy trong quá trình build container:

```powershell
.\run-partner-demo.cmd start
```

Mở **http://localhost:8080/** sau khi lệnh báo ready. Job riêng nạp fixture 2.000 sinh viên / 2.080 tài khoản, rồi backend chuẩn bị 25 tổ chức VERIFIED mô phỏng, 10 PENDING, 18 hồ sơ khám phá, 25 hồ sơ đầy đủ và 4 đề nghị kết nối. Toàn bộ giao diện dùng chung cổng 8080 và database Docker này; không cần reset database cũ. Lần build đầu cần Internet và có thể mất vài phút.

Máy đã tạo demo Docker ở cổng 15189 hoặc 8088: chạy `.\run-partner-demo.cmd start -HttpPort 8080` để chuyển cổng, giữ nguyên volume và mật khẩu. `run-local.cmd start` điều khiển stack/database cũ; dùng launcher Docker ở trên cho bộ demo đầy đủ. Database cũ vẫn được giữ riêng, không tự gộp hoặc ghi đè.

Mật khẩu nằm trong `.local-data/utbridora-partner-docker-20261130/LOGIN.private.txt` của checkout trên máy đang chạy. Dừng và giữ dữ liệu: `.\run-partner-demo.cmd stop`; kiểm tra: `.\run-partner-demo.cmd status`; log: `.\run-partner-demo.cmd logs`. [Chi tiết Docker demo](docs/guides/PARTNER_DEMO_20261130.md#docker-local-đầy-đủ).

## Bổ sung tám tình huống demo mã số thuế

Sau khi Docker demo báo ready, chạy `.\run-tax-demo.cmd apply`. Công cụ bổ sung tám hồ sơ MST mô phỏng qua API, upload/quét PDF thật và để worker MOCK tính kết quả; giữ bộ 2.000 sinh viên và volume hiện có. Máy đã có các ca này được kiểm tra để dùng lại. Không cần reset database. [Hướng dẫn xem từng tình huống và tài khoản](docs/demo/tax-verification/README.md).

## Stack local cũ cho phát triển

Để demo toàn bộ dataset và danh bạ trên 8080, dùng `run-partner-demo.cmd` ở trên. Các lệnh `run-local.cmd` trong mục này điều khiển stack/database cũ; không điều khiển bản Docker demo mới.

Mở Docker Desktop ở chế độ **Linux containers**, chạy tại thư mục chứa `pom.xml`:

```powershell
.\run-local.cmd start
```

Script tự tạo `.env.local` với mật khẩu ngẫu nhiên và chạy toàn bộ hệ thống; không cần cài riêng Java/Maven/Node. Database mới dùng **bộ 2.000 sinh viên, 2.080 tài khoản dataset, 5 trường và 30 doanh nghiệp**. Database/cấu hình cũ được giữ nguyên khi `start`. Có thể nhấp đúp `run-local.cmd`.

Xem **[dataset mới](docs/guides/DATASET_20261128.md)**. Tài khoản dataset dùng `DEMO_PASSWORD`; Admin bootstrap dùng mật khẩu riêng, mặc định tổng 2.081 tài khoản. Bộ 406 và CSV cũ chỉ còn là tài liệu lịch sử. **[Demo danh bạ riêng](docs/guides/PARTNER_DEMO_20261130.md)** bổ sung 25 tổ chức VERIFIED mô phỏng và 10 PENDING trên nền dataset này, không reset database đang dùng.

Dev pull nhánh `feature/organization-onboarding-partners` có sẵn fixture 2.000 sinh viên và bộ chuẩn bị danh bạ/kết nối trong source. Xem **[kịch bản demo và bàn giao UI trên 8080](docs/demo/partner-docker-20261130/HUONG_DAN_DEMO.html)**. Dùng `run-partner-demo.cmd start` cho bản Docker đầy đủ ở 8080. Launcher `scripts/start-partner-demo.ps1` cũ ở 15179 vẫn dành cho phát triển bằng Java/Node trên host, yêu cầu JDK 21 và Node/npm.

Máy đã có database/cấu hình cũ: `start` giữ nguyên dữ liệu. `reset-demo` là thao tác thay dữ liệu có backup/restore riêng, không phải bước bắt buộc của tích hợp danh bạ. Không chạy lệnh đó chỉ để xem demo mới. `seed-demo` cũ không còn được hỗ trợ.

| Nội dung | Thông tin mặc định |
|---|---|
| Ứng dụng | http://localhost:8088 |
| Hộp thư demo (Mailpit) | http://localhost:8026 |
| MySQL Docker | `127.0.0.1:3307`, database `utbridora`, user `bridora` |
| Admin | `admin@example.test` |
| Mật khẩu | `BOOTSTRAP_ADMIN_PASSWORD` trong `.env.local`; nếu đã đổi trên giao diện, dùng mật khẩu mới |

Dừng và giữ dữ liệu: `.\run-local.cmd stop`. Xem log: `.\run-local.cmd logs`. Nếu cổng bị chiếm, đổi `LOCAL_HTTP_PORT` hoặc `MAILPIT_HTTP_PORT` trong `.env.local`.

**Không commit/chia sẻ `.env.local` hoặc xóa file khi còn database.** Chế độ này chỉ dành cho demo local và dùng volume riêng với cách chạy thủ công.

Trong Workbench, tạo kết nối TCP/IP tới `127.0.0.1:3307`, user `bridora`, mật khẩu lấy từ `DB_PASSWORD` trong `.env.local`, schema `utbridora`. Giao diện ở cổng `8088` và kết nối Workbench này dùng cùng MySQL Docker. Backend chạy trong IDE vẫn dùng database theo `DB_URL` riêng; hai MySQL không tự đồng bộ. Không xóa Docker volume nếu muốn giữ dữ liệu.

## Chạy thủ công

Cần **JDK 21, Node 24 và Docker Desktop**.

Để chạy backend trong IDE với MySQL Docker, khởi động stack local rồi chạy từ thư mục chứa `pom.xml`. Backend mặc định kết nối `127.0.0.1:3307/utbridora`, user `bridora`, tự đọc mật khẩu trong `.env.local`. Biến môi trường `DB_URL`, `DB_USER`, `DB_PASSWORD` được ưu tiên nếu đã đặt. Cách chạy bằng `.env.example` bên dưới dùng MySQL tại cổng 3306.

1. Sao chép `.env.example` thành `.env`, đặt `DB_PASSWORD` và `DB_ROOT_PASSWORD` khác nhau. Nếu cần admin ban đầu, cấu hình hai biến `BOOTSTRAP_ADMIN_*` theo [hướng dẫn triển khai](docs/guides/DEPLOYMENT_GUIDE.md), rồi bỏ chúng sau khi khởi tạo.
2. Chạy `docker compose up -d` và nạp biến từ `.env` vào terminal theo hướng dẫn trên; Maven không tự đọc file này.
3. Chạy backend và frontend ở hai terminal, bắt đầu từ thư mục gốc:

```powershell
# Terminal 1
.\mvnw.cmd spring-boot:run

# Terminal 2
cd web-demo
npm ci
npm run dev
```

Frontend: http://localhost:5173 · Backend: http://localhost:8080 · Mailpit: http://localhost:8025. Lấy liên kết kích hoạt/reset từ Mailpit; token nằm sau dấu `#`. Linux/macOS dùng `./mvnw` thay `.\mvnw.cmd`.

## Kiểm tra tích hợp CI

UCCT-2 là tình huống giả lập để kiểm tra luồng build Jenkins và liên kết Jira với GitHub qua mã công việc trong commit; không đại diện cho lỗi source code thực tế.

## Kiểm thử

```powershell
.\mvnw.cmd test                         # Unit
.\mvnw.cmd verify                       # Integration, cần Docker
cd web-demo
npm ci
npm run build
npx playwright install chromium
cd ..
.\mvnw.cmd '-Dfrontend.e2e=true' verify  # Thêm E2E Chromium
```

Integration/E2E dùng MySQL Testcontainers và dữ liệu thử `@example.test`, không dùng database thật. Báo cáo: `target/surefire-reports`, `target/failsafe-reports`, `target/frontend-e2e.log`, `web-demo/test-results`.

## Trạng thái và giới hạn

- Build frontend và 14 kịch bản Chromium đã PASS trong lượt ghi nhận tại [báo cáo kiểm thử](docs/testing/TEST_REPORT.md); trạng thái 12 User Story Must nằm trong [IMPLEMENTATION_STATUS](docs/status/IMPLEMENTATION_STATUS.md).
- Chưa triển khai server staging/production. Local HTTP dùng `COOKIE_SECURE=false`; staging yêu cầu HTTPS và `COOKIE_SECURE=true`. Không dùng dữ liệu sinh viên thật hoặc bật `ALLOW_DEMO_VERIFICATION` ngoài demo local.
- Kích hoạt hiện qua invitation; chưa có workflow cấp tài khoản PENDING riêng. T5 phụ trách xác thực tổ chức thật; ma trận quyền cần đối chiếu với registry của Contract Pack đã được người dùng chốt.

## Tài liệu

- [Mục lục toàn bộ tài liệu](docs/README.md): phân biệt yêu cầu, contract đề xuất, source đã triển khai và bằng chứng kiểm thử.
- [SRS tổng thể v1.2.4](docs/srs/UTBridora_SRS_Tong_The_v1.2.4.docx) · [Contract Pack B01–B06 v1.0 Candidate](docs/contracts/UTBridora_Contract_Pack_B01_B06_v1.0_Candidate.md): người dùng chốt bản v1.0 ngày 05/11/2026, xem [quyết định và hash](docs/contracts/README.md#quyết-định-chốt-contract--05112026). Rà soát kỹ thuật còn tiếp tục; chưa phải xác nhận chức năng mới đã triển khai.
- [Review kỹ thuật T1-01](docs/contracts/T1_01_TECHNICAL_REVIEW.md) · [v1.1 Candidate](docs/contracts/UTBridora_Contract_Pack_B01_B06_v1.1_Candidate.md) · [checker DEV](scripts/contracts/README.md): 868 kiểm tra schema/registry/oracle PASS; tách khỏi runtime và xác nhận Tester.
- [Kiến trúc](docs/core/ARCHITECTURE.md) · [Database](docs/core/DATABASE.md)
- [API](docs/core/API_DOCUMENTATION.md) · [OpenAPI](docs/openapi.json) · [Phát triển và tích hợp BE/FE T2–T5](docs/guides/HUONG_DAN_PHAT_TRIEN_BE_FE_CHO_CAC_TEAM.md)
- [Phân quyền](docs/core/AUTHORIZATION.md) · [Vòng đời tài khoản](docs/core/ACCOUNT_LIFECYCLE.md) · [Audit log](docs/core/AUDIT_LOG.md)
- [Lịch sử nâng cấp giao diện](docs/archive/UI_UPGRADE.md) · [Triển khai và backup](docs/guides/DEPLOYMENT_GUIDE.md) · [Checklist bàn giao](docs/status/HANDOFF_CHECKLIST.md)

Tài liệu thiết kế ban đầu được giữ trong [archive](docs/archive/t1-baseline/README.md). Trạng thái source xem `docs/status`, kết quả kiểm thử xem `docs/testing`; SRS và contract đề xuất không tự thay thế bằng chứng thực thi.
