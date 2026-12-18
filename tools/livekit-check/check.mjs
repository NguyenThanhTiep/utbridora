import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { randomBytes, randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { template, loadConfig, service, Probe, authorizeMutation, safeProviderFailure } from './lib.mjs';

const args = process.argv.slice(2);
function option(name, fallback) { const i = args.indexOf(name); return i < 0 ? fallback : args[i + 1]; }
const modes = ['--init-config', '--check-cloud', '--serve'].filter(x => args.includes(x));
if (modes.length > 1) throw new Error('Choose one mode');
const configPath = resolve(option('--config', fileURLToPath(new URL('../../../../../.local-data/workspace-upgrade-20261204/livekit.env.private', import.meta.url))));
const reportPath = option('--report', null);
async function report(data) {
  if (reportPath) { await mkdir(dirname(resolve(reportPath)), { recursive: true }); await writeFile(reportPath, JSON.stringify(data, null, 2) + '\n'); }
  console.log(JSON.stringify(data)); // Only caller-built metadata, never provider errors/config/JWTs.
}
if (args.includes('--init-config')) {
  await mkdir(dirname(configPath), { recursive: true });
  try { await writeFile(configPath, template, { flag: 'wx' }); console.log('Private template created: ' + configPath); }
  catch (e) { if (e.code !== 'EEXIST') throw e; console.log('Existing private config preserved.'); }
} else {
  let configuration;
  try { configuration = await loadConfig(configPath); }
  catch { configuration = { result: { ready: false, code: 'CONFIG_UNREADABLE_OR_INVALID' } }; }
  if (!configuration.result.ready) {
    await report({ status: configuration.result.code, ...configuration.result, providerChecked: false, twoParticipantCallVerified: false });
    process.exitCode = 2;
  } else if (args.includes('--check-cloud')) {
    try {
      // Exact random filter; no enumeration or printing of existing user rooms.
      await service(configuration.values).listRooms(['utb-preflight-' + randomUUID()]);
      await report({ status: 'CLOUD_CREDENTIALS_ACCEPTED_NOT_CALL_ACCEPTANCE', providerChecked: true, roomCreated: false, twoParticipantCallVerified: false });
    } catch (error) {
      await report({ status: 'CLOUD_CHECK_FAILED', ...safeProviderFailure(error), providerChecked: true, twoParticipantCallVerified: false }); process.exitCode = 1;
    }
  } else if (args.includes('--serve')) {
    const probe = new Probe(configuration.values);
    const csrf = randomBytes(32).toString('hex');
    const host = '127.0.0.1:8788', origin = 'http://' + host;
    const files = { '/': ['index.html', 'text/html; charset=utf-8'], '/app.js': ['app.js', 'text/javascript; charset=utf-8'],
      '/sdk.js': ['node_modules/livekit-client/dist/livekit-client.umd.js', 'text/javascript; charset=utf-8'] };
    let shuttingDown = false, timer;
    async function persist() { if (reportPath) { await mkdir(dirname(resolve(reportPath)), { recursive: true }); await writeFile(reportPath, JSON.stringify(probe.report(), null, 2) + '\n'); } }
    async function shutdown() {
      if (shuttingDown) return; shuttingDown = true; clearTimeout(timer);
      try { await probe.end(); } catch { probe.observations.cleanupConfirmed = false; }
      await persist(); server.close(); server.closeAllConnections();
      console.log(probe.observations.cleanupConfirmed ? 'Probe stopped; cleanup confirmed.' : 'Probe stopped; provider cleanup pending.');
      if (!probe.observations.cleanupConfirmed) process.exitCode = 1;
    }
    const server = createServer(async (req, res) => {
      res.setHeader('Cache-Control', 'no-store'); res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Referrer-Policy', 'no-referrer');
      res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self' " + configuration.values.LIVEKIT_URL + "; media-src 'self' blob:; worker-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
      function json(code, value) { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(value)); }
      if (req.headers.host !== host) return json(403, { code: 'HOST_DENIED' });
      if (req.method === 'GET' && Object.hasOwn(files, req.url)) {
        const [filename, type] = files[req.url];
        let body = await readFile(new URL(filename, import.meta.url));
        if (req.url === '/') body = body.toString('utf8').replace('__CSRF__', csrf);
        res.writeHead(200, { 'Content-Type': type }); return res.end(body);
      }
      if (req.method !== 'POST' || !authorizeMutation(req.headers, host, csrf)) return json(403, { code: 'REQUEST_DENIED' });
      let body = '';
      for await (const part of req) { body += part.toString(); if (body.length > 1024) return json(413, { code: 'TOO_LARGE' }); }
      try {
        const input = JSON.parse(body || '{}');
        if (req.url === '/join') return json(200, await probe.join(input.role));
        if (req.url === '/status') { const result = await probe.status(); await persist(); return json(200, result); }
        if (req.url === '/remove-attendee') { const result = await probe.removeAttendee(); await persist(); return json(200, result); }
        if (req.url === '/end') { const result = await probe.end(); await persist(); return json(200, result); }
        json(404, { code: 'NOT_FOUND' });
      } catch { await persist(); json(503, { code: 'PROBE_OPERATION_FAILED', detail: 'See safe diagnostic status; provider error text and credentials are not logged.' }); }
    });
    server.on('error', () => { console.log('Local probe server unavailable.'); process.exitCode = 1; clearTimeout(timer); });
    server.listen(8788, '127.0.0.1', () => console.log('Local diagnostic: ' + origin + ' (10 minute maximum; not application acceptance)'));
    timer = setTimeout(shutdown, 600_000);
    process.once('SIGINT', shutdown); process.once('SIGTERM', shutdown);
  } else {
    await report({ status: configuration.result.code, providerChecked: false, twoParticipantCallVerified: false });
  }
}
