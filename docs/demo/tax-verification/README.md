# Demo xác minh mã số thuế — MOCK local

Bộ tám tình huống được đóng gói từ demo ngày 30/11/2026 trên workspace `feature/navigation-restructure`. Phần điều hướng đang sửa không thuộc gói này. Dữ liệu được tái tạo qua API trên nền 2.000 sinh viên / 35 tổ chức, không chuyển database, mật khẩu hoặc kết quả tra cứu LIVE giữa các máy.

Tên doanh nghiệp trong dataset chỉ là nhãn tình huống. Tên pháp lý, địa chỉ, trạng thái tạm ngừng/giải thể và quyết định trong các ca dưới đây là **mô phỏng**, không phải kết luận về doanh nghiệp thật.

## Chạy trên máy dev

Yêu cầu Docker Desktop ở chế độ Linux containers và Windows PowerShell. Node, Java và MySQL chạy trong container; không cần cài Node trên host.

```powershell
git pull --ff-only origin main
.\run-partner-demo.cmd start
.\run-tax-demo.cmd apply
```

Chạy tại checkout chứa `run-partner-demo.cmd`. `start` build phiên bản mới và giữ volume, tài khoản, mật khẩu hiện có. Không chạy `reset-demo`. Nếu thư mục có thay đổi local khiến Git từ chối pull, giữ các thay đổi đó và xử lý riêng; không reset để chạy demo.

`run-tax-demo.cmd` không có đối số chỉ in phương án, không đọc database hay gửi API. `apply` kiểm tra container đúng project, database demo có marker khớp server, đủ dataset, nguồn MOCK, worker và scanner khỏe trước khi nạp. Hai quyết định `REQUEST_INFO` / `APPROVE` bên dưới là hành động demo có chủ đích của tài khoản trường qua API, không phải hệ thống tự duyệt theo kết quả MST.

Lệnh nạp không chạy tự động khi ứng dụng khởi động. Mỗi máy cần thực hiện `apply` một lần; Git không chứa volume dữ liệu. Nếu máy này đã có tám ca ngày 30/11, công cụ nhận diện marker và kiểm tra để dùng lại, không tạo bản sao. Khi một ca đã được người dùng thay đổi, công cụ dừng và giữ nguyên ca đó.

Nếu dùng project khác:

```powershell
.\run-partner-demo.cmd start -ProjectName utbridora-partner-docker-review
.\run-tax-demo.cmd apply -ProjectName utbridora-partner-docker-review
```

Chọn cổng không trùng khi chạy nhiều project. Trang mặc định: **http://localhost:8080/**. Mật khẩu dùng file `.local-data/<project>/LOGIN.private.txt` trên chính máy chạy, không lấy mật khẩu máy khác.

## Xem từng chức năng

1. Đăng nhập tài khoản trường `utb20261128.ctu.canbo@demo.utbridora.test`, dùng mật khẩu chung dataset trong file riêng nói trên.
2. Mở http://localhost:8080/school/verifications và chọn **Đại học Cần Thơ**. Trường thấy bảy ca đã gửi; bản nháp không xuất hiện ở phía trường.
3. Mở ca khớp/sai lệch để xem dữ liệu khai báo so với nguồn **MOCK**, tải PDF có dòng `LOCAL MOCK DEMO — NOT LEGAL EVIDENCE` (nội dung PDF dùng dấu gạch ASCII).
4. Thử **Kiểm tra lại MST** trên hồ sơ đã gửi: trạng thái chờ → worker xử lý → kết quả mới. Có thời gian chờ 30 giây giữa hai lần hoàn tất. Kết quả MOCK không tự ban hành quyết định duyệt.
5. Đăng xuất, dùng tài khoản doanh nghiệp trong bảng; mở http://localhost:8080/enterprise/verifications, chọn đúng doanh nghiệp và trường Cần Thơ.
6. Với ca `08-DRAFT`, mở **Bổ sung hồ sơ → Tra cứu MST**. Thử `0101248141`, `0300000000`, `0300000018`, `0300000025`. Lưu/gửi sẽ thay đổi bản demo; không cần gửi chỉ để xem giao diện.

| Ca | Kết quả / trạng thái mong đợi | Email doanh nghiệp |
| --- | --- | --- |
| 01-MATCH | Khớp nguồn MOCK, `SUBMITTED` / `MATCHED_ACTIVE` | `utb20261128.data.mentor1@demo.utbridora.test` |
| 02-MISMATCH | Sai tên/địa chỉ, `SUBMITTED` / `INFO_MISMATCH` | `utb20261128.bk.dieuphoi@demo.utbridora.test` |
| 03-SUSPENDED | MOCK tạm ngừng, `SUBMITTED` / `INACTIVE_OR_INVALID` | `utb20261128.bk.dieuphoi@demo.utbridora.test` |
| 04-NOTFOUND | MOCK không có dữ liệu, `SUBMITTED` / `UNVERIFIED_OFFLINE` | `utb20261128.bk.dieuphoi@demo.utbridora.test` |
| 05-DISSOLVED | MOCK giải thể, `SUBMITTED` / `INACTIVE_OR_INVALID` | `utb20261128.frt.hr@demo.utbridora.test` |
| 06-NEEDSCHANGES | Quyết định DEMO yêu cầu bổ sung, `NEEDS_CHANGES` | `utb20261128.mtr.mentor1@demo.utbridora.test` |
| 07-APPROVED | Quyết định DEMO duyệt có tham chiếu, `APPROVED` | `utb20261128.ree.hr@demo.utbridora.test` |
| 08-DRAFT | Nháp có PDF, chưa gửi/chưa có kết quả | `utb20261128.vsc.hr@demo.utbridora.test` |

Ba ca dùng `bk.dieuphoi` thuộc ba doanh nghiệp khác nhau; đổi tổ chức đang chọn để xem. Tên/ID tổ chức chính xác nằm trong [fixture](../../../scripts/tax-demo/scenarios.json). Tất cả tài khoản doanh nghiệp và trường trên dùng mật khẩu dataset, không dùng mật khẩu Admin.

## Khi nạp bị gián đoạn

Giữ `.local-data/<project>/tax-demo/`, đặc biệt `journal.private.json`: nó chứa ID/khoá thao tác để tiếp tục, không chứa mật khẩu/session/CSRF. Chạy lại cùng lệnh sẽ dùng lại các thao tác và kiểm quyền hiện hành; không bỏ qua scanner. Lỗi API, nguồn LIVE, file chưa CLEAN, verdict không đúng hoặc hồ sơ bị sửa đều dừng trước quyết định tiếp theo.

Nếu tiến trình bị tắt đột ngột, `seed.lock` có thể còn. Xác nhận container Node nạp demo đã dừng bằng Docker Desktop hoặc `docker ps` rồi chỉ xóa file lock đó; giữ journal. Không xóa cả thư mục để ép nạp lại. Nếu journal không khớp server/fixture, hoặc đã chỉnh sửa/nộp ca nháp, xử lý ca cụ thể hoặc tạo project demo riêng, không tự ghi đè dữ liệu.

Fixture và công cụ không sửa migration, quyền nghiệp vụ, trạng thái xác minh của 35 tổ chức hoặc dữ liệu sinh viên; không đặt cờ CLEAN, không ghi bảng kết quả thuế bằng SQL. PDF được tạo, upload, quét rồi mới gửi hồ sơ; bảy kết quả do worker MOCK tính. Các kiểm tra tự động của seeder dùng HTTP giả lập và được ghi riêng trong CI, không thay nghiệm thu trên database thật hay chứng nhận nhà cung cấp thuế LIVE.
