# Họ tên học vụ và tên hiển thị tài khoản

Họ tên sinh viên dùng trong nghiệp vụ được lấy từ `student_rosters.full_name`, qua liên kết sinh viên–trường–kỳ hiện hành trong `student_term_eligibilities`. MSSV lấy từ cùng bản ghi danh sách. Không lấy tên hiển thị tài khoản làm tên học vụ, không tự sửa `users.display_name`.

Nguồn chia sẻ hồ sơ giữ nguyên quyết định quyền, consent, phạm vi nhận, thời hạn và từng trường dữ liệu. Chỉ trả họ tên khi `displayName` được phép, chỉ trả MSSV khi `studentCode` được phép. Không có liên kết danh sách hợp lệ thì không suy tên từ tài khoản khác hoặc kỳ khác. Danh bạ nhóm dùng MSSV làm nhãn thay thế khi chỉ mục đó được chia sẻ. Kết quả/điểm đã lưu không thay đổi.

`GET /api/v1/students/me/profile/academic-identity?termId=<UUID>` là phần đọc thêm cho chính sinh viên, dùng quyền `student_profile:self:read` và liên kết trường/kỳ như hồ sơ cá nhân. Không nhận ID người khác từ client; không đòi hỏi đã tạo hồ sơ tự khai. Trả `studentUserId`, `schoolOrgId`, `termId`, `fullName`, `studentCode`. Phạm vi thiếu trả 404; sai định dạng 400; thiếu quyền 403; chưa đăng nhập 401. Không thay schema BC11 GET/PUT hiện có, không có API sửa họ tên qua luồng này.

Tại Hồ sơ → Thông tin & kỹ năng, sinh viên xem riêng Họ tên theo danh sách trường, Mã sinh viên, Tên hiển thị tài khoản. Đổi kỳ sẽ bỏ dữ liệu định danh cũ. Thông tin sai cần liên hệ cán bộ trường để kiểm tra, không tự đổi điểm hoặc cấp thêm quyền.

Trong không gian Sinh viên, lời chào Tổng quan, menu tài khoản và cuối thanh bên dùng cùng họ tên học vụ; MSSV hiển thị riêng. Tải trực tiếp một trang sinh viên vẫn đọc được định danh mà không cần mở Hồ sơ trước. Chỉ có một kỳ đang hoạt động thì tự xác định phạm vi; có nhiều kỳ thì chọn rõ kỳ trong Hồ sơ. Đổi kỳ, đổi tài khoản hoặc hết phiên sẽ bỏ định danh của phạm vi cũ. Không lấy kỳ đầu tiên để đoán tên. Khi chưa đọc được định danh hợp lệ, lời chào dùng “Xin chào bạn!”, menu và thanh bên giữ tên tài khoản. Các không gian cán bộ/doanh nghiệp vẫn dùng tên tài khoản của người đang đăng nhập.
