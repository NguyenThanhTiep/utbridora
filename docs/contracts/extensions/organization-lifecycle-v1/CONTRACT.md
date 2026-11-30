# Contract đăng ký và vòng đời tổ chức

Phiên bản 1.0.0 ngày 28 tháng 11 năm 2026. Đây là baseline thiết kế bổ sung theo yêu cầu người dùng, dùng cùng [phụ lục SRS](../../../srs/extensions/ORGANIZATION_LIFECYCLE_SRS_v1.0.md). Chức năng chưa được triển khai; các kết quả kiểm tra bundle không phải kết quả chạy backend, migration hoặc QA.

## 1 Tài liệu có hiệu lực

OpenAPI trong openapi.json và schemas.json quy định tên, kiểu, required, nullable, bound và unknown-field rejection. CONTRACT.md quy định cross-field, quyền và giao dịch; states.json quy định transition, policy.json quy định checklist và giới hạn. schema.contract.sql là DDL mục tiêu để dev lập migration bổ sung; không chạy trực tiếp lên database đang dùng. permissions.csv, audit.csv và errors.csv là registry bổ sung. requirements.json, acceptance.json và traceability.csv nối yêu cầu với kiểm thử.

Phạm vi mới gồm tự đăng ký, hồ sơ xét duyệt, quyền đại diện, trường tạo kỳ đầu tiên, quản lý thành viên, đổi đại diện/identity và đình chỉ/khôi phục. T5 school verification, eligibility, consent và T3 assignments tiếp tục theo baseline. Không thay tên enum Role hoặc cấp business access bằng global ADMIN. T1 VERIFIED và T5 APPROVED tiếp tục độc lập.

Baseline SRS v1.2.4 SHA256 92efaaec4efb66bfe0fa69e5de6a706476f93f58f808575982b9d95662438bd4 và Contract v1.1 SHA256 805b2db30c7a9d4acd76c3d4ed93eeefa149d121a9848f846441294101c68012 giữ nguyên. Phần mở rộng này giải quyết đường vận hành ban đầu còn thiếu, không ghi đè quyền của dữ liệu lịch sử.

## 2 Quy tắc transport và đọc dữ liệu

Browser mutation mới giữ CSRF từ GET /api/v1/auth/csrf. Chỉ registration, resend và accept-token được public theo route/method exact; mọi route khác authenticated và service kiểm quyền riêng. Không permitAll toàn bộ /onboarding hoặc /organization-applications. HTTPS bắt buộc ngoài loopback; cookie hiện hành giữ HttpOnly và SameSite theo cấu hình đã duyệt.

Trường JSON required phải có mặt; nullable dùng null rõ ràng; unknown field, float cho integer, duplicate key và non-finite number bị400. Instant là RFC3339 UTC, ngày là ISO date; server dùng UTC clock. Version 1..9007199254740991. Email LOWER(TRIM); không áp Gmail dot/plus collapsing. Input text trim và Unicode NFC; không biến tên gần giống thành identity key.

List page mặc định0, size25, tối đa100; sort createdAt DESC, id ASC, scope trước count. Tất cả private response Cache-Control private,no-store và X-Content-Type-Options nosniff. Applicant DTO không có reviewChecks/internalNote, không có file storage key, password/securityVersion hoặc token hash. File tải qua API kiểm quyền mỗi request và Range; không public storage URL.

JSON thông thường tối đa64KiB. Riêng PUT academic-catalog tối đa2MiB để chứa tối đa5000 entries; proxy và backend có allowlist exact route cùng giới hạn, không tăng toàn bộ API. Catalog body vượt2MiB trả413 dù từng entry hợp lệ. File upload vẫn qua /api/v1/files theo transport21MiB hiện hành, resource application kiểm thêm10MiB/file. Enum resource mới phải được thêm đồng bộ vào OpenAPI/file parser, policy registry và scanner binding.

Mutation không có secret dùng Idempotency-Key UUID theo C.0, operationId+actor+server scope+payloadHash. Token/password accept và public register/resend không lưu payload vào OperationLedger; dùng challenge/generation, token consume, quota và unique effect riêng. CSRF vẫn bắt buộc ở cả hai nhóm. Token không xuất hiện trong path, query, response echo hoặc audit; link email mang fragment và frontend xóa khỏi URL sau khi đọc, Referrer-Policy no-referrer.

