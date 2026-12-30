// Offline review only. Requires an already stopped, owned G3B.2A run.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const dir = path.resolve(process.argv[2]);
assert.equal(path.dirname(dir), path.join(root, 'dataflow/runtime/target'));
assert(path.basename(dir).startsWith('g3b2a-'));
const read = name => JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8'));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const git = args => execFileSync('git', ['--no-optional-locks', ...args], { cwd: root, encoding: 'utf8', windowsHide: true });
const baseline = read('source-baseline.json'), runtime = read('run-state.json');
assert(runtime.finished && !runtime.guard && !runtime.error && !runtime.cleanupError);
assert.equal(runtime.stop.status, 'exited');
assert.equal(runtime.stop.exit, 0);
assert.equal(runtime.stop.oom, false);
assert.equal(runtime.stop.restart, 0);
assert.equal(runtime.protectedUnchanged, true);
assert.equal(runtime.listenerUnchanged, true);
assert.equal(git(['rev-parse', '--show-toplevel']).trim().replaceAll('\\', '/'), root.replaceAll('\\', '/'));
assert.equal(git(['branch', '--show-current']).trim(), baseline.branch);
assert.equal(git(['rev-parse', 'HEAD']).trim(), baseline.head);
git(['diff', '--check']);
git(['diff', '--cached', '--check']);
const status = git(['status', '--porcelain=v2', '--branch', '--untracked-files=all']);
const inheritedStatus = baseline.status.split(/\r?\n/).filter(s => s && !s.startsWith('#'));
const currentStatus = status.split(/\r?\n/).filter(s => s && !s.startsWith('#'));
for (const entry of inheritedStatus) assert(currentStatus.includes(entry), 'Inherited status entry lost: ' + entry);
const addedStatus = currentStatus.filter(s => !inheritedStatus.includes(s));
for (const entry of addedStatus) {
  assert(entry.startsWith('? '), 'Unexpected new tracked status: ' + entry);
  const file = entry.slice(2);
  assert(/^dataflow\/nifi\/harness\/pg02-[a-z0-9-]+\.(mjs|ps1|py)$/.test(file) || file === 'dataflow/nifi/pg02-flow.json' || /^dataflow\/docs\/04-implementation-evidence\/G3B\.2A\/(G3B2A_PG02_ACK_AND_RETRY_REPORT|VERIFICATION)\.md$/.test(file), 'Outside phase whitelist: ' + file);
}
const allowedChanges = new Set(['dataflow/nifi/README.md', 'dataflow/nifi/harness/runtime.mjs']);
const changed = [];
for (const f of baseline.files) {
  const bytes = fs.readFileSync(path.join(root, f.path)), hash = sha(bytes);
  if (hash !== f.sha256) {
    assert(allowedChanges.has(f.path), 'Inherited file changed outside whitelist: ' + f.path);
    changed.push({ path: f.path, action: 'MODIFY_INHERITED', beforeSha256: f.sha256, sha256: hash, bytes: bytes.length });
  }
}
for (const f of baseline.referenceDocs) assert.equal(sha(fs.readFileSync(path.join(root, f.path))), f.sha256, 'Baseline/reference doc drift: ' + f.path);
assert.equal(sha(fs.readFileSync('D:/HKDN-TTTV-UTH/AGENTS.md')), baseline.agentsSha256);
const flowPath = path.join(root, 'dataflow/nifi/pg02-flow.json');
const candidate = fs.readFileSync(path.join(dir, 'pg02-flow.candidate.json'));
assert.equal(sha(fs.readFileSync(path.join(root, 'dataflow/nifi/core-flow.json'))), baseline.priorCoreSha256);
const proof = read('pg02-export-import-verification.json');
assert.equal(proof.status, 'PASS_SUPPORTED_STOPPED_IMPORT_ROUNDTRIP');
assert.equal(sha(candidate), proof.candidateSha256);
assert.equal(read('pg02-live-scan.json').status, 'PASS_LIVE_EXACT_SECRET_AND_PATTERN_SCAN');
if (process.argv.includes('--publish')) {
  if (fs.existsSync(flowPath)) assert.equal(sha(fs.readFileSync(flowPath)), sha(candidate), 'Refuse overwriting a different PG02 artifact');
  else fs.writeFileSync(flowPath, candidate, { flag: 'wx' });
}
assert.equal(sha(fs.readFileSync(flowPath)), sha(candidate));
const flow = JSON.parse(candidate), contents = flow.flowContents;
assert.equal(contents.processors.length, 6);
assert.equal(new Set(contents.processors.map(p => p.type)).size, 4);
assert.equal(contents.controllerServices.length, 1);
assert.equal(contents.inputPorts.length, 5);
assert.equal(contents.outputPorts.length, 6);
assert.equal(contents.connections.length, proof.connections);
assert(!candidate.toString().includes('DIAGNOSTIC_'));
for (const c of Object.values(flow.parameterContexts)) for (const p of c.parameters) assert(!Object.hasOwn(p, 'value'), 'Exported parameter default: ' + p.name);
const docPaths = ['dataflow/nifi/README.md', 'dataflow/docs/04-implementation-evidence/G3B.2A/G3B2A_PG02_ACK_AND_RETRY_REPORT.md', 'dataflow/docs/04-implementation-evidence/G3B.2A/VERIFICATION.md'];
let localLinks = 0, markdownTables = 0;
const evidenceDefinitions = [];
for (const file of docPaths) {
  const absolute = path.join(root, file), text = new TextDecoder('utf-8', { fatal: true }).decode(fs.readFileSync(absolute));
  assert(!/\uFFFD|Ã¡|Ã |â€”|á»/.test(text), 'Possible encoding corruption: ' + file);
  let width, inCode = false;
  for (const line of text.split(/\r?\n/)) {
    if (/^\s*```/.test(line)) { inCode = !inCode; width = undefined; continue; }
    if (inCode) continue;
    if (!/^\s*\|/.test(line)) { width = undefined; continue; }
    const cells = line.replace(/`[^`]*`/g, '').replace(/\\\|/g, '').split('|').length - 2;
    if (width === undefined) { width = cells; markdownTables++; }
    assert.equal(cells, width, 'Markdown table width: ' + file + ' :: ' + line);
    const id = line.match(/^\|\s*(B2A-E\d+)\s*\|/)?.[1];
    if (id) evidenceDefinitions.push(id);
  }
  for (const m of text.matchAll(/\[[^\]\r\n]*\]\(([^)\r\n]+)\)/g)) {
    const url = m[1].replace(/^<|>$/g, '');
    if (/^[a-z][a-z0-9+.-]*:/i.test(url) || url.startsWith('#')) continue;
    const target = path.resolve(path.dirname(absolute), decodeURIComponent(url.split('#')[0]));
    assert(fs.existsSync(target), 'Broken local link: ' + file + ' -> ' + url);
    localLinks++;
  }
}
assert.equal(new Set(evidenceDefinitions).size, evidenceDefinitions.length, 'Duplicate evidence definitions');
const harness = path.join(root, 'dataflow/nifi/harness');
const syntax = fs.readdirSync(harness).filter(f => f.endsWith('.mjs'));
for (const file of syntax) execFileSync(process.execPath, ['--max-old-space-size=128', '--check', path.join(harness, file)], { windowsHide: true, stdio: 'pipe' });
const powershell = fs.readdirSync(harness).filter(f => f.endsWith('.ps1'));
const psCode = '$ErrorActionPreference="Stop"; $files=Get-ChildItem -LiteralPath "dataflow/nifi/harness" -Filter "*.ps1" -File; foreach($file in $files){$tokens=$null;$parseErrors=$null;[System.Management.Automation.Language.Parser]::ParseFile($file.FullName,[ref]$tokens,[ref]$parseErrors)|Out-Null;if($parseErrors.Count -gt 0){throw ($file.Name+": "+($parseErrors|Out-String))}}; Write-Output $files.Count';
assert.equal(Number(execFileSync('powershell.exe', ['-NoProfile', '-Command', psCode], { cwd: root, encoding: 'utf8', windowsHide: true }).trim()), powershell.length);
assert.equal(read('pg02-python-syntax.json').status, 'PASS_AST_PARSE_ONLY');
assert.equal(read('pg02-import-stable-validation.json').status, 'PASS_STOPPED_STABLE_FAIL_CLOSED_IMPORT');
const newPaths = addedStatus.map(s => s.slice(2));
if (!newPaths.includes('dataflow/nifi/pg02-flow.json')) newPaths.push('dataflow/nifi/pg02-flow.json');
for (const file of newPaths) {
  const bytes = fs.readFileSync(path.join(root, file));
  new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  changed.push({ path: file, action: 'CREATE', bytes: bytes.length, sha256: sha(bytes) });
}
const summary = read('pg02-runtime-summary.json');
assert.equal(summary.totalCanonicalCases, 246);
const ledger = read('pg02-final-case-ledger.json');
assert.equal(new Set([...ledger.http, ...ledger.components].map(r => r.name)).size, 246);
const result = { at: new Date().toISOString(), status: 'PASS_STATIC_AND_RUNTIME_SCOPED_G3B2A',
  branch: baseline.branch, head: baseline.head, baselineFiles: baseline.files.length,
  unchangedInherited: baseline.files.length - changed.filter(x => x.action === 'MODIFY_INHERITED').length,
  changedFiles: changed, unauthorizedChanges: 0, inheritedStatusEntries: inheritedStatus.length,
  newStatusEntries: newPaths.length, gitDiffCheck: 'PASS', gitCachedDiffCheck: 'PASS', utf8: 'PASS',
  markdownFiles: docPaths.length, markdownTables, evidenceIds: evidenceDefinitions.length, localLinks, brokenLinks: 0, mjsSyntaxFiles: syntax.length,
  powershellSyntaxFiles: powershell.length, pythonSyntax: 'PASS_AST_PARSE_ONLY', stableStoppedImport: 'PASS', publishedSha256: sha(candidate), PG01Unchanged: true,
  httpCases: 94, componentCases: 152, canonicalCases: 246, controlsSeparate: 1,
  ownedExit: runtime.stop.exit, ownedOom: runtime.stop.oom, ownedRestart: runtime.stop.restart,
  protectedContainers: runtime.protectedBefore.length, protectedMetadataUnchanged: runtime.protectedUnchanged,
  passive8080Unchanged: runtime.listenerUnchanged, helperCleanup: 'SUPERVISOR_FINISHED',
  T005: 'PARTIAL', T006: 'PARTIAL', T007Technical: 'PASS_SCOPED_G3B2A', T008Technical: 'PASS_SCOPED_G3B2A',
  fullTasks: 'PARTIAL_PENDING_G3B2B_AND_2C', Gate0: 'PARTIAL', fullGateAtoE: 'NOT_RUN',
  backendMySql: 'NOT_RUN', nextPhaseStarted: false,
  limits: ['Synthetic endpoints, opaque request bodies; no backend/SQL commit proof', 'No combined PG01+PG02 runtime or full GateA-E', 'Private retained repositories not decrypted/scanned', 'Sampled resources cannot exclude unsampled spikes or host paging'] };
fs.writeFileSync(path.join(dir, 'pg02-final-qa.json'), JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify({ status: result.status, filesChanged: changed.length, localLinks, nodeSyntax: syntax.length, powershellSyntax: powershell.length, publishedSha256: result.publishedSha256 }));
