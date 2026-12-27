import { expect, test, type Page } from '@playwright/test';

const org = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const user = { userId: 'assistant-v02-ui-user', email: 'v02-ui@example.test', displayName: 'Demo HR', memberships: [{ role: 'ENTERPRISE', organizationId: org }] };
const sources = [
  { documentId: 'TRIAL-PDF', version: '1', page: 2 },
  { documentId: 'TRIAL-DOCX', version: '2', section: 'block 4 / table 1 / rows 1-2' },
  { documentId: 'TRIAL-TXT', version: '1', section: 'lines 3-4' },
];
const privateMarker = 'RAW_CHUNK_EVIDENCE_NOT_FOR_PORTAL';
function answerV02(metadata: unknown[], status = 'ok', extra: Record<string, unknown> = {}) {
  return { reply: privateMarker, mode: 'mock', intent: 'document_qa', confidence: 0,
    actions: [{ label: privateMarker, target: '/enterprise/cooperations', type: 'route' }],
    alternatives: [privateMarker], suggestions: [privateMarker],
    v02: { contractVersion: '0.2', modelMode: 'MOCK', status, sources: metadata, resetContext: true, ...extra },
    evidence: [{ id: privateMarker, text: privateMarker }],
  };
}
function legacyAnswer(documentId: string, reply: string) {
  return { reply, mode: 'mock', intent: 'document_qa', confidence: 0,
    actions: [], alternatives: [], suggestions: [],
    fixture: { modelVersion: 'mock-v0.1', draft: null, source: { documentId, version: '0.1', page: 2 } } };
}
type Call = { body: { message: string; history: unknown[] }; conversation: string };
async function setup(page: Page) {
  await page.route('**/api/v1/**', route => route.fulfill({ json: { content: [], totalPages: 0 } }));
  await page.route('**/api/v1/auth/me', route => route.fulfill({ json: user }));
  await page.route('**/api/v1/auth/me/permissions', route => route.fulfill({ json: [{ role: 'ENTERPRISE', organizationId: org, permissions: ['cooperation:enterprise:create'] }] }));
  await page.route('**/api/v1/cooperation/organizations', route => route.fulfill({ json: [{ id: org, name: 'Demo', type: 'ENTERPRISE' }] }));
  await page.route('**/api/v1/auth/csrf', route => route.fulfill({ json: { headerName: 'X-CSRF-TOKEN', token: 'fixture-csrf' } }));
}
async function open(page: Page) {
  await page.goto('/enterprise/overview?orgId=' + org);
  await page.getByRole('button', { name: 'Mở trợ lý UTBridora' }).click();
  const input = page.getByRole('textbox', { name: 'Câu hỏi cho trợ lý' });
  const send = page.getByRole('button', { name: 'Gửi câu hỏi', exact: true });
  const log = page.getByRole('log', { name: 'Cuộc trò chuyện' });
  const sourceList = log.getByRole('list', { name: 'Nguồn tài liệu thử nghiệm' });
  async function ask(text: string) { await input.fill(text); await send.click(); }
  return { input, send, log, sourceList, ask, panel: page.locator('.portal-assistant-panel') };
}
function checkCall(call: Call) {
  expect(call.conversation).toBeTruthy();
  expect(call.body.history).toEqual([]);
  // v0.2 is a server-side opt-in; the browser does not choose a contract/model or grants.
  for (const field of ['v02', 'contractVersion', 'contract_version', 'modelMode', 'document_grants', 'documentGrants', 'sources', 'evidence']) {
    expect(call.body).not.toHaveProperty(field);
  }
}

