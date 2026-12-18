# Trách nhiệm dữ liệu và lịch sử hoạt động

Bản thiết kế review02/v0.2, chưa là schema/runtime hiệu lực. Ba lớp dữ liệu luôn có chủ thể riêng: nội dung tổ chức tự khai; thông tin tổ chức được nguồn có thẩm quyền xác nhận; hoạt động được hệ thống ghi nhận. Đại diện chọn công bố phần được phép, không thay nguồn hoặc giá trị hệ thống. Người xem sớm có thể là bất kỳ cá nhân ACTIVE+proof email; nhắm tới B2B trong UX không chứng minh họ thuộc Nhà trường/Doanh nghiệp.

## 1 Chủ thể và quyền sửa

| Nhóm dữ liệu | Nguồn/owner | Ai sửa | Ai quyết định công bố | Bất biến cần giữ |
| --- | --- | --- | --- | --- |
| Logo/cover | Tổ chức, T1 File Service giữ bytes/binding/scan | Đại diện profile đủ quyền | Đại diện qua publication/release | Đúng root, sanitized bytes CLEAN, final sha/size, không ảnh giấy tờ |
| Summary/description/conditions | Đại diện, T5 profile owner | Đại diện hiện hành | Đại diện, theo audience | Plain text; không xem tự khai thành đã xác minh; không tự lấy PII |
| Sector/location/time/work/mentor/expectedPlaces | Tổ chức và mapping chuẩn theo owner | Đại diện | Đại diện theo projection | Mapping namespace; expectedPlaces là dự kiến, không capacity T5 |
| Contacts/website | Tổ chức chủ động nhập | Đại diện có quyền công bố | EMAIL/PHONE chỉ full theo lựa chọn; website tổ chức có nhóm release sớm riêng | Không lấy user.email/phone, không liên hệ riêng mặc định |
| LegalName/type/status/activation signal | T1 quyết định và identity records | Workflow vòng đời có authority | Profile chỉ chiếu field được phép | Editor marketing không đổi pháp danh; không lộ người duyệt/giấy tờ |
| School verification | T5 theo cặp school–enterprise | Actor đúng school scope | Projection theo quyền và policy | Không dùng chấp thuận Trường A cho Trường B |
| Activity/metrics | T5/T3 source events/records đủ định nghĩa | Không cho người dùng sửa số | Release/policy theo nhóm, có consent khi cần | Không đếm request thành hợp tác hoặc approval thành hoàn thành |
| AI suggestions | Tính năng tùy chọn sau, input được phép | Người dùng xem/sửa/áp dụng | Đại diện vẫn publish chủ động | Không thành tích/badge tự sinh, không tự lưu/publish; không đổi AI matching |

## 2 Allowlist theo audience

| Field/nhóm | EMAIL_VERIFIED_DISCOVERY | VERIFIED_PARTNER | Owner/reviewer |
| --- | --- | --- | --- |
| LegalName, type, organizationId dùng định tuyến | Có khi target eligible | Có | Theo quyền |
| Current platform status, nhãn phạm vi, sourceMode | Nhãn tối thiểu, không raw proof | Có projection được phép | Có chi tiết theo purpose |
| Summary, sectors, locations, periods, workItems, mentorSupport | Có từ released publication | Có từ current publication | Draft và history theo quyền |
| Conditions plain text≤3000 | Có nếu xác nhận bản chiếu sớm chứa field này | Có | Có |
| Description đầy đủ≤5000 | Có nếu nằm trong bản giới thiệu được đồng ý chia sẻ; không khóa thành teaser | Có | Có |
| Logo/cover | Chỉ ảnh current released snapshot | Chỉ ảnh current visible publication | Draft/historical đúng quyền |
| Website tổ chức HTTPS | Tùy chọn release riêng, mở chủ động; không fetch/crawl | Theo lựa chọn công bố | Owner xác nhận đúng kênh tổ chức, không tự lấy từ dữ liệu riêng |
| expectedPlaces | Tùy chọn release riêng; nhãn “Dự kiến · tổ chức tự khai”, không chỉ tiêu đã duyệt | Cùng giới hạn/nhãn | Không lấy số sinh viên/Placement thực làm số chỗ dự kiến |
| Contacts EMAIL/PHONE | Không trong delta hiện tại | Chỉ tổ chức chủ động công bố và có quyền | Không lấy từ user/đại diện hoặc giấy tờ |
| Person identity, reviewer notes, raw tax/file evidence, proof tokens | Không | Không | Chỉ purpose-specific endpoint; không ghép vào profile |
| Pair relation/Cooperation links | Không | Chỉ workspace được phép | Không global bypass |
| Activity count/timeline | Chỉ khi metric/nguồn/privacy cho phép audience sớm và có release hoạt động riêng | Chỉ nguồn/definition/privacy/release tương ứng | Owner không tự sửa số hoặc thay asOf |
| Tên/logo đối tác trong lịch sử | Không suy quyền từ release hồ sơ; cần permission/consent nguồn cho đúng audience | Cũng cần quyền/căn cứ riêng | Không ép công khai quan hệ để có hồ sơ hấp dẫn |
| Student/roster/matching/Placement PII | Không | Không qua directory | Quyền nghiệp vụ riêng không được mở từ profile |

