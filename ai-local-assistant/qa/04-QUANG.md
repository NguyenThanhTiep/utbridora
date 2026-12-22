# Quang • Team B • DevOps & QA • LAI-Q01–Q05

**Nhánh feature/ai-devops-qa** · Xem [setup](../docs/SETUP.md), [lịch bàn giao](../team/IMPLEMENTATION_PLAN.md) và [contract](../contracts/API_CONTRACT.md). Báo Thuận ngay khi thiếu đầu vào.

Sau khi đối chiếu SHA G0, nếu chưa có nhánh cá nhân, chạy `git switch -c feature/ai-devops-qa --no-track origin/feature/ai-local-assistant`. Kiểm tra `git status -sb` trước khi sửa.

[Về sơ đồ thư mục và phân công](../README.md)

[Trang giao việc và mẫu PR](../team/HANDOFF.md) · [Các mốc G0–G5](../team/IMPLEMENTATION_PLAN.md)

## Các task theo thứ tự thực hiện

**Bắt đầu LAI-Q01.** PR đầu bổ sung hướng dẫn môi trường đã kiểm tra và kết quả smoke tái lập được. Làm test và cấu hình riêng trong `qa/` hoặc khu vực Local AI. Dùng Docker, test Python/Java/Playwright hiện hữu và máy test cô lập.

### LAI-Q01 · Kiểm kê môi trường và mock · G0–G1

1. Thu OS, CPU, RAM, GPU/VRAM, ổ trống, driver/CUDA, Python, Java, Node và Docker từ các đầu mối. Chọn máy train, máy chạy demo và máy nhận. Ghi riêng sai khác so với Java 21, Node 24, Python của từng PoC.
2. Chạy 8 test mock trên checkout sạch và nhờ người khác chạy lại. Đối chiếu đầy đủ 4 xác nhận SHA/nhánh. Trường hợp cổng bận, ghi môi trường và hướng xử lý.

**Đạt khi** có ma trận máy, phiên bản và log đủ để tái lập. **Giao D1 12h** trạng thái máy và đầu vào thiếu cho Thuận. **D1 17h** giao kết quả máy thứ hai.

### LAI-Q02 · Runtime, Docker và offline · G2

1. Kiểm cấu hình `compose.local.yaml` và `compose.partner-docker.yaml`. Thử dịch vụ riêng trên host trước nếu đủ. Xin Thuận duyệt trước thay Compose chung. Xác minh kết nối nội bộ, cổng, cache/volume, quyền đọc và cấu hình mẫu.
2. Kiểm health khác readiness, máy thiếu artifact, khởi động lại model, lỗi kết nối và timeout. Không dùng demo token cho dịch vụ thật. Chốt lệnh bật model, RAG và tích hợp trên máy thử.

**Đạt khi** cấu hình không chứa bí mật, môi trường khởi động lại được và tài liệu trả lời khi nào dịch vụ ready. **Giao** cả đội lệnh chạy, version, lỗi và cách quay lại.

### LAI-Q03 · Contract, test hồi quy và holdout · G1–G5

1. Dùng `API_CONTRACT.md`, fixture và Q01–Q10 trong [TEST_PLAN](TEST_PLAN.md). Kiểm 200/401/403/422/503 theo bộ mock. Với provider thật, bổ sung ngắt giữa chừng, JSON sai, thiếu quyền và version cũ. Ghi expected trước khi chạy.
2. Cùng Thuận giữ bộ đánh giá độc lập trước khi Hậu sinh biến thể. Dùng bộ phát triển để sửa lỗi. Báo lần chạy holdout riêng.
3. Khi các PR được ghép, kiểm test của từng module, sau đó G3/G4 E2E trên cùng SHA dùng dữ liệu thử. Đếm số DRAFT trước preview, sau hủy, sau xác nhận và retry. So quyền người dùng, tổ chức và thu hồi tài liệu.

