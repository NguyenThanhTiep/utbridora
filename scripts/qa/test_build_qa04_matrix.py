import unittest

from scripts.qa.build_qa04_matrix import evaluate_matrix, render_markdown_block


def _catalog():
    return [
        {
            "tc_id": "TC-M01-01",
            "module": "M01",
            "feature": "Landing",
            "route_api": "/",
            "role": "Guest",
            "test_type": "Functional",
            "priority": "P0",
            "precond": "",
            "test_data": "",
            "steps": "",
            "expected": "",
            "default_not_run_reason": "Default reason M01-01",
        },
        {
            "tc_id": "TC-M07-17",
            "module": "M07",
            "feature": "k=5",
            "route_api": "/summary",
            "role": "Enterprise",
            "test_type": "Security",
            "priority": "P0",
            "precond": "",
            "test_data": "",
            "steps": "",
            "expected": "",
            "default_not_run_reason": "Default reason M07-17",
        },
        {
            "tc_id": "TC-M07-24",
            "module": "M07",
            "feature": "UTC stats",
            "route_api": "/admin/matching-statistics",
            "role": "Admin",
            "test_type": "Bug",
            "priority": "P0",
            "precond": "",
            "test_data": "",
            "steps": "",
            "expected": "",
            "default_not_run_reason": "Default reason M07-24",
        },
        {
            "tc_id": "TC-M12-21",
            "module": "M12",
            "feature": "Load 5000",
            "route_api": "Staging",
            "role": "All",
            "test_type": "NFR",
            "priority": "P2",
            "precond": "",
            "test_data": "",
            "steps": "",
            "expected": "",
            "default_not_run_reason": "Staging load test not executed locally",
        },
    ]


class BuildQa04MatrixTest(unittest.TestCase):
    def test_derives_pass_skip_expected_fail_and_unannotated(self):
        jr = {
            "suites": [
                {
                    "file": "m01.spec.ts",
                    "specs": [
                        {
                            "title": "Landing",
                            "tests": [
                                {
                                    "status": "expected",
                                    "expectedStatus": "passed",
                                    "annotations": [{"type": "tc", "description": "TC-M01-01"}],
                                    "results": [{"status": "passed"}],
                                }
                            ],
                        }
                    ],
                },
                {
                    "file": "m07.spec.ts",
                    "specs": [
                        {
                            "title": "k=5",
                            "tests": [
                                {
                                    "status": "skipped",
                                    "expectedStatus": "skipped",
                                    "annotations": [
                                        {"type": "tc", "description": "TC-M07-17"},
                                        {"type": "skip", "description": "503 privacy disabled"},
                                    ],
                                    "results": [{"status": "skipped"}],
                                }
                            ],
                        },
                        {
                            "title": "UTC bug",
                            "tests": [
                                {
                                    "status": "expected",
                                    "expectedStatus": "failed",
                                    "annotations": [
                                        {"type": "tc", "description": "TC-M07-24"},
                                        {"type": "fail", "description": "BUG-T4-09-01"},
                                    ],
                                    "results": [{"status": "failed"}],
                                }
                            ],
                        },
                    ],
                },
            ]
        }
        rows, _ = evaluate_matrix(_catalog(), jr)
        by_id = {r["tc_id"]: r for r in rows}
        self.assertEqual(by_id["TC-M01-01"]["status"], "PASS")
        self.assertEqual(by_id["TC-M07-17"]["status"], "NOT RUN")
        self.assertIn("503 privacy disabled", by_id["TC-M07-17"]["actual_evidence"])
        self.assertEqual(by_id["TC-M07-24"]["status"], "FAIL")
        self.assertIn("BUG-T4-09-01", by_id["TC-M07-24"]["actual_evidence"])
        self.assertEqual(by_id["TC-M12-21"]["status"], "NOT RUN")
        self.assertEqual(by_id["TC-M12-21"]["actual_evidence"], "Staging load test not executed locally")
        md = render_markdown_block(rows)
        self.assertIn("`1 PASS`, `1 FAIL`, `2 NOT RUN`", md)

    def test_rejects_range_tc_annotation(self):
        jr = {
            "suites": [
                {
                    "file": "bad.spec.ts",
                    "specs": [
                        {
                            "title": "Bad range",
                            "tests": [
                                {
                                    "status": "expected",
                                    "expectedStatus": "passed",
                                    "annotations": [{"type": "tc", "description": "TC-M01-01..04"}],
                                    "results": [{"status": "passed"}],
                                }
                            ],
                        }
                    ],
                }
            ]
        }
        with self.assertRaises(ValueError):
            evaluate_matrix(_catalog(), jr)

    def test_fail_precedence_over_pass(self):
        jr = {
            "suites": [
                {
                    "file": "dup.spec.ts",
                    "specs": [
                        {
                            "title": "Pass first",
                            "tests": [
                                {
                                    "status": "expected",
                                    "expectedStatus": "passed",
                                    "annotations": [{"type": "tc", "description": "TC-M01-01"}],
                                    "results": [{"status": "passed"}],
                                }
                            ],
                        },
                        {
                            "title": "Fail second",
                            "tests": [
                                {
                                    "status": "unexpected",
                                    "expectedStatus": "passed",
                                    "annotations": [{"type": "tc", "description": "TC-M01-01"}],
                                    "results": [{"status": "failed", "error": {"message": "boom"}}],
                                }
                            ],
                        },
                    ],
                }
            ]
        }
        rows, _ = evaluate_matrix(_catalog(), jr)
        self.assertEqual(rows[0]["status"], "FAIL")


if __name__ == "__main__":
    unittest.main()
