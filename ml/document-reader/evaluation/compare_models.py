
import json
import time
import copy
from pathlib import Path
from statistics import mean

import torch
from transformers import (
    AutoTokenizer,
    AutoModelForCausalLM,
    BitsAndBytesConfig,
    set_seed
)

from peft import (
    PeftModel,
    prepare_model_for_kbit_training
)

# ========================================
# 1. CẤU HÌNH THỰC NGHIỆM
# ========================================

ROOT = Path(__file__).resolve().parents[1]

MODEL_ID = "Qwen/Qwen2.5-1.5B-Instruct"

RUN_ID = "full_1797846906299598500"

ADAPTER_PATH = (
    ROOT / "outputs" / RUN_ID / "adapter"
)

TRAINING_REPORT = (
    ROOT / "outputs" / RUN_ID / "training_report.json"
)

MAX_NEW_TOKENS = 192
SEED = 42

set_seed(SEED)

assert torch.cuda.is_available(), "CUDA unavailable"

assert (
    ADAPTER_PATH / "adapter_model.safetensors"
).exists(), "Adapter weights not found"

assert (
    ADAPTER_PATH / "adapter_config.json"
).exists(), "Adapter configuration not found"

revision = (
    ROOT / "configs" / "model_revision.txt"
).read_text(encoding="utf-8").strip()

training_report = json.loads(
    TRAINING_REPORT.read_text(encoding="utf-8")
)

assert training_report["revision"] == revision

print("===== EVALUATION CONFIG =====")
print("GPU:", torch.cuda.get_device_name(0))
print("Model:", MODEL_ID)
print("Revision:", revision)
print("Adapter:", ADAPTER_PATH)

# ========================================
# 2. NẠP TẬP TEST ĐỘC LẬP
# ========================================

with (
    ROOT / "data" / "test.jsonl"
).open("r", encoding="utf-8") as file:
    test_samples = [
        json.loads(line)
        for line in file
        if line.strip()
    ]

assert len(test_samples) == 5

print("Test samples:", len(test_samples))

# ========================================
# 3. NẠP MÔ HÌNH VÀ TOKENIZER
# ========================================

compute_dtype = (
    torch.bfloat16
    if torch.cuda.is_bf16_supported()
    else torch.float16
)

quantization_config = BitsAndBytesConfig(
    load_in_4bit=True,
    bnb_4bit_quant_type="nf4",
    bnb_4bit_use_double_quant=True,
    bnb_4bit_compute_dtype=compute_dtype
)

LOCAL_MODEL_PATH = Path(
    r"D:\UTBridora-AI-Lab\hf-cache\hub"
    r"\models--Qwen--Qwen2.5-1.5B-Instruct"
    r"\snapshots"
) / revision

assert LOCAL_MODEL_PATH.exists(), (
    f"Local model not found: {LOCAL_MODEL_PATH}"
)

print("Local model path:", LOCAL_MODEL_PATH)

tokenizer = AutoTokenizer.from_pretrained(
    str(LOCAL_MODEL_PATH),
    local_files_only=True
)

print("Loading base model...")

base_model = AutoModelForCausalLM.from_pretrained(
    str(LOCAL_MODEL_PATH),
    quantization_config=quantization_config,
    device_map={"": 0},
    dtype=compute_dtype,
    local_files_only=True
)

# Chuẩn bị cùng kiểu mô hình đã dùng để train,
# nhưng không bật gradient checkpointing
base_model = prepare_model_for_kbit_training(
    base_model,
    use_gradient_checkpointing=False
)

print("Loading LoRA adapter...")

model = PeftModel.from_pretrained(
    base_model,
    ADAPTER_PATH,
    is_trainable=False,
    local_files_only=True
)

model.config.use_cache = True
model.eval()

print("MODEL AND ADAPTER LOADED SUCCESSFULLY")

# ========================================
# 4. CẤU HÌNH SINH CÂU TRẢ LỜI
# ========================================

generation_config = copy.deepcopy(
    model.generation_config
)

generation_config.do_sample = False
generation_config.max_new_tokens = MAX_NEW_TOKENS

generation_config.temperature = 1.0
generation_config.top_p = 1.0
generation_config.top_k = 50

generation_config.pad_token_id = (
    tokenizer.eos_token_id
)

# ========================================
# 5. HÀM SUY LUẬN
# ========================================