## 3 Identity và đăng ký email

POST onboarding/registrations chỉ nhận email. Mọi nhánh hợp lệ schema trả202 cùng Message và acceptedAt; không trả có hay chưa có account/challenge. Nếu email mới, gửi challenge ORG_EMAIL_VERIFY. Không tạo user hoặc giữ plaintext/hash password từ form đăng ký vì password chỉ được nhập ở accept.

Accept token mới nhận displayName và newPassword bắt buộc non-null; PasswordPolicy hiện hành cũng phải đạt ngoài bound schema. Token hợp lệ tạo user ACTIVE, email proof và claim activation nguyên tử; membership rỗng. Không auto-login. Trả Message và chuyển giao diện sang đăng nhập.

Nếu email đã có user ACTIVE, public register không tạo user/token kích hoạt hay đổi credential; email thông báo chỉ hướng dẫn đăng nhập. Sau đăng nhập, GET onboarding/status cho biết có proof onboarding hay chưa. POST onboarding/email-verifications/start lấy email và userId từ principal, tạo challenge proof cho chính identity đó. Accept proof cần đúng session/user hiện hành, displayName và newPassword đều null; không thay credential hoặc trạng thái user. Legacy users và tài khoản fixture không tự được đánh dấu đã xác thực email bởi migration.

Nếu email có pending ROSTER/MENTOR/LEGACY invitation hoặc user bị SUSPENDED/DEACTIVATED/PENDING_ACTIVATION ngoài đúng claim mới thì không takeover; response công khai vẫn202. Người dùng dùng luồng invitation/recovery hiện hữu; admin giải quyết identity conflict theo policy. Không dùng đăng ký tổ chức để làm chức năng reset.

## 4 Token claim và mail adapter

Giữ invitation_claims làm email mutex chung. Thêm context_kind ORG_REG và ORG_MEMBER vào CHECK hiện có, không đổi ROSTER/MENTOR/LEGACY. Claims pending mới có org_application context riêng; ORG_MEMBER có organization invitation FK riêng, không dùng mentor_invitation_refs. Extend token Purpose với ORG_EMAIL_VERIFY và ORG_MEMBER_INVITE. Token vẫn ở one_time_tokens; không có token store thứ hai.

Đối với registration email mới: khóa GLOBAL_ADMIN trước nếu đường gọi admin yêu cầu, sau đó claim(email) trước users như baseline. Chỉ giữ chỗ ORG_REG khi không có pending context khác. Current token, generation và claim proof được cập nhật atomic. Extend generated current_invitation_claim_id để UNIQUE current token bao phủ cả INVITATION, ORG_EMAIL_VERIFY và ORG_MEMBER_INVITE khi chưa consumed/revoked. Rotation revoke token cũ trước insert mới. Không tạo generated expression dùng NOW.

Proof cho existing ACTIVE user không đổi context, owner hoặc binding lịch sử của claim đã activated. Challenge riêng giữ expectedUserId, tokenId và proof purpose, dưới cùng email mutex; không đụng current pending invitation của context khác. Chỉ chấp nhận proof bằng đúng current user/session. Mọi dispatcher/token handler phải switch exact purpose/context và DENY unknown; không để ORG token rơi vào nhánh legacy invitation hoặc Mentor callback.

Token 32 random bytes base64url không padding, chỉ SHA256 ở DB. TTL48h; một current generation/purpose/recipient; resend cooldown300s, tối đa3 manual resend trong rolling86400s. Register5/IP/giờ, recipient3/24h, token accept10/IP/phút; counters dùng shared store, 429 kèm Retry-After. Registry policy là kỹ thuật cho release này, không được UI tự lựa chọn. Ưu tiên lỗi token: unknown422 → consumed409 → revoked/obsolete409 → expired422 → current-context/account409. Thời hạn so sánh now>=expiresAt.

Token mail dùng activation_mail_outbox qua adapter theo purpose, cùng encrypted payload/cipher và mail_dispatch_budget hiện hành. Bổ sung notification outbox cho thư không có token, dùng chung dispatcher, retry/lease/budget và SMTP transport; không tạo token giả chỉ để gửi thông báo quyết định. Retry tối đa4 lần gửi, backoff60/300/1800s, lease60s; crash sau SMTP ACK có thể gửi lặp, không tuyên bố exactly-once email. Payload bí mật được xóa theo chính sách sau terminal; lease/retry không thay business decision.

