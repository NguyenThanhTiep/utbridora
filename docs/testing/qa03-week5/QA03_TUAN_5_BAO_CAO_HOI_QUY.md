# QA-03 Tuần 5 — Kiểm thử hồi quy luồng thực tập

## Thông tin

- Người kiểm thử — Phạm Lâm Phương Bảo (QA03)
- Ngày chạy — 05/12/2026
- Nền tích hợp — main tại 079ca77749bffb7da8443a17b58bb9b5f6a06286
- Môi trường — JDK 21, Spring Boot, MySQL Testcontainers và Playwright Chromium
- Dữ liệu — Một Placement đã ACTIVE và một Case đang thực tập. Cả nhiệm vụ, bài nộp, rubric và kết quả đều thuộc cùng Case.

## Kết quả

**Ca hồi quy mới 1/1 PASS, bộ Chromium có sẵn 4/4 PASS, Maven Failsafe 2/2 PASS.**

| Mã kiểm tra | Thao tác và kết quả |
|---|---|
| QA03-W5-01 | Mentor giao Task. Student thử nộp khi Task còn NEW, nhận HTTP 409 và lịch sử vẫn trống. Sau khi bắt đầu, Task chuyển IN_PROGRESS. |
| QA03-W5-02 | Student nộp URL v1, Task chuyển SUBMITTED. Mentor yêu cầu sửa, Task chuyển REVISION_REQUIRED. Student bắt đầu bản làm tiếp theo và nộp v2. |
| QA03-W5-03 | Duyệt v1 sau khi đã có v2 trả STALE_SUBMISSION. Mentor chấp nhận v2, Task chuyển COMPLETED. |
| QA03-W5-04 | Mentor chấm rubric 5/5 và 3/5 theo trọng số 40/60, tổng 76/100. Student chưa thấy điểm ở trạng thái nháp hoặc đã nộp chờ công bố. |
| QA03-W5-05 | Trường công bố và Student thấy 76/100 khi đủ quyền. Trong lúc sửa đánh giá, 76/100 vẫn hiển thị. Sau khi công bố bản sửa, Student thấy 20/100. |
| QA03-W5-06 | Khi HR hoặc Trường tắt quyền xem ứng với ca đang chạy, API Student trả HIDDEN cùng evaluation rỗng, giao diện không còn vùng nội dung điểm. Bật quyền trở lại, Student thấy 20/100. |
| QA03-W5-07 | Sau khi chấm và công bố, API trả nguyên hai bài nộp v1/v2 và nhận xét tương ứng. Student tải lại và thấy hai URL trong lịch sử. MySQL giữ phiên bản [1, 2] và trạng thái Task COMPLETED. |

## Bằng chứng

- Hai URL bài nộp còn trong lịch sử sau công bố. [Ảnh lịch sử](./submission-history.png)
- Sinh viên thấy điểm 20/100 của bản cập nhật đã công bố. [Ảnh điểm công bố](./published-grade.png)
- Kết quả bị ẩn sau khi Trường tắt quyền xem. [Ảnh kết quả bị ẩn](./hidden-grade.png)
- Kết quả Maven và Playwright. [Test run](./QA03_TUAN_5_TEST_RUN.txt)

## Tái chạy và phạm vi

Chạy từ thư mục dự án với JDK 21, Docker và Chromium của Playwright đã được cài đặt.

```powershell
.\mvnw.cmd -B '-Dit.test=T312EvaluationBrowserIT#qa03Week5KeepsSubmissionsThroughGradePublication' test-compile failsafe:integration-test failsafe:verify
```

Luồng Task dùng HTTP thật qua phiên đăng nhập Student và Mentor. Luồng đánh giá chạy qua giao diện. Fixture bắt đầu khi Placement đã ACTIVE. Hồi quy chuyển trạng thái Placement, Inbox và báo cáo tuần được kiểm tra ở các lượt T3-13 và T3-14. Lượt này chạy cục bộ.
