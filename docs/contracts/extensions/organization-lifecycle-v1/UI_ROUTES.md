# Điều hướng giao diện vòng đời tổ chức

Các route này bổ sung vào BrowserRouting hiện hành. Route cũ của sinh viên, trường, doanh nghiệp và admin được giữ tương thích. Màn hình này dùng API trong operations.json; route hoặc nút trên UI không cấp quyền thay backend.

| Route đề xuất chính thức cho extension | Màn hình và người dùng |
| --- | --- |
| /dang-ky-to-chuc | Public chọn UNIVERSITY/ENTERPRISE và gửi email; type giữ trong local form, không phải role grant |
| /xac-thuc-email-to-chuc | Public token trong fragment; nhập tên/password nếu identity mới, existing proof cần đúng session và không có form reset password |
| /onboarding | ACTIVE identity; onboarding/status, hồ sơ của tôi và việc cần làm; landing cho account chưa có business grants |
| /onboarding/applications/new | Applicant tạo hồ sơ theo purpose, type và target/reference được phép |
| /onboarding/applications/{id} | Own detail, draft, evidence/scan, submit, bổ sung, withdraw và delivery của chính mình |
| /onboarding/applications/{id}/history | Own submitted snapshots và public decision history |
| /onboarding/nominations | Nominee list từ listOwnNominations; detail và informed consent theo application |
| /onboarding/member-invitations | Existing ACTIVE invitee nhận/decline bằng session; danh sách đúng email identity |
| /onboarding/member-invitations/{id} | Link token member invitation cho người mới; fragment token và version được bind bởi server |
| /admin/organization-applications | Admin review queue, filter, page và delivery metadata |
| /admin/organization-applications/{id} | Snapshot, minh chứng, checklist, note, resolve target và quyết định versioned |
| /admin/organizations/{id}/lifecycle | Organization status/history, suspend, readiness; restore đi application review |
| /admin/organization-mandates | Mandate list/revoke; grant/renew qua approved application, không edit ACTIVE mandate trực tiếp |
| /school/setup | School primary mandate, chọn school, readiness và việc cần hoàn tất |
| /school/setup/terms | Tạo/list term đúng school; empty state có CTA tạo kỳ nếu đủ mandate |
| /school/setup/terms/{id} | DRAFT edit, catalog, activate/close; dependency counts và lỗi version |
| /school/setup/terms/{id}/delegations | Mời staff khác hoặc chọn member đã active; issue root subset/mask/date; link delegation management cũ |
| /organizations/{id}/members | Representative mời/revoke/resend, current mandate và pending invitations |

Token được đọc vào bộ nhớ tạm rồi history.replaceState xóa fragment; không localStorage, console log hoặc URL query. Route accept không auto-login. Nếu cần đăng nhập, giữ nonsensitive destination/reference; không giữ token trong URL redirect hoặc truy vấn analytics. Token input được xử lý bằng form transport cùng CSRF.

Đăng ký email trả generic202; màn hình chỉ hướng dẫn kiểm tra hộp thư hoặc đăng nhập. Identity cũ đã đăng nhập có nút xác thực email cho onboarding lấy chính email từ session. Màn hình không hiển thị tồn tại/không tồn tại account theo response công khai.

Landing logic: nếu chưa đăng nhập vào auth route, nếu current ACTIVE không business grants thì /onboarding; khi có grants giữ default workspace hiện hành và thêm mục Hồ sơ đăng ký của tôi. Người có nhiều role/org chọn workspace rõ ràng từ grants server; không auto ưu tiên role có quyền rộng. Reload, direct link hoặc đổi account xóa private data thuộc phiên/scope trước. Unknown route404; API401 về đăng nhập, 403/404 xóa dữ liệu bị mất quyền.

Sau approval membership đổi, frontend xử lý session invalidation theo T1, đăng nhập lại rồi tải /me, permissions và readiness. Không hiển thị đủ quyền chỉ dựa application.state APPROVED. Organization VERIFIED nhưng chưa có term/catalog/delegation có màn setup với các bước còn thiếu, thay vì đưa thẳng vào portal nghiệp vụ đang báo rỗng.

Các form bắt buộc có validation theo schema, upload progress/scan state, lưu draft, pending confirmation, disabled submit khi chưa CLEAN, version409 có reload và giữ dữ liệu chưa gửi, lỗi503 có retry an toàn. Khi action key đã gửi, retry cùng payload/key; người sửa form tạo command mới sau khi biết kết quả cũ. Label trên UI phân biệt Kích hoạt tổ chức với Nhà trường chấp thuận doanh nghiệp và Sinh viên đủ điều kiện.

Chạy browser tests ít nhất desktop1366x768 và mobile390x844: đăng ký, link email, file, queue/admin detail, tạo kỳ rỗng, member acceptance, scope switch, withdraw/approve conflict và suspend/restore. Không dùng screenshot của trang account chung làm bằng chứng hoàn tất onboarding.
