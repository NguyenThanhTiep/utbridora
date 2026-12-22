# Thuận • Leader • LAI-L01–L05

**Nhánh feature/ai-local-assistant** · Xem [setup](../docs/SETUP.md), [lịch bàn giao](../team/IMPLEMENTATION_PLAN.md) và [contract](../contracts/API_CONTRACT.md). Kiểm tra [tiến độ](PROGRESS.md) và điều phối khi thiếu đầu vào.

Quản lý nhánh tích hợp và duyệt các PR cá nhân.

[Về sơ đồ thư mục và phân công](../README.md)

[Trang giao việc và mẫu PR](HANDOFF.md) · [Các mốc G0–G5](IMPLEMENTATION_PLAN.md)

## Các task điều phối

### LAI-L01 · Chốt mốc để bốn người bắt đầu · G0

Đối chiếu nhánh và mốc nguồn trong [REPO_AUDIT](../docs/REPO_AUDIT.md). Dùng bộ [giao việc](HANDOFF.md) để phát hành SHA đã push và lịch D0–D5. Thu bốn xác nhận nhánh, máy, mock và blocker. Chốt G0 theo bảng điều kiện. Giao việc M01, R01, I01, Q01 cùng lúc.

### LAI-L02 · Chốt nguồn, quyền và dữ liệu thử · G0–G4

Xin người phụ trách có quyền xác nhận riêng nguồn KB và tập train, version SRS, quyền file T1, dữ liệu thử T5, khả năng train offline và ngưỡng đánh giá. Chỉ định ai giữ quyền, hạn trả lời, người nhận và việc được làm bằng fixture trong lúc chờ. Cùng T1/T5 xác nhận scope trước các ca thật. Ghi bằng chứng và quyết định trong [PROGRESS](PROGRESS.md).

### LAI-L03 · Chốt giao diện ghép module · G0–G4

Tiếp nhận ví dụ của Hậu và Hưng, yêu cầu Toàn và Quang đối chiếu mapping và lỗi. Chốt phạm vi dùng contract v0.1. Sắp lịch GPU nếu train và inference chung máy. Làm rõ phương án draft từ chat không kèm file với Hậu, Toàn và Team Code trước ca G4 thực. Breaking change cần bên gửi, bên dùng và QA cùng review.

### LAI-L04 · Review từng PR và khóa bản thử · G1–G5

Review nhánh cá nhân, file/hành vi thay đổi và bằng chứng. Đối chiếu không lẫn dữ liệu thật và quyền ngoài scope. Yêu cầu mỗi PR có reviewer khác tác giả. Thu version, PR và SHA của các phần đã tích hợp. Chỉ khóa bản nghiệm thu sau khi G3 và G4 có bằng chứng trên cùng bản.

### LAI-L05 · Demo và nghiệm thu · G3–G5

D3 demo những bước đã chạy được và ghi rõ mode. G5 cùng Quang mở bộ test độc lập, đọc báo cáo máy nhận, offline và rollback. So với [kế hoạch](../docs/PLAN.md) §18. Ghi quyết định theo từng phần. Thiếu quyền, artifact, chất lượng hoặc E2E thì ghi REVIEW/BLOCKED, chủ lỗi và mốc thử lại.

## Kiểm tra và bàn giao

Quyết định tại cuộc họp cần có chủ máy train, máy nhận, người duyệt tài liệu, cách giao artifact, ngày thực tế D3 và D5, ca trực cuối tuần. Xin Team Code SHA AI V3 và quyết định về workflow tạo nhu cầu. Mỗi điểm chưa khóa có người xử lý và giờ trả lời.

## Prompt cho agent sau khi đọc tài liệu

Thay `<MÃ TASK>` bằng mã được giao ở trên, ví dụ mã bắt đầu của mình. Dùng lại cho từng task.

> Tôi là Thuận, đang nhận <MÃ TASK> của UTBridora Local AI. Đọc AGENTS.md, ai-local-assistant/README.md, phiếu này và điều kiện mốc liên quan trong ai-local-assistant/team/IMPLEMENTATION_PLAN.md. Dùng mẫu bàn giao tại ai-local-assistant/team/HANDOFF.md. Xác minh branch, SHA, working tree và đầu vào của từng task. Nêu việc làm ngay, việc chờ ai, file dự kiến sửa, cách test và điều kiện bàn giao. Ở G0 trước khi có SHA chung chỉ rà soát và thử môi trường riêng. Điều phối nguồn, quyền, hợp đồng và review PR. Chỉ chốt mốc khi có bằng chứng của từng người và phê duyệt đúng thẩm quyền. Chỉ thực hiện phần đã giao trên nhánh đúng, giữ nguyên thay đổi của người khác. Nếu thiếu đầu vào, ghi BLOCKED cho bước đó và làm tiếp phần độc lập. Báo mã task, file, lệnh, máy, version, kết quả thực tế, chế độ MOCK/RULE/REAL_MODEL/E2E, lỗi, cách chạy lại, rollback và người nhận. Không tự chuyển mốc, push, merge, deploy, trả phí hoặc tải dữ liệu ra ngoài.
