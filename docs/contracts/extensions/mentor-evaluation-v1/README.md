# Mẫu đánh giá do Mentor chuẩn bị

Mentor có phân công hiện hành được tạo mẫu và chấm trong nhóm được giao, không cần một quyền cấp riêng. Nhà trường vẫn công bố điểm và chính sách hiển thị điểm vẫn có hiệu lực.

Các API yêu cầu phiên, `X-Context-Assignment-Id` là phân công Mentor hiện hành; thao tác ghi cần CSRF và `Idempotency-Key`:

- `GET /api/v1/t3/mentor-evaluation-templates?caseId=<UUID>&page=0&size=25`: các mẫu của nhóm/hồ sơ hiện hành và mẫu trường/kỳ có sẵn. Trả `Page<Choice>`.
- `POST /api/v1/t3/mentor-evaluation-templates`: `{caseId,name,criteria:[{criterionCode,label,weight}]}`. Trả 201 `Choice`.
- `POST /api/v1/t3/mentor-evaluation-templates/{id}/versions`: cùng dữ liệu trên, thêm `expectedVersion`; trả 201 phiên bản mới. Xung đột trả 409 `VERSION_CONFLICT`.

`Choice = {template:{templateId,templateVersion,criteria},name,groupId,caseId,managed}`. Mẫu trường cũ có `groupId=null` và `managed=false`. `managed` là khả năng tạo phiên bản tại thời điểm đọc; máy chủ kiểm lại ở mỗi lệnh. Mỗi tiêu chí có trọng số >0, tối đa 100%, hai chữ số thập phân; tổng phải đúng 100%, mã duy nhất, 1–100 tiêu chí. Điểm mỗi tiêu chí vẫn từ 0–5, công thức điểm tổng hiện hành không đổi.

Nguồn tiếp nhận và trạng thái hồ sơ phải cho phép hoạt động khi ghi. Mentor chỉ phụ trách một hồ sơ được tạo mẫu cho hồ sơ đó; không được sửa mẫu chung nhóm. Thay Mentor trong cùng nhóm có thể tiếp tục quản lý mẫu nhóm, dựa trên phân công hiện hành. Mẫu không mở quyền sang doanh nghiệp/nhóm/kỳ khác. API tạo đánh giá gốc cũng kiểm phạm vi mẫu, kể cả khi biết UUID.

V73 chỉ thêm danh mục phạm vi, không sửa các bảng/JSON mẫu và điểm có sẵn. Mỗi lần sửa tạo thêm dòng phiên bản trong `internship_rubric_templates`; không ghi đè phiên bản cũ. Đánh giá đã tạo giữ template snapshot, phiên bản và điểm của chính nó. Tạo mẫu không tự tạo đánh giá, gửi đánh giá, công bố điểm hoặc cấp quyền.
