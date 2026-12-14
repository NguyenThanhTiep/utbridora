# Trạng thái triển khai local ngày 08/12/2026

Các contract trong `contracts/` vẫn là bản thiết kế đã duyệt. Tệp này ghi phần source đã triển khai; không đổi trạng thái toàn bộ 90 API thành hoàn thành.

## Chat GROUP và inbox

`app.collaboration.enabled` mặc định **false**. Chưa bật trên Docker demo hoặc VPS, chưa commit/deploy. Migration V50 và V51 đã chạy trên MySQL Testcontainers riêng; không ghi lên DB ứng dụng. V50 thêm các bảng collaboration và backfill một conversation cho mỗi nhóm hiện hữu. V51 thêm binding tệp, tham chiếu tài nguyên và receipt cursor REST. Nhóm mới tạo conversation trong cùng transaction xác nhận nhóm qua `GroupConversationLifecyclePort`; GET không tạo phòng.

Quyền đọc/gửi lấy từ owner hiện hành: sinh viên trong Case WAITING_START/IN_PROGRESS của nhóm, HR toàn cohort, Mentor được phân công cả nhóm. Hệ thống kiểm tra chuỗi phân công, tổ chức, học kỳ và phiên tài khoản. Global ADMIN, nhân sự trường, Coordinator, HR/Mentor giới hạn Case không mặc nhiên vào chat cả nhóm. Chuyển nhóm hoặc thu hồi cha có hiệu lực ở request tiếp theo và stream đang mở.

**Bổ sung ngày 11/12/2026.** Trong phòng trao đổi nhóm thực tập, người có quyền đọc phòng thấy tên hiển thị tài khoản của sinh viên, HR và Mentor đang thuộc phòng. API dùng tên này cho danh sách thành viên, người gửi và gợi ý nhắc tên. Tài khoản thiếu tên hiển thị và người gửi đã rời phòng được biểu thị bằng nhãn trung tính. Quyền này chỉ áp dụng cho tên trong phòng. Hồ sơ sinh viên và CV tiếp tục dùng quy trình chia sẻ hồ sơ theo mục đích, đồng ý và chính sách đang có hiệu lực.

Giao diện tự tải cập nhật qua SSE, tự nối lại khi mất kết nối và định kỳ đồng bộ khi trang đang mở để lấy các cập nhật bị lỡ.

Phòng nhóm thực tập có một tin nhắn ghim tại một thời điểm. HR và người hướng dẫn có phân công hiện hành trong phạm vi nhóm được ghim hoặc bỏ ghim khi nhóm đang mở. Giao diện hiển thị vai trò theo phân công hiện hành ở danh sách thành viên và cạnh tên người gửi. Người gửi có thể thu hồi tin của mình. Thu hồi giữ vị trí tin trong lịch sử, gỡ nội dung, liên kết, lượt nhắc và quyền tải tệp qua tin đó. Nếu tin đang ghim, hệ thống bỏ ghim cùng giao dịch và đồng bộ thay đổi cho nhóm.

Đã có lưu tin văn bản bất biến, reply cùng phòng, mention thành viên hiện hành, sequence/room version, cursor đọc riêng mỗi người, idempotency theo operation key và clientMessageId, inbox metadata, preference CAS. Gửi lại đúng ý định không tăng sequence/unread hoặc phát thông báo mới. Mọi bản ghi, fanout và audit nằm trong một transaction; giới hạn 30 tin/user/phòng/phút. UI giữ nguyên payload/key khi chưa xác nhận kết quả và khóa sửa ý định gửi.

SSE `/api/v1/realtime/events` phát metadata từ recipient outbox đã commit, kiểm quyền lại trước mỗi lượt phát, kiểm session JDBC và phiên bảo mật tài khoản; đóng khi đăng xuất hoặc mất owner. Cursor UUID ngẫu nhiên được ràng buộc người nhận/securityVersion trong DB, replay tối đa 7 ngày; cursor giả hoặc của người khác trả400, hết hạn trả410. Heartbeat25s, tối đa2 stream/user và128 stream/process, kết nối tối đa5 phút rồi nối lại. UI tải REST snapshot sau khi stream mở; khi stream lỗi thì tải lại và nối mới, đồng thời giữ polling5s khi tab hiển thị. Event không chứa nội dung chat, đáp án, điểm hoặc credential. Inbox phân trang tối đa100, có unreadOnly và header X-Unread-Count do server tính.

## Adapter GROUP ngày 05/12

