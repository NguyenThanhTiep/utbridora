# Tài liệu đặc tả yêu cầu

## Phụ lục đăng ký và vòng đời tổ chức ngày 28 tháng 11 năm 2026

[Phụ lục SRS v1.0](extensions/ORGANIZATION_LIFECYCLE_SRS_v1.0.md) bổ sung luồng đăng ký tự phục vụ, xác thực email, xét duyệt tổ chức, mandate người đại diện, thiết lập trường/kỳ, thành viên, thay người đại diện, đình chỉ và khôi phục. Dùng cùng [Contract Organization Lifecycle v1.0](../contracts/extensions/organization-lifecycle-v1/README.md), gồm OpenAPI, schema, DDL mục tiêu, registry và ma trận nghiệm thu.

Phần bổ sung được thiết kế theo yêu cầu người dùng ngày 28/11/2026; hiện ở mức SPECIFIED, chưa triển khai hoặc QA nghiệm thu. SRS v1.2.4 và Contract v1.1 đã được duyệt làm căn cứ ngày 13/11/2026 theo [bản ghi quyết định](../contracts/README.md); các nhãn cũ bên dưới là lịch sử của snapshot, không yêu cầu duyệt lại baseline. Nội dung/hash của hai baseline giữ nguyên; extension chỉ bổ sung phạm vi được chỉ rõ.

## Baseline được giữ nguyên

| Tài liệu | Trạng thái | Contract đi kèm |
|---|---|---|
| [UTBridora SRS tổng thể v1.2.4](UTBridora_SRS_Tong_The_v1.2.4.docx) | Đề xuất hợp nhất; chưa có signoff đầy đủ | [Contract Pack B01–B06 v1.0 Candidate](../contracts/UTBridora_Contract_Pack_B01_B06_v1.0_Candidate.md) |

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
