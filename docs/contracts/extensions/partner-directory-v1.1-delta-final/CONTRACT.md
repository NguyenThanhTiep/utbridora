# Contract danh bạ đối tác — 1.1.0

Bản cuối 1.1.0, ngày 29/11/2026, sẵn sàng phê duyệt chính thức. Người dùng đã đồng ý các điều chỉnh và quy tắc nghiệp vụ RC2; bản này giữ nguyên nội dung kỹ thuật RC2. Trạng thái phê duyệt toàn bộ gói theo [APPROVAL.md](APPROVAL.md), manifest theo [MANIFEST.json](MANIFEST.json). Các điều khoản dưới đây là đặc tả triển khai sau khi Contract được duyệt; chưa phải hành vi ứng dụng đã có. QD-01–07 là căn cứ sản phẩm. Mọi phần không liệt kê trong [overlay](BASELINE_OVERLAY.json) tiếp tục theo network v1 và lifecycle v1.

## 1 Transport và API

Session cookie SESSION hiện hành; mutation dùng CSRF headerName/token từ `/api/v1/auth/csrf`. X-CSRF-TOKEN trong OpenAPI là tên cấu hình hiện tại, client phải lấy tên từ server. Không bearer token mới. JSON tối đa64KiB; File Service giữ21MiB/request, ảnh tối đa2MiB/ảnh PNG/JPEG. Chặn unknown query/body fields, duplicate JSON keys, NaN/Infinity, integer float, UUID không canonical và null sai schema. Chuỗi trim/NFC, giới hạn Unicode code points; HTTPS URL tuyệt đối không userinfo, không backend fetch. UUID/version/date/UTC instant theo nền.

| Nhóm | Route mới | Scope |
| --- | --- | --- |
| Khám phá | GET `/partner-discovery`, `/{organizationId}`, `/references`, `/eligibility` | SELF/SELF_PROOF, không nhận X-Organization-Id |
| Danh bạ full | GET `/partner-directory`, `/{organizationId}` | Current workspace + partner:directory:read |
| Quản lý | GET `.../partner-profile/audiences`; POST `audience-preview`, `publications`, `unpublish-all`; PUT `audience-releases`; POST `audience-releases/withdraw` | Current partner:profile:manage, header/path org trùng |
| Media | GET `/partner-media/{discovery|verified}/{organizationId}/{publicationVersion}/{slot}` | Audience route cố định, current visibility, Range cùng guard |
| Mời tự nguyện | `/admin/partner-publication-campaigns/...`; `.../organizations/{organizationId}/partner-publication-invitations/...` | Operator có explicit purpose/grant; phía tổ chức current manager |

Mọi đường dẫn trên có prefix `/api/v1`. Create root/save draft/upload ảnh giữ API nền, không tạo draft ledger thứ hai. Chi tiết22 operations và request/response ở OpenAPI. Literal `/references` được match trước tham số UUID.

## 2 Ba predicate và quyền hiện hành

`canManageProfile(actor,org)` cần account/membership/org không bị hạn chế tương ứng, tổ chức VERIFIED, mandate hợp lệ với partner:profile:manage. Không suy từ chức danh, người từng upload hoặc người từng publish. Kiểm lại quyền trước replay và khóa nguồn qua commit. Mất mandate chặn mọi save/publish/release/unpublish của actor đó ngay request tiếp theo.

`canReceiveNewConnections(org)` cần org/current publication hợp lệ, acceptingConnections=true, không restriction tương ứng và ít nhất một actor hiện đủ partner:connection:manage qua authority nguồn. Chỉ kiểm khi tạo request mới; actor bên gửi vẫn có guard riêng. Không current receiver → PAUSED; nếu nguồn readiness lỗi → UNAVAILABLE, chặn gửi, không biến lỗi thành có người nhận. Không tiết lộ danh tính/số người/quyết định nội bộ. Đề nghị cũ/expiry/quan hệ/Cooperation/Placement không tự hủy; phản hồi cũ vẫn kiểm authority người thực hiện theo nền. Rút/gỡ profile hoặc tắt tiếp nhận không thay lịch sử đã gửi.

`canViewPublication(viewer,audience,org)` kiểm quyền **viewer**, target VERIFIED, current publication được tạo hợp lệ, current release đúng audience/version/nhóm nếu cần, restriction org/content, asset/signal policy. **Không kiểm target còn primary, current receiver hay mandate của người đã publish chỉ để xem snapshot.** ACCOUNT/MANDATE restriction cá nhân không mặc nhiên là ORG/CONTENT restriction. Suspension/takedown có scope vẫn chặn đúng phạm vi. Restore không phục hồi release đã rút; đại diện mới không phải republish bản hợp lệ chưa bị gỡ.

