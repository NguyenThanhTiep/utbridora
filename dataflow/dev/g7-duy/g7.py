"""Owned G7 development tooling. No access to another project's runtime."""
from __future__ import annotations

import argparse
import ctypes
import datetime as dt
import hashlib
import json
import math
import os
from pathlib import Path
import re
import shutil
import socket
import subprocess
import uuid

ROOT = Path(__file__).resolve().parents[3]
BASE = "31f129e69e739f1483acba1eeb09f8f86215aa06"
BRANCH = "feature/utb-dataflow-g7-duy"
TARGET = ROOT / "dataflow/runtime/target"
ACTIVE = TARGET / "g7-duy-active.json"


def git(*args: str) -> str:
    return subprocess.check_output(["git", *args], cwd=ROOT, text=True, encoding="utf-8").strip()


def write_json(path: Path, value: object) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(path.suffix + ".pending")
    temporary.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    temporary.replace(path)


def now() -> str:
    return dt.datetime.now(dt.timezone.utc).isoformat()


def no_links(path: Path) -> None:
    for candidate in [path, *path.parents]:
        if candidate.exists():
            info = candidate.lstat()
            if candidate.is_symlink() or getattr(info, "st_file_attributes", 0) & 0x400:
                raise RuntimeError(f"Reparse/symlink path rejected: {candidate}")


def memory() -> dict:
    result = {"at": now(), "physicalTotalBytes": None, "physicalAvailableBytes": None,
              "swap": "UNKNOWN", "dockerCgroup": "UNKNOWN", "jvm": "UNKNOWN"}
    if os.name == "nt":
        class Status(ctypes.Structure):
            _fields_ = [("length", ctypes.c_ulong), ("load", ctypes.c_ulong)] + [
                (key, ctypes.c_ulonglong) for key in
                ("total", "available", "pageTotal", "pageAvailable", "virtualTotal", "virtualAvailable", "extended")]
        status = Status()
        status.length = ctypes.sizeof(status)
        if ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(status)):
            result.update(physicalTotalBytes=status.total, physicalAvailableBytes=status.available)
    total, available = result["physicalTotalBytes"], result["physicalAvailableBytes"]
    result["warningBytes"] = math.ceil(total * 5 / 100) if total else None
    result["ramSignal"] = "UNKNOWN" if available is None else (
        "RAM_WARNING" if available <= result["warningBytes"] else "ABOVE_WARNING_THRESHOLD")
    # R2: unknown/below 5% is an observation, never an admission failure.
    return result


def current() -> tuple[dict, Path]:
    value = json.loads(ACTIVE.read_text(encoding="utf-8"))
    run = (TARGET / value["runId"]).resolve()
    no_links(run)
    if run.parent != TARGET.resolve() or not run.name.startswith("g7-duy-"):
        raise RuntimeError("Invalid owned runtime path")
    intent = json.loads((run / "intent.json").read_text(encoding="utf-8"))
    if intent["ownerId"] != value["ownerId"] or intent["repositoryRoot"] != str(ROOT):
        raise RuntimeError("Runtime ownership mismatch")
    return intent, run


