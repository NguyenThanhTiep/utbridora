# UTBridora Local AI Assistant

**Bắt đầu tại [trang giao việc](team/HANDOFF.md).** Thuận có checklist phát hành và tin nhắn gửi nhóm. Thành viên chọn phiếu theo tên để lấy mã task đầu tiên, lệnh, tiêu chí nghiệm thu, người nhận kết quả và prompt cho agent. Nhánh tích hợp là `feature/ai-local-assistant`. Tạo nhánh cá nhân từ SHA Thuận công bố.

[Lịch chung và thứ tự bàn giao](team/IMPLEMENTATION_PLAN.md) · [G0 Nền tảng](team/IMPLEMENTATION_PLAN.md#g0) → [G1 Pilot](team/IMPLEMENTATION_PLAN.md#g1) → [G2 Core](team/IMPLEMENTATION_PLAN.md#g2) → [G3 Trợ lý](team/IMPLEMENTATION_PLAN.md#g3) và [G4 Bản nháp](team/IMPLEMENTATION_PLAN.md#g4) → [G5 Bàn giao](team/IMPLEMENTATION_PLAN.md#g5)

**Ngay ở G0, cả năm người có thể bắt đầu kiểm tra song song.** Trong phiếu cá nhân, mở mã task được giao. Khi một bước cần người khác bàn giao, tiếp tục các bước độc lập và ghi rõ phần chờ vào [PROGRESS](team/PROGRESS.md). Toàn có thể dựng bản xem trước G4 từ G1. Quang chuẩn bị kiểm thử G5 từ đầu.

| Người phụ trách | Mở phiếu | Nơi làm việc trong `ai-local-assistant/` | Giao cho |
|---|---|---|---|
| Thuận · Leader | [00-THUAN](team/00-THUAN.md) | `team/` lịch và tiến độ, `docs/` quyết định, `contracts/` giao diện chung | Cả đội |
| Hậu · Team A | [01-HAU](src/model/01-HAU.md) | `src/model/` huấn luyện, nạp adapter và API suy luận | Hưng, Toàn, Quang |
| Hưng · Team A | [02-HUNG](src/rag/02-HUNG.md) | `src/rag/` đọc file, chia đoạn, truy xuất và trích nguồn | Hậu, Toàn |
| Toàn · Team B | [03-TOAN](src/assistant/03-TOAN.md) | `src/assistant/` điều phối Python và kết nối model. Java và React theo bảng bên dưới | Quang |
| Quang · Team B | [04-QUANG](qa/04-QUANG.md) | `qa/` mock, kiểm thử và đo hiệu năng. Cấu hình mẫu tại [.env.example](.env.example) | Thuận |

## Cây thư mục hiện tại

```text
utbridora/
├── AGENTS.md                       Quy tắc áp dụng cho cả nhánh
├── README.md                       Hướng dẫn chạy Core Platform
├── ai-local-assistant/
│   ├── README.md                   Mở file này đầu tiên
│   ├── .env.example                Cấu hình mẫu
│   ├── src/
│   │   ├── model/                  01-HAU.md
│   │   ├── rag/                    02-HUNG.md
│   │   └── assistant/              03-TOAN.md
│   ├── contracts/                  API_CONTRACT.md, openapi.json, examples/
│   ├── qa/                         04-QUANG.md, TEST_PLAN.md, mock.py, test_mock.py
│   ├── team/                       HANDOFF.md, 00-THUAN.md, lịch và tiến độ
│   └── docs/                       Thiết lập, kiến trúc, kế hoạch và tài liệu nghiên cứu
├── src/                            Spring Boot, nghiệp vụ và test Java
├── web-demo/                       React và Playwright
├── ml/assistant/                   Bộ phân loại ý định và Q&A sẵn có
└── ai-service/                     Dịch vụ semantic matching của T4
```

Gói ZIP dùng để họp và thử mock, gồm `AGENTS.md` và `ai-local-assistant/`. Giải nén riêng. Để phát triển, mở **gốc checkout utbridora** trong IDE để agent đọc được cả Java, React và quy tắc chung.

## Đặt đoạn mã vào đâu?

Ở G0, ba thư mục trong `src/` mới có phiếu giao việc. Các đường dẫn đích bên dưới dành cho PR của từng người. Chỉ tạo thư mục con khi có mã hoặc dữ liệu mẫu đã duyệt. Giữ cấu trúc import tương đối của từng PoC và thử lại trên nhánh cá nhân.

| Đoạn mã hoặc dữ liệu | Vị trí đích tính từ gốc repo |
|---|---|
| Hậu lấy từ `238eda6:ml/document-reader/` | `ai-local-assistant/src/model/` giữ các nhánh con `training/`, `inference/`, `api/`, `evaluation/`, `configs/` và script tạo/kiểm dữ liệu ở `data/` |
| Hưng lấy từ `01c0e19:ai-service/ai-local/V1/AI_Document_Assistant/` | `ai-local-assistant/src/rag/` giữ `app/`, `scripts/`, `tests/` và `requirements.txt`. V2 Advisory là phạm vi riêng |
| Toàn viết Python nhận yêu cầu, gọi retrieval/model, chuẩn hóa câu trả lời | `ai-local-assistant/src/assistant/` |
| Toàn nối phiên, quyền, bộ nhớ, kiểm tra kết quả và logic Java | `src/main/java/vn/utbridora/auth/partner/` cạnh `AssistantController.java`. T5 giữ kiểm tra và lưu DRAFT tại `modules/cooperation/` |
| Toàn hiển thị chat, trích dẫn, form xem trước | `web-demo/src/components/PortalAssistant.tsx` và `web-demo/src/modules/cooperation/demand/DemandEditor.tsx` |
| Unit test của model, RAG, assistant | `tests/` trong từng module. Test Java tại `src/test/java/`, UI tại `web-demo/tests/` |
| Quang thử giao tiếp giữa các module | `ai-local-assistant/qa/`. Request JSON giả lập dùng chung tại `ai-local-assistant/contracts/examples/` |
| Model, adapter, index SQLite và nội dung upload | Kho được duyệt ngoài Git. Cấu hình đường dẫn theo máy. Chỉ đưa manifest đã duyệt vào PR |

Ví dụ với yêu cầu “Tuyển 5 thực tập sinh Java”, Toàn xử lý ý định và hỏi lại trường còn thiếu, Hậu cung cấp suy luận khi cần. Nếu có file, Hưng trả đoạn có vị trí nguồn trong phạm vi được phép. Java kiểm danh mục và quyền. Người dùng sửa trên form rồi xác nhận lưu. Quang kiểm tra hủy, lưu đúng một lần và lỗi model.

## Chạy mock trong hai phút

Mở PowerShell ở thư mục **chứa** `ai-local-assistant/` trong repo hoặc bản giải nén. Dùng Python 3.11 hoặc 3.12.

```powershell
python -B ai-local-assistant/qa/test_mock.py
python -B ai-local-assistant/qa/mock.py
```

Kỳ vọng 8 test qua. Server mock chạy tại `127.0.0.1:18093`. Dừng bằng Ctrl+C. [Cách gửi request từ PowerShell và tạo nhánh cá nhân](docs/SETUP.md).

## Chọn tài liệu theo việc cần làm

- **Điều phối** · [Giao việc và mở PR](team/HANDOFF.md) · [Phân công G0–G5 trong 3–5 ngày](team/IMPLEMENTATION_PLAN.md) · [Cập nhật tiến độ](team/PROGRESS.md)
- **Giao cho agent** · File vai trò của Thuận → [AGENTS.md](../AGENTS.md) → README này → [Kế hoạch Local AI](docs/PLAN.md) → [Nghiên cứu tham khảo](docs/RESEARCH.md) → phiếu cá nhân ở bảng trên. Dùng lịch sprint và đường dẫn hiện tại khi ví dụ nghiên cứu khác với thực tế.
- **Tích hợp** · [Phạm vi MVP](docs/REQUIREMENTS.md) · [Kiểm kê code](docs/REPO_AUDIT.md) · [Kiến trúc](docs/ADR.md) · [Quy tắc dữ liệu](docs/DATA_POLICY.md)
- **Kiểm thử** · [Hợp đồng API](contracts/API_CONTRACT.md) · [OpenAPI](contracts/openapi.json) · [Mẫu tạo nhu cầu](contracts/examples/draft.json) · [Ca nghiệm thu](qa/TEST_PLAN.md)

Khi báo cáo, dẫn file, SHA, lệnh và kết quả. Phân biệt mock, rule, model thật và E2E. Đưa thay đổi về quyền, schema, runtime, dependency chung hoặc phạm vi dữ liệu cho Thuận duyệt trước khi thực hiện.
