# Menu demo theo quyền hiện hành

Bản này giữ tên chức năng trong catalogue và hiển thị lối vào theo quyền, ủy nhiệm,
mandate, phân công và phạm vi tổ chức/kỳ hiện hành. Không sửa quyền hoặc mật khẩu
của tài khoản demo để làm menu xuất hiện.

## Hành vi

- Menu dùng chung catalogue, quy tắc bố trí và dữ kiện quyền của người đang đăng nhập.
  Các màn hình nghiệp vụ vẫn tự kiểm quyền tại API.
- `GET /api/v1/auth/me/navigation-school-scopes` chỉ trả phạm vi cán bộ trường
  đang có hiệu lực của chính người gọi. Quyền trong catalogue của role không thay
  thế ủy nhiệm thực tế theo trường/kỳ.
- Giữ lối vào các chức năng chuyên môn của từng role, hồ sơ và lời mời cá nhân,
  báo cáo doanh nghiệp, thống kê quản trị và workspace chọn phân công.
- Cán bộ trường có thể vào danh sách hồ sơ thực tập trong phạm vi được giao.
  Admin có lối vào **Vòng đời tổ chức** từ dòng tổ chức khi đủ quyền xem xét.
- Trạng thái đang tải, chưa chọn phạm vi, chưa có phân công và bị từ chối được
  phân biệt; menu không tạo quyền hoặc bỏ qua kiểm tra tại API.

## Email, tổ chức và cấp quyền

Đăng ký công khai chưa xác minh email chưa tạo tài khoản đăng nhập. Tài khoản
ACTIVE cũ thiếu bằng chứng email vẫn phải xác minh trước khi tạo hồ sơ tổ chức
hoặc đọc khám phá đối tác.

Email đã xác minh, hồ sơ nháp/chờ duyệt/cần bổ sung/bị từ chối không tự sinh quyền
nghiệp vụ. Duyệt tổ chức không thay xác minh doanh nghiệp tại từng trường.
Lời mời chưa nhận không tạo tư cách thành viên; nhận lời vào trường chưa tự có
ủy nhiệm nghiệp vụ. Cấp đúng `schoolRosterImport:manage` theo trường/kỳ mới mở
**Danh sách & kích hoạt** và thao tác nhập tương ứng.

Nhận lời mời hoặc được cấp ủy nhiệm làm phiên cũ mất hiệu lực; đăng nhập lại để
nhận quyền mới. Phân công HR/Mentor và mandate danh bạ vẫn có điều kiện riêng.

## Kiểm tra

Cần Java 21, Maven, Node 24, Docker và Chromium của Playwright.

```sh
cd web-demo
npm ci
npx playwright install chromium
npm run build
npm run test:unit
npm run test:navigation
cd ..
mvn -Dtest=NavigationScopeControllerTest,StudentCasesControllerTest,StudentCasesRuntimeTest test
mvn -Dit.test=NewAccountAuthorityMatrixIT test-compile failsafe:integration-test failsafe:verify
```

`NewAccountAuthorityMatrixIT` tự tạo MySQL, Mailpit, scanner và tài khoản mô phỏng
riêng, dùng dịch vụ workflow và HTTP/trình duyệt thật. Bộ kiểm gồm 12 trạng thái
và hai chuyển trạng thái phiên; không gọi demo đang chạy trên 8080.

Kết quả và ảnh nằm trong `target/new-account-authority`. Cấu hình đăng nhập thử
được tự xóa khi kết thúc; thư mục `target` không đưa vào Git. Có thể đổi cổng Vite
kiểm thử bằng `NEW_ACCOUNT_MATRIX_PORT`, mặc định 5195. Các system property
`matrix.audit.out`, `matrix.audit.private`, `matrix.audit.node` và
`matrix.audit.script` cho phép đổi đường dẫn khi cần.

## Giới hạn đã biết

Một số tài khoản trường mới chưa có nghiệp vụ tương ứng vẫn phát sinh request
nền trả 404 ở tổng quan hoặc portal. API chặn đúng quyền; giao diện cần tránh gọi
phần chưa được giao và giải thích rõ phạm vi.

Kiểm tra ô chọn tệp đã sẵn sàng sau cấp quyền chưa chứng minh toàn bộ nhập CSV,
kích hoạt sinh viên, nhận email Internet hoặc toàn bộ hành trình onboarding đã
được nghiệm thu. Đây là source menu/quyền riêng, không chứa các tính năng của
nhánh kế hoạch 7 ngày và không thay đổi môi trường triển khai.
