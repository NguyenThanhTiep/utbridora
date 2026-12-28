import hashlib
import json
from dataclasses import dataclass

from app.source_manifest import SourceDocument


DEFAULT_CHUNK_SIZE = 240
DEFAULT_OVERLAP = 40


class ChunkingError(ValueError):
    """Raised when source structure cannot be chunked within the configured limits."""


@dataclass(frozen=True)
class DocumentChunk:
    chunk_id: str
    document_id: str
    version: str
    scope: str
    source_sha256: str
    file_name: str
    text: str
    source_start: int
    source_end: int
    page: int | None = None
    section: str | None = None

    def __post_init__(self):
        if (self.page is None) == (self.section is None):
            raise ValueError("A chunk must have exactly one source locator.")
        if not self.text.strip():
            raise ValueError("A chunk must contain non-empty text.")

    def to_api_context(self) -> dict:
        context = {"id": self.chunk_id, "text": self.text}
        if self.page is not None:
            context["page"] = self.page
        else:
            context["section"] = self.section
        return context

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
        }
        if self.page is not None:
            metadata["page"] = self.page
        else:
            metadata["section"] = self.section
        return metadata


def _validate_config(chunk_size: int, overlap: int) -> None:
    if type(chunk_size) is not int or type(overlap) is not int:
        raise TypeError("Chunk size and overlap must be integers.")
    if chunk_size <= 0:
        raise ValueError("Chunk size must be greater than zero.")
    if overlap < 0 or overlap >= chunk_size:
        raise ValueError("Overlap must be non-negative and smaller than chunk size.")


