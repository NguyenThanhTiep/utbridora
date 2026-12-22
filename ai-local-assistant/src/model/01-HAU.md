# Hậu • Team A • Model & Training • LAI-M01–M05

**Nhánh feature/ai-training** · Xem [setup](../../docs/SETUP.md), [lịch bàn giao](../../team/IMPLEMENTATION_PLAN.md) và [contract](../../contracts/API_CONTRACT.md). Báo Thuận ngay khi thiếu đầu vào.

Sau khi đối chiếu SHA G0, nếu chưa có nhánh cá nhân, chạy `git switch -c feature/ai-training --no-track origin/feature/ai-local-assistant`. Kiểm tra `git status -sb` trước khi sửa.

[Về sơ đồ thư mục và phân công](../../README.md)

[Trang giao việc và mẫu PR](../../team/HANDOFF.md) · [Các mốc G0–G5](../../team/IMPLEMENTATION_PLAN.md)

## Các task theo thứ tự thực hiện

**Bắt đầu LAI-M01.** PR đầu chỉ đưa phần mã suy luận đã rà soát và hướng dẫn chạy vào `src/model/` của Local AI. Thay đổi dữ liệu, huấn luyện và tích hợp provider có thể review ở các PR sau. Dùng Python 3.11, PyTorch, Transformers, PEFT, FastAPI và GPU/CUDA tương thích PoC.

### LAI-M01 · Xác minh baseline và giao diện local · G0–G1

1. Đọc `git show 238eda6:ml/document-reader/api/README.md`. Dùng `git ls-tree -r --name-only 238eda6 -- ml/document-reader` để chọn file. Lấy `api/`, `inference/` và config liên quan sau khi review import, đường dẫn máy cá nhân và model mặc định. Không copy `outputs/`, trọng số và JSONL nghiên cứu.
2. Kiểm Python, driver, CUDA, VRAM và mức dùng bộ nhớ. Đối chiếu checksum, model revision, tokenizer và thông số gói trên máy train. Trước khi chạy runner base của PoC, kiểm revision đã pin và cache local có đủ. Ghi rõ API đang nạp base hay adapter.
3. Chạy readiness và một yêu cầu có đoạn giả lập với nguồn đã biết. Thử profile không có mạng ngoài sau khi cache đủ gói. Nếu chưa có package, giao interface và request mẫu đã gắn nhãn, ghi BLOCKED cho kết quả thật.

**Đạt khi** người nhận chạy lại được cùng phiên bản và đọc được kết quả đúng dạng. **Giao D1 12h** request, response và giới hạn cho Hưng, Toàn. **D1 17h** giao manifest, thư viện, lệnh, lỗi và kết quả baseline cho Thuận, Quang.

### LAI-M02 · Chuẩn bị pilot · G1

1. Rà bộ 50 mẫu nghiên cứu cũ và quyền sử dụng nguồn. Dùng `data/generate_dataset.py` và `data/validate_dataset.py` làm tham chiếu. Tập pilot đề xuất 100–250 mẫu đã review. Ghi số thật và tập được duyệt.
2. Nhóm theo tài liệu hoặc tình huống, phân train/validation/test trước khi sinh biến thể. Kiểm không trùng `group_id`, thiếu nguồn, đáp án sai và metadata bị đưa vào prompt.
3. Phối hợp Thuận và Quang giữ bộ test cuối riêng trước khi train. Dùng validation chọn checkpoint.

**Đạt khi** có version, nguồn, quyền, thống kê split, kết quả validator và người duyệt. **Giao** Thuận phê duyệt trước M03, Quang nhận báo cáo split và phạm vi test.

### LAI-M03 · Huấn luyện SFT/QLoRA · G2

1. Bắt đầu sau khi M01 và M02 đủ bằng chứng, có GPU local và bộ pilot được duyệt. Đọc `training/train_qlora.py` và `training/train_qlora_full.py`; kiểm cấu hình, chat template, label mask, token budget, seed và VRAM.
2. Chạy một đợt smoke rồi mới tăng số mẫu. Ghi loss, checkpoint, cấu hình, dung lượng GPU và lỗi. Nạp adapter trong tiến trình mới và thử một mẫu validation trước khi phát hành.

