# Công cụ đánh giá minh họa LAI-Q03 — pilot nội bộ

Thuận đã duyệt phương pháp cho pilot nội bộ. Công cụ chỉ dùng dữ liệu tổng hợp công khai và tổng hợp kết quả do người kiểm tra nhập; không chạy model, Java hay trình kiểm schema, không tự quyết định nghiệm thu. Không đưa dữ liệu holdout thật, dữ liệu cá nhân, token hoặc mật khẩu vào công cụ hay Git.

Chạy trong thư mục này với Python 3.11 hoặc 3.12:

```text
python -B evaluate_demo.py
python -B -m unittest -v test_evaluate_demo test_validate_public_examples
```

Demo có năm tình huống PASS, REVIEW, FAIL, BLOCKED, NOT_RUN. Các nhóm chưa đủ dữ liệu hiện NOT_ASSESSED, không phải điểm đánh giá model. `RUBRIC_VA_HUONG_DAN.md` mô tả tiêu chí và giới hạn.

`incident_events` (tùy chọn) là danh sách đối tượng có `incident_id` duy nhất và `case_ids` là các case có sự cố xác nhận. Một sự cố có thể ảnh hưởng nhiều case. Nếu có case sự cố nhưng bỏ qua trường này hoặc để `null`, số incident là N/A; nếu đã cung cấp danh sách thì danh sách phải bao phủ đầy đủ các case sự cố, nếu thiếu hoặc tham chiếu sai sẽ báo lỗi. Không có incident đã xác nhận không có nghĩa là toàn hệ thống đã đạt.

`schema_observations` (tùy chọn) là danh sách đánh giá thủ công đã kiểm chứng: mỗi phần tử có `model_schema_valid` và `java_accepted` kiểu boolean; nếu Java chấp nhận phải có `java_schema_valid` kiểu boolean; nếu từ chối phải ghi `java_rejection_reason`. Công cụ không xác minh schema hoặc khẳng định Java/model đã chạy.