Đây là allowlist tường minh; thêm field mới mặc định không vào DISCOVERY. Nhóm hồ sơ chính gồm ảnh/summary/description/ngành/địa phương/thời gian/công việc/điều kiện/hướng dẫn; website, số chỗ dự kiến và activity có lựa chọn tách biệt. Audience rộng và toàn bộ field được preview trước khi đồng ý; không tự bổ sung các nhóm tùy chọn từ release cũ. Nội dung tự do có hướng dẫn không ghi dữ liệu cá nhân hoặc tài liệu mật; publisher xác nhận quyền công bố. Validation/scan không chứng minh hệ thống hiểu và phát hiện mọi PII trong văn bản. Có lối phản ánh theo scope; không auto công khai cáo buộc.

## 3 Publication, release và người đại diện

Một organization có draft và current publication theo nền. Release audience là quyết định riêng gắn đúng snapshot/projection/policy; không có audience bằng nhãn client. Bản chiếu có projectionVersion và dữ liệu nguồn được chiếu tại read. LegalName/status/current restrictions luôn kiểm T1; profile không được giữ badge hết hiệu lực vì snapshot cũ.

Tắt DISCOVERY thu hồi release sớm ở request tiếp theo; full publication không đổi. Gỡ tất cả tắt cả hai audience. Nếu identity người xem mất proof/account scope thì deny người đó. Quản lý, nhận đề nghị và hiển thị là ba predicate độc lập: mất mandate chặn actor; không current receiver thì tạm ngừng nhận; publication/release tạo hợp lệ vẫn được đọc nếu org/content/release/file policy còn đạt. Không còn primary không tự ẩn, không có thời hạn tự gia hạn quyền hoặc grace period. Đại diện mới có quyền quản lý bản hiện hành, không buộc republish để tiếp tục hiển thị bản vốn chưa bị gỡ. Unpublish/withdraw/suspension/hạn chế nội dung có thẩm quyền mới ảnh hưởng visibility theo scope; không giữ signal mandate đã hết hiệu lực bằng snapshot cũ. Media theo visibility của chính publication/release, không theo việc người đã upload còn mandate.

Lưu các release/revocation/actor/policy/version/projection hash trong history theo retention nền; không sao chép toàn văn self-declared hoặc PII vào audit chung. Không tự đặt thêm thời hạn xóa dữ liệu khác contract; trước implementation phải map retention của từng record mới sang policy đã chốt. Chỉ mở rộng retention nếu có quyết định riêng.

## 4 Từ điển chỉ số ứng viên

Không metric nào dưới đây được bật tính số chỉ nhờ tài liệu này. Owner port phải có source/state/coverage và kiểm privacy trước khi triển khai từng metric. Có chỗ trong UX cho mọi state ngay từ đầu.

