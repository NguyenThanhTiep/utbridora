# Giám sát hệ thống bằng Prometheus và Grafana

Gồm phần **Hệ thống** (API, Java, kết nối database, máy chủ), **Đăng nhập và bảo mật**, **Tải tệp và quét virus**, **Email và hàng đợi nền**, và **cảnh báo qua email**. Chưa có số liệu nghiệp vụ.

## Thành phần

| Thành phần | Vai trò | Truy cập |
|---|---|---|
| Backend (`/actuator/prometheus`) | Xuất số liệu (Micrometer) | Chỉ trong mạng Docker |
| Prometheus | Lấy số liệu mỗi 15 giây, lưu 15 ngày (`PROMETHEUS_RETENTION`) | `http://127.0.0.1:9090` |
| Grafana | Dashboard "UTBridora – Hệ thống" | `http://127.0.0.1:3000` |
| node-exporter | CPU, RAM, ổ đĩa của máy chủ | Chỉ trong mạng Docker |

Cấu hình nằm ở `compose.monitoring.yaml` và thư mục `monitoring/`.

## Bảo mật

- Mặc định backend chỉ mở `health`. Endpoint `/actuator/prometheus` chỉ bật khi chạy kèm `compose.monitoring.yaml` (biến `MANAGEMENT_ENDPOINTS_WEB_EXPOSURE_INCLUDE`).
- nginx chỉ chuyển tiếp `/api/...`, backend không mở cổng ra máy chủ, nên chỉ Prometheus đọc được số liệu.
- Prometheus và Grafana chỉ lắng nghe ở `127.0.0.1`. Trên VPS, mở bằng đường hầm SSH (`ssh -L 3000:localhost:3000 <user>@<vps>`) hoặc đặt sau nginx có HTTPS và đăng nhập. Không mở thẳng ra internet.
- Grafana bắt buộc đặt `GRAFANA_ADMIN_PASSWORD`, đã tắt đăng ký và truy cập ẩn danh. Không ghi mật khẩu vào repo.
- **Chỉ admin được biết**: chỉ dùng tài khoản `admin`, không tạo thêm tài khoản khác. `GRAFANA_ALERT_EMAIL` chỉ ghi email admin. Đã tắt link dashboard công khai và tắt ảnh chụp dashboard (snapshot), cả loại nội bộ lẫn loại đăng lên dịch vụ ngoài. Trên server, admin mở Grafana qua đường hầm SSH.

## Chạy trên local (bộ demo cổng 8080)

Chạy bộ demo như thường (`run-partner-demo.cmd start`), rồi bật thêm giám sát:

```powershell
cd D:\DuAn\utbridora
$p = 'utbridora-partner-docker-20261130'
$env:GRAFANA_ADMIN_PASSWORD = '<mật khẩu riêng của bạn>'
docker compose --project-name $p --env-file ".local-data/$p/compose.env" -f compose.partner-docker.yaml -f compose.monitoring.yaml up -d --no-deps backend prometheus grafana node-exporter
```

Nếu máy có `.env.local` thì thêm `--env-file .env.local` trước `--env-file ".local-data/..."`, giống `run-partner-demo.cmd`.

Lệnh này khởi động lại backend để mở endpoint số liệu, rồi chạy Prometheus, Grafana và node-exporter trong cùng mạng Docker. Backend được tạo lại nên đổi địa chỉ nội bộ, còn nginx vẫn giữ địa chỉ cũ; khởi động lại frontend để web không báo lỗi:

```powershell
docker restart "$p-frontend-1"
```

- Grafana: mở `http://127.0.0.1:3000`, đăng nhập `admin` với mật khẩu vừa đặt. Dashboard **UTBridora – Hệ thống** là trang chủ.
- Prometheus: `http://127.0.0.1:9090/targets`, cả 3 đích `backend`, `node`, `prometheus` phải ở trạng thái **UP**.

Tắt giám sát mà vẫn giữ bộ demo:

