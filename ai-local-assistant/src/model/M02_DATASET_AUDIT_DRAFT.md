# LAI-M02 · Rà soát dataset PoC và kế hoạch pilot (bản nháp)

**Người phụ trách:** Hậu · **Nguồn đối chiếu:** commit `238eda68c2ac88b1cdbf8ab322763608ebb61f52` · **Trạng thái:** REVIEW, chưa duyệt dùng cho pilot.

## 1. Kết quả kiểm kê PoC

| File | Số dòng/mẫu | Vai trò theo cấu hình PoC |
|---|---:|---|
| `data/dataset_vi.jsonl` | 50 | Tập tổng hợp |
| `data/train.jsonl` | 40 | Train |
| `data/validation.jsonl` | 5 | Validation |
| `data/test.jsonl` | 5 | Test PoC cũ, không phải Holdout chính thức |

Đã đối chiếu nội dung các file trong Git object của commit PoC. `dataset_vi.jsonl` có 50 ID duy nhất `QA001`–`QA050`, 50 `group_id` duy nhất `DOC001`–`DOC050`, và category: `document_type` 10, `extraction` 10, `grounded_qa` 10, `missing_information` 10, `signature` 10. Schema hiện có là `id`, `group_id`, `category`, `prompt`, `completion`.

Generator tạo các đoạn tài liệu giả lập trực tiếp trong mã Python, gán source marker dạng `[DOCnnn, trang 1]`, rồi ghi JSONL. Chưa thấy manifest nguồn/quyền trong PoC. Vì vậy có thể xác minh nội dung được tạo bởi generator, nhưng **chưa xác minh quyền sử dụng hoặc phê duyệt nội dung**. Chưa có danh sách Holdout source/group để đối chiếu trùng.

Generator dùng seed 42 và tách 40/5/5 theo các `group_id` trước khi shuffle. Tuy nhiên mỗi mẫu đang có một `group_id` riêng; thiết kế này không đại diện trường hợp nhiều mẫu hoặc paraphrase phát sinh từ cùng một tài liệu/tình huống. Không tái sử dụng quy tắc tạo group đó cho pilot mới.

### Lịch sử sử dụng được xác minh trong PoC

- Full trainer đọc `train.jsonl` và `validation.jsonl`, assert lần lượt 40 và 5 mẫu; comment nêu không đọc tập test khi train.
- Training report ghi `used_training_samples: 120`, `validation_samples: 5`, `epochs: 3`. Trainer dùng 40 mẫu train trong mỗi epoch, nên 120 là lượt mẫu tích lũy qua 3 epoch, không phải 120 mẫu duy nhất. Các ID duy nhất ở train vẫn là 40.
- 5 mẫu validation đã được dùng làm validation. 5 mẫu test PoC được tách riêng trong code; không gọi chúng là Holdout chính thức.
- Chưa xác minh việc các mẫu/nhóm này có trùng 90 tình huống Holdout đang được Thuận và Quang khóa hay không. Chưa đưa mẫu cũ vào pilot.

## 2. Ánh xạ category cũ sang pilot mới

| Category PoC | Số | Nhận xét sơ bộ |
|---|---:|---|
| `document_type` | 10 | Có thể ứng viên cho nhận diện tài liệu; cần review đáp án/source |
| `extraction` | 10 | Có thể ứng viên cho trích xuất; cần review đáp án/source |
| `grounded_qa` | 10 | Có thể ứng viên cho hỏi đáp có căn cứ; cần review nguồn/citation |
| `missing_information` | 10 | Có thể ứng viên cho thiếu dữ kiện; cần kiểm tra hành vi chống bịa |
| `signature` | 10 | Không có category tương ứng rõ trong phân bổ pilot; để riêng chờ Thuận duyệt |

Đây chỉ là phân loại ứng viên, không phải quyết định tái sử dụng. Cần kiểm nội dung từng mẫu, source, đáp án, quyền, trùng Holdout và mục tiêu pilot trước khi chốt.