def _split_spans(text: str, chunk_size: int, overlap: int) -> list[tuple[int, int]]:
    spans = []
    start = 0

    while start < len(text):
        end = min(start + chunk_size, len(text))
        if end < len(text):
            minimum_end = start + max(chunk_size // 2, overlap + 1)
            candidates = [
                text.rfind(separator, minimum_end, end)
                for separator in ("\n", ".", "!", "?", ";", ":", " ")
            ]
            boundary = max(candidates)
            if boundary >= minimum_end:
                end = boundary + 1

        if text[start:end].strip():
            spans.append((start, end))
        if end == len(text):
            break
        next_start = end - overlap
        if next_start <= start:
            raise ChunkingError("Chunking did not advance through the source text.")
        start = next_start

    return spans


def _chunk_id(
    document: SourceDocument,
    text: str,
    page: int | None,
    section: str | None,
    source_start: int,
    source_end: int,
) -> str:
    identity = json.dumps(
        [
            document.document_id,
            document.version,
            document.sha256,
            page,
            section,
            source_start,
            source_end,
            text,
        ],
        ensure_ascii=False,
        separators=(",", ":"),
    ).encode("utf-8")
    return "chunk-" + hashlib.sha256(identity).hexdigest()[:24]


def _make_chunk(
    document: SourceDocument,
    text: str,
    source_start: int,
    source_end: int,
    page: int | None = None,
    section: str | None = None,
) -> DocumentChunk:
    return DocumentChunk(
        chunk_id=_chunk_id(
            document,
            text,
            page,
            section,
            source_start,
            source_end,
        ),
        document_id=document.document_id,
        version=document.version,
        scope=document.scope,
        source_sha256=document.sha256,
        file_name=document.file_name,
        text=text,
        source_start=source_start,
        source_end=source_end,
        page=page,
        section=section,
    )


def _chunk_text_segment(
    document: SourceDocument,
    text: str,
    chunk_size: int,
    overlap: int,
    *,
    page: int | None = None,
    section: str,
) -> list[DocumentChunk]:
    chunks = []
    for start, end in _split_spans(text, chunk_size, overlap):
        source_section = section
        if end - start < len(text):
            source_section = f"{section} / chars {start + 1}-{end}"
        chunks.append(
            _make_chunk(
                document,
                text[start:end],
                start,
                end,
                page=page,
                section=None if page is not None else source_section,
            )
        )
    return chunks


def _table_row_ranges(body_rows: list[str]) -> list[tuple[int, int]]:
    ranges = []
    offset = 0
    for row in body_rows:
        end = offset + len(row)
        ranges.append((offset, end))
        offset = end + 1
    return ranges


def _chunk_table(
    document: SourceDocument,
    block: dict,
    chunk_size: int,
    overlap: int,
) -> list[DocumentChunk]:
    rows = block["rows"]
    if not rows or not any(cell.strip() for row in rows for cell in row):
        return []

    row_texts = [" | ".join(row) for row in rows]
    header = row_texts[0]
    body_rows = row_texts[1:]
    prefix = f"{header}\n" if header.strip() else ""

    if not body_rows:
        return _chunk_text_segment(
            document,
            header,
            chunk_size,
            overlap,
            section=f"block {block['block_number']} / table "
            f"{block['table_number']} / row 1",
        )

    body = "\n".join(body_rows)
    if not body.strip():
        return _chunk_text_segment(
            document,
            header,
            chunk_size,
            overlap,
            section=f"block {block['block_number']} / table "
            f"{block['table_number']} / row 1",
        )

    capacity = chunk_size - len(prefix)
    if capacity <= 0:
        raise ChunkingError(
            f"Table header in block {block['block_number']} exceeds chunk size."
        )
    if len(body) > capacity and capacity <= overlap:
        raise ChunkingError(
            f"Table header in block {block['block_number']} leaves no room "
            "for the configured overlap."
        )

    chunks = []
    row_ranges = _table_row_ranges(body_rows)
    for start, end in _split_spans(body, capacity, overlap):
        text = prefix + body[start:end]
        touched_rows = [
            index + 2
            for index, (row_start, row_end) in enumerate(row_ranges)
            if row_start < end and row_end > start
        ]
        if not touched_rows:
            continue
        section = (
            f"block {block['block_number']} / table {block['table_number']} / "
            f"rows 1-{max(touched_rows)}"
        )
        chunks.append(
            _make_chunk(
                document,
                text,
                start,
                end,
                section=section,
            )
        )
    return chunks


def _line_number_at(line_ranges: list[tuple[int, int]], offset: int) -> int:
    for line_number, (start, end) in enumerate(line_ranges, start=1):
        if start <= offset < end:
            return line_number
    return max(1, len(line_ranges))


def _chunk_txt(
    document: SourceDocument,
    chunk_size: int,
    overlap: int,
) -> list[DocumentChunk]:
    text = document.reader_result["text"]
    line_ranges = []
    offset = 0
    for line in text.splitlines(keepends=True):
        line_ranges.append((offset, offset + len(line)))
        offset += len(line)

    chunks = []
    for start, end in _split_spans(text, chunk_size, overlap):
        first_line = _line_number_at(line_ranges, start)
        last_line = _line_number_at(line_ranges, end - 1)
        section = (
            f"line {first_line}"
            if first_line == last_line
            else f"lines {first_line}-{last_line}"
        )
        chunks.append(
            _make_chunk(
                document,
                text[start:end],
                start,
                end,
                section=section,
            )
        )
    return chunks


def chunk_document(
    document: SourceDocument,
    chunk_size: int = DEFAULT_CHUNK_SIZE,
    overlap: int = DEFAULT_OVERLAP,
) -> list[DocumentChunk]:
    """Split one verified source document while retaining its source locators."""
    _validate_config(chunk_size, overlap)
    if not isinstance(document, SourceDocument):
        raise TypeError("document must be a verified SourceDocument.")

    result = document.reader_result
    chunks = []
    if document.file_format == "PDF":
        for page in result["pages"]:
            chunks.extend(
                _chunk_text_segment(
                    document,
                    page["text"],
                    chunk_size,
                    overlap,
                    page=page["page_number"],
                    section=f"page {page['page_number']}",
                )
            )
    elif document.file_format == "DOCX":
        for block in result["blocks"]:
            if block["type"] == "table":
                chunks.extend(_chunk_table(document, block, chunk_size, overlap))
            elif block["type"] == "paragraph":
                chunks.extend(
                    _chunk_text_segment(
                        document,
                        block["text"],
                        chunk_size,
                        overlap,
                        section=f"block {block['block_number']}",
                    )
                )
    elif document.file_format == "TXT":
        chunks.extend(_chunk_txt(document, chunk_size, overlap))
    else:
        raise ChunkingError(f"Unsupported source format: {document.file_format}.")

    return chunks
