"""Build a local inference package without machine-specific paths in source."""

from __future__ import annotations

import argparse
import hashlib
import json
import shutil
from pathlib import Path


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--base-model", type=Path, required=True)
    parser.add_argument("--adapter", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--revision", required=True)
    parser.add_argument("--model-id", default="Qwen/Qwen2.5-1.5B-Instruct")
    parser.add_argument("--adapter-run", required=True)
    parser.add_argument("--environment-file", type=Path)
    args = parser.parse_args()

    base = args.base_model.expanduser().resolve()
    adapter = args.adapter.expanduser().resolve()
    output = args.output.expanduser().resolve()
    if not (base / "model.safetensors").is_file():
        raise FileNotFoundError(f"Base weights missing under {base}")
    for name in ("adapter_model.safetensors", "adapter_config.json"):
        if not (adapter / name).is_file():
            raise FileNotFoundError(f"Required adapter file missing: {adapter / name}")
    if output.exists():
        raise FileExistsError(f"Refusing to overwrite existing package: {output}")
    if not output.parent.is_dir():
        raise FileNotFoundError(f"Output parent directory does not exist: {output.parent}")

    output.mkdir()
    try:
        shutil.copytree(base, output / "base_model")
        shutil.copytree(adapter, output / "adapter")
        if args.environment_file:
            shutil.copy2(args.environment_file.expanduser().resolve(), output / "environment.txt")

        files = []
        total_bytes = 0
        for path in sorted(output.rglob("*")):
            if not path.is_file():
                continue
            relative = path.relative_to(output).as_posix()
            size = path.stat().st_size
            files.append({"path": relative, "size_bytes": size, "sha256": sha256(path)})
            total_bytes += size
        manifest = {
            "package_name": "UTBridora-Local-AI",
            "version": "draft",
            "base_model": args.model_id,
            "model_revision": args.revision,
            "adapter_run": args.adapter_run,
            "quantization": "NF4 4-bit at runtime",
            "runtime": "Transformers + PEFT",
            "file_count": len(files),
            "total_size_bytes": total_bytes,
            "files": files,
        }
        (output / "manifest.json").write_text(
            json.dumps(manifest, ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
        )
    except Exception:
        # Keep a partial package visible for manual inspection; never delete it here.
        raise

    print(f"Package created: {output}")
    print(f"Files: {len(files)}; bytes: {total_bytes}")
    print("Manifest: manifest.json (SHA-256 per copied file)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