## 5 Application và cross field

Notification nomination có thể gửi tới email chưa có identity, payload chỉ có loại yêu cầu và lối vào đăng ký/đăng nhập; không chứa dossier hoặc token cấp quyền. Outbox lưu recipient_email canonical trong phạm vi private, recipient_user_id nullable. GET organization-nominations/me cho nominee đã đăng nhập xem đúng đề nghị gửi tới email của mình. Resend nomination cùng cooldown/quota theo recipient; gửi lại không đổi application hay consent version.

Mọi application cần current ACTIVE identity và onboarding email proof cho email hiện tại. Không cần business membership hoặc org VERIFIED để tạo application. Applicant là owner duy nhất, chưa hỗ trợ chia sẻ draft giữa nhiều user trong release này; thay applicant cần tạo application mới có lineage qua quyết định admin, không sửa owner.

| Purpose | Target | Nominee | Quy tắc |
| --- | --- | --- | --- |
| NEW_ORGANIZATION | null | null | Tạo identity mới; beneficiary=owner |
| JOIN_REPRESENTATIVE | organization tồn tại | null | Owner xin tư cách đại diện; target không có primary mandate còn hiệu lực, hoặc cần recovery được admin đánh giá |
| CHANGE_REPRESENTATIVE | organization tồn tại | nomineeEmail khác owner | Nominee xác thực identity và consent trước submit; active representative hoặc người có bằng chứng độc lập được nộp; admin xét nguồn quyền |
| CHANGE_IDENTITY | organization VERIFIED | null | Owner phải có representative mandate hiện hành; không đổi organizationType |
| RESTORE | organization SUSPENDED | null | Owner có thể là đại diện cũ hoặc người có căn cứ recovery; không đòi mandate còn hiệu lực chỉ để nộp |

Target ID không tự chứng minh quyền. GET onboarding/organizations chỉ liệt kê identity basic đã có active membership hoặc representative history của người dùng, kể cả PENDING/SUSPENDED. Người nộp ngoài quan hệ có thể gửi mã/tên trong data cho admin đối chiếu, không có API lookup identity private theo email/mã. Nếu biết target ID, create vẫn không trả thông tin riêng của target; sai type/scope trả404. Admin bind target thông qua decision đã kiểm identity key, không qua client arbitrary merge. Với external recovery không được biết target ID, cho target=null ở JOIN/CHANGE/RESTORE khi data có key; trường target chỉ được reviewer resolve bằng identity key và giữ version khi quyết định. OpenAPI null cho target là representation của trường hợp này.

nomineeEmail là email người đề nghị đã biết; không có public email→userId lookup. Nominee mới đăng ký và proof email qua cùng onboarding; sau login, GET nomination kiểm email canonical khớp nomineeEmail. POST nomination {accepted,expectedVersion} là consent của nominee, chỉ dữ liệu tối thiểu của application và loại quyền dự kiến. Chưa consent thì nomineeUserId=null ở applicant view; withdrawal consent tăng application version, chặn approval. Không dùng nomination để tự cấp membership.

Nếu consent thực sự thay đổi khi application SUBMITTED, cùng transaction chuyển application về NEEDS_CHANGES với reason NOMINEE_CONSENT_CHANGED và thông báo owner; giữ snapshot cũ. Owner chỉ submit lại khi consent hiện tại đạt, tạo snapshot/version mới. Consent không đổi thì command idempotent không tăng version vô ích. Application terminal không sửa nomination; sau approval việc từ nhiệm/thay người đi workflow representative, không hồi tố sửa consent của snapshot đã duyệt.

previousApplicationId chỉ bản terminal của cùng owner, purpose, type và identity request; không copy decision, file binding hoặc consent sang bản mới. DRAFT/NEEDS_CHANGES sửa ApplicationData; purpose/owner/target đã resolve/nomineeEmail immutable. Đổi các giá trị này phải withdraw và tạo hồ sơ mới.