- Tệp chat dùng File Service hiện hữu với resourceType CONVERSATION và purpose CHAT_ATTACHMENT đã có trong registry delta. Hỗ trợ PDF, PNG, JPEG, DOC, DOCX, XLSX, PPTX, TXT, CSV và ZIP, tối đa 20 MiB mỗi tệp và 20 tệp mỗi tin nhắn. Bài nộp (SUBMISSION) hỗ trợ PDF/ZIP tối đa 20 MiB. Chỉ uploader đọc tệp chưa công bố. Gửi kiểm uploader, binding, CLEAN và tính toàn vẹn tệp trước mọi ghi; một tệp không đạt thì rollback cả tin. Sau gửi, mọi lần metadata/content/range vẫn kiểm owner hiện tại. Tên tải về là UUID trung tính, không đưa private storage vào static URL. Replay giữ nguyên fileIds/payload/key.
- Group discovery có cursor keyset, mỗi lượt quét tối đa100 candidate; có thể trả trang rỗng kèm nextCursor. Đã kiểm105 nhóm, không phải benchmark tải lớn. Member picker có phân trang và refresh lại các trang đã mở để bỏ thành viên/nhãn cũ.
- Cursor REST groups/members/messages/inbox là UUID receipt riêng, ràng buộc subject/securityVersion/kind/owner/filter, hết hạn7 ngày. Reuse receipt theo ngày/anchor; giữ id hết hạn để trả410. Không tự xóa nội dung theo retention chưa duyệt. UI đã kiểm phục hồi410 tại history/group/member/inbox: thay snapshot cũ, dùng cursor mới, giữ draft nếu còn quyền và bỏ response đến muộn sau thu hồi quyền. Member reset bỏ mention/nhãn cũ; inbox dùng lại tổng chưa đọc từ server.
- resourceRef TASK_ASSIGNMENT/WEEKLY_REPORT chỉ lưu type/id, xác nhận cùng nhóm hiện hành và redaction sau chuyển nhóm. UI chọn nhiệm vụ qua API T3 theo context hiện tại. Trong chi tiết báo cáo tuần hiện tại có thao tác chọn nhóm và chia sẻ liên kết, kể cả báo cáo chưa có nhiệm vụ; bản lịch sử không có thao tác này. Mở thẻ luôn gọi API owner để kiểm quyền lại. Không chép nội dung/minh chứng báo cáo vào message. Gửi chưa rõ kết quả giữ nguyên destination/key/body và khóa thao tác làm mất intent cho tới khi retry có kết quả.
- Đã kiểm chat khi ClamAV từ chối tệp thử EICAR: REJECTED bị chặn gửi/tải theo quyền, nhiều tệp không tạo tin/binding/fanout/audit dở dang. Khi adapter scanner không kết nối được, tệp giữ PENDING với backoff/lease bền vững; sau khôi phục scanner thật mới chuyển CLEAN và cùng ý định được công bố đúng một lần. Ca unavailable dùng worker test riêng, không mô phỏng bằng cách dừng scanner dùng chung hoặc thay provider thật.

## Ngày 3 — lịch, phòng chờ và họp

V52–54 bổ sung lịch, snapshot lời mời/RSVP theo scheduleVersion, admission, provider job, identity, credential mã hóa và thông báo trong ứng dụng. GROUP và SCREENING_CASE dùng owner hiện hành; lời mời không cấp quyền vượt owner. Mọi mutation dùng CAS và operation key; credential chỉ giữ tạm bằng AES-GCM theo phiên JDBC/securityVersion, không dùng receipt nghiệp vụ 24 giờ. Đổi lịch tạo thế hệ mới và yêu cầu phản hồi lại; PROPOSE_TIME không tự sửa lịch.

Admission được duyệt trong 60 giây; token tối đa 90 giây và bị chặn bởi cửa sổ tham dự/nguồn/phân công. SDK server chính thức `io.livekit:livekit-server:0.16.0`, trình duyệt `livekit-client:2.26.2`. Token chỉ cấp camera/micro/chia sẻ cho identity mờ, không cấp quyền quản trị phòng hoặc ghi hình. Không lưu token vào URL, localStorage hoặc sessionStorage.

