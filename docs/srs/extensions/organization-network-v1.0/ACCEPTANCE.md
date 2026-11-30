# Ca nghiệm thu đăng ký tổ chức và kết nối đối tác

Phiên bản 1.0 ngày 29/11/2026. Tất cả ca dưới đây là thiết kế, trạng thái **NOT_RUN**. Một ca thuận và một ca nghịch được gắn với mỗi yêu cầu trong [SRS](../ORGANIZATION_NETWORK_SRS_v1.0.md). Các kiểm tra file/link/schema của bộ tài liệu không chạy các ca này.

Mỗi kết quả thực tế cần commit/runId, cấu hình môi trường, actors/scopes, dữ liệu và version trước/sau, request/response đã lọc bí mật cùng ảnh browser khi thích hợp. Test service/mock chỉ chứng minh phạm vi của nó; ca end-to-end phải dùng backend, DB, scanner và mail sink thật. Provider LIVE được kiểm riêng trong môi trường được phép.

## 1 Đăng ký và vòng đời

| Yêu cầu | Ca thuận | Ca nghịch |
| --- | --- | --- |
| NET-ONB-01 | **AT-NET-ONB-01-P** — Cho identity chưa có role; khi hoàn tất email, hồ sơ, review và thiết lập; thì trường/doanh nghiệp vận hành qua UI, không seed VERIFIED/term/root. | **AT-NET-ONB-01-N** — Cho người mới chưa được approve; khi gọi nghiệp vụ doanh nghiệp hoặc trường; thì bị từ chối, không tự tạo role hoặc mandate. |
| NET-ONB-02 | **AT-NET-ONB-02-P** — Cho account ACTIVE đã có; khi đăng ký tổ chức và email proof; thì giữ nguyên credential, dùng đúng identity và chọn workspace từ server. | **AT-NET-ONB-02-N** — Cho email đang có lời mời roster/Mentor; khi đăng ký tổ chức; thì không takeover claim, reset password hoặc tạo identity trùng. |
| NET-ONB-03 | **AT-NET-ONB-03-P** — Cho hồ sơ được yêu cầu bổ sung; khi gửi bản sửa; thì có snapshot mới, còn bản cũ và policy tương ứng. | **AT-NET-ONB-03-N** — Cho mã tổ chức đã có; khi người ngoài nộp hồ sơ trùng; thì không tạo tổ chức thứ hai hoặc lộ danh sách thành viên. |
| NET-ONB-04 | **AT-NET-ONB-04-P** — Cho bằng chứng và nominee consent hợp lệ; khi approve; thì org, membership và mandate đúng phạm vi được cấp nguyên tử. | **AT-NET-ONB-04-N** — Cho nominee rút consent hoặc lỗi cấp mandate; khi approve; thì không để lại organization VERIFIED một phần hoặc tự cấp HR/Mentor. |
| NET-ONB-05 | **AT-NET-ONB-05-P** — Cho school mandate chưa có kỳ; khi tạo kỳ, danh mục và phân công cán bộ khác; thì vào được luồng roster đúng kỳ. | **AT-NET-ONB-05-N** — Cho người phụ trách chỉ có quyền thiết lập; khi tự cấp business delegation hoặc đọc PII; thì bị chặn. |
| NET-ONB-06 | **AT-NET-ONB-06-P** — Cho approval thay quyền; khi đăng nhập lại; thì grants/readiness mới được tải và cache workspace cũ bị xóa. | **AT-NET-ONB-06-N** — Cho restore tổ chức nhưng consent đã hết hạn và Case đã terminal; khi truy cập; thì không gia hạn consent hoặc mở lại Case. |

## 2 Đối chiếu và minh chứng

