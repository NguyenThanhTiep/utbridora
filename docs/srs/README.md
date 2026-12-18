# Tài liệu đặc tả yêu cầu

## Phụ lục đăng ký và vòng đời tổ chức ngày 28 tháng 11 năm 2026

[Phụ lục SRS v1.0](extensions/ORGANIZATION_LIFECYCLE_SRS_v1.0.md) bổ sung luồng đăng ký tự phục vụ, xác thực email, xét duyệt tổ chức, mandate người đại diện, thiết lập trường/kỳ, thành viên, thay người đại diện, đình chỉ và khôi phục. Dùng cùng [Contract Organization Lifecycle v1.0](../contracts/extensions/organization-lifecycle-v1/README.md), gồm OpenAPI, schema, DDL mục tiêu, registry và ma trận nghiệm thu.

Phần bổ sung được thiết kế theo yêu cầu người dùng ngày 28/11/2026; hiện ở mức SPECIFIED, chưa triển khai hoặc QA nghiệm thu. SRS v1.2.4 và Contract v1.1 đã được duyệt làm căn cứ ngày 13/11/2026 theo [bản ghi quyết định](../contracts/README.md); các nhãn cũ bên dưới là lịch sử của snapshot, không yêu cầu duyệt lại baseline. Nội dung/hash của hai baseline giữ nguyên; extension chỉ bổ sung phạm vi được chỉ rõ.

## Baseline được giữ nguyên

| Tài liệu | Trạng thái | Contract đi kèm |
|---|---|---|
| [UTBridora SRS tổng thể v1.2.4](UTBridora_SRS_Tong_The_v1.2.4.docx) | Người dùng đã duyệt làm căn cứ ngày 13/11/2026; không đồng nghĩa QA/nghiệm thu | [Contract Pack B01–B06 v1.1](../contracts/UTBridora_Contract_Pack_B01_B06_v1.1_Candidate.md), giữ v1.0 để truy vết |
| [Bổ sung xác minh MST và tải minh chứng ngày 28/11/2026](SRS_T5_XAC_MINH_MST_VA_TAI_MINH_CHUNG_2026_11_28.md) | Phiên bản 0.1 theo phần triển khai DEV11/DEV12; chờ Leader/QA rà soát | Giữ nguyên DTO hiện có; đối chiếu Contract v1.1 trong tài liệu bổ sung |
| [Bổ sung trao đổi nhóm thực tập ngày 11/12/2026](../contracts/extensions/workspace-upgrade-v1.0.1/IMPLEMENTATION_STATUS.md#chat-group-và-inbox) | Hiển thị tên tài khoản cho thành viên hiện hành trong phạm vi đọc phòng. Giao diện tự đồng bộ tin nhắn. | Áp dụng cho phòng nhóm thực tập. |
| [Vòng đời tổ chức v1.0](extensions/ORGANIZATION_LIFECYCLE_SRS_v1.0.md) | SPECIFIED; nhập nguyên trạng từ thiết kế ngày 28/11, chưa triển khai | [Contract vòng đời tổ chức](../contracts/extensions/organization-lifecycle-v1/CONTRACT.md) |
| [Đăng ký tổ chức xác minh và kết nối đối tác v1.0](extensions/ORGANIZATION_NETWORK_SRS_v1.0.md) | Thiết kế được Codex duyệt theo quyền người dùng giao ngày 29/11/2026; G0 hoàn tất | [Quyết định và lý do](extensions/organization-network-v1.0/DESIGN_APPROVAL.md) |
| [Đặc tả tích hợp bốn lượt v1.1 DRAFT](extensions/ORGANIZATION_NETWORK_SRS_v1.1_DRAFT.md) | Hợp nhất yêu cầu khám phá sớm, hồ sơ và hoạt động theo chỉ đạo mới; chưa thay bản v1.0 đã niêm phong | [Bàn giao bốn lượt](extensions/partner-directory-design-v0.1/FOUR_BATCH_DELIVERY_SPEC.md), [112 mã truy vết](extensions/partner-directory-design-v0.1/FOUR_BATCH_TRACEABILITY.json) |
| [Đặc tả tích hợp v1.1 REVIEW02](extensions/ORGANIZATION_NETWORK_SRS_v1.1_REVIEW_02.md) | Bản review mới nhất: audience, nội dung hữu ích, ba predicate độc lập, mời opt-in và backlog; chưa có hiệu lực delta triển khai | [Sáu thay đổi](extensions/partner-directory-design-v0.2/REVIEW_CHANGES.md), [bàn giao bốn lượt](extensions/partner-directory-design-v0.2/FOUR_BATCH_DELIVERY_SPEC.md) |
| [Bản nháp mạng lưới v0.1](extensions/ORGANIZATION_NETWORK_SRS_v0.1.md) | Lịch sử bản trình duyệt, giữ nguyên bytes; v1.0 là căn cứ hiện hành | [Bộ nháp](extensions/organization-network-v0.1/README.md) |

Quyết định của người dùng ngày 13/11/2026 áp dụng cho đúng SRS SHA256 `92efaaec4efb66bfe0fa69e5de6a706476f93f58f808575982b9d95662438bd4` và Contract v1.1 SHA256 `805b2db30c7a9d4acd76c3d4ed93eeefa149d121a9848f846441294101c68012`. Nhãn chờ duyệt trong bytes hoặc ghi chú lịch sử bên dưới không phủ định quyết định này; phần bổ sung mới có trạng thái riêng. Hai file nền giữ nguyên nội dung.

SRS v1.2.4 là phiên bản tổng thể hiện có trong repository. Mục §25.9 bổ sung các đề xuất B01–B06, không chứng minh source đã triển khai hoặc kiểm thử chức năng mới.

File Word được chuyển từ `docs/reviews` sang đây và giữ nguyên nội dung. Contract được SRS viện dẫn cũng giữ nguyên bytes để bảo toàn cặp phiên bản:

```text
SRS SHA-256:
92efaaec4efb66bfe0fa69e5de6a706476f93f58f808575982b9d95662438bd4

Contract Candidate SHA-256:
9c62f229908f3c66f300455e33bdde6aef127f8e6edd99b286def0687ff9f2ef
```

Các báo cáo kiểm định phiên bản trước nằm trong [reviews](../reviews/README.md); báo cáo về v1.2.3 không tự trở thành bằng chứng nghiệm thu v1.2.4. Người dùng đã chốt Contract v1.0 ngày 05/11/2026 và không chờ vòng ký riêng T2–T5, xem [quyết định](../contracts/README.md#quyết-định-chốt-contract--05112026). DOCX vẫn giữ nguyên trạng thái/checksum tại thời điểm tạo. Bản [v1.1 Candidate](../contracts/UTBridora_Contract_Pack_B01_B06_v1.1_Candidate.md) là diff kỹ thuật đã có checker DEV, không tự thay file được Word viện dẫn; xem [review T1-01](../contracts/T1_01_TECHNICAL_REVIEW.md).

[Về mục lục tài liệu](../README.md)
