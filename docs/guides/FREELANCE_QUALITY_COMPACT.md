# Freelance: tuyển đúng năng lực, ít bước trung gian

## Luồng thao tác

1. **Doanh nghiệp** tạo dự án, ghi rõ sản phẩm, tiêu chí nghiệm thu, hạn và thù lao tham khảo. Trong **Kiểm tra năng lực trước khi nhận việc**, chọn xét hồ sơ trực tiếp, xét hồ sơ theo tiêu chí, bài kiểm tra, phỏng vấn hoặc cả hai. Chính sách này nằm trong điều khoản của revision, không tạo kế hoạch tuyển chọn riêng.
2. **Trường** duyệt dự án; doanh nghiệp công bố revision đã duyệt. Thay đổi điều khoản cần revision mới và duyệt lại như trước.
3. **Sinh viên** đọc điều khoản, chọn dữ liệu muốn chia sẻ và gửi đơn. Với bài kiểm tra, vào **Đơn của tôi**, mở đơn, bấm **Bắt đầu bài kiểm tra** khi sẵn sàng. Đồng hồ chỉ chạy từ thao tác này; nộp trong thời lượng và hạn nhận đơn. Bài đã nộp được giữ nguyên. Không có lời mời dự tuyển thứ hai.
4. Với **phỏng vấn**, doanh nghiệp mở đơn → **Mở lịch phỏng vấn** → đặt lịch, chọn đúng sinh viên và người chủ trì. Hai bên tham gia phòng theo quyền hiện hành; kết thúc phòng. Khi chấm, chọn **Buổi phỏng vấn đã kết thúc**. Lịch/RSVP đơn thuần không đủ: hệ thống kiểm phiên bản lịch và việc cả sinh viên lẫn chủ trì đã vào phòng. Cần cấu hình media đang hoạt động.
5. **Doanh nghiệp** chấm các tiêu chí 0–5, nhập nhận xét và hạn xác nhận. Bấm **Đạt và gửi lời mời** để công bố kết quả và gửi offer cùng một thao tác; hoặc **Công bố kết quả** để quyết định offer sau. Điểm chưa đạt hoặc thiếu bài/phỏng vấn không thể gửi offer qua API cũ. Sinh viên vẫn đọc và tự bấm **Đồng ý tham gia**; doanh nghiệp không nhận việc thay.
6. **Sinh viên** thực hiện công việc và gửi sản phẩm. Mặc định chỉ có một lần bàn giao cuối. Chỉ thêm **Mốc bàn giao** khi thực sự cần, tối đa năm mốc; mỗi mốc có tiêu chí và hạn, mốc cuối trùng hạn chung. Doanh nghiệp nghiệm thu mốc trước rồi mới chuyển mốc sau. Nếu yêu cầu sửa, sinh viên gửi bản sửa trực tiếp, không bấm bắt đầu lại. Các bản nộp/nhận xét cũ vẫn được giữ.
7. Ở mốc cuối, **doanh nghiệp** nhập nhận xét và ba điểm chất lượng, tiến độ, phối hợp → **Nghiệm thu và hoàn tất**. Một lệnh ghi nhận nghiệm thu, đóng thỏa thuận và lưu đánh giá. Nếu bất kỳ điều kiện nào không đạt, toàn bộ lệnh không được ghi một phần. Bản bàn giao đã nộp đúng hạn vẫn có thể được nghiệm thu sau hạn.
8. **Sinh viên** có thể gửi phản hồi sau hoàn tất. Checkbox **Lưu dự án hoàn tất vào danh sách minh chứng năng lực riêng của tôi** mặc định bỏ chọn. Danh sách **Minh chứng của tôi** là riêng tư, không tự công khai hồ sơ hay mở quyền doanh nghiệp khác.
9. **Trường** vào **Theo dõi chất lượng** để xem số ứng tuyển/đạt, đang làm/hoàn tất, quá hạn/cần sửa/yêu cầu hủy và điểm nghiệm thu trung bình kèm số mẫu. Trường không duyệt thêm từng kết quả hoặc sản phẩm; trang tổng hợp không cấp quyền xem bài làm, hồ sơ, tệp và trao đổi riêng. Phân công trường và phạm vi kỳ vẫn được kiểm hiện hành.

## Giữ các bước cần thiết

- Trường duyệt dự án, sinh viên xác nhận chia sẻ và nhận việc vẫn là các quyết định riêng của đúng người.
- Gửi lại khi mất kết nối dùng cùng nội dung và khóa thao tác; không tạo thêm offer, điểm hay lần nghiệm thu.
- Dự án cũ không có chính sách kiểm tra không bị thêm vòng tuyển chọn. Điều khoản offer/thỏa thuận cũ giữ nguyên.
- Điểm do người có quyền đánh giá theo minh chứng; không có tự chấm AI, chống gian lận hay bảo đảm năng lực tuyệt đối.
- Thù lao vẫn là tham khảo. Hệ thống không xác nhận thanh toán hoặc tự chuyển tiền. Freelance không tự đổi điểm thực tập.

## API và lưu trữ

V74 thêm ba bảng `freelance_selection_attempts`, `freelance_selection_results`, `freelance_quality_feedback` và cột `freelance_deliveries.milestone_no` mặc định 0 cho bản cũ. Không seed nghiệp vụ hoặc thêm quyền/vai trò. Điều khoản `selection` và `milestones` là tùy chọn, đóng băng cùng snapshot hiện có.

Các endpoint trong `/api/v1/freelance`:

| Endpoint | Quyền và tác dụng |
| --- | --- |
| `GET applications/{id}/selection` | Chính sinh viên hoặc người phụ trách hiện hành; bài chưa nộp chỉ chính sinh viên thấy |
| `POST applications/{id}/selection/start` | Sinh viên tự bắt đầu một lần, `expectedVersion` của đơn |
| `POST applications/{id}/selection/submit` | Nộp một bài bất biến, `expectedVersion` của attempt |
| `POST applications/{id}/selection/evaluate` | Quản lý dự án chấm/công bố, tùy chọn `offerConfirmBy`; điểm và offer cùng transaction |
| `POST agreements/{id}/complete` | Quản lý dự án; bản bàn giao mới nhất ở mốc cuối, điểm và nhận xét bắt buộc |
| `GET/POST agreements/{id}/quality` | Hai bên đọc; chỉ sinh viên gửi phản hồi sau CLOSED, một lần |
| `GET me/evidence` | Chỉ chính người dùng; phân trang 25 |
| `GET school/progress` | Phân công PROJECT_REVIEW hiện hành, không xung đột lợi ích; phân trang 50 |

Các lệnh giữ CSRF, `Idempotency-Key`, version, khóa dự án, nguồn cooperation/kỳ/tổ chức và consent hiện hành. `FREELANCE_APPLICATION` là owner lịch/phòng riêng của một hồ sơ phỏng vấn, không suy quyền từ thỏa thuận hay consent thực tập. Chỉ sinh viên tương ứng và người phụ trách hiện hành tham gia; sinh viên không làm HOST của phỏng vấn này.

Đánh giá tuyển chọn lưu nối tiếp để có lịch sử chỉnh kết quả. Chỉ kết quả mới nhất quyết định có thể gửi offer; không tự nhận việc, bắt đầu bài hoặc tạo lịch khi mở thông báo.
