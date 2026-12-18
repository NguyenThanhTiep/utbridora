# Bộ đặc tả đăng ký và vòng đời tổ chức

Phiên bản 1.0 ngày 28 tháng 11 năm 2026. Bộ này bổ sung SRS v1.2.4 và Contract v1.1 để phát triển toàn bộ luồng từ người đại diện chưa có role đến tổ chức vận hành, cùng các nhánh thay đổi và phục hồi. Trạng thái hiện tại là SPECIFIED; backend, frontend, migration và QA cho phần mở rộng chưa được thực hiện.

Đọc theo thứ tự:

1. [Phụ lục SRS](../../../srs/extensions/ORGANIZATION_LIFECYCLE_SRS_v1.0.md): yêu cầu Must, tác nhân và tiêu chí chấp nhận.
2. [Contract](CONTRACT.md): quyền, trạng thái, cross-field, transaction, token/file và tương thích.
3. [OpenAPI](openapi.json), [schema](schemas.json), [operation registry](operations.json), [owner ports](ports.json).
4. [DDL mục tiêu](schema.contract.sql), [policy](policy.json), [state machine](states.json), [permission](permissions.csv), [quyền từng endpoint](authority_matrix.csv), [audit](audit.csv), [error](errors.csv).
5. [Ví dụ DTO](examples.json), [ca nghiệm thu](acceptance.json), [ma trận truy vết](traceability.csv).
6. [Điều hướng giao diện](UI_ROUTES.md), [giao việc triển khai](IMPLEMENTATION.md), [kiểm tra bundle](VALIDATION.json).

`schema.contract.sql` không phải migration để chạy lên DB hiện tại. Mã nguồn triển khai phải thêm migration đúng lineage, giữ các source frozen và chạy kiểm thử thật trước release. API mới không xuất hiện trong ứng dụng chỉ vì tài liệu đã được thêm.

Kiểm tra nhất quán offline bằng Python3.10 trở lên:

```powershell
python docs/contracts/extensions/organization-lifecycle-v1/verify_bundle.py
```

Checker không truy cập Docker, VPS, database hoặc mạng; kiểm local references, DTO examples theo subset schema được dùng, unique registry, truy vết và baseline SHA256. Không thay OpenAPI external linter, MySQL migration test, security test hoặc browser E2E. Các acceptance case giữ NOT_RUN cho tới khi có evidence thực tế.

Nguồn sinh SRS requirement sections, OpenAPI/schema và registry là [build_org_lifecycle_spec.py](../../../../scripts/contracts/build_org_lifecycle_spec.py). Sửa nguồn này khi thay đổi phần được sinh, rồi chạy generator và checker; CONTRACT.md, DDL và IMPLEMENTATION.md được biên tập trực tiếp, phải cập nhật đồng bộ. Generator không thực thi SQL hoặc đổi source ứng dụng.

Theo dõi phạm vi: requirement ORG-01..ORG-36; mỗi thay đổi tương lai ghi version và requirement tương ứng. Bộ này bao phủ vòng đời hiện được yêu cầu, không đưa cam kết rằng mọi chính sách hoặc tích hợp tương lai sẽ không bao giờ cần thay đổi thiết kế.