Nguồn quyền/visibility unavailable: fail closed cho phạm vi không xác minh được; không phục vụ bằng cache stale. Activity source lỗi chỉ hạ activity về state tương ứng, không giấu phần giới thiệu hợp lệ. Media slot bị thu hồi/không CLEAN thì bỏ slot, không phục vụ bytes; không nhất thiết giấu toàn hồ sơ nếu core vẫn hợp lệ. Moderation org/content toàn hồ sơ áp scope lớn hơn.

## 3 Draft, preview và release

Mỗi org một root, một draft, tối đa một current publication; snapshot publication immutable. DraftVersion dùng expectedVersion; releaseVersion là counter riêng khởi tạo1, không là boolean công bố. Mỗi release/publish/unpublish tăng releaseVersion; lưu nháp tăng draftVersion, không sửa bản công bố. PublicationVersion là sequence riêng, không dùng thay draftVersion. Baseline save/publish/version semantics tiếp tục; khi lập trình phải map rõ counter, không tăng ngầm publication sequence bằng save nháp.

Preview nhận source DRAFT hoặc CURRENT_PUBLICATION, expected draft/publication/release/org versions và selections. Mỗi audience tối đa một selection, CORE bắt buộc nếu audience được chọn; VERIFIED_PARTNER bắt buộc để phát hành publication và để chọn EMAIL_VERIFIED_DISCOVERY. Không chọn early nghĩa tắt. WEBSITE/EXPECTED_PLACES/ACTIVITY riêng cho **từng** audience; metricKeys chỉ có khi chọn ACTIVITY. CORE gồm summary/description/sectors/locations/periods/workItems/conditions/mentor/media. EMAIL/PHONE contacts chỉ nằm full projection, do tổ chức chủ động khai và xác nhận quyền công bố. Không copy từ identity.

Preview không ghi publication/release/notification. Server có thể ghi preview receipt private, không phải business release. Receipt bind actor, authorityStamp, source kind/versions, policy/projection version, selections, projection hashes, legal/source/asset stamps, source artifact refs và expiry. Canonical JSON kế thừa quy tắc hash của nền; hash chứa audience và schema version. Không client tự đưa projection làm nguồn. Nháp thiếu summary/description vẫn preview được phần đang soạn; canConfirm=false, missingFields rõ, không publishedAt/publicationVersion giả. Snapshot DRAFT đã đầy đủ cũng không giả đã publish.

Publish dùng receipt source DRAFT; replace release dùng receipt source CURRENT_PUBLICATION, không đổi nội dung draft. Cả hai cần confirmContentRights và confirmAudienceNotice=true. Payload confirmation không chứa selections khác receipt; toàn bộ group set lấy từ receipt server. Receipt không phải token cấp quyền, chỉ actor đã tạo và còn quyền mới confirm.

Trong cùng TX: current actor authority → org/profile fence theo thứ tự thống nhất → kiểm CAS draft/current publication/release/org → kiểm preview hash/expiry/authority/source/file stamps → revalidate final CLEAN sanitized assets → tạo publication nếu publish → tạo release set bất biến/current pointer → audit/operation ledger/outbox. Không network I/O trong TX. Chỉ một winner khi cùng versions; lỗi không thay current publication/release. Preview đã áp effect chỉ replay cùng operation key; key khác với version cũ trả409, không áp lần hai.

Nội dung động có thể bị **thu hẹp** khi legal/asset/source/privacy bị rút; không mở rộng scope từ receipt cũ. Đổi legalName/orgVersion, nội dung draft, source artifact, asset, selections hay policy sau preview → PREVIEW_STALE; hết15 phút → PREVIEW_EXPIRED; cần preview lại. Runtime read legal/status vẫn từ nguồn hiện hành, không giữ badge mandate cũ. Khi legal source thay đổi, chỉ phục vụ trường legal tối thiểu được phép và suppress signal cũ; không tự coi bản marketing là đã được pháp lý xác minh lại.

Publish bản mới không lựa chọn lại early → bản mới chỉ full; release early cũ không được chuyển sang version mới. UI cảnh báo trước confirm. Thêm field/group mới mặc định không nằm projection/release cũ. PUT audience-releases là thay **toàn bộ selections** của current publication, không merge; bỏ early nghĩa rút early. Preview có full+early cùng nội dung snapshot, không âm thầm tạo hai bài giới thiệu khác nhau.

