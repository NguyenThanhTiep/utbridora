"""Run a deterministic, offline baseline against a local UTBridora model package."""

from __future__ import annotations

import argparse
import json
import os
import time
from pathlib import Path


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--model-package",
        type=Path,
        default=os.environ.get("UTBRIDORA_MODEL_PACKAGE"),
        help="Local package directory containing manifest.json and base_model/.",
    )
    parser.add_argument("--max-new-tokens", type=int, default=128)
    args = parser.parse_args()

    if args.model_package is None:
        parser.error("set UTBRIDORA_MODEL_PACKAGE or pass --model-package")

    package = args.model_package.expanduser().resolve()
    manifest = json.loads((package / "manifest.json").read_text(encoding="utf-8"))
    base_path = package / "base_model"
    if manifest.get("base_model") != "Qwen/Qwen2.5-1.5B-Instruct":
        raise ValueError(f"Unexpected base model: {manifest.get('base_model')}")
    if not (base_path / "model.safetensors").is_file():
        raise FileNotFoundError(f"Base weights missing: {base_path / 'model.safetensors'}")

    # Offline flags are set before importing Hugging Face libraries.
    os.environ["HF_HUB_OFFLINE"] = "1"
    os.environ["TRANSFORMERS_OFFLINE"] = "1"
    os.environ["HF_HUB_DISABLE_TELEMETRY"] = "1"

    import torch
    from transformers import AutoModelForCausalLM, AutoTokenizer, BitsAndBytesConfig

    if not torch.cuda.is_available():
        raise RuntimeError("CUDA is unavailable; refusing to run this GPU baseline")

    device_name = torch.cuda.get_device_name(0)
    compute_dtype = torch.bfloat16 if torch.cuda.is_bf16_supported() else torch.float16
    quantization = BitsAndBytesConfig(
        load_in_4bit=True,
        bnb_4bit_quant_type="nf4",
        bnb_4bit_use_double_quant=True,
        bnb_4bit_compute_dtype=compute_dtype,
    )

    tokenizer = AutoTokenizer.from_pretrained(
        str(base_path), local_files_only=True
    )
    model = AutoModelForCausalLM.from_pretrained(
        str(base_path),
        quantization_config=quantization,
        device_map={"": 0},
        dtype=compute_dtype,
        local_files_only=True,
    )
    model.eval()

    question = (
        "[BASELINE-SYNTH-001, trang 1] Báo cáo thử nghiệm giả lập ghi nhận "
        "dịch vụ chạy cục bộ.\nCâu hỏi: Dịch vụ được mô tả là chạy ở đâu?"
    )
    messages = [
        {
            "role": "system",
            "content": (
                "Chỉ trả lời dựa trên đoạn văn được cung cấp. Trả lời ngắn gọn "
                "bằng tiếng Việt và ghi nguồn. Nếu thiếu căn cứ, hãy nói rõ."
            ),
        },
        {"role": "user", "content": question},
    ]
    rendered = tokenizer.apply_chat_template(
        messages, tokenize=False, add_generation_prompt=True
    )
    inputs = tokenizer(
        rendered, return_tensors="pt", add_special_tokens=False
    ).to("cuda:0")

    torch.cuda.reset_peak_memory_stats()
    torch.cuda.synchronize()
    start = time.perf_counter()
    with torch.inference_mode():
        output = model.generate(
            **inputs,
            do_sample=False,
            max_new_tokens=args.max_new_tokens,
            temperature=None,
            top_p=None,
            top_k=None,
            pad_token_id=tokenizer.eos_token_id,
        )
    torch.cuda.synchronize()
    elapsed = time.perf_counter() - start
    answer = tokenizer.decode(
        output[0, inputs["input_ids"].shape[1] :], skip_special_tokens=True
    )

    print(
        json.dumps(
            {
                "mode": "REAL_MODEL_BASELINE",
                "model": manifest["base_model"],
                "revision": manifest["model_revision"],
                "adapter_loaded": False,
                "offline": True,
                "torch": torch.__version__,
                "torch_cuda": torch.version.cuda,
                "gpu": device_name,
                "compute_dtype": str(compute_dtype),
                "question": question,
                "answer": answer,
                "generated_tokens": int(output.shape[1] - inputs["input_ids"].shape[1]),
                "generation_seconds": round(elapsed, 3),
                "peak_allocated_mib": round(
                    torch.cuda.max_memory_allocated() / 1024**2, 1
                ),
            },
            ensure_ascii=False,
            indent=2,
        )
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
