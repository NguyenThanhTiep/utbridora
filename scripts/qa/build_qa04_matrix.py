#!/usr/bin/env python3
"""Build QA04 266-TC CSV matrix and report summary block from Playwright json-results.json.

No manual PASS/FAIL overrides are permitted: every PASS/FAIL/NOT RUN status is
derived strictly from `scripts/qa/tc_catalog_266.json` + `target/qa-fullweb-v2/json-results.json`.
"""

from __future__ import annotations

import argparse
import csv
import io
import json
import re
import sys
from pathlib import Path
from typing import Any

ATOMIC_TC_RE = re.compile(r"^TC-M(?:0[1-9]|1[0-2])-\d{2}$")
CSV_HEADERS = [
    "Mã TC",
    "Phân hệ",
    "Chức năng / Màn hình",
    "Đường dẫn / API",
    "Vai trò",
    "Loại test",
    "Độ ưu tiên",
    "Tiền điều kiện",
    "Dữ liệu kiểm thử",
    "Các bước thực hiện",
    "Kết quả mong đợi",
    "Trạng thái",
    "Kết quả thực tế / Ghi chú & Bằng chứng",
]
MARK_START = "<!-- AUTO_MATRIX_START -->"
MARK_END = "<!-- AUTO_MATRIX_END -->"
STATUS_RANK = {"NOT RUN": 1, "PASS": 2, "FAIL": 3}

MODULE_NAMES = {
    "M01": "M01 — Public Landing, Auth, Session & Routing",
    "M02": "M02 — Organization Onboarding, Signature & 2-Admin",
    "M03": "M03 — Partner Directory, Connections & Comms",
    "M04": "M04 — Admin Core, Delegations, Taxonomy & Files",
    "M05": "M05 — Student Profile, Preferences, Consent & Roster (T2)",
    "M06": "M06 — Enterprise Verification, Demands & Cooperations (T5-A)",
    "M07": "M07 — Matching S1–S11, Reports, k=5 Privacy & Admin Stats (T4)",
    "M08": "M08 — Proposals, Screening, Invitations & Placements (T5-B)",
    "M09": "M09 — Internship Execution: Cohorts, Tasks, Reports & Grades (T3)",
    "M10": "M10 — Group Chat & Online Meetings",
    "M11": "M11 — Freelance Projects & Delivery",
    "M12": "M12 — Notifications, E2E Flows, NFR, Security, Responsive & A11y",
}


def _iter_specs(suite: dict[str, Any], file_hint: str = "") -> list[tuple[str, dict[str, Any]]]:
    out: list[tuple[str, dict[str, Any]]] = []
    cur_file = suite.get("file") or file_hint
    for spec in suite.get("specs", []) or []:
        out.append((spec.get("file") or cur_file, spec))
    for child in suite.get("suites", []) or []:
        out.extend(_iter_specs(child, cur_file))
    return out


def _annotation_values(test_obj: dict[str, Any]) -> tuple[list[str], str, str]:
    tcs: list[str] = []
    skip_msg = ""
    fail_msg = ""
    raw_anns: list[dict[str, Any]] = list(test_obj.get("annotations", []) or [])
    for res in test_obj.get("results", []) or []:
        raw_anns.extend(res.get("annotations", []) or [])
    for ann in raw_anns:
        atype = (ann.get("type") or "").strip()
        desc = (ann.get("description") or "").strip()
        if atype == "tc":
            if ".." in desc or not ATOMIC_TC_RE.match(desc):
                raise ValueError(f"Invalid atomic TC annotation '{desc}' in test")
            if desc not in tcs:
                tcs.append(desc)
        elif atype == "skip" and desc and not skip_msg:
            skip_msg = desc
        elif atype == "fail" and desc and not fail_msg:
            fail_msg = desc
    return tcs, skip_msg, fail_msg


