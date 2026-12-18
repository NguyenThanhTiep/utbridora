# Thiết kế danh bạ và hồ sơ đối tác

Ngày 29/11/2026. Trạng thái **DRAFT_FOR_REVIEW**, chưa thay SRS mạng lưới v1.0 hoặc bộ contract đã niêm phong. Định hướng sản phẩm căn cứ yêu cầu mới của người dùng: khám phá sớm sau xác thực email, hồ sơ thống nhất cho tổ chức mới/lâu năm, dữ liệu có chủ thể và nguồn, thiết kế UX tổng thể trước khi chia triển khai.

Phương án đề xuất: tài khoản ACTIVE có email proof hợp lệ được khám phá danh bạ giới hạn mà không cần application hoặc membership. Chỉ hồ sơ đã công bố và đồng ý riêng cho nhóm này xuất hiện. Quyền xem đầy đủ và kết nối tiếp tục theo workspace/grants hiện hành. Tổ chức mới có hồ sơ chuyên nghiệp đầy đủ nội dung tự khai; khối hoạt động chỉ hiển thị dữ liệu đủ nguồn và quyền.

**Điểm đọc chính sau yêu cầu hợp nhất:** [SRS tích hợp v1.1 DRAFT](../ORGANIZATION_NETWORK_SRS_v1.1_DRAFT.md) có toàn bộ65 NET kế thừa và delta, §18 chi tiết bổ sung, §19 bàn giao trong đúng bốn lượt. [Đặc tả bốn lượt](FOUR_BATCH_DELIVERY_SPEC.md) và [ma trận112 mã NET/ORG/DPR](FOUR_BATCH_TRACEABILITY.json) là phần vận hành của cùng bộ, không phải một kế hoạch danh bạ độc lập.

## Bộ thiết kế

| Tài liệu | Nội dung |
| --- | --- |
| [Amendment dự thảo](SRS_AMENDMENT_DIRECTORY_PREVIEW_v0.1.md) | Phần giữ nguyên, thay đổi DEC-01/02 và NET-DIR, quyền đọc sớm, công bố và các điểm nối contract |
| [Đặc tả UX](PARTNER_DIRECTORY_UX_SPEC.md) | Các hành trình, màn hình, field, CTA, mobile, lỗi và trạng thái dữ liệu |
| [Trách nhiệm dữ liệu](PARTNER_PROFILE_DATA_GOVERNANCE.md) | Chủ thể dữ liệu, allowlist, phép đếm, nguồn, quyền công bố, thu hồi và trạng thái thiếu dữ liệu |
| [Truy vết và nghiệm thu](TRACEABILITY_AND_ACCEPTANCE.md) | Mapping tới NET hiện hành và ca thuận/nghịch/race; tất cả runtime NOT_RUN |
| [Quyết định và chia lượt](DECISIONS_AND_DELIVERY.md) | Định hướng đã được yêu cầu, chi tiết đang đề xuất và thứ tự triển khai |
| [Đặc tả bàn giao bốn lượt](FOUR_BATCH_DELIVERY_SPEC.md) | Work package đầu vào/đầu ra, gate và E2E cuối bốn lượt |
| [Truy vết bốn lượt](FOUR_BATCH_TRACEABILITY.json) |65 NET,36 ORG,11 DPR; lead batch và các lượt tích hợp, không là runtime signoff |

Mẫu tương tác nằm trong [thư mục bàn giao](../../../../../../../outputs/partner-directory-design-20261129/README.md). Mẫu dùng dữ liệu hư cấu, chỉ thể hiện UX; không đăng nhập, gửi kết nối hoặc truy cập backend thật.

## Căn cứ và phạm vi hiệu lực

- SRS mạng lưới v1.0 và quyết định G0 đã có hiệu lực thiết kế; contract network v1 hoàn thành G1 ở trạng thái SPECIFIED_FOR_IMPLEMENTATION. G1 mới trong bộ này chỉ dành cho delta, không mở lại 11 quyết định cũ.
- SRS tổng thể v1.2.4 và Contract Pack v1.1 đã được người dùng duyệt theo bản ghi 13/11/2026 ở `docs/contracts/README.md`; tên Candidate trong snapshot không tự phủ định bản ghi đó.
- Bản tổng hợp trong Downloads là đầu vào tham khảo. Những prompt và danh sách đầu ra nằm trong tệp không tự cấp quyền thay SRS, sửa runtime hoặc deploy.
- Lượt 1–2 đã có biên nhận riêng. Lượt 3–4 vẫn NOT_STARTED. Bộ thiết kế này không thay kết quả kiểm thử hoặc tự chốt QA acceptance.
- Hash nguồn, danh mục đầu ra và kiểm tra thiết kế được lưu riêng trong `DESIGN_RECEIPT.json` ở thư mục bàn giao; không chạy generator để ghi lại contract cũ.
