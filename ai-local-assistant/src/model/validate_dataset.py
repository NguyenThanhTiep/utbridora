"""Validate split JSONL files without fixed sample-count assumptions."""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
from collections import Counter
from pathlib import Path

MAX_LENGTH = 256  # Keep aligned with the reviewed PoC full trainer.
PILOT_CATEGORIES = {
    "document_recognition_extraction",
    "grounded_qa_citation",
    "document_summary",
    "insufficient_information",
    "intent_recognition",
    "multi_turn_dialogue",
    "draft_proposal",
    "authorization_boundary",
}
LEGACY_CATEGORIES = {
    "document_type",
    "extraction",
    "grounded_qa",
    "missing_information",
    "signature",
}
REQUIRED_BASE = {"id", "group_id", "category", "prompt", "completion"}
REQUIRED_PILOT = {
    "source_id",
    "source_version",
    "permission_status",
    "split",
    "review_status",
}


def load_jsonl(path: Path) -> list[dict]:
    rows = []
    for line_no, line in enumerate(path.read_text(encoding="utf-8-sig").splitlines(), 1):
        if not line.strip():
            continue
        try:
            rows.append(json.loads(line))
        except json.JSONDecodeError as exc:
            raise ValueError(f"{path}:{line_no}: invalid JSON: {exc}") from exc
    return rows


def normalized_input(row: dict) -> str:
    user_text = "\n".join(
        message.get("content", "")
        for message in row["prompt"]
        if message.get("role") == "user"
    )
    user_text = re.sub(r"\[[^\]]+,\s*(?:trang\s+\d+|mục\s+[^\]]+)\]", "", user_text)
    return " ".join(user_text.casefold().split())


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--train", type=Path, required=True)
    parser.add_argument("--validation", type=Path, required=True)
    parser.add_argument("--test", type=Path)
    parser.add_argument("--legacy-poc", action="store_true", help="Audit old PoC schema only.")
    parser.add_argument("--max-length", type=int, default=MAX_LENGTH)
    parser.add_argument("--tokenizer-dir", type=Path)
    args = parser.parse_args()

    paths = {"train": args.train, "validation": args.validation}
    if args.test:
        paths["test"] = args.test
    splits = {name: load_jsonl(path) for name, path in paths.items()}
    if any(not rows for rows in splits.values()):
        raise ValueError("Every provided split must contain at least one sample")

    tokenizer = None
    tokenizer_path = args.tokenizer_dir
    if tokenizer_path is None and os.environ.get("UTBRIDORA_MODEL_PACKAGE"):
        tokenizer_path = Path(os.environ["UTBRIDORA_MODEL_PACKAGE"]) / "base_model"
    if tokenizer_path:
        from transformers import AutoTokenizer

        tokenizer = AutoTokenizer.from_pretrained(
            str(tokenizer_path), local_files_only=True
        )

    all_ids: set[str] = set()
    all_inputs: set[str] = set()
    groups_by_split: dict[str, set[str]] = {}
    categories: Counter[str] = Counter()
    token_counts: dict[str, int] = {}
    for split_name, rows in splits.items():
        groups_by_split[split_name] = set()
        for row in rows:
            missing = REQUIRED_BASE - row.keys()
            if missing:
                raise ValueError(f"{split_name}: {row.get('id', '?')} missing {sorted(missing)}")
            if not isinstance(row["id"], str) or not row["id"].strip():
                raise ValueError(f"{split_name}: sample id must be a non-empty string")
            if row["id"] in all_ids:
                raise ValueError(f"Duplicate sample id: {row['id']}")
            all_ids.add(row["id"])
            if not isinstance(row["group_id"], str) or not row["group_id"].strip():
                raise ValueError(f"{row['id']}: group_id must be a non-empty string")
            groups_by_split[split_name].add(row["group_id"])
            if not isinstance(row["prompt"], list) or not row["prompt"] or not isinstance(row["completion"], list) or not row["completion"]:
                raise ValueError(f"{row['id']}: prompt/completion must be non-empty message arrays")
            if any(not isinstance(m, dict) or not m.get("role") or not isinstance(m.get("content"), str) or not m["content"].strip() for m in row["prompt"] + row["completion"]):
                raise ValueError(f"{row['id']}: each message needs role and non-empty content")

            if args.legacy_poc:
                if row["category"] not in LEGACY_CATEGORIES:
                    raise ValueError(f"{row['id']}: unknown legacy category {row['category']!r}")
            else:
                missing_pilot = REQUIRED_PILOT - row.keys()
                if missing_pilot:
                    raise ValueError(f"{row['id']}: missing pilot metadata {sorted(missing_pilot)}")
                if row["category"] not in PILOT_CATEGORIES:
                    raise ValueError(f"{row['id']}: unknown pilot category {row['category']!r}")
                if row["split"] != split_name:
                    raise ValueError(f"{row['id']}: row split {row['split']!r} != file split {split_name!r}")
                if row["source_id"] != row["group_id"]:
                    raise ValueError(f"{row['id']}: source_id must match the root source represented by group_id")
                if row["permission_status"] not in {"approved", "synthetic_approved"} or row["review_status"] != "approved":
                    raise ValueError(f"{row['id']}: source permission and sample review must be approved")

            categories[row["category"]] += 1
            normalized = normalized_input(row)
            if normalized in all_inputs:
                raise ValueError(f"Duplicate normalized input: {row['id']}")
            all_inputs.add(normalized)
            if tokenizer is not None:
                encoded = tokenizer.apply_chat_template(
                    row["prompt"] + row["completion"],
                    tokenize=True,
                    add_generation_prompt=False,
                )
                token_counts[row["id"]] = len(encoded)
                if len(encoded) > args.max_length:
                    raise ValueError(f"{row['id']}: {len(encoded)} tokens exceeds {args.max_length}")

    overlaps = []
    names = list(groups_by_split)
    for i, left in enumerate(names):
        for right in names[i + 1 :]:
            shared = groups_by_split[left] & groups_by_split[right]
            if shared:
                overlaps.append({"splits": [left, right], "groups": sorted(shared)})
    if overlaps:
        raise ValueError(f"group_id overlap across splits: {overlaps}")

    result = {
        "status": "PASS",
        "mode": "legacy_poc_audit" if args.legacy_poc else "pilot",
        "max_length": args.max_length,
        "token_check": "PASS" if tokenizer is not None else "SKIPPED_NO_LOCAL_TOKENIZER",
        "splits": {
            name: {"samples": len(rows), "groups": len(groups_by_split[name])}
            for name, rows in splits.items()
        },
        "total_samples": len(all_ids),
        "total_groups": len(set().union(*groups_by_split.values())),
        "categories": dict(sorted(categories.items())),
        "group_overlap": False,
        "duplicate_normalized_inputs": False,
        "token_range": (
            {"min": min(token_counts.values()), "max": max(token_counts.values())}
            if token_counts
            else None
        ),
    }
    print(json.dumps(result, ensure_ascii=False, indent=2))
    if tokenizer is None:
        print("NOTE: structural checks passed; token length was not evaluated.", file=sys.stderr)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