| Yêu cầu | Ca thuận | Ca nghịch |
| --- | --- | --- |
| NET-VER-01 | **AT-NET-VER-01-P** — Cho applicant sở hữu application; khi tra cứu cho hồ sơ mình; thì dùng adapter chung và không cần được cấp role ENTERPRISE sớm. | **AT-NET-VER-01-N** — Cho applicant đổi context sang hồ sơ T5/người khác; khi tra cứu/đọc kết quả; thì không lấy được dữ liệu ngoài quyền. |
| NET-VER-02 | **AT-NET-VER-02-P** — Cho LIVE có nguồn hợp lệ; khi đối chiếu; thì kết quả có provider, sourceMode, checkedAt và đúng snapshot. | **AT-NET-VER-02-N** — Cho LIVE thiếu khóa hoặc lỗi nguồn, đồng thời có dữ liệu mock khớp; khi tra cứu; thì trả chưa xác minh được, không trả mock như LIVE. |
| NET-VER-03 | **AT-NET-VER-03-P** — Cho mã 12 số/dạng chưa hỗ trợ; khi lưu hồ sơ hợp lệ; thì có đường review thủ công và mô tả giới hạn cấu trúc. | **AT-NET-VER-03-N** — Cho checksum sai, NotFound hoặc timeout; khi xem kết quả; thì không tự gắn tổ chức giả mạo hoặc tự từ chối hồ sơ. |
| NET-VER-04 | **AT-NET-VER-04-P** — Cho email đã proof nhưng chưa có căn cứ đại diện; khi đối chiếu; thì email PASS và quyền đại diện NEEDS_REVIEW được tách riêng. | **AT-NET-VER-04-N** — Cho tệp CLEAN và tên khớp; khi kết xuất kết quả; thì không suy các mục còn thiếu thành PASS hoặc org APPROVED. |
| NET-VER-05 | **AT-NET-VER-05-P** — Cho tên/địa chỉ người dùng đã nhập; khi tra cứu có dữ liệu; thì giữ nguyên cho đến khi chủ động áp dụng. | **AT-NET-VER-05-N** — Cho đổi MST/org lúc request cũ đang chạy; khi phản hồi cũ về; thì không điền hoặc hiển thị kết quả cũ cho mã mới. |
| NET-VER-06 | **AT-NET-VER-06-P** — Cho application và verification T5 có nhiều lần gửi; khi worker hoàn tất; thì kết quả gắn đúng loại context, ID và submission. | **AT-NET-VER-06-N** — Cho lần gửi mới khác input; khi đọc kết quả cũ; thì không trình bày nó như đánh giá của snapshot hiện tại. |
| NET-VER-07 | **AT-NET-VER-07-P** — Cho job đang chạy thì tiến trình chết; khi khởi động lại sau lease; thì phục hồi hữu hạn, giữ lịch sử attempt và không hoàn tất trùng. | **AT-NET-VER-07-N** — Cho submit rollback hoặc stale worker hoàn tất sau worker mới; khi xử lý; thì không có job rời rạc hoặc kết quả bị ghi đè. |
| NET-VER-08 | **AT-NET-VER-08-P** — Cho reviewer đúng scope và evidence CLEAN của snapshot; khi mở/tải hoặc Range; thì nhận đúng nội dung qua API private. | **AT-NET-VER-08-N** — Cho link cũ, root khác hoặc vừa thu hồi delegation; khi GET/Range; thì không nhận bytes, kể cả có metadata trước đó. |
| NET-VER-09 | **AT-NET-VER-09-P** — Cho checklist bắt buộc có đủ căn cứ; khi reviewer quyết định; thì lưu đúng policy/snapshot và missing fields khi cần bổ sung. | **AT-NET-VER-09-N** — Cho chỉ có MST/email/CLEAN nhưng thiếu căn cứ đại diện; khi approve; thì bị chặn, không tự lấy OCR hay điểm giống làm bằng chứng thay thế. |
| NET-VER-10 | **AT-NET-VER-10-P** — Cho nguồn có thay đổi đủ căn cứ; khi kiểm lại; thì tạo việc rà đúng context và giữ quyết định cũ để đối chiếu. | **AT-NET-VER-10-N** — Cho provider mất kết nối; khi đến lịch kiểm; thì ghi UNAVAILABLE, không tự đình chỉ hoặc thu hồi mandate. |

## 3 Hồ sơ đối tác