Withdraw endpoint là thao tác chỉ giảm: chọn CORE early → rút toàn bộ early; chọn WEBSITE/EXPECTED_PLACES/ACTIVITY → rút đúng nhóm, không cần preview; CAS vẫn bắt buộc. Full CORE chỉ gỡ qua unpublish-all. Unpublish-all bỏ current pointer và vô hiệu mọi release hiện hành; giữ snapshots lịch sử, không xóa quan hệ. Không gia hạn mandate hoặc tự khôi phục release.

## 4 Reader, list và media

Discovery SELF cần ACTIVE + proof khớp user/email hiện hành + session/current account policy. Không application/membership/mandate/role; sinh viên/Admin cũng đọc đúng projection này khi đủ điều kiện. Email thay đổi làm proof cũ vô hiệu. Application reject/withdraw không tự cấm SELF. Optional intent chỉ UI personalization, không gửi làm proof quyền. Full route không fallback về discovery khi mất workspace authority; client xóa full DOM/cache/object URLs rồi người dùng chủ động chọn khám phá.

SELF discovery không nhận workspace header: nếu client gửi X-Organization-Id vào route này thì400 INVALID_REQUEST, không dùng header đó để nâng quyền. Mode full chỉ được gọi qua route/full guard riêng.

Discovery/full DTO allowlist riêng; không trả owner object rồi ẩn UI. Filters giữ nền: name≤200, organizationType, locationCode, sectorNamespace+sectorCode cùng có/cùng thiếu, date range có thứ tự, acceptingConnections. Mapping ngành phải đúng source namespace; không labels tự do giả mapping. Không website/contact/activity/student filter; không lấy chỉ số làm sort. Page25/max100, tên NFC+ID với collation xác định. Filter **visibility trước** count/facets/page; total chỉ tập audience đủ quyền, không total hidden/unpublished. Không có hồ sơ trong scope → NO_RELEASED_PROFILES; có scope nhưng filter không khớp → NO_FILTER_MATCH. Source failure trả503, không empty200. Paging không hứa snapshot bất biến giữa các request khi nguồn đổi; client refresh khi version thay.

Media URL mới bind audience route + org + publicationVersion + LOGO/COVER. Không storage key hoặc link static volume/CDN public. Mọi GET/metadata/Range, kể cả `/files/{id}/...` cũ, kiểm current publication/release/slot và T1 policy. Chỉ phục vụ sanitized bytes đã CLEAN, final sha/size; không original EXIF/GPS, SVG hoặc HTML. Không theo quyền còn lại của uploader để quyết định directory read. Draft/history vẫn cần owner/purpose guard; link request cũ không mở file đã gỡ. Headers private,no-store, nosniff, Vary Cookie/X-Organization-Id phù hợp route. Range invalid chỉ trả416 sau authorization; invisible404 đồng nhất.

## 5 Lời mời tổ chức cũ

Campaign DRAFT tạo bởi operator có partner:publication-campaign:manage, organization:admin:review và purpose rõ. Activation chỉ cho queue, **không gửi tới mọi org**. Operator chọn tối đa100 candidate/lệnh; queue cần expectedVersion campaign và Idempotency-Key; dedupe campaign+org+audience. Campaign active30 ngày, invitation không vượt campaign expiry; không tự nhắc lại.100 org/operator/rolling86400s dùng shared budget là trần kỹ thuật RC2, không KPI. Nền outbox/quota thấp hơn vẫn áp dụng.

Candidates lấy metadata tổ chức VERIFIED/current manager theo source có quyền. Không public candidate list, không raw evidence/PII, không scrape logo/website. Không manager → NO_CURRENT_MANAGER, đi recovery hiện hữu, không gán quyền/send legacy email. Đã opt-out campaign không queue lại; org có release sớm hợp lệ trả ALREADY_SHARED. Operator không được publish/release thay org.

Queue chỉ tạo invitation/outbox; worker kiểm campaign active/expiry/optout/current org/current manager và kênh notification hiện hành trước dispatch. Resolve recipient từ current authority, không giữ địa chỉ cũ làm quyền. Một outbox logical event/campaign/org/audience, recipient fanout có dedupe từng current user/channel theo nền; không mail cho mọi member. Attempt4, backoff60/300/1800s, lease theo nền; vượt trần không tự tăng budget. Đổi người trước dispatch → resolve lại; không giữ người đã mất quyền. Không thể thu hồi thư đã bàn giao SMTP; mail chỉ chứa lời mời/link đăng nhập, không dữ liệu private hay token cấp quyền. Retry SMTP không được gọi exactly-once.

