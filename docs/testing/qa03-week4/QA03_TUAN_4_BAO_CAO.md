# QA03 Tuần 4 Kiểm thử rubric, công bố điểm và lịch sử bài nộp

Phạm Lâm Phương Bảo (QA03) · 01/12/2026 · nền `feature/t3-week4` tại `c024274b13e4d8e9fb94716311f8c3bbddefc4f3`

**7/7 ca nghiệp vụ PASS trong một kịch bản tích hợp.** Playwright đạt **3/3 PASS** gồm kịch bản chính và hai ca hồi quy tệp PENDING, quyền người ngoài và đăng xuất. Maven Failsafe đạt **1/1 bộ tích hợp PASS**. Kịch bản dùng một hồ sơ và một nhiệm vụ duy nhất, với Spring Boot và MySQL Testcontainers cô lập.

| Nội dung | Kết quả thực tế |
|---|---|
| Submission v1/v2 | Student nộp v1, Mentor yêu cầu sửa, Student nộp v2. Duyệt lại v1 trả `409 STALE_SUBMISSION`. Mentor duyệt được v2. |
| Rubric | Điểm 5/5 và 3/5 theo trọng số 40/60 cho tổng 76.00. |
| Ba điều kiện xem điểm | Student chỉ xem điểm khi School đã công bố và chính sách của School lẫn HR cho phép. Khi bị ẩn, API không trả nội dung đánh giá. |
| Công bố bản sửa | Student giữ kết quả 76.00 khi bản sửa đang nháp hoặc đã nộp. Sau khi công bố bản sửa, Student thấy 20.00. |
| Lịch sử sau công bố | Đánh giá v1 còn 76.00 ở chế độ chỉ đọc. Hai Submission và nhận xét tương ứng còn nguyên. MySQL xác nhận Task `COMPLETED` và điểm công bố 20.00. |

Luồng Submission gọi HTTP thật bằng phiên Student và Mentor. Luồng chấm điểm và quyền xem được kiểm tra qua giao diện của Mentor, HR, School và Student. Fixture tạo sẵn Placement đang hoạt động cùng nhiệm vụ để tập trung vào phạm vi tuần 4.

Lượt đầu ghi nhận `409 VERSION_CONFLICT` khi màn hình Trường tải chính sách. Test chờ phản hồi và dùng nút “Tải lại chính sách” một lần nếu gặp mã này. Nếu lần tải lại vẫn lỗi, test sẽ FAIL.

## Tái chạy

```powershell
.\mvnw.cmd -B '-Dit.test=T312EvaluationBrowserIT' test-compile failsafe:integration-test failsafe:verify
```

[Excel 7 ca](./QA03_TUAN_4_TEST_CASES.xlsx) · [Trích log Maven và Playwright](./QA03_TUAN_4_KET_QUA.txt)

[Ảnh Mentor chấm rubric](./rubric.png) · [Ảnh Student thấy điểm đã công bố](./student-visible.png) · [Ảnh kết quả bị ẩn khi quyền HR tắt](./student-hidden.png)
