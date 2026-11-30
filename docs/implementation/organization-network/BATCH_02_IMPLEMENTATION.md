# Lượt 2 — Duyệt và vận hành tổ chức

Nhánh `feature/organization-onboarding-partners`, kế thừa lượt 1 trong cùng worktree. Phạm vi: các giai đoạn 4–6 của kế hoạch bốn lượt. Chưa commit, push, merge hoặc deploy. Báo cáo cuối và số ca kiểm tra được ghi ở `BATCH_02_RESULT.json` khi lượt kiểm chứng hoàn tất.

## Luồng đã triển khai

1. Admin mở `/admin/organization-applications`, lọc trạng thái, xem hồ sơ và tải minh chứng đã nộp đúng phạm vi. Người nộp, nominee và người có lợi ích ở tổ chức không tự xét duyệt.
2. Admin lưu checklist có nguồn và thời điểm kiểm tra; ghi chú nội bộ tách khỏi DTO applicant. Quyết định cần đúng phiên bản hồ sơ, bản nộp, tổ chức và chính sách đã lưu.
3. NEW/JOIN hợp lệ được một Admin độc lập phê duyệt. Tạo/link organization, giữ identity key, cấp membership và primary mandate, tăng securityVersion, ghi history/audit/outbox trong một transaction. Lỗi audit rollback cả quyết định và provisioning; SMTP nằm sau commit.
4. Người nhận đăng nhập lại, vào `/school/setup`, chọn rõ tổ chức. Đại diện trường tạo kỳ DRAFT, lập danh mục học vụ, kích hoạt kỳ, mời cán bộ và cấp phân công theo ceiling/mask/thời hạn. Không tự cấp business delegation cho bản thân.
5. Đại diện mời thành viên đúng role/type. Identity ACTIVE nhận bằng phiên đúng email, giữ credential; người mới nhận token ORG_MEMBER_INVITE, tạo identity/proof/membership nguyên tử. Decline/revoke/expiry giải phóng đúng claim, giữ generation và token history.
6. CHANGE_REPRESENTATIVE yêu cầu nominee đăng nhập và đồng ý trước submit. Rút consent trên hồ sơ đã nộp chuyển NEEDS_CHANGES, giữ snapshot cũ. Thay đại diện phải có hai Admin; mandate cũ bị revoke, descendants mất quyền, membership cũ chỉ thu hồi nếu được yêu cầu và đủ điều kiện.
7. CHANGE_IDENTITY giữ organization ID/type, giữ mã cũ làm ALIAS thuộc cùng tổ chức. RESTORE chỉ đổi SUSPENDED → VERIFIED; không gia hạn mandate/delegation/consent hoặc hồi sinh quyền đã revoke.
8. Đình chỉ, thu hồi primary, các approval nhạy cảm và gỡ tạm khóa đi `/admin/sensitive-decisions`. Maker tạo proposal 24 giờ; checker khác user, cả hai còn underlying authority, kiểm lại canonical snapshot trước commit. STALE được lưu trước khi HTTP adapter trả 409; không có bước apply bất đồng bộ thứ ba.
9. Tạm khóa khẩn cấp là deny overlay, không sửa lifecycle thành kết luận vi phạm. Cần capability riêng có thời hạn và quyền đúng target. Người khác rà trong 24 giờ; quá hạn ghi một sự kiện/escalation, không tự mở khóa. Lift cần proposal hai Admin và chỉ gỡ đúng overlay.

## Điểm nối kỹ thuật

- Migration additive V47 sau V46: catalog name/status mở rộng, governance/restriction/event tables và permission registry. Dữ liệu cũ không được tạo mandate/proof hoặc VERIFIED hàng loạt.
- T1 giữ quyền và provisioning; T5 giữ term/dependency close; T2 giữ catalog/revision. Catalog ACTIVE chỉ thêm mã hoặc deprecate, không đổi nghĩa mã đã công bố. Student catalog wire cũ vẫn nhận INACTIVE cho mã đã ngừng dùng.
- `SchoolDelegationAccess` kiểm discriminator MANDATE và mandate/current restrictions ở root. LEGACY roots giữ guard cũ. Các API membership/bootstrap/demo verify cũ bị chặn khi chúng có thể vượt workflow tổ chức mới.
- File proof dùng private File Service, binding/CLEAN/ownership hiện hành. Cặp reviewContextType/reviewContextId được kiểm typed, đúng record và đúng FILE evidence; không tạo global Admin file bypass.
- Thư dùng chung activation dispatcher/budget/slots. Token có template-qualified AES-GCM AAD; notification attempts giữ retry cycle. ORG retry 60/300/1800 giây, tối đa 4 attempts/cycle; manual retry có quota và tối đa 3 cycles.
- JSON strict, CSRF, shared quotas, C.0 idempotency, private/no-store. Catalog có allowance riêng 2 MiB ở backend và cấu hình proxy; routes khác giữ giới hạn cũ. HTTP retry deadlock chạy lại toàn command đã rollback, cùng key, tối đa 3 lần.
- Capability khẩn cấp không được cấp hàng loạt từ migration. `organization_emergency_grants` lưu user/capability/validUntil/decisionRef; fixture thử nghiệm cấp riêng cho các actor tổng hợp.
- Form checklist bỏ qua response tải hồ sơ đã cũ và cập nhật từng mục từ state hiện hành, tránh ghi đè thao tác khi các response về khác thứ tự. Browser kiểm tra đủ năm mục PASS trong form và trong bản ghi backend trước khi phê duyệt.

## Bằng chứng và giới hạn

Integration dùng MySQL 8.4, Mailpit và ClamD fixture riêng; browser gọi backend thật, không mock route. Dữ liệu, account, file và căn cứ trong ảnh đều tổng hợp. Kiểm tra thông báo/token không chứng minh thẩm quyền pháp lý ngoài đời.

Readiness tự làm mới mỗi 10 giây; ảnh thiết lập chụp ngay sau kích hoạt có thể vẫn hiển thị kết quả trước đó ở khối này. Trạng thái kỳ và thông báo lệnh phản ánh kết quả mới. Frontend build còn cảnh báo bundle lớn; chưa có kết luận kiểm tải/hiệu năng.

Kết quả cuối trong [BATCH_02_RESULT.json](BATCH_02_RESULT.json): backend unit 1.524 qua, một ca symlink bỏ qua trên Windows; integration được chọn 50 qua, không bỏ qua; browser 6 qua, frontend 28 qua; build/typecheck và kiểm tra whitespace qua. Browser được gọi bên trong integration, không cộng lại như các integration bổ sung. Biên nhận lưu hash nguồn, log và từng báo cáo; ảnh và danh mục hash nằm trong thư mục bàn giao lượt 2. Đây chưa phải QA acceptance. Source gốc, `.env.local`, SRS/contract đã chốt, tài nguyên VPS/AI và các biên nhận lượt 1 được giữ nguyên.

Lượt 3 còn tệp nhiệm vụ/revisions, T5 evidence reader, profile/media/danh bạ. Lượt 4 còn kết nối, ReviewCase/concern adapters, hoàn thiện các projection/nhãn/thông báo liên module, kiểm nâng cấp/tải và nghiệm thu tổng thể. REVIEW_CASE evidence hiện fail-closed khi adapter của lượt 4 chưa có. Casso LIVE và deploy chưa được kiểm trong lượt này.
