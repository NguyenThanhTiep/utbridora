# Quang • Team B • DevOps & QA • LAI-Q01–Q05

**Nhánh feature/ai-devops-qa** · Xem [setup](../docs/SETUP.md), [lịch bàn giao](../team/IMPLEMENTATION_PLAN.md) và [contract](../contracts/API_CONTRACT.md). Báo Thuận ngay khi thiếu đầu vào.

Sau khi đối chiếu SHA G0, nếu chưa có nhánh cá nhân, chạy `git switch -c feature/ai-devops-qa --no-track origin/feature/ai-local-assistant`. Kiểm tra `git status -sb` trước khi sửa.

[Về sơ đồ thư mục và phân công](../README.md)

## Phần việc của Quang theo G0–G5

Bấm vào mốc để xem ai cần kết quả của mình và điều kiện qua mốc. Làm phần độc lập trước. Báo Thuận khi thiếu đầu vào, ghi vào [bảng theo dõi](../team/PROGRESS.md).

| Mốc và hạn đề xuất | Task và việc bắt đầu | Điều kiện cho bước tiếp theo | Đầu ra và người nhận |
|---|---|---|---|
| [G0](../team/IMPLEMENTATION_PLAN.md#g0) · 22/12 → 23/12 09h | **Q01** · Thu cấu hình 5 máy, tìm máy train, máy demo và người dựng lại. Thử mock ngay từ ZIP. | Chờ SHA để tạo nhánh, thử lại trên checkout sạch và đối chiếu kết quả của cả đội. | Gửi Thuận ma trận máy, lệnh, phiên bản và danh sách ai còn thiếu môi trường. |
| [G1](../team/IMPLEMENTATION_PLAN.md#g1) · 23/12 12h và 17h | **Q01, Q03** · Chạy mock trên máy thứ hai. Kiểm tra 5 fixture và lỗi sai khóa, sai JSON, thừa trường. Tạo bảng expected/actual. | Cùng Thuận tách trước nhóm test kín. Khi có UI và mẫu của A, đối chiếu giao diện, version và kết quả. | 17h báo cả đội ca Q01, sai lệch cần sửa và máy còn thiếu. Chỉ chia sẻ bộ phát triển. |
| [G2](../team/IMPLEMENTATION_PLAN.md#g2) · 24/12 12h và 17h | **Q02, Q03** · Thử cấu hình Docker riêng đã duyệt, host, mạng nội bộ, cache, volume, health và readiness. Chuẩn bị test lỗi và hồi quy. | Có từng dịch vụ thì kiểm phiên bản, kết nối, khởi động lại và chặn cloud. Chạy contract trước khi ghép UI. | Gửi cả đội lệnh dựng lại, log đã lọc, ca lỗi theo dịch vụ và trạng thái máy nhận. |
| [G3](../team/IMPLEMENTATION_PLAN.md#g3) · 24/12 chiều → 25/12 12h | **Q03, Q04** · Soạn trước ca Q02–Q04, Q07, Q10. Thử từng dịch vụ với dữ liệu giả lập đã duyệt. | Nhận SHA tích hợp từ Toàn rồi chạy từ UI, kiểm nguồn, cách ly, thu hồi, lỗi model và lưu trạng thái. | Gửi Thuận bảng kết quả và chuyển lỗi truy xuất cho Hưng, sinh cho Hậu, phiên hoặc UI cho Toàn. |
| [G4](../team/IMPLEMENTATION_PLAN.md#g4) · Chuẩn bị từ 23/12 → 25/12 17h | **Q03, Q04** · Chuẩn bị ca Q05–Q07, dữ liệu thử tách biệt, sai quyền, sai tổ chức, danh mục cũ, thiếu kỳ, lỗi mạng và bấm hai lần. | Có bản Toàn nối T5 và môi trường thử được phép thì đối chiếu trước và sau thao tác. Kiểm kết quả AI riêng với lưu Java. | Gửi Thuận số bản ghi từng bước, mã phản hồi và bằng chứng đã ẩn dữ liệu. Báo lỗi ghi ngoài xác nhận ngay. |
| [G5](../team/IMPLEMENTATION_PLAN.md#g5) · 26/12 → 27/12 17h | **Q03, Q04, Q05** · Chuẩn bị máy thứ hai, hướng dẫn từ checkout sạch, cache, log đã lọc, kiểm tra checksum và cách rollback. | Sau khóa phiên bản chạy Q01–Q10 đúng chế độ, offline, ngắt model và tải 1 → 2 → 4 → 6 nếu máy chịu được. Người nhận tự dựng lại. | Gửi Thuận số ca đạt/tổng, lỗi, p50/p95, CPU/RAM/VRAM, tải thực, kết quả máy nhận và biên bản phục hồi. |

## Trình tự thực hiện

1. Q01 — Thu thập OS, CPU, RAM, GPU, VRAM, ổ trống, driver, CUDA/PyTorch, Python, Docker, Java, Node của 5 máy. Chọn máy train, inference và máy nhận. Dùng env riêng, ghi lock thực tế. Chạy test_mock trên máy thứ hai ngay D1.
2. Q02 — Đọc compose.local.yaml và compose.partner-docker.yaml. Đề xuất overlay riêng có health, readiness, volume nội bộ và giới hạn tài nguyên. Phân biệt host và DNS container. Kiểm tra scanner, model/embedding cache trước offline. Chưa sửa Compose dùng chung nếu chưa thống nhất. Tránh seed/reset vào dữ liệu hiện hữu.
3. Q03 — Dùng API_CONTRACT làm chuẩn. So fixture và schema trên mock rồi trên adapter thật. Thuận giữ bộ test cuối. Tạo bảng expected/actual, role, nguồn, SHA, model, mode, latency và lỗi. Hồi quy JUnit, Playwright và Pytest tương ứng.
4. Q04 — Chạy model thật khi ngắt mạng ngoài sau khi chuẩn bị artifact. Kiểm tra khi dừng model, HTTP 503, timeout, sai scope và thu hồi tài liệu. Thử tăng 1 → 2 → 4 → 6 yêu cầu trên môi trường được phép, dừng khi thiếu tài nguyên. Ghi p50/p95, tỷ lệ lỗi, hàng đợi, CPU/RAM/VRAM, cold/warm và throughput. Đánh dấu N/A cho TTFT nếu API chưa stream.
5. Q05 — Một người khác dựng lại từ README và manifest. Kiểm tra checksum, restore cấu hình cũ, ngắt model và xác nhận fallback. Đính kèm issue mở và bằng chứng D5.

## Kiểm tra và bàn giao

Từ gốc repo hoặc gốc gói giải nén, chạy `python -B ai-local-assistant/qa/test_mock.py`. Kiểm tra Docker bằng `docker compose version`, GPU NVIDIA bằng `nvidia-smi`. Dùng k6 khi có địa chỉ môi trường test đã duyệt. Không đo năng lực thật qua server mock. Chỉ tiêu và kịch bản nằm trong [TEST_PLAN](TEST_PLAN.md).

## Prompt cho agent sau khi đọc tài liệu

Thay `<G>` bằng mốc Thuận giao, ví dụ `G2`. Dùng lại cho từng mốc.

> Tôi là Quang, đang nhận <G> của UTBridora Local AI. Đọc AGENTS.md, ai-local-assistant/README.md, phiếu này và mục tương ứng trong ai-local-assistant/team/IMPLEMENTATION_PLAN.md. Xác minh branch, SHA, working tree và đầu vào của từng task. Nêu việc làm ngay, việc chờ ai, file dự kiến sửa, cách test và điều kiện bàn giao. Ở G0 trước khi có SHA chung chỉ rà soát và thử môi trường riêng. Ghi máy, phiên bản, lệnh, exit code, expected/actual. Giữ kín bộ test độc lập. Không đổi đáp án kỳ vọng, model hoặc cấu hình dùng chung để test qua. Chỉ thực hiện phần đã giao trên nhánh đúng, giữ nguyên thay đổi của người khác. Nếu thiếu đầu vào, ghi BLOCKED cho bước đó và làm tiếp phần độc lập. Báo mã task, file, lệnh, máy, version, kết quả thực tế, chế độ MOCK/RULE/REAL_MODEL/E2E, lỗi, cách chạy lại, rollback và người nhận. Không tự chuyển mốc, push, merge, deploy, trả phí hoặc tải dữ liệu ra ngoài.
