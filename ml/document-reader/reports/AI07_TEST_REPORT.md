
# BÁO CÁO NGHIÊN CỨU, HUẤN LUYỆN VÀ KIỂM THỬ
# UT.BRIDORA LOCAL AI V0.1

## 1. Thông tin chung

- Dự án: UTBridora
- Người thực hiện: Hậu
- Nhiệm vụ: Nghiên cứu và huấn luyện AI chạy local
- Ngày thực hiện: 21/12/2026
- Phiên bản sản phẩm: v0.1
- Trạng thái: Proof of Concept (PoC)

## 2. Mục tiêu nghiên cứu

Nghiên cứu khả năng thay thế việc phụ thuộc vào
API AI bên ngoài bằng mô hình ngôn ngữ được
fine-tune và triển khai trên phần cứng cá nhân.

Mục tiêu bao gồm:

- Xây dựng Dataset tiếng Việt.
- Huấn luyện mô hình bằng QLoRA.
- Kiểm thử khả năng phân tích tài liệu.
- Đánh giá Base Model và Fine-tuned Model.
- Đóng gói mô hình chạy offline.
- Xây dựng REST API.
- Chuẩn bị tích hợp với Document Reader và RAG.

## 3. Môi trường thực nghiệm

| Thành phần | Thông số |
|---|---|
| Hệ điều hành | Windows 11 |
| CPU | Intel Core i7-12700H |
| RAM | 23.64 GB |
| GPU | NVIDIA RTX 4050 Laptop GPU |
| VRAM | 6 GB |
| NVIDIA Driver | 565.90 |
| Python | 3.11 |
| PyTorch | CUDA-enabled |
| Repository | utbridora |
| Git Branch | feature/ai-finetuning-hau |

Mã nguồn hiện được phát triển trên nhánh local.

Chưa push lên repository GitHub của nhóm
do chưa được cấp quyền phù hợp.

## 4. Mô hình nền

- Model: Qwen/Qwen2.5-1.5B-Instruct
- Revision: 989aa7980e4cf806f80c7fef2b1adb7bc71aa306
- Phương pháp fine-tuning: QLoRA
- Quantization: NF4 4-bit
- Compute datatype: BFloat16

Mô hình nền được tải từ nguồn có sẵn,
không huấn luyện mô hình ngôn ngữ từ đầu.

## 5. Xây dựng Dataset

Dataset gồm 50 mẫu giả lập tiếng Việt.

| Tập dữ liệu | Số mẫu |
|---|---:|
| Train | 40 |
| Validation | 5 |
| Test | 5 |
| Tổng | 50 |

Các nhóm dữ liệu:

- Document type: 10 mẫu.
- Extraction: 10 mẫu.
- Grounded QA: 10 mẫu.
- Missing information: 10 mẫu.
- Signature: 10 mẫu.

Kết quả kiểm tra Dataset:

- Không trùng nhóm giữa các tập.
- Không trùng chính xác dữ liệu đầu vào.
- Tất cả mẫu đáp ứng giới hạn token kiểm tra.
- Độ dài tối đa quan sát được: 189 tokens.

Dataset chưa đại diện đầy đủ cho các loại
tài liệu nghiệp vụ thực tế.

## 6. Cấu hình huấn luyện

| Tham số | Giá trị |
|---|---|
| Epoch | 3 |
| Optimizer steps | 30 |
| Learning rate | 0.0001 |
| Max sequence length | 256 |
| Micro-batch size | 1 |
| Gradient accumulation | 4 |
| LoRA rank | 8 |
| LoRA alpha | 16 |
| LoRA dropout | 0.05 |
| Target modules | q_proj, v_proj |

## 7. Kết quả huấn luyện

| Thông số | Giá trị |
|---|---:|
| Tổng số tham số thống kê | 1.544.803.840 |
| Tham số được huấn luyện | 1.089.536 |
| Tỷ lệ tham số huấn luyện | 0.0705% |
| Thời gian vòng huấn luyện | 40.88 giây |
| Peak allocated VRAM | 2054.04 MiB |
| Thay đổi trọng số được theo dõi | 0.0029042852 |

Validation Loss:

| Giai đoạn | Loss |
|---|---:|
| Trước huấn luyện | 0.9074 |
| Epoch 1 | 0.5555 |
| Epoch 2 | 0.4157 |
| Epoch 3 | 0.3356 |

Validation Loss giảm khoảng 63%.

Điều này chứng minh quá trình tối ưu trọng số
đã diễn ra và mô hình học được từ Dataset.

