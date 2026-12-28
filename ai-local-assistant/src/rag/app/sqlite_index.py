import hashlib
import json
import math
import sqlite3
from contextlib import contextmanager
from dataclasses import dataclass
from pathlib import Path

from app.chunker import DocumentChunk, chunk_document
from app.embedder import (
    BGE_M3_MODEL,
    EMBEDDING_DIMENSIONS,
    EmbeddedChunk,
    EmbeddingResult,
)
from app.source_manifest import DEVELOPMENT_SCOPE, SourceManifest


class IndexValidationError(ValueError):
    """Raised when source or embedding metadata is not valid for indexing."""


class IndexIntegrityError(RuntimeError):
    """Raised when an existing database record conflicts with the new input."""


@dataclass(frozen=True)
class IndexSummary:
    documents: int
    chunks: int
    vectors: int
    inserted_documents: int
    inserted_chunks: int


@dataclass(frozen=True)
class IndexedChunk:
    chunk_id: str
    document_id: str
    version: str
    scope: str
    file_name: str
    source_sha256: str
    text: str
    page: int | None
    section: str | None
    source_start: int
    source_end: int
    embedding_model: str
    embedding_model_digest: str | None
    embedding_dimensions: int
    vector: tuple[float, ...]

    def to_internal_metadata(self) -> dict:
        metadata = {
            "chunk_id": self.chunk_id,
            "document_id": self.document_id,
            "version": self.version,
            "scope": self.scope,
            "file_name": self.file_name,
            "source_sha256": self.source_sha256,
            "source_start": self.source_start,
            "source_end": self.source_end,
            "embedding_model": self.embedding_model,
            "embedding_model_digest": self.embedding_model_digest,
            "embedding_dimensions": self.embedding_dimensions,
        }
        if self.page is not None:
            metadata["page"] = self.page
        else:
            metadata["section"] = self.section
        return metadata


