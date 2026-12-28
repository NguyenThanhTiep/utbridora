import json
import os
import shutil
import tempfile
import unittest
from pathlib import Path

from app.source_manifest import (
    ManifestValidationError,
    SourceContext,
    UnapprovedSourceError,
    load_source_manifest,
)


class TestR02SourceManifest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        fixture_dir = os.environ.get("R01_FIXTURE_DIR")
        manifest_path = os.environ.get("R02_APPROVED_MANIFEST")
        if not fixture_dir:
            raise RuntimeError(
                "Set R01_FIXTURE_DIR to the directory containing the "
                "approved development fixtures."
            )
        if not manifest_path:
            raise RuntimeError(
                "Set R02_APPROVED_MANIFEST to the approved source manifest."
            )

        cls.fixture_dir = Path(fixture_dir).expanduser()
        cls.approved_manifest_path = Path(manifest_path).expanduser()
        if not cls.fixture_dir.is_dir():
            raise FileNotFoundError(
                f"R01_FIXTURE_DIR is not a directory: {cls.fixture_dir}"
            )
        if not cls.approved_manifest_path.is_file():
            raise FileNotFoundError(
                f"Approved source manifest does not exist: "
                f"{cls.approved_manifest_path}"
            )
        with cls.approved_manifest_path.open("r", encoding="utf-8") as source:
            cls.approved_manifest = json.load(source)

    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.temp_path = Path(self.temp_dir.name)

    def tearDown(self):
        self.temp_dir.cleanup()

    def write_candidate(self, manifest):
        path = self.temp_path / "candidate.json"
        path.write_text(
            json.dumps(manifest, ensure_ascii=False, indent=2),
            encoding="utf-8",
        )
        return path

    def load_candidate(self, manifest, fixture_dir=None):
        candidate_path = self.write_candidate(manifest)
        return load_source_manifest(
            candidate_path,
            fixture_dir or self.fixture_dir,
            self.approved_manifest_path,
        )

    def test_valid_manifest_verifies_sources_and_reader_metadata(self):
        manifest = load_source_manifest(
            self.approved_manifest_path,
            self.fixture_dir,
            self.approved_manifest_path,
        )
        self.assertEqual(len(manifest.documents), 3)
        self.assertEqual(
            [(doc.document_id, doc.version) for doc in manifest.documents],
            [("R01-1", "0.1"), ("R01-2", "0.1"), ("R01-3", "0.1")],
        )
        self.assertEqual(
            [doc.reader_result["file_type"] for doc in manifest.documents],
            ["PDF", "DOCX", "TXT"],
        )
        self.assertEqual(
            manifest.documents[0].reader_result["metadata"]["total_pages"],
            2,
        )
        self.assertEqual(
            manifest.documents[1].reader_result["metadata"]["total_blocks"],
            11,
        )
        self.assertEqual(
            manifest.documents[2].reader_result["blocks"][-1]["line_number"],
            14,
        )

    def test_rejects_missing_metadata(self):
        candidate = json.loads(json.dumps(self.approved_manifest))
        del candidate["documents"][0]["version"]
        with self.assertRaisesRegex(
            ManifestValidationError,
            "missing metadata: version",
        ):
            self.load_candidate(candidate)

    def test_rejects_missing_fixture(self):
        temp_fixtures = self.temp_path / "fixtures"
        temp_fixtures.mkdir()
        for name in ("R01_Tuyen_dung.pdf", "R01_Nhu_cau.docx"):
            shutil.copyfile(self.fixture_dir / name, temp_fixtures / name)
        with self.assertRaisesRegex(FileNotFoundError, "R01_FAQ.txt"):
            load_source_manifest(
                self.approved_manifest_path,
                temp_fixtures,
                self.approved_manifest_path,
            )

    def test_rejects_sha256_mismatch(self):
        candidate = json.loads(json.dumps(self.approved_manifest))
        candidate["documents"][0]["sha256"] = "0" * 64
        with self.assertRaisesRegex(
            ManifestValidationError,
            "SHA-256 mismatch",
        ):
            self.load_candidate(candidate)

    def test_rejects_duplicate_document_version(self):
        candidate = json.loads(json.dumps(self.approved_manifest))
        candidate["documents"].append(
            json.loads(json.dumps(candidate["documents"][0]))
        )
        with self.assertRaisesRegex(
            ManifestValidationError,
            "Duplicate document/version",
        ):
            self.load_candidate(candidate)

    def test_rejects_wrong_scope(self):
        candidate = json.loads(json.dumps(self.approved_manifest))
        candidate["documents"][0]["scope"] = "production"
        with self.assertRaisesRegex(
            ManifestValidationError,
            "scope must be 'development_test'",
        ):
            self.load_candidate(candidate)

    def test_rejects_source_outside_approved_list(self):
        candidate = json.loads(json.dumps(self.approved_manifest))
        candidate["documents"][0]["document_id"] = "UNAPPROVED-99"
        with self.assertRaisesRegex(
            UnapprovedSourceError,
            "is not approved",
        ):
            self.load_candidate(candidate)

    def test_maps_pdf_docx_and_txt_to_contract_locators(self):
        manifest = load_source_manifest(
            self.approved_manifest_path,
            self.fixture_dir,
            self.approved_manifest_path,
        )
        pdf_contexts = manifest.contexts_for("R01-1", "0.1")
        docx_contexts = manifest.contexts_for("R01-2", "0.1")
        txt_contexts = manifest.contexts_for("R01-3", "0.1")

        pdf_page_two = next(context for context in pdf_contexts if context.page == 2)
        self.assertIn("14/05/2027", pdf_page_two.text)
        self.assertEqual(
            pdf_page_two.to_api_context(),
            {
                "id": "R01-1@0.1:page:2",
                "text": pdf_page_two.text,
                "page": 2,
            },
        )
        self.assertEqual(
            pdf_page_two.to_api_source(),
            {"document_id": "R01-1", "version": "0.1", "page": 2},
        )

        docx_table = next(
            context for context in docx_contexts
            if "table 1" in (context.section or "")
        )
        self.assertEqual(docx_table.section, "block 7 / table 1")
        self.assertIn("Kiểm thử phần mềm", docx_table.text)
        self.assertEqual(set(docx_table.to_api_context()), {"id", "text", "section"})
        self.assertEqual(
            docx_table.to_api_source(),
            {
                "document_id": "R01-2",
                "version": "0.1",
                "section": "block 7 / table 1",
            },
        )

        txt_line_seven = next(
            context for context in txt_contexts
            if context.section == "line 7"
        )
        self.assertIn("24 giờ", txt_line_seven.text)
        self.assertEqual(
            set(txt_line_seven.to_api_context()),
            {"id", "text", "section"},
        )
        self.assertEqual(
            txt_line_seven.to_internal_metadata()["section"],
            "line 7",
        )
        for context in pdf_contexts + docx_contexts + txt_contexts:
            self.assertNotEqual(context.page is not None, context.section is not None)

    def test_rejects_context_lookup_outside_approved_manifest(self):
        manifest = load_source_manifest(
            self.approved_manifest_path,
            self.fixture_dir,
            self.approved_manifest_path,
        )
        with self.assertRaises(UnapprovedSourceError):
            manifest.contexts_for("UNAPPROVED-99", "0.1")

    def test_context_requires_exactly_one_valid_locator(self):
        common = {
            "document_id": "R01-1",
            "version": "0.1",
            "scope": "development_test",
            "file_name": "R01_Tuyen_dung.pdf",
            "sha256": "0" * 64,
            "text": "source text",
        }
        with self.assertRaisesRegex(ValueError, "exactly one locator"):
            SourceContext(**common)
        with self.assertRaisesRegex(ValueError, "exactly one locator"):
            SourceContext(**common, page=1, section="page 1")
        with self.assertRaisesRegex(ValueError, "positive integer"):
            SourceContext(**common, page=0)


if __name__ == "__main__":
    unittest.main(verbosity=2)
