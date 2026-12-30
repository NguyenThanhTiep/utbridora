import { once } from 'node:events';
import { createServer } from 'node:http';
import { gzipSync } from 'node:zlib';

const mediaType = 'application/json; charset=utf-8';
const marker = '{"synthetic":true}';
const maxAck = Buffer.from(marker.padEnd(4096, ' '), 'ascii');

const fixtures = new Map([
    ['/g1b-ack/4096', { body: maxAck, contentType: mediaType }],
    ['/g1b-ack/4097', { body: Buffer.concat([maxAck, Buffer.from('!')]), contentType: mediaType }],
    ['/g1b-ack/unicode', { body: Buffer.from('{"synthetic":true,"text":"á"}', 'utf8'), contentType: mediaType }],
    ['/g1b-ack/wrong-media', { body: Buffer.from(marker), contentType: 'text/plain' }],
    ['/g1b-ack/gzip', { body: gzipSync(maxAck), contentType: mediaType, encoding: 'gzip' }]
]);

export async function startAckProbe() {
    const server = createServer({ requestTimeout: 5000, headersTimeout: 5000 }, (request, response) => {
        response.setHeader('Connection', 'close');
        if (request.method !== 'POST') {
            response.writeHead(405, { Allow: 'POST' }).end();
            return;
        }
        if (request.headers['transfer-encoding'] || Number(request.headers['content-length'] ?? 0) !== 0) {
            response.writeHead(400).end();
            return;
        }
        const fixture = fixtures.get(request.url);
        if (!fixture) {
            response.writeHead(404).end();
            return;
        }
        response.setHeader('Content-Type', fixture.contentType);
        response.setHeader('Content-Length', fixture.body.length);
        response.setHeader('X-DataFlow-Synthetic', 'ack-probe');
        if (fixture.encoding) response.setHeader('Content-Encoding', fixture.encoding);
        response.writeHead(200).end(fixture.body);
    });
    server.listen({ host: '127.0.0.1', port: 0, exclusive: true });
    await once(server, 'listening');
    return server;
}
