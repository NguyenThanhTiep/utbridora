# Lượt 1 — đăng ký và gửi hồ sơ tổ chức

Nhánh: `feature/organization-onboarding-partners`, kế thừa commit `86c029285d1364bdf444f1edff2c0547ad6c8300` của nhánh MST. Trạng thái hiện tại: **đã qua kiểm tra tự động trong phạm vi lượt 1, chưa phải QA acceptance**. Kết quả cuối được ghi trong `BATCH_01_RESULT.json`; tài liệu thiết kế và các biên nhận G1 trước khi viết mã vẫn là bằng chứng tại thời điểm thiết kế.

## Luồng được triển khai

1. Người mới mở `/dang-ky-to-chuc`, nhập email. API trả lời chung, giới hạn yêu cầu theo IP và email bằng dữ liệu dùng chung trong MySQL.
2. Email chứa liên kết `/xac-thuc-email-to-chuc#token=...`, hạn 48 giờ. Token chỉ tồn tại trong bộ nhớ trang và thư được mã hóa tại hàng đợi; cơ sở dữ liệu xác thực lưu SHA-256. Fragment được xóa khỏi thanh địa chỉ.
3. Người mới nhập tên và mật khẩu để xác thực. Hệ thống tạo tài khoản ACTIVE và bằng chứng sở hữu email, chưa tạo membership hoặc tổ chức, chưa tự đăng nhập.
4. Tài khoản đã có nhận hướng dẫn đăng nhập. Trong `/onboarding`, người dùng yêu cầu liên kết cho chính email của phiên hiện tại; xác thực không thay mật khẩu, chủ thể hoặc lời mời lịch sử. Lời mời sinh viên/mentor đang chờ không bị chuyển thành đăng ký tổ chức.
5. Người dùng chọn trường hoặc doanh nghiệp, điền thông tin định danh, liên hệ, căn cứ đại diện và chính sách hồ sơ. Lưu nháp trước khi tải tệp để có application ID do server cấp.
6. Tải PDF/PNG/JPEG tối đa 10 MiB mỗi tệp, tối đa 20 tệp. Tệp riêng tư gắn đúng `ORGANIZATION_APPLICATION/applicationId/VERIFICATION`. Chủ hồ sơ xem được trạng thái quét; người khác không có quyền đọc bằng ID tệp.
7. Lưu các tham chiếu minh chứng. Đối chiếu MST lấy mã từ bản nháp đã lưu, không nhận mã khác từ request. Mỗi phiên bản/bản nộp có ngữ cảnh kiểm tra riêng; các lần thử được thêm mới và có lease hữu hạn.
8. Gửi xét duyệt chỉ khi có đồng ý đại diện và ít nhất hai tệp CLEAN riêng cho giấy đăng ký và quyền đại diện. Toàn bộ tham chiếu được kiểm trong cùng transaction; lưu snapshot bất biến, tăng số bản nộp, thêm lịch sử, audit, thông báo và hàng đợi kiểm tra. Trạng thái cuối luồng là SUBMITTED.
9. Người dùng xem hồ sơ, trạng thái thư thông báo, lịch sử công khai và các bản đã nộp; có thể rút hồ sơ còn mở. Hồ sơ cần bổ sung chỉ sửa phần nháp và tạo snapshot mới khi gửi lại, giữ bản nộp cũ.

## Giới hạn theo lượt

Phần UI của lượt này tập trung đăng ký **tổ chức mới**. Backend có tiếp nhận `JOIN_REPRESENTATIVE` với target VERIFIED đúng loại; các thao tác đổi đại diện, đổi định danh và khôi phục đang trả `DEPENDENCY_UNAVAILABLE` cho tới khi có phân quyền/mandate và xét duyệt ở lượt 2. Chưa có giao diện xét duyệt hay tự cấp vai trò. Danh bạ, hồ sơ giới thiệu và kết nối thuộc các lượt sau.

MST LIVE thiếu cấu hình trả không khả dụng, không tự chuyển sang MOCK. Chính sách vận hành không nhận MOCK như bằng chứng pháp lý. Kiểm tra tự động không xác nhận quyền đại diện hoặc thay quyết định quản trị viên. Bộ thử dùng adapter MOCK và HTTP server tổng hợp, không gọi Casso thật.

## Cấu hình khi dùng cơ sở dữ liệu local riêng

- Migration mới: Java Flyway V46 và `src/main/resources/onboarding/schema-v46.sql`. Không sửa migration cũ hoặc lịch sử Flyway. V46 chưa được đưa vào môi trường dùng chung; cần đối chiếu số migration khi tích hợp nhánh dev khác.
- Dùng SMTP, thư mục tệp riêng và ClamD đang phục vụ đúng database local đó. Cấu hình `FILE_SCAN_HOST`, `FILE_SCAN_PORT`, `FILE_SCAN_ENABLED` theo cơ chế hiện có.
- Thư xác thực dùng cùng hàng đợi, giới hạn gửi và worker của onboarding hiện có: `ACTIVATION_MAIL_WORKER_ENABLED`, `ACTIVATION_MAIL_KEY_ID`, `ACTIVATION_MAIL_KEYS`. Khóa AES-256 được cấp ngoài mã nguồn; thiếu khóa thì từ chối cấp token. Không đưa keyring/token vào Git hoặc log.
- Worker kiểm tra mới dùng thuộc tính `app.onboarding.check-worker-enabled` (mặc định true), tối đa bốn lần thử, retry 30/120/600 giây, lease 120 giây. Có thể tắt trong test để điều khiển từng bước.
- Hồ sơ nháp hoặc cần bổ sung không được cập nhật trong 90 ngày sẽ hết hạn; snapshot, tệp và lịch sử vẫn được giữ. Không có tác vụ tự xóa bằng chứng.

## Chạy kiểm tra độc lập

Chạy tại thư mục repo này với Java 21, Node và Docker Desktop. Integration tests tự tạo MySQL, Mailpit, ClamD và thư mục tệp tổng hợp; không dùng `.env.local` của source gốc.

```powershell
.\mvnw.cmd -o test
.\mvnw.cmd -o test-compile '-Dit.test=OrganizationOnboardingIT,OrganizationOnboardingMigrationIT' '-Dfrontend.e2e=true' failsafe:integration-test failsafe:verify
```

Frontend, tại `web-demo`:

```powershell
npm run build
npm run test:unit
```

Browser harness đi qua API thật, không mock route; chạy desktop 1366×768 và mobile 390×844. Ảnh và báo cáo nằm trong `target/org-onboarding-*.png`, `target/organization-onboarding-browser.xml`, `target/failsafe-reports`. PASS tự động không thay phê duyệt QA/nghiệp vụ.
