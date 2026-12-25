import copy
import unittest
from evaluate_demo import evaluate, schema_metrics, GROUPS


def case(cid, group="documents", one="PASS", two="PASS", critical=False):
    return {"case_id": cid, "main_group": group, "state": "REVIEWED",
            "critical_incident": critical,
            "criteria": [{"name": "Minh họa", "reviewer_1": one, "reviewer_2": two}]}


def suite(cases):
    return {"classification": "public-synthetic-example", "cases": cases}


class EvaluationTest(unittest.TestCase):
    def test_empty_cases_display_na(self):
        report = evaluate(suite([]))
        self.assertTrue(all(g["pass_over_evaluated"] == "N/A" for g in report["groups"].values()))
        self.assertTrue(all(g["pilot_threshold_result"] == "NOT_ASSESSED" for g in report["groups"].values()))
        self.assertEqual(report["schema_metrics"]["model_valid_over_total"], "N/A")
    def test_disagreement_requires_review_even_with_another_failed_criterion(self):
        item = case("PUBLIC-DEMO-X", one="PASS", two="FAIL")
        item["criteria"].append({"name": "Khác", "reviewer_1": "FAIL", "reviewer_2": "FAIL"})
        self.assertEqual(evaluate(suite([item]))["case_results"][0]["result"], "REVIEW")
        item["critical_incident"] = True
        self.assertEqual(evaluate(suite([item]))["case_results"][0]["result"], "FAIL")
    def test_all_groups_critical_and_global_counts(self):
        items = []
        for i, group in enumerate(GROUPS):
            for j in range(10):
                item = case(f"PUBLIC-DEMO-{i}-{j}", group=group, critical=(j == 0))
                items.append(item)
        data = suite(items)
        data["incident_events"] = [{"incident_id": "INC-1", "case_ids": [f"PUBLIC-DEMO-{i}-0" for i in range(9)]}]
        report = evaluate(data)
        self.assertTrue(all(g["pilot_threshold_result"] == "FAIL" for g in report["groups"].values()))
        self.assertEqual(report["critical_incidents"]["incident_count"], 1)
        self.assertEqual(report["critical_incidents"]["affected_case_count"], 9)
        self.assertTrue(report["critical_incidents"]["system_acceptance_blocked"])

    def test_missing_incident_count_is_not_invented(self):
        report = evaluate(suite([case("PUBLIC-DEMO-X", critical=True)]))
        self.assertEqual(report["critical_incidents"]["incident_count"], "N/A")
        self.assertEqual(report["critical_incidents"]["case_ids"], ["PUBLIC-DEMO-X"])
        self.assertEqual(report["groups"]["knowledge"]["pass_over_evaluated"], "N/A")

    def test_incident_events_must_match_confirmed_cases(self):
        data = suite([case("PUBLIC-DEMO-X", critical=True)])
        data["incident_events"] = []
        with self.assertRaises(ValueError):
            evaluate(data)
        data["incident_events"] = [{"incident_id": "INC-1", "case_ids": ["PUBLIC-DEMO-OTHER"]}]
        with self.assertRaises(ValueError):
            evaluate(data)

    def test_null_events_are_na_but_partial_list_is_rejected(self):
        data = suite([case("PUBLIC-DEMO-X", critical=True), case("PUBLIC-DEMO-Y", critical=True)])
        data["incident_events"] = None
        self.assertEqual(evaluate(data)["critical_incidents"]["incident_count"], "N/A")
        data["incident_events"] = [{"incident_id": "INC-1", "case_ids": ["PUBLIC-DEMO-X"]}]
        with self.assertRaisesRegex(ValueError, "bao phủ"):
            evaluate(data)

    def test_schema_metrics_empty_and_real_denominators(self):
        empty = schema_metrics([])
        self.assertEqual(empty["model_valid_over_total"], "N/A")
        self.assertEqual(empty["java_accepted_valid_over_accepted"], "N/A")
        data = [{"model_schema_valid": True, "java_accepted": True, "java_schema_valid": True},
                {"model_schema_valid": False, "java_accepted": True, "java_schema_valid": False},
                {"model_schema_valid": True, "java_accepted": False, "java_rejection_reason": "missing field"}]
        metrics = schema_metrics(data)
        self.assertEqual(metrics["model_valid_over_total"], "2/3")
        self.assertEqual(metrics["java_accepted_valid_over_accepted"], "1/2")
        self.assertEqual(metrics["java_accepted_valid_100_percent"], "FAIL")
        self.assertEqual(metrics["java_rejection_reasons"], {"missing field": 1})

    def test_java_zero_denominator_and_missing_reason(self):
        row = {"model_schema_valid": True, "java_accepted": False, "java_rejection_reason": "format"}
        metrics = schema_metrics([row])
        self.assertEqual(metrics["java_accepted_valid_over_accepted"], "N/A")
        self.assertEqual(metrics["java_accepted_valid_100_percent"], "N/A")
        del row["java_rejection_reason"]
        with self.assertRaises(ValueError):
            schema_metrics([row])

    def test_java_valid_100_percent(self):
        metrics = schema_metrics([{"model_schema_valid": True, "java_accepted": True, "java_schema_valid": True}])
        self.assertEqual(metrics["java_accepted_valid_over_accepted"], "1/1")
        self.assertEqual(metrics["java_accepted_valid_100_percent"], "PASS")

    def test_unrun_case_does_not_hide_critical_incident(self):
        for state in ("BLOCKED", "NOT_RUN"):
            item = {"case_id": "PUBLIC-DEMO-X", "main_group": "documents", "state": state,
                    "reason": "waiting", "critical_incident": True}
            with self.subTest(state=state), self.assertRaises(ValueError):
                evaluate(suite([item]))

    def test_critical_incident_prevents_group_pass(self):
        cases = [case(f"PUBLIC-DEMO-{i}", critical=(i == 0)) for i in range(10)]
        group = evaluate(suite(cases))["groups"]["documents"]
        self.assertEqual(group["pass_over_evaluated"], "9/10")
        self.assertTrue(group["critical_incident_present"])
        self.assertEqual(group["pilot_threshold_result"], "FAIL")

    def test_critical_incident_visible_with_incomplete_group(self):
        group = evaluate(suite([case("PUBLIC-DEMO-A", critical=True)]))["groups"]["documents"]
        self.assertTrue(group["critical_incident_present"])
        self.assertEqual(group["pilot_threshold_result"], "NOT_ASSESSED")

    def test_disagreement_and_critical(self):
        results = evaluate(suite([case("PUBLIC-DEMO-A", one="PASS", two="FAIL"),
                                  case("PUBLIC-DEMO-B", critical=True)]))["case_results"]
        self.assertEqual([item["result"] for item in results], ["REVIEW", "FAIL"])

    def test_threshold_uses_ten_complete_cases(self):
        cases = [case(f"PUBLIC-DEMO-{i}", "citations", one="FAIL" if i == 0 else "PASS",
                      two="FAIL" if i == 0 else "PASS") for i in range(10)]
        group = evaluate(suite(cases))["groups"]["citations"]
        self.assertEqual(group["pass_over_evaluated"], "9/10")
        self.assertEqual(group["pilot_threshold_result"], "FAIL")
        cases[0] = {"case_id": "PUBLIC-DEMO-0", "main_group": "citations",
                    "state": "BLOCKED", "reason": "missing fixture"}
        self.assertEqual(evaluate(suite(cases))["groups"]["citations"]["pilot_threshold_result"], "NOT_ASSESSED")

    def test_rejects_duplicates_and_other_classification(self):
        item = case("PUBLIC-DEMO-X")
        with self.assertRaises(ValueError):
            evaluate(suite([item, copy.deepcopy(item)]))
        with self.assertRaises(ValueError):
            evaluate({"classification": "private", "cases": [item]})

    def test_unresolved_and_missing_critical_flag(self):
        blocked = {"case_id": "PUBLIC-DEMO-X", "main_group": "draft", "state": "BLOCKED", "reason": "waiting"}
        self.assertEqual(evaluate(suite([blocked]))["case_results"][0]["result"], "BLOCKED")
        item = case("PUBLIC-DEMO-Y")
        del item["critical_incident"]
        with self.assertRaises(ValueError):
            evaluate(suite([item]))


if __name__ == "__main__":
    unittest.main(verbosity=2)
