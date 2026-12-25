import hashlib
import json
import re
from dataclasses import dataclass
from pathlib import Path

from app.document_reader import read_document


MANIFEST_TYPE = "local_handoff_evidence"
DEVELOPMENT_SCOPE = "development_test"
FORMAT_BY_SUFFIX = {
    ".pdf": "PDF",
    ".docx": "DOCX",
    ".txt": "TXT",
}
REQUIRED_DOCUMENT_FIELDS = {
    "document_id",
    "version",
    "file_name",
    "format",
    "sha256",
    "scope",
    "owner",
    "approved_by",
    "training_allowed",
    "holdout_allowed",
}
SHA256_PATTERN = re.compile(r"^[0-9a-f]{64}$")


class ManifestValidationError(ValueError):
    """Raised when a development source manifest is invalid."""


class UnapprovedSourceError(ManifestValidationError):
    """Raised when a manifest entry or source lookup is not approved."""


@dataclass(frozen=True)
class SourceDocument:
    document_id: str
    version: str
    file_name: str
    file_format: str
    sha256: str
    scope: str
    file_path: Path
    reader_result: dict


@dataclass(frozen=True)
class SourceContext:
    document_id: str
    version: str
    scope: str
    file_name: str
    sha256: str
    text: str
    page: int | None = None
    section: str | None = None

    def __post_init__(self):
        if (self.page is None) == (self.section is None):
            raise ValueError("A source context must have exactly one locator.")
        if self.page is not None and (
            not isinstance(self.page, int)
            or isinstance(self.page, bool)
            or self.page < 1
        ):
            raise ValueError("A source context page must be a positive integer.")
        if self.section is not None and (
            not isinstance(self.section, str) or not self.section.strip()
        ):
            raise ValueError("A source context section must be non-empty.")

    @property
    def context_id(self) -> str:
        locator = f"page:{self.page}" if self.page is not None else self.section
        return f"{self.document_id}@{self.version}:{locator}"

    def to_api_context(self) -> dict:
        context = {"id": self.context_id, "text": self.text}
        if self.page is not None:
            context["page"] = self.page
        elif self.section is not None:
            context["section"] = self.section
        return context

    def to_api_source(self) -> dict:
        source = {
            "document_id": self.document_id,
            "version": self.version,
        }
        if self.page is not None:
            source["page"] = self.page
        elif self.section is not None:
            source["section"] = self.section
        return source

    def to_internal_metadata(self) -> dict:
        metadata = {
            "document_id": self.document_id,
            "version": self.version,
            "scope": self.scope,
            "file_name": self.file_name,
            "sha256": self.sha256,
        }
        if self.page is not None:
            metadata["page"] = self.page
        elif self.section is not None:
            metadata["section"] = self.section
        return metadata


@dataclass(frozen=True)
class SourceManifest:
    documents: tuple[SourceDocument, ...]

    def get_document(self, document_id: str, version: str) -> SourceDocument:
        for document in self.documents:
            if document.document_id == document_id and document.version == version:
                return document
        raise UnapprovedSourceError(
            f"Document/version is not in the approved manifest: "
            f"{document_id}@{version}"
        )

    def contexts_for(self, document_id: str, version: str) -> list[SourceContext]:
        document = self.get_document(document_id, version)
        result = document.reader_result
        contexts = []

        if document.file_format == "PDF":
            for page in result["pages"]:
                if page["has_text"]:
                    contexts.append(
                        SourceContext(
                            document_id=document.document_id,
                            version=document.version,
                            scope=document.scope,
                            file_name=document.file_name,
                            sha256=document.sha256,
                            text=page["text"],
                            page=page["page_number"],
                        )
                    )
        elif document.file_format == "DOCX":
            for block in result["blocks"]:
                if block["text"].strip():
                    section = f"block {block['block_number']}"
                    if block["type"] == "table":
                        section += f" / table {block['table_number']}"
                    contexts.append(
                        SourceContext(
                            document_id=document.document_id,
                            version=document.version,
                            scope=document.scope,
                            file_name=document.file_name,
                            sha256=document.sha256,
                            text=block["text"],
                            section=section,
                        )
                    )
        elif document.file_format == "TXT":
            for block in result["blocks"]:
                if block["text"].strip():
                    contexts.append(
                        SourceContext(
                            document_id=document.document_id,
                            version=document.version,
                            scope=document.scope,
                            file_name=document.file_name,
                            sha256=document.sha256,
                            text=block["text"],
                            section=f"line {block['line_number']}",
                        )
                    )

        return contexts


def _read_manifest_file(manifest_path: Path) -> dict:
    try:
        with manifest_path.open("r", encoding="utf-8") as source:
            manifest = json.load(source)
    except OSError as error:
        raise FileNotFoundError(
            f"Cannot read source manifest: {manifest_path}"
        ) from error
    except json.JSONDecodeError as error:
        raise ManifestValidationError(
            f"Invalid JSON in source manifest: {manifest_path}"
        ) from error

    if not isinstance(manifest, dict):
        raise ManifestValidationError("Manifest root must be a JSON object.")
    if manifest.get("manifest_type") != MANIFEST_TYPE:
        raise ManifestValidationError(
            f"manifest_type must be {MANIFEST_TYPE!r}."
        )
    if manifest.get("scope") != DEVELOPMENT_SCOPE:
        raise ManifestValidationError(
            f"Only {DEVELOPMENT_SCOPE!r} manifests are supported here."
        )
    if manifest.get("production_manifest") is not False:
        raise ManifestValidationError(
            "Development source manifests must set production_manifest to false."
        )

    documents = manifest.get("documents")
    if not isinstance(documents, list) or not documents:
        raise ManifestValidationError(
            "Manifest must contain a non-empty documents list."
        )
    return manifest


