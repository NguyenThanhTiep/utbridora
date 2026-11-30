import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

// Read-only document checks. No application execution, network, subprocesses or writes.
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../../..');
const relative = file => path.relative(root, file).replaceAll(path.sep, '/');
const packagePath = relative(here);
const status = 'APPROVED_FOR_CONTRACT_DESIGN_BY_DELEGATION';
const read = file => fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
const json = name => JSON.parse(read(path.join(here, name)));
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const results = [];
function check(name, ok) {
  results.push({ name, pass: Boolean(ok) });
  if (!ok) throw new Error('Document check failed: ' + name);
}
function localFile(file) {
  const absolute = path.resolve(root, file);
  check('path_within_repo:' + file, absolute.startsWith(root + path.sep));
  return absolute;
}
const tableRows = (text, pattern) => text.split(/\r?\n/).filter(line => pattern.test(line))
  .map(line => line.split('|').slice(1, -1).map(value => value.trim()));
const reqPattern = /^\| NET-(?:ONB|VER|PRF|DIR|CON|GOV|UX|SUB|NFR)-\d{2} \|/;
const srsPath = path.resolve(here, '../ORGANIZATION_NETWORK_SRS_v1.0.md');
const srs = read(srsPath);
const sourceRows = tableRows(srs, reqPattern);
const trace = json('TRACEABILITY.json');
const approval = json('DESIGN_APPROVAL.json');
const acceptance = json('ACCEPTANCE.json');
const dependencies = json('DEPENDENCIES.json');
const manifest = json('MANIFEST.json');
const ids = sourceRows.map(row => row[0]);
const traceIds = trace.requirements.map(row => row.id);
check('65_unique_requirements', ids.length === 65 && new Set(ids).size === 65);
check('trace_exact_requirement_set', traceIds.length === ids.length && new Set(traceIds).size === traceIds.length && ids.every(id => traceIds.includes(id)));
check('delegated_design_approval', trace.status === status && approval.status === status && srs.includes('APPROVED FOR CONTRACT DESIGN BY DELEGATION'));
check('authority_recorded_faithfully', approval.reviewer === 'Codex' && approval.authority.kind === 'USER_DELEGATION' && approval.authority.userMessage === 'tôi cho bạn thấy cái nào ok thì duyệt' && approval.authority.userDelegatedApproval === true && approval.authority.userDirectApprovalOfEachDecision === false && trace.userDelegatedApproval === true && trace.userDirectApprovalOfEachDecision === false);
check('no_runtime_or_direct_signature_claim', approval.runtimeAcceptance === false && approval.qaAcceptance === false && approval.providerLiveVerified === false && approval.deploymentAuthorizedByThisReceipt === false && approval.applicationTestsRunByThisReview === false);
check('only_g0_complete', approval.gates.G0 === 'COMPLETE_DESIGN_BY_DELEGATION' && approval.gates.G1 === 'NOT_STARTED' && approval.gates.G6 === 'NOT_RUN');
check('approval_receipt_link', trace.approvalReceipt === packagePath + '/DESIGN_APPROVAL.json');
const acceptanceMd = read(path.join(here, 'ACCEPTANCE.md'));
const designedRows = tableRows(acceptanceMd, reqPattern);
check('acceptance_markdown_exact_requirements', designedRows.length === ids.length && new Set(designedRows.map(row => row[0])).size === ids.length && designedRows.every(row => ids.includes(row[0])));
const cases = acceptance.cases;
const caseIds = cases.map(row => row.id);
check('130_unique_case_ids', cases.length === 130 && new Set(caseIds).size === cases.length);
check('all_cases_not_run', cases.every(row => row.runtimeStatus === 'NOT_RUN' && row.evidence === null));
for (const [id, requirement, owner, basis] of sourceRows) {
  const entry = trace.requirements.find(row => row.id === id);
  check('trace_matches_srs:' + id, entry.requirement === requirement && entry.owner === owner && entry.basis === basis);
  check('design_status_only:' + id, entry.status === status && entry.priority === 'MUST_IN_APPROVED_DESIGN_SCOPE' && entry.implementationStatus === 'NOT_VERIFIED_AGAINST_THIS_SRS');
  const positive = cases.find(row => row.id === 'AT-' + id + '-P');
  const negative = cases.find(row => row.id === 'AT-' + id + '-N');
  check('positive_and_negative:' + id, positive?.requirementId === id && positive?.kind === 'POSITIVE' && negative?.requirementId === id && negative?.kind === 'NEGATIVE');
  check('trace_cases:' + id, entry.acceptanceIds.length === 2 && entry.acceptanceIds.includes(positive.id) && entry.acceptanceIds.includes(negative.id));
  const markdown = designedRows.find(row => row[0] === id);
  for (const [cell, test] of [[markdown[1], positive], [markdown[2], negative]]) {
    check('case_text:' + test.id, cell === '**' + test.id + '** \u2014 ' + test.scenario && test.scenario.includes('khi ') && test.scenario.includes('thì '));
  }
}
const e2eRows = tableRows(acceptanceMd, /^\| E2E-\d{2} \|/);
check('seven_e2e_scenarios_not_run', acceptance.endToEndScenarios.length === 7 && new Set(acceptance.endToEndScenarios.map(row => row.id)).size === 7 && e2eRows.length === 7 && acceptance.endToEndScenarios.every(row => row.runtimeStatus === 'NOT_RUN' && row.evidence === null && e2eRows.some(([id, scenario, state]) => row.id === id && row.scenario === scenario && row.runtimeStatus === state)));
const policies = tableRows(srs, /^\| DEC-\d{2} \|/);
const oldTrace = JSON.parse(read(path.resolve(here, '../organization-network-v0.1/TRACEABILITY.json')));
check('eleven_approved_decisions', policies.length === 11 && new Set(policies.map(row => row[0])).size === 11 && trace.decisions.length === 11 && approval.decisions.length === 11);
for (const [id, decision] of policies) {
  const traceDecision = trace.decisions.find(row => row.id === id);
  const approved = approval.decisions.find(row => row.id === id);
  check('decision_text_and_receipt:' + id, traceDecision?.decision === decision && traceDecision.status === 'APPROVED_BY_DELEGATION' && approved && JSON.stringify(traceDecision) === JSON.stringify(approved) && approved.reason.length > 0);
  check('decision_disposition:' + id, id === 'DEC-11'
    ? traceDecision.disposition === 'APPROVED_WITH_AMENDMENT' && decision !== oldTrace.decisions.find(row => row.id === id)?.proposal
    : traceDecision.disposition === 'APPROVED_AS_DRAFTED' && decision === oldTrace.decisions.find(row => row.id === id)?.proposal);
}
check('emergency_amendment_traceable', ids.includes('NET-GOV-08') && srs.includes('### 8.6 ') && srs.includes('reviewDueAt = appliedAt + 24 giờ') && acceptance.endToEndScenarios.some(row => row.id === 'E2E-07' && row.scenario.includes('không tự mở khóa')));
const artifactSet = [relative(srsPath), packagePath + '/ACCEPTANCE.md', packagePath + '/ACCEPTANCE.json', packagePath + '/TRACEABILITY.json', packagePath + '/DEPENDENCIES.json'];
check('approval_binds_exact_design_artifacts', approval.artifacts.length === artifactSet.length && new Set(approval.artifacts.map(file => file.path)).size === artifactSet.length && artifactSet.every(file => approval.artifacts.some(bound => bound.path === file)));
for (const file of approval.artifacts) check('approved_bytes:' + file.path, sha(fs.readFileSync(localFile(file.path))) === file.sha256);
const receiptText = read(path.join(here, 'DESIGN_APPROVAL.md'));
check('markdown_receipt_binds_srs', receiptText.includes(approval.artifacts.find(file => file.path === relative(srsPath)).sha256) && receiptText.includes('65 yêu cầu') && receiptText.includes('130 ca') && receiptText.includes('7 kịch bản'));
for (const file of approval.draftPreservation.files) check('draft_preserved:' + file.path, sha(fs.readFileSync(localFile(file.path))) === file.sha256);
const catalogSnapshot = fs.readFileSync(localFile(approval.draftPreservation.catalogSnapshotPath));
check('draft_catalog_snapshot_preserved', sha(catalogSnapshot) === approval.draftPreservation.catalogSha256);
const oldManifest = JSON.parse(read(path.resolve(here, '../organization-network-v0.1/MANIFEST.json')));
for (const file of oldManifest.files) {
  const bytes = file.path === approval.draftPreservation.catalogOriginalPath ? catalogSnapshot : fs.readFileSync(localFile(file.path));
  check('historical_manifest_with_catalog_snapshot:' + file.path, sha(bytes) === file.sha256 && bytes.length === file.bytes);
}
const inherited = read(path.resolve(here, '../ORGANIZATION_LIFECYCLE_SRS_v1.0.md'));
const oldIds = [...inherited.matchAll(/^### (ORG-\d{2}) /gm)].map(match => match[1]);
check('36_lifecycle_requirements_retained', oldIds.length === 36 && new Set(oldIds).size === 36 && trace.inheritedLifecycleRequirementIds.length === 36 && oldIds.every(id => trace.inheritedLifecycleRequirementIds.includes(id)));
for (const [file, expected] of Object.entries(trace.baselineHashes)) check('approved_baseline_unchanged:' + file, sha(fs.readFileSync(localFile(file))) === expected);
check('no_env_imported', dependencies.envFilesCopied === false && dependencies.importedFiles.length === 26 && dependencies.importedFiles.every(file => !/(^|\/)\.env(?:\.|$)/.test(file.path)));
for (const file of dependencies.importedFiles) check('imported_source_unchanged:' + file.path, sha(fs.readFileSync(localFile(file.path))) === file.sha256);
const newMarkdown = [srsPath, ...['README.md', 'ACCEPTANCE.md', 'DESIGN_APPROVAL.md'].map(name => path.join(here, name)), path.join(root, 'docs/srs/README.md')];
for (const file of newMarkdown) {
  const text = read(file);
  check('utf8:' + relative(file), !text.includes('\uFFFD'));
  check('fences:' + relative(file), (text.match(/^```/gm) || []).length % 2 === 0);
  check('no_credentials:' + relative(file), !/sec_[A-Za-z0-9_-]{16,}|app_[A-Za-z0-9]{16,}|^(?:DB_PASSWORD|DB_ROOT_PASSWORD|BOOTSTRAP_ADMIN_PASSWORD|TAX_LIVE_APP_SECRET)=.+/m.test(text));
  for (const [, link] of text.matchAll(/\]\(([^)]+)\)/g)) {
    if (/^(?:https?:|mailto:|#)/.test(link)) continue;
    const target = path.resolve(path.dirname(file), link.split('#')[0]);
    check('relative_link:' + relative(file) + ':' + link, target.startsWith(root + path.sep) && fs.existsSync(target));
  }
}
const expectedManifest = [relative(srsPath), ...['README.md', 'ACCEPTANCE.md', 'ACCEPTANCE.json', 'TRACEABILITY.json', 'DEPENDENCIES.json', 'DESIGN_APPROVAL.md', 'DESIGN_APPROVAL.json', 'DRAFT_CATALOG_SNAPSHOT.txt', 'verify.mjs'].map(name => packagePath + '/' + name)];
check('manifest_exact_package_set', manifest.version === '1.0' && manifest.status === status && manifest.files.length === expectedManifest.length && new Set(manifest.files.map(file => file.path)).size === expectedManifest.length && expectedManifest.every(file => manifest.files.some(entry => entry.path === file)));
check('manifest_excludes_mutable_catalog_and_circular_receipts', manifest.files.every(file => file.path !== 'docs/srs/README.md' && !/(?:^|\/)(?:MANIFEST|VALIDATION)\.json$/.test(file.path)));
for (const file of manifest.files) {
  const bytes = fs.readFileSync(localFile(file.path));
  check('manifest_hash:' + file.path, sha(bytes) === file.sha256 && bytes.length === file.bytes);
}
process.stdout.write(JSON.stringify({
  status: 'DOCUMENT_CONSISTENCY_PASS',
  scope: 'Document consistency, delegated decision receipt, approved bytes, source preservation and local links only',
  srsVersion: '1.0',
  srsSha256: sha(fs.readFileSync(srsPath)),
  approvalStatus: status,
  userDelegatedApproval: true,
  userDirectApprovalOfEachDecision: false,
  newRequirements: ids.length,
  inheritedLifecycleRequirements: oldIds.length,
  requirementCasesDesigned: cases.length,
  endToEndScenariosDesigned: acceptance.endToEndScenarios.length,
  approvedProductDecisions: policies.length,
  retainedDecisions: 10,
  amendedDecisions: 1,
  importedFilesVerified: dependencies.importedFiles.length,
  checksPassed: results.length,
  applicationTestsRun: false,
  runtimeAcceptance: false,
  qaAcceptance: false,
  providerLiveVerified: false,
  networkAccessed: false,
  sqlExecuted: false,
  filesWritten: false,
}, null, 2) + '\n');
