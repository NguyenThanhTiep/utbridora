# Quản lý quyền và phân công trên desktop

Từ nhánh `feature/permission-management-20261211`, đăng nhập rồi mở **Tài khoản & Tiện ích → Quản lý quyền & phân công** (`/workspace/permissions`). Backend và frontend cần chạy cùng phiên bản. Tác vụ này không triển khai VPS hoặc thay dữ liệu demo đang dùng.

## Bốn phần quản lý

| Phần | Cách dùng |
| --- | --- |
| Quyền tôi được giao | Xem nguồn quyền của chính mình, người cấp, tổ chức, phạm vi và thời hạn. Vai trò nền và trần mandate không thay thế phân công nghiệp vụ. |
| Phân công tôi quản lý | Tìm tên/email/tổ chức/quyền, lọc nhóm và trạng thái; mở chi tiết để bổ sung, giảm, chỉnh thời hạn hoặc thu hồi trong thẩm quyền hiện hành. |
| Cấp quyền đúng nơi | Mở form nghiệp vụ gốc được phép sử dụng. Không có nút cấp tất cả quyền hoặc cấp cho mọi tổ chức. |
| Thiếu quyền: tìm nơi cấp | Chọn nghiệp vụ để biết người cần cấp và nơi họ thao tác. Liên kết không được phép mở được giải thích bằng hướng dẫn nhờ người có thẩm quyền. |

## Điều chỉnh an toàn

1. Tìm người nhận; kiểm họ tên, email, tổ chức, kỳ/nhóm/kế hoạch/dự án và người cấp.
2. Chọn **Chi tiết & điều chỉnh**, rồi **Bổ sung / giảm quyền / thời hạn**.
3. Chọn cả nhóm hoặc từng quyền tiếng Việt; chỉ chọn dữ liệu sinh viên cần xem nếu được phép.
4. Nhập lý do và căn cứ; chọn **Xem lại thay đổi**. Kiểm phần thêm/bớt, thời hạn, người nhận và phạm vi.
5. Tích xác nhận và gửi. Khi phiên bản hoặc nguồn quyền đã thay đổi, tải lại và kiểm tra lại.
6. Thu hồi dùng lệnh riêng và giữ lịch sử. Người nhận cùng chuỗi phụ thuộc phải đăng nhập lại sau thay đổi quyền.

Quyền nguồn bị giảm phải làm hẹp quyền cấp dưới ngay; form cấp tiếp và lệnh ghi đều dùng quyền còn hiệu lực. Không lấy tập quyền đã lưu trước đó làm trần hiện hành.

Điều chỉnh trần đại diện chính cần **hai Admin độc lập**, đúng capability và không có lợi ích trong tổ chức. Mentor phải tự chấp thuận lời mời; chỉnh trực tiếp chỉ thu hẹp thời gian đã nhận, gia hạn hoặc đổi nhóm đi qua lời mời mới. Phân công Điều phối/HR/Mentor và quản lý dự án giữ nhiệm vụ cố định, không biến thành một gói quyền tùy ý.

## API và migration

Xem [Contract delta](../contracts/extensions/permission-management-v1/CONTRACT.md) và [OpenAPI](../contracts/extensions/permission-management-v1/openapi.json). Hub chỉ đọc nguồn được phép; lệnh ghi tiếp tục đi qua endpoint nghiệp vụ gốc, kiểm CSRF, Idempotency-Key, quyền hiện hành, CAS và audit trong giao dịch.

V64 chỉ mở thêm loại quyết định điều chỉnh mandate trong CHECK constraint. Không seed/cập nhật hàng loạt quyền, không sửa migration cũ. Dữ liệu thật cần backup và quy trình nâng cấp riêng.

## Kiểm tra khi tiếp nhận

Frontend: `npm ci`, `npm run test:unit`, `npm run build` trong `web-demo`. Các ca desktop mới ở `permission-management.ui.spec.ts` và `permission-native.ui.spec.ts`.

Backend: các suite `PermissionManagementIT`, `OrganizationMandatePermissionsIT`, `PermissionManagementMigrationIT`, `SchoolDelegationManagementIT`, `AssignmentManagementIT`, `ScreeningIT`, `FreelanceIT` và các suite hồi quy liên quan. Ca browser nối Spring/MySQL thật bật bằng `-Dpermission.management.browser=true`; dùng fixture riêng và Vite 5192, không dùng tài khoản hoặc database demo hiện hữu.

Phạm vi thiết kế và kiểm giao diện của thay đổi này là desktop. Kiểm thử tự động không thay thế nghiệm thu QA người dùng, thử tải quy mô lớn hoặc xác nhận triển khai VPS.