Submission snapshot chứa data normalized, evidence refs/categories, policyVersion, consent và nominee acceptance version. Checklist policy yêu cầu REGISTRATION và REPRESENTATIVE_AUTHORITY; cùng file không dùng hai category để giả hai bằng chứng. RESTORE thêm RESTORE_REMEDIATION. Contact có thể dùng bằng chứng độc lập khác; website là reference, server không fetch URL do applicant cung cấp. INTERNAL_REFERENCE chỉ dùng dataMode DEMO hoặc tổ chức có căn cứ định danh nội bộ được reviewer ghi rõ, không thay mã pháp lý thật.

## 6 Review và quyết định

Review input gồm checklist, note và resolvedOrganizationId/expectedOrganizationVersion; mỗi code duy nhất, sourceReference không phải chứng nhận giả, checkedAt không ở tương lai và trong30ngày trước approval. Với target=null nhưng purpose cần organization đã tồn tại, reviewer resolve đúng identity từ key/căn cứ, giữ reviewedOrgVersion; không đổi organizationType hoặc data snapshot để bind tùy ý. NEW_ORGANIZATION cả hai trường resolve phải null. Target đã được applicant chọn thì reviewer không đổi sang organization khác; yêu cầu sửa bằng application mới nếu identity thực sự khác. Checklist mới gắn submissionNo hiện hành. REQUEST_INFO yêu cầu missingFields không rỗng và reason ADDITIONAL_INFO_REQUIRED; REJECT cần reason phù hợp và missingFields=[]; APPROVE reason EVIDENCE_ACCEPTED, missingFields=[], checklist bắt buộc PASS và evidence CLEAN hiện tại.

Admin cần organization:admin:review; RESTORE thêm organization:admin:restore; cấp/thay school mandate thêm school:mandate:admin:manage; mandate ENTERPRISE thêm organization:mandate:admin:manage. Các route ADMIN_MANDATE dùng permission theo kind tương ứng. Actor không phải applicant, nominee hoặc beneficiary. Người lập review có thể là người quyết định nếu không thuộc các chủ thể đó; release này không bắt hai reviewer độc lập. Review global không cho truy cập student profile hoặc tệp ngoài application.

Decision phải khớp expectedVersion, submissionNo và expectedOrganizationVersion khi target tồn tại. NEW có target null dùng key-uniqueness fence. Reviewer không tự đổi type/mã/key để né duplicate; application phải bổ sung/submit lại nếu identity input đổi. State/submission version check nằm trong transaction, không chỉ trên UI.

APPROVE NEW/JOIN/CHANGE_REPRESENTATIVE cần mandatePlan, beneficiary identity ACTIVE/proof và consent hiện tại. Mandate validFrom<=serverNow<validUntil; validUntil-validFrom<=365ngày; không phát mandate lịch tương lai ở release này. Enterprise schoolPermissionCeiling/profileFieldCeiling đều []; trường có ceiling subset registry SCHOOL_STAFF, cấm quyền ADMIN/TAX/global. Field list hợp lệ: displayName,studentCode,majorCode,skills,projects,certificates,cv,evidence,email,phone. Có student_profile:school:read trong ceiling thì mask không rỗng; không có thì mask=[]. Ceiling là quyền được ủy quyền, không phải quyền đọc dữ liệu trực tiếp.

CHANGE_IDENTITY/RESTORE APPROVE không có mandatePlan; nếu cần thay người hoặc gia hạn mandate phải application CHANGE_REPRESENTATIVE riêng có nominee consent. Khôi phục không được âm thầm tăng quyền. JOIN không được thay thế primary mandate đang còn hiệu lực; khi có người cũ còn hiệu lực phải dùng CHANGE_REPRESENTATIVE. Mandate ACTIVE nhưng đã hết hạn được chuyển REVOKED với reason EXPIRED khi phát mandate thay thế, giữ lịch sử.

Mọi quyết định REQUEST_INFO hoặc REJECT có mandatePlan=null. Các list code/mask/evidence không lặp; permission ngoài policy/role catalog, code field không biết và nominee acceptance không current đều bị từ chối trước effect. Initial states và transition được phân biệt trong states.json; organization mới chỉ được khởi tạo VERIFIED trong atomic NEW approval, còn admin create legacy tiếp tục tạo PENDING.