```powershell
docker compose --project-name $p --env-file ".local-data/$p/compose.env" -f compose.partner-docker.yaml -f compose.monitoring.yaml stop prometheus grafana node-exporter
```

## Chạy trên staging

```bash
docker compose --env-file .env.staging -f compose.staging.yaml -f compose.monitoring.yaml up -d
```

Đặt `GRAFANA_ADMIN_PASSWORD` trong `.env.staging`. Muốn đổi cổng thì dùng `GRAFANA_PORT` / `PROMETHEUS_PORT`.

## Dashboard "UTBridora – Hệ thống"

| Nhóm | Biểu đồ |
|---|---|
| Tổng quan | Backend có chạy không, thời gian chạy, request/giây, tỉ lệ lỗi 5xx, phản hồi p95, tỉ lệ kết nối DB đang dùng |
| API | Request theo kết quả (thành công, lỗi 4xx, lỗi 5xx), p95 của 10 API chậm nhất, API lỗi 5xx nhiều nhất và API được gọi nhiều nhất trong 1 giờ |
| Java (JVM) | Bộ nhớ heap, CPU backend và toàn máy, thời gian dừng GC, số thread |
| Cơ sở dữ liệu | Kết nối Hikari (đang dùng, rảnh, chờ, tối đa), thời gian chờ lấy kết nối |
| Máy chủ | CPU, RAM, phần trăm dùng của từng ổ đĩa thật (bỏ ổ dưới 1 GB) |
| Đăng nhập và bảo mật | Phiên đã đăng nhập còn hạn (đếm trong bảng `SPRING_SESSION`, vì phiên không lưu trong Tomcat); đăng nhập mỗi phút (thành công, sai mật khẩu, bị chặn 429); bị từ chối quyền 401/403 (không tính `/auth/me`, `/auth/login`, `/auth/csrf`) |
| Tải tệp và quét virus | Tệp chờ quét, tệp bị từ chối, tệp chờ quét lâu nhất, dung lượng tệp đã lưu |
| Email và hàng đợi nền | Email đang chờ gửi, email gửi lỗi, việc nền lỗi (DLQ), việc chờ lâu nhất theo từng hàng đợi |

Số phiên, tệp và hàng đợi dùng số liệu `utbridora_sessions_active`, `utbridora_files*` và `utbridora_queue_*` do `OperationalMetrics` (backend) đọc từ database (chỉ đọc, 30 giây một lần, khi Prometheus hỏi). Các hàng đợi: `activation_mail`, `org_notification`, `workspace_mail`, `notification_center_mail` (email) và `placement`, `internship_case_closed`, `student_activation` (việc nền).

Số liệu API bỏ qua đường dẫn `/actuator`. Trên Docker Desktop, nhóm "Máy chủ" đo máy ảo của Docker, không phải Windows.

Dashboard nạp từ `monitoring/grafana/dashboards/utbridora-system.json` và không sửa được trên giao diện. Muốn đổi thì sửa file JSON trong repo rồi khởi động lại Grafana.

## Cảnh báo qua email

Grafana kiểm các luật mỗi phút. Luật bị vi phạm đủ lâu thì gửi email `[FIRING]`, hết vi phạm thì gửi `[RESOLVED]`. Cảnh báo cùng loại được gộp chung, chưa hết thì nhắc lại mỗi 4 giờ. Luật nằm ở `monitoring/grafana/provisioning/alerting/utbridora-alerts.yml`.