Validation Loss giảm không chứng minh
mô hình luôn trả lời đúng trên dữ liệu thực tế.

Peak allocated VRAM là bộ nhớ CUDA do PyTorch
ghi nhận, không phải tổng bộ nhớ GPU toàn hệ thống.

## 8. Đánh giá Base Model và Fine-tuned Model

Đánh giá trên 5 mẫu test giả lập được giữ riêng
khỏi quá trình huấn luyện.

Kết quả chấm thủ công theo rubric 20 điểm:

| Mô hình | Điểm |
|---|---:|
| Base Model | 12/20 |
| Fine-tuned Model | 17/20 |

Fine-tuned Model cải thiện về khả năng
trích dẫn nguồn và định dạng câu trả lời.

Mức tăng điểm chủ yếu đến từ trích dẫn nguồn.

Chưa chứng minh được sự cải thiện tương ứng
về độ chính xác nội dung hoặc suy luận.

Một trường hợp hỏi tên mô hình AI cụ thể
vẫn bị trả lời sai sau fine-tuning.

Thời gian suy luận trung bình trên 5 mẫu:

- Base Model: 1.353 giây.
- Fine-tuned Model: 2.140 giây.

Bộ test có kích thước nhỏ, không đủ để kết luận
về độ chính xác tổng thể của mô hình.

## 9. Đóng gói mô hình

Tên sản phẩm:

    UT.Bridora Local AI v0.1

Các thành phần:

- Base Model.
- QLoRA Adapter.
- Local tokenizer.
- Chương trình suy luận.
- Manifest kiểm tra SHA-256.
- Báo cáo huấn luyện.
- Thông tin môi trường chạy.

Gói mô hình đã vượt qua kiểm tra tính toàn vẹn.

## 10. Kiểm thử offline

Đã kiểm thử chương trình suy luận local
trong điều kiện ngắt hoàn toàn Internet.

Kết quả:

- Package integrity: PASS.
- Base Model loading: PASS.
- LoRA Adapter loading: PASS.
- CUDA inference: PASS.
- Local question answering: PASS.

Thời gian offline smoke test: 2.795 giây.

Người thực hiện cũng xác nhận đã ngắt Internet
trước khi khởi động và kiểm thử REST API offline.

## 11. Kiểm thử REST API

Server:

    http://127.0.0.1:18092

Các endpoint:

- GET /health
- GET /ready
- POST /v1/analyze

| ID | Nội dung | HTTP | Chất lượng | Thời gian |
|---|---|---:|---|---:|
| TC01 | Trích xuất thông tin | 200 | PASS | 6.846s |
| TC02 | Nhận biết thiếu thông tin | 200 | PASS | 5.542s |
| TC03 | Căn cứ chữ ký | 200 | FAIL | 3.560s |
| TC04 | Nhiều đoạn tài liệu | 200 | PARTIAL | 7.019s |
| TC05 | Nguồn theo tên mục | 200 | PARTIAL | 5.716s |
| TC06 | Dữ liệu không hợp lệ | 422 | PASS | N/A |
| TC07 | REST API offline | 200 | PARTIAL | 3.132s |

Tổng hợp chất lượng theo tiêu chí test case:

- PASS: 3/7.
- PARTIAL: 3/7.
- FAIL: 1/7.

Cả 7 trường hợp đều nhận được mã HTTP phù hợp
với kiểm thử chức năng API đã thiết kế.

Thời gian suy luận trung bình:
5.3025 giây trên 6 yêu cầu có suy luận.

Các tỷ lệ trên không phải độ chính xác tổng thể
của mô hình ngôn ngữ.

## 12. Các lỗi đã phát hiện

### BUG-001: Suy luận sai về căn cứ chữ ký

Test case: TC03.

AI kết luận đủ căn cứ xác nhận đã ký mặc dù
tài liệu chỉ chứa yêu cầu ký tên.

Mức độ ảnh hưởng: Cao.

Hướng cải thiện:

- Bổ sung dữ liệu về bằng chứng và yêu cầu.
- Kiểm thử thêm tình huống phản ví dụ.
- Không cho phép tự động phê duyệt hồ sơ
  chỉ dựa trên câu trả lời của AI.

### BUG-002: Thiếu nguồn trích dẫn

Test case: TC04.

AI tổng hợp đúng nội dung từ hai trang
nhưng chỉ trích dẫn trang thứ nhất.

Mức độ ảnh hưởng: Trung bình.

Hướng cải thiện:

