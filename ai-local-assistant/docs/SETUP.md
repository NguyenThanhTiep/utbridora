# Setup, Git và công cụ

## Chạy gói họp độc lập

Mở PowerShell tại gốc repo hoặc gốc gói giải nén, nơi có AGENTS.md và thư mục ai-local-assistant. G0 mock dùng Python 3.11 hoặc 3.12 và thư viện chuẩn; không cần GPU, không tải model hay cài package từ mạng. Có thể tạo virtual environment riêng cho project (thư mục `.venv` đã được Git ignore):

```powershell
py -3.11 -m venv ai-local-assistant/.venv
& .\ai-local-assistant\.venv\Scripts\python.exe --version
& .\ai-local-assistant\.venv\Scripts\python.exe -B ai-local-assistant/qa/test_mock.py
& .\ai-local-assistant\.venv\Scripts\python.exe -B ai-local-assistant/qa/mock.py
```

Mở terminal thứ hai tại cùng thư mục. Khóa dưới đây là giá trị công khai của mock, chỉ dùng ở loopback.

```powershell
$headers = @{'X-AI-Token'='demo-only'}
Invoke-RestMethod http://127.0.0.1:18093/ready
Invoke-RestMethod -Method Post -Uri http://127.0.0.1:18093/internal/v1/chat -Headers $headers -ContentType 'application/json; charset=utf-8' -InFile ai-local-assistant/contracts/examples/draft.json
```

Kiểm tra `model_version=mock-v0.1`, `status=needs_clarification`, số lượng 5 và cờ xác nhận. Dừng bằng Ctrl+C. Nếu bận cổng, kiểm tra terminal đã chạy trước đó. Không dừng dịch vụ khác. Các file question, absent, forbidden và busy cho phép thử những trạng thái còn lại.

## Chạy Portal với Danh bạ đối tác trong sandbox Local AI

Khi đăng nhập, Portal gọi `GET /api/v1/partner-discovery/eligibility`. Nếu Danh bạ đối tác đang tắt, Java trả `503 DEPENDENCY_UNAVAILABLE` và Portal hiện “Chưa tải được một số phạm vi”. Bấm tải lại không đổi cấu hình của tiến trình Java.

Chỉ dùng profile `local-ai-sandbox` trên máy phát triển với MySQL thử riêng đã cấu hình, dữ liệu giả lập và JDK 21. Kiểm tra đích DB trước khi chạy vì Spring Boot dùng Flyway. Profile bật Danh bạ đối tác, giữ quyền theo người dùng, tắt gửi chiến dịch, gọi LLM ngoài và ghi nội dung câu hỏi. Backend lắng nghe trên `127.0.0.1` theo cấu hình profile. Không dùng profile này trên môi trường dùng chung hoặc production.

Từ gốc repo, dừng backend thử cũ của mình rồi chạy lại với các thiết lập DB sandbox hiện có. Nếu đang dùng thêm profile riêng cho DB, giữ tên đó trong danh sách profile cách nhau bằng dấu phẩy.

| Hệ điều hành | Lệnh khởi động backend |
|---|---|
| PowerShell | `.\mvnw.cmd spring-boot:run "-Dspring-boot.run.profiles=local-ai-sandbox"` |
| macOS / Linux | `./mvnw spring-boot:run -Dspring-boot.run.profiles=local-ai-sandbox` |

Trên nhánh đã có adapter fixture của Toàn, chạy thêm mock như trên và giữ đối số `"-Dspring-boot.run.arguments=--app.ai.assistant.fixture.enabled=true"` trong lệnh Maven nếu cần thử chat. Profile danh bạ hoạt động độc lập với mock. Với Vite, trỏ `API_PROXY_TARGET` tới đúng backend thử, ví dụ `http://127.0.0.1:8080`.

1. Kiểm tra log khởi động có profile `local-ai-sandbox`. Đăng nhập Portal bằng tài khoản thử rồi mở Network và tải lại phạm vi.
2. Kỳ vọng `eligibility` trả HTTP 200 với `eligible` là boolean. Giá trị `false` là kết quả hợp lệ. Nếu các nguồn khác đều tải được thì cảnh báo biến mất.
3. Nếu còn 503, kiểm tra profile, cấu hình ghi đè `app.partner-directory.enabled`, kết nối MySQL và migration cho bảng giới hạn lượt đọc. Nếu API này trả 200 mà vẫn có cảnh báo, xem các yêu cầu phạm vi còn lại. Chỉ chia sẻ mã HTTP, mã lỗi và request ID đã lọc.