**Đạt khi** có bản đồ test nào chứng minh từng yêu cầu và bằng chứng pass/fail theo SHA, fixture và mode. **Giao** từng lỗi cho chủ module, Thuận nhận bản tổng hợp.

### LAI-Q04 · Kiểm offline, lỗi và tải · G3–G5

1. Chuẩn bị artifact/cache và chạy trên môi trường được phép. Chặn mạng ngoài của dịch vụ thử theo cách đã thống nhất, giữ loopback. Kiểm model/embedding local, sau đó chủ động dừng model. Ghi bằng chứng không egress và bản nhập được giữ.
2. Đo theo nấc 1 → 2 → 4 → 6 yêu cầu nếu máy chịu được. Dừng khi vượt giới hạn. Ghi mẫu số, p50/p95, lỗi, hàng đợi, CPU/RAM/VRAM, cold/warm và throughput. TTFT ghi N/A nếu API chưa stream.

**Đạt khi** phân biệt được lỗi model, mạng và UI. **Giao** Thuận log đã lọc và số đo thật. Tải trên mock chỉ phản ánh harness.

### LAI-Q05 · Kiểm độc lập trên máy nhận · G5

1. Sau khi Thuận khóa SHA, model, adapter, index và cấu hình, giao tài liệu cho người dựng độc lập. Người đó kiểm checksum, dựng từ checkout sạch, chạy đủ kịch bản được duyệt và ghi điểm chưa chạy.
2. Thử tắt tích hợp, quay lại phiên bản cấu hình gần nhất và kiểm lại các luồng cần thiết. Ghi lỗi, người xử lý và kết quả thử lại theo mốc.

**Đạt khi** máy nhận chạy được với tài liệu, có kết quả offline, hồi quy, tải và rollback. **Giao** Thuận biên bản độ bao phủ test cùng các lý do BLOCKED/REVIEW.

## Kiểm tra và bàn giao

Từ gốc repo hoặc gốc gói giải nén, chạy `python -B ai-local-assistant/qa/test_mock.py`. Kiểm tra Docker bằng `docker compose version`, GPU NVIDIA bằng `nvidia-smi`. Dùng k6 khi có địa chỉ môi trường test đã duyệt. Không đo năng lực thật qua server mock. Chỉ tiêu và kịch bản nằm trong [TEST_PLAN](TEST_PLAN.md).

## Prompt cho agent sau khi đọc tài liệu

Thay `<MÃ TASK>` bằng mã được giao ở trên, ví dụ mã bắt đầu của mình. Dùng lại cho từng task.

> Tôi là Quang, đang nhận <MÃ TASK> của UTBridora Local AI. Đọc AGENTS.md, ai-local-assistant/README.md, phiếu này và điều kiện mốc liên quan trong ai-local-assistant/team/IMPLEMENTATION_PLAN.md. Dùng mẫu bàn giao tại ai-local-assistant/team/HANDOFF.md. Xác minh branch, SHA, working tree và đầu vào của từng task. Nêu việc làm ngay, việc chờ ai, file dự kiến sửa, cách test và điều kiện bàn giao. Ở G0 trước khi có SHA chung chỉ rà soát và thử môi trường riêng. Ghi máy, phiên bản, lệnh, exit code, expected/actual. Giữ kín bộ test độc lập. Không đổi đáp án kỳ vọng, model hoặc cấu hình dùng chung để test qua. Chỉ thực hiện phần đã giao trên nhánh đúng, giữ nguyên thay đổi của người khác. Nếu thiếu đầu vào, ghi BLOCKED cho bước đó và làm tiếp phần độc lập. Báo mã task, file, lệnh, máy, version, kết quả thực tế, chế độ MOCK/RULE/REAL_MODEL/E2E, lỗi, cách chạy lại, rollback và người nhận. Không tự chuyển mốc, push, merge, deploy, trả phí hoặc tải dữ liệu ra ngoài.
