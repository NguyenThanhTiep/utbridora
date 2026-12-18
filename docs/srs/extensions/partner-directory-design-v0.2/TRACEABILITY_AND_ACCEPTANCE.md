# Truy vết và tiêu chí nghiệm thu danh bạ

Review02:63 ca delta hiện tại và một ca AI tương lai (DP-AC-45), tổng64 ca đều **NOT_RUN**. Mockup và ảnh chỉ là thiết kế để review; không đánh dấu QA/API/DB/privacy/metric hoặc usability đã chạy. Ca AI không thuộc nghiệm thu bắt buộc delta hiện tại. Biên nhận cũ giữ nguyên.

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
| Audience hướng B2B nhưng identity chưa xác minh affiliation | DEC-01/NET-DIR-01 | DPR-01/04; copy consent rộng, mục đích tự chọn | Không giả rằng chỉ trường/DN xem được |
| Quản lý/nhận/hiển thị độc lập | NET-GOV-06/NET-PRF-06/NET-CON-01 | DPR-03/09/10 | Rút quy tắc tự ẩn vì thiếu primary của review01; delta receiver guard riêng |
| Có nội dung khi ra mắt bằng lựa chọn thật | DEC-02/NET-PRF-01 | DPR-12 và B3-10 | Invitation chưa là release; no auto-opt-in, no data mẫu trong kết quả |
| Bookmark/AI ngoài triển khai hiện tại | Không thêm requirement nền đã chốt | DPR-11; backlog OUT_OF_CURRENT_DELTA | Không API/nút thật/dependency trong lượt3/4 |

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
| DP-AC-09 | Target có publication/release và nhóm field hợp lệ | Discovery trả DTO | Giới thiệu đầy đủ/nhu cầu đủ đánh giá; website/số dự kiến/activity chỉ nhóm được chọn và có source/privacy; không EMAIL/PHONE/private IDs nguồn |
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
| DP-AC-26 | Primary owner mất mandate, không current manager/receiver nhưng publication/release hợp lệ | Gọi profile, quản lý và gửi mới | Profile vẫn đọc theo audience; người cũ không quản lý; tạm ngừng nhận mới, không tự ẩn/tự cấp người thay |
| DP-AC-27 | Một thành viên thường rời, primary vẫn hợp lệ | Xem publication | Không tự ẩn cả organization |
| DP-AC-28 | Đại diện mới tiếp nhận bản chưa từng unpublish/withdraw | Đăng nhập quản lý | Quyền theo grants mới, không buộc republish chỉ để bản hợp lệ tiếp tục hiện; release đã rút vẫn không tự phục hồi |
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
| DP-AC-45 | Chỉ khi contract AI tương lai được chốt, ngoài delta hiện tại | Suggestion chưa chấp nhận hoặc provider lỗi | Không auto-save/publish/thành tích; NOT_RUN, không là gate bắt buộc lượt3/4 |
| DP-AC-46 | Publication/release thu hồi giữa list và media | Fetch detail/Range | Recheck từng request, deny; không hứa xóa nội dung đã tải trên thiết bị |
| DP-AC-47 | Cá nhân chưa application/affiliation, chọn/bỏ qua mục đích Nhà trường/Doanh nghiệp | Khám phá | Mục đích chỉ cá nhân hóa filter; không cấp role hoặc thay eligibility |
| DP-AC-48 | Tài khoản sinh viên/nhân sự ACTIVE+proof, publisher cân nhắc chia sẻ | Eligibility và consent | Phạm vi đọc đúng như mọi cá nhân đáp ứng; copy không hứa chỉ trường/DN xem |
| DP-AC-49 | Tổ chức cũ chỉ published nội bộ | Mở lời mời/confirm audience | Checkbox không chọn sẵn; nói rõ người chưa affiliation và nhóm field; không tự mở rộng release |
| DP-AC-50 | Có mô tả/điều kiện/lịch/mentor đã công bố sớm; website/số dự kiến chưa chọn | Xem detail sớm | Đọc đủ thông tin chọn đối tác; không khóa teaser; không lộ hai nhóm chưa đồng ý |
| DP-AC-51 | Owner rút riêng nhóm website hoặc số dự kiến hoặc hoạt động | Read lần sau | Chỉ nhóm tương ứng bị ẩn; profile cơ bản còn, không giữ field cũ qua cache |
| DP-AC-52 | Người từng publish mất mandate, người quản lý khác còn đủ quyền | GET/profile và mutation | Bản hợp lệ vẫn hiện; người cũ bị chặn, người mới theo grants, không cần republish để hiện |
| DP-AC-53 | Không current receiver, stored acceptingConnections=true | Xem card/detail và POST mới | “Tạm ngừng nhận đề nghị mới”; snapshot còn; chặn trực tiếp server, không chỉ disabledbutton |
| DP-AC-54 | ACCOUNT/MANDATE restriction một actor, không org/content restriction | Read publication/notify request | Chặn đúng actor, tính lại receiver; không tự ẩn tổ chức hoặc gửi người cũ |
| DP-AC-55 | Quyết định gỡ nội dung/ORG suspension đúng scope | GET/list/media | Ẩn theo quyết định hiện hành; không lấy visibility độc lập để bypass restriction |
| DP-AC-56 | Admin có purpose chọn tổ chức để mời | Tạo/gửi/read lời mời | Không publication/release/membership được tạo; chỉ notice đúng scope, chưa đồng ý |
| DP-AC-57 | Tổ chức không current manager hoặc link mở bởi người đã mất quyền | Gửi/mở invitation | Recovery theo nền hoặc deny; không dùng legacy contact làm authority |
| DP-AC-58 | Publisher từ chối, để sau, không phản hồi hoặc invitation hết hạn | Worker/reader chạy | Không opt-in, không auto công bố; bản nội bộ không đổi |
| DP-AC-59 | Retry/campaign trùng/nhiều instance hoặc người nhận vừa mất authority | Dispatch/reminder | Dedup campaign+org+audience, quota/retry nền; không gửi trùng hoặc giữ người cũ |
| DP-AC-60 | Publication/fieldset/policy thay đổi sau preview lời mời | Confirm opt-in từ tab cũ | CAS/projection/policy mismatch yêu cầu xem lại; không áp đồng ý cũ lên nội dung mới |
| DP-AC-61 | Không hồ sơ nào release sớm | Mở danh bạ khi ra mắt | Empty thật với hướng dẫn; không lộ tổng tổ chức ẩn, không tự publish hoặc sample cards |
| DP-AC-62 | Có trang hướng dẫn/mẫu DEMO riêng | Search/count/sort danh bạ thật | DEMO không vào kết quả/metric thật; nhãn tách biệt và không được dùng làm launch coverage |
| DP-AC-63 | Tổ chức đã tự opt-in, invitation cũ sau đó hết hạn/từ chối campaign | Xử lý trạng thái mời | Không vô hiệu release độc lập; invite state không thay publication authority |
| DP-AC-64 | Chưa chốt contract bookmark/AI | Triển khai/review lượt3/4 | Không API/storage/provider/nút thật cho hai backlog; luồng khám phá/công bố không phụ thuộc chúng |

## 3 Điều kiện cho phép triển khai delta

Chốt wording DEC-01/02 và NET-DIR; đăng ký policy/projection version; xác định owner ports/schema/permission/errors/audit; migration additive không auto-opt-in; kiểm concurrency và current auth bằng DB/runtime thật. Prototype chỉ hỗ trợ review bố cục/copy/state, không thay bước này. Metric chỉ được thêm sau khi từng source definition và release privacy đủ; không biến việc chưa có metric thành lý do chặn hồ sơ mới xuất bản.
