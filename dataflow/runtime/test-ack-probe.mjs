import assert from 'node:assert/strict';
import { once } from 'node:events';
import { request } from 'node:http';
import { gunzipSync } from 'node:zlib';
import { startAckProbe } from './ack-probe.mjs';

function probe(port, path, method = 'POST') {
    return new Promise((resolve, reject) => {
        const req = request({ host: '127.0.0.1', port, path, method, agent: false, timeout: 5000 }, res => {
            const received = [];
            res.on('data', chunk => received.push(chunk));
            res.on('error', reject);
            res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, bytes: Buffer.concat(received) }));
        });
        req.on('timeout', () => req.destroy(new Error('Probe timed out')));
        req.on('error', reject);
        req.end();
    });
}

const server = await startAckProbe();
const { address, port } = server.address();
try {
    assert.equal(address, '127.0.0.1');
    const exact = await probe(port, '/g1b-ack/4096');
    const oversize = await probe(port, '/g1b-ack/4097');
    assert.equal(exact.status, 200);
    assert.equal(oversize.status, 200);
    assert.equal(exact.headers['x-dataflow-synthetic'], 'ack-probe');
    assert.equal(exact.headers['content-type'], 'application/json; charset=utf-8');
    assert.equal(exact.bytes.length, 4096);
    assert.equal(oversize.bytes.length, 4097);
    assert.deepEqual(oversize.bytes.subarray(0, 4096), exact.bytes);
    assert.deepEqual(JSON.parse(exact.bytes.toString('utf8')), { synthetic: true });
    assert.throws(() => JSON.parse(oversize.bytes.toString('utf8')), SyntaxError);
    const unicode = await probe(port, '/g1b-ack/unicode');
    assert.equal(unicode.status, 200);
    assert.ok(unicode.bytes.length > unicode.bytes.toString('utf8').length);
    const wrongType = await probe(port, '/g1b-ack/wrong-media');
    assert.equal(wrongType.status, 200);
    assert.equal(wrongType.headers['content-type'], 'text/plain');
    const gzip = await probe(port, '/g1b-ack/gzip');
    assert.equal(gzip.status, 200);
    assert.equal(gzip.headers['content-encoding'], 'gzip');
    assert.deepEqual(gunzipSync(gzip.bytes), exact.bytes);
    assert.equal((await probe(port, '/g1b-ack/4096', 'GET')).status, 405);
    assert.equal((await probe(port, '/not-a-probe')).status, 404);
    console.log(JSON.stringify({ status: 'SYNTHETIC_VERIFIED', address, port,
        cases: ['4096', '4097 with same JSON prefix', 'UTF-8', 'wrong media', 'gzip', 'method rejected', 'unknown path rejected'] }));
} finally {
    const closed = once(server, 'close');
    server.close();
    await closed;
    assert.equal(server.listening, false);
    console.log('ACK_PROBE_SOCKET_CLOSED');
}
