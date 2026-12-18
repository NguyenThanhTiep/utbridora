# Phụ lục SRS về đăng ký và vòng đời tổ chức

Phiên bản 1.0 ngày 28 tháng 11 năm 2026. Phụ lục bổ sung SRS v1.2.4 theo yêu cầu người dùng về luồng đầy đủ; không xác nhận chức năng đã triển khai hoặc QA nghiệm thu. Phạm vi này được thiết kế để giao phát triển đồng bộ, gồm cả tự đăng ký và phục hồi quyền vận hành.

## 1 Mục tiêu và ranh giới

Đại diện trường và doanh nghiệp tự đăng ký, xác thực email, nộp hồ sơ và được xét duyệt để tổ chức hoạt động trên UTBridora. Trường mới thiết lập kỳ, danh mục và phân công đầu tiên từ giao diện. Doanh nghiệp mới đi tiếp xác minh theo trường và chuỗi Coordinator, HR, Mentor. Vòng đời còn gồm bổ sung, rút, từ chối, thay đại diện, thay identity, đình chỉ, khôi phục và hết hạn authority.

VERIFIED của T1 là trạng thái được kích hoạt vận hành trong UTBridora. Nó không thay school verification APPROVED của T5, không tự schoolApproved sinh viên, không thay consent và không tự cấp quyền đọc PII cho admin. Email xác thực chứng minh kiểm soát hộp thư, không tự chứng minh thẩm quyền đại diện. Sinh viên tiếp tục được trường import/invite; không có self signup STUDENT trong extension này.

## 2 Căn cứ và hiệu lực bổ sung

Baseline SRS v1.2.4 và Contract v1.1 giữ nguyên nội dung/hash. Phụ lục này bổ sung chi tiết cho AZ-08, R05/G05, C-14, D-02, POL-03; giữ VER-04/05/06. §6.6 demo verify tiếp tục chỉ dành cho demo; không là đường kích hoạt vận hành thông thường. Root mandate mới mở rộng CP-AUTHZ; root DEMO cũ giữ tương thích. Không thay canonical owner của identity T1, academic T2 hoặc term/verification T5. Khi cùng phạm vi mới, contract organization-lifecycle-v1 cụ thể hóa phụ lục này; phần khác dùng baseline hiện hành. Không áp dụng các thay đổi này thành quyền ngầm cho dữ liệu cũ.

## 3 Tác nhân và luồng chính

PUBLIC đăng ký challenge → xác thực email và identity → APPLICANT lập DRAFT → upload file vào application root → submit snapshot → ADMIN kiểm tra → bổ sung hoặc approve/reject. Approval cho UNIVERSITY tạo SCHOOL_STAFF cùng primary mandate; ENTERPRISE tạo ENTERPRISE cùng representative mandate. Tư cách đại diện mới phải có acceptance của beneficiary trước approval.

SCHOOL_LEAD có mandate tổ chức → tạo term DRAFT → lập catalog → kích hoạt term → cấp root delegation cho cán bộ khác → import roster → sinh viên kích hoạt → cán bộ duyệt eligibility. ENTERPRISE đại diện → mời thành viên → school verification → cooperation/proposal → consent/share → lời mời chấp nhận → Placement → Coordinator/HR/Mentor theo T3.

Tất cả nhánh xử lý phụ trong yêu cầu dưới đây thuộc cùng phạm vi triển khai, không hoãn tự đăng ký, quản lý kỳ đầu tiên hoặc phục hồi sang một release không xác định.

## 4 Yêu cầu chức năng và tiêu chí chấp nhận

### ORG-01 Đăng ký người nộp

Tác nhân: PUBLIC. Owner: T1. Mức: Must.

Email mới chỉ tạo challenge, chưa tạo user, membership hoặc organization. Chấp nhận token kèm tên và mật khẩu mới tạo ACTIVE identity không có business role.

Nghiệm thu: Email chưa xác thực không lập application; sau accept có một identity, không có membership.

### ORG-02 Email đã tồn tại và claim đang chờ

Tác nhân: PUBLIC/SELF. Owner: T1. Mức: Must.

Email canonical là LOWER(TRIM), không bỏ dấu chấm/plus Gmail. ACTIVE identity phải đăng nhập; tài khoản khóa hoặc pending ROSTER/MENTOR/LEGACY không được đăng ký đè.

Nghiệm thu: Response đăng ký chung 202; không đổi password, claim/token mời cũ hoặc membership; race cùng email chỉ một identity.

### ORG-03 Token và gửi lại

Tác nhân: PUBLIC/SELF. Owner: T1. Mức: Must.