## 3. Manifest/schema đề xuất để review

Manifest cấp dataset nên ghi tối thiểu:

```json
{
  "dataset_id": "utbridora-pilot-v1-draft",
  "dataset_version": "draft",
  "source_id": "SOURCE_ID_PENDING",
  "source_version": "SOURCE_VERSION_PENDING",
  "group_id": "GROUP_ID_PENDING",
  "permission_status": "pending_review",
  "split": "pending_review",
  "review_status": "pending_review"
}
```

Schema JSONL mẫu (minh họa tổng hợp, không phải dữ liệu đã duyệt):

```json
{"id":"PILOT-ILLUSTRATION-001","group_id":"SYNTH-SCENARIO-001","category":"grounded_qa","source_id":"SYNTH-SCENARIO-001","source_version":"synthetic-v1","permission_status":"synthetic_pending_review","split":"pending_review","prompt":[{"role":"user","content":"Tài liệu: [SYNTH-SCENARIO-001, mục Thời hạn] Hồ sơ cần nộp trước ngày 30/06/2027.\nCâu hỏi: Hạn nộp hồ sơ là khi nào?"}],"completion":[{"role":"assistant","content":"Hạn nộp hồ sơ là ngày 30/06/2027. Nguồn: [SYNTH-SCENARIO-001, mục Thời hạn]."}],"review_status":"illustration_only"}
```

`group_id` phải định danh tài liệu/tình huống nguồn gốc. Các câu hỏi, cách diễn đạt lại và biến thể cùng nguồn dùng chung group. Không tạo sample ID thay cho group ID. Giá trị `pending_review` không được coi là phê duyệt.

## 4. Split pilot dự kiến

Theo chỉ đạo hiện tại, pilot mục tiêu 150 mẫu: 120 train, 30 validation (80/20 theo số mẫu). Holdout 90 tình huống ở ngoài dataset và do Thuận/Quang quản lý. Mục tiêu ban đầu khoảng 50 group, 40 train và 10 validation, trung bình 3 mẫu/group, nhưng ưu tiên giữ nguyên group và không ép tỷ lệ nếu xung đột.

**Split hiện là đề xuất, chưa phải split cuối:** đã gán 40 group/120 mẫu target vào train và 10 group/30 mẫu target vào validation bằng seed 42 ở cấp root group. Chưa có nguồn/quyền từng nhóm và chưa có phản hồi overlap Holdout từ Quang. Thuận cần duyệt sau khi Quang đối chiếu; không sinh biến thể trước khi duyệt.

## 5. Môi trường, baseline và giới hạn

