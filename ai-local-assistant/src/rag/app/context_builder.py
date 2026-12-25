import math
from dataclasses import dataclass

from app.retrieval import RetrievalResult
from app.sqlite_index import IndexedChunk
from app.source_manifest import DEVELOPMENT_SCOPE


MAX_CONTEXTS = 4
MAX_CONTEXT_TEXT_LENGTH = 6000


class ContextValidationError(ValueError):
    """Raised when a retrieved chunk cannot be exposed as valid context."""


@dataclass(frozen=True)
class RetrievalContext:
    contexts: tuple[dict[str, str | int], ...]
    sources: tuple[dict[str, str | int], ...]


def _validate_chunk(chunk: IndexedChunk, score: float) -> None:
    if not isinstance(chunk, IndexedChunk):
        raise ContextValidationError("Retrieved item must contain an IndexedChunk.")
    if type(score) not in (int, float) or not math.isfinite(score):
        raise ContextValidationError("Retrieved item has an invalid similarity score.")
    if not -1.0 <= score <= 1.0:
        raise ContextValidationError("Retrieved item has an out-of-range similarity score.")
    for field_name, value in (
        ("chunk_id", chunk.chunk_id),
        ("document_id", chunk.document_id),
        ("version", chunk.version),
    ):
        if type(value) is not str or not value or value != value.strip():
            raise ContextValidationError(
                f"Retrieved chunk has an invalid {field_name}."
            )
    if chunk.scope != DEVELOPMENT_SCOPE:
        raise ContextValidationError("Retrieved chunk is outside development scope.")
    if type(chunk.text) is not str or not chunk.text.strip():
        raise ContextValidationError("Retrieved chunk has no source text.")
    if len(chunk.text) > MAX_CONTEXT_TEXT_LENGTH:
        raise ContextValidationError("Retrieved chunk exceeds the context text limit.")
    if (chunk.page is None) == (chunk.section is None):
        raise ContextValidationError("Retrieved chunk must have exactly one locator.")
    if chunk.page is not None and (
        type(chunk.page) is not int or chunk.page < 1
    ):
        raise ContextValidationError("Retrieved chunk has an invalid page locator.")
    if chunk.section is not None and (
        type(chunk.section) is not str or not chunk.section.strip()
    ):
        raise ContextValidationError("Retrieved chunk has an invalid section locator.")


def build_retrieval_context(result: RetrievalResult) -> RetrievalContext:
    """Serialize ranked development chunks to the approved context and source shapes."""
    if not isinstance(result, RetrievalResult):
        raise TypeError("result must be a RetrievalResult.")

    contexts = []
    sources = []
    for ranked in result.ranked_chunks[:MAX_CONTEXTS]:
        if not hasattr(ranked, "chunk") or not hasattr(ranked, "score"):
            raise ContextValidationError("Retrieval result contains an invalid ranked item.")
        chunk = ranked.chunk
        _validate_chunk(chunk, ranked.score)

        context = {"id": chunk.chunk_id, "text": chunk.text}
        source = {
            "document_id": chunk.document_id,
            "version": chunk.version,
        }
        if chunk.page is not None:
            context["page"] = chunk.page
            source["page"] = chunk.page
        else:
            context["section"] = chunk.section
            source["section"] = chunk.section
        contexts.append(context)
        sources.append(source)

    return RetrievalContext(
        contexts=tuple(contexts),
        sources=tuple(sources),
    )
