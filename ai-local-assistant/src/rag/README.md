# UTBridora Local AI - RAG module

## Scope and pipeline

This directory contains the development RAG module: PDF/DOCX/TXT reading,
source-manifest validation, chunking, local BGE-M3 embeddings, a SQLite index,
permission-aware candidate filtering, similarity retrieval, and context/source
serialization. It does not contain the Assistant, Java authorization, answer
generation, or an HTTP Retrieval service.

The flow is:

```text
approved source files
  -> Reader
  -> Chunking
  -> local BGE-M3 Embedding
  -> SQLite Index
  -> current document_id/version grants
  -> permission-filtered candidates
  -> Query Embedding and similarity ranking
  -> Context/Citation serialization
```

Retrieval is an internal Python call. There is no Retrieval HTTP endpoint or
separate Retrieval health/readiness endpoint. Ollama's `/api/tags` is only an
Ollama-local readiness/model-list check; it is not a RAG endpoint.

## Runtime and dependencies

- Python 3.12; Python 3.12.10 was used for the Windows regression run.
- Install the pinned module dependencies from `requirements.txt`:
  `PyMuPDF==2.3`, `python-docx==1.2.0`, and `lxml==6.2.1`.
- The embedding client uses Python's standard-library HTTP modules.
- The source expects `bge-m3:latest`, a 1024-dimensional vector, and an
  Ollama endpoint at `http://127.0.0.1:11435`.

The supported development fixture and approved manifest are supplied
separately through the approved internal channel. Do not copy fixture contents,
manifests, workbooks, databases, vectors, or model weights into this repository.
Do not use unapproved data or run `ollama pull` as part of this setup.

## Checkout and install

Use the reviewed commit SHA supplied by the RAG owner; do not rely on a moving
branch name alone.

### Windows PowerShell

```powershell
git fetch origin feature/ai-rag
git switch --detach <reviewed-commit-sha>
Set-Location ai-local-assistant\src\rag
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
python --version
python -m pip install -r requirements.txt
```

Set the paths supplied through the approved internal channel. The fixture
directory contains the approved source files directly, not in nested folders:

```powershell
$env:R01_FIXTURE_DIR = "<approved fixture directory>"
$env:R02_APPROVED_MANIFEST = "<approved manifest JSON path>"
```

### macOS Intel

The module source uses `pathlib` and Python's `sqlite3`; no Windows-only API is
required by the RAG source. However, this workflow has **not been run on a Mac
Intel machine**. Python package wheel availability, Ollama installation,
BGE-M3 runtime compatibility, and performance on that machine remain
unverified. Do not treat the commands below as a Mac compatibility result.

```bash
git fetch origin feature/ai-rag
git switch --detach <reviewed-commit-sha>
cd ai-local-assistant/src/rag
python3.12 -m venv .venv
source .venv/bin/activate
python --version
python -m pip install -r requirements.txt
export R01_FIXTURE_DIR="<approved fixture directory>"
export R02_APPROVED_MANIFEST="<approved manifest JSON path>"
```

## Configure and verify local Ollama

Configure the Ollama server to listen only on `127.0.0.1:11435`, then restart
the Ollama application. Do not bind the development service to `0.0.0.0` or a
network interface.

On Windows, set the user environment variables `OLLAMA_HOST=127.0.0.1:11435`
and `OLLAMA_NO_CLOUD=1`, quit Ollama, then start it again. On macOS, the Ollama
FAQ documents setting application environment variables with `launchctl` and
restarting the app:

```bash
launchctl setenv OLLAMA_HOST "127.0.0.1:11435"
launchctl setenv OLLAMA_NO_CLOUD "1"
```

