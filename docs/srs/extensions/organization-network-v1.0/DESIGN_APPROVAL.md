# Quyết định chốt thiết kế mạng lưới tổ chức v1.0

Ngày 29/11/2026, người dùng giao: “tôi cho bạn thấy cái nào ok thì duyệt”. Codex đã rà 11 lựa chọn trong bản v0.1, giữ DEC-01..10 và chỉnh DEC-11 rồi duyệt phạm vi thiết kế của [SRS v1.0](../ORGANIZATION_NETWORK_SRS_v1.0.md). Trạng thái: **APPROVED_FOR_CONTRACT_DESIGN_BY_DELEGATION**.

Đây là quyết định của Codex theo quyền người dùng giao. Không ghi nhận người dùng đã đọc, chọn hoặc ký riêng từng mục. G0 hoàn tất; G1 viết contract bổ sung từ bộ yêu cầu đã chốt. Không yêu cầu người dùng duyệt lại cùng 11 lựa chọn.

## 1 Kết quả từng lựa chọn

| Mã | Kết luận | Căn cứ xét |
| --- | --- | --- |
| DEC-01 | Duyệt giữ nguyên | Danh bạ phục vụ kết nối trong mạng lưới có tổ chức xác định; cùng guard ở list, detail và asset để không lộ hồ sơ qua deep link. |
| DEC-02 | Duyệt giữ nguyên | Kích hoạt phục vụ vận hành và công bố giới thiệu là hai việc riêng. Opt-in/preview/gỡ công bố cho tổ chức kiểm soát nội dung. |
| DEC-03 | Duyệt giữ nguyên | MST hoặc quyền kiểm soát email không đủ chứng minh quyền đại diện. Giữ người chịu trách nhiệm xét checklist và căn cứ. |
| DEC-04 | Duyệt giữ nguyên | Đối tác đã quen biết vẫn dùng T5 hiện hành; không thêm bước bắt buộc chỉ để sử dụng tính năng khám phá mới. |
| DEC-05 | Duyệt giữ nguyên | Một đề nghị mở tránh trùng hai chiều. Hạn 30 ngày đủ cho phối hợp ban đầu; hạn cố định ngăn kéo dài vô hạn bằng bổ sung. |
| DEC-06 | Duyệt giữ nguyên | Cooldown 7 ngày giảm lặp sau từ chối; quota 10 đề nghị mới/rolling 24 giờ giảm spam. Đây là giá trị khởi đầu có version, sẽ đánh giá bằng dữ liệu sử dụng; retry không tính thêm. |
| DEC-07 | Duyệt giữ nguyên | Hai mốc nhắc 7 và 21 ngày tạo cơ hội xử lý trước hạn mà không gửi mỗi ngày; outbox chống trùng và trạng thái hiện hành chặn nhắc muộn. |
| DEC-08 | Duyệt giữ nguyên | Fallback LIVE sang dữ liệu mô phỏng làm người xét hiểu sai nguồn. Thiếu cấu hình hoặc lỗi nguồn phải thể hiện chưa đối chiếu được. |
| DEC-09 | Duyệt giữ nguyên | PNG/JPEG 2 MiB phù hợp logo/ảnh bìa của phiên bản đầu; quét, loại metadata và kiểm root/visibility bảo vệ luồng ảnh. |
| DEC-10 | Duyệt giữ nguyên | Chưa có tiêu chí và bằng chứng để quy đổi uy tín thành điểm. Lịch sử có nguồn và nhãn chưa có lịch sử tránh đánh giá sai tổ chức mới. |
| DEC-11 | Duyệt sau chỉnh | Hai người cần cho quyết định quyền nhạy cảm, nhưng chờ đủ hai người mới chặn sự cố đang diễn ra sẽ chậm. Bổ sung ngoại lệ chỉ giảm quyền với căn cứ, phạm vi tối thiểu, rà độc lập 24 giờ và chuyển cấp quá hạn; cấp/khôi phục quyền vẫn theo hai người. |

## 2 Điều chỉnh DEC-11 và phạm vi phê duyệt

Quy trình thường cần hai người đủ authority, độc lập, không xung đột lợi ích và cùng snapshot/version đối với thay/thu hồi đại diện chính, đình chỉ, khôi phục và phân xử tranh chấp quyền. Nếu nội dung hoặc authority đổi thì chấp thuận cũ không còn đủ để thi hành.

Khi có căn cứ cụ thể về chiếm quyền hoặc rò rỉ dữ liệu đang tiếp diễn, một Admin có emergency authority riêng được tạm khóa phạm vi tối thiểu. Lưu hạn chế, lý do/căn cứ, audit, outbox và hạn rà độc lập 24 giờ nguyên tử. Không tự mở khóa khi hết hạn; phải cảnh báo/chuyển cấp, theo dõi đến quyết định hợp lệ. Ngoại lệ không được cấp/khôi phục quyền hoặc thay đại diện. Khôi phục vẫn là lệnh riêng theo quy trình hai người. Chi tiết nằm tại UC-08, NET-GOV-02/08 và §8.6 của SRS.

Phạm vi v1.0 gồm **65 yêu cầu**, 130 ca thuận/nghịch và 7 kịch bản E2E được thiết kế; ORG-01..36 tiếp tục kế thừa nguyên trạng. Toàn bộ ca là NOT_RUN. Các amendment AMD-01..07 phải được cụ thể hóa tại G1 trước khi code phần tương ứng. SRS này chưa phải OpenAPI, migration hoặc permission registry hoàn chỉnh.

## 3 Phiên bản và hash

SRS v1.0 SHA256: `f7a6cb886f49c8c18cb6510164b535f9d5a7fdc5b1fe7f25960f239b5fadef0b`.

[Biên nhận máy đọc](DESIGN_APPROVAL.json) gắn hash SRS, ca, truy vết và nguồn nhập với 11 quyết định. [MANIFEST](MANIFEST.json) niêm phong các file của bộ v1.0; VALIDATION chỉ là kết quả kiểm tài liệu. Thay đổi bytes phải có phiên bản/biên nhận mới, không dùng lại phê duyệt cũ.

Bản [v0.1](../ORGANIZATION_NETWORK_SRS_v0.1.md) và các file trong bộ v0.1 giữ nguyên. Mục lục chung được cập nhật để trỏ bản hiện hành; bytes mục lục tại lúc tạo v0.1 được giữ ở [DRAFT_CATALOG_SNAPSHOT](DRAFT_CATALOG_SNAPSHOT.txt) để kiểm manifest lịch sử. Không ghi lại biên nhận kiểm cũ thành kết quả mới.

## 4 Trạng thái sau quyết định

G0 hoàn tất thiết kế theo ủy quyền. G1 chưa bắt đầu; G2–G5 chưa thực hiện theo SRS này; G6 chưa chạy. Chưa có QA acceptance, kiểm chứng provider LIVE hoặc bằng chứng runtime mới từ lần rà thiết kế này. Biên nhận không cấp quyền deploy/restart, đổi dữ liệu hoặc gọi provider thật. Hai tài liệu nền, cấu hình private, mã ứng dụng và các luồng VPS/AI giữ theo bằng chứng riêng của chúng.
