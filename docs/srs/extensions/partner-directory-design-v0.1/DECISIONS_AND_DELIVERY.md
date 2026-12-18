# Quyết định thiết kế và thứ tự triển khai

Ngày29/11/2026, DRAFT_FOR_REVIEW. Người dùng đồng ý sáu nhận xét và yêu cầu định hướng cụ thể bên dưới. Điều đó cho phép thiết kế phương án tổng thể; chưa tự làm amendment/SRS/contract cũ có hiệu lực mới hoặc bắt đầu code lượt3.

## 1 Định hướng đã được yêu cầu

| Mã | Yêu cầu trực tiếp của người dùng | Cách đáp ứng trong bộ này |
| --- | --- | --- |
| DIR-U01 | ACTIVE đã email proof khám phá giới hạn, không bắt hoàn thiện application | Đề xuất không cần application nào; quyền SELF, không businessrole |
| DIR-U02 | Chỉ hồ sơ chủ động đồng ý cho nhóm này, không kết nối trước đủ quyền | Release riêng versioned, defaultfalse; CTA về đúng bước xác minh; backenddeny |
| DIR-U03 | Một kiểu hồ sơ chuyên nghiệp cho mới và lâu năm | Card/detail dùng cùng layout; activity section theo nguồn/quyền |
| DIR-U04 | Số có định nghĩa, nguồn, quyền; chưa đủ thì chưa triển khai nhưng thiết kế UI | Metric dictionary + các trạng thái dữ liệu, không dựng dashboard runtime |
| DIR-U05 | Phân chia tổ chức/hệ thống/đại diện/AI | Governance owner matrix, legal read-only, AI suggestion chỉ người áp dụng |
| DIR-U06 | Thiết kế cả hành trình ngay từ đầu, phân biệt nền/amendment | UX tổng thể + delta riêng, không sửa bytes v1.0 |

## 2 Chi tiết đang đề xuất để chốt delta

| Mã | Phương án ưu tiên | Lý do/ảnh hưởng |
| --- | --- | --- |
| DIR-P01 | ACTIVE + proof đúng email; không cần application, không lọc role | Thấy giá trị ngay sau xác thực; không mượn việc tự khai tổ chức để cấp quyền |
| DIR-P02 | SELF discovery độc lập application state; account restriction mới chặn identity | Hồ sơ bị từ chối không tự cấm một người xem phần đã công bố cho audience này |
| DIR-P03 | Cùng một profile/publication, allowlist projection sớm riêng; không contacts/description dài/metrics ban đầu | Hạn chế thu thập và quyền, giữ nội dung nhu cầu có ích |
| DIR-P04 | Release gắn publication/projection/policy; mỗi version xác nhận lại, mặc địnhfalse | Không âm thầm mở rộng audience dữ liệu cũ hoặc nội dung mới |
| DIR-P05 | Không primary hợp lệ thì ẩn đối ngoại; hồi lại cần đại diện mới rà/xác nhận | Phân biệt người mất quyền và org; không phục hồi release bằng restore tự động |
| DIR-P06 | Query60/identity/phút, page25/max100, sort tên+ID, không export | Lựa chọn ban đầu để đặc tả chung store; chưa performance acceptance |
| DIR-P07 | Logo/cover tùy chọn; checklist là việc cần làm, không trustscore | Không bất lợi tổ chức nhỏ/mới |
| DIR-P08 | Metrics bản đầu chưa tính số; chỉ phát hành từng metric sau owner/source/privacy gate | Cooperation APPROVED chưa là completion; tránh số gây hiểu nhầm |
| DIR-P09 | Activity mặc định chỉ audience đầy đủ; muốn mở sớm sau này cần mở rộng release/allowlist riêng | Không tự dùng opt-in profile làm đồng ý công bố quan hệ |
| DIR-P10 | AI/bookmarks/relevance sau luồng chính | Không tăng phụ thuộc trước khi discovery và publication hoạt động đúng |

Những mục DIR-P là đề xuất có thể review trong một delta, không phải mười câu hỏi lặp lại bắt người dùng chọn. Các lựa chọn vận hành sẽ ghi policy/contract version trước code. Không cần mở lại DEC-03..11 hoặc sửa phạm vi T5.

## 3 Thiết kế tổng thể, triển khai theo bốn lượt đã có

| Mốc | Thực hiện | Không được bỏ sót |
| --- | --- | --- |
| Hiện tại | Chốt UX toàn bộ và draft amendment; mẫu xem trước cho người mới/lâu năm, early/full, ownerpublication và dữ liệu thiếu | Không code runtime, không sửa contract niêm phong hoặc test receipt cũ |
| Trước code delta lượt3 | Chốt amendment, cập nhật G1 delta thành schema/API/ports/permission/policy/migration/test plan version mới | Giữ hồ sơ cũ audience nội bộ, không auto-opt-in; cần eligibility cho SELF và media |
| Lượt3 theo kế hoạch | Tệp nộp nhiệm vụ/revisions và evidence T5; profile/media/preview/publish/unpublish; danh bạ đầy đủ; thêm discovery nếu delta được chốt trước đó | Không để UI đẹp che thiếu file submission; activity UI đầy đủ trạng thái dù số chưa có nguồn |
| Lượt4 theo kế hoạch | Connection/state/quota/nhắc việc/CTA T5, ReviewCase và tích hợp; kiểm delta quyền/upgrade/race/load | Nhãn quan hệ độc lập; chưa hỗ trợ gửi thật thì UI không tạo thành công giả |
| Sau gate nguồn metric | Implement riêng từng owneradapter/readmodel/release và test | Chưa đủ nguồn giữ UI state; không bắt thêm metric chỉ để xong màn |
| Sau luồng chính | Bookmark theo tài khoản, AI gợi ý, relevance có tiêu chí và đánh giá | Không thay matching/model/uy tín từ nhiệm vụ này |

Không tạo “lượt5 bắt buộc” bằng tài liệu này; phần sau gate nguồn là backlog có điều kiện, không chặn nghiệm thu những phần đủ phạm vi. Mọi test mới runtime vẫn NOT_RUN; batch1/2 giữ biên nhận tự động hiện có, batch3/4 chưa bắt đầu.

## 4 Những gì có thể review ngay

Trong mẫu tương tác, đổi Chế độ xem để so sánh early/full, đổi nhóm trường/doanh nghiệp và chọn hồ sơ mới/lâu năm; bấm CTA để thấy đường tiếp theo; đổi trạng thái nguồn hoạt động; vào quản lý hồ sơ để xem audience opt-in và preview. Tất cả dữ liệu/mutation là mô phỏng trong bộ nhớ, không gọi backend. Việc click opt-in hoặc publish trong mẫu không phê duyệt amendment và không công bố hồ sơ thật.

Chốt sản phẩm sau review dùng đúng delta requirement và projection, không lấy ảnh hoặc prototype làm permission source. Hình dáng có thể điều chỉnh trong implementation nhưng các ranh giới dữ liệu/guard phải được test trước phát hành.
