# Phạm vi triển khai lượt 3 sau phê duyệt Contract

Version Contract: **1.1.0**. Batch ID **3**, stages **7–8** của kế hoạch bốn lượt. Trạng thái hiện tại **NOT_STARTED**. Kế thừa nguyên biên nhận lượt 1/2; không coi bản Contract/ảnh/validator là source hoặc QA đã hoàn thành.

| Package | Phạm vi cần hoàn thành | Ràng buộc và bằng chứng khi triển khai |
| --- | --- | --- |
| B3-00 | Ghi nhận approval/hash; nối delta API/DTO/capability/ports/audit và migration additive | Chọn số migration còn trống sau kiểm lineage; giữ checksum SQL cũ. Rehearsal trên môi trường kiểm thử tách biệt, không tự sửa DB dùng chung/VPS |
| B3-01 | Eligibility SELF và CTA từ email verification/onboarding vào khám phá | ACTIVE + proof email hiện hành; không application/membership/mandate. Đổi email/phiên cũ/restriction bị chặn |
| B3-02 | Ba predicate độc lập; nguồn pháp lý, current authority và readiness | Mất quyền chặn manager; publication hợp lệ còn hiện. Connection feature lượt 4 chưa có: UNAVAILABLE, không nhãn đang nhận hoặc tạo đề nghị giả |
| B3-03 | T5 evidence reader: metadata/content/Range đúng snapshot và scope trường | Current authority/purpose + binding + CLEAN. Thiếu adapter fail closed; không global ADMIN đọc mọi tệp |
| B3-04 | T3/T2 nộp URL HTTPS hoặc 1–20 tệp PDF/ZIP, tối đa 20MiB mỗi tệp; revisions/history | Cả BE và FE. CLEAN và đúng assignment; không URL+tệp cùng lúc/không bộ rỗng; một tệp lỗi từ chối toàn bộ. Giữ version/bộ tệp cũ và quyền reviewer |
| B3-05 | Một profile/org, nháp, thông tin tự khai, logo/cover PNG/JPEG 2MiB | Sanitize, scan, private file service, placeholder, dirty guard; không tự xác minh/publish hoặc lấy PII tài khoản làm contact |
| B3-06 | Preview exact hai audience, immutable publication, release theo version/nhóm, withdraw và unpublish | CAS/receipt 15 phút/hash/idempotency và audit/outbox nguyên tử; early mặc định tắt; không chuyển đồng ý sang bản mới; contact chỉ full |
| B3-07 | Danh bạ full và discovery hữu ích, filter/count/facets/media/cache/legacy guards | Allowlist riêng; current visibility trước count/page; shared 60 reads/user/rolling60s. Không fallback full sang SELF khi mất quyền |
| B3-08 | UI lịch sử cho tổ chức mới/lâu năm, thiếu nguồn, lỗi nguồn và thu hồi | Cùng bố cục; không score/ranking/0 giả. Adapter hoạt động thuộc lượt 4; lượt 3 chỉ UI/state, không fixture đóng vai dữ liệu thật |
| B3-09 | Kiểm chứng BE/FE tích hợp và hồi quy có nguồn/log rõ | Authorization/privacy/media/Range/replay/race, tập tệp và revision, phiên/mandate/email, 320/390/1366, keyboard/dialog, dữ liệu cũ. Developer checks tách QA acceptance |
| B3-10 | Campaign/lời mời tự nguyện cho tổ chức cũ, current manager, xem/để sau/từ chối; empty-launch | Explicit operator grant, dedupe/quota/outbox/current recipient; không auto-opt-in hoặc tự gửi chiến dịch thật. Kiểm SMTP bằng môi trường kiểm thử; dispatch vận hành theo quyền và feature gate riêng |

## API và tiêu chí đóng lượt

22 operations mới trong operations.json thuộc lượt 3; create/save/upload/legacy profile/File Service kế thừa network v1 và overlay. B3-03/04 theo Contract network v1 và CP-WS2, không bị thay bằng 22 operations directory. Phải nối BE+FE, không chỉ tạo mockup hoặc stub thông báo thành công. File Service/storage TC34 không chứng minh submit tệp đã chạy end-to-end.

96 ca delta hiện NOT_RUN. Danh sách ca áp dụng lượt 3 được chiếu nguyên từ acceptance.json trong BATCH_03_ACCEPTANCE_SCOPE.json; ca cắt ngang lượt 4 giữ đủ phase/limitations, không đánh dấu cả ca PASS khi phần runtime chưa có. Các kiểm evidence/submission/revision kế thừa vẫn bắt buộc dù không phải 96 ca delta directory. Execution receipt mới ghi nguồn/môi trường/dữ liệu/thời điểm/log, actual pass/fail/skip, migration lineage và rủi ro còn lại.

## Giữ cho lượt 4 và backlog

Lượt 4 giữ B4-01..06: đề nghị hai chiều và quota/TTL/reminder, relation/T5, nguồn activation đủ gate, ReviewCase và hồi quy/upgrade/concurrency/load/E2E tổng thể. Chưa bật connection thì trạng thái công khai UNAVAILABLE; không gọi stub là đã gửi/nhận.

Count đối tác hợp tác hoãn vì thiếu protocol quyền phát hành; hoạt động đang diễn ra/hoàn tất hoãn vì thiếu định nghĩa nguồn. Không mở lại policy để đưa số vào lượt 3. Bookmark và AI hỗ trợ hồ sơ là OUT_OF_CURRENT_DELTA, không API/nút thật hoặc điều kiện đóng lượt 3/4.

Hoàn thành lượt 3: kiểm thử phù hợp, báo kết quả thực và **dừng trước lượt 4**. Không tự deploy, chạy campaign thật, cấp grant cho người vận hành hoặc tự chốt QA PASS.
