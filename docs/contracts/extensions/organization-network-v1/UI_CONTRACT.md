# Contract giao diện và điều hướng

Giao diện dùng current grants/readiness từ server, không suy quyền từ menu, chức danh, badge hoặc ID. Tất cả CTA gọi API kiểm lại source state. Trạng thái rỗng, đang tải, lỗi nguồn, thiếu quyền và hết phiên là những trường hợp riêng.

| Route hoặc màn hiện hữu | API và dữ liệu | Hành vi bắt buộc |
| --- | --- | --- |
| Đăng ký tổ chức và email proof | Operations vòng đời registerApplicant/verifyApplicantEmail/getOnboardingStatus | Public response chung; account đã ACTIVE đăng nhập/proof email, không đổi mật khẩu từ form đăng ký; roleless vào được hồ sơ của mình |
| Hồ sơ đăng ký của tôi | create/update/submitApplication và networkApplicationLookup/check/attempts | Checklist và scan từng file; lookup gắn draftVersion, áp tên/địa chỉ chủ động; phân biệt chờ provider và chờ Admin |
| Thiết lập trường/doanh nghiệp | Vòng đời school term/catalog/member/delegation và networkReadiness | Root school không cần có term để tạo term đầu; tạo catalog rồi activate; phân công cán bộ khác, không self grant PII |
| /partners/me | networkOwnProfile/save/preview/publish/unpublish trong workspace hiện hành | Tạo root một lần trước upload. Có draft/published rõ, preview có nhãn chưa công bố; pháp danh read-only và lối CHANGE_IDENTITY |
| /partners | networkListPartners/references | Search/lọc có namespace, stable paging, card tên/loại/địa phương/giới thiệu/nhu cầu/phạm vi xác minh; không số liệu sinh viên hoặc sao uy tín |
| /partners/{organizationId} | networkPartnerDetail và API file có quyền | Hero/logo/cover, giới thiệu, điều kiện và CTA theo quan hệ. Ảnh tải lỗi/mất quyền có fallback; không giữ URL public để vượt unpublish |
| /connections và /connections/{connectionId} | List/read/history/send/respond/supplement/withdraw/close | Tab đến/đi, hạn gốc, người cần xử lý, version; gửi trùng mở bản được phép; thông báo chấp nhận trao đổi không nói hợp tác đã duyệt |
| Theo dõi quan hệ | networkReadRelation và T5 list/read hiện hữu | Phân biệt connection, school verification, từng Cooperation; OPEN_T5 hợp lệ dù không có connection. Không client-side tạo ngầm verification/share/Placement |
| /review-cases | Own draft/submit/read/entries/responses | Private evidence root; message/entry bị redacted không dùng nội dung cache cũ. Bên bị ảnh hưởng chỉ có entry/grant được phép, không thấy người báo cáo |
| Admin application review | Vòng đời review/decision, check/evidence APIs, sensitive proposal/read/confirm | Xem nguồn/checklist/file đúng snapshot; sensitive chờ người khác duyệt; không có nút duyệt tự động từ MST |
| Admin phản ánh và khẩn cấp | Concern queue/detail/assignment/actions, emergency apply/review/overdue và sensitive lift | Queue không chứa cáo buộc private. Hiển thị phạm vi/hạn24h/quá hạn; review không phải lift; reason/căn cứ bắt buộc |
| Nộp sản phẩm nhiệm vụ hiện hữu | networkSubmitTaskArtifact/history + File Service | Radio URL hoặc tệp; upload từng tệp PDF/ZIP20MiB, tối đa20; scan cả bộ; một lỗi chặn nộp; mở đúng version/review và giữ bộ cũ |

Form application/profile/connection/review case/nhu cầu/hồ sơ sinh viên dùng DirtyFormGuard chung: thay route, tab, workspace, browser back và reload hỏi tiếp tục sửa hoặc bỏ thay đổi. Lưu lỗi giữ input trong bộ nhớ màn; không dùng PII localStorage. Khi mất phiên/quyền, xóa dữ liệu riêng sau khi xử lý UX phù hợp; không giữ cache workspace cũ. expectedVersion đi cùng bản đã chỉnh, conflict có tải lại và phục hồi phần chưa gửi mà không merge quyền/pháp danh tự động.

Danh sách việc cần làm và notification dùng targetType/targetId từ server, mapping route cố định; actor mở đúng record/tab. Mất quyền/record đổi trả thông báo và refresh, không mở phần tử đầu tiên. Không cho notification link tự mang authority token hoặc URL ngoài ứng dụng.

Ảnh profile tải bằng fetch có session và X-Organization-Id; object URL chỉ tồn tại trong bộ nhớ workspace hiện hành, bị revoke khi mất quyền/chuyển workspace. Không nạp ảnh bằng endpoint thiếu workspace hoặc lưu blob/data URL vào localStorage. API download vẫn kiểm quyền ở mỗi fetch/Range.

Hồ sơ thực tập phải chọn từ nguồn T3/Placement được phép kể cả chưa có task; nhãn doanh nghiệp/kỳ, không yêu cầu UUID. Lịch sử phản hồi dùng tên projection được phép; không mở toàn student profile chỉ để lấy tên. Dashboard/cơ hội dùng chung lời giải thích: nguyện vọng chưa là đề cử, lời mời, consent hoặc được nhận. Báo cáo trường dùng dữ liệu scoped của nhánh nền, trạng thái chưa có dữ liệu rõ, không metric fixture.

Instant API là UTC; hiển thị và tính tuần nghiệp vụ theo Asia/Ho_Chi_Minh. Không dùng timezone của máy để đổi lateFlag, tuần hoặc expiry. Thử sát nửa đêm/chuyển tuần trên ít nhất UTC và một timezone khác Việt Nam. Server là nguồn deadline; UI countdown chỉ hỗ trợ.

Kiểm 1366×768,390×844 và320px; long text không tràn, form/upload/modal thao tác bằng keyboard, focus vào lỗi đầu và quay về trigger khi đóng modal; aria-live cho scan/error. Respect reduced motion. Input/dropzone disabled phải chặn cả click/drop/paste. Chỉ hiện byte progress khi transport cung cấp; scan hiển thị trạng thái, không dựng phần trăm.

Trang public thông tin nền tảng lấy tên đơn vị vận hành/kênh hỗ trợ/quy trình xác minh từ cấu hình được chủ sở hữu cung cấp. Nếu chưa có dữ liệu hợp lệ thì không dựng hotline/pháp nhân; không public full directory hoặc logo đối tác chưa có opt-in riêng. Nội dung dành người dùng không hiển thị tên port/DDL/guard nội bộ.