| Chỉ số ứng viên | Định nghĩa đề xuất | Nguồn đủ điều kiện | Không được suy | Trạng thái triển khai đề xuất |
| --- | --- | --- | --- | --- |
| platformActivatedSince | Thời điểm quyết định lần đầu chuyển organization tới VERIFIED được chứng minh bằng record/event bất biến; hiển thị ngày, không số năm kinh nghiệm | T1 lifecycle event/decision khớp orgId, effectiveAt; nguồn lịch sử đủ coverage | created_at/importedAt không mặc nhiên là verifiedAt; restore không reset ngày đầu | Đặc tả port trước, thiếu nguồn thì SOURCE_INCOMPLETE |
| distinctCooperationPartners | COUNT DISTINCT counterpartOrgId trong tập Cooperation đạt điều kiện định nghĩa đã chốt, kỳ thời gian xác định và quan hệ được phép công bố | T5 Cooperation owner và visibility cho cặp; definitionVersion | Request ACCEPTED, enterprise verification, invitation không phải Cooperation; APPROVED không là “đã thực hiện” | OPEN: chọn ý nghĩa “có hợp tác được duyệt” hay “đã có hoạt động thực tế”; chưa code |
| completedActivities | Đếm đơn vị hoạt động có terminal completion event theo một definitionVersion; định nghĩa dedup/reversal/cancel rõ | T3/T5 thống nhất owner và completion source, coverage/watermark | Không đếm Cooperation APPROVED hoặc ngày hết publication thành hoàn thành; không gom Placement thành đợt tùy tiện | DEFERRED_NO_AUTHORITATIVE_DEFINITION |
| activeActivities | Đếm đơn vị đã thực sự bắt đầu, chưa kết thúc, thuộc khoảng hiệu lực theo source definition | Owner của đơn vị hoạt động và server effective time | DRAFT/SUBMITTED/APPROVED chưa chứng minh bắt đầu; lịch tự khai không là hoạt động thực tế | DEFERRED_NO_AUTHORITATIVE_DEFINITION |
| recordedActivityTimeline | Các event allowlist có ý nghĩa nghiệp vụ, stable eventId/sourceVersion/effectiveAt; chỉ item được quyền công bố | Owner ports kiểm từng event/cặp, nguồn tên được phép | Audit kỹ thuật đăng nhập/email/update không là thành tích; không đổ toàn audit lên profile | Định nghĩa event allowlist và consent trước, chưa adapter |

Default lineage đang có Cooperation state DRAFT/SUBMITTED/NEEDS_CHANGES/APPROVED/REJECTED/CANCELLED trong V24; không có state “hoàn thành đợt” ở enum này. Nếu có nguồn hoàn thành thuộc T3/nguồn khác thì phải truy vết riêng; không thêm state/đếm giả để làm dashboard đẹp.

Mỗi phép đếm cần định nghĩa khoảng thời gian, timezone nghiệp vụ Asia/Ho_Chi_Minh, unique key, inclusion/exclusion, hủy/correction, coverage lịch sử và xử lý event trễ. Tính trên record/event authoritative, idempotent bằng source eventId+version; không gia tăng mù từ số notification. Rebuild cho cùng source watermark cho kết quả xác định. Đổi định nghĩa tạo version mới, không diễn giải lại số đã công bố mà mất nguồn.

## 5 Hợp đồng dữ liệu hoạt động đề xuất

Một mục dữ liệu gồm metricKey, definitionVersion, state, value nullable, unit, periodStart/End nếu có, asOf nguồn, coverage, sourceWatermark/version, visibilityPolicyVersion và release reference. Public projection chỉ giữ thông tin nguồn được phép; internal source IDs, consent IDs và ledger không ra client.

| State | value | Nghĩa |
| --- | --- | --- |
| AVAILABLE | Số hoặc item đúng schema | Đủ nguồn/coverage/visibility và có dữ liệu |
| NO_RECORDED_ACTIVITY |0 hoặc mảng rỗng chỉ khi definition cho phép | Đã kiểm đủ nguồn của phạm vi đã nêu, kết quả thực sự rỗng |
| SOURCE_INCOMPLETE |null | Thiếu event lịch sử hoặc chưa có adapter/definition được duyệt |
| NOT_PUBLISHED / WITHHELD |null | Không phát hành dữ liệu cho audience, không lộ số bị giữ lại |
| TEMPORARILY_UNAVAILABLE |null | Nguồn lỗi; không cập nhật asOf giả |
| STALE |null hoặc giá trị có asOf khi policy riêng cho phép | Quá thời gian cập nhật của metric cụ thể |