test('v02 renders only MOCK and PDF page / DOCX-TXT section metadata, clears sources before request and for insufficient context', async ({ page }, testInfo) => {
  await setup(page);
  const calls: Call[] = [];
  let release!: () => void;
  const hold = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/api/v1/assistant/chat', async route => {
    calls.push({ body: route.request().postDataJSON(), conversation: route.request().headers()['x-assistant-conversation'] });
    if (calls.length === 1) return route.fulfill({ json: answerV02(sources) });
    await hold;
    return route.fulfill({ json: answerV02([], 'insufficient_context') });
  });
  await page.setViewportSize({ width: 390, height: 600 });
  const ui = await open(page);
  await ui.ask('Tìm nguồn định dạng PDF và DOCX/TXT');
  await expect(ui.log.getByText('MODEL MOCK · v0.2 (thử nghiệm)', { exact: true })).toBeVisible();
  await expect(ui.sourceList.getByRole('listitem')).toHaveCount(3);
  await expect(ui.sourceList).toContainText('TRIAL-PDF · 1 · trang 2');
  await expect(ui.sourceList).toContainText('TRIAL-DOCX · 2 · section block 4 / table 1 / rows 1-2');
  await expect(ui.sourceList).toContainText('TRIAL-TXT · 1 · section lines 3-4');
  await expect(ui.panel).not.toContainText(privateMarker);
  await expect(ui.log.getByRole('button', { name: 'Hữu ích' })).toHaveCount(0);
  const label = ui.log.getByText('MODEL MOCK · v0.2 (thử nghiệm)', { exact: true });
  const answer = ui.log.getByText('Đã tìm thấy nguồn phù hợp trong thử nghiệm. Chưa sinh câu trả lời bằng mô hình thật.', { exact: true });
  await expect(label).toBeInViewport({ ratio: 0.9 });
  await expect(answer).toBeInViewport({ ratio: 0.9 });
  expect(await ui.log.evaluate(element => element.scrollHeight)).toBeGreaterThan(await ui.log.evaluate(element => element.clientHeight));
  await ui.panel.screenshot({ path: testInfo.outputPath('v02-mobile-answer.png') });
  // Confirm every locator is actually reachable in the mobile scroll viewport, not only present in DOM.
  for (const source of await ui.sourceList.getByRole('listitem').all()) {
    await source.scrollIntoViewIfNeeded();
    await expect(source).toBeInViewport({ ratio: 0.9 });
  }
  await ui.panel.screenshot({ path: testInfo.outputPath('v02-metadata-page-section.png') });
  await label.scrollIntoViewIfNeeded();
  await expect(label).toBeInViewport({ ratio: 0.9 });
  await page.setViewportSize({ width: 1280, height: 720 });
  await ui.panel.screenshot({ path: testInfo.outputPath('v02-metadata-desktop.png') });
  try {
    await ui.ask('Câu hỏi không có nguồn');
    await expect.poll(() => calls.length).toBe(2);
    await expect(ui.sourceList).toHaveCount(0);
    await expect(ui.log).not.toContainText('TRIAL-PDF');
    await expect(ui.log).not.toContainText('TRIAL-DOCX');
    await expect(ui.log).not.toContainText('TRIAL-TXT');
  } finally { release(); }
  await expect(ui.log).toContainText('Không đủ dữ kiện đã được kiểm chứng');
  await expect(ui.sourceList).toHaveCount(0);
  await expect(ui.log.getByText('MODEL MOCK · v0.2 (thử nghiệm)', { exact: true })).toBeVisible();
  await expect(ui.panel).not.toContainText(privateMarker);
  calls.forEach(checkCall);
  expect(calls[1].conversation).toBe(calls[0].conversation);
  await ui.panel.screenshot({ path: testInfo.outputPath('v02-insufficient-no-stale.png') });
});

