import ipaddress
import json
import math
import re
import socket
import time
from dataclasses import dataclass
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit, urlunsplit
from urllib.request import HTTPRedirectHandler, ProxyHandler, Request, build_opener

from app.chunker import DocumentChunk


BGE_M3_MODEL = "bge-m3:latest"
EMBEDDING_DIMENSIONS = 1024
DEFAULT_ENDPOINT = "http://127.0.0.1:11435/api/embed"
DEFAULT_TIMEOUT_SECONDS = 30.0
DEFAULT_BATCH_SIZE = 4
_SHA256_DIGEST = re.compile(r"[0-9a-fA-F]{64}\Z")


class _RejectRedirectHandler(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


_DIRECT_OPENER = build_opener(
    ProxyHandler({}),
    _RejectRedirectHandler(),
)


def _is_valid_sha256_digest(value: object) -> bool:
    return isinstance(value, str) and _SHA256_DIGEST.fullmatch(value) is not None


def urlopen(request: Request, timeout: float):
    return _DIRECT_OPENER.open(request, timeout=timeout)


class EmbeddingError(RuntimeError):
    """Raised when local embedding cannot produce validated vectors."""


class OllamaUnavailableError(EmbeddingError):
    """Raised when the local Ollama endpoint cannot be reached."""


class EmbeddingTimeoutError(EmbeddingError):
    """Raised when an Ollama request exceeds its configured timeout."""


class EmbeddingHTTPError(EmbeddingError):
    """Raised when Ollama responds with an unsuccessful HTTP status."""

    def __init__(self, status_code: int, message: str):
        super().__init__(message)
        self.status_code = status_code


class ModelNotFoundError(EmbeddingError):
    """Raised when the required model is not already installed locally."""


class InvalidEmbeddingResponse(EmbeddingError):
    """Raised when the Ollama response violates the expected embedding shape."""


@dataclass(frozen=True)
class EmbeddedChunk:
    chunk: DocumentChunk
    vector: tuple[float, ...]
    embedding_model: str
    embedding_model_digest: str | None

    @property
    def chunk_id(self) -> str:
        return self.chunk.chunk_id

    def to_internal_metadata(self) -> dict:
        metadata = self.chunk.to_internal_metadata()
        metadata.update(
            {
                "embedding_model": self.embedding_model,
                "embedding_model_digest": self.embedding_model_digest,
                "embedding_dimensions": len(self.vector),
            }
        )
        return metadata


@dataclass(frozen=True)
class EmbeddingResult:
    embeddings: tuple[EmbeddedChunk, ...]
    model_name: str
    model_digest: str | None
    elapsed_seconds: float


@dataclass(frozen=True)
class QueryEmbedding:
    vector: tuple[float, ...]
    model_name: str
    model_digest: str | None
    elapsed_seconds: float


def _validate_endpoint(endpoint: str) -> str:
    if not isinstance(endpoint, str):
        raise TypeError("Ollama endpoint must be a URL string.")

    parsed = urlsplit(endpoint)
    if (
        parsed.scheme != "http"
        or parsed.path != "/api/embed"
        or parsed.username is not None
        or parsed.password is not None
        or parsed.query
        or parsed.fragment
        or not parsed.hostname
    ):
        raise ValueError(
            "Ollama endpoint must be an HTTP loopback /api/embed URL."
        )

    try:
        address = ipaddress.ip_address(parsed.hostname)
        port = parsed.port
    except ValueError as error:
        raise ValueError(
            "Ollama endpoint host must be a loopback IP literal."
        ) from error
    if not address.is_loopback:
        raise ValueError("Only loopback Ollama endpoints are allowed.")
    if port is None or not 1 <= port <= 65535:
        raise ValueError("Ollama endpoint must specify a valid port.")

    return endpoint.rstrip("/")


def _error_message(body: bytes) -> str:
    return body.decode("utf-8", errors="replace").strip()[:500]


class OllamaEmbedder:
    def __init__(
        self,
        endpoint: str = DEFAULT_ENDPOINT,
        timeout_seconds: float = DEFAULT_TIMEOUT_SECONDS,
        batch_size: int = DEFAULT_BATCH_SIZE,
    ):
        self.endpoint = _validate_endpoint(endpoint)
        if (
            isinstance(timeout_seconds, bool)
            or not isinstance(timeout_seconds, (int, float))
            or not math.isfinite(timeout_seconds)
            or timeout_seconds <= 0
        ):
            raise ValueError("Timeout must be a finite positive number.")
        if type(batch_size) is not int or batch_size <= 0:
            raise ValueError("Batch size must be a positive integer.")

        self.timeout_seconds = float(timeout_seconds)
        self.batch_size = batch_size
        parsed = urlsplit(self.endpoint)
        self._tags_endpoint = urlunsplit(
            (parsed.scheme, parsed.netloc, "/api/tags", "", "")
        )

    def _request_json(self, url: str, payload: dict | None = None) -> dict:
        data = None
        headers = {}
        if payload is not None:
            data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
            headers["Content-Type"] = "application/json"
        request = Request(url, data=data, headers=headers)

        try:
            with urlopen(request, timeout=self.timeout_seconds) as response:
                body = response.read()
        except HTTPError as error:
            message = _error_message(error.read())
            if error.code == 404 and url == self.endpoint:
                raise ModelNotFoundError(
                    f"Ollama could not find {BGE_M3_MODEL}: {message}"
                ) from error
            raise EmbeddingHTTPError(
                error.code,
                f"Ollama HTTP {error.code}: {message or error.reason}",
            ) from error
        except (socket.timeout, TimeoutError) as error:
            raise EmbeddingTimeoutError(
                f"Ollama request exceeded {self.timeout_seconds:g} seconds."
            ) from error
        except URLError as error:
            if isinstance(error.reason, (socket.timeout, TimeoutError)):
                raise EmbeddingTimeoutError(
                    f"Ollama request exceeded {self.timeout_seconds:g} seconds."
                ) from error
            raise OllamaUnavailableError(
                f"Cannot reach local Ollama: {error.reason}"
            ) from error
        except OSError as error:
            if isinstance(error, (socket.timeout, TimeoutError)):
                raise EmbeddingTimeoutError(
                    f"Ollama request exceeded {self.timeout_seconds:g} seconds."
                ) from error
            raise OllamaUnavailableError(
                f"Cannot reach local Ollama: {error}"
            ) from error

        try:
            result = json.loads(body.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError) as error:
            raise InvalidEmbeddingResponse(
                "Ollama returned invalid UTF-8 JSON."
            ) from error
        if not isinstance(result, dict):
            raise InvalidEmbeddingResponse(
                "Ollama response must be a JSON object."
            )
        return result

    def _installed_model_digest(self) -> str:
        response = self._request_json(self._tags_endpoint)
        models = response.get("models")
        if not isinstance(models, list):
            raise InvalidEmbeddingResponse(
                "Ollama /api/tags response must contain a models list."
            )

        model = next(
            (
                item
                for item in models
                if isinstance(item, dict) and item.get("name") == BGE_M3_MODEL
            ),
            None,
        )
        if model is None:
            raise ModelNotFoundError(
                f"{BGE_M3_MODEL} is not installed locally; no model was downloaded."
            )

        digest = model.get("digest")
        if not isinstance(digest, str) or not _is_valid_sha256_digest(digest):
            raise InvalidEmbeddingResponse(
                "Ollama model digest must be a 64-character hexadecimal SHA-256."
            )
        return digest.lower()

    def _assert_model_digest_unchanged(self, expected_digest: str) -> None:
        current_digest = self._installed_model_digest()
        if current_digest != expected_digest:
            raise InvalidEmbeddingResponse(
                "BGE-M3 model digest changed during embedding."
            )

    @staticmethod
    def _validate_chunks(chunks: list[DocumentChunk]) -> tuple[DocumentChunk, ...]:
        if not isinstance(chunks, (list, tuple)):
            raise TypeError("chunks must be a list or tuple of DocumentChunk values.")

        validated = tuple(chunks)
        seen_ids = set()
        for chunk in validated:
            if not isinstance(chunk, DocumentChunk):
                raise TypeError("Every embedding input must be a DocumentChunk.")
            if not isinstance(chunk.text, str) or not chunk.text.strip():
                raise ValueError(
                    f"Chunk {chunk.chunk_id!r} has no embeddable text."
                )
            if chunk.chunk_id in seen_ids:
                raise ValueError(f"Duplicate chunk_id: {chunk.chunk_id}.")
            seen_ids.add(chunk.chunk_id)
        return validated

    @staticmethod
    def _validate_vectors(
        response: dict,
        expected_model: str,
        expected_count: int,
    ) -> list[tuple[float, ...]]:
        if response.get("model") != expected_model:
            raise InvalidEmbeddingResponse(
                f"Ollama returned model {response.get('model')!r}; "
                f"expected {expected_model!r}."
            )

        vectors = response.get("embeddings")
        if not isinstance(vectors, list) or len(vectors) != expected_count:
            actual_count = len(vectors) if isinstance(vectors, list) else "invalid"
            raise InvalidEmbeddingResponse(
                f"Ollama returned {actual_count} vectors; "
                f"expected {expected_count}."
            )

        validated = []
        for index, vector in enumerate(vectors):
            if not isinstance(vector, list) or len(vector) != EMBEDDING_DIMENSIONS:
                actual_dimensions = len(vector) if isinstance(vector, list) else "invalid"
                raise InvalidEmbeddingResponse(
                    f"Vector {index} has {actual_dimensions} dimensions; "
                    f"expected {EMBEDDING_DIMENSIONS}."
                )
            if any(
                isinstance(value, bool)
                or not isinstance(value, (int, float))
                for value in vector
            ):
                raise InvalidEmbeddingResponse(
                    f"Vector {index} contains a non-numeric value."
                )
            try:
                normalized = tuple(float(value) for value in vector)
            except OverflowError as error:
                raise InvalidEmbeddingResponse(
                    f"Vector {index} contains a non-finite value."
                ) from error
            if not all(math.isfinite(value) for value in normalized):
                raise InvalidEmbeddingResponse(
                    f"Vector {index} contains a non-finite value."
                )
            if not any(value != 0.0 for value in normalized):
                raise InvalidEmbeddingResponse(f"Vector {index} is all zeros.")
            validated.append(normalized)
        return validated

    def embed_chunks(self, chunks: list[DocumentChunk] | tuple[DocumentChunk, ...]) -> EmbeddingResult:
        validated_chunks = self._validate_chunks(chunks)
        if not validated_chunks:
            return EmbeddingResult((), BGE_M3_MODEL, None, 0.0)

        started = time.perf_counter()
        digest = self._installed_model_digest()
        embedded = []
        for batch_index, offset in enumerate(
            range(0, len(validated_chunks), self.batch_size)
        ):
            if batch_index > 0:
                self._assert_model_digest_unchanged(digest)
            batch = validated_chunks[offset:offset + self.batch_size]
            response = self._request_json(
                self.endpoint,
                {
                    "model": BGE_M3_MODEL,
                    "input": [chunk.text for chunk in batch],
                },
            )
            vectors = self._validate_vectors(
                response,
                BGE_M3_MODEL,
                len(batch),
            )
            embedded.extend(
                EmbeddedChunk(
                    chunk=chunk,
                    vector=vector,
                    embedding_model=BGE_M3_MODEL,
                    embedding_model_digest=digest,
                )
                for chunk, vector in zip(batch, vectors)
            )
        self._assert_model_digest_unchanged(digest)

        return EmbeddingResult(
            embeddings=tuple(embedded),
            model_name=BGE_M3_MODEL,
            model_digest=digest,
            elapsed_seconds=time.perf_counter() - started,
        )

    def embed_query(self, query: str) -> QueryEmbedding:
        if type(query) is not str:
            raise TypeError("Query must be a string.")
        if not query.strip():
            raise ValueError("Query must not be empty or whitespace.")

        started = time.perf_counter()
        digest = self._installed_model_digest()
        response = self._request_json(
            self.endpoint,
            {
                "model": BGE_M3_MODEL,
                "input": [query],
            },
        )
        vectors = self._validate_vectors(response, BGE_M3_MODEL, 1)
        self._assert_model_digest_unchanged(digest)
        return QueryEmbedding(
            vector=vectors[0],
            model_name=BGE_M3_MODEL,
            model_digest=digest,
            elapsed_seconds=time.perf_counter() - started,
        )


def cosine_similarity(
    vector_a: tuple[float, ...] | list[float],
    vector_b: tuple[float, ...] | list[float],
) -> float:
    if (
        isinstance(vector_a, (str, bytes))
        or isinstance(vector_b, (str, bytes))
        or not isinstance(vector_a, (list, tuple))
        or not isinstance(vector_b, (list, tuple))
    ):
        raise ValueError("Cosine inputs must be one-dimensional vectors.")
    if len(vector_a) != EMBEDDING_DIMENSIONS or len(vector_b) != EMBEDDING_DIMENSIONS:
        raise ValueError(
            f"Cosine vectors must both have {EMBEDDING_DIMENSIONS} dimensions."
        )
    if len(vector_a) != len(vector_b):
        raise ValueError("Cosine vectors must have matching dimensions.")

    try:
        a = tuple(float(value) for value in vector_a)
        b = tuple(float(value) for value in vector_b)
    except (TypeError, ValueError, OverflowError) as error:
        raise ValueError("Cosine vector values must be numeric.") from error

    if any(isinstance(value, bool) for value in (*vector_a, *vector_b)):
        raise ValueError("Cosine vector values must be numeric.")
    if not all(math.isfinite(value) for value in (*a, *b)):
        raise ValueError("Cosine vector contains a non-finite value.")

    norm_a = math.sqrt(sum(value * value for value in a))
    norm_b = math.sqrt(sum(value * value for value in b))
    if norm_a == 0.0 or norm_b == 0.0:
        raise ValueError("Cosine similarity cannot compare a zero vector.")

    score = sum(x * y for x, y in zip(a, b)) / (norm_a * norm_b)
    return max(-1.0, min(1.0, float(score)))
