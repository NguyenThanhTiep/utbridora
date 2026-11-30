# Lượt 4 — ghi nhận tích hợp kỹ thuật

Các quyết định QD-01–07, Network 1.0 và Directory 1.1.0/overlay cấp quyền 1.1.1 giữ nguyên. Tệp niêm phong không được sửa. Chưa deploy hoặc nghiệm thu QA.

## Bổ sung projection lựa chọn bên liên quan

GET `/api/v1/admin/review-cases/{caseId}/parties`, session + current `organization:concern:review` + đúng người xử lý được phân công + độc lập với vụ việc. Không workspace header hoặc query. Response là mảng tối đa hai object `{organizationId, legalName}` lấy từ ngữ cảnh APPLICATION/CONNECTION/ORGANIZATION hiện hành. Không user, email, minh chứng hoặc dữ liệu của tổ chức ngoài vụ việc. Lỗi dùng envelope nền, 401/403/404/503 và no-store như các read private khác.

Projection này phục vụ lựa chọn `recipientOrganizationId` đã được NetReviewAction quy định, tránh hiển thị toàn bộ tổ chức hoặc nhập UUID thủ công. Không thêm quyền, người được xem hoặc ngữ cảnh nghiệp vụ. OpenAPI/schema bổ sung được lưu riêng; không thay bytes bundle cũ. Kiểm truy cập và current assignment cần có bằng chứng riêng khi chạy.

GET `/api/v1/connections/{connectionId}/parties` dùng cùng shape tối đa hai pháp danh hiện hành. Cần X-Organization-Id, current connection-history authority và đúng một bên của connection; không query. Chỉ nhãn tham chiếu trong lịch sử riêng, không trả giới thiệu/media/contacts hoặc mở publication đã gỡ. Bổ sung này giúp hiển thị đúng tên hiện hành khi đọc đề nghị cũ, không dùng UUID làm nhãn và không suy quyền directory từ quyền connection.

## Ranh giới nguồn và transaction

T1 sở hữu chứng cứ kích hoạt và ReviewCase; T5 sở hữu projection tham chiếu verification/cooperation. Đọc liên kết T5 dùng transaction đọc riêng cho từng bản ghi, để một denial hợp lệ chỉ loại liên kết đó, không đánh dấu rollback transaction caller. Mutations, history, quota, audit và outbox vẫn cùng transaction nền.

Activity artifact giữ value/source hash; `as_of` là certification metadata được cập nhật sau khi thực sự kiểm lại đúng nguồn/value, không thay nội dung artifact hoặc release. Nguồn/value thay đổi phải preview và release mới; GET không tự công bố artifact mới. Không lấy created_at tổ chức làm ngày kích hoạt.

File review context được truyền typed từ FileService xuống FileAccess/policy. Actor, decision/case purpose và exact attachment vẫn được kiểm lại; không ThreadLocal hoặc boolean cấp quyền từ client. Raw URL không có context không được dùng để đọc minh chứng ngoài quyền thông thường.

Các cờ `app.partner-network.enabled`, `app.partner-network.activity-enabled`, `app.partner-network.worker-enabled` mặc định false. Kiểm thử bật riêng bằng TestPropertySource, không cấu hình môi trường dùng chung.
