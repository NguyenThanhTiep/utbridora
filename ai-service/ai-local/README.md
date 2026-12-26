# UT.Bridora · AI Local

**Đào Vĩnh Hưng · Bàn giao tiến độ ngày 22/12/2026 · Demo trên Windows**

Hai module chạy riêng. V1 giúp người dùng đọc tài liệu và kiểm tra thông tin theo nguồn. V2 tạo bảng xếp hạng tham khảo cho cán bộ nhà trường trên dữ liệu giả lập. Cả hai chưa tích hợp vào hệ thống UT.Bridora đang vận hành.

| Module | Thư mục tính từ README này | Điểm bắt đầu |
| --- | --- | --- |
| V1 · Đọc tài liệu | `V1/AI_Document_Assistant` | `scripts/auto_report_v8.py` |
| V2 · Gợi ý ứng viên | `V2/AI_Advisory` | `scripts/v2_02.py` |

V1 và V2 là tên hai module trong bản bàn giao. V8 là phiên bản chương trình tạo báo cáo của V1.

## V1 · Đọc và rà soát tài liệu

- Đọc PDF có lớp chữ, DOCX và TXT. Lưu vị trí theo trang, bảng, hàng, đoạn hoặc dòng để người dùng đối chiếu.
- Phân loại một số mẫu hồ sơ doanh nghiệp, báo cáo ngày, báo cáo tự học và lộ trình. Trích thông tin và xuất HTML cùng JSON.
- Rà soát 8 trường mẫu, báo trường thiếu, nhiều giá trị hoặc định dạng email và điện thoại cần kiểm tra. Cán bộ trường chịu trách nhiệm xác minh hồ sơ.
- Đã thử nghiệm chia đoạn, lưu vector SQLite, tìm kiếm ngữ nghĩa bằng BGE-M3 và hỏi đáp có dẫn nguồn. Luồng hỏi đáp dùng kho dữ liệu đã lập chỉ mục riêng. Báo cáo V8 có thể chạy trực tiếp trên tệp đã chọn.

### Chạy nhanh bằng PowerShell

Mở PowerShell tại thư mục chứa README. Cần Python 3.12 có Tkinter. Các lệnh bên dưới dùng môi trường riêng của V1.

```powershell
Set-Location .\V1\AI_Document_Assistant
py -3.12 -m venv .venv
& .\.venv\Scripts\python.exe -m pip install -r requirements.txt
& .\.venv\Scripts\python.exe -X utf8 -m unittest discover -s tests -p "test_*.py"
& .\.venv\Scripts\python.exe -X utf8 -m scripts.auto_report_v8 --offline --open
```

Chọn tệp mẫu đã được phép sử dụng. Báo cáo nằm trong `outputs/reports/<lần chạy>/`. Chế độ ngoại tuyến chỉ trích từ tài liệu. Để rà soát hồ sơ doanh nghiệp, chạy riêng lệnh sau.

```powershell
& .\.venv\Scripts\python.exe -X utf8 -m scripts.v1_kiem_tra_ho_so --open
```

Kết quả nằm trong `outputs/v1_review/`. Để thử chức năng AI chọn đoạn, khởi động dịch vụ mô hình do Nguyễn Trung Hậu phụ trách, kiểm tra `GET /ready` trả trạng thái `ready`, rồi chạy V8 không có cờ `--offline`.

```powershell
Invoke-RestMethod http://127.0.0.1:18092/ready
& .\.venv\Scripts\python.exe -X utf8 -m scripts.auto_report_v8 --open
```

V8 gọi `POST /v1/analyze`. Nếu dịch vụ chưa sẵn sàng, báo cáo vẫn có thể chứa dữ liệu trích trực tiếp. Kiểm tra `api_check.status` trong JSON để biết cách đối chiếu.

| Trạng thái | Ý nghĩa |
| --- | --- |
| `selected` | Lựa chọn của AI qua bước kiểm tra nhãn. Vẫn cần xem nội dung trong nguồn. |
| `local_match` | Ứng dụng đối chiếu được nội dung với đoạn gốc dù API chưa xác nhận nhãn. |
| `partial` | Chỉ một phần các đoạn được đối chiếu thành công. |
| `unverified`, `skipped`, `error` | Chưa xác minh được, bỏ qua AI hoặc có lỗi. |

### Kết quả và việc đang làm

- Đã chạy đạt 97/97 kiểm thử hồi quy trên máy phát triển. Trong lần thử V8 với 6 tệp, API xác nhận nhãn cho 3 tệp, ứng dụng đối chiếu bổ sung 3 tệp. Lần kiểm tra sau khi tách V1 ghi nhận 1/3 và 2/3 tương ứng.
- Ba hồ sơ mẫu TXT, DOCX và PDF đều trích được 8/8 trường. Đây là dữ liệu cùng mẫu. Chưa xác nhận đầy đủ quy tắc bắt buộc của BM-03 với T5.
- Hạn chế đã thấy gồm Gantt chỉ nhận diện được tiêu đề trong nhóm trường, báo cáo ngày có thể thiếu các mục kết quả, khó khăn và kế hoạch. V8 chủ yếu dùng quy tắc trích xuất và AI chọn đoạn. Chưa hoàn thiện tóm tắt tự do có kiểm chứng.
- OCR tiếng Việt đang thử nghiệm riêng cho PNG, JPEG và PDF scan. Chưa xác nhận trên ảnh thực tế tại máy bàn giao. Phân tích CV chuyên biệt, xác minh chữ ký và tự động phê duyệt nằm ngoài khả năng hiện tại.

