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

**Chưa thể chốt split:** chưa có danh sách source/group Holdout; chưa có nguồn và quyền cho từng nhóm pilot; chưa có group list được duyệt. Sau khi nhận danh sách, cần loại/điều chỉnh mọi nhóm trùng trước, rồi chia group sang train/validation và ghi manifest. Không sinh biến thể trước khi group gốc được gán split.

## 5. Môi trường, baseline và giới hạn

- Python 3.11.9; PyTorch `2.14.1+cu126`; CUDA build 12.6 và `torch.cuda.is_available() == True` tại lần kiểm tra gần nhất.
- GPU RTX 4050 Laptop 6 GB; lần đọc NVIDIA-SMI trước đó còn 124 MiB VRAM. Đây là snapshot thay đổi theo tải máy, không phải cam kết dung lượng dùng được.
- PoC ghi model `Qwen/Qwen2.5-1.5B-Instruct`, revision `989aa7980e4cf806f80c7fef2b1adb7bc71aa306`. Chưa có package model trên máy nên chưa xác minh cache, checksum, adapter hay inference thật.
- Vì vậy chưa có baseline inference mới để báo. Không suy ra chất lượng model từ report training cũ.
- Đề xuất giới hạn trước mắt: pilot chỉ dùng nguồn giả lập/được duyệt; giữ Holdout ngoài pipeline; kiểm schema, ID/group trùng, source/citation, độ dài token và nội dung nhạy cảm; reviewer duyệt đáp án trước khi split được khóa.

## 6. Chờ xác nhận

1. Thuận/Quang cung cấp group/source list Holdout đã khóa để kiểm tra trùng (không cần nội dung test nếu chỉ cần ID/group).
2. Thuận xác nhận nguồn/quyền và quyết định từng category/mẫu PoC đủ điều kiện tái sử dụng; đặc biệt 10 mẫu `signature`.
3. Thuận duyệt schema/manifest và cách gán group theo nguồn gốc trước khi tạo pilot.
4. Có model package được cấp phép để kiểm checksum và chạy baseline/inference offline.

**Trạng thái công việc:** đã rà dữ liệu PoC ở chế độ chỉ đọc; chưa sinh biến thể, chưa tạo pilot 150 mẫu, chưa chạy training và chưa đưa dữ liệu ra ngoài.