test('v02 grant revoke, changed context and connection errors clear stale sources and preserve manual retry', async ({ page }, testInfo) => {
  await setup(page);
  const calls: Call[] = [];
  await page.route('**/api/v1/assistant/chat', route => {
    calls.push({ body: route.request().postDataJSON(), conversation: route.request().headers()['x-assistant-conversation'] });
    switch (calls.length) {
      case 1: return route.fulfill({ json: answerV02([sources[0]]) });
      case 2: return route.fulfill({ status: 403, json: { errorCode: 'ASSISTANT_SCOPE_REVOKED' } });
      case 3: return route.fulfill({ json: answerV02([sources[1]]) });
      case 4: return route.fulfill({ status: 409, json: { errorCode: 'ASSISTANT_FIXTURE_CONTEXT_CHANGED' } });
      case 5: return route.fulfill({ json: answerV02([sources[2]]) });
      default: return route.fulfill({ status: 503, json: { errorCode: 'ASSISTANT_FIXTURE_UNAVAILABLE' } });
    }
  });
  const ui = await open(page);
  await ui.ask('Nguồn PDF');
  await expect(ui.sourceList).toContainText('TRIAL-PDF');
  await ui.ask('Kiểm tra quyền');
  await expect(ui.log.getByRole('status')).toContainText('Bạn không có quyền dùng trợ lý');
  await expect(ui.sourceList).toHaveCount(0);
  await expect(ui.log).not.toContainText('TRIAL-PDF');
  await expect(ui.input).toHaveValue('Kiểm tra quyền');
  await ui.panel.screenshot({ path: testInfo.outputPath('v02-revoked-no-stale.png') });
  await ui.send.click();
  await expect(ui.sourceList).toContainText('TRIAL-DOCX');
  expect(calls[2].conversation).not.toBe(calls[1].conversation);
  expect(calls[2].body.message).toBe(calls[1].body.message);
  await ui.ask('Kiểm tra phiên bản');
  await expect(ui.log.getByRole('status')).toContainText('Ngữ cảnh trò chuyện đã đổi');
  await expect(ui.sourceList).toHaveCount(0);
  await expect(ui.log).not.toContainText('TRIAL-DOCX');
  await expect(ui.input).toHaveValue('Kiểm tra phiên bản');
  await ui.send.click();
  await expect(ui.sourceList).toContainText('TRIAL-TXT');
  await ui.ask('Kiểm tra kết nối');
  await expect(ui.log.getByRole('status')).toContainText('Trợ lý thử nghiệm v0.2 chưa sẵn sàng');
  await expect(ui.sourceList).toHaveCount(0);
  await expect(ui.log).not.toContainText('TRIAL-TXT');
  await expect(ui.input).toHaveValue('Kiểm tra kết nối');
  expect(calls).toHaveLength(6);
  calls.forEach(checkCall);
});

test('v02 fails closed on malformed/duplicate locator metadata, old citations, unsupported mode or reset', async ({ page }) => {
  await setup(page);
  const invalid = [
    answerV02([{ ...sources[0], section: 'both' }]),
    answerV02([{ ...sources[0], page: 0 }]),
    answerV02([{ ...sources[0], chunkId: privateMarker }]),
    answerV02([sources[0], sources[0]]),
    answerV02([sources[0]], 'insufficient_context'),
    answerV02([sources[0]], 'ok', { contractVersion: '0.3' }),
    answerV02([sources[0]], 'ok', { modelMode: 'REAL' }),
    answerV02([sources[0]], 'ok', { resetContext: false }),
    { ...answerV02([sources[0]]), mode: 'local-ml' },
    { ...answerV02([sources[0]]), fixture: legacyAnswer('LEGACY', 'test').fixture },
  ];
  const calls: Call[] = [];
  await page.route('**/api/v1/assistant/chat', route => {
    calls.push({ body: route.request().postDataJSON(), conversation: route.request().headers()['x-assistant-conversation'] });
    return route.fulfill({ json: calls.length === 1 ? answerV02([sources[0]]) : invalid[calls.length - 2] });
  });
  const ui = await open(page);
  await ui.ask('Nguồn cũ');
  await expect(ui.sourceList).toContainText('TRIAL-PDF');
  for (let i = 0; i < invalid.length; i++) {
    const question = `Thử metadata sai ${i + 1}`;
    await ui.ask(question);
    await expect(ui.log.getByRole('status')).toContainText('v0.2 trả metadata không hợp lệ');
    await expect(ui.sourceList).toHaveCount(0);
    await expect(ui.panel).not.toContainText(privateMarker);
    await expect(ui.log).not.toContainText('TRIAL-PDF');
    await expect(ui.input).toHaveValue(question);
  }
  expect(calls).toHaveLength(invalid.length + 1);
  calls.forEach(checkCall);
});

