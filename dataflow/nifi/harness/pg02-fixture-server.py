"""Private synthetic ACK transport. No database, receipt persistence or authority proof."""
import base64, hashlib, hmac, json, os, signal, ssl, time
from pathlib import Path
from http.server import BaseHTTPRequestHandler, HTTPServer

key=Path('/run/df-secrets/service-key').read_text()
def load_cases():
    data=json.loads(Path('/dataflow/fixture-data/pg02-cases.json').read_text(encoding='utf-8'))
    bridge=Path('/dataflow/fixture-data/pg02-bridge-cases.json')
    if bridge.exists():data+=json.loads(bridge.read_text(encoding='utf-8'))
    return {c['correlation']:c for c in data}
cases=load_cases()
event_path=Path('/tmp/pg02-events.json')
events=json.loads(event_path.read_text(encoding='utf-8')) if event_path.exists() else []
def save(): Path('/tmp/pg02-events.json').write_text(json.dumps(events,indent=2),encoding='utf-8')
class Handler(BaseHTTPRequestHandler):
    protocol_version='HTTP/1.1'
    def log_message(self,*_): pass
    def do_GET(self):
        body=b'{"synthetic":true,"ready":true}'
        self.send_response(200 if self.path=='/ready' else 404);self.send_header('Content-Length',str(len(body)));self.send_header('Connection','close');self.end_headers();self.wfile.write(body)
    def do_POST(self):
        length=int(self.headers.get('Content-Length','0'))
        if length<0 or length>2**21: self.send_error(413);return
        body=self.rfile.read(length);cid=self.headers.get('X-Correlation-Id');case=cases.get(cid)
        if not case: self.send_error(400);return
        headers_ok=all(self.headers.get(k)==v for k,v in case['expectedHeaders'].items())
        headers_ok=headers_ok and (case['stage']!='MANIFEST' or self.headers.get('X-Chunk-Seq') is None)
        auth=hmac.compare_digest(self.headers.get('Authorization',''),'Bearer '+key)
        identity=self.path=='/synthetic/ingest' and auth and headers_ok and hashlib.sha256(body).hexdigest()==case['bodyHash']
        ordinal=sum(e['correlation']==cid for e in events)
        spec=case['responses'][min(ordinal,len(case['responses'])-1)]
        response=base64.b64decode(spec['bodyBase64'])
        event={'at':time.time(),'correlation':cid,'case':case['name'],'attempt':ordinal+1,'status':spec['status'],'requestHash':hashlib.sha256(body).hexdigest(),'requestBytes':len(body),'responseBytes':len(response),'responseSha256':hashlib.sha256(response).hexdigest(),'authorizedSynthetic':auth,'headersMatch':headers_ok,'requestMatches':identity,'mode':self.headers.get('X-Delivery-Mode'),'runId':self.headers.get('X-Run-Id'),'idempotencyKey':self.headers.get('Idempotency-Key'),'chunkSeq':self.headers.get('X-Chunk-Seq'),'acceptEncoding':self.headers.get('Accept-Encoding'),'boundary':'SYNTHETIC_NO_SQL','responseMode':spec.get('framing','length'),'disconnect':spec.get('disconnect',False),'delaySeconds':spec.get('delaySeconds',0)}
        events.append(event);save()
        if not identity: self.send_error(400);return
        if spec.get('disconnect'): self.close_connection=True;self.connection.close();return
        time.sleep(spec.get('delaySeconds',0))
        try:
            self.send_response(spec['status'])
            if spec.get('contentType') is not None:self.send_header(spec.get('contentTypeName','Content-Type'),spec['contentType'])
            if spec.get('encoding'):self.send_header('Content-Encoding',spec['encoding'])
            if spec.get('location'):self.send_header('Location',spec['location'])
            if spec.get('retryAfter') is not None:self.send_header('Retry-After',spec['retryAfter'])
            if spec.get('framing')=='chunked':self.send_header('Transfer-Encoding','chunked')
            elif spec.get('framing')!='close':self.send_header('Content-Length',str(len(response)) if spec['status']!=204 else '0')
            self.send_header('Connection','close');self.end_headers()
            if spec['status']!=204:
                if spec.get('framing')=='chunked':
                    for i in range(0,len(response),113):
                        part=response[i:i+113];self.wfile.write(format(len(part),'x').encode()+b'\r\n'+part+b'\r\n')
                    self.wfile.write(b'0\r\n\r\n')
                else:self.wfile.write(response)
        except (BrokenPipeError,ConnectionResetError,ssl.SSLError):pass
        self.close_connection=True

server=HTTPServer(('127.0.0.1',18743),Handler);context=ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER);context.minimum_version=ssl.TLSVersion.TLSv1_2
context.load_cert_chain('/tmp/g3b1-public.pem','/run/df-secrets/fixture-key.pem');server.socket=context.wrap_socket(server.socket,server_side=True)
Path('/tmp/g3b1-fixture.pid').write_text(str(os.getpid()));save();signal.signal(signal.SIGTERM,lambda *_:(_ for _ in ()).throw(SystemExit(0)))
try:server.serve_forever(poll_interval=0.2)
finally:server.server_close()
