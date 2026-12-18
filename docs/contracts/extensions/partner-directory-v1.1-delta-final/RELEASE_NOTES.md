# Đối chiếu 1.1.0 với RC2

Không phát hiện lỗi kỹ thuật mới buộc thay hành vi, quyền hoặc schema wire trong lần chốt này. QD-01–07 và quy tắc nghiệp vụ RC2 giữ nguyên. Không có RC3 vì không có sửa nghiệp vụ/kỹ thuật cần review lại.

| Nhóm | Khác biệt so với RC2 |
| --- | --- |
| OpenAPI | Chỉ info.title/version/description cho version cuối; paths, parameters, requests, responses, security và components giữ nguyên |
| JSON Schema | Chỉ $id thành urn:utbridora:partner-directory:1.1.0; 53 definitions giữ nguyên |
| policy/permissions | Chỉ status tài liệu; mọi giới hạn/predicate/guard/catalog giữ nguyên, chưa cài runtime |
| operations, overlay, ports, states, audit/errors, DDL, examples, metrics và acceptance/traceability | Giữ nguyên bytes RC2 |
| Contract, README, SRS_ALIGNMENT, UI/acceptance | Bổ sung version/status/gate cuối và đường dẫn bàn giao hiện hành; không sửa SRS REVIEW03, v1.0 hoặc RC1/RC2 |
| Hồ sơ bàn giao | Thêm APPROVAL, phạm vi lượt 3, manifest, báo cáo đối chiếu và biên nhận; kiểm tài liệu tách khỏi kiểm runtime/QA |
| Mockup | Giữ nguyên HTML/JS RC2, render kiểm thiết kế lại ở output mới; không sửa ảnh/receipt cũ |

DIFF_FROM_RC2.json ghi hash và phân loại từng tệp. Những câu “RC2/chờ duyệt” còn trong các tài liệu kế thừa mô tả xuất xứ và gate lịch sử, không là một policy khác. README/APPROVAL là nguồn trạng thái của bản cuối; API/DTO/quyền theo Contract/registry trong cùng manifest.
