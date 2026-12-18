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

Phiên bản hiện tại chưa kiểm thu hồi chứng thư (OCSP/CRL).
