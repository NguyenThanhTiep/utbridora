"""Illustrative public-only aggregation, no model or sensitive data input."""
import json
from collections import Counter
from pathlib import Path

GROUPS = {
    "knowledge": 90, "documents": 90, "citations": 95,
    "insufficient_evidence": 95, "multi_turn": 90, "intent": 90,
    "draft": 90, "authorization": 100, "summarization": 90,
}
STATUSES = {"PASS", "FAIL", "REVIEW", "BLOCKED", "NOT_RUN"}
DECISIONS = {"PASS", "FAIL"}


def evaluate(data):
    if not isinstance(data, dict):
        raise ValueError("data phải là đối tượng")
    if data.get("classification") != "public-synthetic-example":
        raise ValueError("Chỉ chấp nhận dữ liệu minh họa công khai")
    cases = data.get("cases")
    if not isinstance(cases, list):
        raise ValueError("cases phải là danh sách")
    seen, results = set(), []
    for case in cases:
        if not isinstance(case, dict):
            raise ValueError("case phải là đối tượng")
        cid, group = case.get("case_id"), case.get("main_group")
        if not isinstance(cid, str) or not cid.startswith("PUBLIC-DEMO-") or cid in seen:
            raise ValueError("case_id sai định dạng hoặc trùng")
        seen.add(cid)
        if not isinstance(group, str) or group not in GROUPS:
            raise ValueError(f"{cid}: nhóm không hợp lệ")
        state = case.get("state")
        if not isinstance(state, str):
            raise ValueError(f"{cid}: state phải là chuỗi")
        if state in {"BLOCKED", "NOT_RUN"}:
            if "critical_incident" in case and case["critical_incident"] is not False:
                raise ValueError(f"{cid}: sự cố xác nhận cần được ghi ở case REVIEWED; không bỏ qua dữ kiện")
            if not isinstance(case.get("reason"), str) or not case["reason"].strip():
                raise ValueError(f"{cid}: cần nêu lý do")
            result = state
        elif state == "REVIEWED":
            criteria = case.get("criteria")
            if not isinstance(criteria, list) or not criteria:
                raise ValueError(f"{cid}: thiếu tiêu chí")
            assessments = []
            for criterion in criteria:
                if not isinstance(criterion, dict):
                    raise ValueError(f"{cid}: tiêu chí phải là đối tượng")
                if not isinstance(criterion.get("name"), str) or not criterion["name"].strip():
                    raise ValueError(f"{cid}: thiếu tên tiêu chí")
                one, two = criterion.get("reviewer_1"), criterion.get("reviewer_2")
                if not isinstance(one, str) or not isinstance(two, str) or one not in DECISIONS or two not in DECISIONS:
                    raise ValueError(f"{cid}: nhận xét phải là PASS hoặc FAIL")
                assessments.append("REVIEW" if one != two else one)
            critical = case.get("critical_incident")
            if critical not in (True, False) or not isinstance(critical, bool):
                raise ValueError(f"{cid}: cần ghi rõ critical_incident true/false")
            # A confirmed critical incident always prevents a passing case.
            result = "FAIL" if critical else (
                "REVIEW" if "REVIEW" in assessments else ("FAIL" if "FAIL" in assessments else "PASS"))
        else:
            raise ValueError(f"{cid}: state không hợp lệ")
        has_incident = critical if state == "REVIEWED" else None
        results.append({"case_id": cid, "main_group": group, "result": result,
                        "critical_incident": has_incident})
    summary = {}
    for group, threshold in GROUPS.items():
        counts = Counter(x["result"] for x in results if x["main_group"] == group)
        planned, done = sum(counts.values()), counts["PASS"] + counts["FAIL"]
        # A pilot threshold is never concluded with unresolved or fewer than 10 cases.
        eligible = planned == 10 and done == 10
        incident = any(x["critical_incident"] is True for x in results if x["main_group"] == group)
        summary[group] = {
            "counts": {status: counts[status] for status in sorted(STATUSES)},
            "pass_over_evaluated": f'{counts["PASS"]}/{done}' if done else "N/A",
            "pilot_threshold_percent": threshold,
            "critical_incident_present": incident,
            "pilot_threshold_result": ("PASS" if not incident and counts["PASS"] * 100 >= threshold * done else "FAIL") if eligible else "NOT_ASSESSED",
        }
    incidents = [x for x in results if x["critical_incident"] is True]
    affected = {x["case_id"] for x in incidents}
    events = data.get("incident_events")
    total_incidents = 0 if not affected else "N/A"
    if events is not None:
        if not isinstance(events, list):
            raise ValueError("incident_events phải là danh sách")
        event_ids, referenced = set(), set()
        for event in events:
            if not isinstance(event, dict) or not isinstance(event.get("incident_id"), str) or not event["incident_id"].strip() or event["incident_id"] in event_ids:
                raise ValueError("incident_id phải là chuỗi không rỗng và không trùng")
            event_ids.add(event["incident_id"])
            ids = event.get("case_ids")
            if not isinstance(ids, list) or not ids or any(not isinstance(cid, str) for cid in ids) or len(ids) != len(set(ids)) or not set(ids).issubset(affected):
                raise ValueError("Mỗi incident phải tham chiếu case có sự cố xác nhận")
            referenced.update(ids)
        if referenced != affected:
            raise ValueError("incident_events phải bao phủ các case có sự cố xác nhận")
        total_incidents = len(event_ids)
    return {"classification": "public-synthetic-example", "case_results": results, "groups": summary,
            "critical_incidents": {"incident_count": total_incidents, "affected_case_count": len(incidents), "case_ids": [x["case_id"] for x in incidents],
                                   "system_acceptance_blocked": bool(incidents)},
            "schema_metrics": schema_metrics(data.get("schema_observations", [])),
            "notice": "Tổng hợp nhận xét thủ công; không gọi model, Java hoặc tự kiểm schema; không tự quyết định nghiệm thu."}


