# UI contract và mockup

Mockup mới nằm tại [bộ review](../../../../../../../outputs/partner-directory-contract-rc2-review-20261129/README.md). Tổ chức/tên/ảnh thay thế/ngày đều hư cấu, có nhãn trên trang; không vào ứng dụng hoặc kết quả thật. Tất cả nút chỉ thay bộ nhớ hoặc mở dialog cục bộ. Không gọi backend/API/SMTP/provider.

## 1 Màn và trạng thái

| Màn | Nội dung | State/hành động |
| --- | --- | --- |
| Người mới khám phá | Nhu cầu/lĩnh vực/địa phương/lịch/điều kiện đầy đủ; tự chọn intent bỏ qua được; card/detail cùng chất lượng | ACTIVE+proof, không application; CTA bắt đầu/theo dõi xác minh có chủ đích; không gửi kết nối |
| Tổ chức mới | Cùng hero/ảnh/logo placeholder/giới thiệu/nhu cầu/điều kiện/source panel với tổ chức lâu năm | Không lịch sử/ảnh không làm giảm chất lượng hoặc sort; activity không được công bố hoặc thiếu nguồn không nói0 |
| Tổ chức lâu năm | Cùng layout; vùng activity nguồn có định nghĩa/asOf/release | RC2 chỉ activation date/timeline mô phỏng; count/completed/active deferred không hiện số, không4/8 mẫu trông như thành tích |
| Quản lý công bố | Pháp danh read-only, draft, ảnh tùy chọn, nhãn tự khai, lựa chọn full/early và groups theo từng audience | Lưu nháp, preview hai audience, xác nhận; bỏ early mặc định; tắt early hoặc unpublish-all riêng; mất quyền xóa nháp/owner cache, hiện thông báo và đường xem phần còn được phép |
| Lời mời tổ chức cũ | Audience đúng nghĩa, quyền hiện tại, tự lựa chọn | Xem/later/decline không opt-in; phải preview+confirm profile; không current manager đi recovery |
| Không receiver | Hồ sơ hợp lệ vẫn đọc được; banner trung lập | “Tạm ngừng nhận đề nghị mới”; không nói ai mất mandate hoặc số người |
| Thiếu dữ liệu/nguồn lỗi/stale | Giữ phần giới thiệu hữu ích | Activity state phù hợp, không số giả; request input lỗi giữ lại |
| Ra mắt trống | Chưa có hồ sơ chia sẻ cho audience | Hướng dẫn riêng; không hidden total hoặc sample card trong kết quả thật |
| Filter rỗng/loading/error | Copy phân biệt với launch-empty | Clear filter/retry; lỗi không báo0 hồ sơ |

## 2 Preview và xác nhận

Editor lựa chọn độc lập CORE/WEBSITE/EXPECTED_PLACES/ACTIVITY cho full và early; early mặc định tắt. Preview đầy đủ mô tả/điều kiện và đúng field đã chọn; full contacts không xuất hiện trong early hoặc HTML ẩn của early. Không đổi projection khi người dùng chưa chọn mode. B3 activity selection có warning nguồn chưa triển khai; không giả số thành ready. Publication bản mới không tự carry-forward early. Có warning đang thay bản công bố và sẽ tắt early nếu chưa lựa chọn lại.

Ảnh PNG/JPEG≤2MiB, một logo/một cover; chờ sanitize/CLEAN trước publish thật. Mockup file picker chỉ minh họa lựa chọn, không upload hoặc tự khẳng định scan pass. Không yêu cầu ảnh để publish; placeholder đẹp, alt text có nghĩa. Legal identity chỉ đọc, đổi theo luồng nền.

Confirm hiển thị hai audience, groups và copy rộng gồm sinh viên/người tìm hiểu. Từ chối/later không gỡ release độc lập. Tắt early/unpublish có dialog phạm vi rõ, không nói đã xóa business history. Kết quả trong mockup luôn ghi “trong bộ nhớ mô phỏng”; không toast gửi lời mời thành công hoặc “API đã được bảo vệ”.

## 3 Responsive và accessibility

Review thiết kế ở desktop1366, mobile390 và320px. Single-column cho mobile, không tràn ngang hoặc CTA bị che; label gắn input, trạng thái aria-live; dialog đóng bằng Escape, focus quay về trigger; keyboard controls và reduced-motion. Không chỉ dùng màu diễn đạt state. Dirty guard/no-store/current authorization sẽ kiểm runtime khi implement, không được kết luận pass từ ảnh. Không có bookmark/AI/relevance nút thao tác thật.

## 4 Ranh giới mockup và acceptance

Render log ghi viewport/scenario/overflow/pageErrors/network observation. Đây là review bố cục của HTML thiết kế, không usability research, authorization/privacy/QA hoặc chạy ứng dụng. Ngay cả thao tác mô phỏng khớp API schema cũng không chứng minh backend đã có. Bộ acceptance toàn bộ NOT_RUN; lượt3/4 chưa bắt đầu.
