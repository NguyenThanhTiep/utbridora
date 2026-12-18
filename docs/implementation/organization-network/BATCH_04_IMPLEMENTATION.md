# Lượt 4 — kết nối và kiểm chứng tích hợp

Phạm vi được người dùng yêu cầu triển khai gồm B4-01..06. QD-01–07, Network 1.0.0, Directory 1.1.0 và delta cấp quyền tường minh 1.1.1 giữ nguyên. Báo cáo kết quả máy và log thực nằm trong `BATCH_04_RESULT.json` khi hoàn tất kiểm thử. Tài liệu này mô tả mã nguồn; không phải nghiệm thu QA hoặc quyền deploy.

## Kết nối hai chiều và quan hệ

`PartnerConnections` thực hiện gửi, yêu cầu bổ sung, gửi bản bổ sung, chấp nhận, từ chối, rút, đóng và lịch sử. Mỗi cặp trường/DN có một fence và unique open pair. Mọi command có expectedVersion, idempotency key, history, audit và notification/outbox trong cùng transaction. Replay kiểm quyền hiện hành và trả projection còn được xem; không tạo thêm quota hoặc business effect.

Giữ hạn 30 ngày, cooldown từ chối 7 ngày theo cặp, 10 lượt gửi mới/tổ chức/rolling 24 giờ và reminder ngày 7/21. Bổ sung không kéo dài expiresAt. Accept chỉ từ PENDING trước hạn; worker không tự accept. Fence quota dùng current locking read sau khi chờ khóa, để snapshot cũ của MySQL không làm hai command cùng chiếm suất cuối. Hết hạn chỉ áp dụng PENDING/NEEDS_INFORMATION; ACCEPTED không bị worker đóng.

`ConnectionReadiness`, projection danh bạ và bộ lọc dùng nguồn current receiver thực. Preference bật chưa đủ; thiếu người xử lý hợp lệ thì PAUSED. Không kiểm mandate của người từng publish để đọc publication còn hợp lệ. Mất quyền của actor chặn command tiếp theo; ngừng nhận mới/gỡ profile không tự xóa connection, Cooperation hoặc Placement cũ.

`PartnerRelations` gọi T5 reader theo đúng quyền của từng verification/cooperation; không sao chép hồ sơ riêng ra directory. Denial chỉ loại liên kết đó, bằng transaction đọc riêng. nextAction không suy ra quyền T5 từ connection. Đối tác quen vẫn dùng API T5 trực tiếp theo quyền nguồn. ACCEPTED không tạo verification/cooperation/placement và không đổi trạng thái duyệt của chúng.

## ReviewCase riêng theo mục đích

`NetworkReviewCases` cho người có quan hệ với application/connection/tổ chức tạo DRAFT riêng trước khi upload. Tối đa 5 case mới/actor/24 giờ với shared fence và current read; bản nháp bất hoạt 90 ngày chỉ hết hạn, không thành kết luận bất lợi.

Hàng đợi Admin chỉ trả metadata của case đã gửi. Nội dung riêng cần current `organization:concern:review`, độc lập với các bên và đúng assigned reviewer. TAKE có CAS; chuyển người xử lý chấm dứt quyền dossier của người cũ. Phản hồi được append theo REQUESTER_REVIEWER, AFFECTED_REVIEWER hoặc RELATED_PARTIES; lọc visibility trước count/page. Nội dung gốc và ghi chú nội bộ không đưa cho bên bị hỏi. Requester giữ ownership cá nhân; mất mandate không tự xóa quyền xem case của chính họ. Grant AFFECTED bind đúng mandate còn hiệu lực; không tự cấp từ membership hoặc quyền partner.

Tệp PDF/PNG/JPEG tối đa 10 MiB/tệp, tối đa 10 tệp; đúng root REVIEW_CASE, purpose CONCERN_EVIDENCE, owner và CLEAN khi submit/respond. Metadata/content/Range đều kiểm lại scope. Case entry hoặc file dùng làm căn cứ hai Admin/emergency phải đúng target, purpose, attachment và CLEAN hiện hành; link/context không tự cấp quyền xem. RESOLVED/DISMISSED không tự đình chỉ, khôi phục hoặc cấp mandate. Thay đổi quyền vẫn dùng quy trình governance hai người hiện có.

## Nguồn hoạt động và giao diện

[Bảng metric triển khai](BATCH_04_METRICS.md) ghi rõ hai nguồn activation có gate và ba chỉ số tiếp tục hoãn. Artifact/source hash, audience, publicationVersion và metricKeys ràng buộc release. Sửa nguồn không tự phát hành dữ liệu mới; mất nguồn không giấu giới thiệu hợp lệ hoặc trả số cũ. Fixture DEMO/MOCK luôn được ghi nhãn.

Giao diện có gửi/bổ sung/phản hồi, lịch sử phiên bản, điểm nối T5, case riêng, hàng đợi xử lý, thông báo, loading/empty/error và kiểm lại quyền khi đang mở màn hình. Input chưa gửi được giữ khi version thay đổi; mất quyền đóng nội dung riêng. Ngày giờ instant dùng Asia/Ho_Chi_Minh. Hai projection tên hiện hành được mô tả tại [overlay runtime 1.0.1](../../contracts/extensions/partner-network-runtime-1.0.1/README.md); không hiển thị UUID thay tên tổ chức.

## Database, worker và tương thích

V49 additive tạo policy/cặp/đề nghị/submission/history/quota-event, case/entry/file/grant và notice/recipient/reminder. Không sửa checksum migration cũ, không backfill mandate, công bố hồ sơ hoặc tạo dữ liệu kinh doanh. Quyền `organization:concern:review` ở catalog ADMIN là trần; assignment/independence vẫn bắt buộc để mở case.

Thông báo dùng `org_notification_outbox`, shared dispatch budget, lease/retry của T1. Dispatch resolve lại actor/email/quyền hiện hành; reminder không còn PENDING bị ngừng. Email chỉ thông báo chung và đường dẫn đăng nhập, không chứa minh chứng riêng hoặc authority token. SMTP retry không được gọi exactly-once.

Ba cờ `app.partner-network.enabled`, `app.partner-network.activity-enabled`, `app.partner-network.worker-enabled` mặc định false trong mã nguồn. Kiểm thử bật ở fixture riêng. Không thay env, không gửi lời mời thật, không chạy migration trên database dùng chung hoặc deploy. Tải tệp cũ vẫn qua T1 policy; các đường dẫn directory/full/discovery và current release giữ ranh giới đã duyệt.

## Bằng chứng và giới hạn bàn giao

Biên nhận lượt 4 ghi nguồn, môi trường, command, từng nhóm kiểm thử, ảnh desktop/mobile, hash và các lỗi đã sửa. Ca thiết kế trong bundle niêm phong giữ NOT_RUN; không đổi thành QA PASS từ unit, ảnh hoặc fixture. Kiểm list/import trong database riêng không chứng minh p95/throughput production hay R31. LIVE provider, dữ liệu vận hành thật và nghiệm thu độc lập cần bằng chứng riêng. Không tạo lượt 5 bắt buộc; bookmark/AI và metric hoãn tiếp tục ngoài phạm vi đã chốt.