@torch.inference_mode()
def generate_answer(messages):
    formatted = tokenizer.apply_chat_template(
        messages,
        tokenize=False,
        add_generation_prompt=True
    )

    inputs = tokenizer(
        formatted,
        return_tensors="pt",
        add_special_tokens=False
    ).to("cuda:0")

    torch.cuda.synchronize()
    start = time.perf_counter()

    outputs = model.generate(
        **inputs,
        generation_config=generation_config
    )

    torch.cuda.synchronize()

    elapsed = time.perf_counter() - start

    new_tokens = outputs[
        0, inputs["input_ids"].shape[1]:
    ]

    answer = tokenizer.decode(
        new_tokens,
        skip_special_tokens=True
    )

    eos_ids = generation_config.eos_token_id

    if isinstance(eos_ids, int):
        eos_ids = [eos_ids]

    ended_with_eos = (
        len(new_tokens) > 0
        and int(new_tokens[-1]) in (eos_ids or [])
    )

    return {
        "answer": answer,
        "seconds": round(elapsed, 3),
        "generated_tokens": len(new_tokens),
        "hit_token_limit": (
            len(new_tokens) >= MAX_NEW_TOKENS
            and not ended_with_eos
        )
    }


# ========================================
# 6. CHẠY THỬ KHỞI ĐỘNG GPU
# ========================================

warmup = [
    {
        "role": "user",
        "content": "Hãy trả lời ngắn gọn: Xin chào."
    }
]

print("\nWarming up...")

with model.disable_adapter():
    generate_answer(warmup)

generate_answer(warmup)

# ========================================
# 7. SO SÁNH HAI MÔ HÌNH
# ========================================

results = []

for index, sample in enumerate(test_samples, start=1):

    print(f"\n===== TEST {index}/5 =====")
    print("ID:", sample["id"])
    print("Category:", sample["category"])

    messages = sample["prompt"]

    expected_answer = sample["completion"][0]["content"]

    # Đảo thứ tự chạy nhằm giảm ảnh hưởng
    # của việc mô hình nào được chạy trước
    if index % 2 == 1:
        with model.disable_adapter():
            base_result = generate_answer(messages)

        tuned_result = generate_answer(messages)

    else:
        tuned_result = generate_answer(messages)

        with model.disable_adapter():
            base_result = generate_answer(messages)

    print("\nQUESTION:")
    print(messages[-1]["content"])

    print("\nEXPECTED ANSWER:")
    print(expected_answer)

    print("\nBASE MODEL:")
    print(base_result["answer"])
    print("Time:", base_result["seconds"], "seconds")

    print("\nFINE-TUNED MODEL:")
    print(tuned_result["answer"])
    print("Time:", tuned_result["seconds"], "seconds")

    print(
        "Token limit reached:",
        "Base =", base_result["hit_token_limit"],
        "| Fine-tuned =", tuned_result["hit_token_limit"]
    )

    results.append({
        "id": sample["id"],
        "category": sample["category"],
        "prompt": messages,
        "expected_answer": expected_answer,
        "base_model": base_result,
        "fine_tuned_model": tuned_result,
        "manual_scores": {
            "base_model": None,
            "fine_tuned_model": None
        }
    })

# ========================================
# 8. TỔNG HỢP THỜI GIAN PHẢN HỒI
# ========================================

summary = {
    "model": MODEL_ID,
    "revision": revision,
    "adapter_run": RUN_ID,
    "test_samples": len(results),
    "max_new_tokens": MAX_NEW_TOKENS,
    "do_sample": False,
    "quantization": "NF4 4-bit",
    "compute_dtype": str(compute_dtype),
    "base_avg_seconds": round(mean(
        x["base_model"]["seconds"] for x in results
    ), 3),
    "tuned_avg_seconds": round(mean(
        x["fine_tuned_model"]["seconds"]
        for x in results
    ), 3),
    "quality_evaluation": "PENDING_MANUAL_REVIEW"
}

report = {
    "summary": summary,
    "results": results
}

# ========================================
# 9. LƯU KẾT QUẢ THỰC NGHIỆM
# ========================================

report_dir = ROOT / "reports"
report_dir.mkdir(parents=True, exist_ok=True)

report_file = (
    report_dir / f"comparison_{time.time_ns()}.json"
)

report_file.write_text(
    json.dumps(report, ensure_ascii=False, indent=2),
    encoding="utf-8"
)

print("\n===== EVALUATION SUMMARY =====")

for key, value in summary.items():
    print(f"{key}: {value}")

print("\nReport saved:", report_file)
print("MODEL COMPARISON SUCCESSFULLY")