| Yêu cầu | Ca thuận | Ca nghịch |
| --- | --- | --- |
| NET-PRF-01 | **AT-NET-PRF-01-P** — Cho đại diện có mandate hiện hành; khi tạo profile; thì có draft riêng và chỉ công bố sau thao tác explicit. | **AT-NET-PRF-01-N** — Cho org vừa VERIFIED hoặc mandate đã hết hạn; khi không publish hoặc gọi publish; thì không tự có trang công bố hoặc vượt quyền. |
| NET-PRF-02 | **AT-NET-PRF-02-P** — Cho trường/doanh nghiệp khai trường dữ liệu đúng loại; khi preview; thì hiển thị nhu cầu, điều kiện và mục chưa cung cấp chính xác. | **AT-NET-PRF-02-N** — Cho số chỗ âm, khoảng ngày ngược hoặc mã ngành không rõ nguồn; khi lưu; thì bị báo trường sai, không dựng dữ liệu thay. |
| NET-PRF-03 | **AT-NET-PRF-03-P** — Cho profile đã công bố; khi đối tác mở; thì có giới thiệu, nhu cầu, xác minh và CTA theo quan hệ, tách nhãn tự khai. | **AT-NET-PRF-03-N** — Cho form marketing sửa pháp danh/mã hoặc nhận HTML; khi lưu; thì từ chối và hướng CHANGE_IDENTITY cho dữ liệu pháp lý. |
| NET-PRF-04 | **AT-NET-PRF-04-P** — Cho PNG/JPEG đúng root và đạt scan/metadata policy; khi công bố; thì ảnh được phục vụ trong scope của profile. | **AT-NET-PRF-04-N** — Cho SVG, ảnh quá 2 MiB, tệp PENDING hoặc ảnh root khác; khi publish/mở; thì không gắn hoặc trả nội dung không hợp lệ. |
| NET-PRF-05 | **AT-NET-PRF-05-P** — Cho draft mới sau bản đã công bố; khi preview rồi publish; thì người khác chỉ thấy snapshot đã công bố cuối cùng. | **AT-NET-PRF-05-N** — Cho publish conflict hoặc một ảnh chưa đạt; khi gửi; thì bản công bố cũ không bị thay một phần và draft không lộ. |
| NET-PRF-06 | **AT-NET-PRF-06-P** — Cho profile đang public trong mạng lưới; khi unpublish; thì search/list/direct link/asset request mới không còn trả nội dung ngoài scope. | **AT-NET-PRF-06-N** — Cho đã gỡ profile nhưng có Cooperation/Placement; khi kiểm lịch sử; thì không tự hủy nghiệp vụ hoặc lộ profile qua cache/export. |
| NET-PRF-07 | **AT-NET-PRF-07-P** — Cho đại diện chọn email liên hệ tổ chức để công bố; khi người khác xem; thì chỉ thấy kênh đã chọn. | **AT-NET-PRF-07-N** — Cho account có email cá nhân, giấy ủy quyền và danh sách sinh viên; khi publish; thì các dữ liệu đó không lọt vào projection. |
| NET-PRF-08 | **AT-NET-PRF-08-P** — Cho tổ chức mới chưa có hợp tác; khi xem profile; thì ghi chưa có lịch sử và phạm vi xác minh đúng. | **AT-NET-PRF-08-N** — Cho tổ chức ít sinh viên hoặc có ảnh đẹp; khi hiển thị; thì không suy điểm thấp/cao, sao hoặc bảo lãnh uy tín. |

## 4 Danh bạ