def _derive_test_outcome(file_path: str, spec_title: str, test_obj: dict[str, Any], skip_msg: str, fail_msg: str) -> tuple[str, str]:
    results = test_obj.get("results", []) or []
    last_res = results[-1] if results else {}
    res_status = (last_res.get("status") or "").lower()
    test_status = (test_obj.get("status") or "").lower()
    expected_status = (test_obj.get("expectedStatus") or "").lower()
    label = f"{file_path}: {spec_title}".strip(": ")

    if test_status == "skipped" or res_status == "skipped":
        reason = skip_msg or "Playwright test skipped on target environment."
        return "NOT RUN", f"NOT RUN ({label}): {reason}"

    if (
        expected_status == "failed"
        or test_status in ("unexpected", "flaky")
        or res_status in ("failed", "timedout", "interrupted")
    ):
        err_msg = ""
        err = last_res.get("error") or {}
        if isinstance(err, dict):
            err_lines = (err.get("message") or "").splitlines()
            err_msg = err_lines[0].strip() if err_lines else ""
        detail = fail_msg or err_msg or f"status={res_status or test_status}"
        return "FAIL", f"FAIL ({label}): {detail}"

    if test_status == "expected" and res_status == "passed":
        return "PASS", f"Playwright verified PASS ({label})."

    return "NOT RUN", f"NOT RUN ({label}): unrecognized Playwright status '{test_status}/{res_status}'."


def evaluate_matrix(catalog: list[dict[str, Any]], json_results: dict[str, Any]) -> tuple[list[dict[str, Any]], dict[str, tuple[str, str]]]:
    known_ids = {item["tc_id"] for item in catalog}
    outcomes: dict[str, tuple[str, str]] = {}

    for root_suite in json_results.get("suites", []) or []:
        for file_path, spec in _iter_specs(root_suite):
            spec_title = spec.get("title") or ""
            for test_obj in spec.get("tests", []) or []:
                tc_ids, skip_msg, fail_msg = _annotation_values(test_obj)
                if not tc_ids:
                    continue
                for tc_id in tc_ids:
                    if tc_id not in known_ids:
                        raise ValueError(f"Unknown TC ID '{tc_id}' not found in tc_catalog_266.json")
                status, note = _derive_test_outcome(file_path, spec_title, test_obj, skip_msg, fail_msg)
                for tc_id in tc_ids:
                    prev = outcomes.get(tc_id)
                    if prev is None or STATUS_RANK[status] > STATUS_RANK[prev[0]]:
                        outcomes[tc_id] = (status, note)

    rows: list[dict[str, Any]] = []
    for item in catalog:
        tc_id = item["tc_id"]
        if tc_id in outcomes:
            st, note = outcomes[tc_id]
        else:
            st = "NOT RUN"
            note = item.get("default_not_run_reason") or "NOT RUN: no automated test linked."
        row = dict(item)
        row["status"] = st
        row["actual_evidence"] = note
        rows.append(row)
    return rows, outcomes


def render_csv(rows: list[dict[str, Any]]) -> str:
    buf = io.StringIO()
    writer = csv.writer(buf, lineterminator="\n")
    writer.writerow(CSV_HEADERS)
    for r in rows:
        writer.writerow([
            r["tc_id"],
            r["module"],
            r["feature"],
            r["route_api"],
            r["role"],
            r["test_type"],
            r["priority"],
            r["precond"],
            r["test_data"],
            r["steps"],
            r["expected"],
            r["status"],
            r["actual_evidence"],
        ])
    return buf.getvalue()


