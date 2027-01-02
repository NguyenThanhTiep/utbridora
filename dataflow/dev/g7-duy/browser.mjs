import fs from 'node:fs';
import path from 'node:path';
import https from 'node:https';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { createHash, X509Certificate, randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createRedactor } from './redact.mjs';
import { createBrowserObserver } from './browser-observer.mjs';

const root = fs.realpathSync(fileURLToPath(new URL('../../../', import.meta.url)));
const require = createRequire(path.join(root, 'web-demo/package.json'));
const { chromium, firefox } = require('playwright');
const { expect } = require('@playwright/test');
const gatecRun = process.env.UTB_GATEC_RUN;
const run = gatecRun ? fs.realpathSync(gatecRun) : path.join(root, 'dataflow/runtime/target', JSON.parse(fs.readFileSync(path.join(root, 'dataflow/runtime/target/g7-duy-active.json'))).runId);
const intent = JSON.parse(fs.readFileSync(path.join(run, 'intent.json')));
if (gatecRun) {
  const auth = JSON.parse(fs.readFileSync(path.join(run, 'authorization.json'), 'utf8').replace(/^\uFEFF/, ''));
  assert.equal(auth.task, 'G7-FINAL-UTBRIDORA-COPY-DEMO'); assert.equal(auth.owner, intent.ownerId);
  assert.equal(auth.runId, intent.runId); assert.equal(fs.realpathSync(auth.candidate), root);
  assert.equal(fs.realpathSync(intent.repositoryRoot), root); assert.equal(auth.approvedG7Commit, intent.commit);
  assert(![8080,19460,19470].includes(intent.frontendPort));
} else {
  const active=JSON.parse(fs.readFileSync(path.join(root,'dataflow/runtime/target/g7-duy-active.json')));assert.equal(active.ownerId,intent.ownerId);
}
const privateRoot = path.join(run, 'private');
const credentials = JSON.parse(fs.readFileSync(path.join(privateRoot, 'credentials.json')));
const mode = process.argv[2] || 'readiness';
const defaultScope=['demo','demo-readiness'].includes(mode)?'DEMO_INPUT':mode==='pending'?'PENDING_REHEARSAL':['actions','decision-only','session-revoke','recovery','recovery-resume','revoke-sessions'].includes(mode)?'NEGATIVE':'REHEARSAL';
const scopeLabel=process.env.G7_SCOPE_LABEL||defaultScope;
const desktopWidth=Number(process.env.G7_DESKTOP_WIDTH||1366);assert([1366,1920].includes(desktopWidth),'Only approved desktop viewports');
const browserFamily=process.env.G7_BROWSER||'chromium';assert(['chromium','firefox'].includes(browserFamily));
assert(!['DEMO_INPUT','OWNER_DEMO'].includes(scopeLabel)||['demo','demo-readiness'].includes(mode),'Owner input scope cannot be used for automated writes');
const fixture=JSON.parse(fs.readFileSync(path.join(run,'fixture-intent.json'))).scopes.find(scope=>scope.label===scopeLabel);
assert(fixture,'Explicit scope must belong to the current owned run');
const base = 'https://localhost:' + intent.frontendPort;
const caBytes = fs.readFileSync(path.join(privateRoot, 'frontend/ca.pem'));
const ca = new X509Certificate(caBytes);
const leaf = new X509Certificate(fs.readFileSync(path.join(privateRoot, 'frontend/cert.pem')));
assert(leaf.verify(ca.publicKey)); assert.equal(leaf.checkHost('localhost'), 'localhost');
assert(Date.parse(leaf.validFrom) <= Date.now() && Date.now() < Date.parse(leaf.validTo));
const pin = createHash('sha256').update(leaf.publicKey.export({ type: 'spki', format: 'der' })).digest('base64');
assert(['copy-file-feedback','copy-cold-read','copy-desktop-zoom','copy-file-clean-inputs','copy-file-second','copy-file-clean-order','copy-to-draft','copy-rehearse','gatec-keyboard-confirm','gatec-history-revoke','gatec-read-diagnostic','gatec-actions-existing','gatec-metadata','file-guard-readback','mentor-layout','long-layout-contract','ui-gallery','file-pending','handoff-existing','native-layout','account-switch','drawer-contract','visual-survey','shell-only','browser-zoom', 'pending', 'rehearse', 'demo', 'demo-readiness', 'readiness', 'native-open', 'mentor-negative', 'contrast', 'actions', 'decision-only', 'session-revoke', 'recovery', 'recovery-resume', 'revoke-sessions', 'desktop-check', 'outage', 'native-manual', 'native-revision', 'negative-read', 'to-draft', 'update', 'native-submit', 'mentor-inspect', 'mentor-review', 'feedback', 'inspect'].includes(mode));
const attempt = new Date().toISOString().replace(/[:.]/g, '-');
const ownSource = fs.readFileSync(fileURLToPath(import.meta.url));
const ownHash = createHash('sha256').update(ownSource).digest('hex');
fs.mkdirSync(path.join(run, 'source-pins'), { recursive: true });
fs.writeFileSync(path.join(run, 'source-pins', `browser-${ownHash}.mjs`), ownSource);
const evidence = { at: new Date().toISOString(), mode, scope: fixture.label, layer: 'ACTUAL_BROWSER_NATIVE_DF_TWO_MYSQL',
  input: gatecRun ? 'GATEC_REAL_NIFI_SOURCE_PROOF_REQUIRED' : 'LOCAL_FIXTURE_BUILDER_NOT_NIFI', baseCommit: intent.commit, steps: [], network: [], console: [], uncaught: [],
  boundaryViolations: [], blockedEgress: [], browserTrust: 'EXACT_SPKI_AFTER_CA_SAN_TIME_LIVE_LEAF_VERIFICATION',
  scriptSha256: ownHash, browserFamily, desktopWidth, status: 'RUNNING' };
