# Truy vết và tiêu chí nghiệm thu danh bạ

Trạng thái tất cả ca hệ thống mới: **NOT_RUN**. Ca kiểm mẫu tương tác tĩnh được ghi riêng trong DESIGN_RECEIPT, không đổi trạng thái API/DB/security/metric dưới đây. Không thay biên nhận niêm phong hoặc QA acceptance đã có.

## 1 Truy vết

| Yêu cầu sản phẩm 29/11 | Nền | Delta / tài liệu | Phạm vi |
| --- | --- | --- | --- |
| ACTIVE + email proof khám phá không application | DEC-01, NET-DIR-01/05 đang chặn applicant | DPR-01/02/06/07/08 | Amendment quyền SELF và reader projection |
| Chỉ tổ chức đồng ý riêng mới hiện sớm | DEC-02, NET-PRF-01/05/06 | DPR-03/04/05/09/10 | Release theo audience/publication, migration defaultfalse |
| Không kết nối trước đủ quyền | NET-CON-01..06, current grants | DPR-08 | Giữ nền; endpoint deny, không chỉ nút disabled |
| Hồ sơ thống nhất mới/lâu năm | NET-PRF-02/03/08, NET-DIR-04, DEC-10 | UX mục2–5; governance mục4–7 | Cụ thể hóa UX, metric implementation có gate riêng |
| Chủ thể dữ liệu rõ ràng | NET-PRF-03/07, NET-GOV-03/07 | Governance mục1/2/5/6 | Owner ports, không profile editor sửa legal/metric |
| Thiết kế trước chia triển khai | NET-UX, NET-NFR, kế hoạch lượt3/4 | Decisions và UX toàn bộ | Không bắt đầu runtime lượt3 trong lượt thiết kế |
| Tệp nhiệm vụ/T5 evidence không bị bỏ quên | NET-SUB-01..05 và phần6 contract network | Không đổi bởi amendment | Vẫn thuộc lượt3 theo kế hoạch gốc |

## 2 Ca chấp nhận hệ thống dự kiến

