# UTBridora Local AI • Họp 19h ngày 22/12/2026

Đây là kịch bản chuẩn bị cho buổi họp ngày 22/12. Dùng [trang giao việc hiện tại](HANDOFF.md) để lấy tin nhắn nhóm và công bố lịch D0–D5.

**Thuận chủ trì · Hậu và Hưng phụ trách AI Core · Toàn và Quang phụ trách tích hợp và QA.** Hẹn demo nội bộ 17h ngày 25/12. Dành đến 17h ngày 27/12 để xử lý lỗi, kiểm thử và bàn giao. Đây là lịch đề xuất tính theo ngày lịch, có cuối tuần. Xác nhận người có mặt trước khi chốt.

## Lời mở đầu có thể đọc ngay

“Chúng ta cùng làm một trợ lý trong portal UTBridora. Tôi muốn thấy ba việc trên cùng một màn hình. Trợ lý trả lời FAQ có nguồn, đọc được một file mới và nhớ câu hỏi tiếp theo, rồi giúp doanh nghiệp điền bản nháp tuyển thực tập sinh. Người dùng xem lại và tự bấm lưu. Tối nay mỗi người xác nhận phần mình giao cho người tiếp theo và thời gian giao.”

## Điều phối 30 phút

| Giờ | Thuận điều phối | Kết quả cần ghi |
|---|---|---|
| 19:00–19:05 | Đọc kịch bản bên dưới, chốt thời gian tham gia cuối tuần | Máy demo, máy nhận, giờ D3 và D5 |
| 19:05–19:12 | Hậu mở readiness và một kết quả thật. Hưng đưa một file mới và chỉ vị trí nguồn | SHA, model/adapter, giao diện kết nối, lỗi đang gặp |
| 19:12–19:19 | Toàn mở PortalAssistant và DemandEditor. Quang trình cách phân biệt mock và model thật | Tài khoản demo, danh mục khả dụng, đầu mối duyệt file |
| 19:19–19:25 | Cùng đọc [API_CONTRACT](../contracts/API_CONTRACT.md) và thử một fixture | Chốt trường dữ liệu, timeout, cách bàn giao và người review |
| 19:25–19:30 | Mỗi người nói “tôi giao gì, cho ai, lúc nào, đang cần gì” | Thuận điền PROGRESS, công bố SHA G0 sau khi kiểm tra remote |

## Kịch bản demo thống nhất

1. Đăng nhập bằng tài khoản giả lập. Hỏi một FAQ trong tài liệu đã duyệt. Mở đúng nguồn.
2. Nạp PDF text mới có dòng “Hạn nộp 14/05/2027” ở trang 2. Hỏi “Hạn nộp là ngày nào?”, rồi “Dòng này ở trang mấy?”. Chuyển sang file khác và thử câu thiếu đáp án. Kiểm tra DOCX, TXT riêng.
3. Doanh nghiệp nhắn “Tôi cần 5 thực tập sinh Java”, sau đó sửa thành 7. Kiểm tra trường và kỳ, lịch, mô tả, kỹ năng. Kiểm chứng chưa ghi trước khi bấm lưu. Lưu đúng một DRAFT, chưa gửi hợp tác.
4. Quang dừng model trên máy thử. Bản nhập còn nguyên, giao diện báo lỗi, số lần gọi cloud bằng 0 theo log mạng. Đổi tài khoản và xác minh phạm vi tài liệu.
5. Hậu trình cùng một câu hỏi và context trước/sau tinh chỉnh. Hưng chỉ rõ kết quả nào do rule. Thuận ghi riêng bước mock, thật và còn chặn.

## Tin nhắn gửi nhóm

Dùng [tin nhắn giao việc hiện tại](HANDOFF.md#4-tin-nhắn-thuận-gửi-nhóm) và điền SHA, lịch trước khi gửi.
