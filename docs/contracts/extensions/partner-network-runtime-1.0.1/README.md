# Network runtime 1.0.1 — projection bổ sung

Overlay kỹ thuật cho lượt 4, dựa trên Network 1.0.0 và Directory 1.1.0 cùng delta cấp quyền 1.1.1 đã được duyệt. Không thay QD-01–07 hoặc bytes các bundle niêm phong.

Hai GET bổ sung chỉ trả tối đa hai `{organizationId, legalName}` từ đúng ngữ cảnh đã được phép xem:

- `/api/v1/admin/review-cases/{caseId}/parties`: current Admin có `organization:concern:review`, độc lập và đang được phân công vụ việc. Không nhận workspace header/query. Phục vụ chọn bên được hỏi trong `NetReviewAction` đã có.
- `/api/v1/connections/{connectionId}/parties`: current connection-history authority, workspace là một bên của connection. Pháp danh hiện hành phục vụ lịch sử riêng; không mở giới thiệu, ảnh, contacts hoặc publication đã gỡ.

Session, lỗi, no-store và kiểm quyền nguồn giữ nền. Đây không phải endpoint tìm toàn bộ tổ chức, không thêm audience, không cấp quyền và không thay bằng chứng pháp lý. [OpenAPI](openapi.json) và [schemas](schemas.json) mô tả riêng để tránh sửa hợp đồng cũ. 23 operations network nền được giữ; tổng route network triển khai là 25 khi tính hai projection này.

Quyền tải tệp với context SENSITIVE_DECISION/EMERGENCY vẫn phải chứng minh đúng decision, exact file hoặc case entry, binding và CLEAN hiện hành. Context trong URL không tự cấp quyền. Một actor có đồng thời ownership requester và grant AFFECTED tường minh giữ hợp của hai phạm vi; grant phải còn hiệu lực, không suy từ membership hoặc quyền đối tác.

Đọc liên kết T5 tiếp tục gọi reader của T5 cho từng hồ sơ; denial loại liên kết đó. Không tạo verification/cooperation từ việc chấp nhận connection. Nguồn activation chỉ phát hành sau source proof và release artifact đúng phiên bản/audience; các metric đếm vẫn hoãn theo Metric Dictionary.

Trạng thái kiểm chứng và hash cuối thuộc biên nhận lượt 4, không phải tự nghiệm thu QA hoặc cho phép deploy.
