"""Byte relay only; TLS remains between the private client and owned NiFi."""
import os
import select
import socket
import sys

peer = socket.create_connection(('127.0.0.1', 8443), timeout=6)
peer.settimeout(None)
while True:
    ready, _, _ = select.select([sys.stdin.buffer, peer], [], [], 30)
    if not ready:
        break
    if sys.stdin.buffer in ready:
        data = os.read(sys.stdin.fileno(), 65536)
        if not data:
            break
        peer.sendall(data)
    if peer in ready:
        data = peer.recv(65536)
        if not data:
            break
        sys.stdout.buffer.write(data)
        sys.stdout.buffer.flush()
peer.close()
