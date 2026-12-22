# Theo dõi G0–G5

Cập nhật theo PR hoặc buổi họp. Mốc G0 gồm SHA công bố, xác nhận lấy code và chạy baseline của từng thành viên. Thuận ghi SHA vào thông báo nhóm sau khi kiểm tra remote.

## Bảng điều phối của Thuận

Mở tên mốc để xem việc làm song song và phụ thuộc. Đổi ô ☐ thành ✓ khi người nhận đã kiểm tra đầu ra. Với phần bị chặn, ghi BLOCKED và dẫn đến bằng chứng trong nhật ký bên dưới. Thuận chỉ chốt khi đủ điều kiện của mốc.

| Mốc | Hậu | Hưng | Toàn | Quang | Thuận | Trạng thái mốc |
|---|---|---|---|---|---|---|
| [G0](IMPLEMENTATION_PLAN.md#g0) | ☐ Máy, gói, nhánh | ☐ Reader, nhánh | ☐ Mapping, nhánh | ☐ Ma trận máy, nhánh | ☐ SHA remote và 4/4 kiểm tra | REVIEW |
| [G1](IMPLEMENTATION_PLAN.md#g1) | ☐ Baseline, pilot | ☐ 3 file, KB | ☐ Chat, preview mẫu | ☐ Mock máy thứ hai | ☐ Duyệt nguồn, tách test | TODO |
| [G2](IMPLEMENTATION_PLAN.md#g2) | ☐ Nạp lại adapter | ☐ Recall, nối model | ☐ Intent, memory | ☐ Dựng runtime | ☐ Kiểm PR và version | TODO |
| [G3](IMPLEMENTATION_PLAN.md#g3) | ☐ Suy luận thật | ☐ Nguồn, tóm tắt | ☐ Chat nhiều lượt | ☐ Quyền, lỗi | ☐ Xác nhận luồng tài liệu | TODO |
| [G4](IMPLEMENTATION_PLAN.md#g4) | ☐ Đề xuất có cấu trúc | ☐ Kiểm nguồn nếu có | ☐ 5 → 7, hủy, lưu | ☐ 0 khi hủy, 1 khi lưu | ☐ Kiểm AI thật và T5 | TODO |
| [G5](IMPLEMENTATION_PLAN.md#g5) | ☐ Manifest, đối chứng | ☐ Tái tạo KB | ☐ Hồi quy, demo | ☐ Offline, tải, máy nhận | ☐ Khóa bản và kết luận | TODO |

## Điểm cần xác nhận

| Phụ thuộc | Người theo dõi | Cần trước khi nào | Bằng chứng còn cần |
|---|---|---|---|
| Nhánh tích hợp | Thuận | G0 trước khi tách nhánh | SHA G0 trên remote và 4 xác nhận. e5b2cc2 là mốc kiểm kê |
| GPU, máy nhận, lịch cuối tuần | Quang + Hậu → Thuận | G0 trước khi chốt lịch | Máy, khung giờ sử dụng và tên người dựng lại |
| Nguồn, quyền dùng cho KB và train, bộ test, ngưỡng chấm | Thuận + PM + Quang | G1 trước khi dùng dữ liệu | Phạm vi cho phép, phiên bản, người duyệt và nhóm test tách riêng |
| Quyền upload, binding, purpose, scanner | Thuận + T1 + Toàn | Trước upload thật G3 | Quyết định T1 và ca kiểm tra quyền |
| Sinh đề xuất từ câu chat không có tài liệu | Hậu + Toàn → Thuận và Team Code | Chốt tại G1 để kịp G4 | Cách xử lý đã duyệt và ví dụ thật. API analyze hiện cần context |
| Tài khoản, tổ chức, kỳ và danh mục thử | Thuận + T5 + Toàn | Xin tại G0, cần trước thử lưu G4 | Xác nhận môi trường test và quyền. Không ghi thông tin đăng nhập vào đây |

## Hiện trạng các task đã kiểm kê

| Task | Owner | Trạng thái | Minh chứng hoặc việc kế tiếp |
|---|---|---|---|
| LAI-L01 | Thuận | REVIEW | REPO_AUDIT, SHA e5b2cc2, 01c0e19 và 238eda6 |
| LAI-L02 | Thuận | IN_PROGRESS | SRS 1.2.5 đã đối chiếu. Chờ PM xác nhận amendment, T1 file purpose, T5 catalog và AI V3 |
| LAI-L03 | Thuận | REVIEW | Mock HTTP 8/8 tại máy soạn, chờ xác nhận 4 người và contract thật |
| LAI-M01 | Hậu | TODO | Chạy lại package sạch, gửi manifest và bảng chấm |
| LAI-R01 | Hưng | REVIEW | Audit chạy lại 64/64 ca con. Cần đủ suite có PyMuPDF, nguồn và scope |
| LAI-I01 | Toàn | TODO | Mapping Chat/Answer, kế hoạch sửa form và test |
| LAI-Q01 | Quang | TODO | Máy nhận, phiên bản, smoke test và cách tái lập |

## Cập nhật hằng ngày

| Giờ | ID và owner | Branch, SHA, PR | Lệnh, máy, version, mode | Expected → actual, pass/tổng | Blocker, người xử lý, hạn | Reviewer, rollback |
|---|---|---|---|---|---|---|
| | | | | | | |

Ghi rõ MOCK, RULE, REAL_MODEL hoặc E2E. TODO → IN_PROGRESS → REVIEW → DONE theo [kế hoạch Local AI](../docs/PLAN.md) §18. Nếu không đủ đầu vào ghi BLOCKED. Không gộp kết quả nhiều lần chạy hoặc ghi số giả vào báo cáo.
