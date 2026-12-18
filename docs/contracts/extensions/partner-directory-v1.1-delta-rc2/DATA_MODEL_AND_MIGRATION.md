# Dữ liệu và kế hoạch migration

DDL trong [schema.contract.sql](schema.contract.sql) là **thiết kế mục tiêu**, không nằm thư mục Flyway, không được chạy trong công việc này. Trước implement phải phân số migration còn trống sau lineage đang có; không sửa V24/V29/V45, schema-v46, V47 hoặc checksum cũ. Tên bảng nền partner_profiles/partner_publications trong Contract v1 là thiết kế chưa triển khai, không giả định chúng đã tồn tại trong DB.

## 1 Các record và khóa

| Record | Trách nhiệm và ràng buộc |
| --- | --- |
| partner_profiles, partner_publications, partner_publication_files | Kế thừa root/draft/current publication/snapshot/media. Thêm release_version≥1 làm fence; không bảng profile thứ hai |
| partner_audience_release_sets | Immutable receipt lựa chọn cho đúng profile+publicationVersion+releaseVersion; actor/authorityHash/policy/projection/previewHash/source hash, timestamp |
| partner_audience_release_entries | Một audience trong release set, group/metricKeys/artifact refs; exact JSON schema validation ở service; chỉ current release set + current pub được dùng |
| partner_profile_previews | Receipt private bind actor và source/version/expiry; lưu canonical hashes/selections/reader projection để confirm. Không cấp quyền, không tự publish |
| partner_activity_artifacts | Source artifact có metric/definition/source watermark/coverage/asOf/hash và sanitized value private; immutable, không do owner nhập số |
| partner_publication_campaigns | Campaign purpose/version/state/expiry, operator có authority |
| partner_publication_invitations | Unique campaign+org+audience; state/version/expiry. Không có public email/contact hoặc mandate grant |
| partner_campaign_optouts | Org+campaign+audience từ explicit current manager; không sửa security notifications hoặc release |

Release groups không dùng CSV strings để suy quyền. Tại service kiểm selection duy nhất từng audience, CORE bắt buộc, early chỉ có khi full CORE, metricKeys đi với ACTIVITY và subset registry. DB JSON CHECK không thay semantic validation. Artifact refs phải resolve cùng org/metric/definition/audience quyền, không tin client UUID. current_release_version nằm partner_profiles; release set cũ không bị ghi lại REVOKED bằng update lịch sử. Withdraw tạo set mới giảm scope, audit typed; lịch sử release được suy từ các set/commands hiện có. ReleaseView.revokedAt được chiếu từ sự kiện rút/thay set, không fabricate timestamp.

Preview payload không lưu raw private evidence/student records. Giữ reader projection đúng audience, source refs private chỉ nằm stamps. Không copy full profile vào audit chung. Immutable source artifacts chưa đủ để phục vụ: luôn kiểm current source/release/privacy/expiry ở read. Không có column hasHistory dùng làm oracle ra reader.

## 2 Migration additive

1. **Preflight read-only sau khi được phép implement:** phát hiện clean/base/converged lineage, schema hiện tại, baseline constraints/collation, quyền file adapters và authority. Chưa có kết quả preflight/upgrade runtime ở RC2.
2. Tạo/hoàn thiện bảng profile nền theo contract v1 nếu chưa có, sau đó bảng delta và release_version. Cùng root không import thành profile thứ hai.
3. Org/profile cũ: giữ data/snapshot/hash/current pointer, default không early release. Không tạo profile từ legal docs/email/logo web; không seed proof/mandate/VERIFIED hoặc campaign dispatch.
4. Publication full cũ hợp lệ: khi cần khởi tạo representation release set full, chỉ `LEGACY_FULL_MAPPING`, đúng original pub, giữ nguồn actor/time có chứng cứ; grantTime thiếu thì legacy provenance, không lấy migration time làm consent time. Không phát sinh early entry. Nếu không chứng minh publication full hợp lệ thì giữ private/recovery. Bản thiết kế nguồn network chưa có runtime publication nên đường upgrade này là điều kiện kiểm, không báo đã backfill.
5. Quyền catalog: đăng ký derived SELF eligibility, không tạo role/membership hàng loạt. Grant campaign admin phải tường minh theo đường vận hành có quyền, không auto cấp cho mọi ADMIN. Không đổi ceiling mandate đã niêm phong.
6. Thêm policy/projection ID bất biến mới. Reader mới/campaign dispatch mặc định OFF. Feature activation chỉ sau contract approval, implementation và checks cần thiết; không tự deploy.
7. Sau này chạy clean/upgrade/mixed-lineage/rollback-read/privacy/concurrency thật theo acceptance, giữ log/limitations. Không reset DB hoặc rewrite historical checksums để test pass.

