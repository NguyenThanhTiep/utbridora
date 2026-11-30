# Contract danh bạ đối tác 1.1.0 — bản cuối để phê duyệt

Ngày 29/11/2026. **FINAL_READY_FOR_FORMAL_APPROVAL**. Người dùng đã đồng ý QD-01–07, các điều chỉnh và quy tắc nghiệp vụ RC2, đồng thời yêu cầu hoàn tất đối chiếu và niêm phong bản cuối trước lập trình. Gói này giữ nguyên hành vi/quyền của RC2; chưa ghi thay người dùng một quyết định phê duyệt chính thức cho hash cuối.

Đọc [Contract](CONTRACT.md), [trạng thái phê duyệt](APPROVAL.md), [báo cáo đối chiếu cuối](../../../../../../../outputs/partner-directory-contract-final-20261129/FINAL_RECONCILIATION.md) và [phạm vi lượt 3](BATCH_03_SCOPE.md). [RELEASE_NOTES](RELEASE_NOTES.md) liệt kê chính xác khác biệt so với RC2. [MANIFEST](MANIFEST.json) niêm phong toàn bộ tệp; hash manifest nằm trong biên nhận đầu ra riêng để tránh tự tham chiếu.

| Phần | Nguồn triển khai sau phê duyệt |
| --- | --- |
| API và DTO | [OpenAPI 3.1](openapi.json), [22 operations](operations.json), [53 schemas](schemas.json), [ví dụ](examples.json) |
| Quyền, policy, trạng thái và owner | [permissions](permissions.json), [policy](policy.json), [states](states.json), [ports](ports.json) |
| Tương thích endpoint cũ | [BASELINE_OVERLAY](BASELINE_OVERLAY.json), giữ nguyên 101 operations nền ngoài 17 overlay tường minh |
| Database, migration và audit | [Data model](DATA_MODEL_AND_MIGRATION.md), [DDL mục tiêu](schema.contract.sql), [audit/errors](AUDIT_ERRORS.json) |
| Privacy, nguồn hoạt động | [Projection](PRIVACY_AND_PROJECTIONS.md), [Metric Dictionary](METRIC_DICTIONARY.md), [metric registry](metrics.json) |
| SRS và quyết định | [Đối chiếu SRS](SRS_ALIGNMENT.md), [QD/errata](PRODUCT_DECISIONS_AND_ERRATA.md), [SOURCES](SOURCES.json) |
| UI và mockup | [UI contract](UI_CONTRACT.md), [mockup và ảnh desktop/mobile](../../../../../../../outputs/partner-directory-contract-final-20261129/README.md) |
| Acceptance | [ACCEPTANCE](ACCEPTANCE.md), [96 ca NOT_RUN](acceptance.json), [traceability](TRACEABILITY.json) |

Đây là delta trên network v1/lifecycle v1; không thay bản v1.0 đã niêm phong hoặc sửa SRS REVIEW03. Bản REVIEW03 còn những câu trạng thái/đường dẫn RC1 mang tính lịch sử; bảng đối chiếu giải thích cách đọc, không mở lại quyết định sản phẩm. Lượt 1/2 giữ biên nhận, lượt 3/4 chưa bắt đầu. Không có mã ứng dụng, migration đã cài, dữ liệu DB, thư mời thật hoặc deploy được tạo trong bước chốt này.
