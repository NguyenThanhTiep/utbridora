# Kiểm tra LiveKit Cloud tại local

Đây là công cụ chẩn đoán tách khỏi ứng dụng, chỉ nghe `127.0.0.1:8788`. Dùng SDK chính thức với phiên bản khóa trong package-lock. Không cần thay VPS, SMTP, AI hoặc DB demo.

1. Chạy `npm ci` trong thư mục này nếu chưa có dependency.
2. Chạy `node check.mjs --init-config`. Điền ba giá trị của project Cloud vào `.local-data/workspace-upgrade-20261204/livekit.env.private` ở gốc workspace. Không gửi Secret vào chat. File mẫu không ghi đè cấu hình đã tồn tại.
3. `node check.mjs` chỉ kiểm định dạng local; không gọi mạng. `node check.mjs --check-cloud` gọi ListRooms với bộ lọc tên ngẫu nhiên chưa được tạo, chỉ kiểm URL/credential; không in danh sách room đang có.
4. `node check.mjs --serve --report PATH` mở công cụ local tối đa10 phút. Hai cửa sổ chọn HOST và ATTENDEE, kết nối rồi bật camera/micro. Có thể dùng hai trình duyệt local; kiểm hai người/thiết bị và mạng khác nhau cần bước tích hợp tiếp theo. Không mở cổng mạng cho công cụ này.
5. Kiểm hai chiều nghe/nhìn, chia sẻ màn hình; bấm kiểm provider. Thử loại người dự, người dự không lấy token mới được; kết thúc thu hồi token của mọi identity đã cấp rồi xóa phòng chẩn đoán. Ctrl+C cũng thử dọn phòng. Khi báo cleanup pending phải kiểm lại trước khi coi đã thu hồi.

Default không tạo room hay token; `--serve` chỉ tạo một room chẩn đoán khi bấm kết nối. Token90s, identity/room ngẫu nhiên, grants audio/video/screen share; không admin/create/list/record/data cho client. Chỉ lưu metadata an toàn trong report; API Secret/JWT không vào log, URL, storage hoặc checkpoint.

Kết quả Cloud accepted không phải cuộc gọi đạt. Hai browser endpoints/track được provider quan sát không chứng minh hai người thật nghe/nhìn đạt. Công cụ không thay thế quyền owner/phân công, phòng chờ60s, persistence, webhook SDK, lost-network/revoke và kiểm nghiệm thu của UTBridora. Chưa bật record/E2EE hoặc tự nâng gói.

`npm test` kiểm config, grants/TTL, replay, revoke/end và timeout bằng provider giả có kiểm thứ tự; không sử dụng credential thật hoặc gọi Cloud. Nguồn: [Server SDK](https://docs.livekit.io/reference/server-sdk-js/), [grants](https://docs.livekit.io/frontends/reference/tokens-grants/), [RoomService](https://docs.livekit.io/reference/other/roomservice-api/).
