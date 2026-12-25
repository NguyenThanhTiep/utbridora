import math
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Sequence

from app.embedder import (
    BGE_M3_MODEL,
    EMBEDDING_DIMENSIONS,
    OllamaEmbedder,
    QueryEmbedding,
    cosine_similarity,
    _is_valid_sha256_digest,
)
from app.permission_filter import PermissionAwareCandidateReader
from app.sqlite_index import IndexedChunk
from app.source_manifest import DEVELOPMENT_SCOPE


DEFAULT_TOP_K = 3


class RetrievalError(RuntimeError):
    """Raised when retrieval cannot safely rank valid candidates."""


@dataclass(frozen=True)
class RankedChunk:
    chunk: IndexedChunk
    score: float

    @property
    def chunk_id(self) -> str:
        return self.chunk.chunk_id


@dataclass(frozen=True)
class RetrievalResult:
    ranked_chunks: tuple[RankedChunk, ...]
    query_embedding: QueryEmbedding | None
    candidate_count: int
    elapsed_seconds: float


class PermissionAwareRetriever:
    def __init__(
        self,
        database_path: str | Path,
        embedder: OllamaEmbedder | None = None,
    ):
        self.database_path = Path(database_path)
        self.reader = PermissionAwareCandidateReader(self.database_path)
        self.embedder = embedder if embedder is not None else OllamaEmbedder()

    def retrieve(
        self,
        query: str,
        granted_document_versions: Sequence[tuple[str, str]] | None,
        top_k: int = DEFAULT_TOP_K,
        min_score: float | None = None,
    ) -> RetrievalResult:
        started = time.perf_counter()
        if type(top_k) is not int or top_k <= 0:
            raise ValueError("top_k must be a positive integer.")
        if min_score is not None:
            if (
                isinstance(min_score, bool)
                or not isinstance(min_score, (int, float))
                or min_score < -1
                or min_score > 1
                or not math.isfinite(min_score)
            ):
                raise ValueError(
                    "min_score must be a finite number between -1 and 1, "
                    "inclusive, or None."
                )

        candidates = self.reader.read_candidates(granted_document_versions)
        if not candidates:
            return RetrievalResult(
                ranked_chunks=(),
                query_embedding=None,
                candidate_count=0,
                elapsed_seconds=time.perf_counter() - started,
            )

        candidate_digests = set()
        for candidate in candidates:
            if candidate.scope != DEVELOPMENT_SCOPE:
                raise RetrievalError(
                    f"Candidate {candidate.chunk_id} has an invalid scope."
                )
            if candidate.embedding_model != BGE_M3_MODEL:
                raise RetrievalError(
                    f"Candidate {candidate.chunk_id} uses an incompatible model."
                )
            if candidate.embedding_dimensions != EMBEDDING_DIMENSIONS:
                raise RetrievalError(
                    f"Candidate {candidate.chunk_id} has incompatible dimensions."
                )
            candidate_digest = candidate.embedding_model_digest
            if (
                not isinstance(candidate_digest, str)
                or not _is_valid_sha256_digest(candidate_digest)
            ):
                raise RetrievalError(
                    f"Candidate {candidate.chunk_id} has an invalid model digest."
                )
            candidate_digests.add(candidate_digest.lower())
            if (
                not isinstance(candidate.vector, (list, tuple))
                or len(candidate.vector) != EMBEDDING_DIMENSIONS
            ):
                raise RetrievalError(
                    f"Candidate {candidate.chunk_id} has an invalid vector."
                )
            if any(
                isinstance(value, bool)
                or not isinstance(value, (int, float))
                or not math.isfinite(value)
                for value in candidate.vector
            ):
                raise RetrievalError(
                    f"Candidate {candidate.chunk_id} has an invalid vector value."
                )
            if not any(value != 0.0 for value in candidate.vector):
                raise RetrievalError(
                    f"Candidate {candidate.chunk_id} has an all-zero vector."
                )

        if len(candidate_digests) != 1:
            raise RetrievalError(
                "Authorized index candidates have inconsistent model digests."
            )

        query_embedding = self.embedder.embed_query(query)
        if not isinstance(query_embedding, QueryEmbedding):
            raise RetrievalError("Query embedder returned an invalid result.")
        if query_embedding.model_name != BGE_M3_MODEL:
            raise RetrievalError(
                f"Query embedding model must be {BGE_M3_MODEL!r}."
            )
        query_digest = query_embedding.model_digest
        if (
            not isinstance(query_digest, str)
            or not _is_valid_sha256_digest(query_digest)
        ):
            raise RetrievalError("Query embedding has an invalid model digest.")
        if query_digest.lower() != next(iter(candidate_digests)):
            raise RetrievalError(
                "Query embedding and authorized index use incompatible model digests."
            )
        if (
            not isinstance(query_embedding.vector, (list, tuple))
            or len(query_embedding.vector) != EMBEDDING_DIMENSIONS
            or any(
                isinstance(value, bool)
                or not isinstance(value, (int, float))
                or not math.isfinite(value)
                for value in query_embedding.vector
            )
            or not any(value != 0.0 for value in query_embedding.vector)
        ):
            raise RetrievalError("Query embedding has an invalid vector.")

        ranked = []
        for candidate in candidates:
            try:
                score = cosine_similarity(
                    query_embedding.vector,
                    candidate.vector,
                )
            except ValueError as error:
                raise RetrievalError(
                    f"Candidate {candidate.chunk_id} cannot be ranked."
                ) from error
            if min_score is None or score >= min_score:
                ranked.append(RankedChunk(chunk=candidate, score=score))

        ranked.sort(key=lambda item: item.score, reverse=True)
        selected = tuple(ranked[:top_k])
        return RetrievalResult(
            ranked_chunks=selected,
            query_embedding=query_embedding,
            candidate_count=len(candidates),
            elapsed_seconds=time.perf_counter() - started,
        )