| Yêu cầu | Ca thuận | Ca nghịch |
| --- | --- | --- |
| NET-DIR-01 | **AT-NET-DIR-01-P** — Cho workspace tổ chức đủ điều kiện; khi tìm và mở đối tác; thì chỉ nhận published projection trong mạng lưới. | **AT-NET-DIR-01-N** — Cho anonymous, applicant chưa duyệt hoặc membership bị thu hồi; khi gọi API/deep link; thì không nhận projection nội bộ. |
| NET-DIR-02 | **AT-NET-DIR-02-P** — Cho các filter có catalog/mapping và khoảng thời gian; khi kết hợp tìm kiếm; thì trả đúng hồ sơ phù hợp các điều kiện đã khai. | **AT-NET-DIR-02-N** — Cho hai trường dùng cùng mã ngành nhưng nghĩa khác; khi lọc; thì không tự đồng nhất nếu chưa có mapping được xác định. |
| NET-DIR-03 | **AT-NET-DIR-03-P** — Cho dữ liệu nhiều trang và một số profile ẩn; khi list; thì count/page chỉ tính scope, thứ tự ổn định và không lặp/mất bản ghi. | **AT-NET-DIR-03-N** — Cho size vượt 100 hoặc sắp theo điểm AI không được hỗ trợ; khi gọi; thì từ chối hoặc áp schema đã chốt, không lộ count ẩn. |
| NET-DIR-04 | **AT-NET-DIR-04-P** — Cho kết quả hoặc không có kết quả; khi mở danh bạ; thì thẻ có thông tin/CTA đúng, trạng thái rỗng có cách sửa bộ lọc. | **AT-NET-DIR-04-N** — Cho tên tải thất bại hoặc ID không có quyền; khi mở; thì không bắt người dùng dò UUID hoặc mở nhầm profile khác. |
| NET-DIR-05 | **AT-NET-DIR-05-P** — Cho profile công bố trong mạng lưới; khi serialize/list; thì chỉ có trường dữ liệu profile đã cho phép. | **AT-NET-DIR-05-N** — Cho có protected matching/số sinh viên nhóm nhỏ/PII; khi search/export hoặc mở trang chủ; thì không nhận dữ liệu đó hoặc danh bạ đầy đủ. |

## 5 Đề nghị trao đổi

| Yêu cầu | Ca thuận | Ca nghịch |
| --- | --- | --- |
| NET-CON-01 | **AT-NET-CON-01-P** — Cho hai org VERIFIED/profile công bố và receiver đang nhận đề nghị; khi đại diện hợp lệ gửi từ hai chiều; thì sender lấy đúng workspace từ authority. | **AT-NET-CON-01-N** — Cho giả sender, mất mandate, profile ẩn hoặc receiver ngừng nhận; khi gửi mới; thì không tạo đề nghị trái điều kiện. |
| NET-CON-02 | **AT-NET-CON-02-P** — Cho đề nghị đầy đủ; khi bổ sung sau REQUEST_INFO; thì lưu snapshot/version mới, giữ bản trước và form hướng dẫn không nhập PII/bí mật. | **AT-NET-CON-02-N** — Cho mô tả quá giới hạn, ngày ngược hoặc DTO kèm studentIds/private file refs; khi gửi; thì từ chối schema, không tự chia sẻ private file. |
| NET-CON-03 | **AT-NET-CON-03-P** — Cho hai bên gửi đồng thời cùng cặp; khi ghi; thì chỉ có một đề nghị mở và bên có quyền mở được bản đó. | **AT-NET-CON-03-N** — Cho người gửi thử ACCEPT thay receiver hoặc tạo request thứ hai khi đã ACCEPTED; khi ghi; thì không auto đồng ý hoặc tạo quan hệ trùng. |
| NET-CON-04 | **AT-NET-CON-04-P** — Cho receiver đúng quyền và version; khi REQUEST_INFO rồi sender bổ sung; thì state/version/history đổi đúng bảng chuyển bước. | **AT-NET-CON-04-N** — Cho sender WITHDRAW đồng thời receiver ACCEPT hoặc replay version cũ; khi ghi; thì chỉ một kết quả thắng và không có hai quyết định. |
| NET-CON-05 | **AT-NET-CON-05-P** — Cho request đến ngày 7, 21 và 30; khi worker chạy kể cả retry; thì nhắc đúng mốc một lần và expire tại hạn gốc. | **AT-NET-CON-05-N** — Cho nhiều user/backend cùng gửi vượt quota hoặc cooldown; khi ghi; thì shared limit chặn và không tự kéo dài hạn do bổ sung. |
| NET-CON-06 | **AT-NET-CON-06-P** — Cho hai bên đã quen biết chưa có ConnectionRequest; khi vào T5 đủ guard; thì vẫn nộp verification/cooperation được. | **AT-NET-CON-06-N** — Cho request ACCEPTED nhưng school verification chưa APPROVED; khi gửi hợp tác; thì T5 vẫn chặn theo guard nền. |
| NET-CON-07 | **AT-NET-CON-07-P** — Cho thành viên hai bên đúng quyền; khi đọc lịch sử hoặc CLOSED; thì thấy đúng projection và quan hệ T5 hiện hành giữ nguyên. | **AT-NET-CON-07-N** — Cho đổi org hoặc revoke membership; khi dùng cache/link cũ; thì không đọc lịch sử/PII của bên trước, không hủy Placement do CLOSED. |
| NET-CON-08 | **AT-NET-CON-08-P** — Cho decision đã commit nhưng email lỗi; khi retry outbox; thì decision giữ nguyên và thông báo không tạo business effect lần hai. | **AT-NET-CON-08-N** — Cho user hết quyền mở notification cũ; khi click; thì API chặn và payload không làm lộ private content/token. |

