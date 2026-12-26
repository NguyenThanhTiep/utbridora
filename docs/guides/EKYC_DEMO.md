# eKYC DEMO người nộp hồ sơ xác minh doanh nghiệp

Lớp phụ bên cạnh chữ ký số: chữ ký số chứng minh **công ty cho phép**, eKYC chứng minh **đúng người** đã khai là người liên hệ
của hồ sơ xác minh theo trường. Chỉ là bản DEMO, dùng toàn công cụ miễn phí, không tự duyệt hồ sơ.

## Luồng

1. Doanh nghiệp mở hồ sơ xác minh (Bổ sung hồ sơ), khung "Xác minh người nộp hồ sơ (eKYC)" nằm dưới khung chữ ký số.
2. Tích đồng ý xử lý ảnh, rồi đưa ảnh **hai mặt** CCCD gắn chip, mặt trước trước: mỗi mặt chọn "Chụp bằng camera" (camera
   sau trên điện thoại, có khung đặt thẻ) hoặc "Tải ảnh lên" (JPEG/PNG); chọn nhầm thì bấm "Gỡ ảnh". Ô mặt sau chỉ hiện khi đã
   có mặt trước; chụp mặt trước bằng camera xong thì camera giữ nguyên và nhắc lật thẻ chụp mặt sau. Trình duyệt thu nhỏ ảnh
   còn cạnh dài 2400 px. Có ảnh (và đã đồng ý) là hệ thống đọc thử mã QR ngay (`POST .../ekyc/card/check`, không lưu gì):
   báo đọc được hay chưa, có đúng người liên hệ không, và hiện cho người đang chụp mọi trường trong mã QR (số CCCD, số CMND
   cũ, họ tên, ngày sinh, giới tính, nơi thường trú, ngày cấp). Quê quán, ngày hết hạn và nơi cấp không có trong mã QR.
3. Bật camera: video hiện thẳng trong khung oval (trình duyệt tự vẽ, phủ khung bằng SVG), câu hướng dẫn to ở trên nói việc
   cần làm, 6 bước là các "viên" bên dưới. Làm đúng thứ tự trong 90 giây, bước sau chỉ được tính khi bước trước đã xanh: nhìn
   thẳng (lấy khuôn mặt), nhắm mắt khoảng 1 giây rồi mở, quay trái, quay phải, ngước lên, cúi xuống. Xong 6 bước, vùng quanh
   oval chạy 7 màu cầu vồng hai vòng (0,2 giây mỗi màu; độ sáng lên xuống khoảng hai lần mỗi vòng, dưới mức 3 lần nháy mỗi
   giây của WCAG; bỏ qua nếu máy bật giảm chuyển động). Khung camera canh trái, thẳng hàng với phần ảnh thẻ.
4. Gửi (chỉ mở khi có đủ hai mặt thẻ và đã làm bước camera): backend đọc mã QR (mặt trước, không được thì thử mặt sau),
   chấm 6 điều, lưu kết quả. Nhà trường thấy kết quả trong khung "eKYC người nộp hồ sơ" của hồ sơ, dưới khung chữ ký số.

## 6 điều kiểm

| Điều | Ai kiểm | Đạt khi |
| --- | --- | --- |
| Đọc được QR | Backend, thư viện ZXing | QR có dạng `số CCCD\|số CMND\|họ tên\|ngày sinh\|giới tính\|địa chỉ\|ngày cấp` |
| Có mặt sau CCCD | Backend | Có ảnh mặt sau, mở được như một bức ảnh, không trùng từng byte với ảnh mặt trước |
| Số CCCD hợp lệ | Backend | 12 số; mã tỉnh 001–096; chữ số thứ 4 (thế kỷ, giới tính) và chữ số 5–6 (năm sinh) khớp ngày sinh, giới tính trong QR |
| Đúng người khai | Backend | Họ tên trong QR trùng "Người liên hệ" của hồ sơ (bỏ dấu, không phân biệt hoa thường) |
| Người thật trước camera | Trình duyệt, face-api.js | Đã nhắm rồi mở mắt, quay trái, quay phải, ngước lên và cúi xuống |
| Cùng khuôn mặt | Trình duyệt, face-api.js | Khoảng cách 128 chiều giữa ảnh trên CCCD và mặt trước camera ≤ 0,5, hiện thành điểm giống ≥ 50/100. Chặt hơn mức mặc định 0,6 của FaceMatcher: thử trên máy local, mặt người khác so với ảnh thẻ ra 0,56 (lọt qua 0,6), chủ thẻ ra 0,42 |

Cách trình duyệt nhận động tác (từ 68 điểm mốc trên mặt, ngưỡng tính theo chính người đang làm nên mắt to hay nhỏ đều nhận):

- Nhắm mắt: hai khung hình liền nhau có độ mở mắt thấp hơn 80% mức mắt mở của người đó, rồi mở lại trên 90%. Mức mắt mở chỉ
  học từ những khung đang mở mắt, nên nhắm lâu một giây không làm mốc bị kéo xuống.
- Quay trái/phải: đầu mũi lệch khỏi giữa hai mắt hơn 0,18 lần khoảng cách hai mắt (khoảng 22 độ).
- Ngước lên/cúi xuống: vị trí đầu mũi giữa đường mắt và miệng cao hơn hoặc thấp hơn 15% so với lúc nhìn thẳng; chỉ tính khi
  mặt gần như nhìn thẳng, để quay ngang không bị tính nhầm thành ngước hay cúi.