ORG_EMAIL_VERIFY và ORG_MEMBER_INVITE là purpose riêng; token 48 giờ, current generation duy nhất, hash SHA-256, entropy 256 bit. Resend 5 phút, tối đa 3 lần/24h/purpose/email.

Nghiệm thu: Token cũ sau rotation bị từ chối; replay accept không tạo hiệu ứng mới; expired/consumed/revoked có lỗi xác định.

### ORG-04 Hồ sơ và loại yêu cầu

Tác nhân: APPLICANT. Owner: T1. Mức: Must.

Owner đã xác thực email tạo NEW_ORGANIZATION, JOIN_REPRESENTATIVE, CHANGE_REPRESENTATIVE, CHANGE_IDENTITY hoặc RESTORE. Không chuyển purpose hoặc owner sau tạo.

Nghiệm thu: Mỗi purpose dùng đúng target/previous/nominee; trường sai schema400; ID ngoài scope404.

### ORG-05 Soạn và gửi hồ sơ

Tác nhân: APPLICANT. Owner: T1. Mức: Must.

DRAFT/NEEDS_CHANGES được sửa; SUBMITTED giữ snapshot bất biến. Submit cần đủ trường, evidence CLEAN đúng binding và consent nhận tư cách/quyền được đề nghị.

Nghiệm thu: Sửa nháp không đổi snapshot đã nộp; submit tăng submissionNo đúng một lần.

### ORG-06 Rút và nộp lại

Tác nhân: APPLICANT. Owner: T1. Mức: Must.

Rút DRAFT/SUBMITTED/NEEDS_CHANGES; APPROVED/REJECTED/WITHDRAWN/EXPIRED bất biến. Nộp lại tạo ID mới có previousApplicationId.

Nghiệm thu: Withdraw với approve chỉ một lệnh thắng; không tái mở bản terminal.

### ORG-07 Chống trùng và identity key

Tác nhân: ADMIN/APPLICANT. Owner: T1. Mức: Must.

Một key (organizationType,namespace,normalizedCode) chỉ thuộc một organization. Tên gần giống chỉ hỗ trợ review; applicant không được tự bind identity người khác.

Nghiệm thu: Hai approval cùng key không tạo hai org; trùng chuyển hồ sơ sang retry purpose đúng, không auto-merge.

### ORG-08 Xem hồ sơ đúng phạm vi

Tác nhân: APPLICANT/ADMIN. Owner: T1. Mức: Must.

Applicant chỉ xem hồ sơ sở hữu và history công bố; reviewer xem qua quyền admin riêng. Không trả reviewer note hoặc check nội bộ trong applicant DTO.

Nghiệm thu: Đổi applicationId/fileId/historyId/replay scope không lấy được dữ liệu người khác.

### ORG-09 Tiêu chí xét duyệt

Tác nhân: ADMIN. Owner: T1. Mức: Must.

PolicyVersion cố định trên application: pháp danh/định danh, liên hệ, căn cứ đại diện, minh chứng theo loại và nguồn kiểm tra. Email hoặc mã hợp lệ định dạng không tự chứng minh quyền đại diện.

Nghiệm thu: Không đủ evidence category hoặc check bắt buộc chưa đạt thì APPROVE422; không có kết quả tra cứu giả.

### ORG-10 Duyệt bổ sung và từ chối

Tác nhân: ADMIN. Owner: T1. Mức: Must.

Chỉ SUBMITTED; expectedVersion/submissionNo; APPROVE, REQUEST_INFO hoặc REJECT. Người nộp/nominee không tự duyệt.

Nghiệm thu: REQUEST_INFO cần missingFields+reason; REJECT cần reason; quyết định gắn đúng snapshot.

### ORG-11 Approval nguyên tử

Tác nhân: ADMIN. Owner: T1. Mức: Must.

Decision, organization, identity key, membership, representative/mandate, history, audit và notification outbox cùng transaction. Không có APPROVED nhưng provisioning chưa xong.

Nghiệm thu: Inject lỗi ở từng bước rollback hết; mail delivery thất bại sau commit không đảo approval.

### ORG-12 Tư cách đại diện ban đầu

Tác nhân: ADMIN/BENEFICIARY. Owner: T1. Mức: Must.

NEW/JOIN beneficiary là owner đã consent. Role chỉ SCHOOL_STAFF cho UNIVERSITY hoặc ENTERPRISE cho ENTERPRISE. Không cấp ADMIN, STUDENT, HR/Mentor bằng approval.

