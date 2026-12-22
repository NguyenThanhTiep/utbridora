
import json
from pathlib import Path
from collections import Counter

from transformers import AutoTokenizer

ROOT = Path(__file__).resolve().parents[1]
DATA_DIR = ROOT / "data"

MODEL_ID = "Qwen/Qwen2.5-1.5B-Instruct"
MAX_LENGTH = 512

# 1. Nạp đúng phiên bản tokenizer
revision = (
    ROOT / "configs" / "model_revision.txt"
).read_text(encoding="utf-8").strip()

print("Loading tokenizer...")

tokenizer = AutoTokenizer.from_pretrained(
    MODEL_ID,
    revision=revision,
    local_files_only=True
)

print("Tokenizer loaded successfully")
print("Model revision:", revision)


# 2. Hàm đọc JSONL
def load_jsonl(filename):
    path = DATA_DIR / filename

    with path.open("r", encoding="utf-8") as file:
        return [
            json.loads(line)
            for line in file
            if line.strip()
        ]


# 3. Kiểm tra từng mẫu
def validate_sample(sample):
    required_fields = [
        "id",
        "group_id",
        "category",
        "prompt",
        "completion"
    ]

    for field in required_fields:
        assert field in sample, (
            f"Missing field: {field}"
        )

    assert sample["id"].strip()
    assert sample["group_id"].strip()

    prompt = sample["prompt"]
    completion = sample["completion"]

    assert len(prompt) == 2
    assert prompt[0]["role"] == "system"
    assert prompt[1]["role"] == "user"

    assert len(completion) == 1
    assert completion[0]["role"] == "assistant"

    messages = prompt + completion

    for message in messages:
        assert message["content"].strip(), (
            f"Empty content: {sample['id']}"
        )

    # Kiểm tra nguồn xuất hiện trong tài liệu
    expected_source = (
        f"[{sample['group_id']}, trang 1]"
    )

    assert expected_source in prompt[1]["content"]
    assert expected_source in completion[0]["content"]

    # Áp dụng chat template của Qwen
    formatted_text = tokenizer.apply_chat_template(
        messages,
        tokenize=False,
        add_generation_prompt=False
    )

    input_ids = tokenizer(
        formatted_text,
        add_special_tokens=False
    ).input_ids

    prompt_text = tokenizer.apply_chat_template(
        prompt,
        tokenize=False,
        add_generation_prompt=True
    )

    prompt_ids = tokenizer(
        prompt_text,
        add_special_tokens=False
    ).input_ids

    token_count = len(input_ids)

    assert token_count <= MAX_LENGTH, (
        f"Sample {sample['id']} has "
        f"{token_count} tokens, exceeds {MAX_LENGTH}"
    )

    # Kiểm tra ranh giới prompt và completion
    assert input_ids[:len(prompt_ids)] == prompt_ids, (
        f"Prompt token mismatch: {sample['id']}"
    )

    assert len(input_ids) > len(prompt_ids), (
        f"Missing answer tokens: {sample['id']}"
    )

    return token_count


# 4. Kiểm tra từng tập dữ liệu
def validate_split(name, samples):
    print(f"\n===== {name.upper()} =====")

    assert samples, f"Empty dataset: {name}"

    ids = set()
    token_lengths = []

    for sample in samples:
        assert sample["id"] not in ids, (
            f"Duplicate ID: {sample['id']}"
        )

        ids.add(sample["id"])
        token_lengths.append(validate_sample(sample))

    result = {
        "samples": len(samples),
        "min_tokens": min(token_lengths),
        "max_tokens": max(token_lengths),
        "avg_tokens": round(
            sum(token_lengths) / len(token_lengths),
            2
        ),
        "over_limit": 0,
        "categories": dict(Counter(
            item["category"] for item in samples
        ))
    }

    for key, value in result.items():
        print(f"{key}: {value}")

    print("Status: PASS")

    return result


# 5. Đọc Dataset
train = load_jsonl("train.jsonl")
validation = load_jsonl("validation.jsonl")
test = load_jsonl("test.jsonl")
original = load_jsonl("dataset_vi.jsonl")

assert len(train) == 40
assert len(validation) == 5
assert len(test) == 5
assert len(original) == 50

# 6. Kiểm tra sự giao nhau giữa các tập
train_groups = {x["group_id"] for x in train}
val_groups = {x["group_id"] for x in validation}
test_groups = {x["group_id"] for x in test}

assert not train_groups & val_groups
assert not train_groups & test_groups
assert not val_groups & test_groups

all_samples = train + validation + test

all_ids = [x["id"] for x in all_samples]

assert len(all_ids) == len(set(all_ids))

assert {
    x["id"]: x for x in all_samples
} == {
    x["id"]: x for x in original
}

# 7. Kiểm tra trùng nội dung chính xác
questions = []

for item in all_samples:
    content = item["prompt"][-1]["content"]

    # Bỏ mã nguồn để không bỏ sót bản sao
    source = f"[{item['group_id']}, trang 1]"
    content = content.replace(source, "")

    normalized = " ".join(
        content.casefold().split()
    )

    questions.append(normalized)

assert len(questions) == len(set(questions)), (
    "Duplicate input content detected"
)

# 8. Thực hiện kiểm tra
report = {
    "model": MODEL_ID,
    "revision": revision,
    "max_length": MAX_LENGTH,
    "train": validate_split("train", train),
    "validation": validate_split(
        "validation", validation
    ),
    "test": validate_split("test", test),
    "total_samples": len(all_samples),
    "group_overlap": False,
    "exact_input_duplicates": False,
    "status": "PASS"
}

# 9. Lưu báo cáo kiểm tra
report_dir = ROOT / "reports"
report_dir.mkdir(parents=True, exist_ok=True)

report_file = report_dir / "dataset_validation.json"

report_file.write_text(
    json.dumps(report, ensure_ascii=False, indent=2),
    encoding="utf-8"
)

print("\n===== FINAL RESULT =====")
print("Total samples:", len(all_samples))
print("Group overlap: NONE")
print("Exact input duplicates: NONE")
print("Token limit:", MAX_LENGTH)
print("DATASET VALIDATION SUCCESSFULLY")
print("Report saved:", report_file)
