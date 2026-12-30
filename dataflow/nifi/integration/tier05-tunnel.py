"""Owned NiFi loopback18745 to parent stdio; payload stays TLS encrypted.
No network destination is accepted from a frame. The host peer alone connects18099.
"""
import base64
import json
import os
import selectors
import socket
import sys


def run():
    selector = selectors.DefaultSelector()
    listener = socket.socket()
    listener.bind(('127.0.0.1', 18745))
    listener.listen(4)
    listener.setblocking(False)
    selector.register(listener, selectors.EVENT_READ, 'accept')
    selector.register(sys.stdin.buffer, selectors.EVENT_READ, 'stdin')
    peers = {}
    counter = 0
    pending = b''

    def emit(value):
        sys.stdout.write(json.dumps(value, separators=(',', ':')) + '\n')
        sys.stdout.flush()

    def close(identity):
        peer = peers.pop(identity, None)
        if peer:
            selector.unregister(peer)
            peer.close()

    emit({'op': 'READY', 'port': 18745})
    try:
        while True:
            for key, _ in selector.select(30):
                if key.data == 'accept':
                    peer, _ = listener.accept()
                    if len(peers) >= 4:
                        peer.close()
                        continue
                    counter += 1
                    identity = str(counter)
                    peer.settimeout(5)
                    peers[identity] = peer
                    selector.register(peer, selectors.EVENT_READ, identity)
                    emit({'op': 'OPEN', 'id': identity})
                elif key.data == 'stdin':
                    incoming = os.read(sys.stdin.fileno(), 65536)
                    if not incoming:
                        return
                    pending += incoming
                    if len(pending) > 200000:
                        raise ValueError('FRAME_LIMIT')
                    while b'\n' in pending:
                        line, pending = pending.split(b'\n', 1)
                        if len(line) > 100000:
                            raise ValueError('FRAME_LIMIT')
                        frame = json.loads(line)
                        identity = frame['id']
                        if frame['op'] == 'CLOSE':
                            close(identity)
                        elif frame['op'] == 'DATA':
                            payload = base64.b64decode(frame['data'], validate=True)
                            if len(payload) > 65536:
                                raise ValueError('PAYLOAD_LIMIT')
                            if identity in peers:
                                try:
                                    peers[identity].sendall(payload)
                                except OSError:
                                    close(identity)
                        else:
                            raise ValueError('FRAME_OPERATION')
                else:
                    identity = key.data
                    try:
                        data = key.fileobj.recv(65536)
                    except OSError:
                        data = b''
                    if data:
                        emit({'op': 'DATA', 'id': identity, 'data': base64.b64encode(data).decode('ascii')})
                    else:
                        close(identity)
                        emit({'op': 'CLOSE', 'id': identity})
    finally:
        for identity in list(peers):
            close(identity)
        selector.close()
        listener.close()


if __name__ == '__main__':
    try:
        run()
    except (OSError, ValueError, KeyError):
        # Never print payload, headers, keys or credentials.
        sys.stderr.write('OWNED_TUNNEL_FAILED\n')
        sys.exit(1)
