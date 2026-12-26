# LAI-M01 · Baseline và API PoC local

**Branch:** `feature/ai-training` · **Source HEAD lúc chạy:** `5c921e274942b63f3db7b4b934c117835f8213ae` · **Mode:** REAL_MODEL, local/offline, fixture tổng hợp.

## Package và môi trường

- Package local: `D:\UTBridora-AI-Lab\model-packages\UTBridora-Local-AI-v0.1`.
- Manifest model: `Qwen/Qwen2.5-1.5B-Instruct`, revision `989aa7980e4cf806f80c7fef2b1adb7bc71aa306`; 20 entries, 3,119,226,677 bytes.
- Đã kiểm size và SHA-256 toàn bộ 20/20 file theo manifest: không thiếu file, không mismatch.
- Cache snapshot revision này tồn tại trên máy.
- Environment đã dùng: `D:\UTBridora-AI-Lab\.venv`, Python 3.11.9, PyTorch 2.10.0+cu126, CUDA build 12.6, Transformers 4.57.3, PEFT 0.18.1, bitsandbytes 0.49.2.
- GPU trước/sau các lần chạy: RTX 4050 Laptop 6 GB; lấy mẫu NVIDIA-SMI 0 MiB used, 5,921 MiB free, 0% utilization. Đây là snapshot.

## Chạy thật

### Base baseline, không adapter

Lệnh:

```powershell
$env:UTBRIDORA_MODEL_PACKAGE = 'D:\path\to\approved\UTBridora-Local-AI-v0.1'
python ai-local-assistant/src/model/run_base_model.py
```

Kết quả lần đo: offline `true`; answer “Dịch vụ được mô tả là chạy cục bộ.”; 12 generated tokens; 1.213 giây generation; peak allocated 1,143.9 MiB. Đây là một smoke baseline, không phải benchmark/chấm chất lượng.

### Adapter PoC offline

Package runner xác minh manifest (`PACKAGE INTEGRITY: PASS`), nạp base + adapter và trả lời fixture tổng hợp với citation đúng; 3.462 giây theo runner PoC. Đây là smoke adapter riêng, không gộp với baseline.

### API `/v1/analyze`

API bind loopback `127.0.0.1:18092`, nạp adapter PoC. `/ready` trả model/revision, local mode, adapter loaded và offline enabled.

Request đã chạy:

```json
{
  "question": "Dịch vụ chạy ở đâu?",
  "contexts": [
    {
      "id": "BASELINE-SYNTH-001",
      "page": 1,
      "text": "Báo cáo thử nghiệm giả lập ghi nhận dịch vụ chạy cục bộ."
    }
  ]
}
```

Response rút gọn từ lần chạy thật:

```json
{
  "status": "success",
  "model": "Qwen/Qwen2.5-1.5B-Instruct",
  "answer": "Dịch vụ chạy cục bộ. Nguồn: [BASELINE-SYNTH-001, trang 1].",
  "sources": ["[BASELINE-SYNTH-001, trang 1]"],
  "source_check": "matched",
  "seconds": 2.636,
  "generated_tokens": 28
}
```

Một request đầu gửi qua PowerShell serialization lỗi parse; request JSON literal và Python urllib chạy thành công. Không tính request lỗi format đó là lỗi model.

### Ba context development R01 của Hưng

Đã đọc `R01_CONTEXT.json` và `R01_MAPPING.json` từ Downloads; ID khớp 3/3. Gửi riêng từng context với câu hỏi trực tiếp do người chạy smoke đặt (Hưng chưa gửi expected answer/rubric):

| Context | Kết quả nội dung | Citation/API check | Giây |
|---|---|---|---:|
| `DEV-R01-PDF-P2` | Trả đúng hạn 14/05/2027 | `matched`, source PDF trang 2 | 3.560 |
| `DEV-R01-DOCX-B7-T1-R2` | Trả đúng vị trí, 03 sinh viên, viết ca kiểm thử | `missing`: model chỉ nêu ID, bỏ section | 4.761 |
| `DEV-R01-TXT-L7` | Trả đúng báo trước ít nhất 24 giờ | `missing`: model chỉ nêu ID, bỏ section | 3.176 |

API được chỉnh để một ID đã biết nhưng citation thiếu locator trả `missing`; chỉ ID ngoài context mới là `unknown_reference`. DOCX/TXT answer có vẻ bám đoạn được cung cấp, nhưng chưa có gold answer của Hưng nên chưa chấm accuracy. Mapping có SHA-256 nguồn, nhưng file PDF/DOCX/TXT gốc không nằm trong hai JSON được gửi nên chưa tự xác minh hash file.

## Cảnh báo/giới hạn

- `local_api.py` không có service authentication và chưa đặt timeout phía server; chỉ bind loopback. Khóa suy luận trả 503 nếu model bận. Client cần timeout riêng, không retry liên tục.
- API `/v1/analyze` hiện giữ response fields PoC. `/ready` cung cấp revision và adapter state.
- Ba JSON context R01 được thử trực tiếp từ Downloads, không copy vào repo và không đưa vào training. Cần Hưng gửi expected answer/rubric và xác nhận hash nguồn; không cần đưa nội dung Holdout.
- `package_model.py` là bản CLI portable thay đường dẫn D cố định trong PoC; chưa chạy copy/repackage vì package hiện tại đủ và repackage sẽ tạo thêm bản sao multi-GB.
- Chưa chạy tập đánh giá baseline/Holdout; kết quả trên chỉ chứng minh đường chạy local và dạng request/response.