Đây là schema ý tưởng, cần oneOf ràng buộc state/value và source-qualified port trước code. Field `hasHistory=true` cũng có thể tiết lộ thông tin private nên không dùng cờ này để phân biệt bí mật trong public projection. Owner có thể thấy nguyên nhân rộng hơn nếu có purpose, nhưng không tự được xem dữ liệu đối tác/sinh viên.

## 6 Quyền công bố và privacy

Nội dung tự khai do tổ chức chịu trách nhiệm về quyền công bố. Legal signals do T1 quyết định và chiếu đúng giới hạn. Metric/timeline không mặc nhiên được công bố chỉ vì tổ chức cho phép hiển thị profile. Tên/logo đối tác và câu chuyện hoạt động có thể cần đồng ý của cả hai bên; release của một bên không thay phần còn lại.

Đề xuất chỉ thiết kế chỉ số ở mức tổ chức, không student metrics. Có source/metric được phép cho full audience không mặc nhiên đủ cho audience email-proof rộng hơn. Cần đánh giá và release riêng trước khi mở sớm. Nếu phép đếm hoặc bộ lọc có thể suy ra nhóm sinh viên nhỏ, cần privacy owner và release protocol hiện hành của contract; không dùng một ngưỡng k hoặc làm tròn chung để tự hợp thức hóa mọi metric. Consent/share phục vụ Placement không tự cấp quyền marketing/directory. Cả count không tên vẫn cần kiểm suy diễn và differencing.

Opt-out hoạt động không sửa business event, Cooperation hoặc audit. Query ngoài scope không thấy số tồn tại/bị ẩn, lý do tranh chấp hoặc partner name. Thu hồi release/consent làm read model không còn được phục vụ ở request tiếp theo; cache projection không vượt policy hiện hành. Lưu số liệu cũ trong publication cũng phải kiểm quyền khi đọc, không trở thành cách giữ dữ liệu đã bị rút quyền.

## 7 Độ mới và chống hiểu sai

asOf là thời điểm nguồn được tổng hợp tới, khác publishedAt, checkedAt và thời điểm browser tải trang. Chưa có source timestamp thì không lấy thời gian request thay thế. Source unavailable không tạo NO_RECORDED_ACTIVITY. Tổ chức lâu năm nhưng legacy thiếu nguồn dùng SOURCE_INCOMPLETE; tổ chức mới có event hợp lệ vẫn có thể có AVAILABLE. Không dùng tuổi đời/độ đầy đủ để xếp hạng mặc định.

AI là backlog OUT_OF_CURRENT_DELTA cùng lưu đối tác quan tâm; không thêm API, provider call, dữ liệu hoặc nút tác vụ thật trong lượt3/4 khi chưa chốt contract riêng. Nếu làm sau này, gợi ý chỉ từ input cho phép, cần người áp dụng, không đọc raw giấy tờ/PII hoặc tạo thành tích. Không thay renderer/model hoặc kết quả lab hiện có trong công việc danh bạ.

## 8 Trách nhiệm trong luồng mời công bố

Admin có purpose lập danh sách mời từ metadata tổ chức và current authority được phép, không có quyền thay tổ chức opt-in. T1 xác định người nhận hiện có quyền; mail/in-app dùng thông báo và outbox có quota, retry, dedup theo campaign+org+audience. T5 giữ draft/publication/release; callback “đã đọc lời mời” không thành đồng ý. Người nhận chọn nhóm dữ liệu và audience thực tế, có thể từ chối hoặc bỏ qua. Campaign opt-out không tự unpublish hồ sơ đã phát hành. Không có current manager thì recovery theo nền, không gửi giấy tờ hoặc gán quyền cho người cũ. Mọi thông báo trong tài liệu là thiết kế, chưa có tin nhắn được gửi bởi công việc này.
