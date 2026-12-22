# Thuận • Leader • LAI-L01–L05

**Nhánh feature/ai-local-assistant** · Xem [setup](../docs/SETUP.md), [lịch bàn giao](../team/IMPLEMENTATION_PLAN.md) và [contract](../contracts/API_CONTRACT.md). Kiểm tra [tiến độ](PROGRESS.md) và điều phối khi thiếu đầu vào.

Quản lý nhánh tích hợp và duyệt các PR cá nhân.

[Về sơ đồ thư mục và phân công](../README.md)

## Phần việc của Thuận theo G0–G5

Bấm vào mốc để xem ai cần kết quả của mình và điều kiện qua mốc. Làm phần độc lập trước. Báo Thuận khi thiếu đầu vào, ghi vào [bảng theo dõi](PROGRESS.md).

| Mốc và hạn đề xuất | Task và việc bắt đầu | Điều kiện cho bước tiếp theo | Đầu ra và người nhận |
|---|---|---|---|
| [G0](IMPLEMENTATION_PLAN.md#g0) · 22/12 → 23/12 09h | **L01, L02, L03** · Đối chiếu 3 SHA, rà phạm vi, gửi PM/T1/T5 danh sách quyết định còn mở. Chốt v0.1 với cả đội. | Nhận phản hồi 4 người, kiểm tra gói, mock và checkout sạch. Sau khi G0 được đưa lên remote theo quyền, đối chiếu SHA. | Gửi cả đội nhánh, SHA G0, phiên bản contract và danh sách giới hạn. Thu 4 xác nhận. |
| [G1](IMPLEMENTATION_PLAN.md#g1) · 23/12 12h và 17h | **L02, L03, L04** · Chỉ định người duyệt dữ liệu, chốt quyền KB và training riêng. Cùng Quang giữ riêng nhóm test trước khi sinh biến thể. | Nhận M02, R02 để kiểm mẫu và phân tách. Chốt với Team Code đường tạo nháp không có context, quyền file và tài khoản thử. | Gửi Hậu, Hưng danh sách nguồn và phiên bản được duyệt. Trả Toàn quyết định hoặc hạn trả lời. |
| [G2](IMPLEMENTATION_PLAN.md#g2) · 24/12 12h và 17h | **L03, L04** · Rà PR từng module, phiên bản dữ liệu, quyền và kế hoạch ngắt mạng. Phân giờ GPU cho train và inference nếu dùng chung. | Nhận bằng chứng từng module, kiểm tra tương thích giao diện và kết quả thử nối. | 17h thông báo SHA từng PR, phiên bản dùng demo và các lỗi còn chặn G3 hoặc G4. |
| [G3](IMPLEMENTATION_PLAN.md#g3) · 24/12 chiều → 25/12 12h | **L02, L04, L05** · Xác nhận với PM/T1 nguồn FAQ, mục đích sử dụng file, quyền, giới hạn, scanner và cách thu hồi. | Nhận kết quả từng đường FAQ, file, nhiều lượt và lỗi. Tách rõ kiểm tra bằng file mẫu và upload qua portal. | Gửi Quang, Toàn phạm vi được demo và trạng thái từng ca. Chuyển lỗi về đúng chủ module. |
| [G4](IMPLEMENTATION_PLAN.md#g4) · Chuẩn bị từ 23/12 → 25/12 17h | **L02, L03, L05** · Chốt với Team Code, Hậu và Toàn cách xử lý intent/draft không có tài liệu. Xin T5 tài khoản, tổ chức, trường, kỳ ACTIVE và danh mục thử. | Kiểm kết quả model, Java và số bản ghi cùng Quang. Tách phần RULE, MOCK và E2E thật. | 17h báo demo theo từng bước đã chứng minh. Không duyệt luồng AI thật nếu chỉ có fixture hoặc rule. |
| [G5](IMPLEMENTATION_PLAN.md#g5) · 26/12 → 27/12 17h | **L04, L05** · Tổng hợp PR, thay đổi, quyền dữ liệu, ngưỡng được duyệt và lỗi mở. Chỉ định người nhận khác người đóng gói. | Sau G3 và G4, khóa phiên bản. Cùng Quang mở bộ test độc lập, thu báo cáo máy thứ hai và thử phục hồi. | 17h 27/12 ghi quyết định theo từng tiêu chí §18, người xử lý lỗi, lịch thử lại và phạm vi có thể bàn giao. |

## Trình tự thực hiện

1. L01 — Kiểm tra SHA e5b2cc2, nhánh Hưng và Hậu, đối chiếu thay đổi với REPO_AUDIT. Đọc mã trước khi chọn file. Giữ các PoC làm nguồn tham chiếu, chọn lọc source qua PR riêng.
2. L02 — Chốt với PM và T1/T5 quyền file Assistant, phạm vi training local, bộ FAQ, tài khoản demo ENTERPRISE, trường và kỳ ACTIVE. Xác nhận bộ nào được đưa vào KB, bộ nào được huấn luyện. Ghi người duyệt và ngày.
3. L03 — Review schema, fixture, lỗi và timeout với bốn owner. Kiểm tra README gốc, tài liệu Local AI, ignore, ví dụ môi trường và script. Chạy mock trên checkout sạch, chỉ công bố SHA khi có trên remote.
4. L04 — Giao 4 nhánh, ghép lần lượt provider, retrieval, điều phối và QA qua PR. Kiểm tra thay đổi ngoài phạm vi, dữ liệu lớn, file riêng tư, quyền và thay đổi schema. Mỗi PR cần người khác tác giả review và Leader duyệt.
5. L05 — Cùng Quang giữ bộ test độc lập. Xem demo D3, ký kết luận D5 theo bằng chứng. Khi lỗi, tắt route mới, dùng lại fallback Java đã duyệt, phục hồi manifest gần nhất và kiểm tra hồi quy.

## Kiểm tra và bàn giao

Quyết định tại cuộc họp cần có chủ máy train, máy nhận, người duyệt tài liệu, cách giao artifact, mốc 25/12 và 27/12, ca trực cuối tuần. Xin Team Code SHA AI V3 và quyết định về workflow tạo nhu cầu. Mỗi điểm chưa khóa có người xử lý và giờ trả lời.

## Prompt cho agent sau khi đọc tài liệu

Thay `<G>` bằng mốc Thuận giao, ví dụ `G2`. Dùng lại cho từng mốc.

> Tôi là Thuận, đang nhận <G> của UTBridora Local AI. Đọc AGENTS.md, ai-local-assistant/README.md, phiếu này và mục tương ứng trong ai-local-assistant/team/IMPLEMENTATION_PLAN.md. Xác minh branch, SHA, working tree và đầu vào của từng task. Nêu việc làm ngay, việc chờ ai, file dự kiến sửa, cách test và điều kiện bàn giao. Ở G0 trước khi có SHA chung chỉ rà soát và thử môi trường riêng. Điều phối nguồn, quyền, hợp đồng và review PR. Chỉ chốt mốc khi có bằng chứng của từng người và phê duyệt đúng thẩm quyền. Chỉ thực hiện phần đã giao trên nhánh đúng, giữ nguyên thay đổi của người khác. Nếu thiếu đầu vào, ghi BLOCKED cho bước đó và làm tiếp phần độc lập. Báo mã task, file, lệnh, máy, version, kết quả thực tế, chế độ MOCK/RULE/REAL_MODEL/E2E, lỗi, cách chạy lại, rollback và người nhận. Không tự chuyển mốc, push, merge, deploy, trả phí hoặc tải dữ liệu ra ngoài.