OPEN/REMOVE/END có lease/fence và retry bền vững. ENDING/desired ABSENT được lưu trước I/O; chỉ chuyển ENDED sau xác nhận thu hồi mọi identity đã phát hành và phòng vắng trên provider. Người đã rời phòng vẫn phải bị thu hồi token. Lỗi provider giữ trạng thái chưa xác nhận/DEGRADED; không báo thành công giả. Webhook kiểm chữ ký SDK, raw-body hash và dedup. Thu hồi nguồn/quyền, logout/session và hạn tham dự đều được kiểm lại; worker dọn admission/credential/phiên đang mở.

Thông báo thay đổi lịch, RSVP và nhắc lịch được fanout qua recipient outbox/SSE sau commit và kiểm lại owner. Email dispatch/digest thuộc ngày 5–6. UI có phòng chờ/duyệt, camera/micro/chia sẻ, trạng thái nối lại, loại người dự và kết thúc chờ xác nhận. Poll được tuần tự hóa; phản hồi chậm không làm mất cập nhật provider. Thu hồi quyền xóa dữ liệu và disconnect. Thao tác chưa rõ kết quả giữ nguyên method/path/key/body.

## Ngày 4 — tuyển chọn trước quyết định T5

V55 tạo miền Screening riêng: kế hoạch, phân công, đề, nghĩa vụ tuyển chọn bền vững, hồ sơ/vòng, attempt, bản nộp bất biến, kết quả/revision, ghi nhận phỏng vấn và sự kiện. Không dùng Case/Placement giả để cấp quyền. Adapter nguồn kiểm proposal SHARED, invitation được chấp nhận, consent/share/policy và reservation hiện hành. Fixture kiểm thử có các điều kiện nền mô phỏng; không chứng minh đã sửa dữ liệu demo hoặc quy trình xác minh tổ chức.

Quyền MANAGE/DELEGATE/TEMPLATE_MANAGE/INTERVIEW/ASSESS kiểm đầy đủ mandate, ceiling, tổ chức và hạn hiện tại. Không tự cấp quyền cho người dùng hoặc tự phân công cho chính mình. Quản lý kế hoạch không mặc nhiên xem nháp bài hoặc ghi chú riêng, cũng không được vào gọi nếu chưa được phân công/mời đúng. SCREENING_CASE đã có adapter chat/tệp/SSE/lịch/media thực, không ánh xạ sang GROUP.

Kế hoạch DRAFT được sửa; phát hành/đóng/thay mới giữ lịch sử và nghĩa vụ đã ràng buộc. Đề PUBLISHED bất biến; ứng viên chỉ thấy nội dung sau bắt đầu và luôn dùng đúng templateVersion. Một attempt duy nhất với đồng hồ máy chủ; TEXT/HTTPS URL/FILES được kiểm schema. Tệp PDF/ZIP tối đa 20 MiB, tối đa 5 tệp, chỉ uploader đọc nháp; nộp chính thức yêu cầu toàn bộ CLEAN và binding đúng attempt, lưu nguyên tử. Không tự nộp nháp hoặc tự đánh trượt khi hết giờ.

Bổ sung dùng cùng attempt, hạn không vượt cửa sổ nguồn, bản nộp cũ không sửa. Chấm thủ công và công bố tách riêng; ghi chú nội bộ chỉ người được phân công chấm đọc. Sửa kết quả cần lý do/căn cứ, tạo revision mới, thông báo và tạm khóa T5 ACCEPT. Guard T5 tồn tại cả khi feature flag Screening OFF; nghĩa vụ đã ghi không thể được bỏ qua bằng tắt flag. Kết quả PASS không tự ACCEPT hoặc tạo Placement; sau T5 đã nhận/đặt Placement không cho sửa.

Phỏng vấn chỉ được người phụ trách xác nhận HELD/NO_SHOW sau lịch đúng thế hệ đã ENDED và provider đã xác nhận; provider attendance không tự thành xác nhận nghiệp vụ. Lịch mới nhất thay thế lịch cũ. NO_SHOW không tự FAIL hoặc gia hạn reservation; lịch hẹn lại yêu cầu RSVP mới trong hạn nguồn. Hết hạn hoặc thu hồi source đóng các quyền đang hoạt động và dọn media.

UI thực tại `/tuyen-chon`: khám phá đúng lời mời/phân công, quản lý kế hoạch/đề/phân công, ứng viên xác nhận/rút/bắt đầu/tự lưu/nộp/bổ sung, người chấm công bố/sửa, lịch phỏng vấn và chat đúng hồ sơ. Các lựa chọn phân trang có giới hạn. Gửi chưa rõ kết quả khóa ý định; dirty guard giữ nội dung khi chuyển trang. Sau mỗi mutation, nút thao tác chờ snapshot phiên bản mới để tránh gửi bằng CAS cũ; không tự ghi đè dữ liệu khi gặp 409.

