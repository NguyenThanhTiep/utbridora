import json
import sqlite3
import tempfile
import unittest
from contextlib import closing, redirect_stderr, redirect_stdout
from io import StringIO
from pathlib import Path
from unittest.mock import patch

from app.embedder import BGE_M3_MODEL, EMBEDDING_DIMENSIONS
from app.permission_filter import (
    PermissionAwareCandidateReader,
    PermissionValidationError,
)
from app.sqlite_index import IndexIntegrityError, SQLiteIndex
from app.source_manifest import DEVELOPMENT_SCOPE


class TestR03PermissionFiltering(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.real_sqlite_connect = sqlite3.connect

    def setUp(self):
        self.temporary_directory = tempfile.TemporaryDirectory()
        self.database_path = Path(self.temporary_directory.name) / "rag.sqlite3"
        SQLiteIndex(self.database_path)
        self.reader = PermissionAwareCandidateReader(self.database_path)
        self._seed_database()

    def tearDown(self):
        self.temporary_directory.cleanup()

    def _seed_database(self):
        records = (
            ("DOC-A", "1", DEVELOPMENT_SCOPE, "PDF_CANARY_A1", 0.11, 2, None),
            ("DOC-A", "2", DEVELOPMENT_SCOPE, "DOCX_CANARY_A2", 0.22, None, "block 7 / table 1"),
            ("DOC-B", "1", DEVELOPMENT_SCOPE, "TXT_CANARY_B1", 0.33, None, "line 7"),
            ("DOC-X", "2", DEVELOPMENT_SCOPE, "CROSS_CANARY_X2", 0.44, 3, None),
            ("DOC-Y", "1", DEVELOPMENT_SCOPE, "CROSS_CANARY_Y1", 0.55, None, "block 2"),
            ("DOC-PRIVATE", "1", "private_scope", "PRIVATE_SCOPE_CANARY", 0.99, 9, None),
        )

        with closing(self.real_sqlite_connect(self.database_path)) as connection:
            with connection:
                connection.execute("PRAGMA foreign_keys = ON")
                connection.execute("PRAGMA ignore_check_constraints = ON")
                for index, record in enumerate(records):
                    (
                        document_id,
                        version,
                        scope,
                        text,
                        vector_value,
                        page,
                        section,
                    ) = record
                    file_name = f"{document_id}_{version}.pdf"
                    source_sha256 = chr(ord("a") + index) * 64
                    connection.execute(
                        """
                        INSERT INTO documents (
                            document_id, version, scope, file_name, source_sha256
                        ) VALUES (?, ?, ?, ?, ?)
                        """,
                        (document_id, version, scope, file_name, source_sha256),
                    )
                    connection.execute(
                        """
                        INSERT INTO chunks (
                            chunk_id, document_id, version, scope, file_name,
                            source_sha256, chunk_text, page, section, source_start,
                            source_end, embedding_model, embedding_model_digest,
                            embedding_dimensions, vector_json
                        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        """,
                        (
                            f"chunk-{index}",
                            document_id,
                            version,
                            scope,
                            file_name,
                            source_sha256,
                            text,
                            page,
                            section,
                            0,
                            len(text),
                            BGE_M3_MODEL,
                            "d" * 64,
                            EMBEDDING_DIMENSIONS,
                            json.dumps([vector_value] * EMBEDDING_DIMENSIONS),
                        ),
                    )

    def test_reads_exact_authorized_document_and_version(self):
        candidates = self.reader.read_candidates([("DOC-A", "1")])

        self.assertEqual(
            [(item.document_id, item.version) for item in candidates],
            [("DOC-A", "1")],
        )

    def test_reads_multiple_exact_document_version_pairs(self):
        candidates = self.reader.read_candidates(
            [("DOC-A", "1"), ("DOC-B", "1")]
        )

        self.assertEqual(
            {(item.document_id, item.version) for item in candidates},
            {("DOC-A", "1"), ("DOC-B", "1")},
        )

    def test_excludes_document_id_not_granted(self):
        self.assertEqual(
            self.reader.read_candidates([("DOC-UNKNOWN", "1")]),
            [],
        )

    def test_excludes_granted_document_with_wrong_version(self):
        self.assertEqual(
            self.reader.read_candidates([("DOC-A", "99")]),
            [],
        )

    def test_does_not_cross_match_document_ids_and_versions(self):
        candidates = self.reader.read_candidates(
            [("DOC-X", "1"), ("DOC-Y", "2")]
        )

        self.assertEqual(candidates, [])

    def test_excludes_rows_outside_development_scope(self):
        self.assertEqual(
            self.reader.read_candidates([("DOC-PRIVATE", "1")]),
            [],
        )

    def test_missing_permission_information_fails_closed(self):
        with self.assertRaises(PermissionValidationError):
            self.reader.read_candidates(None)

    def test_empty_permissions_fail_closed(self):
        with self.assertRaises(PermissionValidationError):
            self.reader.read_candidates([])

    def test_malformed_permission_pairs_fail_closed(self):
        invalid_inputs = (
            "DOC-A",
            {"document_id": "DOC-A", "version": "1"},
            [("DOC-A",)],
            [("DOC-A", "1", "extra")],
            [(None, "1")],
            [("", "1")],
            [(" DOC-A", "1")],
        )
        for permissions in invalid_inputs:
            with self.subTest(permissions=permissions):
                with self.assertRaises(PermissionValidationError):
                    self.reader.read_candidates(permissions)

    def test_duplicate_permission_pair_is_rejected(self):
        with self.assertRaises(PermissionValidationError):
            self.reader.read_candidates([("DOC-A", "1"), ("DOC-A", "1")])

    def test_revoked_permission_is_not_reused_on_next_read(self):
        first = self.reader.read_candidates([("DOC-A", "1")])
        second = self.reader.read_candidates([("DOC-B", "1")])

        self.assertEqual([item.document_id for item in first], ["DOC-A"])
        self.assertEqual([item.document_id for item in second], ["DOC-B"])

    def test_missing_document_returns_no_candidates(self):
        self.assertEqual(
            self.reader.read_candidates([("NOT-INDEXED", "4")]),
            [],
        )

    def test_sql_injection_shaped_permission_is_only_data(self):
        candidates = self.reader.read_candidates(
            [("DOC-A' OR 1=1 --", "1")]
        )

        self.assertEqual(candidates, [])

    def test_unauthorized_text_and_vector_do_not_appear_in_output_or_logs(self):
        stdout = StringIO()
        stderr = StringIO()
        with redirect_stdout(stdout), redirect_stderr(stderr):
            candidates = self.reader.read_candidates([("DOC-A", "1")])
        rendered = repr(candidates) + stdout.getvalue() + stderr.getvalue()

        self.assertNotIn("PRIVATE_SCOPE_CANARY", rendered)
        self.assertNotIn("0.99", rendered)
        self.assertNotIn("CROSS_CANARY", rendered)
        self.assertNotIn("0.44", rendered)
        self.assertNotIn("0.55", rendered)

    def test_preserves_chunk_metadata_embedding_and_source_locator(self):
        candidates = self.reader.read_candidates(
            [("DOC-A", "1"), ("DOC-A", "2"), ("DOC-B", "1")]
        )
        by_key = {
            (item.document_id, item.version): item
            for item in candidates
        }
        pdf_chunk = by_key[("DOC-A", "1")]
        docx_chunk = by_key[("DOC-A", "2")]
        txt_chunk = by_key[("DOC-B", "1")]

        self.assertEqual(pdf_chunk.chunk_id, "chunk-0")
        self.assertEqual(pdf_chunk.page, 2)
        self.assertIsNone(pdf_chunk.section)
        self.assertEqual(pdf_chunk.source_sha256, "a" * 64)
        self.assertEqual(pdf_chunk.scope, DEVELOPMENT_SCOPE)
        self.assertEqual(pdf_chunk.embedding_model, BGE_M3_MODEL)
        self.assertEqual(pdf_chunk.embedding_model_digest, "d" * 64)
        self.assertEqual(pdf_chunk.embedding_dimensions, EMBEDDING_DIMENSIONS)
        self.assertEqual(len(pdf_chunk.vector), EMBEDDING_DIMENSIONS)
        self.assertEqual(docx_chunk.section, "block 7 / table 1")
        self.assertEqual(txt_chunk.section, "line 7")
        for item in candidates:
            self.assertNotEqual(item.page is None, item.section is None)

    def test_invalid_stored_vector_fails_without_returning_candidates(self):
        with closing(self.real_sqlite_connect(self.database_path)) as connection:
            with connection:
                connection.execute(
                    "UPDATE chunks SET vector_json = ? WHERE chunk_id = ?",
                    ("invalid-json", "chunk-0"),
                )

        with self.assertRaises(IndexIntegrityError):
            self.reader.read_candidates([("DOC-A", "1")])

    def test_filter_is_executed_in_the_sql_candidate_query(self):
        statements = []

        def connect_with_trace(*args, **kwargs):
            connection = self.real_sqlite_connect(*args, **kwargs)
            connection.set_trace_callback(statements.append)
            return connection

        with patch(
            "app.permission_filter.sqlite3.connect",
            side_effect=connect_with_trace,
        ):
            self.reader.read_candidates([("DOC-A", "1")])

        selects = [
            statement
            for statement in statements
            if statement.lstrip().upper().startswith("WITH")
        ]
        self.assertEqual(len(selects), 1)
        query = selects[0].upper()
        self.assertIn("WITH ALLOWED(DOCUMENT_ID, VERSION) AS (VALUES", query)
        self.assertIn("JOIN CHUNKS AS C", query)
        self.assertIn("C.DOCUMENT_ID = A.DOCUMENT_ID", query)
        self.assertIn("C.VERSION = A.VERSION", query)
        self.assertIn("WHERE C.SCOPE = 'DEVELOPMENT_TEST'", query)
        self.assertNotIn("SELECT * FROM CHUNKS", query)

    def test_invalid_permissions_do_not_open_database_or_fallback(self):
        with patch("app.permission_filter.sqlite3.connect") as connect:
            with self.assertRaises(PermissionValidationError):
                self.reader.read_candidates([])

        connect.assert_not_called()


if __name__ == "__main__":
    unittest.main(verbosity=2)