- Tư thế đầu được làm mượt; mỗi động tác phải giữ 0,8 giây mới tính, và phải nhìn thẳng lại trước khi sang động tác kế tiếp,
  nên giật đầu nhanh một cái không qua. Vòng xanh quanh oval cho thấy đã quay tới đâu, giữ được bao lâu.
- Cùng một người: mỗi lần nhìn thẳng lại sau một động tác, khuôn mặt được lấy lại và phải cách khuôn mặt lúc đầu không quá
  0,5; đổi người giữa chừng thì bước camera dừng và phải làm lại. Điểm giống với ảnh trên CCCD là trung vị của khoảng cách
  tới các lần lấy khuôn mặt đó (tối đa 4 lần), nên một khung lỡ mờ không làm trượt.
- Nhận diện chạy trong một Web Worker (`faceWorker.ts`, nhận ảnh dạng ImageBitmap, dùng OffscreenCanvas): việc dịch
  chương trình WebGL lần đầu (vài giây) và mọi lần nhận diện đều nằm ngoài luồng chính, nên trang không bị đơ. Trình duyệt
  không có Worker với OffscreenCanvas thì tự chạy trên trang như cũ. Mô hình được tải và chạy thử ngầm ngay khi tích ô đồng ý.
- Điểm mốc của mỗi khung hình lấy từ vùng mặt cắt ở cỡ cố định 112 px (`cropAndResize` + mặt nạ viền đen như face-api), không
  theo cỡ mặt: TensorFlow.js dịch lại chương trình WebGL cho mỗi cỡ tensor mới, trên Windows (Direct3D) mất khoảng 0,7 giây
  mỗi khung khi đầu cử động. Đo trên card AMD: mỗi khung từ 663 ms xuống 61 ms, video 18,5 lên 29 khung/giây; điểm mốc lệch
  dưới 1,2% bề rộng mặt so với face-api. Mã khuôn mặt (vài lần mỗi lượt) vẫn theo cách của face-api, vì cắt cỡ cố định làm
  mã lệch khoảng 0,4, quá gần ngưỡng 0,5.
- Không bật cờ `WEBGL_USE_SHAPES_UNIFORMS` của TensorFlow.js: cờ này dùng chung chương trình cho mọi cỡ ảnh nhưng làm bộ dò
  không thấy khuôn mặt ở cỡ 416 và 608 (đã thử trên ảnh mẫu của face-api).

## Dữ liệu

- Ảnh hai mặt CCCD chỉ nằm trong bộ nhớ backend lúc đọc QR rồi bỏ; ảnh khuôn mặt không rời trình duyệt.
- Bảng `verification_ekyc_checks` (migration V76) chỉ lưu: kết quả từng điều, họ tên trong QR, 4 số cuối CCCD, ngày sinh,
  khoảng cách khuôn mặt, người kiểm, thời điểm. Một dòng cho mỗi hồ sơ, làm lại thì ghi đè.
- Cần người dùng tích đồng ý; API trả 400 `EKYC_CONSENT_REQUIRED` nếu thiếu.

## Giới hạn (vì sao chỉ là DEMO)

- QR trên CCCD không có chữ ký điện tử, tự tạo QR giả được; chỉ chip NFC mới có dữ liệu do Bộ Công an ký, web không đọc được chip.
- Kiểm người thật và so khuôn mặt chạy trên trình duyệt, kết quả gửi lên có thể bị sửa; bản thật cần chạy phía server hoặc dịch vụ eKYC.
- Mô hình miễn phí kém chính xác hơn dịch vụ thương mại; ảnh chân dung trên thẻ nhỏ.

## Cấu hình

| Biến | Mặc định | Ý nghĩa |
| --- | --- | --- |
| `EKYC_DEMO_ENABLED` | `true` (local), `false` trong `compose.staging.yaml` | `false` ẩn cả hai khung và API trả 404 cho lệnh gửi |

nginx cho đường `/api/v1/enterprise/verifications/{id}/ekyc/check` nhận tối đa 4 MB. Mô hình khuôn mặt (khoảng 7 MB) được
Vite lấy từ gói `@vladmandic/face-api` khi chạy dev và chép vào `dist/models/face` khi build, không commit vào git.

## Thư viện (miễn phí, mã nguồn mở)

- [ZXing](https://github.com/zxing/zxing) `com.google.zxing:core` 3.5.3, Apache-2.0.
- [@vladmandic/face-api](https://github.com/vladmandic/face-api) 1.7.15, MIT (kèm TensorFlow.js); chỉ tải khi người dùng bật camera.

## Kiểm thử

- Backend: `CitizenCardQrTest` (tạo ảnh QR bằng ZXing rồi đọc lại, kiểm số CCCD, so tên, nhận ảnh mặt sau), `EkycServiceTest` (chấm 6 điều).
- Giao diện: `tests/ekyc.ui.spec.ts` với bộ nhận diện giả theo kịch bản, không cần camera.
- Thử tay: web local, tài khoản doanh nghiệp, CCCD của chính mình; không dùng CCCD của người khác.
