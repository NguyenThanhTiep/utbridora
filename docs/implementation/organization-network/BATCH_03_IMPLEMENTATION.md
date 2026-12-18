# Lượt 3 — triển khai và kiểm chứng tự động

Trạng thái: **IMPLEMENTED_AND_AUTOMATED_CHECKS_PASSED**. Đã hoàn tất phạm vi lượt 3 và dừng trước lượt 4. Chưa deploy và chưa nghiệm thu QA.

## Căn cứ và tác động tới lượt 1/2

Contract danh bạ 1.1.0 đã được người dùng phê duyệt, manifest SHA-256 `b63ee16a46ea5bc1fe8688240a3a2a9e7f83a420addcda3444885607621f0590`. Bundle gốc, RC1/RC2, SRS và biên nhận lượt 1/2 giữ nguyên. Các chữ trạng thái chờ duyệt trong bundle frozen là lịch sử; biên nhận phê duyệt mới là nguồn xác nhận.

Không làm lại lượt 1/2. Nền đăng ký, email proof, hồ sơ application, review, mandate, consent và maker/checker tiếp tục được dùng. Lượt 3 bổ sung CTA khám phá sau email proof và các adapter kiểm quyền hiện hành. Cần chạy hồi quy những đường này cùng phần mới; kết quả được ghi riêng, không sửa kết quả cũ.

Delta kỹ thuật cấp quyền 1.1.1 được duyệt riêng qua trả lời “Chấp thuận delta cấp quyền tường minh”. Xem [bundle overlay](../../contracts/extensions/partner-directory-grant-delta-1.1.1/CONTRACT.md). Trường tùy chọn `partnerPermissionCeiling` mặc định rỗng, chỉ được hợp nhất khi ban hành mandate mới theo quyết định hợp lệ. Không UPDATE ceiling mandate đang tồn tại, không auto grant hoặc tạo application thay người dùng. Checker xem đúng phạm vi đã chọn trong plan/hash hiện có. School business ceiling không được chứa code đối tác để lách lựa chọn mới. UI phân công học vụ không chuyển code đối tác thành quyền đọc sinh viên.

## Phần đã nối trong mã nguồn

| Phạm vi | Ánh xạ triển khai |
| --- | --- |
| SELF discovery | `PartnerAuthority`, `DirectoryReadBudget`, `PartnerController`; ACTIVE, proof khớp email hiện hành, không yêu cầu affiliation/application/mandate; không workspace header |
| Quản lý và publication | `PartnerProfiles`; một root/nháp, snapshot và release set bất biến; CAS, preview 15 phút, authority/legal/file/reference stamps; đồng ý nội dung và audience tường minh |
| Phân quyền độc lập | Quản lý cần current exact mandate; reader kiểm org/publication/release/content/file mà không yêu cầu target mandate hoặc primary; connection UNAVAILABLE ở lượt 3 |
| Full/early projection | Allowlist riêng, contacts chỉ full, website/số dự kiến/activity theo audience/group; count/facets sau visibility; không total của hồ sơ ẩn |
| Media | T1 File Service, PNG/JPEG 2 MiB, decode/re-encode bỏ metadata, scan fail closed; gateway và alias cũ dùng current release/slot. Flag OFF cũng chặn raw file đọc ngoài đường mới |
| References | Source projection có version và scope, mặc định rỗng; không tự dựng danh mục ngành hoặc lấy skill làm ngành. Early chỉ source GLOBAL được phép; source thay đổi làm stale preview hoặc thu hẹp projection |
| Lời mời | Operator grant riêng theo purpose; queue/dedupe/shared quota; worker T1 cũ, resolve current manager/email trước dispatch; VIEW/LATER/DECLINE không publish; không campaign thật trong công việc này |
| T5 evidence | Current school purpose và submitted snapshot; draft sửa sau REQUEST_INFO không lộ qua raw metadata/content/Range |
| Task artifacts | URL HTTPS XOR 1–20 file PDF/ZIP; toàn bộ CLEAN và exact assignment trong transaction; ordered file references và revision giữ bộ cũ; FE upload/history download |
| UI | Một layout cho Trường/Doanh nghiệp, tổ chức mới/lâu năm; owner draft/preview, consent, empty/loading/error/no source và responsive; bookmark/AI không thuộc lượt |

