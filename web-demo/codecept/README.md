# CodeceptJS cho UTBridora

CodeceptJS 4.2.12 dùng Playwright/Chromium, chạy trực tiếp trên Windows với Node.js >= 22.12.0.
Các kiểm thử Playwright hiện có vẫn dùng các lệnh cũ.

## Chạy trên máy hiện tại

Mở PowerShell tại `web-demo`:

```powershell
npm.cmd run test:codecept
```

Lệnh mặc định tự mở cửa sổ Chromium khi test bắt đầu và đóng khi test kết thúc. Lệnh `test:codecept:headed` vẫn dùng được với cùng cách chạy.

Chạy ẩn cửa sổ cho Jenkins/CI:

```powershell
npm.cmd run test:codecept:headless
```

Chỉ chạy một nhóm theo tên:

```powershell
npm.cmd run test:codecept -- --grep "password visibility"
```

Runner tự mở Vite ở `127.0.0.1` trên cổng trống và đóng server sau khi test kết thúc, kể cả khi test thất bại.
Không cần khởi động ứng dụng, Docker, database hoặc Jenkins trước.

## Cài lại trên máy mới hoặc Jenkins agent

```powershell
npm.cmd ci
npm.cmd run codecept:install
npm.cmd run test:codecept
```

Chạy các lệnh trong thư mục `web-demo`. Tài khoản Windows chạy Jenkins cần có Node/npm và Chromium riêng; chạy `codecept:install` bằng chính tài khoản đó. Trên Jenkins/CI thay lệnh cuối bằng `npm.cmd run test:codecept:headless` để chạy ẩn cửa sổ.

JUnit XML: `web-demo/test-results/codecept/junit.xml`, tính từ gốc repository. Có thể dùng đường dẫn này trong bước **Publish JUnit test result report** của Jenkins. Ảnh chụp khi test lỗi nằm cùng thư mục và không được Git theo dõi.

## Viết thêm kiểm thử

- Cấu hình: `../codecept.conf.js`.
- Test mẫu: `auth_smoke_test.js`; đặt test mới theo mẫu `*_test.js` trong thư mục này.
- Bước dùng chung `I.openLogin()`: `steps_file.js`.
- Test dùng JavaScript ESM và `async`/`await`; không cần cài CodeceptJS global.

Bộ cơ bản gồm 66 ca chia 8 chức năng theo Excel, trong đó giữ lại 5 ca smoke ban đầu. Chỉ chạy smoke: `npm.cmd run test:codecept -- --grep @smoke`.
Trình duyệt thật chạy trên mã giao diện thật với API giả lập cho cả phiên ẩn danh và phiên tài khoản thử. API ghi dữ liệu được giả lập rõ trong từng test; request ra ngoài server cục bộ và API ghi chưa khai báo đều bị chặn. Vite không nạp `.env` hoặc proxy backend.
Backend có bộ JUnit riêng gồm 80 lượt kiểm tra. Xem [phạm vi, đối chiếu mã ca và lệnh chạy BE/FE](../../docs/testing/BASIC_BE_FE.md). Bộ cơ bản chưa xác nhận FE kết nối BE/database/SMTP thật.

Tài liệu: [CodeceptJS](https://codecept.io/installation/), [Playwright helper](https://codecept.io/playwright/), [JUnit reporter](https://codecept.io/reports/#junit-xml).