## 3 Fence, idempotency và outbox

Command quản lý cần khóa nguồn authority theo thứ tự nền, org/profile row, current publication/release, file IDs theo thứ tự; writer revoke/restriction phải dùng cùng fence. Preview source stamps được recheck trong TX; không gọi provider/SMTP. New connection dùng pair/quota locks nền và receiver authority fence; source authority thay đổi đồng thời không được qua stale boolean cache. Source unavailable không tự cấp permission.

Operation ledger nền: auth trước replay, key scoped actor+operation+workspace và canonical payload, effect identity bền vững, payload cache24h theo nền. Same key/different payload409; same effect không làm thêm publication/release/quota/email. Audit và outbox atomic với business change, dispatch retry hữu hạn. Campaign outbox có permanent effect identity; retry/multi instance không tạo lời mời mới cho cùng key. Không thêm một hệ thống mail/auth thứ hai.

## 4 Retention và rollback

| Record mới | Map policy hiện hành |
| --- | --- |
| Publication/release sets/entries và command audit | Business/decision history; không auto xóa, hold ưu tiên, production purge DRY_RUN_UNTIL_APPROVED_RETENTION_POLICY |
| Media referenced | Giữ binding theo current/historical purpose; không purge referenced files |
| Activity artifacts | Source-derived business evidence; revoke serving khác xóa source; không auto purge mới |
| Campaign/invitation/optout/outbox | Notification/business history, retry/lease nền; expiry ngừng hiệu lực, không tự xóa record |
| Preview receipt | Hiệu lực15 phút; hết hạn chặn confirm. Không đặt thêm lịch purge production khi retention chưa được duyệt; không lưu thừa private data |
| Shared rate/budget counters | Window vận hành nền, không dùng làm lịch sử công bố; store dùng chung và source time |

Rollback reader/campaign flags OFF, dừng dispatch chưa gửi, giữ release/withdrawal/audit/snapshots/files. Không rollback tới code phục vụ early không kiểm revoke hoặc legacy file bypass; nếu phiên bản cũ chưa hiểu release gates thì reader/media ngoài owner phải OFF trước rollback. Không down migration/drop table/delete history. FULL legacy visibility vẫn phải giữ các withdrawal/takedown đã commit.

## 5 Catalog và grant vận hành

permissions.json liệt kê code/resource/action/role ceilings cho ba capability mạng lưới kế thừa. Migration sau này chỉ đăng ký catalog/role ceiling đúng scope; effective authority còn cần current membership và **đúng code trong current mandate ceiling**. Không UPDATE permission_ceiling_json của mandate cũ, không coi PRIMARY có mọi code mới. Thiếu quyền thì readiness nói rõ và dùng luồng cấp mandate có thẩm quyền/độc lập hiện có, không tự duyệt. Không ảnh hưởng delegation/PII của T2/T3.

`partner:discovery:read` là predicate SELF, không role_permissions row hoặc user grant. `partner:publication-campaign:manage` là code catalog T1/T5 với **không** default role grant; effective gate cần current ADMIN + organization:admin:review + purpose đúng + current ACTIVE row ở partner_campaign_operator_grants. Target DDL bổ sung bảng grant riêng có user/permission/actor/source decision/validity/version; không dùng organization_emergency_grants cho mục đích marketing. Không có API grant mới trong22 operations và không seed grant. Việc cấp/rút grant theo quản trị T1 có thẩm quyền, được audit, không qua màn campaign hoặc profile; công việc này không cấp grant nào.

Actor/purpose/time/version của catalog grant phải recheck trước replay/dispatch. Expired/revoked grant ngừng thao tác operator, không làm mất quyền publisher hoặc release tổ chức độc lập. Nguồn lịch sử release giữ occurred_at (thời điểm command/import được ghi nhận) tách original_granted_at (có thể null legacy). Không gọi import time là thời điểm đồng ý. RC2 thêm constraints version/array/pointer, không dựng dữ liệu lịch sử hoặc sửa bản niêm phong.

Mỗi audience entry có `grant_source_release_version` FK cùng profile trỏ tới release set đã thực sự cấp đồng ý. Confirm publish/replace tạo grant mới cho đúng selections và source=current set; withdraw-only copy source của nhóm còn lại, không dùng occurred_at của lệnh rút làm grantedAt. Service xác minh source cùng publication, audience và superset nhóm được giữ, không tin sourceVersion từ client. ReleaseView.grantedAt/provenance lấy từ **grant source**, không từ set giảm scope hiện hành. Legacy thiếu original_granted_at vẫn null khi rút bớt nhóm; CORE bị rút thì entry biến mất. Không tự chuyển source/release cũ sang publication mới.
