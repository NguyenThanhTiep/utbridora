
import json
import math
import random
import time
from pathlib import Path

import torch

from transformers import (
    AutoTokenizer,
    AutoModelForCausalLM,
    BitsAndBytesConfig,
    set_seed
)

from peft import (
    LoraConfig,
    get_peft_model,
    prepare_model_for_kbit_training
)

# ========================================
# 1. CẤU HÌNH HUẤN LUYỆN
# ========================================

ROOT = Path(__file__).resolve().parents[1]

MODEL_ID = "Qwen/Qwen2.5-1.5B-Instruct"
MAX_LENGTH = 256

LEARNING_RATE = 1e-4
GRAD_ACCUMULATION = 4
EPOCHS = 3
MAX_STEPS = 30
SEED = 42

set_seed(SEED)

assert torch.cuda.is_available(), "CUDA unavailable"

revision = (
    ROOT / "configs" / "model_revision.txt"
).read_text(encoding="utf-8").strip()

run_id = f"full_{time.time_ns()}"

output_dir = ROOT / "outputs" / run_id
output_dir.mkdir(parents=True, exist_ok=False)

print("===== TRAINING CONFIG =====")
print("GPU:", torch.cuda.get_device_name(0))
print("Model:", MODEL_ID)
print("Revision:", revision)
print("Max length:", MAX_LENGTH)
print("Learning rate:", LEARNING_RATE)
print("Training steps:", MAX_STEPS)

compute_dtype = (
    torch.bfloat16
    if torch.cuda.is_bf16_supported()
    else torch.float16
)

print("Compute dtype:", compute_dtype)

# ========================================
# 2. NẠP DATASET
# ========================================

def load_jsonl(path):
    with path.open("r", encoding="utf-8") as file:
        return [
            json.loads(line)
            for line in file
            if line.strip()
        ]


train_data = load_jsonl(
    ROOT / "data" / "train.jsonl"
)

validation_data = load_jsonl(
    ROOT / "data" / "validation.jsonl"
)

assert len(train_data) == 40
assert len(validation_data) == 5

# Không đọc tập test trong quá trình train

print("Training samples:", len(train_data))
print("Validation samples:", len(validation_data))

# ========================================
# 3. NẠP TOKENIZER
# ========================================

tokenizer = AutoTokenizer.from_pretrained(
    MODEL_ID,
    revision=revision,
    local_files_only=True
)

if tokenizer.pad_token is None:
    tokenizer.pad_token = tokenizer.eos_token

# ========================================
# 4. CHUẨN BỊ TOKEN VÀ LABEL
# ========================================

def encode_sample(sample):
    prompt = sample["prompt"]
    completion = sample["completion"]

    full_text = tokenizer.apply_chat_template(
        prompt + completion,
        tokenize=False,
        add_generation_prompt=False
    )

    prompt_text = tokenizer.apply_chat_template(
        prompt,
        tokenize=False,
        add_generation_prompt=True
    )

    full_ids = tokenizer(
        full_text,
        add_special_tokens=False
    ).input_ids

    prompt_ids = tokenizer(
        prompt_text,
        add_special_tokens=False
    ).input_ids

    assert len(full_ids) <= MAX_LENGTH
    assert full_ids[:len(prompt_ids)] == prompt_ids

    # Chỉ tính Loss trên phần câu trả lời
    labels = (
        [-100] * len(prompt_ids)
        + full_ids[len(prompt_ids):]
    )

    assert any(x != -100 for x in labels)

    return {
        "input_ids": torch.tensor(
            [full_ids], dtype=torch.long
        ),
        "attention_mask": torch.ones(
            (1, len(full_ids)), dtype=torch.long
        ),
        "labels": torch.tensor(
            [labels], dtype=torch.long
        )
    }


train_samples = [
    encode_sample(x) for x in train_data
]

validation_samples = [
    encode_sample(x) for x in validation_data
]

# ========================================
# 5. TẢI MÔ HÌNH 4-BIT
# ========================================

quantization_config = BitsAndBytesConfig(
    load_in_4bit=True,
    bnb_4bit_quant_type="nf4",
    bnb_4bit_use_double_quant=True,
    bnb_4bit_compute_dtype=compute_dtype
)

print("\nLoading base model...")

model = AutoModelForCausalLM.from_pretrained(
    MODEL_ID,
    revision=revision,
    quantization_config=quantization_config,
    device_map={"": 0},
    dtype=compute_dtype,
    local_files_only=True
)

model.config.use_cache = False

# Chuẩn bị mô hình lượng tử hóa để huấn luyện
model = prepare_model_for_kbit_training(
    model,
    use_gradient_checkpointing=True,
    gradient_checkpointing_kwargs={
        "use_reentrant": False
    }
)

# ========================================
# 6. GẮN LORA ADAPTER
# ========================================

lora_config = LoraConfig(
    r=8,
    lora_alpha=16,
    lora_dropout=0.05,
    target_modules=["q_proj", "v_proj"],
    bias="none",
    task_type="CAUSAL_LM"
)

model = get_peft_model(model, lora_config)

model.print_trainable_parameters()

trainable_params = [
    p for p in model.parameters()
    if p.requires_grad
]

assert trainable_params

optimizer = torch.optim.AdamW(
    trainable_params,
    lr=LEARNING_RATE
)

# Giữ bản sao một tham số LoRA để kiểm tra
# thực sự có thay đổi trọng số hay không
tracked_name, tracked_param = next(
    (name, param)
    for name, param in model.named_parameters()
    if param.requires_grad and "lora_B" in name
)

weight_before = (
    tracked_param.detach().cpu().clone()
)

# ========================================
# 7. HÀM KIỂM TRA VALIDATION LOSS
# ========================================