## 6 Quản trị và phản ánh

| Yêu cầu | Ca thuận | Ca nghịch |
| --- | --- | --- |
| NET-GOV-01 | **AT-NET-GOV-01-P** — Cho thông tin vận hành đã được chủ sở hữu xác nhận; khi mở trang nền tảng; thì thấy kênh hỗ trợ và phạm vi xác minh đúng. | **AT-NET-GOV-01-N** — Cho chưa có pháp nhân/hotline được xác nhận; khi xuất bản; thì không sinh thông tin hoặc cam kết bảo lãnh giả. |
| NET-GOV-02 | **AT-NET-GOV-02-P** — Cho hai người đủ authority, độc lập và không có xung đột lợi ích; khi cùng duyệt quyết định thường trên cùng snapshot/version; thì chỉ lần duyệt thứ hai hợp lệ mới áp dụng nguyên tử. | **AT-NET-GOV-02-N** — Cho cùng một user duyệt hai bước, có xung đột lợi ích, đổi snapshot hoặc mất authority trước bước hai; khi quyết định; thì bị chặn và không áp thay đổi quyền. |
| NET-GOV-03 | **AT-NET-GOV-03-P** — Cho quyết định có căn cứ; khi lưu; thì audit và nghiệp vụ cùng kết quả, gắn đúng actor/policy/snapshot. | **AT-NET-GOV-03-N** — Cho audit thất bại hoặc applicant đọc note nội bộ; khi xử lý; thì rollback SUCCESS hoặc từ chối đọc, không lộ secret. |
| NET-GOV-04 | **AT-NET-GOV-04-P** — Cho người liên quan có scope; khi gửi phản ánh với căn cứ đúng root; thì có mã theo dõi và trạng thái riêng. | **AT-NET-GOV-04-N** — Cho người ngoài thử thay application/org/file ID hoặc spam; khi gửi/đọc; thì không truy cập được hồ sơ người khác và có quota. |
| NET-GOV-05 | **AT-NET-GOV-05-P** — Cho người xử lý độc lập yêu cầu bổ sung rồi kết luận; khi phản hồi; thì các bên chỉ thấy phần được phép và có lối xem xét lại. | **AT-NET-GOV-05-N** — Cho phản ánh chưa có kết luận hoặc nhiều tố cáo giống nhau; khi hiển thị; thì không công khai cáo buộc/danh tính hoặc tự xử phạt. |
| NET-GOV-06 | **AT-NET-GOV-06-P** — Cho suspend đã commit; khi request tiếp theo; thì authority và visibility bị kiểm lại, có quy trình xử lý Placement bị ảnh hưởng. | **AT-NET-GOV-06-N** — Cho restore trong khi consent/mandate cũ hết hạn hoặc Case đã kết thúc; khi tiếp tục; thì không tự mở quyền/Case đã mất điều kiện. |
| NET-GOV-07 | **AT-NET-GOV-07-P** — Cho sự kiện hợp tác đã xác minh và được phép công bố; khi đọc profile; thì thấy lịch sử có nguồn trong projection. | **AT-NET-GOV-07-N** — Cho tổ chức mới hoặc số tiếp nhận thấp; khi dựng hồ sơ uy tín; thì không có điểm sao/thấp/cao hay tỷ lệ tốt xấu tự đặt. |
| NET-GOV-08 | **AT-NET-GOV-08-P** — Cho Admin có emergency authority và căn cứ chiếm quyền đang tiếp diễn; khi tạm khóa phạm vi tối thiểu; thì hạn chế/audit/outbox/hạn rà 24 giờ được lưu nguyên tử, request tiếp theo bị chặn và người độc lập ghi kết luận đúng hạn. | **AT-NET-GOV-08-N** — Cho người khóa thử cấp/khôi phục quyền hoặc thay đại diện bằng ngoại lệ, hay review đã quá 24 giờ; khi xử lý; thì không mở/cấp quyền, không tự mở khóa hoặc lùi hạn, việc quá hạn được cảnh báo/chuyển cấp. |

