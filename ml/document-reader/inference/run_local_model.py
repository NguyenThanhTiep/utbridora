
import os

# Bắt buộc thư viện sử dụng dữ liệu local
os.environ["HF_HUB_OFFLINE"] = "1"
os.environ["TRANSFORMERS_OFFLINE"] = "1"
os.environ["HF_HUB_DISABLE_TELEMETRY"] = "1"

import argparse
import copy
import hashlib
import json
import time
from pathlib import Path

import torch
from transformers import (
    AutoTokenizer,
    AutoModelForCausalLM,
    BitsAndBytesConfig
)

from peft import (
    PeftModel,
    prepare_model_for_kbit_training
)

ROOT = Path(__file__).resolve().parent
BASE_PATH = ROOT / "base_model"
ADAPTER_PATH = ROOT / "adapter"

SYSTEM_PROMPT = (
    "Bạn là trợ lý AI phân tích tài liệu UT.Bridora. "
    "Chỉ sử dụng thông tin trong đoạn tài liệu được cung cấp. "
    "Trả lời ngắn gọn bằng tiếng Việt, ghi rõ nguồn. "
    "Nếu thiếu căn cứ, hãy thông báo và không suy đoán. "
    "Không tự quyết định duyệt hoặc từ chối hồ sơ."
)


# ========================================
# 1. KIỂM TRA TÍNH TOÀN VẸN
# ========================================

def verify_package():
    manifest_path = ROOT / "manifest.json"

    manifest = json.loads(
        manifest_path.read_text(encoding="utf-8")
    )

    print("Verifying model package...")

    for item in manifest["files"]:
        path = ROOT / item["path"]

        assert path.is_file(), (
            f"Missing file: {path}"
        )

        digest = hashlib.sha256()

        with path.open("rb") as file:
            for block in iter(
                lambda: file.read(1024 * 1024), b""
            ):
                digest.update(block)

        assert digest.hexdigest() == item["sha256"], (
            f"Invalid checksum: {path}"
        )

    print("PACKAGE INTEGRITY: PASS")


# ========================================
# 2. NẠP MÔ HÌNH LOCAL
# ========================================

def load_model():
    assert torch.cuda.is_available(), (
        "CUDA GPU is required for this package"
    )

    print("GPU:", torch.cuda.get_device_name(0))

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

    print("Loading local tokenizer...")

    tokenizer = AutoTokenizer.from_pretrained(
        str(BASE_PATH),
        local_files_only=True
    )

    print("Loading local base model...")

    base = AutoModelForCausalLM.from_pretrained(
        str(BASE_PATH),
        quantization_config=quantization_config,
        device_map={"": 0},
        dtype=compute_dtype,
        local_files_only=True
    )

    base = prepare_model_for_kbit_training(
        base,
        use_gradient_checkpointing=False
    )

    print("Loading fine-tuned adapter...")

    model = PeftModel.from_pretrained(
        base,
        str(ADAPTER_PATH),
        is_trainable=False,
        local_files_only=True
    )

    model.eval()
    model.config.use_cache = True

    print("UT.BRIDORA LOCAL AI v0.1: READY")

    return tokenizer, model


# ========================================
# 3. HÀM PHÂN TÍCH TÀI LIỆU
# ========================================

@torch.inference_mode()
def analyze_document(tokenizer, model, context, question):

    messages = [
        {
            "role": "system",
            "content": SYSTEM_PROMPT
        },
        {
            "role": "user",
            "content": (
                f"Tài liệu: {context}\n"
                f"Câu hỏi: {question}"
            )
        }
    ]

    text = tokenizer.apply_chat_template(
        messages,
        tokenize=False,
        add_generation_prompt=True
    )

    inputs = tokenizer(
        text,
        return_tensors="pt",
        add_special_tokens=False
    ).to("cuda:0")

    # Giới hạn đầu vào của phiên bản thử nghiệm
    if inputs["input_ids"].shape[1] > 2048:
        raise ValueError(
            "Đầu vào vượt 2048 token. "
            "Cần chia tài liệu hoặc sử dụng RAG."
        )

    config = copy.deepcopy(
        model.generation_config
    )

    config.do_sample = False
    config.max_new_tokens = 192
    config.temperature = 1.0
    config.top_p = 1.0
    config.top_k = 50
    config.pad_token_id = tokenizer.eos_token_id

    torch.cuda.synchronize()
    start = time.perf_counter()

    outputs = model.generate(
        **inputs,
        generation_config=config
    )

    torch.cuda.synchronize()

    elapsed = time.perf_counter() - start

    generated = outputs[
        0, inputs["input_ids"].shape[1]:
    ]

    answer = tokenizer.decode(
        generated,
        skip_special_tokens=True
    )

    return {
        "answer": answer,
        "seconds": round(elapsed, 3),
        "generated_tokens": len(generated)
    }


# ========================================
# 4. CHƯƠNG TRÌNH CHÍNH
# ========================================

def main():
    parser = argparse.ArgumentParser()

    parser.add_argument(
        "--smoke-test",
        action="store_true"
    )

    args = parser.parse_args()

    verify_package()

    tokenizer, model = load_model()

    # Chế độ kiểm thử tự động
    if args.smoke_test:
        context = (
            "[OFFLINE01, trang 1] Báo cáo thực tập tuần 4. "
            "Sinh viên đã cấu hình Docker Compose "
            "và kiểm tra kết nối cơ sở dữ liệu."
        )

        question = "Sinh viên đã thực hiện công việc gì?"

        result = analyze_document(
            tokenizer,
            model,
            context,
            question
        )

        print("\n===== OFFLINE SMOKE TEST =====")
        print("Document:", context)
        print("Question:", question)
        print("Answer:", result["answer"])
        print("Time:", result["seconds"], "seconds")
        print("OFFLINE INFERENCE EXECUTED")

        return

    # Chế độ hỏi đáp tương tác
    print("\nNhập exit để thoát chương trình.")

    while True:
        context = input("\nTài liệu: ").strip()

        if context.lower() == "exit":
            break

        if not context:
            print("Vui lòng cung cấp nội dung tài liệu.")
            continue

        question = input("Câu hỏi: ").strip()

        if question.lower() == "exit":
            break

        if not question:
            print("Vui lòng nhập câu hỏi.")
            continue

        try:
            result = analyze_document(
                tokenizer,
                model,
                context,
                question
            )

            print("\nAI:", result["answer"])
            print("Thời gian:", result["seconds"], "giây")

        except ValueError as error:
            print("Lỗi:", error)

    print("Đã đóng UT.Bridora Local AI.")


if __name__ == "__main__":
    main()
