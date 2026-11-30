# Bộ thiết kế đăng ký tổ chức và mạng lưới đối tác

Đọc [SRS chi tiết v0.1](../ORGANIZATION_NETWORK_SRS_v0.1.md) trước. Đây là bản trình người dùng duyệt phạm vi và DEC-01..11; không phải quyết định đã duyệt hoặc triển khai ứng dụng.

## Tài liệu sử dụng

- [SRS](../ORGANIZATION_NETWORK_SRS_v0.1.md): tác nhân, luồng, yêu cầu, trạng thái, dữ liệu, quyền, màn hình, ngoại lệ và cổng bàn giao.
- [ACCEPTANCE](ACCEPTANCE.md): ca thuận/nghịch theo yêu cầu và sáu kịch bản đầu cuối, toàn bộ NOT_RUN.
- [TRACEABILITY](TRACEABILITY.json): mã yêu cầu, owner, căn cứ, hai ca và trạng thái thiết kế.
- [DEPENDENCIES](DEPENDENCIES.json): các tài liệu vòng đời tổ chức được nhập nguyên trạng từ workspace gốc ngày 28/11; giữ hash, không có env.
- [VALIDATION](VALIDATION.json): kết quả kiểm tra tính nhất quán của bộ thiết kế mới, không chạy ứng dụng.
- [MANIFEST](MANIFEST.json): hash của tài liệu và công cụ trong bộ thiết kế mới.

## Phần được giữ và phần bổ sung

Giữ validator, normalizer và adapter tra cứu MST, job theo lần gửi T5, upload minh chứng, FileDropzone và các cải tiến portal/báo cáo của commit nền `86c0292`. Đối chiếu gần đúng tiếp tục là công cụ hỗ trợ rà, không phải phép xác nhận quyền đại diện hoặc mô hình uy tín.

Kế thừa đầy đủ [ORG-01..ORG-36](../ORGANIZATION_LIFECYCLE_SRS_v1.0.md) và [contract vòng đời](../../../contracts/extensions/organization-lifecycle-v1/CONTRACT.md). Bộ nguồn này ở trạng thái SPECIFIED. Các biên nhận kiểm tra cũ được sao chép để truy vết; không có nghĩa checker cũ vừa được chạy trên nhánh này. `manifest.json` cũ còn mô tả cả các README tại thời điểm nguồn; bộ mới không dùng nó để khẳng định toàn bộ checkout hiện tại giống snapshot cũ.

Phần mới cần contract/amendment gồm: kiểm application trước khi có business role; quyền reviewer đọc nội dung evidence; không fallback live về mock; lịch sử recheck không bị xóa; profile/danh bạ/kết nối; quản trị phản ánh và quyết định nhạy cảm; các điểm UX và nhánh nộp tệp Task còn thiếu.

## Điều kiện bắt đầu code

Người dùng duyệt bản SRS và các lựa chọn DEC trước. Sau đó cụ thể hóa contract bổ sung, đặc biệt capability, owner ports, DTO/OpenAPI, trạng thái, policy, audit/error, retention và migration. Các yêu cầu nền đã duyệt không phải duyệt lại; thay đổi mới phải có amendment cụ thể và truy vết.

Thứ tự triển khai G0..G6 nằm trong SRS. Không merge/push/deploy/restart hoặc chuyển QA_ACCEPTED chỉ vì tài liệu đã hoàn thành. File cấu hình private tiếp tục ở workspace được phép; không sao chép bí mật vào bộ đặc tả hay fixture.

## Kiểm tra tài liệu

Chạy công cụ chỉ đọc bằng Node.js:

```powershell
node docs/srs/extensions/organization-network-v0.1/verify.mjs
```

Công cụ kiểm ID, liên kết, traceability, trạng thái ca, hash nguồn nhập và baseline; kết quả được in ra. Công cụ không sửa VALIDATION, không chạy generator cũ, ứng dụng, DB, Docker hoặc gọi mạng. Nếu thay đổi tài liệu, cập nhật TRACEABILITY/MANIFEST/VALIDATION có version phù hợp sau khi kiểm; không dùng lại nhãn duyệt của bytes cũ.
