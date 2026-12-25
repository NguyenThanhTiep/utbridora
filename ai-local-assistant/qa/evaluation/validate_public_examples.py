"""Validate public illustrative JSON files only; no holdout or external calls."""
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
REQUIRED = {
    "manifest.example.json": {"dataset_version", "checksum", "created_by", "approved_by", "frozen_at", "case_count_actual", "classification"},
    "source_groups.example.json": {"source_groups", "classification"},
    "case.example.json": {"case_id", "dataset_version", "group_id", "severity", "source_location", "required_mode", "evaluation_method", "pass_conditions"},
}


def validate(files):
    for name, required in REQUIRED.items():
        missing = required - files[name].keys()
        if missing:
            raise ValueError(f"{name}: missing fields {sorted(missing)}")
        print(f"PASS {name}: required public-example fields")
    manifest = files["manifest.example.json"]
    groups = files["source_groups.example.json"]["source_groups"]
    case = files["case.example.json"]
    if manifest["classification"] != "public-synthetic-example" or files["source_groups.example.json"]["classification"] != "public-synthetic-example":
        raise ValueError("Examples must be public synthetic")
    if case["dataset_version"] != manifest["dataset_version"]:
        raise ValueError("case dataset_version must match manifest dataset_version")
    if not case["case_id"].startswith("PUBLIC-DEMO-") or not case["group_id"].startswith("PUBLIC-DEMO-"):
        raise ValueError("Example identifiers must be public")
    if len(groups) != 1 or groups[0].get("group_id") != case["group_id"]:
        raise ValueError("Example group reference mismatch")
    group_fields = {"group_id", "source", "version", "usage_rights", "classification", "approval_status"}
    if group_fields - groups[0].keys():
        raise ValueError("Example source group fields missing")
    if groups[0]["classification"] != "public-synthetic-example":
        raise ValueError("source group classification must be public synthetic")
    if manifest["case_count_actual"] != 0 or case["result"] != "NOT_RUN":
        raise ValueError("Public example must not report real holdout results")
    print("PASS public example linkage and NOT_RUN state")
    print("NOTE: basic checks only; not full JSON Schema validation or a model evaluation")


def main():
    files = {name: json.loads((HERE / name).read_text(encoding="utf-8-sig")) for name in REQUIRED}
    validate(files)


if __name__ == "__main__":
    main()