def _validate_document_metadata(entry: object, index: int) -> dict:
    if not isinstance(entry, dict):
        raise ManifestValidationError(
            f"documents[{index}] must be a JSON object."
        )
    missing = REQUIRED_DOCUMENT_FIELDS - entry.keys()
    if missing:
        raise ManifestValidationError(
            f"documents[{index}] is missing metadata: {', '.join(sorted(missing))}."
        )

    for field in ("document_id", "version", "file_name", "format", "scope", "owner", "approved_by"):
        if not isinstance(entry[field], str) or not entry[field].strip():
            raise ManifestValidationError(
                f"documents[{index}].{field} must be a non-empty string."
            )
    if entry["scope"] != DEVELOPMENT_SCOPE:
        raise ManifestValidationError(
            f"documents[{index}].scope must be {DEVELOPMENT_SCOPE!r}."
        )
    if entry["training_allowed"] is not False:
        raise ManifestValidationError(
            f"documents[{index}].training_allowed must be false."
        )
    if entry["holdout_allowed"] is not False:
        raise ManifestValidationError(
            f"documents[{index}].holdout_allowed must be false."
        )
    if not isinstance(entry["sha256"], str) or not SHA256_PATTERN.fullmatch(entry["sha256"]):
        raise ManifestValidationError(
            f"documents[{index}].sha256 must be a lowercase SHA-256 hex digest."
        )

    file_name = entry["file_name"]
    if "/" in file_name or "\\" in file_name or file_name in {".", ".."}:
        raise ManifestValidationError(
            f"documents[{index}].file_name must be a file name, not a path."
        )
    suffix = Path(file_name).suffix.lower()
    if FORMAT_BY_SUFFIX.get(suffix) != entry["format"]:
        raise ManifestValidationError(
            f"documents[{index}].format does not match its file extension."
        )
    return entry


def _approved_entries(manifest: dict) -> dict[tuple[str, str], dict]:
    approved = {}
    for index, raw_entry in enumerate(manifest["documents"]):
        entry = _validate_document_metadata(raw_entry, index)
        key = (entry["document_id"], entry["version"])
        if key in approved:
            raise ManifestValidationError(
                f"Duplicate approved document/version: {key[0]}@{key[1]}."
            )
        approved[key] = entry
    return approved


def load_source_manifest(
    manifest_path: str | Path,
    fixture_dir: str | Path,
    approved_manifest_path: str | Path,
) -> SourceManifest:
    """Load development metadata and verify each source against an approved manifest."""
    manifest_path = Path(manifest_path)
    fixture_dir = Path(fixture_dir)
    approved_manifest_path = Path(approved_manifest_path)

    if not fixture_dir.is_dir():
        raise FileNotFoundError(f"Fixture directory does not exist: {fixture_dir}")
    fixture_root = fixture_dir.resolve(strict=True)

    approved = _approved_entries(_read_manifest_file(approved_manifest_path))
    candidate = _read_manifest_file(manifest_path)
    documents = []
    seen = set()

    for index, raw_entry in enumerate(candidate["documents"]):
        entry = _validate_document_metadata(raw_entry, index)
        key = (entry["document_id"], entry["version"])
        if key in seen:
            raise ManifestValidationError(
                f"Duplicate document/version: {key[0]}@{key[1]}."
            )
        seen.add(key)

        approved_entry = approved.get(key)
        if approved_entry is None:
            raise UnapprovedSourceError(
                f"Document/version is not approved: {key[0]}@{key[1]}."
            )
        for field in ("file_name", "format", "scope"):
            if entry[field] != approved_entry[field]:
                raise UnapprovedSourceError(
                    f"documents[{index}].{field} differs from the approved entry."
                )

        source_path = fixture_dir / entry["file_name"]
        if not source_path.is_file():
            raise FileNotFoundError(
                f"Approved fixture is missing: {source_path}"
            )
        resolved_path = source_path.resolve(strict=True)
        if resolved_path.parent != fixture_root:
            raise ManifestValidationError(
                f"Fixture must be directly inside R01_FIXTURE_DIR: "
                f"{entry['file_name']}."
            )

        actual_sha256 = hashlib.sha256(resolved_path.read_bytes()).hexdigest()
        if actual_sha256 != entry["sha256"]:
            raise ManifestValidationError(
                f"SHA-256 mismatch for {entry['file_name']}: "
                f"manifest={entry['sha256']} actual={actual_sha256}."
            )
        if actual_sha256 != approved_entry["sha256"]:
            raise UnapprovedSourceError(
                f"Fixture content differs from approved version "
                f"{key[0]}@{key[1]}."
            )

        reader_result = read_document(resolved_path)
        if reader_result["file_type"] != entry["format"]:
            raise ManifestValidationError(
                f"Reader format does not match manifest for {entry['file_name']}."
            )
        documents.append(
            SourceDocument(
                document_id=entry["document_id"],
                version=entry["version"],
                file_name=entry["file_name"],
                file_format=entry["format"],
                sha256=actual_sha256,
                scope=entry["scope"],
                file_path=resolved_path,
                reader_result=reader_result,
            )
        )

    return SourceManifest(documents=tuple(documents))