APPROVE cùng transaction ghi decision, create/link organization và keys, revoke/create mandate nếu có, membership phù hợp qua T1 service, cập nhật securityVersion các user bị ảnh hưởng, immutable history/audit, notification outbox và effect ledger. Không có worker cấp quyền sau khi application đã APPROVED. Mọi lỗi rollback toàn bộ; SMTP độc lập sau commit.

## 7 Đại diện và member management

Một primary mandate mỗi organization; kind SCHOOL_PRIMARY hoặc ENTERPRISE_PRIMARY phải khớp type. Trạng thái ACTIVE/REVOKED; effective là state ACTIVE, validFrom<=now<validUntil, subject account ACTIVE, membership active và org VERIFIED. Root mandate không phụ thuộc reviewer account sống mãi: grantor authority được lưu bằng quyết định đã audit, không mất hiệu lực chỉ vì admin xét duyệt nghỉ việc. Revoke/replace mandate hoặc subject mất membership mới chặn descendants theo chain.

organization:members:manage cần representative mandate, không role catalog đơn lẻ. UNIVERSITY chỉ mời SCHOOL_STAFF, ENTERPRISE chỉ mời ENTERPRISE; không mời ADMIN/STUDENT. Thu hồi membership primary hiện hành bị409; muốn thay primary dùng application. Membership cùng role/org không tạo trùng; invitation ACCEPTED không phát lại credential. Revoke member cũng vô hiệu authority phụ thuộc theo owner ports, không xóa dữ liệu hoặc tài khoản.

ACTIVE invitee xem danh sách lời mời của chính mình sau login và accept bằng session, token=null, displayName/newPassword=null. Người chưa có account nhận ORG_MEMBER_INVITE; accept tạo identity, email proof và membership atomic. Pending claim khác context trả review-required, không takeover. Token accept kiểm mandate inviter hiện còn hiệu lực, org VERIFIED, role mapping và invitation version/expiry. Inviter mandate bị thay/revoke khiến pending invite cũ không accept được; người có mandate mới phải tạo lời mời mới.

Người nhận được decline bằng đúng session/email hoặc bound token/version qua route decline. PENDING→DECLINED terminal, không tạo user hoặc membership; revoke token và ghi notification/audit. Nếu là new-email ORG_MEMBER claim, chỉ release context về LEGACY chưa có token khi claim.org_invitation_id chính là invitation bị decline và chưa có identity/effect khác; giữ generation tăng đơn điệu và token cũ revoked. Không sửa claim ROSTER/MENTOR hoặc claim đã ACTIVATED. Expiry/revoke có cùng quy tắc release claim đúng nguồn để lời mời bị từ chối/hết hạn không khóa đăng ký email vĩnh viễn. Decline là secret-token command khi có token, không lưu secret vào OperationLedger.

Existing active user có nhiều role/org giữ đúng identity. UI thêm explicit workspace selector từ current grants; gửi scope chỉ là selector để server đối chiếu. Không dựa vào thứ tự membership, không bỏ guard của workspace cũ. Đổi quyền membership cập nhật securityVersion theo T1, không tự đăng nhập hay giữ quyền cache.

## 8 School mandate và root delegation

Gia hạn hoặc thay representative tạo application có consent mới và quyết định mới. Không có API PATCH cho phép sửa mandate ACTIVE trực tiếp để vượt history. Giới hạn delegation là giao của policy.schoolDelegableCeiling, role catalog hiện hành và mandate ceiling đã duyệt. Root_kind=LEGACY giữ nguyên guard lịch sử kể cả root có decisionRef cũ không bắt đầu DEMO-; chỉ root tạo mới qua mandate dùng MANDATE. Root con phải kế thừa đúng rootMandateId của ancestor, không tự trỏ mandate khác để tránh revoke.

School mandate cần các khả năng thiết lập school:term:manage, school:catalog:manage, school:delegation:root_issue và organization:members:manage. Chúng là capability ở org scope, không nằm trong business delegation theo term. Role ceiling được migration cấp, authority mới phải được guard kiểm tách biệt.

