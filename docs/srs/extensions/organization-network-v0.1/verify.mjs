import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

// Document checks only: no writes, subprocesses, network, SQL or application execution.
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../../..');
const srsPath = path.resolve(here, '../ORGANIZATION_NETWORK_SRS_v0.1.md');
const read = file => fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
const json = name => JSON.parse(read(path.join(here, name)));
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const results = [];
function check(name, ok) {
  results.push({ name, pass: Boolean(ok) });
  if (!ok) throw new Error('Document check failed: ' + name);
}
function tableRows(text) {
  return text.split(/\r?\n/).filter(line => /^\| NET-(?:ONB|VER|PRF|DIR|CON|GOV|UX|SUB|NFR)-\d{2} \|/.test(line))
    .map(line => line.split('|').slice(1, -1).map(value => value.trim()));
}
const srs = read(srsPath);
const sourceRows = tableRows(srs);
const trace = json('TRACEABILITY.json');
const acceptance = json('ACCEPTANCE.json');
const dependencies = json('DEPENDENCIES.json');
const manifest = json('MANIFEST.json');
const ids = sourceRows.map(row => row[0]);
const traceIds = trace.requirements.map(row => row.id);
check('srs_has_64_unique_requirements', ids.length === 64 && new Set(ids).size === 64);
check('trace_has_exact_requirement_set', traceIds.length === ids.length && new Set(traceIds).size === traceIds.length && ids.every(id => traceIds.includes(id)));
check('draft_not_approval', trace.status === 'DRAFT_FOR_USER_REVIEW' && trace.userApproved === false && srs.includes('DRAFT FOR USER REVIEW'));
const designedRows = tableRows(read(path.join(here, 'ACCEPTANCE.md')));
check('acceptance_markdown_covers_exact_requirements', designedRows.length === ids.length && new Set(designedRows.map(row => row[0])).size === ids.length && designedRows.every(row => ids.includes(row[0])));
const cases = acceptance.cases;
const caseIds = cases.map(row => row.id);
check('unique_case_ids', cases.length === 128 && new Set(caseIds).size === cases.length);
check('all_designed_cases_not_run', cases.every(row => row.runtimeStatus === 'NOT_RUN' && row.evidence === null));
for (const [id, requirement, owner, basis] of sourceRows) {
  const entry = trace.requirements.find(row => row.id === id);
  check('trace_matches_srs:' + id, entry.requirement === requirement && entry.owner === owner && entry.basis === basis);
  const positive = cases.find(row => row.id === 'AT-' + id + '-P');
  const negative = cases.find(row => row.id === 'AT-' + id + '-N');
  check('positive_and_negative:' + id, positive?.requirementId === id && positive?.kind === 'POSITIVE' && negative?.requirementId === id && negative?.kind === 'NEGATIVE');
  check('trace_cases:' + id, entry.acceptanceIds.length === 2 && entry.acceptanceIds.includes(positive.id) && entry.acceptanceIds.includes(negative.id));
  const markdown = designedRows.find(row => row[0] === id);
  for (const [cell, test] of [[markdown[1], positive], [markdown[2], negative]]) {
    check('case_text:' + test.id, cell === '**' + test.id + '** — ' + test.scenario && test.scenario.includes('khi ') && test.scenario.includes('thì '));
  }
}
check('six_e2e_scenarios_not_run', acceptance.endToEndScenarios.length === 6 && new Set(acceptance.endToEndScenarios.map(row => row.id)).size === 6 && acceptance.endToEndScenarios.every(row => row.runtimeStatus === 'NOT_RUN' && row.evidence === null));
const policyIds = [...srs.matchAll(/^\| (DEC-\d{2}) \|/gm)].map(match => match[1]);
check('eleven_product_decisions_for_review', policyIds.length === 11 && new Set(policyIds).size === 11 && trace.decisions.length === 11 && trace.decisions.every(row => policyIds.includes(row.id) && row.status === 'PROPOSED'));
const oldSrs = read(path.resolve(here, '../ORGANIZATION_LIFECYCLE_SRS_v1.0.md'));
const oldIds = [...oldSrs.matchAll(/^### (ORG-\d{2}) /gm)].map(match => match[1]);
check('36_lifecycle_requirements_retained', oldIds.length === 36 && new Set(oldIds).size === 36);
for (const [relative, expected] of Object.entries(trace.baselineHashes)) {
  check('approved_baseline_unchanged:' + relative, sha(fs.readFileSync(path.join(root, relative))) === expected);
}
check('no_env_imported', dependencies.envFilesCopied === false && dependencies.importedFiles.every(file => !/(^|\/)\.env(?:\.|$)/.test(file.path)));
for (const file of dependencies.importedFiles) {
  const absolute = path.resolve(root, file.path);
  check('dependency_within_repo:' + file.path, absolute.startsWith(root + path.sep));
  check('imported_hash_unchanged:' + file.path, sha(fs.readFileSync(absolute)) === file.sha256);
}
const newMarkdown = [srsPath, path.join(here, 'README.md'), path.join(here, 'ACCEPTANCE.md'), path.join(root, 'docs/srs/README.md')];
for (const file of newMarkdown) {
  const text = read(file);
  check('utf8:' + path.relative(root, file), !text.includes('\uFFFD'));
  check('fences:' + path.relative(root, file), (text.match(/^```/gm) || []).length % 2 === 0);
  check('no_credentials:' + path.relative(root, file), !/sec_[A-Za-z0-9_-]{16,}|app_[A-Za-z0-9]{16,}|^(?:DB_PASSWORD|DB_ROOT_PASSWORD|BOOTSTRAP_ADMIN_PASSWORD|TAX_LIVE_APP_SECRET)=.+/m.test(text));
  for (const [, link] of text.matchAll(/\]\(([^)]+)\)/g)) {
    if (/^(?:https?:|mailto:|#)/.test(link)) continue;
    const target = path.resolve(path.dirname(file), link.split('#')[0]);
    check('relative_link:' + path.relative(root, file) + ':' + link, fs.existsSync(target));
  }
}
check('manifest_excludes_circular_receipts', manifest.files.every(file => !/(?:^|\/)(?:MANIFEST|VALIDATION)\.json$/.test(file.path)));
for (const file of manifest.files) {
  const bytes = fs.readFileSync(path.join(root, file.path));
  check('manifest_hash:' + file.path, sha(bytes) === file.sha256 && bytes.length === file.bytes);
}
process.stdout.write(JSON.stringify({
  status: 'DOCUMENT_CONSISTENCY_PASS',
  scope: 'Document IDs, source text, traceability, local links and hashes only',
  newRequirements: ids.length,
  inheritedLifecycleRequirements: oldIds.length,
  requirementCasesDesigned: cases.length,
  endToEndScenariosDesigned: acceptance.endToEndScenarios.length,
  proposedProductDecisions: policyIds.length,
  importedFilesVerified: dependencies.importedFiles.length,
  checksPassed: results.length,
  userApproved: false,
  applicationTestsRun: false,
  runtimeAcceptance: false,
  networkAccessed: false,
  sqlExecuted: false,
  filesWritten: false,
}, null, 2) + '\n');
