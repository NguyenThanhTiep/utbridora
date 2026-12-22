
import json
import time
from pathlib import Path

import torch
from huggingface_hub import HfApi
from transformers import (
    AutoTokenizer,
    AutoModelForCausalLM,
    BitsAndBytesConfig
)

ROOT = Path(__file__).resolve().parents[1]
MODEL_ID = "Qwen/Qwen2.5-1.5B-Instruct"

# 1. Kiểm tra GPU
assert torch.cuda.is_available(), "CUDA is not available"

print("GPU:", torch.cuda.get_device_name(0))

# 2. Xác định và lưu phiên bản mô hình
revision_file = ROOT / "configs" / "model_revision.txt"
revision_file.parent.mkdir(parents=True, exist_ok=True)

if revision_file.exists():
    revision = revision_file.read_text(encoding="utf-8").strip()
else:
    revision = HfApi().model_info(MODEL_ID).sha
    revision_file.write_text(revision, encoding="utf-8")

print("Model:", MODEL_ID)
print("Revision:", revision)

# 3. Cấu hình QLoRA 4-bit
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

# 4. Tải tokenizer
print("Loading tokenizer...")

tokenizer = AutoTokenizer.from_pretrained(
    MODEL_ID,
    revision=revision
)

# 5. Tải mô hình
print("Loading model...")

model = AutoModelForCausalLM.from_pretrained(
    MODEL_ID,
    revision=revision,
    quantization_config=quantization_config,
    device_map={"": 0},
    dtype=compute_dtype
)

model.eval()

print("MODEL LOADED SUCCESSFULLY")
print("Device:", model.device)

# 6. Dữ liệu kiểm thử
question = (
    "[HS01, trang 2] Đơn đăng ký thực tập. "
    "Họ tên: Nguyễn Văn A. Ký và ghi rõ họ tên. "
    "Chỉ dựa trên đoạn trích trên, hãy trả lời: "
    "Có đủ căn cứ để xác nhận sinh viên đã ký đơn "
    "hay chưa? Ghi rõ nguồn và không suy đoán."
)

messages = [
    {
        "role": "user",
        "content": question
    }
]

# 7. Chuyển câu hỏi thành token
text = tokenizer.apply_chat_template(
    messages,
    tokenize=False,
    add_generation_prompt=True
)

inputs = tokenizer(
    text,
    return_tensors="pt",
    add_special_tokens=False
).to(model.device)

# 8. Thực hiện suy luận
torch.cuda.synchronize()
start = time.perf_counter()

with torch.inference_mode():
    outputs = model.generate(
        **inputs,
        max_new_tokens=128,
        do_sample=False,
        pad_token_id=tokenizer.eos_token_id
    )

torch.cuda.synchronize()
elapsed = time.perf_counter() - start

# 9. Chuyển token thành câu trả lời
generated_tokens = outputs[
    0, inputs["input_ids"].shape[1]:
]

answer = tokenizer.decode(
    generated_tokens,
    skip_special_tokens=True
)

vram = round(
    torch.cuda.max_memory_allocated() / 1024**2, 2
)

print("\n===== QUESTION =====")
print(question)

print("\n===== ANSWER =====")
print(answer)

print("\n===== PERFORMANCE =====")
print("Inference time:", round(elapsed, 2), "seconds")
print("Peak allocated VRAM:", vram, "MiB")

# 10. Lưu kết quả thực nghiệm
report = {
    "model": MODEL_ID,
    "revision": revision,
    "gpu": torch.cuda.get_device_name(0),
    "quantization": "NF4 4-bit",
    "compute_dtype": str(compute_dtype),
    "question": question,
    "answer": answer,
    "inference_seconds": round(elapsed, 2),
    "peak_allocated_vram_mib": vram
}

report_dir = ROOT / "reports"
report_dir.mkdir(parents=True, exist_ok=True)

report_file = report_dir / (
    f"base_model_{time.time_ns()}.json"
)

report_file.write_text(
    json.dumps(report, ensure_ascii=False, indent=2),
    encoding="utf-8"
)

print("\nReport saved:", report_file)
