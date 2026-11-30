# Dữ liệu và ràng buộc lưu trữ

DDL mục tiêu ở [schema.contract.sql](schema.contract.sql); hình dạng JSON ở [schemas.json](schemas.json). Dùng type/collation tương thích với bảng owner thực tế khi viết migration. Các FK không xóa cascade history. Không chạy DDL này để thay migration có sẵn.

| Nhóm bảng | Owner và dữ liệu | Ràng buộc phải thực hiện trong service |
| --- | --- | --- |
| network_policies | T1/T5, JSON rules/hash bất biến theo version | Không sửa policy đang có snapshot tham chiếu; policy operational cần cấu hình nguồn/quyền vận hành đúng môi trường |
| partner_profiles | T5, một root/org, draft JSON, CAS draft_version, publication_sequence và current pointer | create version1/draft=null; save tăng version; publish/unpublish cũng tăng draft_version để chặn race; publication_sequence chỉ tăng, không tái dùng số sau unpublish |
| partner_publications và files | T5 snapshot nội dung tự khai/pháp danh-version đã xem; T1 file references theo slot | Immutable; một logo và một cover, file không trùng slot; pointer cùng profile; current name/status luôn đọc lại nguồn T1; media root=profileId |
| network_connection_pairs | T5, mutex cặp school/enterprise, latest_request_id và declined_at | School phải UNIVERSITY, enterprise phải ENTERPRISE; latest thuộc đúng cặp; null slot tạo dưới unique fence trước khóa; last declined giữ qua các request về sau để không né cooldown |
| network_connections | T5 request state/version/policy/deadline/sender/receiver | Sender/receiver đúng hai org; unique open_school/open_enterprise phủ PENDING/NEEDS_INFORMATION/ACCEPTED; expires_at không sửa; accepted không expire |
| connection_submissions/history | T5 snapshot theo submission_no và event sequence | Event tham chiếu đúng snapshot; append; lịch sử không tự mở profile ẩn; chỉ reason/projection bên nhận được phép |
| sender_fences/send_events | T5 shared rolling quota | Khóa sender fence trước COUNT và INSERT sự kiện mới; request và event cùng TX; chỉ request đã commit tính quota; actor nhiều phiên/instance vẫn cùng fence |
| network_check_contexts | T1 application hoặc T5 verification, input snapshot/version/fingerprint/policy | Đúng một FK; application SUBMISSION phải tồn tại đúng submission_no; DRAFT không là submitted evidence; verification dùng đúng submitted snapshot. Unique hiện có không thay kiểm owner |
| check_jobs/attempts/results | Owner context, nhiều generation, lease/attemptCount và kết quả nguồn | Một generation current/context; start attempt append trước I/O; finish append result một lần bằng lease token current; crash attempt có lỗi lease-expired, không ghi đè result đã hoàn tất |
| network_legacy_check_snapshots | T5, một snapshot/V45 check ID, result đã lọc và provenance/timestamp có thật | Unique source mapping cho backfill idempotent; LEGACY_SNAPSHOT không là attempt mới, không tự gán LIVE hoặc dựng checkedAt/attempt history |
| network_review_cases/entries/files/grants | T1, private draft, người nộp, người xử lý độc lập, entries có visibility, file binding và grant bên liên quan | Exactly one canonical context; assigned reviewer có authority và không lợi ích. Snapshot gửi/giải trình append; requester không đọc internal_note/reporter ngoài projection. Grant hết hạn/thu hồi/current mandate mất hiệu lực đều deny |
| network_emergency_restrictions | T1, exactly one typed target, deny state, review deadline, actor/căn cứ/lift receipt | Không là role hoặc trạng thái pháp lý; current authority ancestors đọc restriction ACTIVE. DueAt cố định24h. Mọi cập nhật version CAS; REVIEWED/OVERDUE không đồng nghĩa LIFTED |
| network_sensitive_decisions/decision_events | T1, typed plan/snapshot/hash, maker/checker/effect receipt | Payload theo action; current authority cả hai; actual target/application/consent versions còn đúng. APPLIED chỉ cùng domain effect. Unique ledger/effect proof chống apply lại; terminal events giữ history |
| network_notifications/outbox | T1 delivery adapter, current recipient, typed destination, dedupe key, lease | Không token hoặc private dossier; cùng dispatcher/mail_dispatch_budget nền. Dedupe reminder theo request+offset, không theo worker run. Email delivery không là business state |

Các bảng users, memberships, organizations, organization_applications, org_application_submissions, organization_mandates, enterprise_verifications, files và T3 submissions là nguồn owner hiện hữu hoặc DDL vòng đời kế thừa. Không tạo bản sao identity/membership/consent/Placement trong network.

Tham chiếu draft file nằm trong JSON đúng schema; lúc gửi/publish, binding immutable được lưu ở bảng quan hệ. File purge phải kiểm cả draft đang sống và mọi immutable reference. Việc người dùng thay file trong draft không unlink nó khỏi publication/submission cũ. T3 giữ `internship_submission_files` và ordinal1..20; serializer reconstruct đúng thứ tự, không dùng fileIds=[] để che bản file bị lỗi.

SQL CHECK chỉ bảo vệ scalar/enum/owner discriminator; type tổ chức, policy scope, file CLEAN, fingerprint, row visibility, canonical payload và quyền không thể chỉ giao cho FK. Current reads phải fail closed nếu thiếu source schema/adapter hoặc dữ liệu tham chiếu bất nhất. Không sửa dữ liệu lỗi bằng tạo giá trị mặc định thành VERIFIED/CLEAN.

Retention operational mặc định không purge. Chỉ activation policy đã được vận hành chốt mới bật cleanup; mọi hold/linked history đều thắng lịch purge. Demo retention kế thừa policy1 cho hồ sơ demo cũ; network không tự áp ngày kết thúc chiến dịch hoặc dựng một thời hạn pháp lý mới.