## 7 Trải nghiệm và điều hướng

| Yêu cầu | Ca thuận | Ca nghịch |
| --- | --- | --- |
| NET-UX-01 | **AT-NET-UX-01-P** — Cho việc cần làm trỏ bản ghi ngoài trang hiện tại; khi click; thì mở đúng bản ghi/tab và kiểm trạng thái mới. | **AT-NET-UX-01-N** — Cho bản ghi đã mất quyền/xóa/đổi; khi click; thì báo và tải lại, không mở phần tử đầu tiên thay thế. |
| NET-UX-02 | **AT-NET-UX-02-P** — Cho form có dữ liệu chưa lưu; khi đổi route, tab, scope, back hoặc reload; thì có lựa chọn tiếp tục sửa/bỏ thay đổi phù hợp. | **AT-NET-UX-02-N** — Cho lưu lỗi/503 hoặc người dùng hủy rời trang; khi tiếp tục; thì dữ liệu chưa gửi còn nguyên, không ghi PII vào localStorage. |
| NET-UX-03 | **AT-NET-UX-03-P** — Cho hồ sơ chờ Admin/trường/provider; khi mở tiến trình; thì biết ai xử lý, nguyên nhân và hành động kế tiếp. | **AT-NET-UX-03-N** — Cho mail QUEUED/FAILED hoặc Placement chỉ APPROVED; khi hiển thị; thì không nói đã gửi thư hoặc thực tập đang hoạt động. |
| NET-UX-04 | **AT-NET-UX-04-P** — Cho sinh viên có Placement/Case được phép nhưng chưa có Task; khi chọn hồ sơ; thì có doanh nghiệp/kỳ đúng để mở báo cáo/kết quả hợp lệ. | **AT-NET-UX-04-N** — Cho ID Case khác hoặc thiếu quyền lấy tên; khi tìm/mở; thì không yêu cầu dò UUID hoặc mở PII để lấy tên. |
| NET-UX-05 | **AT-NET-UX-05-P** — Cho sinh viên đủ điều kiện gửi nguyện vọng; khi xem dashboard/cơ hội; thì lời giải thích và hành động nhất quán. | **AT-NET-UX-05-N** — Cho đã gửi nguyện vọng nhưng chưa có quyết định khác; khi đọc trạng thái; thì không có lời mời, consent hay Placement được tạo ngầm. |
| NET-UX-06 | **AT-NET-UX-06-P** — Cho cán bộ đúng quyền báo cáo; khi mở menu; thì vào màn thật với dữ liệu đúng trường/kỳ và trạng thái rỗng rõ. | **AT-NET-UX-06-N** — Cho chưa có chức năng/quyền/dữ liệu; khi mở; thì không hiển thị chỉ số giả hoặc menu không có đường xử lý. |
| NET-UX-07 | **AT-NET-UX-07-P** — Cho máy ở UTC và múi giờ khác; khi mở cùng mốc sát nửa đêm/chuyển tuần; thì tuần/hạn nghiệp vụ giống backend Asia/Ho_Chi_Minh. | **AT-NET-UX-07-N** — Cho Date trình duyệt khác ngày nghiệp vụ; khi tính deadline; thì không thay lateFlag hoặc mở tuần sai chỉ vì timezone máy. |
| NET-UX-08 | **AT-NET-UX-08-P** — Cho 1366×768, 390×844 và 320px, keyboard/reduced motion; khi dùng form/modal/upload; thì đọc và thao tác được, focus/lỗi rõ. | **AT-NET-UX-08-N** — Cho tên dài, vùng chọn bị khóa hoặc chưa có byte progress; khi upload; thì không tràn/nhận tệp khi khóa hoặc dựng phần trăm giả. |

