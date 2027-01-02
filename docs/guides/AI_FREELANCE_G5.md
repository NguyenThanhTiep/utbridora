# Trợ lý Freelance — AI V3/G5

Mở Freelance trong quyền hiện hành. Trợ lý chỉ tạo bản xem trước trong phiên; tải lại/rời ngữ cảnh sẽ mất phần chưa lưu. Thu/mở trợ lý giữ dữ liệu đang soạn. Không tự gửi duyệt, công bố, ứng tuyển, đồng ý chia sẻ, nhận việc, bàn giao, nghiệm thu hoặc thanh toán.

## Doanh nghiệp

Trong Tạo dự án/Sửa bản nháp/Tạo bản sửa đổi, mở **Gợi ý nội dung dự án**. Có thể nhập theo dòng, chẳng hạn:

```text
Tên: Website bán quần áo
Phạm vi: Danh mục, giỏ hàng, đặt hàng bằng dữ liệu thử
Sản phẩm: Website và tài liệu hướng dẫn
Tiêu chí: Kiểm tra danh mục, giỏ hàng và đặt hàng theo kịch bản thống nhất
Kỹ năng: Thiết kế web, Kiểm thử
Số người: 4
Thù lao: 1500000.25
```

Không nhập hồ sơ cá nhân/thông tin liên hệ/hợp đồng riêng. Dữ kiện không được bổ sung ngầm. Mô tả tự do được giữ trong phạm vi; thông tin chưa nhận diện cần tự điền vào các trường chuẩn. Đây là diễn đạt có kiểm soát, không phải công cụ hiểu mọi văn xuôi hoặc tự lập điều khoản pháp lý.

Thời gian chọn tại form. Để chia mốc tuần2/4/6, nhập ngày bắt đầu/hạn đúng6tuần, tiêu chí chung và chuỗi `2, 4, 6`. G6A cho phép ghi mỗi dòng `Mốc tuần 2: sản phẩm và tiêu chí đã thống nhất` tương ứng các tuần chọn. Nội dung explicit được giữ nguyên cho mốc đó. Mốc thiếu hoặc trùng dòng dùng tiêu chí chung làm điểm khởi đầu và cảnh báo cần bổ sung sản phẩm/tiêu chí riêng. Cần người dùng sửa và xác nhận checkbox trước áp dụng. Không tự đổi ngày khi hạn không khớp. Mặc định không chia mốc, tối đa5. Cách tuyển/thang điểm dùng form chuẩn, tổng trọng số100; không tạo kế hoạch tuyển chọn thực tập.

Xem hiện tại/gợi ý, sửa gợi ý và áp dụng từng trường hoặc mọi phần hợp lệ. Trường đang sửa/không đổi/rỗng không bị ghi đè hoặc đếm áp dụng. Áp dụng chỉ cập nhật form. **Lưu bản nháp/Lưu revision mới** mới ghi bằng lệnh chuẩn. Thay điều khoản đã duyệt phải tạo revision và duyệt lại. Thù lao giữ chuỗi số VND; không mặc định0/định giá. Nếu nhập0 cần xác nhận riêng; lệnh cũ0 thiếu xác nhận bị từ chối422, bản Terms lịch sử0 vẫn đọc được.

## Nhà trường

Ở dự án đang chờ duyệt, **Tóm tắt bản gửi duyệt** dùng Java để hiển thị đúng revision, số chỗ, phí, phạm vi/sản phẩm/tiêu chí/mốc. Cảnh báo cấu trúc hoặc nội dung ngắn chỉ là điều cần xác minh, không kết luận hợp pháp/đủ chất lượng. Không thay nhận xét, căn cứ hoặc quyết định duyệt. Không đọc hồ sơ/bài làm/tệp riêng của sinh viên.

## Sinh viên

Trong form ứng tuyển, nhập/chọn những kỹ năng muốn đối chiếu và thông tin muốn dùng cho lời giới thiệu. Đây là tên kỹ năng tự khai, không xác minh mức độ hoặc tự đọc toàn hồ sơ. Trợ lý không chọn thay `sharedFields`, tệp hoặc consent; nút gửi đơn chuẩn vẫn yêu cầu xác nhận riêng.

Ở form bàn giao hiện hành, **Checklist theo mốc** dựa điều khoản snapshot và mốc hiện tại. Checkbox chỉ trong phiên, không đổi tiến độ. **Gợi ý ghi chú bàn giao** dùng thông tin/minh chứng người dùng tự cung cấp, giữ phủ định và nêu chưa kiểm chứng. Không đọc byte tệp/liên kết hoặc tự gắn minh chứng. Số bản đã nộp là metadata, không là nghiệm thu. Yêu cầu sửa dùng form nộp bản sửa trực tiếp theo luồng hiện hành.

## Gợi ý bước tiếp theo và nguồn

**Gợi ý bước tiếp theo** chỉ chạy khi bấm: Java kiểm quyền/trạng thái, hiển thị lý do, người xử lý, điều kiện thiếu. Bấm Mở kiểm lại tại backend rồi mở đúng đối tượng; màn/lệnh đích vẫn kiểm riêng. Không gọi LLM và không ghi trạng thái. Danh sách chỉ nói về đối tượng hiện tại.

Các bản xem trước nội dung hiển thị Gemini/Ollama/Java theo metadata. Trong G5 kiểm thử bằng provider giả/Java; không chứng minh provider thật. Model chỉ chọn một cách trình bày trong tập đóng; không nhận văn bản cá nhân, điều khoản, tệp hoặc ID server. AiConnection giữ quota/dedupe/deadline/usage chung; trường hợp Java xử lý được không gọi model. Không thay cấu hình hoặc Docker8080.
