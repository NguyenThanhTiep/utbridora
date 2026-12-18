# Bộ contract tổ chức và mạng lưới đối tác

Phiên bản 1.0.0 ngày 29/11/2026, **SPECIFIED_FOR_IMPLEMENTATION**, theo [SRS v1.0 đã chốt](../../../srs/extensions/ORGANIZATION_NETWORK_SRS_v1.0.md). Bộ này hoàn thành đặc tả G1 để dev triển khai, gồm 101 thao tác API hiệu lực: 48 thao tác kế thừa và 53 thao tác bổ sung/hiệu chỉnh; 133 schema; 8 capability mới. Các API SPECIFIED chưa tự xuất hiện trong runtime.

Đọc [CONTRACT](CONTRACT.md) trước để nắm quyền, trạng thái, giao dịch và tương thích. Sau đó dùng các tài liệu theo công việc:

| Công việc | Tài liệu |
| --- | --- |
| Backend/frontend tích hợp API | [OpenAPI](openapi.json), [schemas](schemas.json), [operations](operations.json), [ví dụ đúng/sai](examples.json) |
| Phân quyền và module ownership | [permissions/guards](permissions.json), [owner ports](ports.json), [audit/errors](AUDIT_ERRORS.json) |
| Trạng thái và giới hạn | [states](states.json), [policy](policy.json), [amendments](AMENDMENTS.md) |
| Persistence và migration | [data model](DATA_MODEL.md), [DDL mục tiêu](schema.contract.sql), [implementation và rollout](IMPLEMENTATION.md) |
| Giao diện và điều hướng | [UI contract](UI_CONTRACT.md) |
| QA và truy vết | [65 requirement mappings](TRACEABILITY.json), [30 ca contract bổ sung](ACCEPTANCE.json), [130 ca và7 E2E của SRS](../../../srs/extensions/organization-network-v1.0/ACCEPTANCE.md) |
| Nguồn và bàn giao | [SOURCES](SOURCES.json), [DELIVERY](DELIVERY.json), [MANIFEST](MANIFEST.json), [VALIDATION](VALIDATION.json) |

Mọi ca runtime giữ NOT_RUN. Kiểm tài liệu chỉ xác nhận tính nhất quán; chưa phải OpenAPI external linter, MySQL migration test, actual API/browser/scanner/mail/provider hoặc QA acceptance. Không có credential trong bundle. Raw SRS/contract và snapshot v0.1/v1.0 giữ hash; mục lục điều hướng còn thay đổi không nằm trong manifest niêm phong.

Nguồn sinh machine registries là [build_org_network_spec.mjs](../../../../scripts/contracts/build_org_network_spec.mjs). Generator chỉ đọc nguồn đã chốt và ghi file trong bộ contract này; không chạy generator cũ hoặc sửa mã ứng dụng. CONTRACT, AMENDMENTS, DATA_MODEL, UI_CONTRACT, IMPLEMENTATION và SQL được biên tập trực tiếp. Nếu sửa thiết kế sau niêm phong, phát hành version/receipt phù hợp và cập nhật manifest; không ghi lại quyết định cũ cho bytes mới.

```powershell
node scripts/contracts/build_org_network_spec.mjs
node docs/contracts/extensions/organization-network-v1/verify.mjs
```

Checker chỉ đọc, không ghi receipt. Biên nhận VALIDATION được lưu riêng sau khi công cụ trả PASS. DDL là thiết kế, không phải migration đã được phân số hoặc lệnh cài đặt. Không dùng công việc tài liệu này để deploy/restart, đổi dữ liệu hoặc gọi provider thật.
