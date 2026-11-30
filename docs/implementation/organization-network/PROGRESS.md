# Tiến độ triển khai theo bốn lượt

Nhánh `feature/organization-onboarding-partners`, kế thừa commit MST `86c029285d1364bdf444f1edff2c0547ad6c8300`. Phạm vi theo [SRS mạng lưới v1.0](../../srs/extensions/ORGANIZATION_NETWORK_SRS_v1.0.md) và [contract G1](../../contracts/extensions/organization-network-v1/README.md). Làm xong mỗi lượt thì báo kết quả và dừng trước lượt sau.

| Lượt | Phạm vi | Trạng thái |
| --- | --- | --- |
| 1 — Đăng ký và gửi hồ sơ | Build/test, tài khoản và email proof, hồ sơ trường/doanh nghiệp, minh chứng, MST, snapshot, lịch sử và theo dõi | Đã triển khai và qua kiểm tra tự động trong phạm vi lượt 1. Xem [chi tiết triển khai](BATCH_01_IMPLEMENTATION.md). |
| 2 — Duyệt và vận hành tổ chức | Admin xét duyệt, mandate/membership, kỳ/catalog/cán bộ, thay đại diện, suspend/restore, duyệt hai người và emergency | Đã triển khai và qua kiểm tra tự động trong phạm vi lượt 2; dừng trước lượt 3. Xem [kết quả](BATCH_02_RESULT.json). |
| 3 — Tệp nhiệm vụ và danh bạ | Reviewer T5 đọc evidence đúng scope, URL hoặc bộ tệp, revisions; profile/media/preview/publish/directory | Chưa bắt đầu |
| 4 — Kết nối và kiểm tổng thể | Đề nghị/phản hồi/bổ sung/hạn/quota/nhắc việc, CTA sang T5, kiểm tích hợp/upgrade/regression và bàn giao | Chưa bắt đầu |

## Lượt 1

Luồng chính: đăng ký email → mở thư xác thực → tạo tài khoản ACTIVE chưa có vai trò → đăng nhập `/onboarding` → lưu hồ sơ → tải hai loại minh chứng → chờ CLEAN → đối chiếu MST → gửi xét duyệt → theo dõi trạng thái, bản nộp và thư thông báo.

- API không tạo tổ chức hoặc membership khi người dùng tự đăng ký/gửi hồ sơ. Duyệt và cấp quyền thuộc lượt 2.
- LIVE thiếu cấu hình trả không khả dụng. MOCK được gắn nhãn và không đáp ứng bằng chứng pháp lý của chính sách vận hành.
- Ở thời điểm chốt lượt 1, UI tập trung tổ chức mới; các luồng thay đổi/khôi phục được triển khai tiếp trong lượt 2.
- Kết quả tự động, số ca qua/bỏ qua và các giới hạn nằm trong [BATCH_01_RESULT](BATCH_01_RESULT.json). Phê duyệt thiết kế không thay QA acceptance.

## Lượt 2

Luồng chính: Admin độc lập kiểm hồ sơ và minh chứng → lưu checklist → quyết định → cấp membership/mandate nguyên tử → người nhận đăng nhập lại → chọn tổ chức → tạo kỳ, danh mục và mời/phân công cán bộ. Thay đại diện, định danh, đình chỉ, khôi phục và gỡ tạm khóa đi qua hai Admin với snapshot được kiểm lại.

- Backend unit: 1.524 qua, một ca symlink bỏ qua trên Windows; không lỗi.
- Integration được chọn: 50 qua, không bỏ qua. Browser có 6 ca qua với backend thật, được gọi bên trong integration; frontend có 28 ca qua và build/typecheck qua.
- Nâng cấp đã kiểm trên default lineage; kiểm tải, các lineage hỗn hợp, LIVE provider và QA độc lập còn ngoài phạm vi lượt này.
- [Hướng dẫn triển khai](BATCH_02_IMPLEMENTATION.md), [biên nhận và hash nguồn](BATCH_02_RESULT.json), [báo cáo và ảnh giao diện](../../../../../../outputs/organization-onboarding-batch-02-20261129/README.md).

Chưa bắt đầu lượt 3 hoặc 4.

## Đặc tả tích hợp để triển khai tiếp

Bản review mới nhất là [v1.1 REVIEW02](../../srs/extensions/ORGANIZATION_NETWORK_SRS_v1.1_REVIEW_02.md): mất mandate không tự ẩn publication hợp lệ; discovery đủ nội dung, audience copy rõ; mời publisher tự opt-in ở B3-10; bookmark/AI ngoài delta. [Đối chiếu sáu ý kiến](../../srs/extensions/partner-directory-design-v0.2/REVIEW_CHANGES.md). Đây là thay đổi thiết kế để review, chưa implementation hoặc QA mới. Đoạn dưới giữ liên kết review01 để truy vết.

[SRS v1.1 DRAFT](../../srs/extensions/ORGANIZATION_NETWORK_SRS_v1.1_DRAFT.md) hợp nhất yêu cầu mới theo đúng bốn lượt. Lượt1/2 giữ biên nhận; đầu lượt3 bổ sung contract delta/eligibility/CTA dựa email proof, rồi thực hiện tệp nhiệm vụ và profile/media/danh bạ đầy đủ + khám phá sớm. Lượt4 hoàn tất kết nối/T5/ReviewCase, nguồn hoạt động và kiểm tổng thể. Chưa đủ nguồn thì không bật số liệu, vẫn có đầy đủ trạng thái UX. [Work packages và gate](../../srs/extensions/partner-directory-design-v0.1/FOUR_BATCH_DELIVERY_SPEC.md) là kế hoạch thiết kế, không thay status code hoặc QA.

## Bằng chứng và lịch sử

[BATCH_01_INVENTORY](BATCH_01_INVENTORY.json) giữ nguyên tên theo cách chia cũ; đó là chuẩn bị, không phải hoàn thành lượt triển khai 1. Các biên nhận thiết kế/G1 giữ nguyên phạm vi tại thời điểm tạo; source hash trong thiết kế không đại diện cho source sau triển khai.

Registry bốn lượt: [IMPLEMENTATION_BATCHES](IMPLEMENTATION_BATCHES.json). Hướng dẫn luồng, cấu hình và lệnh kiểm tra: [BATCH_01_IMPLEMENTATION](BATCH_01_IMPLEMENTATION.md).

Chưa push, merge hoặc deploy lên môi trường dùng chung. Source gốc, `.env.local`, các gói frozen và môi trường VPS/AI giữ nguyên.
