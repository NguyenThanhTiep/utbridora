
import json
import hashlib
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

PACKAGE_ROOT = Path(
    r"D:\UTBridora-AI-Lab\model-packages"
    r"\UTBridora-Local-AI-v0.1"
)

HF_CACHE = Path(
    r"D:\UTBridora-AI-Lab\hf-cache\hub"
)

RUN_ID = "full_1797846906299598500"

revision = (
    ROOT / "configs" / "model_revision.txt"
).read_text(encoding="utf-8").strip()

BASE_SOURCE = (
    HF_CACHE
    / "models--Qwen--Qwen2.5-1.5B-Instruct"
    / "snapshots"
    / revision
)

ADAPTER_SOURCE = (
    ROOT / "outputs" / RUN_ID / "adapter"
)

TRAINING_REPORT = (
    ROOT / "outputs" / RUN_ID / "training_report.json"
)

RUNTIME_SOURCE = (
    ROOT / "inference" / "run_local_model.py"
)

assert BASE_SOURCE.is_dir(), "Base model not found"
assert ADAPTER_SOURCE.is_dir(), "Adapter not found"
assert TRAINING_REPORT.is_file()
assert RUNTIME_SOURCE.is_file()

assert (BASE_SOURCE / "model.safetensors").is_file()
assert (ADAPTER_SOURCE / "adapter_model.safetensors").is_file()
assert (ADAPTER_SOURCE / "adapter_config.json").is_file()

training_metadata = json.loads(
    TRAINING_REPORT.read_text(encoding="utf-8")
)

assert training_metadata["revision"] == revision

if PACKAGE_ROOT.exists():
    raise FileExistsError(
        f"Package already exists: {PACKAGE_ROOT}"
    )

PACKAGE_ROOT.mkdir(parents=True)

# ========================================
# 1. SAO CHÉP MÔ HÌNH
# ========================================

print("Copying base model...")

shutil.copytree(
    BASE_SOURCE,
    PACKAGE_ROOT / "base_model",
    symlinks=False
)

print("Copying fine-tuned adapter...")

shutil.copytree(
    ADAPTER_SOURCE,
    PACKAGE_ROOT / "adapter",
    symlinks=False
)

shutil.copy2(
    RUNTIME_SOURCE,
    PACKAGE_ROOT / "run_local_model.py"
)

shutil.copy2(
    TRAINING_REPORT,
    PACKAGE_ROOT / "training_report.json"
)

# ========================================
# 2. LƯU THÔNG TIN MÔI TRƯỜNG
# ========================================

print("Saving environment information...")

environment = subprocess.check_output(
    [sys.executable, "-m", "pip", "freeze"],
    text=True
)

(
    PACKAGE_ROOT / "environment.txt"
).write_text(environment, encoding="utf-8")

# ========================================
# 3. TẠO MANIFEST VÀ CHECKSUM
# ========================================

print("Generating SHA-256 manifest...")

files = []
total_bytes = 0

for path in sorted(PACKAGE_ROOT.rglob("*")):
    if not path.is_file():
        continue

    digest = hashlib.sha256()

    with path.open("rb") as file:
        for block in iter(
            lambda: file.read(1024 * 1024), b""
        ):
            digest.update(block)

    size = path.stat().st_size
    total_bytes += size

    files.append({
        "path": path.relative_to(
            PACKAGE_ROOT
        ).as_posix(),
        "size_bytes": size,
        "sha256": digest.hexdigest()
    })

manifest = {
    "package_name": "UTBridora-Local-AI",
    "version": "0.1",
    "base_model": "Qwen/Qwen2.5-1.5B-Instruct",
    "model_revision": revision,
    "adapter_run": RUN_ID,
    "quantization": "NF4 4-bit at runtime",
    "runtime": "Transformers + PEFT",
    "file_count": len(files),
    "total_size_bytes": total_bytes,
    "files": files
}

(
    PACKAGE_ROOT / "manifest.json"
).write_text(
    json.dumps(manifest, ensure_ascii=False, indent=2),
    encoding="utf-8"
)

print("\n===== PACKAGE RESULT =====")
print("Package:", PACKAGE_ROOT)
print("Files:", len(files))
print(
    "Size:",
    round(total_bytes / 1024**3, 2),
    "GiB"
)
print("MODEL PACKAGE CREATED SUCCESSFULLY")
