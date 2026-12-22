"""Exercise the G0 fixtures over loopback, using an ephemeral port."""
import json
import unittest
from http.client import HTTPConnection
from http.server import HTTPServer
from threading import Thread

from mock import EXAMPLES, Handler, ROUTE, VERSION


class MockTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = HTTPServer(("127.0.0.1", 0), Handler)
        cls.worker = Thread(target=cls.server.serve_forever, daemon=True)
        cls.worker.start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.worker.join()
        cls.server.server_close()

    def request(self, path, code, data=None, token="demo-only"):
        conn = HTTPConnection(*self.server.server_address, timeout=3)
        try:
            body = None if data is None else json.dumps(data).encode()
            conn.request("GET" if data is None else "POST", path, body=body,
                         headers={"X-AI-Token": token, "Content-Type": "application/json"})
            response = conn.getresponse()
            self.assertEqual(response.status, code)
            result = json.loads(response.read())
            self.assertEqual(result["model_version"], VERSION)
            return result
        finally:
            conn.close()

    def test_probes(self):
        self.assertEqual(self.request("/health", 200)["status"], "ok")
        self.assertEqual(self.request("/ready", 200)["status"], "ready")

    def test_proposal(self):
        result = self.request(ROUTE, 200, EXAMPLES["draft"])
        self.assertEqual(result["status"], "needs_clarification")
        self.assertEqual(result["draft"]["quantity"], 5)
        self.assertTrue(result["requires_confirmation"])
        self.assertIn("termId", result["missing_fields"])

    def test_source(self):
        result = self.request(ROUTE, 200, EXAMPLES["question"])
        self.assertEqual(result["sources"][0]["page"], 2)
        self.assertIn("14/05/2027", result["answer"])

    def test_missing_context(self):
        result = self.request(ROUTE, 200, EXAMPLES["absent"])
        self.assertEqual(result["status"], "insufficient_context")
        self.assertEqual(result["sources"], [])

    def test_other_scope(self):
        result = self.request(ROUTE, 403, EXAMPLES["forbidden"])
        self.assertEqual(result["sources"], [])
        self.assertIsNone(result["draft"])

    def test_busy(self):
        result = self.request(ROUTE, 503, EXAMPLES["busy"])
        self.assertTrue(result["error"]["retryable"])

    def test_wrong_token(self):
        self.request(ROUTE, 401, EXAMPLES["draft"], token="wrong")

    def test_unknown_payload(self):
        self.request(ROUTE, 422, {**EXAMPLES["draft"], "role": "ADMIN"})


if __name__ == "__main__":
    unittest.main(verbosity=2)
