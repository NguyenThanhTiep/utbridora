"""SYNTHETIC API-009 boundary. No database, receipts or business authorization."""
import hashlib
import hmac
import json
import os
import re
import signal
import ssl
import time
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

key = Path('/run/df-secrets/service-key').read_text()
event_file = Path('/tmp/g3b1-fixture-events.json')
events = json.loads(event_file.read_text(encoding='utf-8')) if event_file.is_file() else []

class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_POST(self):
        status, headers, body = 404, {}, b'{}'
        generation = self.headers.get('X-File-Generation', '')
        length = int(self.headers.get('Content-Length', '0'))
        if length < 0 or length > 3 * 1024 * 1024:
            self.send_error(413)
            return
        raw = self.rfile.read(length)
        raw_hash = hashlib.sha256(raw).hexdigest()
        if not hmac.compare_digest(self.headers.get('Authorization', ''), 'Bearer ' + key):
            status = 401
        elif self.path == '/internal/v1/raw-files:prepare' and re.fullmatch(r'[0-9a-f-]{36}', generation):
            fixture_path = Path('/dataflow/fixture-data') / (generation + '.json')
            if fixture_path.is_file():
                fixture = json.loads(fixture_path.read_text(encoding='utf-8'))
                if raw_hash == fixture['rawHash']:
                    status = fixture.get('status', 201)
                    headers = fixture.get('headers', {})
                    body = json.dumps(fixture['envelopes'], ensure_ascii=False, separators=(',', ':')).encode('utf-8')
                else:
                    status = 409
        events.append({'at': time.time(), 'generation': generation, 'rawBytes': len(raw),
                       'rawHash': raw_hash, 'responseBytes': len(body), 'status': status,
                       'responseHash': hashlib.sha256(body).hexdigest(),
                       'connectionId': self.headers.get('X-Connection-Id'),
                       'correlation': self.headers.get('X-Correlation-ID'),
                       'boundary': 'SYNTHETIC_NO_SQL'})
        event_file.write_text(json.dumps(events, indent=2), encoding='utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Connection', 'close')
        for name, value in headers.items():
            self.send_header(name, value)
        self.end_headers()
        self.wfile.write(body)

server = HTTPServer(('127.0.0.1', 18743), Handler)
context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
context.minimum_version = ssl.TLSVersion.TLSv1_2
context.load_cert_chain('/tmp/g3b1-public.pem', '/run/df-secrets/fixture-key.pem')
server.socket = context.wrap_socket(server.socket, server_side=True)
Path('/tmp/g3b1-fixture.pid').write_text(str(os.getpid()))
signal.signal(signal.SIGTERM, lambda *_: (_ for _ in ()).throw(SystemExit(0)))
try:
    server.serve_forever(poll_interval=0.2)
finally:
    server.server_close()