def evaluate():
    model.eval()

    weighted_loss = 0.0
    total_tokens = 0

    with torch.no_grad():
        for sample in validation_samples:
            batch = {
                k: v.to("cuda:0")
                for k, v in sample.items()
            }

            outputs = model(**batch)

            loss = float(outputs.loss.item())

            assert math.isfinite(loss), (
                "Invalid validation loss"
            )

            count = int(
                (batch["labels"][:, 1:] != -100)
                .sum().item()
            )

            weighted_loss += loss * count
            total_tokens += count

    return weighted_loss / total_tokens


validation_before = evaluate()

print(
    "\nValidation loss before training:",
    round(validation_before, 4)
)

# ========================================
# 8. HUẤN LUYỆN THỬ 5 BƯỚC
# ========================================

model.train()
optimizer.zero_grad(set_to_none=True)

indices = []
rng = random.Random(SEED)

for epoch in range(EPOCHS):
    epoch_indices = list(range(len(train_samples)))
    rng.shuffle(epoch_indices)
    indices.extend(epoch_indices)

steps_per_epoch = (
    len(train_samples) // GRAD_ACCUMULATION
)

assert len(train_samples) % GRAD_ACCUMULATION == 0
assert len(indices) == MAX_STEPS * GRAD_ACCUMULATION

step_logs = []
epoch_logs = []
cursor = 0

torch.cuda.reset_peak_memory_stats()

start_time = time.perf_countr()


for step in range(1, MAX_STEPS + 1):
    accumulated_loss = 0.0

    for micro_step in range(GRAD_ACCUMULATION):
        sample_index = indices[cursor]
        cursor += 1

        sample = train_samples[sample_index]

        batch = {
            k: v.to("cuda:0")
            for k, v in sample.items()
        }

        outputs = model(**batch)
        raw_loss = outputs.loss

        if not torch.isfinite(raw_loss):
            raise RuntimeError("Training loss is NaN or Inf")

        accumulated_loss += raw_loss.item()

        loss = raw_loss / GRAD_ACCUMULATION
        loss.backward()

    grad_norm = torch.nn.utils.clip_grad_norm_(
        trainable_params,
        max_norm=1.0
    )

    if not torch.isfinite(grad_norm):
        raise RuntimeError("Invalid gradient norm")

    optimizer.step()
    optimizer.zero_grad(set_to_none=True)

    step_loss = (
        accumulated_loss / GRAD_ACCUMULATION
    )

    peak_vram = (
        torch.cuda.max_memory_allocated() / 1024**2
    )

    step_log = {
        "step": step,
        "loss": round(step_loss, 4),
        "grad_norm": round(float(grad_norm.item()), 4),
        "peak_allocated_vram_mib": round(peak_vram, 2)
    }

    step_logs.append(step_log)

    print(
        f"Step {step}/{MAX_STEPS} | "
        f"Loss: {step_loss:.4f} | "
        f"Grad norm: {grad_norm.item():.4f} | "
        f"Peak VRAM: {peak_vram:.2f} MiB"
    )

    if step % steps_per_epoch == 0:
        epoch_number = step // steps_per_epoch

        epoch_validation_loss = evaluate()

        epoch_logs.append({
            "epoch": epoch_number,
            "step": step,
            "validation_loss": epoch_validation_loss
        })

        print(
            f"===== EPOCH {epoch_number}/{EPOCHS} "
            f"COMPLETED ====="
        )

        print(
            "Validation Loss:",
            round(epoch_validation_loss, 4)
        )

        model.train()

torch.cuda.synchronize()

elapsed = time.perf_counter() - start_time

# ========================================
# 9. ĐÁNH GIÁ SAU HUẤN LUYỆN
# ========================================

validation_after = evaluate()

weight_after = (
    tracked_param.detach().cpu()
)

weight_change = float(
    (weight_after - weight_before)
    .abs().max().item()
)

assert weight_change > 0, (
    "Tracked LoRA weight did not change"
)

print("\n===== TRAINING RESULT =====")
print("Validation before:", validation_before)
print("Validation after:", validation_after)
print("Tracked weight:", tracked_name)
print("Weight change:", weight_change)
print("Training time:", round(elapsed, 2), "seconds")

# ========================================
# 10. LƯU TRỌNG SỐ ADAPTER
# ========================================

adapter_dir = output_dir / "adapter"

model.save_pretrained(
    adapter_dir,
    safe_serialization=True
)

tokenizer.save_pretrained(adapter_dir)

report = {
    "run_id": run_id,
    "model": MODEL_ID,
    "revision": revision,
    "mode": "full_training",
    "epochs": EPOCHS,
    "epoch_logs": epoch_logs,
    "max_length": MAX_LENGTH,
    "learning_rate": LEARNING_RATE,
    "lora_rank": 8,
    "lora_alpha": 16,
    "lora_dropout": 0.05,
    "gradient_accumulation": GRAD_ACCUMULATION,
    "training_steps": MAX_STEPS,
    "used_training_samples": cursor,
    "validation_samples": len(validation_samples),
    "validation_loss_before": validation_before,
    "validation_loss_after": validation_after,
    "tracked_weight_change": weight_change,
    "training_seconds": round(elapsed, 2),
    "peak_allocated_vram_mib": round(
        torch.cuda.max_memory_allocated() / 1024**2,
        2
    ),
    "step_logs": step_logs
}

report_file = output_dir / "training_report.json"

report_file.write_text(
    json.dumps(report, ensure_ascii=False, indent=2),
    encoding="utf-8"
)

print("\nAdapter saved:", adapter_dir)
print("Training report:", report_file)
print("QLORA FULL TRAINING SUCCESSFULLY")
