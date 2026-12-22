
# UT.Bridora Local AI API

## 1. Thông tin sản phẩm

- Tên: UT.Bridora Local AI v0.1
- Phiên bản API: 0.1.0
- Dự án: UTBridora
- Phụ trách huấn luyện và triển khai AI: Hậu
- Phụ trách đọc tài liệu và tích hợp RAG: Hưng
- Trạng thái: Proof of Concept (PoC)
- Ngày triển khai: 21/12/2026

## 2. Mục tiêu

Xây dựng mô hình AI chạy local, hỗ trợ phân tích
nội dung tài liệu tiếng Việt mà không phụ thuộc
vào các API AI bên ngoài trong quá trình suy luận.

Các chức năng:

- Nhận diện loại tài liệu.
- Trích xuất thông tin.
- Hỏi đáp dựa trên nội dung tài liệu.
- Nhận biết thông tin còn thiếu.
- Hỗ trợ trích dẫn nguồn tài liệu.
- Phân tích nhiều đoạn văn bản.

API không trực tiếp nhận hoặc đọc file PDF,
Word hay TXT. Phần đọc file và truy xuất nội dung
liên quan do module Document Reader/RAG đảm nhiệm.

## 3. Công nghệ sử dụng

- Python 3.11
- PyTorch
- Transformers
- PEFT
- BitsAndBytes
- Qwen2.5-1.5B-Instruct
- QLoRA
- FastAPI
- Uvicorn
- REST API
- JSON

Base Model revision:

    989aa7980e4cf806f80c7fef2b1adb7bc71aa306

## 4. Kiến trúc tích hợp

    PDF / Word / TXT
            |
            v
    Document Reader (Hung)
            |
            v
    Chunking / RAG (Hung)
            |
            v
    Python Client
            |
            v
    REST API - Port 18092
            |
            v
    Local AI Model (Hau)
            |
            v
    JSON Response

## 5. Yêu cầu môi trường

Môi trường đã kiểm thử:

- Windows 11
- Python 3.11
- NVIDIA GeForce RTX 4050 Laptop GPU
- VRAM: 6 GB
- RAM: 23.64 GB

Môi trường Python của máy nhận cần được cài đặt
đúng các thư viện và phiên bản tương thích CUDA.

Gói mô hình không phải chương trình EXE độc lập.

Cần kiểm thử lại khả năng tương thích GPU và
môi trường Python trên máy của người nhận.

## 6. Gói mô hình

Gói mô hình mặc định trên máy Hậu:

    D:\UTBridora-AI-Lab\model-packages\
    UTBridora-Local-AI-v0.1

Gói bao gồm:

- Base Model.
- QLoRA Adapter.
- Chương trình suy luận local.
- Manifest kiểm tra tính toàn vẹn.
- Báo cáo huấn luyện.
- Thông tin môi trường Python.

Không đưa toàn bộ Base Model vào GitHub.

Khi sử dụng trên máy khác, cấu hình biến môi trường
UTBRIDORA_MODEL_PACKAGE trỏ đến thư mục mô hình
thực tế trên máy đó.

## 7. Khởi động Local AI Server

Mở PowerShell tại thư mục ml/document-reader,
sử dụng môi trường Python đã cài đặt đầy đủ
các thư viện cần thiết.

Thiết lập đường dẫn mô hình:

    $env:UTBRIDORA_MODEL_PACKAGE = "D:\UTBridora-AI-Lab\model-packages\UTBridora-Local-AI-v0.1"

Thiết lập chế độ offline:

    $env:HF_HUB_OFFLINE = "1"
    $env:TRANSFORMERS_OFFLINE = "1"
    $env:HF_HUB_DISABLE_TELEMETRY = "1"

Khởi động server:

    python -m uvicorn local_api:app --app-dir .\api --host 127.0.0.1 --port 18092 --workers 1 --no-access-log

Địa chỉ mặc định:

    http://127.0.0.1:18092

Swagger:

    http://127.0.0.1:18092/docs

Swagger có thể cần Internet để tải các tài nguyên
giao diện, mặc dù mô hình và REST API chạy offline.

## 8. Danh sách Endpoint

| Method | Endpoint | Description |
|---|---|---|
| GET | /health | Kiểm tra dịch vụ |
| GET | /ready | Kiểm tra trạng thái mô hình |
| POST | /v1/analyze | Phân tích tài liệu |

OpenAPI Contract:

    api/contracts/openapi.json

## 9. Request Schema

Endpoint:

    POST /v1/analyze

Content-Type:

    application/json

Request body ví dụ:

    {
      "question": "Sinh viên đã làm gì?",
      "contexts": [
        {
          "id": "REPORT001",
          "page": 2,
          "text": "Sinh viên đã triển khai Docker."
        }
      ]
    }

DocumentContext chấp nhận page hoặc section,
nhưng không sử dụng cả hai cùng lúc.

Ví dụ với tài liệu không có số trang:

    {
      "id": "REPORT002",
      "section": "Kết quả thực hiện",
      "text": "Website đã được triển khai."
    }

## 10. Response Schema

Ví dụ minh họa:

    {
      "status": "success",
      "model": "UT.Bridora Local AI v0.1",
      "answer": "Sinh viên đã triển khai Docker. Nguồn: [REPORT001, trang 2].",
      "sources": [
        "[REPORT001, trang 2]"
      ],
      "source_check": "matched",
      "seconds": 3.5,
      "generated_tokens": 30
    }