Để quay lại cấu hình cũ, dừng backend thử và chạy lại lệnh trước đó, bỏ profile `local-ai-sandbox`. Không cần thay đổi quyền hoặc xóa dữ liệu.

## Tách nhánh sau khi có SHA G0

Chạy từ checkout repo. Ghi nhận trạng thái trước. Nếu đang sửa dở hoặc nhánh đích đã tồn tại, giữ công việc, báo Thuận và đồng bộ có review.

```powershell
git status --short --branch
git fetch origin
git log -1 --oneline origin/feature/ai-local-assistant
```

So sánh SHA với thông báo của Thuận. Chỉ khi khớp và working tree sạch, dùng đúng một lệnh switch trong phiếu cá nhân. Sau khi tạo nhánh, chạy lại mock, kiểm tra diff và chỉ stage file của task. Khi được cấp quyền push nhánh cá nhân, dùng `git push -u origin HEAD` từ đúng nhánh đó. Mở PR có base là nhánh tích hợp. Đồng bộ trên nhánh cá nhân bằng `git merge origin/feature/ai-local-assistant` khi sạch và đã fetch. Báo owner nếu xung đột.

## Môi trường chạy thật

- Web dùng Java 21, Maven Wrapper, Node 24, npm theo lockfile. Dùng MySQL 8.4 local riêng, Flyway hiện hữu. Xem README Core trong checkout. Java 17 không đáp ứng pom. Chạy `java -version`, `node --version`, `docker compose version` để kiểm tra.
- Hậu dùng môi trường Python riêng theo PoC 3.11. Hưng dùng Python 3.12 theo V1, xem phiếu Hưng. Không trộn với môi trường AI Matching và CI Python 3.12. Ghi lock đã chạy thành công. Chỉ dùng kho dependency được phép.
- Đối chiếu `src/main/resources/application.yml`. Tắt cloud bằng `AI_EXTERNAL_LLM_ENABLED=false`, tắt log nội dung bằng `ASSISTANT_LOG_QUERY_TEXT=false`. Kiểm tra biến đã truyền tới đúng tiến trình. [Cấu hình mẫu](../.env.example) là tài liệu cấu hình, không được tự nạp bởi ứng dụng.
- Chạy các tiến trình host cùng máy trong giai đoạn đầu. Container khác host cần địa chỉ nội bộ và luật mạng được duyệt. `127.0.0.1` trong mỗi container trỏ tới chính nó. Không công khai cổng model. Dùng fixture sạch. Bật scanner phù hợp trước khi thử file thật.
- Thuận/Quang kiểm tra nguyên tắc lưu trữ, khóa cache và máy nhận trước khi phê duyệt artifact. Đưa báo cáo vào [PROGRESS](../team/PROGRESS.md).

## Chạy model PoC local (M01)

Chỉ chạy khi package đã được duyệt và môi trường Python có đúng dependency trong `environment.txt` của package. Trỏ biến tới thư mục package trên máy nhận; không đưa package/weights vào Git. API chỉ bind loopback và không có service authentication, nên dùng fixture tổng hợp trên cùng máy.

```powershell
$env:UTBRIDORA_MODEL_PACKAGE = 'D:\path\to\approved\UTBridora-Local-AI-v0.1'
$env:HF_HUB_OFFLINE = '1'
$env:TRANSFORMERS_OFFLINE = '1'
$env:HF_HUB_DISABLE_TELEMETRY = '1'
python -m uvicorn local_api:app --app-dir ai-local-assistant/src/model --host 127.0.0.1 --port 18092 --workers 1 --no-access-log
```

Ở terminal thứ hai:

```powershell
Invoke-RestMethod http://127.0.0.1:18092/ready
$body = @{ question = 'Dịch vụ chạy ở đâu?'; contexts = @(@{ id = 'BASELINE-SYNTH-001'; page = 1; text = 'Báo cáo thử nghiệm giả lập ghi nhận dịch vụ chạy cục bộ.' }) } | ConvertTo-Json -Depth 5
Invoke-RestMethod -Method Post -Uri http://127.0.0.1:18092/v1/analyze -ContentType 'application/json' -Body $body
```

`/ready` báo model revision và `adapter_loaded=true`. `/v1/analyze` trả các trường PoC `status`, `model`, `answer`, `sources`, `source_check`, `seconds`, `generated_tokens`; kỳ vọng `source_check=matched` nếu câu trả lời giữ đúng citation. HTTP 503 nghĩa model chưa ready/bận; phía client cần đặt timeout, không retry liên tục. Dừng server bằng Ctrl+C. Chưa cấu hình API authentication hoặc timeout phía server; không bind ra mạng LAN/Internet.
