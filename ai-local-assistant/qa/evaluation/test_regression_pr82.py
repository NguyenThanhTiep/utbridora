"""Local regression checks for PR #82, public synthetic examples only.

Run in ai-local-assistant/qa/evaluation with Python 3.11 or 3.12:
python -B -m unittest -v test_regression_pr82
The examples are loaded relative to this module.
"""
import contextlib
import copy
import io
import json
import os
from pathlib import Path
import subprocess
import sys
import unittest

ROOT = Path(__file__).resolve().parent
if not (ROOT / "validate_public_examples.py").is_file():
    raise SystemExit("Evaluation directory not found")
sys.path.insert(0, str(ROOT))
import evaluate_demo as demo
import validate_public_examples as validator


class Regression(unittest.TestCase):
    def setUp(self):
        self.files = {name: json.loads((ROOT / name).read_text(encoding="utf-8-sig"))
                      for name in ("case.example.json", "manifest.example.json", "source_groups.example.json")}

    def check_field(self, field, value=None, *, remove=False, file="case.example.json"):
        data = copy.deepcopy(self.files)
        if remove:
            del data[file][field]
        else:
            data[file][field] = value
        with contextlib.redirect_stdout(io.StringIO()), self.assertRaises(ValueError):
            validator.validate(data)

    def test_source_version(self):
        self.check_field("source_version", "wrong-version")

    def test_missing_source_version(self):
        self.check_field("source_version", remove=True)

    def test_null_locator(self):
        self.check_field("source_location", None)

    def test_blank_locator(self):
        self.check_field("source_location", "   ")

    def test_case_id_type(self):
        self.check_field("case_id", 42)

    def test_missing_result(self):
        self.check_field("result", remove=True)

    def test_boolean_is_not_a_count(self):
        self.check_field("case_count_actual", False, file="manifest.example.json")

    def test_top_level_type(self):
        with self.assertRaises(ValueError):
            demo.evaluate([])

    def test_case_type(self):
        with self.assertRaises(ValueError):
            demo.evaluate({"classification": "public-synthetic-example", "cases": ["wrong"]})

    def test_criterion_type(self):
        case = {"case_id": "PUBLIC-DEMO-A", "state": "REVIEWED", "main_group": "knowledge",
                "critical_incident": False, "criteria": [3]}
        with self.assertRaises(ValueError):
            demo.evaluate({"classification": "public-synthetic-example", "cases": [case]})

    def test_windows_stdout(self):
        outputs = []
        for encoding in ("utf-8", "utf-8", "cp1252", "cp1252"):
            result = subprocess.run([sys.executable, "-B", "evaluate_demo.py"], cwd=ROOT,
                                    env=dict(os.environ, PYTHONIOENCODING=encoding),
                                    capture_output=True, timeout=30)
            self.assertEqual(result.returncode, 0, result.stderr.decode("utf-8", errors="replace"))
            outputs.append(json.loads(result.stdout.decode("utf-8")))
        expected = demo.evaluate(json.loads((ROOT / "demo_public.json").read_text(encoding="utf-8-sig")))
        for output in outputs:
            self.assertEqual(output, expected)



class AdditionalBoundaryTests(unittest.TestCase):
    def setUp(self):
        self.files = {name: json.loads((ROOT / name).read_text(encoding="utf-8-sig")) for name in validator.REQUIRED}

    def test_versions_must_be_nonempty_strings_on_both_sides(self):
        for side, field in (("case.example.json", "source_version"), ("source_groups.example.json", "version")):
            for bad in (None, "", "  ", 42, False):
                data = copy.deepcopy(self.files)
                target = data[side] if side == "case.example.json" else data[side]["source_groups"][0]
                target[field] = bad
                with self.subTest(side=side, bad=bad), contextlib.redirect_stdout(io.StringIO()), self.assertRaises(ValueError):
                    validator.validate(data)

    def test_locator_syntax_is_checked_but_not_resolved(self):
        data = copy.deepcopy(self.files)
        data["case.example.json"]["source_location"] = "SYNTHETIC-NOT-RESOLVED"
        with contextlib.redirect_stdout(io.StringIO()):
            validator.validate(data)

    def test_invalid_nested_container_types_are_value_errors(self):
        samples = [
            {"classification": "public-synthetic-example", "cases": [None]},
            {"classification": "public-synthetic-example", "cases": [{"case_id": "PUBLIC-DEMO-A", "main_group": [], "state": "NOT_RUN"}]},
            {"classification": "public-synthetic-example", "cases": [{"case_id": "PUBLIC-DEMO-A", "main_group": "knowledge", "state": []}]},
            {"classification": "public-synthetic-example", "cases": [{"case_id": "PUBLIC-DEMO-A", "main_group": "knowledge", "state": "REVIEWED", "criteria": [{"name": "x", "reviewer_1": [], "reviewer_2": "PASS"}]}]},
        ]
        for sample in samples:
            with self.subTest(sample=sample), self.assertRaises(ValueError):
                demo.evaluate(sample)

    def test_count_zero_accepts_int_only(self):
        for value in (False, True, 0.0, "0", None):
            data = copy.deepcopy(self.files)
            data["manifest.example.json"]["case_count_actual"] = value
            with self.subTest(value=value), contextlib.redirect_stdout(io.StringIO()), self.assertRaises(ValueError):
                validator.validate(data)


if __name__ == "__main__":
    unittest.main(verbosity=2)