Trạng thái source_check:

- matched: Có nhãn nguồn trùng với đầu vào.
- missing: Không tìm thấy nhãn nguồn hợp lệ.
- unknown_reference: Có tham chiếu ngoài nguồn đầu vào.

Matched không bảo đảm câu trả lời đúng hoặc
đã trích dẫn đầy đủ bằng chứng.

## 11. Tích hợp bằng Python Client

Client được lưu tại:

    api/client.py

Đặt client.py cùng thư mục với chương trình
cần tích hợp hoặc cấu hình import phù hợp.

Ví dụ:

    from client import analyze_document

    contexts = [
        {
            "id": "DOC001",
            "page": 1,
            "text": "Website sử dụng Docker."
        }
    ]

    result = analyze_document(
        question="Website sử dụng công nghệ gì?",
        contexts=contexts
    )

    print(result["answer"])
    print(result["sources"])
    print(result["source_check"])

Python Client sử dụng thư viện chuẩn urllib.

Client không cần tải Base Model, PyTorch hoặc
QLoRA Adapter để gửi yêu cầu HTTP.

## 12. Giới hạn dữ liệu đầu vào

- Question: tối đa 1000 ký tự.
- Contexts: từ 1 đến 4 đoạn văn bản.
- Text mỗi context: tối đa 6000 ký tự.
- Document ID: tối đa 64 ký tự.
- Section: tối đa 80 ký tự.
- Page: số nguyên lớn hơn hoặc bằng 1.
- Mỗi context phải có page hoặc section.

Runtime hiện tại giới hạn đầu vào ở 2048 tokens
và sinh tối đa 192 tokens.

Giới hạn ký tự của API không thay thế giới hạn
token của mô hình. RAG phải chọn nội dung liên quan
và kiểm soát tổng kích thước ngữ cảnh.

## 13. Xử lý lỗi

| HTTP Code | Ý nghĩa |
|---|---|
| 200 | Yêu cầu xử lý thành công |
| 422 | Dữ liệu đầu vào không hợp lệ |
| 500 | Lỗi suy luận mô hình |
| 503 | Mô hình chưa sẵn sàng hoặc đang bận |

Server chỉ xử lý một yêu cầu suy luận
tại một thời điểm.

Client hiện có timeout 120 giây.

Không tự động gửi lại liên tục khi server đang bận.

## 14. Bảo mật và triển khai

Phiên bản hiện tại chỉ lắng nghe tại:

    127.0.0.1:18092

Client và Server phải chạy cùng máy với cấu hình này.

Không công khai API trực tiếp ra Internet.

Phiên bản PoC chưa có:

- Authentication.
- Authorization.
- Rate limiting hoàn chỉnh.
- HTTPS.
- Hệ thống kiểm toán production.

Dữ liệu đầu vào và phản hồi lỗi có thể chứa
nội dung tài liệu. Chỉ sử dụng dữ liệu được cấp
quyền và tránh ghi log thông tin nhạy cảm.

Nội dung tài liệu phải được xem là dữ liệu
không đáng tin cậy, không phải chỉ dẫn hệ thống.

## 15. Kết quả kiểm thử

Đã thực hiện:

- Huấn luyện QLoRA trên GPU RTX 4050.
- Suy luận mô hình bằng Python.
- Kiểm tra tính toàn vẹn gói mô hình.
- Suy luận khi ngắt Internet.
- Kiểm thử REST API.
- Kiểm thử REST API khi ngắt Internet.
- Kiểm thử Python Client.

Kết quả kiểm thử trên máy nhận chưa thực hiện.

## 16. Giới hạn của mô hình v0.1

- Dataset chỉ có 50 mẫu giả lập.
- Chỉ có 40 mẫu dùng để huấn luyện.
- Có thể đưa ra kết luận sai về căn cứ chữ ký.
- Có thể thiếu nguồn khi phân tích nhiều trang.
- Có thể không đúng định dạng nguồn theo section.
- Có thể sinh thêm nội dung không cần thiết.
- Không bảo đảm độ chính xác của mọi câu trả lời.

Không dùng mô hình để tự động phê duyệt hồ sơ
hoặc xác nhận giá trị pháp lý của chữ ký.

Cần người kiểm tra lại kết quả phân tích.

## 17. Phân công trách nhiệm

Hậu:

- Chuẩn bị Dataset.
- Huấn luyện mô hình.
- Đánh giá mô hình.
- Đóng gói mô hình.
- Phát triển API và Python Client.
- Cải tiến chất lượng suy luận.

Hưng:

- Đọc PDF, Word và TXT.
- Trích xuất văn bản.
- Chia nhỏ tài liệu.
- Xây dựng RAG và truy xuất nội dung.
- Quản lý nguồn tài liệu.
- Gọi Local AI API.
- Hiển thị và kiểm tra kết quả.

## 18. Hướng phát triển v0.2

- Mở rộng Dataset lên 600 mẫu.
- Xây dựng bộ Test độc lập lớn hơn.
- Cải thiện khả năng nhận biết thiếu thông tin.
- Cải thiện suy luận về căn cứ chữ ký.
- Cải thiện trích dẫn nhiều nguồn.
- So sánh mô hình 1.5B và 3B.
- Duy trì API tương thích với module RAG.

Các mục tiêu v0.2 chưa phải kết quả đã đạt được.
