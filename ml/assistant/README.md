# Bộ phân loại ý định UTBridora

Trợ lý chạy suy luận trực tiếp trong Java. Python và scikit-learn chỉ dùng để huấn luyện và xuất artifact. Câu trả lời dùng sổ tay theo vai trò, bài viết đang công bố và thống kê đánh giá công khai trong cơ sở dữ liệu.

## Huấn luyện lại

Chạy từ thư mục gốc của kho mã nguồn với Python 3.11 trở lên.

```sh
python -m pip install -r ml/assistant/requirements.txt
python ml/assistant/train.py
```

- `dataset_vi.jsonl` chứa các câu tổng hợp tiếng Việt có dấu, không dấu và viết tắt. Mỗi dòng có `text` và `intent`.
- `qa_bank_vi.jsonl` chứa tình huống theo vai trò, câu hỏi mẫu, câu trả lời, nút điều hướng và gợi ý. Một số mục có `searchTerms` để phân biệt các thao tác gần nhau, chẳng hạn tạo hồ sơ với phê duyệt hồ sơ.
- `train.py` chuẩn hóa NFC, dùng TF-IDF từ 1–2 từ trên cả biến thể có dấu và không dấu, cùng TF-IDF `char_wb` 3–5 ký tự trên biến thể không dấu. Logistic Regression dùng `class_weight="balanced"` và chọn `C` cùng trọng số hai nhóm đặc trưng bằng cross-validation 5 fold trên phần huấn luyện. Khi kết quả theo vai trò đạt mức yêu cầu trong cross-validation, ưu tiên cấu hình có F1 không lọc vai trò cao hơn.
- `metrics.json` ghi kết quả trên tập kiểm thử phân tầng 20%. `macroF1`, `accuracy`, `perIntent` và `confusionMatrix` đánh giá với phạm vi portal đã biết, tương tự ở runtime. `unscopedMacroF1` đo cùng tập dữ liệu khi không lọc vai trò. `cvMacroF1` được tính trên 80% dữ liệu huấn luyện.
- `src/main/resources/assistant/intent-model.json` chứa từ điển, IDF, ma trận trọng số, intercept, ngưỡng tin cậy và các kết quả xác suất mẫu dùng để kiểm tra Java–Python. Artifact giữ nguyên tập 20% kiểm thử ngoài quá trình fit và có giới hạn 1,5 MB.
- `src/main/resources/assistant/qa-index.json` lưu vector TF-IDF thưa đã chuẩn hóa về độ dài 1 cho từng tình huống. `qaRetrieval` trong báo cáo đo Top-1 và Top-3 theo phạm vi vai trò trên một câu diễn đạt được giữ lại của mỗi tình huống. Câu này không được dùng khi fit vectorizer hoặc tạo vector tình huống. Chỉ mục truy xuất ưu tiên bộ câu hỏi mẫu và thuật ngữ nghiệp vụ do dự án biên soạn, nên kết quả đo phản ánh kho Q&A hiện tại.

Hai chế độ so sánh đánh giá khả năng nhận dạng ý định trên dữ liệu tổng hợp. Khi không đủ tin cậy, backend có thể tìm bài viết công khai qua TF-IDF hoặc đưa lựa chọn gần nhất trong phạm vi vai trò hiện tại.
