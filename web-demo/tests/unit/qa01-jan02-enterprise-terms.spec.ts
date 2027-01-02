import { expect, test, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import type { ViteDevServer } from 'vite';

let server: ViteDevServer;
let url: string;
test.beforeAll(async () => {
  const { createServer } = await import('vite');
  server = await createServer({ configFile: false,
    root: fileURLToPath(new URL('../../', import.meta.url)),
    server: { host: '127.0.0.1', port: 0, hmr: false } });
  await server.listen();
  const address = server.httpServer?.address();
  if (typeof address !== 'object' || !address) throw new Error('Fixture HTTP server did not bind');
  url = `http://127.0.0.1:${address.port}/tests/support/qa01-enterprise-terms.html`;
});
test.afterAll(async () => { await server?.close(); });

const path = '**/api/v1/enterprise/demand-references/terms?*';
const row = (termId: string, termCode: string) => ({ termId, termCode });
const content = (rows: ReturnType<typeof row>[], totalPages = 1) => ({ content: rows, totalPages });
async function expectTerms(page: Page, terms: Record<string, string>) {
  await expect.poll(async () => JSON.parse((await page.locator('#terms').textContent()) ?? '{}')).toEqual(terms);
}

test('WL01 reordering the same school set preserves labels and avoids duplicate scoped requests', async ({ page }) => {
  const requests: string[] = [];
  await page.route(path, async route => {
    const req = route.request();
    const q = new URL(req.url()).searchParams;
    const school = q.get('schoolOrgId')!;
    requests.push([school, q.get('page'), q.get('size'), req.headers()['x-organization-id']].join('|'));
    await route.fulfill({ json: content([row(school, school + '-term')]) });
  });
  await page.goto(url);
  const labels = { 'school-a': 'school-a-term', 'school-b': 'school-b-term' };
  await expectTerms(page, labels);
  await page.getByRole('button', { name: 'Reorder same schools' }).click();
  await expect(page.locator('#schools-settled')).toHaveText('reordered');
  await expectTerms(page, labels);
  expect(requests.sort()).toEqual(['school-a|0|100|org-one', 'school-b|0|100|org-one']);
});

test('WL02 includes labels from subsequent pages', async ({ page }) => {
  const pages: string[] = [];
  await page.route(path, async route => {
    const q = new URL(route.request().url()).searchParams;
    if (q.get('schoolOrgId') === 'school-b') return route.fulfill({ json: content([]) });
    const index = q.get('page')!;
    pages.push(index);
    await route.fulfill({ json: content([row('term-' + index, 'Label ' + index)], 2) });
  });
  await page.goto(url);
  await expectTerms(page, { 'term-0': 'Label 0', 'term-1': 'Label 1' });
  expect(pages).toEqual(['0', '1']);
});

test('WL03 keeps labels from a successful school when another read fails', async ({ page }) => {
  await page.route(path, route => new URL(route.request().url()).searchParams.get('schoolOrgId') === 'school-a'
    ? route.fulfill({ status: 503, json: { message: 'Fixture unavailable' } })
    : route.fulfill({ json: content([row('b-term', 'B label')]) }));
  await page.goto(url);
  await expectTerms(page, { 'b-term': 'B label' });
});

test('WL04 omits records missing identifiers or codes', async ({ page }) => {
  await page.route(path, route => route.fulfill({ json: content([
    row('', 'No identifier'), row('missing-code', ''), row('valid-term', 'TERM-VALID'),
  ]) }));
  await page.goto(url);
  await expectTerms(page, { 'valid-term': 'TERM-VALID' });
});

test('WL05 does not restore earlier organization labels after scope changes', async ({ page }) => {
  let releaseOld: () => void = () => {};
  const pendingOld = new Promise<void>(resolve => { releaseOld = resolve; });
  let oldRequests = 0;
  let finished = 0;
  const aborted: string[] = [];
  page.on('requestfailed', request => {
    const school = new URL(request.url()).searchParams.get('schoolOrgId');
    if (request.url().includes('/demand-references/terms') && school && request.failure()?.errorText.includes('ABORTED')) {
      aborted.push(school);
    }
  });
  await page.route(path, async route => {
    const school = new URL(route.request().url()).searchParams.get('schoolOrgId');
    if (school === 'school-c') {
      expect(route.request().headers()['x-organization-id']).toBe('org-two');
      await route.fulfill({ json: content([row('new', 'New scope')]) });
      return;
    }
    oldRequests++;
    await pendingOld;
    try { await route.fulfill({ json: content([row('old', 'Old scope')]) }); }
    catch { /* The browser can cancel the obsolete fetch. */ }
    finally { finished++; }
  });
  await page.goto(url);
  await expect.poll(() => oldRequests).toBe(2);
  try {
    await page.getByRole('button', { name: 'Switch scope' }).click();
    await expectTerms(page, { new: 'New scope' });
    await expect.poll(() => [...aborted].sort()).toEqual(['school-a', 'school-b']);
  } finally { releaseOld(); }
  await expect.poll(() => finished).toBe(2);
  await expectTerms(page, { new: 'New scope' });
});