def initialize() -> None:
    no_links(ROOT)
    if subprocess.run(['git','merge-base','--is-ancestor',BASE,'HEAD'],cwd=ROOT,capture_output=True).returncode:
        raise RuntimeError('Source must descend from the approved G7 handover')
    remote = git('remote','get-url','origin')
    if remote not in ['https://github.com/NguyenThanhTiep/utbridora.git','git@github.com:NguyenThanhTiep/utbridora.git']:
        raise RuntimeError('Unexpected repository origin')
    if ACTIVE.exists():
        intent, run = current()
        print(json.dumps({"resume": True, "runId": intent["runId"], "checkpoint": str(run / "checkpoint.json")}))
        return
    ignored = subprocess.run(["git", "check-ignore", "dataflow/runtime/target/g7-duy-check/private/example"],
                             cwd=ROOT, capture_output=True)
    if ignored.returncode != 0:
        raise RuntimeError("Runtime root must be ignored before initialization")
    owner = str(uuid.uuid4())
    run_id = "g7-duy-" + dt.datetime.now(dt.timezone.utc).strftime("%Y%m%dT%H%M%SZ") + "-" + owner[:8]
    run = TARGET / run_id
    run.mkdir(parents=True, exist_ok=False)
    manifest_doc = ROOT / "dataflow/docs/04-implementation-evidence/G7/HANDOVER/03_G7_TRANSFER_MANIFEST.md"
    critical = re.findall(r"^\| `([^`]+)` \| GIT_BASELINE", manifest_doc.read_text(encoding="utf-8"), re.M)
    tracked = git("ls-files").splitlines()
    missing = [path for path in critical if path not in tracked or not (ROOT / path).is_file()]
    migrations = {
        "nativeBaseSql": len(list((ROOT / "src/main/resources/db/migration/base").glob("*.sql"))),
        "nativeMainSql": len(list((ROOT / "src/main/resources/db/migration/main").glob("*.sql"))),
        "nativeWeek4Sql": len(list((ROOT / "src/main/resources/db/migration/week4-t3").glob("*.sql"))),
        "nativeJava": len(list((ROOT / "src/main/java/db/migration/base").glob("V*.java"))),
        "dataflowSql": len(list((ROOT / "dataflow/backend/src/main/resources/db/migration").glob("V*.sql"))),
    }
    pins = [{"path": path, "sha256": hashlib.sha256((ROOT / path).read_bytes()).hexdigest()}
            for path in tracked if (ROOT / path).is_file()]
    intent = {"format": "g7-duy-intent-v1", "createdAt": now(), "ownerId": owner, "runId": run_id,
              "repositoryRoot": str(ROOT), "branch": git('branch','--show-current'), "commit": git('rev-parse','HEAD'),
              "tree": git("rev-parse", "HEAD^{tree}"), "remote": git("remote", "get-url", "origin"),
              "project": "utb-dataflow-g7-duy-" + owner[:8], "frontendPort": 19460,
              "nativeSchema": "g7_native_" + owner[:8], "dataflowSchema": "g7_df_" + owner[:8],
              "nativeServerUuid": None, "dataflowServerUuid": None,
              "resourceCreationAuthorized": True, "sourceComplete": not missing,
              "criticalFiles": len(critical), "missingFiles": missing, "migrationSourceCounts": migrations,
              "initialStatus": git("status", "--porcelain=v1", "--untracked-files=all")}
    write_json(run / "intent.json", intent)
    write_json(run / "source-baseline.json", {"commit": BASE, "tree": intent["tree"], "files": pins})
    write_json(run / "resources-initial.json", {"memory": memory(), "diskFreeBytes": shutil.disk_usage(ROOT).free,
                                                "dockerWorkloadsStarted": False})
    write_json(run / "checkpoint.json", {"at": now(), "phase": "SOURCE_AND_ENVIRONMENT",
               "completed": ["handover SHA and lineage verified", "isolated branch/worktree created", "intent and raw source pins saved"],
               "next": "Build guarded owned DEV bootstrap and first browser/API slice",
               "T001": "IN_PROGRESS", "T002": "NOT_STARTED", "T003": "NOT_STARTED",
               "T004": "NOT_STARTED", "T005": "NOT_STARTED", "GATE_C": "BLOCKED_GATE_A_NIFI_FROZEN",
               "DEV_RUNTIME_VERIFIED": False, "UI_API_DEMO_READY": False,
               "G7_IMPLEMENTATION_COMPLETE": False, "FULL_G7_ACCEPTANCE": False})
    write_json(ACTIVE, {"runId": run_id, "ownerId": owner})
    print(json.dumps({"runId": run_id, "sourceComplete": not missing, "criticalFiles": len(critical),
                      "missingFiles": missing, "migrations": migrations, "memory": memory()}, ensure_ascii=False))


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("command", choices=["init", "resources", "checkpoint", "prepare", "stage", "bind-databases", "configure"])
    args = parser.parse_args()
    if args.command == "init":
        initialize()
    elif args.command == "resources":
        print(json.dumps(memory()))
    elif args.command == "checkpoint":
        _, run = current()
        print((run / "checkpoint.json").read_text(encoding="utf-8"))
    elif args.command == "configure":
        from configure import configure
        configure()
    else:
        from environment import prepare, stage, bind_databases
        {"prepare": prepare, "stage": stage, "bind-databases": bind_databases}[args.command]()


if __name__ == "__main__":
    main()