GET invitation không mutation. POST response VIEW ghi đã xem; LATER ghi DEFERRED, không reminder tự động; DECLINE_CAMPAIGN ghi optout org+campaign+audience. Current manager nào đủ quyền cũng xử lý được sau khi đăng nhập, link không cấp authority. Từ chối/noresponse/expiry không đổi publication/release, kể cả tổ chức đã tự opt-in qua đường khác. Chỉ transaction release hợp lệ mới có thể đánh dấu invitation COMPLETED sau khi ghi release; state đó không là căn cứ authority. Source campaign đã đóng không ngăn người đại diện tự công bố qua profile; nó chỉ ngừng queue/dispatch.

Dashboard ra mắt là metadata operator theo purpose, số thật, asOf thật. Không KPI tối thiểu, không số ẩn ra SELF, không tự publish hồ sơ cũ để lấp trống. Hướng dẫn/mẫu mô phỏng tách khỏi kết quả/count/facets/sort thật. Công việc thiết kế hiện tại không tạo campaign hay gửi bất cứ lời mời nào.

## 6 Metric và lỗi

[Metric Dictionary](METRIC_DICTIONARY.md) là nguồn định nghĩa. Chỉ source đủ, artifact đúng version và release đúng audience mới có value. Rebuild không publish số mới. B3 chỉ UI/state, không cần metric để publish; B4 mới triển khai nguồn đủ gate. Hoạt động/pháp lý tự khai không được biến thành thành tích. Không endpoint chỉnh số hoặc tự AI tạo lịch sử.

Error envelope giữ nền `{errorCode,error,message,requestId,fieldErrors,retryAfterSeconds}`; error là alias cùng giá trị errorCode, requestId UUID, không lộ ID/source/privatecause. RC2 sửa envelope tự tạo của RC1 về đúng nền, không đổi lỗi của endpoint cũ.401 khi thiếu phiên;403 khi thiếu capability/proof;404 khi target vắng/ngoài scope (cùng shape);409 version/preview/policy/state/idempotency;422 input nghiệp vụ hoặc file chưa CLEAN;429 Retry-After số giây≥1 từ shared clock và retryAfterSeconds cùng giá trị;503 nguồn/adapter/budget store bắt buộc lỗi hoặc RETRYABLE_CONFLICT sau tối đa3 retry deadlock theo nền. Các lỗi khác retryAfterSeconds=null. RECEIVER_UNAVAILABLE409 chỉ sau sender được quyền và target đã visible; không dùng endpoint làm oracle tổ chức ẩn. Missing authority adapter không được coi là false rồi trả profile công khai; fail closed.

## 7 Tương thích và bàn giao

Legacy publish vẫn full-only, không nhận early checkbox cũ qua unknown field, không chuyển release sang version mới; unpublish cũ rút mọi audience atomically. Legacy preview không là receipt cấp early. New privacy guards phải bao phủ route cũ và File Service, tránh đường vòng. Không chạy generator niêm phong hoặc sửa checksum migration cũ. Additive migration/feature flags/rollback theo tài liệu riêng.

Contract approval là gate tiếp theo trước code. Sau đó triển khai và báo **lượt3**; dừng trước lượt4 theo yêu cầu người dùng. Khi thực hiện mới chạy kiểm chứng tương ứng và ghi kết quả thực. Bản thiết kế này không cấp quyền deploy hoặc tự đánh dấu QA pass.

## 8 Căn chỉnh cuối trong RC2

**8.1 Trạng thái và filter tiếp nhận.** Chỉ hiển thị “Đang nhận kết nối” và trả connectionAvailability=ACCEPTING khi `canReceiveNewConnections` thực sự đạt đủ org/publication, tùy chọn tiếp nhận, current capable receiver và tính năng kết nối khả dụng. Stored draft.acceptingConnections là ý định của owner, không là trạng thái đối ngoại. Thiếu receiver hoặc owner tắt nhận → PAUSED; chưa có nguồn readiness/tính năng kết nối chưa bật (kể cả ở lượt3 trước lượt4) → UNAVAILABLE. Không trạng thái nào tự ẩn publication hợp lệ.