Nghiệm thu: Một membership phù hợp; thay đổi securityVersion buộc phiên cũ đăng nhập lại; không mở PII cho admin.

### ORG-13 Mandate trường không phụ thuộc kỳ

Tác nhân: ADMIN/SCHOOL_LEAD. Owner: T1. Mức: Must.

School mandate gốc có thời hạn, ceiling quyền và field mask, độc lập term; cho thiết lập trường và ủy quyền theo kỳ. Một primary mandate ACTIVE tại một thời điểm/trường.

Nghiệm thu: Trường chưa có term vẫn tạo được term; root hết hạn/revoke khiến descendants mất quyền ngay request sau.

### ORG-14 Phân công theo kỳ

Tác nhân: SCHOOL_LEAD. Owner: T1. Mức: Must.

Delegation được cấp cho người khác theo subset mandate/parent; cùng trường/kỳ; thời hạn con không vượt cha. Cấm tự cấp business delegation.

Nghiệm thu: Vượt ceiling/date/mask, cross-school hoặc self grant bị từ chối; revoke cha chặn cả T3 descendants.

### ORG-15 Kỳ thực tập

Tác nhân: SCHOOL_LEAD. Owner: T5. Mức: Must.

T5 sở hữu DRAFT→ACTIVE→CLOSED; code duy nhất theo trường; startDate<endDate. Chỉ sửa DRAFT; ACTIVE cần danh mục hợp lệ và mandate hiện hành.

Nghiệm thu: Không sửa ngày kỳ ACTIVE; đóng kỳ có dependents nonterminal bị chặn và trả counts không có PII.

### ORG-16 Danh mục học vụ

Tác nhân: SCHOOL_LEAD. Owner: T2. Mức: Must.

T2 quản MAJOR/SUBJECT/ORIENTATION của term DRAFT; replacement atomic versioned, codes unique và subject/orientation chỉ tham chiếu major ACTIVE. ACTIVE term chỉ được thêm/deprecate qua version mới, không đổi nghĩa code đã dùng.

Nghiệm thu: Import cầm catalogVersion cũ bị PREVIEW_STALE; không xóa code đã được hồ sơ/demand tham chiếu.

### ORG-17 Quản lý thành viên

Tác nhân: ORG_REP. Owner: T1. Mức: Must.

Representative mandate cho mời SCHOOL_STAFF/ENTERPRISE đúng tổ chức; acceptance của người nhận trước membership. Không cấp STUDENT qua màn này.

Nghiệm thu: Không đổi role/org trong invite; token cho org SUSPENDED hoặc mandate revoked bị chặn; không đổi credential ACTIVE user.

### ORG-18 Thay người đại diện

Tác nhân: ORG_REP/APPLICANT/ADMIN. Owner: T1. Mức: Must.

Nominee đăng nhập và consent nomination trước SUBMITTED. Approval recheck nominee, revoke mandate cũ và tạo mới atomic; giữ lịch sử, membership cũ chỉ revoke nếu requested và an toàn.

Nghiệm thu: Nominee rút consent trước approval khiến quyết định fail; không để hai primary school mandates; descendants cũ mất quyền.

### ORG-19 Đổi identity tổ chức

Tác nhân: ORG_REP/ADMIN. Owner: T1. Mức: Must.

CHANGE_IDENTITY phải qua xét duyệt; loại tổ chức immutable. Key cũ thành alias đã giữ chỗ cho cùng org, không tái dùng. Đổi type phải tạo tổ chức mới và không tự chuyển dữ liệu.

Nghiệm thu: Key trùng bị chặn; tên mới không đổi owner/history ID; không auto-migrate placement.

### ORG-20 Đình chỉ

Tác nhân: ADMIN. Owner: T1. Mức: Must.

VERIFIED→SUSPENDED có reason/ref/version. Tăng org version; mọi mutation cần org vận hành đọc trạng thái hiện tại; worker không tin quyền cache.

Nghiệm thu: Sau commit request kế bị chặn, user ở org khác vẫn dùng được; profile/file riêng cũng kiểm org/consent theo policy.

### ORG-21 Khôi phục

Tác nhân: APPLICANT/ADMIN. Owner: T1. Mức: Must.

RESTORE có evidence và review; chỉ SUSPENDED→VERIFIED. Không hồi sinh revoked/expired authority, gia hạn consent hoặc mở case terminal.

Nghiệm thu: Chỉ scope còn mọi điều kiện hợp lệ được dùng lại; lịch sử suspend/restore đọc được theo quyền.

### ORG-22 Khả năng phục hồi khi mất người phụ trách

