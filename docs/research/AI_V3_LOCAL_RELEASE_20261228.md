# G6A.1 và Tuyển chọn desktop R2 — bàn giao source 28/12/2026

Chủ dự án yêu cầu commit/push các thay đổi lên nhánh `feature/ai-plan-research-20261220` và xác nhận tích hợp R2. Source đã được đối chiếu với các snapshot nghiệm thu trước khi đưa vào nhánh. Đây là lưu trữ và xuất bản source, không phải một lần triển khai Docker/VPS mới.

## Phạm vi tích hợp

- Các thay đổi G4C/G5/G6A.1 còn chưa commit: AI Freelance, checklist/báo cáo thực tập, gợi ý bước tiếp theo, thông báo, xử lý giao dịch và các test tương ứng.
- Các bản sửa Gemini Structured Output/FIX02/AI-04 và HR/Mentor đã nghiệm thu local. Toàn bộ `src/main` và `src/test` được đối chiếu với snapshot backend R2 đã triển khai; không thay schema, migration, quota, billing hoặc secrets.
- Điều hướng Admin/Nhà trường/Doanh nghiệp/HR/Mentor/Sinh viên, Freelance ở menu trái, quyền tự xem của sinh viên và chặn đề cử khi hết hạn. Giữ baseline responsive cũ, không thêm phạm vi mobile.
- Tuyển chọn desktop R2: khung form mở theo thao tác với vùng cuộn, bảng kế hoạch có nhãn nghiệp vụ, workbench AI từng vòng, bảo toàn bản soạn, phạm vi/quyền, retry cùng lệnh và timestamp. Ma trận gồm 15 nhóm SC-01–15 cùng phần xuyên suốt SC-X.

Frontend sản phẩm sau tích hợp giữ nguyên SHA-256 source manifest `9b8a8e5ab84039013adb69e21d56dea08307e9c0284b4c5cb7c12bc7bcc5e23d` của Gate 3 đã triển khai local ngày 27/12/2026. Hash này là manifest byte của snapshot local trước Git chuẩn hóa line ending, không phải commit ID hay hash Git tree. Các test R2 và ba ca chat phụ thuộc được đưa vào repo; ba ca bổ sung chỉ đổi import từ đường dẫn runner cục bộ sang package chuẩn.

## Chạy lại kiểm thử frontend R2

Trong `web-demo`, dùng dependencies đã cài theo `package-lock.json`:

```sh
npm ci
npx tsc -b --force
npx tsc -p tests/tsconfig.json
npx vite build --outDir dist/r2-release
npx vite build --config vite.screening-fixtures.config.ts --outDir dist/r2-fixtures
npx playwright test --config playwright.screening-r2.config.ts
```

Cần Chromium của phiên bản Playwright tương ứng trên máy kiểm thử. Các test này dùng API giả lập, proxy mặc định về cổng loopback không có backend; không yêu cầu Gemini/Ollama hoặc dữ liệu demo. Có thể chạy trong container đã cache dependencies với `--network none` như lượt xác minh local. Không đặt `API_PROXY_TARGET` trỏ vào Docker demo cho các test giả lập.

Suite R2 gồm 187 ca frontend đã có và ba ca phụ thuộc chat/tệp/pending/thu hồi quyền; 17 ca R1 nằm trong 187, không cộng lần nữa. Bộ backend/native đã nghiệm thu trước đó được giữ bằng chứng riêng: 132 backend unit/mock, HTTP/MySQL 39+8, browser native 2, native recipes 6 và 12 kiểm tra zoom desktop. Việc tích hợp source không tự đồng nghĩa đã chạy lại tất cả các bộ này hoặc CI đã PASS.

## Giới hạn giữ nguyên

- Gate 4–6 tối ưu toàn Frontend chưa triển khai; diagnostic toàn Frontend cũ còn 257 FAIL và 102 SKIP. Đây không phải nghiệm thu toàn hệ thống hay toàn Frontend.
- Không mở rộng Trợ lý U, mobile/tablet hoặc G6B. AI-06 giữ Java theo thiết kế; Java fallback và guard/validation giữ nguyên.
- Không gọi Gemini/Ollama thật, thử đăng nhập demo, ghi dữ liệu hoặc cập nhật Docker trong tác vụ Git này. Push có thể kích hoạt workflow kiểm chứng của repository; phải theo dõi kết quả của đúng commit, không lấy kết quả local thay CI.
- Không đưa API key, mật khẩu demo, cấu hình private, HAR, dump MySQL, JAR/image, bundle static hoặc ZIP/raw evidence vào commit. Những file local đó được giữ nguyên tại máy; các đường dẫn outputs trong tài liệu lịch sử là bằng chứng local, không tự có trong clone Git mới.

Mốc trạng thái này thay thế các câu “chưa tích hợp/chưa xuất bản source” trong checkpoint lịch sử cho phần đã nêu. Không xóa lịch sử hoặc tự đóng các mã tồn đọng ngoài phạm vi nghiệm thu.