These are Ollama server settings, not RAG environment variables. See the
[official Ollama server configuration guide](https://docs.ollama.com/faq#how-do-i-configure-ollama-server).

Check that the local server lists the expected tag:

```powershell
$tags = Invoke-RestMethod http://127.0.0.1:11435/api/tags
$tags.models | Where-Object { $_.name -eq "bge-m3:latest" } |
    Select-Object name, digest
```

```bash
curl --fail --silent --show-error http://127.0.0.1:11435/api/tags |
  python3 -m json.tool
```

The Ollama tag digest must be a 64-character hexadecimal SHA-256. The embedder
checks that the digest is valid before and after embedding. A query vector must
be 1024-dimensional, finite, and non-zero. Retrieval rejects a missing,
malformed, or mismatched digest and rejects authorized index candidates whose
model metadata is inconsistent. Compare the observed Ollama digest with the
digest stored in the intended index; do not assume a tag name alone identifies
the same model weights.

The `/api/embed` response reports a model name and vectors, not a cryptographic
digest for each vector. Matching `/api/tags` observations before and after an
embedding operation are a consistency check, **not absolute proof** of the
weights used during inference.

For a local, non-sensitive query-embedding check, run this from `src/rag` after
installing the dependencies and starting the approved local model:

```python
from app.embedder import EMBEDDING_DIMENSIONS, OllamaEmbedder

result = OllamaEmbedder().embed_query("local readiness check")
if len(result.vector) != EMBEDDING_DIMENSIONS:
    raise RuntimeError("Unexpected query embedding dimensions.")
print(result.model_name, result.model_digest, len(result.vector))
```

This calls local `/api/tags` and `/api/embed`; it does not call a generation
endpoint or produce an answer.

After setting `RAG_DATABASE_PATH` as shown below, inspect the stored model,
digest, dimensions, and row counts without modifying the index:

```python
import os
import sqlite3
from pathlib import Path

database_path = Path(os.environ["RAG_DATABASE_PATH"])
database_uri = database_path.resolve(strict=True).as_uri() + "?mode=ro"
with sqlite3.connect(database_uri, uri=True) as connection:
    rows = connection.execute(
        """
        SELECT embedding_model, embedding_model_digest,
               embedding_dimensions, COUNT(*)
        FROM chunks
        GROUP BY embedding_model, embedding_model_digest, embedding_dimensions
        """
    ).fetchall()
print(rows)
```

Different metadata rows are not silently combined: Retrieval rejects
inconsistent metadata among the currently authorized candidates.

## Run the unit tests

Run from `ai-local-assistant/src/rag` with the two approved input variables set:

```powershell
python -B -X utf8 -m unittest discover -s tests -p "test_*.py" -q
```

```bash
python -B -X utf8 -m unittest discover -s tests -p 'test_*.py' -q
```

The current suite contains 111 tests. The verified Windows run for this
revision reported `Ran 111 tests` and `OK`; Mac Intel has not been tested.
Unit tests use mocks and temporary SQLite databases unless a test explicitly
states otherwise.

## Build a separate development SQLite index

Set `RAG_NEW_INDEX_PATH` to a new, nonexistent file path. The code below uses
the actual manifest, chunking, embedding, and SQLite writer interfaces; it
never targets the preserved source database:

```powershell
$env:RAG_NEW_INDEX_PATH = "<new SQLite index output path>"
```

```bash
export RAG_NEW_INDEX_PATH="<new SQLite index output path>"
```

```python
import os
from pathlib import Path

from app.chunker import chunk_document
from app.embedder import OllamaEmbedder
from app.source_manifest import load_source_manifest
from app.sqlite_index import SQLiteIndex

fixture_dir = Path(os.environ["R01_FIXTURE_DIR"])
approved_manifest = Path(os.environ["R02_APPROVED_MANIFEST"])
output_path = Path(os.environ["RAG_NEW_INDEX_PATH"])
if output_path.exists():
    raise FileExistsError("Choose a new RAG_NEW_INDEX_PATH.")

manifest = load_source_manifest(
    approved_manifest,
    fixture_dir,
    approved_manifest,
)
chunks = tuple(
    chunk
    for document in manifest.documents
    for chunk in chunk_document(document)
)
embeddings = OllamaEmbedder().embed_chunks(chunks)
summary = SQLiteIndex(output_path).index_embeddings(manifest, embeddings)
print(summary)
```

The manifest loader verifies the source files against the approved manifest.
Index construction may create/write the new output database. Retrieval itself
opens its SQLite candidate database in read-only mode. Never point index
construction at the preserved R02 database.

## Call Retrieval and serialize contexts/sources

The implementation imports are `app.embedder.OllamaEmbedder`,
`app.retrieval.PermissionAwareRetriever`, and
`app.context_builder.build_retrieval_context`. The real call signature is:

```python
PermissionAwareRetriever(database_path, embedder=None)
retrieve(
    query: str,
    granted_document_versions,
    top_k: int = 3,
    min_score: float | None = None,
)
```

For the pilot, the caller passes `top_k=3` and `min_score=0.48`; the source
default remains `None`. Replace the illustrative query and grant pair below
with the current authorized request values. The IDs are placeholders, not
fixture or authorization data.

Set `RAG_DATABASE_PATH` to an existing development index. Retrieval opens
candidate data read-only:

```powershell
$env:RAG_DATABASE_PATH = "<development SQLite index path>"
```

```bash
export RAG_DATABASE_PATH="<development SQLite index path>"
```

```python
import json
import os
from dataclasses import asdict
from pathlib import Path

from app.context_builder import build_retrieval_context
from app.embedder import OllamaEmbedder
from app.retrieval import PermissionAwareRetriever

retriever = PermissionAwareRetriever(
    Path(os.environ["RAG_DATABASE_PATH"]),
    embedder=OllamaEmbedder(),
)
result = retriever.retrieve(
    query="Question about an approved document",
    granted_document_versions=[("AUTHORIZED_DOCUMENT_ID", "VERSION")],
    top_k=3,
    min_score=0.48,
)

internal_ranked_chunks = []
for ranked in result.ranked_chunks:
    chunk = ranked.chunk
    locator = (
        {"page": chunk.page}
        if chunk.page is not None
        else {"section": chunk.section}
    )
    internal_ranked_chunks.append(
        {
            "chunk_id": chunk.chunk_id,
            "text": chunk.text,
            "score": ranked.score,
            "document_id": chunk.document_id,
            "version": chunk.version,
            **locator,
        }
    )

contract_payload = asdict(build_retrieval_context(result))
print(
    json.dumps(
        {
            "internal_ranked_chunks": internal_ranked_chunks,
            "contexts": contract_payload["contexts"],
            "sources": contract_payload["sources"],
        },
        ensure_ascii=False,
        indent=2,
    )
)
```

Internal ranked items preserve the chunk text, score, document ID, version,
and page or section locator. The contract serializer returns `contexts` with
`id`, `text`, and locator, plus `sources` with document ID, version, and
locator. Scores and internal metadata are not added to the contract payload.
This is a Python module call, not an HTTP request.

## Permission, no-evidence, and error behavior

- Pass the current document/version grants on **every** retrieval call. The RAG
  reader does not cache grants; it filters exact document ID/version pairs and
  `development_test` scope before embedding or ranking.
- Missing, empty, malformed, or duplicate grant input raises
  `PermissionValidationError` (a `ValueError`); it is not treated as an
  unrestricted request and does not trigger query embedding.
- A well-formed grant for an unknown document or wrong version produces no
  candidates. Retrieval returns an empty result without embedding; context
  serialization returns empty `contexts` and `sources`.
- On partial revocation, pass only the remaining pairs on the next call. For
  full revocation there must be no eligible retrieval call; an empty grants
  list is rejected. Assistant callers must discard prior context/citations and
  must not reuse a previous result after permissions change.
- A query with no chunks meeting `min_score` returns fewer than `top_k` or no
  chunks. Results are not backfilled from lower-scoring or unauthorized
  documents.
- Digest or model incompatibility raises an error and returns no ranking or
  citation. Do not fall back to another index/model or to cloud embedding.
- RAG does not perform Java production authorization. The integrating caller
  must obtain grants from the current authorized session and handle
  `PermissionValidationError`, retrieval errors, and empty results safely.

## Handoff and limits

For Toàn and Quang, use the reviewed commit SHA supplied with the handoff,
install the pinned requirements, set the approved fixture/manifest variables,
and run the complete unit-test command above. For model-backed validation,
confirm the local tag/digest, use an approved development index, then call
`PermissionAwareRetriever.retrieve()` with current grants, `top_k=3`, and
caller-supplied pilot `min_score=0.48`. Keep unit-test/mock results separate
from real local Ollama smoke results. Do not place fixture data, workbook,
manifest, database, vectors, or model weights in this README or Git.

This module is development-only: Java authorization is not integrated,
there is no Retrieval HTTP or health/readiness endpoint, and the Assistant's
answer-generation behavior is outside this module. The pilot threshold is not
a production acceptance threshold. On macOS Intel, all runtime and dependency
claims remain **NOT_VERIFIED** until Toàn or Quang tests them on that hardware.