const resourceFile = fs.existsSync(path.join(run,'resources.json')) ? 'resources.json' : 'pause-runtime.json';
let browser, lastPage, phase = 'TLS_PREFLIGHT';
let stoppedDataflow;
async function restoreDataflow() {
  if (!stoppedDataflow) return;
  execFileSync('docker', ['start', stoppedDataflow], { stdio: 'pipe' });
  for (let attempt = 0; attempt < 90; attempt++) {
    const metadata = JSON.parse(execFileSync('docker', ['inspect', stoppedDataflow], { encoding: 'utf8' }))[0];
    if (metadata.State.Health?.Status === 'healthy') { stoppedDataflow = null; return; }
    if (!metadata.State.Running) throw Error('Owned DataFlow restart failed; retain checkpoint');
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
  throw Error('Owned DataFlow health deadline after restart');
}
const secrets = Object.values(credentials).filter(value => typeof value === 'string');
const scrub = createRedactor(secrets);
const manifestIdentity=JSON.parse(fs.readFileSync(path.join(run,'source-baseline.json'),'utf8'));
assert.equal(manifestIdentity.head,intent.commit);const observedSourceCommit=manifestIdentity.head;
evidence.sourceCommit=observedSourceCommit;evidence.runtimeProvisionedCommit=intent.commit;
const observer=createBrowserObserver({directory:process.env.G7_R2_EVIDENCE,mode,attempt,sourceCommit:observedSourceCommit,scriptSha256:ownHash,scrub});
function save() { fs.writeFileSync(path.join(run, `browser-${mode}-${attempt}.json`), JSON.stringify(evidence, null, 2)); }
function step(name, details = {}) { observer?.phase(name);evidence.steps.push({ at: new Date().toISOString(), name, ...details }); save(); }
function checkLiveTls() {
  return new Promise((resolve, reject) => {
    const request = https.get(base + '/', { ca: caBytes, rejectUnauthorized: true }, response => {
      try {
        assert.equal(response.statusCode, 200);
        assert.equal(new X509Certificate(response.socket.getPeerCertificate().raw).fingerprint256, leaf.fingerprint256);
        response.resume(); resolve();
      } catch (failure) { reject(failure); }
    });
    request.setTimeout(5000, () => request.destroy(Error('TLS readiness request timed out')));
    request.on('error', reject);
  });
}
async function closeObservedBrowser() {
  observer?.phase('TEARDOWN');const current=browser;browser=null;if(current)await current.close();observer?.finish(evidence.status,evidence);
}
async function pageFor(role = 'student', subject = fixture) {
  // Exact SPKI exception only after CA/signature/SAN/time AND live Node VERIFY_IDENTITY checks.
  // The exception is restricted to this browser leaf key. Server hops retain normal TLS verification.
  const context = await browser.newContext({ viewport: { width: desktopWidth, height: desktopWidth===1366?768:1080 }, ignoreHTTPSErrors: false });
  const page = await context.newPage();
  page.setDefaultTimeout(30000);page.setDefaultNavigationTimeout(45000);
  lastPage = page;
  await observer?.watch(page,role);
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    const privateCall = url.pathname.startsWith('/internal/');
    if (privateCall || url.origin !== base && url.pathname.startsWith('/api/')) evidence.boundaryViolations.push({ origin: url.origin, path: url.pathname });
    if (privateCall || !(url.origin === base || ['data:', 'blob:'].includes(url.protocol))) {
      evidence.blockedEgress.push({ origin: url.origin, path: url.pathname }); return route.abort('blockedbyclient');
    }
    return route.continue();
  });
  page.on('pageerror', error => evidence.uncaught.push(scrub(error.message)));
  page.on('console', message => { if (message.type() === 'error') evidence.console.push({ type: message.type(), text: scrub(message.text()) }); });
  page.on('response', response => {
    const url = new URL(response.url());
    if (url.pathname.startsWith('/api/')) evidence.network.push({ at: new Date().toISOString(), method: response.request().method(),
      path: url.pathname, status: response.status(), sameOrigin: url.origin === base });
  });
  page.on('response',async response=>{
    if(new URL(response.url()).pathname==='/api/v1/dataflow/work-preview'&&response.status()>=500){
      let code='UNKNOWN';try{const b=await response.json();const c=b?.error?.code??b?.code;if(typeof c==='string'&&/^[A-Z][A-Z0-9_]{1,64}$/.test(c))code=c;}catch{}
      evidence.readFailures??=[];evidence.readFailures.push({at:new Date().toISOString(),status:response.status(),code,requestId:response.headers()['x-correlation-id']??response.headers()['x-request-id']??null,timing:response.request().timing()});save();
    }
  });
  await page.goto(base + '/dang-nhap', { waitUntil: 'domcontentloaded' });
  const csrfStatus = await page.evaluate(async () => (await fetch('/api/v1/auth/csrf', { credentials: 'include', cache: 'no-store' })).status);
  assert.equal(csrfStatus, 200, 'Real same-origin native CSRF endpoint must work before login');
  step('REAL_NATIVE_CSRF');
  await page.locator('input[type=email]').first().fill(role === 'admin' ? `g7-admin-${subject.admin}@synthetic.invalid` : role === 'mentor' ? subject.mentorEmail : subject.studentEmail);
  await page.locator('input[type=password]').first().fill(role === 'student' ? credentials.studentPassword : credentials.mentorPassword);
  const [loginResponse]=await Promise.all([page.waitForResponse(value=>new URL(value.url()).pathname==='/api/v1/auth/login'&&value.request().method()==='POST'),browserFamily==='firefox'&&mode==='copy-desktop-zoom'?page.locator('input[type=password]').first().press('Enter'):page.getByRole('button',{name:'Đăng nhập',exact:true}).click()]);
  assert.equal(loginResponse.status(),200);
  const cookie = (await context.cookies(base)).find(value => value.name === 'SESSION');
  assert(cookie?.secure && cookie?.httpOnly, 'Native SESSION cookie must remain Secure and HttpOnly');
  step('REAL_NATIVE_LOGIN', { role });
  return { page, context };
}
async function overview(page) {
  const result = await page.evaluate(async ({ caseId, week }) => {
    const response = await fetch('/api/v1/dataflow/work-preview?' + new URLSearchParams({ caseId, weekStart: week, view: 'overview', limit: '20' }),
      { credentials: 'include', cache: 'no-store' });
    return { status: response.status, body: await response.json() };
  }, fixture);
  assert.equal(result.status, 200, 'Native 001 must return authorized business data');
  assert.equal(result.body.caseId, fixture.caseId); assert.equal(result.body.weekStart, fixture.week);
  return result.body;
}
async function dataflowPage(page) {
  await page.goto(base + '/thuc-tap/dataflow', { waitUntil: 'domcontentloaded' });
  await page.getByRole('heading', { name: 'Hồ sơ và tuần', exact: true, level: 2 }).waitFor();
  const weekInput=page.locator('.dataflow-context-controls input[type=date]');await weekInput.waitFor();
  if(await weekInput.inputValue()!==fixture.week){await weekInput.fill(fixture.week);await weekInput.press('Tab');}
  await page.getByText('Hai nguồn minh chứng', { exact: true }).waitFor();
  const value = await overview(page);
  assert.equal(value.coverage.A, 'SOURCE_SNAPSHOT_COMPLETE'); assert.equal(value.coverage.B, 'SOURCE_SNAPSHOT_COMPLETE');
  step('AUTHORIZED_NATIVE_001_AND_TWO_SOURCES', { works: value.works.length, evidence: value.results.length, commands: value.commands.length });
  return value;
}
async function evidenceTab(page) {
  await page.getByRole('navigation', { name: 'Các vùng DataFlow' }).getByRole('button', { name: 'Đối soát minh chứng', exact: true }).click();
  await page.getByRole('heading',{name:'Công việc và minh chứng',exact:true}).waitFor();
}
async function recoveryPanel(page) {
  const panel = page.locator('details.dataflow-recovery');
  if (await panel.count() && !await panel.evaluate(node => node.open)) await panel.locator('summary').click();
}
async function idle(page) {
  await expect(page.getByRole('button', { name: 'Làm mới dữ liệu', exact: true })).toBeEnabled({ timeout: 35000 });
}
async function readNativeReport(page, delivered) {
  const result = await page.evaluate(async id => {
    const response = await fetch('/api/v1/t3/reports/' + id, { credentials: 'include', cache: 'no-store' });
    return { status: response.status, body: await response.json() };
  }, delivered.receipt.reportId);
  assert.equal(result.status, 200); assert.equal(result.body.caseId, fixture.caseId); assert.equal(result.body.state, 'DRAFT');
  assert.equal(result.body.version, delivered.receipt.entityVersion);
  for (const key of ['completedWork', 'difficulties', 'nextPlan', 'evidenceFileIds'])
    assert.deepEqual(result.body[key], delivered.receipt.projection[key]);
  step('NATIVE_REPORT_READBACK_MATCHES_RECEIPT', { reportId: result.body.reportId, version: result.body.version, revision: result.body.revisionNo });
}
async function decision(page, workRef, action, reason, status = 'IN_PROGRESS') {
  const works=page.getByRole('button',{name:/^Công việc \(/});if(await works.count())await works.click();
  await page.getByRole('button', { name: 'Quyết định · ' + workRef, exact: true }).click();
  const drawer = page.getByRole('dialog');
  await drawer.waitFor({state:'visible'});
  await drawer.getByLabel('Thao tác quyết định').selectOption(action === 'Giải quyết mâu thuẫn' ? 'resolve' : 'selection');
  await observer?.capturePair('decision-'+workRef+'-'+status,page);
  await drawer.getByLabel('Lý do quyết định', { exact: true }).fill(reason);
  if (action === 'Giải quyết mâu thuẫn') await drawer.getByLabel('Trạng thái được chọn').selectOption(status);
  await drawer.getByRole('button', { name: action, exact: true }).click();
  await drawer.getByRole('button', { name: 'Đóng chi tiết', exact: true }).click();
}
async function previewConfirm(page, workCount = 5, evidenceCount = 10) {
  const previewResponse = page.waitForResponse(value => new URL(value.url()).pathname === '/api/v1/dataflow/confirmations' && value.request().postDataJSON()?.mode === 'PREVIEW');
  await page.getByRole('button', { name: 'Xem trước', exact: true }).click();
  const response = await previewResponse;
  assert.equal(response.status(), 200);
  const preview = await response.json();
  assert.equal(preview.reportReady, true); assert.equal(preview.selectedWorkCount, workCount); assert.equal(preview.selectedEvidenceCount, evidenceCount);
  assert.equal(preview.projection.evidenceFileIds.length, 0);
  if (workCount === 5) assert(!preview.projection.completedWork.includes('UTH-47'));
  step('REAL_PREVIEW', { selectedWorks: preview.selectedWorkCount, selectedEvidence: preview.selectedEvidenceCount, nativeAttachments: 0 });
  await page.getByLabel('Tôi đã kiểm tra nội dung xem trước và muốn lưu bản xác nhận.').waitFor();
  await observer?.capturePair('preview-'+workCount+'-'+evidenceCount,page);
  await page.getByLabel('Tôi đã kiểm tra nội dung xem trước và muốn lưu bản xác nhận.').check();
  const confirmationResponse = page.waitForResponse(value => new URL(value.url()).pathname === '/api/v1/dataflow/confirmations' && value.request().postDataJSON()?.mode === 'CONFIRM');
  await page.getByRole('button', { name: 'Xác nhận', exact: true }).click();
  const confirmed = await confirmationResponse;
  assert([200, 201].includes(confirmed.status()));
  const snapshot = await confirmed.json(); assert(snapshot.snapshotId); assert.equal(snapshot.snapshotKind, 'REPORT_READY');
  await page.getByText('Đã xác nhận. Bản xác nhận được lưu bất biến tại máy chủ.', { exact: true }).waitFor();
  step('REAL_CONFIRM', { snapshotVersion: snapshot.snapshotVersion, status: confirmed.status() });
  return snapshot;
}
async function rehearse() {
  const started=Date.now();step('AUTO_REHEARSAL_START',{manualRehearsal:'PENDING',artificialWaits:false});
  const student=await pageFor();const page=student.page;
  const initial=await dataflowPage(page);assert.equal(initial.commands.length,0);assert.equal(initial.history.length,0,'Fresh rehearsal scope required');
  const shot=async name=>{await observer?.capturePair(name,page,{fullPage:true});await page.screenshot({path:path.join(run,'rehearsal-'+name+'-'+attempt+'.png'),fullPage:true});};
  await shot('overview');await evidenceTab(page);await observer?.capturePair('evidence-tables',page);
  await decision(page,'UTH-42','Giải quyết mâu thuẫn','Đã rà soát hai nguồn; công việc đang tiếp tục.','IN_PROGRESS');
  await decision(page,'UTH-47','Loại khỏi báo cáo','Phần khảo sát mở rộng chưa đưa vào báo cáo tuần.');
  await previewConfirm(page);await idle(page);await shot('confirmed');
  let write=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/dataflow/handoffs');
  let observed=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/dataflow/refresh');
  await page.getByRole('button',{name:'Chuyển bản nháp',exact:true}).click();
  let response=await write;assert.equal(response.status(),201);const created=await response.json();assert.equal((await observed).status(),200);await idle(page);
  await readNativeReport(page,created);step('AUTO_CREATE',{reportId:created.receipt.reportId,version:created.receipt.entityVersion});
  await page.getByRole('link',{name:'Mở UTBridora',exact:true}).click();await expect(page).toHaveURL(base+'/thuc-tap/bao-cao-danh-gia');
  await page.getByRole('button',{name:'Nộp báo cáo tuần',exact:true}).waitFor();
  await observer?.capturePair('native-student-form',page,{fullPage:true});
  await dataflowPage(page);await evidenceTab(page);
  await decision(page,'UTH-42','Giải quyết mâu thuẫn','Đã hoàn tất và kiểm tra phần đăng nhập sau lần chuyển đầu.','DONE');
  await previewConfirm(page);await idle(page);
  observed=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/dataflow/refresh');
  await page.getByRole('button',{name:'Cập nhật phản hồi',exact:true}).click();assert.equal((await observed).status(),200);await idle(page);
  await page.getByLabel('Tôi đồng ý cập nhật đúng bản nháp đã liên kết bằng bản xác nhận mới.').check();
  write=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/dataflow/handoffs');
  observed=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/dataflow/refresh');
  await page.getByRole('button',{name:'Cập nhật bản nháp',exact:true}).click();response=await write;assert.equal(response.status(),200);
  const updated=await response.json();assert.equal(updated.receipt.reportId,created.receipt.reportId);assert.equal(updated.receipt.entityVersion,2);
  assert.equal((await observed).status(),200);await idle(page);await readNativeReport(page,updated);step('AUTO_UPDATE_SAME_REPORT',{reportId:updated.receipt.reportId});await shot('updated');
  await page.getByRole('link',{name:'Mở UTBridora',exact:true}).click();
  write=page.waitForResponse(r=>r.request().method()==='POST'&&/\/reports\/[^/]+\/submit$/.test(new URL(r.url()).pathname));
  await page.getByRole('button',{name:'Nộp báo cáo tuần',exact:true}).click();assert.equal((await write).status(),200);step('AUTO_NATIVE_SUBMIT');
  const mentor=await pageFor('mentor');
  await mentor.page.goto(base+'/workspace/cases/'+fixture.caseId);await mentor.page.getByRole('tab',{name:'Báo cáo',exact:true}).click();
  await mentor.page.locator('.wr-student-picker button').click();await mentor.page.locator('.wr-week-list button').click();
  await mentor.page.getByLabel('Nhận xét báo cáo',{exact:true}).waitFor();await observer?.capturePair('native-mentor-form',mentor.page,{fullPage:true});
  await mentor.page.getByLabel('Nhận xét báo cáo',{exact:true}).fill('Đã đối chiếu nội dung và minh chứng; tiến độ phù hợp, tiếp tục phần kiểm thử tuần tới.');
  await observer?.capturePair('native-mentor-focused-field-and-actions',mentor.page);
  write=mentor.page.waitForResponse(r=>r.request().method()==='POST'&&/\/reports\/[^/]+\/reviews$/.test(new URL(r.url()).pathname));
  await mentor.page.getByRole('button',{name:'Gửi nhận xét báo cáo',exact:true}).click();assert.equal((await write).status(),200);step('AUTO_NATIVE_MENTOR_REVIEW');
  await mentor.page.screenshot({path:path.join(run,'rehearsal-mentor-'+attempt+'.png'),fullPage:true});
  await dataflowPage(page);await page.getByRole('navigation',{name:'Các vùng DataFlow'}).getByRole('button',{name:'Báo cáo tuần',exact:true}).click();
  observed=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/dataflow/refresh');
  await page.getByRole('button',{name:'Cập nhật phản hồi',exact:true}).click();response=await observed;assert.equal(response.status(),200);
  let feedback=await response.json();assert.equal(feedback.current.state,'REVIEWED');assert.equal(feedback.current.revisionNo,1);assert(feedback.current.review);await idle(page);await shot('review-feedback');
  await page.getByRole('link',{name:'Mở UTBridora',exact:true}).click();await page.getByRole('button',{name:'Tạo bản sửa',exact:true}).click();
  await page.getByRole('combobox',{name:/^Lý do sửa báo cáo/}).selectOption('UPDATE_PROGRESS');
  write=page.waitForResponse(r=>r.request().method()==='POST'&&/\/reports\/[^/]+\/revisions$/.test(new URL(r.url()).pathname));
  await page.getByRole('button',{name:'Tạo bản sửa báo cáo',exact:true}).click();response=await write;assert.equal(response.status(),201);assert.equal((await response.json()).revisionNo,2);
  await page.getByRole('button',{name:'Lưu bản nháp',exact:true}).waitFor();const text=page.getByLabel('Việc đã làm',{exact:true});
  const marker='G7 synthetic: nội dung sinh viên bổ sung trực tiếp, phải được giữ.';await text.fill((await text.inputValue())+'\n'+marker);
  write=page.waitForResponse(r=>r.request().method()==='PATCH'&&/\/reports\/[^/]+$/.test(new URL(r.url()).pathname));
  await page.getByRole('button',{name:'Lưu bản nháp',exact:true}).click();assert.equal((await write).status(),200);
  await dataflowPage(page);await page.getByRole('navigation',{name:'Các vùng DataFlow'}).getByRole('button',{name:'Báo cáo tuần',exact:true}).click();
  observed=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/dataflow/refresh');
  await page.getByRole('button',{name:'Cập nhật phản hồi',exact:true}).click();response=await observed;assert.equal(response.status(),200);feedback=await response.json();
  assert.equal(feedback.current.revisionNo,2);assert.equal(feedback.current.review,null);assert(feedback.history.some(r=>r.revisionNo===1&&r.review));
  assert.equal(feedback.comparison,'MODIFIED_IN_UTBRIDORA');assert(feedback.current.projection.completedWork.includes(marker));await idle(page);
  await expect(page.getByRole('button',{name:'Cập nhật bản nháp',exact:true})).toBeDisabled();await shot('manual-protection');
  assert.equal(evidence.boundaryViolations.length,0);assert.equal(evidence.uncaught.length,0);
  evidence.autoRehearsalSeconds=(Date.now()-started)/1000;evidence.manualRehearsal='PENDING';
  step('AUTO_REHEARSAL_COMPLETE_NO_ARTIFICIAL_WAIT',{seconds:evidence.autoRehearsalSeconds,reportId:created.receipt.reportId,revision:2});
}

async function copyDesktopZoom(worker){
  assert.equal(fixture.label,'COPY_REHEARSAL');const {page}=await pageFor();await dataflowPage(page);const studentPage=page;
  const roles=(process.env.G7_DESKTOP_ROLES||'DataFlow,Native,Mentor').split(',');assert(roles.length&&roles.every(x=>['DataFlow','Native','Mentor'].includes(x)));evidence.expectedRoleZoomCombinations=roles.length*(browserFamily==='firefox'?3:6);for(const role of roles){
    let p=studentPage,field,original,button;
    if(role==='DataFlow'){await evidenceTab(p);}
    if(role==='Native'){await p.getByRole('navigation',{name:'Các vùng DataFlow'}).getByRole('button',{name:'Báo cáo tuần',exact:true}).click();const read=p.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/dataflow/refresh');await p.getByRole('button',{name:'Cập nhật phản hồi',exact:true}).click();assert.equal((await read).status(),200);await idle(p);await p.getByRole('link',{name:'Mở UTBridora',exact:true}).click();field=p.getByLabel('Việc đã làm',{exact:true});await field.waitFor();original=await field.inputValue();button=p.getByRole('button',{name:'Lưu bản nháp',exact:true});await field.fill('');await expect(button).toBeDisabled();await field.fill(original+'\n'+'Nội dung dài kiểm tra giao diện, không lưu. '.repeat(35));await expect(button).toBeEnabled();}
    if(role==='Mentor'){await studentPage.reload();if(worker){await studentPage.locator('.workspace-account-trigger').click();studentPage.once('dialog',d=>d.accept());const logout=studentPage.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/auth/logout');await studentPage.getByRole('button',{name:'Đăng xuất',exact:true}).click();assert([200,204].includes((await logout).status()));}const neg=JSON.parse(fs.readFileSync(path.join(run,'fixture-intent.json'))).scopes.find(x=>x.label==='COPY_NEGATIVE');p=(await pageFor('mentor',neg)).page;await p.goto(base+'/workspace/cases/'+neg.caseId);for(const control of [p.getByRole('tab',{name:'Báo cáo',exact:true}),p.locator('.wr-student-picker button'),p.locator('.wr-week-list button')]){await control.waitFor();if(browserFamily==='firefox'){await control.focus();await control.press('Enter');}else await control.click();}field=p.getByLabel('Nhận xét báo cáo',{exact:true});await field.waitFor();button=p.getByRole('button',{name:'Gửi nhận xét báo cáo',exact:true});await field.fill('');await expect(button).toBeDisabled();await field.fill('Nhận xét dài để kiểm tra bố cục, không gửi. '.repeat(25));await expect(button).toBeEnabled();}
    const marker='G7COPY-'+attempt+'-'+role;let baseline;
    for(const width of (browserFamily==='firefox'?[desktopWidth]:[1366,1920]))for(const zoom of [1,1.25,1.5]){
      if(browserFamily!=='firefox')await p.setViewportSize({width,height:width===1366?768:1080});await p.evaluate(t=>document.title=t,marker);let actual;
      if(worker){actual=await worker.evaluate(async({marker,zoom})=>{const t=(await chrome.tabs.query({})).filter(t=>t.title===marker);if(t.length!==1)throw Error('Owned exact zoom tab absent');await chrome.tabs.setZoom(t[0].id,zoom);return chrome.tabs.getZoom(t[0].id);},{marker,zoom});assert.equal(actual,zoom);}
      else {await p.bringToFront();const dimensions=zoom===1?await p.evaluate(({width,height})=>[String(width+outerWidth-innerWidth),String(height+outerHeight-innerHeight)],{width,height:width===1366?768:1080}):[];const result=JSON.parse(execFileSync(process.env.G7_PYTHON||'python',[path.join(run,'owned_firefox_zoom.py'),marker,String(zoom===1?0:zoom===1.25?1:2),p.context().g7OwnedProfile,...dimensions],{encoding:'utf8',windowsHide:true,timeout:12000}));assert.equal(result.fullZoom,zoom);step('OWNED_FIREFOX_NATIVE_ZOOM_KEYS',{role,zoom,...result});actual=result.fullZoom;}
      if(!baseline){await p.waitForTimeout(200);baseline=await p.evaluate(()=>devicePixelRatio);}await p.waitForTimeout(250);step('ACTUAL_ZOOM_BEFORE_ASSERTION',{role,width,expectedZoom:zoom,baseline,observed:await p.evaluate(()=>({dpr:devicePixelRatio,width:innerWidth,height:innerHeight}))});if(browserFamily==='chromium')await p.waitForFunction(({baseline,zoom})=>Math.abs(devicePixelRatio/baseline-zoom)<0.025,{baseline,zoom},{timeout:8000});else assert.equal(actual,zoom,'Firefox persisted FullZoom exact value required; DPR observed constant is not zoom oracle');const layout=await p.evaluate(()=>({width:innerWidth,height:innerHeight,dpr:devicePixelRatio,cssZoom:getComputedStyle(document.body).zoom,overflow:document.documentElement.scrollWidth>innerWidth+1}));assert.equal(layout.cssZoom,'1');assert.equal(layout.overflow,false,role+' must not overflow horizontally');
      if(role==='DataFlow'){const opener=p.getByRole('button',{name:'Quyết định · UTH-42',exact:true});if(browserFamily==='firefox'){await opener.scrollIntoViewIfNeeded();const geom=await opener.evaluate(e=>{const r=e.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return {rect:{x:r.x,y:r.y,width:r.width,height:r.height},hit:hit===e||e.contains(hit),hitTag:hit?.tagName};});step('FIREFOX_POINTER_GEOMETRY_NOT_DRIVER_MOUSE_PASS',{role,width,zoom,...geom});assert(geom.hit,'Real DOM center must be unobstructed');await opener.focus();await opener.press('Enter');evidence.firefoxPointerLimitation='Playwright mouse at browser fullZoom misroutes despite DOM-center checks; keyboard exercised; human mouse QA remains pending';}else await opener.click();const d=p.getByRole('dialog');await d.getByLabel('Thao tác quyết định').selectOption('resolve');if(browserFamily==='firefox'){await d.getByRole('button',{name:'Giải quyết mâu thuẫn',exact:true}).focus();await p.keyboard.press('Enter');}else await d.getByRole('button',{name:'Giải quyết mâu thuẫn',exact:true}).click();await expect(d.getByRole('alert')).toBeVisible();await expect(d.getByLabel('Lý do quyết định',{exact:true})).toBeFocused();if(browserFamily==='firefox'){const hit=await d.locator('footer button').evaluate(e=>{const r=e.getBoundingClientRect(),t=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return t===e||e.contains(t)});assert(hit,'Footer action must be unobstructed');}else await d.locator('footer button').click({trial:true});await observer?.capture('copy-realzoom-'+browserFamily+'-'+role+'-'+width+'-'+zoom,p,{nativeSurface:browserFamily==='chromium'});await p.keyboard.press('Escape');await expect(d).toHaveCount(0);await expect(opener).toBeFocused();}
      else{await field.scrollIntoViewIfNeeded();await field.focus();await expect(field).toBeFocused();if(browserFamily==='firefox'){const hit=await button.evaluate(e=>{const r=e.getBoundingClientRect(),t=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return t===e||e.contains(t)});assert(hit,'Form action must be unobstructed');}else await button.click({trial:true});const controls=await field.evaluate(node=>{const r=node.getBoundingClientRect();return {top:r.top,bottom:r.bottom,viewport:innerHeight,hit:document.elementFromPoint(r.x+r.width/2,Math.min(r.bottom-2,r.top+r.height/2))===node};});assert(controls.hit&&controls.top>=0&&controls.bottom<=controls.viewport+1,role+' focused field must be usable');await observer?.capture('copy-realzoom-'+browserFamily+'-'+role+'-'+width+'-'+zoom,p,{nativeSurface:browserFamily==='chromium'});}
      step('COPY_REAL_BROWSER_ZOOM_ROLE_MATRIX',{browser:browserFamily,role,viewport:width,zoom,actual,...layout});
    }
    if(role==='Native')await field.fill(original);if(role==='Mentor')await field.fill('');if(browserFamily==='firefox'){await p.evaluate(t=>document.title=t,marker);const restored=JSON.parse(execFileSync(process.env.G7_PYTHON||'python',[path.join(run,'owned_firefox_zoom.py'),marker,'0',p.context().g7OwnedProfile],{encoding:'utf8',windowsHide:true,timeout:12000}));assert.equal(restored.fullZoom,1);step('FIREFOX_ZOOM_RESET_BEFORE_NEXT_ROLE',{role,fullZoom:restored.fullZoom});}
  }
  assert.equal(evidence.uncaught.length,0);assert.equal(evidence.boundaryViolations.length,0);step('DESKTOP_ROLE_MATRIX_COMPLETE_NO_REPORT_OR_REVIEW_WRITES',{combinations:evidence.expectedRoleZoomCombinations,roles,cssZoomNeverUsed:true});
}
async function copyRehearse() {
  const started=Date.now();step('COPY_DATA_E2E_START',{manualRehearsal:'PENDING',data:'COPIED_MASKED_NATIVE_DATA_WITH_DECLARED_SUPPLEMENT'});
  const exported=JSON.parse(fs.readFileSync(path.join(run,'native-copy-observer-export.json'),'utf8')).scopes.find(x=>x.scopeLabel===scopeLabel);assert(exported&&exported.tasks.length===6&&exported.journals.length===8);
  const input=JSON.parse(fs.readFileSync(path.join(run,'copy-export-inputs',scopeLabel,'tasks.json'),'utf8'));const excluded=input.records.find(x=>x.workRef==='UTH-47');assert(excluded);const selectedEvidence=14-(1+exported.journals.filter(x=>x.assignment_id===excluded.taskKey).length);
  const student=await pageFor();const page=student.page;
  const initial=await dataflowPage(page);assert.equal(initial.commands.length,0);assert.equal(initial.history.length,0,'Fresh rehearsal scope required');
  const shot=async name=>{await observer?.capturePair(name,page,{fullPage:true});await page.screenshot({path:path.join(run,'rehearsal-'+name+'-'+attempt+'.png'),fullPage:true});};
  await shot('overview');await evidenceTab(page);await observer?.capturePair('evidence-tables',page);
  assert.equal(initial.works.length,6);assert.equal(initial.results.length,14);step('COPY_NATIVE_6_TASKS_8_SUBMISSIONS_TWO_NIFI_SOURCES_VERIFIED');
  await decision(page,'UTH-47','Loại khỏi báo cáo','Chọn năm công việc sao chép cho bản nháp đầu; sẽ bổ sung công việc còn lại sau khi rà soát.');
  await previewConfirm(page,5,selectedEvidence);await idle(page);await shot('confirmed');
  let write=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/dataflow/handoffs');
  let observed=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/dataflow/refresh');
  await page.getByRole('button',{name:'Chuyển bản nháp',exact:true}).click();
  let response=await write;assert.equal(response.status(),201);const created=await response.json();assert.equal((await observed).status(),200);await idle(page);
  await readNativeReport(page,created);step('AUTO_CREATE',{reportId:created.receipt.reportId,version:created.receipt.entityVersion});
  await page.getByRole('link',{name:'Mở UTBridora',exact:true}).click();await expect(page).toHaveURL(base+'/thuc-tap/bao-cao-danh-gia');
  await page.getByRole('button',{name:'Nộp báo cáo tuần',exact:true}).waitFor();
  await observer?.capturePair('native-student-form',page,{fullPage:true});
  await dataflowPage(page);await evidenceTab(page);
  await decision(page,'UTH-47','Khôi phục lựa chọn','Đã rà soát nguồn sao chép; bổ sung công việc thứ sáu vào đúng bản nháp đã liên kết.');
  await previewConfirm(page,6,14);await idle(page);
  observed=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/dataflow/refresh');
  await page.getByRole('button',{name:'Cập nhật phản hồi',exact:true}).click();assert.equal((await observed).status(),200);await idle(page);
  await page.getByLabel('Tôi đồng ý cập nhật đúng bản nháp đã liên kết bằng bản xác nhận mới.').check();
  write=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/dataflow/handoffs');
  observed=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/dataflow/refresh');
  await page.getByRole('button',{name:'Cập nhật bản nháp',exact:true}).click();response=await write;assert.equal(response.status(),200);
  const updated=await response.json();assert.equal(updated.receipt.reportId,created.receipt.reportId);assert.equal(updated.receipt.entityVersion,2);
  assert.equal((await observed).status(),200);await idle(page);await readNativeReport(page,updated);step('AUTO_UPDATE_SAME_REPORT',{reportId:updated.receipt.reportId});await shot('updated');
  await page.getByRole('link',{name:'Mở UTBridora',exact:true}).click();
  write=page.waitForResponse(r=>r.request().method()==='POST'&&/\/reports\/[^/]+\/submit$/.test(new URL(r.url()).pathname));
  await page.getByRole('button',{name:'Nộp báo cáo tuần',exact:true}).click();assert.equal((await write).status(),200);step('AUTO_NATIVE_SUBMIT');
  const mentor=await pageFor('mentor');
  await mentor.page.goto(base+'/workspace/cases/'+fixture.caseId);await mentor.page.getByRole('tab',{name:'Báo cáo',exact:true}).click();
  await mentor.page.locator('.wr-student-picker button').click();await mentor.page.locator('.wr-week-list button').click();
  await mentor.page.getByLabel('Nhận xét báo cáo',{exact:true}).waitFor();await observer?.capturePair('native-mentor-form',mentor.page,{fullPage:true});
  await mentor.page.getByLabel('Nhận xét báo cáo',{exact:true}).fill('Đã đối chiếu nội dung và minh chứng; tiến độ phù hợp, tiếp tục phần kiểm thử tuần tới.');
  await observer?.capturePair('native-mentor-focused-field-and-actions',mentor.page);
  write=mentor.page.waitForResponse(r=>r.request().method()==='POST'&&/\/reports\/[^/]+\/reviews$/.test(new URL(r.url()).pathname));
  await mentor.page.getByRole('button',{name:'Gửi nhận xét báo cáo',exact:true}).click();assert.equal((await write).status(),200);step('AUTO_NATIVE_MENTOR_REVIEW');
  await mentor.page.screenshot({path:path.join(run,'rehearsal-mentor-'+attempt+'.png'),fullPage:true});
  await dataflowPage(page);await page.getByRole('navigation',{name:'Các vùng DataFlow'}).getByRole('button',{name:'Báo cáo tuần',exact:true}).click();
  observed=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/dataflow/refresh');
  await page.getByRole('button',{name:'Cập nhật phản hồi',exact:true}).click();response=await observed;assert.equal(response.status(),200);
  let feedback=await response.json();assert.equal(feedback.current.state,'REVIEWED');assert.equal(feedback.current.revisionNo,1);assert(feedback.current.review);await idle(page);await shot('review-feedback');
  await page.getByRole('link',{name:'Mở UTBridora',exact:true}).click();await page.getByRole('button',{name:'Tạo bản sửa',exact:true}).click();
  await page.getByRole('combobox',{name:/^Lý do sửa báo cáo/}).selectOption('UPDATE_PROGRESS');
  write=page.waitForResponse(r=>r.request().method()==='POST'&&/\/reports\/[^/]+\/revisions$/.test(new URL(r.url()).pathname));
  await page.getByRole('button',{name:'Tạo bản sửa báo cáo',exact:true}).click();response=await write;assert.equal(response.status(),201);assert.equal((await response.json()).revisionNo,2);
  await page.getByRole('button',{name:'Lưu bản nháp',exact:true}).waitFor();const text=page.getByLabel('Việc đã làm',{exact:true});
  const marker='G7 synthetic: nội dung sinh viên bổ sung trực tiếp, phải được giữ.';await text.fill((await text.inputValue())+'\n'+marker);
  write=page.waitForResponse(r=>r.request().method()==='PATCH'&&/\/reports\/[^/]+$/.test(new URL(r.url()).pathname));
  await page.getByRole('button',{name:'Lưu bản nháp',exact:true}).click();assert.equal((await write).status(),200);
  await dataflowPage(page);await page.getByRole('navigation',{name:'Các vùng DataFlow'}).getByRole('button',{name:'Báo cáo tuần',exact:true}).click();
  observed=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/dataflow/refresh');
  await page.getByRole('button',{name:'Cập nhật phản hồi',exact:true}).click();response=await observed;assert.equal(response.status(),200);feedback=await response.json();
  assert.equal(feedback.current.revisionNo,2);assert.equal(feedback.current.review,null);assert(feedback.history.some(r=>r.revisionNo===1&&r.review));
  assert.equal(feedback.comparison,'MODIFIED_IN_UTBRIDORA');assert(feedback.current.projection.completedWork.includes(marker));await idle(page);
  await expect(page.getByRole('button',{name:'Cập nhật bản nháp',exact:true})).toBeDisabled();await shot('manual-protection');
  assert.equal(evidence.boundaryViolations.length,0);assert.equal(evidence.uncaught.length,0);
  evidence.autoRehearsalSeconds=(Date.now()-started)/1000;evidence.manualRehearsal='PENDING';
  step('COPY_NATIVE_NIFI_E2E_COMPLETE_NO_ARTIFICIAL_WAIT',{seconds:evidence.autoRehearsalSeconds,reportId:created.receipt.reportId,revision:2});
}
try {
  await checkLiveTls(); step('TLS_CA_SAN_TIME_AND_LIVE_LEAF_VERIFIED');
  if(mode==='browser-zoom'||mode==='copy-desktop-zoom'&&browserFamily==='chromium') {
    assert.equal(browserFamily,'chromium','This real browser zoom probe requires the owned Chromium extension');
    const extension=path.join(run,'browser-zoom-extension');fs.mkdirSync(extension,{recursive:true});
    fs.writeFileSync(path.join(extension,'manifest.json'),JSON.stringify({manifest_version:3,name:'Owned G7 local zoom probe',version:'1.0',permissions:['tabs'],background:{service_worker:'background.js'}}));
    fs.writeFileSync(path.join(extension,'background.js'),'chrome.runtime.onInstalled.addListener(()=>{});');
    const context=await chromium.launchPersistentContext(path.join(privateRoot,'browser-zoom-profile-'+attempt),{headless:false,channel:'chromium',ignoreHTTPSErrors:false,viewport:{width:1366,height:768},
      args:['--ignore-certificate-errors-spki-list='+pin,'--disable-extensions-except='+extension,'--load-extension='+extension]});
    browser={newContext:async()=>context,close:()=>context.close()};
    const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker');
    if(mode==='copy-desktop-zoom'){await copyDesktopZoom(worker);evidence.status='PASS_NEW_REAL_BROWSER_ZOOM_'+evidence.expectedRoleZoomCombinations+'_ROLE_WIDTH_ZOOM_COMBINATIONS';save();await closeObservedBrowser();browser=null;process.exit(0);}
    const {page}=await pageFor();await dataflowPage(page);
    const initialZoom=await worker.evaluate(async base=>{const tab=(await chrome.tabs.query({})).find(t=>t.url?.startsWith(base+'/'));if(!tab)throw Error('Owned browser tab absent');await chrome.tabs.setZoom(tab.id,1);return chrome.tabs.getZoom(tab.id);},base);
    assert.equal(initialZoom,1);await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));const baseline=await page.evaluate(()=>devicePixelRatio);
    for(const width of [1366,1920])for(const zoom of [1,1.25,1.5]) {
      await page.setViewportSize({width,height:width===1366?768:1080});
      const actual=await worker.evaluate(async({base,zoom})=>{
        const tabs=await chrome.tabs.query({});const tab=tabs.find(t=>t.url?.startsWith(base+'/'));
        if(!tab)throw Error('Owned browser tab absent');
        await chrome.tabs.setZoom(tab.id,zoom);return chrome.tabs.getZoom(tab.id);
      },{base,zoom});
      assert.equal(actual,zoom);
      await page.waitForFunction(({baseline,zoom})=>Math.abs(devicePixelRatio/baseline-zoom)<0.02,{baseline,zoom},{timeout:8000});
      await page.getByRole('heading',{name:'Hồ sơ và tuần',exact:true,level:2}).waitFor();
      const layout=await page.evaluate(()=>({width:innerWidth,dpr:devicePixelRatio,cssZoom:getComputedStyle(document.body).zoom,overflow:document.documentElement.scrollWidth>innerWidth+1}));
      assert.equal(layout.cssZoom,'1');assert(Math.abs(layout.dpr/baseline-zoom)<0.02);assert.equal(layout.overflow,false);
      step('REAL_CHROME_TABS_BROWSER_ZOOM',{viewport:width,zoom,actual,...layout});
      await evidenceTab(page);await page.getByRole('button',{name:'Quyết định · UTH-42',exact:true}).click();
      const drawer=page.getByRole('dialog');await drawer.waitFor();await drawer.getByLabel('Thao tác quyết định').selectOption('resolve');
      await drawer.getByRole('button',{name:'Giải quyết mâu thuẫn',exact:true}).click();await expect(drawer.getByRole('alert')).toBeVisible();
      await drawer.locator('footer button').click({trial:true});
      await observer?.capture('browserzoom-'+width+'-'+zoom+'-drawer',page,{nativeSurface:true});
      const bounds=await drawer.evaluate(node=>{const b=node.querySelector('footer').getBoundingClientRect(),h=node.querySelector('header').getBoundingClientRect();return {headerTop:h.top,footerBottom:b.bottom,height:innerHeight,bodyScroll:node.querySelector('.dataflow-drawer-body').scrollHeight};});
      assert(bounds.headerTop>=0&&bounds.footerBottom<=bounds.height+1,'Real browser zoom must retain drawer actions');
      step('REAL_BROWSER_ZOOM_DRAWER_VALIDATION_AND_ACTIONS',{width,zoom,...bounds});await page.keyboard.press('Escape');
      await page.screenshot({path:path.join(run,`browser-zoom-${width}-${zoom}-${attempt}.png`),fullPage:true});
    }
    assert.equal(evidence.uncaught.length,0);evidence.status='PASS_SCOPED_REAL_BROWSER_ZOOM';save();
    console.log(JSON.stringify({mode,result:evidence.status,evidence:`browser-${mode}-${attempt}.json`}));await closeObservedBrowser();browser=null;process.exit(0);
  }
  if(browserFamily==='firefox') {
    const contexts=new Set();evidence.browserTrust='OWNED_CA_NSS_FIREFOX_PROFILE_ONLY_NO_TLS_IGNORE';
    browser={newContext:async options=>{
      const profile=path.join(privateRoot,'firefox-'+randomUUID());
      execFileSync(process.env.G7_PYTHON||'python',[fileURLToPath(new URL('./firefox_trust.py',import.meta.url)),
        '--profile',profile,'--nss-dir',path.dirname(firefox.executablePath())],{cwd:root,stdio:'pipe'});
      const context=await firefox.launchPersistentContext(profile,{...options,...(mode==='copy-desktop-zoom'?{viewport:null}:{}),headless:!['demo','copy-desktop-zoom'].includes(mode),
        firefoxUserPrefs:{'security.enterprise_roots.enabled':false,...(mode==='copy-desktop-zoom'?{'toolkit.zoomManager.zoomValues':'1,1.25,1.5,2,3'}:{})}});
      context.g7OwnedProfile=profile;contexts.add(context);context.on('close',()=>contexts.delete(context));return context;
    },close:async()=>{for(const context of [...contexts])await context.close();}};
  } else browser = await chromium.launch({ headless: mode !== 'demo', args: ['--ignore-certificate-errors-spki-list=' + pin] });
  if(mode==='gatec-keyboard-confirm') {
    assert(gatecRun);phase='REAL_KEYBOARD_PREVIEW_CONFIRM_AND_SAME_KEY_REPLAY';const {page}=await pageFor();const initial=await dataflowPage(page);assert.equal(initial.history.length,4);assert.equal(initial.commands.length,2);const commands=initial.commands.map(x=>x.commandId).sort();await page.getByRole('navigation',{name:'Các vùng DataFlow'}).getByRole('button',{name:'Báo cáo tuần',exact:true}).click();
    let response=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/dataflow/confirmations'&&r.request().postDataJSON()?.mode==='PREVIEW');const preview=page.getByRole('button',{name:'Xem trước',exact:true});await preview.focus();await page.keyboard.press('Enter');let result=await response;assert.equal(result.status(),200);const body=await result.json();assert.equal(body.selectedWorkCount,5);assert.equal(body.selectedEvidenceCount,10);const consent=page.getByLabel('Tôi đã kiểm tra nội dung xem trước và muốn lưu bản xác nhận.');await consent.focus();await page.keyboard.press('Space');await expect(consent).toBeChecked();
    response=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/dataflow/confirmations'&&r.request().postDataJSON()?.mode==='CONFIRM');await page.getByRole('button',{name:'Xác nhận',exact:true}).focus();await page.keyboard.press('Enter');result=await response;assert.equal(result.status(),201);const requestBody=result.request().postDataJSON(),key=await result.request().headerValue('Idempotency-Key'),confirmed=await result.json();assert.equal(confirmed.snapshotVersion,5);assert(key);await idle(page);
    const replay=await page.evaluate(async({body,key})=>{const client=await import('/src/modules/dataflow/dataflowApi.ts');const result=await client.confirm(body,key,new AbortController().signal);return {status:result.status,snapshotId:result.data.snapshotId,snapshotVersion:result.data.snapshotVersion};},{body:requestBody,key});assert.equal(replay.status,200);assert.equal(replay.snapshotId,confirmed.snapshotId);assert.equal(replay.snapshotVersion,5);const current=await overview(page);assert.equal(current.history.length,5);assert.deepEqual(current.commands.map(x=>x.commandId).sort(),commands);await observer?.capturePair('keyboard-confirm-five-snapshots-same-key-replay',page);step('REAL_KEYBOARD_CONFIRM_201_AND_EXPLICIT_SAME_KEY_REPLAY_200_NO_EXTRA_EFFECT',{snapshotId:confirmed.snapshotId,snapshotVersion:5,key,commandsUnchanged:2,proposal:'EMPTY_EXISTING_SELECTED_FIVE_WORKS_TEN_EVIDENCE',nativeHandoff:false});assert.equal(evidence.uncaught.length,0);assert.equal(evidence.boundaryViolations.length,0);evidence.status='PASS_NEW_KEYBOARD_CONFIRM_AND_IDEMPOTENT_REPLAY';save();console.log(JSON.stringify({mode,result:evidence.status,evidence:`browser-${mode}-${attempt}.json`}));await closeObservedBrowser();browser=null;process.exit(0);
  }
  if(mode==='copy-desktop-zoom'){await copyDesktopZoom(null);evidence.status='PASS_NEW_REAL_BROWSER_ZOOM_'+evidence.expectedRoleZoomCombinations+'_ROLE_WIDTH_ZOOM_COMBINATIONS';save();await closeObservedBrowser();browser=null;process.exit(0);}
  if(mode==='gatec-history-revoke') {
    assert(gatecRun);phase='CR002_REAL_HISTORY_PAGING_AND_REVOKED_READ';const {page}=await pageFor();
    await page.route('**/api/v1/dataflow/work-preview?*',route=>{const url=new URL(route.request().url());if(['overview','evidence'].includes(url.searchParams.get('view')||'overview'))url.searchParams.set('limit','1');return route.continue({url:url.toString()});});
    const initial=await dataflowPage(page);assert.equal(initial.history.length,1);assert.equal(initial.hasMore,true);await evidenceTab(page);await page.getByRole('button',{name:'Quyết định · UTH-47',exact:true}).click();let drawer=page.getByRole('dialog');await drawer.getByText('Thông tin đối chiếu',{exact:true}).click();
    let pages=1;while(await drawer.getByRole('button',{name:'Tải thêm lịch sử quyết định',exact:true}).count()) {assert(pages<5);const request=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/dataflow/work-preview');await drawer.getByRole('button',{name:'Tải thêm lịch sử quyết định',exact:true}).click();assert.equal((await request).status(),200);await expect(drawer.getByRole('button',{name:'Đang đọc lịch sử…',exact:true})).toHaveCount(0);pages++;}
    assert.equal(pages,4);const items=await drawer.locator('li strong').allTextContents();assert(items.some(t=>t.includes('Bản xác nhận 4'))&&items.some(t=>t.includes('Bản xác nhận 3'))&&items.some(t=>t.includes('Bản xác nhận 1')));await observer?.capturePair('cr002-real-history-four-pages',page);step('CR002_REAL_BACKEND_FOUR_HISTORY_PAGES',{pages,requestOverride:'Valid query limit1 forwarded to real001/005; responses never stubbed',items});await drawer.getByRole('button',{name:'Đóng chi tiết',exact:true}).click();
    await page.getByRole('button',{name:'Quyết định · UTH-47',exact:true}).click();drawer=page.getByRole('dialog');await drawer.getByText('Thông tin đối chiếu',{exact:true}).click();await expect(drawer.getByRole('button',{name:'Tải thêm lịch sử quyết định',exact:true})).toBeVisible();
    const admin=await pageFor('admin');await admin.page.locator('.workspace-account-trigger').waitFor();const result=await admin.page.evaluate(async id=>{const {send}=await import('/src/api.ts');try{await send('/admin/users/'+id+'/revoke-sessions','PATCH');return {ok:true};}catch(e){return {ok:false,status:e.status,code:e.errorCode};}},fixture.subject);step('CR002_CANONICAL_SYNTHETIC_REVOKE',{result});assert.equal(result.ok,true);const denied=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/dataflow/work-preview');await drawer.getByRole('button',{name:'Tải thêm lịch sử quyết định',exact:true}).click();assert.equal((await denied).status(),401);await expect(page.getByRole('dialog')).toHaveCount(0);await expect(page.locator('.dataflow-table-region')).toHaveCount(0);assert(!(await page.locator('body').innerText()).includes('UTH-47'));step('CR002_HISTORY_NEXT_PAGE_REAUTH_401_REMOVES_DRAWER_HISTORY_AND_GRID');assert.equal(evidence.uncaught.length,0);assert.equal(evidence.boundaryViolations.length,0);await admin.context.close();evidence.status='PASS_NEW_REAL_HISTORY_PAGING_AND_REVOKED_NEXT_PAGE';save();console.log(JSON.stringify({mode,result:evidence.status,evidence:`browser-${mode}-${attempt}.json`}));await closeObservedBrowser();browser=null;process.exit(0);
  }
  if(mode==='gatec-read-diagnostic') {
    assert(gatecRun);const {page}=await pageFor();const result=await page.evaluate(async fixture=>{const r=await fetch('/api/v1/dataflow/work-preview?'+new URLSearchParams({caseId:fixture.caseId,weekStart:fixture.week,view:'overview',limit:'20'}),{credentials:'include',cache:'no-store'});const body=await r.json();return {status:r.status,code:body.errorCode??body.error?.code??body.code??body.error,sourceCode:body.error?.sourceCode??body.reasonCode??null,keys:Object.keys(body),commands:body.commands?.length,history:body.history?.length};},fixture);step('ONE_REAL_READ_DIAGNOSTIC',{result});evidence.status='DIAGNOSTIC_ONLY_NOT_ACCEPTANCE';save();console.log(JSON.stringify(result));await closeObservedBrowser();browser=null;process.exit(0);
  }
  if(mode==='gatec-actions-existing') {
    assert(gatecRun);phase='CR002_EXISTING_ROOT_LINK_RESTORE_STALE_NO_NATIVE_WRITES';
    const {page}=await pageFor();let initial=await dataflowPage(page);assert.equal(initial.commands.length,2);assert.equal(initial.history.length,2);const commandIds=initial.commands.map(x=>x.commandId).sort();let nativeWrites=0;page.on('request',r=>{if(r.method()==='POST'&&new URL(r.url()).pathname==='/api/v1/dataflow/handoffs')nativeWrites++;});
    const second=await pageFor();await dataflowPage(second.page);await evidenceTab(second.page);await decision(second.page,'UTH-42','Giải quyết mâu thuẫn','Đề xuất tại tab thứ hai phải được giữ khi phiên bản thay đổi.','OPEN');
    await evidenceTab(page);await decision(page,'UTH-42','Giải quyết mâu thuẫn','Giữ trạng thái hoàn thành đã đối chiếu, kiểm luồng liên kết và khôi phục.','DONE');await decision(page,'UTH-47','Khôi phục lựa chọn','Khôi phục sau khi đã rà soát phạm vi, giữ lịch sử quyết định cũ.');
    await page.getByRole('button',{name:/^Minh chứng \(/}).click();await page.getByRole('region',{name:'Danh sách minh chứng',exact:true}).getByRole('row').filter({hasText:'UTH-43'}).first().getByRole('button').click();let dialog=page.getByRole('dialog');await dialog.getByLabel('Thao tác quyết định').selectOption('link');await dialog.getByLabel('Lý do quyết định',{exact:true}).fill('Liên kết minh chứng đã đối chiếu vào đúng công việc trong hồ sơ.');await dialog.getByRole('combobox',{name:/^Công việc đích/}).selectOption(initial.works.find(x=>x.workRef==='UTH-43').workId);await dialog.getByRole('button',{name:'Liên kết công việc',exact:true}).click();await dialog.getByRole('button',{name:'Đóng chi tiết',exact:true}).click();await previewConfirm(page,6,12);await idle(page);step('CR002_REAL_MANUAL_LINK_AND_RESTORE_CONFIRMED',{snapshotVersion:3});
    const stale=second.page.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/dataflow/confirmations');await second.page.getByRole('button',{name:'Xem trước',exact:true}).click();assert.equal((await stale).status(),409);await idle(second.page);await expect(second.page.getByText(/Dữ liệu đã thay đổi. Đề xuất được giữ/)).toBeVisible();await expect(second.page.getByText(/Chưa lưu — 1 lựa chọn/)).toBeVisible();step('CR002_REAL_TWO_SESSION_STALE409_PRESERVES_PENDING_PROPOSAL');
    await evidenceTab(page);await page.getByRole('button',{name:/^Minh chứng \(/}).click();await page.getByRole('region',{name:'Danh sách minh chứng',exact:true}).getByRole('row').filter({hasText:'UTH-43'}).first().getByRole('button').click();dialog=page.getByRole('dialog');await dialog.getByText('Thông tin đối chiếu',{exact:true}).click();await expect(dialog.locator('li').filter({hasText:'Liên kết công việc'}).first()).toBeVisible();await observer?.capturePair('cr002-real-manual-link-history',page);await dialog.getByRole('button',{name:'Đóng chi tiết',exact:true}).click();await page.getByRole('button',{name:/^Công việc \(/}).click();await decision(page,'UTH-47','Loại khỏi báo cáo','Kết thúc kiểm khôi phục; giữ phạm vi báo cáo năm công việc đã xác nhận.');await previewConfirm(page,5,10);await idle(page);
    const current=await overview(page);assert.equal(current.history.length,4);assert.deepEqual(current.commands.map(x=>x.commandId).sort(),commandIds);assert.equal(nativeWrites,0);assert.equal(evidence.uncaught.length,0);assert.equal(evidence.boundaryViolations.length,0);await second.context.close();step('CR002_FOUR_IMMUTABLE_SNAPSHOTS_TWO_COMMANDS_NO_NATIVE_HANDOFF',{historyVersions:current.history.map(x=>x.snapshotVersion)});evidence.status='PASS_NEW_LINK_RESTORE_STALE_AND_PERSISTED_LINK_HISTORY';save();console.log(JSON.stringify({mode,result:evidence.status,evidence:`browser-${mode}-${attempt}.json`}));await closeObservedBrowser();browser=null;process.exit(0);
  }
  if(mode==='gatec-metadata') {
    assert(gatecRun,'GateC-only acceptance helper');phase='CR002_REAL_SCOPED_METADATA_AND_CURSOR';
    const {page}=await pageFor();const initial=await dataflowPage(page);assert.equal(initial.history.length,2);
    assert(initial.results.length>0);const summaries=[];
    for(const result of initial.results){assert.equal(typeof result.displayName,'string');assert(!/[\\/\x00-\x1f]/.test(result.displayName));assert.equal(typeof result.textExcerpt,'string');assert([...result.textExcerpt].length<=500);assert(!Object.keys(result).some(k=>['rawRef','payloadHash','flowFileUuid'].includes(k)));summaries.push({resultId:result.resultId,displayName:result.displayName,excerptCodepoints:[...result.textExcerpt].length,excerptSha256:createHash('sha256').update(result.textExcerpt).digest('hex')});}
    const foreign=JSON.parse(fs.readFileSync(path.join(run,'fixture-intent.json'))).scopes.find(x=>x.label==='GATEC_NEGATIVE');assert(foreign);
    const probes=await page.evaluate(async({fixture,foreign})=>{
      const common={caseId:fixture.caseId,weekStart:fixture.week,view:'evidence',limit:'1'};
      const get=async query=>{const response=await fetch('/api/v1/dataflow/work-preview?'+new URLSearchParams(query),{credentials:'include',cache:'no-store'});return {status:response.status,body:await response.json()};};
      const first=await get(common),second=await get({...common,cursor:first.body.nextCursor});
      return {first,second,foreign:await get({...common,caseId:foreign.caseId}),wrongWeek:await get({...common,weekStart:'2026-12-21'}),foreignCursor:await get({...common,cursor:btoa(foreign.root+':999999')})};
    },{fixture,foreign});
    assert.equal(probes.first.status,200);assert.equal(probes.second.status,200);assert.equal(probes.first.body.history.length,1);assert.equal(probes.second.body.history.length,1);assert.equal(probes.first.body.hasMore,true);assert.equal(probes.second.body.hasMore,false);assert(probes.first.body.history[0].snapshotVersion>probes.second.body.history[0].snapshotVersion);
    const events=[...probes.first.body.history,...probes.second.body.history].flatMap(x=>x.events);assert(events.some(e=>e.action==='EXCLUDE'));assert(events.some(e=>e.action==='RESOLVE_STATUS'));assert(events.every(e=>e.actorRef===fixture.subject&&e.reason&&e.occurredAt));assert(!events.some(e=>Object.keys(e).some(k=>['rawRef','processingSignature','sourceVersionId','payloadHash'].includes(k))));
    step('CR002_ACTUAL_NEGATIVE_STATUS_DIAGNOSTIC',{foreign:probes.foreign.status,unconfiguredWeek:probes.wrongWeek.status,unconfiguredWeekCode:probes.wrongWeek.body.errorCode??probes.wrongWeek.body.error?.code??probes.wrongWeek.body.code??probes.wrongWeek.body.error,foreignCursor:probes.foreignCursor.status});
    assert([403,404].includes(probes.foreign.status),'Other configured student scope must be denied');
    assert.equal(probes.wrongWeek.status,503,'Unconfigured case/week binding is dependency unavailable under unchanged native boundary');assert.equal(probes.wrongWeek.body.errorCode??probes.wrongWeek.body.error?.code??probes.wrongWeek.body.code??probes.wrongWeek.body.error,'DF_G4_SCOPE_UNAVAILABLE');assert.equal(probes.foreignCursor.status,400);
    const deniedText=JSON.stringify([probes.foreign.body,probes.wrongWeek.body,probes.foreignCursor.body]);for(const e of initial.results)assert(!deniedText.includes(e.displayName));
    await evidenceTab(page);await page.getByRole('button',{name:/^Minh chứng \(/}).click();await page.getByRole('region',{name:'Danh sách minh chứng',exact:true}).getByRole('row').filter({hasText:'UTH-42'}).first().getByRole('button').click();let dialog=page.getByRole('dialog');await dialog.getByText('Thông tin đối chiếu',{exact:true}).click();await expect(dialog.getByText('Tên tệp nguồn',{exact:true})).toBeVisible();await expect(dialog.getByText('Trích nội dung chuẩn hóa',{exact:true})).toBeVisible();const renderedName=await dialog.getByText('Tên tệp nguồn',{exact:true}).locator('..').locator('dd').innerText();assert(initial.results.some(e=>e.displayName===renderedName));await observer?.capturePair('cr002-evidence-metadata',page);await dialog.getByRole('button',{name:'Đóng chi tiết',exact:true}).click();await page.getByRole('button',{name:/^Công việc \(/}).click();await page.getByRole('button',{name:'Quyết định · UTH-47',exact:true}).click();dialog=page.getByRole('dialog');await dialog.getByText('Thông tin đối chiếu',{exact:true}).click();await expect(dialog.getByText('Lịch sử quyết định và liên kết',{exact:true})).toBeVisible();await expect(dialog.locator('li')).not.toHaveCount(0);await observer?.capturePair('cr002-immutable-decision-history',page);await dialog.getByRole('button',{name:'Đóng chi tiết',exact:true}).click();
    step('CR002_ACTUAL_METADATA_HISTORY_CURSOR_WRONG_ROOT_WEEK_DENIED',{summaries,historyVersions:[probes.first.body.history[0].snapshotVersion,probes.second.body.history[0].snapshotVersion],events:events.map(e=>({action:e.action,targetId:e.targetId,actorRef:e.actorRef})),denied:{foreign:probes.foreign.status,wrongWeek:probes.wrongWeek.status,foreignCursor:probes.foreignCursor.status}});assert.equal(evidence.uncaught.length,0);assert.equal(evidence.boundaryViolations.length,0);evidence.status='PASS_NEW_CR002_REAL_AUTHORIZED_METADATA_CURSOR_DENIALS';save();console.log(JSON.stringify({mode,result:evidence.status,evidence:`browser-${mode}-${attempt}.json`}));await closeObservedBrowser();browser=null;process.exit(0);
  }
  if(mode==='shell-only') {
    const student=await pageFor();await student.page.goto(base+'/thuc-tap/bao-cao-danh-gia');
    await expect(student.page.locator('.swr-toolbar strong')).toHaveText('Báo cáo tuần');
    await student.page.getByRole('button',{name:'Nộp báo cáo tuần',exact:true}).waitFor();await observer?.capturePair('shell-student-report',student.page);
    const mentor=await pageFor('mentor');await mentor.page.goto(base+'/workspace/cases/'+fixture.caseId);
    await mentor.page.getByRole('tab',{name:'Báo cáo',exact:true}).waitFor();await observer?.capturePair('shell-mentor-case',mentor.page);
    evidence.status='PASS_SCOPED_READ_ONLY_SHELL';observer?.finish(evidence.status,evidence);save();await closeObservedBrowser();browser=null;process.exit(0);
  }
  if(mode==='mentor-layout') {
    phase='REAL_SUBMITTED_MENTOR_FORM_FOCUS_LAYOUT';const {page}=await pageFor('mentor');
    for(const width of [1366,1920])for(const zoom of [1,1.25,1.5]) {
      await page.setViewportSize({width,height:width===1366?768:1080});await page.goto(base+'/workspace/cases/'+fixture.caseId);
      await page.getByRole('tab',{name:'Báo cáo',exact:true}).click();await page.locator('.wr-student-picker button').click();await page.locator('.wr-week-list button').click();
      const field=page.getByLabel('Nhận xét báo cáo',{exact:true});await field.waitFor();await page.evaluate(zoom=>{document.documentElement.style.zoom=String(zoom);},zoom);
      await observer?.capture('mentor-initial-'+width+'-csszoom-'+zoom,page);
      await field.fill('Đã đối chiếu nội dung có dấu, cần giữ cả nhãn và hành động gửi trong khung hình.');
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      const geometry=await field.evaluate(node=>{const form=node.closest('form'),rect=e=>{const b=e.getBoundingClientRect();return {top:b.top,bottom:b.bottom,height:b.height};};const button=form.querySelector('button:not([type=button])'),b=button.getBoundingClientRect();return {viewport:innerHeight,headerBottom:document.querySelector('.topbar')?.getBoundingClientRect().bottom??0,form:rect(form),label:rect(node.closest('label')),field:rect(node),button:rect(button),buttonHit:button.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))};});
      assert(geometry.field.top>=geometry.headerBottom&&geometry.label.top>=geometry.headerBottom&&geometry.field.bottom<=geometry.viewport+1&&geometry.button.bottom<=geometry.viewport+1&&geometry.buttonHit,'Mentor field, label and submit must be visible together after focus');
      await page.getByRole('button',{name:'Gửi nhận xét báo cáo',exact:true}).click({trial:true});await observer?.capture('mentor-focused-'+width+'-csszoom-'+zoom,page);await field.fill('');step('MENTOR_FOCUS_PRESERVES_FIELD_LABEL_AND_ACTIONS',{width,cssZoom:zoom,...geometry});
    }
    evidence.status='PASS_SCOPED_REAL_MENTOR_FORM_LAYOUT_NO_REVIEW_WRITE';save();await closeObservedBrowser();process.exit(0);
  }
  if(mode==='long-layout-contract') {
    phase='COMPONENT_FIXTURE_ONLY_NOT_RUNTIME_BUSINESS_PROOF';const {page}=await pageFor();const initial=await dataflowPage(page);
    const text=('Kiểm chứng nội dung tiếng Việt có dấu, tên nhiều từ và chuỗi liền: '+'MinhChứng'.repeat(24));
    let body={...initial,works:initial.works.map(row=>({...row,title:text})),results:initial.results.map(row=>({...row,title:text}))};
    let writes=0;await page.route('**/api/v1/dataflow/**',async route=>{
      if(route.request().method()!=='GET'){writes++;return route.abort('blockedbyclient');}
      if(new URL(route.request().url()).pathname==='/api/v1/dataflow/work-preview')return route.fulfill({status:200,json:body});
      return route.continue();
    });
    for(const count of [1,120])for(const width of [1366,1920]) {
      body={...body,works:Array.from({length:count},(_,index)=>({...initial.works[0],workId:index===0?initial.works[0].workId:randomUUID(),workRef:'UTH-LONG-'+index,title:text})),results:initial.results.map(row=>({...row,title:text}))};
      await page.setViewportSize({width,height:width===1366?768:1080});await page.reload();await page.getByText('Hai nguồn minh chứng',{exact:true}).waitFor();await evidenceTab(page);
      await expect(page.getByRole('button',{name:'Công việc ('+count+')',exact:true})).toBeVisible();
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth+1),false);
      const opener=page.getByRole('button',{name:'Quyết định · UTH-LONG-0',exact:true});await opener.click();const drawer=page.getByRole('dialog');
      await drawer.getByRole('button',{name:'Loại khỏi báo cáo',exact:true}).click();const reason=drawer.getByLabel('Lý do quyết định',{exact:true});await expect(reason).toBeFocused();
      const longReason=('Lý do kiểm chứng có dấu và nội dung dài. '.repeat(12)).normalize('NFC');assert([...longReason].length<=500);await reason.fill(longReason);
      const before=await page.evaluate(()=>scrollY);await drawer.getByRole('button',{name:'Loại khỏi báo cáo',exact:true}).click();assert.equal(await page.evaluate(()=>scrollY),before);
      const geometry=await drawer.evaluate(node=>{const footer=node.querySelector('footer').getBoundingClientRect(),button=node.querySelector('footer button').getBoundingClientRect();return {footerBottom:footer.bottom,height:innerHeight,buttonHit:!!document.elementFromPoint(button.x+button.width/2,button.y+button.height/2)?.closest('button')};});
      assert(geometry.footerBottom<=geometry.height+1&&geometry.buttonHit);await observer?.capture('component-fixture-'+count+'-rows-'+width, page);
      await page.keyboard.press('Escape');page.once('dialog',dialog=>dialog.accept());await page.getByRole('button',{name:'Bỏ đề xuất',exact:true}).click();
      step('COMPONENT_FIXTURE_LONG_TEXT_NO_BUSINESS_WRITES',{width,rows:count,reasonCodepoints:[...longReason].length,...geometry});
    }
    await page.unroute('**/api/v1/dataflow/**');const after=await overview(page);assert.equal(writes,0);assert.equal(after.commands.length,initial.commands.length);assert.equal(after.history.length,initial.history.length);
    evidence.status='PASS_COMPONENT_FIXTURE_ONLY_NOT_RUNTIME_BUSINESS_PROOF';save();await closeObservedBrowser();process.exit(0);
  }
  if(mode==='ui-gallery') {
    phase='READ_ONLY_UI_GALLERY';const {page}=await pageFor();await dataflowPage(page);await observer?.capturePair('overview',page);
    await evidenceTab(page);await observer?.capturePair('works-table',page);await page.getByRole('button',{name:/^Minh chứng \(/}).click();
    await page.getByRole('region',{name:'Danh sách minh chứng',exact:true}).waitFor();await observer?.capturePair('evidence-table',page);
    await page.getByRole('region',{name:'Danh sách minh chứng',exact:true}).getByRole('button').first().click();await page.getByRole('dialog').waitFor();
    await page.getByRole('dialog').getByText('Thông tin đối chiếu',{exact:true}).click();await observer?.capturePair('evidence-detail-metadata-limit',page);
    step('GALLERY_CLOSE_DETAIL');await page.getByRole('button',{name:'Đóng chi tiết',exact:true}).click();
    step('GALLERY_OPEN_FEEDBACK');await page.getByRole('navigation',{name:'Các vùng DataFlow'}).getByRole('button',{name:'Báo cáo tuần',exact:true}).click();
    const response=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/dataflow/refresh');await page.getByRole('button',{name:'Cập nhật phản hồi',exact:true}).click();assert.equal((await response).status(),200);await idle(page);
    await observer?.capturePair('report-feedback-initial-frame',page);await page.getByText('Lịch sử các bản báo cáo',{exact:true}).click();
    await page.getByText('Lịch sử các bản báo cáo',{exact:true}).scrollIntoViewIfNeeded();await observer?.capturePair('report-history-after-scroll',page);
    evidence.status='PASS_SCOPED_UI_GALLERY_NO_REPORT_WRITES';observer?.finish(evidence.status,evidence);save();await closeObservedBrowser();process.exit(0);
  }
  if(mode==='file-guard-readback') {
    assert.equal(fixture.label,'NEGATIVE');const {page}=await pageFor();await dataflowPage(page);
    await page.getByRole('navigation',{name:'Các vùng DataFlow'}).getByRole('button',{name:'Báo cáo tuần',exact:true}).click();
    const pending=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/dataflow/refresh');await page.getByRole('button',{name:'Cập nhật phản hồi',exact:true}).click();const response=await pending;assert.equal(response.status(),200);const current=(await response.json()).current;assert.equal(current.state,'DRAFT');assert.equal(current.projection.evidenceFileIds.length,1);await idle(page);
    await page.getByRole('link',{name:'Mở UTBridora',exact:true}).click();await page.getByRole('tab',{name:/^Minh chứng/}).click();
    await expect(page.locator('.swr-file small')).toHaveText('Đang chờ quét');await expect(page.getByRole('button',{name:/^Tải minh chứng/})).toBeDisabled();
    const rejected=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/t3/reports/'+current.reportId+'/submit');await page.getByRole('button',{name:'Nộp báo cáo tuần',exact:true}).click();assert.equal((await rejected).status(),409);
    await expect(page.getByRole('alert').filter({hasText:'FILE_NOT_CLEAN'})).toContainText('Kiểm tra trạng thái minh chứng');
    const proof=await page.evaluate(async id=>{const response=await fetch('/api/v1/t3/reports/'+id,{credentials:'include'});return {status:response.status,body:await response.json()};},current.reportId);
    assert.equal(proof.status,200);assert.equal(proof.body.state,'DRAFT');assert.equal(proof.body.version,current.entityVersion);assert.deepEqual(proof.body.evidenceFileIds,current.projection.evidenceFileIds);
    await observer?.capturePair('pending-file-actionable-rejection-no-new-upload',page);step('FILE_NOT_CLEAN_GUIDANCE_AND_EXISTING_DRAFT_VERSION_FILES_PRESERVED',{version:proof.body.version,newUpload:false});evidence.status='PASS_SCOPED_EXISTING_PENDING_FILE_REJECTION';save();await closeObservedBrowser();process.exit(0);
  }
  if(mode==='file-pending') {
    phase='REAL_NATIVE_PENDING_FILE_GUARDS';assert.equal(fixture.label,'COPY_NEGATIVE');
    const {page}=await pageFor();const initial=await dataflowPage(page);assert.equal(initial.commands.length,1);
    await page.getByRole('navigation',{name:'Các vùng DataFlow'}).getByRole('button',{name:'Báo cáo tuần',exact:true}).click();
    const refreshed=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/dataflow/refresh');await page.getByRole('button',{name:'Cập nhật phản hồi',exact:true}).click();
    const observed=await refreshed;assert.equal(observed.status(),200);const feedback=await observed.json();assert.equal(feedback.current.state,'DRAFT');assert.equal(feedback.current.projection.evidenceFileIds.length,0);await idle(page);
    const reportId=feedback.current.reportId;await page.getByRole('link',{name:'Mở UTBridora',exact:true}).click();await page.getByRole('tab',{name:/^Minh chứng/}).click();
    let pdf='%PDF-1.4\n',offsets=[0];const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 180] /Contents 4 0 R /Resources << >> >>','<< /Length 0 >>\nstream\nendstream'];
    objects.forEach((object,index)=>{offsets.push(Buffer.byteLength(pdf));pdf+=(index+1)+' 0 obj\n'+object+'\nendobj\n';});const xref=Buffer.byteLength(pdf);pdf+='xref\n0 5\n0000000000 65535 f \n'+offsets.slice(1).map(offset=>String(offset).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size 5 /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';
    const filePath=path.join(run,'g7-native-pending-synthetic.pdf');fs.writeFileSync(filePath,pdf,{encoding:'ascii',flag:'wx'});
    await page.locator('.swr-upload input[type=file]').setInputFiles(filePath);
    const uploaded=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/files'&&r.request().method()==='POST');await page.getByRole('button',{name:'Tải lên minh chứng',exact:true}).click();
    const accepted=await uploaded;assert.equal(accepted.status(),202);const file=await accepted.json();assert.equal(file.scanStatus,'PENDING');assert.equal(file.resource.resourceId,reportId);
    step('REAL_FILE_UPLOAD_ACCEPTED_202_SCAN_PENDING',{fileId:file.fileId,reportId,bytes:Buffer.byteLength(pdf),noCleanOverride:true});
    const saved=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/t3/reports/'+reportId&&r.request().method()==='PATCH');await page.getByRole('button',{name:'Lưu bản nháp',exact:true}).click();
    const saveResult=await saved;assert.equal(saveResult.status(),200);const draft=await saveResult.json();assert.deepEqual(draft.evidenceFileIds,[file.fileId]);assert.equal(draft.state,'DRAFT');
    await expect(page.locator('.swr-file small')).toHaveText('Đang chờ quét');await expect(page.getByRole('button',{name:/^Tải minh chứng/})).toBeDisabled();
    await observer?.capturePair('native-file-pending-download-disabled',page);
    const submitted=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/t3/reports/'+reportId+'/submit');await page.getByRole('button',{name:'Nộp báo cáo tuần',exact:true}).click();
    const rejected=await submitted;assert.equal(rejected.status(),409);const error=await rejected.json();assert.equal(error.error?.code??error.code??error.errorCode??error.error,'FILE_NOT_CLEAN');
    const proof=await page.evaluate(async({reportId,fileId})=>{const report=await fetch('/api/v1/t3/reports/'+reportId,{credentials:'include'});const metadata=await fetch('/api/v1/files/'+fileId+'/metadata',{credentials:'include'});const content=await fetch('/api/v1/files/'+fileId+'/content',{credentials:'include'});return {reportStatus:report.status,report:await report.json(),metadataStatus:metadata.status,metadata:await metadata.json(),contentStatus:content.status};},{reportId,fileId:file.fileId});
    assert.equal(proof.reportStatus,200);assert.equal(proof.report.state,'DRAFT');assert.equal(proof.report.version,draft.version);assert.deepEqual(proof.report.evidenceFileIds,[file.fileId]);assert.equal(proof.metadataStatus,200);assert.equal(proof.metadata.scanStatus,'PENDING');assert.equal(proof.contentStatus,409);
    await observer?.capturePair('native-file-not-clean-submit-rejected',page);step('REAL_PENDING_FILE_SUBMIT_AND_CONTENT_DENIED_DRAFT_PRESERVED',{reportId,fileId:file.fileId,version:draft.version,submitStatus:409,contentStatus:409,scanStatus:'PENDING'});
    evidence.status='PASS_SCOPED_PENDING_FILE_NO_CLEAN_OR_ORDER_CLAIM';observer?.finish(evidence.status,evidence);save();await closeObservedBrowser();process.exit(0);
  }
  if(mode==='native-layout') {
    phase='NATIVE_FORM_LAYOUT_READ_ONLY';
    const {page}=await pageFor();await dataflowPage(page);
    await page.getByRole('navigation',{name:'Các vùng DataFlow'}).getByRole('button',{name:'Báo cáo tuần',exact:true}).click();
    const response=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/dataflow/refresh');await page.getByRole('button',{name:'Cập nhật phản hồi',exact:true}).click();
    const result=await response;assert.equal(result.status(),200);const feedback=await result.json();assert.equal(feedback.current.state,'DRAFT');await idle(page);
    await page.getByRole('link',{name:'Mở UTBridora',exact:true}).click();await page.getByLabel('Việc đã làm',{exact:true}).waitFor();
    await observer?.capturePair('native-initial-frame',page);
    const sections=[['Việc đã làm','completedWork'],['Khó khăn','difficulties'],['Kế hoạch tiếp theo','nextPlan']];
    for(const width of [1366,1920]) {
      await page.setViewportSize({width,height:width===1366?768:1080});
      for(const [label,key] of sections) {
        await page.locator('.swr-content-sections').getByRole('button',{name:label,exact:true}).click();
        const field=page.getByLabel(label,{exact:true});await expect(field).toHaveValue(feedback.current.projection[key]);await field.scrollIntoViewIfNeeded();await field.focus();
        await observer?.capture('native-field-'+key+'-'+width,page);
        const layout=await field.evaluate(node=>{const r=node.getBoundingClientRect(),labelNode=node.labels[0],label=labelNode.getBoundingClientRect(),button=document.querySelector('.swr-action-bar button:last-child'),b=button.getBoundingClientRect(),hit=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2),fieldHit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2),labelHit=document.elementFromPoint(label.x+label.width/2,label.y+label.height/2);return {field:{top:r.top,bottom:r.bottom,hit:fieldHit===node,labelTop:label.top,labelHit:labelHit===labelNode||labelNode.contains(labelHit)},action:{top:b.top,bottom:b.bottom,hit:hit===button||button.contains(hit)},viewport:innerHeight,pageY:scrollY};});
        assert(layout.action.top>=0&&layout.action.bottom<=layout.viewport+1&&layout.action.hit,'Native action must stay reachable without force');
        assert(layout.field.hit&&layout.field.labelHit&&layout.field.labelTop>=0&&layout.field.bottom<=layout.viewport+1,'Focused native field and label must remain accessible');
        step('NATIVE_SECTION_VALUE_AND_ACTION_VISIBLE',{width,section:key,...layout});
      }
    }
    await expect(page.getByRole('button',{name:'Lưu bản nháp',exact:true})).toBeDisabled();
    evidence.status='PASS_SCOPED_NATIVE_FORM_READ_ONLY';observer?.finish(evidence.status,evidence);save();await closeObservedBrowser();browser=null;process.exit(0);
  }
  if(mode==='account-switch') {
    phase='SAME_PROFILE_ACCOUNT_SWITCH';
    const {page}=await pageFor();const before=await dataflowPage(page);await evidenceTab(page);
    await decision(page,'UTH-42','Giải quyết mâu thuẫn','Đề xuất riêng chỉ trong phiên tài khoản đầu.','OPEN');
    const signOut=async()=>{
      await page.locator('.workspace-account-trigger').click();page.once('dialog',dialog=>dialog.accept());
      const response=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/auth/logout');await page.getByRole('button',{name:'Đăng xuất',exact:true}).click();
      assert([200,204].includes((await response).status()));await page.locator('input[type=email]').first().waitFor();await expect(page.locator('.dataflow-shell')).toHaveCount(0);
    };
    const signIn=async(role,subject)=>{
      observer?.actor(page,role);step('SAME_PROFILE_LOGIN_'+role.toUpperCase());
      await page.locator('input[type=email]').first().fill(role==='mentor'?subject.mentorEmail:subject.studentEmail);
      await page.locator('input[type=password]').first().fill(role==='mentor'?credentials.mentorPassword:credentials.studentPassword);
      const response=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/auth/login'&&r.request().method()==='POST');await page.getByRole('button',{name:'Đăng nhập',exact:true}).click();assert.equal((await response).status(),200);
      const viewer=await page.evaluate(async()=>{const r=await fetch('/api/v1/auth/me',{credentials:'include'});return {status:r.status,body:await r.json()};});
      assert.equal(viewer.status,200);assert.equal(viewer.body.userId,role==='mentor'?subject.mentor:subject.subject);
    };
    await signOut();await signIn('mentor',fixture);await page.goto(base+'/thuc-tap/dataflow');
    await expect(page.locator('.dataflow-table-region')).toHaveCount(0);
    const denied=await page.evaluate(async fixture=>(await fetch('/api/v1/dataflow/work-preview?'+new URLSearchParams({caseId:fixture.caseId,weekStart:fixture.week,view:'overview',limit:'20'}),{credentials:'include'})).status,fixture);
    assert([403,404].includes(denied));await observer?.capture('switched-mentor-no-student-data',page);
    await signOut();const other=JSON.parse(fs.readFileSync(path.join(run,'fixture-intent.json'))).scopes.find(s=>s.label===(gatecRun?'GATEC_NEGATIVE':'NEGATIVE'));assert.notEqual(other.subject,fixture.subject);
    await signIn('student-secondary',other);await page.goto(base+'/thuc-tap/dataflow');await page.getByText('Hai nguồn minh chứng',{exact:true}).waitFor();
    await expect(page.getByLabel('Hồ sơ thực tập',{exact:true})).toHaveValue(other.caseId);await expect(page.getByRole('button',{name:'Bỏ đề xuất',exact:true})).toHaveCount(0);
    await observer?.capturePair('switched-student-own-scope',page);
    const after=await page.evaluate(async fixture=>{const r=await fetch('/api/v1/dataflow/work-preview?'+new URLSearchParams({caseId:fixture.caseId,weekStart:fixture.week,view:'overview',limit:'20'}),{credentials:'include'});return {status:r.status,body:await r.json()};},fixture);
    assert([403,404].includes(after.status));step('SAME_PROFILE_STUDENT_MENTOR_OTHER_STUDENT_NO_SCOPE_OR_PROPOSAL_LEAK',{priorCommands:before.commands.length,priorSnapshots:before.history.length,deniedOldCase:after.status});
    evidence.status='PASS_SCOPED_SAME_PROFILE_ACCOUNT_SWITCH';observer?.finish(evidence.status,evidence);save();await closeObservedBrowser();browser=null;process.exit(0);
  }
  if(mode==='drawer-contract') {
    const {page}=await pageFor();const initial=await dataflowPage(page);
    for(const width of [1366,1920]) {
      await page.setViewportSize({width,height:width===1366?768:1080});await evidenceTab(page);
      const opener=page.getByRole('button',{name:'Quyết định · UTH-42',exact:true});await opener.click();
      const drawer=page.getByRole('dialog');await drawer.waitFor({state:'visible'});
      await drawer.getByRole('button',{name:'Loại khỏi báo cáo',exact:true}).click();
      await expect(drawer.getByRole('alert')).toBeVisible();
      const reason=drawer.getByLabel('Lý do quyết định',{exact:true});await expect(reason).toBeFocused();
      await reason.fill('Lý do loại riêng, không dùng cho giải quyết mâu thuẫn.');
      await drawer.getByLabel('Thao tác quyết định').selectOption('resolve');await expect(reason).toHaveValue('');
      await reason.fill('Lý do đối soát riêng cho hai trạng thái.');
      await drawer.getByLabel('Thao tác quyết định').selectOption('selection');await expect(reason).toHaveValue('Lý do loại riêng, không dùng cho giải quyết mâu thuẫn.');
      await drawer.getByLabel('Thao tác quyết định').selectOption('resolve');await expect(reason).toHaveValue('Lý do đối soát riêng cho hai trạng thái.');
      const layout=await drawer.evaluate(node=>{const rect=e=>{const r=e.getBoundingClientRect();return {top:r.top,bottom:r.bottom,height:r.height};};return {viewport:innerHeight,pageY:scrollY,dialog:rect(node),head:rect(node.querySelector('header')),foot:rect(node.querySelector('footer')),textareas:node.querySelectorAll('textarea').length};});
      assert.equal(layout.textareas,1);assert(layout.head.top>=0&&layout.foot.bottom<=layout.viewport+1,'Drawer header/footer must fit actual viewport');
      await observer?.capture('drawer-reasons-'+width,page);
      await drawer.getByRole('button',{name:'Giải quyết mâu thuẫn',exact:true}).click();assert.equal(await page.evaluate(()=>scrollY),layout.pageY,'Short decision must not scroll the background page');
      page.once('dialog',dialog=>dialog.accept());await page.keyboard.press('Escape');await expect(drawer).toHaveCount(0);await expect(opener).toBeFocused();
      page.once('dialog',dialog=>dialog.accept());await page.getByRole('button',{name:'Bỏ đề xuất',exact:true}).click();
      step('DRAWER_SEPARATE_REASONS_ERROR_FOCUS_VIEWPORT_AND_ESCAPE',{width,...layout});
    }
    const after=await overview(page);assert.equal(after.commands.length,initial.commands.length);assert.equal(after.history.length,initial.history.length);
    evidence.status='PASS_SCOPED_DRAWER_NO_PERSISTENCE';observer?.finish(evidence.status,evidence);save();await closeObservedBrowser();browser=null;process.exit(0);
  }
  if(mode==='visual-survey') {
    const {page}=await pageFor();const initial=await dataflowPage(page);assert.equal(initial.commands.length,0);assert.equal(initial.history.length,0);
    await observer?.capturePair('survey-overview',page,{fullPage:true});await evidenceTab(page);await observer?.capturePair('survey-evidence',page,{fullPage:true});
    await decision(page,'UTH-42','Giải quyết mâu thuẫn','Đối chiếu hai nguồn cho lượt kiểm giao diện.','IN_PROGRESS');
    await decision(page,'UTH-47','Loại khỏi báo cáo','Mục khảo sát được loại trong đề xuất kiểm giao diện.');
    await page.getByRole('navigation',{name:'Các vùng DataFlow'}).getByRole('button',{name:'Báo cáo tuần',exact:true}).click();
    const response=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/dataflow/confirmations'&&r.request().postDataJSON()?.mode==='PREVIEW');
    await page.getByRole('button',{name:'Xem trước',exact:true}).click();assert.equal((await response).status(),200);await idle(page);
    await observer?.capturePair('survey-preview-consent',page,{fullPage:true});
    page.once('dialog',dialog=>dialog.accept());await page.getByRole('button',{name:'Bỏ đề xuất',exact:true}).click();
    const after=await overview(page);assert.equal(after.commands.length,0);assert.equal(after.history.length,0);
    evidence.status='PASS_SCOPED_VISUAL_SURVEY_NO_CONFIRM_OR_HANDOFF';observer?.finish(evidence.status,evidence);save();await closeObservedBrowser();browser=null;process.exit(0);
  }
  if(mode==='copy-file-feedback'){
    assert.equal(fixture.label,'COPY_NEGATIVE');const input=JSON.parse(fs.readFileSync(path.join(run,'copy-file-scan-clean-input.json')));const ids=[...input.fileIds].reverse();const {page}=await pageFor();await dataflowPage(page);await page.getByRole('navigation',{name:'Các vùng DataFlow'}).getByRole('button',{name:'Báo cáo tuần',exact:true}).click();const pending=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/dataflow/refresh');await page.getByRole('button',{name:'Cập nhật phản hồi',exact:true}).click();const r=await pending;assert.equal(r.status(),200);const b=await r.json();assert.equal(b.current.reportId,input.reportId);assert.equal(b.current.state,'SUBMITTED');assert.equal(b.current.entityVersion,6);assert.deepEqual(b.current.projection.evidenceFileIds,ids);await idle(page);await expect(page.getByRole('button',{name:'Cập nhật bản nháp',exact:true}).and(page.locator(':enabled'))).toHaveCount(0);step('COPY_SUBMITTED_FILE_ORDER_CURRENT_REFRESH_NO_WRITER',{reportId:input.reportId,version:b.current.entityVersion,fileIds:b.current.projection.evidenceFileIds,comparison:b.comparison});
    const m=await pageFor('mentor');const proof=await m.page.evaluate(async({group,ids})=>{const a=await (await fetch('/api/v1/t3/context-assignments/me',{credentials:'include'})).json();const active=a.find(x=>x.kind==='MENTOR'&&x.scope.groupId===group);if(!active)throw Error('No current Mentor assignment');const files=[];for(const id of ids){const meta=await fetch('/api/v1/files/'+id+'/metadata',{credentials:'include',headers:{'X-Context-Assignment-Id':active.id}});const content=await fetch('/api/v1/files/'+id+'/content',{credentials:'include',headers:{'X-Context-Assignment-Id':active.id}});files.push({id,metadataStatus:meta.status,contentStatus:content.status,bytes:(await content.arrayBuffer()).byteLength});}return {assignment:active.id,files};},{group:fixture.group,ids});assert(proof.files.every(x=>x.metadataStatus===200&&x.contentStatus===200&&x.bytes===450));step('CURRENT_ASSIGNED_MENTOR_CLEAN_FILES_READ_ALLOWED',proof);assert(!evidence.network.some(x=>x.method==='POST'&&x.path==='/api/v1/dataflow/handoffs'));evidence.status='PASS_NEW_SUBMITTED_CLEAN_FILE_FEEDBACK_AND_CURRENT_MENTOR_ACCESS';save();await closeObservedBrowser();browser=null;process.exit(0);
  }
  if(mode==='copy-cold-read'){
    assert.equal(fixture.label,'COPY_REHEARSAL');const {page}=await pageFor();const before=await dataflowPage(page);const ids=before.commands.map(x=>x.commandId).sort(),snapshots=before.history.map(x=>x.snapshotId).sort();const pin=JSON.parse(fs.readFileSync(path.join(run,'resources.json'))).after.find(x=>x.service==='dataflow');const x=JSON.parse(execFileSync('docker',['inspect',pin.id],{encoding:'utf8'}))[0];assert.equal(x.Config.Labels['dev.g7.owner'],intent.ownerId);assert.equal(x.Config.Labels['dev.g7.run'],intent.runId);assert.equal(x.Image,pin.image);stoppedDataflow=pin.id;execFileSync('docker',['stop','--time','30',pin.id],{stdio:'pipe'});
    const read=async()=>page.evaluate(async f=>{const start=performance.now();const r=await fetch('/api/v1/dataflow/work-preview?'+new URLSearchParams({caseId:f.caseId,weekStart:f.week,view:'overview',limit:'20'}),{credentials:'include',cache:'no-store'});let b;try{b=await r.json();}catch{}return {status:r.status,code:b?.error?.code??b?.code??null,requestId:r.headers.get('X-Correlation-ID')??r.headers.get('X-Request-ID'),milliseconds:performance.now()-start,commands:b?.commands?.map(x=>x.commandId).sort(),snapshots:b?.history?.map(x=>x.snapshotId).sort()};},fixture);
    const down=await read();assert.equal(down.status,503);step('REAL_GET001_WITH_OWN_DF_STOPPED',{...down,expectedOutage:true});await restoreDataflow();const samples=[];for(let k=0;k<3;k++){const row=await read();samples.push(row);if(row.status===200){assert.deepEqual(row.commands,ids);assert.deepEqual(row.snapshots,snapshots);break;}assert.equal(row.status,503);await page.waitForTimeout(1000);}assert.equal(samples.at(-1).status,200);step('BOUNDED_POST_RESTART_GET001_READS',{samples,transientReproduced:samples.some(x=>x.status===503),rootCause:samples.some(x=>x.status===503)?'UNKNOWN_CAPTURED_CODE_AND_TIMING':'NOT_REPRODUCED_NO_FIX_CLAIM',healthProbe:'TLS_LIVENESS_NOT_FULL_BUSINESS_READINESS',mutationsOrWriterRetries:0});const refreshed=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/dataflow/work-preview');await page.getByRole('button',{name:'Làm mới dữ liệu',exact:true}).click();assert.equal((await refreshed).status(),200);await observer?.capturePair('copy-cold-get001-restored-no-writer',page);evidence.status='PASS_SCOPED_OUTAGE_AND_BOUNDED_READ_RECOVERY';save();await closeObservedBrowser();browser=null;process.exit(0);
  }
  if(['copy-file-clean-inputs','copy-file-second','copy-file-clean-order'].includes(mode)){
    assert.equal(fixture.label,'COPY_NEGATIVE');const {page}=await pageFor();await dataflowPage(page);await page.getByRole('navigation',{name:'Các vùng DataFlow'}).getByRole('button',{name:'Báo cáo tuần',exact:true}).click();const pending=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/dataflow/refresh');await page.getByRole('button',{name:'Cập nhật phản hồi',exact:true}).click();const response=await pending;assert.equal(response.status(),200);const current=(await response.json()).current;assert.equal(current.state,'DRAFT');const reportId=current.reportId;
    await page.getByRole('link',{name:'Mở UTBridora',exact:true}).click();await page.getByRole('tab',{name:/^Minh chứng/}).click();
    if(mode==='copy-file-clean-inputs'){
      assert.equal(current.projection.evidenceFileIds.length,2);const retained=[...current.projection.evidenceFileIds];for(let i=0;i<2;i++)await page.getByRole('button',{name:/^Gỡ minh chứng/}).first().click();const ids=[];const bytes=fs.readFileSync(path.join(run,'g7-native-pending-synthetic.pdf'));
      for(let i=0;i<2;i++){const filePath=path.join(run,'g7-native-clean-'+i+'-synthetic.pdf');fs.writeFileSync(filePath,Buffer.concat([bytes,Buffer.from('% clean candidate '+i+'\n')]),{flag:'wx'});await page.locator('.swr-upload input[type=file]').setInputFiles(filePath);const upload=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/files'&&r.request().method()==='POST');await page.getByRole('button',{name:'Tải lên minh chứng',exact:true}).click();const result=await upload;assert.equal(result.status(),202);const file=await result.json();assert.equal(file.scanStatus,'PENDING');ids.push(file.fileId);await expect(page.locator('.swr-file')).toHaveCount(i+1);}
      const saved=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/t3/reports/'+reportId&&r.request().method()==='PATCH');await page.getByRole('button',{name:'Lưu bản nháp',exact:true}).click();const result=await saved;assert.equal(result.status(),200);const draft=await result.json();assert.deepEqual(draft.evidenceFileIds,ids);await page.getByRole('button',{name:'Kiểm tra trạng thái minh chứng',exact:true}).click();await expect(page.locator('.swr-file small')).toHaveText(['Đang chờ quét','Đang chờ quét']);fs.writeFileSync(path.join(run,'copy-file-scan-clean-input.json'),JSON.stringify({runId:intent.runId,serverUuid:'04e96fd8-0664-11f2-b437-be751dd01959',fileIds:ids,reportId,version:draft.version,oldFileRowsRetained:retained},null,2),{flag:'wx'});step('NEW_PAIR_PENDING_AFTER_FIXED_SCHEDULER_NO_BACKGROUND_CLAIMS',{reportId,fileIds:ids,retainedFiles:retained,version:draft.version});evidence.status='PASS_TWO_FRESH_PENDING_FILES_OLD_ROWS_RETAINED';
    }else if(mode==='copy-file-second'){
      assert.equal(current.projection.evidenceFileIds.length,1);const source=path.join(run,'g7-native-pending-synthetic.pdf'),second=path.join(run,'g7-native-second-synthetic.pdf');const bytes=fs.readFileSync(source);fs.writeFileSync(second,Buffer.concat([bytes,Buffer.from('% synthetic second file\n')]),{flag:'wx'});await page.locator('.swr-upload input[type=file]').setInputFiles(second);const upload=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/files'&&r.request().method()==='POST');await page.getByRole('button',{name:'Tải lên minh chứng',exact:true}).click();const accepted=await upload;assert.equal(accepted.status(),202);const file=await accepted.json();assert.equal(file.scanStatus,'PENDING');const saved=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/t3/reports/'+reportId&&r.request().method()==='PATCH');await page.getByRole('button',{name:'Lưu bản nháp',exact:true}).click();const result=await saved;assert.equal(result.status(),200);const draft=await result.json();assert.deepEqual(draft.evidenceFileIds,[...current.projection.evidenceFileIds,file.fileId]);fs.writeFileSync(path.join(run,'copy-file-scan-input.json'),JSON.stringify({runId:intent.runId,serverUuid:'04e96fd8-0664-11f2-b437-be751dd01959',fileIds:draft.evidenceFileIds,reportId,version:draft.version},null,2),{flag:'wx'});step('SECOND_REAL_UPLOAD_PENDING_ORDER_SAVED',{reportId,fileIds:draft.evidenceFileIds,version:draft.version});evidence.status='PASS_TWO_REAL_PENDING_FILES_ORDERED';
    }else{
      const input=JSON.parse(fs.readFileSync(path.join(run,'copy-file-scan-clean-input.json')));assert.equal(reportId,input.reportId);assert.deepEqual(current.projection.evidenceFileIds,input.fileIds);await page.getByRole('button',{name:'Kiểm tra trạng thái minh chứng',exact:true}).click();await expect(page.locator('.swr-file small')).toHaveText(['Đã kiểm tra','Đã kiểm tra']);const proof=await page.evaluate(async({reportId,ids})=>{const {send}=await import('/src/api.ts');const r=await fetch('/api/v1/t3/reports/'+reportId,{credentials:'include'});const before=await r.json();const files=[];for(const id of ids){const m=await fetch('/api/v1/files/'+id+'/metadata',{credentials:'include'});const b=await m.json();const c=await fetch('/api/v1/files/'+id+'/content',{credentials:'include'});const size=(await c.arrayBuffer()).byteLength;files.push({id,metadataStatus:m.status,scanStatus:b.scanStatus,contentStatus:c.status,size});}const {newAttempt,executeAttempt}=await import('/src/modules/internship/workflow-api.ts');const after=await executeAttempt(newAttempt('/t3/reports/'+reportId,'PATCH',{expectedVersion:before.version,completedWork:before.completedWork,difficulties:before.difficulties,nextPlan:before.nextPlan,evidenceFileIds:[...ids].reverse()}),undefined,new AbortController().signal);const read=await (await fetch('/api/v1/t3/reports/'+reportId,{credentials:'include'})).json();return {before,after,read,files};},{reportId,ids:input.fileIds});for(const x of proof.files){assert.equal(x.metadataStatus,200);assert.equal(x.scanStatus,'CLEAN');assert.equal(x.contentStatus,200);assert(x.size>0);}assert.deepEqual(proof.read.evidenceFileIds,[...input.fileIds].reverse());assert.equal(proof.read.version,proof.before.version+1);for(const key of ['completedWork','difficulties','nextPlan'])assert.equal(proof.read[key],proof.before[key]);
      const outsider=JSON.parse(fs.readFileSync(path.join(run,'fixture-intent.json'))).scopes.find(x=>x.label==='OWNER_DEMO');const other=await pageFor('student',outsider);const denied=await other.page.evaluate(async({reportId,ids})=>{const results=[];for(const target of ['/t3/reports/'+reportId,...ids.flatMap(id=>['/files/'+id+'/metadata','/files/'+id+'/content'])]){const r=await fetch('/api/v1'+target,{credentials:'include'});results.push({target,status:r.status});}return results;},{reportId,ids:input.fileIds});assert(denied.every(x=>[403,404].includes(x.status)));await other.context.close();await page.reload();await page.getByRole('tab',{name:/^Minh chứng/}).click();await expect(page.locator('.swr-file small')).toHaveText(['Đã kiểm tra','Đã kiểm tra']);await observer?.capturePair('real-clamd-clean-two-files-native',page);step('REAL_CLEAN_DOWNLOAD_ORDER_AND_FOREIGN_DENIAL',{reportId,files:proof.files,orderedIds:proof.read.evidenceFileIds,version:proof.read.version,foreign:denied,apiOrderNotUiReorder:true});const approval=JSON.parse(fs.readFileSync(path.join(run,'authorization-copy-negative-submit.json')));assert(approval.approved&&approval.reportId===reportId);const submit=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/t3/reports/'+reportId+'/submit');await page.getByRole('button',{name:'Nộp báo cáo tuần',exact:true}).click();const submitted=await submit;assert.equal(submitted.status(),200);const submittedBody=await submitted.json();assert.equal(submittedBody.state,'SUBMITTED');assert.deepEqual(submittedBody.evidenceFileIds,proof.read.evidenceFileIds);step('REAL_CLEAN_FILES_NATIVE_SUBMIT_ACCEPTED_ORDER_PRESERVED',{reportId,version:submittedBody.version,fileIds:submittedBody.evidenceFileIds});evidence.status='PASS_REAL_CLAMD_CLEAN_DOWNLOAD_API_ORDER_FOREIGN_DENIED_NATIVE_SUBMIT';
    }
    save();await closeObservedBrowser();browser=null;process.exit(0);
  }
  if(mode==='copy-to-draft'){
    assert.equal(fixture.label,'COPY_NEGATIVE');const {page}=await pageFor();const initial=await dataflowPage(page);assert.equal(initial.commands.length,0);assert.equal(initial.history.length,0);assert.equal(initial.works.length,6);assert.equal(initial.results.length,14);
    await evidenceTab(page);await previewConfirm(page,6,14);await idle(page);const pending=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/dataflow/handoffs'),observed=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/dataflow/refresh');await page.getByRole('button',{name:'Chuyển bản nháp',exact:true}).click();const response=await pending;assert.equal(response.status(),201);const delivered=await response.json();assert.equal((await observed).status(),200);await idle(page);await readNativeReport(page,delivered);step('COPY_NEGATIVE_REAL_CREATE_FOR_FILE_TESTS',{reportId:delivered.receipt.reportId});evidence.status='PASS_NEW_COPY_NEGATIVE_REAL_DRAFT';save();await closeObservedBrowser();browser=null;process.exit(0);
  }
  if(mode==='copy-rehearse'){
    await copyRehearse();evidence.status='PASS_NEW_COPIED_MASKED_NATIVE_REAL_NIFI_E2E';save();observer?.finish(evidence.status,evidence);
    console.log(JSON.stringify({mode,result:evidence.status,seconds:evidence.autoRehearsalSeconds,evidence:`browser-${mode}-${attempt}.json`}));
    await closeObservedBrowser();browser=null;process.exit(0);
  }
  if(mode==='rehearse'){
    await rehearse();evidence.status='PASS_SCOPED_AUTO_REHEARSAL';save();observer?.finish(evidence.status,evidence);
    console.log(JSON.stringify({mode,result:evidence.status,seconds:evidence.autoRehearsalSeconds,evidence:`browser-${mode}-${attempt}.json`}));
    await closeObservedBrowser();browser=null;process.exit(0);
  }
  if (mode === 'demo' || mode === 'demo-readiness') {
    const student=await pageFor(); await dataflowPage(student.page);
    const mentor=await pageFor('mentor'); await mentor.page.goto(base+'/workspace/cases/'+fixture.caseId);
    const assignments=await mentor.page.evaluate(async()=>{
      const response=await fetch('/api/v1/t3/context-assignments/me',{credentials:'include',cache:'no-store'});
      return {status:response.status,body:await response.json()};
    });
    assert.equal(assignments.status,200);assert(assignments.body.some(item=>item.kind==='MENTOR'&&item.scope.groupId===fixture.group));
    await mentor.page.getByRole('tab',{name:'Báo cáo',exact:true}).waitFor();
    step('DEMO_STUDENT_TWO_SOURCES_AND_NATIVE_MENTOR_SCOPE_VERIFIED_NO_AUTO_WRITES');
    if(mode==='demo-readiness') {
      evidence.status='PASS_SCOPED_DEMO_SETUP_ONLY';step('COMPLETE');
      console.log(JSON.stringify({mode,result:evidence.status,evidence:`browser-${mode}-${attempt}.json`}));
      await closeObservedBrowser();browser=null;process.exit(0);
    }
    await student.page.bringToFront();
    evidence.status='INTERACTIVE_DEMO_RUNNING';step('DEMO_TWO_REAL_LOGINS_ISOLATED_CONTEXTS_NO_AUTO_WRITES');
    console.log('Demo opened: student DataFlow and separate native Mentor window. Close browser when finished. No acceptance claimed.');
    if(process.env.G7_DEMO_SMOKE_CLOSE==='1') {
      await closeObservedBrowser();browser=null;evidence.status='PASS_HEADFUL_ENTRYPOINT_SMOKE_ONLY';step('AUTOMATED_SMOKE_CLOSED_OWN_BROWSER_NO_MANUAL_ACCEPTANCE');process.exit(0);
    }
    await new Promise(resolve=>browser.once('disconnected',resolve));
    browser=null;evidence.status='INTERACTIVE_DEMO_CLOSED_NO_ACCEPTANCE_CLAIM';step('DEMO_CLOSED');process.exit(0);
  }
  phase = 'LOGIN';
  const { page } = await pageFor(mode === 'revoke-sessions' ? 'admin' : mode.startsWith('mentor-') ? 'mentor' : 'student');
  if (mode === 'revoke-sessions') {
    const status = await page.evaluate(async id => {
      const csrf = await (await fetch('/api/v1/auth/csrf', { credentials: 'include' })).json();
      return (await fetch('/api/v1/admin/users/' + id + '/revoke-sessions', { method: 'PATCH', credentials: 'include',
        headers: { [csrf.headerName]: csrf.token } })).status;
    }, fixture.subject);
    assert.equal(status, 200); step('NEGATIVE_SYNTHETIC_SUBJECT_SESSIONS_REVOKED_BY_REAL_ADMIN_API');
  } else if (mode.startsWith('mentor-')) {
    await page.locator('.topbar').waitFor({state:'visible'});
    await expect(page.locator('main')).toHaveCount(1);
    const assignments = await page.evaluate(async () => {
      const response = await fetch('/api/v1/t3/context-assignments/me', { credentials: 'include', cache: 'no-store' });
      return { status: response.status, body: await response.json() };
    });
    assert.equal(assignments.status, 200);
    step('REAL_CURRENT_MENTOR_ASSIGNMENTS', { count: assignments.body.length });
    assert(assignments.body.some(value => value.kind === 'MENTOR'), 'A current valid native Mentor assignment is required');
    if (mode === 'mentor-negative') {
      const proof = JSON.parse(fs.readFileSync(path.join(run, 'resume-effect-proof.json')));
      const foreign = proof.scopes.find(item=>item.label==='NEGATIVE').nativeReportRevisionRows[0].split('\t')[0];
      const assignment = assignments.body.find(item=>item.kind==='MENTOR'&&item.scope.groupId===fixture.group);
      assert(assignment);
      const result = await page.evaluate(async ({assignmentId, own, foreign}) => {
        const headers={'X-Context-Assignment-Id':assignmentId};
        const read=await fetch('/api/v1/t3/reports/'+foreign,{credentials:'include',headers,cache:'no-store'});
        const preview=await fetch('/api/v1/dataflow/work-preview?'+new URLSearchParams({caseId:own.caseId,weekStart:own.week,view:'overview',limit:'20'}),{credentials:'include',cache:'no-store'});
        return {foreignReport:read.status,studentOnlyDataflow:preview.status};
      },{assignmentId:assignment.id,own:fixture,foreign});
      assert([403,404].includes(result.foreignReport)); assert([403,404].includes(result.studentOnlyDataflow));
      step('REAL_MENTOR_WRONG_SCOPE_REPORT_AND_STUDENT_ONLY_DATAFLOW_DENIED',result);
    } else if (mode === 'mentor-review') {
      phase = 'MENTOR_NATIVE_UI';
      await page.goto(base + '/workspace/cases/' + fixture.caseId);
      await page.getByRole('tab', { name: 'Báo cáo', exact: true }).click();
      await page.locator('.wr-student-picker button').click();
      await page.locator('.wr-week-list button').click();
      await page.getByLabel('Nhận xét báo cáo', { exact: true }).fill('Đã đối chiếu tiến độ và minh chứng tuần; nội dung hoàn thành phù hợp. Tiếp tục kế hoạch kiểm thử tuần tới.');
      const result = page.waitForResponse(value => /\/api\/v1\/t3\/reports\/[^/]+\/reviews$/.test(new URL(value.url()).pathname) && value.request().method() === 'POST');
      await page.getByRole('button', { name: 'Gửi nhận xét báo cáo', exact: true }).click();
      const response = await result; assert.equal(response.status(), 200);
      step('REAL_NATIVE_MENTOR_REVIEW', { status: response.status() });
    } else {
      await page.goto(base + '/workspace/internship/overview');
      await page.getByLabel('Phân công đang làm việc', { exact: true }).waitFor();
    }
    await page.screenshot({ path: path.join(run, 'mentor-inspect-' + attempt + '.png'), fullPage: true });
    evidence.visibleText = scrub((await page.locator('main').innerText()).slice(0, 18000));
  } else if (mode === 'native-manual') {
    phase = 'NATIVE_MANUAL_CONTENT';
    await page.goto(base + '/thuc-tap/bao-cao-danh-gia');
    const field = page.getByLabel('Việc đã làm', { exact: true });
    const original = await field.inputValue();
    const marker = 'G7 synthetic: nội dung sinh viên bổ sung trực tiếp, phải được giữ.';
    assert(!original.includes(marker), 'Manual marker exists: read/reconcile instead of another write');
    await field.fill(original + '\n' + marker);
    const result = page.waitForResponse(value => /\/api\/v1\/t3\/reports\/[^/]+$/.test(new URL(value.url()).pathname) && value.request().method() === 'PATCH');
    await page.getByRole('button', { name: 'Lưu bản nháp', exact: true }).click();
    const response = await result; assert.equal(response.status(), 200);
    const body = await response.json(); assert(body.completedWork.endsWith(marker)); assert.equal(body.revisionNo, 2);
    step('REAL_NATIVE_MANUAL_EDIT', { revision: body.revisionNo, state: body.state, version: body.version });
  } else if (mode === 'native-revision') {
    phase = 'NATIVE_REVISION';
    await page.goto(base + '/thuc-tap/bao-cao-danh-gia');
    await page.getByRole('button', { name: 'Tạo bản sửa', exact: true }).click();
    await page.getByRole('combobox', { name: /^Lý do sửa báo cáo/ }).selectOption('UPDATE_PROGRESS');
    const result = page.waitForResponse(value => /\/api\/v1\/t3\/reports\/[^/]+\/revisions$/.test(new URL(value.url()).pathname) && value.request().method() === 'POST');
    await page.getByRole('button', { name: 'Tạo bản sửa báo cáo', exact: true }).click();
    const response = await result; assert.equal(response.status(), 201); // WeeklyReportController.revisions declares CREATED.
    const body = await response.json(); assert.equal(body.revisionNo, 2); assert.equal(body.state, 'DRAFT');
    step('REAL_NATIVE_REVISION_TWO', { revision: body.revisionNo, state: body.state, version: body.version });
  } else if (mode === 'native-submit' || mode === 'inspect') {
    await page.goto(base + '/thuc-tap/bao-cao-danh-gia');
    await page.getByRole('button', { name: 'Nộp báo cáo tuần', exact: true }).waitFor();
    await page.screenshot({ path: path.join(run, mode + '-' + attempt + '.png'), fullPage: true });
    if (mode === 'native-submit') {
      phase = 'NATIVE_SUBMIT';
      const result = page.waitForResponse(value => /\/api\/v1\/t3\/reports\/[^/]+\/submit$/.test(new URL(value.url()).pathname));
      await page.getByRole('button', { name: 'Nộp báo cáo tuần', exact: true }).click();
      const response = await result; assert.equal(response.status(), 200); step('NATIVE_SUBMIT', { status: response.status() });
    }
  } else {
    phase = 'READ_NATIVE_GATEWAY';
    let value = await dataflowPage(page);
    await page.screenshot({ path: path.join(run, 'dataflow-overview-' + attempt + '.png'), fullPage: true });
    if(mode==='pending') {
      phase='CONTROLLED_REAL_202_HANDOFF_AND_REFRESH';
      assert.equal(intent.testFixtures,true,'Explicit isolated test profile required');
      assert.equal(value.commands.length,0);assert.equal(value.history.length,2,'Prepare a fresh PENDING scope through actual decisions first');
      const secondary=await pageFor();await dataflowPage(secondary.page);
      await page.getByRole('navigation',{name:'Các vùng DataFlow'}).getByRole('button',{name:'Báo cáo tuần',exact:true}).click();
      await page.getByText('Lịch sử bản xác nhận',{exact:true}).click();await page.getByRole('button',{name:'Chọn bản 2',exact:true}).click();
      const faultRoot=path.join(privateRoot,'native-faults');assert.equal(fs.readFileSync(path.join(faultRoot,'.g7-owner'),'utf8'),intent.ownerId);
      let binding,armFailure;
      await page.route('**/api/v1/dataflow/handoffs',async route=>{
        try {
          binding=route.request().postDataJSON();assert.equal(binding.caseId,fixture.caseId);
          fs.writeFileSync(path.join(faultRoot,'arm.json'),JSON.stringify({ownerId:intent.ownerId,runId:intent.runId,caseId:fixture.caseId,commandId:binding.commandId}));
          await route.continue();
        } catch(error) {armFailure=scrub(error.message);await route.abort('failed').catch(()=>{});}
      });
      const written=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/dataflow/handoffs');
      await page.getByRole('button',{name:'Chuyển bản nháp',exact:true}).click();
      const deadline=Date.now()+12000;
      while(!fs.existsSync(path.join(faultRoot,'arrived'))) {
        if(armFailure)throw Error(armFailure);if(Date.now()>deadline)throw Error('Bounded test probe was not reached');
        await new Promise(resolve=>setTimeout(resolve,50));
      }
      assert.equal(fs.readFileSync(path.join(faultRoot,'arrived'),'utf8'),binding.commandId);
      step('REAL_NATIVE_TRANSACTION_HELD_BEFORE_COMMIT_BY_EXPLICIT_G6_TEST_SEAM',{commandId:binding.commandId,defaultProfileEnabled:false});
      try {
        const read=secondary.page.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/dataflow/work-preview');
        await secondary.page.getByRole('button',{name:'Làm mới dữ liệu',exact:true}).click();assert.equal((await read).status(),200);await idle(secondary.page);
        await secondary.page.getByRole('navigation',{name:'Các vùng DataFlow'}).getByRole('button',{name:'Báo cáo tuần',exact:true}).click();
        const unknown=secondary.page.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/dataflow/refresh');
        await recoveryPanel(secondary.page);await secondary.page.getByRole('button',{name:'Đối soát lệnh cũ',exact:true}).click();
        const response=await unknown;assert.equal(response.status(),202);const body=await response.json();assert.equal(body.commitOutcome,'UNVERIFIED');
        await idle(secondary.page);await expect(secondary.page.getByRole('button',{name:'Gửi lại đúng lệnh đã đối soát',exact:true})).toBeDisabled();
        step('REAL_REFRESH_202_UNKNOWN_FENCED_READ_NO_RETRY',{commitOutcome:body.commitOutcome,reason:body.recovery?.reasonCode});
        await observer?.capturePair('pending-unverified-before-commit',secondary.page);
        const pin=JSON.parse(fs.readFileSync(path.join(run,resourceFile))).after.find(item=>item.service==='dataflow');
        const metadata=JSON.parse(execFileSync('docker',['inspect',pin.id],{encoding:'utf8'}))[0];
        assert.equal(metadata.Config.Labels['dev.g7.owner'],intent.ownerId);assert.equal(metadata.Config.Labels['dev.g7.run'],intent.runId);
        stoppedDataflow=pin.id;execFileSync('docker',['stop','--time','30',pin.id],{stdio:'pipe'});
      } finally {fs.writeFileSync(path.join(faultRoot,binding.commandId+'.release'),'release');}
      const response=await written;assert.equal(response.status(),202);const body=await response.json();assert.equal(body.committed,true);assert.equal(body.commitOutcome,'COMMITTED');
      step('REAL_HANDOFF_202_COMMITTED_DELIVERY_OUTAGE',{reportId:body.reportId,commitOutcome:body.commitOutcome});
      await idle(page);await expect(page.getByText(/đã nhận bản nháp\. Đang cập nhật trạng thái/)).toBeVisible();
      await observer?.capturePair('pending-committed-before-delivery',page);
      await restoreDataflow();
      const reconciled=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/dataflow/refresh');
      await recoveryPanel(page);await page.getByRole('button',{name:'Đối soát lệnh cũ',exact:true}).click();const recovered=await reconciled;assert.equal(recovered.status(),200);
      const observation=await recovered.json();assert.equal(observation.commitOutcome,'COMMITTED');assert.equal(observation.current.reportId,body.reportId);
      await idle(page);const final=await overview(page);assert.equal(final.commands.length,1);
      step('REAL_202_RECONCILED_WITH_ONE_COMMAND_ONE_REPORT',{reportId:body.reportId,commandId:binding.commandId});await secondary.context.close();
    } else if (mode === 'decision-only') {
      phase = 'REAL_DECISION_ONLY_AND_UI_400';
      assert.equal(value.commands.length,1); assert.equal(value.history.length,2,'Existing decision-only outputs: reconcile, do not repeat');
      await evidenceTab(page);
      for (const work of value.works) await decision(page,work.workRef,'Loại khỏi báo cáo','Kiểm quyết định không có nội dung báo cáo trên scope kiểm thử riêng.');
      const malformed = route => route.continue({postData:'{'});
      await page.route('**/api/v1/dataflow/confirmations',malformed);
      const invalid=page.waitForResponse(response=>new URL(response.url()).pathname==='/api/v1/dataflow/confirmations');
      await page.getByRole('button',{name:'Xem trước',exact:true}).click();assert.equal((await invalid).status(),400);await idle(page);
      await expect(page.getByText(/Chưa lưu — 6 lựa chọn/)).toBeVisible();
      step('REAL_SERVER_MALFORMED_REQUEST_400_UI_RETAINS_SIX_PROPOSALS',{fault:'REQUEST_BODY_MUTATION_NO_FAKE_RESPONSE'});
      await observer?.capturePair('validation-400-retains-proposal',page);
      await page.unroute('**/api/v1/dataflow/confirmations',malformed);
      const previewed=page.waitForResponse(response=>new URL(response.url()).pathname==='/api/v1/dataflow/confirmations');
      await page.getByRole('button',{name:'Xem trước',exact:true}).click();const previewResponse=await previewed;
      assert.equal(previewResponse.status(),200);const preview=await previewResponse.json();assert.equal(preview.reportReady,false);assert.equal(preview.projection,null);
      await page.getByLabel('Tôi đã kiểm tra nội dung xem trước và muốn lưu bản xác nhận.').check();
      const confirmed=page.waitForResponse(response=>new URL(response.url()).pathname==='/api/v1/dataflow/confirmations'&&response.request().postDataJSON()?.mode==='CONFIRM');
      await page.getByRole('button',{name:'Xác nhận',exact:true}).click();const confirmation=await confirmed;assert.equal(confirmation.status(),201);
      const snapshot=await confirmation.json();assert.equal(snapshot.snapshotKind,'DECISION_ONLY');await idle(page);
      await expect(page.getByRole('button',{name:'Chuyển bản nháp',exact:true})).toBeDisabled();
      step('REAL_DECISION_ONLY_SNAPSHOT_CONFIRMED_HANDOFF_DISABLED',{snapshotVersion:snapshot.snapshotVersion});
      await evidenceTab(page);
      for(const work of value.works) await decision(page,work.workRef,'Khôi phục lựa chọn','Khôi phục sau kiểm thử decision-only, giữ lịch sử mọi quyết định.');
      await previewConfirm(page,6,12);await idle(page);
      const after=await overview(page);assert.equal(after.commands.length,1);assert.equal(after.history.length,4);
      step('RESTORED_ALL_WORKS_WITH_HISTORY_RETAINED_NO_NEW_REPORT_COMMAND');
    } else if (mode === 'native-open') {
      await page.getByRole('navigation', {name:'Các vùng DataFlow'}).getByRole('button',{name:'Báo cáo tuần',exact:true}).click();
      const observed=page.waitForResponse(response=>new URL(response.url()).pathname==='/api/v1/dataflow/refresh');
      await page.getByRole('button',{name:'Cập nhật phản hồi',exact:true}).click(); assert.equal((await observed).status(),200); await idle(page);
      await page.getByRole('link',{name:'Mở UTBridora',exact:true}).click();
      await expect(page).toHaveURL(base+'/thuc-tap/bao-cao-danh-gia');
      assert((await page.getByLabel('Việc đã làm',{exact:true}).inputValue()).includes('G7 synthetic: nội dung sinh viên bổ sung trực tiếp'));
      step('REAL_OPEN_NATIVE_LINK_RETAINS_CURRENT_MANUAL_REVISION');
      evidence.status='PASS_SCOPED';step('COMPLETE');save();
      console.log(JSON.stringify({mode,result:evidence.status,evidence:`browser-${mode}-${attempt}.json`}));
      await closeObservedBrowser();browser=null;process.exit(0);
    } else if (mode === 'session-revoke') {
      phase = 'REAL_ADMIN_SESSION_REVOCATION_CLEARS_UI';
      await evidenceTab(page);
      await decision(page, 'UTH-42', 'Giải quyết mâu thuẫn', 'Đề xuất riêng tư phải bị xóa khi phiên mất quyền.', 'OPEN');
      const admin = await pageFor('admin');
      await admin.page.locator('.workspace-account-trigger').waitFor();
      const revoked = await admin.page.evaluate(async id => {
        const { send } = await import('/src/api.ts');
        try { await send('/admin/users/' + id + '/revoke-sessions', 'PATCH'); return { ok: true }; }
        catch(error) { return { ok:false,status:error.status,code:error.errorCode }; }
      }, fixture.subject);
      step('REAL_CANONICAL_ADMIN_CLIENT_REVOKE_RESULT',{result:revoked});
      assert.equal(revoked.ok,true,'Canonical authenticated client must revoke the owned synthetic student');
      const mutation=evidence.network.filter(r=>r.method==='PATCH'&&r.path==='/api/v1/admin/users/'+fixture.subject+'/revoke-sessions').at(-1);assert.equal(mutation?.status,200);
      const denied = page.waitForResponse(response => new URL(response.url()).pathname === '/api/v1/dataflow/work-preview');
      await page.getByRole('button', { name: 'Làm mới dữ liệu', exact: true }).click();
      assert.equal((await denied).status(), 401);
      await expect(page.locator('.dataflow-table-region')).toHaveCount(0);
      const remaining = await page.evaluate(() => document.querySelector('.dataflow-shell')?.textContent ?? '');
      assert(!remaining.includes('UTH-42')); assert(!remaining.includes('Doanh nghiệp thực hành Duy · NEGATIVE'));
      step('REAL_SESSION_REVOCATION_401_CLEARS_EVIDENCE_PROPOSAL_AND_CONTEXT');
      await admin.context.close();
      evidence.status = 'PASS_SCOPED'; step('COMPLETE'); save();
      console.log(JSON.stringify({mode, result: evidence.status, evidence:`browser-${mode}-${attempt}.json`}));
      await closeObservedBrowser(); browser=null; process.exit(0);
    } else if (mode === 'contrast') {
      phase = 'COMPUTED_TEXT_CONTRAST';
      const samples = [];
      for (const tab of ['Tổng quan tuần', 'Đối soát minh chứng', 'Báo cáo tuần']) {
        await page.getByRole('navigation', { name: 'Các vùng DataFlow' }).getByRole('button', { name: tab, exact: true }).click();
        await page.evaluate(async () => {
          await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
          await Promise.all(document.getAnimations().filter(animation => Number.isFinite(animation.effect?.getComputedTiming().iterations))
            .map(animation => animation.finished.catch(() => {})));
        });
        const measured = await page.evaluate(() => {
          const rgba = value => { const a = value.match(/[\d.]+/g)?.map(Number); return a?.length >= 3 ? [...a.slice(0,3), a[3] ?? 1] : null; };
          const blend = (top, bottom) => top.slice(0,3).map((v,i) => v*top[3]+bottom[i]*(1-top[3]));
          const luminance = c => c.map(v => v/255).map(v => v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4).reduce((sum,v,i)=>sum+v*[0.2126,0.7152,0.0722][i],0);
          const result = [];
          for (const element of document.querySelectorAll('.dataflow-shell *')) {
            if (!element.getClientRects().length || element.closest('[hidden],button:disabled,fieldset:disabled') || ![...element.childNodes].some(n=>n.nodeType===3&&n.textContent.trim())) continue;
            const style=getComputedStyle(element); if(style.visibility!=='visible') continue;
            const foreground=rgba(style.color); if(!foreground) continue;
            const chain=[]; let current=element;
            while(current) { const s=getComputedStyle(current); if(s.backgroundImage!=='none') throw Error('Background image requires separate contrast analysis'); chain.push(rgba(s.backgroundColor)); current=current.parentElement; }
            let background=[255,255,255]; for(const color of chain.reverse()) if(color) background=blend(color,background);
            const color=blend(foreground,background), a=luminance(color), b=luminance(background), ratio=(Math.max(a,b)+0.05)/(Math.min(a,b)+0.05);
            result.push({tag:element.tagName, className:element.className, text:element.textContent.trim().slice(0,70), ratio:Number(ratio.toFixed(3))});
          }
          return result;
        });
        samples.push({ tab, measured });
      }
      step('VISIBLE_COMPUTED_TEXT_CONTRAST_WHITE_CANVAS_ALPHA_COMPOSITED', { samples });
      const failures = samples.flatMap(sample => sample.measured.filter(row=>row.ratio<4.5).map(row=>({tab:sample.tab,...row})));
      assert.deepEqual(failures, [], 'Visible text contrast below4.5');
    } else if (mode === 'recovery' || mode === 'recovery-resume') {
      phase = 'REAL_COMMIT_LOST_ACK_RECOVERY';
      assert.equal(value.commands.length, mode === 'recovery-resume' ? 1 : 0, 'Inspect existing binding; do not replay CREATE');
      assert.equal(value.history.length, 2);
      let binding, delivered, relayFailure, dispatchCount = 0;
      if (mode === 'recovery-resume') {
        const command = value.commands[0]; assert.equal(command.action, 'CREATE'); assert(command.delivery?.reportId);
        binding = { caseId: fixture.caseId, weekStart: fixture.week, commandId: command.commandId, snapshotId: command.snapshotId,
          snapshotVersion: command.snapshotVersion, action: command.action, targetReportId: command.targetReportId, expectedReportVersion: command.expectedReportVersion };
        delivered = { receipt: { reportId: command.delivery.reportId } };
        step('RESUMED_EXISTING_COMMITTED_BINDING_NO_NEW_CREATE', { commandId: command.commandId, reportId: command.delivery.reportId });
      } else {
      await page.getByRole('navigation', { name: 'Các vùng DataFlow' }).getByRole('button', { name: 'Báo cáo tuần', exact: true }).click();
      await page.getByText('Lịch sử bản xác nhận', { exact: true }).click();
      await page.getByRole('button', { name: 'Chọn bản 2', exact: true }).click();
      await page.route('**/api/v1/dataflow/handoffs', async route => {
        try {
          dispatchCount++; binding = route.request().postDataJSON();
          const actual = await new Promise((resolve, reject) => {
            const request = https.request(base + '/api/v1/dataflow/handoffs', { method: 'POST', ca: caBytes,
              rejectUnauthorized: true, headers: route.request().headers() }, response => {
              const chunks = []; let length = 0;
              response.on('data', chunk => { length += chunk.length; if (length > 1048576) response.destroy(Error('Bounded response exceeded')); else chunks.push(chunk); });
              response.on('error', reject);
              response.on('end', () => { try { resolve({ status: response.statusCode, body: JSON.parse(Buffer.concat(chunks).toString('utf8')) }); } catch { reject(Error('Invalid bounded native response')); } });
            });
            request.setTimeout(35000, () => request.destroy(Error('Native relay deadline'))); request.on('error', reject);
            request.end(route.request().postData());
          });
          assert.equal(actual.status, 201); delivered = actual.body;
          step('ACTUAL_NATIVE_COMMIT_201_BROWSER_ACK_DROPPED', { reportId: delivered.receipt.reportId, commandId: binding.commandId });
        } catch (error) { relayFailure = scrub(error.message); }
        finally { await route.abort('failed').catch(() => {}); }
      });
      await page.getByRole('button', { name: 'Chuyển bản nháp', exact: true }).click();
      await idle(page); assert.equal(dispatchCount, 1); assert(!relayFailure, relayFailure); assert(delivered?.receipt.reportId);
      }
      await page.context().close();
      const reopened = await pageFor(); const current = await dataflowPage(reopened.page);
      assert.equal(current.commands.length, 1); assert.equal(current.commands[0].commandId, binding.commandId);
      await reopened.page.getByRole('navigation', { name: 'Các vùng DataFlow' }).getByRole('button', { name: 'Báo cáo tuần', exact: true }).click();
      const observed = reopened.page.waitForResponse(response => new URL(response.url()).pathname === '/api/v1/dataflow/refresh');
      await recoveryPanel(reopened.page);await reopened.page.getByRole('button', { name: 'Đối soát lệnh cũ', exact: true }).click();
      const refreshed = await observed; assert.equal(refreshed.status(), 200); const observation = await refreshed.json();
      assert.equal(observation.commitOutcome, 'COMMITTED'); assert.equal(observation.current.reportId, delivered.receipt.reportId);
      await idle(reopened.page);
      await expect(reopened.page.getByRole('button', { name: 'Gửi lại đúng lệnh đã đối soát', exact: true })).toBeDisabled();
      await expect(reopened.page.getByRole('button', { name: 'Chuyển bản nháp', exact: true })).toBeDisabled();
      const replay = await reopened.page.evaluate(async body => {
        const csrf = await (await fetch('/api/v1/auth/csrf', { credentials: 'include' })).json();
        const send = value => fetch('/api/v1/dataflow/handoffs', { method: 'POST', credentials: 'include', headers: {
          'Content-Type': 'application/json', [csrf.headerName]: csrf.token, 'Idempotency-Key': value.commandId }, body: JSON.stringify(value) });
        const same = await send(body), cached = await same.json();
        const different = await send({ ...body, snapshotVersion: body.snapshotVersion + 1 });
        return { sameStatus: same.status, sameReportId: cached.receipt?.reportId, differentStatus: different.status };
      }, binding);
      assert.equal(replay.sameStatus, 200); // DataflowG6GatewayService.deliver: CREATE replay is HTTP200.
      assert.equal(replay.sameReportId, delivered.receipt.reportId); assert.equal(replay.differentStatus, 409);
      step('REAL_LOST_ACK_CLOSE_REOPEN_RECONCILE_AND_IDEMPOTENT_REPLAY', { dispatchCountBeforeExplicitReplay: dispatchCount,
        reportId: delivered.receipt.reportId, sameKeyReplayStatus: replay.sameStatus, differentBodyStatus: replay.differentStatus,
        dataFrom: 'REAL_SERVER_NO_FABRICATED_RESPONSE' });
      assert.equal(evidence.boundaryViolations.length, 0); assert.equal(evidence.uncaught.length, 0);
      evidence.status = 'PASS_SCOPED'; step('COMPLETE'); save();
      console.log(JSON.stringify({ mode, result: evidence.status, evidence: `browser-${mode}-${attempt}.json` }));
      await closeObservedBrowser(); browser = null; process.exit(0);
    } else if (mode === 'actions') {
      phase = 'NEGATIVE_SCOPE_LINK_RESTORE_TWO_TABS';
      assert.equal(value.commands.length, 0); assert.equal(value.history.length, 0, 'Existing outputs: inspect instead of replay');
      const second = await pageFor(); await dataflowPage(second.page); await evidenceTab(second.page);
      await decision(second.page, 'UTH-42', 'Giải quyết mâu thuẫn', 'Đề xuất từ tab thứ hai trước thay đổi đồng thời.', 'OPEN');
      await evidenceTab(page);
      await decision(page, 'UTH-42', 'Giải quyết mâu thuẫn', 'Đã rà soát tiến độ hoàn tất từ hai nguồn.', 'DONE');
      await decision(page, 'UTH-47', 'Loại khỏi báo cáo', 'Tách công việc mở rộng để kiểm chứng khôi phục sau đó.');
      await page.getByRole('button', { name: /^Minh chứng \(/ }).click();
      await page.getByRole('region', { name: 'Danh sách minh chứng', exact: true }).getByRole('row').filter({ hasText: 'UTH-43' }).first().getByRole('button').click();
      const drawer = page.getByRole('dialog');
      await drawer.getByLabel('Thao tác quyết định').selectOption('link');
      await drawer.getByLabel('Lý do quyết định', { exact: true }).fill('Đối chiếu và xác lập liên kết thủ công trong cùng hồ sơ.');
      await drawer.getByRole('combobox', { name: /^Công việc đích/ }).selectOption(value.works.find(item => item.workRef === 'UTH-43').workId);
      await drawer.getByRole('button', { name: 'Liên kết công việc', exact: true }).click();
      await drawer.getByRole('button', { name: 'Đóng chi tiết', exact: true }).click();
      await previewConfirm(page); await idle(page);
      step('REAL_UI_MANUAL_LINK_RESOLVE_EXCLUDE_CONFIRMED');
      const stale = second.page.waitForResponse(response => new URL(response.url()).pathname === '/api/v1/dataflow/confirmations');
      await second.page.getByRole('button', { name: 'Xem trước', exact: true }).click();
      assert.equal((await stale).status(), 409); await idle(second.page);
      await expect(second.page.getByText(/Dữ liệu đã thay đổi. Đề xuất được giữ/)).toBeVisible();
      await expect(second.page.getByText(/Chưa lưu — 1 lựa chọn/)).toBeVisible();
      step('REAL_TWO_TABS_STALE_409_PRESERVES_PROPOSAL_NO_SILENT_OVERWRITE');
      await evidenceTab(page);
      await decision(page, 'UTH-47', 'Khôi phục lựa chọn', 'Khôi phục công việc sau khi rà lại phạm vi báo cáo.');
      await previewConfirm(page, 6, 12); await idle(page);
      const result = await overview(page);
      const target = result.works.find(item => item.workRef === 'UTH-47');
      assert.equal(result.currentSelection.find(item => item.targetKind === 'WORK' && item.targetId === target.workId).selection, 'INCLUDED');
      assert.equal(result.commands.length, 0); assert.equal(result.history.length, 2);
      step('REAL_UI_RESTORE_CONFIRMED_SIX_WORKS_TWELVE_EVIDENCE_NO_REPORT_COMMAND');
      await second.context.close();
    } else if (mode === 'handoff-existing') {
      phase='EXISTING_CONFIRMED_SNAPSHOT_HANDOFF';
      assert.equal(value.commands.length,0,'Existing command: reconcile, never create a second handoff');assert.equal(value.history.length,2);
      const latest=[...value.history].sort((a,b)=>b.snapshotVersion-a.snapshotVersion)[0];assert.equal(latest.snapshotKind,'REPORT_READY');
      await page.getByRole('navigation',{name:'Các vùng DataFlow'}).getByRole('button',{name:'Báo cáo tuần',exact:true}).click();
      await page.getByText('Lịch sử bản xác nhận',{exact:true}).click();await page.getByRole('button',{name:'Chọn bản '+latest.snapshotVersion,exact:true}).click();
      const write=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/dataflow/handoffs'),observed=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/dataflow/refresh');
      await page.getByRole('button',{name:'Chuyển bản nháp',exact:true}).click();const response=await write;assert.equal(response.status(),201);const delivery=await response.json();assert.equal((await observed).status(),200);await idle(page);await readNativeReport(page,delivery);
      const after=await overview(page);assert.equal(after.commands.length,1);assert.equal(after.history.length,2);assert.equal(after.commands[0].snapshotId,latest.snapshotId);
      await observer?.capturePair('existing-snapshot-handoff',page);step('REAL_EXISTING_SNAPSHOT_CREATE_NO_ADDITIONAL_CONFIRMATION',{snapshotVersion:latest.snapshotVersion});
    } else if (mode === 'outage') {
      phase = 'OWNED_DF_OUTAGE_PROPOSAL_PRESERVATION';
      await evidenceTab(page);
      await decision(page, 'UTH-42', 'Giải quyết mâu thuẫn', 'Kiểm thử giữ đề xuất khi dịch vụ DataFlow tạm gián đoạn.', 'OPEN');
      const prior = page.waitForResponse(response => new URL(response.url()).pathname === '/api/v1/dataflow/confirmations');
      await page.getByRole('button', { name: 'Xem trước', exact: true }).click();
      assert.equal((await prior).status(), 200); await idle(page);
      await page.getByLabel('Tôi đã kiểm tra nội dung xem trước và muốn lưu bản xác nhận.').check();
      const pin = JSON.parse(fs.readFileSync(path.join(run, resourceFile))).after.find(item => item.service === 'dataflow');
      const metadata = JSON.parse(execFileSync('docker', ['inspect', pin.id], { encoding: 'utf8' }))[0];
      assert.equal(metadata.Config.Labels['dev.g7.owner'], intent.ownerId); assert.equal(metadata.Config.Labels['dev.g7.run'], intent.runId);
      assert.equal(metadata.Config.Labels['com.docker.compose.project'], intent.project); assert.equal(metadata.Image, pin.image);
      stoppedDataflow = pin.id;
      execFileSync('docker', ['stop', '--time', '30', pin.id], { stdio: 'pipe' });
      const failed = page.waitForResponse(response => new URL(response.url()).pathname === '/api/v1/dataflow/confirmations');
      await page.getByRole('button', { name: 'Xem trước', exact: true }).click();
      assert.equal((await failed).status(), 503); await idle(page);
      await expect(page.getByRole('region', { name: 'Trạng thái và thao tác' }).getByRole('alert')).toContainText('Chưa lấy được kết quả tin cậy');
      await expect(page.getByText(/Chưa lưu — 1 lựa chọn/)).toBeVisible();
      await expect(page.getByRole('button', { name: 'Xác nhận', exact: true })).toBeDisabled();
      step('REAL_DF_OUTAGE_503_PRESERVES_PROPOSAL_AND_INVALIDATES_PREVIEW');
      await restoreDataflow();
      const retry = page.waitForResponse(response => new URL(response.url()).pathname === '/api/v1/dataflow/confirmations');
      await page.getByRole('button', { name: 'Xem trước', exact: true }).click();
      assert.equal((await retry).status(), 200); await idle(page);
      step('EXPLICIT_PREVIEW_AFTER_OWNED_DF_RECOVERY');
    } else if (mode === 'negative-read') {
      phase = 'REAL_NEGATIVE_HTTP_FROM_BROWSER';
      const foreign = JSON.parse(fs.readFileSync(path.join(run, 'fixture-intent.json'))).scopes.find(item => item.label === (gatecRun ? 'GATEC_NEGATIVE' : 'NEGATIVE'));
      const probes = await page.evaluate(async ({ own, foreign }) => {
        const csrf = await (await fetch('/api/v1/auth/csrf', { credentials: 'include', cache: 'no-store' })).json();
        const read = query => fetch('/api/v1/dataflow/work-preview?' + new URLSearchParams(query), { credentials: 'include', cache: 'no-store' });
        const common = { caseId: own.caseId, weekStart: own.week, view: 'overview', limit: '20' };
        const out = [];
        for (const [name, query] of [
          ['WRONG_STUDENT_CASE', { ...common, caseId: foreign.caseId }],
          ['INVALID_CASE_UUID', { ...common, caseId: 'invalid' }],
          ['INVALID_CURSOR', { ...common, cursor: '*invalid*' }],
          ['NON_MONDAY_WEEK', { ...common, weekStart: '2026-12-29' }],
          ['LIMIT_OVER_CONTRACT', { ...common, limit: '101' }],
        ]) out.push({ name, status: (await read(query)).status });
        for (const includeCsrf of [false, true]) {
          const response = await fetch('/api/v1/dataflow/confirmations', { method: 'POST', credentials: 'include',
            headers: { 'Content-Type': 'application/json', ...(includeCsrf ? { [csrf.headerName]: csrf.token } : {}) }, body: '{}' });
          out.push({ name: includeCsrf ? 'MALFORMED_POST_WITH_REAL_CSRF' : 'MISSING_CSRF', status: response.status });
        }
        return out;
      }, { own: fixture, foreign });
      step('REAL_HTTP_NEGATIVE_PROBES', { probes, layer: 'BROWSER_FETCH_TO_REAL_NATIVE_NOT_UI_ERROR_RENDERING' });
      for (const probe of probes) {
        const expected = probe.name === 'WRONG_STUDENT_CASE' ? [403,404] : probe.name === 'MISSING_CSRF' ? [403] : probe.name === 'NON_MONDAY_WEEK' ? [400,422] : [400];
        assert(expected.includes(probe.status), probe.name + ': unexpected HTTP ' + probe.status);
      }
    } else if (mode === 'desktop-check') {
      phase = 'DESKTOP_KEYBOARD_AND_LAYOUT';
      for (const size of [{ width: 1366, height: 768 }, { width: 1920, height: 1080 }]) {
        await page.setViewportSize(size);
        for (const zoom of [1, 1.25, 1.5]) {
          await page.evaluate(value => { document.documentElement.style.zoom = String(value); }, zoom);
          const appliedCssZoom=await page.evaluate(()=>Number(getComputedStyle(document.documentElement).getPropertyValue('zoom')));assert(Math.abs(appliedCssZoom-zoom)<0.01,'Requested CSS zoom must actually apply');
          await evidenceTab(page);
          const opener = page.getByRole('button', { name: 'Quyết định · UTH-42', exact: true });
          await opener.focus(); await page.keyboard.press('Enter');
          const dialog = page.getByRole('dialog'); await expect(dialog).toBeVisible();
          await dialog.getByLabel('Thao tác quyết định').selectOption('resolve');
          await dialog.getByRole('button', { name: 'Giải quyết mâu thuẫn', exact: true }).click();
          await expect(dialog.getByRole('alert')).toBeVisible();
          await expect(dialog.getByLabel('Lý do quyết định', { exact: true })).toBeFocused();
          await observer?.capture('csszoom-'+size.width+'-'+zoom+'-drawer',page);
          const footer=await dialog.locator('footer').boundingBox();assert(footer&&footer.y>=0&&footer.y+footer.height<=size.height+1,'CSS zoom must retain modal actions');
          for (let count = 0; count < 12; count++) {
            await page.keyboard.press('Tab');
            assert(await page.evaluate(() => !!document.activeElement?.closest('dialog')), 'Modal focus must stay inside drawer');
          }
          for (let count = 0; count < 12; count++) {
            await page.keyboard.press('Shift+Tab');
            assert(await page.evaluate(() => !!document.activeElement?.closest('dialog')), 'Reverse modal focus must stay inside drawer');
          }
          await page.keyboard.press('Escape'); await expect(dialog).toHaveCount(0); await expect(opener).toBeFocused();
          assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
          await page.screenshot({ path: path.join(run, `desktop-${size.width}-csszoom-${zoom}-${attempt}.png`), fullPage: true });
          step('DESKTOP_DRAWER_KEYBOARD_LAYOUT', { ...size, cssZoom: zoom, nativeBrowserZoom: 'NOT_TESTED', focusReturn: true, errorFocus: true });
        }
      }
      await page.evaluate(() => { document.documentElement.style.zoom = '1'; });
      // A genuinely closed tab/context must recover durable server commands after a new login.
      const commands = value.commands.map(item => item.commandId).sort();
      await page.context().close();
      const reopened = await pageFor();
      const latest = await dataflowPage(reopened.page);
      assert.deepEqual(latest.commands.map(item => item.commandId).sort(), commands);
      step('ACTUAL_CONTEXT_CLOSE_NEW_LOGIN_SERVER_COMMAND_RECOVERY', { recoveredCommands: commands.length });
      assert.equal(evidence.boundaryViolations.length, 0); assert.equal(evidence.uncaught.length, 0);
      evidence.status = 'PASS_SCOPED'; step('COMPLETE');
      console.log(JSON.stringify({ mode, result: evidence.status, evidence: `browser-${mode}-${attempt}.json` }));
      await closeObservedBrowser(); browser = null; save(); process.exit(0);
    } else if (mode === 'to-draft') {
      phase = 'FIRST_PREVIEW_CONFIRM_CREATE';
      assert.equal(value.commands.length, 0, 'Existing command found: reconcile instead of starting the journey again');
      assert.equal(value.history.length, 0, 'Existing snapshot found: use its server binding before another confirmation');
      await evidenceTab(page);
      await decision(page, 'UTH-42', 'Giải quyết mâu thuẫn', 'Đã đối chiếu hai nguồn; công việc còn đang thực hiện.');
      await decision(page, 'UTH-47', 'Loại khỏi báo cáo', 'Chưa đưa phần khảo sát mở rộng vào báo cáo tuần này.');
      await previewConfirm(page);
      const result = page.waitForResponse(value => new URL(value.url()).pathname === '/api/v1/dataflow/handoffs');
      const observed = page.waitForResponse(value => new URL(value.url()).pathname === '/api/v1/dataflow/refresh');
      await page.getByRole('button', { name: 'Chuyển bản nháp', exact: true }).click();
      const response = await result; assert.equal(response.status(), 201);
      const delivered = await response.json(); assert.equal(delivered.status, 'DELIVERED');
      assert.equal(delivered.receipt.reportState, 'DRAFT');
      step('REAL_CREATE_DRAFT', { status: response.status(), reportId: delivered.receipt.reportId, entityVersion: delivered.receipt.entityVersion });
      await page.getByText('Đã chuyển bản nháp. Sinh viên nộp báo cáo tại UTBridora.', { exact: true }).waitFor();
      assert.equal((await observed).status(), 200); await idle(page); await readNativeReport(page, delivered);
    } else if (mode === 'update') {
      phase = 'EXPLICIT_UPDATE';
      assert.equal(value.commands.length, 1, 'Update rehearsal expects its existing single CREATE command');
      await evidenceTab(page);
      await decision(page, 'UTH-42', 'Giải quyết mâu thuẫn', 'Đã hoàn tất công việc và kiểm thử sau lần chuyển đầu.', 'DONE');
      await previewConfirm(page);
      await page.getByRole('button', { name: 'Cập nhật phản hồi', exact: true }).click();
      await page.getByLabel('Tôi đồng ý cập nhật đúng bản nháp đã liên kết bằng bản xác nhận mới.').check();
      const result = page.waitForResponse(value => new URL(value.url()).pathname === '/api/v1/dataflow/handoffs');
      const observed = page.waitForResponse(value => new URL(value.url()).pathname === '/api/v1/dataflow/refresh');
      await page.getByRole('button', { name: 'Cập nhật bản nháp', exact: true }).click();
      const response = await result; assert.equal(response.status(), 200);
      const delivered = await response.json(); assert.equal(delivered.status, 'DELIVERED');
      step('REAL_UPDATE_DRAFT', { status: response.status(), reportId: delivered.receipt.reportId, entityVersion: delivered.receipt.entityVersion });
      assert.equal((await observed).status(), 200); await idle(page); await readNativeReport(page, delivered);
    } else if (mode === 'readiness') {
      const refreshed = page.waitForResponse(response => new URL(response.url()).pathname === '/api/v1/dataflow/work-preview');
      await page.getByRole('button',{name:'Làm mới dữ liệu',exact:true}).click();
      assert.equal((await refreshed).status(),200);await idle(page);
      step('REAL_UI_SCOPED_REFRESH_200');
    } else if (mode === 'feedback') {
      await page.getByRole('navigation', { name: 'Các vùng DataFlow' }).getByRole('button', { name: 'Báo cáo tuần', exact: true }).click();
      const result = page.waitForResponse(value => new URL(value.url()).pathname === '/api/v1/dataflow/refresh');
      await page.getByRole('button', { name: 'Cập nhật phản hồi', exact: true }).click();
      const response = await result; assert.equal(response.status(), 200);
      const body = await response.json(); step('REAL_READ_ONLY_FEEDBACK', { state: body.current?.state, revision: body.current?.revisionNo,
        comparison: body.comparison, syncState: body.syncState, hasReview: !!body.current?.review });
      const native = await page.evaluate(async id => {
        const response = await fetch('/api/v1/t3/reports/' + id, { credentials: 'include', cache: 'no-store' });
        return { status: response.status, body: await response.json() };
      }, body.current.reportId);
      assert.equal(native.status, 200); assert.equal(body.current.state, native.body.state);
      assert.equal(body.current.revisionNo, native.body.revisionNo); assert.equal(body.current.entityVersion, native.body.version);
      if (native.body.revisionNo === 2) {
        assert.equal(body.current.review, null);
        assert(body.history.some(item => item.revisionNo === 1 && item.review), 'Revision1 review must stay in history');
        step('REVISION_TWO_HAS_NO_INHERITED_REVIEW_AND_HISTORY_ONE_RETAINS_REVIEW');
      } else assert.equal(body.current.review !== null, native.body.state === 'REVIEWED');
      await idle(page);
      if (native.body.completedWork.includes('G7 synthetic: nội dung sinh viên bổ sung trực tiếp')) {
        assert.equal(body.comparison, 'MODIFIED_IN_UTBRIDORA');
        await expect(page.getByRole('button', { name: 'Cập nhật bản nháp', exact: true })).toBeDisabled();
        await expect(page.getByLabel('Tôi đồng ý cập nhật đúng bản nháp đã liên kết bằng bản xác nhận mới.')).toBeDisabled();
        step('NATIVE_MANUAL_CONTENT_PRESERVED_UPDATE_AND_CONSENT_DISABLED');
      }
    }
    await page.screenshot({ path: path.join(run, 'dataflow-' + mode + '-' + attempt + '.png'), fullPage: true });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, 'No horizontal page overflow at desktop size');
    assert.equal(evidence.uncaught.length, 0, 'Uncaught browser errors');
    assert(evidence.network.every(event => event.sameOrigin && !event.path.startsWith('/internal/')));
    assert.equal(evidence.boundaryViolations.length, 0, 'Browser must not attempt private/cross-origin API calls');
  }
  evidence.status = 'PASS_SCOPED'; step('COMPLETE');
  console.log(JSON.stringify({ mode, result: evidence.status, steps: evidence.steps.map(item => item.name), evidence: `browser-${mode}-${attempt}.json` }));
} catch (error) {
  if (lastPage) { try { evidence.visibleText = scrub((await lastPage.locator('main').innerText()).slice(0, 18000)); } catch {} }
  if (lastPage) { try { await lastPage.screenshot({ path: path.join(run, `browser-failed-${mode}-${attempt}.png`), fullPage: true }); } catch {} }
  evidence.status = 'FAIL'; evidence.failure = { phase, message: scrub(error.message), name: error.name, code: error.code,
    causes: error.errors?.map(value => ({ code: value.code, address: value.address, port: value.port })) }; save();
  console.log(JSON.stringify({ mode, result: 'FAIL', ...evidence.failure, evidence: `browser-${mode}-${attempt}.json` }));
  process.exitCode = 1;
} finally {
  try { await restoreDataflow(); } catch (error) { evidence.cleanupFailure = scrub(error.message); process.exitCode = 1; }
  observer?.phase('TEARDOWN');if (browser) await closeObservedBrowser(); save();observer?.finish(evidence.status,evidence);
}
