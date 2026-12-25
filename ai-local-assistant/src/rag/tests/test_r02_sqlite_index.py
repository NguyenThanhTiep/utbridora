import os
import sqlite3
import tempfile
import unittest
from contextlib import closing
from dataclasses import replace
from pathlib import Path

from app.chunker import chunk_document
from app.embedder import (
    BGE_M3_MODEL,
    EMBEDDING_DIMENSIONS,
    EmbeddedChunk,
    EmbeddingResult,
)
from app.sqlite_index import IndexValidationError, SQLiteIndex
from app.source_manifest import load_source_manifest


MODEL_DIGEST = "e" * 64


class TestR02SQLiteIndex(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        fixture_dir = os.environ.get("R01_FIXTURE_DIR")
        manifest_path = os.environ.get("R02_APPROVED_MANIFEST")
        if not fixture_dir or not manifest_path:
            raise RuntimeError(
                "Set R01_FIXTURE_DIR and R02_APPROVED_MANIFEST to run "
                "the approved-fixture SQLite tests."
            )
        cls.fixture_dir = Path(fixture_dir).expanduser()
        cls.manifest_path = Path(manifest_path).expanduser()
        cls.manifest = load_source_manifest(
            cls.manifest_path,
            cls.fixture_dir,
            cls.manifest_path,
        )
        cls.chunks_by_document = {
            document.document_id: chunk_document(document)
            for document in cls.manifest.documents
        }
        cls.all_chunks = tuple(
            chunk
            for chunks in cls.chunks_by_document.values()
            for chunk in chunks
        )

    def setUp(self):
        self.temporary_directory = tempfile.TemporaryDirectory()
        self.database_path = Path(self.temporary_directory.name) / "rag.sqlite3"
        self.index = SQLiteIndex(self.database_path)

    def tearDown(self):
        self.temporary_directory.cleanup()

    @staticmethod
    def embedding_result(chunks):
        return EmbeddingResult(
            embeddings=tuple(
                EmbeddedChunk(
                    chunk=chunk,
                    vector=tuple([0.125 + index / 10000] * EMBEDDING_DIMENSIONS),
                    embedding_model=BGE_M3_MODEL,
                    embedding_model_digest=MODEL_DIGEST,
                )
                for index, chunk in enumerate(chunks)
            ),
            model_name=BGE_M3_MODEL,
            model_digest=MODEL_DIGEST,
            elapsed_seconds=0.25,
        )

    def test_creates_database_and_persists_all_approved_documents(self):
        result = self.index.index_embeddings(
            self.manifest,
            self.embedding_result(self.all_chunks),
        )

        self.assertTrue(self.database_path.is_file())
        self.assertEqual(
            (result.documents, result.chunks, result.vectors),
            (3, 20, 20),
        )
        self.assertEqual(
            (result.inserted_documents, result.inserted_chunks),
            (3, 20),
        )

    def test_reads_back_vector_and_complete_source_metadata(self):
        chunk = self.all_chunks[0]
        self.index.index_embeddings(
            self.manifest,
            self.embedding_result([chunk]),
        )

        stored = self.index.get_chunk(chunk.chunk_id)

        self.assertIsNotNone(stored)
        self.assertEqual(stored.chunk_id, chunk.chunk_id)
        self.assertEqual(stored.document_id, chunk.document_id)
        self.assertEqual(stored.version, chunk.version)
        self.assertEqual(stored.scope, chunk.scope)
        self.assertEqual(stored.file_name, chunk.file_name)
        self.assertEqual(stored.source_sha256, chunk.source_sha256)
        self.assertEqual(stored.text, chunk.text)
        self.assertEqual(stored.page, chunk.page)
        self.assertEqual(stored.section, chunk.section)
        self.assertEqual(stored.source_start, chunk.source_start)
        self.assertEqual(stored.source_end, chunk.source_end)
        self.assertEqual(stored.embedding_model, BGE_M3_MODEL)
        self.assertEqual(stored.embedding_model_digest, MODEL_DIGEST)
        self.assertEqual(stored.embedding_dimensions, EMBEDDING_DIMENSIONS)
        self.assertEqual(len(stored.vector), EMBEDDING_DIMENSIONS)
        self.assertEqual(stored.vector[0], 0.125)
        self.assertEqual(stored.to_internal_metadata()["scope"], "development_test")

    def test_reopening_database_preserves_chunk_and_vector(self):
        chunk = self.all_chunks[0]
        vector = self.embedding_result([chunk]).embeddings[0].vector
        self.index.index_embeddings(
            self.manifest,
            self.embedding_result([chunk]),
        )

        reopened = SQLiteIndex(self.database_path)
        stored = reopened.get_chunk(chunk.chunk_id)

        self.assertEqual(stored.vector, vector)
        self.assertEqual(reopened.get_counts().chunks, 1)

    def test_reindexing_identical_input_is_idempotent(self):
        embedding_result = self.embedding_result(self.all_chunks)
        first = self.index.index_embeddings(self.manifest, embedding_result)
        second = self.index.index_embeddings(self.manifest, embedding_result)

        self.assertEqual(
            (second.documents, second.chunks, second.vectors),
            (first.documents, first.chunks, first.vectors),
        )
        self.assertEqual(
            (second.inserted_documents, second.inserted_chunks),
            (0, 0),
        )

    def test_rejects_invalid_scope_version_and_source_hash_before_writing(self):
        valid_chunk = self.all_chunks[0]
        invalid_chunks = (
            replace(valid_chunk, scope="production"),
            replace(valid_chunk, version="99"),
            replace(valid_chunk, source_sha256="0" * 64),
        )
        for invalid_chunk in invalid_chunks:
            with self.subTest(
                scope=invalid_chunk.scope,
                version=invalid_chunk.version,
            ):
                with self.assertRaises(IndexValidationError):
                    self.index.index_embeddings(
                        self.manifest,
                        self.embedding_result([invalid_chunk]),
                    )
                self.assertEqual(self.index.get_counts().chunks, 0)

    def test_invalid_vector_dimension_is_rejected_before_writing(self):
        chunk = self.all_chunks[0]
        invalid_embedding = replace(
            self.embedding_result([chunk]).embeddings[0],
            vector=(0.1, 0.2),
        )
        result = replace(
            self.embedding_result([chunk]),
            embeddings=(invalid_embedding,),
        )

        with self.assertRaises(IndexValidationError):
            self.index.index_embeddings(self.manifest, result)
        self.assertEqual(self.index.get_counts().chunks, 0)

    def test_transaction_rolls_back_document_insert_when_chunk_insert_fails(self):
        with closing(sqlite3.connect(self.database_path)) as connection:
            with connection:
                connection.execute(
                    """
                    CREATE TRIGGER reject_chunk_insert
                    BEFORE INSERT ON chunks
                    BEGIN
                        SELECT RAISE(ABORT, 'forced test failure');
                    END
                    """
                )

        with self.assertRaises(sqlite3.IntegrityError):
            self.index.index_embeddings(
                self.manifest,
                self.embedding_result([self.all_chunks[0]]),
            )

        counts = self.index.get_counts()
        self.assertEqual((counts.documents, counts.chunks, counts.vectors), (0, 0, 0))

    def test_filtering_indexes_exist_for_document_version_and_scope(self):
        with closing(sqlite3.connect(self.database_path)) as connection:
            indexes = {
                row[1]
                for row in connection.execute("PRAGMA index_list(chunks)")
            }

        self.assertIn("idx_chunks_scope_version", indexes)


if __name__ == "__main__":
    unittest.main(verbosity=2)