class SQLiteIndex:
    def __init__(self, database_path: str | Path):
        self.database_path = Path(database_path)
        if self.database_path.exists() and self.database_path.is_dir():
            raise ValueError("Database path must be a file path.")
        self.database_path.parent.mkdir(parents=True, exist_ok=True)
        self._initialize()

    @contextmanager
    def _connection(self):
        connection = sqlite3.connect(self.database_path, timeout=10.0)
        connection.row_factory = sqlite3.Row
        connection.execute("PRAGMA foreign_keys = ON")
        try:
            yield connection
        finally:
            connection.close()

    def _initialize(self) -> None:
        with self._connection() as connection:
            with connection:
                connection.executescript(
                    """
                    CREATE TABLE IF NOT EXISTS documents (
                        document_id TEXT NOT NULL,
                        version TEXT NOT NULL,
                        scope TEXT NOT NULL
                            CHECK (scope = 'development_test'),
                        file_name TEXT NOT NULL,
                        source_sha256 TEXT NOT NULL
                            CHECK (length(source_sha256) = 64),
                        PRIMARY KEY (document_id, version),
                        UNIQUE (
                            document_id,
                            version,
                            scope,
                            file_name,
                            source_sha256
                        )
                    );

                    CREATE TABLE IF NOT EXISTS chunks (
                        chunk_id TEXT PRIMARY KEY,
                        document_id TEXT NOT NULL,
                        version TEXT NOT NULL,
                        scope TEXT NOT NULL
                            CHECK (scope = 'development_test'),
                        file_name TEXT NOT NULL,
                        source_sha256 TEXT NOT NULL,
                        chunk_text TEXT NOT NULL
                            CHECK (length(trim(chunk_text)) > 0),
                        page INTEGER,
                        section TEXT,
                        source_start INTEGER NOT NULL
                            CHECK (source_start >= 0),
                        source_end INTEGER NOT NULL
                            CHECK (source_end > source_start),
                        embedding_model TEXT NOT NULL,
                        embedding_model_digest TEXT,
                        embedding_dimensions INTEGER NOT NULL
                            CHECK (embedding_dimensions = 1024),
                        vector_json TEXT NOT NULL,
                        CHECK (
                            (page IS NOT NULL AND page >= 1 AND section IS NULL)
                            OR
                            (
                                page IS NULL
                                AND section IS NOT NULL
                                AND length(trim(section)) > 0
                            )
                        ),
                        FOREIGN KEY (
                            document_id,
                            version,
                            scope,
                            file_name,
                            source_sha256
                        ) REFERENCES documents (
                            document_id,
                            version,
                            scope,
                            file_name,
                            source_sha256
                        )
                    );

                    CREATE INDEX IF NOT EXISTS idx_documents_scope_version
                        ON documents (document_id, version, scope);
                    CREATE INDEX IF NOT EXISTS idx_chunks_scope_version
                        ON chunks (document_id, version, scope);
                    """
                )

    @staticmethod
    def _validate_source_manifest(source_manifest: SourceManifest) -> dict:
        if not isinstance(source_manifest, SourceManifest):
            raise TypeError("source_manifest must be a verified SourceManifest.")

        documents = {}
        expected_chunks = {}
        for document in source_manifest.documents:
            if document.scope != DEVELOPMENT_SCOPE:
                raise IndexValidationError(
                    f"Only {DEVELOPMENT_SCOPE!r} sources can be indexed."
                )
            if not all(
                isinstance(value, str) and value.strip()
                for value in (
                    document.document_id,
                    document.version,
                    document.file_name,
                )
            ):
                raise IndexValidationError("Source metadata is incomplete.")
            if (
                not isinstance(document.sha256, str)
                or len(document.sha256) != 64
                or any(char not in "0123456789abcdef" for char in document.sha256)
            ):
                raise IndexValidationError("Source SHA-256 is invalid.")

            key = (document.document_id, document.version)
            if key in documents:
                raise IndexValidationError(
                    f"Duplicate source document/version: {key[0]}@{key[1]}."
                )
            if not document.file_path.is_file():
                raise FileNotFoundError(
                    f"Indexed source file is missing: {document.file_path}"
                )
            actual_sha256 = hashlib.sha256(
                document.file_path.read_bytes()
            ).hexdigest()
            if actual_sha256 != document.sha256:
                raise IndexValidationError(
                    f"Source SHA-256 changed for {document.file_name}."
                )

            documents[key] = document
            expected_chunks[key] = {
                chunk.chunk_id: chunk for chunk in chunk_document(document)
            }
        return {"documents": documents, "chunks": expected_chunks}

    @staticmethod
    def _validate_vector(vector: tuple[float, ...], chunk_id: str) -> None:
        if not isinstance(vector, (list, tuple)) or len(vector) != EMBEDDING_DIMENSIONS:
            raise IndexValidationError(
                f"Chunk {chunk_id} must have {EMBEDDING_DIMENSIONS} vector values."
            )
        if any(
            isinstance(value, bool) or not isinstance(value, (int, float))
            for value in vector
        ):
            raise IndexValidationError(
                f"Chunk {chunk_id} vector contains a non-numeric value."
            )
        try:
            values = tuple(float(value) for value in vector)
        except OverflowError as error:
            raise IndexValidationError(
                f"Chunk {chunk_id} vector contains a non-finite value."
            ) from error
        if not all(math.isfinite(value) for value in values):
            raise IndexValidationError(
                f"Chunk {chunk_id} vector contains a non-finite value."
            )
        if not any(value != 0.0 for value in values):
            raise IndexValidationError(f"Chunk {chunk_id} vector is all zeros.")

    @classmethod
    def _prepare_records(
        cls,
        source_manifest: SourceManifest,
        embedding_result: EmbeddingResult,
    ) -> tuple[list[dict], list[dict]]:
        validated_sources = cls._validate_source_manifest(source_manifest)
        if not isinstance(embedding_result, EmbeddingResult):
            raise TypeError("embedding_result must be an EmbeddingResult.")
        if embedding_result.model_name != BGE_M3_MODEL:
            raise IndexValidationError(
                f"Only {BGE_M3_MODEL!r} embeddings can be indexed."
            )

        documents_by_key = validated_sources["documents"]
        expected_chunks = validated_sources["chunks"]
        documents = {}
        chunks = []
        seen_chunk_ids = set()

        for item in embedding_result.embeddings:
            if not isinstance(item, EmbeddedChunk):
                raise IndexValidationError("Embedding result contains an invalid item.")
            chunk = item.chunk
            if not isinstance(chunk, DocumentChunk):
                raise IndexValidationError("Embedding item has no valid source chunk.")

            key = (chunk.document_id, chunk.version)
            document = documents_by_key.get(key)
            if document is None:
                raise IndexValidationError(
                    f"Chunk source is not in the approved manifest: "
                    f"{chunk.document_id}@{chunk.version}."
                )
            if chunk != expected_chunks[key].get(chunk.chunk_id):
                raise IndexValidationError(
                    f"Chunk {chunk.chunk_id} does not match the verified source."
                )
            if (
                item.embedding_model != embedding_result.model_name
                or item.embedding_model_digest != embedding_result.model_digest
            ):
                raise IndexValidationError(
                    f"Embedding model metadata differs for chunk {chunk.chunk_id}."
                )
            if chunk.chunk_id in seen_chunk_ids:
                raise IndexValidationError(f"Duplicate chunk_id: {chunk.chunk_id}.")
            seen_chunk_ids.add(chunk.chunk_id)
            cls._validate_vector(item.vector, chunk.chunk_id)

            documents[key] = {
                "document_id": document.document_id,
                "version": document.version,
                "scope": document.scope,
                "file_name": document.file_name,
                "source_sha256": document.sha256,
            }
            chunks.append(
                {
                    "chunk_id": chunk.chunk_id,
                    "document_id": chunk.document_id,
                    "version": chunk.version,
                    "scope": chunk.scope,
                    "file_name": chunk.file_name,
                    "source_sha256": chunk.source_sha256,
                    "chunk_text": chunk.text,
                    "page": chunk.page,
                    "section": chunk.section,
                    "source_start": chunk.source_start,
                    "source_end": chunk.source_end,
                    "embedding_model": item.embedding_model,
                    "embedding_model_digest": item.embedding_model_digest,
                    "embedding_dimensions": len(item.vector),
                    "vector_json": json.dumps(
                        [float(value) for value in item.vector],
                        allow_nan=False,
                        separators=(",", ":"),
                    ),
                }
            )
        return list(documents.values()), chunks

    @staticmethod
    def _insert_document(connection: sqlite3.Connection, record: dict) -> int:
        existing = connection.execute(
            """
            SELECT document_id, version, scope, file_name, source_sha256
            FROM documents
            WHERE document_id = ? AND version = ?
            """,
            (record["document_id"], record["version"]),
        ).fetchone()
        if existing is None:
            connection.execute(
                """
                INSERT INTO documents (
                    document_id, version, scope, file_name, source_sha256
                ) VALUES (?, ?, ?, ?, ?)
                """,
                tuple(record.values()),
            )
            return 1
        if tuple(existing) != tuple(record.values()):
            raise IndexIntegrityError(
                f"Existing metadata conflicts for "
                f"{record['document_id']}@{record['version']}."
            )
        return 0

    @staticmethod
    def _insert_chunk(connection: sqlite3.Connection, record: dict) -> int:
        columns = tuple(record)
        values = tuple(record.values())
        existing = connection.execute(
            f"SELECT {', '.join(columns)} FROM chunks WHERE chunk_id = ?",
            (record["chunk_id"],),
        ).fetchone()
        if existing is None:
            connection.execute(
                f"INSERT INTO chunks ({', '.join(columns)}) "
                f"VALUES ({', '.join('?' for _ in columns)})",
                values,
            )
            return 1
        if tuple(existing) != values:
            raise IndexIntegrityError(
                f"Existing content conflicts for chunk {record['chunk_id']}."
            )
        return 0

    def index_embeddings(
        self,
        source_manifest: SourceManifest,
        embedding_result: EmbeddingResult,
    ) -> IndexSummary:
        documents, chunks = self._prepare_records(
            source_manifest,
            embedding_result,
        )
        inserted_documents = 0
        inserted_chunks = 0

        with self._connection() as connection:
            with connection:
                connection.execute("BEGIN IMMEDIATE")
                for document in documents:
                    inserted_documents += self._insert_document(
                        connection,
                        document,
                    )
                for chunk in chunks:
                    inserted_chunks += self._insert_chunk(connection, chunk)
                counts = connection.execute(
                    """
                    SELECT
                        (SELECT COUNT(*) FROM documents) AS documents,
                        (SELECT COUNT(*) FROM chunks) AS chunks,
                        (SELECT COUNT(vector_json) FROM chunks) AS vectors
                    """
                ).fetchone()

        return IndexSummary(
            documents=counts["documents"],
            chunks=counts["chunks"],
            vectors=counts["vectors"],
            inserted_documents=inserted_documents,
            inserted_chunks=inserted_chunks,
        )

    def get_counts(self) -> IndexSummary:
        with self._connection() as connection:
            counts = connection.execute(
                """
                SELECT
                    (SELECT COUNT(*) FROM documents) AS documents,
                    (SELECT COUNT(*) FROM chunks) AS chunks,
                    (SELECT COUNT(vector_json) FROM chunks) AS vectors
                """
            ).fetchone()
        return IndexSummary(
            documents=counts["documents"],
            chunks=counts["chunks"],
            vectors=counts["vectors"],
            inserted_documents=0,
            inserted_chunks=0,
        )

    def get_chunk(self, chunk_id: str) -> IndexedChunk | None:
        with self._connection() as connection:
            row = connection.execute(
                "SELECT * FROM chunks WHERE chunk_id = ?",
                (chunk_id,),
            ).fetchone()
        if row is None:
            return None

        try:
            vector = tuple(json.loads(row["vector_json"]))
        except (json.JSONDecodeError, TypeError) as error:
            raise IndexIntegrityError(
                f"Stored vector JSON is invalid for chunk {chunk_id}."
            ) from error
        self._validate_vector(vector, chunk_id)
        if len(vector) != row["embedding_dimensions"]:
            raise IndexIntegrityError(
                f"Stored vector dimension metadata is invalid for chunk {chunk_id}."
            )

        return IndexedChunk(
            chunk_id=row["chunk_id"],
            document_id=row["document_id"],
            version=row["version"],
            scope=row["scope"],
            file_name=row["file_name"],
            source_sha256=row["source_sha256"],
            text=row["chunk_text"],
            page=row["page"],
            section=row["section"],
            source_start=row["source_start"],
            source_end=row["source_end"],
            embedding_model=row["embedding_model"],
            embedding_model_digest=row["embedding_model_digest"],
            embedding_dimensions=row["embedding_dimensions"],
            vector=vector,
        )
