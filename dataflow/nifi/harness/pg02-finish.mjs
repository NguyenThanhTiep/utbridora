import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { driver } from './pg02-test-driver.mjs';

const GiB = 1073741824;
const read = (dir, name) => JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8'));

function filesUnder(root, excluded = new Set()) {
  const result = [];
  function visit(dir) {
    for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
      if (item.isSymbolicLink()) throw new Error('Unexpected evidence symlink: ' + item.name);
      const file = path.join(dir, item.name);
      if (item.isDirectory()) { if (!excluded.has(item.name)) visit(file); }
      else if (item.isFile()) result.push(file);
    }
  }
  visit(root);
  return result;
}

function scanLive(ctx) {
  let memoryActorRedactions = 0;
  const seen = new WeakSet(), stack = [ctx.evidence];
  while (stack.length) {
    const object = stack.pop();
    if (!object || typeof object !== 'object' || seen.has(object)) continue;
    seen.add(object);
    for (const [key, value] of Object.entries(object)) {
      if (typeof value === 'string' && value.includes(ctx.secrets.user)) {
        object[key] = value.split(ctx.secrets.user).join('SYNTHETIC_OPERATOR');
        memoryActorRedactions++;
      } else if (value && typeof value === 'object') stack.push(value);
    }
  }
  ctx.persist();
  const excluded = new Set(['state', 'content_repository', 'flowfile_repository', 'provenance_repository']);
  const files = filesUnder(ctx.dir, excluded);
  for (const name of fs.readdirSync(ctx.home)) if (/^pg02-/.test(name) || name === 'runtime.mjs') files.push(path.join(ctx.home, name));
  files.push(path.join(ctx.root, 'dataflow/nifi/README.md'));
  const reportRoot = path.join(ctx.root, 'dataflow/docs/04-implementation-evidence/G3B.2A');
  if (fs.existsSync(reportRoot)) files.push(...filesUnder(reportRoot));
  const redactions = [], findings = [];
  const needles = Object.entries(ctx.secrets).filter(([name]) => name !== 'user').flatMap(([name, value]) =>
    [value, value.slice(0, 16), value.slice(-16)].flatMap(text => ['utf8', 'utf16le'].map(encoding => ({ name, encoding, bytes: Buffer.from(text, encoding) }))));
  let scannedBytes = 0;
  for (const file of [...new Set(files)]) {
    let bytes = fs.readFileSync(file);
    // Only the synthetic operator name is anonymized. Never mask a key/password finding.
    if (bytes.includes(Buffer.from(ctx.secrets.user))) {
      const before = ctx.hash(bytes);
      bytes = Buffer.from(bytes.toString('utf8').split(ctx.secrets.user).join('SYNTHETIC_OPERATOR'));
      fs.writeFileSync(file, bytes);
      redactions.push({ path: path.relative(ctx.root, file).replaceAll('\\', '/'), beforeSha256: before, sha256: ctx.hash(bytes), kind: 'SYNTHETIC_ACTOR_ONLY' });
    }
    scannedBytes += bytes.length;
    for (const n of needles) if (bytes.includes(n.bytes)) findings.push({ path: path.relative(ctx.root, file), kind: n.name, encoding: n.encoding });
    for (let offset = 0; offset < bytes.length; offset += 65536) {
      const text = bytes.subarray(Math.max(0, offset - 1024), offset + 65536).toString('utf8');
      if (/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/.test(text)) findings.push({ path: path.relative(ctx.root, file), kind: 'JWT_PATTERN' });
      if (/-----BEGIN (?:[A-Z]+ )?PRIVATE KEY-----\r?\n/.test(text)) findings.push({ path: path.relative(ctx.root, file), kind: 'PRIVATE_KEY_PATTERN' });
    }
  }
  const result = { at: new Date().toISOString(), status: findings.length ? 'FAIL' : 'PASS_LIVE_EXACT_SECRET_AND_PATTERN_SCAN',
    files: new Set(files).size, scannedBytes, findings, actorRedactions: redactions, memoryActorRedactions,
    exactValuesAnd16CharacterFragments: true, encodings: ['UTF8', 'UTF16LE'],
    excluded: [...excluded], excludedReason: 'Private NiFi repositories retained; not a decrypted repository forensic scan',
    protectedOrOldCredentialReads: 0 };
  const prior = path.join(ctx.dir, 'pg02-live-scan.json');
  if (fs.existsSync(prior)) {
    const old = read(ctx.dir, 'pg02-live-scan.json');
    result.previousScans = [...(old.previousScans ?? []), { at: old.at, status: old.status, files: old.files, actorRedactions: old.actorRedactions }];
  }
  ctx.save('pg02-live-scan.json', result);
  assert.equal(findings.length, 0, 'Credential scan has findings; do not publish');
  return { status: result.status, files: result.files, scannedBytes, actorRedactions: redactions.length };
}

