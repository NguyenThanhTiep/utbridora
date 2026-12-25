import json
import sqlite3
import tempfile
import unittest
from contextlib import closing
from pathlib import Path

from app.context_builder import (
    MAX_CONTEXTS,
    ContextValidationError,
    build_retrieval_context,
)
from app.embedder import BGE_M3_MODEL, EMBEDDING_DIMENSIONS, QueryEmbedding
from app.permission_filter import PermissionValidationError
from app.retrieval import PermissionAwareRetriever, RankedChunk, RetrievalResult
from app.sqlite_index import IndexedChunk, SQLiteIndex
from app.source_manifest import DEVELOPMENT_SCOPE


MODEL_DIGEST = "f" * 64


def make_chunk(
    chunk_id="chunk-a",
    document_id="DOC-A",
    version="v1",
    scope=DEVELOPMENT_SCOPE,
    text="Exact source text.",
    page=None,
    section="block 1",
):
    return IndexedChunk(
        chunk_id=chunk_id,
        document_id=document_id,
        version=version,
        scope=scope,
        file_name="source.docx",
        source_sha256="a" * 64,
        text=text,
        page=page,
        section=section,
        source_start=0,
        source_end=len(text),
        embedding_model=BGE_M3_MODEL,
        embedding_model_digest=MODEL_DIGEST,
        embedding_dimensions=EMBEDDING_DIMENSIONS,
        vector=(0.1,) * EMBEDDING_DIMENSIONS,
    )


def make_result(*chunks):
    ranked = tuple(
        RankedChunk(chunk=chunk, score=1.0 - index * 0.1)
        for index, chunk in enumerate(chunks)
    )
    return RetrievalResult(
        ranked_chunks=ranked,
        query_embedding=None,
        candidate_count=len(ranked),
        elapsed_seconds=0.1,
    )


class TestR03ContextBuilder(unittest.TestCase):
    def test_builds_pdf_context_and_source_with_exact_page(self):
        chunk = make_chunk(
            chunk_id="pdf-chunk",
            text="PDF passage as extracted.",
            page=3,
            section=None,
        )

        package = build_retrieval_context(make_result(chunk))

        self.assertEqual(
            package.contexts,
            ({"id": "pdf-chunk", "text": "PDF passage as extracted.", "page": 3},),
        )
        self.assertEqual(
            package.sources,
            ({"document_id": "DOC-A", "version": "v1", "page": 3},),
        )

    def test_preserves_docx_paragraph_and_table_locators(self):
        paragraph = make_chunk(
            chunk_id="docx-paragraph",
            text="Paragraph text.",
            section="block 2",
        )
        table = make_chunk(
            chunk_id="docx-table",
            text="Header | Value",
            section="block 4 / table 1 / rows 1-2",
        )

        package = build_retrieval_context(make_result(paragraph, table))

        self.assertEqual(package.contexts[0]["section"], "block 2")
        self.assertEqual(
            package.contexts[1]["section"],
            "block 4 / table 1 / rows 1-2",
        )
        self.assertEqual(package.sources[1]["section"], "block 4 / table 1 / rows 1-2")

    def test_preserves_txt_line_locator(self):
        chunk = make_chunk(
            chunk_id="txt-chunk",
            text="TXT passage with original line span.",
            section="lines 7-9",
        )

        package = build_retrieval_context(make_result(chunk))

        self.assertEqual(package.contexts[0]["section"], "lines 7-9")
        self.assertEqual(package.sources[0]["section"], "lines 7-9")

    def test_uses_exact_contract_fields_and_preserves_ranked_order(self):
        first = make_chunk(
            chunk_id="first",
            document_id="DOC-A",
            text="First original passage.",
            page=2,
            section=None,
        )
        second = make_chunk(
            chunk_id="second",
            document_id="DOC-B",
            version="v4",
            text="Second original passage.",
            section="block 5 / table 2",
        )

        package = build_retrieval_context(make_result(first, second))

        self.assertEqual([item["id"] for item in package.contexts], ["first", "second"])
        self.assertEqual(
            [item["text"] for item in package.contexts],
            ["First original passage.", "Second original passage."],
        )
        self.assertEqual(
            [set(item) for item in package.contexts],
            [{"id", "text", "page"}, {"id", "text", "section"}],
        )
        self.assertEqual(
            [set(item) for item in package.sources],
            [
                {"document_id", "version", "page"},
                {"document_id", "version", "section"},
            ],
        )
        rendered = json.dumps(
            {"contexts": package.contexts, "sources": package.sources}
        )
        for forbidden in (
            "score",
            "file_name",
            "file_path",
            "source_sha256",
            "embedding_model",
            "scope",
        ):
            self.assertNotIn(forbidden, rendered)

    def test_returns_empty_context_and_sources_for_empty_retrieval(self):
        package = build_retrieval_context(
            RetrievalResult((), None, 0, 0.0)
        )

        self.assertEqual(package.contexts, ())
        self.assertEqual(package.sources, ())

    def test_limits_context_to_contract_maximum_preserving_rank_order(self):
        chunks = tuple(
            make_chunk(chunk_id=f"chunk-{index}", section=f"line {index + 1}")
            for index in range(MAX_CONTEXTS + 2)
        )

        package = build_retrieval_context(make_result(*chunks))

        self.assertEqual(len(package.contexts), MAX_CONTEXTS)
        self.assertEqual(
            [item["id"] for item in package.contexts],
            [f"chunk-{index}" for index in range(MAX_CONTEXTS)],
        )

    def test_rejects_invalid_scope_document_version_and_locator(self):
        invalid_chunks = (
            make_chunk(scope="private_scope"),
            make_chunk(document_id=" DOC-A"),
            make_chunk(version=""),
            make_chunk(page=0, section=None),
            make_chunk(page=True, section=None),
            make_chunk(section="  "),
            make_chunk(page=2, section="block 1"),
        )
        for chunk in invalid_chunks:
            with self.subTest(chunk=chunk):
                with self.assertRaises(ContextValidationError):
                    build_retrieval_context(make_result(chunk))

    def test_rejects_invalid_chunk_identity_text_and_score(self):
        invalid_chunks = (
            make_chunk(chunk_id=""),
            make_chunk(text=" \n "),
            make_chunk(text="x" * 6001),
        )
        for chunk in invalid_chunks:
            with self.subTest(chunk=chunk):
                with self.assertRaises(ContextValidationError):
                    build_retrieval_context(make_result(chunk))

        chunk = make_chunk()
        result = RetrievalResult(
            (RankedChunk(chunk=chunk, score=float("nan")),),
            None,
            1,
            0.1,
        )
        with self.assertRaises(ContextValidationError):
            build_retrieval_context(result)

    def test_rejects_non_retrieval_result(self):
        with self.assertRaises(TypeError):
            build_retrieval_context(object())