| Cảnh báo | Điều kiện | Mức |
|---|---|---|
| Backend không phản hồi | Prometheus không lấy được số liệu quá 1 phút | critical |
| Lỗi 5xx cao | Trên 5% request lỗi 5xx trong 5 phút (chỉ khi có trên 0,05 request/giây) | warning |
| Phản hồi chậm | p95 trên 2 giây trong 10 phút | warning |
| Database phải chờ kết nối | Có request chờ kết nối trong 5 phút | critical |
| Bộ nhớ Java gần đầy | Heap trên 90% trong 10 phút | warning |
| Ổ đĩa sắp đầy | Trên 90% trong 10 phút | critical |
| RAM máy chủ cao | Trên 90% trong 10 phút | warning |
| CPU máy chủ cao | Trên 90% trong 15 phút | warning |
| Đăng nhập sai hoặc bị chặn tăng vọt | Trên 30 lần đăng nhập sai/bị chặn trong 10 phút | warning |
| Bị từ chối quyền tăng vọt | Trên 100 request 401/403 trong 10 phút | warning |
| Tệp kẹt chờ quét virus | Có tệp chờ quét quá 15 phút (bộ quét trong backend không chạy) | critical |
| Tệp bị từ chối | Có thêm tệp bị từ chối trong 15 phút. Máy quét virus tắt thì backend thử lại 4 lần rồi từ chối tệp sau khoảng 3 phút | warning |
| Email gửi lỗi | Có thêm email lỗi trong 15 phút (báo riêng từng hàng đợi) | critical |
| Việc nền vào hàng lỗi (DLQ) | Có thêm việc vào DLQ trong 15 phút (báo riêng từng hàng đợi) | warning |
| Hàng đợi tồn đọng | Có việc chờ quá 30 phút (báo riêng từng hàng đợi) | warning |

Trên bộ demo local, các worker gửi thư đang tắt, nên cảnh báo "Hàng đợi tồn đọng" (ví dụ hàng `org_notification`) bật là đúng: thư thật sự không được gửi.

Ngưỡng là đề xuất ban đầu. Sau một thời gian chạy trên server, xem số liệu thật rồi chỉnh trong file luật. Mô tả trong email ghi luôn con số đo được, ví dụ "Ổ đĩa đã dùng 93% (ngưỡng 90%)". Sửa file luật xong phải chạy `docker restart <dự án>-grafana-1`, vì `up -d` không nạp lại file luật.

### Local: email vào Mailpit

Không cần cấu hình thêm. Grafana gửi tới `admin@utbridora.local` qua Mailpit của bộ demo. Xem thư ở `http://127.0.0.1:18189` (cổng `mailPort` trong `.local-data/<dự án>/access.private.json`).

Thử nhanh: Grafana → **Alerting → Contact points** → `Email admin` → **Test**. Thử thật: `docker stop <dự án>-backend-1`; khoảng 2 phút sau có email `[FIRING] Backend không phản hồi`. Bật lại bằng `docker start`, rồi `docker restart <dự án>-frontend-1`; vài phút sau có email `[RESOLVED]`.

### Gửi về Gmail

1. Dùng một tài khoản Gmail riêng để gửi, bật **xác minh 2 bước**, rồi tạo **App Password** (Tài khoản Google → Bảo mật → Mật khẩu ứng dụng). Không dùng mật khẩu Gmail thật.
2. Đặt biến môi trường trước khi chạy (staging thì ghi vào `.env.staging`, không đưa vào repo):

   ```powershell
   $env:GRAFANA_SMTP_HOST = 'smtp.gmail.com:587'
   $env:GRAFANA_SMTP_USER = '<gmail gửi>'
   $env:GRAFANA_SMTP_PASSWORD = '<App Password>'
   $env:GRAFANA_SMTP_FROM = '<gmail gửi>'
   $env:GRAFANA_SMTP_STARTTLS = 'MandatoryStartTLS'
   $env:GRAFANA_ALERT_EMAIL = '<email nhận; nhiều địa chỉ cách nhau bằng dấu ;>'
   $env:GRAFANA_ROOT_URL = '<địa chỉ Grafana mà người nhận mở được>'
   ```

3. Chạy lại Grafana: lệnh `up -d` ở trên, chỉ ghi `grafana` sau `--no-deps`.
4. Thử bằng nút **Test** ở Contact points. Thư phải tới hộp Gmail nhận.

## Giai đoạn sau

- Số liệu nghiệp vụ: đăng ký tổ chức và xác minh doanh nghiệp, chữ ký số, tra MST, nhu cầu/hợp tác/đối chiếu, không gian thực tập.
