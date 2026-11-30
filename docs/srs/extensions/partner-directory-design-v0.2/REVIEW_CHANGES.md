# Các thay đổi để review sau SRS v1.1

Review02 ngày29/11/2026. Bản này trả lời sáu điểm của người dùng, không phê duyệt delta hay sửa quyết định v1.0.

| Yêu cầu review | Vấn đề ở review01 | Cách sửa trong review02 | Nơi đọc |
| --- | --- | --- | --- |
| 1 Audience | ACTIVE+proof rộng hơn đối tượng trường/DN nhưng consent chưa đủ rõ | Giữ điều kiện khám phá không application; mục đích trường/DN tự chọn không là affiliation. Copy nói mọi cá nhân ACTIVE+proof, gồm sinh viên/người tìm hiểu | DPR-01/04, bảng so sánh phương án |
| 2 Nội dung hữu ích | Bản đầu bỏ description/website/số dự kiến/activity khiến dễ thành teaser | Giới thiệu đầy đủ và nhu cầu/điều kiện/hướng dẫn; website/số dự kiến/hoạt động là nhóm chọn riêng, cùng source/privacy. Full thêm quan hệ/kênh/hành động riêng | DPR-06, governance allowlist, UX mục3 |
| 3 Mất đại diện | Không primary thì tự ẩn publication, buộc đại diện mới republish | Rút quy tắc đó. Ba predicate quản lý/nhận/hiển thị độc lập; mất mandate không tự rút bản hợp lệ, thiếu receiver chỉ tạm ngừng nhận | DPR-03/09, ma trận sự kiện, DP-AC-26/28/52..55 |
| 4 Nội dung ra mắt | Defaultfalse nhưng chưa có luồng mời rõ | DPR-12/B3-10: mời đúng current manager, preview/chọn/tự đồng ý; từ chối/noresponse không effect; launch-empty và DEMO tách kết quả | DPR-12, UX mục10, DP-AC-56..63 |
| 5 Mockup | Mẫu chính có DN, còn ít trường hợp trường mới/lâu năm và empty/invitation | Bổ sung trường/DN mới/lâu năm, quản lý/release groups, invitation, mất receiver và empty-launch; desktop/mobile cùng style | UX mục11 và thư mục mockup review02 |
| 6 Backlog | Có thể bị hiểu AI/bookmark là “sau luồng chính” nhưng vẫn trong bốn lượt | OUT_OF_CURRENT_DELTA, không API/nút thật hoặc gate bắt buộc; ca AI chỉ tương lai có contract riêng | DPR-11, UX mục12, DP-AC-64 |

## Giữ nguyên

65 NET/36 ORG kế thừa không bị xóa khỏi phân bổ bốn lượt. Những dòng NET cần delta được diễn đạt lại chỉ ở bản review mới; v1.0/contract niêm phong và biên nhận lượt1/2 nguyên trạng. Không thay T5 consent/share/Placement, không điểm uy tín hoặc tự approve. Hoạt động còn thiếu nguồn chỉ có state, không số giả.

## Cần chốt ở delta trước implementation

Audience disclosure và field groups; source/retention của release và invitation; ba predicate/owner ports, đặc biệt current receiver check; oneOf/projection/schema/error/audit; policy notification/reminder theo nền; source/privacy từng metric từng audience. Đây là một delta thống nhất để review, không yêu cầu mở lại11 quyết định v1.0.

Các ca mới NOT_RUN; mockup chỉ để review. Không ứng dụng/DB/provider/email thật/deploy thay đổi trong công việc này.
