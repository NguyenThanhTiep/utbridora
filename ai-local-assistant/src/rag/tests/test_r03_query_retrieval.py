import json
import sqlite3
import tempfile
import unittest
from contextlib import closing
from dataclasses import replace
from pathlib import Path
from unittest.mock import patch

from app.context_builder import build_retrieval_context
from app.embedder import (
    BGE_M3_MODEL,
    EMBEDDING_DIMENSIONS,
    OllamaEmbedder,
    QueryEmbedding,
)
from app.retrieval import (
    DEFAULT_TOP_K,
    PermissionAwareRetriever,
    RetrievalError,
)
from app.sqlite_index import SQLiteIndex
from app.source_manifest import DEVELOPMENT_SCOPE


MODEL_DIGEST = "f" * 64


class FakeResponse:
    def __init__(self, body):
        self.body = body

    def __enter__(self):
        return self

    def __exit__(self, *_):
        return False

    def read(self):
        if isinstance(self.body, bytes):
            return json.dumps(self.body).encode("utf-8")
        return json.dumps(self.body).encode("utf-8")


class TestR03QueryRetrieval(unittest.TestCase):
    def setUp(self):
        self.temporary_directory = tempfile.TemporaryDirectory()
        self.database_path = Path(self.temporary_directory.name) / "rag.sqlite3"
        SQLiteIndex(self.database_path)
        self._seed_database()

    def tearDown(self):
        self.temporary_directory.cleanup()

    def _seed_database(self):
        records = (
            ("DOC-A", "1", "PDF_A", 1.0),
            ("DOC-A", "1", "PDF_A_SECOND", 0.8),
            ("DOC-B", "1", "TXT_B", 0.5),
            ("DOC-C", "1", "PRIVATE_C", -1.0),
        )
        with closing(sqlite3.connect(self.database_path)) as connection:
            with connection:
                connection.execute("PRAGMA foreign_keys = ON")
                connection.execute("PRAGMA ignore_check_constraints = ON")
                seen_documents = set()
                for index, (document_id, version, text, value) in enumerate(records):
                    scope = (
                        DEVELOPMENT_SCOPE
                        if document_id != "DOC-C"
                        else "private_scope"
                    )
                    file_name = f"{document_id}_{version}.txt"
                    source_sha = chr(ord("a") + (ord(document_id[-1]) - ord("A"))) * 64
                    document_key = (document_id, version)
                    if document_key not in seen_documents:
                        connection.execute(
                            """
                            INSERT INTO documents (
                                document_id, version, scope, file_name, source_sha256
                            ) VALUES (?, ?, ?, ?, ?)
                            """,
                            (document_id, version, scope, file_name, source_sha),
                        )
                        seen_documents.add(document_key)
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
                            source_sha,
                            text,
                            index + 1,
                            None,
                            0,
                            len(text),
                            BGE_M3_MODEL,
                            MODEL_DIGEST,
                            EMBEDDING_DIMENSIONS,
                            json.dumps([value] * EMBEDDING_DIMENSIONS),
                        ),
                    )

    def _update_chunk_metadata(self, chunk_id, column, value):
        if column not in {
            "embedding_model",
            "embedding_model_digest",
            "embedding_dimensions",
        }:
            raise ValueError(f"Unsupported test metadata column: {column}")
        with closing(sqlite3.connect(self.database_path)) as connection:
            with connection:
                connection.execute(
                    f"UPDATE chunks SET {column} = ? WHERE chunk_id = ?",
                    (value, chunk_id),
                )

    def set_cosine_test_vectors(self):
        vectors = {
            "chunk-0": [1.0] + [0.0] * (EMBEDDING_DIMENSIONS - 1),
            "chunk-1": [0.8, 0.6] + [0.0] * (EMBEDDING_DIMENSIONS - 2),
            "chunk-2": [0.0, 1.0] + [0.0] * (EMBEDDING_DIMENSIONS - 2),
            "chunk-3": [-1.0] + [0.0] * (EMBEDDING_DIMENSIONS - 1),
        }
        with closing(sqlite3.connect(self.database_path)) as connection:
            with connection:
                for chunk_id, vector in vectors.items():
                    connection.execute(
                        "UPDATE chunks SET vector_json = ? WHERE chunk_id = ?",
                        (json.dumps(vector), chunk_id),
                    )

    @staticmethod
    def _query_embedder(vector_value=1.0):
        embedder = OllamaEmbedder()
        embedder.embed_query = lambda _query: QueryEmbedding(
            vector=(value if False else (vector_value,) * EMBEDDING_DIMENSIONS),
            model_name=BGE_M3_MODEL,
            model_digest=MODEL_DIGEST,
            elapsed_seconds=0.01,
        )
        return embedder

    @staticmethod
    def _axis_query_embedder():
        embedder = OllamaEmbedder()

        def embed_query(query: str) -> QueryEmbedding:
            if not query.strip():
                raise ValueError("Query must not be empty.")
            return QueryEmbedding(
                vector=(1.0,) + (0.0,) * (EMBEDDING_DIMENSIONS - 1),
                model_name=BGE_M3_MODEL,
                model_digest=MODEL_DIGEST,
                elapsed_seconds=0.01,
            )

        embedder.embed_query = embed_query
        return embedder

    def test_valid_retrieval_ranks_descending_and_applies_top_k(self):
        retriever = PermissionAwareRetriever(
            self.database_path,
            embedder=self._query_embedder(),
        )
        result = retriever.retrieve(
            "approved question",
            [("DOC-A", "1"), ("DOC-B", "1")],
            top_k=3,
        )

        self.assertEqual(result.candidate_count, 3)
        self.assertEqual(
            [item.score for item in result.ranked_chunks],
            sorted(
                [item.score for item in result.ranked_chunks],
                reverse=True,
            ),
        )
        self.assertEqual(len(result.ranked_chunks), 3)
        self.assertEqual(result.ranked_chunks[0].chunk_id, "chunk-0")
        self.assertEqual(result.ranked_chunks[0].chunk.page, 1)

    def test_missing_or_malformed_index_digest_fails_before_embedding(self):
        for digest in (None, "not-a-digest", "g" * 64):
            with self.subTest(digest=digest):
                self._update_chunk_metadata(
                    "chunk-0",
                    "embedding_model_digest",
                    digest,
                )
                embedder = self._query_embedder()
                retriever = PermissionAwareRetriever(
                    self.database_path,
                    embedder=embedder,
                )
                with patch.object(
                    embedder,
                    "embed_query",
                    wraps=embedder.embed_query,
                ) as query_embed:
                    with self.assertRaises(RetrievalError):
                        retriever.retrieve("q", [("DOC-A", "1")])
                query_embed.assert_not_called()

    def test_equal_but_invalid_index_and_query_digests_are_rejected(self):
        invalid_digest = "not-a-digest"
        self._update_chunk_metadata(
            "chunk-0",
            "embedding_model_digest",
            invalid_digest,
        )
        embedder = self._query_embedder()
        embedder.embed_query = lambda _query: QueryEmbedding(
            vector=(1.0,) + (0.0,) * (EMBEDDING_DIMENSIONS - 1),
            model_name=BGE_M3_MODEL,
            model_digest=invalid_digest,
            elapsed_seconds=0.01,
        )
        retriever = PermissionAwareRetriever(self.database_path, embedder=embedder)

        with self.assertRaises(RetrievalError):
            retriever.retrieve("q", [("DOC-A", "1")])

    def test_inconsistent_index_digests_fail_before_embedding(self):
        self._update_chunk_metadata(
            "chunk-1",
            "embedding_model_digest",
            "e" * 64,
        )
        embedder = self._query_embedder()
        retriever = PermissionAwareRetriever(
            self.database_path,
            embedder=embedder,
        )

        with patch.object(
            embedder,
            "embed_query",
            wraps=embedder.embed_query,
        ) as query_embed:
            with self.assertRaisesRegex(RetrievalError, "inconsistent model digests"):
                retriever.retrieve("q", [("DOC-A", "1")])
        query_embed.assert_not_called()

    def test_same_model_tag_with_different_valid_digest_fails_closed(self):
        self._update_chunk_metadata(
            "chunk-2",
            "embedding_model_digest",
            "e" * 64,
        )
        embedder = self._query_embedder()
        retriever = PermissionAwareRetriever(
            self.database_path,
            embedder=embedder,
        )

        with self.assertRaisesRegex(RetrievalError, "incompatible model digests"):
            retriever.retrieve("q", [("DOC-B", "1")])

    def test_missing_or_malformed_query_digest_fails_closed(self):
        vector = (1.0,) + (0.0,) * (EMBEDDING_DIMENSIONS - 1)
        for digest in (None, "not-a-digest", "g" * 64):
            with self.subTest(digest=digest):
                embedder = self._query_embedder()
                embedder.embed_query = lambda _query, value=digest: QueryEmbedding(
                    vector=vector,
                    model_name=BGE_M3_MODEL,
                    model_digest=value,
                    elapsed_seconds=0.01,
                )
                retriever = PermissionAwareRetriever(
                    self.database_path,
                    embedder=embedder,
                )

                with self.assertRaises(RetrievalError):
                    retriever.retrieve("q", [("DOC-A", "1")])

    def test_incompatible_index_model_and_dimensions_fail_before_embedding(self):
        valid_embedder = self._query_embedder()
        retriever = PermissionAwareRetriever(
            self.database_path,
            embedder=valid_embedder,
        )
        candidate = retriever.reader.read_candidates([("DOC-B", "1")])[0]

        for changes in (
            {"embedding_model": "other-model:latest"},
            {"embedding_dimensions": EMBEDDING_DIMENSIONS - 1},
        ):
            with self.subTest(changes=changes):
                retriever.reader.read_candidates = lambda _grants, changes=changes: [
                    replace(candidate, **changes)
                ]
                with patch.object(
                    valid_embedder,
                    "embed_query",
                    wraps=valid_embedder.embed_query,
                ) as query_embed:
                    with self.assertRaises(RetrievalError):
                        retriever.retrieve("q", [("DOC-B", "1")])
                query_embed.assert_not_called()

    def test_incompatible_query_dimensions_fail_before_ranking(self):
        embedder = self._query_embedder()
        embedder.embed_query = lambda _query: QueryEmbedding(
            vector=(1.0,) * (EMBEDDING_DIMENSIONS - 1),
            model_name=BGE_M3_MODEL,
            model_digest=MODEL_DIGEST,
            elapsed_seconds=0.01,
        )
        retriever = PermissionAwareRetriever(
            self.database_path,
            embedder=embedder,
        )

        with self.assertRaisesRegex(RetrievalError, "invalid vector"):
            retriever.retrieve("q", [("DOC-A", "1")])

    def test_default_top_k_is_three(self):
        self.assertEqual(DEFAULT_TOP_K, 3)

    def test_none_min_score_preserves_unfiltered_top_k_results(self):
        retriever = PermissionAwareRetriever(
            self.database_path,
            embedder=self._query_embedder(),
        )
        permissions = [("DOC-A", "1"), ("DOC-B", "1")]

        default_result = retriever.retrieve("q", permissions)
        unfiltered_result = retriever.retrieve(
            "q",
            permissions,
            min_score=None,
        )

        self.assertEqual(
            unfiltered_result.ranked_chunks,
            default_result.ranked_chunks,
        )
        self.assertEqual(len(unfiltered_result.ranked_chunks), DEFAULT_TOP_K)

    def test_min_score_filters_before_top_k_and_keeps_equal_scores(self):
        self.set_cosine_test_vectors()
        retriever = PermissionAwareRetriever(
            self.database_path,
            embedder=self._axis_query_embedder(),
        )
        permissions = [("DOC-A", "1"), ("DOC-B", "1")]

        above_boundary = retriever.retrieve(
            "q",
            permissions,
            min_score=0.9,
        )
        at_boundary = retriever.retrieve(
            "q",
            permissions,
            min_score=0.8,
        )
        below_boundary = retriever.retrieve(
            "q",
            permissions,
            min_score=0.75,
        )

        self.assertEqual([item.chunk_id for item in above_boundary.ranked_chunks], ["chunk-0"])
        self.assertEqual(
            [item.chunk_id for item in at_boundary.ranked_chunks],
            ["chunk-0", "chunk-1"],
        )
        self.assertAlmostEqual(at_boundary.ranked_chunks[1].score, 0.8)
        self.assertEqual(
            [item.chunk_id for item in below_boundary.ranked_chunks],
            ["chunk-0", "chunk-1"],
        )
        self.assertLess(len(above_boundary.ranked_chunks), DEFAULT_TOP_K)
        package = build_retrieval_context(at_boundary)
        self.assertEqual(
            [context["id"] for context in package.contexts],
            ["chunk-0", "chunk-1"],
        )
        self.assertEqual(
            [set(context) for context in package.contexts],
            [{"id", "text", "page"}, {"id", "text", "page"}],
        )
        self.assertEqual(
            package.sources,
            (
                {"document_id": "DOC-A", "version": "1", "page": 1},
                {"document_id": "DOC-A", "version": "1", "page": 2},
            ),
        )

    def test_min_score_can_return_no_context_without_permission_fallback(self):
        self.set_cosine_test_vectors()
        retriever = PermissionAwareRetriever(
            self.database_path,
            embedder=self._axis_query_embedder(),
        )

        result = retriever.retrieve(
            "q",
            [("DOC-B", "1")],
            min_score=0.1,
        )
        package = build_retrieval_context(result)

        self.assertEqual(result.candidate_count, 1)
        self.assertEqual(result.ranked_chunks, ())
        self.assertEqual(package.contexts, ())
        self.assertEqual(package.sources, ())

    def test_invalid_min_score_is_rejected(self):
        retriever = PermissionAwareRetriever(
            self.database_path,
            embedder=self._query_embedder(),
        )
        invalid_scores = (
            True,
            False,
            "0.5",
            float("nan"),
            float("inf"),
            float("-inf"),
            -1.01,
            1.01,
        )

        for min_score in invalid_scores:
            with self.subTest(min_score=min_score):
                with self.assertRaises(ValueError):
                    retriever.retrieve(
                        "q",
                        [("DOC-A", "1")],
                        min_score=min_score,
                    )

    def test_no_candidates_does_not_call_query_embedding(self):
        embedder = OllamaEmbedder()
        with patch.object(embedder, "embed_query") as query_embed:
            retriever = PermissionAwareRetriever(
                self.database_path,
                embedder=embedder,
            )
            result = retriever.retrieve(
                "no access",
                [("DOC-UNKNOWN", "1")],
            )

        query_embed.assert_not_called()
        self.assertEqual(result.ranked_chunks, ())
        self.assertIsNone(result.query_embedding)

    def test_no_permissions_fail_closed_and_do_not_embed(self):
        embedder = OllamaEmbedder()
        with patch.object(embedder, "embed_query") as query_embed:
            retriever = PermissionAwareRetriever(
                self.database_path,
                embedder=embedder,
            )
            with self.assertRaises(ValueError):
                retriever.retrieve("question", [])

        query_embed.assert_not_called()

    def test_wrong_version_scope_and_private_data_are_not_retrieved(self):
        retriever = PermissionAwareRetriever(
            self.database_path,
            embedder=self._query_embedder(),
        )
        wrong = retriever.retrieve(
            "question",
            [("DOC-A", "99"), ("DOC-C", "1")],
            min_score=0.48,
        )
        self.assertEqual(wrong.ranked_chunks, ())
        self.assertEqual(wrong.candidate_count, 0)

    def test_revoked_permission_is_not_reused(self):
        retriever = PermissionAwareRetriever(
            self.database_path,
            embedder=self._query_embedder(),
        )
        first = retriever.retrieve("q", [("DOC-A", "1")])
        second = retriever.retrieve("q", [("DOC-B", "1")])

        self.assertEqual(
            {item.chunk.document_id for item in first.ranked_chunks},
            {"DOC-A"},
        )
        self.assertEqual(
            {item.chunk.document_id for item in second.ranked_chunks},
            {"DOC-B"},
        )

    def test_stable_ties_keep_database_candidate_order(self):
        retriever = PermissionAwareRetriever(
            self.database_path,
            embedder=self._query_embedder(vector_value=0.8),
        )
        result = retriever.retrieve(
            "q",
            [("DOC-A", "1")],
            min_score=1.0,
        )
        self.assertEqual(
            [item.chunk_id for item in result.ranked_chunks],
            ["chunk-0", "chunk-1"],
        )

    def test_metadata_locator_and_source_sha_are_preserved(self):
        retriever = PermissionAwareRetriever(
            self.database_path,
            embedder=self._query_embedder(),
        )
        result = retriever.retrieve("q", [("DOC-A", "1")])
        chunk = result.ranked_chunks[0].chunk

        self.assertEqual(chunk.document_id, "DOC-A")
        self.assertEqual(chunk.version, "1")
        self.assertEqual(chunk.scope, DEVELOPMENT_SCOPE)
        self.assertEqual(chunk.source_sha256, "a" * 64)
        self.assertEqual(chunk.page, 1)
        self.assertEqual(chunk.embedding_model, BGE_M3_MODEL)
        self.assertEqual(chunk.embedding_model_digest, MODEL_DIGEST)

    def test_high_similarity_private_candidate_is_never_returned(self):
        retriever = PermissionAwareRetriever(
            self.database_path,
            embedder=self._query_embedder(),
        )
        result = retriever.retrieve("q", [("DOC-C", "1")])
        self.assertEqual(result.ranked_chunks, ())
        self.assertEqual(result.candidate_count, 0)

    def test_invalid_top_k_is_rejected(self):
        retriever = PermissionAwareRetriever(
            self.database_path,
            embedder=self._query_embedder(),
        )
        for top_k in (0, -1, True, 1.5):
            with self.subTest(top_k=top_k):
                with self.assertRaises(ValueError):
                    retriever.retrieve("q", [("DOC-A", "1")], top_k)


class TestCosineSimilarity(unittest.TestCase):
    def test_cosine_similarity_exact_values(self):
        from app.embedder import cosine_similarity

        vector = [0.0] * EMBEDDING_DIMENSIONS
        vector[0] = 1.0
        opposite = [-value for value in vector]
        perpendicular = [0.0] * EMBEDDING_DIMENSIONS
        perpendicular[1] = 1.0

        self.assertAlmostEqual(cosine_similarity(vector, vector), 1.0)
        self.assertAlmostEqual(cosine_similarity(vector, opposite), -1.0)
        self.assertAlmostEqual(cosine_similarity(vector, perpendicular), 0.0)

    def test_cosine_similarity_rejects_invalid_vectors(self):
        from app.embedder import cosine_similarity

        valid = [0.25] * EMBEDDING_DIMENSIONS
        with self.assertRaises(ValueError):
            cosine_similarity(valid[:-1], valid)
        with self.assertRaises(ValueError):
            cosine_similarity([0.0] * EMBEDDING_DIMENSIONS, valid)


if __name__ == "__main__":
    unittest.main(verbosity=2)