| ID | Given | When | Then |
| --- | --- | --- | --- |
| DP-AC-01 | ACTIVE, email proof đúng email, không role/membership/application | Mở discovery | Đọc đúng projection opt-in; không yêu cầu tạo application |
| DP-AC-02 | ACTIVE chưa proof | Mở list/detail/media | Bị chặn; có CTA xác thực email; không trả target DTO |
| DP-AC-03 | Chỉ challenge/token email chưa dùng hoặc claimpending | Gọi discovery | Không coi là proof |
| DP-AC-04 | User đổi email sau proof | Dùng session/URL cũ | Proof cũ không đủ; tái xác thực đúng email |
| DP-AC-05 | Account bị khóa/emergency ACCOUNT/session stale | Gọi list/detail/Range | Deny theo nền, cache bị bỏ |
| DP-AC-06 | Application REJECTED/WITHDRAWN, account và proof vẫn hợp lệ | Chủ động dùng discovery | Chính sách SELF kiểm độc lập; không tạo business grant |
| DP-AC-07 | Internal PUBLISHED nhưng chưa release sớm | Search tên chính xác, detail hoặc assetID biết trước | Không lộ nội dung/count/media cho audience sớm |
| DP-AC-08 | Profile cũ được migration | Nâng cấp | DISCOVERY=false; giữ snapshot/opt-in nội bộ cũ |
| DP-AC-09 | Target có publication + release hợp lệ | Discovery trả DTO | Chỉ field allowlist, không contacts/description/expectedPlaces/metrics/private IDs nguồn |
| DP-AC-10 | Client sửa audience/header/orgId | Gọi full API bằng proof-only | Không lấy full projection hoặc business permission |
| DP-AC-11 | Full reader xuống chế độ giới hạn | Đổi chế độ/workspace | Không full data trong DOM/cache/objectURL; không fallback âm thầm |
| DP-AC-12 | Nhiều membership/application | Mở full mode hoặc CTA hoàn tất | Chọn workspace/hồ sơ rõ, không lấy phần tử đầu |
| DP-AC-13 | Chưa application | Bấm Hoàn tất xác minh | Mở chọn loại/bắt đầu có chủ đích, chưa tạo application từ hành động xem |
| DP-AC-14 | Có SUBMITTED | Bấm CTA từ discovery | Đến đúng trạng thái theo dõi, không submit lại |
| DP-AC-15 | Proof-only biết receiverId và API connection | POST lệnh trực tiếp | Deny, không request/quota/outbox/audit business giả |
| DP-AC-16 | Full directory chưa profile của mình | Xem đối tác rồi gửi | Xem được; cần publish trước gửi theo NET-CON |
| DP-AC-17 | Target tắt tiếp nhận | Mở profile/gửi mới | Xem theo publication scope; chặn gửi mới; request cũ không tự xóa |
| DP-AC-18 | Target không publish/ngoài scope | Search/filter facets/count/paging | Lọc trước count; không suy tổng ẩn qua facets |
| DP-AC-19 | Nhiều profile trùng tên/Unicode | Phân trang | Sort tên chuẩn hóa+ID ổn định trong dữ liệu hiện hành, không mất quyền do filter |
| DP-AC-20 | Cùng account nhiều instance/session | Vượt sharedquota |429 có Retry-After, không rate limit chỉ RAM một instance |
| DP-AC-21 | Owner sửa nháp | Preview hai audience | Đúng field từng projection; current publication không thay; không publishedAt giả |
| DP-AC-22 | Publication mới + xác nhận release | Publish đồng thời hoặc retry | Một snapshot/release hiệu lực, CAS/idempotency, không ghi nửa chừng |
| DP-AC-23 | Owner công bố bản mới không xác nhận audience sớm | Xác nhận dialog | Bản mới nội bộ; earlyvisibility dừng đúng lời giải thích |
| DP-AC-24 | Release sớm bị tắt | Fetch list/detail/media/Range sau commit | Không phục vụ sớm; full audience hợp lệ vẫn đọc được |
| DP-AC-25 | Gỡ toàn bộ publication | Dùng URL/cache cũ gọi tiếp | Không phục vụ ngoài owner/reviewer purpose, history vẫn giữ |
| DP-AC-26 | Primary owner mandate bị thu hồi, không primary khác | Gọi current profile | Ẩn ngoài scope; không xóa history hoặc gọi org giải thể |
| DP-AC-27 | Một thành viên thường rời, primary vẫn hợp lệ | Xem publication | Không tự ẩn cả organization |
| DP-AC-28 | Đại diện mới nhận sau publication từng bị ẩn | Restore/đăng nhập | Không tự hồi sinh release cũ; cần rà/xác nhận theo policy |
| DP-AC-29 | Target SUSPENDED/emergency org | List/detail/media và CTA từ tab cũ | Kiểm hiện hành, chặn phục vụ/mutation theo scope; không tiết lộ privatecause |
| DP-AC-30 | Ảnh SVG/HTML, quá2MiB, sai root hoặc PENDING/REJECTED | Upload/publish/read | Không thay current ảnh; chưa CLEAN không ra directory |
| DP-AC-31 | JPEG có EXIF/GPS | Pipeline media | Bytes sanitize được scan; final hash/size khớp bytes phục vụ |
| DP-AC-32 | Tổ chức không logo/cover, chưa lịch sử | Card/detail | Placeholder cùng chất lượng; không sao/score hoặc tự hạ sort |
| DP-AC-33 | Source đủ coverage, thực sự rỗng | Chiếu activity | NO_RECORDED_ACTIVITY đúng phạm vi, không khẳng định lịch sử ngoài nền tảng |
| DP-AC-34 | Legacy thiếu nguồn hoặc chưa adapter | Chiếu activity | SOURCE_INCOMPLETE, value=null; không0 hoặc dữ liệu mẫu |
| DP-AC-35 | Hoạt động private/không đồng ý công bố | Chiếu ra ngoài | Không số lượng bị ẩn/partnername/hasHistory làm sidechannel |
| DP-AC-36 | Source timeout hoặc stale | Refresh activity | asOf không giả làm mới; trạng thái lỗi/cũ theo policy; profile còn dùng được |
| DP-AC-37 | Ba Cooperation cùng một partner | Tính distinct theo definition đủ quyền | Dedup counterpart, không đếm ba partner; mọi count còn phải privacy gate |
| DP-AC-38 | Request ACCEPTED, verification APPROVED, Cooperation APPROVED | Đếm completedActivities | Không coi các state này là completion source |
| DP-AC-39 | Source event trùng/trễ/correction/cancel | Replay/rebuild | Xác định theo source watermark và definition; không tăng mù |
| DP-AC-40 | Consent/timeline release bị rút | Read/cache lần sau | Không phát hành số/tên/snapshot metric cũ; business history vẫn đúng quyền |
| DP-AC-41 | Source chỉ có chấp thuận của Trường A | Trường B xem | Không nhãn B đã chấp thuận hoặc bảo lãnh toàn mạng |
| DP-AC-42 | MOCK/DEMO | Render badge/metric | Nhãn mô phỏng gần dữ liệu; không gán xác minh pháp lý thật |
| DP-AC-43 | Có input chưa lưu, validation/409/503 | Chuyển route/back/workspace hoặc lưu lỗi | Dirty guard; input giữ phù hợp, không PII localStorage, không merge quyền tự động |
| DP-AC-44 | Width320/390/1366 và keyboard/reducedmotion | Search/detail/editor/dialog | Không tràn/cheCTA; labels/focus/aria-live và đóng/mở dialog dùng được |
| DP-AC-45 | AI suggestion chưa được chấp nhận hoặc provider lỗi | Preview/publish thủ công | Không auto-save/publish/thành tích; luồng thủ công vẫn dùng được |
| DP-AC-46 | Publication/release thu hồi giữa list và media | Fetch detail/Range | Recheck từng request, deny; không hứa xóa nội dung đã tải trên thiết bị |

## 3 Điều kiện cho phép triển khai delta

Chốt wording DEC-01/02 và NET-DIR; đăng ký policy/projection version; xác định owner ports/schema/permission/errors/audit; migration additive không auto-opt-in; kiểm concurrency và current auth bằng DB/runtime thật. Prototype chỉ hỗ trợ review bố cục/copy/state, không thay bước này. Metric chỉ được thêm sau khi từng source definition và release privacy đủ; không biến việc chưa có metric thành lý do chặn hồ sơ mới xuất bản.
