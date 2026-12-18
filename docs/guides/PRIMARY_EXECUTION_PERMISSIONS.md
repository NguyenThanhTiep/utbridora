# Quyền đại diện trực tiếp thực hiện và được giao tiếp

Phạm vi: desktop, nhánh `feature/permission-management-20261211`, nâng V64 → V65.

Admin chọn độc lập hai nhóm khi duyệt hồ sơ tổ chức:

1. **Quyền được trực tiếp thực hiện**: người đại diện có thể tự làm các công việc đã chọn.
2. **Quyền được phép giao tiếp**: giới hạn công việc người đại diện được phân công cho cán bộ hoặc người thực hiện khác.

Không tích sẵn tất cả. Quyền trực tiếp và quyền giao tiếp không suy ra từ nhau. Cấp cho cán bộ không lấy đi quyền trực tiếp của đại diện. Giới hạn đọc thông tin sinh viên của mỗi nhóm cũng được chọn riêng.

## Cấp hoặc điều chỉnh cho đại diện đã có

Admin mở **Hồ sơ tổ chức** → hồ sơ đã duyệt → **Quyền đại diện: trực tiếp thực hiện và được giao tiếp** → **Mở quyền đại diện hiện hành** → **Điều chỉnh quyền trực tiếp / giao tiếp / thu hẹp**.

Chọn nhiệm vụ ở phần **01 · Trực tiếp thực hiện**; xác nhận phạm vi. Kiểm phần **02 · Quyền được phép giao tiếp**, giữ các quyền cán bộ đang cần. Chọn căn cứ đã ghi nhận, nhập tham chiếu quyết định và lý do → gửi đề nghị. Một Admin khác độc lập đối chiếu trước/sau và xác nhận. Đại diện đăng nhập lại khi phiên cũ bị thu hồi.

Ví dụ C14: muốn đại diện trường Nguyễn Thu Hà trực tiếp duyệt hồ sơ doanh nghiệp, chỉ cần chọn **Xét duyệt doanh nghiệp tại trường** ở phần 01. Không bỏ quyền đã giao cho cán bộ Nguyễn Thành Tiếp. Muốn trực tiếp nhập sinh viên thì chọn thêm **Nhập danh sách sinh viên** theo nhu cầu thực tế.

## Phạm vi và điều kiện

- Trường: chỉ đúng trường và các kỳ đang hoạt động, kể cả kỳ kích hoạt sau trong thời hạn ủy nhiệm. Hiệu lực không vượt ngày kết thúc kỳ hoặc thời hạn đại diện. Admin phải xác nhận lựa chọn phạm vi này trên biểu mẫu.
- Doanh nghiệp: quản lý tuyển chọn, mẫu bài test và dự án theo quyền trực tiếp đã chọn; vẫn cần nguồn hợp tác/kế hoạch/dự án hợp lệ. Quyền phỏng vấn, chấm bài của người thực hiện vẫn phải phân công theo kế hoạch. HR/Mentor không tự được cấp quyền.
- Đình chỉ, thu hồi, hạn chế khẩn cấp, mất tư cách thành viên và hết hạn vẫn chặn quyền. Quy tắc độc lập trong từng nghiệp vụ tiếp tục áp dụng.
- Đại diện không tự sửa quyền trực tiếp hoặc tự cấp phân công cho chính mình. Những thay đổi này phải qua quyết định của Admin; thay đổi đại diện hiện có cần hai Admin độc lập.
- Nhập sinh viên và các công việc bền vững giữ ID/phiên bản nguồn quyền theo kỳ; giảm/thu hồi làm nguồn cũ ngừng hiệu lực, không xóa lịch sử.

## Cách kiểm tra và xử lý thiếu quyền

Mở **Quản lý quyền & phân công → Quyền tôi được giao**. Dòng **Đại diện trực tiếp thực hiện** hiển thị đúng kỳ, người cấp, thời hạn và các quyền đang có hiệu lực. Dòng ủy nhiệm tách danh sách quyền trực tiếp được chọn với giới hạn được giao tiếp. Quyền trực tiếp chưa có kỳ hoạt động sẽ chưa tạo dòng quyền theo kỳ.

Thiếu quyền trực tiếp: **Thiếu quyền → Nhà trường** hướng dẫn đến Admin duyệt ủy nhiệm. Thiếu quyền cán bộ: người cấp phân công bổ sung trong trường/kỳ, không thêm role nền để thay thế.

## Tương thích dữ liệu

V65 chỉ thêm cột và ràng buộc, không tự cấp quyền trực tiếp cho đại diện trường cũ, không đổi mật khẩu hoặc dữ liệu nghiệp vụ. Quyết định doanh nghiệp cũ giữ cách kiểm quyền đã có cho đến khi được Admin điều chỉnh rõ hai nhóm; biểu mẫu mới luôn gửi cấu hình trực tiếp tường minh. Không dùng trần học vụ cũ để suy ra quyền đọc thông tin sinh viên cho đại diện.
