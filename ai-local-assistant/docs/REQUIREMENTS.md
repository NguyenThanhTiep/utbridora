# Phạm vi MVP và truy vết

Dùng SRS tổng thể v1.2.4 (docs/srs), Contract Pack B01–B06 v1.1 và docs/contracts/v1.1/permission_matrix.csv theo quyết định ngày 13/11 trong docs/contracts/README.md. Tệp Leader cung cấp mang tên UTBridora_SRS_v1.2.5_Phan_phat_trien.docx, ngày tổng hợp 04/12/2026, SHA-256 5c91a9eb090c665d1021a59cd6d99bdcbe4c4b0773520205ec54ef88f3ef4d5d. Đây là phần bổ sung cho v1.2.4. Leader giữ bản gốc, thành viên xin quyền khi cần.

SRS v1.2.5 §11, 125-AI-01..06 và CT125-13 áp dụng advisory của trường sau school run COMPLETED, mặc định tắt. Snapshot tối đa 24 giờ chỉ cho advisory. §15 và CT125-12 yêu cầu khóa quyền, purpose, retention. Trợ lý hội thoại và đề xuất nhu cầu thuộc kế hoạch Local AI được Leader giao. Cần PM/Team Code xác nhận amendment và quyền xử lý trước khi bật ngoài thử nghiệm fixture. AI soạn hồ sơ danh bạ, chấm điểm và quyết định tuyển nằm ngoài sprint.

| ID | Ai và hành vi | Điều kiện đạt |
|---|---|---|
| LAI-01 | Khách đọc FAQ công khai, portal nhận hướng dẫn đúng phạm vi | Nguồn còn hiệu lực, thiếu thông tin thì hỏi lại |
| LAI-02 | Người đăng nhập hỏi file được phép, tóm tắt và trích trường | PDF text, DOCX, TXT chưa dùng train, vị trí thật, kiểm tra thu hồi và độ bao phủ |
| LAI-03 | Người dùng hỏi tiếp, sửa dữ kiện, đổi tài liệu | Giữ đúng đối tượng, xóa hoặc cách ly khi thay user, tổ chức, phiên |
| LAI-04 | ENTERPRISE có cooperation:enterprise:create trong tổ chức VERIFIED | Xem sửa đề xuất, xác nhận lưu một DRAFT qua T5. Không tự gửi hợp tác |
| LAI-05 | Quang và người nhận thử offline | Model và embedding local đã cache, lỗi rõ, không mất form, không gửi cloud |
| LAI-06 | Hậu và Thuận đối chứng nghiên cứu | Cùng câu hỏi và context, kiểm thử độc lập, có phiên bản và cách nạp lại |

Quyền đọc file và nghiệp vụ do Java kiểm tra cho từng đối tượng. HR/Mentor hiển thị trên UI chỉ hỗ trợ chọn ngữ cảnh. Khi thiếu binding hoặc chưa được duyệt, chỉ dùng tài liệu giả lập trong môi trường cô lập. Các chức năng T3 đang có được kiểm hồi quy riêng.