**Đạt khi** có log thật, adapter nạp lại được, checksum và quy trình tái lập. **Giao** M04 đường dẫn gói đã duyệt, Quang phiên bản và log đã lọc. Thiếu GPU thì tiếp tục thử tích hợp bằng base nếu được, ghi rõ trạng thái M03.

### LAI-M04 · Cấp provider cho RAG và tích hợp · G2–G4

1. Giữ contract PoC /v1/analyze với 1–4 context, mỗi đoạn có ID, văn bản và đúng một page hoặc section. Cung cấp readiness, version và mã lỗi. Thử context thiếu, thừa, nguồn không hợp lệ, 503 khi bận và timeout phía client.
2. Nhận đoạn từ Hưng, xác minh nguồn trả về bám đoạn thật. Test lại với gói đã nạp mới trên máy nhận. Chỉ chạy PoC loopback vì chưa có xác thực dịch vụ.
3. Cùng Toàn và Thuận chốt cách sinh đề xuất cho câu chat không kèm file. Tách thử nghiệm đó khỏi /v1/analyze. Chỉ ghép theo phương án đã duyệt và test output có cấu trúc, thiếu trường và giá trị sai. Thiếu quyết định thì vẫn giao provider hỏi tài liệu.

**Đạt khi** Hưng và Toàn gọi lại được đúng mode, nhận nguồn và lỗi rõ. **Giao** phiên bản base/adapter, mẫu gọi và chi tiết giới hạn. Phần G4 có ca thực riêng.

### LAI-M05 · Đối chứng và bàn giao · G2–G5

1. So base, base + RAG và tuned + cùng RAG. Dùng cùng tập đầu vào, cấu hình sinh và context cho hai lần có RAG. Ghi trường đúng/sai, nguồn, lỗi, latency, RAM/VRAM, số mẫu.
2. Báo kết quả 12/20 → 17/20 cũ là nghiên cứu chờ review. Tách validation với bộ đánh giá độc lập do Quang chạy. Bàn giao manifest model, revision, adapter, checksum, seed, cấu hình và cách quay lại gói trước.

**Đạt khi** Quang tái lập được ca Q08 và bảng chấm tách theo chế độ. **Giao** Thuận bảng kết quả và giới hạn còn mở.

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

Thay `<MÃ TASK>` bằng mã được giao ở trên, ví dụ mã bắt đầu của mình. Dùng lại cho từng task.

> Tôi là Hậu, đang nhận <MÃ TASK> của UTBridora Local AI. Đọc AGENTS.md, ai-local-assistant/README.md, phiếu này và điều kiện mốc liên quan trong ai-local-assistant/team/IMPLEMENTATION_PLAN.md. Dùng mẫu bàn giao tại ai-local-assistant/team/HANDOFF.md. Xác minh branch, SHA, working tree và đầu vào của từng task. Nêu việc làm ngay, việc chờ ai, file dự kiến sửa, cách test và điều kiện bàn giao. Ở G0 trước khi có SHA chung chỉ rà soát và thử môi trường riêng. Đối chiếu PoC 238eda6, kiểm tra model, adapter, quyền dữ liệu và chế độ offline. Thiếu package thì dừng phép đo tương ứng. Không sửa Java hay RAG. Chỉ thực hiện phần đã giao trên nhánh đúng, giữ nguyên thay đổi của người khác. Nếu thiếu đầu vào, ghi BLOCKED cho bước đó và làm tiếp phần độc lập. Báo mã task, file, lệnh, máy, version, kết quả thực tế, chế độ MOCK/RULE/REAL_MODEL/E2E, lỗi, cách chạy lại, rollback và người nhận. Không tự chuyển mốc, push, merge, deploy, trả phí hoặc tải dữ liệu ra ngoài.
