"""Sandbox-only one-loopback HTTP wrapper for previously reviewed v0.2 trial.
No outgoing connections; fixed scenario authority from process args, not JSON.
"""
import sys,argparse,json,hmac
from pathlib import Path
from http.server import BaseHTTPRequestHandler,HTTPServer
p=argparse.ArgumentParser()
p.add_argument('--contract-dir',required=True);p.add_argument('--scenario',required=True)
p.add_argument('--conversation',required=True)
args=p.parse_args()
sys.path.insert(0,args.contract_dir)
from wire_trial import run,SCENARIOS
if args.scenario not in SCENARIOS: raise SystemExit("unknown scenario")
_,grants=SCENARIOS[args.scenario]
class Handler(BaseHTTPRequestHandler):
 def log_message(self,*_):pass
 def do_POST(self):
  if self.path!='/internal/v1/chat':self.send_error(404);return
  if not hmac.compare_digest(self.headers.get('X-AI-Token',''),'trial-local-token'):
   self.send_error(401);return
  try:
   n=int(self.headers.get('Content-Length','0'))
   if n<1 or n>50000:raise ValueError()
   doc=json.loads(self.rfile.read(n))
   if doc.get("history") != []:raise ValueError("unexpected stale history")
   out=run(doc,grants,args.conversation)
   body=json.dumps(out['body'],ensure_ascii=False).encode()
   self.send_response(out['http_status']);self.send_header('Content-Type','application/json; charset=utf-8');self.send_header('Content-Length',str(len(body)));self.end_headers();self.wfile.write(body)
   print('REQUEST '+str(out['http_status']),flush=True)
  except (ValueError,KeyError,TypeError):
   self.send_error(422)
with HTTPServer(('127.0.0.1',0),Handler) as server:
 server.timeout=30
 print('PORT '+str(server.server_port),flush=True)
 server.handle_request()