Root delegation được issue cho SCHOOL_STAFF khác actor, term đúng school và ACTIVE; permissionCodes/mask là subset mandate ceiling và role catalog. validFrom>=mandate.validFrom, validUntil<=mandate.validUntil và end-exclusive term end boundary 00:00 Asia/Ho_Chi_Minh ngày sau endDate chuyển UTC. Thời hạn phải còn hiệu lực. T1 lưu rootKind=MANDATE và rootMandateId; legacy rootKind=DEMO giữ policy DEMO- và proof cũ. Không reinterpret mọi root parent_id=null là mandate mới.

CurrentAssignment kiểm org, user, membership, time, root discriminator, mandate và ancestor chain ở mỗi request. Revoke root mandate chặn delegation và T3 confirmation/HR/Mentor descendants ngay request sau; cache/worker phải revalidate authoritative port. Quyền root issue không cho self grant; người phụ trách muốn trực tiếp làm cán bộ nghiệp vụ phải được một người có authority độc lập cấp, không dùng root manager để vượt nguyên tắc này.

T3 handover lịch sử và read-only terminal case tiếp tục theo baseline; revoke chain không cấp quyền lịch sử ngoài policy. Quyền đọc PII vẫn qua field/time/purpose/consent và ProfileAccessDecision, không chỉ nhờ mandate còn hiệu lực.

## 9 Term và catalog

T5 tạo term DRAFT, code unique school, startDate<endDate, school VERIFIED và school mandate hiện hành. Sửa chỉ DRAFT, school owner immutable. ACTIVE cần date hợp lệ, ít nhất một MAJOR ACTIVE và catalog current; không tự tạo sample ngành. Không sửa ngày kỳ ACTIVE hoặc mở lại CLOSED. Mở kỳ kế tiếp tạo term mới; chuyển người học sang kỳ mới qua nghiệp vụ roster/import hiện hữu, không đổi termId dữ liệu cũ.

Close ACTIVE cần mọi Placement/Case terminal, không import PROCESSING/QUEUED/preview còn được confirm, không Cooperation/Proposal/lời mời còn đang mở hoặc reservation hiệu lực. Owner ports trả dependency counts theo phiên bản, không chép bảng T2/T3 để quyết định; lock term và require writers check term ACTIVE through commit để chống race. Counts chỉ cho đúng school mandate, không lộ PII. Các việc đang mở phải xử lý đúng nghiệp vụ trước close.

Catalog T2 initial replace ở DRAFT cần expectedCatalogVersion=null và expectedTermVersion hiện hành. Entry key(kind,code) unique; MAJOR majorCodes=[]; SUBJECT/ORIENTATION majorCodes khác[] và subset MAJOR ACTIVE. Sau ACTIVE, chỉ thêm code hoặc ACTIVE→DEPRECATED; không xóa/đổi name, mapping hoặc nghĩa code đã publish. Mỗi revision snapshot immutable, catalogVersion='academic-'+UUID; old snapshots/readers giữ version. Deprecated code không dùng cho import mới nhưng hồ sơ lịch sử đọc được. Compare/version khi confirm import, matching và Demand hiện hành không được bỏ.

## 10 Identity key và thay đổi

Key namespace SCHOOL_AUTHORITY_CODE chỉ UNIVERSITY, ENTERPRISE_REG_CODE chỉ ENTERPRISE; INTERNAL_REFERENCE phải được review theo policy. Chuẩn hóa code trim,NFC,uppercase ASCII; giữ dấu . _ : / - và số0 đầu; không xóa tùy tiện separator. DB dùng collation binary cho key normalized. Định dạng là điều kiện kỹ thuật; không được gọi là tra cứu tính pháp lý.

Applications khác owner có thể cùng đề nghị một key để tránh giữ chỗ trái phép bằng draft. Chỉ organization_identity_keys đã qua approval giữ UNIQUE(type,namespace,normalizedCode). Một owner/purpose/identity fingerprint có tối đa một attempt DRAFT/SUBMITTED/NEEDS_CHANGES; active-slot hash được server tính lại khi draft identity input đổi. Key conflict approval409 không tạo org thứ hai. Key cũ khi đổi identity giữ alias thuộc cùng org, không cấp lại cho org khác.

Organization type immutable; sai loại cần tổ chức mới và migration nghiệp vụ có thiết kế riêng, không tự chuyển role hoặc dữ liệu. CHANGE_IDENTITY không tự mở rộng tên/mã của một pháp nhân khác lên organization hiện hữu. Admin có trách nhiệm xác định đây là cập nhật cùng identity trong checklist; nếu không chứng minh được thì reject.