- Bổ sung mẫu tổng hợp nhiều nguồn.
- Huấn luyện định dạng trích dẫn đầy đủ.
- Đánh giá nguồn theo từng nhận định.

### BUG-003: Sai định dạng nguồn theo tên mục

Test case: TC05.

AI nhận diện đúng nội dung nhưng không sinh
đầy đủ nhãn nguồn định dạng section.

Mức độ ảnh hưởng: Trung bình.

Hướng cải thiện:

- Bổ sung Dataset cho Word và TXT.
- Tăng mẫu sử dụng section thay cho page.

### BUG-004: Sinh nội dung không cần thiết

Test case: TC07.

AI trả lời đúng các công nghệ được hỏi,
nhưng bổ sung văn bản ngoài yêu cầu.

Mức độ ảnh hưởng: Thấp trong PoC.

Hướng cải thiện:

- Tăng chất lượng Dataset.
- Chuẩn hóa prompt.
- Đánh giá tính liên quan và đầy đủ của đáp án.

## 13. Kiểm thử Python Client

Đã kiểm thử client.py gọi các endpoint:

- /health: PASS.
- /ready: PASS.
- /v1/analyze: PASS.

Nội dung trích xuất:

- Spring Boot.
- PostgreSQL.
- Docker Compose.
- Nginx.

Nguồn:

    [CLIENT001, trang 1]

Source check: matched.

Thời gian suy luận: 5.593 giây.

Generated tokens: 36.

Kết quả chứng minh chương trình Python khác
có thể sử dụng mô hình thông qua HTTP và JSON.

## 14. Sản phẩm đã xây dựng

- Dataset tiếng Việt.
- Chương trình kiểm định Dataset.
- Chương trình huấn luyện QLoRA.
- QLoRA Adapter.
- Chương trình so sánh mô hình.
- Gói mô hình AI chạy local.
- Chương trình suy luận offline.
- REST API Server.
- Python Client.
- OpenAPI Contract.
- Tài liệu hướng dẫn tích hợp.
- Báo cáo kiểm thử.

## 15. Giới hạn nghiên cứu

- Dataset nhỏ và chủ yếu là tình huống giả lập.
- Bộ test độc lập ban đầu chỉ gồm 5 mẫu.
- Chưa đánh giá trên tập tài liệu thực tế lớn.
- Chưa kiểm thử tải đồng thời quy mô lớn.
- Chưa triển khai production.
- Chưa kiểm thử trên máy của người nhận.
- Chưa tích hợp hoàn chỉnh module RAG của Hưng.
- Chưa có cơ chế xác minh ngữ nghĩa nguồn dẫn.
- API chưa có cơ chế xác thực người dùng.

## 16. Hướng phát triển v0.2

- Nâng Dataset lên 600 mẫu.
- Xây dựng bộ test độc lập gồm 90 mẫu.
- Tăng dữ liệu về thiếu thông tin.
- Tăng tình huống suy luận chữ ký.
- Cải thiện trích dẫn nhiều nguồn.
- Tăng khả năng nhận diện mâu thuẫn tài liệu.
- So sánh mô hình 1.5B và 3B.
- Tối ưu chất lượng với giới hạn GPU 6 GB.
- Tích hợp RAG của Hưng.
- Duy trì API Contract tương thích.

## 17. Kết luận

Nghiên cứu đã chứng minh tính khả thi của việc
fine-tune một mô hình ngôn ngữ nhỏ bằng QLoRA
trên phần cứng máy tính cá nhân.

Sản phẩm UT.Bridora Local AI v0.1 đã có khả năng
suy luận local, chạy offline và cung cấp REST API
cho các ứng dụng Python khác.

Mô hình đủ điều kiện làm nguyên mẫu nghiên cứu
và chuẩn bị bàn giao thử nghiệm.

Chưa đủ bằng chứng để triển khai như một
hệ thống ra quyết định tự động trong production.

## 18. Bằng chứng thực nghiệm

Báo cáo huấn luyện chính:

    outputs/full_1797846906299598500/training_report.json

Báo cáo so sánh mô hình:

    reports/comparison_1797847715057013600.json

Báo cáo kiểm tra Dataset:

    reports/dataset_validation.json

API Contract:

    api/contracts/openapi.json

Python Client:

    api/client.py

Tài liệu tích hợp:

    api/README.md

Các kết quả REST API và offline test được
tổng hợp từ log PowerShell và Swagger
do người thực hiện cung cấp.

Cần lưu bổ sung log gốc khi đóng gói bàn giao.
