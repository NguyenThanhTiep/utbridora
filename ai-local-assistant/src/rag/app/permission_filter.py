import json
import math
import sqlite3
from pathlib import Path
from typing import Sequence

from app.embedder import EMBEDDING_DIMENSIONS
from app.source_manifest import DEVELOPMENT_SCOPE
from app.sqlite_index import IndexedChunk, IndexIntegrityError


class PermissionValidationError(ValueError):
    """Raised when the current development permission list is invalid."""


def _validate_permissions(
    granted_document_versions: Sequence[tuple[str, str]] | None,
) -> tuple[tuple[str, str], ...]:
    if not isinstance(granted_document_versions, (list, tuple)):
        raise PermissionValidationError(
            "Current document/version permissions must be a list or tuple."
        )
    if not granted_document_versions:
        raise PermissionValidationError(
            "Current document/version permissions must not be empty."
        )

    validated = []
    seen = set()
    for pair in granted_document_versions:
        if not isinstance(pair, (list, tuple)) or len(pair) != 2:
            raise PermissionValidationError(
                "Each permission must be a document_id/version pair."
            )
        document_id, version = pair
        if any(
            type(value) is not str
            or not value
            or value != value.strip()
            for value in (document_id, version)
        ):
            raise PermissionValidationError(
                "Permission document_id and version must be non-empty strings."
            )
        key = (document_id, version)
        if key in seen:
            raise PermissionValidationError(
                "Duplicate document_id/version permissions are not allowed."
            )
        seen.add(key)
        validated.append(key)

    return tuple(validated)


def _decode_vector(row: sqlite3.Row) -> tuple[float, ...]:
    chunk_id = row["chunk_id"]
    try:
        decoded = json.loads(row["vector_json"])
    except (json.JSONDecodeError, TypeError) as error:
        raise IndexIntegrityError(
            f"Stored vector JSON is invalid for chunk {chunk_id}."
        ) from error

    dimensions = row["embedding_dimensions"]
    if (
        type(dimensions) is not int
        or dimensions != EMBEDDING_DIMENSIONS
        or not isinstance(decoded, list)
        or len(decoded) != dimensions
    ):
        raise IndexIntegrityError(
            f"Stored vector dimension metadata is invalid for chunk {chunk_id}."
        )
    if any(
        isinstance(value, bool) or not isinstance(value, (int, float))
        for value in decoded
    ):
        raise IndexIntegrityError(
            f"Stored vector contains a non-numeric value for chunk {chunk_id}."
        )

    try:
        vector = tuple(float(value) for value in decoded)
    except OverflowError as error:
        raise IndexIntegrityError(
            f"Stored vector contains a non-finite value for chunk {chunk_id}."
        ) from error
    if not all(math.isfinite(value) for value in vector):
        raise IndexIntegrityError(
            f"Stored vector contains a non-finite value for chunk {chunk_id}."
        )
    if not any(value != 0.0 for value in vector):
        raise IndexIntegrityError(
            f"Stored vector is all zeros for chunk {chunk_id}."
        )
    return vector


class PermissionAwareCandidateReader:
    """Read development candidates only for the current granted ID/version pairs."""

    def __init__(self, database_path: str | Path):
        self.database_path = Path(database_path)

    def read_candidates(
        self,
        granted_document_versions: Sequence[tuple[str, str]] | None,
    ) -> list[IndexedChunk]:
        permissions = _validate_permissions(granted_document_versions)
        values_clause = ", ".join("(?, ?)" for _ in permissions)
        query = f"""
            WITH allowed(document_id, version) AS (VALUES {values_clause})
            SELECT
                c.chunk_id,
                c.document_id,
                c.version,
                c.scope,
                c.file_name,
                c.source_sha256,
                c.chunk_text,
                c.page,
                c.section,
                c.source_start,
                c.source_end,
                c.embedding_model,
                c.embedding_model_digest,
                c.embedding_dimensions,
                c.vector_json
            FROM allowed AS a
            JOIN chunks AS c
                ON c.document_id = a.document_id
                AND c.version = a.version
            JOIN documents AS d
                ON d.document_id = c.document_id
                AND d.version = c.version
                AND d.scope = c.scope
                AND d.file_name = c.file_name
                AND d.source_sha256 = c.source_sha256
            WHERE c.scope = ? AND d.scope = ?
            ORDER BY c.document_id, c.version, c.source_start, c.chunk_id
        """
        parameters = tuple(
            value for pair in permissions for value in pair
        ) + (DEVELOPMENT_SCOPE, DEVELOPMENT_SCOPE)
        database_uri = self.database_path.resolve(strict=True).as_uri() + "?mode=ro"

        connection = sqlite3.connect(database_uri, uri=True)
        connection.row_factory = sqlite3.Row
        try:
            rows = connection.execute(query, parameters).fetchall()
        finally:
            connection.close()

        candidates = []
        for row in rows:
            page = row["page"]
            section = row["section"]
            if (page is None) == (section is None):
                raise IndexIntegrityError(
                    f"Stored source locator is invalid for chunk {row['chunk_id']}."
                )
            if page is not None and (
                not isinstance(page, int) or isinstance(page, bool) or page < 1
            ):
                raise IndexIntegrityError(
                    f"Stored page locator is invalid for chunk {row['chunk_id']}."
                )
            if section is not None and (
                not isinstance(section, str) or not section.strip()
            ):
                raise IndexIntegrityError(
                    f"Stored section locator is invalid for chunk {row['chunk_id']}."
                )
            candidates.append(
                IndexedChunk(
                    chunk_id=row["chunk_id"],
                    document_id=row["document_id"],
                    version=row["version"],
                    scope=row["scope"],
                    file_name=row["file_name"],
                    source_sha256=row["source_sha256"],
                    text=row["chunk_text"],
                    page=page,
                    section=section,
                    source_start=row["source_start"],
                    source_end=row["source_end"],
                    embedding_model=row["embedding_model"],
                    embedding_model_digest=row["embedding_model_digest"],
                    embedding_dimensions=row["embedding_dimensions"],
                    vector=_decode_vector(row),
                )
            )
        return candidates
