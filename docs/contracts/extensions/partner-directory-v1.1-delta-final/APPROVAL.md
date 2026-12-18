# Trạng thái phê duyệt Contract 1.1.0

## 1 Căn cứ được người dùng xác nhận

Ngày 29/11/2026, người dùng viết: “Tôi đồng ý với các điều chỉnh trong Contract RC2.” Người dùng giữ QD-01–07 và quy tắc nghiệp vụ RC2, giao đối chiếu toàn bộ gói, sửa tối thiểu lỗi kỹ thuật nếu có và lập bản cuối có version/manifest/hash. Không cần hỏi lại sản phẩm hoặc thiết kế lại.

**PRODUCT_AND_RC2_BUSINESS_RULES_ACCEPTED** là xác nhận đã có. Bộ hồ sơ cuối mang version **1.1.0**; trạng thái hiện tại **FINAL_READY_FOR_FORMAL_APPROVAL**. Bản niêm phong RC2 được giữ nguyên, không cập nhật các receipt cũ từ pending thành approved.

## 2 Gate chính thức

Phê duyệt toàn bộ Contract phải xác định version 1.1.0 và MANIFEST.json của thư mục này, bao gồm Contract, OpenAPI/DTO, permissions, policy, DDL/migration plan, error/audit, privacy/projection, Metric Dictionary, UI và acceptance. Hash SHA-256 của manifest được ghi tại REVIEW_RECEIPT.json trong bộ đầu ra cuối; không đặt hash của một tệp bên trong chính tệp đó.

Người dùng yêu cầu “Sau khi Contract được phê duyệt chính thức, mới bắt đầu lập trình lượt 3.” Vì vậy biên nhận kiểm tài liệu không thay quyết định phê duyệt cuối của người dùng. Công việc hiện tại kết thúc ở gói có thể phê duyệt; chưa bắt đầu lượt 3 và không đánh dấu QA PASS. Không có vấn đề sản phẩm mới cần quyết định.

Sau khi có xác nhận chính thức cho gói này, lưu một biên nhận phê duyệt **mới**, tham chiếu version/manifest hash và nguồn xác nhận; không sửa bytes gói đã niêm phong. Sau đó thực hiện [B3-00..10](BATCH_03_SCOPE.md), kiểm thử có căn cứ, báo kết quả và dừng trước lượt 4. Không tự deploy.