Tác nhân: APPLICANT/ADMIN. Owner: T1. Mức: Must.

Người mới nộp JOIN/CHANGE_REPRESENTATIVE bằng bằng chứng độc lập; không cần quyền của người đã mất hiệu lực để nộp. Admin hai chủ thể độc lập duyệt.

Nghiệm thu: Trường không có mandate còn hiệu lực vẫn có đường recovery; requester không tự giành quyền bằng email.

### ORG-23 File application

Tác nhân: APPLICANT/ADMIN. Owner: T1. Mức: Must.

Resource ORGANIZATION_APPLICATION có owner capability, tách quyền file theo role. PDF/PNG/JPEG, 1..10MiB/file, 1..20 refs khác nhau/submission. Có ít nhất REGISTRATION và REPRESENTATIVE_AUTHORITY.

Nghiệm thu: Identity không role upload đúng root được; file ngoài root, giả MIME, scan chưa CLEAN, file xóa đều không submit/approve.

### ORG-24 Thông báo và lỗi gửi thư

Tác nhân: SYSTEM/SELF. Owner: T1. Mức: Must.

Token mail dùng outbox hiện hữu qua adapter; thông báo không token dùng notification outbox cùng dispatcher/budget. Decision và mail state tách biệt.

Nghiệm thu: Không gửi SMTP trong DB TX; QUEUED không hiển thị SENT; retry có lease, bounded attempts và idempotency.

### ORG-25 Idempotency và concurrency

Tác nhân: SYSTEM. Owner: T1. Mức: Must.

Mutation mới dùng C.0 ledger; auth hiện tại trước replay; UNIQUE/version bảo vệ độc lập cache. Secret token/password không vào payloadHash/replay.

Nghiệm thu: Cùng key/payload một effect; key khác sameVersion một winner; secret endpoints không lưu response/token vào ledger.

### ORG-26 Audit và dữ liệu riêng tư

Tác nhân: SYSTEM/ADMIN. Owner: T1. Mức: Must.

History snapshot và audit tách riêng. Audit chỉ allowlist IDs/version/reason/ref; file content, contact, password/token không vào audit.

Nghiệm thu: Audit lỗi rollback SUCCESS; applicant không đọc note nội bộ; nội dung mail không lọt log.

### ORG-27 Rate limit và CSRF

Tác nhân: PUBLIC/SELF. Owner: T1. Mức: Must.

Giữ CSRF cho browser mutations kể cả register/accept; limit register5/IP/giờ, recipient3/24h và accept10/IP/phút; shared counters nhiều instance.

Nghiệm thu: 429 có Retry-After; generic202 chống dò identity; link token ở fragment, không query/log/referrer.

### ORG-28 Hết hạn và retention

Tác nhân: SYSTEM. Owner: T1. Mức: Must.

Draft/NEEDS_CHANGES không hoạt động90ngày→EXPIRED; không tự expire SUBMITTED. Demo hồ sơ/file giữ30ngày sau kết thúc đợt, audit90ngày; legal hold theo policy vận hành được cấu hình.

Nghiệm thu: Cleanup không xóa file còn binding/history tham chiếu, không xóa evidence đang review; dry-run counts trước purge.

### ORG-29 Quyền sau đăng nhập

Tác nhân: ALL. Owner: T1. Mức: Must.

Me/permissions vẫn trả identity+grants hiện hành; thêm onboarding status/own applications qua API riêng. Account không role có landing riêng; org pending có thông báo nguyên nhân.

Nghiệm thu: Refresh/deep link/back đúng trạng thái; không hiển thị chức năng dựa role do client gửi.

### ORG-30 Nhiều vai trò và tổ chức

Tác nhân: ALL. Owner: T1. Mức: Must.

UI chọn workspace rõ role+org từ grants server; selector không tự cấp quyền. ADMIN đang làm applicant vẫn chịu cấm tự review.

Nghiệm thu: Switch scope xóa cache private; không tự chọn membership đầu tiên; STUDENT không có đường vào PII DN khác.

### ORG-31 Tương thích dữ liệu và contract cũ

Tác nhân: SYSTEM. Owner: T1. Mức: Must.

Giữ hashes baseline, ID và liên kết; additive migration, không fake VERIFIED/CLEAN hoặc schoolApproved. Root DEMO cũ giữ guard cũ; root MANDATE mới có explicit discriminator.

Nghiệm thu: Clean+upgrade lineage tests; dataset2080 và bootstrap admin không bị reset; existing invite/reset/roster/Mentor regression đạt.

### ORG-32 Triển khai đầy đủ và phân biệt chứng cứ

