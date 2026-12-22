"""UTBridora G0. Synthetic loopback fixture server, no business operations."""
import json
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

FIXTURES = Path(__file__).resolve().parents[1] / "contracts" / "examples"
EXAMPLES = {
    path.stem: json.loads(path.read_text(encoding="utf-8"))
    for path in FIXTURES.glob("*.json")
}
ROUTE = "/internal/v1/chat"
VERSION = "mock-v0.1"


def answer(case, request_id):
    result = {
        "request_id": request_id,
        "status": "ok",
        "intent": "document_qa",
        "answer": "",
        "sources": [],
        "draft": None,
        "missing_fields": [],
        "requires_confirmation": False,
        "model_version": VERSION,
        "error": None,
    }
    failures = {
        "auth": (401, "unauthorized"),
        "forbidden": (403, "forbidden"),
        "invalid": (422, "invalid_request"),
        "busy": (503, "unavailable"),
    }
    if case in failures:
        code, status = failures[case]
        result.update(status=status, intent="unknown",
                      error={"code": status, "message": "Mock G0", "retryable": code == 503})
        return code, result
    if case == "draft":
        result.update(
            intent="create_internship_draft", status="needs_clarification",
            answer="Bạn muốn tuyển sinh viên trường nào và trong học kỳ nào?",
            draft={"quantity": 5, "skill_candidates": ["Java"]},
            missing_fields=["schoolOrgId", "termId", "title", "description",
                            "deadline", "required.dateRange"],
            requires_confirmation=True,
        )
    elif case == "question":
        result.update(answer="Hạn nộp là 14/05/2027.",
                      sources=[{"document_id": "DEMO-001", "version": "synthetic-v1", "page": 2}])
    elif case == "absent":
        result.update(status="insufficient_context", answer="Tài liệu chưa nêu người duyệt.")
    else:
        raise ValueError("Unknown fixture")
    return 200, result


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def send_json(self, code, data):
        body = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path not in ("/health", "/ready"):
            return self.send_error(404)
        self.send_json(200, {"status": "ready" if self.path == "/ready" else "ok",
                             "model_version": VERSION})

    def do_POST(self):
        if self.path != ROUTE:
            return self.send_error(404)
        if self.headers.get("X-AI-Token") != "demo-only":
            return self.send_json(*answer("auth", None))
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if not 0 < size <= 16384 or self.headers.get_content_type() != "application/json":
                raise ValueError("Invalid request")
            payload = json.loads(self.rfile.read(size).decode("utf-8-sig"))
        except (ValueError, RecursionError):
            return self.send_json(*answer("invalid", None))
        for case, fixture in EXAMPLES.items():
            if payload == fixture:
                return self.send_json(*answer(case, fixture["request_id"]))
        self.send_json(*answer("invalid", None))


if __name__ == "__main__":
    with HTTPServer(("127.0.0.1", 18093), Handler) as server:
        print("Mock G0 http://127.0.0.1:18093 • Ctrl+C để dừng")
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
