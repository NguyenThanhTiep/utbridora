import json
import os
import socket
import threading
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.error import HTTPError, URLError
from unittest.mock import patch

from app.chunker import DocumentChunk, chunk_document
from app.embedder import (
    BGE_M3_MODEL,
    DEFAULT_ENDPOINT,
    EMBEDDING_DIMENSIONS,
    EmbeddingHTTPError,
    EmbeddingTimeoutError,
    InvalidEmbeddingResponse,
    ModelNotFoundError,
    OllamaEmbedder,
    OllamaUnavailableError,
)
from app.source_manifest import load_source_manifest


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
            return self.body
        return json.dumps(self.body, allow_nan=True).encode("utf-8")

    def close(self):
        pass


class TestR02Embedding(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        fixture_dir = os.environ.get("R01_FIXTURE_DIR")
        manifest_path = os.environ.get("R02_APPROVED_MANIFEST")
        if not fixture_dir or not manifest_path:
            raise RuntimeError(
                "Set R01_FIXTURE_DIR and R02_APPROVED_MANIFEST to run "
                "the approved-fixture embedding tests."
            )
        cls.fixture_dir = Path(fixture_dir).expanduser()
        cls.manifest_path = Path(manifest_path).expanduser()
        cls.manifest = load_source_manifest(
            cls.manifest_path,
            cls.fixture_dir,
            cls.manifest_path,
        )
        cls.chunks = tuple(
            chunk
            for document in cls.manifest.documents
            for chunk in chunk_document(document)
        )

    @staticmethod
    def response(body):
        return FakeResponse(body)

    @staticmethod
    def tags_response(digest=MODEL_DIGEST, name=BGE_M3_MODEL):
        model = {"name": name}
        if digest is not None:
            model["digest"] = digest
        return {"models": [model]}

    @staticmethod
    def vector(value=0.25):
        return [value] * EMBEDDING_DIMENSIONS

    def make_transport(self, embed_response=None, tags_response=None):
        calls = []

        def fake_urlopen(request, timeout):
            calls.append((request, timeout))
            if request.full_url.endswith("/api/tags"):
                return self.response(
                    tags_response
                    if tags_response is not None
                    else self.tags_response()
                )
            payload = json.loads(request.data.decode("utf-8"))
            if embed_response is not None:
                result = embed_response(payload)
            else:
                result = {
                    "model": BGE_M3_MODEL,
                    "embeddings": [
                        self.vector(float(index + 1))
                        for index, _ in enumerate(payload["input"])
                    ],
                }
            return self.response(result)

        return fake_urlopen, calls

    def _assert_redirect_is_rejected(self, status_code, redirect_path):
        origin_requests = []
        target_requests = []

        class TargetHandler(BaseHTTPRequestHandler):
            def log_message(self, *_):
                pass

            def respond(self):
                target_requests.append((self.command, self.path))
                self.send_response(200)
                self.send_header("Content-Length", "0")
                self.end_headers()

            do_GET = respond
            do_POST = respond

        target = ThreadingHTTPServer(("127.0.0.1", 0), TargetHandler)

        class OriginHandler(BaseHTTPRequestHandler):
            def log_message(self, *_):
                pass

            def respond_json(self, body):
                encoded = json.dumps(body).encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(encoded)))
                self.end_headers()
                self.wfile.write(encoded)

            def respond(self):
                if self.command == "POST":
                    body_length = int(self.headers.get("Content-Length", "0"))
                    self.rfile.read(body_length)
                origin_requests.append((self.command, self.path))
                if self.path == "/api/tags" and redirect_path != self.path:
                    self.respond_json(self.tags_response())
                    return
                self.send_response(status_code)
                self.send_header(
                    "Location",
                    f"http://127.0.0.1:{target.server_port}{self.path}",
                )
                self.send_header("Content-Length", "0")
                self.end_headers()

            do_GET = respond
            do_POST = respond

        OriginHandler.tags_response = staticmethod(self.tags_response)
        origin = ThreadingHTTPServer(("127.0.0.1", 0), OriginHandler)
        threads = [
            threading.Thread(target=server.serve_forever, daemon=True)
            for server in (target, origin)
        ]
        for thread in threads:
            thread.start()

        try:
            embedder = OllamaEmbedder(
                endpoint=f"http://127.0.0.1:{origin.server_port}/api/embed",
                timeout_seconds=2,
            )
            with self.assertRaises(EmbeddingHTTPError) as caught:
                embedder.embed_query("loopback redirect test")

            self.assertEqual(caught.exception.status_code, status_code)
            self.assertEqual(target_requests, [])
            expected_origin_requests = [("GET", "/api/tags")]
            if redirect_path == "/api/embed":
                expected_origin_requests.append(("POST", "/api/embed"))
            self.assertEqual(origin_requests, expected_origin_requests)
        finally:
            for server in (origin, target):
                server.shutdown()
                server.server_close()
            for thread in threads:
                thread.join(timeout=2)

    def test_batches_vectors_in_order_and_preserves_chunk_metadata(self):
        input_chunks = self.chunks[:5]
        transport, calls = self.make_transport()
        embedder = OllamaEmbedder(batch_size=2, timeout_seconds=7)

        with patch("app.embedder.urlopen", side_effect=transport):
            result = embedder.embed_chunks(input_chunks)

        self.assertEqual(len(result.embeddings), len(input_chunks))
        self.assertEqual(result.model_name, BGE_M3_MODEL)
        self.assertEqual(result.model_digest, MODEL_DIGEST)
        self.assertGreaterEqual(result.elapsed_seconds, 0)
        self.assertEqual(
            [item.chunk_id for item in result.embeddings],
            [chunk.chunk_id for chunk in input_chunks],
        )
        self.assertEqual(
            [item.vector[0] for item in result.embeddings],
            [1.0, 2.0, 1.0, 2.0, 1.0],
        )
        self.assertEqual(
            sum(request.full_url.endswith("/api/embed") for request, _ in calls),
            3,
        )
        for item, chunk in zip(result.embeddings, input_chunks):
            metadata = item.to_internal_metadata()
            self.assertEqual(metadata["chunk_id"], chunk.chunk_id)
            self.assertEqual(metadata["document_id"], chunk.document_id)
            self.assertEqual(metadata["version"], chunk.version)
            self.assertEqual(metadata["scope"], chunk.scope)
            self.assertEqual(metadata["source_sha256"], chunk.source_sha256)
            self.assertEqual(
                metadata["embedding_model_digest"],
                MODEL_DIGEST,
            )
            self.assertEqual(
                metadata["embedding_dimensions"],
                EMBEDDING_DIMENSIONS,
            )
        for request, timeout in calls:
            self.assertEqual(timeout, 7.0)
            self.assertEqual(request.host, "127.0.0.1:11435")

    def test_all_approved_fixture_chunks_embed_with_matching_counts(self):
        transport, _ = self.make_transport()
        embedder = OllamaEmbedder(batch_size=4)
        with patch("app.embedder.urlopen", side_effect=transport):
            result = embedder.embed_chunks(self.chunks)

        counts = {}
        for item in result.embeddings:
            counts[item.chunk.document_id] = counts.get(item.chunk.document_id, 0) + 1
            self.assertEqual(len(item.vector), EMBEDDING_DIMENSIONS)
        self.assertEqual(counts, {"R01-1": 7, "R01-2": 11, "R01-3": 2})
        self.assertEqual(len(result.embeddings), 20)

    def test_rejects_non_loopback_and_non_embed_endpoints(self):
        for endpoint in (
            "http://192.168.1.10:11435/api/embed",
            "https://127.0.0.1:11435/api/embed",
            "http://localhost:11435/api/embed",
            "http://127.0.0.1:11435/api/pull",
        ):
            with self.subTest(endpoint=endpoint):
                with self.assertRaises(ValueError):
                    OllamaEmbedder(endpoint=endpoint)

    def test_rejects_redirects_from_api_tags(self):
        for status_code in (301, 302, 303, 307, 308):
            with self.subTest(status_code=status_code):
                self._assert_redirect_is_rejected(status_code, "/api/tags")

    def test_rejects_redirects_from_api_embed(self):
        for status_code in (301, 302, 303, 307, 308):
            with self.subTest(status_code=status_code):
                self._assert_redirect_is_rejected(status_code, "/api/embed")

    def test_valid_loopback_endpoint_works_without_redirects(self):
        requests = []

        class OllamaHandler(BaseHTTPRequestHandler):
            def log_message(self, *_):
                pass

            def respond_json(self, body):
                encoded = json.dumps(body).encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(encoded)))
                self.end_headers()
                self.wfile.write(encoded)

            def do_GET(self):
                requests.append((self.command, self.path))
                self.respond_json(
                    {"models": [{"name": BGE_M3_MODEL, "digest": MODEL_DIGEST}]}
                )

            def do_POST(self):
                body_length = int(self.headers.get("Content-Length", "0"))
                self.rfile.read(body_length)
                requests.append((self.command, self.path))
                self.respond_json(
                    {
                        "model": BGE_M3_MODEL,
                        "embeddings": [TestR02Embedding.vector()],
                    }
                )

        server = ThreadingHTTPServer(("127.0.0.1", 0), OllamaHandler)
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            result = OllamaEmbedder(
                endpoint=f"http://127.0.0.1:{server.server_port}/api/embed",
                timeout_seconds=2,
            ).embed_query("local endpoint check")
        finally:
            server.shutdown()
            server.server_close()
            thread.join(timeout=2)

        self.assertEqual(result.model_digest, MODEL_DIGEST)
        self.assertEqual(len(result.vector), EMBEDDING_DIMENSIONS)
        self.assertEqual(
            requests,
            [
                ("GET", "/api/tags"),
                ("POST", "/api/embed"),
                ("GET", "/api/tags"),
            ],
        )

    def test_rejects_invalid_timeout_and_batch_size(self):
        with self.assertRaises(ValueError):
            OllamaEmbedder(timeout_seconds=0)
        with self.assertRaises(ValueError):
            OllamaEmbedder(batch_size=0)

    def test_unavailable_timeout_and_http_failures_are_explicit(self):
        embedder = OllamaEmbedder()
        with patch(
            "app.embedder.urlopen",
            side_effect=URLError(ConnectionRefusedError("offline")),
        ):
            with self.assertRaises(OllamaUnavailableError):
                embedder.embed_chunks(self.chunks[:1])

        with patch(
            "app.embedder.urlopen",
            side_effect=URLError(socket.timeout("late")),
        ):
            with self.assertRaises(EmbeddingTimeoutError):
                embedder.embed_chunks(self.chunks[:1])

        http_error = HTTPError(
            DEFAULT_ENDPOINT,
            503,
            "busy",
            {},
            FakeResponse(b"service unavailable"),
        )
        with patch("app.embedder.urlopen", side_effect=http_error):
            with self.assertRaises(EmbeddingHTTPError) as caught:
                embedder.embed_chunks(self.chunks[:1])
        self.assertEqual(caught.exception.status_code, 503)

    def test_missing_model_does_not_send_embedding_or_pull_request(self):
        transport, calls = self.make_transport(
            tags_response=self.tags_response(name="other-model:latest")
        )
        with patch("app.embedder.urlopen", side_effect=transport):
            with self.assertRaises(ModelNotFoundError):
                OllamaEmbedder().embed_chunks(self.chunks[:1])
        self.assertEqual(len(calls), 1)
        self.assertTrue(calls[0][0].full_url.endswith("/api/tags"))

    def test_model_not_found_http_response_is_not_replaced(self):
        _, calls = self.make_transport()

        def missing_model(request, timeout):
            calls.append((request, timeout))
            if request.full_url.endswith("/api/tags"):
                return self.response(self.tags_response())
            raise HTTPError(
                request.full_url,
                404,
                "model missing",
                {},
                FakeResponse(b"model not found"),
            )

        with patch("app.embedder.urlopen", side_effect=missing_model):
            with self.assertRaises(ModelNotFoundError):
                OllamaEmbedder().embed_chunks(self.chunks[:1])

    def test_rejects_invalid_json_wrong_model_and_invalid_response_shape(self):
        embedder = OllamaEmbedder()

        def malformed_json(payload):
            self.assertTrue(payload["input"])
            return b"not-json"

        transport, _ = self.make_transport(
            embed_response=malformed_json
        )
        with patch("app.embedder.urlopen", side_effect=transport):
            with self.assertRaises(InvalidEmbeddingResponse):
                embedder.embed_chunks(self.chunks[:1])

        cases = (
            {"model": "wrong:latest", "embeddings": [self.vector()]},
            {"model": BGE_M3_MODEL, "embeddings": self.vector()},
            {"model": BGE_M3_MODEL, "embeddings": [self.vector()[:-1]]},
            {"model": BGE_M3_MODEL, "embeddings": []},
            {"model": BGE_M3_MODEL, "embeddings": [[0.0] * EMBEDDING_DIMENSIONS]},
            {
                "model": BGE_M3_MODEL,
                "embeddings": [[float("nan")] * EMBEDDING_DIMENSIONS],
            },
            {
                "model": BGE_M3_MODEL,
                "embeddings": [[10**400] + [0.1] * (EMBEDDING_DIMENSIONS - 1)],
            },
        )
        for response in cases:
            with self.subTest(response_shape=len(response.get("embeddings", []))
                              if isinstance(response.get("embeddings"), list)
                              else "invalid"):
                def fixed_response(payload, item=response):
                    self.assertTrue(payload["input"])
                    return item

                fake_transport, _ = self.make_transport(
                    embed_response=fixed_response
                )
                with patch("app.embedder.urlopen", side_effect=fake_transport):
                    with self.assertRaises(InvalidEmbeddingResponse):
                        embedder.embed_chunks(self.chunks[:1])

    def test_empty_input_and_empty_chunk_never_call_ollama(self):
        embedder = OllamaEmbedder()
        with patch("app.embedder.urlopen") as mocked_urlopen:
            result = embedder.embed_chunks([])
            self.assertEqual(result.embeddings, ())
            mocked_urlopen.assert_not_called()

            invalid_chunk = object.__new__(DocumentChunk)
            object.__setattr__(invalid_chunk, "chunk_id", "empty")
            object.__setattr__(invalid_chunk, "text", " \n")
            with self.assertRaises(ValueError):
                embedder.embed_chunks([invalid_chunk])
            mocked_urlopen.assert_not_called()

    def test_duplicate_chunk_ids_are_rejected(self):
        chunk = self.chunks[0]
        with self.assertRaisesRegex(ValueError, "Duplicate chunk_id"):
            OllamaEmbedder().embed_chunks([chunk, chunk])

    def test_embed_query_reuses_bge_m3_and_validates_vector(self):
        transport, calls = self.make_transport()
        embedder = OllamaEmbedder(timeout_seconds=7)

        with patch("app.embedder.urlopen", side_effect=transport):
            result = embedder.embed_query("Hạn nộp bản nhu cầu là khi nào?")

        self.assertEqual(result.model_name, BGE_M3_MODEL)
        self.assertEqual(result.model_digest, MODEL_DIGEST)
        self.assertEqual(len(result.vector), EMBEDDING_DIMENSIONS)
        self.assertGreaterEqual(result.elapsed_seconds, 0)
        embed_requests = [
            request for request, _ in calls
            if request.full_url.endswith("/api/embed")
        ]
        self.assertEqual(len(embed_requests), 1)
        payload = json.loads(embed_requests[0].data.decode("utf-8"))
        self.assertEqual(payload["model"], BGE_M3_MODEL)
        self.assertEqual(payload["input"], ["Hạn nộp bản nhu cầu là khi nào?"])

    def test_embedding_requires_a_valid_digest_before_sending_vectors(self):
        for digest in (None, "not-a-digest", "g" * 64, "f" * 63):
            with self.subTest(digest=digest):
                transport, calls = self.make_transport(
                    tags_response=self.tags_response(digest=digest)
                )
                with patch("app.embedder.urlopen", side_effect=transport):
                    with self.assertRaises(InvalidEmbeddingResponse):
                        OllamaEmbedder().embed_query("approved question")
                self.assertEqual(len(calls), 1)
                self.assertTrue(calls[0][0].full_url.endswith("/api/tags"))

    def test_embed_query_rejects_digest_change_after_embedding(self):
        calls = []
        tags_calls = 0

        def changing_digest(request, timeout):
            nonlocal tags_calls
            calls.append(request.full_url)
            if request.full_url.endswith("/api/tags"):
                tags_calls += 1
                digest = MODEL_DIGEST if tags_calls == 1 else "e" * 64
                return self.response(self.tags_response(digest=digest))
            return self.response(
                {
                    "model": BGE_M3_MODEL,
                    "embeddings": [self.vector()],
                }
            )

        with patch("app.embedder.urlopen", side_effect=changing_digest):
            with self.assertRaisesRegex(
                InvalidEmbeddingResponse,
                "digest changed",
            ):
                OllamaEmbedder().embed_query("approved question")

        self.assertEqual(
            [url.rsplit("/", 1)[-1] for url in calls],
            ["tags", "embed", "tags"],
        )

    def test_embed_chunks_rejects_digest_change_before_next_batch(self):
        calls = []
        tags_calls = 0

        def changing_digest(request, timeout):
            nonlocal tags_calls
            calls.append(request.full_url)
            if request.full_url.endswith("/api/tags"):
                tags_calls += 1
                digest = MODEL_DIGEST if tags_calls == 1 else "e" * 64
                return self.response(self.tags_response(digest=digest))
            payload = json.loads(request.data.decode("utf-8"))
            return self.response(
                {
                    "model": BGE_M3_MODEL,
                    "embeddings": [self.vector() for _ in payload["input"]],
                }
            )

        with patch("app.embedder.urlopen", side_effect=changing_digest):
            with self.assertRaisesRegex(
                InvalidEmbeddingResponse,
                "digest changed",
            ):
                OllamaEmbedder(batch_size=1).embed_chunks(self.chunks[:2])

        self.assertEqual(
            [url.rsplit("/", 1)[-1] for url in calls],
            ["tags", "embed", "tags"],
        )

    def test_embed_query_rejects_empty_wrong_type_and_duplicate_inputs(self):
        embedder = OllamaEmbedder()
        with patch("app.embedder.urlopen") as mocked_urlopen:
            for query in ("", " \n\t"):
                with self.subTest(query=query):
                    with self.assertRaises(ValueError):
                        embedder.embed_query(query)
            with self.assertRaises(TypeError):
                embedder.embed_query(None)
            mocked_urlopen.assert_not_called()

    def test_embed_query_rejects_invalid_vectors_and_wrong_model(self):
        embedder = OllamaEmbedder()
        cases = (
            {"model": "wrong:latest", "embeddings": [self.vector()]},
            {"model": BGE_M3_MODEL, "embeddings": []},
            {"model": BGE_M3_MODEL, "embeddings": [self.vector()[:-1]]},
            {"model": BGE_M3_MODEL, "embeddings": [[0.0] * EMBEDDING_DIMENSIONS]},
            {
                "model": BGE_M3_MODEL,
                "embeddings": [[float("nan")] * EMBEDDING_DIMENSIONS],
            },
            {
                "model": BGE_M3_MODEL,
                "embeddings": [[float("inf")] * EMBEDDING_DIMENSIONS],
            },
        )
        for response in cases:
            with self.subTest(response=response):
                transport, _ = self.make_transport(embed_response=lambda _: response)
                with patch("app.embedder.urlopen", side_effect=transport):
                    with self.assertRaises(InvalidEmbeddingResponse):
                        embedder.embed_query("approved question")

    def test_embed_query_reports_timeout_and_connection_errors(self):
        embedder = OllamaEmbedder()
        with patch(
            "app.embedder.urlopen",
            side_effect=URLError(ConnectionRefusedError("offline")),
        ):
            with self.assertRaises(OllamaUnavailableError):
                embedder.embed_query("question")

        with patch(
            "app.embedder.urlopen",
            side_effect=URLError(socket.timeout("late")),
        ):
            with self.assertRaises(EmbeddingTimeoutError):
                embedder.embed_query("question")


if __name__ == "__main__":
    unittest.main(verbosity=2)