Lượt 3 không sinh giá trị metric hoạt động. UI có state và nhãn DEMO/MOCK cạnh giá trị nguồn khi adapter lượt 4 cung cấp; không dùng `organizations.created_at` hay seed làm lịch sử. Không có score/ranking/tuổi đời ưu tiên.

## Transaction, dữ liệu và vận hành

Migration **V48** là additive: profile/publication/media slots, previews/releases, source artifacts, source catalog, campaign/invitation/optout/operator grant và recipient dedupe. Không sửa migration cũ hoặc bảng lịch sử submission. Ban đầu không có profile, publication, reference hay operator grant nào được seed. Role catalog chỉ là ceiling, không cấp quyền mandate.

Publication event outbox là nhật ký sự kiện nội bộ cùng transaction với release/audit/ledger, chỉ chứa metadata an toàn. Reader hiện đọc nguồn DB trực tiếp; chưa có consumer bất đồng bộ và không coi record outbox này là email đã gửi. Campaign dùng chính `org_notification_outbox`, shared lease/budget/SMTP T1; không có hệ thống mail thứ hai. `dispatch_checked_at` chỉ giúp quét công bằng các invitation QUEUED, không tăng business version hoặc tạo nhắc lại. Khi đã INVITED/VIEWED/DEFERRED, prepare không tạo fanout mới.

Default `app.partner-directory.enabled=false`, `app.partner-directory.campaign-dispatch-enabled=false`. Công việc này không bật config dùng chung. Tắt reader/dispatch không xóa nháp, consent, snapshots, lịch sử hoặc quan hệ. Không rollback về code cũ bỏ qua withdrawal; không down migration/drop/purge.

## Kiểm chứng

Log và kết quả thực nằm trong `outputs/organization-onboarding-batch-03-20261129/`. Backend unit: 1.586 ca ghi nhận, 1.585 đạt, một ca symlink skip vì Windows không cho tạo symlink; không có failure/error. Integration: 45 ca thuộc MigrationUpgradeIT (5), OrganizationOnboardingMigrationIT (1), PrivateFileServiceIT (10), T307SubmissionRuntimeIT (20), PartnerDirectoryIT (9), tổng hợp từ lần chạy thành công mới nhất của từng nhóm. Browser thực là một ca nằm trong partner05, không cộng lặp; chụp 14 ảnh Desktop/390/320. Frontend 30 unit đạt và build đạt, còn cảnh báo bundle lớn/import overlap hiện hữu. Các lỗi ở lần thử trước, retry và skip được ghi rõ trong [biên nhận](BATCH_03_RESULT.json) và bảng COVERAGE tại đầu ra.

Database, SMTP Mailpit và ClamAV trong Testcontainers riêng; không DB/VPS/env thực. Một số test file dùng CLEAN fixture ghi rõ, không gọi đó là antivirus evidence. Bộ ClamAV riêng dùng signature vô hại cho kiểm chứng tích hợp, không chứng minh độ phủ phát hiện production. Lỗi CHECK constraint audit trong log cuối là fault-injection có chủ đích để kiểm rollback, không phải failure của suite.

Ảnh runtime xác nhận bố cục cho tổ chức mới và trạng thái thiếu nguồn; không có ảnh runtime lịch sử AVAILABLE vì adapter nguồn là lượt 4. Phân trang/lọc hiện ở lớp dịch vụ sau visibility, chưa có chứng cứ tải với tập lớn. Hai giới hạn này được giữ rõ trong RESULT, không dùng ảnh mockup hoặc fixture làm bằng chứng triển khai nguồn hoạt động.

Full QA acceptance chưa được tự gán PASS. Những ca cắt ngang nguồn hoạt động/connection/load của lượt 4 giữ giới hạn pha tương ứng. Không đưa kết quả render mockup trước đây vào số runtime tests.

## Phần giữ cho lượt 4

ConnectionRequest hai chiều, quota/TTL, quan hệ và integration T5, nguồn activation đủ provenance/release, ReviewCase và kiểm tra tổng thể/load tiếp tục theo kế hoạch lượt 4. Các count hợp tác, hoạt động đang diễn ra/hoàn thành vẫn hoãn theo Metric Dictionary; bookmark và AI tiếp tục ngoài phạm vi hiện tại.
