<!-- Cập nhật phân công ngày 24/12 theo Thuận; các số đo cũ chỉ phản ánh thời điểm báo cáo. -->

# Ma trận môi trường — LAI-Q01

Mốc ghi nhận 23/12/2026, SHA G0 `6a26863`. Chỉ thông số kỹ thuật cần thiết; không ghi tên máy, đường dẫn cá nhân, tài khoản hoặc thông tin đăng nhập. Dữ liệu là kết quả người phụ trách tự kiểm hoặc thông báo; ô chưa xác minh giữ nguyên trạng thái. Dung lượng trống thay đổi theo thời gian.

| Vai trò | OS / CPU / RAM | GPU / driver / CUDA | Ổ trống và công cụ | Khả năng / hạn chế |
|---|---|---|---|---|
| QA | Windows 11 Home; Ryzen 7 7840HS; RAM hệ thống khả dụng khoảng 15,2 GB | RTX 4050 Laptop 6141 MiB; driver 581.86; CUDA hỗ trợ 13.0 theo driver, toolkit chưa xác minh | C 6,33 GiB lúc 20:51 ngày 23/12 (trước đó 2,76 GiB lúc 15:07); Python 3.11.9; JDK 21.0.13.1 trong terminal workspace; Node 24.18.0; Compose 5.8.1 | Mock 8/8; đề xuất máy QA; Docker Engine chưa xác minh; ổ C trống thấp. |
| Leader | Windows 11 Home Single Language 26H2 64-bit; i5-11400H; RAM 24 GB | RTX 3050 Laptop 4 GB; driver 610.91; CUDA UMD 13.3, toolkit chưa xác nhận | C 48 GiB; D 224,5 GiB; Python 3.13.17 và 3.12.14 trong Codex; Java 17.0.21.1; Node 26.13.0; Docker Desktop 4.86.0, CLI 29.7.2, Compose 5.3.1 | Theo báo cáo: Docker Engine chưa kết nối, PyTorch chưa có trong môi trường đã kiểm tra; lịch và vai trò máy chờ chốt. |
| RAG | Windows 11 Pro; i5-11400H; RAM 16 GB | RTX 3050 Laptop 4 GB; driver 610.62; NVIDIA-SMI báo CUDA hỗ trợ 13.3 | C 38,8 GB; D 57,6 GB; Python 3.12.10; Java 25.0.4; Node chưa nhận lệnh; Docker CLI 29.9.2 | Theo báo cáo: demo local có thể chạy; mock 8/8 theo báo cáo; chưa kiểm tra train hoặc dựng độc lập; lịch chưa chốt. |
| Model / training | Windows 11 64-bit; Intel Core i7-12700H, 14 nhân; RAM 24 GB, hệ thống nhận 23,64 GB | NVIDIA RTX 4050 Laptop 6141 MiB; driver 565.90; NVIDIA-SMI báo CUDA 12.7; VRAM trống 124 MiB tại lần đo, có thể thay đổi | C 82,86 GB; D 104,54 GB; Python AI 3.11.9; JDK 21.0.13.1; Node 26.15.1, npm 11.21.3; Docker 29.10.2, Compose 5.8.1 | Theo báo cáo: mock 8/8, PyTorch 2.14.1+cu126 nhận CUDA; chưa có model package và chưa chốt lịch dùng máy. |
| Assistant / integration | macOS 13.6.6 Intel; Core i5 2,3 GHz, 2 nhân; RAM 8 GB | Intel Iris Plus 640, bộ nhớ động tối đa 1536 MB; không CUDA | Ổ trống khoảng 27 GiB tại lần kiểm tra; Python 3.12.16; JDK 21.0.8; Node 24.24.0; Docker CLI 27.3.1; Compose 2.30.3 | Toàn báo mock 8/8 trên bản trích SHA G0, ảnh log exit 0; fixture G1 xem trước–hủy theo báo cáo; Docker Engine, lịch và dựng G5 chưa xác minh. |

