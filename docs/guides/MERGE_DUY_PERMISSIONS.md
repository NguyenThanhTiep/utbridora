# Ghép giao diện Duy và phân quyền V65

Nhánh đích: `feature/permission-management-20261211`. Nguồn Duy: `03b4ff1db53414adba5d82a66f1538a66b17787e`.

Giữ giao diện mới cho chat, lịch họp, nhiệm vụ, báo cáo tuần, đánh giá và thanh phạm vi của Duy. Giữ quản lý quyền V65, thông tin người được phân công, trung tâm thông báo, liên kết mở đúng nội dung và các đường vào nghiệp vụ hiện có.

Backend được kết hợp theo quyết định của chủ dự án:

- Audit giữ cả thay đổi phân quyền và đổi tên nhóm.
- Dữ liệu phân công có tên nhóm cùng tên, email và tổ chức của người nhận quyền.
- Người được mời vẫn có thể phản hồi khi phòng họp đã mở và chưa hết giờ; vẫn kiểm người tham gia, phiên lịch, phạm vi và quy trình xin vào phòng.
- Bổ sung quay lại phòng, ghim trình chiếu và các chức năng Duy; giữ giới hạn quyền trực tiếp và quyền giao tiếp độc lập.
- Tên sinh viên trong chat, cuộc họp và danh sách thành viên vẫn tuân theo chia sẻ hồ sơ/consent hiện hành. Phân công Mentor cho một hồ sơ không trả danh sách hồ sơ khác trong nhóm; tên cán bộ chỉ lấy từ chuỗi phân công hiện hành.

## Lịch sử database

V63–V65 đã phát hành trên nhánh phân quyền được giữ nguyên nội dung và checksum.

| Migration Duy trước khi ghép | Số trong nhánh kết hợp |
| --- | --- |
| V63 assistant_learning_log | V66 |
| V64 internship_group_names | V67 |
| V65 collaboration_message_actions | V68 |
| V66 collaboration_pin_history | V69 |
| V67 meeting_presentation_pin | V70 |

Database đang chạy lịch sử phân quyền V65 nâng tiếp V66–V70 qua Flyway. Không dùng `repair`, sửa lịch sử đã chạy hoặc reset dữ liệu. Không bật chế độ chạy migration sai thứ tự.

Database đã chạy bộ migration gốc của Duy có lịch sử khác; cần đối chiếu lịch sử trước khi nâng bằng nhánh này. Không thay checksum cũ để ép chạy.

Các migration mới thêm bảng/cột, trong đó tên hiển thị của nhóm mang mã UUID được điền theo thứ tự nhóm trong cùng đợt. Mã nhóm và dữ liệu phân quyền hiện có được giữ lại.

## Local và bàn giao

Địa chỉ demo là `http://localhost:8080`; thư local tại `http://localhost:18080`. Tiếp tục dùng bộ khởi chạy và volume hiện có của dự án `utbridora-permissions-20261212`.

Kết quả kiểm và trạng thái Docker của lượt ghép được lưu ngoài source tại `outputs/merge-duy-permissions-20261213`. Việc ghép nhánh này không đồng nghĩa đã push lên Git hoặc triển khai VPS.
