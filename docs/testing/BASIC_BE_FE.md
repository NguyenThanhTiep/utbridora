# Bộ test cơ bản backend và frontend

Phạm vi bám theo 66 ca trong `UTBridora_TestCase_CoBan_TheoChucNang.xlsx`: xác thực và đăng ký tổ chức. Mỗi tầng kiểm tra trách nhiệm riêng. Một ca UI có thể tương ứng với nhiều kiểm tra backend; số lượng hai tầng không cộng thành số ca nghiệp vụ trong Excel.

## Chạy frontend trên Windows

Tại `web-demo` (Node.js >= 22.12.0):

```powershell
npm.cmd ci
npm.cmd run codecept:install
npm.cmd run test:codecept
```

Máy đã cài thư viện và Chromium chỉ cần lệnh cuối. `npm.cmd run test:codecept` mặc định tự mở Chromium; trình duyệt đóng sau khi test kết thúc. Trên Jenkins/CI dùng `npm.cmd run test:codecept:headless` để chạy ẩn cửa sổ. Lệnh `test:codecept:headed` vẫn được giữ để dùng tường minh. Chạy riêng một nhóm:

```powershell
npm.cmd run test:codecept -- --grep AUTH_RESET
npm.cmd run test:codecept -- --grep @smoke
```

CodeceptJS tự mở Vite trên cổng trống ở `127.0.0.1`. Chromium sử dụng mã React thật; toàn bộ API được giả lập trong browser context. Từng test khai báo rõ phản hồi thành công/lỗi/chờ và kiểm tra payload, CSRF header, số lần gửi khi phù hợp. API ghi dữ liệu chưa khai báo và request ra ngoài origin cục bộ bị chặn. Runner không dùng proxy hoặc `.env` của ứng dụng.

| Chức năng | Mã Excel | Số ca FE | File trong `web-demo/codecept/` |
|---|---|---:|---|
| Đăng nhập | AUTH_LOGIN-01…10 | 10 | `login_test.js` + smoke |
| Quên mật khẩu | AUTH_FORGOT-01…08 | 8 | `forgot_password_test.js` + smoke |
| Đặt lại mật khẩu | AUTH_RESET-01…10 | 10 | `reset_password_test.js` |
| Kích hoạt lời mời | AUTH_ACTIVATE-01…08 | 8 | `activation_test.js` |
| Đăng ký tổ chức | ORG_REGISTER-01…08 | 8 | `organization_registration_test.js` + smoke |
| Xác thực email | ORG_VERIFY-01…08 | 8 | `organization_verification_test.js` |
| Phiên và đăng xuất | AUTH_SESSION-01…08 | 8 | `session_test.js` |
| Trợ giúp/điều hướng | AUTH_SUPPORT-01…06 | 6 | `support_navigation_test.js` + smoke |
| Tổng | | **66** | |

Năm ca ban đầu giữ nguyên tên để truy vết báo cáo cũ:

| Mã Excel | Tên trong `auth_smoke_test.js` |
|---|---|
| AUTH_LOGIN-01 | login page exposes its title, fields and submit button |
| AUTH_LOGIN-08 | password visibility toggles without submitting credentials |
| AUTH_FORGOT-01 | forgot password view returns to login without requesting email |
| ORG_REGISTER-01 | organization registration link points to the onboarding route |
| AUTH_SUPPORT-01 | access help opens and closes |

AUTH_LOGIN-06/07 kiểm tra cùng phản hồi UI chung khi API trả 401. Việc backend phân biệt trạng thái khóa/tạm ngưng được kiểm tra ở JUnit. AUTH_FORGOT-04/05 kiểm tra UI không tiết lộ tài khoản; việc có tạo token/gọi cổng mail hay không được kiểm tra riêng ở backend. AUTH_SESSION-03/04 đưa 401 qua API client thật của frontend để kích hoạt xử lý hết phiên.

## Chạy backend

Tại gốc repository (JDK 21):

```powershell
.\mvnw.cmd "-Dtest=Basic*Test" test
```

Các test ở `src/test/java/vn/utbridora/auth/basic/` dùng JUnit, Mockito và MockMvc standalone. MVC thật thực hiện binding, Bean Validation và ánh xạ lỗi; controller gọi các service giả lập. Các test service chạy logic thật với entity trong bộ nhớ và repository/mail/encoder giả lập.

| Lớp | Nội dung | Số lượt chạy, kể cả tham số |
|---|---|---:|
| BasicAuthControllerTest | Login/session, validation, lỗi chung, forgot/reset/activate, CSRF endpoint, logout | 28 |
| BasicAccountServiceTest | Đếm sai, khóa 15 phút sau lần thứ 5, khóa còn hạn, trạng thái tài khoản, version bị thu hồi | 10 |
| BasicAccountTokenServiceTest | Recovery, vô hiệu reset cũ, hạn 30 phút, reset thành công, hết hạn/đã dùng/thu hồi, kích hoạt và membership | 15 |
| BasicOrganizationOnboardingControllerTest | Schema JSON, chuẩn hóa email, giới hạn tần suất, Retry-After, xác thực mới/hiện có | 16 |
| BasicPasswordPolicyTest | 12 code point, 72 byte UTF-8, Unicode và các biên không hợp lệ | 11 |
| Tổng | | **80** |

Máy Windows hiện tại dùng cache Maven ở `C:\Users\Admin\.m2\repository`, với thư viện lấy qua mirror đã cấu hình trong repository. Lệnh offline đã dùng để xác minh:

```powershell
.\mvnw.cmd -s scripts/ci/maven-settings.xml -o "-Dmaven.repo.local=C:/Users/Admin/.m2/repository" "-Dtest=Basic*Test" test
```

Đường dẫn cache là tùy máy; bỏ `-o` trên máy mới để Maven tải dependency. Không cần Docker cho bộ `Basic*Test` này.

## Báo cáo và giới hạn bằng chứng

- Frontend: `web-demo/test-results/codecept/junit.xml`.
- Ảnh khi FE lỗi: `web-demo/test-results/codecept/*.failed.png`. Ảnh từ lần chạy cũ có thể còn; xem kết quả lần chạy hiện tại trong JUnit XML.
- Backend: `target/surefire-reports/TEST-vn.utbridora.auth.basic.*.xml` và file `.txt` cùng thư mục.
- Jenkins có thể thu hai mẫu XML trên bằng bước Publish JUnit. Chạy lệnh `test` ở trên chỉ gọi Surefire; các `*IT` hiện có dùng lifecycle `verify` riêng.

Đây là kiểm thử từng tầng chạy cục bộ. Bộ này chưa xác nhận FE nối BE thật, security filter chain/session JDBC thực, giao dịch/khóa MySQL, migration, SMTP hoặc email đến Inbox. Các integration test hiện có như `CorePlatformIT` và `OrganizationOnboardingIT` thuộc phạm vi kiểm tra bổ sung, cần môi trường riêng và chưa được tính vào kết quả bộ cơ bản này.

File Excel đã phát hành trước đó vẫn là bản ghi ở thời điểm 5 ca smoke đã chạy. Các báo cáo mới trong nhánh test là bằng chứng cho lần chạy bổ sung; file Excel không tự đổi trạng thái.