## 11 Suspend restore và recovery

Suspend VERIFIED→SUSPENDED cần current org version và organization:admin:suspend, reason/ref. Commit tăng version/history/audit/outbox. API nghiệp vụ và file phụ thuộc organization đọc lại trạng thái; worker không tiếp tục mutation theo quyền chụp trước. Không khóa toàn bộ users vì họ có thể tham gia org khác. Bản đọc tài khoản và onboarding recovery vẫn truy cập theo own capability; không mặc định business historical read khi suspended.

Restore phải qua application và review; không dùng API demo. RESTORE APPROVED chỉ chuyển org status, không gia hạn token/mandate/delegation/consent, không khôi phục revoked membership và không chuyển terminal Case/Placement. Assignment chưa revoked, chưa hết hạn chỉ dùng lại khi mọi guard hiện hành đạt. UI readiness báo thiếu mandate/term/T5 verification sau restore; cần quyết định mới thì đi đúng application/assignment workflow.

Mất toàn bộ primary đại diện không khóa đường recovery: owner mới có email proof nộp JOIN/CHANGE bằng chứng độc lập, admin xét. Không đòi membership/mandate cũ chỉ để nộp recovery, nhưng không trả dữ liệu tổ chức riêng cho requester trước approval. Mandate renewal đi CHANGE_REPRESENTATIVE với nominee có thể là primary hiện tại nếu applicant là người khác có quyền nộp và admin độc lập; không cho subject tự gia hạn bằng owner review. Nội dung renewal không đổi business quyền ngoài requested consent và admin ceiling.

Phân biệt renewal khi mandate còn hiệu lực với recovery sau khi hết hiệu lực: trường hợp đã hết hạn có thể JOIN_REPRESENTATIVE do chính đại diện cũ nộp lại bằng chứng và được admin độc lập duyệt; không tự gia hạn bằng UI mandate. Trường hợp còn hiệu lực dùng CHANGE_REPRESENTATIVE/renewal như trên để tránh hai primary đồng thời.

## 12 Khóa và transaction

Đường admin phải lấy GLOBAL_ADMIN bằng AdministrationGuard trước khóa user/membership như code hiện hành. Đường identity lấy claim trước user. Với lệnh approval kết hợp, thứ tự là GLOBAL_ADMIN → email claims canonical tăng dần → affected users ID tăng dần → organization/key anchor → application → mandate → term/delegation → file bindings → domain effects/audit/outbox. Trước TX chỉ được đọc để lấy tập ID; sau khóa phải re-read và nếu scope thay đổi thì409/retry. Khi organization chưa tồn tại, dùng unique identity-key insert fence trong cùng TX; không phát distributed lock không có expiry/recovery.

Đường applicant application-only khóa own identity rồi application; không giữ application lock khi gọi ngược sang claim/user. Submit kiểm file bằng resource version dưới application lock; scanner không giữ file lock rồi chờ application. FileAccess adapter phải giữ thứ tự compatible này. Đường mandate revoke lấy organization/user/mandate trước descendants, IDs tăng dần; ports dùng cùng transaction manager. Cần chạy actual MySQL race tests; pseudocode thứ tự khóa không chứng minh hết deadlock. Deadlock victim retry toàn lệnh cùng key tối đa3 lần, sau đó503 RETRYABLE_CONFLICT, không trả success từng phần.

C.0 auth trước replay vẫn áp dụng. Secret accepts dùng token consume unique và effect proof; consumed token trả409 TOKEN_ALREADY_USED, không replay body có password. Điều kiện cache24h không thay unique business effect; hết replay response không làm lại command.

## 13 Storage retention và policy

Member resend giữ invitation ID, tăng version/generation và revoke token cũ; không reset password ACTIVE user hoặc tạo membership lần nữa. Chỉ inviter có current mandate cùng nguồn được resend; mandate đã thay thì revoke invitation cũ và tạo mới. GET organization-member-invitations/me cho người nhận ACTIVE dùng session accept mà không cần token.