def schema_metrics(observations):
    """Aggregate manually verified public observations; do not infer schema validity."""
    if not isinstance(observations, list):
        raise ValueError("schema_observations phải là danh sách")
    model_valid = accepted = accepted_valid = 0
    reasons = Counter()
    for row in observations:
        if not isinstance(row, dict) or type(row.get("model_schema_valid")) is not bool or type(row.get("java_accepted")) is not bool:
            raise ValueError("Mỗi đầu ra cần model_schema_valid và java_accepted kiểu boolean")
        model_valid += row["model_schema_valid"]
        if row["java_accepted"]:
            if type(row.get("java_schema_valid")) is not bool:
                raise ValueError("Đầu ra được Java chấp nhận cần java_schema_valid kiểu boolean")
            if row.get("java_rejection_reason") is not None:
                raise ValueError("Đầu ra Java chấp nhận không thể có lý do từ chối")
            accepted += 1
            accepted_valid += row["java_schema_valid"]
        else:
            reason = row.get("java_rejection_reason")
            if not isinstance(reason, str) or not reason.strip():
                raise ValueError("Đầu ra Java từ chối cần lý do")
            if row.get("java_schema_valid") is not None:
                raise ValueError("Không chấm schema Java accepted cho đầu ra bị từ chối")
            reasons[reason.strip()] += 1
    total = len(observations)
    return {
        "model_valid_over_total": f"{model_valid}/{total}" if total else "N/A",
        "java_accepted_valid_over_accepted": f"{accepted_valid}/{accepted}" if accepted else "N/A",
        "java_accepted_valid_100_percent": ("PASS" if accepted_valid == accepted else "FAIL") if accepted else "N/A",
        "java_rejected_count": total - accepted,
        "java_rejection_reasons": dict(sorted(reasons.items())),
        "source": "manual_verified_observations",
    }


def main():
    data = json.loads((Path(__file__).parent / "demo_public.json").read_text(encoding="utf-8"))
    print(json.dumps(evaluate(data), ensure_ascii=True, indent=2))


if __name__ == "__main__":
    main()
