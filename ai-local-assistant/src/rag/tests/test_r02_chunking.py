import os
import unittest
from pathlib import Path

from app.chunker import (
    DEFAULT_CHUNK_SIZE,
    DEFAULT_OVERLAP,
    ChunkingError,
    chunk_document,
)
from app.source_manifest import SourceDocument, load_source_manifest


class TestR02Chunking(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        fixture_dir = os.environ.get("R01_FIXTURE_DIR")
        manifest_path = os.environ.get("R02_APPROVED_MANIFEST")
        if not fixture_dir or not manifest_path:
            raise RuntimeError(
                "Set R01_FIXTURE_DIR and R02_APPROVED_MANIFEST to run "
                "the approved-fixture chunking tests."
            )

        cls.fixture_dir = Path(fixture_dir).expanduser()
        cls.manifest_path = Path(manifest_path).expanduser()
        cls.manifest = load_source_manifest(
            cls.manifest_path,
            cls.fixture_dir,
            cls.manifest_path,
        )

    def source(self, document_id):
        return next(
            document
            for document in self.manifest.documents
            if document.document_id == document_id
        )

    @staticmethod
    def synthetic_document(file_format, result):
        return SourceDocument(
            document_id="TEST-SYNTHETIC",
            version="1",
            file_name=f"synthetic.{file_format.lower()}",
            file_format=file_format,
            sha256="a" * 64,
            scope="development_test",
            file_path=Path("synthetic"),
            reader_result=result,
        )

    def test_pdf_chunks_stay_within_page_and_preserve_document_metadata(self):
        document = self.source("R01-1")
        chunks = chunk_document(document)

        self.assertTrue(chunks)
        self.assertTrue(all(chunk.page in (1, 2) for chunk in chunks))
        self.assertTrue(all(len(chunk.text) <= DEFAULT_CHUNK_SIZE for chunk in chunks))
        self.assertTrue(all(chunk.document_id == document.document_id for chunk in chunks))
        self.assertTrue(all(chunk.version == document.version for chunk in chunks))
        self.assertTrue(all(chunk.scope == document.scope for chunk in chunks))
        self.assertTrue(all(chunk.source_sha256 == document.sha256 for chunk in chunks))
        self.assertTrue(all(chunk.text.strip() for chunk in chunks))

        for page_number, expected in (
            (1, "10 tuần"),
            (2, "MX-JAVA-07"),
        ):
            page_text = "".join(
                chunk.text for chunk in chunks if chunk.page == page_number
            )
            self.assertIn(expected, page_text)

    def test_docx_preserves_block_order_and_table_header_when_split(self):
        header = "Kỹ năng | Mô tả cần giữ trong mọi đoạn"
        body_rows = [f"R{i} | " + ("nội dung năng lực " * 8) for i in range(1, 6)]
        blocks = [
            {
                "block_number": 7,
                "type": "table",
                "table_number": 1,
                "rows": [["Kỹ năng", "Mô tả cần giữ trong mọi đoạn"]]
                + [[f"R{i}", "nội dung năng lực " * 8] for i in range(1, 6)],
                "text": "\n".join([header] + body_rows),
            }
        ]
        document = self.synthetic_document(
            "DOCX",
            {"file_type": "DOCX", "blocks": blocks},
        )

        chunks = chunk_document(document)

        self.assertGreater(len(chunks), 1)
        self.assertTrue(all(len(chunk.text) <= DEFAULT_CHUNK_SIZE for chunk in chunks))
        self.assertTrue(all(header in chunk.text for chunk in chunks))
        self.assertTrue(all("block 7 / table 1 / rows" in chunk.section for chunk in chunks))
        self.assertEqual(
            [chunk.source_start for chunk in chunks],
            sorted(chunk.source_start for chunk in chunks),
        )
        self.assertIn("R5", "".join(chunk.text for chunk in chunks))

    def test_real_docx_table_retains_original_block_and_row_locator(self):
        document = self.source("R01-2")
        table_block = next(
            block
            for block in document.reader_result["blocks"]
            if block["type"] == "table"
        )

        chunks = chunk_document(document)
        table_chunks = [
            chunk for chunk in chunks
            if f"block {table_block['block_number']} / table "
            f"{table_block['table_number']}" in chunk.section
        ]

        self.assertTrue(table_chunks)
        self.assertIn("Kiểm thử phần mềm", "".join(chunk.text for chunk in table_chunks))
        block_numbers = [
            int(chunk.section.split("block ", 1)[1].split(" /", 1)[0])
            for chunk in chunks
        ]
        self.assertEqual(block_numbers, sorted(block_numbers))

    def test_txt_chunks_retain_original_line_ranges_and_unicode(self):
        document = self.source("R01-3")
        chunks = chunk_document(document)
        original_text = document.reader_result["text"]

        self.assertTrue(chunks)
        self.assertTrue(
            all(
                chunk.section.startswith("line")
                or chunk.section.startswith("lines")
                for chunk in chunks
            )
        )
        self.assertIn("THỰC TẬP", original_text)
        self.assertIn("Sinh viên nộp nhật ký", original_text)
        self.assertTrue(all(len(chunk.text) <= DEFAULT_CHUNK_SIZE for chunk in chunks))
        self.assertTrue(all(chunk.text.strip() for chunk in chunks))
        for chunk in chunks:
            self.assertEqual(
                chunk.text,
                original_text[chunk.source_start:chunk.source_end],
            )

    def test_long_text_uses_exact_character_overlap_without_gaps(self):
        text = "A" * 520
        document = self.synthetic_document(
            "PDF",
            {
                "file_type": "PDF",
                "pages": [
                    {
                        "page_number": 4,
                        "text": text,
                        "has_text": True,
                    }
                ],
            },
        )

        chunks = chunk_document(document)

        self.assertGreater(len(chunks), 2)
        self.assertTrue(all(len(chunk.text) <= DEFAULT_CHUNK_SIZE for chunk in chunks))
        for previous, current in zip(chunks, chunks[1:]):
            self.assertEqual(
                previous.source_end - current.source_start,
                DEFAULT_OVERLAP,
            )
            self.assertEqual(previous.page, current.page)
        self.assertEqual("".join(
            [chunks[0].text] + [chunk.text[DEFAULT_OVERLAP:] for chunk in chunks[1:]]
        ), text)

    def test_empty_pdf_docx_and_txt_produce_no_chunks(self):
        empty_documents = (
            self.synthetic_document(
                "PDF",
                {
                    "file_type": "PDF",
                    "pages": [{"page_number": 1, "text": "", "has_text": False}],
                },
            ),
            self.synthetic_document(
                "DOCX",
                {
                    "file_type": "DOCX",
                    "blocks": [
                        {
                            "block_number": 1,
                            "type": "paragraph",
                            "text": "   ",
                        },
                        {
                            "block_number": 2,
                            "type": "table",
                            "table_number": 1,
                            "rows": [["", ""]],
                            "text": "",
                        },
                    ],
                },
            ),
            self.synthetic_document(
                "TXT",
                {"file_type": "TXT", "text": "\n \n", "blocks": []},
            ),
        )

        for document in empty_documents:
            with self.subTest(file_format=document.file_format):
                self.assertEqual(chunk_document(document), [])

    def test_chunk_ids_are_stable_and_api_context_has_only_locator_fields(self):
        document = self.source("R01-3")
        first_run = chunk_document(document)
        second_run = chunk_document(document)

        self.assertEqual(
            [chunk.chunk_id for chunk in first_run],
            [chunk.chunk_id for chunk in second_run],
        )
        self.assertEqual(len({chunk.chunk_id for chunk in first_run}), len(first_run))
        for chunk in first_run:
            context = chunk.to_api_context()
            self.assertEqual(set(context), {"id", "text", "section"})
            self.assertNotIn("page", context)
            metadata = chunk.to_internal_metadata()
            self.assertEqual(metadata["document_id"], document.document_id)
            self.assertEqual(metadata["version"], document.version)
            self.assertEqual(metadata["scope"], document.scope)
            self.assertEqual(metadata["source_sha256"], document.sha256)

    def test_rejects_table_header_that_cannot_fit_with_source_content(self):
        document = self.synthetic_document(
            "DOCX",
            {
                "file_type": "DOCX",
                "blocks": [
                    {
                        "block_number": 1,
                        "type": "table",
                        "table_number": 1,
                        "rows": [["H" * 205], ["B" * 50]],
                        "text": "H" * 205 + "\n" + "B" * 50,
                    }
                ],
            },
        )

        with self.assertRaises(ChunkingError):
            chunk_document(document)


if __name__ == "__main__":
    unittest.main(verbosity=2)
