import { expect, test, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import type { ViteDevServer } from 'vite';

let server: ViteDevServer;
let url: string;
test.beforeAll(async () => {
  const { createServer } = await import('vite');
  server = await createServer({ configFile: false, root: fileURLToPath(new URL('../../', import.meta.url)),
    server: { host: '127.0.0.1', port: 0, hmr: false } });
  await server.listen();
  const address = server.httpServer?.address();
  if (typeof address !== 'object' || !address) throw new Error('Fixture HTTP server did not bind');
  url = `http://127.0.0.1:${address.port}/tests/support/qa01-screening-dirty.html`;
});
test.afterAll(async () => { await server?.close(); });
async function openDirtyFixture(page: Page) {
  await page.goto(url);
  await expectStatus(page, 'false', 'false');
}
const click = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
async function expectStatus(page: Page, a: string, b: string) {
  await expect(page.locator('#a')).toHaveText(a);
  await expect(page.locator('#b')).toHaveText(b);
}

test('DG01 editing one mounted form only marks that form dirty', async ({ page }) => {
  await openDirtyFixture(page);
  await click(page, 'Edit A');
  await expectStatus(page, 'true', 'false');
  await expect(page.locator('#resets')).toHaveText('');
});
test('DG02 retries an uncertain round save once without another write and unlocks the draft editor', async ({ page }) => {
  const id = '33333333-3333-4333-8333-333333333333';
  const planPath = '/screening/plans/' + id;
  const firstRound = { roundNo: 1, title: 'Vòng sơ tuyển', method: 'INTERVIEW', templateId: null, rubric: ['Đúng phạm vi'] };
  const initial = {
    id, cooperationId: '11111111-1111-4111-8111-111111111111', state: 'DRAFT', version: 3,
    method: 'INTERVIEW', templateId: null, rubric: firstRound.rubric, rounds: [firstRound],
    opensAt: '2020-01-01T00:00:00Z', activityClosesAt: '2099-01-01T00:00:00Z',
    decisionDueAt: '2099-01-02T00:00:00Z', closesAt: '2099-01-03T00:00:00Z',
  };
  const input = { expectedVersion: 3, title: 'Trao đổi nhóm QA', method: 'INTERVIEW',
    templateId: null, rubric: ['Trình bày rõ', 'Có ví dụ'] };
  const savedRound = { roundNo: 2, title: input.title, method: input.method,
    templateId: input.templateId, rubric: input.rubric };
  const saved = { ...initial, version: 4, rounds: [firstRound, savedRound] };
  let stored = initial;
  const writes: { path: string; key: string | undefined; body: unknown }[] = [];
  const planReads: number[] = [];

  await page.route('**/api/v1/**', async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace('/api/v1', '');
    const option = { plan: stored, capabilities: ['MANAGE'], label: 'Kế hoạch DG02' };
    if (request.method() !== 'GET') {
      const write = { path, key: request.headers()['idempotency-key'], body: request.postDataJSON() };
      writes.push(write);
      if (path !== planPath + '/rounds' || request.method() !== 'POST') return route.fulfill({ status: 400, json: {} });
      if (writes.length === 1) {
        stored = saved;
        return route.fulfill({ status: 503, json: { message: 'Fixture: save response unavailable' } });
      }
      return write.key === writes[0].key ? route.fulfill({ json: stored }) : route.fulfill({ status: 409, json: {} });
    }

    if (path === '/auth/csrf') return route.fulfill({ json: { headerName: 'X-CSRF-TOKEN', token: 'fixture' } });
    if (path === '/screening/status') return route.fulfill({ json: { enabled: true, available: true } });
    if (path === '/collaboration/status' || path === '/meetings/status') return route.fulfill({ json: { enabled: false } });
    if (path === '/screening/plans') return route.fulfill({ json: { content: [option], nextCursor: null } });
    if (path === planPath + '/options') {
      planReads.push(stored.version);
      return route.fulfill({ json: option });
    }
    if (path === planPath) return route.fulfill({ json: stored });
    if (path === '/screening/manage-scopes' || path === '/screening/case-cards'
      || path === planPath + '/template-options' || path === planPath + '/proposals') {
      return route.fulfill({ json: { content: [], nextCursor: null } });
    }
    return route.fulfill({ status: 404, json: { errorCode: 'RESOURCE_NOT_FOUND' } });
  });

  async function openPlan() {
    await click(page, 'Kế hoạch tuyển chọn');
    await page.getByRole('button', { name: /Kế hoạch DG02/ }).click();
  }
  const rounds = page.getByRole('region', { name: 'Các vòng bắt buộc của kế hoạch' });
  const draftEditor = page.getByRole('group', { name: 'Sửa kế hoạch nháp' });
  const editControl = draftEditor.getByRole('button', { name: 'Lưu kế hoạch nháp' });
  const editInput = draftEditor.getByRole('textbox').first();
  const title = rounds.getByLabel('Tên vòng tuyển chọn', { exact: true });
  const rubric = rounds.locator('textarea');

  await page.goto(new URL('/tests/fixtures/screening.html', url).href);
  await openPlan();
  await expect(rounds.getByRole('list').first().locator(':scope > li')).toHaveCount(1);
  await expect(editInput).toBeEnabled();
  await click(page, 'Thêm vòng tuyển chọn');
  await title.fill('  ' + input.title + '  ');
  await rubric.fill('Trình bày rõ  \n\n Có ví dụ');
  await expect(editInput).toBeDisabled();
  await click(page, 'Lưu vòng bắt buộc');
  const retry = page.getByRole('button', { name: 'Thử lại thao tác tuyển chọn', exact: true });
  await expect(retry).toBeEnabled();
  await expect(title).toHaveValue('  ' + input.title + '  ');
  await expect(rubric).toHaveValue('Trình bày rõ  \n\n Có ví dụ');
  await expect(editInput).toBeDisabled();
  await expect(rounds.getByText(input.title, { exact: true })).toHaveCount(0);
  expect(writes).toEqual([{ path: planPath + '/rounds', key: expect.stringMatching(/^[0-9a-f-]{36}$/), body: input }]);
  await retry.click();
  await expect(rounds.getByText(input.title, { exact: true })).toBeVisible();
  await expect(rounds.getByText(firstRound.title, { exact: true })).toBeVisible();
  await expect(rounds.getByRole('list').first().locator(':scope > li')).toHaveCount(2);
  await expect(rounds.getByText('Có ví dụ', { exact: true })).toBeVisible();
  await expect(title).toHaveCount(0);
  await expect(editInput).toBeEnabled();
  await expect(editControl).toBeDisabled();
  expect(writes).toEqual([writes[0], writes[0]]);
  expect(stored).toEqual(saved);

  await click(page, 'Thêm vòng tuyển chọn');
  await expect(title).toHaveValue('');
  await expect(rubric).toHaveValue('');
  const readsBeforeReload = planReads.length;
  await page.reload();
  await openPlan();
  await expect(rounds.getByText(input.title, { exact: true })).toBeVisible();
  await expect(rounds.getByText(firstRound.title, { exact: true })).toBeVisible();
  await expect(rounds.getByRole('list').first().locator(':scope > li')).toHaveCount(2);
  expect(planReads.slice(readsBeforeReload)).toContain(4);
  expect(writes).toHaveLength(2);
});
test('DG03 discarding restores both distinct drafts across repeated edits', async ({ page }) => {
  await openDirtyFixture(page);
  const a = page.getByLabel('Draft A');
  const b = page.getByLabel('Draft B');
  await expect(a).toHaveValue('Initial A');
  await expect(b).toHaveValue('Initial B');
  await a.fill('First draft A');
  await b.fill('First draft B');
  await expectStatus(page, 'true', 'true');
  await click(page, 'Discard');
  await expectStatus(page, 'false', 'false');
  await expect(a).toHaveValue('Initial A');
  await expect(b).toHaveValue('Initial B');
  await expect(page.locator('#resets')).toHaveText('A:1,B:1');
  await b.fill('Second draft B');
  await expectStatus(page, 'false', 'true');
  await click(page, 'Discard');
  await expectStatus(page, 'false', 'false');
  await expect(a).toHaveValue('Initial A');
  await expect(b).toHaveValue('Initial B');
  await expect(page.locator('#resets')).toHaveText('A:1,A:1,B:1,B:1');
});
test('DG04 unmount notifies clean and removes the former listener', async ({ page }) => {
  await openDirtyFixture(page);
  await click(page, 'Edit A');
  await click(page, 'Edit B');
  await expectStatus(page, 'true', 'true');
  await click(page, 'Remove A');
  await expectStatus(page, 'false', 'true');
  await click(page, 'Discard');
  await expectStatus(page, 'false', 'false');
  await expect(page.locator('#resets')).toHaveText('B:1');
});
test('DG05 discard uses the current reset callback after render', async ({ page }) => {
  await openDirtyFixture(page);
  await click(page, 'Edit B');
  await expectStatus(page, 'false', 'true');
  await click(page, 'New version');
  await expectStatus(page, 'false', 'true');
  await click(page, 'Discard');
  await expectStatus(page, 'false', 'false');
  await expect(page.locator('#resets')).toHaveText('A:2,B:2');
});
