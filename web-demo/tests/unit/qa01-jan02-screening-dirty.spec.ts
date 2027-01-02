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
test.beforeEach(async ({ page }) => {
  await page.goto(url);
  await expectStatus(page, 'false', 'false');
});
const click = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
async function expectStatus(page: Page, a: string, b: string) {
  await expect(page.locator('#a')).toHaveText(a);
  await expect(page.locator('#b')).toHaveText(b);
}

test('DG01 editing one mounted form only marks that form dirty', async ({ page }) => {
  await click(page, 'Edit A');
  await expectStatus(page, 'true', 'false');
  await expect(page.locator('#resets')).toHaveText('');
});
test('DG02 saving one form reports it clean without clearing its sibling', async ({ page }) => {
  await click(page, 'Edit A');
  await click(page, 'Edit B');
  await expectStatus(page, 'true', 'true');
  await click(page, 'Save A');
  await expectStatus(page, 'false', 'true');
  await expect(page.locator('#resets')).toHaveText('');
  await click(page, 'Edit A');
  await expectStatus(page, 'true', 'true');
});
test('DG03 discarding calls each reset and clears both dirty statuses', async ({ page }) => {
  await click(page, 'Edit A');
  await click(page, 'Edit B');
  await expectStatus(page, 'true', 'true');
  await click(page, 'Discard');
  await expectStatus(page, 'false', 'false');
  await expect(page.locator('#resets')).toHaveText('A:1,B:1');
  await click(page, 'Edit B');
  await expectStatus(page, 'false', 'true');
  await click(page, 'Discard');
  await expectStatus(page, 'false', 'false');
  await expect(page.locator('#resets')).toHaveText('A:1,A:1,B:1,B:1');
});
test('DG04 unmount notifies clean and removes the former listener', async ({ page }) => {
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
  await click(page, 'Edit B');
  await expectStatus(page, 'false', 'true');
  await click(page, 'New version');
  await expectStatus(page, 'false', 'true');
  await click(page, 'Discard');
  await expectStatus(page, 'false', 'false');
  await expect(page.locator('#resets')).toHaveText('A:2,B:2');
});