export async function run(ctx, action = {}) {
  assert(ctx.pg02Mode);
  if (action.scanOnly) return scanLive(ctx);
  const z = driver(ctx), baseline = read(ctx.dir, 'source-baseline.json');
  await z.stop();
  const fixtures = read(ctx.dir, 'fixture-data/pg02-cases.json');
  const history = read(ctx.dir, 'pg02-http-results.json');
  const vectorInventory = read(ctx.dir, 'pg02-component-inventory.json');
  const componentHistory = read(ctx.dir, 'pg02-component-results.json');
  const http = fixtures.map(c => {
    const r = history.findLast(r => r.name === c.name && r.inputHash === c.bodyHash && r.status === 'PASS');
    assert(r, 'Missing canonical HTTP proof ' + c.name);
    assert.equal(r.actualAttempts, c.expectedAttempts);
    assert.equal(r.actualTerminal, c.expectedTerminal);
    assert.equal(r.inputHash, r.terminalHash);
    return r;
  });
  const components = vectorInventory.map(c => {
    const r = componentHistory.findLast(r => r.name === c.name && r.status === 'PASS');
    assert(r, 'Missing component proof ' + c.name);
    assert.equal(r.actualTerminal, c.expectedTerminal);
    assert.equal(r.actualAttempts, c.expectedAttempts);
    assert.equal(r.inputHash, r.terminalHash);
    assert(r.seedAttributeEqualityVerified, 'Component input attributes not proven exact: ' + c.name);
    return r;
  });
  assert.equal(fixtures.length, 94);
  assert.equal(vectorInventory.length, 152);
  assert.equal(new Set(http.map(r => r.name)).size, 94);
  assert.equal(new Set(components.map(r => r.name)).size, 152);
  const events = await z.observations(), units = new Map();
  for (const e of events) {
    const key = JSON.stringify([e.mode, e.runId, e.idempotencyKey]);
    if (!units.has(key)) units.set(key, []);
    units.get(key).push(e);
    assert(e.authorizedSynthetic && e.headersMatch && e.requestMatches, 'Synthetic wire binding/auth mismatch');
  }
  for (const [key, requests] of units) assert(requests.length <= 3, 'Budget exceeded for logical unit ' + key);
  const retained = [...http, ...components].filter(r => r.retained).map(r => ({ name: r.name, ...r.retained }));
  const control = read(ctx.dir, 'pg02-exhausted-marker-control.json');
  retained.push({ name: 'CONTROL/014-exhausted-marker', ...control.retained });
  const retentionProof = [];
  for (const row of retained) {
    ctx.ensure();
    const found = await z.a.snapshot(row.connection);
    assert.equal(found.length, 1, 'Retained error count ' + row.name);
    assert.equal(found[0].uuid, row.uuid, 'Retained error identity ' + row.name);
    const content = await z.a.content(row.connection, row.uuid);
    assert.equal(ctx.hash(content), row.hash, 'Retained error bytes ' + row.name);
    retentionProof.push({ ...row, retainedNow: true });
    if (retentionProof.length % 25 === 0) console.log('PG02 retained errors verified ' + retentionProof.length);
  }
  ctx.save('pg02-final-retention-proof.json', retentionProof);
  const production = [];
  for (const [key, id] of Object.entries(z.p)) {
    const e = await z.a.view(id);
    assert.equal(e.component.state, 'STOPPED');
    assert.equal(e.component.validationStatus, 'VALID');
    assert.equal(e.status.aggregateSnapshot.activeThreadCount, 0);
    const properties = { ...e.component.config.properties };
    // The descriptor proof retains sensitivity. The runtime credential is not exported.
    delete properties.Authorization;
    production.push({ key, id, name: e.component.name, type: e.component.type, bundle: e.component.bundle,
      state: e.component.state, validation: e.component.validationStatus, bulletins: e.bulletins,
      properties, authorizationSensitive: e.component.config.descriptors.Authorization?.sensitive });
  }
  ctx.save('pg02-final-configuration-proof.json', production);
  const queues = await z.assertDrained();
  for (const [name, id] of Object.entries(z.L)) {
    if (!name.endsWith('-HARNESS') && !name.startsWith('H-')) continue;
    const e = await ctx.request('/connections/' + id), q = e.status.aggregateSnapshot;
    assert.equal(Number(q.flowFilesQueued), 0, 'Unexpected non-retained queue ' + name);
    queues.push({ name, id, objects: Number(q.flowFilesQueued), bytes: Number(q.bytesQueued) });
  }
  const changed = [];
  const allowed = new Set(['dataflow/nifi/harness/runtime.mjs', 'dataflow/nifi/README.md']);
  for (const f of baseline.files) {
    const sha256 = ctx.hash(fs.readFileSync(path.join(ctx.root, f.path)));
    if (sha256 !== f.sha256) { assert(allowed.has(f.path), 'Inherited source changed: ' + f.path); changed.push({ path: f.path, beforeSha256: f.sha256, sha256 }); }
  }
  for (const f of baseline.referenceDocs) assert.equal(ctx.hash(fs.readFileSync(path.join(ctx.root, f.path))), f.sha256, 'Reference baseline changed');
  assert.equal(ctx.hash(fs.readFileSync(path.join(ctx.root, 'dataflow/nifi/core-flow.json'))), baseline.priorCoreSha256);
  const exported = read(ctx.dir, 'pg02-export-import-verification.json');
  assert.equal(exported.status, 'PASS_SUPPORTED_STOPPED_IMPORT_ROUNDTRIP');
  const provenance = read(ctx.dir, 'pg02-provenance-summary.json');
  assert.equal(provenance.status, 'PASS_NATIVE_ORIGINAL_PROVENANCE');
  const resources = ctx.evidence.resources, host = ctx.evidence.host, helper = ctx.evidence.helperObservations;
  assert(!ctx.evidence.guard && !ctx.evidence.error);
  const helperMax = Math.max(...helper.map(r => r.budgetBytes));
  const reserve = host.at(-1).total * .2;
  const resourceSummary = { totalBytes: host.at(-1).total, reserveBytes: reserve,
    initialThresholdBytes: ctx.evidence.beforeStarts[0].required,
    initialThreeSamplesBytes: ctx.evidence.screens[0].samples.map(s => s.available),
    initialMonotonicGapsMs: ctx.evidence.screens[0].samples.slice(1).map(s => s.delta.monotonicMs),
    fourthSampleBytes: ctx.evidence.beforeStarts[0].available,
    minimumAvailableBytes: Math.min(...host.map(s => s.available)),
    minimumAvailableGiB: Math.min(...host.map(s => s.available)) / GiB,
    helperMaximumBudgetBytes: helperMax,
    retrospectiveThresholdBytes: Math.ceil(reserve + 2 * GiB + helperMax),
    retrospectivelyAllFourExceedMaximumHelperBudget: [...ctx.evidence.screens[0].samples, ctx.evidence.beforeStarts[0]].every(s => s.available >= Math.ceil(reserve + 2 * GiB + helperMax)),
    retrospectiveCheckDoesNotReplaceInitialScreen: true,
    peakCgroupBytes: Math.max(...resources.map(r => r.peak)),
    maxCgroupMemoryEvents: Math.max(...resources.map(r => Number(r.counters.max))),
    maxSwapBytes: Math.max(...resources.map(r => r.swap)),
    oomEvents: Math.max(...resources.map(r => Number(r.counters.oom))),
    oomKills: Math.max(...resources.map(r => Number(r.counters.oom_kill))),
    samples: host.length, sampleMinimumDoesNotExcludeIntermediateSpikesOrHostPaging: true };
  assert(resourceSummary.minimumAvailableBytes >= reserve);
  assert.equal(resourceSummary.oomKills, 0);
  assert.equal(resourceSummary.maxSwapBytes, 0);
  const httpAttempts = http.reduce((n, r) => n + r.actualAttempts, 0);
  const componentAttempts = components.reduce((n, r) => n + r.actualAttempts, 0);
  const summary = { at: new Date().toISOString(), status: 'PASS_TECHNICAL_G3B2A_PENDING_CLEANUP_AND_STATIC_QA',
    httpCanonicalCases: 94, componentCanonicalCases: 152, totalCanonicalCases: 246,
    independentExhaustedMarkerControl: 1, controlsNotAddedToCanonicalCases: true,
    canonicalHttpRequests: httpAttempts, componentBridgeRequests: componentAttempts,
    allWireRequestsIncludingSetupAndRetiredGenerations: events.length,
    excludedSetupAndRetiredGenerationRequests: events.length - httpAttempts - componentAttempts,
    allLogicalUnits: units.size, maximumObservedRequestsPerLogicalUnit: Math.max(...[...units.values()].map(v => v.length)),
    no409429AutoRetry: http.filter(r => /\/status409$|\/status429$|\/429RetryAfter/.test(r.name)).map(r => ({ name: r.name, requests: r.actualAttempts })),
    retainedCanonicalErrorsAndControl: retentionProof.length, queues, resourceSummary,
    sourceBaselineFiles: baseline.files.length, changedInheritedFiles: changed,
    corePG01Unchanged: true, corePG01Sha256: baseline.priorCoreSha256,
    provenanceOriginalUuids: provenance.uniqueUuids, candidateSha256: exported.candidateSha256,
    backendMySql: 'NOT_RUN', dashboard: 'DEFERRED', T005: 'PARTIAL', T006: 'PARTIAL',
    T007Technical: 'PASS_SCOPED_G3B2A', T008Technical: 'PASS_SCOPED_G3B2A',
    fullTaskAcceptance: 'NOT_GRANTED', Gate0: 'PARTIAL', fullGateAtoE: 'NOT_RUN', nextPhaseStarted: false };
  ctx.save('pg02-final-case-ledger.json', { http: http.map(r => ({ name: r.name, uuid: r.uuid, inputHash: r.inputHash, terminalHash: r.terminalHash, actualAttempts: r.actualAttempts, actualTerminal: r.actualTerminal })), components: components.map(r => ({ name: r.name, uuid: r.uuid, inputHash: r.inputHash, terminalHash: r.terminalHash, seedAttributeEqualityVerified: r.seedAttributeEqualityVerified ?? false, actualAttempts: r.actualAttempts, actualTerminal: r.actualTerminal })) });
  ctx.save('pg02-runtime-summary.json', summary);
  const scan = scanLive(ctx);
  return { status: summary.status, cases: summary.totalCanonicalCases, retained: retentionProof.length, wireRequests: events.length, scan };
}