Tác nhân: DEV/QA. Owner: T1. Mức: Must.

Luồng đăng ký tự phục vụ, review, trường, doanh nghiệp, replacement, suspend/restore cùng scope release; contract checks không thay runtime QA.

Nghiệm thu: E2E tạo school và enterprise từ rỗng, file scanner+Mailpit+MySQL thật; không SQL seed quyền/kỳ để vượt điểm nối.

### ORG-33 Policy và amendment

Tác nhân: ADMIN. Owner: T1. Mức: Must.

Policy version bất biến, có hai bộ DEMO/OPERATIONAL. Thay version không đổi application đã gửi; review bổ sung quy định mới phải REQUEST_INFO/rebase có consent rõ.

Nghiệm thu: Không đổi checklist dưới một snapshot để auto-approve; bản DEMO không trở thành xác nhận ngoài đời.

### ORG-34 Thu hồi và hết hạn đại diện

Tác nhân: ADMIN/ORG_REP. Owner: T1. Mức: Must.

Revoke mandate không xóa membership/history, không cho self revoke primary cuối qua màn member; successor qua workflow. Business authority kiểm cả account, membership, org, mandate.

Nghiệm thu: Đại diện bị khóa mất quyền ở request kế; user khác cùng org không được kế thừa mandate ngầm.

### ORG-35 Chấp thuận thành viên đã có account

Tác nhân: MEMBER. Owner: T1. Mức: Must.

ACTIVE invitee đăng nhập accept; người mới dùng purpose ORG_MEMBER_INVITE, password chỉ lúc tạo identity. Đồng ý mời không chấp thuận chức năng khác.

Nghiệm thu: Tài khoản khóa/pending claim khác cần review; không reset password khi nhận membership.

### ORG-36 PII của trường

Tác nhân: SCHOOL_LEAD. Owner: T1. Mức: Must.

Mandate mặc định fieldMask=[]; muốn cấp school profile read phải có mask explicit được admin duyệt và không vượt ceiling. Root không phải quyền đọc trực tiếp.

Nghiệm thu: Root quản lý kỳ không đọc được hồ sơ sinh viên; delegation đọc profile thiếu mask bị422; revoke vẫn chặn download/Range.

## 5 Chất lượng và dữ liệu

Ứng dụng giữ session JDBC, CSRF, password policy, HTTPS trên VPS, private file/scan fail-closed, typed DTO, unknown-field rejection, idempotency và ownership ở backend. Register/resend trả chung202; lỗi có requestId; list áp scope trước count và phân trang. Account không role phải có màn onboarding đầy đủ. Đổi workspace phải xóa state riêng của scope cũ.

Các SLA endpoint hiện hành không tự trở thành số đo của module mới. Bàn giao cần báo cáo thời gian/register, list và approval trong môi trường ghi rõ tài nguyên và số hồ sơ; không tự gán PASS nếu chưa chạy. Mục tiêu thiết kế cho list10000 hồ sơ, page25 là p95 dưới800ms, concurrency10, 20warmup và100measured; approval không bao gồm SMTP/scan network trong DB TX. Đây là tiêu chí mới phải đo, không là benchmark đã đạt.

## 6 Bộ tài liệu triển khai và truy vết

[Contract chuẩn](../../contracts/extensions/organization-lifecycle-v1/CONTRACT.md) quy định API, owner ports, guard, transaction và protocol. Cùng thư mục có openapi.json, schemas.json, schema.contract.sql, permissions.csv, audit.csv, errors.csv, states.json, policy.json, operations.json, examples.json, acceptance.json, traceability.csv và IMPLEMENTATION.md. Các trường được code phải theo schema và quy tắc cross-field; không suy từ mẫu UI.

## 7 Điều kiện nghiệm thu

Tạo trường và doanh nghiệp từ identity chưa có role; scan và email thật trong môi trường thử nghiệm; phê duyệt, cấp mandate, tạo term/catalog và vào luồng thực tập qua API/giao diện, không chèn VERIFIED, root delegation hoặc term bằng SQL. Mọi ca negative, race, failure injection và upgrade trong acceptance.json có runId, commit và evidence riêng. Việc schema checker đạt không đồng nghĩa backend hay QA đã PASS.

Đưa35 tổ chức PENDING hiện có vào hồ sơ target có căn cứ; giữ ID và liên kết. Triển khai migration bổ sung không reset2081 tài khoản local hoặc file volume. Dữ liệu DEMO được ghi nguồn rõ; không gắn nhận định thẩm định thực cho tên/mã tổ chức lấy công khai.
