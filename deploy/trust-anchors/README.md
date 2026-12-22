# Chứng thư tin cậy cho kiểm chữ ký số (chế độ `live`)

Thư mục này được gắn chỉ đọc vào backend tại `/app/trust-anchors` (`SIGNATURE_TRUST_ANCHORS_DIR`). Ở chế độ `live`,
backend chỉ tin chữ ký có chuỗi chứng thư nối tới một trong các file `.cer` ở đây.

- Nguồn: các trang "Thông tin CTCKS RootCA" và "Thông tin các CA công cộng" trên https://rootca.gov.vn
  (Tổ chức cung cấp dịch vụ chứng thực điện tử quốc gia).
- Gồm: chứng thư gốc quốc gia (Vietnam National Root CA, G3, MIC National Root CA, các gốc USBTOKEN, RS, MOBILEPKI)
  và chứng thư của các tổ chức cung cấp dịch vụ chứng thực chữ ký số công cộng.
- Bỏ: chứng thư dấu thời gian và lưu trữ (TSA, LTA, ERD, EMA) vì không cấp chứng thư ký cho doanh nghiệp.
- Tên file: 16 ký tự hex đầu của SHA-256 nội dung DER.
- Tạo lần đầu: 07/12/2026, 83 chứng thư.

Cập nhật khi rootca.gov.vn công bố chứng thư mới (chạy trên máy dev Windows, xem diff trước khi commit):

```powershell
./scripts/signature/refresh-trust-anchors.ps1
```

Kiểm thu hồi: với chữ ký đã nối được tới một chứng thư ở đây, backend hỏi OCSP theo địa chỉ ghi trong chứng thư của người ký,
không được thì tải CRL. Chỉ chấp nhận câu trả lời do chính đơn vị cấp (hoặc máy chủ OCSP được đơn vị cấp ủy quyền) ký, chỉ gọi
địa chỉ http/https công khai, không theo chuyển hướng. Cần backend ra được internet. `SIGNATURE_REVOCATION_TIMEOUT_MS`
(mặc định 4000) là thời gian chờ mỗi lần hỏi; đặt `0` để tắt, khi đó mục "Chữ ký chưa bị thu hồi" hiện "Chưa kiểm được".