## 8 Sản phẩm nhiệm vụ

| Yêu cầu | Ca thuận | Ca nghịch |
| --- | --- | --- |
| NET-SUB-01 | **AT-NET-SUB-01-P** — Cho nhiệm vụ đủ điều kiện; khi nộp URL HTTPS hoặc bộ UUID phân biệt; thì đúng một dạng sản phẩm được lưu. | **AT-NET-SUB-01-N** — Cho cả URL và fileIds, cả hai rỗng, URL không HTTPS hoặc UUID trùng; khi nộp trực tiếp API; thì reject không tạo submission. |
| NET-SUB-02 | **AT-NET-SUB-02-P** — Cho 1–20 PDF/ZIP không quá 20 MiB mỗi tệp; khi chọn hàng chờ; thì từng tệp upload riêng đúng assignment/purpose. | **AT-NET-SUB-02-N** — Cho 21 tệp, MIME khác, tệp vượt giới hạn hoặc gộp request quá transport; khi gửi; thì bị chặn, không gán tệp sai policy. |
| NET-SUB-03 | **AT-NET-SUB-03-P** — Cho cả bộ tồn tại, CLEAN và đúng binding; khi submit; thì tạo một submission và chuyển assignment nguyên tử. | **AT-NET-SUB-03-N** — Cho một tệp PENDING/REJECTED/xóa/root khác giữa bộ; khi submit; thì toàn bộ bị reject, version và assignment không đổi một phần. |
| NET-SUB-04 | **AT-NET-SUB-04-P** — Cho review yêu cầu sửa; khi nộp lại; thì tăng version, giữ nguyên bộ cũ và review liên quan. | **AT-NET-SUB-04-N** — Cho hai phiên submit cùng expectedVersion hoặc replay; khi xử lý; thì một bản hợp lệ, không tạo hai submission hoặc sửa history. |
| NET-SUB-05 | **AT-NET-SUB-05-P** — Cho student/Mentor đúng quyền; khi mở bản nộp cũ hoặc mới; thì đúng sản phẩm/phiên bản qua API kiểm quyền. | **AT-NET-SUB-05-N** — Cho quyền vừa bị revoke, link cũ hoặc tệp không CLEAN; khi GET/Range; thì không có bytes và không có URL volume public. |

## 9 Chất lượng và vận hành