## V2 · Gợi ý xếp hạng ứng viên

Bản demo chỉ nhận bộ dữ liệu giả lập do V2-02 tạo. Từ 8 hồ sơ, giữ đủ 6 hồ sơ MATCH, loại FAIL và UNKNOWN. BGE-M3 tạo vector 1024 chiều. Chương trình tính cosine, làm tròn 6 chữ số, sắp giảm dần và giữ thứ tự gốc khi đồng điểm. Hồ sơ thiếu nội dung nằm cuối với điểm và hạng `null`. Điểm cosine thể hiện độ tương đồng văn bản, không phải xác suất trúng tuyển.

### Chạy demo bằng PowerShell

Mở cửa sổ mới tại thư mục chứa README. Cần Ollama phục vụ `bge-m3:latest` tại `127.0.0.1:11435`. Nếu chưa có dịch vụ ở cổng này, chạy lệnh sau trong một cửa sổ riêng và giữ cửa sổ mở. Nếu dùng kho model riêng, đặt `OLLAMA_MODELS` đúng đường dẫn trên máy trước khi khởi động.

```powershell
$env:OLLAMA_HOST="127.0.0.1:11435"; ollama serve
```

Trong cửa sổ chạy V2, kiểm tra danh sách model. Nếu thiếu BGE-M3, cài model bằng `ollama pull bge-m3` sau khi đã chọn đúng cổng và kho model.

```powershell
Set-Location .\V2\AI_Advisory
$env:OLLAMA_HOST="127.0.0.1:11435"
ollama list
py -3.12 -m venv .venv
& .\.venv\Scripts\python.exe -m pip install numpy==2.5.5
& .\.venv\Scripts\python.exe -X utf8 -m scripts.v2_02
& .\.venv\Scripts\python.exe -X utf8 -m scripts.v2_03_05 --demo
& .\.venv\Scripts\python.exe -X utf8 -m scripts.v2_06 --demo
& .\.venv\Scripts\python.exe -X utf8 -m scripts.v2_07 --demo --open
```

Sau khi xem bảng xếp hạng, nhấn Ctrl+C để dừng máy chủ demo rồi chạy kiểm thử tổng hợp.

```powershell
& .\.venv\Scripts\python.exe -X utf8 -m scripts.v2_08 --demo --open
```

Dữ liệu mẫu được tạo trong `data/`, kết quả nằm trong `outputs/`. Nếu kết quả hết hạn, chạy lại từ V2-03 đến V2-05 để tạo lượt mới. Giao diện chỉ dùng vai trò trường mô phỏng và kiểm tra quyền khi đọc. Không dùng để cung cấp dữ liệu thật.

### Kết quả và việc đang làm

- Đã đạt 33/33 ca kiểm thử kỹ thuật trên bộ mẫu, gồm 19 ca mô phỏng quyền và thời hạn, cùng 14 ca dữ liệu, xếp hạng và hiển thị. V2-08 dùng kết quả đã lưu và vector thử. Chưa đánh giá chất lượng gợi ý so với thứ tự gốc.
- Chưa tích hợp dữ liệu có phiên bản từ T2/T5, kết quả Strict Matching của T4, tài khoản và quyền thật. Cần kiểm thử tác vụ bất đồng bộ, lỗi từng lô và công bố kết quả toàn bộ tập khi xử lý xong.
- Theo SRS v1.2.5 mục 11, cần thống nhất quyền và mục đích SCHOOL_AI_ADVISORY, điều kiện bật tính năng và ngưỡng đánh giá trước khi thử nghiệm thực tế. Nhà trường quyết định đề xuất ứng viên.

## Ưu tiên tiếp theo và bàn giao

1. **V1 đang ưu tiên** — kiểm thử OCR tiếng Việt với ảnh chụp và PDF scan, đo sai lệch từng trường, chốt biểu mẫu và quy tắc với T5. Phối hợp T1 về quyền đọc và trạng thái quét tệp.
2. **V2 tạm dừng sau V2-08** — khi tiếp tục, lập bộ đánh giá độc lập nhiều ngành nghề, so sánh với thứ tự gốc và chốt tiêu chí với T4.
3. **Tích hợp chung** — thống nhất API, kiểm tra quyền thực tế, thử cài trên máy khác và đóng gói Docker. Chưa nghiệm thu trên hệ thống thật.

Chỉ dùng dữ liệu giả lập hoặc đã được cấp phép. Không commit môi trường Python, model, thông tin đăng nhập, hồ sơ cá nhân, cơ sở dữ liệu, log hoặc báo cáo sinh ra. Model và API local cần được thiết lập riêng. Kết quả nêu trên là các lần chạy trên máy phát triển.
