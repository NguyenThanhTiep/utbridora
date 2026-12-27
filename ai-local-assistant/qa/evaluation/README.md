# Mẫu công khai cho công cụ đánh giá

Chỉ gồm dữ liệu minh họa tổng hợp và công cụ kiểm tra cấu trúc; **không phải holdout thật**, không đưa câu hỏi/đáp án kín, source group thật, token hoặc log nhạy cảm vào đây. Source groups minh họa không xác nhận phân chia hay quyền sử dụng nguồn. Bộ kín do Quang và Thuận quản lý theo nơi lưu được duyệt, tách riêng khỏi Git và dịch vụ AI ngoài chưa được duyệt.

- `manifest.example.json`: cấu trúc mẫu, chưa xác nhận phiên bản/dữ liệu thật.
- `source_groups.example.json`: một nhóm giả lập để minh họa trường metadata; chưa phản ánh nguồn thực.
- `case.example.json`: ví dụ công khai, không dùng cho train/holdout thực.
- `validate_public_examples.py`: kiểm tra một số trường bắt buộc trong đúng các file ví dụ kèm theo; không phải trình kiểm định JSON Schema đầy đủ hoặc công cụ chấm model.

Chạy từ gốc repo: `python -B ai-local-assistant/qa/evaluation/validate_public_examples.py`. Không truyền dữ liệu kín vào script này. Theo chỉ đạo Thuận: tách nhóm nguồn trước khi sinh biến thể; đầu ra Java được chấp nhận phải đối chiếu schema với mẫu số phù hợp; disagreements giữ REVIEW. Bộ test kín chỉ mở ở G5 sau khi khóa phiên bản được duyệt.
