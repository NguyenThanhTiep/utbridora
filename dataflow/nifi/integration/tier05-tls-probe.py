"""Unauthenticated probe of the private bridge; never target another port/host."""
import hashlib
import http.client
import json
import re
import ssl
import sys

if __name__ == '__main__':
    try:
        if len(sys.argv) != 2 or not re.fullmatch(r'/dataflow/tls/g3b2b-fix02-[A-Za-z0-9-]+\.pem', sys.argv[1]):
            raise ValueError('UNOWNED_TRUST_ANCHOR')
        context = ssl.create_default_context(cafile=sys.argv[1])
        context.minimum_version = ssl.TLSVersion.TLSv1_2
        peer = http.client.HTTPSConnection('localhost', 18745, context=context, timeout=8)
        peer.connect()
        fingerprint = hashlib.sha256(peer.sock.getpeercert(binary_form=True)).hexdigest()
        version = peer.sock.version()
        peer.request('POST', '/internal/v1/raw-files:prepare', b'', {'Content-Type': 'application/octet-stream'})
        reply = peer.getresponse()
        reply.read(65536)
        print(json.dumps({'status': reply.status, 'tls': version, 'peerCertSha256': fingerprint, 'credentialSent': False}))
        peer.close()
    except (OSError, ValueError, ssl.SSLError, http.client.HTTPException):
        sys.stderr.write('OWNED_TLS_PROBE_FAILED\n')
        sys.exit(1)