- **Đã xác minh package local:** `D:\UTBridora-AI-Lab\model-packages\UTBridora-Local-AI-v0.1`, model `Qwen/Qwen2.5-1.5B-Instruct`, revision `989aa7980e4cf806f80c7fef2b1adb7bc71aa306`. Manifest khai 20 file/3,119,226,677 bytes; kiểm tra file tồn tại, size và SHA-256 cho kết quả 20/20 khớp.
- **Đã xác minh cache local:** snapshot revision trên tồn tại. Environment PoC cũ `D:\UTBridora-AI-Lab\.venv` là Python 3.11.9, PyTorch `2.10.0+cu126`, CUDA build 12.6, Transformers 4.57.3, PEFT 0.18.1, bitsandbytes 0.49.2. Dùng environment này cho baseline thay vì Python 3.11 global đang có stack phiên bản khác.
- **Đã chạy REAL_MODEL_BASELINE offline, base only:** một context tổng hợp, answer “Dịch vụ được mô tả là chạy cục bộ.”, 12 token, generation 1.213 giây, peak allocated 1,143.9 MiB, GPU RTX 4050 Laptop. Chưa nạp adapter; đây là smoke baseline duy nhất, không phải đánh giá chất lượng.
- **Đã chạy adapter PoC riêng, offline:** package self-check báo `PACKAGE INTEGRITY: PASS`; runner nạp base + adapter và trả lời đúng fixture tổng hợp trong 3.462 giây. Đây là smoke adapter, không phải baseline và không phải benchmark.
- GPU trước baseline: 5,921 MiB free; sau baseline: 5,921 MiB free, 0 MiB used tại các lần lấy mẫu. Số liệu thay đổi theo ứng dụng đang chạy.
- Script tái lập trong repo: `run_base_model.py`; chạy với `UTBRIDORA_MODEL_PACKAGE` trỏ tới package hoặc `--model-package`. Script đặt offline flags, dùng `local_files_only=True`, kiểm model ID và chạy base model không adapter.
- `package_model.py` mới nhận đường dẫn base/adapter/output/revision qua CLI, từ chối ghi đè output đã tồn tại và tạo manifest SHA-256; chưa chạy copy/repackage để tránh tạo bản sao gói multi-GB không cần thiết.
- Môi trường Python 3.11 riêng trong repo trước đó có Transformers 5.27.1, PyTorch 2.14.1; không dùng nó để chạy package PoC do khác stack đã ghi trong `environment.txt`.
- Đề xuất giới hạn trước mắt: pilot chỉ dùng nguồn giả lập/được duyệt; giữ Holdout ngoài pipeline; kiểm schema, ID/group trùng, source/citation, độ dài token và nội dung nhạy cảm; reviewer duyệt đáp án trước khi split được khóa.

## 6. Chờ xác nhận

1. Thuận/Quang cung cấp group/source list Holdout đã khóa để kiểm tra trùng (không cần nội dung test nếu chỉ cần ID/group).
2. Thuận xác nhận nguồn/quyền và quyết định từng category/mẫu PoC đủ điều kiện tái sử dụng; đặc biệt 10 mẫu `signature`.
3. Thuận duyệt schema/manifest và cách gán group theo nguồn gốc trước khi tạo pilot.
4. Thuận review kết quả package/baseline M01 và duyệt danh sách pilot/split trước khi sinh biến thể hoặc training.

**Trạng thái công việc:** đã rà dữ liệu PoC ở chế độ chỉ đọc; chưa sinh biến thể, chưa tạo pilot 150 mẫu, chưa chạy training và chưa đưa dữ liệu ra ngoài.

## 7. Pipeline validator mới (đang triển khai)

- `validate_dataset.py` bỏ điều kiện số lượng cố định 40/5/5; nhận file train/validation và test tùy chọn.
- Giới hạn mặc định 256 token, thống nhất với full trainer PoC; dùng tokenizer local nếu truyền `--tokenizer-dir` hoặc đặt `UTBRIDORA_MODEL_PACKAGE`.
- Pilot mode yêu cầu metadata source/version/permission/review/split; chỉ nhận sample đã approved và category pilot đã chốt; kiểm ID/input trùng và group overlap giữa các split.
- `--legacy-poc` chỉ dùng audit schema cũ, không nới chính sách cho pilot.
- `pilot_manifest.template.json` là khung chờ review, chưa có nguồn/group thực tế. Không sinh sample hoặc paraphrase.
- `pilot_source_groups_draft.json` đề xuất 50 group synthetic, phân bổ target mẫu cộng đúng 150 theo tám category Thuận đã chốt. Đã gán split đề xuất seed 42: train 40 group/120 mẫu target, validation 10 group/30 mẫu target. Mọi group còn `pending_review`; split còn `pending_holdout_crosscheck_and_leader_approval`; chưa có biến thể. Gửi manifest này cho Thuận/Quang đối chiếu trước.
- Đã chạy validator ở `--legacy-poc` với ba JSONL đọc tạm trực tiếp từ commit PoC và tokenizer local: PASS, train 40/40 groups, validation 5/5, test 5/5, không overlap, không duplicate normalized input, token 146–189 (giới hạn 256).