test('v0.1 default response keeps its legacy fixture and history; no client-side v0.2 enable', async ({ page }) => {
  await setup(page);
  const calls: Call[] = [];
  await page.route('**/api/v1/assistant/chat', route => {
    calls.push({ body: route.request().postDataJSON(), conversation: route.request().headers()['x-assistant-conversation'] });
    return route.fulfill({ json: legacyAnswer('LEGACY-' + calls.length, 'Legacy reply ' + calls.length) });
  });
  const ui = await open(page);
  await ui.ask('Nguồn legacy');
  await expect(ui.log).toContainText('Mẫu thử · mock-v0.1');
  await expect(ui.log).toContainText('Nguồn mẫu: LEGACY-1 · 0.1 · trang 2');
  await expect(ui.log).toContainText('Legacy reply 1');
  await ui.ask('Câu tiếp theo');
  await expect(ui.log).toContainText('Nguồn mẫu: LEGACY-2 · 0.1 · trang 2');
  await expect(ui.log).toContainText('Nguồn mẫu: LEGACY-1 · 0.1 · trang 2');
  await expect(ui.sourceList).toHaveCount(0);
  await expect(ui.log).not.toContainText('MODEL MOCK · v0.2');
  checkCall(calls[0]);
  expect(calls[1].body.history).toEqual([{ role: 'user', content: 'Nguồn legacy' }, { role: 'assistant', content: 'Legacy reply 1' }]);
  expect(calls[1].body).not.toHaveProperty('v02');
  expect(calls[1].conversation).toBe(calls[0].conversation);
});

for (const failure of [
  { status: 503, code: 'ASSISTANT_FIXTURE_UNAVAILABLE', notice: 'Trợ lý thử nghiệm v0.2 chưa sẵn sàng' },
  { status: 504, code: 'ASSISTANT_FIXTURE_TIMEOUT', notice: 'Trợ lý thử nghiệm v0.2 quá thời gian chờ' },
]) {
  test(`v02 HTTP ${failure.status} keeps exact input, clears sources and allows only manual retry`, async ({ page }, testInfo) => {
    await setup(page);
    const calls: Call[] = [];
    await page.route('**/api/v1/assistant/chat', route => {
      calls.push({ body: route.request().postDataJSON(), conversation: route.request().headers()['x-assistant-conversation'] });
      if (calls.length === 1) return route.fulfill({ json: answerV02([sources[0]]) });
      if (calls.length === 2) return route.fulfill({ status: failure.status, json: { errorCode: failure.code } });
      return route.fulfill({ json: answerV02([sources[1]]) });
    });
    const ui = await open(page);
    await ui.ask('Nguồn trước đó');
    await expect(ui.sourceList).toContainText('TRIAL-PDF');
    const exactQuestion = 'Câu hỏi cần giữ nguyên?';
    await ui.ask(exactQuestion);
    await expect(ui.log.getByRole('status')).toContainText(failure.notice);
    await expect(ui.log.getByRole('status')).toContainText('Câu hỏi đã được giữ. Bấm Gửi');
    await expect(ui.input).toHaveValue(exactQuestion);
    await expect(ui.send).toBeEnabled();
    await expect(ui.sourceList).toHaveCount(0);
    await expect(ui.log).not.toContainText('TRIAL-PDF');
    await ui.panel.screenshot({ path: testInfo.outputPath(`v02-http-${failure.status}-retained.png`) });
    expect(calls).toHaveLength(2); // No automatic provider retry or fallback on HTTP error.
    await ui.send.click();
    await expect(ui.sourceList).toContainText('TRIAL-DOCX');
    await expect(ui.input).toHaveValue('');
    expect(calls).toHaveLength(3);
    expect(calls[2]).toEqual(calls[1]);
    calls.forEach(checkCall);
  });
}

