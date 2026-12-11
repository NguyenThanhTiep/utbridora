# Trung tâm thông báo và email tự động

Migration V63 bổ sung hộp thông báo theo tài khoản, mốc đọc và hàng đợi email. Không thay quyền, mật khẩu hoặc bảng nghiệp vụ hiện hành.

## Phạm vi

- Một chuông ở thanh đầu trang cho Admin, cán bộ trường, doanh nghiệp, HR/Mentor và sinh viên. Các màn Thông báo cũ của portal/nhóm mở cùng hộp khi tính năng bật.
- Bộ lọc đã đọc/chưa đọc, nội dung, tổ chức và kỳ; phân trang theo khóa ổn định. Đọc được lưu trên máy chủ và đồng bộ giữa phiên.
- Lấy sự kiện sau khi giao dịch nguồn thành công. Rollback không phát thông báo. Lịch sử tiếp tục tồn tại khi hồ sơ chuyển bước.
- Bộ nối xác minh, hợp tác, lời mời/đề xuất, tiếp nhận, phân nhóm/giao việc/bình luận/bài nộp, báo cáo, điểm, phối hợp/kết thúc, tổ chức/quyền và lịch họp. Nguồn mạng lưới, tuyển chọn và Freelance hiện có được giữ.
- Mở nội dung và gửi thư đều kiểm lại quyền hiện hành. Liên kết chỉ mang mã hồ sơ; không tự thực hiện nghiệp vụ hoặc cấp quyền.

## Email

Email nghiệp vụ tự xếp hàng, không cần quyền gửi riêng, phê duyệt từng thư hay opt-in của người nhận. Những thiết lập email cũ không chặn chính sách mới khi hộp chung bật. Nội dung thư chỉ gồm cập nhật an toàn và liên kết đăng nhập; không sao chép chat, bài đánh giá, hồ sơ nhạy cảm hoặc token.

Chat tổng hợp các tin chưa đọc theo cửa sổ 15 phút, tối đa một thư/người/cuộc hội thoại/cửa sổ. Đã đọc hội thoại trước khi gửi thì bỏ thư. Hàng đợi dùng khóa chống trùng, lease/fence và tối đa 5 lần thử. SMTP không có giao dịch phân tán: mất kết nối sau khi máy chủ mail nhận thư có thể dẫn đến gửi lại cùng Message-ID. Không cam kết exactly-once qua SMTP.

Mạng lưới và hồ sơ tổ chức vẫn dùng hàng đợi SMTP hiện có để không gửi hai thư cho một nguồn. Bật worker giao nhận hiện có cùng hộp chung. Các thư bảo mật/kích hoạt/đặt lại mật khẩu vẫn theo luồng cũ.

## Nhắc hạn

Mặc định trước 1440 phút, trước 60 phút và khi quá hạn; nhắc quá hạn đến sinh viên và người phụ trách hiện hành. Nhiệm vụ đã nộp/hoàn tất hoặc hồ sơ ngừng hoạt động không tạo nhắc mới; thư đang chờ cũng được kiểm lại. Đổi hạn sinh khóa mới và chặn thư theo hạn cũ.

Báo cáo tuần dùng đúng `WeeklyReportPolicy.dueAt` của nghiệp vụ hiện hành. Không tự tạo báo cáo. Chỉ báo cáo chưa có hoặc bản hiện hành còn nháp mới được nhắc. Không gửi bù hàng loạt các hạn cũ trước thời điểm bật; cửa sổ bù tối đa 24 giờ.

Quản lý nhóm có quyền giao việc hiện hành có thể sửa lịch nhắc nhóm. Cán bộ có ủy nhiệm `t3:coordinator:confirm` có thể sửa lịch nhắc của kỳ. Không bổ sung quyền gửi email. Thứ tự áp dụng: nhóm → kỳ → mặc định. Lưu có kiểm phiên bản và ghi người/thời điểm sửa.

## Bật theo môi trường

Mặc định tắt để không tự gửi thư trên môi trường chưa được cấu hình:

```properties
app.notification-center.enabled=true
app.notification-center.worker-enabled=true
app.notification-center.mail-enabled=true
app.public-url=https://your-application.example
app.onboarding.mail.worker-enabled=true
```

SMTP phải được cấu hình ở môi trường chạy. Local dùng Mailpit, `app.notification-center.local-preview=true` và URL loopback. Không đưa khóa SMTP/LiveKit vào source hoặc lệnh Git.

Hộp mới nhập 90 ngày sự kiện nghiệp vụ và toàn bộ các hộp nguồn hiện có theo quyền còn hiệu lực. Sự kiện trước thời điểm bật chỉ nhập lịch sử, không gửi lại email. Thông báo bị thu hồi quyền giữ bản tóm tắt an toàn; liên kết và thư mới bị chặn.

## Kiểm thử

`NotificationCenterIT` chạy MySQL, phiên/CSRF và SMTP Mailpit thật trong container riêng. Các kiểm thử bổ sung trong `EnterpriseProposalIT`, `T311GradeRuntimeIT`, `MeetingMediaIT` nối luồng T5, chính sách điểm và phòng chờ. `notification-center.ui.spec.ts` kiểm bốn role trên desktop/điện thoại; kiểm quyền nghiệp vụ vẫn nằm ở backend.

V63 chỉ áp dụng trên bản sao local trong tác vụ này. Chưa deploy, bật worker hay gửi thư Internet trên VPS.
