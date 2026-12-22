# Jenkins CI – QA05 / Phan Nguyên Khôi

## Nhánh triển khai

`qa05/UCCT-2-jenkins-jira`

Jenkinsfile lấy mã task từ tên nhánh. `UCCT-2` là mã tích hợp CI được README của repository nhắc đến. Với test case cụ thể, tạo nhánh con theo mẫu `qa05/UCCT-15-auth-01` để kết quả về đúng Jira task.

## Lệnh test

```powershell
.\mvnw.cmd -B test
```

Đây là unit test backend theo hướng dẫn repository. Maven Surefire tạo XML tại `target/surefire-reports/`, Jenkins hiển thị báo cáo JUnit và lưu report làm artifact. Lệnh `verify` chạy thêm integration tests/Testcontainers theo README, nên không dùng làm smoke command mặc định trên Jenkins tới khi agent có Docker và cấu hình môi trường phù hợp.

## Jenkins prerequisites

1. Tạo JDK tool tên chính xác `JDK-21` trong **Manage Jenkins → Tools**. Đường dẫn phải là JDK 21 đầy đủ, có `bin/javac.exe`; JRE đi kèm Jenkins không đủ để biên dịch Maven.
2. Tạo credential kiểu **Username with password**, ID `jira-api`. Username là tài khoản Jira service account; password field chứa API token. Không đưa token vào repo.
3. Đặt biến môi trường controller/job `JIRA_BASE_URL` thành URL Jira, ví dụ `https://ut-team-mwffa3g4.atlassian.net`.
4. Tạo **Multibranch Pipeline** trỏ đến `NguyenThanhTiep/utbridora`, discover nhánh `qa05/*`, và cấu hình checkout bằng credential GitHub có quyền đọc repo.
5. Với webhook từ GitHub Cloud, Jenkins cần URL có thể truy cập an toàn từ Internet. Nếu giữ Jenkins chỉ ở localhost, bật periodic branch scan để demo; không mở Jenkins ra Internet mà thiếu xác thực/HTTPS.
6. Jira Automation trigger khi issue comment chứa `[QA_RESULT] FAILURE`, tạo Bug liên kết task nguồn và đặt label `ci-bug-created` để chặn tạo trùng. Tham khảo `D:\jenkins\qa-cicd-kit\JIRA-AUTOMATION.md`.

## Kết quả pipeline

- PASS: Jenkins bình luận `[QA_RESULT] SUCCESS` và build URL trên Jira task lấy từ branch.
- FAIL: Jenkins bình luận `[QA_RESULT] FAILURE`; Jira Automation tạo Bug theo rule đã cấu hình.
- Retest: push lại trên nhánh cùng task để build mới cập nhật thêm comment. Team Test xác nhận rồi đóng Bug theo workflow Jira.

## Phạm vi

Pipeline hiện chạy backend unit tests. Các kiểm thử bảo mật cần dữ liệu giả và Local/Staging cô lập. Không chạy tải lớn hoặc quét chủ động trên Production. Chưa chạy integration/E2E trong pipeline này vì các bước đó yêu cầu Docker, browser và điều kiện staging riêng.