Applicant chỉ xem notification gửi tới chính mình; reviewer được xem delivery metadata của application theo quyền review, không xem raw SMTP log. Manual retry FAILED notification cần quyền review, expectedVersion, cùng quota recipient và tối đa3 retry cycle; mỗi cycle tối đa4 attempts, giữ org_notification_attempts. Retry không sửa business effect hoặc phát notification cho recipient mới. Không retry khi lease SENDING còn hiệu lực hoặc trạng thái đã SENT/CANCELLED.

policy.json giữ checklist theo type/mode, time bounds, quota và retention. Hai version khởi đầu ORG-DEMO-1 và ORG-OPERATIONAL-1 bất biến. Reviewer không thay policyVersion của snapshot; yêu cầu rebase phải tạo application mới từ terminal hoặc REQUEST_INFO cho owner cập nhật trước submit mới, giữ snapshot trước. Production policy cấu hình phải có policy record/ref của đơn vị vận hành; không dùng nhãn DEMO như legal approval.

Draft/NEEDS_CHANGES90 ngày không hoạt động→EXPIRED; SUBMITTED chỉ admin xử lý, không expire âm thầm. Tệp có immutable snapshot binding được giữ đến retention phù hợp; applicant sửa draft không unlink file khỏi submission cũ. Demo app/file30ngày sau kết thúc đợt, audit90ngày trừ hold. Khi chưa có policy production về retention, cleanup production chỉ dry-run và không purge; đây là cổng vận hành dữ liệu, không phần thiết kế chức năng chưa hoàn tất.

## 14 Owner ports và mã nguồn

| Port mới | Owner và hợp đồng |
| --- | --- |
| OrganizationApplicationAccessPort.requireOwner(actor,applicationId,action) | T1, current owner/proof/state/version; không đòi org VERIFIED |
| OrganizationMandateReadPort.require(actor,orgId,capability,termId?) | T1, trả mandateId/version/validity/ceiling; transaction lock current |
| OrganizationApprovalProvisionPort.apply(actor,applicationId,submissionNo,plan) | T1, chỉ gọi từ approved decision workflow cùng TX; không REST bypass |
| TermManagementPort.create/update/activate/close(actor,command) | T5, mandate qua T1, catalog qua T2, dependencies qua owners |
| AcademicCatalogManagementPort.read/replace(actor,termId,versions,entries) | T2, school mandate, immutable revisions và existing references |
| OrganizationDependencyPort.readCurrent(actor,orgId/termId,purpose) | T2/T3/T5 providers, counts authoritative/versioned; fail-closed503 |
| OrganizationApplicationFilePolicy | T1, resource owner hoặc current admin review; không cần file:upload của role khi own application |

Typed command/response của ports dùng DTO trong schemas và IDs/version, không expose repository. Composition root orchestrates, module T5 không ghi users, T1 không ghi academic entries thay T2. Implementation map và checklist regression ở IMPLEMENTATION.md.

## 15 Tương thích và rollout

Additive migration sau toàn bộ migration hiện hành, phân bổ số riêng lúc code theo quy trình repo. Chạy clean và upgrade cho default lineage và base+legacy/t5. Không sửa checksum migration, baseline snapshots, dataset pack hoặc Plan.xlsx. schema.contract.sql là contract mục tiêu, không installer.

35 organization PENDING giữ ID và dữ liệu; representative đăng nhập, proof email và nộp application target; admin kiểm căn cứ đúng chế độ dữ liệu. Không bulk VERIFIED theo tên có thật. DEMO root lịch sử không tự trở thành mandate operational. Mọi grant mới có decisionRef/lineage; code không mặc định tăng schoolApproved hoặc consent.

Trước deploy có SQL/config/private-file backup và restore rehearsal; schema mới không rollback bằng script DROP bảng đang chứa hồ sơ. Nếu cần quay code cũ, dừng writers mới và giữ schema additive cho rollback tương thích hoặc restore vào stack cô lập đã rehearsal. Local/VPS config được kiểm riêng; không tự deploy VPS trong công việc đặc tả.

Điều kiện release: toàn bộ yêu cầu ORG-01..36 và acceptance cases có evidence, endpoint wire/owner compatibility checks, browser E2E cùng MySQL/scanner/mail sink thật và regression invite/reset/roster/Mentor/file/SD/Placement. Bundle verification chỉ chứng minh cấu trúc tài liệu và tham chiếu nhất quán.
