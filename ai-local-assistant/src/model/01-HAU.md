# Hậu • Team A • Model & Training • LAI-M01–M05

**Nhánh feature/ai-training** · Xem [setup](../../docs/SETUP.md), [lịch bàn giao](../../team/IMPLEMENTATION_PLAN.md) và [contract](../../contracts/API_CONTRACT.md). Báo Thuận ngay khi thiếu đầu vào.

Sau khi đối chiếu SHA G0, nếu chưa có nhánh cá nhân, chạy `git switch -c feature/ai-training --no-track origin/feature/ai-local-assistant`. Kiểm tra `git status -sb` trước khi sửa.

[Về sơ đồ thư mục và phân công](../../README.md)

## Phần việc của Hậu theo G0–G5

Bấm vào mốc để xem ai cần kết quả của mình và điều kiện qua mốc. Làm phần độc lập trước. Báo Thuận khi thiếu đầu vào, ghi vào [bảng theo dõi](../../team/PROGRESS.md).

| Mốc và hạn đề xuất | Task và việc bắt đầu | Điều kiện cho bước tiếp theo | Đầu ra và người nhận |
|---|---|---|---|
| [G0](../../team/IMPLEMENTATION_PLAN.md#g0) · 22/12 → 23/12 09h | **M01** · Kiểm kê PoC 238eda6, model, tokenizer, adapter, checksum, GPU và CUDA. Báo rõ nếu thiếu gói. | Chạy thử PoC riêng khi có gói. Chờ SHA để tạo nhánh và chạy mock chung. | Gửi Thuận, Quang cấu hình máy và trạng thái gói. Gửi Hưng, Toàn giới hạn đầu vào. |
| [G1](../../team/IMPLEMENTATION_PLAN.md#g1) · 23/12 12h và 17h | **M01, M02** · 12h thử /ready và một /v1/analyze có context mẫu. Ghi kết quả model nền, revision, cấu hình, lỗi và tài nguyên. | Chỉ dùng nguồn được duyệt. Chia theo nhóm trước khi sinh biến thể, rà 50 mẫu cũ, kiểm trùng, tách metadata, trình duyệt pilot 100–250 mẫu. | Gửi Hưng, Toàn mẫu vào/ra lúc 12h. 17h giao Thuận, Quang manifest, baseline và thống kê từng tập. |
| [G2](../../team/IMPLEMENTATION_PLAN.md#g2) · 24/12 12h và 17h | **M03, M04, M05** · Khi có baseline, pilot duyệt và GPU, chạy thử SFT/QLoRA nhỏ, kiểm mask, seed, loss, VRAM rồi train. Chọn checkpoint bằng validation. | Nạp lại adapter trong tiến trình mới. Thử readiness, context hợp lệ, rỗng, quá giới hạn và khi bận. So cùng cấu hình trên validation. | 12h báo Hưng, Toàn phiên bản nào sẵn sàng. 17h gửi Quang checksum, lệnh nạp và so sánh sơ bộ. |
| [G3](../../team/IMPLEMENTATION_PLAN.md#g3) · 24/12 chiều → 25/12 12h | **M04, M05** · Cấp bản suy luận local đã xác định version. Thử thiếu bằng chứng, bận, dừng model và giới hạn context. | Nhận đoạn thực tế từ Hưng, phân loại lỗi sinh câu trả lời và lỗi chọn nguồn cùng Hưng. | Giao Toàn, Quang phản hồi, version và cách tái lập trường hợp sai. Không gắn nhãn tuned khi chỉ chạy base. |
| [G4](../../team/IMPLEMENTATION_PLAN.md#g4) · Chuẩn bị từ 23/12 → 25/12 17h | **M04, M05** · Đối chiếu mẫu 5 Java, đầu ra có cấu trúc, thiếu trường và giá trị sai với Toàn. Phân loại lỗi sinh tham số. | Chỉ tích hợp cách sinh không có context sau khi được duyệt. Kiểm thay đổi 5 → 7 và đầu ra lỗi. Không bịa đoạn nguồn. | Giao Toàn, Quang mẫu thật có version, giới hạn và cách tái lập. Báo chặn nếu chưa có provider phù hợp. |
| [G5](../../team/IMPLEMENTATION_PLAN.md#g5) · 26/12 → 27/12 17h | **M04, M05** · Chốt manifest model, tokenizer, adapter, checksum, cấu hình, seed, cách nạp và phục hồi. Bàn giao script so sánh. | Quang chạy bộ kín. Hỗ trợ tái hiện theo version đã khóa, không dùng test để chỉnh prompt hay chọn checkpoint. | Gửi Quang, Thuận báo cáo base, base + RAG, tuned + cùng RAG, lỗi, tốc độ và tài nguyên cho ca Q08. |

## Trình tự thực hiện

1. M01 — Đọc `git show origin/feature/ai-finetuning-hau:ml/document-reader/api/README.md`. Kiểm tra gói v0.1, revision, adapter, tokenizer, CUDA và checksum. Dùng môi trường riêng trên máy train. Thử model gốc rồi adapter sau khi nạp lại. Gửi Hưng và Toàn một request/response giả lập, trạng thái ready, giới hạn và lỗi bận ngay D1.
2. M02 — Dùng generate_dataset.py và validate_dataset.py làm điểm xuất phát. Rà soát 50 mẫu cũ trước khi tính vào pilot 100–250. Chia nhóm theo tài liệu và tình huống rồi mới sinh biến thể. Tách metadata khỏi prompt. Thuận và Quang giữ test riêng.
3. M03 — Dùng PyTorch, Transformers, PEFT và QLoRA theo PoC. Kiểm tra chat template, token budget, mask, seed, batch, loss và peak VRAM trên smoke run. Chọn checkpoint bằng validation. Lưu log kể cả lỗi. Tránh thay runtime giữa hai lần đo.
4. M04 — Giữ tương thích /v1/analyze. Chọn mã từ ml/document-reader trên nhánh nghiên cứu sau review. Đặt vào `ai-local-assistant/src/model/`, giữ cấu trúc api, inference, training, configs, evaluation và script data. Kiểm tra lại đường dẫn model và import. Loại đường dẫn máy riêng, pin dependency đã thử, công bố model revision, cách phục hồi và readiness. Chốt adapter riêng với Toàn cho intent/draft không có context. Không bịa context để qua validator.
5. M05 — So base và tuned trên cùng context, prompt, decoding, giới hạn sinh. Ghi từng trường sai, nguồn sai, tốc độ, RAM/VRAM, số mẫu. Đính kèm bảng chấm 12/20 và 17/20, giải thích trạng thái PENDING_MANUAL_REVIEW.

## Kiểm tra và bàn giao

Trên nhánh nghiên cứu, trong thư mục PoC ml/document-reader đã chuẩn bị đúng môi trường và `UTBRIDORA_MODEL_PACKAGE`, chạy:

```powershell
$env:HF_HUB_OFFLINE='1'
$env:TRANSFORMERS_OFFLINE='1'
$env:HF_HUB_DISABLE_TELEMETRY='1'
python -m uvicorn local_api:app --app-dir .\api --host 127.0.0.1 --port 18092 --workers 1 --no-access-log
```

Terminal khác kiểm tra `Invoke-RestMethod http://127.0.0.1:18092/ready`. Thử 1 context hợp lệ, 0 context, 5 context, cả page và section, nguồn sai, bận và ngắt mạng. Nộp manifest, log ẩn danh, bảng chấm và API mẫu cho Quang. Source và manifest vào PR, trọng số ở kho được duyệt.

## Prompt cho agent sau khi đọc tài liệu

Thay `<G>` bằng mốc Thuận giao, ví dụ `G2`. Dùng lại cho từng mốc.

> Tôi là Hậu, đang nhận <G> của UTBridora Local AI. Đọc AGENTS.md, ai-local-assistant/README.md, phiếu này và mục tương ứng trong ai-local-assistant/team/IMPLEMENTATION_PLAN.md. Xác minh branch, SHA, working tree và đầu vào của từng task. Nêu việc làm ngay, việc chờ ai, file dự kiến sửa, cách test và điều kiện bàn giao. Ở G0 trước khi có SHA chung chỉ rà soát và thử môi trường riêng. Đối chiếu PoC 238eda6, kiểm tra model, adapter, quyền dữ liệu và chế độ offline. Thiếu package thì dừng phép đo tương ứng. Không sửa Java hay RAG. Chỉ thực hiện phần đã giao trên nhánh đúng, giữ nguyên thay đổi của người khác. Nếu thiếu đầu vào, ghi BLOCKED cho bước đó và làm tiếp phần độc lập. Báo mã task, file, lệnh, máy, version, kết quả thực tế, chế độ MOCK/RULE/REAL_MODEL/E2E, lỗi, cách chạy lại, rollback và người nhận. Không tự chuyển mốc, push, merge, deploy, trả phí hoặc tải dữ liệu ra ngoài.