Baseline source G0 theo Leader: JDK 21, Node 24. Môi trường khác baseline chỉ là thông tin cần phối hợp, chưa tự thay đổi. CUDA driver support không xác nhận đã cài CUDA Toolkit; phiên bản CLI/Compose không chứng minh Engine chạy.

## Đề xuất máy cũ — lịch sử trước quyết định 24/12

- Training: máy Model báo VRAM trống 124 MiB tại lần đo gần nhất; cần đo lại khi sử dụng. Chờ lịch và model package, Leader quyết định.
- Inference và demo: RAG báo đã thử local; cần đối chiếu model, tải, lịch và kết quả thật trước khi chọn.
- Kiểm thử: QA có thể thực hiện mock và chuẩn bị case; cần tính giới hạn ổ C còn trống.
- Dựng lại độc lập: chưa chỉ định; đề xuất người nhận khác người đóng gói và có đủ tài nguyên.

## Trạng thái G0

QA: Leader đã xác nhận G0 cá nhân đạt; mock 8/8. RAG: báo mock 8/8, có ảnh tổng hợp, chưa có log test gốc. Model: báo G0 8/8, chờ minh chứng trực tiếp và model package; Assistant: Toàn cung cấp ảnh log mock 8/8 trên máy thứ hai, bản trích SHA G0; chưa tự kiểm máy. Leader chốt 4/4 và G0 chung sau khi đủ bằng chứng; không tự đánh dấu đạt.

## Chuẩn bị G2 — chưa triển khai

- Chờ Thuận duyệt phạm vi môi trường test, máy chạy, cổng, cache/volume và cách quay lại; không sửa Compose chung khi chưa được giao.
- Kiểm tra phiên bản artifact/model/RAG, cách khởi động và readiness khi Hậu/Hưng/Toàn bàn giao; ghi từng đầu vào còn thiếu.
- Chỉ thử offline, dừng provider và khôi phục trong môi trường được phép, theo quy trình được duyệt. Không mở cổng DB ra ngoài hoặc dùng token demo cho dịch vụ thật.

## Bổ sung đề xuất phân bổ — chờ Thuận duyệt

- Training: xem xét máy Hậu; cần đo lại VRAM trống, xác nhận lịch và model package. Số 124 MiB trống đã báo là số tức thời, không khẳng định đủ tài nguyên.
- Inference/demo: xem xét máy Hưng sau khi xác nhận model, tải, phiên bản và lịch; cần xử lý chênh lệch JDK/Node theo thống nhất, không tự sửa repo.
- QA/mock: máy Quang đã có G0 cá nhân được xác nhận; kiểm tra lại ổ trống trước khi chuẩn bị môi trường.
- Kiểm thử độc lập/dựng lại: xem xét Toàn theo điều kiện, lịch và môi trường; mock 8/8 trên máy Toàn đã có ảnh log. Chưa xác minh máy đáp ứng dựng G5 hoặc model thật.
- Các thời điểm dung lượng/VRAM đều có thể thay đổi; CLI và Compose không chứng minh Docker Engine hoạt động. Thuận quyết định phân bổ và xác nhận G0 nhóm.
## Phân công dự kiến được Thuận chốt — 24/12/2026

Phần đề xuất chờ duyệt phía trên là lịch sử. Theo phản hồi mới của Thuận:

| Thành viên | Vai trò dự kiến |
|---|---|
| Hậu | Training và model inference |
| Hưng | RAG, embedding và retrieval |
| Toàn | Java, frontend và integration |
| Quang | QA, Evaluation, Docker và benchmark |
| Thuận | Integration review và dựng lại độc lập |

Đây là phân công dự kiến, không khẳng định các máy đủ tài nguyên cho mọi tác vụ. Lịch sử dụng, VRAM thực tế, ổ trống và Docker Engine từng máy cần xác nhận khi sử dụng; số liệu trong bảng lịch sử là tại thời điểm báo cáo. Máy Quang đã chạy Docker Engine và MySQL sandbox ngày 24/12, không suy ra trạng thái hiện tại hoặc Engine máy khác.