List/card/detail/filter/facets/count dùng cùng nguồn hiệu lực. Filter acceptingConnections=true chỉ lấy ACCEPTING; false chỉ lấy PAUSED đã xác định. Nếu nguồn readiness cần cho filter lỗi thì503, không trả bộ đếm tưởng như đầy đủ. Query không có filter đó vẫn trả giới thiệu với state UNAVAILABLE. Tính effective state trước filter/count/page, không hậu lọc một trang. Route cũ `/partners` giữ wire shape nhưng data.acceptingConnections là boolean hiệu lực; unknown không bao giờ true. Lệnh tạo luôn kiểm lại trong TX; không hứa rằng trạng thái thấy trước đó bảo đảm sender vượt quota/cặp/grants hoặc race sau đó.

**8.2 Giới hạn đọc và truy vấn.** Giữ60 JSON/metadata reads mỗi userId/rolling60s, share mọi session/instance/mode/workspace và alias cũ trong policy.json. Một request tính một token, không tính mỗi row; metadata chỉ của published partner media. Binary GET/HEAD/Range không trừ JSON budget, tiếp tục File Service policy/transport; không tự tuyên bố có numeric binary-rate limit chưa được chốt. Auth/scope kiểm trước trả dữ liệu; budget source lỗi503;429 có Retry-After. Chi tiết từng operation và so với REVIEW03 ở [SRS_ALIGNMENT](SRS_ALIGNMENT.md).

Giữ page mặc định0,size25/max100, name200, code64, sort tên NFC+ID, unknown/repeated query400, boolean chỉ true/false. Page≤1.000.000 là trần kỹ thuật đã có ở RC1, không giới hạn số đối tác hoặc policy khám phá mới. Dates ISO thực: hai bound thì from<=to, một bound là khoảng mở; profile không khai khoảng không match datefilter; các filter AND. No export bulk hoặc metric-based sorting. Các giới hạn payload64KiB/ảnh2MiB/request upload21MiB giữ nền.

**8.3 Tương thích kỹ thuật.** Idempotency-Key là UUID canonical như network-v1, không string tùy ý128 ký tự. UUID/range/date parsing và giới hạn JSON lexeme vẫn ở transport; JSON Schema coi1.0 là số nguyên theo toán học không thay quy tắc parser từ chối integer dạng float. Endpoint cũ giữ common Error. Overlay dùng operation IDs thật `networkFileMetadata`, `networkFileContent`; Range và implicit HEAD cùng file-content guard, kiểm trước tiết lộ size/Content-Range/416. Không cấp quyền bằng reviewContext tự khai.

File route cũ không có audience query để client tự nâng quyền: với PARTNER_PROFILE/PARTNER_MEDIA, X-Organization-Id hiện diện là ý định workspace tường minh, phải đạt current owner/manager purpose hoặc full reader phù hợp; thất bại không tự rơi xuống SELF. Không header thì chỉ SELF+current proof cho current released publication/media, không draft/history. Ngoại lệ owner poll metadata PENDING vẫn cần current profile manager và exact upload root, không uploader-only, không cho đọc bytes chưa CLEAN. Evidence/submission resources giữ adapter/purpose nền, không áp suy luận audience directory vào chúng.

Reference catalog discovery chỉ chiếu taxonomy/location/mapping đã được phép cho audience sớm; không lộ tên/namespace nội bộ của trường chưa công bố. MAJOR_MAPPING vẫn cần mapping source scope, không trả toàn bộ catalog của một workspace cho SELF. Full references giữ workspace scope nền. Hết trang khi tổng đã lọc>0 trả items[] với emptyReason=null; chỉ total=0 mới có empty reason. Reference/candidate/invitation list dùng NO_RESULTS thay vì nói không có publication.

**8.4 Schema và nguồn lịch sử.** CORE/full audience và unique audience được ràng buộc ngay schema selections; metricKeys không có ACTIVITY bị từ chối. Activity không AVAILABLE không được mang AVAILABLE metric hoặc timeline; NOT_PUBLISHED không có metrics. NO_RECORDED_ACTIVITY chỉ là state thư viện UX, chưa được phát hành cho các metric RC2. Timeline chỉ một dấu mốc activation đủ definitionVersion/asOf/sourceMode/dataMode; không suy lịch sử hay số liệu từ seed/created_at. CHECK/FK hỗ trợ bootstrap nullable pointer và constraints version, không thay kiểm source/canonical hash ở service.

**8.5 Permission catalog.** Hai catalog owner và effective-grant source được map trong permissions.json và [Data model §5](DATA_MODEL_AND_MIGRATION.md#5-catalog-và-grant-vận-hành). ROLE ceiling không là mandate grant. Không mở rộng mandate cũ bằng migration hoặc gán campaign cho mọi ADMIN. SELF discovery là derived entitlement, không seed role. Operator grant không thêm quyền publish thay tổ chức.