class TestR03ContextPermissionIntegration(unittest.TestCase):
    def setUp(self):
        self.temporary_directory = tempfile.TemporaryDirectory()
        self.database_path = Path(self.temporary_directory.name) / "rag.sqlite3"
        SQLiteIndex(self.database_path)
        self._seed_database()

    def tearDown(self):
        self.temporary_directory.cleanup()

    def _seed_database(self):
        with closing(sqlite3.connect(self.database_path)) as connection:
            with connection:
                connection.execute("PRAGMA foreign_keys = ON")
                connection.execute("PRAGMA ignore_check_constraints = ON")
                records = (
                    ("DOC-ALLOWED", "v1", DEVELOPMENT_SCOPE, "Publicly approved text."),
                    ("DOC-FORBIDDEN", "v1", "private_scope", "SECRET_FORBIDDEN_TEXT"),
                )
                for index, (document_id, version, scope, text) in enumerate(records):
                    file_name = f"doc-{index}.txt"
                    digest = chr(ord("a") + index) * 64
                    connection.execute(
                        """
                        INSERT INTO documents (
                            document_id, version, scope, file_name, source_sha256
                        ) VALUES (?, ?, ?, ?, ?)
                        """,
                        (document_id, version, scope, file_name, digest),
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
                            digest,
                            text,
                            None,
                            f"line {index + 1}",
                            0,
                            len(text),
                            BGE_M3_MODEL,
                            MODEL_DIGEST,
                            EMBEDDING_DIMENSIONS,
                            json.dumps([1.0] * EMBEDDING_DIMENSIONS),
                        ),
                    )

    @staticmethod
    def _retriever():
        from app.embedder import OllamaEmbedder

        embedder = OllamaEmbedder()
        embedder.embed_query = lambda query: QueryEmbedding(
            vector=(1.0,) * EMBEDDING_DIMENSIONS,
            model_name=BGE_M3_MODEL,
            model_digest=MODEL_DIGEST,
            elapsed_seconds=0.01,
        )
        return embedder

    def test_retrieval_output_builds_context_from_only_current_permission(self):
        retriever = PermissionAwareRetriever(
            self.database_path,
            embedder=self._retriever(),
        )

        result = retriever.retrieve(
            "approved question",
            [("DOC-ALLOWED", "v1")],
        )
        package = build_retrieval_context(result)

        self.assertEqual(result.candidate_count, 1)
        self.assertEqual(len(package.contexts), 1)
        self.assertEqual(package.contexts[0]["id"], "chunk-0")
        self.assertEqual(package.contexts[0]["text"], "Publicly approved text.")
        rendered = json.dumps({"contexts": package.contexts, "sources": package.sources})
        self.assertNotIn("SECRET_FORBIDDEN_TEXT", rendered)
        self.assertNotIn("DOC-FORBIDDEN", rendered)

    def test_wrong_document_or_version_produces_no_context(self):
        retriever = PermissionAwareRetriever(
            self.database_path,
            embedder=self._retriever(),
        )
        for permissions in (
            [("DOC-UNKNOWN", "v1")],
            [("DOC-ALLOWED", "wrong-version")],
        ):
            with self.subTest(permissions=permissions):
                result = retriever.retrieve("question", permissions)
                package = build_retrieval_context(result)
                self.assertEqual(package.contexts, ())
                self.assertEqual(package.sources, ())

    def test_invalid_or_empty_permissions_fail_closed(self):
        retriever = PermissionAwareRetriever(
            self.database_path,
            embedder=self._retriever(),
        )
        for permissions in (None, [], [("DOC-ALLOWED",)]):
            with self.subTest(permissions=permissions):
                with self.assertRaises(PermissionValidationError):
                    retriever.retrieve("question", permissions)


if __name__ == "__main__":
    unittest.main(verbosity=2)