## Môi trường, bằng chứng và phần còn lại

Các flag collaboration/meetings/media/worker/reminders/screening/freelance/workspace-mail mặc định OFF. V50–57 đã chạy trên DB test/preview riêng; không thay DB demo8080 hoặc VPS. Bản thử hiện tại dùng backend8187 và frontend8081, dữ liệu/tài khoản/file root/scanner riêng. HTTPS LAN8443 thuộc lượt thử trước, cần kiểm trạng thái trước sử dụng. Chưa commit/merge/deploy. Thời hạn dữ liệu thử tính theo từng lượt khởi động, không tự kéo dài reservation thật.

Source Nginx có route SSE không buffering, giới hạn JSON Screening256KiB, webhook1MiB và CSP cho LiveKit; giữ giới hạn file21MiB/catalog2MiB/default64KiB. Kiểm cú pháp riêng không thay kiểm reverse proxy production. HTTPS LAN dùng CA riêng7ngày, chưa tự cài tin cậy hoặc đổi firewall.

Bằng chứng nền ngày2: `DAY2_COMPLETION_RESULT.json`. Bằng chứng lịch/media trước tích hợp Screening: `DAY3_CALENDAR_RESULT.json`, `DAY3_MEDIA_TECHNICAL_RESULT.json`. Kết quả chốt chung, manifest và phạm vi kiểm từng lượt nằm trong `outputs/workspace-upgrade-20261204/DAY34_FINAL_RESULT.json` khi hoàn thành; trước đó đọc `DAY34_RELEASE_WORKING_RESULT.json` và cuối nhật ký. Phân biệt JUnit wrapper với browser nested, ca skipped với đã chạy, lượt đầy đủ với lượt affected; không cộng các lượt lặp thành ca mới.

Ngày5–6 đã kiểm kỹ thuật local: dự án đến agreement; bàn giao nhiều phiên bản, yêu cầu sửa/resume/nghiệm thu/đóng/hủy; owner FREELANCE_AGREEMENT cho chat/tệp/SSE/lịch/media; email quan trọng và digest opt-in. Chi tiết trong DAY5_IMPLEMENTATION.txt và DAY6_IMPLEMENTATION.txt. Restore toàn bộ228bảng và diễn tập V56→V57→restore bản saoV56→V57 đã đạt trên DB riêng. Bằng chứng outputs/workspace-day6-20261208/CHECKS.json ở workspace, phân biệt wrapper và browser nested.

Ngày7 đang chuẩn bị gói ứng viên bất biến theo hash và diễn tập đường phát hành riêng; xem DAY7_RELEASE.txt. Chưa nghiệm thu hai người với camera/micro/mạng thật, inbox email thật, nhiều replica, tải production, reconnect Nginx production hoặc deploy VPS. Không tự coi fixture ủy nhiệm/roster là onboarding thật. Retention180/365ngày và chất lượng AI/pilot vẫn pending; không tự xóa nội dung hoặc thay model/flags.

## Lệnh kiểm lại

- Backend: `mvnw.cmd "-Dit.test=CollaborationIT,MeetingScheduleIT,MeetingMediaIT,ScreeningIT,ScreeningInterviewIT" test-compile failsafe:integration-test failsafe:verify` — disposable DB riêng, browser opt-in có thể skipped.
- Browser bài viết/manager: `mvnw.cmd "-Dit.test=ScreeningBrowserIT" test-compile failsafe:integration-test failsafe:verify`.
- Cloud GROUP/SCREENING: `MeetingCloudIT,ScreeningCloudIT`, thêm `-Dlivekit.cloud.test=true` và đường dẫn cấu hình riêng; không in credential hoặc chạy với DB demo.
- Frontend: `npm run build`; Playwright fixture `screening.ui.spec.ts`, `meetings.ui.spec.ts`, `meetings-media.ui.spec.ts` và bộ hồi quy chat/HR theo evidence.
- Bản thử người dùng hiện tại: `outputs/workspace-day6-20261208/CHAY_BAN_LOCAL.ps1 -Status`; `-Stop` yêu cầu dọn phòng Cloud và dừng riêng bản thử. Chờ `stopped.json/cloudRoomsAbsent=true` trước restart. Hướng dẫn hiện tại: `outputs/workspace-day6-20261208/HUONG_DAN_KIEM_NGAY6.html`; password chỉ ở `.local-data`.