for (const variant of ['missing', 'null'] as const) {
  test(`v02 rejects ${variant} metadata without legacy downgrade and preserves manual retry`, async ({ page }, testInfo) => {
    await setup(page);
    const calls: Call[] = [];
    const malformed = { ...legacyAnswer('STALE-LEGACY-SOURCE', privateMarker),
      actions: [{ label: privateMarker, target: '/enterprise/cooperations', type: 'route' }],
      ...(variant === 'null' ? { v02: null } : {}) };
    await page.route('**/api/v1/assistant/chat', route => {
      calls.push({ body: route.request().postDataJSON(), conversation: route.request().headers()['x-assistant-conversation'] });
      return route.fulfill({ json: calls.length === 1 ? answerV02([sources[0]]) :
        calls.length === 2 ? malformed : answerV02([sources[1]]) });
    });
    const ui = await open(page);
    await ui.ask('Nguồn PDF');
    // Java projects multiple validated same-locator chunks to a single locator.
    await expect(ui.sourceList.getByRole('listitem')).toHaveCount(1);
    await expect(ui.sourceList).toContainText('TRIAL-PDF · 1 · trang 2');
    await expect(ui.panel).not.toContainText(privateMarker);
    if (variant === 'null') {
      // Clearing a conversation is not permission to switch contract/model.
      await ui.panel.getByRole('button', { name: 'Xóa lịch sử' }).click();
      await expect(ui.sourceList).toHaveCount(0);
    }
    const question = 'Kiểm tra metadata thử nghiệm';
    await ui.ask(question);
    await expect(ui.log.getByRole('status')).toContainText('v0.2 trả metadata không hợp lệ', { timeout: 5000 });
    await expect(ui.sourceList).toHaveCount(0);
    await expect(ui.panel).not.toContainText(privateMarker);
    await expect(ui.panel).not.toContainText('STALE-LEGACY-SOURCE');
    await expect(ui.log).not.toContainText('TRIAL-PDF');
    await expect(ui.input).toHaveValue(question);
    expect(calls).toHaveLength(2);
    await ui.panel.screenshot({ path: testInfo.outputPath(`v02-${variant}-metadata-denied.png`) });
    await ui.send.click();
    await expect(ui.sourceList.getByRole('listitem')).toHaveCount(1);
    await expect(ui.sourceList).toContainText('TRIAL-DOCX · 2 · section block 4');
    await expect(ui.panel).not.toContainText(privateMarker);
    expect(calls).toHaveLength(3);
    expect(calls[2].body.message).toBe(question);
    calls.forEach(checkCall);
    if (variant === 'null') expect(calls[1].conversation).not.toBe(calls[0].conversation);
    expect(calls[2].conversation).toBe(calls[1].conversation);
    await ui.panel.screenshot({ path: testInfo.outputPath(`v02-${variant}-manual-retry.png`) });
  });
}

test('fresh Portal mount retains v0.1 default when server no longer sends v0.2', async ({ page }) => {
  await setup(page);
  const calls: Call[] = [];
  await page.route('**/api/v1/assistant/chat', route => {
    calls.push({ body: route.request().postDataJSON(), conversation: route.request().headers()['x-assistant-conversation'] });
    return route.fulfill({ json: calls.length === 1 ? answerV02([sources[0]]) :
      { ...legacyAnswer('LEGACY-FRESH', 'Legacy default'), ...(calls.length === 2 ? { v02: null } : {}) } });
  });
  const ui = await open(page);
  await ui.ask('Nguồn cũ');
  await expect(ui.sourceList).toContainText('TRIAL-PDF');
  await page.reload();
  await page.getByRole('button', { name: 'Mở trợ lý UTBridora' }).click();
  // Reload creates a fresh authenticated Portal component; there is no browser opt-in.
  await ui.ask('Nguồn mặc định');
  await expect(ui.log).toContainText('Legacy default');
  await expect(ui.log).toContainText('Nguồn mẫu: LEGACY-FRESH · 0.1 · trang 2');
  await expect(ui.sourceList).toHaveCount(0);
  expect(calls[1].conversation).not.toBe(calls[0].conversation);
  checkCall(calls[1]);
  await ui.ask('Nguồn tiếp theo');
  await expect.poll(() => calls.length).toBe(3);
  expect(calls[2].body.history).toEqual([{ role: 'user', content: 'Nguồn mặc định' }, { role: 'assistant', content: 'Legacy default' }]);
  await expect(ui.log.getByText('Legacy default', { exact: true })).toHaveCount(2);
  await expect(ui.log).not.toContainText('MODEL MOCK · v0.2');
});