def render_markdown_block(rows: list[dict[str, Any]]) -> str:
    by_mod: dict[str, dict[str, int]] = {}
    totals = {"total": 0, "PASS": 0, "FAIL": 0, "NOT RUN": 0}
    for r in rows:
        mod = r["module"]
        st = r["status"]
        bucket = by_mod.setdefault(mod, {"total": 0, "PASS": 0, "FAIL": 0, "NOT RUN": 0})
        bucket["total"] += 1
        bucket[st] += 1
        totals["total"] += 1
        totals[st] += 1

    lines = [
        MARK_START,
        "### Bảng tổng hợp tự động từ `target/qa-fullweb-v2/json-results.json` (266 TCs)",
        "",
        "| Phân hệ | Tên phân hệ | Tổng TC | PASS | FAIL | NOT RUN | Tỷ lệ PASS / (PASS+FAIL) |",
        "|---|---|---:|---:|---:|---:|---:|",
    ]
    for mod in sorted(by_mod.keys()):
        b = by_mod[mod]
        denom = b["PASS"] + b["FAIL"]
        rate = f"{(b['PASS'] / denom * 100):.1f}%" if denom > 0 else "N/A"
        lines.append(
            f"| {mod} | {MODULE_NAMES.get(mod, mod)} | {b['total']} | {b['PASS']} | {b['FAIL']} | {b['NOT RUN']} | {rate} |"
        )
    tot_denom = totals["PASS"] + totals["FAIL"]
    tot_rate = f"{(totals['PASS'] / tot_denom * 100):.1f}%" if tot_denom > 0 else "N/A"
    lines.append(
        f"| **TỔNG** | **Toàn hệ thống (M01–M12)** | **{totals['total']}** | **{totals['PASS']}** | **{totals['FAIL']}** | **{totals['NOT RUN']}** | **{tot_rate}** |"
    )

    fail_rows = [r for r in rows if r["status"] == "FAIL"]
    lines.append("")
    lines.append(f"**Tổng kết máy đọc được:** `{totals['PASS']} PASS`, `{totals['FAIL']} FAIL`, `{totals['NOT RUN']} NOT RUN` (tổng `{totals['total']}` TCs).")
    if fail_rows:
        lines.append("")
        lines.append("**Danh sách TC FAIL từ kết quả chạy thật:**")
        for fr in fail_rows:
            lines.append(f"- `{fr['tc_id']}` ({fr['module']}): {fr['actual_evidence']}")
    lines.append(MARK_END)
    return "\n".join(lines)


def update_report_text(report_text: str, block: str) -> str:
    if MARK_START in report_text and MARK_END in report_text:
        pre, rest = report_text.split(MARK_START, 1)
        _, post = rest.split(MARK_END, 1)
        return pre + block + post
    return report_text.rstrip() + "\n\n" + block + "\n"


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Build or check QA04 266-TC matrix from Playwright JSON.")
    parser.add_argument("--catalog", default="scripts/qa/tc_catalog_266.json")
    parser.add_argument("--json-results", default="target/qa-fullweb-v2/json-results.json")
    parser.add_argument("--csv-out", default="docs/testing/qa04-week5/QA04_MASTER_TESTCASES_266.csv")
    parser.add_argument("--report", default="docs/testing/qa04-week5/QA04_FULLWEB_TEST_REPORT.md")
    parser.add_argument("--check", action="store_true", help="Exit non-zero if CSV or report block is stale.")
    args = parser.parse_args(argv)

    catalog = json.loads(Path(args.catalog).read_text(encoding="utf-8"))
    json_results = json.loads(Path(args.json_results).read_text(encoding="utf-8-sig"))
    rows, _ = evaluate_matrix(catalog, json_results)

    csv_content = render_csv(rows)
    md_block = render_markdown_block(rows)

    csv_path = Path(args.csv_out)
    report_path = Path(args.report)

    if args.check:
        if not csv_path.exists() or csv_path.read_text(encoding="utf-8") != csv_content:
            print(f"OUT OF SYNC: {csv_path} differs from generated output.", file=sys.stderr)
            return 1
        if report_path.exists():
            rep_text = report_path.read_text(encoding="utf-8")
            if MARK_START not in rep_text or update_report_text(rep_text, md_block) != rep_text:
                print(f"OUT OF SYNC: {report_path} AUTO_MATRIX block differs.", file=sys.stderr)
                return 1
        print("OK: QA04 CSV and report matrix are in sync with json-results.json.")
        return 0

    csv_path.parent.mkdir(parents=True, exist_ok=True)
    csv_path.write_text(csv_content, encoding="utf-8", newline="\n")
    if report_path.exists():
        rep_text = report_path.read_text(encoding="utf-8")
        report_path.write_text(update_report_text(rep_text, md_block), encoding="utf-8", newline="\n")

    counts = {"PASS": 0, "FAIL": 0, "NOT RUN": 0}
    for r in rows:
        counts[r["status"]] += 1
    print(f"Generated {csv_path} ({len(rows)} TCs): PASS={counts['PASS']}, FAIL={counts['FAIL']}, NOT RUN={counts['NOT RUN']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
