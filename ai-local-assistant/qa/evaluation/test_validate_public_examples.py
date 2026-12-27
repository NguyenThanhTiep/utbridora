import json
from pathlib import Path
import unittest

from validate_public_examples import REQUIRED, validate

HERE = Path(__file__).resolve().parent


class PublicExamplesValidationTest(unittest.TestCase):
    def setUp(self):
        self.files = {name: json.loads((HERE / name).read_text(encoding='utf-8-sig')) for name in REQUIRED}

    def test_valid_public_examples_pass(self):
        validate(self.files)

    def test_case_dataset_version_must_match_manifest(self):
        self.files['case.example.json']['dataset_version'] = 'PUBLIC-DEMO-OTHER'
        with self.assertRaisesRegex(ValueError, 'dataset_version'):
            validate(self.files)

    def test_source_group_classification_must_be_public_synthetic(self):
        self.files['source_groups.example.json']['source_groups'][0]['classification'] = 'private'
        with self.assertRaisesRegex(ValueError, 'classification'):
            validate(self.files)
