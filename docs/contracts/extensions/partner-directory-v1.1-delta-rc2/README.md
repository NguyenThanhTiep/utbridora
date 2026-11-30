# Contract delta danh bạ đối tác để review

Phiên bản **1.1.0-rc2**, ngày 29/11/2026, trạng thái **DRAFT_PENDING_CONTRACT_APPROVAL**. Người dùng đã chốt QD-01–07; bản Contract này cụ thể hóa các quyết định để review trước khi lập trình. Quyết định sản phẩm không được ghi thành phê duyệt Contract hoặc bằng chứng runtime.

Đọc [quyết định và errata](PRODUCT_DECISIONS_AND_ERRATA.md), sau đó [Contract](CONTRACT.md). [SRS REVIEW03](../../../srs/extensions/ORGANIZATION_NETWORK_SRS_v1.1_REVIEW_03.md) sửa các câu không nhất quán của REVIEW02; bản REVIEW02 và receipt cũ giữ nguyên bytes. Không sửa quyết định v1.0 đã niêm phong.

Người dùng đã đồng ý phần nghiệp vụ RC1 và yêu cầu rà bốn điểm kỹ thuật cuối. RC2 chỉ sửa các khoảng trống đó, không thiết kế lại QD-01–07. Đọc [báo cáo bốn mục](../../../../../../../outputs/partner-directory-contract-rc2-review-20261129/FINAL_REVIEW.md) và [đối chiếu SRS/rate/query](SRS_ALIGNMENT.md). PASS trong báo cáo là cấp đặc tả, không là QA/runtime hoặc phê duyệt toàn bộ Contract.

| Nội dung review | Tài liệu |
| --- | --- |
| API và kiểu dữ liệu | [OpenAPI 3.1](openapi.json), [22 operations](operations.json), [schemas](schemas.json), [ví dụ](examples.json) |
| Quyền và giao dịch | [Contract](CONTRACT.md), [permissions](permissions.json), [owner ports](ports.json), [states](states.json), [policy](policy.json) |
| Delta chính xác so với nền | [Baseline overlay](BASELINE_OVERLAY.json), [quyết định và errata](PRODUCT_DECISIONS_AND_ERRATA.md) |
| Lưu trữ và nâng cấp | [Data model và migration](DATA_MODEL_AND_MIGRATION.md), [DDL thiết kế](schema.contract.sql) |
| Privacy và projection | [Privacy contract](PRIVACY_AND_PROJECTIONS.md), [audit/errors](AUDIT_ERRORS.json) |
| Định nghĩa và khả năng triển khai chỉ số | [Metric Dictionary](METRIC_DICTIONARY.md), [registry](metrics.json) |
| UI và mockup | [UI contract](UI_CONTRACT.md), [bộ mockup và ảnh](../../../../../../../outputs/partner-directory-contract-rc2-review-20261129/README.md) |
| Nghiệm thu và bốn lượt | [Acceptance](ACCEPTANCE.md), [cases](acceptance.json), [traceability](TRACEABILITY.json) |
| Nguồn và kiểm tài liệu | [SOURCES](SOURCES.json), [MANIFEST](MANIFEST.json), [review receipt](../../../../../../../outputs/partner-directory-contract-rc2-review-20261129/REVIEW_RECEIPT.json) |

Đây là **overlay**, không phải bản thay toàn bộ 101 operations của network v1.0.0. API/profile/File Service kế thừa giữ nguyên wire shape trừ điểm được liệt kê rõ trong BASELINE_OVERLAY. Chưa có route, migration hoặc capability mới nào được cài vào ứng dụng. Lượt1/2 giữ biên nhận; lượt3/4 vẫn NOT_STARTED. T5 evidence và task files/revisions của lượt3, ReviewCase và hồi quy liên module của lượt4 vẫn thuộc kế hoạch trước.

Mọi ca acceptance hiện tại giữ **NOT_RUN**. Kiểm JSON/liên kết/hash và render mockup chỉ kiểm tài liệu thiết kế. Không gọi DB, provider, SMTP, backend; không gửi lời mời thật, không deploy. Bookmark và AI hỗ trợ hoàn thiện hồ sơ ngoài delta này.
