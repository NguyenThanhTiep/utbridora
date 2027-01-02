import { expect, test, type Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import type { ViteDevServer } from 'vite';

let server: ViteDevServer;
let url: string;

test.beforeAll(async () => {
  const { createServer } = await import('vite');
  server = await createServer({
    configFile: false,
    root: fileURLToPath(new URL('../../', import.meta.url)),
    server: { host: '127.0.0.1', port: 0, hmr: false },
  });
  await server.listen();
  const address = server.httpServer?.address();
  if (typeof address !== 'object' || !address) throw new Error('Fixture server did not bind');
  url = `http://127.0.0.1:${address.port}/tests/support/qa01-cooperation-title.html`;
});
test.afterAll(async () => { await server?.close(); });

function detail(id: string, version = 1, state = 'ACTIVE', demandId = 'demand-' + id) {
  return {
    cooperation: { cooperationId: id, demandId, version, state, schoolOrgId: 'school-fixture' },
    demand: { demandId, data: { schoolOrgId: 'school-fixture', title: `  Fixture ${id} version ${version}  ` } },
  };
}

async function fixtures(page: Page, response: (id: string, call: number) => ReturnType<typeof detail> | null) {
  const calls = { A: 0, B: 0 };
  const scopeHeaders: (string | undefined)[] = [];
  await page.route('**/api/v1/school/cooperations/*', async route => {
    const id = new URL(route.request().url()).pathname.split('/').pop();
    if (id !== 'A' && id !== 'B') throw new Error('Unexpected cooperation ID');
    scopeHeaders.push(route.request().headers()['x-organization-id']);
    const body = response(id, ++calls[id]);
    if (!body) {
      await route.fulfill({ status: 503, json: { message: 'Fixture unavailable' } });
      return;
    }
    await route.fulfill({ json: body });
  });
  await page.goto(url);
  await expect.poll(() => calls.A + calls.B).toBe(2);
  await expect(page.locator('#status')).toHaveText('Ready');
  return { calls, scopeHeaders };
}

test('WT01 accepts trimmed titles only from the selected school scope', async ({ page }) => {
  const { scopeHeaders } = await fixtures(page, id => {
    const response = detail(id);
    if (id === 'B') response.demand.data.schoolOrgId = 'other-school';
    return response;
  });
  expect(scopeHeaders).toEqual(['school-fixture', 'school-fixture']);
  await expect(page.locator('#title-A')).toHaveJSProperty('textContent', 'Fixture A version 1');
  await expect(page.locator('#title-B')).toHaveText('Unresolved');
});

test('WT02 does not present a draft title in the school list', async ({ page }) => {
  await fixtures(page, id => detail(id, 1, id === 'A' ? 'DRAFT' : 'ACTIVE'));
  await expect(page.locator('#title-A')).toHaveText('Unresolved');
  await expect(page.locator('#title-B')).toHaveJSProperty('textContent', 'Fixture B version 1');
});

test('WT03 ignores metadata for a different demand', async ({ page }) => {
  await fixtures(page, id => {
    const response = detail(id);
    if (id === 'A') response.cooperation.demandId = 'other-demand';
    else response.demand.demandId = 'other-demand';
    return response;
  });
  await expect(page.locator('#title-A')).toHaveText('Unresolved');
  await expect(page.locator('#title-B')).toHaveText('Unresolved');
});

test('WT04 reuses a cached version and refreshes titles after changing version', async ({ page }) => {
  const { calls } = await fixtures(page, (id, call) => detail(id, call));
  await page.getByRole('button', { name: 'Toggle' }).click();
  await expect(page.locator('#title-A')).toHaveText('Unresolved');
  await page.getByRole('button', { name: 'Toggle' }).click();
  await expect(page.locator('#title-A')).toHaveJSProperty('textContent', 'Fixture A version 1');
  expect(calls).toEqual({ A: 1, B: 1 });
  await page.getByRole('button', { name: 'Next version' }).click();
  await expect(page.locator('#title-A')).toHaveText('Fixture A version 2');
  await expect(page.locator('#title-B')).toHaveText('Fixture B version 2');
  expect(calls).toEqual({ A: 2, B: 2 });
});

test('WT05 retains a successful title when another lookup fails', async ({ page }) => {
  await fixtures(page, id => id === 'A' ? null : detail(id));
  await expect(page.locator('#title-A')).toHaveText('Unresolved');
  await expect(page.locator('#title-B')).toHaveJSProperty('textContent', 'Fixture B version 1');
  await expect(page.locator('#status')).toHaveText('Ready');
});
