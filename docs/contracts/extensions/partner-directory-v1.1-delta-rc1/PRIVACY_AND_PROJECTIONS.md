# Privacy và các bản chiếu

## 1 Allowlist theo audience

CORE là nhóm giới thiệu đã được tổ chức lựa chọn: ảnh, giới thiệu ngắn/đầy đủ, ngành/lĩnh vực có namespace, địa phương, chương trình/công việc, nhu cầu/thời gian, điều kiện và khả năng hướng dẫn. Không buộc organization mới có logo/cover hoặc lịch sử. Missing tự khai hiển thị “Chưa cung cấp”, không bịa nội dung.

| Nhóm | EMAIL_VERIFIED_DISCOVERY | VERIFIED_PARTNER |
| --- | --- | --- |
| CORE | Chỉ current snapshot có early CORE release | Current published snapshot trong mạng lưới; viewer đủ workspace quyền |
| Legal name/type/current activation scope | Source T1 tối thiểu; không badge thẩm quyền cá nhân | Cùng giới hạn, thông tin theo cặp ở nghiệp vụ riêng |
| WEBSITE | Nhóm riêng, HTTPS chính thức do tổ chức nhập | Nhóm WEBSITE riêng của full selection; contact kind WEBSITE cũng tuân nhóm này |
| EXPECTED_PLACES | Nhóm riêng; nhãn dự kiến/tự khai | Nhóm riêng; không đồng nhất capacity T5 |
| ACTIVITY | Nhóm riêng + từng metricKey + source/privacy artifact/release cho chính audience này | Điều kiện tương tự cho audience full; full release không tự mở early |
| EMAIL/PHONE | Không có property/giá trị trong DTO | Contacts tổ chức chủ động nhập/xác nhận quyền công bố, không lấy user account |
| Pair relation/T5/Cooperation links | Không | Lấy từ endpoint relation riêng theo current workspace, không nhúng private relation toàn mạng vào profile |
| Owner/mandate/reviewer/source internal IDs | Không | Không trong directory; purpose-specific endpoints riêng |
| Student/roster/Placement/matching/private evidence | Không | Không qua directory |

Discovery schema không có contacts, raw file IDs, mandateIds, sourceRef, reviewer notes, student IDs, hasHistory hoặc private reason. URL media là gateway audience-bound, không storage URL. Owner DTO và audit không được serialize vào reader. Bản full có contacts/actions nhưng không tự thêm student/private data.

## 2 Nội dung đồng ý và preview

Copy xác nhận early bắt buộc:

> Tôi đồng ý chia sẻ phần hồ sơ đã xem trước với mọi tài khoản cá nhân ACTIVE đã xác thực email hiện hành trên UT.Bridora, kể cả sinh viên và người đang tìm hiểu chưa nộp hồ sơ tổ chức. Hệ thống chưa xác minh họ thuộc hay đại diện Nhà trường/Doanh nghiệp. Nội dung này không mở cho khách chưa đăng nhập và không cấp quyền gửi đề nghị kết nối.

Copy kèm: website, số chỗ dự kiến và hoạt động là lựa chọn riêng; xác nhận đúng nhóm và phiên bản; người đọc có thể lưu/chụp, thu hồi chỉ ngăn lần phục vụ sau. Checkbox early mặc định bỏ chọn, kể cả tổ chức cũ có profile full. Preview hai audience từ cùng snapshot, fields/ảnh/phần nguồn/state giống reader thực, đánh dấu NHÁP khi chưa công bố. Full cũng phải lựa chọn/xác nhận quyền các contacts đã nhập. Không gộp vào nút xác minh tổ chức hoặc trạng thái ACCEPTED của lời mời.

## 3 Thu hồi và side channel

Đọc theo current policy mọi lần, gồm list/count/facets/detail/media/Range và route cũ. Thu hồi field group chỉ bỏ đúng nhóm; early CORE rút toàn early; unpublish bỏ cả hai. Không giữ snapshot số hoạt động trong JSON để né việc source privacy bị rút. Không trả tổng số bị giữ, hasHistory, danh tính partner, lý do tranh chấp hoặc số current receiver. External receiving state chỉ ACCEPTING/PAUSED/UNAVAILABLE.

State NOT_PUBLISHED dùng cho group không chọn; WITHHELD dùng đồng nhất khi source policy không cho phát hành, không nói dữ liệu có tồn tại. Có release nhưng source chưa đủ → SOURCE_INCOMPLETE; source lỗi → TEMPORARILY_UNAVAILABLE; quá maxAge → STALE. Các state này không có value/asOf/sourceWatermark/private reason trong reader RC1. Owner chỉ thấy nguồn/nguyên nhân chi tiết trong purpose được cấp; quyền quản lý profile không tự mở private counterpart/student source.

Không dùng một ngưỡng k tự đặt hoặc làm tròn số để hợp thức hóa mọi student/count. RC1 không phát hành count hợp tác hoặc student metrics. Public label/date kích hoạt chỉ có source artifact đã lọc quyền; audit/history gốc vẫn private. Không coi consent phục vụ placement là consent marketing.

## 4 Client và cache

private,no-store cho JSON/media/error; không public cache/CDN. Frontend dùng memory theo identity+mode+workspace, clear khi logout/emailproof/authority/audience thay đổi. Abort stale requests, không áp response workspace cũ vào mới; revoke objectURL khi đóng/đổi scope. Không PII draft autosave vào localStorage. Runtime luôn kiểm lại; không hứa xóa ảnh/nội dung đã tải trên thiết bị người đọc.

Free text luôn có hướng dẫn không nhập PII/bí mật. Plain text escaped, không HTML; validate URL không fetch. Scan không chứng minh quyền công bố hoặc phát hiện mọi dữ liệu cá nhân. Report/concern theo nền; không công khai cáo buộc hoặc tự tính điểm từ số phản ánh.
