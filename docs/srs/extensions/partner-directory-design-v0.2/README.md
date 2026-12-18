# Danh bạ đối tác và hồ sơ bản review 02

Ngày29/11/2026, **REVIEW_02_NOT_EFFECTIVE**. Cập nhật sáu điểm người dùng yêu cầu sau khi đọc SRS tích hợp v1.1. Bản review01/v1.0 và biên nhận cũ giữ nguyên. Không sửa code ứng dụng, DB, deploy, gửi thư thật hoặc đánh dấu ca QA đã chạy.

Đọc [SRS tích hợp v1.1 REVIEW02](../ORGANIZATION_NETWORK_SRS_v1.1_REVIEW_02.md): §18 là delta mới, §19 phân bổ đúng bốn lượt, §20 đối chiếu sáu ý kiến. [Bảng thay đổi](REVIEW_CHANGES.md) giúp review nhanh.

## Điểm đã làm rõ

- Sản phẩm nhắm tới hợp tác trường/DN, nhưng quyền khám phá sớm chưa thể chứng minh affiliation. Publisher đồng ý cho audience cá nhân ACTIVE+proof thực tế, không được hứa “chỉ đối tác đã xác minh”. Mục đích tìm hiểu tự chọn, không bắt application.
- Bản giới hạn có đủ nội dung đánh giá đối tác: giới thiệu đầy đủ, ngành/chương trình/công việc, nhu cầu, lịch/địa điểm/điều kiện/hướng dẫn. Website/số dự kiến/hoạt động có nhóm release riêng. Full thêm quan hệ, contacts hợp lệ và hành động nghiệp vụ, không khóa description thành teaser.
- Quản lý, nhận đề nghị và hiển thị publication độc lập. Mất mandate chặn actor, không tự ẩn snapshot/release hợp lệ. Không current receiver thì tạm ngừng nhận mới; org/content restriction vẫn chặn đúng scope.
- DPR-12/B3-10 mời tổ chức cũ chủ động công bố, không auto-opt-in. Empty-launch và mẫu DEMO tách biệt; không dùng tổ chức cũ chưa đồng ý hoặc số giả làm đầy danh bạ.
- Mockup có hai loại tổ chức mới/lâu năm, quản lý công bố, mời opt-in, mất receiver và empty-launch.
- Bookmark và AI là OUT_OF_CURRENT_DELTA, không implementation hoặc gate bắt buộc lượt3/4 khi chưa contract riêng.

## Tài liệu

| Nội dung | Đường dẫn |
| --- | --- |
| Amendment và ba predicate | [DPR-01..12](SRS_AMENDMENT_DIRECTORY_PREVIEW_v0.2.md) |
| Trải nghiệm từng màn và trạng thái | [UX](PARTNER_DIRECTORY_UX_SPEC.md) |
| Nội dung giới hạn/đầy đủ, nguồn và quyền công bố | [Data governance](PARTNER_PROFILE_DATA_GOVERNANCE.md) |
| Phân bổ bốn lượt, B3-10 ra mắt | [Delivery](FOUR_BATCH_DELIVERY_SPEC.md) |
| Quyết định đề xuất và backlog | [Decisions](DECISIONS_AND_DELIVERY.md) |
|113 mã gồm65 NET,36 ORG,12 DPR | [Traceability](FOUR_BATCH_TRACEABILITY.json) |
|64 ca dự kiến, tất cả NOT_RUN | [Acceptance](TRACEABILITY_AND_ACCEPTANCE.md) |
| Mẫu và ảnh hư cấu để review | [Thư mục mockup](../../../../../../../outputs/partner-directory-review-02-20261129/README.md) |

Không mượn trạng thái phê duyệt/test của baseline cho bản mới. Đầu lượt3 vẫn cần contract delta: audience/field groups, tách port quản lý/receiver/visibility, release/invitation schema/policy/audit/retention; lượt4 mới nối request/nguồn hoạt động và kiểm tổng thể. Ca AI trong bảng chỉ là ràng buộc cho tương lai, không phạm vi implementation hiện tại.