| Yêu cầu | Ca thuận | Ca nghịch |
| --- | --- | --- |
| NET-NFR-01 | **AT-NET-NFR-01-P** — Cho principal và schema đúng; khi gọi API theo scope; thì chỉ nhận projection và effect được cấp. | **AT-NET-NFR-01-N** — Cho sai scope, CSRF, unknown field hoặc Admin không có business authority; khi gọi; thì từ chối, không mở quyền theo route/UI. |
| NET-NFR-02 | **AT-NET-NFR-02-P** — Cho retry cùng idempotency/payload; khi gửi lại; thì cùng kết quả và không thêm audit/outbox business effect. | **AT-NET-NFR-02-N** — Cho hai version xung đột hoặc audit/outbox lỗi; khi ghi; thì không lost update hoặc để nghiệp vụ commit một phần. |
| NET-NFR-03 | **AT-NET-NFR-03-P** — Cho nhiều backend và người dùng; khi gửi trong quota/list; thì scope trước count, shared quota và timeout áp đúng. | **AT-NET-NFR-03-N** — Cho cố vượt quota qua nhiều phiên/instance hoặc provider chậm; khi xử lý; thì không vượt shared limit, giữ khóa DB hoặc gửi secret sang FE. |
| NET-NFR-04 | **AT-NET-NFR-04-P** — Cho worker restart hoặc nguồn tạm lỗi; khi phục hồi; thì retry hữu hạn và stale lease không ghi đè. | **AT-NET-NFR-04-N** — Cho nguồn lỗi lâu; khi worker xử lý; thì không chặn worker Placement/mail, tự reset dataset hoặc chạy installer/mở cổng. |
| NET-NFR-05 | **AT-NET-NFR-05-P** — Cho dữ liệu demo/thật và history còn tham chiếu; khi serialize/cleanup; thì provenance rõ, giữ dữ liệu đúng retention/hold. | **AT-NET-NFR-05-N** — Cho secret/provider body hoặc tệp đang được history tham chiếu; khi log/export/purge; thì không lộ secret hoặc xóa tệp cần giữ. |
| NET-NFR-06 | **AT-NET-NFR-06-P** — Cho clone DB có lịch sử trước V45 và các lineage hỗ trợ; khi migrate additive; thì giữ ID, credential, liên kết và dữ liệu cũ. | **AT-NET-NFR-06-N** — Cho migration đụng số V45 hoặc sửa checksum cũ; khi kiểm release; thì chặn, không reset DB hoặc bulk VERIFIED. |
| NET-NFR-07 | **AT-NET-NFR-07-P** — Cho ca có runId/commit/environment và evidence thật; khi bàn giao; thì phân loại đúng DEV, fixture, E2E, LIVE và QA decision. | **AT-NET-NFR-07-N** — Cho chỉ checker tài liệu/unit/UI fixture đạt; khi tổng hợp; thì không đánh QA_ACCEPTED, provider LIVE, VPS hoặc R31 PASS. |

## 10 Kịch bản đầu cuối bắt buộc

| Mã | Kịch bản và kết quả mong đợi | Trạng thái |
| --- | --- | --- |
| E2E-01 | Tạo trường và doanh nghiệp từ identity chưa có role; email, file scan, Admin review, mandate; trường tạo kỳ/catalog/delegation và import sinh viên bằng UI/API; không seed VERIFIED/term/root. | NOT_RUN |
| E2E-02 | Hai tổ chức công bố profile, tìm đúng đối tác, gửi hai chiều có xử lý trùng, bổ sung, ACCEPTED; đi tiếp T5 mà không bỏ guard school verification/cooperation. | NOT_RUN |
| E2E-03 | Đối tác đã quen biết bỏ qua kết nối, hoàn tất T5, nomination, lời mời, consent/share, tiếp nhận và Placement ACTIVE; quyền trường A không mở cho trường B. | NOT_RUN |
| E2E-04 | Student nộp bộ PDF/ZIP, một tệp lỗi khiến toàn bộ reject; sau CLEAN nộp thành công; Mentor yêu cầu sửa, nộp v2 và mở được đúng hai bộ lịch sử. | NOT_RUN |
| E2E-05 | Revoke/suspend/unpublish giữa lúc đối tác đang xem; các API nội dung/ảnh/evidence/Range kiểm lại quyền, không đọc cache scope cũ; restore không mở quyền/Case đã hết điều kiện. | NOT_RUN |
| E2E-06 | Inject provider timeout/quota, scanner chậm, SMTP lỗi, crash worker và hai người quyết định cùng lúc; giữ snapshot, job, quota, audit và business effect nhất quán, không fake xác minh. | NOT_RUN |
| E2E-07 | Admin A tạm khóa đúng phạm vi từ căn cứ khẩn cấp; phiên/cached URL/Range mất quyền ngay request tiếp theo. Admin A không tự rà hoặc cấp/khôi phục quyền. Thử rà trước/đúng/sau hạn 24 giờ và worker restart: quá hạn cảnh báo chống trùng, không tự mở khóa; hai người độc lập quyết định khôi phục trên snapshot mới, không mở Case/consent đã hết điều kiện. | NOT_RUN |

Các ca kiểm cùng provider bằng mock/local server không yêu cầu hoặc sử dụng credential thật. Lượt kiểm LIVE cần kế hoạch riêng được phép, secret ở cấu hình private, số request giới hạn, nguồn/thời điểm và kết quả đã lọc; không đính file môi trường hoặc khóa vào bằng chứng.
